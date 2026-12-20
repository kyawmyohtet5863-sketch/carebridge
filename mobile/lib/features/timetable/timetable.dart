/// GET /my/children/{id}/timetable: the class's lessons in one week.
class ChildTimetable {
  const ChildTimetable({
    required this.inClass,
    required this.today,
    required this.days,
  });

  factory ChildTimetable.fromJson(Object? data) {
    final json = data! as Map<String, dynamic>;
    return ChildTimetable(
      inClass: json['section'] != null,
      today: json['today'] as String,
      days: [
        for (final day in json['days'] as List)
          TimetableDay.fromJson(day as Map<String, dynamic>),
      ],
    );
  }

  /// Whether the child is in a class now.
  final bool inClass;

  /// Today at school, "2026-12-17".
  final String today;

  /// The school days; weekly days off are left out.
  final List<TimetableDay> days;

  bool get isEmpty => days.every((day) => !day.isOff && day.lessons.isEmpty);
}

class TimetableDay {
  const TimetableDay({
    required this.date,
    required this.isOff,
    required this.closure,
    required this.lessons,
  });

  factory TimetableDay.fromJson(Map<String, dynamic> json) {
    final off = json['day_off'] as Map<String, dynamic>?;
    return TimetableDay(
      date: json['date'] as String,
      isOff: off != null,
      closure: off?['name'] as String?,
      lessons: [
        for (final lesson in json['lessons'] as List)
          Lesson.fromJson(lesson as Map<String, dynamic>),
      ],
    );
  }

  final String date;
  final bool isOff;

  /// The holiday's name, when the school gave it one.
  final String? closure;
  final List<Lesson> lessons;
}

/// One lesson on one date. Never says that a teacher is away, or why.
class Lesson {
  const Lesson({
    required this.period,
    required this.time,
    required this.subject,
    required this.teacher,
    required this.coverTeacher,
    required this.cancelled,
  });

  factory Lesson.fromJson(Map<String, dynamic> json) {
    final period = json['period'] as Map<String, dynamic>;
    return Lesson(
      period: period['name'] as String,
      time: '${period['starts_at']}–${period['ends_at']}',
      subject: (json['subject'] as Map)['name'] as String,
      teacher: json['teacher'] as String?,
      coverTeacher: json['cover_teacher'] as String?,
      cancelled: json['cancelled'] as bool,
    );
  }

  final String period;

  /// "09:00–09:45"
  final String time;
  final String subject;

  /// Null while the school has no teacher for this lesson.
  final String? teacher;
  final String? coverTeacher;
  final bool cancelled;
}
