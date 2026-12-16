import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../../app/scope.dart';
import '../../core/auth/session.dart';
import '../../core/widgets/labeled_field.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/page_frame.dart';

class SignInPage extends StatefulWidget {
  const SignInPage({super.key});

  @override
  State<SignInPage> createState() => _SignInPageState();
}

class _SignInPageState extends State<SignInPage> {
  final _email = TextEditingController();
  final _password = TextEditingController();

  /// Ticked: this is nearly always the person's own phone.
  bool _remember = true;
  bool _busy = false;

  /// The failure itself, so its message follows a language switch.
  Object? _failure;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    final session = context.session;
    setState(() {
      _busy = true;
      _failure = null;
    });
    try {
      await session.signIn(_email.text, _password.text, remember: _remember);
      TextInput.finishAutofillContext();
      if (mounted) _password.clear();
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
    final notice = switch (context.session.notice) {
      SessionNotice.ended => i18n.t('login.sessionEnded'),
      SessionNotice.familiesOnly => i18n.t('mobile.familiesOnly'),
      null => null,
    };
    return PageFrame(
      child: FormColumn(
        children: [
          Text(i18n.t('login.title'), style: text.headlineSmall),
          if (notice != null && failure == null) ...[
            const SizedBox(height: 16),
            MessageBox(notice),
          ],
          const SizedBox(height: 24),
          LabeledField(
            label: i18n.t('login.email'),
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.username, AutofillHints.email],
          ),
          const SizedBox(height: 16),
          LabeledField(
            label: i18n.t('login.password'),
            controller: _password,
            password: true,
            autofillHints: const [AutofillHints.password],
            onSubmitted: _submit,
          ),
          const SizedBox(height: 8),
          CheckboxListTile(
            value: _remember,
            onChanged: (value) => setState(() => _remember = value ?? false),
            controlAffinity: ListTileControlAffinity.leading,
            contentPadding: EdgeInsets.zero,
            title: Text(i18n.t('login.remember'), style: text.bodyLarge),
            subtitle: Text(i18n.t('login.rememberHint'), style: text.bodySmall),
          ),
          if (failure != null) ...[
            const SizedBox(height: 8),
            MessageBox(
              // A wrong email or password comes back as a field error.
              i18n.fieldError(failure, 'email') ?? i18n.error(failure),
              tone: MessageTone.error,
            ),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _busy ? null : _submit,
            child: Text(
              _busy ? i18n.t('login.submitting') : i18n.t('login.submit'),
            ),
          ),
          const SizedBox(height: 24),
          Text(i18n.t('login.forgotten'), style: text.bodySmall),
        ],
      ),
    );
  }
}
