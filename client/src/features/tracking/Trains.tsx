import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../core/api';
import type { TrainSummary } from '../../core/types';
import LiveTrain from './LiveTrain';
import { trainLabel } from './trainList';

export default function Trains() {
  const [trains, setTrains] = useState<TrainSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const trainId = params.get('train') ?? '';

  useEffect(() => {
    api<{ trains: TrainSummary[] }>('/trains').then((r) => setTrains(r.trains)).catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!trains) return <p>Loading trains…</p>;
  return (
    <div className="stack">
      <h2>Track a train</h2>
      <label>Train
        <select value={trainId} onChange={(e) => setParams(e.target.value ? { train: e.target.value } : {})}>
          <option value="">Choose a train…</option>
          {trains.map((t) => <option key={t.id} value={t.id}>{trainLabel(t)}</option>)}
        </select>
      </label>
      {trainId && <div className="card stack"><LiveTrain trainId={trainId} /></div>}
    </div>
  );
}
