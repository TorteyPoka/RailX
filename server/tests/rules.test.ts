import { describe, expect, it } from 'vitest';
import { boardingStops, isExpired } from '../src/modules/tickets/rules';
import { describeLocation, haversineKm } from '../src/modules/trains/location';
import { runState, trackTrain } from '../src/modules/trains/progress';
import { stationCoordinates } from '../src/modules/trains/timetable';

const now = new Date('2026-01-01T00:00:00Z');

describe('describeLocation', () => {
  const stations = [{ name: 'Feni', lat: 23.0159, lng: 91.3976 }];
  const at = (secAgo: number) => ({
    stations,
    location: { lat: 23.02, lng: 91.4, speed: 10, receivedAt: new Date(now.getTime() - secAgo * 1000) },
  });
  it('is UNAVAILABLE with no update, and exposes no coordinates', () => {
    const r = describeLocation({ stations }, now, 60);
    expect(r.state).toBe('UNAVAILABLE');
    expect(r.lat).toBeNull();
  });
  it('is LIVE when fresh and reports the nearby station', () => {
    const r = describeLocation(at(10), now, 60);
    expect(r.state).toBe('LIVE');
    expect(r.nearestStation).toBe('Feni');
  });
  it('is STALE when older than the timeout and drops the station claim', () => {
    const r = describeLocation(at(120), now, 60);
    expect(r.state).toBe('STALE');
    expect(r.nearestStation).toBeNull();
    expect(r.lat).not.toBeNull();
  });
  it('haversine is sane', () => expect(haversineKm(23.7329, 90.4255, 22.3303, 91.8312)).toBeGreaterThan(200));
});

// Suborno Express 702 leaves Dhaka at 16:30 Bangladesh time and reaches Chattogram at 21:25. 2026-12-29 is a Tuesday.
const day = '2026-12-29';
const at = (time: string) => new Date(`${day}T${time}:00+06:00`);
const dhaka = stationCoordinates.get('Dhaka')!;
const train = (progress: ReturnType<typeof trackTrain>, receivedAt?: Date) => ({ number: '702', progress, location: { receivedAt } });

describe('train progress', () => {
  it('holds a late train at its first station until the Train Master leaves', () => {
    const progress = trackTrain('702', dhaka, null, at('17:00'))!;
    expect(progress).toMatchObject({ runDate: day, offset: 0, delay: 30 });
    const run = runState(train(progress, at('17:00')), day, at('17:00'))!;
    expect(run.source).toBe('LIVE');
    expect(run.stops[0].passed).toBe(false);
    expect(run.stops[run.stops.length - 1].expectedArrival).toBe(at('21:55').toISOString());
  });
  it('follows the timetable when no position has been sent', () => {
    expect(runState(train(null), day, at('16:00'))!.stops[0].passed).toBe(false);
    const run = runState(train(null), day, at('16:40'))!;
    expect(run.stops[0].passed).toBe(true);
    expect(run.delayMinutes).toBeNull();
  });
  it('carries the last delay forward once the position goes stale', () => {
    const progress = trackTrain('702', dhaka, null, at('17:00'));
    const run = runState(train(progress, at('17:00')), day, at('17:30'))!;
    expect(run.source).toBe('LAST_KNOWN');
    expect(run.delayMinutes).toBe(30);
    expect(run.stops[0].passed).toBe(true);
  });
  it('measures the delay of a non-stop train part way along the line', () => {
    const progress = trackTrain('702', stationCoordinates.get('Cumilla')!, null, at('20:00'))!;
    expect(progress.runDate).toBe(day);
    expect(progress.offset).toBeGreaterThan(60);
    expect(progress.offset).toBeLessThan(240);
  });
  it('ignores a position far from the route', () => expect(trackTrain('702', { lat: 25.7, lng: 89.2 }, null, at('17:00'))).toBeNull());
});

describe('tickets follow the train', () => {
  const run = (time: string) => runState(train(null), day, at(time));
  it('offers only the stations the train has yet to leave', () => {
    const before = boardingStops(run('16:00'), 'Dhaka', 'Chattogram').map((s) => s.station);
    const after = boardingStops(run('16:40'), 'Dhaka', 'Chattogram').map((s) => s.station);
    expect(before[0]).toBe('Dhaka');
    expect(after).not.toContain('Dhaka');
    expect(after).toContain('Dhaka Airport');
    expect(boardingStops(run('20:00'), 'Dhaka', 'Dhaka Airport')).toEqual([]);
  });
  it('expires once the train reaches the final station', () => {
    expect(isExpired(run('21:00'), 'Chattogram')).toBe(false);
    expect(isExpired(run('21:25'), 'Chattogram')).toBe(true);
    expect(isExpired(null, 'Chattogram')).toBe(true);
  });
});
