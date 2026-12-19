import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../app/theme.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/panel.dart';
import '../../core/widgets/resource_page.dart';
import 'marks_chart.dart';
import 'published_report_page.dart';
import 'report.dart';

/// One child's published reports, newest first.
class ChildReportsPage extends StatelessWidget {
  const ChildReportsPage({required this.childId, super.key});

  final String childId;

  @override
  Widget build(BuildContext context) {
    return ResourcePage<ChildReports>(
      path: '/my/children/$childId/reports',
      parse: ChildReports.fromJson,
      notFound: context.i18n.t('parent.childNotLinked'),
      children: (context, data, reload) {
        final i18n = context.i18n;
        final text = Theme.of(context).textTheme;
        return [
          Semantics(
            header: true,
            child: Text(
              i18n.t('childReports.title'),
              style: text.headlineSmall,
            ),
          ),
          Text(data.childName, style: text.bodyMedium),
          const SizedBox(height: 16),
          if (data.reports.isEmpty) MessageBox(i18n.t('childReports.none')),
          for (final report in data.reports) ...[
            _ReportTile(
              report,
              onOpen: () async {
                await Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => PublishedReportPage(
                      childId: childId,
                      reportId: report.id,
                    ),
                  ),
                );
                await reload();
              },
            ),
            const SizedBox(height: 12),
          ],
          if (data.reports.isNotEmpty) ...[
            const SizedBox(height: 12),
            MarksByMonth(data.reports),
          ],
        ];
      },
    );
  }
}

class _ReportTile extends StatelessWidget {
  const _ReportTile(this.report, {required this.onOpen});

  final ReportSummary report;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final details = [
      if (report.revision > 1)
        i18n.t('childReports.corrected', {'revision': report.revision}),
      if (report.archived) i18n.t('childReports.archived'),
      if (report.receivedAt case final date?)
        i18n.t('receipt.receivedOn', {'date': i18n.date(date)}),
    ];
    return Material(
      color: context.tokens('white'),
      shape: RoundedRectangleBorder(
        side: BorderSide(color: context.tokens('neutral-200')),
        borderRadius: BorderRadius.circular(8),
      ),
      clipBehavior: Clip.antiAlias,
      child: Semantics(
        button: true,
        child: InkWell(
          onTap: onOpen,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 8,
                        runSpacing: 4,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(report.period.name, style: text.titleMedium),
                          if (report.receivedAt == null)
                            Tag(i18n.t('receipt.new')),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        i18n.dateRange(
                          report.period.startsOn,
                          report.period.endsOn,
                        ),
                        style: text.bodySmall,
                      ),
                      if (details.isNotEmpty)
                        Text(details.join(' · '), style: text.bodySmall),
                    ],
                  ),
                ),
                Icon(Icons.chevron_right, color: context.tokens('neutral-600')),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
