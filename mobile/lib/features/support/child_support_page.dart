import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../app/theme.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/panel.dart';
import '../../core/widgets/resource_page.dart';
import '../portfolio/portfolio.dart' show roleLabels;
import 'support.dart';

/// A child's support goals and their timelines (planning report v1.1,
/// section 5). The guardian can agree to a goal or add a comment; a comment
/// is not agreement. Teachers do the other steps on the website.
class ChildSupportPage extends StatelessWidget {
  const ChildSupportPage({required this.childId, super.key});

  final String childId;

  @override
  Widget build(BuildContext context) {
    return ResourcePage<ChildSupport>(
      path: '/support/students/$childId',
      parse: ChildSupport.fromJson,
      notFound: context.i18n.t('support.notFound'),
      children: (context, data, reload) {
        final i18n = context.i18n;
        final text = Theme.of(context).textTheme;
        return [
          Semantics(
            header: true,
            child: Text(i18n.t('support.title'), style: text.headlineSmall),
          ),
          Text(data.childName, style: text.bodyMedium),
          const SizedBox(height: 8),
          Text(i18n.t('support.intro'), style: text.bodySmall),
          const SizedBox(height: 16),
          if (data.goals.isEmpty) MessageBox(i18n.t('support.empty')),
          for (final goal in data.goals) ...[
            // Keyed by the goal only: a reload keeps an open form and its message.
            _GoalCard(
              goal,
              childName: data.childName,
              reload: reload,
              key: ValueKey(goal.id),
            ),
            const SizedBox(height: 12),
          ],
        ];
      },
    );
  }
}

enum _Step { agree, comment }

class _GoalCard extends StatefulWidget {
  const _GoalCard(
    this.goal, {
    required this.childName,
    required this.reload,
    super.key,
  });

  final SupportGoal goal;
  final String childName;
  final Future<void> Function() reload;

  @override
  State<_GoalCard> createState() => _GoalCardState();
}

class _GoalCardState extends State<_GoalCard> {
  _Step? _step;
  final _note = TextEditingController();
  bool _sending = false;
  Object? _failure;

  /// Whether the history is shown. A short one is open from the start.
  late bool _history = widget.goal.events.length <= 3;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  void _open(_Step? step) => setState(() {
    _step = step;
    _failure = null;
    _note.clear();
  });

  Future<void> _send() async {
    final step = _step!;
    final goal = widget.goal;
    final note = _note.text.trim();
    setState(() {
      _sending = true;
      _failure = null;
    });
    Object? failure;
    try {
      await context.session.send(
        'POST',
        '/support/goals/${goal.id}/${step.name}',
        body: step == _Step.agree
            // Agree to the version on the screen, never to one not read yet.
            ? {'note': note.isEmpty ? null : note, 'revision': goal.revision}
            : {'body': note.isEmpty ? null : note},
      );
    } on Exception catch (error) {
      failure = error;
    }
    // Also after a failure: if the goal was just revised, show the new version.
    if (mounted) await widget.reload();
    if (!mounted) return;
    setState(() {
      _sending = false;
      _failure = failure;
      if (failure == null) {
        _step = null;
        _note.clear();
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final goal = widget.goal;
    final step = _step;
    final byLine = [
      if (goal.proposedBy case final person?)
        i18n.t('support.proposedBy', {'name': person.name}),
      if (goal.revision > 1)
        i18n.t('support.version', {'revision': goal.revision}),
    ];

    return Panel(
      highlighted: goal.canAgree,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Semantics(
              header: true,
              child: Text(goal.title, style: text.titleMedium),
            ),
            Tag(i18n.t(goalStatusLabels[goal.status] ?? goal.status)),
          ],
        ),
        if (byLine.isNotEmpty) Text(byLine.join(' · '), style: text.bodySmall),
        const SizedBox(height: 12),
        if (goal.studentPreference case final preference?)
          _Field(
            i18n.t('support.field.preference', {'name': widget.childName}),
            preference,
          ),
        _Field(i18n.t('support.field.action'), goal.action),
        _Field(
          i18n.t('support.field.responsible'),
          goal.responsible?.name ?? '—',
        ),
        _Field(
          i18n.t('support.field.followUp'),
          i18n.date(goal.followUpOn),
          note: goal.pastFollowUp
              ? i18n.t('support.pastFollowUp')
              : goal.followUpDue
              ? i18n.t('support.followUpDue')
              : null,
        ),
        if (step == null && _failure != null) ...[
          MessageBox(i18n.error(_failure!), tone: MessageTone.error),
          const SizedBox(height: 12),
        ],
        if (step == null && (goal.canAgree || goal.canComment))
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (goal.canAgree)
                FilledButton(
                  onPressed: () => _open(_Step.agree),
                  child: Text(
                    i18n.t('support.agree'),
                    semanticsLabel: '${i18n.t('support.agree')}: ${goal.title}',
                  ),
                ),
              if (goal.canComment)
                OutlinedButton(
                  onPressed: () => _open(_Step.comment),
                  child: Text(
                    i18n.t('support.comment'),
                    semanticsLabel:
                        '${i18n.t('support.comment')}: ${goal.title}',
                  ),
                ),
            ],
          ),
        if (step != null) _form(step),
        const SizedBox(height: 8),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: Semantics(
            expanded: _history,
            child: TextButton(
              onPressed: () => setState(() => _history = !_history),
              child: Text(
                i18n.t('support.timeline', {'count': goal.events.length}),
              ),
            ),
          ),
        ),
        if (_history)
          for (final event in goal.events) _EventTile(event),
      ],
    );
  }

  Widget _form(_Step step) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final (label, hint, submit) = switch (step) {
      _Step.agree => (
        'support.step.agreeGuardian',
        'support.step.agreeGuardianHint',
        'support.agree',
      ),
      _Step.comment => (
        'support.step.comment',
        'support.step.commentHint',
        'support.comment',
      ),
    };
    final field = step == _Step.agree ? 'note' : 'body';
    final fieldError = i18n.fieldError(_failure, field);
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: context.tokens('primary-50'),
        border: Border.all(color: context.tokens('primary-200')),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ExcludeSemantics(child: Text(i18n.t(label), style: text.titleSmall)),
          Text(i18n.t(hint), style: text.bodySmall),
          const SizedBox(height: 8),
          Semantics(
            label: i18n.t(label),
            child: TextField(
              controller: _note,
              minLines: 3,
              maxLines: 8,
              maxLength: 2000,
              keyboardType: TextInputType.multiline,
              decoration: InputDecoration(
                errorText: fieldError,
                filled: true,
                fillColor: context.tokens('white'),
              ),
            ),
          ),
          if (_failure != null && fieldError == null) ...[
            const SizedBox(height: 8),
            MessageBox(i18n.error(_failure!), tone: MessageTone.error),
          ],
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              FilledButton(
                onPressed: _sending ? null : _send,
                child: Text(i18n.t(submit)),
              ),
              OutlinedButton(
                onPressed: _sending ? null : () => _open(null),
                child: Text(i18n.t('common.cancel')),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Field extends StatelessWidget {
  const _Field(this.label, this.value, {this.note});

  final String label;
  final String value;

  /// A warning beside the value, such as "Follow-up date passed".
  final String? note;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: MergeSemantics(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(label, style: text.titleSmall),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(value, style: text.bodyMedium),
                if (note case final note?)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: context.tokens('warning-50'),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      note,
                      style: text.labelSmall!.copyWith(
                        color: context.tokens('warning-900'),
                      ),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _EventTile extends StatelessWidget {
  const _EventTile(this.event);

  final GoalEvent event;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final label = switch (event) {
      GoalEvent(type: 'agreed', by: (role: 'teacher', name: _)) => i18n.t(
        'support.event.agreedRecorded',
      ),
      GoalEvent(type: 'continued', continuedUntil: final date?) => i18n.t(
        'support.event.continued',
        {'date': i18n.date(date)},
      ),
      GoalEvent(type: 'revised') => i18n.t('support.event.revised', {
        'revision': event.revision,
      }),
      _ => i18n.t(eventLabels[event.type] ?? event.type),
    };
    final who = switch (event.by) {
      final person? =>
        '${person.name} (${i18n.t(roleLabels[person.role] ?? person.role)})',
      null => '—',
    };
    return Container(
      margin: const EdgeInsets.only(left: 4, bottom: 8),
      padding: const EdgeInsets.only(left: 12),
      decoration: BoxDecoration(
        border: Border(
          left: BorderSide(color: context.tokens('neutral-200'), width: 2),
        ),
      ),
      child: MergeSemantics(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('${i18n.date(event.at)} · $who', style: text.bodySmall),
            Text(
              label,
              style: text.bodyMedium!.copyWith(fontWeight: FontWeight.w600),
            ),
            if (event.body case final body?) Text(body, style: text.bodyMedium),
            if (event.actionBefore case final action?)
              Text(
                i18n.t('support.event.before', {'action': action}),
                style: text.bodySmall,
              ),
          ],
        ),
      ),
    );
  }
}
