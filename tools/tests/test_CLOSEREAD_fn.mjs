// test_CLOSEREAD_fn.mjs — 24 Dec (release tester): "Try again" right after the signal is back. The page's own pause after a lost signal answers cloud
// reads with 503 by itself; the closeout's read tries again inside its 25 seconds. A failed try never counts as read. pmcloseout.js in a made-up page,
// the clock 50 times as fast.
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import vm from 'vm'; import { fileURLToPath } from 'url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), C = createRequire(import.meta.url)(path.join(R, 'payreview-core.js')), FAST = 50, T0 = Date.now();
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : '  ' + JSON.stringify(i || '').slice(0, 400))); };
class FD extends Date { constructor(...a){ if (a.length) super(...a); else super(FD.now()); } static now(){ return T0 + (Date.now() - T0) * FAST; } }
const INV = [{ id: 'I6', pid: 'J6', type: 'client', num: 'I6', amt: 900, status: 'sent' }];
function page(answer, online = true){ let asks = 0; const el = { style: {}, setAttribute(){}, appendChild(){} };
  const W = { Date: FD, _gcPayReviewCore: C, _crm: { users: [], projects: [{ id: 'J6', name: 'Demo Hourly Repair', status: 'active', pct: 100 }], invoices: [], invs: [] }, navigator: { onLine: online }, localStorage: { getItem: k => ({ grayco_sb_url: 'https://cloud.example.test', grayco_sb_key: 'made-up' })[k] || null, setItem(){} }, addEventListener(){}, setInterval(){}, clearTimeout, setTimeout: (f, ms) => setTimeout(f, (ms || 0) / FAST), console: { log(){} }, MutationObserver: class { observe(){} },
    document: { getElementById: () => null, querySelectorAll: () => [], querySelector: () => null, addEventListener(){}, createElement: () => el, body: el, head: el, documentElement: el, readyState: 'complete' }, __GC_AUTH__: { email: () => '', isAdmin: () => false },
    fetch: u => { asks++; if (!answer(asks)) return Promise.resolve({ ok: false, status: 503 }); return Promise.resolve({ ok: true, json: async () => /select=key&/.test(u) ? [{ key: 'invs' }] : [{ key: 'invs', value: INV }] }); } };
  W.window = W; vm.runInNewContext(fs.readFileSync(path.join(R, 'pmcloseout.js'), 'utf8'), W); return { W, get asks(){ return asks; }, facts: () => W._gcPmCloseout.facts(W._crm.projects[0]) }; }
const read = async p => { const t = FD.now(), r = await p.W._gcPmCloseout._read(true); return { r, s: (FD.now() - t) / 1000 }; };
let p = page(k => k > 3), a = await read(p), f = p.facts(); ok('three reads held back, then the cloud answers: read, and the unpaid invoice counts', a.r === true && p.asks >= 5 && a.s > 5 && a.s < 20 && f.listsRead === false && f.late === true, { a, asks: p.asks, late: f.late });
p = page(k => true); a = await read(p); ok('a good signal: read at once, one time', a.r === true && p.asks === 2 && a.s < 2.4, { a, asks: p.asks });
p = page(() => false); const w = read(p); await new Promise(r => setTimeout(r, 12000 / FAST)); ok('while it tries again nothing counts as read', !p.facts().listsRead); a = await w; ok('no answer for 25 seconds: not read, nothing can close on it', a.r === false && a.s >= 21 && a.s < 32 && !p.facts().listsRead && p.asks >= 7 && !C.noCharge(p.facts()), { a, asks: p.asks });
const k0 = p.asks; await new Promise(r => setTimeout(r, 300)); ok('… and it stops asking', p.asks === k0, [k0, p.asks]);
p = page(() => false, false); a = await read(p); ok('the phone knows it has no signal: it says so at once', a.r === false && p.asks === 1 && a.s < 2.4, { a, asks: p.asks });
console.log('CLOSEREAD: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
