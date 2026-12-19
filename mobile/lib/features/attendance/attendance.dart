/// GET /my/children/{id}/attendance: one month. Teachers' remarks are not in it.
class ChildAttendance {
  const ChildAttendance({
    required this.month,
    required this.totals,
    required this.days,
    required this.closures,
  });

  factory ChildAttendance.fromJson(Object? data) {
    final json = data! as Map<String, dynamic>;
    return ChildAttendance(
      month: json['month'] as String,
      totals: countsFromJson(json['totals']),
      days: [
        for (final day in json['days'] as List)
          (
            date: (day as Map)['date'] as String,
            status: day['status'] as String,
          ),
      ],
      closures: [
        for (final closure in json['closures'] as List)
          (
            name: (closure as Map)['name'] as String,
            startsOn: closure['starts_on'] as String,
            endsOn: closure['ends_on'] as String,
          ),
      ],
    );
  }

  /// "2026-11"
  final String month;
  final Map<String, int> totals;
  final List<({String date, String status})> days;

  /// Holidays and closures, so a day without a record is not a worry.
  final List<({String name, String startsOn, String endsOn})> closures;
}

/// The texts of the four statuses.
const attendanceLabels = {
  'present': 'attendance.status.present',
  'absent': 'attendance.status.absent',
  'late': 'attendance.status.late',
  'leave': 'attendance.status.leave',
};

/// Days by status, always in the same order.
Map<String, int> countsFromJson(Object? json) => {
  for (final status in attendanceLabels.keys)
    status: (json! as Map)[status] as int,
};

/// The month before or after "2026-11".
String monthBeside(String month, int step) {
  final [year, number] = month.split('-').map(int.parse).toList();
  return DateTime.utc(year, number + step).toIso8601String().substring(0, 7);
}
