// Runs on a real phone or simulator, with the platform's own storage, e.g.
// on the iPhone simulator in CI: flutter test integration_test -d <device>.
// It needs no server: nobody is signed in, so the app opens on signing in.
import 'package:carebridge/app/app.dart';
import 'package:carebridge/app/config.dart';
import 'package:carebridge/core/api/api_client.dart';
import 'package:carebridge/core/auth/session.dart';
import 'package:carebridge/core/storage/device_store.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('keeps the sign-in in the secure storage, and forgets it', (
    tester,
  ) async {
    final store = PhoneStore();
    // Whatever an earlier run left behind.
    await store.readToken();
    await store.clearToken();
    expect(await store.readToken(), isNull);
    await store.writeToken('made-up-token');
    expect(await store.readToken(), 'made-up-token');
    await store.clearToken();
    expect(await store.readToken(), isNull);

    await store.writeLocale('my');
    expect(await store.readLocale(), 'my');
    await store.writeLocale('en');
  });

  testWidgets('opens on signing in when nobody is signed in', (tester) async {
    await PhoneStore().clearToken();
    final session = Session(
      ApiClient(apiUrl(), timeout: const Duration(seconds: 3)),
      PhoneStore(),
    );
    await tester.pumpWidget(CareBridgeApp(session: session));
    // Real time passes here; without a server, asking it may take a moment.
    for (var i = 0; i < 100 && session.status != SessionStatus.guest; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    await tester.pumpAndSettle();
    expect(session.status, SessionStatus.guest);
    expect(find.text('Sign in'), findsWidgets);
  });
}
