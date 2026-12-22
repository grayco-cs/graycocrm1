/* ============================================================================
   GrayCo — POSITIONS for a growing team (patch POSTEAM, Phases 4–5 of docs/POSITIONS-PLAN.md).
   netlify/functions/_lib/positions-team.js

   Owner (12/9): "We are hiring new people soon, we need more PMs, estimators etc. Make sure when we add people we can give them
   roles — what they get, what texts etc. We are growing fast, make sure my CRM has room for us to grow."

   Pure, no I/O. The SAME file runs on the server (require) and in the CRM page (tools/patch_POSTEAM.py copies it in verbatim;
   tools/tests/test_POSTEAM.mjs checks the two are identical). Titles only, never a person's name or e-mail.

   What a position decides TODAY (behavior-compatible, every check in the CRM keeps its own answer):
     · WORKS LIKE  — each position stands on one built-in preset (positions-core.js). Giving someone a position writes the
                     same fields that decide access today (gc_staff role / admin tier / profile / payroll flag, the people
                     list's role + title + pay type): LEGACY below. So every screen, menu, MYSCOPE (an Estimator sees only
                     his own bids) and the server checks treat them exactly as that preset, and a second or third PM or
                     Estimator needs no code change.
     · ALERTS      — one table, position × alert kind → text / push / in-app / off (+ e-mail on or off). It feeds the
                     existing notify path (_lib/notifyprefs.js defaults). A built-in position nobody edited keeps today's
                     defaults exactly; the per-person 🔔 switches (gc_sms_alerts) still win over the table.
     · APPROVALS   — the approval queues follow the position's approvals.* capabilities (notifyprefs DUTIES defaults).
     · ROUTING     — the seats (Senior Estimator, Senior Insurance PM, Senior Roofing PM …) stay data; when a seat is empty
                     or ambiguous, work goes to the least-busy holder of the position (bids), never to a hard-coded person.
     · CAPABILITIES — kept per position and per person (Owners only, logged). Phase 6 moves the screens to read them; until
                     then the "works like" preset decides the screens (the preview says so).

   API: PICKER, LEGACY, NP_ROLE, ALERT_KINDS, LEVELS, ROUTING, MODE_DEFAULT,
        alertDefaults(presetId) → { kind: { level, mail } }
        effective(cfg, id) → the position (preset + an Owner's edits, or a custom one) | null
        list(cfg) → every position (built-in first, then custom, archived last)
        legacyFor(pos) → { role, tier, profile, payroll, peopleRole, payType, restricted }
        npDefaults(pos) → { text: {}, mail: {} } — the notifyprefs defaults from the alert table
        dutiesFor(pos) → { cust, admin, pm, costs, payroll, feed } — the approval queues by default
        preview(pos, o) → what the person gets: tabs, data, approvals, alerts, routing, quiet hours, extras
        guardEdit(actor, before, after) → '' | the reason it is refused
        guardAssign(actor, target, pos, extras) → '' | the reason it is refused
        capsOf(pos, extras) → effective caps        pickLeast(candidates, load) → the least-busy candidate
   ========================================================================== */
(function(root){
'use strict';
var CORE = (typeof window !== 'undefined' && root === window) ? root.__GC_POSCORE__ : require('./positions-core.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function uniq(a){ var o = {}, out = []; arr(a).forEach(function(x){ x = s(x); if (x && !o[x]) { o[x] = 1; out.push(x); } }); return out; }
function clone(v){ return JSON.parse(JSON.stringify(v)); }

/* the capability catalog's area + label (docs/positions-catalog.json; the test checks they are the same) */
var CAP_INFO = {
  "leads.view": ["Leads", "See leads (within the lead scope)"],
  "leads.create": ["Leads", "Add a lead by hand"],
  "leads.assign": ["Leads", "Assign / reassign any lead (Assign this lead)"],
  "leads.reassign.area": ["Leads", "Reassign leads of my own routing area"],
  "leads.delete": ["Leads", "Delete or merge leads"],
  "leads.lsa.rate": ["Leads", "Mark Google LSA leads good / bad"],
  "leads.inbox.settings": ["Leads", "Lead Inbox settings (Senior Estimator, filters)"],
  "bids.manage": ["Leads", "Bid boards / bid inbox / sub bids"],
  "estimates.view": ["Estimating", "See estimates (within the jobs scope)"],
  "estimates.build": ["Estimating", "Estimate Builder: create / edit estimates"],
  "estimates.send": ["Estimating", "Send a proposal / estimate (creates its approval)"],
  "pricing.edit": ["Estimating", "Price book, products, unit prices, margin goals"],
  "jobs.view": ["Jobs", "See jobs (within the jobs scope)"],
  "jobs.create": ["Jobs", "Create a job / convert a lead"],
  "jobs.edit": ["Jobs", "Edit job details, schedule, change orders"],
  "jobs.team.assign": ["Jobs", "Set PM / APM / superintendent; Reassign open work"],
  "jobs.close": ["Jobs", "Close / complete a job, closeout"],
  "insurance.claims": ["Jobs", "Insurance claims workspace (supplements, depreciation, carriers)"],
  "mitigation.drying": ["Jobs", "Mitigation drying jobs, equipment, readings"],
  "maint.sell": ["Jobs", "Sell / run maintenance plans"],
  "maint.prices": ["Jobs", "Maintenance plan prices, snow events"],
  "ui.desk": ["Field & devices", "May open the Desk (computer) view"],
  "ui.field": ["Field & devices", "GrayCo Field (phone) view"],
  "field.clock": ["Field & devices", "Own time clock"],
  "field.dailylog": ["Field & devices", "Daily log, Site Book, punch, safety, RFIs"],
  "field.photos": ["Field & devices", "Upload / tag job photos"],
  "field.oncall": ["Field & devices", "Can be put on the on-call rota"],
  "customers.view": ["Customers & messages", "Customer list and contact details"],
  "customers.edit": ["Customers & messages", "Edit customers"],
  "messages.customer": ["Customers & messages", "Customer / job message threads"],
  "messages.route": ["Customers & messages", "Send to… (route a message to a person)"],
  "comms.broadcast": ["Customers & messages", "Staff announcements / company-wide sends"],
  "phone.callorder": ["Customers & messages", "Call order, greetings, business hours"],
  "portal.post": ["Portal", "Post updates / photos to a customer portal (via approval)"],
  "portal.publish": ["Portal", "Publish / approve portal content and links"],
  "portal.access": ["Portal", "Let portal sign-ups in, portal settings"],
  "subs.view": ["Subs & vendors", "See subs, COIs, W-9 status"],
  "subs.manage": ["Subs & vendors", "Onboard subs, request COI / W-9, sub accounts"],
  "subs.taxids": ["Subs & vendors", "See subs’ full EIN / SSN (gc_tax_ids)"],
  "money.jobcosts": ["Money", "See job costs and budgets"],
  "money.margins": ["Money", "See margins, profit, sold values, company totals"],
  "money.invoices": ["Money", "Create / send invoices, statements, payment reminders"],
  "money.expenses": ["Money", "Enter expenses / receipts"],
  "money.accounting": ["Money", "Ledger, cash anchor, accounts, QuickBooks export, overhead"],
  "money.bank": ["Money", "Bank / ACH details, check runs"],
  "money.commissions.own": ["Money", "See my own commission"],
  "money.commissions.all": ["Money", "See / edit everyone’s commission structures"],
  "payroll.own": ["Payroll", "See my own pay stubs"],
  "payroll.prepare": ["Payroll", "Timesheets, payroll runs, W-4s (gc_can_payroll)"],
  "payroll.paychange": ["Payroll", "Pay rates, raises, offer letters, pay templates"],
  "payroll.view.owner": ["Payroll", "See owners’ own pay and draws"],
  "approvals.customer": ["Approvals", "Approve customer e-mails / texts / invoices / portal / proposals (office kinds, final)"],
  "approvals.pmstep": ["Approvals", "The PM step on jobs I manage"],
  "approvals.costs": ["Approvals", "Job costs (sub bills after 48 h, expenses after 24 h) or with no PM"],   /* MONEYREVIEW-E4 */
  "approvals.admin": ["Approvals", "Admin-step approvals (price changes, change orders, staff / money)"],
  "approvals.payroll": ["Approvals", "Approve payroll runs"],
  "approvals.feed": ["Approvals", "CRM approvals: time off, sub sign-ups, checks, lead assignments, overrides"],
  "approvals.marketing.stage2": ["Approvals", "Approve marketing drafts at stage 2"],
  "approvals.adspend": ["Approvals", "Approve paid ads / referral credits / partner payouts"],
  "marketing.view": ["Marketing", "Marketing workspace"],
  "marketing.edit": ["Marketing", "Create posts, pages, campaigns, newsletters"],
  "marketing.results": ["Marketing", "My leads (results) — redacted lead outcomes"],
  "marketing.experiments": ["Marketing", "Ideas & experiments board"],
  "team.view": ["Team & admin", "Employees list incl. private fields (users_private)"],
  "team.manage": ["Team & admin", "Add / edit / offboard employees"],
  "access.manage": ["Team & admin", "Team access: sign-ins, temp passwords, assign positions"],
  "positions.manage": ["Team & admin", "Create / edit positions (never above own caps)"],
  "slots.manage": ["Team & admin", "Team roles: Senior PM, Senior Estimator, lead roles, APM assists"],
  "settings.company": ["Team & admin", "Admin settings, companies, branding, document defaults"],
  "automations.manage": ["Team & admin", "Automations, pause switch, AI tools"],
  "viewas": ["Team & admin", "View the CRM as another position"],
  "training.manage": ["Team & admin", "Training items and hiring packets"],
  "export.bulk": ["Data", "Bulk export (CSV / full lists / backups download)"],
  "data.delete": ["Data", "Delete / merge records, tombstones"],
  "data.entry": ["Data", "Data-entry mode (back-dated / bulk entry)"],
  "data.restore": ["Data", "Restore from in-cloud backups (gc_dailybackup_*)"],
  "audit.view": ["Data", "See audit trails (reassign log, approvals history, positions history)"],
  "notify.system": ["Data", "System alerts and health checks"],
  "owners.manage": ["Owner only", "Make / remove Owners, Owner 1 / Owner 2 seats"],
  "secrets.view": ["Owner only", "See / change API keys and server settings"],
  "security.manage": ["Owner only", "Lockdown switches, emergency open, RLS re-runs"],
  "positions.owner_caps": ["Owner only", "Edit a position that holds owner-only caps; edit the Owner preset"],
  "audit.purge": ["Owner only", "Delete audit history"],
  "legacy.admin": ["Legacy bridge", "Acts as today’s admin in code not yet migrated (isAdmin())"],
  "legacy.fullaccess": ["Legacy bridge", "Acts as today’s full office in code not yet migrated (_gcIsOfficeFull())"]
};
/* ── the Add-a-person picker (owner 12/9 list, then the other built-ins) ── */
var PICKER = [
  { id: 'owner', label: 'Owner', ownerOnly: true },
  { id: 'executive', label: 'Executive (General Manager, COO …)', ownerOnly: true },
  { id: 'office_manager', label: 'Office Manager' },
  { id: 'pm', label: 'Project Manager' },
  { id: 'senior_pm', label: 'Senior Project Manager' },
  { id: 'superintendent', label: 'Field Superintendent / Lead' },
  { id: 'estimator', label: 'Estimator' },
  { id: 'senior_estimator', label: 'Senior Estimator' },
  { id: 'roofing_manager', label: 'Roofing Manager' },
  { id: 'marketing_manager', label: 'Marketing Manager' },
  { id: 'sales_canvasser', label: 'Sales / Canvasser' },
  { id: 'insurance_pm', label: 'Insurance Restoration Manager' },
  { id: 'bookkeeper', label: 'Bookkeeper' },
  { id: 'field_tech', label: 'Crew / hourly' },
  { id: 'office', label: 'Office' },
  { id: 'apm', label: 'Assistant Project Manager (APM)' },   /* APMROLE: PM + super — owns jobs, the super on others' */
  { id: 'senior_insurance_pm', label: 'Senior Insurance PM' },
  { id: 'mitigation_manager', label: 'Mitigation Manager' },
  { id: 'field_supervisor', label: 'Foreman / Crew Lead' },
  { id: 'env_tech', label: 'Environmental Technician' }
];

/* ── the fields that decide access today, per built-in (what "works like" writes) ──
   role / tier: gc_staff role + admin_tier (exec.js) · profile: gc_staff profile (patch RP) · payroll: gc_staff payroll ·
   peopleRole / payType: the people list (gc_kv users) role + pay type. The test checks derive(LEGACY) = the preset. */
var LEGACY = {
  owner: { role: 'admin', tier: 'owner', profile: '', payroll: false, peopleRole: 'Admin', payType: 'owner' },
  executive: { role: 'admin', tier: 'executive', profile: '', payroll: false, peopleRole: 'Admin' },
  office_manager: { role: 'staff', profile: 'office', payroll: true, peopleRole: 'Office Manager' },
  office: { role: 'staff', profile: 'office', payroll: false, peopleRole: 'Office' },
  bookkeeper: { role: 'staff', profile: 'office', payroll: true, peopleRole: 'Office' },
  pm: { role: 'staff', profile: 'pm', payroll: false, peopleRole: 'Project Manager' },
  senior_pm: { role: 'staff', profile: 'pm', payroll: false, peopleRole: 'Project Manager' },
  apm: { role: 'staff', profile: 'apm', payroll: false, peopleRole: 'Assistant Project Manager' },   /* APMROLE: the Admin → Employees name */
  roofing_manager: { role: 'staff', profile: 'pm', payroll: false, peopleRole: 'Project Manager' },
  estimator: { role: 'staff', profile: 'estimator', payroll: false, peopleRole: 'Estimator' },
  senior_estimator: { role: 'staff', profile: 'estimator', payroll: false, peopleRole: 'Estimator' },
  insurance_pm: { role: 'staff', profile: 'insurance', payroll: false, peopleRole: 'Insurance' },
  senior_insurance_pm: { role: 'staff', profile: 'insurance', payroll: false, peopleRole: 'Insurance' },
  mitigation_manager: { role: 'staff', profile: 'mitigation', payroll: false, peopleRole: 'Mitigation Manager' },
  superintendent: { role: 'staff', profile: 'super', payroll: false, peopleRole: 'Superintendent' },
  field_supervisor: { role: 'staff', profile: 'field', payroll: false, peopleRole: 'Field Supervisor' },
  field_tech: { role: 'staff', profile: '', payroll: false, peopleRole: 'Field Technician' },
  env_tech: { role: 'staff', profile: '', payroll: false, peopleRole: 'Environmental Technician' },
  marketing_manager: { role: 'staff', profile: 'marketing', payroll: false, peopleRole: 'Marketing Manager', restricted: true },
  sales_canvasser: { role: 'staff', profile: '', payroll: false, peopleRole: 'Sales' }
};
/* what derive() gives for LEGACY with no seat (the Senior seats, the Roofing seat and the payroll flag are separate data; Phase 1's
   derive() gives every admin the Owner preset — exec.js splits Owners and Executives by gc_staff.admin_tier) */
var DERIVES_AS = { executive: 'owner', senior_pm: 'pm', senior_estimator: 'estimator', senior_insurance_pm: 'insurance_pm', roofing_manager: 'pm', bookkeeper: 'office_manager', sales_canvasser: 'staff' };
/* notifyprefs.roleOf() for that person (the test checks it) */
var NP_ROLE = { owner: 'owner', executive: 'admin', office_manager: 'office', office: 'office', bookkeeper: 'office', pm: 'pm', senior_pm: 'pm', apm: 'pm',
  roofing_manager: 'pm', insurance_pm: 'pm', senior_insurance_pm: 'pm', estimator: 'estimator', senior_estimator: 'estimator',
  superintendent: 'super', mitigation_manager: 'mitigation', marketing_manager: 'marketing' };   /* OWNWEEK: their own defaults */

/* ── alerts: the kinds of _lib/notifyprefs.js KINDS (the test checks they are the same, in order) ── */
var ALERT_KINDS = [
  { id: 'assigned', label: 'New leads assigned to me', text: 'newMine' },
  { id: 'newAll', label: 'All new leads', text: 'newAll' },
  { id: 'bids', label: 'Commercial leads / bid invitations', text: 'bids' },
  { id: 'resi', label: 'Residential leads', text: 'resi' },
  { id: 'lsa', label: 'Google LSA leads (marking good / bad)', text: 'lsa' },
  { id: 'emerg', label: 'Emergencies', text: 'emerg' },
  { id: 'cust', label: 'Customer texts', text: 'cust', noMail: true },
  { id: 'subs', label: 'Sub texts', text: 'subs', noMail: true },
  { id: 'missed', label: 'Missed calls', text: 'missed' },
  { id: 'approvals', label: 'Approvals waiting', text: 'approvals' },
  { id: 'routed', label: 'Messages sent to me', text: '' },
  { id: 'system', label: 'System alerts (admins only)', text: 'system', noMail: true, admin: true }
];
var LEVELS = [
  { id: 'text', label: '📱 Text', d: 'a text to their cell (+ the phone push and the 🔔 in the CRM)' },
  { id: 'push', label: '📲 Push', d: 'the phone push and the 🔔 in the CRM, no text' },
  { id: 'inapp', label: '🔔 In-app', d: 'only the 🔔 in the CRM / GrayCo Field' },
  { id: 'off', label: '— Off', d: 'nothing of this kind (things assigned to them still show in their lists)' }
];
/* today's notifyprefs.defaults(role, false) (the test checks they are equal) */
var NP_TEXT = { pm: { on: true, newMine: true }, estimator: { on: true, newMine: true }, owner: { newAll: true },   /* OWNWEEK: no emergency default for Owners */
  super: { on: true, newMine: true }, mitigation: { on: true, newMine: true, emerg: true }, marketing: {} };
var NP_MAIL_SOME = { pm: ['assigned', 'approvals', 'routed'], estimator: ['approvals', 'routed'], super: ['assigned', 'approvals', 'routed'],
  mitigation: ['assigned', 'emerg', 'approvals', 'routed'], marketing: ['approvals', 'routed'] };
function npRoleOf(id){ return NP_ROLE[id] || 'other'; }
function alertDefaults(presetId){
  var role = npRoleOf(presetId), tx = NP_TEXT[role] || {}, some = NP_MAIL_SOME[role], out = {};
  ALERT_KINDS.forEach(function(k){
    var text = !!(k.text && tx[k.text]);
    var mail = k.noMail ? false : (some ? some.indexOf(k.id) > -1 : true);
    out[k.id] = { level: text ? 'text' : (k.id === 'routed' ? 'push' : 'inapp'), mail: mail };
  });
  if (role !== 'owner' && role !== 'admin') out.system = { level: 'off', mail: false };
  return out;
}
function cleanAlerts(a, base){
  var out = clone(base || {}); a = obj(a);
  ALERT_KINDS.forEach(function(k){
    var c = obj(a[k.id]); if (!out[k.id]) out[k.id] = { level: 'inapp', mail: false };
    if (LEVELS.some(function(l){ return l.id === c.level; })) out[k.id].level = c.level;
    if (typeof c.mail === 'boolean') out[k.id].mail = k.noMail ? false : c.mail;
    if (k.id === 'routed' && out[k.id].level === 'text') out[k.id].level = 'push';   /* no text of this kind exists */
  });
  return out;
}
function sameAlerts(a, b){ return ALERT_KINDS.every(function(k){ var x = obj(obj(a)[k.id]), y = obj(obj(b)[k.id]); return x.level === y.level && !!x.mail === !!y.mail; }); }

/* ── routing seats that pick ONE person automatically, and what they do with N people ── */
var ROUTING = {
  bid: { label: 'Commercial bids / bid invitations', seat: 'Senior Estimator', positions: ['estimator', 'senior_estimator'],
    modes: { seat: 'The Senior Estimator seat gets them; no seat (or several estimators and no pick) → the least-busy estimator',
             spread: 'Always the least-busy estimator (the seat is ignored)' } },
  insurance: { label: 'Insurance / restoration leads', seat: 'Senior Insurance PM', positions: ['insurance_pm', 'senior_insurance_pm'],
    modes: { seat: 'The Senior Insurance PM seat gets them; no seat → nobody (an Owner / the office assigns, as today)',
             spread: 'No seat → the least-busy Insurance Restoration Manager / PM' } },
  roofing: { label: 'Residential roofing leads', seat: 'Senior Roofing PM', positions: ['roofing_manager'],
    modes: { seat: 'The Senior Roofing PM seat gets them; no seat → nobody — the CRM suggests a Roofing Manager to an Owner, it never assigns one by itself' } }
};
var MODE_DEFAULT = { bid: 'seat', insurance: 'seat', roofing: 'seat' };
/* the least-busy candidate: fewest open items (load[email]), ties by e-mail (stable, never the order people were added) */
function pickLeast(cands, load){
  load = obj(load);
  var L = arr(cands).filter(function(c){ return c && low(c.email); }).slice();
  L.sort(function(a, b){ var x = +load[low(a.email)] || 0, y = +load[low(b.email)] || 0; return x - y || (low(a.email) < low(b.email) ? -1 : low(a.email) > low(b.email) ? 1 : 0); });
  return L[0] || null;
}

/* ── tabs per "works like" (the menus of patch RP / the phone tab sets; docs/POSITIONS-PLAN.md 4b) ── */
var TABS = {
  Admin: { desk: ['Everything (all tabs)'], phone: ['Home', 'Approvals', 'Leads', 'Jobs', 'More'] },
  Office: { desk: ['Office board', 'Approvals', 'Leads', 'Jobs', 'Customers', 'Invoices', 'Accounting', 'Schedule', '⚙ Admin (no Team access / security)'], phone: ['Approvals', 'To-Do', 'Messages', 'Jobs', 'More'] },
  'Project Manager': { desk: ['My jobs', 'Leads (mine)', 'Estimates', 'Approvals (PM step)', 'Schedule', 'To-Do', 'Messages'], phone: ['Home (my jobs)', 'Schedule', 'Approvals', 'To-Do', 'More'] },
  Estimator: { desk: ['Leads (my bids)', '🧮 Estimate Builder', 'Estimates', 'Plans', 'Products'], phone: ['Leads', 'Estimates', 'Photos', 'To-Do', 'More'] },
  Insurance: { desk: ['🛡️ Insurance home', 'Leads (mine)', 'Projects', 'Estimate Builder'], phone: ['Claims', 'Jobs', 'Photos', 'To-Do', 'More'] },
  Mitigation: { desk: ['💧 Drying home', 'Equipment', 'Readings due', 'On call'], phone: ['Drying', 'Readings', 'Photos', 'On call', 'More'] },
  Superintendent: { desk: ['My jobs', 'Schedule', 'Daily logs', 'Site Book'], phone: ['Today', 'Jobs', 'Daily logs', 'Inspections', 'More'] },
  'Field Supervisor': { desk: ['My jobs', 'Schedule'], phone: ['Today’s job', 'Clock', 'Daily log', 'Photos', 'More'] },
  'Marketing Manager': { desk: ['📣 Marketing only (his own tabs)', 'Customers'], phone: ['My To-Do', 'Posts', 'Approvals', 'My leads', 'More'] },
  '': { desk: ['Home', 'Leads (mine)', 'Schedule', 'To-Do', 'Messages'], phone: ['Home', 'Photos', 'Clock', 'More'] }
};
TABS['Office Manager'] = TABS.Office;

var SCOPE_TEXT = { own: 'only their own', team: 'their own + their team’s', company: 'their company’s', all: 'everything' };
var AREA_TEXT = { leads: 'Leads / bids', jobs: 'Jobs', money: 'Money', people: 'People' };
var APPROVAL_TEXT = {
  'approvals.admin': 'Admin-step approvals (price changes, change orders, staff / money decisions)',
  'approvals.customer': 'Customer e-mails & texts, invoices, portal, proposals',
  'approvals.costs': 'Job costs (sub bills after 48 h, expenses after 24 h) or with no PM',   /* MONEYREVIEW-E5 */
  'approvals.pmstep': 'The PM step on jobs they manage',
  'approvals.payroll': 'Payroll runs',
  'approvals.feed': 'CRM approvals (time off, sub sign-ups, checks, lead assignments …)',
  'approvals.marketing.stage2': 'Marketing posts (second step)',
  'approvals.adspend': 'Ad spend'
};
/* the approval queues of notifyprefs DUTIES, by capability */
var DUTY_CAP = { cust: 'approvals.customer', admin: 'approvals.admin', pm: 'approvals.pmstep', costs: 'approvals.costs', payroll: 'approvals.payroll', feed: 'approvals.feed' };

/* the routing / alert jobs a position does (what the CRM sends them, by role — the same rules the server uses) */
function routesOf(pos){
  var id = pos.base, c = {}; arr(pos.caps).forEach(function(x){ c[x] = 1; });
  var r = [];
  if (pos.tier === 'owner') r.push('Owner texts and calls (📞 Call order, 👑 Owner 1 / Owner 2 when an Owner picks them), the 📥 To assign list, held leads after 5 PM');
  if (id === 'owner' || id === 'executive') r.push('Commercial roofing bids: the CRM suggests the Roofing Manager to them (one tap, never automatic)');
  if (/^(estimator|senior_estimator)$/.test(id)) {
    r.push('Commercial bids / bid invitations assigned to them (Senior Estimator seat, or the least-busy estimator when there is no seat) — never to a PM');
    r.push('📐 Plans in / addenda for THEIR bids; plan-room questions with the office');
    r.push('Sees and hears about only his own bids (MYSCOPE)');
  }
  if (id === 'senior_estimator') r.push('Can hold the 🧮 Senior Estimator seat (Admin → Team roles); with several estimators the seat decides who gets new bids');
  if (/^(pm|senior_pm|apm|roofing_manager|insurance_pm|senior_insurance_pm)$/.test(id)) {
    r.push('Leads and jobs assigned to them, the PM step on their jobs' + (id === 'apm' ? ' (only when APMs may approve)' : ''));
    r.push('⭐ Rate it in Google LSA for their LSA leads (first 24 h, due reminders before Google’s deadline)');
  }
  if (id === 'senior_pm') r.push('Can hold the Senior PM seat: messages with no PM on the job, the 📞 call-order “Senior PM” slot');
  if (id === 'roofing_manager') r.push('Residential roofing leads (Senior Roofing PM seat); on commercial roofing bids an Owner / the office gets a one-tap suggestion to add them');
  if (/insurance_pm$/.test(id)) r.push('Insurance / restoration leads (Senior Insurance PM seat); emergencies when nobody is on call');
  if (id === 'mitigation_manager') r.push('🚨 Emergencies, 📟 On call, the after-hours call order');
  if (id === 'apm') r.push('Also the super on the jobs where they are the superintendent / APM: the daily log and the daily safety check (APMROLE)');
  if (/^(superintendent|field_supervisor|field_tech|env_tech)$/.test(id)) r.push('Jobs and schedule items they are on; 📟 On call when they are on the rota');
  if (/^(office|office_manager|bookkeeper)$/.test(id)) {
    r.push('The office To-Do: ⭐ LSA rating (first 24 h), plan-room requests, approved-job setup items, sub sign-ups');
    r.push('Customer approvals (e-mails, texts, invoices) and job costs after 24 h');
  }
  if (id === 'marketing_manager') r.push('⭐ Google LSA rating turn after 24 h (redacted, daytime only); marketing approvals');
  if (c['payroll.prepare']) r.push('Payroll: prepares the payroll runs');
  return r;
}

/* ── one position: a built-in preset + an Owner's edits, or a custom one ──
   cfg = { edits: { <presetId>: { title?, caps_add: [], caps_remove: [], scope: {}, alerts: {} } },
           custom: { <id>: { title, base, caps: [], scope: {}, alerts: {}, archived } } } */
function catOk(c){ return CORE.CAPS.indexOf(c) > -1 && CORE.NEVER_GRANTABLE.indexOf(c) < 0; }
function scopeOf(a, base){ var out = Object.assign({}, base || { leads: 'own', jobs: 'own', money: 'own', people: 'own' }); a = obj(a);
  Object.keys(AREA_TEXT).forEach(function(k){ if (SCOPE_TEXT[a[k]]) out[k] = a[k]; }); return out; }
function effective(cfg, id){
  cfg = obj(cfg); id = s(id);
  var P = CORE.preset(id), e, base, caps, out;
  if (P) {
    e = obj(obj(cfg.edits)[id]);
    caps = uniq(P.caps.concat(arr(e.caps_add).filter(catOk))).filter(function(c){ return arr(e.caps_remove).indexOf(c) < 0; }).sort();
    if (id === 'owner') caps = P.caps.slice();   /* the Owner preset is every power; never edited */
    out = { id: id, base: id, builtin: true, custom: false, title: s(e.title) || P.title, acts_as: P.acts_as, audience: P.audience || 'staff', caps: caps,
      scope: scopeOf(e.scope, P.scope), alerts: cleanAlerts(e.alerts, alertDefaults(id)), slots: P.slots.slice(), locked: id === 'owner' || id === 'executive' };
    out.edited = !!(s(e.title) && s(e.title) !== P.title) || caps.join() !== P.caps.slice().sort().join() || JSON.stringify(out.scope) !== JSON.stringify(P.scope) || !sameAlerts(out.alerts, alertDefaults(id));
    out.alertsEdited = !sameAlerts(out.alerts, alertDefaults(id));
  } else {
    e = obj(obj(cfg.custom)[id]); base = CORE.preset(s(e.base)) ? s(e.base) : '';
    if (!s(e.title) || !base || base === 'owner') return null;
    var B = CORE.preset(base);
    caps = uniq(arr(e.caps).length ? arr(e.caps).filter(catOk) : B.caps.filter(catOk)).sort();
    out = { id: id, base: base, builtin: false, custom: true, title: s(e.title), acts_as: B.acts_as, audience: B.audience || 'staff', caps: caps,
      scope: scopeOf(e.scope, B.scope), alerts: cleanAlerts(e.alerts, alertDefaults(base)), slots: B.slots.slice(), locked: false, edited: true, archived: e.archived === true };
    out.alertsEdited = true;
  }
  out.tier = out.base === 'owner' ? 'owner' : out.base === 'executive' ? 'executive' : (out.audience === 'restricted' ? 'restricted' : 'staff');
  out.legacy = legacyFor(out);
  return out;
}
function list(cfg){
  var out = Object.keys(CORE.PRESETS).map(function(id){ return effective(cfg, id); });
  Object.keys(obj(obj(cfg).custom)).forEach(function(id){ var p = effective(cfg, id); if (p) out.push(p); });
  return out.sort(function(a, b){ return (a.archived ? 1 : 0) - (b.archived ? 1 : 0); });
}
/* the fields written for a holder of this position (gc_staff + the people list) */
function legacyFor(pos){
  var L = Object.assign({}, LEGACY[pos.base] || { role: 'staff', profile: '', payroll: false, peopleRole: '' });
  var c = arr(pos.caps);
  /* the payroll flag follows the payroll capability (gc_staff allows it for an office profile only — the store says so when refused) */
  if (L.role !== 'admin' && !L.restricted) L.payroll = c.indexOf('payroll.prepare') > -1;
  L.title = s(pos.title);
  return L;
}
function capsOf(pos, extras){
  extras = obj(extras);
  var c = uniq(arr(pos && pos.caps).concat(arr(extras.add).filter(function(x){ return CORE.CAPS.indexOf(x) > -1 && CORE.NEVER_GRANTABLE.indexOf(x) < 0; })));
  return c.filter(function(x){ return arr(extras.remove).indexOf(x) < 0; }).sort();
}
/* notifyprefs: the defaults this position gives { text, mail } (the same shape as notifyprefs.defaults) */
function npDefaults(pos){
  var t = {}, m = {}, any = false;
  ALERT_KINDS.forEach(function(k){
    var c = obj(obj(pos && pos.alerts)[k.id]);
    if (k.text && c.level === 'text') { t[k.text] = true; any = true; }
    if (!k.noMail && c.mail && c.level !== 'off') m[k.id] = true;
  });
  if (any) t.on = true;
  return { text: t, mail: m };
}
/* the approval queues this position handles by default (notifyprefs DUTIES) */
function dutiesFor(pos){ var c = arr(pos && pos.caps), out = {}; Object.keys(DUTY_CAP).forEach(function(d){ out[d] = c.indexOf(DUTY_CAP[d]) > -1; }); return out; }

/* ── what the new person gets (the Add-a-person preview and the Positions list) ── */
function preview(pos, o){
  o = obj(o); if (!pos) return null;
  var caps = capsOf(pos, o.extras), c = {}; caps.forEach(function(x){ c[x] = 1; });
  var tabs = TABS[pos.acts_as] || TABS[''];
  var data = Object.keys(AREA_TEXT).map(function(a){ return { area: a, label: AREA_TEXT[a], value: pos.scope[a], text: SCOPE_TEXT[pos.scope[a]] || pos.scope[a] }; });
  var approvals = Object.keys(APPROVAL_TEXT).filter(function(k){ return c[k]; }).map(function(k){ return APPROVAL_TEXT[k]; });
  var alerts = ALERT_KINDS.filter(function(k){ return !k.admin || pos.tier === 'owner' || pos.tier === 'executive'; }).map(function(k){
    var a = obj(pos.alerts[k.id]); return { kind: k.id, label: k.label, level: a.level || 'inapp', mail: !!a.mail }; });
  var quiet = pos.tier === 'owner' ? 'Texts 7 AM – 9 PM; Saturdays / Sundays held for Monday — emergencies always go through'
    : 'Texts 7 AM – 6 PM; anything later waits for 7 AM; Saturdays / Sundays held — emergencies always go through';
  var extras = arr(obj(o.extras).add).filter(function(x){ return CORE.CAPS.indexOf(x) > -1; });
  return {
    title: pos.title, base: pos.base, worksLike: (CORE.preset(pos.base) || {}).title || pos.base, tier: pos.tier,
    access: { admin: !!c['legacy.admin'], office: !!c['legacy.fullaccess'], payroll: !!c['payroll.prepare'], restricted: pos.audience === 'restricted', mySCOPE: /^(own|team)$/.test(pos.scope.leads) && !c['legacy.admin'] && !c['legacy.fullaccess'] },
    tabs: tabs, data: data, approvals: approvals, alerts: alerts, routes: routesOf(Object.assign({}, pos, { caps: caps })), quiet: quiet,
    extras: extras, caps: caps.length,
    note: 'Screens follow “works like ' + ((CORE.preset(pos.base) || {}).title || pos.base) + '” until each screen reads the capabilities (Phase 6). Data hiding is on screen; the server lock is Phase 7b.'
  };
}

/* ── guards (docs/POSITIONS-PLAN.md 2.2) ── actor = { email, owner, exec, caps: [], positionId } ── */
function ownerActor(a){ return !!(a && a.owner); }
function mayManage(a){ return ownerActor(a) || !!(a && a.exec && arr(a.caps).indexOf('positions.manage') > -1); }
function guardEdit(actor, before, after){
  if (!mayManage(actor)) return 'Only an Owner (or an Executive an Owner allowed to manage positions) can change positions.';
  var id = s((after || before || {}).id);
  if (id === 'owner') return 'The Owner position is every power; it is never edited.';
  if (before && before.locked && !ownerActor(actor)) return 'Only an Owner changes the ' + before.title + ' position.';
  if (s(actor.positionId) && s(actor.positionId) === id && !ownerActor(actor)) return 'Nobody edits the position they hold.';
  var was = arr(before && before.caps), now = arr(after && after.caps);
  var added = now.filter(function(c){ return was.indexOf(c) < 0; });
  if (added.some(function(c){ return CORE.NEVER_GRANTABLE.indexOf(c) > -1; })) return 'That power is never given through a position.';
  if (!ownerActor(actor)) {
    var oo = added.filter(function(c){ return CORE.OWNER_ONLY.indexOf(c) > -1 || c === 'legacy.admin'; });
    if (oo.length) return 'Only an Owner gives owner-only powers (' + oo.join(', ') + ').';
    var mine = arr(actor.caps), not = added.filter(function(c){ return mine.indexOf(c) < 0; });
    if (not.length) return 'You can only give powers you have yourself (' + not.slice(0, 4).join(', ') + ').';
  }
  if (added.indexOf('legacy.admin') > -1 && after && after.base !== 'executive') return 'Admin powers come with the Executive position (an Owner makes Executives).';
  return '';
}
function guardAssign(actor, target, pos, extras){
  extras = obj(extras);
  if (!actor || !(actor.owner || actor.exec)) return 'Only an Owner or an Executive adds people and gives positions.';
  if (!pos) return 'Pick a position.';
  if (pos.archived) return 'That position is archived.';
  if (target && low(target.email) === low(actor.email) && !ownerActor(actor)) return 'Nobody changes their own position.';
  if (target && target.owner && !ownerActor(actor)) return 'Only an Owner changes an Owner.';
  if ((pos.tier === 'owner' || pos.tier === 'executive') && !ownerActor(actor)) return 'Only an Owner makes an Owner or an Executive.';
  if ((arr(extras.add).length || arr(extras.remove).length) && !ownerActor(actor)) return 'Per-person extra powers are for Owners only.';
  if (arr(extras.add).some(function(c){ return CORE.NEVER_GRANTABLE.indexOf(c) > -1; })) return 'That power is never given to a person.';
  if (arr(extras.add).indexOf('legacy.admin') > -1) return 'Admin powers come with the Executive position.';
  return '';
}

var API = { version: 1, PICKER: PICKER, LEGACY: LEGACY, DERIVES_AS: DERIVES_AS, NP_ROLE: NP_ROLE, ALERT_KINDS: ALERT_KINDS, LEVELS: LEVELS, ROUTING: ROUTING, MODE_DEFAULT: MODE_DEFAULT,
  CAP_INFO: CAP_INFO, TABS: TABS, APPROVAL_TEXT: APPROVAL_TEXT, DUTY_CAP: DUTY_CAP, SCOPE_TEXT: SCOPE_TEXT,
  alertDefaults: alertDefaults, cleanAlerts: cleanAlerts, sameAlerts: sameAlerts, effective: effective, list: list, legacyFor: legacyFor, capsOf: capsOf,
  npDefaults: npDefaults, dutiesFor: dutiesFor, preview: preview, routesOf: routesOf, guardEdit: guardEdit, guardAssign: guardAssign, mayManage: mayManage, pickLeast: pickLeast, npRoleOf: npRoleOf };
if (typeof window !== 'undefined' && root === window) root.__GC_POSTEAM__ = API;
if (typeof module !== 'undefined' && module && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : this);
