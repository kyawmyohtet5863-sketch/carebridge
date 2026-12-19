import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../app/theme.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/panel.dart';
import '../../core/widgets/resource_page.dart';
import '../children/child.dart';
import 'timetable.dart';

/// The lessons of one child's class, this week or next week.
class ChildTimetablePage extends StatefulWidget {
  const ChildTimetablePage(this.child, {super.key});

  final Child child;

  @override
  State<ChildTimetablePage> createState() => _ChildTimetablePageState();
}

class _ChildTimetablePageState extends State<ChildTimetablePage> {
  bool _next = false;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final path = '/my/children/${widget.child.id}/timetable';
    return ResourcePage<ChildTimetable>(
      path: _next ? '$path?week=next' : path,
      parse: ChildTimetable.fromJson,
      notFound: i18n.t('parent.childNotLinked'),
      header: (context, _) => _header(context),
      children: (context, data, reload) => [
        if (!data.inClass)
          MessageBox(i18n.t('childTimetable.noClass'))
        else if (data.isEmpty)
          MessageBox(i18n.t('childTimetable.empty'))
        else
          for (final day in data.days) ...[
            _Day(day, isToday: day.date == data.today),
            const SizedBox(height: 12),
          ],
      ],
    );
  }

  Widget _header(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          header: true,
          child: Text(
            i18n.t('childTimetable.title'),
            style: text.headlineSmall,
          ),
        ),
        Text(
          [widget.child.name, ?widget.child.section].join(' · '),
          style: text.bodyMedium,
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          children: [
            for (final next in const [false, true])
              ChoiceChip(
                label: Text(
                  next
                      ? i18n.t('childTimetable.nextWeek')
                      : i18n.t('childTimetable.thisWeek'),
                ),
                selected: _next == next,
                onSelected: (_) => setState(() => _next = next),
              ),
          ],
        ),
        const SizedBox(height: 12),
      ],
    );
  }
}

class _Day extends StatelessWidget {
  const _Day(this.day, {required this.isToday});

  final TimetableDay day;
  final bool isToday;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final nothing = switch (day) {
      TimetableDay(isOff: true, :final closure?) => i18n.t(
        'childTimetable.closed',
        {'name': closure},
      ),
      TimetableDay(isOff: true) => i18n.t('childTimetable.noSchool'),
      TimetableDay(lessons: []) => i18n.t('childTimetable.noLessons'),
      _ => null,
    };
    return Panel(
      highlighted: isToday,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Semantics(
              header: true,
              child: Text(
                i18n.weekdayAndDate(day.date),
                style: text.titleMedium,
              ),
            ),
            if (isToday) Tag(i18n.t('childTimetable.today')),
          ],
        ),
        const SizedBox(height: 8),
        if (nothing != null) Text(nothing, style: text.bodySmall),
        for (final (index, lesson) in day.lessons.indexed) ...[
          if (index > 0)
            Divider(height: 16, color: context.tokens('neutral-200')),
          _Lesson(lesson),
        ],
      ],
    );
  }
}

class _Lesson extends StatelessWidget {
  const _Lesson(this.lesson);

  final Lesson lesson;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final (who, color) = switch (lesson) {
      Lesson(cancelled: true) => (
        i18n.t('childTimetable.cancelled'),
        'warning-800',
      ),
      Lesson(:final coverTeacher?) => (
        i18n.t('childTimetable.coverTeacher', {'name': coverTeacher}),
        'primary-800',
      ),
      Lesson(:final teacher) => (
        teacher ?? i18n.t('childTimetable.teacherToCome'),
        null,
      ),
    };
    // Read aloud as one: the time, the subject and who teaches it.
    return MergeSemantics(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('${lesson.period}, ${lesson.time}', style: text.bodySmall),
          Text(
            lesson.subject,
            style: text.bodyLarge!.copyWith(
              fontWeight: FontWeight.w600,
              color: lesson.cancelled ? context.tokens('neutral-600') : null,
              decoration: lesson.cancelled ? TextDecoration.lineThrough : null,
            ),
          ),
          Text(
            who,
            style: color == null
                ? text.bodySmall
                : text.titleSmall!.copyWith(color: context.tokens(color)),
          ),
        ],
      ),
    );
  }
}
