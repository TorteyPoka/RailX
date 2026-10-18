interface ServiceSchedule {
  trainName: string;
  from: string;
  to: string;
  departure: string;
  arrival: string;
}

const schedules: ServiceSchedule[] = [
  { trainName: 'suborno express', from: 'dhaka', to: 'chattogram', departure: '16:30', arrival: '21:25' },
  { trainName: 'suborno express', from: 'chattogram', to: 'dhaka', departure: '07:00', arrival: '11:55' },
  { trainName: 'parabat express', from: 'dhaka', to: 'sylhet', departure: '06:30', arrival: '13:00' },
];

const normalize = (value: string) => value.toLowerCase().replace(/[()\s-]/g, '');

export function scheduledArrival(trainName: string, from: string, to: string, departureTime: Date): Date | null {
  const schedule = schedules.find((candidate) =>
    normalize(candidate.trainName) === normalize(trainName) &&
    normalize(candidate.from) === normalize(from) &&
    normalize(candidate.to) === normalize(to),
  );
  if (!schedule) return null;
  const [hours, minutes] = schedule.arrival.split(':').map(Number);
  const result = new Date(departureTime);
  result.setUTCHours(hours, minutes, 0, 0);
  if (result.getTime() < departureTime.getTime()) result.setDate(result.getDate() + 1);
  return result;
}