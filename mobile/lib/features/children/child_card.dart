import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../app/theme.dart';
import '../../core/widgets/message_box.dart';
import 'child.dart';

class ChildCard extends StatelessWidget {
  const ChildCard(this.child, {super.key});

  final Child child;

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

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: context.tokens('white'),
        border: Border.all(color: context.tokens('neutral-200')),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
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
                _Badge(i18n.t('receipt.newCount', {'count': child.newReports})),
            ],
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
          ],
          for (final item in news) ...[
            const SizedBox(height: 8),
            Row(
              children: [
                Icon(
                  Icons.circle,
                  size: 8,
                  color: context.tokens('accent-700'),
                ),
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
      ),
    );
  }
}

class _Badge extends StatelessWidget {
  const _Badge(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: context.tokens('accent-50'),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelSmall!
            .copyWith(color: context.tokens('accent-900')),
      ),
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
