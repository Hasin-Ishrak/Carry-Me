# Carry Me

Carry Me is a courier dispatch demo. Merchants upload parcels in bulk, an admin assigns riders by zone, riders move parcels through a status workflow, and anyone can track a parcel with a tracking number.

The repo is a pnpm workspace with two packages (`api` and `web`). The API package also contains the worker entrypoint:

| Part | Stack | Location |
| --- | --- | --- |
| API | NestJS, Drizzle ORM, PostgreSQL, BullMQ | `api/` |
| Worker | Same codebase, no HTTP; queue consumers and cron | `api/src/worker.ts` |
| Web | Next.js App Router, TypeScript, Tailwind, shadcn/ui | `web/` |

Business data lives in PostgreSQL. Redis carries queues, the tracking cache, rate-limit counters, and cron locks.

## Prerequisites

- Node.js 24
- pnpm 12 (the repo pins `pnpm@12.21.0`; `corepack enable` is enough)
- Docker Desktop or Docker Engine with Compose v2
- Free host ports: `5434` (Postgres), `6381` (Redis), `3001` (API), `3000` (web)

## One-command local development

From the repository root:

```bash
pnpm install
pnpm dev
```

`pnpm dev` creates `.env` when missing, starts Postgres and Redis in Docker, waits for both to become healthy, applies migrations, seeds demo accounts only when the database has no users, and starts the API, worker, and web app together. Press `Ctrl+C` once to stop all three.

Open `http://localhost:3000`.

The script stops any Docker `api` and `worker` containers first, because the local API and worker need ports `3001` and the Redis queues. Keep Docker Desktop running.

## Setup

If you prefer manual setup:

```bash
cp .env.example .env
pnpm install
```

On PowerShell, use `Copy-Item .env.example .env`.

The default `.env` points the API at the Docker-published ports:

```dotenv
DATABASE_URL=postgresql://carry:carry@localhost:5434/carryme
REDIS_URL=redis://localhost:6381
```

## Four Docker services

`docker-compose.yml` defines exactly four services:

| Service | Host port | Purpose |
| --- | --- | --- |
| `postgres` | `5434` | Database |
| `redis` | `6381` | Queues, cache, rate limits, locks |
| `api` | `3001` | HTTP API; runs migrations before starting |
| `worker` | none | Intake/scheduler consumers and cron jobs |

The web app is intentionally not a fifth service. The original brief required exactly four compose services, so Next.js runs on the host at `http://localhost:3000` and calls the API at `http://localhost:3001`. The API already allows CORS from `localhost:3000`. This also keeps web hot reload fast.

## Option A: Docker for the backend

```bash
docker compose up --build -d
docker compose exec api pnpm db:seed
pnpm dev:web
```

- API: `http://localhost:3001`
- Web: `http://localhost:3000`
- The API container runs `pnpm db:migrate` automatically before `node dist/main.js`.
- The worker container starts with the API and processes intake and scheduled jobs.

Seed is idempotent; running it again resets the seeded passwords and profile fields. If the seed runs before migrations have finished, wait for `Carry Me API listening` in `docker compose logs api`, then rerun the seed.

## Option B: Local API and worker manually

Use Docker only for the stateful services:

```bash
docker compose up -d postgres redis
pnpm db:migrate
pnpm db:seed
```

Then run each process in its own terminal:

```bash
pnpm dev:api      # terminal 1, http://localhost:3001
pnpm dev:worker   # terminal 2, queue consumers + cron
pnpm dev:web      # terminal 3, http://localhost:3000
```

The worker is not optional: bulk uploads are queued by the API and only become parcels when the worker consumes them. If `db:migrate` races Postgres startup, wait until `docker compose ps` reports `postgres` and `redis` as healthy, then rerun it.

### Web app

Open `http://localhost:3000` and sign in with any seed account. The app sends admins to `/admin`, merchants to `/merchant`, and riders to `/rider`. Public tracking is at `/track/<trackingNo>` and needs no login.

## Merchant and rider self-service

Every signed-in account has a **Profile** page in the sidebar (`/profile`).

- Merchants edit name, phone, business/institution name, business type, business details, avatar, and password. Password changes require the current password.
- Riders edit name, phone, avatar, and delivery region (Dhaka North / Dhaka South). Changing region never hides parcels already assigned to them.
- Admins edit name, phone, avatar, and password.

Merchant booking accepts a keyword-only delivery area filtered by zone. The API rejects an area that does not belong to the selected zone. Available keywords live in `api/src/common/areas.ts` and mirror in `web/lib/areas.ts`.

A merchant can edit receiver details, area, payment type, COD amount, and attachments only while the parcel is `PENDING`. The edit locks at admin approval.

## Invoice and note attachments

A parcel can hold **two images** or **one image and one PDF**. Two PDFs, more than two files, unsupported types, images over 5 MB, and PDFs over 10 MB are rejected.

Uploads use signed Cloudinary calls from the API. The API streams the file to Cloudinary, stores the metadata row as `QUEUED`, and enqueues a `parcel-attachment` job. The worker marks it `READY` or `FAILED` with a visible reason. File bytes never travel through Redis. Bulk bookings can attach files in the same multipart request.

Set Cloudinary values in the server `.env` (never in web code or git):

```dotenv
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLOUDINARY_UPLOAD_PRESET=Carry me
```

Without these keys, the rest of the app still works and upload endpoints return a clear configuration error.

## Analytics and export limits

`/merchant/analytics` shows orders, delivered vs failed, COD/revenue trend, status mix, top delivery areas, and prepaid vs COD for the last 7, 30, or 90 days.

The analytics PDF uses browser print-to-PDF. Each merchant gets **3 analytics exports per rolling 24 hours**; the page shows the remaining count and reset time, and the server enforces the limit with a per-merchant row lock. Daily summary PDFs stay unlimited.

## Share a tracking link

Every parcel detail sheet includes a QR code and copyable link for `/track/<trackingNo>`. The tracking number is the biller ID. The public page shows no operator sign-in link, and older completed timeline steps fade while the latest step stays prominent.

## Admin register

The admin board has three tabs: **Active** (pending, approved, waiting for rider, ready for pickup, out for delivery), **Successful** (delivered, faded), and **Exceptions** (failed, returned, cancelled, signal tinted). In Active, unapproved rows and rows created in the last two hours get subtle tints and left borders; unassigned rows sort first.

The next step sits inside the **Rider assignment** cell. A `PENDING` parcel shows `Unassigned` / `Approve first` with an **Approve** button below; the Actions column holds only **View**. After approval, the same cell shows `Awaiting rider` with **Assign rider** (`Reassign` when `ASSIGNED`).

The board refreshes itself every 10 seconds and again when the tab regains focus, and shows how long ago it last synced. A manual **Refresh board** button stays available. While any dialog is open the polling pauses, so a rider picker never moves under the pointer.

Merchant uploads spend `INTAKE_WINDOW_MINUTES` in the BullMQ intake queue before the worker turns them into parcels. The **Arriving soon** strip above the register lists those queued jobs with a live countdown to release, so the gap is visible instead of looking like a lost booking. The strip reads `GET /admin/intake/queued`, which merges the queue's `waiting` and `delayed` jobs.

## Rider assignment offers

Admin approves a `PENDING` parcel first, which leaves it `APPROVED` and awaiting a rider. Then dispatch opens **Assign rider** in the Rider assignment cell and sends the offer. The picker groups riders by their current region and lists the parcel's own region first. The parcel becomes `ASSIGNED`, and only that rider sees the offer. The rider must accept or decline within 15 minutes (`RIDER_RESPONSE_MINUTES`).

Dispatch may assign a rider from another region after a confirmation prompt (`Assign anyway`). The parcel event note records `cross-zone, confirmed by dispatch`, and the log line carries `crossZone=true`. A rider who changes region keeps every offer already sent to them; only new assignments use the new region.

- Accept: `ASSIGNED → PICKED_UP`, shown as "Ready for pickup". The rider then marks out for delivery.
- Decline: parcel returns to `APPROVED`, the rider is cleared, and the timeout job is removed.
- No answer: the scheduler auto-declines with the same result.
- Every decline is pushed to Redis under `admin:rider-declines`. The admin board polls it and shows a banner with the waybill, rider, and reason.

Offers appear on the rider page within 10 seconds through polling, with Accept / Decline controls. A cross-zone offer also shows the rider's own region with a note to confirm with dispatch. Declines use preset reasons: too many parcels, outside route, off duty, or other with a note.

## Structured logs

Queue, scheduler, cron, Redis cache, rate-limit, upload, and export-quota events log one line with a stable event code and a reason:

```text
[Queue] event=intake.completed code=QUEUE_INTAKE_COMPLETED trackingNo=CL-... parcelId=...
[Cron] event=lock.skipped code=CRON_LOCK_HELD key=cron:stuck-parcels job=mark-stuck-parcels
[Redis] event=cache.hit code=REDIS_CACHE_HIT key=track:CL-...
[Upload] event=attachment.accepted code=UPLOAD_ATTACHMENT_QUEUED parcelId=... kind=INVOICE
[Reports] event=quota.blocked code=REPORT_QUOTA_BLOCKED userId=... used=3
```

Search the API or worker output for `event=` or a `code=` token. Logs never include passwords, receiver PII, or Cloudinary URLs.

`pnpm dev` streams API, worker, and web output in one terminal with `[api]`, `[worker]`, and `[web]` prefixes. In VS Code, run the task **Carry Me: dev** for the same stream in a dedicated terminal panel. Grep for `code=` tokens such as `REDIS_`, `QUEUE_`, and `CRON_` to follow connection, worker, and scheduler lifecycle events.

## Seed credentials

Every seeded account uses the password `Password123!`.

| Role | Email | Zone |
| --- | --- | --- |
| Admin | `admin@carryme.test` | none |
| Merchant | `merchant1@carryme.test` | none |
| Merchant | `merchant2@carryme.test` | none |
| Rider | `rider1@carryme.test` | Dhaka North |
| Rider | `rider2@carryme.test` | Dhaka North |
| Rider | `rider3@carryme.test` | Dhaka South |
| Rider | `rider4@carryme.test` | Dhaka South |

Fixed seed IDs:

- Dhaka North zone: `11111111-1111-4111-8111-111111111111`
- Dhaka South zone: `22222222-2222-4222-8222-222222222222`
- `rider1`: `cccccccc-cccc-4ccc-8ccc-ccccccccccc1`

## Manual flow: upload, assign, deliver, track

The examples use `curl` and shell variables. On PowerShell, use `curl.exe` and PowerShell variables (`$API`, `$MERCHANT`), or run the commands in Git Bash/WSL.

Set the base URL:

```bash
API=http://localhost:3001
```

### 1. Log in as a merchant

```bash
curl -s -X POST "$API/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"merchant1@carryme.test","password":"Password123!"}'
```

Copy `accessToken` from the response:

```bash
MERCHANT=<merchant access token>
```

### 2. Check zones and upload a parcel

Add `"paymentType": "COD"` for cash on delivery, or `"paymentType": "PREPAID"` when the customer already paid. For `PREPAID`, the API stores `codAmount: 0` and the rider never collects money.

```bash
curl -s "$API/zones" -H "Authorization: Bearer $MERCHANT"
```

Upload one parcel to Dhaka North:

```bash
curl -s -X POST "$API/parcels/bulk" \
  -H "Authorization: Bearer $MERCHANT" \
  -H "Content-Type: application/json" \
  -d '{
    "parcels": [
      {
        "zoneId": "11111111-1111-4111-8111-111111111111",
        "receiverName": "Ayesha Rahman",
        "receiverPhone": "+8801700000000",
        "receiverAddress": "House 12, Road 5, Banani",
        "codAmount": 1200,
        "paymentType": "COD"
      }
    ]
  }'
```

The response is immediate. This example is a 10:30:17 local upload in `Asia/Dhaka` (UTC+6):

```json
{ "queued": 1, "releaseAt": "2026-12-11T04:31:00.000Z" }
```

With `INTAKE_WINDOW_MINUTES=1`, `releaseAt` is the next whole minute. The worker inserts the parcel at that time, not before. Wait until `releaseAt`, then list parcels:

```bash
curl -s "$API/parcels" -H "Authorization: Bearer $MERCHANT"
```

Copy the parcel `id` and `trackingNo`:

```bash
PARCEL_ID=<parcel id>
TRACKING=<tracking number, e.g. CL-261211-A7K2Q>
```

Tracking numbers use `CL-YYMMDD-XXXXX`, where `YYMMDD` is the local date and `XXXXX` is five random alphanumeric characters.

### 3. Log in as admin, approve the order, and assign a rider

```bash
curl -s -X POST "$API/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@carryme.test","password":"Password123!"}'
```

```bash
ADMIN=<admin access token>
```

Approve the pending order. This moves it from `PENDING` to `APPROVED`; the merchant and public tracker now show "Ready for pickup":

```bash
curl -s -X POST "$API/parcels/$PARCEL_ID/approve" \
  -H "Authorization: Bearer $ADMIN"
```

Find riders if needed:

```bash
curl -s "$API/users" -H "Authorization: Bearer $ADMIN"
```

Assign `rider1` (Dhaka North) to the parcel. A rider cannot pick up a `PENDING` parcel; approval is required first.

```bash
curl -s -X POST "$API/parcels/$PARCEL_ID/assign" \
  -H "Authorization: Bearer $ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"riderId":"cccccccc-cccc-4ccc-8ccc-ccccccccccc1"}'
```

### 4. Log in as the rider and move the parcel

```bash
curl -s -X POST "$API/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"rider1@carryme.test","password":"Password123!"}'
```

```bash
RIDER=<rider access token>
```

Status changes must follow the workflow:

```bash
# APPROVED -> PICKED_UP
curl -s -X POST "$API/parcels/$PARCEL_ID/status" \
  -H "Authorization: Bearer $RIDER" \
  -H "Content-Type: application/json" \
  -d '{"status":"PICKED_UP"}'

# PICKED_UP -> OUT_FOR_DELIVERY
curl -s -X POST "$API/parcels/$PARCEL_ID/status" \
  -H "Authorization: Bearer $RIDER" \
  -H "Content-Type: application/json" \
  -d '{"status":"OUT_FOR_DELIVERY"}'

# OUT_FOR_DELIVERY -> DELIVERED
curl -s -X POST "$API/parcels/$PARCEL_ID/status" \
  -H "Authorization: Bearer $RIDER" \
  -H "Content-Type: application/json" \
  -d '{"status":"DELIVERED","note":"Handed to receiver"}'
```

From `OUT_FOR_DELIVERY`, a rider may also mark the parcel `FAILED`. A failure reason is required:

```bash
curl -s -X POST "$API/parcels/$PARCEL_ID/status" \
  -H "Authorization: Bearer $RIDER" \
  -H "Content-Type: application/json" \
  -d '{"status":"FAILED","reasonCode":"RECEIVER_UNAVAILABLE","note":"Nobody answered"}'
```

Valid reasons: `RECEIVER_UNAVAILABLE`, `WRONG_ADDRESS`, `REFUSED`, `PAYMENT_ISSUE`, `OTHER`. The scheduler retries a first failure on the next day at 10:00 local time; a second failure is auto-returned.

See the event history:

```bash
curl -s "$API/parcels/$PARCEL_ID/events" -H "Authorization: Bearer $MERCHANT"
```

### 5. Track publicly

No token is required:

```bash
curl -s "$API/track/$TRACKING"
```

Or open the web page:

```text
http://localhost:3000/track/<trackingNo>
```

Public tracking returns the current status and the timeline. It is cached in Redis for 60 seconds and rate-limited to 20 requests per minute per IP.

## API surface

| Method | Path | Access |
| --- | --- | --- |
| `POST` | `/auth/login` | Public |
| `GET` | `/zones` | Any authenticated user |
| `POST` | `/zones` | Admin |
| `GET` | `/users/me` | Any authenticated user |
| `PATCH` | `/users/me` | Any authenticated user (role-specific fields) |
| `POST` | `/users/me/password` | Any authenticated user, current password required |
| `POST` | `/users/me/avatar` | Any authenticated user |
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
| `POST` | `/parcels/:id/assign` | Admin, any rider, `APPROVED` or re-offer `ASSIGNED`; cross-zone after confirmation |
| `POST` | `/parcels/:id/accept` | Offered rider, `ASSIGNED` |
| `POST` | `/parcels/:id/decline` | Offered rider, `ASSIGNED`, preset reason |
| `POST` | `/parcels/:id/status` | Assigned rider, legal transition |
| `GET` | `/reports/daily` | Merchant (own) or admin |
| `GET` | `/reports/analytics?days=30` | Merchant (own) or admin |
| `GET` | `/reports/export-quota` | Merchant (own) or admin |
| `POST` | `/reports/export-quota` | Reserve one analytics export |
| `DELETE` | `/reports/export-quota/:id` | Release a failed export |
| `GET` | `/admin/intake/queued` | Admin; waiting and delayed intake jobs |
| `GET` | `/admin/intake/failed` | Admin |
| `GET` | `/admin/rider-declines` | Admin |
| `DELETE` | `/admin/rider-declines` | Admin |
| `GET` | `/track/:trackingNo` | Public |

## Tests

The API Jest suite covers the ABAC policy, rider visibility regression (`rider-visibility.spec.ts`), the assignment lifecycle (`assignment-flow.spec.ts`), delivery-area keywords, and attachment rules: 78 tests across five suites.

```bash
pnpm test
```

Queue, scheduler, cron, upload, and quota behaviour is documented with manual verification steps in `CONCEPTS.md`.

## Scaling workers

The worker is stateless and safe to scale; BullMQ distributes intake and scheduler jobs between consumers. The cron jobs are protected by a Redis lock, so only one replica runs each scheduled sweep.

With Docker:

```bash
docker compose up -d --scale worker=2
docker compose logs -f worker
```

At the next 15-minute boundary, usually one worker logs that it did the work and the other logs that it skipped a held lock (`Skipping cron:stuck-parcels: lock held`). If the winner finishes before the other timer fires, both may run; the work is idempotent, so the result is still correct.

Scale back with:

```bash
docker compose up -d --scale worker=1
```

Locally, start `pnpm dev:worker` in two terminals against the same Redis.

Keep the API at one replica in this setup: it publishes a fixed host port (`3001`). Scaling the API needs a reverse proxy and a compose change that removes the fixed port mapping.

## Reset the database

Full reset, including the Postgres volume:

```bash
docker compose down -v
docker compose up --build -d
docker compose exec api pnpm db:seed
```

Wait for the API to finish its startup migrations before the seed, as in the first Docker setup.

Reset only business data, keeping the schema and migration history:

```bash
docker compose exec postgres psql -U carry -d carryme \
  -c "TRUNCATE parcel_attachments, report_exports, parcel_events, parcels, merchant_daily_summaries, users, zones CASCADE;"
pnpm db:seed
```

Clear Redis (queues, cache, rate-limit counters, locks):

```bash
docker compose exec redis redis-cli FLUSHALL
```

`FLUSHALL` deletes queued jobs, so only do it while debugging.

## Useful commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start Postgres, Redis, API, worker, and web together |
| `pnpm dev:docker` | Start the full backend in Docker and web on the host |
| `docker compose ps` | Service status |
| `docker compose logs -f api worker` | Follow backend logs |
| `docker compose restart worker` | Restart queue/cron consumers |
| `docker compose exec postgres psql -U carry -d carryme` | Open the database |
| `docker compose exec redis redis-cli` | Inspect Redis |
| `pnpm db:generate` | Generate a migration after editing `api/src/db/schema.ts` |
| `pnpm db:migrate` | Apply migrations to the local database |
| `pnpm db:seed` | Re-run the seed |
| `pnpm build:api` / `pnpm build:web` | Production builds |
| `docker compose down` | Stop containers, keep data |
| `docker compose down -v` | Stop containers and delete the Postgres volume |

`docker compose restart` does not re-read `.env`. After changing an environment variable, use `docker compose up -d --force-recreate api worker`.

## Configuration

For local runs, the API loads the root `.env` file. Docker Compose also reads it, then overrides `DATABASE_URL` and `REDIS_URL` to use the service names inside the network.

| Variable | Default | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://carry:carry@localhost:5434/carryme` | PostgreSQL connection |
| `REDIS_URL` | `redis://localhost:6381` | Redis connection |
| `JWT_SECRET` | local development value | Token signing secret |
| `TZ` | `Asia/Dhaka` | Timezone for tracking dates, cron, retries |
| `INTAKE_WINDOW_MINUTES` | `10` (`.env.example` uses `1` for development) | Delay before bulk-uploaded parcels are created |
| `PICKUP_TIMEOUT_HOURS` | `48` | Auto-cancel a still-`PENDING` or `APPROVED` parcel after this long |
| `STUCK_HOURS` | `8` | Mark an `OUT_FOR_DELIVERY` parcel delayed after this long |
| `RIDER_RESPONSE_MINUTES` | `15` | Auto-decline a rider offer that gets no answer |
| `PORT` | `3001` | API HTTP port |
| `CLOUDINARY_CLOUD_NAME` | none | Cloudinary cloud for attachments and avatars |
| `CLOUDINARY_API_KEY` | none | Cloudinary API key (server only) |
| `CLOUDINARY_API_SECRET` | none | Cloudinary API secret (server only, never commit) |
| `CLOUDINARY_UPLOAD_PRESET` | `Carry me` | Signed upload preset |

The web app does not read the root `.env`. It defaults to `http://localhost:3001`; to override, create `web/.env.local` with `NEXT_PUBLIC_API_URL=http://host:port`.

## Troubleshooting

- **Bulk upload returns `queued`, but no parcel appears.** Wait for `releaseAt`, and confirm the worker is running (`docker compose logs worker` or the `pnpm dev:worker` terminal).
- **`ECONNREFUSED` on port 5434 or 6381.** Start `postgres` and `redis`, and check that `.env` uses the host ports, not the in-container ports.
- **`relation ... does not exist`.** Run `pnpm db:migrate` (local) or restart the API container, which migrates on startup.
- **`429 Too many tracking lookups`.** The public endpoint allows 20 requests per minute per IP. Wait a minute or delete the `ratelimit:track:*` key in Redis.
- **Assignment is rejected.** The rider must have the same `zoneId` as the parcel. Seed riders are split between Dhaka North and Dhaka South.
- **A parcel is missing or still `PENDING` after upload.** It may be waiting for the next intake boundary, or the worker may not be running. Admin approval is required before a rider can pick it up. A parcel left `PENDING` or `APPROVED` beyond `PICKUP_TIMEOUT_HOURS` is auto-cancelled.
- **Rider sees no collect amount.** The order is prepaid. Prepaid parcels store `0` and show "No collection".
- **PDF button opens a blank tab.** Allow popups for `localhost:3000`; the report uses the browser print dialog, then choose "Save as PDF".
- **Attachment upload fails with a configuration message.** Add the Cloudinary keys to the root `.env` and restart the API.
- **Analytics export returns 429.** The merchant used all 3 analytics exports in the rolling 24-hour window. The page shows the reset time; daily summary PDFs are not limited.
- **Area is rejected.** Pick a keyword suggested for the selected zone. The API rejects cross-zone areas such as Jatrabari in Dhaka North.
