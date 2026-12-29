import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../core/api';
import type { MyTicket } from '../../core/types';
import DelayBadge from '../tracking/DelayBadge';
import NidGate from '../auth/NidGate';
import AddTicket from './AddTicket';
import TicketFace from './TicketFace';
import Icon from '../../ui/Icon';
import { Empty, ErrorText, Loading, PageHead, toast } from '../../ui/feedback';

const LiveTrain = lazy(() => import('../tracking/LiveTrain'));

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Active', LISTED: 'Listed', TRANSFERRED: 'Sold',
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
      <PageHead title="My tickets" action={
        <button className={`btn ${adding ? 'secondary' : ''}`} onClick={() => setAdding(!adding)}><Icon name={adding ? 'close' : 'plus'} />{adding ? 'Cancel' : 'Add a ticket'}</button>
      }>Follow your train, or resell a ticket you cannot use.</PageHead>
      {adding && <NidGate><AddTicket onAdded={() => { setAdding(false); toast('Ticket saved'); load(); }} /></NidGate>}
      {!tickets.length && !adding && <Empty>No tickets yet. Add the one you hold to follow its train.</Empty>}
      <div className="grid">
      {tickets.map((t) => {
        const held = t.status === 'ACTIVE' || t.status === 'LISTED';
        return (
          <div className={`card stack ticket ${held ? '' : 'dim'} ${trackingId === t.id ? 'wide' : ''}`} key={t.id}>
            <TicketFace ticket={t} boarding={held ? t.boarding : null} arrival={held ? t.arrival : null} extra={[['Ticket code', t.ticketCode]]}
              aside={<span className={`badge ${t.status === 'ACTIVE' ? 'green' : t.status === 'LISTED' ? 'amber' : 'grey'}`}>{STATUS_LABEL[t.status] ?? t.status}</span>} />
            {held && t.boarding && (
              <div className="row wrap small"><DelayBadge minutes={t.delayMinutes} />{t.boarding.passed && <span className="muted">The train has left {t.from}</span>}</div>
            )}
            {held && (
              <div className="actions">
                <button className="btn secondary" aria-expanded={trackingId === t.id} onClick={() => setTrackingId(trackingId === t.id ? null : t.id)}>
                  <Icon name="pin" />{trackingId === t.id ? 'Hide map' : 'Track train'}
                </button>
                {t.listingId && <Link className="btn secondary" to={`/resale/${t.listingId}`}>View listing</Link>}
                {t.canResell && <Link className="btn secondary" to={`/tickets/${t.id}/list`}><Icon name="swap" />Resell</Link>}
              </div>
            )}
            {held && trackingId === t.id && <Suspense fallback={<Loading label="Loading map…" cards={1} />}><LiveTrain trainId={t.train.id} /></Suspense>}
          </div>
        );
      })}
      </div>
    </div>
  );
}
