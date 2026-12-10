#!/usr/bin/env python3
# patch_APMLEADS.py <index.html> — a SECOND ROLE on a person (owner 12/10: "lets add [a 1099 superintendent] as a apm, hes a hybrid
# role ... i want to give him leads to bid as a pm").
#   Admin → Employees → EDIT → "Also works as (2nd role)" beside Role / Employment: Assistant PM · Project Manager · Estimator ·
#   Superintendent (never Admin / Office — a second role adds work screens, never admin rights). Saved on the people record as role2.
#   With a second role the person keeps everything of the main role (menu, Field app, 1099 / W-2) and also:
#     • the second role's tabs in the left menu (an APM / PM: Leads, Estimates, Estimate Builder …), after the main role's own;
#     • is offered as PM in every PM pick-list (lead / job PM, "Who is the PM on this job?"), in the APM and Job team pickers
#       (patch PMG), and as an estimator (DUPJOB) when the second role is Estimator;
#     • posts bid items on his estimates like a PM (ESTTYPES).
#   Notices on assignment need nothing new: "Assigned to you" (bid-alerts) and 🔔 job_assigned (jobassign.js) go to whoever is
#   picked, by the people record, whatever the role.
# Gated by role, never by a name. Small edits in place (each must match exactly once) + the gc-patch-apmleads block after patch RP.
# Idempotent: a file that already has __GC_PATCH_APMLEADS__ prints "already patched" and is left as it is.
import sys, os
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
t = open(P, encoding='utf-8').read()
MARK = '__GC_PATCH_APMLEADS__'
if MARK in t:
    print('APMLEADS already patched')
    sys.exit(0)

NOTE_STYLE = '{gridColumn:"1/-1",fontSize:11,lineHeight:1.45,color:"#065f46",background:"#ecfdf5",border:"1px solid #a7f3d0",borderRadius:6,padding:"6px 9px"}'
EDITS = [
 # ── Admin → Employees editor (React): "Also works as (2nd role)" after Employment ──
 ('go through the sub portal."}),/* patch SUP1099 */',
  'go through the sub portal."}),/* patch SUP1099 */'
  'e.jsx(re,{l:"Also works as (2nd role)",children:e.jsxs("select",{style:R,"data-gc-role2":"1",value:K.role2||"",onChange:Te=>$e({...K,role2:Te.target.value}),'
  'children:[e.jsx("option",{value:"",children:"— no second role —"},"_none"),...(window._gcRole2Opts?window._gcRole2Opts(K.role):[]).map(Te=>e.jsx("option",{value:Te,children:Te},Te))]})}),'
  'K.role2&&K.role2!==K.role&&e.jsx("div",{"data-gc-role2-note":"1",style:' + NOTE_STYLE + ',children:"Second role: "+K.role2+" — keeps every '
  'screen of the main role ("+(K.role||"none")+") and also gets the "+K.role2+"’s tabs (an Assistant PM / PM: Leads, Estimates, Estimate Builder), '
  'and can be picked as the PM on leads and jobs. Leads assigned to him show on his Leads tab; he is told on assignment like anyone."}),/* __GC_PATCH_APMLEADS__ */'),
 # ── … and it is saved (an edit writes only the fields it lists) ──
 (':{})}/* patch SUP1099: W-2 (default, nothing written) | 1099 */;',
  ':{}),...((K.role2||(W&&W.role2))?{role2:K.role2&&K.role2!==K.role?K.role2:""}:{})/* APMLEADS */}/* patch SUP1099: W-2 (default, nothing written) | 1099 */;'),
 # ── the employee's profile: "+ Assistant PM" beside the role ──
 ('children:ye.role}),ye.employment==="1099"&&',
  'children:ye.role}),(window._gcRole2Of&&window._gcRole2Of(ye))&&e.jsx("span",{"data-gc-role2-badge":"1",style:{padding:"2px 8px",borderRadius:4,fontSize:10,fontWeight:600,background:"#ecfdf5",color:"#065f46"},children:"+ "+window._gcRole2Of(ye)})/* APMLEADS */,ye.employment==="1099"&&'),
 # ── patch DUPJOB: who may be a PM / an estimator — the second role counts ──
 ("function canPMUser(u){ if (!u || u.active === false || isOfficeUser(u)) return false; var r = low(u.role); return /project manager|\\bpm\\b|\\bapm\\b|assistant pm/.test(r) || /^(admin|owner)$/.test(r); }",
  "/* APMLEADS: a person's second role (people record role2) — only work roles, never Admin / Office; the same as the main role → none */\n"
  "var R2_OK = ['Assistant PM', 'Project Manager', 'Estimator', 'Superintendent'];\n"
  "function role2Of(u){ if (!u || u.active === false) return ''; var r = low(u.role2); if (!r || r === low(u.role)) return ''; return R2_OK.filter(function(x){ return low(x) === r; })[0] || ''; }\n"
  "function role2Is(u, kind){ var r = low(role2Of(u)); if (!r) return false; if (kind === 'pm') return r === 'assistant pm' || r === 'project manager'; if (kind === 'apm') return r === 'assistant pm'; if (kind === 'est') return r === 'estimator'; if (kind === 'super') return r === 'superintendent'; return false; }\n"
  "W._gcRole2Of = role2Of; W._gcRole2Is = role2Is; W._gcRole2Opts = function(main){ return R2_OK.filter(function(x){ return low(x) !== low(main); }); };\n"
  "function canPMUser(u){ if (!u || u.active === false || isOfficeUser(u)) return false; var r = low(u.role); return /project manager|\\bpm\\b|\\bapm\\b|assistant pm/.test(r) || /^(admin|owner)$/.test(r) || role2Is(u, 'pm'); }   /* APMLEADS */"),
 ("function isEstUser(u){ return !!u && u.active !== false && !isOfficeUser(u) && /estimat/i.test(s(u.role) + ' ' + s(u.profile)); }",
  "function isEstUser(u){ return !!u && u.active !== false && !isOfficeUser(u) && (/estimat/i.test(s(u.role) + ' ' + s(u.profile)) || role2Is(u, 'est')); }   /* APMLEADS */"),
 # ── patch PMG: the PM / APM / super pickers read the second role too ──
 ("function roleText(u){ return [u && u.role, u && u.profile, u && u.title, u && u.jobTitle, u && u.position].map(low).join(' | '); }",
  "function roleText(u){ return [u && u.role, u && u.profile, u && u.title, u && u.jobTitle, u && u.position, (u && W._gcRole2Of) ? W._gcRole2Of(u) : ''].map(low).join(' | '); }   /* APMLEADS */"),
 # ── patch ESTTYPES: a PM-family second role posts bid items like a PM ──
 ("function isPMRole(){ var t = roleTxt(); return PMRX.test(t) && !(FIELDRX.test(t) && !/project\\s*manager/.test(t)); }",
  "function isPMRole(){ var t = roleTxt(); return (PMRX.test(t) && !(FIELDRX.test(t) && !/project\\s*manager/.test(t))) || !!(W._gcRole2Is && W._gcRole2Is(meU(), 'pm')); }   /* APMLEADS */"),
]

BLOCK = r"""<script id="gc-patch-apmleads">
/* __GC_PATCH_APMLEADS__ — A SECOND ROLE: the left menu (patch APMLEADS, owner 12/10: a 1099 superintendent who also bids leads as an APM).
   Admin → Employees → EDIT → "Also works as (2nd role)" (people record role2; window._gcRole2Of, patch DUPJOB). The menu of the main
   role (patch RP — its profile, Field layout and order) stays; the second role's tabs that are not there yet are added after them,
   before 👤 My Profile. An Assistant PM works the PM screens (as patch RP does for the main role). Tabs with their own gate
   (Insurance, Mitigation, Environmental, Materials & SDS, Marketing, Maintenance) and the admin / office / pay tabs are never added.
   Admins (and 👁 View as) are not changed. Gated by role, never by a name. Console: _gcRole2.state() */
(function(){
'use strict';
if (window.__GC_PATCH_APMLEADS__) return; window.__GC_PATCH_APMLEADS__ = true;
var W = window;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
var SKIP = { insurance: 1, mitigation: 1, enviro: 1, sds: 1, marketing: 1, maint: 1, admin: 1, payroll: 1, officemanager: 1, integrations: 1, cctrans: 1,
  taxcenter: 1, pnl: 1, reports: 1, expenses: 1, invoices: 1, payments: 1, vendors: 1, myprofile: 1 };
var last = { role2: '', added: [] };
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
/* the signed-in person's own people record (the list, not a stale copy) */
function meRec(){
  var m = W._gcMeNow || (W._crm && W._crm.currentUser) || null, e = myEmail(), us = arr(W._crm && W._crm.users);
  var r = us.filter(function(u){ return u && ((m && m.id && u.id === m.id) || (e && low(u.email) === e)); })[0];
  return r || m;
}
function tabsOf(role2){ var key = /^assistant pm$/i.test(role2) ? 'Project Manager' : role2; return arr((W._gcUx || {})[key]); }
function extend(Uf, r){
  last = { role2: '', added: [] };
  if (realAdmin()) return r;
  var u = meRec(), r2 = W._gcRole2Of ? W._gcRole2Of(u) : '';
  if (!r2) return r;
  var have = {}; arr(r).forEach(function(g){ if (g && g.id) have[g.id] = 1; });
  var by = {}; arr(Uf).forEach(function(g){ if (g && g.id) by[g.id] = g; });
  var add = tabsOf(r2).filter(function(id){ return !have[id] && !SKIP[id] && by[id]; }).map(function(id){ return by[id]; });
  last = { role2: r2, added: add.map(function(g){ return g.id; }) };
  if (!add.length) return r;
  var out = arr(r).slice(), at = out.map(function(g){ return g && g.id; }).indexOf('myprofile');
  return at < 0 ? out.concat(add) : out.slice(0, at).concat(add, out.slice(at));
}
function hook(){
  var P = W._gcRP; if (!P || typeof P.menu !== 'function' || P.menu.__gcRole2) return !!(P && P.menu && P.menu.__gcRole2);
  var orig = P.menu;
  var f = function(Uf, list){ var r = orig.apply(this, arguments); try { return extend(Uf, r); } catch (e) { return r; } };
  f.__gcRole2 = true; P.menu = f; return true;
}
hook();
W._gcRole2 = { hook: hook, extend: extend, state: function(){ var u = meRec(); return { me: u ? s(u.name) : '', role: u ? s(u.role) : '', role2: W._gcRole2Of ? W._gcRole2Of(u) : '', added: last.added.slice() }; } };
try { console.log('[GC] Second role (patch APMLEADS): _gcRole2.state()'); } catch (e) {}
})();
</script>
"""

for a, b in EDITS:
    n = t.count(a)
    assert n == 1, ('anchor not found exactly once (%d): %s' % (n, a[:90]))
    t = t.replace(a, b, 1)

RP_END = "try { console.log('[GC] Role profiles (patch RP): _gcRP.status()'); } catch (e) {}\n})();\n</script>\n"
assert t.count(RP_END) == 1, 'patch RP end not found exactly once'
t = t.replace(RP_END, RP_END + BLOCK, 1)

open(P, 'w', encoding='utf-8').write(t)
print('APMLEADS applied: %d edits + the gc-patch-apmleads block' % len(EDITS))
