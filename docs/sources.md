# Works cited

Sources behind Atlas, in MLA style, grouped by what they support. Every link was opened on December 23, 2026.
Where a source supports a claim we make to the judges, the claim is written under it.

## The problem

- Axelton, Karen. "Friends, Fun and Finances: Experian Survey Explores How Travelers Handle Group Vacation
  Costs." *Experian*, 11 July 2025, https://www.experian.com/blogs/ask-experian/survey-financial-stress-of-traveling-with-friends/. Accessed 23 Dec. 2026.
  - Survey of more than 700 U.S. adults who had travelled overnight with friends. One in four said the group sets a
    budget up front; unexpected costs and splitting fairly were the top two sources of stress. *Supports: Quiet
    Budget, trip limit, Settle Up.*
- Lu, Li, et al. "Twenty-Five Years of Hidden Profiles in Group Decision Making: A Meta-Analysis."
  *Personality and Social Psychology Review*, vol. 16, no. 1, 2012, pp. 54–75. *PubMed*, https://pubmed.ncbi.nlm.nih.gov/21896790/. Accessed 23 Dec. 2026.
  - Across 65 studies, groups talked far more about what everyone already knew than about what only one person
    knew. We read the abstract. *Supports: private swiping, totals only, the equity meter.*
- "Someone ghosts" and "memories scatter" are the team's own observations, not research findings.

## Accessibility and usability

- "Accessibility." *Human Interface Guidelines*, Apple, https://developer.apple.com/design/human-interface-guidelines/accessibility. Accessed 23 Dec. 2026.
- "Accessibility." *React Native*, Meta Platforms, https://reactnative.dev/docs/accessibility. Accessed 23 Dec. 2026.
- "Accessible Design." *Material Design 3*, Google, https://m3.material.io/foundations/accessible-design. Accessed 23 Dec. 2026.
- *axe-core*. Deque Labs, *GitHub*, https://github.com/dequelabs/axe-core. Accessed 23 Dec. 2026.
- Nielsen, Jakob. "10 Usability Heuristics for User Interface Design." *Nielsen Norman Group*, https://www.nngroup.com/articles/ten-usability-heuristics/. Accessed 23 Dec. 2026.
- *Web Content Accessibility Guidelines (WCAG) 2.2*. World Wide Web Consortium, https://www.w3.org/TR/WCAG22/. Accessed 23 Dec. 2026.
  - *Supports: 4.5:1 text contrast, checked by* `__tests__/contrast.test.ts`.

## Architecture

- Fowler, Martin. "Repository." *Patterns of Enterprise Application Architecture* catalog, https://martinfowler.com/eaaCatalog/repository.html. Accessed 23 Dec. 2026.
- "Guide to App Architecture." *Android Developers*, Google, https://developer.android.com/topic/architecture. Accessed 23 Dec. 2026.
- "Model-View-ViewModel." *Microsoft Learn*, Microsoft, https://learn.microsoft.com/en-us/dotnet/architecture/maui/mvvm. Accessed 23 Dec. 2026.
- "SQLite Is Transactional." *SQLite*, https://www.sqlite.org/transactional.html. Accessed 23 Dec. 2026.

## Security and data

- *Digital Identity Guidelines: Authentication and Authenticator Management*. NIST Special Publication 800-63B-4,
  National Institute of Standards and Technology, https://pages.nist.gov/800-63-4/sp800-63b.html. Accessed 23 Dec. 2026.
- "Input Validation Cheat Sheet." *OWASP Cheat Sheet Series*, OWASP Foundation, https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html. Accessed 23 Dec. 2026.
  - *Supports: checking both the form of an input (syntactic) and whether it makes sense (semantic).*
- *OWASP Mobile Application Security Verification Standard (MASVS)*. OWASP Foundation, https://mas.owasp.org/MASVS/. Accessed 23 Dec. 2026.
- "Row Level Security." *Supabase Docs*, Supabase, https://supabase.com/docs/guides/database/postgres/row-level-security. Accessed 23 Dec. 2026.
- "Row Security Policies." *PostgreSQL Documentation*, PostgreSQL Global Development Group, https://www.postgresql.org/docs/current/ddl-rowsecurity.html. Accessed 23 Dec. 2026.
- "SecureStore." *Expo Documentation*, Expo, https://docs.expo.dev/versions/latest/sdk/securestore/. Accessed 23 Dec. 2026.

## Platform and social media

- *Expo Documentation*. Expo, https://docs.expo.dev/. Accessed 23 Dec. 2026.
- "How to Use Click to Chat." *WhatsApp Help Center*, WhatsApp, https://faq.whatsapp.com/5913398998672934. Accessed 23 Dec. 2026.
- "Sharing to Stories." *Meta for Developers*, Meta Platforms, https://developers.facebook.com/docs/instagram-platform/sharing-to-stories/. Accessed 23 Dec. 2026.
- *TikTok for Developers*. TikTok, https://developers.tiktok.com/. Accessed 23 Dec. 2026.
- "Web Intent." *X Developer Platform*, X Corp., https://developer.x.com/en/docs/x-for-websites/tweet-button/guides/web-intent. Accessed 23 Dec. 2026.

## Travel data and maps

- "Airline and Airport Code Search." *IATA*, https://www.iata.org/en/publications/directories/code-search/. Accessed 23 Dec. 2026.
- *react-native-maps*. *GitHub*, https://github.com/react-native-maps/react-native-maps. Accessed 23 Dec. 2026.
- "Time Zone Database." *Internet Assigned Numbers Authority*, https://www.iana.org/time-zones. Accessed 23 Dec. 2026.

## Design assets

- *Avataaars*. Designed by Pablo Stanley, *DiceBear*, https://www.dicebear.com/styles/avataaars/. Accessed 23 Dec. 2026.
- *Instrument Serif*. *Google Fonts*, https://fonts.google.com/specimen/Instrument+Serif. Accessed 23 Dec. 2026.
- *Plus Jakarta Sans*. *Google Fonts*, https://fonts.google.com/specimen/Plus+Jakarta+Sans. Accessed 23 Dec. 2026.

## AI tools

- *Claude Code*. Anthropic, 2026, https://claude.com/claude-code. Used 5 Nov. to 23 Dec. 2026 to write and test
  code and to draft documents. What it was used for is in [`licenses.md`](licenses.md#use-of-artificial-intelligence).

## FBLA

- *Mobile Application Development*. 2026-27 Competitive Events Guidelines, Future Business Leaders of America, 2026.
- *National Competitive Events Operations Manual*. Future Business Leaders of America, 2 Dec. 2025,
  https://connect.fbla.org/headquarters/files/25-26-National-Competitive-Events-Operations-Manual.pdf. Accessed 23 Dec. 2026.
  - Section 3.1 (AI use must be credited, cited and explained) and 3.2 (MLA citations). This is the 2025-26 edition;
    we could not find a 2026-27 one.

## Methods used in the code

These are standard, published methods, implemented in `src/logic`:

- Haversine great-circle distance, for travel-time estimates (with a 1.3× street detour factor).
- Largest-remainder (Hamilton) method, so percent and itemized splits add up to the exact cent.
- Greedy debt settling, which needs at most N−1 payments for N people. Finding the true minimum is NP-hard.
