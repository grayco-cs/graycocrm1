// netlify/functions/mailguard-scheduled.js — patch MAILGUARD: once an hour (netlify.toml). At 7 AM Central → ONE 🛡 Security digest to
// every Admin (Approvals card + push + e-mail) only when something happened overnight; Sunday 8 AM → the weekly 🛡 Security summary
// card. Nothing else — the guard blocks on its own and never waits for this. _lib/mailguard.js tick().
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first (staff pushes / e-mails pass) */
exports.handler = async function(){
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  try { const out = await require('./_lib/mailguard.js').tick({}); try { console.log('[mailguard] tick ' + JSON.stringify({ digest: out.digest ? out.digest.incidents : null, weekly: out.weekly ? out.weekly.incidents : null })); } catch (e) {}
    return { statusCode: 200, headers, body: JSON.stringify(out) }; }
  catch (e) { return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: String(e && e.message || e).slice(0, 160) }) }; }
};
