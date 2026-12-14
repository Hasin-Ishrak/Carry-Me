# Concepts

Carry Me is more than CRUD. Five ideas explain why the code is shaped the way it is:

| Concept | In one sentence | Main code |
| --- | --- | --- |
| ABAC | Decisions depend on attributes (owner, zone, status), not only on role | `api/src/policy/parcel-policy.ts` |
| Message queue | The API accepts work quickly; a worker does it reliably later | `api/src/queues/` |
| Scheduler | A one-off "alarm clock" job for a future moment in a parcel's life | `api/src/queues/schedule.worker.ts` |
| Cron jobs | Repeating wall-clock housekeeping inside the worker | `api/src/cron/` |
| Redis | Shared fast storage for queues, cache, rate limits, and locks | `api/src/redis/` |

The short version: Postgres is the source of truth, Redis is the coordination layer, and the worker is the only process that consumes queues and runs cron.

---

## 1. ABAC (attribute-based access control)

### Plain language

RBAC asks: "What is your role?" ABAC asks a richer question: "Who are you, what are you trying to do, and what are the attributes of this record?"

In Carry Me, a role alone is not enough. A merchant may read parcels, but only their own. A rider may change a status, but only on an approved parcel assigned to them. An admin may approve a pending parcel and assign any rider; a rider in another region needs an explicit dispatch confirmation, which is written into the parcel event. And nobody may mutate a parcel that is already `DELIVERED`, `RETURNED`, or `CANCELLED`.

There are two layers:

1. **Coarse role gate.** `@Roles(...)` on a route checks the role before the handler runs (`api/src/common/guards/roles.guard.ts`). For example, only merchants reach `POST /parcels/bulk`.
2. **Fine-grained policy.** `can()` in `api/src/policy/parcel-policy.ts` checks ownership, assignment, status, and the requested action. `scopeFor()` adds a SQL row filter so a merchant's list query only sees their rows.

### Where it lives

- `api/src/policy/parcel-policy.ts` — `can()` and `scopeFor()`.
- `api/src/common/domain.ts` — role list and the legal status transitions.
- `api/src/parcels/parcels.service.ts` — calls `can()` before edits, cancellation, assignment, and status changes; `findReadable()` hides rows outside the caller's scope.
- `api/src/common/guards/roles.guard.ts` — route-level role check.
- `api/src/parcels/parcels.controller.ts` — declares `@Roles('MERCHANT')`, `@Roles('ADMIN')`, and `@Roles('RIDER')`.

The policy is hand-written on purpose. It is a small, testable function, not a policy language or an external authorization service.

### See it by hand

Log in as `merchant1` and create a parcel (see `README.md` for the full flow). For the cross-tenant checks, also log in as `merchant2` and `rider2` and store their tokens as `MERCHANT2` and `RIDER2`. Then:

```bash
# merchant2 reads merchant1's parcel
curl -i "$API/parcels/$PARCEL_ID" -H "Authorization: Bearer $MERCHANT2"
# 404 Not Found: the row is filtered out, not merely forbidden
```

```bash
# merchant1 tries to cancel a parcel that has already been picked up
curl -i -X POST "$API/parcels/$PARCEL_ID/cancel" \
  -H "Authorization: Bearer $MERCHANT"
# 403 Forbidden: owner, but status is no longer PENDING
```

```bash
# admin assigns a South rider to a North parcel on purpose
curl -i -X POST "$API/parcels/$PARCEL_ID/assign" \
  -H "Authorization: Bearer $ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"riderId":"cccccccc-cccc-4ccc-8ccc-ccccccccccc3"}'
# 200 OK: dispatch confirmed the cross-zone warning
# event note: Assignment offered to rider3 (cross-zone, confirmed by dispatch)
```

```bash
# rider2 tries to move rider1's parcel
curl -i -X POST "$API/parcels/$PARCEL_ID/status" \
  -H "Authorization: Bearer $RIDER2" \
  -H "Content-Type: application/json" \
  -d '{"status":"PICKED_UP"}'
# 404 Not Found: the parcel is outside rider2's scope
```

The 404s are deliberate: out-of-scope IDs should not reveal that a record exists. A wrong role on a route (for example, a merchant calling `/assign`) gets a 403 from the role guard instead.

### Automated test

`api/src/policy/parcel-policy.spec.ts` is the ABAC matrix. It covers read access for all three roles, merchant edit/cancel only while `PENDING`, admin approval only while `PENDING`, admin assignment to any rider (same or cross-zone) while `APPROVED` or re-offering an `ASSIGNED` parcel, rider transitions only for assigned parcels after `APPROVED`, the scheduler-only `FAILED -> OUT_FOR_DELIVERY` rule, final-status immutability, and the SQL scope helper.

```bash
pnpm --filter @carry-me/api exec jest parcel-policy
```

---

## 2. Message queue

### Plain language

A queue is a ticket rail. The API writes a ticket ("create this parcel") and returns immediately. A worker takes tickets off the rail and does the database work. If the worker is busy, tickets wait. If a worker crashes mid-ticket, the queue redelivers it.

That gives Carry Me three useful properties:

- **Fast uploads.** A bulk upload of 50 parcels does not wait for 50 inserts.
- **Delayed release.** Intake jobs are not available until the next intake boundary.
- **Retries.** A failed job is retried with exponential backoff.

The important design choice: the HTTP app is only a **producer**. It never inserts intake parcels itself. Consumers live in the worker entrypoint, so scaling or restarting the API does not change how intake works.

### Where it lives

- `api/src/queues/queues.service.ts` — producer; adds intake jobs in bulk with a delay.
- `api/src/queues/queue.constants.ts` — queue names, job names, job IDs, and the `envNumber()` helper.
- `api/src/queues/intake.worker.ts` — consumer; inserts the parcel and its first event in one transaction.
- `api/src/queues/queue-consumers.module.ts` — worker-only wiring for the consumers.
- `api/src/worker.ts` and `api/src/worker.module.ts` — the worker entrypoint; no HTTP controllers.
- `api/src/parcels/parcels.service.ts` — `createBulk()` validates zones, generates tracking numbers, and calls `enqueueIntake()`.

There are two queues:

| Queue | Job | Consumer |
| --- | --- | --- |
| `parcel-intake` | `intake` | `IntakeWorker` |
| `parcel-schedule` | `auto-cancel`, `retry-delivery` | `ScheduleWorker` |

An intake job carries everything needed to create one parcel: tracking number, merchant, zone, receiver fields, payment type, and COD amount. `PREPAID` jobs carry `0`. Its `jobId` is the tracking number itself, and it gets three attempts with exponential backoff starting at two seconds.

### Intake window

`createBulk()` computes the release time with `nextIntakeBoundary(now, INTAKE_WINDOW_MINUTES)`. In development the value is `1`, so a parcel uploaded at `10:30:17` is released at `10:31:00`. The job is added with `delay = releaseAt - now`, so the wait is a delayed queue job, not a polling loop.

The tracking number uses the local date: `CL-YYMMDD-XXXXX`. The random part is five characters from `0-9A-Z`.

### Seeing the intake window

The window is not invisible. `GET /admin/intake/queued` merges the queue's `waiting` and `delayed` jobs into one list: tracking number, receiver, zone, queued time, release time, attempts, and state. The admin board shows that list as **Arriving soon** with a live countdown, then refreshes itself when the countdown reaches zero.

The board also polls the parcel register every 10 seconds and refreshes on window focus, so a released job appears without a manual reload. Polling pauses while a dialog is open.

### Why redelivery is safe

Queues are at-least-once: a job can be delivered more than once. The intake worker guards against duplicates:

```ts
.onConflictDoNothing({ target: parcels.trackingNo })
```

If the same tracking number is inserted twice, the second insert creates no row. The first event is inserted only when a row was actually created. The pickup-timeout timer is scheduled only for that newly created row. This is **idempotency**: doing the same operation twice has the same effect as doing it once.

### See it by hand

1. Confirm `INTAKE_WINDOW_MINUTES=1` in `.env`, start the API and worker, and upload a parcel as in the README.
2. The API response contains `queued` and `releaseAt`.
3. Immediately run `GET /parcels`; the parcel is absent.
4. Wait until `releaseAt` (at most a minute), then run `GET /parcels`; the parcel is present with status `PENDING`.

Inspect the queue in Redis:

```bash
docker compose exec redis redis-cli --scan --pattern 'bull:parcel-intake:*'
docker compose exec redis redis-cli ZCARD bull:parcel-intake:delayed
```

The worker log shows the consumer starting:

```text
Listening on parcel-intake as intake
```

Failed intake jobs can be listed by an admin:

```bash
curl -s "$API/admin/intake/failed" -H "Authorization: Bearer $ADMIN"
```

### Manual verification

There is no automated queue test. Use the steps above to confirm the delayed intake and inspect the queue keys in Redis; an admin can inspect failed jobs at `GET /admin/intake/failed`.

---

## 3. Scheduler

### Plain language

A scheduler is an alarm clock attached to one parcel. Instead of asking "is this parcel late?" every few seconds, Carry Me puts a delayed job in Redis with a fixed release time. When the alarm rings, the worker checks the parcel's **current** state and either acts or does nothing.

This is different from cron. A scheduler job belongs to a specific parcel and normally fires once. Cron is a repeating wall-clock rule for the whole system.

### Where it lives

- `api/src/queues/queues.service.ts` — `schedulePickupTimeout()` and `scheduleRetryDelivery()`.
- `api/src/queues/schedule.worker.ts` — consumes `auto-cancel` and `retry-delivery`.
- `api/src/queues/queue.constants.ts` — fixed job IDs.
- `api/src/parcels/parcel-status.service.ts` — schedules the retry after a failed delivery and auto-returns after the second failure.
- `api/src/common/time.ts` — `hoursFromNow()` and `nextLocalTenAm()`.

### The two scheduled jobs

| Job | Scheduled when | Fires | Guard |
| --- | --- | --- | --- |
| `auto-cancel` | Intake creates a `PENDING` parcel | After `PICKUP_TIMEOUT_HOURS` (default 48) | Only if still `PENDING` or `APPROVED` |
| `retry-delivery` | A delivery attempt is marked `FAILED` | Next local 10:00 (tomorrow) in `TZ` | Only if still `FAILED` |

The fixed job IDs are:

```text
auto-cancel-<parcelId>
retry-delivery-<parcelId>
```

The ID is stable per parcel, so re-adding the same job does not create a second alarm.

### Status guards

A delayed job may become obsolete. A parcel might be delivered before its pickup timeout, or its state might change before the retry fires. Jobs therefore pass `expectedStatus` to `ParcelStatusService.changeStatus()`:

```ts
{ source: 'scheduler', expectedStatuses: ['PENDING', 'APPROVED'] }
{ source: 'scheduler', expectedStatus: 'PENDING' }
{ source: 'scheduler', expectedStatus: 'FAILED' }
```

If the current status no longer matches, the status service returns `null` and the worker logs a skip. No exception, no wrong transition.

There is a second guard for human callers: `FAILED -> OUT_FOR_DELIVERY` is allowed only when `source === 'scheduler'`. A rider cannot manually retry a failed parcel. After a second failure, the post-commit scheduler hook moves it to `RETURNED`.

### See pickup timeout quickly

Lower the timeout in `.env` to something short. For local processes, restart the API and worker. For Docker, recreate the containers so Compose re-reads the env file:

```dotenv
PICKUP_TIMEOUT_HOURS=0.01
```

```bash
docker compose up -d --force-recreate api worker
```

`0.01` hours is 36 seconds. `envNumber()` accepts any positive number.

1. Upload a parcel and wait for the next intake boundary.
2. Wait another ~36 seconds.
3. Fetch the parcel as the merchant or admin.

The parcel is now `CANCELLED`, and its events include:

```text
Auto-cancelled after pickup timeout
```

Restore `PICKUP_TIMEOUT_HOURS=48` afterwards and recreate the containers again. The alarm is computed when the parcel is created, so changing the value later does not move existing alarms.

### See the retry alarm

The retry is scheduled for 10:00 local time on the next day, so waiting for it end-to-end is slow. To see that it was scheduled:

1. Assign a parcel to a rider and move it to `OUT_FOR_DELIVERY`.
2. As the rider, mark it `FAILED`.
3. Watch the API log for a line like `Retry delivery for <id> scheduled at ...` (the rider's request schedules the job).
4. Inspect the delayed set:

```bash
docker compose exec redis redis-cli ZRANGE bull:parcel-schedule:delayed 0 -1 WITHSCORES
```

The members are job IDs and the scores are release timestamps. The `retry-delivery` job remains there until its release time.

When a parcel is delivered before its timeout, the auto-cancel job still fires later, but the `expectedStatuses: ['PENDING', 'APPROVED']` guard turns it into a no-op.

### Manual verification

There is no automated scheduler test. Use the pickup-timeout and retry steps above to confirm both alarms; a stale alarm appears as a skipped log entry.

---

## 4. Cron jobs

### Plain language

Cron is a repeating wall-clock rule: "every 15 minutes" or "every day at 23:55". Unlike a scheduler job, it is not tied to one parcel. It sweeps the whole database.

Carry Me has three cron jobs, and all run **only in the worker**. The HTTP API never imports `ScheduleModule`, so restarting or scaling the API cannot accidentally run housekeeping twice.

### Where it lives

- `api/src/cron/cron.service.ts` — the two `@Cron` methods and the Redis lock helper.
- `api/src/cron/cron.module.ts` — imports `ScheduleModule.forRoot()`.
- `api/src/worker.module.ts` — the only module that imports `CronModule`.

### The jobs

| Method | Schedule | Lock key / TTL | Work |
| --- | --- | --- | --- |
| `markStuckParcels()` | `*/15 * * * *` (minutes 0, 15, 30, 45) | `cron:stuck-parcels`, 14 min | Set `isDelayed = true` on `OUT_FOR_DELIVERY` parcels older than `STUCK_HOURS` |
| `closeDailySummaries()` | `55 23 * * *` in `TZ` | `cron:daily-summaries`, 10 min | Snapshot each merchant's orders, delivered/failed, COD, revenue and top zone for the local day |
| `finalizePreviousDay()` | `5 0 * * *` in `TZ` | `cron:daily-summaries-final`, 10 min | Rewrite the previous local day after midnight so the 23:55–midnight gap is included |

The delivered and failed counters come from the day's `parcel_events`. Orders, prepaid count and top zone come from parcels created that local day. COD is summed only for delivered COD parcels. Prepaid parcels store `0`, so revenue mirrors cash collected and prepaid sales are shown as a count only.

The 14-minute lock TTL for a 15-minute job covers normal runs. If a run somehow exceeded it, another replica could acquire the lock; the SQL is idempotent, so a repeated sweep remains safe.

### The Redis lock

Every worker's cron scheduler fires at the same wall-clock time. To ensure only one replica does the work:

```ts
SET key token PX ttl NX
```

`NX` means "only if the key does not exist". The winner gets `"OK"` and runs the job. Every other worker gets `null` and logs `Skipping cron:...: lock held`.

Release is a compare-and-delete Lua script: it deletes the key only if its value is still this worker's random token. That prevents a slow worker from deleting a lock that has since expired and been acquired by someone else.

If the whole job throws, the error is logged and the lock is still released in `finally`.

### Idempotency inside cron

- `markStuckParcels()` only updates rows where `is_delayed = false`, so repeated runs do not inflate anything.
- `closeDailySummaries()` uses `ON CONFLICT (merchant_id, date) DO UPDATE`, so re-running the close for the same day overwrites the totals instead of creating duplicates.

### See the lock with two workers

```bash
docker compose up -d --scale worker=2
docker compose logs -f worker
```

Wait for the next 15-minute boundary. Usually one worker performs the sweep and the other skips:

```text
worker-1  | Marked 0 parcel(s) delayed
worker-2  | Skipping cron:stuck-parcels: lock held
```

The order of the lines depends on which replica wins. If the winner finishes and releases the lock before the other replica's timer fires, both may run; the SQL is idempotent, so the outcome is the same. Scale back down with:

```bash
docker compose up -d --scale worker=1
```

You can also inspect the lock while a job is running:

```bash
docker compose exec redis redis-cli --scan --pattern 'cron:*'
docker compose exec redis redis-cli TTL cron:stuck-parcels
```

### See the stuck-parcel sweep

Create a parcel and move it to `OUT_FOR_DELIVERY`. Then age it past `STUCK_HOURS`:

```bash
docker compose exec postgres psql -U carry -d carryme -c \
  "UPDATE parcels
   SET updated_at = now() - interval '9 hours', is_delayed = false
   WHERE id = '$PARCEL_ID';"
```

With the default `STUCK_HOURS=8`, the next 15-minute tick marks it delayed. `GET /parcels` then shows `isDelayed: true`.

For a faster experiment, set `STUCK_HOURS=0.001` (about 3.6 seconds) in `.env`, recreate the workers with `docker compose up -d --force-recreate worker`, then age the row by a few seconds. The cron interval itself is still 15 minutes.

### See the daily close

The daily close runs at 23:55 in `TZ` (Asia/Dhaka by default). End-to-end, run the stack near that time. For a quick demonstration, temporarily set `TZ` to a zone where the local time is 23:54, recreate the worker with `docker compose up -d --force-recreate worker`, and watch the log. The summaries are then visible to merchants and admins:

```bash
curl -s "$API/reports/daily" -H "Authorization: Bearer $MERCHANT"
```

Do not leave a temporary `TZ` on a shared database; dates and tracking numbers follow it too.

### Manual verification

There is no automated cron test. The two-worker check above is the end-to-end proof that the lock works across processes.

---

## 5. Redis

### Plain language

Redis is a shared, in-memory key-value store. Think of it as a whiteboard in the back office: everyone can read and write it quickly, but it is not the permanent ledger. Postgres remains the source of truth.

Carry Me uses Redis for four things:

1. **Queue storage** for BullMQ.
2. **A 60-second public tracking cache** to keep the public endpoint cheap.
3. **A fixed-window rate limiter** for public tracking.
4. **Distributed cron locks** so scaled workers do not duplicate housekeeping.

### Where it lives

- `api/src/redis/redis.service.ts` — one shared `ioredis` client, plus `createBullConnection()` for BullMQ (`maxRetriesPerRequest: null`).
- `api/src/redis/redis.module.ts` — global module.
- `api/src/track/track.service.ts` — tracking cache read/write.
- `api/src/parcels/parcel-status.service.ts` — deletes the tracking cache key after a committed status change.
- `api/src/common/guards/rate-limit.guard.ts` — `INCR` + first `EXPIRE` fixed-window limiter.
- `api/src/cron/cron.service.ts` — `SET NX PX` lock and Lua release.

### Keys at a glance

| Key | Type | TTL | Purpose |
| --- | --- | --- | --- |
| `track:<trackingNo>` | string (JSON) | 60 s | Public tracking payload |
| `ratelimit:track:<ip>` | string (counter) | 60 s | 20 requests/minute per IP |
| `cron:stuck-parcels` | string (token) | 14 min | Cron lock |
| `cron:daily-summaries` | string (token) | 10 min | Cron lock |
| `cron:daily-summaries-final` | string (token) | 10 min | Previous-day finalize lock |
| `bull:*` | mixed | managed by BullMQ | Queues, delayed jobs, retries |

### Tracking cache

`TrackService.track()` checks `track:<trackingNo>` first. A miss queries Postgres for the parcel and its events, builds a payload with both `timeline` and `events`, then writes it with `EX 60`. Redis failures are logged and ignored: tracking still works from Postgres.

The public payload includes status, event note, and structured `reasonCode` for a failed attempt. It never includes receiver name, phone, address, merchant identity, or COD amount.

When `ParcelStatusService` commits a status change, it deletes the key. The next public request repopulates it. This is cache invalidation at the moment the underlying data changes, rather than waiting for the TTL.

### Rate limit

The guard runs before the controller, so even a cache hit counts. The algorithm is a handwritten fixed window:

```text
INCR ratelimit:track:<ip>
if the counter is 1, EXPIRE 60
if the counter is over 20, return 429
```

It is deliberately simple. A Redis outage fails open: the error is logged and the request is allowed, because tracking should not go down just because the cache layer is unavailable.

### See the cache

```bash
curl -s "$API/track/$TRACKING" > /dev/null
docker compose exec redis redis-cli TTL track:$TRACKING
docker compose exec redis redis-cli GET track:$TRACKING
```

The TTL is close to 60. Now change the parcel status as the assigned rider, then check immediately:

```bash
docker compose exec redis redis-cli EXISTS track:$TRACKING   # 0 after the change
```

The next public request recreates it with a fresh TTL.

### See the rate limit

In a fresh minute, request the same tracking number 21 times:

```bash
for i in $(seq 1 21); do
  curl -s -o /dev/null -w "%{http_code}\n" "$API/track/$TRACKING"
done
```

The first 20 return `200`; the 21st returns `429`. To reset early, find and delete the counter key:

```bash
docker compose exec redis redis-cli --scan --pattern 'ratelimit:track:*'
docker compose exec redis redis-cli DEL "ratelimit:track:<ip>"
```

The key uses the API's view of the client IP, which may be `::1`, `127.0.0.1`, or a Docker bridge address depending on how the request reaches the container.

### See the queue and lock keys

```bash
docker compose exec redis redis-cli --scan --pattern 'bull:*'
docker compose exec redis redis-cli --scan --pattern 'cron:*'
```

### Connection logs

`RedisService` logs `connect`, `ready`, `close`, `reconnecting`, and `error` events for the shared client and every BullMQ connection. `pnpm dev` (or the VS Code task **Carry Me: dev**) prints `[api]` and `[worker]` lines in one terminal. Grep for `code=REDIS_` to see connection lifecycle; credentials and URLs are never logged.

### Manual verification

There is no automated test for the cache or the rate limiter. Use the cache, rate-limit, and key-inspection steps above to confirm both behaviours.

---

## 6. Attachments and Cloudinary

The API is the only holder of the Cloudinary secret. A merchant upload never streams file bytes through Redis.

1. The controller receives one multipart file (or a bulk request with `row-<index>-INVOICE` / `row-<index>-NOTE` fields).
2. `attachment-rules.ts` enforces the shape: at most two files, at most one PDF, images up to 5 MB and PDFs up to 10 MB.
3. `CloudinaryService` streams the buffer to Cloudinary with the server-side key and secret.
4. For an existing parcel, the API inserts a `parcel_attachments` row as `QUEUED` and enqueues `parcel-attachment` with only the row id and parcel id.
5. `AttachmentWorker` marks the row `READY`, or `FAILED` with a reason after the retries are exhausted.
6. Bulk bookings carry attachment metadata inside the intake job; the intake worker inserts the rows and the parcel in one transaction.

If the queue hand-off fails after a successful upload, the API marks the row failed and deletes the Cloudinary asset. If a bulk upload fails partway, every asset already uploaded in that request is deleted. The UI polls queued rows every three seconds.

## 7. Analytics export quota

`report_exports` stores one row per reserved analytics export. `POST /reports/export-quota` runs in a transaction that first takes `SELECT ... FOR UPDATE` on the merchant's `users` row, then counts the last 24 hours. Two rapid clicks cannot both pass the check. The client reserves before opening the print window and releases the reservation if the popup is blocked, so a failed export never consumes quota. Daily summary PDFs are not counted.

## 8. Delivery areas

`api/src/common/areas.ts` holds keyword-only lists for Dhaka North and Dhaka South. The API canonicalises a submitted area and rejects a keyword that belongs to the other zone. The web mirrors the same lists in `web/lib/areas.ts` for suggestions only; the server is authoritative. Parcels created before this feature keep `area = null`.

## 9. Structured logs

`api/src/common/log.ts` formats one line per event:

```text
[scope] event=<what happened> code=<STABLE_CODE> key=value reason="..."
```

Every queue add/start/complete/fail/retry, scheduler fire/skip, cron lock/run, Redis cache hit/miss/set, rate-limit window/block, upload stage, and quota reserve/release/block emits one line. Values are stripped of newlines and capped, and logs never include passwords, receiver PII, or Cloudinary URLs. Grep for `code=` or `event=` when debugging.

## 10. Rider assignment offers

Approval and assignment are separate decisions.

1. Admin approves: `PENDING → APPROVED`. No rider yet. On the admin board the **Approve** button sits inside the **Rider assignment** cell, below the `Unassigned` / `Approve first` hint; the Actions column holds only **View**.
2. Admin assigns a rider: `APPROVED → ASSIGNED`, `riderId` is set, an `ASSIGNED` event is written, and a delayed `rider-response-<parcelId>` job starts a 15-minute window. The same cell now shows `Awaiting rider` with **Assign rider** (or `Reassign` for `ASSIGNED`). Same-zone riders are listed first; a cross-zone rider is allowed after the admin confirms the warning, and the event note records `cross-zone, confirmed by dispatch`.
3. Rider accepts: `ASSIGNED → PICKED_UP` (Ready for pickup), timeout job removed.
4. Rider declines: `ASSIGNED → APPROVED` with `riderId = NULL` in the same locked transaction, timeout job removed, and a Redis notice is pushed.
5. No response: the scheduler performs the same decline with the source `scheduler` and logs `RIDER_OFFER_TIMEOUT`.

Only the offered rider is inside the row scope, so no other rider can read or answer it. Generic status requests cannot move `APPROVED → PICKED_UP`; acceptance is a dedicated endpoint.

Admin notices live in the Redis list `admin:rider-declines` (100 entries, 7-day TTL) and are read by `GET /admin/rider-declines`. The board polls every 12 seconds. This is deliberately not a durable table: it is an attention queue, while the parcel events table keeps the permanent audit trail.

## Cross-cutting correctness

Four mechanisms keep the asynchronous parts from producing bad data:

| Mechanism | Where | What it prevents |
| --- | --- | --- |
| Fixed job IDs (`trackingNo`, `auto-cancel-<parcelId>`, `retry-delivery-<parcelId>`) | `api/src/queues/queue.constants.ts` | Duplicate alarms for the same parcel |
| `expectedStatus` guard | `api/src/parcels/parcel-status.service.ts` and scheduled workers | A stale delayed job overwriting a newer state |
| `ON CONFLICT` | Intake insert and daily-summary upsert | Duplicate rows after at-least-once delivery or repeated cron runs |
| Transactional status service | `ParcelStatusService.changeStatus()` | Status update and event row diverging |

`ParcelStatusService.changeStatus()` is the single write path for status changes. Inside one transaction it:

1. Locks the parcel row with `SELECT ... FOR UPDATE`.
2. Rejects a mismatched `expectedStatus` as a no-op.
3. Rejects final-status changes and illegal transitions.
4. Updates the parcel and inserts the `parcel_events` row together.

Side effects happen **after** the transaction commits: cache invalidation, retry scheduling, and the second-failure auto-return. If a side effect fails, it is logged; it cannot roll back a status that is already committed.

## Scheduler vs cron at a glance

| | Scheduler | Cron |
| --- | --- | --- |
| Trigger | A future time for one parcel | Repeated wall-clock time |
| Stored in | BullMQ delayed job in Redis | Worker process (`@Cron`) |
| Example | Auto-cancel after 48h; retry at 10:00 | Mark stuck parcels; close daily summaries |
| Duplicate protection | Fixed job ID + `expectedStatus` | Redis `SET NX` lock + idempotent SQL |
| Scales by | Adding workers (jobs are distributed) | Adding workers (only lock winner works) |

## Running the tests

The Jest suite covers the ABAC policy, a rider-visibility regression, the assignment lifecycle, delivery-area keywords, and attachment rules: 78 tests across five suites.

```bash
pnpm test
```

Everything else in this document is documented with the manual verification steps above.
