// test_PMFIELD2.mjs <build-dir> [shot-dir] — patch PMFIELD2 (owner 12/13: "If PMs never need to be on desktop, I want that").
// Offline harness, made-up people / jobs only (example.test accounts), iPhone size (390 wide, touch, iPhone UA; shots at deviceScaleFactor 2):
//   1 · PM Home: "🧰 My jobs — what's next" (each open job + the one thing it needs next; tap → the job page);
//   2 · the job page: "▶ Next up" (≤ 3, most urgent first, "All n ›") above the 8 buttons, "🗂 This job" (7 rows) under them;
//   3 · 💲 Budget: no cost codes on the build → "not turned on yet"; with cost codes → % used per code, NO dollars on a PM's phone;
//   4 · 🔁 Change orders: the list + amounts; ＋ New change order → patch FIELDSIMPLE2's phone form;
//   5 · 🔨 Subs & materials: subs without their contract amount; a pending materials request → patch FIELD's approve screen;
//   6 · 💵 Invoices & draws: client invoices only (a sub's bill is not listed); 💵 Ask for a draw → a DRAFT invoice (patch X12's maker);
//   7 · ❓ RFIs: ＋ New RFI saved on the job; the answer logged; 📐 Estimate & plans: PlanBuilder plan read only (no costs);
//   8 · ☐ Punch: ✓ Done / ↺ Reopen through patch PUNCH2's save; a bidding job → "📐 Make the estimate"; a finished job → closeout;
//   9 · ✅ Approvals: the bar's own Approvals tab (or a plugged-in inbox); the APM gets the same; no dialogs, no errors, nothing sent.
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const PM = 'pm-z@example.test', APM = 'apm-z@example.test', OW = 'owner-z@example.test';
H.ACCOUNTS[OW] = { id: 'u-owz', name: 'Owner Zed', role: 'admin' };
H.ACCOUNTS[PM] = { id: 'u-pmz', name: 'Demo PM', role: 'staff' };
H.ACCOUNTS[APM] = { id: 'u-apmz', name: 'Demo APM', role: 'staff' };
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const T = ymd(0), ago = new Date(Date.now() - 864e5).toISOString();
function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'commission', active: true },
    { id: 'u2', name: 'Demo APM', email: APM, role: 'Assistant Project Manager', payType: 'hourly', active: true },
    { id: 'u3', name: 'Owner Zed', email: OW, role: 'Admin', payType: 'owner', active: true }]);
  H.cset('vendors', [{ id: 'V1', name: 'Sample Lumber Supply', email: 'orders@example.test', category: 'Drywall' }, { id: 'V2', name: 'Sample Tile Co', category: 'Tile' }]);
  H.cset('projects', [
    { id: 'P1', name: 'Demo Kitchen Job', client: 'Sample Homeowner A', clientPhone: '555-0100', address: '101 Demo St', pm: 'Demo PM', apm: 'Demo APM', status: 'Active', contractSigned: true, contract: 30000, pct: 60, updatedAt: ago,
      payPlan: [{ label: 'Deposit', at: 30 }, { label: 'Rough-in', at: 60 }, { label: 'Final', at: 100 }],
      subs: [{ id: 'sb1', subId: 'S1', name: 'Sample Drywall Co', trade: 'Drywall', status: 'Awarded', contractAmt: 4321 }],
      materialRequests: [{ id: 'MR1', item: '10 sheets 1/2" drywall', qty: '10', neededBy: ymd(2), by: 'Demo Super', at: ago, status: 'pending_pm' }],
      rfis: [{ id: 'RFI_A', n: 'RFI-1', subject: 'Outlet height at island', question: 'Standard or counter height?', to: 'Owner', due: ymd(-1), status: 'open', by: 'Demo PM', at: ago }] },
    { id: 'P2', name: 'Demo Roof Bid', client: 'Sample Homeowner B', address: '202 Demo Ave', pm: 'Demo PM', status: 'Bidding', updatedAt: ago },
    { id: 'P3', name: 'Demo Bath Done', client: 'Sample Homeowner C', address: '303 Demo Ln', pm: 'Demo PM', status: 'Completed', contractSigned: true, contract: 9000, pct: 100, updatedAt: ago }]);
  H.cset('subs', [{ id: 'S1', name: 'Sample Drywall Co', phone: '(901) 555-0177', trade: 'Drywall' }]);
  H.cset('schedule', [{ id: 'S_P1', pid: 'P1', title: 'Hang drywall', date: T, time: '09:00', scope: 'company', type: 'work', vendor: 'Sample Drywall Co', updatedAt: ago }]);
  H.cset('cos', [
    { id: 'CO1', pid: 'P1', num: 'CO-1', desc: 'Add pantry shelving', amt: 850, status: 'pending', date: T, by: 'Demo PM' },
    { id: 'CO2', pid: 'P1', num: 'CO-2', desc: 'Upgrade faucet', amt: 240, status: 'approved', date: ymd(-5), by: 'Demo PM' }]);
  H.cset('invs', [
    { id: 'INV1', pid: 'P1', type: 'client', invNum: '1001', amt: 9000, date: ymd(-20), status: 'paid', desc: 'Deposit — Demo Kitchen Job' },
    { id: 'INVS', pid: 'P1', type: 'sub', invNum: 'SUB-9', amt: 1234, date: ymd(-3), status: 'open', desc: 'Sub bill — drywall' }]);
  H.cset('punch', [
    { id: 'PU1', pid: 'P1', item: 'Touch up paint by back door', status: 'open', assignee: 'Demo PM', date: T },
    { id: 'PU2', pid: 'P1', item: 'Caulk the backsplash', status: 'done', assignee: 'Demo PM', date: ymd(-2) }]);
  H.cset('estimates', [{ id: 'E1', pid: 'P1', name: 'Kitchen estimate', status: 'Signed', signedAt: ago, updatedAt: ago, lines: [
    { desc: 'Drywall 1/2"', qty: 42, unit: 'sheet', cost: 12.5, type: 'material', cat: 'Drywall', supplier: 'Sample Lumber Supply' },
    { desc: 'Joint compound', qty: '', unit: 'bucket', cost: 18.75, type: 'material', cat: 'Drywall' },
    { desc: 'Hang labor', qty: 20, unit: 'hr', cost: 45, type: 'labor', cat: 'Labor' }] }]);
  ['leads', 'invoices', 'projectDocs', 'timesheets', 'customers', 'expenses', 'changeOrders'].forEach(k => H.cset(k, []));
}
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1';
const OPEN = [];
async function phone(email, who){
  const c = await H.computer(who, { build, mobile: true, viewport: { width: 390, height: 844 }, init: `Object.defineProperty(navigator,'userAgent',{get:()=>${JSON.stringify(UA)}});` }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!document.querySelector('#_gcJobPick.gc-fh .gc-pj-home .gc-pj-hj') && !!window._gcPmJob, null, 90000);
  await sleep(2500);
  try { const cdp = await c.page().context().newCDPSession(c.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); } catch (e) {}
  return c;
}
const SHOT = async (c, n) => { if (SHOTS) await c.page().screenshot({ path: path.join(SHOTS, n) }); };
const txt = (c, sel) => c.ev(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
const openJob = async (c, pid) => { await c.page().click('.gc-pj-home [data-fa="open"][data-pid="' + pid + '"]'); await H.waitFor(c, p => !!document.querySelector('#_gcJobDash .gc-fs-job[data-fs-pid="' + p + '"] .gc-pj-this'), pid, 15000); await sleep(600); };
const row = async (c, k) => { await c.page().click('.gc-pj-this [data-pj="sheet:' + k + '"]'); await H.waitFor(c, () => !!document.getElementById('gc-pj-sh'), null, 5000); await sleep(500); };
const back = async c => { await c.ev(() => window._gcPmJob.close()); await sleep(200); };

try {
  world();
  console.log('1. PM Home');
  const a = await phone(PM, 'pm-phone');
  const hm = await a.ev(() => [...document.querySelectorAll('.gc-pj-home .gc-pj-hj')].map(b => ({ pid: b.getAttribute('data-pid'), t: b.innerText.replace(/\s+/g, ' ') })));
  ok(hm.length === 2 && hm.some(x => x.pid === 'P1') && hm.some(x => x.pid === 'P2') && !hm.some(x => x.pid === 'P3'), 'My jobs — what\'s next: my two open jobs (the finished one is not on Home)', hm);
  ok(/approve materials/i.test((hm.find(x => x.pid === 'P1') || {}).t) && /make the estimate/i.test((hm.find(x => x.pid === 'P2') || {}).t), 'each with its next thing: P1 → Approve materials, P2 → Make the estimate', hm);
  ok(await a.ev(() => { const h = document.querySelector('.gc-pj-home'), j = [...document.querySelectorAll('#_gcJobPick .gc-pmf > .fh-sec')].find(e => /my jobs/i.test(e.textContent)); return !j || !!(h.compareDocumentPosition(j) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'it sits above "My jobs today"');
  if (SHOTS) { await a.ev(() => document.querySelector('.gc-pj-home').scrollIntoView({ block: 'start' })); await sleep(300); }
  await SHOT(a, '1_home_whats_next.png');

  console.log('2. the job page');
  await openJob(a, 'P1');
  const jp = await a.ev(() => { const b = document.querySelector('#_gcJobDash .gc-fs-job'); const nx = b.querySelector('.gc-pj-next'), th = b.querySelector('.gc-pj-this'), main = b.querySelector('[data-fs-main="1"]');
    return { n: [...nx.querySelectorAll('.gc-pj-n')].map(x => x.getAttribute('data-pj-k')), all: (nx.querySelector('[data-pj="more"]') || {}).textContent || '', rows: [...th.querySelectorAll('.gc-pj-r')].map(x => x.getAttribute('data-pj')),
      order: !!(nx.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(main.compareDocumentPosition(th) & Node.DOCUMENT_POSITION_FOLLOWING), keys: window._gcPmJob.nexts('P1') }; });
  ok(jp.n.length === 3 && jp.n[0] === 'mat', 'Next up: 3 items, the materials waiting on me first', jp);
  ok(/All \d+/.test(jp.all) && jp.keys.indexOf('co') >= 0 && jp.keys.indexOf('rfi') >= 0 && jp.keys.indexOf('draw') >= 0, '"All n ›" — the rest: change order to sign, the late RFI, the next draw', jp.keys);
  ok(JSON.stringify(jp.rows) === JSON.stringify(['sheet:cc', 'sheet:co', 'sheet:subs', 'sheet:inv', 'sheet:rfi', 'sheet:punch', 'sheet:est']), 'This job: Budget · Change orders · Subs & materials · Invoices & draws · RFIs & submittals · Punch & closeout · Estimate & plans', jp.rows);
  ok(jp.order, 'Next up above the 8 buttons, This job under them');
  if (SHOTS) { await a.ev(() => document.querySelector('.gc-pj-next').scrollIntoView({ block: 'start' })); await sleep(300); }
  await SHOT(a, '2_job_next_up.png');
  if (SHOTS) { await a.ev(() => document.querySelector('.gc-pj-this').scrollIntoView({ block: 'start' })); await sleep(300); }
  await SHOT(a, '2b_job_this_job.png');
  await a.page().click('.gc-pj-next [data-pj="more"]'); await sleep(400);
  ok(await a.ev(() => document.querySelectorAll('.gc-pj-next .gc-pj-n').length) >= 5, 'All ›: every next thing shown');

  console.log('3. 💲 Budget');
  const FN0 = a.fn.length;
  await row(a, 'cc');
  const nativeCC = await a.ev(() => !!window._gcCostCodes), cc0 = await txt(a, '#gc-pj-sh');
  ok(nativeCC ? (/No budget for this job yet/i.test(cc0) || /% of the budget used/.test(cc0)) && !/\$|On budget/.test(cc0) : /not turned on yet/i.test(cc0), nativeCC ? 'cost codes on this build: % of the sold budget only, no dollars (never a false "On budget")' : 'no cost codes on this build: "Cost codes are not turned on yet"', cc0.slice(0, 200));
  await back(a);
  await a.ev(() => { window.__ccOrig = window._gcCostCodes; window._gcCostCodes = { canJob: () => true, open: () => {}, report: pid => pid !== 'P1' ? null : ({ flag: 'red', reds: 1, ambers: 1, pct: 60, notes: [],
    total: { budget: 20000, exposure: 15500, remaining: 4500, pctUsed: 77.5 },
    codes: [{ code: '09-200', name: 'Drywall', flag: 'red', why: 'over budget (118%)', pctUsed: 118, budget: 3000, exposure: 3540 }, { code: '06-100', name: 'Framing', flag: 'amber', why: '91% of budget used (warning at 90%)', pctUsed: 91, budget: 5000, exposure: 4550 }, { code: '09-900', name: 'Painting', flag: '', pctUsed: 40, budget: 2000, exposure: 800 }] }) }; window._gcPmJob.paint(); });
  await sleep(300);
  await row(a, 'cc');
  const cc = await txt(a, '#gc-pj-sh');
  ok(/Over budget/.test(cc) && /09-200 · Drywall/.test(cc) && /118% used/.test(cc) && /Framing/.test(cc), 'with cost codes: Over budget · 09-200 Drywall 118% used · Framing to watch', cc.slice(0, 300));
  ok(!/\$/.test(cc), 'no dollars on a PM\'s phone (only % used)', cc.match(/\$[\d,]+/g));
  await SHOT(a, '3_budget.png');
  await back(a);
  ok(await a.ev(() => window._gcPmJob.nexts('P1').indexOf('cc') >= 0), 'Next up now has "Over budget on 1 cost code"');
  await a.ev(() => { if (window.__ccOrig) window._gcCostCodes = window.__ccOrig; else delete window._gcCostCodes; window._gcPmJob.paint(); });

  console.log('4. 🔁 Change orders');
  await row(a, 'co');
  const co = await txt(a, '#gc-pj-sh');
  ok(/CO-1 · Add pantry shelving/.test(co) && /\$850/.test(co) && /CO-2/.test(co) && /Sign it on the phone/.test(co), 'both change orders, amounts, "Sign it on the phone" on the pending one', co.slice(0, 300));
  await SHOT(a, '4_change_orders.png');
  await a.page().click('#gc-pj-sh [data-pj="co"]'); await sleep(800);
  const cof = await a.ev(() => ({ mine: !!document.getElementById('gc-pj-sh'), fs: !!document.querySelector('#gc-fs-sh [data-fs-co="amt"]') }));
  ok(!cof.mine && cof.fs, '＋ New change order → the phone change-order form (patch FIELDSIMPLE2)', cof);
  await a.ev(() => { const o = document.getElementById('gc-fs-sh'); if (o) o.remove(); });

  console.log('5. 🔨 Subs & materials');
  await row(a, 'subs');
  const sb = await txt(a, '#gc-pj-sh');
  ok(/Sample Drywall Co/.test(sb) && /Drywall/.test(sb) && !/4,?321/.test(sb), 'the sub, trade and status — not the contract amount', sb.slice(0, 300));
  ok(await a.ev(() => !!document.querySelector('#gc-pj-sh a[href="tel:9015550177"]')), '📞 Call the sub (the phone\'s dialer)');
  ok(/10 sheets/.test(sb) && /Waiting for you/.test(sb), 'the materials request, waiting for me');
  await SHOT(a, '5_subs_materials.png');
  await a.page().click('#gc-pj-sh [data-pj="mat:MR1"]'); await sleep(800);
  ok(await a.ev(() => /Approve order/.test(document.body.innerText) && !document.getElementById('gc-pj-sh')), 'Approve → patch FIELD\'s own "Approve order" screen');
  await a.ev(() => document.querySelectorAll('.gc-fh-sheet,.gc-fh-ov,[class*="fh-sheet"]').forEach(e => e.remove()));
  await a.ev(() => { const x = [...document.querySelectorAll('button')].find(b => /^Cancel$|Don.t approve/.test(b.textContent) && b.offsetParent); });

  console.log('5b. 🚚 Order from the estimate');
  await back(a); await row(a, 'subs');
  await a.page().click('#gc-pj-sh .ft [data-pj="sheet:order"]'); await H.waitFor(a, () => !!document.querySelector('#gc-pj-sh [data-pj-po]'), null, 5000);
  const ord = await a.ev(() => { const o = document.getElementById('gc-pj-sh'); return { rows: [...o.querySelectorAll('[data-ol]')].map(r => ({ i: r.getAttribute('data-ol'), d: r.querySelector('b').textContent, q: r.querySelector('[data-ol-q]').value, ph: r.querySelector('[data-ol-q]').placeholder })), sup: o.querySelector('[data-ol-sup]').selectedOptions[0].textContent, txt: o.innerText }; });
  ok(ord.rows.length === 2 && !ord.rows.some(r => /labor/i.test(r.d)), 'the sold estimate\'s 2 material lines (no labor line)', ord.rows);
  ok(ord.rows[0].q === '42' && ord.rows[1].q === '' && ord.rows[1].ph === 'enter qty', 'quantities: 42 from the estimate; the blank one stays blank ("enter qty")', ord.rows);
  ok(!/\$|12\.5|18\.75/.test(ord.txt), 'no prices on the phone', ord.txt.match(/\$[\d.,]+|12\.5|18\.75/g));
  ok(/Sample Lumber Supply/.test(ord.sup), 'the supplier from the estimate is picked for you (you can change it)', ord.sup);
  await a.page().check('#gc-pj-sh [data-ol="0"] [data-ol-on]'); await a.page().check('#gc-pj-sh [data-ol="1"] [data-ol-on]');
  await SHOT(a, '5b_order_from_estimate.png');
  await a.page().click('#gc-pj-sh [data-pj-po]'); await sleep(300);
  ok(/Enter the quantity for 1 ticked item/.test(await txt(a, '#gc-pj-sh .gc-pj-st')), 'a ticked item with no quantity: "Enter the quantity" (never guessed)');
  await a.page().fill('#gc-pj-sh [data-ol="1"] [data-ol-q]', '3');
  const fnB = a.fn.length;
  await a.page().click('#gc-pj-sh [data-pj-po]');
  const po = await H.waitFor(a, () => (window._gcEstin.pos('P1') || []).find(x => x.source === 'phone'), null, 8000);
  ok(po && po.status === 'draft' && po.supplier === 'Sample Lumber Supply' && po.items.length === 2 && po.items[0].qty === 42 && po.items[1].qty === 3 && po.estimateId === 'E1', 'one supplier PO DRAFT (patch ESTIN\'s own shape, in gc_supplier_pos) — CLOSEOUT2d: a draft until the person taps 📨 Send', po);
  await sleep(800);
  const q = a.fn.slice(fnB).find(f => f.name === 'portal' && f.body && f.body.kind === 'supplier_po');
  ok(!q, '…no ✅ Approvals card (CLOSEOUT2d: the person\'s tap is the send)', q && { op: q.body.op, kind: q.body.kind });
  await H.waitFor(a, () => !!document.querySelector('#gc-pj-sh [data-pj-send]'), null, 4000);
  const stp = await txt(a, '#gc-pj-sh');
  ok(/📨 Send to Sample Lumber Supply/.test(stp) && /42/.test(stp) && !/\$|12\.5|18\.75/.test(stp), 'the send step: the items + quantities, "📨 Send to Sample Lumber Supply", no prices', (stp || '').slice(0, 300));
  await SHOT(a, '5c_po_send_step.png');
  const fnS = a.fn.length;
  await a.page().click('#gc-pj-sh [data-pj-send]'); await sleep(1500);
  const sc = a.fn.slice(fnS).find(f => f.name === 'popaper' && f.body && f.body.action === 'send');
  ok(sc && sc.body.poId === (po || {}).id && !a.fn.slice(fnS).some(f => f.name === 'portal' && f.body && f.body.kind === 'supplier_po'), '📨 Send → the server send (popaper "send") for that PO, still no ✅ Approvals card', sc && sc.body);
  if (await a.ev(() => !!document.querySelector('#gc-pj-sh [data-pj-send]'))) await a.page().click('#gc-pj-sh [data-pj="sheet:subs"]');   /* the test cloud has no popaper function: Later */
  await H.waitFor(a, () => /Supplier orders/i.test((document.getElementById('gc-pj-sh') || {}).innerText || ''), null, 4000);
  ok(/Supplier orders/i.test(await txt(a, '#gc-pj-sh')) && !/\$/.test(await txt(a, '#gc-pj-sh')), 'back on Subs & materials: the PO is listed, no prices');
  await back(a);

  console.log('6. 💵 Invoices & draws');
  await row(a, 'inv');
  const iv = await txt(a, '#gc-pj-sh');
  ok(/#1001/.test(iv) && /\$9,000/.test(iv) && !/SUB-9|Sub bill/.test(iv), 'the client invoice; the sub\'s bill is not listed', iv.slice(0, 400));
  await SHOT(a, '6_invoices.png');
  await a.page().click('#gc-pj-sh .ft [data-pj="draw"]'); await H.waitFor(a, () => !!document.querySelector('#gc-pj-sh [data-pj-save]'), null, 4000);
  const pre = await a.ev(() => ({ amt: document.querySelector('#gc-pj-sh [data-f="amt"]').value, desc: document.querySelector('#gc-pj-sh [data-f="desc"]').value }));
  if (!pre.amt) await a.page().fill('#gc-pj-sh [data-f="amt"]', '4500');
  if (!pre.desc) await a.page().fill('#gc-pj-sh [data-f="desc"]', 'Rough-in draw');
  await SHOT(a, '6b_ask_for_draw.png');
  await a.page().click('#gc-pj-sh [data-pj-save]');
  const inv = await H.waitFor(a, () => (window._crm.invoices || []).find(i => i.source === 'phone-draw'), null, 6000);
  ok(inv && inv.status === 'draft' && inv.pid === 'P1' && inv.type === 'client' && inv.amt > 0, 'a DRAFT client invoice on the job (it waits in ✅ Approvals)', inv);
  const ivs = await txt(a, '#gc-pj-sh');
  ok(/Invoices \(2\)/i.test(ivs || '') && /draft invoice waiting/i.test(ivs || ''), 'back on Invoices & draws: 2 invoices now, the draft shown as waiting in Approvals', (ivs || '').slice(0, 500));
  await back(a);

  console.log('7. ❓ RFIs · 📐 Estimate & plans');
  await row(a, 'rfi');
  ok(/RFI-1 · Outlet height at island/.test(await txt(a, '#gc-pj-sh')) && /Late/.test(await txt(a, '#gc-pj-sh')), 'the late RFI');
  const nativeSB = await a.ev(() => !!(window._gcSubmittals && window._gcSubmittals.open));
  ok(nativeSB ? await a.ev(() => !!document.querySelector('#gc-pj-sh [data-pj="submittals"]')) : /submittal log is not on this build/i.test(await txt(a, '#gc-pj-sh')), nativeSB ? 'submittals on this build: 📑 Open the submittal log' : 'submittals: not on this build yet (no error)');
  await a.page().click('#gc-pj-sh .ft [data-pj="rfinew"]'); await H.waitFor(a, () => !!document.querySelector('#gc-pj-sh [data-f="subject"]'), null, 4000);
  await a.page().fill('#gc-pj-sh [data-f="subject"]', 'Header size over the opening'); await a.page().fill('#gc-pj-sh [data-f="question"]', 'Is a doubled 2x10 OK?'); await a.page().fill('#gc-pj-sh [data-f="to"]', 'Engineer');
  await SHOT(a, '7_new_rfi.png');
  await a.page().click('#gc-pj-sh [data-pj-save]');
  const rf = await H.waitFor(a, () => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); return p && (p.rfis || []).find(r => r.subject === 'Header size over the opening'); }, null, 8000);
  ok(rf && rf.status === 'open' && rf.n === 'RFI-2' && rf.to === 'Engineer', 'RFI-2 saved on the job', rf);
  { const inCloud = () => ((H.cget('projects') || []).find(x => x.id === 'P1') || {}).rfis || []; let hit = false; for (let i = 0; i < 40 && !hit; i++) { hit = inCloud().some(r => r.subject === 'Header size over the opening'); if (!hit) await H.sleep(500); }
    ok(hit, 'the new RFI reaches the cloud (the office sees it)', inCloud().map(r => [r.n, r.subject])); }
  await H.waitFor(a, () => /RFI-2/.test((document.getElementById('gc-pj-sh') || {}).innerText || ''), null, 4000);
  await SHOT(a, '7b_rfis.png');
  await a.page().click('#gc-pj-sh [data-pj="rfiview:' + rf.id + '"]'); await H.waitFor(a, () => !!document.querySelector('#gc-pj-ra'), null, 4000);
  await a.page().fill('#gc-pj-ra', 'Yes — doubled 2x10 per the engineer'); await a.page().click('#gc-pj-sh [data-pj-ans]');
  const ans = await H.waitFor(a, id => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); const r = p && (p.rfis || []).find(q => q.id === id); return r && r.status === 'answered' ? r : null; }, rf.id, 8000);
  ok(ans && /doubled/.test(ans.answer) && ans.answeredBy === 'Demo PM', 'the answer logged (answered, by me)', ans);
  await back(a);
  await a.ev(() => { window._gcPBEST = window._gcPBEST || {}; window.__pbOrig = window._gcPBEST.plans; window._gcPBEST.plans = () => Promise.resolve([{ id: 'PL1', name: 'Kitchen plan', pid: 'P1', updatedAt: new Date().toISOString(), by: 'Demo Estimator',
    est: { total: 28750, lines: [{ desc: 'Drywall 1/2"', part: 'mat', cost: 512.5, qty: 42, unit: 'sheet', room: 'Kitchen' }, { desc: 'Drywall 1/2" (labor)', part: 'lab', cost: 900, qty: 42, unit: 'sheet', room: 'Kitchen' }, { desc: 'Base cabinets', part: 'mat', cost: 3100, qty: 14, unit: 'lf', room: 'Kitchen' }] } }, { id: 'PL9', name: 'Other job plan', pid: 'P9', est: { lines: [] } }]); });
  await row(a, 'est');
  await H.waitFor(a, () => /Kitchen plan/.test((document.getElementById('gc-pj-sh') || {}).innerText || ''), null, 4000);
  const es = await txt(a, '#gc-pj-sh');
  ok(/Kitchen plan/.test(es) && /Drywall 1\/2" — 42 sheet/.test(es) && /Base cabinets — 14 lf/.test(es) && !/Other job plan/.test(es), 'PlanBuilder plan for this job, read only: items + quantities', es.slice(0, 400));
  ok(!/512|3,?100|900/.test(es) && !/\(labor\)/.test(es), 'no line costs, no labor lines', es.match(/\$[\d,.]+/g));
  await SHOT(a, '7c_estimate_plans.png');
  await back(a);
  await a.ev(() => { if (window.__pbOrig) window._gcPBEST.plans = window.__pbOrig; });

  console.log('8. ☐ Punch · bidding · finished');
  await row(a, 'punch');
  ok(/Touch up paint/.test(await txt(a, '#gc-pj-sh')) && /Open \(1\)/i.test(await txt(a, '#gc-pj-sh')) && /Done \(1\)/i.test(await txt(a, '#gc-pj-sh')), 'open and done punch items');
  ok(/Final walkthrough/.test(await txt(a, '#gc-pj-sh')) && /Closeout papers/.test(await txt(a, '#gc-pj-sh')) && /Warranty/.test(await txt(a, '#gc-pj-sh')), 'Finish the job: 🏁 Final walkthrough · 📦 Closeout papers · 🛡 Warranty');
  await SHOT(a, '8_punch_closeout.png');
  await a.page().click('#gc-pj-sh [data-pj="pdone:PU1"]'); await sleep(700);
  ok(/Open \(0\)/i.test(await txt(a, '#gc-pj-sh')) && /Done \(2\)/i.test(await txt(a, '#gc-pj-sh')), '✓ Done: moved to Done (patch PUNCH2\'s save)');
  await a.page().click('#gc-pj-sh [data-pj="pdone:PU1"]'); await sleep(700);
  ok(/Open \(1\)/i.test(await txt(a, '#gc-pj-sh')), '↺ Reopen: back to Open');
  await a.page().click('#gc-pj-sh [data-pj="closeout"]'); await sleep(900);
  ok(await a.ev(() => !document.getElementById('gc-pj-sh') && /closeout/i.test(document.body.innerText)), '📦 Closeout papers → patch CLOSEOUT\'s sheet');
  await a.ev(() => { document.querySelectorAll('#gccl-ov,[id*="closeout"],[class*="closeout"]').forEach(e => { if (e.id === 'gccl-ov' || getComputedStyle(e).position === 'fixed') e.remove(); }); });
  ok(await a.ev(() => window._gcPmJob.nexts('P2')[0] === 'est' && window._gcPmJob.nexts('P3')[0] === 'close'), 'a bidding job → Make the estimate; a finished job → Send the closeout papers');

  console.log('9. ✅ Approvals · the APM · nothing sent');
  await a.ev(() => { window.__inb = null; window._gcPmJob.inbox = pid => { window.__inb = pid || 'all'; }; });
  await a.ev(() => { window._gcPmJob.open('subs', 'P1'); }); await sleep(300);
  await a.ev(() => { const b = document.createElement('button'); b.setAttribute('data-pj', 'appr'); b.setAttribute('data-pid', 'P1'); b.id = 'pj-t-appr'; document.querySelector('#gc-pj-sh .bd').appendChild(b); });
  await a.page().click('#pj-t-appr');
  ok(await a.ev(() => window.__inb === 'P1'), 'a plugged-in inbox (window._gcPmJob.inbox) gets the tap, with the job');
  await a.ev(() => { window._gcPmJob.inbox = null; window.__ib = 0; window.__ibOrig = window._gcInbox; window._gcInbox = { open: () => { window.__ib++; } }; window._gcPmJob.open('subs', 'P1'); }); await sleep(300);
  await a.ev(() => { const b = document.createElement('button'); b.setAttribute('data-pj', 'appr'); b.setAttribute('data-pid', 'P1'); b.id = 'pj-t-appr3'; document.querySelector('#gc-pj-sh .bd').appendChild(b); });
  await a.page().click('#pj-t-appr3');
  ok(await a.ev(() => window.__ib === 1), 'patch APPRINBOX\'s inbox (window._gcInbox.open) when it is on the build');
  await a.ev(() => { delete window._gcInbox; });   /* r228: APPRINBOX is on the build now — hide its inbox for the "otherwise" case, put it back after */
  await a.ev(() => { window._gcPmJob.inbox = null; window.__tab = 0; const t = document.querySelector('#gc-fh-tabs [data-t="appr"]'); if (t) t.addEventListener('click', () => { window.__tab++; }, true); window._gcPmJob.open('subs', 'P1'); });
  await sleep(300);
  await a.ev(() => { const b = document.createElement('button'); b.setAttribute('data-pj', 'appr'); b.setAttribute('data-pid', 'P1'); b.id = 'pj-t-appr2'; document.querySelector('#gc-pj-sh .bd').appendChild(b); });
  await a.page().click('#pj-t-appr2'); await sleep(600);
  ok(await a.ev(() => window.__tab === 1), 'otherwise → the bottom bar\'s own ✅ Approvals tab');
  await a.ev(() => { if (window.__ibOrig) window._gcInbox = window.__ibOrig; });
  ok(a.errs.length === 0 && a.dialogs.length === 0, 'PM phone: no page errors, no dialogs', { e: a.errs, d: a.dialogs });
  const sent = a.fn.slice(FN0).filter(f => /sms|text|twilio|send-email|notify|mail/i.test(f.name) && (f.method !== 'GET') && /send|post|notify|text|mail/i.test(JSON.stringify(f.body || '').slice(0, 300)) && !/"(list|read|get|poll|status|inbox|threads?)"/i.test(JSON.stringify(f.body || '').slice(0, 200)));
  ok(!sent.length, 'nothing sent by the PM\'s taps (no text / e-mail / notice calls)', sent.map(f => [f.name, f.method, JSON.stringify(f.body).slice(0, 120)]));
  if (await a.ev(() => !!(window._gcSubmittals && window._gcSubmittals.open))) {
    const e0 = a.errs.length;
    await a.ev(() => window._gcPmJob.open('rfi', 'P1')); await sleep(300);
    await a.page().click('#gc-pj-sh [data-pj="submittals"]'); await sleep(1500);
    ok(await a.ev(() => !document.getElementById('gc-pj-sh') && /submittal/i.test(document.body.innerText)), '📑 Open the submittal log → patch SUBMITTALS\' screen for the job');
    ok(a.errs.length === e0 && a.dialogs.length === 0, '…no errors, no dialogs', a.errs.slice(e0));
    await SHOT(a, '7d_submittals.png');
  }
  await a.close(); OPEN.splice(OPEN.indexOf(a), 1);

  const b = await phone(APM, 'apm-phone');
  ok(await b.ev(() => window._gcPmJob.on() && !!document.querySelector('.gc-pj-home [data-pid="P1"]')), 'the APM (by role): the same Home block with the job he is on');
  await openJob(b, 'P1');
  ok(await b.ev(() => [...document.querySelectorAll('.gc-pj-this .gc-pj-r')].map(x => x.dataset.pj).join() === 'sheet:subs,sheet:rfi,sheet:punch,sheet:est' && !/estimate|budget|change order|invoice/i.test(document.querySelector('.gc-pj-this').innerText)), 'the APM: the same rows without the money ones; Estimate & plans is Plans (patch APMJOBSCREENS)');
  await SHOT(b, '9_apm_job.png');
  ok(b.errs.length === 0 && b.dialogs.length === 0, 'APM phone: no page errors, no dialogs', { e: b.errs, d: b.dialogs });

  console.log('10. the desk: the job\'s RFIs + moving old hub RFIs (one tap)');
  const LEG = JSON.stringify([{ id: 'HBOLD1', subject: 'Window header detail', desc: 'Need the header spec', from: 'Old Super', date: '2026-11-02', status: 'open', response: '' }, { id: 'HBOLD2', subject: 'Tile layout', desc: 'Start point?', from: 'Old Super', date: '2026-11-03', status: 'closed', response: 'Center of the room' }]);
  const d = await H.computer('owner-desk', { build, viewport: { width: 1440, height: 900 }, init: `try{ if(!localStorage.getItem('gc_hub_P1_rfis')) localStorage.setItem('gc_hub_P1_rfis', ${JSON.stringify(LEG)}); }catch(e){}` }); OPEN.push(d);
  try { const cdp = await d.page().context().newCDPSession(d.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }); } catch (e) {}
  await H.signIn(d, OW, 9000);
  await H.waitFor(d, () => !!document.getElementById('gc-pj-mv'), null, 60000);
  await H.waitFor(d, () => (((window._crm.projects || []).find(x => x.id === 'P1') || {}).rfis || []).length >= 2, null, 20000); await sleep(3000);   /* the desk has the phone's RFI before the tap */
  const mv = await d.ev(() => (document.getElementById('gc-pj-mv') || {}).innerText || '');
  ok(/2 old RFIs/.test(mv) && /Move 2 old RFIs to the job/.test(mv), 'a browser with old hub RFIs: one offer — "Move 2 old RFIs to the job" (nothing moved by itself)', mv);
  ok(await d.ev(() => !((window._crm.projects || []).find(x => x.id === 'P1').rfis || []).some(r => r.legacyId)), '…nothing moved before the tap');
  await SHOT(d, '10_desk_move_offer.png');
  await d.page().click('#gc-pj-mv [data-mv-go]');
  const moved = await H.waitFor(d, () => { const r = ((window._crm.projects || []).find(x => x.id === 'P1') || {}).rfis || []; return r.filter(x => x.legacyId).length === 2 ? r : null; }, null, 10000);
  ok(moved && moved.find(r => r.legacyId === 'HBOLD2').status === 'closed' && /Center/.test(moved.find(r => r.legacyId === 'HBOLD2').answer) && moved.filter(r => !r.legacyId).length >= 2, 'moved onto the job (status / answer kept; the phone\'s RFIs kept)', moved && moved.map(r => [r.n, r.subject, r.status]));
  ok(await d.ev(() => !!localStorage.getItem('gc_hub_P1_rfis') && !!localStorage.getItem('gc_hub_P1_rfis_moved') && window._gcPmJob.legacy('P1') === 0), 'the old copy is kept (marked moved), no second offer');
  await d.ev(() => window._gcJobDashboard('P1'));
  await H.waitFor(d, () => !!document.querySelector('#_gcJobDash .gc-pj-desk'), null, 10000); await sleep(800);
  const dk = await d.ev(() => { const b = document.querySelector('#_gcJobDash .gc-pj-desk'); if (!b) return null; b.scrollIntoView({ block: 'center' }); return b.innerText.replace(/\s+/g, ' '); });
  ok(dk && /RFIs \(4\)/i.test(dk) && /Header size over the opening/.test(dk) && /Window header detail/.test(dk), 'the desktop job screen: the same RFI list (phone + moved ones)', dk && dk.slice(0, 300));
  await sleep(300); await SHOT(d, '10b_desk_job_rfis.png');
  ok(d.errs.length === 0 && d.dialogs.length === 0, 'desk: no page errors, no dialogs', { e: d.errs, d: d.dialogs });
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const c of OPEN) try { await c.close(); } catch (e) {}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
