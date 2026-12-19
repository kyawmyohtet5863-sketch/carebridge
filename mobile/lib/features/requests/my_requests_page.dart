import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../app/theme.dart';
import '../../core/widgets/mark_seen.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/panel.dart';
import '../../core/widgets/resource_page.dart';
import 'new_request_page.dart';
import 'request.dart';

/// The guardian's requests to the school and the school's answers, newest
/// first, 25 a page. As on the website, it never suggests a quick reply or a
/// message when the school answers: neither exists.
class MyRequestsPage extends StatefulWidget {
  const MyRequestsPage({required this.children, super.key});

  /// The children a new request can be about.
  final List<RequestChild> children;

  @override
  State<MyRequestsPage> createState() => _MyRequestsPageState();
}

class _MyRequestsPageState extends State<MyRequestsPage> {
  int _page = 1;

  /// A request was just sent.
  bool _saved = false;

  Future<void> _new(Future<void> Function() reload) async {
    setState(() => _saved = false);
    final sent = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => NewRequestPage(children: widget.children),
      ),
    );
    if (sent != true || !mounted) return;
    setState(() => _saved = true);
    // The new request is the first of the first page.
    if (_page == 1) {
      await reload();
    } else {
      setState(() => _page = 1);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ResourcePage<MyRequests>(
      path: '/my/requests?page=$_page',
      parse: MyRequests.fromJson,
      wholeAnswer: true,
      children: (context, data, reload) {
        final i18n = context.i18n;
        final text = Theme.of(context).textTheme;
        final seenAsOf = data.seenAsOf;
        return [
          Semantics(
            header: true,
            child: Text(i18n.t('myRequests.title'), style: text.headlineSmall),
          ),
          const SizedBox(height: 8),
          Text(i18n.t('myRequests.intro'), style: text.bodyMedium),
          const SizedBox(height: 8),
          MessageBox(i18n.t('myRequests.urgent'), tone: MessageTone.warning),
          const SizedBox(height: 12),
          if (widget.children.isNotEmpty)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton.icon(
                onPressed: () => _new(reload),
                icon: const Icon(Icons.add),
                label: Text(i18n.t('myRequests.new')),
              ),
            ),
          if (_saved) ...[
            const SizedBox(height: 12),
            MessageBox(i18n.t('myRequests.saved'), tone: MessageTone.info),
          ],
          const SizedBox(height: 24),
          Semantics(
            header: true,
            child: Text(i18n.t('myRequests.sent'), style: text.titleLarge),
          ),
          const SizedBox(height: 12),
          if (data.requests.isEmpty)
            MessageBox(i18n.t('myRequests.none'))
          else
            for (final request in data.requests) ...[
              _RequestCard(request, reload: reload),
              const SizedBox(height: 16),
            ],
          if (data.pages > 1)
            _Pages(
              data,
              onPage: (page) => setState(() {
                _page = page;
                _saved = false;
              }),
            ),
          // Newest first, so the first page is where new answers show.
          if (data.page == 1 && seenAsOf != null)
            MarkSeen(const {'topic': 'requests'}, asOf: seenAsOf),
        ];
      },
    );
  }
}

class _RequestCard extends StatefulWidget {
  const _RequestCard(this.request, {required this.reload});

  final FamilyRequest request;
  final Future<void> Function() reload;

  @override
  State<_RequestCard> createState() => _RequestCardState();
}

class _RequestCardState extends State<_RequestCard> {
  bool _sending = false;
  Object? _failure;

  Future<void> _withdraw() async {
    final i18n = context.i18n;
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        content: Text(i18n.t('myRequests.withdrawConfirm')),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: Text(i18n.t('common.cancel')),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: Text(i18n.t('myRequests.withdraw')),
          ),
        ],
      ),
    );
    if (sure != true || !mounted) return;
    setState(() {
      _sending = true;
      _failure = null;
    });
    try {
      await context.session.send(
        'POST',
        '/my/requests/${widget.request.id}/withdraw',
      );
      await widget.reload();
    } on Exception catch (error) {
      if (mounted) setState(() => _failure = error);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final request = widget.request;
    final failure = _failure;
    final owner = request.owner;
    final outcome = request.outcome;

    return Panel(
      highlighted: request.isNew,
      children: [
        Semantics(
          header: true,
          child: Text(
            '${i18n.t(requestTypeLabels[request.type] ?? request.type)} · '
            '${i18n.t(requestTopicLabels[request.topic] ?? request.topic)}',
            style: text.titleMedium,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          [
            request.childName,
            i18n.t('familyRequest.sentOn', {
              'date': i18n.date(request.submittedAt),
            }),
            if (request.relatedOn case final day?)
              i18n.t('familyRequest.about', {'date': i18n.date(day)}),
          ].join(' · '),
          style: text.bodySmall,
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 4,
          children: [
            if (request.isNew) Tag(i18n.t('whatsNew.newAnswer')),
            Tag(i18n.t(requestStatusLabels[request.status] ?? request.status)),
          ],
        ),
        const SizedBox(height: 8),
        Text(request.details, style: text.bodyMedium),
        if (request.status == 'submitted') ...[
          const SizedBox(height: 8),
          Text(i18n.t('myRequests.waiting'), style: text.bodySmall),
        ],
        if (request.status == 'in_progress' && owner != null) ...[
          const SizedBox(height: 8),
          Text(
            i18n.t('familyRequest.handledBy', {'name': owner}),
            style: text.bodySmall,
          ),
        ],
        if (outcome != null) ...[
          const SizedBox(height: 12),
          _Answer(request, outcome: outcome),
        ],
        if (failure != null) ...[
          const SizedBox(height: 8),
          MessageBox(i18n.error(failure), tone: MessageTone.error),
        ],
        if (request.isOpen) ...[
          const SizedBox(height: 12),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: OutlinedButton(
              onPressed: _sending ? null : _withdraw,
              child: Text(i18n.t('myRequests.withdraw')),
            ),
          ),
        ],
      ],
    );
  }
}

/// The school's answer.
class _Answer extends StatelessWidget {
  const _Answer(this.request, {required this.outcome});

  final FamilyRequest request;
  final String outcome;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final ink = context.tokens('accent-900');
    final resolvedAt = request.resolvedAt;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: context.tokens('accent-50'),
        border: Border.all(color: context.tokens('accent-200')),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            i18n.t(requestOutcomeLabels[outcome] ?? outcome),
            style: text.titleSmall!.copyWith(color: ink),
          ),
          if (request.response case final response?) ...[
            const SizedBox(height: 4),
            Text(response, style: text.bodyMedium!.copyWith(color: ink)),
          ],
          const SizedBox(height: 4),
          Text(
            i18n.t('familyRequest.answeredBy', {
              'name': request.owner ?? '—',
              'date': resolvedAt == null ? '' : i18n.date(resolvedAt),
            }),
            style: text.bodySmall!.copyWith(color: ink),
          ),
        ],
      ),
    );
  }
}

class _Pages extends StatelessWidget {
  const _Pages(this.data, {required this.onPage});

  final MyRequests data;
  final ValueChanged<int> onPage;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          i18n.t('pagination.summary', {
            'page': data.page,
            'pages': data.pages,
            'total': data.total,
          }),
          style: Theme.of(context).textTheme.bodySmall,
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 8),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: 8,
          runSpacing: 8,
          children: [
            OutlinedButton(
              onPressed: data.page > 1 ? () => onPage(data.page - 1) : null,
              child: Text(i18n.t('pagination.previous')),
            ),
            OutlinedButton(
              onPressed: data.page < data.pages
                  ? () => onPage(data.page + 1)
                  : null,
              child: Text(i18n.t('pagination.next')),
            ),
          ],
        ),
      ],
    );
  }
}
