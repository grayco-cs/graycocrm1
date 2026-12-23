/* GrayCo — patch DAVIS (owner 12/23): every Saturday at 9 AM Central the week's certified payroll opens in the portal of each sub on each
   Davis-Bacon job — once (a second run, or a retry, opens nothing twice), and a Saturday that was missed is caught up. Portal only: no text and
   no e-mail goes out. The switch: ⚙ Automations → "Davis-Bacon payroll every Saturday" (or DAVIS_OFF=1). Scheduled only (netlify.toml, 14:00 and
   15:00 UTC — one of them is 9 AM in Memphis, summer or winter); GET ?ping=1 → alive. The work is in _lib/davisbacon.js. */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
function isScheduled(event){ try { const b = JSON.parse((event && event.body) || '{}'); return !!(b && b.next_run); } catch (e) { return false; } }
exports.handler = async function(event){
  event = event || {};
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, J = function(c, b){ return { statusCode: c, headers: headers, body: JSON.stringify(b) }; };
  if ((event.queryStringParameters || {}).ping === '1') return J(200, { ok: true, service: 'GrayCo Davis-Bacon Saturday' });
  if (!isScheduled(event)) return J(403, { ok: false, error: 'Scheduled only.' });
  if (String(process.env.DAVIS_OFF || '') === '1') return J(200, { ok: true, off: true });
  const DB = require('./_lib/davisbacon.js'), c = require('./_lib/auto-common.js').central(new Date(DB.D.now()));
  if (c.wd !== 'Sat' || c.hour < 9) return J(200, { ok: true, wait: c.wd + ' ' + c.hour + ':00' });
  let out; try { out = await DB.saturday(); } catch (e) { out = { error: String(e && e.message || e).slice(0, 200) }; }
  try { console.log('[davis-bacon]', JSON.stringify(out)); } catch (e) {}
  return J(out.error ? 502 : 200, Object.assign({ ok: !out.error }, out));
};
