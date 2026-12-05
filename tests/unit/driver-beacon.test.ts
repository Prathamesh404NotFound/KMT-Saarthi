import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DRIVER_GPS_TTL_MS,
  DriverRtdbStore,
  validateDriverGpsPayload,
} from '../../src/lib/driverBeacon';
import {DriverAssignmentManager, INITIAL_DEMO_DRIVERS} from '../../src/lib/driverAssignment';
import {DEMO_BUSES, DEMO_ROUTES} from '../../src/data/demo/demoData';

test('Driver Smartphone GPS Validation: accepts valid Kolhapur coordinates and rejects out-of-bounds or expired payloads', () => {
  const now = 1_700_000_000_000;

  const valid = validateDriverGpsPayload(
    {
      busId: 'DEMO-BUS-01',
      routeId: 'R-101',
      latitude: 16.704987,
      longitude: 74.243253,
      speedKmh: 28,
      bearing: 95,
      timestamp: new Date(now - 2_000).toISOString(),
    },
    now
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.sanitized?.busId, 'DEMO-BUS-01');

  const badLat = validateDriverGpsPayload(
    {
      busId: 'DEMO-BUS-01',
      latitude: 112.5,
      longitude: 74.24,
    },
    now
  );
  assert.equal(badLat.ok, false);

  const expiredPayload = validateDriverGpsPayload(
    {
      busId: 'DEMO-BUS-01',
      latitude: 16.7,
      longitude: 74.24,
      timestamp: new Date(now - DRIVER_GPS_TTL_MS - 5_000).toISOString(),
    },
    now
  );
  assert.equal(expiredPayload.ok, false);
});

test('DriverRtdbStore: overwrites in-place without retaining historical GPS trails and enforces 120s TTL data-expiry policy', () => {
  const store = new DriverRtdbStore(120_000);
  const t0 = 1_700_000_000_000;

  const first = store.upsertPosition(
    {
      busId: 'DEMO-BUS-01',
      routeId: 'R-101',
      latitude: 16.701,
      longitude: 74.241,
    },
    'driver@kmt.local',
    t0
  );
  assert.equal(first.ok, true);
  assert.equal(store.getActivePositions(t0).length, 1);

  // Second upload 4s later overwrites the single node (no historical raw GPS trail retained)
  const second = store.upsertPosition(
    {
      busId: 'DEMO-BUS-01',
      routeId: 'R-101',
      latitude: 16.703,
      longitude: 74.243,
    },
    'driver@kmt.local',
    t0 + 4_000
  );
  assert.equal(second.ok, true);
  const activeAt4s = store.getActivePositions(t0 + 4_000);
  assert.equal(activeAt4s.length, 1);
  assert.equal(activeAt4s[0].latitude, 16.703);
  assert.equal(activeAt4s[0].source, 'authorised-driver-device');
  assert.equal(activeAt4s[0].trackingMode, 'live');

  // After 120s TTL window elapses without new uploads, data-expiry policy purges raw GPS record automatically
  const activeAfterTtl = store.getActivePositions(t0 + 4_000 + 120_001);
  assert.equal(activeAfterTtl.length, 0);
});

test('DriverAssignmentManager: assigns driver to bus, enforces 1-to-1 bus reassignment, and unassigns cleanly', () => {
  const manager = new DriverAssignmentManager(INITIAL_DEMO_DRIVERS, DEMO_BUSES);

  // Assign DRV-103 to DEMO-BUS-01 (currently held by DRV-101)
  const res = manager.assignDriverToBus({
    driverId: 'DRV-103',
    busId: 'DEMO-BUS-01',
    routeId: 'DEMO-ROUTE-01',
    assignedBy: 'admin@kmt.local',
    buses: DEMO_BUSES,
    routes: DEMO_ROUTES,
  });
  assert.equal(res.ok, true);
  assert.equal(res.driver?.assignedBusId, 'DEMO-BUS-01');

  // DRV-101 should have been automatically released to 'available'
  const drv101 = manager.findDriverByEmailOrId('DRV-101');
  assert.equal(drv101?.assignedBusId, null);
  assert.equal(drv101?.status, 'available');

  // Unassign DRV-103
  const unassignRes = manager.unassignDriver('DRV-103');
  assert.equal(unassignRes.ok, true);
  assert.equal(unassignRes.driver?.assignedBusId, null);
});
