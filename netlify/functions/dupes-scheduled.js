// netlify/functions/dupes-scheduled.js — patch NODUPES: the nightly duplicate sweep (netlify.toml, once a night). Exact copies → merged by the
// next CRM page that has both (an already-approved dup_merge change: the older record kept, the other archived, never deleted); possible
// duplicates → at most 20 "Possible duplicate" cards a night on ✅ Approvals, the most money first (_lib/dupes.js, rules in /dupes-core.js).
// Nothing is sent to anyone. Netlify does not let anyone call a scheduled function by its URL in production; nothing here answers the web.
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
exports.handler = async function(){
  let out; try { out = await require('./_lib/dupes.js').run(); } catch (e) { out = { ok: false, error: String(e && e.message || e).slice(0, 200) }; }
  try { console.log('[dupes] ' + JSON.stringify(out).slice(0, 900)); } catch (e) {}
  return { statusCode: 200, body: JSON.stringify(out) };
};
