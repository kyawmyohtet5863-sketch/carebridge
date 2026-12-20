import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../core/api/api_client.dart';
import '../../core/widgets/date_field.dart';
import '../../core/widgets/labeled_field.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/note_field.dart';
import '../../core/widgets/panel.dart';
import '../../core/widgets/resource_page.dart';

/// What each status of a link request is called, and what it means.
const linkStatusLabels = {
  'pending': 'addChild.status.pending',
  'approved': 'addChild.status.approved',
  'rejected': 'addChild.status.rejected',
  'withdrawn': 'addChild.status.withdrawn',
};
const linkStatusMessages = {
  'pending': 'addChild.message.pending',
  'approved': 'addChild.message.approved',
  'rejected': 'addChild.message.rejected',
  'withdrawn': 'addChild.message.withdrawn',
};

/// A request to link a child to this account, as GET /my/link-requests gives
/// it. It shows nothing about the child: the school checks it first.
class LinkRequest {
  const LinkRequest({
    required this.id,
    required this.status,
    required this.studentNumber,
    required this.studentName,
    required this.relationship,
    required this.submittedAt,
  });

  factory LinkRequest.fromJson(Map<String, dynamic> json) => LinkRequest(
    id: json['id'] as String,
    status: json['status'] as String,
    studentNumber: json['student_number'] as String,
    studentName: json['student_name'] as String,
    relationship: json['relationship'] as String,
    submittedAt: json['submitted_at'] as String,
  );

  final String id;

  /// pending, approved, rejected or withdrawn.
  final String status;
  final String studentNumber;
  final String studentName;
  final String relationship;
  final String submittedAt;

  bool get isPending => status == 'pending';
}

/// Add a child: ask the school to link a child to this account, and see what
/// became of earlier requests. The same as the website's /parent/add-child.
class AddChildPage extends StatelessWidget {
  const AddChildPage({super.key});

  static List<LinkRequest> _parse(Object? data) => [
    for (final request in data! as List)
      LinkRequest.fromJson(request as Map<String, dynamic>),
  ];

  @override
  Widget build(BuildContext context) {
    return ResourcePage<List<LinkRequest>>(
      path: '/my/link-requests',
      parse: _parse,
      children: (context, requests, reload) {
        final i18n = context.i18n;
        final text = Theme.of(context).textTheme;
        return [
          Semantics(
            header: true,
            child: Text(i18n.t('addChild.title'), style: text.headlineSmall),
          ),
          const SizedBox(height: 8),
          Text(i18n.t('addChild.intro'), style: text.bodyMedium),
          const SizedBox(height: 16),
          _AddChildForm(onSent: reload),
          const SizedBox(height: 24),
          Semantics(
            header: true,
            child: Text(
              i18n.t('addChild.yourRequests'),
              style: text.titleLarge,
            ),
          ),
          const SizedBox(height: 8),
          if (requests.isEmpty)
            Text(i18n.t('addChild.noRequests'), style: text.bodyMedium)
          else
            for (final request in requests) ...[
              _RequestCard(request, onWithdrawn: reload),
              const SizedBox(height: 12),
            ],
        ];
      },
    );
  }
}

class _AddChildForm extends StatefulWidget {
  const _AddChildForm({required this.onSent});

  final Future<void> Function() onSent;

  @override
  State<_AddChildForm> createState() => _AddChildFormState();
}

class _AddChildFormState extends State<_AddChildForm> {
  final _number = TextEditingController();
  final _name = TextEditingController();
  final _relationship = TextEditingController();
  final _note = TextEditingController();
  String? _birthday;
  bool _sending = false;
  bool _sent = false;
  Object? _failure;

  @override
  void dispose() {
    _number.dispose();
    _name.dispose();
    _relationship.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_sending) return;
    final session = context.session;
    setState(() {
      _sending = true;
      _sent = false;
      _failure = null;
    });
    try {
      final note = _note.text.trim();
      await session.send(
        'POST',
        '/my/link-requests',
        body: {
          'student_number': _number.text.trim(),
          'student_name': _name.text.trim(),
          'date_of_birth': _birthday,
          'relationship': _relationship.text.trim(),
          'note': note.isEmpty ? null : note,
        },
      );
      for (final field in [_number, _name, _relationship, _note]) {
        field.clear();
      }
      _birthday = null;
      _sent = true;
      await widget.onSent();
    } on Exception catch (error) {
      _failure = error;
    }
    if (mounted) setState(() => _sending = false);
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final failure = _failure;
    String? error(String field) => i18n.fieldError(failure, field);
    final onField = failure is ApiException && failure.errors.isNotEmpty;
    final today = DateTime.now();
    return Panel(
      children: [
        LabeledField(
          label: i18n.t('addChild.studentNumber'),
          hint: i18n.t('addChild.studentNumberHint'),
          controller: _number,
          error: error('student_number'),
        ),
        const SizedBox(height: 16),
        LabeledField(
          label: i18n.t('addChild.studentName'),
          controller: _name,
          keyboardType: TextInputType.name,
          error: error('student_name'),
        ),
        const SizedBox(height: 16),
        DateField(
          label: i18n.t('addChild.dateOfBirth'),
          value: _birthday,
          onChanged: (day) => setState(() => _birthday = day),
          firstDate: DateTime(today.year - 30),
          // The server wants a day before today.
          lastDate: today.subtract(const Duration(days: 1)),
          startWithYear: true,
          error: error('date_of_birth'),
        ),
        const SizedBox(height: 16),
        LabeledField(
          label: i18n.t('addChild.relationship'),
          hint: i18n.t('addChild.relationshipHint'),
          controller: _relationship,
          error: error('relationship'),
        ),
        const SizedBox(height: 16),
        NoteField(
          label: i18n.t('addChild.note'),
          controller: _note,
          maxLength: 500,
          minLines: 2,
          error: error('note'),
        ),
        if (failure != null && !onField) ...[
          const SizedBox(height: 16),
          MessageBox(i18n.error(failure), tone: MessageTone.error),
        ],
        if (_sent) ...[
          const SizedBox(height: 16),
          Semantics(
            liveRegion: true,
            child: MessageBox(i18n.t('addChild.sent')),
          ),
        ],
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _sending ? null : _send,
          child: Text(i18n.t('addChild.send')),
        ),
      ],
    );
  }
}

class _RequestCard extends StatefulWidget {
  const _RequestCard(this.request, {required this.onWithdrawn});

  final LinkRequest request;
  final Future<void> Function() onWithdrawn;

  @override
  State<_RequestCard> createState() => _RequestCardState();
}

class _RequestCardState extends State<_RequestCard> {
  bool _sending = false;
  Object? _failure;

  Future<void> _withdraw() async {
    final i18n = context.i18n;
    final name = widget.request.studentName;
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        content: Text(i18n.t('addChild.withdrawConfirm', {'name': name})),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: Text(i18n.t('common.cancel')),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: Text(i18n.t('addChild.withdraw')),
          ),
        ],
      ),
    );
    if (sure != true || !mounted) return;
    final session = context.session;
    setState(() {
      _sending = true;
      _failure = null;
    });
    try {
      await session.send(
        'POST',
        '/my/link-requests/${widget.request.id}/withdraw',
      );
    } on Exception catch (error) {
      _failure = error;
    }
    // Also after a failure: the school may have answered meanwhile.
    await widget.onWithdrawn();
    if (mounted) setState(() => _sending = false);
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final request = widget.request;
    final failure = _failure;
    return Panel(
      children: [
        Text(
          '${request.studentName} · ${request.studentNumber}',
          style: text.titleMedium,
        ),
        Text(
          i18n.t('addChild.requestLine', {
            'relationship': request.relationship,
            'date': i18n.date(request.submittedAt),
          }),
          style: text.bodySmall,
        ),
        const SizedBox(height: 8),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: Tag(
            i18n.t(linkStatusLabels[request.status] ?? request.status),
          ),
        ),
        const SizedBox(height: 8),
        if (linkStatusMessages[request.status] case final message?)
          Text(i18n.t(message), style: text.bodyMedium),
        if (failure != null) ...[
          const SizedBox(height: 8),
          MessageBox(i18n.error(failure), tone: MessageTone.error),
        ],
        if (request.isPending) ...[
          const SizedBox(height: 8),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: OutlinedButton(
              onPressed: _sending ? null : _withdraw,
              child: Semantics(
                label: i18n.t('addChild.withdrawAria', {
                  'name': request.studentName,
                }),
                excludeSemantics: true,
                child: Text(i18n.t('addChild.withdraw')),
              ),
            ),
          ),
        ],
      ],
    );
  }
}
