import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api } from '../../core/api';
import type { User } from '../../core/types';

interface AdminTrain { id: string; name: string; number: string; from: string; to: string; masterId: string | null }

export default function Admin() {
  const [users, setUsers] = useState<User[] | null>(null);
  const [trains, setTrains] = useState<AdminTrain[] | null>(null);
  const [trainId, setTrainId] = useState('');
  const [userId, setUserId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [u, t] = await Promise.all([api<{ users: User[] }>('/admin/users'), api<{ trains: AdminTrain[] }>('/admin/trains')]);
    setUsers(u.users); setTrains(t.trains);
  }, []);
  useEffect(() => { load().catch((e: Error) => setError(e.message)); }, [load]);

  if (!users || !trains) return error ? <p className="error">{error}</p> : <p>Loading…</p>;

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(null); setNotice(null);
    try {
      await api(`/admin/trains/${trainId}/master`, { method: 'PUT', body: { userId } });
      setNotice('Train Master assigned.'); await load();
    } catch (err) { setError((err as Error).message); }
  };
  const assigned = trains.filter((t) => t.masterId);

  return (
    <div className="stack">
      <form className="card stack" onSubmit={submit}>
        <h2>Assign a Train Master</h2>
        <label>Account
          <select value={userId} onChange={(e) => setUserId(e.target.value)} required>
            <option value="">Choose…</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email}){u.role === 'driver' ? ' · Train Master' : ''}</option>)}
          </select>
        </label>
        <label>Train
          <select value={trainId} onChange={(e) => setTrainId(e.target.value)} required>
            <option value="">Choose…</option>
            {trains.map((t) => <option key={t.id} value={t.id}>{t.number} {t.name} ({t.from} → {t.to})</option>)}
          </select>
        </label>
        <p className="muted small">A passenger account you choose becomes a Train Master account.</p>
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        <button className="btn">Assign</button>
      </form>
      <section className="card stack">
        <h2>Assigned trains</h2>
        {!assigned.length && <p className="muted">None yet.</p>}
        {assigned.map((t) => (
          <div key={t.id}><strong>{t.number} {t.name}</strong><div className="muted small">{users.find((u) => u.id === t.masterId)?.name ?? 'Unknown account'}</div></div>
        ))}
      </section>
    </div>
  );
}
