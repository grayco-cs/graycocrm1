#!/usr/bin/env python3
"""patch CREWJOBS (12/28): a field person named on a job's crew (or on today's schedule) saw the job on Home, but
   • 📝 Daily log said "Not on this job for you.",
   • "All jobs ›" said "No jobs found.", 💬 Messages said "No jobs yet.",
   • 📸 GrayCo Photos → the photo → "Which job?" said "No open job for you yet." with only ＋ New job left (a second job gets made for his photo).
   The Home already knows his jobs (patch FIELDALL); now every job list of the phone uses the same answer. Only for the crew app (by role); nobody else's list changes,
   and what he may see on the job (money, the customer's portal) does not change: perms() is untouched.
   Same place, money: 🚛 Dumpsters & equipment showed the rate and the cost to people who see no money. They now see what is on site and the dates; they can still type the
   price from the paper when they add one (it goes to the job).
   tools/fieldportal.js is updated word for word. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
LIST = ("W._gcFPJobs = function(){ return scoped(allJobs()); };",
"""W._gcFPJobs = function(){ var a = allJobs(), l = scoped(a), c = crewJobs(); if (!c.length) return l; var h = {}; l.concat(c).forEach(function(p){ h[s(p.id)] = 1; }); return a.filter(function(p){ return h[s(p.id)]; }); };
/* patch CREWJOBS: a field person's own jobs, as his Home lists them (named on the crew or on today's schedule) */
function crewJobs(){ try { return W._gcField && W._gcField.crewJobs ? arr(W._gcField.crewJobs()) : []; } catch (e) { return []; } }""")
LOG = ("if (a === 'fp-log' && pm.photos) {", "if (a === 'fp-log' && (pm.photos || crewJobs().some(function(j){ return s(j.id) === s(p.id); }))) {   /* CREWJOBS */")
FLD = ("W._gcField = { open: openHome,", "W._gcField = { crewJobs: function(){ return rk() === 'super' ? arr(C().projects).filter(active).filter(mine) : []; } /* patch CREWJOBS */, open: openHome,")
ALL = (": all.filter(function(p){ return a || !mu || p.pm===nm; }) }; }", ": all.filter(function(p){ return a || !mu || p.pm===nm || _cj[p.id]; }) }; }")
ALL2 = ("function _fvhJobs(){ var c=window._crm||{};", "function _fvhJobs(){ var _cj={}; try{ (window._gcField&&window._gcField.crewJobs?window._gcField.crewJobs():[]).forEach(function(p){ _cj[p.id]=1; }); }catch(e){} /* patch CREWJOBS */ var c=window._crm||{};")
EQ = [
("    p = proj(pid) || p; var l = eqOf(p);\n", "    p = proj(pid) || p; var l = eqOf(p), nom = !!(W._gcNoCustMoney && W._gcNoCustMoney());   /* CREWJOBS: people who see no money */\n"),
("What is on site, how long, what it costs. A swap or pick-up date puts a reminder on the PM\\'s and the office\\'s to-do that morning; the running cost is posted to the job.</div>'",
 "What is on site' + (nom ? ' and how long' : ', how long, what it costs') + '. A swap or pick-up date puts a reminder on the PM\\'s and the office\\'s to-do that morning' + (nom ? '' : '; the running cost is posted to the job') + '.</div>'"),
("<th class=\"n\">Days</th><th>Rate</th><th class=\"n\">Cost so far</th><th></th>", "<th class=\"n\">Days</th>' + (nom ? '' : '<th>Rate</th><th class=\"n\">Cost so far</th>') + '<th></th>"),
("        '<td>' + (num(x.flat) ? money0(x.flat) + ' flat' : '') + (num(x.rate) ? (num(x.flat) ? ' + ' : '') + money0(x.rate) + '/' + esc(x.rateBy || 'day') : '') + '</td><td class=\"n\">' + money(eqCost(x)) + '</td>' +",
 "        (nom ? '' : '<td>' + (num(x.flat) ? money0(x.flat) + ' flat' : '') + (num(x.rate) ? (num(x.flat) ? ' + ' : '') + money0(x.rate) + '/' + esc(x.rateBy || 'day') : '') + '</td><td class=\"n\">' + money(eqCost(x)) + '</td>') +"),
("'<tr><td colspan=\"9\" style=\"color:#64748b\">Nothing on site yet.</td></tr>') +", "'<tr><td colspan=\"' + (nom ? 7 : 9) + '\" style=\"color:#64748b\">Nothing on site yet.</td></tr>') +"),
("'</tbody></table></div><div style=\"margin-top:4px\"><b>Total so far: ' + money(l.reduce(function(t, x){ return t + eqCost(x); }, 0)) + '</b></div>' +",
 "'</tbody></table></div>' + (nom ? '' : '<div style=\"margin-top:4px\"><b>Total so far: ' + money(l.reduce(function(t, x){ return t + eqCost(x); }, 0)) + '</b></div>') +"),
]
def one(p, L):
    t = open(p, encoding='utf-8', newline='').read()
    if all(b in t for a, b in L): print('CREWJOBS: already patched', os.path.basename(p)); return
    for a, b in L:
        if t.count(a) != 1: sys.exit('CREWJOBS: %d places in %s: %s' % (t.count(a), os.path.basename(p), a[:80]))
        t = t.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(t); print('CREWJOBS: patched', os.path.basename(p))
one(P, [LIST, LOG, FLD, ALL2, ALL] + EQ)
if len(sys.argv) < 2: one(os.path.join(here, 'fieldportal.js'), [LIST, LOG])
