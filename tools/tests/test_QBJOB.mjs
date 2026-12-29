// test_QBJOB.mjs [build-dir] [shot-dir] — patch QBJOB in the whole CRM (offline harness, stubbed cloud, MADE-UP data only). Owner 12/28.
//   L. "Invoices that look like they are on the wrong job": nothing moves on load or when the list opens; one press moves one; ticked rows;
//      a small job in the customer's running account (reused for the same place + work); ↩ Undo puts everything back; "It is right here"; pick another.
//   C. the question cards: a customer invoice with no job → no job by itself, "No job has this address" / the account's small job.
//   I. the older importer: the same bill again with memo + line job → not doubled, filled in, on its job with ONE cost row.
//   P. a phone: nothing wider than the screen.  Z. no pop-ups, no page errors.
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
(await import('./lib/slice2/supacct.mjs')).supplierAccountsConnected(H.onFn, BUILD);
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
/* the harness's own made-up sign-ins, by role */
const acct = Object.keys(H.ACCOUNTS), OFFICE = acct.find(e => e.indexOf('office') === 0), ADMIN = acct.find(e => H.ACCOUNTS[e].role === 'admin');
const T = n => new Date(Date.now() + n * 864e5).toISOString(), D = n => T(n).slice(0, 10);
H.resetCloud();
H.cset('users', [{ id: 'u-own', name: 'Owner Demo', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-office', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }]);
const P = (id, name, client, address, o) => Object.assign({ id, name, client, address, status: 'active', type: 'Commercial Reno', contract: 9000, createdAt: T(-90) }, o);
H.cset('projects', [
  P('BATH', 'Demo Rentals- Bathroom remodel Mt Sample', 'Demo Rentals Holdings', '2650 Mt Sample Rd, Memphis, TN 38115', { autoPO: 'O229' }),
  P('BUILD', 'Arlington New Build', 'Demo Rentals Holdings', 'Arlington, TN', { autoPO: 'A808', status: 'bidding' }),
  P('PORCH', 'Porch and beam', 'Demo Builder Group', '310 Demo Hollow Rd, Memphis, TN 38104', { autoPO: 'P310' }),
  P('WASH', 'Pressure Wash Demo Community Bank, Murfreesboro', 'Demo Community Bank', '', { autoPO: 'B500' }),
  P('ACC', 'Demo Community Bank account', 'Demo Community Bank', '', { autoPO: 'B501', acctJob: true, workOrders: [], type: 'Maintenance' })]);
H.cset('customers', [{ id: 'C1', name: 'Demo Rentals Holdings' }, { id: 'C2', name: 'Demo Builder Group' }, { id: 'C3', name: 'Demo Community Bank' }]);
H.cset('subs', [{ id: 'S1', name: 'Demo Paint Inc', trade: 'Painting' }]); H.cset('vendors', []);
const I = (id, num, pid, client, memo, o) => Object.assign({ id, type: 'client', source: 'quickbooks', qbKey: 'QB:invoice:' + num + ':d', qbNum: num, invNum: num, importedHistory: true, noSend: true, noReminders: true, pid, client, amt: 100 + (+num % 90), status: 'paid', paid: true, paidDate: D(-20), date: D(-25), qbMemo: memo, desc: 'QuickBooks invoice #' + num + (memo ? ' — ' + memo : ''), linkedBy: pid ? 'QuickBooks import — the only job of this customer' : '', autoLinked: !!pid, createdAt: T(-25), importedAt: T(-1) }, o);
const B = (id, num, pid, desc, o) => Object.assign({ id, type: 'sub', source: 'quickbooks', qbKey: 'QB:bill:' + num + ':demo', qbNum: num, invNum: num, sub: 'Demo Paint Inc', subId: 'S1', pid, amt: 237.61, date: D(-3), recvDate: D(-3), status: 'received', desc, importedHistory: true, createdAt: T(-2), importedAt: T(-1) }, o);
H.cset('invs', [
  I('W1', '901', 'BATH', 'Demo Builder Group', 'paint at 310 Demo Hollow Rd'), I('W2', '902', 'BATH', 'Demo Rentals Holdings', 'Front office repairs at 2511 clover rd.'),
  I('W3', '903', 'WASH', 'Demo Community Bank', '1700 Demoway avenue Nashville, TN 37203 - Window replacement'), I('W4', '904', 'WASH', 'Demo Community Bank', 'small repair of the front door at the Franklin branch'),
  I('W5', '905', 'BUILD', 'Demo Rentals Holdings', 'wall paper installed at Olive Branch store @ 7011 birch cv.'), I('W6', '906', 'BATH', 'Demo Rentals Holdings', 'SERVICE CALL TO FIX GATE'),
  I('W7', '907', 'WASH', 'Demo Community Bank', '1700 Demoway Avenue, Nashville TN 37203 - Window replacement'),
  I('OK1', '910', 'BATH', 'Demo Rentals Holdings', 'Upgraded ADA bathroom at 2650 Mt. Sample store'), I('HAND', '911', 'BATH', 'Demo Rentals Holdings', 'at 9 Other St', { pidManual: true, linkedBy: 'Office Demo' }),
  I('N1', '920', '', 'Demo Rentals Holdings', 'front column repairs @ 71 pebble rd'), I('N2', '921', '', 'Demo Community Bank', 'lobby paint at 12 Sample Pike, Franklin, TN 37064'), I('N3', '922', '', 'Demo Rentals Holdings', 'service call'),
  B('B1', '012', '', 'QuickBooks bill #012'), B('B2', '013', 'BATH', 'QuickBooks bill #013 — trim at 310 Demo Hollow Rd', { qbMemo: 'trim at 310 Demo Hollow Rd', linkedBy: 'QuickBooks import', autoLinked: true, amt: 88.5 })]);
H.cset('expenses', [{ id: 'EXPQ-B2', pid: 'BATH', subInvId: 'B2', _fromSub: true, vendor: 'Demo Paint Inc', desc: 'Sub Invoice: trim', amt: 88.5, amount: 88.5, date: D(-3), source: 'quickbooks', status: 'pending', category: 'Subcontractor', createdAt: T(-2) }]);
H.cset('gc_automation_pause', { paused: false });
const inv = (A, id) => A.ev(id => { const c = window._crm; return JSON.parse(JSON.stringify(((c.invs && c.invs.length ? c.invs : c.invoices) || []).find(x => x && x.id === id) || null)); }, id);
const pids = A => A.ev(() => { const c = window._crm, o = {}; ((c.invs && c.invs.length ? c.invs : c.invoices) || []).forEach(i => { if (i) o[i.id] = i.pid || ''; }); return o; });
const wos = A => A.ev(() => ((window._crm.projects.find(p => p.id === 'ACC') || {}).workOrders || []).map(w => ({ id: w.id, t: w.title, u: w.unit, st: w.status, pr: w.price, a: !!w.archived })));
async function open(A, tab){
  await H.waitFor(A, () => !!(window._crm && window._setView && window._gcMatchOkUI && window._gcAcctJob) && (window._crm.projects || []).length >= 5 && (window._crm.invs || window._crm.invoices || []).length >= 10, null, 90000);
  await A.ev(() => window._setView('taxcenter')); await H.waitFor(A, () => !!document.getElementById('mok-btn'), null, 30000);
  await A.ev(t => window._gcMatchOkUI.open(t), tab); await H.sleep(900);
}
async function press(A, sel){
  await A.ev(() => { window._gcMatchOkUI.state().UI.msg = ''; const m = document.querySelector('[data-mok-msg]'); if (m) m.remove(); });
  await A.page().click(sel, { timeout: 8000 }); try { await H.waitFor(A, () => !!document.querySelector('[data-mok-msg]'), null, 8000); } catch (e) {} await H.sleep(350);
  return A.ev(() => (document.querySelector('[data-mok-msg]') || {}).textContent || '');
}
const row = k => '#mok [data-mok-w="invs:' + k + '"]', listed = A => A.ev(() => [...document.querySelectorAll('#mok [data-mok-w]')].map(x => x.getAttribute('data-mok-w').split(':')[1]).sort());
const clean = X => ({ d: X.dialogs.filter(d => d.type !== 'beforeunload'), e: X.errs.filter(e => !/ResizeObserver|Failed to fetch|NetworkError|net::|Load failed/i.test(e)) });

console.log('L. the list');
const A = await H.computer('office', { build: BUILD }); await H.signIn(A, OFFICE, 60000); await open(A, 'q');
const p0 = await pids(A);
ok(p0.W1 === 'BATH' && ['W2', 'W3', 'W4', 'W5', 'W6'].every(k => p0[k]) && !p0.N1 && !p0.N2 && !p0.N3, 'L0 loading moved nothing and placed nothing by the customer\'s name', p0);
if (!await A.ev(() => !!window._gcMatchOkUI.wrong)) { ok(false, 'L1 the wrong-job list is not there'); await A.close(); console.log('FAIL test_QBJOB: ' + pass + ' passed, ' + fail + ' failed'); process.exit(1); }
await A.page().click('#acu-msub [data-acu-sub="wrong"]'); await H.sleep(500);
let L = await listed(A); const txt = await A.ev(() => document.getElementById('mok').innerText);
ok(JSON.stringify(L) === JSON.stringify(['B2', 'W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7']), 'L1 the wrong ones are listed; the right one, a person\'s pick and the ones with no job are not', L);
ok(/Invoices that look like they are on the wrong job/.test(txt) && !/quickbooks/i.test(txt), 'L2 its name; the accounting program is not named', (txt.match(/.*quickbooks.*/i) || [])[0]);
const t1 = await A.ev(k => document.querySelector(k).innerText, row('W1')), t2 = await A.ev(k => document.querySelector(k).innerText, row('W2')), t3 = await A.ev(k => document.querySelector(k).innerText, row('W3'));
ok(/Bathroom remodel/.test(t1) && /310 Demo Hollow/i.test(t1) && /→ .*Porch and beam/.test(t1), 'L3 a row: the job now, why, the proposed job', t1);
ok(/No job has this address: 2511 Clover Rd/i.test(t2) && /Make the job/.test(t2), 'L4 no job has the address → it says so and offers to make the job', t2);
ok(/Make a small job in this account/.test(t3) && /1700 Demoway/i.test(t3) && /Nashville/.test(t3) && /Window replacement/.test(t3), 'L5 a customer with a running account → "Make a small job in this account" with the place and the work', t3);
ok(JSON.stringify(await pids(A)) === JSON.stringify(p0) && !(await wos(A)).length, 'L6 opening the list moved nothing and made nothing');
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/list_computer.png' });
const b1 = await inv(A, 'W1'); let msg = await press(A, row('W1') + ' [data-mok="wok"]'); let x = await inv(A, 'W1');
ok(x.pid === 'PORCH' && x.po === 'P310' && !(await listed(A)).includes('W1') && x.amt === b1.amt && x.status === 'paid', 'L7 OK on a row → on that job, off the list, its money untouched', { msg, pid: x.pid });
for (const k of ['W3', 'W7', 'B2']) await A.page().check(row(k) + ' [data-mok-tick]');
msg = await press(A, '#mok [data-mok="wmany"]'); await H.sleep(600); let w = await wos(A), i3 = await inv(A, 'W3'), i7 = await inv(A, 'W7');
ok(/3 moved/.test(msg), 'L8 three ticked rows, one press', msg);
ok(w.length === 1 && w[0].t === 'Window replacement' && /1700 Demoway/i.test(w[0].u) && w[0].st === 'done' && w[0].pr === '' && i3.pid === 'ACC' && i3.woId === w[0].id && i7.woId === w[0].id, 'L9 ONE small job for the same place and work, both invoices on it, no price made up', { w, i3: [i3.pid, i3.woId], i7: i7.woId });
const cost = await A.ev(() => window._crm.expenses.filter(e => e.subInvId === 'B2').map(e => e.pid)), tot = await A.ev(() => { const c = window._crm, p = c.projects.find(p => p.id === 'ACC'); return window._gcAcctJob.AJ.totals(p, c.invs && c.invs.length ? c.invs : c.invoices, []).invoiced; });
ok((await inv(A, 'B2')).pid === 'PORCH' && JSON.stringify(cost) === '["PORCH"]', 'L10 a moved bill takes its one job cost along', cost);
ok(tot > 0 && Math.abs(tot - i3.amt - i7.amt) < 0.01, 'L11 the invoices count in the account', tot);
if (SHOTS) { await A.ev(() => { const h = [...document.querySelectorAll('#mok .mok-h3')].pop(); if (h) h.scrollIntoView(); }); await H.sleep(200); await A.page().screenshot({ path: SHOTS + '/moved_lately_computer.png' }); }
const undo = async id => { const lg = await A.ev(id => { const l = window._gcMatchOkUI.moved().find(z => z.undo.id === id); return l && l.id; }, id); return press(A, '#mok [data-mok-mv="' + lg + '"] [data-mok="mvundo"]'); };
await undo('W7'); await undo('W3'); i3 = await inv(A, 'W3'); w = await wos(A);
ok(i3.pid === 'WASH' && !i3.woId && w.length === 1 && w[0].a, 'L12 ↩ Undo → back on the job it was on; the small job made for it is archived (kept)', { pid: i3.pid, wo: i3.woId, w });
await undo('B2');
ok((await inv(A, 'B2')).pid === 'BATH' && await A.ev(() => window._crm.expenses.find(e => e.subInvId === 'B2').pid) === 'BATH', 'L13 ↩ Undo of a bill puts its job cost back too');
L = await listed(A); ok(['W3', 'W7', 'B2'].every(k => L.includes(k)), 'L14 what was undone is asked about again', L);
await press(A, row('W6') + ' [data-mok="wstay"]'); ok((await inv(A, 'W6')).pid === 'BATH' && !(await listed(A)).includes('W6'), 'L15 "It is right here" → stays, not asked again');
await A.page().click(row('W5') + ' [data-mok="wpickopen"]'); await A.page().fill(row('W5') + ' [data-mok-wsearch]', 'bathroom'); await H.sleep(200); await press(A, row('W5') + ' [data-mok-whits] [data-mok="wpick"]');
ok((await inv(A, 'W5')).pid === 'BATH' && !(await listed(A)).includes('W5'), 'L16 pick another job → there, a person\'s pick, off the list');
await A.page().click(row('W2') + ' [data-mok="wmake"]'); await H.sleep(700);
const form = await A.ev(() => [...document.querySelectorAll('input,textarea')].filter(e => e.offsetParent && !e.closest('#mok')).map(e => e.value).join(' | '));
ok(/2511 Clover Rd/i.test(form) && (await A.ev(() => window._crm.projects.length)) === 5, 'L17 Make the job → the normal form, filled in; nothing is made until a person saves it', form);
await A.ev(() => { const o = document.getElementById('gc-np-ov'); if (o) o.remove(); });

console.log('C. the cards');
await A.ev(() => window._gcMatchOkUI.open('q')); await H.sleep(500);
const card = id => '#mok [data-mok-q="rec:invs:' + id + '"]', ct = await A.ev(ks => ks.map(k => (document.querySelector(k) || {}).innerText || ''), [card('N1'), card('N2'), card('N3')]);
ok(/No job has this address: 71 Pebble Rd/i.test(ct[0]) && /Bathroom remodel/.test(ct[0]), 'C1 an invoice with no job: "No job has this address", and the customer\'s jobs as suggestions', ct[0]);
ok(/Make a small job in this account/.test(ct[1]) && /12 Sample Pike/i.test(ct[1]), 'C2 …with a running account: the small job is proposed', ct[1]);
ok(/· Lobby paint\s*\n/.test(ct[1]) && !/quickbooks/i.test(ct.join(' ')), 'C2b the work without the place in it; the accounting program is not named', ct[1]);
ok(/name alone/.test(ct[2]) && /Bathroom remodel/.test(ct[2]), 'C3 …with only a customer: his jobs are suggestions, nothing is picked', ct[2]);
if (SHOTS) { await A.ev(k => { const c = document.querySelector(k); if (c) c.scrollIntoView({ block: 'center' }); }, card('N2')); await H.sleep(200); await A.page().screenshot({ path: SHOTS + '/cards_computer.png' }); }
await press(A, card('N2') + ' [data-mok="small"]'); x = await inv(A, 'N2'); ok(x.pid === 'ACC' && !!x.woId && !(await A.ev(k => !!document.querySelector(k), card('N2'))), 'C4 one press → on its small job in the account', [x.pid, x.woId]);

console.log('I. the older importer, the same bill again with its memo and line job');
const day = (await inv(A, 'B1')).date.split('-'), csv = 'Transaction Detail by Account\nDate,Transaction Type,Num,Name,Customer,Memo/Description,Class,Split,Amount\nJob Materials\n' + day[1] + '/' + day[2] + '/' + day[0] + ',Bill,012,Demo Paint Inc,Demo Builder Group:Porch and beam,porch paint,Construction,Accounts Payable (A/P),237.61\n';
const n0 = Object.keys(await pids(A)).length;
await A.ev(async c => { const p = await window._gcQbCsvPlan(c); await window._gcQbCsvApply(p); }, csv); await H.sleep(1500);
x = await inv(A, 'B1'); const st = await A.ev(() => { const c = window._crm, l = (c.invs && c.invs.length ? c.invs : c.invoices); return { n: l.length, cost: (c.expenses || []).filter(e => e.subInvId === 'B1').map(e => e.pid) }; });
ok(st.n === n0, 'I1 not doubled', st);
ok(x.qbMemo === 'porch paint' && /Porch and beam/.test(x.qbCust || '') && x.pid === 'PORCH' && JSON.stringify(st.cost) === '["PORCH"]', 'I2 memo and line job filled in, the bill is on its job with one job cost', { x: [x.qbMemo, x.qbCust, x.pid, x.matchWhy], cost: st.cost });
const zA = clean(A); await A.close();

console.log('P. a phone');
const F = await H.computer('phone', { build: BUILD, mobile: true }); await H.signIn(F, OFFICE, 60000); await open(F, 'wrong');
/* the full screens instead of the phone's home */
const CLR = () => { try { if (window._gcSetFieldMode) window._gcSetFieldMode(false); } catch (e) {} document.documentElement.classList.remove('_fieldmode', '_fmAppOpen', '_fm', 'gc-fh-on'); document.querySelectorAll('#_gcJobPick,#_gcJobDash,#_gcFieldHomeOv,#_gcAppTabs,#_gcAppHead,#_gcDeskBtn,#gc-fh-backfield,.gc-fh-sheet,._gcSheetOv').forEach(e => e.remove()); [...document.body.children].forEach(e => { if (/WRONG SITE/.test(e.textContent) && e.offsetHeight < 200) e.remove(); }); };
await F.ev(CLR); await H.sleep(2500); await F.ev(CLR); await open(F, 'wrong'); await F.ev(CLR); await H.sleep(300);
const wide = await F.ev(() => { const m = document.getElementById('mok'); const h = m.querySelector('.mok-h3'); h.scrollIntoView({ block: 'center' }); const hb = h.getBoundingClientRect(), top = document.elementFromPoint(hb.left + 20, hb.top + 8); return { seen: !!top && m.contains(top), on: top && [top.id, String(top.className).slice(0, 60), (top.closest('body > *') || {}).id], w: m.getBoundingClientRect().width, cards: m.querySelectorAll('[data-mok-w]').length, over: [...m.querySelectorAll('.mok-card,.mok-card *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className || e.tagName).slice(0, 5), small: [...m.querySelectorAll('.mok-card button')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 28).length }; });
ok(wide.cards >= 2 && wide.seen && wide.w > 250 && !wide.over.length && !wide.small, 'P1 the list fits a phone, buttons big enough to press', wide);
if (SHOTS) {
  await F.ev(() => document.querySelector('#mok .mok-h3').scrollIntoView()); await F.ev(() => scrollBy(0, -90)); await H.sleep(300); await F.page().screenshot({ path: SHOTS + '/list_phone.png' });
  await F.ev(() => window._gcMatchOkUI.open('q')); await H.sleep(400); await F.ev(CLR); await F.ev(k => { const c = document.querySelector(k); if (c) c.scrollIntoView({ block: 'start' }); }, card('N1')); await H.sleep(300); await F.page().screenshot({ path: SHOTS + '/card_phone.png' });
}
const zF = clean(F); await F.close();
ok(!zA.d.length && !zF.d.length, 'Z1 no pop-ups', [zA.d, zF.d]); ok(!zA.e.length && !zF.e.length, 'Z2 no page errors', [zA.e.slice(0, 4), zF.e.slice(0, 4)]);
console.log((fail ? 'FAIL' : 'PASS') + ' test_QBJOB: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
