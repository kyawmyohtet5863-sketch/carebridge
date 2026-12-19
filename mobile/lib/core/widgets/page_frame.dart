import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import 'brand_mark.dart';
import 'language_switch.dart';

/// The bar every page has: the school's name and logo, the language, and
/// signing out.
class PageFrame extends StatelessWidget {
  const PageFrame({required this.child, this.onSignOut, super.key});

  final Widget child;
  final VoidCallback? onSignOut;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    return Scaffold(
      appBar: AppBar(
        title: const BrandMark(),
        actions: [
          const LanguageSwitch(),
          if (onSignOut != null)
            IconButton(
              onPressed: onSignOut,
              icon: const Icon(Icons.logout),
              tooltip: i18n.t('header.signOut'),
            ),
          const SizedBox(width: 8),
        ],
      ),
      body: SafeArea(child: child),
    );
  }
}

/// A form in a column that is easy to read on a tablet too.
class FormColumn extends StatelessWidget {
  const FormColumn({required this.children, super.key});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.topCenter,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 32, 20, 32),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: AutofillGroup(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: children,
            ),
          ),
        ),
      ),
    );
  }
}
