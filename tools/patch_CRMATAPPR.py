#!/usr/bin/env python3
"""patch CRMATAPPR — crm@ e-mails become ✅ Approvals cards; the "📥 Sent to CRM (crm@)" panel is gone (owner 12/14: "don't want this;
it'll just go in Approvals, and if it isn't read correctly we can manually put it in the correct place.").

  python3 tools/patch_CRMATAPPR.py [index.html]

1. the CRMINBOX block: no panel any more (mount() takes it off the page while /crmappr-ui.js is loaded); its ✅ Approvals tab rows come
   from window._gcCrmAppr.rows (the full card: "From <staff> via crm@: <subject>", the guess, the files, Approve / Move to… / Note /
   Deny-archive); its API also hands out api / cat / addDocs;
2. the ✅ Approvals tab (patch APX): the card body hook (window._gcCrmApprRow) under the document strip, and no "send back to the PM"
   ✕ Deny on a crm@ card (its own 🗄 Deny / archive);
3. ONE script tag after gc-features.js: /crmappr-ui.js.
Every find-string must occur exactly once. A re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = 'crmappr-ui.js'
if MARK in src:
    print('already patched')
    sys.exit(0)
EDITS = [
  ("""function mount(){
  wrapSet();
  if (M.denied || !allowed()) { els.forEach(function(w){ if (w.parentNode) w.parentNode.removeChild(w); }); return; }""",
   """function mount(){
  wrapSet();
  if (M.denied || !allowed() || W._gcCrmAppr) { els.forEach(function(w){ if (w.parentNode) w.parentNode.removeChild(w); }); return; }   /* patch CRMATAPPR: no panel — each e-mail is an ✅ Approvals card */"""),
  ("""W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(apxRows);

/* ── the cards ── */""",
   """W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(function(sc, now){ return W._gcCrmAppr ? W._gcCrmAppr.rows(sc, now) : apxRows(sc); });   /* patch CRMATAPPR: the full card */

/* ── the cards ── */"""),
  ("""W._gcCrmInbox = { feed: feed, load: load, state: function(){ return M; }, open: openCard, allowed: allowed, mount: mount };""",
   """W._gcCrmInbox = { feed: feed, load: load, state: function(){ return M; }, open: openCard, allowed: allowed, mount: mount, api: api, cat: cat, addDocs: addDocs };   /* patch CRMATAPPR: + api / cat / addDocs */"""),
  ("""r.src !== 'coi' && denyTo(r) !== null)""", """r.src !== 'coi' && r.src !== 'crm' /* patch CRMATAPPR: its own Deny / archive */ && denyTo(r) !== null)"""),
  ("""    + adStrip(r, where)   /* patch APPRDOC: the document on the card */\n""",
   """    + adStrip(r, where)   /* patch APPRDOC: the document on the card */\n    + (r.src === 'crm' && W._gcCrmApprRow ? W._gcCrmApprRow(r, where) : '')   /* patch CRMATAPPR: a crm@ e-mail — the guess, the files, Move to… */\n"""),
]
for a, b in EDITS:
    assert src.count(a) == 1, ('find-string count != 1', a[:90], src.count(a))
    src = src.replace(a, b)
OLD = '<script src="gc-features.js"></script>'
assert src.count(OLD) == 1, src.count(OLD)
i = src.index(OLD) + len(OLD)
j = src.index('\n', i)
src = src[:j + 1] + '<script src="crmappr-ui.js" defer></script>   <!-- patch CRMATAPPR: crm@ e-mails are ✅ Approvals cards (Approve / Move to… / Note / Deny-archive) -->\n' + src[j + 1:]
open(path, 'w', encoding='utf-8').write(src)
print('patched CRMATAPPR')
