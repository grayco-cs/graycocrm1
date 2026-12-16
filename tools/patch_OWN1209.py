#!/usr/bin/env python3
"""Idempotent patch OWN1209 — the owner's answers of 12/9 (titles only, gated by role, never by a name).

1. 📋 Paste a text moves into the estimate builder: off the phone Home (GrayCo Field HOME est / office tiles and the QUICK list);
   tools/own1209.js adds "📋 Paste a text" to the 📐 Estimate Builder (desktop + phone) and "📋 Paste their text" to the PM's simple
   phone estimate on a job. Only empty boxes are filled; labor, lines and prices never.
2. Projects list: the first 100 jobs (the current sort) + "Show more" (100 at a time); the cards / year tabs / sort still work on ALL jobs
   (the list is cut after it is filtered and sorted). window._gcPL100 (a small block early in the page).
3. 📅 Schedule: PMs (Senior PM included) and the Superintendent / Field Supervisor (Foreman) see only their own jobs' items (patch MYSCOPE's
   estimator-only filter widened; the earlier "a PM sees every job to plan crews" exception is gone). Owners, Executives, office: everything.
   tools/myscope.js is edited the same way (patch_MYSCOPE.py keeps the two identical).
4. Senior PM is a title only: positions-core's senior_pm preset = a PM's scope (own) and a PM's capabilities (no jobs.team.assign, no
   leads.reassign.area); the senior_pm seat (first in line for GrayCo leads) stays. index.html, netlify/functions/_lib/positions-core.js
   and docs/positions-catalog.json together (test_POSACCESS checks they agree).
5. The one-time clean-ups run by themselves (tools/own1209.js); the server lets the office run them too: bid-hub op cleanup (archives,
   never deletes; answers the archived ids for ↩ Undo) and gc-backup action leadkeep (read-only).
Usage: python3 tools/patch_OWN1209.py [index.html]
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'index.html')
MARK = '__GC_PATCH_OWN1209__'
JS = open(os.path.join(here, 'own1209.js'), encoding='utf-8').read().rstrip('\n')
assert MARK in JS and '</script' not in JS
changed = []

APPLIED = []   # set once index.html already carries the OWN1209 block (a second run)

def edit_text(src, old, new, name, label):
    if new in src:
        return src
    n = src.count(old)
    if n == 0 and APPLIED:
        return src   # a second run: OWN1209 went in before and a later patch rewrote the text around its change → already applied, leave it
    assert n == 1, 'OWN1209 anchor (%s) %s: found %d times' % (label, name, n)
    changed.append(label + ': ' + name)
    return src.replace(old, new)

# ── 1. index.html ───────────────────────────────────────────────────────────────────────────────────────────────────────
src = open(path, encoding='utf-8').read()
if '<script id="gc-patch-own1209">\n' in src and MARK in src:
    APPLIED.append(1)
def edit(old, new, name):
    global src
    src = edit_text(src, old, new, name, 'index.html')

# 1. 📋 Paste a text: not a Home button any more
edit("""  est:    ['pastejob', 'speak', 'sendest', 'newcust', 'bids', 'visit', 'myleads', 'quickest', 'roofscout', 'photos'],   /* patch FIELDPASTE: + 📋 */""",
     """  est:    ['speak', 'sendest', 'newcust', 'bids', 'visit', 'myleads', 'quickest', 'roofscout', 'photos'],   /* patch OWN1209 (owner 12/9): 📋 Paste a text is in the estimate builder, not on Home */""",
     'HOME est')
edit("""  office: ['pastejob', 'speak', 'appr', 'msgs', 'match', 'todo'],   /* SPEAKTILE: 🎤 Speak (GrayCo Field only) · FIELDPASTE: 📋 */""",
     """  office: ['speak', 'appr', 'msgs', 'match', 'todo'],   /* SPEAKTILE: 🎤 Speak (GrayCo Field only) · OWN1209: 📋 Paste a text is in the estimate builder */""",
     'HOME office')
edit("""  ['paste', '📋', 'Paste a text → new job', 'Customer · phone · address · scope read from a text'],   /* patch FIELDPASTE */\n""",
     """  /* patch OWN1209 (owner 12/9: "paste a text can be in the estimate build"): 📋 Paste a text is in 📐 New estimate / the Estimate Builder, not a Home button */\n""",
     'QUICK paste')

# 2. Projects: the first 100, "Show more"
PL = """<script id="gc-patch-own1209-pl">
/* patch OWN1209 (owner 12/9): the desk Projects list draws the first 100 jobs (the current sort) and "Show more" adds the next 100.
   The cards, year tabs, My / All and the sort work on ALL the jobs: the list is cut only after it is filtered and sorted.
   A change of card / year / My-All starts again at 100. window._gcPL100 = { cut(list, sig), more(e, list, setSort), state() } */
(function(W){
'use strict';
if (W._gcPL100) return;
var STEP = 100, P = { n: STEP, sig: null, total: 0, shown: 0, mores: 0 };
function cut(list, sig){
  if (!Array.isArray(list)) return list;
  sig = String(sig == null ? '' : sig);
  if (sig !== P.sig) { P.sig = sig; P.n = STEP; }
  P.total = list.length; P.shown = Math.min(list.length, P.n);
  return list.length > P.n ? list.slice(0, P.n) : list;
}
function more(e, list, setSort){
  if (!e || !Array.isArray(list) || list.length <= P.n) return null;
  var left = list.length - P.n, next = Math.min(STEP, left);
  return e.jsx('div', { 'data-gc-pl-more': '1', style: { textAlign: 'center', padding: '10px 0 4px' }, children: e.jsx('button', { type: 'button', 'data-gc-pl-btn': '1',
    onClick: function(){ P.n += STEP; P.mores++; try { setSort(function(a){ return Object.assign({}, a); }); } catch (x) {} },
    style: { padding: '8px 18px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 13, fontWeight: 700, cursor: 'pointer' },
    children: 'Show more (' + next + ' more · ' + P.n + ' of ' + list.length + ' shown)' }) });
}
W._gcPL100 = { cut: cut, more: more, step: STEP, state: function(){ return Object.assign({}, P); }, reset: function(){ P.sig = null; P.n = STEP; } };
})(window);
</script>
"""
if 'id="gc-patch-own1209-pl"' not in src:
    edit('<script id="gc-patch-lsguard">', PL + '<script id="gc-patch-lsguard">', 'PL100 helper')
edit("""return e.jsx("div",{style:{border:`1px solid ${u.bdr}`,borderRadius:6,overflow:"hidden"},children:e.jsx("div",{style:{overflowX:"auto"},children:e.jsxs("table",{style:{width:"100%",borderCollapse:"collapse",fontSize:12},children:[e.jsx("thead",{children:e.jsxs("tr",{style:{background:"#f3f5f9"},children:[e.jsx(__gcStable("Pt",Pt),{k:"po",l:"PO#"})""",
     """return e.jsxs("div",{"data-gc-pl100":"1",children:[e.jsx("div",{style:{border:`1px solid ${u.bdr}`,borderRadius:6,overflow:"hidden"},children:e.jsx("div",{style:{overflowX:"auto"},children:e.jsxs("table",{style:{width:"100%",borderCollapse:"collapse",fontSize:12},children:[e.jsx("thead",{children:e.jsxs("tr",{style:{background:"#f3f5f9"},children:[e.jsx(__gcStable("Pt",Pt),{k:"po",l:"PO#"})""",
     'Projects wrapper open')
edit("""e.jsx("tbody",{children:kt.map(jt=>{const at=ji(jt.id),Tt=qs(jt.id),le=(jt.followUps||[]).length;""",
     """e.jsx("tbody",{children:(window._gcPL100?window._gcPL100.cut(kt,Ee+"|"+Ve+"|"+M):kt)/* patch OWN1209: the first 100 */.map(jt=>{const at=ji(jt.id),Tt=qs(jt.id),le=(jt.followUps||[]).length;""",
     'Projects tbody cut')
edit("""]},jt.id)})})]})})})})()]})},Gf=()=>""",
     """]},jt.id)})})]})})}),(window._gcPL100?window._gcPL100.more(e,kt,X):null)/* patch OWN1209: Show more */]})})()]})},Gf=()=>""",
     'Projects Show more')

# 3. 📅 Schedule (MYSCOPE): the PM family and supers / foremen too
SCHED_OLD = """/* 📅 Schedule (the estimator family): their jobs' items, items naming them, items with no job */
(function wrapSched(n){
  var V = W._gcSchedVisible; if (typeof V !== 'function') { if ((n || 0) < 40) later(function(){ wrapSched((n || 0) + 1); }, 500); return; }
  if (V.__myscope) return;
  var V2 = function(list){
    var out = V.apply(this, arguments);
    try { if (family() !== 'estimator' || !Array.isArray(out)) return out; return out.filter(schedMine); } catch (e) { return out; }
  };"""
SCHED_NEW = """/* 📅 Schedule: their jobs' items, items naming them, items with no job — the estimator family, and (patch OWN1209, owner 12/9: "pms can
   only see their jobs on schedule") the PM family (Senior PM included) and the Superintendent / Field Supervisor (Foreman) too: the earlier
   "a PM sees every job to plan crews" exception is gone. Owners, Executives, the office: everything (family() is ''). */
function schedScoped(){
  var f = family(); if (f === 'estimator' || f === 'pm') return true; if (f !== 'field') return false;
  if (vasLabel()) return true;   /* View as Superintendent / Field Supervisor */
  var id = ''; try { var p = W.GC && typeof W.GC.position === 'function' ? W.GC.position() : null; id = s(p && p.id); } catch (e) {}
  return id ? (id === 'superintendent' || id === 'field_supervisor') : true;
}
var SCHED_C = typeof WeakMap === 'function' ? new WeakMap() : null;
(function wrapSched(n){
  var V = W._gcSchedVisible; if (typeof V !== 'function') { if ((n || 0) < 40) later(function(){ wrapSched((n || 0) + 1); }, 500); return; }
  if (V.__myscope) return;
  var V2 = function(list){
    var out = V.apply(this, arguments);
    try {
      if (!Array.isArray(out) || !schedScoped()) return out;
      var me = viewer(), key = Object.keys(jobIds()).join(',') + '|' + low(me && me.name) + '|' + low(me && me.email) + '|' + family();
      var c = SCHED_C && SCHED_C.get(out); if (c && c.key === key) return c.val;   /* the same answer for the same list: the screens' caches hold */
      var val = out.filter(schedMine); if (SCHED_C) SCHED_C.set(out, { key: key, val: val });
      return val;
    } catch (e) { return out; }
  };"""
HEAD_OLD = "     • 📅 Schedule (estimators) — the items of their own jobs, items naming them, items with no job;\n"
HEAD_NEW = "     • 📅 Schedule (estimators; since OWN1209 12/9 PMs, Senior PMs, Superintendents / Foremen too) — the items of their own jobs, items naming them, items with no job;\n"
edit(SCHED_OLD, SCHED_NEW, 'MYSCOPE schedule')
edit(HEAD_OLD, HEAD_NEW, 'MYSCOPE header')

# 4. Senior PM: a title only
SP_OLD = """    senior_pm: { title: "Senior Project Manager", acts_as: "Project Manager", scope: {"leads":"team","jobs":"team","money":"team","people":"team"}, slots: ["senior_pm"], caps: ["approvals.pmstep","customers.edit","customers.view","estimates.build","estimates.send","estimates.view","field.clock","field.dailylog","field.photos","insurance.claims","jobs.close","jobs.create","jobs.edit","jobs.team.assign","jobs.view","leads.create","leads.reassign.area","leads.view","maint.sell","messages.customer","messages.route","money.commissions.own","money.expenses","money.jobcosts","payroll.own","portal.post","subs.view","ui.desk","ui.field"] },"""
SP_NEW = """    senior_pm: { title: "Senior Project Manager", acts_as: "Project Manager", scope: {"leads":"own","jobs":"own","money":"own","people":"own"}, slots: ["senior_pm"], caps: ["approvals.pmstep","customers.edit","customers.view","estimates.build","estimates.send","estimates.view","field.clock","field.dailylog","field.photos","insurance.claims","jobs.close","jobs.create","jobs.edit","jobs.view","leads.create","leads.view","maint.sell","messages.customer","messages.route","money.commissions.own","money.expenses","money.jobcosts","payroll.own","portal.post","subs.view","ui.desk","ui.field"] },"""
edit(SP_OLD, SP_NEW, 'positions senior_pm')

# 5. the block
OPEN = '<script id="gc-patch-own1209">\n'
if OPEN in src:
    i = src.index(OPEN) + len(OPEN); j = src.index('</script>', i)
    if src[i:j].rstrip('\n') != JS:
        src = src[:i] + JS + '\n' + src[j:]; changed.append('index.html: block refreshed')
else:
    src = src.rstrip('\n') + '\n' + OPEN + JS + '\n</script>\n'; changed.append('index.html: block added')
assert src.count(MARK) >= 1 and src.count(OPEN) == 1

# ── the other files (only when patching the repository's own index.html) ────────────────────────────────────────────────
others = {}
if os.path.abspath(path) == os.path.abspath(os.path.join(root, 'index.html')):
    def other(rel, pairs):
        p = os.path.join(root, rel); t = open(p, encoding='utf-8').read()
        for old, new, name in pairs:
            t = edit_text(t, old, new, name, rel)
        others[p] = t
    other('tools/myscope.js', [(SCHED_OLD, SCHED_NEW, 'schedule'), (HEAD_OLD, HEAD_NEW, 'header')])
    other('netlify/functions/_lib/positions-core.js', [(SP_OLD, SP_NEW, 'senior_pm')])
    other('docs/positions-catalog.json', [(
        '''    "jobs.edit",
    "jobs.team.assign",
    "jobs.view",
    "leads.create",
    "leads.reassign.area",
    "leads.view",
    "maint.sell",
    "messages.customer",
    "messages.route",
    "money.commissions.own",
    "money.expenses",
    "money.jobcosts",
    "payroll.own",
    "portal.post",
    "subs.view",
    "ui.desk",
    "ui.field"
   ],
   "scope": {
    "leads": "team",
    "jobs": "team",
    "money": "team",
    "people": "team"
   },
   "slots_eligible": [
    "senior_pm"
   ],''',
        '''    "jobs.edit",
    "jobs.view",
    "leads.create",
    "leads.view",
    "maint.sell",
    "messages.customer",
    "messages.route",
    "money.commissions.own",
    "money.expenses",
    "money.jobcosts",
    "payroll.own",
    "portal.post",
    "subs.view",
    "ui.desk",
    "ui.field"
   ],
   "scope": {
    "leads": "own",
    "jobs": "own",
    "money": "own",
    "people": "own"
   },
   "slots_eligible": [
    "senior_pm"
   ],''', 'senior_pm preset')])
    other('netlify/functions/bid-hub.js', [
        ("  if (!who.admin) return { code: 403, error: 'Only an admin cleans up the bid portal.' };",
         "  if (!who.admin && !who.office) return { code: 403, error: 'Only an admin or the office cleans up the bid portal.' };   /* patch OWN1209: the one-time clean-up runs for the office too (archives, never deletes) */",
         'cleanup: office'),
        ("  return { ok: true, archived: todo.length };\n}",
         "  return { ok: true, archived: todo.length, ids: todo.map(j => j.id) };   /* patch OWN1209: the ids, for ↩ Undo (op restore) */\n}",
         'cleanup: ids')])
    other('netlify/functions/gc-backup.js', [
        ("    if (!require('./_lib/staff-role.js').isAdmin(who)) return { statusCode: 403, headers, body: JSON.stringify({ error: 'Admins only.' }) };",
         "    let rq0 = {}; try { rq0 = JSON.parse(event.body || '{}') || {}; } catch (e) {}\n"
         "    const SR0 = require('./_lib/staff-role.js');\n"
         "    /* patch OWN1209: the one-time ↩ Restore priorities (read-only leadkeep) also runs for the office */\n"
         "    if (!SR0.isAdmin(who) && !(rq0.action === 'leadkeep' && SR0.isOfficeOrAdmin(who))) return { statusCode: 403, headers, body: JSON.stringify({ error: 'Admins only.' }) };",
         'leadkeep: office')])

if changed:
    open(path, 'w', encoding='utf-8').write(src)
    for p, t in others.items():
        open(p, 'w', encoding='utf-8').write(t)
    print('OWN1209 patched:\n  ' + '\n  '.join(changed))
else:
    print('OWN1209 already patched')
