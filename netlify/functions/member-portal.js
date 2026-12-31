// netlify/functions/member-portal.js — patch SIGNUPHOME: the page of somebody who signed up and has no job yet (portal.grayco-cs.com/my#<key>).
// PUBLIC: POST { k: <the key of their link>, action: 'state' | 'request' | 'refer', … }. The rules are in _lib/memberhome.js.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: every outbound send is checked here first */
exports.handler = async function(event){
  event = event || {}; const C = require('./portal.js')._core, t0 = Date.now(), ip = C.ipOf(event);
  const headers = Object.assign(C.gcCors(event, 'POST, OPTIONS', ''), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  const reply = (code, o) => ({ statusCode: code, headers, body: JSON.stringify(o) });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return reply(405, { ok: false, error: 'Method not allowed' });
  if (C.limited(ip)) return reply(429, { ok: false, error: 'Too many tries. Please call GrayCo 901-585-0944.' });
  let b = null; try { b = JSON.parse(event.body || '{}'); } catch (e) {} if (!b || typeof b !== 'object') return reply(400, { ok: false, error: 'Bad request' });
  try {
    const r = await require('./_lib/memberhome.js').portal(b);
    if (r.code === 404) { C.noteBad(ip); const w = 250 - (Date.now() - t0); if (w > 0) await new Promise(f => setTimeout(f, w)); }   /* a wrong key answers no faster */
    return reply(r.code, r.body);
  } catch (e) { return reply(503, { ok: false, error: 'We could not do that just now. Please try again, or call GrayCo 901-585-0944.' }); }
};
try { require('./_lib/brand.js').installResend(); } catch (e) {}
exports.handler = require('./_lib/pubguard.js').wrap('member-portal', exports.handler, { preset: 'portal' });
