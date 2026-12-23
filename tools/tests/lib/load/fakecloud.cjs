/* fakecloud.cjs — an in-memory PostgREST (gc_kv, gc_admin_kv, any table) behind global.fetch, for load tests of the server functions.
   Office-sized MADE-UP lists; counts bytes and full downloads per key. Nothing leaves the machine: every other address is answered 200 {}. */
'use strict';
const cloud = new Map(), tables = {}, M = { reads: 0, down: 0, up: 0, by: {}, fn: '', byFn: {}, ext: {} };
let clock = 0; const iso = () => new Date(Date.now() + (clock++ % 1000)).toISOString();
const pad = n => 'Made-up words. '.repeat(Math.ceil(n / 15)).slice(0, n), ago = d => new Date(Date.now() - d * 864e5).toISOString();
const text = new Map();   /* key → JSON text (kept, so sizes are not counted again) */
function set(key, value, at){ cloud.set(key, { key, value: JSON.parse(JSON.stringify(value === undefined ? null : value)), updated_at: at || iso() }); text.set(key, null); }
function get(key){ const r = cloud.get(key); return r ? JSON.parse(JSON.stringify(r.value)) : undefined; }
function txt(key){ let t = text.get(key); if (t == null) { t = JSON.stringify(cloud.get(key).value); text.set(key, t); } return t; }
function seed(x){
  x = x || 1; cloud.clear(); text.clear(); for (const k in tables) delete tables[k];
  const list = (k, n, size, f) => set(k, Array.from({ length: Math.round(n * x) }, (_, i) => Object.assign({ id: k.slice(0, 2).toUpperCase() + i, notes: pad(size), createdAt: ago(20), updatedAt: ago(20) }, f(i))), ago(1));
  list('projects', 200, 2800, i => ({ po: 'PO-' + (7000 + i), name: 'Demo Job ' + i, client: 'Sample Customer ' + i, customerId: 'CU' + i, address: (100 + i) + ' Demo St', pm: 'Demo PM', status: i % 3 ? 'active' : 'complete', contract: 1000 + i }));
  list('leads', 200, 2800, i => ({ name: 'Lead ' + i, stage: 'New Lead', status: 'New' }));
  list('schedule', 900, 700, i => ({ pid: 'PR' + (i % 200), title: 'Crew day ' + i, date: ago(i % 60 - 30).slice(0, 10) }));
  list('customers', 400, 200, i => ({ name: 'Sample Customer ' + i }));
  list('invs', 300, 900, i => ({ pid: 'PR' + (i % 200), num: 'INV-' + i, amt: 500 + i, status: 'paid', type: 'client', date: ago(30).slice(0, 10) }));
  list('expenses', 900, 420, i => ({ pid: 'PR' + (i % 200), vendor: 'Demo Supply ' + i, amt: 50 + i, date: ago(40).slice(0, 10), status: 'approved' }));
  list('gcAcctRegister', 900, 420, i => ({ pid: 'PR' + (i % 200), type: 'expense', amount: 50 + i, date: ago(40).slice(0, 10) }));
  list('estimates', 220, 11000, i => ({ pid: 'PR' + (i % 200), name: 'Estimate ' + i, total: 9000 + i }));
  list('projectDocs', 1500, 260, i => ({ pid: 'PR' + (i % 200), name: 'Paper ' + i + '.pdf', ref: 'sb:crm-files/x' + i }));
  list('subs', 120, 600, i => ({ name: 'Sample Sub ' + i, trade: 'Drywall', email: 'sub' + i + '@example.com' })); list('vendors', 120, 300, i => ({ name: 'Demo Vendor ' + i }));
  set('gc_office_tasks', Array.from({ length: Math.round(700 * x) }, (_, i) => ({ id: 'T' + i, label: 'Made-up to-do ' + i + ' ' + pad(600), done: i % 3 === 0, addedAt: ago(9), updatedAt: ago(9) })), ago(1));
  set('users', [{ id: 'u1', name: 'Demo Admin', email: 'demo_admin@example.com', role: 'Admin', active: true }, { id: 'u2', name: 'Demo PM', email: 'demo_pm@example.com', role: 'Project Manager', active: true }], ago(1));
  set('gc_automation_pause', { on: true, until: '2027-01-01' }, ago(1));
}
const dec = v => { try { return decodeURIComponent(String(v)); } catch (e) { return String(v); } };
const inL = v => dec(v).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, ''));
const rx = p => new RegExp('^' + dec(p).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*') + '$');
function test(v, f){ v = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (f.startsWith('not.')) return !test(v, f.slice(4)); if (f.startsWith('eq.')) return v === dec(f.slice(3)) || (Date.parse(v) && Date.parse(v) === Date.parse(dec(f.slice(3)))); if (f.startsWith('neq.')) return v !== dec(f.slice(4));
  if (f.startsWith('in.')) return inL(f.slice(3)).includes(v); if (f.startsWith('like.')) return rx(f.slice(5)).test(v); if (f.startsWith('ilike.')) return new RegExp(rx(f.slice(6)).source, 'i').test(v);
  if (f.startsWith('gte.')) return v >= dec(f.slice(4)); if (f.startsWith('gt.')) return v > dec(f.slice(3)); if (f.startsWith('lte.')) return v <= dec(f.slice(4)); if (f.startsWith('lt.')) return v < dec(f.slice(3)); if (f === 'is.null') return v === ''; return true; }
const R = (status, body, h) => new Response(status === 204 ? null : typeof body === 'string' ? body : JSON.stringify(body), { status, headers: Object.assign({ 'content-type': 'application/json' }, h || {}) });
const SKIP = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'or', 'and']);
function note(k, n){ const b = M.by[k] || (M.by[k] = { n: 0, bytes: 0 }); b.n++; b.bytes += n; const f = M.byFn[M.fn] || (M.byFn[M.fn] = { reads: 0, down: 0, keys: {} }); f.down += n; const q = f.keys[k] || (f.keys[k] = { n: 0, bytes: 0 }); q.n++; q.bytes += n; }
async function fakeFetch(input, init){
  init = init || {}; const url = typeof input === 'string' ? input : input.url || String(input), m = String(init.method || (input && input.method) || 'GET').toUpperCase();
  let u; try { u = new URL(url, 'https://site.test'); } catch (e) { return R(404, {}); }
  if (u.host !== 'sb.test') { M.ext[u.host] = (M.ext[u.host] || 0) + 1; return R(200, {}); }
  const p = u.pathname; if (!p.startsWith('/rest/v1/')) return R(200, p.startsWith('/storage') ? [] : {});
  const t = p.slice(9), q = [...u.searchParams.entries()], sel = u.searchParams.get('select') || '*', body = init.body ? (() => { try { return JSON.parse(init.body); } catch (e) { return null; } })() : null;
  M.reads++; const f0 = M.byFn[M.fn] || (M.byFn[M.fn] = { reads: 0, down: 0, keys: {} }); f0.reads++;
  if (t.startsWith('rpc/')) return R(404, { message: 'no function' });
  if (t === 'gc_kv') {
    let rows = [...cloud.values()]; q.forEach(([k, v]) => { if (!SKIP.has(k) && !k.includes('->')) rows = rows.filter(r => test(r[k], v)); });
    if (m === 'GET' || m === 'HEAD') {
      const lim = +(u.searchParams.get('limit') || 1e9); rows = rows.slice(0, lim); const cols = sel === '*' ? ['key', 'value', 'updated_at'] : sel.split(',');
      let n = 2; const out = rows.map(r => { const o = {}; cols.forEach(c => { if (c === 'value') { o.value = JSON.parse(txt(r.key)); } else if (c in r) o[c] = r[c]; else o[c.split(':')[0]] = null; }); const b = (cols.includes('value') ? txt(r.key).length : 0) + 90; n += b; if (cols.includes('value')) note(r.key, b); return o; });
      M.down += n; return R(200, m === 'HEAD' ? '' : /pgrst\.object/.test(String((init.headers || {}).Accept || '')) ? out[0] || null : out); }
    M.up += String(init.body || '').length;
    if (m === 'DELETE') { rows.forEach(r => { cloud.delete(r.key); text.delete(r.key); }); return R(204); }
    if (m === 'PATCH') { rows.forEach(r => set(r.key, body.value === undefined ? r.value : body.value, body.updated_at)); return R(200, rows.map(r => ({ key: r.key, updated_at: r.updated_at }))); }
    const list = Array.isArray(body) ? body : [body]; const pref = String((init.headers || {}).Prefer || ''); const done = [];
    for (const r of list) { if (!r || !r.key) continue; if (cloud.has(r.key) && !/merge-duplicates/.test(pref)) { if (/ignore-duplicates/.test(pref)) continue; return R(409, { code: '23505', message: 'duplicate key' }); } set(r.key, r.value, r.updated_at); done.push({ key: r.key, updated_at: cloud.get(r.key).updated_at }); }
    return R(201, done); }
  const T = tables[t] || (tables[t] = []); let rows = T.slice(); q.forEach(([k, v]) => { if (!SKIP.has(k)) rows = rows.filter(r => test(r[k], v)); });
  if (m === 'GET') { const b = JSON.stringify(rows).length; M.down += b; note('table ' + t, b); return R(200, rows, { 'content-range': '0-0/' + rows.length }); }
  if (m === 'DELETE') { tables[t] = T.filter(r => !rows.includes(r)); return R(204); }
  if (m === 'PATCH') { rows.forEach(r => Object.assign(r, body)); return R(200, rows); }
  (Array.isArray(body) ? body : [body]).forEach(r => r && T.push(r)); return R(201, Array.isArray(body) ? body : [body]);
}
function reset(){ M.reads = M.down = M.up = 0; M.by = {}; M.byFn = {}; M.ext = {}; }
module.exports = { cloud, tables, M, seed, set, get, fetch: fakeFetch, reset, txt, pad, ago };
