/* GrayCo — patch AUTO11, the daily run (the rules are in _lib/care11.js): COI renewal requests to subs (patch OFFFEAT: on
   ✅ Approvals, not sent by themselves), patch OFFFEAT's office run (_lib/offfeat.js daily: lien-deadline and unsigned
   change-order To-Dos, W-9 requests on ✅ Approvals), the warranty
   check-up offer (one approval item per day at most), and the "We need from you" reminders.
   Scheduled in netlify.toml (about 9:35 AM Central). GET ?ping=1 → alive. Anything that is not Netlify's scheduled call
   (body { next_run }) is refused. COI_REQUESTS_OFF=1 / WARRANTY_CHECK_OFF=1 / CUST_NEEDS_REMIND_OFF=1 switch a part off. */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
function isScheduled(event){
  try { const b = JSON.parse((event && event.body) || '{}'); return !!(b && b.next_run); } catch (e) { return false; }
}
exports.handler = async function(event){
  event = event || {};
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const qs = event.queryStringParameters || {};
  if (qs.ping === '1') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, service: 'GrayCo COI requests, warranty check-ups, customer requests' }) };
  if (!isScheduled(event)) return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: 'Scheduled only.' }) };
  const CARE = require('./_lib/care11.js'), out = {};
  const OFF = require('./_lib/offfeat.js');   /* patch OFFFEAT: the office's lien-deadline / unsigned-CO To-Dos and the W-9 requests (all through ✅ Approvals) */
  const AUTO = require('./_lib/automations.js'), KEYS = { coi: 'coi_requests', warranty: 'warranty_checkup_offer', needs: 'we_need_reminders', office: 'office_todos' };   /* patch AUTOPANEL */
  /* patch SUBREVIEW (owner 12/14: ONE expiry-reminder system): the COI / paper reminders are sub-doc-expiry-scheduled.js only (_lib/subauto.js:
     portal at 30 / 14 days, e-mail + text at 7 / 0, weekly after). The older coi_requests run here is off for good (kept in the code, never run). */
  out.coi = { off: true, why: 'one system: sub_doc_expiry (owner 12/14)' };
  for (const [k, f] of [['warranty', CARE.warrRun], ['needs', CARE.needsRun], ['office', OFF.daily]]) {
    try { out[k] = (await AUTO.gate(KEYS[k])) || await f(); } catch (e) { out[k] = { error: String(e && e.message || e).slice(0, 200) }; }
  }
  try { console.log('[care11]', JSON.stringify(out)); } catch (e) {}
  return { statusCode: 200, headers, body: JSON.stringify(Object.assign({ ok: true }, out)) };
};
