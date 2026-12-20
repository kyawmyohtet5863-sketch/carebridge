import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'support.dart';

final busyChild = child(
  reports: 3,
  newReports: 1,
  goals: 1,
  entries: 2,
  answers: 1,
  nextSteps: [
    {
      'id': 'g-1',
      'title': 'Read together',
      'action': 'Read one page every evening.',
      'responsible': 'Demo Guardian',
      'responsible_is_you': true,
      'follow_up_on': '2026-12-07',
      'status': 'active',
    },
    {
      'id': 'g-2',
      'title': 'Football club',
      'action': 'Visit the club on Friday.',
      'responsible': 'Demo Teacher',
      'responsible_is_you': false,
      'follow_up_on': null,
      'status': 'agreed',
    },
  ],
);

FakeApi withChildren(List<Object?> children, {String? locale}) => FakeApi({
  'GET /me': (_) async => meAs(account(locale: locale)),
  'GET /my/children': (_) async => json(200, {'data': children}),
});

void main() {
  testWidgets('shows what is new and the agreed next steps', (tester) async {
    await openApp(
      tester,
      withChildren([busyChild]),
      store: MemoryStore(token: 'x'),
    );

    for (final text in [
      'Grade 7 A (2026-2027)',
      '3 published reports',
      '1 new',
      'A support goal is waiting for your answer.',
      'Read together',
      'Your step · Looking again on 7 December',
      'With Demo Teacher',
    ]) {
      expect(find.text(text), findsOneWidget, reason: text);
    }
  });

  testWidgets('in Burmese, names stay as written', (tester) async {
    await openApp(
      tester,
      withChildren([busyChild], locale: 'my'),
      store: MemoryStore(token: 'x'),
    );

    expect(find.text('My children'), findsNothing);
    expect(find.text('Demo Child'), findsOneWidget);
    expect(find.text('Read together'), findsOneWidget);
    expect(find.textContaining('ဒီဇင်ဘာ 7'), findsOneWidget);
  });

  testWidgets('says when a child is not in a class, or has left', (
    tester,
  ) async {
    await openApp(
      tester,
      withChildren([child(enrolled: false, isActive: false)]),
      store: MemoryStore(token: 'x'),
    );

    expect(
      find.text('Not enrolled in a class · No longer enrolled'),
      findsOneWidget,
    );
    expect(find.text('No published reports yet.'), findsOneWidget);
  });

  testWidgets('without linked children, offers to ask for one', (tester) async {
    await openApp(tester, withChildren([]), store: MemoryStore(token: 'x'));

    expect(
      find.text('No children are linked to your account yet.'),
      findsOneWidget,
    );
    expect(find.text('Ask the school to add your child'), findsOneWidget);
    expect(find.text('Add a child'), findsNothing);
  });

  testWidgets(
    'a failed start can be retried; a failed refresh keeps the list',
    (tester) async {
      var online = false;
      final fake = FakeApi({
        'GET /me': (_) async => meAs(account()),
        'GET /my/children': (_) async => online
            ? json(200, {
                'data': [child()],
              })
            : throw http.ClientException('offline'),
      });
      await openApp(tester, fake, store: MemoryStore(token: 'x'));
      expect(find.text('Demo Child'), findsNothing);

      online = true;
      await tester.tap(find.text('Try again'));
      await tester.pumpAndSettle();
      expect(find.text('Demo Child'), findsOneWidget);

      online = false;
      await tester.fling(find.text('Demo Child'), const Offset(0, 400), 1000);
      await tester.pumpAndSettle();
      expect(find.text('Demo Child'), findsOneWidget);
      expect(find.textContaining('Could not reach the server'), findsOneWidget);
    },
  );

  for (final locale in ['en', 'my']) {
    for (final brightness in Brightness.values) {
      testWidgets(
        'is readable on a small phone with large letters: $locale, ${brightness.name}',
        (tester) async {
          tester.view.physicalSize = const Size(320, 568);
          tester.view.devicePixelRatio = 1;
          tester.platformDispatcher.textScaleFactorTestValue = 2;
          tester.platformDispatcher.platformBrightnessTestValue = brightness;
          addTearDown(tester.view.reset);
          addTearDown(tester.platformDispatcher.clearAllTestValues);

          // Overflowing text fails the test by itself.
          await openApp(
            tester,
            withChildren([busyChild], locale: locale),
            store: MemoryStore(token: 'x'),
          );
          await expectLater(tester, meetsGuideline(textContrastGuideline));
          await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
          await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
        },
      );
    }
  }
}
