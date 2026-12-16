import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/page_frame.dart';
import 'child.dart';
import 'child_card.dart';

/// The first page after signing in: the guardian's linked children.
class MyChildrenPage extends StatefulWidget {
  const MyChildrenPage({super.key});

  @override
  State<MyChildrenPage> createState() => _MyChildrenPageState();
}

class _MyChildrenPageState extends State<MyChildrenPage> {
  List<Child>? _children;
  Object? _failure;
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onShow: _load);
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    if (!mounted) return;
    final session = context.session;
    try {
      final response = await session.send('GET', '/my/children');
      if (!mounted) return;
      setState(() {
        _children = [
          for (final child in response['data'] as List)
            Child.fromJson(child as Map<String, dynamic>),
        ];
        _failure = null;
      });
    } on Exception catch (error) {
      if (mounted) setState(() => _failure = error);
    }
  }

  Future<void> _retry() {
    setState(() => _failure = null);
    return _load();
  }

  @override
  Widget build(BuildContext context) {
    final session = context.session;
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final children = _children;
    final failure = _failure;

    return PageFrame(
      onSignOut: session.signOut,
      child: children == null
          ? failure == null
                ? const LoadingMessage()
                : RetryMessage(message: i18n.error(failure), onRetry: _retry)
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                // Also when everything fits, so pulling down always works.
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(16),
                children: [
                  Text(i18n.t('parent.title'), style: text.headlineSmall),
                  const SizedBox(height: 4),
                  Text(
                    i18n.t('parent.welcome', {
                      'name': session.user?.name ?? '',
                    }),
                    style: text.bodyMedium,
                  ),
                  const SizedBox(height: 16),
                  if (failure != null) ...[
                    // What was loaded before stays; it may be a little old.
                    MessageBox(i18n.error(failure), tone: MessageTone.error),
                    const SizedBox(height: 16),
                  ],
                  if (children.isEmpty)
                    MessageBox(
                      '${i18n.t('parent.empty')} ${i18n.t('mobile.askSchool')}',
                    )
                  else ...[
                    for (final child in children) ...[
                      ChildCard(child),
                      const SizedBox(height: 16),
                    ],
                    Text(i18n.t('mobile.moreOnWebsite'), style: text.bodySmall),
                  ],
                ],
              ),
            ),
    );
  }
}
