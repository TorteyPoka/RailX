# RailX API

All endpoints are under `/api`. Auth: `Authorization: Bearer <Supabase access token>`. Errors: `{ "error": { "message": "...", "code"?: "...", "details"?: [...] } }`.

## Auth
| Method | Path | Notes |
|---|---|---|
| GET | /auth/config | Supabase address and publishable key, and whether Google, phone codes and second-email codes are on |
| POST | /auth/login | `{identifier,password}` with a username or verified phone → Supabase session. Email sign-in goes to Supabase directly. 429 after 10 failures in 15 minutes |
| GET | /auth/me | `{step:null,user}`, or the missing step: `{step:'profile'}` or `{step:'two-step',method,sentTo}` |
| POST | /auth/profile | finishes sign-up: `{name,phone,nid,dateOfBirth,role}`; `role` is `passenger` (default) or `driver`. 409 if the NID is on another account, 422 if refused |
| POST | /auth/two-step/send | sends the sign-in code for `phone` or `email` |
| POST | /auth/two-step/verify | `{code}`; for `totp`, first verify the code with Supabase |

Everything below returns 403 `PROFILE_REQUIRED` or `TWO_STEP_REQUIRED` until those steps are done.

## Account
| Method | Path | Notes |
|---|---|---|
| PUT | /account/username | `{username}`; 409 if taken |
| POST | /account/phone | `{phone}`; texts a code (204), or returns `{user}` when already confirmed |
| POST | /account/phone/verify | `{phone,code}` |
| PUT | /account/two-step | `{method:'totp'|'phone'}` turns it on |
| POST | /account/two-step/email | `{email}`; sends a code to a second email |
| POST | /account/two-step/email/verify | `{code}` turns it on |
| DELETE | /account/two-step | turns it off |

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
| GET | /admin/drivers | Train Master accounts only |
| GET | /admin/trains | trains with `masterId` |
| PUT | /admin/trains/:id/master | `{userId}` of a driver account |
