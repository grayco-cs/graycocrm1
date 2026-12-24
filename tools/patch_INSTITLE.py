#!/usr/bin/env python3
"""patch INSTITLE (owner 12/24: always the title, never a person's name): the position insurance_pm is shown as "Insurance Project Manager" (its key and its
access stay), the call script finds whoever holds it, no tool names on the Xactimate page, and a claim with one estimate says which one is missing.
Also keeps _lib/positions-core.js and _lib/positions-team.js the same as their copies in the page. Needs XACTCMP. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); n = 0
def edit(path, pairs):
    global n
    p = os.path.join(R, path); t0 = t = open(p, encoding='utf-8', newline='').read()
    for a, b in pairs:
        if b in t: continue
        if t.count(a) != 1: sys.exit('INSTITLE: %s: %d times: %s' % (path, t.count(a), a[:80]))
        t = t.replace(a, b); n += 1
    if t != t0: open(p, 'w', encoding='utf-8', newline='').write(t)
CORE = [('insurance_pm: { title: "Insurance Restoration PM"', 'insurance_pm: { title: "Insurance Project Manager"')]
TEAM = [("{ id: 'insurance_pm', label: 'Insurance Restoration Manager' }", "{ id: 'insurance_pm', label: 'Insurance Project Manager' }"),
        ('the least-busy Insurance Restoration Manager / PM', 'the least-busy Insurance Project Manager')]
edit('netlify/functions/_lib/positions-core.js', CORE); edit('netlify/functions/_lib/positions-team.js', TEAM)
edit('index.html', CORE + TEAM + [
    ("function irm(){ var u = byRole(/insurance\\s+restoration\\s+manager/i)[0];", "function irm(){ var u = users().filter(function(x){ return s(x.position) === 'insurance_pm' || /^insurance$/i.test(s(x.role)); })[0] || byRole(/insurance\\s+(restoration|project)\\s+manager/i)[0];   /* patch INSTITLE: whoever holds the position */"),
    ("rule: 'the Insurance Restoration Manager (role); nobody", "rule: 'the Insurance Project Manager (position); nobody"),
    ("rule: 'the Insurance Restoration Manager (role), else", "rule: 'the Insurance Project Manager (position), else"),
    ("'The Insurance Restoration Manager — until someone has that role: Owner 1'", "'The Insurance Project Manager; until someone has that position: Owner 1'"),
    ("'The Insurance Restoration Manager (else the Senior Insurance PM)'", "'The Insurance Project Manager (else the Senior Insurance PM)'"),
    ("return base.indexOf(ROLE) < 0 ? base.concat([ROLE]) : base; }; })();", "return base; }; })();   /* patch INSTITLE: one title for the job. New people get the position Insurance Project Manager in Team; who still has the older role keeps it */"),
    ("Upload the estimate PDF instead (Xactimate → Print → PDF) — Claude reads it.'", "Upload the estimate PDF instead (Xactimate → Print → PDF).'"),
    ("The PDF always works (Claude reads it — lines, rooms, RCV / depreciation / ACV / O&amp;P / tax). An ESX", "The PDF always works: lines, rooms, RCV, depreciation, ACV, O&amp;P and tax. An ESX"),
    ("'the PDF (read by Claude)'", "'the PDF'"),
    ("“Read with Claude” in the panel below reads every line.", "“Read the scan” in the panel below tries again."),
    ("<h3>🤖 Read with Claude · scope without prices · open Xactimate</h3>", "<h3>Read a scan, scope without prices, open Xactimate</h3>"),
    ("  /* supplements waiting on an answer */\n  L.supplements.forEach(function(sp){ var st", "  /* patch INSTITLE: one estimate is here, the other one is missing */\n  (function(){ var e = arr(c.estimates).filter(function(q){ return q && !q.deleted && arr(q.lines).length; }), o = e.some(function(q){ return q.side === 'grayco'; }), a = e.some(function(q){ return q.side === 'carrier'; }); if (o !== a && /^(est|review|supp)$/.test(k)) add('oneside', 'med', o ? 'Add the adjuster’s estimate to compare the two' : 'Add our estimate to compare the two', 'Add it', 'ins4tab', c.id + '|estimate'); })();\n  /* supplements waiting on an answer */\n  L.supplements.forEach(function(sp){ var st"),
])
print('INSTITLE patched (%d)' % n if n else 'INSTITLE already patched')
