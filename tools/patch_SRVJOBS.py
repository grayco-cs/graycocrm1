#!/usr/bin/env python3
"""Idempotent patch SRVJOBS: the CRM page stands down for automations the server now runs (srvjobs-scheduled.js).
The automations GET carries srv = { key: last server run }; while that is fresh (< 2 h) the page's own copy of
appt_confirmations / supplier_po_drafts / proposal_maker (own-PDF estimates only) does nothing. No new timers."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_SRVJOBS__ */'
if MARK in src:
    print('already patched'); sys.exit(0)

EDITS = [
    ("S.serverHeld = o.held || {};",
     "S.serverHeld = o.held || {}; S.srv = (o.srv && typeof o.srv === 'object') ? o.srv : {};   " + MARK),
    ("function gate(key, count){\n  if (on(key)) { ran(key); return true; }",
     "/* patch SRVJOBS: the server runs these now (netlify/functions/_lib/srvjobs.js) — while its last run is fresh (< 2 h) the page stands down\n"
     "   (no 'held', no 'ran': the switch is ON, the server does the work). A stale server run → the page takes over again by itself. */\n"
     "var SRV_DEFER = { appt_confirmations: 1, supplier_po_drafts: 1, proposal_maker: 1 }, SRV_FRESH = 2 * 3600e3;\n"
     "function srvOwns(key){ if (!SRV_DEFER[key]) return false; var t = Date.parse(String(((S.srv || {})[key]) || '')); return isFinite(t) && Date.now() - t < SRV_FRESH && Date.now() - t > -10 * 60e3; }\n"
     "function gate(key, count){\n  if (on(key)) { if (key !== 'proposal_maker' && srvOwns(key)) return false; ran(key); return true; }"),
    ("W._gcAutoGate = gate;",
     "W._gcAutoGate = gate;\nW._gcSrvOwns = srvOwns;   /* patch SRVJOBS */"),
    ("var pmOn = !!(W._gcAutoOn && W._gcAutoOn('proposal_maker')), poOn = !!(W._gcAutoOn && W._gcAutoOn('supplier_po_drafts'));",
     "var pmOn = !!(W._gcAutoOn && W._gcAutoOn('proposal_maker')), poOn = !!(W._gcAutoOn && W._gcAutoOn('supplier_po_drafts'));\n"
     "  /* patch SRVJOBS: the server drafts the supplier POs, and the proposals of estimates whose customer copy is their own PDF */\n"
     "  var srvPo = !!(W._gcSrvOwns && W._gcSrvOwns('supplier_po_drafts')), srvPm = !!(W._gcSrvOwns && W._gcSrvOwns('proposal_maker'));\n"
     "  var srvProp = function(e){ return srvPm && e.estinNow !== true && e.customerSees !== 'template' && /^sb:crm-files\\/[0-9a-f]{64}\\.pdf$/.test(s(e.sourceRef)); };\n"
     "  if (srvPo) poOn = false;"),
    ("      if (eligible(e) === 'ok') pm.push(e);",
     "      if (eligible(e) === 'ok' && !srvProp(e)) pm.push(e);   /* patch SRVJOBS */"),
    ("    if (!poOn && w.po.length && W._gcAutoGate) W._gcAutoGate('supplier_po_drafts'",
     "    if (!poOn && !srvPo && w.po.length && W._gcAutoGate) W._gcAutoGate('supplier_po_drafts'"),
]
for old, new in EDITS:
    assert src.count(old) == 1, ('anchor count != 1', old[:60], src.count(old))
for old, new in EDITS:
    src = src.replace(old, new, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched SRVJOBS')
