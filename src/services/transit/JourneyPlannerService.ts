import type {
  JourneyLeg,
  JourneyOption,
  Route,
  ScheduleEntry,
  ServiceDayType,
  Stop,
  VerificationStatus,
} from '../../models/types';
import {
  formatMinutesToLocalTime,
  matchesServiceDayType,
  parseLocalTimeToMinutes,
} from '../../lib/time';

export interface JourneySearchParams {
  originStopId: string;
  destinationStopId: string;
  departureMinutes: number; // local IST minutes since midnight (0..1439)
  serviceDayType: ServiceDayType;
  transferBufferMinutes?: number;
  maxResults?: number;
}

export interface JourneySearchResult {
  status: 'ok' | 'same_stop' | 'unknown_stop' | 'no_route';
  options: JourneyOption[];
  messageKey: string;
}

interface NextTripMatch {
  departureTime: string;
  arrivalTime: string;
  departureMin: number;
  arrivalMin: number;
  durationMin: number;
  waitMin: number;
}

function estimateSegmentDuration(route: Route, startIndex: number, endIndex: number): number {
  const totalSegments = Math.max(1, route.orderedStopIds.length - 1);
  const legSegments = Math.max(1, endIndex - startIndex);
  return Math.max(3, Math.round((route.estimatedDurationMinutes * legSegments) / totalSegments));
}

/**
 * Looks up the earliest valid scheduled trip on `route` departing `boardStopId`
 * at or after `minDepartureMinutes` and reaching `alightStopId`.
 */
export function findNextScheduledTrip(
  route: Route,
  boardStopId: string,
  alightStopId: string,
  schedules: ScheduleEntry[],
  minDepartureMinutes: number,
  serviceDayType: ServiceDayType
): NextTripMatch | null {
  const routeEntries = schedules.filter(
    (entry) =>
      entry.active &&
      entry.routeId === route.id &&
      matchesServiceDayType(entry.serviceDayType, serviceDayType)
  );

  if (routeEntries.length === 0) {
    return null;
  }

  const tripsMap = new Map<string, {board?: ScheduleEntry; alight?: ScheduleEntry}>();
  for (const entry of routeEntries) {
    if (entry.stopId !== boardStopId && entry.stopId !== alightStopId) {
      continue;
    }
    const existing = tripsMap.get(entry.tripId) ?? {};
    if (entry.stopId === boardStopId) {
      existing.board = entry;
    }
    if (entry.stopId === alightStopId) {
      existing.alight = entry;
    }
    tripsMap.set(entry.tripId, existing);
  }

  let best: NextTripMatch | null = null;

  for (const pair of tripsMap.values()) {
    if (!pair.board) {
      continue;
    }
    const depMin = parseLocalTimeToMinutes(pair.board.departureTime);
    if (depMin === null) {
      continue;
    }

    let arrMin: number | null = null;
    if (pair.alight) {
      arrMin = parseLocalTimeToMinutes(pair.alight.arrivalTime ?? pair.alight.departureTime);
    }

    if (arrMin === null) {
      const startIdx = route.orderedStopIds.indexOf(boardStopId);
      const endIdx = route.orderedStopIds.indexOf(alightStopId);
      if (startIdx >= 0 && endIdx > startIdx) {
        arrMin = depMin + estimateSegmentDuration(route, startIdx, endIdx);
      } else {
        continue;
      }
    }

    if (arrMin < depMin) {
      // Invalid or reversed timetable entry
      continue;
    }

    if (depMin < minDepartureMinutes) {
      continue;
    }

    const waitMin = depMin - minDepartureMinutes;
    const durationMin = Math.max(1, arrMin - depMin);
    if (!best || depMin < best.departureMin) {
      best = {
        departureTime: formatMinutesToLocalTime(depMin),
        arrivalTime: formatMinutesToLocalTime(arrMin),
        departureMin: depMin,
        arrivalMin: arrMin,
        durationMin,
        waitMin,
      };
    }
  }

  return best;
}

function buildLeg(
  route: Route,
  boardIdx: number,
  alightIdx: number,
  trip: NextTripMatch | null
): JourneyLeg {
  const boardStopId = route.orderedStopIds[boardIdx];
  const alightStopId = route.orderedStopIds[alightIdx];
  const intermediateStopIds = route.orderedStopIds.slice(boardIdx + 1, alightIdx);
  const estimatedDurationMinutes = trip
    ? trip.durationMin
    : estimateSegmentDuration(route, boardIdx, alightIdx);

  return {
    routeId: route.id,
    routeNumber: route.routeNumber,
    routeName: route.name,
    routeNameMr: route.nameMr,
    routeNameHi: route.nameHi,
    boardStopId,
    alightStopId,
    intermediateStopIds,
    departureTime: trip ? trip.departureTime : null,
    arrivalTime: trip ? trip.arrivalTime : null,
    estimatedDurationMinutes,
    scheduleAvailable: Boolean(trip),
    dataSource: route.verificationStatus,
  };
}

function combineVerificationStatus(statuses: VerificationStatus[]): VerificationStatus {
  if (statuses.includes('demo')) return 'demo';
  if (statuses.includes('unverified')) return 'unverified';
  return 'verified';
}

/**
 * Graph-based public transport journey planner supporting direct journeys
 * and valid 1-transfer journeys (maximum 1 transfer for predictability).
 */
export function planJourneys(
  routes: Route[],
  stops: Stop[],
  schedules: ScheduleEntry[],
  params: JourneySearchParams
): JourneySearchResult {
  const stopMap = new Map(stops.filter((s) => s.active).map((s) => [s.id, s]));

  if (!stopMap.has(params.originStopId) || !stopMap.has(params.destinationStopId)) {
    return {
      status: 'unknown_stop',
      options: [],
      messageKey: 'planner.errors.unknownStop',
    };
  }

  if (params.originStopId === params.destinationStopId) {
    return {
      status: 'same_stop',
      options: [],
      messageKey: 'planner.errors.sameStop',
    };
  }

  const bufferMinutes = Math.max(1, params.transferBufferMinutes ?? 5);
  const maxResults = params.maxResults ?? 6;

  // Only active or partial routes with valid ordered stop lists participate
  const operationalRoutes = routes.filter(
    (r) =>
      (r.operatingStatus === 'active' || r.operatingStatus === 'partial') &&
      r.orderedStopIds.length >= 2
  );

  // Deduplicate identical route IDs defensively
  const uniqueRoutes = Array.from(new Map(operationalRoutes.map((r) => [r.id, r])).values());

  const options: JourneyOption[] = [];
  const seenSignatures = new Set<string>();

  // 1. Direct route discovery
  for (const route of uniqueRoutes) {
    const startIdx = route.orderedStopIds.indexOf(params.originStopId);
    const endIdx = route.orderedStopIds.indexOf(params.destinationStopId);
    if (startIdx >= 0 && endIdx > startIdx) {
      const trip = findNextScheduledTrip(
        route,
        params.originStopId,
        params.destinationStopId,
        schedules,
        params.departureMinutes,
        params.serviceDayType
      );
      const leg = buildLeg(route, startIdx, endIdx, trip);
      const sig = `D:${route.id}:${params.originStopId}:${params.destinationStopId}`;
      if (seenSignatures.has(sig)) continue;
      seenSignatures.add(sig);

      const notes: string[] = [];
      if (!trip) {
        notes.push('Scheduled departure times unavailable for this time window; showing estimated duration.');
      }

      options.push({
        id: `journey-direct-${route.id}`,
        originStopId: params.originStopId,
        destinationStopId: params.destinationStopId,
        legs: [leg],
        transferCount: 0,
        transferStopId: null,
        transferWaitMinutes: null,
        totalEstimatedMinutes: leg.estimatedDurationMinutes,
        departureTime: leg.departureTime,
        arrivalTime: leg.arrivalTime,
        hasSchedules: leg.scheduleAvailable,
        verificationStatus: route.verificationStatus,
        notes,
      });
    }
  }

  // 2. One-transfer route discovery (graph traversal across shared stops)
  const originRoutes = uniqueRoutes.filter((r) => {
    const idx = r.orderedStopIds.indexOf(params.originStopId);
    return idx >= 0 && idx < r.orderedStopIds.length - 1;
  });

  const destRoutes = uniqueRoutes.filter((r) => {
    const idx = r.orderedStopIds.indexOf(params.destinationStopId);
    return idx > 0;
  });

  for (const firstRoute of originRoutes) {
    const originIdx = firstRoute.orderedStopIds.indexOf(params.originStopId);
    const reachableStops = firstRoute.orderedStopIds.slice(originIdx + 1);

    for (const secondRoute of destRoutes) {
      if (secondRoute.id === firstRoute.id) continue;
      const destIdx = secondRoute.orderedStopIds.indexOf(params.destinationStopId);

      // Find best valid transfer stop between firstRoute and secondRoute
      for (let rOffset = 0; rOffset < reachableStops.length; rOffset++) {
        const transferStopId = reachableStops[rOffset];
        if (transferStopId === params.destinationStopId) continue;

        const transferIdxSecond = secondRoute.orderedStopIds.indexOf(transferStopId);
        if (transferIdxSecond < 0 || transferIdxSecond >= destIdx) continue;

        const transferIdxFirst = originIdx + 1 + rOffset;
        const firstTrip = findNextScheduledTrip(
          firstRoute,
          params.originStopId,
          transferStopId,
          schedules,
          params.departureMinutes,
          params.serviceDayType
        );

        const earliestSecondDep = firstTrip
          ? firstTrip.arrivalMin + bufferMinutes
          : params.departureMinutes +
            estimateSegmentDuration(firstRoute, originIdx, transferIdxFirst) +
            bufferMinutes;

        const secondTrip = findNextScheduledTrip(
          secondRoute,
          transferStopId,
          params.destinationStopId,
          schedules,
          earliestSecondDep,
          params.serviceDayType
        );

        // If first leg has a schedule AND second route has schedules in the system,
        // reject impossible transfers where no connecting bus runs after arrival + buffer.
        const secondRouteHasAnySchedule = schedules.some(
          (s) =>
            s.active &&
            s.routeId === secondRoute.id &&
            matchesServiceDayType(s.serviceDayType, params.serviceDayType)
        );
        if (firstTrip && secondRouteHasAnySchedule && !secondTrip) {
          continue;
        }

        // Avoid absurdly long transfer waits (> 120 min) when scheduled
        let transferWaitMinutes: number | null = bufferMinutes;
        if (firstTrip && secondTrip) {
          transferWaitMinutes = secondTrip.departureMin - firstTrip.arrivalMin;
          if (transferWaitMinutes < bufferMinutes || transferWaitMinutes > 120) {
            continue;
          }
        }

        const leg1 = buildLeg(firstRoute, originIdx, transferIdxFirst, firstTrip);
        const leg2 = buildLeg(secondRoute, transferIdxSecond, destIdx, secondTrip);

        const sig = `T1:${firstRoute.id}:${transferStopId}:${secondRoute.id}`;
        if (seenSignatures.has(sig)) continue;
        seenSignatures.add(sig);

        const totalEstimatedMinutes =
          firstTrip && secondTrip
            ? secondTrip.arrivalMin - firstTrip.departureMin
            : leg1.estimatedDurationMinutes +
              (transferWaitMinutes ?? bufferMinutes) +
              leg2.estimatedDurationMinutes;

        const notes: string[] = [];
        if (!firstTrip || !secondTrip) {
          notes.push(
            `Includes ${bufferMinutes} min planned transfer buffer; verify local departure times at transfer stop.`
          );
        }

        options.push({
          id: `journey-t1-${firstRoute.id}-${transferStopId}-${secondRoute.id}`,
          originStopId: params.originStopId,
          destinationStopId: params.destinationStopId,
          legs: [leg1, leg2],
          transferCount: 1,
          transferStopId,
          transferWaitMinutes,
          totalEstimatedMinutes,
          departureTime: leg1.departureTime,
          arrivalTime: leg2.arrivalTime,
          hasSchedules: leg1.scheduleAvailable && leg2.scheduleAvailable,
          verificationStatus: combineVerificationStatus([
            firstRoute.verificationStatus,
            secondRoute.verificationStatus,
          ]),
          notes,
        });
      }
    }
  }

  if (options.length === 0) {
    return {
      status: 'no_route',
      options: [],
      messageKey: 'planner.errors.noRoute',
    };
  }

  // Ranking: 1. Fewer transfers, 2. Lower estimated total duration, 3. Lower waiting time / earlier departure, 4. Schedule availability
  options.sort((a, b) => {
    if (a.transferCount !== b.transferCount) {
      return a.transferCount - b.transferCount;
    }
    if (a.totalEstimatedMinutes !== b.totalEstimatedMinutes) {
      return a.totalEstimatedMinutes - b.totalEstimatedMinutes;
    }
    const waitA = a.transferWaitMinutes ?? 0;
    const waitB = b.transferWaitMinutes ?? 0;
    if (waitA !== waitB) {
      return waitA - waitB;
    }
    if (a.hasSchedules !== b.hasSchedules) {
      return a.hasSchedules ? -1 : 1;
    }
    return a.id.localeCompare(b.id);
  });

  // Keep only the best transfer stop per (firstRoute, secondRoute) pair so results stay clean
  const dedupedByRoutePair: JourneyOption[] = [];
  const seenPairs = new Set<string>();
  for (const opt of options) {
    const pairKey = opt.legs.map((l) => l.routeId).join('->');
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);
    dedupedByRoutePair.push(opt);
    if (dedupedByRoutePair.length >= maxResults) break;
  }

  return {
    status: 'ok',
    options: dedupedByRoutePair,
    messageKey: 'planner.results.found',
  };
}
