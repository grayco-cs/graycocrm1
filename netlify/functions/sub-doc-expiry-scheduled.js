/* GrayCo — patch SUBAUTO (owner approved 12/9): the sub autopilot for expiring documents (the rules are in _lib/subauto.js).
   Scheduled in netlify.toml: weekdays, once an hour in business hours (the run itself sends only Monday–Friday 8 AM–5 PM Central, at most
   ONE e-mail per sub per day; the PM / office To-Do for an expired COI on an active job is kept up to date on every run).
   ⚡ Automations: sub_doc_expiry (sub sends, ON by default). GET ?ping=1 → alive. Anything that is not Netlify's scheduled call
   (body { next_run }) is refused. SUB_DOC_EXPIRY_OFF=1 switches it off. */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
function isScheduled(event){
  try { const b = JSON.parse((event && event.body) || '{}'); return !!(b && b.next_run); } catch (e) { return false; }
}
exports.handler = async function(event){
  event = event || {};
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const qs = event.queryStringParameters || {};
  if (qs.ping === '1') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, service: 'GrayCo sub document expiry' }) };
  if (!isScheduled(event)) return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: 'Scheduled only.' }) };
  if (String(process.env.SUB_DOC_EXPIRY_OFF || '') === '1') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, off: true }) };
  let out;
  try { out = await require('./_lib/subauto.js').run(); } catch (e) { out = { error: String(e && e.message || e).slice(0, 200) }; }
  try { console.log('[subauto]', JSON.stringify(out)); } catch (e) {}
  return { statusCode: out && out.error ? 502 : 200, headers, body: JSON.stringify(Object.assign({ ok: !(out && out.error) }, out)) };
};
