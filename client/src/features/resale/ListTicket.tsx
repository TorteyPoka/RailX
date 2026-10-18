import { FormEvent, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../core/api';
import { money } from '../../core/format';
import type { MyTicket } from '../../core/types';

export default function ListTicket() {
  const { id } = useParams();
  const nav = useNavigate();
  const [ticket, setTicket] = useState<MyTicket | null>(null);
  const [price, setPrice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ tickets: MyTicket[] }>('/tickets/mine').then((r) => {
      const t = r.tickets.find((x) => x.id === id) ?? null;
      setTicket(t); if (t) setPrice(String(t.originalPrice));
      if (!t) setError('Ticket not found');
    }).catch((e: Error) => setError(e.message));
  }, [id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try { await api('/resale', { method: 'POST', body: { ticketId: id, askingPrice: Number(price) } }); nav('/tickets'); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  if (!ticket) return error ? <p className="error">{error}</p> : <p>Loading…</p>;
  return (
    <form className="card stack narrow" onSubmit={submit}>
      <h2>List for resale</h2>
      <div>{ticket.from} → {ticket.to} · {ticket.train.name} · Seat {ticket.seat}</div>
      <label>Asking price (৳)
        <input type="number" min={1} step="1" value={price} onChange={(e) => setPrice(e.target.value)} required />
      </label>
      <p className="muted small">Original price {money(ticket.originalPrice)}. The server enforces the resale price cap and eligibility rules.</p>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Listing…' : 'List ticket'}</button>
    </form>
  );
}
