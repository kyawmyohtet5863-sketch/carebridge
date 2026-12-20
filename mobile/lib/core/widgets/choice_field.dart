import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';

/// One of a few choices, such as the kind of entry: chips under a label.
class ChoiceField extends StatelessWidget {
  const ChoiceField({
    super.key,
    required this.label,
    required this.options,
    required this.value,
    required this.onChanged,
    this.error,
    this.translate = true,
  });

  final String label;

  /// Value to text key.
  final Map<String, String> options;

  /// Null while nothing is chosen.
  final String? value;
  final ValueChanged<String> onChanged;
  final String? error;

  /// False when the options are names, not text keys.
  final bool translate;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    return Semantics(
      container: true,
      label: label,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ExcludeSemantics(
            child: Text(label, style: Theme.of(context).textTheme.titleSmall),
          ),
          const SizedBox(height: 4),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final MapEntry(key: option, value: key) in options.entries)
                ChoiceChip(
                  label: Text(translate ? i18n.t(key) : key),
                  selected: option == value,
                  onSelected: (_) => onChanged(option),
                ),
            ],
          ),
          if (error case final message?) ErrorLine(message),
        ],
      ),
    );
  }
}

/// What the server said about a field, in the error colour.
class ErrorLine extends StatelessWidget {
  const ErrorLine(this.message, {super.key});

  final String message;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Text(
        message,
        style: text.bodySmall!.copyWith(
          color: Theme.of(context).colorScheme.error,
        ),
      ),
    );
  }
}
