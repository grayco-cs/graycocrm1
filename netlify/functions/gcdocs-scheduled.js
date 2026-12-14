/* GrayCo — patch GCDOCS: the GC paperwork sweep (_lib/gcdocs.js sweep). Every 15 minutes (netlify.toml): a job that newly qualifies
   (a GC customer's job reached Approved, or any customer's proposal was approved / signed) gets its COI request to OUR insurance agent,
   GrayCo's W-9 in its portal and a schedule of values draft on ✅ Approvals — once per job; and a COI not back in 2 business days → a card
   to an admin. The first run only records the jobs that already qualify (nothing is sent for them). Nothing goes to a customer.
   GET ?ping=1 → alive. Anything that is not Netlify's scheduled call (body { next_run }) is refused. GCDOCS_OFF=1 switches it off. */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
function isScheduled(event){ try { const b = JSON.parse((event && event.body) || '{}'); return !!(b && b.next_run); } catch (e) { return false; } }
exports.handler = async function(event){
  event = event || {};
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const qs = event.queryStringParameters || {};
  if (qs.ping === '1') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, service: 'GrayCo GC paperwork' }) };
  if (!isScheduled(event)) return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: 'Scheduled only.' }) };
  if (String(process.env.GCDOCS_OFF || '') === '1') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, off: true }) };
  let out;
  try { out = await require('./_lib/gcdocs.js').sweep(); } catch (e) { out = { error: String(e && e.message || e).slice(0, 200) }; }
  try { console.log('[gcdocs]', JSON.stringify(out)); } catch (e) {}
  return { statusCode: out && out.error ? 502 : 200, headers, body: JSON.stringify(Object.assign({ ok: !(out && out.error) }, out)) };
};
