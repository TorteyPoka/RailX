import { FormEvent, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../core/api';
import { money } from '../../core/format';
import type { MyTicket } from '../../core/types';
import Icon from '../../ui/Icon';
import { ErrorText, Loading, Route, toast } from '../../ui/feedback';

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
    try { await api('/resale', { method: 'POST', body: { ticketId: id, askingPrice: Number(price) } }); toast('Ticket listed for resale'); nav('/tickets'); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  if (!ticket) return error ? <ErrorText>{error}</ErrorText> : <Loading cards={1} />;
  return (
    <form className="card stack narrow" onSubmit={submit}>
      <h1 className="title"><Icon name="swap" />List for resale</h1>
      <Route from={ticket.from} to={ticket.to} />
      <div>{ticket.train.name} · Seat {ticket.seat}</div>
      <label>Asking price (৳)
        <input type="number" min={1} max={ticket.originalPrice} step="1" value={price} onChange={(e) => setPrice(e.target.value)} required />
      </label>
      <p className="muted small">Original price {money(ticket.originalPrice)}. You cannot ask more than that.</p>
      {error && <ErrorText>{error}</ErrorText>}
      <button className="btn" disabled={busy}>{busy ? 'Listing…' : 'List ticket'}</button>
    </form>
  );
}
