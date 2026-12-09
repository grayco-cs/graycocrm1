// netlify/functions/owner-weekly-scheduled.js — patch OWNWEEK, the Owners' 📅 Friday update (owner 12/9: "Owner only needs week end
// updates and for the next week on Friday mornings"). netlify.toml: 12:12 and 13:12 UTC on Fridays — only the run that lands in the 7 AM
// Central hour acts (CDT or CST: 7:12 AM Central every Friday), like planpick-scheduled. The work is _lib/ownweek.js run(): read-only, one
// e-mail + one push + one short text to each Owner (by role), the latest kept for the Owner's desktop Home card. OWNWEEK_OFF=1 turns it off.
'use strict';
require('./_lib/pause').install();   /* data-entry mode: every outbound send is checked here first */
function s(v){ return v == null ? '' : String(v).trim(); }
function central(ms){ try { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false, weekday: 'short' }).formatToParts(new Date(ms)), o = {}; p.forEach(x => { o[x.type] = x.value; }); return { hour: parseInt(o.hour, 10) % 24, wd: o.weekday }; } catch (e) { return { hour: -1, wd: '' }; } }
/* the gate (pure; the test checks it): Friday, the 7 AM Central hour */
function due(ms){ const c = central(ms); return c.wd === 'Fri' && c.hour === 7; }
exports.handler = async function(){
  const headers = { 'Content-Type': 'application/json' };
  const now = exports._now ? exports._now() : Date.now();
  if (s(process.env.OWNWEEK_OFF) === '1') return { statusCode: 200, headers, body: JSON.stringify({ ok: true, off: true }) };
  if (!due(now)) return { statusCode: 200, headers, body: JSON.stringify({ ok: true, skipped: 'not Friday 7 AM Central' }) };
  /* the ⚙ Automations panel: the Owners' reports ride the "Approvals digest, scorecard, noon nudge" switch (all OFF → nothing runs) */
  { let h = null; try { h = await require('./_lib/automations.js').gate('approvals_digest'); } catch (e) { h = null; } if (h) return { statusCode: 200, headers, body: JSON.stringify({ ok: true, held: h }) }; }
  let out; try { out = await require('./_lib/ownweek.js').run({ now }); } catch (e) { out = { error: s(e && e.message).slice(0, 160) }; }
  try { console.log('[owner-weekly-scheduled]', JSON.stringify(out).slice(0, 300)); } catch (e) {}
  return { statusCode: 200, headers, body: JSON.stringify({ ok: true, report: out }) };
};
exports._due = due;
