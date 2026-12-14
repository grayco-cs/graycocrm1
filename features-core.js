/* features-core.js — patch FEATURES: the MODULE REGISTRY + the one on/off rule (feature switches).
   Owner 12/13: "eventually sell this CRM to other contractors as a base plan + paid add-on modules (Starter / Pro / Enterprise)" —
   step 1: every module can be switched on / off per company; GrayCo keeps EVERYTHING ON, so nothing changes for GrayCo today.

   ONE file for the CRM page (index.html loads /features-core.js → window.GCFeatures; /gc-features.js does the hiding and the
   ⚙ Admin → 🧩 Plan & modules page) and the servers (netlify/functions/_lib/features.js requires '../../../features-core.js').
   Pure: no network, no storage.

   The plan record (one row of public.gc_company_plan, docs/features.sql):
     { company_id: 'grayco', tier: 'starter' | 'pro' | 'enterprise', default_on: true | false, modules: { <id>: true | false } }
   A module is ON when:
     · it is core (the base CRM: never switched off), or
     · there is NO plan record at all (table not made yet, no row, read failed) → ALL ON (GrayCo is unaffected before the SQL runs), or
     · the record switches it on / off explicitly (modules[id] true / false — an owner's switch wins), else
     · default_on is true (GrayCo's row: everything on, also modules added later), else
     · the company's tier includes the module's suggested tier (Starter ⊂ Pro ⊂ Enterprise) — the off-by-default framework for a
       new company: what its plan includes is on, everything else is off until switched on.
   "tabs" are the left-menu screens (setView ids) a module owns; "jobTabs" the tabs inside a job; "server" the Netlify functions that
   refuse the module's actions when it is off; "entry" a plain-English list of where it shows up (for the Admin page). */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCFeatures = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }

var COMPANY = 'grayco';
var TIERS = [
  { id: 'starter', t: 'Starter', d: 'Leads, estimates, jobs, schedule, invoices — a small remodeler or roofer' },
  { id: 'pro', t: 'Pro', d: 'Adds the portals, bidding, field tools, accounting sync, marketing, texting' },
  { id: 'enterprise', t: 'Enterprise', d: 'Adds payroll, commercial paperwork (RFIs, submittals), compliance, RoofScout, large-job tools' }
];
var RANK = { starter: 1, pro: 2, enterprise: 3 };

/* ── THE REGISTRY ── (tier = suggested tier; addon = also sold on its own to a lower tier) */
var MODULES = [
  { id: 'core', name: 'Core CRM', core: true, tier: 'starter',
    desc: 'Dashboard, to-do, approvals, messages, jobs, customers, subs & vendors, products, documents, photos, people, Admin',
    tabs: ['dashboard', 'todo', 'approvals', 'messages', 'launchjob', 'projects', 'customers', 'subs', 'vendors', 'products', 'templates', 'docs', 'forms',
      'documents', 'files', 'allphotos', 'quickadd', 'myprofile', 'admin', 'integrations', 'systems', 'officemanager', 'gmail', 'list', 'edit', 'projsubs'],
    entry: ['Every screen not listed under another module'] },
  { id: 'leads', name: 'Leads & pipeline', tier: 'starter',
    desc: 'Lead intake (web, calls, e-mail), stages, follow-ups, assignment, lead sources',
    tabs: ['leads'], entry: ['◈ Leads tab', 'Home → new leads', 'lead intake from the website / calls / e-mail'] },
  { id: 'estimates', name: 'Estimates & proposals', tier: 'starter',
    desc: 'Estimates, the estimate builder, scopes, proposals and e-signature',
    tabs: ['estimates', 'estbuilder', 'scopes'], jobTabs: ['projestimates'], entry: ['≡ Estimates / 📐 Estimates tabs', '📋 Scopes', 'job → 📝 Estimates'] },
  { id: 'schedule', name: 'Schedule & crew board', tier: 'starter',
    desc: 'Company / job schedule, crew board, calendar sync',
    tabs: ['schedule', 'crewboard'], jobTabs: ['schedule'], entry: ['◧ Schedule', '⊟ Crew Board', 'job → Schedule'] },
  { id: 'invoicing', name: 'Invoices & payments', tier: 'starter',
    desc: 'Customer invoices, payments received, online pay links',
    tabs: ['invoices', 'payments'], jobTabs: ['projectinvoices', 'invoices', 'payments'], entry: ['▥ Invoices', '💵 Payments', 'job → 💰 Invoices & Payments'] },
  { id: 'changeorders', name: 'Change orders', tier: 'starter',
    desc: 'Change orders with customer signature, added to the contract',
    tabs: ['changeorders'], jobTabs: ['cos'], entry: ['△ Change Orders', 'job → COs'] },
  { id: 'fieldlogs', name: 'Daily logs & punch list', tier: 'starter',
    desc: 'Daily logs, punch & closeout lists, job photos by day',
    tabs: ['dailylogs', 'punchlist'], jobTabs: ['logs', 'punch'], entry: ['✎ Daily Logs', '☐ Punch List', 'job → Logs / Punch & Closeout'] },
  { id: 'custportal', name: 'Customer portal', tier: 'pro',
    desc: 'portal.grayco-cs.com: the customer sees progress, papers, signs and pays',
    tabs: [], entry: ['job → 🏠 Customer portal card', '✏️ Edit portal', '⚙ Admin → 🌐 Portal defaults'] },
  { id: 'subportal', name: 'Sub portal', tier: 'pro',
    desc: 'Subcontractor accounts: documents (W-9, COI), work orders, schedule, invoices',
    tabs: ['subportal'], entry: ['🔨 Sub Portal tab', 'sub invites'] },
  { id: 'bidportal', name: 'Bid portal', tier: 'pro',
    desc: 'bids.grayco-cs.com: invite subs to bid, bid forms, plan rooms, bid inbox',
    tabs: ['bidportal'], jobTabs: ['bidding'], entry: ['🏗 Bid portal tab', 'job → Plans & Bidding', 'Bid board'] },
  { id: 'bidleveling', name: 'Bid leveling', tier: 'pro',
    desc: 'Side-by-side sub bid comparison, scope gaps, award',
    tabs: [], entry: ['Bid portal → bid review / compare'] },
  { id: 'planbuilder', name: 'PlanBuilder & takeoff', tier: 'pro', addon: true,
    desc: 'Plan reading, automatic takeoff, plans-to-scopes',
    tabs: ['planbuilder'], entry: ['📐 PlanBuilder', 'plan scan / takeoff buttons'] },
  { id: 'permits', name: 'Permits & inspections', tier: 'pro',
    desc: 'Permit tracking, inspection dates and results, permit watch',
    tabs: ['permitjobs'], jobTabs: ['inspections'], entry: ['Permit jobs', 'job → Inspections'] },
  { id: 'warranty', name: 'Warranty & callbacks', tier: 'pro',
    desc: 'Warranty registrations, callbacks, maintenance plans',
    tabs: ['warranties', 'maint'], jobTabs: ['warranties'], entry: ['⛨ Warranties', '🛠 Maintenance', 'job → Warranties'] },
  { id: 'accounting', name: 'Accounting', tier: 'pro',
    desc: 'Expenses, card transactions, P&L, reports, tax center (money e-mails: bills@, invoices@, receipts@)',
    tabs: ['expenses', 'cctrans', 'taxcenter', 'pnl', 'reports'], jobTabs: ['expenses'],
    entry: ['⊞ Expenses', '📊 Accounting', 'P&L / reports'] },
  /* patch POPAPER (QBRETIRE, owner 12/13: "QuickBooks sync we won't need from now on, it's just old"): RETIRED — off for every company,
     whatever the plan record says; no switch turns it back on. Old QuickBooks numbers already on records stay visible (read-only). */
  { id: 'quickbooks', name: 'QuickBooks sync', tier: 'pro', retired: { on: '2026-12-13', by: 'owner', note: 'retired — owner 12/13' },
    desc: 'QuickBooks Online connect, sync, CSV import, the QuickBooks ↔ CRM check (retired — history stays read-only on records)',
    tabs: ['qbimport'], server: ['qb-proxy', 'qb-files', 'qb-callback'],
    entry: ['📊 QuickBooks tab', '💎 → Import from QuickBooks (CSV)', '💎 → QuickBooks ↔ CRM', '⚙ → Integrations → QuickBooks'] },
  { id: 'costcodes', name: 'Cost codes & job costing', tier: 'pro',
    desc: 'Cost codes on expenses / POs, budget vs. actual per job',
    tabs: [], entry: ['job → budget vs. actual', 'expense / PO cost codes'] },
  { id: 'marketing', name: 'Marketing & Autopilot', tier: 'pro', addon: true,
    desc: 'Campaigns, social posts, ads reports, review requests, marketing autopilot',
    tabs: ['marketing', 'campaigns', 'social'], server: ['mkt', 'mkt-scheduled'], entry: ['📣 Marketing', 'autopilot posts / campaigns'] },
  { id: 'texting', name: 'Texting & phones', tier: 'pro', addon: true,
    desc: 'Two-way texting, call tracking, missed-call text-back, staff text alerts',
    tabs: [], entry: ['💬 text threads', 'call tracking', 'missed-call text-back'] },
  { id: 'ai', name: 'Business Brain (AI)', tier: 'pro', addon: true,
    desc: 'AI assistant over the company data, AI drafting',
    tabs: ['claude'], entry: ['🧠 Business Brain'] },
  { id: 'payapps', name: 'Pay apps (G702 / G703)', tier: 'enterprise',
    desc: 'AIA-style pay applications, schedule of values, retainage',
    tabs: [], entry: ['job → 💰 Invoices & Payments → pay app'] },
  { id: 'lienwaivers', name: 'Lien waivers', tier: 'enterprise',
    desc: 'Conditional / unconditional waivers, lien deadlines, sub waivers',
    tabs: [], server: ['lien'], entry: ['job → lien waivers', 'lien deadline alerts'] },
  { id: 'rfis', name: 'RFIs', tier: 'enterprise',
    desc: 'Requests for information to the architect / GC, with answers on the job',
    tabs: [], entry: ['job → RFIs'] },
  { id: 'submittals', name: 'Submittals', tier: 'enterprise',
    desc: 'Product data / shop drawing submittals and approvals',
    tabs: [], entry: ['job → submittals'] },
  { id: 'timeclock', name: 'Time clock', tier: 'pro',
    desc: 'Crew clock-in / out by job, auto clock-out, timesheets',
    tabs: [], entry: ['field app → clock in / out', 'timesheets'] },
  { id: 'payroll', name: 'Payroll', tier: 'enterprise', addon: true,
    desc: 'Payroll prep, pay stubs, ADP export, commissions',
    tabs: ['payroll'], entry: ['💵 Payroll', 'pay stubs'] },
  { id: 'cashflow', name: 'Cash flow', tier: 'enterprise',
    desc: 'Cash flow forecast from contracts, draws and bills',
    tabs: [], entry: ['Dashboard → cash flow', 'Accounting → cash flow'] },
  { id: 'insurance', name: 'Insurance claims', tier: 'pro',
    desc: 'Claim jobs, adjusters, Xactimate import, supplements',
    tabs: ['insurance'], entry: ['🛡️ Insurance'] },
  { id: 'environmental', name: 'Environmental & mitigation compliance', tier: 'enterprise', addon: true,
    desc: 'Lead / asbestos / mold programs, air monitoring, SDS, mitigation jobs, EPA / HUD papers',
    tabs: ['enviro', 'sds', 'mitigation'], entry: ['☢️ Environmental', '🧪 Materials & SDS', '💧 Mitigation'] },
  { id: 'roofscout', name: 'RoofScout', tier: 'enterprise', addon: true,
    desc: 'Roof-age map, storm / permit leads, skip tracing',
    tabs: ['roofscout'], server: ['roofscout-scan', 'roofscout-skiptrace'], entry: ['🏠 RoofScout'] },
  { id: 'largejobs', name: 'Large-job tools', tier: 'enterprise',
    desc: 'Large job CRMs, single-job workspaces, site book',
    tabs: ['mastercrm', 'cordova', 'sitebook'], entry: ['🏗 Large Job CRMs', '📒 Site Book', 'single-job workspaces'] }
];
var BY = {}; MODULES.forEach(function(m){ BY[m.id] = m; m.tabs = arr(m.tabs); m.jobTabs = arr(m.jobTabs); m.server = arr(m.server); m.entry = arr(m.entry); });
var TAB = {}, JOBTAB = {};
MODULES.forEach(function(m){ if (m.core) return; m.tabs.forEach(function(t){ TAB[t] = m.id; }); m.jobTabs.forEach(function(t){ JOBTAB[t] = m.id; }); });

function mod(id){ return BY[s(id)] || null; }
function tier(id){ return TIERS.filter(function(t){ return t.id === low(id); })[0] || null; }
/* the record as stored (or null = no record = all on) → a clean copy */
function norm(rec){
  if (rec == null) return null;
  var r = obj(rec); if (!Object.keys(r).length) return null;
  var m = obj(r.modules), out = {};
  Object.keys(m).forEach(function(k){ if (BY[k] && !BY[k].core && typeof m[k] === 'boolean') out[k] = m[k]; });
  return { company_id: s(r.company_id) || COMPANY, tier: RANK[low(r.tier)] ? low(r.tier) : 'enterprise', default_on: r.default_on !== false,
    modules: out, updated_by: s(r.updated_by), updated_at: s(r.updated_at) };
}
/* why a module is on / off: 'core' | 'norecord' | 'switch' | 'all' | 'tier' | 'nottier' | 'unknown' */
function why(rec, id){
  var m = BY[s(id)];
  if (!m) return 'unknown';
  if (m.core) return 'core';
  if (m.retired) return 'retired';   /* patch POPAPER (QBRETIRE): off, whatever the record says */
  var r = norm(rec); if (!r) return 'norecord';
  if (typeof r.modules[m.id] === 'boolean') return 'switch';
  if (r.default_on) return 'all';
  return RANK[r.tier] >= RANK[m.tier] ? 'tier' : 'nottier';
}
function isOn(rec, id){
  var w = why(rec, id);
  if (w === 'unknown' || w === 'core' || w === 'norecord' || w === 'all' || w === 'tier') return true;   /* an id not in the registry is never blocked */
  if (w === 'switch') return norm(rec).modules[s(id)] === true;
  return false;
}
function offList(rec){ return MODULES.filter(function(m){ return !isOn(rec, m.id); }).map(function(m){ return m.id; }); }
function tabModule(v){ return TAB[s(v)] || ''; }
function tabOn(rec, v){ var id = TAB[s(v)]; return !id || isOn(rec, id); }
function jobTabOn(rec, v){ var id = JOBTAB[s(v)]; return !id || isOn(rec, id); }
function serverModule(fn){ var f = s(fn); return MODULES.filter(function(m){ return m.server.indexOf(f) >= 0; }).map(function(m){ return m.id; })[0] || ''; }
/* an owner's change → the new record (null value = back to what the plan says) */
function apply(rec, change){
  var r = norm(rec) || { company_id: COMPANY, tier: 'enterprise', default_on: true, modules: {} };
  var c = obj(change), out = { company_id: r.company_id, tier: r.tier, default_on: r.default_on, modules: Object.assign({}, r.modules) };
  if (c.tier != null && RANK[low(c.tier)]) out.tier = low(c.tier);
  if (typeof c.default_on === 'boolean') out.default_on = c.default_on;
  var m = obj(c.modules);
  Object.keys(m).forEach(function(k){ if (!BY[k] || BY[k].core || BY[k].retired) return; if (m[k] === null) delete out.modules[k]; else if (typeof m[k] === 'boolean') out.modules[k] = m[k]; });
  return out;
}
function retiredList(){ return MODULES.filter(function(m){ return !!m.retired; }).map(function(m){ return m.id; }); }
function summary(rec){
  var r = norm(rec);
  if (!r) { var rt = retiredList().length; return { on: MODULES.length - rt, off: rt, label: 'everything on (no plan record yet)' + (rt ? ' · ' + rt + ' retired' : '') }; }
  var off = offList(r).length;
  return { on: MODULES.length - off, off: off, label: (tier(r.tier) || {}).t + (r.default_on ? ' · everything on' : '') + (off ? ' · ' + off + ' off' : '') };
}

return { COMPANY: COMPANY, TIERS: TIERS, RANK: RANK, MODULES: MODULES, mod: mod, tier: tier, norm: norm, why: why, isOn: isOn, offList: offList,
  tabModule: tabModule, tabOn: tabOn, jobTabOn: jobTabOn, serverModule: serverModule, apply: apply, summary: summary, retiredList: retiredList };
});
