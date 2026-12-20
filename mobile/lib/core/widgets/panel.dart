import 'package:material_ui/material_ui.dart';

import '../../app/theme.dart';

/// A white box with a thin border.
class Panel extends StatelessWidget {
  const Panel({required this.children, this.highlighted = false, super.key});

  final List<Widget> children;
  final bool highlighted;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: context.tokens('white'),
        border: Border.all(
          color: context.tokens(highlighted ? 'primary-600' : 'neutral-200'),
        ),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      ),
    );
  }
}

/// A small rounded label, such as "1 new".
class Tag extends StatelessWidget {
  const Tag(this.label, {super.key});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: context.tokens('accent-50'),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelSmall!
            .copyWith(color: context.tokens('accent-900')),
      ),
    );
  }
}
