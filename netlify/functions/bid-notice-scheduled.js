/* GrayCo — 📣 Notice to bidders: the hourly run (patch BIDNOTICE). Finishes a notice whose page was closed mid-send, and sends the ones
   written in quiet hours at 7:00 AM Central. Only notices a person already pressed Send on — nothing new is ever started here.
   netlify.toml: [functions."bid-notice-scheduled"] schedule. Rules: _lib/bidnotice.js */
'use strict';
require('./_lib/pause').install();
exports.handler = async function(){
  try { const r = await require('./subportal.js')._bidnocust.run(() => require('./_lib/bidnotice.js').sweep());   /* patch BIDNOCUST */ return { statusCode: 200, body: JSON.stringify({ ok: true, ran: r.ran }) }; }
  catch (e) { try { console.log('[bid-notice-scheduled] ' + String(e && e.message).slice(0, 200)); } catch (x) {} return { statusCode: 200, body: JSON.stringify({ ok: false }) }; }
};
