#!/usr/bin/env python3
"""Idempotent patch PICKROLES (owner 12/10, with a screenshot of the bid site's Estimator list): "I added a new APM and superintendent
that also can estimate. All APMs can estimate, so can PMs. If you're just an estimator you can only estimate."

One rule for every ESTIMATOR and PM picker: netlify/functions/_lib/pickroles.js (copied into the page word for word, window._gcPickRoles).
  • Estimator pickers: role or second role ("Also works as", role2) Estimator / Project Manager / Assistant Project Manager (APM), an
    Owner / Admin, or the person's "Can estimate" (people record canEstimate: true). Never the office (it is not an estimator pool).
  • PM pickers: Project Manager, APM, Owner / Admin (role or second role) — never someone who is only an Estimator.
What this changes in index.html (each anchor must match exactly once):
  1. the rule's block, before patch DUPJOB (whose helpers every picker uses): _gcCanPMUser / _gcCanEstimate follow it; + _gcCanEstUser
  2. DUPJOB's picker sweep: an estimator select (by its label) hides people who cannot estimate (the existing sweep, no new timer)
  3. the estimate builder's Estimator list, the Lead Inbox "Assign" dialog (PM / the estimator on a bid), the Leads hub 👤 Assign picker,
     the lead's 👤 Invite estimator… / Give to… (PORTALSTAGE), the bid contacts' PM / Estimator (System → bid details), the job's PM
     select, the Bid Board "Assigned To (Estimator/PM)", the Job team PM list (PMG: never a pure estimator)
  4. ⚙ Admin → 👤 Employees → ✏️ EDIT: "Can estimate" No / Yes (stamped: canEstimateAt + updatedAt, + window._gcPeopleStamp when
     patch PEOPLEKEEP is there); 🧩 Team & positions → ➕ Add a person: a "Can estimate" tick written on the new person's record
  5. the page's copy of netlify/functions/_lib/leadsadm.js (the Owners' text menu / the lead-watch assign choices) is refreshed
Gated by role or the flag, never by a name. No pop-ups, no new timers.
Usage: python3 tools/patch_PICKROLES.py [index.html]"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_PICKROLES__'
if MARK in t:
    print('PICKROLES: already patched'); sys.exit(0)
for need in ('__GC_PATCH_DUPJOB__', '__GC_PATCH_APMLEADS__', '__GC_PATCH_APMROLE__', '__GC_PATCH_POSTEAM__', '__GC_PATCH_LEADSADM__', 'patch PORTALSTAGE'):
    assert need in t, 'PICKROLES needs ' + need

def once(old, new):
    global t
    c = t.count(old); assert c == 1, ('PICKROLES anchor', c, old[:120]); t = t.replace(old, new)

lib = open(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'pickroles.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in lib.lower()

# 1. the rule + DUPJOB's helpers
once('/* __GC_PATCH_DUPJOB__ — one job per estimate',
     '/* ' + MARK + ' — who is in the estimator / PM pickers (tools/patch_PICKROLES.py); the rule: netlify/functions/_lib/pickroles.js (word for word) */\n'
     '/* ── pickroles.js (begin) ── */\n' + lib + '\n/* ── pickroles.js (end) ── */\n'
     '/* __GC_PATCH_DUPJOB__ — one job per estimate')
once("function canPMUser(u){ if (!u || u.active === false || isOfficeUser(u)) return false; var r = low(u.role);",
     "function canPMUser(u){ if (!u || u.active === false || isOfficeUser(u)) return false; if (W._gcPickRoles) return W._gcPickRoles.canPm(u);   /* patch PICKROLES */ var r = low(u.role);")
once("function canEstimate(n){ var u = userOf(n); return !!u && u.active !== false && !isOfficeUser(u); }",
     "function canEstimate(n){ return canEstUser(userOf(n)); }\n"
     "/* patch PICKROLES: Estimator / PM / APM (role or second role), an Owner, or \"Can estimate\" — never the office */\n"
     "function canEstUser(u){ if (!u || u.active === false) return false; return W._gcPickRoles ? W._gcPickRoles.canEstimate(u) : !isOfficeUser(u); }\n"
     "W._gcCanEstUser = canEstUser; W._gcOnlyEstimator = function(u){ return !!(W._gcPickRoles && W._gcPickRoles.onlyEstimator(u)); };")

# 2. the sweep: estimator selects
once("    if (!/\\bpm\\b|project manager|_gcpmsel|ldi-pm/.test(hint) || /estimat|filter|every pm|everyone/.test(hint)) continue;",
     "    if (/estimat/.test(hint) && !/filter|every|everyone|whose|gc-la-ep|gc-la-dp|senior/.test(hint + ' ' + low(sel.className))) {   /* patch PICKROLES: an estimator select */\n"
     "      for (var q = 0; q < opts.length; q++) { var oq = opts[q], vq = clean(oq.value || oq.text); if (!vq || oq.selected || oq.hidden) continue; var uq = userOf(vq); if (uq && !canEstUser(uq)) { oq.hidden = true; oq.disabled = true; } }\n"
     "      continue;\n"
     "    }\n"
     "    if (!/\\bpm\\b|project manager|_gcpmsel|ldi-pm/.test(hint) || /estimat|filter|every pm|everyone/.test(hint)) continue;")

# 3. the pickers
once("      if(u.active===false) return false;                 // fired/disabled only\n      return true;",
     "      if(u.active===false) return false;                 // fired/disabled only\n      return window._gcCanEstUser ? window._gcCanEstUser(u) : true;   /* patch PICKROLES: estimators, PMs, APMs, Owners, \"Can estimate\" */")
once("if(pm && !firedNames[pm] && (!window._gcUserOf || window._gcUserOf(pm))) list.push(pm);",
     "if(pm && !firedNames[pm] && (!window._gcUserOf || window._gcUserOf(pm)) && (!window._gcCanEstimate || window._gcCanEstimate(pm))) list.push(pm);   /* patch PICKROLES */")
once("'<select id=\"ldi-pm\">' + opt('', 'Pick…', '') + pmNames().map(",
     "'<select id=\"ldi-pm\">' + opt('', 'Pick…', '') + pmNames().filter(function(n){ var P = window._gcPickRoles, u = P && window._gcUserOf ? window._gcUserOf(n) : null; return !u || (_bidA ? P.canEstimate(u) : P.canPm(u)); }).map(")   # patch PICKROLES
once("  var ppl = people().map(function(n){ var ld = loadOf(n); return { n: n, ld: ld }; })",
     "  var _pk = (function(){ var L = leads().filter(function(x){ return x && ids.indexOf(x.id) > -1; }), b = L.filter(isBidL).length; return L.length && !b ? 'pm' : 'est'; })();   /* patch PICKROLES: a bid → who can estimate; a lead → a PM / APM / Owner */\n"
     "  var ppl = people().filter(function(n){ var P = W._gcPickRoles, u = P && W._gcUserOf ? W._gcUserOf(n) : null; return !u || (_pk === 'pm' ? P.canPm(u) : P.canEstimate(u)); }).map(function(n){ var ld = loadOf(n); return { n: n, ld: ld }; })")
once("if (!u || u.active === false || !s(u.name) || seen[low(u.name)] || !SE_ROLE.test(seRoleTxt(u))) return false;",
     "if (!u || u.active === false || !s(u.name) || seen[low(u.name)] || !(W._gcPickRoles ? W._gcPickRoles.canEstimate(u) : SE_ROLE.test(seRoleTxt(u)))) return false;   /* patch PICKROLES */")
once("function staffSel(k, v){ var us = staffUsers(), has =",
     "function staffSel(k, v){ var us = staffUsers().filter(function(u){ var P = window._gcPickRoles; return !P || low(u.name) === low(v) || (k === 'pmName' ? P.canPm(u) : k === 'estName' ? P.canEstimate(u) : true); }), has =")   # patch PICKROLES
once('.filter(G=>G.active).map(G=>e.jsx("option",{value:G.name,children:G.name},G.id))]}),window._gcPmTrack?window._gcPmTrack.under(',
     '.filter(G=>G.active&&(!window._gcCanPMUser||window._gcCanPMUser(G)||G.name===z.pm))/* patch PICKROLES */.map(G=>e.jsx("option",{value:G.name,children:G.name},G.id))]}),window._gcPmTrack?window._gcPmTrack.under(')
once('children:"— Unassigned —"}),(window._gcPeopleOnce?window._gcPeopleOnce(An):An).filter(M=>M.active).map(M=>e.jsx("option",{value:M.name,children:M.name},M.id))',
     'children:"— Unassigned —"}),(window._gcPeopleOnce?window._gcPeopleOnce(An):An).filter(M=>M.active&&(!window._gcCanEstUser||window._gcCanEstUser(M)||M.name===Z.assignedTo))/* patch PICKROLES */.map(M=>e.jsx("option",{value:M.name,children:M.name},M.id))')
once("/*JOBTEAM*/ function jobPms(){ return active(allUsers()).filter(function(u){ return isPm(u) || isApm(u) || isAdminUser(u); }); }",
     "/*JOBTEAM*/ function jobPms(){ return active(allUsers()).filter(function(u){ return (isPm(u) || isApm(u) || isAdminUser(u)) && !(W._gcPickRoles && W._gcPickRoles.onlyEstimator(u)); }); }   /* patch PICKROLES: never a pure estimator */")

# 4a. ✏️ EDIT: "Can estimate" (saved + stamped)
once('...((K.role2||(W&&W.role2))?{role2:K.role2&&K.role2!==K.role?K.role2:""}:{})/* APMLEADS */}/* patch SUP1099',
     '...((K.role2||(W&&W.role2))?{role2:K.role2&&K.role2!==K.role?K.role2:""}:{})/* APMLEADS */'
     ',...((K.canEstimate!=null||(W&&W.canEstimate!=null))?{canEstimate:K.canEstimate===true,...(K.canEstimate===true!==((W&&W.canEstimate)===true)?{canEstimateAt:new Date().toISOString(),updatedAt:new Date().toISOString(),...((window._gcPeopleStamp&&window._gcPeopleStamp(W||{},{canEstimate:K.canEstimate===true}))||{})}:{})}:{})/* PICKROLES */'
     '}/* patch SUP1099')
once('he is told on assignment like anyone."}),/* __GC_PATCH_APMLEADS__ */',
     'he is told on assignment like anyone."}),/* __GC_PATCH_APMLEADS__ */'
     'e.jsx(re,{l:"Can estimate",children:e.jsxs("select",{style:R,"data-gc-canest":"1",value:K.canEstimate===true?"yes":"no",onChange:Te=>$e({...K,canEstimate:Te.target.value==="yes"}),'
     'children:[e.jsx("option",{value:"no",children:"No — by role (Estimator, PM, APM, Owner)"},"no"),e.jsx("option",{value:"yes",children:"Yes — also in the estimator pickers"},"yes")]})}),/* patch PICKROLES */')
# 4b. ➕ Add a person: the tick, kept on the form, written on the new record
once("    + (pos ? extrasHtml(pos) : '')",
     "    + '<label style=\"display:flex;gap:6px;align-items:center;margin-top:8px;font-size:13px\"><input type=\"checkbox\" data-f=\"canEst\"' + (F.canEst ? ' checked' : '') + '> Can estimate <span class=\"n\" style=\"margin:0\">— also in the estimator pickers (Estimators, PMs, APMs and Owners are by role)</span></label>'   /* patch PICKROLES */\n"
     "    + (pos ? extrasHtml(pos) : '')")
once("    S.form[f] = t.value; if (f === 'pay' || f === 'start') return;",
     "    if (f === 'canEst') { S.form.canEst = !!t.checked; return; }   /* patch PICKROLES */\n    S.form[f] = t.value; if (f === 'pay' || f === 'start') return;")
once("      if (j && j.ok) { S.result = j; peopleRec(j.person); load(); }",
     "      if (j && j.ok) { S.result = j; peopleRec(Object.assign({}, j.person, F.canEst ? { canEstimate: true } : {})); load(); }   /* patch PICKROLES */")
once("function peopleRec(p){\n  if (!p || !p.email) return false;",
     "function peopleRec(p){\n  if (!p || !p.email) return false;\n"
     "  var ce = p.canEstimate === true ? { canEstimate: true, canEstimateAt: new Date().toISOString(), updatedAt: new Date().toISOString() } : {};   /* patch PICKROLES */")
once("active: true, phone: u.phone || p.phone, payType: p.payType || u.payType, hireDate: u.hireDate || p.startDate })",
     "active: true, phone: u.phone || p.phone, payType: p.payType || u.payType, hireDate: u.hireDate || p.startDate }, ce)")
once("positionId: p.positionId, addedFrom: 'positions' }]);",
     "positionId: p.positionId, addedFrom: 'positions', canEstimate: ce.canEstimate, canEstimateAt: ce.canEstimateAt }]);")

# 5. the page's copy of leadsadm.js
LB, LE = '/* ── leadsadm.js (begin) ── */', '/* ── leadsadm.js (end) ── */'
la = open(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'leadsadm.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in la.lower() and 'patch PICKROLES' in la
a, b = t.find(LB), t.find(LE)
assert a > 0 and b > a and t.count(LB) == 1 and t.count(LE) == 1, 'PICKROLES: the leadsadm block'
t = t[:a + len(LB)] + '\n' + la + '\n' + t[b:]

assert t.count(MARK) == 1 and t.count('/* ── pickroles.js (begin) ── */') == 1
open(p, 'w', encoding='utf-8').write(t)
print('PICKROLES: patched')
