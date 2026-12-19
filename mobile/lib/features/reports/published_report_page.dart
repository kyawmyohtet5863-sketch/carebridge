import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../app/theme.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/panel.dart';
import '../../core/widgets/resource_page.dart';
import '../attendance/attendance_counts.dart';
import '../requests/new_request_page.dart';
import 'pdf_button.dart';
import 'receipt_panel.dart';
import 'report.dart';

/// One report exactly as the school published it. Labels follow the reader's
/// language; marks, names and comments stay as published (planning report
/// v1.1, section 7). A corrected report says so, with the school's reason, and
/// opens the version it replaced (section 5).
class PublishedReportPage extends StatefulWidget {
  const PublishedReportPage({
    required this.childId,
    required this.reportId,
    super.key,
  });

  final String childId;
  final String reportId;

  @override
  State<PublishedReportPage> createState() => _PublishedReportPageState();
}

class _PublishedReportPageState extends State<PublishedReportPage> {
  /// An earlier version, or null for the current one.
  int? _revision;

  void _show(int? revision) => setState(() => _revision = revision);

  @override
  Widget build(BuildContext context) {
    final path = '/my/children/${widget.childId}/reports/${widget.reportId}';
    final revision = _revision;
    return ResourcePage<PublishedReport>(
      path: revision == null ? path : '$path?revision=$revision',
      parse: PublishedReport.fromJson,
      notFound: context.i18n.t('report.notFound'),
      children: (context, report, reload) {
        final i18n = context.i18n;
        final text = Theme.of(context).textTheme;
        return [
          ..._notes(context, report),
          Text(
            i18n.t('report.kicker', {'period': report.period.name}),
            style: text.bodySmall,
          ),
          Semantics(
            header: true,
            child: Text(report.childName, style: text.headlineSmall),
          ),
          Text(report.section, style: text.bodySmall),
          Text(
            i18n.t('report.studentNumber', {'number': report.studentNumber}),
            style: text.bodySmall,
          ),
          const SizedBox(height: 16),
          _Subjects(report),
          const SizedBox(height: 16),
          _Attendance(report),
          if (report.generalComment case final comment?) ...[
            const SizedBox(height: 16),
            Panel(
              children: [
                _Title(i18n.t('report.generalComment')),
                const SizedBox(height: 4),
                Text(comment, style: text.bodyMedium),
              ],
            ),
          ],
          const SizedBox(height: 16),
          Text(
            [
              i18n.t('report.publishedBy', {
                'name': report.publishedBy,
                'date': i18n.date(report.publishedAt),
              }),
              if (report.revision > 1)
                i18n.t('report.correctedVersion', {
                  'revision': report.revision,
                }),
            ].join(' · '),
            style: text.bodySmall,
          ),
          const SizedBox(height: 16),
          ReceiptPanel(
            key: const ValueKey('receipt'),
            report: report,
            path: path,
            reload: reload,
          ),
          const SizedBox(height: 16),
          // The version on the screen, also an earlier one.
          PdfButton(path: '$path/pdf?revision=${report.revision}'),
          const SizedBox(height: 8),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: OutlinedButton(
              onPressed: () => askSchool(
                context,
                child: (id: widget.childId, name: report.childName),
                topic: 'report',
                about: report.period.name,
              ),
              child: Text(i18n.t('report.ask')),
            ),
          ),
        ];
      },
    );
  }

  List<Widget> _notes(BuildContext context, PublishedReport report) {
    final i18n = context.i18n;
    return [
      if (report.archived) ...[
        MessageBox(i18n.t('report.archivedNote')),
        const SizedBox(height: 12),
      ],
      if (report.isEarlierVersion) ...[
        MessageBox(
          '${i18n.t('report.earlierTitle')}\n${i18n.t('report.earlierText')}',
          tone: MessageTone.warning,
        ),
        TextButton(
          onPressed: () => _show(null),
          child: Text(i18n.t('report.seeCurrent')),
        ),
        const SizedBox(height: 8),
      ],
      if (report.correction case final correction?) ...[
        MessageBox(
          [
            i18n.t('report.correctionTitle'),
            i18n.t('report.correctionText', {
              'date': i18n.date(correction.replacesDate),
            }),
            if (correction.reason case final reason?)
              i18n.t('report.correctionReason', {'reason': reason}),
          ].join('\n'),
        ),
        TextButton(
          onPressed: () => _show(correction.replacesRevision),
          child: Text(i18n.t('report.seeEarlier')),
        ),
        const SizedBox(height: 8),
      ],
    ];
  }
}

class _Title extends StatelessWidget {
  const _Title(this.title);

  final String title;

  @override
  Widget build(BuildContext context) => Semantics(
    header: true,
    child: Text(title, style: Theme.of(context).textTheme.titleSmall),
  );
}

/// A block per subject: the website's table does not fit on a phone.
class _Subjects extends StatelessWidget {
  const _Subjects(this.report);

  final PublishedReport report;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    return Panel(
      children: [
        _Title(i18n.t('report.caption')),
        const SizedBox(height: 12),
        for (final (index, subject) in report.subjects.indexed) ...[
          if (index > 0)
            Divider(height: 24, color: context.tokens('neutral-200')),
          _Subject(subject),
        ],
        if (report.gradeBands.isNotEmpty) ...[
          const SizedBox(height: 16),
          Text(
            [
              i18n.t('grades.key'),
              [
                for (final band in report.gradeBands)
                  if (band.meaning case final meaning?)
                    i18n.t('grades.fromWithMeaning', {
                      'grade': band.grade,
                      'percent': band.fromPercent,
                      'meaning': meaning,
                    })
                  else
                    i18n.t('grades.from', {
                      'grade': band.grade,
                      'percent': band.fromPercent,
                    }),
              ].join(' · '),
            ].join(' '),
            style: text.bodySmall,
          ),
        ],
      ],
    );
  }
}

class _Subject extends StatelessWidget {
  const _Subject(this.subject);

  final SubjectResult subject;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final mark = switch (subject) {
      SubjectResult(notAssessed: true) => i18n.t('report.notAssessed'),
      SubjectResult(mark: null) => '—',
      _ => '${subject.mark} / ${subject.maxMark}',
    };
    // Read aloud as one: the subject, its mark, its grade and the comment.
    return MergeSemantics(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            spacing: 16,
            children: [
              Text(
                subject.name,
                style: text.bodyLarge!.copyWith(fontWeight: FontWeight.w600),
              ),
              Text(mark, style: text.bodyLarge),
            ],
          ),
          if (subject.grade case final grade?)
            Text('${i18n.t('report.grade')} $grade', style: text.titleSmall),
          if (subject.comment case final comment?) ...[
            const SizedBox(height: 4),
            Text(i18n.t('report.teacherComment'), style: text.bodySmall),
            Text(comment, style: text.bodyMedium),
          ],
        ],
      ),
    );
  }
}

class _Attendance extends StatelessWidget {
  const _Attendance(this.report);

  final PublishedReport report;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final ExamPeriod(:startsOn, :endsOn) = report.period;
    return Panel(
      children: [
        _Title(
          i18n.t('report.attendance', {
            'range': i18n.dateRange(startsOn, endsOn),
          }),
        ),
        const SizedBox(height: 12),
        AttendanceCounts(report.attendance),
      ],
    );
  }
}
