import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../core/api';
import type { TrainSummary } from '../../core/types';
import LiveTrain from './LiveTrain';
import { trainLabel } from './trainList';
import { Empty, ErrorText, Loading, PageHead } from '../../ui/feedback';

export default function Trains() {
  const [trains, setTrains] = useState<TrainSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const trainId = params.get('train') ?? '';

  useEffect(() => {
    api<{ trains: TrainSummary[] }>('/trains').then((r) => setTrains(r.trains)).catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!trains) return <Loading label="Loading trains…" />;
  return (
    <div className="stack">
      <PageHead title="Track a train">See where a train is now and when it reaches each station.</PageHead>
      <label className="filter">Train
        <select value={trainId} onChange={(e) => setParams(e.target.value ? { train: e.target.value } : {})}>
          <option value="">Choose a train…</option>
          {trains.map((t) => <option key={t.id} value={t.id}>{trainLabel(t)}</option>)}
        </select>
      </label>
      {trainId
        ? <div className="card page" key={trainId}><LiveTrain trainId={trainId} /></div>
        : <Empty>Choose a train to see where it is and when it will arrive.</Empty>}
    </div>
  );
}
