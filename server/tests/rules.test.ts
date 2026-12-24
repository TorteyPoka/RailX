import { describe, expect, it } from 'vitest';
import { checkEligibility } from '../src/modules/tickets/rules';
import { canTrack } from '../src/modules/trains/access';
import { describeLocation, estimateArrival, haversineKm } from '../src/modules/trains/location';

const rules = { minHoursBeforeDeparture: 2, maxPriceRatio: 1, allowCancelledJourney: false };
const now = new Date('2026-01-01T00:00:00Z');
const ticket = (o: Partial<any> = {}) => ({
  owner: 'u1', status: 'ACTIVE', originalPrice: 1000, journeyCancelled: false,
  departureTime: new Date('2026-01-01T10:00:00Z'), ...o,
});

describe('checkEligibility', () => {
  it('accepts an active, owned, future ticket at or below original price', () => {
    expect(checkEligibility(ticket(), 'u1', 900, now, rules).ok).toBe(true);
  });
  it.each(['LISTED', 'TRANSFERRED', 'USED', 'CANCELLED', 'EXPIRED'])('rejects %s tickets', (status) => {
    expect(checkEligibility(ticket({ status }), 'u1', 900, now, rules).ok).toBe(false);
  });
  it('rejects non-owners', () => expect(checkEligibility(ticket(), 'u2', 900, now, rules).ok).toBe(false));
  it('rejects price above cap', () => expect(checkEligibility(ticket(), 'u1', 1001, now, rules).ok).toBe(false));
  it('rejects cancelled journeys unless configured', () => {
    expect(checkEligibility(ticket({ journeyCancelled: true }), 'u1', 900, now, rules).ok).toBe(false);
    expect(checkEligibility(ticket({ journeyCancelled: true }), 'u1', 900, now, { ...rules, allowCancelledJourney: true }).ok).toBe(true);
  });
  it('rejects inside the cutoff window', () => {
    const late = ticket({ departureTime: new Date('2026-01-01T01:00:00Z') });
    expect(checkEligibility(late, 'u1', 900, now, rules).ok).toBe(false);
  });
});

describe('canTrack', () => {
  const departed = (hoursAgo: number) => ticket({ departureTime: new Date(now.getTime() - hoursAgo * 3_600_000) });
  it('allows tracking before departure', () => expect(canTrack(ticket(), now)).toBe(true));
  it('keeps tracking on during the journey', () => expect(canTrack(departed(12), now)).toBe(true));
  it('stops once the journey is over', () => expect(canTrack(departed(18), now)).toBe(false));
  it.each(['LISTED', 'TRANSFERRED', 'USED', 'CANCELLED', 'EXPIRED'])('rejects %s tickets', (status) =>
    expect(canTrack(ticket({ status }), now)).toBe(false));
  it('rejects cancelled journeys', () => expect(canTrack(ticket({ journeyCancelled: true }), now)).toBe(false));
});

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

describe('estimateArrival', () => {
  const train = {
    stations: [
      { name: 'Feni', lat: 23.0159, lng: 91.3976 },
      { name: 'Chattogram', lat: 22.3303, lng: 91.8312 },
    ],
    location: { lat: 23.02, lng: 91.4, speed: 10, receivedAt: now },
  };
  it('estimates arrival from current distance and speed', () => {
    const result = estimateArrival(train, 'feni', now);
    expect(result?.station).toBe('Feni');
    expect(result?.etaSeconds).toBeGreaterThan(0);
    expect(new Date(result!.etaAt).getTime()).toBe(now.getTime() + result!.etaSeconds * 1000);
  });
  it('returns null when speed or station data cannot support an estimate', () => {
    expect(estimateArrival({ ...train, location: { ...train.location, speed: 0 } }, 'Feni', now)).toBeNull();
    expect(estimateArrival(train, 'Dhaka', now)).toBeNull();
  });
  it('uses the published terminal arrival for a matching service', () => {
    const result = estimateArrival(
      { ...train, name: 'Suborno Express' },
      'Chattogram',
      now,
      'Dhaka',
      new Date('2026-01-01T16:30:00+06:00'),
    );
    expect(result?.scheduledAt).toBe('2026-01-01T15:25:00.000Z');
    expect(result?.source).toBe('TIMETABLE');
  });
});
