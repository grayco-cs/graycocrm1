// netlify/functions/claim-mail-scheduled.js — patch CLAIMSMAIL: every 5 minutes (netlify.toml). Finishes the claims@ e-mails that are kept but
// not done yet (a slow mail service, a busy database, a crash) and puts back any that a computer's older copy of the list overwrote.
// It contacts nobody outside; _lib/claimmail.js sweep() has the rules.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE */
exports.handler = async function(){
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  try {
    const h = await require('./_lib/automations.js').gate('claims_inbox', 1, []); if (h) return { statusCode: 200, headers, body: JSON.stringify({ ok: true, held: h.held }) };
    const out = await require('./claim-inbox.js').sweep(); if (out.open) console.log('[claim-mail] ' + JSON.stringify(out)); return { statusCode: 200, headers, body: JSON.stringify(out) };
  } catch (e) { return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: String(e && e.message || e).slice(0, 160) }) }; }
};
