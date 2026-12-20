import 'dart:async';

import 'package:carebridge/app/config.dart';
import 'package:carebridge/core/api/api_client.dart';
import 'package:carebridge/core/auth/session.dart';
import 'package:carebridge/core/i18n/i18n.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'support.dart';

void main() {
  group('the API address', () {
    test('must be https in the app people install', () {
      expect(() => apiUrl(chosen: '', release: true), throwsStateError);
      expect(
        () => apiUrl(chosen: 'http://school.example/api/v1', release: true),
        throwsStateError,
      );
      expect(
        apiUrl(chosen: 'https://school.example/api/v1', release: true),
        'https://school.example/api/v1',
      );
    });

    test('is this computer while developing', () {
      expect(apiUrl(chosen: '', release: false), 'http://10.0.2.2:8000/api/v1');
      // The iPhone simulator reaches this computer at its own address.
      expect(
        apiUrl(chosen: '', release: false, platform: TargetPlatform.iOS),
        'http://127.0.0.1:8000/api/v1',
      );
    });
  });

  group('answers that are not from the API', () {
    Future<Object?> ask(http.Response response) => ApiClient(
      api,
      client: MockClient((_) async => response),
    ).send('GET', '/me');

    test('count as no connection', () async {
      // Such as the sign-in page of a public Wi-Fi.
      for (final body in ['<html>Welcome</html>', '"hello"', '']) {
        await expectLater(
          ask(http.Response(body, 200)),
          throwsA(isA<NetworkException>()),
        );
      }
    });

    test('nor does a silent server keep the app waiting', () async {
      final client = ApiClient(
        api,
        client: MockClient((_) => Completer<http.Response>().future),
        timeout: const Duration(milliseconds: 10),
      );
      await expectLater(
        client.send('GET', '/me'),
        throwsA(isA<NetworkException>()),
      );
    });
  });

  group('the language', () {
    Future<AppLocale> localeFor({
      String? phone,
      String? accountLocale,
      String schoolLocale = 'en',
      bool signedIn = true,
    }) async {
      final fake = FakeApi({
        'GET /me': (_) async =>
            meAs(account(locale: accountLocale, schoolLocale: schoolLocale)),
        'GET /school': (_) async => json(200, {
          'data': {'default_locale': schoolLocale},
        }),
      });
      final store = MemoryStore(token: signedIn ? 'x' : null, locale: phone);
      final session = Session(fake.client, store);
      await session.start();
      return session.locale;
    }

    test('follows the account, then the phone, then the school', () async {
      expect(await localeFor(phone: 'my', accountLocale: 'en'), AppLocale.en);
      expect(await localeFor(phone: 'my'), AppLocale.my);
      expect(await localeFor(schoolLocale: 'my'), AppLocale.my);
      expect(
        await localeFor(schoolLocale: 'my', signedIn: false),
        AppLocale.my,
      );
      expect(await localeFor(signedIn: false), AppLocale.en);
    });

    test('is saved to the account when it is changed', () async {
      final fake = FakeApi({'GET /me': (_) async => meAs(account())});
      final session = Session(fake.client, MemoryStore(token: 'x'));
      await session.start();
      await session.setLocale(AppLocale.my);
      expect(fake.to('PATCH /me').single.body, '{"locale":"my"}');
    });

    test('keeps a placeholder nobody filled in', () {
      const i18n = I18n(AppLocale.en);
      expect(i18n.t('parent.welcome'), 'Welcome, {name}.');
    });
  });
}
