# App Store review

## Before submitting

1. Set `CONTACT_EMAIL` in `src/content/legal.ts`, then run `UPDATE_DOCS=1 npx jest legal`. Production builds fail until this is done (`npm run release:check`).
2. Apply `supabase/migrations/20261223000000_account_and_safety.sql` to the live project. Until then, Delete account and Report fail with a message, and blocks stay on the phone.
3. Publish `docs/privacy-policy.md` at a public web address and enter it in App Store Connect → App Privacy. Use `docs/terms.md` as the license agreement, or link it in the description.
4. Create a demo account for the reviewer, on a trip with a second account that has posted a message and a Story Board post, so they can try reporting and blocking.

## Notes for the reviewer (paste into App Review Information)

- Delete account: Profile → Account → Delete account.
- Report or block: press and hold a message in Feed, or a post in a trip's Story Board. Unblock: Profile → Blocked people.
- Terms are accepted at sign-up. Offensive words are filtered before posting.
- AI import asks for permission before anything is sent to Anthropic.

## Handling reports

The terms promise a review **within 24 hours**, and nothing sends an alert yet, so someone must check every day.
In the Supabase dashboard → SQL Editor:

```sql
select id, created_at, reason, details, coll, trip_id, content_id, author_uid, snapshot ->> 'text' as message, snapshot ->> 'caption' as caption
from content_reports where status = 'open' order by created_at;
```

- Remove the content: `delete from trip_docs where trip_id = '…' and coll = '…' and id = '…';`
- Close an account: Authentication → Users → the author → Ban user.
- Finish: `update content_reports set status = 'actioned' where id = '…';` (or `'dismissed'`)

## App Privacy answers in App Store Connect

No tracking. Everything below is linked to the user and used only for app functionality.

| Apple's category | What it is |
|---|---|
| Contact info: name, email address | Account and profile |
| User content: photos, other user content | Story Board previews, messages, plans, imported confirmations |
| Financial info: other financial info | Shared expenses and payments between friends |
| Health; sensitive info | Optional needs (diet, allergies, mobility) can reveal these |
| Identifiers: user ID | Account id |
| Usage data: product interaction | Daily count of AI imports |
| Search history | Place names sent to Photon and Wikipedia (not linked to the user) |
