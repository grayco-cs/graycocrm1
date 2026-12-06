// netlify/functions/bigplans-move-background.js — patch BIGPLANS: moves plan sets whose PlanBuilder model is built from CRM storage
// (bucket crm-plans) to Google Drive "GrayCo Plans/<PO> <job>/", 8 MB at a time, then checks Drive's md5Checksum and size against
// the MD5 taken at upload and while reading — only then is the CRM copy removed (a stub with the Drive link stays on the job).
// A background function (up to 15 minutes): started only by bigplans.js (a person's 📦 Move) or the nightly run, with a signature
// made from the server's own key — nothing else can start it.
'use strict';
require('./_lib/pause').install();   /* data-entry mode: every outbound send is checked here first */
const L = require('./_lib/bigplans.js');
exports.handler = async function(event){
  let b = {}; try { b = JSON.parse((event && event.body) || '{}') || {}; } catch (e) { b = {}; }
  const ids = Array.isArray(b.ids) ? b.ids.map(String).slice(0, 50) : [];
  if (!ids.length || !L.signOk(ids, b.ts, b.sig)) return { statusCode: 403, body: '' };
  const out = await L.moveFiles(exports._deps || L.realDeps(), ids, { auto: /auto/.test(String(b.why || '')) });
  try { console.log('[bigplans-move]', JSON.stringify(out.map(x => ({ id: x.id, ok: x.ok, why: x.why })))); } catch (e) {}
  return { statusCode: 200, body: '' };
};
