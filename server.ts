import crypto from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import express, {type NextFunction, type Request, type Response} from 'express';
import dotenv from 'dotenv';
import {z} from 'zod';
import {
  DEMO_ALERTS,
  DEMO_BUSES,
  DEMO_PROVENANCE,
  DEMO_ROUTES,
  DEMO_SCHEDULES,
  DEMO_STOPS,
} from './src/data/demo/demoData';
import {APP_CONFIG} from './src/config/appConfig';
import {
  alertInputSchema,
  busInputSchema,
  routeInputSchema,
  scheduleInputSchema,
  settingsInputSchema,
  stopInputSchema,
} from './src/lib/validation';
import {
  createFullApplicationBackup,
  filterDatasetForExport,
  validateFullBackupForRestore,
} from './src/lib/importExport';
import {isAlertCurrentlyActive} from './src/lib/time';
import {DRIVER_GPS_TTL_MS, DriverRtdbStore} from './src/lib/driverBeacon';
import {DriverAssignmentManager, INITIAL_DEMO_DRIVERS} from './src/lib/driverAssignment';
import type {
  AppSettings,
  AuditLogEntry,
  Bus,
  DataOperationRecord,
  FullApplicationBackup,
  ImportEntityType,
  ImportRecord,
  ImportStrategy,
  Route,
  ScheduleEntry,
  ServiceAlert,
  Stop,
  TransitSnapshot,
} from './src/models/types';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral HMAC signing secret (env override if set; otherwise cryptographically strong runtime key)
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

interface ClaimedAdminCredential {
  email: string;
  salt: string;
  passwordHash: string;
  claimedAt: string;
}

export type UserRole = 'passenger' | 'driver' | 'operator' | 'admin';

interface AdminSessionPayload {
  email: string;
  role: UserRole;
  displayName?: string;
  iat: number;
  exp: number;
  jti: string;
}

let claimedAdmin: ClaimedAdminCredential | null = null;
const revokedTokens = new Set<string>();

// Real-Time Database (RTDB) store for live driver smartphone GPS beacons with 120s TTL data-expiry policy
const driverRtdbStore = new DriverRtdbStore(DRIVER_GPS_TTL_MS);
const trackingSseClients = new Set<Response>();

function broadcastLiveDriverPositions(): void {
  const activePositions = driverRtdbStore.getActivePositions();
  const payload = JSON.stringify({
    positions: activePositions,
    ttlSeconds: Math.round(DRIVER_GPS_TTL_MS / 1000),
    updatedAt: new Date().toISOString(),
  });
  for (const client of trackingSseClients) {
    try {
      client.write(`event: positions\ndata: ${payload}\n\n`);
    } catch {
      trackingSseClients.delete(client);
    }
  }
}

// Automatic data-expiry sweep every 10 seconds so stale GPS data is purged promptly
setInterval(() => {
  const purged = driverRtdbStore.purgeExpired();
  if (purged > 0) {
    broadcastLiveDriverPositions();
  }
}, 10_000).unref();

// Authoritative server-side runtime store initialized with clearly labelled DEMO dataset
let stops: Stop[] = structuredClone(DEMO_STOPS);
let routes: Route[] = structuredClone(DEMO_ROUTES);
let schedules: ScheduleEntry[] = structuredClone(DEMO_SCHEDULES);
let buses: Bus[] = structuredClone(DEMO_BUSES);
let alerts: ServiceAlert[] = structuredClone(DEMO_ALERTS);
let settings: AppSettings = structuredClone(APP_CONFIG.defaultSettings);
let importsHistory: ImportRecord[] = [];
let operationsHistory: DataOperationRecord[] = [];
let lastRecoverySnapshot: FullApplicationBackup | null = null;
let auditLog: AuditLogEntry[] = [];
let lastUpdatedAt = new Date().toISOString();
const driverAssignmentManager = new DriverAssignmentManager(INITIAL_DEMO_DRIVERS, buses);

function recordAudit(
  adminEmail: string,
  actionType: string,
  entityType: AuditLogEntry['entityType'],
  entityId: string,
  summary: string
): void {
  auditLog.unshift({
    id: `AUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    adminEmail,
    actionType,
    entityType,
    entityId,
    timestamp: new Date().toISOString(),
    summary,
  });
  if (auditLog.length > 250) {
    auditLog = auditLog.slice(0, 250);
  }
  lastUpdatedAt = new Date().toISOString();
}

function hashPasswordScrypt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminToken(
  email: string,
  role: UserRole = 'admin',
  displayName?: string
): {token: string; expiresAt: string} {
  const now = Date.now();
  const payload: AdminSessionPayload = {
    email,
    role,
    displayName,
    iat: now,
    exp: now + SESSION_TTL_MS,
    jti: crypto.randomUUID(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return {
    token: `${encoded}.${signature}`,
    expiresAt: new Date(payload.exp).toISOString(),
  };
}

function verifyAdminToken(token: string): AdminSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as AdminSessionPayload;
    if (
      payload.role !== 'admin' &&
      payload.role !== 'operator' &&
      payload.role !== 'driver' &&
      payload.role !== 'passenger'
    ) {
      return null;
    }
    if (Date.now() > payload.exp) return null;
    if (revokedTokens.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

interface AuthenticatedRequest extends Request {
  admin?: AdminSessionPayload;
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({error: 'Administrator authentication required.'});
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyAdminToken(token);
  if (!payload || (payload.role !== 'admin' && payload.role !== 'operator')) {
    res.status(401).json({error: 'Session invalid or expired. Please sign in again.'});
    return;
  }
  req.admin = payload;
  next();
}

function getAuthMode(): 'env' | 'claimed' | 'unclaimed' {
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    return 'env';
  }
  return claimedAdmin ? 'claimed' : 'unclaimed';
}

function syncStopServedRoutes(): void {
  const stopToRoutes = new Map<string, Set<string>>();
  for (const s of stops) {
    stopToRoutes.set(s.id, new Set());
  }
  for (const r of routes) {
    if (r.operatingStatus === 'archived') continue;
    for (const sid of r.orderedStopIds) {
      stopToRoutes.get(sid)?.add(r.id);
    }
  }
  stops = stops.map((s) => ({
    ...s,
    servedRouteIds: Array.from(stopToRoutes.get(s.id) ?? []),
  }));
}

async function createApp(): Promise<express.Express> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '5mb'}));

  // Public read-only transit snapshot (never returns audit logs or private secrets)
  app.get('/api/transit/snapshot', (_req, res) => {
    const payload: TransitSnapshot = {
      routes,
      stops,
      schedules,
      buses,
      alerts: alerts.filter((a) => a.status !== 'draft'),
      settings,
      lastUpdatedAt,
      dataMode: settings.demoModeEnabled ? 'demo' : 'production',
    };
    res.json(payload);
  });

  // Official / Driver Phone GPS Provider configuration status (honest proxy check — never exposes API keys)
  app.get('/api/tracking/provider-status', (_req, res) => {
    const baseUrl = process.env.OFFICIAL_GPS_API_BASE_URL?.trim();
    const apiKey = process.env.OFFICIAL_GPS_API_KEY?.trim();
    const activeDriverBeacons = driverRtdbStore.getActivePositions().length;
    const configured = Boolean((baseUrl && apiKey) || activeDriverBeacons > 0);
    res.json({
      configured,
      activeDriverBeacons,
      ttlSeconds: Math.round(DRIVER_GPS_TTL_MS / 1000),
      mode: configured ? 'official' : settings.demoModeEnabled ? 'demo' : 'unavailable',
      lastCheckedAt: new Date().toISOString(),
      message:
        activeDriverBeacons > 0
          ? `Receiving live GPS telemetry from ${activeDriverBeacons} active driver smartphone(s).`
          : configured
            ? 'Authorised GPS provider endpoint is configured on the server.'
            : 'Driver smartphone GPS stream ready. Using Demo Tracking Simulator for non-transmitting buses.',
    });
  });

  // Public read-only live positions endpoint (purges expired coordinates on every read)
  app.get('/api/tracking/live', (_req, res) => {
    res.json({
      positions: driverRtdbStore.getActivePositions(),
      ttlSeconds: Math.round(DRIVER_GPS_TTL_MS / 1000),
      updatedAt: new Date().toISOString(),
    });
  });

  // Real-time Server-Sent Events (SSE) subscription for passenger maps
  app.get('/api/tracking/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const initialPayload = JSON.stringify({
      positions: driverRtdbStore.getActivePositions(),
      ttlSeconds: Math.round(DRIVER_GPS_TTL_MS / 1000),
      updatedAt: new Date().toISOString(),
    });
    res.write(`event: positions\ndata: ${initialPayload}\n\n`);

    trackingSseClients.add(res);
    req.on('close', () => {
      trackingSseClients.delete(res);
    });
  });

  // Server-side proxy write endpoint for driver smartphone GPS uploads (no RTDB credentials exposed to clients)
  app.post('/api/tracking/driver-beacon', (req: AuthenticatedRequest, res) => {
    let driverEmail = 'driver.phone@kmt-saarthi.local';
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const verified = verifyAdminToken(token);
      if (verified) {
        driverEmail = verified.email;
      }
    } else if (!settings.demoModeEnabled) {
      res.status(401).json({error: 'Driver or operator authentication required in production mode.'});
      return;
    }

    const body = req.body as Record<string, unknown>;
    const busId = typeof body?.busId === 'string' ? body.busId.trim() : '';
    const matchedBus = buses.find((b) => b.id === busId);
    const routeId =
      typeof body?.routeId === 'string' && body.routeId.trim()
        ? body.routeId.trim()
        : matchedBus?.routeIds[0];

    // Automatically resolve nextStopId along the route if not explicitly provided
    let nextStopId =
      typeof body?.nextStopId === 'string' && body.nextStopId.trim()
        ? body.nextStopId.trim()
        : undefined;
    if (!nextStopId && routeId) {
      const route = routes.find((r) => r.id === routeId);
      if (route && route.orderedStopIds.length > 0) {
        nextStopId = route.orderedStopIds[Math.min(1, route.orderedStopIds.length - 1)];
      }
    }

    const result = driverRtdbStore.upsertPosition(
      {
        busId,
        routeId,
        nextStopId,
        latitude: Number(body?.latitude),
        longitude: Number(body?.longitude),
        speedKmh: body?.speedKmh !== undefined ? Number(body.speedKmh) : undefined,
        bearing: body?.bearing !== undefined ? Number(body.bearing) : undefined,
        accuracyMeters: body?.accuracyMeters !== undefined ? Number(body.accuracyMeters) : undefined,
        timestamp: typeof body?.timestamp === 'string' ? body.timestamp : undefined,
      },
      driverEmail
    );

    if (!result.ok || !result.position) {
      res.status(400).json({error: result.error || 'Invalid GPS payload'});
      return;
    }

    broadcastLiveDriverPositions();
    res.json({
      ok: true,
      position: result.position,
      expiresAt: new Date(result.expiresAt!).toISOString(),
      ttlSeconds: Math.round(DRIVER_GPS_TTL_MS / 1000),
    });
  });

  // Immediately purge driver smartphone GPS data when shift/broadcast ends
  app.delete('/api/tracking/driver-beacon/:busId', (req, res) => {
    const busId = req.params.busId;
    const removed = driverRtdbStore.removePosition(busId);
    if (removed) {
      broadcastLiveDriverPositions();
    }
    res.json({ok: true, purged: removed, busId});
  });

  // Admin authentication endpoints
  app.get('/api/admin/auth/status', (_req, res) => {
    const mode = getAuthMode();
    res.json({
      configured: mode !== 'unclaimed',
      mode,
      demoMode: settings.demoModeEnabled,
    });
  });

  const credentialsSchema = z.object({
    email: z.string().email('Enter a valid administrator email address').max(120),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  });

  app.post('/api/admin/auth/bootstrap', (req, res) => {
    if (getAuthMode() !== 'unclaimed') {
      res.status(409).json({
        error: 'Administrator credentials are already configured. Please sign in instead.',
      });
      return;
    }

    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid credentials.'});
      return;
    }

    const email = parsed.data.email.trim().toLowerCase();
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPasswordScrypt(parsed.data.password, salt);
    claimedAdmin = {
      email,
      salt,
      passwordHash,
      claimedAt: new Date().toISOString(),
    };

    const session = signAdminToken(email);
    recordAudit(email, 'BOOTSTRAP_ADMIN', 'auth', email, 'Claimed initial server administrator access');
    res.status(201).json({
      token: session.token,
      admin: {email, role: 'admin', expiresAt: session.expiresAt},
    });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Enter a valid email and password (minimum 8 characters).'});
      return;
    }

    const email = parsed.data.email.trim().toLowerCase();
    const password = parsed.data.password;
    const mode = getAuthMode();

    if (mode === 'unclaimed') {
      res.status(403).json({
        error: 'Administrator setup has not been completed yet. Set up the initial administrator password first.',
      });
      return;
    }

    if (mode === 'env') {
      const envPasscode = process.env.ADMIN_PASSCODE!.trim();
      const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
      const emailOk = !envEmail || safeEqual(email, envEmail);
      const passOk = safeEqual(password, envPasscode);
      if (!emailOk || !passOk) {
        res.status(401).json({error: 'Invalid administrator credentials.'});
        return;
      }
      const session = signAdminToken(email);
      recordAudit(email, 'LOGIN', 'auth', email, 'Administrator signed in via server environment policy');
      res.json({
        token: session.token,
        admin: {email, role: 'admin', expiresAt: session.expiresAt},
      });
      return;
    }

    if (!claimedAdmin || !safeEqual(email, claimedAdmin.email)) {
      res.status(401).json({error: 'Invalid administrator credentials.'});
      return;
    }

    const candidateHash = hashPasswordScrypt(password, claimedAdmin.salt);
    if (!safeEqual(candidateHash, claimedAdmin.passwordHash)) {
      res.status(401).json({error: 'Invalid administrator credentials.'});
      return;
    }

    const session = signAdminToken(email);
    recordAudit(email, 'LOGIN', 'auth', email, 'Administrator signed in');
    res.json({
      token: session.token,
      admin: {email, role: 'admin', expiresAt: session.expiresAt},
    });
  });

  const demoLoginSchema = z.object({
    role: z.enum(['passenger', 'driver', 'operator', 'admin']),
  });

  app.post('/api/admin/auth/demo-login', (req, res) => {
    const parsed = demoLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Select a valid demo role.'});
      return;
    }

    const role = parsed.data.role;
    const roleProfiles: Record<UserRole, {email: string; displayName: string}> = {
      passenger: {
        email: 'commuter.demo@kmt-saarthi.local',
        displayName: 'Demo Passenger (Commuter)',
      },
      driver: {
        email: 'driver.demo@kmt-saarthi.local',
        displayName: 'Ramesh Patil (Demo Bus Driver)',
      },
      operator: {
        email: 'dispatcher.demo@kmt-saarthi.local',
        displayName: 'Demo Dispatcher / Operator',
      },
      admin: {
        email: 'admin.demo@kmt-saarthi.local',
        displayName: 'Demo Transport Administrator',
      },
    };

    const profile = roleProfiles[role];
    const session = signAdminToken(profile.email, role, profile.displayName);
    recordAudit(
      profile.email,
      'DEMO_LOGIN',
      'auth',
      profile.email,
      `Signed in via one-click demo access as ${role.toUpperCase()}`
    );

    res.json({
      token: session.token,
      admin: {
        email: profile.email,
        role,
        displayName: profile.displayName,
        expiresAt: session.expiresAt,
      },
    });
  });

  app.get('/api/admin/auth/me', (req: AuthenticatedRequest, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const payload = verifyAdminToken(token);
    if (!payload) {
      res.status(401).json({error: 'Session invalid or expired.'});
      return;
    }
    res.json({
      admin: {
        email: payload.email,
        role: payload.role,
        displayName: payload.displayName,
        expiresAt: new Date(payload.exp).toISOString(),
      },
    });
  });

  app.post('/api/admin/auth/logout', (req: AuthenticatedRequest, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const verified = verifyAdminToken(token);
      if (verified) {
        revokedTokens.add(verified.jti);
        recordAudit(verified.email, 'LOGOUT', 'auth', verified.email, `User (${verified.role}) signed out`);
      }
    }
    res.json({ok: true});
  });

  // Dedicated Driver Role API: fetch assigned bus, route, stops & live telemetry
  app.get('/api/driver/me', (req: AuthenticatedRequest, res) => {
    let email = 'driver.demo@kmt-saarthi.local';
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const verified = verifyAdminToken(authHeader.slice(7).trim());
      if (verified) {
        email = verified.email;
      }
    }
    const driver = driverAssignmentManager.findDriverByEmailOrId(email);
    if (!driver) {
      res.status(404).json({error: 'Driver profile not found.'});
      return;
    }

    const assignedBus = driver.assignedBusId
      ? buses.find((b) => b.id === driver.assignedBusId) ?? null
      : null;
    const assignedRoute = driver.assignedRouteId
      ? routes.find((r) => r.id === driver.assignedRouteId) ?? null
      : null;
    const orderedStops = assignedRoute
      ? assignedRoute.orderedStopIds
          .map((sid) => stops.find((s) => s.id === sid))
          .filter((s): s is Stop => Boolean(s))
      : [];
    const livePosition = driver.assignedBusId
      ? driverRtdbStore.getActivePositions().find((p) => p.busId === driver.assignedBusId) ?? null
      : null;

    res.json({
      driver,
      assignedBus,
      assignedRoute,
      orderedStops,
      livePosition,
      ttlSeconds: Math.round(DRIVER_GPS_TTL_MS / 1000),
    });
  });

  // Dedicated Driver Role API: report location strictly for the driver's assigned bus
  app.post('/api/driver/location', (req: AuthenticatedRequest, res) => {
    let email = 'driver.demo@kmt-saarthi.local';
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const verified = verifyAdminToken(authHeader.slice(7).trim());
      if (verified) {
        email = verified.email;
      }
    }
    const driver = driverAssignmentManager.findDriverByEmailOrId(email);
    if (!driver || !driver.assignedBusId) {
      res.status(400).json({error: 'No active bus is assigned to this driver.'});
      return;
    }

    const body = req.body as Record<string, unknown>;
    const result = driverRtdbStore.upsertPosition(
      {
        busId: driver.assignedBusId,
        routeId: driver.assignedRouteId ?? undefined,
        nextStopId: typeof body?.nextStopId === 'string' ? body.nextStopId : undefined,
        latitude: Number(body?.latitude),
        longitude: Number(body?.longitude),
        speedKmh: body?.speedKmh !== undefined ? Number(body.speedKmh) : undefined,
        bearing: body?.bearing !== undefined ? Number(body.bearing) : undefined,
        accuracyMeters: body?.accuracyMeters !== undefined ? Number(body.accuracyMeters) : undefined,
        timestamp: typeof body?.timestamp === 'string' ? body.timestamp : undefined,
      },
      driver.email
    );

    if (!result.ok || !result.position) {
      res.status(400).json({error: result.error || 'Invalid GPS payload.'});
      return;
    }

    broadcastLiveDriverPositions();
    res.json({
      ok: true,
      position: result.position,
      expiresAt: new Date(result.expiresAt!).toISOString(),
      ttlSeconds: Math.round(DRIVER_GPS_TTL_MS / 1000),
    });
  });

  // Admin & Operator Driver-to-Bus Assignment APIs
  app.get('/api/admin/assignments', requireAdmin, (_req, res) => {
    res.json({
      drivers: driverAssignmentManager.getDrivers(),
      assignments: driverAssignmentManager.getAllAssignments(),
      buses,
      routes,
      livePositions: driverRtdbStore.getActivePositions(),
    });
  });

  app.post('/api/admin/assignments', requireAdmin, (req: AuthenticatedRequest, res) => {
    const body = req.body as {driverId?: string; busId?: string; routeId?: string};
    const driverId = typeof body?.driverId === 'string' ? body.driverId.trim() : '';
    const busId = typeof body?.busId === 'string' ? body.busId.trim() : '';
    const routeId = typeof body?.routeId === 'string' ? body.routeId.trim() : undefined;

    const result = driverAssignmentManager.assignDriverToBus({
      driverId,
      busId,
      routeId,
      assignedBy: req.admin!.email,
      buses,
      routes,
    });

    if (!result.ok) {
      res.status(400).json({error: result.error || 'Failed to assign driver to bus.'});
      return;
    }

    recordAudit(
      req.admin!.email,
      'ASSIGN_DRIVER_BUS',
      'bus',
      busId,
      `Assigned driver ${result.driver?.name} (${driverId}) to bus ${busId} on route ${result.driver?.assignedRouteId}`
    );

    res.json({
      ok: true,
      driver: result.driver,
      assignment: result.assignment,
      drivers: driverAssignmentManager.getDrivers(),
      assignments: driverAssignmentManager.getAllAssignments(),
    });
  });

  app.delete('/api/admin/assignments/:driverId', requireAdmin, (req: AuthenticatedRequest, res) => {
    const driverId = req.params.driverId;
    const result = driverAssignmentManager.unassignDriver(driverId);
    if (!result.ok) {
      res.status(404).json({error: result.error || 'Driver not found.'});
      return;
    }

    recordAudit(
      req.admin!.email,
      'UNASSIGN_DRIVER_BUS',
      'bus',
      driverId,
      `Unassigned driver ${result.driver?.name} (${driverId})`
    );

    res.json({
      ok: true,
      driver: result.driver,
      drivers: driverAssignmentManager.getDrivers(),
      assignments: driverAssignmentManager.getAllAssignments(),
    });
  });

  // Protected Admin Overview & Audit
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const activeAlertsCount = alerts.filter((a) => isAlertCurrentlyActive(a)).length;
    const unverifiedCount =
      routes.filter((r) => r.verificationStatus === 'unverified').length +
      stops.filter((s) => s.verificationStatus === 'unverified').length;

    res.json({
      stats: {
        totalBuses: buses.length,
        activeBuses: buses.filter((b) => b.active).length,
        trackingEnabledBuses: buses.filter((b) => b.active && b.trackingEnabled).length,
        totalRoutes: routes.length,
        activeRoutes: routes.filter((r) => r.operatingStatus === 'active').length,
        totalStops: stops.length,
        activeStops: stops.filter((s) => s.active).length,
        totalSchedules: schedules.length,
        activeAlerts: activeAlertsCount,
        unverifiedRecords: unverifiedCount,
      },
      latestImport: importsHistory[0] ?? null,
      importsHistory: importsHistory.slice(0, 30),
      operationsHistory: operationsHistory.slice(0, 50),
      hasRecoverySnapshot: Boolean(lastRecoverySnapshot),
      lastRecoverySnapshotAt: lastRecoverySnapshot?.metadata.exportedAt ?? null,
      recentAudit: auditLog.slice(0, 25),
      allAlerts: alerts,
      demoMode: settings.demoModeEnabled,
    });
  });

  // Admin Stops CRUD
  app.post('/api/admin/stops', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = stopInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid stop data'});
      return;
    }
    if (stops.some((s) => s.id === parsed.data.id)) {
      res.status(409).json({error: `Stop ID "${parsed.data.id}" already exists.`});
      return;
    }
    const now = new Date().toISOString();
    const newStop: Stop = {
      ...parsed.data,
      dataSource: {
        sourceName: `Admin Entry (${req.admin!.email})`,
        sourceType: 'admin-manual',
        importedAt: now,
        lastVerifiedAt: parsed.data.verificationStatus === 'verified' ? now : null,
        verificationStatus: parsed.data.verificationStatus,
      },
      lastVerifiedAt: parsed.data.verificationStatus === 'verified' ? now : null,
      createdAt: now,
      updatedAt: now,
    };
    stops.push(newStop);
    syncStopServedRoutes();
    recordAudit(req.admin!.email, 'CREATE_STOP', 'stop', newStop.id, `Created stop ${newStop.name}`);
    res.status(201).json(newStop);
  });

  app.put('/api/admin/stops/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = stops.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Stop not found'});
      return;
    }
    const parsed = stopInputSchema.safeParse({...req.body, id: req.params.id});
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid stop data'});
      return;
    }
    const now = new Date().toISOString();
    const existing = stops[idx];
    const updated: Stop = {
      ...existing,
      ...parsed.data,
      lastVerifiedAt:
        parsed.data.verificationStatus === 'verified' ? now : existing.lastVerifiedAt,
      dataSource: {
        ...existing.dataSource,
        verificationStatus: parsed.data.verificationStatus,
        lastVerifiedAt:
          parsed.data.verificationStatus === 'verified' ? now : existing.lastVerifiedAt,
      },
      updatedAt: now,
    };
    stops[idx] = updated;
    syncStopServedRoutes();
    recordAudit(req.admin!.email, 'UPDATE_STOP', 'stop', updated.id, `Updated stop ${updated.name}`);
    res.json(updated);
  });

  app.delete('/api/admin/stops/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = stops.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Stop not found'});
      return;
    }
    // Archive safely instead of breaking historical route references
    stops[idx] = {...stops[idx], active: false, updatedAt: new Date().toISOString()};
    recordAudit(req.admin!.email, 'ARCHIVE_STOP', 'stop', stops[idx].id, `Archived stop ${stops[idx].name}`);
    res.json({archived: true, stop: stops[idx]});
  });

  // Admin Routes CRUD
  app.post('/api/admin/routes', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = routeInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid route data'});
      return;
    }
    if (routes.some((r) => r.id === parsed.data.id)) {
      res.status(409).json({error: `Route ID "${parsed.data.id}" already exists.`});
      return;
    }
    const stopSet = new Set(stops.map((s) => s.id));
    for (const sid of parsed.data.orderedStopIds) {
      if (!stopSet.has(sid)) {
        res.status(400).json({error: `Referenced stop "${sid}" does not exist.`});
        return;
      }
    }
    const now = new Date().toISOString();
    const newRoute: Route = {
      ...parsed.data,
      dataSource: {
        sourceName: `Admin Entry (${req.admin!.email})`,
        sourceType: 'admin-manual',
        importedAt: now,
        lastVerifiedAt: parsed.data.verificationStatus === 'verified' ? now : null,
        verificationStatus: parsed.data.verificationStatus,
      },
      lastVerifiedAt: parsed.data.verificationStatus === 'verified' ? now : null,
      createdAt: now,
      updatedAt: now,
    };
    routes.push(newRoute);
    syncStopServedRoutes();
    recordAudit(req.admin!.email, 'CREATE_ROUTE', 'route', newRoute.id, `Created route ${newRoute.routeNumber}`);
    res.status(201).json(newRoute);
  });

  app.put('/api/admin/routes/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = routes.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Route not found'});
      return;
    }
    const parsed = routeInputSchema.safeParse({...req.body, id: req.params.id});
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid route data'});
      return;
    }
    const stopSet = new Set(stops.map((s) => s.id));
    for (const sid of parsed.data.orderedStopIds) {
      if (!stopSet.has(sid)) {
        res.status(400).json({error: `Referenced stop "${sid}" does not exist.`});
        return;
      }
    }
    const now = new Date().toISOString();
    const existing = routes[idx];
    const updated: Route = {
      ...existing,
      ...parsed.data,
      lastVerifiedAt:
        parsed.data.verificationStatus === 'verified' ? now : existing.lastVerifiedAt,
      dataSource: {
        ...existing.dataSource,
        verificationStatus: parsed.data.verificationStatus,
      },
      updatedAt: now,
    };
    routes[idx] = updated;
    syncStopServedRoutes();
    recordAudit(req.admin!.email, 'UPDATE_ROUTE', 'route', updated.id, `Updated route ${updated.routeNumber}`);
    res.json(updated);
  });

  app.delete('/api/admin/routes/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = routes.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Route not found'});
      return;
    }
    routes[idx] = {...routes[idx], operatingStatus: 'archived', updatedAt: new Date().toISOString()};
    syncStopServedRoutes();
    recordAudit(req.admin!.email, 'ARCHIVE_ROUTE', 'route', routes[idx].id, `Archived route ${routes[idx].routeNumber}`);
    res.json({archived: true, route: routes[idx]});
  });

  // Admin Buses CRUD
  app.post('/api/admin/buses', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = busInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid bus data'});
      return;
    }
    if (buses.some((b) => b.id === parsed.data.id)) {
      res.status(409).json({error: `Bus ID "${parsed.data.id}" already exists.`});
      return;
    }
    const now = new Date().toISOString();
    const newBus: Bus = {
      ...parsed.data,
      dataSource: {
        sourceName: `Admin Entry (${req.admin!.email})`,
        sourceType: 'admin-manual',
        importedAt: now,
        lastVerifiedAt: null,
        verificationStatus: settings.defaultVerificationStatus,
      },
      createdAt: now,
      updatedAt: now,
    };
    buses.push(newBus);
    recordAudit(req.admin!.email, 'CREATE_BUS', 'bus', newBus.id, `Created bus ${newBus.displayName}`);
    res.status(201).json(newBus);
  });

  app.put('/api/admin/buses/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = buses.findIndex((b) => b.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Bus not found'});
      return;
    }
    const parsed = busInputSchema.safeParse({...req.body, id: req.params.id});
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid bus data'});
      return;
    }
    const updated: Bus = {
      ...buses[idx],
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    buses[idx] = updated;
    recordAudit(req.admin!.email, 'UPDATE_BUS', 'bus', updated.id, `Updated bus ${updated.displayName}`);
    res.json(updated);
  });

  app.delete('/api/admin/buses/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = buses.findIndex((b) => b.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Bus not found'});
      return;
    }
    buses[idx] = {...buses[idx], active: false, trackingEnabled: false, updatedAt: new Date().toISOString()};
    recordAudit(req.admin!.email, 'DEACTIVATE_BUS', 'bus', buses[idx].id, `Deactivated bus ${buses[idx].displayName}`);
    res.json({deactivated: true, bus: buses[idx]});
  });

  // Admin Schedules CRUD
  app.post('/api/admin/schedules', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = scheduleInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid schedule entry'});
      return;
    }
    if (!routes.some((r) => r.id === parsed.data.routeId)) {
      res.status(400).json({error: `Route "${parsed.data.routeId}" does not exist.`});
      return;
    }
    if (!stops.some((s) => s.id === parsed.data.stopId)) {
      res.status(400).json({error: `Stop "${parsed.data.stopId}" does not exist.`});
      return;
    }
    if (schedules.some((s) => s.id === parsed.data.id)) {
      res.status(409).json({error: `Schedule ID "${parsed.data.id}" already exists.`});
      return;
    }
    const now = new Date().toISOString();
    const entry: ScheduleEntry = {
      ...parsed.data,
      dataSource: {
        sourceName: `Admin Entry (${req.admin!.email})`,
        sourceType: 'admin-manual',
        importedAt: now,
        lastVerifiedAt: null,
        verificationStatus: settings.defaultVerificationStatus,
      },
      lastVerifiedAt: null,
    };
    schedules.push(entry);
    recordAudit(
      req.admin!.email,
      'CREATE_SCHEDULE',
      'schedule',
      entry.id,
      `Added ${entry.departureTime} IST on ${entry.routeId} at ${entry.stopId}`
    );
    res.status(201).json(entry);
  });

  app.put('/api/admin/schedules/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = schedules.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Schedule entry not found'});
      return;
    }
    const parsed = scheduleInputSchema.safeParse({...req.body, id: req.params.id});
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid schedule entry'});
      return;
    }
    schedules[idx] = {...schedules[idx], ...parsed.data};
    recordAudit(req.admin!.email, 'UPDATE_SCHEDULE', 'schedule', schedules[idx].id, `Updated schedule ${schedules[idx].id}`);
    res.json(schedules[idx]);
  });

  app.delete('/api/admin/schedules/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = schedules.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Schedule entry not found'});
      return;
    }
    const removed = schedules.splice(idx, 1)[0];
    recordAudit(req.admin!.email, 'DELETE_SCHEDULE', 'schedule', removed.id, `Removed schedule ${removed.id}`);
    res.json({deleted: true});
  });

  // Admin Alerts CRUD
  app.post('/api/admin/alerts', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = alertInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid alert payload'});
      return;
    }
    if (alerts.some((a) => a.id === parsed.data.id)) {
      res.status(409).json({error: `Alert ID "${parsed.data.id}" already exists.`});
      return;
    }
    const now = new Date().toISOString();
    const alert: ServiceAlert = {
      ...parsed.data,
      publishedAt: now,
      updatedAt: now,
      publishedBy: req.admin!.email,
      source: {
        sourceName: `Admin Notice (${req.admin!.email})`,
        sourceType: 'admin-manual',
        importedAt: now,
        lastVerifiedAt: settings.demoModeEnabled ? null : now,
        verificationStatus: settings.demoModeEnabled ? 'demo' : 'verified',
      },
    };
    alerts.unshift(alert);
    recordAudit(req.admin!.email, 'PUBLISH_ALERT', 'alert', alert.id, `Published ${alert.severity} alert: ${alert.title}`);
    res.status(201).json(alert);
  });

  app.put('/api/admin/alerts/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const idx = alerts.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Alert not found'});
      return;
    }
    const parsed = alertInputSchema.safeParse({...req.body, id: req.params.id});
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid alert payload'});
      return;
    }
    const updated: ServiceAlert = {
      ...alerts[idx],
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    alerts[idx] = updated;
    recordAudit(req.admin!.email, 'UPDATE_ALERT', 'alert', updated.id, `Updated alert ${updated.id} (${updated.status})`);
    res.json(updated);
  });

  // Admin Batch Data Import Commit (Supports add_only, update_only, upsert, replace, and multi-batch chunking)
  const importCommitSchema = z.object({
    importType: z.enum(['stops', 'routes', 'buses', 'schedules', 'alerts']),
    fileName: z.string().min(1).max(200),
    fileFormat: z.enum(['csv', 'json']).optional(),
    sourceDescription: z.string().max(300).optional(),
    verificationStatus: z.enum(['verified', 'unverified', 'demo']).default('unverified'),
    strategy: z.enum(['add_only', 'update_only', 'upsert', 'replace']).default('upsert'),
    batchIndex: z.number().int().min(0).default(0),
    totalBatches: z.number().int().min(1).default(1),
    warningCount: z.number().int().min(0).default(0),
    skippedInPreviewCount: z.number().int().min(0).default(0),
    records: z.array(z.record(z.string(), z.unknown())).min(1).max(500),
  });

  app.post('/api/admin/import', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = importCommitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid import batch'});
      return;
    }
    const {
      importType,
      fileName,
      fileFormat,
      sourceDescription,
      verificationStatus,
      strategy,
      batchIndex,
      totalBatches,
      warningCount,
      skippedInPreviewCount,
      records,
    } = parsed.data;

    const now = new Date().toISOString();
    const detectedFormat: 'csv' | 'json' =
      fileFormat ?? (fileName.toLowerCase().endsWith('.json') ? 'json' : 'csv');

    // Capture a pre-replace recovery snapshot on the first batch of a destructive replace
    if (strategy === 'replace' && batchIndex === 0) {
      lastRecoverySnapshot = createFullApplicationBackup(
        {
          stops: structuredClone(stops),
          routes: structuredClone(routes),
          buses: structuredClone(buses),
          schedules: structuredClone(schedules),
          alerts: structuredClone(alerts),
        },
        req.admin!.email
      );
      if (importType === 'stops') stops = [];
      else if (importType === 'routes') routes = [];
      else if (importType === 'buses') buses = [];
      else if (importType === 'schedules') schedules = [];
      else if (importType === 'alerts') alerts = [];
    }

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let rejectedCount = 0;
    const failedRecords: {id: string; reason: string; record: Record<string, unknown>}[] = [];

    const provenance = {
      sourceName: sourceDescription || `Imported file: ${fileName}`,
      sourceType: detectedFormat === 'json' ? ('json-import' as const) : ('csv-import' as const),
      importedAt: now,
      lastVerifiedAt: verificationStatus === 'verified' ? now : null,
      verificationStatus,
    };

    const stopIdSet = new Set(stops.map((s) => s.id));
    const routeIdSet = new Set(routes.map((r) => r.id));

    for (const raw of records) {
      const candidateId = String(raw.id ?? '').trim() || 'UNKNOWN-ID';

      if (importType === 'stops') {
        const resStop = stopInputSchema.safeParse(raw);
        if (!resStop.success) {
          rejectedCount++;
          failedRecords.push({
            id: candidateId,
            reason: resStop.error.issues[0]?.message || 'Invalid stop schema',
            record: raw,
          });
          continue;
        }
        const existingIdx = stops.findIndex((s) => s.id === resStop.data.id);
        if (existingIdx >= 0 && strategy === 'add_only') {
          skippedCount++;
          continue;
        }
        if (existingIdx === -1 && strategy === 'update_only') {
          skippedCount++;
          continue;
        }
        const entry: Stop = {
          ...resStop.data,
          verificationStatus,
          dataSource: provenance,
          lastVerifiedAt: verificationStatus === 'verified' ? now : null,
          createdAt: existingIdx >= 0 ? stops[existingIdx].createdAt : now,
          updatedAt: now,
        };
        if (existingIdx >= 0) {
          stops[existingIdx] = entry;
          updatedCount++;
        } else {
          stops.push(entry);
          stopIdSet.add(entry.id);
          createdCount++;
        }
      } else if (importType === 'routes') {
        const resRoute = routeInputSchema.safeParse(raw);
        if (!resRoute.success) {
          rejectedCount++;
          failedRecords.push({
            id: candidateId,
            reason: resRoute.error.issues[0]?.message || 'Invalid route schema',
            record: raw,
          });
          continue;
        }
        const missingStop = resRoute.data.orderedStopIds.find((sid) => !stopIdSet.has(sid));
        if (missingStop) {
          rejectedCount++;
          failedRecords.push({
            id: resRoute.data.id,
            reason: `Referenced stop "${missingStop}" does not exist`,
            record: raw,
          });
          continue;
        }
        const existingIdx = routes.findIndex((r) => r.id === resRoute.data.id);
        if (existingIdx >= 0 && strategy === 'add_only') {
          skippedCount++;
          continue;
        }
        if (existingIdx === -1 && strategy === 'update_only') {
          skippedCount++;
          continue;
        }
        const entry: Route = {
          ...resRoute.data,
          verificationStatus,
          dataSource: provenance,
          lastVerifiedAt: verificationStatus === 'verified' ? now : null,
          createdAt: existingIdx >= 0 ? routes[existingIdx].createdAt : now,
          updatedAt: now,
        };
        if (existingIdx >= 0) {
          routes[existingIdx] = entry;
          updatedCount++;
        } else {
          routes.push(entry);
          routeIdSet.add(entry.id);
          createdCount++;
        }
      } else if (importType === 'buses') {
        const resBus = busInputSchema.safeParse(raw);
        if (!resBus.success) {
          rejectedCount++;
          failedRecords.push({
            id: candidateId,
            reason: resBus.error.issues[0]?.message || 'Invalid bus schema',
            record: raw,
          });
          continue;
        }
        const missingRoute = resBus.data.routeIds.find((rid) => !routeIdSet.has(rid));
        if (missingRoute) {
          rejectedCount++;
          failedRecords.push({
            id: resBus.data.id,
            reason: `Assigned route "${missingRoute}" does not exist`,
            record: raw,
          });
          continue;
        }
        const existingIdx = buses.findIndex((b) => b.id === resBus.data.id);
        if (existingIdx >= 0 && strategy === 'add_only') {
          skippedCount++;
          continue;
        }
        if (existingIdx === -1 && strategy === 'update_only') {
          skippedCount++;
          continue;
        }
        const entry: Bus = {
          ...resBus.data,
          dataSource: provenance,
          createdAt: existingIdx >= 0 ? buses[existingIdx].createdAt : now,
          updatedAt: now,
        };
        if (existingIdx >= 0) {
          buses[existingIdx] = entry;
          updatedCount++;
        } else {
          buses.push(entry);
          createdCount++;
        }
      } else if (importType === 'schedules') {
        const resSch = scheduleInputSchema.safeParse(raw);
        if (!resSch.success) {
          rejectedCount++;
          failedRecords.push({
            id: candidateId,
            reason: resSch.error.issues[0]?.message || 'Invalid schedule schema',
            record: raw,
          });
          continue;
        }
        if (!routeIdSet.has(resSch.data.routeId)) {
          rejectedCount++;
          failedRecords.push({
            id: resSch.data.id,
            reason: `Referenced route "${resSch.data.routeId}" does not exist`,
            record: raw,
          });
          continue;
        }
        if (!stopIdSet.has(resSch.data.stopId)) {
          rejectedCount++;
          failedRecords.push({
            id: resSch.data.id,
            reason: `Referenced stop "${resSch.data.stopId}" does not exist`,
            record: raw,
          });
          continue;
        }
        const existingIdx = schedules.findIndex((s) => s.id === resSch.data.id);
        if (existingIdx >= 0 && strategy === 'add_only') {
          skippedCount++;
          continue;
        }
        if (existingIdx === -1 && strategy === 'update_only') {
          skippedCount++;
          continue;
        }
        const entry: ScheduleEntry = {
          ...resSch.data,
          dataSource: provenance,
          lastVerifiedAt: verificationStatus === 'verified' ? now : null,
        };
        if (existingIdx >= 0) {
          schedules[existingIdx] = entry;
          updatedCount++;
        } else {
          schedules.push(entry);
          createdCount++;
        }
      } else if (importType === 'alerts') {
        const resAlert = alertInputSchema.safeParse(raw);
        if (!resAlert.success) {
          rejectedCount++;
          failedRecords.push({
            id: candidateId,
            reason: resAlert.error.issues[0]?.message || 'Invalid alert schema',
            record: raw,
          });
          continue;
        }
        const existingIdx = alerts.findIndex((a) => a.id === resAlert.data.id);
        if (existingIdx >= 0 && strategy === 'add_only') {
          skippedCount++;
          continue;
        }
        if (existingIdx === -1 && strategy === 'update_only') {
          skippedCount++;
          continue;
        }
        const entry: ServiceAlert = {
          ...resAlert.data,
          publishedAt: existingIdx >= 0 ? alerts[existingIdx].publishedAt : now,
          updatedAt: now,
          publishedBy: req.admin!.email,
          source: provenance,
        };
        if (existingIdx >= 0) {
          alerts[existingIdx] = entry;
          updatedCount++;
        } else {
          alerts.unshift(entry);
          createdCount++;
        }
      }
    }

    if (importType === 'stops' || importType === 'routes') {
      syncStopServedRoutes();
    }

    const importedCount = createdCount + updatedCount;
    const totalSkipped = skippedCount + skippedInPreviewCount;
    const completedAt = new Date().toISOString();
    const opStatus =
      rejectedCount > 0 && importedCount === 0
        ? 'failed'
        : rejectedCount > 0
          ? 'completed_with_errors'
          : 'completed';

    const record: ImportRecord = {
      id: `IMP-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      fileName,
      importType,
      importedAt: now,
      completedAt,
      importedCount,
      createdCount,
      updatedCount,
      skippedCount: totalSkipped,
      rejectedCount,
      warningCount,
      importingAdmin: req.admin!.email,
      verificationStatus,
      sourceDescription,
      strategy,
      status: opStatus,
      fileFormat: detectedFormat,
    };

    if (batchIndex === totalBatches - 1) {
      importsHistory.unshift(record);
      const opRecord: DataOperationRecord = {
        id: record.id,
        operationType: 'import',
        datasets: [importType],
        fileName,
        fileFormat: detectedFormat,
        adminEmail: req.admin!.email,
        startedAt: now,
        completedAt,
        status: opStatus,
        processedCount: records.length + skippedInPreviewCount,
        createdCount,
        updatedCount,
        skippedCount: totalSkipped,
        failedCount: rejectedCount,
        warningCount,
        strategy,
        summary: `Imported ${importedCount} ${importType} (${createdCount} created, ${updatedCount} updated, ${totalSkipped} skipped, ${rejectedCount} failed) via ${strategy}`,
      };
      operationsHistory.unshift(opRecord);
      recordAudit(
        req.admin!.email,
        'IMPORT_DATA',
        'import',
        record.id,
        opRecord.summary
      );
    }

    res.status(201).json({
      ...record,
      failedRecords,
    });
  });

  // Protected Server-Side Data Export Endpoint
  const exportRequestSchema = z.object({
    datasets: z.array(z.enum(['stops', 'routes', 'buses', 'schedules', 'alerts'])).min(1),
    fileName: z.string().min(1).max(200),
    format: z.enum(['csv', 'json']),
    filters: z
      .object({
        activeOnly: z.boolean().optional(),
        verificationStatus: z.enum(['all', 'verified', 'unverified', 'demo']).optional(),
        searchQuery: z.string().max(120).optional(),
        includeMetadata: z.boolean().optional(),
        prettyJson: z.boolean().optional(),
      })
      .optional(),
  });

  app.post('/api/admin/export', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = exportRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid export request'});
      return;
    }
    const {datasets: requestedDatasets, fileName, format, filters} = parsed.data;
    const startedAt = new Date().toISOString();
    const storeMap: Record<ImportEntityType, Record<string, unknown>[]> = {
      stops: stops as unknown as Record<string, unknown>[],
      routes: routes as unknown as Record<string, unknown>[],
      buses: buses as unknown as Record<string, unknown>[],
      schedules: schedules as unknown as Record<string, unknown>[],
      alerts: alerts as unknown as Record<string, unknown>[],
    };

    const resultDatasets: Record<string, Record<string, unknown>[]> = {};
    let totalExported = 0;

    for (const dsName of requestedDatasets) {
      const filtered = filterDatasetForExport(storeMap[dsName] ?? [], filters);
      resultDatasets[dsName] = filtered;
      totalExported += filtered.length;
    }

    const completedAt = new Date().toISOString();
    const opRecord: DataOperationRecord = {
      id: `EXP-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      operationType: 'export',
      datasets: requestedDatasets,
      fileName,
      fileFormat: format,
      adminEmail: req.admin!.email,
      startedAt,
      completedAt,
      status: 'completed',
      processedCount: totalExported,
      createdCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      failedCount: 0,
      warningCount: 0,
      summary: `Exported ${totalExported} record(s) across ${requestedDatasets.join(', ')} as ${format.toUpperCase()}`,
    };
    operationsHistory.unshift(opRecord);
    recordAudit(req.admin!.email, 'EXPORT_DATA', 'export', opRecord.id, opRecord.summary);

    res.json({
      operation: opRecord,
      datasets: resultDatasets,
      totalRecords: totalExported,
      exportedAt: completedAt,
    });
  });

  // Protected Full Application Backup Endpoint
  app.post('/api/admin/backup', requireAdmin, (req: AuthenticatedRequest, res) => {
    const startedAt = new Date().toISOString();
    const backup = createFullApplicationBackup(
      {
        stops: structuredClone(stops),
        routes: structuredClone(routes),
        buses: structuredClone(buses),
        schedules: structuredClone(schedules),
        alerts: structuredClone(alerts),
      },
      req.admin!.email
    );
    lastRecoverySnapshot = backup;
    const completedAt = new Date().toISOString();
    const totalCount =
      stops.length + routes.length + buses.length + schedules.length + alerts.length;
    const fileName = `KMT_Saarthi_Full_Backup_${completedAt.slice(0, 10)}.json`;

    const opRecord: DataOperationRecord = {
      id: `BKP-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      operationType: 'backup',
      datasets: ['stops', 'routes', 'buses', 'schedules', 'alerts'],
      fileName,
      fileFormat: 'json',
      adminEmail: req.admin!.email,
      startedAt,
      completedAt,
      status: 'completed',
      processedCount: totalCount,
      createdCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      failedCount: 0,
      warningCount: 0,
      summary: `Generated full application backup (${totalCount} records, checksum ${backup.metadata.checksum})`,
    };
    operationsHistory.unshift(opRecord);
    recordAudit(req.admin!.email, 'FULL_BACKUP', 'backup', opRecord.id, opRecord.summary);

    res.json({
      backup,
      operation: opRecord,
    });
  });

  // Protected Full or Selective Backup Restore Endpoint
  const restoreRequestSchema = z.object({
    fileName: z.string().min(1).max(200),
    strategy: z.enum(['add_only', 'update_only', 'upsert', 'replace']).default('upsert'),
    selectedDatasets: z
      .array(z.enum(['stops', 'routes', 'buses', 'schedules', 'alerts']))
      .min(1),
    backupContent: z.string().min(2),
  });

  app.post('/api/admin/restore', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = restoreRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid restore payload'});
      return;
    }

    const {fileName, strategy, selectedDatasets, backupContent} = parsed.data;
    const startedAt = new Date().toISOString();

    const validation = validateFullBackupForRestore(
      backupContent,
      {stops, routes, buses, schedules, alerts},
      strategy
    );

    if (!validation.valid || !validation.datasetPreviews) {
      res.status(400).json({
        error: validation.errors[0] || 'Backup file failed pre-restore validation.',
        errors: validation.errors,
      });
      return;
    }

    // Save pre-restore snapshot for safety
    lastRecoverySnapshot = createFullApplicationBackup(
      {
        stops: structuredClone(stops),
        routes: structuredClone(routes),
        buses: structuredClone(buses),
        schedules: structuredClone(schedules),
        alerts: structuredClone(alerts),
      },
      req.admin!.email
    );

    const now = new Date().toISOString();
    let totalCreated = 0;
    let totalUpdated = 0;
    let totalSkipped = 0;
    let totalFailed = 0;

    const orderedCollections: ImportEntityType[] = ['stops', 'routes', 'buses', 'schedules', 'alerts'];
    const selectedSet = new Set<ImportEntityType>(selectedDatasets);

    const provenance = {
      sourceName: `Restored backup: ${fileName}`,
      sourceType: 'json-import' as const,
      importedAt: now,
      lastVerifiedAt: now,
      verificationStatus: 'verified' as const,
    };

    for (const col of orderedCollections) {
      if (!selectedSet.has(col)) continue;
      const preview = validation.datasetPreviews[col];
      totalSkipped += preview.summary.skipped;
      totalFailed += preview.summary.errors;

      if (strategy === 'replace') {
        if (col === 'stops') stops = [];
        else if (col === 'routes') routes = [];
        else if (col === 'buses') buses = [];
        else if (col === 'schedules') schedules = [];
        else if (col === 'alerts') alerts = [];
      }

      for (const row of preview.rows) {
        if (!row.normalizedRecord || row.plannedAction === 'skip' || row.plannedAction === 'error') {
          continue;
        }
        const rec = row.normalizedRecord;
        if (col === 'stops') {
          const parsedStop = stopInputSchema.safeParse(rec);
          if (!parsedStop.success) {
            totalFailed++;
            continue;
          }
          const idx = stops.findIndex((s) => s.id === parsedStop.data.id);
          const entry: Stop = {
            ...parsedStop.data,
            dataSource: provenance,
            lastVerifiedAt: parsedStop.data.verificationStatus === 'verified' ? now : null,
            createdAt: idx >= 0 ? stops[idx].createdAt : now,
            updatedAt: now,
          };
          if (idx >= 0) {
            stops[idx] = entry;
            totalUpdated++;
          } else {
            stops.push(entry);
            totalCreated++;
          }
        } else if (col === 'routes') {
          const parsedRoute = routeInputSchema.safeParse(rec);
          if (!parsedRoute.success) {
            totalFailed++;
            continue;
          }
          const idx = routes.findIndex((r) => r.id === parsedRoute.data.id);
          const entry: Route = {
            ...parsedRoute.data,
            dataSource: provenance,
            lastVerifiedAt: parsedRoute.data.verificationStatus === 'verified' ? now : null,
            createdAt: idx >= 0 ? routes[idx].createdAt : now,
            updatedAt: now,
          };
          if (idx >= 0) {
            routes[idx] = entry;
            totalUpdated++;
          } else {
            routes.push(entry);
            totalCreated++;
          }
        } else if (col === 'buses') {
          const parsedBus = busInputSchema.safeParse(rec);
          if (!parsedBus.success) {
            totalFailed++;
            continue;
          }
          const idx = buses.findIndex((b) => b.id === parsedBus.data.id);
          const entry: Bus = {
            ...parsedBus.data,
            dataSource: provenance,
            createdAt: idx >= 0 ? buses[idx].createdAt : now,
            updatedAt: now,
          };
          if (idx >= 0) {
            buses[idx] = entry;
            totalUpdated++;
          } else {
            buses.push(entry);
            totalCreated++;
          }
        } else if (col === 'schedules') {
          const parsedSch = scheduleInputSchema.safeParse(rec);
          if (!parsedSch.success) {
            totalFailed++;
            continue;
          }
          const idx = schedules.findIndex((s) => s.id === parsedSch.data.id);
          const entry: ScheduleEntry = {
            ...parsedSch.data,
            dataSource: provenance,
            lastVerifiedAt: now,
          };
          if (idx >= 0) {
            schedules[idx] = entry;
            totalUpdated++;
          } else {
            schedules.push(entry);
            totalCreated++;
          }
        } else if (col === 'alerts') {
          const parsedAlert = alertInputSchema.safeParse(rec);
          if (!parsedAlert.success) {
            totalFailed++;
            continue;
          }
          const idx = alerts.findIndex((a) => a.id === parsedAlert.data.id);
          const entry: ServiceAlert = {
            ...parsedAlert.data,
            publishedAt: idx >= 0 ? alerts[idx].publishedAt : now,
            updatedAt: now,
            publishedBy: req.admin!.email,
            source: provenance,
          };
          if (idx >= 0) {
            alerts[idx] = entry;
            totalUpdated++;
          } else {
            alerts.unshift(entry);
            totalCreated++;
          }
        }
      }
    }

    syncStopServedRoutes();

    const completedAt = new Date().toISOString();
    const processedCount = totalCreated + totalUpdated + totalSkipped + totalFailed;
    const status =
      totalFailed > 0 && totalCreated + totalUpdated === 0
        ? 'failed'
        : totalFailed > 0
          ? 'completed_with_errors'
          : 'completed';

    const opRecord: DataOperationRecord = {
      id: `RST-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      operationType: 'restore',
      datasets: selectedDatasets,
      fileName,
      fileFormat: 'json',
      adminEmail: req.admin!.email,
      startedAt,
      completedAt,
      status,
      processedCount,
      createdCount: totalCreated,
      updatedCount: totalUpdated,
      skippedCount: totalSkipped,
      failedCount: totalFailed,
      warningCount: validation.warnings.length,
      strategy,
      summary: `Restored ${selectedDatasets.join(', ')} (${totalCreated} created, ${totalUpdated} updated, ${totalSkipped} skipped) via ${strategy}`,
    };
    operationsHistory.unshift(opRecord);
    recordAudit(req.admin!.email, 'RESTORE_BACKUP', 'restore', opRecord.id, opRecord.summary);

    res.json({
      operation: opRecord,
    });
  });

  // Protected Operation History & Recovery Snapshot Endpoint
  app.get('/api/admin/operations', requireAdmin, (_req, res) => {
    res.json({
      operationsHistory: operationsHistory.slice(0, 100),
      importsHistory: importsHistory.slice(0, 50),
      hasRecoverySnapshot: Boolean(lastRecoverySnapshot),
      lastRecoverySnapshotAt: lastRecoverySnapshot?.metadata.exportedAt ?? null,
      recoverySnapshot: lastRecoverySnapshot,
    });
  });

  // Admin Safe Settings Update
  app.put('/api/admin/settings', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = settingsInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid settings payload'});
      return;
    }
    settings = parsed.data;
    recordAudit(req.admin!.email, 'UPDATE_SETTINGS', 'settings', 'applicationSettings', 'Updated safe operational settings');
    res.json(settings);
  });

  if (!IS_PROD) {
    process.env.DISABLE_HMR = 'true';
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

createApp().then((app) => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KMT Saarthi server running on http://0.0.0.0:${PORT}`);
  });
});
