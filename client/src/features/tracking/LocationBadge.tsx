import { ago } from '../../core/format';
import type { StampedLocation } from '../../core/types';
import { liveState, useNow } from './location';

export function LocationBadge({ info }: { info: StampedLocation }) {
  const now = useNow();
  const { state, ageSeconds } = liveState(info, now);
  if (state === 'UNAVAILABLE') return <span className="badge grey">Location unavailable</span>;
  const when = ago(ageSeconds ?? 0);
  return state === 'LIVE' ? (
    <span className="badge green">● Live · updated {when}{info.nearestStation ? ` · near ${info.nearestStation}` : ''}</span>
  ) : (
    <span className="badge amber">⚠ Stale · last seen {when} (may be outdated)</span>
  );
}
