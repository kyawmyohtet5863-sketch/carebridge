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
- `src/api/client.ts`: typed fetch wrapper with the `{ message, errors }` error envelope; any 401 on an authenticated request signs the user out
- Authentication (`src/features/auth/`):
  - Sign in with `POST /auth/login`; the token is kept in `localStorage`
  - On reload, the session is restored with `GET /me`; the role always comes from the server
  - `RequireAuth` route guard: guests go to `/login`, and users who open another role's page go to their own home page
  - Sign out revokes the token with `POST /auth/logout`

| Path | Who | Page |
| --- | --- | --- |
| `/` | Everyone | Home (signed-in users go to their role's page) |
| `/login` | Guests | Sign in |
| `/admin` | Administrator | Administration home (placeholder) |
| `/admin/students` | Administrator | Search, page through, and add students |
| `/admin/students/:id` | Administrator | Section, status, delete; verified guardians with history, removal with a reason |
| `/admin/link-requests` | Verifier | Families waiting for a guardian link, oldest first |
| `/admin/link-requests/:id` | Verifier | Compare the claim with the school record; approve with how it was checked and why, or reject |
| `/admin/teachers` | Administrator | Add, deactivate, and delete teacher accounts |
| `/admin/guardians` | Main Admin | Search, add, deactivate, and delete guardian accounts |
| `/admin/assignments` | Administrator | Assign teachers to subjects in sections; deactivate or remove |
| `/admin/attendance` | Administrator | View and correct any section's attendance for any date |
| `/admin/reports` | Administrator | Each section's monthly report progress for an exam period |
| `/admin/reports/:id` | Administrator | Review a report; publish it or return it with a reason |
| `/admin/exam-periods` | Administrator | List, add, and delete exam periods |
| `/admin/sub-admins` | Main Admin | Sub-admin accounts and their current access |
| `/admin/sub-admins/:id` | Main Admin | Give access (with a preview of the result) or remove it, always with a reason |
| `/admin/academic-years` | Administrator | List, add, and delete academic years |
| `/admin/classes` | Administrator | List, add, and delete classes |
| `/admin/sections` | Administrator | List, add, and delete sections |
| `/admin/subjects` | Administrator | List, add, and delete subjects |
| `/teacher` | Teacher | My classes: assigned sections and subjects with student counts |
| `/teacher/attendance/:sectionId` | Teacher | Daily class register: mark, correct, and save attendance |
| `/teacher/results/:sectionId/:subjectId` | Teacher | Enter marks and subject comments for an exam period |
| `/teacher/sections/:sectionId/reports` | Teacher | Monthly report progress for every student in the section |
| `/teacher/reports/:id` | Teacher | A report: general comment and submit for approval |
| `/parent` | Parent / guardian | My children: verified children with their class and report count |
| `/parent/add-child` | Parent / guardian | Ask the school to link a child; see and withdraw requests |
| `/parent/children/:id/reports` | Parent / guardian | Published reports, newest first |
| `/parent/children/:id/reports/:reportId` | Parent / guardian | A published report, printable |
| `/parent/children/:id/attendance` | Parent / guardian | Attendance for one month at a time |

In the Administration panel, menus, pages, and section pickers follow the `access` returned by `GET /me` (`useAccess`, `RequireAccess`): a Sub-admin only sees what was granted. **Verifier** means the Main Admin, or a Sub-admin with `guardian_links.verify` for that section. Route guards only control which screens appear. The Laravel API checks every request, so they are not a security boundary.

Still to add: server-state management, form validation, and browser end-to-end tests.

Follow the feature structure in [PROJECT_STRUCTURE.md](../PROJECT_STRUCTURE.md). The application must consume the Laravel API and must not connect directly to PostgreSQL.
