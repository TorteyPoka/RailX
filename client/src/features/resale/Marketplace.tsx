import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../core/api';
import { dateTime, delayText, money } from '../../core/format';
import type { ListingCard } from '../../core/types';

export default function Marketplace() {
  const [items, setItems] = useState<ListingCard[] | null>(null);
  const [stations, setStations] = useState<string[]>([]);
  const [station, setStation] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const limit = 10;

  useEffect(() => {
    api<{ trains: { stations: { name: string }[] }[] }>('/trains')
      .then((r) => setStations([...new Set(r.trains.flatMap((t) => t.stations.map((s) => s.name)))].sort((a, b) => a.localeCompare(b))))
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setItems(null); setError(null);
    const params = new URLSearchParams({ page: String(page), limit: String(limit), ...(station ? { station } : {}) });
    api<{ listings: ListingCard[]; total: number }>(`/resale?${params}`)
      .then((r) => { if (!cancelled) { setItems(r.listings); setTotal(r.total); } })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => { cancelled = true; };
  }, [page, station]);

  return (
    <div className="stack">
      <h2>Resale tickets</h2>
      <label>Where will you board?
        <select value={station} onChange={(e) => { setPage(1); setStation(e.target.value); }}>
          <option value="">Any station</option>
          {stations.map((s) => <option key={s}>{s}</option>)}
        </select>
      </label>
      {error && <p className="error">{error}</p>}
      {!items && !error && <p>Loading listings…</p>}
      {items && !items.length && <p className="card">No tickets are available{station && ` for boarding at ${station}`} right now.</p>}
      {items?.map((l) => (
        <div className="card stack" key={l.id}>
          <div className="row between">
            <strong>{l.ticket.from} → {l.ticket.to}</strong>
            <span className="price">{money(l.askingPrice)}</span>
          </div>
          <div>{l.ticket.train.name} ({l.ticket.train.number}) · {l.ticket.seatClass} · Seat {l.ticket.seat}</div>
          <div className="muted">Original {money(l.ticket.originalPrice)} · seller {l.sellerName}</div>
          {l.boarding && <div>
            Train expected to leave {l.boarding.station} {dateTime(l.boarding.expectedDeparture)} · <strong>{delayText(l.delayMinutes)}</strong>
          </div>}
          <Link className="btn" to={`/resale/${l.id}${station ? `?station=${encodeURIComponent(station)}` : ''}`}>{l.isMine ? 'View my listing' : 'View & buy'}</Link>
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
