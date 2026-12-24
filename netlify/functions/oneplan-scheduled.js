/* GrayCo — patch ONEPLAN: the twice-an-hour look for plan files added to a lead or project whose bid job is posted (a phone that was closed
   right after the upload, a file that came by e-mail): they go on the bid job once (_lib/oneplan.js — plans only, never a doubled or
   taken-off file, nothing e-mailed beyond the answer to a sub's own open request for plans). Scheduled only; netlify.toml. */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
function isScheduled(event){ try { const b = JSON.parse((event && event.body) || '{}'); return !!(b && b.next_run); } catch (e) { return false; } }
exports.handler = async function(event){
  if (!isScheduled(event)) return { statusCode: 403, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: false, error: 'Scheduled only.' }) };
  let r; try { r = await require('./subportal.js')._bidnocust.run(() => require('./_lib/oneplan.js').sweep()); } catch (e) { r = { error: String(e && e.message || e).slice(0, 200) }; }
  try { console.log('[oneplan]', JSON.stringify(r)); } catch (e) {}
  return { statusCode: 200, body: JSON.stringify(Object.assign({ ok: !r.error }, r)) };
};
