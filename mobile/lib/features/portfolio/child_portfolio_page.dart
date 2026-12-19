import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../app/theme.dart';
import '../../core/i18n/i18n.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/panel.dart';
import '../../core/widgets/resource_page.dart';
import 'portfolio.dart';

/// One child's growth timeline: entries others shared with the guardian, and
/// the guardian's own (planning report v1.1, section 5). The server decides
/// what is visible. Counts are plain numbers, never a score or a comparison.
class ChildPortfolioPage extends StatelessWidget {
  const ChildPortfolioPage({required this.childId, super.key});

  final String childId;

  @override
  Widget build(BuildContext context) {
    return ResourcePage<StudentPortfolio>(
      path: '/portfolio/students/$childId',
      parse: StudentPortfolio.fromJson,
      notFound: context.i18n.t('portfolio.notFound'),
      children: (context, data, reload) {
        final i18n = context.i18n;
        final text = Theme.of(context).textTheme;
        final year = data.schoolYear;
        final yearCounts = _counts(i18n, data.thisYear);
        return [
          _MarkSeen(childId: childId, asOf: data.seenAsOf),
          Semantics(
            header: true,
            child: Text(i18n.t('portfolio.title'), style: text.headlineSmall),
          ),
          Text(data.childName, style: text.bodyMedium),
          const SizedBox(height: 16),
          if (data.entries.isEmpty)
            MessageBox(i18n.t('portfolio.empty'))
          else if (year != null && yearCounts.isNotEmpty) ...[
            Text(
              i18n.t('portfolio.thisYear', {
                'year': year.name,
                'counts': yearCounts,
              }),
              style: text.bodyMedium,
            ),
            const SizedBox(height: 8),
          ],
          for (final (month, entries) in data.byMonth) ...[
            const SizedBox(height: 8),
            Semantics(
              header: true,
              child: Text(i18n.month(month), style: text.titleMedium),
            ),
            _MonthCounts(entries),
            const SizedBox(height: 8),
            for (final entry in entries) ...[
              _EntryCard(
                entry,
                childName: data.childName,
                key: ValueKey(entry.id),
              ),
              const SizedBox(height: 12),
            ],
          ],
          const SizedBox(height: 8),
          Text(i18n.t('mobile.portfolioOnWebsite'), style: text.bodySmall),
        ];
      },
    );
  }
}

/// "5 activities, 3 interests"
String _counts(I18n i18n, Iterable<PortfolioEntry> entries) => [
  for (final (kind, n) in countKinds(entries))
    i18n.count(kindCounts[kind]!.$1, kindCounts[kind]!.$2, n),
].join(i18n.t('common.listSeparator'));

class _MonthCounts extends StatelessWidget {
  const _MonthCounts(this.entries);

  final List<PortfolioEntry> entries;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final counts = _counts(i18n, entries);
    if (counts.isEmpty) return const SizedBox.shrink();
    return Text(
      [
        counts,
        // The reader's own drafts are listed too: say why the number is smaller.
        if (!entries.every((entry) => entry.isCounted))
          i18n.t('portfolio.onlyShared'),
      ].join(' · '),
      style: Theme.of(context).textTheme.bodySmall,
    );
  }
}

/// Tells the server the guardian has seen the list as it was at `asOf`, so
/// "new" marks clear next time. Nothing on the screen changes; a failure
/// only leaves the marks on.
class _MarkSeen extends StatefulWidget {
  const _MarkSeen({required this.childId, required this.asOf});

  final String childId;
  final String asOf;

  @override
  State<_MarkSeen> createState() => _MarkSeenState();
}

class _MarkSeenState extends State<_MarkSeen> {
  @override
  void initState() {
    super.initState();
    _send();
  }

  @override
  void didUpdateWidget(_MarkSeen old) {
    super.didUpdateWidget(old);
    if (old.asOf != widget.asOf) _send();
  }

  void _send() => WidgetsBinding.instance.addPostFrameCallback((_) {
    if (mounted) _tell();
  });

  void _tell() {
    context.session
        .send(
          'POST',
          '/seen',
          body: {
            'topic': 'portfolio',
            'student': widget.childId,
            'as_of': widget.asOf,
          },
        )
        .ignore();
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}

class _EntryCard extends StatelessWidget {
  const _EntryCard(this.entry, {required this.childName, super.key});

  final PortfolioEntry entry;
  final String childName;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    return Panel(
      highlighted: entry.isNew,
      children: [
        Text(
          [
            i18n.date(entry.occurredOn),
            i18n.t(kindLabels[entry.kind] ?? entry.kind),
            i18n.t(contextLabels[entry.context] ?? entry.context),
          ].join(' · '),
          style: text.bodySmall,
        ),
        const SizedBox(height: 4),
        Wrap(
          spacing: 8,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Semantics(
              header: true,
              child: Text(entry.title, style: text.titleMedium),
            ),
            if (entry.isNew) Tag(i18n.t('whatsNew.new')),
          ],
        ),
        Text(
          entry.isMine
              ? i18n.t('portfolio.byYou')
              : i18n.t('portfolio.by', {
                  'name': entry.authorName,
                  'role': i18n.t(
                    roleLabels[entry.authorRole] ?? entry.authorRole,
                  ),
                }),
          style: text.bodySmall,
        ),
        if (entry.isMine) ...[const SizedBox(height: 8), _Status(entry)],
        const SizedBox(height: 12),
        ..._fields(context, entry, childName),
        if (entry.revision > 1 && entry.revisedAt != null) ...[
          const SizedBox(height: 12),
          MessageBox(
            [
              i18n.t('portfolio.revised', {
                'date': i18n.date(entry.revisedAt!),
              }),
              if (entry.revisionReason case final reason?)
                i18n.t('portfolio.revisedReason', {'reason': reason}),
            ].join(' '),
          ),
        ],
        if (entry.isMine && entry.status == 'withdrawn') ...[
          const SizedBox(height: 12),
          MessageBox(
            [
              i18n.t('portfolio.withdrawnNote', {
                'date': switch (entry.withdrawnAt) {
                  final date? => i18n.date(date),
                  null => '',
                },
              }),
              if (entry.withdrawalReason case final reason?)
                i18n.t('portfolio.revisedReason', {'reason': reason}),
            ].join(' '),
            tone: MessageTone.warning,
          ),
        ],
        if (entry.earlierVersions > 0)
          _EarlierVersions(entry, childName: childName),
      ],
    );
  }
}

/// What happened, kept apart from what it might show; then the child's own
/// words and a next step, when there are any.
List<Widget> _fields(BuildContext context, EntryContent entry, String name) {
  final i18n = context.i18n;
  final text = Theme.of(context).textTheme;
  final fields = [
    (i18n.t('portfolio.field.observation'), entry.observation, false),
    if (entry.interpretation case final value?)
      (i18n.t('portfolio.field.interpretation'), value, false),
    if (entry.studentWords case final value?)
      (i18n.t('portfolio.field.studentWords', {'name': name}), value, true),
    if (entry.nextStep case final value?)
      (i18n.t('portfolio.field.nextStep'), value, false),
  ];
  return [
    for (final (index, (label, value, quote)) in fields.indexed)
      Padding(
        // Space between fields only, not after the last.
        padding: EdgeInsets.only(top: index == 0 ? 0 : 12),
        child: MergeSemantics(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(label, style: text.titleSmall),
              if (quote)
                Container(
                  padding: const EdgeInsets.only(left: 12),
                  decoration: BoxDecoration(
                    border: Border(
                      left: BorderSide(
                        color: context.tokens('primary-300'),
                        width: 4,
                      ),
                    ),
                  ),
                  child: Text(value, style: text.bodyMedium),
                )
              else
                Text(value, style: text.bodyMedium),
            ],
          ),
        ),
      ),
  ];
}

/// For the guardian's own entries: a private draft, shared with whom, or withdrawn.
class _Status extends StatelessWidget {
  const _Status(this.entry);

  final PortfolioEntry entry;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    return Align(
      alignment: AlignmentDirectional.centerStart,
      child: Tag(switch (entry.status) {
        'draft' => i18n.t('portfolio.status.draft'),
        'withdrawn' => i18n.t('portfolio.status.withdrawn'),
        _ => i18n.t('portfolio.status.sharedWith', {
          'names': entry.audience.join(i18n.t('common.listSeparator')),
        }),
      }),
    );
  }
}

/// A shared entry's earlier versions, loaded only when opened.
class _EarlierVersions extends StatefulWidget {
  const _EarlierVersions(this.entry, {required this.childName});

  final PortfolioEntry entry;
  final String childName;

  @override
  State<_EarlierVersions> createState() => _EarlierVersionsState();
}

class _EarlierVersionsState extends State<_EarlierVersions> {
  bool _open = false;
  List<EntryVersion>? _versions;
  Object? _failure;

  Future<void> _load() async {
    setState(() {
      _versions = null;
      _failure = null;
    });
    try {
      final response = await context.session.send(
        'GET',
        '/portfolio/entries/${widget.entry.id}/revisions',
      );
      if (!mounted) return;
      setState(
        () => _versions = [
          for (final version in response['data'] as List)
            EntryVersion.fromJson(version as Map<String, dynamic>),
        ],
      );
    } on Exception catch (error) {
      if (mounted) setState(() => _failure = error);
    }
  }

  void _toggle() {
    setState(() => _open = !_open);
    if (_open) _load();
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final count = widget.entry.earlierVersions;
    final versions = _versions;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: Semantics(
            expanded: _open,
            child: TextButton(
              onPressed: _toggle,
              child: Text(
                _open
                    ? i18n.t('portfolio.hideEarlier')
                    : i18n.count(
                        'portfolio.showEarlier.one',
                        'portfolio.showEarlier.other',
                        count,
                      ),
              ),
            ),
          ),
        ),
        if (_open)
          if (_failure case final failure?)
            RetryMessage(message: i18n.error(failure), onRetry: _load)
          else if (versions == null)
            const Padding(padding: EdgeInsets.all(8), child: LoadingMessage())
          else
            for (final version in versions) ...[
              const SizedBox(height: 8),
              _Version(version, childName: widget.childName),
            ],
      ],
    );
  }
}

class _Version extends StatelessWidget {
  const _Version(this.version, {required this.childName});

  final EntryVersion version;
  final String childName;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: context.tokens('neutral-50'),
        border: Border.all(color: context.tokens('neutral-200')),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            [
              i18n.t('portfolio.version', {'number': version.revision}),
              i18n.t('portfolio.replacedOn', {
                'date': i18n.date(version.replacedAt),
              }),
            ].join(' · '),
            style: text.titleSmall,
          ),
          if (version.reason case final reason?)
            Text(
              i18n.t('portfolio.revisedReason', {'reason': reason}),
              style: text.bodySmall,
            ),
          const SizedBox(height: 8),
          Text(
            [
              i18n.date(version.occurredOn),
              i18n.t(kindLabels[version.kind] ?? version.kind),
              i18n.t(contextLabels[version.context] ?? version.context),
            ].join(' · '),
            style: text.bodySmall,
          ),
          Text(
            version.title,
            style: text.bodyLarge!.copyWith(fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 8),
          ..._fields(context, version, childName),
        ],
      ),
    );
  }
}
