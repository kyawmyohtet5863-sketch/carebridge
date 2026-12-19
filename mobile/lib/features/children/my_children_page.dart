import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../core/widgets/message_box.dart';
import '../../core/widgets/resource_page.dart';
import '../reports/child_reports_page.dart';
import 'child.dart';
import 'child_card.dart';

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
          const SizedBox(height: 16),
          if (children.isEmpty)
            MessageBox(
              '${i18n.t('parent.empty')} ${i18n.t('mobile.askSchool')}',
            )
          else ...[
            for (final child in children) ...[
              ChildCard(
                child,
                onReports: () async {
                  await Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => ChildReportsPage(childId: child.id),
                    ),
                  );
                  // A report confirmed there is no longer new here.
                  await reload();
                },
              ),
              const SizedBox(height: 16),
            ],
            Text(i18n.t('mobile.moreOnWebsite'), style: text.bodySmall),
          ],
        ];
      },
    );
  }
}
