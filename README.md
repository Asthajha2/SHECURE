# SHE-SECURE v13 — MySQL backend

This version keeps the existing React UI and existing feature set. The frontend source files (`src/App.jsx`, `src/App.css`, `src/index.css`, and `src/main.jsx`) are intentionally unchanged. The backend now stores accounts, sessions, per-account app data, SOS events, and notification records in MySQL instead of writing new records to `data/store.json`.

## Requirements

- Node.js 20.19+ (Node 22 LTS recommended)
- MySQL 8.0+ (or a compatible MySQL server)
- A MySQL account allowed to create the configured database and tables

## Setup

1. Install and start MySQL Server.
2. In this project folder, copy `.env.example` to `.env`.
3. Set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` in `.env`.
   - The backend creates `DB_NAME` automatically if it does not exist. The MySQL account must have `CREATE DATABASE` privilege.
   - Never commit `.env` or share database passwords.
4. Install dependencies:

   ```bash
   npm install
   ```

5. Start the frontend and backend together:

   ```bash
   npm run dev:all
   ```

6. Open the frontend at `http://localhost:5173`. The API health check is `http://localhost:4000/api/health` and should report `{"ok":true,"database":"mysql",...}`.

## Existing JSON data migration

On the first startup where `data/store.json` exists, the backend:

1. Reads the existing JSON store without modifying it.
2. Creates a timestamped `data/store.json.pre-mysql-*.bak` backup.
3. Imports users, sessions, per-user data, SOS events, and notification records in one MySQL transaction.
4. Records a migration marker so the same import is not repeated on later startups.

If migration fails, the transaction is rolled back and the original JSON file remains untouched. Do not delete `data/store.json` or its backup until you have checked the migrated records. If a migration needs to be retried after a confirmed rollback, inspect/remove the `legacy-json-store-v1` row from `schema_migrations` only after verifying the target tables; do not clear the database blindly.

If MySQL already contains a record with the same primary key/email, migration uses `INSERT IGNORE` to avoid overwriting it. Review such collisions before treating the migration as complete.

## Existing API routes backed by MySQL

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `PUT /api/profile`
- `GET /api/data/:key`
- `PUT /api/data/:key`
- `GET /api/sos`
- `POST /api/sos`
- `POST /api/sos/:id/location`
- `PATCH /api/sos/:id`
- `GET /api/notifications`
- `GET /api/evidence`
- `POST /api/evidence` (create an evidence recording session)
- `POST /api/evidence/:id/chunks` (upload recording chunks)
- `POST /api/evidence/:id/complete` (finalize a recording)
- `GET /api/evidence/:id/file` (authenticated playback)
- `DELETE /api/evidence/:id`
- `GET /api/health`

The existing frontend's current data keys (`guardians`, `community-reports`, and `profile`) remain supported by the generic per-user data endpoint. Authentication is still bearer-token based; passwords remain salted scrypt hashes.

## Database tables

- `users` — account and password hash fields
- `sessions` — bearer sessions and expiry
- `user_data` — existing per-user JSON payloads keyed by the current app data key
- `sos_events` — SOS event fields plus the complete event JSON payload
- `notifications` — existing notification records and payloads
- `schema_migrations` — one-time legacy import marker

## API smoke / integration test

With MySQL running and the app server started in another terminal:

```bash
npm run test:api
```

This test creates a uniquely named temporary account and checks health, signup, authenticated profile, user-data persistence, SOS create/list/resolve, notifications, logout, and rejection of a logged-out session. It creates test rows in the configured database; use a development database, not production.

## Existing notification behaviour

The existing ntfy integration remains optional. Configure `NTFY_TOPIC` and subscribe to the same topic in the ntfy app to receive demo push notifications. This is not SMS. A public ntfy topic is not private; do not send sensitive personal or medical details through it.

## Notes

- The frontend UI and feature set are not changed by this backend migration.
- MySQL stores the existing browser-supplied location and app payloads; this does not add wearable/GNSS hardware integration.
- Audio/video evidence is uploaded to the authenticated backend in chunks while recording; see Persistent Evidence Vault storage below.
- Use HTTPS, restricted database credentials, backups, and appropriate privacy/security controls before any public deployment.

## Persistent Evidence Vault storage

SOS and manual audio/video recordings are uploaded to the authenticated API in small chunks while recording. The API stores media files under `evidence-storage/` in the backend project folder and stores ownership, SOS linkage, MIME type, duration, size, and status in the MySQL `evidence_files` table. The Evidence Vault loads the saved recordings from the API after login; media is served only to the authenticated owner. Deleting an item removes both its media file and database row.

Keep the `evidence-storage/` folder in backups. It is local server storage, not cloud storage. If the browser or network stops unexpectedly, chunks already uploaded remain as a partial/interrupted evidence item; the final duration/status is set when the user stops recording normally. Camera and microphone permission are required; video falls back to audio if camera access is unavailable.

