import 'dart:convert';
import 'dart:ui';

import '../../generated/tokens.g.dart';

/// The school's published name, colours and logo: `branding` in GET /school,
/// the same as the website shows (planning report v1.1, section 6).
class Branding {
  const Branding._({
    required this.version,
    required this.name,
    required this.colors,
    required this.logo,
  });

  /// 0 is the CareBridge default.
  final int version;
  final String name;

  /// Role ("primary", "accent") to shade ("50" to "950") to "#0f766e".
  final Map<String, Map<String, String>> colors;

  /// `/school/logo/<hash>`, relative to the API; null for the placeholder.
  final String? logo;

  static const roles = ['primary', 'accent'];
  static final _hex = RegExp(r'^#[0-9a-f]{6}$');
  static final _logo = RegExp(r'^/school/logo/[0-9a-f]{64}$');

  /// Branding from the API or this phone's storage, rebuilt from only the
  /// parts the app knows, with every value checked; null if anything is off.
  static Branding? parse(Object? json) {
    if (json is! Map) return null;
    final version = json['version'];
    final name = json['name'];
    final colors = json['colors'];
    if (version is! int || name is! String || name.isEmpty || colors is! Map) {
      return null;
    }
    final checked = <String, Map<String, String>>{};
    for (final role in roles) {
      final scale = colors[role];
      if (scale is! Map) return null;
      checked[role] = {};
      for (final shade in darkShades.keys) {
        final hex = scale[shade];
        if (hex is! String || !_hex.hasMatch(hex)) return null;
        checked[role]![shade] = hex;
      }
    }
    final logo = json['logo'];
    return Branding._(
      version: version,
      name: name,
      colors: checked,
      logo: logo is String && _logo.hasMatch(logo) ? logo : null,
    );
  }

  /// What [parse] reads back, for keeping on the phone.
  String toJson() => jsonEncode({
    'version': version,
    'name': name,
    'colors': colors,
    'logo': logo,
  });

  /// The school's colours under the app's colour names, for light or dark.
  /// Dark mode shows another shade of the same colour, as on the website.
  Map<String, Color> palette(Brightness brightness) => {
    for (final role in roles)
      for (final shade in darkShades.keys)
        '$role-$shade': _color(
          colors[role]![brightness == Brightness.dark
              ? darkShades[shade]!
              : shade]!,
        ),
  };

  static Color _color(String hex) =>
      Color(0xFF000000 | int.parse(hex.substring(1), radix: 16));
}
