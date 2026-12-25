# Licenses, credits and copyright

Atlas — FBLA 2026-27 Mobile Application Development. This file is checked by
`__tests__/licenses.test.ts`: every package in `package.json` must be listed here, so the list can
never fall out of date. The table is generated from each installed package's own `license` field.

## Use of artificial intelligence

FBLA's *National Competitive Events Operations Manual* (2025-26, section 3.1) allows AI tools, and asks
competitors to credit and cite them and to be able to explain how they were used. This is our disclosure.

| Tool | What it was used for |
|---|---|
| **Claude Code** by Anthropic (Claude Opus 5.5, Claude Fable 5.2 and Claude Opus 5.6), Nov. 5 to Dec. 23, 2026 | Writing and testing most of the app's code, and drafting the documents in `docs/`, from the team's directions. |
| **Grok Imagine** by xAI, November 2026 | The travel pictures in `assets/images/` |
| **OpenAI image generation**, Dec. 23, 2026 | The glossy finish on the team’s logo, used for the app icon |
| **Claude API** by Anthropic, inside the app | AI import, only when a traveler asks for it (see Online data services) |

The team chose the features, the name, the logo and the look, gave the design references, tried the app on
phones and in the browser, and decided what was kept, changed or merged. Atlas AI is **not** a language
model: it is a scoring and planning algorithm in `src/logic/copilot.ts`.

## Visual assets

| Asset | Source | License / permission |
|---|---|---|
| Travel photography (`assets/images/*.jpg`: Kyoto, Amalfi, Cappadocia, Rome, Maldives) | Original images generated for this project with Grok Imagine; no stock photos, no real people | Made for this entry with AI (see above) |
| Atlas logo, app icon, adaptive icon, splash, favicon, in-app mark (`assets/brand/*.png`, `assets/*.png`) | The team’s official Atlas logo; icon sizes rendered from it by `scripts/brand-icons.js` | Designed by the team; the glossy version was made with OpenAI’s image generation (see above) |
| Avatars | “Avataaars” by Pablo Stanley, rendered with DiceBear (`@dicebear/avataaars`) | Avataaars: free for personal and commercial use; DiceBear: MIT |
| Icons | Ionicons via `@expo/vector-icons` | MIT |
| Typeface (text) | Plus Jakarta Sans via `@expo-google-fonts/plus-jakarta-sans` | SIL Open Font License 1.1 |
| Typeface (display) | Instrument Serif via `@expo-google-fonts/instrument-serif` | SIL Open Font License 1.1 |
| Activity artwork | System emoji on category gradients, drawn in code | — |

## Online data services (used only when online)

| Service | Used for | License / terms |
|---|---|---|
| Supabase | Accounts, the database and live updates | Supabase Terms of Service; stores what the privacy policy lists |
| Netlify (`atlastrips.netlify.app`) | The public support, privacy, terms and password-reset pages | Netlify Terms of Service |
| Photon by Komoot (`photon.komoot.io`) | Destination search autocomplete | Free public API; data © OpenStreetMap contributors, Open Database License (ODbL). Attribution is shown under the search results. |
| Wikipedia / Wikimedia Commons (`en.wikipedia.org`) | Place photos and famous sights near a destination | Text CC BY-SA 4.0; images under their individual free licenses (mostly CC BY-SA). The app credits “Photo: Wikimedia Commons” wherever these photos appear (search results, trip covers, swipe cards). |
| Anthropic Claude API (`claude-opus-5-5`), called from the `import-ai` Supabase Edge Function | AI import: finding the place in a shared link, and the flights and stays in a pasted confirmation | Anthropic Commercial Terms. Called only when a signed-in user taps Find the place or imports a booking; the link's public text and cover image, or the confirmation, are sent once and not stored by Atlas. The API key lives only in the Edge Function's secrets. |
| TikTok and YouTube oEmbed (`www.tiktok.com/oembed`, `www.youtube.com/oembed`) | Reading a shared post's caption, author and cover image for AI import | The platforms' public oEmbed endpoints; called from the Edge Function, never from the phone. |
| Apple Maps (iOS) / Google Maps (Android) via `react-native-maps` | The map on the stay search screen | Map tiles and data © Apple / Google and their data providers; the map shows its own legal attribution. Only the map's position is sent, never trip or user data. |

Apart from Supabase, Netlify and AI import (above), only what the user types into the destination search (and the chosen place's coordinates) is sent to these
services. They get no account, name, trip or location data.

## Trademarks

Instagram is a trademark of Meta Platforms, Inc. WhatsApp is a trademark of WhatsApp LLC. X is a trademark of X Corp. TikTok is a trademark of ByteDance Ltd. Google is a
trademark of Google LLC. Claude is a trademark of Anthropic, PBC. They are named only to identify share destinations and services; their logos come
from the Ionicons set. This project is not affiliated with or endorsed by any of them.

## Written content

Flight and stay results (hidden in the app until real prices are connected) are **sample data generated on the phone**: the airlines (Skylark Air, Northwind Airways, Bluefin Air,
Lumen Airways, Paper Crane Air), flight numbers, hotels and rentals are fictional and invented on purpose so they cannot be
mistaken for a real company or property. Airport codes and coordinates (`src/data/airports.ts`) are public IATA facts.

App copy, destination catalog descriptions (`src/data/catalog.ts`), demo data and documentation were made for
this project: directed by the team and drafted with Claude Code (see Use of artificial intelligence). Prices in the catalogs are rough estimates for planning, not quotes.

## Runtime dependencies

| Package | Version | License |
|---|---|---|
| `@dicebear/avataaars` | 9.4.2 | Code: MIT · Design: “Avataaars” by Pablo Stanley, free for personal and commercial use |
| `@dicebear/core` | 9.4.3 | MIT |
| `@expo-google-fonts/plus-jakarta-sans` | 0.4.2 | MIT AND OFL-1.1 |
| `@expo-google-fonts/instrument-serif` | 0.4.1 | MIT AND OFL-1.1 |
| `@infinitered/react-native-mlkit-text-recognition` | 5.0.1 | MIT · wraps Google ML Kit Text Recognition (on-device; [ML Kit terms](https://developers.google.com/ml-kit/terms)) |
| `@expo/metro-runtime` | 58.0.19 | MIT |
| `@expo/vector-icons` | 15.1.1 | MIT |
| `@react-native-async-storage/async-storage` | 2.2.0 | MIT |
| `@supabase/supabase-js` | 2.120.1 | MIT · Supabase client (accounts, database, live updates) |
| `react-native-url-polyfill` | 4.0.0 | MIT · full URL support the Supabase client needs on phones |
| `@react-native-community/netinfo` | 12.0.1 | MIT |
| `@react-navigation/bottom-tabs` | 7.21.0 | MIT |
| `@react-navigation/elements` | 2.9.45 | MIT |
| `@react-navigation/native` | 7.5.1 | MIT |
| `@react-navigation/native-stack` | 7.21.0 | MIT |
| `expo` | 58.1.5 | MIT |
| `expo-auth-session` | 58.0.21 | MIT |
| `expo-blur` | 58.0.7 | MIT |
| `expo-camera` | 58.0.15 | MIT |
| `expo-clipboard` | 58.0.4 | MIT |
| `expo-constants` | 58.0.16 | MIT |
| `expo-crypto` | 58.0.9 | MIT |
| `expo-document-picker` | 58.0.5 | MIT |
| `expo-file-system` | 58.0.18 | MIT |
| `expo-font` | 58.0.12 | MIT |
| `expo-haptics` | 58.0.8 | MIT |
| `expo-image` | 58.0.19 | MIT |
| `expo-image-manipulator` | 58.0.16 | MIT |
| `expo-image-picker` | 58.0.10 | MIT |
| `expo-intent-launcher` | 58.0.3 | MIT |
| `expo-linear-gradient` | 58.0.4 | MIT |
| `expo-linking` | 58.0.18 | MIT |
| `expo-secure-store` | 58.0.4 | MIT |
| `expo-sharing` | 58.0.25 | MIT |
| `expo-splash-screen` | 58.0.16 | MIT |
| `expo-sqlite` | 58.0.20 | MIT |
| `expo-status-bar` | 58.0.6 | MIT |
| `expo-web-browser` | 58.1.0 | MIT |
| `react` | 19.3.0 | MIT |
| `react-dom` | 19.3.0 | MIT |
| `react-native` | 0.88.2 | MIT |
| `react-native-gesture-handler` | 3.3.0 | MIT |
| `react-native-maps` | 1.29.11 | MIT |
| `react-native-qrcode-svg` | 6.3.54 | MIT |
| `react-native-reanimated` | 4.7.1 | MIT |
| `react-native-safe-area-context` | 5.11.1 | MIT |
| `react-native-share` | 12.3.1 | MIT |
| `react-native-screens` | 4.31.0 | MIT |
| `react-native-svg` | 15.16.0 | MIT |
| `react-native-view-shot` | 6.1.1 | MIT |
| `react-native-web` | 0.21.4 | MIT |
| `react-native-worklets` | 0.13.3 | MIT |
| `zustand` | 4.5.7 | MIT |

## Development dependencies

| Package | Version | License |
|---|---|---|
| `@babel/core` | 7.29.13 | MIT |
| `@electric-sql/pglite` | 0.6.3 | Apache-2.0 · real Postgres in-process, used only by the database security tests |
| `@react-native/jest-preset` | 0.88.1 | MIT |
| `@types/jest` | 30.0.0 | MIT |
| `@types/react` | 19.3.0 | MIT |
| `babel-plugin-module-resolver` | 5.0.0 | MIT |
| `eslint` | 9.39.5 | MIT |
| `eslint-config-expo` | 58.0.4 | MIT |
| `jest` | 29.7.0 | MIT |
| `jest-expo` | 58.0.18 | MIT |
| `patch-package` | 8.0.1 | MIT |
| `ts-jest` | 29.4.15 | MIT |
| `typescript` | 6.0.3 | Apache-2.0 |
