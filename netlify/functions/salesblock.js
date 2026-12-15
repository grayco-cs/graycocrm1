// netlify/functions/salesblock.js — patch SALESBLOCK: 🧹 Sales & spam + 🚫 Blocked (admins and the office only).
// Owner 11/01: "Don't let calls like this go through and block them." The filter itself is _lib/salesguard.js (every
// inbound path asks it); this is the CRM's side:
//   GET  ?list=1                → { held (waiting for review), done (the last 40 handled), block (the block list), counts, log }
//   GET  ?count=1               → { held: N } (the quiet "🧹 Sales & spam (N)" line on Leads)
//   POST ?act=block   { phone?, email?, domain?, id?, sig? } → add to the block list (sig: the signed link in an alert text)
//   POST ?act=unblock { phone?, email?, domain? }
//   POST ?act=notspam { id }    → "Not spam → make lead": the lead is filed (or let back into the Lead Inbox) and alerted as
//                                 usual; the sender is never filtered again (allow list)
//   POST ?act=dismiss { id }    → keep it as spam (off the list)
// patch SUBPITCH (owner 11/19): a sales pitch (kind 'sales', hidden) never shows in held / done — only in the audit log
//   GET ?list=1&audit=1 → + hidden: [the blocked sales pitches] (⚙ Admin settings → 🚫 Blocked; "Not spam → make lead" still works);
//   a sub / supplier looking for work (status 'sub') → subs: [...] (Leads → 🤝 Subs & suppliers; "Actually a customer lead" = notspam,
//   "Done" = dismiss); ?count=1 → { held, subs }.
// patch SPAM2 (owner 12/8): ?count=1 → + screened (pitches / job seekers screened out, a count only); ?list=1 → + screenedN;
//   ?list=1&screened=1 → + screened: [the newest 60] (Leads → 🧹 Sales & spam → 🔒 Screened out, "Actually a lead" = notspam).
// patch SUBSIGNUP (owner 12/15): POST ?act=invite { id } → the portal sign-up invite e-mail (_lib/subsignup.js; once per address ever)
//   → { ok, sent, already, hasAccount, error }. A new sub is invited automatically (salesguard hold()); items carry invitedAt / invitedBy.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const SGL = require('./_lib/salesguard.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function env(k){ return s(process.env[k]); }
function nowIso(){ return new Date().toISOString(); }
function L(){ return require('./bid-inbox.js')._lib; }
function T(){ return require('./bid-inbox.js')._test; }
function WI(){ return require('./website-intake.js')._lib; }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function cors(event){
  const allowed = (env('SITE_ORIGIN') || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const h = (event && event.headers) || {}, k = Object.keys(h).find(x => x.toLowerCase() === 'origin'), origin = s(k ? h[k] : '').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
function G(){ return SGL.def(); }
function slim(x){ const o = Object.assign({}, x); delete o.refile; o.canLead = !!(x.leadId || (x.refile && x.refile.f)); return o; }

async function makeLead(item, who){
  await G().allow({ phone: item.phone, email: item.email }, who.email);
  /* caught when it was already a lead (any source): let it back into the Lead Inbox and alert it now */
  if (item.leadId) {
    let rec = null;
    await L().kvCas(L().KV, v => { const l = arr(v), x = l.find(y => y && s(y.id) === s(item.leadId)); if (!x) return undefined;
      if (x.status === 'dismissed' && x.dismissedBy === 'Sales & spam filter') { x.status = 'new'; delete x.dismissedBy; delete x.dismissReason; }
      x.leadExtra = Object.assign({}, x.leadExtra, { notSpam: true, notSpamBy: low(who.email) }); x.updatedAt = nowIso(); rec = x; return l; });
    if (!rec) return { code: 404, body: { ok: false, error: 'That lead is no longer in the Lead Inbox — add it by hand.' } };
    let alerts = null; try { alerts = await WI().alertLead(rec); } catch (e) {}
    return { code: 200, body: { ok: true, leadId: s(rec.id), restored: true, alerted: !!alerts } };
  }
  const rf = item.refile;
  if (!rf || !rf.f) return { code: 409, body: { ok: false, error: 'This one cannot be made into a lead automatically — add it by hand (Leads → ＋).' } };
  const extra = Object.assign({}, rf.extra || {});
  extra.leadExtra = Object.assign({}, extra.leadExtra || {}, { notSpam: true, notSpamBy: low(who.email) });
  extra.notes = arr(extra.notes).concat(['Was held in 🧹 Sales & spam (' + s(item.why).slice(0, 160) + ') — marked "not spam" by ' + (s(who.name) || low(who.email)) + '.']);
  const r = await WI().fileLead(rf.f, extra);
  let alerts = null; if (r.action === 'added') { try { alerts = await WI().alertLead(r.rec); } catch (e) {} }
  if (item.via === 'sms' && item.phone) { try { await require('./missed-call.js')._test.stateCas(st => { st.owner[item.phone] = { lead: r.id, at: nowIso() }; return true; }); } catch (e) {} }   /* their next text joins this lead */
  return { code: 200, body: { ok: true, leadId: r.id, action: r.action, alerted: !!alerts } };
}

exports.handler = async function(event){
  event = event || {};
  const C = cors(event), qs = event.queryStringParameters || {}, m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return J(200, {}, C);
  const who = await T().staffAuth(event); if (!who.ok) return J(who.code || 401, { ok: false, error: who.error }, C);
  if (!(who.admin || who.office)) return J(403, { ok: false, error: 'Only an admin or the office can see Sales & spam and the block list.' }, C);
  try {
    if (m === 'GET' && qs.count) { const st = await G().store(); return J(200, { ok: true, held: st.list.filter(x => x.status === 'held' && !x.hidden).length, subs: st.list.filter(x => x.status === 'sub').length, screened: st.list.filter(x => x.hidden && x.status === 'held').length }, C); }   /* patch SPAM2: + screened (a count only — nobody is told) */
    if (m === 'GET' && qs.list) {
      const st = await G().store(), block = await G().blockList(true), shown = st.list.filter(x => !x.hidden);
      const held = shown.filter(x => x.status === 'held').reverse().map(slim);
      const subs = shown.filter(x => x.status === 'sub').reverse().map(slim);
      const done = shown.filter(x => x.status !== 'held' && x.status !== 'sub').sort((a, b) => s(b.doneAt || b.at).localeCompare(s(a.doneAt || a.at))).slice(0, 40).map(slim);
      const out = { ok: true, held, subs, done, block, counts: st.counts, hiddenN: st.list.filter(x => x.hidden).length, log: st.log.slice(-150).reverse() };
      if (qs.audit) out.hidden = st.list.filter(x => x.hidden).reverse().map(slim);
      /* patch SPAM2: the screened pitches / job seekers still waiting (newest 60) for the 🧹 list's "🔒 Screened out" section */
      out.screenedN = st.list.filter(x => x.hidden && x.status === 'held').length;
      if (qs.screened) out.screened = st.list.filter(x => x.hidden && x.status === 'held').reverse().slice(0, 60).map(slim);
      return J(200, out, C);
    }
    if (m !== 'POST') return J(400, { ok: false, error: 'Bad request.' }, C);
    let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
    const act = s(qs.act || b.act);
    const findItem = async () => (await G().store()).list.find(x => x.id === s(b.id)) || null;
    if (act === 'block') {
      const item = b.id ? await findItem() : null;
      const phone = SGL.cleanBlock({ phones: [b.phone || (item && item.phone)] }).phones[0] || '';
      const email = low(b.email || (item && item.email));
      const domain = low(b.domain);
      if (s(b.sig) && !SGL.sigOk(phone, b.sig)) return J(400, { ok: false, error: 'That block link is not valid — block the number from the CRM instead.' }, C);
      if (!phone && !email && !domain) return J(400, { ok: false, error: 'Add a 10-digit phone number, an e-mail address or a domain.' }, C);
      if (/(^|[@.])grayco-cs\.com$/.test(email || domain)) return J(400, { ok: false, error: 'GrayCo addresses cannot be blocked.' }, C);
      const block = await G().block({ phone, email, domain }, who.email);
      if (item) await G().setStatus(item.id, 'blocked', who.email);
      return J(200, { ok: true, block, blocked: { phone, email, domain } }, C);
    }
    if (act === 'blocksender') { const r = await blockSender(b, who); return J(r.code, r.body, C); }   /* patch APPRFAST */
    if (act === 'undoblock') { const r = await undoBlock(b, who); return J(r.code, r.body, C); }
    if (act === 'unblock') {
      const block = await G().unblock({ phone: b.phone, email: b.email, domain: b.domain }, who.email);
      return J(200, { ok: true, block }, C);
    }
    if (act === 'invite') {   /* patch SUBSIGNUP: 📨 Invite to portal — the server e-mails the sign-up invite from portal@ (never a staff mailbox) */
      const item = await findItem(); if (!item) return J(404, { ok: false, error: 'Not found — refresh the list.' }, C);
      const r = await require('./_lib/subsignup.js').send(item, who.email, { guard: G() });
      return J(r.ok || r.already || r.hasAccount ? 200 : (r.blocked || r.skipped ? 409 : 503), Object.assign({ ok: !!r.ok, sent: !!r.sent, already: !!r.already, hasAccount: !!r.hasAccount }, r), C);
    }
    if (act === 'notspam' || act === 'dismiss') {
      const item = await findItem(); if (!item) return J(404, { ok: false, error: 'Not found — refresh the list.' }, C);
      if (act === 'dismiss') { await G().setStatus(item.id, 'dismissed', who.email); return J(200, { ok: true }, C); }
      if (item.status === 'lead') return J(200, { ok: true, leadId: s(item.leadMade), already: true }, C);
      const r = await makeLead(item, who);
      if (r.body.ok) await G().setStatus(item.id, 'lead', who.email, { leadMade: s(r.body.leadId) });
      return J(r.code, r.body, C);
    }
    return J(400, { ok: false, error: 'Bad request.' }, C);
  } catch (e) { return J(503, { ok: false, error: 'Busy — try again (' + s(e && e.message) + ').' }, C); }
};
/* ── patch APPRFAST (owner 12/11, a marketing vendor's lead seen again and again: "want to be able to block someone from sending more
   than 1 or any duplicates") — ⛔ Block sender from a lead / an approval card (Admin / Office, by role): this e-mail, this phone or the
   whole domain (never a free-mail domain). A phone that is a known customer's or staff's is refused. The block list is the one every
   intake already asks (website form, leads@, lead sources, texts, calls). Every open lead (Lead Inbox) and waiting card from that sender
   is archived at once (nothing sent, never deleted); Undo puts back exactly what this block archived. ── */
function digits(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
async function knownPhone(ph){
  if (digits(ph).length !== 10) return '';
  let d = null; try { d = await require('./portal.js')._core.crmData(true); } catch (e) { return ''; }
  const hit = v => digits(v) === ph;
  const L = k => { let v = d && d[k]; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return arr(v); };
  if (L('users').some(u => u && [u.phone, u.cell, u.mobile, u.workPhone].some(hit))) return 'staff';
  if (L('customers').some(c => c && ([c.phone, c.cell, c.mobile, c.altPhone].some(hit) || arr(c.contacts).some(x => x && hit(x.phone))))) return 'customer';
  if (L('projects').some(p => p && [p.clientPhone, p.customerPhone, p.phone].some(hit))) return 'customer';
  return '';
}
function senderMatch(w, email, phone){
  const em = low(email), dom = em.indexOf('@') > 0 ? em.slice(em.indexOf('@') + 1) : '', ph = digits(phone);
  return (!!w.email && em === w.email) || (!!w.phone && ph === w.phone) || (!!w.domain && !!dom && (dom === w.domain || dom.slice(-(w.domain.length + 1)) === '.' + w.domain));
}
async function blockSender(b, who){
  const w = { email: low(b.email), phone: digits(b.phone), domain: low(b.domain).replace(/^@/, '') };
  if (w.phone && w.phone.length !== 10) return { code: 400, body: { ok: false, error: 'A phone block needs a 10-digit number.' } };
  if (!w.email && !w.phone && !w.domain) return { code: 400, body: { ok: false, error: 'Pick the e-mail, the phone or the domain to block.' } };
  if (w.domain && SGL.FREE.test(w.domain)) return { code: 400, body: { ok: false, freeMail: true, error: w.domain + ' is a free e-mail service — block this one e-mail address instead.' } };
  if (/(^|[@.])grayco-cs\.com$/.test(w.email || w.domain)) return { code: 400, body: { ok: false, error: 'GrayCo addresses cannot be blocked.' } };
  if (w.phone) { const k = await knownPhone(w.phone); if (k) return { code: 409, body: { ok: false, refused: true, known: k, error: '⚠ Not blocked: that number belongs to a ' + (k === 'staff' ? 'GrayCo staff member' : 'known customer') + '. Block the e-mail instead, or check the lead.' } }; }
  await G().block({ phone: w.phone, email: w.email, domain: w.domain }, who.email);
  const token = 'BU' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at = nowIso(), by = s(who.name) || low(who.email);
  const why = 'blocked sender (' + [w.email, w.phone, w.domain && '@' + w.domain].filter(Boolean).join(', ') + ') by ' + by;
  const leads = [], cards = [];
  try { await L().kvCas(L().KV, v => { const l = arr(v); let n = 0; leads.length = 0;
    l.forEach(x => { if (!x || x.status === 'dismissed' || x.status === 'converted') return; const c = x.contact || {}; if (!senderMatch(w, c.email || x.email, c.phone || x.phone)) return;
      leads.push({ id: s(x.id), was: s(x.status) }); x.blockArch = { token, was: s(x.status), at, by }; x.status = 'dismissed'; x.dismissedBy = 'Sales & spam filter'; x.dismissReason = 'sales: ' + why; x.leadExtra = Object.assign({}, x.leadExtra || {}, { sgKind: 'sales' }); x.updatedAt = at; n++; });
    return n ? l : undefined; }); } catch (e) {}
  try { const C = require('./portal.js')._core; await C.kvListUpdate(C.AQ_KEY, l => { let n = 0; cards.length = 0;
    l.forEach(x => { if (!x || x.status !== 'waiting') return; const m = x.meta || {}; if (!senderMatch(w, m.email || (x.channel === 'sms' ? '' : x.to), m.phone || (x.channel === 'sms' ? x.to : ''))) return;
      cards.push({ id: s(x.id), was: s(x.status) }); x.spam = { by, email: low(who.email), at, was: s(x.status), token, blocked: true }; x.status = 'rejected'; x.rejectedBy = by; x.rejectedEmail = low(who.email); x.rejectedAt = at; x.reason = '⛔ ' + why + ' — archived, nothing sent'; x.noResubmit = true; x.updatedAt = at; n++; });
    return n ? { list: l, check: () => true, result: n } : null; }); } catch (e) {}
  try { await G().record({ decision: 'blocked', via: 'crm', phone: w.phone, email: w.email, why: why + ' — ' + leads.length + ' lead(s), ' + cards.length + ' card(s) archived' }); } catch (e) {}
  return { code: 200, body: { ok: true, blocked: w, archived: { leads: leads.length, cards: cards.length }, undo: { token, who: w, leads: leads.map(x => x.id), cards: cards.map(x => x.id) } } };
}
async function undoBlock(b, who){
  const u = b && b.undo && typeof b.undo === 'object' ? b.undo : null, token = s(u && u.token);
  if (!/^BU[a-z0-9]{6,}$/.test(token)) return { code: 400, body: { ok: false, error: 'Nothing to undo.' } };
  const w = u.who || {};
  await G().unblock({ phone: w.phone, email: w.email, domain: w.domain }, who.email);
  let nl = 0, nc = 0; const at = nowIso();
  try { await L().kvCas(L().KV, v => { const l = arr(v); nl = 0; l.forEach(x => { if (!x || !x.blockArch || x.blockArch.token !== token) return; x.status = x.blockArch.was || 'new'; delete x.dismissedBy; delete x.dismissReason; x.leadExtra = Object.assign({}, x.leadExtra || {}, { notSpam: true, sgKind: '' }); x.blockUndone = { at, by: low(who.email) }; delete x.blockArch; x.updatedAt = at; nl++; }); return nl ? l : undefined; }); } catch (e) {}
  try { const C = require('./portal.js')._core; await C.kvListUpdate(C.AQ_KEY, l => { nc = 0; l.forEach(x => { if (!x || !x.spam || x.spam.token !== token || x.status !== 'rejected') return; x.status = x.spam.was || 'waiting'; x.spamUndone = Object.assign({}, x.spam, { undoneAt: at }); delete x.spam; delete x.noResubmit; delete x.rejectedBy; delete x.rejectedEmail; delete x.rejectedAt; delete x.reason; x.updatedAt = at; nc++; }); return nc ? { list: l, check: () => true, result: nc } : null; }); } catch (e) {}
  return { code: 200, body: { ok: true, unblocked: w, restored: { leads: nl, cards: nc } } };
}
exports._t = { makeLead, blockSender, undoBlock, knownPhone };
