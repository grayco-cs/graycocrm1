// test_DASHQUIET.mjs [repo] — 12/28: people who see no money open the CRM on a computer: no money boxes on the home page (they said "loading…" and then "—"), and an
// Assistant PM without a PM is told what is missing instead of "Nothing on the schedule". A PM keeps the boxes. Made-up people and jobs only.
import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), build = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(HERE, 'lib', 'wN', 'harness_demo.mjs')).href), { sleep } = H;
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm'), day = new Date().toLocaleDateString('en-CA');
let pass = 0, fail = 0; const ok = (c, w, x) => { c ? pass++ : fail++; console.log((c ? '  ok ' : '  FAIL ') + w + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 500))); };
const BOX = /collected \(cash in\)|billed \(invoices sent\)|contracted|backlog \(unbilled\)|pending pay/i;
for (const [role, more, boxes, say] of [['Project Manager', {}, true, /Cabinet delivery/], ['Superintendent', {}, false, null], ['Field Technician', {}, false, null], ['Assistant PM', {}, false, /No PM is picked for you yet/], ['Assistant PM', { assistsPm: 'Boss Demo' }, false, /Cabinet delivery/]]) {
  const boss = role === 'Project Manager' ? 'Demo PM' : 'Boss Demo';
  H.resetCloud(); H.cset('users', [{ id: 'u5', name: 'Demo PM', email: PM, role, active: true, payType: 'salary', ...more }, { id: 'u6', name: 'Boss Demo', email: 'boss@example.test', role: 'Project Manager', active: true, payType: 'salary' }]);
  H.cset('projects', [{ id: 'P1', autoPO: 'R1', po: 'R1', name: 'Sample Kitchen', client: 'Kim Sample', address: '21 Sample Rd, Memphis, TN', pm: boss, status: 'active', contract: 1000 }]);
  for (const k of ['customers', 'leads', 'estimates', 'dailyLogs', 'cos', 'invs', 'expenses', 'punch', 'projectDocs', 'timesheets']) H.cset(k, []);
  H.cset('schedule', [{ id: 'S1', pid: 'P1', date: day, title: 'Cabinet delivery', type: 'delivery', assignee: 'Boss Demo', time: '09:00' }]);
  const A = await H.computer(role, { build, mobile: false }); await H.signIn(A, PM, 30000); await H.waitFor(A, () => (window._crm && window._crm.projects || []).length === 1 && /my dashboard|welcome, /i.test(document.body.innerText), null, 30000);
  const n = role + (more.assistsPm ? ' with a PM' : ''); let flash = ''; for (let i = 0; i < 10; i++) { const t = await A.page().evaluate(() => (document.querySelector('main') || document.body).innerText); if (!boxes && /collected \(cash in\)/i.test(t)) flash = i * 0.5 + ' s'; await sleep(500); }
  const t = await A.page().evaluate(() => (document.querySelector('main') || document.body).innerText); ok(BOX.test(t) === boxes, n + (boxes ? ': the money boxes are there' : ': no money boxes on the home page'), t.slice(0, 260)); if (!boxes) ok(!flash, n + ': not for a moment either', flash);
  if (say) ok(say.test(t), n + ': the schedule card says ' + say.source, t.slice(0, 700)); await A.ctx.close();
}
console.log(`DASHQUIET: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
