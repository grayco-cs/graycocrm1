// netlify/functions/lead-mail.js — patch LEADLOG: the e-mail on one lead, for the lead window's Notes & activity.
// Owner 12/3: "when we reach out via email here it should log that the calls and texts when we reach out to leads".
//   GET ?lead=<lead id> → { ok, address, entries[] } — the e-mails the ✉️ E-mail button's Bcc copy brought in, the lead's
//                         replies from the e-mail-history copies (_lib/leadlog.js), and the "🌐 All GrayCo e-mail" Gmail
//                         index rows with this lead (subject + snippet only; mail-all-sync tags new ones, the older index
//                         is looked through once per lead), newest first.
//   GET ?peek=<lead id> → { ok, lead } — the one lead in short, while a text's link opens the CRM (patch LEADLINK)
//   GET ?unfiled=1    → replies to a lead's address that came from someone who is not that lead (filed for staff, never put
//                       on a lead by themselves — patch OWNERDEC B)
//   POST { op:'send', lead, to, subject, text, contactOffOk? } → patch OWNERDEC B: "✉️ E-mail from the CRM" — a person's own
//                       one-off e-mail to the lead's own address, sent with Reply-To: the lead's CRM address + office@ (the
//                       reply comes back onto the lead without a Gmail sync; the office inbox keeps a copy) and a Bcc to
//                       office@. Data-entry mode and the customer's "🔕 E-mail off" switch apply (pause.js / contactpref.js).
// Signed-in GrayCo staff only — EVERY staff role (owner 12/4: "all staff can see leads emails"); customers / subs never.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const LL = require('./_lib/leadlog.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function env(k){ return s(process.env[k]); }
function T(){ return require('./bid-inbox.js')._test; }
function J(code, body, extra){ return { statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extra || {}), body: JSON.stringify(body) }; }
function cors(event){
  const allowed = (env('SITE_ORIGIN') || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const h = (event && event.headers) || {}, k = Object.keys(h).find(x => x.toLowerCase() === 'origin'), origin = s(k ? h[k] : '').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };
}
/* staff roles only — a role that is not GrayCo staff (a sub / customer / vendor account) never reads lead e-mail */
const NOT_STAFF = /^(sub|subcontractor|vendor|supplier|customer|client|portal|guest)$/;

/* the Gmail index rows (mail-all-sync) for this lead, when that index exists */
async function gmailRows(lead){
  if (!require('./_lib/gmail.js').configured()) return null;   /* not set up: nothing to look through (and look again once it is) */
  const X = require('./_lib/mailidx.js');
  const state = (await X.get(X.STATE_KEY)) || {};
  const boxes = Object.keys(state).slice(0, 40);
  if (!boxes.length) return null;
  const out = [];
  for (const b of boxes) { try { LL.rowsFor(lead, await X.get(X.boxKey(b))).forEach(r => out.push(r)); } catch (e) {} }
  return out;
}

/* patch OWNERDEC B: ✉️ E-mail from the CRM — to the lead's OWN address only */
function esc(v){ return s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const OFFICE = 'office@grayco-cs.com';
async function sendOne(event, who, C){
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }, C); }
  if (s(b.op) !== 'send') return J(400, { ok: false, error: 'Unknown request.' }, C);
  const id = s(b.lead).slice(0, 120); if (!id || !LL.tok(id)) return J(400, { ok: false, error: 'Which lead?' }, C);
  let lead = null; try { lead = (await LL._D.leads()).find(l => s(l.id) === id) || null; } catch (e) { lead = null; }
  if (!lead) return J(404, { ok: false, error: 'That lead is not in the CRM.' }, C);
  const own = LL.leadEmails(lead), to = low(b.to) || own[0] || '';
  if (!to) return J(400, { ok: false, error: 'This lead has no e-mail address — add it on the lead first.' }, C);
  if (own.indexOf(to) < 0) return J(400, { ok: false, error: 'The CRM e-mails a lead at the lead’s own address only.' }, C);
  const subject = s(b.subject).slice(0, 200) || s(lead.name || lead.title || 'Your project with GrayCo').slice(0, 200), text = String(b.text || '').trim().slice(0, 8000);
  if (!text) return J(400, { ok: false, error: 'Type the message first.' }, C);
  const key = env('RESEND_API_KEY'); if (!key) return J(503, { ok: false, error: 'E-mail is not set up on the server yet.' }, C);
  const me = low(who.email), mine = /@grayco-cs\.com$/.test(me), name = s(who.name) || me.split('@')[0];
  let html = '<div style="font:15px/1.5 Arial,sans-serif">' + text.split(/\n{2,}/).map(p => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join('') + '</div>';
  try { html = await require('./_lib/brand.js').shellFor(html, { email: me, name: name }); } catch (e) {}
  const payload = { from: mine ? name + ' <' + me + '>' : 'GrayCo Construction Services <' + OFFICE + '>', to: [to], bcc: [OFFICE], reply_to: [LL.address(id), OFFICE], subject: subject, html: html,
    headers: { 'X-GrayCo-CRM': 'lead', 'X-GrayCo-Item': 'lead:' + LL.tok(id) } };
  let r, data = {};
  try { r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); data = await r.json().catch(() => ({})); }
  catch (e) { return J(502, { ok: false, error: 'The e-mail did not go out — try again.' }, C); }
  if (require('./_lib/pause.js').heldAnswer(r)) return J(200, { ok: false, held: true, error: '⏸ won\'t be sent — data-entry mode' }, C);
  if (require('./_lib/contactpref.js').contactOffAnswer(r)) return J(200, { ok: false, contactOff: 'email', error: '🔕 E-mail is off for this customer — not sent.' }, C);
  if (!r.ok) return J(502, { ok: false, error: s(data && data.message) || 'The e-mail did not go out — try again.' }, C);
  /* on the lead at once (the copy as sent) */
  const at = new Date(LL._D.now()).toISOString();
  const entry = { id: 'crm_' + s(data.id || at).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60), mid: '', kind: 'email', dir: 'out', via: 'crm', at: at, from: { name: name.slice(0, 80), email: mine ? me : OFFICE },
    to: [to], cc: [], subject: subject, text: text.slice(0, 8000), files: [] };
  try { await LL.add(id, entry); } catch (e) {}
  return J(200, { ok: true, sent: true, id: s(data.id), entry: entry, replyTo: LL.address(id) }, C);
}

/* patch LEADLINK (owner 12/23: a lead's link in a text opens the lead directly): GET ?peek=<lead id> → the one lead in short, shown while
   the CRM opens under it. Admins, the office and estimators: any lead; everyone else only a lead they are on. No money, no bid details. */
const idOf = v => s(v).replace(/^(LI-|LEADIN-)/, '');
function onLead(l, who){ const me = [low(who.email), low(who.name)].filter(Boolean); return [l.pm, l.pmEmail, l.estimator, l.estimatorEmail, l.apm, l.apmEmail, l.assistantPm, l.assignedTo, l.superintendent, l.createdBy].map(low).some(v => v && me.indexOf(v) > -1); }
async function peek(id, who, C){
  let L = []; try { L = await LL._D.leads(); } catch (e) { return J(503, { ok: false, error: 'Could not read the lead just now.' }, C); }
  const l = L.find(x => s(x.id) === id) || L.find(x => idOf(x.id) === idOf(id) || (s(x.inboxId) && idOf(x.inboxId) === idOf(id)));
  if (!l || (!/admin|owner|office|estimat/.test(low(who.role)) && !onLead(l, who))) return J(404, { ok: false, error: 'That lead is not here.' }, C);
  const said = [l.message, l.description, l.scope, l.notes].find(v => typeof v === 'string' && s(v));
  return J(200, { ok: true, lead: { id: s(l.id), name: s(l.name || l.title || l.company).slice(0, 160), phone: s(l.phone || l.clientPhone).slice(0, 40), address: s(l.address).slice(0, 200), pm: s(l.pm || l.assignedTo).slice(0, 80), source: s(l.source).slice(0, 60), stage: s(l.stage).slice(0, 40), said: s(said).slice(0, 900) } }, C);
}

exports.handler = async function(event){
  event = event || {};
  const C = cors(event), qs = event.queryStringParameters || {}, m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return J(200, {}, C);
  if (m !== 'GET' && m !== 'POST') return J(405, { ok: false, error: 'Method not allowed.' }, C);
  const who = await (exports._auth || T().staffAuth)(event); if (!who.ok) return J(who.code || 401, { ok: false, error: who.error }, C);
  if (NOT_STAFF.test(low(who.role))) return J(403, { ok: false, error: 'Lead e-mail is for GrayCo staff.' }, C);
  if (m === 'POST') return sendOne(event, who, C);
  if (qs.peek) return peek(s(qs.peek).slice(0, 120), who, C);   /* patch LEADLINK */
  if (qs.unfiled) { try { return J(200, { ok: true, entries: await LL.unfiled() }, C); } catch (e) { return J(503, { ok: false, error: 'Could not read it just now.' }, C); } }
  const id = s(qs.lead).slice(0, 120);
  if (!id || !LL.tok(id)) return J(400, { ok: false, error: 'Which lead?' }, C);
  try {
    let lead = null; try { lead = (await LL._D.leads()).find(l => s(l.id) === id) || null; } catch (e) { lead = null; }
    /* the Gmail index from before this lead was first opened: looked through ONCE per lead (new mail is tagged by mail-all-sync) */
    if (lead && !(await LL.scanned(id))) {
      let rows = null; try { rows = await (exports._gmailRows || gmailRows)(lead); } catch (e) { rows = null; }
      if (rows) { try { await LL.fromRows(rows, id); await LL.markScanned(id); } catch (e) {} }
    }
    return J(200, { ok: true, address: LL.address(id), entries: LL.merge(await LL.read(id), []) }, C);
  } catch (e) { return J(503, { ok: false, error: 'Could not read the lead\'s e-mail just now — try again.' }, C); }
};
/* patch OWNERDEC C: "🔕 E-mail off" on this customer → 409 "send anyway?" (inline on the page); Yes sends with contactOffOk: true */
{ const _handler = exports.handler, CP = require('./_lib/contactpref.js');
  exports.handler = function(event){
    return CP.gate(event, _handler, { auth: function(ev){ return (exports._auth || T().staffAuth)(ev); }, headers: cors,
      collect: function(b){ return { emails: s(b.op) === 'send' ? [b.to] : [] }; } });
  }; }
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
