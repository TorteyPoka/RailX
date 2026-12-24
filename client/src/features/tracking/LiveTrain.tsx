import { LocationBadge } from './LocationBadge';
import { TrainMap } from './TrainMap';
import { useTrainLocation } from './location';

export default function LiveTrain({ trainId }: { trainId: string }) {
  const { train, location, error, connected } = useTrainLocation(trainId);
  if (error && !location) return <p className="error">{error}</p>;
  if (!train || !location) return <p className="muted">Loading map…</p>;
  return (
    <>
      <LocationBadge info={location} />
      <TrainMap train={train} location={location} />
      {!connected && <p className="muted small">Connection lost. Reconnecting…</p>}
    </>
  );
}
