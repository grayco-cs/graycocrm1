// test_PORTALPAY.mjs <build-dir> — patch PORTALPAY (owner 12/7: "Customers pay and sign in the portal — card or bank payments, and change
// orders signed right in the portal, so money and signatures come in faster and nobody chases paper").
// Offline. Made-up people, jobs and money only; a FAKE payment processor (api.stripe.com answered here) and fake, locally signed webhooks.
//   A  node, the REAL functions (custportal_world.mjs):
//      A1 no processor key → no Pay now, "Pay by check or call us", checkout refused (nothing faked), ping names the two variables
//      A2 key set → Pay now on the open invoice (the server's amount = its balance); a paid invoice has none; the checkout session at the
//         processor (card): amount, currency, the method, our reference, success / cancel back to portal.grayco-cs.com (no link code);
//         a double tap → the same page
//      A3 the customer only reaches their OWN job: another job's invoice → 404; another job's link cannot pay or read this job's payments
//      A4 webhook: unsigned → 400, a wrong signature → 400, an old one → 400 — nothing changes; signed "paid" → the invoice paid in the
//         portal at once, a receipt PDF stored + shown, an office to-do, no e-mail / text to the customer; the same event again → once
//      A5 bank (ACH): completed-but-unpaid → "processing" (no Pay now); async failed → a clear message, Pay now again
//      A6 an amount the processor reports that we did not ask → "review", never paid
//      A7 ⏸ data-entry mode → no Pay now, checkout refused, the processor never called
//      A8 insurance job: an invoice billed to the insurance company is never offered; the customer's part is capped at "Your balance"
//      A9 change orders: decline needs a short reason; declined with the reason; signed (typed name + drawn, time, IP, the signed PDF,
//         the PM's e-mail)
//   B  the CRM (harness, GC_HARNESS): the portal's answers come back — signed CO → approved, the job's contract + COs goes up; declined
//      CO → status declined with the reason; a confirmed online payment → the invoice Paid, its ledger row, the receipt in the job's
//      documents; a second pull books nothing twice
//   C  the portal page (browser): no key → "Pay by check or call us"; key → 💳 Pay now → Card / Bank → the processor's page; back with
//      payret → "Payment received", the receipt; "✍️ Change orders to review" → Review & sign → the signing box; decline asks for a
//      reason in the page; no pop-ups, no page errors, no sideways scroll on a phone
// Usage: NODE_PATH=… node tools/tests/test_PORTALPAY.mjs <build dir>
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const W = await import(pathToFileURL(path.join(build, 'tools/tests/custportal_world.mjs')).href);
const S = W.S;
/* ── the FAKE processor: api.stripe.com answered here (before any function wraps fetch) ── */
const STRIPE = { calls: [], n: 0, fail: false };
const worldFetch = globalThis.fetch;
function parseForm(b){ const o = {}; String(b || '').split('&').filter(Boolean).forEach(kv => { const i = kv.indexOf('='); o[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); }); return o; }
globalThis.fetch = async (url, o) => {
  const u = new URL(String(url));
  if (u.hostname === 'api.stripe.com') {
    o = o || {}; const hd = o.headers || {};
    const call = { method: o.method || 'GET', path: u.pathname, form: parseForm(o.body), auth: /^Bearer sk_test_/.test(hd.Authorization || '') ? 'test key' : 'other', idem: hd['Idempotency-Key'] || '' };
    STRIPE.calls.push(call);
    if (STRIPE.fail) return { ok: false, status: 400, json: async () => ({ error: { message: 'This payment method is not activated for your account.' } }), headers: { get: () => null } };
    const id = 'cs_test_fake' + (++STRIPE.n);
    return { ok: true, status: 200, json: async () => ({ id, object: 'checkout.session', url: 'https://checkout.stripe.test/c/pay/' + id, amount_total: +call.form['line_items[0][price_data][unit_amount]'] }), headers: { get: () => null } };
  }
  return worldFetch(url, o);
};
const KEYS = { STRIPE_SECRET_KEY: 'sk_test_' + 'FakeForOfflineTests01', STRIPE_WEBHOOK_SECRET: 'whsec_' + 'FakeSigningSecretForTests' };   /* made-up test values, not keys */
const keysOn = () => Object.assign(process.env, KEYS), keysOff = () => { delete process.env.STRIPE_SECRET_KEY; delete process.env.STRIPE_WEBHOOK_SECRET; };
keysOff();

W.setDay();
function seed(){
  W.seedSample({ photos: 5, crmDocs: false });
  const reqs = W.get('gc_sign_requests');
  reqs.push({ id: 'sr_' + S.pid + '_change_order_CO3', pid: S.pid, kind: 'change_order', refId: 'CO3', title: 'Change order #3 — Skylight', amount: 900, status: 'pending', createdAt: '2026-11-01T15:00:00.000Z', lines: [{ l: 'Add one skylight over the kitchen', r: '$900.00' }] });
  W.put('gc_sign_requests', reqs);
  const invs = W.get('invs'); invs.push({ id: 'INVS3', pid: S.pid, po: 'S1001', invNum: '1003', type: 'client', drawType: 'Progress draw 2', amt: 2500, status: 'Sent', date: '2026-11-01', dueDate: '2026-11-20', emailedAt: '2026-11-01T15:00:00Z' });
  W.put('invs', invs);
  W.resetCaches(); try { require(path.join(W.FNDIR, 'portal-pay.js'))._reset(); } catch (e) {}
}
seed();
const L = () => ({ 'x-portal-token': S.link }), LO = () => ({ 'x-portal-token': S.otherLink });
const view = async hd => (await W.handlerCall('portal', { action: 'view' }, hd || L())).data;
const pp = (b, hd) => W.handlerCall('portal-pay', b, hd || L());
const PAYFN = () => require(path.join(W.FNDIR, 'portal-pay.js'));
const ledger = () => W.get('gc_portal_payments') || [];
function sign(raw, opt){ opt = opt || {}; const t = opt.t != null ? opt.t : Math.floor(Date.now() / 1000); const sec = opt.secret || KEYS.STRIPE_WEBHOOK_SECRET; return 't=' + t + ',v1=' + crypto.createHmac('sha256', sec).update(t + '.' + raw).digest('hex'); }
async function hook(type, obj, opt){
  opt = opt || {};
  const raw = JSON.stringify({ id: 'evt_' + crypto.randomBytes(5).toString('hex'), type, livemode: false, data: { object: obj } });
  const headers = { 'content-type': 'application/json' }; if (opt.sig !== null) headers['stripe-signature'] = opt.sig || sign(raw, opt);
  const r = await PAYFN().handler({ httpMethod: 'POST', headers, body: raw, queryStringParameters: { hook: 'stripe' } });
  let data = {}; try { data = JSON.parse(r.body); } catch (e) {}
  return { status: r.statusCode, data };
}
const sess = (e, extra) => Object.assign({ id: e.sid, object: 'checkout.session', client_reference_id: e.id, metadata: { pp: e.id, pid: e.pid, inv: e.invId }, amount_total: Math.round(e.amount * 100), currency: 'usd', payment_status: 'paid', payment_intent: 'pi_test_' + e.id.slice(-6) }, extra || {});
const custMails = () => W.RESEND.filter(m => m && [].concat(m.to || []).some(a => /example\.com$/.test(String(a)) && !/grayco-cs\.com$/.test(String(a))));

/* ══ A ══ */
console.log('A1. no processor key');
{
  const v = await view();
  const inv2 = (v.money.invoices || []).find(x => x.id === 'INVS2');
  ok(v.payNow && v.payNow.on === false && v.payNow.setup === true && v.payNow.processor === null, 'no key: Pay now is off (setup needed)', v.payNow && { on: v.payNow.on, setup: v.payNow.setup });
  ok(inv2 && inv2.balance === 19300 && /Pay by check or call us at 901-585-0944/.test(v.payNow.invoices.INVS2.why), 'the open invoice says "Pay by check or call us at 901-585-0944"', v.payNow.invoices.INVS2);
  const c = await pp({ action: 'checkout', invoiceId: 'INVS2', method: 'card' });
  ok(c.status === 409 && c.data.noProcessor === true && /Pay by check or call us/.test(c.data.error) && STRIPE.calls.length === 0, 'checkout refused — nothing faked, the processor never called', c.data);
  const ping = await PAYFN().handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { ping: '1' } });
  const pj = JSON.parse(ping.body);
  ok(pj.ready === false && JSON.stringify(pj.missing) === '["STRIPE_SECRET_KEY","STRIPE_WEBHOOK_SECRET"]', 'ping: not ready, names the two Netlify variables to set (names only)', pj);
  ok(!(await hook('checkout.session.completed', { id: 'cs_x' })).data.ok, 'with no webhook secret the webhook takes nothing');
  ok(v.payNow.fee === 'none', 'no card fee / surcharge is added (no surcharge setting exists)');
}

console.log('A2. key set: Pay now, the checkout session');
keysOn();
let E1 = null;
{
  const v = await view();
  const P = v.payNow;
  ok(P.on === true && P.processor === 'stripe' && P.test === true && P.methods.map(m => m.id).join() === 'card,ach', 'Pay now is on: card or bank account (ACH)', P && { on: P.on, m: P.methods });
  ok(P.invoices.INVS2.pay === 19300 && P.invoices.INVS2.state === 'payable', 'the open invoice: Pay now $19,300.00 (its balance)', P.invoices.INVS2);
  ok(P.invoices.INVS1.pay === 0 && P.invoices.INVS1.state === 'paid', 'a paid invoice has no Pay now', P.invoices.INVS1);
  ok(!P.invoices.INVSUB, 'a sub\'s invoice is not in the portal (nothing to pay)');
  const c = await pp({ action: 'checkout', invoiceId: 'INVS2', method: 'card', amount: 1 });
  const call = STRIPE.calls[STRIPE.calls.length - 1] || { form: {} }, f = call.form;
  ok(c.status === 200 && /^https:\/\/checkout\.stripe\.test\//.test(c.data.url), 'checkout → the processor\'s secure page (url)', c.data);
  ok(call.path === '/v1/checkout/sessions' && call.method === 'POST' && call.auth === 'test key' && f.mode === 'payment', 'the processor got a checkout session (POST /v1/checkout/sessions, the secret key from the environment)', call);
  ok(f['line_items[0][price_data][unit_amount]'] === '1930000' && f['line_items[0][price_data][currency]'] === 'usd' && f['payment_method_types[0]'] === 'card', 'the server\'s amount ($19,300.00 → 1930000 cents, never the page\'s "amount: 1"), USD, card', f);
  E1 = ledger().find(x => x.id === c.data.id);
  ok(E1 && E1.status === 'open' && E1.invId === 'INVS2' && E1.amount === 19300 && E1.sid === 'cs_test_fake1' && f['metadata[pp]'] === E1.id && f.client_reference_id === E1.id && call.idem === E1.id, 'our record (gc_portal_payments) — open, tied to the session by our reference', E1);
  ok(/^https:\/\/portal\.grayco-cs\.com\/portal\.html#job=PSAMPLE1&go=pay&payret=pp_/.test(f.success_url) && /payret=cancel$/.test(f.cancel_url) && !f.success_url.includes(S.link), 'back to portal.grayco-cs.com (Payments) — the link code is never sent to the processor', { s: f.success_url, c: f.cancel_url });
  ok(f['customer_email'] === S.customer.email && /Invoice #1002/.test(f['line_items[0][price_data][product_data][name]']), 'the invoice number on the page, the customer\'s e-mail prefilled', f['line_items[0][price_data][product_data][name]']);
  const c2 = await pp({ action: 'checkout', invoiceId: 'INVS2', method: 'card' });
  ok(c2.data.ok && c2.data.again === true && c2.data.url === c.data.url && STRIPE.calls.length === 1, 'a double tap → the same page (one session)', c2.data);
  const pv = await W.handlerCall('portal-pay', { action: 'checkout', invoiceId: 'INVS2', method: 'card', preview: true }, L());
  ok(pv.status === 403 && STRIPE.calls.length === 1, 'a staff preview never pays', pv.data);
  const bad = await pp({ action: 'checkout', invoiceId: 'INVS2', method: 'bitcoin' });
  ok(bad.status === 400, 'only card or bank account', bad.data);
}

console.log('A3. only their own job');
{
  const o = await pp({ action: 'checkout', invoiceId: 'INVO1', method: 'card' });
  ok(o.status === 404 && /not in your portal/.test(o.data.error), 'another job\'s invoice → "That invoice is not in your portal."', o.data);
  const o2 = await pp({ action: 'checkout', invoiceId: 'INVS2', method: 'card' }, LO());
  ok(o2.status === 404 && STRIPE.calls.length === 1, 'another job\'s link cannot pay this job\'s invoice', o2.data);
  const st = await pp({ action: 'status' }, LO());
  ok(st.data.ok && st.data.payments.length === 0, 'another job\'s link sees none of this job\'s payments', st.data);
  const sub = await pp({ action: 'checkout', invoiceId: 'INVSUB', method: 'card' });
  ok(sub.status === 404, 'a sub invoice cannot be paid from the portal', sub.data);
  const nolink = await W.handlerCall('portal-pay', { action: 'status' }, {});
  ok(nolink.status === 404 && /not active/.test(nolink.data.error), 'no link → "This link is not active"', nolink.data);
}

console.log('A4. the webhook');
{
  const before = JSON.stringify(ledger());
  let r = await hook('checkout.session.completed', sess(E1), { sig: null });
  ok(r.status === 400 && /unsigned/.test(r.data.error), 'unsigned → 400', r);
  r = await hook('checkout.session.completed', sess(E1), { secret: 'whsec_WrongSecretXXXX' });
  ok(r.status === 400 && /bad signature/.test(r.data.error), 'a wrong signature → 400', r);
  r = await hook('checkout.session.completed', sess(E1), { t: Math.floor(Date.now() / 1000) - 3600 });
  ok(r.status === 400 && /too old/.test(r.data.error), 'a replayed (hour-old) signature → 400', r);
  ok(JSON.stringify(ledger()) === before && ledger().find(x => x.id === E1.id).status === 'open', 'nothing changed — still open, not paid');
  const st0 = (await pp({ action: 'status', id: E1.id })).data.payments[0];
  ok(st0 && st0.status === 'open' && /waiting for the card company/.test(st0.say), 'the return page alone never marks it paid ("waiting for the card company to confirm")', st0);
  const mails0 = custMails().length, todo0 = (W.get('gc_office_tasks') || []).length;
  r = await hook('checkout.session.completed', sess(E1));
  const e = ledger().find(x => x.id === E1.id);
  ok(r.status === 200 && r.data.status === 'paid' && e.status === 'paid' && e.paidAt && e.pi === 'pi_test_' + E1.id.slice(-6), 'signed "checkout.session.completed" (paid) → paid', { r: r.data, e });
  const name = e.receipt && /crm-files\/(.+)$/.exec(e.receipt.ref)[1];
  ok(name && W.FILES[name] && W.FILES[name].bytes.slice(0, 5).toString() === '%PDF-' && /Payment receipt — Invoice #1002/.test(e.receipt.name), 'a receipt PDF stored (private file storage)', e.receipt);
  const todo = (W.get('gc_office_tasks') || []).find(t => t.id === 'portalpay_' + E1.id);
  ok(todo && /Paid online: \$19,300\.00 — invoice #1002/.test(todo.label) && (W.get('gc_office_tasks') || []).length === todo0 + 1, 'the office gets a to-do (staff only)', todo);
  ok(custMails().length === mails0, 'no e-mail to the customer (the portal shows it; the CRM\'s approved flows send)');
  const v = await view(), inv = v.money.invoices.find(x => x.id === 'INVS2'), pe = v.payNow.invoices.INVS2;
  ok(inv.balance === 0 && inv.status === 'Paid' && pe.state === 'paid-online' && pe.pay === 0, 'the portal: the invoice is Paid at once (before the CRM books it), no Pay now', { inv, pe });
  ok(pe.paid.length === 1 && /^https:\/\//.test(pe.paid[0].receipt) && pe.paid[0].method === 'Card', 'the receipt shows on the invoice', pe.paid);
  ok(v.money.due === 2500 && v.money.payments.some(x => x.amount === 19300 && /online/.test(x.method)), 'Balance due now drops; the payment is in the history', { due: v.money.due, pays: v.money.payments });
  const st = (await pp({ action: 'status', id: E1.id })).data.payments[0];
  ok(st.status === 'paid' && /Payment received/.test(st.say) && /^https:\/\//.test(st.receipt), 'the return page: "Payment received — thank you!" + the receipt', st);
  r = await hook('checkout.session.completed', sess(E1));
  ok(r.data.already === true && (W.get('gc_office_tasks') || []).filter(t => t.id === 'portalpay_' + E1.id).length === 1, 'the same event again (the processor retries) → nothing twice', r.data);
  const again = await pp({ action: 'checkout', invoiceId: 'INVS2', method: 'card' });
  ok(again.status === 409 && /paid/.test(again.data.error), 'a paid invoice cannot be paid again', again.data);
  /* the CRM booked it (the invoice carries the payment id): counted once, by the invoice itself */
  const invs = W.get('invs').map(x => x.id === 'INVS2' ? Object.assign({}, x, { status: 'paid', paidDate: '2026-11-02', onlinePays: [E1.id] }) : x); W.put('invs', invs); W.resetCaches();
  const v2 = await view();
  ok(v2.money.paid === 14475 + 19300 && v2.money.invoices.find(x => x.id === 'INVS2').status === 'Paid', 'once the CRM booked it, it is counted once (no double "Paid so far")', v2.money.paid);
}

console.log('A5. bank account (ACH)');
let E2 = null;
{
  PAYFN()._reset();
  const c = await pp({ action: 'checkout', invoiceId: 'INVS3', method: 'ach' });
  const f = STRIPE.calls[STRIPE.calls.length - 1].form;
  E2 = ledger().find(x => x.id === c.data.id);
  ok(c.data.ok && f['payment_method_types[0]'] === 'us_bank_account' && f['line_items[0][price_data][unit_amount]'] === '250000', 'bank account → the processor\'s us_bank_account (ACH), $2,500.00', f);
  let r = await hook('checkout.session.completed', sess(E2, { payment_status: 'unpaid' }));
  ok(r.data.status === 'processing' && ledger().find(x => x.id === E2.id).status === 'processing', 'completed but not paid yet → "processing" (not paid)', r.data);
  let v = await view();
  ok(v.payNow.invoices.INVS3.state === 'processing' && v.payNow.invoices.INVS3.pay === 0 && /processing/.test(v.payNow.invoices.INVS3.why) && v.money.invoices.find(x => x.id === 'INVS3').balance === 2500, 'the portal: "Your bank payment … is processing", no second Pay now, still owed', v.payNow.invoices.INVS3);
  r = await hook('checkout.session.async_payment_failed', sess(E2, { payment_status: 'unpaid' }));
  const e = ledger().find(x => x.id === E2.id);
  ok(r.data.status === 'failed' && e.status === 'failed' && /did not go through/.test(e.failSay), 'the bank said no → failed', e);
  v = await view();
  ok(v.payNow.invoices.INVS3.state === 'payable' && v.payNow.invoices.INVS3.pay === 2500 && /did not go through/.test(v.payNow.invoices.INVS3.failed.say), 'the portal: a clear message, and Pay now again', v.payNow.invoices.INVS3);
  ok((W.get('gc_office_tasks') || []).some(t => t.id === 'portalpay_failed_' + E2.id), 'the office knows it failed');
  /* a second try that clears */
  const c2 = await pp({ action: 'checkout', invoiceId: 'INVS3', method: 'ach' });
  const E3 = ledger().find(x => x.id === c2.data.id);
  await hook('checkout.session.completed', sess(E3, { payment_status: 'unpaid' }));
  r = await hook('checkout.session.async_payment_succeeded', sess(E3));
  ok(r.data.status === 'paid' && (await view()).money.invoices.find(x => x.id === 'INVS3').status === 'Paid', 'async_payment_succeeded → paid', r.data);
  STRIPE.fail = true;
  const invs = W.get('invs'); invs.push({ id: 'INVS4', pid: S.pid, invNum: '1004', type: 'client', amt: 700, status: 'Sent', date: '2026-11-02' }); W.put('invs', invs); W.resetCaches();
  const cf = await pp({ action: 'checkout', invoiceId: 'INVS4', method: 'ach' });
  ok(cf.status === 502 && /bank payments may not be turned on yet/.test(cf.data.error) && /Pay by check or call us/i.test(cf.data.error), 'the processor says no → a clear message (and the check / call way)', cf.data);
  STRIPE.fail = false;
}

console.log('A6. an amount we did not ask for');
{
  const c = await pp({ action: 'checkout', invoiceId: 'INVS4', method: 'card' });
  const e = ledger().find(x => x.id === c.data.id);
  const r = await hook('checkout.session.completed', sess(e, { amount_total: 100 }));
  ok(r.data.status === 'review' && ledger().find(x => x.id === e.id).status === 'review' && (await view()).money.invoices.find(x => x.id === 'INVS4').balance === 700, 'a different amount → "review" (an office to-do), never paid', r.data);
}

console.log('A7. data-entry mode');
{
  PAYFN()._reset(); W.put('gc_automation_pause', { on: true, at: new Date().toISOString() }); try { require(path.join(W.FNDIR, '_lib/pause.js')).reset(); } catch (e) {}
  const n0 = STRIPE.calls.length;
  const v = await view();
  ok(v.payNow.on === false && v.payNow.paused === true, '⏸ data-entry mode → no Pay now (the portal says to pay by check or call)', v.payNow && { on: v.payNow.on, paused: v.payNow.paused });
  const c = await pp({ action: 'checkout', invoiceId: 'INVS4', method: 'card' });
  ok(c.status === 409 && c.data.paused === true && STRIPE.calls.length === n0, 'checkout refused; the processor never called', c.data);
  W.put('gc_automation_pause', { on: false }); try { require(path.join(W.FNDIR, '_lib/pause.js')).reset(); } catch (e) {}
}

console.log('A8. insurance job');
{
  seed(); keysOn();
  const projects = W.get('projects').map(p => p.id === S.pid ? Object.assign({}, p, { isInsurance: true, type: 'Insurance claim — roof', deductible: 2000 }) : p);
  W.put('projects', projects);
  W.put('invs', [{ id: 'INVI1', pid: S.pid, invNum: '3001', type: 'client', amt: 18000, status: 'Sent', date: '2026-10-20', billTo: 'Sample Mutual Insurance (claim)' },
    { id: 'INVI2', pid: S.pid, invNum: '3002', type: 'client', amt: 5000, status: 'Sent', date: '2026-10-21' }, { id: 'INVO1', pid: S.other, invNum: '2001', type: 'client', amt: 9999, status: 'Sent' }]);
  W.resetCaches();
  const v = await view();
  const I = v.insurance && v.insurance.money;
  ok(!!I && I.deductible === 2000 && I.youOwe === 3450 && I.balance === 3450, 'the claim view stays as it was: deductible $2,000 + upgrade $1,450 = your part $3,450', I && { d: I.deductible, o: I.youOwe, b: I.balance });
  ok(v.payNow.invoices.INVI1.state === 'insurance' && v.payNow.invoices.INVI1.pay === 0 && /insurance company pays/.test(v.payNow.invoices.INVI1.why), 'an invoice billed to the insurance company is never offered to the homeowner', v.payNow.invoices.INVI1);
  ok(v.payNow.invoices.INVI2.pay === 3450, 'the customer\'s invoice: Pay now capped at "Your balance" ($3,450, not $5,000)', v.payNow.invoices.INVI2);
  const c = await pp({ action: 'checkout', invoiceId: 'INVI2', method: 'card' });
  const f = STRIPE.calls[STRIPE.calls.length - 1].form;
  ok(c.data.ok && f['line_items[0][price_data][unit_amount]'] === '345000', 'the checkout asks $3,450.00', f['line_items[0][price_data][unit_amount]']);
  const c1 = await pp({ action: 'checkout', invoiceId: 'INVI1', method: 'card' });
  ok(c1.status === 409 && /insurance company pays/.test(c1.data.error), 'checkout on the insurance company\'s invoice → refused', c1.data);
  const e = ledger().find(x => x.id === c.data.id);
  await hook('checkout.session.completed', sess(e));
  const v2 = await view();
  ok(v2.insurance.money.paidByYou === 3450 && v2.insurance.money.balance === 0 && v2.payNow.invoices.INVI2.pay === 0 && v2.payNow.invoices.INVI2.state === 'insurance', 'paid → "Your balance" $0; nothing more to pay online (the insurance company pays the rest)', { m: v2.insurance.money.balance, e: v2.payNow.invoices.INVI2 });
}

console.log('A9. change orders: sign, decline with a reason');
{
  seed(); keysOn();
  const sv = (await W.handlerCall('portal-sign', { action: 'view' }, L())).data;
  const co2 = sv.items.find(x => x.refId === undefined ? /Change order #2/.test(x.title) : false) || sv.items.find(x => /Change order #2/.test(x.title)), co3 = sv.items.find(x => /Change order #3/.test(x.title));
  ok(co2 && co2.kind === 'change_order' && co2.status === 'pending' && co3 && co3.status === 'pending', 'the change orders sent to the customer wait in their portal', sv.items.map(x => x.title + ':' + x.status));
  const d0 = await W.handlerCall('portal-sign', { action: 'decline', id: co3.id, reason: ' ' }, L());
  ok(d0.status === 400 && d0.data.needReason === true && /why in a few words/.test(d0.data.error), 'declining a change order with no reason → asks for a short reason', d0.data);
  const pmMail0 = W.RESEND.length;
  const d1 = await W.handlerCall('portal-sign', { action: 'decline', id: co3.id, reason: 'Too much for now — maybe next year' }, L());
  const r3 = W.get('gc_sign_requests').find(x => x.id === co3.id);
  ok(d1.data.ok && r3.status === 'declined' && r3.declined.reason === 'Too much for now — maybe next year' && r3.declined.ip, 'declined, with the reason (and the address it came from)', r3.declined);
  ok(W.RESEND.slice(pmMail0).some(m => [].concat(m.to)[0] === S.pm.email && /Not signed: Change order/.test(m.subject) && /Too much for now/.test(m.html)), 'the PM is told, with the reason');
  const t0 = W.RESEND.length;
  const sg = await W.handlerCall('portal-sign', { action: 'sign', id: co2.id, name: 'Sample Customer', agree: true, esignConsent: { agree: true, version: 'v1', at: new Date().toISOString() }, strokes: [[[10, 10], [80, 40], [120, 20]]] }, L());
  const r2 = W.get('gc_sign_requests').find(x => x.id === co2.id);
  ok(sg.data.ok && r2.status === 'signed' && r2.signed.name === 'Sample Customer' && r2.signed.drawn === true && r2.signed.ip && r2.signed.at && r2.signed.esign && r2.signed.esign.agree, 'signed: typed name + drawn signature, the time, the IP, the E-SIGN consent', r2.signed);
  const nm = /crm-files\/(.+)$/.exec(r2.signed.docRef || '');
  ok(nm && W.FILES[nm[1]] && W.FILES[nm[1]].bytes.slice(0, 5).toString() === '%PDF-' && / - Change Order( \d+)? - SIGNED - \d{4}-\d\d-\d\d\.pdf$/.test(r2.signed.docName), 'the signed change order PDF is stored (the CRM files it on the job)', r2.signed.docName);
  ok(W.RESEND.slice(t0).some(m => [].concat(m.to)[0] === S.pm.email && /^Signed: Change order/.test(m.subject.replace(/^\[[^\]]*\]\s*/, ''))), 'the PM gets the normal "Signed: Change order" e-mail', W.RESEND.slice(t0).map(m => m.subject));
  const PSJ = fs.readFileSync(path.join(W.FNDIR, 'portal-sign.js'), 'utf8');
  ok(/I approve this change order\. The work and the change to the contract price/.test(PSJ), 'the same e-sign wording as before (the signed copy\'s change-order paragraph)');
}

/* ══ B. the CRM ══ */
console.log('B. the CRM books what came back');
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
{
  const H = await import(pathToFileURL(HARNESS).href);
  const acct = n => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].name === n);
  const NICK = acct('Nick Gray'), PM = acct('Demo PM');
  const ago = d => new Date(Date.now() - d * 864e5).toISOString();
  const REF = n => 'sb:crm-files/' + crypto.createHash('sha256').update('pp' + n).digest('hex') + '.pdf';
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Nick Gray', email: NICK, role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
  H.cset('projects', [{ id: 'P1', name: 'Sample Kitchen', client: 'Sample Homeowner', address: '1 Sample St, Memphis, TN', autoPO: 'K100', pm: 'Demo PM', status: 'active', contract: 20000, updatedAt: ago(2) },
    { id: 'P2', name: 'Sample Roof', client: 'Sample Two', address: '2 Sample St, Memphis, TN', autoPO: 'K200', pm: 'Demo PM', status: 'active', contract: 9000, updatedAt: ago(2) }]);
  H.cset('cos', [{ id: 'COA', pid: 'P1', num: 'CO-1', desc: 'Sample pantry', amt: 1500, status: 'pending', date: '2026-12-01', createdAt: '2026-12-01T15:00:00.000Z', sentToCustomer: true },
    { id: 'COB', pid: 'P1', num: 'CO-2', desc: 'Sample skylight', amt: 900, status: 'pending', date: '2026-12-01', createdAt: '2026-12-01T15:00:00.000Z', sentToCustomer: true }]);
  H.cset('invs', [{ id: 'INV1', pid: 'P1', invNum: '5001', type: 'client', amt: 4000, status: 'sent', date: '2026-12-01' }, { id: 'INV2', pid: 'P2', invNum: '5002', type: 'client', amt: 3000, status: 'sent', date: '2026-12-01' }]);
  H.cset('invoices', []); H.cset('invoicePayments', {}); H.cset('projectDocs', []); H.cset('schedule', []); H.cset('leads', []); H.cset('expenses', []);
  H.cset('gc_sign_requests', [
    { id: 'sr_P1_change_order_COA', pid: 'P1', kind: 'change_order', refId: 'COA', title: 'Change order — Sample pantry', amount: 1500, status: 'signed', createdAt: ago(1),
      signed: { name: 'Sample Homeowner', at: ago(0.5), ip: '10.0.0.9', drawn: true, docRef: REF('co'), docName: 'Signed change order — Sample pantry.pdf', sigId: 'ps_testA' } },
    { id: 'sr_P1_change_order_COB', pid: 'P1', kind: 'change_order', refId: 'COB', title: 'Change order — Sample skylight', amount: 900, status: 'declined', createdAt: ago(1), declined: { at: ago(0.4), reason: 'Too much for now', ip: '10.0.0.9' } }]);
  H.cset('gc_portal_payments', [
    { id: 'pp_testpaid1', sid: 'cs_test_1', pid: 'P1', invId: 'INV1', invNum: '5001', amount: 4000, method: 'card', status: 'paid', paidAt: ago(0.2), pi: 'pi_test_1', receipt: { ref: REF('rc'), name: 'Payment receipt — Invoice #5001.pdf' }, createdAt: ago(0.3) },
    { id: 'pp_testopen2', sid: 'cs_test_2', pid: 'P2', invId: 'INV2', invNum: '5002', amount: 3000, method: 'ach', status: 'processing', createdAt: ago(0.3) }]);
  let A = null;
  try {
    A = await H.computer('nick', { build });
    await H.signIn(A, NICK, 20000);
    await H.waitFor(A, () => (window._crm && window._crm.projects || []).length >= 2 && !!window._gcAuto5 && (window._crm.changeOrders || []).length >= 2 && (window._crm.invoices || window._crm.invs || []).length >= 2, null, 60000);
    const c0 = await A.ev(() => window._gcContractWithCOs('P1'));
    await A.ev(() => window._gcAuto5.pull(true));
    const co = await H.waitFor(A, () => { const l = window._crm.changeOrders || []; const a = l.find(x => x.id === 'COA'), b = l.find(x => x.id === 'COB'); return a && b && a.status === 'approved' && b.status === 'declined' ? { a, b } : null; }, null, 40000);
    ok(co && co.a.customerSigned === true && co.a.signedBy === 'Sample Homeowner', 'the signed change order → approved on the CRM (signed by, when)', co && co.a);
    const c1 = await A.ev(() => window._gcContractWithCOs('P1'));
    ok(c0 === 20000 && c1 === 21500, 'the job\'s contract value goes up by the signed change order ($20,000 → $21,500)', { c0, c1 });
    ok(co && co.b.declinedReason === 'Too much for now' && co.b.customerDeclined === true, 'the declined change order → status declined, with the customer\'s reason', co && co.b);
    const inv = await H.waitFor(A, () => { const i = (window._crm.invoices || window._crm.invs || []).find(x => x.id === 'INV1'); return i && /^paid$/i.test(i.status) ? i : null; }, null, 40000);
    ok(inv && (inv.onlinePays || []).includes('pp_testpaid1'), 'the confirmed online payment → the invoice is Paid (and remembers the payment)', inv);
    const led = await A.ev(async () => { let v = await window.idbGet('invoicePayments'); if (typeof v === 'string') v = JSON.parse(v); return v || {}; });
    ok((led.INV1 || []).length === 1 && led.INV1[0].id === 'PMT-pp_testpaid1' && led.INV1[0].amount === 4000 && /online/i.test(led.INV1[0].method), 'its row on the invoice\'s payment ledger', led.INV1);
    const i2 = await A.ev(() => (window._crm.invoices || window._crm.invs || []).find(x => x.id === 'INV2'));
    ok(!/paid/i.test(i2.status), 'a bank payment still processing is NOT booked', i2.status);
    const docs = await H.waitFor(A, async () => { const d = (await window.idbGet('projectDocs')) || []; return d.some(x => x.id === 'ppdoc_pp_testpaid1') && d.some(x => x.signRequestId === 'sr_P1_change_order_COA') ? d : null; }, null, 30000);
    const rd = (docs || []).find(x => x.id === 'ppdoc_pp_testpaid1') || {}, cd = (docs || []).find(x => x.signRequestId === 'sr_P1_change_order_COA') || {};
    ok(rd.cat === 'Invoices' && rd.pid === 'P1' && rd.ref === REF('rc'), 'the receipt PDF in the job\'s documents (📂 Invoices)', rd);
    ok(cd.cat === 'Change Orders' && cd.pid === 'P1', 'the signed change order PDF in the job\'s documents (📂 Change Orders)', cd);
    await A.ev(() => window._gcAuto5.pull(true)); await sleep(2500);
    const twice = await A.ev(async () => { let v = await window.idbGet('invoicePayments'); if (typeof v === 'string') v = JSON.parse(v); const d = (await window.idbGet('projectDocs')) || []; return { pays: ((v || {}).INV1 || []).length, docs: d.filter(x => x.id === 'ppdoc_pp_testpaid1').length, on: ((window._crm.invoices || window._crm.invs).find(x => x.id === 'INV1').onlinePays || []).length }; });
    ok(twice.pays === 1 && twice.docs === 1 && twice.on === 1, 'a second pull books nothing twice', twice);
    const note = await H.waitFor(A, () => { const p = window._crm.projects.find(x => x.id === 'P1'); return (p.autoLog || []).some(x => /Paid online in the customer portal: \$4,000\.00/.test(x.text)) ? 1 : null; }, null, 20000);
    ok(note === 1, 'a note on the job (its automation log)');
    ok(!A.dialogs.length && !A.errs.filter(e => !/favicon|ERR_|net::/.test(e)).length, 'no pop-ups, no page errors', { d: A.dialogs, e: A.errs.slice(0, 3) });
  } catch (e) { ok(false, 'the CRM part ran', String(e && e.stack || e).slice(0, 600)); }
  finally { try { if (A) await A.close(); } catch (e) {} try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
}

/* ══ C. the portal page ══ */
console.log('C. the portal page');
{
  seed(); keysOff();
  const srv = await W.startServer(), browser = await W.launch();
  const errs = [], dialogs = [];
  const watch = pg => { pg.on('pageerror', e => errs.push(String(e && e.message))); pg.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); }); };
  try {
    let ctx = await W.context(browser, 'phone'); let pg = await ctx.newPage(); watch(pg);
    await ctx.route('https://checkout.stripe.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Fake checkout</title><h1 id="fakepay">Fake processor page</h1>' }));
    await pg.goto(srv.ORIGIN + '/#t=' + S.link); await pg.waitForSelector('#tabs button[data-tab="pay"]', { timeout: 20000 });
    await pg.click('#tabs button[data-tab="pay"]'); await pg.waitForSelector('[data-pp-inv="INVS2"]', { timeout: 10000 });
    const noKey = await pg.evaluate(() => ({ chk: (document.querySelector('[data-pp-inv="INVS2"] [data-pp-check]') || {}).textContent || '', now: !!document.querySelector('[data-pp-now]'), cards: /We do not take credit cards yet/.test(document.body.innerText) }));
    ok(noKey.chk === 'Pay by check or call us at 901-585-0944.' && !noKey.now, 'no key: the open invoice says "Pay by check or call us at 901-585-0944." — no Pay now button', noKey);
    await ctx.close();
    keysOn(); W.resetCaches();
    ctx = await W.context(browser, 'phone'); pg = await ctx.newPage(); watch(pg);
    await ctx.route('https://checkout.stripe.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Fake checkout</title><h1 id="fakepay">Fake processor page</h1>' }));
    await pg.goto(srv.ORIGIN + '/#t=' + S.link); await pg.waitForSelector('#tabs button[data-tab="pay"]', { timeout: 20000 });
    await pg.click('#tabs button[data-tab="pay"]'); await pg.waitForSelector('[data-pp-now="INVS2"]', { timeout: 10000 });
    const btns = await pg.evaluate(() => ({ t: document.querySelector('[data-pp-now="INVS2"]').textContent, paid: !!document.querySelector('[data-pp-now="INVS1"]'), online: !!document.querySelector('[data-pp-online]'), wide: document.documentElement.scrollWidth - window.innerWidth }));
    ok(btns.t === '💳 Pay now · $19,300.00' && !btns.paid && btns.online, '"💳 Pay now · $19,300.00" on the open invoice; none on the paid one; How to pay mentions paying online', btns);
    ok(btns.wide <= 1, 'no sideways scroll on a phone', btns.wide);
    await pg.waitForFunction(() => !!document.querySelector('#coSign [data-co-review]'), null, { timeout: 15000 }).catch(() => {});
    const coCard = await pg.evaluate(() => [...document.querySelectorAll('#coSign [data-co-review]')].map(b => b.textContent + '|' + b.getAttribute('data-co-review')));
    ok(coCard.length === 2 && coCard.every(x => /^Review & sign\|sr_PSAMPLE1_change_order_CO[23]$/.test(x)), 'Payments: "✍️ Change orders to review" — each with Review & sign', coCard);
    await pg.click('[data-pp-now="INVS2"]');
    const pick = await pg.evaluate(() => [...document.querySelectorAll('[data-pp-inv="INVS2"] [data-pp-m]')].filter(b => b.offsetParent).map(b => b.textContent));
    ok(pick.join('|') === '💳 Card|🏦 Bank account (ACH)', 'Pay now → choose Card or Bank account (ACH), in the page', pick);
    await Promise.all([pg.waitForURL(/checkout\.stripe\.test/, { timeout: 15000 }).catch(() => {}), pg.click('[data-pp-inv="INVS2"] [data-pp-m="card"]')]);
    ok(/^https:\/\/checkout\.stripe\.test\/c\/pay\/cs_test_fake\d+$/.test(pg.url()), 'Card → the processor\'s secure page (same tab, no pop-up)', pg.url());
    const e = ledger()[ledger().length - 1];
    await hook('checkout.session.completed', sess(e));
    await pg.goto(srv.ORIGIN + '/portal.html#job=' + S.pid + '&go=pay&payret=' + e.id);
    await pg.waitForSelector('[data-pp-ret]', { timeout: 20000 });
    await pg.waitForFunction(() => /Payment received/.test((document.querySelector('[data-pp-ret]') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
    const back = await pg.evaluate(() => ({ tab: (document.querySelector('#tabs button[aria-selected="true"]') || {}).getAttribute && document.querySelector('#tabs button[aria-selected="true"]').getAttribute('data-tab'), msg: document.querySelector('[data-pp-ret]').textContent, rc: !!document.querySelector('#ppRet a[href^="https://"]'), paid: (document.querySelector('[data-pp-inv="INVS2"] [data-pp-paid]') || {}).textContent || '', now: !!document.querySelector('[data-pp-now="INVS2"]') }));
    ok(back.tab === 'pay' && back.msg === 'Payment received — thank you!' && back.rc, 'back from the processor: Payments opens, "Payment received — thank you!", Open my receipt', back);
    ok(/✓ Paid online \$19,300\.00 · Card/.test(back.paid) && !back.now, 'the invoice: "✓ Paid online $19,300.00 · Card" + 🧾 Receipt, no Pay now', back.paid);
    await pg.goto('https://checkout.stripe.test/c/pay/cancelled');   /* the customer comes back FROM the processor's page (a full page load) */
    await pg.goto(srv.ORIGIN + '/portal.html#job=' + S.pid + '&go=pay&payret=cancel');
    await pg.waitForSelector('[data-pp-ret]', { timeout: 20000 });
    ok(/Payment canceled — nothing was charged/.test(await pg.textContent('[data-pp-ret]')), 'canceled at the processor → "Payment canceled — nothing was charged."');
    /* Review & sign → the change order's signing box; decline asks for a reason in the page */
    await pg.waitForFunction(() => !!document.querySelector('#coSign [data-co-review]'), null, { timeout: 15000 }).catch(() => {});
    await pg.click('#coSign [data-co-review="sr_PSAMPLE1_change_order_CO3"]');
    await pg.waitForTimeout(900);
    const box = await pg.evaluate(() => { const el = document.querySelector('#gcesign-todo .es-item[data-id="sr_PSAMPLE1_change_order_CO3"]'); const t = document.querySelector('#tabs button[aria-selected="true"]');
      return { tab: t && t.getAttribute('data-tab'), there: !!el, hl: !!(el && el.classList.contains('es-hl')), agree: el ? /I approve this change order and the change to my contract price/.test(el.textContent) : false, esign: el ? !!el.querySelector('input[type="checkbox"]') : false, pad: el ? !!el.querySelector('canvas') : false }; });
    ok(box.tab === 'home' && box.there && box.hl && box.agree && box.pad, 'Review & sign → that change order\'s signing box (the contract\'s e-sign flow: consent, typed name, drawn signature)', box);
    const sel = '#gcesign-todo .es-item[data-id="sr_PSAMPLE1_change_order_CO3"]';
    await pg.click(sel + ' .es-dec'); await pg.click(sel + ' .es-dec'); await pg.waitForTimeout(300);
    const dm = await pg.evaluate(s => ({ msg: document.querySelector(s + ' .sel-msg').textContent, ph: document.querySelector(s + ' .es-why').getAttribute('placeholder') }), sel);
    ok(/Please tell your Project Manager why in a few words/.test(dm.msg) && /a few words/.test(dm.ph) && W.get('gc_sign_requests').find(x => x.id === 'sr_PSAMPLE1_change_order_CO3').status === 'pending', 'declining with no reason → asks for a short reason (in the page), nothing sent', dm);
    await pg.fill(sel + ' .es-why', 'We changed our minds on the skylight'); await pg.click(sel + ' .es-dec');
    await pg.waitForFunction(() => /your Project Manager will call you/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
    const r3 = W.get('gc_sign_requests').find(x => x.id === 'sr_PSAMPLE1_change_order_CO3');
    ok(r3.status === 'declined' && r3.declined.reason === 'We changed our minds on the skylight', 'sent with the reason → declined', r3.declined);
    ok(!dialogs.length && !errs.length, 'no pop-ups, no page errors', { dialogs, errs: errs.slice(0, 4) });
    await ctx.close();
  } catch (e) { ok(false, 'the portal page part ran', String(e && e.stack || e).slice(0, 600)); }
  finally { try { await browser.close(); } catch (e) {} try { await srv.close(); } catch (e) {} }
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
Date.now = W.realNow;
process.exit(fail ? 1 : 0);
