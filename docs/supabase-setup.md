# Online accounts and trips (Supabase)

Atlas stores accounts and shared trips in a Supabase project (Postgres + Auth). The app is
already connected to the project **together-we-go** (`app.json → expo.extra.supabaseUrl` and
`supabaseKey`), so `npm start` gives you real accounts that persist and join codes that work across
phones.

## What is protected, and how

| Data | Where it lives | Protection |
|---|---|---|
| Passwords | Supabase Auth only | Sent over HTTPS, stored as bcrypt hashes. The app never stores them. |
| Your sign-in (session tokens) | The phone's Keychain (iPhone) / Keystore (Android) | Encrypted by the operating system. In the web preview: the browser's storage. |
| Trips and everything in them | Postgres, encrypted at rest by Supabase | **Row level security**: only the trip's members can read it. Checked by the database for every request, live updates included. |
| Join codes | Postgres | Only the organizer can list them. Joining goes through the database function `join_trip`, which adds **only you**, as a traveler. Nobody can join by editing the trip. |
| Who does what | Postgres triggers | Only the organizer edits trip details, decisions and roles; you can change only your own swipes, vetoes, messages and needs. Leaving a trip is handled by the database (see `supabase/migrations`). |
| Private budget caps, private needs notes | Your phone only (secure storage) | Never uploaded; there is no table for them. The group sees only the anonymous comfort-zone tier. |
| Blocked people | Postgres | Only you can see or change your list; the other person is never told. |
| Reports | Postgres | Made only through `report_content`, which stores the server's own copy of the content. You can see your own; the team reviews them in the dashboard (see `docs/app-store-review.md`). |
| Deleting an account | `delete_account()` | Removes only the caller, in one transaction: their content, profile and sign-in. Trips are handed on; expense totals stay without a name. |
| Story Board posts | Postgres | Deleted on the server by an hourly job once the trip's Trip Burn time is up. |

The key in `app.json` is the project's **publishable** key. It is public by design: it identifies the
project, and the rules above decide access. The project's **secret / service_role key must never go in
the app or this repo**. The app ignores such a key (it stays in Demo mode), and a test fails if one appears in
`src/`, `app.json` or `docs/`.

## Reading the data in the dashboard

The app's own tables hold ids and JSON. For the same data with names, dates and dollars, open
**Table Editor**, click the schema menu (it says `public`) and pick **admin**: `people`, `trips`, `messages`,
`expenses`, `reports` and more. They are read only, and app users can't reach them
(`supabase/migrations/20261223010000_admin_views.sql`).

## One-time setup in the Supabase dashboard (owner)

1. **Authentication → Sign In / Providers → Email → turn off "Confirm email"**, then Save.
   Supabase's built-in email sender only delivers to the project's own team members and is limited to a
   few emails an hour. With confirmation on, testers can't finish signing up. (To keep confirmation, add
   your own email service under Authentication → Emails → SMTP Settings first.)
2. **Authentication → Sign In / Providers → Email → Minimum password length: 8.**
   This matches the app's own rule (8+ characters with a letter and a number).
3. **Forgot password** needs two settings:
   - **Authentication → URL Configuration**: Site URL `https://atlastrips.netlify.app`, and
     `https://atlastrips.netlify.app/reset` under Redirect URLs. That page (`site/reset.js`) is where people choose the new password.
   - **Authentication → Emails → SMTP Settings**: the built-in sender only reaches the project's own team, so use the
     Atlas Gmail account: host `smtp.gmail.com`, port `465`, and a Google **app password** (never the account's real password).
4. Free projects **pause after about a week with no activity**. Before a presentation, open the
   project in the dashboard; if it says *Paused*, press **Restore** (takes a minute or two).

## AI import (the `import-ai` Edge Function)

The **From a link** and **Import a booking** features run in the Supabase Edge Function `import-ai`
(`supabase/functions/import-ai`). It only accepts signed-in users, counts at most **30 imports per person
per day** (table `ai_import_usage`, which only the server can read or write), fetches only public
`https` pages, and sends what it reads to Anthropic's Claude (`claude-opus-5-5`) once. Nothing sent is stored.

To turn it on (owner, one time):

1. Create an account at **platform.claude.com** and add a payment method or credits.
2. Under **API keys**, create a key for Atlas.
3. In the Supabase dashboard: **Edge Functions → Secrets → Add new secret**, name `ANTHROPIC_API_KEY`,
   paste the key there, and Save. Never put this key in the app, `app.json`, chat messages or this repo.

Until the secret is set, the app says *AI import isn’t set up on the server yet.* Each import costs
roughly 1–5 US cents. If the AI's safety checks decline a request, the server retries it on a fallback
model automatically (Anthropic's server-side refusal fallback).

## Starting over with a new project

Only needed if you ever create a different project.

1. Create a project at supabase.com (any region near you).
2. **SQL Editor**: run every file in `supabase/migrations/` in name order.
3. Do the one-time setup above.
4. **Project Settings → API Keys**: copy the **Project URL** and the **publishable** key
   (`sb_publishable_…`) into `app.json → expo.extra.supabaseUrl` / `supabaseKey`.
5. Restart with a clean cache: `npx expo start -c`.

## Presenting without internet

`EXPO_PUBLIC_FORCE_DEMO=1 npx expo start -c` runs the app in **Demo mode**: accounts and trips stay on
the phone and nothing touches the network. Several demo travelers on one phone can still join each
other's trips by code.

## Two-phone test checklist

Use two phones (or one phone and the web preview, `npm run web`). Use made-up test emails.

1. Phone A: sign up as traveler A. Create a trip and note its **Invite code**.
2. Phone B: sign up as traveler B. **Join with a code** → type the code in lower case with a space in the
   middle. Expected: B joins; the trip and its cards appear within a few seconds.
3. Phone B: type a code that doesn't exist. Expected: "No trip uses that code."
4. Both: swipe a few cards. Expected: each phone sees the other's progress live.
5. Phone A: post an announcement and pin it. Expected: it appears on B within seconds.
6. Phone B: turn on airplane mode, add an expense, close the app. Turn airplane mode off and reopen.
   Expected: the banner shows 1 change waiting, then the expense appears on A once.
7. Both: set a private daily cap at the same time. Expected: the comfort zone shows the lower tier;
   neither phone ever shows the other's amount.
8. Phone A (organizer): remove traveler B. Expected: within two minutes the trip disappears from B.
9. Phone B: sign out, then sign back in. Expected: B's trips are still there (the account persists).
10. Phone B: sign out and sign up as a third traveler. Expected: none of B's trips are visible.
