# Backup and restore

For the person who runs the school's CareBridge server. These steps were practised on demo data on 20 December 2026 (see [The practice](#the-practice)). Practise them again on the real server before the pilot starts, and then once each school term.

## What to back up

| What | Where | How often |
| --- | --- | --- |
| **The database** | PostgreSQL, database `carebridge` | Every night |
| **The server settings** | `backend/.env` | After each change |

That is all. Everything the school enters is in the database, the school logo too. CareBridge keeps no uploaded files on disk, and it makes report PDFs again each time someone downloads one. CareBridge encrypts no data with `APP_KEY`, so a lost key loses no records. Even so, keep `.env`: it also holds the database password and other settings.

Keep `.env` apart from the database backups, for example in the school's password manager. It holds passwords.

## The nightly backup

A backup holds information about children. Treat it like the database itself:

- Only the people who run the server may read it. Use file mode `600`.
- Encrypt every copy that leaves the server, with a tool such as GnuPG. Keep the passphrase in the school's password manager, never next to the backups.
- Keep at least one copy away from the server, so a broken disk or a stolen server does not take the backups with it.
- The school decides how long to keep backups. That decision belongs with its other retention rules (plan, section 6). A record deleted in CareBridge stays in older backups until they are deleted too.

On the server, once a night (for example from `cron`):

```bash
umask 077
day=$(date +%F)
pg_dump --host=127.0.0.1 --username=carebridge --dbname=carebridge \
        --format=custom --file="/var/backups/carebridge/carebridge-$day.dump"
sha256sum "/var/backups/carebridge/carebridge-$day.dump" > "/var/backups/carebridge/carebridge-$day.dump.sha256"
pg_restore --list "/var/backups/carebridge/carebridge-$day.dump" > /dev/null   # fails if the file is damaged
```

`--format=custom` makes one compressed file that `pg_restore` can read table by table. The password comes from `~/.pgpass`, not from the command line. Make sure someone notices if a night's backup fails. A backup that silently stopped weeks ago is the most common surprise.

## Restoring

Restore into a **new, empty database** and check it before CareBridge uses it. The old database stays untouched until the new one is known to be good.

1. **Stop changes.** In `backend`: `php artisan down`. The server then refuses every request (HTTP 503), so nobody can save anything that the restore would lose.
2. **Check the file** is the one that was saved:
   ```bash
   sha256sum --check carebridge-2026-12-20.dump.sha256
   ```
3. **Make an empty database** and restore into it. Use the PostgreSQL superuser for the first command, the CareBridge user for the second:
   ```bash
   createdb --owner=carebridge carebridge_restored
   pg_restore --host=127.0.0.1 --username=carebridge --dbname=carebridge_restored \
              --exit-on-error --no-owner carebridge-2026-12-20.dump
   ```
4. **Check it** (next section).
5. **Switch over.** Set `DB_DATABASE=carebridge_restored` in `.env`, or rename the databases. Then, in `backend`:
   ```bash
   php artisan migrate --force   # only does something if the backup is older than the installed version
   php artisan config:clear
   php artisan up
   ```
6. **Tell the school** what was lost: everything entered after the backup was made. Teachers may need to enter that day's attendance and marks again.

Devices that were signed in when the backup was made are signed in again after the restore. If you are restoring because of a break-in, sign everyone out. In the restored database:

```sql
DELETE FROM personal_access_tokens;
```

## Checking a restore

Before `php artisan up`:

- **Nothing is waiting:** `php artisan migrate:status` shows every migration as `Ran`.
- **Each table has its rows.** When the old database still exists, compare both. This query gives each table's row count and a fingerprint of all its rows. Run it in both databases; the results must be the same:
  ```sql
  SELECT format('SELECT %L AS table_name, count(*), md5(string_agg(t::text, %L ORDER BY t::text)) FROM %I t', tablename, '|', tablename)
  FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename \gexec
  ```
  With no old database to compare, check the counts of `users`, `students`, `monthly_reports` and `attendance_records` against what the school expects.
- **People can sign in.** A teacher and a parent sign in and see what they should see. The school logo shows.

## The practice

**20 December 2026.** Done on a developer computer with PostgreSQL 17.12 and the demo data, never with real people. To test more than plain rows, the practice data also had a published school logo (binary data) and a request written in Burmese.

| Step | Result |
| --- | --- |
| Backup (`pg_dump --format=custom`) | 182 KB, in 0.7 seconds. `pg_restore --list` read all 48 tables. |
| Restore into a new, empty database | No errors, in 1.3 seconds. |
| Every table compared (row count and fingerprint of all rows) | 48 of 48 tables identical, 92 rows. |
| Id counters (sequences) | All identical. |
| Migrations | 35 ran, none waiting. |
| Sign-in on the restored copy | The demo admin and the demo parent signed in. The admin saw all 5 students. |
| Logo | Identical to the one uploaded (same SHA-256). |
| Burmese text | Came back exactly as written. |
| New records after the restore | A new request was saved (HTTP 201), so new ids continue correctly. |

**Not covered by this practice:**

- data of a real school's size: time both steps again on the real server;
- the copy away from the server and its encryption;
- a restore onto a different machine;
- the nightly schedule and its failure alert.

Practise those on the real server.
