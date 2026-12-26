export const money = (n: number) => `৳${n.toLocaleString()}`;
// Train times are Bangladesh time, wherever the device is.
export const dateTime = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' });
export function ago(seconds: number): string {
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${Math.round(seconds)}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  return `${Math.round(seconds / 3600)}h ago`;
}

export const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { timeStyle: 'short', timeZone: 'Asia/Dhaka' });

export function delayText(delayMinutes: number | null): string {
  if (delayMinutes === null) return 'timetable time, no location yet';
  if (Math.abs(delayMinutes) < 2) return 'on time';
  return delayMinutes > 0 ? `${delayMinutes} min late` : `${-delayMinutes} min early`;
}
