// (JOBPAGE2 12/9: only the signed contract is REQUIRED — a signed proposal / estimate counts — so the To-Do lists only "signed contract")
// test_SETUPTO.mjs <build-dir> — patch SETUPTO (owner 12/8, admin phone: "Stop sending admin these. This goes to PM or office, and
// admin is PM — don't send to him."). Made-up people and jobs only; nothing leaves this computer (offline harness, Chromium).
//   A. an Owner marks two jobs approved on his own computer: no dialog of any kind, no strip; ONE "Finish job setup: <job> — missing:
//      start date" To-Do per job in the cloud — the PM's job → that PM; the job whose PM is an Owner → the office (never an Owner);
//      nothing on the Owner's To-Do, no notice card; approving again never makes a second one
//   B. the PM (phone): the To-Do + the in-app notice; he approves his own job here → the inline strip "Job approved — finish setup:
//      start date [Open job]" (no dialog); he sets the start date → the To-Do completes itself
//   C. the office: sees the Owner-PM job's To-Do; a PM is picked → it moves to that PM
//   D. no confirm() left in this path
import { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } from './lib/wN/harness_N.mjs';
const build = process.argv[2] || '.';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const OWA = 'owner-a@grayco-cs.com', OWB = 'owner-b@grayco-cs.com', PMA = 'pm-a@grayco-cs.com', OFF = 'office@grayco-cs.com';
ACCOUNTS[OWA] = { pw: 'Correct-Horse-7', id: 'u-owa', name: 'Owner Alpha', role: 'admin' };
ACCOUNTS[OWB] = { pw: 'Correct-Horse-8', id: 'u-owb', name: 'Owner Beta', role: 'admin' };
ACCOUNTS[PMA] = { pw: 'Correct-Horse-9', id: 'u-pma', name: 'Demo PM', role: 'staff' };
resetCloud(); const at = new Date(Date.now() - 3 * 864e5).toISOString();
cset('users', [{ id: 'u1', name: 'Owner Alpha', email: OWA, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Owner Beta', email: OWB, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: OFF, role: 'Office', active: true },
  { id: 'u4', name: 'Demo PM', email: PMA, role: 'Project Manager', active: true },
  { id: 'u5', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', active: true }]);
const J = (id, name, pm) => ({ id, name, client: name + ' Client', pm, status: 'bidding', contract: 48000, address: '12 Test Cove, Memphis, TN', companyId: 'construction', createdAt: at, updatedAt: at });
cset('projects', [J('PS1', 'Testcove Kitchen', 'Demo PM'), J('PS2', 'Testcove Roof', 'Owner Alpha'), J('PS3', 'Testcove Porch', 'Demo PM'), J('PS4', 'Testcove Deck', 'Demo PM')]);
cset('gc_office_tasks', []);
const tasks = () => { let v = cget('gc_office_tasks'); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return (Array.isArray(v) ? v : []).filter(t => t && t.setupTo); };
const byId = id => tasks().filter(t => t.id === 'SETUPTO_' + id);
const ready = c => waitFor(c, () => (window._crm && window._crm.projects || []).length >= 4 && (window._crm.users || []).length >= 5 && !!window._gcSetupTo && !!window._gcSetupTo.check && typeof window._gcxPatchJob === 'function', null, 60000);
const approve = async (c, pid, patch) => {   /* a real tap on the page (this person, here), then the job's own edit path, then the check */
  await c.page().mouse.click(5, 5).catch(() => {});
  await c.ev(a => window._gcxPatchJob(a.pid, a.patch, 'test'), { pid, patch: patch || { status: 'approved' } });
  await sleep(600); await c.ev(() => window._gcSetupTo.check()); await sleep(2500);
};
const todoRows = async (c, rx) => { await c.ev(() => window._setView('todo')); await sleep(4000);
  return c.ev(r => [...document.querySelectorAll('.td2-row[data-k]')].filter(x => new RegExp(r).test(x.textContent)).map(x => ({ t: x.innerText.replace(/\s+/g, ' '), act: (((x.querySelector('.td2-act') || {}).dataset || {}).l || (x.querySelector('.td2-act') || {}).textContent) || '' })), rx); };
const card = c => c.ev(() => { const x = document.getElementById('gcn-card'); return x ? x.innerText.replace(/\s+/g, ' ') : ''; });

/* A. the Owner */
const O = await computer('owner', { build });
await signIn(O, OWA, 12000); await ready(O); await sleep(4000);
ok('the Owner\'s computer has the setup router (no popup path)', await O.ev(() => !!window._gcSetupTo && window._gcSetupTo.isOwnerUser({ email: 'x@y.z', role: 'Admin' })));
await approve(O, 'PS1'); await approve(O, 'PS2');
ok('Owner approves two jobs: no dialog of any kind (no confirm / alert)', O.dialogs.length === 0, O.dialogs);
ok('…and no strip on the Owner\'s screen', !(await O.ev(() => !!document.getElementById('gc-setupto-strip'))));
await sleep(3000);
let t1 = byId('PS1'), t2 = byId('PS2');
ok('the PM\'s job: ONE To-Do "Finish job setup: Testcove Kitchen — missing: signed contract", for the PM only', t1.length === 1 && t1[0].label === 'Finish job setup: Testcove Kitchen — missing: signed contract' && JSON.stringify(t1[0].assignees) === JSON.stringify([PMA]) && t1[0].kind === 'given' && t1[0].pid === 'PS1', t1);
ok('the Owner-PM job → the office, never an Owner', t2.length === 1 && t2[0].assignees.includes(OFF) && !t2[0].assignees.some(a => a === OWA || a === OWB) && /Testcove Roof — missing: signed contract/.test(t2[0].label), t2);
ok('no To-Do of this kind names an Owner', tasks().every(t => !t.assignees.some(a => a === OWA || a === OWB) && !/owner/i.test(t.assignee)), tasks().map(t => [t.id, t.assignees, t.assignee]));
const again = await O.ev(() => { const p = window._crm.projects.find(x => x.id === 'PS1'); return window._gcSetupTo.onApproved(p, 'approved', {}).to; });
await sleep(2500);
ok('approving again: still one To-Do for the job (no duplicate)', byId('PS1').length === 1 && tasks().length === 2 && again === 'pm', tasks().map(t => t.id));
let rows = await todoRows(O, 'Finish job setup');
ok('the Owner\'s To-Do: none of them', rows.length === 0, rows);
ok('…and no notice card for the Owner', !/Finish job setup/.test(await card(O)));
ok('the Owner saw no dialog the whole time', O.dialogs.length === 0, O.dialogs);

/* JOBPAGE2: a job whose proposal is already signed → nothing required is missing → no To-Do */
await O.ev(() => { const L = window._crm.estimates || (window._crm.estimates = []); L.push({ id: 'ES4', pid: 'PS4', name: 'Testcove Deck proposal', kind: 'proposal', status: 'Signed', signedAt: new Date().toISOString(), totalCharge: 9000 }); });
await O.ev(() => { const p = window._crm.projects.find(x => x.id === 'PS4'); return window._gcSetupTo.onApproved(p, 'approved', {}); });
await sleep(2500);
ok('a job whose proposal is signed: no "Finish job setup" To-Do (nothing required is missing)', byId('PS4').length === 0, byId('PS4'));

/* B. the PM, phone */
const P = await computer('pm', { build, mobile: true });
await signIn(P, PMA, 12000); await ready(P); await sleep(5000);
/* the To-Do list comes down on load and then once a minute (patch APPLAG): wait for it, as his phone would */
await waitFor(P, () => /SETUPTO_PS1/.test(localStorage.getItem('gc_office_tasks') || ''), null, 80000);
rows = await todoRows(P, 'Testcove Kitchen');
ok('the PM\'s To-Do: "Finish job setup: Testcove Kitchen — missing: signed contract" with Open job', rows.length === 1 && /Finish job setup: Testcove Kitchen — missing: signed contract/.test(rows[0].t) && /Open job/.test(rows[0].act), { rows, t: byId('PS1'), p: await P.ev(() => (window._crm.projects.find(x => x.id === 'PS1') || {}).status), find: await P.ev(() => window._gcTD2.find('Finish').map(x => [x.title, x.visible])), ls: await P.ev(() => (localStorage.getItem('gc_office_tasks') || '').slice(0, 300)) });
/* owner 12/21 "no notifications right when I open the app": no card over the phone app (patches TYPECALM, LAUNCHQUIET). It counts on the To-Do instead. */
ok('…no notice card over the phone app; it counts on his To-Do number', await card(P) === '' && await P.ev(() => document.documentElement.classList.contains('_fieldmode') && window._gcTD2.counts().todos >= 1), await card(P));
ok('…one row says it: no second "Upload the signed contract" row for the same job', await P.ev(() => !window._gcTD2.state().items.some(x => x.pid === 'PS1' && /Upload the signed contract/.test(x.title))));
await approve(P, 'PS3');
const st = await P.ev(() => { const x = document.getElementById('gc-setupto-strip'); return x ? { t: x.innerText.replace(/\s+/g, ' '), open: !!x.querySelector('[data-sto-open]'), w: document.documentElement.scrollWidth <= window.innerWidth + 1 } : null; });
ok('the PM approves his own job here → the inline strip "Job approved — finish setup: signed contract [Open job]"', st && /Job approved — finish setup: signed contract/.test(st.t) && st.open && /Open job/.test(st.t), st);
ok('…no sideways scroll on the phone', st && st.w, st);
ok('…no dialog on the PM\'s phone', P.dialogs.length === 0, P.dialogs);
await sleep(3000);
let t3 = byId('PS3');
ok('…his job\'s To-Do is his and already seen (the strip told him; no second card)', t3.length === 1 && t3[0].assignees[0] === PMA && !!t3[0].seenAt, t3);
await P.ev(() => window._gcxPatchJob('PS1', { contractSigned: true }, 'test')); await sleep(800);
await P.ev(() => window._gcSetupTo.sweep()); await sleep(3000);
t1 = byId('PS1');
ok('the contract is signed → the To-Do completes itself ("setup finished")', t1.length === 1 && t1[0].done === true && t1[0].autoDone === 'setup finished', t1);
rows = await todoRows(P, 'Testcove Kitchen');
ok('…and it is off his To-Do', rows.length === 0, rows);
ok('the PM never saw a dialog', P.dialogs.length === 0, P.dialogs);

/* C. the office */
const F = await computer('office', { build });
await signIn(F, OFF, 12000); await ready(F); await sleep(5000);
await waitFor(F, () => /SETUPTO_PS2/.test(localStorage.getItem('gc_office_tasks') || ''), null, 80000);
rows = await todoRows(F, 'Finish job setup: Testcove Roof');
ok('the office\'s To-Do: "Finish job setup: Testcove Roof — missing: signed contract"', rows.length === 1 && /Finish job setup: Testcove Roof/.test(rows[0].t), rows);
await F.ev(() => window._gcxPatchJob('PS2', { pm: 'Demo PM' }, 'test')); await sleep(800);
await F.ev(() => window._gcSetupTo.sweep()); await sleep(3000);
t2 = byId('PS2');
ok('a (non-Owner) PM is picked → the To-Do moves from the office to that PM', t2.length === 1 && !t2[0].done && JSON.stringify(t2[0].assignees) === JSON.stringify([PMA]) && !t2[0].seenAt, t2);
await F.ev(() => window._gcxPatchJob('PS2', { pm: 'Owner Beta' }, 'test')); await sleep(800);
await F.ev(() => window._gcSetupTo.sweep()); await sleep(3000);
t2 = byId('PS2');
ok('…an Owner made the PM → back to the office, still never an Owner', t2.length === 1 && t2[0].assignees.includes(OFF) && !t2[0].assignees.includes(OWB), t2);
ok('the office saw no dialog', F.dialogs.length === 0, F.dialogs);

/* D. the path itself */
const src = await O.ev(() => [window._gcSetupTo.check, window._gcSetupTo.onApproved, window._gcSetupTo.strip, window._gcSetupTo.offer, window._gcSetupTo.sweep].map(f => String(f)).join('\n'));
ok('no confirm() / alert() in the setup path', !/\bconfirm\s*\(|\balert\s*\(/.test(src));
const html = (await import('fs')).readFileSync(build + '/index.html', 'utf8');
ok('the old popup text is gone from the build', !/complete setup now|Missing setup items|Estimate approved!\\n/.test(html));
const errs = [O, P, F].flatMap(c => c.errs.filter(e => !/ResizeObserver/.test(e)));
ok('no page errors', errs.length === 0, errs);

console.log(`\n${R.filter(Boolean).length}/${R.length} passed`);
process.exit(R.every(Boolean) ? 0 : 1);
