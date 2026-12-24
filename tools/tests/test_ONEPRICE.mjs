// test_ONEPRICE.mjs <build-dir> — patch ONEPRICE (owner 12/23): "I added a proposal in estimate and attached it … didn't read the one final price …
// don't have lines after each line item for pricing … project exclusions should be below the proposal amount" · "be able to edit it from this screen
// too once we pop out a proposal" · "enter a custom draw schedule by % … make sure it works with % in CRM" · "all info … saving as we type".
// Made-up customer, job and prices.
import { pathToFileURL } from 'url'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), ER = require(path.resolve('netlify/functions/estimate-read.js'))._t;
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), build = path.resolve(process.argv[2] || '.'), sleep = H.sleep;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'), now = new Date().toISOString();
const list = k => { let v = H.cget(k); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return Array.isArray(v) ? v : []; };
const PAPER = ['GrayCo Construction Services', 'PROPOSAL', 'Project: Sample Attic Build Out', 'Location: 12 Sample St, Memphis, TN 38117', 'Submitted To: Alex Sample', 'Scope of Work and Pricing', '1. Framing', 'Frame the attic knee walls', 'Install blocking for the closet', '2. Drywall', 'Hang and finish drywall in the attic', 'The total amount of this Proposal is: $18,450.00', 'Project Exclusions', 'Painting is not included', 'Notes', 'This proposal is good for 30 days'].join('\n');
const SAID = { customer_name: 'Alex Sample', job_address: '12 Sample St, Memphis, TN 38117', project: 'Sample Attic Build Out', their_total: 18450, exclusions: ['Painting is not included'],
  sections: [{ trade: 'Framing', price: null, lines: [{ description: 'Frame the attic knee walls', quantity: null, kind: 'labor', price: null }, { description: 'Install blocking for the closet', quantity: null, kind: 'labor', price: null }] }, { trade: 'Drywall', price: 9999, lines: [{ description: 'Hang and finish drywall in the attic', quantity: null, kind: 'labor', price: null }] }] };
{ const r = ER.judge(SAID, PAPER); ok(r.theirTotal === 18450 && r.sections[1].price === null, 'server: the written total is kept, a trade price that is not on the paper is dropped', [r.theirTotal, r.sections.map(x => x.price)]); }
H.onFn('estimate-read', ({ body }) => ({ ok: true, read: ER.judge(SAID, body.text || PAPER) }));
H.resetCloud(); H.cset('users', [{ id: 'u-own', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Sample Attic', client: 'Alex Sample', clientPhone: '901-555-0142', address: '12 Sample St, Memphis, TN 38117', type: 'Residential', status: 'Estimate', po: 'PO-1', autoPO: 'PO-1', updatedAt: now, createdAt: now }]);
for (const k of ['leads', 'customers', 'invs', 'cos', 'projectDocs', 'estimates']) H.cset(k, []);
H.cset('__est__gc_rates_v3', JSON.stringify([]));
const q = '#gc-qe ', shot = async (A, n) => { if (process.env.GC_SHOTS) await A.page().screenshot({ path: process.env.GC_SHOTS + '/oneprice_' + n + '.png' }).catch(() => {}); };
async function comp(n, ph){ const A = await H.computer(n, ph ? { build, mobile: true } : { build, viewport: { width: 1440, height: 900 } }); await H.signIn(A, ADM, 9000); await H.waitFor(A, () => !!(window._gcEST3 && window._gcPropTerms && window._gcQuickEst && ((window._crm || {}).projects || []).length), null, 60000); return A; }
const S = A => A.ev(() => { const c = window._gcQuickEst.cur(); return c && JSON.parse(JSON.stringify({ id: c.id, pid: c.pid, total: c.total, exc: c.exc, overview: c.overview, sections: c.sections, dirty: c.dirty, sched: c.sched, schedKey: c.schedKey, pt: c.pt })); });
const paper = A => A.ev(() => { const f = document.querySelector('#gc-qe-pv iframe'); return f && f.contentDocument && f.contentDocument.body ? f.contentDocument.body.innerText : ''; });
const cloud = async (id, f) => { const t0 = Date.now(); for (let i = 0; i < 40; i++) { const e = list('estimates').find(x => x.id === id); if (e && f(e)) { console.log('   in the cloud after ' + Math.round((Date.now() - t0) / 1000) + ' s'); return e; } await sleep(1200); } return list('estimates').find(x => x.id === id) || null; };
try {
  const A = await comp('OWN'), P = A.page();
  if (!process.env.PART || process.env.PART === '1') {
  await A.ev(() => window._gcQuickEst.open({ pid: 'P1' })); await sleep(900);
  if (!await A.ev(() => !!document.querySelector('#gc-qe [data-ea-text]'))) { await P.click(q + '[data-ea="again"]'); await sleep(300); }
  await P.fill(q + '[data-ea-text]', PAPER); await P.click(q + '[data-ea="read"]'); await H.waitFor(A, () => (window._gcQuickEst.cur() || { sections: [] }).sections.length === 2, null, 20000); await sleep(2600);
  let c = await S(A); ok(+c.total === 18450 && c.sections.every(x => !x.price), 'our own proposal, attached: its one final price is read, no trade gets a price', [c.total, c.sections.map(x => x.price)]);
  ok(!!c.id && !c.dirty, 'it saved by itself (no Save pressed)', [c.id, c.dirty]); await shot(A, 'form');
  await P.click(q + '[data-qe="pv"]'); await sleep(1600); let t = await paper(A); await shot(A, 'paper');
  ok(/total amount of this Proposal is: \$18,450\.00/.test(t), 'the proposal shows the one total', (/total amount[^\n]*/.exec(t) || [])[0]); ok(!/_{4,}/.test(t.split(/total amount/i)[0]), 'no blank price lines after the items', t.split(/total amount/i)[0].slice(-400));
  const iT = t.search(/total amount of this Proposal/i), iX = t.search(/project exclusions/i); ok(iX > iT && iX - iT < 160 && (t.match(/Painting is not included/g) || []).length === 1, 'Project Exclusions are right under the amount, once', [iT, iX, (t.match(/Painting is not included/g) || []).length]);
  /* type on the proposal */
  const fr = () => P.frameLocator('#gc-qe-pv iframe');
  await fr().locator('ul.items li[data-pv-e]').first().click(); await P.keyboard.press('End'); await P.keyboard.type(' and ceiling'); await fr().locator('h2').first().click().catch(() => {}); await sleep(1500);
  c = await S(A); t = await paper(A); ok(c.sections[0].lines.some(l => /Frame the attic knee walls and ceiling/.test(l.t)) && /knee walls and ceiling/.test(t), 'typing on the proposal changes the line and the paper', c.sections[0].lines.map(l => l.t));
  const tot = fr().locator('.trow [data-pv-e]'); await tot.click(); await P.keyboard.press('Control+A'); await P.keyboard.type('19,000'); await P.keyboard.press('Enter'); await sleep(1500);
  t = await paper(A); ok(/Proposal is: \$19,000\.00/.test(t), 'a new total typed on the proposal', (/total amount[^\n]*/.exec(t) || [])[0]);
  await fr().locator('ul[data-gc-pt-excl] li[data-pv-e]').first().click(); await P.keyboard.press('End'); await P.keyboard.press('Enter'); await P.keyboard.type('Sample: moving furniture'); await fr().locator('h2').first().click().catch(() => {}); await sleep(1500);
  t = await paper(A); c = await S(A); ok(/Sample: moving furniture/.test(t) && /moving furniture/.test(c.exc), 'Enter adds another exclusion on the proposal', c.exc);
  await fr().locator('ul[data-gc-pt-notes] li[data-pv-e]').first().click(); await P.keyboard.press('Control+A'); await P.keyboard.type('Sample: work hours 7 to 4');
  await P.click('#gc-qe-pv [data-pv="x"]'); await sleep(1600); ok(!await A.ev(() => !!document.querySelector('#gc-qe-pv')), 'Back works right after typing'); await shot(A, 'after');
  const id = c.id, e = await cloud(id, e => +e.totalCharge === 19000 && /work hours 7 to 4/.test(JSON.stringify(e))); ok(e && +e.totalCharge === 19000 && /work hours 7 to 4/.test(JSON.stringify(e.propTerms || {})) && !/❓/.test(JSON.stringify(e.lines)), 'all of it is saved for every computer', e && [e.totalCharge, e.propTerms]);
  await P.click(q + '[data-qe="pv"]'); await sleep(1500); t = await paper(A); ok(/work hours 7 to 4/.test(t) && !/[+] price|type the total/.test(t), 'opened again: the same words', t.slice(0, 80)); await P.click('#gc-qe-pv [data-pv="x"]'); await sleep(600);
  /* custom draws by % */
  await P.selectOption(q + '[data-qe-f="skey"]', 'custom'); await sleep(700); const ed = q + '[data-qe-sched] '; await A.ev(() => { const x = document.querySelector('#gc-qe [data-qe-sched]'); if (x) x.scrollIntoView({ block: 'center' }); }); await shot(A, 'draws');
  const rows = await A.ev(() => { const st = window._gcQuickEst.build(); return st.drawPlan && st.drawPlan.rows; }); ok(rows && rows.reduce((a, r) => a + (r.type === 'pct' ? r.v : 0), 0) === 100, 'Custom starts as a schedule that adds up to 100%', rows);
  const at = await A.ev(() => [...document.querySelectorAll('#gc-qe [data-ps-f="at"]')].length); ok(at >= 1, 'each middle payment has "when the job is __% done"', at);
  if (at) { const f = P.locator('#gc-qe [data-ps-f="at"]').first(); await f.fill('30'); await f.press('Tab'); await sleep(2400); }
  const e2 = await cloud(id, e => e.drawPlan && e.drawPlan.key === 'custom' && e.drawPlan.rows.some(r => +r.atPct === 30)); ok(!!e2 && e2.drawPlan.rows.some(r => +r.atPct === 30), 'the schedule is saved with its %', e2 && e2.drawPlan);
  /* typed, page closed, nothing pressed */
  await A.ev(() => window._gcQuickEst.close()); await A.ev(() => window._gcQuickEst.open({})); await sleep(900); await P.click(q + '[data-qe-st="q-blank"]').catch(() => {}); await sleep(300);
  await P.click(q + '[data-qe="add"][data-k="0"]'); await P.keyboard.type('Sample line nobody saved'); await sleep(2500); await P.reload(); await H.waitFor(A, () => !!(window._gcQuickEst && ((window._crm || {}).projects || []).length), null, 60000); await sleep(1500); await A.ev(() => window._gcQuickEst.open({})); await sleep(1000);
  c = await S(A); ok(/nobody saved/.test(JSON.stringify(c.sections)), 'page closed before a customer was picked: what was typed is still there', c.sections); await shot(A, 'kept'); await A.ev(() => window._gcQuickEst.close());
  }
  if (!process.env.PART || process.env.PART === '2') {
  console.log('the full builder: Draw schedule → Custom');
  let up = false; for (let k = 0; k < 3 && !up; k++) { await A.ev(() => window._gcEST3.newEst('P1', { full: true })).catch(() => null); up = !!await H.waitFor(A, () => !!document.querySelector('#ej-pt select'), null, 25000); } await sleep(900);
  if (!await A.ev(() => (document.querySelector('#ej-pt [data-pt-dd]') || {}).getAttribute('aria-expanded') === 'true')) await P.click('#ej-pt [data-pt-dd]'); await sleep(400);
  await A.ev(() => { document.getElementById('nl-desc').value = 'Sample bath remodel'; document.getElementById('nl-cost').value = '10000'; document.getElementById('nl-qty').value = '1'; window.addLine(); }); await sleep(1200);
  await P.selectOption('#ej-pt-draw', 'custom'); await sleep(900); const F = '#ej-pt .gcps ';
  await P.click(F + '[data-ps-a="add"]'); await sleep(700); ok(await P.locator('#ej-pt [data-ps-row]').count() === 4, 'Custom, + Add payment: four payments');
  const put = async (k, i, v) => { const b = P.locator('#ej-pt [data-ps-f="' + k + '"][data-i="' + i + '"]'); await b.fill(v); await b.press('Tab'); await sleep(350); };
  for (const [i, v, at] of [[0, '25'], [1, '25', '30'], [2, '25', '60'], [3, '25']]) { if (at) await put('at', i, at); await put('v', i, v); }
  await sleep(600); await A.ev(() => { const x = document.querySelector('#ej-pt .gcps'); if (x) x.scrollIntoView({ block: 'center' }); }); await shot(A, 'full'); const sum = await A.ev(() => (document.querySelector('#ej-pt [data-ps-sum]') || {}).textContent); ok(/Adds up/.test(sum || ''), '25 / 25 / 25 / 25 adds up', sum);
  let e = null; for (let i = 0; i < 45 && !e; i++) { e = list('estimates').find(x => x && x.drawPlan && x.drawPlan.key === 'custom' && (x.drawPlan.rows || []).length === 4) || null; if (!e) await sleep(1200); }
  ok(!!e && e.drawPlan.rows.map(r => +r.v).join() === '25,25,25,25' && e.drawPlan.rows.some(r => +r.atPct === 30) && e.drawPlan.rows.some(r => +r.atPct === 60), 'saved by itself with the estimate, for every computer', e && e.drawPlan);
  if (e) { const t = await A.ev(id => { const x = (window._gcEstimatesState || window._crm.estimates || []).find(y => y.id === id); return window._gcProposalPaper(x).replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); }, e.id); ok(/25%[^.]{0,40}30%/.test(t) && /25%[^.]{0,40}60%/.test(t), 'the proposal prints it', (/.{60}30%.{160}/.exec(t) || [t.slice(-300)])[0]);
    await A.ev(id => window._gcEST3.open(id, { full: true }), e.id); await sleep(3500); const k = await A.ev(() => (document.getElementById('ej-pt-draw') || {}).value); ok(k === 'custom', 'opened again: still Custom', k); }
  }
} catch (e) { fail++; console.log('  ✗ FAIL crashed ' + (e && e.stack || e)); await Promise.resolve(); }
console.log(`ONEPRICE: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
