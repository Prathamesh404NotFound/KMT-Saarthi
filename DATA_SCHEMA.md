# Data Schema — KMT Saarthi

All domain models are strictly typed in `src/models/types.ts` and validated with Zod schemas in `src/lib/validation.ts`.

## Core Entities

| Entity | Key Fields | Notes |
| --- | --- | --- |
| `Stop` | `id`, `name`, `nameMr`, `nameHi`, `latitude`, `longitude`, `servedRouteIds`, `active`, `verificationStatus`, `dataSource` | Coordinates validated within valid WGS-84 bounds (Kolhapur bounds helper provided). |
| `Route` | `id`, `routeNumber`, `name`, `nameMr`, `nameHi`, `originStopId`, `destinationStopId`, `orderedStopIds[]`, `estimatedDurationMinutes`, `serviceDays[]`, `operatingStatus`, `verificationStatus` | `orderedStopIds` must contain at least 2 existing stops. Archived/suspended routes are excluded from planning. |
| `Bus` | `id`, `vehicleNumber`, `displayName`, `routeIds[]`, `active`, `trackingEnabled`, `capacity`, `dataSource` | Demo vehicles use `DEMO-BUS-*` and `DEMO-VEH-*` identifiers. |
| `ScheduleEntry` | `id`, `routeId`, `stopId`, `tripId`, `departureTime`, `arrivalTime`, `serviceDayType`, `effectiveFrom`, `effectiveUntil`, `active` | Times stored strictly as local Indian Standard Time (`Asia/Kolkata`) `HH:mm` strings — never UTC `Date` objects. |
| `BusPosition` | `busId`, `latitude`, `longitude`, `bearing`, `speedKmh`, `timestamp`, `receivedAt`, `source`, `trackingMode`, `routeId`, `nextStopId` | `source` distinguishes `official-kmt`, `authorised-vendor`, `authorised-driver-device`, and `demo-simulator`. |
| `ServiceAlert` | `id`, `title/Mr/Hi`, `description/Mr/Hi`, `severity`, `affectedRouteIds[]`, `affectedStopIds[]`, `startAt`, `endAt`, `status`, `publishedBy` | Effective status auto-evaluates `scheduled` and `expired` windows without losing original status history. |
| `AppSettings` | `demoModeEnabled`, `freshnessThresholds`, `mapProvider`, `defaultVerificationStatus`, `announcement`, `defaultLanguage`, `transferBufferMinutes` | Safe non-secret public configuration only. |
| `ImportRecord` & `AuditLogEntry` | Provenance metadata (`fileName`, `importType`, `importedCount`, `rejectedCount`, `importingAdmin`) and immutable audit entries | Stored server-side; accessible only to authenticated admins. |

## Verification & Provenance Model
Every public transit record tracks `verificationStatus` (`verified` | `unverified` | `demo`) and `DataProvenance` (`sourceName`, `sourceType`, `importedAt`, `lastVerifiedAt`). Passengers always see transparent tags distinguishing demo, unverified, and verified data.
