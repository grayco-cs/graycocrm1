/* netlify/functions/_lib/kvsame.js — patch KVSAME (owner 12/23: "we shouldn't be loading 122 mb ever, especially redownloading things
   77 times; we should have a safeguard for that").
   Measured (tools/tests/test_SRVLOAD.mjs, office-sized made-up lists): the jobs the server runs by itself read the whole job list 78
   times and the whole schedule 80 times an hour, although nothing had changed since the last time.

   ONE RULE, for every function file (installed by pause.js, under its guard): a big gc_kv row this running function already holds is
   not downloaded again while its time stamp (updated_at) is the same. A read of rows by key with their values
     (GET …/gc_kv?key=eq.K | key=in.(A,B,…) & select=…value…, no other filter) first asks for the stamps only (~100 bytes a key); a row
   with the same stamp is answered from memory, the others (changed, new, never read) are downloaded as before.
     · a copy is never older than the database: the stamp is asked on EVERY read, and a compare-and-swap still compares the real stamp;
     · rows under 50 KB are left alone (a second request is not worth it); a read this file does not fully understand goes through as is;
     · if the stamps cannot be read, the plain read is done;
     · memory only (nothing on disk, nothing logged): at most 60 MB, a copy at most 30 minutes, gone when the function instance ends.
   KVSAME_OFF=1 (Netlify environment) turns it off. */
'use strict';
const MIN = 50000, MAX = 60e6, TTL = 30 * 60e3;
let kept = new Map();   /* key → { at: updated_at text, val: JSON text of value, t } */
let big = new Map();    /* a key read without its stamp and found big: asked with it next time */
let bytes = 0;
const S = { reads: 0, served: 0, servedBytes: 0, down: 0 };
const off = () => /^(1|true|yes|on)$/i.test(String(process.env.KVSAME_OFF || ''));
function drop(k){ const o = kept.get(k); if (o) { bytes -= o.val.length; kept.delete(k); } }
function keep(k, at, val){ drop(k); if (!at || val.length < MIN || val.length > MAX / 2) return; while (bytes + val.length > MAX && kept.size) drop(kept.keys().next().value); kept.set(k, { at: String(at), val: val, t: Date.now() }); bytes += val.length; }
const dec = v => { try { return decodeURIComponent(v); } catch (e) { return v; } };
/* the request, when it is a plain read of named rows with their values — else null */
function parse(url, opts){
  if (typeof url !== 'string' || url.indexOf('/rest/v1/gc_kv?') < 0) return null;
  const o = opts || {}; if (o.method && String(o.method).toUpperCase() !== 'GET') return null;
  let hs = o.headers || {}; if (typeof hs.forEach === 'function') { const x = {}; hs.forEach(function(v, k){ x[k] = v; }); hs = x; }
  for (const k of Object.keys(hs)) if (/^(range|accept|prefer|range-unit)$/i.test(k) && !/^application\/json$/i.test(String(hs[k]))) return null;
  const i = url.indexOf('?'), base = url.slice(0, i); let keys = null, cols = null;
  for (const p of url.slice(i + 1).split('&')) {
    if (!p) continue; const j = p.indexOf('='), n = p.slice(0, j), v = dec(p.slice(j + 1));
    if (n === 'select' && !cols) { cols = v.split(','); if (cols.indexOf('value') < 0 || cols.some(function(c){ return c !== 'key' && c !== 'value' && c !== 'updated_at'; })) return null; }
    else if (n === 'key' && !keys) {
      if (/^eq\./.test(v)) keys = [v.slice(3)];
      else { const m = /^in\.\((.*)\)$/.exec(v); if (!m) return null; keys = m[1].split(',').map(function(x){ return x.replace(/^"|"$/g, ''); }); }
      if (keys.some(function(k){ return !k || /["\\()]/.test(k); })) return null;
    } else return null;
  }
  return keys && cols ? { base: base, keys: keys, cols: cols, opts: o } : null;
}
const inUrl = (q, keys, sel) => keys.length === 1 ? q.base + '?select=' + sel + '&key=eq.' + encodeURIComponent(keys[0]) : q.base + '?select=' + sel + '&key=in.(' + keys.map(function(k){ return '"' + encodeURIComponent(k) + '"'; }).join(',') + ')';
const row = (cols, k, val, at) => '{' + cols.map(function(c){ return JSON.stringify(c) + ':' + (c === 'key' ? JSON.stringify(k) : c === 'value' ? val : JSON.stringify(at)); }).join(',') + '}';
const body = async function(r){ return r instanceof Response || typeof r.json !== 'function' ? r.text() : JSON.stringify(await r.json()); };   /* (a test's stand-in may only have json()) */
/* what an answer teaches: big rows with their stamp are kept; big rows without one are asked with it next time */
function learn(q, txt){
  if (txt.length < MIN) { return; }
  let rows; try { rows = JSON.parse(txt); } catch (e) { return; }
  if (!Array.isArray(rows)) return;
  rows.forEach(function(r){ if (!r) return; const k = r.key != null ? String(r.key) : q.keys.length === 1 ? q.keys[0] : ''; if (!k || !('value' in r)) return;
    const val = JSON.stringify(r.value === undefined ? null : r.value); if (val.length < MIN) return;
    if (r.updated_at) keep(k, r.updated_at, val); else big.set(k, 1); });
}
async function read(raw, url, q){
  S.reads++;
  const now = Date.now(); let have = [];
  if (kept.size) have = q.keys.filter(function(k){ const c = kept.get(k); if (c && now - c.t > TTL) { drop(k); return false; } return !!c; });
  if (!have.length) {
    /* nothing kept: the read as it was asked — with the stamp added when one of its rows is known to be big */
    const add = q.cols.indexOf('updated_at') < 0 && q.keys.some(function(k){ return big.has(k); });
    const r = await raw(add ? inUrl(q, q.keys, 'key,value,updated_at') : url, q.opts);
    if (!r || r.status !== 200) return r;
    const t = await body(r); S.down += t.length; learn(q, t);
    if (!add) { const cr = r.headers && typeof r.headers.get === 'function' && r.headers.get('content-range'); return new Response(t, { status: 200, headers: Object.assign({ 'content-type': 'application/json' }, cr ? { 'content-range': cr } : {}) }); }
    return answer(JSON.parse(t).map(function(x){ return row(q.cols, x.key, JSON.stringify(x.value === undefined ? null : x.value), x.updated_at); }));
  }
  const sr = await raw(inUrl(q, q.keys, 'key,updated_at'), q.opts);
  if (!sr || sr.status !== 200) return raw(url, q.opts);
  let st; try { st = await sr.json(); } catch (e) { return raw(url, q.opts); }
  if (!Array.isArray(st) || st.some(function(x){ return !x || x.key == null || !('updated_at' in x); })) return raw(url, q.opts);
  const out = [], need = [];
  st.forEach(function(x){ const c = kept.get(String(x.key)); if (c && c.at === String(x.updated_at)) { S.served++; S.servedBytes += c.val.length; out.push(row(q.cols, String(x.key), c.val, c.at)); } else { drop(String(x.key)); need.push(String(x.key)); } });
  if (need.length) {
    const r = await raw(inUrl(q, need, 'key,value,updated_at'), q.opts);
    if (!r || r.status !== 200) return r;
    const t = await body(r); S.down += t.length; learn(q, t);
    let rows; try { rows = JSON.parse(t); } catch (e) { return raw(url, q.opts); }
    if (!Array.isArray(rows)) return raw(url, q.opts);
    rows.forEach(function(x){ out.push(row(q.cols, String(x.key), JSON.stringify(x.value === undefined ? null : x.value), x.updated_at)); });
  }
  return answer(out);
}
function answer(rows){ return new Response('[' + rows.join(',') + ']', { status: 200, headers: { 'content-type': 'application/json' } }); }
function wrap(raw){
  if (typeof raw !== 'function' || raw.__gcKvSame || typeof Response !== 'function') return raw;
  const f = function(url, opts){
    let q = null; try { q = off() ? null : parse(url, opts); } catch (e) { q = null; }
    return q ? read(raw, url, q) : raw(url, opts);
  };
  f.__gcKvSame = true; f.__gcRaw = raw; return f;
}
module.exports = { wrap, parse, state: function(){ return Object.assign({ kept: kept.size, keptBytes: bytes }, S); }, reset: function(){ kept = new Map(); big = new Map(); bytes = 0; },
  _t: { box: function(b){ const o = { kept: kept, big: big, bytes: bytes }; if (b) { kept = b.kept; big = b.big; bytes = b.bytes; } return o; } } };   /* tests: one function instance's memory */
