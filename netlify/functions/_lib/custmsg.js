/* netlify/functions/_lib/custmsg.js — patch CUSTMSG (owner 12/17, item 7): the server side of /custmsg-core.js.
   Every automatic customer sender asks allows(kind, job, data) right before it sends: the job's own switch, else the job PM's
   default ("My jobs' customer messages"), else the company default (the ⚡ Automations switch). Store: gc_kv "gc_custmsg"
   (compare-and-set on updated_at), written only through netlify/functions/cust-msg.js (role checked there). */
'use strict';
const CORE = require('../../../custmsg-core.js');
const KEY = CORE.KEY, CACHE_MS = 30 * 1000;
let cache = { at: 0, v: null, upd: '' };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function sb(){ return { url: s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), key: s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) }; }
function H(extra){ const k = sb().key; return Object.assign({ apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, extra || {}); }
function rawFetch(){ const f = globalThis.fetch; return f && f.__gcRaw ? f.__gcRaw : f; }
const _D = {
  now: () => Date.now(),
  read: async () => {
    const e = sb(); if (!e.key) throw new Error('no service key');
    const r = await rawFetch()(e.url + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + KEY, { headers: H() });
    if (!r.ok) throw new Error('read ' + r.status);
    const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
    return { v: row ? obj(row.value) : {}, at: row ? s(row.updated_at) : '' };
  },
  cas: async (value, at) => {
    const e = sb(), t = new Date(_D.now()).toISOString();
    if (!at) {
      const r = await rawFetch()(e.url + '/rest/v1/gc_kv', { method: 'POST', headers: H({ Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: KEY, value, updated_at: t }) });
      if (!r.ok) return false; const rows = await r.json().catch(() => null); return !Array.isArray(rows) || rows.length === 1;
    }
    const r = await rawFetch()(e.url + '/rest/v1/gc_kv?key=eq.' + KEY + '&updated_at=eq.' + encodeURIComponent(at), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ value, updated_at: t }) });
    if (!r.ok) return false; const rows = await r.json().catch(() => []); return Array.isArray(rows) && rows.length === 1;
  },
  autoOn: async key => { try { return await require('./automations.js').isOn(key, { noRan: true }); } catch (e) { return false; } }
};
async function store(fresh){
  if (!fresh && cache.v && _D.now() - cache.at < CACHE_MS) return cache.v;
  try { const r = await _D.read(); cache = { at: _D.now(), v: r.v, upd: r.at }; } catch (e) { cache = { at: _D.now(), v: {}, upd: '' }; }
  return cache.v;
}
/* the job's PM (and APM): { name, email, apmEmail } */
function pmFor(data, p){
  p = obj(p); let pm = null; try { pm = require('../portal.js')._core.pmOf(data || {}, p); } catch (e) { pm = null; }
  const name = s(pm && pm.name) || s(p.pm || p.projectManager);
  let email = low(pm && pm.email) || low(p.pmEmail);
  if (!email && name) { const u = arr(obj(data).users).find(x => low(x.name) === low(name)); if (u) email = low(u.email); }
  return { name, email, apmEmail: low(p.apmEmail || p.apm_email) };
}
async function companyMap(){ const m = {}; for (const x of CORE.KINDS) if (x.auto && !(x.auto in m)) m[x.auto] = await _D.autoOn(x.auto); return m; }
/* every kind's decision for one job (or, with no job, for a PM's default level) */
async function decisions(o){
  o = o || {}; const st = o.store || await store(o.fresh), comp = o.company || await companyMap();
  const pmRec = o.pmEmail ? CORE.pmOf(st, o.pmEmail) : {};
  const jobRec = o.pid ? CORE.jobOf(st, o.pid) : {};
  return CORE.KINDS.map(x => Object.assign({ k: x.k, label: x.label, group: x.group }, CORE.decide(x.k, { job: jobRec, pm: pmRec, pmName: o.pmName, company: CORE.companyOn(x.k, comp) }),
    { company: CORE.companyOn(x.k, comp), pmDefault: typeof obj(pmRec.kinds)[x.k] === 'boolean' ? obj(pmRec.kinds)[x.k] : null, jobSet: typeof obj(jobRec.kinds)[x.k] === 'boolean' ? obj(jobRec.kinds)[x.k] : null }));
}
/* the one question every sender asks: may this kind go for this job? → { on, level, say } (no job → the company default) */
async function decide(kind, p, data){
  if (!CORE.BY[kind]) return { on: true, level: 'n/a', say: 'not a switchable message' };
  const st = await store(), comp = CORE.companyOn(kind, await companyMap());
  if (!p || !s(p.id)) return CORE.decide(kind, { company: comp });
  const pm = pmFor(data, p);
  return CORE.decide(kind, { job: CORE.jobOf(st, p.id), pm: pm.email ? CORE.pmOf(st, pm.email) : {}, pmName: pm.name, company: comp });
}
async function allows(kind, p, data){ try { return !!(await decide(kind, p, data)).on; } catch (e) { return false; } }
/* any job / PM has this kind ON (a sweep whose company switch is off still has work to do) */
async function anyOn(kind){ const st = await store(); const on = r => obj(obj(r).kinds)[kind] === true; return Object.keys(obj(st.job)).some(k => on(st.job[k])) || Object.keys(obj(st.pm)).some(k => on(st.pm[k])); }
async function set(scope, id, kind, value, by){
  for (let i = 0; i < 6; i++) {
    const cur = await _D.read();
    const next = CORE.setOne(cur.v, scope, id, kind, value, by, new Date(_D.now()).toISOString());
    if (await _D.cas(next, cur.at)) { cache = { at: 0, v: null, upd: '' }; return { ok: true, store: next }; }
    await new Promise(r => setTimeout(r, 40 + Math.floor(Math.random() * 120)));
  }
  return { ok: false, error: 'busy — try again' };
}
module.exports = { CORE, KEY, store, pmFor, decisions, decide, allows, anyOn, set, companyMap, _D, _t: { reset: () => { cache = { at: 0, v: null, upd: '' }; } } };
