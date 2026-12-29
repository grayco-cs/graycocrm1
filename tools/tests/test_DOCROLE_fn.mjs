// test_DOCROLE_fn.mjs <repo> — every open CRM puts a new job's customer papers in the portal by itself. On the computer of a technician or marketing (the server
// refuses them) it made the PDFs, stored them, was refused, and did it all again every ten minutes for up to 40 jobs. It asks the server first now, once.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const H = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'index.html'), 'utf8'); let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 300))); };
const a = H.indexOf('DOCAUTO2: hazard papers go on every live job'), b = H.lastIndexOf('<script', a), src = H.slice(H.indexOf('>', b) + 1, H.indexOf('</script>', a));
function world(rule) {
  const did = { stored: 0, asks: [], probe: 0 }, jobs = ['A', 'B', 'C'].map(i => ({ id: i, name: 'Demo ' + i, status: 'active', createdAt: '2026-12-20', type: 'Roofing' })), T = [];
  const w = { console: { log() {}, warn() {} }, setInterval() { return 0; }, setTimeout: f => { T.push(f); return 1; }, File: function (p, n) { this.name = n; }, Blob: function () {}, localStorage: { getItem: () => null, setItem() {} },
    __GC_AUTH__: { email: () => 'x@example.test' }, _crm: { projects: jobs }, _gcPause: { state: () => ({ paused: false }) },
    document: { hidden: false, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }), head: { appendChild() {} }, documentElement: { appendChild() {} }, body: { appendChild() {} } },
    _gcStoreFile: async f => { did.stored++; return { ref: 'gcfile:docs/' + 'a'.repeat(64) + '.pdf' }; },
    fetch: async (u, o) => { const q = JSON.parse(o.body); if (q.action !== 'request-many') did.probe++; else did.asks.push(q.projectId); const st = rule === 'net' ? 503 : rule ? 200 : 403; return { status: st, ok: st === 200, json: async () => st === 200 ? { ok: true, made: 1, items: [] } : { ok: false, error: 'That is for the office.' } }; } };
  w.window = w; vm.createContext(w); vm.runInContext(src, w); T.length = 0;
  const A = w._gcDocAuto; return { w, A, did, T, async sweep() { A.sweep(); for (let i = 0; i < 200; i++) { await new Promise(r => setImmediate(r)); while (T.length) { const f = T.shift(); try { f(); } catch (e) {} } } } };
}
const patchLib = x => { const G = { id: 'gcb_work_auth', name: 'Work authorization', clientFacing: true, category: 'Client Forms' }; x.w._gcDocLib = { builtins: () => [G], render: async () => ({ page: '<p>x</p>', body: '<p>x</p>', t: G }), fields: () => ({}) }; x.w._gcDocSet = { forJob: async () => ({ ids: ['gcb_work_auth'] }) }; x.w.html2pdf = () => { throw new Error('no pdf here'); }; };
let t = world(false); patchLib(t); await t.sweep(); await t.sweep(); await t.sweep(); const s1 = { ...t.did };
ok('refused role: no file is stored, and the server is asked no more than once', s1.stored === 0 && s1.asks.length === 0 && s1.probe <= 1, s1);
t = world(true); patchLib(t); await t.sweep(); ok('PM / office: each job\'s papers go in as before', t.did.stored >= 3 && t.did.asks.join('') === 'ABC', t.did);
t = world('net'); patchLib(t); await t.sweep(); const p1 = t.did.probe + t.did.asks.length; await t.sweep(); ok('no answer from the server is not a refusal: it tries again later', t.did.probe + t.did.asks.length > p1, t.did);
console.log('DOCROLE: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
