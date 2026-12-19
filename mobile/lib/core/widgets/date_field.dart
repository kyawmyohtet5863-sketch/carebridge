import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import 'choice_field.dart';

/// A day that may be left empty: a button that opens the calendar, and one
/// that clears it. The value is "2026-12-17", or null.
class DateField extends StatelessWidget {
  const DateField({
    required this.label,
    required this.value,
    required this.onChanged,
    required this.firstDate,
    required this.lastDate,
    this.error,
    this.startWithYear = false,
    super.key,
  });

  final String label;
  final String? value;
  final ValueChanged<String?> onChanged;
  final DateTime firstDate;
  final DateTime lastDate;
  final String? error;

  /// Open the calendar on the years first, for a day long ago such as a
  /// birthday.
  final bool startWithYear;

  Future<void> _pick(BuildContext context) async {
    final current = value;
    final picked = await showDatePicker(
      context: context,
      initialDate: current != null
          ? DateTime.parse(current)
          : (startWithYear ? null : lastDate),
      firstDate: firstDate,
      lastDate: lastDate,
      initialDatePickerMode: startWithYear
          ? DatePickerMode.year
          : DatePickerMode.day,
    );
    if (picked != null) onChanged(picked.toIso8601String().substring(0, 10));
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final current = value;
    final shown = current == null ? '—' : i18n.date(current);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ExcludeSemantics(
          child: Text(label, style: Theme.of(context).textTheme.titleSmall),
        ),
        const SizedBox(height: 4),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            OutlinedButton.icon(
              onPressed: () => _pick(context),
              icon: const Icon(Icons.calendar_today_outlined, size: 18),
              label: Text(shown, semanticsLabel: '$label: $shown'),
            ),
            if (current != null)
              IconButton(
                onPressed: () => onChanged(null),
                icon: const Icon(Icons.close),
                tooltip: i18n.t('mobile.clearDate'),
              ),
          ],
        ),
        if (error case final message?) ErrorLine(message),
      ],
    );
  }
}
