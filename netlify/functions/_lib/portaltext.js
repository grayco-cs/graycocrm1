/* ============================================================================
   GrayCo — PORTAL MESSAGES BY TEXT (patch PORTALTEXT).   netlify/functions/_lib/portaltext.js

   Owner 12/9: a customer writes in the customer portal (portal.grayco-cs.com → 💬 Messages on their job) → the job's PM gets a
   text from the GrayCo Text number (TWILIO_FROM — the number the lead texts and their reply codes use) with the job, the
   customer, the message and a short reply code; the PM answers by text with that code and the answer posts in the job's portal
   thread as from him ("g1fg- yes Mrs smith we will be there thursday").

   Who gets the text: the people _lib/jobmsgnotify.js picks for a customer's portal message — by job assignment only (no @tags
   from the customer): the job's PM → no PM: the job's estimator → neither: the Owners (by role, _lib/owners.js; never the office
   mailbox). 🏖 Away: their cover. Phone: their 📱 Text alerts row, else the cell on their CRM people record (a row switched off =
   no text — the staff text alert rule).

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
   State: gc_lead_inbox_kv "gc_portal_text" { codes, pend, held, seen }. Tests: tools/tests/test_PORTALTEXT_fn.mjs swap _D.
   ========================================================================== */
'use strict';
const KEY = 'gc_portal_text';
const BUNDLE_MS = 90 * 1000;
const CODE_MS = 14 * 864e5;
const NOCODE_MS = 24 * 3600e3;
const KEEP_MS = 30 * 864e5;
const LET = 'ABCDEFGHJKMNPQRSTUVWXYZ', DIG = '123456789';
const CODE_RE = /^[A-HJKMNP-Z][1-9][A-HJKMNP-Z]{2}$/;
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
  send: (ph, body) => SA()._r.sendStaff(ph, body),                  /* the GrayCo Text number (TWILIO_FROM), logged, tagged staff */
  post: (pid, author, text) => require('../portal-access.js')._core.msgInsert(pid, 'c', 'gc', author, text, [], { via: 'text' }),
  quietFn: async () => {                                            /* (email, ms) → quiet now? — the staff quiet rule by tier */
    const SQ = require('./staffquiet.js'), set = await SQ.settings(), ow = {};
    try { const pp = await _D.people(); require('./owners.js').admins(arr(pp && pp.users), arr(pp && pp.staff)).forEach(x => { ow[low(x.email)] = true; }); } catch (e) {}
    return (e, ms) => SQ.quietFor(ms, set, e, ow);
  },
  lsaCodes: async () => {                                           /* the lead-text codes still open on any phone (never reused here) */
    const out = {}; try { await require('../bid-inbox.js')._lib.kvCas(SA().SKEY, v => { const l = obj(obj(v).lsa); Object.keys(l).forEach(k => arr(l[k]).forEach(x => { if (s(x.code)) out[s(x.code).toUpperCase()] = 1; })); return undefined; }); } catch (e) {}
    return out;
  },
  emergency: text => { try { return !!require('./smsroute.js').topics(text).emergency; } catch (e) { return false; } }
};

function loadState(v){
  const st = obj(v), t = _D.now();
  ['codes', 'pend', 'held', 'seen'].forEach(k => { st[k] = obj(st[k]); });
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
function textOne(x){
  const pre = 'GrayCo: 💬 ' + head(x) + ': ', tail = ' Reply ' + x.code + ' + your answer to post it in the portal.';
  return pre + quoteAll(x.msgs, MAX1 - pre.length - tail.length) + tail;
}
/* several threads for one person → bundled texts (a line per thread with its code), each ≤ MAXB */
function textBundle(items, held){
  const top = 'GrayCo: ' + items.length + ' portal messages' + (held ? ' (held overnight)' : '') + ':', end = '\nReply with the code + your answer to post it in the portal.';
  const lines = items.map(x => '\n' + x.code + ' ' + head(x) + ': ' + quoteAll(x.msgs, 150));
  const out = []; let cur = top;
  lines.forEach(l => { if ((cur + l + end).length > MAXB && cur !== top) { out.push(cur + end); cur = 'GrayCo (more):'; } cur += l; });
  out.push(cur + end);
  return out;
}
const WHICH = 'Which one? Start your reply with the code, e.g. ';

/* ── a customer's portal message → queued for the people it tells ──
   o = { pid, msgId, text, to: [{ email, name }], customer, job } → { ok, queued: [emails], noPhone: [emails], emergency, flushed } */
async function queue(o){
  o = o || {};
  const pid = s(o.pid), text = s(o.text).slice(0, 1200), t = _D.now(), at = new Date(t).toISOString();
  if (!pid || !text) return { ok: false, error: 'nothing to send' };
  let pp = {}, set = { people: {} }; try { pp = await _D.people(); } catch (e) {} try { set = (await _D.alertSet()) || set; } catch (e) {}
  const sl = {}; SA()._r.staffList(pp).forEach(x => { sl[x.email] = x; });
  const out = { ok: true, queued: [], noPhone: [], emergency: _D.emergency(text) };
  const want = [];
  arr(o.to).forEach(r => { const e = low(r.email); if (!e || want.some(w => w.email === e)) return;
    const sp = obj(obj(set.people)[e]), ph = sp.on === false ? '' : phone10(sp.phone || (sl[e] && sl[e].phone));
    if (ph.length !== 10) { out.noPhone.push(e); return; }
    want.push({ email: e, name: s(r.name) || (sl[e] && sl[e].name) || e, phone: ph }); });
  if (!want.length) return out;
  const avoid = await _D.lsaCodes();
  const mk = s(o.msgId) || ('X' + t);
  await _D.kvCas(v => {
    const st = loadState(v); out.queued = [];
    want.forEach(w => {
      const k = w.email + '|' + pid, sk = k + '|' + mk;
      if (st.seen[sk]) return; st.seen[sk] = at;
      let p = st.pend[k];
      if (!p) {
        let code = Object.keys(st.codes).find(c => { const x = st.codes[c]; return x.email === w.email && x.pid === pid && open(x, t); });
        if (!code) { code = newCode(st, avoid); st.codes[code] = { code, email: w.email, name: w.name, pid, phone: w.phone, at, last: '', cust: s(o.customer), job: s(o.job) }; }
        p = st.pend[k] = { key: k, email: w.email, pid, code, msgs: [], first: t, due: t + BUNDLE_MS };
      }
      const c = st.codes[p.code]; if (c) { c.phone = w.phone; c.name = w.name; c.cust = s(o.customer) || c.cust; c.job = s(o.job) || c.job; }
      p.msgs.push({ id: mk, text, at }); p.msgs = p.msgs.slice(-8);
      if (out.emergency) { p.emergency = true; p.due = t; }
      out.queued.push(w.email);
    });
    return st;
  });
  try { out.flushed = await flush(); } catch (e) { out.flushed = { error: s(e && e.message) }; }
  return out;
}

/* ── what is due: send it, or hold it for the quiet hours; held bundles go once the person's quiet window is over ── */
async function flush(){
  const t = _D.now(), at = new Date(t).toISOString();
  let quiet = () => false; try { quiet = await _D.quietFn(); } catch (e) { quiet = () => false; }
  let on = true; try { on = await _D.autoOn(); } catch (e) { on = true; }
  const go = {};   /* email → { now: [items], held: [items] } */
  let peek = null; await _D.kvCas(v => { peek = loadState(v); return undefined; });
  const emails = {}; Object.keys(peek.pend).forEach(k => { emails[peek.pend[k].email] = 1; }); Object.keys(peek.held).forEach(e => { emails[e] = 1; });
  const q = {}, qq = e => { if (!(e in q)) { try { q[e] = !!quiet(e, t); } catch (er) { q[e] = false; } } return q[e]; };
  Object.keys(emails).forEach(qq);
  if (!on) return { sent: 0, off: 'staff_text_alerts' };
  await _D.kvCas(v => {
    const st = loadState(v); Object.keys(go).forEach(k => { delete go[k]; });
    Object.keys(st.pend).forEach(k => {
      const p = st.pend[k]; if (+p.due > t) return;
      const c = st.codes[p.code]; delete st.pend[k]; if (!c) return;
      const item = { code: p.code, pid: p.pid, cust: c.cust, job: c.job, phone: c.phone, msgs: p.msgs, at, emergency: !!p.emergency };
      if (!p.emergency && qq(p.email)) { const l = arr(st.held[p.email]), same = l.find(x => x.code === p.code);
        if (same) same.msgs = arr(same.msgs).concat(p.msgs).slice(-8); else l.push(item); st.held[p.email] = l.slice(-25); return; }
      (go[p.email] = go[p.email] || { now: [], held: [] }).now.push(item);
    });
    Object.keys(st.held).forEach(e => { if (!qq(e)) { (go[e] = go[e] || { now: [], held: [] }).held = arr(st.held[e]); delete st.held[e]; } });
    return Object.keys(go).length ? st : undefined;
  });
  const out = { sent: 0, held: Object.keys(q).filter(e => q[e]).length, texts: [] };
  if (!Object.keys(go).length) return out;
  let opt = {}; try { opt = (await _D.optouts()) || {}; } catch (e) { opt = {}; }
  const sentCodes = [], back = [];
  for (const e of Object.keys(go)) {
    const g = go[e], all = g.held.concat(g.now); if (!all.length) continue;
    const ph2 = phone10(all[all.length - 1].phone || (peek.codes[all[0].code] || {}).phone); if (ph2.length !== 10 || opt[ph2]) continue;
    const bodies = all.length === 1 ? [textOne(all[0])] : textBundle(all, !!g.held.length);
    let ok = false;
    for (const b of bodies) { let r = null; try { r = await _D.send(ph2, b); } catch (er) { r = null; } if (r && r.ok) { ok = true; out.sent++; out.texts.push({ to: ph2, email: e, body: b }); } }
    if (ok) all.forEach(x => sentCodes.push(x.code)); else back.push({ e, all });
  }
  if (sentCodes.length || back.length) await _D.kvCas(v => {
    const st = loadState(v);
    sentCodes.forEach(c => { if (st.codes[c]) st.codes[c].last = at; });
    back.forEach(b => { b.all.forEach(x => { const c = st.codes[x.code]; if (!c) return; const k = c.email + '|' + c.pid; const p = st.pend[k];
      if (p) p.msgs = x.msgs.concat(p.msgs).slice(-8); else st.pend[k] = { key: k, email: c.email, pid: c.pid, code: x.code, msgs: x.msgs, first: t, due: t + 120e3, emergency: x.emergency }; }); });
    return st;
  });
  return out;
}

/* ── the reply ── */
function tokens(body){
  const out = [], rx = /(^|[\s"'(\[])([A-Za-z][1-9][A-Za-z]{2})(?=$|[\s\-–—:.,;!?)\]"'])/g; let m;
  while ((m = rx.exec(s(body)))) out.push({ code: m[2].toUpperCase(), at: m.index + m[1].length, len: m[2].length });
  return out;
}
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
  if (tokens(body).some(x => st.codes[x.code])) return true;
  return Object.keys(st.codes).some(c => st.codes[c].phone === ph && open(st.codes[c], t));
}
/* who = { email, name } (a staff phone, smsalert decided); o.noCode = this is the last stop for the text (nothing else took it)
   → null (not a portal reply) | { handled: true, staff, portal: 'posted' | 'refused' | 'which' | 'empty', pid, code } */
async function inbound(ph, body, who, o){
  o = o || {}; ph = phone10(ph); who = who || {};
  const t = _D.now(), at = new Date(t).toISOString(), email = low(who.email);
  let st = null; await _D.kvCas(v => { st = loadState(v); return undefined; });
  const tk = tokens(body).find(x => st.codes[x.code]);
  const say = async b => { try { await _D.send(ph, b); } catch (e) {} };
  let code = '', text = '';
  if (tk) {
    code = tk.code; const x = st.codes[code];
    let ok = x.phone === ph && open(x, t);
    if (!ok && open(x, t) && email) { try { const pp = await _D.people(), pr = await _D.projects(); ok = assigned(pr.find(p => p && s(p.id) === x.pid), email, pp && pp.users); } catch (e) { ok = false; } }
    if (!ok) { await say('GrayCo: ' + code + ' is not an open portal code for you (codes last 14 days) — nothing was sent. Answer in the CRM instead.'); return { handled: true, staff: email, portal: 'refused', code }; }
    text = answerOf(body, tk);
  } else {
    if (!o.noCode) return null;
    if (tokens(body).some(x => x.at === s(body).search(/\S/))) return null;   /* it starts with some other code (a lead code …): not ours */
    const mine = Object.keys(st.codes).map(c => st.codes[c]).filter(x => x.phone === ph && open(x, t) && x.last && t - Date.parse(x.last) <= NOCODE_MS)
      .sort((a, b) => Date.parse(b.last) - Date.parse(a.last));
    const pids = mine.map(x => x.pid).filter((p, i, a) => a.indexOf(p) === i);
    if (!pids.length) return null;
    if (pids.length > 1) { await say('GrayCo: ' + WHICH + mine[0].code + ' your message (' + mine.slice(0, 4).map(x => x.code + ' ' + clip(x.job, 22)).join(', ') + '). Nothing was sent.'); return { handled: true, staff: email, portal: 'which' }; }
    code = mine[0].code; text = s(body);
  }
  if (!text) { await say('GrayCo: add your answer after the code, e.g. ' + code + ' your message. Nothing was sent.'); return { handled: true, staff: email, portal: 'empty', code }; }
  const x = st.codes[code];
  let users = []; try { users = arr((await _D.people()).users); } catch (e) {}
  const u = users.find(y => low(y.email) === email), author = s(u && u.name).replace(/\s+[—–-]+\s+\d+\s+jobs?\b.*$/, '') || s(who.name) || 'GrayCo';
  let id = null; try { id = await _D.post(x.pid, author, text.slice(0, 4000)); } catch (e) { id = null; }
  if (!id) { await say('GrayCo: that answer could not be posted in the portal — nothing was sent. Try again or answer in the CRM.'); return { handled: true, staff: email, portal: 'failed', code, pid: x.pid }; }
  await _D.kvCas(v => { const st2 = loadState(v); const c = st2.codes[code]; if (c) { c.replied = at; c.repliedBy = email; } return st2; }).catch(() => {});
  await say('GrayCo: ✓ Sent to ' + clip(s(x.cust) || 'the customer', 30) + ' in the portal');
  return { handled: true, staff: email, portal: 'posted', pid: x.pid, code, msg: id };
}

module.exports = { KEY, BUNDLE_MS, CODE_MS, NOCODE_MS, CODE_RE, WHICH, _D, queue, flush, inbound, claims, tokens, answerOf, assigned, textOne, textBundle, loadState };
