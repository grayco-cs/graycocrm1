# 📡 Field watch — what breaks for real people, on every app

Owner, 12/16: *"Are we testing everyone's computers apps every employee while they use it so we see what breaks for them and
fixes it."* Field watch does that by itself, silently, for every person on every app. There is nothing to set up and nothing to press.

## Where it runs

| App | Page | How it is loaded |
|---|---|---|
| Staff CRM: desktop, phone, the installed desk / phone app (`crm`, `desk-app`) | `index.html` | A word-for-word copy of `/fieldwatch.js` is the first script in `<head>`, so early-boot failures are seen too. `tools/patch_FIELDWATCH.py` puts it there. |
| Customer portal (`portal-customer`) and sub portal (`portal-sub`) | `portal.html`, `portal-app.js` | `<script src="/fieldwatch.js">` first in `<head>`. The portal tabs give it the tab name only. |
| Bid site (`bids`) | `subportal/index.html` plus the bundle from `subportal-app` | `<script src="/fieldwatch.js">` first in `<head>`. `App.jsx` gives it the screen name and the role. The current bundle is `index-DskFqvJC.js`. |

`netlify.toml` serves `/fieldwatch.js` on `portal.grayco-cs.com` and `bids.grayco-cs.com`.

## What it notices

| Kind | When |
|---|---|
| `error`, `rejection` | A page error, an unhandled promise rejection, or a script / stylesheet that did not load |
| `save`, `api` | A call to our own functions (`/.netlify/functions/…`) or to Supabase that answered 4xx / 5xx, or never answered. `save` is a write; `api` is a read. A 401 (signed out), a 409 (already there), an aborted call and calls made while offline are not counted. |
| `slow` | The page became usable more than 12 s after it started. The full-load time rides along. |
| `blank` | Nothing usable 20 s after the page loaded. |
| `deadtap` | A tap on a button or link that changed nothing for 2.5 s. In the CRM, this comes from PERFREP3's own verdicts, which understand the CRM's busy screen. |

BOOTWATCH (sign-in watch) and 🆘 Report a problem keep working as before. Field watch runs first in the CRM's `<head>`, so the
early-boot failures BOOTWATCH sees land in the same aggregate as well.

## Privacy (hard rule)

A report contains only these fields:

| Field | What it is |
|---|---|
| `app` | `crm` · `desk-app` · `portal-customer` · `portal-sub` · `bids` |
| `role` | The ROLE (for example `admin`, `project manager`, `customer`, `sub`, `signed-out`), never a name |
| `dt`, `br`, `os` | Device type (`phone` / `tablet` / `pc`), browser family, OS family |
| `b` | The build (for example `33.558-2026-12-16-r265`, or the bid-site bundle name). The server counts portal and bid-site reports under the build this deploy serves (`version.txt` ships with the function), so "fixed in rNNN" works there too. |
| `d` | Signed-in staff only: an opaque random id for this device (`gc_fw_id`). It is not the CRM's device id and is never tied to a name. |
| `p` | Everyone else: a random id for this one page load |
| `hello` | Once per build per device: "this build is live here". This is how a newer release is detected. |
| `items[]` | Up to 20, each with `k` (kind), `m` (the scrubbed message, ≤ 160 characters), `f` / `l` / `c` (file:line:col: our own files only; anyone else's is `external`), `s` (the screen / tab name), `n` (a count), and for a slow open `ms` / `fl` (time to usable and full load, in ms) |

The scrubber (`fieldwatch.js`) runs on the page and again on the server. The function requires the same file. It takes out:

- e-mail addresses
- phone numbers
- any run of 4 or more digits
- money amounts
- names (any Capitalized word that is not a known error or product word)
- tokens and passwords
- query strings and hashes of web addresses (a path segment that is not a plain lowercase word becomes `:x`)

The server never stores an IP. Its rate limit uses a salted hash of the IP, and the salt changes every day.

## Sending

- `navigator.sendBeacon`, with `fetch` keepalive as the fallback, to `/.netlify/functions/fieldwatch`. It sends when the page is hidden or left, and at once on the first problem of a page load.
- After that, at most one send every 60 s, and only from an event: an error, a failed call, a tap, or the page being hidden.
- No timer ever calls the cloud. The 0.5 s "is it usable yet" look and the dead-tap look are local and only add to the queue.
- Each send holds at most 20 items and 8 KB.
- Every hook is wrapped in try / catch. There is no alert / confirm / prompt, and fetch answers are passed through untouched.
- To turn it off on one device: `localStorage gc_fw_off = '1'`. Console: `_gcFieldWatch.state()`.

## Server: `netlify/functions/fieldwatch.js`

- **POST** (the beacon). It is guarded like BOOTWATCH:
  - The call must come from our own sites (CRM, portal, bid site, deploy previews): Origin, then Referer, then the browser's `Sec-Fetch-Site: same-origin`.
  - The body is 8 KB at most.
  - Each IP gets 30 sends per 10 minutes and 600 per day.
  - The beacon is aggregated by **signature** (scrubbed message + file:line + app + kind) into gc_kv `gc_fieldwatch`. Each signature keeps the count, roles, devices, browsers, OS, builds, first / last seen, daily counts and people (opaque ids, 20 per day), and up to 3 screen names.
  - **30 days** are kept. Older days, and signatures not seen for 30 days, move to `gc_fieldwatch_archive_<YYYY-MM>`. Nothing is ever purged.
- **Status**, worked out by itself (there is no "mark handled"):
  - **new**: first seen on the newest build of its app.
  - **fixed in rNNN**: not seen for 3 days after a newer build of its app went live.
  - **came back**: seen again after it was marked fixed.
- **GET `?op=list`** is for a signed-in admin (checked by ROLE). It feeds ⚙ Admin → **📡 What broke for people**.

## The admin card

⚙ Admin settings → **📡 What broke for people** (admins only, by role). It shows:

- Today · 7 days · 30 days
- the problems, sorted by how many people hit them
- a "🆕 New since the last release" chip, "✅ Fixed in rNNN", and "↩ Came back"
- the app, screens, roles, devices and builds for each problem

The card is view only. It reads only when it is opened or ↻ Refresh is pressed. It works on a phone with no sideways scroll, and it uses no navy.

## The digest for the nightly engineer

```
GET https://crm.grayco-cs.com/.netlify/functions/fieldwatch?digest=1
```

- **No token and no setup.** The owner does not need to set anything in Netlify. This is safe because the answer holds only aggregates that are already scrubbed. Each signature has:
  - `kind`, `message` (≤ 160 characters), `file` (`name:line` for our files, otherwise `external`)
  - `app`, `screens`, `roles`, `devices`, `browsers`, `os`, `builds`
  - `count` / `people` for today, 7 days and 30 days
  - `first` / `last` (dates), `status`, `fixedIn` / `cameBackAfter`, `slow`
- It never contains device ids, IPs, URLs with query strings or user agents.
- Each IP may ask 30 times per hour. The answer is cached for 5 minutes (`Cache-Control: public, max-age=300`).
- `X-Robots-Tag: noindex`. It is plain JSON with no CORS header, so other sites' pages cannot read it.
- Env: none new (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, as for the other functions).

The nightly job reads the digest and fixes the top problems by people affected. A problem marked "came back" comes first.

## Tests

- `tools/tests/test_FIELDWATCH_fn.mjs` covers the scrubber (e-mails, phones, 4+ digit runs, amounts, names), the aggregation, the guards and rate limits, the 30-day archive, the status rules, and the digest and admin list.
- `tools/tests/test_FIELDWATCH.mjs` runs in Chromium on the portal, the bid site and the CRM. It forces an error and a 500 save on each, checks that a beacon is sent with no customer data, checks that no timer calls the cloud, and checks that the admin card shows the problems while a PM does not see the card.
