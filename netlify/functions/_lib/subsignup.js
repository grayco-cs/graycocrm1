/* ============================================================================
   GrayCo — 📨 SUB SIGN-UP INVITE (patch SUBSIGNUP, owner 12/15).   netlify/functions/_lib/subsignup.js

   Owner: "invite to bid site didnt work" + "need to auto email no approval for that" + "tell them to sign up for the
   portal.grayco-cs.com not bids". A sub / supplier who wrote in through the website ("Becoming a GrayCo subcontractor" and the
   like — salesguard.js hold(), kind 'sub', Leads → 🤝 Subs & suppliers) gets ONE e-mail inviting them to sign up on the GrayCo
   portal (portal.grayco-cs.com/?signup=sub|supplier — portal-signup.js), sent by the server through the bid site's own mailer
   (subportal.js sendMail → From portal@grayco-cs.com, the usual replies address; never a staff mailbox, never a mailto: link).

     · AUTO: salesguard.js hold() calls send(item, 'auto') right after a NEW sub item is recorded (no approval card — owner approved).
     · MANUAL: salesblock.js ?act=invite { id } (admins + the office) → the CRM's "📨 Invite to portal" button.
   RULES
     · Only kind 'sub' items with a real e-mail; never a blocked sender (the CRM block list and the bid site's block list), never a
       GrayCo address, never a hidden / blocked item.
     · Once per e-mail address EVER: ledger gc_sub_signup_invites { email: { at, by, itemId } } (claimed before the send, released
       if the send fails).
     · Skipped (and said so) when the address already has a bid-site / portal account (subportal bidmanual.bmAccount, matched by e-mail).
     · Sent tagged 'trade' (custquiet) like a bid invite: data-entry mode / pause.js / the mail guard stay in force.
     · The held item is marked invitedAt / invitedBy (salesguard setInvited).
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function okEmail(e){ return /^[^@\s<>",;]+@[^@\s<>",;]+\.[a-z]{2,}$/i.test(s(e)) && s(e).length <= 200; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

const LEDGER = 'gc_sub_signup_invites';
function portalOrigin(){ const v = s(process.env.PORTAL_BASE_URL).replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://portal.grayco-cs.com'; }
function isSpanish(t){ const m = s(t).match(/\b(hola|buenas|buenos|somos|empresa|trabajo|trabajos|subcontratista|gracias|nosotros|proyectos|tenemos|ofrecemos|estamos|para|con)\b/gi); return !!m && m.length >= 3; }
function role(it){ const t = s(it.text) + ' ' + s(it.why); return /\bsuppl(ier|y|ies)\b|\bproveedor/i.test(t) && !/subcontract|\bsub\b|subcontratista/i.test(t) ? 'supplier' : 'sub'; }
function link(it){ return portalOrigin() + '/?signup=' + role(it); }

function mail(it){
  const es = isSpanish(it.text), first = s(it.name).split(/\s+/)[0], href = link(it);
  if (es) return { subject: 'Portal GrayCo — regístrese para recibir invitaciones a cotizar', title: 'Regístrese en el Portal GrayCo', href,
    lines: [(first ? 'Hola ' + esc(first) + ',' : 'Hola,'), 'Gracias por comunicarse con GrayCo Construction Services. Para invitarle a cotizar nuestros próximos trabajos, regístrese en el Portal GrayCo.',
      'Una vez registrado y aprobado, recibirá invitaciones a cotizar para sus oficios en su área.'], button: 'Regístrese en el Portal GrayCo' };
  return { subject: 'GrayCo portal — sign up to get bid invitations', title: 'Sign up on the GrayCo portal', href,
    lines: [(first ? 'Hi ' + esc(first) + ',' : 'Hi,'), 'Thanks for reaching out to GrayCo Construction Services. To get invited to bid on our upcoming jobs, please sign up on the GrayCo portal.',
      "Once you're signed up and approved, you'll get bid invitations for your trades in your area."], button: 'Sign up on the GrayCo portal' };
}

/* ── deps (the test replaces them) ── */
const D = {
  hub: function(){ return require('../subportal.js')._hub; },
  kvGet: function(k){ return require('../bid-inbox.js')._lib.kvGet(k); },
  kvCas: function(k, f){ return require('../bid-inbox.js')._lib.kvCas(k, f); },
  guard: function(){ return require('./salesguard.js').def(); },
  hasAccount: async function(email){ const r = await D.hub().bidmanual.bmAccount({ email: email }); return !!(r && r.onPortal && r.why === 'e-mail'); },
  siteBlocked: async function(email){ try { return !!(await require('./subblock.js').matcher())(email); } catch (e) { return false; } },
  send: async function(to, subject, html){ const H = D.hub(); return require('./custquiet.js').run('trade', function(){ let SR = null; try { SR = require('./subreply.js'); } catch (e) { SR = null; } return SR && SR.within ? SR.within({ kind: 'portal' }, function(){ return H.sendMail(to, subject, html); }) : H.sendMail(to, subject, html); }); },   /* a portal sign-up is portal mail (From portal@), though its subject says "bid" (SUBREPLY) */
  now: function(){ return Date.now(); }
};

async function ledgerGet(email){ let v = null; try { v = await D.kvGet(LEDGER); } catch (e) { v = null; } return obj(obj(v)[email]); }
/* insert-if-absent → true when this call claimed the address */
async function claim(email, rec){ let mine = false; await D.kvCas(LEDGER, function(v){ const o = obj(v); if (o[email]) { mine = false; return undefined; } o[email] = rec; mine = true; return o; }); return mine; }
async function release(email, at){ try { await D.kvCas(LEDGER, function(v){ const o = obj(v); if (!o[email] || o[email].at !== at) return undefined; delete o[email]; return o; }); } catch (e) {} }

/* → { ok, sent, already, hasAccount, blocked, skipped, error, email, at } — never throws */
async function send(item, by, o){
  o = obj(o);
  const it = obj(item), email = low(it.email), who = low(by) || 'auto';
  const out = { ok: true, sent: false, email: email };
  try {
    if (s(it.kind) !== 'sub') return Object.assign(out, { ok: false, skipped: 'not a sub / supplier', error: 'Only a sub / supplier gets a portal sign-up invite.' });
    if (it.hidden || it.blocked) return Object.assign(out, { ok: false, skipped: 'hidden', error: 'This one is not a sub / supplier inquiry.' });
    if (!okEmail(email)) return Object.assign(out, { ok: false, skipped: 'no e-mail', error: 'No e-mail address to send the invite to.' });
    if (/(^|[@.])grayco-cs\.com$/.test(email)) return Object.assign(out, { ok: false, skipped: 'grayco', error: 'That is a GrayCo address.' });
    const G = o.guard || D.guard(), SG = require('./salesguard.js');
    if (SG.blockedBy(await G.blockList(true), { email: email, phone: it.phone }) || await D.siteBlocked(email)) return Object.assign(out, { ok: false, blocked: true, error: 'That sender is blocked — no invite sent.' });
    const prev = await ledgerGet(email);
    if (prev.at) return Object.assign(out, { already: true, at: s(prev.at), by: s(prev.by) });
    let acct = false; try { acct = await D.hasAccount(email); } catch (e) { acct = false; }
    if (acct) return Object.assign(out, { hasAccount: true });
    const at = new Date(D.now()).toISOString();
    if (!await claim(email, { at: at, by: who, itemId: s(it.id) })) { const p2 = await ledgerGet(email); return Object.assign(out, { already: true, at: s(p2.at), by: s(p2.by) }); }
    const m = mail(it), H = D.hub();
    const html = H.mailHtml(m.title, m.lines, { href: m.href, label: m.button }, typeof H.appTip === 'function' ? H.appTip(isSpanish(it.text)) : '');
    let ok = false; try { ok = await D.send(email, m.subject, html); } catch (e) { ok = false; }
    if (!ok) { await release(email, at); return Object.assign(out, { ok: false, error: 'The e-mail did not go out (mail is off or busy) — try again later.' }); }
    try { if (s(it.id) && typeof G.setInvited === 'function') await G.setInvited(it.id, who, at); } catch (e) {}
    return Object.assign(out, { sent: true, at: at });
  } catch (e) { return Object.assign(out, { ok: false, error: 'Busy — try again (' + s(e && e.message) + ').' }); }
}

module.exports = { send, mail, link, portalOrigin, isSpanish, LEDGER, _D: D };
