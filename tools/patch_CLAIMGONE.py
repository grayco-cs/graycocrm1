#!/usr/bin/env python3
"""CLAIMGONE: 1. a claim somebody archived does not come back by itself as an empty second claim of the same job or lead (index.html and
tools/claimauto_block.js, word for word); 2. the person whose position is Senior Insurance PM (picked in Team & positions) sees every claim
and can give claims to others, also when nobody pressed the separate "seat" in Team roles (the server already goes by the position)."""
import os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def patch(f, reps):
    p = os.path.join(R, *f.split('/')); t = open(p, encoding='utf-8', newline='').read()
    if 'patch CLAIMGONE' in t: print(f + ': already patched'); return
    for a, b in reps:
        assert t.count(a) == 1, (f, t.count(a), a[:80]); t = t.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(t); print(f + ': patched')
AUTO = [
 ("  var leadOfJob = {}; Object.keys(o.jobOf)", "  var off = {}; Object.keys(map || {}).forEach(function(k){ var c = map[k]; if (!c || c.deleted !== true) return; [c.projectId, c.leadId, o.jobOf[s(c.leadId)]].map(s).forEach(function(i){ if (i) off[i] = 1; }); });   /* patch CLAIMGONE: archived by a person: not made again under another id */\n  var leadOfJob = {}; Object.keys(o.jobOf)"),
 ("    if (l && hl[s(l.id)]) { o.covered[s(p.id)] = hl[s(l.id)]; return; }\n", "    if (l && hl[s(l.id)]) { o.covered[s(p.id)] = hl[s(l.id)]; return; }\n    if (off[s(p.id)]) return;\n"),
 ("    if ((!won && !openLead(l)) || hl[s(l.id)] ||", "    if ((!won && !openLead(l)) || hl[s(l.id)] || off[s(l.id)] ||")]
patch('tools/claimauto_block.js', AUTO)
patch('index.html', AUTO + [("if (/^senior_insurance_pm$/.test(s(m.position)) || /senior/i.test(s(m.role))) return true;", "if (/^senior_insurance_pm$/.test(s(m.position)) || (/^senior_insurance_pm$/.test(s(m.positionId)) && effRole() === 'Insurance') /* patch CLAIMGONE */ || /senior/i.test(s(m.role))) return true;")])
