/* GrayCo — a sketch file from Xactimate that somebody put into a job's or a lead's Files goes on its claim (patch XACTSKETCH). Every 10 minutes (netlify.toml).
   Sends nothing to anybody. All the code is in _lib/sketchin.js. */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE */
exports.handler = async function(){ const r = await require('./_lib/sketchin.js').run().catch(e => ({ error: String(e && e.message || e).slice(0, 160) })); if (!r.same) console.log('[sketchin] ' + JSON.stringify(r)); return { statusCode: r.error ? 502 : 200, body: JSON.stringify(r) }; };
