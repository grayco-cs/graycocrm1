/* ============================================================================
   GrayCo — 🔔 WHO GETS EACH STAFF ALERT, IN ONE PLACE (patch NOTIFYROUTE).   netlify/functions/_lib/route.js

   Owner 12/9: the office mailbox, Owner 1's and Owner 2's mailboxes are all read on one phone, so every CRM staff alert showed
   2–3 times. Now each alert goes to ONE right person (by role / position — never a name or an address in the code); everyone else
   sees it inside the CRM (✅ Approvals, ✅ To-Do, 🔔 For you), not by e-mail.

   ONE table (KINDS): kind → its default target. An Owner / admin can change the target per kind in
   ⚙ Settings → 🔔 Who gets alerts (texts.js ?notifyroute=1), saved in the service-only server kv "gc_notify_routing"
   (the same store as "gc_owner_roles", so only the server — behind the Owner / admin check — can change it):
     { targets: { <kind>: <target> }, bigMoney: 5000, readers: { office: ['owner1'], owner2: ['owner1'] }, by, at }
   Targets:
     office  the office (the shared office mailbox; office people's own pushes where the sender has them)
     job     that job's PM / estimator (the people the sender found on the job); nobody on the job → the office
     owner1  Owner 1 (by role slot, owners.js — never by name or address); not set → the office
     owner2  Owner 2 (same)
     owners  Owner 1 + Owner 2
     crm     nobody by e-mail / push — the alert is in the CRM only (Approvals / To-Do / 🔔)
     digest  (Owner approvals) the ONE 7 AM digest (_lib/auto-digest.js) — never one e-mail per item
     keep    (emergencies) the emergency routing as it is today (bid-alerts / emergency.js / call chain) — not changed here
   Owner rules (owner 12/9, decisions 1–7): Owners get push / e-mail ONLY for emergencies, approvals waiting on an Owner (the 7 AM
   digest) and big money (a sub / supplier invoice, change order or payment at or above "bigMoney", default $5,000 — editable).
   Everything else for an Owner is in the CRM only.
   Shared mailboxes (decision 5): one event never goes to a shared / role mailbox AND a person who reads it. Addresses are compared
   as the mailbox they land in (the Email Center's aliases, "+tag", the in.grayco-cs.com copy — bidnotify.js book / canon), and
   "readers" (by role slot) says who reads which mailbox: when both are on one alert, the reader's own copy is dropped.
   Away cover and quiet hours stay where they are today (auto-common.js staffMail, staffquiet.js) — the senders keep calling them.
   Customer e-mails / texts never come here. Data-entry-mode blocks are unchanged.
   ========================================================================== */
'use strict';
const KEY = 'gc_notify_routing', TOLD = 'gc_notify_told';
const OFFICE_BOX = 'office@grayco-cs.com';
const BIG_DEFAULT = 5000;
/* patch OWNERANS (owner 12/15: "Pre-bid alerts for priority 10"): pre-bid meeting alerts only for a bid at or above this ⭐ priority
   (the lead's 1–10 priority, _lib/prio10.js — 10 = the top). A setting on ⚙ 🔔 Who gets alerts; default 10. */
const PREBID_MIN_DEFAULT = 10;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ const n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/;
function okEmail(e){ return EMAIL_RE.test(low(e)); }

const TARGETS = {
  office: 'Office',
  job: "Job's PM / estimator (else Office)",
  owner1: 'Owner 1',
  owner2: 'Owner 2',
  owners: 'Owner 1 + Owner 2',
  crm: 'In the CRM only (no e-mail / push)',
  digest: 'Owners — one 7 AM digest',
  keep: 'Emergency routing (unchanged)',
  estimators: 'Estimators (else the admins) — in the CRM only',   /* patch PLANSCAN */
  assignee: 'The person assigned — 🔔 in the CRM + a text in work hours',   /* patch ASSIGNNOTE */
  estimator: "The job's estimator (none: nobody — open to all) — 🔔 in the CRM + a text in work hours",   /* patch ADMINPOST */
  team: "Admins + the job's estimator / PM — 🔔 in the CRM + a text in work hours (mandatory only)"   /* patch PREBID */
};
/* the table: id, label, group, def (default target), opts (the targets an Owner may pick), pref (the person's own 🔔 e-mail switch,
   notifyprefs.js filterMail — '' = none), fixed (shown, not changeable) */
const JOB_OPTS = ['job', 'office', 'crm'];
const REPORT_OPTS = ['owner1', 'owner2', 'owners', 'office', 'crm'];
const KINDS = [
  { id: 'sub_signup', group: 'Subs & suppliers', label: 'New sub signs up / asks to join the bid site', def: 'office', opts: ['office', 'owner1', 'owner2', 'owners', 'crm'], area: 'Subs' },
  { id: 'supplier_signup', group: 'Subs & suppliers', label: 'New supplier signs up', def: 'office', opts: ['office', 'owner1', 'owner2', 'owners', 'crm'], area: 'Subs' },
  { id: 'sub_bid', group: 'One job', label: 'Sub bid / material quote on a job', def: 'job', opts: JOB_OPTS, pref: 'routed', area: 'Bids' },
  { id: 'sub_question', group: 'One job', label: 'Sub question on a job', def: 'job', opts: JOB_OPTS, pref: 'routed', area: 'Bids' },
  { id: 'sub_message', group: 'One job', label: 'Sub message on a job', def: 'job', opts: JOB_OPTS, pref: 'routed', area: 'Subs' },
  { id: 'plan_pickup', group: 'One job', label: 'Plans / addenda picked up, ready to post', def: 'job', opts: JOB_OPTS, pref: 'routed', area: 'Bids' },
  { id: 'warranty', group: 'One job', label: 'Warranty / maintenance issue from a customer', def: 'job', opts: JOB_OPTS, pref: 'routed', area: 'Warranty' },
  { id: 'portal_message', group: 'One job', label: 'Customer portal: documents / items sent in', def: 'job', opts: JOB_OPTS, pref: 'routed', area: 'Portal' },
  { id: 'selection', group: 'One job', label: 'Customer selections', def: 'job', opts: JOB_OPTS, pref: 'routed', area: 'Portal' },
  { id: 'signature', group: 'One job', label: 'Customer signed (contract / change order)', def: 'job', opts: JOB_OPTS, pref: 'routed', area: 'Portal' },
  { id: 'hiring_resume', group: 'Office', label: 'Job application / résumé e-mailed in (in the CRM only — 🔔 For you, never e-mail)', def: 'owner2', opts: ['office', 'owner1', 'owner2', 'owners', 'crm'], area: 'Hiring' },   /* patch RESUMES */
  { id: 'planroom', group: 'Office', label: 'Plan room needs a login fixed / a new plan room asked for', def: 'office', opts: ['office', 'owner1', 'owner2', 'owners', 'crm'], area: 'Bids' },
  { id: 'report_owner_weekly', group: 'Reports', label: 'Friday owner update', def: 'owner1', opts: REPORT_OPTS, area: 'Reports' },
  { id: 'report_scheduled', group: 'Reports', label: 'Scheduled reports (daily / weekly scorecard)', def: 'owner1', opts: REPORT_OPTS, area: 'Reports' },
  { id: 'report_health', group: 'Reports', label: 'CRM health (monthly)', def: 'owner1', opts: REPORT_OPTS, area: 'Reports' },
  { id: 'report_price_index', group: 'Reports', label: 'Material price index (monthly)', def: 'owner1', opts: REPORT_OPTS, area: 'Reports' },
  { id: 'report_marketing', group: 'Reports', label: 'Marketing reports', def: 'owner1', opts: REPORT_OPTS, area: 'Marketing' },
  { id: 'emergency', group: 'Owners', label: 'Emergencies (water / fire / mold leads, urgent customer issues)', def: 'keep', opts: ['keep'], fixed: true, pref: 'emerg', area: 'Leads' },
  { id: 'approval_owner', group: 'Owners', label: 'Approvals waiting on an Owner', def: 'digest', opts: ['digest', 'crm'], pref: 'approvals', area: 'Approvals' },
  /* patch PLANSCAN: the weekly 🏛 planning-commission scan — ONE notice per run, in the CRM only (🔔 For you), never e-mail / text */
  { id: 'planning_scan', group: 'Leads', label: 'Weekly planning-commission scan: new projects (🔔 in the CRM only)', def: 'estimators', opts: ['estimators', 'office', 'crm'], area: 'Leads', crmOnly: true },
  /* patch ASSIGNNOTE (owner 12/10: "when we get assigned to jobs we get notified in crm and text if during work hours"): the person made the
     PM / estimator of a bid portal job, a CRM job or a lead — 🔔 For you every time; a text only in work hours (staffquiet.js: employees
     6 PM–7 AM, Owners 9 PM–7 AM, weekends), never held; never e-mail (_lib/jobassign.js). "In the CRM only" = the 🔔 notice, no text. */
  { id: 'job_assigned', group: 'Team', label: 'You were assigned as PM / estimator on a job (🔔 in the CRM every time; a text only in work hours; never e-mail)', def: 'assignee', opts: ['assignee', 'crm'], area: 'Bids', crmOnly: true },
  /* patch ADMINPOST (owner 12/10: "if admin post a job in portal it is auto priority 10 and notified to estimator"): an Owner / admin /
     executive (by role) put a job on the bid portal — the job's estimator (none on it: nobody — the job is open to all, owner 12/10) gets 🔔 For you
     every time and a text only in work hours (staffquiet.js); never e-mail, never a sub or a customer (_lib/adminpost.js).
     "In the CRM only" = the 🔔 notice, no text. */
  { id: 'admin_post', group: 'Team', label: 'An Owner / admin put a job on the bid portal (priority 10) — its estimator (🔔 in the CRM every time; a text only in work hours; never e-mail)', def: 'estimator', opts: ['estimator', 'crm'], area: 'Bids', crmOnly: true },
  /* patch PREBID (owner: "if there's mandatory pre bid meetings make sure that's an alert we see — admins, estimator or PM on the job"): a
     pre-bid / site walk meeting found on a lead / bid job — the admins (by role) + its estimator / PM get 🔔 For you; a MANDATORY one also a
     text in work hours (staffquiet.js) and reminders the work day before (8 AM) and 7 AM that day; never e-mail, never a sub or a customer
     (_lib/prebid.js). "In the CRM only" = the 🔔 notices (and the To-Do), no texts. */
  { id: 'prebid', group: 'Team', label: 'Pre-bid meeting on a bid — admins + its estimator / PM (🔔 in the CRM; a MANDATORY one also a text in work hours + reminders the work day before and 7 AM that day; never e-mail)', def: 'team', opts: ['team', 'crm'], area: 'Bids', crmOnly: true },
  /* patch PWROUTE (owner 12/16: "the CRM errors go to Nick just send them to me only"): a failure a sub / customer hit on the portals
     (portalwatch.js) — Owner 1 by default; 🔔 in the CRM + the phone push by quiet hours, only for the people picked here */
  { id: 'portal_problem', group: 'Owners', label: 'Portal / bid site errors a sub or customer hit (🔔 in the CRM + phone push)', def: 'owner1', opts: ['owner1', 'owner2', 'owners', 'office', 'crm'], area: 'Portal' },
  /* patch LOCALSAFE (owner 12/17: "I get an alert if it isn't saving to cloud"): a device with changes the cloud refused / could not take for
     30 minutes, "✅ caught up" when they went, and the nightly list cross-check — the Owners by default; 🔔 in the CRM + push by quiet hours */
  { id: 'sync_problem', group: 'Owners', label: 'Changes a device could not save to the cloud, and lists where the cloud has fewer records than the team’s devices (🔔 in the CRM + phone push)', def: 'owners', opts: ['owners', 'owner1', 'owner2', 'office', 'crm'], area: 'Admin' },
  { id: 'big_money', group: 'Owners', label: 'Big money: sub / supplier invoice, change order or payment at or above the amount below', def: 'owners', opts: ['owners', 'owner1', 'owner2', 'office', 'crm'], area: 'Billing' }
];
const BY_ID = {}; KINDS.forEach(k => { BY_ID[k.id] = k; });
function kindOf(id){ return BY_ID[s(id)] || null; }
/* who may be named as a reader of a mailbox (role slots) */
const SLOTS = ['office', 'owner1', 'owner2'];
const READERS_DEFAULT = { office: ['owner1'], owner2: ['owner1'] };   /* owner 12/9: the office and Owner 2's mailboxes are read on Owner 1's phone */

/* the saved setting → a clean one (unknown kinds / targets dropped; a fixed kind never changes) */
function clean(v){
  v = obj(v); const t = obj(v.targets), out = { targets: {}, bigMoney: BIG_DEFAULT, readers: {}, prebidMin: PREBID_MIN_DEFAULT };
  KINDS.forEach(k => { const x = s(t[k.id]); if (!k.fixed && x && k.opts.indexOf(x) >= 0 && x !== k.def) out.targets[k.id] = x; });
  const b = num(v.bigMoney); if (v.bigMoney != null && s(v.bigMoney) !== '' && b >= 0 && b <= 10000000) out.bigMoney = Math.round(b);
  const pm = Math.round(num(v.prebidMin)); if (v.prebidMin != null && s(v.prebidMin) !== '' && pm >= 1 && pm <= 10) out.prebidMin = pm;   /* patch OWNERANS */
  const r = 'readers' in v ? obj(v.readers) : READERS_DEFAULT;
  SLOTS.forEach(m => { const l = arr(r[m]).map(s).filter((x, i, a) => SLOTS.indexOf(x) >= 0 && x !== m && a.indexOf(x) === i); if (l.length) out.readers[m] = l; });
  if (v.by) out.by = low(v.by); if (v.at) out.at = s(v.at);
  return out;
}
function targetOf(kind, settings){ const k = kindOf(kind); if (!k) return 'keep'; if (k.fixed) return k.def; const t = s(clean(settings).targets[k.id]); return t || k.def; }

/* the Email Center book (aliases → mailbox, group / role mailboxes) — the same rules as bidnotify.js */
function book(center){ try { return require('./bidnotify.js').book(center, [OFFICE_BOX]); } catch (e) { return { alias: {}, shared: {} }; } }
function canon(e, bk){ try { return require('./bidnotify.js').canon(e, bk); } catch (er) { return okEmail(e) ? low(e) : ''; } }

/* Owner slots: OWNER_EMAILS (a Netlify setting: its 1st = Owner 1, 2nd = Owner 2), else gc_owner_roles by role (owners.js) */
function envOwners(){ return s(process.env.OWNER_EMAILS).split(',').map(low).filter(okEmail); }
function slotEmail(owners, n){
  const e = envOwners(); if (e.length) return e[n - 1] || '';
  const h = arr(owners).find(x => x && +x.slot === n); return h && okEmail(h.email) ? low(h.email) : '';
}
function officeOf(ctx){ const l = arr(ctx && ctx.office).map(low).filter(okEmail); return l.length ? l : [OFFICE_BOX]; }

/* route(kind, ctx) → { kind, target, label, to: [emails], push: [emails], why, dropped: [{ email, why }] }  (pure)
   ctx = { settings, owners: [{ slot, email }], office: [emails], job: [emails of the job's PM / estimator], keep: [today's list],
           amount (big money), center (Email Center settings) } */
function route(kind, ctx){
  ctx = ctx || {}; const k = kindOf(kind), set = clean(ctx.settings), dropped = [];
  let target = targetOf(kind, set), why = '';
  if (k && k.id === 'big_money' && ctx.amount != null && num(ctx.amount) < set.bigMoney) { target = 'crm'; why = 'under the big-money amount ($' + set.bigMoney.toLocaleString('en-US') + ')'; }
  let list = [], via = target;
  const o1 = slotEmail(ctx.owners, 1), o2 = slotEmail(ctx.owners, 2);
  if (target === 'office') list = officeOf(ctx);
  else if (target === 'job') { list = arr(ctx.job).map(low).filter(okEmail); if (!list.length) { list = officeOf(ctx); via = 'office'; why = why || 'nobody on the job — the office'; } }
  else if (target === 'owner1' || target === 'owner2') { const e = target === 'owner1' ? o1 : o2; if (e) list = [e]; else { list = officeOf(ctx); via = 'office'; why = (target === 'owner1' ? 'Owner 1' : 'Owner 2') + ' is not set — the office'; } }
  else if (target === 'owners') { list = [o1, o2].filter(Boolean); if (!list.length) { list = officeOf(ctx); via = 'office'; why = 'Owner 1 / Owner 2 are not set — the office'; } }
  else if (target === 'keep') list = arr(ctx.keep).map(low).filter(okEmail);
  else if (target === 'estimators') { list = arr(ctx.estimators).map(low).filter(okEmail); if (!list.length) { list = arr(ctx.admins).map(low).filter(okEmail); via = 'admins'; why = 'no estimator — the admins'; } }   /* patch PLANSCAN */
  else if (target === 'assignee') list = arr(ctx.assignee).map(low).filter(okEmail);   /* patch ASSIGNNOTE: the person assigned (in the CRM + their text — never e-mail) */
  else if (target === 'team') list = arr(ctx.admins).concat(arr(ctx.estimator), arr(ctx.pm)).map(low).filter(okEmail);   /* patch PREBID: admins + the job's estimator / PM */
  else if (target === 'estimator') { list = arr(ctx.estimator).map(low).filter(okEmail); if (!list.length) why = 'no estimator on the job — nobody (open to all)'; }   /* patch ADMINPOST */
  else list = [];   /* crm / digest: nobody now */
  const to = target === 'keep' ? collapse(list, ctx, { readers: {} }, dropped) : collapse(list, ctx, set, dropped);   /* emergencies: as today */
  /* a push goes to the person's own devices (a mailbox read on someone's phone is not their push): everyone routed, once each */
  const push = collapse(list, ctx, { readers: {} }, []);
  if (k && k.crmOnly) return { kind: s(kind), target, via, label: via === 'admins' ? 'Admins — in the CRM only' : (TARGETS[via] || via), to: [], push: [], crm: to, why, dropped, bigMoney: set.bigMoney };   /* patch PLANSCAN: never e-mail / push — who sees it in 🔔 For you */
  return { kind: s(kind), target, via, label: TARGETS[via] || via, to, push, why, dropped, bigMoney: set.bigMoney };
}
/* one copy per mailbox: aliases / +tags / in. copies collapse; the reader of a mailbox on the same alert is dropped (decision 5) */
function collapse(list, ctx, set, dropped){
  ctx = ctx || {}; set = set || clean(ctx.settings); dropped = dropped || [];
  const bk = book(ctx.center), seen = {}, out = [];
  arr(list).forEach(e => { const c = canon(e, bk); if (!c) return; if (seen[c]) { dropped.push({ email: c, why: 'same mailbox' }); return; } seen[c] = 1; out.push(c); });
  const slotAddr = { office: canon(officeOf(ctx)[0], bk), owner1: canon(slotEmail(ctx.owners, 1), bk), owner2: canon(slotEmail(ctx.owners, 2), bk) };
  const drop = {};
  Object.keys(set.readers).forEach(m => { const box = slotAddr[m]; if (!box || out.indexOf(box) < 0 || drop[box]) return;
    set.readers[m].forEach(r => { const p = slotAddr[r]; if (p && p !== box && out.indexOf(p) >= 0) drop[p] = m; }); });
  return out.filter(e => { if (drop[e]) { dropped.push({ email: e, why: 'reads the ' + drop[e] + ' mailbox' }); return false; } return true; });
}

/* ── the I/O (tests swap _D) ── */
const _D = {
  kvGet: k => require('./smsalert.js')._D.kvGet(k),
  kvCas: (k, f) => require('./smsalert.js')._D.kvCas(k, f),
  owners: async () => { try { return arr(await require('./smsalert.js').loadOwners()); } catch (e) { return []; } },
  center: async () => { try { const M = require('./mailcenter.js'); return M.settings(await require('./smsalert.js')._D.kvGet(M.SET_KEY)); } catch (e) { return null; } },
  filterMail: (list, kind, ctx) => require('./notifyprefs.js').filterMail(list, kind, ctx),
  now: () => Date.now()
};
let CACHE = null;
async function settings(force){
  if (!force && CACHE && _D.now() - CACHE.at < 60e3) return CACHE.v;
  let v = null; try { v = await _D.kvGet(KEY); } catch (e) { v = null; }
  const c = clean(v); CACHE = { at: _D.now(), v: c }; return c;
}
async function save(v, by){
  const c = clean(Object.assign({}, obj(v), { by: low(by), at: new Date(_D.now()).toISOString() }));
  await _D.kvCas(KEY, () => c); CACHE = { at: _D.now(), v: c }; return c;
}
/* routeNow(kind, ctx) — route() with the saved setting, the Owner slots and the Email Center loaded; the person's own 🔔 e-mail switch
   (notifyprefs filterMail, for the kinds that have one) is honoured for staff people (never the office mailbox) */
async function routeNow(kind, ctx){
  ctx = Object.assign({}, ctx || {});
  if (!ctx.settings) ctx.settings = await settings();
  if (!ctx.owners) ctx.owners = await _D.owners();
  if (ctx.center === undefined) { try { ctx.center = await _D.center(); } catch (e) { ctx.center = null; } }
  const r = route(kind, ctx), k = kindOf(kind);
  if (k && k.pref && r.to.length && !ctx.noPrefs) {
    const boxes = officeOf(ctx).map(low), people = r.to.filter(e => boxes.indexOf(e) < 0);   /* a role mailbox is not a person: never filtered */
    try { const f = people.length ? await _D.filterMail(people, k.pref, { theirs: people, always: boxes }) : null; if (f && Array.isArray(f.keep)) { const keep = f.keep.map(low); arr(f.dropped).forEach(e => r.dropped.push({ email: low(e), why: 'their own 🔔 e-mail switch is off' })); r.to = r.to.filter(e => boxes.indexOf(e) >= 0 || keep.indexOf(e) >= 0); } } catch (e) {}
  }
  return r;
}
/* one notice per event: claim `key` in the ledger (service-only kv "gc_notify_told", 60 days, ≤ 3000) → true the first time only */
async function once(key, now){
  key = s(key); if (!key) return true;
  now = now != null ? now : _D.now(); const at = new Date(now).toISOString(), cut = now - 60 * 864e5;
  let mine = false;
  try {
    await _D.kvCas(TOLD, v => { const st = obj(v), l = obj(st.keys); Object.keys(l).forEach(x => { if ((Date.parse(l[x]) || 0) < cut) delete l[x]; });
      if (l[key]) return undefined; l[key] = at; const ks = Object.keys(l); if (ks.length > 3000) ks.sort((a, b) => (Date.parse(l[a]) || 0) - (Date.parse(l[b]) || 0)).slice(0, ks.length - 3000).forEach(x => { delete l[x]; });
      st.keys = l; mine = true; return st; });
  } catch (e) { return true; }   /* the ledger cannot be read: still tell (a missed alert is worse than a second one) */
  return mine;
}
/* big money: is this amount at or above the threshold? */
async function isBig(amount){ const set = await settings(); return num(amount) >= set.bigMoney; }
/* the settings page's view: each kind, its target now (by role), the options */
function view(set, owners){
  set = clean(set);
  return { kinds: KINDS.map(k => ({ id: k.id, group: k.group, label: k.label, def: k.def, target: targetOf(k.id, set), fixed: !!k.fixed,
    opts: k.opts.map(o => ({ id: o, label: TARGETS[o] })) })), bigMoney: set.bigMoney, bigDefault: BIG_DEFAULT, prebidMin: set.prebidMin, prebidMinDefault: PREBID_MIN_DEFAULT, readers: set.readers,
    slots: { owner1: !!slotEmail(owners, 1), owner2: !!slotEmail(owners, 2) }, targets: TARGETS, at: set.at || '' };   /* never an address */
}
/* patch OWNERANS: the saved pre-bid alert priority floor (1–10, default 10) */
async function prebidMin(){ try { return (await settings()).prebidMin || PREBID_MIN_DEFAULT; } catch (e) { return PREBID_MIN_DEFAULT; } }
function _reset(){ CACHE = null; }
module.exports = { KEY, TOLD, OFFICE_BOX, BIG_DEFAULT, PREBID_MIN_DEFAULT, prebidMin, TARGETS, KINDS, READERS_DEFAULT, kindOf, clean, targetOf, route, collapse, routeNow, settings, save, once, isBig, view, slotEmail, _D, _reset };
