import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api } from '../../core/api';
import type { User } from '../../core/types';

type Account = Omit<User, 'verificationProvider'>;
interface AdminTrain {
  id: string; name: string; number: string; driverId: string | null;
  offDays: string[]; stops: { name: string; departure: string | null }[];
}

export default function Admin() {
  const [users, setUsers] = useState<Account[] | null>(null);
  const [trains, setTrains] = useState<AdminTrain[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [u, t] = await Promise.all([api<{ users: Account[] }>('/admin/users'), api<{ trains: AdminTrain[] }>('/admin/trains')]);
    setUsers(u.users); setTrains(t.trains);
  }, []);
  useEffect(() => { load().catch((e: Error) => setError(e.message)); }, [load]);

  const run = async (path: string, method: string, body: unknown, done: string) => {
    setError(null); setNotice(null);
    try { await api(path, { method, body }); setNotice(done); await load(); }
    catch (e) { setError((e as Error).message); }
  };

  if (!users || !trains) return error ? <p className="error">{error}</p> : <p>Loading…</p>;
  return (
    <div className="stack">
      <h2>Admin</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}
      <Passengers users={users.filter((u) => u.role === 'passenger')} run={run} />
      <Drivers drivers={users.filter((u) => u.role === 'driver')} trains={trains} run={run} />
      <IssueTicket passengers={users.filter((u) => u.role === 'passenger')} trains={trains} run={run} />
    </div>
  );
}

type Run = (path: string, method: string, body: unknown, done: string) => Promise<void>;

function Passengers({ users, run }: { users: Account[]; run: Run }) {
  const set = (u: Account, status: Account['verificationStatus']) =>
    run(`/admin/users/${u.id}/verification`, 'PATCH', { status }, `${u.name} is now ${status.toLowerCase()}.`);
  return (
    <section className="card stack">
      <h2>Passengers</h2>
      {!users.length && <p className="muted">No passengers have registered yet.</p>}
      {users.map((u) => (
        <div className="row between wrap" key={u.id}>
          <div><strong>{u.name}</strong><div className="muted small">{u.email}</div></div>
          <div className="row">
            <span className={`badge ${u.verificationStatus === 'VERIFIED' ? 'green' : u.verificationStatus === 'PENDING' ? 'amber' : 'grey'}`}>{u.verificationStatus}</span>
            {u.verificationStatus !== 'VERIFIED' && <button className="btn" onClick={() => set(u, 'VERIFIED')}>Verify</button>}
            {u.verificationStatus !== 'REJECTED' && <button className="btn secondary" onClick={() => set(u, 'REJECTED')}>Reject</button>}
          </div>
        </div>
      ))}
    </section>
  );
}

const trainLabel = (t: AdminTrain) => `${t.number} ${t.name} (${t.stops[0]?.name} → ${t.stops[t.stops.length - 1]?.name})`;

function Drivers({ drivers, trains, run }: { drivers: Account[]; trains: AdminTrain[]; run: Run }) {
  const [trainId, setTrainId] = useState(trains[0]?.id ?? '');
  const [driverId, setDriverId] = useState(drivers[0]?.id ?? '');
  const current = drivers.find((d) => d.id === trains.find((t) => t.id === trainId)?.driverId);
  const submit = (e: FormEvent) => { e.preventDefault(); void run(`/admin/trains/${trainId}/driver`, 'PATCH', { driverId }, 'Driver assigned.'); };
  return (
    <form className="card stack" onSubmit={submit}>
      <h2>Assign a driver</h2>
      <label>Train
        <select value={trainId} onChange={(e) => setTrainId(e.target.value)} required>
          {trains.map((t) => <option key={t.id} value={t.id}>{trainLabel(t)}</option>)}
        </select>
      </label>
      <p className="muted small">Current driver: {current?.name ?? 'none'}</p>
      <label>Driver
        <select value={driverId} onChange={(e) => setDriverId(e.target.value)} required>
          {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <button className="btn">Assign</button>
    </form>
  );
}

function IssueTicket({ passengers, trains, run }: { passengers: Account[]; trains: AdminTrain[]; run: Run }) {
  const [ownerId, setOwnerId] = useState('');
  const [trainId, setTrainId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [seat, setSeat] = useState('');
  const [seatClass, setSeatClass] = useState('S_CHAIR');
  const [price, setPrice] = useState('');

  const train = trains.find((t) => t.id === trainId);
  const stops = train?.stops ?? [];
  const pickFrom = (list: AdminTrain['stops'], name: string) => { setFrom(name); setTime(list.find((s) => s.name === name)?.departure ?? ''); };
  const pickTrain = (id: string) => {
    const next = trains.find((t) => t.id === id)?.stops ?? [];
    setTrainId(id); pickFrom(next, next[0]?.name ?? ''); setTo(next[next.length - 1]?.name ?? '');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    // Timetable times are Bangladesh time, wherever the admin's device is.
    const departureTime = new Date(`${date}T${time}:00+06:00`).toISOString();
    void run('/admin/tickets', 'POST', { ownerId, trainId, from, to, departureTime, seat, seatClass, originalPrice: Number(price) }, `Ticket issued for seat ${seat}.`);
  };

  return (
    <form className="card stack" onSubmit={submit}>
      <h2>Issue a ticket</h2>
      <label>Passenger
        <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} required>
          <option value="">Choose…</option>
          {passengers.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.email})</option>)}
        </select>
      </label>
      <label>Train
        <select value={trainId} onChange={(e) => pickTrain(e.target.value)} required>
          <option value="">Choose…</option>
          {trains.map((t) => <option key={t.id} value={t.id}>{trainLabel(t)}</option>)}
        </select>
      </label>
      {train && (
        <>
          <label>From
            <select value={from} onChange={(e) => pickFrom(stops, e.target.value)} required>
              {stops.slice(0, -1).map((s) => <option key={s.name}>{s.name}</option>)}
            </select>
          </label>
          <label>To
            <select value={to} onChange={(e) => setTo(e.target.value)} required>
              {stops.slice(1).map((s) => <option key={s.name}>{s.name}</option>)}
            </select>
          </label>
          <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
          {train.offDays.length > 0 && <p className="muted small">Weekly off day: {train.offDays.join(', ')}</p>}
          <label>Departure time (Bangladesh)<input type="time" value={time} onChange={(e) => setTime(e.target.value)} required /></label>
          <label>Class
            <select value={seatClass} onChange={(e) => setSeatClass(e.target.value)}>
              {['S_CHAIR', 'SNIGDHA', 'AC_CHAIR'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Seat<input value={seat} onChange={(e) => setSeat(e.target.value)} placeholder="e.g. KA-12" required /></label>
          <label>Price (৳)<input type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} required /></label>
        </>
      )}
      <button className="btn">Issue ticket</button>
    </form>
  );
}
