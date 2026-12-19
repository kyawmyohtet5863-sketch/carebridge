import 'dart:convert';

import 'package:carebridge/core/i18n/i18n.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'support.dart';

http.Response data(Object? body) => json(200, {'data': body});

Map<String, Object?> device(int id, String name, {bool current = false}) => {
  'id': id,
  'device': name,
  'is_current': current,
  'signed_in_at': '2026-12-01T08:00:00+00:00',
  'last_used_at': '2026-12-18T08:00:00+00:00',
};

final threeDevices = [
  device(1, 'CareBridge app, Android', current: true),
  device(2, 'web'),
  device(3, 'CareBridge app, iPhone'),
];

FakeApi family(
  Map<String, Answer> answers, {
  String? locale,
  List<Map<String, Object?>>? devices,
}) => FakeApi({
  'GET /me': (_) async => meAs(account(locale: locale)),
  'GET /my/children': (_) async => data([child()]),
  'GET /me/sessions': (_) async => data(devices ?? threeDevices),
  ...answers,
});

Future<void> tapText(WidgetTester tester, String text) async {
  final found = find.text(text).last;
  await tester.ensureVisible(found);
  await tester.pumpAndSettle();
  await tester.tap(found);
  await tester.pumpAndSettle();
}

Future<void> openAccount(
  WidgetTester tester,
  FakeApi fake, {
  AppLocale locale = AppLocale.en,
}) async {
  await openApp(tester, fake, store: MemoryStore(token: 'x'));
  await tapText(tester, I18n(locale).t('account.title'));
}

Future<void> fill(WidgetTester tester, String label, String text) async {
  final field = find.descendant(
    of: find.bySemanticsLabel(label),
    matching: find.byType(TextField),
  );
  await tester.ensureVisible(field);
  await tester.enterText(field, text);
}

Map<String, Object?> sent(http.Request request) =>
    jsonDecode(request.body) as Map<String, Object?>;

ThemeMode themeMode(WidgetTester tester) =>
    tester.widget<MaterialApp>(find.byType(MaterialApp)).themeMode!;

void main() {
  testWidgets('opens from My children with the account and its devices', (
    tester,
  ) async {
    await openAccount(tester, family({}));

    expect(find.text('My account'), findsWidgets);
    expect(find.text('Demo Guardian'), findsOneWidget);
    expect(find.text('guardian@example.test'), findsOneWidget);
    expect(find.text('Parent / Guardian'), findsOneWidget);
    expect(find.text('CareBridge app, Android · this device'), findsOneWidget);
    expect(find.text('Unknown browser'), findsOneWidget);
    expect(find.text('CareBridge app, iPhone'), findsOneWidget);
    expect(
      find.text('Signed in 1 December 2026 · last used 18 December 2026'),
      findsNWidgets(3),
    );
    // One button for each other device, none for this one.
    expect(find.bySemanticsLabel('Sign out Unknown browser'), findsOneWidget);
    expect(
      find.bySemanticsLabel('Sign out CareBridge app, iPhone'),
      findsOneWidget,
    );
    expect(
      find.bySemanticsLabel(RegExp('Sign out CareBridge app, Android')),
      findsNothing,
    );
    expect(find.text('Sign out all other devices'), findsOneWidget);
  });

  testWidgets('offers no "all other devices" for only one other', (
    tester,
  ) async {
    await openAccount(
      tester,
      family({}, devices: threeDevices.take(2).toList()),
    );
    expect(find.text('Unknown browser'), findsOneWidget);
    expect(find.text('Sign out all other devices'), findsNothing);
  });

  testWidgets('saves light or dark to the account, and the app follows', (
    tester,
  ) async {
    final fake = family({});
    await openAccount(tester, fake);
    expect(themeMode(tester), ThemeMode.system);

    await tapText(tester, 'Dark');
    expect(sent(fake.to('PATCH /me').single), {'theme': 'dark'});
    expect(themeMode(tester), ThemeMode.dark);

    await tapText(tester, 'Automatic');
    expect(sent(fake.to('PATCH /me').last), {'theme': null});
    expect(themeMode(tester), ThemeMode.system);
  });

  testWidgets('keeps the old choice when it was not saved', (tester) async {
    final fake = family({
      'PATCH /me': (_) async =>
          json(500, {'message': 'Server Error', 'code': 'server_error'}),
    });
    await openAccount(tester, fake);

    await tapText(tester, 'Dark');
    expect(themeMode(tester), ThemeMode.system);
    expect(find.text('Server Error'), findsOneWidget);
    final automatic = tester.widget<ChoiceChip>(
      find.widgetWithText(ChoiceChip, 'Automatic'),
    );
    expect(automatic.selected, isTrue);
  });

  testWidgets('changes the password and shows the devices again', (
    tester,
  ) async {
    final fake = family({
      'PUT /me/password': (_) async => http.Response('', 204),
    });
    await openAccount(tester, fake);
    expect(fake.to('GET /me/sessions'), hasLength(1));

    await fill(tester, 'Current password', 'old-secret-1');
    await fill(tester, 'New password', 'new-secret-2');
    await fill(tester, 'New password again', 'new-secret-2');
    await tapText(tester, 'Change password');

    expect(sent(fake.to('PUT /me/password').single), {
      'current_password': 'old-secret-1',
      'password': 'new-secret-2',
      'password_confirmation': 'new-secret-2',
    });
    expect(
      find.text('Password changed. Your other devices are signed out.'),
      findsOneWidget,
    );
    expect(fake.to('GET /me/sessions'), hasLength(2));
    for (final field in tester.widgetList<TextField>(find.byType(TextField))) {
      expect(field.controller!.text, isEmpty);
    }
    // Still signed in here.
    expect(fake.to('POST /auth/logout'), isEmpty);
  });

  testWidgets('shows what is wrong next to the field', (tester) async {
    final fake = family({
      'PUT /me/password': (_) async => json(422, {
        'message': 'This is not your current password.',
        'errors': {
          'current_password': ['This is not your current password.'],
        },
        'error_codes': {
          'current_password': ['current_password'],
        },
      }),
    });
    await openAccount(tester, fake);

    await fill(tester, 'Current password', 'wrong-one');
    await fill(tester, 'New password', 'new-secret-2');
    await fill(tester, 'New password again', 'new-secret-2');
    await tapText(tester, 'Change password');

    expect(find.text('This is not your current password.'), findsOneWidget);
    expect(find.textContaining('Password changed'), findsNothing);
  });

  testWidgets('signs out one other device after asking', (tester) async {
    final fake = family({
      'DELETE /me/sessions/2': (_) async => http.Response('', 204),
    });
    await openAccount(tester, fake);

    await tester.ensureVisible(
      find.bySemanticsLabel('Sign out Unknown browser'),
    );
    await tester.tap(find.bySemanticsLabel('Sign out Unknown browser'));
    await tester.pumpAndSettle();
    expect(find.text('Sign out Unknown browser?'), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(fake.to('DELETE /me/sessions/2'), isEmpty);

    fake.answers['GET /me/sessions'] = (_) async =>
        data([threeDevices[0], threeDevices[2]]);
    await tester.tap(find.bySemanticsLabel('Sign out Unknown browser'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sign out').last);
    await tester.pumpAndSettle();

    expect(fake.to('DELETE /me/sessions/2'), hasLength(1));
    expect(find.text('Unknown browser'), findsNothing);
    expect(find.text('Sign out all other devices'), findsNothing);
  });

  testWidgets('signs out all other devices after asking', (tester) async {
    final fake = family({
      'DELETE /me/sessions': (_) async => http.Response('', 204),
    });
    await openAccount(tester, fake);

    fake.answers['GET /me/sessions'] = (_) async => data([threeDevices[0]]);
    await tapText(tester, 'Sign out all other devices');
    expect(find.text('Sign out all devices except this one?'), findsOneWidget);
    await tapText(tester, 'Sign out all other devices');

    expect(fake.to('DELETE /me/sessions'), hasLength(1));
    expect(find.text('CareBridge app, iPhone'), findsNothing);
    expect(find.text('CareBridge app, Android · this device'), findsOneWidget);
  });

  testWidgets('says why a device could not be signed out, and looks again', (
    tester,
  ) async {
    final fake = family({
      'DELETE /me/sessions/3': (_) async =>
          json(404, {'message': 'Not found.', 'code': 'not_found'}),
    });
    await openAccount(tester, fake);

    fake.answers['GET /me/sessions'] = (_) async =>
        data(threeDevices.take(2).toList());
    await tester.ensureVisible(
      find.bySemanticsLabel('Sign out CareBridge app, iPhone'),
    );
    await tester.tap(find.bySemanticsLabel('Sign out CareBridge app, iPhone'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sign out').last);
    await tester.pumpAndSettle();

    expect(find.text('Not found.'), findsOneWidget);
    // It had signed out by itself meanwhile.
    expect(find.text('CareBridge app, iPhone'), findsNothing);
  });

  testWidgets('is in Burmese for a Burmese account', (tester) async {
    final my = I18n(AppLocale.my);
    await openAccount(tester, family({}, locale: 'my'), locale: AppLocale.my);

    expect(find.text(my.t('account.theme')), findsOneWidget);
    expect(find.text(my.t('account.devices')), findsOneWidget);
    expect(find.text('Demo Guardian'), findsOneWidget);
  });

  for (final locale in AppLocale.values) {
    for (final brightness in Brightness.values) {
      testWidgets('is readable on a small phone with large letters: '
          '${locale.name}, ${brightness.name}', (tester) async {
        tester.view.physicalSize = const Size(320, 568);
        tester.view.devicePixelRatio = 1;
        tester.platformDispatcher.textScaleFactorTestValue = 2;
        tester.platformDispatcher.platformBrightnessTestValue = brightness;
        addTearDown(tester.view.reset);
        addTearDown(tester.platformDispatcher.clearAllTestValues);

        await openAccount(
          tester,
          family({}, locale: locale.name),
          locale: locale,
        );
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
        // Overflowing text fails the test by itself.
        for (var page = 0; page < 14; page++) {
          await expectLater(tester, meetsGuideline(textContrastGuideline));
          await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
          await tester.drag(
            find.byType(SingleChildScrollView).last,
            const Offset(0, -300),
          );
          await tester.pumpAndSettle();
        }
      });
    }
  }
}
