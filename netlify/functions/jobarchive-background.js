// netlify/functions/jobarchive-background.js — patch JOBARCHIVE: the long work (up to 15 minutes): the daily tick (quarterly
// batch, 14-day reminders, verify-then-remove after a download, 30-day ZIP clean-up) and building approved jobs' ZIPs.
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
  try { console.log('[jobarchive] ' + op + ' ' + JSON.stringify(out).slice(0, 900)); } catch (e) {}
  return { statusCode: 200, body: '' };
};
