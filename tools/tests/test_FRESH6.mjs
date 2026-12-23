// test_FRESH6.mjs — patch FRESH6 without a browser: the worker's rules (a phone opens at once from a recent copy; a new version is fetched while the CRM is
// closed, only the files that changed, kept only when it is that build) and the once-a-night look at each device's own minute.  node tools/tests/test_FRESH6.mjs
import fs from 'fs'; import vm from 'vm'; import { execFileSync } from 'child_process';
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 600))); };
const sw = fs.readFileSync('crm-push-sw.js', 'utf8'), V1 = '33.600-2026-12-23-r307', V2 = '33.601-2026-12-24-r308', H = n => String(n).repeat(20).slice(0, 20).replace(/[^0-9a-f]/g, 'a');
const f = h => '/gcb/' + H(h) + '.js';
function worker(o){
  const L = {}, stores = {}, calls = []; const R = (b, h) => ({ ok: true, status: 200, redirected: false, headers: new Map(Object.entries(h || {})), _b: String(b), clone(){ return R(b, h); }, json: async () => JSON.parse(b), text: async () => String(b) });
  const key = u => String(typeof u === 'string' ? u : u.url).replace('https://crm.example', '');
  const C = n => { const m = stores[n] || (stores[n] = new Map()); return { match: async k => m.get(key(k)), put: async (k, r) => { m.set(key(k), r); }, delete: async k => m.delete(key(k)), keys: async () => [...m.keys()].map(u => ({ url: 'https://crm.example' + u })) }; };
  const S = C('gc-crm-shell-v1'); if (o.meta) { S.put('/__gc_shell_meta', R(JSON.stringify(o.meta))); S.put('/index.html', R('<html>COPY')); } const G = C('gc-crm-gcb-v1'); (o.files || []).forEach(x => G.put(x, R('old')));
  const ctx = { self: { addEventListener: (t, fn) => { L[t] = fn; }, location: { origin: 'https://crm.example' }, skipWaiting(){}, navigator: o.nav || {}, clients: { claim: async () => {}, matchAll: async () => [] }, registration: { showNotification: async () => {} } },
    caches: { open: async n => C(n), delete: async n => delete stores[n], match: async k => { for (const n in stores) { const r = stores[n].get(key(k)); if (r) return r; } } }, Response: function(b, i){ return R(b, i && i.headers); }, Request: function(u){ this.url = 'https://crm.example' + u; }, URL, setTimeout, clearTimeout, Promise, JSON, String, Date, Object, Array, Math, Error, encodeURIComponent, console,
    fetch: async u => { const s = key(u); calls.push(s); if (o.offline) throw new TypeError('offline'); if (/version\.txt/.test(s)) return R(V2 + '\n'); if (/build-/.test(s)) return R(JSON.stringify({ files: [f(1), f(2), f(3)] })); if (/^\/gcb\//.test(s)) return R('js'); return R('<html>var BUILD_ID = "' + (o.page || V2) + '";'); } };
  vm.createContext(ctx); vm.runInContext(sw, ctx);
  const meta = async () => { const r = stores['gc-crm-shell-v1'].get('/__gc_shell_meta'); return r ? r.json() : null; };
  return { ctx, calls, meta, page: () => stores['gc-crm-shell-v1'].get('/index.html')._b, files: () => [...((stores['gc-crm-gcb-v1'] || new Map()).keys())], nav: async (url, cache) => { let a; const t = Date.now(); L.fetch({ request: { method: 'GET', mode: 'navigate', cache: cache || 'default', url: 'https://crm.example' + url }, resultingClientId: 'c', respondWith: p => { a = p; }, waitUntil(){} }); const b = await (await a).text(); return { b, ms: Date.now() - t }; }, fire: async (t, e) => { let w; L[t](Object.assign({ waitUntil: p => { w = p; } }, e)); return w; } };
}
const fast = at => ({ build: V1, mode: 'fast', stale: false, at });
console.log('A. the worker');
{ const w = worker({ meta: fast(Date.now() - 12 * 3600e3) }), r = await w.nav('/'); ok(/COPY/.test(r.b) && !w.calls.length && r.ms < 200, 'phone, a copy from last evening: opens at once, nothing asked first', w.calls); }
{ const w = worker({ meta: fast(Date.now() - 12 * 3600e3) }), r = await w.nav('/?gcv=' + V2); ok(!/COPY/.test(r.b), "the update's own reload: from the network, never the old copy"); }
{ const w = worker({ meta: Object.assign(fast(Date.now() - 36e5), { stale: true, staleFor: V2 }) }), r = await w.nav('/'), q = await w.nav('/', 'no-cache'); ok(/COPY/.test(r.b) && !/COPY/.test(q.b), 'a newer version is known but not here yet: a normal open still opens at once; a person\'s own refresh gets the new one'); }
{ const w = worker({ meta: fast(Date.now() - 40 * 3600e3) }), r = await w.nav('/'); ok(w.calls.some(u => /version/.test(u)) && !/COPY/.test(r.b), 'a copy older than 36 h asks first and never opens an old version', w.calls); }
{ const w = worker({ meta: fast(Date.now() + 9e8) }), r = await w.nav('/'); ok(w.calls.some(u => /version/.test(u)), 'a copy dated in the future (a wrong clock) asks first'); }
{ const w = worker({ meta: Object.assign(fast(Date.now()), { mode: 'safe' }) }), r = await w.nav('/'); ok(!/COPY/.test(r.b), 'a computer: the page itself from the network, as before'); }
{ const w = worker({ meta: fast(Date.now() - 6e6), files: [f(1), f(2)] }); await w.fire('periodicsync', { tag: 'gc-fresh' }); const m = await w.meta();
  ok(m.build === V2 && !m.stale && m.mode === 'fast' && w.page().includes(V2), "woken by the browser: the new version is the kept one", m); ok(w.calls.filter(u => /^\/gcb\/[0-9a]/.test(u)).join() === f(3), 'only the one file that changed was fetched', w.calls); const n = w.calls.length; await w.fire('periodicsync', { tag: 'gc-fresh' }); ok(w.calls.length === n, 'a second wake within 20 min asks nothing'); }
{ const w = worker({ meta: fast(Date.now() - 6e6), page: V1 }); await w.fire('periodicsync', { tag: 'gc-fresh' }); ok((await w.meta()).build === V1, 'a page that is not that build is not kept'); }
{ const w = worker({ meta: fast(Date.now() - 6e6), offline: true }); await w.fire('periodicsync', { tag: 'gc-fresh' }); ok((await w.meta()).build === V1 && /COPY/.test(w.page()), 'no signal: the copy stays as it is'); }
{ const w = worker({ meta: fast(Date.now() - 6e6), nav: { connection: { saveData: true } } }); await w.fire('periodicsync', { tag: 'gc-fresh' }); ok(!w.calls.length, 'data-saver: nothing is fetched'); }
{ const w = worker({}); await w.fire('periodicsync', { tag: 'gc-fresh' }); ok(!w.calls.length, 'a device without a saved copy: nothing is fetched'); }
{ const w = worker({ meta: fast(Date.now() - 6e6) }); await w.fire('push', { data: { json: () => ({ title: 'x', body: 'y' }), text: () => '' } }); ok((await w.meta()).build === V2, 'a notification that is sent anyway brings the new version along'); }

console.log('B. the once-a-night look');
const src = fs.readFileSync('tools/bootwatch_late.js', 'utf8'), cut = (a, b) => { const i = src.indexOf(a); return src.slice(i, src.indexOf(b, i) + b.length); };
const code = cut('  var night = function(){', '\n  var away') .replace(/\n  var away$/, '') + '\n' + cut('  W._gcNightLook = function(){', '\n  };\n');
function dev(){ const ls = {}, D0 = Date; let now = 0; const W = { pulls: 0, _gcPullNow(){ W.pulls++; } }; class FD extends D0 { constructor(...a){ super(...(a.length ? a : [now])); } static now(){ return now; } } let looks = 0;
  const ctx = { W, Date: FD, Intl, Math, JSON, get: k => ls[k], set: (k, v) => { ls[k] = v; }, checkImpl: () => { looks++; } }; vm.createContext(ctx); vm.runInContext(code, ctx); return { at: iso => { now = D0.parse(iso); return W._gcNightLook(); }, looks: () => looks, pulls: () => W.pulls, m: () => JSON.parse(ls.gc_night_look || '{}').m }; }
const spread = new Set(); let worst = 0, day = 0, per = [];
for (let k = 0; k < 60; k++) { const d = dev(); let hit = null; for (let m = 0; m < 1440; m++) { const t = new Date(Date.parse('2026-12-24T00:00:00-06:00') + m * 60e3).toISOString(); if (d.at(t)) { hit = m; if (m < 240 || m >= 360) day++; } } per.push(d.looks()); spread.add(hit); worst = Math.max(worst, hit); }
ok(per.every(n => n === 1), '60 devices: each looks once a night', per); ok(!day && worst <= 331, 'all between 4:00 and 5:31 AM Central (after a night release): done before 6 (last at minute ' + worst + ')'); ok(spread.size > 30, 'not together: ' + spread.size + ' different minutes');
{ const d = dev(); const a = d.at('2026-12-24T11:45:00Z'); d.at('2026-12-24T11:46:00Z'); const b = d.at('2026-12-25T11:45:00Z'); ok(a && b && d.looks() === 2 && d.pulls() === 2, 'the next night again, and the changed records are asked for with it'); }
{ const d = dev(); ok(!d.at('2026-12-24T14:00:00Z') && !d.at('2026-07-01T11:30:00Z') && d.looks() === 0, 'never by day (8:00 AM; 6:30 AM in summer time)'); }
console.log('B2. a phone that is still opening');
{ const h = fs.readFileSync('index.html', 'utf8'), body = id => { const i = h.indexOf('>', h.indexOf('id="' + id + '"')) + 1; return h.slice(i, h.indexOf('</script>', i)); }, NOW = '33.600-2026-12-23-r307', NEW = '33.600-2026-12-24-r999';
  const run = start => new Promise(done => { const gone = [], T = Date.now(), LSm = {}, late = { textContent: body('gc-bw-late') }, el = () => ({ style: {}, setAttribute(){}, remove(){}, appendChild(){}, isConnected: true });
    const D = { visibilityState: 'visible', activeElement: null, body: el(), documentElement: el(), scripts: [], getElementById: id => id === 'gc-bw-late' ? late : null, querySelector: () => null, querySelectorAll: () => [], addEventListener(){}, createElement: el };
    const st = { getItem: k => k in LSm ? LSm[k] : null, setItem: (k, v) => { LSm[k] = v; }, removeItem: k => { delete LSm[k]; } };
    const W = { document: D, localStorage: st, sessionStorage: st, navigator: { userAgent: 'iPhone', onLine: true }, performance: { now: () => Date.now() - T, getEntriesByType: () => [] }, location: { pathname: '/', search: '', replace: u => gone.push(u), reload: () => gone.push('reload') }, addEventListener(){},
      setTimeout: (f, ms) => { const x = setTimeout(f, ms); x.unref && x.unref(); return x; }, setInterval: () => 0, clearTimeout, clearInterval(){}, console: { log(){}, warn(){} }, __GC_BUILD_ID__: NOW, fetch: async () => { await new Promise(r => setTimeout(r, 900)); return { ok: true, text: async () => NEW }; }, MutationObserver: class { observe(){} disconnect(){} } };
    W.window = W; vm.runInContext(body('gc-patch-bootwatch'), vm.createContext(W)); start(W._gcBootWatch); setTimeout(() => done({ gone, why: W._gcBootWatch.state().boot.updWait }), 3500); });
  const a = await run(b => b.check()), b = await run(x => x.auto());
  ok(!a.gone.length && /quiet/.test(a.why), 'a new version is found while the page opens: no reload, it waits for a quiet moment', a);
  ok(!b.gone.length && /quiet/.test(b.why), "told by the page's own check before the answer is in: still no reload in the person's face", b); }
console.log('C. the patch'); { const b = fs.readFileSync('index.html'); const o = execFileSync('python3', ['tools/patch_FRESH6.py']).toString(); ok(/already patched/.test(o) && b.equals(fs.readFileSync('index.html')), 'a second run changes nothing'); }
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
