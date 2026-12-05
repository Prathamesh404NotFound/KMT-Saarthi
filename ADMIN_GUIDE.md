# Administration Guide — KMT Saarthi

## 1. Accessing the Admin Dashboard
Navigate to `/admin`. Unauthenticated requests redirect to `/admin/login`.

### First-Run Setup vs Environment Policy
- **Unclaimed Server (Default local/demo run)**: On first visit to `/admin/login`, enter an administrator email and a strong password (minimum 8 characters) to complete the one-time server bootstrap (`POST /api/admin/auth/bootstrap`). Subsequent logins require those credentials.
- **Environment Policy (Production)**: Set `ADMIN_EMAIL` and `ADMIN_PASSCODE` in server environment variables so credentials are controlled by secret management instead of first-run claim.
- **Sessions**: Bearer tokens live strictly in memory; refreshing or closing the browser requires signing in again.

## 2. Managing Transit Data
- **Overview (`/admin`)**: Fleet counts, active alerts, unverified records, latest import summary, and recent audit activity.
- **Stops (`/admin/stops`)**: Create/edit multilingual stop names (`en`, `mr`, `hi`), pick coordinates interactively on the Kolhapur map, set verification status, or safely archive stops without breaking historical route IDs.
- **Routes (`/admin/routes`)**: Build ordered stop sequences (move stops up/down), configure operating status (`active`, `partial`, `suspended`, `archived`), and mark verification status.
- **Buses (`/admin/buses`)**: Add/edit fleet vehicles, assign routes, toggle tracking eligibility, and deactivate retired buses.
- **Schedules (`/admin/schedules`)**: Add or delete departures in strict IST 24-hour `HH:mm` format per route, stop, and service day type (`weekday`, `weekend`, `holiday`, `daily`).
- **Alerts (`/admin/alerts`)**: Draft, schedule, publish, or resolve multilingual service advisories. Always inspect the live **Passenger-Facing Preview** card and confirm before publishing.
- **Telemetry (`/admin/telemetry`)**: Monitor active client provider health, authorised server proxy status, and per-bus GPS freshness.
- **Data Import & Export (`/admin/import`)**: Validate CSV/JSON files via dry-run preview before committing, view import provenance history, and export sanitised transit tables.
- **Settings (`/admin/settings`)**: Adjust safe operational settings (demo mode toggle, freshness thresholds, map tiles, transfer buffer, optional announcement).
