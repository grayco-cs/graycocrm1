/* GrayCo — patch SUBQUIET (owner 12/9: "Don't send a bunch of e-mails to subs … just when it's urgent"): the hourly run that sends the
   sub notices that waited — an urgent one that came in quiet hours (6 PM – 7 AM Central) or after that sub's one e-mail of the day —
   as ONE bundled e-mail (and one text) per sub. The rules are in _lib/subnotify.js. Scheduled only (netlify.toml); GET ?ping=1 → alive.
   SUB_NOTIFY_OFF=1 switches the run off (nothing waiting is lost; it is all in the subs' portals).
   patch INVITEHOLD (owner 12/10): bid-site invites / notices made 6 PM – 7 AM wait here too (e-mail and text); hourly at :02, so the first
   run after quiet hours is 7:02 AM Central; each held item is checked (invite removed, sub blocked, job gone → not sent) and sent once. */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
function isScheduled(event){ try { const b = JSON.parse((event && event.body) || '{}'); return !!(b && b.next_run); } catch (e) { return false; } }
exports.handler = async function(event){
  event = event || {};
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const qs = event.queryStringParameters || {};
  if (qs.ping === '1') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, service: 'GrayCo sub notices' }) };
  if (!isScheduled(event)) return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: 'Scheduled only.' }) };
  if (String(process.env.SUB_NOTIFY_OFF || '') === '1') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, off: true }) };
  let out;
  try { out = await require('./_lib/subnotify.js').flush(); } catch (e) { out = { error: String(e && e.message || e).slice(0, 200) }; }
  try { console.log('[subnotify]', JSON.stringify(out)); } catch (e) {}
  return { statusCode: out && out.error ? 502 : 200, headers, body: JSON.stringify(Object.assign({ ok: !(out && out.error) }, out)) };
};
