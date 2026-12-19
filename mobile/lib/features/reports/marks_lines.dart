import 'report.dart';

/// One published report, as a point in time.
typedef MarksMonth = ({
  String id,
  String name,
  String startsOn,
  List<SubjectResult> subjects,
});

/// One subject across the months.
class SubjectLine {
  const SubjectLine(this.code, this.name, this.marks);

  final String code;
  final String name;

  /// One per month; null when that report did not have the subject.
  final List<SubjectResult?> marks;
}

/// The months (oldest first) as one line per subject, by code, in a fixed
/// order so a subject keeps its colour. The scale is in marks when every mark
/// is out of the same number, otherwise in percent of full marks. As on the
/// website (marksLines.ts).
({List<SubjectLine> lines, num top, bool inMarks}) subjectLines(
  List<MarksMonth> months,
) {
  final names = <String, String>{};
  for (final month in months) {
    for (final subject in month.subjects) {
      names[subject.code] = subject.name;
    }
  }
  final codes = names.keys.toList()..sort();
  final lines = [
    for (final code in codes)
      SubjectLine(code, names[code]!, [
        for (final month in months)
          month.subjects.where((s) => s.code == code).firstOrNull,
      ]),
  ];
  final tops = {
    for (final month in months)
      for (final subject in month.subjects)
        if (subject.maxMark case final max?) num.parse(max),
  };
  return (
    lines: lines,
    top: tops.firstOrNull ?? 100,
    inMarks: tops.length == 1,
  );
}

/// The line in unbroken runs of months with a mark: a month without one is a
/// gap, never a line drawn across it.
List<List<({int month, double share})>> markRuns(SubjectLine line) {
  final runs = <List<({int month, double share})>>[];
  var open = false;
  for (final (month, mark) in line.marks.indexed) {
    final share = mark?.share;
    if (share == null) {
      open = false;
      continue;
    }
    if (!open) runs.add([]);
    open = true;
    runs.last.add((month: month, share: share));
  }
  return runs;
}
