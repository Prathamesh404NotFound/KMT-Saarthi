import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {
  DEMO_ALERTS,
  DEMO_BUSES,
  DEMO_ROUTES,
  DEMO_SCHEDULES,
  DEMO_STOPS,
} from '../data/demo/demoData';
import {APP_CONFIG} from '../config/appConfig';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {loadPublicTransitCache, savePublicTransitCache} from '../services/offline/offlineCache';
import {
  DemoTrackingProvider,
  OfficialTrackingProvider,
} from '../services/tracking/TrackingProviders';
import type {
  AppSettings,
  Bus,
  BusPosition,
  ProviderStatus,
  Route,
  ScheduleEntry,
  ServiceAlert,
  Stop,
  TransitSnapshot,
} from '../models/types';

interface TransitContextValue {
  routes: Route[];
  stops: Stop[];
  schedules: ScheduleEntry[];
  buses: Bus[];
  alerts: ServiceAlert[];
  settings: AppSettings;
  positions: BusPosition[];
  providerStatus: ProviderStatus;
  isLoading: boolean;
  error: string | null;
  isOnline: boolean;
  isFromCache: boolean;
  lastUpdatedAt: string;
  cachedAt: string | null;
  demoPaused: boolean;
  toggleDemoPaused: () => void;
  refreshTransitData: () => Promise<void>;
  stopsById: Map<string, Stop>;
  routesById: Map<string, Route>;
}

const DEFAULT_SNAPSHOT: TransitSnapshot = {
  routes: DEMO_ROUTES,
  stops: DEMO_STOPS,
  schedules: DEMO_SCHEDULES,
  buses: DEMO_BUSES,
  alerts: DEMO_ALERTS,
  settings: APP_CONFIG.defaultSettings,
  lastUpdatedAt: new Date().toISOString(),
  dataMode: 'demo',
};

const TransitContext = createContext<TransitContextValue | null>(null);

export const TransitProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const isOnline = useOnlineStatus();
  const [snapshot, setSnapshot] = useState<TransitSnapshot>(DEFAULT_SNAPSHOT);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isFromCache, setIsFromCache] = useState<boolean>(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [basePositions, setBasePositions] = useState<BusPosition[]>([]);
  const [liveDriverPositions, setLiveDriverPositions] = useState<BusPosition[]>([]);
  const [demoPaused, setDemoPaused] = useState<boolean>(false);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus>({
    providerName: 'KMT Saarthi Demo Simulator',
    mode: 'demo',
    connected: true,
    configured: true,
    lastHeartbeatAt: new Date().toISOString(),
    message: 'Demo tracking simulator active. Positions are synthetic.',
  });

  const demoProviderRef = useRef<DemoTrackingProvider | null>(null);
  const officialProviderRef = useRef<OfficialTrackingProvider | null>(null);

  const refreshTransitData = useCallback(async () => {
    setError(null);
    if (!navigator.onLine) {
      const cached = await loadPublicTransitCache();
      if (cached) {
        setSnapshot(cached.snapshot);
        setCachedAt(cached.cachedAt);
        setIsFromCache(true);
      }
      setIsLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/transit/snapshot', {
        headers: {Accept: 'application/json'},
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch transit snapshot (HTTP ${res.status})`);
      }
      const data = (await res.json()) as TransitSnapshot;
      setSnapshot(data);
      setIsFromCache(false);
      const savedTime = await savePublicTransitCache(data);
      setCachedAt(savedTime);
    } catch (err) {
      const cached = await loadPublicTransitCache();
      if (cached) {
        setSnapshot(cached.snapshot);
        setCachedAt(cached.cachedAt);
        setIsFromCache(true);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to reach transit server. Showing built-in demonstration dataset.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshTransitData();
  }, [refreshTransitData, isOnline]);

  // Subscribe to real-time Driver Smartphone GPS stream (/api/tracking/stream)
  useEffect(() => {
    if (!isOnline || typeof window === 'undefined') {
      setLiveDriverPositions([]);
      return;
    }

    let cancelled = false;
    let eventSource: EventSource | null = null;

    const fetchLiveFallback = async () => {
      try {
        const res = await fetch('/api/tracking/live', {headers: {Accept: 'application/json'}});
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {positions?: BusPosition[]};
        if (!cancelled && Array.isArray(data.positions)) {
          setLiveDriverPositions(data.positions);
        }
      } catch {
        // Ignore transient network errors
      }
    };

    void fetchLiveFallback();

    if ('EventSource' in window) {
      eventSource = new EventSource('/api/tracking/stream');
      eventSource.addEventListener('positions', (event: MessageEvent) => {
        if (cancelled) return;
        try {
          const parsed = JSON.parse(event.data) as {positions?: BusPosition[]};
          if (Array.isArray(parsed.positions)) {
            setLiveDriverPositions(parsed.positions);
          }
        } catch {
          // Ignore malformed event frame
        }
      });
    }

    const pollId = window.setInterval(() => {
      void fetchLiveFallback();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [isOnline]);

  // Manage tracking provider lifecycle cleanly with cleanup on unmount
  useEffect(() => {
    if (!demoProviderRef.current) {
      demoProviderRef.current = new DemoTrackingProvider(
        snapshot.buses,
        snapshot.routes,
        snapshot.stops,
        4000
      );
    } else {
      demoProviderRef.current.updateDataset(snapshot.buses, snapshot.routes, snapshot.stops);
    }
    if (!officialProviderRef.current) {
      officialProviderRef.current = new OfficialTrackingProvider();
    }

    const demoProvider = demoProviderRef.current;
    const officialProvider = officialProviderRef.current;

    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    const connectTracking = async () => {
      if (!isOnline) {
        setProviderStatus({
          providerName: snapshot.settings.demoModeEnabled
            ? demoProvider.name
            : officialProvider.name,
          mode: 'unavailable',
          connected: false,
          configured: snapshot.settings.demoModeEnabled,
          lastHeartbeatAt: null,
          message: 'Live tracking is unavailable while offline.',
        });
        return;
      }

      if (snapshot.settings.demoModeEnabled) {
        const status = await demoProvider.getProviderStatus();
        if (cancelled) return;
        setProviderStatus(status);
        unsubscribe = demoProvider.subscribeToPositions((nextPositions) => {
          if (!cancelled) {
            setBasePositions(nextPositions);
          }
        });
      } else {
        const status = await officialProvider.getProviderStatus();
        if (cancelled) return;
        setProviderStatus(status);
        if (status.configured && status.connected) {
          unsubscribe = officialProvider.subscribeToPositions((nextPositions) => {
            if (!cancelled) setBasePositions(nextPositions);
          });
        } else {
          setBasePositions([]);
        }
      }
    };

    void connectTracking();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [snapshot.buses, snapshot.routes, snapshot.stops, snapshot.settings.demoModeEnabled, isOnline]);

  // Merge authoritative live driver phone GPS beacons over base positions
  const positions = useMemo(() => {
    if (liveDriverPositions.length === 0) {
      return basePositions;
    }
    const mergedByBusId = new Map<string, BusPosition>();
    for (const pos of basePositions) {
      mergedByBusId.set(pos.busId, pos);
    }
    for (const livePos of liveDriverPositions) {
      mergedByBusId.set(livePos.busId, livePos);
    }
    return Array.from(mergedByBusId.values());
  }, [basePositions, liveDriverPositions]);

  const toggleDemoPaused = useCallback(() => {
    setDemoPaused((prev) => {
      const next = !prev;
      demoProviderRef.current?.setPaused(next);
      return next;
    });
  }, []);

  const stopsById = useMemo(
    () => new Map(snapshot.stops.map((s) => [s.id, s])),
    [snapshot.stops]
  );

  const routesById = useMemo(
    () => new Map(snapshot.routes.map((r) => [r.id, r])),
    [snapshot.routes]
  );

  const value: TransitContextValue = useMemo(
    () => ({
      routes: snapshot.routes,
      stops: snapshot.stops,
      schedules: snapshot.schedules,
      buses: snapshot.buses,
      alerts: snapshot.alerts,
      settings: snapshot.settings,
      positions,
      providerStatus,
      isLoading,
      error,
      isOnline,
      isFromCache,
      lastUpdatedAt: snapshot.lastUpdatedAt,
      cachedAt,
      demoPaused,
      toggleDemoPaused,
      refreshTransitData,
      stopsById,
      routesById,
    }),
    [
      snapshot,
      positions,
      providerStatus,
      isLoading,
      error,
      isOnline,
      isFromCache,
      cachedAt,
      demoPaused,
      toggleDemoPaused,
      refreshTransitData,
      stopsById,
      routesById,
    ]
  );

  return <TransitContext.Provider value={value}>{children}</TransitContext.Provider>;
};

export function useTransit(): TransitContextValue {
  const ctx = useContext(TransitContext);
  if (!ctx) {
    throw new Error('useTransit must be used within TransitProvider');
  }
  return ctx;
}
