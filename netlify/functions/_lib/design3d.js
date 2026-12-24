'use strict';
/* design3d.js — patch PORTAL3D (owner 12/23): the 3D design on the customer's portal. Rules: /design3d-core.js (shared with the CRM).
     hint(C, data, p)            a cheap "is there one?" from what the view already read (the page then asks for the list; no hint = no button)
     portal(C, data, p, body)    op 'list' → [{ id, kind: 'html'|'pdf'|'image'|'model', title, url? }] · op 'open' id → { url } (a fresh 1-hour link)
                                 or { model } (walls, rooms, fixtures, roofs and finishes only — core.forCustomer)
   Only this job's own designs: a document of this job, a plan of this job or of its own lead. Another job's id answers 404. Read only. */
const CORE = require('../../../design3d-core.js');
const VP = require('./visitportal.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const TTL = 60 * 1000; let cache = null;   /* the plans list is big: kept a minute */
function idsOf(data, p){ let l = []; try { l = VP.leadIdsOf(data, p); } catch (e) {} return [s(p.id)].concat(l); }
function docsOf(C, data, p){
  const mine = {}; idsOf(data, p).forEach(function(i){ if (i) mine[i] = 1; });   /* patch ATTICPLAN: a page saved while the job was still a lead is the job's too */
  return CORE.onePerPlan(arr(data.projectDocs).filter(function(d){ if (!CORE.docOn(d) || C.reviewHides(d)) return false; const at = s(d.pid || d.projectId || d.jobId); return at === s(p.id) || (!!s(d.design3d.planId) && mine[at] === 1); })).slice(0, 12);
}
function hint(C, data, p){ return docsOf(C, data, p).length > 0 || CORE.mayHave(p, data.estimates, idsOf(data, p)); }
async function plans(C){
  if (cache && Date.now() - cache.at < TTL) return cache.list;
  const list = arr((await C.kvRead(['gc_pb_plans'])).gc_pb_plans); cache = { at: Date.now(), list: list }; return list;
}
async function planOf(C, data, p){
  const ids = idsOf(data, p); if (!CORE.mayHave(p, data.estimates, ids)) return null;
  let gc = true; try { gc = C.portalStyle(data, p).gc === true; } catch (e) {}
  return CORE.pick(p, await plans(C), ids, { gc: gc, pages: CORE.pagesOn(docsOf(C, data, p)) }).plan;
}
async function portal(C, data, p, body){
  const op = s(body.op) || 'list', docs = docsOf(C, data, p);
  if (op === 'open') {
    const id = s(body.id);
    if (id.indexOf('m:') === 0) {
      const x = await planOf(C, data, p); if (!x || 'm:' + s(x.id) !== id) return { code: 404, body: { ok: false, error: 'That design is not in your portal.' } };
      return { code: 200, body: { ok: true, kind: 'model', model: CORE.forCustomer(x.data) } };
    }
    const d = docs.find(function(x){ return 'd:' + s(x.id) === id; }); if (!d) return { code: 404, body: { ok: false, error: 'That design is not in your portal.' } };
    const u = (await C.signRefs([d.ref]))[d.ref]; if (!u) return { code: 503, body: { ok: false, error: 'We could not open the design just now. Please try again in a minute.' } };
    return { code: 200, body: { ok: true, kind: CORE.kindOf(d), url: u } };
  }
  const signed = docs.length ? await C.signRefs(docs.map(function(d){ return d.ref; })) : {};
  const items = docs.filter(function(d){ return signed[d.ref]; }).map(function(d){ return { id: 'd:' + s(d.id), kind: CORE.kindOf(d), title: CORE.title(d), url: signed[d.ref] }; });
  let x = null; try { x = await planOf(C, data, p); } catch (e) { x = null; }
  if (x) items.push({ id: 'm:' + s(x.id), kind: 'model', title: '3D model' });
  return { code: 200, body: { ok: true, items: items } };
}
/* staff: { gc, plan } — is this a job where we are the sub, and the id of the model the customer gets now ('' = none) */
async function state(C, data, p){
  let gc = true; try { gc = C.portalStyle(data, p).gc === true; } catch (e) {}
  let x = null; try { x = await planOf(C, data, p); } catch (e) {}
  return { gc: gc, plan: x ? s(x.id) : '' };
}
module.exports = { state: state, hint: hint, portal: portal, _reset: function(){ cache = null; } };
