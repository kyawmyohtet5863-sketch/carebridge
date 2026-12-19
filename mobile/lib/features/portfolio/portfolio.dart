/// Texts for the kinds of entry, in the order counts are given.
const kindLabels = {
  'activity': 'portfolio.kind.activity',
  'interest': 'portfolio.kind.interest',
  'achievement': 'portfolio.kind.achievement',
};

const contextLabels = {
  'school': 'portfolio.context.school',
  'home': 'portfolio.context.home',
};

/// "1 activity" and "{count} activities", by kind.
const kindCounts = {
  'activity': (
    'portfolio.count.activity.one',
    'portfolio.count.activity.other',
  ),
  'interest': (
    'portfolio.count.interest.one',
    'portfolio.count.interest.other',
  ),
  'achievement': (
    'portfolio.count.achievement.one',
    'portfolio.count.achievement.other',
  ),
};

const roleLabels = {
  'main_admin': 'role.main_admin',
  'sub_admin': 'role.sub_admin',
  'teacher': 'role.teacher',
  'guardian': 'role.guardian',
};

/// GET /portfolio/students/{id}: the entries the reader may see.
class StudentPortfolio {
  const StudentPortfolio({
    required this.childName,
    required this.circle,
    required this.sharing,
    required this.schoolYear,
    required this.entries,
    required this.seenAsOf,
  });

  factory StudentPortfolio.fromJson(Object? data) {
    final json = data! as Map<String, dynamic>;
    final year = json['school_year'] as Map<String, dynamic>?;
    return StudentPortfolio(
      childName: (json['student'] as Map<String, dynamic>)['name'] as String,
      circle: [
        for (final member in json['circle'] as List)
          CircleMember.fromJson(member as Map<String, dynamic>),
      ],
      sharing: SharingRule.fromJson(json['sharing'] as Map<String, dynamic>),
      schoolYear: year == null
          ? null
          : (
              name: year['name'] as String,
              startsOn: year['starts_on'] as String,
              endsOn: year['ends_on'] as String,
            ),
      entries: [
        for (final entry in json['entries'] as List)
          PortfolioEntry.fromJson(entry as Map<String, dynamic>),
      ],
      seenAsOf: json['seen_as_of'] as String,
    );
  }

  final String childName;

  /// The child's verified guardians and current teachers, the reader left
  /// out: the people an entry can be shared with.
  final List<CircleMember> circle;
  final SharingRule sharing;
  final ({String name, String startsOn, String endsOn})? schoolYear;

  /// Newest first.
  final List<PortfolioEntry> entries;

  /// Sent back with POST /seen once shown, so "new" marks clear next time.
  final String seenAsOf;

  /// Entries in this school year.
  List<PortfolioEntry> get thisYear => switch (schoolYear) {
    null => const [],
    final year =>
      entries
          .where(
            (entry) =>
                entry.occurredOn.compareTo(year.startsOn) >= 0 &&
                entry.occurredOn.compareTo(year.endsOn) <= 0,
          )
          .toList(),
  };

  /// Entries by month ("2026-12"), in the order given.
  List<(String, List<PortfolioEntry>)> get byMonth {
    final months = <String, List<PortfolioEntry>>{};
    for (final entry in entries) {
      (months[entry.occurredOn.substring(0, 7)] ??= []).add(entry);
    }
    return [for (final MapEntry(:key, :value) in months.entries) (key, value)];
  }
}

/// How many shared entries there are of each kind; kinds with none are left out.
/// The reader's own drafts and withdrawn entries are not counted.
List<(String, int)> countKinds(Iterable<PortfolioEntry> entries) {
  final counted = entries.where((entry) => entry.isCounted).toList();
  return [
    for (final kind in kindLabels.keys)
      if (counted.where((entry) => entry.kind == kind).length case final n
          when n > 0)
        (kind, n),
  ];
}

/// What the author wrote: the same fields in an entry and in an earlier version.
class EntryContent {
  const EntryContent({
    required this.kind,
    required this.context,
    required this.occurredOn,
    required this.title,
    required this.observation,
    required this.interpretation,
    required this.studentWords,
    required this.nextStep,
  });

  EntryContent.fromJson(Map<String, dynamic> json)
    : kind = json['kind'] as String,
      context = json['context'] as String,
      occurredOn = json['occurred_on'] as String,
      title = json['title'] as String,
      observation = json['observation'] as String,
      interpretation = json['interpretation'] as String?,
      studentWords = json['student_words'] as String?,
      nextStep = json['next_step'] as String?;

  final String kind;
  final String context;
  final String occurredOn;
  final String title;
  final String observation;
  final String? interpretation;
  final String? studentWords;
  final String? nextStep;
}

class PortfolioEntry extends EntryContent {
  PortfolioEntry.fromJson(super.json)
    : id = json['id'] as String,
      authorName = (json['author'] as Map<String, dynamic>)['name'] as String,
      authorRole = (json['author'] as Map<String, dynamic>)['role'] as String,
      isMine = json['is_mine'] as bool,
      revision = json['revision'] as int,
      revisedAt = json['revised_at'] as String?,
      revisionReason = json['revision_reason'] as String?,
      earlierVersions = json['earlier_versions'] as int,
      isNew = json['is_new'] as bool? ?? false,
      status = json['status'] as String?,
      wasShared = json['was_shared'] as bool? ?? false,
      audience = [
        for (final person in json['audience'] as List? ?? const [])
          (
            id: (person as Map<String, dynamic>)['id'] as String,
            name: person['name'] as String,
            role: person['role'] as String,
          ),
      ],
      withdrawnAt = json['withdrawn_at'] as String?,
      withdrawalReason = json['withdrawal_reason'] as String?,
      super.fromJson();

  final String id;
  final String authorName;
  final String authorRole;

  /// Written by the reader. Only then are status and audience given.
  final bool isMine;
  final int revision;
  final String? revisedAt;
  final String? revisionReason;

  /// Earlier shared versions the reader can open.
  final int earlierVersions;

  /// Shared or changed since the reader last looked.
  final bool isNew;

  /// draft, shared or withdrawn: for the reader's own entries only.
  final String? status;

  /// Shared at some time: changing it then needs a reason, and it can no
  /// longer be deleted.
  final bool wasShared;
  final List<({String id, String name, String role})> audience;
  final String? withdrawnAt;
  final String? withdrawalReason;

  bool get isCounted => status == null || status == 'shared';
}

/// GET /portfolio/entries/{id}/revisions: a version a change replaced.
class EntryVersion extends EntryContent {
  EntryVersion.fromJson(super.json)
    : revision = json['revision'] as int,
      reason = json['reason'] as String?,
      replacedAt = json['replaced_at'] as String,
      super.fromJson();

  final int revision;

  /// Why this version was made; null for the first.
  final String? reason;
  final String replacedAt;
}

/// Someone an entry can be shared with.
class CircleMember {
  CircleMember.fromJson(Map<String, dynamic> json)
    : id = json['id'] as String,
      name = json['name'] as String,
      role = json['role'] as String,
      detail = json['detail'] as String? ?? '';

  final String id;
  final String name;

  /// guardian or teacher
  final String role;

  /// The relationship, such as "Mother", or the subjects taught.
  final String detail;
}

/// The school's rule for sharing growth entries: who may be chosen, and who
/// is ticked in advance (none, family or everyone).
class SharingRule {
  SharingRule.fromJson(Map<String, dynamic> json)
    : guardians = json['guardians'] as bool,
      teachers = json['teachers'] as bool,
      preselect = json['preselect'] as String;

  final bool guardians;
  final bool teachers;
  final String preselect;

  bool get paused => !guardians && !teachers;

  bool allows(String role) => switch (role) {
    'guardian' => guardians,
    'teacher' => teachers,
    _ => false,
  };
}
