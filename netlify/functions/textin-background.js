/* GrayCo — 📱 Texted in, the slow half (patch TEXTIN). A Netlify BACKGROUND function (the name ends in -background): it answers 202 at
   once and may run for minutes, so downloading a text's files from Twilio, keeping them and reading a receipt never makes Twilio's
   webhook time out. It only accepts work handed to it by missed-call.js (signed with an HMAC of the Twilio auth token, 2 minutes).
   All the code is in _lib/textin.js. */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const TI = require('./_lib/textin.js');
exports.handler = async function(event){
  event = event || {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : String(event.body || '');
  if (!TI.handoffOk(event.headers, raw)) return { statusCode: 401, body: 'Not from the text webhook.' };
  let evt = {}; try { evt = JSON.parse(raw || '{}'); } catch (e) { return { statusCode: 400, body: 'Not JSON.' }; }
  if (evt && evt.type === 'compnotice' && evt.id) {   /* patch COMPNOTICE: a confirmed company notice → every active employee (texts + cards) */
    try { const r = await require('./_lib/compnotice.js').deliver(String(evt.id)); console.log('[compnotice] ' + JSON.stringify({ n: r.n || 0, texted: r.texted || 0, failed: r.failed || 0, skipped: r.skipped || undefined })); } catch (e) { console.error('[compnotice] ' + String(e && e.message).slice(0, 160)); }
    return { statusCode: 202, body: '' };
  }
  if (!evt || evt.type !== 'textin' || !evt.p) return { statusCode: 400, body: 'Nothing to do.' };
  try {
    const p = evt.p, who = await TI.whoIs(p.From);   /* patch PMTEXT: + every number on the record and the 🔔 cell */
    if (!who) return { statusCode: 202, body: '' };
    const r = await TI.processMms(p, who);
    console.log('[textin] ' + JSON.stringify({ files: r.files || 0, skipped: r.skipped || 0, target: r.target ? r.target.kind : (r.held ? 'held for a PO' : r.unsure ? 'texted-in inbox' : ''), items: r.items || undefined, sent: !!(r.sent && r.sent.ok) }));
  } catch (e) { console.error('[textin] ' + String(e && e.message).slice(0, 160)); }
  return { statusCode: 202, body: '' };
};
