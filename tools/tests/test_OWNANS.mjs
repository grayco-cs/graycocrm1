// test_OWNANS.mjs <build-dir> — patch OWNANS (owner 12/9), the pages. Made-up people, jobs and amounts only; nothing live.
//   1 portal passwords: portal.html "Set your own password" step (inline, no skip) for GrayCo's starting password; the bid site's
//     full-page step for a staff-set password (no pop-up, no "keep it for now"); the CRM's staff sheet has no opt-out
//   2 the welcome e-mail (server: test_OWNANS_fn.mjs) — the page side: nothing
//   3 framing: tall wall (over 10 ft) labor × 1.5; the 3-5/8" 20ga stud default $0.65 (track stays $0.625)
//   4 payday: the page's rules = the server's (paydate.js); the weekly pay periods / approve day follow them
//   5 "Spent" on the Dashboard: Owners only, by role (owner yes; executive / office / PM no)
// + index.html: tools/patch_OWNANS.py is idempotent; the built bid-site bundle has the step; the old bundle is a stub.
import path from 'path'; import fs from 'fs'; import vm from 'vm'; import { execFileSync } from 'child_process'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
const rd = f => fs.readFileSync(path.join(build, f), 'utf8');
const IDX = rd('index.html');

console.log('0 patch');
const again = execFileSync('python3', ['tools/patch_OWNANS.py'], { cwd: build }).toString();
ok(/already patched/.test(again) && IDX.includes('/*OWNANS*/'), '0 tools/patch_OWNANS.py: a second run says "already patched"');

console.log('1 portal passwords (pages)');
const PH = rd('portal.html');
const step = PH.slice(PH.indexOf('function setPwStep()'), PH.indexOf('/* signed in with the starter password before patch OWNANS'));
ok(/if \(session && !token && mustSetPw\(\)\) return setPwStep\(\);/.test(PH) && /store\('gc_portal_must', r\.data\.kind === 'customer' && r\.data\.mustChange/.test(PH), '1a portal: mustChange at sign-in → the step before anything else (and after a reload)');
ok(step.length > 500 && !/alert\(|confirm\(|later|Not now|position:\s*fixed/i.test(step) && /acc\('c-password'/.test(step) && /store\('gc_portal_must', ''\)/.test(step), '1b portal step: inline, no pop-up, no skip; saving clears the flag');
const APP = rd('subportal-app/src/App.jsx');
ok(/function SetOwnPasswordStep/.test(APP) && /if \(user\.suggestPasswordChange === true && !impersonatedFrom\)/.test(APP) && !/: 'suggestion'\}/.test(APP) && !/showChangePassword \|\| user\.suggestPasswordChange/.test(APP), '1c bid site: a full-page step for a staff-set password; the "suggestion" pop-up is gone');
const sps = APP.slice(APP.indexOf('function SetOwnPasswordStep'), APP.indexOf('function ChangePasswordModal'));
ok(!/position: 'fixed'|onClose|keepDefault|alert\(|confirm\(|styles\.navy/.test(sps), '1d bid site step: no overlay, no close / keep-for-now, no navy');
const bi = rd('subportal/index.html'), bn = (/assets\/(index-[A-Za-z0-9_-]+\.js)/.exec(bi) || [])[1];
ok(bn && rd('subportal/assets/' + bn).includes('data-setpw-step'), '1e the built bid-site bundle (' + bn + ') has the step');
ok(/OLD bundle name/.test(rd('subportal/assets/index-yKlgfu0t.js')), '1f the previous bundle is kept as a stub');
ok(IDX.includes('data-sa-must-note') && !IDX.includes('<input type="checkbox" data-sa-must checked>') && /var must = true;/.test(IDX), '1g CRM 🔐 Sub portal accounts: no "ask them" checkbox — always');

console.log('4 payday (page = server)');
const PD = require(path.join(build, 'netlify/functions/_lib/paydate.js'));
const m = /<script id="gc-patch-ownans-pay">([\s\S]*?)<\/script>/.exec(IDX);
const win = {}; vm.runInNewContext(m[1], { window: win, Intl, Date });
let diff = [];
for (let d = '2026-01-01'; d < '2031-01-01'; d = PD.addDays(d, 1)) if (win._gcPayDay.adjust(d) !== PD.adjust(d) || win._gcPayDay.approveDay(d) !== PD.approveDay(d)) diff.push(d);
ok(!diff.length, '4a every day 2026–2030: the page and the server move the same pay dates and approve days', diff.slice(0, 5));
const a1 = win._gcPayApprove('2026-12-23'), a2 = win._gcPayApprove('2026-12-24'), a3 = win._gcPayApprove('2026-12-30');
ok(a1.today && a1.payday === '2026-12-24' && a1.approveWd === 'Wednesday' && a1.payWd === 'Thursday' && a1.moved && /Christmas/.test(a1.why), '4b Wed Dec 23 2026: approve day for Thu Dec 24 (moved from Christmas)', a1);
ok(!a2.today && a3.today && a3.payday === '2026-12-31' && /New Year/.test(a3.why), '4c Thu Dec 24: not an approve day; Wed Dec 30: approve for Thu Dec 31 (New Year\'s Day)', [a2, a3]);
ok(/payday:\(window\._gcPayDateAdjust\?window\._gcPayDateAdjust\(ymd\(pd\)\):ymd\(pd\)\), nominal:ymd\(pd\)/.test(IDX) && /var _isThurs=_payA\?_payA\.today:_dow===4;/.test(IDX) && /if \(c\.hour < 6 \|\| !\(_pa \? _pa\.today : c\.wd === 'Thu'\)\) return \{ skipped/.test(IDX), '4d the pay periods, the dashboard\'s review banner and the auto-draft use them');
ok(/the last business day before it — and the approval moves a day earlier too/.test(IDX), '4e the handbook says so');

console.log('browser');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, waitFor } = H;
fs.mkdirSync(SHOTS, { recursive: true });
const Y = 2026;
const USERS = [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Exec Sample', email: 'ngray@grayco-cs.com', role: 'Admin', adminTier: 'executive', active: true },
  { id: 'u4', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }];
function seed(){
  resetCloud(); cset('users', USERS);
  cset('projects', [{ id: 'J1', name: 'Sample School', client: 'Sample Client', status: 'active', pm: 'Demo PM', contract: 100000, contractSignedAt: Y + '-11-20T15:00:00.000Z', startDate: Y + '-12-01', created: Y + '-11-01' }]);
  cset('invs', [{ id: 'I1', type: 'client', pid: 'J1', invNum: '1001', amt: 30000, date: Y + '-12-05', status: 'paid', paid: true, paidDate: Y + '-12-08' }]); cset('invoices', []);
  cset('expenses', [{ id: 'E1', pid: 'J1', amt: 12000, date: Y + '-12-03', vendor: 'Sample Lumber', status: 'approved' }]);
}
async function open(email){
  seed();
  const A = await computer(email, { build, init: ['try{localStorage.setItem("gc_exec_emails", JSON.stringify(["ngray@grayco-cs.com"]))}catch(e){}', 'window.__GC_DV_TODAY__="2026-12-09"'] });
  ok(await signIn(A, email, 30000), email.split('@')[0] + ' signs in');
  await waitFor(A, () => document.readyState === 'complete' && !!window._gcDashViews && !!window._gcPayApprove && !!(window._crm && window._crm.projects && window._crm.projects.length), null, 240000);
  await sleep(2500); return A;
}
try {
  const A = await open('wjohnson@grayco-cs.com');
  const errs = []; A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  /* 4 the weekly pay periods */
  const pp = await A.ev(() => ({ a: window._gcPayPeriodFor('2026-12-23'), b: window._gcPayPeriodFor('2026-12-30'), c: window._gcPayPeriodFor('2026-12-16'), n: window._gcPayPeriodFor('2026-12-24') }));
  ok(pp.a.payday === '2026-12-24' && pp.a.nominal === '2026-12-25' && pp.b.payday === '2026-12-31' && pp.c.payday === '2026-12-18' && pp.n.payday === '2026-12-24', '4f CRM pay periods: the Dec 25 week is paid Thu Dec 24, the Jan 1 week Thu Dec 31, a normal week Friday', pp);
  ok(pp.a.end === pp.n.end && pp.a.start === '2026-12-17', '4g the hours week itself does not move (only the pay date)', pp.a);
  /* 5 Spent — by role */
  await A.ev(() => window._setView('dashboard')); await waitFor(A, () => !!document.querySelector('#gc-dashviews [data-dv-tab]'), null, 30000); await sleep(1500);
  const own = await A.ev(() => ({ see: window._gcSeeSpent(), role: window._gcDashViews.role(), cards: window._gcDashViews.compute('year', 2026, 'owner').cards.map(c => c.label), txt: document.body.innerText }));
  ok(own.see === true && own.role === 'owner' && own.cards.some(c => /^Spent/.test(c)) && /JOB COSTS|Job Costs/.test(own.txt), '5a Owner: sees Spent (This year) and the Job Costs box', own.cards);
  const others = await A.ev(() => ['exec', 'pm', 'office'].map(r => { const t = r === 'pm' ? 'myyear' : 'year'; const R = window._gcDashViews.compute(t, 2026, r); return { r, denied: !!R.denied, cards: R.cards.map(c => c.label), lists: Object.keys(R.lists || {}).filter(k => /spent|profit/.test(k)) }; }));
  ok(others.every(o => o.denied || (!o.cards.some(c => /^(Spent|Profit|Margin)/.test(c)) && !o.lists.length)) && others.find(o => o.r === 'exec').cards.some(c => /^Collected/.test(c)), '5b executive / PM: no Spent (nor Profit / Margin, its arithmetic); office: refused as before', others);
  const act = await A.ev(() => window._gcDashViews.compute('active', 2026, 'exec').cards.map(c => c.label));
  ok(act.some(c => /Spent more than billed/.test(c)), '5c per-job money (Active jobs) is unchanged', act);
  /* 3 framing */
  await A.ev(() => window._setView('estbuilder')); await sleep(4000);
  await A.ev(() => { const t = [...document.querySelectorAll('#gc-est-wrap .tab')].find(x => /calc/i.test(x.textContent)); t && t.click(); }); await sleep(1500);
  const fx = await A.ev(() => ({ t10: _frTallX(10), t12: _frTallX(12), sel: FR_METAL_STUDS.find(o => o.sel).v, tr: FR_METAL_TRACKS.find(o => o.sel).v, spec: (function(){ try { return document.getElementById('fr-ht').parentNode.innerText; } catch (e) { return ''; } })() }));
  ok(fx.t10 === 1 && fx.t12 === 1.5 && /Over 10 ft = tall wall/.test(fx.spec), '3a tall wall: over 10 ft → × 1.5 (10 ft is standard)', fx);
  ok(fx.sel === '0.65' && fx.tr === '0.625', '3b stud default $0.65 (3-5/8" 20ga); track stays $0.625', fx);
  const set = (id, v, ev) => A.ev(([id, v, ev]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event(ev || 'input', { bubbles: true })); }, [id, v, ev]);
  await set('fr-type', 'metal', 'change'); await sleep(300); await A.ev(() => { frZones = []; renderFrZones && renderFrZones(); });
  await set('fr-floorsf', ''); await set('fr-labor-opt', 'wall', 'change'); await set('fr-labor-rate', ''); await set('fr-lf', '100');
  const lab = async ht => { await set('fr-ht', String(ht)); await sleep(300); return A.ev(() => (cc2.fr && cc2.fr.lines || []).filter(l => l.type === 'labor').map(l => ({ c: +l.cost, n: l.calcNote }))); };
  const l10 = await lab(10), l14 = await lab(14);
  ok(l10.length === 1 && Math.abs(l10[0].c - 500) < 0.01, '3c 100 LF of wall @ 10 ft: $5 × 100 = $500', l10);
  ok(l14.length === 1 && Math.abs(l14[0].c - 750) < 0.01 && /1\.5 tall wall/.test(l14[0].n), '3d 100 LF of wall @ 14 ft (tall): $5 × 1.5 × 100 = $750, and the line says why', l14);
  const st = await A.ev(() => { const s = document.getElementById('fr-stud-size'); return s.options[s.selectedIndex].text; });
  ok(/3-5\/8"?\s*20ga/i.test(st) && /0\.65/.test(st), '3e the metal stud pull-down picks 3-5/8" 20ga at $0.65', st);
  ok(!errs.length && !A.dialogs.length, 'Owner: no page errors, no pop-ups', { errs, d: A.dialogs });
  await A.close();
  /* 5 a PM's Dashboard: no Job Costs box */
  const P = await open('pm@grayco-cs.com');
  await P.ev(() => window._setView('dashboard')); await sleep(3000);
  const pt = await P.ev(() => ({ see: window._gcSeeSpent(), txt: document.body.innerText }));
  ok(pt.see === false && !/JOB COSTS|Gross Profit|GROSS PROFIT/.test(pt.txt) && /COLLECTED|Collected/.test(pt.txt), '5d PM: the money boxes have no Job Costs / Gross Profit; Collected stays');
  await P.page().screenshot({ path: path.join(SHOTS, 'ownans_pm_dashboard.png') }); await P.close();
} catch (e) { ok(false, 'threw: ' + String(e && e.stack || e).slice(0, 600)); }
console.log(`\nOWNANS ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
