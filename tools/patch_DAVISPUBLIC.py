#!/usr/bin/env python3
"""patch DAVISPUBLIC (owner 12/28: "only show davis bacon payroll button on state school government and public commercial jobs, not private ones").
The rule itself is C.showFor in davisbacon-core.js, the box and the job page are davisbacon-ui.js. In the page:
  1. one more job type, "Commercial (Government / School)", in every Type list: picking it on a public job whose words do not say so shows the box.
     It is a commercial job everywhere "Commercial TI" is (every rule reads the word Commercial; the few lists that name each type get it here).
  2. Edit Project: Type goes through window._gcDavisType, and so does a type changed anywhere else (window._gcxPatchJob, 'Missing job data'): picked later on a job that is
     already here it asks the office, it never switches the payroll on by itself.
  3. the word "School" in the type is not a school for the lead paint "children live here" form or the maintenance prospect list.
Copies kept in step: tools/datafull.js, tools/jobinfo_block.html, tools/propterms.js (tools/mainttab.js is an older copy: not touched).
Tests: tools/tests/test_DAVISPUBLIC_fn.mjs, test_DAVISPUBLIC.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
G = 'Commercial (Government / School)'; MARK = '/* patch DAVISPUBLIC */'
def die(m): sys.exit('DAVISPUBLIC: ' + m)
def rd(f): return open(f, encoding='utf-8', errors='surrogateescape', newline='').read()
def wr(f, t): open(f, 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t)
OFFT = ".replace(/commercial \\(government \\/ school\\)/ig, 'commercial')"
R = [   # (what, old, new, tools copy)
 ('the Type list', 'nd=["Residential Reno","Commercial Reno","Commercial TI",', 'nd=["Residential Reno","Commercial Reno","Commercial TI","%s",' % G, ''),
 ('Edit Project', 'value:z.type||"Residential Reno",onChange:G=>De({...z,type:G.target.value})', 'value:z.type||"Residential Reno",onChange:G=>{const _t=G.target.value;De(St=>window._gcDavisType?window._gcDavisType(St,_t):{...St,type:_t})}' + MARK, ''),
 ('a type changed anywhere else', "  if(!pid || !patch || typeof patch !== 'object') return Promise.resolve(false);\n  return new Promise(function(res, rej){ PJQ.push(", "  if(!pid || !patch || typeof patch !== 'object') return Promise.resolve(false);\n  if(patch.type && window._gcDavisPatch) patch = window._gcDavisPatch(pid, patch);   " + MARK + "\n  return new Promise(function(res, rej){ PJQ.push(", ''),
 ('code-made jobs: the list', "var CRM_TYPES = ['Residential Reno', 'Commercial Reno', 'Commercial TI',", "var CRM_TYPES = ['Residential Reno', 'Commercial Reno', 'Commercial TI', '%s'," % G, ''),
 ('code-made jobs: a public type stays', "  var people = [e.estimator, e.by, e.author, l && l.estimator, l && l.pm]", "  if ([l && l.type, l && l.projectType, l && l.jobType, e.jobType, e.type].some(function(t){ return low(t) === '%s'; })) return '%s';   %s\n  var people = [e.estimator, e.by, e.author, l && l.estimator, l && l.pm]" % (G.lower(), G, MARK), ''),
 ('the small edit window', "var TYPE_OPTS = ['Residential Reno','Commercial Reno','Commercial TI',", "var TYPE_OPTS = ['Residential Reno','Commercial Reno','Commercial TI','%s'," % G, ''),
 ('the checklist', "      return JOB_TEMPLATES[keys[i]];\n    }\n  }\n", "      return JOB_TEMPLATES[keys[i]];\n    }\n  }\n  if(/^commercial/i.test(jobType)) return JOB_TEMPLATES['Commercial TI'];   " + MARK + "\n", ''),
 ('the first checks of a new job', 'ha(y[Le.type]||y["Residential Reno"])', 'ha(y[Le.type]||y[/^commercial/i.test(Le.type||"")?"Commercial TI":"Residential Reno"])', ''),
 ('no thank-you', "var COMMERCIAL = ['Commercial Reno','Commercial TI'];", "var COMMERCIAL = ['Commercial Reno','Commercial TI','%s'];" % G, ''),
 ('phone: new project', '<option>Commercial TI</option><option>Roofing</option>', '<option>Commercial TI</option><option>%s</option><option>Roofing</option>' % G, ''),
 ('lead paint: the type is not a school (1)', "function leadStrip(t){ t = String(t == null ? '' : t).toLowerCase();", "function leadStrip(t){ t = String(t == null ? '' : t).toLowerCase()%s;   %s\n " % (OFFT, MARK), ''),
 ('lead paint: the type is not a school (2)', "pj.name].map(s).join(' ')).toLowerCase()); }", "pj.name].map(s).join(' ')).toLowerCase()%s); }" % OFFT, ''),
 ('a lead becomes a job', 'var TYPES = ["Residential Reno","Commercial Reno","Commercial TI",', 'var TYPES = ["Residential Reno","Commercial Reno","Commercial TI","%s",' % G, ''),
 ('maintenance prospects', "var t = s(p.type) + ' ' + s(p.jobType); if (/commercial|industrial|church", "var t = (s(p.type) + ' ' + s(p.jobType))%s; if (/commercial|industrial|church" % OFFT, ''),
 ('Missing job data', "var TYPES = ['Residential Reno', 'Commercial TI', 'Commercial Reno',", "var TYPES = ['Residential Reno', 'Commercial TI', 'Commercial Reno', '%s'," % G, 'datafull.js'),
 ('Missing job data: Fix', "  if (typeof W._setProjects !== 'function') return false;\n  manual('job data');\n", "  if (typeof W._setProjects !== 'function') return false;\n  manual('job data'); var dv0 = Object.assign({}, proj(pid));   " + MARK + "\n", 'datafull.js'),
 ('Missing job data: Fix (2)', "var q = Object.assign({}, p); mut(q); q.updatedAt = nowIso(); q.updatedBy = myName() || q.updatedBy; return q; }); });", "var q = Object.assign({}, p); mut(q); if (W._gcDavisRetype && s(q.type) !== s(dv0.type)) q = W._gcDavisRetype(q, q.type, dv0); q.updatedAt = nowIso(); q.updatedBy = myName() || q.updatedBy; return q; }); });", 'datafull.js'),
 ('invoice matching: new job', "['Commercial TI', 'Commercial TI'], ['New Construction'", "['Commercial TI', 'Commercial TI'], ['%s', '%s'], ['New Construction'" % (G, G), ''),
 ('phone: job info', "var TYPES = ['Residential Reno', 'Commercial Reno', 'Commercial TI',", "var TYPES = ['Residential Reno', 'Commercial Reno', 'Commercial TI', '%s'," % G, 'jobinfo_block.html'),
 ('a job from its estimate', "  if (/^commercial/i.test(t)) return 'Commercial TI';", "  if (low(t) === '%s') return '%s';   %s\n  if (/^commercial/i.test(t)) return 'Commercial TI';" % (G.lower(), G, MARK), 'propterms.js'),
]
t = rd(p); done = MARK in t
if not done:
    for what, a, b, f in R:
        if t.count(a) != 1: die('%s: %d places' % (what, t.count(a)))
        t = t.replace(a, b)
    wr(p, t)
c = 0
for what, a, b, f in R:
    if not f: continue
    q = os.path.join(root, 'tools', f); x = rd(q)
    if b in x: continue
    if x.count(a) != 1: die('tools/%s: %d places' % (f, x.count(a)))
    wr(q, x.replace(a, b)); c += 1
print('DAVISPUBLIC: already patched' if done and not c else 'DAVISPUBLIC: %d places in the page, %d copies in tools' % (0 if done else len(R), c))
