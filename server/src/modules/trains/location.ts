import { z } from 'zod';
import { config } from '../../config';
import { scheduledArrival } from './timetable';

export const locationInput = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    speed: z.number().min(0).max(120).optional(),
    timestamp: z.string().datetime().optional(),
  })
  .refine((v) => !(v.lat === 0 && v.lng === 0), { message: 'Coordinates (0,0) are not a valid train position' });

export type LocationState = 'LIVE' | 'STALE' | 'UNAVAILABLE';

export interface LocationInfo {
  state: LocationState;
  lat: number | null;
  lng: number | null;
  speed: number | null;
  updatedAt: string | null;
  ageSeconds: number | null;
  staleAfterSeconds: number;
  nearestStation: string | null;
}

export interface ArrivalEstimate {
  station: string;
  etaAt: string;
  etaSeconds: number;
  scheduledAt: string | null;
  delayMinutes: number | null;
  source: 'TIMETABLE' | 'LIVE_SPEED';
}

interface TrainLike {
  name?: string;
  number?: string;
  from?: string;
  location?: { lat?: number | null; lng?: number | null; speed?: number | null; receivedAt?: Date | null } | null;
  stations?: { name: string; lat?: number | null; lng?: number | null }[] | null;
}

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(bLat - aLat) / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function describeLocation(
  train: TrainLike,
  now: Date = new Date(),
  staleAfterSeconds: number = config.staleAfterSeconds,
): LocationInfo {
  const loc = train.location;
  const base = { staleAfterSeconds, speed: null, lat: null, lng: null, updatedAt: null, ageSeconds: null, nearestStation: null };
  if (!loc || loc.lat == null || loc.lng == null || !loc.receivedAt) return { ...base, state: 'UNAVAILABLE' };

  const ageSeconds = Math.max(0, Math.round((now.getTime() - new Date(loc.receivedAt).getTime()) / 1000));
  const state: LocationState = ageSeconds > staleAfterSeconds ? 'STALE' : 'LIVE';

  let nearestStation: string | null = null;
  if (state === 'LIVE') {
    let best = config.nearStationKm;
    for (const s of train.stations ?? []) {
      if (s.lat == null || s.lng == null) continue;
      const d = haversineKm(loc.lat, loc.lng, s.lat, s.lng);
      if (d <= best) {
        best = d;
        nearestStation = s.name;
      }
    }
  }
  return {
    state,
    lat: loc.lat,
    lng: loc.lng,
    speed: loc.speed ?? null,
    updatedAt: new Date(loc.receivedAt).toISOString(),
    ageSeconds,
    staleAfterSeconds,
    nearestStation,
  };
}

export function estimateArrival(
  train: TrainLike,
  stationName: string,
  now: Date = new Date(),
  from?: string,
  departureTime?: Date,
): ArrivalEstimate | null {
  const loc = train.location;
  const station = train.stations?.find((candidate) => candidate.name.toLowerCase() === stationName.toLowerCase());
  if (!loc || loc.lat == null || loc.lng == null || !loc.receivedAt || !loc.speed || loc.speed <= 0 || !station || station.lat == null || station.lng == null) {
    return null;
  }
  const distanceKm = haversineKm(loc.lat, loc.lng, station.lat, station.lng);
  const etaSeconds = Math.ceil((distanceKm / (loc.speed * 3.6)) * 3600);
  const etaAt = new Date(now.getTime() + etaSeconds * 1000);
  const scheduledAt = train.name && from && departureTime ? scheduledArrival({ name: train.name, number: train.number }, from, station.name, departureTime) : null;
  return {
    station: station.name,
    etaAt: etaAt.toISOString(),
    etaSeconds,
    scheduledAt: scheduledAt?.toISOString() ?? null,
    delayMinutes: scheduledAt ? Math.round((etaAt.getTime() - scheduledAt.getTime()) / 60_000) : null,
    source: scheduledAt ? 'TIMETABLE' : 'LIVE_SPEED',
  };
}
