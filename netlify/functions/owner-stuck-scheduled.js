// netlify/functions/owner-stuck-scheduled.js — patch OWNWEEK, "N items stuck 48 h" (owner 12/9): anything routed to the office (an Office
// To-Do from the OWNWEEK routes, an approval the office has) that nobody handled for 48 h → ONE text to the Owners, at most once a day,
// weekdays, in the Owners' text hours. netlify.toml: 15:40 and 16:40 UTC — only the run in the 10 AM Central hour acts (about 10:40 AM).
// The work is _lib/ownweek.js stuckTick(). OWNWEEK_OFF=1 turns it off.
'use strict';
require('./_lib/pause').install();
function s(v){ return v == null ? '' : String(v).trim(); }
function centralHour(ms){ try { return +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(new Date(ms)) % 24; } catch (e) { return -1; } }
exports.handler = async function(){
  const headers = { 'Content-Type': 'application/json' };
  const now = exports._now ? exports._now() : Date.now();
  if (s(process.env.OWNWEEK_OFF) === '1') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, off: true }) };
  if (centralHour(now) !== 10) return { statusCode: 200, headers, body: JSON.stringify({ ok: true, skipped: 'not 10 AM Central' }) };
  /* the ⚙ Automations panel: the Owners' reports ride the "Approvals digest, scorecard, noon nudge" switch (all OFF → nothing runs) */
  { let h = null; try { h = await require('./_lib/automations.js').gate('approvals_digest'); } catch (e) { h = null; } if (h) return { statusCode: 200, headers, body: JSON.stringify({ ok: true, held: h }) }; }
  let out; try { out = await require('./_lib/ownweek.js').stuckTick({ now }); } catch (e) { out = { error: s(e && e.message).slice(0, 160) }; }
  try { console.log('[owner-stuck-scheduled]', JSON.stringify(out).slice(0, 300)); } catch (e) {}
  return { statusCode: 200, headers, body: JSON.stringify({ ok: true, report: out }) };
};
