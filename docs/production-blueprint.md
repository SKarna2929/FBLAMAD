# Production blueprint

How Atlas gets from a competition app to a commercial product: the Budget crash and its
fix, the backend, the sync protocol, security, CI/CD and observability.

**What exists today and what is a plan.** Sections 1, 4 (client half) and 6.1 describe code that is
in this repository and tested. Sections 2, 3, 5 and the rest of 6–7 are a design to build from —
no server has been written or deployed. Each section says which it is.

| Layer | Today (in the repo) | Commercial target (this document) |
|---|---|---|
| App | Expo SDK 58, React Native, strict TypeScript, Zustand, MVVM | Same |
| On-device data | DocStore over SQLite, write-ahead outbox, keystore for private caps | Same, plus a pull cursor and per-document versions |
| Backend | Supabase Auth + Postgres with row level security (live project; demo mode as offline fallback) | API service on PostgreSQL + Redis behind a gateway |
| Sync | Outbox → Supabase, live updates + periodic catch-up, last-write-wins on `updatedAt` | Outbox → `/v1/sync/push`, cursor pull, versioned conflict rules |
| CI | `.github/workflows/ci.yml` (lint, typecheck, tests, Android bundle, tagged EAS build) | Plus backend pipeline, staged deploys, store submission |
| Monitoring | Error boundaries, console | Sentry, OpenTelemetry, structured logs, SLO alerts |

---

## 1. The Budget crash (fixed)

### 1.1 Root cause

Opening **Budget** closed the app on a phone. It did not happen in the web preview.

The motion rewrite replaced springs with a shared helper, `smooth()`, in `src/theme/motion.ts`.
The "My share / Whole group" selector on the Budget screen called that helper **inside
`useAnimatedStyle`**:

```ts
// before — src/components/Segmented.tsx
const thumb = useAnimatedStyle(() => ({
  transform: [{ translateX: withTiming(index * thumbW, smooth()) }],   // ✗ plain JS function
}));
```

Code inside `useAnimatedStyle`, gesture callbacks and entering/exiting functions runs on the
phone's **UI thread**, where only *worklets* may be called. `smooth` was an ordinary function, so
on a device the animation runtime aborted the moment the selector mounted — the instant the
Budget tab opened. A browser has a single thread, so the web preview could not show it.

The same mistake was in the swipe deck (`onEnd`, when a card is released without a decision), and
the same selector component is used on *Display & accessibility* and *Add expense → Split*.

### 1.2 The fix

```ts
// src/theme/motion.ts
export function smooth(duration: number = DURATION.base) {
  'worklet';                                   // callable from either thread
  return { duration, easing: SMOOTH };
}
export const GLIDE = { duration: DURATION.base, easing: SMOOTH };   // plain data, any thread

// src/components/Segmented.tsx
const thumb = useAnimatedStyle(() => ({
  transform: [{ translateX: withTiming(index * thumbW, GLIDE) }],
}));
```

Verified by compiling the component with the project's Babel config: the worklet's captured
values are now `[withTiming, index, thumbW, GLIDE]` — data only.

`__tests__/motion.test.ts` scans every UI-thread block in `src/` and fails the build if one calls
a motion helper function. It fails when the old line is put back.

### 1.3 Diagnostic checklist, applied to the Budget module

| Culprit | What was checked | Result |
|---|---|---|
| **Null / undefined in data** | Every read of `splitCents`, `amountCents`, `comfort`, tier lookups, stored category | **Second crash found.** An expense saved without a split table made `netBalances` throw (`Object.entries(undefined)`), which would take the screen down. Fixed: `isSoundExpense` skips a malformed record on both sides so balances still sum to zero. `shareOf`, `safeCents` and a validated `categorize` cover the rest. |
| **Division by zero** | Category shares, daily average, bar heights, limit line | All division goes through `ratio(part, whole)`, which returns 0 for a zero, negative or non-finite denominator. Chart sizes come from `barChartGeometry`, which only returns finite numbers. |
| **Navigation stack** | Budget is a tab (no `pop`); its pushes are `AddExpense`, `ExpenseDetail`, `SettleUp`, `ScanReceipt`, `BudgetCap` | No unsafe `goBack` on the tab. Not the cause. |
| **Re-render loops / leaks in effects** | `useFocusEffect` that reads the private cap | It depended on the whole `data` object, so it re-read the keystore on every data change. Now keyed on the trip id, with an `alive` flag so a late read can't set state after blur. Not a loop, but wasteful and now fixed. |
| **Native drawing layer** | Per-bar `<Svg>` elements with percentage strings | The bar chart is now plain Views; only the donut uses SVG, with the same primitives as the progress ring used across the app. |

A render error in one card no longer takes the screen with it: each Budget section sits in a
`SafeSection` boundary that shows "couldn't load — try again" while the rest keeps working.

### 1.4 Type-safe Budget module (where the code is)

| File | Role |
|---|---|
| `src/logic/spending.ts` | `safeCents`, `shareOf`, `ratio`, `byCategory`, `byDay`, `summarize`, `groupByDay`, `barChartGeometry` — pure, total functions |
| `src/logic/tripCards.ts` | What each trip card counts, the trip limit, limit alerts — pure, total functions |
| `src/logic/settleUp.ts` | `isSoundExpense`, `netBalances`, `settleUp` |
| `src/components/Charts.tsx` | `SpendBars` — draws only from the geometry helpers |
| `src/components/SafeSection.tsx` | Section-level error boundary |
| `src/screens/money/BudgetScreen.tsx` | The screen |
| `__tests__/budgetSafety.test.ts` | Empty trips, zero totals, NaN / Infinity / negative / missing-split / unknown-category records |

### 1.5 If a phone still crashes

This fix was verified by tests, by compiling the worklets and in the web preview — not on a
physical phone, because none was attached to the build machine. If anything still closes:

1. Run `npx expo start`, open the app in Expo Go, and reproduce. A JavaScript error shows a red
   screen with the message and file.
2. For a silent exit on Android, connect the phone by USB and run `adb logcat *:E | findstr /i "reanimated worklets fatal"`.
3. Send the first error line. It names the function and thread.

---

## 2. Backend architecture *(design — not built)*

### 2.1 Shape

Start as a **modular monolith**: one deployable API with strict module boundaries. Split a module
into its own service only when it needs independent scaling (the first candidate is realtime).
Microservices on day one would add operational cost with no user benefit at this size.

```mermaid
flowchart LR
    app["Mobile app<br/>(SQLite + outbox)"] -->|HTTPS / WSS| edge["Edge: CDN + WAF<br/>TLS 1.3, DDoS, bot rules"]
    edge --> gw["API gateway / load balancer<br/>routing, rate limits, CORS, request size"]
    gw --> api["API service (stateless, N replicas)<br/>auth · trips · planning · money · sync · feed"]
    gw --> rt["Realtime service<br/>WebSocket fan-out"]
    api --> pg[("PostgreSQL<br/>primary + read replica")]
    api --> redis[("Redis<br/>sessions, rate limits, pub/sub, cache")]
    rt --> redis
    api --> q["Job queue (BullMQ on Redis)<br/>push notifications, Trip Burn, exports"]
    api --> obj[("Object storage<br/>photos, receipts")]
    api -. traces, logs, errors .-> obs["Sentry · OpenTelemetry · logs"]
```

### 2.2 Technology choices

| Concern | Choice | Why |
|---|---|---|
| Language / runtime | TypeScript on Node.js 22 LTS | Same language and the same validation schemas as the app |
| Framework | NestJS on the Fastify adapter | Dependency injection, modules and guards built in; Fastify for throughput |
| Validation | Zod schemas in a shared `packages/contracts` workspace | One definition validates the request on the server and types the client |
| Database | PostgreSQL 17, managed (RDS / Cloud SQL / Neon) | ACID transactions, constraints and row-level security for money |
| Data access | Kysely (typed SQL) + versioned SQL migrations | Money queries stay explicit SQL; no ORM magic around transactions |
| Cache / coordination | Redis 7 (ElastiCache / Upstash) | Rate-limit counters, refresh-token families, pub/sub, job queue |
| Edge | Cloudflare (or CloudFront + AWS WAF) | TLS termination, WAF, caching of public assets |
| Gateway | Managed load balancer + in-app guards to start; Kong or AWS API Gateway once there are several services | Avoid a gateway product until there is something to route between |
| Hosting | Containers on AWS ECS Fargate (or Cloud Run) via Terraform | Stateless, auto-scaling, no servers to patch |
| Realtime | WebSocket service with Redis pub/sub | Sends "something changed" pokes; data still travels through sync |

A lean first deployment (Render or Fly.io + Neon + Upstash) runs the identical code for a few
dollars a month; the architecture does not change, only the Terraform.

### 2.3 Gateway and edge

- **TLS**: 1.3 at the edge, re-encrypted to the load balancer; HSTS; certificates auto-renewed.
- **Routing**: `/v1/*` → API, `/v1/realtime` → realtime service, everything versioned in the path.
- **Rate limiting** (Redis sliding window; the key is the user id when signed in, otherwise IP):

  | Route group | Limit |
  |---|---|
  | `POST /v1/auth/login`, `/auth/refresh`, `/auth/signup` | 5 / minute / IP, 20 / hour / account |
  | `POST /v1/trips/join` (invite codes) | 10 / hour / user — invite codes are capabilities |
  | `POST /v1/sync/push` | 60 / minute / user, 500 KB body |
  | Everything else | 300 / minute / user |

  Responses carry `RateLimit-*` headers and `429` with `Retry-After`; the app's outbox honours it.
- **CORS**: the mobile app does not need it. Allow only the web app's exact origins, no wildcards,
  no credentials on public routes.
- **Request hygiene**: 1 MB default body limit, JSON only, request id generated at the edge and
  echoed in every log line and error response.

### 2.4 Service design (clean architecture inside each module)

```
apps/api/src/
  modules/
    money/
      domain/          Expense, Split, Money value object, SettleUp policy   ← no framework imports
      application/     AddExpense, JoinOpenExpense, RecordPayment use cases   ← ports (interfaces)
      infrastructure/  ExpenseRepositoryPg, outbox publisher                  ← adapters
      http/            controller, Zod request/response schemas
    auth/  trips/  planning/  sync/  feed/  remember/
  shared/              clock, ids (UUIDv7), errors, transaction manager
packages/contracts/    Zod schemas + inferred types shared with the app
```

Rules that keep it clean:

- **Dependencies point inward.** `domain` imports nothing from Nest, Kysely or HTTP. The pure
  algorithms already in the app's `src/logic` (`splitter`, `settleUp`, `consensus`,
  `ghostPrevention`, `comfortZone`) move into `domain` unchanged and keep their tests.
- **One use case = one transaction.** The use case opens it; repositories never do.
- **Validate at the boundary, once.** Controllers parse with Zod and hand typed commands inward.
- **Money is integer cents** in a `Money` value object; no floats anywhere, as in the app today.
- **Errors are typed** (`NotAMember`, `SplitDoesNotAddUp`, `VersionConflict`) and mapped to
  RFC 9457 problem responses in one place.

```ts
// packages/contracts/src/money.ts — shared by server and app
export const AddExpense = z.object({
  id: z.uuid(),                               // client-generated → idempotent
  tripId: z.uuid(),
  description: z.string().trim().min(1).max(80),
  amountCents: z.number().int().positive().max(100_000_00),
  payerId: z.uuid(),
  category: z.enum(['food', 'stay', 'transport', 'activities', 'shopping', 'other']),
  day: z.iso.date().nullable(),
  splits: z.array(z.object({ userId: z.uuid(), cents: z.number().int().nonnegative() })).min(1),
}).refine((e) => e.splits.reduce((s, x) => s + x.cents, 0) === e.amountCents, 'Splits must add up to the amount');

// apps/api/src/modules/money/application/add-expense.ts
@Injectable()
export class AddExpenseUseCase {
  constructor(private readonly tx: TransactionManager, private readonly trips: TripRepository,
              private readonly expenses: ExpenseRepository, private readonly changes: ChangeLog) {}

  async execute(actor: Actor, cmd: AddExpenseCommand): Promise<Expense> {
    return this.tx.run(async () => {
      const trip = await this.trips.getForMember(cmd.tripId, actor.userId);   // throws NotAMember
      const expense = Expense.create(cmd, trip.memberIds);                    // domain invariants
      await this.expenses.insert(expense);                                    // unique(id) → replay-safe
      await this.changes.append(trip.id, 'expense', expense.id, expense.version);
      return expense;
    });
  }
}
```

### 2.5 Database (PostgreSQL)

Conventions: `uuid` primary keys generated on the client (UUIDv7) so offline creates are
idempotent; `bigint` cents with `CHECK` constraints; `timestamptz`; soft deletes as tombstones so
sync can deliver them; a monotonically increasing `version` per row.

```sql
create table users (
  id            uuid primary key,
  email         citext unique not null,
  password_hash text,                              -- argon2id; null for social-only accounts
  display_name  text not null check (length(display_name) between 1 and 40),
  avatar        jsonb not null,
  created_at    timestamptz not null default now()
);

create table refresh_tokens (
  id          uuid primary key,
  user_id     uuid not null references users on delete cascade,
  family_id   uuid not null,                       -- one login = one family
  token_hash  bytea not null unique,               -- sha-256 of the opaque token
  expires_at  timestamptz not null,
  rotated_at  timestamptz,                         -- set when exchanged for a new one
  revoked_at  timestamptz
);

create table trips (
  id           uuid primary key,
  name         text not null check (length(name) between 1 and 60),
  destination  text not null,
  start_date   date not null,
  end_date     date not null check (end_date >= start_date),
  invite_code  char(6) not null unique,
  organizer_id uuid not null references users,
  version      bigint not null default 1,
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);

create type member_role as enum ('organizer', 'traveler');
create table memberships (
  trip_id   uuid not null references trips on delete cascade,
  user_id   uuid not null references users on delete cascade,
  role      member_role not null default 'traveler',
  status    text not null default 'active' check (status in ('active', 'left', 'removed')),
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index memberships_by_user on memberships (user_id) where status = 'active';

create table expenses (
  id           uuid primary key,
  trip_id      uuid not null references trips on delete cascade,
  payer_id     uuid not null references users,
  description  text not null check (length(description) between 1 and 80),
  amount_cents bigint not null check (amount_cents > 0),
  category     text not null check (category in ('food','stay','transport','activities','shopping','other')),
  spent_on     date,
  is_open      boolean not null default false,     -- others may still join by QR
  version      bigint not null default 1,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index expenses_by_trip on expenses (trip_id, spent_on);

create table expense_splits (
  expense_id uuid not null references expenses on delete cascade,
  user_id    uuid not null references users,
  cents      bigint not null check (cents >= 0),
  primary key (expense_id, user_id)
);

-- "Splits add up to the amount" enforced by the database, checked at commit.
create function assert_splits_balance() returns trigger language plpgsql as $$
begin
  if (select coalesce(sum(cents), 0) from expense_splits where expense_id = new.expense_id)
     <> (select amount_cents from expenses where id = new.expense_id) then
    raise exception 'splits do not add up for expense %', new.expense_id;
  end if;
  return null;
end $$;
create constraint trigger splits_balance after insert or update or delete on expense_splits
  deferrable initially deferred for each row execute function assert_splits_balance();

create table payments (                              -- Settle Up "mark as paid"; append-only
  id           uuid primary key,
  trip_id      uuid not null references trips on delete cascade,
  from_user_id uuid not null references users,
  to_user_id   uuid not null references users check (to_user_id <> from_user_id),
  amount_cents bigint not null check (amount_cents > 0),
  created_at   timestamptz not null default now()
);

-- The sync feed: one row per change, in commit order.
create table changes (
  seq        bigint generated always as identity primary key,
  trip_id    uuid not null,
  entity     text not null,                          -- 'trip' | 'expense' | 'item' | 'message' | …
  entity_id  uuid not null,
  version    bigint not null,
  deleted    boolean not null default false,
  created_at timestamptz not null default now()
);
create index changes_by_trip on changes (trip_id, seq);

create table idempotency_keys (                      -- one row per applied client operation
  op_id      uuid primary key,
  user_id    uuid not null,
  result     jsonb not null,
  created_at timestamptz not null default now()
);

create table audit_log (                             -- who did what; never updated
  id bigint generated always as identity primary key,
  actor_id uuid, trip_id uuid, action text not null, detail jsonb, at timestamptz not null default now()
);
```

Itinerary items, deck cards, swipes, vetoes, decisions, messages, checklist items and story posts
follow the same pattern (`id`, `trip_id`, `version`, `updated_at`, `deleted_at`). Two constraints
carry rules the Firestore security rules enforce today:

- `swipes`: `primary key (card_id, user_id)` — one private answer per person per card.
- `vetoes`: `primary key (trip_id, user_id, slot)` with `check (slot in (1, 2))` — two vetoes each.

**Row-level security** is the second line of defence behind the application's membership checks:

```sql
alter table expenses enable row level security;
create policy member_reads on expenses for select using (
  exists (select 1 from memberships m
          where m.trip_id = expenses.trip_id and m.user_id = current_setting('app.user_id')::uuid and m.status = 'active'));
```

**Privacy rule carried over from the app:** a traveler's private daily cap and private needs notes
have **no table**. They stay in the phone's keystore. The server stores only the group's shared
tier (`comfort_zone(trip_id, min_tier, epoch, published_count)`), exactly as Firestore does today.

Operations: daily snapshots plus point-in-time recovery (7–35 days), a read replica for the pull
endpoint, PgBouncer in transaction mode, `statement_timeout = 5s`, migrations that are
backwards-compatible for one release (expand → migrate → contract).

### 2.6 Redis

| Key | Value | TTL | Purpose |
|---|---|---|---|
| `rl:{route}:{user or ip}` | sorted set of timestamps | window | Sliding-window rate limits |
| `rtfam:{familyId}` | `active` / `revoked` | refresh lifetime | Instant refresh-family revocation |
| `deny:{jti}` | 1 | remaining access-token life | Access-token denylist on logout |
| `trip:{id}:members` | set of user ids | 5 min | Membership cache for hot paths |
| `invite:{code}` | trip id | 10 min | Invite lookups |
| `chan:trip:{id}` | pub/sub | — | "Changed" pokes to the realtime service |
| `bull:*` | job queue | — | Push notifications, Trip Burn deletion, exports |

Redis holds nothing that cannot be rebuilt from PostgreSQL.

---

## 3. Authentication and security *(design — not built)*

### 3.1 Sign-in

- **Social**: Sign in with Apple and Google through OAuth 2.0 / OpenID Connect with PKCE. The
  server verifies the provider's ID token (issuer, audience, nonce, expiry) and issues its own tokens.
- **Email + password**: argon2id (memory 64 MB, 3 iterations), breached-password check, email
  verification, generic "check your inbox" responses so accounts can't be enumerated.

### 3.2 Tokens

| Token | Form | Lifetime | Stored on the phone |
|---|---|---|---|
| Access | JWT signed ES256, `kid` header, keys in KMS, published at `/.well-known/jwks.json` | 15 minutes | Memory only |
| Refresh | Opaque 256-bit random; only its SHA-256 is stored server-side | 30 days sliding, 90 days absolute | `expo-secure-store` (Keychain / Keystore) |

**Rotation with reuse detection:**

```ts
async refresh(presented: string): Promise<TokenPair> {
  const row = await this.tokens.findByHash(sha256(presented));
  if (!row || row.revokedAt || row.expiresAt < now()) throw new Unauthorized();
  if (row.rotatedAt) {                       // an already-used token came back → it was stolen
    await this.tokens.revokeFamily(row.familyId);          // sign that device out everywhere
    await this.audit.record(row.userId, 'refresh_reuse_detected');
    throw new Unauthorized();
  }
  return this.tx.run(async () => {
    await this.tokens.markRotated(row.id);
    return this.issue(row.userId, row.familyId);           // new access + new refresh, same family
  });
}
```

The app refreshes on a `401` with a single in-flight refresh shared by all waiting requests, so
two parallel calls can't present the same refresh token and trip the reuse alarm.

### 3.3 Authorization (RBAC)

Roles are **per trip**, from `memberships.role`; there is no global "admin" in the product API.

| Action | Organizer | Traveler |
|---|---|---|
| Read the trip, swipe, add expenses, post, edit own content | ✓ | ✓ |
| Confirm / cancel itinerary items, close the deck, reopen decisions | ✓ | propose only |
| Remove members, rename or delete the trip, refresh the comfort zone | ✓ | — |
| See another traveler's swipes, cap or needs notes | — | — (never stored readably) |

Enforced in one guard (`@RequireTripRole('organizer')`) and again by row-level security. Internal
operator tools sit behind a separate identity provider with their own roles and full audit logging.

### 3.4 Data protection

- **In transit**: TLS 1.3 everywhere, including service → database and service → Redis.
- **At rest**: storage-level AES-256 on the database, backups and object storage, keys in KMS with
  rotation. Field-level encryption (envelope keys per trip) for booking confirmation codes.
- **Secrets**: a secrets manager, injected at runtime; none in the repository or the app bundle.
  The app ships no third-party API secrets — anything secret is called from the server.
- **App hardening**: certificate pinning for the API host, no tokens in logs or crash reports,
  screenshots allowed (it is a social app) but invite codes are not put in analytics.
- **Privacy**: data export and account deletion endpoints; Trip Burn runs as a scheduled job that
  hard-deletes location data and expired posts; a data-retention table documents every field.
- **Process**: dependency and secret scanning in CI, OWASP ASVS Level 2 as the review checklist,
  a yearly penetration test before a paid launch.

---

## 4. Offline-first sync

### 4.1 What the app does today *(built, tested)*

- **State**: Zustand holds session state (auth, profile, settings, toasts). Trip data is not copied
  into Zustand — screens subscribe to the on-device `DocStore` through `useSyncExternalStore`, so
  there is one source of truth and only the collections a screen uses re-render it.
- **Persistence**: every write lands in SQLite first (`expo-sqlite`), so the app works with no signal.
- **Optimistic updates**: the UI reads the local store, so a change appears instantly; nothing waits
  for the network.
- **Queue**: each write is also recorded in a write-ahead **outbox** (`src/logic/outbox.ts`). Writes
  to the same document coalesce; failures retry with exponential backoff (1 s, 2 s, 4 s … 60 s);
  the queue survives app restarts; the banner shows how many changes are waiting.
- **Conflicts**: last-write-wins on `updatedAt`, and a remote copy never overwrites a local change
  that has not been sent yet (`shouldApplyRemote`).
- **Device-only data**: `local/…` paths and keystore values never enter the outbox.

### 4.2 The protocol against the new backend *(design)*

The client keeps its DocStore and outbox; only the transport changes.

**Push** — `POST /v1/sync/push`

```jsonc
{ "ops": [ { "opId": "0199…",            // UUIDv7 — the idempotency key
             "entity": "expense", "id": "…", "tripId": "…",
             "baseVersion": 3,            // the version this edit was made on top of (0 = create)
             "data": { … } | null,        // null = delete
             "clientTime": "2026-11-13T10:02:11.120Z" } ] }
```

The server handles each op in one transaction: look up `opId` in `idempotency_keys` (found →
return the stored result, so retries are harmless); check membership and role; compare
`baseVersion` to the row's version; apply or resolve; bump `version`; append to `changes`;
store the result. The response lists, per op, `applied`, `merged` (with the winning document),
or `rejected` (with a reason the app can show).

**Pull** — `GET /v1/sync/pull?cursor=1042&limit=500`

Returns every change after the cursor for the caller's trips, in `seq` order, with the current
document or a tombstone, plus the next cursor. The app applies them to the DocStore and stores the
cursor in SQLite. A fresh install pulls from 0; a 30-day-old cursor falls back to a snapshot.

**Realtime** — a WebSocket carries only `{"tripId":"…","seq":1043}` pokes. The app answers a
poke by pulling. If the socket drops, a pull on reconnect and on app foreground catches up, so
correctness never depends on the socket.

### 4.3 Conflict rules

One rule does not fit all data, so each entity has its own:

| Entity | Rule | Reason |
|---|---|---|
| Trip details, itinerary item, checklist item | **Per-field last-write-wins** using a hybrid logical clock (server time, then client time, then device id) | Two people editing different fields both keep their change |
| Expense | **Version check; on conflict the server copy wins** and the app shows "this expense changed — review your edit" | Silently merging two versions of an amount is how money goes missing |
| Payment, message, story post | **Append-only** — no conflicts possible | Each has a client-generated id |
| Swipe, veto, RSVP | **Owner-only row** — only its author can write it | No one else can conflict |
| Joining an open expense | **Server-side command**, not a document write | Shares are recomputed in one transaction so they always add up |
| Deletes | **Tombstone wins** over a concurrent edit | Prevents deleted items coming back |

Vector clocks are not used: with a server that orders every commit, a version number per row plus
a hybrid logical clock per field gives the same guarantees with far less state.

### 4.4 Client changes needed

```ts
// src/data/sync/pushOutbox.ts (sketch — replaces the Firestore writer)
export async function drain(now = Date.now()): Promise<void> {
  const batch = dueOps(await outbox.all(), now).slice(0, 100);
  if (batch.length === 0) return;
  try {
    const { results } = await api.post('/v1/sync/push', { ops: batch.map(toWireOp) });
    for (const r of results) {
      if (r.status === 'applied') await outbox.remove(r.opId);
      else if (r.status === 'merged') { store.applyRemote(r.document); await outbox.remove(r.opId); }
      else { await outbox.park(r.opId, r.reason); notifyNeedsAttention(r); }   // 4xx: don't retry forever
    }
  } catch (e) {
    if (isRetryable(e)) await outbox.markFailed(batch, now, retryAfter(e));    // backoff + jitter, honours 429
    else throw e;
  }
}
```

1. Add `version` to synced documents and a `sync_cursor` row in SQLite.
2. Put the transport behind the existing `Persistence` / `AuthBackend` strategy interfaces, so demo
   mode, Firebase and the new API are three interchangeable backends.
3. Add jitter and `Retry-After` to `backoffMs`; park an op after a permanent rejection instead of
   retrying it forever, and surface it in the offline banner.
4. Drain triggers: connectivity regained (`NetInfo`), app foreground, after a local write
   (debounced 300 ms), and a background task (`expo-background-task`) at most every 15 minutes.

---

## 5. Moving to a dedicated API *(plan)*

> Written when the app ran on Firebase. Phase 0 is done on Supabase instead; the phases below apply the same way from Supabase.

| Phase | Work | Exit test |
|---|---|---|
| 0 | Add real Firebase keys, deploy `firestore.rules`, test with two phones | Two phones edit one trip offline and converge |
| 1 | Stand up the API with auth + trips + money; contract tests against the shared schemas | Staging passes the API test suite |
| 2 | App gains the third backend behind the strategy interface, off by default | Internal build syncs against staging |
| 3 | Dual-write: Firestore stays primary, the API shadows; a nightly job compares both | 14 days with zero differences |
| 4 | One-time export of Firestore into PostgreSQL; flip the feature flag per user cohort | 1 % → 10 % → 100 % with error budget intact |
| 5 | Remove the Firestore path | — |

For the FBLA competition itself, phase 0 is the right stopping point. Firebase already gives
authentication, offline persistence and security rules without a server to run at the venue.

---

## 6. CI/CD

### 6.1 In the repository now *(built)*

`.github/workflows/ci.yml` runs on every push and pull request:

1. `npm ci` → `npm run lint` → `npm run typecheck` → Jest with coverage (195 tests).
2. A full Android production bundle with `expo export` (catches broken imports and native-module
   mistakes that unit tests cannot).
3. On a `v*` tag, an EAS build of the Android app. This needs an `EXPO_TOKEN` repository secret.

It has not run yet: the repository has no GitHub remote. It starts working on the first push.

### 6.2 To add for production *(plan)*

| Pipeline | Trigger | Steps |
|---|---|---|
| App — pull request | PR | Existing checks + `expo-doctor` + bundle-size budget + Maestro end-to-end flows on an Android emulator (sign up, create trip, add expense, open Budget, swipe) |
| App — release | Tag | EAS build (Android + iOS) → EAS Submit to internal testing → manual promotion; JavaScript-only fixes ship through EAS Update channels (`preview`, `production`) with staged rollout |
| API — pull request | PR | Lint, typecheck, unit tests, integration tests against PostgreSQL and Redis service containers, contract tests, migration dry-run, container build, vulnerability scan |
| API — deploy | Merge to main | Image → staging → smoke tests → manual approval → production as a rolling deploy with automatic rollback on failed health checks |
| Infrastructure | PR / merge | `terraform plan` as a PR comment, `apply` on merge with approval |
| Scheduled | Nightly | Dependency updates, secret scan, restore-from-backup drill (weekly) |

Branch protection: `main` requires green checks and one review. Environments (`staging`,
`production`) hold their own secrets; deploy credentials come from GitHub OIDC, not long-lived keys.

### 6.3 Test strategy

| Level | Tool | Covers | Today |
|---|---|---|---|
| Unit | Jest | Algorithms, validators, sync queue, money maths, chart geometry | 195 tests |
| Static guards | Jest source scans | Animation threading, license attributions | ✓ |
| Component | React Native Testing Library | Screens render with empty, loading and corrupt data | to add |
| API integration | Jest + Testcontainers | Use cases against real PostgreSQL and Redis | with the API |
| Contract | Shared Zod schemas | App and API agree on every payload | with the API |
| End-to-end | Maestro on emulators | The demo script, on a device | to add — this is the level that would have caught the Budget crash |
| Load | k6 | Sync push/pull at 10× expected traffic | before launch |

---

## 7. Observability *(plan, apart from the error boundaries)*

**Errors — Sentry** (`@sentry/react-native` in the app, `@sentry/node` in the API)

- Source maps uploaded by the EAS build so stack traces name real files.
- Captures JavaScript errors, **native crashes** (the Budget crash would have arrived with a
  stack trace naming the worklet), slow and frozen frames, and breadcrumbs for navigation.
- The existing `ErrorBoundary` and the new `SafeSection` report to it with the section name.
- Scrubbing: no emails, invite codes, amounts or message text; user id only, as a hash.
- Release health gates staged rollouts: pause at < 99.5 % crash-free sessions.

**Logs** — structured JSON (pino) with `requestId`, `userId`, `tripId`, route, status and duration;
shipped to one searchable store (CloudWatch, Loki or Datadog); 30 days hot, 1 year archived;
never request bodies or tokens.

**Traces and metrics** — OpenTelemetry in the API and database client; the app adds a `traceparent`
header so one trace runs from a tap to the SQL query.

| Signal | Objective | Alert |
|---|---|---|
| API availability | 99.9 % monthly | Burn rate > 2 % of budget in 1 hour |
| Read latency, p95 | < 300 ms | 10 minutes above |
| Sync push latency, p95 | < 800 ms | 10 minutes above |
| Sync lag (oldest unsent op per device, p95) | < 60 s when online | 15 minutes above |
| App crash-free sessions | ≥ 99.5 % | Any release below |
| Queue depth, database connections, Redis memory | — | Threshold alerts |

Plus synthetic checks (sign in → pull → push every minute from two regions), a public status
page, and a runbook per alert.

---

## 8. Launch checklist

- [x] Budget crash fixed, with a regression test
- [x] Budget maths safe on empty and corrupt data, with tests
- [x] CI workflow in the repository
- [ ] Run the app on physical Android and iOS phones; walk the demo script
- [x] Online accounts on Supabase; row level security deployed and tested on real Postgres
- [ ] Two-phone check from `docs/supabase-setup.md` run before the competition
- [ ] Push the repository to GitHub so CI runs; add `EXPO_TOKEN`
- [ ] Sentry in the app (needs a Sentry project and DSN)
- [ ] Maestro end-to-end flows in CI
- [ ] Privacy policy, terms, data-deletion flow, store listings
- [ ] Backend phases 1–5 (section 5) — only if the app moves beyond Firebase
