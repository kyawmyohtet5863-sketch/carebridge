import 'child.dart';

/// GET /my/children/{id}/profile: what the school records about a child.
class ChildProfile {
  ChildProfile.fromJson(Object? data) : this._(data! as Map<String, dynamic>);

  ChildProfile._(Map<String, dynamic> json)
    : id = json['id'] as String,
      name = json['name'] as String,
      studentNumber = json['student_number'] as String,
      dateOfBirth = json['date_of_birth'] as String?,
      isActive = json['is_active'] as bool,
      section = sectionLabel(json['section']),
      classes = [
        for (final section in json['classes'] as List) ?sectionLabel(section),
      ],
      relationship = (json['link'] as Map)['relationship'] as String? ?? '',
      verifiedOn = (json['link'] as Map)['verified_on'] as String?,
      expiresOn = (json['link'] as Map)['expires_on'] as String?,
      teachers = [
        for (final teacher in json['teachers'] as List)
          (
            name: (teacher as Map)['name'] as String,
            subjects: teacher['subjects'] as String? ?? '',
          ),
      ],
      openCorrections = [
        for (final request in json['open_corrections'] as List)
          (
            status: (request as Map)['status'] as String,
            details: request['details'] as String,
            submittedAt: request['submitted_at'] as String,
          ),
      ];

  final String id;
  final String name;
  final String studentNumber;
  final String? dateOfBirth;
  final bool isActive;

  /// "Grade 7 A (2026-2027)" this year, if in a class.
  final String? section;

  /// Every class, newest year first.
  final List<String> classes;

  /// This guardian's own link; other family members are not shown.
  final String relationship;
  final String? verifiedOn;
  final String? expiresOn;

  /// By name and subject, without contact details.
  final List<({String name, String subjects})> teachers;

  /// This guardian's open profile corrections, oldest first.
  final List<({String status, String details, String submittedAt})>
  openCorrections;
}
