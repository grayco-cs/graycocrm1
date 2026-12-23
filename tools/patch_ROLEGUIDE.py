#!/usr/bin/env python3
"""patch ROLEGUIDE: a superintendent's / APM's Welcome card, tour and "How do I…" show their own work (My day, jobs, photos, schedule,
messages) — not the PM's leads, estimates, invoices and change orders, which those roles do not have (by ROLE: _gcNoCustMoney).
Changes index.html and the word-for-word copies tools/pmjan_block.js, tools/roleday2_block.js. Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
R = [
 ('pmjan_block.js', "function pmTour(){\n  var idx = 0,", "/* patch ROLEGUIDE: a superintendent / APM (no customer money) is shown his own work, not leads, estimates and approvals of money */\nfunction noMon(){ try { return !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) { return false; } }\nfunction steps(){ if (!noMon()) return PMSTEPS;\n  return PMSTEPS.filter(function(x){ return /^(My day|Messages)/.test(x.title); }).concat([\n    { icon: '◫', title: 'The job page', body: 'Projects → the job: the schedule, plans, photos, papers, subs and daily logs.' },\n    { icon: '📱', title: 'The phone app', body: 'On your phone open the CRM in Safari / Chrome and Add to Home Screen. Same sign-in: your schedule, the job page and photos.' }\n  ]).map(function(x){ return x.title === 'My day' ? { icon: x.icon, title: x.title, body: 'Your home page is your day: your schedule, your jobs and your To-Do. 📋 My day has today\\'s log for each job. Start every morning here.' } : x; }); }\nfunction pmTour(){\n  var PMSTEPS = steps(), idx = 0,"),
 ('pmjan_block.js', "W._gcPmTourSteps = function(){ return PMSTEPS.map(", "W._gcPmTourSteps = function(){ return steps().map("),
 ('pmjan_block.js', "  var rows = pm ? [['☀️', 'My day',", "  var rows = pm && noMon() ? [['☀️', 'My day', 'your schedule, your jobs and To-Do'], ['📒', 'Daily log', 'what was done today, on each job'], ['📸', 'Photos', 'on the job, from your phone'], ['📅', 'Schedule', 'crews, subs and visits'], ['💬', 'Messages', 'the team and your jobs']]\n    : pm ? [['☀️', 'My day',"),
 ('roleday2_block.js', "function htmlHow(){\n  return ", "/* patch ROLEGUIDE: a superintendent / APM (no customer money, by role) is not shown leads, estimates, change orders and invoices */\nfunction noMon(){ try { return !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) { return false; } }\nvar NOT_FIELD = { leads: 1, lsa: 1, est: 1, send: 1, co: 1, inv: 1 };\nvar FIELD_TXT = { myday: 'Your home: 📅 My schedule, your jobs and your To-Do. 📋 My day has today\\'s log for each of your jobs.', jobs: '◫ Projects lists your jobs: schedule, papers and photos on each one.', sched: 'Add it on the job. 📅 Schedule shows everything booked.' };\nfunction howList(){ if (!noMon()) return HOW; return HOW.filter(function(h){ return !NOT_FIELD[h[0]]; }).map(function(h){ return FIELD_TXT[h[0]] ? [h[0], h[1], h[2], FIELD_TXT[h[0]], h[4], h[5]] : h; }); }\nfunction htmlHow(){\n  var HOW = howList();\n  return "),
 ('roleday2_block.js', "how: function(){ return HOW.map(", "how: function(){ return howList().map("),
 ('roleday2_block.js', "    { k: 'leads', t: '◈ Your leads', d: 'In ◈ Leads: the leads the office or an admin gave you.', b: 'Open Leads' }\n  ];", "    { k: 'leads', t: '◈ Your leads', d: 'In ◈ Leads: the leads the office or an admin gave you.', b: 'Open Leads' }\n  ].filter(function(x){ return !(x.k === 'leads' && noMon()); });   /* ROLEGUIDE */"),
]
n = 0
for f in ['index.html', 'pmjan_block.js', 'roleday2_block.js']:
    p = os.path.join(root if f == 'index.html' else here, f); t = open(p, encoding='utf-8', newline='').read(); k = 0
    for g, a, b in R:
        if f != 'index.html' and f != g: continue
        if b in t: continue
        c = t.count(a)
        if c != 1: sys.exit('ROLEGUIDE %s: %d of: %s' % (f, c, a[:90]))
        t = t.replace(a, b); k += 1
    if k: open(p, 'w', encoding='utf-8', newline='').write(t); n += k; print('  %s: %d' % (f, k))
print('ROLEGUIDE patched (%d)' % n if n else 'ROLEGUIDE already patched')
