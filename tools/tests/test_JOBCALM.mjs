/* Owner 12/23 (photos of a finished job and of the Projects list): "Lagging bad up here with the closeout button", "So many lags here gc
   paperwork button shouldn't be here at all". Does what they did: open a finished job among 260, sit still, go back to the list.
   Run from the repo: GC_HARNESS=<harness_demo.mjs> node tools/tests/test_JOBCALM.mjs [admin|pm] */
const H = await import(process.env.GC_HARNESS), who = process.argv[2] || 'admin';
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm'), AD = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'); H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: AD, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
const at = new Date(Date.now() - 6 * 3600e3).toISOString(), wr = {};
const seed = () => { const P = [{ id: 'P1', name: 'Demo Porch', client: 'Demo A', clientPhone: '9015550111', address: '1 Demo St, Cordova, TN', type: 'Residential Reno', pm: 'Demo PM', status: 'completed', progress: 100, autoPO: 'S101', contract: 3900, createdAt: at }];
  for (let i = 2; i < 260; i++) P.push({ id: 'P' + i, name: 'Demo Job ' + i, client: 'Demo C' + i, clientPhone: '901555' + (1000 + i), address: i + ' Demo St, Memphis, TN', type: 'Residential', pm: 'Demo PM', status: ['active', 'bidding', 'completed'][i % 3], progress: 40, autoPO: 'S' + (200 + i), contract: 1000 * i, createdAt: at });
  H.cset('projects', P); };
seed(); let bad = 0; const ok = (n, c, x) => { console.log((c ? '✓ ' : '✗ ') + n + (x === undefined ? '' : ' — ' + x)); if (!c) bad++; };
const c = await H.computer('calm-' + who, { build: process.argv[3] || '.' });
await H.signIn(c, who === 'pm' ? PM : AD, 9000);
ok('signed in, the jobs are here', await H.waitFor(c, () => (window._crm.projects || []).length > 200 && window._navToJob ? 1 : 0, null, 60000));
await c.ev(() => { const P = window.__c = { put: 0, move: 0, card: 0, lt: 0 }; const o = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function(v, k){ if (k === 'projects') P.put++; return o.apply(this, arguments); };
  new PerformanceObserver(l => l.getEntries().forEach(e => { P.lt += e.duration; })).observe({ type: 'longtask' });
  new MutationObserver(M => M.forEach(m => { if (m.target.id === 'gc-at-card') P.card++; if (m.target.classList && m.target.classList.contains('gc-toprow')) P.move++; })).observe(document.body, { childList: true, subtree: true });
  sessionStorage.setItem('grayco_subtab', 'overview'); window._setView('projects'); window._navToJob('P1'); });
await H.sleep(14000);   /* the made-up jobs' own automatic moves (258 jobs) go out in this time */
const mark = () => c.ev(() => { const x = Object.assign({}, window.__c); Object.keys(window.__c).forEach(k => window.__c[k] = 0); return x; });
ok('the finished job is open', await c.ev(() => /Demo Porch/.test(document.body.innerText) && [...document.querySelectorAll('main button')].some(x => /All Projects/.test(x.textContent))));
const open = await mark(); await H.sleep(10000); const still = await mark();
console.log('  opening 14 s:', JSON.stringify(open), ' sitting still 10 s:', JSON.stringify(still));
ok('258 jobs change by themselves: the job list is stored a few dozen times at most, not hundreds', open.put <= 60, open.put);
ok('sitting still on a finished job: the top buttons are not put back again and again', still.move <= 2, still.move);
ok('… the Auto takeoff card is not drawn again and again', still.card <= 2, still.card);
ok('… the job list is not stored again and again', still.put <= 6, still.put);
const st = await c.ev(async () => { const v = await window.idbGet('projects'); return { n: v.length, bid: v.filter(p => p.status === 'bidding').length, act: v.filter(p => p.status === 'active').length, log: v.filter(p => (p.statusLog || []).length > 1).length }; });
ok('every automatic change arrived, once', st.n === 259 && st.bid === 0 && st.log === 0, JSON.stringify(st));
/* two people-made changes in the same moment, on two jobs and on one */
const two = await c.ev(async () => { const r = await Promise.all([window._gcxPatchJob('P5', { notes: 'one' }, 't'), window._gcxPatchJob('P6', { notes: 'two' }, 't'), window._gcxPatchJob('P5', { gate: '12' }, 't'), window._gcxPatchJob('nope', { notes: 'x' }, 't')]); const v = await window.idbGet('projects'); const a = v.find(p => p.id === 'P5'), b = v.find(p => p.id === 'P6'); return [r, a.notes, a.gate, b.notes]; });
ok('changes in the same moment are all kept', JSON.stringify(two) === JSON.stringify([[true, true, true, false], 'one', '12', 'two']), JSON.stringify(two));
/* back to the list: no GC paperwork there */
await c.ev(() => { const b = [...document.querySelectorAll('main button')].find(x => /^\s*←\s*All Projects\s*$/.test(x.textContent)); if (b) b.click(); });
await H.sleep(2500);
const list = await c.ev(() => ({ list: /Recent activity/.test(document.body.innerText), gc: /GC paperwork/.test(document.body.innerText) }));
ok('back on the Projects list', list.list); ok('no GC paperwork on the Projects list', !list.gc);
if (process.env.GC_SHOTS) await c.page().screenshot({ path: process.env.GC_SHOTS + '/jobcalm_' + who + '.png' }).catch(() => {});
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
