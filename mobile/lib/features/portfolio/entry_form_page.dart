import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../core/api/api_client.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/note_field.dart';
import '../../core/widgets/page_frame.dart';
import 'portfolio.dart';

/// A new entry, saved as a private draft, or a change to one (planning report
/// v1.1, section 5). What happened is kept apart from what it might show.
/// Changing an entry that has been shared needs a reason its readers will
/// see. Closes with `true` once saved.
class EntryFormPage extends StatefulWidget {
  const EntryFormPage({
    required this.childId,
    required this.childName,
    this.entry,
    super.key,
  });

  final String childId;
  final String childName;

  /// Absent for a new entry.
  final PortfolioEntry? entry;

  @override
  State<EntryFormPage> createState() => _EntryFormPageState();
}

class _EntryFormPageState extends State<EntryFormPage> {
  late String _kind = widget.entry?.kind ?? 'activity';
  late String _context = widget.entry?.context ?? 'school';
  late String _date = widget.entry?.occurredOn ?? _isoDate(DateTime.now());
  late final _title = TextEditingController(text: widget.entry?.title);
  late final _observation = TextEditingController(
    text: widget.entry?.observation,
  );
  late final _interpretation = TextEditingController(
    text: widget.entry?.interpretation,
  );
  late final _words = TextEditingController(text: widget.entry?.studentWords);
  late final _nextStep = TextEditingController(text: widget.entry?.nextStep);
  final _reason = TextEditingController();
  bool _saving = false;
  Object? _failure;

  bool get _needsReason => widget.entry?.wasShared ?? false;

  static String _isoDate(DateTime day) =>
      day.toIso8601String().substring(0, 10);

  @override
  void dispose() {
    for (final field in [
      _title,
      _observation,
      _interpretation,
      _words,
      _nextStep,
      _reason,
    ]) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> _pickDate() async {
    final today = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: DateTime.parse(_date),
      firstDate: DateTime(today.year - 20),
      // The server checks against the school's own today.
      lastDate: today,
    );
    if (picked != null) setState(() => _date = _isoDate(picked));
  }

  Future<void> _save() async {
    String? optional(TextEditingController field) =>
        field.text.trim().isEmpty ? null : field.text.trim();
    final body = {
      'kind': _kind,
      'context': _context,
      'occurred_on': _date,
      'title': _title.text.trim(),
      'observation': _observation.text.trim(),
      'interpretation': optional(_interpretation),
      'student_words': optional(_words),
      'next_step': optional(_nextStep),
      if (_needsReason) 'reason': optional(_reason),
    };
    setState(() {
      _saving = true;
      _failure = null;
    });
    try {
      final entry = widget.entry;
      await context.session.send(
        entry == null ? 'POST' : 'PATCH',
        entry == null
            ? '/portfolio/students/${widget.childId}/entries'
            : '/portfolio/entries/${entry.id}',
        body: body,
      );
      if (mounted) Navigator.of(context).pop(true);
    } on Exception catch (error) {
      if (mounted) {
        setState(() {
          _saving = false;
          _failure = error;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final failure = _failure;
    String? error(String field) => i18n.fieldError(failure, field);
    final fieldErrors = failure is ApiException && failure.errors.isNotEmpty;

    return PageFrame(
      child: FormColumn(
        children: [
          Semantics(
            header: true,
            child: Text(
              i18n.t(
                widget.entry == null
                    ? 'portfolio.form.newTitle'
                    : 'portfolio.form.editTitle',
              ),
              style: text.headlineSmall,
            ),
          ),
          Text(widget.childName, style: text.bodyMedium),
          if (widget.entry == null) ...[
            const SizedBox(height: 8),
            Text(i18n.t('portfolio.form.draftNote'), style: text.bodySmall),
          ],
          const SizedBox(height: 20),
          _Choice(
            label: i18n.t('portfolio.field.kind'),
            options: kindLabels,
            value: _kind,
            error: error('kind'),
            onChanged: (kind) => setState(() => _kind = kind),
          ),
          const SizedBox(height: 16),
          _Choice(
            label: i18n.t('portfolio.field.context'),
            options: contextLabels,
            value: _context,
            error: error('context'),
            onChanged: (where) => setState(() => _context = where),
          ),
          const SizedBox(height: 16),
          ExcludeSemantics(
            child: Text(i18n.t('portfolio.field.date'), style: text.titleSmall),
          ),
          const SizedBox(height: 4),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: OutlinedButton.icon(
              onPressed: _pickDate,
              icon: const Icon(Icons.calendar_today_outlined, size: 18),
              label: Text(
                i18n.date(_date),
                semanticsLabel:
                    '${i18n.t('portfolio.field.date')}: ${i18n.date(_date)}',
              ),
            ),
          ),
          if (error('occurred_on') case final message?) _ErrorText(message),
          const SizedBox(height: 16),
          NoteField(
            label: i18n.t('portfolio.field.title'),
            controller: _title,
            maxLength: 150,
            minLines: 1,
            error: error('title'),
          ),
          const SizedBox(height: 8),
          NoteField(
            label: i18n.t('portfolio.field.observation'),
            hint: i18n.t('portfolio.hint.observation'),
            controller: _observation,
            maxLength: 2000,
            error: error('observation'),
          ),
          const SizedBox(height: 8),
          NoteField(
            label: i18n.t('portfolio.field.interpretation'),
            hint: i18n.t('portfolio.hint.interpretation'),
            controller: _interpretation,
            maxLength: 1000,
            minLines: 2,
            error: error('interpretation'),
          ),
          const SizedBox(height: 8),
          NoteField(
            label: i18n.t('portfolio.field.studentWords', {
              'name': widget.childName,
            }),
            hint: i18n.t('portfolio.hint.studentWords'),
            controller: _words,
            maxLength: 2000,
            minLines: 2,
            error: error('student_words'),
          ),
          const SizedBox(height: 8),
          NoteField(
            label: i18n.t('portfolio.field.nextStep'),
            hint: i18n.t('portfolio.hint.nextStep'),
            controller: _nextStep,
            maxLength: 1000,
            minLines: 2,
            error: error('next_step'),
          ),
          if (_needsReason) ...[
            const SizedBox(height: 8),
            NoteField(
              label: i18n.t('portfolio.field.reason'),
              hint: i18n.t('portfolio.hint.reason'),
              controller: _reason,
              maxLength: 1000,
              minLines: 2,
              error: error('reason'),
            ),
          ],
          if (failure != null && !fieldErrors) ...[
            const SizedBox(height: 8),
            MessageBox(i18n.error(failure), tone: MessageTone.error),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _saving ? null : _save,
            child: Text(
              i18n.t(
                _saving
                    ? 'common.saving'
                    : widget.entry == null
                    ? 'portfolio.form.saveDraft'
                    : 'common.save',
              ),
            ),
          ),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: _saving ? null : () => Navigator.of(context).pop(false),
            child: Text(i18n.t('common.cancel')),
          ),
        ],
      ),
    );
  }
}

/// One of a few choices, such as the kind of entry.
class _Choice extends StatelessWidget {
  const _Choice({
    required this.label,
    required this.options,
    required this.value,
    required this.onChanged,
    this.error,
  });

  final String label;

  /// Value to text key.
  final Map<String, String> options;
  final String value;
  final ValueChanged<String> onChanged;
  final String? error;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    return Semantics(
      container: true,
      label: label,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ExcludeSemantics(
            child: Text(label, style: Theme.of(context).textTheme.titleSmall),
          ),
          const SizedBox(height: 4),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final MapEntry(key: option, value: key) in options.entries)
                ChoiceChip(
                  label: Text(i18n.t(key)),
                  selected: option == value,
                  onSelected: (_) => onChanged(option),
                ),
            ],
          ),
          if (error case final message?) _ErrorText(message),
        ],
      ),
    );
  }
}

class _ErrorText extends StatelessWidget {
  const _ErrorText(this.message);

  final String message;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Text(
        message,
        style: text.bodySmall!.copyWith(
          color: Theme.of(context).colorScheme.error,
        ),
      ),
    );
  }
}
