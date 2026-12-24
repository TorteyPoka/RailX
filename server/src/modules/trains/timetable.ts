import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

// Schedules live in server/data/timetable, one folder per edition, named by the date it takes effect.
// See the README in that folder for how to add a new one.
export const TIMETABLE_DIR = path.resolve(__dirname, '../../../data/timetable');

const DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const DAY_MINUTES = 24 * 60;
const BANGLADESH_OFFSET_MS = 6 * 3_600_000;
// A ticket this far from every printed departure is not on the timetable.
const MAX_DEPARTURE_MISMATCH_MINUTES = 60;

export interface Stop {
  station: string;
  arrival: string | null;
  departure: string | null;
  /** Minutes after the train leaves its first station. */
  arrivalOffset: number;
  departureOffset: number;
}

export interface Service {
  /** Train number, or the name for trains printed without a number. */
  train: string;
  name: string;
  status: 'running' | 'proposed';
  offDays: string[];
  stops: Stop[];
}

export interface Timetable {
  effectiveFrom: string;
  services: Map<string, Service>;
}

export interface TimetableSet {
  /** Oldest first. */
  timetables: Timetable[];
  station: (name: string) => string | undefined;
}

const normalize = (value: string) => value.toLowerCase().replace(/[()\s-]/g, '');

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]];
  let field = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (input[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',' || ch === '\n') {
      rows[rows.length - 1].push(field.trim());
      field = '';
      if (ch === '\n') rows.push([]);
    } else field += ch;
  }
  rows[rows.length - 1].push(field.trim());
  const [header, ...body] = rows.filter((row) => row.some(Boolean));
  return body.map((row) => Object.fromEntries(header.map((name, i) => [name, row[i] ?? ''])));
}

function toMinutes(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Reads and checks every edition. Throws one error listing all problems found. */
export function loadTimetables(dir: string = TIMETABLE_DIR): TimetableSet {
  const problems: string[] = [];
  const read = (...file: string[]) => parseCsv(readFileSync(path.join(dir, ...file), 'utf8'));

  const stationNames = new Map<string, string>();
  for (const row of read('stations.csv')) {
    for (const name of [row.name, ...row.aliases.split(';')].filter(Boolean)) {
      const existing = stationNames.get(normalize(name));
      if (existing && existing !== row.name) problems.push(`stations.csv: "${name}" is used by both ${existing} and ${row.name}`);
      stationNames.set(normalize(name), row.name);
    }
  }
  const station = (name: string) => stationNames.get(normalize(name));

  const isDate = (name: string) => /^\d{4}-\d{2}-\d{2}$/.test(name) && new Date(`${name}T00:00:00Z`).toJSON()?.startsWith(name);
  const folders = readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  for (const name of folders) if (!isDate(name)) problems.push(`${name}: folder name must be a date such as 2027-01-15`);

  const timetables = folders.filter(isDate).map((effectiveFrom): Timetable => {
    const services = new Map<string, Service>();
    const fail = (message: string) => problems.push(`${effectiveFrom}: ${message}`);

    for (const row of read(effectiveFrom, 'trains.csv')) {
      const offDays = row.off_days.split(' ').filter(Boolean);
      if (!row.train || !row.name) fail(`trains.csv has a row without a train or name (${row.train || row.name})`);
      if (services.has(row.train)) fail(`train ${row.train} is listed twice in trains.csv`);
      if (row.status !== 'running' && row.status !== 'proposed') fail(`train ${row.train}: status must be running or proposed`);
      for (const day of offDays) if (!DAYS.includes(day)) fail(`train ${row.train}: off day "${day}" must be one of ${DAYS.join(' ')}`);
      services.set(row.train, { train: row.train, name: row.name, status: row.status as Service['status'], offDays, stops: [] });
    }

    for (const row of read(effectiveFrom, 'stops.csv')) {
      const service = services.get(row.train);
      const name = station(row.station);
      if (!service) { fail(`stops.csv: train ${row.train} is not in trains.csv`); continue; }
      if (!name) fail(`train ${row.train}: station "${row.station}" is not in stations.csv`);
      for (const time of [row.arrival, row.departure]) {
        if (time && toMinutes(time) === null) fail(`train ${row.train} at ${row.station}: "${time}" is not a time such as 07:05`);
      }
      service.stops.push({
        station: name ?? row.station, arrival: row.arrival || null, departure: row.departure || null, arrivalOffset: 0, departureOffset: 0,
      });
    }

    for (const { train, stops } of services.values()) {
      if (stops.length < 2) { fail(`train ${train} needs at least two stops`); continue; }
      if (new Set(stops.map((stop) => stop.station)).size !== stops.length) fail(`train ${train} lists a station twice`);
      let clock = toMinutes(stops[0].departure ?? '') ?? 0;
      let offset = 0;
      // Times only ever move forward, so a smaller clock time means the train has passed midnight.
      const advance = (time: string | null) => {
        const minutes = toMinutes(time ?? '');
        if (minutes === null) return offset;
        offset += (minutes - clock + DAY_MINUTES) % DAY_MINUTES;
        clock = minutes;
        return offset;
      };
      stops.forEach((stop, i) => {
        if (i > 0 && !stop.arrival) fail(`train ${train} at ${stop.station}: arrival is missing`);
        if (i < stops.length - 1 && !stop.departure) fail(`train ${train} at ${stop.station}: departure is missing`);
        stop.arrivalOffset = i === 0 ? 0 : advance(stop.arrival);
        stop.departureOffset = advance(stop.departure);
      });
      // A mistyped or out-of-order time shows up as an extra day.
      if (offset >= DAY_MINUTES) fail(`train ${train}: times are out of order, the journey adds up to ${Math.floor(offset / 60)} hours`);
    }
    return { effectiveFrom, services };
  });

  if (!timetables.length) problems.push('no timetable folder found');
  if (problems.length) throw new Error(`Timetable problems:\n${problems.map((problem) => `- ${problem}`).join('\n')}`);
  return { timetables, station };
}

const current = loadTimetables();

/** The arrival printed in the timetable in force on the departure date, or null when the ticket matches no train. */
export function scheduledArrival(
  train: { name: string; number?: string },
  from: string,
  to: string,
  departureTime: Date,
  { timetables, station }: TimetableSet = current,
): Date | null {
  // Shifted so that the UTC fields hold Bangladesh clock time.
  const local = new Date(departureTime.getTime() + BANGLADESH_OFFSET_MS);
  const date = local.toISOString().slice(0, 10);
  const timetable = [...timetables].reverse().find((candidate) => candidate.effectiveFrom <= date);
  const fromStation = station(from);
  const toStation = station(to);
  if (!timetable || !fromStation || !toStation) return null;

  const departureMinute = local.getUTCHours() * 60 + local.getUTCMinutes();
  const match = (services: Service[]) => {
    let best: { lateBy: number; journey: number } | null = null;
    for (const service of services) {
      const start = service.stops.findIndex((stop) => stop.station === fromStation);
      const end = service.stops.findIndex((stop) => stop.station === toStation);
      if (service.status !== 'running' || start < 0 || end <= start) continue;
      const scheduled = toMinutes(service.stops[start].departure!)!;
      const half = DAY_MINUTES / 2;
      const lateBy = ((departureMinute - scheduled + half + DAY_MINUTES) % DAY_MINUTES) - half;
      if (Math.abs(lateBy) > MAX_DEPARTURE_MISMATCH_MINUTES || (best && Math.abs(best.lateBy) <= Math.abs(lateBy))) continue;
      best = { lateBy, journey: service.stops[end].arrivalOffset - service.stops[start].departureOffset };
    }
    return best;
  };

  const numbered = timetable.services.get(train.number ?? '');
  const found = (numbered && match([numbered]))
    ?? match([...timetable.services.values()].filter((service) => normalize(service.name) === normalize(train.name)));
  if (!found) return null;
  const result = new Date(departureTime.getTime() + (found.journey - found.lateBy) * 60_000);
  result.setUTCSeconds(0, 0);
  return result;
}
