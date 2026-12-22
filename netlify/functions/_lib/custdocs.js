/* netlify/functions/_lib/custdocs.js — patch PMPLANS (owner 12/22): "Apartment complex maintenance plans are different than commercial or
   residential, always default them off in portal, but if I add a maintenance plan or a document to a customer's profile that's a property
   manager, or to a customer's project that is a property manager, then it gets posted to their maintenance plan on their portal too so they
   see what their plan is."
   Two sources, one list (📋 Maintenance plan on the property manager's portal):
     · gc_kv "gc_cust_docs" — files kept on a CUSTOMER or one of their properties (any customer; the 📦 zip files them here):
       { id, cid, propId, name, ref, hash, type, size, plan, portal, at, by, archived }   archived, never deleted
     · the job documents GrayCo staff put on one of their jobs (jobDocOk below).
   Never here: money papers (invoice, estimate, receipt, contract …: they keep their own rules), anything of a sub's / internal / payroll, a
   file waiting for review, one a person hid. Pure except all() / add() / set(). */
'use strict';
const crypto = require('crypto');
const KEY = 'gc_cust_docs', MAX = 6000;
const s = v => v == null ? '' : String(v).trim(), low = v => s(v).toLowerCase(), arr = v => Array.isArray(v) ? v : [];
const core = () => require('../portal.js')._core;
const PLAN = /maint(enance)?\b.{0,40}\b(plan|program|schedule|agreement|checklist|scope)|\b(plan|program)\b.{0,20}\bmaint|preventive|preventative|\bpm plan\b|roof care|service plan/i;
const MONEY = /\binvoice|\binv\b|receipt|estimate|proposal|quote|\bbid|contract|change.?order|\bco\b.?\d|pay.?app|lien|payment|deposit|\bcost|price|budget|takeoff|supplier|vendor|material list|purchase.?order|\bpo\b/i;
const INTERNAL = /\bsub\b|\bsubs\b|sub.?contract|subcontractor|job sheet|w-?9|\bcoi\b|insurance|certificate|payroll|timesheet|commission|internal|daily log|tax return|claim|adjuster|background|onboarding|license/i;
const FROM = '2026-12-22', IMG = /^image\/|\.(jpe?g|png|heic|webp|gif)$/i;
const isPlan = t => PLAN.test(s(t));
/* a paper GrayCo staff put on a property manager's job → on their 📋 Maintenance plan? */
function jobDocOk(d){
  if (!d || d.deleted === true || d.archived === true || d.docArchived === true || d.superseded || d.supersededBy || d.pmPlanOff === true || !s(d.ref)) return false;
  if (d.internal === true || d.portalNever === true || d.hideFromCustomer === true || d.staffOnly === true || s(d.subOnly) || s(d.subId) || s(d.estimateId) || d.shareSubs === true || d.unsorted === true) return false;
  if (d.portalShare === false && s(d.portalLiveAt)) return false;   /* it was on the portal and a person hid it */
  const t = s(d.name) + ' | ' + s(d.cat) + ' | ' + s(d.docKind || d.kind), plan = isPlan(t.replace(/_/g, ' '));
  try { if (core().reviewHides(d)) return false; if (core().custNeverDoc && core().custNeverDoc(d)) return false; } catch (e) { return false; }
  if (INTERNAL.test(t) || (MONEY.test(t) && !plan)) return false;
  if (/^(sub|crm@|portal-|estin|gdoc|estimate|generated|customer)/i.test(s(d.source)) || /\((customer portal|sub)\)$/i.test(s(d.by))) return false;
  if (plan) return true;
  if (IMG.test(s(d.type)) || IMG.test(s(d.name)) || /photo/i.test(s(d.cat))) return false;   /* pictures live in Photos */
  return !!s(d.by) && s(d.uploadedAt || d.savedAt || d.uploaded).slice(0, 10) >= FROM;   /* "or a document": what staff add from now on */
}
async function all(){ const r = await core().kvListRead(KEY); return r ? arr(r.list) : []; }
/* one list for one customer: their own files + their jobs' (staff see the hidden ones too, marked) */
function listFor(o){
  const mine = arr(o.rows).filter(x => x && !x.archived && s(x.cid) === s(o.cid)).map(x => ({ id: s(x.id), name: s(x.name), propId: s(x.propId), jobId: '', plan: x.plan === true, at: s(x.at), by: s(x.by), ref: s(x.ref), type: s(x.type), shown: x.portal !== false }));
  const have = new Set(mine.map(x => x.ref + '|' + x.propId)), byPid = {}; arr(o.jobs).forEach(j => { byPid[s(j.id)] = j; });
  arr(o.docs).forEach(d => { const j = d && byPid[s(d.pid || d.projectId)]; if (!j) return; const hid = d.pmPlanOff === true; if (!jobDocOk(hid ? Object.assign({}, d, { pmPlanOff: false }) : d)) return;
    const propId = o.propOf(j); if (have.has(s(d.ref) + '|' + propId)) return; have.add(s(d.ref) + '|' + propId);
    mine.push({ id: 'job:' + s(d.id), name: s(d.portalTitleText || d.name), propId: propId, jobId: s(j.id), jobName: s(j.name), plan: isPlan(s(d.name) + ' ' + s(d.cat)), at: s(d.uploadedAt || d.savedAt || d.uploaded), by: s(d.by), ref: s(d.ref), type: s(d.type), shown: !hid }); });
  return mine.sort((a, b) => (b.plan ? 1 : 0) - (a.plan ? 1 : 0) || b.at.localeCompare(a.at));
}
async function signed(list){ const u = list.length ? await require('./portalreq.js').signRefs(list.map(x => x.ref)) : {}; return list.map(x => Object.assign({}, x, { url: u[x.ref] || '' })); }
const okRef = r => /^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/.test(s(r));
async function add(files, by){
  const rows = arr(files).slice(0, 400).filter(f => f && s(f.cid) && okRef(f.ref)).map(f => ({ id: 'CD-' + crypto.randomBytes(6).toString('hex'), cid: s(f.cid).slice(0, 120), propId: s(f.propId).slice(0, 60), name: s(f.name).replace(/[<>]/g, '').slice(0, 160) || 'Document', ref: s(f.ref), hash: s(f.hash).slice(0, 80), type: s(f.type).slice(0, 80), size: Number(f.size) || 0,
    plan: f.plan === true || isPlan(f.name), portal: f.portal !== false, at: new Date().toISOString(), by: s(by).slice(0, 80), archived: false }));
  if (!rows.length) return { error: 'No files to save.' };
  let dup = 0, put = [];
  const r = await core().kvListUpdate(KEY, l => { dup = 0; put = []; rows.forEach(x => { if (l.concat(put).some(y => y && !y.archived && s(y.cid) === x.cid && s(y.propId) === x.propId && s(y.ref) === x.ref)) dup++; else put.push(x); });
    const next = l.concat(put); if (next.length > MAX) return { list: l, check: () => true, result: 'full' }; const ids = put.map(x => x.id);
    return { list: next, check: l2 => ids.every(id => l2.some(y => y && y.id === id)), result: 'ok' }; });
  return r && r.ok ? { saved: put.length, duplicates: dup, ids: put.map(x => x.id) } : { error: 'We could not save it just now. Please try again.' };
}
async function set(cid, id, patch, by){
  let hit = false; const at = new Date().toISOString();
  const r = await core().kvListUpdate(KEY, l => { const x = l.find(y => y && s(y.id) === s(id) && s(y.cid) === s(cid)); hit = !!x; if (x) { if (typeof patch.portal === 'boolean') x.portal = patch.portal; if (patch.archived === true) { x.archived = true; x.archivedAt = at; x.archivedBy = s(by); } x.updatedAt = at; }
    return { list: l, check: l2 => !hit || l2.some(y => y && s(y.id) === s(id) && y.updatedAt === at), result: hit }; });
  return !!(r && r.ok && hit);
}
module.exports = { KEY, isPlan, jobDocOk, all, listFor, signed, add, set };
