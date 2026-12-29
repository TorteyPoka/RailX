import { FormEvent, useEffect, useState } from 'react';
import { api } from '../../core/api';
import { SEAT_CLASSES } from '../../core/format';
import type { TrainSummary } from '../../core/types';
import { trainLabel } from '../tracking/trainList';
import { ErrorText } from '../../ui/feedback';

const bangladeshToday = () => new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10);

export default function AddTicket({ onAdded }: { onAdded: () => void }) {
  const [trains, setTrains] = useState<TrainSummary[]>([]);
  const [trainId, setTrainId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState(bangladeshToday());
  const [seatClass, setSeatClass] = useState('S_CHAIR');
  const [seat, setSeat] = useState('');
  const [price, setPrice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ trains: TrainSummary[] }>('/trains').then((r) => setTrains(r.trains)).catch((e: Error) => setError(e.message));
  }, []);

  const stops = trains.find((t) => t.id === trainId)?.stations.map((s) => s.name) ?? [];
  const pickTrain = (id: string) => {
    const next = trains.find((t) => t.id === id)?.stations.map((s) => s.name) ?? [];
    setTrainId(id); setFrom(next[0] ?? ''); setTo(next[next.length - 1] ?? '');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      await api('/tickets', { method: 'POST', body: { trainId, from, to, date, seatClass, seat, price: Number(price) } });
      onAdded();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  return (
    <form className="card fields page" onSubmit={submit}>
      <h2 className="full">Add a ticket</h2>
      <label className="full">Train
        <select value={trainId} onChange={(e) => pickTrain(e.target.value)} required>
          <option value="">Choose a train…</option>
          {trains.map((t) => <option key={t.id} value={t.id}>{trainLabel(t)}</option>)}
        </select>
      </label>
      <label>From
        <select value={from} onChange={(e) => setFrom(e.target.value)} required>
          {stops.slice(0, -1).map((s) => <option key={s}>{s}</option>)}
        </select>
      </label>
      <label>To
        <select value={to} onChange={(e) => setTo(e.target.value)} required>
          {stops.slice(stops.indexOf(from) + 1).map((s) => <option key={s}>{s}</option>)}
        </select>
      </label>
      <label>Journey date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
      <label>Class
        <select value={seatClass} onChange={(e) => setSeatClass(e.target.value)}>
          {Object.entries(SEAT_CLASSES).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>
      <label>Seat<input value={seat} onChange={(e) => setSeat(e.target.value)} placeholder="e.g. KA-12" required /></label>
      <label>Price you paid (৳)<input type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} required /></label>
      {error && <div className="full"><ErrorText>{error}</ErrorText></div>}
      <button className="btn full" disabled={busy}>{busy ? 'Saving…' : 'Save ticket'}</button>
    </form>
  );
}
