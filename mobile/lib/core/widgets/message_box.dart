import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../app/theme.dart';

enum MessageTone { info, warning, error }

/// A short message in a coloured box. Read aloud when it appears.
class MessageBox extends StatelessWidget {
  const MessageBox(this.text, {this.tone = MessageTone.info, super.key});

  final String text;
  final MessageTone tone;

  @override
  Widget build(BuildContext context) {
    final (role, icon) = switch (tone) {
      MessageTone.info => ('primary', Icons.info_outline),
      MessageTone.warning => ('warning', Icons.flag_outlined),
      MessageTone.error => ('danger', Icons.error_outline),
    };
    return Semantics(
      liveRegion: true,
      container: true,
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: context.tokens('$role-50'),
          border: Border.all(color: context.tokens('$role-200')),
          borderRadius: BorderRadius.circular(6),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, size: 20, color: context.tokens('$role-900')),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                text,
                style: Theme.of(context).textTheme.bodySmall!
                    .copyWith(color: context.tokens('$role-900')),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class LoadingMessage extends StatelessWidget {
  const LoadingMessage({super.key});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: CircularProgressIndicator(
        semanticsLabel: context.i18n.t('common.loading'),
      ),
    );
  }
}

/// Something did not load; the person can try again.
class RetryMessage extends StatelessWidget {
  const RetryMessage({required this.message, required this.onRetry, super.key});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(20),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          MessageBox(message, tone: MessageTone.error),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: onRetry,
            child: Text(context.i18n.t('mobile.tryAgain')),
          ),
        ],
      ),
    );
  }
}
