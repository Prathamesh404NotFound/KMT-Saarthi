import type {Bus, Route} from '../models/types';

export type DriverDutyStatus = 'available' | 'assigned' | 'off_duty';

export interface DriverProfile {
  id: string;
  name: string;
  email: string;
  employeeCode: string;
  licenseNumber: string;
  phone: string;
  status: DriverDutyStatus;
  assignedBusId: string | null;
  assignedRouteId: string | null;
  shiftWindow: string;
  updatedAt: string;
}

export interface DriverBusAssignment {
  id: string;
  driverId: string;
  driverName: string;
  driverEmail: string;
  busId: string;
  vehicleNumber: string;
  routeId: string;
  assignedBy: string;
  assignedAt: string;
  status: 'active' | 'ended';
}

export const INITIAL_DEMO_DRIVERS: DriverProfile[] = [
  {
    id: 'DRV-101',
    name: 'Ramesh Patil',
    email: 'driver.demo@kmt-saarthi.local',
    employeeCode: 'KMT-DRV-101',
    licenseNumber: 'MH-09-2016-004821',
    phone: '+91 98230 11201',
    status: 'assigned',
    assignedBusId: 'DEMO-BUS-01',
    assignedRouteId: 'DEMO-ROUTE-01',
    shiftWindow: '06:00 IST – 14:00 IST (Morning Shift)',
    updatedAt: '2026-03-01T06:00:00.000Z',
  },
  {
    id: 'DRV-102',
    name: 'Suresh Jadhav',
    email: 'suresh.jadhav@kmt-saarthi.local',
    employeeCode: 'KMT-DRV-102',
    licenseNumber: 'MH-09-2018-009314',
    phone: '+91 98230 11202',
    status: 'assigned',
    assignedBusId: 'DEMO-BUS-02',
    assignedRouteId: 'DEMO-ROUTE-02',
    shiftWindow: '07:00 IST – 15:00 IST (Morning Shift)',
    updatedAt: '2026-03-01T07:00:00.000Z',
  },
  {
    id: 'DRV-103',
    name: 'Mahesh Kadam',
    email: 'mahesh.kadam@kmt-saarthi.local',
    employeeCode: 'KMT-DRV-103',
    licenseNumber: 'MH-09-2019-003190',
    phone: '+91 98230 11203',
    status: 'available',
    assignedBusId: null,
    assignedRouteId: null,
    shiftWindow: '14:00 IST – 22:00 IST (Evening Shift)',
    updatedAt: '2026-03-01T08:00:00.000Z',
  },
  {
    id: 'DRV-104',
    name: 'Prakash Shinde',
    email: 'prakash.shinde@kmt-saarthi.local',
    employeeCode: 'KMT-DRV-104',
    licenseNumber: 'MH-09-2015-007712',
    phone: '+91 98230 11204',
    status: 'available',
    assignedBusId: null,
    assignedRouteId: null,
    shiftWindow: '14:00 IST – 22:00 IST (Evening Shift)',
    updatedAt: '2026-03-01T08:00:00.000Z',
  },
];

export class DriverAssignmentManager {
  private drivers: DriverProfile[];
  private assignments: DriverBusAssignment[] = [];

  constructor(initialDrivers: DriverProfile[] = INITIAL_DEMO_DRIVERS, buses: Bus[] = []) {
    this.drivers = structuredClone(initialDrivers);
    const busMap = new Map(buses.map((b) => [b.id, b]));
    for (const drv of this.drivers) {
      if (drv.status === 'assigned' && drv.assignedBusId && drv.assignedRouteId) {
        const bus = busMap.get(drv.assignedBusId);
        this.assignments.push({
          id: `ASN-INIT-${drv.id}`,
          driverId: drv.id,
          driverName: drv.name,
          driverEmail: drv.email,
          busId: drv.assignedBusId,
          vehicleNumber: bus?.vehicleNumber || drv.assignedBusId,
          routeId: drv.assignedRouteId,
          assignedBy: 'system@kmt-saarthi.local',
          assignedAt: drv.updatedAt,
          status: 'active',
        });
      }
    }
  }

  public getDrivers(): DriverProfile[] {
    return structuredClone(this.drivers);
  }

  public getActiveAssignments(): DriverBusAssignment[] {
    return this.assignments.filter((a) => a.status === 'active');
  }

  public getAllAssignments(): DriverBusAssignment[] {
    return structuredClone(this.assignments);
  }

  public findDriverByEmailOrId(identifier: string): DriverProfile | null {
    const norm = identifier.trim().toLowerCase();
    const found =
      this.drivers.find((d) => d.id.toLowerCase() === norm || d.email.toLowerCase() === norm) ??
      this.drivers[0] ??
      null;
    return found ? structuredClone(found) : null;
  }

  /**
   * Assigns a driver to a specific bus and route.
   * Ensures 1-to-1 integrity by ending any prior active assignment for either the driver or the bus.
   */
  public assignDriverToBus(params: {
    driverId: string;
    busId: string;
    routeId?: string;
    assignedBy: string;
    buses: Bus[];
    routes: Route[];
    nowIso?: string;
  }): {ok: boolean; error?: string; driver?: DriverProfile; assignment?: DriverBusAssignment} {
    const now = params.nowIso || new Date().toISOString();
    const driverIdx = this.drivers.findIndex((d) => d.id === params.driverId);
    if (driverIdx === -1) {
      return {ok: false, error: `Driver "${params.driverId}" not found.`};
    }

    const driver = this.drivers[driverIdx];
    if (driver.status === 'off_duty') {
      return {ok: false, error: `Driver "${driver.name}" is currently marked Off Duty.`};
    }

    const bus = params.buses.find((b) => b.id === params.busId);
    if (!bus) {
      return {ok: false, error: `Bus "${params.busId}" not found.`};
    }
    if (!bus.active) {
      return {ok: false, error: `Bus "${bus.displayName}" is inactive and cannot be assigned.`};
    }

    const resolvedRouteId = params.routeId?.trim() || bus.routeIds[0] || '';
    const route = params.routes.find((r) => r.id === resolvedRouteId);
    if (!route) {
      return {ok: false, error: `Route "${resolvedRouteId}" not found for this assignment.`};
    }

    // Release any other driver currently assigned to this target bus
    for (const d of this.drivers) {
      if (d.id !== driver.id && d.assignedBusId === bus.id) {
        d.assignedBusId = null;
        d.assignedRouteId = null;
        d.status = 'available';
        d.updatedAt = now;
      }
    }

    // End any previous active assignment records for this driver or this bus
    for (const asn of this.assignments) {
      if (asn.status === 'active' && (asn.driverId === driver.id || asn.busId === bus.id)) {
        asn.status = 'ended';
      }
    }

    driver.assignedBusId = bus.id;
    driver.assignedRouteId = route.id;
    driver.status = 'assigned';
    driver.updatedAt = now;

    const newAssignment: DriverBusAssignment = {
      id: `ASN-${Date.now()}-${driver.id}`,
      driverId: driver.id,
      driverName: driver.name,
      driverEmail: driver.email,
      busId: bus.id,
      vehicleNumber: bus.vehicleNumber,
      routeId: route.id,
      assignedBy: params.assignedBy,
      assignedAt: now,
      status: 'active',
    };

    this.assignments.unshift(newAssignment);

    return {
      ok: true,
      driver: structuredClone(driver),
      assignment: structuredClone(newAssignment),
    };
  }

  public unassignDriver(
    driverId: string,
    nowIso: string = new Date().toISOString()
  ): {ok: boolean; error?: string; driver?: DriverProfile} {
    const driver = this.drivers.find((d) => d.id === driverId);
    if (!driver) {
      return {ok: false, error: `Driver "${driverId}" not found.`};
    }

    driver.assignedBusId = null;
    driver.assignedRouteId = null;
    driver.status = 'available';
    driver.updatedAt = nowIso;

    for (const asn of this.assignments) {
      if (asn.status === 'active' && asn.driverId === driver.id) {
        asn.status = 'ended';
      }
    }

    return {ok: true, driver: structuredClone(driver)};
  }
}
