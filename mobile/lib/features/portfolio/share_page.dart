import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/page_frame.dart';
import 'portfolio.dart';

/// Choose who sees an entry, from the child's verified guardians and current
/// teachers, and confirm the child agreed (planning report v1.1, section 5).
/// Only people the school's sharing rule allows are offered; the server
/// checks again. It says plainly what withdrawing later can and cannot undo.
/// Closes with `true` once shared.
class SharePage extends StatefulWidget {
  const SharePage({
    required this.entry,
    required this.circle,
    required this.sharing,
    required this.childName,
    super.key,
  });

  final PortfolioEntry entry;
  final List<CircleMember> circle;
  final SharingRule sharing;
  final String childName;

  @override
  State<SharePage> createState() => _SharePageState();
}

class _SharePageState extends State<SharePage> {
  late final List<CircleMember> _offered = [
    for (final member in widget.circle)
      if (widget.sharing.allows(member.role)) member,
  ];
  late final Set<String> _chosen = _ticked();
  bool _agreed = false;
  bool _sending = false;
  Object? _failure;

  bool get _changing => widget.entry.status == 'shared';

  Set<String> _ticked() {
    if (_changing) {
      return {
        for (final person in widget.entry.audience)
          if (widget.sharing.allows(person.role)) person.id,
      };
    }
    return switch (widget.sharing.preselect) {
      'everyone' => {for (final member in _offered) member.id},
      'family' => {
        for (final member in _offered)
          if (member.role == 'guardian') member.id,
      },
      _ => {},
    };
  }

  Future<void> _share() async {
    setState(() {
      _sending = true;
      _failure = null;
    });
    try {
      await context.session.send(
        'POST',
        '/portfolio/entries/${widget.entry.id}/share',
        body: {
          // In the order shown, so the request is the same every time.
          'audience': [
            for (final member in _offered)
              if (_chosen.contains(member.id)) member.id,
          ],
          'student_agreed': _agreed,
        },
      );
      if (mounted) Navigator.of(context).pop(true);
    } on Exception catch (error) {
      if (mounted) {
        setState(() {
          _sending = false;
          _failure = error;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final sharing = widget.sharing;
    final separator = i18n.t('common.listSeparator');
    final failure = _failure;
    final audienceError = i18n.fieldError(failure, 'audience');
    final agreementError = i18n.fieldError(failure, 'student_agreed');
    final leftOut = [
      for (final role in ['guardian', 'teacher'])
        if (!sharing.paused &&
            !sharing.allows(role) &&
            widget.circle.any((member) => member.role == role))
          role,
    ];
    // People it was shared with whom the rule no longer allows: saving leaves them out.
    final dropped = [
      if (_changing)
        for (final person in widget.entry.audience)
          if (!sharing.allows(person.role)) person.name,
    ];
    final names = [
      for (final member in _offered)
        if (_chosen.contains(member.id)) member.name,
    ];

    return PageFrame(
      child: FormColumn(
        children: [
          Semantics(
            header: true,
            child: Text(
              i18n.t('portfolio.share.who'),
              style: text.headlineSmall,
            ),
          ),
          Text(widget.entry.title, style: text.bodyMedium),
          const SizedBox(height: 8),
          Text(i18n.t('portfolio.share.whoHint'), style: text.bodySmall),
          const SizedBox(height: 12),
          if (sharing.paused)
            MessageBox(
              i18n.t('portfolio.share.paused'),
              tone: MessageTone.warning,
            )
          else if (_offered.isEmpty)
            MessageBox(i18n.t('portfolio.share.nobody'))
          else
            for (final member in _offered)
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                value: _chosen.contains(member.id),
                onChanged: (on) => setState(
                  () => on == true
                      ? _chosen.add(member.id)
                      : _chosen.remove(member.id),
                ),
                title: Text(member.name),
                subtitle: Text(
                  [
                    i18n.t(
                      member.role == 'guardian'
                          ? 'portfolio.share.guardian'
                          : 'portfolio.share.teacher',
                    ),
                    if (member.detail.isNotEmpty) member.detail,
                  ].join(' · '),
                ),
              ),
          for (final role in leftOut) ...[
            const SizedBox(height: 8),
            Text(
              i18n.t(
                role == 'guardian'
                    ? 'portfolio.share.noFamily'
                    : 'portfolio.share.noTeachers',
              ),
              style: text.bodySmall,
            ),
          ],
          if (dropped.isNotEmpty) ...[
            const SizedBox(height: 8),
            MessageBox(
              i18n.t('portfolio.share.dropped', {
                'names': dropped.join(separator),
              }),
              tone: MessageTone.warning,
            ),
          ],
          if (audienceError != null) ...[
            const SizedBox(height: 8),
            MessageBox(audienceError, tone: MessageTone.error),
          ],
          if (names.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(
              i18n.t('portfolio.share.preview', {
                'names': names.join(separator),
              }),
              style: text.bodyMedium,
            ),
          ],
          const SizedBox(height: 12),
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            value: _agreed,
            onChanged: (on) => setState(() => _agreed = on ?? false),
            title: Text(
              i18n.t('portfolio.share.agreement', {'name': widget.childName}),
            ),
            subtitle: agreementError == null
                ? null
                : Text(
                    agreementError,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
          ),
          const SizedBox(height: 8),
          Text(i18n.t('portfolio.share.withdrawNote'), style: text.bodySmall),
          if (failure != null &&
              audienceError == null &&
              agreementError == null) ...[
            const SizedBox(height: 12),
            MessageBox(i18n.error(failure), tone: MessageTone.error),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _sending || _offered.isEmpty || sharing.paused
                ? null
                : _share,
            child: Text(
              i18n.t(
                _changing
                    ? 'portfolio.share.saveAudience'
                    : 'portfolio.share.submit',
              ),
            ),
          ),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: _sending ? null : () => Navigator.of(context).pop(false),
            child: Text(i18n.t('common.cancel')),
          ),
        ],
      ),
    );
  }
}
