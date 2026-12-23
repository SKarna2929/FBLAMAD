# AI import: places from links, bookings from confirmations — design

Approved by the user on 2026-12-18 ("Alright Go Ahead") after the proposal in chat.

## Intent
Fill a trip without typing. A group member who finds a spot on TikTok/Instagram (or any web page) pastes the
link and Atlas works out the exact place and offers to add it to the swipe deck. Flight and hotel
confirmations become plan items the same way. Goal: make Atlas feel effortless, for real users and FBLA judges.

## Goals
- Paste a link → "Reading the post…" → one or more found places, each with a real photo and map pin →
  **Add to deck** / **Not this**. Several places → checkboxes. Nothing found → say so, let the user type a name
  (the existing manual link card). Places far from the trip's destination are flagged before adding.
- Paste a confirmation's text, pick a screenshot, or pick a PDF → Atlas shows what it found
  ("Flight UA 214 · SFO → NRT · Jun 12 · 10:40", "Hotel Gracery · Jun 12 → Jun 16") → **Add to plan**.
  Items land on the right day; dates outside the trip are flagged; confirmation codes stay visible only to
  trip members (already true of plan items).
- The user always confirms. The AI never adds anything on its own.

## Non-goals (this round)
- "Connect Gmail" (needs Google's restricted-scope audit) and forwarding to an address (needs a domain).
  Paste/screenshot/PDF replaces both for now; forwarding can be added later behind the same server function.
- The system share sheet ("Share → Atlas" from TikTok). It needs a native share extension that Expo Go
  can't run or test. **Builder's call:** paste plus a clipboard prompt ("You copied a TikTok link — import
  it?") now; the share extension is a follow-up once there is an EAS build.
- Watching the video. Platforms don't allow downloading it; the AI reads caption, hashtags, location
  tag, page text and cover image.

## Anti-goals
- The AI inventing a place, a flight time or a confirmation code. Every field must come from the source;
  unknown stays empty and the user sees it. A wrong place is worse than "couldn't tell".
- Leaking the AI key into the app or repo. Storing the user's emails or screenshots.
- Fetching arbitrary URLs from the server in a way that reaches private networks (SSRF).

## Constraints
- The AI runs in a Supabase Edge Function (`import-ai`), never in the app; the Anthropic key is an Edge
  Function secret the user sets in the Supabase dashboard. Signed-in users only (JWT checked).
- Model: Claude Opus 5.5 (`claude-opus-5-5`), structured JSON output, server-side refusal fallback on.
  Roughly 1–5 US cents per import. Per-user cap: 30 imports a day.
- On-device demo mode (no Supabase) has no AI: the link flow falls back to today's manual card, and the
  booking import explains that it needs an online account.
- Works in Expo Go. New dependency: `expo-document-picker` (PDF). Images use the existing `expo-image-picker`.
- Inputs are read once and discarded; nothing but the resulting cards/items is stored. The Help/privacy
  text says an AI reads what you import.
- Copy rules: "’" in JSX, theme tokens only.

## Approaches considered
1. **Server function + Claude, app verifies the place (chosen).** The function gathers what the link
   exposes (oEmbed caption/thumbnail, page meta) and asks Claude for candidate places; the app then
   locates each with the place lookup it already uses (Wikipedia/geo) for a real photo and coordinates.
   Keeps the key server-side and grounds the AI's answer in a real place.
2. **Claude with web search does everything.** Fewer moving parts but slower, costlier and harder to make
   honest about "couldn't tell"; still needs the server function.
3. **No AI: parse captions with rules + place search.** Free and offline but misses most real posts
   (captions rarely name the place cleanly). Doesn't meet the request.

## How it works
- `POST import-ai {kind:'link', url, trip:{destination}}`: validate URL (https, public host only, no IP
  literals/localhost/private ranges, size and time limits), fetch TikTok/YouTube oEmbed or page meta
  (og:title, og:description, og:image, a trimmed text excerpt). Instagram oEmbed needs a Meta token, so
  Instagram uses the page meta it can get. Claude returns `{places:[{name, area, city, country, category,
  evidence, confidence}]}` using only that material.
- `POST import-ai {kind:'booking', text | image(base64) | pdf(base64), trip:{destination,start,end}}`:
  Claude returns `{flights:[…], stays:[…]}` with every field nullable.
- App: pure logic validates and normalizes the JSON (never trusts it), dedupes against the deck/plan,
  computes the distance warning and the out-of-trip-dates warning, and builds the card/plan items.
  Flights become `transport` items tagged `flight` with `details.flight`; stays become `lodging` items
  with `endDay` and check-in/out times.

## Left to the builder
Exact screen layout within the existing design system; prompt wording; error copy; test layout.
