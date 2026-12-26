import { useEffect, useState } from 'react';
import { api } from '../../core/api';
import { getSocket } from '../../core/socket';
import type { LocationInfo, RunState, StampedLocation, TrainSummary } from '../../core/types';

export const stamp = (l: LocationInfo): StampedLocation => ({ ...l, clientReceivedAt: Date.now() });

export function liveState(info: StampedLocation, nowMs: number): { state: LocationInfo['state']; ageSeconds: number | null } {
  if (info.state === 'UNAVAILABLE' || info.ageSeconds == null) return { state: 'UNAVAILABLE', ageSeconds: null };
  const age = info.ageSeconds + (nowMs - info.clientReceivedAt) / 1000;
  return { state: age > info.staleAfterSeconds ? 'STALE' : 'LIVE', ageSeconds: age };
}

export function useNow(intervalMs = 5000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

// Times move on even when the Train Master sends nothing, so ask again now and then.
const REFRESH_MS = 60_000;

export function useTrainLocation(trainId: string) {
  const [data, setData] = useState<{ train: TrainSummary; location: StampedLocation; run: RunState | null; route: [number, number][] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setData(null); setError(null);
    const socket = getSocket();
    const load = () =>
      api<{ train: TrainSummary; location: LocationInfo; run: RunState | null; route: [number, number][] }>(`/trains/${trainId}`)
        .then((r) => { if (!cancelled) { setData({ ...r, location: stamp(r.location) }); setError(null); } })
        .catch((e: Error) => !cancelled && setError(e.message));

    const onLoc = (m: { trainId: string }) => { if (m.trainId === trainId) void load(); };
    const join = () => { socket.emit('train:join', trainId); setConnected(true); void load(); };
    const onDisc = () => setConnected(false);

    socket.on('train:location', onLoc);
    socket.on('connect', join);
    socket.on('disconnect', onDisc);
    if (socket.connected) join(); else void load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
      socket.emit('train:leave', trainId);
      socket.off('train:location', onLoc);
      socket.off('connect', join);
      socket.off('disconnect', onDisc);
    };
  }, [trainId]);

  return { data, error, connected };
}
