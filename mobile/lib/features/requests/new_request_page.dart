import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../core/api/api_client.dart';
import '../../core/widgets/choice_field.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/note_field.dart';
import '../../core/widgets/page_frame.dart';
import 'request.dart';

/// Opens [NewRequestPage] from another page, such as a report, and says so
/// when the request was sent.
Future<void> askSchool(
  BuildContext context, {
  required RequestChild child,
  required String topic,
  String? about,
}) async {
  final sent = await Navigator.of(context).push<bool>(
    MaterialPageRoute(
      builder: (_) => NewRequestPage(
        children: [child],
        childId: child.id,
        topic: topic,
        about: about,
      ),
    ),
  );
  if (sent == true && context.mounted) {
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(context.i18n.t('myRequests.saved'))));
  }
}

/// Ask the school for a correction or a conversation (planning report v1.1,
/// section 5). Other pages open it filled in, such as a report's "Ask about
/// this report". It never promises a quick reply or a message: neither
/// exists. Closes with `true` once sent.
class NewRequestPage extends StatefulWidget {
  const NewRequestPage({
    required this.children,
    this.childId,
    this.topic,
    this.about,
    super.key,
  });

  /// The children it can be about.
  final List<RequestChild> children;

  /// Chosen in advance.
  final String? childId;
  final String? topic;

  /// Put at the start of the details, such as the report's period.
  final String? about;

  @override
  State<NewRequestPage> createState() => _NewRequestPageState();
}

class _NewRequestPageState extends State<NewRequestPage> {
  late String? _child =
      widget.childId ??
      (widget.children.length == 1 ? widget.children.single.id : null);
  String _type = 'correction';
  late String? _topic = widget.topic;
  String? _relatedOn;
  late final _details = TextEditingController(
    text: widget.about == null ? null : '${widget.about}: ',
  );
  bool _sending = false;
  Object? _failure;

  /// Nothing chosen yet where something must be.
  bool _missing = false;

  @override
  void dispose() {
    _details.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final today = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _relatedOn == null ? today : DateTime.parse(_relatedOn!),
      firstDate: DateTime(today.year - 20),
      // The server checks against the school's own today.
      lastDate: today,
    );
    if (picked != null) {
      setState(() => _relatedOn = picked.toIso8601String().substring(0, 10));
    }
  }

  Future<void> _send() async {
    final child = _child;
    if (child == null || _topic == null) {
      setState(() => _missing = true);
      return;
    }
    setState(() {
      _sending = true;
      _failure = null;
      _missing = false;
    });
    try {
      await context.session.send(
        'POST',
        '/my/children/$child/requests',
        body: {
          'type': _type,
          'topic': _topic,
          'details': _details.text.trim(),
          'related_on': _relatedOn,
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
    final failure = _failure;
    String? error(String field) => i18n.fieldError(failure, field);
    final fieldErrors = failure is ApiException && failure.errors.isNotEmpty;
    final required = i18n.t('validation.required');

    return PageFrame(
      child: FormColumn(
        children: [
          Semantics(
            header: true,
            child: Text(i18n.t('myRequests.new'), style: text.headlineSmall),
          ),
          const SizedBox(height: 8),
          Text(i18n.t('myRequests.intro'), style: text.bodySmall),
          const SizedBox(height: 8),
          MessageBox(i18n.t('myRequests.urgent'), tone: MessageTone.warning),
          const SizedBox(height: 20),
          if (widget.children.length > 1) ...[
            ChoiceField(
              label: i18n.t('myRequests.child'),
              options: {
                for (final child in widget.children) child.id: child.name,
              },
              translate: false,
              value: _child,
              error: _missing && _child == null ? required : null,
              onChanged: (id) => setState(() => _child = id),
            ),
            const SizedBox(height: 16),
          ],
          ChoiceField(
            label: i18n.t('myRequests.type'),
            options: requestTypeLabels,
            value: _type,
            error: error('type'),
            onChanged: (type) => setState(() => _type = type),
          ),
          const SizedBox(height: 16),
          ChoiceField(
            label: i18n.t('myRequests.topic'),
            options: requestTopicLabels,
            value: _topic,
            error:
                error('topic') ??
                (_missing && _topic == null ? required : null),
            onChanged: (topic) => setState(() => _topic = topic),
          ),
          const SizedBox(height: 16),
          ExcludeSemantics(
            child: Text(i18n.t('myRequests.date'), style: text.titleSmall),
          ),
          const SizedBox(height: 4),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              OutlinedButton.icon(
                onPressed: _pickDate,
                icon: const Icon(Icons.calendar_today_outlined, size: 18),
                label: Text(
                  _relatedOn == null ? '—' : i18n.date(_relatedOn!),
                  semanticsLabel:
                      '${i18n.t('myRequests.date')}: '
                      '${_relatedOn == null ? '—' : i18n.date(_relatedOn!)}',
                ),
              ),
              if (_relatedOn != null)
                IconButton(
                  onPressed: () => setState(() => _relatedOn = null),
                  icon: const Icon(Icons.close),
                  tooltip: i18n.t('mobile.clearDate'),
                ),
            ],
          ),
          if (error('related_on') case final message?) ErrorLine(message),
          const SizedBox(height: 16),
          NoteField(
            label: i18n.t(
              _type == 'correction'
                  ? 'myRequests.details.correction'
                  : 'myRequests.details.conversation',
            ),
            controller: _details,
            maxLength: 2000,
            minLines: 4,
            error: error('details'),
          ),
          if (failure != null && !fieldErrors) ...[
            const SizedBox(height: 8),
            MessageBox(i18n.error(failure), tone: MessageTone.error),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _sending ? null : _send,
            child: Text(i18n.t('myRequests.send')),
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
