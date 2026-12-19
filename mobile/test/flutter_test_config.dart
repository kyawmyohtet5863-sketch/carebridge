import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// Tests use the app's own letters. The built-in test font draws every letter
/// as a wide square, so it cannot say whether text fits.
Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  TestWidgetsFlutterBinding.ensureInitialized();
  final font = File('assets/fonts/NotoSansMyanmar-Variable.ttf').readAsBytes();
  await (FontLoader(
    'NotoSansMyanmar',
  )..addFont(font.then((bytes) => ByteData.sublistView(bytes)))).load();
  await testMain();
}
