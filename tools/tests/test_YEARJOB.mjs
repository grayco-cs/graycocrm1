// test_YEARJOB.mjs <build-dir> — owner 12/29: "Jobs that are active before and active after, the data goes in the current year, but jobs that aren't active in 2027
//   that I put info in goes into 2026." The clock stands at Jan 14 2027. Receipt form (phone's 🧾) with the job picked on it. Made-up data, offline.
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.');
const R = Date, OFF = R.parse('2027-01-14T16:00:00Z') - R.now();
class F extends R { constructor(...a){ if (a.length) super(...a); else super(R.now() + OFF); } static now(){ return R.now() + OFF; } } F.parse = R.parse; F.UTC = R.UTC; globalThis.Date = F;
const INIT = `(function(){ var R = Date, off = ${OFF}; class F extends R { constructor(...a){ if (a.length) super(...a); else super(R.now() + off); } static now(){ return R.now() + off; } } F.parse = R.parse; F.UTC = R.UTC;
  window.Date = new Proxy(F, { apply: function(){ return new R(R.now() + off).toString(); } }); })();`;
const H = await import(pathToFileURL(path.resolve('tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 500))); };
const ADM = Object.keys(H.ACCOUNTS).find(k => H.ACCOUNTS[k].role === 'admin'), was = '2026-08-02T15:00:00.000Z';
const job = (id, o) => Object.assign({ id, name: 'Sample ' + id, client: 'Customer ' + id, type: 'Residential Reno', status: 'active', contract: 5000, contractSigned: true, created: '2026-08-02', createdAt: was, updatedAt: was, companyId: 'construction' }, o || {});
H.resetCloud(); H.cset('users', [{ id: 'u1', name: H.ACCOUNTS[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }]);
const NOW = '2027-01-14T15:00:00.000Z', typed = { created: '2027-01-14', createdAt: NOW, updatedAt: NOW };
H.cset('projects', [job('JACT'), job('JDONE', { status: 'completed', completionDate: '2026-11-20' }), job('JNODAY', { status: 'closed' }), job('JJAN', { status: 'completed', completionDate: '2027-01-08' }),
  job('JOLD', Object.assign({ status: 'completed', dataEntry: { via: 'old-job', at: NOW } }, typed)), job('JNEW', typed)]);
for (const k of ['invs', 'invoices', 'expenses', 'schedule', 'leads', 'estimates', 'subs', 'gcAcctRegister', 'customers']) H.cset(k, []);
const B = await H.computer('yj', { build, mobile: true, init: [INIT] });
ok(await H.signIn(B, ADM, 60000), 'signed in on Jan 14 2027'); await H.waitFor(B, () => !!(window._crm && (window._crm.projects || []).length >= 6 && window._gcFieldLogExpense && window._gcYB), null, 60000); await H.sleep(3000);
const open = async pid => { await B.ev(pid => { const o = document.querySelector('#_leDate'); if (o) { let n = o; while (n.parentElement && n.parentElement !== document.body) n = n.parentElement; n.remove(); } window._gcFieldLogExpense(pid ? window._crm.projects.find(p => p.id === pid) : null); document.body.click(); }, pid); await H.sleep(1600); };
const val = () => B.ev(() => { const e = document.querySelector('#_leDate'), n = e && e.nextElementSibling; return e ? [e.value, n && n.className === 'gc-yb-h' ? n.textContent : ''].join(' ').trim() : 'no box'; });
const type = v => B.ev(v => { const e = document.querySelector('#_leDate'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const is = async (pid, want, m) => { await open(pid); const v = await val(); ok(v === want, m, v); };
await is('JACT', '2027-01-14', 'a job active before and now: today, this year');
await is('JDONE', '2026-11-20 Counts in 2026', 'a job over in 2026: starts on the day it was over, and says 2026');
await is('JNODAY', '2026-12-31 Counts in 2026', 'a closed job without a day: 2026');
await is('JJAN', '2027-01-14', 'a job that was over in 2027: today');
await is('JOLD', '2026-12-31 Counts in 2026', 'an old finished job put in now: 2026');
await is('JNEW', '2027-01-14', 'a new job of today: today');
await open('JDONE'); await type('2026-10-05'); await H.sleep(200); ok(/^2026-10-05/.test(await val()), 'the day can be changed'); await is('JDONE', '2026-10-05 Counts in 2026', 'the next one of the same job starts on that day');
await is('JACT', '2027-01-14', '…and an active job right after it starts on today, not on the old day');
await type('2027-01-14'); const y = await B.ev(() => { const Y = window._gcYB, P = id => window._crm.projects.find(p => p.id === id); return { old: Y.jobYear(P('JOLD')), nw: Y.jobYear(P('JNEW')), act: Y.jobYear(P('JACT')), pay: Y.seat(P('JDONE'), 'pay'), payOld: Y.seat(P('JOLD'), 'pay') }; });
ok(y.old === '2026' && y.nw === '2027' && y.act === '2026', 'the old job put in now is listed under 2026, the new one under 2027', y);
ok(y.pay === '' && y.payOld === '2026-12-31', 'a payment keeps today, except on a job marked old', y);
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
