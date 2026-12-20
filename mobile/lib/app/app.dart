import 'package:material_ui/material_ui.dart';

import '../core/auth/session.dart';
import '../core/i18n/i18n.dart';
import '../core/widgets/message_box.dart';
import '../core/widgets/page_frame.dart';
import '../features/authentication/choose_password_page.dart';
import '../features/authentication/sign_in_page.dart';
import '../features/children/my_children_page.dart';
import 'scope.dart';
import 'theme.dart';

class CareBridgeApp extends StatefulWidget {
  const CareBridgeApp({required this.session, super.key});

  final Session session;

  @override
  State<CareBridgeApp> createState() => _CareBridgeAppState();
}

class _CareBridgeAppState extends State<CareBridgeApp> {
  late final AppLifecycleListener _lifecycle;

  /// A new one for every person, so signing out, or a sign-in that ended,
  /// also closes the pages that were open on top of the first one.
  var _navigator = GlobalKey<NavigatorState>();
  String? _navigatorOf;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(
      onHide: widget.session.left,
      onShow: widget.session.returned,
    );
    widget.session.start();
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SessionScope(
      session: widget.session,
      child: Builder(
        builder: (context) {
          final session = context.session;
          if (_navigatorOf != session.user?.id) {
            _navigatorOf = session.user?.id;
            _navigator = GlobalKey<NavigatorState>();
          }
          return MaterialApp(
            navigatorKey: _navigator,
            title: context.i18n.t('app.name'),
            debugShowCheckedModeBanner: false,
            locale: Locale(session.locale.name),
            supportedLocales: [
              for (final locale in AppLocale.values) Locale(locale.name),
            ],
            localizationsDelegates: GlobalMaterialLocalizations.delegates,
            theme: carebridgeTheme(
              Brightness.light,
              session.locale,
              branding: session.branding,
            ),
            darkTheme: carebridgeTheme(
              Brightness.dark,
              session.locale,
              branding: session.branding,
            ),
            themeMode: switch (session.user?.theme) {
              'light' => ThemeMode.light,
              'dark' => ThemeMode.dark,
              _ => ThemeMode.system,
            },
            home: const _Home(),
          );
        },
      ),
    );
  }
}

/// Only what the account may open. The API checks every request itself.
class _Home extends StatelessWidget {
  const _Home();

  @override
  Widget build(BuildContext context) {
    final session = context.session;
    return switch (session.status) {
      SessionStatus.loading => const PageFrame(child: LoadingMessage()),
      SessionStatus.guest => const SignInPage(),
      SessionStatus.unreachable => PageFrame(
        onSignOut: session.signOut,
        child: RetryMessage(
          message: context.i18n.t('error.network'),
          onRetry: session.start,
        ),
      ),
      SessionStatus.signedIn when session.user!.mustChangePassword =>
        const ChoosePasswordPage(),
      // A new person gets a new page, never the last one's children.
      SessionStatus.signedIn => MyChildrenPage(key: ValueKey(session.user!.id)),
    };
  }
}
