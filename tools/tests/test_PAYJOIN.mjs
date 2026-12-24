/* PAYJOIN (12/24): two people put a payment on the same invoice, with real clicks on two computers; nothing they typed may disappear.
   Usage: node test_PAYJOIN.mjs [build] [build of the second computer]   (an r316 build there = a page left open since before the release)
   Made-up data only. Five invoices, the same four things in five orders: O office types, M admin types, C a card payment lands, S an old copy of
   the invoice (turned overdue, newer stamp, no payments) lands in the cloud. Then: one page asleep, one payment taken off, both reloaded.
   PAYJOIN_ONLY=alone runs only what one person alone does (steps 3b, 3c). */
import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';
const build = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), build2 = path.resolve(process.argv[3] || build), oldPage = build2 !== build;
const H = await import(pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'lib/wN/harness_demo.mjs')).href);
const alone = process.env.PAYJOIN_ONLY === 'alone'; let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } }, t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';
const D = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin');
ACC['demo.office@example.com'] = { id: 'uid-office', name: 'Demo Office', role: 'staff' }; H.resetCloud();
H.cset('users', [{ id: 'u1', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo Office', email: 'demo.office@example.com', role: 'Office', payType: 'salary', active: true }]);
H.cset('projects', [{ id: 'RES', name: 'Sample RES', client: 'Sample RES', autoPO: 'S-RES', address: '10 Sample St, Memphis, TN', status: 'active', contract: 90000, companyId: 'construction', contractStatus: 'signed', contractSignedAt: D(-40), createdAt: D(-60), updatedAt: D(-1) }]);
const IDS = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'VA', 'VB'], ORDERS = { V1: 'OMCS', V2: 'MOSC', V3: 'COMS', V4: 'SCMO', V5: 'OSMC' };
const inv0 = id => ({ id, pid: 'RES', invNum: '70' + id.slice(1), type: 'client', amt: 8000, status: 'sent', date: D(-40), sentDate: D(-40), dueDate: D(-5), due: D(-5), companyId: 'construction', updatedAt: new Date(Date.now() - 864e5).toISOString() });
H.cset('invs', IDS.map(inv0)); for (const k of ['subs', 'invoices', 'projectPayments', 'schedule', 'leads', 'gc_portal_payments', 'estimates', 'gcAcctRegister', 'cos', 'expenses']) H.cset(k, []);
const ready = x => H.waitFor(x, () => (window._crm && window._crm.invoices || []).length > 0 && !!window.GCOneSrc && !!window.gcPaymentLedger && !!window._gcDecisions, null, 120000);
const open = async (e, b) => { const x = await H.computer('t-' + e.split('@')[0], { build: b, viewport: { width: 1200, height: 760 } }); await H.signIn(x, e, 9000); await ready(x); await H.sleep(6000); return x; };
const O = await open('demo.office@example.com', build), M = alone ? O : await open(ADM, build2); console.log(T(), 'both open', oldPage ? '(the admin page runs the old version)' : '');
const type = async (x, id, a) => { await x.ev(id => window.gcPaymentLedger.open(id), id); await H.sleep(500); await x.page().fill('#gc-pl-amount', String(a)); await x.page().click('#gc-pl-box button:has-text("Record Payment")', { timeout: 20000 }); let said = ''; for (let i = 0; i < 150 && !said; i++) { said = await x.ev(() => (document.querySelector('#gc-pl-status') || {}).textContent || ''); if (!said) await H.sleep(30); } await H.sleep(900); return said; };
const shut = x => x.ev(() => window.gcPaymentLedger.close()), pull = x => x.ev(() => { try { window._gcPullNow && window._gcPullNow(); } catch (e) {} return 1; });
const land = (id, f) => { const l = H.cget('invs'), i = l.findIndex(x => x.id === id); l[i] = f(l[i]); H.cset('invs', l); };
/* the customer pays by card in the portal: the server only writes its own record (gc_portal_payments); a CRM page books it on the invoice, as always */
const card = async id => { H.cset('gc_portal_payments', (H.cget('gc_portal_payments') || []).concat([{ id: 'CARD-' + id, sid: 'cs_' + id, pid: 'RES', invId: id, invNum: inv0(id).invNum, amount: 500, method: 'card', status: 'paid', paidAt: new Date(Date.now() - 6e4).toISOString(), createdAt: new Date(Date.now() - 7e4).toISOString() }])); await O.ev(() => window._gcAuto5.pullPays(true)); };
const stale = id => land(id, () => Object.assign(inv0(id), { status: 'overdue', updatedAt: new Date(Date.now() + 1500).toISOString() }));
const see = l => Object.fromEntries((l || []).map(i => [i.id, ((i.payments || []).filter(p => p.status !== 'void').map(p => p.amount).sort((a, b) => a - b).join('+') || '0') + '/' + i.status + '/' + (i.openBalance == null ? '' : i.openBalance)]));
const waits = async () => oldPage ? await O.ev(async () => { const l = (await window.idbGet('invoicePayments')) || {}, I = window.GCOneSrc.inv; return ((await window.idbGet('invs')) || []).map(i => [i.id, I.missing(i, l[i.id]).map(p => p.amount).join('+')]).filter(x => x[1]); }) : [];
const all = async () => { const f = async x => ({ screen: see(await x.ev(() => window._crm.invoices)), disk: see(await x.ev(() => window.idbGet('invs'))) }); return { cloud: { disk: see(H.cget('invs')) }, office: await f(O), admin: await f(M) }; };
const settle = async (want, ms, who) => { const t = Date.now(); let a, held = 0; for (;;) { a = await all(); const miss = []; for (const [w, v] of Object.entries(a)) if (!who || who.includes(w)) for (const [k, m] of Object.entries(v)) for (const [id, x] of Object.entries(want)) if (m[id] !== x) miss.push([w, k, id, m[id], x].join(' ')); if (!miss.length && !held) { held = 1; await pull(O); await pull(M); await H.sleep(15000); continue; } /* right once is not enough: it must still be right 15 s later */ if (!miss.length || Date.now() - t > ms) return miss; held = 0; await pull(O); await pull(M); await H.sleep(4000); } };

let five = {}, six = {}, r;
if (!alone) {
console.log('1. four things in five orders on five invoices');
for (const id of Object.keys(ORDERS)) for (const w of ORDERS[id]) { if (w === 'O') await type(O, id, 1000); else if (w === 'M') await type(M, id, 700); else if (w === 'C') { await card(id); await H.sleep(700); } else { stale(id); await H.sleep(300); } }
const line = await O.ev(() => (document.getElementById('gc-pl-sent') || {}).textContent); ok(/Saved for everyone|Saving for everyone/.test(line || ''), 'the payment screen says whether it reached everyone', line);
await shut(O); await shut(M); five = Object.fromEntries(Object.keys(ORDERS).map(id => [id, '500+700+1000/partial/5800'])); r = await settle(five, 90000, oldPage ? ['cloud', 'office'] : null);
ok(!r.length, T() + ' every payment is on its invoice: cloud, both screens, both computers', r);
console.log('2. both type at the same second');
await Promise.all([type(O, 'V6', 1000), type(M, 'V6', 700)]); await shut(O); await shut(M); six = Object.assign({}, five, { V6: '700+1000/partial/6300' }); r = await settle(six, 60000, oldPage ? ['cloud', 'office'] : null); ok(!r.length, T() + ' both payments stay', r);
if (!oldPage) {
  console.log('3. the admin computer sleeps; the office takes one payment off and adds one; the admin wakes up and types');
  await M.ctx.setOffline(true); await O.ev(() => window.gcPaymentLedger.open('V1')); await H.sleep(700); const pid = await O.ev(() => window._crm.invoices.find(i => i.id === 'V1').payments.find(p => p.amount === 1000).id);
  await O.page().click(`#gc-pl-box button[onclick*="${pid}"]`, { timeout: 15000 }); await O.page().click('#gc-sheet button:not([data-gc-sheet="cancel"])', { timeout: 15000 }); await H.sleep(2500); await type(O, 'V1', 300); await shut(O); await H.sleep(8000);
  await type(M, 'V1', 40); await shut(M); await M.ctx.setOffline(false); await H.sleep(3000); six.V1 = '40+300+500+700/partial/6460'; r = await settle(six, 90000); ok(!r.length, T() + ' the removed 1,000 stays off, the other four are there', r);
}
}
console.log('3b. alone: the page itself writes a list it read just before the payment (its sent / overdue sweep), and a server list lands');
for (const by of ['click', 'code']) { const id = by === 'click' ? 'V7' : 'V8'; await O.ev(async () => { window.__was = JSON.parse(JSON.stringify(await window.idbGet('invs'))); return 1; });
  if (by === 'click') await type(O, id, 1500); else { await O.ev(id => window.gcPaymentLedger.open(id), id); await H.sleep(500); await O.page().fill('#gc-pl-amount', '1500'); await O.ev(() => window.gcPaymentLedger.addPayment()); await H.sleep(600); }
  await O.ev(async id => { const l = window.__was; l.forEach(i => { if (i.id === id) i.status = 'overdue'; }); window.__GC_MANUAL_SAVE__ = true; await window.idbSet('invs', l); window.__GC_MANUAL_SAVE__ = false; window._setInvoices(l.slice()); window._supaUpsert('invs', l); return 1; }, id); stale(id); await shut(O); six[id] = '1500/partial/6500'; }
r = await settle(six, 90000, oldPage ? ['cloud', 'office'] : null); ok(!r.length, T() + ' the 1,500 stays, typed or booked', r);
console.log('3c. alone: Record Payment clicked twice, and the next invoice opened while the first one is still being saved (a slow computer)');
await O.ev(() => { const g = window.idbSet; window.__idbSet = g; window.idbSet = async function (k) { if (k === 'invoicePayments' || k === 'invs') await new Promise(r => setTimeout(r, 900)); return g.apply(this, arguments); }; return 1; });
await O.ev(() => window.gcPaymentLedger.open('V9')); await H.sleep(600); await O.page().fill('#gc-pl-amount', '1500'); await O.page().dblclick('#gc-pl-box button:has-text("Record Payment")', { timeout: 20000 }); await O.ev(() => { window.gcPaymentLedger.open('VA'); return 1; }); await H.sleep(600); await O.page().fill('#gc-pl-amount', '3000'); await O.page().click('#gc-pl-box button:has-text("Record Payment")', { timeout: 20000 }); await H.sleep(6000);
await O.ev(() => { window.idbSet = window.__idbSet; return 1; }); await shut(O); six.V9 = '1500/partial/6500'; six.VA = '3000/partial/5000'; r = await settle(six, 60000, oldPage ? ['cloud', 'office'] : null); ok(!r.length, T() + ' 1,500 on the first (once), 3,000 on the second', r);
console.log('4. an old copy lands again, then both reload'); if (!alone) for (const id of ['V2', 'V6']) stale(id); await H.sleep(1500);
for (const x of oldPage || alone ? [O] : [O, M]) { await x.page().reload({ waitUntil: 'domcontentloaded', timeout: 90000 }); await ready(x); await H.sleep(5000); }
r = await settle(six, 90000, oldPage ? ['cloud', 'office'] : null); ok(!r.length, T() + ' after the reload everything is still there', r);
console.log('5. Data check: a payment that is only in the separate list');
const SHOTS = process.env.PAYJOIN_SHOTS, shot = async n => { if (SHOTS) await O.page().screenshot({ path: SHOTS + '/' + n + '.png' }); };
if (SHOTS) { await O.ev(() => window.gcPaymentLedger.open('VA')); await H.sleep(700); await O.page().fill('#gc-pl-amount', '500'); await O.page().click('#gc-pl-box button:has-text("Record Payment")', { timeout: 20000 }); for (let i = 0; i < 40; i++) { if (/^\D*Saved for everyone/.test(await O.ev(() => (document.getElementById('gc-pl-sent') || {}).textContent || ''))) break; await H.sleep(500); } await shot('payment-saved-for-everyone'); await shut(O); }
{ const l = H.cget('invoicePayments') || {}; l.VB = [{ id: 'LOST-1', amount: 250, date: D(-3), type: 'Payment', method: 'Check', at: new Date(Date.now() - 3 * 864e5).toISOString() }]; H.cset('invoicePayments', l); await pull(O); await O.ev(async l => { await window.idbSet('invoicePayments', l); return 1; }, l); await H.sleep(9000);
  await O.page().keyboard.press('Escape'); await O.ev(() => { window._gcOneSrc.openAll(); return 1; }); await H.sleep(1500); const q = '[data-os-modal="admin"] [data-os-flag="ledger_off"]', txt = await O.ev(q => [...document.querySelectorAll(q)].map(e => e.textContent).join(' | '), q), n0 = see(await O.ev(() => window._crm.invoices)).VB;
  ok(/250/.test(txt) && /No payment reminder/.test(txt) && /^0\/(sent|overdue)\/$/.test(n0), 'the office sees it; nothing is put back by itself', { txt, n0 }); await shot('data-check-put-it-back'); const fn0 = O.fn.length;
  await O.page().click(q + ' button:has-text("Put it back")', { timeout: 15000 }); await O.page().click('[data-os-confirm] [data-os-yes]', { timeout: 15000 }); six.VB = '250/partial/7750'; r = await settle({ VB: six.VB }, 60000, oldPage ? ['cloud', 'office'] : null); ok(!r.length, T() + ' one tap: it is on the invoice', r);
  const sent = O.fn.slice(fn0).filter(f => /sms|text|mail|send|remind/i.test(f.name + JSON.stringify(f.body || '').slice(0, 200))).filter(f => f.method !== 'GET').map(f => [f.name, f.method, f.query, f.body]); ok(!sent.length, 'no message goes out (only looking at the inbox is a GET)', sent); }
const ledger = H.cget('invoicePayments') || {}; ok((alone ? [] : ['V2', 'V3', 'V6']).every(id => (ledger[id] || []).filter(p => !p.voided).length === 2) || oldPage, 'the separate payment list has both typed payments too', ledger);
ok(O.errs.length === 0, 'no page errors', O.errs.slice(0, 3));
if (oldPage) console.log('  waiting on Data check:', JSON.stringify(await waits()));
console.log(`PAYJOIN: ${pass} passed, ${fail} failed, ${T()}`); process.exit(fail ? 1 : 0);
