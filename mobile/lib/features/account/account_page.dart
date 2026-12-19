import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../../app/scope.dart';
import '../../core/api/api_client.dart';
import '../../core/widgets/labeled_field.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/panel.dart';
import '../../core/widgets/resource_page.dart';

/// One place where this account is signed in, as GET /me/sessions gives it.
class DeviceSession {
  const DeviceSession({
    required this.id,
    required this.device,
    required this.isCurrent,
    required this.signedInAt,
    required this.lastUsedAt,
  });

  factory DeviceSession.fromJson(Map<String, dynamic> json) => DeviceSession(
    id: json['id'] as int,
    device: json['device'] as String,
    isCurrent: json['is_current'] == true,
    signedInAt: json['signed_in_at'] as String,
    lastUsedAt: json['last_used_at'] as String,
  );

  final int id;

  /// "CareBridge app, Android", or "web" for a browser.
  final String device;
  final bool isCurrent;
  final String signedInAt;
  final String lastUsedAt;
}

/// My account: light or dark, the password, and where this account is signed
/// in. The same as the website's /account page.
class AccountPage extends StatelessWidget {
  const AccountPage({super.key});

  static List<DeviceSession> _parse(Object? data) => [
    for (final session in data! as List)
      DeviceSession.fromJson(session as Map<String, dynamic>),
  ];

  @override
  Widget build(BuildContext context) {
    return ResourcePage<List<DeviceSession>>(
      path: '/me/sessions',
      parse: _parse,
      children: (context, sessions, reload) {
        final i18n = context.i18n;
        final text = Theme.of(context).textTheme;
        final user = context.session.user;
        return [
          Semantics(
            header: true,
            child: Text(i18n.t('account.title'), style: text.headlineSmall),
          ),
          const SizedBox(height: 16),
          if (user != null)
            Panel(
              children: [
                Text(user.name, style: text.titleMedium),
                Text(user.email, style: text.bodyMedium),
                Text(i18n.t('role.guardian'), style: text.bodyMedium),
                const SizedBox(height: 8),
                Text(i18n.t('account.detailsHint'), style: text.bodySmall),
              ],
            ),
          const SizedBox(height: 16),
          const _ThemeChoice(),
          const SizedBox(height: 16),
          _PasswordForm(onChanged: reload),
          const SizedBox(height: 16),
          _Devices(sessions: sessions, reload: reload),
        ];
      },
    );
  }
}

class _ThemeChoice extends StatefulWidget {
  const _ThemeChoice();

  @override
  State<_ThemeChoice> createState() => _ThemeChoiceState();
}

class _ThemeChoiceState extends State<_ThemeChoice> {
  bool _busy = false;
  Object? _failure;

  static const _choices = {
    null: 'account.themeAuto',
    'light': 'account.themeLight',
    'dark': 'account.themeDark',
  };

  Future<void> _choose(String? theme) async {
    final session = context.session;
    if (_busy || theme == session.user?.theme) return;
    setState(() {
      _busy = true;
      _failure = null;
    });
    try {
      await session.setTheme(theme);
    } on Exception catch (error) {
      _failure = error;
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final current = context.session.user?.theme;
    final failure = _failure;
    return Panel(
      children: [
        Semantics(
          header: true,
          child: Text(i18n.t('account.theme'), style: text.titleMedium),
        ),
        const SizedBox(height: 4),
        Text(i18n.t('account.themeIntro'), style: text.bodySmall),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final MapEntry(key: theme, value: label) in _choices.entries)
              ChoiceChip(
                label: Text(i18n.t(label)),
                selected: theme == current,
                onSelected: _busy ? null : (_) => _choose(theme),
              ),
          ],
        ),
        if (failure != null) ...[
          const SizedBox(height: 12),
          MessageBox(i18n.error(failure), tone: MessageTone.error),
        ],
      ],
    );
  }
}

class _PasswordForm extends StatefulWidget {
  const _PasswordForm({required this.onChanged});

  /// The other devices are signed out: their list is out of date.
  final Future<void> Function() onChanged;

  @override
  State<_PasswordForm> createState() => _PasswordFormState();
}

class _PasswordFormState extends State<_PasswordForm> {
  final _current = TextEditingController();
  final _password = TextEditingController();
  final _confirmation = TextEditingController();
  bool _busy = false;
  bool _changed = false;
  Object? _failure;

  @override
  void dispose() {
    _current.dispose();
    _password.dispose();
    _confirmation.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    final session = context.session;
    setState(() {
      _busy = true;
      _changed = false;
      _failure = null;
    });
    try {
      await session.changePassword(
        current: _current.text,
        password: _password.text,
        confirmation: _confirmation.text,
      );
      TextInput.finishAutofillContext();
      _current.clear();
      _password.clear();
      _confirmation.clear();
      _changed = true;
      await widget.onChanged();
    } on Exception catch (error) {
      _failure = error;
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final failure = _failure;
    final onField = failure is ApiException && failure.errors.isNotEmpty;
    return Panel(
      children: [
        Semantics(
          header: true,
          child: Text(i18n.t('account.password'), style: text.titleMedium),
        ),
        const SizedBox(height: 4),
        Text(i18n.t('account.passwordIntro'), style: text.bodySmall),
        const SizedBox(height: 16),
        AutofillGroup(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              LabeledField(
                label: i18n.t('account.currentPassword'),
                controller: _current,
                password: true,
                autofillHints: const [AutofillHints.password],
                error: i18n.fieldError(failure, 'current_password'),
              ),
              const SizedBox(height: 16),
              LabeledField(
                label: i18n.t('account.newPassword'),
                controller: _password,
                password: true,
                autofillHints: const [AutofillHints.newPassword],
                error: i18n.fieldError(failure, 'password'),
              ),
              const SizedBox(height: 16),
              LabeledField(
                label: i18n.t('account.repeatPassword'),
                controller: _confirmation,
                password: true,
                autofillHints: const [AutofillHints.newPassword],
                onSubmitted: _submit,
              ),
            ],
          ),
        ),
        if (failure != null && !onField) ...[
          const SizedBox(height: 16),
          MessageBox(i18n.error(failure), tone: MessageTone.error),
        ],
        if (_changed) ...[
          const SizedBox(height: 16),
          Semantics(
            liveRegion: true,
            child: MessageBox(i18n.t('account.passwordChanged')),
          ),
        ],
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _busy ? null : _submit,
          child: Text(i18n.t('account.changePassword')),
        ),
      ],
    );
  }
}

class _Devices extends StatefulWidget {
  const _Devices({required this.sessions, required this.reload});

  final List<DeviceSession> sessions;
  final Future<void> Function() reload;

  @override
  State<_Devices> createState() => _DevicesState();
}

class _DevicesState extends State<_Devices> {
  bool _busy = false;
  Object? _failure;

  String _name(DeviceSession session) => session.device == 'web'
      ? context.i18n.t('account.unknownDevice')
      : session.device;

  Future<void> _signOut(String path, String question, String yes) async {
    final i18n = context.i18n;
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        content: Text(question),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: Text(i18n.t('common.cancel')),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: Text(yes),
          ),
        ],
      ),
    );
    if (sure != true || !mounted) return;
    final session = context.session;
    setState(() {
      _busy = true;
      _failure = null;
    });
    try {
      await session.send('DELETE', path);
    } on Exception catch (error) {
      _failure = error;
    }
    // Also after a failure: the device may have signed out itself meanwhile.
    await widget.reload();
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final failure = _failure;
    final others = widget.sessions.where((s) => !s.isCurrent).length;
    return Panel(
      children: [
        Semantics(
          header: true,
          child: Text(i18n.t('account.devices'), style: text.titleMedium),
        ),
        const SizedBox(height: 4),
        Text(i18n.t('account.devicesIntro'), style: text.bodySmall),
        if (failure != null) ...[
          const SizedBox(height: 12),
          MessageBox(i18n.error(failure), tone: MessageTone.error),
        ],
        for (final session in widget.sessions) ...[
          const Divider(height: 24),
          Text(
            session.isCurrent
                ? '${_name(session)} · ${i18n.t('account.thisDevice')}'
                : _name(session),
            style: text.titleSmall,
          ),
          Text(
            i18n.t('account.sessionDates', {
              'signedIn': i18n.date(session.signedInAt),
              'used': i18n.date(session.lastUsedAt),
            }),
            style: text.bodySmall,
          ),
          if (!session.isCurrent) ...[
            const SizedBox(height: 8),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: OutlinedButton(
                onPressed: _busy
                    ? null
                    : () => _signOut(
                        '/me/sessions/${session.id}',
                        i18n.t('account.signOutConfirm', {
                          'device': _name(session),
                        }),
                        i18n.t('header.signOut'),
                      ),
                child: Semantics(
                  label: i18n.t('account.signOutAria', {
                    'device': _name(session),
                  }),
                  excludeSemantics: true,
                  child: Text(i18n.t('header.signOut')),
                ),
              ),
            ),
          ],
        ],
        if (others > 1) ...[
          const Divider(height: 24),
          OutlinedButton(
            onPressed: _busy
                ? null
                : () => _signOut(
                    '/me/sessions',
                    i18n.t('account.signOutOthersConfirm'),
                    i18n.t('account.signOutOthers'),
                  ),
            child: Text(i18n.t('account.signOutOthers')),
          ),
        ],
      ],
    );
  }
}
