import 'package:material_ui/material_ui.dart';

import '../../app/scope.dart';
import '../../app/theme.dart';
import '../../core/widgets/panel.dart';
import '../../core/widgets/resource_page.dart';
import '../requests/my_requests_page.dart';
import '../requests/new_request_page.dart';
import '../requests/request.dart';
import 'child_profile.dart';

/// What the school records about a child (planning report v1.1, section 3,
/// Family: "Child profile"), as on the website. Read only: each fact opens a
/// correction request, so the school checks the change and the record keeps
/// its history.
class ChildProfilePage extends StatelessWidget {
  const ChildProfilePage({required this.childId, super.key});

  final String childId;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    return ResourcePage<ChildProfile>(
      path: '/my/children/$childId/profile',
      parse: ChildProfile.fromJson,
      notFound: i18n.t('parent.childNotLinked'),
      children: (context, data, reload) {
        final text = Theme.of(context).textTheme;
        final muted = text.bodyMedium!.copyWith(
          color: context.tokens('neutral-600'),
        );
        final child = (id: data.id, name: data.name);

        Future<void> ask(String about) async {
          await askSchool(
            context,
            child: child,
            topic: 'profile',
            about: about,
          );
          // A sent correction shows at the top.
          await reload();
        }

        Widget fact(String label, Widget value, {bool correctable = true}) =>
            _Fact(
              label: label,
              value: value,
              onAsk: correctable ? () => ask(label) : null,
            );
        Widget plain(String value) => Text(value, style: text.bodyLarge);

        return [
          Semantics(
            header: true,
            child: Text(
              '${i18n.t('childProfile.title')} · ${data.name}',
              style: text.headlineSmall,
            ),
          ),
          const SizedBox(height: 8),
          Text(i18n.t('childProfile.intro'), style: text.bodyMedium),
          const SizedBox(height: 16),
          if (data.openCorrections.isNotEmpty) ...[
            _OpenCorrections(data, child: child),
            const SizedBox(height: 16),
          ],
          Panel(
            children: [
              _Title(i18n.t('childProfile.record')),
              fact(i18n.t('childProfile.name'), plain(data.name)),
              fact(
                i18n.t('childProfile.studentNumber'),
                plain(data.studentNumber),
              ),
              fact(i18n.t('childProfile.dateOfBirth'), switch (data
                  .dateOfBirth) {
                final date? => plain(i18n.date(date)),
                null => Text(i18n.t('childProfile.notRecorded'), style: muted),
              }),
              fact(i18n.t('childProfile.class'), switch (data.section) {
                final section? => plain(section),
                null => Text(i18n.t('childProfile.noClass'), style: muted),
              }),
              fact(
                i18n.t('childProfile.status'),
                plain(
                  data.isActive
                      ? i18n.t('childProfile.enrolled')
                      : i18n.t('parent.noLongerEnrolled'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Panel(
            children: [
              _Title(i18n.t('childProfile.yourLink')),
              fact(
                i18n.t('childProfile.relationship'),
                plain(data.relationship.isEmpty ? '—' : data.relationship),
              ),
              if (data.verifiedOn case final date?)
                fact(
                  i18n.t('childProfile.verifiedOn'),
                  plain(i18n.date(date)),
                  correctable: false,
                ),
              if (data.expiresOn case final date?)
                fact(
                  i18n.t('childProfile.expiresOn'),
                  plain(i18n.date(date)),
                  correctable: false,
                ),
              const SizedBox(height: 8),
              Text(
                i18n.t('childProfile.othersNotShown'),
                style: text.bodySmall,
              ),
            ],
          ),
          const SizedBox(height: 16),
          Panel(
            children: [
              _Title(i18n.t('childProfile.teachers')),
              if (data.teachers.isEmpty)
                Text(i18n.t('childProfile.noTeachers'), style: muted)
              else
                for (final teacher in data.teachers)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Text.rich(
                      TextSpan(
                        children: [
                          TextSpan(
                            text: teacher.name,
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                          if (teacher.subjects.isNotEmpty)
                            TextSpan(text: ' · ${teacher.subjects}'),
                        ],
                      ),
                      style: text.bodyMedium,
                    ),
                  ),
            ],
          ),
          if (data.classes.length > 1) ...[
            const SizedBox(height: 16),
            Panel(
              children: [
                _Title(i18n.t('childProfile.classes')),
                for (final section in data.classes)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 2),
                    child: Text(section, style: text.bodyMedium),
                  ),
              ],
            ),
          ],
        ];
      },
    );
  }
}

class _Title extends StatelessWidget {
  const _Title(this.title);

  final String title;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 4),
    child: Semantics(
      header: true,
      child: Text(title, style: Theme.of(context).textTheme.titleMedium),
    ),
  );
}

/// A label, its value, and "Ask for a correction" under it: side by side
/// does not fit a phone with large letters.
class _Fact extends StatelessWidget {
  const _Fact({required this.label, required this.value, this.onAsk});

  final String label;
  final Widget value;
  final VoidCallback? onAsk;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 8),
      decoration: BoxDecoration(
        border: Border(top: BorderSide(color: context.tokens('neutral-100'))),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: text.bodySmall),
          value,
          if (onAsk case final onAsk?)
            TextButton(
              onPressed: onAsk,
              style: TextButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 0),
              ),
              child: Text(
                i18n.t('childProfile.ask'),
                semanticsLabel: i18n.t('childProfile.askAbout', {
                  'about': label,
                }),
              ),
            ),
        ],
      ),
    );
  }
}

/// Corrections this guardian already asked for, so they can see one is on
/// its way.
class _OpenCorrections extends StatelessWidget {
  const _OpenCorrections(this.profile, {required this.child});

  final ChildProfile profile;
  final RequestChild child;

  @override
  Widget build(BuildContext context) {
    final i18n = context.i18n;
    final text = Theme.of(context).textTheme;
    return Panel(
      highlighted: true,
      children: [
        _Title(i18n.t('childProfile.openCorrections')),
        for (final request in profile.openCorrections)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Tag(
                  i18n.t(requestStatusLabels[request.status] ?? request.status),
                ),
                const SizedBox(height: 4),
                Text(
                  '${i18n.t('childProfile.sentOn', {'date': i18n.date(request.submittedAt)})}: '
                  '${request.details}',
                  style: text.bodyMedium,
                ),
              ],
            ),
          ),
        const SizedBox(height: 4),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: TextButton(
            style: TextButton.styleFrom(
              padding: const EdgeInsets.symmetric(horizontal: 0),
            ),
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) =>
                    MyRequestsPage(children: [if (profile.isActive) child]),
              ),
            ),
            child: Text(i18n.t('childProfile.seeRequests')),
          ),
        ),
      ],
    );
  }
}
