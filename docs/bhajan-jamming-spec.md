# Bhajan Jamming: feature spec (draft for approval)

Branch: `dev`. Merge to `main` only after testing. Independent module: its own tables, APIs, admin pages and public page.

## 1. Check these first

| # | Finding | Effect |
|---|---------|--------|
| 1 | `triggers/realtime.sql` let the public key read every table. **Fixed** (2026-12-27): only row ids are readable. | Run `npm run db:realtime` after adding the new tables. |
| 2 | `src/proxy.ts` redirects a logged-in, unverified `USER` to `/verify-phone` from any page. | The public jamming route must be exempted. |
| 3 | `vercel.json` crons run once a day. | Open/close/full/completed must be worked out on each request, not by cron. |
| 4 | Vercel says Hobby is for non-commercial use. | If the project is on Hobby, move to Pro before taking live payments. |
| 5 | The site has no Privacy, Terms, or Refund/Cancellation page. | Add them before asking Razorpay for live keys. Confirm Razorpay's current list. |
| 6 | `sanitizeCampaignHtml` is a small regex filter that misses unquoted handlers. | Use an allow-list sanitizer for the jamming description. |
| 7 | CSV export does not neutralise cells starting with `= + - @`. | Public input goes into exports, so escape these. |

## 2. Status and dates

Two separate date groups:
- **Registration window:** opens at, closes at.
- **Event:** start date and time, optional end time. All shown and compared in IST.

The admin sets only **Draft, Active, Paused, Cancelled**. The rest is calculated:

| Shown status | Rule (first match wins) | Public page |
|---|---|---|
| Draft | not published | Not found (admin can preview) |
| Cancelled | admin cancelled | "Cancelled. We'll catch up again." |
| Completed | event has ended | "This jamming is completed." |
| Paused | admin paused | "Registrations are paused." |
| Scheduled | before opens at | "Registrations open on <date>." No form. |
| Registration Closed | after closes at, event not over | "Registrations are closed." |
| Full | booked >= slots | "Slots are filled." |
| Active | otherwise | Form open |

- Slots empty = unlimited.
- Raising slots reopens a Full jamming automatically. Slots cannot be set below the booked count.
- The server re-checks status on submit and on payment, not only when the page loads.
- Cancelled is final.

## 3. Slots and payment

- `booked` = successful payments only.
- **Seat hold:** when a payment starts, that seat is held for 10 minutes so two people cannot pay for the last one. A hold is not counted as booked.
- If money arrives after the hold expired and no seat is left, mark the payment **Refund pending** for the admin and tell the person they will be refunded.
- Price is in INR, stored in paise. The amount is fixed on each payment when it is created.
- Price 0 = free jamming: no payment step, confirmed on submit.

Razorpay flow:
1. Server creates the order (amount always from the database, never from the browser).
2. Browser opens Razorpay Checkout.
3. Server verifies the checkout signature.
4. Webhook (`payment.captured` / `order.paid`, `payment.failed`) confirms independently, in case the tab is closed. Signature is checked on the raw body; repeated or out-of-order events are ignored safely. A `failed` can be followed by `captured`.
5. "Check with Razorpay" button for the admin on any stuck payment.

Env: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Test keys locally and on dev. Webhooks cannot reach `localhost`: test them on a dev preview URL or through a tunnel.

## 4. Lead, participant, duplicates

- Step 1 "Continue" saves a **Lead**. A successful payment turns it into a **Participant**.
- Duplicate key: **jamming + mobile number** (normalised with country code). One seat per number.
- Unpaid lead returns: update the same record.
- Paid number returns: "You're already registered." Nothing is overwritten and no details are revealed.
- **Attempt history:** one row per click on Pay: started time, ended time, result (Paid, Failed, Closed the window, Expired), failure reason, amount.
  Admin sees e.g. "2 attempts, not paid": `3 Jan 7:12 PM closed window`, `4 Jan 9:05 AM failed: <reason>`.

## 5. Admin side

Own sidebar section **Bhajan Jamming**: Jammings, Participants, Leads. Admin only, checked in every API.

Create/edit form:
- Title (required), description (bold, italic, underline, bullets), venue (optional)
- Event date/time, registration opens/closes
- Slots (optional), price
- WhatsApp confirmation toggle
- Contacts: 1 to 5, name + mobile
- Questions: Name, Mobile, Email are fixed and required. Extra questions are dynamic, with helper note, required flag, order, and the same types as Campaigns (short, long, date, number, rating, single, multi, URL).

Other actions: copy link, preview, duplicate, pause/resume, cancel.

**Changes after people registered:** price and questions apply to new payments only. Paid participants keep their amount and answers (question wording is saved with each answer; removed questions are hidden, not deleted). If date, time or venue changes, ask whether to notify participants.

**Cancel with confirmed participants:**
1. Dialog shows participant count and total to refund.
2. Toggle: send WhatsApp ("cancelled, your amount will be refunded").
3. **Refunds are manual.** The site never sends money. Each paid participant is marked **Refund pending**; the admin refunds them outside the site, then marks them **Refunded** with date and reference. A filter and export show who is still pending.
4. Messages go through a queue in small batches with per-person sent/failed status and retry, so the gateway limit is respected.

Admin can also cancel a single participant, which frees the seat and marks the refund pending.

**Export (CSV/Excel):** participants, leads, payment attempts, with a column per question. Reuses the current export button.

## 6. Public page

Link: `https://<site>/bhajan/<title-slug>-<4 chars>`, e.g. `/bhajan/sankranti-bhajans-k7q2`.

- No navbar/footer, no Namaste intro.
- White card; circle half above the card's top edge, cross-fading About slide images (`/api/about-slides`); "Sharath Kancherla" below.
- Original illustrations around it: tabla, guitar, harmonium, flute, cymbals, music notes. Gentle motion, off for reduced-motion users. Mobile first.
- Title, description, date/time, venue, seats left (only when slots are set), contacts (tap to call or WhatsApp).
- Step 1: details and questions. Step 2: review and pay. Then a confirmation screen with a reference number and add-to-calendar.
- Socials from the active record in Contacts, shown when the Settings entry `jamming_show_socials` is on.
- Link preview title and image for WhatsApp sharing.

## 7. Spam protection

Honeypot field, minimum fill time, rate limit per IP and per mobile (stored in the database, since serverless memory resets), limit on orders per lead, server-side validation and length limits. Cloudflare Turnstile can be added if spam still gets through.

## 8. Realtime

Admin lists, counts and the public "seats left / full" update live, using the existing `useRealtime` hook. Events carry only the row id; screens refetch through the APIs.

## 9. Data model

`jammings`, `jamming_contacts`, `jamming_questions`, `jamming_registrations` (lead/participant, unique jamming + mobile), `jamming_payments` (attempts and refunds), `jamming_messages` (WhatsApp queue), `jamming_webhook_events`, `jamming_rate_limits`.

Migration via `npx drizzle-kit generate --name add_bhajan_jamming`, then `npx drizzle-kit migrate` (the `db:migrate` script in the docs does not exist). Additive only.

## 10. Build order

1. Schema and migration, then `npm run db:realtime`
2. Admin create/edit, list, statuses, sidebar
3. Public page and lead capture with spam checks
4. Razorpay: order, verify, webhook, holds, attempts
5. WhatsApp confirmation
6. Participants, leads, export, realtime
7. Cancel, manual refund tracking, bulk messages
8. Test with test keys (checklist: before open, after close, last seat twice at once, closed tab, failed then paid, duplicate number, price change, cancel and mark refunded), then merge to `main`

Not included unless asked: email confirmation, venue check-in/QR, coupons, multiple seats per registration, refunds through Razorpay.

## 11. Decisions

Agreed:
- Refunds are manual for now.
- One seat per mobile number.


Still open (default in brackets):
1. Contacts are "name + mobile number"? [yes]
2. Should free jammings (price 0) be allowed? [yes]
