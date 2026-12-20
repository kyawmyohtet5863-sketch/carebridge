import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../generated/tokens.g.dart';

/// The school's logo and name at the top of every page. Without a logo, or
/// when it cannot be loaded, the CareBridge placeholder (planning report
/// v1.1, section 6).
class BrandMark extends StatelessWidget {
  const BrandMark({super.key});

  static const double height = 28;

  @override
  Widget build(BuildContext context) {
    final session = context.session;
    final name = session.branding?.name ?? context.i18n.t('app.name');
    final url = session.logoUrl;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Decorative: the name is right next to it.
        ExcludeSemantics(
          child: url == null ? const PlaceholderLogo() : _SchoolLogo(url),
        ),
        const SizedBox(width: 8),
        Flexible(
          child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis),
        ),
      ],
    );
  }
}

class _SchoolLogo extends StatelessWidget {
  const _SchoolLogo(this.url);

  final String url;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      // A school's logo is made for white paper: in dark mode it keeps a
      // white background, as on the website.
      padding: dark ? const EdgeInsets.all(2) : EdgeInsets.zero,
      decoration: dark
          ? BoxDecoration(
              color: logoPlate,
              borderRadius: BorderRadius.circular(4),
            )
          : null,
      constraints: const BoxConstraints(maxWidth: 112),
      child: Image.network(
        url,
        height: BrandMark.height,
        fit: BoxFit.contain,
        errorBuilder: (_, _, _) => const PlaceholderLogo(),
      ),
    );
  }
}

/// The CareBridge placeholder logo, drawn as web/public/logo-placeholder.svg
/// is: a bridge over water. Replace both with the approved logo.
class PlaceholderLogo extends StatelessWidget {
  const PlaceholderLogo({super.key});

  @override
  Widget build(BuildContext context) => const SizedBox.square(
    dimension: BrandMark.height,
    child: CustomPaint(painter: _BridgePainter()),
  );
}

class _BridgePainter extends CustomPainter {
  const _BridgePainter();

  @override
  void paint(Canvas canvas, Size size) {
    // The drawing is 64 by 64, like the SVG.
    canvas.scale(size.width / 64);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(0, 0, 64, 64),
        const Radius.circular(14),
      ),
      Paint()..color = const Color(0xFF0F766E),
    );
    Paint line(Color color, double width) => Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..strokeCap = StrokeCap.round;
    const white = Color(0xFFFFFFFF);
    canvas
      ..drawPath(
        Path()
          ..moveTo(10, 40)
          ..quadraticBezierTo(32, 14, 54, 40),
        line(white, 5),
      )
      ..drawLine(const Offset(8, 40), const Offset(56, 40), line(white, 5));
    for (final (x, top) in [(21.0, 31.0), (32.0, 27.0), (43.0, 31.0)]) {
      canvas.drawLine(Offset(x, top), Offset(x, 40), line(white, 3));
    }
    canvas.drawPath(
      Path()
        ..moveTo(14, 50)
        ..quadraticBezierTo(20, 46, 26, 50)
        ..quadraticBezierTo(32, 54, 38, 50)
        ..quadraticBezierTo(44, 46, 50, 50),
      line(const Color(0xFFBFDBFE), 3),
    );
  }

  @override
  bool shouldRepaint(_BridgePainter oldDelegate) => false;
}
