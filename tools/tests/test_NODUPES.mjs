// test_NODUPES.mjs <build-dir> [shots-dir] — patch NODUPES on the CRM page (owner 12/17: "We should never have jobs post twice, never duplicates").
// Offline. Made-up jobs, invoices, charges and files; the page's own list-setter layer (index.html __gcSafeSetter) and ✅ Approvals card are
// taken from index.html; /dupes-core.js + /nodupes.js load as on the page; the server is a local fake that records what it was sent.
//   P1 the patch: idempotent, the scripts, the setter hook, the merge op, the card buttons, the office list
//   P2 the same invoice entered twice → one invoice (a note says so); a payment made for the dropped copy points at the kept invoice
//   P3 the same card charge imported twice (CSV twice, and e-mailed) → the job P&L counts it once
//   P4 the same document uploaded twice → one
//   P5 same name and address but a different amount → both kept + ONE "Possible duplicate" card sent to ✅ Approvals (no merge)
//   P6 an approved / automatic merge (op dup_merge): the older kept, notes never lost, the other archived, links repointed
//   P7 the ✅ Approvals card "Possible duplicate …" with 🔗 Merge / ✋ Not a duplicate — desktop 1440 + phone 390 screenshots, no sideways
//      scroll, no navy, no alert / confirm / prompt, no page errors
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.argv[3] || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/nodupes';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

/* ══ P1 ══ */
console.log('P1 the patch');
const IDX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(IDX.includes('<script src="dupes-core.js"></script>') && IDX.includes('<script src="nodupes.js"></script>') && IDX.indexOf('src="nodupes.js"') > IDX.indexOf('src="dupjob.js"'), 'P1a the scripts load after the one-job-per-customer guard');
ok(IDX.includes("var N = typeof window.__gcNoDupes === 'function' ? window.__gcNoDupes : null;") && IDX.includes("if (a.op === 'dup_merge') return W._gcNoDupes ? W._gcNoDupes.applyMerge(a) : null;") && IDX.includes("if (a.op === 'dup_merge') probe ="), 'P1b every list write goes through the duplicate guard; approved merges are applied');
ok(IDX.includes("x.kind === 'dup_review' ? '🔗 Merge'") && IDX.includes("x.kind === 'dup_review' ? '✋ Not a duplicate'") && IDX.includes('"clockout_review","dup_review"]'), 'P1c the card buttons; the office may decide it');
const tmpD = fs.mkdtempSync('/tmp/nd-'), ti = path.join(tmpD, 'i.html'); fs.writeFileSync(ti, IDX);
const again = execFileSync('python3', [path.join(build, 'tools/patch_NODUPES.py'), ti]).toString().trim(); fs.rmSync(tmpD, { recursive: true });
ok(again === 'already patched', 'P1d the patch is idempotent', again);

/* the page pieces taken from index.html */
const i0 = IDX.indexOf('window.__gcSafeSetter = function(name, raw){'), sa = IDX.lastIndexOf('<script', i0), sb = IDX.indexOf('</script>', i0);
const SAFE = IDX.slice(IDX.indexOf('>', sa) + 1, sb);
const kd = IDX.indexOf('KIND.dup_review'), ka = IDX.lastIndexOf('var KIND = {', kd), kb = IDX.indexOf('\nfunction act(', kd);
const CARD = IDX.slice(ka, kb);
ok(SAFE.length > 1000 && CARD.includes('function card(x)'), 'P1e the setter layer and the ✅ Approvals card are found in index.html');

let chromium; try { ({ chromium } = require(process.env.PLAYWRIGHT_DIR || 'playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const T = d => '2026-' + d + 'T15:00:00.000Z';
const DATA = {
  projects: [{ id: 'J1', name: 'Kitchen remodel', client: 'Dana Whitfield', address: '88 Elm Ave, Memphis, TN 38117', status: 'active', contract: 30000, autoPO: 'K201', createdAt: T('11-01') }],
  invoices: [{ id: 'I1', type: 'client', pid: 'J1', invNum: '1042', amt: 2500, date: '2026-12-01', status: 'sent', notes: 'Deposit invoice.', createdAt: T('12-01') },
    { id: 'I5', type: 'client', pid: 'J1', invNum: '1050', amt: 900, date: '2026-12-08', status: 'sent', notes: 'Change order 1.', createdAt: T('12-08'), updatedAt: T('12-08') },
    { id: 'I6', type: 'client', pid: 'J1', invNum: '1050', amt: 900, date: '2026-12-08', status: 'sent', notes: 'Change order 1 — copy from the import.', poRef: 'CO-1', createdAt: T('12-09'), updatedAt: T('12-09') }],
  expenses: [{ id: 'X1', pid: 'J1', date: '2026-12-02', amt: 412.37, vendor: 'Home Depot #6831', card: '4417', memo: 'Lumber for deck', source: 'card csv import', status: 'approved', createdAt: T('12-03') }],
  schedule: [], leads: [], projectDocs: [{ id: 'D1', pid: 'J1', name: 'contract.pdf', sha256: 'ab12cd34', size: 51200, uploadedAt: T('12-02') }],
  projectPayments: [{ id: 'PY6', pid: 'J1', invoiceId: 'I6', amt: 900, date: '2026-12-10' }], customers: [], changeOrders: []
};
const SENT = [];
const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;font:14px Inter,system-ui,sans-serif;background:#f5f6f8;color:#0f172a}#app{max-width:760px;margin:0 auto;padding:16px}h2{margin:0 0 12px;font-size:18px}
.tabs{display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap}.tab{padding:8px 12px;border-radius:999px;background:#fff;border:1px solid #e2e8f0;font-weight:700;font-size:13px}.tab.on{background:#16a34a;color:#fff;border-color:#16a34a}</style></head>
<body><div id="app"><h2>✅ Approvals</h2><div class="tabs"><span class="tab on">For you (1)</span><span class="tab">👷 PM approvals</span><span class="tab">↩ Sent back</span></div><div id="cards"></div></div>
<script>['alert','confirm','prompt'].forEach(function(k){ window[k] = function(){ window.__popup = k; return false; }; });
window.__SENT = [];
window.fetch = function(url, o){ try { window.__SENT.push({ url: String(url), body: JSON.parse((o && o.body) || '{}') }); } catch (e) {} return Promise.resolve({ ok: true, status: 200, json: function(){ return Promise.resolve({ ok: true, queued: 1 }); }, text: function(){ return Promise.resolve('{"ok":true}'); } }); };
window._crm = ${JSON.stringify(DATA)};
window._gcMeNow = { name: 'Office Sample', role: 'Office Manager' };
window.__toasts = []; window._gcToast = function(t){ window.__toasts.push(t); };
</script>
<script>${SAFE}</script>
<script>
function mk(key){ return function(v){ var cur = window._crm[key] || []; window._crm[key] = typeof v === 'function' ? v(cur) : v; }; }
window._setInvoices = window.__gcSafeSetter('_setInvoices', mk('invoices'));
window._setExpenses = window.__gcSafeSetter('_setExpenses', mk('expenses'));
window._setProjects = window.__gcSafeSetter('_setProjects', mk('projects'));
window._setSchedule = window.__gcSafeSetter('_setSchedule', mk('schedule'));
window._setProjectDocs = window.__gcSafeSetter('_setProjectDocs', mk('projectDocs'));
window._setLeads = window.__gcSafeSetter('_setLeads', mk('leads'));
</script>
<script>${fs.readFileSync(path.join(build, 'dupes-core.js'), 'utf8')}</script>
<script>${fs.readFileSync(path.join(build, 'nodupes.js'), 'utf8')}</script>
<script>window._setPayments = mk('projectPayments'); window._gcSetCOs = mk('changeOrders'); window._setCustomers = mk('customers');</script>
<script>
(function(){
function s(v){ return v == null ? '' : String(v); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var busy = {}, kept = {}, notes = {};
function isAdmin(){ return false; }
function editedLine(){ return ''; }
window._gcApOfficeTakes = function(x){ return x.kind === 'dup_review'; };
${CARD}
window.__card = card; window.__notes = notes; window.__kept = kept;
})();
</script></body></html>`;
fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch();
const errs = [];
const CARDITEM = { id: 'appr_dup_x1', kind: 'dup_review', title: 'Possible duplicate job — same customer, address, differs in contract amount', jobName: '', channel: 'crm', step: 'admin', steps: ['admin'], pm: '',
  html: '', meta: { dup: { kind: 'job', aId: 'J1', bId: 'J9', aLine: 'Kitchen remodel · Dana Whitfield · 88 Elm Ave, Memphis, TN 38117 · $30,000.00 (J1)', bLine: 'Kitchen remodel · Whitfield, Dana · 88 Elm Avenue · $34,500.00 (J9)' } } };
async function page(width){
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.setContent(HTML, { waitUntil: 'load' }); await pg.waitForTimeout(100);
  return { ctx, pg };
}
{
  const { ctx, pg } = await page(1440);
  /* ══ P2 ══ */
  console.log('P2 the same invoice twice');
  const r2 = await pg.evaluate(() => { const now = new Date().toISOString();
    window._setInvoices(function(l){ return l.concat([{ id: 'I9', type: 'client', pid: 'J1', invNum: '1042', amt: '2,500.00', date: '2026-12-01', status: 'draft', notes: 'Typed again from the paper copy.', createdAt: now }]); });
    window._setPayments(function(l){ return l.concat([{ id: 'PY9', pid: 'J1', invoiceId: 'I9', amt: 2500, date: '2026-12-11', createdAt: now }]); });
    return new Promise(r => setTimeout(() => r({ ids: window._crm.invoices.map(x => x.id), i1: window._crm.invoices.find(x => x.id === 'I1'), pay: window._crm.projectPayments.find(x => x.id === 'PY9'), toasts: window.__toasts.slice() }), 50)); });
  ok(r2.ids.filter(x => x === 'I1' || x === 'I9').join() === 'I1' && /Typed again/.test(r2.i1.notes) && /Deposit invoice/.test(r2.i1.notes) && r2.i1.mergedFrom[0].id === 'I9', 'P2a the same invoice entered twice → one invoice (the older one), both notes kept', r2.ids);
  ok(r2.pay && r2.pay.invoiceId === 'I1', 'P2b a payment made for the dropped copy points at the kept invoice', r2.pay);
  ok(r2.toasts.some(t => /Already in the CRM — this invoice was merged/.test(t)), 'P2c a short note says so (no pop-up)', r2.toasts);
  /* ══ P3 ══ */
  console.log('P3 the same card charge twice');
  const r3 = await pg.evaluate(() => { const now = new Date().toISOString(), base = window._crm.expenses[0];
    window._setExpenses(window._crm.expenses.concat([Object.assign({}, base, { id: 'X7', createdAt: now })]));                                 /* the CSV imported again */
    window._setExpenses(function(l){ return l.concat([Object.assign({}, base, { id: 'X8', memo: 'HOME DEPOT 6831 MEMPHIS TN', source: 'receipts@ e-mail', createdAt: now })]); });   /* and e-mailed */
    const job = window._crm.expenses.filter(x => x && x.pid === 'J1' && x.status !== 'denied' && !x.archived);
    return { n: window._crm.expenses.length, pnl: Math.round(job.reduce((a, x) => a + (parseFloat(x.amt) || 0), 0) * 100) / 100 }; });
  ok(r3.n === 1 && r3.pnl === 412.37, 'P3 the same charge imported twice and e-mailed → the job P&L counts it once ($412.37)', r3);
  /* ══ P4 ══ */
  console.log('P4 the same document twice');
  const r4 = await pg.evaluate(() => { window._setProjectDocs(function(l){ return l.concat([{ id: 'D2', pid: 'J1', name: 'contract (1).pdf', sha256: 'ab12cd34', size: 51200, uploadedAt: new Date().toISOString() }]); }); return window._crm.projectDocs.map(x => x.id); });
  ok(r4.join() === 'D1', 'P4 the same document uploaded twice → one', r4);
  /* ══ P5 ══ */
  console.log('P5 same name + address, another amount');
  const r5 = await pg.evaluate(() => { window.__SENT.length = 0; window._setProjects(function(l){ return l.concat([{ id: 'J9', name: 'Kitchen remodel', client: 'Whitfield, Dana', address: '88 Elm Avenue', status: 'bidding', contract: 34500, createdAt: new Date().toISOString() }]); });
    return new Promise(r => setTimeout(() => r({ ids: window._crm.projects.map(x => x.id), sent: window.__SENT.slice() }), 50)); });
  const q = (r5.sent[0] || {}).body || {};
  ok(r5.ids.join() === 'J1,J9', 'P5a both jobs kept (a person decides — no merge)', r5.ids);
  ok(r5.sent.length === 1 && q.op === 'queue' && q.kind === 'dup_review' && q.pairs.length === 1 && q.pairs[0].a.id === 'J1' && q.pairs[0].b.id === 'J9' && q.pairs[0].differs.includes('contract amount') && !JSON.stringify(q).includes('"notes"'), 'P5b ONE "Possible duplicate" card sent to ✅ Approvals (the short form of each record only)', q);
  const rx = await pg.evaluate(() => { window._gcSetProjectDocs ? 0 : 0; const l = window._crm.projectDocs || []; l.push({ id: 'DX1', pid: 'J1', name: 'Demo form.pdf', createdAt: '2026-12-01' }, { id: 'DX2', pid: 'J9', name: 'Demo form.pdf', createdAt: '2026-12-02' });
    return window._gcNoDupes.applyMerge({ op: 'dup_merge', data: { kind: 'document', listKey: 'projectDocs', keepId: 'DX1', dupId: 'DX2' } }); });
  ok(rx && rx.ok === false && /two different jobs/.test(rx.note), 'P5c the same file on two jobs is never merged off a job, even from an older approval', rx);
  /* ══ P6 ══ */
  console.log('P6 an approved merge');
  const r6 = await pg.evaluate(() => { const a = { id: 'apply_dupx_1', op: 'dup_merge', approvedBy: 'Duplicate guard — exact copy', data: { kind: 'invoice', listKey: 'invs', keepId: 'I5', dupId: 'I6', why: 'exact duplicate' } };
    const has = window._gcNoDupes.has(a), res = window._gcNoDupes.applyMerge(a), again = window._gcNoDupes.applyMerge(a);
    return new Promise(r => setTimeout(() => r({ has, res, again, I5: window._crm.invoices.find(x => x.id === 'I5'), I6: window._crm.invoices.find(x => x.id === 'I6'), pay: window._crm.projectPayments.find(x => x.id === 'PY6') }), 50)); });
  ok(r6.has && r6.res.ok && /merged I6 into I5/.test(r6.res.note) && r6.again.ok && /already/.test(r6.again.note), 'P6a the merge is applied once (asked again: already merged)', [r6.res, r6.again]);
  ok(/Change order 1\./.test(r6.I5.notes) && /copy from the import/.test(r6.I5.notes) && r6.I5.poRef === 'CO-1', 'P6b a merge never loses notes (and fills what the kept one lacked)', r6.I5);
  ok(r6.I6.archived && r6.I6.mergedInto === 'I5' && r6.I6.status === 'void' && !r6.I6.deleted, 'P6c the other is archived "merged into I5" — never deleted, never counted', r6.I6);
  ok(r6.pay.invoiceId === 'I5', 'P6d links are repointed after a merge (the payment → the kept invoice)', r6.pay);
  const r6b = await pg.evaluate(() => window._gcNoDupes.applyMerge({ op: 'dup_merge', data: { kind: 'invoice', listKey: 'invs', keepId: 'I1', dupId: 'I5' } }));
  ok(r6b && r6b.ok === false && /money differs/.test(r6b.note), 'P6e money records never merge when an amount differs', r6b);
  await ctx.close();
}
/* ══ P7 ══ */
console.log('P7 the card');
for (const width of [1440, 390]) {
  const tag = width > 800 ? 'desktop' : 'phone';
  const { ctx, pg } = await page(width);
  await pg.evaluate(it => { document.getElementById('cards').innerHTML = window.__card(it); }, CARDITEM);
  const t = await pg.evaluate(() => ({ text: document.querySelector('._ap2Card').innerText, yes: document.querySelector('._ap2Yes').textContent, no: document.querySelector('._ap2No').textContent,
    hs: document.documentElement.scrollWidth > window.innerWidth + 1, html: document.getElementById('cards').innerHTML }));
  ok(/Possible duplicate job — same customer, address, differs in contract amount/.test(t.text) && t.yes === '🔗 Merge' && t.no === '✋ Not a duplicate' && /nothing is sent/.test(t.text) && /archives the other/.test(t.text) && /1\. Kitchen remodel · Dana Whitfield/.test(t.text) && /2\. Kitchen remodel · Whitfield, Dana/.test(t.text), 'P7a ' + tag + ': "Possible duplicate — same …, differs in …" with 🔗 Merge / ✋ Not a duplicate', t.text);
  ok(!t.hs, 'P7b ' + tag + ': no sideways scroll');
  ok(!/#1e3a8a|#0f1d2f|#1e40af|navy/i.test(t.html), 'P7c ' + tag + ': no navy');
  await pg.screenshot({ path: path.join(SHOTS, tag + '_possible_duplicate_card.png') });
  if (tag === 'phone') {
    await pg.evaluate(it => { window.__notes[it.id] = '✓ Not a duplicate — remembered, never asked again'; window.__kept[it.id] = Date.now(); document.getElementById('cards').innerHTML = window.__card(it); }, CARDITEM);
    const done = await pg.evaluate(() => ({ note: document.querySelector('._ap2Note').textContent, hidden: getComputedStyle(document.querySelector('._ap2Yes').parentNode).display === 'none' }));
    ok(/Not a duplicate — remembered/.test(done.note) && done.hidden, 'P7d after ✋ Not a duplicate: "remembered, never asked again", off the list', done);
    await pg.screenshot({ path: path.join(SHOTS, 'phone_not_a_duplicate_done.png') });
  }
  ok(!(await pg.evaluate(() => window.__popup)), 'P7e ' + tag + ': no alert / confirm / prompt');
  await ctx.close();
}
await browser.close();
ok(!errs.length, 'P8 no page errors', errs.slice(0, 5));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
