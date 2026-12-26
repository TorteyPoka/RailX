import type { TrainSummary } from '../../core/types';

export const trainLabel = (t: TrainSummary) => `${t.number} ${t.name} (${t.stations[0]?.name} → ${t.stations[t.stations.length - 1]?.name})`;
