// netlify/functions/lead-mail.js — patch LEADLOG: the e-mail on one lead, for the lead window's Notes & activity.
// Owner 12/3: "when we reach out via email here it should log that the calls and texts when we reach out to leads".
//   GET ?lead=<lead id> → { ok, address, entries[] } — the e-mails the ✉️ E-mail button's Bcc copy brought in, the lead's
//                         replies from the e-mail-history copies (_lib/leadlog.js), and the "🌐 All GrayCo e-mail" Gmail
//                         index rows with this lead (subject + snippet only; mail-all-sync tags new ones, the older index
//                         is looked through once per lead), newest first.
// Signed-in GrayCo staff only (the gc_staff list, checked here on every call); read-only — nothing is sent or changed.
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

exports.handler = async function(event){
  event = event || {};
  const C = cors(event), qs = event.queryStringParameters || {}, m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return J(200, {}, C);
  if (m !== 'GET') return J(405, { ok: false, error: 'Method not allowed.' }, C);
  const who = await (exports._auth || T().staffAuth)(event); if (!who.ok) return J(who.code || 401, { ok: false, error: who.error }, C);
  if (NOT_STAFF.test(low(who.role))) return J(403, { ok: false, error: 'Lead e-mail is for GrayCo staff.' }, C);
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
