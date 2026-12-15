# Sources & references

Standards, platform documentation and background reading used while designing and building the app.

## Accessibility
- W3C, *Web Content Accessibility Guidelines (WCAG) 2.2* — contrast minimum (1.4.3), non-text contrast
  (1.4.11), use of color (1.4.1), target size (2.5.8). https://www.w3.org/TR/WCAG22/
- Google, *Material Design — Accessibility: touch targets (48 × 48 dp)*. https://m3.material.io/foundations/accessible-design
- React Native, *Accessibility* (labels, roles, live regions, accessibility actions). https://reactnative.dev/docs/accessibility
- Apple, *Human Interface Guidelines — Accessibility* (Dynamic Type, Reduce Motion, 44 pt targets). https://developer.apple.com/design/human-interface-guidelines/accessibility
- Deque, *axe-core* accessibility rules (used to audit 23 screens of the web build). https://github.com/dequelabs/axe-core

## Platform & data
- Expo SDK documentation — SQLite, SecureStore, Camera (barcode scanning), ImagePicker,
  ImageManipulator, Sharing, IntentLauncher, FileSystem. https://docs.expo.dev/
- Firebase, *Cloud Firestore Security Rules* and *Time-to-live (TTL) policies*. https://firebase.google.com/docs/firestore
- Firebase, *Authentication with Google on Expo / React Native*. https://firebase.google.com/docs/auth
- Meta for Developers, *Sharing to Stories* (Android intent `com.instagram.share.ADD_TO_STORY`). https://developers.facebook.com/docs/instagram-platform/sharing-to-stories/
- WhatsApp Help Center, *How to use click to chat* (`https://wa.me/?text=` share links). https://faq.whatsapp.com/5913398998672934
- X Developer Platform, *Web Intents* (`https://twitter.com/intent/tweet?text=`). https://developer.x.com/en/docs/x-for-websites/tweet-button/guides/web-intent
- TikTok for Developers, link and share guidelines. https://developers.tiktok.com/

## Travel booking
- IATA, *Airline and airport code search* (three-letter airport codes used in `src/data/airports.ts`). https://www.iata.org/en/publications/directories/code-search/
- IANA time zone database (standard UTC offsets per airport). https://www.iana.org/time-zones
- react-native-maps documentation (MapView, Marker, Expo setup). https://github.com/react-native-maps/react-native-maps
- Flight block time model: great-circle distance ÷ ~810 km/h cruise + ~40 min taxi, climb and descent (typical airline planning figures).

## Algorithms
- Haversine great-circle distance (used for travel-time estimates, with a 1.3× street detour factor).
- Largest-remainder (Hamilton) method — exact-cent apportionment for percent and itemized splits.
- Debt simplification: minimizing the number of transfers is NP-hard (reducible from subset-sum);
  the greedy creditor/debtor match guarantees at most N−1 transfers.
- mulberry32 PRNG — deterministic randomness for avatar shuffles and demo data.

## Design
- Plus Jakarta Sans specimen and license (SIL OFL 1.1). https://fonts.google.com/specimen/Plus+Jakarta+Sans
- Instrument Serif specimen and license (SIL OFL 1.1). https://fonts.google.com/specimen/Instrument+Serif
- Avataaars by Pablo Stanley; DiceBear avatar library. https://www.dicebear.com/styles/avataaars/

## FBLA
- FBLA 2026-27 Mobile Application Development guidelines and rating sheet (topic: *Together We Go:
  Group Trip Planner*).
