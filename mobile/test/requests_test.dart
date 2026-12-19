import 'dart:convert';

import 'package:carebridge/core/i18n/i18n.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'support.dart';

const asOf = '2026-12-18T04:00:00+00:00';

http.Response data(Object? body) => json(200, {'data': body});

Map<String, Object?> request({
  String id = 'q-1',
  String type = 'correction',
  String topic = 'attendance',
  String status = 'submitted',
  String? relatedOn,
  String details = 'Monday says absent, but she was at school.',
  String? owner,
  String? outcome,
  String? response,
  bool isNew = false,
}) => {
  'id': id,
  'student': {'id': 'c-1', 'name': 'Demo Child'},
  'type': type,
  'topic': topic,
  'related_on': relatedOn,
  'details': details,
  'status': status,
  'submitted_at': '2026-12-14T03:00:00+00:00',
  'owner': owner,
  'outcome': outcome,
  'response': response,
  'resolved_at': outcome == null ? null : '2026-12-16T03:00:00+00:00',
  'is_new': isNew,
};

http.Response requests(
  List<Object?> items, {
  int page = 1,
  int pages = 1,
  int? total,
}) => json(200, {
  'data': items,
  'meta': {
    'current_page': page,
    'last_page': pages,
    'total': total ?? items.length,
  },
  'seen_as_of': asOf,
});

FakeApi family(
  Map<String, Answer> answers, {
  String? locale,
  List<Map<String, Object?>>? children,
}) => FakeApi({
  'GET /me': (_) async => meAs(account(locale: locale)),
  'GET /my/children': (_) async => data(children ?? [child(reports: 1)]),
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

Future<void> openRequests(
  WidgetTester tester,
  FakeApi fake, {
  AppLocale locale = AppLocale.en,
}) async {
  await openApp(tester, fake, store: MemoryStore(token: 'x'));
  await tapText(tester, I18n(locale).t('myRequests.title'));
}

/// The text box under a label.
Finder field(String label) => find.descendant(
  of: find.bySemanticsLabel(label),
  matching: find.byType(TextField),
);

Map<String, dynamic> sent(http.Request request) =>
    jsonDecode(request.body) as Map<String, dynamic>;

const correctionLabel = 'What is wrong, and what should it say?';

void main() {
  group('the list', () {
    testWidgets('shows each request as the website does, and marks it seen', (
      tester,
    ) async {
      final fake = family({
        'GET /my/requests?page=1': (_) async => requests([
          request(
            id: 'q-3',
            type: 'conversation',
            topic: 'report',
            status: 'resolved',
            owner: 'Demo Office',
            outcome: 'arranged',
            response: 'We can meet on Friday at 3.',
            isNew: true,
          ),
          request(
            id: 'q-2',
            topic: 'profile',
            status: 'in_progress',
            owner: 'Demo Office',
            relatedOn: '2026-12-07',
          ),
          request(),
          request(id: 'q-0', status: 'withdrawn'),
        ]),
      });
      await openRequests(tester, fake);

      expect(find.text('Requests to the school'), findsOneWidget);
      expect(find.textContaining('If a child is in danger'), findsOneWidget);
      expect(find.text('Conversation · Report or marks'), findsOneWidget);
      expect(find.text('New answer'), findsOneWidget);
      expect(find.text('Conversation arranged'), findsOneWidget);
      expect(find.text('We can meet on Friday at 3.'), findsOneWidget);
      expect(
        find.text('Answered by Demo Office on 16 December 2026'),
        findsOneWidget,
      );
      expect(
        find.text(
          'Demo Child · Sent on 14 December 2026 · About 7 December 2026',
        ),
        findsOneWidget,
      );
      expect(find.text('Handled by Demo Office'), findsOneWidget);
      expect(
        find.text('Nobody at the school has taken this request yet.'),
        findsOneWidget,
      );
      expect(find.text('Withdrawn'), findsOneWidget);
      // Only the two open ones can be withdrawn.
      await tester.scrollUntilVisible(
        find.text('Withdrawn'),
        200,
        scrollable: find.byType(Scrollable).last,
      );
      expect(find.text('Withdraw request'), findsNWidgets(2));
      // No page buttons for a single page.
      expect(find.text('Next'), findsNothing);

      final seen = fake.to('POST /seen').single;
      expect(sent(seen), {'topic': 'requests', 'as_of': asOf});
    });

    testWidgets('says when there is nothing yet', (tester) async {
      await openRequests(
        tester,
        family({'GET /my/requests?page=1': (_) async => requests(const [])}),
      );
      expect(find.text('You have not sent any requests.'), findsOneWidget);
    });

    testWidgets('goes to the next page, and marks only the first seen', (
      tester,
    ) async {
      final fake = family({
        'GET /my/requests?page=1': (_) async =>
            requests([request()], pages: 2, total: 26),
        'GET /my/requests?page=2': (_) async => requests(
          [request(id: 'q-9', details: 'An old one.')],
          page: 2,
          pages: 2,
          total: 26,
        ),
      });
      await openRequests(tester, fake);
      expect(find.text('Page 1 of 2 · 26 total'), findsOneWidget);
      await tapText(tester, 'Next');
      expect(find.text('An old one.'), findsOneWidget);
      expect(find.text('Page 2 of 2 · 26 total'), findsOneWidget);
      expect(fake.to('POST /seen'), hasLength(1));
      await tapText(tester, 'Previous');
      expect(find.text('Page 1 of 2 · 26 total'), findsOneWidget);
    });

    testWidgets('withdraws a request after asking', (tester) async {
      var withdrawn = false;
      final fake = family({
        'GET /my/requests?page=1': (_) async =>
            requests([request(status: withdrawn ? 'withdrawn' : 'submitted')]),
        'POST /my/requests/q-1/withdraw': (_) async {
          withdrawn = true;
          return data(request(status: 'withdrawn'));
        },
      });
      await openRequests(tester, fake);

      await tapText(tester, 'Withdraw request');
      expect(
        find.text('Withdraw this request? The school will not answer it.'),
        findsOneWidget,
      );
      await tapText(tester, 'Cancel');
      expect(fake.to('POST /my/requests/q-1/withdraw'), isEmpty);

      await tapText(tester, 'Withdraw request');
      await tapText(tester, 'Withdraw request');
      expect(fake.to('POST /my/requests/q-1/withdraw'), hasLength(1));
      expect(find.text('Withdrawn'), findsOneWidget);
      expect(find.text('Withdraw request'), findsNothing);
    });
  });

  group('a new request', () {
    testWidgets('is sent, and shows on the list', (tester) async {
      var sentOne = false;
      final fake = family({
        'GET /my/requests?page=1': (_) async =>
            requests(sentOne ? [request(topic: 'other')] : const []),
        'POST /my/children/c-1/requests': (_) async {
          sentOne = true;
          return json(201, {'data': request(topic: 'other')});
        },
      });
      await openRequests(tester, fake);
      await tapText(tester, 'New request');

      // One child: nothing to choose.
      expect(find.text('Child'), findsNothing);
      await tapText(tester, 'Something else');
      await tester.enterText(
        field(correctionLabel),
        '  Her name is spelt wrong. ',
      );
      await tapText(tester, 'Send request');

      final body = sent(fake.to('POST /my/children/c-1/requests').single);
      expect(body, {
        'type': 'correction',
        'topic': 'other',
        'details': 'Her name is spelt wrong.',
        'related_on': null,
      });
      expect(
        find.text('Your request was saved. The school can now see it.'),
        findsOneWidget,
      );
      expect(find.text('Correction · Something else'), findsOneWidget);
    });

    testWidgets('asks what it is about before sending', (tester) async {
      final fake = family({
        'GET /my/requests?page=1': (_) async => requests(const []),
      });
      await openRequests(tester, fake);
      await tapText(tester, 'New request');
      await tapText(tester, 'Conversation');
      expect(
        find.bySemanticsLabel(
          'What would you like to talk about, and when can you meet?',
        ),
        findsWidgets,
      );
      await tapText(tester, 'Send request');
      expect(find.text('This field is required.'), findsOneWidget);
      expect(fake.to('POST /my/children/c-1/requests'), isEmpty);
    });

    testWidgets('shows what the school refused, next to the field', (
      tester,
    ) async {
      final fake = family({
        'GET /my/requests?page=1': (_) async => requests(const []),
        'POST /my/children/c-1/requests': (_) async => json(422, {
          'message': 'The details field is required.',
          'errors': {
            'details': ['The details field is required.'],
          },
        }),
      });
      await openRequests(tester, fake);
      await tapText(tester, 'New request');
      await tapText(tester, 'Attendance');
      await tapText(tester, 'Send request');
      expect(find.textContaining('required'), findsOneWidget);
      // Still on the form.
      expect(find.text('Send request'), findsOneWidget);
    });

    testWidgets('lets the guardian choose the child when there are two', (
      tester,
    ) async {
      final fake = family(
        {
          'GET /my/requests?page=1': (_) async => requests(const []),
          'POST /my/children/c-2/requests': (_) async =>
              json(201, {'data': request()}),
        },
        children: [
          child(),
          child(id: 'c-2', name: 'Demo Second Child'),
          // No longer at the school: not offered.
          child(id: 'c-3', name: 'Demo Former Child', isActive: false),
        ],
      );
      await openRequests(tester, fake);
      await tapText(tester, 'New request');
      expect(find.text('Demo Former Child'), findsNothing);
      await tapText(tester, 'Attendance');
      await tester.enterText(field(correctionLabel), 'Wrong day.');
      await tapText(tester, 'Send request');
      expect(find.text('This field is required.'), findsOneWidget);

      await tapText(tester, 'Demo Second Child');
      await tapText(tester, 'Send request');
      expect(fake.to('POST /my/children/c-2/requests'), hasLength(1));
    });
  });

  testWidgets('a report opens the form about that report', (tester) async {
    const reportPath = '/my/children/c-1/reports';
    final fake = family({
      'GET $reportPath': (_) async => data({
        'student': {'id': 'c-1', 'student_number': 'S-1', 'name': 'Demo Child'},
        'reports': [
          {
            'id': 'r-1',
            'exam_period': period,
            'revision': 1,
            'published_at': '2026-12-01T12:00:00+00:00',
            'received_at': '2026-12-02T12:00:00+00:00',
            'archived': false,
            'academic_year': '2026-2027',
            'subjects': <Object?>[],
          },
        ],
      }),
      'GET $reportPath/r-1': (_) async => data(report),
      'POST /my/children/c-1/requests': (_) async =>
          json(201, {'data': request(topic: 'report')}),
    });
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tapText(tester, 'Reports');
    await tapText(tester, 'November 2026');
    await tapText(tester, 'Ask about this report');
    await tester.enterText(
      field(correctionLabel),
      'November 2026: the English mark is wrong.',
    );
    await tapText(tester, 'Send request');

    final body = sent(fake.to('POST /my/children/c-1/requests').single);
    expect(body['topic'], 'report');
    expect(body['details'], 'November 2026: the English mark is wrong.');
    // Back on the report, which says it was sent.
    expect(find.text('Ask about this report'), findsOneWidget);
    expect(
      find.text('Your request was saved. The school can now see it.'),
      findsOneWidget,
    );
  });

  testWidgets('the report puts its period at the start of the details', (
    tester,
  ) async {
    const reportPath = '/my/children/c-1/reports';
    final fake = family({
      'GET $reportPath': (_) async => data({
        'student': {'id': 'c-1', 'student_number': 'S-1', 'name': 'Demo Child'},
        'reports': [
          {
            'id': 'r-1',
            'exam_period': period,
            'revision': 1,
            'published_at': '2026-12-01T12:00:00+00:00',
            'received_at': '2026-12-02T12:00:00+00:00',
            'archived': false,
            'academic_year': '2026-2027',
            'subjects': <Object?>[],
          },
        ],
      }),
      'GET $reportPath/r-1': (_) async => data(report),
    });
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tapText(tester, 'Reports');
    await tapText(tester, 'November 2026');
    await tapText(tester, 'Ask about this report');
    final box = tester.widget<TextField>(field(correctionLabel));
    expect(box.controller!.text, 'November 2026: ');
  });

  testWidgets('attendance opens the form about attendance', (tester) async {
    final fake = family({
      'GET /my/children/c-1/attendance': (_) async => data({
        'student': {'id': 'c-1', 'student_number': 'S-1', 'name': 'Demo Child'},
        'month': '2026-12',
        'totals': {'present': 1, 'absent': 0, 'late': 0, 'leave': 0},
        'days': [
          {'date': '2026-12-01', 'status': 'present'},
        ],
        'closures': <Object?>[],
      }),
      'POST /my/children/c-1/requests': (_) async =>
          json(201, {'data': request()}),
    });
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tapText(tester, 'Attendance');
    await tapText(tester, 'Report an error in this attendance');
    await tester.enterText(field(correctionLabel), 'Monday was present.');
    await tapText(tester, 'Send request');
    final body = sent(fake.to('POST /my/children/c-1/requests').single);
    expect(body['topic'], 'attendance');
  });

  for (final screen in ['myRequests.title', 'myRequests.new']) {
    for (final locale in AppLocale.values) {
      for (final brightness in Brightness.values) {
        testWidgets('is readable on a small phone with large letters: '
            '$screen, ${locale.name}, ${brightness.name}', (tester) async {
          tester.view.physicalSize = const Size(320, 568);
          tester.view.devicePixelRatio = 1;
          tester.platformDispatcher.textScaleFactorTestValue = 2;
          tester.platformDispatcher.platformBrightnessTestValue = brightness;
          addTearDown(tester.view.reset);
          addTearDown(tester.platformDispatcher.clearAllTestValues);

          final i18n = I18n(locale);
          await openRequests(
            tester,
            family({
              'GET /my/requests?page=1': (_) async => requests(
                [
                  request(
                    status: 'resolved',
                    owner: 'Demo Office',
                    outcome: 'corrected',
                    response: 'We changed it.',
                    isNew: true,
                  ),
                  request(id: 'q-2'),
                ],
                pages: 2,
                total: 26,
              ),
            }, locale: locale.name),
            locale: locale,
          );
          if (screen == 'myRequests.new') {
            await tapText(tester, i18n.t('myRequests.new'));
          }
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

const period = {
  'name': 'November 2026',
  'starts_on': '2026-11-01',
  'ends_on': '2026-11-30',
};

const report = {
  'id': 'r-1',
  'revision': 1,
  'latest_revision': 1,
  'published_at': '2026-12-01T12:00:00+00:00',
  'published_by': 'Demo Office',
  'student': {'id': 'c-1', 'student_number': 'S-1', 'name': 'Demo Child'},
  'section': {'class': 'Grade 7', 'name': 'A', 'academic_year': '2026-2027'},
  'exam_period': period,
  'subjects': <Object?>[],
  'grade_bands': <Object?>[],
  'general_comment': null,
  'attendance': {'present': 18, 'absent': 1, 'late': 2, 'leave': 0},
  'correction': null,
  'received_at': '2026-12-02T12:00:00+00:00',
  'archived': false,
  'revisions': <Object?>[],
};
