import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import 'attendance.dart';

/// How many days present, absent, late and on leave.
class AttendanceCounts extends StatelessWidget {
  const AttendanceCounts(this.counts, {super.key});

  final Map<String, int> counts;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    return Wrap(
      spacing: 24,
      runSpacing: 8,
      children: [
        for (final MapEntry(:key, :value) in counts.entries)
          MergeSemantics(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(i18n.t(attendanceLabels[key]!), style: text.bodySmall),
                Text('$value', style: text.titleMedium),
              ],
            ),
          ),
      ],
    );
  }
}
