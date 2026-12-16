// test_JOBMATCH.mjs <build-dir> — patch JOBMATCH in the browser (offline harness, MADE-UP data only). An admin on a phone opens
// "My Approvals" (🔧 Sub Invoices to Approve). The owner's case, made up: a sub's two QuickBooks bills whose memo names "214 Lakeview rd
// Somerville tn 38068" were saved on the sub's OTHER job ("Demo Cadet Hall"). Checks:
//   1. each card says why it is on its job: "✓ matched by address 214 Lakeview Rd", "✓ matched by PO T703";
//   2. the two bills: "⚠ Job doesn't match the invoice address — pick the job", Approve disabled, the approve call refuses too;
//      the picker has the job at 214 Lakeview Rd first (pre-selected);
//   3. a waiting bill with no job: "❓ Needs a job" + "No job at 19 Nowhere Cv — pick a job or create one";
//   4. "Use this job" fixes it: the invoice, its approval row and its Sub Invoice expense move to that job (who / when kept),
//      the card says "✓ job picked by …", Approve works.
//   A screenshot of the card states → <scratchpad>/shots/jobmatch.png (scale 2).
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const SHOT = process.env.GC_SHOT || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots/jobmatch.png';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-nick'), ANAME = H.ACCOUNTS[ADMIN].name;

const SUB = { subId: 'S_QZ', name: 'Q&Z Demo Builders LLC' };
const A = { id: 'P_A', name: 'Demo Cadet Hall', address: '1000 Sample Club Dr, Demoton, TN 38018', autoPO: 'T601', status: 'In Progress', startDate: '2026-10-01', pm: ANAME, subs: [SUB], commissionSource: 'company' };
const B = { id: 'P_B', name: 'Demo College Annex', address: '214 Lakeview Road, Somerville, TN 38068', autoPO: 'T702', status: 'In Progress', startDate: '2026-11-01', pm: ANAME, commissionSource: 'company' };
const C = { id: 'P_C', name: 'Ortiz Demo Kitchen', address: '216 Lakeview Rd, Somerville, TN 38068', autoPO: 'T703', status: 'In Progress', pm: ANAME, subs: [SUB], commissionSource: 'company' };
const qb = (id, num, pid, memo, amt) => ({ id, type: 'sub', pid, po: pid === 'P_A' ? 'T601' : '', sub: SUB.name, subId: SUB.subId, invNum: String(num), amt, desc: 'QuickBooks bill #' + num + (memo ? ' — ' + memo : ''),
  status: 'received', source: 'quickbooks', qbKey: 'QB:bill:' + num, date: '2026-11-20', recvDate: '2026-11-20' });
const INVS = [
  qb('SIQ1', 1530, 'P_A', '214 Lakeview rd Somerville tn 38068 .Grid install . Tile lay in . Grid repairs', 8500),
  qb('SIQ2', 1531, 'P_A', '214 Lakeview rd Somerville tn 38068 . Stucco repair entry', 2000),
  qb('SIQ3', 1532, 'P_C', 'PO T703 tile', 900),
  qb('SIQ4', 1533, 'P_B', '214 Lakeview Road Somerville TN drywall', 1200),
  qb('SIQ5', 1534, '', '19 Nowhere Cv Demoville TN 38000 framing', 640)
];
const EXPS = [{ id: 'EXPQ-SIQ1', pid: 'P_A', subInvId: 'SIQ1', _fromSub: true, type: 'expense', vendor: SUB.name, amt: 8500, amount: 8500, category: 'Subcontractor', status: 'pending', date: '2026-11-20' }];
const SA = INVS.map(iv => ({ invId: iv.id, id: iv.id, pid: iv.pid, sub: iv.sub, amt: iv.amt, desc: iv.desc, matched: !!iv.pid, certain: !!iv.pid, pmName: ANAME, status: 'pending_pm', createdAt: Date.now() - 864e5 }));
function seed(){
  H.resetCloud();
  H.cset('projects', [A, B, C]); H.cset('invs', INVS); H.cset('invoices', INVS); H.cset('expenses', EXPS); H.cset('gc_sub_approvals', SA);
  H.cset('subs', [{ id: 'S_QZ', name: SUB.name, company: SUB.name, trade: 'Ceilings', insExp: '2027-06-01', w9: true, w9OnFile: true }]);
  H.cset('users', [{ id: 'u1', name: ANAME, email: ADMIN, role: 'Admin', payType: 'owner', active: true }]);
  ['gc_expense_approvals', 'customers', 'schedule', 'estimates', 'vendors', 'leads', 'gc_email_queue', 'gc_approval_queue'].forEach(k => H.cset(k, []));
}
seed();
const INIT = `(() => { window.prompt = function(){ return ''; }; window.alert = function(m){ (window.__jmAlerts = window.__jmAlerts || []).push(String(m)); }; })()`;
const c = await H.computer('JOBMATCH', { build, mobile: true, init: INIT }); const p = c.page();
const errs = []; p.on('pageerror', e => errs.push(String(e && e.message || e).slice(0, 200)));
try {
  ok(await H.signIn(c, ADMIN, 30000), 'signed in (an admin, on a phone)');
  await H.waitFor(c, () => (window._crm && window._crm.invoices || []).some(x => x && x.id === 'SIQ5') && (window._crm.projects || []).length >= 3 && JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').length >= 5 && !!window._gcJobMatchUI, null, 150000);
  ok(await c.ev(() => !!(window._gcJobMatch && window._gcJobMatchUI && window._gcPmDecideSub && window._gcPmDecideSub.__gcJM)), 'the matcher, the card parts and the Approve guard are loaded');
  const OPEN = async () => { await c.ev(() => { document.querySelectorAll('[data-sub]').forEach(x => { const o = x.closest('body > *'); if (o) o.remove(); }); window._gcOpenPmApprovals(); });
    return H.waitFor(c, () => document.querySelectorAll('[data-sub]').length >= 5 && document.querySelectorAll('.gc-jm-badge').length >= 5, null, 20000); };
  let shown = await OPEN();
  if (!shown) { await H.sleep(8000); shown = await OPEN(); }
  ok(shown, '"My Approvals" lists the 5 waiting sub invoices with a job badge each');
  const card = id => c.ev(id => { const r = document.querySelector('[data-sub="' + id + '"]'); if (!r) return null; const y = r.querySelector('._pcSubY'), sel = r.querySelector('[data-jm-sel]');
    return { text: r.innerText.replace(/\s+/g, ' ').trim(), badge: (r.querySelector('.gc-jm-badge') || {}).textContent || '', state: (r.querySelector('.gc-jm-badge') || { getAttribute: () => '' }).getAttribute('data-jm-state'),
      approveOff: !!(y && y.disabled), sel: sel ? sel.value : null, opts: sel ? [...sel.options].map(o => o.value).filter(v => v && !/^__/.test(v)).slice(0, 4) : [] }; }, id);
  let k1 = await card('SIQ1'), k2 = await card('SIQ2'), k3 = await card('SIQ3'), k4 = await card('SIQ4'), k5 = await card('SIQ5');
  ok(k1 && k1.state === 'conflict' && /Job doesn't match the invoice address — pick the job/.test(k1.text) && /214 Lakeview Rd/.test(k1.text) && !/✓ matched/.test(k1.text), 'bill #1530 on the wrong job: "⚠ Job doesn\'t match the invoice address — pick the job" (no "✓ matched")', k1);
  ok(k1 && k1.approveOff && k2 && k2.state === 'conflict' && k2.approveOff, 'both wrong-job bills: Approve is held', { k1: k1 && k1.approveOff, k2: k2 && k2.state });
  ok(k1 && k1.sel === 'P_B' && k1.opts[0] === 'P_B', 'the picker has the job at 214 Lakeview Rd first, pre-selected', k1 && k1.opts);
  ok(k3 && k3.state === 'ok' && k3.badge === '✓ matched by PO T703' && !k3.approveOff, 'a bill with its job\'s PO: "✓ matched by PO T703", Approve on', k3);
  ok(k4 && k4.state === 'ok' && k4.badge === '✓ matched by address 214 Lakeview Rd' && !k4.approveOff, 'a bill on the job at its address: "✓ matched by address 214 Lakeview Rd"', k4);
  ok(k5 && k5.state === 'none' && /❓ Needs a job/.test(k5.text) && /No job at 19 Nowhere Cv — pick a job or create one/.test(k5.text) && k5.approveOff, 'a bill with no job: "❓ Needs a job · No job at 19 Nowhere Cv — pick a job or create one", Approve held', k5);
  /* the screenshot: the five card states */
  await c.ev(() => { const r = document.querySelector('[data-sub="SIQ1"]'); if (r) r.scrollIntoView({ block: 'start' }); });
  await H.sleep(400);
  try { fs.mkdirSync(path.dirname(SHOT), { recursive: true });
    const box = await c.ev(() => { const rs = [...document.querySelectorAll('[data-sub]')]; const a = rs[0].getBoundingClientRect(), z = rs[rs.length - 1].getBoundingClientRect(); return { x: 0, y: Math.max(0, a.top + scrollY - 40), w: innerWidth, h: z.bottom - a.top + 60 }; });
    await p.setViewportSize({ width: 390, height: Math.min(4000, Math.ceil(box.h) + 120) });
    await c.ev(() => { const r = document.querySelector('[data-sub="SIQ1"]'); if (r) r.scrollIntoView({ block: 'start' }); });
    await H.sleep(300);
    const box2 = await c.ev(() => { const rs = [...document.querySelectorAll('[data-sub]')]; const a = rs[0].getBoundingClientRect(), z = rs[rs.length - 1].getBoundingClientRect(); return { x: 0, y: Math.max(0, a.top - 30), width: innerWidth, height: Math.min(innerHeight - Math.max(0, a.top - 30), z.bottom - a.top + 40) }; });
    await p.screenshot({ path: SHOT, clip: box2, scale: 'device' }); ok(fs.existsSync(SHOT), 'screenshot of the card states saved (scale 2)');
  } catch (e) { ok(false, 'screenshot', String(e).slice(0, 200)); }
  /* the approve call itself refuses a wrong-job bill (every screen that approves goes through it) */
  const ref = await c.ev(() => { const r = window._gcPmDecideSub('SIQ1', true, ''); const a = JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').find(x => x.invId === 'SIQ1'); return { r, status: a && a.status }; });
  ok(ref.r === false && ref.status === 'pending_pm', 'approving the wrong-job bill is refused (it stays waiting)', ref);
  /* pick the job */
  await c.ev(() => { const b = document.querySelector('[data-jm-use="SIQ1"]'); b.scrollIntoView({ block: 'center' }); });
  await p.locator('[data-jm-use="SIQ1"]').click();
  const after = await H.waitFor(c, () => { const iv = (window._crm.invoices || []).find(x => x.id === 'SIQ1'), a = JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').find(x => x.invId === 'SIQ1'), e = (window._crm.expenses || []).find(x => x.id === 'EXPQ-SIQ1');
    return iv && iv.pid === 'P_B' && a && a.pid === 'P_B' ? { inv: iv.pid, manual: iv.pidManual === true, pick: !!(iv._jmPick && iv._jmPick.by && iv._jmPick.at), appr: a.pid, apick: !!(a.jmPick && a.jmPick.pid === 'P_B'), exp: e && e.pid } : null; }, null, 10000);
  ok(after && after.inv === 'P_B' && after.manual && after.pick && after.apick && after.exp === 'P_B', '"Use this job": the invoice, its approval row and its Sub Invoice expense are on the 214 Lakeview Rd job, with who / when', after);
  k1 = await card('SIQ1');
  ok(k1 && k1.state === 'ok' && k1.badge === '✓ matched by address 214 Lakeview Rd' && !k1.approveOff && /Demo College Annex/.test(k1.text) && !/doesn't match/.test(k1.text), 'the card now: "✓ matched by address 214 Lakeview Rd", the right job, Approve on', k1 && { state: k1.state, badge: k1.badge, approveOff: k1.approveOff });
  const ap = await c.ev(() => { window._gcPmDecideSub('SIQ1', true, ''); const a = JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').find(x => x.invId === 'SIQ1'); return a && a.status; });
  ok(ap === 'pm_approved', 'Approve works once the job is right', ap);
  /* opening the list again: the second bill is still flagged; the first is gone (approved) */
  shown = await H.waitFor(c, () => { document.querySelectorAll('[data-sub]').forEach(x => { const o = x.closest('body > *'); if (o) o.remove(); }); window._gcOpenPmApprovals(); return document.querySelectorAll('[data-sub]').length >= 4 && document.querySelectorAll('.gc-jm-badge').length >= 4; }, null, 15000);
  k2 = await card('SIQ2');
  ok(shown && k2 && k2.state === 'conflict' && !(await card('SIQ1')), 'reopened: bill #1531 still waits for its job; #1530 is approved', k2 && k2.state);
  const noPop = await c.ev(() => (window.__jmAlerts || []).length);
  ok(noPop === 0, 'no alert() pop-ups on the way', noPop);
  ok(!errs.some(e => /jobmatch|_gcJobMatch|gc-jm/i.test(e)), 'no page errors from the patch', errs.slice(0, 5));
} finally { await c.close(); try { await c.b.close(); } catch (e) {} }
console.log((fail ? 'FAILED' : 'OK') + ' JOBMATCH: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
