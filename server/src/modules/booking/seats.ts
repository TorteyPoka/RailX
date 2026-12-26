// Demo seat plan and fares. The timetable PDFs print neither, so replace these with the railway's own when available.
export const SEAT_CLASSES = {
  S_CHAIR: { coaches: ['KA', 'KHA'], seatsPerCoach: 60, takaPerMinute: 1.4 },
  SNIGDHA: { coaches: ['GA'], seatsPerCoach: 40, takaPerMinute: 2.6 },
  AC_CHAIR: { coaches: ['GHA'], seatsPerCoach: 40, takaPerMinute: 3 },
} as const;
export type SeatClass = keyof typeof SEAT_CLASSES;
export const SEAT_CLASS_NAMES = Object.keys(SEAT_CLASSES) as [SeatClass, ...SeatClass[]];

const MIN_FARE = 50;

export function seatsIn(seatClass: SeatClass): string[] {
  const { coaches, seatsPerCoach } = SEAT_CLASSES[seatClass];
  return coaches.flatMap((coach) => Array.from({ length: seatsPerCoach }, (_, i) => `${coach}-${String(i + 1).padStart(2, '0')}`));
}

/** Rounded to the nearest 5 taka. */
export function fare(seatClass: SeatClass, journeyMinutes: number): number {
  return Math.max(MIN_FARE, Math.round((journeyMinutes * SEAT_CLASSES[seatClass].takaPerMinute) / 5) * 5);
}
