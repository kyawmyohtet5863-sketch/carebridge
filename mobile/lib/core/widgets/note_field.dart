import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';

/// A text box for a sentence or more: its label and a hint above it, and
/// what the server said about it below.
class NoteField extends StatelessWidget {
  const NoteField({
    required this.label,
    required this.controller,
    required this.maxLength,
    this.hint,
    this.error,
    this.minLines = 3,
    super.key,
  });

  final String label;
  final String? hint;
  final TextEditingController controller;
  final int maxLength;
  final String? error;

  /// 1 for a short text such as a title: one line, which grows if needed.
  final int minLines;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // The field itself carries the label for a screen reader.
        ExcludeSemantics(child: Text(label, style: text.titleSmall)),
        if (hint case final hint?) Text(hint, style: text.bodySmall),
        const SizedBox(height: 4),
        Semantics(
          label: label,
          child: TextField(
            controller: controller,
            minLines: minLines,
            maxLines: minLines == 1 ? 3 : 8,
            maxLength: maxLength,
            keyboardType: TextInputType.multiline,
            textCapitalization: TextCapitalization.sentences,
            decoration: InputDecoration(
              errorText: error,
              errorMaxLines: 4,
              filled: true,
              fillColor: context.tokens('white'),
            ),
          ),
        ),
      ],
    );
  }
}
