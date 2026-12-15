/* ── GrayCo — patch WEBEDIT: 📣 Marketing → 🌐 Website (owner 2026-12-15: "I need a spot in my CRM where I can edit my
   website pages and push live").
   The CRM never holds the website's code or its store: every request goes to grayco-cs.com/.netlify/functions/site-pages,
   signed with SITE_EDIT_KEY (the same secret on both Netlify sites; HMAC-SHA256 of "<ms timestamp>.<body>").
   WHO (by role, never by name): admins edit and push live; the Marketing Manager edits and saves drafts, and his
   "Push live" is a ✅ Approvals card for the admins — approving it pushes (onInboxDecision below). Owner (12/15): "Marketing
   manager cannot push edit on website without admin approval and after 24 hours it goes to office for approval" — the card
   also goes to the office when no admin decided it in 24 hours (meta.alsoAfter, apprinbox routeCard).
   Settings (Netlify env, CRM site): SITE_EDIT_KEY (required), WEBSITE_URL (default https://grayco-cs.com). ── */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function site(){ return (s(process.env.WEBSITE_URL) || 'https://grayco-cs.com').replace(/\/$/, ''); }
function keyOk(){ return s(process.env.SITE_EDIT_KEY).length >= 32; }

/* who may: 'edit' (see, change, save drafts, preview) · 'push' (push live, undo) */
function rights(who){
  const admin = !!who && (who.admin === true || require('./staff-role.js').isAdminRole(who.role || ''));
  const mm = !!who && (who.marketing === true || low(who.role) === 'marketing');
  return { edit: admin || mm, push: admin, admin: admin, mm: mm && !admin };
}

async function call(op, body, deps){
  deps = deps || {};
  if (!keyOk()) return { ok: false, status: 503, error: 'Website editing is not switched on yet: SITE_EDIT_KEY must be set on the CRM and the website (Netlify → Environment variables).' };
  const raw = JSON.stringify(Object.assign({}, body || {}, { op: op }));
  const ts = String((deps.now || Date.now)());
  const sig = crypto.createHmac('sha256', s(process.env.SITE_EDIT_KEY)).update(ts + '.' + raw).digest('hex');
  let r;
  try { r = await (deps.fetch || fetch)(site() + '/.netlify/functions/site-pages', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-gc-ts': ts, 'x-gc-sig': sig, 'User-Agent': 'GrayCo-CRM' }, body: raw }); }
  catch (e) { return { ok: false, status: 502, error: 'Could not reach the website — try again in a minute.' }; }
  let j = null; try { j = await r.json(); } catch (e) {}
  if (r.status === 404) return { ok: false, status: 503, error: 'The website does not have the page editor yet (its next deploy adds it).' };
  if (!j) return { ok: false, status: 502, error: 'The website answered ' + r.status + '.' };
  if (!r.ok || j.ok === false) return Object.assign({ ok: false, status: r.status >= 400 ? r.status : 400 }, j);
  return Object.assign({ status: 200 }, j);
}

/* the Marketing Manager asks: one ✅ Approvals card for the admins (a second ask while one waits updates it) */
async function askToPush(who, pages, deps){
  const IB = deps && deps.addCard ? { addCard: deps.addCard } : require('./apprinbox.js');
  const list = (Array.isArray(pages) ? pages : []).map(s).filter(Boolean).slice(0, 12);
  return IB.addCard({ key: 'webedit:push', kind: 'website_push', title: '🌐 Push website changes live', risk: 'low',
    sub: (s(who.name) || 'The Marketing Manager') + ': ' + (list.length ? list.join(', ') : 'page changes'),
    onApprove: 'The saved website changes go live (pages rebuild in about 2 minutes). Undo is one tap in 📣 Marketing → 🌐 Website.',
    roles: ['admin'], handler: 'webedit.js', link: '#marketing', where: '📣 Marketing → 🌐 Website',
    meta: { by: low(who.email), pages: list, alsoAfter: { at: new Date(((deps && deps.now) || Date.now)() + 24 * 36e5).toISOString(), roles: ['office'] } } });
}
/* ✅ Approvals: an admin approved the card → push */
async function onInboxDecision(card, dec, who, deps){
  if (dec !== 'approved') return { ok: true, msg: 'Not pushed — the changes stay saved as drafts.' };
  const r = await call('publish', { by: (s(who && who.name) || low(who && who.email)) + ' (approved)' }, deps);
  return r.ok ? { ok: true, msg: r.deploying ? 'Pushed — the pages are rebuilding, live in about 2 minutes.' : 'Pushed — live now.' } : { ok: false, error: r.error || 'Could not push.' };
}
module.exports = { rights, call, askToPush, onInboxDecision, site };
