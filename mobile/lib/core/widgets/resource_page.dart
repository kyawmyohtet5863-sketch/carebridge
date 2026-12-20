import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../api/api_client.dart';
import 'message_box.dart';
import 'page_frame.dart';

/// A page that shows one thing from the API: loading it, trying again, pulling
/// down to refresh, and loading it again when the app comes back.
class ResourcePage<T> extends StatefulWidget {
  const ResourcePage({
    required this.path,
    required this.parse,
    required this.children,
    this.header,
    this.wholeAnswer = false,
    this.notFound,
    this.onSignOut,
    super.key,
  });

  final String path;

  /// Reads the `data` of the answer, or all of it with [wholeAnswer].
  final T Function(Object? data) parse;

  /// Give [parse] the whole answer, for what comes beside `data`, such as
  /// the page numbers of a long list.
  final bool wholeAnswer;

  /// The page itself. `reload` asks the API again, without a loading screen.
  final List<Widget> Function(
    BuildContext context,
    T data,
    Future<void> Function() reload,
  )
  children;

  /// What stays on the screen above the page while it loads, such as the
  /// choice of a month. The data is null until there is an answer.
  final Widget Function(BuildContext context, T? data)? header;

  /// What to say instead of "Not found".
  final String? notFound;
  final VoidCallback? onSignOut;

  @override
  State<ResourcePage<T>> createState() => _ResourcePageState<T>();
}

class _ResourcePageState<T> extends State<ResourcePage<T>> {
  T? _data;
  Object? _failure;
  int _asked = 0;
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onShow: _load);
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void didUpdateWidget(ResourcePage<T> old) {
    super.didUpdateWidget(old);
    if (old.path == widget.path) return;
    _data = null;
    _failure = null;
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    if (!mounted) return;
    // Only the answer to the last question counts.
    final asked = ++_asked;
    try {
      final response = await context.session.send('GET', widget.path);
      if (!mounted || asked != _asked) return;
      final data = widget.parse(
        widget.wholeAnswer ? response : response['data'],
      );
      setState(() {
        _data = data;
        _failure = null;
      });
    } on Exception catch (error) {
      if (!mounted || asked != _asked) return;
      setState(() {
        _failure = error;
        // No longer theirs to see, for example after the school ended the link.
        if (error is ApiException && const [403, 404].contains(error.status)) {
          _data = null;
        }
      });
    }
  }

  Future<void> _retry() {
    setState(() => _failure = null);
    return _load();
  }

  Widget _waiting(String? message) => message == null
      ? const LoadingMessage()
      : RetryMessage(message: message, onRetry: _retry);

  @override
  Widget build(BuildContext context) {
    final data = _data;
    final message = switch (_failure) {
      null => null,
      ApiException(status: 404) when widget.notFound != null => widget.notFound,
      final failure => context.i18n.error(failure),
    };

    final header = widget.header?.call(context, data);

    return PageFrame(
      onSignOut: widget.onSignOut,
      child: data == null && header == null
          ? _waiting(message)
          : data == null
          ? SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  header!,
                  const SizedBox(height: 24),
                  _waiting(message),
                ],
              ),
            )
          : RefreshIndicator(
              onRefresh: _load,
              // Not a ListView: that forgets what is off the screen, such as a
              // message a button just gave.
              child: SingleChildScrollView(
                // Also when everything fits, so pulling down always works.
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    ?header,
                    if (message != null) ...[
                      // What was loaded before stays; it may be a little old.
                      MessageBox(message, tone: MessageTone.error),
                      const SizedBox(height: 16),
                    ],
                    ...widget.children(context, data, _load),
                  ],
                ),
              ),
            ),
    );
  }
}
