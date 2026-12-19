import 'dart:convert';

import 'package:carebridge/core/i18n/i18n.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'support.dart';

const portfolioPath = '/portfolio/students/c-1';
const supportPath = '/support/students/c-1';
const student = {'id': 'c-1', 'student_number': 'S-1', 'name': 'Demo Child'};

http.Response data(Object? body) => json(200, {'data': body});

Map<String, Object?> entry({
  String id = 'e-1',
  String kind = 'activity',
  String context = 'school',
  String date = '2026-12-10',
  String title = 'Football practice',
  bool mine = false,
  bool isNew = false,
  String? status,
  List<String> audience = const [],
  int revision = 1,
  int earlier = 0,
  String? interpretation,
  String? words,
}) => {
  'id': id,
  'kind': kind,
  'context': context,
  'occurred_on': date,
  'title': title,
  'observation': 'Practised passing with teammates twice.',
  'interpretation': interpretation,
  'student_words': words,
  'next_step': null,
  'author': mine
      ? {'name': 'Demo Guardian', 'role': 'guardian'}
      : {'name': 'Demo Teacher', 'role': 'teacher'},
  'is_mine': mine,
  'revision': revision,
  'revised_at': revision > 1 ? '2026-12-12T03:00:00+00:00' : null,
  'revision_reason': revision > 1 ? 'Fixed the date.' : null,
  'earlier_versions': earlier,
  'is_new': isNew,
  'shared_at': mine && status != 'shared' ? null : '2026-12-11T03:00:00+00:00',
  if (mine) ...{
    'status': status,
    'was_shared': status != 'draft',
    'audience': [
      for (final (i, name) in audience.indexed)
        {'id': 'u-$i', 'name': name, 'role': 'teacher'},
    ],
    'student_agreed_at': null,
    'withdrawn_at': null,
    'withdrawal_reason': null,
  },
};

http.Response portfolio(List<Object?> entries) => data({
  'student': student,
  'circle': const [],
  'sharing': {'guardians': true, 'teachers': true, 'preselect': 'none'},
  'school_year': {
    'name': '2026-2027',
    'starts_on': '2026-06-01',
    'ends_on': '2027-03-31',
  },
  'entries': entries,
  'seen_as_of': '2026-12-18T04:00:00+00:00',
});

final timeline = portfolio([
  entry(
    isNew: true,
    revision: 2,
    earlier: 1,
    interpretation: 'Enjoys working with others.',
    words: 'I like passing best.',
  ),
  entry(
    id: 'e-2',
    kind: 'interest',
    title: 'Drawing birds',
    date: '2026-12-02',
  ),
  entry(
    id: 'e-3',
    title: 'Garden at home',
    context: 'home',
    date: '2026-12-01',
    mine: true,
    status: 'draft',
  ),
  entry(
    id: 'e-4',
    kind: 'achievement',
    title: 'Reading certificate',
    date: '2026-11-20',
    mine: true,
    status: 'shared',
    audience: ['Demo Teacher', 'Demo Art Teacher'],
  ),
]);

Map<String, Object?> event(
  String type, {
  String name = 'Demo Teacher',
  String role = 'teacher',
  String? body,
  Map<String, Object?>? details,
  int revision = 1,
}) => {
  'type': type,
  'by': {'id': 'u-9', 'name': name, 'role': role},
  'at': '2026-12-05T03:00:00+00:00',
  'body': body,
  'details': details,
  'revision': revision,
};

Map<String, Object?> goal({
  String id = 'g-1',
  String status = 'proposed',
  int revision = 1,
  bool agree = true,
  bool comment = true,
  bool pastFollowUp = false,
  List<Object?>? events,
}) => {
  'id': id,
  'title': 'Join the art club',
  'student_preference': 'Wants to paint with friends.',
  'action': 'Try the art club on Fridays.',
  'responsible': {'id': 'u-9', 'name': 'Demo Teacher', 'role': 'teacher'},
  'follow_up_on': '2027-01-15',
  'follow_up_due': false,
  'past_follow_up': pastFollowUp,
  'status': status,
  'revision': revision,
  'proposed_by': {'id': 'u-9', 'name': 'Demo Teacher', 'role': 'teacher'},
  'created_at': '2026-12-05T03:00:00+00:00',
  'can': {
    'agree': agree,
    'comment': comment,
    'start': false,
    'review': false,
    'continue': false,
    'complete': false,
    'revise': false,
    'close': false,
  },
  'events': events ?? [event('proposed')],
};

http.Response goals(List<Object?> goals) => data({
  'student': student,
  'circle': const [],
  'can_propose': false,
  'goals': goals,
});

final finished = {
  ...goal(
    id: 'g-2',
    status: 'closed',
    revision: 2,
    agree: false,
    comment: false,
    events: _closedEvents,
  ),
  'title': 'Learn the recorder',
  'student_preference': null,
  'action': 'Practise at lunch.',
  'follow_up_on': '2026-11-01',
};

final _closedEvents = [
  event('proposed'),
  event('agreed', name: 'Demo Guardian', role: 'guardian', body: 'Yes.'),
  event('agreed', body: 'Agreed with her mother at the meeting.'),
  event('started'),
  event(
    'continued',
    details: {
      'follow_up_on': {'from': '2026-10-01', 'to': '2026-11-01'},
    },
  ),
  event(
    'revised',
    body: 'Smaller step.',
    revision: 2,
    details: {
      'before': {'action': 'Paint every day.'},
    },
  ),
  event('closed', body: 'Her interest changed.'),
];

FakeApi family(
  Map<String, Answer> answers, {
  String? locale,
  Map<String, Object?>? of,
}) => FakeApi({
  'GET /me': (_) async => meAs(account(locale: locale)),
  'GET /my/children': (_) async => data([of ?? child()]),
  'POST /seen': (_) async => http.Response('', 204),
  ...answers,
});

Future<void> open(WidgetTester tester, FakeApi fake, String link) async {
  await openApp(tester, fake, store: MemoryStore(token: 'x'));
  await tester.ensureVisible(find.text(link));
  await tester.pumpAndSettle();
  await tester.tap(find.text(link));
  await tester.pumpAndSettle();
}

Future<void> tapText(WidgetTester tester, String text) async {
  await tester.ensureVisible(find.text(text));
  await tester.pumpAndSettle();
  await tester.tap(find.text(text));
  await tester.pumpAndSettle();
}

Map<String, dynamic> sent(http.Request request) =>
    jsonDecode(request.body) as Map<String, dynamic>;

void main() {
  group('growth portfolio', () {
    testWidgets('shows the timeline by month, with plain counts', (
      tester,
    ) async {
      await open(
        tester,
        family({'GET $portfolioPath': (_) async => timeline}),
        'Growth portfolio',
      );
      for (final text in [
        'Demo Child',
        'This school year (2026-2027): 1 activity, 1 interest, '
            '1 achievement.',
        'December 2026',
        // The private draft is listed but not counted.
        '1 activity, 1 interest · Only shared entries are counted.',
        'November 2026',
        '10 December 2026 · Activity · At school',
        'What it might show (optional)',
        'Enjoys working with others.',
        'Demo Child’s own words (optional)',
        'I like passing best.',
        'Changed on 12 December 2026. Reason: Fixed the date.',
        'New',
        '1 December 2026 · Activity · At home',
        'Private draft',
        'Shared with Demo Teacher, Demo Art Teacher',
      ]) {
        expect(find.text(text), findsOneWidget, reason: text);
      }
      expect(find.text('Written by you'), findsNWidgets(2));
      expect(find.text('By Demo Teacher (Teacher)'), findsNWidgets(2));
      expect(
        find.text('Practised passing with teammates twice.'),
        findsNWidgets(4),
      );
    });

    testWidgets('tells the server what was seen', (tester) async {
      final fake = family({'GET $portfolioPath': (_) async => timeline});
      await open(tester, fake, 'Growth portfolio');
      expect(fake.to('POST /seen').map(sent), [
        {
          'topic': 'portfolio',
          'student': 'c-1',
          'as_of': '2026-12-18T04:00:00+00:00',
        },
      ]);
    });

    testWidgets('opens earlier versions when asked', (tester) async {
      final fake = family({
        'GET $portfolioPath': (_) async => timeline,
        'GET /portfolio/entries/e-1/revisions': (_) async => data([
          {
            ...entry(date: '2026-12-09', title: 'Football'),
            'revision': 1,
            'reason': null,
            'made_at': '2026-12-11T03:00:00+00:00',
            'replaced_at': '2026-12-12T03:00:00+00:00',
          },
        ]),
      });
      await open(tester, fake, 'Growth portfolio');
      expect(fake.to('GET /portfolio/entries/e-1/revisions'), isEmpty);

      await tapText(tester, 'See the earlier version');
      expect(
        find.text('Version 1 · replaced on 12 December 2026'),
        findsOneWidget,
      );
      expect(find.text('Football'), findsOneWidget);
      expect(
        find.text('9 December 2026 · Activity · At school'),
        findsOneWidget,
      );

      await tapText(tester, 'Hide earlier versions');
      expect(find.text('Football'), findsNothing);
    });

    testWidgets('says so when nothing is shared yet', (tester) async {
      await open(
        tester,
        family({'GET $portfolioPath': (_) async => portfolio(const [])}),
        'Growth portfolio',
      );
      expect(
        find.text(
          'No entries yet. Entries others share with you will appear here too.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('says so when the child is no longer theirs to see', (
      tester,
    ) async {
      await open(
        tester,
        family({
          'GET $portfolioPath': (_) async =>
              json(404, {'message': 'Student not found.', 'code': 'not_found'}),
        }),
        'Growth portfolio',
      );
      expect(
        find.text('This student’s portfolio is not available to you.'),
        findsOneWidget,
      );
    });
  });

  group('child card', () {
    testWidgets('offers neither page once a child has left', (tester) async {
      await openApp(
        tester,
        family(const {}, of: child(isActive: false)),
        store: MemoryStore(token: 'x'),
      );
      expect(find.text('Growth portfolio'), findsNothing);
      expect(find.text('Support goals'), findsNothing);
    });

    testWidgets('opens the goals waiting for an answer', (tester) async {
      await open(
        tester,
        family({
          'GET $supportPath': (_) async => goals([goal()]),
        }, of: child(goals: 1)),
        'Read and answer',
      );
      expect(find.text('Join the art club'), findsOneWidget);
    });
  });

  group('support goals', () {
    testWidgets('shows each goal and its history', (tester) async {
      await open(
        tester,
        family({
          'GET $supportPath': (_) async =>
              goals([goal(pastFollowUp: true), finished]),
        }),
        'Support goals',
      );
      for (final text in [
        'Waiting for agreement',
        'Proposed by Demo Teacher',
        'What Demo Child wants (optional)',
        'Wants to paint with friends.',
        'Try the art club on Fridays.',
        '15 January 2027',
        'Follow-up date passed',
        'History (1)',
        'Closed',
        'Proposed by Demo Teacher · Version 2',
        // A long history starts closed.
        'History (7)',
      ]) {
        expect(find.text(text), findsOneWidget, reason: text);
      }
      expect(find.text('Agree'), findsOneWidget);
      expect(find.text('Add a comment'), findsOneWidget);
      expect(find.text('Her interest changed.'), findsNothing);

      await tapText(tester, 'History (7)');
      for (final text in [
        'Recorded the family’s agreement',
        'Agreed with her mother at the meeting.',
        'Continued until 1 November 2026',
        'Revised the goal (version 2)',
        'Before: Paint every day.',
        'Closed the goal',
        'Her interest changed.',
        '5 December 2026 · Demo Guardian (Parent / Guardian)',
      ]) {
        expect(find.text(text), findsOneWidget, reason: text);
      }
    });

    testWidgets('agrees to the version on the screen', (tester) async {
      var agreed = false;
      final fake = family({
        'GET $supportPath': (_) async => goals([
          agreed
              ? goal(
                  status: 'agreed',
                  agree: false,
                  events: [
                    event('proposed'),
                    event('agreed', name: 'Demo Guardian', role: 'guardian'),
                  ],
                )
              : goal(revision: 3),
        ]),
        'POST /support/goals/g-1/agree': (_) async {
          agreed = true;
          return data(null);
        },
      });
      await open(tester, fake, 'Support goals');

      await tapText(tester, 'Agree');
      expect(find.text('A note for the teachers (optional)'), findsOneWidget);
      await tester.enterText(find.byType(TextField), '  Fridays suit us.  ');
      await tapText(tester, 'Agree');

      expect(fake.to('POST /support/goals/g-1/agree').map(sent), [
        {'note': 'Fridays suit us.', 'revision': 3},
      ]);
      expect(find.text('Agreed'), findsNWidgets(2));
      expect(find.byType(TextField), findsNothing);
      expect(find.text('Add a comment'), findsOneWidget);
      expect(find.widgetWithText(FilledButton, 'Agree'), findsNothing);
    });

    testWidgets('keeps the comment when the server refuses it', (tester) async {
      final fake = family({
        'GET $supportPath': (_) async => goals([goal()]),
        'POST /support/goals/g-1/comment': (_) async => json(422, {
          'message': 'Write a comment.',
          'errors': {
            'body': ['Write a comment.'],
          },
          'error_codes': {
            'body': ['required'],
          },
        }),
      });
      await open(tester, fake, 'Support goals');

      await tapText(tester, 'Add a comment');
      expect(
        find.text(
          'Share context, ask a question, or say respectfully if you '
          'disagree. Commenting does not mean you agree.',
        ),
        findsOneWidget,
      );
      final send = find.widgetWithText(FilledButton, 'Add a comment');
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();
      await tester.tap(send);
      await tester.pumpAndSettle();

      expect(fake.to('POST /support/goals/g-1/comment').map(sent), [
        {'body': null},
      ]);
      expect(find.text('Write a comment.'), findsOneWidget);
      expect(find.byType(TextField), findsOneWidget);

      await tapText(tester, 'Cancel');
      expect(find.byType(TextField), findsNothing);
      expect(find.text('Write a comment.'), findsNothing);
    });

    testWidgets('shows a new version that came in meanwhile', (tester) async {
      var revised = false;
      final fake = family({
        'GET $supportPath': (_) async =>
            goals([goal(revision: revised ? 2 : 1)]),
        'POST /support/goals/g-1/agree': (_) async {
          revised = true;
          return json(409, {
            'message':
                'This goal was revised since you opened it. Reload and read '
                'the new version before agreeing.',
            'code': 'conflict',
          });
        },
      });
      await open(tester, fake, 'Support goals');

      await tapText(tester, 'Agree');
      await tapText(tester, 'Agree');

      expect(
        find.text(
          'This goal was revised since you opened it. Reload and read the '
          'new version before agreeing.',
        ),
        findsOneWidget,
      );
      expect(find.text('Proposed by Demo Teacher · Version 2'), findsOneWidget);
    });

    testWidgets('says so when there are no goals', (tester) async {
      await open(
        tester,
        family({'GET $supportPath': (_) async => goals(const [])}),
        'Support goals',
      );
      expect(find.text('No support goals yet.'), findsOneWidget);
    });
  });

  for (final locale in AppLocale.values) {
    for (final brightness in Brightness.values) {
      for (final link in ['portfolio.title', 'support.title']) {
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
              'GET $portfolioPath': (_) async => timeline,
              'GET $supportPath': (_) async => goals([goal(), finished]),
            }, locale: locale.name),
            I18n(locale).t(link),
          );
          // Before scrolling: half scrolled away, a button counts as small.
          await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
          // Overflowing text fails the test by itself.
          for (var page = 0; page < 14; page++) {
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
