// test_YEARTURN.mjs <build-dir> [shots] — the first working day of 2027: somebody adds the first 2027 job.
// Jobs still running from 2026 stay in Active and Pipeline on the page as it opens; finished 2026 jobs stay under 2026. Also Dec 31 after 6 PM:
// a job whose day was written as tomorrow is still in the list. Made-up jobs, offline.
import path from 'path';
const WHEN = { jan: '2027-01-02T16:00:00Z', eve: '2027-01-01T02:00:00Z' }, one = process.env.ONLY;
if (!one) { const { spawnSync, spawn } = await import('child_process'); const run = k => new Promise(r => spawn(process.execPath, process.argv.slice(1), { env: { ...process.env, ONLY: k }, stdio: 'inherit' }).on('exit', r)); const a = await Promise.all(Object.keys(WHEN).map(run)); console.log(a.some(Boolean) ? 'YEARTURN FAILED' : 'YEARTURN ALL PASSED'); process.exit(a.some(Boolean) ? 1 : 0); }
const R = Date, OFF = R.parse(WHEN[one]) - R.now();
class F extends R { constructor(...a){ if (a.length) super(...a); else super(R.now() + OFF); } static now(){ return R.now() + OFF; } } F.parse = R.parse; F.UTC = R.UTC; globalThis.Date = F;
const INIT = `(function(){ var R = Date, off = ${OFF}; class F extends R { constructor(...a){ if (a.length) super(...a); else super(R.now() + off); } static now(){ return R.now() + off; } } F.parse = R.parse; F.UTC = R.UTC; window.Date = new Proxy(F, { apply: function(){ return new R(R.now() + off).toString(); } }); })();`;
const H = await import(process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs'), { computer, signIn, sleep, cset, resetCloud, waitFor } = H;
let bad = 0; const ok = (c, m, i) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + one + ' ' + m + (c ? '' : '  ' + JSON.stringify(i))); };
const J = (id, status, day, x) => ({ id, name: 'Demo ' + id, client: 'Client ' + id, address: id + ' Demo St, Memphis, TN 38104', status, type: 'Bath', pm: 'Demo Owner', contract: 1000, created: day, createdAt: day + 'T15:00:00.000Z', updatedAt: day + 'T15:00:00.000Z', ...x });
resetCloud(); cset('projects', [J('OLDRUN', 'active', '2026-10-02'), J('OLDBID', 'bidding', '2026-11-02'), J('OLDDONE', 'completed', '2026-06-02', { completedAt: '2026-08-01T15:00:00.000Z', completionDate: '2026-08-01' }), J('NEWRUN', 'active', '2027-01-01'), J('NEWBID', 'bidding', '2027-01-01')]);
const A = await computer('office', { build: path.resolve(process.argv[2] || '.'), init: [INIT] }), ADM = Object.keys(H.ACCOUNTS).find(k => /admin/i.test(H.ACCOUNTS[k].role)); await signIn(A, ADM, 60000);
await waitFor(A, () => window._setView && window._crm && (window._crm.projects || []).length >= 5, null, 60000); await sleep(3000); await A.ev(() => window._setView('projects'));
await waitFor(A, () => document.querySelector('#root tr[data-pid]') || /No \w+ projects/.test(document.body.innerText), null, 20000); await sleep(1500);
const tab = async t => { await A.ev(t => { const b = [...document.querySelectorAll('#root button')].find(b => new RegExp('^\\d+ ?\\S* ?' + t + '$').test(b.textContent.trim())); b && b.click(); }, t); await sleep(1200); return ids(); };
const ids = () => A.ev(() => [...document.querySelectorAll('#root tr[data-pid]')].filter(e => e.getClientRects().length).map(e => e.getAttribute('data-pid')).sort());
const year = async y => { const r = await A.ev(y => { const b = [...document.querySelectorAll('#root button')].find(b => new RegExp('^' + y + ' \\(').test(b.textContent)); b && b.click(); return b ? b.textContent : ''; }, y); await sleep(900); return r; };
let l = await tab('Active'); ok(l.join() === 'NEWRUN,OLDRUN', 'Active: the job running since October and the new one', l);
if (process.argv[3]) await A.page().screenshot({ path: path.join(process.argv[3], 'yearturn_' + one + '.png') });
l = await tab('Pipeline'); ok(l.join() === 'NEWBID,OLDBID', 'Pipeline: the bid from November and the new one', l);
l = await tab('Completed'); ok(l.join() === 'OLDDONE', 'Completed: the finished 2026 job', l);
await tab('All'); const b = await year('2026'); l = await ids(); if (one === 'jan') ok(b === '2026 (1)' && l.join() === 'OLDDONE', 'under 2026 only what is finished; the number on the tab is the number of rows', [b, l]); else ok(b === '2026 (5)' && ['NEWRUN', 'NEWBID', 'OLDRUN', 'OLDBID'].every(x => l.includes(x)), '2026 is still this year: all five count in it', [b, l]);   /* finished ones are folded below */
ok(!A.errs.length, 'no page error', A.errs.slice(0, 3)); await A.close(); process.exit(bad ? 1 : 0);
