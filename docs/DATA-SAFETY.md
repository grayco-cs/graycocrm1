# Is our data safe? (plain words)

Owner, 12/23: *"If my data is ever deleted it's in the cloud right, it'll always be able to come back … We have to guard ourself from data
loss whether that's manual, AI, automatic, data breaks, hacking."*

Short answer: yes, there are four copies. The parts that still need the owner are at the end.

## The four copies

| Copy | What it holds | How far back |
| --- | --- | --- |
| 1. The person's own phone or computer | Every change is written here first, before the cloud is tried. Changes the cloud has not taken wait in an "outbox" on the device. | The last copy that device saw |
| 2. The cloud database | The shared copy everyone works from | Now |
| 3. The nightly backup | Every table, copied at about 1:15–2:15 AM into a private table that no browser can read or change, not even an admin's | The last 30 nights, plus copies marked "keep" |
| 4. Recently deleted | Every deleted record with what, when, who and why | No end date: nothing purges it |

Photos and files are stored once, separately. Nobody can change or erase a stored file through the CRM; "deleting" a photo or a paper only
hides it.

## If something goes wrong

**Somebody deletes the wrong thing (a person, an automation or a merge).**
Admin → Data → **🗑 Recently deleted** (admins and office). Search for it, check who and why, tap **↩ Restore**. It covers jobs, leads,
customers, invoices, expenses, documents, photos, notes kept as their own records, subs, vendors, estimates and schedule items.
Money records and jobs are never erased for good.

**Something inside a record was changed or emptied (a note, a price).**
That is an edit, not a deletion, so it is not in Recently deleted. Use ⚙ Admin settings → **🧩 Restore from team devices** (a device that
has not opened the CRM since still holds the older copy), or the nightly backup below.

**A bad update of the CRM.**
An update changes the program, never the data. A page running an old version may not save lists by itself, so it cannot undo newer work. If a
new version is bad, Netlify → Deploys → pick the last good one → **Publish deploy**. That takes about a minute and the data stays as it is.

**A broken, lost or stolen computer or phone.**
Sign in on another one; everything that had reached the cloud is there. Only changes made without signal that never went up are lost with
the device. For a stolen one: turn the person's sign-in off (Team access) and give them a new password.

**No signal.**
Typing is kept on the device, survives closing the app, and goes up by itself when the signal is back or the CRM is opened again. The person
sees a small chip while anything is waiting; admins hear about it after 30 minutes. Two people who change different fields of the same
job, lead, customer, schedule entry, sub or vendor both keep their change. If both change the same field, the later one wins.

**A break-in (somebody gets a password).**
1. Team access → turn that person off. The server refuses them at once.
2. Supabase → Authentication → sign that user out everywhere and set a new password.
3. Compare last night's backup with today, then restore what is wrong (below). The thief cannot reach the backup table from a browser.
4. If a service key may be known: make a new one in Supabase and put it in Netlify → Environment variables, then redeploy.

**The cloud company loses the whole database.**
This is the weak spot. Copies 2, 3 and 4 all live in the same Supabase project. See "What is missing".

## Bringing back a whole list from the nightly backup

An owner, or whoever looks after the CRM, does this in Supabase → SQL Editor. Do it when nobody is working.

1. See which nights there are:
   `select id, taken_at, source, row_count from public.gc_backups order by taken_at desc limit 40;`
2. Pick the night (its `id`) and look at the list first, here the jobs:
   `select jsonb_path_query_array(snapshot, '$[*] ? (@.key == "projects").value') from public.gc_backups where id = <id>;`
3. Take back only the missing or wrong records, not the whole list. Putting a whole old list back would undo everything saved since that
   night. The safest way is to ask the CRM session (Claude) to prepare the rows from that night and show them before anything is written.
4. If a record had been deleted, its "deleted" mark must be lifted too. **↩ Restore** in the CRM does that by itself; a repair in the SQL
   editor does not.

## What is missing (in this order)

1. **The database lock-down may not have been run.** Until `docs/security-lockdown.sql` is run (after everyone has signed in once, see
   docs/SECURITY-SETUP.md), the CRM's tables are not limited to signed-in staff. This is the biggest open risk. Step 7 there checks it from the outside.
2. **No copy outside Supabase.** One private weekly copy somewhere else (for example a locked company Drive folder or a storage bucket at
   another company) would cover the loss of the whole project. Files and photos need it more than the lists: the nightly backup holds the
   links to the files, not the files.
3. **A restore has not been rehearsed.** Once, on a test project: take a night's backup, bring one job back, and time it.
4. **Two-step sign-in** for the owners' Supabase, Netlify, GitHub and Google accounts. Whoever gets into one of these gets past
   everything above.
5. **Notes erased inside a job** are only in the backup and on other devices, not in Recently deleted.
6. **A clean-up that removes more than 1,000 records at once** lists the first 1,000 in Recently deleted; the rest are in the nightly backup.

7. **The same expense, invoice or estimate changed on two computers within the same few seconds:** the later save wins for that whole
   record. Jobs, leads, customers, schedule entries, subs and vendors are combined field by field; these three are not yet. (Two people
   working on different records never touch each other's.)

Supabase's own paid plans also keep daily copies for some days. Check which plan is active under Supabase → Database → Backups.
