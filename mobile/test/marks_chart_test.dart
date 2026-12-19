import 'package:carebridge/core/i18n/i18n.dart';
import 'package:carebridge/features/reports/marks_lines.dart';
import 'package:carebridge/features/reports/report.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'support.dart';

const list = '/my/children/c-1/reports';

http.Response data(Object? body) => json(200, {'data': body});

Map<String, Object?> mark(
  String code,
  String name,
  num? mark, {
  num max = 100,
  bool notAssessed = false,
}) => {
  'code': code,
  'name': name,
  'mark': mark,
  'not_assessed': notAssessed,
  'max_mark': max,
  'grade': null,
  'comment': null,
};

Map<String, Object?> summary(
  String id,
  String period,
  String startsOn,
  List<Map<String, Object?>> subjects, {
  String year = '2026-2027',
}) => {
  'id': id,
  'exam_period': {'name': period, 'starts_on': startsOn, 'ends_on': startsOn},
  'revision': 1,
  'published_at': '2026-12-01T12:00:00+00:00',
  'received_at': '2026-12-02T12:00:00+00:00',
  'archived': year != '2026-2027',
  'academic_year': year,
  'subjects': subjects,
};

/// Newest first, as the API gives them.
final threeMonths = [
  summary('r-3', 'December 2026', '2026-12-01', [
    mark('MATH', 'Mathematics', 85),
    mark('ENG', 'English', null, notAssessed: true),
  ]),
  summary('r-2', 'November 2026', '2026-11-01', [
    mark('MATH', 'Mathematics', 80),
  ]),
  summary('r-1', 'October 2026', '2026-10-01', [
    mark('MATH', 'Mathematics', 72.5),
    mark('ENG', 'English', 64),
  ]),
];

FakeApi family(List<Object?> reports, {String? locale}) => FakeApi({
  'GET /me': (_) async => meAs(account(locale: locale)),
  'GET /my/children': (_) async => data([child(reports: reports.length)]),
  'GET $list': (_) async => data({
    'student': {'id': 'c-1', 'student_number': 'S-1', 'name': 'Demo Child'},
    'reports': reports,
  }),
});

Future<void> openReports(
  WidgetTester tester,
  FakeApi fake, {
  AppLocale locale = AppLocale.en,
}) async {
  await openApp(tester, fake, store: MemoryStore(token: 'x'));
  final button = find.text(I18n(locale).t('parent.reports'));
  await show(tester, button);
  await tester.tap(button);
  await tester.pumpAndSettle();
}

Future<void> show(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
}

MarksMonth month(String name, List<Map<String, Object?>> subjects) => (
  id: name,
  name: name,
  startsOn: '2026-10-01',
  subjects: [for (final s in subjects) SubjectResult.fromJson(s)],
);

void main() {
  group('the lines', () {
    test('one per subject in a fixed order, scaled in marks', () {
      final (:lines, :top, :inMarks) = subjectLines([
        month('Oct', [mark('MATH', 'Maths', 70), mark('ART', 'Art', 50)]),
        month('Nov', [mark('MATH', 'Mathematics', 80)]),
      ]);
      expect([for (final l in lines) l.code], ['ART', 'MATH']);
      // The latest name.
      expect(lines[1].name, 'Mathematics');
      expect(lines[0].marks[1], isNull);
      expect(top, 100);
      expect(inMarks, isTrue);
    });

    test('in percent when marks are out of different numbers', () {
      final (:lines, :top, :inMarks) = subjectLines([
        month('Oct', [mark('MATH', 'Maths', 40, max: 50)]),
        month('Nov', [mark('MATH', 'Maths', 80)]),
      ]);
      expect(inMarks, isFalse);
      expect(markRuns(lines.single).single.map((p) => p.share), [0.8, 0.8]);
    });

    test('a month without a mark is a gap', () {
      final (:lines, top: _, inMarks: _) = subjectLines([
        month('Oct', [mark('MATH', 'Maths', 70)]),
        month('Nov', [mark('MATH', 'Maths', null, notAssessed: true)]),
        month('Dec', [mark('MATH', 'Maths', 90)]),
        month('Jan', [mark('MATH', 'Maths', 60)]),
      ]);
      final runs = markRuns(lines.single);
      expect(
        [for (final run in runs) run.map((p) => p.month).toList()],
        [
          [0],
          [2, 3],
        ],
      );
    });
  });

  testWidgets('shows the latest month, and another one when touched', (
    tester,
  ) async {
    await openReports(tester, family(threeMonths));
    await show(tester, find.text('Marks by month'));
    expect(find.text('Mathematics'), findsOneWidget);
    expect(find.text('English'), findsOneWidget);

    final chart = find.byKey(const ValueKey('marks-chart'));
    await show(tester, chart);
    expect(find.text('Mathematics: 85 of 100'), findsOneWidget);
    expect(find.text('English: Not assessed'), findsOneWidget);

    // The first month is at the left edge.
    final box = tester.getRect(chart);
    await tester.tapAt(Offset(box.left + 40, box.center.dy));
    await tester.pumpAndSettle();
    expect(find.text('October 2026'), findsWidgets);
    expect(find.text('Mathematics: 72.5 of 100'), findsOneWidget);
    expect(find.text('English: 64 of 100'), findsOneWidget);

    await tester.tapAt(box.center);
    await tester.pumpAndSettle();
    // November had no English.
    expect(find.text('English: —'), findsOneWidget);
  });

  testWidgets('shows one subject alone, and every mark as a list', (
    tester,
  ) async {
    await openReports(tester, family(threeMonths));
    await show(tester, find.text('English'));
    await tester.tap(find.text('English'));
    await tester.pumpAndSettle();
    expect(find.text('Mathematics: 85 of 100'), findsNothing);
    expect(find.text('English: Not assessed'), findsOneWidget);

    await show(tester, find.text('Show as a table'));
    await tester.tap(find.text('Show as a table'));
    await tester.pumpAndSettle();
    await show(tester, find.text('Mathematics: 72.5 of 100'));
    for (final line in [
      'Mathematics: 72.5 of 100',
      'English: 64 of 100',
      'Mathematics: 80 of 100',
      'English: —',
    ]) {
      expect(find.text(line), findsOneWidget, reason: line);
    }
  });

  testWidgets('waits for two reports of the same year', (tester) async {
    await openReports(
      tester,
      family([
        threeMonths.first,
        summary('r-0', 'June 2026', '2026-06-01', [
          mark('MATH', 'Mathematics', 70),
        ], year: '2025-2026'),
      ]),
    );
    await show(tester, find.text('Marks by month'));
    expect(
      find.text(
        'The chart appears once two reports of the same school year are '
        'published.',
      ),
      findsOneWidget,
    );
    expect(find.byKey(const ValueKey('marks-chart')), findsNothing);
    // Another year can be chosen.
    expect(find.text('School year'), findsOneWidget);
    expect(find.text('2025-2026'), findsOneWidget);
  });

  testWidgets('shows an earlier school year when chosen', (tester) async {
    await openReports(
      tester,
      family([
        ...threeMonths,
        summary('r-b', 'June 2026', '2026-06-01', [
          mark('SCI', 'Science', 70),
        ], year: '2025-2026'),
        summary('r-a', 'May 2026', '2026-05-01', [
          mark('SCI', 'Science', 60),
        ], year: '2025-2026'),
      ]),
    );
    await show(tester, find.text('2025-2026'));
    await tester.tap(find.text('2025-2026'));
    await tester.pumpAndSettle();
    await show(tester, find.byKey(const ValueKey('marks-chart')));
    expect(find.text('Science: 70 of 100'), findsOneWidget);
    expect(find.text('Mathematics'), findsNothing);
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

        final i18n = I18n(locale);
        await openReports(
          tester,
          family(threeMonths, locale: locale.name),
          locale: locale,
        );
        await show(tester, find.text(i18n.t('marksChart.table')));
        await tester.tap(find.text(i18n.t('marksChart.table')));
        await tester.pumpAndSettle();
        await tester.scrollUntilVisible(
          find.text(i18n.t('marksChart.title')),
          -200,
          scrollable: find.byType(Scrollable).last,
        );
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
        // Overflowing text fails the test by itself.
        for (var page = 0; page < 12; page++) {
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
