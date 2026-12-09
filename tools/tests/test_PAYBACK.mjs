// test_PAYBACK.mjs [build-dir] [shot-dir] — patch PAYBACK in the browser (offline harness, stubbed cloud, MADE-UP data only).
// Owner 12/9: "track which cards are ours so if another card is used for our jobs we have a notification to admin and office sometimes an
// employees or office pays cuz we can't and we need to track it to payback".
//   F. an employee's phone: 🧾 Log Expense has "I paid with my own card / cash — pay me back"; ticked → the expense keeps paidOwn + who posted it.
//   O. the office: Accounting → 💵 Pay back → 💳 Company cards (add: only the last 4 kept; archive keeps it); the pay-back list per person
//      (personal card …1234, the ticked one, cash; the company card …9876 is not there); ONE To-Do per purchase for the company, made once,
//      in-app only (no text / push); "Ours" makes a card a company card; mark paid back (date + ADP) → kept (gc_paybacks), the purchase's
//      amount / job unchanged, the history shows it.
//   A. an owner / admin sees it too.  E. the employee sees only their own pay-backs.  R. a PM: no button, cannot open it.
//   M. phone width: no sideways scroll.  Z. no pop-ups, no page errors.  S. a screenshot (desktop 1440, scale 2).
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); } };
const OFFICE = 'office@grayco-cs.com', ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), PM = 'pm@grayco-cs.com', FIELD = 'field@grayco-cs.com';
H.ACCOUNTS[FIELD] = { id: 'u-field', name: 'Demo Painter', role: 'staff' };
const s = v => v == null ? '' : String(v);
const T = n => new Date(Date.now() + n * 864e5).toISOString();
const D = n => T(n).slice(0, 10);
const USERS = [{ id: 'u-own', name: 'Owner Demo', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-office', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true },
  { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'u-field', name: 'Demo Painter', email: FIELD, role: 'Field', active: true }];
const PROJ = [{ id: 'PJ1', name: 'Demo Kitchen', client: 'Pat Demo', address: '100 Demo St, Memphis, TN', autoPO: 'T601', status: 'active', pm: 'Demo PM', crew: ['Demo Painter'], createdAt: T(-60), updatedAt: T(-1) },
  { id: 'PJ2', name: 'Lee Bath', client: 'Lee Sample', address: '200 Sample Ave, Memphis, TN', autoPO: 'B202', status: 'active', pm: 'Demo PM', crew: ['Demo Painter'], createdAt: T(-60), updatedAt: T(-2) }];
const X = (id, o) => Object.assign({ id, type: 'expense', vendor: 'Home Depot', amt: 54.1, amount: 54.1, date: D(0), pid: 'PJ1', category: 'Materials', status: 'approved', source: 'field', at: T(0), enteredAt: T(0), postedBy: 'Demo Painter', postedByEmail: FIELD }, o);
function seed(extra){
  H.resetCloud();
  H.cset('users', USERS); H.cset('projects', PROJ);
  for (const k of ['customers', 'subs', 'vendors', 'invs', 'invoices', 'estimates', 'leads', 'punch', 'timesheets', 'changeOrders', 'gc_expense_approvals']) H.cset(k, []);
  H.cset('expenses', [
    X('E1', { paidWith: 'card', cardType: 'Visa', cardLast4: '1234', aiRead: true }),
    X('E2', { paidWith: 'card', cardType: 'Visa', cardLast4: '9876', amt: 300, amount: 300, vendor: "Lowe's" }),
    X('E3', { paidWith: 'cash', amt: 20, amount: 20, vendor: 'Ace Hardware', pid: 'PJ2' }),
    X('E4', { paidWith: 'cash', amt: 12.5, amount: 12.5, vendor: 'Gas station', postedBy: 'Demo PM', postedByEmail: PM }),
    X('E5', { paidWith: 'card', cardType: 'Mastercard', cardLast4: '2222', amt: 15, amount: 15, vendor: 'Sherwin-Williams', postedBy: '', postedByEmail: '', by: 'receipts@ (automatic)', source: 'email:receipts@' })
  ].concat(extra || []));
  H.cset('gc_company_cards', { items: { c_amex: { type: 'Amex', last4: '5555', nickname: 'Owner Amex', holder: 'Owner Demo', company: 'construction', upd: T(-3) } }, since: D(-30) });
  H.cset('gc_automation_pause', { paused: false });
}
const notifies = A => A.fn.filter(f => /notify|sms|text|push/i.test(JSON.stringify(f.body || '').slice(0, 400)) && /payback|pay back|own card|paid cash/i.test(JSON.stringify(f.body || '')));
const ext = A => A.ev(() => { const out = []; (window._gcTodoExt || []).forEach(f => { try { (f() || []).forEach(o => { if (o && /^payback/.test(o.key)) out.push({ key: o.key, vis: o.vis, who: o.who, title: o.title }); }); } catch (e) {} }); return out; });
async function openAcct(A){
  await H.waitFor(A, () => !!(window._crm && window._setView && window._gcPayback), null, 90000);
  await H.waitFor(A, () => (window._crm.expenses || []).length >= 5 && (window._crm.projects || []).length >= 2, null, 60000);
  await A.ev(() => window._setView('taxcenter'));
  await H.waitFor(A, () => !!document.querySelector('#gas-bar'), null, 30000);
}
const msg = A => A.ev(() => { const m = document.querySelector('[data-pbk-msg]'); return m ? m.textContent : ''; });
async function settle(A){ await H.sleep(300); try { await H.waitFor(A, () => !!document.querySelector('[data-pbk-msg]'), null, 8000); } catch (e) {} await H.sleep(300); }

/* ── F. the employee's phone: the checkbox ── */
console.log('F. 🧾 Log Expense on an employee\'s phone');
seed();
let saved = null;
{
  const F = await H.computer('field', { build: BUILD, mobile: true });
  await H.signIn(F, FIELD, 60000);
  await H.waitFor(F, () => !!(window._crm && typeof window._gcFieldLogExpense === 'function' && window._gcPayback && (window._crm.projects || []).length >= 2), null, 90000);
  await H.sleep(3000);
  const r = await F.ev(async () => {
    window._gcFieldLogExpense((window._crm.projects || []).find(p => p.id === 'PJ2')); await new Promise(r => setTimeout(r, 900));
    const ov = document.getElementById('_gcLogExpOv'), cb = ov && ov.querySelector('#_lePayMe');
    const row = ov && ov.querySelector('#_lePayMeRow');
    return { has: !!cb, text: row ? row.textContent : '', before: !!(cb && cb.checked) };
  });
  ok(r.has && /I paid with my own card \/ cash — pay me back/.test(r.text) && !r.before, 'F1 Log Expense / Snap a receipt has "I paid with my own card / cash — pay me back" (not ticked)', r);
  saved = await F.ev(async () => {
    const ov = document.getElementById('_gcLogExpOv');
    ov.querySelector('#_leJob').value = 'PJ2'; ov.querySelector('#_lePrice').value = '41.25'; ov.querySelector('#_leStore').value = 'Demo Paint Store';
    ov.querySelector('#_lePayMe').click(); ov.querySelector('#_leSave').click();
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 100)); if (/Saved|Sent to/.test((ov.querySelector('#_leMsg') || {}).textContent || '')) break; }
    const all = ((await window.idbGet('expenses')) || []).concat(window._crm.expenses || []);
    return JSON.parse(JSON.stringify(all.find(x => x && x.vendor === 'Demo Paint Store') || null));
  });
  ok(saved && saved.paidOwn === true && saved.postedBy === 'Demo Painter' && saved.postedByEmail === FIELD && saved.amt === 41.25 && saved.pid === 'PJ2', 'F2 ticked → the saved expense keeps paidOwn + who posted it (amount / job as typed)', saved);
  const un = await F.ev(async () => {
    window._gcFieldLogExpense((window._crm.projects || []).find(p => p.id === 'PJ2')); await new Promise(r => setTimeout(r, 900));
    const ov = [...document.querySelectorAll('#_gcLogExpOv')].pop();
    ov.querySelector('#_leJob').value = 'PJ2'; ov.querySelector('#_lePrice').value = '9.5'; ov.querySelector('#_leStore').value = 'Demo Unticked Store'; ov.querySelector('#_leSave').click();
    await new Promise(r => setTimeout(r, 1500));
    const all = ((await window.idbGet('expenses')) || []).concat(window._crm.expenses || []);
    const e = all.find(x => x && x.vendor === 'Demo Unticked Store'); return e ? { paidOwn: e.paidOwn, postedBy: e.postedBy } : null;
  });
  ok(un && un.paidOwn === undefined && un.postedBy === 'Demo Painter', 'F3 not ticked → not a pay-back (who posted it is still kept)', un);
  ok(!F.dialogs.length && !F.errs.length, 'F4 no pop-ups, no page errors', { d: F.dialogs, e: F.errs });
  await F.close();
}

/* ── O. the office ── */
console.log('O. the office');
seed(saved ? [Object.assign({}, saved, { at: T(0), enteredAt: T(0) })] : []);
const A = await H.computer('office', { build: BUILD });
await H.signIn(A, OFFICE, 60000);
await openAcct(A);
await H.waitFor(A, () => !!document.getElementById('pbk-btn'), null, 20000);
ok(await A.ev(() => /Pay back/.test((document.getElementById('pbk-btn') || {}).textContent || '')), 'O1 Accounting\'s top bar has 💵 Pay back for the office');
await A.ev(() => document.getElementById('pbk-btn').click());
await H.waitFor(A, () => !!document.querySelector('#pbk [data-pbk-tab="cards"]') && window._gcPayback.state().S.cardsAt, null, 20000);
// company cards
await A.ev(() => document.querySelector('#pbk [data-pbk-tab="cards"]').click()); await H.sleep(300);
ok(await A.ev(() => /Amex …5555 — Owner Amex/.test(document.getElementById('pbk').textContent)), 'O2 💳 Company cards lists our cards (type, last 4, nickname, holder, company)');
await A.page().selectOption('[data-pbk-cform="new"] [data-pbk-c="type"]', 'Visa');
await A.ev(() => { const i = document.querySelector('[data-pbk-cform="new"] [data-pbk-c="last4"]'); i.removeAttribute('maxlength'); });
await A.page().fill('[data-pbk-cform="new"] [data-pbk-c="last4"]', '4111 1111 1111 9876');
await A.page().fill('[data-pbk-cform="new"] [data-pbk-c="nickname"]', 'Office Visa');
await A.page().fill('[data-pbk-cform="new"] [data-pbk-c="holder"]', 'Office Demo');
await A.page().selectOption('[data-pbk-cform="new"] [data-pbk-c="company"]', 'mitigation');
await A.ev(() => document.querySelector('[data-pbk-cform="new"] [data-pbk="csave"]').click()); await settle(A);
const cc = H.cget('gc_company_cards') || { items: {} }, vis = Object.values(cc.items).find(c => c.last4 === '9876');
ok(vis && vis.type === 'Visa' && vis.nickname === 'Office Visa' && vis.holder === 'Office Demo' && vis.company === 'mitigation' && !/4111/.test(JSON.stringify(cc)) && /only the last 4/.test(await msg(A)), 'O3 add a card: only the last 4 are kept (gc_company_cards)', { vis, m: await msg(A) });
await A.ev(() => document.querySelector('[data-pbk-card="c_amex"] [data-pbk="carch"]').click()); await settle(A);
ok(((H.cget('gc_company_cards') || { items: {} }).items.c_amex || {}).archived === true && await A.ev(() => !document.querySelector('[data-pbk-card="c_amex"]')), 'O4 Archive keeps the card (archived, not deleted)');
await A.ev(() => document.querySelector('[data-pbk="showarch"]').click()); await H.sleep(200);
await A.ev(() => document.querySelector('[data-pbk-card="c_amex"] [data-pbk="crestore"]').click()); await settle(A);
ok(((H.cget('gc_company_cards') || { items: {} }).items.c_amex || {}).archived === false, 'O5 Restore');
// the pay-back list
await A.ev(() => document.querySelector('#pbk [data-pbk-tab="pb"]').click()); await H.sleep(400);
const list = await A.ev(() => [...document.querySelectorAll('#pbk [data-pbk-person]')].map(c => ({ k: c.getAttribute('data-pbk-person'), t: c.querySelector('h3').textContent, tot: (c.querySelector('[data-pbk-total]') || {}).textContent, items: [...c.querySelectorAll('[data-pbk-item]')].map(r => r.getAttribute('data-pbk-item')) })));
const pnt = list.find(g => /Demo Painter/.test(g.t)), pmg = list.find(g => /Demo PM/.test(g.t)), unk = list.find(g => /Who paid/.test(g.t));
const sid = saved ? saved.id : 'none';
ok(pnt && pnt.items.includes('E1') && pnt.items.includes('E3') && pnt.items.includes(sid) && pnt.tot === '$115.35', 'O6 per person: Demo Painter — personal card …1234, cash, the ticked one; total $115.35', list);
ok(!list.some(g => g.items.includes('E2')), 'O7 the company card …9876 purchase is not a pay-back');
ok(pmg && pmg.items.join() === 'E4' && unk && unk.items.join() === 'E5', 'O8 the PM\'s cash; an e-mailed receipt with nobody known → "Who paid?"', list);
const rowT = await A.ev(() => document.querySelector('[data-pbk-item="E1"]').textContent);
ok(/Home Depot/.test(rowT) && /Demo Kitchen/.test(rowT) && /\$54\.10/.test(rowT) && /Personal card …1234/.test(rowT), 'O9 each item: date, store, job, amount, why (+ receipt link when there is one)', rowT);
// the screenshot (desktop 1440, scale 2)
try {
  const cdp = await A.ctx.newCDPSession(A.page());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await A.ev(() => { window.scrollTo(0, 0); const s = document.getElementById('pbk'); if (s) s.scrollIntoView(); }); await H.sleep(500);
  await A.page().screenshot({ path: path.join(SHOTS, 'payback.png') });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  console.log('  (screenshot: ' + path.join(SHOTS, 'payback.png') + ')');
} catch (e) { console.log('  (screenshot skipped: ' + String(e && e.message).slice(0, 120) + ')'); }
// To-Do: once, company, in-app
const t1 = await ext(A), t2 = await ext(A);
const comp = t1.filter(t => t.vis === 'company');
ok(comp.filter(t => t.key === 'payback:E1').length === 1 && comp.length === 5 && JSON.stringify(t1) === JSON.stringify(t2), 'O10 ONE To-Do per purchase for the owners / admins + office (the same on every build — made once)', comp.map(t => t.key));
ok((comp.find(t => t.key === 'payback:E1') || {}).title === '💳 Demo Painter paid $54.10 at Home Depot for Demo Kitchen with their own card …1234 — pay them back?', 'O11 "<poster> paid $X at <store> for <job> with their own card …1234 — pay them back?"', comp.find(t => t.key === 'payback:E1'));
ok(!notifies(A).length, 'O12 in-app only — nothing texted / pushed', notifies(A));
// Ours: …2222 is a company card after all
await A.ev(() => document.querySelector('[data-pbk-item="E5"] [data-pbk="ours"]').click()); await settle(A);
ok(Object.values((H.cget('gc_company_cards') || { items: {} }).items).some(c => c.last4 === '2222') && await A.ev(() => !document.querySelector('[data-pbk-item="E5"]')), 'O13 "Ours" puts …2222 on the company cards; its purchase leaves the list');
// mark paid back
const before = await A.ev(() => JSON.parse(JSON.stringify((window._crm.expenses || []).find(x => x.id === 'E1'))));
await A.ev(() => { const r = document.querySelector('[data-pbk-item="E3"] [data-pbk="pick"]'); r.click(); });
const P = '[data-pbk-person="' + pnt.k + '"]';
await A.page().fill(P + ' [data-pbk-f="on"]', D(0));
await A.page().selectOption(P + ' [data-pbk-f="method"]', 'adp');
await A.page().fill(P + ' [data-pbk-f="note"]', 'Dec payroll');
await A.ev(p => document.querySelector(p + ' [data-pbk="paid"]').click(), P); await settle(A);
const rec = (H.cget('gc_paybacks') || { items: {} }).items;
ok(rec.E1 && rec.E1.status === 'paid' && rec.E1.method === 'adp' && rec.E1.paidOn === D(0) && s(rec.E1.by) && !/@/.test(rec.E1.by) && rec.E1.snap.amount === 54.1 && rec[sid] && rec[sid].status === 'paid' && !rec.E3, 'O14 mark paid back (date + ADP reimbursement) → kept in gc_paybacks with a snapshot; the unticked one stays owed', rec);
const after = await A.ev(() => JSON.parse(JSON.stringify((window._crm.expenses || []).find(x => x.id === 'E1'))));
ok(after.amt === before.amt && after.pid === before.pid && after.status === before.status && after.payBack && after.payBack.status === 'paid' && after.payBack.method === 'adp', 'O15 the purchase still counts on its job (amount / job unchanged); pay-back is its own stamp', { before, after });
const left = await A.ev(() => [...document.querySelectorAll('#pbk [data-pbk-item]')].map(r => r.getAttribute('data-pbk-item')));
ok(left.includes('E3') && !left.includes('E1') && (await ext(A)).filter(t => t.vis === 'company').length === 2, 'O16 paid → off the list and its To-Do is gone; the rest stay', left);
await A.ev(() => document.querySelector('#pbk [data-pbk="hist"]').click()); await H.sleep(300);
const hist = await A.ev(() => (document.querySelector('[data-pbk-history]') || {}).textContent || '');
ok(/ADP reimbursement/.test(hist) && /Home Depot/.test(hist) && /Demo Paint Store/.test(hist), 'O17 the history shows what was paid back, when and how');
// phone width
await A.page().setViewportSize({ width: 390, height: 844 }); await H.sleep(500);
for (const tab of ['pb', 'cards']) {
  await A.ev(t => document.querySelector('#pbk [data-pbk-tab="' + t + '"]').click(), tab); await H.sleep(400);
  const ov = await A.ev(() => { const s = document.getElementById('pbk'); return { inner: s ? s.scrollWidth - s.clientWidth : -1, right: s ? Math.round(s.getBoundingClientRect().right) : -1, vw: window.innerWidth }; });
  ok(ov.inner >= 0 && ov.inner <= 1 && ov.right <= ov.vw + 1, 'M1 phone width (390), ' + tab + ': no sideways scroll', ov);
}
await A.page().setViewportSize({ width: 1440, height: 900 });
ok(!A.dialogs.length, 'Z1 no pop-ups (alert / confirm)', A.dialogs);
ok(!A.errs.length, 'Z2 no page errors', A.errs);
const cloudAfter = { rec: H.cget('gc_paybacks'), cards: H.cget('gc_company_cards'), exp: H.cget('expenses') };
await A.close();

/* ── A. an owner / admin ── */
console.log('A. an owner / admin');
{
  const B = await H.computer('admin', { build: BUILD });
  await H.signIn(B, ADMIN, 60000); await openAcct(B);
  await H.waitFor(B, () => !!document.getElementById('pbk-btn'), null, 20000);
  ok(await B.ev(() => !!document.getElementById('pbk-btn') && window._gcPayback.canUse() && window._gcPayback.open()), 'A1 an owner / admin sees and opens 💵 Pay back');
  await H.waitFor(B, () => window._gcPayback.state().S.cardsAt, null, 15000);
  const ta = await ext(B);
  ok(ta.filter(t => t.vis === 'company').length >= 2 && ta.some(t => t.key === 'payback:E3'), 'A2 the owner gets the same company To-Do lines', ta.map(t => t.key));
  ok(!B.errs.length && !B.dialogs.length, 'A3 no page errors / pop-ups', B.errs); await B.close();
}

/* ── E. the employee sees only their own ── */
console.log('E. the employee');
{
  H.cset('expenses', cloudAfter.exp); H.cset('gc_company_cards', cloudAfter.cards); H.cset('gc_paybacks', cloudAfter.rec);
  const F = await H.computer('field2', { build: BUILD, mobile: true });
  await H.signIn(F, FIELD, 60000);
  await H.waitFor(F, () => !!(window._crm && window._gcPayback && (window._crm.expenses || []).length >= 5), null, 90000);
  await ext(F); await H.waitFor(F, () => window._gcPayback.state().S.cardsAt, null, 15000);
  const te = await ext(F);
  ok(te.length === 1 && te[0].vis === 'who' && te[0].who[0] === 'Demo Painter' && /The office owes you \$20\.00 — 1 purchase/.test(te[0].title), 'E1 their To-Do: "The office owes you $20.00 — 1 purchase" — no company lines', te);
  const sh = await F.ev(async () => { const r = await window._gcPayback.mine(); const s = document.querySelector('[data-pbk-sheet]'); return { r, t: s ? s.textContent : '', items: [...document.querySelectorAll('[data-pbm-item]')].map(x => x.getAttribute('data-pbm-item')), wide: s ? s.scrollWidth - s.clientWidth : -1 }; });
  ok(sh.items.includes('E3') && sh.items.includes('E1') && !sh.items.includes('E4') && !sh.items.includes('E5') && /owes you \$20\.00/.test(sh.t) && /paid back .*ADP reimbursement/.test(sh.t), 'E2 "My pay-backs": only their own (owed + paid back with date / method), never the PM\'s', sh);
  ok(sh.wide >= 0 && sh.wide <= 1, 'E3 phone width: the sheet does not scroll sideways', sh.wide);
  const g = await F.ev(() => ({ can: window._gcPayback.canUse(), opened: window._gcPayback.open(), btn: !!document.getElementById('pbk-btn') }));
  ok(!g.can && !g.opened && !g.btn, 'E4 the employee cannot open the office list', g);
  ok(!F.errs.length && !F.dialogs.length, 'E5 no page errors / pop-ups', F.errs); await F.close();
}

/* ── R. a PM ── */
console.log('R. a PM');
{
  const C = await H.computer('pm', { build: BUILD });
  await H.signIn(C, PM, 60000);
  await H.waitFor(C, () => !!(window._crm && window._gcPayback), null, 90000);
  try { await C.ev(() => window._setView && window._setView('taxcenter')); } catch (e) {}
  await H.sleep(2500);
  const r = await C.ev(() => ({ btn: !!document.getElementById('pbk-btn'), can: window._gcPayback.canUse(), opened: window._gcPayback.open() }));
  ok(!r.btn && !r.can && !r.opened, 'R1 a PM: no button, cannot open it (by role)', r);
  const tp = await ext(C);
  ok(!tp.some(t => t.vis === 'company') && !tp.some(t => /Demo Painter/.test(t.title)), 'R2 a PM gets no company pay-back lines (only their own, if any)', tp);
  await C.close();
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
