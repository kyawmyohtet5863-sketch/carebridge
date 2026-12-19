import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../i18n/i18n.dart';

/// Shows the other language, by its own name. Changes only the words: what is
/// typed stays.
class LanguageSwitch extends StatelessWidget {
  const LanguageSwitch({super.key});

  @override
  Widget build(BuildContext context) {
    final session = context.session;
    final other = session.locale == AppLocale.en ? AppLocale.my : AppLocale.en;
    return MediaQuery.withClampedTextScaling(
      // As the title of the bar: larger letters do not fit on a small phone.
      maxScaleFactor: 1.34,
      child: TextButton.icon(
        onPressed: () => session.setLocale(other),
        icon: const Icon(Icons.language, size: 20),
        label: Text(
          other.label,
          semanticsLabel: '${context.i18n.t('language.label')}: ${other.label}',
        ),
      ),
    );
  }
}
