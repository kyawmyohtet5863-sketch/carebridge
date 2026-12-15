# CareBridge Database Design

## Database system

CareBridge uses PostgreSQL. SQL is the query language; PostgreSQL is the relational database management system.

## Core tables

| Domain | Tables |
| --- | --- |
| Identity | `users`, `password_reset_tokens`, `personal_access_tokens` |
| People | `students`, `teachers`, `guardians`, `guardian_students` |
| Academic | `academic_years`, `classes`, `sections`, `subjects`, `teacher_assignments`, `lesson_periods`, `timetable_lessons`, `teacher_absences`, `lesson_covers` |
| Attendance | `attendance_records` |
| Assessment | `exam_periods`, `assessment_results`, `report_comments` |
| Publishing | `monthly_reports`, `report_publications`, `report_receipts`, `publication_policies` |
| Growth and support | `portfolio_entries`, `portfolio_entry_audiences`, `support_goals`, `support_goal_events` |
| Family requests | `family_requests` |
| Branding | `brandings`, `branding_logos` |
| Governance | `audit_logs` |

## Core relationships

- A school has academic years, users, students, and academic structures.
- A class contains sections; students belong to a section for an academic year.
- Teachers are related to sections and subjects through `teacher_assignments`.
- A timetable lesson is one teacher assignment on a weekday in a lesson period.
- A lesson cover belongs to a teacher absence and names who takes one lesson on one date; without a teacher, the lesson is cancelled. It copies the section, subject and lesson period, so it stays true when the timetable changes.
- Guardians and students are many-to-many through `guardian_students`.
- Attendance belongs to a student and school date.
- Assessment results belong to a student, subject, and examination period.
- Monthly reports group approved attendance summaries, results, and comments.
- A report receipt records that a guardian received one publication: unique `report_publication_id + guardian_id`.
- A portfolio entry belongs to a student and its author (a user). `portfolio_entry_audiences` lists the users the author shared it with; read access also requires an active guardian link or a current teaching assignment.
- A support goal belongs to a student, its proposer and a responsible adult (users). `support_goal_events` is its timeline: one row per step, only ever added.
- A family request belongs to a student and the guardian who sent it, and has at most one owner (a user) at the school.
- `brandings` holds one draft (`version` is null) and every published version; the highest version is in use. Each may have a logo in `branding_logos`.

## Required constraints

- Unique attendance: `student_id + attendance_date`
- Unique result: `student_id + exam_period_id + subject_id`
- Unique timetable slot: `section_id + weekday + lesson_period_id`
- Unique cover: `section_id + date + lesson_period_id`, and `teacher_id + date + lesson_period_id`
- Marks must be between zero and the configured maximum.
- Attendance status must be `present`, `absent`, `late`, or `leave`.
- Foreign keys prevent orphaned academic records.
- Published reports record publisher, publication time, and revision, the version of the publishing rule that applied (`publication_policy_id`), and whether the publisher had prepared the report (`own_report`).
- `publication_policies` rows are only ever added; the newest one applies.
- Critical changes record the responsible user and timestamps.

## Migration rules

- Never edit a migration already applied to a shared environment.
- Create a new migration for every schema change.
- Include a safe rollback when possible.
- Review indexes for all foreign keys and common report filters.
- Seed only synthetic demonstration data.
