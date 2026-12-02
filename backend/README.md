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

Rules:

- `role:<roles>` middleware ([EnsureUserHasRole](app/Http/Middleware/EnsureUserHasRole.php)) returns `403` for other roles.
- Deleting a record that is still in use (for example a subject with teacher assignments) returns `409 Conflict` with an explanation.
- Marking an academic year as current un-marks every other year.
- Every create, update, and delete is written to `audit_logs` by [AuditLogger](app/Services/AuditLogger.php). Updates record only the fields that changed.

Backend implementation must follow [PROJECT_STRUCTURE.md](../PROJECT_STRUCTURE.md) and [API Conventions](../docs/API_CONVENTIONS.md).
