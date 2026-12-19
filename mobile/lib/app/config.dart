import 'package:flutter/foundation.dart';

/// Where the CareBridge API is, chosen when building:
/// `--dart-define=API_URL=https://school.example/api/v1`.
/// While developing it defaults to this computer, as the Android emulator
/// (10.0.2.2) or the iPhone simulator (127.0.0.1) sees it.
String apiUrl({
  String chosen = const String.fromEnvironment('API_URL'),
  bool release = kReleaseMode,
  TargetPlatform? platform,
}) {
  if (release && !chosen.startsWith('https://')) {
    throw StateError('Build with --dart-define=API_URL=https://…/api/v1');
  }
  if (chosen.isNotEmpty) return chosen;
  return (platform ?? defaultTargetPlatform) == TargetPlatform.iOS
      ? 'http://127.0.0.1:8000/api/v1'
      : 'http://10.0.2.2:8000/api/v1';
}
