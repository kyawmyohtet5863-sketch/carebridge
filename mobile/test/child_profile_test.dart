import 'dart:convert';

import 'package:carebridge/core/i18n/i18n.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'support.dart';

const path = '/my/children/c-1/profile';

http.Response data(Object? body) => json(200, {'data': body});

Map<String, Object?> section(String name, String year) => {
  'id': 1,
  'name': name,
  'class': {'id': 1, 'name': 'Grade 7'},
  'academic_year': {'id': 1, 'name': year},
};

Map<String, Object?> profile({
  String? dateOfBirth = '2014-03-09',
  bool inClass = true,
  bool twoClasses = false,
  bool teachers = true,
  List<Map<String, Object?>> corrections = const [],
}) => {
  'id': 'c-1',
  'student_number': 'S-1',
  'name': 'Demo Child',
  'date_of_birth': dateOfBirth,
  'is_active': true,
  'section': inClass ? section('A', '2026-2027') : null,
  'classes': [
    if (inClass) section('A', '2026-2027'),
    if (twoClasses) section('B', '2025-2026'),
  ],
  'link': {
    'relationship': 'Mother',
    'verified_on': '2026-09-01',
    'expires_on': null,
  },
  'teachers': teachers
      ? [
          {'name': 'Demo Math Teacher', 'subjects': 'Mathematics'},
        ]
      : <Object?>[],
  'open_corrections': corrections,
};

FakeApi family(Map<String, Answer> answers, {String? locale}) => FakeApi({
  'GET /me': (_) async => meAs(account(locale: locale)),
  'GET /my/children': (_) async => data([child()]),
  ...answers,
});

Future<void> tapText(WidgetTester tester, String text) async {
  final found = find.text(text).last;
  await tester.ensureVisible(found);
  await tester.pumpAndSettle();
  await tester.tap(found);
  await tester.pumpAndSettle();
}

Future<void> openDetails(
  WidgetTester tester,
  FakeApi fake, {
  AppLocale locale = AppLocale.en,
}) async {
  await openApp(tester, fake, store: MemoryStore(token: 'x'));
  await tapText(tester, I18n(locale).t('parent.detailsWrong'));
}

void main() {
  testWidgets('shows what the school records, and the guardian\'s own link', (
    tester,
  ) async {
    await openDetails(
      tester,
      family({'GET $path': (_) async => data(profile(twoClasses: true))}),
    );
    expect(find.text('Details · Demo Child'), findsOneWidget);
    for (final text in [
      'S-1',
      '9 March 2014',
      'Grade 7 A (2026-2027)',
      'Enrolled',
      'Mother',
      '1 September 2026',
      'Other family members are linked separately and are not shown here.',
      'Grade 7 B (2025-2026)',
    ]) {
      await tester.scrollUntilVisible(
        find.text(text).last,
        200,
        scrollable: find.byType(Scrollable).last,
      );
      expect(find.text(text), findsWidgets, reason: text);
    }
    await tester.scrollUntilVisible(
      find.textContaining('Demo Math Teacher'),
      200,
      scrollable: find.byType(Scrollable).last,
    );
    // The school's check of the link cannot be corrected by a request.
    expect(
      find.bySemanticsLabel('Ask for a correction: Checked by the school on'),
      findsNothing,
    );
  });

  testWidgets('says what is not recorded', (tester) async {
    await openDetails(
      tester,
      family({
        'GET $path': (_) async =>
            data(profile(dateOfBirth: null, inClass: false, teachers: false)),
      }),
    );
    expect(find.text('Not recorded'), findsOneWidget);
    expect(find.text('Not in a class this year'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('No teachers are assigned to the class yet.'),
      200,
      scrollable: find.byType(Scrollable).last,
    );
    // One class or none: no list of classes.
    expect(find.text('Classes'), findsNothing);
  });

  testWidgets('asks for a correction of one fact, which then shows', (
    tester,
  ) async {
    var sent = false;
    final fake = family({
      'GET $path': (_) async => data(
        profile(
          corrections: [
            if (sent)
              {
                'id': 'q-1',
                'details': 'Date of birth: it is 19 March.',
                'status': 'submitted',
                'submitted_at': '2026-12-18T03:00:00+00:00',
              },
          ],
        ),
      ),
      'POST /my/children/c-1/requests': (_) async {
        sent = true;
        return json(201, {'data': <String, Object?>{}});
      },
    });
    await openDetails(tester, fake);
    await tester.tap(
      find.bySemanticsLabel('Ask for a correction: Date of birth'),
    );
    await tester.pumpAndSettle();

    final box = find.descendant(
      of: find.bySemanticsLabel('What is wrong, and what should it say?'),
      matching: find.byType(TextField),
    );
    expect(tester.widget<TextField>(box).controller!.text, 'Date of birth: ');
    await tester.enterText(box, 'Date of birth: it is 19 March.');
    await tapText(tester, 'Send request');

    final body = jsonDecode(
      fake.to('POST /my/children/c-1/requests').single.body,
    ) as Map<String, dynamic>;
    expect(body['topic'], 'profile');
    expect(body['type'], 'correction');
    // Back on the details, loaded again.
    expect(find.text('Corrections you asked for'), findsOneWidget);
    expect(find.text('Waiting'), findsOneWidget);
    expect(
      find.text('Sent 18 December 2026: Date of birth: it is 19 March.'),
      findsOneWidget,
    );
  });

  testWidgets('a child no longer linked is not shown', (tester) async {
    await openDetails(
      tester,
      family({
        'GET $path': (_) async =>
            json(404, {'message': 'Student not found.', 'code': 'not_found'}),
      }),
    );
    expect(find.text('Details · Demo Child'), findsNothing);
    expect(find.textContaining('linked'), findsWidgets);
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

        await openDetails(
          tester,
          family({
            'GET $path': (_) async => data(
              profile(
                twoClasses: true,
                corrections: [
                  {
                    'id': 'q-1',
                    'details': 'The class is wrong.',
                    'status': 'in_progress',
                    'submitted_at': '2026-12-18T03:00:00+00:00',
                  },
                ],
              ),
            ),
          }, locale: locale.name),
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
