import 'dart:convert';

import 'package:carebridge/app/app.dart';
import 'package:carebridge/core/api/api_client.dart';
import 'package:carebridge/core/auth/session.dart';
import 'package:carebridge/core/storage/device_store.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const api = 'http://api.test/api/v1';

Map<String, Object?> account({
  String id = 'u-1',
  String name = 'Demo Guardian',
  String role = 'guardian',
  bool mustChangePassword = false,
  String? locale,
  String schoolLocale = 'en',
}) => {
  'id': id,
  'name': name,
  'email': 'guardian@example.test',
  'role': role,
  'must_change_password': mustChangePassword,
  'locale': locale,
  'school_locale': schoolLocale,
  'theme': null,
};

Map<String, Object?> child({
  String id = 'c-1',
  String name = 'Demo Child',
  bool isActive = true,
  bool enrolled = true,
  int reports = 0,
  int newReports = 0,
  int goals = 0,
  int entries = 0,
  int answers = 0,
  List<Map<String, Object?>> nextSteps = const [],
}) => {
  'id': id,
  'student_number': 'S-1',
  'name': name,
  'relationship': 'Mother',
  'is_active': isActive,
  'section': enrolled
      ? {
          'id': 1,
          'name': 'A',
          'class': {'id': 1, 'name': 'Grade 7'},
          'academic_year': {'id': 1, 'name': '2026-2027'},
        }
      : null,
  'published_reports_count': reports,
  'new_reports_count': newReports,
  'next_steps': nextSteps,
  'goals_to_answer': goals,
  'new_entries': entries,
  'new_answers': answers,
};

http.Response json(int status, Object? body) => http.Response.bytes(
  utf8.encode(jsonEncode(body)),
  status,
  headers: {'content-type': 'application/json'},
);

http.Response meAs(Map<String, Object?> account, {int idleMinutes = 43200}) =>
    json(200, {
      'data': account,
      'session': {'idle_minutes': idleMinutes},
    });

http.Response signedInAs(
  Map<String, Object?> account, {
  String token = 't-1',
}) => json(200, {
  'data': {'token': token, 'user': account},
  'session': {'idle_minutes': 43200},
});

final signedOut = json(401, {
  'message': 'Unauthenticated.',
  'code': 'unauthenticated',
});

typedef Answer = Future<http.Response> Function(http.Request request);

/// The API with prepared answers by "METHOD /path", and what was asked.
class FakeApi {
  FakeApi(Map<String, Answer> answers)
    : answers = {
        'GET /school': (_) async => json(200, {
          'data': {'default_locale': 'en'},
        }),
        'POST /auth/logout': (_) async => http.Response('', 204),
        'PATCH /me': (_) async => json(200, {'data': account()}),
        ...answers,
      };

  final Map<String, Answer> answers;
  final List<http.Request> asked = [];

  Iterable<http.Request> to(String key) =>
      asked.where((request) => _key(request) == key);

  static String _key(http.Request request) =>
      '${request.method} ${request.url.toString().replaceFirst(api, '')}';

  late final client = ApiClient(
    api,
    client: MockClient((request) {
      asked.add(request);
      final answer = answers[_key(request)];
      if (answer == null) throw StateError('Unexpected: ${_key(request)}');
      return answer(request);
    }),
  );
}

class MemoryStore implements DeviceStore {
  MemoryStore({this.token, this.locale, this.branding});

  String? token;
  String? locale;
  String? branding;

  @override
  Future<String?> readToken() async => token;
  @override
  Future<void> writeToken(String value) async => token = value;
  @override
  Future<void> clearToken() async => token = null;
  @override
  Future<String?> readLocale() async => locale;
  @override
  Future<void> writeLocale(String code) async => locale = code;
  @override
  Future<String?> readBranding() async => branding;
  @override
  Future<void> writeBranding(String json) async => branding = json;
}

Future<Session> openApp(
  WidgetTester tester,
  FakeApi fake, {
  MemoryStore? store,
  DateTime Function()? now,
}) async {
  final session = Session(fake.client, store ?? MemoryStore(), now: now);
  await tester.pumpWidget(CareBridgeApp(session: session));
  await tester.pumpAndSettle();
  return session;
}
