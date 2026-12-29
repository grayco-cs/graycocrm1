/* SMALL378 (the live version tested as the owner, 12/29): 1 a lead that replied is on top although that part of the page loads late; 2 the Owner 1 / Owner 2 notice
   in Approvals without its buttons' words; 3 long details stay in the card; 4 Select does not ride over the cards. Made-up data.
   node tools/tests/test_SMALL378.mjs <worktree>   SHOTS=<dir> */
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..'), SHOTS = process.env.SHOTS || '';
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const H = await import(pathToFileURL(path.join(ROOT, 'tools/tests/lib/wN/harness_demo.mjs')).href), zz = ms => new Promise(r => setTimeout(r, ms)), ACC = H.ACCOUNTS;
const ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'), ago = h => new Date(Date.now() - h * 36e5).toISOString(), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
H.resetCloud();
H.cset('users', [{ id: 'u1', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Made Up Kitchen', client: 'Pat Example', address: '100 Example St', autoPO: 'T100', pm: ACC[ADM].name, status: 'Active', createdAt: ago(900), updatedAt: ago(50) }]);
const L = (id, x) => Object.assign({ id, name: 'Sample lead ' + id, client: 'Pat ' + id, address: id.length + ' Example St', source: 'Website', stage: 'New', createdAt: ago(200), updatedAt: ago(100) }, x);
H.cset('leads', [L('LA', { priority: 9, dueDate: day(1) }), L('LB', { priority: 8, dueDate: day(2) }), L('LC', { priority: 3, vet: { st: 'replied', repliedAt: ago(1) } })]);
H.cset('gc_approval_queue', Array.from({ length: 14 }, (x, i) => ({ id: 'k' + i, kind: 'contract', title: 'Contract ' + i + ' for Pat Example to sign', jobId: 'P1', jobName: 'Made Up Kitchen', channel: 'email', to: 'pat@example.com', html: '<p>x</p>', attachments: [], steps: ['admin'], step: 'admin', approvals: [], status: 'waiting', createdAt: ago(5), updatedAt: ago(5) })));
const A = await H.computer('small', { build, viewport: { width: 1440, height: 874 } }), P = A.page();
await H.signIn(A, ADM, 60000); await H.waitFor(A, () => (window._crm && window._crm.leads || []).length === 3 && window._gcLeadVet && window._gcLeadsHub && window._gcAPX && window._gcApprMass, null, 60000); await zz(4000);
const order = () => A.ev(() => { const seen = []; document.querySelectorAll('table.gclu-list tbody tr').forEach(e => { const m = /Sample lead (L[ABC])/.exec((e.textContent || '').trim()); if (m && e.getClientRects().length && !seen.includes(m[1])) seen.push(m[1]); }); return seen; });
/* the block that knows who replied comes a moment later than the list, as on a slow computer */
await A.ev(() => { window.__lv = window._gcLeadVet; window._gcLeadVet = undefined; window._setView('leads'); }); await zz(3500); const o0 = await order();
await A.ev(() => { window._gcLeadVet = window.__lv; window._gcLeadsHub.redraw(); }); await zz(2500); const o1 = await order();
console.log('   order before / after', o0, o1); ok(o0.length === 3 && o1[0] === 'LC', '1 the lead that replied is on top once the block is there', [o0, o1]);
await A.ev(() => window._gcAPX.open('')); await H.waitFor(A, () => document.querySelectorAll('#gc-apx-mount .apx-row').length > 2, null, 30000); await zz(2000);
await A.ev(() => { document.querySelectorAll('#gc-apx-mount details:not([open])').forEach(d => { d.open = true; }); }); await zz(800);
await A.ev(() => { [...document.querySelectorAll('#gc-apx-mount .apdt-t[aria-expanded="false"]')].slice(0, 3).forEach(b => b.click()); document.querySelectorAll('#gc-apx-mount details:not([open])').forEach(d => { d.open = true; }); }); await zz(800);
const t = await A.ev(() => document.querySelector('#gc-apx-mount').innerText); const has = /Owner 1 \/ Owner 2/.test(t); ok(has && !/Team roles\s*Later|admin\.\s*Open Team/.test(t), '2 the notice has only its own words', has ? (t.match(/.{60}Open Team.{10}/) || [])[0] : 'no notice');
const wide = await A.ev(() => [...document.querySelectorAll('#gc-apx-mount .apdt-f td')].filter(x => { const p = x.closest('.apdt-p'); return p && x.getClientRects().length && x.getBoundingClientRect().right > p.getBoundingClientRect().right + 1; }).map(x => x.textContent.slice(0, 60))); const nTd = await A.ev(() => document.querySelectorAll('#gc-apx-mount .apdt-f td').length);
ok(nTd > 0 && !wide.length, '3 details stay in the card (' + nTd + ' lines)', wide);
const scroll = async () => { await P.mouse.move(900, 500); await P.mouse.wheel(0, 900); await zz(700); }; await scroll();
const over = () => A.ev(() => { const b = document.querySelector('[data-am-bar] .gc-am-sel,[data-am-bar] .gc-am-bar'); if (!b) return 'none'; const r = b.getBoundingClientRect(); return r.bottom > 48 && r.top < innerHeight ? 'seen' : 'away'; });
ok(await over() === 'away', '4 scrolled down: Select is not over the cards', await over()); if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'approvals_scrolled.png') });
await P.mouse.wheel(0, -5000); await zz(500); await P.locator('[data-am-bar] .gc-am-sel').first().click(); await zz(500); await scroll(); ok(await over() === 'seen', '4b while picking, the bar with the count stays in sight', await over()); if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'approvals_picking.png') });
console.log((fail ? 'FAILED ' : 'SMALL378 ') + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
