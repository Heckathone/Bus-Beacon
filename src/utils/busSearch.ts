import { STOP_BY_ID } from '../data/kolkataTransit';
import type { BusStop, MatchedBus } from '../types/transit';

/** Stop names shorter than this are too ambiguous to match ("a", "b"). */
const MIN_STOP_QUERY_LENGTH = 2;

export function normalizeQuery(query: string | undefined | null): string {
  return (query ?? '').trim().toLowerCase();
}

export function stopMatchesQuery(stop: BusStop, query: string): boolean {
  const q = normalizeQuery(query);
  if (q.length < MIN_STOP_QUERY_LENGTH) return false;
  return `${stop.name} ${stop.shortName} ${stop.area}`.toLowerCase().includes(q);
}

/** The stops of this bus's route that match the query, in route order. */
export function matchingStopsOnBus(bus: MatchedBus, query: string): BusStop[] {
  return bus.stopIds
    .map((id) => STOP_BY_ID[id])
    .filter((stop): stop is BusStop => Boolean(stop) && stopMatchesQuery(stop, query));
}

/**
 * One matcher for the whole app: the nearby list and the map both use it, so
 * what the search box filters is exactly what the map highlights.
 * An empty query matches everything.
 */
export function busMatchesQuery(bus: MatchedBus, query: string): boolean {
  const q = normalizeQuery(query);
  if (!q) return true;
  const fields = `${bus.busNumber} ${bus.name} ${bus.category} ${bus.originTerminal ?? ''} ${bus.destinationTerminal ?? ''}`;
  if (fields.toLowerCase().includes(q)) return true;
  return matchingStopsOnBus(bus, q).length > 0;
}
