// netlify/functions/store-prices-scheduled.js — patch STOREPRICES: the MONTHLY supplier price check (netlify.toml: the 1st of each
// month, early morning Central). A scheduled function cannot be called by its URL in production, so the staff actions live in
// store-prices.js; this file only runs the month's check (_lib/storeprices.js run()).
'use strict';
require('./_lib/pause').install();   /* patch PAUSE */
const L = require('./_lib/storeprices.js');
async function handle(event, deps){
  deps = deps || {};
  if (!(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) && !deps.kv) return { statusCode: 500, body: JSON.stringify({ ok: false, error: 'SUPABASE_SERVICE_KEY not set.' }) };
  /* ⚡ Automations "Monthly supplier prices" (ON by default — the owner said yes 12/15). OFF: nothing is read or written; the panel
     records "held: would have done N" (N = linked items). */
  const AUTO = deps.auto || require('./_lib/automations.js');
  if (!(await AUTO.isOn('store_prices_monthly'))) {
    let n = null; try { const d = await (deps.kv || L.kvDefault).read([L.DOC]); const it = (d[L.DOC] && d[L.DOC].items) || {}; n = Object.keys(it).filter(k => Object.keys((it[k] && it[k].links) || {}).length).length; } catch (e) {}
    const h = await AUTO.held('store_prices_monthly', n, n ? [n + ' linked item' + (n === 1 ? '' : 's')] : []);
    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true, held: h.held, would: h.would }) };
  }
  const out = await L.run({ scheduled: true, kv: deps.kv, fetchPage: deps.fetchPage, sleep: deps.sleep, addCard: deps.addCard, base: deps.base });
  try { console.log('[store-prices-scheduled]', JSON.stringify({ day: out.day, checked: out.checked, auto: out.auto, review: out.review, failed: out.failed })); } catch (e) {}
  return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(out) };
}
exports.handler = function(event){ return handle(event || {}); };
exports._t = { handle: handle };
