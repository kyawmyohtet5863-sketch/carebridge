import 'dart:async';
import 'dart:convert';

import 'package:carebridge/core/auth/session.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'support.dart';

const ended = 'Your sign-in has ended. Please sign in again.';
final noChildren = json(200, {'data': <Object>[]});

Future<void> signIn(WidgetTester tester) async {
  await tester.enterText(
    find.byType(TextField).at(0),
    ' guardian@example.test ',
  );
  await tester.enterText(find.byType(TextField).at(1), 'secret words');
  await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('a guardian signs in and sees their children', (tester) async {
    final store = MemoryStore();
    final fake = FakeApi({
      'POST /auth/login': (_) async => signedInAs(account()),
      'GET /my/children': (_) async => json(200, {
        'data': [child()],
      }),
    });
    await openApp(tester, fake, store: store);

    await signIn(tester);

    expect(find.text('My children'), findsOneWidget);
    expect(find.text('Demo Child'), findsOneWidget);
    expect(store.token, 't-1');
    final sent = jsonDecode(fake.to('POST /auth/login').single.body) as Map;
    expect(sent['email'], 'guardian@example.test');
    expect(sent['remember'], true);
    expect(sent['device_name'], 'CareBridge app, Android');
    expect(
      fake.to('GET /my/children').single.headers['Authorization'],
      'Bearer t-1',
    );
  });

  testWidgets('"Keep me signed in" can be switched off', (tester) async {
    final fake = FakeApi({
      'POST /auth/login': (_) async => signedInAs(account()),
      'GET /my/children': (_) async => noChildren,
    });
    await openApp(tester, fake);

    await tester.tap(find.byType(CheckboxListTile));
    await signIn(tester);

    final sent = jsonDecode(fake.to('POST /auth/login').single.body) as Map;
    expect(sent['remember'], false);
  });

  testWidgets('a wrong password is explained, in the chosen language', (
    tester,
  ) async {
    final store = MemoryStore();
    final fake = FakeApi({
      'POST /auth/login': (_) async => json(422, {
        'message': 'These credentials do not match our records.',
        'code': 'validation_failed',
        'errors': {
          'email': ['These credentials do not match our records.'],
        },
        'error_codes': {
          'email': ['auth.failed'],
        },
      }),
    });
    await openApp(tester, fake, store: store);

    await signIn(tester);
    expect(
      find.text('These credentials do not match our records.'),
      findsOneWidget,
    );
    expect(store.token, isNull);

    // Switching the language keeps what was typed, and translates the error.
    await tester.tap(find.text('မြန်မာ'));
    await tester.pumpAndSettle();
    expect(
      find.text('These credentials do not match our records.'),
      findsNothing,
    );
    expect(find.text('secret words'), findsOneWidget);
    expect(find.text(' guardian@example.test '), findsOneWidget);
    expect(store.locale, 'my');
  });

  testWidgets('too many wrong passwords say how long to wait', (tester) async {
    const locked =
        'Too many wrong passwords for this account. Please wait 15 minutes and try again. If you forgot your password, ask the school office for a new one.';
    final fake = FakeApi({
      'POST /auth/login': (_) async => json(422, {
        'message': locked,
        'code': 'validation_failed',
        'errors': {
          'email': [locked],
        },
        'error_codes': {
          'email': ['auth.locked'],
        },
      }),
    });
    await openApp(tester, fake, store: MemoryStore());

    await signIn(tester);
    expect(find.textContaining('Please wait 15 minutes'), findsOneWidget);

    await tester.tap(find.text('မြန်မာ'));
    await tester.pumpAndSettle();
    expect(find.textContaining('15 မိနစ် စောင့်ပြီး'), findsOneWidget);
  });

  testWidgets('a teacher is sent to the website and signed out', (
    tester,
  ) async {
    final store = MemoryStore();
    final fake = FakeApi({
      'POST /auth/login': (_) async => signedInAs(account(role: 'teacher')),
    });
    await openApp(tester, fake, store: store);

    await signIn(tester);

    expect(find.textContaining('for parents and guardians'), findsOneWidget);
    expect(store.token, isNull);
    expect(fake.to('POST /auth/logout'), hasLength(1));
    expect(fake.to('GET /my/children'), isEmpty);
  });

  testWidgets('a stored sign-in opens the children at once', (tester) async {
    final fake = FakeApi({
      'GET /me': (_) async => meAs(account()),
      'GET /my/children': (_) async => noChildren,
    });
    await openApp(tester, fake, store: MemoryStore(token: 'old'));

    expect(find.text('My children'), findsOneWidget);
    expect(find.text('Welcome, Demo Guardian.'), findsOneWidget);
  });

  testWidgets('an ended sign-in is forgotten, and says why', (tester) async {
    final store = MemoryStore(token: 'old');
    await openApp(
      tester,
      FakeApi({'GET /me': (_) async => signedOut}),
      store: store,
    );

    expect(find.text(ended), findsOneWidget);
    expect(store.token, isNull);
  });

  testWidgets('without a connection the sign-in is kept and can be retried', (
    tester,
  ) async {
    var online = false;
    final store = MemoryStore(token: 'old');
    final fake = FakeApi({
      'GET /me': (_) async =>
          online ? meAs(account()) : throw http.ClientException('offline'),
      'GET /my/children': (_) async => noChildren,
    });
    await openApp(tester, fake, store: store);
    expect(find.textContaining('Could not reach the server'), findsOneWidget);
    expect(store.token, 'old');

    online = true;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('My children'), findsOneWidget);
  });

  testWidgets('signing out works without a connection', (tester) async {
    final store = MemoryStore(token: 'old');
    final fake = FakeApi({
      'GET /me': (_) async => meAs(account()),
      'GET /my/children': (_) async => noChildren,
      'POST /auth/logout': (_) async => throw http.ClientException('offline'),
    });
    await openApp(tester, fake, store: store);

    await tester.tap(find.byTooltip('Sign out'));
    await tester.pumpAndSettle();

    expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
    expect(find.text(ended), findsNothing);
    expect(store.token, isNull);
    // Report PDFs shared from this phone are deleted too.
    expect(store.filesCleared, 1);
  });

  testWidgets('a late refusal of an old sign-in does not end the new one', (
    tester,
  ) async {
    final late = Completer<http.Response>();
    final fake = FakeApi({
      'GET /me': (_) async => meAs(account()),
      'GET /my/children': (request) async =>
          request.headers['Authorization'] == 'Bearer old'
          ? await late.future
          : noChildren,
      'POST /auth/login': (_) async =>
          signedInAs(account(id: 'u-2', name: 'Second Guardian')),
    });
    final session = Session(fake.client, MemoryStore(token: 'old'));
    await session.start();
    final oldRequest = session.send('GET', '/my/children');
    await session.signOut();
    await session.signIn('second@example.test', 'password', remember: true);

    late.complete(signedOut);
    await expectLater(oldRequest, throwsException);

    expect(session.status, SessionStatus.signedIn);
    expect(session.user!.name, 'Second Guardian');
  });

  testWidgets('an app left too long closes when it comes back', (tester) async {
    var now = DateTime(2026, 12, 17, 8);
    final fake = FakeApi({
      'GET /me': (_) async => meAs(account(), idleMinutes: 120),
      'GET /my/children': (_) async => noChildren,
    });
    final session = await openApp(
      tester,
      fake,
      store: MemoryStore(token: 'old'),
      now: () => now,
    );

    session.left();
    now = now.add(const Duration(minutes: 119));
    await session.returned();
    expect(session.status, SessionStatus.signedIn);

    session.left();
    now = now.add(const Duration(minutes: 120));
    await session.returned();
    await tester.pumpAndSettle();
    expect(find.text(ended), findsOneWidget);
  });

  testWidgets('a temporary password must be replaced first', (tester) async {
    var changed = false;
    final fake = FakeApi({
      'GET /me': (_) async => meAs(account(mustChangePassword: !changed)),
      'GET /my/children': (_) async => noChildren,
      'PUT /me/password': (request) async {
        final sent = jsonDecode(request.body) as Map;
        if (sent['current_password'] != 'temporary') {
          return json(422, {
            'message': 'This is not your current password.',
            'errors': {
              'current_password': ['This is not your current password.'],
            },
            'error_codes': {
              'current_password': ['current_password'],
            },
          });
        }
        changed = true;
        return http.Response('', 204);
      },
    });
    await openApp(tester, fake, store: MemoryStore(token: 'old'));
    expect(find.text('Choose your own password'), findsOneWidget);
    expect(fake.to('GET /my/children'), isEmpty);

    Future<void> save(String current) async {
      await tester.enterText(find.byType(TextField).at(0), current);
      await tester.enterText(find.byType(TextField).at(1), 'a long password');
      await tester.enterText(find.byType(TextField).at(2), 'a long password');
      final button = find.text('Save my password');
      await tester.ensureVisible(button);
      await tester.tap(button);
      await tester.pumpAndSettle();
    }

    await save('wrong');
    expect(find.text('This is not your current password.'), findsOneWidget);

    await save('temporary');
    expect(find.text('My children'), findsOneWidget);
  });
}
