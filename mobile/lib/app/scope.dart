import 'package:flutter/widgets.dart';

import '../core/auth/session.dart';
import '../core/i18n/i18n.dart';

/// Gives every page the session, and redraws them when it changes.
class SessionScope extends InheritedNotifier<Session> {
  const SessionScope({
    required Session session,
    required super.child,
    super.key,
  }) : super(notifier: session);

  static Session of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<SessionScope>()!.notifier!;
}

extension SessionContext on BuildContext {
  Session get session => SessionScope.of(this);
  I18n get i18n => I18n(session.locale);
}
