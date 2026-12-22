// netlify/functions/jobarchive-scheduled.js — patch JOBARCHIVE: once a day (netlify.toml) start the archive's daily tick in the
// background function (a scheduled function has 30 seconds; building / checking ZIPs takes longer). Nothing here answers the web.
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const L = require('./_lib/jobarchive.js');
exports.handler = async function(){
  let ok = false; try { ok = await L.realDeps().kick('tick', []); } catch (e) {}
  try { console.log('[jobarchive-scheduled] tick started: ' + ok); } catch (e) {}
  return { statusCode: 200, body: JSON.stringify({ ok: ok }) };
};
