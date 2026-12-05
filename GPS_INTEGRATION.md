# GPS & Telemetry Integration Guide — KMT Saarthi

## Provider Abstraction (`src/services/tracking/TrackingProviders.ts`)
KMT Saarthi decouples UI maps from telemetry sources using the `TrackingProvider` interface:
- `getProviderStatus(): Promise<ProviderStatus>`
- `subscribeToPositions(callback): () => void`
- `getLatestPositions(): Promise<BusPosition[]>`

### 1. `DemoTrackingProvider`
Used when `settings.demoModeEnabled` is `true`. Interpolates synthetic bus positions smoothly along active demo route coordinates, intentionally simulates a stale signal (`DEMO-BUS-05`) to verify staleness warnings, pauses immediately when offline, and tags every payload with `source: 'demo-simulator'`. Demo signals are **never** rendered as `LIVE`.

### 2. `OfficialTrackingProvider`
Connects only through server-side proxy routes (`/api/tracking/provider-status`, and in production a backend `/api/tracking/live` proxy). Browser clients never hold private vendor API keys.

## Connecting an Authorised KMT GPS Feed
1. Configure server environment variables (never prefix with `VITE_`):
   - `OFFICIAL_GPS_API_BASE_URL` — Authorised KMT or approved VLTS/AIS-140 telemetry endpoint.
   - `OFFICIAL_GPS_API_KEY` — Server-side bearer or API credential.
2. Implement server-side polling/webhook ingestion in `server.ts` (or a dedicated Cloud Function/worker writing to Firebase Realtime Database under `/liveBusPositions/$busId` per `database.rules.json`), mapping vendor payloads into `BusPosition` objects with `source: 'official-kmt'` or `'authorised-vendor'`.
3. In the Admin Dashboard (`/admin/settings`), disable **Demo Mode** once verified official feeds are streaming.
4. Verify signal health in `/admin/telemetry`.

## Signal Freshness Thresholds (`src/lib/freshness.ts`)
- **Live**: `source !== 'demo-simulator'`, online, and `age <= freshSeconds` (default 60s).
- **Delayed**: `freshSeconds < age <= delayedSeconds` (default 180s).
- **Stale**: `age > delayedSeconds` or offline.
- **Unavailable**: No signal or invalid timestamp.
