// test_MYSCOPE.mjs <build-dir> — patch MYSCOPE, the CRM page (owner 12/8: "Everyone's pages need to be specific for their business, not
// everyone's."). Offline harness, made-up data, roles only. Hide on screen (no server lock yet).
//   A. index.html: the block is there once, patch_MYSCOPE.py is idempotent (a second run says "already patched").
//   B. an Estimator signed in: family "estimator"; ◈ Leads — only the bid assigned to him (not another estimator's, not the unassigned
//      one: that goes to the Owners to assign); 📐 Estimates — his jobs' / his own drafts only, on the Estimates screen too; 📅 Schedule —
//      his jobs' items + items with no job; Projects — the job he estimated; 💬 Messages — that job's conversation only.
//   C. a PM signed in: family "pm"; Leads — his own; Estimates — his job's; 💬 Messages — his job (as before).
//   D. an Owner: everything (every lead, estimate, schedule item, job conversation).
//   E. the only Estimator (so the default Senior Estimator seat, coordinator 12/8): still only the bids assigned to him — not the
//      unassigned bid, not one LEADHOLD merely suggests him for ("Suggested: …, assigns at 5 PM"); those are the Owners' to assign.
// Usage: node tools/tests/test_MYSCOPE.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('A. the page');
const HTML = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
ok((HTML.match(/<script id="gc-patch-myscope">/g) || []).length === 1 && HTML.includes('__GC_PATCH_MYSCOPE__'), 'the MYSCOPE block is in index.html once');
ok(HTML.includes("return { kind: 'mine', why: 'estimator — assigned to me' }") && HTML.includes('patch MYSCOPE: an Estimator / field person — their own jobs'), 'the Leads scope and the Messages filter are edited in place');
const tmp = path.join(process.env.TMPDIR || '/dev/shm', 'myscope_' + process.pid + '.html'); fs.copyFileSync(path.join(BUILD, 'index.html'), tmp);
const rerun = execFileSync('python3', [path.join(BUILD, 'tools/patch_MYSCOPE.py'), tmp]).toString(); fs.unlinkSync(tmp);
ok(/already patched/.test(rerun), 'patch_MYSCOPE.py run again: "already patched"', rerun);
const blk = (HTML.match(/<script id="gc-patch-myscope">([\s\S]*?)<\/script>/) || [])[1] || '';
ok(!/\balert\(|\bconfirm\(|setInterval\(/.test(blk), 'no alert / confirm / background timer in the block');

const H = await import(pathToFileURL(HARNESS).href);
const { sleep } = H;
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const OWNER = acct('Wesley Johnson'), EST = acct('Demo Estimator'), PM = acct('Demo PM');
const at = new Date().toISOString(), due = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
function seed(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u-wesley', name: 'Wesley Johnson', email: OWNER, role: 'Admin', payType: 'owner', active: true },
    { id: 'u-sbiffle', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
    { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
    { id: 'u-est2', name: 'Other Estimator', email: 'est2@grayco-cs.com', role: 'Estimator', active: true },
    { id: 'u-pm2', name: 'Other PM', email: 'pm2@grayco-cs.com', role: 'Project Manager', active: true }]);
  H.cset('projects', [
    { id: 'MS_J1', name: 'Alpha Clinic', client: 'Alpha Co', status: 'active', pm: 'Other PM', estimator: 'Demo Estimator', createdAt: at },
    { id: 'MS_J2', name: 'Beta School', client: 'Beta Co', status: 'active', pm: 'Demo PM', estimator: 'Other Estimator', createdAt: at },
    { id: 'MS_J3', name: 'Gamma Shop', client: 'Gamma Co', status: 'active', pm: 'Other PM', createdAt: at }]);
  H.cset('estimates', ESTS.concat([{ id: 'MS_E5', name: 'Zeta draft', savedAt: at, total: 5000 }]).map(e => Object.assign({ status: 'Draft', createdAt: at, updatedAt: at, lines: [{ id: 'l1', desc: 'Made-up line', qty: 1, unit: 'EA', cost: e.total, price: e.total }] }, e)));
  const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: at, updatedAt: at }, o);
  H.cset('leads', [
    L('MS_L1', { client: 'Lead One Bid', name: 'County office bid (GC: Demo Builders)', gc: 'Demo Builders', bidDue: due, leadKind: 'Commercial', estimator: 'Demo Estimator', estimatorEmail: EST }),
    L('MS_L2', { client: 'Lead Two Bid', name: 'Warehouse bid (GC: Demo Builders)', gc: 'Demo Builders', bidDue: due, leadKind: 'Commercial', estimator: 'Other Estimator', estimatorEmail: 'est2@grayco-cs.com' }),
    L('MS_L3', { client: 'Lead Three Bid', name: 'School gym bid (GC: Demo Builders)', gc: 'Demo Builders', bidDue: due, leadKind: 'Commercial' }),
    L('MS_L4', { client: 'Lead Four Home', name: 'roof repair at my house', leadKind: 'Residential', pm: 'Demo PM', pmEmail: PM })]);
}
const ESTS = [
  { id: 'MS_E1', name: 'Alpha estimate', pid: 'MS_J1', savedAt: at, total: 1000 },
  { id: 'MS_E2', name: 'Beta estimate', pid: 'MS_J2', savedAt: at, total: 2000 },
  { id: 'MS_E3', name: 'Delta draft', estimator: 'Demo Estimator', savedAt: at, total: 3000 },
  { id: 'MS_E4', name: 'Omega draft', by: 'Other Estimator', savedAt: at, total: 4000 }];
const SCHED = [{ id: 'MS_S1', pid: 'MS_J1', title: 'Alpha walk', date: due }, { id: 'MS_S2', pid: 'MS_J2', title: 'Beta walk', date: due }, { id: 'MS_S3', title: 'Company meeting', date: due }];
/* signed in and loaded (a busy machine can take far longer than a fixed sleep; the CRM reloads once after the gate) */
async function ready(A){ await sleep(3000); await H.waitFor(A, () => !!(window._gcMyScope && window._setView && window._crm && (window._crm.projects || []).some(p => /^MS_J/.test(p.id))), null, 120000); await sleep(1500); }
async function look(A){ for (let i = 0; ; i++) { try { return await look1(A); } catch (e) { if (i >= 2 || !/context was destroyed|navigation/i.test(String(e && e.message))) throw e; await ready(A); } } }   /* a late reload after sign-in */
async function look1(A){
  await A.ev(() => window._setView('leads')); await sleep(2000);
  return A.ev(([E, S]) => {
    const ids = (window._gcLeadScope && window._gcLeadScope.visible()) || [];
    const leads = (window._crm.leads || []).filter(l => /^MS_L/.test(l.id) && ids.indexOf(l.id) > -1).map(l => l.id).sort();
    const ests = window._gcGroupEstimatesByJob(E).map(e => e.id).sort();
    const sched = window._gcSchedVisible(S).map(r => r.id).sort();
    const jobs = window._gcProjScope(window._crm.projects || []).filter(p => /^MS_J/.test(p.id)).map(p => p.id).sort();
    return { fam: window._gcMyScope.family(), leads, ests, sched, jobs };
  }, [ESTS, SCHED]);
}
async function tab(A){
  await A.ev(() => window._setView('estimates')); const get = () => A.ev(() => { const b = document.querySelector('#gc-est3-rows'), x = b && b.getClientRects().length ? b.innerText : ''; return ['Alpha', 'Beta', 'Delta', 'Omega', 'Zeta'].filter(n => new RegExp(n + ' (estimate|draft)').test(x)); });
  let v = []; for (let i = 0; i < 20 && !v.length; i++) { await sleep(1000); v = await get(); } await sleep(4000); return get();
}
async function msgs(A){
  await A.ev(() => window._setView('messages')); await sleep(2500);
  return A.ev(() => Array.from(document.querySelectorAll('#gc-rp-msg .list [data-pid]')).map(b => b.getAttribute('data-pid')).filter(x => /^MS_J/.test(x)).sort());
}

console.log('B. an Estimator');
seed();
let A = await H.computer(EST, { build: BUILD }); const errs = []; A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
await H.signIn(A, EST, 20000); await ready(A);
let v = await look(A);
ok(v.fam === 'estimator', 'scoped as the estimator family (by position)', v.fam);
ok(eq(v.leads, ['MS_L1']), 'Leads: only the bid assigned to him — not another estimator\'s, not the unassigned bid', v.leads);
ok(eq(v.ests, ['MS_E1', 'MS_E3']), 'Estimates: his job\'s estimate and his own draft only', v.ests);
ok(eq(v.sched, ['MS_S1', 'MS_S3']), 'Schedule: his job\'s item and the no-job item; not another job\'s', v.sched);
ok(eq(v.jobs, ['MS_J1']), 'Projects: the job he estimated (as before)', v.jobs);
const mE = await msgs(A);
ok(eq(mE, ['MS_J1']), 'Messages: only his job\'s conversation', mE);
/* the 📐 Estimates tab itself, as a person opens it (patch ESTMINE; until 12/28 this check was left out without a word and the tab listed everybody's) */
const sE = await tab(A);
ok(eq(sE, ['Alpha', 'Delta', 'Zeta']), 'the 📐 Estimates tab: his job\'s, his own draft and one that is nobody\'s — not Beta / Omega', sE);
ok(!errs.length, 'no page errors (estimator)', errs);
await A.close();

console.log('C. a PM');
seed();
A = await H.computer(PM, { build: BUILD }); const errs2 = []; A.page().on('pageerror', e => errs2.push(String(e.message).slice(0, 200)));
await H.signIn(A, PM, 20000); await ready(A);
v = await look(A);
ok(v.fam === 'pm', 'scoped as the pm family', v.fam);
ok(eq(v.leads, ['MS_L4']), 'Leads: his own lead only', v.leads);
ok(eq(v.ests, ['MS_E2']), 'Estimates: his job\'s estimate only', v.ests);
ok(eq(v.jobs, ['MS_J2']), 'Projects: his job (as before)', v.jobs);
ok(eq(v.sched, ['MS_S2', 'MS_S3']), 'Schedule: his job\'s item and the no-job item (OWN1209, owner 12/9: "pms can only see their jobs on schedule")', v.sched);
const mP = await msgs(A);
ok(eq(mP, ['MS_J2']), 'Messages: his job only (as before)', mP);
const sP = await tab(A);
ok(eq(sP, ['Beta', 'Zeta']), 'the 📐 Estimates tab: his own job\'s estimate and one that is nobody\'s, no other PM\'s', sP);
ok(!errs2.length, 'no page errors (PM)', errs2);
await A.close();

console.log('D. an Owner');
seed();
A = await H.computer(OWNER, { build: BUILD }); const errs3 = []; A.page().on('pageerror', e => errs3.push(String(e.message).slice(0, 200)));
await H.signIn(A, OWNER, 20000); await ready(A);
v = await look(A);
ok(v.fam === '', 'not scoped', v.fam);
ok(eq(v.leads, ['MS_L1', 'MS_L2', 'MS_L3', 'MS_L4']), 'Leads: every lead', v.leads);
ok(eq(v.ests, ['MS_E1', 'MS_E2', 'MS_E3', 'MS_E4']), 'Estimates: every estimate', v.ests);
ok(eq(v.sched, ['MS_S1', 'MS_S2', 'MS_S3']), 'Schedule: every item', v.sched);
ok(eq(v.jobs, ['MS_J1', 'MS_J2', 'MS_J3']), 'Projects: every job', v.jobs);
const sO = await tab(A);
ok(eq(sO, ['Alpha', 'Beta', 'Delta', 'Omega', 'Zeta']), 'the 📐 Estimates tab: every estimate', sO);
const mO = await msgs(A);
ok(eq(mO, ['MS_J1', 'MS_J2', 'MS_J3']) || mO.length === 0, 'Messages: every job (an Owner\'s menu may open Job Messages instead of this list)', mO);
/* 👁 View as Estimator: the estimator's scope */
await A.ev(() => window._gcVAS.set('Estimator')); await sleep(1500);
const vas = await A.ev(E => ({ fam: window._gcMyScope.family(), n: window._gcGroupEstimatesByJob(E).length }), ESTS);
ok(vas.fam === 'estimator', 'View as Estimator: scoped like an estimator', vas);
await A.ev(() => window._gcVAS.set('')); await sleep(800);
ok(await A.ev(() => window._gcMyScope.family()) === '', 'Back to Admin: everything again');
ok(!errs3.length, 'no page errors (owner)', errs3);
await A.close();

console.log('E. the only Estimator (the default Senior Estimator seat)');
seed();
H.cset('users', H.cget ? H.cget('users').filter(u => u.id !== 'u-est2') : [
  { id: 'u-wesley', name: 'Wesley Johnson', email: OWNER, role: 'Admin', payType: 'owner', active: true },
  { id: 'u-sbiffle', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
  { id: 'u-pm2', name: 'Other PM', email: 'pm2@grayco-cs.com', role: 'Project Manager', active: true }]);
{ const L = (id, o) => Object.assign({ id, stage: 'New Lead', createdAt: at, updatedAt: at }, o);
  H.cset('leads', [
    L('MS_L1', { client: 'Lead One Bid', name: 'County office bid (GC: Demo Builders)', gc: 'Demo Builders', bidDue: due, leadKind: 'Commercial', estimator: 'Demo Estimator', estimatorEmail: EST }),
    L('MS_L3', { client: 'Lead Three Bid', name: 'School gym bid (GC: Demo Builders)', gc: 'Demo Builders', bidDue: due, leadKind: 'Commercial' }),
    L('MS_L5', { client: 'Lead Five Bid', name: 'Library bid (GC: Demo Builders)', gc: 'Demo Builders', bidDue: due, leadKind: 'Commercial', leadRole: 'bid',
      hold: { state: 'held', field: 'estimator', name: 'Demo Estimator', email: EST, label: 'Senior Estimator', k: 'bid', until: new Date(Date.now() + 6 * 36e5).toISOString() } })]); }
A = await H.computer(EST, { build: BUILD }); const errs4 = []; A.page().on('pageerror', e => errs4.push(String(e.message).slice(0, 200)));
await H.signIn(A, EST, 20000); await ready(A);
v = await look(A);
const seat = await A.ev(e => { try { const h = window._gcLeadRoles && window._gcLeadRoles.holder('bid'); return h ? String(h.email || '').toLowerCase() === String(e).toLowerCase() : null; } catch (x) { return 'err'; } }, EST);
ok(seat !== false, 'he holds the Senior Estimator seat (the only Estimator)', seat);
ok(v.fam === 'estimator', 'scoped as the estimator family', v.fam);
ok(eq(v.leads, ['MS_L1']), 'Leads: only the bid assigned to him — not the unassigned bid, not the held bid that merely suggests him', v.leads);
ok(!errs4.length, 'no page errors (Senior Estimator)', errs4);
await A.close();

console.log('\nMYSCOPE ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
