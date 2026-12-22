/* ============================================================================
   GrayCo — 📣 COMPANY NOTICE BY TEXT (patch COMPNOTICE).   netlify/functions/_lib/compnotice.js

   Owner 12/21: "Be able to send notice that goes to all employees from the GrayCo text: if I text 'company notice:' then that will
   auto send to everyone so the company can know. This will be for marketing days, holidays, important / urgent things the company
   needs to know etc."

   Called by missed-call.js (the Twilio text webhook) BEFORE the other staff text paths (STAFFLEAD, TEXTIN …).
   TRIGGER: a text that starts with "company notice:" / "notice to all:" / "all staff:" (any case; ":" or a dash). The rest is the notice;
     a photo on the text is kept (CRM files) and goes with it (a link in the texts, shown on the CRM card).
   WHO MAY SEND (by ROLE, never a name): the sender's phone is on exactly ONE active GrayCo staff record and that person is an Admin /
     Owner (role Admin, pay type Owner, gc_staff admin, an owner slot) or holds the Office Manager role / title / profile.
     Other GrayCo staff → "GrayCo: Only an admin can send a company notice." Not staff (customers, subs, unknown) → null (their text
     goes on exactly as before — nothing new is ever sent to a customer or a sub).
   SAFETY:
     · nothing goes out on the first text: "GrayCo: Send this notice to N employees? Reply YES within 10 min." — YES sends it,
       NO / no answer in 10 minutes sends nothing ("YES" later → "That notice expired — text it again.");
     · the same notice words within 1 hour are not sent twice;
     · a Twilio retry of one text is handled once (MessageSid).
   DELIVERY (YES): every ACTIVE employee on the staff list (gc_kv "users" @grayco-cs.com, active, not departed; gc_staff active ≠ false
     — never subs, customers, inactive / archived staff), except the sender:
     · one text "GrayCo notice: <words>" from the staff alerts number (TWILIO_FROM_ALERTS, else TWILIO_FROM) to their cell (the 🔔
       "📱 Cell for texts" number first, else the people list). A typed notice from an owner is a MANUAL text (tag 'manual'): it is
       exempt from quiet hours and from data-entry mode (owner rule: manual texts are exempt) and goes right away. Never to a phone that
       texted STOP. Sent one by one through the existing send helper (missed-call sendSms) with a short gap (Twilio queues the rest);
       the work runs in the background function (textin-background) so the text webhook never times out;
     · a "📣 Notices" card in each person's ✅ Approvals inbox (apprinbox card, kind "notices", only that person, low risk,
       "✓ Got it" marks it read) — someone with no cell / STOP still sees the notice there;
     · the history (gc_lead_inbox_kv "gc_company_notices": who sent it, when, the words, how many got it, who could not) —
       shown to admins / the Office Manager in the Approvals inbox → "📣 Company notices" (appr-inbox op notices).
   ANSWER to the sender after sending: "GrayCo: Notice sent to N employees." (+ " M couldn't get it by text (names) — it's in their
     CRM Approvals.").
   Tests: tools/tests/test_COMPANYNOTICE.mjs.
   ========================================================================== */
'use strict';
const crypto = require('crypto');

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function staffEmail(e){ return /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(e)); }
function hash(v){ return crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 16); }
function env(k){ return s(process.env[k]); }
function L(){ return require('../bid-inbox.js')._lib; }
function MC(){ return require('../missed-call.js')._test; }
function core(){ return require('../portal.js')._core; }
function SA(){ return require('./smsalert.js'); }

const KEY = 'gc_company_notices', CONFIRM_MS = 10 * 60e3, DEDUPE_MS = 60 * 60e3, KEEP = 300;
const TRIGGER = /^\s*(?:company\s+notice|notice\s+to\s+all|all\s+staff)\s*(?::|-|–|—)\s*/i;
const YES = /^\s*(?:yes|y|yes send|yes send it|send|send it)\s*[.!]*\s*$/i;
const NO = /^\s*(?:no|n|nope|don'?t send|do not send)\s*[.!]*\s*$/i;
const PREFIX = 'GrayCo notice: ';

/* ── dependencies (tests swap these) ── */
const _D = {
  now: () => Date.now(),
  sleep: ms => new Promise(r => setTimeout(r, ms)),
  gapMs: 120,
  kvGet: k => L().kvGet(k),
  kvCas: (k, f) => L().kvCas(k, f),
  people: async () => SA()._D.people(),   /* { users (gc_kv users), staff (gc_staff) } */
  alerts: async () => { try { return SA().settings(await L().kvGet(SA().KEY)); } catch (e) { return { people: {} }; } },
  optouts: async () => { try { return obj((await MC().stateGet()).optout); } catch (e) { return {}; } },
  media: async url => require('./textin.js')._D.media(url),
  store: (buf, type, name) => L().storeFile(buf, type, name),
  sign: async (ref, secs) => {
    const m = /^sb:crm-files\/(.+)$/.exec(s(ref)); if (!m) return '';
    try {
      const r = await fetch(L().sbUrl() + '/storage/v1/object/sign/crm-files/' + m[1].split('/').map(encodeURIComponent).join('/'), { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, L().svcH()), body: JSON.stringify({ expiresIn: secs || 30 * 864e2 }) });
      if (!r.ok) return '';
      const j = await r.json(); const u = s(j.signedURL || j.signedUrl);
      return u ? (/^https:/.test(u) ? u : L().sbUrl() + '/storage/v1' + (u[0] === '/' ? '' : '/') + u) : '';
    } catch (e) { return ''; }
  },
  /* a person typed this notice: a manual text (quiet hours / data-entry mode exempt) from the staff alerts number */
  sms: (ph, body, from) => require('./custquiet.js').run('manual', () => MC().sendSms(ph, body, from)),
  /* the answer to the sender's own text */
  reply: (ph, body, from) => require('./custquiet.js').run('staff', () => MC().sendSms(ph, body, from), { answer: true }),
  card: c => require('./apprinbox.js').addCard(c),
  handOff: async id => {
    const base = (env('URL') || env('DEPLOY_PRIME_URL')).replace(/\/$/, ''), key = env('TWILIO_AUTH_TOKEN');
    if (!base || !key || env('TEXTIN_INLINE') === '1') return false;
    const raw = JSON.stringify({ type: 'compnotice', id }), ts = String(Date.now());
    const sig = crypto.createHmac('sha256', 'textin-handoff:' + key).update(ts + '.' + raw, 'utf8').digest('hex');   /* the same signature textin-background checks */
    try { const r = await fetch(base + '/.netlify/functions/textin-background', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-ti-ts': ts, 'x-ti-sig': sig }, body: raw }); return r.status === 202 || r.ok; }
    catch (e) { return false; }
  }
};
function fromNum(){ return env('TWILIO_FROM_ALERTS') || env('TWILIO_FROM'); }

/* ── the staff list (by role, never a name) ── */
const FIELDS = ['phone', 'cell', 'mobile', 'cellPhone', 'smsPhone', 'notifyPhone', 'textPhone', 'workPhone', 'phoneNumber'];
const NOT_STAFF = /\b(sub|subcontractor|customer|client|vendor|supplier|homeowner|agency|portal)\b/i;
function activeUser(u){
  if (!u || !staffEmail(u.email) || u.isSub || u.isCustomer || u.archived === true) return false;
  let ok = true; try { ok = require('./people.js').isActive(u); } catch (e) { ok = u.active !== false; }
  return ok && !NOT_STAFF.test([u.role, u.profile, u.type, u.kind].map(x => typeof x === 'string' ? x : '').join(' '));
}
function roleText(u){ return [u.role, typeof u.profile === 'string' ? u.profile : '', u.title, u.jobTitle, u.position].map(low).join(' | '); }
/* → [{ email, name, phone, phones[], admin, officeMgr }] — every active employee */
async function staff(){
  const pp = obj(await _D.people()), users = arr(pp.users), st = arr(pp.staff);
  let cells = {}; try { const set = obj(await _D.alerts()); Object.keys(obj(set.people)).forEach(e => { const d = phone10(obj(set.people[e]).phone); if (d.length === 10) cells[low(e)] = d; }); } catch (e) { cells = {}; }
  let owners = [];
  try { const OW = require('./owners.js'); let saved = null; try { saved = await _D.kvGet(OW.KEY); } catch (e) {} owners = arr(OW.everyone(users, st, saved)).map(x => low(typeof x === 'string' ? x : x.email)); } catch (e) { owners = []; }
  const gs = {}; st.forEach(r => { if (r && staffEmail(r.email)) gs[low(r.email)] = r; });
  const by = {};
  users.forEach(u => {
    const e = low(u && u.email); if (!staffEmail(e)) return;
    if (!activeUser(u)) return;   /* an inactive duplicate record never hides the active one */
    const g = gs[e]; if ((by[e] && by[e].off) || (g && (g.active === false || g.archived === true))) { by[e] = { off: true }; return; }
    const pr = obj(u.profile), phones = FIELDS.map(f => phone10(u[f])).concat(['phone', 'cell', 'mobile'].map(f => phone10(pr[f]))).filter(d => d.length === 10);
    if (cells[e]) phones.unshift(cells[e]);
    const prev = by[e] && !by[e].off ? by[e] : null, t = roleText(u) + ' | ' + low(g && g.role);
    const x = { email: e, name: s(u.name) || (prev && prev.name) || e, phones: Array.from(new Set((prev ? prev.phones : []).concat(phones))),
      admin: !!(prev && prev.admin) || /^admin$/i.test(s(u.role)) || low(u.payType) === 'owner' || low(g && g.role) === 'admin' || owners.indexOf(e) >= 0,
      officeMgr: !!(prev && prev.officeMgr) || /\boffice\s*manager\b/.test(t) };
    x.phone = cells[e] || x.phones[0] || '';
    by[e] = x;
  });
  return Object.keys(by).map(e => by[e]).filter(x => !x.off);
}
function senderOf(list, ph){
  ph = phone10(ph); if (ph.length !== 10) return null;
  const hits = list.filter(x => x.phones.indexOf(ph) >= 0);
  return hits.length === 1 ? hits[0] : null;
}
function canSend(x){ return !!x && (x.admin || x.officeMgr); }

/* ── the store ── */
function loadSt(v){ const st = obj(v); st.pending = obj(st.pending); st.list = arr(st.list); st.seen = obj(st.seen); return st; }
async function stGet(){ try { return loadSt(await _D.kvGet(KEY)); } catch (e) { return loadSt(null); } }
async function stCas(fn){ let out; const r = await _D.kvCas(KEY, v => { const st = loadSt(v); out = fn(st); return out === undefined ? undefined : st; }); return { ok: !!(r && r.ok !== false), out }; }
function norm(t){ return low(t).replace(/[^a-z0-9]+/g, ' ').trim(); }
function hm(ms){ const d = new Date(ms), f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' }); return f.format(d); }

async function say(p, text){ const to = phone10(p.To); try { return await _D.reply(phone10(p.From), text, to.length === 10 ? '+1' + to : ''); } catch (e) { return { ok: false }; } }
async function keepFiles(p, at){
  const n = Math.min(3, Math.max(0, parseInt(p.NumMedia, 10) || 0)), files = [];
  for (let i = 0; i < n; i++) {
    let type = low(s(p['MediaContentType' + i]).split(';')[0]); if (!/^image\//.test(type)) continue;
    let r = null; try { r = await _D.media(s(p['MediaUrl' + i])); } catch (e) { r = null; }
    if (!r || !r.ok || !r.buf || !r.buf.length) continue;
    if (type === 'image/jpg') type = 'image/jpeg';
    const name = 'Company notice photo ' + at.slice(0, 10) + (n > 1 ? ' ' + (files.length + 1) : '') + '.' + ((type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg');
    let st = null; try { st = await _D.store(r.buf, type, name); } catch (e) { st = null; }
    if (st && st.stored && st.ref) files.push({ name, type, size: r.buf.length, ref: st.ref });
  }
  return files;
}

/* ── the text webhook ── */
async function inbound(p){
  p = p || {};
  const body = s(p.Body), ph = phone10(p.From), trig = TRIGGER.test(body), yes = YES.test(body), no = NO.test(body);
  if ((!trig && !yes && !no) || ph.length !== 10) return null;
  const nowMs = _D.now(), at = new Date(nowMs).toISOString(), sid = s(p.MessageSid || p.SmsSid);
  if (!trig) {   /* YES / NO: only when this phone has a notice waiting for it */
    const st0 = await stGet(), pend = st0.pending[ph];
    if (!pend) return null;
    if (sid && st0.seen[sid]) return { handled: true, notice: true, skipped: 'already handled' };
    const expired = nowMs - Date.parse(pend.at || 0) > CONFIRM_MS;
    let claimed = null;
    await stCas(st => { const x = st.pending[ph]; if (!x || x.id !== pend.id) return undefined; delete st.pending[ph]; if (sid) st.seen[sid] = at;
      if (yes && !expired) { claimed = Object.assign({}, x, { status: 'confirmed', confirmedAt: at }); st.list.push(claimed); st.list = st.list.slice(-KEEP); }
      else st.list = st.list.concat([Object.assign({}, x, { status: expired ? 'expired' : 'cancelled', closedAt: at })]).slice(-KEEP);
      return true; });
    const out = { handled: true, notice: true, id: pend.id };
    if (no) { out.action = expired ? 'expired' : 'cancelled'; out.reply = 'GrayCo: Notice not sent.'; out.sent = await say(p, out.reply); return out; }
    if (expired || !claimed) { out.action = 'expired'; out.reply = 'GrayCo: That notice expired — nothing was sent. Text it again.'; out.sent = await say(p, out.reply); return out; }
    out.action = 'confirmed';
    if (await _D.handOff(pend.id)) { out.background = true; return out; }
    out.delivery = await deliver(pend.id);
    return out;
  }
  /* "company notice: …" */
  let list = []; try { list = await staff(); } catch (e) { return null; }
  const who = senderOf(list, ph); if (!who) return null;   /* not GrayCo staff: the text goes on as before (never a new text to a customer / sub) */
  const st0 = await stGet();
  if (sid && st0.seen[sid]) return { handled: true, notice: true, skipped: 'already handled' };
  const out = { handled: true, notice: true, by: who.email };
  const answer = async t => { out.reply = t; out.sent = await say(p, t); return out; };
  if (sid) await stCas(st => { st.seen[sid] = at; const k = Object.keys(st.seen); if (k.length > 200) k.sort((a, b) => s(st.seen[a]).localeCompare(s(st.seen[b]))).slice(0, k.length - 200).forEach(x => { delete st.seen[x]; }); return true; });
  if (!canSend(who)) { out.action = 'refused'; return answer('GrayCo: Only an admin can send a company notice.'); }
  const text = clip(body.replace(TRIGGER, '').replace(/\s+/g, ' '), 1400);
  const files = await keepFiles(p, at);
  if (!text && !files.length) { out.action = 'empty'; return answer('GrayCo: Nothing to send — put the notice after "company notice:".'); }
  const dup = st0.list.find(x => x && /^(confirmed|sending|sent)$/.test(s(x.status)) && norm(x.text) === norm(text) && nowMs - Date.parse(x.confirmedAt || x.at || 0) < DEDUPE_MS);
  if (dup) { out.action = 'duplicate'; return answer('GrayCo: That notice already went out at ' + hm(Date.parse(dup.confirmedAt || dup.at)) + ' — not sent again.'); }
  const to = list.filter(x => x.email !== who.email), n = to.length;
  if (!n) { out.action = 'nobody'; return answer('GrayCo: There is nobody on the staff list to send it to.'); }
  const id = 'CN' + nowMs.toString(36) + hash(ph + '|' + text + '|' + at).slice(0, 6);
  const rec = { id, text, files, by: who.name, byEmail: who.email, byPhone: ph, at, n, status: 'waiting' };
  const w = await stCas(st => { st.pending[ph] = rec; return true; });
  if (!w.ok) { out.action = 'failed'; return answer('GrayCo: Not sent — the notice could not be saved. Try again.'); }
  out.action = 'confirm'; out.id = id; out.n = n;
  return answer('GrayCo: Send this notice to ' + n + ' employee' + (n === 1 ? '' : 's') + '? Reply YES within 10 min.' + (text.length > 480 ? ' (Long: texts show the start; the whole notice is in the CRM.)' : ''));
}

/* ── YES: the delivery (the background function, or inline) ── */
async function deliver(id){
  const nowMs = _D.now(), at = new Date(nowMs).toISOString();
  let rec = null;
  await stCas(st => { const x = st.list.find(y => y && y.id === id); if (!x || x.status !== 'confirmed') return undefined; x.status = 'sending'; x.sendingAt = at; rec = Object.assign({}, x); return true; });
  if (!rec) return { ok: false, skipped: 'not waiting to send' };
  let list = []; try { list = await staff(); } catch (e) { list = []; }
  const to = list.filter(x => x.email !== rec.byEmail);
  const optout = await _D.optouts();
  let link = ''; if (arr(rec.files).length) { try { link = await _D.sign(rec.files[0].ref); } catch (e) { link = ''; } }
  const tail = link ? ' Photo: ' + link : '';
  const body = PREFIX + clip(rec.text || '(photo)', Math.max(80, 590 - PREFIX.length - tail.length)) + tail;
  const res = [];
  for (let i = 0; i < to.length; i++) {
    const x = to[i], r = { email: x.email, name: x.name, texted: false, card: false };
    try { const c = await _D.card({ key: 'notice:' + id + ':' + hash(x.email).slice(0, 10), kind: 'notices', emails: [x.email], risk: 'low',
      title: '📣 Notices: ' + clip(rec.text || 'Photo', 140), sub: 'Company notice from ' + clip(rec.by, 40) + ' · ' + hm(Date.parse(rec.confirmedAt || rec.at)),
      onApprove: 'Marks it read', where: 'Company notices', meta: { notice: true, noticeId: id, text: clip(rec.text, 1400), by: clip(rec.by, 60), at: rec.confirmedAt || rec.at, photo: link || undefined, audience: 'internal', certain: true } });
      r.card = !!(c && c.ok); } catch (e) { r.card = false; }
    if (!x.phone) r.why = 'no cell on file';
    else if (optout[x.phone]) r.why = 'texted STOP';
    else {
      if (i && _D.gapMs) await _D.sleep(_D.gapMs);   /* a short gap between texts (Twilio queues beyond its rate) */
      let a = null; try { a = await _D.sms(x.phone, body, fromNum()); } catch (e) { a = { ok: false, why: s(e && e.message) }; }
      r.texted = !!(a && a.ok); if (!r.texted) r.why = clip((a && (a.why || (a.status ? 'text error ' + a.status : ''))) || 'the text did not go', 60);
    }
    res.push(r);
  }
  const sent = res.filter(r => r.texted).length, failed = res.filter(r => !r.texted);
  await stCas(st => { const x = st.list.find(y => y && y.id === id); if (!x) return undefined; Object.assign(x, { status: 'sent', sentAt: new Date(_D.now()).toISOString(), n: res.length, texted: sent, cards: res.filter(r => r.card).length,
    failed: failed.map(r => ({ name: r.name, email: r.email, why: r.why })) }); return true; });
  const msg = 'GrayCo: Notice sent to ' + sent + ' employee' + (sent === 1 ? '' : 's') + '.' + (failed.length ? ' ' + failed.length + ' couldn\'t get it by text (' + clip(failed.slice(0, 4).map(r => r.name.split(/\s+/)[0]).join(', ') + (failed.length > 4 ? ' …' : ''), 80) + ') — it\'s in their CRM Approvals.' : '');
  let ans = null; try { ans = await _D.reply(rec.byPhone, msg, fromNum()); } catch (e) { ans = { ok: false }; }
  return { ok: true, id, n: res.length, texted: sent, failed: failed.length, reply: msg, replied: !!(ans && ans.ok), results: res };
}

/* ── the history (admins + the Office Manager; appr-inbox op notices) ── */
async function history(who){
  let list = []; try { list = await staff(); } catch (e) { list = []; }
  const me = list.find(x => x.email === low(who && who.email));
  if (!(who && who.admin) && !canSend(me)) return { status: 403, out: { ok: false, error: 'Only an admin or the Office Manager sees the company notices.' } };
  const st = await stGet();
  const rows = st.list.slice().reverse().slice(0, 100).map(x => ({ id: x.id, text: x.text, by: x.by, at: x.confirmedAt || x.at, sentAt: x.sentAt || '', status: x.status, n: x.n || 0, texted: x.texted || 0,
    failed: arr(x.failed).map(f => ({ name: f.name, why: f.why })), photo: arr(x.files).length > 0 }));
  return { status: 200, out: { ok: true, notices: rows } };
}

module.exports = { inbound, deliver, history, staff, senderOf, canSend, TRIGGER, KEY, _D };
