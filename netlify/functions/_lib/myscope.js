/* ============================================================================
   GrayCo — MY WORK ONLY (patch MYSCOPE, owner 12/8).   netlify/functions/_lib/myscope.js

   Owner (12/8): "Estimator shouldn't get messages for other people's jobs; he should only get his jobs he's bidding on, that's it.
   Everyone's pages need to be specific for their business, not everyone's."

   Pure (no I/O). Who is "scoped" to their own work, by POSITION (_lib/positions-core.js derive — the same derived position the
   CRM page's GC.position() gives), never by a name:
     estimator family  Estimator, Senior Estimator
     pm family         Project Manager, Senior PM, Assistant PM, Insurance PM, Senior Insurance PM
     field family      Superintendent, Field Supervisor / Foreman / Crew Lead, Field Technician / Laborer, Environmental Technician
   Never scoped (company-wide, as before): Owners and Executives (admin), the office (office / office manager), the Mitigation
   Manager (jobs: company), the Marketing Manager (his own restricted path), anyone whose role we do not know ("staff").

   A scoped person gets a staff notification (text / e-mail / push) only when it is THEIRS:
     · they are on the item: the caller named them (o.mine — the lead / job assignee, the job's PM / estimator / co-assignee —,
       o.only — an explicit "send to these people" —, o.direct), or
     · it is addressed to them personally (a team message @tag, their approvals, their payroll — those callers name them), or
     · it is an EMERGENCY and they are not an estimator (a PM / superintendent / field person may be the one on call — safety).
   Anything a 📱 / 🔔 switch would add company-wide ("All new leads", commercial bids / residential / Google LSA kinds, every
   customer text, sub texts, missed calls, the lead-alert e-mail list) is dropped for them.
   This file does not decide who is on an item; the callers do. Page scoping (hide on screen) is the CRM page's gc-patch-myscope.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function CORE(){ return require('./positions-core.js'); }
function NP(){ return require('./notifyprefs.js'); }

/* preset → family; a preset not listed here is never scoped */
const FAMILY = {
  estimator: 'estimator', senior_estimator: 'estimator',
  pm: 'pm', senior_pm: 'pm', apm: 'pm', insurance_pm: 'pm', senior_insurance_pm: 'pm',
  superintendent: 'field', field_supervisor: 'field', field_tech: 'field', env_tech: 'field'
};
/* the kinds of staff e-mail that are always the person's own (their approvals, a message sent to them) */
const OWN_MAIL = { approvals: 1, routed: 1 };

/* one person: u = the CRM people-list record, st = their gc_staff row, owners = Owner e-mails (by role) */
function person(u, st, owners){
  u = u || {}; st = st || {}; owners = arr(owners).map(low);
  const email = low(u.email || st.email), isOwner = owners.indexOf(email) >= 0;
  let npRole = 'other'; try { npRole = NP().roleOf(u, s(st.role), isOwner); } catch (e) {}
  const admin = npRole === 'owner' || npRole === 'admin' || /^admin$/i.test(s(u.role)) || low(u.payType) === 'owner';
  const office = npRole === 'office';
  let d = null;
  try { d = CORE().derive({ ok: true, active: true, role: admin ? 'admin' : (s(st.role) || 'staff'), admin: admin, profile: s(st.profile), mkt_active: false, payroll: st.payroll === true,
    office: office, email: email, peopleRole: s(u.role), payType: s(u.payType), title: s(u.title || u.jobTitle), ownerEmails: owners }); } catch (e) { d = null; }
  const preset = s(d && d.preset), fam = FAMILY[preset] || '';
  const jobs = s(d && d.scope && d.scope.jobs);
  const scoped = !!fam && !admin && !office && jobs !== 'all' && jobs !== 'company';
  return { email: email, preset: preset, family: scoped ? fam : '', scoped: scoped };
}
/* everyone: { email → person } from { users, staff } */
function index(pp, owners){
  pp = pp || {}; const st = {}, out = {};
  arr(pp.staff).forEach(r => { if (r && r.email) st[low(r.email)] = r; });
  arr(pp.users).forEach(u => { const e = low(u && u.email); if (e && !out[e]) out[e] = person(u, st[e], owners); });
  Object.keys(st).forEach(e => { if (!out[e]) out[e] = person({ email: e, name: s(st[e].name) }, st[e], owners); });
  return out;
}
/* is this notify() alert theirs? o = notify's options (mine, only, direct, emergency) */
function theirs(p, o, email){
  if (!p || !p.scoped) return true;
  o = o || {}; email = low(email);
  const L = v => arr(v).map(low);
  if (L(o.mine).indexOf(email) >= 0) return true;
  if (Array.isArray(o.only) && L(o.only).indexOf(email) >= 0) return true;
  if (arr(o.direct).some(d => d && low(d.email) === email)) return true;
  if (o.emergency && p.family !== 'estimator') return true;
  return false;
}
/* notify(): the people of `want` this alert may reach → { keep, dropped } */
function filterWant(want, o, idx){
  const keep = [], dropped = [];
  arr(want).forEach(e => { (theirs(idx && idx[low(e)], o, e) ? keep : dropped).push(e); });
  return { keep, dropped };
}
/* e-mail (notifyprefs.mailKeep): may this staff address get an e-mail of `kind`? ctx.theirs / assigned / co / always = the people
   the caller named (the lead's assignee, the co-assignee, …); everything else came from a list (the lead-alert addresses) */
function mailOk(p, email, kind, ctx){
  if (!p || !p.scoped) return true;
  ctx = ctx || {}; email = low(email);
  if (OWN_MAIL[kind]) return true;
  const named = [].concat(arr(ctx.theirs), arr(ctx.assigned), arr(ctx.co), arr(ctx.always)).map(low);
  if (named.indexOf(email) >= 0) return true;
  if (kind === 'emerg' && p.family !== 'estimator' && ctx.emergency) return true;
  return false;
}
module.exports = { FAMILY, person, index, theirs, filterWant, mailOk };
