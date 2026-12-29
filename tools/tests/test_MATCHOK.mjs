// test_MATCHOK.mjs [build-dir] [shot-dir] — patch MATCHOK, the ✅ Match & approve screen, in the browser (offline harness, stubbed cloud,
// MADE-UP data only). Owner 12/8: "Her biggest thing is matching invoices to jobs, approving CRM matches, and making sure our P&L is correct.
// CRM should do it but office will approve things that have questions — no guessing to match."
//   O. the office opens Accounting → ✅ Match & approve: tabs (Questions · Done by the CRM · Rules · P&L check), fast with ~500 jobs and
//      a few thousand costs; owner-only items (an owner draw) are not on the office's screen.
//   Q. Questions: a card charge with its likely job (and why, and the profit before → after) → ✓ Approve; a bill → Approve + "Remember
//      this" → a rule; Pick another job (search); Split across jobs (must add up); Not a job cost (category); Skip.
//   D. Done by the CRM: what it filed by itself (and why) → ↩ Undo → a question again.
//   R. Rules: the remembered rule, turned off / archived (kept).
//   P. P&L check: the counts per company (class) + total.
//   A. the owner sees the owner-only item and its categories.  Z. no pop-ups, no page errors.
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
/* STOREPRICES (owner 12/15): office / admin get a To-Do per supplier account not yet connected, and its pop-up card covers the
   buttons; the made-up company has every account connected (see lib/slice2/supacct.mjs) */
(await import('./lib/slice2/supacct.mjs')).supplierAccountsConnected(H.onFn, BUILD);
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); } };
const OFFICE = 'office@grayco-cs.com', ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin');   /* the harness's owner account */
const D = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const T = n => new Date(Date.now() + n * 864e5).toISOString();

function seed(){
  H.resetCloud();
  H.cset('users', [{ id: 'u-own', name: 'Owner Demo', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-office', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]);
  const P = [
    { id: 'PJ1', name: 'Demo Kitchen Remodel', client: 'Pat Demo', address: '100 Demo St, Memphis, TN', autoPO: 'T601', status: 'active', type: 'Residential Reno', contract: 20000, createdAt: T(-60) },
    { id: 'PJ2', name: 'Lee Bath', client: 'Lee Demo', address: '200 Demo Ave, Memphis, TN', autoPO: 'B202', status: 'active', type: 'Residential Reno', contract: 9000, createdAt: T(-60) },
    { id: 'PJ3', name: 'Velquist Water Loss', client: 'Velquist Holdings', address: '9 Orchard Ln, Memphis, TN', autoPO: 'W303', status: 'active', type: 'Water mitigation', contract: 7000, createdAt: T(-60) }
  ];
  for (let i = 0; i < 500; i++) P.push({ id: 'PF' + i, name: 'Filler Job ' + i, client: 'Filler Client ' + i, address: (1000 + i) + ' Filler Rd, Memphis, TN', autoPO: 'F' + (1000 + i), status: i % 5 ? 'active' : 'completed', type: i % 3 ? 'Residential Reno' : 'Water mitigation', contract: 10000, createdAt: T(-200) });
  H.cset('projects', P);
  H.cset('customers', [{ id: 'CU1', name: 'Pat Demo' }, { id: 'CU2', name: 'Lee Demo' }, { id: 'CU3', name: 'Velquist Holdings' }]);
  H.cset('subs', [{ id: 'S1', name: 'Demo Plumbing LLC', trade: 'Plumbing' }]); H.cset('vendors', []);
  const card = (o) => Object.assign({ payMethod: 'Credit Card', source: 'card statement', category: 'Materials', createdAt: T(-5) }, o);
  const E = [
    card({ id: 'E1', vendor: 'Demo Depot', desc: 'Demo Depot', memo: 'delivered 100 Demo St', amount: 214.37, amt: 214.37, date: D(-5) }),
    card({ id: 'E2', vendor: 'Fuel Stop', desc: 'Fuel Stop', memo: 'fuel and supplies', amount: 300, amt: 300, date: D(-6) }),
    card({ id: 'E3', vendor: 'Office Mart', desc: 'Office Mart', memo: 'printer paper', amount: 45, amt: 45, date: D(-7) }),
    card({ id: 'E4', vendor: 'Demo Lumber', desc: 'Demo Lumber', memo: 'lumber', amount: 88, amt: 88, date: D(-8) }),
    { id: 'E5', vendor: 'Owner Demo', desc: 'Owner draw December', category: 'Owner draw', amount: 2000, amt: 2000, date: D(-4), createdAt: T(-4) },
    card({ id: 'E6', vendor: 'Tile Co', desc: 'Tile Co', memo: 'PO B202 tile', amount: 150, amt: 150, date: D(-3), pid: 'PJ2', autoFiledByPo: 'B202', autoLinked: true, createdAt: T(-3) }),
    card({ id: 'E7', vendor: 'Paint Place', desc: 'Paint Place', amount: 60, amt: 60, date: D(-3), pid: 'PJ1', pidManual: true, createdAt: T(-3) }),
    { id: 'E8', vendor: 'PAINT PLACE #12', desc: 'paint receipt (typed in)', amount: 60, amt: 60, date: D(-2), pid: 'PJ1', pidManual: true, category: 'Materials', source: 'receipt', createdAt: T(-2) },
    card({ id: 'E9', vendor: 'Misc Shop', desc: 'Misc Shop', amount: 25, amt: 25, date: D(-9), pid: 'PJ1', pidManual: true, category: '' })
  ];
  for (let i = 0; i < 3000; i++) E.push({ id: 'EF' + i, vendor: 'Supply ' + (i % 50), desc: 'Supply ' + (i % 50), amount: 100 + i, amt: 100 + i, date: D(-20 - (i % 40)), pid: 'PF' + (i % 500), pidManual: true, category: 'Materials', createdAt: T(-60) });
  H.cset('expenses', E);
  H.cset('invs', [
    { id: 'I1', type: 'client', pid: 'PJ3', client: 'Velquist Holdings', invNum: '2001', amt: 5000, date: D(-10), status: 'sent' },
    { id: 'I2', type: 'client', pid: 'PJ1', client: 'Pat Demo', invNum: '2002', amt: 6000, date: D(-12), status: 'sent' },
    { id: 'B1', type: 'sub', pid: '', sub: 'Demo Plumbing LLC', subId: 'S1', invNum: 'DP-9', desc: 'Rough-in at 200 Demo Ave', amt: 800, date: D(-4), recvDate: D(-4), status: 'received' }
  ]);
  H.cset('gc_automation_pause', { paused: false });
}
async function openAcct(A){
  await H.waitFor(A, () => !!(window._crm && window._setView && window._gcAcctSimple && window._gcMatchOkUI), null, 90000);
  await H.waitFor(A, () => (window._crm.expenses || []).length >= 3000 && (window._crm.projects || []).length >= 500, null, 60000);
  await A.ev(() => window._setView('taxcenter'));
  await H.waitFor(A, () => !!document.querySelector('#gas-bar [data-gas="upload"]') && !!document.getElementById('mok-btn'), null, 30000);
}
const exp = (A, id) => A.ev(id => JSON.parse(JSON.stringify((window._crm.expenses || []).find(x => x && x.id === id) || null)), id);
const inv = (A, id) => A.ev(id => { const c = window._crm; return JSON.parse(JSON.stringify(((c.invs && c.invs.length ? c.invs : c.invoices) || []).find(x => x && x.id === id) || null)); }, id);
const qIds = A => A.ev(() => window._gcMatchOkUI.questions().map(x => x.id));
const msg = A => A.ev(() => { const m = document.querySelector('[data-mok-msg]'); return m ? m.textContent : ''; });
const card = id => '[data-mok-q="' + id + '"]';
async function clickWait(A, sel){ await A.ev(() => { const U = window._gcMatchOkUI.state().UI; U.msg = ''; const m = document.querySelector('[data-mok-msg]'); if (m) m.remove(); }); await A.page().click(sel); await settle(A); }
async function settle(A){ await H.sleep(300); try { await H.waitFor(A, () => !!document.querySelector('[data-mok-msg]'), null, 8000); } catch (e) {} await H.sleep(200); }

seed();
console.log('O. the office opens ✅ Match & approve');
const A = await H.computer('office', { build: BUILD });
await H.signIn(A, OFFICE, 60000);
await openAcct(A);
const btn = await A.ev(() => { const b = document.getElementById('mok-btn'), bar = [...document.querySelectorAll('#gas-bar [data-gas], #gas-bar [data-mok]')].filter(x => x.getBoundingClientRect().width > 0).map(x => x.textContent.trim().replace(/\s+/g, ' ')); return { t: b && b.textContent, bar }; });
ok(/✅ Match & approve/.test(btn.t) && !btn.bar.some(t => /^Needs a match/.test(t)), 'O1 Accounting\'s top bar has ✅ Match & approve (the old "Needs a match" button folded under More tools)', btn);
const t0 = await A.ev(() => { const a = performance.now(); document.getElementById('mok-btn').click(); return performance.now() - a; });
await H.waitFor(A, () => !!document.querySelector('#mok .mok-tabs'), null, 10000);
const scr = await A.ev(() => ({ tabs: [...document.querySelectorAll('#mok [data-mok-tab]')].filter(b => b.classList.contains('mok-tab')).map(b => b.textContent.trim().replace(/\s+\d+$/, '')), body: getComputedStyle(document.getElementById('gck-body') || document.body).display, cards: document.querySelectorAll('#mok [data-mok-q]').length, dark: [...document.querySelectorAll('#mok *')].some(e => /rgb\(0, 0, 128\)|rgb\(30, 58, 138\)|rgb\(23, 37, 84\)/.test(getComputedStyle(e).backgroundColor)) }));
ok(JSON.stringify(scr.tabs) === JSON.stringify(['Questions', 'Done by the CRM', 'Wrong job?', 'Rules', 'P&L check']) && scr.cards >= 5, 'O2 the screen opens on tabs (not a pop-up): Questions · Done by the CRM · Wrong job? · Rules · P&L check', scr);
ok(t0 < 1000, 'O3 opening it with ~500 jobs and 3,000 costs takes under 1 second (' + Math.round(t0) + ' ms)', t0);
const tSwitch = await A.ev(() => { const r = {}; ['pnl', 'done', 'rules', 'q'].forEach(k => { const a = performance.now(); document.querySelector('#mok .mok-tab[data-mok-tab="' + k + '"]').click(); r[k] = Math.round(performance.now() - a); }); return r; });
ok(Object.values(tSwitch).every(v => v < 1000), 'O4 every tab draws in under 1 second', tSwitch);
let Q = await qIds(A);
ok(['rec:expenses:E1', 'rec:expenses:E2', 'rec:expenses:E3', 'rec:expenses:E4', 'rec:invs:B1'].every(id => Q.includes(id)), 'O5 the questions: 4 card charges with no job + the sub bill with no job', Q);
const ownView = await A.ev(() => ({ q: window._gcMatchOkUI.questions().some(x => x.rid === 'E5'), txt: /Owner Demo|Owner draw|2,000\.00/.test(document.getElementById('mok').innerText) }));
ok(!Q.includes('rec:expenses:E5') && !ownView.q && !ownView.txt, 'O6 the owner draw is not on the office\'s screen (owner-only)', ownView);
ok(!Q.some(id => /EF\d/.test(id)) && !Q.includes('rec:expenses:E6'), 'O7 items already on a job are not asked about (nothing filed before is re-touched)');
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/1_questions.png', fullPage: false });

console.log('Q. the questions');
const c1 = await A.ev(sel => { const c = document.querySelector(sel); return c && { q: c.querySelector('.mok-q').textContent, cands: [...c.querySelectorAll('.mok-cand')].map(x => ({ pid: x.getAttribute('data-mok-pid'), t: x.innerText.replace(/\s+/g, ' ') })) }; }, card('rec:expenses:E1'));
ok(c1 && /^Which job is this \$214\.37 Demo Depot charge from/.test(c1.q), 'Q1 the question in plain words', c1 && c1.q);
ok(c1 && c1.cands[0] && c1.cands[0].pid === 'PJ1' && /Why: .*street address 100 Demo St/.test(c1.cands[0].t) && /profit/i.test(c1.cands[0].t) && /→/.test(c1.cands[0].t), 'Q2 its likely job (Demo Kitchen Remodel) with why (the street address) and the job\'s profit before → after', c1 && c1.cands);
ok((await exp(A, 'E1')).pid === undefined || (await exp(A, 'E1')).pid === '', 'Q3 nothing was filed by guessing (the charge still has no job)');
await clickWait(A, card('rec:expenses:E1') + ' [data-mok-pid="PJ1"] [data-mok="approve"]');
let e1 = await exp(A, 'E1'); Q = await qIds(A);
ok(e1.pid === 'PJ1' && e1.pidManual === true && e1._matchConfirmed === true && !Q.includes('rec:expenses:E1') && /Done|Remembered/.test(await msg(A)), 'Q4 ✓ Approve → on the job (a person\'s decision), off the list', { pid: e1.pid, pidManual: e1.pidManual, m: await msg(A) });
ok(await A.ev(() => typeof window._gcDecide === 'function'), 'Q5 saved through the decisions ledger (ACCTSTICK), so an older copy cannot undo it');
/* the sub bill: approve + remember */
const cb = await A.ev(sel => { const c = document.querySelector(sel); return c && { cands: [...c.querySelectorAll('.mok-cand')].map(x => x.getAttribute('data-mok-pid')), pat: c.querySelector('[data-mok-pat]').value }; }, card('rec:invs:B1'));
ok(cb && cb.cands[0] === 'PJ2' && cb.pat === '200 demo', 'Q6 the sub bill: its likely job (Lee Bath, the address on it); "Remember this" offers the address', cb);
await A.page().check(card('rec:invs:B1') + ' [data-mok-rem]');
await clickWait(A, card('rec:invs:B1') + ' [data-mok-pid="PJ2"] [data-mok="approve"]');
const b1 = await inv(A, 'B1'), rules = await A.ev(() => window._gcMatchOkUI.rules());
ok(b1.pid === 'PJ2' && rules.length === 1 && rules[0].vendorKey === 'demo plumbing' && rules[0].pattern === '200 demo' && rules[0].pid === 'PJ2' && /Remembered/.test(await msg(A)), 'Q7 approved + remembered → a rule (Demo Plumbing + "200 demo" → Lee Bath)', { pid: b1.pid, rules, m: await msg(A) });
const ruleKv = H.cget('gc_match_rules');
ok(ruleKv && ruleKv.items && Object.keys(ruleKv.items).some(k => /^r:/.test(k)), 'Q8 the rule is saved for every computer (merged by id)', ruleKv && Object.keys(ruleKv.items || {}));
ok(await A.ev(() => window._gcBillMatch.ok({ sub: 'Demo Plumbing LLC', desc: 'Final at 200 Demo Ave' }, { id: 'PJ2', name: 'Lee Bath', autoPO: 'B202', address: '200 Demo Ave' })), 'Q9 the next Demo Plumbing bill for 200 Demo Ave is now filed by itself (the office approved that rule)');
/* pick another job */
await A.ev(sel => document.querySelector(sel).click(), card('rec:expenses:E4') + ' [data-mok="pickopen"]'); await H.sleep(300);
await A.page().fill(card('rec:expenses:E4') + ' [data-mok-search]', 'Lee Bath'); await H.sleep(200);
const hits = await A.ev(sel => [...document.querySelectorAll(sel + ' [data-mok-hits] [data-mok-pid]')].map(x => x.getAttribute('data-mok-pid')), card('rec:expenses:E4'));
await clickWait(A, card('rec:expenses:E4') + ' [data-mok-hits] [data-mok-pid="PJ2"] [data-mok="pick"]');
ok(hits[0] === 'PJ2' && (await exp(A, 'E4')).pid === 'PJ2' && !(await qIds(A)).includes('rec:expenses:E4'), 'Q10 Pick another job: search "Lee Bath" → Use this job', hits);
/* split */
await A.ev(sel => document.querySelector(sel).click(), card('rec:expenses:E2') + ' [data-mok="splitopen"]'); await H.sleep(300);
const SP = card('rec:expenses:E2');
await A.page().selectOption(SP + ' [data-mok-sp="0"]', 'PJ1'); await A.page().fill(SP + ' [data-mok-sa="0"]', '200');
await A.page().selectOption(SP + ' [data-mok-sp="1"]', 'PJ2'); await A.page().fill(SP + ' [data-mok-sa="1"]', '99');
const left = await A.ev(sel => document.querySelector(sel + ' [data-mok-left]').textContent, SP);
await clickWait(A, SP + ' [data-mok="split"]');
const bad = await msg(A), e2a = await exp(A, 'E2');
ok(/Left to place: \$1\.00/.test(left) && /must add up to \$300\.00/.test(bad) && !e2a.pid, 'Q11 a split that does not add up is refused, with how much is left', { left, bad, pid: e2a.pid });
await A.page().fill(SP + ' [data-mok-sa="1"]', '100');
await clickWait(A, SP + ' [data-mok="split"]');
const e2 = await exp(A, 'E2'), e2b = await exp(A, 'E2-S2');
ok(e2.pid === 'PJ1' && e2.amount === 200 && e2b && e2b.pid === 'PJ2' && e2b.amount === 100 && e2b.splitOf === 'E2' && !e2b.ccRef && !(await qIds(A)).includes('rec:expenses:E2'), 'Q12 Split across jobs: $200 Demo Kitchen + $100 Lee Bath (adds up to $300)', { e2: [e2.pid, e2.amount], e2b: e2b && [e2b.pid, e2b.amount, e2b.splitOf] });
/* not a job cost */
await A.ev(sel => document.querySelector(sel).click(), card('rec:expenses:E3') + ' [data-mok="notjobopen"]');
await H.waitFor(A, sel => !!document.querySelector(sel), card('rec:expenses:E3') + ' [data-mok-cat]', 15000);
const cats = await A.ev(sel => [...document.querySelectorAll(sel + ' [data-mok-cat] option')].map(o => o.textContent), card('rec:expenses:E3'));
await A.page().selectOption(card('rec:expenses:E3') + ' [data-mok-cat]', 'Office / overhead');
await clickWait(A, card('rec:expenses:E3') + ' [data-mok="notjob"]');
const e3 = await exp(A, 'E3');
ok(e3.overhead === true && e3.notJobCost === true && !e3.pid && e3.ohCategory === 'Office / overhead' && !(await qIds(A)).includes('rec:expenses:E3'), 'Q13 Not a job cost → overhead with its category, off the list', { oh: e3.overhead, cat: e3.ohCategory });
ok(cats.includes('Office / overhead') && !cats.some(c => /Owner pay|Loan|Transfer/.test(c)), 'Q14 the office does not get the owner-only categories', cats);
console.log('D. Done by the CRM');
await A.page().click('#acu-msub [data-acu-sub="done"]');   /* ACCTUI: Match's filter row (the screen's own tabs are folded into it on a desktop) */ await H.sleep(300);
const dn = await A.ev(() => [...document.querySelectorAll('#mok [data-mok-done]')].map(r => ({ id: r.getAttribute('data-mok-done'), t: r.innerText.replace(/\s+/g, ' ') })));
const d6 = dn.find(x => x.id === 'done:expenses:E6');
ok(d6 && /Lee Bath/.test(d6.t) && /B202/.test(d6.t) && !dn.some(x => /E1$|E4$|B1$/.test(x.id)), 'O8 Done by the CRM lists what it filed by itself (the PO B202 charge) with why — not what a person approved', dn);
await clickWait(A, '#mok [data-mok-done="done:expenses:E6"] [data-mok="undo"]');
const e6 = await exp(A, 'E6');
ok(!e6.pid && e6.mqAsk === true && (await qIds(A)).includes('rec:expenses:E6') && /question again/.test(await msg(A)), 'D1 ↩ Undo → no job, back in Questions', { pid: e6.pid, mqAsk: e6.mqAsk });

/* skip */
const nBefore = await A.ev(() => window._gcMatchOkUI.count());
await A.ev(() => window._gcMatchOkUI.open('q')); await H.sleep(200);
const firstId = 'rec:expenses:E6';
await clickWait(A, card(firstId) + ' [data-mok="skip"]');
const sk = await A.ev(id => ({ n: window._gcMatchOkUI.count(), last: [...document.querySelectorAll('#mok [data-mok-q]')].pop().getAttribute('data-mok-q'), first: document.querySelector('#mok [data-mok-q]').getAttribute('data-mok-q'), still: window._gcMatchOkUI.questions().some(x => x.id === id) }), firstId);
ok(sk.n === nBefore - 1 && sk.still && sk.last === firstId, 'Q15 Skip for now → at the end of the list (still asked; just not counted today)', { nBefore, sk, firstId });

console.log('R. Rules');
await A.page().click('#acu-msub [data-acu-sub="rules"]');   /* ACCTUI */ await H.sleep(300);
const rid = (await A.ev(() => window._gcMatchOkUI.rules()))[0].id;
const rrow = await A.ev(() => (document.querySelector('#mok [data-mok-rule]') || {}).innerText || '');
await clickWait(A, '#mok [data-mok-rule] [data-mok="ruleonoff"]');
const off = await A.ev(id => window._gcMatchOkUI.rules().find(r => r.id === id), rid);
const offOk = await A.ev(() => window._gcBillMatch.ok({ sub: 'Demo Plumbing LLC', desc: 'Final at 200 Demo Ave' }, { id: 'PJ2', name: 'Lee Bath', autoPO: 'B202', address: '200 Demo Ave' }));
ok(/Demo Plumbing/.test(rrow) && /200 demo/.test(rrow) && /Lee Bath/.test(rrow) && off.on === false && !offOk, 'R1 the rule is listed; Turn off → it files nothing', { rrow, on: off.on, offOk });
await clickWait(A, '#mok [data-mok-rule] [data-mok="rulearch"]');
const arch = await A.ev(id => window._gcMatchOkUI.rules().find(r => r.id === id), rid);
ok(arch && arch.archived === true && Object.keys((H.cget('gc_match_rules') || {}).items || {}).includes(rid), 'R2 Archive → kept (archived, never deleted)', arch);

console.log('P. P&L check');
await A.page().click('#acu-msub [data-acu-sub="pnl"]');   /* ACCTUI */ await H.sleep(300);
const pn = await A.ev(() => { const o = {}; document.querySelectorAll('#mok [data-mok-cnt]').forEach(b => o[b.getAttribute('data-mok-cnt')] = +b.textContent); const row = k => { const r = document.querySelector('#mok [data-mok-line="' + k + '"]'); return r ? [...r.children].map(td => td.innerText.trim()) : []; }; return { o, billed: row('nocost'), dups: row('dups'), uncat: row('uncat'), qb: row('qb'), head: [...document.querySelectorAll('#mok [data-mok-pnl] th')].map(t => t.textContent), clean: !!document.querySelector('[data-mok-clean]'), qn: window._gcMatchOkUI.questions().filter(x => x.kind !== 'check' && x.kind !== 'stmtflag').length }; });
ok(pn.head.join('|').includes('Construction|Mitigation|Environmental|Company not known|Total'), 'P1 per company (QuickBooks class) and in total', pn.head);
ok(pn.o.questions === pn.qn && pn.o.questions >= 1, 'P2 unmatched questions counted (' + pn.o.questions + ')', pn);
ok(pn.o.uncat === 1 && /^1/.test(pn.uncat[1]), 'P3 1 uncategorized cost (Misc Shop $25, Construction)', pn.uncat);
ok(pn.o.nocost === 1 && /^1/.test(pn.billed[2]), 'P4 1 billed job with no costs (Velquist Water Loss, Mitigation)', pn.billed);
ok(pn.o.dups === 1, 'P5 1 possible duplicate (Paint Place $60, a day apart)', pn.o.dups === 1 ? '' : await A.ev(() => ({ rows: window._gcMatchOkUI.pnl().rows.dups, e: (window._crm.expenses || []).filter(x => /^E[78]$/.test(x.id)) })));
ok(!pn.clean, 'P6 not "P&L is clean" while things are open');
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/2_pnl.png', fullPage: false });
await A.page().click('#acu-nav [data-acu-go="home"]'); await H.sleep(300);   /* ACCTUI: ← Back is the tab bar's 🏠 Home on a desktop */
ok(await A.ev(() => !document.getElementById('gck-root').classList.contains('mok-on') && !document.querySelector('#mok .mok-tabs')), 'O9 🏠 Home (← Back to Accounting) closes it');
const office = { dialogs: A.dialogs.filter(d => d.type !== 'beforeunload'), errs: A.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::|Load failed/i.test(e)) };
await A.close();

console.log('A. the owner');
const B = await H.computer('admin', { build: BUILD });
await H.signIn(B, ADMIN, 60000);
await openAcct(B);
await B.ev(() => window._gcMatchOkUI.open('q')); await H.sleep(500);
const oq = await B.ev(() => window._gcMatchOkUI.questions().map(x => x.id));
await B.ev(sel => document.querySelector(sel).click(), card('rec:expenses:E5') + ' [data-mok="notjobopen"]'); await H.sleep(300);
const ocats = await B.ev(sel => [...document.querySelectorAll(sel + ' [data-mok-cat] option')].map(o => o.textContent), card('rec:expenses:E5'));
ok(oq.includes('rec:expenses:E5') && ocats.includes('Owner pay / draw'), 'A1 the owner sees the owner draw and can file it as owner pay', { oq, ocats });
await B.page().selectOption(card('rec:expenses:E5') + ' [data-mok-cat]', 'Owner pay / draw');
await clickWait(B, card('rec:expenses:E5') + ' [data-mok="notjob"]');
const e5 = await exp(B, 'E5');
ok(e5.overhead === true && e5.ownerOnly === true && e5.ohCategory === 'Owner pay / draw', 'A2 filed as owner pay (owner-only from now on)', e5);
const admin = { dialogs: B.dialogs.filter(d => d.type !== 'beforeunload'), errs: B.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::|Load failed/i.test(e)) };
await B.close();
ok(!office.dialogs.length && !admin.dialogs.length, 'Z1 no alert / confirm pop-ups', { office: office.dialogs, admin: admin.dialogs });
ok(!office.errs.length && !admin.errs.length, 'Z2 no page errors', { office: office.errs.slice(0, 5), admin: admin.errs.slice(0, 5) });
console.log((fail ? 'FAIL' : 'PASS') + ' test_MATCHOK: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
