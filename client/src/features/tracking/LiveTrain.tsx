import { clock, dateTime, delayText } from '../../core/format';
import { LocationBadge } from './LocationBadge';
import { TrainMap } from './TrainMap';
import { useTrainLocation } from './location';

export default function LiveTrain({ trainId }: { trainId: string }) {
  const { data, error, connected } = useTrainLocation(trainId);
  if (!data) return error ? <p className="error">{error}</p> : <p className="muted">Loading map…</p>;
  const { train, location, run, route } = data;
  return (
    <>
      <LocationBadge info={location} />
      <TrainMap train={train} location={location} route={route} />
      {!connected && <p className="muted small">Connection lost. Reconnecting…</p>}
      {run && (
        <>
          <div><strong>{delayText(run.delayMinutes)}</strong> <span className="muted small">· run starting {dateTime(run.stops[0].scheduledDeparture)}</span></div>
          <table className="stops">
            <thead><tr><th>Station</th><th>Scheduled</th><th>Expected</th></tr></thead>
            <tbody>
              {run.stops.map((s, i) => (
                <tr key={s.station} className={s.passed ? 'dim' : ''}>
                  <td>{s.station}{s.passed && ' ✓'}</td>
                  <td>{clock(i ? s.scheduledArrival : s.scheduledDeparture)}</td>
                  <td>{clock(i ? s.expectedArrival : s.expectedDeparture)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
