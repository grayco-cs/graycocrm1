#!/usr/bin/env python3
"""patch BSPMAPPR — a PM picked on the bid site waits on the CRM's ✅ Approvals too (owner 12/8: "show PM approvals from bid site in CRM
approvals too").

  python3 tools/patch_BSPMAPPR.py [index.html]

  1. tools/bspmappr_block.js (window._gcBsPm) goes in right after patch PORTFORM's block: the bid-site PM picks (bid-hub ?pmpicks=1, loaded
     with the Approvals list and the badge's set — no timer of its own) are ✅ Approvals cards for the Owners — "⏳ PM: <name (role)> for
     <job> — picked by <estimator> on the bid site" — ✅ Approve / 👤 Pick another (a PM list on the card) / ✕ Decline, through bid-hub op
     'pmpick' (Owners only) and then PORTFORM's own approve / decline on the linked CRM lead / job (the normal assign → ASGTEXT's one text).
     They count in the Approvals badge (with PORTFORM's PM picks).
  2. PORTFORM's PM-pick list leaves out a lead / job whose waiting pick is the same as its bid job's (one card) or was decided on the bid
     site; PORTFORM hands this block the lead / job helpers it already has (window._gcPortForm._k).
Each anchor must occur exactly once; a re-run prints "already patched". The server side is netlify/functions/_lib/bspmappr.js.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_BSPMAPPR__'
if MARK in src:
    print('already patched'); sys.exit(0)

def once(old, new, label):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', label, n)
    src = src.replace(old, new)

block = open(os.path.join(HERE, 'bspmappr_block.js'), encoding='utf-8').read()
assert MARK in block


once("""  return out;
}
function refreshAppr(){""",
     """  try { if (W._gcBsPm && W._gcBsPm.trim) out = W._gcBsPm.trim(out); } catch (e) { warn(e); }   /* patch BSPMAPPR: one card per pick (the bid job's card has it) */
  return out;
}
function refreshAppr(){""",
     'portform pendingList trim')

once("""saveWho: saveWho, log: function(){ return LOG.slice(); } };""",
     """saveWho: saveWho, log: function(){ return LOG.slice(); },
  _k: { leadNow: leadNow, projNow: projNow, patchL: patchL, patchP: patchP, act: act, userBy: userBy, me: me } };   /* patch BSPMAPPR: the lead / job helpers for the bid-site PM picks */""",
     'portform helpers')

END = """try { console.log('[GC] patch PORTFORM: one "put on the portal" form part (estimator, PM, dates, requirements…) — _gcPortForm'); } catch (e) {}
})(window, document);
</script>"""
once(END, END + '\n' + block.rstrip('\n'), 'block after PORTFORM')

open(path, 'w', encoding='utf-8').write(src)
print('patched BSPMAPPR')
