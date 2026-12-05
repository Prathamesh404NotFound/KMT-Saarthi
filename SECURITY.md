# Security Architecture — KMT Saarthi

## 1. Threat Model & Trust Boundaries
- **Public Passengers**: Unauthenticated, read-only access to public transit schedules, stops, routes, active alerts, and sanitised vehicle positions. Zero access to admin routes, audit logs, or write endpoints.
- **Administrators**: Server-verified sessions only. All mutating `/api/admin/*` routes enforce `requireAdmin` middleware validating HMAC-SHA256 signed Bearer tokens against expiration and a server-side revocation list.

## 2. Authentication & Session Storage
- **No Hardcoded Passwords**: When `ADMIN_PASSCODE` is not provided via environment variable, the server starts in `unclaimed` mode and requires a one-time atomic first-run administrator setup (`POST /api/admin/auth/bootstrap`).
- **Password Hashing**: Claimed administrator passwords are salted with 16 random bytes and hashed using Node's `crypto.scryptSync` and verified via `crypto.timingSafeEqual`.
- **In-Memory Token Storage**: Admin Bearer tokens are stored strictly in React state (`AuthContext`), never in `localStorage` or `sessionStorage`, mitigating persistence on shared workstations.
- **PWA Cache Isolation**: Workbox explicitly configures `/api/admin/*` with `NetworkOnly` so authenticated responses are never stored in browser caches.

## 3. Input Validation & Safe Rendering
- Every API mutation is validated with strict Zod schemas (`src/lib/validation.ts`) enforcing coordinate ranges, `HH:mm` IST time format, string lengths, and referential integrity (routes referencing valid stops, schedules referencing valid routes and stops).
- All UI rendering uses React JSX text bindings without `dangerouslySetInnerHTML`.
- User geolocation in the Bus Stops Explorer is strictly explicit opt-in (button-triggered) and coordinates are never stored or transmitted to the backend.
- Browser notification permission is strictly opt-in from `/alerts` and never auto-requested on page load.

## 4. Secret Hygiene
- Private vendor GPS keys (`OFFICIAL_GPS_API_KEY`, `OFFICIAL_GPS_API_BASE_URL`) and admin environment credentials (`ADMIN_PASSCODE`) remain strictly server-side in `process.env`.
- Admin exports (`CSV` / `JSON`) export only public transit tables and never include credentials, tokens, or environment settings.

## 5. Reference Firebase Security Rules
Reference rules for future Firebase Firestore (`firestore.rules`) and Realtime Database (`database.rules.json`) deployments are included in the repository root. They require server-assigned custom claims (`request.auth.token.admin == true`) paired with active `adminRoles/{uid}` membership, block draft alerts from public read, and make `auditLogs` append-only.
