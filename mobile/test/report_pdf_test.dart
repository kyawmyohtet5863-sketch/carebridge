import 'dart:typed_data';
import 'dart:ui';

import 'package:carebridge/features/reports/pdf_button.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'reports_test.dart' show data, family, one, openReport, report, show;
import 'support.dart' show MemoryStore, json, openApp;

final pdfBytes = Uint8List.fromList('%PDF-1.7 made-up'.codeUnits);

http.Response pdf({String filename = 'report-S-1-november-2026.pdf'}) =>
    http.Response.bytes(
      pdfBytes,
      200,
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': 'attachment; filename="$filename"',
      },
    );

/// What was handed to the phone.
final shared = <({Uint8List bytes, String filename, Rect? origin})>[];

void main() {
  setUp(() {
    shared.clear();
    shareFile = (bytes, filename, origin) async =>
        shared.add((bytes: bytes, filename: filename, origin: origin));
  });

  Future<void> tapPdf(WidgetTester tester, String label) async {
    await show(tester, find.text(label));
    await tester.tap(find.text(label));
    await tester.pumpAndSettle();
  }

  testWidgets('gets the version on the screen in the app language', (
    tester,
  ) async {
    final fake = family({
      'GET $one': (_) async => data(report(revision: 2, latest: 2)),
      'GET $one/pdf?revision=2&lang=en': (_) async => pdf(),
    });
    await openReport(tester, fake);
    await tapPdf(tester, 'Save or share as PDF');

    expect(fake.to('GET $one/pdf?revision=2&lang=en'), hasLength(1));
    expect(
      fake
          .to('GET $one/pdf?revision=2&lang=en')
          .single
          .headers['Authorization'],
      'Bearer x',
    );
    expect(shared.single.bytes, pdfBytes);
    expect(shared.single.filename, 'report-S-1-november-2026.pdf');
    // Where an iPad points its share sheet: the button, on the screen.
    final origin = shared.single.origin!;
    expect(origin.isEmpty, isFalse);
    final screen =
        Offset.zero & tester.view.physicalSize / tester.view.devicePixelRatio;
    expect(screen.contains(origin.center), isTrue);
  });

  testWidgets('in Burmese, the PDF is in Burmese', (tester) async {
    final fake = family({
      'GET $one': (_) async => data(report()),
      'GET $one/pdf?revision=1&lang=my': (_) async => pdf(),
    }, locale: 'my');
    await openApp(tester, fake, store: MemoryStore(token: 'x'));
    await tester.tap(find.text('အစီရင်ခံစာများ').first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('November 2026'));
    await tester.pumpAndSettle();
    await tapPdf(tester, 'PDF အဖြစ် သိမ်းရန် သို့မဟုတ် မျှဝေရန်');
    expect(shared, hasLength(1));
  });

  testWidgets('an earlier version gives that version', (tester) async {
    final fake = family({
      'GET $one': (_) async => data(report(revision: 2, latest: 2)),
      'GET $one?revision=1': (_) async => data(report(latest: 2)),
      'GET $one/pdf?revision=1&lang=en': (_) async => pdf(),
    });
    await openReport(tester, fake);
    await tester.tap(find.text('See the earlier version'));
    await tester.pumpAndSettle();
    await tapPdf(tester, 'Save or share as PDF');
    expect(shared, hasLength(1));
  });

  testWidgets('never uses a name from the server as a path', (tester) async {
    final fake = family({
      'GET $one': (_) async => data(report()),
      'GET $one/pdf?revision=1&lang=en': (_) async =>
          pdf(filename: '../../evil.sh'),
    });
    await openReport(tester, fake);
    await tapPdf(tester, 'Save or share as PDF');
    expect(shared.single.filename, 'report.pdf');
  });

  testWidgets('says why when there is no PDF', (tester) async {
    final fake = family({
      'GET $one': (_) async => data(report()),
      'GET $one/pdf?revision=1&lang=en': (_) async =>
          json(404, {'message': 'Report not found.', 'code': 'not_found'}),
    });
    await openReport(tester, fake);
    await tapPdf(tester, 'Save or share as PDF');
    expect(shared, isEmpty);
    expect(find.text('Save or share as PDF'), findsOneWidget);
    expect(find.text('Report not found.'), findsOneWidget);
  });

  testWidgets('says so when the connection fails', (tester) async {
    final fake = family({
      'GET $one': (_) async => data(report()),
      'GET $one/pdf?revision=1&lang=en': (_) async =>
          throw const SocketLikeFailure(),
    });
    await openReport(tester, fake);
    await tapPdf(tester, 'Save or share as PDF');
    expect(shared, isEmpty);
    expect(
      find.text('Could not reach the server. Please try again.'),
      findsOneWidget,
    );
  });
}

class SocketLikeFailure implements Exception {
  const SocketLikeFailure();
}
