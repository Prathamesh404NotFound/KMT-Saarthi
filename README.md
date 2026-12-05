# KMT Saarthi

**Independent concept/demo; not an official KMT service unless approved.**

KMT Saarthi is a mobile-first, installable Progressive Web Application (PWA) for public transport information in Kolhapur, Maharashtra, India (Kolhapur Municipal Transport — KMT), built with React, Vite, TypeScript, Tailwind CSS, Leaflet, and an Express API server.

## Scope & Core Modules

### Passenger Application (`/`)
1. **Live Bus Tracking (`/track`)** — Interactive Leaflet map with route filter, clearly labelled `LIVE` / `DEMO` / `DELAYED` / `STALE` / `UNAVAILABLE` indicators, configurable freshness thresholds, vehicle details panel, accessible text fallback, and honest offline behaviour.
2. **Smart Journey Planner (`/plan`)** — Multilingual stop autocomplete (English, Marathi, Hindi), swap control, direct and 1-transfer graph routing with IST schedule lookup, configurable transfer buffer, step-by-step itinerary, and journey map.
3. **Bus Stops Explorer (`/stops`, `/stops/:stopId`)** — Searchable directory in English/Marathi/Hindi, list/map toggle, explicit opt-in nearby stops (Haversine distance), serving routes, IST departures, shareable URL, and printable stop QR code.
4. **Routes & Timetables (`/routes`, `/routes/:routeId`)** — Route directory, ordered stop timeline, route polyline map, weekday/weekend IST departures, and honest unavailable-schedule notices (`DEMO-ROUTE-05` intentionally has no schedules).
5. **Service Alerts & Notifications (`/alerts`)** — Active/Resolved/All and severity filters, multilingual advisories, linked affected routes/stops, and opt-in browser notifications (never auto-prompted on load).
6. **Offline Support & Accessibility (`/about`)** — Installable PWA (`vite-plugin-pwa`, Workbox), IndexedDB read-only public transit cache with timestamp, honest offline banner, WCAG AA contrast, keyboard navigation, and `prefers-reduced-motion`.

### Protected Administration Dashboard (`/admin`)
- Server-verified authentication (`Authorization: Bearer <token>` stored strictly in React memory; scrypt password hashing + one-time first-run bootstrap or `ADMIN_PASSCODE` env override).
- Modules: Overview (`/admin`), Buses (`/admin/buses`), Routes (`/admin/routes`), Stops with map picker (`/admin/stops`), Schedules (`/admin/schedules`), Alerts with live passenger preview (`/admin/alerts`), Telemetry Monitor (`/admin/telemetry`), CSV/JSON Import (dry-run validation + commit) & Export (`/admin/import`), and Safe Settings (`/admin/settings`).

## Strictly Excluded Features
Ticketing, payments, UPI, wallets, digital passes, seat reservations, passenger complaints/feedback forms, lost-and-found, crowding/cleanliness crowdsourcing, social feeds, user profiles, My Daily Commute, tourism discovery, standalone last-bus finder, voice assistant/search, and separate low-data-mode toggles are deliberately excluded.

## Quick Start

```bash
npm install
npm run dev
```

Available scripts:
- `npm run dev` — Starts the Express API + Vite development server on port `3000`.
- `npm run build` — Builds the production PWA bundle into `dist/`.
- `npm run start` — Runs the production Express server (`node server.ts` / `tsx server.ts`).
- `npm run lint` / `npm run typecheck` — Strict TypeScript check (`tsc --noEmit`).
- `npm run test` — Runs the `node:test` unit test suite (`tests/unit/*.test.ts`).

## Environment Variables
See `.env.example`. Public `VITE_*` variables contain only non-sensitive display/map settings. Server-only secrets (`ADMIN_EMAIL`, `ADMIN_PASSCODE`, `OFFICIAL_GPS_API_BASE_URL`, `OFFICIAL_GPS_API_KEY`) are read exclusively by `server.ts` and are never sent to the browser.

## Data Honesty & Demo Mode
- All demo records use explicit `DEMO-` identifiers (`DEMO-ROUTE-01`, `DEMO-STOP-01`, `DEMO-BUS-01`, `DEMO-VEH-01`).
- Demo buses never display a green `LIVE` badge; they always show `DEMO` or `STALE`.
- No official KMT vehicle numbers, unverified timetables, or synthetic ETAs are fabricated.

## Additional Documentation
- [SECURITY.md](./SECURITY.md) — Authentication, authorisation, secrets, and Firebase security rules.
- [DATA_SCHEMA.md](./DATA_SCHEMA.md) — TypeScript entities, provenance metadata, and IST time rules.
- [GPS_INTEGRATION.md](./GPS_INTEGRATION.md) — `TrackingProvider` contract and official KMT GPS onboarding.
- [ADMIN_GUIDE.md](./ADMIN_GUIDE.md) — First-run admin claim, CRUD workflows, alerts, and safe settings.
- [DATA_IMPORT_GUIDE.md](./DATA_IMPORT_GUIDE.md) — CSV/JSON schema, dry-run validation, and exports.
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Production build, Node/Cloud Run hosting, and optional Firebase deployment.
- [ASSUMPTIONS.md](./ASSUMPTIONS.md) — Architectural assumptions, demo boundaries, and limitations.
