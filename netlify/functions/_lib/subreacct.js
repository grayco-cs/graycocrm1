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
  return { id: s(r.id), status: s(r.status), at: s(r.createdAt), oldId: s(r.oldId), decidedAt: s(r.decidedAt), decidedBy: s(r.decidedBy), note: s(r.note), closedWhy: s(r.closedWhy), closedOn: s(r.closedOn), closedBy: s(r.closedBy),   /* patch APPRDONE */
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
  return { ok: true, status: s(r.status), at: s(r.decidedAt || r.createdAt), message: r.status === 'denied' ? 'Request not approved — call the office ' + OFFICE_PHONE + '.' : r.status === 'closed' ? 'GrayCo already fixed your account — sign in with your e-mail (if the password does not work, call the office ' + OFFICE_PHONE + ').' : '' };
}
/* patch APPRDONE: a pending request that is already done another way (_lib/apprdone.js reacctDone: a temporary password set on the old
   account after the request, the request already applied, the old account deleted / archived, a sign-in to it after the request) →
   CLOSED: status 'closed' (kept for good, never purged; the sealed password wiped), closedWhy / closedOn / closedBy, a line in its log.
   Idempotent: only a pending request changes. done = { why, where, by, at, status } (status 'approved' = it was already applied). */
async function close(r0, done, by){
  if (!r0 || r0.status !== 'pending' || !done) return null;
  const r = Object.assign({}, r0), now = new Date().toISOString(), AS = require('./apprdone.js');
  Object.assign(r, { status: done.status === 'approved' ? 'approved' : 'closed', decidedAt: now, decidedBy: low(by) || 'apprdone', closedWhy: s(done.why), closedOn: s(done.where), closedBy: s(done.by), closedAt: now, note: clip(AS.closedLine(done), 300) });
  delete r.pwSealed;
  r.log = arr(r.log).concat([{ at: now, by: low(by) || 'apprdone', what: AS.closedLine(done) }]).slice(-20);
  await save(r, low(by) || r.email);
  return r;
}
/* the open requests of one account that are done now (after the 🔐 Sub portal accounts quick fix / delete) → closed */
async function closeFor(profileId, old, auth, by, force){
  const AS = require('./apprdone.js'), out = [];
  for (const r of await rowsOf(function(d){ return s(d.oldId) === s(profileId) && d.status === 'pending'; })) {
    const d = force || AS.reacctDone(r, old, auth); if (!d) continue;
    const c = await close(r, d, by); if (c) out.push(Object.assign(view(c), { done: d, company: s(old && old.company) || s(r.new && r.new.company) }));
  }
  return out;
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
/* patch OWNANS (owner 12/9): "Your new GrayCo account is ready" is a warm welcome to GrayCo — what the bid site is and how to use it
   (find bids, W-9 / COI, trades and service areas, send a bid, the takeoff tool, how GrayCo reaches them), short and phone-sized.
   patch WELCOME2 (owner 12/9): + "Once you're awarded a job" — the GrayCo Portal (portal.grayco-cs.com, same password) holds all their
   active jobs: invoices + payment status, sign / download sub agreements, change orders, lien waivers (signed copies kept), scope /
   plans / schedule, messages with the PM. Only what the portal really has (no pay applications — subs invoice; pay apps are the customer's).
   White and gold, no navy. Pure: welcomeHtml(o) → the HTML (o: { name, email, url, es, logo, address, phone }). */
function welcomeHtml(o){
  o = o || {};
  const E = function(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  const es = o.es === true, first = s(o.name).split(/\s+/)[0], phone = s(o.phone) || OFFICE_PHONE;
  const T = es ? {
    pre: 'Su cuenta nueva de GrayCo está lista. Confirme su correo y entre.',
    hi: '¡Bienvenido a GrayCo' + (first ? ', ' + E(first) : '') + '!',
    lead: 'Aprobamos su cuenta nueva para <b>' + E(o.email) + '</b>. Sus trabajos, ofertas y papeles siguen en ella.',
    btn: 'Confirmar y entrar', btnNote: 'El enlace sirve una vez, por 3 días. Luego entre con la contraseña que eligió.',
    whatT: 'Qué es el sitio de ofertas', what: '<b>bids.grayco-cs.com</b> es donde GrayCo publica los trabajos para ofertar: planos, alcance y fechas en un solo lugar.',
    howT: 'Cómo empezar',
    steps: [['🔎', 'Encuentre ofertas', 'En <b>Trabajos Abiertos</b> están los trabajos de sus especialidades y su zona.'],
      ['📄', 'Suba su W-9 y COI', 'En <b>Mis Documentos</b>. Los necesitamos antes de darle trabajo.'],
      ['🛠️', 'Escoja especialidades y zonas', 'En <b>Mis Documentos → Editar perfil</b>, para que le lleguen los trabajos correctos.'],
      ['💲', 'Envíe una oferta', 'Abra un trabajo, ponga su precio y toque <b>Enviar</b>.'],
      ['📏', 'Mida en los planos', 'La herramienta <b>Medir</b> toma medidas en los planos — sin imprimir.']],
    wonT: 'Cuando gane un trabajo', won: 'Todos sus trabajos activos con GrayCo están en un solo lugar: su Portal GrayCo, <b>portal.grayco-cs.com</b> (la misma contraseña). Ahí puede:',
    wonL: ['Enviar facturas y ver cómo va cada pago', 'Firmar y descargar acuerdos de subcontrato, órdenes de cambio y renuncias de gravamen (lien waivers) — sus copias firmadas se quedan ahí',
      'Ver el alcance, los planos y su calendario de cada trabajo', 'Mandar mensajes a su PM'],
    reachT: 'Cómo le hablamos', reach: 'GrayCo le escribe por el portal. Solo le mandamos correo cuando algo es urgente — revise el portal seguido.',
    help: '¿Preguntas? Llame a GrayCo al <a href="tel:' + phone.replace(/\D/g, '') + '" style="color:#1F2328;font-weight:700">' + E(phone) + '</a>. Si usted no pidió esta cuenta, llámenos.'
  } : {
    pre: 'Your new GrayCo account is ready. Confirm your e-mail and sign in.',
    hi: 'Welcome to GrayCo' + (first ? ', ' + E(first) : '') + '!',
    lead: 'Your new account for <b>' + E(o.email) + '</b> is approved. Your jobs, bids and papers are all still on it.',
    btn: 'Confirm and sign in', btnNote: 'The link works once, for 3 days. Then sign in with the password you chose.',
    whatT: 'What the bid site is', what: '<b>bids.grayco-cs.com</b> is where GrayCo posts jobs out for bid — plans, scope and due dates in one place.',
    howT: 'How to get going',
    steps: [['🔎', 'Find bids', '<b>Open Jobs</b> shows the jobs that fit your trades and area.'],
      ['📄', 'Upload your W-9 and COI', 'In <b>My Documents</b>. We need them before we can give you work.'],
      ['🛠️', 'Set your trades and service areas', 'In <b>My Documents → Edit profile</b>, so the right jobs find you.'],
      ['💲', 'Send a bid', 'Open a job, put in your price and tap <b>Submit</b>.'],
      ['📏', 'Measure on the plans', 'The <b>Measure</b> tool does takeoffs right on the plans — no printing.']],
    wonT: 'Once you\'re awarded a job', won: 'All your active jobs with GrayCo live in one place: your GrayCo Portal, <b>portal.grayco-cs.com</b> (same password). There you can:',
    wonL: ['Send invoices and see where each payment stands', 'Sign and download subcontract agreements, change orders and lien waivers — your signed copies stay there',
      'See the scope, plans and your schedule for each job', 'Message your PM'],
    reachT: 'How we reach you', reach: 'GrayCo messages you in the portal. We e-mail only when something is urgent — so check the portal often.',
    help: 'Questions? Call GrayCo at <a href="tel:' + phone.replace(/\D/g, '') + '" style="color:#1F2328;font-weight:700">' + E(phone) + '</a>. If you did not ask for this account, call us.'
  };
  const logo = s(o.logo) || 'https://crm.grayco-cs.com/grayco-logo-wide.jpg';
  const step = function(x){ return '<tr><td style="width:34px;vertical-align:top;padding:8px 0;font-size:20px;line-height:24px">' + x[0] + '</td><td style="vertical-align:top;padding:8px 0;font-size:15px;line-height:1.45;color:#1F2328"><b>' + x[1] + '</b><br><span style="color:#4B4B4B">' + x[2] + '</span></td></tr>'; };
  return '<!doctype html><html lang="' + (es ? 'es' : 'en') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>' + E(es ? 'Su cuenta nueva de GrayCo está lista' : 'Your new GrayCo account is ready') + '</title></head>'
    + '<body style="margin:0;padding:0;background:#F6F3EC;-webkit-text-size-adjust:100%">'
    + '<div style="display:none;max-height:0;overflow:hidden;opacity:0">' + E(T.pre) + '</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F3EC"><tr><td align="center" style="padding:16px 10px">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:14px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#1F2328">'
    + '<tr><td style="padding:18px 20px 14px;text-align:center;border-bottom:5px solid #D4A017"><img src="' + E(logo) + '" alt="GrayCo Construction Services" width="180" style="display:block;margin:0 auto;border:0;max-width:180px;height:auto"></td></tr>'
    + '<tr><td style="padding:22px 20px 6px"><h1 style="margin:0 0 10px;font-size:23px;line-height:1.25;color:#1F2328">' + T.hi + '</h1>'
    + '<p style="margin:0 0 16px;font-size:15px;line-height:1.5">' + T.lead + '</p>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:2px 0 6px"><a href="' + E(o.url) + '" style="display:block;background:#D4A017;color:#1F2328;padding:15px 18px;border-radius:12px;text-decoration:none;font-weight:700;font-size:17px;text-align:center">' + E(T.btn) + '</a></td></tr></table>'
    + '<p style="margin:6px 0 0;font-size:13px;line-height:1.45;color:#5E5E5E;text-align:center">' + E(T.btnNote) + '</p></td></tr>'
    + '<tr><td style="padding:18px 20px 0"><h2 style="margin:0 0 6px;font-size:17px;color:#1F2328">' + E(T.whatT) + '</h2><p style="margin:0;font-size:15px;line-height:1.5">' + T.what + '</p></td></tr>'
    + '<tr><td style="padding:16px 20px 0"><h2 style="margin:0 0 2px;font-size:17px;color:#1F2328">' + E(T.howT) + '</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + T.steps.map(step).join('') + '</table></td></tr>'
    + '<tr><td style="padding:16px 20px 0"><h2 style="margin:0 0 6px;font-size:17px;color:#1F2328">🏆 ' + E(T.wonT) + '</h2><p style="margin:0 0 4px;font-size:15px;line-height:1.5">' + T.won + '</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
    + T.wonL.map(function(x){ return '<tr><td style="width:22px;vertical-align:top;padding:4px 0;font-size:15px;line-height:1.45;color:#B8860B;font-weight:700">✓</td><td style="vertical-align:top;padding:4px 0;font-size:15px;line-height:1.45;color:#1F2328">' + E(x) + '</td></tr>'; }).join('') + '</table></td></tr>'
    + '<tr><td style="padding:14px 20px 0"><div style="background:#FBF3DC;border-left:4px solid #D4A017;border-radius:8px;padding:12px 14px"><b style="font-size:15px">💬 ' + E(T.reachT) + '</b><p style="margin:4px 0 0;font-size:14px;line-height:1.5">' + E(T.reach) + '</p></div></td></tr>'
    + '<tr><td style="padding:16px 20px 20px"><p style="margin:0 0 14px;font-size:14px;line-height:1.5">' + T.help + '</p>'
    + '<p style="margin:0;font-size:15px;line-height:1.5">' + (es ? '¡Gusto en trabajar con usted!<br>— El equipo de GrayCo' : 'Glad to have you with us!<br>— The GrayCo team') + '</p></td></tr>'
    + '<tr><td style="padding:12px 20px;background:#FAF8F3;border-top:1px solid #EDE9E0;font-size:12px;line-height:1.5;color:#6B6B6B;text-align:center">GrayCo Construction Services, LLC' + (s(o.address) ? ' · ' + E(o.address) : '') + ' · ' + E(phone) + '</td></tr>'
    + '</table></td></tr></table></body></html>';
}
async function readyMail(prof, token){
  const H2 = SP(), es = prof.lang === 'es', url = SV().svUrl(token);
  let address = ''; try { address = require('./brand.js').companyAddress(); } catch (e) {}
  const html = welcomeHtml({ name: prof.name, email: prof.email, url: url, es: es, address: address,
    logo: (String(process.env.LOGO_BASE_URL || '').trim() || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/grayco-logo-wide.jpg' });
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
module.exports = { COLL, ARCH, ARCH_DOMAIN, request, status, list, ofProfile, decide, view, seal, unseal, welcomeHtml, close, closeFor };
