import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../core/api';
import { dateTime, delayText, money } from '../../core/format';
import type { MyTicket } from '../../core/types';
import AddTicket from './AddTicket';

const LiveTrain = lazy(() => import('../tracking/LiveTrain'));

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Active', LISTED: 'Listed for resale', TRANSFERRED: 'Sold — no longer yours',
  USED: 'Used', CANCELLED: 'Cancelled', EXPIRED: 'Expired',
};

export default function MyTickets() {
  const [tickets, setTickets] = useState<MyTicket[] | null>(null);
  const [trackingId, setTrackingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ tickets: MyTicket[] }>('/tickets/mine').then((r) => setTickets(r.tickets)).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  if (error) return <p className="error">{error}</p>;
  if (!tickets) return <p>Loading tickets…</p>;
  return (
    <div className="stack">
      <h2>My tickets</h2>
      <button className="btn" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : 'Add a ticket'}</button>
      {adding && <AddTicket onAdded={() => { setAdding(false); load(); }} />}
      {!tickets.length && !adding && <p className="card">No tickets yet. Add the one you hold to follow its train.</p>}
      {tickets.map((t) => {
        const held = t.status === 'ACTIVE' || t.status === 'LISTED';
        return (
          <div className={`card stack ${held ? '' : 'dim'}`} key={t.id}>
            <div className="row between"><strong>{t.from} → {t.to}</strong><span className={`badge ${t.status === 'ACTIVE' ? 'green' : t.status === 'LISTED' ? 'amber' : 'grey'}`}>{STATUS_LABEL[t.status] ?? t.status}</span></div>
            <div>{t.train.name} ({t.train.number}) · {t.seatClass} · Seat {t.seat} · <code>{t.ticketCode}</code></div>
            <div className="muted">Departs {dateTime(t.departureTime)} · {money(t.originalPrice)}</div>
            {held && t.boarding && t.arrival && (
              <div>
                <strong>{delayText(t.delayMinutes)}</strong>
                <div className="small">{t.boarding.passed ? 'Left' : 'Expected to leave'} {t.from}: {dateTime(t.boarding.expectedDeparture)}</div>
                <div className="small">Expected at {t.to}: {dateTime(t.arrival.expectedArrival)}</div>
              </div>
            )}
            {held && (
              <button className="btn secondary" aria-expanded={trackingId === t.id} onClick={() => setTrackingId(trackingId === t.id ? null : t.id)}>
                {trackingId === t.id ? 'Hide map' : 'Track train'}
              </button>
            )}
            {held && trackingId === t.id && <Suspense fallback={<p className="muted">Loading map…</p>}><LiveTrain trainId={t.train.id} /></Suspense>}
            {held && t.listingId && <Link className="btn secondary" to={`/resale/${t.listingId}`}>View my listing</Link>}
            {t.canResell && <Link className="btn" to={`/tickets/${t.id}/list`}>Resell this ticket</Link>}
          </div>
        );
      })}
    </div>
  );
}
