// test_HELDSEND.mjs <build-dir> — a PM's phone kept 9 changed jobs since 12/24 evening (device report: held, build r348). Exactly that, made-up data only:
// the app is open on his iPhone, a build from the next day goes live, he changes 9 jobs, puts the phone away and takes it out again. The app must update by
// itself and all 9 changes must reach the office without a tap, and nothing on the screen may ask him for anything. With nothing waiting it stays as it was.
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), H = await import(pathToFileURL(path.join(build, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const id = x => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === x), PM = id('u-sbiffle'), N = 9, at = new Date(Date.now() - 864e5).toISOString();
resetCloud(); cset('users', [{ id: 'u1', name: 'Demo Owner', email: id('u-wesley'), role: 'Admin', payType: 'owner', active: true }, { id: 'u4', name: 'Demo Pm', email: PM, role: 'Project Manager', active: true }]);
cset('projects', Array.from({ length: N + 3 }, (_, i) => ({ id: 'P' + (i + 1), name: 'Sample Job ' + (i + 1), client: 'Sample Client ' + (i + 1), address: (100 + i) + ' Sample St', status: 'active', pm: 'Demo Pm', pmEmail: PM, createdAt: at, updatedAt: at })));
const got = () => (cget('projects') || []).filter(p => /^gate code \d+$/.test(p.notes || '')).length;
const IPHONE = `(() => { const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} }; d(Navigator.prototype, 'userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'); d(Navigator.prototype, 'maxTouchPoints', 5); d(Navigator.prototype, 'standalone', true); if (window.top === window) try { sessionStorage.setItem('__loads', String(+(sessionStorage.getItem('__loads') || 0) + 1)); } catch (e) {} })()`;
const loads = async A => { for (let i = 0; i < 60; i++) { const n = await A.ev(() => document.readyState !== 'loading' ? +sessionStorage.getItem('__loads') || 0 : -1).catch(() => -1); if (n >= 0) return n; await sleep(250); } return -1; };
const vis = (A, on) => A.ev(on => { Object.defineProperty(document, 'visibilityState', { value: on ? 'visible' : 'hidden', configurable: true }); Object.defineProperty(document, 'hidden', { value: !on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, on);
const why = A => A.ev(() => window._gcBootWatch.upd()).catch(e => String(e));
let VER = ''; const A = await computer('pmphone', { build, mobile: true, init: [IPHONE] }), p = A.page();
await A.ctx.route(/\/version\.txt(\?|$)/, r => VER ? r.fulfill({ status: 200, contentType: 'text/plain', body: VER + '\n' }) : r.fallback());
await A.ctx.route(/\.netlify\/functions\/localsafe/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
await signIn(A, PM, 40000); await waitFor(A, n => (window._crm && window._crm.projects || []).length >= n && !!window._gcLocalSafe && !!window._gcxPatchJob, N, 90000); await sleep(12000);
const mine = await A.ev(() => String(window.__GC_BUILD_ID__)), next = mine.replace(/(\d{4}-\d\d-\d\d)-r(\d+)/, (_, d, n) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10) + '-r' + (+n + 9)); console.log('  this copy ' + mine + ', live ' + next);
{ const t = Date.now(); while (Date.now() - t < 40000 && await A.ev(() => performance.now() < 33000).catch(() => true)) await sleep(500); }
VER = next; await A.ev(async () => { await window._gcBootWatch.check(); await window._gcStaleGate.check(); }); ok(await waitFor(A, () => window._gcStaleGate.state() === 'stale', null, 20000), 'the next day\'s build is live, his copy is a day older');
const n0 = await loads(A); await p.keyboard.press('Shift'); await vis(A, false); await sleep(1500); await vis(A, true); await sleep(6000);
ok((await loads(A)) === n0, 'nothing waiting: it does not reload in his hands (' + (await why(A)) + ')');
for (let i = 1; i <= N; i++) { await p.keyboard.press('Shift'); await A.ev(i => window._gcxPatchJob('P' + i, { notes: 'gate code ' + i }, 'test edit'), i); await sleep(300); }
ok(await waitFor(A, n => window._gcLocalSafe.pending().filter(e => e.k === 'projects' && e.why === 'held').length >= n, N, 60000), 'he changes 9 jobs: the 9 are kept on the phone, held', await A.ev(() => window._gcLocalSafe.summary()));
ok(got() === 0, 'the office does not have them yet', got());
await vis(A, false); await sleep(2000); const t0 = Date.now(); await vis(A, true);
let n = n0; while (Date.now() - t0 < 45000 && n === n0) { await sleep(500); n = await loads(A); }
ok(n > n0, 'he takes the phone out again: it updates by itself (' + Math.round((Date.now() - t0) / 1000) + ' s)', { why: await why(A) });
VER = mine; if (n === n0) { console.log('   (opened again from new, to see what happens then)'); await p.reload({ waitUntil: 'domcontentloaded' }); }   /* the page that comes is the live one */
const t1 = Date.now(); while (Date.now() - t1 < 150000 && got() < N) await sleep(1000);
ok(got() === N, 'on the new version all 9 changes reach the office with no tap (' + Math.round((Date.now() - t1) / 1000) + ' s)', { got: got(), sum: await A.ev(() => window._gcLocalSafe && window._gcLocalSafe.summary()).catch(() => 0) });
ok(await waitFor(A, () => window._gcLocalSafe.pending().length === 0, null, 60000), 'nothing is held any more', await A.ev(() => window._gcLocalSafe.pending().map(e => [e.k, e.id, e.why])));
ok((cget('projects') || []).length === N + 3, 'no job lost', (cget('projects') || []).length);
const said = await A.ev(() => (document.body.innerText.match(/[^\n]*(not saved|not sent|held|clear|out of date|empty the|storage)[^\n]*/gi) || []).slice(0, 5)); ok(!said.length && !A.dialogs.length, 'the screen asks him for nothing', { said, d: A.dialogs });
await A.close(); console.log('HELDSEND ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
