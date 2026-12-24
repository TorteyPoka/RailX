import { useEffect, useState } from 'react';
import { api } from '../../core/api';
import { getSocket } from '../../core/socket';
import type { LocationInfo, StampedLocation, TrainSummary } from '../../core/types';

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

export function useTrainLocation(trainId: string | undefined) {
  const [train, setTrain] = useState<TrainSummary | null>(null);
  const [location, setLocation] = useState<StampedLocation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);

  useEffect(() => {
    if (!trainId) return;
    let cancelled = false;
    const socket = getSocket();
    const load = () =>
      api<{ train: TrainSummary }>(`/trains/${trainId}/location`)
        .then((r) => { if (!cancelled) { setTrain(r.train); setLocation(stamp(r.train.location)); setError(null); } })
        .catch((e: Error) => !cancelled && setError(e.message));

    const onLoc = (m: { trainId: string; location: LocationInfo }) => m.trainId === trainId && setLocation(stamp(m.location));
    const onDenied = (m: { trainId: string }) => {
      if (m.trainId !== trainId) return;
      setLocation(null); setError('A valid ticket for this train is required');
    };
    const join = () => { socket.emit('train:join', trainId); setConnected(true); load(); };
    const onDisc = () => setConnected(false);

    socket.on('train:location', onLoc);
    socket.on('train:access-denied', onDenied);
    socket.on('connect', join);
    socket.on('disconnect', onDisc);
    if (socket.connected) join(); else load();
    return () => {
      cancelled = true;
      socket.emit('train:leave', trainId);
      socket.off('train:location', onLoc);
      socket.off('train:access-denied', onDenied);
      socket.off('connect', join);
      socket.off('disconnect', onDisc);
    };
  }, [trainId]);

  return { train, location, error, connected };
}
