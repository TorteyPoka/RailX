import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadTimetables, scheduledArrival, TIMETABLE_DIR } from '../src/modules/trains/timetable';

const arrival = (name: string, number: string | undefined, from: string, to: string, departure: string) =>
  scheduledArrival({ name, number }, from, to, new Date(departure))?.toISOString() ?? null;
const bd = (time: string) => new Date(`${time}+06:00`).toISOString();

describe('scheduledArrival', () => {
  it('uses intermediate stops and older station spellings', () => {
    expect(arrival('Parabat Express', '709', 'Dhaka (Kamalapur)', 'Srimangal', '2026-01-04T06:30:00+06:00')).toBe(bd('2026-01-04T10:32:00'));
  });
  it('carries overnight trains into the next day', () => {
    expect(arrival('Turna', '741', 'Chattogram', 'Dhaka', '2026-01-04T23:30:00+06:00')).toBe(bd('2026-01-05T05:10:00'));
    expect(arrival('Turna', '741', 'Feni', 'Dhaka', '2026-01-05T00:52:00+06:00')).toBe(bd('2026-01-05T05:10:00'));
  });
  it('finds the right direction by name when the number belongs to the return train', () => {
    expect(arrival('Suborno Express', '701', 'Dhaka', 'Chattogram', '2026-01-04T16:30:00+06:00')).toBe(bd('2026-01-04T21:25:00'));
  });
  it('picks the right service when a name runs several times a day', () => {
    expect(arrival('Titas Commuter', undefined, 'Dhaka', 'Akhaura', '2026-01-04T17:45:00+06:00')).toBe(bd('2026-01-04T21:30:00'));
  });
  it('returns null when the ticket matches no train', () => {
    expect(arrival('Suborno Express', '702', 'Dhaka', 'Chattogram', '2026-01-04T03:00:00+06:00')).toBeNull();
    expect(arrival('Tanguar Express', '820', 'Dhaka', 'Sylhet', '2026-01-04T18:00:00+06:00')).toBeNull();
    expect(arrival('Suborno Express', '702', 'Dhaka', 'Nowhere', '2026-01-04T16:30:00+06:00')).toBeNull();
  });
});

describe('loading a new edition', () => {
  let dir: string;
  const stops = () => path.join(dir, '2027-01-15', 'stops.csv');
  const edit = (from: string, to: string) => {
    const text = readFileSync(stops(), 'utf8');
    expect(text).toContain(from);
    writeFileSync(stops(), text.replace(from, to));
  };
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'timetable-'));
    cpSync(TIMETABLE_DIR, dir, { recursive: true });
    cpSync(path.join(dir, '2025-03-10'), path.join(dir, '2027-01-15'), { recursive: true });
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('applies from its date and leaves earlier journeys alone', () => {
    edit('702,Chattogram,21:25', '702,Chattogram,21:40');
    const set = loadTimetables(dir);
    const on = (day: string) => scheduledArrival({ name: 'Suborno Express', number: '702' }, 'Dhaka', 'Chattogram', new Date(`${day}T16:30:00+06:00`), set)?.toISOString();
    expect(on('2027-01-14')).toBe(bd('2027-01-14T21:25:00'));
    expect(on('2027-01-15')).toBe(bd('2027-01-15T21:40:00'));
  });
  it('accepts files saved by Excel', () => {
    writeFileSync(stops(), readFileSync(stops(), 'utf8').replace(/\n/g, '\r\n').replace(/,0(\d:)/g, ',$1'));
    expect(() => loadTimetables(dir)).not.toThrow();
  });
  it.each([
    ['a mistyped time', '702,Dhaka Airport,16:53', '702,Dhaka Airport,16:73', /not a time/],
    ['a time out of order', '702,Dhaka Airport,16:53', '702,Dhaka Airport,15:53', /out of order/],
    ['an unknown station', '702,Dhaka Airport', '702,Dhaka Airprt', /not in stations.csv/],
  ])('rejects %s', (_label, from, to, message) => {
    edit(from, to);
    expect(() => loadTimetables(dir)).toThrow(message);
  });
});
