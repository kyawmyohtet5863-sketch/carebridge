# CareBridge

A bilingual (English / မြန်မာ) school app that connects teachers, the school office and families. It covers attendance, marks and monthly reports, and it also gives families a growth portfolio, agreed support goals and a way to ask the school a question.

**Status:** in active development. The API, the web app and the family phone app work today with demo data. CareBridge has not been used with real students yet.

![Administration home page showing the work that is waiting](docs/guide/images/overview.webp)

| Parent: marks by month (web) | Parent: my children (phone app) | Parent: marks chart (phone app) |
| --- | --- | --- |
| ![Marks by month chart on the web](docs/guide/images/marks-chart.webp) | ![My children page in the phone app](docs/guide/images/app-children.webp) | ![Marks chart in the phone app](docs/guide/images/app-marks-chart.webp) |

The numbers in the pictures are steps from the [user guide](docs/guide/README.md). All names in them are made up.

## What works today

**School office (web)**

- Students, teachers, classes, subjects, school years, and moving a whole class up a year
- Weekly timetable, teacher absences and lesson cover
- Reviewing, returning and publishing monthly reports
- Checking a family's link to a child before they can see anything
- School name, logo and colours, with preview and going back to an earlier version
- Change history: who changed what, and when

**Teachers (web)**

- A Today page that lists unfinished work
- Attendance, marks and comments for their own classes only
- Growth portfolio entries and support goals agreed with families
- Family requests that the school office hands to them

**Parents and guardians (web and phone app)**

- Published reports, a marks chart, and reports as PDF with correct Burmese text
- Attendance by month, and the timetable for this week and next week
- Growth portfolio, support goals, and requests to the school

Students have no account of their own.

## How access is protected

- Every permission is checked in the API, on every request. The web and phone apps never connect to the database.
- Teachers reach only the classes and subjects they are assigned to.
- Guardians reach only children whose link the school has verified, and only published reports.
- Office staff can be given single permissions, for one class or the whole school, with an optional end date. They cannot give themselves more.
- Published reports are corrected with a new version, so the earlier one is kept.

## Tech stack

| Part | Technology |
| --- | --- |
| API | PHP 8.4, Laravel 13, Laravel Sanctum |
| Database | PostgreSQL 17 |
| Web | React 19, TypeScript, Vite, Tailwind CSS |
| Phone app | Flutter (Android and iPhone) |
| PDF reports | Gotenberg |
| Checks | GitHub Actions |

```text
React web ───┐
             ├── HTTPS / JSON ── Laravel API ── PostgreSQL
Flutter app ─┘
```

## Run it on your computer

You need PHP 8.4.1 or newer with `pdo_pgsql`, Composer, Node.js 22 and Docker.

**1. Database and API**

```bash
docker compose up -d database
docker compose up -d pdf        # optional, for PDF reports
cd backend
cp .env.example .env
composer install
php artisan key:generate
php artisan migrate --seed      # creates tables and demo data
php artisan serve               # http://localhost:8000
```

**2. Web app**, in a second terminal

```bash
cd web
cp .env.example .env
npm install
npm run dev                     # http://localhost:5173
```

**3. Sign in** with a demo account. The password is `password`. These accounts exist only in the local demo data.

| Account | Role |
| --- | --- |
| `admin@carebridge.test` | Main Admin |
| `math.teacher@carebridge.test` | Teacher |
| `guardian.one@carebridge.test` | Parent / guardian |

For the phone app, see [mobile/README.md](mobile/README.md).

## Tests

```bash
cd backend && php artisan test
cd web && npm test
cd mobile && flutter test
```

GitHub Actions is set up to run these on every pull request, with the API tested on both SQLite and PostgreSQL. It also checks code style, builds the web app, and starts the phone app on an iPhone simulator.

## What is left

- A fluent speaker still needs to review the Burmese text
- The phone app has not been tested on a real iPhone or released to the app stores
- A trial with a school, after its own policies are confirmed

## Documentation

- [User guide with pictures](docs/guide/README.md)
- [Architecture](docs/ARCHITECTURE.md), [Database design](docs/DATABASE.md) and [API conventions](docs/API_CONVENTIONS.md)
- [Panels and permissions plan](docs/PANELS_AND_PERMISSIONS_PLAN.md)
- [Backup and restore](docs/BACKUP_AND_RESTORE.md)
- [Contributing](CONTRIBUTING.md)

## How it is built

CareBridge is a team project. Development is led by [Kyaw Myo Htet](https://github.com/kyawmyohtet5863-sketch), using AI-assisted coding with Claude.

## License

No open-source license has been selected. All rights are reserved by the CareBridge project team.
