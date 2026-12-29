import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../core/api';
import { clock, money } from '../../core/format';
import type { ListingCard } from '../../core/types';
import DelayBadge from '../tracking/DelayBadge';
import TicketFace from './TicketFace';
import { Empty, ErrorText, Loading, PageHead } from '../../ui/feedback';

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
      <PageHead title="Resale tickets">Tickets from other passengers, never above the price they paid.</PageHead>
      <label className="filter">Where will you board?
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
          <TicketFace ticket={l.ticket} aside={<span className="price">{money(l.askingPrice)}</span>} extra={[['Seller', l.sellerName]]} />
          {l.boarding && (
            <div className="row wrap small"><DelayBadge minutes={l.delayMinutes} /><span className="muted">Leaves {l.boarding.station} at {clock(l.boarding.expectedDeparture)}</span></div>
          )}
          <Link className="btn" to={`/resale/${l.id}${station ? `?station=${encodeURIComponent(station)}` : ''}`}>{l.isMine ? 'View my listing' : 'View and buy'}</Link>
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
