/* GrayCo — the nightly data check (patch AUTO6; the rules are in _lib/datacheck.js).
   Scheduled in netlify.toml (07:05 UTC = 2:05 AM Central in summer, 1:05 AM in winter). Finds duplicate customers,
   jobs missing a PM / address / contract amount / signed contract, and leads missing a due date / assignee, and
   keeps ONE grouped item on the shared Office To-Do. Never deletes or merges anything.
   patch DATAFULL: it also keeps the per-job data checklist (_lib/jobdata.js) for the CRM's 🧾 Missing job data board, and
   the runs at 12:05 / 13:05 UTC send the MORNING ALERT — whichever of them is 7–9 AM Central (daylight saving or not):
   one e-mail + phone push to the admins and the office, "🧾 Job data check: N jobs need info" (_lib/datacheck.js morning).
   GET ?ping=1 → alive. Anything that is not Netlify's scheduled call (body { next_run }) is refused. */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
function isScheduled(event){
  try { const b = JSON.parse((event && event.body) || '{}'); return !!(b && b.next_run); } catch (e) { return false; }
}
exports.handler = async function(event){
  event = event || {};
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const qs = event.queryStringParameters || {};
  if (qs.ping === '1') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, service: 'GrayCo nightly data check', off: process.env.DATACHECK_OFF === '1' }) };
  if (!isScheduled(event)) return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: 'Scheduled only.' }) };
  { const h = await require('./_lib/automations.js').gate('data_check'); if (h) return { statusCode: 200, headers, body: JSON.stringify(h) }; }   /* patch AUTOPANEL */
  try {
    const DC = require('./_lib/datacheck.js'), core = require('./portal.js')._core;
    const h = require('./_lib/auto-common.js').central(Date.now()).hour;
    let read = null; const keep = Object.assign({}, core, { kvRead: async function(k){ const r = await core.kvRead(k); if (k.indexOf('estimates') >= 0 && k.indexOf('projects') >= 0) read = r; return r; } });   /* patch PLANJOBCOUNT: read once, used twice */
    const out = h >= 7 && h < 10 ? { morning: await DC.morning(core) } : await DC.run(keep);   /* patch DATAFULL: the 7 AM run alerts; the night run checks */
    if (!out.morning && read) { try { out.planJobs = await require('./_lib/planjobcount.js').count(read); } catch (e) { out.planJobs = { mixed: null, linked: null, loose: null }; } read = null; }   /* three numbers, nothing else */
    /* patch LEADORIGIN (owner 12/16): the quiet lead check rides on the night run — channel / trail fills and the 🧭 Lead check list on
       gc_kv "gc_lead_origin" (its first run = the migration, once, archive-only). Never a text or an e-mail. */
    if (!out.morning) { try { out.leadOrigin = await require('./_lib/lead-origin.js').nightly(core, Date.now()); } catch (e) { out.leadOrigin = { ok: false, error: String(e && e.message || e) }; } }
    try { console.log('[data-check]', JSON.stringify(out)); } catch (e) {}
    return { statusCode: 200, headers, body: JSON.stringify(out) };
  } catch (e) { return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: String(e && e.message || e) }) }; }
};
