# V-MAS PHP

V-MAS is a fleet management application for administrators, controllers, and drivers. This repository contains the original React/Vite frontend and a PHP 8.2+ backend that replaces the Spring Boot API.

## Features

- JWT login, registration approval, user profiles, password reset, and role access
- Vehicle registry, driver assignment, document uploads, and soft deletion
- Trip dispatch and driver status workflow, with optional Twilio SMS
- Fuel logs, approvals, cost summaries, charts, and efficiency reports
- Maintenance records, audit history, configurable intervals, and alerts
- Notifications and employee directory
- Existing frontend report generation (Excel and PDF)
- Public vehicle pass applications with faculty/department selection, Head of Department then Dean email approval, and pass records in Reports

## Vehicle pass approvals

The migration seeds the eight teaching faculties and their departments from `backend/src/PassFaculties.php`. Admins can add, delete, and restore faculties and departments in **Admin → Approver Emails**. Active departments appear in the public pass dropdown; deleted entries retain who deleted them and when. Graduate Studies is excluded from the initial seed because the university does not list its departments in the same way. The initial list follows the [SUSL overview](https://www.sab.ac.lk/overview).

For an existing database with no `vehicle_passes` table, run `php backend/bin/install-vehicle-pass-table.php`. The installer creates only that missing table and is safe to run again. For an older `vehicle_passes` table, back up the database and apply `backend/database/add-pass-approval-columns.sql` once. After backing up any existing PHP database, run `php backend/bin/migrate-audit-fixes.php` to add session revocation, request limits, pass recovery, the approver directory, and the faculty directory; it is safe to run again. Run the migration after importing `schema.sql` into a fresh database too, to seed its initial faculties and departments. The migration imports any existing HOD and Dean addresses from the JSON maps once, without overwriting later Admin changes. Set SendGrid credentials and `FRONTEND_URL` in `backend/.env`, then manage approver addresses in **Admin → Approver Emails**. The original JSON format is used only for the one-time migration:

```text
PASS_HOD_EMAILS_JSON={"Computing|Software Engineering":"head@example.edu"}
PASS_DEAN_EMAILS_JSON={"Computing":"dean@example.edu"}
```

Add the remaining faculty and department addresses in the Admin page. It shows edit history and deleted addresses with a Restore action. Deleting an address stops routing new approval emails to it. Applications remain at `PENDING_HOD` until the Head follows the emailed link. Approval immediately moves them to `PENDING_DEAN` and emails the Dean; Dean approval marks them `APPROVED`. Without configured addresses or SendGrid credentials, applications are saved but approval emails are not sent.

The public status checker requires both the pass reference code and the phone number on the application. It returns status details only.

For an existing database, run `php backend/bin/install-notification-reads.php` once. Notifications are then shown only to their intended user or staff audience, and each user has their own read state.

The PHP routes keep the frontend's `/api/*` paths and `{success, message, data}` response envelope. The original Java code and its committed configuration are not included.

## Requirements

- PHP 8.2 or newer with PDO MySQL, cURL, Fileinfo, and OpenSSL
- MySQL 8 or newer, or MariaDB 10.4 or newer
- Node.js and npm for the frontend

## Local setup

1. Create an empty MySQL database named `vmas_db`, then import [`backend/database/schema.sql`](backend/database/schema.sql).
2. Copy `backend/.env.example` to `backend/.env`. Set the database credentials and a new random `JWT_SECRET` of at least 32 bytes. Do not reuse the secret or database password from the original repository.
3. Create the first administrator with `php backend/bin/create-admin.php`. It prompts for a username, email, and password.
4. Start the API: `cd backend` then `php -S localhost:8000 router.php`.
5. In another terminal: `cd "V-Mas Frontend"`, run `npm ci`, then `npm run dev`. Open `http://localhost:3000`.

The frontend development server proxies `/api` to port 8000. `GET /api/health` provides a basic API check.

## Existing MySQL data

The SQL schema uses the original JPA table and column names. If you already have a V-MAS database, back it up before switching servers. The PHP backend reads existing bcrypt user hashes, but users must sign in again because the new deployment uses a new JWT signing secret. Run the schema against a **fresh** database; `CREATE TABLE IF NOT EXISTS` is not a migration for older, partially updated schemas. Move existing data only after comparing the actual schema with this file and validating a copy.

To try an existing Spring Boot database locally, set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` in `backend/.env` to that database's connection details. Do **not** import `schema.sql` or run `create-admin.php` against it. Run `php backend/bin/check-existing-db.php` first; this read-only check reports missing tables and columns. If it reports the audit columns or `request_limits` table, back up the database and run `php backend/bin/migrate-audit-fixes.php`, then run the checker again. When it passes, start both local servers as above and sign in with an existing account. If the database is remote, its firewall must allow a connection from this computer. Existing uploaded files also need the corresponding storage configuration or files copied to `backend/storage`; database paths alone do not transfer the files. The checker verifies required columns, but a copy of the database should be used for write testing until its constraints and data values have been checked.

The older local `vmas_db` schema can be copied to a separate database, then expanded with `backend/database/schema.sql` for missing tables and `backend/database/migrate-legacy-vmas.sql` for missing columns. The latter migration is specific to the older schema found during conversion and must only be run once on a backed-up copy. Run the checker again afterward. The original Spring Boot database does not need to be changed.

## Deployment

Point the web server document root at `backend/public` and route all `/api/*` requests to `backend/public/index.php`. The included `.htaccess` handles this for Apache when overrides and `mod_rewrite` are enabled. Keep `backend/.env` and `backend/storage` outside public access. Set `APP_ENV=production`, `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`, and all required database/JWT variables in the server environment.

Before hosting, run `php backend/bin/check-production-config.php` with the production environment. It fails on missing HTTPS origins, database settings, JWT secret, storage settings, SendGrid credentials, sender address, or HOD/Dean email maps. Set `APP_URL` to the public PHP API origin and `FRONTEND_URL` to the public frontend origin. Back up the database and any local uploads, then verify a restore on a separate database.

For the frontend, set `VITE_API_BASE_URL=https://your-php-api.example.com/api` at build time. The bundled `vercel.json` only handles SPA navigation; it does not point to the old Spring Boot host.

SendGrid, a verified `MAIL_FROM_EMAIL`, and active HOD/Dean addresses in the Admin directory are required for the pass approval workflow; without them, applications are saved but approval emails are not sent. Empty SendGrid or Twilio settings also leave password-reset email or trip SMS unavailable. Set `UPLOAD_DISK=s3` with AWS credentials and a bucket for S3 uploads; otherwise local uploads require persistent `backend/storage` across deployments.

## Verification

Run `php -l` for every file in `backend/src`, `backend/public`, and `backend/bin`; run `php backend/tests/smoke.php` for pure PHP checks. Run `npm run lint` and `npm run build` in `V-Mas Frontend`. With local MySQL configured, run `php backend/tests/vehicle-legacy-enums.php` to check vehicle enum compatibility, `php backend/tests/fuel-report-access.php` to check fuel ownership and approved totals, and `php backend/tests/pass-approval-flow.php HOD_EMAIL DEAN_EMAIL` to check both pass forms, HOD-to-Dean approval, rejection, and failed email handling. The tests intercept email and roll back their fixtures. With the local API running, `php backend/tests/admin-readonly-api.php` checks administrator GET endpoints without changing records. Full email integration requires SendGrid credentials and a verified sender address.

GitHub Actions also creates a disposable MySQL database and runs the pass workflow and 76 Admin, Controller, and Driver API operations against it. The database is discarded with the CI job. These checks do not send email or change the existing local database.

