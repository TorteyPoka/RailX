import { ago } from '../../core/format';
import type { StampedLocation } from '../../core/types';
import { liveState, useNow } from './location';
import Icon from '../../ui/Icon';

export function LocationBadge({ info }: { info: StampedLocation }) {
  const now = useNow();
  const { state, ageSeconds } = liveState(info, now);
  if (state === 'UNAVAILABLE') return <span className="badge grey">Location unavailable</span>;
  const when = ago(ageSeconds ?? 0);
  return state === 'LIVE' ? (
    <span className="badge green"><span className="dot" />Live · updated {when}{info.nearestStation ? ` · near ${info.nearestStation}` : ''}</span>
  ) : (
    <span className="badge amber"><Icon name="alert" size={14} />Stale · last seen {when} (may be outdated)</span>
  );
}
