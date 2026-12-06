// netlify/functions/permit-records-scheduled.js — patch PERMITS2 (netlify.toml, daily ~8:41 AM Central in winter / 9:41 in summer):
//   · Mondays: the weekly 🏢 Office To-Do "Download new Shelby County permits from Develop 901 … import them" (once a week) —
//     patch PERMITS3: only when Develop 901's public feed (read daily by permit-watch.js) is off, failing or stale;
//   · the 1st–10th: the MSCCE public-records request for last month's permit list — only when it is switched on and has an
//     address (Owner setup → MSCCE permit list request; OFF by default). Once a month.
// Nothing here answers the web. PERMITS_OFF=1 stops it. (_lib/permit-records.js)
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode holds the MSCCE e-mail */
exports.handler = async function(){
  if (String(process.env.PERMITS_OFF || '').trim() === '1') return { statusCode: 200, body: JSON.stringify({ ok: true, off: true }) };
  const R = require('./_lib/permit-records.js'), out = {};
  /* WKSTALE: the Monday Office To-Do is an Office To-Do builder — ⚡ Automations office_todos (ON by default); OFF: no To-Do, held.
     (The MSCCE e-mail below has its own switch in Owner setup, OFF and with no address by default.) */
  try { const AUTO = require('./_lib/automations.js'); out.weekly = (await AUTO.isOn('office_todos')) ? await R.weeklyTask() : await AUTO.held('office_todos', null, ['Develop 901 permit download']); } catch (e) { out.weekly = { error: String(e && e.message || e).slice(0, 120) }; }
  try { out.mscce = await R.monthly(); } catch (e) { out.mscce = { error: String(e && e.message || e).slice(0, 120) }; }
  try { console.log('[permit-records]', JSON.stringify(out)); } catch (e) {}
  return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ ok: true }, out)) };
};
