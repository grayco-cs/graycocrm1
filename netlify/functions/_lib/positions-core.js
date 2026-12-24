/* ============================================================================
   GrayCo — POSITIONS core (patch POSACCESS, Phase 1 of docs/POSITIONS-PLAN.md).   netlify/functions/_lib/positions-core.js

   Pure, no I/O, the same file on the server (require) and in the CRM page (tools/patch_POSACCESS.py copies it into
   the "gc-patch-posaccess" script block — tools/tests/test_POSACCESS.mjs checks the two are identical).

   Phase 1 = ZERO behavior change: nothing reads these answers yet. The capabilities of a person are DERIVED from the
   fields that decide access today (gc_staff role / active / profile / payroll / mkt_active, the office rule, the people
   list's role / payType / title, OWNER_EMAILS, the team seats) and equal the built-in preset of docs/positions-catalog.json
   (the catalog is the list; PRESETS below must match it — the test checks).
   Titles only, never a person's name or e-mail.

   API: derive(input) → { ok, preset, tier, title, acts_as, audience, caps: [..sorted], scope: {leads,jobs,money,people}, slots: [] }
        can(d, cap) → true / false          caps(d) → [..]          preset(id) → the preset          CAPS, OWNER_ONLY, NEVER_GRANTABLE
   input: { ok, active, role (gc_staff role), profile, payroll, mkt_active, office (the office rule's answer, when known),
            email, peopleRole, payType, title, ownerEmails: [], extraAdminEmails: [],
            seats: { seniorPm, seniorEstimator, insurancePm, roofingMgr }   (true when this person holds the seat),
            apmCanApprove }
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function list(v){ return (Array.isArray(v) ? v : s(v).split(',')).map(low).filter(Boolean); }

var CAPS = ["leads.view","leads.create","leads.assign","leads.reassign.area","leads.delete","leads.lsa.rate","leads.inbox.settings","bids.manage","estimates.view","estimates.build","estimates.send","pricing.edit","jobs.view","jobs.create","jobs.edit","jobs.team.assign","jobs.close","insurance.claims","mitigation.drying","maint.sell","maint.prices","ui.desk","ui.field","field.clock","field.dailylog","field.photos","field.oncall","customers.view","customers.edit","messages.customer","messages.route","comms.broadcast","phone.callorder","portal.post","portal.publish","portal.access","subs.view","subs.manage","subs.taxids","money.jobcosts","money.margins","money.invoices","money.expenses","money.accounting","money.bank","money.commissions.own","money.commissions.all","payroll.own","payroll.prepare","payroll.paychange","payroll.view.owner","approvals.customer","approvals.pmstep","approvals.costs","approvals.admin","approvals.payroll","approvals.feed","approvals.marketing.stage2","approvals.adspend","marketing.view","marketing.edit","marketing.results","marketing.experiments","team.view","team.manage","access.manage","positions.manage","slots.manage","settings.company","automations.manage","viewas","training.manage","export.bulk","data.delete","data.entry","data.restore","audit.view","notify.system","owners.manage","secrets.view","security.manage","positions.owner_caps","audit.purge","legacy.admin","legacy.fullaccess"];
var OWNER_ONLY = ["money.bank", "payroll.view.owner", "data.restore", "owners.manage", "secrets.view", "security.manage", "positions.owner_caps"];
var NEVER_GRANTABLE = ["owners.manage", "secrets.view", "security.manage", "positions.owner_caps", "audit.purge"];
var PRESETS = {
    owner: { title: "Owner", acts_as: "Admin", scope: {"leads":"all","jobs":"all","money":"all","people":"all"}, slots: ["owner1", "owner2", "owners", "gm", "lsa_rater", "approvals.*"], caps: ["access.manage","approvals.admin","approvals.adspend","approvals.costs","approvals.customer","approvals.feed","approvals.marketing.stage2","approvals.payroll","approvals.pmstep","audit.view","automations.manage","bids.manage","comms.broadcast","customers.edit","customers.view","data.delete","data.entry","data.restore","estimates.build","estimates.send","estimates.view","export.bulk","field.clock","field.dailylog","field.oncall","field.photos","insurance.claims","jobs.close","jobs.create","jobs.edit","jobs.team.assign","jobs.view","leads.assign","leads.create","leads.delete","leads.inbox.settings","leads.lsa.rate","leads.reassign.area","leads.view","legacy.admin","legacy.fullaccess","maint.prices","maint.sell","marketing.edit","marketing.experiments","marketing.results","marketing.view","messages.customer","messages.route","mitigation.drying","money.accounting","money.bank","money.commissions.all","money.commissions.own","money.expenses","money.invoices","money.jobcosts","money.margins","notify.system","owners.manage","payroll.own","payroll.paychange","payroll.prepare","payroll.view.owner","phone.callorder","portal.access","portal.post","portal.publish","positions.manage","positions.owner_caps","pricing.edit","secrets.view","security.manage","settings.company","slots.manage","subs.manage","subs.taxids","subs.view","team.manage","team.view","training.manage","ui.desk","ui.field","viewas"] },
    executive: { title: "Executive", acts_as: "Admin", scope: {"leads":"all","jobs":"all","money":"all","people":"all"}, slots: ["gm", "owners", "lsa_rater"], caps: ["access.manage","approvals.admin","approvals.adspend","approvals.costs","approvals.customer","approvals.feed","approvals.marketing.stage2","approvals.payroll","approvals.pmstep","audit.view","automations.manage","bids.manage","comms.broadcast","customers.edit","customers.view","data.delete","data.entry","estimates.build","estimates.send","estimates.view","export.bulk","field.clock","field.dailylog","field.oncall","field.photos","insurance.claims","jobs.close","jobs.create","jobs.edit","jobs.team.assign","jobs.view","leads.assign","leads.create","leads.delete","leads.inbox.settings","leads.lsa.rate","leads.reassign.area","leads.view","legacy.admin","maint.prices","maint.sell","marketing.edit","marketing.experiments","marketing.results","marketing.view","messages.customer","messages.route","mitigation.drying","money.accounting","money.commissions.all","money.commissions.own","money.expenses","money.invoices","money.jobcosts","money.margins","notify.system","payroll.own","payroll.paychange","payroll.prepare","phone.callorder","portal.access","portal.post","portal.publish","positions.manage","pricing.edit","settings.company","slots.manage","subs.manage","subs.taxids","subs.view","team.manage","team.view","training.manage","ui.desk","ui.field","viewas"] },
    office_manager: { title: "Office Manager", acts_as: "Office Manager", scope: {"leads":"all","jobs":"all","money":"all","people":"all"}, slots: ["office", "approvals.customer", "approvals.costs"], caps: ["approvals.costs","approvals.customer","approvals.marketing.stage2","bids.manage","customers.edit","customers.view","estimates.build","estimates.send","estimates.view","field.clock","field.dailylog","field.photos","insurance.claims","jobs.close","jobs.create","jobs.edit","jobs.team.assign","jobs.view","leads.assign","leads.create","leads.lsa.rate","leads.view","legacy.fullaccess","maint.prices","maint.sell","marketing.edit","marketing.view","messages.customer","messages.route","mitigation.drying","money.accounting","money.bank","money.commissions.all","money.expenses","money.invoices","money.jobcosts","money.margins","payroll.own","payroll.prepare","portal.access","portal.post","portal.publish","pricing.edit","settings.company","subs.manage","subs.taxids","subs.view","team.view","training.manage","ui.desk","ui.field"] },
    office: { title: "Office", acts_as: "Office", scope: {"leads":"all","jobs":"all","money":"all","people":"all"}, slots: ["office", "approvals.customer", "approvals.costs"], caps: ["approvals.costs","approvals.customer","approvals.marketing.stage2","bids.manage","customers.edit","customers.view","estimates.build","estimates.send","estimates.view","field.clock","field.dailylog","field.photos","insurance.claims","jobs.close","jobs.create","jobs.edit","jobs.team.assign","jobs.view","leads.assign","leads.create","leads.lsa.rate","leads.view","legacy.fullaccess","maint.prices","maint.sell","marketing.edit","marketing.view","messages.customer","messages.route","mitigation.drying","money.accounting","money.bank","money.commissions.all","money.expenses","money.invoices","money.jobcosts","money.margins","payroll.own","portal.access","portal.post","portal.publish","pricing.edit","settings.company","subs.manage","subs.taxids","subs.view","team.view","training.manage","ui.desk","ui.field"] },
    pm: { title: "Project Manager", acts_as: "Project Manager", scope: {"leads":"own","jobs":"own","money":"own","people":"own"}, slots: ["senior_pm", "lsa_default_pm"], caps: ["approvals.pmstep","customers.edit","customers.view","estimates.build","estimates.send","estimates.view","field.clock","field.dailylog","field.photos","insurance.claims","jobs.close","jobs.create","jobs.edit","jobs.view","leads.create","leads.view","maint.sell","messages.customer","messages.route","money.commissions.own","money.expenses","money.jobcosts","payroll.own","portal.post","subs.view","ui.desk","ui.field"] },
    senior_pm: { title: "Senior Project Manager", acts_as: "Project Manager", scope: {"leads":"own","jobs":"own","money":"own","people":"own"}, slots: ["senior_pm"], caps: ["approvals.pmstep","customers.edit","customers.view","estimates.build","estimates.send","estimates.view","field.clock","field.dailylog","field.photos","insurance.claims","jobs.close","jobs.create","jobs.edit","jobs.view","leads.create","leads.view","maint.sell","messages.customer","messages.route","money.commissions.own","money.expenses","money.jobcosts","payroll.own","portal.post","subs.view","ui.desk","ui.field"] },
    apm: { title: "Assistant PM", acts_as: "Project Manager", scope: {"leads":"own","jobs":"team","money":"own","people":"own"}, slots: [], caps: ["customers.edit","customers.view","estimates.build","estimates.view","field.clock","field.dailylog","field.photos","insurance.claims","jobs.create","jobs.edit","jobs.view","leads.create","leads.view","maint.sell","messages.customer","messages.route","money.expenses","money.jobcosts","payroll.own","portal.post","subs.view","ui.desk","ui.field"] },
    estimator: { title: "Estimator", acts_as: "Estimator", scope: {"leads":"own","jobs":"own","money":"own","people":"own"}, slots: ["senior_estimator"], caps: ["bids.manage","customers.edit","customers.view","estimates.build","estimates.send","estimates.view","field.clock","field.photos","jobs.create","jobs.view","leads.create","leads.view","messages.customer","messages.route","money.commissions.own","money.expenses","payroll.own","subs.view","ui.desk","ui.field"] },
    senior_estimator: { title: "Senior Estimator", acts_as: "Estimator", scope: {"leads":"team","jobs":"own","money":"own","people":"own"}, slots: ["senior_estimator"], caps: ["bids.manage","customers.edit","customers.view","estimates.build","estimates.send","estimates.view","field.clock","field.photos","jobs.create","jobs.view","leads.create","leads.inbox.settings","leads.reassign.area","leads.view","messages.customer","messages.route","money.commissions.own","money.expenses","payroll.own","subs.view","ui.desk","ui.field"] },
    insurance_pm: { title: "Insurance Project Manager", acts_as: "Insurance", scope: {"leads":"own","jobs":"own","money":"own","people":"own"}, slots: ["senior_insurance_pm"], caps: ["approvals.pmstep","customers.edit","customers.view","estimates.build","estimates.send","estimates.view","field.clock","field.dailylog","field.photos","insurance.claims","jobs.close","jobs.create","jobs.edit","jobs.view","leads.create","leads.view","maint.sell","messages.customer","messages.route","mitigation.drying","money.commissions.own","money.expenses","money.jobcosts","payroll.own","portal.post","subs.view","ui.desk","ui.field"] },
    senior_insurance_pm: { title: "Senior Insurance PM", acts_as: "Insurance", scope: {"leads":"team","jobs":"team","money":"own","people":"own"}, slots: ["senior_insurance_pm", "senior_roofing_pm"], caps: ["approvals.pmstep","customers.edit","customers.view","estimates.build","estimates.send","estimates.view","field.clock","field.dailylog","field.photos","insurance.claims","jobs.close","jobs.create","jobs.edit","jobs.view","leads.create","leads.reassign.area","leads.view","maint.sell","messages.customer","messages.route","mitigation.drying","money.commissions.own","money.expenses","money.jobcosts","payroll.own","portal.post","subs.view","ui.desk","ui.field"] },
    mitigation_manager: { title: "Mitigation Manager", acts_as: "Mitigation", scope: {"leads":"own","jobs":"company","money":"own","people":"team"}, slots: ["mitigation_manager", "oncall"], caps: ["customers.view","estimates.build","estimates.view","field.clock","field.dailylog","field.oncall","field.photos","insurance.claims","jobs.edit","jobs.view","leads.create","leads.view","messages.customer","messages.route","mitigation.drying","money.expenses","money.jobcosts","payroll.own","subs.view","ui.desk","ui.field"] },
    superintendent: { title: "Superintendent", acts_as: "Superintendent", scope: {"leads":"own","jobs":"own","money":"own","people":"own"}, slots: ["oncall"], caps: ["customers.view","field.clock","field.dailylog","field.photos","jobs.edit","jobs.view","leads.create","messages.customer","messages.route","money.expenses","payroll.own","portal.post","subs.view","ui.desk","ui.field"] },
    field_supervisor: { title: "Field Supervisor / Crew Lead", acts_as: "Field Supervisor", scope: {"leads":"own","jobs":"own","money":"own","people":"own"}, slots: ["oncall"], caps: ["customers.view","field.clock","field.dailylog","field.oncall","field.photos","jobs.view","leads.create","messages.customer","messages.route","money.expenses","payroll.own","ui.desk","ui.field"] },
    field_tech: { title: "Field Technician / Laborer", acts_as: "Field Supervisor", scope: {"leads":"own","jobs":"own","money":"own","people":"own"}, slots: ["oncall"], caps: ["field.clock","field.oncall","field.photos","jobs.view","messages.route","payroll.own","ui.field"] },
    env_tech: { title: "Environmental Technician", acts_as: "Field Supervisor", scope: {"leads":"own","jobs":"own","money":"own","people":"own"}, slots: [], caps: ["field.clock","field.dailylog","field.photos","jobs.view","messages.route","payroll.own","ui.field"] },
    marketing_manager: { title: "Marketing Manager", acts_as: "Marketing Manager", scope: {"leads":"own","jobs":"own","money":"own","people":"own"}, slots: ["lsa_rater"], audience: "restricted", caps: ["approvals.marketing.stage2","leads.lsa.rate","marketing.edit","marketing.experiments","marketing.results","marketing.view","ui.desk","ui.field"] },
    roofing_manager: { title: "Roofing Manager", acts_as: "Project Manager", scope: {"leads":"own","jobs":"own","money":"own","people":"own"}, slots: ["senior_roofing_pm"], caps: ["approvals.pmstep","customers.edit","customers.view","estimates.build","estimates.send","estimates.view","field.clock","field.dailylog","field.photos","insurance.claims","jobs.close","jobs.create","jobs.edit","jobs.view","leads.create","leads.view","maint.sell","messages.customer","messages.route","money.commissions.own","money.expenses","money.jobcosts","payroll.own","portal.post","subs.view","ui.desk","ui.field"] },
    sales_canvasser: { title: "Sales / Canvasser", acts_as: "", scope: {"leads":"own","jobs":"own","money":"own","people":"own"}, slots: [], caps: ["customers.view","field.clock","field.photos","leads.create","messages.customer","messages.route","money.expenses","payroll.own","ui.desk","ui.field"] },
    bookkeeper: { title: "Bookkeeper", acts_as: "Office", scope: {"leads":"all","jobs":"all","money":"all","people":"all"}, slots: ["office", "approvals.customer", "approvals.costs"], caps: ["approvals.costs","approvals.customer","approvals.marketing.stage2","bids.manage","customers.edit","customers.view","estimates.build","estimates.send","estimates.view","field.clock","field.dailylog","field.photos","insurance.claims","jobs.close","jobs.create","jobs.edit","jobs.team.assign","jobs.view","leads.assign","leads.create","leads.lsa.rate","leads.view","legacy.fullaccess","maint.prices","maint.sell","marketing.edit","marketing.view","messages.customer","messages.route","mitigation.drying","money.accounting","money.bank","money.commissions.all","money.expenses","money.invoices","money.jobcosts","money.margins","payroll.own","payroll.prepare","portal.access","portal.post","portal.publish","pricing.edit","settings.company","subs.manage","subs.taxids","subs.view","team.view","training.manage","ui.desk","ui.field"] }
};
var PROFILE_PRESET = { estimator: 'estimator', insurance: 'insurance_pm', mitigation: 'mitigation_manager', 'super': 'superintendent',
  pm: 'pm', apm: 'apm', office: 'office', field: 'field_supervisor', marketing: 'marketing_manager' };
var NONE_SCOPE = { leads: 'own', jobs: 'own', money: 'own', people: 'own' };
/* active staff with no role we know: what every staff member can do today */
var BASE = ['customers.view', 'field.clock', 'field.photos', 'leads.create', 'messages.customer', 'messages.route', 'money.expenses', 'payroll.own', 'ui.desk', 'ui.field'];

/* the same rule as _lib/staff-role.js (AUTHFIX) */
var ADMIN_ROLE = /^(admin|administrator|owner)(\b|$)/;
function isMarketing(x){ return low(x.profile) === 'marketing' && x.mkt_active === true && x.active === false && !ADMIN_ROLE.test(low(x.role || 'staff')); }
function adminRule(x){
  if (x.ok === false || x.active === false) return false;
  if (low(x.profile) === 'marketing' || low(x.role) === 'marketing' || x.mkt_active === true) return false;
  if (x.admin === true || ADMIN_ROLE.test(low(x.role))) return true;
  var e = low(x.email); if (!e) return false;
  return list(x.ownerEmails).indexOf(e) > -1 || list(x.extraAdminEmails).indexOf(e) > -1;
}
/* owner tier (today: every admin has every power; the owner signal only decides the Owner 1 / 2 seats) */
function ownerSignal(x){
  return /^owner/.test(low(x.role)) || low(x.payType) === 'owner' || /\bowner\s*[12]\b/i.test(s(x.title)) || list(x.ownerEmails).indexOf(low(x.email)) > -1;
}
/* the office: gc_is_office_full / staff-role.isOfficeOrAdmin / the page's officeFull() */
function officeRule(x){
  var pf = low(x.profile);
  if (x.office === true || /^office/.test(low(x.role)) || pf === 'office') return true;
  if (pf) return false;
  return /^office/i.test(s(x.peopleRole));
}
function fromPeopleRole(r){
  r = low(r);
  if (!r) return '';
  if (/estimat/.test(r)) return 'estimator';
  if (/^(senior )?insurance$|^(senior )?insurance( restoration)?( project)? (manager|pm)$/.test(r.replace(/\./g, '').replace(/[_\s]+/g, ' '))) return 'insurance_pm';   /* patch INSPICK: only his own names (pickroles.js insPm), never "Insurance Coordinator" */
  if (/mitig/.test(r) && /manag|lead|supervis|director|chief/.test(r)) return 'mitigation_manager';
  if (/superintendent/.test(r)) return 'superintendent';
  if (/^(assistant\s*(pm|project\s*manager)|apm)$/.test(r)) return 'apm';
  if (/project\s*manager/.test(r)) return /\bass(is|t)|\bapm\b/.test(r) ? 'apm' : 'pm';   /* patch INSPICK: an assistant in any spelling is never a full PM */
  if (/field\s*supervisor|crew\s*lead|foreman/.test(r)) return 'field_supervisor';
  if (/environ/.test(r)) return 'env_tech';
  if (/technician|laborer|helper/.test(r)) return 'field_tech';
  if (/marketing/.test(r)) return '';      /* a people-list title alone never makes the restricted Marketing profile */
  return '';
}
function presetOf(id){ return PRESETS[id] || null; }
function out(id, tier, extra, input){
  var p = presetOf(id), seats = (input && input.seats) || {};
  var caps = {}, slots = {};
  (p ? p.caps : BASE).forEach(function(c){ caps[c] = 1; });
  (extra || []).forEach(function(c){ caps[c] = 1; });
  if (p) p.slots.forEach(function(k){ slots[k] = 1; });
  if (seats.seniorPm) slots.senior_pm = 1;
  if (seats.seniorEstimator) slots.senior_estimator = 1;
  if (seats.insurancePm) slots.senior_insurance_pm = 1;
  if (seats.roofingMgr) slots.senior_roofing_pm = 1;
  return { ok: true, preset: id || 'staff', tier: tier, title: p ? p.title : 'Staff', acts_as: p ? p.acts_as : '', audience: (p && p.audience) || 'staff',
    caps: Object.keys(caps).sort(), scope: Object.assign({}, p ? p.scope : NONE_SCOPE), slots: Object.keys(slots).sort() };
}
function none(){ return { ok: false, preset: '', tier: 'none', title: '', acts_as: '', audience: 'none', caps: [], scope: Object.assign({}, NONE_SCOPE), slots: [] }; }

function derive(input){
  var x = input && typeof input === 'object' ? input : {};
  if (isMarketing(x)) return out('marketing_manager', 'restricted', null, x);
  if (x.ok === false || x.active === false) return none();
  if (adminRule(x)) return out('owner', ownerSignal(x) ? 'owner' : 'admin', null, x);
  var seats = x.seats || {}, extra = [];
  if (x.payroll === true) extra.push('payroll.prepare');
  if (officeRule(x)) return out(x.payroll === true ? 'office_manager' : 'office', 'staff', extra, x);
  var pf = low(x.profile), id = PROFILE_PRESET[pf] || (pf ? '' : fromPeopleRole(x.peopleRole));
  if (id === 'marketing_manager' || id === 'office') id = '';     /* those two need their own shape (above) */
  if (id === 'pm' && seats.seniorPm) id = 'senior_pm';
  if (id === 'estimator' && seats.seniorEstimator) id = 'senior_estimator';
  if (id === 'insurance_pm' && seats.insurancePm) id = 'senior_insurance_pm';
  if (id === 'apm' && x.apmCanApprove === true) extra.push('approvals.pmstep');
  return out(id, 'staff', extra, x);
}
function can(d, cap){ return !!(d && d.ok && Array.isArray(d.caps) && d.caps.indexOf(cap) > -1); }
function caps(d){ return d && Array.isArray(d.caps) ? d.caps.slice() : []; }

var API = { version: 1, CAPS: CAPS, OWNER_ONLY: OWNER_ONLY, NEVER_GRANTABLE: NEVER_GRANTABLE, PRESETS: PRESETS, BASE: BASE,
  derive: derive, can: can, caps: caps, preset: presetOf, isAdmin: adminRule, isOffice: officeRule, isMarketing: isMarketing, ownerSignal: ownerSignal, fromPeopleRole: fromPeopleRole };
if (typeof window !== 'undefined' && root === window) root.__GC_POSCORE__ = API;
if (typeof module !== 'undefined' && module && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : this);
