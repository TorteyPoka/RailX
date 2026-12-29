import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api } from '../../core/api';
import Icon from '../../ui/Icon';
import { ErrorText, Loading, PageHead, toast } from '../../ui/feedback';

type Driver = { id: string; name: string; email: string };
interface AdminTrain { id: string; name: string; number: string; from: string; to: string; masterId: string | null }

export default function Admin() {
  const [drivers, setDrivers] = useState<Driver[] | null>(null);
  const [trains, setTrains] = useState<AdminTrain[] | null>(null);
  const [trainId, setTrainId] = useState('');
  const [userId, setUserId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [u, t] = await Promise.all([api<{ drivers: Driver[] }>('/admin/drivers'), api<{ trains: AdminTrain[] }>('/admin/trains')]);
    setDrivers(u.drivers); setTrains(t.trains);
  }, []);
  useEffect(() => { load().catch((e: Error) => setError(e.message)); }, [load]);

  if (!drivers || !trains) return error ? <ErrorText>{error}</ErrorText> : <Loading />;

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(null);
    try {
      await api(`/admin/trains/${trainId}/master`, { method: 'PUT', body: { userId } });
      toast('Train Master assigned.'); await load();
    } catch (err) { setError((err as Error).message); }
  };
  const assigned = trains.filter((t) => t.masterId);

  return (
    <div className="stack">
      <PageHead title="Train Masters">Choose who shares the location of each train.</PageHead>
      <div className="split">
      <form className="card stack" onSubmit={submit}>
        <h2>Assign a Train Master</h2>
        <label>Driver
          <select value={userId} onChange={(e) => setUserId(e.target.value)} required>
            <option value="">Choose…</option>
            {drivers.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
          </select>
        </label>
        <label>Train
          <select value={trainId} onChange={(e) => setTrainId(e.target.value)} required>
            <option value="">Choose…</option>
            {trains.map((t) => <option key={t.id} value={t.id}>{t.number} {t.name} ({t.from} → {t.to})</option>)}
          </select>
        </label>
        <p className="muted small">New drivers appear here after they register as a Train Master.</p>
        {error && <ErrorText>{error}</ErrorText>}
        <button className="btn">Assign</button>
      </form>
      <section className="card stack">
        <h2>Assigned trains <span className="muted">{assigned.length}</span></h2>
        {!assigned.length && <p className="muted">None yet.</p>}
        {assigned.map((t) => (
          <div key={t.id} className="meta"><Icon name="train" size={20} /><div><strong>{t.number} {t.name}</strong><div className="muted small">{drivers.find((u) => u.id === t.masterId)?.name ?? 'Unknown account'}</div></div></div>
        ))}
      </section>
      </div>
    </div>
  );
}
