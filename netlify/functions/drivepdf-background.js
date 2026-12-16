// netlify/functions/drivepdf-background.js — patch PLANTAKEOFF: Google Drive links on bid jobs → PDF copies on the job's plan list
// (_lib/drivepdf.js ensure). A background function (answers 202 at once, may run up to 15 minutes): started only by _lib/drivepdf.js
// kick() (bid-hub post / plan link added, a sub loading jobs whose copy is missing or old), with a signature made from the server's own
// key — nothing else can start it.
'use strict';
require('./_lib/pause').install();   /* data-entry mode: every outbound send is checked here first */
const DP = require('./_lib/drivepdf.js');
exports.handler = async function(event){
  let b = {}; try { b = JSON.parse((event && event.body) || '{}') || {}; } catch (e) { b = {}; }
  const ids = Array.isArray(b.ids) ? b.ids.map(String).slice(0, 20) : [];
  if (!ids.length || !DP.signOk(ids, b.ts, b.sig)) return { statusCode: 403, body: '' };
  const D = exports._deps || DP.realDeps(), SP = exports._sp || require('./subportal.js')._hub, out = [];
  for (const id of ids) {
    try { const r = await SP.getRow('jobs', id); if (!r || !r.data) { out.push({ id, ok: false, why: 'no job' }); continue; }
      const res = await DP.ensure(r.data, { deps: D, budgetMs: 12 * 60e3, leaseMs: 14 * 60e3, force: /posted/.test(String(b.why || '')) });
      out.push({ id, ok: res.ok, copied: res.copied || 0, refused: (res.refused || []).length, more: !!res.more });
      if (/posted/.test(String(b.why || ''))) { try { const V = require('./_lib/subvis.js'); await require('./_lib/drivepublic.js').queue((r.data.plansLinks || []).filter(l => l && V.visible(l, 'link')), { where: String(r.data.title || r.data.name || ''), jobId: id }); } catch (e) {} }   /* patch DLFIX-DRIVE: still private → 🔗 card for admin + office */
    } catch (e) { out.push({ id, ok: false, why: String(e && e.message || e).slice(0, 120) }); }
  }
  try { console.log('[drivepdf]', JSON.stringify(out)); } catch (e) {}
  return { statusCode: 200, body: '' };
};
