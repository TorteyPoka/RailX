import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../core/api';
import { dateTime, money } from '../../core/format';
import type { MyTicket } from '../../core/types';
import DelayBadge from '../tracking/DelayBadge';
import AddTicket from './AddTicket';
import Icon from '../../ui/Icon';
import { Empty, ErrorText, Loading, Route, toast } from '../../ui/feedback';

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

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!tickets) return <Loading label="Loading tickets…" />;
  return (
    <div className="stack">
      <div className="row between wrap">
        <h1 className="title"><Icon name="ticket" />My tickets</h1>
        <button className={`btn ${adding ? 'secondary' : ''}`} onClick={() => setAdding(!adding)}><Icon name={adding ? 'close' : 'plus'} />{adding ? 'Cancel' : 'Add a ticket'}</button>
      </div>
      {adding && <AddTicket onAdded={() => { setAdding(false); toast('Ticket saved'); load(); }} />}
      {!tickets.length && !adding && <Empty>No tickets yet. Add the one you hold to follow its train.</Empty>}
      <div className="grid">
      {tickets.map((t) => {
        const held = t.status === 'ACTIVE' || t.status === 'LISTED';
        return (
          <div className={`card stack ticket ${held ? '' : 'dim'} ${trackingId === t.id ? 'wide' : ''}`} key={t.id}>
            <div className="row between"><Route from={t.from} to={t.to} /><span className={`badge ${t.status === 'ACTIVE' ? 'green' : t.status === 'LISTED' ? 'amber' : 'grey'}`}>{STATUS_LABEL[t.status] ?? t.status}</span></div>
            <div className="tear" />
            <div>{t.train.name} ({t.train.number}) · {t.seatClass} · Seat {t.seat} · <code>{t.ticketCode}</code></div>
            <div className="muted">Departs {dateTime(t.departureTime)} · {money(t.originalPrice)}</div>
            {held && t.boarding && t.arrival && (
              <div>
                <DelayBadge minutes={t.delayMinutes} />
                <div className="small">{t.boarding.passed ? 'Left' : 'Expected to leave'} {t.from}: {dateTime(t.boarding.expectedDeparture)}</div>
                <div className="small">Expected at {t.to}: {dateTime(t.arrival.expectedArrival)}</div>
              </div>
            )}
            {held && (
              <button className="btn secondary" aria-expanded={trackingId === t.id} onClick={() => setTrackingId(trackingId === t.id ? null : t.id)}>
                <Icon name="pin" />{trackingId === t.id ? 'Hide map' : 'Track train'}
              </button>
            )}
            {held && trackingId === t.id && <Suspense fallback={<Loading label="Loading map…" cards={1} />}><LiveTrain trainId={t.train.id} /></Suspense>}
            {held && t.listingId && <Link className="btn secondary" to={`/resale/${t.listingId}`}>View my listing</Link>}
            {t.canResell && <Link className="btn" to={`/tickets/${t.id}/list`}><Icon name="swap" />Resell this ticket</Link>}
          </div>
        );
      })}
      </div>
    </div>
  );
}
