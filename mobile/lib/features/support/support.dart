const goalStatusLabels = {
  'proposed': 'support.status.proposed',
  'agreed': 'support.status.agreed',
  'active': 'support.status.active',
  'reviewed': 'support.status.reviewed',
  'completed': 'support.status.completed',
  'closed': 'support.status.closed',
};

/// Events whose text needs nothing more than their type.
const eventLabels = {
  'proposed': 'support.event.proposed',
  'agreed': 'support.event.agreed',
  'commented': 'support.event.commented',
  'started': 'support.event.started',
  'reviewed': 'support.event.reviewed',
  'completed': 'support.event.completed',
  'closed': 'support.event.closed',
};

/// GET /support/students/{id}: a child's support goals, open goals first.
class ChildSupport {
  const ChildSupport({required this.childName, required this.goals});

  factory ChildSupport.fromJson(Object? data) {
    final json = data! as Map<String, dynamic>;
    return ChildSupport(
      childName: (json['student'] as Map<String, dynamic>)['name'] as String,
      goals: [
        for (final goal in json['goals'] as List)
          SupportGoal.fromJson(goal as Map<String, dynamic>),
      ],
    );
  }

  final String childName;
  final List<SupportGoal> goals;
}

typedef Person = ({String name, String role});

Person? _person(Object? json) => switch (json) {
  {'name': final String name, 'role': final String role} => (
    name: name,
    role: role,
  ),
  _ => null,
};

class SupportGoal {
  SupportGoal.fromJson(Map<String, dynamic> json)
    : id = json['id'] as String,
      title = json['title'] as String,
      studentPreference = json['student_preference'] as String?,
      action = json['action'] as String,
      responsible = _person(json['responsible']),
      followUpOn = json['follow_up_on'] as String,
      followUpDue = json['follow_up_due'] as bool,
      pastFollowUp = json['past_follow_up'] as bool,
      status = json['status'] as String,
      revision = json['revision'] as int,
      proposedBy = _person(json['proposed_by']),
      canAgree = (json['can'] as Map<String, dynamic>)['agree'] == true,
      canComment = (json['can'] as Map<String, dynamic>)['comment'] == true,
      events = [
        for (final event in json['events'] as List)
          GoalEvent.fromJson(event as Map<String, dynamic>),
      ];

  final String id;
  final String title;
  final String? studentPreference;
  final String action;
  final Person? responsible;
  final String followUpOn;

  /// In progress and past its follow-up date: waiting for a review.
  final bool followUpDue;

  /// Agreed, not finished, and the follow-up date has passed.
  final bool pastFollowUp;
  final String status;

  /// The version on the screen: agreeing names it, so nobody agrees to a
  /// change they have not read.
  final int revision;
  final Person? proposedBy;

  /// What the guardian may do now; the server checks again. The other steps
  /// are for teachers.
  final bool canAgree;
  final bool canComment;

  /// Oldest first.
  final List<GoalEvent> events;
}

/// One step on a goal's timeline.
class GoalEvent {
  GoalEvent.fromJson(Map<String, dynamic> json)
    : type = json['type'] as String,
      by = _person(json['by']),
      at = json['at'] as String,
      body = json['body'] as String?,
      continuedUntil = switch (json['details']) {
        {'follow_up_on': {'to': final String to}} => to,
        _ => null,
      },
      actionBefore = switch (json['details']) {
        {'before': {'action': final String action}} => action,
        _ => null,
      },
      revision = json['revision'] as int;

  final String type;
  final Person? by;
  final String at;
  final String? body;

  /// continued: the new follow-up date.
  final String? continuedUntil;

  /// revised: the action as it was before.
  final String? actionBefore;
  final int revision;
}
