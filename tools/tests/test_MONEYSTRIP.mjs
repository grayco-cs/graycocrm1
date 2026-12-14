// test_MONEYSTRIP.mjs <build-dir> [shots-dir] — patch MONEYSTRIP (owner 12/14: the job's money strip reads right).
// Offline. Made-up jobs, subs and money only; every server dependency is a local fake; nothing live.
//   A  pure rules: contract source (signed contract / accepted estimate / typed), profit, invoiced so far (paid + unpaid only)
//   B  the patch: markers, idempotent (index.html + portal.html)
//   C  the CRM job strip in a browser (desktop 1440 + phone 390): Contract first, "⏳ Costs waiting for approval" + sub-line,
//      tap → each row with Approve / Deny / Open (the existing actions), the inbox link shows only this job,
//      "needs contract amount", Add contract amount with "Use invoiced so far" / "Use accepted estimate" — a person confirms;
//      after saving, Contract / Profit / Margin read the saved value; a PM of another job sees no Approve / Deny
//   D  the customer portal's "Contract & payments": "from N invoices" + tap to list; no staff-only numbers, no buttons to set money
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

/* ══ A ══ */
console.log('A pure rules');
const MS = require(path.join(build, 'moneystrip.js'));
ok(MS.sourceOf({ contract: 5, contractTypedAt: '2026-12-01T00:00:00Z' }) === 'typed' && MS.sourceOf({ contract: 5, contractFrom: { kind: 'doc', file: 'x.pdf', at: '2026-12-01' } }) === 'signed contract'
  && MS.sourceOf({ contract: 5, contractFrom: { kind: 'estimate', estId: 'E1', at: '2026-12-01' } }) === 'accepted estimate' && MS.sourceOf({ contract: 5, contractSignedAt: '2026-11-01' }) === 'signed contract', 'A1 where the contract came from');
let c = MS.contractOf({ contract: 0 }, 0, 0, { kind: 'signed', amount: 18000 });
ok(c.amount === 18000 && c.src === 'accepted estimate', 'A2 no contract typed + a signed estimate → the accepted estimate', c);
c = MS.contractOf({ contract: 0 }, 0, 0, { kind: 'estimate', amount: 18000 });
ok(c.amount === 0, 'A3 an unsigned estimate is NOT the contract (no invented price)', c);
c = MS.contractOf({ contract: 20000, contractTypedAt: '2026-12-01' }, 21500, 1500, null);
ok(c.amount === 21500 && c.src === 'typed' && c.cos === 1500, 'A4 the page\'s contract + COs, typed', c);
ok(JSON.stringify(MS.profitOf(20000, 15000)) === '{"profit":5000,"margin":25}' && MS.profitOf(0, 10) === null, 'A5 profit / margin; none without a contract');
const iv = MS.invoicedOf('J1', [{ id: 'I1', pid: 'J1', type: 'client', amt: 6000, status: 'paid' }, { id: 'I2', pid: 'J1', amt: 4500, status: 'sent' }, { id: 'I3', pid: 'J1', type: 'sub', amt: 999 },
  { id: 'I4', pid: 'J1', amt: 50, status: 'void' }, { id: 'I5', pid: 'J1', amt: 70, status: 'draft' }, { id: 'I6', pid: 'J2', amt: 80 }, { id: 'I2', pid: 'J1', amt: 4500 }]);
ok(iv.total === 10500 && iv.n === 2, 'A6 invoiced so far = paid + unpaid customer invoices of this job (no sub bills, void, drafts, other jobs, doubles)', iv);

/* ══ B ══ */
console.log('B the patch');
const IDX = fs.readFileSync(path.join(build, 'index.html'), 'utf8'), POR = fs.readFileSync(path.join(build, 'portal.html'), 'utf8');
ok(IDX.includes('src="moneystrip.js"') && ['MONEYSTRIP-P1', 'MONEYSTRIP-P2', 'MONEYSTRIP-P3'].every(m => POR.includes(m)), 'B1 every step is in');
const tmpD = fs.mkdtempSync('/tmp/ms-'), ti = path.join(tmpD, 'i.html'), tp = path.join(tmpD, 'p.html'); fs.writeFileSync(ti, IDX); fs.writeFileSync(tp, POR);
const again = execFileSync('python3', [path.join(build, 'tools/patch_MONEYSTRIP.py'), ti, tp]).toString().trim(); fs.rmSync(tmpD, { recursive: true });
ok(again === 'already patched', 'B2 the patch is idempotent', again);

/* ══ C ══ */
console.log('C the CRM job strip');
let chromium; try { ({ chromium } = require(process.env.PLAYWRIGHT_DIR || 'playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const findUmd = (n) => [process.env.REACT_UMD_DIR && path.join(process.env.REACT_UMD_DIR, n), path.join(build, 'node_modules', n.split('.')[0] === 'react' ? 'react' : 'react-dom', 'umd', n),
  '/tmp/claude-0/s/056645135592/scratchpad/dl/x_' + (n.startsWith('react-dom') ? 'react-dom' : 'react') + '-18.3.1.tgz/package/umd/' + n,
  '/home/user/wt-subreview/subportal-app/node_modules/' + (n.startsWith('react-dom') ? 'react-dom' : 'react') + '/umd/' + n].filter(Boolean).find(p => fs.existsSync(p));
const RE = findUmd('react.production.min.js'), RD = findUmd('react-dom.production.min.js');
ok(!!RE && !!RD, 'C0 React found for the page', { RE, RD });
const s0 = IDX.indexOf('<script id="gc-patch-acctfix2">'), ACCT = IDX.slice(s0, IDX.indexOf('</script>', s0) + 9);
const MSJS = fs.readFileSync(path.join(build, 'moneystrip.js'), 'utf8'), INBOX = fs.readFileSync(path.join(build, 'apprinbox.js'), 'utf8');
const SETUP = `<script>
['alert','confirm','prompt'].forEach(function(k){ window[k] = function(){ window.__popup = k; }; });
window.__calls = [];
window._crm = { projects: [{ id: 'J1', name: 'Sample Kitchen Remodel', status: 'active', pm: 'PM Sample', contract: 0 }],
  expenses: [{ id: 'E1', pid: 'J1', vendor: 'Sample Lumber Yard', desc: 'Framing lumber', date: '2026-12-10', amt: 1500, status: 'pending' }],
  invoices: [{ id: 'S1', pid: 'J1', type: 'sub', sub: 'Sample Electric LLC', desc: 'Rough-in', recvDate: '2026-12-08', amt: 9000, status: 'received' },
    { id: 'C1', pid: 'J1', type: 'client', amt: 6000, status: 'paid', invNum: '1001' }, { id: 'C2', pid: 'J1', type: 'client', amt: 4500, status: 'sent', invNum: '1002' }] };
window.__estSigned = 0;
window._gcAutoStage = { price: function(p){ return window.__estSigned ? { amount: window.__estSigned, kind: 'signed', signed: true } : { amount: 0, kind: '' }; } };
window._gcIsPipelineJob = function(){ return false; };
/* the page's own strip (as the job page builds it): contract, spent, profit / margin */
window._gcJobMoneyTiles = function(j, kt, ue, u, canSee){ var co = +j.contract || 0, t = [{ l: 'Contract', v: ue(kt.contract) }, { l: 'Spent', v: ue(kt.spent) }];
  if (canSee) { if (!co) { t.push({ l: 'Profit', v: '—' }); t.push({ l: 'Margin', v: '—' }); } else { t.push({ l: 'Profit', v: ue(kt.profit), c: kt.profit >= 0 ? u.grn : u.red }); t.push({ l: 'Margin', v: kt.margin + '%' }); } }
  t.push({ l: 'Contract status', v: '⚠ No signed contract on file' }); return t; };
function setStatus(list, id, st){ window._crm[list] = window._crm[list].map(function(x){ return x.id === id ? Object.assign({}, x, st) : x; }); }
window._gcPmDecideSub = function(id, yes, note){ window.__calls.push(['sub', id, yes, note || '']); setStatus('invoices', id, { status: yes ? 'approved' : 'denied' }); };
window._gcExpApproveHere = function(id){ window.__calls.push(['exp', id, true]); setStatus('expenses', id, { status: 'approved' }); return true; };
window._gcRejectExpense = function(id, note){ window.__calls.push(['exp', id, false, note || '']); setStatus('expenses', id, { status: 'rejected', rejected: true }); };
window._gcCAmt = { camt2: { enter: function(pid, doc, v){ window.__calls.push(['contract', pid, v]); setStatus('projects', pid, { contract: v, contractTypedAt: new Date().toISOString() }); window.__draw && window.__draw(); return Promise.resolve(true); } } };
window.__GC_REFRESH_UI__ = function(){ window.__draw && window.__draw(); };
window.__CANSEE = true;
</script>`;
const DRAW = `<script>
(function(){
  var e = React.createElement, root = ReactDOM.createRoot(document.getElementById('strip'));
  var u = { grn: '#16a34a', red: '#dc2626' }, ue = function(n){ return '$' + (+n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  window.__draw = function(){
    var j = window._crm.projects[0], spent = window._crm.expenses.concat(window._crm.invoices.filter(function(x){ return x.type === 'sub'; })).filter(function(x){ return window._gcCostCounts(x); }).reduce(function(t, x){ return t + x.amt; }, 0);
    var co = +j.contract || 0, kt = { contract: co, spent: spent, profit: co - spent, margin: co ? Math.round((co - spent) / co * 100) : 0, cos: 0 };
    var t = window._gcJobMoneyTiles(j, kt, ue, u, window.__CANSEE).concat([{ l: 'Estimates', v: 0 }]);
    root.render(e('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))', gap: 6, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10 } }, t.map(function(G){
      return e('div', { key: G.l, 'data-tile': G.l, style: { padding: '10px 12px', textAlign: 'center', borderRight: '1px solid #e2e8f0' } }, [e('div', { key: 1, style: { fontSize: 9, color: '#64748b', fontWeight: 600, textTransform: 'uppercase' } }, G.l), e('div', { key: 2, style: { fontSize: 15, fontWeight: 700, color: G.c || '#0f172a' } }, G.v), G.h ? e('div', { key: 3, 'data-gc-tile-hint': '1', style: { fontSize: 9, color: '#64748b', marginTop: 1 } }, G.h) : null]); })));
  };
  setTimeout(function(){ window.__draw(); setTimeout(function(){ window.__ready = 1; }, 300); }, 700);
})();
</script>`;
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:16px;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#0f172a}h3{margin:6px 0 10px}</style></head><body>
<h3>Sample Kitchen Remodel</h3><div id="strip"></div>
<script>${fs.readFileSync(RE, 'utf8')}</script><script>${fs.readFileSync(RD, 'utf8')}</script>${SETUP}${ACCT}<script>${MSJS}</script><script>${INBOX}</script>${DRAW}</body></html>`;
const CARDS = { ok: true, role: 'admin', roleLabel: 'Owner / Admin', counts: {}, cards: [
  { key: 'sub:S1', src: 'sub', title: 'Sub invoice — Sample Electric LLC $9,000.00', sub: 'Sample Kitchen Remodel', risk: 'high', act: 'open', onApprove: 'Approves the sub invoice' },
  { key: 'sub:S9', src: 'sub', title: 'Sub invoice — Other Sample Sub $50.00', sub: 'Another Sample Job', risk: 'high', act: 'open', onApprove: 'Approves the sub invoice' }] };
const tile = (pg, l) => pg.evaluate(l => { const t = document.querySelector('[data-tile="' + l + '"]'); return t ? t.innerText.replace(/\s+/g, ' ').trim() : null; }, l);

const browser = await chromium.launch();
try {
  for (const kind of ['desktop', 'phone']) {
    const ctx = await browser.newContext(kind === 'phone' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await ctx.route('**/*', r => { const u = r.request().url(); if (u === 'http://ms.test/job.html') return r.fulfill({ status: 200, contentType: 'text/html', body: PAGE });
      if (/appr-inbox/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(CARDS) }); return r.fulfill({ status: 404, body: '' }); });
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('dialog', d => { errs.push('dialog ' + d.type()); d.dismiss(); });
    await pg.goto('http://ms.test/job.html'); await pg.waitForFunction(() => window.__ready === 1, null, { timeout: 15000 });
    await pg.waitForTimeout(400); await pg.evaluate(() => window.__draw());
    const order = await pg.evaluate(() => [...document.querySelectorAll('[data-tile]')].map(t => t.getAttribute('data-tile')));
    ok(order[0] === 'Contract' && order.filter(x => x === 'Contract').length === 1, kind + ': C1 "Contract" is the first tile (once)', order);
    const w = await tile(pg, '⏳ Costs waiting for approval');
    ok(w && /\$10,500\.00/.test(w) && /sub bills & expenses not yet approved/.test(w) && !order.includes('⏳ Waiting for approval'), kind + ': C2 the tile says "Costs waiting for approval" + the sub-line', w);
    const con = await tile(pg, 'Contract');
    ok(/Add contract amount/.test(con) && /invoiced so far \$10,500\.00 \(2 invoices\)/.test(con), kind + ': C3 no contract → "Add contract amount", invoiced so far on the sub-line', con);
    ok(/needs contract amount/.test(await tile(pg, 'Profit')) && /needs contract amount/.test(await tile(pg, 'Margin')), kind + ': C4 Profit / Margin say "needs contract amount"');
    if (SHOTS && kind === 'desktop') { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, 'moneystrip-strip-' + kind + '.png'), fullPage: true }); }
    /* the panel */
    await pg.click('[data-gc-ms="wait"]'); await pg.waitForSelector('#gc-ms-pend [data-ms-row]');
    const rows = await pg.evaluate(() => [...document.querySelectorAll('#gc-ms-pend [data-ms-row]')].map(r => r.innerText.replace(/\s+/g, ' ')));
    ok(rows.length === 2 && rows.some(r => /Sample Electric LLC/.test(r) && /\$9,000\.00/.test(r) && /Sub bill/.test(r) && /2026-12-08/.test(r)) && rows.some(r => /Sample Lumber Yard/.test(r) && /Expense/.test(r) && /Framing lumber/.test(r)), kind + ': C5 the panel lists each one (who / what, date, amount, kind)', rows);
    ok(/not<\/b> the job’s price/.test(await pg.evaluate(() => document.querySelector('#gc-ms-pend').innerHTML)), kind + ': C6 the panel says it is not the job\'s price');
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, 'moneystrip-panel-' + kind + '.png') }); }
    await pg.click('#gc-ms-pend [data-ms="ok"][data-id="S1"]'); await pg.waitForTimeout(1900);
    ok(JSON.stringify(await pg.evaluate(() => window.__calls[0])) === '["sub","S1",true,""]' && /Approved/.test(await pg.evaluate(() => document.querySelector('[data-ms-row="S1"]').innerText)), kind + ': C7 Approve on a sub bill → the existing sub decision (_gcPmDecideSub)');
    await pg.click('#gc-ms-pend [data-ms="deny"][data-id="E1"]'); await pg.fill('#gc-ms-pend [data-ms-note]', 'Wrong job'); await pg.click('#gc-ms-pend [data-ms="denygo"]'); await pg.waitForTimeout(300);
    ok(JSON.stringify(await pg.evaluate(() => window.__calls[1])) === '["exp","E1",false,"Wrong job"]', kind + ': C8 Deny on an expense (with a note) → _gcRejectExpense', await pg.evaluate(() => window.__calls));
    await pg.evaluate(() => window.__draw()); await pg.waitForTimeout(200);
    ok(/\$9,000\.00/.test(await tile(pg, 'Spent')) && !(await tile(pg, '⏳ Costs waiting for approval')), kind + ': C9 approved → in Spent; denied → gone; nothing waiting → no tile');
    /* the inbox link: only this job */
    await pg.click('#gc-ms-pend [data-ms="close"]');
    await pg.evaluate(() => { window._crm.invoices.push({ id: 'S2', pid: 'J1', type: 'sub', sub: 'Sample Electric LLC', amt: 700, status: 'received' }); window.__draw(); }); await pg.waitForTimeout(1700); await pg.evaluate(() => window.__draw());
    await pg.click('[data-gc-ms="wait"]'); await pg.click('#gc-ms-pend [data-ms="inbox"]'); await pg.waitForSelector('#gc-inbox [data-ib-jobf]'); await pg.waitForSelector('#gc-inbox .ib-c');
    const ib = await pg.evaluate(() => [...document.querySelectorAll('#gc-inbox .ib-c')].map(x => x.getAttribute('data-k')));
    ok(ib.join() === 'sub:S1' && /Only this job/.test(await pg.evaluate(() => document.querySelector('[data-ib-jobf]').innerText)), kind + ': C10 📥 Approvals inbox opens showing only this job', ib);
    await pg.click('[data-ib-alljobs]'); ok((await pg.evaluate(() => document.querySelectorAll('#gc-inbox .ib-c').length)) === 2, kind + ': C11 "Show every job" shows all again');
    await pg.click('[data-ib-close]');
    /* a person who may not decide: list + Open only */
    await pg.evaluate(() => { window.__CANSEE = false; window.__draw(); }); await pg.waitForTimeout(100);
    await pg.click('[data-gc-ms="wait"]');
    const nb = await pg.evaluate(() => ({ ok: document.querySelectorAll('#gc-ms-pend [data-ms="ok"],#gc-ms-pend [data-ms="deny"]').length, open: document.querySelectorAll('#gc-ms-pend [data-ms="open"]').length, add: !!document.querySelector('[data-gc-ms="addcontract"]') }));
    ok(nb.ok === 0 && nb.open >= 1 && !nb.add, kind + ': C12 not the PM / office / admin → no Approve / Deny / Add contract (Open only)', nb);
    await pg.click('#gc-ms-pend [data-ms="close"]'); await pg.evaluate(() => { window.__CANSEE = true; window.__estSigned = 18000; window.__draw(); }); await pg.waitForTimeout(150);   /* React 18 renders on the next tick */
    /* accepted estimate: shown, not saved; Add contract with suggestions — a person confirms */
    const est = await tile(pg, 'Contract');
    ok(/\$18,000\.00/.test(est) && /accepted estimate · not saved as the contract yet/.test(est) && /on the accepted estimate/.test(await tile(pg, 'Profit')), kind + ': C13 an accepted estimate shows (not saved) and Profit works from it', est);
    await pg.click('[data-gc-ms="savecontract"]'); await pg.waitForSelector('#gc-ms-camt');
    const sug = await pg.evaluate(() => [...document.querySelectorAll('#gc-ms-camt [data-mc="use"]')].map(b => b.innerText));
    ok(sug.length === 2 && /Use invoiced so far \$10,500\.00 \(2 invoices\)/.test(sug[0]) && /Use accepted estimate \$18,000\.00/.test(sug[1]), kind + ': C14 "Use invoiced so far" + "Use accepted estimate"', sug);
    await pg.click('#gc-ms-camt [data-mc="use"][data-why="accepted estimate"]');
    ok((await pg.evaluate(() => window.__calls.filter(c => c[0] === 'contract').length)) === 0 && (await pg.inputValue('#gc-ms-camt [data-mc-amt]')) === '18000', kind + ': C15 tapping a suggestion only fills it — nothing saved until Save');
    if (SHOTS) await pg.screenshot({ path: path.join(SHOTS, 'moneystrip-contract-' + kind + '.png') });
    await pg.click('#gc-ms-camt [data-mc="save"]'); await pg.waitForTimeout(300);
    ok(JSON.stringify(await pg.evaluate(() => window.__calls.filter(c => c[0] === 'contract'))) === '[["contract","J1",18000]]', kind + ': C16 Save → the contract amount entry (_gcCAmt.camt2.enter), once');
    await pg.evaluate(() => window.__draw()); await pg.waitForTimeout(100);
    const after = { c: await tile(pg, 'Contract'), p: await tile(pg, 'Profit'), m: await tile(pg, 'Margin') };
    ok(/\$18,000\.00/.test(after.c) && /typed/.test(after.c) && !/not saved/.test(after.c) && /\$9,000\.00/.test(after.p) && /50%/.test(after.m), kind + ': C17 saved → Contract, Profit and Margin read the same value', after);
    const wide = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (kind === 'phone') ok(wide <= 1, 'phone: no sideways scroll', wide);
    ok(!errs.length && !(await pg.evaluate(() => window.__popup)), kind + ': no page errors, no alert / confirm / prompt', errs);
    await ctx.close();
  }

  /* ══ D. the customer portal ══ */
  console.log('D portal "Contract & payments"');
  const grab = (re) => { const i = POR.search(re); if (i < 0) return ''; let d = 0, j = POR.indexOf('{', i); for (let k = j; k < POR.length; k++) { if (POR[k] === '{') d++; else if (POR[k] === '}') { d--; if (!d) return POR.slice(i, k + 1); } } return ''; };
  const FNS = [grab(/^function h\(tag, attrs, kids\)\{/m), grab(/^function moneySrc\(m\)\{/m)].join('\n');
  const PP = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:16px;font-family:Arial,sans-serif;background:#faf8f3}.card{background:#fff;border-radius:12px;padding:14px;border:1px solid #e7e2d6}.money{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-bottom:8px}.money div{display:flex;flex-direction:column}.muted{color:#6b7280;font-size:13px}.line{display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid #f1efe9}.btn{border:1px solid #d6d0c2;background:#fff;border-radius:8px;cursor:pointer}</style></head><body><div id="out"></div>
<script>function safeUrl(){ return true; } var LANG = 'en'; function usd(n){ n = Number(n) || 0; return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); } function dt(s){ return s; }
${FNS}
var m = { contract: 0, paid: 6000, due: 4500, invoices: [{ number: '1001', date: '2026-11-20', amount: 6000, balance: 0 }, { number: '1002', date: '2026-12-05', amount: 4500, balance: 4500 }] };
var card = h('section', { class: 'card' }, [h('h2', { text: 'Contract & payments' }), h('div', { class: 'money' }, [h('div', null, [h('span', { class: 'muted', text: 'Contract' }), h('b', { text: '—' })]), h('div', null, [h('span', { class: 'muted', text: 'Paid so far' }), h('b', { text: usd(m.paid) })]), h('div', null, [h('span', { class: 'muted', text: 'Balance due now' }), h('b', { text: usd(m.due) })])]), moneySrc(m)]);
document.getElementById('out').appendChild(card); window.__none = moneySrc({ contract: 0, invoices: [] }); window.__ready = 1;</script></body></html>`;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  await ctx.route('**/*', r => r.request().url() === 'http://ms.test/portal.html' ? r.fulfill({ status: 200, contentType: 'text/html', body: PP }) : r.fulfill({ status: 404, body: '' }));
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://ms.test/portal.html'); await pg.waitForFunction(() => window.__ready === 1);
  const txt = await pg.evaluate(() => document.getElementById('out').innerText);
  ok(/come from 2 invoices \(paid \+ unpaid\)/.test(txt) && /Contract amount not entered yet — invoiced so far \$10,500\.00/.test(txt), 'D1 the source line + "not entered yet — invoiced so far"', txt);
  ok(!(await pg.isVisible('[data-ms-srclist]')), 'D2 the list starts closed');
  await pg.click('[data-ms-srcbtn]'); const lst = await pg.evaluate(() => document.querySelector('[data-ms-srclist]').innerText);
  ok(await pg.isVisible('[data-ms-srclist]') && /#1001/.test(lst) && /#1002/.test(lst) && /\$4,500\.00 due/.test(lst), 'D3 tap → the invoices listed', lst);
  const all = await pg.evaluate(() => document.getElementById('out').innerText);
  ok(!/estimate|profit|margin|spent|cost|Use as contract|Use invoiced/i.test(all) && (all.match(/\$[\d,]+\.\d\d/g) || []).every(x => ['$6,000.00', '$4,500.00', '$10,500.00', '$0.00'].includes(x)), 'D4 the customer sees only their own invoice numbers — no staff numbers, no set-the-contract buttons', all.match(/\$[\d,]+\.\d\d/g));
  ok(await pg.evaluate(() => window.__none === null), 'D5 no invoices, no contract → nothing added');
  ok(!errs.length, 'D6 no page errors', errs);
  if (SHOTS) { await pg.screenshot({ path: path.join(SHOTS, 'moneystrip-portal-phone.png'), fullPage: true }); }
  await ctx.close();
} finally { await browser.close(); }

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
