import 'dart:convert';

import 'package:carebridge/core/i18n/i18n.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'support.dart';

const path = '/portfolio/students/c-1';

http.Response data(Object? body) => json(200, {'data': body});

const circle = [
  {
    'id': 'g-2',
    'name': 'Demo Second Guardian',
    'role': 'guardian',
    'detail': 'Father',
  },
  {
    'id': 't-1',
    'name': 'Demo Math Teacher',
    'role': 'teacher',
    'detail': 'Mathematics',
  },
];

Map<String, Object?> rule({
  bool guardians = true,
  bool teachers = true,
  String preselect = 'family',
}) => {'guardians': guardians, 'teachers': teachers, 'preselect': preselect};

Map<String, Object?> mine({
  String id = 'e-1',
  String title = 'Helped cook dinner',
  String status = 'draft',
  List<Map<String, String>> audience = const [],
}) => {
  'id': id,
  'kind': 'activity',
  'context': 'home',
  'occurred_on': '2026-12-12',
  'title': title,
  'observation': 'Measured the rice and water by herself.',
  'interpretation': null,
  'student_words': null,
  'next_step': null,
  'author': {'name': 'Demo Guardian', 'role': 'guardian'},
  'is_mine': true,
  'revision': 1,
  'revised_at': null,
  'revision_reason': null,
  'earlier_versions': 0,
  'is_new': false,
  'shared_at': status == 'draft' ? null : '2026-12-13T03:00:00+00:00',
  'status': status,
  'was_shared': status != 'draft',
  'audience': audience,
  'student_agreed_at': null,
  'withdrawn_at': null,
  'withdrawal_reason': null,
};

http.Response portfolio(
  List<Object?> entries, {
  Map<String, Object?>? sharing,
}) => data({
  'student': {'id': 'c-1', 'student_number': 'S-1', 'name': 'Demo Child'},
  'circle': circle,
  'sharing': sharing ?? rule(),
  'school_year': null,
  'entries': entries,
  'seen_as_of': '2026-12-18T04:00:00+00:00',
});

FakeApi family(Map<String, Answer> answers, {String? locale}) => FakeApi({
  'GET /me': (_) async => meAs(account(locale: locale)),
  'GET /my/children': (_) async => data([child()]),
  'POST /seen': (_) async => http.Response('', 204),
  ...answers,
});

Future<void> tapText(WidgetTester tester, String text) async {
  final found = find.text(text).last;
  await tester.ensureVisible(found);
  await tester.pumpAndSettle();
  await tester.tap(found);
  await tester.pumpAndSettle();
}

Future<void> openPortfolio(
  WidgetTester tester,
  FakeApi fake, {
  AppLocale locale = AppLocale.en,
}) async {
  await openApp(tester, fake, store: MemoryStore(token: 'x'));
  await tapText(tester, I18n(locale).t('portfolio.title'));
}

/// The text box under a label.
Finder field(String label) => find.descendant(
  of: find.bySemanticsLabel(label),
  matching: find.byType(TextField),
);

Map<String, dynamic> sent(http.Request request) =>
    jsonDecode(request.body) as Map<String, dynamic>;

void main() {
  group('a new entry', () {
    testWidgets('is saved as a private draft', (tester) async {
      var saved = false;
      final fake = family({
        'GET $path': (_) async =>
            portfolio(saved ? [mine(title: 'Watered the garden')] : const []),
        'POST $path/entries': (_) async {
          saved = true;
          return json(201, {'data': mine()});
        },
      });
      await openPortfolio(tester, fake);
      await tapText(tester, 'New entry');
      expect(
        find.text(
          'This is saved as a private draft. Only you can see it until you '
          'share it.',
        ),
        findsOneWidget,
      );

      await tapText(tester, 'Interest');
      await tapText(tester, 'At home');
      await tester.enterText(field('Activity'), ' Watered the garden ');
      await tester.enterText(field('What happened'), 'Every morning.');
      await tester.enterText(
        field('Demo Child’s own words (optional)'),
        'The beans grew!',
      );
      await tapText(tester, 'Save draft');

      final today = DateTime.now().toIso8601String().substring(0, 10);
      expect(fake.to('POST $path/entries').map(sent), [
        {
          'kind': 'interest',
          'context': 'home',
          'occurred_on': today,
          'title': 'Watered the garden',
          'observation': 'Every morning.',
          'interpretation': null,
          'student_words': 'The beans grew!',
          'next_step': null,
        },
      ]);
      // Back on the portfolio, which shows the new entry.
      expect(find.text('Watered the garden'), findsOneWidget);
      expect(find.text('Private draft'), findsOneWidget);
    });

    testWidgets('shows what the server says is missing', (tester) async {
      final fake = family({
        'GET $path': (_) async => portfolio(const []),
        'POST $path/entries': (_) async => json(422, {
          'message': 'The title field is required.',
          'errors': {
            'title': ['The title field is required.'],
            'observation': ['The observation field is required.'],
          },
        }),
      });
      await openPortfolio(tester, fake);
      await tapText(tester, 'New entry');
      await tapText(tester, 'Save draft');

      expect(find.text('The title field is required.'), findsOneWidget);
      expect(find.text('The observation field is required.'), findsOneWidget);
      expect(find.text('Save draft'), findsOneWidget);
    });

    testWidgets('can be left without saving', (tester) async {
      final fake = family({'GET $path': (_) async => portfolio(const [])});
      await openPortfolio(tester, fake);
      await tapText(tester, 'New entry');
      await tapText(tester, 'Cancel');
      expect(find.text('New entry'), findsOneWidget);
      expect(fake.to('POST $path/entries'), isEmpty);
      expect(fake.to('GET $path'), hasLength(1));
    });
  });

  testWidgets('changing a shared entry asks why', (tester) async {
    final fake = family({
      'GET $path': (_) async => portfolio([
        mine(
          status: 'shared',
          audience: [
            {'id': 't-1', 'name': 'Demo Math Teacher', 'role': 'teacher'},
          ],
        ),
      ]),
      'PATCH /portfolio/entries/e-1': (_) async => data(mine()),
    });
    await openPortfolio(tester, fake);
    expect(find.text('Shared with Demo Math Teacher'), findsOneWidget);
    // Shared once, so it can no longer be deleted.
    expect(find.text('Delete'), findsNothing);

    await tapText(tester, 'Change');
    expect(find.text('Change entry'), findsOneWidget);
    expect(
      tester.widget<TextField>(field('Activity')).controller!.text,
      'Helped cook dinner',
    );
    await tester.enterText(field('Why are you changing it?'), 'Fixed a word.');
    await tapText(tester, 'Save');

    expect(fake.to('PATCH /portfolio/entries/e-1').map(sent).single, {
      'kind': 'activity',
      'context': 'home',
      'occurred_on': '2026-12-12',
      'title': 'Helped cook dinner',
      'observation': 'Measured the rice and water by herself.',
      'interpretation': null,
      'student_words': null,
      'next_step': null,
      'reason': 'Fixed a word.',
    });
  });

  group('sharing', () {
    testWidgets('ticks the family in advance and needs the child’s agreement', (
      tester,
    ) async {
      final fake = family({
        'GET $path': (_) async => portfolio([mine()]),
        'POST /portfolio/entries/e-1/share': (_) async => data(mine()),
      });
      await openPortfolio(tester, fake);
      await tapText(tester, 'Share…');

      expect(find.text('Who can see this?'), findsOneWidget);
      expect(find.text('Guardian · Father'), findsOneWidget);
      expect(find.text('Teacher · Mathematics'), findsOneWidget);
      expect(
        find.text('It will be shown to: Demo Second Guardian.'),
        findsOneWidget,
      );

      await tapText(tester, 'Demo Math Teacher');
      expect(
        find.text(
          'It will be shown to: Demo Second Guardian, Demo Math Teacher.',
        ),
        findsOneWidget,
      );
      await tapText(
        tester,
        'Demo Child agreed to share this with the people '
        'chosen.',
      );
      await tapText(tester, 'Share');

      expect(fake.to('POST /portfolio/entries/e-1/share').map(sent), [
        {
          'audience': ['g-2', 't-1'],
          'student_agreed': true,
        },
      ]);
      expect(find.text('Who can see this?'), findsNothing);
    });

    testWidgets('shows a refusal next to the agreement', (tester) async {
      final fake = family({
        'GET $path': (_) async => portfolio([mine()]),
        'POST /portfolio/entries/e-1/share': (_) async => json(422, {
          'message': 'Confirm that the student agreed.',
          'errors': {
            'student_agreed': ['Confirm that the student agreed.'],
          },
        }),
      });
      await openPortfolio(tester, fake);
      await tapText(tester, 'Share…');
      await tapText(tester, 'Share');
      expect(find.text('Confirm that the student agreed.'), findsOneWidget);
      expect(find.text('Who can see this?'), findsOneWidget);
    });

    testWidgets('offers only the people the school allows', (tester) async {
      await openPortfolio(
        tester,
        family({
          'GET $path': (_) async => portfolio([
            mine(
              status: 'shared',
              audience: [
                {
                  'id': 'g-2',
                  'name': 'Demo Second Guardian',
                  'role': 'guardian',
                },
                {'id': 't-1', 'name': 'Demo Math Teacher', 'role': 'teacher'},
              ],
            ),
          ], sharing: rule(teachers: false)),
        }),
      );
      await tapText(tester, 'Change who can see');

      expect(find.text('Teacher · Mathematics'), findsNothing);
      expect(
        find.text(
          'The school does not allow sharing with teachers at the moment.',
        ),
        findsOneWidget,
      );
      expect(
        find.text(
          'Saving leaves out Demo Math Teacher: the school no longer allows '
          'sharing with them. They keep seeing this entry until you save.',
        ),
        findsOneWidget,
      );
      expect(find.text('Save who can see'), findsOneWidget);
    });

    testWidgets('says so when the school has paused sharing', (tester) async {
      await openPortfolio(
        tester,
        family({
          'GET $path': (_) async => portfolio([
            mine(),
          ], sharing: rule(guardians: false, teachers: false)),
        }),
      );
      await tapText(tester, 'Share…');
      expect(
        find.text(
          'The school has paused sharing growth entries. You can still keep '
          'private drafts and withdraw shared entries.',
        ),
        findsOneWidget,
      );
      final share = tester.widget<FilledButton>(
        find.widgetWithText(FilledButton, 'Share'),
      );
      expect(share.onPressed, isNull);
    });
  });

  testWidgets('withdraws a shared entry, with a reason', (tester) async {
    var withdrawn = false;
    final fake = family({
      'GET $path': (_) async => portfolio([
        withdrawn
            ? {
                ...mine(status: 'withdrawn'),
                'withdrawn_at': '2026-12-18T05:00:00+00:00',
                'withdrawal_reason': 'Shared too early.',
              }
            : mine(
                status: 'shared',
                audience: [
                  {'id': 't-1', 'name': 'Demo Math Teacher', 'role': 'teacher'},
                ],
              ),
      ]),
      'POST /portfolio/entries/e-1/withdraw': (_) async {
        withdrawn = true;
        return data(mine());
      },
    });
    await openPortfolio(tester, fake);
    await tapText(tester, 'Withdraw');
    expect(
      find.text(
        'The people you shared it with will no longer see it. This cannot '
        'undo what they have already read or saved.',
      ),
      findsOneWidget,
    );
    await tester.enterText(
      field('Why are you withdrawing it? (optional)'),
      'Shared too early.',
    );
    await tapText(tester, 'Withdraw');

    expect(fake.to('POST /portfolio/entries/e-1/withdraw').map(sent), [
      {'reason': 'Shared too early.'},
    ]);
    expect(find.text('Withdrawn'), findsOneWidget);
    expect(
      find.text(
        'Withdrawn on 18 December 2026. Only you can see it now. '
        'Reason: Shared too early.',
      ),
      findsOneWidget,
    );
  });

  testWidgets('deletes a draft after asking', (tester) async {
    var deleted = false;
    final fake = family({
      'GET $path': (_) async => portfolio(deleted ? const [] : [mine()]),
      'DELETE /portfolio/entries/e-1': (_) async {
        deleted = true;
        return http.Response('', 204);
      },
    });
    await openPortfolio(tester, fake);

    await tapText(tester, 'Delete');
    expect(find.text('Delete the draft “Helped cook dinner”?'), findsOneWidget);
    await tapText(tester, 'Cancel');
    expect(fake.to('DELETE /portfolio/entries/e-1'), isEmpty);

    await tapText(tester, 'Delete');
    await tapText(tester, 'Delete');
    expect(fake.to('DELETE /portfolio/entries/e-1'), hasLength(1));
    expect(find.text('Helped cook dinner'), findsNothing);
  });

  for (final locale in AppLocale.values) {
    for (final brightness in Brightness.values) {
      for (final button in ['portfolio.new', 'portfolio.share']) {
        testWidgets('is readable on a small phone with large letters: '
            '$button, ${locale.name}, ${brightness.name}', (tester) async {
          tester.view.physicalSize = const Size(320, 568);
          tester.view.devicePixelRatio = 1;
          tester.platformDispatcher.textScaleFactorTestValue = 2;
          tester.platformDispatcher.platformBrightnessTestValue = brightness;
          addTearDown(tester.view.reset);
          addTearDown(tester.platformDispatcher.clearAllTestValues);

          final i18n = I18n(locale);
          await openPortfolio(
            tester,
            family({
              'GET $path': (_) async => portfolio([mine()]),
            }, locale: locale.name),
            locale: locale,
          );
          await tapText(tester, i18n.t(button));
          await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
          // Overflowing text fails the test by itself.
          for (var page = 0; page < 12; page++) {
            await expectLater(tester, meetsGuideline(textContrastGuideline));
            await expectLater(
              tester,
              meetsGuideline(labeledTapTargetGuideline),
            );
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
}
