import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../core/api';
import type { TrainSummary } from '../../core/types';
import { dateTime } from '../../core/format';

const SEND_EVERY_MS = 5000;
type Fix = { lat: number; lng: number; speed: number | null; ts: number };

export default function DriverTracker() {
  const [trains, setTrains] = useState<TrainSummary[] | null>(null);
  const [trainId, setTrainId] = useState('');
  const [tracking, setTracking] = useState(false);
  const [status, setStatus] = useState('Idle');
  const [error, setError] = useState<string | null>(null);
  const [lastSent, setLastSent] = useState<number | null>(null);
  const [sendFailing, setSendFailing] = useState(false);

  const fix = useRef<Fix | null>(null);
  const lastSentTs = useRef(0);
  const watchId = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const wake = useRef<{ release(): Promise<void> } | null>(null);

  useEffect(() => {
    api<{ trains: TrainSummary[] }>('/trains').then((r) => { setTrains(r.trains); if (r.trains[0]) setTrainId(r.trains[0].id); }).catch((e: Error) => setError(e.message));
  }, []);

  const stop = useCallback(() => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    if (timer.current) clearInterval(timer.current);
    wake.current?.release().catch(() => undefined);
    watchId.current = null; timer.current = null; wake.current = null; fix.current = null;
    setTracking(false); setStatus('Tracking stopped');
  }, []);
  useEffect(() => stop, [stop]);

  const start = async () => {
    setError(null);
    if (!('geolocation' in navigator)) return setError('This browser does not support geolocation.');
    if (!window.isSecureContext) return setError('Geolocation needs HTTPS (or localhost). See README.');
    setStatus('Waiting for GPS permission…');
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        fix.current = { lat: p.coords.latitude, lng: p.coords.longitude, speed: p.coords.speed, ts: p.timestamp };
        setStatus('GPS fix acquired');
      },
      (e) => {
        setError(e.code === e.PERMISSION_DENIED ? 'Location permission denied. Allow location for this site and try again.' : `GPS error: ${e.message}`);
        if (e.code === e.PERMISSION_DENIED) stop();
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
    try { wake.current = await (navigator as any).wakeLock?.request('screen'); } catch { }
    timer.current = setInterval(async () => {
      const f = fix.current;
      if (!f || f.ts === lastSentTs.current) return;
      try {
        await api(`/trains/${trainId}/location`, {
          method: 'POST',
          body: { lat: f.lat, lng: f.lng, ...(f.speed != null && f.speed >= 0 ? { speed: f.speed } : {}), timestamp: new Date(f.ts).toISOString() },
        });
        lastSentTs.current = f.ts; setLastSent(Date.now()); setSendFailing(false); setError(null);
      } catch (e) {
        setSendFailing(true); setError((e as Error).message);
      }
    }, SEND_EVERY_MS);
    setTracking(true);
  };

  if (error && !trains) return <p className="error">{error}</p>;
  if (!trains) return <p>Loading…</p>;
  if (!trains.length) return <p className="card">No train is assigned to your account. Ask an admin to assign one.</p>;

  return (
    <div className="card stack">
      <h2>Driver tracking</h2>
      <label>Assigned train
        <select value={trainId} onChange={(e) => setTrainId(e.target.value)} disabled={tracking}>
          {trains.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.number})</option>)}
        </select>
      </label>
      <p className="muted">Only start tracking when this phone is physically on board the selected train. Keep this tab open and the screen on — the browser pauses GPS in the background.</p>
      {tracking ? <button className="btn danger" onClick={stop}>Stop tracking</button> : <button className="btn" onClick={start} disabled={!trainId}>Start tracking</button>}
      <dl className="kv">
        <dt>Status</dt><dd>{status}</dd>
        <dt>Last sent</dt><dd>{lastSent ? dateTime(new Date(lastSent).toISOString()) : '—'}</dd>
        <dt>Connection</dt><dd>{sendFailing ? '⚠ failing — retrying' : tracking ? 'OK' : '—'}</dd>
      </dl>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
