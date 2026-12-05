# Deployment Guide — KMT Saarthi

## 1. Local & Containerised Node.js Deployment (Default)
KMT Saarthi ships with an Express + Vite full-stack server (`server.ts`) listening on port `3000` (configurable via `PORT`).

```bash
npm install
npm run typecheck
npm run test
npm run build
NODE_ENV=production npm run start
```

In production (`NODE_ENV=production`), `server.ts` serves the built PWA assets from `dist/` along with `/api/transit/*`, `/api/tracking/*`, and `/api/admin/*`.

### Required Production Environment Variables
- `NODE_ENV=production`
- `ADMIN_EMAIL` and `ADMIN_PASSCODE` (recommended over first-run claim in production)
- `OFFICIAL_GPS_API_BASE_URL` and `OFFICIAL_GPS_API_KEY` (when authorised KMT GPS feed is available)

## 2. Optional Firebase Deployment
Firebase provisioning was skipped during initial setup, so the app runs out-of-the-box on the Express backend with demo data. If KMT later adopts Firebase:
1. Create a Firebase project with Authentication (Email/Password), Cloud Firestore, and Realtime Database.
2. Assign server-side custom claims (`{ admin: true }`) to authorised KMT administrator UIDs and create corresponding `adminRoles/{uid}` documents with `{ active: true }`.
3. Deploy the included reference rules and hosting config:
   ```bash
   firebase deploy --only firestore:rules,database,hosting
   ```
4. Replace the in-memory store in `server.ts` (or connect verified client SDK read listeners) with Firestore / Realtime Database while keeping private GPS vendor credentials strictly inside Cloud Functions or the Express backend.

## 3. PWA & HTTPS Requirements
Service workers, geolocation (`Nearby Stops`), and Web Push / Notification APIs require HTTPS in production (`localhost` is treated as a secure context during local testing).
