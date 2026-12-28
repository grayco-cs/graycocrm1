/* 12/28: a PM opens 📐 New estimate for a lead and starts typing at once, while the Rate Book and the templates are still coming. Every letter must be in the box and the cursor
   must stay in it. Before: the form drew itself again, the box was gone from under the fingers and the rest of the line was lost. Made-up data only. */
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), B = path.resolve(process.argv[2] || path.join(HERE, '..', '..')); const H = await import(pathToFileURL(path.join(HERE, 'lib', 'wN', 'harness_demo.mjs')).href);
let bad = 0, good = 0; const ok = (c, t, x) => { if (c) good++; else bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 500))); };
const at = new Date(Date.now() - 864e5).toISOString(), PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'staff'); H.resetCloud();
H.cset('users', [{ id: 'u2', name: 'Pat Pm', email: PM, role: 'Project Manager', active: true }]); H.cset('projects', [{ id: 'P1', name: 'Demo Kitchen', client: 'Zed Demo', address: '100 Demo St, Memphis, TN 38103', status: 'active', pm: 'Pat Pm', autoPO: 'T2001', createdAt: at, updatedAt: at }]);
H.cset('leads', ['L1', 'L2'].map((id, i) => ({ id, name: ['Porch for Ann Demo', 'Deck for Bo Demo'][i], client: ['Ann Demo', 'Bo Demo'][i], phone: '(901) 555-011' + i, address: (12 + i) + ' Demo Ave, Memphis, TN 38103', stage: 'New Lead', pm: 'Pat Pm', assignedTo: 'Pat Pm', createdAt: at, updatedAt: at })));
const c = await H.computer('ph', { build: B, mobile: true }); await H.signIn(c, PM, 6000);
await H.waitFor(c, () => document.querySelector('#_gcJobPick [data-fa="estlead"][data-lead="L1"]') && document.querySelector('#_gcJobPick .gc-hq') && window._gcQuickEst && !document.querySelector('#gc-boot-cover'), null, 90000);
const W1 = '#gc-qe [aria-label="Line 1 wording"]', TX = 'Frame and roof a covered porch with a tongue and groove ceiling';
await c.ev(() => { document.querySelector('#_gcJobPick [data-fa="estlead"][data-lead="L1"]').click(); });
await H.waitFor(c, q => document.querySelector(q), W1, 15000); await c.page().tap(W1); await c.page().keyboard.type(TX.slice(0, 20), { delay: 60 });
await c.ev(() => { window._gcQuickEst.repaint(); });   /* the payment terms / the Rate Book are there now: the form draws itself again */
await c.page().keyboard.type(TX.slice(20), { delay: 60 });
const a = await c.ev(q => ({ v: (document.querySelector(q) || {}).value, in: document.activeElement === document.querySelector(q) }), W1); ok(a.v === TX, 'every letter is in the line', a); ok(a.in, 'the cursor is still in the line', a);
await c.page().tap('#gc-qe [aria-label="Scope of work price"]'); await c.page().keyboard.type('98', { delay: 60 }); await c.page().keyboard.type('00', { delay: 60 }); const p = await c.ev(() => document.querySelector('#gc-qe [aria-label="Scope of work price"]').value); ok(p === '9800', 'and the price', p);
await c.close().catch(() => {}); console.log('QETYPE ' + good + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
