# Approvals that nobody answers go out by themselves (patch AUTOAPPROVE)

Owner, 12/2: "I wouldn't say never but Feb 1 let's start doing automatically after 24 hours with no approval by admin or office".

## What happens

- **From the start date** (default **2027-02-01**, Central time), an item on ✅ Approvals that nobody approved, rejected or held
  goes out by itself **24 hours** after it entered the list, exactly as if someone had pressed ✅ Approve & send.
  Before the start date nothing changes.
- An item that came in before the start date counts its 24 hours from the start date. Nothing that has waited for weeks goes out
  the minute the rule begins.
- **Weekends and after hours.** The owner's standing rule is no weekend notifications. If the 24 hours end on a Saturday or Sunday,
  or outside 8:00 AM–6:00 PM Central, the item goes out the next weekday at 8:00 AM Central.
- **⏸ Data-entry mode** holds everything: no automatic send and no reminder.
- **On the item.** Its approvals get one entry, "Auto-approved after 24 h (no answer)", with the time and role `auto`. The same
  line goes in its log, in `autoApproved { at, note, hours, dueAt }` and in the approvals audit (APPRHIST). If the automatic send
  fails, the item goes back to waiting with `autoFailed` set. A person must then decide; it is never retried automatically.
- **Reminder.** About 4 hours before a send, the admins and the office get one notice for each batch (the items going out at the
  same minute), for example "3 items go out automatically at 2:00 PM unless you stop them". The notice goes through the AP4
  escalation's existing path: the approvals notice list `gc_appr_notices` plus one phone push. Reminders go out only on weekdays,
  7 AM–6 PM Central, so an item due Monday 8:00 AM gets its reminder at 7 AM Monday. Each item is reminded only once
  (`autoRemindedAt`).

## Never automatic (the item says "✋ Needs a person")

These are admin settings, all on by default:

| Setting | Matches |
|---|---|
| 💲 Price changes | a kind containing "price", `meta.priceChange`, or a title starting with 💲. Price changes keep their own 48 h admin → office / estimator rule. |
| 📣 Paid ads / spending | `mkt_ad`, `mkt_addraft`, the `ad-spend` flag, ad spend, budgets, boosts, payouts, `meta.paidAds` / `meta.spends` |
| 💵 Payments and refunds | refunds, payments (not the payment-reminder e-mail), charges, credits, payouts, `meta.payment` / `meta.refund` |
| 🛡 Security | the `security` flag, `meta.security`, staff access, sign-ins, permissions, roles, portal sign-ups |
| ⚖️ Legal | the `legal` flag, `meta.legal`, legal, attorney or dispute kinds |

These always wait for a person:

- an item someone put **⏸ On hold**;
- a rejected item;
- owner money and permission decisions (`office-kinds.js` `isAdminOnly`: payroll, offer letters, referral credits and so on);
- an item a PM approved as "don't send";
- the sub-contact card, where someone must pick what to share;
- an item whose automatic send already failed.

## How it runs

- **No new timer.** The existing approvals sweep `netlify/functions/approval-escalate.js` already runs every 15 minutes
  (`netlify.toml`). It now also calls `portal._core.autoApproveDue()`.
- `autoApproveDue()` sends only the items that are due. Before each send it claims the item (status `sending` plus a claim),
  so two runs never send the same item twice. It sends at most 25 items per run.
- **Rules:** `netlify/functions/_lib/autoappr.js`. The page has a copy of the time and exclusion rules in `window._gcAutoAp`;
  `tools/tests/test_AUTOAPPROVE.mjs` checks that the two agree.
- **Settings:** stored in gc_kv `gc_appr_auto` as `{ on, start, hours, exclude: { price, ads, payments, security, legal } }`.
  Change them in Admin settings → ✅ Approvals. The portal function reads them with `op auto_cfg` (any staff member) and saves
  them with `op auto_cfg_set` (admins only).
- **⏸ Hold / ▶ Release hold:** the portal function's `op hold` / `op unhold`. An admin, the office or the item's PM can use them;
  the server checks the role. Each one is recorded on the item (`onHold`, `holdHistory`, `log`).

## On ✅ Approvals

- **Before the start date:** a banner, "From Feb 1, items go out after 24 h without an answer."
- **From the start date:** each waiting item shows "⏰ Goes out automatically Mon 2:00 PM" and a ⏸ Hold button. An excluded item
  shows "✋ Needs a person" and the reason. A held item shows who held it and a ▶ Release hold button.

## Tests

- `node tools/tests/test_AUTOAPPROVE_fn.mjs`: server, mocked clock.
- `node tools/tests/test_AUTOAPPROVE.mjs <build>`: mocked clock in node, plus the page in Chromium (offline harness).
