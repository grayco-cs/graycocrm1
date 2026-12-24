/* __GC_PATCH_APMROLE__ — THE ASSISTANT PROJECT MANAGER (APM) IS A ROLE (patch APMROLE, owner 12/10: "Assistant project manager
   isn't a role yet, make it.")
   • ⚙ Admin → 👤 Employees → Role offers "Assistant Project Manager" (patch APMROLE in the page's role list); 🧩 Team & positions →
     ➕ Add a person offers "Assistant Project Manager (APM)" (positions-team.js). The owner sets people himself — nobody's role is
     changed by this patch.
   • An APM is the union of the Project Manager and the Superintendent for access, the pick-lists and the alerts: the PM pick-lists
     (they can own jobs: _pmList / _gcCanPMUser, the Job team PM list), the Super / APM pick-list, the super's jobs (SUPERVIS /
     SUPERPORTAL — the jobs where they are the superintendent), the daily log and the daily safety check (SAFETYTRAIN: "APMs are also
     supers"), the left menu (the PM's tabs + the Superintendent's that are missing). Never owner / admin / payroll / accounting.
   • "APM", "Assistant PM", "Assistant P.M." and "Assistant Project Manager" are the same role everywhere (window._gcApm.isApmRole).
   Gated by role, never by a person's name. No timers, no pop-ups. Console: _gcApm.state() */
(function(){
'use strict';
var W = window;
if (W.__GC_PATCH_APMROLE__) return; W.__GC_PATCH_APMROLE__ = true;
var LABEL = 'Assistant Project Manager', SHORT = 'APM';
var RE = /(^|[^a-z])apm([^a-z]|$)|\bass(?:istant|ist|t)\b\.?\s*(p\.?\s*m\.?([^a-z]|$)|project\s*manager)|(project\s*manager|(^|[^a-z])pm)[\s,(\/-]*ass(istant|ist|t)\b/i;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function isApmRole(r){ return RE.test(s(r)); }
function normRole(r){ return isApmRole(r) ? LABEL : s(r); }
/* the text a PM / superintendent gate tests: an APM's reads as both (never for an admin / payroll / accounting gate) */
function gateText(r){ var t = s(r); return isApmRole(t) ? t + ' | project manager | superintendent' : t; }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function myEmail(){ try { var e = W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email(); if (e) return low(e); } catch (x) {} try { return low((W._gcMeNow || {}).email); } catch (x) { return ''; } }
function meRec(){
  var m = W._gcMeNow || (W._crm && W._crm.currentUser) || null, e = myEmail();
  var r = arr(W._crm && W._crm.users).filter(function(u){ return u && ((m && m.id && u.id === m.id) || (e && low(u.email) === e)); })[0];
  return r || m;
}
function viewAs(){ try { return W._gcVAS && W._gcVAS.label ? s(W._gcVAS.label()) : ''; } catch (e) { return ''; } }
/* the signed-in person works as an APM: the admin's 👁 View as Assistant PM; else the gc_staff profile (patch RP — it wins, as
   there); else the people-list role */
function iAmApm(){
  if (realAdmin()) return isApmRole(viewAs());
  try { var P = W._gcRP, pf = P && typeof P.profile === 'function' ? low(P.profile()) : ''; if (pf) return pf === 'apm'; } catch (e) {}
  var u = meRec(); return !!u && isApmRole(u.role);
}
/* a person record: an APM by the main role (the 2nd role "Also works as" is patch APMLEADS') */
function isApmUser(u){ return !!u && isApmRole(u.role); }
function canOwnJobs(u){ try { if (typeof W._gcCanPMUser === 'function') return !!W._gcCanPMUser(u); } catch (e) {} return isApmUser(u); }

/* ── the left menu: the PM's tabs (patch RP) + the Superintendent's that are not there yet, before 👤 My Profile ── */
var SKIP = { insurance: 1, mitigation: 1, enviro: 1, sds: 1, marketing: 1, maint: 1, admin: 1, payroll: 1, officemanager: 1, integrations: 1, cctrans: 1,
  taxcenter: 1, pnl: 1, reports: 1, expenses: 1, invoices: 1, payments: 1, vendors: 1, myprofile: 1 };
var last = { apm: false, added: [] };
function superTabs(){ var ux = W._gcUx || {}; return arr(ux.Superintendent); }
function extend(Uf, r){
  last = { apm: false, added: [] };
  if (!iAmApm()) return r;
  var have = {}; arr(r).forEach(function(g){ if (g && g.id) have[g.id] = 1; });
  var by = {}; arr(Uf).forEach(function(g){ if (g && g.id) by[g.id] = g; });
  var offered = superTabs().filter(function(id){ return !SKIP[id] && by[id]; });
  var add = offered.filter(function(id){ return !have[id]; }).map(function(id){ return by[id]; });
  var out = arr(r).slice(), at = out.map(function(g){ return g && g.id; }).indexOf('myprofile');
  if (add.length) out = at < 0 ? out.concat(add) : out.slice(0, at).concat(add, out.slice(at));
  last = { apm: true, added: add.map(function(g){ return g.id; }), superTabs: offered, menu: out.map(function(g){ return g && g.id; }) };
  return add.length ? out : r;
}
function hook(){
  var P = W._gcRP; if (!P || typeof P.menu !== 'function') return false;
  if (P.menu.__gcApm) return true;
  var orig = P.menu;
  var f = function(Uf, list){ var r = orig.apply(this, arguments); try { return extend(Uf, r); } catch (e) { return r; } };
  Object.keys(orig).forEach(function(k){ f[k] = orig[k]; });
  f.__gcApm = true; P.menu = f; return true;
}
if (!hook()) { try { W.document.addEventListener('DOMContentLoaded', hook); } catch (e) {} }

W._gcApmRole = isApmRole; W._gcApmNorm = normRole; W._gcIAmApm = iAmApm;
W._gcApm = { LABEL: LABEL, SHORT: SHORT, isApmRole: isApmRole, normRole: normRole, gateText: gateText, iAmApm: iAmApm, isApmUser: isApmUser,
  canOwnJobs: canOwnJobs, extend: extend, hook: hook,
  state: function(){ var u = meRec(); return { me: u ? s(u.name) : '', role: u ? s(u.role) : '', apm: iAmApm(), menuAdded: last.added.slice(), superTabs: arr(last.superTabs).slice(), menu: arr(last.menu).slice(), hooked: !!(W._gcRP && W._gcRP.menu && W._gcRP.menu.__gcApm) }; } };
try { console.log('[GC] Assistant Project Manager role (patch APMROLE): _gcApm.state()'); } catch (e) {}
})();
