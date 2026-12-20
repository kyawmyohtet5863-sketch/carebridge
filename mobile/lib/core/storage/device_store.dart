import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// What stays on the phone between uses: the sign-in token, the language,
/// and the school's branding.
abstract interface class DeviceStore {
  Future<String?> readToken();
  Future<void> writeToken(String token);
  Future<void> clearToken();
  Future<String?> readLocale();
  Future<void> writeLocale(String code);

  /// The last branding the school published, as JSON: shown while the app
  /// asks again, and when it cannot.
  Future<String?> readBranding();
  Future<void> writeBranding(String json);

  /// Deletes the files the app made to share, such as report PDFs, so the
  /// next person to sign in on this phone cannot reach them.
  Future<void> clearSharedFiles();
}

/// Where the app puts a file it hands to the phone's share sheet: its own
/// cache, which no other app can read until the person chooses one.
Future<Directory> sharedFilesFolder() async {
  final cache = await getTemporaryDirectory();
  return Directory('${cache.path}/shared').create(recursive: true);
}

/// The token goes only to the platform's secure storage (Android Keystore,
/// iOS Keychain). The language is not a secret.
class PhoneStore implements DeviceStore {
  static const _token = 'carebridge.token';
  static const _locale = 'carebridge.locale';
  static const _branding = 'carebridge.branding';
  static const _installed = 'carebridge.installed';
  static const _secure = FlutterSecureStorage(
    iOptions: IOSOptions(
      // Not copied to a new phone with a backup.
      accessibility: KeychainAccessibility.first_unlock_this_device,
    ),
  );

  final _preferences = SharedPreferencesAsync();

  @override
  Future<String?> readToken() async {
    // An iPhone keeps the Keychain after the app is deleted. Whoever installs
    // the app again must not be signed in as the person before.
    if (await _preferences.getBool(_installed) != true) {
      await clearToken();
      await _preferences.setBool(_installed, true);
      return null;
    }
    try {
      return await _secure.read(key: _token);
    } on PlatformException {
      // Unreadable, e.g. after restoring a backup: sign in again.
      await clearToken();
      return null;
    }
  }

  @override
  Future<void> writeToken(String token) =>
      _secure.write(key: _token, value: token);

  @override
  Future<void> clearToken() async {
    try {
      await _secure.delete(key: _token);
    } on PlatformException {
      await _secure.deleteAll();
    }
  }

  @override
  Future<String?> readLocale() => _preferences.getString(_locale);

  @override
  Future<void> writeLocale(String code) =>
      _preferences.setString(_locale, code);

  @override
  Future<String?> readBranding() => _preferences.getString(_branding);

  @override
  Future<void> writeBranding(String json) =>
      _preferences.setString(_branding, json);

  @override
  Future<void> clearSharedFiles() async {
    try {
      final folder = await sharedFilesFolder();
      await folder.delete(recursive: true);
    } on Exception {
      // Nothing there, or the phone clears its cache itself later.
    }
  }
}
