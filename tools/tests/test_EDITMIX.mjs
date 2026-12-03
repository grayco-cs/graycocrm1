// test_EDITMIX.mjs <build-dir> — patch EDITMIX (owner 12/3, URGENT): the ✏️ Edit Project form under a job's header showed ANOTHER
// record (a bidding job made from a website lead) — Save would have written that record (and its id) over the header's job.
// Offline harness, made-up jobs / people; nothing leaves this computer.
//   1. reproduce: Edit Project on job B (bidding, Construction, PO Y768) → Delete Project / ← All Projects → open job A
//      (Environmental, address "x", PO O875): the form is closed or shows A — never B's values under A's header;
//   2. navigate with the form open and nothing typed: the form re-binds to the header's job;
//   3. typed values + another job on screen: a small note, the typed values stay, Save is REFUSED — no record changes, no
//      duplicate id;
//   4. a sync / re-render while the form is open (the list replaced, reordered, the job changed): the form still matches the
//      header; Save keeps the sync's newer field and writes only the typed field;
//   5. no cross-write via the PO / name sync (bidpo.js resolve: an "x" / empty address never matches, title alone never
//      matches) and ESTGROUP never groups on an empty / "x" / placeholder address;
//   6. no page errors.
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_EDITMIX.mjs <dir with index.html>'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const A_JOB = { id: 'PRJdemoA01', autoPO: 'O875', name: 'Demo Daycare - Site 1', client: 'Demo Daycare Co', type: 'Commercial Reno', companyId: 'construction', sharedWith: ['environmental'],
  status: 'approved', address: 'x', pm: 'Wesley Johnson', startDate: '2026-11-30', endDate: '2027-01-29', contract: 0, scope: 'demo abatement', createdAt: ago(30), updatedAt: ago(1) };
const B_JOB = { id: 'PRJdemoB02', autoPO: 'Y768', name: 'Commercial bid inquiry — Demo Marketing Co', client: 'Demo Seller', type: 'Commercial Reno', companyId: 'construction',
  status: 'bidding', address: '', pm: '', startDate: '', endDate: '', contract: 0, leadId: 'LEADIN-demo1', createdAt: ago(3), updatedAt: ago(2) };
const C_JOB = { id: 'PRJdemoC03', autoPO: 'K111', name: 'Demo Kitchen', client: 'Demo Client C', type: 'Residential Reno', status: 'active', address: '12 Demo St, Memphis, TN', pm: 'Wesley Johnson', contract: 1000, createdAt: ago(40), updatedAt: ago(5) };

H.resetCloud();
H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Nick Gray', email: mail('u-nick'), role: 'Admin', payType: 'owner', active: true }]);
H.cset('projects', [A_JOB, B_JOB, C_JOB]);
H.cset('leads', []);

const A = await H.computer('desk', { build, viewport: { width: 1440, height: 900 } });
ok(await H.signIn(A, mail('u-wesley'), 25000), 'signed in (admin)');
await sleep(6000);
const P = A.page();

const openJob = async pid => {
  await A.ev(pid => { window._setView('projects'); window._navToJob(pid); }, pid);
  return H.waitFor(A, pid => { const h = document.querySelector('main h1') || document.querySelector('h1'); const p = (window._crm && window._crm.projects || []).find(x => x.id === pid); return !!(h && p && h.textContent.trim() === p.name.trim()); }, pid, 20000);
};
/* the header (h1 + PO) and the form (open? name / PO / client / status values, note) */
const look = () => A.ev(() => {
  const hs = [...document.querySelectorAll('h1')].filter(h => h.offsetParent); const h = hs[0];
  const b = [...document.querySelectorAll('b')].find(x => x.offsetParent && x.textContent.trim() === 'Edit Project');
  const box = b && b.parentElement;
  const ins = box ? [...box.querySelectorAll('input')] : [];
  const po = box ? box.querySelector('input[placeholder="e.g. A123"]') : null;
  const note = document.querySelector('[data-gc-editmix]');
  return { header: h ? h.textContent.trim() : '', open: !!box, name: ins[0] ? ins[0].value : '', po: po ? po.value : '', note: note ? note.getAttribute('data-gc-editmix') : '', noteText: note ? note.textContent.slice(0, 200) : '' };
});
const clickBtn = (re) => A.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && rx.test((x.textContent || '').trim())); if (b) { b.click(); return true; } return false; }, re.source);
const tag = (sel) => A.ev(() => { const b = [...document.querySelectorAll('b')].find(x => x.offsetParent && x.textContent.trim() === 'Edit Project'); const box = b && b.parentElement; if (!box) return false; const ins = [...box.querySelectorAll('input')]; ins[0].setAttribute('data-t', 'name'); const c = [...box.querySelectorAll('input[type="number"]')][0]; if (c) c.setAttribute('data-t', 'contract'); return true; });
const projs = () => A.ev(() => (window._crm.projects || []).map(p => ({ id: p.id, name: p.name, po: p.autoPO, status: p.status, client: p.client, address: p.address, contract: p.contract, scope: p.scope })));

/* ── 1. reproduce: Edit Project on B → ← All Projects → open A ── */
console.log('1. Edit Project on the bidding job, then another job');
ok(await openJob(B_JOB.id), 'job B (bidding, PO Y768) is open');
ok(await clickBtn(/^✏️ Edit Project$/), 'B: ✏️ Edit Project');
await sleep(500);
let s = await look();
ok(s.open && s.name === B_JOB.name && s.po === 'Y768', 'the form shows B', s);
await clickBtn(/^← All Projects$/); await sleep(800);
ok(await openJob(A_JOB.id), 'job A (Environmental, address "x", PO O875) is open');
await sleep(800);
s = await look();
ok(s.header === A_JOB.name, 'the header is A', s);
ok(!s.open || (s.name === A_JOB.name && s.po === 'O875'), 'the form under A\'s header is NOT B (closed, or re-bound to A)', s);

/* ── 1b. Delete Project inside the form closes it ── */
console.log('1b. Delete Project (inside the form) closes the form');
ok(await openJob(B_JOB.id), 'B again');
await clickBtn(/^Cancel$/); await sleep(300);
await clickBtn(/^✏️ Edit Project$/); await sleep(400);
ok((await look()).po === 'Y768', 'the form shows B');
ok(await clickBtn(/^Delete Project$/), 'Delete Project (confirm accepted)');
await sleep(1200);
ok(!(await projs()).some(p => p.id === B_JOB.id), 'B is deleted (tombstoned)');
ok(await openJob(A_JOB.id), 'A is opened from the list');
await sleep(800);
s = await look();
ok(!s.open || (s.name === A_JOB.name && s.po === 'O875'), 'after Delete Project the form is closed (never the deleted job\'s values under A)', s);

/* ── 2/3. typed values + another job on screen → note, kept, Save refused ── */
console.log('3. typed in B\'s form, then A on screen: Save is refused, the typed values stay');
ok(await openJob(C_JOB.id), 'job C open');
await clickBtn(/^Cancel$/); await sleep(200);
await clickBtn(/^✏️ Edit Project$/); await sleep(400);
await tag(); await P.fill('[data-t="name"]', 'Demo Kitchen — typed edit'); await sleep(300);
ok(await openJob(A_JOB.id), 'A opened with C\'s form still open (typed)');
await sleep(800);
s = await look();
const before = JSON.stringify(await projs());
if (s.open && s.name !== A_JOB.name) {
  ok(s.note === 'other', 'a small note says the form holds another job\'s details', s);
  ok(s.name === 'Demo Kitchen — typed edit', 'the typed values are still on screen', s);
  ok(await clickBtn(/^Save$/), 'Save pressed');
  await sleep(1200);
  const after = await projs();
  ok(JSON.stringify(after) === before, 'Save refused: no job changed (A keeps its name / PO / status; C keeps its name)', { a: after.find(p => p.id === A_JOB.id), c: after.find(p => p.id === C_JOB.id) });
  ok(new Set(after.map(p => p.id)).size === after.length, 'no two jobs share an id', after.map(p => p.id));
  ok((await look()).name === 'Demo Kitchen — typed edit', 'the typed values are still there after the refused Save');
  ok(await A.ev(() => window._gcEditMix && window._gcEditMix.state().refused.length >= 1), 'the refusal is recorded (_gcEditMix.state().refused)');
  await clickBtn(/^↻ Load this job into the form$/); await sleep(500);
  s = await look();
  ok(s.name === A_JOB.name && s.po === 'O875' && !s.note, '↻ Load this job into the form: the form is A', s);
} else {
  ok(false, 'the form for C (typed) under A\'s header should be held with a note, not silently dropped', s);
}

/* ── 4. a sync / re-render while A's form is open ── */
console.log('4. a sync replaces / reorders the list and changes A while its form is open');
ok(await openJob(A_JOB.id), 'A open');
await clickBtn(/^Cancel$/); await sleep(200);
await clickBtn(/^✏️ Edit Project$/); await sleep(400);
await tag(); await P.fill('[data-t="contract"]', '4321'); await sleep(300);
await A.ev(() => window._setProjects(prev => prev.slice().reverse().map(p => p.id === 'PRJdemoA01' ? Object.assign({}, p, { scope: 'scope from another computer', updatedAt: new Date().toISOString() }) : Object.assign({}, p))));
await sleep(1500);
s = await look();
ok(s.header === A_JOB.name && s.name === A_JOB.name && s.po === 'O875', 'after the sync the form still matches the header (A)', s);
ok(s.note === 'changed', 'a small "this job changed — ↻ Reload the form" note', s);
await clickBtn(/^Save$/); await sleep(1500);
let a = (await projs()).find(p => p.id === A_JOB.id);
ok(a && +a.contract === 4321 && a.scope === 'scope from another computer' && a.name === A_JOB.name && a.po === 'O875' && a.status === A_JOB.status, 'Save wrote the typed contract and KEPT the synced scope (no stale overwrite)', a);
const all = await projs();
ok(all.filter(p => p.id === A_JOB.id).length === 1 && !all.some(p => p.id !== B_JOB.id && (p.po === 'Y768' || p.name === B_JOB.name)) && all.find(p => p.id === C_JOB.id).name === C_JOB.name && new Set(all.map(p => p.id)).size === all.length, 'no cross-write: one A, nobody carries B\'s PO / name, C untouched, no shared ids', all);

/* ── 4b. a mismatched save straight through the API is refused ── */
const api = await A.ev(([a, b]) => { const r1 = window._gcEditMix.save(a, Object.assign({}, b, { name: 'x' })); const r2 = window._gcEditMix.save(a, Object.assign({}, a, { contract: 5 })); return { refused: r1 === null, okId: r2 && r2.id }; }, [A_JOB, B_JOB]);
ok(api.refused && api.okId === A_JOB.id, '_gcEditMix.save: another job\'s form → null; the same job → its id', api);

/* ── 5. ESTGROUP never groups on an empty / placeholder address ── */
console.log('5. no grouping / matching on an empty or "x" address');
const eg = await A.ev(() => { const K = window._gcESTGROUP && window._gcESTGROUP.key; if (!K) return null; const k = (id, address) => K({ id, client: 'Demo Daycare Co', address });
  return { x1: k('E1', 'x'), x2: k('E2', 'x'), e1: k('E3', ''), e2: k('E4', ''), m1: k('E5', 'Arkansas , multiple'), m2: k('E6', 'Arkansas , multiple'), t1: k('E7', 'TBD'), t2: k('E8', 'TBD'), real1: k('E9', '12 Demo St, Memphis'), real2: k('E10', '12 Demo Street') }; });
ok(eg && eg.x1 !== eg.x2 && eg.e1 !== eg.e2 && eg.m1 !== eg.m2 && eg.t1 !== eg.t2, 'ESTGROUP: same client + "x" / "" / "multiple" / "TBD" address → never one group', eg);
ok(eg && eg.real1 === eg.real2 && /^c:/.test(eg.real1), 'ESTGROUP: same client + the same real street still groups', eg);
try {
  const BP = require(path.join(path.resolve(build), 'netlify/functions/_lib/bidpo.js'));
  const data = { projects: [Object.assign({}, A_JOB), Object.assign({}, B_JOB), Object.assign({}, C_JOB)], leads: [], schedule: [], gc_tombstones: {}, gc_deleted_projects: [] };
  const r1 = BP.resolve({ id: 'BJ1', title: A_JOB.name, address: 'x' }, data, { jobs: [] });
  const r2 = BP.resolve({ id: 'BJ2', title: B_JOB.name, address: '' }, data, { jobs: [] });
  const r3 = BP.resolve({ id: 'BJ3', title: 'Other', address: 'x', poNumber: 'Y768' }, data, { jobs: [] });
  ok(!(r1 && r1.project) && !(r2 && r2.project), 'PO / name sync (bidpo resolve): an "x" or empty address with a title alone matches no CRM job', { r1: r1 && { state: r1.state, how: r1.how }, r2: r2 && { state: r2.state, how: r2.how } });
  ok(r3 && r3.project && r3.project.id === B_JOB.id && r3.how === 'po', 'PO match is exact (Y768 → only B)', r3 && { how: r3.how, id: r3.project && r3.project.id });
} catch (e) { ok(false, 'bidpo.js resolve', String(e && e.stack || e).slice(0, 400)); }

/* ── 6. no page errors ── */
ok(A.errs.length === 0, 'no page errors', A.errs.slice(0, 5));
ok(!A.dialogs.some(d => d.type === 'alert'), 'no blocking pop-ups (alerts)', A.dialogs.filter(d => d.type === 'alert').slice(0, 3));
await A.close().catch(() => {});
console.log('\nEDITMIX: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
