import 'dart:convert';

import 'package:carebridge/core/i18n/i18n.dart';
import 'package:carebridge/core/widgets/brand_mark.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'support.dart';

const purple = {
  '50': '#faf5ff',
  '100': '#f3e8ff',
  '200': '#e9d5ff',
  '300': '#d8b4fe',
  '400': '#c084fc',
  '500': '#a855f7',
  '600': '#9333ea',
  '700': '#7e22ce',
  '800': '#6b21a8',
  '900': '#581c87',
  '950': '#3b0764',
};
const amber = {
  '50': '#fffbeb',
  '100': '#fef3c7',
  '200': '#fde68a',
  '300': '#fcd34d',
  '400': '#fbbf24',
  '500': '#f59e0b',
  '600': '#d97706',
  '700': '#b45309',
  '800': '#92400e',
  '900': '#78350f',
  '950': '#451a03',
};
final logoPath = '/school/logo/${'a' * 64}';

Map<String, Object?> branding({
  String name = 'Demo Hill School',
  Map<String, String> primary = purple,
  String? logo,
}) => {
  'version': 3,
  'name': name,
  'colors': {'primary': primary, 'accent': amber},
  'logo': logo,
};

http.Response school(Object? branding) => json(200, {
  'data': {
    'default_locale': 'en',
    'timezone': 'Asia/Yangon',
    'branding': branding,
  },
});

FakeApi family({Answer? school, String? locale}) => FakeApi({
  'GET /school': ?school,
  'GET /me': (_) async => meAs(account(locale: locale)),
  'GET /my/children': (_) async => json(200, {
    'data': [child()],
  }),
});

Color hex(String value) =>
    Color(0xFF000000 | int.parse(value.substring(1), radix: 16));

ColorScheme schemeAt(WidgetTester tester, Finder finder) =>
    Theme.of(tester.element(finder)).colorScheme;

void main() {
  testWidgets('shows the school\'s name and colours after signing in', (
    tester,
  ) async {
    await openApp(
      tester,
      family(school: (_) async => school(branding())),
      store: MemoryStore(token: 'x'),
    );

    expect(find.text('Demo Hill School'), findsOneWidget);
    expect(find.text('CareBridge'), findsNothing);
    final scheme = schemeAt(tester, find.text('Demo Hill School'));
    expect(scheme.primary, hex('#7e22ce'));
    expect(scheme.secondary, hex('#b45309'));
    // Without a logo, the CareBridge placeholder.
    expect(find.byType(PlaceholderLogo), findsOneWidget);
  });

  testWidgets('dark mode shows another shade of the school\'s colour', (
    tester,
  ) async {
    tester.platformDispatcher.platformBrightnessTestValue = Brightness.dark;
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    await openApp(
      tester,
      family(school: (_) async => school(branding())),
      store: MemoryStore(token: 'x'),
    );

    // primary-700 shows primary-300 in dark mode, as on the website.
    expect(
      schemeAt(tester, find.text('Demo Hill School')).primary,
      hex('#d8b4fe'),
    );
  });

  testWidgets('shows it on the sign-in page too', (tester) async {
    await openApp(tester, family(school: (_) async => school(branding())));

    expect(find.text('Demo Hill School'), findsOneWidget);
    expect(find.text('Sign in'), findsWidgets);
  });

  testWidgets('keeps it on the phone, and uses it without a connection', (
    tester,
  ) async {
    final store = MemoryStore(token: 'x');
    await openApp(
      tester,
      family(school: (_) async => school(branding())),
      store: store,
    );
    expect(jsonDecode(store.branding!)['name'], 'Demo Hill School');

    // The next start, without an answer from the school.
    await tester.pumpWidget(const SizedBox());
    final offline = FakeApi({
      'GET /school': (_) async => throw http.ClientException('offline'),
      'GET /me': (_) async => throw http.ClientException('offline'),
    });
    await openApp(
      tester,
      offline,
      store: MemoryStore(branding: store.branding),
    );
    expect(find.text('Demo Hill School'), findsOneWidget);
    expect(
      schemeAt(tester, find.text('Demo Hill School')).primary,
      hex('#7e22ce'),
    );
  });

  testWidgets('a newer branding replaces the one on the phone', (tester) async {
    final store = MemoryStore(
      token: 'x',
      branding: jsonEncode(branding(name: 'Old Name')),
    );
    await openApp(
      tester,
      family(school: (_) async => school(branding(name: 'New Name'))),
      store: store,
    );

    expect(find.text('New Name'), findsOneWidget);
    expect(find.text('Old Name'), findsNothing);
    expect(jsonDecode(store.branding!)['name'], 'New Name');
  });

  testWidgets('ignores a branding with a broken colour', (tester) async {
    final store = MemoryStore(token: 'x');
    final broken = branding(primary: {...purple, '700': 'purple'});
    await openApp(
      tester,
      family(school: (_) async => school(broken)),
      store: store,
    );

    expect(find.text('CareBridge'), findsOneWidget);
    expect(schemeAt(tester, find.text('CareBridge')).primary, hex('#0f766e'));
    expect(store.branding, isNull);
  });

  testWidgets('without branding, the app\'s own name and colours', (
    tester,
  ) async {
    await openApp(tester, family(), store: MemoryStore(token: 'x'));

    expect(find.text('CareBridge'), findsOneWidget);
    expect(find.byType(PlaceholderLogo), findsOneWidget);
    expect(schemeAt(tester, find.text('CareBridge')).primary, hex('#0f766e'));
  });

  testWidgets('loads the school\'s logo from the API', (tester) async {
    await openApp(
      tester,
      family(school: (_) async => school(branding(logo: logoPath))),
      store: MemoryStore(token: 'x'),
    );

    final image = tester.widget<Image>(find.byType(Image)).image;
    expect(image, isA<NetworkImage>());
    expect((image as NetworkImage).url, '$api$logoPath');
  });

  testWidgets('shows the placeholder when the logo cannot be loaded', (
    tester,
  ) async {
    // Tests have no internet: every image download fails.
    await openApp(
      tester,
      family(school: (_) async => school(branding(logo: logoPath))),
      store: MemoryStore(token: 'x'),
    );
    await tester.pumpAndSettle();

    expect(find.byType(PlaceholderLogo), findsOneWidget);
    expect(find.text('Demo Hill School'), findsOneWidget);
  });

  for (final locale in AppLocale.values) {
    for (final brightness in Brightness.values) {
      testWidgets('a long name fits a small phone with large letters: '
          '${locale.name}, ${brightness.name}', (tester) async {
        tester.view.physicalSize = const Size(320, 568);
        tester.view.devicePixelRatio = 1;
        tester.platformDispatcher.textScaleFactorTestValue = 2;
        tester.platformDispatcher.platformBrightnessTestValue = brightness;
        addTearDown(tester.view.reset);
        addTearDown(tester.platformDispatcher.clearAllTestValues);

        const name = 'အထက (၁) ဒီမို ကျောင်း Demo Basic Education High School';
        await openApp(
          tester,
          family(
            school: (_) async => school(branding(name: name)),
            locale: locale.name,
          ),
          store: MemoryStore(token: 'x'),
        );

        // Overflowing text fails the test by itself.
        expect(find.text(name), findsOneWidget);
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      });
    }
  }
}
