# Storage: everyone keeps their own work, admin gets all of it

What you asked for (12/17): *"Make sure PMs and everyone doesn't have to download and carry all data for everyone else's stuff, so the
PMs' computers won't overload and be slow with admin's data. Admin has to be able to have huge data storage and usage and speed
still. It should have arms instead of one central storage. Everyone has their own and we all come together for admin to have all of
it. Office needs good storage too, they see a lot."*

## How it works today, and why it gets slow

All jobs live in one big list. So do all leads, all schedule items and all documents. Every computer and phone downloads each whole list,
and uploads the whole list again after any change. A PM who adds one note to one job sends every job in the company. Every other
computer then downloads every job again. That cost grows with each job, each PM and each device, and at 5× today it is already
seconds of waiting and megabytes for every save.

## How it works after the change

- **One row per record.** Each job, lead, schedule item, document, estimate, invoice, change order and expense becomes its own row
  in a new table (`gc_rec`). Each row lists who is on it: the PM, APM, estimator, super, assignee, author and co-assignees. A job's
  schedule, documents, estimates, invoices and change orders count as that job's people's too. Customers, subs and vendors are
  records as well. Subs and vendors are company directories, so everyone on staff keeps all of them, as today. A **customer**
  belongs to the people of every job and lead that names it (by customer id, or by the client / customer name), so a PM keeps
  only his own customers. A customer no job or lead names yet is kept by the office, the admins and whoever typed it in (the
  record keeps `created_by`), so a PM's new walk-in stays on his device; once a job names it, the normal rule applies. Handing a job
  on moves its customer too. Customers copied in from the old whole list have no creator and go to the office / admins only.
- **A save from an older copy never undoes a newer change.** Every save is merged field by field, with the field stamps the app
  already writes (`_fe`; otherwise the record's `updatedAt`), the same rule as the device backup's guard (LOCALSAFE). A device sends
  only the fields it changed against the copy it started from; for each field, the value in the store stays when its stamp is
  newer, and lists of entries with ids (notes, logs) keep both sides' entries. This runs in the database (`gc_rec_merge`, used by
  `gc_rec_put`, `gc_rec_put_many` and the copy of a whole list saved by an older build, which then puts the newer values back into
  that list) and on the device (`scopestore-core.js` `mergeRec`, same rule). When something newer was kept, the device takes the
  merged copy and shows it. So a PM's note and an admin's hand-over of the same job both stay, whichever arrives first.
  The device also sends the values those fields had in the copy it started from. That makes automatic saves safe too (the contract
  amount, the estimate pipeline, status and contract logs, which carry no field stamps): a value lands when the stored value is still
  the one the device started from, and never replaces a value another device saved since, unless it carries its own newer field
  stamp. Logs only grow, and lists of entries keep both sides' entries. "The copy it started from" is the record as the page itself
  last saved it (the page does not always take every copy the store hands it), and a value from an older copy that some part of the
  page still holds is not sent again.
- **Opening is quick on a device that has opened before.** The page's start-up reads of the record lists are answered from the
  device's own copy on disk at once (the first sync then brings what changed). Only a device's very first open waits for its first
  download, at most 20 s, before reading from the cloud as before.
- **Nothing waits for the next save.** An edit made in the few seconds while a device opens its copy goes into an outbox (kept on
  the device's disk) and is sent by itself as soon as the copy is open.
- **Reads of the old lists are answered at home.** With the store open, the app's start-up reads leave the record lists out, and any
  screen that asks for a whole list by name gets it from the device's own copy instead of downloading it.
- **Each device keeps its own copy ("its arm").** A device asks only "what changed since last time" and downloads just those rows.
  A note on one job sends that one job, a few KB.
- **Who gets what** (by role, never by name):
  - **Admin:** everything. Re-opening the app downloads only what changed. Big lists are rebuilt in the background, and long
    screens draw only the rows you can see.
  - **Office:** everything except payroll and the admin-only items, the same as today.
  - **PM, APM, estimator, super and field (Senior PMs too):** only the jobs and leads they are on, plus everything that belongs to
    those jobs. PMs, APMs and estimators also get the **🙋 Unclaimed leads** cards (open homeowner leads nobody has), so anyone can
    claim one. A card shows only name, area, job type, source and how long it has waited, and never a commercial bid.
  - **Marketing Manager:** every Google LSA lead, every job (active, finished and closed) and every photo on them. Contract
    amounts, invoices, payments and pay are removed, and so is the customer's phone and e-mail on jobs.
  - **Customer and sub portals:** unchanged.
- **Moving a job to another PM** moves it and everything on it to the new PM's device. It leaves the old PM's device the next time
  he opens the app.
- **Duplicate and caller checks** still search the whole company. The database answers "already on file, with *name*" and never
  sends the record itself.
- **Closed jobs** (90 days after ✅ Close out) and archived records are not downloaded until someone asks for them.
- **Nothing is lost.** The old lists stay and keep getting every change, so old phones and all the server automations keep
  working. If a list suddenly loses a lot of records, those deletes are refused and you get an alarm. Records are flagged, never
  removed. Each night a comparison checks that the new rows and the old lists match.

## Turning it on: ONE paste, then the CRM does the rest (owner 12/19: "that is a code not a switch")

**What you do:** Supabase → SQL Editor → New query → paste all of **`docs/pm-own-work.sql`** → Run. Once. Pasting it again is safe.
The last result is a check list; every line should say OK, except "per-person rule active", which says **WAITING — switches on by
itself at …** on the first day.

**What that one paste does:** it puts in every database piece the old step-by-step list had — the faster saving pieces
(stage 1), the record store and its copy of every list, the copy of every save back into the old lists, the per-person rule — and it
re-applies `security-lockdown.sql` and `security-data.sql` so they keep the new pieces. Then it adds a small "ready" layer:

- `gc_rollout` remembers when the record store first went in (a second paste never moves that time).
- `gc_scope_ready()` is true once **a full day** has passed since then, no copy alarm raised during that day is still open, and
  nobody set the emergency OFF.
- The per-person rule (`gc_me_scoped`) only applies when `gc_scope_ready()` is true. So **the safety day is still there, but you do
  not have to come back**: during the first day everybody's CRM already saves through the record store, and the next day PMs, APMs,
  estimators, supers and field staff get only their own work by themselves. Admins (by role) and the office (`scope_all`) keep everything.
- `gc_pm_own_work_status()` tells the CRM what is installed, and a marker row (`gc_kv` key `gc_pm_own_work`) tells it the paste was run.

**What the CRM does by itself** (`scopestore-sync.js`, when someone signs in and when the app comes back on screen, no timers): it
reads its emergency switches and the marker row in one read; only when the marker row is there does it ask
`gc_pm_own_work_status()` and turns each piece on: the faster saving pieces (`gc_senthash_on`, `gc_kvpatch_on`, `gc_ping_on`)
once stage 1 is there; reading and saving through the record store (`gc_rec_read`, `gc_rec_write`) once the store and its write-back
are there; the long-list speed-up (`gc_bigscreen_on`) for admins and the office (by role). A piece that is not in the database stays
off without a word, exactly as before the paste. Nothing is chosen by a person's name.

**Is any wait still needed?** Only the built-in day, and the database counts it, not you. A copy alarm during that day holds the
per-person rule back until it is resolved (`select * from gc_rec_alarm where not resolved;`, then `update gc_rec_alarm set resolved = true where id = …;`).
The new build must be released first (the CRM reloads open copies by itself when version.txt changes).

**Emergency OFF:**
- Everyone sees everything again at once: `insert into public.gc_rollout (step) values ('scope_off') on conflict do nothing;`
  (back on: `delete from public.gc_rollout where step = 'scope_off';`).
- One CRM feature off for everyone: the old company switch row still works, but only as an OFF (or a forced ON): `gc_kv` row
  `gc_storage_switches`, e.g. `{"gc_rec_write": false}`. A switch that is not set means automatic. One device: `localStorage.gc_storage_sw`.
- The UNDO blocks at the bottom of each storage file still undo that piece.

`docs/pm-own-work.sql` is built from the pieces by `python3 tools/build_pmownwork.py` (run it after changing any of them). The pieces,
in the order the paste runs them, for reference:

| # | Piece (inside the one paste) | What it does |
|---|------|--------------|
| 1 | `docs/storage-stage1.sql` | `gc_kv_list`, `gc_kv_patch`, `gc_kv_ping`: a changed list sends only its changed records; the live feed sends "list X changed". |
| 2 | `docs/storage-rec.sql` | Creates `gc_rec`, copies every list into it (backfill) and keeps copying on every save. Check `select * from gc_rec_shadow_check();`. |
| 3 | `docs/storage-rec-writeback.sql` | Every record saved through `gc_rec` is copied straight back into the old lists. |
| 4 | `docs/storage-rec-scope.sql` | Who reads what (by role / `gc_staff` profile), the office's `scope_all`, the lock on the old company lists for scoped people. |
| 5 | `docs/security-lockdown.sql`, `docs/security-data.sql` | Re-applied; they keep the storage rules. |
| 6 | the ready layer | `gc_rollout`, `gc_scope_ready()`, the gated `gc_me_scoped()`, `gc_pm_own_work_status()`, the check list. |

`docs/storage-probe.sql` (a read-only report) and `docs/storage-usage.sql` stay separate; neither is needed.

**Also:** `docs/security-lockdown.sql` now keeps these new rules when it is run again. Run `docs/security-data.sql` after it, as
before. Optional nightly jobs (if pg_cron is on): `select gc_rec_shadow_check(); select gc_rec_cold_sweep();`.

## Tests

- `tools/tests/sql/run_pmownwork_sql.sh`: runs `docs/pm-own-work.sql` twice on a throw-away local database, checks the first day
  (everything installed, the per-person rule WAITING), moves the made-up clock a day on (the rule is active by itself), runs the
  122 storage checks of `test_scopestore.sql`, then the emergency OFF. 12/19: all OK, 122 of 122.
- `tools/tests/test_MULTIPM.mjs` now starts with the paste simulated in the harness and no switch set (C3s: every browser turned
  the pieces on by itself; C3: a PM's browser holds only his own jobs). `MPM_STORE=0` runs it without the paste.
- `tools/tests/sql/run_scopestore_sql.sh`: runs all the storage SQL twice on a throw-away local database, then the lockdown and
  security-data again, then 122 checks (copying, who is on what, unclaimed cards, marketing view, cold jobs, mass-delete guard, a
  broken copier or ping never blocks a save, patch conflicts, each role's read rule, the old-list lock, put / write-back / chunked
  lists, field-by-field merge of stale saves and stale whole lists, two devices' automatic saves with different timing, a typed-in customer staying with its creator, the shadow report). On Supabase, run it only in a scratch project, never on the live database.
- `tools/tests/test_SCOPESTORE.mjs`: the CRM in a browser against the offline harness. It covers switches off (= today), idle
  uploads, a job note under 5 KB, two people editing at once, what a PM, the office, an admin and marketing hold, an edit made while the store opens on the job
  that is then handed on (both kept), a customer a PM types in, two devices running the same automatic save at different times (phase r), reassignment, and
  bytes and time at 1× and 5×.

### What the tests measured (made-up company, offline harness; open times are noisy on a loaded test machine)

| Size | Who | Store off: first open | Store off: re-open | Store on: first open | Store on: re-open | Holds (store on) |
|---|---|---|---|---|---|---|
| 1× (75 jobs, 110 leads) | Admin | 3.9 MB, 51 s | 9.0 MB, 31 s | 4.3 MB, 16 s | 0.14 MB, 6.8 s | everything |
| 1× | Office | 7.2 MB, 68 s | 2.6 MB, 14 s | 6.8 MB, 24 s | 0.28 MB, 5.4 s | everything but payroll |
| 1× | PM (phone) | 7.7 MB, 25 s, all 75 jobs | 2.7 MB, 8.3 s | 0.77 MB, 22 s | 0.18 MB, 7.3 s | his 15 jobs / 16 leads + 10 cards |
| 5× (375 jobs, 510 leads) | Admin | 27.7 MB, 44 s | 27.2 MB, 27 s | 29.9 MB, 23 s | 0.80 MB, 8.7 s | everything |
| 5× | Office | 28.0 MB, 39 s | 22.9 MB, 37 s | 23.9 MB, 22 s | 0.60 MB, 7.4 s | everything but payroll |
| 5× | PM (phone) | never finished loading the job list (206 s, 0 jobs) | — | 1.3 MB, 11 s | 0.46 MB, 6.0 s | his 75 jobs / 83 leads |

All figures come from one run on a heavily loaded test machine. Bytes are reliable; times are only useful compared within this table.
On a quieter run the 5× admin re-open with the store on took 6.5 s and 1.3 MB. The first open with the store on is a one-time
download of both the lists and the records.

- Idle device for 30 s with switches off: an admin sends the job list again (1 upload, ~136 KB) every half minute; with stage 1 on: 0–1 uploads.
- One job note with switches off: the whole job list (57–127 KB at 1×, grows with every job). With `gc_kvpatch_on`: the note's job record, about 1.2 KB
  (plus any records the app itself re-stamped in the same save).
- Admin sync with nothing new: 0 KB of records at 1× and 5× (only "kind, id, rev" of rows that changed; rows this device saved itself are not downloaded again).

**Still downloaded on re-open:** the "everything except…" read of the small settings rows (0.15–0.4 MB), the per-document `doc:` rows,
and the day's estimate backup row.

## Where this touches other work in progress

- **fix-pmjan** (note merge, idle-upload stop): the same three uploaders (`_gcPushAll`, `pushChanged1`, `pushKey`) get one hook line
  each; `_gcxPatchJob` is unchanged but its saves now go up as records.
- **feat-localsafe** (merged in r267): `localsafe.js` got one line — a record that left a PM's device because it is someone
  else's work (`_gcScope.away`) is not kept in the device backup; real deletes still are. Also overlaps `push()` / record patches, this branch's own opening outbox
  (`outbox:<list>` rows in the `meta` store of the IndexedDB database `gc_scopestore`), and the `window.fetch` wrapper in `scopestore-sync.js`.
- **perf-load** (index.html split): all 17 anchors in `tools/patch_SCOPESTORE.py` must be found again after a split.
- **feat-nodupes**: duplicate checks should call `gc_rec_find` for people who only see their own work (scopestore-sync.js `find()`).

---

## Files: where the CRM keeps files, and how much room there is (patch INS3, unchanged)

Owner (10/22): "this entire CRM will have lots of memory of files in it, how do we store so much data, will we save
every year and delete the previous years?"

**Short answer: keep everything. Nothing needs to be deleted each year.**

### Where things live

| What | Where | Uses our space? |
|---|---|---|
| Job photos | GrayCo Photos / CompanyCam | **No.** The CRM shows them by link; only small thumbnails are cached in the browser. |
| PDFs (estimates, Xactimate, policies, contracts, invoices, checks, COIs) | Supabase Storage, private bucket `crm-files` | Yes — about 1–5 MB each |
| Photos someone uploads straight into the CRM or a portal | `crm-files` | Yes, but every upload is shrunk first: long side 1600 px, JPEG quality 0.72, camera data removed (usually 150–400 KB). The same file stored twice is kept once (its SHA-256 is its name). |
| Jobs, customers, estimates, notes, claims (the data) | Supabase database (`gc_kv` and tables) | Yes, but small: text, not files |

### The room on the Supabase Pro plan ($25/month)

- **100 GB of file storage included.** Extra is about **$0.021 per GB per month** (100 GB more ≈ $2/month).
- **8 GB database included.** Extra is about $0.125 per GB per month.

What 100 GB holds: roughly **25,000–50,000 PDFs**, or about **250,000+ shrunk photos**. At a few hundred jobs a year
with 10–30 PDFs each, that is many years before the included space is used, because photos stay in CompanyCam.

### Watching it

**Admin → 💾 Storage** shows space used by year and kind (images / PDFs / other), the database size, the plan limits
(editable) and a warning at 80 %. It needs `docs/storage-usage.sql` run once in Supabase (read-only; it only adds two
functions that count). Until then the card shows the plan limits and how to turn the numbers on.

### Old years

- **Nothing is deleted.** The **Year-end archive** (Admin → 🗄) still makes one download per year of every closed job.
- **"Archive old years" setting (OFF by default)** in Admin → 💾 Storage: when turned on, files of jobs closed more
  than N years ago (default 3) are listed for moving to the company Google Drive with a link left behind. In this
  build it only **counts** what would move (a dry run); the mover is not switched on. Nothing leaves Supabase until
  the owner says so.

### Printed materials

Print pamphlets and flyers after the address move date (see Admin → 🏢 Company address).
