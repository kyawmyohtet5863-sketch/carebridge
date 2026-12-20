import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';

/// Tells the server (POST /seen) the guardian has seen a list as it was at
/// `asOf`, so "new" marks clear next time. Nothing on the screen changes; a
/// failure only leaves the marks on. Shows nothing.
class MarkSeen extends StatefulWidget {
  const MarkSeen(this.what, {required this.asOf, super.key});

  /// Such as {'topic': 'portfolio', 'student': 'id'} or {'topic': 'requests'}.
  final Map<String, String> what;
  final String asOf;

  @override
  State<MarkSeen> createState() => _MarkSeenState();
}

class _MarkSeenState extends State<MarkSeen> {
  @override
  void initState() {
    super.initState();
    _send();
  }

  @override
  void didUpdateWidget(MarkSeen old) {
    super.didUpdateWidget(old);
    if (old.asOf != widget.asOf) _send();
  }

  // After the frame: the session cannot be looked up while starting.
  void _send() => WidgetsBinding.instance.addPostFrameCallback((_) {
    if (!mounted) return;
    context.session
        .send('POST', '/seen', body: {...widget.what, 'as_of': widget.asOf})
        .ignore();
  });

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}
