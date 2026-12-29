export const money = (n: number) => `৳${n.toLocaleString()}`;
// Train times are Bangladesh time, wherever the device is.
export const dateTime = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' });
export function ago(seconds: number): string {
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${Math.round(seconds)}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  return `${Math.round(seconds / 3600)}h ago`;
}

export const day = (iso: string) => new Date(iso).toLocaleDateString([], { dateStyle: 'medium', timeZone: 'Asia/Dhaka' });
export const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { timeStyle: 'short', timeZone: 'Asia/Dhaka' });

export function delayText(delayMinutes: number | null): string {
  if (delayMinutes === null) return 'Timetable time';
  if (Math.abs(delayMinutes) < 2) return 'On time';
  const min = Math.abs(delayMinutes);
  const length = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
  return `${length} ${delayMinutes > 0 ? 'late' : 'early'}`;
}

export const SEAT_CLASSES: Record<string, string> = {
  S_CHAIR: 'Shovan Chair', SNIGDHA: 'Snigdha', AC_CHAIR: 'AC Chair', AC_SEAT: 'AC Seat', AC_BERTH: 'AC Berth', F_SEAT: 'First Class Seat', SHOVAN: 'Shovan',
};
export const className = (code: string) => SEAT_CLASSES[code] ?? code;
