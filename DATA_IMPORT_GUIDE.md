# Data Import & Export Guide — KMT Saarthi

## Supported Formats
- **CSV (RFC-4180)**: Comma-separated with optional quoted fields. Multi-value arrays (`orderedStopIds`, `routeIds`, `serviceDays`, `affectedRouteIds`, `affectedStopIds`) use `|` or `;` delimiters (e.g., `DEMO-STOP-01|DEMO-STOP-02|DEMO-STOP-03`).
- **JSON**: Either a JSON array `[...]` or an object `{ "records": [...] }`.

## Required Import Order
To satisfy cross-reference checks, import datasets in this order:
1. **Stops** (`id,name,nameMr,nameHi,latitude,longitude,address,active,verificationStatus`)
2. **Routes** (`id,routeNumber,name,nameMr,nameHi,originStopId,destinationStopId,orderedStopIds,estimatedDurationMinutes,serviceDays,operatingStatus,verificationStatus`)
3. **Buses** (`id,vehicleNumber,displayName,routeIds,active,trackingEnabled,capacity`)
4. **Schedules** (`id,routeId,stopId,tripId,departureTime,serviceDayType,effectiveFrom,effectiveUntil,active`) — times must match `HH:mm` (IST)
5. **Service Alerts** (`id,title,titleMr,titleHi,description,descriptionMr,descriptionHi,severity,affectedRouteIds,affectedStopIds,status`)

## Dry-Run Validation Workflow
1. Open `/admin/import`, choose the dataset type, verification tag (`unverified` recommended until reviewed), and source provenance description.
2. Upload a `.csv` or `.json` file (or click **Load Sample CSV** to inspect the exact columns).
3. Click **Validate & Preview Import**. The validator checks Zod schemas, WGS-84 coordinates, duplicate IDs in the file, existing ID overwrites (warnings), and stop/route cross-references.
4. Review the row-by-row report and click **Confirm & Commit** to persist valid rows with provenance metadata and audit logging.

## Exports
CSV and JSON exports in `/admin/import` contain only public transit records and never include administrator credentials, tokens, or server environment variables.
