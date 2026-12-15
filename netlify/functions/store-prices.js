// netlify/functions/store-prices.js — patch STOREPRICES: 🏬 supplier prices (owner 2026-12-15: "Yes use Home Depot and Lowe's
// prices monthly", then every supplier with online pricing). The work is in _lib/storeprices.js; the rules in /storeprices-core.js.
//
//   The monthly page read of every linked item is store-prices-scheduled.js (netlify.toml, the 1st of each month).
//   POST (signed-in staff; by ROLE — admin, estimator, office — never by name):
//     { op: 'state' }                              the panel's read (doc, catalog edits, which account settings exist — names only)
//     { op: 'links', pid, name, model, links }     paste / change a Home Depot / Lowe's / … link or SKU (an empty one is archived)
//     { op: 'refresh', pid }                       ↻ Refresh now: read that item's pages once (same 10% rule)
//     { op: 'quote', pid, price, shop, date }      a cabinet shop's (any supplier's) written quote → the price log
//     { op: 'addlink', url, cat, kind, tier }      "Add from a link": a real product page → a choice option + its price
//     { op: 'sw', number }                         Sherwin-Williams color lookup (name / number / hex / family)
//   Admins only: { op: 'pick', skip }, { op: 'decide', approve, skip }, { op: 'catalog', line | archive | unarchive }, { op: 'pause', on }
//   Admin or office: { op: 'account', key, connected } (marks a supplier account connected — no password is ever stored)
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const L = require('./_lib/storeprices.js');
const SP = require('../../storeprices-core.js');

function reply(code, body){ return { statusCode: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) }; }
function whoOf(w){ return { ok: w.ok, admin: w.admin === true, office: w.office === true, preset: w.preset, role: w.role, marketing: w.marketing === true, peopleRole: w.position && w.position.acts_as, name: w.name, email: w.email }; }

async function handle(event, deps){
  deps = deps || {};
  const w = deps.staff ? await deps.staff(event) : await require('./_lib/access.js').staff(event);
  if (!w || !w.ok) return reply((w && w.statusCode) || 401, { ok: false, error: (w && w.error) || 'Sign in to the CRM.' });
  const who = whoOf(w);
  if (!SP.canEdit(who)) return reply(403, { ok: false, error: 'Supplier prices are for admins, estimators and the office.' });
  let body = {}; try { body = JSON.parse(event.body || '{}'); } catch (e) { return reply(400, { ok: false, error: 'Bad request' }); }
  const op = String(body.op || ''), o = { kv: deps.kv, fetchPage: deps.fetchPage, fetchJson: deps.fetchJson, sleep: deps.sleep, addCard: deps.addCard, resolveCard: deps.resolveCard, base: deps.base };
  const admin = SP.canApprove(who);
  try {
    if (op === 'state') return reply(200, await L.state(o));
    if (op === 'links') return reply(200, await L.setLinks(body, who, o));
    if (op === 'refresh') return reply(200, await L.run(Object.assign({}, o, { only: String(body.pid || ''), by: who.name || who.email })));
    if (op === 'quote') return reply(200, await L.setQuote(body, who, o));
    if (op === 'addlink') return reply(200, await L.addFromLink(body, who, o));
    if (op === 'sw') return reply(200, await L.swColor(body, o));
    if (op === 'account') { if (!(admin || who.office)) return reply(403, { ok: false, error: 'Admins and the office mark accounts.' }); return reply(200, await L.setAccount(body, who, o)); }
    if (!admin) return reply(403, { ok: false, error: 'Admins only.' });
    if (op === 'pick') return reply(200, await L.setPick(body, o));
    if (op === 'decide') return reply(200, await L.decide(body.approve === true ? 'approved' : 'declined', who, Object.assign({}, o, { skip: body.skip, resolve: true })));
    if (op === 'catalog') return reply(200, await L.editCatalog(body, who, o));
    if (op === 'pause') { const st = await L.state(o); st.doc.paused = body.on === true; await (o.kv || L.kvDefault).put(L.DOC, st.doc); return reply(200, { ok: true, paused: st.doc.paused }); }
    return reply(400, { ok: false, error: 'Unknown action.' });
  } catch (e) { return reply(400, { ok: false, error: String((e && e.message) || e).slice(0, 200) }); }
}
exports.handler = function(event){ return handle(event || {}); };
exports._t = { handle: handle };
