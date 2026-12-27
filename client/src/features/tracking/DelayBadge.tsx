import { delayText } from '../../core/format';
import Icon from '../../ui/Icon';

export default function DelayBadge({ minutes }: { minutes: number | null }) {
  const tone = minutes === null ? 'grey' : minutes < 2 ? 'green' : minutes < 30 ? 'amber' : 'red';
  return <span className={`badge ${tone}`}><Icon name="clock" size={14} />{delayText(minutes)}</span>;
}
