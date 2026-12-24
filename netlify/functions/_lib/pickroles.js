/* _lib/pickroles.js — patch PICKROLES (owner 12/10: "I added a new APM and superintendent that also can estimate. All APMs can
   estimate, so can PMs. If you're just an estimator you can only estimate.")
   WHO IS IN THE ESTIMATOR / PM PICKERS — one rule for the CRM (tools/patch_PICKROLES.py copies this file into the page verbatim;
   tools/tests/test_PICKROLES.mjs checks the two are identical), the bid site's staff list (subportal.js marks each GrayCo person
   pick.est / pick.pm) and the server checks (jobassign.js, leadsadm.js, bid-hub.js, subportal.js).
     • ESTIMATOR picker: the person's role, or second role ("Also works as", people record role2), is Estimator (Senior / Commercial
       Estimator …), Project Manager, Assistant Project Manager (APM / Assistant PM), or the person is an Owner / Admin — or the person
       record has "Can estimate" on (canEstimate: true; Admin → Employees ✏️ EDIT, ➕ Add a person), e.g. a Superintendent who bids.
     • PM picker: Project Manager (also the Insurance PM, whose role reads "Insurance"), Assistant Project Manager or Owner / Admin (role or second role). Someone who is ONLY an Estimator
       is never offered as a PM ("a pure estimator can only estimate").
     • Never: a deactivated person; the office (Office / Office Manager / reception / bookkeeping / accounting / marketing, office@) —
       the office is not an estimator pool (patch DUPJOB) unless that person's own "Can estimate" is on, and never a PM.
   Gated by role or the flag, never by a person's name. A second role never makes anyone an Owner / Admin.
   Pure, no I/O.
   API: canEstimate(u), canPm(u), onlyEstimator(u), kinds(u), pick(list, 'est'|'pm'), person(crmUser, staffRow), insPm(roleText), FLAG */
(function(root){
'use strict';
var FLAG = 'canEstimate';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
var EST = /estimat/;
var APM = /(^|[^a-z])apm([^a-z]|$)|\bass(?:istant|ist|t)\b\.?\s*(p\.?\s*m\.?([^a-z]|$)|project\s*manager)|(project\s*manager|(^|[^a-z])pm)[\s,(\/-]*ass(istant|ist|t)\b/;
var PM = /project\s*manager|(^|[^a-z])pm([^a-z]|$)/;
/* patch INSPICK: the Insurance PM (position insurance_pm / senior_insurance_pm): only the names that lead to that position. + Add Employee writes his
   role as "Insurance", the sign-in row's profile "insurance". "Insurance Coordinator", "Insurance Billing" and the like are not PMs. */
var INSPM = /^(senior )?insurance$|^(senior )?insurance( restoration)?( project)? (manager|pm)$/;
function insPm(r){ return INSPM.test(low(r).replace(/\./g, '').replace(/[_\s]+/g, ' ')); }
var OWNER = /^(admin|administrator|owner|owner\s*\/\s*admin|admin\s*\/\s*owner)$/;
var OFFICE = /office|reception|bookkeep|accounting|marketing/;
function gone(u){ return !u || u.active === false || u.departed === true || u.deleted === true || /^(inactive|deactivated|disabled|former)$/.test(low(u.status)); }
function flagOn(u){ var v = u && u[FLAG]; return v === true || v === 'yes' || v === 'true'; }
/* the work-role texts: the main role, a gc_staff profile ('estimator' / 'pm' / 'apm' / 'super'), the second role */
function texts(u){ return [low(u.role), low(u.profile), low(u.role2)].filter(Boolean); }
function kinds(u){
  var k = { est: false, pm: false, apm: false, owner: false, office: false, flag: false };
  if (gone(u)) return k;
  var main = low(u.role), staffRole = low(u.staffRole);
  k.office = OFFICE.test(main) || OFFICE.test(staffRole) || /^office@/.test(low(u.email)) || /^office$/.test(low(u.name));
  k.owner = !k.office && (OWNER.test(main) || u.admin === true || staffRole === 'admin' || staffRole === 'owner');
  texts(u).forEach(function(t){
    if (APM.test(t)) k.apm = true;
    else if (PM.test(t) || insPm(t)) k.pm = true;
    if (EST.test(t)) k.est = true;
  });
  if (k.office) { k.est = false; k.pm = false; k.apm = false; }
  k.flag = flagOn(u);
  return k;
}
function canEstimate(u){ var k = kinds(u); if (gone(u)) return false; return k.est || k.pm || k.apm || k.owner || k.flag; }
function canPm(u){ var k = kinds(u); return k.pm || k.apm || k.owner; }
/* an Estimator and nothing else (no PM / APM role, no second role, not an Owner) */
function onlyEstimator(u){ var k = kinds(u); return k.est && !k.pm && !k.apm && !k.owner; }
function pick(list, kind){ return (Array.isArray(list) ? list : []).filter(function(u){ return u && (kind === 'pm' ? canPm(u) : canEstimate(u)); }); }
/* one GrayCo person from the CRM's people record (gc_kv "users") and / or the sign-in row (gc_staff: role admin / staff / office …,
   profile): the people record decides the role, the second role and the flag; the sign-in row adds the admin tier and its profile */
function person(crm, staff){
  crm = crm && typeof crm === 'object' ? crm : null; staff = staff && typeof staff === 'object' ? staff : null;
  var o = { name: s((crm && crm.name) || (staff && staff.name)), email: low((crm && crm.email) || (staff && staff.email)),
    role: s(crm && crm.role), role2: s(crm && crm.role2), profile: s(staff && staff.profile), staffRole: low(staff && staff.role) };
  if (!o.role && staff && !/^(admin|staff|owner)$/.test(o.staffRole)) o.role = s(staff.role);
  if (crm && flagOn(crm)) o[FLAG] = true;
  if ((crm && gone(crm)) || (staff && staff.active === false)) o.active = false;
  return o;
}
var API = { FLAG: FLAG, kinds: kinds, canEstimate: canEstimate, canPm: canPm, onlyEstimator: onlyEstimator, insPm: insPm, pick: pick, person: person };
if (typeof module !== 'undefined' && module && module.exports) module.exports = API;
else if (root) root._gcPickRoles = API;
})(typeof window !== 'undefined' ? window : this);
