import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../../app/scope.dart';
import '../../core/api/api_client.dart';
import '../../core/widgets/labeled_field.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/page_frame.dart';

/// Shown instead of every page after signing in with a temporary password.
/// The API refuses everything else meanwhile.
class ChoosePasswordPage extends StatefulWidget {
  const ChoosePasswordPage({super.key});

  @override
  State<ChoosePasswordPage> createState() => _ChoosePasswordPageState();
}

class _ChoosePasswordPageState extends State<ChoosePasswordPage> {
  final _current = TextEditingController();
  final _password = TextEditingController();
  final _confirmation = TextEditingController();
  bool _busy = false;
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
      _failure = null;
    });
    try {
      await session.choosePassword(
        current: _current.text,
        password: _password.text,
        confirmation: _confirmation.text,
      );
      TextInput.finishAutofillContext();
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
    return PageFrame(
      onSignOut: context.session.signOut,
      child: FormColumn(
        children: [
          Text(i18n.t('ownPassword.title'), style: text.headlineSmall),
          const SizedBox(height: 8),
          Text(i18n.t('ownPassword.intro'), style: text.bodyMedium),
          const SizedBox(height: 24),
          LabeledField(
            label: i18n.t('ownPassword.temporary'),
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
          const SizedBox(height: 4),
          Text(i18n.t('ownPassword.advice'), style: text.bodySmall),
          const SizedBox(height: 16),
          LabeledField(
            label: i18n.t('account.repeatPassword'),
            controller: _confirmation,
            password: true,
            autofillHints: const [AutofillHints.newPassword],
            onSubmitted: _submit,
          ),
          if (failure != null && !onField) ...[
            const SizedBox(height: 16),
            MessageBox(i18n.error(failure), tone: MessageTone.error),
          ],
          const SizedBox(height: 24),
          FilledButton(
            onPressed: _busy ? null : _submit,
            child: Text(i18n.t('ownPassword.save')),
          ),
        ],
      ),
    );
  }
}
