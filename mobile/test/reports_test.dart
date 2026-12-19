import 'package:carebridge/core/i18n/i18n.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'support.dart';

const list = '/my/children/c-1/reports';
const one = '$list/r-1';

const period = {
  'name': 'November 2026',
  'starts_on': '2026-11-01',
  'ends_on': '2026-11-30',
};

Map<String, Object?> summary({
  String id = 'r-1',
  int revision = 1,
  String? receivedAt,
  bool archived = false,
}) => {
  'id': id,
  'exam_period': period,
  'revision': revision,
  'published_at': '2026-12-01T12:00:00+00:00',
  'received_at': receivedAt,
  'archived': archived,
  'academic_year': '2026-2027',
  'subjects': <Object?>[],
};

Map<String, Object?> report({
  int revision = 1,
  int latest = 1,
  String? receivedAt,
  bool archived = false,
}) => {
  'id': 'r-1',
  'revision': revision,
  'latest_revision': latest,
  'published_at': '2026-12-01T12:00:00+00:00',
  'published_by': 'Demo Office',
  'student': {'id': 'c-1', 'student_number': 'S-1', 'name': 'Demo Child'},
  'section': {'class': 'Grade 7', 'name': 'A', 'academic_year': '2026-2027'},
  'exam_period': period,
  'subjects': [
    {
      'code': 'MATH',
      'name': 'Mathematics',
      'mark': 80.0,
      'not_assessed': false,
      'max_mark': 100,
      'grade': 'A',
      'comment': 'Explains the steps well.',
    },
    {
      'code': 'ENG',
      'name': 'English',
      'mark': 72.5,
      'not_assessed': false,
      'max_mark': 100.0,
      'grade': 'B',
      'comment': null,
    },
    {
      'code': 'ART',
      'name': 'Art',
      'mark': null,
      'not_assessed': true,
      'max_mark': 100,
      'grade': null,
      'comment': null,
    },
  ],
  'grade_bands': [
    {'grade': 'A', 'min_percent': 80, 'meaning': 'Excellent'},
    {'grade': 'B', 'min_percent': 0, 'meaning': null},
  ],
  'general_comment': 'A good month.',
  'attendance': {'present': 18, 'absent': 1, 'late': 2, 'leave': 0},
  'correction': revision == 1
      ? null
      : {
          'reason': 'The English mark was wrong.',
          'replaces_revision': revision - 1,
          'replaces_published_at': '2026-11-30T12:00:00+00:00',
        },
  'received_at': receivedAt,
  'archived': archived,
  'revisions': <Object?>[],
};

http.Response data(Object? body) => json(200, {'data': body});

http.Response reports(List<Object?> reports) => data({
  'student': {'id': 'c-1', 'student_number': 'S-1', 'name': 'Demo Child'},
  'reports': reports,
});

FakeApi family(Map<String, Answer> answers, {String? locale}) => FakeApi({
  'GET /me': (_) async => meAs(account(locale: locale)),
  'GET /my/children': (_) async => data([child(reports: 1, newReports: 1)]),
  'GET $list': (_) async => reports([summary()]),
  ...answers,
});

Future<void> openReports(WidgetTester tester, FakeApi fake) async {
  await openApp(tester, fake, store: MemoryStore(token: 'x'));
  await tester.tap(find.text('Reports'));
  await tester.pumpAndSettle();
}

Future<void> openReport(WidgetTester tester, FakeApi fake) async {
  await openReports(tester, fake);
  await tester.tap(find.text('November 2026'));
  await tester.pumpAndSettle();
}

Future<void> show(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('lists the reports, and says what is new', (tester) async {
    await openReports(
      tester,
      family({
        'GET $list': (_) async => reports([
          summary(),
          summary(
            id: 'r-0',
            revision: 2,
            receivedAt: '2026-12-02T12:00:00+00:00',
            archived: true,
          ),
        ]),
      }),
    );

    expect(find.text('Demo Child'), findsOneWidget);
    expect(find.text('New'), findsOneWidget);
    expect(find.text('1 November 2026 to 30 November 2026'), findsNWidgets(2));
    expect(
      find.text(
        'Corrected (version 2) · Earlier school year · '
        'Received 2 December 2026',
      ),
      findsOneWidget,
    );
  });

  testWidgets('a child without reports has no link to them', (tester) async {
    await openApp(
      tester,
      family({
        'GET /my/children': (_) async => data([child()]),
      }),
      store: MemoryStore(token: 'x'),
    );
    expect(find.text('Reports'), findsNothing);
  });

  testWidgets('shows a report as it was published', (tester) async {
    await openReport(tester, family({'GET $one': (_) async => data(report())}));

    for (final text in [
      'Monthly report · November 2026',
      'Grade 7 A · 2026-2027',
      '80 / 100',
      'Grade A',
      'Explains the steps well.',
      '72.5 / 100',
      'Not assessed',
      'Grades: A from 80% (Excellent) · B from 0%',
      'Attendance (1 November 2026 to 30 November 2026)',
      '18',
      'A good month.',
      'Published by Demo Office on 1 December 2026',
    ]) {
      await show(tester, find.text(text));
      expect(find.text(text), findsOneWidget, reason: text);
    }
  });

  testWidgets('confirming a report sends its version, and the list knows', (
    tester,
  ) async {
    String? received;
    final fake = family({
      'GET $list': (_) async => reports([summary(receivedAt: received)]),
      'GET $one': (_) async => data(report(receivedAt: received)),
      'POST $one/receipt': (_) async {
        received = '2026-12-03T12:00:00+00:00';
        return data({'received_at': received});
      },
    });
    await openReport(tester, fake);

    final confirm = find.text('I have received this report');
    await show(tester, confirm);
    await tester.tap(confirm);
    await tester.pumpAndSettle();

    expect(fake.to('POST $one/receipt').single.body, '{"revision":1}');
    expect(confirm, findsNothing);
    expect(
      find.text('You confirmed receiving this version on 3 December 2026.'),
      findsOneWidget,
    );

    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.text('New'), findsNothing);
    expect(find.text('Received 3 December 2026'), findsOneWidget);
  });

  testWidgets('a correction published meanwhile is shown, not confirmed', (
    tester,
  ) async {
    var latest = 1;
    const message = 'The school has published a newer version of this report.';
    await openReport(
      tester,
      family({
        'GET $one': (_) async => data(report(revision: latest, latest: latest)),
        'POST $one/receipt': (_) async {
          latest = 2;
          return json(409, {'message': message, 'code': 'conflict'});
        },
      }),
    );

    final confirm = find.text('I have received this report');
    await show(tester, confirm);
    await tester.tap(confirm);
    await tester.pumpAndSettle();

    await show(tester, find.text(message));
    expect(find.textContaining('You confirmed'), findsNothing);
    await show(tester, find.textContaining('The English mark was wrong.'));
  });

  testWidgets('opens the version a correction replaced, and comes back', (
    tester,
  ) async {
    await openReport(
      tester,
      family({
        'GET $one': (_) async => data(report(revision: 2, latest: 2)),
        'GET $one?revision=1': (_) async => data(report(latest: 2)),
      }),
    );
    expect(find.textContaining('This report was corrected'), findsOneWidget);

    await tester.tap(find.text('See the earlier version'));
    await tester.pumpAndSettle();
    expect(find.textContaining('This is an earlier version'), findsOneWidget);
    // Only the current version can be confirmed.
    await show(tester, find.text('Save or share as PDF'));
    expect(find.text('I have received this report'), findsNothing);

    await show(tester, find.text('See the current version'));
    await tester.tap(find.text('See the current version'));
    await tester.pumpAndSettle();
    expect(find.textContaining('This report was corrected'), findsOneWidget);
  });

  testWidgets('a child no longer linked disappears from an open page', (
    tester,
  ) async {
    var linked = true;
    await openReports(
      tester,
      family({
        'GET $list': (_) async => linked
            ? reports([summary()])
            : json(404, {'message': 'Student not found.', 'code': 'not_found'}),
      }),
    );
    expect(find.text('November 2026'), findsOneWidget);

    linked = false;
    await tester.fling(find.text('November 2026'), const Offset(0, 400), 1000);
    await tester.pumpAndSettle();
    expect(find.text('November 2026'), findsNothing);
    expect(
      find.text('This child is not linked to your account.'),
      findsOneWidget,
    );
  });

  testWidgets('a sign-in that ended closes the open report', (tester) async {
    await openReport(
      tester,
      family({
        'GET $one': (_) async => data(report()),
        'POST $one/receipt': (_) async => signedOut,
      }),
    );
    final confirm = find.text('I have received this report');
    await show(tester, confirm);
    await tester.tap(confirm);
    await tester.pumpAndSettle();

    expect(find.textContaining('Your sign-in has ended'), findsOneWidget);
    expect(find.text('Demo Child'), findsNothing);
    expect(find.byType(BackButton), findsNothing);
  });

  test('writes dates as the website does', () {
    const en = I18n(AppLocale.en);
    const my = I18n(AppLocale.my);
    expect(en.date('2026-12-07'), '7 December 2026');
    expect(my.date('2026-12-07'), '2026 ဒီဇင်ဘာ 7');
    // The day where the phone is.
    final here = DateTime(2026, 12, 7, 0, 30).toUtc().toIso8601String();
    expect(en.date(here), '7 December 2026');
  });

  testWidgets('a Burmese line never breaks inside the word for website', (
    tester,
  ) async {
    const i18n = I18n(AppLocale.my);
    final text = i18n.t('mobile.familiesOnly');
    final at = text.indexOf('ဝ\u2060ဘ်');
    expect(at, isNonNegative);
    for (var width = 60.0; width < 600; width += 7) {
      final painter = TextPainter(
        text: TextSpan(
          text: text,
          style: const TextStyle(fontFamily: 'NotoSansMyanmar', fontSize: 14),
        ),
        textDirection: TextDirection.ltr,
      )..layout(maxWidth: width);
      final line = painter.getLineBoundary(TextPosition(offset: at));
      expect(line.end, greaterThan(at + 2), reason: 'width $width');
      painter.dispose();
    }
  });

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

          Future<void> check() async {
            await expectLater(tester, meetsGuideline(textContrastGuideline));
            await expectLater(
              tester,
              meetsGuideline(androidTapTargetGuideline),
            );
            await expectLater(
              tester,
              meetsGuideline(labeledTapTargetGuideline),
            );
          }

          final fake = family({
            'GET $one': (_) async =>
                data(report(revision: 2, latest: 2, archived: true)),
          }, locale: locale);
          await openApp(tester, fake, store: MemoryStore(token: 'x'));
          final link = find.text(
            I18n(AppLocale.parse(locale)!).t('parent.reports'),
          );
          await show(tester, link);
          await tester.tap(link);
          await tester.pumpAndSettle();
          await check();
          await show(tester, find.text('November 2026'));
          await tester.tap(find.text('November 2026'));
          await tester.pumpAndSettle();

          // Overflowing text fails the test by itself.
          for (var page = 0; page < 12; page++) {
            await check();
            await tester.drag(
              find.byType(Scrollable).last,
              const Offset(0, -400),
            );
            await tester.pumpAndSettle();
          }
          expect(find.byType(FilledButton), findsOneWidget);
        },
      );
    }
  }
}
