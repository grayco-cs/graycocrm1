// netlify/functions/jobarchive-background.js — patch JOBARCHIVE: the long work (up to 15 minutes): the daily tick (the quarterly
// batch for Admin approval) and filing approved jobs' ZIPs to Google Drive (verify, then remove from CRM storage).
// Started only by jobarchive-scheduled.js / jobarchive.js with a signature made from the server's own key.
'use strict';
require('./_lib/pause').install();   /* data-entry mode: every outbound send is checked here first */
const L = require('./_lib/jobarchive.js');
exports.handler = async function(event){
  let b = {}; try { b = JSON.parse((event && event.body) || '{}') || {}; } catch (e) { b = {}; }
  const op = String(b.op || ''), pids = Array.isArray(b.pids) ? b.pids.map(String).slice(0, 100) : [];
  if (!/^(tick|build)$/.test(op) || !L.bgOk(op, pids, b.ts, b.sig)) return { statusCode: 403, body: '' };
  const D = exports._deps || L.realDeps();
  let out; try { out = op === 'tick' ? await L.tick(D) : await L.build(D, pids, { name: 'Admin approval' }); } catch (e) { out = { ok: false, error: String(e && e.message || e).slice(0, 200) }; }
  if (op === 'tick') { try { const Q = require('./_lib/qarchive.js'); const q = await Q.tick(exports._qdeps || Q.realDeps()); out = Object.assign({}, out, { qarchive: q }); } catch (e) { out = Object.assign({}, out, { qarchiveError: String(e && e.message || e).slice(0, 200) }); } }   /* patch QARCHIVE: the quarterly archive rides the same daily sweep */
  if (op === 'tick') { try { const A = require('./_lib/arch90.js'); const r = await A.tick(exports._adeps || A.realDeps()); out = Object.assign({}, out, { arch90: r }); } catch (e) { out = Object.assign({}, out, { arch90Error: String(e && e.message || e).slice(0, 200) }); } }   /* patch ARCH90: the 90-day archive file rides the same daily sweep */
  try { console.log('[jobarchive] ' + op + ' ' + JSON.stringify(out).slice(0, 900)); } catch (e) {}
  return { statusCode: 200, body: '' };
};
