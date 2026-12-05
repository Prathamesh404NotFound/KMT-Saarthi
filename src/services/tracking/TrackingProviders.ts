import type {Bus, BusPosition, ProviderStatus, Route, Stop} from '../../models/types';
import {calculateBearingDegrees} from '../../lib/geo';

export type PositionListener = (positions: BusPosition[]) => void;

export interface TrackingProvider {
  readonly name: string;
  getPositions(): Promise<BusPosition[]>;
  getPosition(busId: string): Promise<BusPosition | null>;
  subscribeToPositions(listener: PositionListener): () => void;
  getProviderStatus(): Promise<ProviderStatus>;
  disconnect(): void;
}

interface SimState {
  busId: string;
  routeId: string;
  segmentIndex: number;
  progress: number; // 0..1 along current stop-to-stop segment
  direction: 1 | -1;
  speedKmh: number;
  simulatedStaleSeconds?: number;
}

/**
 * Controlled demonstration tracking simulator.
 * Moves clearly labelled DEMO buses strictly along valid demo route stop geometry,
 * interpolating smoothly without random jumps. Never represents itself as official KMT GPS.
 */
export class DemoTrackingProvider implements TrackingProvider {
  public readonly name = 'KMT Saarthi Demo Simulator';
  private buses: Bus[];
  private routesMap: Map<string, Route>;
  private stopsMap: Map<string, Stop>;
  private states: Map<string, SimState> = new Map();
  private listeners: Set<PositionListener> = new Set();
  private timer: ReturnType<typeof setInterval> | null = null;
  private isPaused = false;
  private intervalMs: number;

  constructor(buses: Bus[], routes: Route[], stops: Stop[], intervalMs = 4000) {
    this.buses = buses.filter((b) => b.active && b.trackingEnabled);
    this.routesMap = new Map(routes.map((r) => [r.id, r]));
    this.stopsMap = new Map(stops.map((s) => [s.id, s]));
    this.intervalMs = intervalMs;
    this.initStates();
  }

  private initStates(): void {
    this.buses.forEach((bus, idx) => {
      const routeId = bus.routeIds[0];
      if (!routeId || !this.routesMap.has(routeId)) return;
      const route = this.routesMap.get(routeId)!;
      if (route.orderedStopIds.length < 2) return;

      const isStaleSample = bus.id === 'DEMO-BUS-05';
      const maxSeg = Math.max(1, route.orderedStopIds.length - 1);
      this.states.set(bus.id, {
        busId: bus.id,
        routeId,
        segmentIndex: isStaleSample ? Math.min(2, maxSeg - 1) : idx % maxSeg,
        progress: isStaleSample ? 0.65 : (idx * 0.27) % 0.85,
        direction: 1,
        speedKmh: isStaleSample ? 0 : 22 + (idx % 3) * 4,
        simulatedStaleSeconds: isStaleSample ? 245 : undefined,
      });
    });
  }

  public updateDataset(buses: Bus[], routes: Route[], stops: Stop[]): void {
    this.buses = buses.filter((b) => b.active && b.trackingEnabled);
    this.routesMap = new Map(routes.map((r) => [r.id, r]));
    this.stopsMap = new Map(stops.map((s) => [s.id, s]));
    for (const bus of this.buses) {
      if (!this.states.has(bus.id)) {
        const routeId = bus.routeIds[0];
        if (routeId && this.routesMap.has(routeId)) {
          this.states.set(bus.id, {
            busId: bus.id,
            routeId,
            segmentIndex: 0,
            progress: 0.15,
            direction: 1,
            speedKmh: 24,
          });
        }
      }
    }
    this.emitPositions();
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  private computePositions(): BusPosition[] {
    const now = Date.now();
    const positions: BusPosition[] = [];

    for (const state of this.states.values()) {
      const route = this.routesMap.get(state.routeId);
      if (!route || route.orderedStopIds.length < 2) continue;

      const maxSeg = route.orderedStopIds.length - 2;
      const segIdx = Math.max(0, Math.min(state.segmentIndex, maxSeg));
      const fromStop = this.stopsMap.get(route.orderedStopIds[segIdx]);
      const toStop = this.stopsMap.get(route.orderedStopIds[segIdx + 1]);
      if (!fromStop || !toStop) continue;

      const lat = fromStop.latitude + (toStop.latitude - fromStop.latitude) * state.progress;
      const lng = fromStop.longitude + (toStop.longitude - fromStop.longitude) * state.progress;
      const bearing =
        state.direction === 1
          ? calculateBearingDegrees(
              fromStop.latitude,
              fromStop.longitude,
              toStop.latitude,
              toStop.longitude
            )
          : calculateBearingDegrees(
              toStop.latitude,
              toStop.longitude,
              fromStop.latitude,
              fromStop.longitude
            );

      const nextStopId = state.direction === 1 ? toStop.id : fromStop.id;
      const tsMs = state.simulatedStaleSeconds ? now - state.simulatedStaleSeconds * 1000 : now;

      positions.push({
        busId: state.busId,
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        bearing: Math.round(bearing),
        speedKmh: state.simulatedStaleSeconds ? undefined : state.speedKmh,
        timestamp: new Date(tsMs).toISOString(),
        receivedAt: new Date(now).toISOString(),
        source: 'demo-simulator',
        trackingMode: state.simulatedStaleSeconds ? 'stale' : 'demo',
        accuracyMeters: 15,
        routeId: state.routeId,
        nextStopId,
      });
    }

    return positions;
  }

  private stepSimulation(): void {
    if (this.isPaused) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      // Never move simulated buses while offline
      return;
    }

    for (const state of this.states.values()) {
      if (state.simulatedStaleSeconds) {
        state.simulatedStaleSeconds += Math.round(this.intervalMs / 1000);
        continue;
      }

      const route = this.routesMap.get(state.routeId);
      if (!route || route.orderedStopIds.length < 2) continue;
      const maxSeg = route.orderedStopIds.length - 2;

      const step = 0.08 * state.direction;
      state.progress += step;

      if (state.progress >= 1) {
        if (state.segmentIndex < maxSeg) {
          state.segmentIndex += 1;
          state.progress = 0;
        } else {
          state.progress = 1;
          state.direction = -1;
        }
      } else if (state.progress <= 0) {
        if (state.segmentIndex > 0) {
          state.segmentIndex -= 1;
          state.progress = 1;
        } else {
          state.progress = 0;
          state.direction = 1;
        }
      }
    }
  }

  private emitPositions(): void {
    const snapshot = this.computePositions();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  public async getPositions(): Promise<BusPosition[]> {
    return this.computePositions();
  }

  public async getPosition(busId: string): Promise<BusPosition | null> {
    const all = this.computePositions();
    return all.find((p) => p.busId === busId) ?? null;
  }

  public subscribeToPositions(listener: PositionListener): () => void {
    this.listeners.add(listener);
    listener(this.computePositions());

    if (!this.timer) {
      this.timer = setInterval(() => {
        this.stepSimulation();
        this.emitPositions();
      }, this.intervalMs);
    }

    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    };
  }

  public async getProviderStatus(): Promise<ProviderStatus> {
    return {
      providerName: this.name,
      mode: 'demo',
      connected: typeof navigator === 'undefined' ? true : navigator.onLine,
      configured: true,
      lastHeartbeatAt: new Date().toISOString(),
      message: 'Demo tracking simulator active. Positions are synthetic and not real KMT GPS.',
    };
  }

  public disconnect(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.listeners.clear();
  }
}

/**
 * Official KMT / Authorised GPS Vendor integration adapter boundary.
 * Connects ONLY via our server-side proxy (`/api/tracking/provider-status` and future `/api/tracking/live`)
 * so private vendor API keys never enter the browser bundle.
 * Does NOT invent endpoints or fake live telemetry when unconfigured.
 */
export class OfficialTrackingProvider implements TrackingProvider {
  public readonly name = 'Authorised KMT GPS Provider';

  public async getPositions(): Promise<BusPosition[]> {
    const status = await this.getProviderStatus();
    if (!status.configured || !status.connected) {
      return [];
    }
    return [];
  }

  public async getPosition(_busId: string): Promise<BusPosition | null> {
    return null;
  }

  public subscribeToPositions(listener: PositionListener): () => void {
    listener([]);
    return () => {
      // No active polling when unconfigured
    };
  }

  public async getProviderStatus(): Promise<ProviderStatus> {
    try {
      const res = await fetch('/api/tracking/provider-status');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        configured: boolean;
        mode: 'demo' | 'official' | 'unavailable';
        message: string;
        lastCheckedAt: string;
      };
      return {
        providerName: this.name,
        mode: data.configured ? 'official' : 'unavailable',
        connected: data.configured,
        configured: data.configured,
        lastHeartbeatAt: data.lastCheckedAt,
        message: data.message,
      };
    } catch {
      return {
        providerName: this.name,
        mode: 'unavailable',
        connected: false,
        configured: false,
        lastHeartbeatAt: null,
        message:
          'Official KMT GPS feed is not configured or unreachable. Refer to GPS_INTEGRATION.md to connect an authorised server-side feed.',
      };
    }
  }

  public disconnect(): void {
    // Cleanup hook
  }
}
