import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../app/theme.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/panel.dart';
import '../attendance/child_attendance_page.dart';
import '../portfolio/child_portfolio_page.dart';
import '../reports/child_reports_page.dart';
import '../support/child_support_page.dart';
import '../timetable/child_timetable_page.dart';
import 'child.dart';
import 'child_profile_page.dart';

class ChildCard extends StatelessWidget {
  const ChildCard(this.child, {required this.onOpen, super.key});

  final Child child;

  /// Opens a page about this child.
  final ValueChanged<Widget> onOpen;

  Widget _link(String label, String readAloud, Widget page) => OutlinedButton(
    onPressed: () => onOpen(page),
    child: Text(label, semanticsLabel: readAloud),
  );

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final news = [
      if (child.newEntries > 0)
        i18n.count(
          'whatsNew.entries.one',
          'whatsNew.entries.other',
          child.newEntries,
        ),
      if (child.newAnswers > 0)
        i18n.count(
          'whatsNew.answers.one',
          'whatsNew.answers.other',
          child.newAnswers,
        ),
    ];

    return Panel(
      children: [
        Semantics(
          header: true,
          child: Text(child.name, style: text.titleMedium),
        ),
        Text(
          [
            child.section ?? i18n.t('parent.notEnrolled'),
            if (!child.isActive) i18n.t('parent.noLongerEnrolled'),
          ].join(' · '),
          style: text.bodySmall,
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              child.publishedReports == 0
                  ? i18n.t('parent.noReports')
                  : i18n.count(
                      'parent.reportCount.one',
                      'parent.reportCount.other',
                      child.publishedReports,
                    ),
              style: text.bodySmall,
            ),
            if (child.newReports > 0)
              Tag(i18n.t('receipt.newCount', {'count': child.newReports})),
          ],
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            if (child.publishedReports > 0)
              _link(
                i18n.t('parent.reports'),
                i18n.t('parent.reportsFor', {'name': child.name}),
                ChildReportsPage(childId: child.id),
              ),
            _link(
              i18n.t('parent.attendance'),
              i18n.t('parent.attendanceFor', {'name': child.name}),
              ChildAttendancePage(child),
            ),
            if (child.isActive && child.section != null)
              _link(
                i18n.t('childTimetable.title'),
                i18n.t('parent.timetableFor', {'name': child.name}),
                ChildTimetablePage(child),
              ),
            // As on the website: only while the child is at the school.
            if (child.isActive)
              _link(
                i18n.t('portfolio.title'),
                i18n.t('parent.portfolioFor', {'name': child.name}),
                ChildPortfolioPage(childId: child.id),
              ),
            if (child.isActive)
              _link(
                i18n.t('support.title'),
                i18n.t('support.openFor', {'name': child.name}),
                ChildSupportPage(childId: child.id),
              ),
          ],
        ),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: TextButton(
            onPressed: () => onOpen(ChildProfilePage(childId: child.id)),
            child: Text(
              i18n.t('parent.detailsWrong'),
              semanticsLabel: i18n.t('parent.detailsWrongFor', {
                'name': child.name,
              }),
            ),
          ),
        ),
        if (child.goalsToAnswer > 0) ...[
          const SizedBox(height: 12),
          MessageBox(
            i18n.count(
              'parent.goalsToAnswer.one',
              'parent.goalsToAnswer.other',
              child.goalsToAnswer,
            ),
            tone: MessageTone.warning,
          ),
          if (child.isActive)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton(
                onPressed: () => onOpen(ChildSupportPage(childId: child.id)),
                child: Text(
                  i18n.t('parent.goalsToAnswerLink'),
                  semanticsLabel: i18n.t('parent.goalsToAnswerFor', {
                    'name': child.name,
                  }),
                ),
              ),
            ),
        ],
        for (final item in news) ...[
          const SizedBox(height: 8),
          Row(
            children: [
              Icon(Icons.circle, size: 8, color: context.tokens('accent-700')),
              const SizedBox(width: 8),
              Expanded(child: Text(item, style: text.titleSmall)),
            ],
          ),
        ],
        if (child.nextSteps.isNotEmpty) ...[
          const SizedBox(height: 16),
          Text(i18n.t('parent.nextSteps'), style: text.titleSmall),
          for (final step in child.nextSteps) ...[
            const SizedBox(height: 8),
            _NextStepBox(step),
          ],
        ],
      ],
    );
  }
}

class _NextStepBox extends StatelessWidget {
  const _NextStepBox(this.step);

  final NextStep step;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final details = [
      if (step.responsibleIsYou)
        i18n.t('parent.nextStepWithYou')
      else if (step.responsible case final name?)
        i18n.t('parent.nextStepWith', {'name': name}),
      if (step.followUpOn case final date?)
        i18n.t('parent.nextStepFollowUp', {'date': i18n.dayAndMonth(date)}),
    ];
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: context.tokens('neutral-50'),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(step.title, style: text.titleSmall),
          Text(
            step.action,
            style: text.bodySmall!.copyWith(
              color: context.tokens('neutral-700'),
            ),
          ),
          if (details.isNotEmpty)
            Text(details.join(' · '), style: text.bodySmall),
        ],
      ),
    );
  }
}
