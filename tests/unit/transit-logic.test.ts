import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEMO_ALERTS,
  DEMO_BUSES,
  DEMO_ROUTES,
  DEMO_SCHEDULES,
  DEMO_STOPS,
} from '../../src/data/demo/demoData';
import {planJourneys} from '../../src/services/transit/JourneyPlannerService';
import {evaluatePositionFreshness} from '../../src/lib/freshness';
import {
  calculateBearingDegrees,
  formatCompassDirection,
  haversineDistanceKm,
  isValidCoordinate,
  isWithinKolhapurRegion,
} from '../../src/lib/geo';
import {
  evaluateAlertEffectiveStatus,
  formatLocalTimeDisplay,
  formatMinutesToLocalTime,
  isAlertCurrentlyActive,
  parseLocalTimeToMinutes,
} from '../../src/lib/time';
import {
  filterRoutes,
  getLocalizedRouteName,
  getLocalizedStopName,
  searchStops,
} from '../../src/lib/localized';
import {
  exportRecordsToCsv,
  parseCsvText,
  validateImportDataset,
} from '../../src/lib/importExport';
import type {BusPosition, Route, ScheduleEntry, ServiceAlert} from '../../src/models/types';

test('Journey Planner: finds direct scheduled route between CBS and Rankala Stand', () => {
  const result = planJourneys(DEMO_ROUTES, DEMO_STOPS, DEMO_SCHEDULES, {
    originStopId: 'DEMO-STOP-01',
    destinationStopId: 'DEMO-STOP-05',
    departureMinutes: 8 * 60, // 08:00 IST
    serviceDayType: 'weekday',
    transferBufferMinutes: 5,
  });

  assert.equal(result.status, 'ok');
  assert.ok(result.options.length >= 1);
  assert.equal(result.options[0].transferCount, 0);
  assert.equal(result.options[0].legs[0].routeId, 'DEMO-ROUTE-01');
  assert.equal(result.options[0].hasSchedules, true);
  assert.ok(result.options[0].departureTime);
});

test('Journey Planner: finds valid 1-transfer route (CBS -> Kalamba Ring Road via Rajarampuri/University)', () => {
  const result = planJourneys(DEMO_ROUTES, DEMO_STOPS, DEMO_SCHEDULES, {
    originStopId: 'DEMO-STOP-01', // CBS
    destinationStopId: 'DEMO-STOP-10', // Kalamba Ring Road (DEMO-ROUTE-04)
    departureMinutes: 8 * 60,
    serviceDayType: 'weekday',
    transferBufferMinutes: 5,
  });

  assert.equal(result.status, 'ok');
  const transferOption = result.options.find((opt) => opt.transferCount === 1);
  assert.ok(transferOption, 'Expected a 1-transfer journey option');
  assert.equal(transferOption.legs.length, 2);
  assert.equal(transferOption.legs[0].routeId, 'DEMO-ROUTE-02');
  assert.equal(transferOption.legs[1].routeId, 'DEMO-ROUTE-04');
  assert.ok(transferOption.transferStopId);
  if (transferOption.transferWaitMinutes !== null) {
    assert.ok(transferOption.transferWaitMinutes >= 5);
  }
});

test('Journey Planner: handles same origin and destination honestly', () => {
  const result = planJourneys(DEMO_ROUTES, DEMO_STOPS, DEMO_SCHEDULES, {
    originStopId: 'DEMO-STOP-01',
    destinationStopId: 'DEMO-STOP-01',
    departureMinutes: 9 * 60,
    serviceDayType: 'weekday',
  });
  assert.equal(result.status, 'same_stop');
  assert.equal(result.options.length, 0);
});

test('Journey Planner: handles unknown stop IDs safely', () => {
  const result = planJourneys(DEMO_ROUTES, DEMO_STOPS, DEMO_SCHEDULES, {
    originStopId: 'NON-EXISTENT-STOP',
    destinationStopId: 'DEMO-STOP-05',
    departureMinutes: 9 * 60,
    serviceDayType: 'weekday',
  });
  assert.equal(result.status, 'unknown_stop');
  assert.equal(result.options.length, 0);
});

test('Journey Planner: excludes suspended/archived routes and deduplicates route IDs', () => {
  const archivedClone: Route = {
    ...DEMO_ROUTES[0],
    id: 'DEMO-ROUTE-ARCHIVED',
    operatingStatus: 'archived',
  };
  const duplicateRoutes = [DEMO_ROUTES[0], DEMO_ROUTES[0], archivedClone];

  const result = planJourneys(duplicateRoutes, DEMO_STOPS, DEMO_SCHEDULES, {
    originStopId: 'DEMO-STOP-01',
    destinationStopId: 'DEMO-STOP-05',
    departureMinutes: 8 * 60,
    serviceDayType: 'weekday',
  });

  assert.equal(result.status, 'ok');
  assert.equal(result.options.length, 1);
  assert.equal(result.options[0].legs[0].routeId, 'DEMO-ROUTE-01');
});

test('Journey Planner: handles route with missing timetable honestly without fabricating times', () => {
  // DEMO-ROUTE-05 (CBS -> Market Yard Gate) intentionally has no scheduled timetable entries
  const route5Only = DEMO_ROUTES.filter((r) => r.id === 'DEMO-ROUTE-05');
  const result = planJourneys(route5Only, DEMO_STOPS, DEMO_SCHEDULES, {
    originStopId: 'DEMO-STOP-01',
    destinationStopId: 'DEMO-STOP-11',
    departureMinutes: 10 * 60,
    serviceDayType: 'weekday',
  });

  assert.equal(result.status, 'ok');
  assert.equal(result.options[0].hasSchedules, false);
  assert.equal(result.options[0].departureTime, null);
  assert.equal(result.options[0].arrivalTime, null);
  assert.ok(result.options[0].notes.length > 0);
});

test('Journey Planner: ignores corrupted/reversed timetable entries', () => {
  const badSchedule: ScheduleEntry = {
    id: 'BAD-1',
    routeId: 'DEMO-ROUTE-05',
    stopId: 'DEMO-STOP-01',
    tripId: 'BAD-TRIP',
    departureTime: '99:99',
    serviceDayType: 'weekday',
    effectiveFrom: '2026-01-01',
    effectiveUntil: '2027-12-31',
    active: true,
    dataSource: DEMO_ROUTES[0].dataSource,
    lastVerifiedAt: null,
  };
  const route5Only = DEMO_ROUTES.filter((r) => r.id === 'DEMO-ROUTE-05');
  const result = planJourneys(route5Only, DEMO_STOPS, [badSchedule], {
    originStopId: 'DEMO-STOP-01',
    destinationStopId: 'DEMO-STOP-11',
    departureMinutes: 8 * 60,
    serviceDayType: 'weekday',
  });
  assert.equal(result.status, 'ok');
  assert.equal(result.options[0].hasSchedules, false);
});

test('Multilingual stop search & language fallback', () => {
  const enResults = searchStops(DEMO_STOPS, 'Rankala');
  assert.equal(enResults[0]?.id, 'DEMO-STOP-05');

  const mrResults = searchStops(DEMO_STOPS, 'रंकाळा');
  assert.equal(mrResults[0]?.id, 'DEMO-STOP-05');

  const hiResults = searchStops(DEMO_STOPS, 'बिंदु');
  assert.equal(hiResults[0]?.id, 'DEMO-STOP-03');

  const stopWithoutHi = {...DEMO_STOPS[0], nameHi: ''};
  assert.equal(getLocalizedStopName(stopWithoutHi, 'hi'), stopWithoutHi.name);
  assert.equal(getLocalizedRouteName(DEMO_ROUTES[0], 'mr'), DEMO_ROUTES[0].nameMr);

  const stopsMap = new Map(DEMO_STOPS.map((s) => [s.id, s]));
  const filtered = filterRoutes(DEMO_ROUTES, stopsMap, 'Shivaji University', true);
  assert.ok(filtered.some((r) => r.id === 'DEMO-ROUTE-02'));
});

test('IST local time parsing, formatting, and alert expiry logic', () => {
  assert.equal(parseLocalTimeToMinutes('07:30'), 450);
  assert.equal(parseLocalTimeToMinutes('23:59'), 1439);
  assert.equal(parseLocalTimeToMinutes('24:00'), null);
  assert.equal(formatMinutesToLocalTime(450), '07:30');
  assert.equal(formatLocalTimeDisplay('14:05'), '2:05 PM');
  assert.equal(formatLocalTimeDisplay('00:15'), '12:15 AM');

  const now = Date.parse('2026-06-01T12:00:00Z');
  const expiredAlert: ServiceAlert = {
    ...DEMO_ALERTS[0],
    status: 'active',
    startAt: '2026-05-01T00:00:00Z',
    endAt: '2026-05-15T00:00:00Z',
  };
  assert.equal(evaluateAlertEffectiveStatus(expiredAlert, now), 'expired');
  assert.equal(isAlertCurrentlyActive(expiredAlert, now), false);

  const scheduledAlert: ServiceAlert = {
    ...DEMO_ALERTS[0],
    status: 'active',
    startAt: '2026-06-10T00:00:00Z',
    endAt: '2026-06-20T00:00:00Z',
  };
  assert.equal(evaluateAlertEffectiveStatus(scheduledAlert, now), 'scheduled');

  const activeAlert: ServiceAlert = {
    ...DEMO_ALERTS[0],
    status: 'active',
    startAt: '2026-05-30T00:00:00Z',
    endAt: '2026-06-10T00:00:00Z',
  };
  assert.equal(isAlertCurrentlyActive(activeAlert, now), true);
});

test('GPS freshness evaluation strictly distinguishes live, delayed, stale, demo, and offline', () => {
  const thresholds = {freshSeconds: 60, delayedSeconds: 180};
  const now = Date.parse('2026-06-01T10:00:00Z');

  const officialFresh: BusPosition = {
    busId: 'B1',
    latitude: 16.705,
    longitude: 74.243,
    timestamp: new Date(now - 20_000).toISOString(),
    receivedAt: new Date(now).toISOString(),
    source: 'official-kmt',
    trackingMode: 'live',
  };
  assert.equal(evaluatePositionFreshness(officialFresh, thresholds, now, true).state, 'live');
  assert.equal(evaluatePositionFreshness(officialFresh, thresholds, now, false).state, 'stale');

  const officialDelayed: BusPosition = {
    ...officialFresh,
    timestamp: new Date(now - 120_000).toISOString(),
  };
  assert.equal(evaluatePositionFreshness(officialDelayed, thresholds, now, true).state, 'delayed');

  const officialStale: BusPosition = {
    ...officialFresh,
    timestamp: new Date(now - 300_000).toISOString(),
  };
  assert.equal(evaluatePositionFreshness(officialStale, thresholds, now, true).state, 'stale');

  // Demo signal must NEVER resolve to 'live'
  const demoFresh: BusPosition = {
    ...officialFresh,
    source: 'demo-simulator',
    trackingMode: 'demo',
  };
  assert.equal(evaluatePositionFreshness(demoFresh, thresholds, now, true).state, 'demo');
});

test('Geo validation, Haversine distance, and compass bearing', () => {
  assert.equal(isValidCoordinate(16.705, 74.243), true);
  assert.equal(isValidCoordinate(95, 74.243), false);
  assert.equal(isWithinKolhapurRegion(16.705, 74.243), true);
  assert.equal(isWithinKolhapurRegion(19.076, 72.877), false); // Mumbai outside Kolhapur bounds

  const cbs = DEMO_STOPS[0];
  const rankala = DEMO_STOPS[3];
  const distKm = haversineDistanceKm(cbs.latitude, cbs.longitude, rankala.latitude, rankala.longitude);
  assert.ok(distKm > 2 && distKm < 6, `Expected ~3.5km between CBS and Rankala, got ${distKm}`);

  const bearing = calculateBearingDegrees(16.7, 74.2, 16.75, 74.2);
  assert.ok(formatCompassDirection(bearing).startsWith('N'));
});

test('CSV/JSON Import Validation catches bad coordinates, duplicates, and missing cross-references', () => {
  const existingIds = {
    stops: new Set(DEMO_STOPS.map((s) => s.id)),
    routes: new Set(DEMO_ROUTES.map((r) => r.id)),
    buses: new Set(DEMO_BUSES.map((b) => b.id)),
    schedules: new Set(DEMO_SCHEDULES.map((s) => s.id)),
    alerts: new Set(DEMO_ALERTS.map((a) => a.id)),
  };

  const csvStops = [
    'id,name,nameMr,nameHi,latitude,longitude,active,verificationStatus',
    'NEW-STOP-1,New Stop,नवीन थांबा,नया स्टॉप,16.712,74.241,true,unverified',
    'BAD-COORD-STOP,Bad Stop,खराब,खराब,199.0,74.241,true,unverified',
    'NEW-STOP-1,Dup Stop,दुहेरी,दोहरा,16.712,74.241,true,unverified',
  ].join('\n');

  const parsedRows = parseCsvText(csvStops);
  assert.equal(parsedRows.length, 3);

  const preview = validateImportDataset('stops', 'stops.csv', csvStops, existingIds);
  assert.equal(preview.validRecords.length, 1);
  assert.ok(preview.issues.some((i) => i.row === 2 && i.severity === 'error'));
  assert.ok(preview.issues.some((i) => i.row === 3 && i.field === 'id' && i.severity === 'error'));

  const badScheduleJson = JSON.stringify([
    {
      id: 'SCH-BAD-REF',
      routeId: 'NON-EXISTENT-ROUTE',
      stopId: 'DEMO-STOP-01',
      tripId: 'T1',
      departureTime: '08:00',
      serviceDayType: 'weekday',
      effectiveFrom: '2026-01-01',
      effectiveUntil: '2027-12-31',
      active: true,
    },
  ]);

  const schPreview = validateImportDataset('schedules', 'sch.json', badScheduleJson, existingIds);
  assert.equal(schPreview.validRecords.length, 0);
  assert.ok(schPreview.issues.some((i) => i.field === 'routeId' && i.severity === 'error'));

  const exportedCsv = exportRecordsToCsv(DEMO_STOPS.slice(0, 2));
  assert.ok(exportedCsv.includes('DEMO-STOP-01'));
  assert.ok(!exportedCsv.includes('ADMIN_PASSCODE'));
});
