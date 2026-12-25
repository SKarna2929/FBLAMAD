# Test report

Generated from `npm run test:report` on 2026-12-24.
All tests are pure TypeScript (no emulator): the algorithms in `src/logic` (including Atlas AI,
destination search parsing and ranking, and budgeting analytics), the validator, the DocStore + outbox,
the demo seed, automated license compliance, and source scans that guard animation threading.

**760 of 760 tests passed in 54 suites.**

Other gates for a build: `npm run typecheck` (strict), `npm run lint`, and
`npx expo export --platform android` (full Hermes bundle). The same checks run in CI
(`.github/workflows/ci.yml`). Unit tests cannot see device-only failures; run the demo script on a
physical phone before presenting.

### `__tests__/accountSafetyRls.test.ts` — 8 tests


**delete_account**
- ✅ removes everything personal, everywhere, and the sign-in
- ✅ hands an organized trip to the longest-standing member, who can run it
- ✅ also covers trips they left earlier
- ✅ tokens can’t be used on trips you aren’t on, or to remove named needs; signed-out callers are refused; twice is fine

**reports**
- ✅ keep the server’s own copy, once per person, readable only by the reporter
- ✅ only real content, on your own trips, by someone else, for a known reason
- ✅ survive the message being deleted; lose their content when the author’s account goes

****
- ✅ blocks are private, your own, and never of yourself

### `__tests__/accountService.test.ts` — 7 tests


****
- ✅ online: stops syncing, deletes on the server, wipes the phone, then signs out
- ✅ forgets what I looked at on Home and my frozen cards, but not anyone else’s on this phone
- ✅ if the server refuses, nothing is removed and syncing resumes
- ✅ offline: says so and touches nothing
- ✅ still signs out when clearing the phone fails
- ✅ demo: cleans the shared trips instead of wiping other travelers’ data
- ✅ blocking and demo reports

### `__tests__/adminViewsRls.test.ts` — 3 tests


****
- ✅ shows names, dates and dollars
- ✅ app users, signed in or not, can read none of it
- ✅ an odd row leaves every view working

### `__tests__/aiImport.test.ts` — 32 tests


**parseImportUrl**
- ✅ accepts TikTok, Instagram, YouTube and any public https page
- ✅ refuses http, private hosts and non-links

**normalizePlaceResult: the AI’s JSON is never trusted**
- ✅ empty material yields no places
- ✅ keeps a well-formed place
- ✅ low confidence is dropped
- ✅ bad items are dropped one by one; extra fields ignored; unknown category becomes other
- ✅ duplicates collapse and at most five are kept

**searchQueryFor and distanceWarning**
- ✅ search uses name and city, else country
- ✅ warns only when far from the trip

**dedupeAgainstDeck**
- ✅ same link already in deck → link
- ✅ same place name → place
- ✅ new → null

**normalizeTime / normalizeDate**
- ✅ 10:40 PM → 22:40
- ✅ 10:40pm → 22:40
- ✅ 12:05 AM → 00:05
- ✅ 12:30 PM → 12:30
- ✅ 22:40 → 22:40
- ✅ 7:05 → 07:05
- ✅ 10.40 → 10:40
- ✅ noonish → null
- ✅ 25:00 → null
- ✅ null → null
- ✅ dates must be real YYYY-MM-DD days

**normalizeBookingResult**
- ✅ malformed input gives empty lists
- ✅ cleans fields, normalizes dates and times, drops entries with nothing usable

**bookingDrafts**
- ✅ a round trip becomes one plan item per leg, each on its own day, and each passes the plan’s own checks
- ✅ flight length: unknown airports fall back to 2 h rather than subtracting clock times across zones
- ✅ a stay becomes lodging from check-in to check-out
- ✅ outside the trip’s dates → shown, but not addable
- ✅ no date found → added as an unscheduled idea

**parsePhotonSpots: single places, not just cities**
- ✅ keeps shops, sights, venues and parks; drops roads, stations and boundaries; puts venues first
- ✅ copes with junk

### `__tests__/appStoreReady.test.ts` — 3 tests


****
- ✅ flights and stays stay hidden while their results would be made up
- ✅ when booking is off, no screen links into it
- ✅ there are no sample trips anywhere in the app

### `__tests__/assistantName.test.ts` — 1 tests


****
- ✅ the planner is called Atlas AI; "Copilot" survives only as the route and in code names

### `__tests__/avatar.test.ts` — 11 tests


**createRng**
- ✅ is deterministic for the same seed
- ✅ stays within [0, 1)

**randomAvatar**
- ✅ always produces a valid, catalog-only look
- ✅ never rolls unfriendly faces or the eyepatch

**sanitizeAvatar (semantic validation)**
- ✅ keeps a valid config unchanged
- ✅ replaces unknown options and malformed colors with defaults
- ✅ handles garbage input

**catalog integrity**
- ✅ option ids are unique in every category
- ✅ headwear detection

**avatarKey / describeAvatar**
- ✅ key changes when any field changes
- ✅ screen-reader description names hair, extras and outfit

### `__tests__/brandAssets.test.ts` — 3 tests


**Atlas brand assets**
- ✅ store icon: 1024 × 1024, fully opaque, the logo on white
- ✅ Android adaptive icon: transparent, white behind it, logo inside the safe zone
- ✅ favicon and in-app mark are the Atlas logo, not the old route-and-dots motif

### `__tests__/budgetSafety.test.ts` — 12 tests


**safe money maths**
- ✅ safeCents turns anything that is not a positive finite number into 0
- ✅ ratio never divides by zero and stays inside 0…1
- ✅ a share is 0 when the expense has no split table

**budget analytics with no data**
- ✅ an empty trip produces zeros, not NaN
- ✅ a trip with nobody on it still summarizes

**budget analytics with corrupt records**
- ✅ totals ignore the corrupt amounts and stay finite
- ✅ balances skip malformed expenses on both sides and still add up to zero
- ✅ category shares add up to 1 and are finite
- ✅ an unknown stored category falls back to a guess instead of undefined
- ✅ per-day and grouped totals are finite

**chart geometry can never hand the screen a NaN**
- ✅ bar chart: no bars, all zeros, no limit, zero limit
- ✅ bar chart: fractions stay inside 0…1 and flag days over the limit

### `__tests__/cardStore.test.ts` — 4 tests


****
- ✅ a new phone: nothing frozen, amounts showing, alerts on
- ✅ freezing is per traveler and per trip
- ✅ choices survive a restart
- ✅ a damaged record falls back to the defaults

### `__tests__/clipboardLink.test.ts` — 3 tests


**linkWorthOffering: offer a copied link once**
- ✅ a copied import link is offered
- ✅ the same link is not offered twice
- ✅ ordinary text, http links, and long pastes are ignored

### `__tests__/consensus.test.ts` — 21 tests


**consensus statuses**
- ✅ strict majority of yes/must → matched
- ✅ a must-do with no objections and a majority → group must-do
- ✅ a single no turns a would-be must-do into a plain match
- ✅ half is not a majority
- ✅ rejected early once a majority is impossible
- ✅ a veto beats everything
- ✅ vetoes from people who left the trip are ignored
- ✅ pending with too few answers
- ✅ after a deadline the denominator shrinks to respondents (ghosts can’t block)
- ✅ swipes from non-voters are not counted

**scores, ordering, near misses**
- ✅ must-dos weigh double and results sort by status then score
- ✅ ties break by creation time, deterministically
- ✅ near miss = one more yes would have matched

**equity meter, compromise, compatibility map**
- ✅ equity = share of my must-dos that made it
- ✅ anyone with zero equity is offered their best near miss
- ✅ agreement by category over fully swiped cards
- ✅ finished swipers are the deck decision’s respondents

**deck builder**
- ✅ skips swiped cards and interleaves categories
- ✅ vibes put matching categories first; member/link cards surface early within a category
- ✅ progress counts only this deck
- ✅ two vetoes max

### `__tests__/contentFilter.test.ts` — 29 tests


****
- ✅ stops "fuck this"
- ✅ stops "You FUCKING idiot"
- ✅ stops "sh1t"
- ✅ stops "f.u.c.k you"
- ✅ stops "f u c k"
- ✅ stops "fuuuuck"
- ✅ stops "what a b!tch"
- ✅ stops "fück"
- ✅ stops "fu​ck"
- ✅ stops "kys"
- ✅ stops "go kill yourself"
- ✅ stops "asshole!"
- ✅ stops "a$$hole"
- ✅ allows "Meet in Scunthorpe"
- ✅ allows "Essex and Sussex"
- ✅ allows "cocktails at 7"
- ✅ allows "Dick and Fanny"
- ✅ allows "grape juice"
- ✅ allows "class assessment"
- ✅ allows "Shiitake ramen"
- ✅ allows "spicy noodles"
- ✅ allows "the Raptors game"
- ✅ allows "Gate B12 at 14:05!"
- ✅ allows "a b c d"
- ✅ allows "寿司 🍣"
- ✅ allows ""
- ✅ allows null
- ✅ every form that others can read uses it
- ✅ an offensive name arriving from the server is not shown

### `__tests__/contrast.test.ts` — 23 tests


**light**
- ✅ every text colour is at least 4.5:1 on every background
- ✅ text on filled controls is at least 4.5:1
- ✅ quieter text on a primary-filled card is at least 4.5:1
- ✅ the tour spotlight stands out from the dimmed screen
- ✅ outlines are at least 3:1 against the surfaces they separate

**dark**
- ✅ every text colour is at least 4.5:1 on every background
- ✅ text on filled controls is at least 4.5:1
- ✅ quieter text on a primary-filled card is at least 4.5:1
- ✅ the tour spotlight stands out from the dimmed screen
- ✅ outlines are at least 3:1 against the surfaces they separate

**light + stronger contrast**
- ✅ every text colour is at least 4.5:1 on every background
- ✅ text on filled controls is at least 4.5:1
- ✅ quieter text on a primary-filled card is at least 4.5:1
- ✅ the tour spotlight stands out from the dimmed screen
- ✅ outlines are at least 3:1 against the surfaces they separate

**dark + stronger contrast**
- ✅ every text colour is at least 4.5:1 on every background
- ✅ text on filled controls is at least 4.5:1
- ✅ quieter text on a primary-filled card is at least 4.5:1
- ✅ the tour spotlight stands out from the dimmed screen
- ✅ outlines are at least 3:1 against the surfaces they separate

**sizes**
- ✅ no text style is smaller than 12 points, and body text is at least 16
- ✅ body text has at least 1.5× line spacing
- ✅ the standard touch target is at least 48 points

### `__tests__/copilot.test.ts` — 59 tests


**parsePrompt — understanding a typed or dictated plan**
- ✅ interests, pace, budget and energy
- ✅ negation: "no museums" lowers museums instead of raising them
- ✅ who is coming implies what to avoid
- ✅ budget words: “moderate budget” is not “on a budget”
- ✅ keeps specific keywords for matching place names
- ✅ empty input is harmless

**buildProfile**
- ✅ prompt overrides quiz; group comfort zone caps the budget
- ✅ private needs become things to avoid
- ✅ chips summarise the profile

**rankSuggestions**
- ✅ loves and keywords push cards up, with reasons
- ✅ avoid tags and over-budget cards sink
- ✅ group swipes count: matches rise, vetoed/rejected disappear
- ✅ shared costs are split per person
- ✅ different seeds can reorder near-ties but never invent cards

**buildPlan**
- ✅ fills slots that suit the pace and never creates conflicts
- ✅ respects existing itinerary items and the day budget
- ✅ slots nudge around existing plans instead of giving up
- ✅ early birds start earlier than night owls; each day gets a theme

**a plan for every day of the trip**
- ✅ chill, budget 1, early: every day has things to do, lunch and dinner
- ✅ chill, budget 1, balanced: every day has things to do, lunch and dinner
- ✅ chill, budget 1, night: every day has things to do, lunch and dinner
- ✅ chill, budget 2, early: every day has things to do, lunch and dinner
- ✅ chill, budget 2, balanced: every day has things to do, lunch and dinner
- ✅ chill, budget 2, night: every day has things to do, lunch and dinner
- ✅ chill, budget 3, early: every day has things to do, lunch and dinner
- ✅ chill, budget 3, balanced: every day has things to do, lunch and dinner
- ✅ chill, budget 3, night: every day has things to do, lunch and dinner
- ✅ chill, budget 4, early: every day has things to do, lunch and dinner
- ✅ chill, budget 4, balanced: every day has things to do, lunch and dinner
- ✅ chill, budget 4, night: every day has things to do, lunch and dinner
- ✅ balanced, budget 1, early: every day has things to do, lunch and dinner
- ✅ balanced, budget 1, balanced: every day has things to do, lunch and dinner
- ✅ balanced, budget 1, night: every day has things to do, lunch and dinner
- ✅ balanced, budget 2, early: every day has things to do, lunch and dinner
- ✅ balanced, budget 2, balanced: every day has things to do, lunch and dinner
- ✅ balanced, budget 2, night: every day has things to do, lunch and dinner
- ✅ balanced, budget 3, early: every day has things to do, lunch and dinner
- ✅ balanced, budget 3, balanced: every day has things to do, lunch and dinner
- ✅ balanced, budget 3, night: every day has things to do, lunch and dinner
- ✅ balanced, budget 4, early: every day has things to do, lunch and dinner
- ✅ balanced, budget 4, balanced: every day has things to do, lunch and dinner
- ✅ balanced, budget 4, night: every day has things to do, lunch and dinner
- ✅ packed, budget 1, early: every day has things to do, lunch and dinner
- ✅ packed, budget 1, balanced: every day has things to do, lunch and dinner
- ✅ packed, budget 1, night: every day has things to do, lunch and dinner
- ✅ packed, budget 2, early: every day has things to do, lunch and dinner
- ✅ packed, budget 2, balanced: every day has things to do, lunch and dinner
- ✅ packed, budget 2, night: every day has things to do, lunch and dinner
- ✅ packed, budget 3, early: every day has things to do, lunch and dinner
- ✅ packed, budget 3, balanced: every day has things to do, lunch and dinner
- ✅ packed, budget 3, night: every day has things to do, lunch and dinner
- ✅ packed, budget 4, early: every day has things to do, lunch and dinner
- ✅ packed, budget 4, balanced: every day has things to do, lunch and dinner
- ✅ packed, budget 4, night: every day has things to do, lunch and dinner
- ✅ real places are spread over the trip, and used once
- ✅ neighbouring days differ
- ✅ a day that is already booked solid is left alone

****
- ✅ dinners, mornings and sunsets land at the right time of day
- ✅ when places come best-known first, the famous one leads

### `__tests__/copilotService.test.ts` — 2 tests


****
- ✅ even offline with an empty deck, all ten days reach the itinerary
- ✅ planning again replaces the last plan and keeps what someone changed

### `__tests__/eraseTraveler.test.ts` — 4 tests


****
- ✅ removes what the person wrote and nothing of anyone else’s
- ✅ hands the trip to the longest-standing member and unpins my announcement
- ✅ keeps expense totals and splits, but not the name
- ✅ blocked authors are filtered out; nothing changes when nobody is blocked

### `__tests__/flightSearch.test.ts` — 36 tests


**time zones**
- ✅ local time round-trips through UTC, across midnight and at fractional offsets
- ✅ the same instant reads differently in different zones

**finding airports**
- ✅ a place near an airport takes its code and time zone, but keeps its own name
- ✅ a place far from every airport has no code and a time zone from its longitude

**sample flights**
- ✅ the same search always returns the same flights, with unique ids
- ✅ places too close together get no flights
- ✅ every flight leaves on the searched day and its times agree with its duration
- ✅ connections chain: each plane leaves after the last one lands, by the layover
- ✅ flight time grows with distance and looks realistic
- ✅ a small island airport has no long-haul nonstops
- ✅ fares are whole dollars, cheapest first; business costs more than economy
- ✅ the airlines are made up

**labels**
- ✅ stops read naturally

**filters and sorting**
- ✅ with no filters every flight is kept
- ✅ stops, departure time and price each narrow the list
- ✅ each sort orders the list as its name says
- ✅ filtering never changes the list it was given
- ✅ the filter count ignores the sort order
- ✅ the cheapest and the fastest flights are badged
- ✅ price limits fit the results: rising, whole $50, below the dearest flight

**the search form**
- ✅ a complete form has no problems
- ✅ missing places, places too close, and dates outside the trip are each caught
- ✅ a day either side of the trip is allowed, and one-way trips ignore the return
- ✅ a day that has already passed cannot be searched, and a trip that is over has nothing left
- ✅ problems are reported in the order the fields appear

**the booking draft**
- ✅ opening the same trip again resumes; another trip starts over
- ✅ a round trip is ready once both legs are chosen; a one-way once the outbound is
- ✅ changing the route, date, travelers or cabin clears both choices; changing only the return clears the return
- ✅ moving the departure past the return moves the return along
- ✅ a return that leaves before the outbound lands is refused, and dropped if the outbound changes
- ✅ totals add each leg’s chosen fare and multiply by travelers
- ✅ reset empties it

**flights on the plan**
- ✅ a chosen flight becomes a proposed, per-person flight item on the day it leaves
- ✅ it passes the flight rules: a day of slack each side, long-haul length allowed
- ✅ flights are not checked for overlaps or walking time with the day’s plans
- ✅ a flight into the trip misses the plans before it lands; a flight home misses the plans after it leaves

### `__tests__/homeFeed.test.ts` — 25 tests


**people I have blocked**
- ✅ their messages, stories and hearts are gone from Home, and so are they from the story row
- ✅ shared bills stay, with their name, because the trip still has to add up
- ✅ nothing is copied when nobody is blocked

**story people**
- ✅ I come first, then new stories (latest first), then seen ones, then the rest by name
- ✅ a story holds the last week, oldest first, and says whether any of it is new
- ✅ my own story is never "new" to me
- ✅ someone on two trips appears once, with posts from both
- ✅ people who left, and posts Trip Burn has expired, are gone

**activity**
- ✅ what the crew did, newest first, and never my own
- ✅ a heart on my story counts; a heart on someone else’s does not
- ✅ stops at 30 days, leaves out the founding organizer and caps the list
- ✅ the bell counts only what came after I last looked
- ✅ last active is the latest thing anyone did

**hearts**
- ✅ turn on and off without touching the others
- ✅ keep the newest 300, but always the trip
- ✅ who loved it, ignoring people who left and broken records
- ✅ reads like a sentence

****
- ✅ a story reply says what it answers, so it makes sense in the group chat
- ✅ time ago

**the ask bar**
- ✅ nothing typed, nothing offered
- ✅ a TikTok or Instagram link becomes an idea for the deck, and nothing else
- ✅ an unsafe link says why instead of searching for it
- ✅ my trips by name or place come first, then planning a new one
- ✅ an invite code is offered first when it must be a code, second when it could be a city
- ✅ needs letters to be a place

### `__tests__/homeStore.test.ts` — 3 tests


****
- ✅ seen stories and the bell are remembered per account
- ✅ marking what is already seen changes nothing, and the bell never goes back
- ✅ keeps the newest 400 and survives broken storage

### `__tests__/importCore.test.ts` — 34 tests


**checkFetchUrl: the server only fetches public https pages**
- ✅ rejects http://www.tiktok.com/@a/video/123456
- ✅ rejects https://127.0.0.1/
- ✅ rejects https://10.0.0.5/x
- ✅ rejects https://192.168.1.4/
- ✅ rejects https://169.254.169.254/latest/meta-data
- ✅ rejects https://[::1]/
- ✅ rejects https://localhost/
- ✅ rejects https://printer.local/
- ✅ rejects https://db.internal/
- ✅ rejects https://user:pw@example.com/
- ✅ rejects https://example.com:8443/
- ✅ rejects not a url
- ✅ accepts an ordinary public https link

**oembedUrl**
- ✅ TikTok and YouTube have public oEmbed; other sites none

**extractPageMeta**
- ✅ reads open-graph tags, decodes entities, strips scripts and styles
- ✅ caps the text at 4000 characters
- ✅ falls back to <title> and copes with nothing

**schemas and prompts**
- ✅ every object in both schemas is closed
- ✅ the place prompt names the trip and forbids guessing
- ✅ the booking prompt gives the trip dates and forbids invention

**isPrivateIp: resolved addresses are checked too**
- ✅ 127.0.0.1 is private
- ✅ 10.1.2.3 is private
- ✅ 172.20.0.1 is private
- ✅ 192.168.0.9 is private
- ✅ 169.254.169.254 is private
- ✅ 100.64.0.1 is private
- ✅ 0.0.0.0 is private
- ✅ ::1 is private
- ✅ fd00::1 is private
- ✅ fe80::1 is private
- ✅ ::ffff:10.0.0.1 is private
- ✅ 8.8.8.8 is public
- ✅ 151.101.1.69 is public
- ✅ 2606:4700::1111 is public

### `__tests__/importService.test.ts` — 9 tests


**importLink**
- ✅ sends the link and destination, and locates each place, preferring the matching country
- ✅ no match on the map → place is null, the candidate is still offered
- ✅ a far-away match is flagged and a deck duplicate is marked
- ✅ a bad link never reaches the server
- ✅ server messages, like the daily limit, pass through as they are

**importBooking**
- ✅ sends exactly one input with the trip dates and returns plan rows
- ✅ nothing to send → a clear message

**importedPlaceCard**
- ✅ a located place becomes a deck card with its map point and photo
- ✅ an unlocated place keeps its name and area, with no map point

### `__tests__/itinerary.test.ts` — 24 tests


**geo**
- ✅ known distances within 2%
- ✅ walking switches to transit for long hops; missing coordinates skip the check

**schedule validation**
- ✅ the spec example: Colosseum at 09:00 after the Vatican ends at 08:50
- ✅ overlaps are refused with the other item’s times
- ✅ travel into the NEXT item is also checked
- ✅ no coordinates → no travel check, only overlap
- ✅ past midnight is refused
- ✅ lodging spans days and never clashes
- ✅ findIssues reports every problem, including ones hidden behind a long item
- ✅ cancelled items are ignored
- ✅ suggests the first free slot
- ✅ semantic validators: within trip, lodging range, durations
- ✅ deck close turns accepted cards into unscheduled proposals, once

**ghost prevention**
- ✅ open → warning → deadline
- ✅ deadline with silent members → auto opt-out, and they stop counting
- ✅ deadline with everyone answered → locked; grace period ends → locked
- ✅ derivation is pure and idempotent
- ✅ organizer lock opts out the silent ones immediately
- ✅ per-head cost rises when a ghost drops out (the villa demo)
- ✅ explicit "out" always counts; per-person costs never change
- ✅ reopen resets the lock and counts reopenings
- ✅ deadline validators

**ripple effect**
- ✅ cancelling an item opens a gap and suggests the best near-miss that fits
- ✅ moving an item reports newly created conflicts

### `__tests__/legal.test.ts` — 6 tests


****
- ✅ docs/privacy-policy.md matches the in-app text
- ✅ docs/terms.md matches the in-app text
- ✅ the policy names every outside service the code talks to, and gives a contact
- ✅ the support page shows the same contact email
- ✅ sign-up requires the terms, and both documents open signed in or out
- ✅ a production build is refused while the contact email is a placeholder

### `__tests__/licenses.test.ts` — 3 tests


**licenses & credits**
- ✅ every runtime and dev dependency is listed with a license
- ✅ no package is listed with an unknown license
- ✅ bundled photos and icons exist and are credited

### `__tests__/lifecycle.test.ts` — 16 tests


**deriveStage**
- ✅ dream before anything is decided
- ✅ plan once the deck closes, an item is confirmed, or the organizer says so
- ✅ go from the first day through the last day
- ✅ remember after the end date, or when the organizer ends it early
- ✅ filters map stages to chips
- ✅ home order: ongoing, then soonest upcoming, then most recent past
- ✅ day number only during the trip

**dates**
- ✅ day arithmetic is DST-proof
- ✅ validates real calendar days only
- ✅ formats ranges and times

**invite codes**
- ✅ six characters from the unambiguous alphabet
- ✅ every byte value maps without bias (256 is a multiple of 32)
- ✅ normalizes what people type
- ✅ validator rejects short or ambiguous codes with a helpful message

**trip validation**
- ✅ names and destinations
- ✅ dates must be ordered, at most 30 days, and not already over

### `__tests__/lightDefault.test.ts` — 3 tests


**new users start in light mode**
- ✅ a fresh install opens in light, whatever the phone is set to
- ✅ a new account on a phone left on Dark is greeted in light
- ✅ a returning user signing in keeps the palette they chose

### `__tests__/money.test.ts` — 20 tests


**splitter**
- ✅ equal splits always sum to the bill, for 1–9 people and awkward amounts
- ✅ leftover cents go deterministically in uid order
- ✅ percent split uses largest remainder
- ✅ itemized: lines shared equally, tax/tip proportional to subtotal
- ✅ computeSplit dispatches by mode
- ✅ joining an open bill re-splits it among everyone
- ✅ split validators

**settle up**
- ✅ net balances always sum to zero
- ✅ at most N−1 transfers that clear every balance
- ✅ deterministic and payments reduce what is owed
- ✅ everyone even → nothing to pay

**quiet budget comfort zone**
- ✅ tier boundaries
- ✅ the spec demo: $80 and $200 caps → "$$ · up to $100/day · 2 of 2"
- ✅ the shared document never holds an amount or a uid
- ✅ counted once per epoch; lowering still lowers the minimum; refresh starts over
- ✅ stretch flags: zone for the group, your cap only for you
- ✅ budget cap validator

**receipt QR payload**
- ✅ round-trips
- ✅ rejects foreign trips, other apps and tampering

**money display**
- ✅ formats cents without float drift

### `__tests__/motion.test.ts` — 4 tests


**animation threading**
- ✅ the scan actually finds UI-thread code
- ✅ no UI-thread block calls a motion helper function
- ✅ the motion file marks its UI-thread functions as worklets
- ✅ no springs or bounces anywhere

### `__tests__/onboarding.test.ts` — 3 tests


**the intro is the first thing signed-out people see**
- ✅ no fixed first screen, which would go stale after signing in or out
- ✅ when the app opens signed out
- ✅ after signing out, and signing in still goes to the tabs

### `__tests__/placePhotos.test.ts` — 15 tests


**what counts as a photo of a place**
- ✅ flags, maps, coats of arms and satellite pictures are never used
- ✅ a real photo is used
- ✅ a country whose Wikipedia image is its flag gets no photo from it, but keeps its article
- ✅ countries and regions fall back to their "Tourism in" article photo
- ✅ a "Tourism in" article that redirects to a bigger place is not used (Bali is not all of Indonesia)
- ✅ a sight whose Wikipedia image is a map keeps no photo

**the bundled photos belong to one place each**
- ✅ Rome in another country is not Rome, Italy

**a trip’s cover**
- ✅ a trip to a bundled destination shows that destination, whatever cover key it saved
- ✅ any other trip never borrows a bundled city’s photo
- ✅ a saved real photo is shown; a saved flag is not

**finding a photo for a chosen place**
- ✅ uses the place’s own Wikipedia photo when it is a real one
- ✅ a country with a flag gets its tourism photo instead
- ✅ with no photo of its own, uses the best-known sight there
- ✅ a same-named place far away is not used
- ✅ nothing real found means no photo at all

### `__tests__/placesAndSpending.test.ts` — 14 tests


**destination search**
- ✅ Photon results become clean suggestions (no streets, no duplicates)
- ✅ a Wikipedia photo is only used when the article is really about this place
- ✅ offline fallback searches the bundled list (accent-insensitive)
- ✅ ranking puts the famous city above small towns with the same prefix
- ✅ locator maps, emblems and logos are not used as place photos
- ✅ bundled destinations keep their curated decks

**nearby attractions**
- ✅ keeps visitable places, drops stations, battles and wards
- ✅ ranks by relevance, de-duplicates, stays within range, varies categories
- ✅ local ideas are tailored to the destination

**spending analytics**
- ✅ categorises by explicit category, then emoji, then words
- ✅ category totals for the group and for me
- ✅ per-day spend and summary

****
- ✅ famous places come before merely relevant ones, without repeats
- ✅ stadiums, administrative districts and lost buildings are not things to visit

### `__tests__/profile.test.ts` — 11 tests


**Validator.displayName**
- ✅ accepts names in any language with spaces, apostrophes and hyphens
- ✅ rejects too short, too long, digits and symbols
- ✅ strips markup characters before validating

**Validator.vibes**
- ✅ requires 1–3 unique, known vibes

**Validator.passwordStrength**
- ✅ scores from too weak to excellent

**vibe rules**
- ✅ toggleVibe enforces the max and returns the same array when full
- ✅ sanitizeVibes drops unknown and duplicate ids and caps the list
- ✅ sanitizePace falls back to balanced

**parseProfile**
- ✅ returns null when there is no avatar
- ✅ repairs a corrupted record instead of crashing
- ✅ keeps valid data and always uses the caller’s uid

### `__tests__/receipt.test.ts` — 38 tests


**parseAmount**
- ✅ reads 12.00 as 1200 cents
- ✅ reads $47.80 as 4780 cents
- ✅ reads $ 1,234.56 as 123456 cents
- ✅ reads 12,50 as 1250 cents
- ✅ reads € 9,90 as 990 cents
- ✅ reads 1.234,56 as 123456 cents
- ✅ reads TOTAL USD 18.00 as 1800 cents
- ✅ reads Total: 18.00 as 1800 cents
- ✅ reads -2.00 as -200 cents
- ✅ reads 2.00- as -200 cents
- ✅ reads Qty 2 100.00 as 10000 cents
- ✅ finds no price in 12/14/2026 19:32
- ✅ finds no price in 14.12.2026
- ✅ finds no price in Tel 555-0123
- ✅ finds no price in TAX 8.25%
- ✅ finds no price in Table 12
- ✅ finds no price in Order #4471
- ✅ finds no price in 
- ✅ takes the right-most price on a row

**parseReceipt**
- ✅ finds the exact total
- ✅ confirms the total because subtotal and tax add up to it
- ✅ lists the items in order, with quantities kept readable
- ✅ names the place from the top line, skipping address, phone and date
- ✅ pairs names and prices even when the photo is a little tilted
- ✅ ignores cash handed over and change given back
- ✅ uses the total after the tip when the receipt has both
- ✅ does not mistake "total savings" or an item count for the total
- ✅ reads a total written as "Amount due" with tax included
- ✅ reads OCR that turned the O in TOTAL into a zero
- ✅ adds subtotal, tax and tip when there is no total line
- ✅ falls back to the sum of the items when nothing else is printed
- ✅ handles comma decimals on a European receipt
- ✅ finds nothing in a photo with no prices
- ✅ finds nothing in an empty photo

**receiptNote**
- ✅ says the total adds up when the parts match it
- ✅ asks for a check when the total could not be confirmed
- ✅ explains when nothing was found

****
- ✅ receiptNote does not count tax twice when the item prices already include it

### `__tests__/remember.test.ts` — 14 tests


**needs**
- ✅ aggregates counts and never names people who chose to stay anonymous
- ✅ activity tags that clash with group needs get flagged
- ✅ unknown flags from storage are dropped

**checklist**
- ✅ progress and ordering
- ✅ templates adapt to destination and trip length

**story board**
- ✅ groups by day in time order with the first place as the chapter title
- ✅ recap stats
- ✅ dates outside the trip are a warning, not an error
- ✅ thumbnail size cap

**link intake**
- ✅ accepts TikTok and Instagram links
- ✅ rejects http, lookalike hosts and non-content pages

**trip burn**
- ✅ schedule and countdown (spec demo: "Location data deletes in 6 days")
- ✅ story board kept by default, TTL only when the group opts out
- ✅ policy validation

### `__tests__/saved.test.ts` — 6 tests


**saved stays and flights**
- ✅ saves, then unsaves the same listing
- ✅ keeps the same listing separately for different trips
- ✅ does not confuse a stay and a flight with the same id
- ✅ splits a trip’s items by kind, newest first
- ✅ caps each trip and drops the oldest first
- ✅ ignores malformed storage instead of crashing

### `__tests__/site.test.ts` — 4 tests


****
- ✅ the website’s support page carries all of docs/support.md
- ✅ the website’s privacy page carries all of docs/privacy-policy.md
- ✅ the website’s terms page carries all of docs/terms.md
- ✅ the reset email opens the site’s password page

### `__tests__/socialLinks.test.ts` — 8 tests


**socialLinks**
- ✅ builds a WhatsApp click-to-chat link with the message encoded
- ✅ builds an X post intent and appends cleaned hashtags
- ✅ keeps X posts within 280 characters, hashtags included
- ✅ caps WhatsApp prefills
- ✅ never splits an emoji when trimming
- ✅ collapses whitespace and rejects empty messages
- ✅ routes by target
- ✅ writes the invite and recap messages

### `__tests__/splash.test.ts` — 13 tests


**the branded splash screen**
- ✅ shows the tagline exactly as written
- ✅ the plane flies the way its nose points: up and to the right
- ✅ the flight starts in place and ends fully off a phone screen
- ✅ it takes off slowly and speeds up, like a real plane

**the branded splash screen › the trail follows the plane**
- ✅ before take-off there is no extra trail
- ✅ the trail runs from where the logo’s trail ends right up to the plane’s tail
- ✅ it points the way the plane flies and grows as the plane goes

**the branded splash screen**
- ✅ the plane cut-out sits in the top-right of the logo
- ✅ Reduce Motion skips the settle and the flight, and only fades
- ✅ the plane settles back briefly before it launches, then flies
- ✅ the logo dissolves before the background lifts, so it never ghosts over the app
- ✅ the gold sheen crosses the logo once, and finishes before the plane takes off
- ✅ long enough to read the tagline, short enough not to slow anyone down

### `__tests__/staySearch.test.ts` — 17 tests


**stay pricing**
- ✅ nights run from check-in to check-out, and never drop below one
- ✅ the total is the nightly rate times the nights, in cents

**stay filters**
- ✅ with no filters every listing is kept
- ✅ kind, price cap and minimum rating each narrow the list, and combine
- ✅ a price cap includes a listing priced exactly at the cap
- ✅ sorting by price is cheapest first, by rating is best first
- ✅ the recommended order puts a poorly rated, expensive stay last
- ✅ filtering does not change the list it was given
- ✅ the filter count ignores the sort order

**map region**
- ✅ every point sits inside the region
- ✅ with no points it centres on the fallback
- ✅ a single point still gets a usable zoom

**sample listings**
- ✅ the same search always returns the same listings
- ✅ a different destination returns different listings
- ✅ ids and names are unique
- ✅ every listing is near the destination, sensibly priced and rated, and marked as a sample
- ✅ both hotels and rentals appear

### `__tests__/supabaseAuth.test.ts` — 16 tests


**friendlySupabaseError**
- ✅ invalid_credentials
- ✅ user_already_exists
- ✅ email_exists
- ✅ weak_password
- ✅ over_request_rate_limit
- ✅ over_email_send_rate_limit
- ✅ email_address_invalid
- ✅ email_not_confirmed
- ✅ user_banned
- ✅ something_new
- ✅ no connection
- ✅ never shows the server’s raw text

**mapSupabaseUser**
- ✅ uses the name saved at sign-up, then the email’s first part, then Traveler

**signUpOutcome**
- ✅ signed in right away when the project doesn’t ask for email confirmation
- ✅ asks the person to confirm their email when there is no session yet
- ✅ an already-registered email comes back with no identities

### `__tests__/supabaseBackend.test.ts` — 6 tests


****
- ✅ a whole trip loads even past the server’s 1000-row page size
- ✅ rows are written against their real keys; an invite is never overwritten
- ✅ server refusals keep their code so sync drops them; lost connections are retried
- ✅ updateIf only succeeds when the row was still at the expected version
- ✅ insertIfAbsent reports “already there” instead of failing
- ✅ joining goes through the server’s join_trip check

### `__tests__/supabaseConfig.test.ts` — 8 tests


**isSupabaseConfiguredFor**
- ✅ a project URL with a publishable or anon key turns online mode on
- ✅ missing, placeholder or insecure settings keep demo mode
- ✅ a secret key is never accepted, so it can’t ship inside the app
- ✅ forcing demo mode wins (no-internet venue backup)

**chunkedStorage (sign-in kept in the phone’s secure storage)**
- ✅ round-trips a session bigger than one secure-storage slot
- ✅ a shorter session replaces a longer one without leftovers
- ✅ removing clears every piece; a missing or damaged entry reads as signed out
- ✅ keys are made safe for secure storage

### `__tests__/supabaseRls.test.ts` — 28 tests


**reading**
- ✅ outsiders and signed-out visitors see nothing
- ✅ invite codes can’t be listed by members either

**join_trip**
- ✅ join_trip normalizes and rejects unknown codes
- ✅ joining twice keeps one seat, and you can’t make yourself organizer
- ✅ signed-out visitors can’t call it
- ✅ nobody can join by editing the trip row

**trips**
- ✅ a new trip starts with only its creator, who must be its organizer; only they delete it
- ✅ a member’s copy of the trip can’t change it, but they can leave
- ✅ a stale organizer copy never drops someone who just joined
- ✅ an organizer who leaves hands the trip to the member they made organizer
- ✅ when the last person leaves, the trip and everything in it is deleted
- ✅ I can save my own hearts, but not put them in someone else’s name
- ✅ travelers can’t remove each other
- ✅ the organizer removes someone marked as left

**trip documents**
- ✅ swipes and vetoes are your own, by id
- ✅ the comfort zone only goes down within a round, and only the organizer starts a new round
- ✅ decisions are organizer-only
- ✅ expenses need a whole positive amount; only payer or organizer change it or delete it
- ✅ messages are yours, at most 500 characters, and can’t be edited
- ✅ Trip Burn: the server deletes posts whose time is up, and only those
- ✅ posts: thumbnails are capped; the organizer may edit or remove any post
- ✅ needs: a named entry must be your own; no extra fields
- ✅ members: only the organizer changes roles or other people’s rows
- ✅ shared lists are open to every member and closed to outsiders

**invites and profiles**
- ✅ only the organizer creates or deletes codes; nobody edits them
- ✅ anyone signed in reads profiles; only you write yours

**AI import daily cap**
- ✅ only the server counts imports; signed-in people can’t call the counter or read the table
- ✅ the count stops one past the limit

### `__tests__/supabaseRows.test.ts` — 6 tests


**refFor**
- ✅ maps each synced path to its table
- ✅ device-only, unknown and malformed paths have no row

**toRow / fromRow**
- ✅ trips lift members and organizer into columns for row level security
- ✅ every table round-trips back to the same path and document
- ✅ undefined fields are dropped and a missing stamp becomes 0
- ✅ invites keep only the trip id

### `__tests__/supabaseSync.test.ts` — 21 tests


**upload**
- ✅ outbox survives reload and sends in order
- ✅ a change the server refuses is dropped instead of blocking the queue
- ✅ a network failure keeps the change and retries later
- ✅ deletes are sent as deletes; device-only paths never leave the phone

**download**
- ✅ start loads my trips and everything in them, and drops trips I’m no longer on
- ✅ a trip created on this phone but not uploaded yet is kept
- ✅ a trip or item saved while a catch-up is under way isn’t removed by that catch-up’s older list
- ✅ live changes arrive: insert, update, delete
- ✅ remote delete of trip drops its tree
- ✅ pending local write is not overwritten by remote
- ✅ a trip that appears live (joined on another phone) brings its contents

**a new trip reaches the server whole**
- ✅ nothing is lost, even when the change ids sort backwards and the first try fails
- ✅ a trip that already lost its organizer’s entry and invite code gets both back
- ✅ a healthy trip, and someone else’s invite code, are left alone

**online-only operations**
- ✅ joinByCode returns null for unknown code
- ✅ joinByCode loads the trip right away
- ✅ transact retries on a stale updated_at
- ✅ transact creates the document when it doesn’t exist yet

**block list**
- ✅ loads my blocks and forgets ones removed on another phone
- ✅ trips still sync, and the phone keeps its list, when blocks can’t be read
- ✅ a block is a row that names both people

### `__tests__/supabaseWiring.test.ts` — 5 tests


**per-person cache on the phone**
- ✅ online accounts each get their own database file; demo mode shares one
- ✅ an odd user id can’t reach outside the app’s folder

**Firebase is fully gone**
- ✅ no app code imports firebase
- ✅ firebase is not a dependency and its config files are removed

****
- ✅ no secret Supabase key is in the app, its settings or the docs

### `__tests__/sync.test.ts` — 16 tests


**outbox**
- ✅ coalesces to the newest state per document (idempotent replay)
- ✅ never replaces the op that is currently being sent
- ✅ device-only paths never enter the outbox
- ✅ FIFO: the oldest due op goes first
- ✅ changes made in the same millisecond go in the order they were made, whatever their ids
- ✅ a new trip edited before it uploads still goes ahead of its contents
- ✅ while a trip waits to retry, its contents wait too, and other trips carry on
- ✅ deleting a trip sends its contents first, and leaving sends the member entry first
- ✅ exponential backoff, capped
- ✅ last-write-wins, but never over an unsent local change

**DocStore**
- ✅ reads are synchronous and lists are stable until the collection changes
- ✅ local writes reach persistence and the outbox; remote writes only persistence
- ✅ update merges and always moves updatedAt forward
- ✅ subscribers hear about their collection only, once per batch
- ✅ removeTree syncs deletes; dropTree forgets silently
- ✅ remote changes respect pending local edits

### `__tests__/tour.test.ts` — 19 tests


**which tips are due**
- ✅ an unseen set is due, and not after it is seen
- ✅ skip all turns every set off, show all again turns them back on
- ✅ markSeen is idempotent and does not mutate its input

**reading stored state**
- ✅ tolerates nothing stored and junk
- ✅ a valid state round-trips

**where the tip card goes**
- ✅ below a target near the top
- ✅ above a target near the bottom
- ✅ centred when there is no target
- ✅ a tall Easy-mode card on a short phone stays on screen
- ✅ x centres on the target but stays inside the screen

**the spotlight window**
- ✅ pads the target and caps the corner radius
- ✅ a target counts as visible only when most of it is on screen

**scrollOffsetFor**
- ✅ leaves the scroll alone when the element is already comfortably in view
- ✅ scrolls down so an element below the fold sits a third of the way down
- ✅ scrolls up for an element above the view, never past the top
- ✅ a tall element is brought to the top of the view

**sameRect**
- ✅ treats rects within a pixel as the same, so a finished scroll counts as settled
- ✅ a rect still moving is not the same
- ✅ a missing rect is never the same

### `__tests__/tourContent.test.ts` — 34 tests


****
- ✅ there is one tip set for each screen, with unique ids
- ✅ the intro has 6 steps, starting with a welcome that points at nothing
- ✅ trips has 2–4 steps (or 1 where allowed)
- ✅ createTrip has 2–4 steps (or 1 where allowed)
- ✅ joinTrip has 2–4 steps (or 1 where allowed)
- ✅ tripOverview has 2–4 steps (or 1 where allowed)
- ✅ tripSettings has 2–4 steps (or 1 where allowed)
- ✅ deck has 2–4 steps (or 1 where allowed)
- ✅ groupDeck has 2–4 steps (or 1 where allowed)
- ✅ copilot has 2–4 steps (or 1 where allowed)
- ✅ plan has 2–4 steps (or 1 where allowed)
- ✅ itemEditor has 2–4 steps (or 1 where allowed)
- ✅ decision has 2–4 steps (or 1 where allowed)
- ✅ budget has 2–4 steps (or 1 where allowed)
- ✅ addExpense has 2–4 steps (or 1 where allowed)
- ✅ scanReceipt has 2–4 steps (or 1 where allowed)
- ✅ budgetCap has 2–4 steps (or 1 where allowed)
- ✅ settleUp has 2–4 steps (or 1 where allowed)
- ✅ feed has 2–4 steps (or 1 where allowed)
- ✅ checklist has 2–4 steps (or 1 where allowed)
- ✅ book has 2–4 steps (or 1 where allowed)
- ✅ flightResults has 2–4 steps (or 1 where allowed)
- ✅ storyBoard has 2–4 steps (or 1 where allowed)
- ✅ recap has 2–4 steps (or 1 where allowed)
- ✅ profile has 2–4 steps (or 1 where allowed)
- ✅ needs has 2–4 steps (or 1 where allowed)
- ✅ editVibes has 2–4 steps (or 1 where allowed)
- ✅ every step plays a demo that exists
- ✅ copy is short and tidy
- ✅ each target belongs to its own screen (or the tab bar)
- ✅ every Help & features area is covered by a tip

**wiring (source scan)**
- ✅ every set is started by exactly one useScreenTips call
- ✅ every step target is wrapped by a TourTarget
- ✅ no TourTarget id goes unused

### `__tests__/tourDemos.test.ts` — 1 tests


****
- ✅ there are 28 mini-demos, each with its own id

### `__tests__/tourStore.test.ts` — 11 tests


**the intro tour**
- ✅ runs after a sign-up and is remembered for that account
- ✅ sign-up queues the intro before the new account has loaded
- ✅ never runs after a plain log-in
- ✅ switching account clears what was running and pending

**screen tips**
- ✅ only one set runs at a time
- ✅ a sheet or modal holds tips back until it closes
- ✅ a finished set does not run again
- ✅ skip all stops every set; show all again brings them back but not the intro
- ✅ next past the last step finishes; back at the first step stays put

**leaving a screen mid-tips**
- ✅ stops that screen’s tips without marking them seen, so they play next visit
- ✅ leaves another screen’s running tips alone

### `__tests__/tripCards.test.ts` — 30 tests


**what each card counts**
- ✅ my share, the crew’s total, and what I paid at the till
- ✅ a card lists only the expenses it counts, so its rows add up to its total

**the trip limit**
- ✅ is the private daily cap times the days of the trip
- ✅ counts everything spent on the trip, deposits paid ahead included
- ✅ going over fills the bar and shows by how much
- ✅ only my card has a limit: the crew never sees one
- ✅ an empty trip and corrupt amounts stay finite

**limit alerts**
- ✅ speak up once, when an expense crosses 80 % or the limit itself

**the back of each card**
- ✅ mine: how it is going, and what is left for each day still to come
- ✅ mine: before the trip, what was paid ahead stands in for a daily average
- ✅ mine: no "left per day" without a limit, over it, or after the trip
- ✅ crew: per person
- ✅ paid: where that leaves me
- ✅ nothing spent: zeros, never NaN

**alert wording**
- ✅ says where that leaves you
- ✅ never prints an amount while amounts are hidden

**trip clock**
- ✅ 2027-06-01 → starts in 9 days
- ✅ 2027-06-09 → starts tomorrow
- ✅ 2027-06-10 → 5 days to go
- ✅ 2027-06-13 → 2 days to go
- ✅ 2027-06-14 → last day
- ✅ 2027-06-15 → trip ended

**the stack**
- ✅ rotates to the card asked for, and wraps around

**the limit slider**
- ✅ stops on whole $5 steps and never leaves its ends
- ✅ stretches to fit a bigger cap set earlier, so opening the sheet never lowers it

**card finishes**
- ✅ the light stage: every text on it reads at 4.5:1
- ✅ the dark stage: every text on it reads at 4.5:1
- ✅ titanium: lettering reads at 4.5:1 on every part of the metal
- ✅ champagne: lettering reads at 4.5:1 on every part of the metal
- ✅ graphite: lettering reads at 4.5:1 on every part of the metal

### `__tests__/validator.test.ts` — 8 tests


**Validator.email**
- ✅ accepts common formats
- ✅ rejects malformed addresses

**Validator.password**
- ✅ requires 8+ chars with letter and number

**Validator.moneyString + toCents**
- ✅ accepts up to 2 decimals
- ✅ rejects invalid money
- ✅ toCents converts without floating point error

**Validator.sanitize**
- ✅ strips control chars, zero-width, and angle brackets

**Validator.dateRange**
- ✅ end must be same day or after start (ISO YYYY-MM-DD)

