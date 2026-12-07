#!/usr/bin/env python3
"""TPAONLY (owner 12/7: "idk why this is here — it's not a job yet and it's not TPA source"): 📆 TPA dates lists only claims that
have a TPA program set (claim.program, not empty / "none") AND belong to a real job (its projectId is a job in the CRM that is not
deleted / archived / lost). An insurance claim on a lead, or a claim with no program, keeps its own claim timers on the claim page
but is not in TPA dates (the list, its Home count and the insurance PM's section)."""
M = '/* TPAONLY */'
A = "  claimsVis().forEach(function(c){ try { arr(A.more.milestones(c)).forEach(function(m){ if (m && m.due && !m.at) out.push({ c: c, l: s(m.l), due: s(m.due), late: !!m.late }); }); } catch (e) {} });"
B = ("  claimsVis().filter(function(c){ var pg = s(c.program), p = proj(c.projectId); return pg && !/^(none|no|n\\/a|-)$/i.test(pg) && !!p && !p.deleted && !p.archived && !/lost|dead|declined|cancel/i.test(s(p.status) + ' ' + s(p.stage)); })   /* TPAONLY */\n"
     "    .forEach(function(c){ try { arr(A.more.milestones(c)).forEach(function(m){ if (m && m.due && !m.at) out.push({ c: c, l: s(m.l), due: s(m.due), late: !!m.late }); }); } catch (e) {} });")
for path in ('index.html', 'tools/roleapps.js'):
    t = open(path, encoding='utf-8').read()
    if M in t: print(path, 'already patched'); continue
    assert t.count(A) == 1, (path, t.count(A))
    open(path, 'w', encoding='utf-8').write(t.replace(A, B)); print(path, 'patched')
