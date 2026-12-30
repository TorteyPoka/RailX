export type Role = 'passenger' | 'driver' | 'admin';
export interface User {
  id: string; name: string; email: string; role: Role;
  username: string | null; phone: string | null; phoneVerified: boolean; nidLast4: string | null;
  twoStep: 'totp' | 'phone' | 'email' | null; twoStepEmail: string | null;
}
/** A text the person sends to RailX to show that a phone number is theirs. */
export interface PhoneCheck { number: string; message: string; from?: string; expiresAt: string }
export type LocationState = 'LIVE' | 'STALE' | 'UNAVAILABLE';
export interface LocationInfo {
  state: LocationState; lat: number | null; lng: number | null; speed: number | null;
  updatedAt: string | null; ageSeconds: number | null; staleAfterSeconds: number; nearestStation: string | null;
}
export interface StampedLocation extends LocationInfo { clientReceivedAt: number }
export interface Station { name: string; lat?: number; lng?: number }
export interface TrainSummary { id: string; name: string; number: string; stations: Station[] }
export interface StopTime {
  station: string; scheduledArrival: string; scheduledDeparture: string;
  expectedArrival: string; expectedDeparture: string; passed: boolean;
}
export type TimeSource = 'LIVE' | 'LAST_KNOWN' | 'TIMETABLE';
export interface RunState { runDate: string; source: TimeSource; delayMinutes: number | null; finished: boolean; stops: StopTime[] }
export interface TicketView {
  id: string; ticketCode: string; from: string; to: string; departureTime: string;
  seat: string; seatClass: string; originalPrice: number; train: { id: string; name: string; number: string };
}
export interface MyTicket extends TicketView {
  status: string; listingId: string | null; canResell: boolean; delayMinutes: number | null; source: TimeSource;
  boarding: StopTime | null; arrival: StopTime | null;
}
export interface ListingCard {
  id: string; askingPrice: number; status: string; isMine: boolean; sellerName: string; ticket: TicketView;
  boardingStations: string[]; boarding: StopTime | null; delayMinutes: number | null; source: TimeSource;
}
