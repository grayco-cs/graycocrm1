'use strict';
/* GrayCo — patch PORTALJOB (owner 12/3: "If I change a customer's portal, that means for all the customer's jobs. If I want to edit
   only the job and not all the customer's portal with that feature, let me click a little button when editing it.")

   ONE rule for "what does this job's portal show", per section of 👤 What the customer sees (portalshow.js KEYS):
       the job's own pick  >  the customer's pick  >  the company default (Automatic: portalshow.js resolve)
     • the job's own pick   project.portalOverrides = { <key>: 'on' | 'off' | 'auto', by, at }  ("Only this job" ON, a Job only chip)
                            + the older per-job picks project.portalShow = { <key>: 'on' | 'off' } (set before PORTALJOB: they were
                            made for that one job, so they count as job-only too; ↺ Use the customer's setting clears both)
     • the customer's pick  gc_kv "gc_portal_cust" = { customers: { <ckey>: { name, show: { <key>: 'on' | 'off' }, by, at } }, log: [] }
                            ckey = 'c:' + the customer record's id, else 'n:' + the job's client name (lower case, single spaces)
     • the company default  Automatic (the company switch gc_portal_settings.plans, residential / commercial / GC job)
   Every change and every reset is kept in a history list (project.portalOverrideLog, gc_portal_cust.log) — never purged.
   The servers call jobView(data, p) where they read the job's switches (portal.js portalShowFor); nothing else changes.
   Pure helpers + one cached read (20 s per function instance, read only when a portal asks; no timers). */
const PS = require('./portalshow.js');
const KEYS = PS.KEYS;
const KV_KEY = 'gc_portal_cust';
const MODES = ['on', 'off', 'auto'];
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function nameKey(v){ return low(v).replace(/\s+/g, ' '); }

/* the customer record of a job (the same match as portal.js custRecOf: its customerId, else the client's name) */
function custRec(data, p){
  if (!p) return null;
  const nm = nameKey(p.client || p.customer || p.clientName);
  return arr(data && data.customers).find(function(c){ return c && c.deleted !== true && ((s(c.id) && s(c.id) === s(p.customerId)) || (nm && nameKey(c.name || c.company) === nm)); }) || null;
}
function custKey(data, p){
  const c = custRec(data, p);
  if (c && s(c.id)) return 'c:' + s(c.id);
  const nm = nameKey(p && (p.client || p.customer || p.clientName));
  return nm ? 'n:' + nm.slice(0, 120) : '';
}
function custName(data, p){ const c = custRec(data, p); return s((c && (c.name || c.company)) || (p && (p.client || p.customer || p.clientName))).slice(0, 120); }

/* the job's own picks: overrides ('on' / 'off' / 'auto') first, then the older portalShow ('on' / 'off') */
function jobPicks(p){
  const o = obj(p && p.portalOverrides), legacy = PS.norm(p && p.portalShow), out = {};
  KEYS.forEach(function(k){ const m = low(o[k]); if (MODES.indexOf(m) >= 0) out[k] = { m: m, legacy: false }; else if (legacy[k]) out[k] = { m: legacy[k], legacy: true }; });
  return out;
}
function custPicks(cust){ return PS.norm(cust && cust.show); }
/* per key: { m: 'on'|'off'|'auto', src: 'job'|'customer'|'company', legacy? } */
function layer(p, cust){
  const j = jobPicks(p), c = custPicks(cust), out = {};
  KEYS.forEach(function(k){
    if (j[k]) out[k] = { m: j[k].m, src: 'job', legacy: j[k].legacy };
    else if (c[k]) out[k] = { m: c[k], src: 'customer' };
    else out[k] = { m: 'auto', src: 'company' };
  });
  return out;
}
/* the job as portalshow.js resolve() reads it: portalShow = the picks that win (Automatic = no pick) */
function apply(p, cust){
  if (!p || p._pcfgAuto) return p;   /* portal.js 'portalsee': what Automatic means, nothing layered */
  const L = layer(p, cust), ps = {};
  KEYS.forEach(function(k){ if (L[k].m === 'on' || L[k].m === 'off') ps[k] = L[k].m; });
  return Object.assign({}, p, { portalShow: ps });
}

/* ── the customer picks (gc_kv gc_portal_cust) ── */
function sbUrl(){ return String(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svc(){ return String(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''); }
/* a classic service key (a JWT) goes as apikey AND Bearer; a newer sb_secret_… key as apikey only (as portal.js keyHeaders) */
function hdr(extra){ const k = svc(), jwt = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k); return Object.assign(jwt ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, { 'Content-Type': 'application/json' }, extra || {}); }
function normStore(v){ v = obj(v); return { customers: obj(v.customers), log: arr(v.log) }; }
let CACHE = { at: 0, v: null, stamp: '' };
async function readRow(){
  const r = await globalThis.fetch(sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + KV_KEY, { headers: hdr() });
  if (!r.ok) throw new Error('gc_portal_cust read ' + r.status);
  const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
  return { v: normStore(row && row.value), stamp: s(row && row.updated_at), exists: !!row };
}
async function load(fresh){
  if (!fresh && CACHE.v && Date.now() - CACHE.at < 20000) return CACHE.v;
  if (!svc()) return CACHE.v || normStore(null);
  try { const x = await readRow(); CACHE = { at: Date.now(), v: x.v, stamp: x.stamp }; return x.v; }
  catch (e) { return CACHE.v || normStore(null); }   /* a hiccup: the customer picks we had (or none: the job's own + Automatic) */
}
function custOf(store, key){ const c = key ? obj(store && store.customers)[key] : null; return c && typeof c === 'object' ? c : null; }
/* is there anything staff put in this job's content features? (true / false; a feature we cannot tell from the job: left out) */
function liveRows(l){ return arr(l).filter(function(x){ return x && typeof x === 'object' && x.archived !== true && x.hidden !== true && x.deleted !== true; }); }
function contentOf(data, p){
  const pid = s(p && p.id);
  const tasks = liveRows(p && p.portalTasks).filter(function(x){ return s(x.text); }).length;
  const posts = liveRows(p && p.portalPosts).concat(arr(data && data.gc_portal_auto_posts).filter(function(x){ return x && s(x.pid) === pid && x.hidden !== true; }))
    .filter(function(x){ return s(x.text) || arr(x.files).length; }).length;
  return { checklist: tasks > 0, updates: posts > 0 };
}
/* what the portal servers call: the job with its layered picks (+ what it has in it, for Automatic) */
async function jobView(data, p){
  if (!p) return p;
  if (p._pcfgAuto) return Object.assign({}, p, { _pcHas: contentOf(data, p) });
  let store = null; try { store = await load(false); } catch (e) { store = null; }
  return Object.assign(apply(p, custOf(store, custKey(data, p))), { _pcHas: contentOf(data, p) });
}
/* a hidden content feature sends nothing (portal.js showApply) */
function strip(view, sh){
  if (!view || !sh) return view;
  if (sh.checklist === false) view.checklist = [];
  if (sh.updates === false) view.posts = [];
  return view;
}
/* cust-care (We need from you) / selections (Your selections): is this feature turned off on the job? (Hide only — empty cards hide themselves) */
async function hiddenFor(pid, key){
  try {
    const C = require('../portal.js')._core, data = await C.crmData(false), p = C.findProject(data, s(pid));
    if (!p) return false;
    return (await C.portalShowFor(data, p))[key] === false;
  } catch (e) { return false; }
}
/* one customer pick: value 'on' | 'off' | 'auto' ('auto' takes the customer's pick away) — the change goes in the log */
function setPick(store, key, name, k, v, by, at){
  store = normStore(store);
  if (!key || KEYS.indexOf(k) < 0 || MODES.indexOf(v) < 0) throw new Error('bad pick');
  const cur = Object.assign({}, custOf(store, key) || {}), show = PS.norm(cur.show), from = show[k] || 'auto';
  if (v === 'auto') delete show[k]; else show[k] = v;
  const next = Object.assign({}, store, { customers: Object.assign({}, store.customers) });
  next.customers[key] = Object.assign({}, cur, { name: s(name || cur.name).slice(0, 120), show: show, by: s(by).slice(0, 120), at: at });
  next.log = store.log.concat([{ at: at, by: s(by).slice(0, 120), ckey: key, key: k, from: from, to: v, what: v === 'auto' ? 'customer pick removed' : 'customer pick' }]);
  return { store: next, from: from, changed: from !== v };
}
/* read → change → write when nobody wrote in between (updated_at); 3 tries */
async function saveCustPick(key, name, k, v, by){
  if (!svc()) throw new Error('no SUPABASE_SERVICE_KEY');
  for (let i = 0; i < 3; i++) {
    const cur = await readRow(), at = new Date().toISOString();
    const out = setPick(cur.v, key, name, k, v, by, at);
    if (!out.changed) return { ok: true, unchanged: true, customer: custOf(cur.v, key) };
    let r;
    if (cur.exists) r = await globalThis.fetch(sbUrl() + '/rest/v1/gc_kv?key=eq.' + KV_KEY + (cur.stamp ? '&updated_at=eq.' + encodeURIComponent(cur.stamp) : ''), { method: 'PATCH', headers: hdr({ Prefer: 'return=representation' }), body: JSON.stringify({ value: out.store, updated_at: at }) });
    else r = await globalThis.fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr({ Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: KV_KEY, value: out.store, updated_at: at }) });
    if (!r.ok) throw new Error('gc_portal_cust write ' + r.status);
    let rows = null; try { rows = await r.json(); } catch (e) { rows = null; }
    if (Array.isArray(rows) && rows.length === 0) {
      const again = await readRow();
      if (again.stamp !== cur.stamp) continue;   /* someone wrote first: read again, change again */
      /* nobody wrote (the time filter did not match its own stamp): write it plainly */
      const r2 = await globalThis.fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: hdr({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ key: KV_KEY, value: out.store, updated_at: at }) });
      if (!r2.ok) throw new Error('gc_portal_cust write ' + r2.status);
    }
    CACHE = { at: Date.now(), v: out.store, stamp: at };
    return { ok: true, customer: custOf(out.store, key), from: out.from };
  }
  throw new Error('busy');
}
/* the history of one customer (newest first) */
function custLog(store, key, n){ return arr(store && store.log).filter(function(x){ return x && x.ckey === key; }).slice(-(n || 40)).reverse(); }

/* ── the job's own picks (the CRM writes them on the project; the same shape is built here for tests and tools) ── */
function overrideSet(p, k, v, by, at){
  if (KEYS.indexOf(k) < 0 || MODES.indexOf(v) < 0) throw new Error('bad pick');
  const o = Object.assign({}, obj(p && p.portalOverrides)), from = jobPicks(p)[k];
  o[k] = v; o.by = s(by).slice(0, 120); o.at = at;
  return { portalOverrides: o, portalOverrideLog: arr(p && p.portalOverrideLog).concat([{ at: at, by: s(by).slice(0, 120), key: k, from: from ? from.m : '', to: v, what: 'job only' }]) };
}
function overrideReset(p, k, by, at){
  const was = jobPicks(p)[k]; if (!was) return null;
  const o = Object.assign({}, obj(p && p.portalOverrides)); delete o[k];
  const out = { portalOverrides: o, portalOverrideLog: arr(p && p.portalOverrideLog).concat([{ at: at, by: s(by).slice(0, 120), key: k, from: was.m, to: '', what: 'reset: uses the customer’s setting', legacy: was.legacy || undefined }]) };
  if (was.legacy) { const ps = PS.norm(p.portalShow); delete ps[k]; out.portalShow = ps; }
  o.by = s(by).slice(0, 120); o.at = at;
  return out;
}

module.exports = { KEYS: KEYS, KV_KEY: KV_KEY, custRec: custRec, custKey: custKey, custName: custName, jobPicks: jobPicks, layer: layer, apply: apply,
  load: load, jobView: jobView, contentOf: contentOf, strip: strip, hiddenFor: hiddenFor, custOf: custOf, setPick: setPick, saveCustPick: saveCustPick, custLog: custLog, overrideSet: overrideSet, overrideReset: overrideReset,
  _reset: function(){ CACHE = { at: 0, v: null, stamp: '' }; } };
