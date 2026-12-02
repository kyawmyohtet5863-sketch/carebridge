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

Requires PHP 8.3+ (with `pdo_pgsql`), Composer, and the PostgreSQL container from the root `docker-compose.yml`.

```bash
cp .env.example .env
composer install
php artisan key:generate
docker compose up -d database   # from the repository root
php artisan migrate --seed      # creates tables and synthetic demo data
php artisan serve               # http://localhost:8000
php artisan test                # runs on in-memory SQLite, no database needed
```

Demo accounts (local only, password `password`): `admin@carebridge.test`, `math.teacher@carebridge.test`, `english.teacher@carebridge.test`, `guardian.one@carebridge.test`, `guardian.two@carebridge.test`.

## Current API

| Method | Path | Auth |
| --- | --- | --- |
| POST | `/api/v1/auth/login` | Public, rate limited |
| POST | `/api/v1/auth/logout` | Bearer token |
| GET | `/api/v1/me` | Bearer token |
| GET, POST | `/api/v1/academic-years` | Administrator |
| GET, PUT, DELETE | `/api/v1/academic-years/{id}` | Administrator |
| GET, POST | `/api/v1/classes` | Administrator |
| GET, PUT, DELETE | `/api/v1/classes/{id}` | Administrator |
| GET, POST | `/api/v1/sections?academic_year_id=&class_id=` | Administrator |
| GET, PUT, DELETE | `/api/v1/sections/{id}` | Administrator |
| GET, POST | `/api/v1/subjects` | Administrator |
| GET, PUT, DELETE | `/api/v1/subjects/{id}` | Administrator |

| GET, POST | `/api/v1/students?q=&section_id=&is_active=&page=&per_page=` | Administrator |
| GET, PATCH, DELETE | `/api/v1/students/{uuid}` | Administrator |
| POST | `/api/v1/students/{uuid}/guardians` | Administrator |
| DELETE | `/api/v1/students/{uuid}/guardians/{guardian-uuid}` | Administrator |
| GET, POST | `/api/v1/teachers?q=` | Administrator |
| GET, PATCH, DELETE | `/api/v1/teachers/{uuid}` | Administrator |
| GET, POST | `/api/v1/guardians?q=&page=&per_page=` | Administrator |
| GET, PATCH, DELETE | `/api/v1/guardians/{uuid}` | Administrator |
| GET, POST | `/api/v1/teacher-assignments?teacher_id=&section_id=&academic_year_id=` | Administrator |
| GET, PATCH, DELETE | `/api/v1/teacher-assignments/{id}` | Administrator (PATCH only changes `is_active`) |
| GET | `/api/v1/my/assignments` | Teacher (own active assignments, with student counts) |
| GET | `/api/v1/attendance?section_id=&date=` | Administrator, or teacher assigned to the section |
| POST | `/api/v1/attendance/bulk` | Administrator, or teacher assigned to the section |
| GET | `/api/v1/attendance/summary?section_id=&from=&to=` | Administrator, or teacher assigned to the section |

Rules:

- Students, teachers, and guardians are addressed by UUID. Teacher and guardian ids are their account's `public_id`.
- Students and guardians are paginated (`data`, `links`, `meta`); 25 per page by default, up to 100.
- `section_id` on a student enrolls them in that section for the section's academic year (one enrollment per student per year).
- Students, and teachers, with academic history cannot be deleted (`409`); deactivate them with `is_active: false`.
- Deactivating an account or resetting its password deletes its tokens. Tokens of inactive users are also rejected on every request ([AppServiceProvider](app/Providers/AppServiceProvider.php)).
- Account emails are stored in lower case. Passwords need at least 8 characters.

Attendance rules ([AttendanceService](app/Services/AttendanceService.php)):

- A teacher with any active assignment in a section may take its attendance; administrators may take any section's.
- A bulk save is all or nothing: one student who is not enrolled in the section rejects the whole register.
- Dates must be inside the section's academic year and not in the future.
- Teachers may record or correct only the last `ATTENDANCE_CORRECTION_DAYS` days (default 7); administrators may correct any date in the year.
- "Today" is calculated in `SCHOOL_TIMEZONE` (default `UTC`). **Set it to the school's timezone**, for example `Asia/Yangon`.
- Every created or changed record is audited; resaving an unchanged register writes nothing.

- `role:<roles>` middleware ([EnsureUserHasRole](app/Http/Middleware/EnsureUserHasRole.php)) returns `403` for other roles.
- Deleting a record that is still in use (for example a subject with teacher assignments) returns `409 Conflict` with an explanation.
- Marking an academic year as current un-marks every other year.
- Every create, update, and delete is written to `audit_logs` by [AuditLogger](app/Services/AuditLogger.php). Updates record only the fields that changed.

Backend implementation must follow [PROJECT_STRUCTURE.md](../PROJECT_STRUCTURE.md) and [API Conventions](../docs/API_CONVENTIONS.md).
