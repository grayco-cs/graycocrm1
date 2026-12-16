// test_INVJOB2.mjs <build-dir> — patch INVJOB2 in the browser (offline harness, MADE-UP data only). An admin on a phone opens ✅ Approvals.
// The owner's case, made up: a sub's QuickBooks bill whose memo says "214 Lakeview rd Somerville tn 38068" was linked by an old finder to
// a job whose address is a city only ("Somerville TN", PO T724) — the card said "❓ Job not confirmed — check it" and ✏ Edit had no job.
//   1. the card: "❓ Pick the job", the guess taken off (no job line, Approve held), the old job kept on the record;
//   2. ✏ Edit sub invoice: a Job field — "❓ No job yet", the matcher's words, a search (PO, job name, address, customer);
//      typing "lakeview" lists the job at 214 Lakeview Rd; picking it says "Will move from …";
//      screenshot → <scratchpad>/shots/invjob_1.png (scale 2);
//   3. 💾 Save: the invoice, its approval row and its Sub Invoice expense are on that job, logged "job changed from … by <admin>",
//      the card's job line is the new job, "✓ job picked by …" / matched, Approve on;
//   4. no page errors.
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const SHOT = process.env.GC_SHOT || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots/invjob_1.png';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-nick'), ANAME = H.ACCOUNTS[ADMIN].name;

const SUB = { subId: 'S_QZ', name: 'Q&Z Demo Builders LLC' };
const R = { id: 'P_R', name: 'Demo Cadet Hall', address: 'Somerville TN', autoPO: 'T724', status: 'In Progress', startDate: '2026-10-01', pm: ANAME, subs: [SUB], commissionSource: 'company', client: 'Demo Cadets' };
const L = { id: 'P_L', name: 'Demo Lake House', address: 'Somerville TN 38068', autoPO: 'T702', status: 'In Progress', startDate: '2026-10-01', pm: ANAME, commissionSource: 'company', client: 'Demo Lakes LLC' };
const K = { id: 'P_K', name: 'Ortiz Demo Kitchen', address: '9 Sample Club Dr, Demoton, TN 38018', autoPO: 'T703', status: 'In Progress', pm: ANAME, subs: [SUB], commissionSource: 'company', client: 'Ortiz Demo' };
const MEMO = '214 Lakeview rd Somerville tn 38068 .Grid install . Tile lay in . Grid repairs';
const INV = { id: 'SIQ1', type: 'sub', pid: 'P_R', po: 'T724', sub: 'Q&amp;Z Demo Builders LLC', subId: '', invNum: '1530', amt: 8500, desc: 'QuickBooks bill #1530 — ' + MEMO,
  status: 'received', source: 'quickbooks', qbKey: 'QB:bill:1530:q', importedHistory: true, autoLinked: true, date: '2026-10-26', recvDate: '2026-10-26', dueDate: '2026-11-25', by: 'QuickBooks import' };
const EXPS = [{ id: 'EXPQ-SIQ1', pid: 'P_R', subInvId: 'SIQ1', _fromSub: true, type: 'expense', vendor: SUB.name, amt: 8500, amount: 8500, category: 'Subcontractor', status: 'pending', date: '2026-10-26' }];
const SA = [{ invId: 'SIQ1', id: 'SIQ1', pid: 'P_R', sub: INV.sub, amt: 8500, desc: INV.desc, matched: true, certain: true, pmName: ANAME, jobName: 'Demo Cadet Hall', status: 'pending_pm', createdAt: Date.now() - 864e5 }];
H.resetCloud();
H.cset('projects', [R, L, K]); H.cset('invs', [INV]); H.cset('invoices', [INV]); H.cset('expenses', EXPS); H.cset('gc_sub_approvals', SA);
H.cset('subs', [{ id: 'S_QZ', name: SUB.name, company: SUB.name, trade: 'Ceilings', insExp: '2027-06-01', w9: true, w9OnFile: true }]);
H.cset('users', [{ id: 'u1', name: ANAME, email: ADMIN, role: 'Admin', payType: 'owner', active: true }]);
['gc_expense_approvals', 'customers', 'schedule', 'estimates', 'vendors', 'leads', 'gc_email_queue', 'gc_approval_queue'].forEach(k => H.cset(k, []));

const INIT = `(() => { window.prompt = function(){ return ''; }; window.alert = function(m){ (window.__ijAlerts = window.__ijAlerts || []).push(String(m)); }; window.confirm = function(m){ (window.__ijAlerts = window.__ijAlerts || []).push('confirm:' + m); return true; }; })()`;
const c = await H.computer('INVJOB2', { build, mobile: true, init: INIT }); const p = c.page();
const errs = []; p.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 200)));
const KEY = 'sub:SIQ1';
const mclick = sel => p.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
try {
  ok(await H.signIn(c, ADMIN, 30000), 'signed in (an admin, on a phone)');
  await H.waitFor(c, () => (window._crm && window._crm.invoices || []).some(x => x && x.id === 'SIQ1') && (window._crm.projects || []).length >= 3 && JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').length >= 1 && !!window._gcJobMatchUI && !!window._gcAPX, null, 150000);
  const OPEN = async () => { await p.evaluate(() => window._setView('approvals')); await H.sleep(1500);
    for (let i = 0; i < 4 && !(await p.locator(`.apx-list [data-k="${KEY}"]`).count()); i++) { await p.evaluate(() => { const m = document.querySelector('[data-apx-more]'); if (m) m.click(); try { window._gcAPX.refresh(); } catch (e) {} }); await H.sleep(1200); }
    return p.locator(`.apx-list [data-k="${KEY}"]`).count(); };
  let shown = await OPEN(); if (!shown) { await H.sleep(8000); shown = await OPEN(); }
  ok(shown, 'the sub invoice is on ✅ Approvals');
  const card = () => p.evaluate(k => { const e = document.querySelector('.apx-list [data-k="' + k + '"]'); return e ? { text: e.textContent.replace(/\s+/g, ' ').slice(0, 600), btns: [...e.querySelectorAll('.apx-bs button')].map(b => b.textContent.trim()) } : null; }, KEY);
  const rec = () => p.evaluate(() => ({ iv: (window._crm.invoices || []).find(x => x && x.id === 'SIQ1'), ex: (window._crm.expenses || []).find(x => x && x.id === 'EXPQ-SIQ1'), row: JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').find(a => a && a.invId === 'SIQ1') }));
  // 1. the card
  const off = await H.waitFor(c, () => { const iv = (window._crm.invoices || []).find(x => x && x.id === 'SIQ1'); return iv && iv.pid === '' ? true : null; }, null, 20000);
  await OPEN();
  let k1 = await card(), r1 = await rec();
  ok(off && r1.iv.pid === '' && r1.iv._jobGuessWas && r1.iv._jobGuessWas.pid === 'P_R' && r1.row.pid === '' && r1.ex.pid === '', 'the old finder\'s guess (city-only job, PO T724) is taken off the invoice, its approval row and its expense — kept in _jobGuessWas', { row: r1.row, ex: r1.ex, was: r1.iv._jobGuessWas });
  ok(k1 && /❓ Pick the job/.test(k1.text) && /No job at 214 Lakeview Rd/.test(k1.text) && !/Job not confirmed/.test(k1.text), 'the card: "❓ Pick the job — No job at 214 Lakeview Rd …" (not "Job not confirmed")', k1 && k1.text);
  ok(k1 && !k1.btns.some(b => /^✅ Approve$/.test(b)) && k1.btns.includes('✏ Edit'), 'Approve is held until the job is picked; ✏ Edit is there', k1 && k1.btns);
  // 2. ✏ Edit → Job
  await mclick(`[data-apx-act$="|${KEY}|edit"]`); await H.sleep(600);
  const ed = () => p.evaluate(() => { const b = document.querySelector('.apx-edit .apx-ej'); return b ? { text: b.textContent.replace(/\s+/g, ' '), pid: (b.querySelector('[data-apx-ef="pid"]') || {}).value, opts: [...b.querySelectorAll('[data-apx-ejp]')].map(x => x.getAttribute('data-apx-ejp')), fields: [...document.querySelectorAll('.apx-edit [data-apx-ef]')].map(i => i.getAttribute('data-apx-ef')) } : null; });
  let e1 = await ed();
  ok(e1 && /Job/.test(e1.text) && /No job yet — pick one/.test(e1.text) && /Pick the job/.test(e1.text) && /the CRM had guessed T724 · Demo Cadet Hall/.test(e1.text), 'Edit sub invoice has a Job field: no job yet, why, the guess that was taken off', e1);
  ok(e1 && ['sub', 'amt', 'desc', 'dueDate', 'pid'].every(f => e1.fields.includes(f)), 'Sub · Amount · Description · Due date · Job', e1 && e1.fields);
  await p.locator('.apx-edit [data-apx-ejq]').fill('sample club'); await H.sleep(400);
  let e2 = await ed();
  ok(e2 && e2.opts[0] === 'P_K' && e2.opts.length === 1, 'search "sample club" (an address) → the job at 9 Sample Club Dr', e2 && e2.opts);
  await p.locator('.apx-edit [data-apx-ejq]').fill('lake house'); await H.sleep(300);
  ok(((await ed()) || {}).opts[0] === 'P_L', 'search by job name "lake house" → that job');
  await p.locator('.apx-edit [data-apx-ejq]').fill('T703'); await H.sleep(300);
  ok(((await ed()) || {}).opts[0] === 'P_K', 'search by PO "T703" → that job');
  await p.locator('.apx-edit [data-apx-ejq]').fill('demo lakes'); await H.sleep(300);
  ok(((await ed()) || {}).opts[0] === 'P_L', 'search by customer "demo lakes" → that customer\'s job');
  await mclick('.apx-edit [data-apx-ejp="P_L"]'); await H.sleep(400);
  let e3 = await ed();
  ok(e3 && e3.pid === 'P_L' && /📍 (PO )?T702 · Demo Lake House/.test(e3.text) && /Will move from no job/.test(e3.text), 'picked: 📍 T702 · Demo Lake House — "Will move from no job — 💾 Save to move it (logged)"', e3);
  /* the screenshot: the Edit panel with the Job picker */
  try {
    fs.mkdirSync(path.dirname(SHOT), { recursive: true });
    await p.locator('.apx-edit [data-apx-ejq]').fill('lake'); await H.sleep(300);
    const ped = p.locator(`.apx-list [data-k="${KEY}"] .apx-edit`).first(); await ped.scrollIntoViewIfNeeded(); await H.sleep(300);
    await p.evaluate(() => { document.querySelectorAll('body *').forEach(e => { const st = getComputedStyle(e); if ((st.position === 'fixed' || st.position === 'sticky') && !e.querySelector('.apx-edit') && !e.closest('.apx-edit')) e.style.visibility = 'hidden'; }); });
    await ped.screenshot({ path: SHOT, scale: 'device' });
    ok(fs.existsSync(SHOT), 'screenshot of the Edit panel with the Job picker → ' + SHOT);
  } catch (e) { ok(false, 'screenshot', String(e).slice(0, 200)); }
  // 3. Save
  await mclick(`.apx-list [data-k="${KEY}"] [data-apx-esave]`); await H.sleep(1200);
  const r3 = await rec(), last = ((r3.iv && r3.iv.linkLog) || []).slice(-1)[0] || {};
  ok(r3.iv.pid === 'P_L' && r3.iv.po === 'T702' && r3.iv.pidManual === true && r3.iv._jmPick && r3.iv._jmPick.by === ANAME, 'saved: the invoice is on Demo Lake House with its PO T702, picked by ' + ANAME, r3.iv);
  ok(r3.ex.pid === 'P_L' && r3.row.pid === 'P_L' && r3.row.jmPick, 'its Sub Invoice expense (job costs) and approval row (sub pay list) moved too', { ex: r3.ex.pid, row: r3.row.pid });
  ok(/^job changed from no job \(the guess T724 · Demo Cadet Hall — Somerville TN was taken off\) to T702 · Demo Lake House — Somerville TN 38068 by /.test(last.text) && last.by === ANAME && last.how === 'edit', 'logged on the invoice: "' + last.text + '"', last);
  await OPEN(); let k3 = await card();
  ok(k3 && /T702/.test(k3.text) && /Demo Lake House/.test(k3.text) && !/Pick the job|Job not confirmed/.test(k3.text) && /✓ (matched|job picked)/.test(k3.text), 'the card: the job line is T702 · Demo Lake House, "✓ job picked by …" — no "Job not confirmed"', k3 && k3.text);
  ok(k3 && k3.btns.some(b => /Approve/.test(b)), 'Approve is on', k3 && k3.btns);
  ok(!(await p.evaluate(() => window.__ijAlerts || [])).length, 'no alert() / confirm()');
  ok(!errs.length, 'no page errors', errs);
} finally { await c.close(); }
console.log((fail ? 'FAIL' : 'OK') + ' INVJOB2: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
