// netlify/functions/_lib/subreacct.js — patch SUBREACCT (owner 12/9: "One sub is having an issue getting into his account. Can he have
// an option to make another account with the same e-mail? If they try to do that, send it for Owner approval of making a new account.")
//
// The bid site's sign-up, when the e-mail already has a (confirmed) account, offers [Reset password] [Request a new account]. A request:
//   · is the normal sign-up form; it makes NO account — one row in sp_rows collection 'reacct' (status 'pending'); the password they
//     chose is kept only encrypted (AES-256-GCM, a key made from the server's service key), and is wiped the moment an owner decides;
//   · shows as a card in the CRM's ✅ Approvals for the OWNERS only (by role — sub-accounts.js needAdmin; never by name; no text and no
//     e-mail to anyone): the old account (company, trades, last sign-in, papers on file) next to the request, ✅ Approve / ✕ Deny;
//   · the bid site asks for the answer with the request's own key (kept in that browser) — nobody else can read it.
// ✅ Approve (an owner, sub-accounts.js reacct-decide):
//   · the OLD sign-in is archived, never deleted: its Supabase login moves to a private placeholder address and is turned off (ban),
//     and a copy of the old profile goes to collection 'acctarch' (kept for good);
//   · a NEW Supabase sign-in is made with the same e-mail and the password from the request;
//   · the account record (profile id) stays the same, so the company link (crmSubId / the CRM Subs record), trades (old + new),
//     papers (W-9 / COI — subdocs by profile id), bid history, invites and job assignments all stay on it — nothing moves, nothing is lost;
//   · the new sign-in must confirm the mailbox first (anyone can type an e-mail; only its owner gets the link): ONE transactional
//     e-mail "Your new account is ready" carries the confirm link (the SIGNUPVERIFY link — no text code for these), and the bid site
//     shows the same news first (portal-first).
// ✕ Deny: the bid site shows "Request not approved — call the office". Nothing else changes.
'use strict';
const crypto = require('crypto');
const COLL = 'reacct', ARCH = 'acctarch';
const OFFICE_PHONE = '901-585-0944';
const BAN = '876000h';
const ARCH_DOMAIN = 'archived.grayco-cs.com';
const READY_MS = 72 * 3600e3;   /* the confirm link in "Your new account is ready" works 3 days */

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function clip(v, n){ return s(v).slice(0, n || 200); }
function okEmail(e){ return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s(e)) && s(e).length <= 200; }
function Fail(status, message, extra){ const e = new Error(message); e.status = status; if (extra) e.extra = extra; return e; }
function SP(){ return require('../subportal.js')._hub; }
function SV(){ return require('../subportal.js')._sv; }
function sbUrl(){ return (process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function H(){ const k = svcKey(); return { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }; }
function sha(v){ return crypto.createHash('sha256').update(s(v)).digest('hex'); }
function same(a, b){ a = s(a); b = s(b); return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b)); }

/* ── the password while the request waits: encrypted, never logged, wiped on the decision ── */
function key(){ return crypto.createHash('sha256').update('gc-reacct-pw|' + (svcKey() || 'no-key')).digest(); }
function seal(pw){ const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key(), iv); const ct = Buffer.concat([c.update(String(pw), 'utf8'), c.final()]);
  return [iv.toString('base64'), c.getAuthTag().toString('base64'), ct.toString('base64')].join('.'); }
function unseal(v){ try { const p = s(v).split('.'); if (p.length !== 3) return ''; const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(p[0], 'base64')); d.setAuthTag(Buffer.from(p[1], 'base64'));
  return Buffer.concat([d.update(Buffer.from(p[2], 'base64')), d.final()]).toString('utf8'); } catch (e) { return ''; } }

/* ── what is shown of a request (never the password, the key or the confirm hash) ── */
function view(r){
  const n = r.new || {};
  return { id: s(r.id), status: s(r.status), at: s(r.createdAt), oldId: s(r.oldId), decidedAt: s(r.decidedAt), decidedBy: s(r.decidedBy), note: s(r.note),
    request: { name: s(n.name), company: s(n.company), contactTitle: s(n.contactTitle), city: s(n.businessCity), state: s(n.businessState), trades: arr(n.trades).map(s).filter(Boolean), lang: n.lang === 'es' ? 'es' : 'en', phoneSame: !!r.phoneSame, why: s(r.why) } };
}
async function rowsOf(filter){
  const H2 = SP();
  return (await H2.listRows([H2.eq('collection', COLL)]).catch(function(){ return []; })).map(function(x){ return x.data || {}; }).filter(function(d){ return d && d.id && (!filter || filter(d)); });
}
async function save(r, by){ const H2 = SP(); await H2.upsertRows([H2.rowFor(COLL, r)], by || r.email); }

/* ═══ the bid site (no sign-in) ═══ */
/* request { email, password, profile, why? } → { ok, requestId, key, status:'pending' } — only for an e-mail that HAS a confirmed account */
async function request(body){
  const H2 = SP(), email = low(body.email), pw = String(body.password == null ? '' : body.password);
  const p = body.profile && typeof body.profile === 'object' ? body.profile : {};
  if (!okEmail(email)) throw Fail(400, 'Please enter a valid e-mail address.');
  if (pw.length < 8) throw Fail(400, 'The password must be at least 8 characters.');
  if (pw.length > 72) throw Fail(400, 'Use 72 characters or fewer for the password.');
  if (!s(p.name) || !s(p.company)) throw Fail(400, 'Please fill all required fields (marked with *).');
  const row = (await H2.listRows([H2.eq('collection', 'users'), H2.eq('email', email)]))[0], old = row && row.data;
  if (!old || (old.role !== 'sub' && old.role !== 'supplier')) throw Fail(404, 'That e-mail has no bid-site account yet — use Sign up instead.');
  if (SV().svUnconfirmed(old)) throw Fail(409, 'That sign-up is waiting for its e-mail to be confirmed. Check your e-mail for the GrayCo link, or sign up again to get a new one.');
  const open = await rowsOf(function(d){ return low(d.email) === email && d.status === 'pending'; });
  const now = new Date().toISOString(), k = crypto.randomBytes(24).toString('base64url');
  const digits = function(v){ return s(v).replace(/\D/g, ''); };
  const req = open[0] ? Object.assign({}, open[0]) : { id: 'ra_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), email: email, createdAt: now, log: [] };
  Object.assign(req, {
    status: 'pending', oldId: s(old.id), keyHash: sha(k), pwSealed: seal(pw), updatedAt: now, why: clip(body.why, 300),
    phoneSame: digits(p.phone).length >= 7 && digits(p.phone).slice(-10) === digits(old.phone).slice(-10),
    new: { name: clip(p.name, 80), phone: clip(p.phone, 40), contactTitle: clip(p.contactTitle, 80), company: clip(p.company, 120),
      businessCity: clip(p.businessCity, 80), businessState: clip(p.businessState, 2).toUpperCase(), lang: s(p.lang) === 'es' ? 'es' : 'en',
      trades: (Array.isArray(p.trades) ? p.trades : []).map(function(x){ return clip(x, 60); }).filter(Boolean).slice(0, 30) } });
  req.log = arr(req.log).concat([{ at: now, what: open[0] ? 'asked again (the newest form kept)' : 'asked for a new account' }]).slice(-20);
  await save(req, email);
  return { ok: true, requestId: req.id, key: k, status: 'pending' };
}
/* status { requestId, key } → { ok, status: pending|approved|denied } — the bid site's own answer (portal-first) */
async function status(body){
  const id = s(body.requestId), k = s(body.key);
  if (!/^ra_[a-z0-9]{6,30}$/.test(id) || k.length < 20) return { ok: false };
  const row = await SP().getRow(COLL, id), r = row && row.data;
  if (!r || !same(r.keyHash, sha(k))) return { ok: false };
  return { ok: true, status: s(r.status), at: s(r.decidedAt || r.createdAt), message: r.status === 'denied' ? 'Request not approved — call the office ' + OFFICE_PHONE + '.' : '' };
}

/* ═══ the CRM (sub-accounts.js: owners decide, the office looks) ═══ */
async function list(opt){
  const rows = await rowsOf(function(d){ return opt && opt.all ? true : d.status === 'pending'; });
  return rows.sort(function(a, b){ return s(b.createdAt).localeCompare(s(a.createdAt)); });
}
async function ofProfile(id){ return (await rowsOf(function(d){ return s(d.oldId) === s(id); })).sort(function(a, b){ return s(b.createdAt).localeCompare(s(a.createdAt)); }).slice(0, 10).map(view); }

async function authPut(id, body){
  const r = await fetch(sbUrl() + '/auth/v1/admin/users/' + encodeURIComponent(s(id)), { method: 'PUT', headers: H(), body: JSON.stringify(body) });
  if (r.status === 404) return false;
  if (!r.ok) throw Fail(502, 'The sign-in service refused the change (' + r.status + '). Nothing was changed.');
  return true;
}
async function authGet(id){
  if (!s(id)) return null;
  const r = await fetch(sbUrl() + '/auth/v1/admin/users/' + encodeURIComponent(s(id)), { headers: H() });
  if (!r.ok) return null;
  return r.json().catch(function(){ return null; });
}
async function readyMail(prof, token){
  const H2 = SP(), es = prof.lang === 'es', url = SV().svUrl(token);
  const html = H2.mailHtml(es ? 'Su cuenta nueva está lista' : 'Your new account is ready', es
    ? ['Hola ' + H2.esc(s(prof.name).split(' ')[0]) + ',', 'GrayCo aprobó su cuenta nueva para ' + H2.esc(prof.email) + '. Sus trabajos, licitaciones y papeles siguen en ella.', 'Toque el botón para confirmar su correo; luego entre en bids.grayco-cs.com con la contraseña que eligió. El enlace sirve una vez, por 3 días.', 'Si usted no lo pidió, llame a GrayCo ' + OFFICE_PHONE + '.']
    : ['Hi ' + H2.esc(s(prof.name).split(' ')[0] || 'there') + ',', 'GrayCo approved your new account for ' + H2.esc(prof.email) + '. Your jobs, bids and papers are all still on it.', 'Tap the button to confirm your e-mail, then sign in at bids.grayco-cs.com with the password you chose. The link works once, for 3 days.', 'If you did not ask for this, call GrayCo ' + OFFICE_PHONE + '.'],
    { href: url, label: es ? 'Confirmar y entrar' : 'Confirm and sign in' });
  try { return await require('./custquiet.js').run('reply', function(){ return H2.sendMail(low(prof.email), es ? 'Su cuenta nueva de GrayCo está lista' : 'Your new GrayCo account is ready', html); }); } catch (e) { return false; }
}
/* decide { requestId, approve: bool, note? } by an owner → { ok, status, … } */
async function decide(who, body){
  const H2 = SP(), id = s(body.requestId);
  if (!/^ra_[a-z0-9]{6,30}$/.test(id)) throw Fail(400, 'Pick a request.');
  const row = await H2.getRow(COLL, id), r0 = row && row.data;
  if (!r0) throw Fail(404, 'That request is gone.');
  if (r0.status !== 'pending') return { ok: true, already: true, status: r0.status };
  const r = Object.assign({}, r0), now = new Date().toISOString(), by = low(who.email);
  if (body.approve !== true) {
    Object.assign(r, { status: 'denied', decidedAt: now, decidedBy: by, note: clip(body.note, 300) }); delete r.pwSealed;
    r.log = arr(r.log).concat([{ at: now, by: by, what: '✕ not approved' }]).slice(-20);
    await save(r, by);
    return { ok: true, status: 'denied', request: view(r) };
  }
  const prow = await H2.getRow('users', s(r.oldId)), old = prow && prow.data;
  if (!old || low(old.email) !== low(r.email) || (old.role !== 'sub' && old.role !== 'supplier')) throw Fail(409, 'The old account changed or is gone — nothing was done. Look it up in 🔐 Sub portal accounts.');
  const pw = unseal(r.pwSealed);
  if (!pw) throw Fail(409, 'The password on this request can no longer be read. Deny it and ask them to request again (or set a temporary password).');
  const email = low(r.email), oldAuth = s(old.authUserId);
  const alias = 'reacct-' + Date.now().toString(36) + '-' + (oldAuth.replace(/[^a-z0-9]/gi, '').slice(0, 8) || 'none') + '@' + ARCH_DOMAIN;
  /* 1. the old sign-in: archived (placeholder address, turned off) — never deleted */
  const oldA = await authGet(oldAuth);
  let moved = false;
  if (oldA) moved = await authPut(oldAuth, { email: alias, email_confirm: true, ban_duration: BAN, user_metadata: Object.assign({}, oldA.user_metadata || {}, { portal: 'archived', archivedFrom: email, archivedAt: now }) });
  const undoOld = async function(){ if (moved) { try { await authPut(oldAuth, { email: email, email_confirm: true, ban_duration: old.signinDisabled === true ? BAN : 'none', user_metadata: oldA.user_metadata || {} }); } catch (e) { console.warn('[reacct] undo', e.message); } } };
  /* 2. the new sign-in, same e-mail, the password they chose */
  const cr = await fetch(sbUrl() + '/auth/v1/admin/users', { method: 'POST', headers: H(), body: JSON.stringify({ email: email, password: pw, email_confirm: true, user_metadata: { name: s(r.new && r.new.name).slice(0, 80) || s(old.name), portal: 'sub' } }) });
  if (!cr.ok) {
    const t = await cr.text().catch(function(){ return ''; });
    await undoOld();
    if (/password/i.test(t) && cr.status < 500) throw Fail(400, 'The sign-in service refused the password on this request as too weak. Deny it and ask them to request again with a stronger one — nothing was changed.');
    throw Fail(502, 'The new sign-in could not be made (' + cr.status + '). Nothing was changed.');
  }
  const au = await cr.json().catch(function(){ return {}; }), newAuth = s(au.id || (au.user && au.user.id));
  /* 3. the account record: same id (company link, papers, bids, jobs stay), the request's contact details, the new sign-in —
        held until the mailbox is confirmed (the link in "Your new account is ready"; never a text code) */
  const n = r.new || {}, v = require('./portalteam.js').verifyToken();
  const trades = []; arr(old.trades).concat(arr(n.trades)).forEach(function(t){ t = s(t); if (t && !trades.some(function(x){ return low(x) === low(t); })) trades.push(t); });
  const arch = Object.assign({}, old, { id: s(old.id) + '.' + Date.now().toString(36), profileId: s(old.id), archivedAt: now, archivedBy: by, archivedWhy: 'new account approved (request ' + r.id + ')', archivedLogin: alias, oldAuthUserId: oldAuth });
  const next = Object.assign({}, old, {
    authUserId: newAuth, name: s(n.name) || s(old.name), phone: s(n.phone) || s(old.phone), contactTitle: s(n.contactTitle) || s(old.contactTitle), lang: n.lang === 'es' ? 'es' : (old.lang || 'en'),
    trades: trades.slice(0, 30), reacctAt: now, reacctBy: by, reacctId: r.id, reacctPrev: arch.id, signedOutAt: now, signedOutBy: by,
    emailUnverified: true, emailVerify: { hash: v.hash, exp: new Date(Date.now() + READY_MS).toISOString() }, onConfirm: { approved: old.approved === true }, approved: false });
  delete next.emailVerifiedAt; delete next.emailVerifiedVia; delete next.suggestPasswordChange;
  try { await H2.upsertRows([H2.rowFor(ARCH, arch), H2.rowFor('users', next)], by); }
  catch (e) { try { await fetch(sbUrl() + '/auth/v1/admin/users/' + encodeURIComponent(newAuth), { method: 'DELETE', headers: H() }); } catch (x) {} await undoOld(); throw Fail(502, 'The account could not be saved — nothing was changed (' + e.message + ').'); }
  Object.assign(r, { status: 'approved', decidedAt: now, decidedBy: by, archivedId: arch.id, note: clip(body.note, 300) }); delete r.pwSealed;
  r.log = arr(r.log).concat([{ at: now, by: by, what: '✅ approved — old sign-in archived, new sign-in made' }]).slice(-20);
  await save(r, by);
  const sent = await readyMail(next, v.token);
  return { ok: true, status: 'approved', mailed: !!sent, archivedId: arch.id, request: view(r) };
}
module.exports = { COLL, ARCH, ARCH_DOMAIN, request, status, list, ofProfile, decide, view, seal, unseal };
