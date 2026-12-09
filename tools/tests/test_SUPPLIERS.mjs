// test_SUPPLIERS.mjs [build-dir] [shot-dir] — patch SUPPLIERS, the 🏪 Supplier accounts page, in the browser (offline harness, stubbed cloud,
// MADE-UP data only). Owner 12/9: "make sure all our supplier accounts info is current, our balances office and admin can see, and everything
// double checks with invoices, receipts, POs and shows inconsistencies, fixes them".
//   O. the office: Accounting → 🏪 Supplier accounts → account cards (balance from the statement, "data is N days old", invoices@ ✓/✗),
//      ⚠ Needs a look (✓ applies a fix: the Farrell ticket goes on the picked job; a duplicate is archived, not deleted; ✗ dismisses),
//      By job (status chips), Setup (✓ per supplier), Edit keeps only the last 4 of an account #.
//   A. an owner / admin sees it too.  R. a PM and a field person do not (no button, canUse false).
//   M. phone width: no sideways scroll.  Z. no pop-ups, no page errors.  S. a screenshot (desktop 1440, scale 2).
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); } };
const OFFICE = 'office@grayco-cs.com', ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), PM = 'pm@grayco-cs.com', FIELD = 'field@grayco-cs.com';
H.ACCOUNTS[FIELD] = { id: 'u-field', name: 'Demo Painter', role: 'staff' };
const D = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const T = n => new Date(Date.now() + n * 864e5).toISOString();

function seed(){
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: 'Owner Demo', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-office', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true },
    { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u-field', name: 'Demo Painter', email: FIELD, role: 'Field', active: true }]);
  H.cset('projects', [
    { id: 'PJ1', name: 'Demo Kitchen', client: 'Pat Demo', address: '100 Demo St, Memphis, TN', autoPO: 'T601', status: 'active', pm: 'Demo PM', createdAt: T(-60) },
    { id: 'PJ2', name: 'Lee Bath', client: 'Lee Sample', address: '200 Sample Ave, Memphis, TN', autoPO: 'B202', status: 'active', crew: ['Demo Painter'], createdAt: T(-60) }
  ]);
  H.cset('customers', []); H.cset('subs', []); H.cset('vendors', []);
  H.cset('expenses', [
    { id: 'SE1', vendor: 'Farrell Calhoun', desc: 'House charge ticket (read by the CRM)', amt: 763.86, amount: 763.86, date: D(-7), paidWith: 'charge', receivedBy: 'DEMO PAINTER', category: 'Materials', source: 'field', aiRead: true, createdAt: T(-7) },
    { id: 'SE2', vendor: 'Home Depot', desc: 'Receipt', amt: 64.2, amount: 64.2, date: D(-5), pid: 'PJ1', paidWith: 'card', cardType: 'Visa', cardLast4: '1234', category: 'Materials', createdAt: T(-5) },
    { id: 'SE3', vendor: 'HOME DEPOT #6620', desc: 'Receipt typed in', amt: 64.2, amount: 64.2, date: D(-4), pid: 'PJ1', paidWith: 'card', category: 'Materials', createdAt: T(-4) },
    { id: 'SE4', vendor: "Lowe's", desc: 'Ticket', amt: 120, amount: 120, date: D(-30), invNum: '77001', pid: 'PJ1', paidWith: 'charge', category: 'Materials', createdAt: T(-30) }
  ]);
  H.cset('invs', []);
  H.cset('gc_mail_money', [{ id: 'MM-stmt1', kind: 'statement', at: T(-2), from: 'statements@lowes.com', fromName: "Lowe's", subject: 'Monthly statement', files: [],
    sup: { acct: 'lowes', acctName: "Lowe's Pro", kind: 'statement', stmtDate: D(-3), balance: 200.5, look: [], lines: [{ date: D(-30), invNo: '77001', amount: 120 }, { date: D(-20), invNo: '77002', amount: 80.5 }] } }]);
  H.cset('gc_mail_money_done', {});
  H.cset('gc_automation_pause', { paused: false });
}
H.onFn('bid-inbox', ({ query, body }) => {
  if (query.moneymail && body && body.op === 'done') { const m = H.cget('gc_mail_money_done') || {}; m[body.id] = body.val; H.cset('gc_mail_money_done', m); return { ok: true, done: m }; }
  return query.moneymail ? { ok: true, list: H.cget('gc_mail_money') || [], done: H.cget('gc_mail_money_done') || {} } : { ok: true };
});
async function openAcct(A){
  await H.waitFor(A, () => !!(window._crm && window._setView && window._gcSuppliers && window._gcSuppliersUI), null, 90000);
  await H.waitFor(A, () => (window._crm.expenses || []).length >= 4 && (window._crm.projects || []).length >= 2, null, 60000);
  await A.ev(() => window._setView('taxcenter'));
  await H.waitFor(A, () => !!document.querySelector('#gas-bar'), null, 30000);
}
const msg = A => A.ev(() => { const m = document.querySelector('[data-sup-msg]'); return m ? m.textContent : ''; });
async function settle(A){ await H.sleep(300); try { await H.waitFor(A, () => !!document.querySelector('[data-sup-msg]'), null, 8000); } catch (e) {} await H.sleep(300); }
const exp = (A, id) => A.ev(id => JSON.parse(JSON.stringify((window._crm.expenses || []).find(x => x && x.id === id) || null)), id);
async function issueId(A, re){ return A.ev(src => { const r = new RegExp(src); const c = [...document.querySelectorAll('[data-sup-q]')].find(x => r.test(x.textContent)); return c ? c.getAttribute('data-sup-q') : ''; }, re); }

seed();
console.log('O. the office');
const A = await H.computer('office', { build: BUILD });
await H.signIn(A, OFFICE, 60000);
await openAcct(A);
await H.waitFor(A, () => !!document.getElementById('sup-btn'), null, 20000);
ok(await A.ev(() => !!document.getElementById('sup-btn') && /Supplier accounts/.test(document.getElementById('sup-btn').textContent)), 'O1 Accounting\'s top bar has 🏪 Supplier accounts for the office');
await A.ev(() => document.getElementById('sup-btn').click());
await H.waitFor(A, () => !!document.querySelector('#sup .sp-grid .sp-card'), null, 20000);
const cards = await A.ev(() => [...document.querySelectorAll('#sup .sp-grid .sp-card')].map(c => ({ id: c.getAttribute('data-sup-acc'), t: c.textContent.replace(/\s+/g, ' ') })));
const low = cards.find(c => c.id === 'lowes'), far = cards.find(c => c.id === 'farrell');
ok(cards.length >= 10 && far && cards.some(c => c.id === 'homedepot') && cards.some(c => c.id === 'sherwin') && cards.some(c => c.id === 'ferguson'), 'O2 one card per supplier account (Home Depot, Lowe\'s, Farrell-Calhoun, Ferguson, Sherwin-Williams …)', cards.map(c => c.id));
ok(low && /\$200\.50/.test(low.t) && /statement e-mailed in/.test(low.t) && !/days old/.test(low.t), 'O3 Lowe\'s balance comes from the statement e-mailed in (current)', low && low.t.slice(0, 300));
ok(far && /No balance yet|days old/.test(far.t) && /Charges not billed yet\s*\$763\.86/.test(far.t), 'O4 Farrell: no statement → "data" warning; the house charge counts as owed', far && far.t.slice(0, 400));
// invoices@ ✓ / ✗ marked by staff
await A.ev(() => document.querySelector('.sp-card[data-sup-acc="homedepot"] [data-sup="inv-y"]').click()); await settle(A);
ok((H.cget('gc_supplier_accounts') || { items: {} }).items.homedepot.invoicesToUs === true, 'O5 "invoices go to invoices@?" ✓ is saved (gc_supplier_accounts)');
// Edit: account # keeps only the last 4
await A.ev(() => document.querySelector('.sp-card[data-sup-acc="farrell"] [data-sup="edit"]').click());
await H.waitFor(A, () => !!document.querySelector('.sp-card[data-sup-acc="farrell"] [data-sup-f="acctLast4"]'), null, 5000);
await A.page().fill('.sp-card[data-sup-acc="farrell"] [data-sup-f="acctLast4"]', '9988-7766-5544');
await A.page().fill('.sp-card[data-sup-acc="farrell"] [data-sup-f="terms"]', 'Net 30');
await A.ev(() => document.querySelector('.sp-card[data-sup-acc="farrell"] [data-sup="save"]').click()); await settle(A);
const fa = (H.cget('gc_supplier_accounts') || { items: {} }).items.farrell || {};
ok(fa.acctLast4 === '5544' && fa.terms === 'Net 30' && !/9988/.test(JSON.stringify(H.cget('gc_supplier_accounts'))), 'O6 Edit saves terms; only the last 4 of the account # are kept', fa);
// Needs a look
await A.ev(() => document.querySelector('#sup [data-sup-tab="q"]').click());
await H.waitFor(A, () => document.querySelectorAll('#sup [data-sup-q]').length >= 3, null, 10000);
const qs = await A.ev(() => [...document.querySelectorAll('#sup [data-sup-q]')].map(c => c.getAttribute('data-sup-q')));
ok(qs.some(i => /^stmtmiss:/.test(i)) && qs.some(i => /^nojob:SE1/.test(i)) && qs.some(i => /^dup:/.test(i)), 'O7 ⚠ Needs a look lists the missing invoice (on the statement), the Farrell ticket with no job, the double-entered receipt', qs);
const nj = await issueId(A, 'Which job');
const njText = await A.ev(id => document.querySelector('[data-sup-q="' + id + '"]').textContent, nj);
ok(/picked up by DEMO PAINTER/i.test(njText) && /Lee Bath/.test(njText), 'O8 the ticket question shows who picked it up and their job as a hint', njText.slice(0, 400));
await A.page().selectOption('[data-sup-q="' + nj + '"] [data-sup-pick]', 'PJ2');
await A.ev(id => document.querySelector('[data-sup-q="' + id + '"] [data-sup="apply"]').click(), nj); await settle(A);
const se1 = await exp(A, 'SE1');
ok(se1 && se1.pid === 'PJ2' && se1.paidWith === 'charge', 'O9 ✓ applies the fix: the ticket is on Lee Bath and is still a charge (owed)', se1);
const dp = await issueId(A, 'counted twice');
await A.ev(id => document.querySelector('[data-sup-q="' + id + '"] [data-sup="apply"]').click(), dp); await settle(A);
const se3 = await exp(A, 'SE3');
ok(se3 && se3.archived === true && se3._dupOf === 'SE2' && (await A.ev(() => (window._crm.expenses || []).length)) === 4, 'O10 ✓ merge: the second receipt is archived (kept, not deleted)', se3);
const sm = await issueId(A, 'Missing invoice');
await A.ev(id => document.querySelector('[data-sup-q="' + id + '"] [data-sup="dismiss"]').click(), sm); await settle(A);
const chk = (H.cget('gc_supplier_checks') || { items: {} }).items;
ok(chk[sm] && chk[sm].status === 'dismissed' && !(await A.ev(id => !!document.querySelector('[data-sup-q="' + id + '"]'), sm)), 'O11 ✗ dismisses (saved; gone from the list)', chk[sm]);
// By job
await A.ev(() => document.querySelector('#sup [data-sup-tab="job"]').click()); await H.sleep(300);
const jobs = await A.ev(() => document.querySelector('#sup').textContent.replace(/\s+/g, ' '));
ok(/🧾 Charge – owed/.test(jobs) && /✅ Paid \(Visa …1234\)/.test(jobs) && /📄 Billed/.test(jobs), 'O12 By job: each supplier line with its chip (owed / billed / paid by card …1234)', jobs.slice(0, 600));
// Setup
await A.ev(() => document.querySelector('#sup [data-sup-tab="setup"]').click()); await H.sleep(300);
const setupT = await A.ev(() => document.querySelector('#sup').textContent);
ok(/invoices@grayco-cs\.com/.test(setupT) && /Cust PO#/.test(setupT), 'O13 Setup lists the steps per supplier (Farrell: require Cust PO#)');
await A.ev(() => document.querySelector('#sup .sp-card[data-sup-acc="farrell"] [data-sup="setupdone"]').click()); await settle(A);
ok(((H.cget('gc_supplier_accounts') || { items: {} }).items.farrell || {}).setup.email === true, 'O14 ✓ per supplier is saved');
// phone width
await A.page().setViewportSize({ width: 390, height: 844 });
await A.ev(() => document.querySelector('#sup [data-sup-tab="acc"]').click()); await H.sleep(500);
const ov = await A.ev(() => ({ doc: document.documentElement.scrollWidth, vw: window.innerWidth, sup: (() => { const s = document.getElementById('sup'); return s ? s.scrollWidth - s.clientWidth : -1; })(), wide: (() => { const s = document.getElementById('sup'), R = s.getBoundingClientRect().right; return [...s.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > R + 1).slice(0, 6).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().width) + ' ' + (e.textContent || '').slice(0, 40)); })() }));
ok(ov.sup >= 0 && ov.sup <= 1, 'M1 phone width (390): the page does not scroll sideways', ov);
await A.page().setViewportSize({ width: 1440, height: 900 });
ok(!A.dialogs.length, 'Z1 no pop-ups (alert / confirm)', A.dialogs);
ok(!A.errs.length, 'Z2 no page errors', A.errs);
if (SHOTS || true) {
  const out = SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots';
  fs.mkdirSync(out, { recursive: true });
  try {
    const cdp = await A.ctx.newCDPSession(A.page());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
    await A.ev(() => { document.querySelector('#sup [data-sup-tab="acc"]').click(); window.scrollTo(0, 0); const s = document.getElementById('sup'); if (s) s.scrollIntoView(); });
    await H.sleep(600);
    await A.page().screenshot({ path: path.join(out, 'suppliers.png') });
    await A.ev(() => document.querySelector('#sup [data-sup-tab="q"]').click()); await H.sleep(400);
    await A.page().screenshot({ path: path.join(out, 'suppliers_issues.png') });
    console.log('  (screenshots in ' + out + ')');
  } catch (e) { console.log('  (screenshot skipped: ' + String(e && e.message).slice(0, 120) + ')'); }
}
await A.close();

console.log('A. an owner / admin');
const B = await H.computer('admin', { build: BUILD });
await H.signIn(B, ADMIN, 60000); await openAcct(B);
await H.waitFor(B, () => !!document.getElementById('sup-btn'), null, 20000);
ok(await B.ev(() => !!document.getElementById('sup-btn') && window._gcSuppliersUI.canUse()), 'A1 an owner / admin sees 🏪 Supplier accounts');
ok(!B.errs.length, 'A2 no page errors', B.errs); await B.close();

console.log('R. a PM and a field person do not');
for (const [who, em] of [['pm', PM], ['field', FIELD]]) {
  const C = await H.computer(who, { build: BUILD });
  await H.signIn(C, em, 60000);
  await H.waitFor(C, () => !!(window._crm && window._gcSuppliersUI), null, 90000);
  try { await C.ev(() => window._setView && window._setView('taxcenter')); } catch (e) {}
  await H.sleep(2500);
  const r = await C.ev(() => ({ btn: !!document.getElementById('sup-btn'), can: window._gcSuppliersUI.canUse(), opened: window._gcSuppliersUI.open() }));
  ok(!r.btn && !r.can && !r.opened, 'R ' + who + ': no button, cannot open it', r);
  await C.close();
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
