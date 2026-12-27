import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../core/api';
import { useAuth } from '../../core/auth';
import { dateTime, money } from '../../core/format';
import type { ListingCard } from '../../core/types';
import DelayBadge from '../tracking/DelayBadge';
import Icon from '../../ui/Icon';
import { ErrorText, Loading, Route, toast } from '../../ui/feedback';

export default function TicketDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [listing, setListing] = useState<ListingCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [station, setStation] = useState(useSearchParams()[0].get('station') ?? '');

  useEffect(() => {
    api<{ listing: ListingCard }>(`/resale/${id}`).then((r) => setListing(r.listing)).catch((e: Error) => setError(e.message));
  }, [id]);

  const act = async (fn: () => Promise<unknown>, after: string, done: string) => {
    setBusy(true); setError(null);
    try { await fn(); toast(done); nav(after); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  if (error && !listing) return <ErrorText>{error}</ErrorText>;
  if (!listing) return <Loading />;
  const stations = listing.boardingStations;
  const boardAt = stations.includes(station) ? station : stations[0];
  const canBuy = user?.role === 'passenger' && !listing.isMine && listing.status === 'ACTIVE' && Boolean(boardAt);

  return (
    <div className="stack medium">
      <div className="card stack ticket wide">
        <div className="row between"><Route from={listing.ticket.from} to={listing.ticket.to} /><span className="price">{money(listing.askingPrice)}</span></div>
        <div>{listing.ticket.train.name} ({listing.ticket.train.number}) · {listing.ticket.seatClass} · Seat {listing.ticket.seat}</div>
        <div className="muted">Departs {dateTime(listing.ticket.departureTime)} · original price {money(listing.ticket.originalPrice)}</div>
        {listing.boarding && <DelayBadge minutes={listing.delayMinutes} />}
        <Link className="link" to={`/?train=${listing.ticket.train.id}`}><Icon name="pin" />See where the train is</Link>
      </div>
      <div className="card stack">
        {listing.status === 'ACTIVE' && !stations.length && <p className="error">The train has passed every station where this ticket could be used.</p>}
        {listing.status !== 'ACTIVE' && <p className="error">This listing is {listing.status.toLowerCase()}.</p>}
        {canBuy && (
          <>
            <label>Where will you board?
              <select value={boardAt} onChange={(e) => setStation(e.target.value)}>
                {stations.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <p className="muted small">Payment is <b>simulated</b>. No real money moves.</p>
            <button className="btn" disabled={busy} onClick={() => act(() => api(`/resale/${listing.id}/purchase`, { method: 'POST', body: { station: boardAt } }), '/tickets', 'Ticket bought')}>
              <Icon name="check" />{busy ? 'Processing…' : `Buy for ${money(listing.askingPrice)}`}
            </button>
          </>
        )}
        {listing.isMine && listing.status === 'ACTIVE' && (
          <button className="btn danger" disabled={busy} onClick={() => act(() => api(`/resale/${listing.id}`, { method: 'DELETE' }), '/tickets', 'Listing withdrawn')}>Withdraw listing</button>
        )}
        {error && <ErrorText>{error}</ErrorText>}
      </div>
    </div>
  );
}
