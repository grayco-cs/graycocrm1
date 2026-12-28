// test_ACCTANS.mjs <build-dir> [shots-dir] — patch ACCTANS (owner 12/24, four accounting answers). Offline, made-up people, jobs and money.
//   A  a customer invoice waiting for "Approve & send": the staff see it in the job's Invoices folder with "Not shown to the customer until approved".
//   D  the PM logs a check on a job with no invoice → one invoice, already paid by that check; again on a second computer → still one; every money
//      place says the same; no approval card, nothing to the customer; the job does not complete itself from it. An online payment whose invoice is
//      not there, and a payment typed on no job (📥 Needs a job → pick the job) → the same. A payment with one open invoice goes on that one.
//   B  the customer paid more than was billed: one "Refund due" card for the admins and the office, none for the PM. "Keep as credit" needs a reason
//      and keeps it away until the amount grows. "Refund sent" → method, date, note → the refund is in the payment ledger, the card is gone.
//   E  the customer pays more than the contract (owner 12/24: "Yes refund"): billed in full → no new invoice, the money goes on the last paid one; a
//      little left → an invoice for only that, with the whole payment on it. One Refund due card with the extra, the same from every way to record it.
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || process.env.GC_SHOTS || '';
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.resolve(build, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); return !!c; };
const D = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), ISO = d => new Date(Date.now() + d * 864e5).toISOString();
const ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'), wait = H.sleep;
ACC['demo.pm@example.com'] = { id: 'uid-pm', name: 'Demo Pm', role: 'staff' }; ACC['demo.office@example.com'] = { id: 'uid-office', name: 'Demo Office', role: 'staff' };
H.resetCloud();
H.cset('users', [{ id: 'u1', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo Pm', email: 'demo.pm@example.com', role: 'Project Manager', payType: 'salary', active: true },
  { id: 'u-office', name: 'Demo Office', email: 'demo.office@example.com', role: 'Office', payType: 'salary', active: true }]);
const job = (id, name, o) => Object.assign({ id, name, client: name + ' Customer', autoPO: 'S-' + id, address: id.length + '0 Sample ' + id + ' St, Memphis, TN', status: 'active', pct: 40, pm: 'Demo Pm', pmEmail: 'demo.pm@example.com', type: 'Residential', companyId: 'construction', contract: 9000, contractStatus: 'signed', contractSignedAt: D(-40), createdAt: D(-41), start: D(-30) }, o);
H.cset('projects', [job('OVR', 'Sample Overpaid Bath'), job('OV2', 'Sample Credit Deck'), job('WAI', 'Sample Waiting Porch'), job('CHK', 'Sample Check Fence', { contract: 0 }), job('ONL', 'Sample Online Gutter'), job('NEE', 'Sample Needs Siding'), job('OPN', 'Sample Open Tile'), job('REC', 'Sample Record Shed'), job('PRT', 'Sample Part Garage'),
  job('FUL', 'Sample Full Roof', { contract: 2000 }), job('SOM', 'Sample Some Left', { contract: 2000 }), job('NOC', 'Sample No Contract', { contract: 0 })]);
const inv = (id, pid, num, amt, o) => Object.assign({ id, pid, invNum: num, type: 'client', client: '', amt, status: 'sent', date: D(-20), sentDate: D(-20), sentAt: ISO(-20), dueDate: D(10), companyId: 'construction', updatedAt: ISO(-1) }, o);
const pay = (id, a) => ({ id, amount: a, date: D(-3), method: 'Check', type: 'Payment' });
H.cset('invs', [inv('O1', 'OVR', '8001', 2000, { status: 'paid', paid: true, paidDate: D(-3), amountPaid: 2350, payments: [pay('PO1', 2350)] }), inv('O2', 'OV2', '8002', 1000, { status: 'paid', paid: true, paidDate: D(-3), amountPaid: 1100, payments: [pay('PO2', 1100)] }),
  inv('W1', 'WAI', '8003', 1500, { sentDate: '', sentAt: '' }), inv('W2', 'WAI', '8004', 700), inv('T1', 'OPN', '8005', 640), inv('G1', 'PRT', '8006', 5000),
  inv('F0', 'FUL', '8007', 500, { status: 'paid', paid: true, paidDate: D(-15) }), inv('F1', 'FUL', '8008', 1500, { status: 'paid', paid: true, paidDate: D(-5) }), inv('S1', 'SOM', '8009', 1500, { status: 'paid', paid: true, paidDate: D(-5) }), inv('N1', 'NOC', '8010', 400, { status: 'paid', paid: true, paidDate: D(-5) })]);
const CO = [{ id: 'CO1', pid: 'SOM', amt: 200, status: 'approved', desc: 'Extra vent' }, { id: 'CO2', pid: 'FUL', amt: 300, status: 'pending', desc: 'Extra flashing' }];
H.cset('changeOrders', CO); H.cset('cos', CO);
H.cset('invoicePayments', { O1: [pay('PO1', 2350)], O2: [pay('PO2', 1100)] });
H.cset('gc_approval_queue', [{ id: 'appr_inv_W1', kind: 'invoice', status: 'waiting', step: 'office', pid: 'WAI', jobName: 'Sample Waiting Porch', customer: 'Sample Waiting Porch Customer', amount: 1500, subject: 'Invoice 8003', body: 'Hello', meta: { invoiceId: 'W1' }, createdAt: ISO(-0.2), updatedAt: ISO(-0.2) }]);
H.cset('projectPayments', [{ id: 'PP-LOOSE', pid: '', amount: 480, date: D(-1), method: 'Check', payer: 'Somebody New', createdAt: ISO(-1) }, { id: 'PP-OPEN', pid: '', amount: 640, date: D(-1), method: 'Check', payer: 'Somebody Else', createdAt: ISO(-1) }]);
H.cset('gc_inv_seen', [{ id: '_start', at: ISO(-5) }]); H.cset('gc_portal_payments', []); for (const k of ['invoices', 'expenses', 'schedule', 'leads', 'subs', 'gc_office_tasks', 'projectDocs']) H.cset(k, []);
const clear = async c => { for (let i = 0; i < 4; i++) { const x = await c.ev(() => { const e = document.querySelector('.gc-note-sheet'); if (!e) return ''; const b = [...e.querySelectorAll('button')].pop(); if (b) b.click(); return 'x'; }); if (!x) return; await wait(400); } };
async function open(email, name, opt) { const x = await H.computer(name, Object.assign({ build }, opt || {})); await H.signIn(x, email, 9000); await H.waitFor(x, () => (window._crm && window._crm.projects || []).length > 0 && !!(window._gcAPX && window._gcPaidChecks && window._gcOneSrc), null, 60000); await wait(2500); await clear(x); x.page().setDefaultTimeout(4000); return x; }
const invs = (c, pid) => c.ev(pid => (window._crm.invoices || []).filter(x => x.pid === pid).map(x => JSON.parse(JSON.stringify(x))), pid);
const shot = async (c, f) => { if (SHOTS) try { await c.page().screenshot({ path: path.join(SHOTS, 'acctans_' + f + '.png') }); } catch (e) {} };
const refundRows = c => c.ev(() => { try { window._gcAPX.open('all'); window._gcAPX.draw(); } catch (e) {} return new Promise(r => setTimeout(() => r([...document.querySelectorAll('#gc-apx-mount .apx-row')].filter(x => /^refund:/.test(x.getAttribute('data-k') || '')).map(x => ({ k: x.getAttribute('data-k'), t: x.innerText.replace(/\s+/g, ' ').slice(0, 400) }))), 1500)); });
const tapRow = (c, k, re) => c.ev(([k, re]) => { const r = document.querySelector('#gc-apx-mount .apx-row[data-k="' + k + '"]'), b = r && [...r.querySelectorAll('button')].find(b => new RegExp(re).test(b.textContent)); if (b) b.click(); return !!b; }, [k, re]);
async function money(c, pid) { return c.ev(async pid => { const o = {}, p = window._crm.projects.find(x => x.id === pid), pl = window._gcExp2 && window._gcExp2.jobPL(pid); if (pl) o.strip = [pl.invoiced, pl.paid]; const j = await window._gcJobPnL(pid); o.pnl = [j.revenue, j.collected]; const cp = await window._gcCompanyPnL(), w = cp && (cp.rows || cp.jobs || []).find(x => x.pid === pid); if (w) o.company = [w.revenue, w.collected];
  const m = window._gcAcctModel({ basis: 'accrual', jobsPeriod: 'all', pm: '' }), a = m && m.jobs.rows.find(x => x.pid === pid); if (a) o.accounting = [a.billedAll, a.collected]; return o; }, pid); }
const agree = (m, b, p) => Object.keys(m).length >= 3 && Object.values(m).every(v => Math.abs(v[0] - b) < 0.01 && Math.abs(v[1] - p) < 0.01);

/* ── the PM, on a phone ── */
console.log('D · the PM logs a check on a job with no invoice');
const P = await open('demo.pm@example.com', 'aa-pm', { mobile: true });
await P.ev(() => window._gcPaidChecks.open('CHK')); await wait(500);
const say = await P.ev(() => (document.getElementById('gc-chk-ov') || { innerText: '' }).innerText.replace(/\s+/g, ' '));
ok(/invoice/i.test(say) && !/ask the office|the office will put/i.test(say), 'D1 the sheet says saving makes the invoice (it does not send him to the office)', say.slice(0, 300));
await P.page().fill('[data-chk="amount"]', '825.5'); await P.page().fill('[data-chk="no"]', '2201'); await P.ev(() => document.querySelector('[data-chk-act="save"]').click());
await H.waitFor(P, () => !document.getElementById('gc-chk-ov'), null, 15000); await wait(1500);
let L = await invs(P, 'CHK'); const own = L[0] || {};
ok(L.length === 1 && own.status === 'paid' && own.amt === 825.5 && (own.payments || []).length === 1 && own.payments[0].checkNo === '2201' && own.fromPayment === own.payments[0].id, 'D2 one invoice for the check: this job, $825.50, paid by that check, linked both ways', L);
const st = await P.ev(() => ({ job: window._crm.projects.find(x => x.id === 'CHK').status, act: (window._crm.projects.find(x => x.id === 'CHK').activity || []).map(x => x.text).join(' | '), ap: ((window._gcCustApprovals && window._gcCustApprovals().all) || []).map(x => x.id) }));
ok(st.job === 'active', 'D3 the job stays open (a paid invoice made from a check is not "paid in full" on a job with no contract amount)', st);
ok(/2201/.test(st.act) && !st.ap.some(x => /INV-PAY/.test(x)), 'D4 one line in the job history; no approval card, nothing for the customer', st);
const heldL = await P.ev(() => window._gcPaidChecks.held().map(x => x.checkNo)); ok(heldL.filter(x => x === '2201').length === 1, 'D5 the check is on 🏦 Checks to deposit once', heldL);
ok((await refundRows(P)).length === 0, 'B1 the PM gets no "Refund due" card');
await H.waitFor(P, () => true, null, 100); for (let i = 0; i < 40 && !(H.cget('invs') || []).some(x => x.pid === 'CHK'); i++) await wait(500);
ok((H.cget('invs') || []).filter(x => x.pid === 'CHK').length === 1, 'D6 in the cloud once');

/* ── an admin, on a computer ── */
console.log('D · the admin’s computer: the server’s change for the same check, an online payment, a payment with no job');
H.cset('gc_portal_payments', [{ id: 'op1', status: 'paid', pid: 'ONL', invId: '', amount: 390, method: 'card', paidAt: ISO(-0.1) }]);
const A = await open(ADM, 'aa-admin'); await H.waitFor(A, () => !!(window._gcAcctModel && window._gcJobPnL && window._gcExp2 && window.GCAcctAns), null, 20000);
const twice = await A.ev(async own => { const f = window._gcSrvApplyOne; if (!f) return 'no door'; const r = f({ op: 'create_invoice', id: 'apply_payinv_' + own.id, data: { invoice: own, payment: { id: own.fromPayment } } }); await new Promise(r => setTimeout(r, 1200)); return r; }, own);
L = await invs(A, 'CHK'); ok(L.length === 1 && twice && twice.ok, 'D7 the server’s own change for the same check arrives here too: still one invoice', { twice, n: L.length });
let m = await money(A, 'CHK'); ok(agree(m, 825.5, 825.5), 'D8 job strip, P&L, company P&L and Accounting: billed 825.50, paid 825.50 — once', m);
L = await H.waitFor(A, () => { const l = (window._crm.invoices || []).filter(x => x.pid === 'ONL'); return l.length ? l.map(x => ({ id: x.id, s: x.status, a: x.amt, n: (x.payments || []).length, o: x.onlinePays })) : null; }, null, 30000) || [];
ok(L.length === 1 && L[0].s === 'paid' && L[0].a === 390 && L[0].n === 1, 'D9 an online payment with no invoice → its own paid invoice on that job', L); m = await money(A, 'ONL'); ok(agree(m, 390, 390), 'D10 …and the money is counted once', m);
const need = await A.ev(() => { window._gcMoney.openNeeds(); const o = document.querySelector('.gc-money-ov'); return o ? [...o.querySelectorAll('[data-i]')].map(x => x.innerText.replace(/\s+/g, ' ').slice(0, 200)) : null; });
ok(need && need.filter(t => /Customer payment/.test(t)).length === 2, 'D11 the payments with no job are on 📥 Needs a job (no guess)', need);
const put = (who, pid) => A.ev(([who, pid]) => { const r = [...document.querySelectorAll('.gc-money-ov [data-i]')].find(x => x.innerText.includes(who)); if (!r) return 'no row'; const s = r.querySelector('select'); const oh = [...s.options].some(o => o.value === '__oh'); s.value = pid; r.querySelector('[data-m="save"]').click(); return { oh, t: r.innerText }; }, [who, pid]);
const r1 = await put('Somebody New', 'NEE'), r2 = await put('Somebody Else', 'OPN'); await wait(1500);
L = await invs(A, 'NEE'); ok(L.length === 1 && L[0].status === 'paid' && L[0].amt === 480 && r1.oh === false, 'D12 pick the job → its own paid invoice there (Overhead is not offered for a customer payment)', { L, r1 });
L = await invs(A, 'OPN'); ok(L.length === 1 && L[0].id === 'T1' && L[0].status === 'paid', 'D13 the job with one open invoice of that amount → that invoice is paid, no new one', { L, r2 });
m = await money(A, 'NEE'); const m2 = await money(A, 'OPN'); ok(agree(m, 480, 480) && agree(m2, 640, 640), 'D14 …both counted once everywhere', { m, m2 });
await A.ev(() => { const o = document.querySelector('.gc-money-ov'); if (o) o.remove(); });

const rec = async (pid, amt) => { await A.ev(() => window._gcOpenRecordCheck({ kind: 'in' })); await wait(500); await A.ev(([pid, amt]) => { document.getElementById('_rcJob').value = pid; document.getElementById('_rcAmt').value = amt; document.getElementById('_rcRef').value = '#77'; document.getElementById('_rcSave').click(); }, [pid, String(amt)]); await wait(1500); };
await rec('REC', 260); await rec('PRT', 500); L = await invs(A, 'REC'); const g1 = (await invs(A, 'PRT'))[0]; m = await money(A, 'REC');
ok(L.length === 1 && L[0].status === 'paid' && L[0].amt === 260 && agree(m, 260, 260), 'D15 the owner’s 🧾 Record a check on a job with no invoice → its own paid invoice, counted once', { L, m });
ok(g1.status === 'partial' && Math.abs(g1.amountPaid - 500) < 0.01, 'D16 …a 500.00 check on a job with a 5,000.00 invoice is a part payment (it does not mark the invoice paid in full)', g1);

console.log('A · the waiting invoice, as the staff see it');
const fol = await A.ev(async () => { const d = document.createElement('div'); d.id = 'aa-fold'; d.style.cssText = 'position:fixed;left:40px;top:80px;width:720px;padding:14px;background:#fff;z-index:2147483000;border:1px solid #e5e7eb;border-radius:10px;font-family:system-ui'; document.body.appendChild(d); const p = window._crm.projects.find(x => x.id === 'WAI'); await window._gcApprovalsRefresh(); window._gcOneSrc.mount(d, p, 'Invoices'); return [...d.querySelectorAll('[data-os-row]')].map(x => x.innerText.replace(/\s+/g, ' ')); });
await shot(A, 'not_shown_line'); await A.ev(() => document.getElementById('aa-fold').remove());
const w1 = fol.find(t => /8003/.test(t)) || '', w2 = fol.find(t => /8004/.test(t)) || '';
ok(/Not shown to the customer until approved/.test(w1) && !/In portal/.test(w1), 'A1 the waiting invoice is listed with "Not shown to the customer until approved"', fol); ok(/In portal/.test(w2) && !/Not shown/.test(w2), 'A2 the one that was sent still says "In portal"', fol);

console.log('B · refund due');
let R = await refundRows(A); ok(R.length === 2 && R.some(x => /Sample Overpaid Bath/.test(x.t) && /350\.00/.test(x.t) && /2,350\.00/.test(x.t) && /2,000\.00/.test(x.t)), 'B2 the admin sees one card per overpaid job: the job, how much, why', R);
await A.ev(() => { const r = document.querySelector('#gc-apx-mount .apx-row[data-k^="refund:"]'); if (r) r.scrollIntoView({ block: 'center' }); }); await shot(A, 'refund_card');
const badge = await A.ev(() => { const s = window._gcApprovalSet(); return JSON.stringify(s.groups || {}).split('Refund due').length - 1; }); ok(badge === 2, 'B3 both are in the approval count', badge);
await tapRow(A, 'refund:OV2', 'Keep as credit'); await wait(400); await A.ev(() => { const b = document.querySelector('[data-aa-ov] [data-aa="keep"]'); if (b) b.click(); }); await wait(300);
const why = await A.ev(() => (document.querySelector('[data-aa-ov]') || { innerText: '' }).innerText); ok(/reason/i.test(why), 'B4 "Keep as credit" asks for a reason first', why.slice(0, 200));
await A.page().fill('[data-aa-ov] [data-aa-f="why"]', 'Customer wants it on the next job').catch(() => {}); await A.ev(() => { const b = document.querySelector('[data-aa-ov] [data-aa="keep"]'); if (b) b.click(); }); await wait(1200);
R = await refundRows(A); ok(R.length === 1 && R[0].k === 'refund:OVR', 'B5 …then the card is gone and stays gone', R);
await A.ev(() => window._setInvoices(l => l.map(x => x.id === 'O2' ? Object.assign({}, x, { amountPaid: 1200, payments: x.payments.concat([{ id: 'PO2b', amount: 100, date: new Date().toLocaleDateString('en-CA'), type: 'Payment', method: 'Check' }]), updatedAt: new Date().toISOString() }) : x))); await wait(800);
R = await refundRows(A); ok(R.some(x => x.k === 'refund:OV2' && /200\.00/.test(x.t)), 'B6 the customer pays still more → the card is back with the new amount', R);
await A.ev(() => window._setInvoices(l => l.map(x => x.id === 'O2' ? Object.assign({}, x, { amountPaid: 1100, payments: x.payments.filter(p => p.id !== 'PO2b'), voidedPayments: [Object.assign({}, x.payments.find(p => p.id === 'PO2b'), { status: 'void', voidedAt: new Date().toISOString() })] /* taken off as the pages do it: with a mark, or another copy brings it back (PAYJOIN) */, updatedAt: new Date().toISOString() }) : x)));
await tapRow(A, 'refund:OVR', 'Refund'); await wait(500); await shot(A, 'refund_sheet');
ok(await A.ev(() => !!document.querySelector('[data-aa-ov] [data-aa-f="method"]') && /nothing is sent|only records/i.test(document.querySelector('[data-aa-ov]').innerText)), 'B7 the sheet: method, date, note — and it says nothing is sent');
await A.page().selectOption('[data-aa-ov] [data-aa-f="method"]', 'Check').catch(() => {}); await A.page().fill('[data-aa-ov] [data-aa-f="note"]', 'check 5150').catch(() => {});
await A.ev(() => { const b = document.querySelector('[data-aa-ov] [data-aa="sent"]'); if (b) { b.click(); b.click(); } }); await wait(3500);
const o1 = (await invs(A, 'OVR'))[0], led = await A.ev(async () => { let v = await window.idbGet('invoicePayments'); if (typeof v === 'string') v = JSON.parse(v); return (v.O1 || []).filter(x => x.type === 'Refund'); }), hist = await A.ev(() => (window._crm.projects.find(x => x.id === 'OVR').activity || []).map(x => x.text).join(' | '));
ok(led.length === 1 && led[0].amount === -350 && led[0].method === 'Check' && /5150/.test(led[0].note), 'B8 the refund is in the payment ledger once: -350.00, the method, the note (a double tap is one refund)', led);
ok(o1.status === 'paid' && Math.abs(o1.payments.reduce((t, x) => t + x.amount, 0) - 2000) < 0.01, 'B9 the invoice: 2,000 received, still paid', o1); ok(/Refund/.test(hist) && /350\.00/.test(hist), 'B10 one line in the job history', hist);
R = await refundRows(A); ok(!R.some(x => x.k === 'refund:OVR'), 'B11 the card is gone by itself', R); m = await money(A, 'OVR'); ok(agree(m, 2000, 2000), 'B12 every money place: billed 2,000, received 2,000', m);
const errs = (A.errs || []).concat(P.errs || []).filter(e => /acctans|GCAcctAns|refund/i.test(e)); ok(!errs.length, 'no page errors from this patch', errs);

console.log('the office');
await A.ev(() => window._setInvoices(l => l.map(x => x.id === 'O2' ? Object.assign({}, x, { amountPaid: 1300, payments: x.payments.concat([{ id: 'PO2c', amount: 200, date: new Date().toLocaleDateString('en-CA'), type: 'Payment', method: 'Check' }]), updatedAt: new Date().toISOString() }) : x)));
for (let i = 0; i < 50 && ((H.cget('invs') || []).find(x => x.id === 'O2') || {}).amountPaid !== 1300; i++) await wait(500);
const O = await open('demo.office@example.com', 'aa-office'); R = await refundRows(O); ok(R.some(x => x.k === 'refund:OV2' && /300\.00/.test(x.t)), 'B13 the office gets the card too', R);

console.log('E · more than the contract');
const chk = async (pid, amt, no) => { await A.ev(pid => window._gcPaidChecks.open(pid), pid); await wait(500); await A.page().fill('[data-chk="amount"]', String(amt)); await A.page().fill('[data-chk="no"]', no); await A.ev(() => document.querySelector('[data-chk-act="save"]').click()); await H.waitFor(A, () => !document.getElementById('gc-chk-ov'), null, 15000); await wait(1200); };
const got = async pid => A.ev(pid => { const p = window._crm.projects.find(x => x.id === pid), I = window.GCOneSrc.inv, l = window._crm.invoices.filter(v => v.pid === pid && I.isCustomer(v)); return { n: l.length, billed: l.reduce((t, v) => t + I.amount(v), 0), got: l.reduce((t, v) => t + I.got(v), 0), f1: (l.find(v => v.id === 'F1') || {}).amountPaid, ids: l.map(v => v.id) }; }, pid);
const step = async (n, w) => { const x = await got('FUL'); ok(x.n === 2 && x.billed === 2000 && Math.abs(x.got - w) < 0.01, n, x); };
await chk('FUL', 250, '3301'); await step('E1 🧾 Got a check on a job billed in full → no new invoice, the check is on the last paid one', 2250);
const act = await A.ev(() => (window._crm.projects.find(x => x.id === 'FUL').activity || []).map(x => x.text).join(' | ')); ok(/3301/.test(act) && !/one was made/.test(act), 'E2 the job history says so (not "an invoice was made")', act);
ok(await A.ev(() => window._gcPaidChecks.held().filter(x => x.checkNo === '3301' && x.invId === 'F1').length === 1), 'E3 the check is on 🏦 Checks to deposit once');
await rec('FUL', 100); await step('E4 🧾 Record a check → the same', 2350);
await A.ev(() => { window._gcAcctAns.recordOn('FUL'); const o = document.querySelector('[data-aa-ov]'); o.querySelector('[data-aa-f="amt"]').value = '50'; const b = o.querySelector('[data-aa="rec"]'); b.click(); b.click(); }); await wait(1200); await step('E5 💵 Record a payment (tapped twice) → the same, once', 2400);
await A.ev(async () => { const e = { id: 'op9', status: 'paid', pid: 'FUL', invId: '', amount: 40, method: 'card', paidAt: new Date().toISOString() }, d = {}; window._gcAcctAns.online([e], d); await new Promise(r => setTimeout(r, 900)); window._gcAcctAns.online([Object.assign({}, e, { invId: '' })], {}); }); await wait(900); await step('E6 an online payment, seen twice → the same, once', 2440);
await A.ev(async () => { const f = window._gcSrvApplyOne, p = window._crm.projects.find(x => x.id === 'FUL'), w = () => new Promise(r => setTimeout(r, 900)), pick = { op: 'create_invoice', id: 'a1', data: { pid: 'FUL', payment: { id: 'PNONE', amount: 30, pid: 'FUL', date: '2026-12-20' }, by: 'Demo Office' } }; f(pick); await w(); f(pick); await w();
  f({ op: 'create_invoice', id: 'a2', data: { invoice: window.GCAcctAns.payinv.make({ id: 'PSRV', amount: 20, date: '2026-12-20' }, p, { by: 'server job' }), payment: { id: 'PSRV' } } }); await w(); }); await step('E7 "None of these" and the server’s own change → the same, once', 2490);
await A.ev(() => window._gcAcctAns.place({ id: 'PNEED', amt: 10, pay: { id: 'PNEED', amount: 10, date: '2026-12-20', method: 'Check' } }, 'FUL')); await wait(1000); await step('E8 a payment with no job, put on this one → the same', 2500);
await chk('SOM', 1000, '3302'); L = await invs(A, 'SOM'); const sv = L.find(x => x.id !== 'S1') || {}; ok(L.length === 2 && sv.amt === 700 && sv.payments.length === 1 && sv.payments[0].amount === 1000 && sv.amountPaid === 1000 && sv.status === 'paid', 'E9 700 left under the contract (the approved change order counts), a 1,000 check → an invoice for 700 with the whole check on it', L);
await rec('NOC', 260); L = await invs(A, 'NOC'); ok(L.length === 2 && L.some(x => x.amt === 260), 'E10 no contract amount → its own invoice, as before', L);
R = await refundRows(A); const rf = R.find(x => x.k === 'refund:FUL') || { t: '' }, rs = R.find(x => x.k === 'refund:SOM') || { t: '' };
ok(R.filter(x => x.k === 'refund:FUL').length === 1 && /500\.00/.test(rf.t) && /change order/i.test(rf.t) && /300\.00/.test(rf.t), 'E11 one card for the whole extra (500), and it says a change order still waits for approval', R); ok(/300\.00/.test(rs.t) && !R.some(x => x.k === 'refund:NOC'), 'E12 the other card: only the extra (300); the job with no contract has none', R);
m = await money(A, 'FUL'); ok(agree(m, 2000, 2500), 'E13 every money place: billed 2,000, received 2,500', m);
await A.ev(() => { const r = document.querySelector('#gc-apx-mount .apx-row[data-k="refund:FUL"]'); if (r) r.scrollIntoView({ block: 'center' }); }); await shot(A, 'refund_over_contract');
await tapRow(A, 'refund:FUL', 'Refund'); await wait(500); await A.ev(() => { const b = document.querySelector('[data-aa-ov] [data-aa="sent"]'); if (b) b.click(); }); await wait(3500); R = await refundRows(A); m = await money(A, 'FUL'); ok(!R.some(x => x.k === 'refund:FUL') && agree(m, 2000, 2000), 'E14 refund recorded → the card is gone, received 2,000', { R, m });
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
