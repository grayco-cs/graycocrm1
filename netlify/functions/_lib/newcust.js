/* ============================================================================
   GrayCo — WHO GETS AUTOMATIC MESSAGES (patch NEWONLY).   netlify/functions/_lib/newcust.js

   Owner 12/24: "Start Jan 4 yes. No old messages or texts are going out, it's only for all new customers. Old already in CRM customers keep the
   same way they have been doing, probably just portal."

   THE ONE RULE, asked by every way out (pause.js, right before anything leaves) and by the parts that can post on the portal instead:
     · automatic texts and e-mails start Friday January 8, 2027, 9 AM Central (startday.js; owner 12/28), and go only to a customer who is NEW: the PERSON was first added on
       or after that day. By person (phone, e-mail, the customer record behind a job or lead, the street address), never by job: a customer from
       before with a new job stays "from before". No date on a record, an import, a record typed in from old papers, or work whose own days are before that day = from before.
     · a customer from before: automatic things show on the portal page only. No text, no e-mail.
     · nothing that was made, held or approved before the start goes out, not later either (sweep() below: kept, with the reason, and the office
       gets ONE list).
   Goes on as today for everybody: a sign-in code or link they ask for, what a person writes or sends with a click, emergencies, staff, subs and
   suppliers. Until then the one welcome with the portal link goes to people added from December 24 on.
   Who was known before the start is also kept as unreadable marks (gc_before_start), so a lead of December that becomes a job in January,
   or a record that is deleted and typed in again, does not look new.  The CRM's lists cannot be read → nothing automatic goes.
   Tests: tools/tests/test_NEWONLY_fn.mjs.
   ========================================================================== */
'use strict';
const SD = require('./startday.js'), START = SD.START;    /* Friday January 8, 2027, 9:00 AM Central (owner 12/28) */
const NEW_DAY = SD.MIDNIGHT;                              /* added on this day or later = a new customer */
const WELCOME_FROM = Date.parse('2026-12-24T06:00:00Z');  /* until the start: the welcome, for people added from here on */
const LABEL = SD.LABEL, REASON = 'Not sent: from before ' + LABEL;
const SAY = 'Not sent: customer from before ' + LABEL + ' (portal only)', SAY_WAIT = 'Not sent: automatic messages start ' + LABEL;
const SNAP = 'gc_before_start', DAY = 86400000;
let hook = null, IDX = new WeakMap(), SNAPC = null;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function MG(){ return require('./mailguard.js'); }
function PW(){ return require('./personwall.js'); }
function now(){ return require('./pause.js')._clock.now(); }
function started(t){ return (t == null ? now() : t) >= START; }

/* ── when was this record put in ── */
const STAMPS = ['createdAt', 'savedAtFirst', 'created', 'addedAt', 'receivedAt', 'dateAdded', 'addedDate', 'at'];
function timeOf(v){ if (typeof v === 'number') return v; v = s(v); if (!v) return NaN; return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v + 'T06:00:00Z' : v); }
/* the CRM's pages put the moment in the number of a record: CUST / PRJ / P / LEAD / L + 13 digits, or the same in 8 letters */
function idTime(id){ const m = /^(?:CUST|PRJ|JOB|LEAD|LD|P|L)[-_]?(\d{13}|[0-9a-z]{8})(?![0-9a-z])/i.exec(s(id)) || /^(?:CUST|PRJ|LEAD)[-_]?(\d{13}|[0-9a-z]{8})/i.exec(s(id)); if (!m) return NaN; const t = /^\d{13}$/.test(m[1]) ? Number(m[1]) : parseInt(m[1], 36); return t > Date.parse('2015-01-01') && t < now() + DAY ? t : NaN; }
/* patch YEARBACK (owner 12/28: "I also will be entering information into 2026 when I'm in 2027"): the days of the work itself count too. Sold, signed,
   started, done, invoiced, paid: any one of them before January 8 = from before, whenever it was typed in. */
const OWN = ['startDate', 'endDate', 'completionDate', 'contractSignedAt', 'contractSignedOn', 'signedAt', 'soldAt', 'soldDate', 'wonAt', 'paidInFullAt', 'paidDate', 'completedAt', 'closedAt', 'customerSince', 'leadDate', 'date'];
function ownAt(r){
  if (!r || typeof r !== 'object') return NaN; const in1 = (k, f) => r[k] && typeof r[k] === 'object' ? r[k][f] : null;
  const l = OWN.map(k => timeOf(r[k])).concat([in1('contractSigned', 'at'), in1('estSigned', 'at'), in1('contractFrom', 'signedAt')].map(timeOf)).concat(arr(r.workOrders).map(w => timeOf(w && (w.doneAt || w.requestedAt))))   /* the small jobs of a running account */
    .filter(t => isFinite(t) && t > 0); return l.length ? Math.min.apply(null, l) : NaN;
}
/* is this old work, only being added in? (the "Old job" box, or its own days) */
function oldWork(r){ return !!r && (!!r.dataEntry || !!r.dataEnteredAt || ownAt(r) < NEW_DAY); }
/* → ms, or 0 = from before (no date, an import, a record from old papers) */
function madeAt(r){
  if (!r || r.importedHistory || r.historyOnly || r.noSend || r.importedAt || r.dataEntry || r.dataEnteredAt || /invoice-entry|import|history/i.test(s(r.createdVia)) || /^QB_/i.test(s(r.id)) || s(r.qbCustomerId)) return 0;
  const top = now() + 2 * DAY, l = STAMPS.map(k => timeOf(r[k])).concat([idTime(r.id)]).filter(t => isFinite(t) && t > 0 && t < top); if (!l.length) return 0;
  const own = ownAt(r); if (isFinite(own)) l.push(own);
  return Math.min.apply(null, l.concat(['savedAt', 'updatedAt'].map(k => timeOf(r[k])).filter(t => isFinite(t) && t > 0)));
}

/* ── the person: every record that belongs together ── */
function index(data){
  let X = IDX.get(data); if (X) return X;
  X = { recs: [], by: new Map(), cust: new Map(), name: new Map(), num: new Map(), id: new Map() }; const LC = require('./leadcheck.js'), put = (m, k, i) => { if (!k) return; const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); };
  [['customers', 'c'], ['projects', 'p'], ['leads', 'l'], ['inbox', 'i']].forEach(k => arr(data[k[0]]).forEach(r => {
    const i = X.recs.length, x = { r, kind: k[1], c: PW().contactsOf(r), cid: k[1] === 'c' ? s(r.id) : s(r.customerId || r.custId) }; X.recs.push(x);
    x.c.forEach(a => put(X.by, a, i)); put(X.cust, x.cid, i); if (k[1] === 'c') put(X.name, low(r.name || r.company), i); if (s(r.id)) put(X.id, k[1] + s(r.id), i);
    x.a = [r.address].concat(Array.isArray(r.properties) ? r.properties.map(y => y && typeof y === 'object' ? y.address : y) : []).map(a => typeof a === 'string' ? LC.addrKey(a) : null).filter(Boolean); x.a.forEach(a => put(X.num, a.num, i));
  }));
  IDX.set(data, X); return X;
}
/* the records of one person, from an address or from a job */
function group(data, addrs, rec){
  const X = index(data), M = PW().mapOf(data), seen = new Set(), todo = [], go = i => { if (!seen.has(i) && seen.size < 600) { seen.add(i); todo.push(i); } };
  const wide = a => { const e = M.get(a); return e && e.with.size > PW().LINK_MAX; };   /* a number on many people's records (the office, a relative) links nobody */
  addrs.forEach(a => (X.by.get(a) || []).forEach(go));
  if (rec) X.recs.forEach((x, i) => { if (x.r === rec || (s(rec.id) && s(x.r.id) === s(rec.id))) go(i); });
  while (todo.length) {
    const x = X.recs[todo.pop()]; x.c.forEach(a => { if (!wide(a)) (X.by.get(a) || []).forEach(go); }); (X.cust.get(x.cid) || []).forEach(go);
    if (x.kind === 'p') { const n = X.name.get(low(x.r.client)) || []; if (!x.cid && n.length === 1) go(n[0]); (X.id.get('l' + s(x.r.leadId)) || []).forEach(i => { if (s(x.r.leadId)) go(i); }); }
  }
  return { X, seen };
}
function firstOf(data, addrs, rec){   /* → { known, at: ms | 0, keys: [contact marks], homes: [street marks] } */
  const LC = require('./leadcheck.js'), g = group(data, addrs, rec), X = g.X, l = Array.from(g.seen).map(i => X.recs[i]), keys = new Set(addrs), homes = new Set(); let t = Infinity;
  l.forEach(x => { t = Math.min(t, madeAt(x.r)); x.c.forEach(a => keys.add(a)); x.a.forEach(a => { homes.add('a:' + a.num + '|' + a.loose); (X.num.get(a.num) || []).forEach(i => { if (!g.seen.has(i) && X.recs[i].a.some(b => LC.sameAddr(a, b))) t = Math.min(t, madeAt(X.recs[i].r)); }); }); });
  return { known: l.length > 0, at: isFinite(t) ? t : 0, keys: Array.from(keys), homes: Array.from(homes), jobs: l.filter(x => x.kind === 'p').map(x => s(x.r.id)).filter(Boolean) };
}
/* patch YEARBACK: an invoice, a bill or a payment on one of the person's jobs with a day before "from". Asked only when everything else says "new" */
let INVC = { at: 0, l: null };
async function oldInv(f, from){
  if (!f.jobs.length) return false; if (!INVC.l || now() - INVC.at > 120000 || now() < INVC.at) { const d = await require('./mailidx.js').crmData(['invs']); if (!d || !Array.isArray(d.invs)) throw new Error('the invoices could not be read'); INVC = { at: now(), l: d.invs }; }
  const ids = new Set(f.jobs), old = v => { const t = timeOf(v); return isFinite(t) && t > 0 && t < from; };
  return arr(INVC.l).some(v => ids.has(s(v.pid || v.projectId || v.jobId)) && !v.deleted && !/void|cancel/i.test(s(v.status)) && ([v.date, v.invoiceDate, v.sentDate, v.recvDate, v.billDate, v.paidDate, v.lastPaidDate].some(old) || arr(v.payments).some(p => old(p.date))));
}

/* ── the marks of everybody known before the start (hashed; nobody can read a name, number or address in it) ── */
function mark(salt, a){ return require('crypto').createHmac('sha256', salt).update(a).digest('hex').slice(0, 14); }
async function snap(fresh){
  if (SNAPC && !fresh && Date.now() - SNAPC.got < 600000) return SNAPC; let v = null; if (!MG().sbKey()) return { salt: '', set: new Set() };
  v = (await MG().D.read(SNAP)).v || {}; SNAPC = { got: Date.now(), at: Date.parse(s(v.at)) || 0, salt: s(v.salt), set: new Set(Array.isArray(v.marks) ? v.marks : []) }; return SNAPC;
}
async function remember(){   /* cust-release, until the start day: once an hour, every run in the last two hours */
  const t = now(); if (t >= NEW_DAY) return { closed: true }; const had = await snap(true); if (had.at && t - had.at < 3300000 && NEW_DAY - t > 7200000) return { fresh: true };
  const data = Object.assign({}, await PW().lists(true)); if (!Object.keys(data).length) return { error: 'the lists could not be read' };
  try { const L = require('../bid-inbox.js')._lib, x = await L.kvGet('gc_lead_inbox'); data.inbox = arr(x && x.value !== undefined && !Array.isArray(x) ? x.value : x); } catch (e) {}
  const X = index(data), all = new Set(); X.recs.forEach(x => { x.c.forEach(a => all.add(a)); x.a.forEach(a => all.add('a:' + a.num + '|' + a.loose)); });
  const r = await MG().D.cas(SNAP, v => { v = v && typeof v === 'object' ? v : {}; const salt = s(v.salt) || require('crypto').randomBytes(16).toString('hex'), m = new Set(Array.isArray(v.marks) ? v.marks : []); all.forEach(a => m.add(mark(salt, a))); return { salt, at: new Date(t).toISOString(), marks: Array.from(m) }; });
  SNAPC = null; return { ok: !!r.ok, marks: all.size };
}
async function inSnap(f){ const S = await snap(); return !!(S.salt && S.set.size) && f.keys.concat(f.homes).some(a => S.set.has(mark(S.salt, a))); }

/* ── who is this ── → 'new' | 'before' | 'none' (on no record) | 'sub' | 'unreadable'; from = the first day that counts as new */
async function who(addrs, o){
  o = o || {}; const mine = Array.from(new Set((addrs || []).map(PW().clean).filter(Boolean))); if (hook && hook.off) return 'new'; if (hook && hook.who) return hook.who(mine, o);
  try {
    const data = await PW().lists(!!o.fresh); if (!((data && data.customers) || []).length && !((data && data.projects) || []).length) return 'unreadable';   /* empty lists = the database did not really answer */
    if (!mine.length) return 'none';
    const f = firstOf(data, mine), from = o.from || NEW_DAY;
    if (!f.known) { const e = PW().mapOf(data).get(mine[0]); if (e && e.sub) return 'sub'; return from === NEW_DAY && await inSnap(f) ? 'before' : 'none'; }
    if (!(f.at >= from)) return 'before'; return (from === NEW_DAY && await inSnap(f)) || await oldInv(f, from) ? 'before' : 'new';
  } catch (e) { return 'unreadable'; }
}
/* a job's customer: may something automatic go by text / e-mail, or does it go on the portal page only? Unknown → portal */
async function portalOnly(data, p, o){   /* o.hello: the welcome / the portal invite, which go before the start already */
  const hello = !!(o && o.hello) && !started(), from = hello ? WELCOME_FROM : NEW_DAY; if (hook && hook.off) return false; if (hook && hook.who) return (await hook.who([], { job: p })) !== 'new'; if (!p || (!started() && !hello)) return true;
  try { const f = firstOf(data && (data.customers || data.projects) ? data : await PW().lists(), PW().contactsOf(p), p); return !f.known || !(f.at >= from) || (!hello && await inSnap(f)) || await oldInv(f, from); } catch (e) { return true; }
}

/* the same question before something is written, for one person: '' = it may go · else why not ('wait: …' = ask again later) */
async function mayAuto(addrs, o){
  if (hook && hook.off) return ''; const on = started(), hello = !!(o && o.hello), a = (addrs || []).filter(Boolean); if (!a.length) return ''; if (!on && !hello) return SAY_WAIT;
  const w = await each(a, { from: on ? NEW_DAY : WELCOME_FROM, fresh: true }); return w === 'new' ? '' : w === 'unreadable' ? 'wait: the customer list could not be read' : SAY;
}
/* until the start: the short text with an invoice a person sent goes as today (owner 12/17, HOLDREMIND 12/24); from the start on new customers only */
function beforeAsNow(key){ return !started() && /^ctext_invoice(:|$)/.test(s(key)); }
/* ── the last question before a text / an e-mail leaves (pause.js) → null = go on, else { fake, why, wait } ── */
async function gate(lk, o, info){
  if (hook && hook.off) return null; info = info || {}; const M = MG(), meta = info.meta || {}, k = M.whatIs(lk, o, info); if (k !== 'auto' && !(meta.made && k === 'typed')) return null;
  const addrs = M.outAddrs(lk, o).filter(a => !/@([a-z0-9-]+\.)*grayco-cs\.com$/.test(a)); if (!addrs.length) return null;
  const on = started(), hello = !!(meta.apptWelcome || meta.welcomeAppr || /^welcome/.test(s(meta.mainFive))), ours = !!(info.auto || meta.mainFive || meta.auto || meta.own || meta.apptWelcome || meta.made || meta.self || info.tag === 'customer');
  if (meta.signup) return null;   /* patch SIGNUPHOME (owner 12/31: "When they sign up they get the text with their portal link"): the answer to their own sign-up, once per number */
  let w = await each(addrs, { from: on ? NEW_DAY : WELCOME_FROM }); if (w === 'none' && ours) w = await each(addrs, { from: on ? NEW_DAY : WELCOME_FROM, fresh: true });   /* added a moment ago */
  if (w === 'unreadable') return { fake: M.limitOut(lk, 'the customer list could not be read', 'Not sent: the customer list could not be read'), why: 'the customer list could not be read', wait: true, limit: true };
  if (w === 'sub' && !ours) return null;
  if (w === 'none' && (!ours || (M.ctxKind() && !meta.made))) return null;   /* a company on no record, or somebody who is asking right now */
  if (w === 'none' && on && meta.vet) return null;   /* patch LEADVET: a new lead who just asked (known before the start = 'before', as always) */
  if (w === 'none' && on && (meta.friend || /^friend_text:/.test(s(meta.msgKey)))) return null;   /* patch REFTEXT: a referred friend nobody had before is new (somebody on any older record is "before", as always) */
  if (w === 'new' && (on || hello)) return null; if (!on && beforeAsNow(meta.mainFive)) return null;
  const say = !on && w === 'new' ? SAY_WAIT : SAY; return { fake: out(say), why: say.replace(/^Not sent: /, ''), before: true };
}
/* several people on one message: the most careful answer counts */
async function each(addrs, o){ const l = []; for (const a of addrs) l.push(await who([a], o)); return ['unreadable', 'before', 'new', 'none', 'sub'].find(x => l.indexOf(x) > -1) || 'none'; }
function out(say){
  const body = { error: say, message: say, skipped: say, before: true }, headers = { 'Content-Type': 'application/json', 'x-gc-guard': 'before', 'x-gc-say': say };
  if (typeof Response === 'function') return new Response(JSON.stringify(body), { status: 403, headers });
  return { ok: false, status: 403, headers: { get: k => headers[k] || null }, json: async () => body, text: async () => JSON.stringify(body) };
}
/* an answer of a text / e-mail service call: did this rule stop it? */
function stopped(r){ try { return r && r.headers && s(r.headers.get('x-gc-guard')) === 'before' ? s(r.headers.get('x-gc-say')) || SAY : ''; } catch (e) { return ''; } }

/* ── cards on ✅ Approvals ──
   byCrm: the CRM made this message by itself (a person only OKs it). A person's own = he pressed Send on it, or he made it with a click. */
const ALWAYS = /^(invoice|final_invoice|final_reminder|payment_reminder|thank_you|cneeds_remind|portal_link|portal_docs|estimate_followup|anniversary|warranty_check|winback|gcp_inspect|invoice_statement|maint_reminder|maint_invoice|lead_first_contact|weekly_update|receipt|lead_good_text|customer_welcome|welcome_text)$|^jan_/;
const NOT_A_MESSAGE = /^(portal_publish|portal_signup|preq_\w*|weekly_update|portal_post|draw_draft|record_fix|dup_review|bid_review|pchoice_submit|design_style|code_watch\w*|pay_draft|pay_week|clockout_review|mass_hold|announcement|leadsrc\w*)$/;
const OWN_WAY = /^(autoemail|refcredit|refgift|warranty_check|winback|maint_invoice|gcp_\w*|walkthrough_sign|lead_first_contact|welcome_text|customer_welcome)$|^jan_/;   /* these have their own way out, never made into a portal post */
function byCrm(o, item){
  if (item && item.byCrm != null && !(item.byClick && !item.byClick.entered)) return item.byCrm === true; if (o.clickBy || (item && item.byClick && !item.byClick.entered)) return false;
  const m = o.meta || {}; if (m.manual === true && /@/.test(s(m.by))) return false; const k = s(o.kind); if (ALWAYS.test(k)) return true;
  if ((o.madeBy && o.madeBy.kind === 'person') || /@/.test(s(m.by))) return false; if (item) return true; try { return !MG().staffPressed(); } catch (e) { return true; }
}
function core(){ return require('../portal.js')._core; }
function custCard(x){ return !!x && core().glCustomerKind(x) && !NOT_A_MESSAGE.test(s(x.kind)); }
/* a card's customer is from before → its words go on the portal page instead. Changes the card. */
async function cardToPortal(item, data, p, own){
  if ((hook && hook.off) || !started() || !item.byCrm || !custCard(item) || (OWN_WAY.test(s(item.kind)) && !own) || !p || !/^(email|sms)$/.test(s(item.channel) || 'email') || !(await portalOnly(data, p))) return false;
  const had = (item.meta || {}).reach || {}, post = (s(had.post) || (s(item.channel) === 'sms' ? '' : s(item.subject) + '\n') + plain(s(item.html) || s(item.text))).slice(0, 1500);
  item.meta = Object.assign({}, item.meta, { reach: { route: 'portal', label: 'Portal', why: 'a customer from before ' + LABEL + ': portal only', only: true, post, at: new Date(now()).toISOString(), was: { channel: s(item.channel), to: s(item.to) }, emailHtml: s(item.channel) === 'sms' ? '' : s(item.html) } });
  item.channel = 'portal'; item.to = 'Customer portal' + (s(item.jobName) ? ' — ' + s(item.jobName) : ''); item.text = post; return true;
}
function plain(h){ return s(h).replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<a\b[\s\S]*?<\/a>/gi, '').replace(/<(br|\/p|\/div|\/li|\/tr)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .replace(/https?:\/\/\S+|\{\{[A-Z_]+\}\}/g, '').replace(/\s*(Reply STOP[^.\n]*\.?)/gi, '').replace(/[ \t]+/g, ' ').replace(/ *\n\s*/g, '\n').trim(); }
/* made before the start (and nobody pressed Send on it since): it never goes */
function cardOld(x){ if (hook && hook.off) return false; const t = Date.parse(s(x && x.createdAt)); return started() && custCard(x) && !(t >= START) && !(Date.parse(s(x.byClick && x.byClick.at)) >= START); }

/* ── the start day: what was held, waiting or approved before the start. Kept, with the reason; ONE list for the office; nothing goes ── */
const DONE = 'gc_start_done';
function line(at, who, what){ const d = Date.parse(s(at)); return '• ' + (isFinite(d) ? new Date(d).toLocaleDateString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric' }) + ' · ' : '') + [s(who).slice(0, 80), s(what).split('\n')[0].slice(0, 90)].filter(Boolean).join(' · '); }
async function sweep(){
  if ((hook && hook.off) || !started()) return { early: true }; const rows = [], at = new Date(now()).toISOString(), C = core(), CQ = require('./custquiet.js'); let ok = true;
  const D = MG().D, had = (await D.read(DONE)).v; if (had && had.done) return { done: true };
  /* 1 the cards */
  const old = x => cardOld(x) && /^(waiting|scheduled|sending)$/.test(s(x.status)) && !(x.status === 'sending' && Date.parse(s(x.updatedAt)) > now() - 600000), hit = [];
  const r = await C.kvListUpdate(C.AQ_KEY, l => { hit.length = 0; l.forEach(x => { if (!x || !old(x)) return; x.status = 'expired'; x.startOff = true; x.expiredAt = at; x.updatedAt = at; x.note = REASON; x.lastError = ''; ['releaseAt', 'pauseHeld', 'pauseHeld0', 'heldSay', 'cappedAt'].forEach(k => { delete x[k]; }); x.log = (Array.isArray(x.log) ? x.log : []).concat([{ at, by: 'GrayCo', what: REASON }]).slice(-30); hit.push(x); });
    return hit.length ? { list: l, check: l2 => !l2.some(old) } : null; });
  if (!r || r.ok === false) return { ok: false, error: 'the approvals list could not be written' };
  /* read again: a run that broke off after closing the cards still tells about them */
  const cl = await C.kvListRead(C.AQ_KEY); if (!cl) return { ok: false, error: 'the approvals list could not be read' }; const shut = cl.list.filter(x => x && x.startOff && /^Not sent: from before January/.test(s(x.note))), texts = [];
  shut.forEach(x => rows.push(line(x.madeAt || x.createdAt, x.jobName || x.to, x.subject || x.title)));
  /* 2 the waiting texts and e-mails · 3 the welcome list · 4 the weather-day notes */
  for (const part of [() => CQ.dropBefore(START, REASON), () => require('./welcome.js').dropBefore(START, REASON), () => require('./schedreview.js').dropBefore(START, REASON)]) { try { (await part()).forEach(x => { rows.push(line(x.at, x.who, x.what)); if (x.inv) texts.push(x.inv); }); } catch (e) { ok = false; try { console.log('[newonly] start sweep: ' + s(e && e.message).slice(0, 120)); } catch (e2) {} } }
  if (rows.length && !(await officeList(rows))) return { ok: false, error: 'the office list could not be saved' };
  try { if (shut.length) await C.apprCloseCopies(shut); } catch (e) {}
  try { if (!(await invTodos(C, cl.list, shut, texts))) ok = false; } catch (e) { ok = false; try { console.log('[newonly] invoice To-Dos: ' + s(e && e.message).slice(0, 120)); } catch (e2) {} }
  if (ok) await D.cas(DONE, () => ({ done: true, at, n: rows.length })); return { ok, stopped: rows.length };
}
/* an invoice a person sent or approved, and the customer got nothing: ONE To-Do per invoice for the job's PM (nobody there: the office). Sending it closes the To-Do (_lib/invsend.js) */
const INVTODO = 'inv_notsent_';
async function invTodos(C, cards, shut, texts){
  const isInv = x => /^(invoice|final_invoice)$/.test(s(x.kind)) && s((x.meta || {}).invoiceId), pressed = x => !!(x.byClick || (Array.isArray(x.approvals) && x.approvals.some(y => y && y.auto !== true && !/^auto$/i.test(s(y.role)))));
  const ids = new Set(shut.filter(x => isInv(x) && pressed(x)).map(x => s(x.meta.invoiceId)).concat(texts.map(s)).filter(Boolean)); if (!ids.size) return true;
  cards.forEach(x => { if (x && isInv(x) && /^(sent|recorded|sending|scheduled)$/.test(s(x.status))) ids.delete(s(x.meta.invoiceId)); });   /* it went another way */
  const IS = require('./invsend.js'), data = await C.crmData(true), at = new Date(now()).toISOString(), l = [];
  ids.forEach(id => { const ij = C.invoiceAndJob(data, id); if (!ij || IS.deleted(data, id) || ij.r.deleted === true || ij.r.archived || /void|cancel|delet|denied/i.test(s(ij.r.status)) || C.invPaid(ij.r) || C.invBalance(ij.r) <= 0) return;
    const pm = C.pmOf(data, ij.p), who = pm && /@/.test(s(pm.email)) ? [low(pm.email)] : C.officeEmails(data), name = s(ij.p.client || ij.p.customer) || 'the customer';
    l.push(Object.assign({ id: INVTODO + id, label: '🧾 Invoice #' + C.invNumber(ij.r) + ' to ' + name.slice(0, 60) + ' was not sent. Press Send again', note: 'It waited from before ' + LABEL + ', and nothing from before goes out by itself. ' + name + ' got no message about it. Open the invoice on the job and press Send.', kind: 'inv_notsent', invoiceId: id, pid: s(ij.p.id), link: '#job=' + encodeURIComponent(s(ij.p.id)), addedBy: 'GrayCo CRM', addedAt: at, updatedAt: at, done: false }, who.length ? { assignees: who } : {})); });
  if (!l.length) return true; const r = await C.kvListUpdate('gc_office_tasks', t => { const add = l.filter(x => !t.some(y => y && s(y.id) === x.id)); return add.length ? { list: t.concat(add), check: t2 => add.every(x => t2.some(y => y && s(y.id) === x.id)) } : null; }); return !!(r && r.ok);
}
/* he pressed Send and it is on its way: the To-Do is done */
async function invDone(kvListUpdate, id, by){
  const tid = INVTODO + s(id), at = new Date(now()).toISOString(), open = x => x && s(x.id) === tid && !x.done;
  try { await kvListUpdate('gc_office_tasks', l => { const x = l.find(open); if (!x) return null; x.done = true; x.doneAt = x.updatedAt = at; x.doneBy = s(by); return { list: l, check: l2 => !l2.some(open) }; }); } catch (e) {}
}
async function officeList(L){
  const id = 'before_jan4_list' /* the id stays, whatever the day: one list */, C = core(), at = new Date(now()).toISOString(), head = 'These were held, waiting or approved before ' + LABEL + '. They were not sent and will not go by themselves. Still needed? Call, or send it yourself from the job.';
  const w = await C.kvListUpdate('gc_office_tasks', l => { const i = l.findIndex(x => x && s(x.id) === id), was = i > -1 ? l[i] : null, h0 = was ? s(was.all || was.note).split('\n').filter(x => /^•/.test(x)) : [], all = h0.concat(L.filter(x => h0.indexOf(x) < 0)), note = [head].concat(all.slice(0, 200)).join('\n') + (all.length > 200 ? '\n… and ' + (all.length - 200) + ' more on ✅ Approvals' : '');
    const it = Object.assign({ addedBy: 'GrayCo CRM', addedAt: at, kind: 'before_start' }, was || {}, { id, label: '📋 ' + all.length + ' message' + (all.length === 1 ? '' : 's') + ' from before ' + LABEL + ': not sent', note, updatedAt: at, done: false });
    return { list: was ? l.map(x => x === was ? it : x) : l.concat([it]), check: l2 => l2.some(x => x && s(x.id) === id && s(x.note) === note) }; });
  return !!(w && w.ok);
}

module.exports = { invDone, beforeAsNow, byCrm, custCard, cardToPortal, cardOld, sweep, plain, START, NEW_DAY, WELCOME_FROM, LABEL, REASON, SAY, SAY_WAIT, started, madeAt, ownAt, oldWork, firstOf, who, mayAuto, portalOnly, gate, stopped, remember,
  _t: { set: h => { hook = h || null; }, idTime, index, snap }, _reset: () => { IDX = new WeakMap(); SNAPC = null; INVC = { at: 0, l: null }; } };
