import { z } from 'zod';
import { config } from '../../config';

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

interface TrainLike {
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
