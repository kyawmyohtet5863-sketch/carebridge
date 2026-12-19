import 'dart:io';
import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../app/scope.dart';
import '../../core/widgets/message_box.dart';

/// Hands a file to the phone: its share sheet, where the guardian can open,
/// save, print or send it. `origin` is the button on the screen, where an
/// iPad points its share sheet (it needs one). Tests replace it.
typedef ShareFile = Future<void> Function(
  Uint8List bytes,
  String filename,
  Rect? origin,
);

ShareFile shareFile = _shareWithPhone;

Future<void> _shareWithPhone(
  Uint8List bytes,
  String filename,
  Rect? origin,
) async {
  // The app's own cache: the phone clears it, and no other app can read it
  // until the guardian chooses one.
  final folder = await getTemporaryDirectory();
  final file = File('${folder.path}/$filename');
  await file.writeAsBytes(bytes, flush: true);
  await SharePlus.instance.share(
    ShareParams(
      files: [XFile(file.path, mimeType: 'application/pdf')],
      sharePositionOrigin: origin,
    ),
  );
}

/// One published version of a report as a PDF, with labels in the app's
/// language, as the website's "Download PDF". The API decides who may have
/// it, exactly as for the screen.
class PdfButton extends StatefulWidget {
  const PdfButton({required this.path, super.key});

  /// Such as /my/children/s-1/reports/r-1/pdf?revision=2
  final String path;

  @override
  State<PdfButton> createState() => _PdfButtonState();
}

class _PdfButtonState extends State<PdfButton> {
  bool _busy = false;
  Object? _failure;

  Future<void> _get() async {
    final locale = context.i18n.locale.name;
    setState(() {
      _busy = true;
      _failure = null;
    });
    try {
      final file = await context.session.download(
        '${widget.path}${widget.path.contains('?') ? '&' : '?'}lang=$locale',
      );
      await shareFile(file.bytes, _safe(file.filename), _origin());
    } on Exception catch (error) {
      if (mounted) setState(() => _failure = error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Where the button is on the screen.
  Rect? _origin() {
    if (!mounted) return null;
    final box = context.findRenderObject();
    if (box is! RenderBox || !box.hasSize) return null;
    return box.localToGlobal(Offset.zero) & box.size;
  }

  /// Only a plain name ending in .pdf, never a path.
  static String _safe(String? name) {
    final plain = (name ?? '').replaceAll(RegExp(r'[^\w.\-]'), '_');
    return plain.toLowerCase().endsWith('.pdf') && !plain.startsWith('.')
        ? plain
        : 'report.pdf';
  }

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final failure = _failure;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: OutlinedButton.icon(
            onPressed: _busy ? null : _get,
            icon: const Icon(Icons.picture_as_pdf_outlined),
            label: Text(
              _busy
                  ? i18n.t('report.downloadingPdf')
                  : i18n.t('mobile.sharePdf'),
            ),
          ),
        ),
        if (failure != null) ...[
          const SizedBox(height: 8),
          MessageBox(i18n.error(failure), tone: MessageTone.error),
        ],
      ],
    );
  }
}
