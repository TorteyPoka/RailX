import { clock, dateTime } from '../../core/format';
import { ErrorText, Loading } from '../../ui/feedback';
import DelayBadge from './DelayBadge';
import { LocationBadge } from './LocationBadge';
import { TrainMap } from './TrainMap';
import { useTrainLocation } from './location';

export default function LiveTrain({ trainId }: { trainId: string }) {
  const { data, error, connected } = useTrainLocation(trainId);
  if (!data) return error ? <ErrorText>{error}</ErrorText> : <Loading label="Loading map…" cards={1} />;
  const { train, location, run, route } = data;
  return (
    <div className="live">
      <div className="stack">
        <div className="row between wrap"><h2>{train.name} <span className="muted">{train.number}</span></h2><LocationBadge info={location} /></div>
        <TrainMap train={train} location={location} route={route} />
        {!connected && <p className="muted small">Connection lost. Reconnecting…</p>}
      </div>
      {run && (
        <div className="stack">
          <div className="row between wrap"><h2>Stations</h2><DelayBadge minutes={run.delayMinutes} /></div>
          <p className="muted small">Run starting {dateTime(run.stops[0].scheduledDeparture)}</p>
          <ol className="timeline">
            {run.stops.map((s, i) => {
              const planned = clock(i ? s.scheduledArrival : s.scheduledDeparture);
              const expected = clock(i ? s.expectedArrival : s.expectedDeparture);
              const next = !s.passed && (i === 0 || run.stops[i - 1].passed);
              return (
                <li key={s.station} className={s.passed ? 'passed' : next ? 'next' : ''} aria-current={next ? 'step' : undefined}>
                  <span>{s.station}{s.passed && <span className="sr"> (passed)</span>}</span>
                  <time>{expected}</time>
                  {planned !== expected && <span className="was">{planned}</span>}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
