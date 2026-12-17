# Never lose an edit (LOCALSAFE)

Owner, 12/17: *"If data isn't saving to cloud it should always save locally, and I get an alert if it isn't saving to cloud. When I fix it,
it'll save automatically because it's in their local data. So we can use everyone's local data as backup if stuff gets deleted — that way
everyone checks everyone, like a blockchain."*

## Why

When r265 went live, the CRM page carried an older build number than the server's `version.txt`. Every device decided it was an
out-of-date copy, and the out-of-date guard held their job-list uploads for about 6 hours. The edits stayed on each device, but nobody
was told. That is fixed (r266 hotfix). This change makes sure that next time you hear about it within minutes, and nothing waits on
one device without a record of it.

## What happens now

**1. Every save is kept on the device first.** That was already true: the CRM writes each change to the device's own storage
before it tries the cloud. Now, when the cloud does not take a change, the change also goes into the device's **outbox**. That happens
when the copy is out of date, the device is offline, the sign-in has expired, the database refuses it or errors, or there is no answer.
The outbox keeps one entry per record: which record, which fields changed, and when. It survives reloads, closing the app and updates.

**2. It sends by itself when things are fixed.** The device tries again when:
- the CRM opens,
- someone comes back to the app,
- the internet comes back,
- someone signs in,
- the copy becomes current after an update,
- any other save succeeds.

It never runs on a background timer. Before sending, it gets the cloud's latest copy and merges field by field:
- The newest change to a field wins.
- Notes, activity and call-log entries from both sides are all kept.
- Two people who changed different fields of the same job both keep their change.
- A record someone deleted or archived after the queued change is never brought back. That change is set aside for an admin instead.

**Older copies can't overwrite newer work.** About 50 places in the CRM save a whole list (jobs, schedule, documents and others)
from the copy they loaded earlier. Before, the last save won, so a newer change made elsewhere (a decision, an archive mark, a new note)
could quietly go back to the old value. Now every list save on a device is checked record by record against what is already saved there:
- A record that is newer on the device stays.
- A field the older copy changed with its own newer time still goes in.
- Notes and logs keep the entries from both sides.

Uploads read the device's saved copy, so the cloud gets the same result. The CRM's own ↩ Undo buttons stamp the time they were tapped,
so an Undo still wins. Console: `_gcLocalSafe.guarded()` shows how many records were kept this way. (A record that only the older copy is
missing is not added back on the device. The cloud's merge already keeps it, and the next sync brings it back.)

**3. You get told.** When a device has changes waiting for more than 30 minutes, or the cloud refuses its saves (out-of-date copy,
expired sign-in, refused), the admins get a 🔔 and a phone push like this:

> ⚠ Project Manager on phone has 3 changes not saved to the cloud since 2:15 PM — this copy of the CRM was out of date, so the cloud held its saves

- You get at most one per device, per reason, every 6 hours.
- When the device catches up, you get "✅ caught up".
- The message only has counts, the reason, the role and the device type. No customer names, addresses or job details.
- The person on that device sees a small chip in the corner: "📴 3 changes saved on this device — will send when the connection is
  fixed". It never blocks the screen.
- Who gets these alerts: ⚙ Settings → 🔔 Who gets alerts → "Changes a device could not save to the cloud…" (the Owners by default).

**4. Everyone's device is a backup.** Each device keeps its own copy of the lists its person is allowed to see. When a record leaves a
device's list (deleted elsewhere and taken off by a sync, or deleted on that device), the device keeps a copy of it first. It keeps up
to 3,000 of these copies, and the oldest go first.

- **🧩 Restore from team devices** (⚙ Admin settings, Owners and admins only):
  1. Pick a list and, if you know it, a record id. Tap **Ask team devices**.
  2. Each device answers the next time it opens the CRM or comes back to it. A device only sends records its own person may see.
  3. You see the cloud's copy (or "missing / deleted") next to each device's copy, with the differences marked.
  4. Tap **Restore this copy**. Nothing is ever restored by itself.
  5. The cloud's earlier copy is kept on your device.
  6. If the record had been deleted, its "deleted" mark is lifted in the cloud. Each device lets go of its own copy of that mark the
     next time it opens the CRM or comes back to it. One catch: a device that was off the whole time may hide the record again for a
     moment before it hears about the restore. The cloud lifts the mark again each time a device checks in. If the record is still
     missing, ask again: the devices still have their copies.
  - With no record id, the devices send their list of record ids instead. You see which records the devices have that the cloud does not,
    and you can ask for any of them.
- **Nightly check.** When a device opens the CRM, it reports how many records it holds in each list (counts only). Every night the server
  compares those counts with the cloud. If most devices have noticeably more than the cloud, for example after a mass deletion, you get:
  > 🧩 Jobs list: cloud has 360, 4 devices have 375 — check

The sub portal and the customer portal are not part of this.

## Good to know

- The same screen also lists any device that has unsent changes right now, with the alert text.
- A change that was set aside (the record was deleted or archived later) stays in that device's outbox history. It is not sent.
- To turn it off on one device: `localStorage gc_localsafe_off = '1'`. Console: `_gcLocalSafe.state()`.
- Files:
  - `localsafe-core.js`: the rules, shared by the page, the server and the tests.
  - `localsafe.js`: the page side.
  - `netlify/functions/localsafe.js`: alerts and restore requests.
  - `netlify/functions/localsafe-scheduled.js`: the nightly check.
  - `tools/patch_LOCALSAFE.py`: the small hooks in `index.html`.
