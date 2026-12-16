import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// Tests use the real letters. The built-in test font draws every letter as a
/// wide square, so it cannot say whether text fits.
Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  TestWidgetsFlutterBinding.ensureInitialized();
  final flutter = Platform.environment['FLUTTER_ROOT']!;
  final material = '$flutter/bin/cache/artifacts/material_fonts';
  await _load('MaterialIcons', ['$material/materialicons-regular.otf']);
  await _load('NotoSansMyanmar', ['assets/fonts/NotoSansMyanmar-Variable.ttf']);
  await testMain();
}

Future<void> _load(String family, List<String> files) {
  final loader = FontLoader(family);
  for (final file in files) {
    loader.addFont(
      File(file).readAsBytes().then((bytes) => ByteData.sublistView(bytes)),
    );
  }
  return loader.load();
}
