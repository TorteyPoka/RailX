import { randomBytes } from 'crypto';
import type { RunState } from '../trains/progress';

export const newTicketCode = () => `RX-${randomBytes(5).toString('hex').toUpperCase()}`;

/** A ticket is expired once its train has reached the ticket's final station. */
export function isExpired(run: RunState | null, to: string): boolean {
  if (!run) return true;
  const end = run.stops.find((s) => s.station === to);
  return !end || run.finished || end.passed;
}

/** Stations where someone could still board with this ticket: those the train has yet to leave. */
export function boardingStops(run: RunState | null, from: string, to: string) {
  if (!run) return [];
  const start = run.stops.findIndex((s) => s.station === from);
  const end = run.stops.findIndex((s) => s.station === to);
  return start < 0 || end <= start ? [] : run.stops.slice(start, end).filter((s) => !s.passed);
}
