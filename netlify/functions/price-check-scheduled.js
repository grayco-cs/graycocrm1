// netlify/functions/price-check-scheduled.js — patch PRICEUPD: builds the month's 💲 Price check (build materials) and, in January, the
// yearly consumables check (netlify.toml: the 2nd of each month, the morning after the 1st's supplier price read). Real prices only;
// nothing in the price book changes here — a person accepts each line in the CRM. One shared To-Do per check (estimators, PMs, office).
'use strict';
require('./_lib/pause').install();   /* data-entry mode */
const L = require('./_lib/pricecheck.js');
async function handle(event, deps){
  deps = deps || {};
  if (!(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) && !deps.kv) return { statusCode: 500, body: JSON.stringify({ ok: false, error: 'SUPABASE_SERVICE_KEY not set.' }) };
  const AUTO = deps.auto || require('./_lib/automations.js');
  if (!(await AUTO.isOn('price_check_monthly'))) { const h = await AUTO.held('price_check_monthly', null, ['monthly price check']); return { statusCode: 200, body: JSON.stringify({ ok: true, held: h.held }) }; }
  const out = await L.build({ kv: deps.kv, todo: deps.todo, base: deps.base, now: deps.now ? deps.now() : undefined });
  try { console.log('[price-check-scheduled]', JSON.stringify(out).slice(0, 400)); } catch (e) {}
  return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(out) };
}
exports.handler = function(event){ return handle(event || {}); };
exports._t = { handle: handle };
