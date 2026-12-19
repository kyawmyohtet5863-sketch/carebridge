import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../app/theme.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/panel.dart';
import '../../core/widgets/resource_page.dart';
import '../children/child.dart';
import '../requests/new_request_page.dart';
import 'attendance.dart';
import 'attendance_counts.dart';

/// One child's attendance, a month at a time, opening on the current month.
class ChildAttendancePage extends StatefulWidget {
  const ChildAttendancePage(this.child, {super.key});

  final Child child;

  @override
  State<ChildAttendancePage> createState() => _ChildAttendancePageState();
}

class _ChildAttendancePageState extends State<ChildAttendancePage> {
  /// An earlier month, or null for the current one, which the school decides.
  String? _month;
  String? _current;

  void _show(String month) => setState(() {
    _month = month.compareTo(_current!) >= 0 ? null : month;
  });

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final path = '/my/children/${widget.child.id}/attendance';
    return ResourcePage<ChildAttendance>(
      path: _month == null ? path : '$path?month=$_month',
      parse: ChildAttendance.fromJson,
      notFound: i18n.t('parent.childNotLinked'),
      header: (context, data) {
        if (_month == null && data != null) _current = data.month;
        return _Header(
          childName: widget.child.name,
          month: _month ?? _current,
          isCurrent: _month == null,
          onMonth: _show,
        );
      },
      children: (context, data, reload) {
        return [
          Panel(children: [AttendanceCounts(data.totals)]),
          for (final closure in data.closures) ...[
            const SizedBox(height: 12),
            MessageBox(
              i18n.t('childAttendance.closed', {
                'name': closure.name,
                'dates': closure.startsOn == closure.endsOn
                    ? i18n.date(closure.startsOn)
                    : i18n.dateRange(closure.startsOn, closure.endsOn),
              }),
            ),
          ],
          const SizedBox(height: 16),
          if (data.days.isEmpty)
            MessageBox(i18n.t('childAttendance.none'))
          else
            Panel(
              children: [
                for (final (index, day) in data.days.indexed) ...[
                  if (index > 0)
                    Divider(height: 16, color: context.tokens('neutral-200')),
                  _Day(date: day.date, status: day.status),
                ],
              ],
            ),
          const SizedBox(height: 16),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: OutlinedButton(
              onPressed: () => askSchool(
                context,
                child: (id: widget.child.id, name: widget.child.name),
                topic: 'attendance',
              ),
              child: Text(i18n.t('childAttendance.reportError')),
            ),
          ),
        ];
      },
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({
    required this.childName,
    required this.month,
    required this.isCurrent,
    required this.onMonth,
  });

  final String childName;

  /// Null until the first answer says which month it is at school.
  final String? month;
  final bool isCurrent;
  final ValueChanged<String> onMonth;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final month = this.month;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          header: true,
          child: Text(
            i18n.t('childAttendance.title'),
            style: text.headlineSmall,
          ),
        ),
        Text(childName, style: text.bodyMedium),
        const SizedBox(height: 8),
        Row(
          children: [
            IconButton(
              onPressed: month == null
                  ? null
                  : () => onMonth(monthBeside(month, -1)),
              icon: const Icon(Icons.chevron_left),
              tooltip: i18n.t('mobile.previousMonth'),
            ),
            Expanded(
              child: Semantics(
                liveRegion: true,
                child: Text(
                  month == null ? '' : i18n.month(month),
                  textAlign: TextAlign.center,
                  style: text.titleMedium,
                ),
              ),
            ),
            IconButton(
              onPressed: month == null || isCurrent
                  ? null
                  : () => onMonth(monthBeside(month, 1)),
              icon: const Icon(Icons.chevron_right),
              tooltip: i18n.t('mobile.nextMonth'),
            ),
          ],
        ),
        const SizedBox(height: 8),
      ],
    );
  }
}

class _Day extends StatelessWidget {
  const _Day({required this.date, required this.status});

  final String date;
  final String status;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final style = switch (status) {
      'absent' => text.titleSmall!.copyWith(
        color: context.tokens('danger-800'),
      ),
      'late' => text.titleSmall!.copyWith(color: context.tokens('warning-800')),
      'present' => text.bodySmall!.copyWith(
        color: context.tokens('primary-800'),
      ),
      _ => text.bodySmall!,
    };
    return MergeSemantics(
      child: Wrap(
        alignment: WrapAlignment.spaceBetween,
        spacing: 16,
        children: [
          Text(
            i18n.weekdayAndDate(date),
            style: text.bodySmall!.copyWith(
              color: context.tokens('neutral-700'),
            ),
          ),
          Text(i18n.t(attendanceLabels[status]!), style: style),
        ],
      ),
    );
  }
}
