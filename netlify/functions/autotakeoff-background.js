/* GrayCo — ⚡ the server reads queued plan sets (patch SERVERREAD). A Netlify BACKGROUND function: it answers 202 at once and may run up to
   15 minutes. It only accepts the signed hand-off from bid-alerts.js. All the code is in _lib/autoread.js. */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE */
exports.handler = require('./_lib/autoread.js').handler;
