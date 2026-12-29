/* netlify/functions/_lib/apprinbox.js — patch APPRINBOX: ONE Approvals inbox for every role (owner 12/13: "Everything automated;
   people only review and approve").

   THE FEED (server side, nothing depends on an open browser). Every approval is one standard CARD:
     { key, src, kind, title, sub, job, risk: low|medium|high, riskWhy, audience, roles, onApprove, where, link, open, act, preselect,
       createdAt, waitH, amount (staff only) }
   built from what already exists — each original list keeps its own screen and its own store; the inbox is a view + action router:
     ap2:   ✅ Approvals (gc_kv gc_approval_queue, ~90 kinds)          → Approve / Don't send / Hold right here (portal.js approvalAction)
     sub:   sub invoices (gc_sub_approvals)                           → opens the sub-invoice screen (High: money out)
     exp:   job expenses (gc_expense_approvals)                       → opens the expense screen (High)
     pay:   payroll runs (payrollRuns)                                → opens Payroll (High, owner-only)
     f941:  Form 941 (gc_payroll_approvals)                           → opens it (High)
     td: inv: bp: to: mat:  the approvals the CRM page computes (contract overrides, checks to sign, COs, cost reviews, invoice sign-off …):
            any signed-in page REPORTS them (op report) and they are KEPT here as cards (src 'page') until done — the phone pings and the
            inbox no longer need an admin's page to be open at that moment
     hold:  lead hold-then-assign (gc_kv leads, hold.state 'held')    → opens the lead (Medium)
     cc:    CompanyCam "link these photo projects" (gc_cc_review)      → opens GrayCo Photos (Low)
     money: money-intake / QuickBooks rows waiting (gc_pending_money)  → opens the money review (High for bills, else Medium)
     card:  ANY server code: addCard() below (gc_kv gc_appr_cards)      → Approve / Reject here; the owner's code reads the decision
   Who sees what: by ROLE, never by name — auto-digest.collect / apprping.gather (the existing routing: the job's PM, the admins, the
   office for customer kinds, notify preferences, 🏖 Away cover) + the card's roles. Crew and subs only see cards addressed to them
   (card.emails), and never an amount.

   ── For server code (e.g. the browser-only automations moving to server jobs): ONE helper ──
     const IB = require('./_lib/apprinbox.js');
     await IB.addCard({
       key: 'po:JOB123:abc',               // stable id — adding the same key again only refreshes it (never a second card)
       kind: 'supplier_po',                // drives the risk (apprrisk.js); risk: 'high' may RAISE it, never lower it
       title: 'PO to ABC Supply — Smith roof', sub: 'Smith · 123 Main', jobId: 'JOB123',
       roles: ['pm'], pmEmail: '...',       // admin | office | pm | apm | estsup | marketing | crew | sub ; pmEmail narrows a pm card to that job's PM
       emails: [],                         // optional: exactly these people (crew / sub "own items")
       onApprove: 'E-mails the PO to the supplier', link: '#job=JOB123', amount: 1234.5,
       handler: 'fa-orders.js'             // optional: _lib/<file> exporting onInboxDecision(card, decision, who) — runs on approve / reject
     });
     const st = await IB.cardStatus('po:JOB123:abc');   // 'waiting' | 'approved' | 'rejected' | 'held' | '' (a job can poll this instead)
     await IB.resolveCard('po:JOB123:abc', 'done', 'why')  // the work was done elsewhere: drop it from the inbox (archived, never purged)
   ── Opt-in auto-approve rules (gc_kv gc_appr_rules; off by default) ──
     { paused, rules: { <kind>: { on, cap (per day), waitH, customerOk, paused, by, at } } } — an admin turns one on per kind; never a
     High kind; a customer-facing kind needs customerOk (an extra tick); ⏸ data-entry mode holds them; every one is logged
     (gc_appr_rules_log + the approvals audit). Run by approval-escalate.js (the existing 15-minute sweep — no new timer). */
'use strict';
const A = require('./auto-common.js');
const { s, low, clip, staffEmail } = A;
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }   /* keeps strings (roles, e-mails) — auto-common's arr keeps objects only */
const R = require('./apprrisk.js');
const CARDS = 'gc_appr_cards', RULES = 'gc_appr_rules', RLOG = 'gc_appr_rules_log';
const ROLES = ['admin', 'office', 'pm', 'apm', 'estsup', 'marketing', 'crew', 'sub'];
const PAGE_PREFIX = /^(f941:|td:|pay:|inv:|bp:|to:|mat:)/;
const PAGE_STALE_MS = 7 * 864e5, KEEP_DONE_MS = 30 * 864e5;
function C(){ return A.core(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function list(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
/* tests swap these */
const D = {
  now: function(){ return Date.now(); },
  gather: function(now){ return require('./apprping.js').gather(now); },
  kvRead: function(keys){ return C().kvRead(keys); },
  kvListRead: function(k){ return C().kvListRead(k); },
  kvListUpdate: function(k, f){ return C().kvListUpdate(k, f); },
  kvSet: async function(key, value){
    const r = await fetch(C().sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: C().H({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ key: key, value: JSON.stringify(value), updated_at: new Date().toISOString() }) });
    if (!r || !r.ok) throw new Error('gc_kv write ' + (r && r.status));
  },
  money: async function(){
    const r = await fetch(C().sbUrl() + '/rest/v1/gc_pending_money?select=id,source,type,record,created_at&order=created_at.desc&limit=100', { headers: C().H() });
    if (!r || !r.ok) return [];
    const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) ? rows : [];
  },
  approval: async function(body, who, see){ const P = require('../portal.js')._core; const a = await P.approvalAction(body, who, see); try { await P.apprAfter(body, a); } catch (e) {} return a; },
  ruleSend: function(id, ro){ return C().ruleSendOne(id, ro); },
  paused: async function(){ try { return !!(await C().autoPaused()); } catch (e) { return true; } },
  audit: function(rec){ return require('./apprping.js').audit(rec); }
};

function SEE(){ return require('./apprsee.js'); }   /* patch APPRSAFE */
async function rolesDoc(){ try { return ((await D.kvRead(['gc_roles'])) || {}).gc_roles; } catch (e) { return undefined; } }   /* a role an admin made works like its base role */
/* ── the viewer's role (by role text, never by name) ── */
function roleOf(who, user){
  if (who && who.admin) return 'admin';
  let t = [s(user && user.role), s(user && user.title), s(who && who.role)].join(' ');
  try { t = require('./apmrole.js').gateText(require('./roles.js').gateText(t)); } catch (e) {}
  if (/^admin$|owner/i.test(s(user && user.role)) || /^admin$/i.test(s(who && who.role))) return 'admin';
  if (/office|account|bookkeep/i.test(t)) return 'office';
  try { if (require('./apmrole.js').isApmRole(t)) return 'apm'; } catch (e) {}
  if (/project\s*manager|(^|[^a-z])pm([^a-z]|$)/i.test(t)) return 'pm';
  if (/estimat|super/i.test(t)) return 'estsup';
  if (/market/i.test(t)) return 'marketing';
  if (/(^|[^a-z])sub(contractor)?([^a-z]|$)/i.test(t)) return 'sub';
  return 'crew';
}
function staffRole(r){ return r !== 'crew' && r !== 'sub'; }

/* ── words: what happens on approve, where the real document is ── */
const ON = {
  ap2: 'Sends it exactly as shown (e-mail, text or portal post) — or "Don\'t send" records it without sending',
  sub: 'Approves the sub invoice for the Wednesday pay list',
  exp: 'Posts the expense to the job\'s costs',
  pay: 'Approves the payroll run for ADP',
  f941: 'Approves Form 941 for filing',
  td: 'Opens the item on the To-Do where it is approved',
  inv: 'Signs off the invoice so it can be sent',
  bp: 'Opens the bid-package approval', to: 'Opens the approval', mat: 'Opens the materials order',
  hold: 'Assigns the lead to the suggested person now (otherwise it goes to them at 5:00 PM)',
  cc: 'Links the photo project to the job (GrayCo Photos)',
  money: 'Accepts the money record onto the job',
  card: 'Approves it'
};
const WHERE = { ap2: '✅ Approvals', sub: 'Sub invoices', exp: 'Expense approvals', pay: 'Payroll', f941: 'Payroll → Form 941', td: 'To-Do', inv: 'Invoices to sign off',
  bp: 'Bids', to: 'To-Do', mat: 'Materials', hold: 'Leads → hold', cc: 'GrayCo Photos → Link these photo projects', money: 'Money review', card: 'Approvals inbox' };
const OPEN = { sub: '_gcOpenSubApprovals', exp: '_gcOpenExpenseApprovals', pay: '_gcOpenPayrollTab', inv: '_gcOpenInvoiceApprovals', hold: '_gcOpenLead', money: '_gcOpenBankImport' };
function srcOf(key){ const m = /^([a-z0-9]+):/.exec(s(key)); return m ? m[1] : 'x'; }
function onApproveOf(src, raw){
  const k = low(raw && raw.kind);
  if (src === 'ap2') {
    if (raw && raw.channel === 'portal' || k === 'portal_publish') return 'Posts it in the customer\'s portal';
    if (/^(lead_assign|assign_)/.test(k)) return 'Assigns the lead';
    if (raw && raw.meta && raw.meta.autoCard === 'customer_welcome') return 'Sends the welcome / appointment notice to this new customer';
    if (raw && raw.meta && raw.meta.autoCard === 'lead_good_text') return 'Texts the lead that a project manager will reach out';
    return ON.ap2;
  }
  return ON[src] || 'Opens it where it is approved';
}
function noMoney(t){ return s(t).replace(/\$\s?[\d,]+(\.\d+)?/g, '$—'); }

/* one feed item (from apprping.gather / the extra sources) → the standard card */
function toCard(it, now, viewerRole){
  const key = s(it.key).replace(/#\d+$/, ''), src = srcOf(key), raw = it.raw || {};
  const rk = R.riskOf(Object.assign({}, raw, { kind: raw.kind || src, title: it.title, risk: it.risk || raw.risk }));
  const made = Date.parse(s(raw.createdAt || it.createdAt)) || (+raw.createdAt > 1e11 ? +raw.createdAt : 0);
  const server = src === 'ap2' || src === 'card';
  const staff = staffRole(viewerRole);
  const c = { key: key, src: src, kind: s(raw.kind) || src, title: staff ? clip(it.title, 160) : noMoney(clip(it.title, 160)), sub: staff ? clip(it.sub, 120) : noMoney(clip(it.sub, 120)),
    risk: rk.level, riskWhy: rk.why, audience: R.audience(raw.kind ? raw : { kind: src }), onApprove: s(it.onApprove) || onApproveOf(src, raw), where: s(it.where) || WHERE[src] || '',
    link: s(it.hashLink) || ('#apx=' + encodeURIComponent(key)), open: it.open || (OPEN[src] ? { fn: OPEN[src], arg: s(it.openArg) || undefined } : null),
    act: server ? 'server' : 'open', createdAt: made ? new Date(made).toISOString() : '', waitH: made ? Math.max(0, Math.round((now - made) / 36e5)) : null,
    preselect: R.preselect(raw) && rk.level === 'low', stale: !!it.stale, coverFor: s(it.coverFor) };
  const pid = s(it.pid || raw.jobId || raw.pid); if (pid) c.pid = pid;   /* patch EXPJOB: "only this job" goes by the job itself */
  c.batchable = server && rk.level === 'low' && c.audience === 'internal';   /* a message to a customer or a sub is approved one at a time (owner 12/22: never mass e-mail or text anyone) */
  if (staff && it.amt > 0) c.amount = Math.round(it.amt * 100) / 100;
  if (raw.onHold) c.held = true;
  /* patch CARDSRC: "Made by" (who / what made the item and the card) and hold words — a card on hold is never in "Approve all" */
  try { const CS = require('../../../cardsrc-core.js');
    if (src === 'ap2' || raw.madeBy || raw.meta) c.madeBy = CS.madeBy(null, raw).text;
    const hd = src === 'ap2' ? CS.holdFor(null, raw) : null;
    if (hd) { c.hold = { active: hd.active, type: hd.type, reason: hd.reason, needsPerson: hd.needsPerson, released: hd.released, until: hd.until }; if (hd.active) c.batchable = false; }
  } catch (e) {}
  if (c.kind === 'notices' && raw.meta && raw.meta.notice) { const m = raw.meta; c.notice = { text: clip(m.text, 1400), by: clip(m.by, 60), at: s(m.at), photo: /^https:\/\//.test(s(m.photo)) ? s(m.photo) : '' }; }   /* patch COMPNOTICE: 📣 a company notice — the words, ✓ Got it */
  if (c.kind === 'lead_nudge' && raw.meta && staff) { const m = raw.meta; c.nudge = { leadId: s(m.leadId), lead: clip(m.lead, 60), phone: s(m.phone).replace(/\D/g, '').slice(0, 11), note: clip(m.note, 120), by: clip(m.by, 60), age: clip(m.age, 20) }; }   /* NUDGEPM: 📞 Call / ✓ Mark contacted on the card */
  if (c.kind === 'lsa_unassigned' && raw.meta && staff) { const m = raw.meta; c.lsa24 = { leadId: s(m.leadId), inboxId: s(m.inboxId), code: s(m.code), when: clip(m.when, 40), job: clip(m.job, 60), city: clip(m.city, 40), phone: s(m.phone).replace(/\D/g, '').slice(0, 11), noPhone: !!m.noPhone, recs: (Array.isArray(m.recs) ? m.recs : []).slice(0, 5), google: s(m.google), link: s(m.link), older: +m.older || 0 }; c.batchable = false; }   /* LSASENDNOPH: ▶ Hear the call / 📤 Send to / 👍 / 👎 on the card */
  return c;
}

/* ── generic cards (gc_kv gc_appr_cards) ── */
function cleanCard(c, now){
  c = c && typeof c === 'object' ? c : {};
  const key = clip(c.key, 160).replace(/[^A-Za-z0-9_.:|@-]/g, '');
  if (!key) return null;
  const roles = arr(c.roles).map(low).filter(function(r){ return ROLES.indexOf(r) >= 0; });
  const emails = (Array.isArray(c.emails) ? c.emails : []).map(low).filter(staffEmail).slice(0, 20);
  const skip = (Array.isArray(c.skip) ? c.skip : []).map(low).filter(staffEmail).slice(0, 5);   /* patch OWNERANS: people never pinged about this card (crm@: the person who forwarded it) */
  const at = new Date(now).toISOString();
  return { key: /^card:/.test(key) ? key : 'card:' + key, kind: clip(c.kind, 60).replace(/[^a-z0-9_]/gi, '').toLowerCase() || 'card', title: clip(c.title, 160) || 'Approval', sub: clip(c.sub, 120),
    jobId: clip(c.jobId, 80), roles: roles.length || emails.length ? roles : ['admin'], emails: emails, skip: skip.length ? skip : undefined, pmEmail: staffEmail(c.pmEmail) ? low(c.pmEmail) : '',
    onApprove: clip(c.onApprove, 200), where: clip(c.where, 80), link: /^#[A-Za-z0-9_=&%:.\-]{0,300}$/.test(s(c.link)) ? s(c.link) : '', amount: +c.amount > 0 ? +c.amount : undefined,
    risk: /^(low|medium|high)$/.test(low(c.risk)) ? low(c.risk) : undefined, meta: c.meta && typeof c.meta === 'object' ? JSON.parse(JSON.stringify(c.meta)) : undefined,
    handler: /^[a-z0-9_-]+\.js$/i.test(s(c.handler)) ? s(c.handler) : '', src: s(c.src) === 'page' ? 'page' : 'server', status: 'waiting', createdAt: at, updatedAt: at };
}
async function addCard(card){
  const now = D.now(), c = cleanCard(card, now);
  if (!c) return { ok: false, error: 'A card needs a key.' };
  const r = await D.kvListUpdate(CARDS, function(l){
    const x = l.find(function(y){ return y && y.key === c.key; });
    if (x && x.status === 'waiting') { ['title', 'sub', 'onApprove', 'amount', 'link', 'where', 'risk', 'roles', 'emails', 'skip', 'pmEmail', 'meta', 'handler'].forEach(function(k){ if (c[k] !== undefined) x[k] = c[k]; }); x.updatedAt = c.updatedAt; x.seenAt = c.updatedAt; }
    else if (x) return { list: null, result: x };   /* decided already: adding it again never re-opens it */
    else l.push(Object.assign(c, { seenAt: c.createdAt }));
    return { list: l.slice(-1500), check: function(l2){ return l2.some(function(y){ return y && y.key === c.key; }); }, result: x || c };
  });
  return r && r.ok ? { ok: true, key: c.key, card: r.result } : { ok: false, error: 'Could not save the card — try again.' };
}
async function cardStatus(key){
  const k = /^card:/.test(s(key)) ? s(key) : 'card:' + s(key);
  const cur = await D.kvListRead(CARDS); const x = cur && cur.list.find(function(y){ return y && y.key === k; });
  return x ? s(x.status) : '';
}
async function resolveCard(key, status, why, by){
  const k = /^card:/.test(s(key)) ? s(key) : 'card:' + s(key), at = new Date(D.now()).toISOString();
  const r = await D.kvListUpdate(CARDS, function(l){
    const x = l.find(function(y){ return y && y.key === k; }); if (!x || x.status !== 'waiting') return { list: null, result: x };
    x.status = s(status) || 'done'; x.doneAt = at; x.doneBy = s(by) || 'GrayCo'; x.why = clip(why, 200); x.updatedAt = at;
    return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && y.key === k; }); return !!(z && z.status === x.status); }, result: x };
  });
  return { ok: !!(r && r.ok), card: r && r.result };
}
/* LSASENDNOPH: an undo — the same card waits again (only one that was closed because the work was done elsewhere, never a decision) */
async function reopenCard(key){
  const k = /^card:/.test(s(key)) ? s(key) : 'card:' + s(key), at = new Date(D.now()).toISOString();
  const r = await D.kvListUpdate(CARDS, function(l){ const x = l.find(function(y){ return y && y.key === k; }); if (!x || x.status !== 'done') return { list: null, result: x };
    x.status = 'waiting'; x.reopenedAt = at; delete x.doneAt; delete x.doneBy; delete x.why; x.updatedAt = at; return { list: l, check: function(l2){ return l2.some(function(y){ return y && y.key === k && y.status === 'waiting'; }); }, result: x }; });
  return { ok: !!(r && r.ok) };
}
/* the CRM page's own approvals (contract overrides, checks to sign, COs, cost reviews …), reported by ANY signed-in page and KEPT */
async function report(who, items){
  const now = D.now(), at = new Date(now).toISOString(), me = low(who && who.email);
  const got = arr(items).slice(0, 150).map(function(x){ return { key: clip(x.key, 160), title: clip(x.title, 160), sub: clip(x.sub, 100), kind: clip(x.kind, 40), since: clip(x.since, 40) }; })
    .filter(function(x){ return PAGE_PREFIX.test(x.key) && !/^(pay|f941):/.test(x.key); });   /* payroll / 941 come from the server lists */
  const keys = {}; got.forEach(function(x){ keys[x.key] = x; });   /* kept under the page's own key (td:… / inv:…) so the old feed and this are one item */
  const r = await D.kvListUpdate(CARDS, function(l){
    let ch = false;
    got.forEach(function(x){
      const k = x.key, y = l.find(function(z){ return z && z.key === k; });
      if (y) { if (y.status === 'waiting') { y.seenAt = at; y.title = x.title || y.title; y.sub = x.sub; y.by = arr(y.by).concat(y.by && y.by.indexOf(me) >= 0 ? [] : [me]).slice(-10); ch = true; } return; }
      l.push({ key: k, src: 'page', kind: x.kind || 'todo', title: x.title || x.key, sub: x.sub, roles: ['admin', 'office'], emails: [], status: 'waiting', createdAt: Date.parse(x.since) ? new Date(Date.parse(x.since)).toISOString() : at, updatedAt: at, seenAt: at, by: [me] });
      ch = true;
    });
    /* gone from a page that reported it before → done there; nobody has seen it for 7 days → stale (archived, never purged) */
    l.forEach(function(y){
      if (!y || y.src !== 'page' || y.status !== 'waiting') return;
      if (!keys[y.key] && arr(y.by).indexOf(me) >= 0) { y.status = 'done'; y.doneAt = at; y.doneBy = 'the CRM page'; y.why = 'no longer on the To-Do'; ch = true; }
      else if (now - (Date.parse(y.seenAt) || 0) > PAGE_STALE_MS) { y.status = 'stale'; y.doneAt = at; ch = true; }
    });
    return ch ? { list: archiveTrim(l, now), check: function(){ return true; } } : null;
  });
  return { ok: !!(r && r.ok), n: got.length };
}
function archiveTrim(l, now){ return l.filter(function(y){ return y && (y.status === 'waiting' || now - (Date.parse(y.doneAt || y.updatedAt) || 0) < KEEP_DONE_MS); }); }   /* decisions stay in the approvals audit (archived there, never purged) */

/* ── the extra sources → feed items with who must act (auto-digest.collect adds them to each person's box, so the phone pings,
      quiet hours, Away cover and the 7 AM digest cover them too) ── */
function peopleByRole(data){
  const by = {}; ROLES.forEach(function(r){ by[r] = []; });
  arr(data && data.users).forEach(function(u){ if (!u || u.active === false || !staffEmail(u.email)) return; const r = roleOf({ admin: /^admin$/i.test(s(u.role)) || low(u.payType) === 'owner', role: '' }, u); by[r].push(low(u.email)); });
  return by;
}
function routeCard(c, by, now){
  let to = [];
  /* patch WEBEDIT: meta.alsoAfter = { at, roles } — still waiting at that time, the card goes to these roles too (e.g. the office
     after 24 hours when no admin decided); the first roles keep it */
  const later = c.meta && c.meta.alsoAfter, lt = later ? Date.parse(later.at) : NaN;
  const roles = arr(c.roles).concat(!isNaN(lt) && (now || D.now()) >= lt ? arr(later.roles).map(low).filter(function(r){ return ROLES.indexOf(r) >= 0; }) : []);
  roles.forEach(function(r){ if (r === 'pm' && c.pmEmail) to.push(c.pmEmail); else to = to.concat(by[r] || []); });
  const skip = arr(c.skip).map(low);   /* patch OWNERANS */
  return to.concat(arr(c.emails)).filter(function(e, i, a){ return e && a.indexOf(e) === i && skip.indexOf(low(e)) < 0; });
}
async function extraItems(data, now){
  const out = [], by = peopleByRole(data);
  let kv = {}; try { kv = await D.kvRead([CARDS, 'gc_cc_review', 'leads']); } catch (e) { kv = {}; }
  const nudgeDone = {}; try { const LW = require('./lead-watch.js'); list(kv.leads).forEach(function(l){ if (l && l.id && LW.contacted(l)) nudgeDone[s(l.id)] = 1; }); } catch (e) {}   /* NUDGEPM: a nudge leaves the inbox once the lead is contacted */
  const taken = {}; list(kv.leads).forEach(function(l){ if (l.id && (s(l.pm) || s(l.estimator) || /^lost$/i.test(s(l.stage)) || l.deleted === true)) taken[s(l.id)] = 1; });
  list(kv[CARDS]).forEach(function(c){
    if (c.status !== 'waiting') return;
    if (c.kind === 'lead_nudge' && nudgeDone[s(obj(c.meta).leadId)]) return;
    if (c.kind === 'lsa_unassigned' && taken[s(obj(c.meta).leadId)]) return;   /* LSASENDNOPH: somebody has it (the card itself closes at the next check) */
    out.push({ to: routeCard(c, by, now), it: { key: c.key, title: c.title, sub: c.sub, onApprove: c.onApprove, where: c.where, hashLink: c.link, amt: c.amount, risk: c.risk, raw: Object.assign({ kind: c.kind, createdAt: c.createdAt, risk: c.risk }, c.meta ? { meta: c.meta } : {}) } });
  });
  list(kv.gc_cc_review).forEach(function(x){
    if (x.kind !== 'link' && x.kind !== 'new' && x.kind !== 'pm' && x.kind !== 'contact') return;
    out.push({ to: x.kind === 'contact' && by.office.length ? by.office : by.admin.concat(by.office),   /* patch CCMINE: a missing phone number is the office's (and the PM's, on GrayCo Photos) */
      it: { key: 'cc:' + s(x.cc) + '|' + s(x.kind), title: '📸 ' + (x.kind === 'new' ? 'New photo project — make a job?' : x.kind === 'pm' ? 'Photo project — set the PM' : x.kind === 'contact' ? 'Photo project needs a customer phone' : 'Link photo project') + ': ' + clip(x.name || x.address, 80), sub: clip(x.why, 120), raw: { kind: x.kind === 'link' ? 'cc_link' : 'cc_review_' + s(x.kind), createdAt: x.first || x.at } } });
  });
  list(kv.leads).forEach(function(l){
    const h = l.hold; if (!h || h.state !== 'held' || l.deleted === true) return;
    out.push({ to: by.admin, it: { key: 'hold:' + s(l.id), title: '👤 Lead hold — ' + clip(l.name || l.client || l.address, 80) + (h.name ? ' → ' + clip(h.name, 40) : ''), sub: h.until ? 'assigns by itself at ' + clip(h.label || h.until, 40) : '', openArg: s(l.id), raw: { kind: 'lead_hold', createdAt: h.at } } });
  });
  let rows = []; try { rows = await D.money(); } catch (e) { rows = []; }
  rows.forEach(function(m){
    const rec = obj(m.record); if (rec.review && rec.review !== 'pending') return;
    const t = low(m.type), amt = +rec.amount > 0 ? +rec.amount : 0;
    out.push({ to: by.admin, it: { key: 'money:' + s(m.id), title: '💰 ' + clip(s(m.source) + ' ' + (t || 'record'), 60) + (rec.job || rec.customer ? ' — ' + clip(rec.job || rec.customer, 60) : ''), sub: rec.missing ? 'missing: ' + clip(rec.missing, 60) : '', amt: amt,
      raw: { kind: /bill|purchase|expense|refund/.test(t) ? 'money_out' : 'money_intake', createdAt: m.created_at } } });
  });
  return out;
}

/* ── the inbox for one person ── */
async function inbox(who, opts){
  opts = opts || {};
  const now = opts.now || D.now(), me = low(who.email);
  const g = await D.gather(now);
  let user = null; try { user = arr(g.data && g.data.users).find(function(u){ return u && low(u.email) === me; }) || null; } catch (e) { user = null; }
  if (!user && g.users) user = arr(g.users).find(function(u){ return u && low(u.email) === me; }) || null;
  const role = roleOf(who, user);
  const seen = {}, mine = [];
  /* patch APPRSAFE: no amount for a role that sees no money (_lib/apprsee.js; no people list = no amount) */
  const V = await SEE().viewer(who, { users: arr((g.data && g.data.users) || g.users), projects: g.data && g.data.projects, gc_roles: await rolesDoc() }), blind = !V.price && role !== 'admin';
  arr((g.all || g.box || {})[me]).forEach(function(it){ if (blind) it = SEE().line(it); const c = toCard(it, now, role); if (seen[c.key]) return; seen[c.key] = 1; mine.push(c); });
  let all = null;
  if (role === 'admin' && opts.all) {
    all = []; const s2 = {};
    Object.keys(g.all || g.box || {}).forEach(function(e){ arr((g.all || g.box)[e]).forEach(function(it){ const c = toCard(it, now, role); if (s2[c.key]) return; if (c.kind === 'notices' && !seen[c.key]) return;   /* patch COMPNOTICE: everyone's copy of a notice is not "Everything" (the history shows it once) */ s2[c.key] = 1; c.mine = !!seen[c.key]; all.push(c); }); });
  }
  const order = function(a, b){ const r = { high: 0, medium: 1, low: 2 }; return (r[a.risk] - r[b.risk]) || s(b.createdAt).localeCompare(s(a.createdAt)); };
  mine.sort(order); if (all) all.sort(order);
  const low0 = mine.filter(function(c){ return c.batchable; });
  if (blind) mine.forEach(function(c){ delete c.amount; });
  return { ok: true, role: role, roleLabel: ROLE_LABEL[role], me: me, cards: mine, all: all, counts: { total: mine.length, high: mine.filter(function(c){ return c.risk === 'high'; }).length, medium: mine.filter(function(c){ return c.risk === 'medium'; }).length, low: mine.filter(function(c){ return c.risk === 'low'; }).length, batch: low0.length }, now: new Date(now).toISOString() };
}
const ROLE_LABEL = { admin: 'Owner / Admin', office: 'Office', pm: 'Project Manager', apm: 'Assistant PM', estsup: 'Estimator / Superintendent', marketing: 'Marketing', crew: 'Crew', sub: 'Sub' };

/* ── act on one card (the router) ── */
async function act(who, body, opts){
  opts = opts || {};
  const key = s(body.key), op = s(body.op);
  if (!/^(approve|reject|hold|nosend)$/.test(op)) return { status: 400, out: { ok: false, error: 'Bad request' } };
  const ib = opts.view || await inbox(who, { all: true });
  const c = arr(ib.cards).concat(arr(ib.all)).find(function(x){ return x.key === key; });
  if (!c) return { status: 404, out: { ok: false, gone: true, error: 'That approval is done already, or it is not yours to approve.' } };
  if (opts.batch && !c.batchable) return { status: 400, out: { ok: false, error: c.risk === 'high' ? 'High risk — open it and approve it on its own.' : c.audience !== 'internal' ? 'This one goes to a customer or a sub. Approve it on its own.' : 'Only low-risk items can be approved together.' } };
  if (c.act !== 'server') return { status: 200, out: { ok: false, open: true, card: c, error: 'Open it to approve it where it lives (' + (c.where || 'its screen') + ').' } };
  if (c.src === 'ap2') {
    const id = key.slice(4), b = { op: op === 'nosend' ? 'record' : op, id: id, device: clip(body.device, 60) || 'inbox', reason: clip(body.reason, 300) || undefined };
    if (op === 'reject' && !b.reason) b.reason = 'Not approved in the Approvals inbox';
    /* patch APPRSAFE: the same rule as the ✅ Approvals door, before and after */
    let V = null; if (ib.role !== 'admin') { let d = {}; try { d = await D.kvRead(['users', 'projects', 'leads', 'gc_roles']) || {}; } catch (e) { d = {}; } V = await SEE().viewer(who, d); }
    const a = await D.approval(b, who, V);
    return { status: a.status || 200, out: Object.assign({ key: key }, V ? SEE().answer(a.out || {}, V) : a.out || {}) };
  }
  /* a generic card: record the decision; its own code runs (handler) or reads cardStatus() */
  const at = new Date(D.now()).toISOString(), by = s(who.name) || low(who.email), dec = op === 'approve' ? 'approved' : op === 'reject' ? 'rejected' : op === 'hold' ? 'held' : 'approved';
  let card = null;
  const r = await D.kvListUpdate(CARDS, function(l){
    const x = l.find(function(y){ return y && y.key === key; }); if (!x || x.status !== 'waiting') return { list: null, result: x };
    x.status = dec; x.doneAt = at; x.doneBy = by; x.doneEmail = low(who.email); x.noSend = op === 'nosend' || undefined; x.updatedAt = at; card = x;
    return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && y.key === key; }); return !!(z && z.status === dec); }, result: x };
  });
  if (!r || !r.ok) return { status: 502, out: { ok: false, error: 'Could not save it — try again.' } };
  if (!card) return { status: 200, out: { ok: true, already: true, key: key, status: s(r.result && r.result.status) } };
  try { await D.audit({ key: key, src: 'card', kind: s(card.kind), title: s(card.title), decision: dec === 'rejected' ? 'denied' : dec, by: by, email: low(who.email), role: ib.role, device: clip(body.device, 60) || 'inbox', since: s(card.createdAt) }); } catch (e) {}
  let handled = null;
  if (card.handler && dec !== 'held') { try { const h = require('./' + card.handler); if (h && typeof h.onInboxDecision === 'function') handled = await h.onInboxDecision(card, dec, who); } catch (e) { handled = { ok: false, error: clip(e && e.message, 120) }; } }
  return { status: 200, out: { ok: true, key: key, status: dec, handled: handled } };
}
/* batch: preview first (the summary), then confirm — only Low risk, each approved under the person's own name */
async function batch(who, body){
  const view = await inbox(who, { all: true });
  const pool = arr(view.cards).concat(arr(view.all)).filter(function(c, i, a){ return a.findIndex(function(z){ return z.key === c.key; }) === i; });
  const want = Array.isArray(body.keys) ? body.keys.map(s) : pool.filter(function(c){ return c.batchable; }).map(function(c){ return c.key; });
  const picked = want.map(function(k){ return pool.find(function(c){ return c.key === k; }); }).filter(Boolean);
  const refused = picked.filter(function(c){ return !c.batchable; }).map(function(c){ return { key: c.key, title: c.title, risk: c.risk, why: c.risk === 'high' ? 'High risk — open it on its own' : c.audience !== 'internal' ? 'goes to a customer or a sub: one at a time' : c.act !== 'server' ? 'opens in its own screen' : 'not low risk' }; });
  const ok = picked.filter(function(c){ return c.batchable; });
  if (body.confirm !== true) return { status: 200, out: { ok: true, preview: true, items: ok.map(function(c){ return { key: c.key, title: c.title, sub: c.sub, onApprove: c.onApprove }; }), refused: refused } };
  const done = [], failed = [];
  for (const c of ok.slice(0, 60)) {
    const a = await act(who, { key: c.key, op: 'approve', device: body.device }, { batch: true, view: view });
    (a.out && a.out.ok ? done : failed).push({ key: c.key, title: c.title, error: a.out && a.out.error || '' });
  }
  return { status: 200, out: { ok: true, approved: done.length, done: done, failed: failed, refused: refused } };
}

/* ── opt-in auto-approve rules ── */
function rulesOf(v){
  v = obj(v); const out = { paused: v.paused === true, rules: {}, updatedBy: s(v.updatedBy), updatedAt: s(v.updatedAt) };
  Object.keys(obj(v.rules)).forEach(function(k){ const r = obj(v.rules[k]), kind = low(k).replace(/[^a-z0-9_]/g, ''); if (!kind) return;
    const cap = Math.round(+r.cap), w = +r.waitH;
    out.rules[kind] = { on: r.on === true, paused: r.paused === true, cap: cap >= 1 && cap <= 200 ? cap : 10, waitH: isFinite(w) && w >= 0 && w <= 168 ? w : 1, customerOk: r.customerOk === true, by: s(r.by), at: s(r.at) }; });
  return out;
}
const POST_WHY = 'A marketing post always waits for an Admin or the Marketing Manager.';   /* patch MKTEITHER */
function postKind(k){ return require('./mktpost.js').isPost(low(k)); }
function ruleProblem(kind, r){
  if (postKind(kind)) return POST_WHY;
  const rk = R.riskOf({ kind: kind });
  if (rk.level === 'high') return 'High-risk kinds (' + rk.why + ') are never auto-approved.';
  if (r.on && R.audience({ kind: kind }) === 'customer' && r.customerOk !== true) return 'This goes to customers — tick "Yes, send these to customers without a person" to turn it on.';
  return '';
}
async function rulesGet(){ let v = {}; try { v = (await D.kvRead([RULES]))[RULES]; } catch (e) {} return rulesOf(v); }
async function rulesSet(who, body){
  if (!who.admin) return { status: 403, out: { ok: false, error: 'Only an Owner / Admin can change auto-approve rules.' } };
  const cur = await rulesGet(), at = new Date(D.now()).toISOString(), by = s(who.name) || low(who.email);
  if (body.paused != null) cur.paused = body.paused === true;
  const kind = low(body.kind).replace(/[^a-z0-9_]/g, '');
  if (kind) {
    const was = cur.rules[kind] || { on: false, paused: false, cap: 10, waitH: 1, customerOk: false };
    const r = Object.assign({}, was);
    if (body.on != null) r.on = body.on === true;
    if (body.rulePaused != null) r.paused = body.rulePaused === true;
    if (body.cap != null) { const c = Math.round(+body.cap); if (!(c >= 1 && c <= 200)) return { status: 400, out: { ok: false, error: 'Daily cap: a number from 1 to 200.' } }; r.cap = c; }
    if (body.waitH != null) { const w = +body.waitH; if (!(w >= 0 && w <= 168)) return { status: 400, out: { ok: false, error: 'Wait: 0 to 168 hours.' } }; r.waitH = w; }
    if (body.customerOk != null) r.customerOk = body.customerOk === true;
    const bad = r.on ? ruleProblem(kind, r) : '';
    if (bad) return { status: 400, out: { ok: false, error: bad } };
    r.by = by; r.at = at; cur.rules[kind] = r;
    await logRule({ at: at, by: by, what: (r.on ? 'ON' : 'off') + (r.paused ? ' (paused)' : '') + ' — ' + kind + ', cap ' + r.cap + '/day, waits ' + r.waitH + ' h' });
  } else if (body.paused != null) await logRule({ at: at, by: by, what: cur.paused ? 'ALL auto-approve rules paused' : 'auto-approve rules resumed' });
  cur.updatedBy = by; cur.updatedAt = at;
  await D.kvSet(RULES, cur);
  return { status: 200, out: { ok: true, rules: cur } };
}
async function logRule(e){ try { await D.kvListUpdate(RLOG, function(l){ return { list: l.concat([e]).slice(-1000), check: function(){ return true; } }; }); } catch (x) {} }
function dayC(ms){ try { return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } }
/* the 15-minute sweep (approval-escalate.js): each waiting ✅ Approvals item whose kind has a rule ON goes like an approval */
function ruleFits(x, rule, now){
  if (!x || x.status !== 'waiting' || x.onHold || x.noSendAsk || x.autoFailed || (x.meta && x.meta.january === true) || postKind(x.kind) /* patch MKTEITHER: a rule saved before never posts */) return false;
  if (!rule || !rule.on || rule.paused) return false;
  if (R.riskOf(x).level === 'high') return false;
  if (R.audience(x) === 'customer' && rule.customerOk !== true) return false;
  const made = Date.parse(s(x.createdAt)); if (!isFinite(made) || now - made < rule.waitH * 36e5) return false;
  return true;
}
async function runRules(opts){
  opts = opts || {};
  const now = opts.now || D.now(), cfg = opts.rules ? rulesOf(opts.rules) : await rulesGet();
  const on = Object.keys(cfg.rules).filter(function(k){ return cfg.rules[k].on && !cfg.rules[k].paused; });
  if (cfg.paused || !on.length) return { ok: true, off: true, sent: 0 };
  if (await D.paused()) return { ok: true, paused: true, sent: 0 };
  const cur = await D.kvListRead(C().AQ_KEY || 'gc_approval_queue'); if (!cur) return { ok: false, error: 'Could not read the approvals list.' };
  let log = []; try { log = list((await D.kvRead([RLOG]))[RLOG]); } catch (e) { log = []; }
  const today = dayC(now), used = {};
  log.forEach(function(e){ if (e && e.sent && dayC(Date.parse(e.at) || 0) === today) used[e.kind] = (used[e.kind] || 0) + 1; });
  const out = { ok: true, sent: 0, capped: 0, items: [] };
  for (const x of cur.list) {
    const k = low(x && x.kind), rule = cfg.rules[k];
    if (!ruleFits(x, rule, now)) continue;
    if ((used[k] || 0) >= rule.cap) { out.capped++; continue; }
    const note = 'Auto-approved by the "' + k + '" rule (turned on by ' + (rule.by || 'an admin') + ')';
    const one = await D.ruleSend(s(x.id), { note: note, rule: k, ok: function(y){ return ruleFits(y, rule, D.now()); } });
    if (one && one.skipped) continue;
    used[k] = (used[k] || 0) + 1;
    out.sent++; out.items.push({ id: s(x.id), kind: k, ok: !!(one && one.ok) });
    await logRule({ at: new Date(D.now()).toISOString(), by: 'Auto rule', kind: k, sent: true, id: s(x.id), title: clip(x.title || x.subject || k, 120), ok: !!(one && one.ok), error: s(one && one.error) });
  }
  return out;
}
/* patch APPRSLIM: the generic cards (gc_appr_cards) tidy themselves in the 15-minute sweep — two waiting cards for the same thing collapse
   into one (the newest stays) and a card whose job is closed / archived / deleted clears; both are ARCHIVED with the reason (status
   'archived', why), never deleted. Customer sends, money and sign-ins are untouched: nothing is approved or sent here. */
async function slimSweep(opts){
  opts = opts || {};
  const SL = require('./apprslim.js'), now = opts.now || D.now(), at = new Date(now).toISOString();
  let data = opts.data; if (!data) { try { data = await D.kvRead(['projects', 'gc_deleted_projects']); } catch (e) { data = {}; } }
  const gone = {}; list(data && data.gc_deleted_projects).forEach(function(p){ if (p && p.id) gone[s(p.id)] = 1; });
  const ctx = { projects: list(data && data.projects).map(function(p){ return gone[s(p.id)] ? Object.assign({}, p, { deleted: true }) : p; }) };
  let out = { ok: true, dup: 0, done: 0 };
  const r = await D.kvListUpdate(CARDS, function(l){
    const w = l.filter(function(y){ return y && y.status === 'waiting'; }).map(function(y){ return { key: y.key, kind: y.kind, title: y.title, pid: y.jobId, to: arr(y.emails).join(',') + '|' + JSON.stringify(y.meta || {}) + '|' + s(y.sub) + '|' + s(y.amount), since: Date.parse(y.createdAt) || 0 }; });
    const why = {};
    w.forEach(function(c){ const d = SL.doneWhy({ pid: c.pid, title: c.title }, ctx); if (d) why[c.key] = d; });
    SL.dedupe(w.filter(function(c){ return !why[c.key]; })).dups.forEach(function(c){ why[c.key] = 'same as ' + c.dupOf; });
    let ch = false;
    l.forEach(function(y){ if (!y || y.status !== 'waiting' || !why[y.key]) return; const dup = /^same as /.test(why[y.key]); y.status = 'archived'; y.doneAt = at; y.doneBy = 'GrayCo (tidy)'; y.why = clip(why[y.key], 200); y.updatedAt = at; ch = true; if (dup) out.dup++; else out.done++; });
    return ch ? { list: l, check: function(){ return true; } } : null;
  });
  if (r && r.ok === false) out.ok = false;
  /* owner 12/21: the same file on two jobs is not a duplicate — those cards are archived with the reason (nothing merged, nothing deleted) */
  const isDup = function(y){ return !!y && y.status === 'waiting' && SL.twoJobsDup(y); };
  let n = 0, leadCards = false;
  const r2 = await D.kvListUpdate('gc_approval_queue', function(l){
    leadCards = l.some(function(y){ return !!y && y.status === 'waiting' && y.kind === 'dup_review' && s(((y.meta || {}).dup || {}).kind) === 'lead'; });
    n = l.filter(isDup).length; if (!n) return null;
    l.forEach(function(y){ if (!isDup(y)) return; y.status = 'archived'; y.archivedAt = at; y.archivedBy = 'GrayCo (tidy)'; y.why = SL.doneWhy(y, ctx); y.updatedAt = at; });
    return { list: l, check: function(l2){ return !l2.some(isDup); } };
  });
  if (n && r2 && r2.ok !== false) out.done += n;
  if (r2 && r2.ok === false) out.ok = false;
  if (leadCards) { try { out.leadCards = await require('./dupes.js').tidyLeads({}); } catch (e) { out.leadCards = { ok: false, error: s(e && e.message || e).slice(0, 120) }; } }   /* patch LEADDUP: a lead is a duplicate or it is not, never a card */
  return out;
}
/* the kinds an admin may pick a rule for (everything known that is not High) */
function ruleKinds(seen){
  const ks = {}; arr(seen).forEach(function(k){ ks[low(k)] = 1; });
  try { require('./office-kinds.js').OFFICE_KINDS.forEach(function(k){ ks[k] = 1; }); } catch (e) {}
  try { Object.keys(require('./auto-queue.js').KINDS).forEach(function(k){ ks[k] = 1; }); } catch (e) {}
  return Object.keys(ks).filter(Boolean).sort().map(function(k){ const rk = R.riskOf({ kind: k }); return { kind: k, risk: rk.level, why: postKind(k) ? POST_WHY : rk.why, customer: R.audience({ kind: k }) === 'customer', allowed: rk.level !== 'high' && !postKind(k) }; });
}

module.exports = { CARDS, RULES, RLOG, ROLES, ROLE_LABEL, D, roleOf, toCard, cleanCard, addCard, cardStatus, resolveCard, reopenCard, report, extraItems, routeCard, peopleByRole, inbox, act, batch,
  rulesOf, rulesGet, rulesSet, ruleFits, runRules, ruleKinds, ruleProblem, slimSweep };
