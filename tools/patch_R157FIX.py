#!/usr/bin/env python3
"""Idempotent patch R157FIX — merge fixes found while building the r157 candidate.
   1. JOBPAGE2 x PORTALDEF: "📲 Put selected in portal" in 🧭 Steps & papers called _gcPortalDef.postSelected(job) with the
      job object; postSelected takes the job id (string) — it found no packet and posted nothing. Now it passes the id.
   2. JOBPAGE2 x SIGNBOTH: _gcSetupReq.contractSigned took SIGNBOTH's paper state for gcb_contract (a signed estimate / proposal)
      as "via paper", so the agreement row lost its "✓ signed proposal" and the Next line kept asking for the contract. A paper
      state that comes from a signed estimate now falls through to the estimate check (via proposal / estimate).
   3. JOBPAGE2 x PORTALDEF: the portal status line copied into 🧭 Steps & papers carried PORTALDEF's strip, which names every
      paper again ("Not going in: Warranty Certificate · …") under rows that already have their own 📲 In portal switch, and a
      second "Put selected in portal" button. On the job page the strip shows counts only; the header button stays the one.
   Usage: python3 tools/patch_R157FIX.py [index.html]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
MARK = '/* patch R157FIX */'
src = open(path, encoding='utf-8').read()
NEW = ("function stat(){ var c = W._gcJp2Card, e = c && c.querySelector('[data-gcef-st]'); if (!e) return '';   /* patch R157FIX */\n"
       "  try { var x = e.cloneNode(true), lab = { 'data-pd-strip-in': 'In the customer’s portal now: ', 'data-pd-strip-hidden': 'Left out (switched off): ', 'data-pd-strip-out': 'Not going in: ' };\n"
       "    Object.keys(lab).forEach(function(a){ [].forEach.call(x.querySelectorAll('[' + a + ']'), function(d){ var n = +d.getAttribute(a) || 0; d.textContent = lab[a] + (n ? n + ' paper' + (n === 1 ? '' : 's') + ' (\U0001F4F2 In portal on each row)' : 'none yet'); }); });\n"
       "    [].forEach.call(x.querySelectorAll('[data-pd-post]'), function(b){ var d = b.parentNode; if (d && d !== x) d.remove(); else b.remove(); });\n"
       "    return x.innerHTML; } catch (err) { return e.innerHTML; } }")
EDITS = [
    ("function stat(){ var c = W._gcJp2Card, e = c && c.querySelector('[data-gcef-st]'); return e ? e.innerHTML : ''; }",
     NEW),
    ("if (st && st.done && !st.sent && !st.na) return { signed: true, via: 'paper', txt: 'signed contract' };",
     "if (st && st.done && !st.sent && !st.na && st.via !== 'estimate') return { signed: true, via: 'paper', txt: 'signed contract' }; " + MARK),
    ("W._gcPortalDef.postSelected(p) : W._gcPortalDoc.post(p); if (r && r.then)",
     "W._gcPortalDef.postSelected(String(p.id)) : W._gcPortalDoc.post(p); " + MARK + " if (r && r.then)"),
]
n = 0
for old, new in EDITS:   # each fix on its own: already there -> skipped
    if src.count(new) == 1: continue
    assert src.count(old) == 1, ('R157FIX anchor', src.count(old), old[:60])
    src = src.replace(old, new); n += 1
if n: open(path, 'w', encoding='utf-8').write(src); print('R157FIX: patched', n)
else: print('R157FIX: already patched')
