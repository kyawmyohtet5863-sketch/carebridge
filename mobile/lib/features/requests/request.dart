const requestTypeLabels = {
  'correction': 'familyRequest.type.correction',
  'conversation': 'familyRequest.type.conversation',
};

const requestTopicLabels = {
  'profile': 'familyRequest.topic.profile',
  'attendance': 'familyRequest.topic.attendance',
  'report': 'familyRequest.topic.report',
  'support': 'familyRequest.topic.support',
  'other': 'familyRequest.topic.other',
};

const requestStatusLabels = {
  'submitted': 'familyRequest.status.submitted',
  'in_progress': 'familyRequest.status.in_progress',
  'resolved': 'familyRequest.status.resolved',
  'withdrawn': 'familyRequest.status.withdrawn',
};

const requestOutcomeLabels = {
  'corrected': 'familyRequest.outcome.corrected',
  'arranged': 'familyRequest.outcome.arranged',
  'declined': 'familyRequest.outcome.declined',
};

/// A child a request can be about.
typedef RequestChild = ({String id, String name});

/// GET /my/requests?page=N: the guardian's requests, newest first, 25 a page.
class MyRequests {
  const MyRequests({
    required this.requests,
    required this.page,
    required this.pages,
    required this.total,
    required this.seenAsOf,
  });

  factory MyRequests.fromJson(Object? answer) {
    final json = answer! as Map<String, dynamic>;
    final meta = json['meta'] as Map<String, dynamic>? ?? const {};
    return MyRequests(
      requests: [
        for (final request in json['data'] as List)
          FamilyRequest.fromJson(request as Map<String, dynamic>),
      ],
      page: meta['current_page'] as int? ?? 1,
      pages: meta['last_page'] as int? ?? 1,
      total: meta['total'] as int? ?? 0,
      seenAsOf: json['seen_as_of'] as String?,
    );
  }

  final List<FamilyRequest> requests;
  final int page;
  final int pages;
  final int total;

  /// Sent back with POST /seen once the first page is shown.
  final String? seenAsOf;
}

class FamilyRequest {
  FamilyRequest.fromJson(Map<String, dynamic> json)
    : id = json['id'] as String,
      childName = (json['student'] as Map<String, dynamic>)['name'] as String,
      type = json['type'] as String,
      topic = json['topic'] as String,
      relatedOn = json['related_on'] as String?,
      details = json['details'] as String,
      status = json['status'] as String,
      submittedAt = json['submitted_at'] as String,
      owner = json['owner'] as String?,
      outcome = json['outcome'] as String?,
      response = json['response'] as String?,
      resolvedAt = json['resolved_at'] as String?,
      isNew = json['is_new'] as bool? ?? false;

  final String id;
  final String childName;

  /// correction or conversation
  final String type;
  final String topic;

  /// The day it is about, if the guardian gave one.
  final String? relatedOn;
  final String details;
  final String status;
  final String submittedAt;

  /// Who at the school handles or answered it.
  final String? owner;
  final String? outcome;
  final String? response;
  final String? resolvedAt;

  /// Answered since the guardian last looked.
  final bool isNew;

  bool get isOpen => status == 'submitted' || status == 'in_progress';
}
