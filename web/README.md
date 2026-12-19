# CareBridge React Web Application

The web application serves administrators, teachers, and parents.

## Running locally

```bash
cp .env.example .env   # set VITE_API_URL to the Laravel API
npm install
npm run dev            # http://localhost:5173
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build for production |
| `npm run lint` | Run the linter |
| `npm test` | Run component tests (Vitest and React Testing Library) |

> **Windows:** run `npm test` from a path with an uppercase drive letter (`D:\...`, not `d:\...`). With a lowercase drive letter, Vitest loads itself twice and every test file fails with "failed to find the current suite".

## Current features

- React, TypeScript, Vite, Tailwind CSS, React Router
- `src/api/client.ts`: typed fetch wrapper with the `{ message, code, errors, error_codes }` error envelope; any 401 on an authenticated request signs the user out
- Authentication (`src/features/auth/`):
  - Sign in with `POST /auth/login`; the token is kept in `localStorage`
  - On reload, the session is restored with `GET /me`; the role always comes from the server
  - `RequireAuth` route guard: guests go to `/login`, and users who open another role's page go to their own home page
  - Sign out revokes the token with `POST /auth/logout`

| Path | Who | Page |
| --- | --- | --- |
| `/` | Everyone | Home (signed-in users go to their role's page) |
| `/login` | Guests | Sign in |
| `/account` | Everyone signed in | Choose light or dark; change your password; see and sign out your other devices. Opened from your name in the header |
| `/admin` | Administrator | What is waiting for you, the longest waiting first: guardian links, family requests, submitted reports. Counts only, within your access |
| `/admin/students` | Administrator | Search, page through, and add students |
| `/admin/move-class` | `students.manage` | Move a class up: enrol a section's students in a section of another year in one go. Students with no class that year are ticked; moving someone out of another class is a choice. Nothing changes for them until that year is made current |
| `/admin/students/:id` | Administrator | Section, status, delete; verified guardians with history, removal with a reason |
| `/admin/link-requests` | Verifier | Families waiting for a guardian link, oldest first |
| `/admin/link-requests/:id` | Verifier | Compare the claim with the school record; approve with how it was checked and why, or reject |
| `/admin/family-requests` | `requests.manage` | Correction and conversation requests from families, oldest first |
| `/admin/family-requests/:id` | `requests.manage` | Take a request (or take it over), or hand it to a teacher of the student, then answer it |
| `/admin/support` | `support.manage` | Support goals in the reader's sections: past their follow-up date, open, or finished; read only |
| `/admin/support/:id` | `support.manage` | One support goal with its timeline and who works on it, read only |
| `/admin/teachers` | Administrator | Add, deactivate, and delete teacher accounts |
| `/admin/guardians` | Main Admin | Search, add, deactivate, and delete guardian accounts |
| `/admin/assignments` | Administrator | Assign teachers to subjects in sections; deactivate or remove |
| `/admin/timetable` | `assignments.manage` | Timetable: plan one class's week (each slot saves when chosen), or see one teacher's week (`?view=teacher&teacher=`) or one day (`?view=day&date=`). The teachers page links to each teacher's week. One day also shows who is away and who covers |
| `/admin/absences` | `assignments.manage` | Absence and cover: record the days a teacher is away (whole school only), and see how many lessons are covered, now or in the past (`?when=past`) |
| `/admin/absences/:id` | `assignments.manage` | One absence: choose who covers each lesson from the teachers who are free, or cancel it (saves when chosen); change the last day or remove the absence |
| `/admin/copy-assignments` | `assignments.manage` | Copy a class's active teacher assignments into another class, usually next year's; shows which are new, already there, or left out because the teacher is deactivated |
| `/admin/attendance` | `attendance.record` or `attendance.correct` | Take attendance for recent days, or correct it for any date. With only `attendance.record`, entries from an earlier day are locked |
| `/admin/reports` | Administrator | Each section's monthly report progress for an exam period. `?section=&period=` opens one, as the overview does |
| `/admin/reports/:id` | Administrator | Review a report; publish it or return it with a reason; reopen a published report for correction (an archived one, from an earlier year: Main Admin only) |
| `/admin/exam-periods` | Administrator | List, add, and delete exam periods |
| `/admin/exam-periods/:id/grades` | `settings.academic` | The school's own grades for one exam period, or marks only; copy them from another period. Locked once a report of the period is published |
| `/admin/settings/lesson-times` | `settings.academic` | Lesson times, the same every school day: add, change, delete |
| `/admin/settings/calendar` | `settings.academic` | School calendar: weekly days off, and holidays and closures. The attendance register says when there is no school |
| `/admin/main-admins` | Main Admin | Main Admin accounts: add another, deactivate or reactivate one, or set a new password for one. Never one's own; each change asks for a reason and one's own password |
| `/admin/sub-admins` | Main Admin | Sub-admin accounts and their current access |
| `/admin/sub-admins/:id` | Main Admin | Give access (with a preview of the result) or remove it, always with a reason |
| `/admin/settings/language` | Main Admin, or Sub-admin with `settings.language` | The school's default language |
| `/admin/settings/branding` | `branding.edit` or `branding.publish` | School name, logo and colours: edit the draft, preview, publish, go back to an earlier version |
| `/admin/settings/timezone` | Main Admin | School time zone: the time there now, and what a change would do before saving it |
| `/admin/settings/publishing` | Main Admin | Publishing rule: whether someone may publish a report they prepared themselves. Not by default; changed with a reason |
| `/admin/settings/portfolio` | Main Admin | Portfolio sharing: whether growth entries may be shared with the family and with teachers, and who is ticked in advance; changed with a reason, for sharing from now on |
| `/admin/audit` | Main Admin, or `audit.read` | Change history: who changed accounts and access, guardian links, the school setup and the report workflow, with the values before and after. With `audit.read`: the school setup and reports only |
| `/admin/academic-years` | Administrator | List, add, and delete academic years; make one current, after a confirmation saying who moves class (students enrolled in it) and who keeps their earlier class |
| `/admin/classes` | Administrator | List, add, and delete classes |
| `/admin/sections` | Administrator | List, add, and delete sections |
| `/admin/subjects` | Administrator | List, add, and delete subjects |
| `/teacher` | Teacher | Today: lessons to cover for absent colleagues, unfinished attendance, marks and reports, each linking to the right day or period. Then My classes: assigned sections and subjects with student counts |
| `/teacher/attendance/:sectionId` | Teacher | Daily class register: mark, correct, and save attendance. `?date=` opens another day. A closed (earlier) year is read-only. `?cover=1` opens a class covered today, without a date to choose |
| `/teacher/results/:sectionId/:subjectId` | Teacher | Enter marks and subject comments for an exam period. `?period=` opens one. In a closed year only a report the Main Admin reopened is open |
| `/teacher/sections/:sectionId/reports` | Teacher | Monthly report progress for every student in the section. `?period=` opens one |
| `/teacher/reports/:id` | Teacher | A report: general comment and submit for approval |
| `/teacher/timetable` | Teacher | My timetable: their own lessons this school year, with today marked, the lessons they cover for others, and the days they are recorded as away |
| `/teacher/students` | Teacher | My students: the students they teach, by section, with how many verified family members each has |
| `/teacher/requests` | Teacher | Family requests the school handed to them: waiting or answered; Today shows how many wait |
| `/teacher/requests/:id` | Teacher | Answer a handed request, or hand it back to the school |
| `/teacher/students/:id` | Teacher | One student: verified family, teachers, this month's attendance, support goals and growth entries, with links |
| `/teacher/portfolio` | Teacher | Growth and support: the students they teach, by section, with a badge when entries were shared with them since they last opened that portfolio |
| `/teacher/portfolio/:studentId` | Teacher | A student's growth portfolio (see below) |
| `/teacher/support/:studentId` | Teacher | A student's support goals: propose, record agreement, start, review, complete or continue, revise, close |
| `/parent` | Parent / guardian | My children: verified children with their class and report count, agreed next steps, a note when a support goal waits for the parent's answer, links to new growth entries and new answers to their requests, and a "Check details" link to the child's details. The portfolio and requests pages mark what is new and report the list as seen once shown |
| `/parent/add-child` | Parent / guardian | Ask the school to link a child; see and withdraw requests |
| `/parent/requests` | Parent / guardian | Ask for a correction or a conversation, read answers, withdraw. `?child=&topic=&about=` fills in the form (linked from attendance and reports) |
| `/parent/children/:id/reports` | Parent / guardian | Published reports, newest first. Below them the child's own marks by month, one line per subject and school year, also as a table |
| `/parent/children/:id/reports/:reportId` | Parent / guardian | A published report, printable; a corrected one says why and links to the earlier version (`?revision=`). Below it, the guardian confirms receiving it (not agreeing with it) |
| `/parent/children/:id/timetable` | Parent / guardian | The child's class's lessons this week or next week (`?week=next`), day by day, with cover teachers and cancelled lessons; read only |
| `/parent/children/:id/attendance` | Parent / guardian | Attendance for one month at a time |
| `/parent/children/:id/profile` | Parent / guardian | What the school records about the child, their own link, and teachers this year. Each detail links to a correction request with the form filled in; open corrections are shown at the top |
| `/parent/children/:id/portfolio` | Parent / guardian | A child's growth portfolio, month by month: entries shared with them, and their own drafts. Plain counts of activities, interests and achievements; never a score or a graph |
| `/parent/children/:id/support` | Parent / guardian | A child's support goals: agree, or comment to add context or disagree |

The growth portfolio page is the same for teachers and families. New entries are private drafts; the author can change, share (choosing people from the student's verified guardians and current teachers, after confirming the student agreed), change who can see, withdraw, or delete a draft that was never shared. Changing a shared entry asks for a reason its readers will see; anyone who can read a revised entry can open its earlier versions, each with its reason. Readers see entries shared with them, read-only.

Support goals show their status, the action, the responsible adult, the follow-up date (flagged when due) and the full history. Buttons follow each goal's `can` flags. Each step that needs words (agreement note, comment, evidence, reflection, reason) opens a short form that says what the text is for.

In the Administration panel, menus, pages, and section pickers follow the `access` returned by `GET /me` (`useAccess`, `RequireAccess`): a Sub-admin only sees what was granted. **Verifier** means the Main Admin, or a Sub-admin with `guardian_links.verify` for that section. Route guards only control which screens appear. The Laravel API checks every request, so they are not a security boundary.

## Saving attendance and marks safely

Planning report v1.1, section 5 (`src/features/corrections/`):

- The register and the mark sheet send only the rows the user changed, each with the `version` it was loaded with. Save stays disabled until something changes.
- If someone else saved one of those rows in between, the API answers `409 record_changed` and nothing is saved. Each affected row shows what is saved now, by whom and when, with **Use this** to take it instead; saving again keeps the user's own entry on purpose.
- Changing a value saved on an earlier day asks for a reason, which is kept in the row's history.
- Rows with past changes have a **History** link listing every change, newest first.
- **Not assessed** on the mark sheet records that a student did not take the assessment. It clears the mark: zero is a score, and an empty mark means nothing recorded yet. Reports and the parent view show "Not assessed".

## Design tokens

Colours, fonts, type sizes, spacing and radius come from [design/tokens.json](../design/tokens.json), shared with the Flutter client ([design/README.md](../design/README.md)).

- `npm run tokens` writes `src/styles/tokens.css` (a Tailwind `@theme`). Never edit that file by hand.
- Use colour roles: `bg-primary-700`, `text-neutral-600`, `border-danger-300`, `bg-warning-50`. Tailwind's default palette (`teal`, `slate`, ...) is switched off, so those classes produce nothing.
- `src/tests/designTokens.test.ts` fails when the CSS is out of date, when a class names a colour that is not a token, or when text and its background do not reach WCAG AA contrast (4.5:1) in light or dark mode.
- The header shows `public/logo-placeholder.svg`, a placeholder until the approved logo exists.

## School branding

- `BrandingProvider` gets the published name, logo and colours from `GET /school` and sets them as `--brand-primary-*` and `--brand-accent-*` on `<html>`, which `tokens.css` uses in light and dark. Screens keep using `bg-primary-700` and friends.
- The last version is kept on the device, so pages open in the school's colours and still do when the request fails. Without one, the app uses its own tokens, name and placeholder logo. Values are checked before use.
- Use `useBranding()` and `SchoolName` for the school's name; `app.name` is only the fallback.
- The preview shows the saved draft with shades made by the server: the same ones everyone gets after publishing.

## Light and dark

- **Which one:** the account's choice (`theme` from `GET /me`), or the device's setting when it has none. Before signing in, the last account's choice on this device. People choose on the My account page, which saves with `PATCH /me`.
- `useTheme` sets `data-theme` on `<html>`. A small script in `index.html` does the same before the first paint.
- **Writing screens:** nothing to do. In dark mode the same colour names get other values, so `bg-white` is a dark card and `text-white` on `bg-primary-700` is dark text on a light button. Do not use `dark:` classes or raw colours.
- Printing is always light. A school's logo keeps a white background in dark mode.

## Forgotten passwords

The Main Admin opens "Set a new password" from a teacher's or guardian's row, or a Sub-admin's page, and writes how they checked who is asking. The temporary password is shown once, in that panel only. Someone signed in with one, or with the first password an administrator typed for a new account (`must_change_password`), sees `ChooseOwnPassword` in place of every page, from `RequireAuth`, until they have chosen their own.

## Before going live

`npm run build` puts a Content-Security-Policy in `index.html` (`vite.config.ts`): only the app's own scripts and the theme script above run, and the page talks only to itself and `VITE_API_URL`. Build with the real https address of the API. A `<meta>` tag cannot forbid framing, so the web server must also send these headers with every file:

```
Content-Security-Policy: frame-ancestors 'none'
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

The sign-in token is kept in `localStorage` (`tokenStorage.ts`), so no script from another site may ever be added to the page.

## Language (English and Myanmar)

Planning report v1.1, section 7. No i18n library: `src/i18n/` holds typed message tables.

- **Which language:** the account's choice (`locale` from `GET /me`), then this device's choice, then the school default (`school_locale`, or `GET /school` before sign-in), then English. The switch in the header saves to the account with `PATCH /me` and to the device; the page, its data and unsaved input stay as they are.
- **Adding text:** add the key to `en.ts` (the source of truth), then to `my.ts`. Use `const { t } = useI18n()` and `t('key', { name })`. A key missing from `my.ts` falls back to English; a test fails until every key is there with the same `{placeholders}`.
- **Errors:** show them with `errorMessage` / `fieldErrorMessages` from `src/i18n/errors.ts`. English uses the server's message; Myanmar translates the `code` / `error_codes` and falls back to the server's message.
- **Not translated:** anything people wrote (names, comments, reasons, marks).
- **Dates:** `formatDate` and `formatDateTime` use the reader's language with Western digits. Burmese dates are written by `src/i18n/myanmarDates.ts`, because most browsers bring no Burmese month names and would show English ones. A moment (ending in `Z` or an offset) is shown in the school's timezone, from `GET /school` and kept on the device; a plain date is the same everywhere. For date pickers use `today()` from `useI18n`, never the device's date.
- **Fonts:** Myanmar needs a Unicode font on the device (Noto Sans Myanmar, Myanmar Text, Myanmar Sangam MN, Padauk) and taller lines; both come from the design tokens. Zawgyi is not supported.
- **Labels the API sends with a code** (capabilities, verification methods, report statuses): translate the code with `codeLabel` from `src/i18n/labels.ts`. An unknown code shows the server's English label.
- **Sentences with a link or bold text inside:** `interpolate(t('key'), { link: <Link …/> })` keeps each language's word order.
- **Translated:** every page. Interface text for the Administration and teacher panels is in `en.staff.ts` / `my.staff.ts`.
- **Review:** the Myanmar text in `my.ts` is a draft (`myReviewStatus = 'unreviewed'`). A Myanmar speaker must review it before release.

Still to add: server-state management, form validation, and browser end-to-end tests.

Follow the feature structure in [PROJECT_STRUCTURE.md](../PROJECT_STRUCTURE.md). The application must consume the Laravel API and must not connect directly to PostgreSQL.
