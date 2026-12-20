import '../attendance/attendance.dart';

/// The exam period a report is about. The school writes its name.
class ExamPeriod {
  const ExamPeriod(this.name, this.startsOn, this.endsOn);

  factory ExamPeriod.fromJson(Map<String, dynamic> json) => ExamPeriod(
    json['name'] as String,
    json['starts_on'] as String,
    json['ends_on'] as String,
  );

  final String name;
  final String startsOn;
  final String endsOn;
}

/// GET /my/children/{id}/reports
class ChildReports {
  const ChildReports(this.childName, this.reports);

  factory ChildReports.fromJson(Object? data) {
    final json = data! as Map<String, dynamic>;
    return ChildReports((json['student'] as Map)['name'] as String, [
      for (final report in json['reports'] as List)
        ReportSummary.fromJson(report as Map<String, dynamic>),
    ]);
  }

  final String childName;

  /// Newest first.
  final List<ReportSummary> reports;
}

class ReportSummary {
  const ReportSummary({
    required this.id,
    required this.period,
    required this.revision,
    required this.receivedAt,
    required this.archived,
    required this.academicYear,
    required this.subjects,
  });

  factory ReportSummary.fromJson(Map<String, dynamic> json) => ReportSummary(
    id: json['id'] as String,
    period: ExamPeriod.fromJson(json['exam_period'] as Map<String, dynamic>),
    revision: json['revision'] as int,
    receivedAt: json['received_at'] as String?,
    archived: json['archived'] as bool,
    academicYear: json['academic_year'] as String,
    subjects: [
      for (final subject in json['subjects'] as List)
        SubjectResult.fromJson(subject as Map<String, dynamic>),
    ],
  );

  final String id;
  final ExamPeriod period;
  final int revision;

  /// When this guardian confirmed the latest version.
  final String? receivedAt;

  /// From an earlier school year.
  final bool archived;

  /// Such as "2026-2027".
  final String academicYear;

  /// The marks as published in the latest version, for the chart.
  final List<SubjectResult> subjects;
}

/// GET /my/children/{id}/reports/{id}: one version, exactly as published.
class PublishedReport {
  const PublishedReport({
    required this.revision,
    required this.latestRevision,
    required this.publishedAt,
    required this.publishedBy,
    required this.childName,
    required this.studentNumber,
    required this.section,
    required this.period,
    required this.subjects,
    required this.gradeBands,
    required this.generalComment,
    required this.attendance,
    required this.correction,
    required this.receivedAt,
    required this.archived,
  });

  factory PublishedReport.fromJson(Object? data) {
    final json = data! as Map<String, dynamic>;
    final student = json['student'] as Map<String, dynamic>;
    final section = json['section'] as Map<String, dynamic>;
    final correction = json['correction'] as Map<String, dynamic>?;
    return PublishedReport(
      revision: json['revision'] as int,
      latestRevision: json['latest_revision'] as int,
      publishedAt: json['published_at'] as String,
      publishedBy: json['published_by'] as String,
      childName: student['name'] as String,
      studentNumber: student['student_number'] as String,
      section:
          '${section['class']} ${section['name']} · ${section['academic_year']}',
      period: ExamPeriod.fromJson(json['exam_period'] as Map<String, dynamic>),
      subjects: [
        for (final subject in json['subjects'] as List)
          SubjectResult.fromJson(subject as Map<String, dynamic>),
      ],
      gradeBands: [
        for (final band in json['grade_bands'] as List)
          GradeBand.fromJson(band as Map<String, dynamic>),
      ],
      generalComment: json['general_comment'] as String?,
      attendance: countsFromJson(json['attendance']),
      correction: correction == null ? null : Correction.fromJson(correction),
      receivedAt: json['received_at'] as String?,
      archived: json['archived'] as bool,
    );
  }

  final int revision;
  final int latestRevision;
  final String publishedAt;
  final String publishedBy;
  final String childName;
  final String studentNumber;

  /// "Grade 7 A · 2026-2027", as it was then.
  final String section;
  final ExamPeriod period;
  final List<SubjectResult> subjects;

  /// What the grades meant in this version; empty without grades.
  final List<GradeBand> gradeBands;
  final String? generalComment;

  /// Days by status: present, absent, late, leave.
  final Map<String, int> attendance;

  /// Set when this version corrects an earlier one.
  final Correction? correction;

  /// When this guardian confirmed receiving this version.
  final String? receivedAt;
  final bool archived;

  bool get isEarlierVersion => revision < latestRevision;
}

class SubjectResult {
  const SubjectResult({
    required this.code,
    required this.name,
    required this.mark,
    required this.maxMark,
    required this.notAssessed,
    required this.grade,
    required this.comment,
  });

  factory SubjectResult.fromJson(Map<String, dynamic> json) => SubjectResult(
    code: json['code'] as String,
    name: json['name'] as String,
    mark: _number(json['mark']),
    maxMark: _number(json['max_mark']),
    notAssessed: json['not_assessed'] as bool,
    grade: json['grade'] as String?,
    comment: json['comment'] as String?,
  );

  /// The same subject in every report, also when its name changes.
  final String code;
  final String name;

  /// As people write it: "72" or "72.5".
  final String? mark;
  final String? maxMark;
  final bool notAssessed;
  final String? grade;
  final String? comment;

  /// The part of full marks, from 0 to 1; null without a mark.
  double? get share {
    final mark = this.mark, max = maxMark;
    if (mark == null || max == null || num.parse(max) == 0) return null;
    return num.parse(mark) / num.parse(max);
  }
}

class GradeBand {
  const GradeBand(this.grade, this.fromPercent, this.meaning);

  factory GradeBand.fromJson(Map<String, dynamic> json) => GradeBand(
    json['grade'] as String,
    _number(json['min_percent'])!,
    json['meaning'] as String?,
  );

  final String grade;
  final String fromPercent;
  final String? meaning;
}

class Correction {
  const Correction(this.reason, this.replacesRevision, this.replacesDate);

  factory Correction.fromJson(Map<String, dynamic> json) => Correction(
    json['reason'] as String?,
    json['replaces_revision'] as int,
    json['replaces_published_at'] as String,
  );

  final String? reason;
  final int replacesRevision;
  final String replacesDate;
}

/// 80.0 is "80".
String? _number(Object? value) {
  if (value == null) return null;
  final number = num.parse('$value');
  return number == number.truncate() ? '${number.truncate()}' : '$number';
}
