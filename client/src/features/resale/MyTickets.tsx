import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../core/api';
import { dateTime, money } from '../../core/format';
import type { MyTicket } from '../../core/types';

const LiveTrain = lazy(() => import('../tracking/LiveTrain'));

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Active', LISTED: 'Listed for resale', TRANSFERRED: 'Transferred — no longer valid',
  USED: 'Used', CANCELLED: 'Cancelled', EXPIRED: 'Expired',
};

export default function MyTickets() {
  const [tickets, setTickets] = useState<MyTicket[] | null>(null);
  const [trackingId, setTrackingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ tickets: MyTicket[] }>('/tickets/mine').then((r) => setTickets(r.tickets)).catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!tickets) return <p>Loading tickets…</p>;
  return (
    <div className="stack">
      <h2>My tickets</h2>
      {!tickets.length && <p className="card">You don't own any tickets yet. <Link className="link" to="/book">Book one</Link></p>}
      {tickets.map((t) => (
        <div className={`card stack ${t.status === 'ACTIVE' || t.status === 'LISTED' ? '' : 'dim'}`} key={t.id}>
          <div className="row between"><strong>{t.from} → {t.to}</strong><span className={`badge ${t.status === 'ACTIVE' ? 'green' : t.status === 'LISTED' ? 'amber' : 'grey'}`}>{STATUS_LABEL[t.status] ?? t.status}</span></div>
          <div>{t.train.name ?? 'Train'} · {t.seatClass} · Seat {t.seat} · <code>{t.ticketCode}</code></div>
          <div className="muted">Departs {dateTime(t.departureTime)} · {money(t.originalPrice)}</div>
          {t.canTrack && (
            <button className="btn secondary" aria-expanded={trackingId === t.id} onClick={() => setTrackingId(trackingId === t.id ? null : t.id)}>
              {trackingId === t.id ? 'Hide map' : 'Track train'}
            </button>
          )}
          {t.canTrack && trackingId === t.id && <Suspense fallback={<p className="muted">Loading map…</p>}><LiveTrain trainId={t.train.id} /></Suspense>}
          {t.listingId && <Link className="btn secondary" to={`/resale/${t.listingId}`}>View my listing</Link>}
          {t.status === 'ACTIVE' && (t.eligibility.ok
            ? <Link className="btn" to={`/tickets/${t.id}/list`} state={{ ticket: t }}>Resell this ticket</Link>
            : <p className="muted small">Not resellable: {t.eligibility.reason}</p>)}
        </div>
      ))}
    </div>
  );
}
