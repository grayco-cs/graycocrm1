#!/usr/bin/env python3
# patch SBSIGNAL — the PM app watch, 12/22: a PM's iPhone lost its signal on a job. A Site Book entry (the typed daily log, a delivery,
# an inspection, a safety note, a punch / QC check) saved with no signal showed "✓ Saved" and never reached the company when the app was
# closed (or the signal stayed away for more than a few seconds): the Site Book reads the cloud before it sends, so the phone guard
# (FIELDGUARD) never saw it as the person's change, kept it back and answered "OK". Now
#   1. FIELDGUARD has __gcFG.person(key): "a person changed this list" (kept across a reload until the database says OK);
#   2. every Site Book edit says so at once; and
#   3. a phone whose Site Book is ahead of the cloud says so too, so an entry already stuck on a phone goes up at the next open. The Site
#      Book always merges with the cloud first (newest record wins, nothing dropped), so an old copy never replaces a newer one.
# usage: python3 tools/patch_SBSIGNAL.py [index.html]     (a second run says "already patched")
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(P, encoding='utf-8', newline='').read()
if 'patch SBSIGNAL' in t: print('already patched'); sys.exit(0)
def r(a, b):
    global t
    assert t.count(a) == 1, (a[:90], t.count(a)); t = t.replace(a, b)
r("""  /* typing the e-mail and password on the sign-in screen is not a change to the company's data */
  var mark = function(e){""", """  /* patch SBSIGNAL: a list whose own code knows a person changed it here (the Site Book) says so, input or not */
  FG.person = function(k){ try { var b = base(k); if (!b || !guarded()) return; FG.dirty[b] = now(); saveDirty(); note(b, 'person'); } catch (e) {} };
  /* typing the e-mail and password on the sign-in screen is not a change to the company's data */
  var mark = function(e){""")
r("""if (ahead) { dirty = true; } err = '';""", """if (ahead) { mineToSend(); dirty = true; } err = '';""")
r("""map[pid] = r; saveLocal(); dirty = true; later(push, 300); draw(true); return r; }""", """map[pid] = r; saveLocal(); mineToSend(); dirty = true; later(push, 300); draw(true); return r; }
  /* patch SBSIGNAL: with no signal the upload comes long after the tap — the phone guard is told now, so it is sent, not kept back */
  function mineToSend(){ try { if (W.__gcFG && W.__gcFG.person) W.__gcFG.person(KEY); } catch (e) {} }""")
open(P, 'w', encoding='utf-8', newline='').write(t); print('patched')
