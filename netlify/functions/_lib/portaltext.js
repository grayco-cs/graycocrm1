/* ============================================================================
   GrayCo — PORTAL MESSAGES BY TEXT (patch PORTALTEXT).   netlify/functions/_lib/portaltext.js

   Owner 12/9: a customer writes in the customer portal (portal.grayco-cs.com → 💬 Messages on their job) → the job's PM gets a
   text from the GrayCo Text number (TWILIO_FROM — the number the lead texts and their reply codes use) with the job, the
   customer, the message and a short reply code; the PM answers by text with that code and the answer posts in the job's portal
   thread as from him ("g1fg- yes Mrs smith we will be there thursday").

   Who gets the text (PORTALTEXT2): the job's PM AND its estimator(s), by job assignment only (no @tags from the customer). Nobody
   assigned → no text at once: the office in the CRM at once, then the Owners 24 h later (the escalation below). 🏖 Away: their
   cover. Phone: their 📱 Text alerts row, else the cell on their CRM people record (a row switched off = no text).

   The text:  GrayCo: 💬 Jane Sample (portal) · Sample Roof (C846): "Will the crew need the side gate open?" Reply G1FG + your answer to post it in the portal.
     · one CODE per person per job thread (letter digit letter letter: G1FG), unique among every code still on file (and never
       one of the open Google LSA / lead-text codes), kept while the thread is open; a code works 14 days after the last text
       that carried it;
     · bundling: the first message waits ~90 s (sent by the next portal message or the 2-minute x10 clock) — three quick
       messages = ONE text, one code, the three messages in it;
     · quiet hours (_lib/staffquiet.js, the existing rule by tier): employees 6 PM – 7 AM, Owners 9 PM – 7 AM (and the weekend
       days the setting marks quiet) → held, and sent after 7 AM as ONE bundled text (a line per thread with its code). A
       message with emergency words (_lib/smsroute.js topics(): the rule customer TEXTS already follow — "leak", "emergency" …,
       with the night sales gate) is not held or delayed;
     · tagged 'staff' (it goes to a staff cell; data-entry mode lets it through), never to a phone that texted STOP, and only
       while ⚡ staff text alerts are on.

   The reply (smsalert.staffInbound, before the other staff-text commands): the code anywhere as its own word — "G1FG your
   answer", "g1fg- …", "g1fg: …", "your answer G1FG" (any case); the rest of the text is the answer.
     · accepted only from the phone the code was sent to, or from another staff member ASSIGNED to that job (PM / estimator /
       superintendent on the job record); an expired code, someone else's code: "not an open portal code for you" — nothing
       about the job or the customer is said;
     · posted in the portal thread (gc_portal_msg, party c, GrayCo side, the sender's name; the CRM shows it "(via text)") —
       the customer sees it in the portal like any PM reply (unread count / app number; nothing new is sent to the customer);
     · confirmed to the sender: "✓ Sent to Jane in the portal".
     · no code: when nothing else took the text (the 30-minute reply window, lead codes, job notes …) and this phone has exactly
       ONE portal thread texted in the last 24 hours → posted there; two or more → "Which one? Start your reply with the code,
       e.g. G1FG your message".
   PO CODE (patch PORTALPO, owner 12/9) — the reply code is the job's PO as staff see it (a letter + 3-4 digits, e.g. Q032), when exactly
   one live job has it; a job with no PO keeps the random code. "Q032 answer", "q032- …", "Q032: …", "PO Q032 …", "#Q032 …", "… Q032".
   A PO-led text goes to the portal only while that thread is live (the customer is waiting, or a text / reply on it in the last 30 min),
   and only from the phone it was texted to or staff assigned to the job; "Q032 note …" and everything else stays a job note (JOBNOTE).
   A PO that is also an open lead-text code on the sender's phone wins only for staff assigned to the job.
   ESCALATION (patch PORTALTEXT2, owner 12/9) — a customer message nobody on staff has answered in that job's portal thread (by text
   code or in the CRM: any GrayCo-side message in the thread after it):
     at once     → the job's PM AND estimator(s), by assignment, the coded text above (nobody assigned → the office step at once);
     24 h        → the OFFICE (by role: office / office manager), IN THE CRM ONLY — an Office To-Do "💬 Customer waiting 24h — <customer>
                   · <job>: "<msg>"" with 💬 Open thread, a message on their profile (gc_adm_msgs, the CRM's 📣 inbox) and a CRM
                   notification (staffpush: the bell / push). NEVER a text to the office;
     48 h        → the OWNERS (by role, _lib/owners.js): the coded text from GrayCo Text (their quiet hours: until 9 PM, then 7 AM)
                   + the same in-CRM message and notification (no PM / estimator: 24 h after the office step);
     a reply     → stops it: the pending steps are dropped, the To-Do is closed, the profile messages are taken back and an Owner text
                   still waiting (bundle / quiet hours) is not sent.
   The clocks run through the night and the weekend; only texts wait for the quiet hours. One notice per step per thread (claimed
   in the state before anything is sent). The 2-minute x10 run (flush) moves the clocks.
   State: gc_lead_inbox_kv "gc_portal_text" { codes, pend, held, seen, wait }. Tests: tools/tests/test_PORTALTEXT_fn.mjs swap _D.
   ========================================================================== */
'use strict';
const KEY = 'gc_portal_text';
const BUNDLE_MS = 90 * 1000;
const CODE_MS = 14 * 864e5;
const NOCODE_MS = 24 * 3600e3;
const STEP_MS = 24 * 3600e3, WAIT_KEEP_MS = 14 * 864e5;   /* PORTALTEXT2 */
const REMIND_MS = 3 * 3600e3, RECHECK_MS = 30 * 60e3;   /* PORTALREPLY: the PM's first reminder; the second is at STEP_MS */
const KEEP_MS = 30 * 864e5;
const LET = 'ABCDEFGHJKMNPQRSTUVWXYZ', DIG = '123456789';
const CODE_RE = /^[A-HJKMNP-Z][1-9][A-HJKMNP-Z]{2}$/;
const PO_RE = /^[A-Z]\d{3,4}$/;   /* PORTALPO: the job's PO as staff see it (Q032, K1234) — never the random shape (its 3rd character is a letter) */
const PO_LIVE_MS = 30 * 60e3;
const MAX1 = 480, MAXB = 600;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }

/* ── dependencies (tests swap these) ── */
function SA(){ return require('./smsalert.js'); }
const _D = {
  now: () => Date.now(),
  kvCas: f => require('../bid-inbox.js')._lib.kvCas(KEY, f),
  people: () => SA()._D.people(),                                   /* { users, staff } */
  alertSet: () => SA().load(),                                      /* the 📱 Text alerts card (rows switched off, a row's own cell) */
  projects: async () => arr((await require('../portal.js')._core.kvRead(['projects'])).projects),
  optouts: () => SA()._D.optouts(),
  autoOn: () => require('./automations.js').isOn('staff_text_alerts'),
  remindOn: () => require('./automations.js').isOn('portal_pm_remind'),   /* PORTALREPLY */
  send: (ph, body) => SA()._r.sendStaff(ph, body),                  /* the GrayCo Text number (TWILIO_FROM), logged, tagged staff */
  post: (pid, author, text) => { const b = /^pmb:(.+):([^:]+)$/.exec(pid);   /* PORTALREPLY: the answer to a property board goes on that board */
    return b ? require('./propmgr.js').boardAnswer(b[1], b[2], author, text) : require('../portal-access.js')._core.msgInsert(pid, 'c', 'gc', author, text, [], { via: 'text' }); },
  quietFn: async () => {                                            /* (email, ms) → quiet now? — the staff quiet rule by tier */
    const SQ = require('./staffquiet.js'), set = await SQ.settings(), ow = {};
    try { const pp = await _D.people(); require('./owners.js').admins(arr(pp && pp.users), arr(pp && pp.staff)).forEach(x => { ow[low(x.email)] = true; }); } catch (e) {}
    return (e, ms) => SQ.quietFor(ms, set, e, ow);
  },
  lsaCodes: async () => {                                           /* the lead-text codes still open on any phone (never reused here) */
    const out = {}; try { await require('../bid-inbox.js')._lib.kvCas(SA().SKEY, v => { const l = obj(obj(v).lsa); Object.keys(l).forEach(k => arr(l[k]).forEach(x => { if (s(x.code)) out[s(x.code).toUpperCase()] = 1; })); return undefined; }); } catch (e) {}
    return out;
  },
  lsaFor: async ph => { const out = {}; try { await require('../bid-inbox.js')._lib.kvCas(SA().SKEY, v => { arr(obj(obj(v).lsa)[ph]).forEach(x => { if (s(x.code)) out[s(x.code).toUpperCase()] = 1; }); return undefined; }); } catch (e) {} return out; },   /* PORTALPO */
  emergency: text => { try { return !!require('./smsroute.js').topics(text).emergency; } catch (e) { return false; } },
  /* PORTALTEXT2: the escalation's in-CRM channels (never a text to the office) */
  owners: async () => arr(await SA().loadOwners()),                 /* Owner 1 / Owner 2 by role (every active admin while a slot is unset) */
  todo: (id, label, note, extra) => require('../portal.js')._core.officeTodo(id, label, note, extra),
  todoDone: (ids, why) => SA()._D.tasksDone(ids, why),
  notice: async rec => { const C = require('../portal.js')._core, has = l => l.some(x => x && s(x.id) === rec.id);
    const r = await C.kvListUpdate('gc_adm_msgs', l => has(l) ? null : { list: [rec].concat(l).slice(0, 2000), check: has }); return !!(r && r.ok); },
  noticeDrop: async ids => { if (!ids.length) return true; const C = require('../portal.js')._core, want = {}; ids.forEach(i => { want[i] = 1; });
    const r = await C.kvListUpdate('gc_adm_msgs', l => l.some(x => x && want[s(x.id)]) ? { list: l.filter(x => !(x && want[s(x.id)])), check: l2 => !l2.some(x => x && want[s(x.id)]) } : null); return !!(r && r.ok); },
  push: (emails, payload) => require('./staffpush.js').send(emails, payload, { noAway: true }),
  team: async email => { try { const pp = await SA()._D.people(); try { await SA().loadOwners(pp); } catch (e) {} return require('./pmtextonly.js').isTeam(pp, SA().ownerEmails(), email); } catch (e) { return false; } },   /* PMTEXTSTRICT */
  bell: async (email, o) => require('./stafftext.js').bell([email], o),
  answeredSince: async (pid, iso) => { try { return !!(await require('./portalanswer.js').since(pid, iso)); } catch (e) { return false; } }   /* PORTALREPLY: the thread, a text, an e-mail, a logged call */
};

function loadState(v){
  const st = obj(v), t = _D.now();
  ['codes', 'pend', 'held', 'seen', 'wait'].forEach(k => { st[k] = obj(st[k]); });
  Object.keys(st.wait).forEach(k => { if (t - Date.parse(s(st.wait[k].since) || 0) > WAIT_KEEP_MS) delete st.wait[k]; });   /* PORTALTEXT2 */
  Object.keys(st.codes).forEach(c => { const x = st.codes[c]; if (!x || t - Date.parse(s(x.last || x.at) || 0) > KEEP_MS) delete st.codes[c]; });
  Object.keys(st.pend).forEach(k => { if (t - +st.pend[k].first > 3 * 864e5) delete st.pend[k]; });
  Object.keys(st.held).forEach(e => { st.held[e] = arr(st.held[e]).filter(x => t - Date.parse(s(x.at) || 0) < 4 * 864e5); if (!st.held[e].length) delete st.held[e]; });
  Object.keys(st.seen).forEach(k => { if (t - Date.parse(s(st.seen[k]) || 0) > 864e5) delete st.seen[k]; });
  return st;
}
function open(x, t){ return !!x && t - Date.parse(s(x.last || x.at) || 0) <= CODE_MS; }
function newCode(st, avoid){
  for (let i = 0; i < 400; i++) {
    const b = require('crypto').randomBytes(4);
    const c = LET[b[0] % LET.length] + DIG[b[1] % DIG.length] + LET[b[2] % LET.length] + LET[b[3] % LET.length];
    if (!st.codes[c] && !(avoid && avoid[c])) return c;
  }
  throw new Error('no free code');
}

/* ── the texts ── */
function quoteAll(msgs, room){
  const l = msgs.map(m => s(m.text)).filter(Boolean); if (!l.length) return '""';
  const each = Math.max(24, Math.floor(room / l.length) - 5);
  return l.map(x => '"' + clip(x, each) + '"').join(' · ');
}
function head(x){ return clip(s(x.cust) || 'Customer', 30) + ' (portal) · ' + clip(s(x.job) || 'a job', 44); }
function crmTail(x){ return ' Answer in the CRM: ' + site().replace(/^https?:\/\//, '') + '/?jobmsg=' + encodeURIComponent(s(x.jobPid || x.pid)); }   /* PORTALREPLY: a page with no message thread */
function textOne(x){
  const pre = 'GrayCo: ' + (x.late ? '⏰ ' + (x.lateSay || 'No answer in ' + x.late) + ' — ' : '') + '💬 ' + head(x) + ': ', tail = x.nr ? crmTail(x) : ' Reply ' + x.code + ' + your answer to post it in the portal.';
  return pre + quoteAll(x.msgs, MAX1 - pre.length - tail.length) + tail;
}
/* several threads for one person → bundled texts (a line per thread with its code), each ≤ MAXB */
function textBundle(items, held){
  const top = 'GrayCo: ' + items.length + ' portal messages' + (held ? ' (held overnight)' : '') + ':', end = '\nReply with the code + your answer to post it in the portal.';
  const lines = items.map(x => '\n' + (x.nr ? '(in the CRM)' : x.code) + ' ' + (x.late ? '⏰ ' + (x.lateSay || x.late) + ' ' : '') + head(x) + ': ' + quoteAll(x.msgs, 150));
  const out = []; let cur = top;
  lines.forEach(l => { if ((cur + l + end).length > MAXB && cur !== top) { out.push(cur + end); cur = 'GrayCo (more):'; } cur += l; });
  out.push(cur + end);
  return out;
}
const WHICH = 'Which one? Start your reply with the code, e.g. ';

/* ── a customer's portal message → queued for the people it tells ──
   o = { pid, msgId, text, to: [{ email, name }], customer, job } → { ok, queued: [emails], noPhone: [emails], emergency, flushed } */
/* the people's cells: their 📱 Text alerts row (switched off = none), else the CRM people record → { want: [{ email, name, phone }], noPhone } */
const LEAD = /^(pm|apm|cover)$/;   /* PORTALREPLY: the person who runs the job (or who covers for them): the text and the reminders */
function noMoney(e, pp){ try { return !!require('./nomoney.js').noMoney({ email: e }, pp); } catch (er) { return false; } }
async function phonesOf(list){
  let pp = {}, set = { people: {} }; try { pp = await _D.people(); } catch (e) {} try { set = (await _D.alertSet()) || set; } catch (e) {}
  const sl = {}; SA()._r.staffList(pp).forEach(x => { sl[x.email] = x; });
  const want = [], noPhone = [];
  arr(list).forEach(r => { const e = low(r.email); if (!e || want.some(w => w.email === e) || noPhone.indexOf(e) >= 0) return;
    const sp = obj(obj(set.people)[e]), ph = sp.on === false ? '' : phone10(sp.phone || (sl[e] && sl[e].phone));
    if (ph.length !== 10) { noPhone.push(e); return; }
    want.push({ email: e, name: s(r.name) || (sl[e] && sl[e].name) || e, phone: ph, pm: LEAD.test(s(r.why)), nm: noMoney(e, pp) }); });
  return { want, noPhone };
}
/* a text waiting to go (one per person per job thread; its code kept) — inside a kvCas */
function addPend(st, w, pid, msgs, o, avoid, t){
  const at = new Date(t).toISOString(), k = w.email + '|' + pid;
  let p = st.pend[k];
  if (!p) {
    const po = PO_RE.test(s(o.po).toUpperCase()) ? s(o.po).toUpperCase() : '';   /* PORTALPO: the job's PO is the code (else a random one) */
    let code = Object.keys(st.codes).find(c => { const x = st.codes[c]; return x.email === w.email && x.pid === pid && open(x, t) && (po ? x.code === po : !x.po); });
    if (!code) { code = po ? 'PO:' + po + ':' + w.email : newCode(st, avoid); st.codes[code] = { code: po || code, po: !!po, email: w.email, name: w.name, pid, phone: w.phone, at, last: '', cust: s(o.customer), job: s(o.job) }; }
    p = st.pend[k] = { key: k, email: w.email, pid, code, msgs: [], first: t, due: t + (o.now ? 0 : BUNDLE_MS) };
  }
  const c = st.codes[p.code]; if (c) { c.phone = w.phone; c.name = w.name; c.cust = s(o.customer) || c.cust; c.job = s(o.job) || c.job; }
  if (c && o.jobPid) c.jobPid = o.jobPid; if (c && o.nr) c.nr = true; if (w.pm) p.pm = true;   /* PORTALREPLY */
  if (w.nm) msgs = msgs.map(m => Object.assign({}, m, { text: require('./nomoney.js').scrub(m.text) }));   /* an APM / superintendent: no dollar amounts */
  msgs.forEach(m => { if (!p.msgs.some(x => x.id === m.id)) p.msgs.push(m); }); p.msgs = p.msgs.slice(-8);
  if (o.emergency) { p.emergency = true; p.due = t; }
  if (o.esc) { p.esc = o.esc; p.late = o.late; p.lateSay = o.lateSay || ''; p.due = Math.min(+p.due, t); }
  return p;
}

/* ── a customer's portal message → queued for the people it tells + the escalation clock (PORTALTEXT2) ──
   o = { pid, msgId, text, to: [{ email, name }], noAssign, customer, job } → { ok, queued: [emails], noPhone: [emails], emergency, flushed } */
async function queue(o){
  o = o || {};
  const pid = s(o.pid), text = s(o.text).slice(0, 1200), t = _D.now(), at = new Date(t).toISOString();
  if (!pid || !text) return { ok: false, error: 'nothing to send' };
  const out = { ok: true, queued: [], noPhone: [], emergency: !o.calm && _D.emergency(text) };
  const po = PO_RE.test(s(o.po).toUpperCase()) ? s(o.po).toUpperCase() : '';
  const ph = await phonesOf(o.to), want = ph.want; out.noPhone = ph.noPhone;
  const avoid = want.length ? await _D.lsaCodes() : {};
  const mk = s(o.msgId) || ('X' + t), msg = { id: mk, text, at };
  const noAssign = o.noAssign != null ? !!o.noAssign : !arr(o.to).length;
  /* PORTALREPLY: who runs the job (the reminders go there); nobody does → the office at once. The reminder clock starts when that person
     could see the message: a message written at 8 PM is on their phone at 7 AM, so 3 hours is 10 AM. */
  const lead = arr(o.to).filter(x => LEAD.test(s(x.why))).map(x => ({ email: low(x.email), name: s(x.name) })), known = arr(o.to).some(x => x.why), base = out.emergency || !lead.length ? t : await awake(lead[0].email, t);
  /* answered some other way since (a call, a text, an e-mail)? Then this message starts a new clock */
  let peek0 = null; await _D.kvCas(v => { peek0 = loadState(v).wait[pid] || null; return undefined; });
  if (peek0 && !arr(peek0.msgs).some(x => x.id === mk) && await _D.answeredSince(pid, peek0.since)) await answered(pid, 'answered before the next message');
  await _D.kvCas(v => {
    const st = loadState(v); out.queued = [];
    /* PORTALTEXT2: the thread now waits for a staff answer (the clock starts at the first unanswered message) */
    let w = st.wait[pid];
    if (!w && !o.noReply) w = st.wait[pid] = { pid, since: at, base: new Date(base).toISOString(), step: 0, noAssign, noPm: known && !lead.length, msgs: [], cust: s(o.customer), job: s(o.job), po };   /* PORTALREPLY: a page with no message thread has no clock (its To-Do stays) */
    if (w) {
      if (!w.msgs.some(x => x.id === mk)) { w.msgs = w.msgs.concat([msg]).slice(-8); w.n = (+w.n || 0) + 1; }
      w.cust = s(o.customer) || w.cust; w.job = s(o.job) || w.job; if (lead.length) { w.pm = lead; delete w.noRemind; } if (o.jobPid) w.jobPid = s(o.jobPid);
    }
    want.forEach(x => {
      const sk = x.email + '|' + pid + '|' + mk;
      if (st.seen[sk]) return; st.seen[sk] = at;
      addPend(st, x, pid, [msg], { customer: o.customer, job: o.job, po, emergency: out.emergency, jobPid: s(o.jobPid), nr: !!o.noReply }, avoid, t);
      out.queued.push(x.email);
    });
    return st;
  });
  try { out.flushed = await flush(); } catch (e) { out.flushed = { error: s(e && e.message) }; }
  return out;
}

/* ── PORTALTEXT2: the escalation ── */
/* PORTALREPLY: the first hour this person's phone is not quiet (the quiet hours start and end on the hour) */
async function awake(email, t){
  let q = () => false; try { q = await _D.quietFn(); } catch (e) { return t; }
  let x = t; for (let i = 0; i < 120; i++) { let no = false; try { no = !!q(email, x); } catch (e) { no = false; } if (!no) return x; x = (Math.floor(x / 3600e3) + 1) * 3600e3; }
  return t;
}
function baseOf(w){ return Date.parse(s(w.base) || s(w.since)); }
function remindStep(w, t){ if (!arr(w.pm).length || w.noRemind) return ''; return !w.pm24At && t >= baseOf(w) + STEP_MS ? '24' : !w.pm3At && !w.pm24At && t >= baseOf(w) + REMIND_MS ? '3' : ''; }
function whenC(ms){ return new Date(ms).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: '2-digit' }); }
/* the PM's reminders: 3 hours, then 24 hours, each at most once per thread; by text, or by phone push when he has no text on, never both.
   In his quiet time nothing is marked: the run after 7 AM sends one (both due → one). */
async function remind(out, waits, t){
  const due = waits.filter(w => remindStep(w, t)); if (!due.length) return;
  let on = true; try { on = await _D.remindOn(); } catch (e) { on = true; } if (!on) return;
  let quiet = () => false; try { quiet = await _D.quietFn(); } catch (e) {}
  let texts = true; try { texts = await _D.autoOn(); } catch (e) {}
  let opt = {}; try { opt = (await _D.optouts()) || {}; } catch (e) {}
  let ppl = {}; try { ppl = await _D.people(); } catch (e) {}
  for (const w0 of due) {
    /* owner 12/24: an Insurance PM gets no 3 h / 24 h reminder; it is one line in his 7 AM list in the app. What he gets at once, and the office's 24 h step, stay */
    const pms = arr(w0.pm).filter(x => !require('./inspos.js').isInsurance(x.email, ppl));
    if (!pms.length) { await _D.kvCas(v => { const st = loadState(v), x = st.wait[w0.pid]; if (!x || x.since !== w0.since || x.noRemind) return undefined; x.noRemind = 'insurance'; return st; }); continue; }
    const who = pms.filter(x => { try { return !quiet(x.email, t); } catch (e) { return true; } }); if (!who.length) continue;
    if (await _D.answeredSince(w0.pid, w0.since)) { await answered(w0.pid, 'answered'); out.answered.push(w0.pid); continue; }
    let w = null, step = '';
    await _D.kvCas(v => { const st = loadState(v), x = st.wait[w0.pid]; w = null; step = ''; if (!x || x.since !== w0.since) return undefined; step = remindStep(x, t); if (!step) return undefined;
      const at = new Date(t).toISOString(); if (step === '24') x.pm24At = at; if (!x.pm3At) x.pm3At = at; w = JSON.parse(JSON.stringify(x)); return st; });   /* claimed: one reminder per step */
    if (!step) continue;
    const n = +w.n || arr(w.msgs).length, h = step === '24' ? 24 : 3, onTime = Date.parse(w.since) + h * 3600e3 > t - 30 * 60e3;   /* late (quiet hours) → since when, not a wrong number of hours */
    const say = (n > 1 ? n + ' messages, no answer ' : 'No answer ') + (onTime ? 'in ' + h + ' h' : 'since ' + whenC(Date.parse(w.since)));
    const ph = texts ? await phonesOf(who.map(x => Object.assign({ why: 'pm' }, x))) : { want: [] }, go = ph.want.filter(x => !opt[x.phone]), avoid = go.length ? await _D.lsaCodes() : {};
    if (go.length) await _D.kvCas(v => { const st = loadState(v); if (!st.wait[w.pid]) return undefined;
      go.forEach(x => addPend(st, x, w.pid, arr(w.msgs), { customer: w.cust, job: w.job, po: w.po, jobPid: w.jobPid, esc: 'pm', late: h + ' h', lateSay: say, now: true }, avoid, t)); return st; });
    const rest = who.filter(x => !go.some(y => y.email === x.email)), pushed = []; let pp = {}; if (rest.length) { try { pp = await _D.people(); } catch (e) {} }
    for (const x of rest) {
      const link = site() + '/?jobmsg=' + encodeURIComponent(s(w.jobPid || w.pid)), title = '⏰ ' + say + ': ' + clip(s(w.cust) || 'Customer', 30), body = clip(noMoney(x.email, pp) ? require('./nomoney.js').scrub(lastMsg(w)) : lastMsg(w), 140) + ' · ' + clip(w.job, 50);
      let r = null; try { r = await _D.push([x.email], { title, body, url: link, tag: 'ptr-' + w.pid }); } catch (e) { r = null; }
      if (r && Array.isArray(r.to) && r.to.map(low).indexOf(x.email) >= 0) pushed.push(x.email);
      else try { await _D.bell(x.email, { kind: 'a_cust', key: 'portalremind:' + w.pid + ':' + sinceKey(w) + ':' + step, title, link }); } catch (e) {}   /* no text, no push: the 🔔 in the CRM */
    }
    out.pm.push({ pid: w.pid, step, texted: go.map(x => x.email), pushed });
  }
}
/* is this thread waiting for a staff answer? (the CRM's thread: "Waiting since …  ✓ No reply needed") */
async function waiting(pid){ let w = null; await _D.kvCas(v => { w = loadState(v).wait[s(pid)] || null; return undefined; }); return w ? { since: w.since, n: +w.n || arr(w.msgs).length } : null; }
/* a text or an e-mail just went to this customer from the CRM (texts.js, send-email.js): when a thread waits, look now */
async function recheck(pid){ try { const w = await waiting(pid); if (!w || !(await _D.answeredSince(s(pid), w.since))) return false; await answered(s(pid), 'answered'); return true; } catch (e) { return false; } }
function officeDue(w){ return Date.parse(w.since) + (w.noAssign || w.noPm ? 0 : STEP_MS); }
function ownersDue(w){ return Date.parse(w.since) + (w.noAssign ? STEP_MS : 2 * STEP_MS); }
function lastMsg(w){ const l = arr(w.msgs); return l.length ? s(l[l.length - 1].text) : ''; }
function waitLine(w, hrs){ return '💬 Customer waiting ' + hrs + ' — ' + clip(s(w.cust) || 'Customer', 30) + ' · ' + clip(s(w.job) || 'a job', 50) + ': "' + clip(lastMsg(w), 120) + '"'; }
function sinceKey(w){ return s(w.since).replace(/[^0-9]/g, '').slice(0, 14); }
/* the office by ROLE (office / office manager) — active staff, never a name; never texted */
function officeOf(pp){
  const out = [], role = {}; arr(pp && pp.staff).forEach(r => { if (r && r.email) role[low(r.email)] = { role: s(r.role), off: r.active === false }; });
  arr(pp && pp.users).forEach(u => { const e = low(u && u.email); if (!/^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(e) || (role[e] && role[e].off)) return;
    let act = true; try { act = require('./people.js').isActive(u); } catch (er) { act = u.active !== false && !u.departed; } if (!act) return;
    if ((/\boffice\b/i.test(s(u.role)) || /\boffice\b/i.test(s(role[e] && role[e].role))) && !out.some(x => x.email === e)) out.push({ email: e, name: s(u.name) || e, id: s(u.id) }); });
  return out;
}
async function inApp(w, who, step, hrs, line){
  const at = new Date(_D.now()).toISOString(), link = site() + '/?portaled=' + encodeURIComponent(s(w.jobPid || w.pid)), id = 'AM_ptw_' + w.pid + '_' + sinceKey(w) + '_' + step;
  const text = line + '\nNobody has answered it in the portal yet. Open the thread: ' + link + (step === 'office' ? '\nAnswer there (💬 Send in the portal) — the PM is still on it.' : '');
  let n = false; try { n = await _D.notice({ id, at, by: 'portal', byName: 'Customer portal', subject: line.slice(0, 140), text, to: { mode: 'people', label: step === 'office' ? 'Office' : 'Owners' },
    recipients: who.map(x => ({ id: s(x.id), name: s(x.name), email: low(x.email) })), channels: ['crm'], readBy: {}, kind: 'portal_wait', pid: w.pid, link }); } catch (e) { n = false; }
  let pu = null; try { pu = await _D.push(who.map(x => low(x.email)), { title: '💬 Customer waiting ' + hrs, body: clip(line.replace(/^💬 Customer waiting [^—]*— /, ''), 200), url: link, tag: 'ptw-' + w.pid }); } catch (e) { pu = null; }
  return { id, notice: n, pushed: pu && Array.isArray(pu.to) ? pu.to : [] };
}
async function tick(){
  const t = _D.now(), out = { office: [], owners: [], answered: [], pm: [] };
  let peek = null; await _D.kvCas(v => { peek = loadState(v); return undefined; });
  await remind(out, Object.keys(peek.wait).map(k => peek.wait[k]), t);
  /* PORTALREPLY: the office has a To-Do for it: a call, a text or an e-mail since then closes it (looked at every 30 minutes) */
  for (const w of Object.keys(peek.wait).map(k => peek.wait[k]).filter(w => +w.step >= 1 && t - (Date.parse(s(w.chkAt)) || Date.parse(s(w.officeAt)) || 0) >= RECHECK_MS)) {
    if (out.answered.indexOf(w.pid) < 0 && await _D.answeredSince(w.pid, w.since)) { await answered(w.pid, 'answered'); out.answered.push(w.pid); }
    else await _D.kvCas(v => { const st = loadState(v), x = st.wait[w.pid]; if (!x) return undefined; x.chkAt = new Date(t).toISOString(); return st; });
  }
  const due = Object.keys(peek.wait).map(k => peek.wait[k]).filter(w => out.answered.indexOf(w.pid) < 0).filter(w => (+w.step < 1 && t >= officeDue(w)) || (+w.step < 2 && t >= ownersDue(w)));
  for (const w0 of due) {
    if (await _D.answeredSince(w0.pid, w0.since)) { await answered(w0.pid, 'answered in the portal'); out.answered.push(w0.pid); continue; }
    let step = '', w = null;
    await _D.kvCas(v => { const st = loadState(v), x = st.wait[w0.pid]; step = ''; w = null; if (!x || x.since !== w0.since) return undefined;
      if (+x.step < 1 && t >= officeDue(x)) { x.step = 1; x.officeAt = new Date(t).toISOString(); step = 'office'; }
      else if (+x.step < 2 && t >= ownersDue(x)) { x.step = 2; x.ownersAt = new Date(t).toISOString(); step = 'owners'; }
      else return undefined;
      w = JSON.parse(JSON.stringify(x)); return st; });   /* claimed: one notice per step per thread */
    if (!step) continue;
    let pp = {}; try { pp = await _D.people(); } catch (e) {}
    if (step === 'office') {
      const hrs = w.noAssign ? '(no PM or estimator)' : w.noPm ? '(no PM)' : '24h', line = waitLine(w, hrs), todoId = 'PTWAIT_' + w.pid + '_' + sinceKey(w);
      const office = officeOf(pp);
      let td = false; try { td = await _D.todo(todoId, line, 'Nobody on staff has answered this portal message' + (w.noAssign ? ' (the job has no PM or estimator).' : w.noPm ? ' (the job has no PM).' : ' in 24 hours.') + ' Open the thread and answer in the portal — the Owners hear about it ' + (w.noPm && !w.noAssign ? '48' : '24') + ' hours from now if it is still waiting.', { kind: 'portal_wait', pid: s(w.jobPid || w.pid), assignees: ['office'], prio: 'high', addedBy: 'Customer portal' }); } catch (e) { td = false; }
      const ia = office.length ? await inApp(w, office, 'office', hrs, line) : { id: '', notice: false, pushed: [] };
      await _D.kvCas(v => { const st = loadState(v), x = st.wait[w.pid]; if (!x) return undefined; x.todoId = todoId; x.notes = (Array.isArray(x.notes) ? x.notes : []).concat(ia.id ? [ia.id] : []).filter((a, i, l) => typeof a === 'string' && l.indexOf(a) === i); return st; }).catch(() => {});
      out.office.push({ pid: w.pid, todo: td, to: office.map(x => x.email), notice: ia.notice, pushed: ia.pushed });
    } else {
      const hrs = w.noAssign ? '24h' : '48h', line = waitLine(w, hrs);
      let owners = []; try { owners = await _D.owners(); } catch (e) { owners = []; }
      const ph = await phonesOf(owners), avoid = ph.want.length ? await _D.lsaCodes() : {};
      await _D.kvCas(v => { const st = loadState(v); if (!st.wait[w.pid]) return undefined;
        ph.want.forEach(x => addPend(st, x, w.pid, arr(w.msgs), { customer: w.cust, job: w.job, po: w.po, jobPid: w.jobPid, esc: 'owners', late: hrs.replace('h', ' h'), now: true }, avoid, t)); return st; });
      const ia = owners.length ? await inApp(w, owners, 'owners', hrs, line) : { id: '', notice: false, pushed: [] };
      await _D.kvCas(v => { const st = loadState(v), x = st.wait[w.pid]; if (!x) return undefined; x.notes = (Array.isArray(x.notes) ? x.notes : []).concat(ia.id ? [ia.id] : []).filter((a, i, l) => typeof a === 'string' && l.indexOf(a) === i); return st; }).catch(() => {});
      out.owners.push({ pid: w.pid, texted: ph.want.map(x => x.email), noPhone: ph.noPhone, notice: ia.notice, pushed: ia.pushed });
    }
  }
  return out;
}
/* a staff answer in the job's portal thread (portal-access msgInsert: party c, GrayCo side — in the CRM or by text code) → the
   escalation stops: the clock is cleared, the office To-Do closed, the profile messages taken back, an Owner text not yet sent dropped */
async function answered(pid, why){
  pid = s(pid); if (!pid) return { stopped: false };
  let w = null;
  await _D.kvCas(v => { const st = loadState(v); w = st.wait[pid] || null; let ch = !!w; delete st.wait[pid];
    Object.keys(st.pend).forEach(k => { const p = st.pend[k]; if (p.pid === pid && p.esc) { delete st.pend[k]; ch = true; } });
    Object.keys(st.held).forEach(e => { const l = arr(st.held[e]), k2 = l.filter(x => !(x.pid === pid && x.esc)); if (k2.length !== l.length) { ch = true; if (k2.length) st.held[e] = k2; else delete st.held[e]; } });
    return ch ? st : undefined; });
  if (!w) return { stopped: false };
  const out = { stopped: true, step: +w.step || 0 };
  if (w.todoId) { try { out.todo = await _D.todoDone([w.todoId], clip(why || 'answered in the portal', 100)); } catch (e) {} }
  const ids = (Array.isArray(w.notes) ? w.notes : []).filter(i => typeof i === 'string');
  if (ids.length) { try { out.notices = await _D.noticeDrop(ids); } catch (e) {} }
  return out;
}

/* ── what is due: send it, or hold it for the quiet hours; held bundles go once the person's quiet window is over ── */
async function flush(){
  let esc = null; try { esc = await tick(); } catch (e) { esc = { error: s(e && e.message) }; }   /* PORTALTEXT2: the escalation clocks first */
  const t = _D.now(), at = new Date(t).toISOString();
  let quiet = () => false; try { quiet = await _D.quietFn(); } catch (e) { quiet = () => false; }
  let on = true; try { on = await _D.autoOn(); } catch (e) { on = true; }
  const go = {};   /* email → { now: [items], held: [items] } */
  let peek = null; await _D.kvCas(v => { peek = loadState(v); return undefined; });
  const emails = {}; Object.keys(peek.pend).forEach(k => { emails[peek.pend[k].email] = 1; }); Object.keys(peek.held).forEach(e => { emails[e] = 1; });
  const q = {}, qq = e => { if (!(e in q)) { try { q[e] = !!quiet(e, t); } catch (er) { q[e] = false; } } return q[e]; };
  Object.keys(emails).forEach(qq);
  if (!on) return { sent: 0, off: 'staff_text_alerts', esc };
  await _D.kvCas(v => {
    const st = loadState(v); Object.keys(go).forEach(k => { delete go[k]; }); let moved = false;
    Object.keys(st.pend).forEach(k => {
      const p = st.pend[k]; if (+p.due > t) return;
      const c = st.codes[p.code]; delete st.pend[k]; if (!c) return;
      const item = { code: c.code || p.code, ck: p.code, pid: p.pid, cust: c.cust, job: c.job, phone: c.phone, msgs: p.msgs, at, emergency: !!p.emergency, esc: p.esc || '', late: p.late || '', lateSay: p.lateSay || '', pm: !!p.pm, nr: !!c.nr, jobPid: c.jobPid || '' };
      if (!p.emergency && qq(p.email)) { const l = arr(st.held[p.email]), same = l.find(x => (x.ck || x.code) === p.code);
        if (same) same.msgs = arr(same.msgs).concat(p.msgs).slice(-8); else l.push(item); st.held[p.email] = l.slice(-25); moved = true; return; }
      (go[p.email] = go[p.email] || { now: [], held: [] }).now.push(item);
    });
    Object.keys(st.held).forEach(e => { if (!qq(e)) { (go[e] = go[e] || { now: [], held: [] }).held = arr(st.held[e]); delete st.held[e]; } });
    return Object.keys(go).length || moved ? st : undefined;   /* a text only put on hold is saved too */
  });
  const out = { sent: 0, held: Object.keys(q).filter(e => q[e]).length, texts: [], esc };
  if (!Object.keys(go).length) return out;
  let opt = {}; try { opt = (await _D.optouts()) || {}; } catch (e) { opt = {}; }
  const sentCodes = [], back = [];
  for (const e of Object.keys(go)) {
    const g = go[e]; let all = g.held.concat(g.now); if (!all.length) continue;
    /* PMTEXTSTRICT (owner 12/22): a team member gets a 🔔, not a text (an emergency texts). PORTALREPLY (owner 12/23): the person who RUNS the
       job (x.pm: its PM, or its APM when it has no PM, or who covers for them) gets a customer's portal message as a text and answers it there. */
    if (await _D.team(e)) { const mine = x => x.emergency || x.pm, quietOnes = all.filter(x => !mine(x)); for (const x of quietOnes) { try { await _D.bell(e, { kind: 'a_cust', key: 'portaltext:' + x.pid + ':' + s(x.at), title: '💬 ' + s(x.cust || 'Customer') + ' wrote in the portal — ' + s(x.job), link: site() + '/?jobmsg=' + encodeURIComponent(s(x.jobPid || x.pid)) }); } catch (er) {} }
      out.bell = (out.bell || 0) + quietOnes.length; all = all.filter(mine); g.held = g.held.filter(mine); if (!all.length) continue; }
    const ph2 = phone10(all[all.length - 1].phone || (peek.codes[all[0].ck || all[0].code] || {}).phone); if (ph2.length !== 10 || opt[ph2]) continue;
    const bodies = all.length === 1 ? [textOne(all[0])] : textBundle(all, !!g.held.length);
    let ok = false;
    for (const b of bodies) { let r = null; try { r = await _D.send(ph2, b); } catch (er) { r = null; } if (r && r.ok) { ok = true; out.sent++; out.texts.push({ to: ph2, email: e, body: b }); } }
    if (ok) all.forEach(x => sentCodes.push(x.ck || x.code)); else back.push({ e, all });
  }
  if (sentCodes.length || back.length) await _D.kvCas(v => {
    const st = loadState(v);
    sentCodes.forEach(c => { if (st.codes[c]) st.codes[c].last = at; });
    back.forEach(b => { b.all.forEach(x => { const ck = x.ck || x.code, c = st.codes[ck]; if (!c) return; const k = c.email + '|' + c.pid; const p = st.pend[k];
      if (p) p.msgs = x.msgs.concat(p.msgs).slice(-8); else st.pend[k] = { key: k, email: c.email, pid: c.pid, code: ck, msgs: x.msgs, first: t, due: t + 120e3, emergency: x.emergency, esc: x.esc, late: x.late, lateSay: x.lateSay, pm: x.pm }; }); });
    return st;
  });
  return out;
}

/* ── the reply ── */
/* the code-shaped words: the random code (G1FG) or a PO (Q032, K1234 — also "PO Q032", "PO# Q032", "#Q032") */
function tokens(body){
  const out = [], rx = /(^|[\s"'(\[])((?:po\s*#?\s*|#\s*)?)([A-Za-z][1-9][A-Za-z]{2}|[A-Za-z]\d{3,4})(?=$|[\s\-–—:.,;!?)\]"'])/gi; let m;
  while ((m = rx.exec(s(body)))) { const c = m[3].toUpperCase(); out.push({ code: c, po: PO_RE.test(c), at: m.index + m[1].length, len: m[2].length + m[3].length }); }
  return out;
}
function entries(st, code){ return Object.keys(st.codes).map(k => Object.assign({ ck: k }, st.codes[k])).filter(x => x.code === code && !x.nr); }
/* the answer = the text without the code (and the "-" / ":" right after it) */
function answerOf(body, tk){
  const b = s(body), before = b.slice(0, tk.at).replace(/[\s\-–—:,;"'“‘(\[]+$/, ''), after = b.slice(tk.at + tk.len).replace(/^["'”’)\]\s\-–—:.,;!]+/, '');
  return (before + (before.trim() && after ? ' ' : '') + after).replace(/^[\s\-–—:,;]+/, '').trim();
}
function nameKey(v){ return low(v).replace(/\s+[—–-]+\s+\d+\s+jobs?\b.*$/, '').replace(/\s+/g, ' ').trim(); }
/* is this staff member assigned to the job (PM / estimator / superintendent — by e-mail or by the name on the job)? */
function assigned(p, email, users){
  if (!p) return false; email = low(email); if (!email) return false;
  const u = arr(users).find(x => low(x.email) === email), nm = nameKey(u && u.name);
  const em = [p.pmEmail, p.projectManagerEmail, p.estimatorEmail, p.superEmail, p.superintendentEmail].map(low);
  const nms = [p.pm, p.projectManager, p.estimator, p.estimatorName, p.superintendent, p.super].map(nameKey).filter(Boolean);
  return em.indexOf(email) >= 0 || (!!nm && nms.indexOf(nm) >= 0);
}
/* does this text look like a portal reply from this phone? (smsalert: a staff cell not on the alerts card may still answer) */
async function claims(ph, body){
  ph = phone10(ph); let st = null; await _D.kvCas(v => { st = loadState(v); return undefined; });
  const t = _D.now();
  if (tokens(body).some(x => entries(st, x.code).some(y => open(y, t)))) return true;
  return Object.keys(st.codes).some(c => st.codes[c].phone === ph && !st.codes[c].nr && open(st.codes[c], t));
}
/* who = { email, name } (a staff phone, smsalert decided); o.noCode = this is the last stop for the text (nothing else took it)
   → null (not a portal reply) | { handled: true, staff, portal: 'posted' | 'refused' | 'which' | 'empty', pid, code } */
async function inbound(ph, body, who, o){
  o = o || {}; ph = phone10(ph); who = who || {};
  const t = _D.now(), at = new Date(t).toISOString(), email = low(who.email);
  let st = null; await _D.kvCas(v => { st = loadState(v); return undefined; });
  const say = async b => { try { await _D.send(ph, b); } catch (e) {} };
  let code = '', text = '', ck = '';
  let users = null, projs = null; const isAssigned = async pid => { try { if (!users) users = arr((await _D.people()).users); if (!projs) projs = await _D.projects(); return assigned(projs.find(p => p && s(p.id) === pid), email, users); } catch (e) { return false; } };
  let tk = null;
  for (const x of tokens(body)) {
    const es = entries(st, x.code); if (!es.length) continue;
    if (!x.po) { tk = x; break; }   /* the random code: ours whenever it is on file */
    /* PORTALPO: a PO is ours only while that job's portal thread is live — a customer message still waiting for a staff answer, or a
       text / answer on it in the last 30 minutes. Anything else ("S251 roof done", an Owner's note on any job) goes on to the
       job-note path as before; "Q032 note …" is always a job note. */
    if (/^\s*note\b/i.test(s(body).slice(x.at + x.len).replace(/^[\s\-–—:.,;!]+/, ''))) return null;
    const live = es.filter(y => open(y, t) && (st.wait[y.pid] || t - Date.parse(s(y.last) || 0) <= PO_LIVE_MS || t - Date.parse(s(y.replied) || 0) <= PO_LIVE_MS));
    if (!live.length) return null;
    const mine = live.find(y => y.phone === ph);
    /* an open lead-text (LSA) code on this phone that reads like this PO: the PO wins only for staff ASSIGNED to the job */
    let lsaClash = false; try { lsaClash = !!(await _D.lsaFor(ph))[x.code]; } catch (e) { lsaClash = false; }
    let pick = null;
    if (mine && !lsaClash) pick = mine;
    else for (const y of live) { if (await isAssigned(y.pid)) { pick = mine && mine.pid === y.pid ? mine : y; break; } }
    if (!pick) return null;   /* not this sender's thread: nothing about it is said here (the job-note path answers "not one of your jobs") */
    tk = x; ck = pick.ck; break;
  }
  if (tk) {
    code = tk.code;
    if (!ck) {   /* the random code */
      const x = entries(st, code)[0]; ck = x.ck;
      let ok = x.phone === ph && open(x, t);
      if (!ok && open(x, t) && email) ok = await isAssigned(s(x.jobPid) || x.pid);
      if (!ok) { await say('GrayCo: ' + code + ' is not an open portal code for you (codes last 14 days) — nothing was sent. Answer in the CRM instead.'); return { handled: true, staff: email, portal: 'refused', code }; }
    }
    text = answerOf(body, tk);
  } else {
    if (!o.noCode) return null;
    if (tokens(body).some(x => x.at === s(body).search(/\S/))) return null;   /* it starts with some other code (a lead code, a job PO …): not ours */
    const mine = Object.keys(st.codes).map(c => Object.assign({ ck: c }, st.codes[c])).filter(x => x.phone === ph && !x.nr && open(x, t) && x.last && t - Date.parse(x.last) <= NOCODE_MS)
      .sort((a, b) => Date.parse(b.last) - Date.parse(a.last));
    const one = mine.filter((x, i) => mine.findIndex(y => y.pid === x.pid) === i);
    if (!one.length) return null;
    if (one.length > 1) { await say('GrayCo: ' + WHICH + one[0].code + ' your message (' + one.slice(0, 4).map(x => x.code + ' ' + clip(x.job, 22)).join(', ') + '). Nothing was sent.'); return { handled: true, staff: email, portal: 'which' }; }
    code = one[0].code; ck = one[0].ck; text = s(body);
  }
  if (!text) { await say('GrayCo: add your answer after the code, e.g. ' + code + ' your message. Nothing was sent.'); return { handled: true, staff: email, portal: 'empty', code }; }
  const x = st.codes[ck];
  try { if (!users) users = arr((await _D.people()).users); } catch (e) { users = []; }
  const u = users.find(y => low(y.email) === email), author = s(u && u.name).replace(/\s+[—–-]+\s+\d+\s+jobs?\b.*$/, '') || s(who.name) || 'GrayCo';
  let id = null; try { id = await _D.post(x.pid, author, text.slice(0, 4000)); } catch (e) { id = null; }
  if (!id) { await say('GrayCo: that answer could not be posted in the portal — nothing was sent. Try again or answer in the CRM.'); return { handled: true, staff: email, portal: 'failed', code, pid: x.pid }; }
  await _D.kvCas(v => { const st2 = loadState(v); const c = st2.codes[ck]; if (c) { c.replied = at; c.repliedBy = email; } return st2; }).catch(() => {});
  try { await answered(x.pid, 'answered by text (' + (author || email) + ')'); } catch (e) {}   /* PORTALTEXT2: the escalation stops (msgInsert does it too) */
  await say('GrayCo: ✓ Sent to ' + clip(s(x.cust) || 'the customer', 30) + ' in the portal');
  return { handled: true, staff: email, portal: 'posted', pid: x.pid, code, msg: id };
}

/* patch GCINVITE: when a portal message last went to this phone (its answer comes before an older bid invite's) */
async function lastAsk(ph){ ph = phone10(ph); let st = null; await _D.kvCas(v => { st = loadState(v); return undefined; }); const t = _D.now(); return Object.keys(st.codes).map(c => st.codes[c]).filter(x => x.phone === ph && x.last && open(x, t)).reduce((m, x) => Math.max(m, Date.parse(s(x.last)) || 0), 0); }
module.exports = { lastAsk, PO_RE, STEP_MS, REMIND_MS, waiting, recheck, tick, answered, officeOf, KEY, BUNDLE_MS, CODE_MS, NOCODE_MS, CODE_RE, WHICH, _D, queue, flush, inbound, claims, tokens, answerOf, assigned, textOne, textBundle, loadState };
