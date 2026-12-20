import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../app/theme.dart';
import '../../core/i18n/i18n.dart';
import '../../core/widgets/choice_field.dart';
import '../../core/widgets/panel.dart';
import 'marks_lines.dart';
import 'report.dart';

/// The marks of the published reports over one school year, as on the
/// website. Needs two reports: one month is no change.
class MarksByMonth extends StatefulWidget {
  const MarksByMonth(this.reports, {super.key});

  /// Newest first.
  final List<ReportSummary> reports;

  @override
  State<MarksByMonth> createState() => _MarksByMonthState();
}

class _MarksByMonthState extends State<MarksByMonth> {
  String? _chosen;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    // Newest first, so the first year is the latest.
    final years = {for (final r in widget.reports) r.academicYear}.toList();
    final year = years.contains(_chosen) ? _chosen! : years.first;
    final months = [
      for (final r in widget.reports.reversed)
        if (r.academicYear == year)
          (
            id: r.id,
            name: r.period.name,
            startsOn: r.period.startsOn,
            subjects: r.subjects,
          ),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          header: true,
          child: Text(i18n.t('marksChart.title'), style: text.titleLarge),
        ),
        const SizedBox(height: 4),
        Text(i18n.t('marksChart.intro'), style: text.bodySmall),
        if (years.length > 1) ...[
          const SizedBox(height: 12),
          ChoiceField(
            label: i18n.t('marksChart.year'),
            options: {for (final y in years) y: y},
            translate: false,
            value: year,
            onChanged: (y) => setState(() => _chosen = y),
          ),
        ],
        const SizedBox(height: 12),
        Panel(
          children: [
            if (months.length < 2)
              Text(i18n.t('marksChart.tooFew'), style: text.bodyMedium)
            else
              MarksChart(
                key: ValueKey(year),
                months: months,
                caption: i18n.t('marksChart.caption', {'year': year}),
              ),
          ],
        ),
      ],
    );
  }
}

/// Eight colours in a fixed order (web/src/index.css); from the ninth subject
/// on they repeat with a dashed line.
String _colour(int index) => 'chart-${index % 8 + 1}';
bool _dashed(int index) => index >= 8;

/// One child's published marks, one line per subject, month by month. Never
/// compared with other children. Touching the chart shows a month's marks
/// below it; every number is also in the table.
class MarksChart extends StatefulWidget {
  const MarksChart({required this.months, required this.caption, super.key});

  /// Oldest first, at least two.
  final List<MarksMonth> months;
  final String caption;

  @override
  State<MarksChart> createState() => _MarksChartState();
}

class _MarksChartState extends State<MarksChart> {
  /// The month read out below the chart: the latest until another is touched.
  late int _active = widget.months.length - 1;

  /// A subject shown alone.
  String? _only;
  bool _table = false;

  static const double _height = 220;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    final months = widget.months;
    final (:lines, :top, :inMarks) = subjectLines(months);
    String label(SubjectResult? mark) => switch (mark) {
      null || SubjectResult(mark: null, notAssessed: false) => '—',
      SubjectResult(mark: null) => i18n.t('report.notAssessed'),
      SubjectResult(:final mark?, :final maxMark) => i18n.t(
        'marksChart.outOf',
        {'mark': mark, 'max': maxMark ?? ''},
      ),
    };

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          container: true,
          label: i18n.t('marksChart.subjects'),
          child: Wrap(
            spacing: 8,
            runSpacing: 0,
            children: [
              for (final (index, line) in lines.indexed)
                FilterChip(
                  avatar: _Swatch(index),
                  label: Text(line.name),
                  showCheckmark: false,
                  selected: _only == line.code,
                  onSelected: (on) =>
                      setState(() => _only = on ? line.code : null),
                ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        Semantics(
          label: i18n.t('mobile.chartAria', {'caption': widget.caption}),
          child: ExcludeSemantics(
            child: LayoutBuilder(
              builder: (context, box) {
                final painter = _ChartPainter(
                  months: months,
                  lines: lines,
                  top: top,
                  inMarks: inMarks,
                  active: _active,
                  only: _only,
                  i18n: i18n,
                  labelStyle: text.labelSmall!.copyWith(
                    color: context.tokens('neutral-600'),
                  ),
                  colour: context.tokens,
                );
                void touch(Offset at) => setState(
                  () => _active = painter.monthAt(at.dx, box.maxWidth),
                );
                return GestureDetector(
                  key: const ValueKey('marks-chart'),
                  onTapDown: (details) => touch(details.localPosition),
                  onHorizontalDragStart: (details) =>
                      touch(details.localPosition),
                  onHorizontalDragUpdate: (details) =>
                      touch(details.localPosition),
                  child: CustomPaint(
                    size: Size(box.maxWidth, _height),
                    painter: painter,
                  ),
                );
              },
            ),
          ),
        ),
        const SizedBox(height: 8),
        Semantics(
          liveRegion: true,
          child: Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: context.tokens('neutral-50'),
              border: Border.all(color: context.tokens('neutral-200')),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(months[_active].name, style: text.titleSmall),
                for (final (index, line) in lines.indexed)
                  if (_only == null || _only == line.code)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Row(
                        children: [
                          _Swatch(index),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              '${line.name}: ${label(line.marks[_active])}',
                              style: text.bodySmall!.copyWith(
                                color: context.tokens('neutral-900'),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 8),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: TextButton.icon(
            onPressed: () => setState(() => _table = !_table),
            icon: Icon(_table ? Icons.expand_less : Icons.expand_more),
            label: Text(i18n.t('marksChart.table')),
          ),
        ),
        // A list by month, not a wide table: it fits a small phone.
        if (_table)
          for (final (index, month) in months.indexed) ...[
            const SizedBox(height: 8),
            Semantics(
              header: true,
              child: Text(month.name, style: text.titleSmall),
            ),
            for (final line in lines)
              Text(
                '${line.name}: ${label(line.marks[index])}',
                style: text.bodySmall!.copyWith(
                  color: context.tokens('neutral-900'),
                ),
              ),
          ],
      ],
    );
  }
}

class _Swatch extends StatelessWidget {
  const _Swatch(this.index);

  final int index;

  @override
  Widget build(BuildContext context) => CustomPaint(
    size: const Size(20, 8),
    painter: _SwatchPainter(context.tokens(_colour(index)), _dashed(index)),
  );
}

class _SwatchPainter extends CustomPainter {
  _SwatchPainter(this.colour, this.dashed);

  final Color colour;
  final bool dashed;

  @override
  void paint(Canvas canvas, Size size) {
    final path = Path()
      ..moveTo(0, size.height / 2)
      ..lineTo(size.width, size.height / 2);
    canvas.drawPath(dashed ? _dash(path) : path, _line(colour));
  }

  @override
  bool shouldRepaint(_SwatchPainter old) =>
      old.colour != colour || old.dashed != dashed;
}

Paint _line(Color colour) => Paint()
  ..color = colour
  ..style = PaintingStyle.stroke
  ..strokeWidth = 2
  ..strokeCap = StrokeCap.round
  ..strokeJoin = StrokeJoin.round;

/// The path in 6-long dashes with 4-long gaps.
Path _dash(Path path) {
  final dashed = Path();
  for (final metric in path.computeMetrics()) {
    for (var at = 0.0; at < metric.length; at += 10) {
      dashed.addPath(metric.extractPath(at, at + 6), Offset.zero);
    }
  }
  return dashed;
}

class _ChartPainter extends CustomPainter {
  _ChartPainter({
    required this.months,
    required this.lines,
    required this.top,
    required this.inMarks,
    required this.active,
    required this.only,
    required this.i18n,
    required this.labelStyle,
    required this.colour,
  });

  final List<MarksMonth> months;
  final List<SubjectLine> lines;
  final num top;
  final bool inMarks;
  final int active;
  final String? only;
  final I18n i18n;
  final TextStyle labelStyle;
  final Color Function(String token) colour;

  static const double _top = 12, _right = 12, _gap = 6;

  late final _bottom = _text('0').height + 10;
  late final _left =
      [for (final share in _shares) _text(_scale(share)).width]
          .reduce((a, b) => a > b ? a : b) +
      _gap * 2;

  static const _shares = [0.0, 0.25, 0.5, 0.75, 1.0];

  String _scale(double share) {
    if (!inMarks) return '${(share * 100).round()}%';
    final value = (share * top * 10).round() / 10;
    return value == value.truncate() ? '${value.truncate()}' : '$value';
  }

  TextPainter _text(String text) => TextPainter(
    text: TextSpan(text: text, style: labelStyle),
    textDirection: TextDirection.ltr,
  )..layout();

  double _x(int month, double width) =>
      _left + month * (width - _left - _right) / (months.length - 1);
  double _y(double share, double height) =>
      _top + (1 - share) * (height - _top - _bottom);

  /// The month nearest to a point across the chart.
  int monthAt(double dx, double width) {
    final step = (width - _left - _right) / (months.length - 1);
    return ((dx - _left) / step).round().clamp(0, months.length - 1);
  }

  /// "Nov" in English; Burmese month names stay whole.
  String _month(String startsOn) {
    final name = i18n.dayAndMonth(startsOn).replaceAll(RegExp(r'[\d\s]'), '');
    return i18n.locale == AppLocale.en ? name.substring(0, 3) : name;
  }

  @override
  void paint(Canvas canvas, Size size) {
    final grid = Paint()
      ..color = colour('neutral-200')
      ..strokeWidth = 1;
    for (final share in _shares) {
      final y = _y(share, size.height);
      canvas.drawLine(Offset(_left, y), Offset(size.width - _right, y), grid);
      final label = _text(_scale(share));
      label.paint(
        canvas,
        Offset(_left - _gap - label.width, y - label.height / 2),
      );
    }

    // Month names, skipping those that would touch the one before.
    var free = 0.0;
    for (final (index, month) in months.indexed) {
      final label = _text(_month(month.startsOn));
      final x = _x(index, size.width);
      final left = index == months.length - 1
          ? x - label.width
          : index == 0
          ? x
          : x - label.width / 2;
      if (left < free) continue;
      label.paint(canvas, Offset(left, size.height - label.height));
      free = left + label.width + 8;
    }

    final x = _x(active, size.width);
    canvas.drawLine(
      Offset(x, _top),
      Offset(x, size.height - _bottom),
      Paint()
        ..color = colour('neutral-400')
        ..strokeWidth = 1,
    );

    final ring = Paint()
      ..color = colour('white')
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;
    for (final (index, line) in lines.indexed) {
      final dim = only != null && only != line.code;
      final ink = colour(_colour(index)).withValues(alpha: dim ? 0.15 : 1);
      for (final run in markRuns(line)) {
        final points = [
          for (final p in run)
            Offset(_x(p.month, size.width), _y(p.share, size.height)),
        ];
        final path = Path()..addPolygon(points, false);
        if (points.length > 1) {
          canvas.drawPath(_dashed(index) ? _dash(path) : path, _line(ink));
        }
        for (final point in points) {
          canvas
            ..drawCircle(point, 4, Paint()..color = ink)
            ..drawCircle(point, 4, ring);
        }
      }
    }
  }

  @override
  bool shouldRepaint(_ChartPainter old) =>
      old.active != active ||
      old.only != only ||
      old.months != months ||
      old.labelStyle != labelStyle ||
      // The brightness changed.
      old.colour('white') != colour('white') ||
      old.i18n.locale != i18n.locale;
}
