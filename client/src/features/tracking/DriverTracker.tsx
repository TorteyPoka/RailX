import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../core/api';
import type { TrainSummary } from '../../core/types';
import { dateTime } from '../../core/format';
import Icon from '../../ui/Icon';
import { Empty, ErrorText, Loading } from '../../ui/feedback';

const LiveTrain = lazy(() => import('./LiveTrain'));

const SEND_EVERY_MS = 5000;
type Fix = { lat: number; lng: number; speed: number | null; ts: number };

export default function DriverTracker() {
  const [trains, setTrains] = useState<TrainSummary[] | null>(null);
  const [trainId, setTrainId] = useState('');
  const [tracking, setTracking] = useState(false);
  const [status, setStatus] = useState('Press start when you are on board');
  const [error, setError] = useState<string | null>(null);
  const [lastSent, setLastSent] = useState<number | null>(null);
  const [sendFailing, setSendFailing] = useState(false);

  const mapOpen = useSearchParams()[0].has('map');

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

  if (error && !trains) return <ErrorText>{error}</ErrorText>;
  if (!trains) return <Loading cards={1} />;
  if (!trains.length) return <Empty>No train is assigned to you yet. Ask the admin to assign one.</Empty>;

  return (
    <div className="stack">
      {mapOpen && <div className="card page"><Suspense fallback={<Loading label="Loading map…" cards={1} />}><LiveTrain trainId={trainId} /></Suspense></div>}
      <div className="card stack narrow">
        <div><h1>Share train location</h1><p className="muted lead">Passengers see this phone's position as the train's position.</p></div>
        <div className={`signal ${sendFailing ? 'bad' : tracking ? 'on' : ''}`} role="status">
          <Icon name={sendFailing ? 'alert' : 'train'} size={28} />
          <div><strong>{sendFailing ? 'Location not sent' : tracking ? 'Tracking is on' : 'Tracking is off'}</strong><div className="small">{status}</div></div>
        </div>
        <label>Assigned train
          <select value={trainId} onChange={(e) => setTrainId(e.target.value)} disabled={tracking}>
            {trains.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.number})</option>)}
          </select>
        </label>
        <p className="muted small">Start only when this phone is on board the selected train. Keep this page open and the screen on, because the browser pauses GPS in the background.</p>
        {tracking ? <button className="btn danger" onClick={stop}><Icon name="stop" />Stop tracking</button> : <button className="btn" onClick={start} disabled={!trainId}><Icon name="play" />Start tracking</button>}
        <dl className="kv">
          <dt>Last sent</dt><dd>{lastSent ? dateTime(new Date(lastSent).toISOString()) : 'Nothing sent yet'}</dd>
          <dt>Connection</dt><dd>{sendFailing ? 'Failing, retrying' : tracking ? 'OK' : 'Not started'}</dd>
        </dl>
        {error && <ErrorText>{error}</ErrorText>}
      </div>
    </div>
  );
}
