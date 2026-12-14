# Carry Me

Carry Me is a courier dispatch web app for Dhaka. Merchants book parcels in bulk, dispatch approves and assigns riders, riders accept offers and complete deliveries, and customers track parcels with a tracking number or QR code.

The repo is a pnpm workspace with two packages: `api` (NestJS + worker) and `web` (Next.js).

| Part | Stack | Location |
| --- | --- | --- |
| API | NestJS, Drizzle ORM, PostgreSQL, BullMQ, Redis | `api/` |
| Worker | Same codebase, no HTTP; queue consumers and cron | `api/src/worker.ts` |
| Web | Next.js App Router, TypeScript, Tailwind, Radix UI, Recharts | `web/` |

PostgreSQL stores business data. Redis carries BullMQ queues, the public tracking cache, rate-limit counters, rider decline notices, and cron locks. Deeper architecture notes live in [`CONCEPTS.md`](CONCEPTS.md).

## Features

### Merchant (`/merchant`)

- Bulk parcel upload with receiver details, delivery area keyword, payment type, and COD amount.
- Dhaka North / Dhaka South area suggestions; the API rejects cross-zone areas.
- Edit receiver details, area, payment, and attachments only while the parcel is `PENDING`; edits lock after admin approval.
- Attachments per parcel: up to 2 files, either 2 images or 1 image + 1 PDF; 2 PDFs are rejected. Uploads run through a BullMQ queue and Cloudinary.
- Analytics page (`/merchant/analytics`) with charts and browser print-to-PDF.
- Analytics PDF quota: 3 exports per rolling 24 hours per merchant, with remaining count and reset time shown. Daily summary PDFs are unlimited.
- Profile page (`/profile`): name, contact, business/institution details, avatar, password change with current-password check.

### Admin / Dispatch (`/admin`)

- Live board with **Active**, **Successful** (faded), and **Exceptions** tabs. Unassigned and recent parcels are highlighted.
- Board polls every 10 seconds and refreshes on focus; shows `Updated Xs ago`. Polling pauses while a dialog is open.
- **Arriving soon** strip lists queued intake jobs with a live countdown to release.
- Next action sits inside the **Rider assignment** cell:
  - `PENDING`: **Approve** button.
  - `APPROVED`: **Assign rider** opens the dialog.
  - `ASSIGNED`: disabled **Reassign** with a 15-minute offer countdown.
- Assign dialog groups riders by current region and lists the parcel's own region first. Cross-zone assignment is allowed after an `Assign anyway` confirmation and is recorded in the parcel event.
- **Reassign** unlocks only after the rider declines or the offer times out; the API rejects reassignment while an offer is pending (`409`).
- Rider declines and timeouts arrive through Redis (`admin:rider-declines`) and show in the admin banner.
- Failed intake jobs listed with reason and attempt count.

### Rider (`/rider`)

- Sees only parcels assigned to their own `riderId`; other riders get `404`.
- Offer cards poll every 10 seconds: **Accept** moves to `PICKED_UP` ("Ready for pickup"); **Decline** requires a preset reason and optional note.
- Cross-zone offers show the rider's own region with a `confirm with dispatch` note.
- Route sheet actions follow the status flow: Ready for pickup → Out for delivery → Delivered / Failed attempt.
- Earnings page (`/rider/earnings`): ৳40 per delivered parcel, ৳45 for each delivery after 10 in one day. Shows today's earnings, current rate, tier hint, 7/30/90-day chart, and daily breakdown.
- Profile page (`/profile`): name, contact, avatar, and delivery region. Changing region keeps existing offers; only new assignments use the new region.

### Public tracking (`/track/<trackingNo>`)

- No login needed. The tracking number is the biller ID.
- Shows status timeline; older completed steps fade while the latest step stays prominent.
- Share card with QR code, copy link, and open page. Rate limited per IP.

### Logging and debugging

- `pnpm dev` streams API, worker, and web output in one terminal with `[api]`, `[worker]`, and `[web]` prefixes.
- In VS Code, run the task **Carry Me: dev** for the same stream in a dedicated terminal.
- Redis, BullMQ, scheduler, cron, cache, rate limit, upload, and quota events emit one line with `event=` and a stable `code=` token, for example:

```text
[Redis] event=ready code=REDIS_READY client=main
[Queue] event=intake.completed code=QUEUE_INTAKE_COMPLETED trackingNo=CL-...
[Cron] event=lock.skipped code=CRON_LOCK_HELD key=cron:stuck-parcels
[Queue] event=offer.sent code=RIDER_OFFER_SENT parcelId=... crossZone=false
```

Grep for `REDIS_`, `QUEUE_`, or `CRON_` in the dev terminal. Logs never include passwords, receiver PII, or Cloudinary URLs.

## Parcel lifecycle

```text
PENDING  (Processing)
   │  admin approves
   ▼
APPROVED (Awaiting rider)
   │  admin assigns rider → 15-minute offer (ASSIGNED)
   ▼
ASSIGNED (Waiting for rider)
   │  rider accepts                      │ rider declines / timeout
   ▼                                     ▼
PICKED_UP (Ready for pickup)          APPROVED (awaiting rider again)
   │  rider starts delivery
   ▼
OUT_FOR_DELIVERY
   │  rider marks delivered / failed
   ▼
DELIVERED / FAILED → RETURNED (after two failed attempts)
```

- Riders never see `PENDING` or approved-unassigned parcels; offers only.
- Only admin approves and assigns.
- Final states (`DELIVERED`, `RETURNED`, `CANCELLED`) are immutable.
- A parcel left `PENDING`, `APPROVED`, or `ASSIGNED` past `PICKUP_TIMEOUT_HOURS` is auto-cancelled by the scheduler.

## Prerequisites

- Node.js 24
- pnpm 12 (repo pins `pnpm@12.21.0`; `corepack enable` is enough)
- Docker Desktop or Docker Engine with Compose v2
- Free host ports: `5434` Postgres, `6381` Redis, `3001` API, `3000` web

## Quick start

```bash
pnpm install
pnpm dev
```

`pnpm dev`:

1. Creates `.env` from `.env.example` if missing.
2. Starts Postgres and Redis in Docker and waits for both to be healthy.
3. Applies migrations and seeds demo accounts only when the database has no users.
4. Starts API, worker, and web together with prefixed logs.
5. Prints `Carry Me is starting: web http://localhost:3000  api http://localhost:3001`.

Press `Ctrl+C` once to stop all three processes.

Open `http://localhost:3000` and sign in with a demo account below.

The script stops any Docker `api` and `worker` containers first, because the local API and worker need ports `3001` and the Redis queues. Keep Docker Desktop running.

### Manual setup / separate terminals

```bash
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
pnpm install
docker compose up -d postgres redis
pnpm db:migrate
pnpm db:seed                  # optional; only when you want fresh demo data
```

Then run each process:

```bash
pnpm dev:api      # terminal 1, http://localhost:3001
pnpm dev:worker   # terminal 2, queue consumers + cron (required)
pnpm dev:web      # terminal 3, http://localhost:3000
```

The worker is not optional: bulk uploads are queued by the API and become parcels only after the worker consumes them.

### Docker backend option

```bash
docker compose up --build -d
docker compose exec api pnpm db:seed
pnpm dev:web
```

Compose defines four services: `postgres`, `redis`, `api`, and `worker`. The web app runs on the host at `http://localhost:3000` and calls the API at `http://localhost:3001`. Running the seed again resets seeded profile fields and passwords.

## Demo accounts

Every demo account uses the password **`1234`**.

| Role | Email | Zone |
| --- | --- | --- |
| Admin | `admin@carryme.test` | none |
| Merchant | `merchant1@carryme.test` | none |
| Merchant | `merchant2@carryme.test` | none |
| Rider | `rider1@carryme.test` | Dhaka North |
| Rider | `rider2@carryme.test` | Dhaka North |
| Rider | `rider3@carryme.test` | Dhaka South |
| Rider | `rider4@carryme.test` | Dhaka South |

`1234` is a demo password only; use a strong password in any real deployment.

Fixed seed IDs:

- Dhaka North: `11111111-1111-4111-8111-111111111111`
- Dhaka South: `22222222-2222-4222-8222-222222222222`
- `rider1`: `cccccccc-cccc-4ccc-8ccc-ccccccccccc1`

## Try the flow

1. Sign in as **merchant1**, open `/merchant`, add a parcel in Dhaka North, submit. The parcel enters the BullMQ intake queue for up to `INTAKE_WINDOW_MINUTES`.
2. Sign in as **admin**, open `/admin`. Watch **Arriving soon** count down, then the parcel appears under **Active** as `Processing` with **Approve** in the Rider assignment cell.
3. Click **Approve**, then **Assign rider**. Choose `rider1` (same zone) or another rider (cross-zone warning; confirm with **Assign anyway**).
4. Sign in as the assigned rider, open `/rider`. The offer appears in **Action needed** with **Accept** and **Decline**.
5. Click **Accept** → status becomes **Ready for pickup**. Then mark **Out for delivery** and **Delivered**.
6. Open `/rider/earnings` as that rider to see the ৳40 delivery (৳45 after 10 deliveries in one day).
7. Open `/track/<trackingNo>` (or scan the QR) to view public tracking without signing in.

## Configuration

The API loads the root `.env`. Docker Compose also reads it and overrides `DATABASE_URL` and `REDIS_URL` for service names inside the network.

| Variable | Default (`.env.example`) | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://carry:carry@localhost:5434/carryme` | PostgreSQL connection |
| `REDIS_URL` | `redis://localhost:6381` | Redis connection |
| `JWT_SECRET` | local development value | Token signing secret |
| `TZ` | `Asia/Dhaka` | Timezone for daily reports, cron, retries |
| `INTAKE_WINDOW_MINUTES` | `1` | Delay before bulk-uploaded parcels are created |
| `PICKUP_TIMEOUT_HOURS` | `48` | Auto-cancel uncollected parcels after this long |
| `STUCK_HOURS` | `8` | Mark an out-for-delivery parcel delayed after this long |
| `RIDER_RESPONSE_MINUTES` | `15` | Auto-decline a rider offer with no answer |
| `PORT` | `3001` | API HTTP port |
| `CLOUDINARY_CLOUD_NAME` | none | Cloudinary cloud for attachments and avatars |
| `CLOUDINARY_API_KEY` | none | Cloudinary API key (server only) |
| `CLOUDINARY_API_SECRET` | none | Cloudinary API secret (server only, never commit) |
| `CLOUDINARY_UPLOAD_PRESET` | `Carry me` | Signed upload preset |

The web app defaults to `http://localhost:3001`. To override, create `web/.env.local` with `NEXT_PUBLIC_API_URL=http://host:port`.

Never commit `.env`; only `.env.example` with blank Cloudinary values belongs in Git. Rotate any secret that was ever exposed.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start Postgres, Redis, API, worker, and web together |
| `pnpm dev:api` / `pnpm dev:worker` / `pnpm dev:web` | Run one process |
| `pnpm dev:infra` | Start Postgres and Redis containers only |
| `pnpm test` | API Jest suite |
| `pnpm build:api` / `pnpm build:web` | Production builds |
| `pnpm db:generate` | Generate a Drizzle migration after editing `api/src/db/schema.ts` |
| `pnpm db:migrate` | Apply migrations |
| `pnpm db:seed` | Reset demo accounts and zones |
| `docker compose ps` | Service status |
| `docker compose logs -f api worker` | Follow Docker backend logs |
| `docker compose exec postgres psql -U carry -d carryme` | Open the database |
| `docker compose exec redis redis-cli` | Inspect Redis |
| `docker compose down` | Stop containers, keep data |
| `docker compose down -v` | Stop containers and delete the Postgres volume |

Useful Redis inspection:

```bash
docker compose exec redis redis-cli --scan --pattern 'bull:parcel-intake:*'
docker compose exec redis redis-cli ZCARD bull:parcel-intake:delayed
docker compose exec redis redis-cli LLEN admin:rider-declines
```

## Tests

```bash
pnpm test
```

The API Jest suite has 86 tests across 6 suites:

- `parcel-policy.spec.ts` — ABAC matrix for read, approve, assign (cross-zone allowed, reassign only from `APPROVED`), rider transitions, final-state locks, scope helper.
- `assignment-flow.spec.ts` — offer/accept/decline/timeout lifecycle and rider isolation.
- `rider-visibility.spec.ts` — riders see only their own assigned parcels.
- `earnings.spec.ts` — ৳40 base, ৳45 after 10 deliveries/day tier math.
- `areas.spec.ts` — delivery-area keyword rules.
- `attachment-rules.spec.ts` — attachment count and type limits.

Queue, scheduler, cron, cache, and quota behavior is documented in [`CONCEPTS.md`](CONCEPTS.md).

## API overview

Base URL `http://localhost:3001`. Authenticated routes use `Authorization: Bearer <token>` from `POST /auth/login`.

| Method | Path | Access |
| --- | --- | --- |
| `POST` | `/auth/login` | Public |
| `GET` | `/zones` | Any signed-in user |
| `POST` | `/zones` | Admin |
| `GET` | `/users/me` | Any signed-in user |
| `PATCH` | `/users/me` | Any signed-in user (role-specific fields) |
| `POST` | `/users/me/password` | Any signed-in user, current password required |
| `POST` | `/users/me/avatar` | Any signed-in user |
| `GET` | `/users` | Admin |
| `POST` | `/users` | Admin |
| `POST` | `/parcels/bulk` | Merchant; JSON or multipart with `row-<index>-INVOICE` / `row-<index>-NOTE` files |
| `GET` | `/parcels` | Scoped to the caller |
| `GET` | `/parcels/:id` | Scoped to the caller |
| `GET` | `/parcels/:id/events` | Scoped to the caller |
| `GET` | `/parcels/:id/attachments` | Scoped to the caller |
| `POST` | `/parcels/:id/attachments` | Merchant, own parcel, `PENDING` |
| `DELETE` | `/parcels/:id/attachments/:attachmentId` | Merchant, own parcel, `PENDING` |
| `PATCH` | `/parcels/:id` | Merchant, own parcel, `PENDING` |
| `POST` | `/parcels/:id/cancel` | Merchant, own parcel, `PENDING` |
| `POST` | `/parcels/:id/approve` | Admin, `PENDING` parcel |
| `POST` | `/parcels/:id/assign` | Admin, any rider, `APPROVED` only; cross-zone after confirmation |
| `POST` | `/parcels/:id/accept` | Offered rider, `ASSIGNED` |
| `POST` | `/parcels/:id/decline` | Offered rider, `ASSIGNED`, preset reason |
| `POST` | `/parcels/:id/status` | Assigned rider, legal transition |
| `GET` | `/reports/daily` | Merchant (own) or admin |
| `GET` | `/reports/analytics?days=30` | Merchant (own) or admin |
| `GET` | `/reports/rider-earnings?days=30` | Rider |
| `GET` | `/reports/export-quota` | Merchant (own) or admin |
| `POST` | `/reports/export-quota` | Reserve one analytics export |
| `DELETE` | `/reports/export-quota/:id` | Release a failed export |
| `GET` | `/admin/intake/queued` | Admin; waiting and delayed intake jobs |
| `GET` | `/admin/intake/failed` | Admin |
| `GET` | `/admin/rider-declines` | Admin |
| `DELETE` | `/admin/rider-declines` | Admin |
| `GET` | `/track/:trackingNo` | Public |

Example login:

```bash
curl -s -X POST http://localhost:3001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@carryme.test","password":"1234"}'
```

## Reset local state

Reset business data while keeping schema and migration history:

```bash
docker compose exec postgres psql -U carry -d carryme \
  -c "TRUNCATE parcel_attachments, report_exports, parcel_events, parcels, merchant_daily_summaries, users, zones CASCADE;"
pnpm db:seed
```

Clear Redis queues, cache, locks, and notices (only while debugging):

```bash
docker compose exec redis redis-cli FLUSHALL
```

Full container and volume reset:

```bash
docker compose down -v
docker compose up --build -d
docker compose exec api pnpm db:seed
```

## Scaling workers

The worker is stateless and safe to scale. BullMQ distributes intake and scheduler jobs, and cron sweeps are protected by a Redis lock so only one replica runs each sweep.

```bash
docker compose up -d --scale worker=2
docker compose logs -f worker
```

Keep the API at one replica with the fixed host port `3001`.

## Troubleshooting

- **Bulk upload returns `queued`, but no parcel appears.** Wait for `releaseAt` (up to `INTAKE_WINDOW_MINUTES`); the admin board shows it under **Arriving soon**. Confirm the worker is running.
- **Rider sees no parcels.** Riders see only offers assigned to them; `PENDING` and approved-unassigned parcels are invisible. Admin must approve, then assign the rider.
- **Assign button missing.** A parcel must be `APPROVED` first. While `ASSIGNED`, **Reassign** stays disabled until the rider declines or the 15-minute offer expires.
- **Assign returns 403/409.** Only admin can assign, only from `APPROVED`; an active offer rejects reassignment with `409`.
- **Only some riders can be picked first.** Same-zone riders are listed first; cross-zone riders are available after the `Assign anyway` confirmation.
- **`ECONNREFUSED` on port 5434 or 6381.** Start `postgres` and `redis`; check `.env` uses host ports.
- **`relation ... does not exist`.** Run `pnpm db:migrate` or restart the API container, which migrates on startup.
- **`429 Too many tracking lookups`.** Public tracking allows 20 requests per minute per IP. Wait a minute or delete `ratelimit:track:*` keys in Redis.
- **PDF export opens a blank tab.** Allow popups for `localhost:3000`; print dialog → Save as PDF.
- **Analytics export returns 429.** Merchant used all 3 analytics exports in the rolling 24 hours; the page shows the reset time.
- **Attachment upload fails with a configuration message.** Add Cloudinary keys to root `.env` and restart the API.
- **Area is rejected.** Pick a keyword suggested for the selected zone; cross-zone areas are rejected.
- **Docker env var change ignored.** `docker compose restart` does not re-read `.env`; run `docker compose up -d --force-recreate api worker`.
