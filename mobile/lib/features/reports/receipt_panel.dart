import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/panel.dart';
import 'report.dart';

/// "I have received this report", below the report so it is read first. It says
/// plainly that this is not agreement (planning report v1.1, section 3). Only
/// the current version can be confirmed.
class ReceiptPanel extends StatefulWidget {
  const ReceiptPanel({
    required this.report,
    required this.path,
    required this.reload,
    super.key,
  });

  final PublishedReport report;

  /// The report in the API, e.g. /my/children/s-1/reports/r-1
  final String path;
  final Future<void> Function() reload;

  @override
  State<ReceiptPanel> createState() => _ReceiptPanelState();
}

class _ReceiptPanelState extends State<ReceiptPanel> {
  bool _sending = false;
  Object? _failure;

  Future<void> _confirm() async {
    setState(() {
      _sending = true;
      _failure = null;
    });
    Object? failure;
    try {
      await context.session.send(
        'POST',
        '${widget.path}/receipt',
        body: {'revision': widget.report.revision},
      );
    } on Exception catch (error) {
      failure = error;
    }
    // Also after a failure: if the school just published a correction, show it.
    if (mounted) await widget.reload();
    if (!mounted) return;
    setState(() {
      _sending = false;
      _failure = failure;
    });
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final more = Text(i18n.t('mobile.reportOnWebsite'), style: text.bodySmall);

    if (widget.report.receivedAt case final date?) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          MessageBox(i18n.t('receipt.confirmed', {'date': i18n.date(date)})),
          const SizedBox(height: 16),
          more,
        ],
      );
    }
    if (widget.report.isEarlierVersion) return more;

    return Panel(
      children: [
        if (_failure case final failure?) ...[
          MessageBox(i18n.error(failure), tone: MessageTone.error),
          const SizedBox(height: 12),
        ],
        Text(i18n.t('receipt.explain'), style: text.bodyMedium),
        const SizedBox(height: 12),
        FilledButton(
          onPressed: _sending ? null : _confirm,
          child: Text(i18n.t('receipt.confirm'), textAlign: TextAlign.center),
        ),
        const SizedBox(height: 12),
        more,
      ],
    );
  }
}
