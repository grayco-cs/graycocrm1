// test_KEPTDISK.mjs [index.html] — owner 12/23: "peoples profiles and computers shouldn't be reloading stuff that's already been loaded, just new stuff".
// The big lists a page downloaded stay on the device (tools/dataload_block.js, IndexedDB "gc_kept_lists"): the page is closed and opened again → a list that did not change is
// not downloaded, one that changed is; the time stamp is asked every time, so an old copy is never shown as the cloud's. The real STORECUT script against an in-memory database.
import fs from 'fs'; import vm from 'vm'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), FC = require('./lib/load/fakecloud.cjs');
const src = fs.readFileSync('index.html', 'utf8'), a = src.indexOf('<script id="gc-patch-storecut">'), code = src.slice(src.indexOf('>', a) + 1, src.indexOf('</script>', a));
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); }, sleep = ms => new Promise(r => setTimeout(r, ms));
/* a small IndexedDB: one place, transactions that finish a moment later; can be broken or never answer */
function disk(){ const D = { rows: new Map(), broken: false, dead: false, writes: 0 }; const later = f => setTimeout(f, 1);
  const store = () => { const q = (f) => { const r = {}; later(() => { r.result = f(); r.onsuccess && r.onsuccess({ target: r }); }); return r; };
    return { get: k => q(() => structuredClone(D.rows.get(k))), getAllKeys: () => q(() => [...D.rows.keys()]), put: (v, k) => { if (D.broken) throw new Error('full'); D.writes++; const c = structuredClone(v); return q(() => { D.rows.set(k, c); }); }, delete: k => q(() => { D.rows.delete(k); }), clear: () => q(() => D.rows.clear()) }; };
  D.api = { open(){ const r = {}; if (!D.dead) later(() => { r.result = { createObjectStore(){}, objectStoreNames: { contains: () => true }, transaction(){ const t = {}; t.objectStore = () => store(); setTimeout(() => t.oncomplete && t.oncomplete(), 6); return t; } }; r.onsuccess && r.onsuccess({ target: r }); }); return r; } }; return D; }
let clock = Date.now(); const RD = Date; class D2 extends RD { constructor(...x){ x.length ? super(...x) : super(clock); } static now(){ return clock; } }
const LS = { gc_auth_last_email: 'ada@demo.test' };
function page(D, fast = 1){ const net = async (u, o) => FC.fetch(String(u), o), vis = [];
  const W = { fetch: net, setTimeout: (f, ms) => { const t = setTimeout(f, Math.min(ms, 40)); return t; }, _gcFieldWatch: { add(){} } };
  const doc = { visibilityState: 'visible', addEventListener: (n, f) => { if (n === 'visibilitychange') vis.push(f); } };
  const ctx = vm.createContext({ window: W, W, indexedDB: D && D.api, localStorage: { getItem: k => LS[k] || null }, document: doc, navigator: { userAgent: 'desk' }, console: { log(){}, warn(){} }, Response, Request, Headers, URL, Date: D2, Promise, Map, Set, JSON, Math, setTimeout, clearTimeout, AbortController });
  vm.runInContext(code, ctx); const U = 'https://sb.test/rest/v1/gc_kv?', H = { headers: { apikey: 'x', Authorization: 'Bearer x' }, cache: 'no-store' };
  return { J: async u => (await W.fetch(U + u, Object.assign({}, H))).json(), SC: W._gcStoreCut, W, hide(){ doc.visibilityState = 'hidden'; vis.forEach(f => f()); },
    save: (k, v, at) => W.fetch(U + 'on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(Object.assign({ key: k, value: v }, at ? { updated_at: at } : {})) }) }; }
const eqv = (x, y) => JSON.stringify(x) === JSON.stringify(y), full = k => (FC.M.by[k] || { n: 0 }).n; let tick = 0; const now = () => new RD(RD.now() + (++tick) * 1000).toISOString();
const edit = (k, i, f) => { const v = FC.get(k); Object.assign(v[i], f); FC.set(k, v, now()); };
FC.seed(1); FC.set('gc_cash_anchor', [{ id: 'secret', pad: FC.pad(80000) }], now()); const D = disk();
{ const p = page(D); await p.J('key=in.("projects","leads","schedule")&select=key,value,updated_at'); await p.J('key=eq.estimates&select=value'); await p.J('key=eq.gc_cash_anchor&select=value'); await sleep(400);
  ok(['projects', 'leads', 'schedule', 'estimates'].every(k => D.rows.has(k)), 'what was downloaded is kept on the device', [...D.rows.keys()]); ok(!D.rows.has('gc_cash_anchor'), 'only the working lists: never a cash record'); }
{ edit('leads', 3, { note: 'changed while the page was closed' }); FC.reset(); const p = page(D), r = await p.J('key=eq.projects&select=value'), e = await p.J('key=eq.estimates&select=value,updated_at'), m = await p.J('key=in.("projects","leads","schedule")&select=key,value,updated_at');
  ok(eqv(r[0].value, FC.get('projects')) && eqv(e[0].value, FC.get('estimates')) && !full('projects') && !full('estimates') && !full('schedule'), 'opened again: a list that did not change is not downloaded', FC.M.by);
  ok(full('leads') === 1 && m.find(x => x.key === 'leads').value[3].note === 'changed while the page was closed', 'the one that changed is, once, and is the new one'); await sleep(400); }
{ FC.reset(); const p = page(D); const r = await p.J('key=eq.leads&select=value'); ok(!full('leads') && r[0].value[3].note === 'changed while the page was closed', 'and the new one is what the device keeps now'); }
/* a save without a time stamp: the kept copy goes, on the device too */
{ const p = page(D); await p.J('key=eq.schedule&select=value'); const at = FC.cloud.get('schedule').updated_at, v = FC.get('schedule'); v[0].x = 'no stamp'; await p.save('schedule', v); FC.cloud.get('schedule').updated_at = at; await sleep(60); const q = page(D), r = await q.J('key=eq.schedule&select=value'); ok(r[0].value[0].x === 'no stamp', 'a save without a stamp never leaves an old copy behind', r[0].value[0]); await sleep(400); }
/* the live feed's news is kept as well; put away = written at once */
{ const p = page(D); edit('expenses', 2, { note: 'over the feed' }); const c = FC.cloud.get('expenses'); p.SC.learn('expenses', structuredClone(c.value), c.updated_at, 300000); p.hide(); await sleep(60); FC.reset(); const q = page(D), r = await q.J('key=eq.expenses&select=value'); ok(!full('expenses') && r[0].value[2].note === 'over the feed', 'what the live feed brought is there at the next open', FC.M.by); }
/* another person on this device, an old copy, a full or silent disk */
{ LS.gc_auth_last_email = 'bob@demo.test'; FC.reset(); const p = page(D), r = await p.J('key=eq.projects&select=value'); ok(full('projects') === 1 && eqv(r[0].value, FC.get('projects')), 'another person signed in on this device: nothing of the last one is used'); await sleep(400); }
{ clock += 21 * 3600e3; FC.reset(); const p = page(D); await p.J('key=eq.projects&select=value'); ok(full('projects') === 1, 'a copy older than 20 hours is not used'); clock -= 21 * 3600e3; }
{ const B = disk(); B.broken = true; const p = page(B); await p.J('key=eq.projects&select=value'); await sleep(300); const r = await p.J('key=eq.projects&select=value'); ok(eqv(r[0].value, FC.get('projects')) && p.SC.state().internalErrors === 0, 'a full disk: everything works, nothing is kept'); }
{ const B = disk(); B.dead = true; const p = page(B), t = RD.now(), r = await p.J('key=eq.projects&select=value'); ok(eqv(r[0].value, FC.get('projects')) && RD.now() - t < 1500, 'a disk that never answers is not waited for', RD.now() - t); }
{ const p = page(null), r = await p.J('key=eq.projects&select=value'); ok(eqv(r[0].value, FC.get('projects')), 'a browser without it works as before'); }
/* many saves in a row: written once in a while, not each time */
{ const w0 = D.writes, p = page(D); for (let i = 0; i < 30; i++) { edit('projects', 1, { n: i }); await p.J('key=eq.projects&select=value'); } await sleep(300); ok(D.writes - w0 < 12, 'thirty saves in a row do not write the disk thirty times', D.writes - w0); FC.reset(); const q = page(D), r = await q.J('key=eq.projects&select=value'); ok(r[0].value[1].n === 29 && !full('projects'), 'and the last one is the one kept'); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
