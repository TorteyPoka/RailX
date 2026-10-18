import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../core/api';
import { dateTime, money } from '../../core/format';
import type { ListingCard, StampedLocation } from '../../core/types';
import { LocationBadge } from '../tracking/LocationBadge';
import { stamp } from '../tracking/location';

type Card = ListingCard & { loc: StampedLocation | null };

export default function Marketplace() {
  const [items, setItems] = useState<Card[] | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [arrivalStation, setArrivalStation] = useState('');
  const [arriveBy, setArriveBy] = useState('');
  const limit = 10;

  useEffect(() => {
    setItems(null); setError(null);
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (arrivalStation && arriveBy) { params.set('arrivalStation', arrivalStation); params.set('arriveBy', new Date(arriveBy).toISOString()); }
    api<{ listings: ListingCard[]; total: number }>(`/resale?${params}`)
      .then((r) => { setItems(r.listings.map((l) => ({ ...l, loc: l.location ? stamp(l.location) : null }))); setTotal(r.total); })
      .catch((e: Error) => setError(e.message));
  }, [page, arrivalStation, arriveBy]);

  if (error) return <p className="error">{error}</p>;
  if (!items) return <p>Loading listings…</p>;
  return (
    <div className="stack">
      <h2>Resale tickets</h2>
      <div className="card stack">
        <strong>Find a ticket that reaches your station in time</strong>
        <label>Station
          <input list="marketplace-stations" value={arrivalStation} onChange={(e) => { setPage(1); setArrivalStation(e.target.value); }} placeholder="e.g. Feni" />
          <datalist id="marketplace-stations">{items.flatMap((item) => item.train.stations).filter((station, index, all) => all.findIndex((candidate) => candidate.name === station.name) === index).map((station) => <option key={station.name} value={station.name} />)}</datalist>
        </label>
        <label>Arrive by
          <input type="datetime-local" value={arriveBy} onChange={(e) => { setPage(1); setArriveBy(e.target.value); }} />
        </label>
        {arrivalStation && arriveBy && <button className="btn secondary" onClick={() => { setPage(1); setArrivalStation(''); setArriveBy(''); }}>Clear filter</button>}
      </div>
      {!items.length && <p className="card">No tickets are listed for resale right now.</p>}
      {items.map((l) => (
        <div className="card stack" key={l.id}>
          <div className="row between">
            <strong>{l.ticket.from} → {l.ticket.to}</strong>
            <span className="price">{money(l.askingPrice)}</span>
          </div>
          <div>{l.train.name} ({l.train.number}) · {l.ticket.seatClass} · Seat {l.ticket.seat}</div>
          <div className="muted">Departs {dateTime(l.ticket.departureTime)} · original {money(l.ticket.originalPrice)} · seller {l.sellerName}</div>
          {l.loc && <LocationBadge info={l.loc} />}
          {l.arrivalEstimate && <div className="muted">
            Expected at {l.arrivalEstimate.station}: {dateTime(l.arrivalEstimate.etaAt)}
            {l.arrivalEstimate.delayMinutes !== null && ` · ${l.arrivalEstimate.delayMinutes > 0 ? `${l.arrivalEstimate.delayMinutes} min late` : 'on schedule'}`}
          </div>}
          <Link className="btn" to={`/resale/${l.id}`}>{l.isMine ? 'View my listing' : 'View train & buy'}</Link>
        </div>
      ))}
      {total > limit && (
        <div className="row between">
          <button className="btn secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {Math.ceil(total / limit)}</span>
          <button className="btn secondary" disabled={page * limit >= total} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
