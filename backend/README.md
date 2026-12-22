# CareBridge Laravel Backend

This directory will contain the Laravel REST API. PHP and Composer are required to generate the application.

From the repository root, initialize Laravel into a temporary directory, then move the generated project contents into `backend/` without overwriting this architecture documentation. Alternatively, create the Laravel project before cloning this repository and copy the repository files into it.

Required packages and capabilities:

- Laravel Sanctum
- PostgreSQL driver
- OpenAPI/Swagger generation
- PHPUnit or Pest
- Static analysis and code formatting

## Running locally

Requires PHP 8.4.1 or newer (with `pdo_pgsql`), Composer, and the PostgreSQL container from the root `docker-compose.yml`.

```bash
cp .env.example .env
composer install
php artisan key:generate
docker compose up -d database   # from the repository root
docker compose up -d pdf        # PDF service for report exports (optional)
php artisan migrate --seed      # creates tables and synthetic demo data
php artisan serve               # http://localhost:8000
php artisan test                # runs on in-memory SQLite, no database needed
```

### Starting a real school

With `APP_ENV=production` no demo data is ever loaded. Create the tables, then the first Main Admin ([CreateFirstMainAdmin](app/Console/Commands/CreateFirstMainAdmin.php)):

```bash
php artisan migrate --force
php artisan carebridge:first-main-admin   # asks for the name and email, shows a temporary password once
```

They choose their own password at the first sign-in, then set the time zone and add a second Main Admin in the app. The command refuses once the school has a Main Admin.

On the real server, also set `APP_DEBUG=false` (error answers then show no code or settings), `LOG_LEVEL=warning`, `CORS_ALLOWED_ORIGINS` to the website's own address, and serve everything over https only. Run `composer audit` before each update. Set up the nightly backup from [Backup and restore](../docs/BACKUP_AND_RESTORE.md) before the first real data goes in.

### Security on every answer

- **Password guessing** ([PasswordGuessing](app/Services/PasswordGuessing.php)): besides 10 sign-ins a minute per internet address, an account refuses every password, also the right one, after 5 wrong ones from one address or 20 from anywhere within 15 minutes (`auth.locked`). Unknown emails count the same, and every failed sign-in hashes a password, so neither the answer nor its time shows which emails have an account. A new password from the school lifts the block from elsewhere.
- **Browser rules** ([SecurityHeaders](app/Http/Middleware/SecurityHeaders.php)): every answer, also an error, forbids running anything in it and showing it in a frame, sends no referrer, and over https tells the browser to keep using https. Answers about people are not cached (`no-store`); only the published logo is.

Demo accounts (local only, password `password`):

| Account | Role | Can do |
| --- | --- | --- |
| `admin@carebridge.test` | Main Admin | Everything |
| `office.7a@carebridge.test` | Sub-admin | Students, attendance, and guardian link verification in **Grade 7 A only** (not 7 B) |
| `math.teacher@carebridge.test` | Teacher | Mathematics in Grade 7 A and Grade 8 A |
| `english.teacher@carebridge.test` | Teacher | English in Grade 7 A |
| `guardian.one@carebridge.test` | Guardian | Demo Student One and Three |
| `guardian.two@carebridge.test` | Guardian | Demo Student Two |
| `guardian.three@carebridge.test` | Guardian | No children yet: link requests waiting for S-0002 (7 A) and S-0004 (7 B) |

Guardian One also has a waiting request for `S-0099`, which matches no student.

## Roles and access

Four roles ([planning report v1.1](../docs/PANELS_AND_PERMISSIONS_PLAN.md), section 4): `main_admin`, `sub_admin`, `teacher`, `guardian`. In the table below, **Administrator** means the Main Admin, or a Sub-admin holding the capability for that section ([AccessService](app/Services/AccessService.php)).

| Capability | Scope | Allows |
| --- | --- | --- |
| `settings.academic` | Whole school only | Create, change, delete years, classes, sections, subjects, exam periods |
| `students.manage` | Section or school | Students list, create, edit, enroll, delete (only students currently in the section) |
| `guardian_links.verify` | Section or school | Approve or reject family link requests, link directly, remove links, read guardian contact details and link history |
| `assignments.manage` | Section or school | Teacher assignments; the teacher list; the weekly timetable; who covers an absent teacher's lessons. Recording the absence itself needs the whole school |
| `attendance.record` | Section or school | Attendance registers for the last few days, and fixing an entry on the day it was saved. Earlier entries are `locked` |
| `attendance.correct` | Section or school | Attendance registers for any date in the year, and correcting earlier entries with a reason (includes `attendance.record`) |
| `assessments.edit` | Section or school | Marks and comments; submitting reports |
| `reports.review` | Section or school | Reading reports; returning them |
| `reports.publish` | Section or school | Reading reports; publishing them |
| `reports.export` | Section or school | Downloading PDFs of published reports they may already read (gives no access by itself) |
| `requests.manage` | Section or school | Reading and answering family requests |
| `support.manage` | Section or school | Reading support goals and their timelines (support oversight, read only) |
| `audit.read` | Whole school only | Reading the change history for the school setup and reports (not accounts, access or family links) |
| `settings.language` | Whole school only | Changing the school's default language |
| `branding.edit` | Whole school only | Editing the branding draft: name, logo, colours |
| `branding.publish` | Whole school only | Publishing the branding draft |

- A Main Admin holds every capability for the whole school. Teacher, guardian and Sub-admin accounts, and grants are **Main Admin only**.
- Any administrator may read the school structure (years, classes, sections, subjects, exam periods).
- Grants record who gave them, why, and an optional expiry. Revoking keeps the grant as history with who and why. Both are audited.
- Grants are checked on every request: a revocation, expiry, or deactivation applies on the next request. Clients get the current access in `GET /me` (`access`) for their menus only.
- A Sub-admin can never grant or revoke anything, for themselves or anyone else.

## Current API

| Method | Path | Auth |
| --- | --- | --- |
| POST | `/api/v1/auth/login` | Public, rate limited |
| POST | `/api/v1/auth/logout` | Bearer token |
| GET | `/api/v1/me` | Bearer token (includes `locale` and `theme`, the account's choices or null, and `school_locale`) |
| PATCH | `/api/v1/me` | Bearer token (`{ locale?: "en" \| "my" \| null, theme?: "light" \| "dark" \| null }`; null follows the school default language, or the device's light or dark setting) |
| PUT | `/api/v1/me/password` | Bearer token (`{ current_password, password, password_confirmation }`; 5 per minute) |
| GET | `/api/v1/me/sessions` | Bearer token (the account's signed-in devices) |
| DELETE | `/api/v1/me/sessions`, `/api/v1/me/sessions/{id}` | Bearer token (sign out all other devices, or one) |
| GET | `/api/v1/school` | Public (`default_locale`, the available languages, `timezone`, and the published `branding`) |
| GET | `/api/v1/school/logo/{hash}` | Public (a logo that is or was published; PNG) |
| PATCH | `/api/v1/school` | Main Admin, or Sub-admin with `settings.language` (`{ default_locale }`) |
| GET | `/api/v1/branding` | `branding.edit` or `branding.publish` (the draft with its preview and problems, and the last 20 versions) |
| PUT | `/api/v1/branding/draft` | `branding.edit` (`{ revision, name, primary_color, accent_color }`; `null` is the CareBridge default) |
| POST, DELETE | `/api/v1/branding/draft/logo` | `branding.edit` (POST is multipart: `revision`, `logo`; 20 per minute) |
| POST | `/api/v1/branding/draft/restore` | `branding.edit` (`{ revision, version }`; version 0 is the CareBridge default) |
| POST | `/api/v1/branding/publish` | `branding.publish` (`{ revision }`) |
| GET | `/api/v1/overview` | Administrator (what is waiting for them, within their own access: lessons of absent teachers without cover, pending guardian links, new and own family requests, support goals past their follow-up date (with the earliest date), submitted reports per section and period; counts and the oldest waiting time only, and null for what they cannot handle) |
| GET | `/api/v1/calendar` | Administrator (`weekly_days_off` as ISO weekdays, 1 = Monday, and `closures`) |
| PUT | `/api/v1/calendar/weekly-days-off` | `settings.academic` (`{ days }`; at least one school day a week) |
| POST | `/api/v1/calendar/closures` | `settings.academic` (`{ name, starts_on, ends_on }`; one year at most, no overlap) |
| DELETE | `/api/v1/calendar/closures/{id}` | `settings.academic` |
| GET, POST | `/api/v1/academic-years` | Administrator |
| GET, PUT, DELETE | `/api/v1/academic-years/{id}` | Administrator |
| GET, POST | `/api/v1/classes` | Administrator |
| GET, PUT, DELETE | `/api/v1/classes/{id}` | Administrator |
| GET, POST | `/api/v1/sections?academic_year_id=&class_id=` | Administrator |
| GET, PUT, DELETE | `/api/v1/sections/{id}` | Administrator |
| GET, POST | `/api/v1/subjects` | Administrator |
| GET, PUT, DELETE | `/api/v1/subjects/{id}` | Administrator |
| GET | `/api/v1/exam-periods?academic_year_id=`, `/api/v1/exam-periods/{id}` | Administrator or teacher |
| POST, PUT, DELETE | `/api/v1/exam-periods`, `/api/v1/exam-periods/{id}` | Administrator |
| GET, PUT | `/api/v1/exam-periods/{id}/grade-bands` | `settings.academic` (`{ bands: [{ grade, min_percent, meaning? }] }`; an empty list removes them) |
| GET, POST | `/api/v1/students?q=&section_id=&is_active=&page=&per_page=` | Administrator |
| GET, PATCH, DELETE | `/api/v1/students/{uuid}` | Administrator |
| GET, POST | `/api/v1/enrollment-moves?from_section_id=&to_section_id=` | `students.manage` for both sections ([EnrollmentMoveController](app/Http/Controllers/Api/V1/EnrollmentMoveController.php)). GET: the from section's active students and their class in the target year, if any. POST `{ from_section_id, to_section_id, students: [uuid] }` (up to 200): enrols them in the target section for its year, keeping earlier enrollments; a student already in another section that year is moved. Returns `enrolled`, `moved`, `unchanged` and the new preview. A student not in the from section is `422` `enrollment_move_student_not_in_section` |
| GET | `/api/v1/students/{uuid}/guardian-links` | Verifier (every link, including removed and expired ones) |
| POST | `/api/v1/students/{uuid}/guardians` | Verifier (`{ guardian_id, relationship?, verification_method, reason, expires_at? }`) |
| POST | `/api/v1/students/{uuid}/guardians/{guardian-uuid}/revoke` | Verifier (`{ reason }`) |
| GET | `/api/v1/link-requests?status=pending\|approved\|rejected\|withdrawn\|all` | Verifier (pending: oldest first) |
| GET | `/api/v1/link-requests/{uuid}` | Verifier |
| GET | `/api/v1/link-requests/{uuid}/lookup?student_number=` | Verifier (find the right student when the number did not match) |
| POST | `/api/v1/link-requests/{uuid}/approve` | Verifier (`{ student_id?, verification_method, evidence_note?, reason, relationship?, expires_at? }`) |
| POST | `/api/v1/link-requests/{uuid}/reject` | Verifier (`{ reason }`) |
| GET, POST | `/api/v1/teachers?q=` | Administrator |
| GET, PATCH, DELETE | `/api/v1/teachers/{uuid}` | Administrator |
| GET, POST | `/api/v1/guardians?q=&page=&per_page=` | Main Admin |
| GET, PATCH, DELETE | `/api/v1/guardians/{uuid}` | Main Admin |
| GET, POST | `/api/v1/teacher-assignments?teacher_id=&section_id=&academic_year_id=` | Administrator |
| GET, PATCH, DELETE | `/api/v1/teacher-assignments/{id}` | Administrator (PATCH only changes `is_active`; DELETE answers `409` while the assignment is in the timetable) |
| GET | `/api/v1/lesson-periods` | Administrator (the school's lesson times, in order) |
| POST, PUT, DELETE | `/api/v1/lesson-periods`, `/api/v1/lesson-periods/{id}` | `settings.academic` (`{ name, starts_at: "08:00", ends_at: "08:45" }`; no overlap; DELETE answers `409` while lessons or covers use it) |
| GET | `/api/v1/timetable/sections/{id}` | `assignments.manage` for the section (its week, and the assignments that can be planned in it) |
| PUT | `/api/v1/timetable/sections/{id}/slot` | `assignments.manage` for the section (`{ weekday: 1-7, lesson_period_id, assignment_id, seen_assignment_id }`; `assignment_id: null` empties the slot; `409` if the slot no longer holds `seen_assignment_id`) |
| GET | `/api/v1/timetable/teachers/{uuid}` | `assignments.manage` (the teacher's week in the year in effect; only lessons in sections this administrator looks after, `limited: true` when that is not the whole school) |
| GET | `/api/v1/timetable/day?date=` | `assignments.manage` (who teaches on a date, today by default; same limit; `day_off` as in the register; a lesson whose teacher is away has `away: { absence_id, cover, cancelled }`) |
| GET | `/api/v1/teacher-absences?when=current\|past&page=` | `assignments.manage` (25 a page, with how many lessons are covered; with it for some sections only: absences of teachers with lessons there, without the `note`) |
| POST | `/api/v1/teacher-absences` | `assignments.manage`, whole school (`{ teacher_id, starts_on, ends_on, note? }`) |
| GET | `/api/v1/teacher-absences/{id}` | `assignments.manage` (the lessons to cover, each with its cover and the teachers who are `free`) |
| PATCH, DELETE | `/api/v1/teacher-absences/{id}` | `assignments.manage`, whole school (PATCH `{ ends_on }` only) |
| PUT | `/api/v1/teacher-absences/{id}/cover` | `assignments.manage` for the section (`{ date, section_id, lesson_period_id, teacher_id, cancelled?, seen_teacher_id, seen_cancelled? }`; `teacher_id: null` for undecided, or with `cancelled: true` the lesson is cancelled; `409` if it is no longer as `seen_...`) |
| GET, POST | `/api/v1/assignment-copies?from_section_id=&to_section_id=` | `assignments.manage` for both sections ([AssignmentCopyController](app/Http/Controllers/Api/V1/AssignmentCopyController.php)). GET: the from section's active assignments, each `new`, `exists` (already in the target section, active or not) or `teacher_inactive`. POST `{ from_section_id, to_section_id }`: creates the `new` ones (audited) and returns `created` with the new preview |
| GET | `/api/v1/audit-log?category=all\|accounts\|families\|school\|reports&page=` | Main Admin, every category; a Sub-admin with `audit.read`, `school` and `reports` only (`403` for another category; `meta.categories` lists what the reader may read). Governance events, newest first, 25 a page: who, what, which record, values before and after. Leaves out portfolio entries, which are private to their author, and attendance, marks, comments, family requests and support goals, which have their own history; and addresses and browsers) |
| GET, PUT | `/api/v1/school/timezone` | Main Admin (`{ timezone }`; GET lists every timezone with its time now) |
| GET, PUT | `/api/v1/publication-policy` | Main Admin (`{ allows_own_reports, reason }`: may someone publish a report they prepared themselves? Every change is kept) |
| GET, PUT | `/api/v1/portfolio-policy` | Main Admin (`{ share_with_guardians, share_with_teachers, preselect: none\|family\|everyone, reason }`: whom growth entries may be shared with from now on, and who is ticked in advance. Every change is kept) |
| GET | `/api/v1/access/capabilities` | Main Admin |
| POST | `/api/v1/accounts/{uuid}/password-reset` | Main Admin (`{ reason }`: returns a temporary `password`, this once, for a teacher, guardian or Sub-admin who cannot sign in; 20 per minute) |
| GET, POST | `/api/v1/main-admins` | Main Admin (POST `{ name, email, password, reason, current_password }`) |
| PATCH | `/api/v1/main-admins/{uuid}` | Main Admin, not for themselves (`{ is_active, reason, current_password }`) |
| POST | `/api/v1/main-admins/{uuid}/password-reset` | Main Admin, not for themselves (`{ reason, current_password }`: a temporary password, as for other accounts) |
| GET, POST | `/api/v1/sub-admins` | Main Admin |
| PATCH | `/api/v1/sub-admins/{uuid}` | Main Admin (deactivating signs them out) |
| GET, POST | `/api/v1/sub-admins/{uuid}/grants` | Main Admin (`{ capability, section_id, expires_at?, reason }`) |
| POST | `/api/v1/access-grants/{id}/revoke` | Main Admin (`{ reason }`) |
| GET | `/api/v1/my/assignments` | Teacher (own active assignments in the year in effect, with student counts. The year in effect is the one marked current, or else the latest year that has started ([AcademicYear::inEffect](app/Models/AcademicYear.php)); Today uses the same sections, so next year's classes appear once that year is made current) |
| GET | `/api/v1/my/timetable` | Teacher (own lessons each week in the year in effect, from active assignments; `today` is the ISO weekday at school; `covers`: the lessons they cover from today on; `absences`: the days they are recorded as away) |
| GET | `/api/v1/my/today` | Teacher (`covers`: lessons they take for absent colleagues today. Unfinished work in their own classes: school days in their correction window with students not marked, students with no mark in their subject for the current exam period (the latest that has started), reports returned for correction, and drafts ready to submit; `day_off` for today. Counts only) |
| GET | `/api/v1/my/students` | Teacher (the students in the sections they teach now, by section, with how many verified family members each has) |
| GET | `/api/v1/my/family-requests?status=open\|resolved`, `/api/v1/my/family-requests/{uuid}` | Teacher (requests handed to them for students they still teach; waiting ones oldest first; `404` for any other) |
| POST | `/api/v1/my/family-requests/{uuid}/resolve`, `/api/v1/my/family-requests/{uuid}/hand-back` | Teacher the request was handed to (hand back: unanswered, back to Waiting with no owner) |
| GET | `/api/v1/my/students/{uuid}` | Teacher of the student's section (the subjects they teach the student, verified family with relationship and date verified, the student's teachers, this month's attendance counts, open support goals, and growth entries by and shared with them. No dates of birth or contact details; `404` for other students) |
| GET | `/api/v1/attendance?section_id=&date=` | Administrator, or teacher assigned to the section, or covering a lesson there today (today's register only; the same for saving and history) (`day_off`: why there is no school that day, or null; `today`: the school's own date, and no attendance is taken after it) |
| POST | `/api/v1/attendance/bulk` | Administrator, or teacher assigned to the section |
| GET | `/api/v1/attendance/history?section_id=&date=&student_id=` | Administrator, or teacher assigned to the section |
| GET | `/api/v1/attendance/summary?section_id=&from=&to=` | Administrator, or teacher assigned to the section |
| GET | `/api/v1/results?section_id=&subject_id=&exam_period_id=` | Administrator, or teacher assigned to the section and subject |
| POST | `/api/v1/results/bulk` | Administrator, or teacher assigned to the section and subject |
| GET | `/api/v1/results/history?section_id=&subject_id=&exam_period_id=&student_id=` | Administrator, or teacher assigned to the section and subject |
| GET | `/api/v1/monthly-reports?section_id=&exam_period_id=` | Administrator, or teacher assigned to the section |
| GET | `/api/v1/monthly-reports/{uuid}` | Administrator, or teacher assigned to the report's section |
| PUT | `/api/v1/monthly-reports/{uuid}/comment` | Administrator, or teacher assigned to the report's section |
| POST | `/api/v1/monthly-reports/{uuid}/submit` | Administrator, or teacher assigned to the report's section |
| POST | `/api/v1/monthly-reports/{uuid}/return`, `.../publish` | Administrator |
| GET | `/api/v1/monthly-reports/{uuid}/pdf?revision=&lang=` | Teacher who may see the report, or administrator who may see it and has `reports.export` (published versions only) |
| POST | `/api/v1/monthly-reports/{uuid}/reopen` | Administrator with `reports.review` (`{ reason }`; a published report, for correction; an archived one by the Main Admin only) |
| GET | `/api/v1/my/children` | Guardian (own verified children; each with its agreed next steps, the number of proposed support goals waiting for this guardian's answer, and what is new: `new_entries` (growth entries shared with or changed for them since they last opened the child's portfolio; 0 for a child no longer enrolled) and `new_answers` (answers to their requests about the child since they last opened their requests)) |
| GET, POST | `/api/v1/my/link-requests` | Guardian (`{ student_number, student_name, date_of_birth?, relationship, note? }`; 10 per minute) |
| POST | `/api/v1/my/link-requests/{uuid}/withdraw` | Guardian (own pending request) |
| GET | `/api/v1/my/children/{uuid}/reports` | Guardian (published reports only, each with its `academic_year` and, from the latest published version, `subjects`: `code`, `name`, `mark`, `not_assessed`, `max_mark`, for the marks chart) |
| GET | `/api/v1/my/children/{uuid}/reports/{report-uuid}?revision=` | Guardian (the latest published snapshot, or an earlier one) |
| GET | `/api/v1/my/children/{uuid}/reports/{report-uuid}/pdf?revision=&lang=` | Guardian (that version as a PDF) |
| POST | `/api/v1/my/children/{uuid}/reports/{report-uuid}/receipt` | Guardian (`{ revision }`: confirm receiving the latest version) |
| GET | `/api/v1/my/children/{uuid}/timetable?week=this\|next` | Guardian (their child's current class's lessons, day by day: subject, teacher, `cover_teacher`, `cancelled`; `section: null` for a child who is in no class or has left) |
| GET | `/api/v1/my/children/{uuid}/attendance?month=YYYY-MM` | Guardian (day-by-day status, no teacher remarks) |
| GET | `/api/v1/my/children/{uuid}/profile` | Guardian ([ChildProfileController](app/Http/Controllers/Api/V1/ChildProfileController.php): name, student number, date of birth, enrolled or not, current class and every earlier one; this guardian's own link (relationship, date verified, end date); teachers this year by name and subjects; this guardian's open profile corrections) |
| GET | `/api/v1/my/requests` | Guardian (own requests, for children linked now; `is_new` on answers since they last looked, and `seen_as_of`) |
| POST | `/api/v1/my/children/{uuid}/requests` | Guardian (`{ type, topic, details, related_on? }`; 10 per minute) |
| POST | `/api/v1/my/requests/{uuid}/withdraw` | Guardian (own open request) |
| GET | `/api/v1/family-requests?status=`, `/api/v1/family-requests/{uuid}` | Administrator with `requests.manage` |
| POST | `/api/v1/family-requests/{uuid}/take` | Administrator with `requests.manage` (`{ take_over? }`) |
| POST | `/api/v1/family-requests/{uuid}/resolve` | The request's owner (`{ outcome, response }`) |
| POST | `/api/v1/family-requests/{uuid}/assign` | Administrator with `requests.manage` (`{ teacher }`: a teacher who teaches the student now, else `422` `family_request_teacher_not_allowed`; the detail view lists them as `teachers`) |
| GET | `/api/v1/portfolio/students` | Teacher or guardian (students they may write about, each with `new_entries`: entries shared with them since they last opened that portfolio) |
| GET | `/api/v1/portfolio/students/{uuid}` | Teacher or guardian in the student's circle (entries they may read, and who an entry can be shared with; `is_new` on entries shared or changed since they last looked, never on their own, `seen_as_of`, and `school_year`: the current year's name and dates, or `null`) |
| POST | `/api/v1/seen` | Teacher or guardian (`{ topic: requests\|portfolio, student?, as_of }`: they have looked at the list as it was at `as_of`, its `seen_as_of`, so what arrived meanwhile stays new. The marker never moves back or past now ([SeenMarkers](app/Services/SeenMarkers.php)). `requests` is for guardians only (`403`); `portfolio` needs the student's circle (`404`)) |
| POST | `/api/v1/portfolio/students/{uuid}/entries` | Teacher or guardian in the student's circle (a new private draft) |
| PATCH, DELETE | `/api/v1/portfolio/entries/{uuid}` | The author (`reason` needed once shared; only never-shared drafts can be deleted) |
| POST | `/api/v1/portfolio/entries/{uuid}/share` | The author (`{ audience: [user uuids], student_agreed: true }`) |
| POST | `/api/v1/portfolio/entries/{uuid}/withdraw` | The author (`{ reason? }`) |
| GET | `/api/v1/portfolio/entries/{uuid}/revisions` | Anyone who may read the entry now (its earlier shared versions, newest first, each with why it was made and when it was replaced; `404` otherwise) |
| GET | `/api/v1/support/students/{uuid}` | Teacher or guardian in the student's circle (goals with their timelines, `can` flags per goal) |
| POST | `/api/v1/support/students/{uuid}/goals` | Teacher in the circle (`{ title, student_preference?, action, responsible, follow_up_on }`) |
| POST | `/api/v1/support/goals/{uuid}/agree` | Guardian in the circle (`{ revision, note? }`), or teacher recording an agreement given in person (`note` required) |
| POST | `/api/v1/support/goals/{uuid}/comment` | Anyone in the circle (`{ body }`) |
| POST | `/api/v1/support/goals/{uuid}/start`, `.../review`, `.../continue`, `.../complete`, `.../revise`, `.../close` | Teacher in the circle (see below) |
| GET | `/api/v1/support-goals?show=past_follow_up\|open\|finished&section_id=&page=` | Administrator with `support.manage` (read only, 25 a page; past follow-up and open: earliest follow-up date first; finished: most recently finished first) |
| GET | `/api/v1/support-goals/{uuid}` | Administrator with `support.manage` (the goal with its timeline and the student's circle; every `can` is false) |

Rules:

- Students, teachers, and guardians are addressed by UUID. Teacher and guardian ids are their account's `public_id`.
- Students and guardians are paginated (`data`, `links`, `meta`); 25 per page by default, up to 100.
- `section_id` on a student enrolls them in that section for the section's academic year (one enrollment per student per year).
- A student's **current section** ([Student::currentEnrollment](app/Models/Student.php)) is their enrollment in the year marked current (`is_current`), or else their latest year that does not start after it; with no year marked current, their latest year that has started (school time). It decides the circle, scoped administrator access, the class families see and which reports apply. Next year's sections can be filled in advance: they give nobody access until that year is marked current. Enrollments in a year that starts later than the current one are never current; a student enrolled only in such a year has no current section. `enrollments.year_starts_on` copies the year's start date for this and follows changes to it.
- Students, and teachers, with academic history cannot be deleted (`409`); deactivate them with `is_active: false`.
- Every account changes its own password with its current one. That signs out all its other devices and is audited as `user.password_changed`, without values.
- A session is a Sanctum token, named by the client when signing in (`device_name`). No address or location is kept. Signing out other devices is audited as `user.sessions_revoked`. A sign-in ends by itself after 2 hours without use and 12 hours at most, or with `remember` ("Keep me signed in", for the person's own device) after 30 and 90 days ([config/sign_in.php](config/sign_in.php), [SignInLimit](app/Services/SignInLimit.php)). The server checks this on every request. `auth/login` and `GET /me` return `session.idle_minutes`, so the web app can also close a page left open.
- A Main Admin replaces a forgotten password with a temporary one ([PasswordResetController](app/Http/Controllers/Api/V1/PasswordResetController.php)). The server makes it and returns it once; it is never stored readable. The reason (how the person was checked) is audited as `user.password_reset`, without the password. The account must be active (`409`), and a Main Admin's account is not found here (`404`): another Main Admin does that under `main-admins`. `PATCH` on an account refuses `password`.
- An administrator types the first password of a new account, so `must_change_password` starts as true there too. Accounts made before this rule keep their password.
- A school can have several Main Admins, and never none ([MainAdminController](app/Http/Controllers/Api/V1/MainAdminController.php)). Nobody changes their own account there (`409`), and changes are made one at a time, so two Main Admins cannot deactivate each other at once. Every change needs a reason, audited under `user.main_admin_*`, and the caller's own password (`current_password`), with the same limit of 5 a minute as changing one's password.
- Until the person has chosen their own password, `must_change_password` is true in `GET /me` and every route answers `403` `password_change_required`, except `GET` and `PATCH /me`, `PUT /me/password` and signing out ([EnsureOwnPassword](app/Http/Middleware/EnsureOwnPassword.php)).
- Deactivating an account or resetting its password deletes its tokens. Tokens of inactive users are also rejected on every request ([AppServiceProvider](app/Providers/AppServiceProvider.php)).
- Account emails are stored in lower case. Passwords need at least 8 characters.
- A malformed UUID in a URL returns `404` (route patterns in [AppServiceProvider](app/Providers/AppServiceProvider.php)).

Attendance rules ([AttendanceService](app/Services/AttendanceService.php)):

- A teacher with any active assignment in a section may take its attendance; administrators with `attendance.record` or `attendance.correct` for it may too.
- A teacher covering a lesson may read and save that class's register on that day only, while it is today (see absence and cover).
- A bulk save is all or nothing: one student who is not enrolled in the section rejects the whole register.
- Dates must be inside the section's academic year and not in the future.
- Teachers may record or correct only the last `ATTENDANCE_CORRECTION_DAYS` days (default 7); administrators with `attendance.correct` any date in the year.
- With only `attendance.record`, the same recent days can be recorded, but what was saved on an earlier day cannot be changed (`422` with code `attendance_correction_not_allowed`; such rows have `locked: true`).
- No attendance is taken on a weekly day off or during a closure (`not_a_school_day`), so a holiday never looks like a missing register or an absence. Saturday and Sunday are days off by default. Attendance already recorded on a day that later becomes a day off stays, and can no longer be changed. Calendar changes are audited.
- "Today" follows the school's timezone ([SchoolClock](app/Services/SchoolClock.php)), which the Main Admin sets in the app. `SCHOOL_TIMEZONE` is only the value a new database starts with (default `UTC`). **Set it to the school's timezone**, for example `Asia/Yangon`.
- Moments are stored in UTC and shown in the school's timezone, on screen and in PDFs. Changing the timezone changes no stored record and is audited. An `expires_at` sent without a timezone means the school's time, so "until 31 December" ends with that day at the school.
- Every created or changed record is audited; resaving an unchanged register writes nothing.

Timetable rules ([Timetable](app/Services/Timetable.php)). The v1.1 plan does not mention a timetable; the school asked for it:

- Lesson times (`lesson_periods`) are the same every school day. A gap between two of them is a break.
- A lesson is an active teacher assignment in one slot: a section, a weekday and a lesson time. The database allows one lesson per slot.
- A teacher is in one class at a time within a school year (`timetable_teacher_busy`). The other class is named only to someone who may see its timetable. Two classes taught together cannot be planned.
- Lessons are planned on school days only. If a weekday becomes a day off, its lessons stay stored but are not shown.
- When an assignment or the teacher's account is switched off, the lesson stays and is marked `needs_teacher`. Choose another teacher in the slot to replace them.
- A closed year's timetable is read only (`year_closed`). Copying assignments to a new year does not copy the timetable.
- The timetable gives no access: what a teacher may open still comes from their assignments. Each change is audited as `timetable.updated`.

Absence and cover rules ([AbsenceCover](app/Services/AbsenceCover.php), [LessonCovers](app/Services/LessonCovers.php)). Also asked for by the school, not in the v1.1 plan:

- An absence is whole days, at most 31 (`absence_too_long`), and one teacher's absences do not overlap (`absence_overlap`). For a longer leave, switch the assignment off and assign someone else.
- Its lessons are the teacher's timetable lessons on the school days inside it.
- Cover is chosen per lesson and date, for today or later (`cover_past`), from active teachers who are not away that day (`cover_teacher_not_allowed`) and neither teach nor cover at that time (`cover_teacher_busy`). They do not need to teach the subject; those who teach the class, then the subject, are listed first (`knows`).
- A lesson may be cancelled instead (a `lesson_covers` row without a teacher). It then no longer waits for cover.
- Families see who covers or that a lesson is cancelled, in [FamilyTimetable](app/Services/FamilyTimetable.php). They never see that a teacher is away, why, or that a lesson still waits for cover: until something is decided, the plan is shown as usual.
- Covering opens one thing: that class's attendance register, on that day, while it is today. No marks, reports, students' pages, other days or summaries.
- A cover is taken away, and the lesson needs cover again, when its timetable slot changes, when the covering teacher gets a lesson of their own at that time, or when they are recorded as away. Shortening or removing an absence removes the covers outside it. A covering teacher whose account is switched off counts as no cover.
- Past covers stay as they were when the timetable changes later. That is why a lesson time, subject or section with covered lessons cannot be deleted (`409`).
- The note is for administrators of the whole school. It is not shown to the teacher and not copied to the audit log, and it should never hold health details.
- Audited as `teacher_absence.*` and `lesson_cover.updated`.

Results and report rules ([ResultsService](app/Services/ResultsService.php), [ReportService](app/Services/ReportService.php)):

- Teachers enter marks and subject comments only for a section and subject they are assigned to; administrators for any.
- Marks are between 0 and the exam period's maximum, with at most two decimals. A bulk save is all or nothing. A null mark or blank comment removes it.
- A student can instead be recorded as **not assessed** (`not_assessed: true` with a null mark; otherwise `422` with code `not_assessed_with_mark`). Zero is a score; no row means nothing recorded yet. Not assessed counts as recorded for submission, and reports, snapshots and the parent view carry `not_assessed`. PostgreSQL enforces "a mark or not assessed, never both".
- The exam period must belong to the section's academic year. Its maximum mark (and year) cannot change once marks exist.
- **Grades** are optional and the school's own ([GradeBands](app/Services/GradeBands.php)): bands per exam period, each starting at a percentage of the maximum mark, the lowest at 0% (`422` `grade_bands_lowest` otherwise). Each subject with a mark gets a `grade`; not assessed gets none, and there is no overall grade. Each publication stores its grades and bands. Once any report of the period is published, its bands are locked (`422` `grade_bands_locked`).
- A student's report is created as `draft` when the first mark or comment is saved for them.
- Any teacher of the section may submit a report, but only once every subject taught in the section (active assignments) has a mark or is recorded as not assessed.
- Submitted and published reports lock that student's marks and comments for the period, for administrators too.
- Administrators publish a submitted report, or return it with a reason. A returned report is corrected and submitted again.
- **Nobody publishes their own report** (planning report v1.1, section 5): someone who submitted it, or last saved any mark or comment in it, gets `422` with code `own_report`, the Main Admin included. `GET /monthly-reports/{uuid}` says so beforehand (`can.publish: false`, `publish_blocked: "own_report"`). They can still return it.
- A small school can allow it: the Main Admin changes the publishing rule with a reason (`publication_policies`, rows only ever added, audited as `publication_policy.created`). Each publication records the version of the rule it was made under and whether the publisher had prepared the report (`own_report`; null before the rule existed).
- Publishing increases `revision` and stores a snapshot in `report_publications` (marks, comments, attendance for the period dates).
- Workflow steps are audited as `monthly_report.submitted`, `.returned`, and `.published`.
- A published report is never changed. To correct it, an administrator with `reports.review` **reopens** it with a reason (audited as `monthly_report.reopened`). It goes back to `returned`, so teachers can change marks and comments (earlier-day changes still need their own reason), submit it, and it is published again as the next revision.
- **Archived reports.** When a later year is made current (`AcademicYear::inEffect`), published reports from earlier years become `archived` (`ReportArchive::sync`, audited once on the year as `academic_year.reports_archived` with the counts). Making the earlier year current again publishes them again. Families and staff still read and download archived reports; the family report list and report carry `archived: true`. Only the Main Admin may reopen an archived report (a Sub-admin with `reports.review` gets 403); once the correction is published, it goes straight back to `archived`.
- **Closed years.** A year before the year in effect is closed (`AcademicYear::isClosed`). Its attendance can be changed only by the Main Admin, and every change needs a reason; teachers and Sub-admins get `422` with code `year_closed` (field `date`), and the register shows `year_closed: true` and `editable: false`. Its marks and comments change only for a report the Main Admin reopened (`MonthlyReport::isOpenForChanges`: revision above 0 and back with the teachers); other rows have `editable: false`, saving them is `422` with `year_closed` on `records.<n>.student_id`, an unfinished draft cannot be submitted, and its general comment answers `409`. The mark sheet also carries `year_closed`. Teachers reach that class through `GET /my/assignments?years=all` (without it, only the year in effect), and Today lists reports the Main Admin reopened from an earlier year as `returned`.
- That publication `supersedes` the previous one and keeps the correction reason; its snapshot has `correction: { reason, replaces_revision, replaces_published_at }`. A normal return during the correction does not replace the correction reason. **Families see the reason**, so it should say plainly what was wrong.

Record corrections ([planning report v1.1](../docs/PANELS_AND_PERMISSIONS_PLAN.md), section 5; [RecordChanges](app/Services/RecordChanges.php)) apply to attendance and marks:

- Each register and mark-sheet row has a `version`: a fingerprint of its saved values (`null` when nothing is saved). Every record in a bulk save must send back the `version` it was loaded with.
- If any row changed in between, nothing is saved: `409` with code `record_changed` and `conflicts` (per student: `current` values, new `version`, `changed_by`, `changed_at`). The client shows them and lets the user decide; saving again with the new versions is a deliberate overwrite. Two saves at the very same moment give `record_changed` with an empty list.
- Changing or removing a value last saved on an earlier school day (in the school's timezone) is a correction and needs `reason` (max 500), otherwise `422` with code `correction_reason_required`. Rows show this as `needs_reason`. Same-day fixes and first entries need no reason.
- Every change is kept in `record_changes` (rows are only ever added): old and new values, reason, who and when. `has_history` on a row says there is some; `.../history` lists it, newest first. A student not enrolled in the section is a `404`.
- Resaving unchanged values writes no history. Clients should send only the rows the user changed, so other people's changes to other rows are never overwritten.

Report PDFs ([ReportPdf](app/Services/ReportPdf.php), planning report v1.1, sections 5, 7 and 9):

- Only published versions (`report_publications` snapshots) are exported, with the access of the screen: a guardian's own children, staff who may see the report. A Sub-admin also needs `reports.export`; `can.export` on the report says so. Drafts and submitted reports never leave as files.
- Labels follow `?lang=en|my`, else the account's language, else the school default. Names, marks and comments are printed as written. A corrected version and an earlier version say so, as on screen.
- The page ([reports/pdf.blade.php](resources/views/reports/pdf.blade.php)) is rendered by **Gotenberg** (Chromium), which shapes Myanmar correctly; Noto Sans Myanmar is sent with it and embedded ([resources/fonts](resources/fonts/README.md), OFL). Set `GOTENBERG_URL` (default `http://127.0.0.1:3000`). Keep the service private: JavaScript is off and it only loads the files it is sent.
- If the service fails, the API answers `503` with code `pdf_unavailable`; the report is still readable and printable on screen. Every export is audited as `report_publication.exported`. Responses are `Cache-Control: private, no-store`.
- Tests fake the service (`Http::fake`), so `php artisan test` needs no Docker.

Growth portfolio rules ([PortfolioService](app/Services/PortfolioService.php), planning report v1.1, section 5):

- A student's **circle** is their verified guardians (active links) and the teachers with an active assignment in the student's current section. Only the circle can open the student's portfolio (anyone else gets `404`) or write about the student.
- An entry records the type (activity, interest, achievement), where (school, home), the date (not in the future), what happened, and optionally what it might show, the student's own words and a next step. What happened and what it might show are separate fields; there are no scores.
- A new entry is a **draft, private to its author**. There is no administrator override: administrators have no portfolio routes at all until an explicit oversight responsibility is agreed. The audit log records that a draft was created or changed, not what it says.
- The author shares an entry with people chosen from the circle (never the author, never the whole school) and confirms the student agreed (`student_agreed`). Anyone else gives `422` with code `portfolio_audience_not_allowed`. Sharing again changes the audience.
- The school's sharing rule (`portfolio_policies`, set by the Main Admin) decides whether the family and teachers may be chosen: otherwise `422` `portfolio_audience_guardian_not_allowed` / `portfolio_audience_teacher_not_allowed`, or `portfolio_sharing_paused` when neither may. It applies to sharing from then on: entries already shared keep their audience until the author changes it or withdraws them. `GET /portfolio/students/{uuid}` returns the rule as `sharing`. It gives nobody access to entries.
- Readers see a shared entry only while they are listed **and** still in the circle: a revoked guardian link or an ended assignment ends access on the next request. Readers do not see the entry's status, audience or withdrawal note, and cannot change it (`403`).
- Changing an entry after it was first shared is a **revision**: it needs `reason` (otherwise `422` with `portfolio_revision_reason_required`), raises `revision`, and readers see when and why. The version it replaces is kept in `portfolio_entry_revisions` (rows are only added), and whoever may read the entry now may read its earlier versions (`earlier_versions` gives how many). Draft wording that was never shared is not kept. Entries revised before this table existed have no earlier versions to show.
- **Withdrawing** hides a shared entry from its readers; the author keeps it and can share it again. Withdrawing does not undo what readers already read or saved, and the screen says so. A shared entry can no longer be deleted (`409`).
- Audited as `portfolio_entry.created`, `.updated`, `.revised`, `.shared`, `.withdrawn` and `.deleted`.

Support goals ([SupportService](app/Services/SupportService.php), planning report v1.1, section 5):

- Shared with the student's whole circle ([StudentCircle](app/Services/StudentCircle.php): verified guardians and the teachers of the student's current section). Anyone else gets `404`; administrators have no routes yet.
- Teachers propose a goal: the student's preference, one realistic action, a responsible adult chosen from the circle (`422` `support_responsible_not_allowed` otherwise) and a follow-up date (today or later).
- `proposed -> agreed`: a guardian agrees. A teacher may record an agreement the family gave in person, with a `note` saying how (`422` `support_agreement_note_required`). Each person agrees once per version, and sends the `revision` they read: if the goal was revised meanwhile, it is a `409`.
- Acknowledgement is not agreement: anyone in the circle can comment on an open goal to add context or disagree respectfully. A comment never changes the status.
- `agreed -> active` (start) -> `reviewed` (review: `evidence` required) -> `completed` (`reflection` required) or back to `active` (continue: a new `follow_up_on`, optional `note`). An active goal on or after its follow-up date has `follow_up_due: true`.
- Revise (any open goal): change any part of the plan with a `reason`. The goal goes back to `proposed` with the next `revision`, so the family agrees to the new version; the event keeps what it replaced. A revision that changes nothing gives `422` `support_revision_unchanged`.
- Close (any open goal) needs a `reason`. Screens present it as a change of direction, never as failure.
- A step that no longer fits the goal's status (someone else moved it on) gives `409`. Every step is an event in `support_goal_events` (only ever added) and is audited as `support_goal.<step>`.
- Support oversight: administrators with `support.manage` for the student's current section read goals, read only; they are not in the circle and cannot agree, comment or take any step. A goal outside their sections is a `404`. "Past follow-up" means agreed, active or reviewed, with a follow-up date before today (school time).

Family requests ([FamilyRequestService](app/Services/FamilyRequestService.php), planning report v1.1, section 5):

- A guardian asks for a `correction` or a `conversation` about a child they are linked to now. They see only their own requests, not those of the child's other guardians, and only while the link is active.
- Administrators with `requests.manage` for the student's current section handle them; a request outside their sections is a `404`. A student with no enrollment needs a school-wide grant.
- `submitted -> in_progress`: someone **takes** the request and becomes its owner, shown to the family. Taking a request someone else owns needs `take_over: true` (`409` otherwise).
- `in_progress -> resolved`: only the owner, with an `outcome` (`corrected` or `declined` for a correction, `arranged` or `declined` for a conversation) and a `response` the family sees. Resolving never changes a record: corrections are made on the record's own screen, with its own permissions and history.
- Handing to a teacher (planning report v1.1, section 3, Teacher: "Family responses"): an administrator who could take the request can instead **assign** it to a teacher who teaches the student now (`422` otherwise). It becomes `in_progress` with the teacher as owner, so the family sees who is handling it. The teacher answers it like any owner, or **hands it back** unanswered: `submitted` again, with no owner. A teacher reads only requests handed to them, while they still teach the student, and Today counts the ones waiting.
- The guardian can withdraw a request until it is resolved. A step on a closed request is a `409`.
- No notifications are sent, and the screens say so. Steps are audited as `family_request.submitted`, `.taken`, `.assigned`, `.handed_back`, `.resolved` and `.withdrawn`, without the text.

Parent portal rules ([ParentPortalController](app/Http/Controllers/Api/V1/ParentPortalController.php)):

- The guardian always comes from the token. Only children with an active link in `guardian_students` (verified, not revoked, not expired) are visible; any other child, and any unpublished report, is a `404`, so the response does not reveal that it exists.
- Removing a link, or its expiry, ends access on the next request.
- Guardians read the published snapshot (`report_publications`), never the live marks. A report is visible once it has been published, whatever its status now: while it is being corrected, families keep the last published version. `?revision=` opens an earlier version; `latest_revision` says whether a newer one exists.
- A guardian confirms **receiving** a report, which never means agreeing with it ([ReportReceipts](app/Services/ReportReceipts.php)). Each guardian confirms for themselves, one exact version: a corrected report counts as new again, and confirming a version that has been replaced is a `409`. Confirming twice keeps the first time.
- `new_reports_count` and `received_at` are the guardian's own; they never see another guardian's. Staff who may see the report see who confirmed each version and which current guardians have not.
- The child profile is read only: a wrong detail is a `profile` correction request, which the school checks before changing the record. It shows the guardian's own link only, never other family members' links, and teachers without contact details.
- Attendance shows status per day for one month (default: the current month in the school's timezone). Teachers' remarks are not shown. The month's holidays and closures are listed with it (`closures`).

Guardian links ([planning report v1.1](../docs/PANELS_AND_PERMISSIONS_PLAN.md), section 5; [GuardianLinkService](app/Services/GuardianLinkService.php)). **Verifier** means the Main Admin, or a Sub-admin with `guardian_links.verify` for the student's current section:

- Link request → school verification → active link → expiry or removal. A request grants nothing by itself: knowing a child's name or student number is not proof.
- The guardian never learns whether a student number exists. The school sees which student matched, with hints (name, date of birth), and can choose a different student.
- A request that matches no student, or a student not enrolled anywhere, needs a school-wide verifier.
- Approving needs a verification method (`in_person`, `enrollment_records`, `signed_form`) and a reason; an evidence note is optional. These are placeholders until the school confirms its practice (plan, section 11, question 2).
- A rejected family sees "The school could not confirm this request. Please contact the school office.", never the school's reason or the evidence.
- Nobody can approve their own claim, for example an administrator who is also a parent.
- Removing a link needs a reason; removed and expired links are kept as history. A guardian can have at most 5 pending requests.
- Links made before this workflow existed are marked `legacy`: verified, but with no recorded evidence.
- Each decision locks the request, so two verifiers cannot both decide it. Audited as `guardian_link_request.created`, `.approved`, `.rejected`, `.withdrawn`, and `guardian_link.created`, `.revoked`.

Branding ([BrandingService](app/Services/BrandingService.php), planning report v1.1, section 6):

- One shared draft; publishing copies it to a new, unchangeable version. An earlier version or the default is put back in the draft, then published like any other change.
- Every step sends the draft `revision` it is based on. If the draft has changed since, the answer is a `409` with code `branding_changed`, so nobody overwrites or publishes changes they have not seen.
- A school picks one colour for each of two roles. [BrandPalette](app/Services/BrandPalette.php) makes every shade, so all clients and the PDF show the same. Other roles (text, success, warning, danger) never change.
- A draft may hold an unreadable colour (under 4.5:1 contrast) or a name in Zawgyi letter order, but cannot be published until that is fixed. The Zawgyi check finds typical letter order, not every Zawgyi text.
- Logos are PNG, 200 KB at most. [LogoImage](app/Services/LogoImage.php) keeps only the picture: no metadata, animation or hidden data. They are stored in the database. A draft's logo has no public address.
- Report PDFs use the branding published at the time of export, also for older report versions.
- `config/branding.php` repeats the default colours of `design/tokens.json`; a test fails when they differ.
- Audited as `branding.draft_updated`, `.draft_restored` and `.published`.

Language ([planning report v1.1](../docs/PANELS_AND_PERMISSIONS_PLAN.md), section 7):

- English (`en`) and Myanmar (`my`). The school default lives in `school_settings` (one row); changing it is audited as `school_setting.updated`.
- Each account may choose its own language (`users.locale`), which wins over the school default. Choosing a language never changes a role or access.
- The API answers in English. Every error has a stable `code`, and validation errors have per-field `error_codes`, so clients translate ([API Conventions](../docs/API_CONVENTIONS.md#error-codes)). Throw [CodedValidationException](app/Exceptions/CodedValidationException.php) to give a field its own code.

- `role:<roles>` middleware ([EnsureUserHasRole](app/Http/Middleware/EnsureUserHasRole.php)) returns `403` for other roles.
- Deleting a record that is still in use (for example a subject with teacher assignments) returns `409 Conflict` with an explanation.
- Marking an academic year as current un-marks every other year.
- Every create, update, and delete is written to `audit_logs` by [AuditLogger](app/Services/AuditLogger.php). Updates record only the fields that changed.

Backend implementation must follow [PROJECT_STRUCTURE.md](../PROJECT_STRUCTURE.md) and [API Conventions](../docs/API_CONVENTIONS.md).
