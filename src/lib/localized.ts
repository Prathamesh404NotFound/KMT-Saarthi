import type {LanguageCode, Route, ServiceAlert, Stop} from '../models/types';

export function getLocalizedStopName(stop: Stop, lang: LanguageCode): string {
  if (lang === 'mr' && stop.nameMr?.trim()) {
    return stop.nameMr;
  }
  if (lang === 'hi' && stop.nameHi?.trim()) {
    return stop.nameHi;
  }
  return stop.name || stop.id;
}

export function getLocalizedRouteName(route: Route, lang: LanguageCode): string {
  if (lang === 'mr' && route.nameMr?.trim()) {
    return route.nameMr;
  }
  if (lang === 'hi' && route.nameHi?.trim()) {
    return route.nameHi;
  }
  return route.name || route.routeNumber;
}

export function getLocalizedAlertTitle(alert: ServiceAlert, lang: LanguageCode): string {
  if (lang === 'mr' && alert.titleMr?.trim()) {
    return alert.titleMr;
  }
  if (lang === 'hi' && alert.titleHi?.trim()) {
    return alert.titleHi;
  }
  return alert.title;
}

export function getLocalizedAlertDescription(alert: ServiceAlert, lang: LanguageCode): string {
  if (lang === 'mr' && alert.descriptionMr?.trim()) {
    return alert.descriptionMr;
  }
  if (lang === 'hi' && alert.descriptionHi?.trim()) {
    return alert.descriptionHi;
  }
  return alert.description;
}

/**
 * Multilingual fuzzy stop search across English, Marathi, Hindi, aliases, IDs, and addresses.
 */
export function searchStops(stops: Stop[], rawQuery: string, activeOnly = true): Stop[] {
  const query = rawQuery.trim().toLowerCase();
  const base = activeOnly ? stops.filter((s) => s.active) : stops;
  if (!query) {
    return base;
  }

  const tokens = query.split(/\s+/).filter(Boolean);

  return base
    .map((stop) => {
      const haystack = [
        stop.name,
        stop.nameMr,
        stop.nameHi,
        stop.id,
        stop.address ?? '',
        ...(stop.aliases ?? []),
      ]
        .join(' ')
        .toLowerCase();

      const allMatch = tokens.every((tok) => haystack.includes(tok));
      if (!allMatch) {
        return null;
      }

      let score = 0;
      const lowerName = stop.name.toLowerCase();
      const lowerMr = stop.nameMr.toLowerCase();
      const lowerHi = stop.nameHi.toLowerCase();
      if (lowerName.startsWith(query) || lowerMr.startsWith(query) || lowerHi.startsWith(query)) {
        score += 100;
      } else if (
        lowerName.includes(query) ||
        lowerMr.includes(query) ||
        lowerHi.includes(query)
      ) {
        score += 60;
      } else if ((stop.aliases ?? []).some((a) => a.toLowerCase().includes(query))) {
        score += 50;
      } else {
        score += 20;
      }

      return {stop, score};
    })
    .filter((entry): entry is {stop: Stop; score: number} => entry !== null)
    .sort((a, b) => b.score - a.score || a.stop.name.localeCompare(b.stop.name))
    .map((entry) => entry.stop);
}

export function filterRoutes(
  routes: Route[],
  stopsMap: Map<string, Stop>,
  rawQuery: string,
  activeOnly = false
): Route[] {
  const query = rawQuery.trim().toLowerCase();
  return routes.filter((route) => {
    if (activeOnly && route.operatingStatus !== 'active') {
      return false;
    }
    if (!query) {
      return true;
    }
    const stopNames = route.orderedStopIds
      .map((id) => stopsMap.get(id))
      .filter((s): s is Stop => Boolean(s))
      .flatMap((s) => [s.name, s.nameMr, s.nameHi, ...(s.aliases ?? [])]);

    const combined = [
      route.id,
      route.routeNumber,
      route.name,
      route.nameMr,
      route.nameHi,
      ...stopNames,
    ]
      .join(' ')
      .toLowerCase();

    return combined.includes(query);
  });
}
