import { config } from '../../config';
import { haversineKm } from './location';
import { findRun, runningServices, stationCoordinates, type Service, type TimetableSet } from './timetable';

// The Train Master is at a station within this distance of it, and off the route beyond the second one.
const AT_STATION_KM = 1;
const OFF_ROUTE_KM = 10;
// A position is matched to a run only if that makes the train this early or this late at most.
const MAX_EARLY_MINUTES = 90;
const MAX_LATE_MINUTES = 12 * 60;

export interface Progress {
  runDate: string;
  /** Where the train is, in timetable minutes after it left its first station. */
  offset: number;
  /** Minutes behind the timetable. Negative when early. */
  delay: number;
}

type Place = { stop: number } | { offset: number };
type Point = { lat: number; lng: number };
/** A point the line passes, with the timetable minutes at which the train reaches and leaves it. */
type Waypoint = Point & { arrival: number; departure: number; stop: number | null };

/**
 * A fast train's two stops can be far apart, with the line curving between them.
 * Another train calling at both and more places in between shows where it goes.
 */
function stationsBetween(from: string, to: string, services: Service[], depth = 0): string[] {
  let best: string[] = [];
  for (const { stops } of services) {
    const i = stops.findIndex((s) => s.station === from);
    const j = stops.findIndex((s) => s.station === to);
    if (i < 0 || j < 0 || Math.abs(j - i) - 1 <= best.length) continue;
    const between = stops.slice(Math.min(i, j) + 1, Math.max(i, j)).map((s) => s.station);
    best = i < j ? between : between.reverse();
  }
  if (!best.length || depth >= 2) return best;
  const ends = [from, ...best, to];
  return ends.slice(1).flatMap((next, k) => [...stationsBetween(ends[k], next, services, depth + 1), ...(next === to ? [] : [next])]);
}

const routes = new WeakMap<Service, Waypoint[]>();

export function routeOf(service: Service, coordinates: Map<string, Point> = stationCoordinates): Waypoint[] {
  const cached = routes.get(service);
  if (cached) return cached;
  const all = [...runningServices().values()];
  const route: Waypoint[] = [];
  let previous: Waypoint | null = null;
  service.stops.forEach((stop, index) => {
    const point = coordinates.get(stop.station);
    if (!point) return;
    const next: Waypoint = { ...point, arrival: stop.arrivalOffset, departure: stop.departureOffset, stop: index };
    if (previous) {
      // Times at the places passed without stopping are shared out by distance.
      const path = [previous, ...stationsBetween(service.stops[previous.stop!].station, stop.station, all).flatMap((name) => coordinates.get(name) ?? []), next];
      const lengths = path.slice(1).map((p, k) => haversineKm(path[k].lat, path[k].lng, p.lat, p.lng));
      const total = lengths.reduce((sum, km) => sum + km, 0) || 1;
      let run = 0;
      for (let k = 1; k < path.length - 1; k++) {
        run += lengths[k - 1];
        const minutes = previous.departure + (run / total) * (next.arrival - previous.departure);
        route.push({ lat: path[k].lat, lng: path[k].lng, arrival: minutes, departure: minutes, stop: null });
      }
    }
    route.push(next);
    previous = next;
  });
  routes.set(service, route);
  return route;
}

/** Finds a GPS position on the route: at one of the train's stops, or part way along. */
export function placeOnRoute(service: Service, position: Point): Place | null {
  const route = routeOf(service);
  const away = (p: Point) => haversineKm(position.lat, position.lng, p.lat, p.lng);
  const station = route.find((p) => p.stop !== null && away(p) <= AT_STATION_KM);
  if (station) return { stop: station.stop! };

  let best: { km: number; offset: number } | null = null;
  // Stations are close enough together to treat each leg as flat.
  const x = Math.cos((position.lat * Math.PI) / 180);
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    const dx = (b.lng - a.lng) * x;
    const dy = b.lat - a.lat;
    const length = dx * dx + dy * dy;
    const t = length ? Math.min(1, Math.max(0, ((position.lng - a.lng) * x * dx + (position.lat - a.lat) * dy) / length)) : 0;
    const km = away({ lat: a.lat + dy * t, lng: a.lng + (b.lng - a.lng) * t });
    if (km <= OFF_ROUTE_KM && (!best || km < best.km)) {
      best = { km, offset: a.departure + t * (b.arrival - a.departure) };
    }
  }
  return best ? { offset: best.offset } : null;
}

const serviceOn = (number: string, runDate: string, set?: TimetableSet) =>
  runningServices(new Date(`${runDate}T06:00:00Z`), set).get(number);

/** When the run leaves its first station, or null when the train does not run that day. */
function runStart(number: string, runDate: string): { service: Service; start: number } | null {
  const service = serviceOn(number, runDate);
  if (!service) return null;
  const run = findRun(number, service.stops[0].station, service.stops[service.stops.length - 1].station, runDate);
  return run ? { service, start: run.departureTime.getTime() } : null;
}

/** Works out which run a GPS position belongs to, how far along it is and how late. */
export function trackTrain(number: string, position: Point, previous: Progress | null, now: Date = new Date()): Progress | null {
  let best: Progress | null = null;
  const today = Date.parse(now.toISOString().slice(0, 10));
  for (let days = -2; days <= 1; days++) {
    const runDate = new Date(today + days * 86_400_000).toISOString().slice(0, 10);
    const run = runStart(number, runDate);
    if (!run) continue;
    const place = placeOnRoute(run.service, position);
    if (!place) continue;
    const elapsed = (now.getTime() - run.start) / 60_000;
    let offset: number;
    let delay: number;
    if ('stop' in place) {
      const { arrivalOffset, departureOffset } = run.service.stops[place.stop];
      offset = Math.min(departureOffset, Math.max(arrivalOffset, elapsed));
      delay = elapsed - offset;
    } else {
      offset = place.offset;
      delay = elapsed - offset;
    }
    if (delay < -MAX_EARLY_MINUTES || delay > MAX_LATE_MINUTES) continue;
    // GPS noise must not move a train backwards within a run.
    if (previous?.runDate === runDate) offset = Math.max(offset, previous.offset);
    if (!best || Math.abs(delay) < Math.abs(best.delay)) best = { runDate, offset, delay: Math.round(delay) };
  }
  return best;
}

export interface TrainWithProgress {
  number: string;
  progress?: { runDate?: string | null; offset?: number | null; delay?: number | null } | null;
  location?: { receivedAt?: Date | null } | null;
}

export const savedProgress = (train: TrainWithProgress): Progress | null => {
  const p = train.progress;
  return p?.runDate && p.offset != null && p.delay != null ? { runDate: p.runDate, offset: p.offset, delay: p.delay } : null;
};

export interface StopTime {
  station: string;
  scheduledArrival: string;
  scheduledDeparture: string;
  expectedArrival: string;
  expectedDeparture: string;
  passed: boolean;
}

export interface RunState {
  runDate: string;
  /** LIVE: from a fresh position. LAST_KNOWN: carried on from an older one. TIMETABLE: no position for this run. */
  source: 'LIVE' | 'LAST_KNOWN' | 'TIMETABLE';
  delayMinutes: number | null;
  /** The train has reached the end of its route. */
  finished: boolean;
  stops: StopTime[];
}

/** Where one day's run of a train has got to, with the expected time at every stop. */
export function runState(train: TrainWithProgress, runDate: string, now: Date = new Date()): RunState | null {
  const run = runStart(train.number, runDate);
  if (!run) return null;
  const saved = savedProgress(train);
  const progress = saved?.runDate === runDate ? saved : null;
  const receivedAt = train.location?.receivedAt;
  const fresh = Boolean(progress && receivedAt && now.getTime() - new Date(receivedAt).getTime() <= config.staleAfterSeconds * 1000);
  const delay = progress?.delay ?? 0;
  const elapsed = (now.getTime() - run.start) / 60_000;
  // A live position is trusted as it is: a train held at a station has not passed it, whatever the time.
  const position = fresh ? progress!.offset : Math.max(progress?.offset ?? -Infinity, elapsed - delay);
  const at = (minutes: number) => new Date(run.start + minutes * 60_000).toISOString();
  const last = run.service.stops[run.service.stops.length - 1];
  const finished = position >= last.arrivalOffset;
  return {
    runDate,
    source: !progress ? 'TIMETABLE' : fresh ? 'LIVE' : 'LAST_KNOWN',
    delayMinutes: progress ? delay : null,
    finished,
    stops: run.service.stops.map((s) => ({
      station: s.station,
      scheduledArrival: at(s.arrivalOffset),
      scheduledDeparture: at(s.departureOffset),
      expectedArrival: at(s.arrivalOffset + delay),
      expectedDeparture: at(s.departureOffset + delay),
      passed: finished || position > s.departureOffset,
    })),
  };
}

/** The run to show for a train when none is asked for: the one being tracked, else the current or next one. */
export function currentRun(train: TrainWithProgress, now: Date = new Date()): RunState | null {
  const saved = savedProgress(train);
  if (saved) {
    const state = runState(train, saved.runDate, now);
    if (state && !state.finished) return state;
  }
  const today = Date.parse(now.toISOString().slice(0, 10));
  for (let days = -1; days <= 8; days++) {
    const state = runState(train, new Date(today + days * 86_400_000).toISOString().slice(0, 10), now);
    if (state && !state.finished) return state;
  }
  return null;
}

/** The line a train follows, for drawing on the map. */
export function routeLine(number: string, runDate: string): [number, number][] {
  const service = serviceOn(number, runDate);
  return service ? routeOf(service).map((p) => [p.lat, p.lng]) : [];
}
