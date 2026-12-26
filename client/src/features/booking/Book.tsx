import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../core/api';
import { dateTime, money } from '../../core/format';

interface TrainOption {
  trainId: string; name: string; number: string; departureTime: string; arrivalTime: string;
  classes: { seatClass: string; fare: number; seatsLeft: number }[];
}
interface Choice { train: TrainOption; seatClass: string; fare: number }
interface Seat { seat: string; taken: boolean }

const bangladeshToday = () => new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10);

export default function Book() {
  const nav = useNavigate();
  const [stations, setStations] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState(bangladeshToday());
  const [search, setSearch] = useState<{ from: string; to: string; date: string } | null>(null);
  const [trains, setTrains] = useState<TrainOption[] | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [seats, setSeats] = useState<Seat[] | null>(null);
  const [seat, setSeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ stations: string[] }>('/booking/stations').then((r) => setStations(r.stations)).catch((e: Error) => setError(e.message));
  }, []);

  const attempt = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const find = (e: FormEvent) => {
    e.preventDefault();
    const next = { from, to, date };
    setTrains(null); setChoice(null); setSearch(next);
    void attempt(async () => setTrains((await api<{ trains: TrainOption[] }>(`/booking/search?${new URLSearchParams(next)}`)).trains));
  };

  const loadSeats = async (c: Choice) => {
    const query = new URLSearchParams({ ...search!, trainId: c.train.trainId, seatClass: c.seatClass });
    setSeats((await api<{ seats: Seat[] }>(`/booking/seats?${query}`)).seats);
  };
  const choose = (c: Choice) => { setChoice(c); setSeats(null); setSeat(''); void attempt(() => loadSeats(c)); };

  const pay = () => attempt(async () => {
    try {
      await api('/booking', { method: 'POST', body: { ...search, trainId: choice!.train.trainId, seatClass: choice!.seatClass, seat } });
    } catch (e) {
      setSeat('');
      await loadSeats(choice!).catch(() => undefined);
      throw e;
    }
    nav('/tickets');
  });

  return (
    <div className="stack">
      <h2>Book a ticket</h2>
      <form className="card stack" onSubmit={find}>
        <label>From
          <select value={from} onChange={(e) => setFrom(e.target.value)} required>
            <option value="">Choose a station…</option>
            {stations.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>To
          <select value={to} onChange={(e) => setTo(e.target.value)} required>
            <option value="">Choose a station…</option>
            {stations.filter((s) => s !== from).map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>Date<input type="date" min={bangladeshToday()} value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <button className="btn" disabled={busy}>Find trains</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}

      {!choice && trains?.length === 0 && <p className="card">No trains run between these stations on that date. Try another date.</p>}
      {!choice && trains?.map((t) => (
        <div className="card stack" key={t.trainId}>
          <strong>{t.name} ({t.number})</strong>
          <div className="muted">Departs {dateTime(t.departureTime)} · arrives {dateTime(t.arrivalTime)}</div>
          {t.classes.map((c) => (
            <button key={c.seatClass} className="btn secondary row between" disabled={!c.seatsLeft} onClick={() => choose({ train: t, seatClass: c.seatClass, fare: c.fare })}>
              <span>{c.seatClass} · {c.seatsLeft} seats left</span><span>{money(c.fare)}</span>
            </button>
          ))}
        </div>
      ))}

      {choice && (
        <div className="card stack">
          <strong>{choice.train.name} ({choice.train.number}) · {choice.seatClass}</strong>
          <div className="muted">{search!.from} → {search!.to} · departs {dateTime(choice.train.departureTime)}</div>
          {!seats && busy && <p>Loading seats…</p>}
          {seats && (
            <div className="seats">
              {seats.map((s) => (
                <button key={s.seat} className={`seat ${seat === s.seat ? 'on' : ''}`} aria-pressed={seat === s.seat} disabled={s.taken} onClick={() => setSeat(s.seat)}>{s.seat}</button>
              ))}
            </div>
          )}
          <p className="muted small">Demo fare and <b>simulated</b> payment. No real money moves, and this is not a Bangladesh Railway ticket.</p>
          <button className="btn" disabled={busy || !seat} onClick={() => void pay()}>{seat ? `Pay ${money(choice.fare)} for seat ${seat}` : 'Choose a seat'}</button>
          <button className="btn secondary" onClick={() => { setChoice(null); setError(null); }}>Back to trains</button>
        </div>
      )}
    </div>
  );
}
