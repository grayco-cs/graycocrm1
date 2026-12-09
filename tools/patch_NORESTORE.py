#!/usr/bin/env python3
"""patch NORESTORE (daily run 12/9, live smoke): every fresh browser that opened crm.grayco-cs.com asked for ./backup.json
  (the June "GrayCo Auto-Restore" pre-init) and got a 404 plus a red console error ("Failed to load resource") on every load,
  because the flag that stops it is written only after a successful restore. There is no backup.json on the site any more, and
  the restore was written to OVERWRITE the browser's data (forceOverwrite) — a file of that name ever served again would
  replace a working browser's jobs with old figures. The auto-restore is retired: it never fetches, it only records itself as
  done (the same flag), so nothing is asked for and nothing in the browser is ever overwritten. Restores stay where they are
  now: Admin -> backups / the server (nothing else changes).
Idempotent: one anchor; "already patched" on a re-run.   Usage: python3 tools/patch_NORESTORE.py [index.html]"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* NORESTORE: the June auto-restore is retired (no backup.json; it would overwrite the browser) */'
if MARK in src:
    assert src.count(MARK) == 1, ('marker count', src.count(MARK))
    print('already patched'); sys.exit(0)
A = """    if (localStorage.getItem(FLAG_KEY) === BACKUP_ID) {
      console.log("[GC Auto-Restore] Already completed, skipping.");
      return;
    }
  } catch (e){}
"""
assert src.count(A) == 1, ('auto-restore anchor', src.count(A))
src = src.replace(A, A + """  """ + MARK + """
  try { localStorage.setItem(FLAG_KEY, BACKUP_ID); } catch (e){}
  return;
""")
open(path, 'w', encoding='utf-8').write(src)
print('NORESTORE: patched')
