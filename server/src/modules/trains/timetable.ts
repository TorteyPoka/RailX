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
  /** intercity, mail, commuter and so on. */
  type: string;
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
      services.set(row.train, { train: row.train, name: row.name, type: row.type, status: row.status as Service['status'], offDays, stops: [] });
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

/** Every train that runs under the timetable in force on the given day, by train number. */
export function runningServices(now: Date = new Date(), { timetables }: TimetableSet = current): Map<string, Service> {
  const date = new Date(now.getTime() + BANGLADESH_OFFSET_MS).toISOString().slice(0, 10);
  const timetable = [...timetables].reverse().find((candidate) => candidate.effectiveFrom <= date);
  return new Map([...(timetable?.services ?? [])].filter(([, service]) => service.status === 'running'));
}

/** The first time the train leaves its first station after the given moment, skipping its weekly off days. */
export function nextDeparture(service: Service, after: Date): Date {
  const [hours, minutes] = service.stops[0].departure!.split(':').map(Number);
  const day = new Date(after.getTime() + BANGLADESH_OFFSET_MS);
  day.setUTCHours(hours, minutes, 0, 0);
  // DAYS starts on Saturday, getUTCDay on Sunday.
  const isOff = () => service.offDays.includes(DAYS[(day.getUTCDay() + 1) % 7]);
  for (let i = 0; i < 14 && (day.getTime() - BANGLADESH_OFFSET_MS <= after.getTime() || isOff()); i++) day.setUTCDate(day.getUTCDate() + 1);
  return new Date(day.getTime() - BANGLADESH_OFFSET_MS);
}

const shiftDate = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export interface Run {
  /** Bangladesh date the train leaves its first station. Overnight trains reach later stops a day after it. */
  runDate: string;
  departureTime: Date;
  arrivalTime: Date;
}

/** The run of a train that leaves `from` on the given Bangladesh date, or null when it does not run then. */
export function findRun(train: string, from: string, to: string, date: string, set: TimetableSet = current): Run | null {
  // Noon in Bangladesh, so the timetable is the one in force on that date.
  const service = runningServices(new Date(`${date}T06:00:00Z`), set).get(train);
  const start = service?.stops.find((stop) => stop.station === from);
  const end = service?.stops.find((stop) => stop.station === to);
  if (!service || !start || !end || service.stops.indexOf(end) <= service.stops.indexOf(start)) return null;
  const firstMinute = toMinutes(service.stops[0].departure!)!;
  const runDate = shiftDate(date, -Math.floor((firstMinute + start.departureOffset) / DAY_MINUTES));
  if (service.offDays.includes(DAYS[(new Date(`${runDate}T00:00:00Z`).getUTCDay() + 1) % 7])) return null;
  const at = (offset: number) => new Date(Date.parse(`${runDate}T00:00:00Z`) - BANGLADESH_OFFSET_MS + (firstMinute + offset) * 60_000);
  return { runDate, departureTime: at(start.departureOffset), arrivalTime: at(end.arrivalOffset) };
}

/** The Bangladesh date of a moment, such as 2026-12-26. */
export const bangladeshDate = (time: Date) => new Date(time.getTime() + BANGLADESH_OFFSET_MS).toISOString().slice(0, 10);
