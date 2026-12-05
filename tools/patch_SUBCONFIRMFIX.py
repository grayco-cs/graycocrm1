#!/usr/bin/env python3
"""Idempotent patch SUBCONFIRMFIX — a PM's own schedule save on GrayCo Field reaches the CRM's schedule list on that phone.

The bug: patch PMFIELD's saveSched() (📅 New appointment, 🛠 Schedule work, move, cancel) wrote the change to this phone's disk,
to the cloud and to the screen's React list through window._setSchedule — but never to window._crm.schedule, the CRM's schedule
list that the other parts of the page read (patch SUBCONFIRM's 👷 Confirm list, the Desk lists, the job sheets, …). That list is
only rebuilt when the jobs / invoices / subs / expenses / people change, or when ANOTHER computer saves the schedule (the cloud
pull skips this phone's own write). So the PM's new sub work was in the cloud for all 4 days but missing from the phone's own
list for good (PMFIELD's own screens hid it for 90 s with their "just saved" overlay); SUBCONFIRM never offered the sub. It only
showed up when something unrelated happened to rebuild the list — a flaky test, and a real gap on a PM's phone.

The fix (in PMFIELD's saveSched): the saved records are laid onto window._crm.schedule at once, and checked again at
3 / 8 / 14 / 25 s — in that list, in the screen's list (a no-op updater when nothing is missing) and on this phone's disk — and put
back where a redraw from an older copy lost them. A newer save of the same item, a newer copy from elsewhere, or a deletion
(tombstone) wins over the re-check.

Usage: python3 tools/patch_SUBCONFIRMFIX.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_SUBCONFIRMFIX__ */'
if MARK in src:
    print('already patched'); sys.exit(0)

A = "var SAVES = 0;\nfunction saveSched(up, rmIds){\n"
B = "    try { if (typeof W._setSchedule === 'function') W._setSchedule(function(prev){ return Array.isArray(prev) ? applyTo(prev, up, rm) : out; }); } catch (e) { warn(e); }\n"
C = "      SAVES++; HC.k = null; later(repaint, 300);\n"
for k in (A, B, C):
    assert src.count(k) == 1, ('anchor count != 1', k[:70], src.count(k))
a, b, c = src.index(A), src.index(B), src.index(C)
assert a < b < c and c - a < 4000, 'anchors are not in PMFIELD saveSched'

HELPERS = MARK + r'''
/* patch SUBCONFIRMFIX: the CRM's schedule list (window._crm.schedule — read by patch SUBCONFIRM's 👷 Confirm list, the Desk lists,
   the job sheets) is only rebuilt when the jobs / invoices / people change or ANOTHER computer saves the schedule; the screen's
   setter alone never reaches it. So this phone's own save is laid onto it at once, and checked again at 3 / 8 / 14 / 25 s — there,
   in the screen's list and on this phone's disk — and put back where a redraw from an older copy lost it. A newer save of the same
   item (KEEP), a newer copy from elsewhere or a deletion (tombstone) wins. */
var KEEP = {};
function lostIn(L, up, rm){
  var by = {}; arr(L).forEach(function(x){ if (x && x.id != null) by[x.id] = x; });
  return up.some(function(x){ var h = by[x.id]; return !h || s(h.updatedAt) < s(x.updatedAt); }) || Object.keys(rm).some(function(id){ return !!by[id]; });
}
function mirror(up, rm){ try { if (W._crm && Array.isArray(W._crm.schedule) && lostIn(W._crm.schedule, up, rm)) W._crm.schedule = applyTo(W._crm.schedule, up, rm); } catch (e) { warn(e); } }
function keepSched(up, rm){
  var tok = {}; up.forEach(function(x){ KEEP[x.id] = tok; }); Object.keys(rm).forEach(function(id){ KEEP[id] = tok; });
  [3000, 8000, 14000, 25000].forEach(function(ms, i){ later(function(){
    var u = up.filter(function(x){ return KEEP[x.id] === tok && !tomb(x.id); }), r = {};
    Object.keys(rm).forEach(function(id){ if (KEEP[id] === tok) r[id] = 1; });
    if (i === 3) Object.keys(KEEP).forEach(function(id){ if (KEEP[id] === tok) delete KEEP[id]; });
    if (!u.length && !Object.keys(r).length) return;
    mirror(u, r);
    try { if (typeof W._setSchedule === 'function') W._setSchedule(function(prev){ return Array.isArray(prev) && lostIn(prev, u, r) ? applyTo(prev, u, r) : prev; }); } catch (e) { warn(e); }
    Promise.resolve(W.idbGet ? W.idbGet('schedule') : null).then(function(d){ if (Array.isArray(d) && lostIn(d, u, r) && W.idbSet) return W.idbSet('schedule', applyTo(d, u, r)); }).catch(function(){});
  }, ms); });
}
'''

NEW_B = B + "    mirror(up, rm); keepSched(up, rm);   /* patch SUBCONFIRMFIX: the CRM's schedule list gets it too, and keeps it */\n"

src = src[:a] + HELPERS + src[a:b] + NEW_B + src[b + len(B):]
assert src.count(MARK) == 1
open(path, 'w', encoding='utf-8').write(src)
print('patched SUBCONFIRMFIX')
