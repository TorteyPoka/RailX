import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../core/api';
import { useAuth } from '../../core/auth';
import { dateTime, money } from '../../core/format';
import type { ListingCard } from '../../core/types';

export default function TicketDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [listing, setListing] = useState<ListingCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ listing: ListingCard }>(`/resale/${id}`).then((r) => setListing(r.listing)).catch((e: Error) => setError(e.message));
  }, [id]);

  const act = async (fn: () => Promise<unknown>, after: string) => {
    setBusy(true); setError(null);
    try { await fn(); nav(after); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  if (error && !listing) return <p className="error">{error}</p>;
  if (!listing) return <p>Loading…</p>;
  const canBuy = user?.role === 'passenger' && !listing.isMine && listing.status === 'ACTIVE';

  return (
    <div className="stack">
      <div className="card stack">
        <div className="row between"><h2>{listing.ticket.from} → {listing.ticket.to}</h2><span className="price">{money(listing.askingPrice)}</span></div>
        <div>{listing.train.name} ({listing.train.number}) · {listing.ticket.seatClass} · Seat {listing.ticket.seat}</div>
        <div className="muted">Departs {dateTime(listing.ticket.departureTime)} · original price {money(listing.ticket.originalPrice)}</div>
        <p className="muted small">Live location is available to the ticket holder.</p>
      </div>
      <div className="card stack">
        {listing.status !== 'ACTIVE' && <p className="error">This listing is {listing.status.toLowerCase()}.</p>}
        {canBuy && (
          <>
            <p className="muted small">Payment is <b>simulated</b> (development only) and identity checks use a <b>mock</b> adapter. No real money moves.</p>
            <button className="btn" disabled={busy} onClick={() => act(() => api(`/resale/${listing.id}/purchase`, { method: 'POST' }), '/tickets')}>
              {busy ? 'Processing…' : `Buy for ${money(listing.askingPrice)}`}
            </button>
          </>
        )}
        {listing.isMine && listing.status === 'ACTIVE' && (
          <button className="btn danger" disabled={busy} onClick={() => act(() => api(`/resale/${listing.id}`, { method: 'DELETE' }), '/tickets')}>Withdraw listing</button>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}
