import 'dart:convert';

import 'package:carebridge/core/i18n/i18n.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'support.dart';

http.Response data(Object? body) => json(200, {'data': body});

Map<String, Object?> linkRequest(
  String id,
  String name, {
  String status = 'pending',
}) => {
  'id': id,
  'status': status,
  'student_number': 'S-0009',
  'student_name': name,
  'date_of_birth': null,
  'relationship': 'mother',
  'note': null,
  'submitted_at': '2026-12-10T08:00:00+00:00',
  'decided_at': null,
  'message': 'English message from the server.',
};

FakeApi family(
  Map<String, Answer> answers, {
  String? locale,
  List<Map<String, Object?>> children = const [],
  List<Map<String, Object?>> requests = const [],
}) => FakeApi({
  'GET /me': (_) async => meAs(account(locale: locale)),
  'GET /my/children': (_) async => data(children),
  'GET /my/link-requests': (_) async => data(requests),
  ...answers,
});

Future<void> tapText(WidgetTester tester, String text) async {
  final found = find.text(text).last;
  await tester.ensureVisible(found);
  await tester.pumpAndSettle();
  await tester.tap(found);
  await tester.pumpAndSettle();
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

void main() {
  testWidgets('opens from My children, below the children', (tester) async {
    final fake = family({}, children: [child()]);
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tapText(tester, 'Add a child');

    expect(find.text('Add a child'), findsOneWidget);
    expect(find.text('Student number'), findsOneWidget);
    expect(
      find.text('On school letters and reports, e.g. S-0001'),
      findsOneWidget,
    );
    expect(
      find.text('You have not asked for any children yet.'),
      findsOneWidget,
    );
  });

  testWidgets('sends a request, empties the form and lists it', (tester) async {
    final fake = family({
      'POST /my/link-requests': (_) async =>
          json(201, {'data': linkRequest('r-1', 'Demo Child Two')}),
    });
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tapText(tester, 'Ask the school to add your child');

    await fill(tester, 'Student number', ' S-0009 ');
    await fill(tester, "Child's full name", 'Demo Child Two');
    await fill(tester, "You are the child's…", 'mother');
    fake.answers['GET /my/link-requests'] = (_) async =>
        data([linkRequest('r-1', 'Demo Child Two')]);
    await tapText(tester, 'Send request');

    expect(sent(fake.to('POST /my/link-requests').single), {
      'student_number': 'S-0009',
      'student_name': 'Demo Child Two',
      'date_of_birth': null,
      'relationship': 'mother',
      'note': null,
    });
    expect(
      find.text('Request sent. The school will check it.'),
      findsOneWidget,
    );
    expect(find.text('Demo Child Two · S-0009'), findsOneWidget);
    expect(find.text('As mother · sent 10 December 2026'), findsOneWidget);
    expect(find.text('Waiting for the school'), findsOneWidget);
    for (final field in tester.widgetList<TextField>(find.byType(TextField))) {
      expect(field.controller!.text, isEmpty);
    }
  });

  testWidgets('sends the date of birth and a note when given', (tester) async {
    final fake = family({
      'POST /my/link-requests': (_) async =>
          json(201, {'data': linkRequest('r-1', 'Demo Child Two')}),
    });
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tapText(tester, 'Ask the school to add your child');

    await fill(tester, 'Student number', 'S-0009');
    await fill(tester, "Child's full name", 'Demo Child Two');
    await fill(tester, "You are the child's…", 'grandmother');
    await fill(
      tester,
      'Anything the school should know (optional)',
      'I collect her on Fridays.',
    );
    // The calendar opens on the years, for a birthday.
    await tapText(tester, '—');
    expect(find.byType(DatePickerDialog), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('2014'),
      -150,
      scrollable: find
          .descendant(
            of: find.byType(DatePickerDialog),
            matching: find.byType(Scrollable),
          )
          .first,
    );
    await tester.ensureVisible(find.text('2014'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('2014'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('9'));
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
    expect(find.textContaining(RegExp(r'^9 \w+ 2014$')), findsOneWidget);
    await tapText(tester, 'Send request');

    final body = sent(fake.to('POST /my/link-requests').single);
    expect(body['date_of_birth'], matches(RegExp(r'^2014-\d\d-09$')));
    expect(body['relationship'], 'grandmother');
    expect(body['note'], 'I collect her on Fridays.');
  });

  testWidgets('shows what is wrong next to the field', (tester) async {
    final fake = family({
      'POST /my/link-requests': (_) async => json(422, {
        'message': 'The student number field is required.',
        'errors': {
          'student_number': ['The student number field is required.'],
        },
      }),
    });
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tapText(tester, 'Ask the school to add your child');
    await fill(tester, "Child's full name", 'Demo Child Two');
    await tapText(tester, 'Send request');

    expect(find.text('The student number field is required.'), findsOneWidget);
    expect(find.textContaining('Request sent'), findsNothing);
    // What was typed stays.
    expect(find.text('Demo Child Two'), findsOneWidget);
  });

  testWidgets('shows every status with what it means', (tester) async {
    final fake = family(
      {},
      children: [child()],
      requests: [
        linkRequest('r-1', 'Demo Waiting', status: 'pending'),
        linkRequest('r-2', 'Demo Approved', status: 'approved'),
        linkRequest('r-3', 'Demo Rejected', status: 'rejected'),
        linkRequest('r-4', 'Demo Withdrawn', status: 'withdrawn'),
      ],
    );
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tapText(tester, 'Add a child');

    for (final text in [
      'Waiting for the school',
      'Approved',
      'Not confirmed',
      'Withdrawn',
      'Approved. The child is now in your list.',
      'The school could not confirm this request. Please contact the school office.',
      'You withdrew this request.',
    ]) {
      expect(find.text(text), findsOneWidget, reason: text);
    }
    // Only a waiting request can be withdrawn.
    expect(
      find.bySemanticsLabel(RegExp('^Withdraw request for')),
      findsOneWidget,
    );
    expect(
      find.bySemanticsLabel('Withdraw request for Demo Waiting'),
      findsOneWidget,
    );
  });

  testWidgets('withdraws a waiting request after asking', (tester) async {
    final fake = family(
      {
        'POST /my/link-requests/r-1/withdraw': (_) async =>
            data(linkRequest('r-1', 'Demo Child Two', status: 'withdrawn')),
      },
      children: [child()],
      requests: [linkRequest('r-1', 'Demo Child Two')],
    );
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tapText(tester, 'Add a child');

    final button = find.bySemanticsLabel('Withdraw request for Demo Child Two');
    await tester.ensureVisible(button);
    await tester.pumpAndSettle();
    await tester.tap(button);
    await tester.pumpAndSettle();
    expect(
      find.text('Withdraw your request for Demo Child Two?'),
      findsOneWidget,
    );
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(fake.to('POST /my/link-requests/r-1/withdraw'), isEmpty);

    fake.answers['GET /my/link-requests'] = (_) async =>
        data([linkRequest('r-1', 'Demo Child Two', status: 'withdrawn')]);
    await tester.tap(button);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Withdraw').last);
    await tester.pumpAndSettle();

    expect(fake.to('POST /my/link-requests/r-1/withdraw'), hasLength(1));
    expect(find.text('You withdrew this request.'), findsOneWidget);
    expect(
      find.bySemanticsLabel(RegExp('^Withdraw request for')),
      findsNothing,
    );
  });

  testWidgets('says why it could not withdraw, and shows the answer', (
    tester,
  ) async {
    final fake = family(
      {
        'POST /my/link-requests/r-1/withdraw': (_) async => json(409, {
          'message': 'Only a request that is still waiting can be withdrawn.',
          'code': 'conflict',
        }),
      },
      children: [child()],
      requests: [linkRequest('r-1', 'Demo Child Two')],
    );
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tapText(tester, 'Add a child');

    // The school approved it meanwhile.
    fake.answers['GET /my/link-requests'] = (_) async =>
        data([linkRequest('r-1', 'Demo Child Two', status: 'approved')]);
    final button = find.bySemanticsLabel('Withdraw request for Demo Child Two');
    await tester.ensureVisible(button);
    await tester.pumpAndSettle();
    await tester.tap(button);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Withdraw').last);
    await tester.pumpAndSettle();

    expect(
      find.text('Approved. The child is now in your list.'),
      findsOneWidget,
    );
  });

  testWidgets('a child approved meanwhile is on My children on return', (
    tester,
  ) async {
    final fake = family({}, children: [child()]);
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tapText(tester, 'Add a child');

    fake.answers['GET /my/children'] = (_) async =>
        data([child(), child(id: 'c-2', name: 'Demo Child Two')]);
    await tester.pageBack();
    await tester.pumpAndSettle();

    expect(find.text('Demo Child Two'), findsOneWidget);
  });

  testWidgets('is in Burmese for a Burmese account', (tester) async {
    final my = I18n(AppLocale.my);
    final fake = family(
      {},
      locale: 'my',
      requests: [linkRequest('r-1', 'Demo Child Two')],
    );
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tapText(tester, my.t('parent.emptyLink'));

    expect(find.text(my.t('addChild.studentNumber')), findsOneWidget);
    expect(find.text(my.t('addChild.status.pending')), findsOneWidget);
    expect(find.text('Demo Child Two · S-0009'), findsOneWidget);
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

        final fake = family(
          {},
          locale: locale.name,
          children: [child()],
          requests: [
            linkRequest('r-1', 'Demo Child Two'),
            linkRequest('r-2', 'Demo Child Three', status: 'rejected'),
          ],
        );
        await openApp(tester, fake, store: MemoryStore(token: 'x'));
        await tapText(tester, I18n(locale).t('parent.addChild'));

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
