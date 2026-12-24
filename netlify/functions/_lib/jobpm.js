/* ============================================================================
   GrayCo — "is this person the PM of THIS job?" (patch SUBREVIEW, owner 12/14).   netlify/functions/_lib/jobpm.js

   By ROLE + the job's PM ASSIGNMENT, never by a hard-coded name:
     · the person's role (gc_staff role / profile, or the CRM people list's role / title) says project manager (PM / APM / senior PM / Insurance PM);
       field roles (superintendent, foreman, crew …) are not PMs here;
     · AND the job names them as its PM: the job's pmEmail is their sign-in e-mail, or the job's pm / projectManager field is the
       name on THEIR OWN people-list row (found by their sign-in e-mail).
   Used by: bid-hub.js (🏆 award a bid on their own job) and lien.js (require lien waivers on their own job).
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
const PM_RX = /project\s*manager|\bpm\b|\bapm\b|senior\s*pm/i, FIELD_RX = /superintendent|supervisor|\bsuper\b|\bsupt\b|foreman|field|crew|laborer|technician|\btech\b|helper/i;
/* patch INSPICK: the Insurance PM is the PM of his own jobs, as his position says; his names: pickroles.js insPm */
function insPm(x){ return require('./pickroles.js').insPm(x); }
function meRow(who, users){ const e = low(who && who.email); return e ? arr(users).find(function(u){ return low(u.email) === e && u.active !== false; }) || null : null; }
function pmRole(who, users){
  const u = meRow(who, users);
  const t = low(s(who && who.role) + ' ' + s(who && who.prof) + ' ' + (u ? s(u.role) + ' ' + s(u.title) + ' ' + s(u.profile) : ''));
  if (!FIELD_RX.test(t) && [who && who.role, who && who.prof, u && u.role, u && u.profile].some(insPm)) return true;
  return PM_RX.test(t) && !(FIELD_RX.test(t) && !/project\s*manager/i.test(t));
}
/* the job (CRM project or bid job) names this person as its PM */
function assigned(who, job, users){
  if (!job || !who) return false;
  const e = low(who.email); if (!e) return false;
  if ([job.pmEmail, job.projectManagerEmail].some(function(x){ return low(x) === e; })) return true;
  const u = meRow(who, users), n = low(u && u.name);
  return !!n && [job.pm, job.projectManager, job.pmName].some(function(x){ return low(x) === n; });
}
function isJobPm(who, job, users){ return pmRole(who, users) && assigned(who, job, users); }
/* patch INSDOORS: is this person the Insurance PM (by the names of his position)? prof = his sign-in row's profile, when the caller has it */
function insRole(who, users, prof){
  const u = meRow(who, users), t = low([who && who.role, prof, who && who.prof, u && u.role, u && u.title, u && u.profile].map(s).join(' '));
  if (!u || FIELD_RX.test(t)) return false;
  return insPm(u.role) || ((!s(u.role) || low(u.role) === 'staff') && [prof, who && who.prof].some(insPm));
}
/* … and the PM of THIS job now (the job's PM as portal.js pmOf reads it; an old pmEmail left on the job does not count) */
function insOwnJob(who, data, p, prof){
  if (!p || !insRole(who, data && data.users, prof)) return false;
  const pm = require('../portal.js')._core.pmOf(data, p);
  return !!pm && !!low(pm.email) && low(pm.email) === low(who.email);
}
module.exports = { insRole, insOwnJob, pmRole, assigned, isJobPm, PM_RX, FIELD_RX };
