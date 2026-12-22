// netlify/functions/app-news.js — patch APPNEWS: 📣 News & offers to the customers' portal app. Admins only (by role).
//   GET → { ok, phones, ready, list }   POST { op: 'send', id, title, text } | { op: 'archive', id }
// A portal post + a phone notification. Never an e-mail, never a text (_lib/appnews.js).
'use strict';
require('./_lib/pause').install();
const N = require('./_lib/appnews.js');
function J(code, b){ return { statusCode: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(b) }; }
exports.handler = async function(event){
  event = event || {};
  const who = await (exports._auth || require('./bid-inbox.js')._test.staffAuth)(event);
  if (!who || !who.ok) return J((who && who.code) || 401, { ok: false, error: (who && who.error) || 'Sign in first.' });
  if (!who.admin) return J(403, { ok: false, error: 'Only an admin sends news to customers.' });
  const core = require('./portal.js')._core;
  try {
    if (event.httpMethod === 'GET') return J(200, await N.view(core));
    if (event.httpMethod !== 'POST') return J(405, { ok: false, error: 'Method not allowed.' });
    let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Not JSON.' }); }
    if (b.op === 'archive') { const r = await N.archive(core, b.id, who); return J(r.ok ? 200 : r.code, r.ok ? await N.view(core) : r); }
    if (b.op !== 'send') return J(400, { ok: false, error: 'Bad request.' });
    const r = await N.add(core, b, who); if (!r.ok) return J(r.code, r);
    let f = {}; try { f = await N.flush(core); } catch (e) { f = { held: 'the next hourly run', sent: 0 }; }
    return J(200, Object.assign(await N.view(core), { sent: f.sent || 0, held: f.held || '' }));
  } catch (e) { return J(502, { ok: false, error: 'Could not do that just now. Try again.' }); }
};
