/* portaldef-core.js — patch PORTALDEF (owner 12/9: "show me the default for what customers, GCs, anyone in portal sees, I want to edit
   the default").

   ONE table: who (the kind of person looking at a portal.grayco-cs.com page) × what (each part of the page) → Sees / Hidden.
   ONE file for the CRM page (index.html loads /portaldef-core.js → window.GCPortalDef: ⚙ Admin → 🌐 Portal defaults and the job's
   "🌐 Who sees what") and the servers (netlify/functions/_lib/portaldef.js requires it: portal.js, portal-access.js, portal-sign.js,
   portal-pay.js, cust-care.js, gc-portal.js take out what a person may not see BEFORE anything is sent). Pure: no network, no storage.

   Stored in ONE gc_kv row "gc_portal_defaults" = { cells: { <kind>: { <item>: 'see' | 'hide' } }, by, at, log: [ … every change … ] }.
   A missing cell = the built-in default below (= how the portal worked before this patch), so nothing changes until an Owner edits.
   Two rows are 🔒 Never and cannot be turned on by anyone: costs / margins / sub prices, and the staff-only bid forms.

   A job can be different: project.portalDefaults = { cells: { <kind>: { <item>: 'see' | 'hide' } }, by, at } (+ portalDefaultsLog),
   saved by the CRM like any other person edit. The job's cell wins over the company default; 🔒 Never wins over both.
   The older switches keep working ON TOP: a section the job's "👤 What the customer sees" hides (Payments, Photos, Documents …) stays
   hidden for everyone — this table only decides, per kind of person, who of the people who can open the page sees each part.

   Who is looking (kindOf): the job's own kind first — 🏗 a GC (we are the sub), 🏢 a property manager / building owner (a commercial
   job), else 🏠 the homeowner / customer; then the person who signed in: the job's insurance adjuster (their e-mail / phone on the job
   or its claim) → 🛡; a coworker / household member the customer invited (👥 My team) → 👥; someone the office let in through a portal
   sign-up who is not the customer (realtor, anyone else) → 🔑. A portal LINK (no sign-in) is the customer's own. */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCPortalDef = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }

var KV_KEY = 'gc_portal_defaults';
var KINDS = [
  { k: 'home', icon: '🏠', t: 'Homeowner / customer', d: 'The customer on the job (a portal link, or their own sign-in).' },
  { k: 'gc', icon: '🏗', t: 'GC (we are the sub)', d: 'A general contractor that hired GrayCo.' },
  { k: 'pm', icon: '🏢', t: 'Property manager / building owner', d: 'The customer on a commercial job.' },
  { k: 'ins', icon: '🛡', t: 'Insurance adjuster / TPA', d: 'Signed in with the adjuster’s e-mail / phone on the job or its claim.' },
  { k: 'guest', icon: '🔑', t: 'Realtor / other invited', d: 'Someone the office let in through a portal sign-up who is not the customer.' },
  { k: 'team', icon: '👥', t: 'Customer’s team', d: 'People the customer added under 👥 My team / Household.' }
];
var KK = KINDS.map(function(x){ return x.k; });
/* the rows: k, icon, title, what it covers (the page and the server use the same words) */
var ITEMS = [
  { k: 'status', g: 'Job', icon: '📈', t: 'Job status & progress', d: 'Where the job is, the checklist, posts from the team' },
  { k: 'schedule', g: 'Job', icon: '📅', t: 'Schedule', d: 'The schedule steps, estimated finish' },
  { k: 'photos', g: 'Job', icon: '📷', t: 'Photos', d: 'Job photos the customer may see' },
  { k: 'logs', g: 'Job', icon: '📒', t: 'Daily logs', d: 'Date, work done, weather — no prices, no sub names' },
  { k: 'weekly', g: 'Job', icon: '📰', t: 'Weekly update', d: 'The Friday update after the PM approves it' },
  { k: 'doc_contract', g: 'Documents', icon: '📃', t: 'Contract', d: 'Contracts & agreements' },
  { k: 'doc_estimate', g: 'Documents', icon: '📝', t: 'Estimate / proposal', d: 'Proposals, estimates and their cards' },
  { k: 'doc_co', g: 'Documents', icon: '🔁', t: 'Change orders', d: 'Approved change orders and their papers' },
  { k: 'doc_invoice', g: 'Documents', icon: '🧾', t: 'Invoices', d: 'Invoices and pay applications' },
  { k: 'money', g: 'Documents', icon: '💵', t: 'Payments & balance', d: 'Contract amount, paid so far, balance due' },
  { k: 'doc_permit', g: 'Documents', icon: '🏛', t: 'Permits & inspections', d: 'Permit cards and inspection results' },
  { k: 'doc_plans', g: 'Documents', icon: '📐', t: 'Plans & scope', d: 'Plans, drawings, scope of work' },
  { k: 'doc_lien', g: 'Documents', icon: '📜', t: 'Lien waivers', d: 'Lien waivers and releases' },
  { k: 'doc_warranty', g: 'Documents', icon: '🛡', t: 'Warranty', d: 'The warranty card and warranty / closeout papers' },
  { k: 'doc_insurance', g: 'Documents', icon: '☂️', t: 'Insurance papers', d: 'Claim, carrier and adjuster info, claim papers, GrayCo’s COI / W-9' },
  { k: 'doc_other', g: 'Documents', icon: '📄', t: 'Other papers', d: 'Selections, safety notices, anything else posted' },
  { k: 'messages', g: 'Actions', icon: '💬', t: 'Messages', d: 'Read and send messages to GrayCo' },
  { k: 'sign', g: 'Actions', icon: '✍️', t: 'Sign buttons', d: 'Sign / decline papers and estimates' },
  { k: 'pay', g: 'Actions', icon: '💳', t: 'Pay buttons', d: 'Pay now (card / bank), the pay-by-card link' },
  { k: 'pmContact', g: 'People', icon: '👤', t: 'PM contact', d: 'The PM’s and superintendent’s name, phone, e-mail' },
  { k: 'subNames', g: 'People', icon: '👷', t: 'Sub / crew names', d: 'The “Your crew” card (approved subs’ shared contact only)' },
  { k: 'needs', g: 'People', icon: '📎', t: 'Requested from customer', d: '“We need from you” items and answering them' },
  { k: 'costs', g: 'Never', icon: '💲', t: 'Costs, margins & sub prices', d: 'Never sent to any portal', locked: true },
  { k: 'bidforms', g: 'Never', icon: '🗂', t: 'Staff-only bid forms', d: 'Never sent to any portal', locked: true }
];
var IK = ITEMS.map(function(x){ return x.k; });
var LOCKED = {}; ITEMS.forEach(function(x){ if (x.locked) LOCKED[x.k] = 1; });
var EDIT = IK.filter(function(k){ return !LOCKED[k]; });
/* the built-in default = how the portal worked before this patch: everyone who can open a job's page saw the same page (the job's
   kind and its own switches decide the rest). Daily logs were never on the portal. */
var BUILTIN_HIDE = { logs: 1 };
function builtin(kind, item){ if (LOCKED[item]) return 'never'; return BUILTIN_HIDE[item] ? 'hide' : 'see'; }
function item(k){ return ITEMS.filter(function(x){ return x.k === k; })[0] || null; }
function kind(k){ return KINDS.filter(function(x){ return x.k === k; })[0] || null; }

/* the cells a person set (only 'see' / 'hide', only known kinds / editable items) */
function cleanCells(v){
  var o = obj(v), out = {};
  KK.forEach(function(kd){ var r = obj(o[kd]), row = {}; EDIT.forEach(function(it){ var m = low(r[it]); if (m === 'see' || m === 'hide') row[it] = m; }); if (Object.keys(row).length) out[kd] = row; });
  return out;
}
function norm(v){ v = obj(v); return { cells: cleanCells(v.cells), by: s(v.by).slice(0, 120), at: s(v.at).slice(0, 40), log: arr(v.log).filter(function(x){ return x && typeof x === 'object'; }) }; }
/* the company default of one cell: 'see' | 'hide' | 'never' */
function cell(table, kd, it){
  if (LOCKED[it]) return 'never';
  if (IK.indexOf(it) < 0 || KK.indexOf(kd) < 0) return 'hide';
  var c = obj(norm(table).cells[kd])[it];
  return c || builtin(kd, it);
}
function edited(table, kd, it){ return !!obj(norm(table).cells[kd])[it]; }
/* the whole grid: { <kind>: { <item>: 'see'|'hide'|'never' } } */
function grid(table){ var out = {}; KK.forEach(function(kd){ out[kd] = {}; IK.forEach(function(it){ out[kd][it] = cell(table, kd, it); }); }); return out; }
/* the job's own cells */
function jobCells(p){ return cleanCells(obj(p && p.portalDefaults).cells); }
/* this job: is it different from the company default? { custom, n, diff: [{kind, item, job, def}] } */
function jobStatus(table, p){
  var jc = jobCells(p), diff = [];
  Object.keys(jc).forEach(function(kd){ Object.keys(jc[kd]).forEach(function(it){ var d = cell(table, kd, it); if (jc[kd][it] !== d) diff.push({ kind: kd, item: it, job: jc[kd][it], def: d }); }); });
  return { custom: diff.length > 0, n: diff.length, diff: diff, label: diff.length ? 'Custom for this job' : 'Using defaults' };
}
/* what one kind of person sees on one job: { <item>: true|false } (🔒 Never is always false) */
function allows(table, p, kd){
  if (KK.indexOf(kd) < 0) kd = 'home';
  var jc = obj(jobCells(p)[kd]), out = {};
  IK.forEach(function(it){ if (LOCKED[it]) { out[it] = false; return; } var v = jc[it] || cell(table, kd, it); out[it] = v === 'see'; });
  return out;
}
/* one change → the next table (the log keeps every change, never purged) */
function setCell(table, kd, it, v, by, at){
  if (LOCKED[it]) { var e = new Error('🔒 ' + (item(it) || {}).t + ' is never shown on a portal — it cannot be turned on.'); e.locked = true; throw e; }
  if (KK.indexOf(kd) < 0 || EDIT.indexOf(it) < 0 || (v !== 'see' && v !== 'hide')) throw new Error('bad cell');
  var t = norm(table), from = cell(t, kd, it);
  var cells = JSON.parse(JSON.stringify(t.cells)); cells[kd] = cells[kd] || {};
  if (v === builtin(kd, it)) delete cells[kd][it]; else cells[kd][it] = v;   /* back to the built-in default = no stored cell */
  if (!Object.keys(cells[kd]).length) delete cells[kd];
  var next = { cells: cells, by: s(by).slice(0, 120), at: at, log: t.log.concat(from === v ? [] : [{ at: at, by: s(by).slice(0, 120), kind: kd, item: it, from: from, to: v }]) };
  return { table: next, changed: from !== v, from: from };
}
/* the job's own cells after one change: v = 'see' | 'hide' | 'default' */
function jobSet(p, table, kd, it, v, by, at){
  if (LOCKED[it]) throw new Error('locked');
  if (KK.indexOf(kd) < 0 || EDIT.indexOf(it) < 0 || ['see', 'hide', 'default'].indexOf(v) < 0) throw new Error('bad cell');
  var jc = JSON.parse(JSON.stringify(jobCells(p))), was = obj(jc[kd])[it] || 'default';
  jc[kd] = jc[kd] || {};
  if (v === 'default' || v === cell(table, kd, it)) delete jc[kd][it]; else jc[kd][it] = v;
  if (!Object.keys(jc[kd]).length) delete jc[kd];
  return { portalDefaults: { cells: jc, by: s(by).slice(0, 120), at: at },
    portalDefaultsLog: arr(p && p.portalDefaultsLog).concat([{ at: at, by: s(by).slice(0, 120), kind: kd, item: it, from: was, to: v }]) };
}
function jobReset(p, by, at){
  return { portalDefaults: { cells: {}, by: s(by).slice(0, 120), at: at }, portalDefaultsLog: arr(p && p.portalDefaultsLog).concat([{ at: at, by: s(by).slice(0, 120), kind: '*', item: '*', from: 'custom', to: 'default', what: 'use the company defaults' }]) };
}

/* who is looking: ctx = { gc, commercial, signedIn, adjuster, team, guest } → a kind */
function kindOf(ctx){
  ctx = ctx || {};
  var base = ctx.gc ? 'gc' : ctx.commercial ? 'pm' : 'home';
  if (!ctx.signedIn || ctx.primary) return base;
  if (ctx.adjuster) return 'ins';
  if (ctx.team) return 'team';
  if (ctx.guest) return 'guest';
  return base;
}

/* a document on the page → its row */
var LIEN = /\blien\b/i, INS = /\b(insurance|insured|claim|adjust(er|ing)|xactimate|carrier|policy|loss|depreciation|acv|rcv|coi|certificate\s+of\s+insurance|w-?9)\b/i;
var PLAN = /\b(plans?|drawings?|blue\s*prints?|specs?|specifications?|scope)\b/i;
function docItem(d){
  d = d || {};
  var t = [d.title, d.file, d.name].map(s).join(' ');
  if (d.kind === 'company') return 'doc_insurance';   /* GrayCo's COI / W-9 shared with GCs */
  if (d.kind === 'proposal' || d.kind === 'gdoc' && /proposal|estimate/i.test(t)) return 'doc_estimate';
  var g = low(d.group); if (g && g !== 'grayco' && g !== 'other') return 'doc_insurance';   /* an insurance job's claim papers */
  var sec = low(d.section);
  if (sec === 'contract') return 'doc_contract';
  if (sec === 'proposal') return 'doc_estimate';
  if (sec === 'co') return 'doc_co';
  if (sec === 'invoice') return 'doc_invoice';
  if (sec === 'permit') return 'doc_permit';
  if (sec === 'scope') return 'doc_plans';
  if (sec === 'closeout') return LIEN.test(t) ? 'doc_lien' : 'doc_warranty';
  if (!sec) {
    if (LIEN.test(t)) return 'doc_lien';
    if (/warrant/i.test(t)) return 'doc_warranty';
    if (/change\s*order/i.test(t)) return 'doc_co';
    if (/invoice|pay\s*app/i.test(t)) return 'doc_invoice';
    if (/permit|inspection/i.test(t)) return 'doc_permit';
    if (/contract|agreement/i.test(t)) return 'doc_contract';
    if (/proposal|estimate/i.test(t)) return 'doc_estimate';
    if (PLAN.test(t)) return 'doc_plans';
  }
  if (INS.test(t)) return 'doc_insurance';
  return 'doc_other';
}

/* patch PORTALDEF add-on (owner: "be able to put some in portal and leave some out from here") — the job's 📄 Paperwork card:
   project.paperPortal = { sel: { <paper id>: true | false }, estId, by, at } (+ paperPortalLog). A paper with no choice follows the grid.
   paper ids: proposal · co · warranty · cancel · lien (anything else: Other papers) */
var PAPER_ITEM = { proposal: 'doc_estimate', co: 'doc_co', warranty: 'doc_warranty', cancel: 'doc_contract', lien: 'doc_lien' };
function paperItem(id){ return PAPER_ITEM[s(id)] || 'doc_other'; }
function paperSel(p){
  var pp = obj(p && p.paperPortal), sel = obj(pp.sel), on = {}, off = {};
  Object.keys(sel).forEach(function(k){ if (!/^[a-z0-9_-]{1,20}$/i.test(k)) return; if (sel[k] === true) on[k] = true; else if (sel[k] === false) off[k] = true; });
  return { on: on, off: off, estId: s(pp.estId) };
}
/* the switch as the card shows it: the job's choice, else the grid (kind = the job's own kind) */
function paperIn(table, p, kd, id){ var ps = paperSel(p); if (ps.on[id]) return true; if (ps.off[id]) return false; return cell(table, kd, paperItem(id)) === 'see'; }
function paperSet(p, id, v, by, at, estId){
  if (!/^[a-z0-9_-]{1,20}$/i.test(s(id))) throw new Error('bad paper');
  var pp = obj(p && p.paperPortal), sel = Object.assign({}, obj(pp.sel)), was = sel[id];
  sel[id] = !!v;
  return { paperPortal: { sel: sel, estId: s(estId || pp.estId), by: s(by).slice(0, 120), at: at },
    paperPortalLog: arr(p && p.paperPortalLog).concat([{ at: at, by: s(by).slice(0, 120), paper: s(id), from: was === true ? 'in' : was === false ? 'out' : 'default', to: v ? 'in' : 'out' }]) };
}
/* 🔒 Never: whatever a view carries, these keys are taken out (deep) — a cost, margin, profit or a sub's price never reaches a portal */
var COST_KEY = /^(jobcost|ourcost|unitcost|margin|margins|marginpct|profit|profitpct|markup|subprice|subprices|subcost|subcosts|subtotalcost|subbid|subbids|bidform|bidforms|staffbid|laborcost|materialcost|overhead)$/i;
function scrubNever(v, depth){
  depth = depth || 0; if (depth > 12 || !v || typeof v !== 'object') return v;
  if (Array.isArray(v)) { v.forEach(function(x){ scrubNever(x, depth + 1); }); return v; }
  Object.keys(v).forEach(function(k){ if (COST_KEY.test(k)) delete v[k]; else scrubNever(v[k], depth + 1); });
  return v;
}
function docsLeft(view){ var n = 0; arr(view.docs).forEach(function(){ n++; }); return n + arr(view.estimates).length; }
/* the customer job page (portal.js view): take out every part this person may not see. a = allows(…) */
function applyView(view, a){
  if (!view || !a) return view;
  var j = view.job || {};
  if (!a.status) { j.stages = []; j.stage = -1; j.stageName = ''; view.checklist = []; j.milestones = []; view.posts = arr(view.posts).filter(function(x){ return x && x.weekly; }); }
  if (!a.weekly) view.posts = arr(view.posts).filter(function(x){ return x && !x.weekly; });
  if (!a.schedule) { j.steps = []; j.estDone = null; }
  if (!a.photos) view.posts = arr(view.posts).map(function(x){ return Object.assign({}, x, { photos: [] }); });
  if (!a.logs) delete view.dailyLogs;
  var m = view.money;
  if (m) {
    if (!a.money) { m.contract = 0; m.payments = []; m.paid = 0; m.due = 0; }
    if (!a.doc_invoice) { m.invoices = []; m.finalInvoice = null; if (Array.isArray(view.workOrders)) view.workOrders = view.workOrders.map(function(w){ return Object.assign({}, w, { invoices: [] }); }); }
    if (!a.doc_co) m.changeOrders = [];
  }
  if (!a.doc_estimate && !obj(a._paperOn).proposal) view.estimates = [];
  if (!a.doc_permit) { view.permits = null; view.inspections = null; }
  if (!a.doc_warranty) view.warranty = null;
  if (!a.doc_insurance) { if (j.insurance) delete j.insurance; if (view.insurance) view.insurance = null; if (view.claimHelp) view.claimHelp = null; }
  if (!a.pay || !(a.money || a.doc_invoice)) { view.payNow = null; view.payCard = null; }
  if (!a.pmContact) { view.pm = { name: '', phone: '', email: '' }; view.super = null; }
  if (!a.subNames) view.crew = [];
  var pon = obj(a._paperOn); delete a._paperOn;
  view.docs = arr(view.docs).filter(function(d){ return a[docItem(d)] !== false || (d && d.paper && pon[d.paper]) || (d && d.kind === 'proposal' && pon.proposal); });
  if (!a.sign) view.docs = view.docs.map(function(d){ if (d && d.sign && d.sign.state === 'needs') { var c = Object.assign({}, d); delete c.sign; return c; } return d; });
  if (Array.isArray(view.docSections)) {
    var n = {}; view.docs.forEach(function(d){ if (d && d.section) n[d.section] = (n[d.section] || 0) + 1; });
    view.docSections = view.docSections.map(function(g){ return Object.assign({}, g, { n: n[g.k] || 0 }); }).filter(function(g){ return g.n > 0; });
  }
  var sh = view.show || (view.show = {});
  if (!a.photos) sh.photos = false;
  if (!a.money && !a.doc_invoice && !a.doc_co) sh.pay = false;
  if (!docsLeft(view) && !EDIT.filter(function(k){ return /^doc_/.test(k); }).some(function(k){ return a[k]; })) sh.docs = false;
  if (!a.needs) sh.needs = false;
  if (!a.status) { sh.checklist = false; sh.updates = false; }
  if (!a.pmContact) sh.super = false;
  sh.msgs = !!a.messages; sh.sign = !!a.sign;
  return scrubNever(view);
}
/* the GC portal page (#g=, gc-portal.js gc-view) */
function applyGcView(out, a){
  if (!out || !a) return out;
  var j = out.job || {};
  if (!a.status) { j.stage = -1; j.stageName = ''; out.updates = arr(out.updates).filter(function(x){ return x && x.weekly; }); }
  if (!a.schedule) { j.steps = []; out.schedule = []; }
  if (!a.weekly) out.updates = arr(out.updates).filter(function(x){ return x && !x.weekly; });
  if (!a.photos) out.updates = arr(out.updates).map(function(x){ return Object.assign({}, x, { photos: [] }); });
  if (!a.doc_invoice) out.payapps = [];
  if (!a.doc_co) out.cos = [];
  if (!a.doc_insurance) out.docs = [];
  if (!a.doc_permit) out.inspections = null;
  if (!a.pmContact) out.pm = { name: '', phone: '', email: '' };
  if (!a.messages) out.rfis = arr(out.rfis).map(function(r){ return Object.assign({}, r, { canAnswer: false }); });
  out.see = { msgs: !!a.messages, sign: !!a.sign, pay: !!a.pay, photos: !!a.photos };
  return scrubNever(out);
}
/* daily logs for the page: date, the work, the weather — never a $ amount, never a sub's / vendor's name */
function logsFor(logs, pid, names, n){
  var bad = arr(names).map(s).filter(function(x){ return x.length >= 3; }).map(function(x){ return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
  var rx = bad.length ? new RegExp('\\b(' + bad.join('|') + ')\\b', 'gi') : null;
  var clean = function(t){ t = s(t).replace(/\$\s?\d[\d,]*(\.\d+)?/g, '').replace(/\b\d[\d,]*(\.\d+)?\s*(dollars|usd)\b/gi, ''); if (rx) t = t.replace(rx, 'the crew'); return t.replace(/\s{2,}/g, ' ').trim().slice(0, 600); };
  return arr(logs).filter(function(x){ return x && x.deleted !== true && s(x.pid || x.projectId || x.jobId) === s(pid) && s(x.work); })
    .sort(function(a, b){ return s(a.date) < s(b.date) ? 1 : -1; }).slice(0, n || 14)
    .map(function(x){ return { date: s(x.date).slice(0, 10), work: clean(x.work), weather: s(x.weather).slice(0, 40) }; });
}

return { KV_KEY: KV_KEY, KINDS: KINDS, ITEMS: ITEMS, KIND_KEYS: KK, ITEM_KEYS: IK, EDIT: EDIT, LOCKED: LOCKED, item: item, kind: kind,
  builtin: builtin, norm: norm, cleanCells: cleanCells, cell: cell, edited: edited, grid: grid, jobCells: jobCells, jobStatus: jobStatus, allows: allows,
  setCell: setCell, jobSet: jobSet, PAPER_ITEM: PAPER_ITEM, paperItem: paperItem, paperSel: paperSel, paperIn: paperIn, paperSet: paperSet, jobReset: jobReset, kindOf: kindOf, docItem: docItem, scrubNever: scrubNever, applyView: applyView, applyGcView: applyGcView, logsFor: logsFor };
});
