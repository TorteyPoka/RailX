import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../core/api';
import { dateTime, money } from '../../core/format';
import type { ListingCard } from '../../core/types';
import DelayBadge from '../tracking/DelayBadge';
import Icon from '../../ui/Icon';
import { Empty, ErrorText, Loading, Route } from '../../ui/feedback';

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
      <h1 className="title"><Icon name="swap" />Resale tickets</h1>
      <label className="narrow" style={{ margin: 0 }}>Where will you board?
        <select value={station} onChange={(e) => { setPage(1); setStation(e.target.value); }}>
          <option value="">Any station</option>
          {stations.map((s) => <option key={s}>{s}</option>)}
        </select>
      </label>
      {error && <ErrorText>{error}</ErrorText>}
      {!items && !error && <Loading label="Loading listings…" />}
      {items && !items.length && <Empty>No tickets are available{station && ` for boarding at ${station}`} right now.</Empty>}
      <div className="grid">
      {items?.map((l) => (
        <div className="card stack ticket" key={l.id}>
          <div className="row between">
            <Route from={l.ticket.from} to={l.ticket.to} />
            <span className="price">{money(l.askingPrice)}</span>
          </div>
          <div className="tear" />
          <div>{l.ticket.train.name} ({l.ticket.train.number}) · {l.ticket.seatClass} · Seat {l.ticket.seat}</div>
          <div className="muted">Original {money(l.ticket.originalPrice)} · seller {l.sellerName}</div>
          {l.boarding && <div>
            <DelayBadge minutes={l.delayMinutes} />
            <div className="small">Expected to leave {l.boarding.station}: {dateTime(l.boarding.expectedDeparture)}</div>
          </div>}
          <Link className="btn" to={`/resale/${l.id}${station ? `?station=${encodeURIComponent(station)}` : ''}`}>{l.isMine ? 'View my listing' : 'View & buy'}<Icon name="arrow" /></Link>
        </div>
      ))}
      </div>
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
