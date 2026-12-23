# Supabase accounts and online trips: design

## Why
Testers found that accounts don't keep anything and trip join codes don't work for anyone else.
The app runs in demo mode (its online keys were never filled in), so every browser or phone is
its own separate world. The owner wants real accounts and real join codes on Supabase, with the
data encrypted and locked down, and "no mistakes".

## Goals
- Sign up / sign in with email and password; the account and its trips follow you to any device.
- A join code made on one device lets a different person on a different device join within seconds.
- Everything a member changes in a trip shows up live for the other members.
- Keeps working offline and catches up later (the existing outbox behaviour).
- Encryption and access ("option A", chosen by the owner): HTTPS in transit, Supabase's disk
  encryption at rest, passwords hashed by Supabase Auth, sign-in session stored in the phone's
  secure storage, Row Level Security so only a trip's members can read or write it, join codes
  checked on the server.

## Non-goals
- End-to-end encryption (options B and C were declined). The project owner can see data in the dashboard.
- Google sign-in (later; needs Google console setup).
- Real flights and hotels (a separate project, after this one).

## Anti-goals
- A service_role key anywhere in the app or the repo.
- Any table readable without RLS, or a user able to add anyone but themselves to a trip.
- Breaking demo mode: with no keys the app must behave exactly as today (venue fallback).

## Approaches considered
1. **Turn on the Firebase mode that already exists** — config only, but the owner chose Supabase.
2. **Supabase in place of Firebase, keeping the app's document model (chosen).** Replace only the
   auth backend and the sync engine; screens, logic, DocStore, outbox and offline cache stay.
3. **Rewrite the data layer into many relational tables.** Cleaner SQL, but touches every service
   and screen — far more risk for no visible gain.

## Design (approach 2)
- **Client:** `@supabase/supabase-js`. URL and anon key in `app.json` `expo.extra`
  (`supabaseUrl`, `supabaseAnonKey`); demo mode when they're missing or placeholders.
  Session storage: SecureStore-backed (sessions can exceed SecureStore's 2 KB limit, so store an
  AES key in SecureStore and the encrypted session in AsyncStorage — Supabase's documented
  pattern); localStorage on web.
- **Auth:** a `SupabaseAuthService` implementing the existing `AuthBackend` interface
  (email sign-up, sign-in, sign-out, password reset, current user). Email confirmation is off in the
  project for testing (documented step for the owner).
- **Schema** (`supabase/migrations/*.sql`, applied once in the SQL editor):
  - `trips(id text pk, member_uids uuid[], data jsonb, updated_at bigint)`
  - `trip_docs(trip_id text, coll text, id text, data jsonb, updated_at bigint, pk(trip_id, coll, id))`
  - `invites(code text pk, trip_id text)`, `profiles(uid uuid pk, data jsonb)`
  - RLS on every table; `is_member(trip_id)` security-definer helper; every rule in the current
    `firestore.rules` ported (e.g. members write only their own swipes, cap and membership row).
  - `join_trip(code)` RPC (security definer): looks up the code, adds only `auth.uid()`.
  - Realtime publication on `trips` and `trip_docs`.
- **Sync:** `SupabaseSync` with the same public surface as `FirestoreSync` (outbox pump, start/stop,
  `joinByCode`, `transact`). Down: initial fetch + Realtime changes filtered by trip. Up: upserts in
  outbox order. `transact` uses optimistic concurrency on `updated_at` with retry.
- **Removal:** Firebase packages, config, `firestore.rules`, `firebase.json`, Firestore sync.

## Verification
- Pure-logic and mapping tests (path ⇄ row, RLS-rule table) in Jest, test-first.
- A SQL test script that exercises RLS as two users (member vs. outsider), runnable in the SQL
  editor or against a local Supabase if Docker is available.
- End-to-end check by the owner with two devices: sign up, create trip, join by code, live updates.

## Left to the builder
Exact column names beyond the above, retry timings, error copy (in the app's voice), how the
setup steps are worded in the docs.

## Owner's steps
Create a free Supabase project; send the project URL and anon key (never service_role); run the
migration SQL; turn off "Confirm email".
