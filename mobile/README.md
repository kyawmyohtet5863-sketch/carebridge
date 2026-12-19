# CareBridge mobile app

The Flutter app for parents and guardians, on Android and iPhone. It uses the same API as the web app, and the API decides what each account may see. Teachers and the school office use the website.

**Built so far:** signing in, choosing your own password, signing out, English and Burmese, the school's name, logo and colours (kept on the phone so they show offline too, with the CareBridge ones until the school publishes its own), My account (light or dark, changing the password, and signing out other devices), My children, Add a child (asking the school to link another child, and following or withdrawing the request), each child's details as the school records them (with a correction request for each fact), published reports with their corrections, "I have received this report", the marks chart and the report as a PDF (handed to the phone's share menu, to open, save, print or send), attendance by month, the timetable for this week and next week, the growth portfolio (reading entries and their earlier versions; writing, sharing, withdrawing and deleting your own), support goals (agreeing and commenting), and requests to the school (sending one, also from a report or an attendance month, reading the answers, and withdrawing).

## Run it

You need [Flutter](https://docs.flutter.dev/get-started/install) 3.50 or newer and Android Studio with an emulator. Start the backend first (`php artisan serve`, see the [backend README](../backend/README.md)), then:

```bash
cd mobile
flutter pub get
flutter run
```

The emulator reaches the API on your computer at `http://10.0.2.2:8000/api/v1`. Another address:

```bash
flutter run --dart-define=API_URL=http://10.0.2.2:8001/api/v1
```

## On an iPhone

This needs a Mac with Xcode (and an iPhone simulator, which comes with it). Flutter cannot build for iPhone on Windows or Linux.

```bash
cd mobile
flutter pub get
open -a Simulator
flutter run
```

The simulator reaches the API on the Mac at `http://127.0.0.1:8000/api/v1`. Plain http is allowed only to the Mac itself (`NSAllowsLocalNetworking` in `ios/Runner/Info.plist`); everything else must be https.

On a real iPhone, open `ios/Runner.xcworkspace` in Xcode once, choose a team under *Signing & Capabilities*, and run from there or with `flutter run`. A free Apple account is enough for your own phone; TestFlight and the App Store need the school's paid Apple Developer account.

CI builds the app for the simulator and starts it there on every pull request (the *iPhone* job), with the iPhone's own Keychain. It does not sign the app or test on a real phone.

## Check it

```bash
dart format --set-exit-if-changed lib test integration_test
flutter analyze
flutter test
node --experimental-strip-types tool/generate.mjs --check
```

`integration_test/` runs on a phone or simulator with its own storage, for example `flutter test integration_test -d emulator-5554`. It needs no server.

## Text and colours

Texts come from the web app (`web/src/i18n`) and colours from [design/tokens.json](../design/tokens.json), so a reviewed Burmese text or a new colour reaches both apps. Texts only the mobile app has are in [i18n/mobile.json](i18n/mobile.json). After changing any of them, or using a text for the first time in the app:

```bash
node --experimental-strip-types tool/generate.mjs
```

This writes `lib/generated`; do not edit those files. It stops when a text does not exist or has no Burmese.

## How it is built

```text
lib/app/        the app itself, its theme and the API address
lib/core/       API client, session, storage on the phone, language, shared widgets
lib/features/   one folder per part of the app
lib/generated/  texts and colours (tool/generate.mjs)
```

- The sign-in token is kept only in Android Keystore or iOS Keychain storage, and not in backups. Signing out removes it at once, also without a connection. Report PDFs the guardian shared from the app are deleted then too.
- "Keep me signed in" is ticked at first, because a phone usually has one owner. The server sets the time limits (`config/sign_in.php` in the backend).
- Without a connection the sign-in is kept, and the page offers to try again.
- A page that shows something from the API uses `ResourcePage` (loading, trying again, pulling down to refresh). It clears what it shows when the API says the person may no longer see it.
- Signing out, or a sign-in that ended, also closes every open page.
- A report shows the published version, never live marks. Days are written as on the phone's clock; the website uses the school's time zone.

## Before the app goes to families

- Build with the real address: `flutter build appbundle --dart-define=API_URL=https://…/api/v1`. The released app refuses to start with an address that is not https.
- Sign the release with the school's own key. It uses Flutter's test key now.
- Decide on the app's id (`com.carebridge.carebridge` now). It cannot change after the first release.
- Replace the app icon, which is still Flutter's.
- iPhone: CI builds it and starts it on the simulator, but nobody has used it on a real iPhone yet. On a Mac, go through every page on an iPhone and an iPad (the PDF share sheet points at its button there), in both languages, with large text.
- iPhone: the school needs its own Apple Developer account, a bundle id (`com.carebridge.carebridge` now, the same as Android), and App Store privacy answers: the app keeps the sign-in token and the chosen language on the phone, and sends nothing to anyone but the school's server.
- Have a fluent speaker review the Burmese texts.
