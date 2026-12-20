import 'package:material_ui/material_ui.dart';

import '../core/branding/branding.dart';
import '../core/i18n/i18n.dart';
import '../generated/tokens.g.dart';

/// The design tokens for the current brightness, with the school's own
/// colours, e.g. `context.tokens('neutral-600')`.
extension TokenContext on BuildContext {
  Color tokens(String name) {
    final theme = Theme.of(this);
    return theme.extension<Palette>()?.colors[name] ??
        (theme.brightness == Brightness.dark ? darkColors : lightColors)[name]!;
  }
}

/// Every colour of the theme by its token name.
class Palette extends ThemeExtension<Palette> {
  const Palette(this.colors);

  final Map<String, Color> colors;

  @override
  Palette copyWith({Map<String, Color>? colors}) =>
      Palette(colors ?? this.colors);

  @override
  Palette lerp(Palette? other, double t) =>
      t < 0.5 || other == null ? this : other;
}

/// The theme from design/tokens.json, shared with the web app, with the
/// school's published colours in place of primary and accent. Burmese gets
/// taller lines, because it stacks signs above and below the letters.
ThemeData carebridgeTheme(
  Brightness brightness,
  AppLocale locale, {
  Branding? branding,
}) {
  final colors = {
    ...(brightness == Brightness.dark ? darkColors : lightColors),
    ...?branding?.palette(brightness),
  };
  Color c(String name) => colors[name]!;

  TextStyle text(
    String size, {
    FontWeight? weight,
    String color = 'neutral-900',
  }) {
    final token = textSizes[size]!;
    return TextStyle(
      fontSize: token.size,
      height: locale == AppLocale.my ? token.heightMyanmar : token.height,
      leadingDistribution: TextLeadingDistribution.even,
      fontWeight: weight,
      letterSpacing: 0,
      color: c(color),
      // Has Latin letters too, so both languages look the same on every phone.
      fontFamily: 'NotoSansMyanmar',
    );
  }

  final rounded = RoundedRectangleBorder(
    borderRadius: BorderRadius.circular(radii['md']!),
  );
  OutlineInputBorder border(Color color, [double width = 1]) =>
      OutlineInputBorder(
        borderRadius: BorderRadius.circular(radii['md']!),
        borderSide: BorderSide(color: color, width: width),
      );
  final button = text('base', weight: FontWeight.w600);

  return ThemeData(
    brightness: brightness,
    extensions: [Palette(colors)],
    colorScheme: ColorScheme(
      brightness: brightness,
      primary: c('primary-700'),
      onPrimary: c('white'),
      primaryContainer: c('primary-50'),
      onPrimaryContainer: c('primary-900'),
      secondary: c('accent-700'),
      onSecondary: c('white'),
      error: c('danger-700'),
      onError: c('white'),
      surface: c('white'),
      onSurface: c('neutral-900'),
      onSurfaceVariant: c('neutral-600'),
      outline: c('neutral-300'),
      outlineVariant: c('neutral-200'),
    ),
    scaffoldBackgroundColor: c('neutral-50'),
    textTheme: TextTheme(
      headlineSmall: text('2xl', weight: FontWeight.w600),
      titleLarge: text('xl', weight: FontWeight.w600),
      titleMedium: text('lg', weight: FontWeight.w600),
      titleSmall: text('sm', weight: FontWeight.w600),
      bodyLarge: text('base'),
      bodyMedium: text('base', color: 'neutral-700'),
      bodySmall: text('sm', color: 'neutral-600'),
      labelLarge: button,
      labelMedium: text('sm', weight: FontWeight.w600),
      labelSmall: text('xs', weight: FontWeight.w600),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: c('white'),
      foregroundColor: c('neutral-900'),
      surfaceTintColor: Colors.transparent,
      titleTextStyle: text('lg', weight: FontWeight.w600, color: 'primary-800'),
      shape: Border(bottom: BorderSide(color: c('neutral-200'))),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(48, 48),
        textStyle: button,
        shape: rounded,
      ),
    ),
    chipTheme: ChipThemeData(
      labelStyle: text('sm', weight: FontWeight.w600, color: 'neutral-700'),
      secondaryLabelStyle: text(
        'sm',
        weight: FontWeight.w600,
        color: 'primary-900',
      ),
      backgroundColor: c('white'),
      selectedColor: c('primary-50'),
      checkmarkColor: c('primary-900'),
      side: BorderSide(color: c('neutral-300')),
      shape: rounded,
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        padding: const EdgeInsets.symmetric(horizontal: 12),
        minimumSize: const Size(48, 48),
        textStyle: button,
        shape: rounded,
        side: BorderSide(color: c('neutral-300')),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        minimumSize: const Size(48, 48),
        textStyle: button,
        shape: rounded,
      ),
    ),
    inputDecorationTheme: InputDecorationThemeData(
      filled: true,
      fillColor: c('white'),
      border: border(c('neutral-300')),
      enabledBorder: border(c('neutral-300')),
      focusedBorder: border(c('primary-600'), 2),
      errorMaxLines: 4,
    ),
  );
}
