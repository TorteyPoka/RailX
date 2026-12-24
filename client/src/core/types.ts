export type Role = 'passenger' | 'driver' | 'admin';
export interface User { id: string; name: string; email: string; role: Role; verificationStatus: 'VERIFIED' | 'PENDING' | 'REJECTED'; verificationProvider: string }
export type LocationState = 'LIVE' | 'STALE' | 'UNAVAILABLE';
export interface LocationInfo {
  state: LocationState; lat: number | null; lng: number | null; speed: number | null;
  updatedAt: string | null; ageSeconds: number | null; staleAfterSeconds: number; nearestStation: string | null;
}
export interface Station { name: string; lat?: number; lng?: number }
export interface TrainSummary { id: string; name: string; number: string; stations: Station[]; location: LocationInfo }
export interface ListingCard {
  id: string; askingPrice: number; status: string; isMine: boolean; sellerName: string;
  ticket: { from: string; to: string; departureTime: string; seat: string; seatClass: string; originalPrice: number };
  train: { id: string; name: string; number: string; stations: Station[] }; location: LocationInfo | null;
  arrivalEstimate: { station: string; etaAt: string; etaSeconds: number; scheduledAt: string | null; delayMinutes: number | null; source: 'TIMETABLE' | 'LIVE_SPEED' } | null;
}
export interface MyTicket {
  id: string; ticketCode: string; status: string; from: string; to: string; departureTime: string;
  seat: string; seatClass: string; originalPrice: number; train: { id: string; name?: string; number?: string };
  listingId: string | null; canTrack: boolean; eligibility: { ok: true } | { ok: false; reason: string };
}
export interface StampedLocation extends LocationInfo { clientReceivedAt: number }
