import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/resource_page.dart';
import '../account/account_page.dart';
import '../requests/my_requests_page.dart';
import 'add_child_page.dart';
import 'child.dart';
import 'child_card.dart';

/// Opens Add a child. A request approved meanwhile shows the child here.
Future<void> addChild(
  BuildContext context,
  Future<void> Function() reload,
) async {
  await Navigator.of(context)
      .push(MaterialPageRoute<void>(builder: (_) => const AddChildPage()));
  await reload();
}

/// The first page after signing in: the guardian's linked children.
class MyChildrenPage extends StatelessWidget {
  const MyChildrenPage({super.key});

  static List<Child> _parse(Object? data) => [
    for (final child in data! as List)
      Child.fromJson(child as Map<String, dynamic>),
  ];

  @override
  Widget build(BuildContext context) {
    final session = context.session;
    return ResourcePage<List<Child>>(
      path: '/my/children',
      parse: _parse,
      onSignOut: session.signOut,
      children: (context, children, reload) {
        final i18n = context.i18n;
        final text = Theme.of(context).textTheme;
        return [
          Semantics(
            header: true,
            child: Text(i18n.t('parent.title'), style: text.headlineSmall),
          ),
          const SizedBox(height: 4),
          Text(
            i18n.t('parent.welcome', {'name': session.user?.name ?? ''}),
            style: text.bodyMedium,
          ),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton.icon(
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const AccountPage()),
              ),
              icon: const Icon(Icons.manage_accounts_outlined),
              label: Text(i18n.t('account.title')),
            ),
          ),
          const SizedBox(height: 8),
          if (children.isEmpty) ...[
            MessageBox(i18n.t('parent.empty')),
            const SizedBox(height: 16),
            FilledButton.icon(
              onPressed: () => addChild(context, reload),
              icon: const Icon(Icons.person_add_alt_1_outlined),
              label: Text(i18n.t('parent.emptyLink')),
            ),
          ] else ...[
            for (final child in children) ...[
              ChildCard(
                child,
                onOpen: (page) async {
                  await Navigator.of(context)
                      .push(MaterialPageRoute<void>(builder: (_) => page));
                  // A report confirmed there is no longer new here.
                  await reload();
                },
              ),
              const SizedBox(height: 16),
            ],
            OutlinedButton.icon(
              onPressed: () async {
                await Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => MyRequestsPage(
                      children: [
                        for (final child in children)
                          // A request is about a child still at the school.
                          if (child.isActive) (id: child.id, name: child.name),
                      ],
                    ),
                  ),
                );
                // Answers read there are no longer new here.
                await reload();
              },
              icon: const Icon(Icons.forum_outlined),
              label: Text(i18n.t('myRequests.title')),
            ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () => addChild(context, reload),
              icon: const Icon(Icons.person_add_alt_1_outlined),
              label: Text(i18n.t('parent.addChild')),
            ),
          ],
        ];
      },
    );
  }
}
