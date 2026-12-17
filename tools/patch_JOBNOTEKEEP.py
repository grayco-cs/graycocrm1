#!/usr/bin/env python3
"""patch JOBNOTEKEEP: a job's note written by a save was lost a moment later (test_FIELDPASTE: the pasted text, the job's first note,
gone right after 💾 Save).

Cause: the job writer (window._gcxPatchJob) writes the job, with the note, to the disk. A moment later the app's own save writes the
page's in-memory list, which still holds the OLDER copy of that job (no note, its older updatedAt). The disk hook's "a person's edit"
stamper (stampEdits, in the cross-browser job-sync block) compared that older copy with the disk's last copy, saw "notes" differ, and
inside the job writer's 4-second window recorded it as a PERSON's edit — notes: undefined — stamped "now" (newer than the note). From
then on every job save was "corrected" back to no note.

Fix: a job copy whose updatedAt is OLDER than the copy last written to the disk is an older copy, not an edit made here — it is not
stamped and records no field edit (the disk merges below keep the newer copy). A person's edit on the screen is still caught by the
screen watcher (captureScreen) and by the job writer's own stamp. Nothing is re-saved and no list gets new timestamps.

  python3 tools/patch_JOBNOTEKEEP.py [index.html]      (a re-run prints "already patched")
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
OLD = "    if(!fw && u && u !== p.u && n - ts(u) > 60000) continue;\n"
NEW = (OLD +
       "    if(u && p.u && ts(u) && ts(p.u) && ts(u) < ts(p.u)) continue;      /* patch JOBNOTEKEEP: an OLDER copy than the disk's (the page's in-memory list saved after a job write) is no edit — never stamped \"now\" over a newer note */\n")
t = open(path, encoding='utf-8').read()
if NEW in t:
    print('already patched')
else:
    assert t.count(OLD) == 1, t.count(OLD)
    open(path, 'w', encoding='utf-8').write(t.replace(OLD, NEW))
    print('patched')
