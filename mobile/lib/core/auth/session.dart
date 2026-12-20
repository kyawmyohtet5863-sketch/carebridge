import 'dart:convert';

import 'package:flutter/foundation.dart';

import '../api/api_client.dart';
import '../branding/branding.dart';
import '../i18n/i18n.dart';
import '../storage/device_store.dart';
import 'user.dart';

enum SessionStatus {
  loading,

  /// Nobody is signed in.
  guest,

  /// There is a token, but the server could not be asked who it belongs to.
  unreachable,
  signedIn,
}

/// Why the sign-in page is showing, when the person did not ask for it.
enum SessionNotice { ended, familiesOnly }

/// Who is signed in, and the only way to reach the API as that person.
class Session extends ChangeNotifier {
  Session(this._api, this._store, {DateTime Function()? now})
    : _now = now ?? DateTime.now;

  final ApiClient _api;
  final DeviceStore _store;
  final DateTime Function() _now;

  SessionStatus status = SessionStatus.loading;
  SessionNotice? notice;
  User? user;

  /// The school's name, colours and logo; null for the app's own.
  Branding? branding;

  /// The school's logo, or null for the CareBridge placeholder.
  String? get logoUrl => switch (branding?.logo) {
    final path? => '${_api.baseUrl}$path',
    null => null,
  };

  String? _token;
  Duration? _idleLimit;
  DateTime? _leftAt;
  AppLocale? _deviceLocale;
  AppLocale? _schoolLocale;

  /// The language chosen here, else the account's, else the last one on this
  /// phone, else the school's, else English: the same order as the web app.
  AppLocale? _chosenLocale;
  AppLocale get locale =>
      _chosenLocale ??
      user?.locale ??
      _deviceLocale ??
      user?.schoolLocale ??
      _schoolLocale ??
      AppLocale.en;

  /// Opens the stored sign-in, if there is one.
  Future<void> start() async {
    status = SessionStatus.loading;
    notifyListeners();
    _deviceLocale ??= AppLocale.parse(await _store.readLocale());
    // The last one this phone saw, so the colours do not change while
    // loading, and stay without a connection.
    branding ??= Branding.parse(_decode(await _store.readBranding()));
    _token ??= await _store.readToken();
    // Asked beside the account, not after it.
    final school = _loadSchool();
    final token = _token;
    if (token == null) {
      status = SessionStatus.guest;
      notifyListeners();
      return school;
    }

    try {
      final response = await _api.send('GET', '/me', token: token);
      await _open(token, response['data'], response['session']);
    } on ApiException catch (error) {
      if (error.signedOut) {
        await _close(SessionNotice.ended);
      } else {
        _keepForLater();
      }
    } on NetworkException {
      _keepForLater();
    }
    await school;
  }

  static Object? _decode(String? json) {
    if (json == null) return null;
    try {
      return jsonDecode(json);
    } on FormatException {
      return null;
    }
  }

  /// Without a connection the sign-in is kept, and can be tried again.
  void _keepForLater() {
    status = SessionStatus.unreachable;
    notifyListeners();
  }

  /// Throws [ApiException] or [NetworkException] when it did not work.
  Future<void> signIn(
    String email,
    String password, {
    required bool remember,
  }) async {
    final response = await _api.send(
      'POST',
      '/auth/login',
      body: {
        'email': email.trim(),
        'password': password,
        'remember': remember,
        'device_name': _deviceName,
      },
    );
    final data = response['data'] as Map<String, dynamic>;
    final token = data['token'] as String;
    await _store.writeToken(token);
    await _open(token, data['user'], response['session']);
  }

  static String get _deviceName => switch (defaultTargetPlatform) {
    TargetPlatform.iOS => 'CareBridge app, iPhone',
    _ => 'CareBridge app, Android',
  };

  Future<void> _open(String token, Object? account, Object? session) async {
    final opened = User.fromJson(account! as Map<String, dynamic>);
    _token = token;
    if (!opened.isGuardian) return _leave(SessionNotice.familiesOnly);

    final minutes = session is Map ? session['idle_minutes'] : null;
    _idleLimit = minutes is int ? Duration(minutes: minutes) : null;
    user = opened;
    notice = null;
    status = SessionStatus.signedIn;
    notifyListeners();
  }

  Future<void> signOut() => _leave(null);

  /// Forgets the sign-in here first, so a bad connection keeps nobody signed in.
  Future<void> _leave(SessionNotice? why) async {
    final token = _token;
    await _close(why);
    if (token == null) return;
    try {
      await _api.send('POST', '/auth/logout', token: token);
    } on Exception {
      // It ends by itself on the server (SignInLimit).
    }
  }

  Future<void> _close(SessionNotice? why) async {
    _token = null;
    user = null;
    _chosenLocale = null;
    _idleLimit = null;
    notice = why;
    status = SessionStatus.guest;
    notifyListeners();
    await _store.clearToken();
    await _store.clearSharedFiles();
  }

  /// A request as the signed-in person. A refused token ends the session.
  Future<Map<String, dynamic>> send(
    String method,
    String path, {
    Map<String, Object?>? body,
  }) async {
    final token = _token;
    try {
      return await _api.send(method, path, body: body, token: token);
    } on ApiException catch (error) {
      // A late answer to an old sign-in must not end a newer one.
      if (error.signedOut && token == _token) await _close(SessionNotice.ended);
      rethrow;
    }
  }

  /// A file as the signed-in person, such as a report PDF.
  Future<({Uint8List bytes, String? filename})> download(String path) async {
    final token = _token;
    try {
      return await _api.download(path, token: token);
    } on ApiException catch (error) {
      if (error.signedOut && token == _token) await _close(SessionNotice.ended);
      rethrow;
    }
  }

  /// Replaces the temporary password from the school.
  Future<void> choosePassword({
    required String current,
    required String password,
    required String confirmation,
  }) async {
    await send(
      'PUT',
      '/me/password',
      body: {
        'current_password': current,
        'password': password,
        'password_confirmation': confirmation,
      },
    );
    await start();
  }

  /// Replaces the person's own password. This phone stays signed in; the
  /// server signs out every other device.
  Future<void> changePassword({
    required String current,
    required String password,
    required String confirmation,
  }) => send(
    'PUT',
    '/me/password',
    body: {
      'current_password': current,
      'password': password,
      'password_confirmation': confirmation,
    },
  );

  /// "light", "dark", or null to follow the phone. Saved to the account, so
  /// the website looks the same. Throws when it was not saved.
  Future<void> setTheme(String? theme) async {
    await send('PATCH', '/me', body: {'theme': theme});
    user = user?.withTheme(theme);
    notifyListeners();
  }

  Future<void> setLocale(AppLocale locale) async {
    _chosenLocale = locale;
    _deviceLocale = locale;
    notifyListeners();
    await _store.writeLocale(locale.name);
    if (_token == null) return;
    try {
      await send('PATCH', '/me', body: {'locale': locale.name});
    } on Exception {
      // Only not saved to the account; this phone remembers it.
    }
  }

  /// The school's default language and published branding. Without an
  /// answer, English and the branding this phone already has are fine.
  Future<void> _loadSchool() async {
    try {
      final response = await _api.send('GET', '/school');
      final data = response['data'];
      if (data is! Map) return;
      _schoolLocale = AppLocale.parse(data['default_locale']);
      final latest = Branding.parse(data['branding']);
      if (latest != null) {
        branding = latest;
        await _store.writeBranding(latest.toJson());
      }
      notifyListeners();
    } on Exception {
      // Keep what is on the screen.
    }
  }

  /// The app went to the background, or came back. The server ends an unused
  /// sign-in itself; this also clears what is still on the screen.
  void left() => _leftAt = _now();

  Future<void> returned() async {
    final leftAt = _leftAt;
    final limit = _idleLimit;
    _leftAt = null;
    if (status != SessionStatus.signedIn || leftAt == null || limit == null) {
      return;
    }
    if (_now().difference(leftAt) >= limit) await _leave(SessionNotice.ended);
  }
}
