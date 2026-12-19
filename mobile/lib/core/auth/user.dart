import '../i18n/i18n.dart';

/// The signed-in account, as GET /me gives it.
class User {
  const User({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
    required this.mustChangePassword,
    this.locale,
    this.schoolLocale,
    this.theme,
  });

  factory User.fromJson(Map<String, dynamic> json) => User(
    id: json['id'] as String,
    name: json['name'] as String,
    email: json['email'] as String,
    role: json['role'] as String,
    mustChangePassword: json['must_change_password'] == true,
    locale: AppLocale.parse(json['locale']),
    schoolLocale: AppLocale.parse(json['school_locale']),
    theme: json['theme'] as String?,
  );

  final String id;
  final String name;
  final String email;
  final String role;

  /// Signed in with a temporary password: the API opens nothing else until
  /// they choose their own.
  final bool mustChangePassword;

  /// The account's own language; null follows the school's.
  final AppLocale? locale;
  final AppLocale? schoolLocale;

  /// "light", "dark", or null to follow the phone.
  final String? theme;

  /// This app is the Family panel only. The API decides what each account may
  /// see; this only avoids showing a teacher an empty page.
  bool get isGuardian => role == 'guardian';

  /// The same account with another light or dark choice; null follows the phone.
  User withTheme(String? theme) => User(
    id: id,
    name: name,
    email: email,
    role: role,
    mustChangePassword: mustChangePassword,
    locale: locale,
    schoolLocale: schoolLocale,
    theme: theme,
  );
}
