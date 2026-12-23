// test_QELINES.mjs <build-dir> — patch QELINES (owner 12/22): the simple estimate builder on a computer and a phone, by line items; a new
// or changed product / labor price is kept for the next bid (a bid item is not); easy save + edit; templates; one-tap GrayCo proposal.
// Does what a person does, then reloads on ANOTHER computer / phone and checks it is really there. Made-up people, jobs and prices.
import { pathToFileURL } from 'url'; import path from 'path';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), build = path.resolve(process.argv[2] || '.'), sleep = H.sleep, ONLY = (process.env.PART || 'ABCD');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'), PM = Object.keys(ACC).find(k => ACC[k].name === 'Demo PM'), EST = Object.keys(ACC).find(k => ACC[k].name === 'Demo Estimator'), now = new Date().toISOString();
const list = k => { let v = H.cget(k); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return Array.isArray(v) ? v : []; };
function world(estRole){
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u-est', name: 'Demo Estimator', email: EST, role: estRole || 'Estimator', active: true }]);
  H.cset('projects', [{ id: 'P1', name: 'Sample Reroof', client: 'Sample Homeowner', address: '123 Sample St, Memphis, TN 38117', type: 'Residential', pm: 'Demo PM', apm: 'Demo Estimator', estimator: 'Demo Estimator', status: 'Estimate', po: 'PO-Q1', autoPO: 'PO-Q1', updatedAt: now },
    { id: 'P2', name: 'Sample Southaven Job', client: 'Second Homeowner', address: '9 Test Rd, Southaven, MS 38671', type: 'Residential', pm: 'Demo PM', estimator: 'Demo Estimator', status: 'Estimate', po: 'PO-Q2', autoPO: 'PO-Q2', updatedAt: now }]);
  H.cset('estimates', [{ id: 'OLDQ', pid: 'P1', name: 'Old phone estimate', client: 'Sample Homeowner', source: 'quick', status: 'Draft', totalCharge: 5000, savedAt: now, updatedAt: now, createdAt: now, lines: [{ id: 'a', desc: 'Roofing', qty: 1, cost: 5000, charge: 5000, mult: '1', type: 'sub' }], quick: { v: 1, starter: 'q-roof', overview: { project: 'Old phone estimate' }, sections: [{ trade: 'Roofing', price: '5000', lines: [{ t: 'New roof', v: [] }] }] } }]);
  H.cset('__est__gc_rates_v3', JSON.stringify([{ id: 'R1', desc: 'Architectural shingles', cost: 95, unit: 'SQ', type: 'material', cat: 'Roofing' }, { id: 'R2', desc: 'Shingle install labor', cost: 65, unit: 'SQ', type: 'labor', cat: 'Roofing' }]));
  for (const k of ['leads', 'customers', 'invs', 'cos', 'projectDocs']) H.cset(k, []);
}
async function comp(n, who, ph){
  const A = await H.computer(n, ph ? { build, mobile: true } : { build, viewport: { width: 1440, height: 900 } }); await H.signIn(A, who, 9000);
  await H.waitFor(A, () => !!(window._gcQuickEst && window._gcPBEST && (window._crm && window._crm.projects || []).length), null, 60000); await sleep(2500); return A;
}
const q = '#gc-qe ', st = A => A.ev(() => window._gcQuickEst.state()), msg = A => A.ev(() => (document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent || '');
const btn = (A, k) => A.page().click(q + '[data-qe="' + k + '"]');
async function type(A, k, t){ const P = A.page(); if (!(await P.$(q + '[data-qe-lt="' + k + '"]'))) await P.click(q + '[data-qe="add"][data-k="' + k.split(':')[0] + '"]'); await P.click(q + '[data-qe-lt="' + k + '"]'); await P.keyboard.type(t); await sleep(120); }
async function item(A, k, o){ const P = A.page(); if (!(await P.$(q + '[data-qe-i="k"][data-k="' + k + '"]'))) { if (await P.$(q + '[data-qe="done"]')) await P.click(q + '[data-qe="done"]'); await P.click(q + '[data-qe="item"][data-k="' + k + '"]'); }
  if (o.k) await P.selectOption(q + '[data-qe-i="k"][data-k="' + k + '"]', o.k); if (o.u) await P.selectOption(q + '[data-qe-i="u"][data-k="' + k + '"]', o.u); for (const f of ['q', 'c']) if (o[f] != null) await P.fill(q + '[data-qe-i="' + f + '"][data-k="' + k + '"]', String(o[f])); await sleep(100); }
const listPage = async A => { for (let i = 0; i < 3; i++) { await A.ev(() => { window._setView('estbuilder'); try { window._gcEST3.mode('list'); } catch (e) {} }); if (await H.waitFor(A, () => { const b = document.querySelector('#gc-est3-list [data-l=new]'); return !!(b && b.offsetParent); }, null, 9000)) return; } };
const inCloud = async (A, f, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 45000)) { if (f()) return true; await A.ev(() => { try { window._gcPushAll && window._gcPushAll(); } catch (e) {} }); await sleep(1500); } return false; };
const r2 = n => Math.round(n * 100) / 100;
try {
if (ONLY.includes('A')) {
  console.log('A. a computer: line items, save, the price list, the other computer, the proposal'); world(); const A = await comp('OWN', ADM), P = A.page(); await listPage(A);
  const hb = await A.ev(() => [...document.querySelectorAll('#gc-est3-list .hd button')].filter(b => b.offsetParent).map(b => [b.textContent.trim(), Math.round(b.getBoundingClientRect().height)]));
  ok(hb.length === 3 && /New estimate/.test(hb[0][0]) && /Templates/.test(hb[1][0]) && /More/.test(hb[2][0]) && new Set(hb.map(b => b[1])).size === 1, 'Estimates: only ＋ New estimate, 📋 Templates, ⋯ More — one size', hb);
  await P.click('#gc-est3-list [data-l=more]'); await sleep(300); const mm = await A.ev(() => document.body.innerText); ok(/Full estimate builder/.test(mm) && /Inbound bids/.test(mm) && /Rate book/.test(mm) && /Copy from a similar job/.test(mm), '⋯ More has the full builder, inbound bids, rate book, copy'); await P.keyboard.press('Escape'); await P.mouse.click(5, 895); await sleep(200);
  await P.click('#gc-est3-list [data-l=new]'); await sleep(1500);
  const pg = await A.ev(() => { const o = document.getElementById('gc-qe'), i = o && o.querySelector('.in').getBoundingClientRect(); return o && { desk: o.className, w: i.width, x: i.left, bg: getComputedStyle(o).backgroundColor, sw: o.querySelector('.in').scrollWidth <= o.querySelector('.in').clientWidth, btn: [...o.querySelectorAll('.hd .b')].map(b => b.textContent) }; });
  ok(pg && pg.desk === 'desk' && pg.w > 1400 && pg.x === 0 && pg.sw && pg.btn.length === 4, 'a page, not a pop-up; 4 buttons: back, Save, Make proposal, Send', pg);
  await P.selectOption('#gc-qe-job', 'p:P1'); await P.click(q + '[data-qe-st="q-blank"]'); await sleep(300); await P.fill(q + '[data-qe-tr="0"]', 'Roofing');
  await type(A, '0:0', 'shingles arch'); const sg = await A.ev(() => [...document.querySelectorAll('#gc-qe [data-qe=pick]')].map(b => b.textContent)); ok(sg.some(t => /Architectural shingles\$95\.00 \/ SQ/.test(t)), 'typing offers our price', sg);
  await P.click(q + '[data-qe=pick]:has-text("Architectural shingles")'); await P.keyboard.type('10'); await item(A, '0:0', { c: 99 });
  await type(A, '0:1', 'Install new ridge vent'); await item(A, '0:1', { k: 'labor', q: 40, u: 'LF', c: 3.5 });
  await type(A, '0:2', 'Gutters by our sub'); await item(A, '0:2', { k: 'sub', q: 1, u: 'LS', c: 1200 });
  await type(A, '0:3', 'Magnet sweep the yard'); await btn(A, 'done');
  const mg = await A.ev(() => +document.getElementById('gc-qe-mg').placeholder), mu = Math.round(1e4 / (1 - mg / 100)) / 1e4, want = r2(r2(990 * 1.0975 * mu) + r2(140 * mu) + r2(1200 * mu)), s1 = await st(A);
  ok(Math.abs(+s1.cur.sections[0].price - want) < 0.02, 'the trade\'s price adds up: material + 9.75% tax, labor, bid item, at our margin', [s1.cur.sections[0].price, want, mg]);
  const tot = await A.ev(() => document.querySelector('[data-qe-total]').textContent); ok(tot === 'Total $' + want.toLocaleString('en-US', { minimumFractionDigits: 2 }), 'the total is at the top', tot);
  await P.click(q + '[data-qe=hide][data-k="0:2"]'); await btn(A, 'save'); await H.waitFor(A, () => /Saved ✓/.test((document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent || ''), null, 9000);
  const m1 = await msg(A); ok(/Saved ✓/.test(m1) && /2 prices kept in the price list/.test(m1), 'Save: 2 prices kept (the changed product + the new labor, not the bid item)', m1);
  const id = (await st(A)).cur.id; ok(await inCloud(A, () => list('estimates').some(e => e.id === id)), 'the estimate is in the office database');
  ok(await inCloud(A, () => list('__est__gc_rates_v3').some(r => /ridge vent/.test(r.desc))), 'the price list is in the office database');
  const rb = list('__est__gc_rates_v3'), g = d => rb.filter(r => r.desc === d);
  ok(g('Architectural shingles').length === 1 && g('Architectural shingles')[0].cost === 99 && g('Install new ridge vent').length === 1 && g('Install new ridge vent')[0].cost === 3.5 && g('Install new ridge vent')[0].type === 'labor' && g('Install new ridge vent')[0].unit === 'LF', 'the product has its new price (no second row), the labor is added', rb.filter(r => /shingles|ridge/i.test(r.desc)).slice(0, 4));
  ok(!rb.some(r => /Gutters by our sub|Magnet/.test(r.desc)) && g('Shingle install labor')[0].cost === 65, 'a bid item and a plain scope line are never kept; other prices are not touched');
  const e1 = list('estimates').find(e => e.id === id); ok(e1.lines.length === 3 && Math.abs(e1.lines.reduce((a, l) => a + l.charge, 0) - e1.totalCharge) < 0.011 && e1.lines[0].type === 'material' && e1.lines[0].qty === 10 && e1.lines[2].type === 'sub' && e1.pid === 'P1', 'a normal estimate: its lines with type, quantity, cost, on the job', e1.lines);
  await btn(A, 'pv'); await sleep(1200); const pt = await A.ev(() => document.querySelector('#gc-qe-pv iframe').contentDocument.body.innerText);
  ok(/GrayCo Construction Services/.test(pt) && /PROPOSAL/.test(pt) && /Architectural shingles/.test(pt) && /Magnet sweep/.test(pt) && pt.includes(want.toLocaleString('en-US', { minimumFractionDigits: 2 })), 'Make proposal: GrayCo\'s paper with the words and the price');
  ok(!/Gutters by our sub/.test(pt) && !/margin|our cost|\$99|3\.50|\b990\b/i.test(pt), 'the paper has no cost, no margin, no line prices, and not the line marked off', pt.match(/.{0,40}(margin|our cost|\$99|Gutters by).{0,40}/i));
  await P.click('#gc-qe-pv [data-pv=x]'); await btn(A, 'x'); await sleep(900); ok(await A.ev(() => !document.getElementById('gc-qe') && document.querySelector('#gc-est3-rows').innerText.includes('Sample Reroof')), 'back to the list, the estimate is there');
  await A.ev(i => window._gcEST3.open(i), id); await sleep(1200); await P.fill(q + '[data-qe-o="scope"]', 'Roof and vent'); await A.ev(() => window._setView('leads')); await H.waitFor(A, () => !document.getElementById('gc-qe'), null, 9000);
  ok(await A.ev(i => !document.getElementById('gc-qe') && (window._gcEstimatesState || window._crm.estimates).find(e => e.id === i).quick.overview.scope === 'Roof and vent', id), 'going to another page any other way: it saves and gets out of the way');
  for (const [how, go] of [['a tap in the left menu', async () => { await P.locator('aside button, nav button').filter({ hasText: /Projects/ }).first().click(); }], ["the browser's Back", async () => { await P.goBack().catch(() => {}); }]]) {
    await A.ev(() => window._setView('leads')); await sleep(900); await A.ev(() => window._setView('estbuilder')); await sleep(1200); await A.ev(i => window._gcEST3.open(i), id); await sleep(1000); const w = 'Roof, ' + how; await P.fill(q + '[data-qe-o="scope"]', w); await go(); await H.waitFor(A, () => !document.getElementById('gc-qe'), null, 9000);
    const z = await A.ev(i => ({ open: !!document.getElementById('gc-qe'), sc: (window._gcEstimatesState || window._crm.estimates).find(e => e.id === i).quick.overview.scope, v: localStorage.getItem('grayco_view') }), id); ok(!z.open && z.sc === w && z.v !== 'estbuilder', how + ': saved, and the page they went to shows', z);
  }
  console.log(' the other computer (a different person)');
  const B = await comp('EST', EST), Q = B.page(); await listPage(B); await H.waitFor(B, i => !!document.querySelector('#gc-est3-rows .r[data-id="' + i + '"], #gc-est3-rows [data-g]'), id, 20000);
  await B.ev(() => { document.querySelectorAll('#gc-est3-rows [data-g]').forEach(g => g.click()); }); await sleep(500); const rowb = await B.ev(i => { const r = document.querySelector('#gc-est3-rows .r[data-id="' + i + '"]'); return r && [...r.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.textContent); }, id); ok(rowb && rowb.length === 3 && /Edit/.test(rowb[0]) && /PDF/.test(rowb[1]), 'a row: Edit, PDF, ⋯', rowb);
  await Q.click('#gc-est3-rows .r[data-id="' + id + '"] [data-ac=open]'); await sleep(1500); const s2 = await st(B);
  ok(s2.open && s2.cur.id === id && s2.cur.sections[0].lines.length === 4 && s2.cur.sections[0].lines[0].i.c === '99' && s2.cur.sections[0].lines[1].i.q === '40' && s2.cur.sections[0].lines[2].h === 1 && Math.abs(+s2.cur.sections[0].price - want) < 0.02, '✏ Edit opens it in the same form with everything', s2.cur && s2.cur.sections);
  await Q.fill(q + '[data-qe-i=q][data-k="0:0"]', '12'); await btn(B, 'x'); await H.waitFor(B, () => !document.getElementById('gc-qe'), null, 9000);
  const w2 = r2(r2(1188 * 1.0975 * mu) + r2(140 * mu) + r2(1200 * mu)); ok(await inCloud(B, () => { const e = list('estimates').find(x => x.id === id); return e && Math.abs(e.totalCharge - w2) < 0.02; }), 'changed the quantity and just went back: it saved by itself', [w2, (list('estimates').find(x => x.id === id) || {}).totalCharge]);
  ok(list('estimates').filter(e => e.quick && e.id !== 'OLDQ').length === 1, 'still one estimate, not a copy');
  await Q.click('#gc-est3-list [data-l=new]'); await sleep(1500); await type(B, '0:0', 'ridge vent'); const sg2 = await B.ev(() => [...document.querySelectorAll('#gc-qe [data-qe=pick]')].map(b => b.textContent)); ok(sg2.some(t => /Install new ridge vent\$3\.50 \/ LF/.test(t)), 'the next bid, another person: the labor price is offered', sg2);
  ok(!A.errs.length && !B.errs.length && !A.dialogs.length && !B.dialogs.length, 'no page errors, no pop-ups', [A.errs.slice(0, 2), B.errs.slice(0, 2), A.dialogs, B.dialogs]); await A.close(); await B.close();
}
if (ONLY.includes('B')) {
  console.log('B. templates, own price, Mississippi, the full builder'); world(); const A = await comp('EST', EST), P = A.page(); await listPage(A); await P.click('#gc-est3-list [data-l=new]'); await sleep(1500);
  await P.selectOption('#gc-qe-job', 'p:P2'); await P.click(q + '[data-qe-st="q-blank"]'); await sleep(200); await P.fill(q + '[data-qe-tr="0"]', 'Roofing'); await type(A, '0:0', 'shingle install'); await P.click(q + '[data-qe=pick]:has-text("Shingle install labor")'); await P.keyboard.type('20');
  const mg = await A.ev(() => +document.getElementById('gc-qe-mg').placeholder), ms = r2(1300 * 1.035 / (1 - mg / 100)), p1 = +(await st(A)).cur.sections[0].price; ok(Math.abs(p1 - ms) < 0.1, 'a Mississippi job: the 3.5% contractor tax is in the cost', [p1, ms]);
  await P.fill('#gc-qe-mg', '20'); await sleep(150); ok(Math.abs(+(await st(A)).cur.sections[0].price - 1300 * 1.035 / 0.8) < 0.1, 'a margin of its own for this estimate');
  await P.fill(q + '[data-qe-price="0"]', '3000'); await sleep(150); await P.fill(q + '[data-qe-i=q][data-k="0:0"]', '22'); await sleep(150); ok((await st(A)).cur.sections[0].price === '3000' && /Use the lines/.test(await A.ev(() => document.querySelector('[data-qe-cs]').innerText)), 'a typed price stays; "Use the lines" is offered');
  await btn(A, 'tpladd'); await P.fill('#gc-qe-tn', 'Our shingle job'); await btn(A, 'tplsave'); await H.waitFor(A, () => /Template saved/.test((document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent || ''), null, 8000); const tp = H.cget('gc_quickest_tpls'), tr = tp && (tp.list || JSON.parse(tp).list).find(x => x.name === 'Our shingle job');
  ok(tr && tr.sections[0].lines[0].k === 'labor' && tr.sections[0].lines[0].u === 'SQ' && !/65|3000/.test(JSON.stringify(tr.sections)), 'an estimator saves it as a template: type and unit, no price in it', tr && tr.sections);
  await btn(A, 'save'); await H.waitFor(A, () => /Saved ✓/.test((document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent || ''), null, 9000); const id = (await st(A)).cur.id, e = await A.ev(i => (window._gcEstimatesState || window._crm.estimates).find(x => x.id === i), id); ok(e.totalCharge === 3000 && e.lines.length === 1 && e.lines[0].type === 'labor' && e.lines[0].charge === 3000, 'the typed price is the total', e.lines);
  await btn(A, 'full'); await H.waitFor(A, () => { const n = document.getElementById('ej-name'); return !!(n && n.offsetParent && n.value); }, null, 15000); await sleep(1500);
  const fb = await A.ev(() => ({ n: lines.length, t: Math.round(lines.reduce((a, l) => a + lineCharge(l), 0) * 100) / 100, qe: !!document.getElementById('gc-qe') })); ok(!fb.qe && fb.n === 1 && Math.abs(fb.t - 3000) < 0.05, 'the full builder opens it with the same line and total', fb);
  await listPage(A); await P.click('#gc-est3-list [data-l=new]'); await sleep(1500); await P.click(q + '[data-qe-st]:has-text("Our shingle job")'); await sleep(400); const l0 = (await st(A)).cur.sections[0].lines[0]; ok(l0.i && l0.i.c === '65' && l0.i.q === '' && l0.i.u === 'SQ', 'the template starts the next one: today\'s price from the list, the quantity is asked', l0);
  await P.selectOption('#gc-qe-job', 'p:P1'); await btn(A, 'send'); ok(/still needs a quantity/.test(await msg(A)), 'Send waits for the missing quantity', await msg(A));
  await A.ev(() => window._gcQuickEst.close()); await A.ev(() => window._gcEST3.open('OLDQ')); await sleep(1200); const o = await st(A); ok(o.open && o.cur.id === 'OLDQ' && o.cur.sections[0].price === '5000', 'an older quick estimate opens with its price as it was', o.cur);
  await A.ev(() => { window._gcQuickEst.close(); const e = (window._gcEstimatesState || window._crm.estimates).find(x => x.id === 'OLDQ'); e.totalCharge = 7777; }); await A.ev(() => window._gcEST3.open('OLDQ')); await sleep(1200); ok(!(await st(A)).open, 'one changed later in the full builder opens there, so nothing is lost');
  ok(!A.errs.length && !A.dialogs.length, 'no page errors, no pop-ups', [A.errs.slice(0, 3), A.dialogs]); await A.close();
}
if (ONLY.includes('C')) {
  console.log('C. a PM\'s phone'); world(); const A = await comp('PM', PM, true), P = A.page(); await A.ev(() => window._gcQuickEst.open({ pid: 'P1' })); await sleep(1800); await A.ev(() => window._gcQuickEst.close()); await A.ev(() => window._gcQuickEst.open({ leadId: '' })); await sleep(1200);
  await P.selectOption('#gc-qe-job', 'p:P1'); await P.click(q + '[data-qe-st="q-blank"]'); await sleep(300); const bare = await A.ev(() => !document.querySelector('#gc-qe [data-qe-it]')); ok(bare, 'the phone stays basic: no item boxes until asked');
  await type(A, '0:0', 'Replace pipe boot'); await item(A, '0:0', { k: 'labor', q: 3, u: 'EA', c: 45 }); const w = await A.ev(() => [document.documentElement.scrollWidth, innerWidth, document.querySelector('#gc-qe .in').scrollWidth, document.querySelector('#gc-qe .in').clientWidth]); ok(w[0] <= w[1] && w[2] <= w[3], 'fits the phone', w);
  await btn(A, 'save'); await H.waitFor(A, () => /kept in the price list/.test((document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent || ''), null, 9000); ok(await inCloud(A, () => list('__est__gc_rates_v3').some(r => r.desc === 'Replace pipe boot' && r.cost === 45)), 'a PM\'s labor price reaches the company price list');
  ok(list('__est__gc_rates_v3').some(r => r.desc === 'Architectural shingles' && r.cost === 95), 'nothing else in the price list changed or was lost', list('__est__gc_rates_v3').length);
  ok(!A.errs.length && !A.dialogs.length, 'no page errors, no pop-ups', [A.errs.slice(0, 3), A.dialogs]); await A.close();
}
if (ONLY.includes('D')) {
  console.log('D. an APM (no costs) + leaving without a job'); world('Assistant Project Manager'); const A = await comp('APM', EST), P = A.page(); await A.ev(() => window._gcQuickEst.open({ pid: 'P1' })); await sleep(1500);
  await A.ev(() => window._gcQuickEst.close()); await A.ev(() => window._gcEST3.newEst()); await sleep(1500); await type(A, '0:0', 'shingles'); const n = await A.ev(() => { const o = document.getElementById('gc-qe'); return o && { it: o.querySelectorAll('[data-qe-it],#gc-qe-mg,[data-qe=pick]').length, t: /margin|our cost/i.test(o.innerText), role: window._gcQuickEst.state().role, me: (window._gcMeNow || {}).role }; }); ok(n && n.it === 0 && !n.t, 'an APM sees no costs, margin or price list', n);
  await A.close(); world(); const B = await comp('OWN2', ADM), Q = B.page(); await B.ev(() => window._gcEST3.newEst()); await sleep(1500); await Q.click(q + '[data-qe-st="q-blank"]'); await type(B, '0:0', 'Paint the den'); await item(B, '0:0', { k: 'labor', q: 1, u: 'EA', c: 100 }); await btn(B, 'x'); await sleep(400);
  ok(/Not saved yet/.test(await msg(B)) && (await st(B)).open, 'leaving with no job picked: it says so and keeps the work', await msg(B)); await btn(B, 'x'); await sleep(400); ok(!(await st(B)).open, 'a second tap leaves'); ok(!B.errs.length && !B.dialogs.length, 'no page errors, no pop-ups', [B.errs, B.dialogs]); await B.close();
}
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
console.log(`QELINES ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
