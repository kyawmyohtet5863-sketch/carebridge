import 'package:carebridge/core/i18n/i18n.dart';
import 'package:carebridge/features/attendance/attendance.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'support.dart';

const attendancePath = '/my/children/c-1/attendance';
const timetablePath = '/my/children/c-1/timetable';
const student = {'id': 'c-1', 'student_number': 'S-1', 'name': 'Demo Child'};

http.Response data(Object? body) => json(200, {'data': body});

final notLinked = json(404, {
  'message': 'Student not found.',
  'code': 'not_found',
});

http.Response month(
  String month, {
  List<List<String>> days = const [],
  List<Map<String, String>> closures = const [],
}) => data({
  'student': student,
  'month': month,
  'totals': {
    for (final status in ['present', 'absent', 'late', 'leave'])
      status: days.where((day) => day[1] == status).length,
  },
  'days': [
    for (final [date, status] in days) {'date': date, 'status': status},
  ],
  'closures': closures,
});

final december = month(
  '2026-12',
  days: [
    ['2026-12-01', 'present'],
    ['2026-12-02', 'absent'],
    ['2026-12-03', 'late'],
    ['2026-12-04', 'leave'],
  ],
  closures: [
    {
      'name': 'Winter holiday',
      'starts_on': '2026-12-24',
      'ends_on': '2026-12-31',
    },
    {'name': 'Open day', 'starts_on': '2026-12-11', 'ends_on': '2026-12-11'},
  ],
);

Map<String, Object?> lesson({
  int id = 1,
  String subject = 'Mathematics',
  String? teacher = 'Demo Math Teacher',
  String? cover,
  bool cancelled = false,
}) => {
  'period': {
    'id': id,
    'name': 'Period $id',
    'starts_at': '0$id:00',
    'ends_at': '0$id:45',
  },
  'subject': {'id': id, 'code': 'S$id', 'name': subject},
  'teacher': teacher,
  'cover_teacher': cover,
  'cancelled': cancelled,
};

http.Response week(List<Object?> days, {bool inClass = true}) => data({
  'student': student,
  'section': inClass ? {'id': 1, 'name': 'A'} : null,
  'today': '2026-12-17',
  'days': days,
});

Map<String, Object?> day(
  String date, {
  List<Object?> lessons = const [],
  Map<String, Object?>? off,
}) => {'date': date, 'day_off': off, 'lessons': lessons};

final thisWeek = week([
  day('2026-12-14', off: {'type': 'closure', 'name': 'Founders day'}),
  day('2026-12-15', off: {'type': 'closure', 'name': null}),
  day('2026-12-16'),
  day(
    '2026-12-17',
    lessons: [
      lesson(),
      lesson(id: 2, subject: 'English', cover: 'Demo Cover Teacher'),
      lesson(id: 3, subject: 'Science', cancelled: true),
      lesson(id: 4, subject: 'Art', teacher: null),
    ],
  ),
]);

FakeApi family(
  Map<String, Answer> answers, {
  String? locale,
  Map<String, Object?>? of,
}) => FakeApi({
  'GET /me': (_) async => meAs(account(locale: locale)),
  'GET /my/children': (_) async => data([of ?? child()]),
  ...answers,
});

Future<void> open(WidgetTester tester, FakeApi fake, String link) async {
  await openApp(tester, fake, store: MemoryStore(token: 'x'));
  await tester.ensureVisible(find.text(link));
  await tester.pumpAndSettle();
  await tester.tap(find.text(link));
  await tester.pumpAndSettle();
}

void main() {
  group('attendance', () {
    testWidgets('opens on the current month at school', (tester) async {
      await open(
        tester,
        family({'GET $attendancePath': (_) async => december}),
        'Attendance',
      );
      for (final text in [
        'Demo Child',
        'December 2026',
        'Wednesday, 2 December',
        'No school: Winter holiday, 24 December 2026 to 31 December 2026',
        'No school: Open day, 11 December 2026',
      ]) {
        expect(find.text(text), findsOneWidget, reason: text);
      }
      // Once in the totals and once for the day.
      expect(find.text('Absent'), findsNWidgets(2));
    });

    testWidgets('goes back month by month, and not into the future', (
      tester,
    ) async {
      final fake = family({
        'GET $attendancePath': (_) async => month('2026-01'),
        'GET $attendancePath?month=2025-12': (_) async => month('2025-12'),
      });
      await open(tester, fake, 'Attendance');
      IconButton next() => tester.widget<IconButton>(
        find.widgetWithIcon(IconButton, Icons.chevron_right),
      );
      expect(next().onPressed, isNull);

      await tester.tap(find.byTooltip('Previous month'));
      await tester.pumpAndSettle();
      expect(find.text('December 2025'), findsOneWidget);
      expect(
        find.text('No attendance has been recorded for this month.'),
        findsOneWidget,
      );

      await tester.tap(find.byTooltip('Next month'));
      await tester.pumpAndSettle();
      expect(find.text('January 2026'), findsOneWidget);
      expect(next().onPressed, isNull);
      expect(fake.to('GET $attendancePath'), hasLength(2));
    });

    testWidgets('another month can be chosen after one did not load', (
      tester,
    ) async {
      await open(
        tester,
        family({
          'GET $attendancePath': (_) async => december,
          'GET $attendancePath?month=2026-11': (_) async =>
              throw http.ClientException('offline'),
        }),
        'Attendance',
      );
      await tester.tap(find.byTooltip('Previous month'));
      await tester.pumpAndSettle();
      expect(find.text('November 2026'), findsOneWidget);
      expect(find.text('Try again'), findsOneWidget);
      // Never one month's days under another month's name.
      expect(find.text('Wednesday, 2 December'), findsNothing);

      await tester.tap(find.byTooltip('Next month'));
      await tester.pumpAndSettle();
      expect(find.text('Wednesday, 2 December'), findsOneWidget);
    });

    testWidgets('says when the child is not linked', (tester) async {
      await open(
        tester,
        family({'GET $attendancePath': (_) async => notLinked}),
        'Attendance',
      );
      expect(
        find.text('This child is not linked to your account.'),
        findsOneWidget,
      );
    });

    test('knows the month beside one, over the new year', () {
      expect(monthBeside('2026-01', -1), '2025-12');
      expect(monthBeside('2026-12', 1), '2027-01');
      expect(monthBeside('2026-03', -1), '2026-02');
    });
  });

  group('the timetable', () {
    testWidgets('shows the week: lessons, cover, cancelled and days off', (
      tester,
    ) async {
      await open(
        tester,
        family({'GET $timetablePath': (_) async => thisWeek}),
        'Timetable',
      );
      for (final text in [
        'Demo Child · Grade 7 A (2026-2027)',
        'Monday, 14 December',
        'No school (Founders day).',
        'No school.',
        'No lessons planned.',
        'Today',
        'Period 1, 01:00–01:45',
        'Demo Math Teacher',
        'Cover teacher: Demo Cover Teacher',
        'Lesson cancelled',
        'Teacher to be announced',
      ]) {
        expect(find.text(text), findsOneWidget, reason: text);
      }
    });

    testWidgets('shows next week', (tester) async {
      await open(
        tester,
        family({
          'GET $timetablePath': (_) async => thisWeek,
          'GET $timetablePath?week=next': (_) async =>
              week([day('2026-12-21')]),
        }),
        'Timetable',
      );
      await tester.tap(find.text('Next week'));
      await tester.pumpAndSettle();
      expect(
        find.text('The school has not planned lessons for this week.'),
        findsOneWidget,
      );
      expect(find.text('Mathematics'), findsNothing);

      await tester.tap(find.text('This week'));
      await tester.pumpAndSettle();
      expect(find.text('Mathematics'), findsOneWidget);
    });

    testWidgets('says when the child has just left the class', (tester) async {
      await open(
        tester,
        family({'GET $timetablePath': (_) async => week([], inClass: false)}),
        'Timetable',
      );
      expect(find.textContaining('not in a class now'), findsOneWidget);
    });

    testWidgets('is offered only for a child in a class', (tester) async {
      for (final of in [child(enrolled: false), child(isActive: false)]) {
        await openApp(
          tester,
          family(const {}, of: of),
          store: MemoryStore(token: 'x'),
        );
        expect(find.text('Attendance'), findsOneWidget);
        expect(find.text('Timetable'), findsNothing);
        await tester.pumpWidget(const SizedBox());
      }
    });
  });

  test('writes months and weekdays in both languages', () {
    const en = I18n(AppLocale.en);
    const my = I18n(AppLocale.my);
    expect(en.month('2026-12'), 'December 2026');
    expect(my.month('2026-12'), '2026 ဒီဇင်ဘာ');
    expect(en.weekdayAndDate('2026-12-20'), 'Sunday, 20 December');
    expect(my.weekdayAndDate('2026-12-20'), 'တနင်္ဂနွေနေ့၊ ဒီဇင်ဘာ 20');
  });

  for (final locale in AppLocale.values) {
    for (final brightness in Brightness.values) {
      for (final link in ['parent.attendance', 'childTimetable.title']) {
        testWidgets('is readable on a small phone with large letters: '
            '$link, ${locale.name}, ${brightness.name}', (tester) async {
          tester.view.physicalSize = const Size(320, 568);
          tester.view.devicePixelRatio = 1;
          tester.platformDispatcher.textScaleFactorTestValue = 2;
          tester.platformDispatcher.platformBrightnessTestValue = brightness;
          addTearDown(tester.view.reset);
          addTearDown(tester.platformDispatcher.clearAllTestValues);

          await open(
            tester,
            family({
              'GET $attendancePath': (_) async => december,
              'GET $timetablePath': (_) async => thisWeek,
            }, locale: locale.name),
            I18n(locale).t(link),
          );
          // Before scrolling: half scrolled away, a button counts as small.
          await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
          // Overflowing text fails the test by itself.
          for (var page = 0; page < 8; page++) {
            await expectLater(tester, meetsGuideline(textContrastGuideline));
            await expectLater(
              tester,
              meetsGuideline(labeledTapTargetGuideline),
            );
            await tester.drag(
              find.byType(SingleChildScrollView).last,
              const Offset(0, -400),
            );
            await tester.pumpAndSettle();
          }
        });
      }
    }
  }
}
