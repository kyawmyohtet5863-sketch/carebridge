import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';

/// A text field with its label above it, and what the server said about it below.
class LabeledField extends StatefulWidget {
  const LabeledField({
    required this.label,
    required this.controller,
    this.password = false,
    this.keyboardType,
    this.autofillHints,
    this.hint,
    this.error,
    this.onSubmitted,
    super.key,
  });

  final String label;
  final TextEditingController controller;
  final bool password;
  final TextInputType? keyboardType;
  final List<String>? autofillHints;

  /// A line under the label, such as where to find a number.
  final String? hint;
  final String? error;

  /// Set on the last field: the keyboard's button then sends the form.
  final VoidCallback? onSubmitted;

  @override
  State<LabeledField> createState() => _LabeledFieldState();
}

class _LabeledFieldState extends State<LabeledField> {
  late bool _hidden = widget.password;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // The field itself carries the label for a screen reader.
        ExcludeSemantics(
          child: Text(
            widget.label,
            style: Theme.of(context).textTheme.titleSmall,
          ),
        ),
        if (widget.hint case final hint?)
          ExcludeSemantics(
            child: Text(hint, style: Theme.of(context).textTheme.bodySmall),
          ),
        const SizedBox(height: 4),
        Semantics(
          label: widget.label,
          hint: widget.hint,
          child: TextField(
            controller: widget.controller,
            obscureText: _hidden,
            keyboardType: widget.keyboardType,
            autofillHints: widget.autofillHints,
            autocorrect: false,
            enableSuggestions: false,
            textInputAction: widget.onSubmitted == null
                ? TextInputAction.next
                : TextInputAction.done,
            onSubmitted: widget.onSubmitted == null
                ? null
                : (_) => widget.onSubmitted!(),
            decoration: InputDecoration(
              errorText: widget.error,
              suffixIcon: widget.password
                  ? IconButton(
                      onPressed: () => setState(() => _hidden = !_hidden),
                      icon: Icon(
                        _hidden
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                      ),
                      tooltip: _hidden
                          ? i18n.t('mobile.showPassword')
                          : i18n.t('mobile.hidePassword'),
                    )
                  : null,
            ),
          ),
        ),
      ],
    );
  }
}
