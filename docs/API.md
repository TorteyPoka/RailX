# RailX API

All endpoints are under `/api`. Auth: `Authorization: Bearer <Supabase access token>`. Errors: `{ "error": { "message": "...", "code"?: "...", "details"?: [...] } }`.

## Auth
| Method | Path | Notes |
|---|---|---|
| GET | /auth/config | Supabase address and publishable key, and whether Google and backup email codes are on |
| POST | /auth/login | `{identifier,password}` with a username → Supabase session. Email sign-in goes to Supabase directly. 429 after 10 failures in 15 minutes |
| GET | /auth/me | `{step:null,user}`, or the missing step: `{step:'profile'}` or `{step:'two-step',backupEmail}`, which ends once Supabase accepts an authenticator code, or a backup code is verified |
| POST | /auth/profile | finishes sign-up: `{name,phone,nid,dateOfBirth,role}`; `role` is `passenger` (default) or `driver`. 409 if the NID is on another account, 422 if refused |
| POST | /auth/backup-code | emails a code to the backup address. 403 unless the session began with a password or Google |
| POST | /auth/backup-code/verify | `{code}` lets this session in |

Everything below returns 403 `PROFILE_REQUIRED` or `TWO_STEP_REQUIRED` until those steps are done.

## Account
| Method | Path | Notes |
|---|---|---|
| PUT | /account/username | `{username}`; 409 if taken |
| PUT | /account/phone | `{phone}`, the contact number |
| PUT | /account/two-step | turns it on. 403 unless the session has passed an authenticator code (`aal2`) |
| DELETE | /account/two-step | turns it off, and removes the authenticator and backup email |
| POST | /account/backup-email | `{email}`; sends a code to it. Needs 2-step on |
| POST | /account/backup-email/verify | `{code}` saves it |
| DELETE | /account/backup-email | removes it |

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
