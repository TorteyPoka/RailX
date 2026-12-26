# RailX API

All endpoints are under `/api`. Auth: `Authorization: Bearer <jwt>`. Errors: `{ "error": { "message": "...", "details"?: [...] } }`.

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | /auth/register | `{name,email,password(>=8)}` → creates **passenger** |
| POST | /auth/login | `{email,password}` → `{token,user}` |
| GET | /auth/me | current user |

## Trains / tracking
| Method | Path | Notes |
|---|---|---|
| GET | /trains | names, numbers and stations; a Train Master sees only their own train |
| GET | /trains/:id | any signed-in user. `{train, location, run}`; `run` has `delayMinutes`, `source` (`LIVE`/`LAST_KNOWN`/`TIMETABLE`) and scheduled and expected times per stop |
| POST | /trains/:id/location | assigned Train Master only. `{lat,lng,speed?,timestamp?}` |

Socket.IO: connect with `auth: { token }`, emit `train:join` / `train:leave` with a train id. `train:location` `{trainId}` means the train moved; fetch `/trains/:id` again.

## Tickets and resale
| Method | Path | Notes |
|---|---|---|
| GET | /tickets/mine | own tickets with status (`EXPIRED` once the train reaches `to`), delay and expected times |
| POST | /tickets | passenger, `{trainId,from,to,date,seatClass,seat,price}`; `date` is the Bangladesh date of boarding |
| GET | /resale?station&page&limit | only listings the train has yet to pass (at `station`, if given) |
| GET | /resale/:id | one listing, with `boardingStations` |
| POST | /resale | passenger, `{ticketId,askingPrice}`; price at most the ticket's |
| DELETE | /resale/:id | seller withdraws |
| POST | /resale/:id/purchase | passenger, `{station?}`; 409 if taken or the train has left the station |

## Admin (role `admin`)
| Method | Path | Notes |
|---|---|---|
| GET | /admin/users | passengers and Train Masters |
| GET | /admin/trains | trains with `masterId` |
| PUT | /admin/trains/:id/master | `{userId}`; a passenger account becomes a Train Master |
