# RailX API

All endpoints are under `/api`. Auth: `Authorization: Bearer <jwt>`. Errors: `{ "error": { "message": "...", "code"?: "...", "details"?: [...] } }`.

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | /auth/register | `{name,email,password(>=8)}` → `role` is `passenger` (default) or `driver` |
| POST | /auth/login | `{email,password}` → `{token,user}` |
| GET | /auth/config | `{googleClientId}`, null when Google sign-in is off |
| POST | /auth/google | `{credential,role?,password?}` → `{token,user}`. 409 `ROLE_REQUIRED` for a new account without a role, 409 `PASSWORD_REQUIRED` to connect an existing password account |
| POST | /auth/nid | passenger, `{nid,dateOfBirth}` → `{user}` with `nidLast4`. Mock confirmation; 409 if the NID is on another account, 422 if refused |
| GET | /auth/me | current user |

## Trains / tracking
| Method | Path | Notes |
|---|---|---|
| GET | /trains | names, numbers and stations; a Train Master sees only their own train |
| GET | /trains/:id | any signed-in user. `{train, location, run}`; `run` has `delayMinutes`, `source` (`LIVE`/`LAST_KNOWN`/`TIMETABLE`) and scheduled and expected times per stop |
| POST | /trains/:id/location | assigned Train Master only. `{lat,lng,speed?,timestamp?}` |

Socket.IO: connect with `auth: { token }`, emit `train:join` / `train:leave` with a train id. `train:location` `{trainId}` means the train moved; fetch `/trains/:id` again.

## Tickets and resale
Adding, listing and buying return 403 `NID_REQUIRED` until the passenger's NID is verified.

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
| GET | /admin/drivers | Train Master accounts only |
| GET | /admin/trains | trains with `masterId` |
| PUT | /admin/trains/:id/master | `{userId}` of a driver account |
