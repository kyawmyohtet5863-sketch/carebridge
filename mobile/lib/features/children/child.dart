/// One linked child, as GET /my/children gives it.
class Child {
  const Child({
    required this.id,
    required this.name,
    required this.isActive,
    required this.section,
    required this.publishedReports,
    required this.newReports,
    required this.goalsToAnswer,
    required this.newEntries,
    required this.newAnswers,
    required this.nextSteps,
  });

  factory Child.fromJson(Map<String, dynamic> json) => Child(
    id: json['id'] as String,
    name: json['name'] as String,
    isActive: json['is_active'] as bool,
    section: _section(json['section']),
    publishedReports: json['published_reports_count'] as int,
    newReports: json['new_reports_count'] as int,
    goalsToAnswer: json['goals_to_answer'] as int,
    newEntries: json['new_entries'] as int,
    newAnswers: json['new_answers'] as int,
    nextSteps: [
      for (final step in json['next_steps'] as List)
        NextStep.fromJson(step as Map<String, dynamic>),
    ],
  );

  /// "Grade 7 A (2026-2027)"
  static String? _section(Object? json) => switch (json) {
    {
      'name': final String name,
      'class': {'name': final String grade},
      'academic_year': {'name': final String year},
    } =>
      '$grade $name ($year)',
    _ => null,
  };

  final String id;
  final String name;
  final bool isActive;
  final String? section;
  final int publishedReports;

  /// Reports this guardian has not confirmed receiving.
  final int newReports;
  final int goalsToAnswer;
  final int newEntries;
  final int newAnswers;
  final List<NextStep> nextSteps;
}

/// One agreed support goal: a practical action, who helps, and when to look again.
class NextStep {
  const NextStep({
    required this.title,
    required this.action,
    required this.responsible,
    required this.responsibleIsYou,
    required this.followUpOn,
  });

  factory NextStep.fromJson(Map<String, dynamic> json) => NextStep(
    title: json['title'] as String,
    action: json['action'] as String,
    responsible: json['responsible'] as String?,
    responsibleIsYou: json['responsible_is_you'] as bool,
    followUpOn: json['follow_up_on'] as String?,
  );

  final String title;
  final String action;
  final String? responsible;
  final bool responsibleIsYou;
  final String? followUpOn;
}
