// test_LEJOBS.mjs <build-dir> — patch LEJOBS: GrayCo Field's 🧾 Log Expense Job list (owner 12/9 iPhone screenshot: the Job
// drop-down offered "-- pick a job --", "➕ New project…" and ONE job, "PO L705 · <a person's name>").
//   A. node: the copy in index.html is tools/lejobs.js word for word; the patch is idempotent; no pop-ups / timers / model
//      names / navy in the new code.
//   B. iPhone (390 px, offline harness, made-up data):
//      · an Owner/admin: every active / in-progress / on-hold / pipeline job, never deleted / archived / lost / cancelled /
//        complete; active first, then the most recently updated; "PO X · <job> — <customer>" (a job named after its customer
//        shows its street, never the person alone); ➕ New project… kept; picking a job fills the PO; a job list that comes in
//        after the screen opened is there on the next touch; Save works as before (approved, on the job).
//      · a PM: "Your jobs" first (PM / estimator), then "Other jobs (needs approval)"; own job → posted directly; another job →
//        saved as pending, on the existing expense approval list (gc_expense_approvals pending_pm, that job's PM), "Sent to
//        <PM> / office for approval"; _gcApproveExpense → on the job; another one _gcRejectExpense → kept (rejected), and the
//        poster sees "Not approved" on the screen.
//      · an estimator: their estimated jobs are "Your jobs".
//      · field crew: only their assigned jobs (crew / schedule), no "Other jobs".
// Usage: node test_LEJOBS.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs, GC_SHOTS = screenshot dir)
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots/';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');

/* ── A. node ── */
console.log('A. node');
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const SRC = fs.readFileSync(path.join(ROOT, 'tools/lejobs.js'), 'utf8');
const blk = (T.match(/<script id="gc-patch-lejobs">\n([\s\S]*?)<\/script>/) || [])[1];
ok(blk === SRC, 'gc-patch-lejobs = tools/lejobs.js word for word');
ok(T.split('/* patch LEJOBS */').length === 2 && T.split('window._gcLeJobs.beforeSave(exp)').length === 2 && T.split('window._gcLeJobs.wire(').length === 2, 'the Log Expense screen asks _gcLeJobs for its options, wires the drop-down and the save once');
{
  const tmp = '/dev/shm/lejobs_idem_' + process.pid + '.html'; fs.copyFileSync(path.join(build, 'index.html'), tmp);
  const out = execFileSync('python3', [path.join(ROOT, 'tools/patch_LEJOBS.py'), tmp]).toString(); fs.unlinkSync(tmp);
  ok(/already patched/.test(out), 'patch_LEJOBS.py on a patched page: "already patched"', out);
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/\b(alert|confirm|prompt)\s*\(/.test(code), 'no blocking pop-ups in the new code');
  ok(!/set(Interval|Timeout)\s*\(|fetch\s*\(/.test(code), 'no timers and no network in the new code');
  ok(!/claude-|sonnet|opus|haiku|gpt-?\d/i.test(SRC), 'no model names in the new code');
  ok(!/navy|#1e3a8a|#172554|#1e1b4b|#0f2440|#0b1f3a|#14213d/i.test(SRC), 'no navy in the new code');
}

/* ── B. the phone ── */
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
H.ACCOUNTS['crew@grayco-cs.com'] = { id: 'u-crew', name: 'Demo Crew', role: 'staff' };
const acct = name => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === name);
const ADMIN = acct('Nick Gray'), PM = acct('Demo PM'), EST = acct('Demo Estimator'), CREW = acct('Demo Crew');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const J = (id, po, name, client, status, days, more) => Object.assign({ id, autoPO: po, name, client, status, address: id + ' Demo St, Memphis, TN', updatedAt: ago(days), createdAt: ago(days + 30) }, more || {});
const PROJECTS = [
  J('A1', 'L701', 'Kitchen remodel', 'Sample Client A', 'Active', 5, { pm: 'Demo PM' }),
  J('A2', 'L702', 'Roof replacement', 'Sample Client B', 'In Progress', 1, { pm: 'Other PM', crew: 'Demo Crew' }),
  J('A3', 'L703', 'Bath refresh', 'Sample Client C', 'Active', 9, { pm: 'Other PM' }),
  J('B1', 'L711', 'Deck bid', 'Sample Client D', 'Bidding', 0, { pm: '' }),
  J('B2', 'L712', 'Siding estimate', 'Sample Client E', 'Estimating', 3, { pm: 'Other PM', estimator: 'Demo Estimator' }),
  J('B3', 'L713', 'Porch lead', 'Sample Client F', 'Lead', 7),
  J('H1', 'L720', 'Fence', 'Sample Client G', 'On Hold', 12, { pm: 'Other PM' }),
  J('P5', 'L705', 'Pat Sample', 'Pat Sample', 'Active', 2, { address: '12 Elm St, Memphis, TN', pm: 'Other PM' }),
  J('X1', 'L790', 'Old deck', 'Sample Client H', 'Complete', 0),
  J('X2', 'L791', 'Lost bid', 'Sample Client I', 'Lost', 0),
  J('X3', 'L792', 'Deleted job', 'Sample Client J', 'Active', 0, { deleted: true }),
  J('X4', 'L793', 'Archived job', 'Sample Client K', 'Active', 0, { archived: true }),
  J('X5', 'L794', 'Cancelled job', 'Sample Client L', 'Cancelled', 0)
];
const EXPECT_ALL = ['A2', 'P5', 'A1', 'A3', 'B1', 'B2', 'B3', 'H1'];   /* active first, newest first (A2 1d, P5 2d, A1 5d, A3 9d), then the pipeline / on hold (B1 0d, B2 3d, B3 7d, H1 12d) */
function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Nick Gray', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
    { id: 'u3', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
    { id: 'u4', name: 'Demo Crew', email: CREW, role: 'Crew', active: true },
    { id: 'u5', name: 'Other PM', email: 'other.pm@example.com', role: 'Project Manager', active: true }]);
  H.cset('projects', PROJECTS);
  H.cset('schedule', [{ id: 'S1', pid: 'B3', title: 'Measure', date: ymd(1), assignee: 'Demo Crew', type: 'work', scope: 'company', updatedAt: ago(1) }]);
  for (const k of ['expenses', 'customers', 'estimates', 'invoices', 'leads', 'punch', 'timesheets', 'subs', 'vendors', 'changeOrders', 'gc_expense_approvals']) H.cset(k, []);
}
const IPHONE = () => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); Object.defineProperty(navigator, 'standalone', { get: () => true }); } catch (e) {} };
async function phone(email){
  world();
  const c = await H.computer(email, { build, mobile: true, init: IPHONE });
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!(window._crm && (window._crm.projects || []).length >= 10 && window._gcLeJobs && typeof window._gcFieldLogExpense === 'function'), null, 45000);
  await sleep(6000);
  return c;
}
const openLE = (c, pid) => c.ev(async pid => {
  document.querySelectorAll('#_gcLogExpOv').forEach(o => o.remove());
  const p = pid ? (window._crm.projects || []).find(x => x.id === pid) : undefined;
  window._gcFieldLogExpense(p); await new Promise(r => setTimeout(r, 900));
  const s = document.querySelector('#_leJob'); s.dispatchEvent(new Event('pointerdown', { bubbles: true }));   /* as a finger does (➕ New project… is added just in time) */
  return { opts: [...s.options].map(o => ({ v: o.value, t: o.textContent, g: o.parentNode.tagName === 'OPTGROUP' ? o.parentNode.label : '' })), val: s.value, note: (document.getElementById('_lejNote') || {}).textContent || '', mine: [...document.querySelectorAll('[data-lej-mine]')].map(d => d.getAttribute('data-st') + ':' + d.textContent) };
}, pid);
const a2 = sv => sv.e.id;
const jobs = r => r.opts.filter(o => o.v && !/^__/.test(o.v)).map(o => o.v);
const pick = (c, pid) => c.ev(async pid => { const s = document.querySelector('#_leJob'); s.dispatchEvent(new Event('pointerdown', { bubbles: true })); s.value = pid; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 300));
  const po = document.querySelector('#_pgPo'); return { job: s.value, po: po ? po.value : null, poText: po ? (po.options[po.selectedIndex] || {}).textContent : null, note: (document.getElementById('_lejNote') || {}).textContent || '', noteShown: !!(document.getElementById('_lejNote') && document.getElementById('_lejNote').style.display !== 'none') }; }, pid);
const save = (c, price, store) => c.ev(async a => {
  const ov = document.getElementById('_gcLogExpOv');
  ov.querySelector('#_lePrice').value = a.price; ov.querySelector('#_leStore').value = a.store;
  ov.querySelector('#_leSave').click();
  let msg = ''; for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 100)); msg = (ov.querySelector('#_leMsg') || {}).textContent || ''; if (/Saved|Sent to|failed|Pick|Enter/.test(msg)) break; }
  await new Promise(r => setTimeout(r, 400)); msg = (ov.querySelector('#_leMsg') || {}).textContent || msg;
  const all = (await window.idbGet('expenses')) || [];
  const e = all.concat(window._crm.expenses || []).filter(x => x && x.vendor === a.store)[0] || null;
  let q = []; try { q = JSON.parse(localStorage.getItem('gc_expense_approvals') || '[]'); } catch (x) {}
  const qa = e ? q.filter(x => x && x.expId === e.id)[0] || null : null;
  return { msg, e: e && { id: e.id, pid: e.pid, status: e.status, approved: e.approved, _posted: e._posted, rejected: e.rejected, crossJob: e.crossJob, amt: e.amt }, qa: qa && { status: qa.status, pm: qa.pm, jobId: qa.jobId }, gate: e && window._gcCostGate ? window._gcCostGate(e) : null };
}, { price, store });

/* B1. an Owner / admin */
console.log('B1. Owner / admin');
{
  const c = await phone(ADMIN);
  const r = await openLE(c);
  ok(r.opts[0].v === '' && /pick a job/.test(r.opts[0].t), '"-- pick a job --" first', r.opts.slice(0, 2));
  ok(r.opts.some(o => o.v === '__newjob' && /New project/.test(o.t)), '➕ New project… kept', r.opts.map(o => o.v));
  ok(JSON.stringify(jobs(r)) === JSON.stringify(EXPECT_ALL), 'every open job (active, in progress, on hold, pipeline) — active first, then most recently updated', jobs(r));
  ok(!jobs(r).some(v => /^X/.test(v)), 'no deleted / archived / lost / cancelled / complete job', jobs(r));
  const lab = id => (r.opts.find(o => o.v === id) || {}).t;
  ok(lab('A1') === 'PO L701 · Kitchen remodel — Sample Client A', 'label "PO L701 · Kitchen remodel — Sample Client A"', lab('A1'));
  ok(lab('P5') === 'PO L705 · 12 Elm St — Pat Sample', 'a job named after its customer: "PO L705 · 12 Elm St — Pat Sample" (never the person alone)', lab('P5'));
  ok(!r.opts.some(o => o.g), 'no groups for an admin (every job posts directly)');
  const pk = await pick(c, 'A3');
  ok(pk.job === 'A3' && pk.po === 'pid:A3' && /L703/.test(pk.poText || ''), 'picking a job fills the PO', pk);
  await c.page().screenshot({ path: path.join(SHOTS, 'lejobs_admin_form.png') });
  /* a job that comes in after the screen opened is there on the next touch */
  const late = await c.ev(async () => {
    window._crm.projects = window._crm.projects.concat([{ id: 'N9', autoPO: 'L799', name: 'New late job', client: 'Sample Client Z', status: 'Active', updatedAt: new Date().toISOString() }]);
    const s = document.querySelector('#_leJob'); s.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    return { opts: [...s.options].map(o => o.value), val: s.value };
  });
  ok(late.opts.filter(v => v && !/^__/.test(v))[0] === 'N9' && late.val === 'A3' && late.opts.includes('__newjob'), 'a job list that changed after opening is drawn again on the next touch (the pick and ➕ New project… kept)', late);
  /* the screenshot case: the screen opened before the job list was in */
  const empty = await c.ev(async () => {
    const keep = window._crm.projects; window._crm.projects = [];
    document.querySelectorAll('#_gcLogExpOv').forEach(o => o.remove()); window._gcFieldLogExpense(); await new Promise(r => setTimeout(r, 300));
    const s = document.querySelector('#_leJob'), n0 = [...s.options].filter(o => o.value && !/^__/.test(o.value)).length;
    window._crm.projects = keep; s.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    return { n0, n1: [...s.options].filter(o => o.value && !/^__/.test(o.value)).length };
  });
  ok(empty.n1 >= EXPECT_ALL.length, 'opened before the job list was in: every job is there on the first touch (was: never filled in)', empty);
  const sv0 = await openLE(c);
  await pick(c, 'B1');
  const sv = await save(c, '42.50', 'Demo Supply A');
  ok(sv.e && sv.e.pid === 'B1' && sv.e.status === 'approved' && sv.e.amt === 42.5 && !sv.e.crossJob && /Saved \$42\.50/.test(sv.msg), 'admin Save: the expense is on the job as before (approved)', sv);
  ok(c.dialogs.length === 0, 'no pop-ups', c.dialogs);
  await openLE(c); await pick(c, 'A1');
  await c.ev(() => { const s = document.querySelector('#_leJob'); s.dispatchEvent(new Event('pointerdown', { bubbles: true })); s.size = 11; s.style.height = 'auto'; });   /* the list as it opens (a native picker cannot be photographed) */
  await c.page().screenshot({ path: path.join(SHOTS, 'lejobs_after.png') });
  await c.ev(() => { const s = document.querySelector('#_leJob'); s.removeAttribute('size'); s.style.height = ''; });
  ok(c.errs.filter(e => /lej|LeJobs/i.test(e)).length === 0, 'no page errors from the new code', c.errs);
  await c.close();
}

/* B2. a PM */
console.log('B2. PM');
{
  const c = await phone(PM);
  const r = await openLE(c);
  const own = r.opts.filter(o => o.g === 'Your jobs').map(o => o.v), oth = r.opts.filter(o => o.g === 'Other jobs (needs approval)').map(o => o.v);
  ok(JSON.stringify(own) === '["A1"]', '"Your jobs": the PM\'s own job', own);
  ok(JSON.stringify(oth) === JSON.stringify(EXPECT_ALL.filter(x => x !== 'A1')), '"Other jobs (needs approval)": every other open job, in order, below', oth);
  ok(r.opts.findIndex(o => o.v === 'A1') < r.opts.findIndex(o => o.v === oth[0]), 'own jobs listed first');
  ok(!jobs(r).some(v => /^X/.test(v)), 'no deleted / lost / complete job', jobs(r));
  /* own job → posted */
  let pk = await pick(c, 'A1');
  ok(!pk.noteShown && pk.po === 'pid:A1', 'own job: no approval note, the PO filled', pk);
  let sv = await save(c, '10.00', 'Demo Own Store');
  ok(sv.e && sv.e.pid === 'A1' && sv.e.status === 'approved' && !sv.e.crossJob && sv.gate === 'ok', 'own job: posted to the job directly', sv);
  /* another PM's job → waits */
  await openLE(c);
  pk = await pick(c, 'A3');
  ok(pk.noteShown && /Other PM \/ office/.test(pk.note), 'another job: "goes to Other PM / office for approval" under the drop-down', pk);
  await c.ev(() => { const s = document.querySelector('#_leJob'); s.size = 13; s.style.height = 'auto'; });
  await c.page().screenshot({ path: path.join(SHOTS, 'lejobs_pm_other.png') });
  await c.ev(() => { const s = document.querySelector('#_leJob'); s.removeAttribute('size'); s.style.height = ''; });
  sv = await save(c, '25.00', 'Demo Help Store');
  ok(sv.e && sv.e.pid === 'A3' && sv.e.status === 'pending' && sv.e.crossJob === true && sv.gate === 'pending', 'another job: saved, waiting — not a cost on the job yet', sv);
  ok(sv.qa && sv.qa.status === 'pending_pm' && sv.qa.pm === 'Other PM' && sv.qa.jobId === 'A3', 'on the existing expense approval list for that job\'s PM', sv.qa);
  ok(/Sent to Other PM \/ office for approval/.test(sv.msg), '"Sent to Other PM / office for approval"', sv.msg);
  await c.page().screenshot({ path: path.join(SHOTS, 'lejobs_pm_sent.png') });
  /* the PM's job is not theirs: no PM → the office */
  await openLE(c); pk = await pick(c, 'B1');
  ok(/the office/.test(pk.note), 'a job with no PM: "goes to the office"', pk.note);
  const sv2 = await save(c, '7.00', 'Demo Office Store');
  ok(sv2.qa && sv2.qa.pm === null && sv2.qa.status === 'pending_pm' && /Sent to the office/.test(sv2.msg), 'no PM: on the list for the office', sv2);
  /* approve one (whoever approves: the existing _gcApproveExpense), reject the other */
  const dec = await c.ev(async a => {
    for (let i = 0; i < 60 && !((window._crm.expenses || []).some(x => x && x.id === a.ok) && (window._crm.expenses || []).some(x => x && x.id === a.no)); i++) await new Promise(r => setTimeout(r, 250));   /* the app's own list has them */
    window._gcApproveExpense(a.ok); window._gcRejectExpense(a.no, '');
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 250)); const e = (window._crm.expenses || []).find(x => x && x.id === a.no); if (e && e.rejected) break; }
    await new Promise(r => setTimeout(r, 1700));   /* the cost gate reads the approval list at most every 1.5 s */
    let q = []; try { q = JSON.parse(localStorage.getItem('gc_expense_approvals') || '[]'); } catch (x) {}
    const f = id => { const e = (window._crm.expenses || []).find(x => x && x.id === id); return e && { status: e.status, _posted: e._posted, approved: e.approved, rejected: e.rejected, gate: window._gcCostGate(e) }; };
    return { ok: f(a.ok), no: f(a.no), q: q.filter(x => x && (x.expId === a.ok || x.expId === a.no)).map(x => x.expId + ':' + x.status) };
  }, { ok: sv.e.id, no: sv2.e.id });
  ok(dec.ok && dec.ok._posted === true && dec.ok.gate === 'ok', 'approved → posted to the job like normal', dec);
  ok(dec.no && dec.no.gate === 'denied' && dec.q.some(x => x === a2(sv2) + ':rejected'), 'rejected → kept on record (not deleted), not a cost', dec);
  const back = await openLE(c);
  ok(back.mine.some(x => /^approved:/.test(x) && /L703/.test(x)) && back.mine.some(x => /^rejected:/.test(x) && /Not approved/.test(x)), 'the poster sees on the screen: approved / not approved', back.mine);
  await c.page().screenshot({ path: path.join(SHOTS, 'lejobs_pm_mine.png') });
  ok(c.dialogs.length === 0, 'no pop-ups', c.dialogs);
  await c.close();
}

/* B3. an estimator */
console.log('B3. Estimator');
{
  const c = await phone(EST);
  const r = await openLE(c);
  const own = r.opts.filter(o => o.g === 'Your jobs').map(o => o.v), oth = r.opts.filter(o => o.g === 'Other jobs (needs approval)').map(o => o.v);
  ok(own.includes('B2') && !own.includes('A1'), '"Your jobs": the jobs they estimated', own);
  ok(oth.includes('A1') && !oth.includes('B2'), 'the rest under "Other jobs (needs approval)"', oth);
  await c.close();
}

/* B4. field crew */
console.log('B4. Field crew');
{
  const c = await phone(CREW);
  const r = await openLE(c);
  ok(JSON.stringify(jobs(r).slice().sort()) === '["A2","B3"]', 'only their assigned jobs (crew on A2, on the schedule of B3)', jobs(r));
  ok(!r.opts.some(o => o.g), 'no "Other jobs" for field crew');
  const pk = await pick(c, 'A2');
  const sv = await save(c, '5.00', 'Demo Crew Store');
  ok(sv.e && sv.e.pid === 'A2' && sv.e.status === 'approved' && !sv.e.crossJob && pk.po === 'pid:A2', 'crew Save on their job: as before; the PO filled', { sv, pk });
  await c.close();
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
