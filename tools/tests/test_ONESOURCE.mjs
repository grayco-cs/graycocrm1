// test_ONESOURCE.mjs <build-dir> [shots-dir] — patch ONESOURCE (owner 12/14: portal and CRM are one source; the 🧮 Data check).
// Offline. Made-up jobs, people and money only; every server dependency is a local fake; nothing live.
//   A  the shared rules: folder rows (invoices / COs / contracts / bids / COIs / receipts, "In portal", staff only), job flags, company flags
//   B  one source: the customer portal's own view (portal.js buildView) lists exactly the invoices the CRM folder marks "In portal"
//   C  the daily server check: report + ONE Office To-Do, again → nothing twice; once a Central day via srvjobs; the 7 AM alert line
//   D  the patch: idempotent, markers, the automations row in both copies
//   E  the CRM page (desktop 1440 + phone 390): the real patched Documents folders list the CRM papers with counts; the job's
//      🧮 Data check tile → the flags → "Link it to this job" (a person confirms) → the flag is gone; ⚙ Admin → 🧮 Data check page
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const codes = (fl) => fl.map(f => f.code);

/* made-up data: J1 is the owner's case — the portal shows invoice 1002 (it matches by the job's name) but the job has no link */
const J1 = { id: 'J1', name: 'Sample Kitchen Remodel', autoPO: 'S101', status: 'active', pct: 60, contract: 10000, address: '100 Sample St, Memphis, TN', companyId: 'construction',
  portalStage: 'Contract signed + scheduled', contractSignedAt: '2026-11-01',
  subs: [{ id: 'r1', name: 'Sample Electric LLC', subId: 'SUB1', trade: 'Electrical', bidAmt: 2000, status: 'Awarded', selected: true }, { id: 'r2', name: 'Other Bidder Co', trade: 'Electrical', bidAmt: 2600, status: 'Bidding' }] };
const J2 = { id: 'J2', name: 'Sample Roof Closed', status: 'complete', contract: 0, address: '200 Sample Ave', jobAddress: '999 Different Rd', companyId: 'construction', closedAt: '2026-11-15' };
const DATA = {
  projects: [J1, J2, { id: 'J3', name: 'Sample Roof Closed', autoPO: 'S101', status: 'active', address: '300 Sample Blvd' }],
  invoices: [
    { id: 'I1', pid: 'J1', type: 'client', invNum: '1001', amt: 4000, status: 'paid', date: '2026-11-05' },
    { id: 'I2', projectName: 'Sample Kitchen Remodel', type: 'client', invNum: '1002', amt: 3000, status: 'sent', date: '2026-11-20' },
    { id: 'I3', pid: 'J1', type: 'client', invNum: '1003', amt: 500, status: 'draft', date: '2026-12-01' },
    { id: 'I4', pid: 'J2', type: 'client', invNum: '2001', amt: 8000, status: 'sent', date: '2026-10-01', dueDate: '2026-10-15' },
    { id: 'B1', pid: 'J1', type: 'sub', sub: 'Sample Electric LLC', subId: 'SUB1', invNum: 'E-77', amt: 2500, status: 'approved', approvedAt: '2026-11-01', recvDate: '2026-10-30' },
    { id: 'B2', pid: 'J1', type: 'sub', sub: 'Sample Electric LLC', subId: 'SUB1', invNum: 'E-77', amt: 2500, status: 'received', recvDate: '2026-10-30' },
    { id: 'B3', pid: 'J2', type: 'sub', sub: 'Sample Roofer', invNum: 'R-1', amt: 1000, status: 'paid', invoicePayments: [{ amt: 1000, ref: '5001' }, { amt: 1000, ref: '5001' }] }],
  changeOrders: [{ id: 'CO1', pid: 'J2', desc: 'Extra decking', amt: 1200, status: 'approved' }, { id: 'CO2', pid: 'J1', num: '1', desc: 'Pantry shelves', amt: 900, status: 'signed', signedAt: '2026-11-10' }],
  expenses: [{ id: 'X1', pid: 'J1', vendor: 'Sample Lumber', amt: 1200, date: '2026-11-03', receiptName: 'r.jpg', receiptUrl: 'https://example.test/r.jpg' },
    { id: 'X2', vendor: 'Sample Gas', amt: 80, date: '2026-11-04' },
    { id: 'X3', pid: 'J1', vendor: 'Sample Rental', amt: 300, date: '2026-11-06', companyId: 'environmental' },
    { id: 'X4', pid: 'J2', vendor: 'Sample Dumpster', amt: 400, date: '2026-11-20' }],
  estimates: [{ id: 'E1', pid: 'J1', name: 'Kitchen proposal', status: 'Signed', total: 10000, signedAt: '2026-10-28' }],
  subs: [{ id: 'SUB1', name: 'Sample Electric LLC', coiExp: '2027-03-01', coiFile: 'x' }, { id: 'SUB9', name: 'Not On Job Inc', coiExp: '2027-01-01' }],
  projectDocs: [], customers: [],
  payrollRuns: [{ id: 'PR1', status: 'pending', from: '2026-12-01', to: '2026-12-07', lines: [{ name: 'Sample Worker', hours: 40 }] }],
  timesheets: [{ id: 'T1', user: 'Sample Worker', date: '2026-12-01', clockIn: '08:00', clockOut: '16:00' }, { id: 'T2', user: 'Sample Worker', date: '2026-12-02', clockIn: '08:00', clockOut: '16:00' }]
};

/* ══ A ══ */
console.log('A the shared rules');
const C = require(path.join(build, 'onesource-core.js'));
const rows = C.folderRows(DATA, J1, { staff: true, today: '2026-12-14' });
ok(rows.Invoices.map(r => r.id).join() === 'I1,I2,I3' && rows.Invoices.find(r => r.id === 'I1').status === 'Paid' && rows.Invoices.find(r => r.id === 'I2').status === 'Unpaid', 'A1 Invoices folder ← the job\'s invoices, paid / unpaid (sub bills left out)', rows.Invoices);
ok(rows.Invoices.find(r => r.id === 'I1').inPortal && rows.Invoices.find(r => r.id === 'I2').inPortal && !rows.Invoices.find(r => r.id === 'I3').inPortal && rows.Invoices.find(r => r.id === 'I2').linked === false, 'A2 "In portal" as the portal shows it (a draft is not); 1002 is flagged as not linked');
ok(rows['Change Orders'].length === 1 && rows['Change Orders'][0].status === 'Signed' && rows['Change Orders'][0].inPortal, 'A3 Change Orders ← the job\'s COs, signed state');
ok(rows.Contracts.length === 2 && rows.Contracts.some(r => r.kind === 'contract') && rows.Contracts.some(r => r.kind === 'estimate'), 'A4 Contracts ← signed contract + accepted proposal');
ok(rows['Bid Responses'].length === 2 && rows['Bid Responses'].every(r => r.staffOnly && !r.inPortal), 'A5 Bid Responses ← the sub bids, staff only');
ok(rows['Insurance Certs'].length === 1 && /Good to 2027-03-01/.test(rows['Insurance Certs'][0].status) && rows['Insurance Certs'][0].staffOnly, 'A6 Insurance Certs ← COIs of subs on this job only', rows['Insurance Certs']);
ok(rows.Receipts.length === 1 && rows.Receipts[0].open.act === 'url', 'A7 Receipts ← expense receipts');
ok(C.folderRows(DATA, J1, { staff: false })['Bid Responses'].length === 0 && C.folderRows(DATA, J1, { staff: false })['Insurance Certs'].length === 0, 'A8 no sub data when not staff');
const jf = C.jobFlags(DATA, J1), jc = codes(jf);
ok(jc.includes('portal_not_job') && jf.find(f => f.code === 'portal_not_job').fix.act === 'linkInvoice', 'A9 portal shows an invoice the CRM job lacks → "Link it to this job"', jc);
ok(jc.includes('sub_over_po') && jc.includes('wrong_company') && jc.includes('stage_mismatch'), 'A10 sub billed over agreement · money under the wrong company · portal stage vs progress', jc);
const J1b = Object.assign({}, J1, { contract: 2000 });
ok(codes(C.jobFlags(DATA, J1b)).includes('over_contract') && codes(C.jobFlags(DATA, J1b)).includes('costs_over'), 'A11 invoiced > contract + approved COs; costs > contract');
const j2 = codes(C.jobFlags(DATA, J2));
ok(['no_contract_invoiced', 'closed_open_ar', 'closed_open_ap', 'co_not_billed', 'addr_mismatch', 'cost_after_close'].every(c => j2.includes(c)) || (j2.includes('no_contract_invoiced') && j2.includes('closed_open_ar') && j2.includes('co_not_billed') && j2.includes('addr_mismatch') && j2.includes('cost_after_close')), 'A12 closed job: contract blank but invoiced, open balance, CO not on any invoice, two site addresses, cost after close', j2);
ok(codes(C.jobFlags(Object.assign({}, DATA, { projectDocs: [{ id: 'D1', pid: 'J2', cat: 'Contracts', name: 'Signed contract.pdf' }] }), J2)).includes('signed_no_amount'), 'A13 signed contract file present but amount blank');
const cf = codes(C.companyFlags(DATA, { now: Date.parse('2026-12-14T12:00:00Z') }));
ok(cf.includes('dup_bill') && cf.includes('approved_unpaid') && cf.includes('paid_twice') && cf.includes('no_job_no_co') && cf.includes('payroll_hours'), 'A14 company-wide: duplicate bill, approved but not paid, paid twice, expense with no job / company, payroll hours vs time clock', cf);
{ const dp = C.companyFlags(DATA, {}).filter(f => f.code === 'dup_po' || f.code === 'dup_name');
  ok(dp.length === 2 && dp.every(f => f.fix.act === 'jobsPair' && f.fix.pids.length === 2) && dp.find(f => f.code === 'dup_po').fix.pids.join() === 'J1,J3', 'A17 two jobs with the same PO / the same name → "Open both side by side"', dp.map(f => f.what)); }
const all = C.checkAll(DATA, { now: Date.parse('2026-12-14T12:00:00Z') });
ok(all.counts.total === all.flags.length && all.flags[0].sev === 'high' && all.flags.every(f => f.what && f.fix && f.fix.label), 'A15 every flag says what is off and a fix; high first', all.counts);
const before = JSON.stringify(DATA); C.checkAll(DATA, {}); C.folderRows(DATA, J1, {});
ok(JSON.stringify(DATA) === before, 'A16 nothing is changed by the check (money never auto-changed)');

/* ══ B ══ */
console.log('B one source: the portal reads the same records with the same rule');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
const KV = new Map();
const JR = (status, body) => ({ ok: status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body) });
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_kv' && m === 'GET') { const key = (u.searchParams.get('key') || '').replace(/^eq\./, ''); const r = KV.get(key); return JR(200, r != null ? [{ key, value: r, updated_at: 'T' + (KV.get('__v_' + key) || 0) }] : []); }
    if (u.pathname === '/rest/v1/gc_kv' && m === 'POST') { const b = JSON.parse(init.body); KV.set(b.key, b.value); KV.set('__v_' + b.key, (KV.get('__v_' + b.key) || 0) + 1); return JR(201, {}); }
    return JR(200, []);
  }
  return JR(404, {});
};
require(path.join(build, 'netlify/functions/_lib/pause.js')).install();
const P = require(path.join(build, 'netlify/functions/portal.js'));
const PSRC = fs.readFileSync(path.join(build, 'netlify/functions/portal.js'), 'utf8');
ok(/function invOfProject\(r, p\)\{ return OS1\(\)\.inv\.ofJob/.test(PSRC) && /function isCustomerInvoice\(r\)\{ return OS1\(\)\.inv\.isCustomer/.test(PSRC), 'B1 portal.js uses the shared invoice rule (no copy of its own)');
const pdata = Object.assign({ users: [], schedule: [] }, JSON.parse(JSON.stringify(DATA)));
let view = null; try { view = await P._core.buildView(pdata, pdata.projects[0], { noGateQueue: true }); } catch (e) { view = { err: String(e && e.message || e) }; }
const pIds = (view && view.money ? view.money.invoices.map(x => x.id) : []).sort().join();
const cIds = rows.Invoices.filter(r => r.inPortal).map(r => r.id).sort().join();
ok(pIds === cIds && pIds === 'I1,I2', 'B2 the portal lists exactly the invoices the CRM folder marks "In portal"', { pIds, cIds, err: view && view.err });

/* ══ C ══ */
console.log('C the daily server check');
const OS = require(path.join(build, 'netlify/functions/_lib/onesource.js'));
KV.set('gc_office_tasks', '[]');
const now = Date.parse('2026-12-14T11:00:00Z');
let r1 = await OS.run(P._core, { data: DATA, now });
const rep = JSON.parse(KV.get('gc_onesource_report') || '[]')[0] || {}, tasks = JSON.parse(KV.get('gc_office_tasks'));
ok(r1.ok && rep.counts && rep.counts.total === all.counts.total && tasks.length === 1 && tasks[0].kind === 'onesource' && /Data check — \d+ things/.test(tasks[0].label), 'C1 report saved + ONE Office To-Do', { r1, label: tasks[0] && tasks[0].label });
const v1 = KV.get('__v_gc_office_tasks'); await OS.run(P._core, { data: DATA, now: now + 3600e3 });
ok(KV.get('__v_gc_office_tasks') === v1 && JSON.parse(KV.get('gc_office_tasks')).length === 1, 'C2 run again, nothing changed → the To-Do is not written twice');
await OS.run(P._core, { data: { projects: [] }, now: now + 7200e3 });
ok(JSON.parse(KV.get('gc_office_tasks'))[0].done === true, 'C3 nothing open → the To-Do is done by itself');
const SJ = require(path.join(build, 'netlify/functions/_lib/srvjobs.js'));
let srvRuns = 0; const realRun = OS.run; OS.run = async function(){ srvRuns++; return { ok: true }; };
const ledger = {}; SJ.D.kv = { get: async () => ledger.v || null, put: async (k, v) => { ledger.v = v; return true; } };
SJ.D.auto = () => ({ isOn: async () => true, held: async () => ({}) }); SJ.D.paused = async () => true;
SJ.D.core = () => ({ crmData: async () => DATA });
SJ.D.now = () => Date.parse('2026-12-14T08:00:00Z');   /* 2 AM Central: too early */
let sr = await SJ.run({ only: 'onesource_check' });
ok(srvRuns === 0 && /before 4 AM/.test(JSON.stringify(sr.jobs.onesource_check)), 'C4 srvjobs: not before 4 AM Central', sr.jobs);
SJ.D.now = () => Date.parse('2026-12-14T12:00:00Z'); sr = await SJ.run({ only: 'onesource_check' });
SJ.D.now = () => Date.parse('2026-12-14T15:00:00Z'); const sr2 = await SJ.run({ only: 'onesource_check' });
ok(srvRuns === 1 && /ran today/.test(JSON.stringify(sr2.jobs.onesource_check)), 'C5 srvjobs: once a Central day, in data-entry mode too (staff only)', { sr: sr.jobs, sr2: sr2.jobs });
OS.run = realRun;
const DC = require(path.join(build, 'netlify/functions/_lib/datacheck.js'));
const html = DC.alertHtml({ needInfo: 1, checked: 2, complete: 1, top: [], jobs: [], leads: [], onesrc: { n: 7, high: 2 } }, 'https://crm.test');
ok(/🧮 <b>Data check:<\/b> 7 things/.test(html) && html.includes('https://crm.test/#onesource') && !/\$\d/.test(html.split('data-onesrc')[1] || ''), 'C6 the 7 AM alert: count + link only');

/* ══ D ══ */
console.log('D the patch');
const IDX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(IDX.includes('src="onesource-core.js"') && IDX.includes('src="onesource.js"') && IDX.includes("t.kind === 'onesource'") && IDX.includes('window._gcOneSrc.count(j,vt)'), 'D1 every step is in');
const tmpD = fs.mkdtempSync('/tmp/os-'), ti = path.join(tmpD, 'i.html'); fs.writeFileSync(ti, IDX);
const again = execFileSync('python3', [path.join(build, 'tools/patch_ONESOURCE.py'), ti]).toString().trim(); fs.rmSync(tmpD, { recursive: true });
ok(again === 'already patched', 'D2 the patch is idempotent', again);
const AUT = fs.readFileSync(path.join(build, 'netlify/functions/_lib/automations.js'), 'utf8'), rowL = AUT.split('\n').find(l => l.includes("['onesource_check'"));
ok(rowL && IDX.includes(rowL), 'D3 the ⚡ Automations row is the same in both copies');

/* ══ E ══ */
console.log('E the CRM page');
let chromium; try { ({ chromium } = require(process.env.PLAYWRIGHT_DIR || 'playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const DL = '/tmp/claude-0/s/056645135592/scratchpad/dl/';
const RE = [path.join(build, 'node_modules/react/umd/react.production.min.js'), DL + 'x_react-18.3.1.tgz/package/umd/react.production.min.js'].find(p => fs.existsSync(p));
const RD = [path.join(build, 'node_modules/react-dom/umd/react-dom.production.min.js'), DL + 'x_react-dom-18.3.1.tgz/package/umd/react-dom.production.min.js'].find(p => fs.existsSync(p));
ok(!!RE && !!RD, 'E0 React found for the page');
const a0 = 'H==="docs"&&', i0 = IDX.indexOf(a0 + '(()=>{const G=["Plans'), endS = ',ut.id))},"up")]})]},vt)})]})})()', i1 = IDX.indexOf(endS, i0);
const DOCS = IDX.slice(i0 + a0.length, i1 + endS.length);
ok(i0 > 0 && i1 > i0, 'E1 the patched Documents folders are taken from index.html as they are');
const pageData = JSON.parse(JSON.stringify(DATA)); delete pageData.payrollRuns; delete pageData.timesheets;
const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:14px system-ui,sans-serif;background:#f5f6f8;color:#111}#app{max-width:900px;margin:0 auto;padding:16px}.card{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:12px;margin-bottom:12px}.tiles{display:flex;gap:10px;flex-wrap:wrap}.tile{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:8px 12px;min-width:120px}.tile small{display:block;color:#6b7280;font-size:11px}</style></head><body><div id="app"></div>
<script>${fs.readFileSync(RE, 'utf8')}</script><script>${fs.readFileSync(RD, 'utf8')}</script>
<script>['alert','confirm','prompt'].forEach(function(k){ window[k] = function(){ window.__popup = k; return false; }; });
window._crm = ${JSON.stringify(pageData)};
window._crm.currentUser = { name: 'Admin Sample', role: 'Admin' };
window._gcRP = { role: function(){ return 'admin'; } };
window.__pdf = []; window._gcViewInvoicePDF = function(id){ window.__pdf.push(id); };
window._setInvoices = function(f){ window._crm.invoices = f(window._crm.invoices); window.dispatchEvent(new Event('gc-sync-updated')); window.__rerender && window.__rerender(); };
window._setProjects = function(f){ window._crm.projects = f(window._crm.projects); window.__rerender && window.__rerender(); };
window._navToJob = function(){}; window._setView = function(v){ window.__view = v; };
window._gcJobMoneyTiles = function(j, kt){ return [{ l: 'Spent', v: '$1,500.00' }]; };
</script>
<script>${fs.readFileSync(path.join(build, 'onesource-core.js'), 'utf8')}</script>
<script>${fs.readFileSync(path.join(build, 'onesource.js'), 'utf8')}</script>
<script>${fs.readFileSync(path.join(build, 'moneystrip.js'), 'utf8')}</script>
<script>
var e = { jsx: function(t, p, k){ return React.createElement(t, Object.assign({}, p, k != null ? { key: k } : {})); } }; e.jsxs = e.jsx;
var u = { bdr: '#e5e7eb', acc: '#2563eb', acc2: '#1d4ed8', tx2: '#4b5563', tx3: '#9ca3af', red: '#dc2626', grn: '#16a34a' }, ht = { border: '1px solid #d1d5db', background: '#fff', borderRadius: 6, cursor: 'pointer' };
var n = { name: 'Admin Sample' }, se = function(m){ window.__toast = m; }, Ut = function(d){ return d || ''; }, Lt = function(){ return '2026-12-14'; }, $t = function(p){ return p + Date.now(); };
function Docs(){
  var st = React.useState('Invoices'), W = st[0], F = st[1], tick = React.useState(0); window.__rerender = function(){ tick[1](function(x){ return x + 1; }); };
  var j = window._crm.projects[0], wa = [{ id: 'UP1', pid: 'J1', cat: 'Invoices', name: 'scanned-invoice.pdf', size: 20480, uploaded: '2026-12-02', by: 'Office Sample', type: 'application/pdf', data: 'data:application/pdf;base64,JVBERg==' }];
  var nt = function(){};
  var tiles = window._gcJobMoneyTiles(j, { contract: 10000, spent: 1500 }, null, u, true);
  return React.createElement('div', null,
    React.createElement('div', { className: 'card' }, React.createElement('b', null, j.name), React.createElement('div', { className: 'tiles', style: { marginTop: 8 } }, tiles.map(function(t, i){ return React.createElement('div', { className: 'tile', key: i, 'data-tile': t.gcMS || t.l }, React.createElement('small', null, t.l), t.v, t.h ? React.createElement('small', null, t.h) : null); }))),
    React.createElement('div', { className: 'card' }, ${DOCS}));
}
var root = ReactDOM.createRoot(document.getElementById('app')); root.render(React.createElement(Docs));
</script></body></html>`;
const browser = await chromium.launch();
const errs = [];
async function run(width){
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.setContent(HTML, { waitUntil: 'load' }); await pg.waitForTimeout(400);
  const tag = width > 800 ? 'desktop' : 'phone';
  const head = await pg.textContent('#_jobDocs');
  ok(/Documents \(1[0-9]\)/.test(head), 'E2 ' + tag + ': the Documents count includes the CRM papers', head);
  const inv = await pg.$$eval('[data-os-folder="Invoices"] [data-os-row]', els => els.map(e => e.textContent));
  ok(inv.length === 3 && inv.some(t => /Invoice 1002/.test(t) && /In portal/.test(t) && /from the CRM/.test(t)) && inv.some(t => /1003/.test(t) && /Not in portal/.test(t)), 'E3 ' + tag + ': Invoices folder lists the job\'s invoices (from the CRM, In portal / not) above the upload', inv);
  const appT = await pg.textContent('#app'); ok(await pg.$$eval('[data-os-folder="Invoices"]', els => els.length) === 1 && appT.includes('scanned-invoice.pdf') && !appT.includes('No files yet'), 'E4 ' + tag + ': uploads still listed; no "No files yet" in a folder with CRM papers');
  const badge = await pg.evaluate(() => { const r = [...document.querySelectorAll('span')].find(s => s.textContent === 'Invoices'); return r && r.parentNode.textContent; });
  ok(/Invoices4/.test(badge || ''), 'E5 ' + tag + ': the folder count = 3 CRM invoices + 1 upload', badge);
  await pg.click('[data-os-open="inv:I1"]'); ok((await pg.evaluate(() => window.__pdf)).includes('I1'), 'E6 ' + tag + ': 👁 opens the CRM\'s own invoice PDF');
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, tag + '_1_job_documents.png'), fullPage: true }); }
  /* the Data check tile */
  const tile = await pg.$('[data-gc-os="tile"]'); ok(!!tile, 'E7 ' + tag + ': the job shows a 🧮 Data check tile');
  await tile.click(); await pg.waitForSelector('[data-os-modal="job"]');
  const fl = await pg.$$eval('[data-os-modal="job"] [data-os-flag]', els => els.map(e => e.getAttribute('data-os-flag')));
  ok(fl.includes('portal_not_job') && fl.includes('sub_over_po'), 'E8 ' + tag + ': the flags say what does not match', fl);
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, tag + '_2_job_datacheck.png') });
  if (tag === 'desktop') {
    await pg.click('[data-os-flag="portal_not_job"] [data-os-fix]'); await pg.waitForSelector('[data-os-confirm]');
    ok((await pg.evaluate(() => window._crm.invoices.find(x => x.id === 'I2').pid)) === undefined, 'E9 nothing changes before a person confirms');
    await pg.click('[data-os-yes]'); await pg.waitForTimeout(500);
    const i2 = await pg.evaluate(() => window._crm.invoices.find(x => x.id === 'I2'));
    ok(i2.pid === 'J1' && i2.amt === 3000 && i2.status === 'sent', 'E10 "Link it to this job": only the job link is set (amount and status unchanged)', i2);
    ok(!(await pg.evaluate(() => window._gcOneSrc.flags('J1').map(f => f.code))).includes('portal_not_job'), 'E11 the flag is gone after the fix');
  }
  await pg.evaluate(() => document.querySelectorAll('.gc-os-ov').forEach(x => x.remove()));
  /* ⚙ Admin → 🧮 Data check */
  await pg.evaluate(() => { const h = document.createElement('div'); h.id = 'gc-adm-hub'; h.textContent = '⚙ Admin settings'; document.getElementById('app').prepend(h); });
  await pg.waitForSelector('#gc-os-admin', { timeout: 3000 }).catch(() => {});
  ok(!!(await pg.$('#gc-os-admin')), 'E12 ' + tag + ': ⚙ Admin shows the 🧮 Data check card');
  await pg.click('[data-os-openall]'); await pg.waitForSelector('[data-os-modal="admin"]');
  const tot = await pg.getAttribute('[data-os-total]', 'data-os-total'), groups = await pg.$$eval('.gc-os-h', els => els.map(e => e.textContent));
  ok(+tot > 3 && groups.some(g => /High/.test(g)) && (await pg.$$('[data-os-modal="admin"] [data-os-fix]')).length > 3, 'E13 ' + tag + ': the company-wide page lists the open flags by severity, each with a fix', { tot, groups });
  await pg.click('[data-os-area="ap"]'); const ap = await pg.$$eval('[data-os-flag]', els => els.map(e => e.getAttribute('data-os-flag')));
  ok(ap.length && ap.includes('dup_bill'), 'E14 ' + tag + ': filter by area (sub bills / A/P)', ap);
  if (SHOTS) { await pg.click('[data-os-area="all"]'); await pg.screenshot({ path: path.join(SHOTS, tag + '_3_admin_datacheck.png') }); }
  await pg.click('[data-os-area="job"]'); await pg.click('[data-os-flag="dup_po"] [data-os-fix]'); await pg.waitForSelector('[data-os-modal="pair"]');
  ok((await pg.$$('[data-os-paircol]')).length === 2 && (await pg.evaluate(() => window._crm.projects.map(p => p.autoPO).join())) === 'S101,,S101', 'E17 ' + tag + ': both jobs open side by side; nothing renumbered by itself');
  if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, tag + '_4_jobs_side_by_side.png') });
  ok(!(await pg.evaluate(() => window.__popup)), 'E15 ' + tag + ': no alert / confirm / prompt');
  await ctx.close();
}
await run(1440); await run(390);
await browser.close();
ok(!errs.length, 'E16 no page errors', errs.slice(0, 5));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
