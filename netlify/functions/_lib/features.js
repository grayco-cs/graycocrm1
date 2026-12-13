/* netlify/functions/_lib/features.js — patch FEATURES: the server side of the feature switches.
   The module list and the on/off rule are in /features-core.js (the same file the CRM page loads).

     load(fresh)            → the company's plan record (public.gc_company_plan, docs/features.sql) or null.
                              null = no table yet / no row / no service key / the read failed with nothing cached → EVERY MODULE ON.
                              30 s cache per function instance; a read hiccup keeps the last record we had.
     isOn(id)               → true / false (async)
     gate(id, handler, opt) → a Netlify handler that refuses the module's actions while it is off (403 { ok:false, gated:true,
                              module }), a scheduled run is skipped (200 { skipped }). OPTIONS (CORS) always passes. If anything here
                              fails, the real handler runs — a switch can never break a function that is ON.
                              opt.skip(event) → true = let this request through anyway (lien.js: a sub's signing page).
     save(change, by)       → the new record (owner check is the CALLER's job: netlify/functions/features.js). Upsert by company_id;
                              the database trigger writes the history row.
   Single company today (company_id 'grayco'); per-company data separation is a later step. */
'use strict';
const F = require('../../../features-core.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function sbUrl(){ return String(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svc(){ return String(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''); }
function hdr(extra){ const k = svc(), jwt = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k); return Object.assign(jwt ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, { 'Content-Type': 'application/json' }, extra || {}); }
function company(){ return s(process.env.GC_COMPANY_ID) || F.COMPANY; }

const C = { at: 0, rec: undefined, table: null };
/* → { rec, table: true | false | null (unknown) } */
async function read(){
  if (!svc()) return { rec: null, table: null };
  const r = await globalThis.fetch(sbUrl() + '/rest/v1/gc_company_plan?select=*&company_id=eq.' + encodeURIComponent(company()), { headers: hdr() });
  if (r.status === 404 || r.status === 400) {   /* the table is not there yet (PGRST205 / 42P01) */
    let t = ''; try { t = await r.text(); } catch (e) {}
    if (/does not exist|PGRST205|42P01|schema cache/i.test(t) || r.status === 404) return { rec: null, table: false };
  }
  if (!r.ok) throw new Error('plan read ' + r.status);
  const rows = await r.json();
  return { rec: Array.isArray(rows) && rows[0] ? F.norm(rows[0]) : null, table: true };
}
async function load(fresh){
  if (!fresh && C.rec !== undefined && Date.now() - C.at < 30000) return C.rec;
  try { const o = await read(); C.rec = o.rec; C.table = o.table; C.at = Date.now(); }
  catch (e) { if (C.rec === undefined) C.rec = null; C.at = Date.now(); }
  return C.rec;
}
function tableState(){ return C.table; }
async function isOn(id){ try { return F.isOn(await load(false), id); } catch (e) { return true; } }

function refused(id, event){
  const m = F.mod(id) || { name: id };
  const http = !!(event && event.httpMethod);
  if (!http) return { statusCode: 200, body: JSON.stringify({ ok: true, skipped: true, module: id, why: m.name + ' is switched off in ⚙ Admin → Plan & modules.' }) };
  return { statusCode: 403, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify({ ok: false, gated: true, module: id, error: m.name + ' is not part of this company’s plan (⚙ Admin → Plan & modules).' }) };
}
function gate(id, handler, opt){
  if (typeof handler !== 'function') return handler;
  const skip = opt && typeof opt.skip === 'function' ? opt.skip : null;   /* e.g. a sub's signing link keeps working */
  const w = async function(event){
    let on = true;
    try { if (!(event && event.httpMethod === 'OPTIONS') && !(skip && skip(event))) on = await isOn(id); } catch (e) { on = true; }
    if (!on) return refused(id, event);
    return handler.apply(this, arguments);
  };
  w.__gcFeature = id;
  return w;
}

async function save(change, by){
  if (!svc()) throw new Error('no SUPABASE_SERVICE_KEY');
  const cur = await read();
  if (cur.table === false) { const e = new Error('Run docs/features.sql first'); e.code = 'NOTABLE'; throw e; }
  const next = F.apply(cur.rec, change);
  const row = { company_id: company(), tier: next.tier, default_on: next.default_on, modules: next.modules, updated_by: s(by).slice(0, 120), updated_at: new Date().toISOString() };
  const r = await globalThis.fetch(sbUrl() + '/rest/v1/gc_company_plan?on_conflict=company_id', { method: 'POST', headers: hdr({ Prefer: 'resolution=merge-duplicates,return=representation' }), body: JSON.stringify(row) });
  if (!r.ok) throw new Error('plan save ' + r.status);
  const rows = await r.json();
  C.rec = F.norm(Array.isArray(rows) && rows[0] ? rows[0] : row); C.table = true; C.at = Date.now();
  return C.rec;
}
function _reset(){ C.at = 0; C.rec = undefined; C.table = null; }

module.exports = { F: F, load: load, isOn: isOn, gate: gate, save: save, refused: refused, tableState: tableState, company: company, _reset: _reset };
