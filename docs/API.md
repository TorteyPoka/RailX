# RailX API

All endpoints are under `/api`. Auth: `Authorization: Bearer <jwt>`. Errors: `{ "error": { "message": "...", "details"?: [...] } }`.

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | /auth/register | `{name,email,password(>=8)}` → creates **passenger** (PENDING verification) |
| POST | /auth/login | `{email,password}` → `{token,user}` |
| GET | /auth/me | current user |

## Trains / tracking
| Method | Path | Notes |
|---|---|---|
| GET | /trains | any role. Names, numbers and stations only; drivers see only their assigned trains, with `location` |
| GET | /trains/:id/location | **Valid, active ticket holder for this train only**, until 18 hours after departure. Returns `{train:{...,location:{state: LIVE\|STALE\|UNAVAILABLE, lat,lng,speed,updatedAt,ageSeconds,staleAfterSeconds,nearestStation}}}` |
| POST | /trains/:id/location | **assigned driver only**. `{lat,lng,speed?,timestamp?}`; 403 if not assigned; 400 invalid coords. Broadcasts `train:location` |

Socket.IO: connect with `auth: { token }`, emit `train:join` / `train:leave` with a train id, listen for `train:location` `{trainId, location}`. Clients cannot publish locations. Tickets are checked on joining and again on every update; `train:access-denied` `{trainId}` means the user has no valid ticket and will get no more updates.

## Booking
Stations are timetable names and `date` is the Bangladesh date the train leaves `from`. Off days are respected. Fares and seat plans are demo values.
| Method | Path | Notes |
|---|---|---|
| GET | /booking/stations | station names |
| GET | /booking/search?from&to&date | trains still to depart, with times, and fare and seats left per class |
| GET | /booking/seats?trainId&from&to&date&seatClass | every seat, with `taken` |
| POST | /booking | passenger, `{trainId,from,to,date,seatClass,seat}` → 201 / 409 seat taken / 422 not running or departed |

## Resale
| Method | Path | Notes |
|---|---|---|
| GET | /resale?page&limit&arrivalStation&arriveBy | active listings. Public cards do not expose train coordinates. Cards include `arrivalEstimate` with `etaAt`, `scheduledAt`, `delayMinutes`, and `source`. `scheduledAt` comes from the timetable in force on the departure date (`server/data/timetable`), for any stop it lists; other stations use live speed-based ETA only. When both filter values are supplied, only listings with an ETA at or before `arriveBy` are returned; unavailable ETAs are excluded. |
| GET | /resale/:id | one listing |
| POST | /resale | passenger, VERIFIED, `{ticketId,askingPrice}` → 201 / 409 duplicate / 422 ineligible |
| DELETE | /resale/:id | seller withdraws an ACTIVE listing (204) |
| POST | /resale/:id/purchase | passenger, VERIFIED buyer & seller. 201 new ticket; 200 on idempotent replay; 409 if taken; 402 payment failed |
| GET | /tickets/mine | own tickets with status, `listingId`, `canTrack`, `eligibility` |

## Admin (role `admin`)
| Method | Path | Notes |
|---|---|---|
| GET | /admin/users | all accounts, newest first |
| GET | /admin/trains | trains with driver, off days, and stops with timetable departure times |
| PATCH | /admin/users/:id/verification | `{status: VERIFIED\|PENDING\|REJECTED}` (mock verification) |
| PATCH | /admin/trains/:id/driver | `{driverId}` |
| POST | /admin/tickets | `{ownerId,trainId,from,to,departureTime(ISO),seat,seatClass,originalPrice,journeyCancelled?}`; the owner must be a passenger, and the train must run from `from` to `to` |
