/* netlify/functions/_lib/portalpay.js — patch PORTALPAY (owner 12/7: "Customers pay and sign in the portal — card or bank payments,
   and change orders signed right in the portal, so money and signatures come in faster and nobody chases paper.")

   PAY NOW in the customer portal (portal.html → netlify/functions/portal-pay.js).
   ─ The processor: Stripe Checkout (card, or bank account / ACH through Stripe's us_bank_account), ONLY when the owner set BOTH
     Netlify variables STRIPE_SECRET_KEY (sk_live_… / sk_test_… or a restricted rk_… key) and STRIPE_WEBHOOK_SECRET (whsec_…).
     No key → no "Pay now": the portal says "Pay by check or call us" (nothing is faked, nothing is half on). The CRM had no
     processor before this patch (no Stripe code; the QuickBooks connection is accounting only — no Payments scope), so Stripe is
     the one wired here. Keys live only in the environment; nothing here prints or stores one.
   ─ The amount is the server's: the invoice's open balance as the customer's own portal shows it (never a number from the page),
     less what was already paid online and not yet booked by the CRM. INSURANCE jobs (the portal's claim view) follow the claim
     rules: an invoice billed to the insurance company / carrier / mortgage company is never offered, and the customer never pays
     more than "Your balance" (deductible + upgrades − what they paid). No card fee / surcharge is added — there is no surcharge
     setting in the CRM (the 💳 card-link note in ⚙ Admin is free text only).
   ─ PAID only from the processor's SIGNED webhook (Stripe-Signature, HMAC-SHA256 with STRIPE_WEBHOOK_SECRET, 5-minute window,
     the amount and currency checked against what was asked). The return page never marks anything paid. A card payment is
     paid at checkout.session.completed (payment_status "paid"); a bank payment is "processing" until
     checkout.session.async_payment_succeeded (paid) or …_failed (failed, with a plain message).
   ─ The record: the shared list gc_kv "gc_portal_payments" (changed only through portal.js kvListUpdate). Paid → a receipt PDF
     (private file storage), an office to-do, and the portal shows it at once; the CRM (index.html patch PORTALPAY, inside AUTO5's
     minute pull) books it: the invoice's payment ledger (invoicePayments), the invoice Paid / Partly paid, the receipt in the
     job's documents. Nothing here e-mails or texts the customer (go-live cutoff / quiet hours: the portal shows it; the CRM's
     existing approved receipt flow does any sending). In ⏸ data-entry mode the processor is not called (pause.js refuses the
     outside call) and the portal says so.
   Tests: tools/tests/test_PORTALPAY.mjs (a fake processor and fake webhooks).
   patch PORTALREVIEW (owner 12/13, Review 4 decisions 4–6): card AND bank stay on this same processor (no new vendor). The optional
   CARD fee (_lib/cardfee.js, ⚙ Admin → 💳 Customer payments, OFF by default, only in the states the owner ticks, bank always free):
   viewInfo tells the portal "card adds X %" so the customer sees it BEFORE paying; checkout adds it as its own line on the payment
   page; the ledger keeps .amount (what the invoice gets — the CRM books only that) and .fee beside it; the webhook checks
   amount + fee; the receipt shows both. Venmo is removed (payopts.js). */
'use strict';
const crypto = require('crypto');

const KEY = 'gc_portal_payments';
const OFFICE_PHONE = '901-585-0944';
const STRIPE_API = 'https://api.stripe.com/v1';
const SIG_WINDOW_S = 300;
const REUSE_MS = 30 * 60e3;   /* the same invoice, method and amount again within 30 minutes → the same checkout page */
const METHODS = { card: { label: 'Card', stripe: 'card' }, ach: { label: 'Bank account (ACH)', stripe: 'us_bank_account' } };
const CHECK_SAY = 'Pay by check or call us at ' + OFFICE_PHONE + '.';
const _deps = { now: function(){ return Date.now(); } };

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (v == null || v === '') return 0; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function money(n){ return Math.round(num(n) * 100) / 100; }
function usd(n){ return '$' + money(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function iso(){ return new Date(_deps.now()).toISOString(); }
function central(t){ try { return new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' (Central)'; } catch (e) { return s(t); } }
function core(){ return require('../portal.js')._core; }
function portalOrigin(){ const v = s(process.env.PORTAL_BASE_URL).replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://portal.grayco-cs.com'; }   /* customer links: portal.grayco-cs.com */
function sel(){ return require('../selections.js')._sel; }
function PO(){ return require('./payopts.js'); }
function CF(){ return require('./cardfee.js'); }   /* patch PORTALREVIEW: the optional card fee */   /* patch PAYOPTS: Venmo (allowed jobs only) / check / Stripe on-off, customer-reported payments */
function mlabel(m){ return (METHODS[m] || PO().MANUAL[m] || {}).label || ''; }

/* ── the processor ── */
function processor(){
  const sk = s(process.env.STRIPE_SECRET_KEY), wh = s(process.env.STRIPE_WEBHOOK_SECRET);
  if (/^(sk|rk)_(live|test)_[A-Za-z0-9]{8,}$/.test(sk) && /^whsec_[A-Za-z0-9+/=_-]{8,}$/.test(wh)) return { name: 'stripe', live: /_live_/.test(sk) };
  return null;
}
/* what the owner still has to set (names only — never a value) */
function setupMissing(){
  const out = [];
  if (!/^(sk|rk)_(live|test)_/.test(s(process.env.STRIPE_SECRET_KEY))) out.push('STRIPE_SECRET_KEY');
  if (!/^whsec_/.test(s(process.env.STRIPE_WEBHOOK_SECRET))) out.push('STRIPE_WEBHOOK_SECRET');
  return out;
}
async function paused(){ try { return await require('./pause.js').isPaused(); } catch (e) { return true; } }

/* ── the ledger ── */
async function ledger(){ const cur = await core().kvListRead(KEY); return cur ? cur.list : null; }
function entriesFor(list, pid){ return arr(list).filter(function(x){ return s(x.pid) === s(pid); }); }
/* paid online and not yet in the invoice's own balance (the CRM writes the entry id onto the invoice when it books it). patch PAYMARK: its payment row on
   the invoice is the proof too, or the same money comes off twice */
function unbooked(e, inv){ return e.status === 'paid' && !require('../../../onesource-core.js').inv.onlineBooked(inv, e.id); }

/* an invoice the insurance company pays (never offered to the homeowner) */
function billedToInsurance(r){
  if (!r) return false;
  if (r.insurancePays === true || r.billToInsurance === true) return true;
  const t = low([r.billTo, r.payer, r.billToName, r.billedTo, r.payerType].filter(function(v){ return typeof v === 'string'; }).join(' '));
  return /insur|carrier|mortgage|adjust/.test(t);
}

/* ── what the portal shows for each invoice (and the view, corrected for payments not booked yet) ──
   view = buildView's answer (money.invoices with the customer's balances; insurance.money on a claim job). Changes view in place. */
async function viewInfo(data, p, view, opts){
  opts = opts || {};
  const P = processor(), list = opts.list !== undefined ? opts.list : await ledger().catch(function(){ return null; });
  const mine = entriesFor(list || [], p.id);
  const crmInv = {};
  arr(data && data.invs).concat(arr(data && data.invoices)).forEach(function(r){ if (r && r.id != null && !crmInv[s(r.id)]) crmInv[s(r.id)] = r; });
  let pub = null, poSet = null; try { poSet = await PO().settings(); pub = PO().publicOf(poSet, p.id); } catch (e) { pub = PO().publicOf(null, null); }   /* patch PAYOPTS: the public parts only; Venmo only on an allowed job */
  const isPaused = P || pub.venmo ? await paused() : false;
  const money0 = view && view.money ? view.money : null;
  const ins = view && view.insurance && view.insurance.money ? view.insurance.money : null;
  const stripeOn = !!P && pub.stripe;
  const out = { on: stripeOn && !isPaused && !opts.preview, processor: stripeOn ? P.name : null, test: stripeOn ? !P.live : undefined, methods: stripeOn ? Object.keys(METHODS).map(function(k){ return { id: k, label: METHODS[k].label }; }) : [],
    setup: !P, paused: (stripeOn || !!pub.venmo) && isPaused, say: CHECK_SAY, fee: 'none', invoices: {},
    cardFee: stripeOn ? CF().publicFor(poSet && poSet.surcharge, p) : null,   /* patch PORTALREVIEW: { card: { pct }, bank: 0 } only where it applies */
    venmo: pub.venmo && !isPaused ? { handle: pub.venmo.handle } : null, check: pub.check, phone: OFFICE_PHONE };
  if (!money0) return out;
  /* receipts: signed links to the receipt PDFs (private storage) */
  const refs = mine.map(function(e){ return e.receipt && e.receipt.ref; }).filter(Boolean);
  let signed = {}; try { signed = refs.length ? await core().signRefs(refs) : {}; } catch (e) { signed = {}; }
  let youLeft = ins ? money(ins.askNow != null ? ins.askNow : ins.balance) : null;   /* askNow: without what the office is still checking (who paid) */
  let addPaid = 0;
  arr(money0.invoices).forEach(function(x){
    const id = s(x.id), r = crmInv[id] || null, es = mine.filter(function(e){ return s(e.invId) === id; });
    const paidNew = money(es.filter(function(e){ return unbooked(e, r); }).reduce(function(t, e){ return t + num(e.amount); }, 0));
    if (paidNew > 0) {   /* paid online, not booked yet: the customer sees it paid right away */
      x.balance = money(Math.max(0, num(x.balance) - paidNew)); addPaid += paidNew;
      x.status = x.balance <= 0 ? 'Paid' : 'Partly paid';
      if (ins) { ins.paidByYou = money(num(ins.paidByYou) + paidNew); ins.balance = money(Math.max(0, num(ins.balance) - paidNew)); youLeft = money(Math.max(0, youLeft - paidNew)); if (ins.askNow != null) { ins.askNow = youLeft; ins.checking = money(Math.max(0, ins.balance - youLeft)); } }
    }
    const proc = es.filter(function(e){ return e.status === 'processing'; })[0] || null;
    const lastFail = es.filter(function(e){ return e.status === 'failed'; }).sort(function(a, b){ return s(a.updatedAt) < s(b.updatedAt) ? 1 : -1; })[0] || null;
    const paidList = es.filter(function(e){ return e.status === 'paid'; }).map(function(e){ return { id: s(e.id), amount: money(e.amount), method: mlabel(e.method), at: s(e.paidAt), receipt: e.receipt && signed[e.receipt.ref] ? signed[e.receipt.ref] : '', reported: PO().isReport(e) }; });
    const repList = es.filter(function(e){ return PO().isReport(e) && e.status === 'reported'; }), repSum = money(repList.reduce(function(t, e){ return t + num(e.amount); }, 0));   /* patch PAYOPTS */
    const notRec = es.filter(function(e){ return PO().isReport(e) && e.status === 'not_received'; }).sort(function(a, b){ return s(a.updatedAt) < s(b.updatedAt) ? 1 : -1; })[0] || null;
    let pay = money(Math.max(0, num(x.balance))), state = 'payable', why = '';
    if (!(pay > 0)) { pay = 0; state = paidList.length ? 'paid-online' : 'paid'; }
    else if (proc) { pay = 0; state = 'processing'; why = 'Your bank payment of ' + usd(proc.amount) + ' is processing — bank payments take a few business days.'; }
    else if (ins && billedToInsurance(r)) { pay = 0; state = 'insurance'; why = 'Your insurance company pays this invoice.'; }
    else if (ins) { pay = money(Math.min(pay, Math.max(0, num(youLeft)))); if (!(pay > 0)) { state = 'insurance'; why = num(ins.checking) > 0 ? 'We have a payment on this job and our office is checking who made it. You do not need to pay your part right now.' : 'Your part (deductible and upgrades) is paid — your insurance company pays the rest.'; } }
    if (state === 'payable' && repSum > 0 && repSum >= pay - 0.009) { state = 'reported'; why = 'You told us you paid — the office is confirming it.'; }   /* patch PAYOPTS: never paid by a report; no second payment asked */
    else if (state === 'payable' && repSum > 0) pay = money(pay - repSum);
    if (state === 'payable' && !out.on) { why = CHECK_SAY; }
    const open = state === 'payable' ? pay : 0;
    const vnote = PO().venmoNote(x, p);
    const cf = out.cardFee && open > 0 ? CF().feeFor(poSet && poSet.surcharge, p, 'card', open) : null;   /* patch PORTALREVIEW: shown before paying */
    out.invoices[id] = { pay: open, open: open, state: state, why: why, paid: paidList, cardFee: cf && cf.applies ? { pct: cf.pct, fee: cf.fee, total: cf.total } : null,
      venmo: out.venmo && open > 0 ? { url: PO().venmoUrl(out.venmo.handle, open, vnote), amount: open, note: vnote, handle: out.venmo.handle } : null,
      reported: repList.map(function(e){ return { id: s(e.id), amount: money(e.amount), method: e.method, label: mlabel(e.method), date: s(e.reported && e.reported.date), say: PO().sayOf(e) }; }),
      notReceived: notRec && !(paidList.length && s(paidList[paidList.length - 1].at) > s(notRec.updatedAt)) ? { id: s(notRec.id), say: PO().sayOf(notRec) } : null,
      failed: lastFail && (!paidList.length || s(lastFail.updatedAt) > s(paidList[paidList.length - 1].at)) ? { at: s(lastFail.updatedAt), say: s(lastFail.failSay) || 'The payment did not go through. Nothing was charged.' } : null };
  });
  if (addPaid > 0) {
    money0.paid = money(num(money0.paid) + addPaid);
    money0.due = money(arr(money0.invoices).reduce(function(t, x){ return t + Math.max(0, num(x.balance)); }, 0));
    mine.filter(function(e){ return e.status === 'paid' && unbooked(e, crmInv[s(e.invId)]); }).forEach(function(e){
      const row = { date: s(e.paidAt).slice(0, 10), amount: money(e.amount), method: METHODS[e.method] ? METHODS[e.method].label + ' (online)' : (mlabel(e.method) || 'Online') };
      if (!Array.isArray(money0.payments)) money0.payments = [];
      money0.payments.push(row);
      if (ins && Array.isArray(ins.payments)) ins.payments.push({ date: row.date, amount: row.amount, from: 'You', method: row.method });
    });
    if (money0.finalInvoice) { const f = arr(money0.invoices).find(function(x){ return s(x.id) === s(money0.finalInvoice.id); }); if (f) money0.finalInvoice = f; }
  }
  return out;
}

/* ── Stripe ── */
function form(obj, prefix, out){
  out = out || [];
  Object.keys(obj).forEach(function(k){
    const v = obj[k], key = prefix ? prefix + '[' + k + ']' : k;
    if (v == null || v === '') return;
    if (Array.isArray(v)) v.forEach(function(x, i){ if (x && typeof x === 'object') form(x, key + '[' + i + ']', out); else out.push(encodeURIComponent(key + '[' + i + ']') + '=' + encodeURIComponent(String(x))); });
    else if (typeof v === 'object') form(v, key, out);
    else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  });
  return out.join('&');
}
async function stripe(method, pathName, params, idem){
  const hd = { Authorization: 'Bearer ' + s(process.env.STRIPE_SECRET_KEY), 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': '2024-06-20' };
  if (idem) hd['Idempotency-Key'] = idem;
  let r;
  try { r = await fetch(STRIPE_API + pathName, { method: method, headers: hd, body: method === 'GET' ? undefined : form(params || {}) }); }
  catch (e) { return { ok: false, status: 0, error: 'no answer' }; }
  let j = null; try { j = await r.json(); } catch (e) { j = null; }
  let held = false; try { held = require('./pause.js').heldAnswer(r) || !!(j && j.paused); } catch (e) {}
  if (held) return { ok: false, status: r.status, paused: true };
  if (!r.ok) return { ok: false, status: r.status, error: clip(j && j.error && (j.error.message || j.error.code) || ('answer ' + r.status), 200) };
  return { ok: true, status: r.status, data: j || {} };
}
/* Stripe-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "t.rawBody">[,v1=…] */
function verifySig(raw, header, secret, nowS){
  secret = s(secret); header = s(header);
  if (!secret || !header) return { ok: false, why: 'unsigned' };
  let t = '', v1 = [];
  header.split(',').forEach(function(part){ const i = part.indexOf('='); if (i < 1) return; const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim(); if (k === 't') t = v; else if (k === 'v1') v1.push(v); });
  if (!/^\d{9,11}$/.test(t) || !v1.length) return { ok: false, why: 'malformed' };
  const now = nowS != null ? nowS : Math.floor(_deps.now() / 1000);
  if (Math.abs(now - Number(t)) > SIG_WINDOW_S) return { ok: false, why: 'too old' };
  const want = Buffer.from(crypto.createHmac('sha256', secret).update(t + '.' + raw, 'utf8').digest('hex'));
  const hit = v1.some(function(v){ const b = Buffer.from(v); return b.length === want.length && crypto.timingSafeEqual(b, want); });
  return hit ? { ok: true } : { ok: false, why: 'bad signature' };
}

/* ── PUBLIC: start a payment (a checkout page at the processor) ── */
async function checkout(ctx, body){
  const P = processor();
  if (!P) return { status: 409, out: { ok: false, noProcessor: true, error: 'Online payment is not set up yet. ' + CHECK_SAY } };
  if (await paused()) return { status: 409, out: { ok: false, paused: true, error: 'Online payment is not available right now. ' + CHECK_SAY } };
  try { if (!PO().publicOf(await PO().settings(), ctx.pid).stripe) return { status: 409, out: { ok: false, noProcessor: true, error: 'Online card payment is not offered right now. ' + CHECK_SAY } }; } catch (e) {}   /* patch PAYOPTS: the Owner turned card / bank off */
  const method = s(body.method); if (!METHODS[method]) return { status: 400, out: { ok: false, error: 'Pick card or bank account.' } };
  const invId = s(body.invoiceId); if (!/^[A-Za-z0-9_.:-]{1,90}$/.test(invId)) return { status: 400, out: { ok: false, error: 'Bad request' } };
  const data = await core().crmData(true), p = core().findProject(data, ctx.pid);
  if (!p) return { status: 404, out: { ok: false, error: core().NOT_ACTIVE } };
  try { if ((await core().portalShowFor(data, p)).pay === false) return { status: 404, out: { ok: false, error: 'That invoice is not in your portal.' } }; } catch (e) {}
  const view = await core().buildView(data, p, { noGateQueue: true });
  const inv = arr(view && view.money && view.money.invoices).find(function(x){ return s(x.id) === invId; });
  if (!inv) return { status: 404, out: { ok: false, error: 'That invoice is not in your portal.' } };
  const list = await ledger(); if (!list) return { status: 503, out: { ok: false, error: 'We could not start the payment just now. Please try again in a minute, or ' + CHECK_SAY.toLowerCase() } };
  const info = await viewInfo(data, p, view, { list: list });
  const e = info.invoices[invId] || {};
  if (!(e.pay > 0)) return { status: 409, out: { ok: false, state: e.state, error: e.why || (e.state === 'paid' || e.state === 'paid-online' ? 'This invoice is paid — thank you!' : 'This invoice has nothing to pay online.') } };
  const amount = money(e.pay), cents = Math.round(amount * 100);
  let feeInfo = { applies: false, fee: 0 }; try { feeInfo = CF().feeFor((await PO().settings()).surcharge, p, method, amount); } catch (x) { feeInfo = { applies: false, fee: 0 }; }   /* patch PORTALREVIEW */
  const fee = feeInfo.applies ? money(feeInfo.fee) : 0, feeCents = Math.round(fee * 100);
  if (cents < 50) return { status: 409, out: { ok: false, error: 'That amount is too small to pay online. ' + CHECK_SAY } };
  /* the same invoice + method + amount asked a moment ago → the same checkout page (a double tap never makes two) */
  const now = _deps.now();
  const again = list.find(function(x){ return s(x.pid) === s(p.id) && s(x.invId) === invId && x.method === method && x.status === 'open' && money(x.amount) === amount && money(x.fee) === fee && x.url && now - Date.parse(x.createdAt) < REUSE_MS; });
  if (again) return { status: 200, out: { ok: true, url: again.url, id: again.id, again: true } };
  const id = 'pp_' + now.toString(36) + crypto.randomBytes(6).toString('hex');
  const base = portalOrigin();
  const back = base + '/portal.html#job=' + encodeURIComponent(s(p.id)) + '&go=pay&payret=';
  const jobName = clip(p.name, 60), what = 'Invoice ' + (s(inv.number) ? '#' + s(inv.number) : '') + (jobName ? ' — ' + jobName : '');
  const params = {
    mode: 'payment', 'payment_method_types': [METHODS[method].stripe], client_reference_id: id,
    line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: cents, product_data: { name: clip(what, 120) } } }].concat(feeCents > 0 ? [{ quantity: 1, price_data: { currency: 'usd', unit_amount: feeCents, product_data: { name: 'Card fee (' + feeInfo.pct + '%) — bank account payments have no fee' } } }] : []),   /* patch PORTALREVIEW */
    metadata: { pp: id, pid: s(p.id), inv: invId }, payment_intent_data: { description: clip('GrayCo ' + what, 300), metadata: { pp: id, pid: s(p.id), inv: invId } },
    success_url: back + id, cancel_url: back + 'cancel', customer_email: /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s(p.clientEmail || p.customerEmail || p.email)) ? s(p.clientEmail || p.customerEmail || p.email) : ''
  };
  const st = await stripe('POST', '/checkout/sessions', params, id);
  if (!st.ok) {
    if (st.paused) return { status: 409, out: { ok: false, paused: true, error: 'Online payment is not available right now. ' + CHECK_SAY } };
    return { status: 502, out: { ok: false, error: 'The payment page did not open (' + (method === 'ach' ? 'bank payments may not be turned on yet' : 'the card company did not answer') + '). Please try again, or ' + CHECK_SAY.toLowerCase() } };
  }
  const sid = s(st.data.id), url = s(st.data.url);
  if (!/^cs_[A-Za-z0-9_]+$/.test(sid) || !/^https:\/\/[^\s"'<>]+$/.test(url)) return { status: 502, out: { ok: false, error: 'The payment page did not open. Please try again, or ' + CHECK_SAY.toLowerCase() } };
  const at = iso();
  const rec = { id: id, sid: sid, pid: s(p.id), invId: invId, invNum: s(inv.number), job: clip(p.name, 90), amount: amount, fee: fee || undefined, feePct: fee ? feeInfo.pct : undefined, method: method, processor: 'stripe', live: P.live, status: 'open', url: url,
    insurance: !!view.insurance, createdAt: at, updatedAt: at, ip: clip(ctx.ip, 60), events: [] };
  const w = await core().kvListUpdate(KEY, function(l){ return l.some(function(x){ return s(x.id) === id; }) ? null : { list: l.concat([rec]), check: function(l2){ return l2.some(function(x){ return s(x.id) === id; }); } }; });
  if (!w.ok) return { status: 503, out: { ok: false, error: 'We could not start the payment just now. Please try again in a minute, or ' + CHECK_SAY.toLowerCase() } };
  return { status: 200, out: { ok: true, url: url, id: id } };
}

/* ── PUBLIC (patch PAYOPTS): "I paid with Venmo" / "I mailed a check" — recorded as REPORTED (never paid) + an office To-Do ── */
async function report(ctx, body){
  const invId = s(body.invoiceId); if (!/^[A-Za-z0-9_.:-]{1,90}$/.test(invId)) return { status: 400, out: { ok: false, error: 'Bad request' } };
  const data = await core().crmData(true), p = core().findProject(data, ctx.pid);
  if (!p) return { status: 404, out: { ok: false, error: core().NOT_ACTIVE } };
  try { if ((await core().portalShowFor(data, p)).pay === false) return { status: 404, out: { ok: false, error: 'That invoice is not in your portal.' } }; } catch (e) {}
  const view = await core().buildView(data, p, { noGateQueue: true });
  const inv = arr(view && view.money && view.money.invoices).find(function(x){ return s(x.id) === invId; });
  if (!inv) return { status: 404, out: { ok: false, error: 'That invoice is not in your portal.' } };
  const list = await ledger(); if (!list) return { status: 503, out: { ok: false, error: 'Please try again in a minute, or call us at ' + OFFICE_PHONE + '.' } };
  const info = await viewInfo(data, p, view, { list: list });
  if (s(body.method) === 'venmo' && !info.venmo) return { status: 409, out: { ok: false, error: 'Venmo is not offered for this job. Please call us at ' + OFFICE_PHONE + '.' } };
  return PO().report(ctx, body, p, inv, info.invoices[invId], { pub: { venmo: info.venmo, check: info.check } });
}

/* ── PUBLIC: what happened to this job's online payments (the return page; never changes anything) ── */
async function status(ctx, body){
  const list = await ledger(); if (!list) return { status: 503, out: { ok: false, error: 'Please try again in a minute.' } };
  const want = s(body.id);
  const mine = entriesFor(list, ctx.pid).filter(function(e){ return !want || s(e.id) === want; });
  const refs = mine.map(function(e){ return e.receipt && e.receipt.ref; }).filter(Boolean);
  let signed = {}; try { signed = refs.length ? await core().signRefs(refs) : {}; } catch (e) { signed = {}; }
  return { status: 200, out: { ok: true, processor: processor() ? 'stripe' : null, payments: mine.map(function(e){
    return { id: s(e.id), invId: s(e.invId), invNum: s(e.invNum), amount: money(e.amount), method: mlabel(e.method), status: e.status, at: s(e.createdAt), paidAt: s(e.paidAt),
      say: PO().isReport(e) ? PO().sayOf(e) : e.status === 'paid' ? 'Payment received — thank you!' : e.status === 'processing' ? 'Your bank payment is processing — bank payments take a few business days. We show it here when it clears.'
        : e.status === 'failed' ? (s(e.failSay) || 'The payment did not go through. Nothing was charged.') : e.status === 'expired' ? 'The payment page closed before paying. Nothing was charged.'
        : e.status === 'review' ? 'We received your payment and are checking it — your Project Manager will confirm.' : 'We are waiting for the card company to confirm your payment.',
      receipt: e.receipt && signed[e.receipt.ref] ? signed[e.receipt.ref] : '' }; }) } };
}

/* ── the receipt (a PDF in private storage) ── */
function receiptPdf(e, p, at){
  return sel().buildPdf([{ t: 'title', text: 'GrayCo Construction Services' }, { t: 'p', text: 'Payment receipt', bold: true, size: 12 }, { t: 'gap', h: 4 },
    { t: 'p', text: 'Job: ' + s(p && p.name || e.job) }, p && s(p.address) ? { t: 'p', text: 'Address: ' + s(p.address) } : null, p && s(p.autoPO || p.po) ? { t: 'p', text: 'PO: ' + s(p.autoPO || p.po) } : null,
    { t: 'p', text: 'Customer: ' + s(p && (p.client || p.clientName || p.customer)) }, { t: 'gap', h: 6 },
    { t: 'row', left: 'Invoice ' + (s(e.invNum) ? '#' + s(e.invNum) : ''), right: usd(e.amount) },
    num(e.fee) > 0 ? { t: 'row', left: 'Card fee (' + s(e.feePct) + '%)', right: usd(e.fee) } : null, num(e.fee) > 0 ? { t: 'row', left: 'Total charged', right: usd(num(e.amount) + num(e.fee)) } : null,   /* patch PORTALREVIEW */
    { t: 'row', left: 'Paid by', right: ((METHODS[e.method] || {}).label || 'Online') + ' — online, in the GrayCo customer portal' },
    { t: 'row', left: 'Date and time', right: central(at) },
    { t: 'p', text: 'Processor reference: ' + s(e.pi || e.sid) + ' · receipt ' + s(e.id), size: 9, muted: true },
    { t: 'gap', h: 10 }, { t: 'p', text: 'Thank you! This payment shows on your invoice in the GrayCo Portal · portal.grayco-cs.com', size: 9, muted: true }].filter(Boolean));
}
async function uploadPdf(buf){
  const hash = crypto.createHash('sha256').update(buf).digest('hex'), pth = hash + '.pdf';
  try {
    const r = await fetch(core().sbUrl() + '/storage/v1/object/crm-files/' + pth, { method: 'POST', headers: Object.assign(core().keyHeaders(core().svcKey()), { 'Content-Type': 'application/pdf', 'x-upsert': 'true' }), body: buf });
    if (r.ok || r.status === 409) return 'sb:crm-files/' + pth;
  } catch (e) {}
  return '';
}

/* ── the processor's webhook (signed) ── */
const HOOK_TYPES = { 'checkout.session.completed': 1, 'checkout.session.async_payment_succeeded': 1, 'checkout.session.async_payment_failed': 1, 'checkout.session.expired': 1 };
async function webhook(raw, sigHeader){
  const secret = s(process.env.STRIPE_WEBHOOK_SECRET);
  if (!secret) return { status: 503, out: { ok: false, error: 'Payments are not set up (STRIPE_WEBHOOK_SECRET).' } };
  const v = verifySig(raw, sigHeader, secret);
  if (!v.ok) return { status: 400, out: { ok: false, error: 'Signature check failed (' + v.why + ').' } };
  let ev; try { ev = JSON.parse(raw); } catch (e) { return { status: 400, out: { ok: false, error: 'Not JSON.' } }; }
  const type = s(ev && ev.type), o = ev && ev.data && ev.data.object || {};
  if (!HOOK_TYPES[type]) return { status: 200, out: { ok: true, ignored: type } };
  const pp = s(o.metadata && o.metadata.pp) || s(o.client_reference_id), sid = s(o.id);
  if (!/^pp_[a-z0-9]+$/.test(pp)) return { status: 200, out: { ok: true, ignored: 'not a portal payment' } };
  const list = await ledger(); if (!list) return { status: 503, out: { ok: false, error: 'Ledger unreadable — retry.' } };
  const cur = list.find(function(x){ return s(x.id) === pp; });
  if (!cur || s(cur.sid) !== sid) return { status: 200, out: { ok: true, unknown: true } };
  if (cur.status === 'paid') return { status: 200, out: { ok: true, already: true } };
  const at = iso(), cents = Math.round(money(cur.amount) * 100) + Math.round(money(cur.fee) * 100);   /* patch PORTALREVIEW: + the card fee, if one was asked */
  const sameMoney = Number(o.amount_total) === cents && low(o.currency) === 'usd';
  let next = null, failSay = '';
  if (type === 'checkout.session.completed') next = o.payment_status === 'paid' ? 'paid' : 'processing';
  else if (type === 'checkout.session.async_payment_succeeded') next = 'paid';
  else if (type === 'checkout.session.async_payment_failed') { next = 'failed'; failSay = 'Your bank payment did not go through, so nothing was paid. Please try again, or ' + CHECK_SAY.toLowerCase(); }
  else if (type === 'checkout.session.expired') next = cur.status === 'open' ? 'expired' : null;
  if (!next) return { status: 200, out: { ok: true, nothing: true } };
  if (next === 'paid' && (!sameMoney || o.payment_status !== 'paid')) next = 'review';   /* never "paid" for an amount we did not ask */
  const pi = s(o.payment_intent && typeof o.payment_intent === 'object' ? o.payment_intent.id : o.payment_intent);
  let data = null, p = null; try { data = await core().crmData(true); p = core().findProject(data, cur.pid); } catch (e) {}
  let receipt = null;
  if (next === 'paid') {
    const pdf = receiptPdf(Object.assign({}, cur, { pi: pi }), p, at), ref = await uploadPdf(pdf);
    if (ref) receipt = { ref: ref, name: 'Payment receipt — Invoice ' + (cur.invNum ? '#' + cur.invNum : '') + ' — ' + at.slice(0, 10) + '.pdf' };
  }
  const evId = s(ev.id);
  const w = await core().kvListUpdate(KEY, function(l){
    const x = l.find(function(y){ return s(y.id) === pp; }); if (!x || x.status === 'paid' || x.status === next) return null;
    const up = Object.assign({}, x, { status: next, updatedAt: at, pi: pi || x.pi, livemode: o.livemode === true, events: arr(x.events).concat([{ id: evId, type: type, at: at }]).slice(-10) },
      next === 'paid' ? { paidAt: at, receipt: receipt || x.receipt || null } : {}, next === 'failed' ? { failedAt: at, failSay: failSay } : {},
      next === 'review' ? { review: { at: at, got: { amount_total: o.amount_total, currency: s(o.currency), payment_status: s(o.payment_status) } } } : {});
    return { list: l.map(function(y){ return y === x ? up : y; }), check: function(l2){ return l2.some(function(y){ return s(y.id) === pp && y.status === next; }); } };
  });
  if (!w.ok) return { status: 503, out: { ok: false, error: 'Could not save — retry.' } };
  /* the office: a to-do (staff only — never the customer) */
  const job = clip(cur.job || (p && p.name), 90);
  try {
    if (next === 'paid') await core().officeTodo('portalpay_' + pp, '💳 Paid online: ' + usd(cur.amount) + ' — invoice ' + (cur.invNum ? '#' + cur.invNum : '') + ' — ' + job,
      'The customer paid ' + usd(cur.amount) + ' by ' + low((METHODS[cur.method] || {}).label || 'card') + ' in the customer portal (' + central(at) + '). The CRM books it on the invoice by itself; the receipt is in the job\'s documents. Processor reference ' + (pi || sid) + '.');
    else if (next === 'review') await core().officeTodo('portalpay_review_' + pp, '❓ Check an online payment — ' + job, 'The processor reported a payment for invoice ' + (cur.invNum ? '#' + cur.invNum : '') + ' that does not match what was asked (' + usd(cur.amount) + '). It is NOT marked paid. Check it in the processor\'s dashboard (reference ' + (pi || sid) + ').');
    else if (next === 'failed') await core().officeTodo('portalpay_failed_' + pp, '↩️ A bank payment failed — ' + job, 'The customer\'s bank payment of ' + usd(cur.amount) + ' for invoice ' + (cur.invNum ? '#' + cur.invNum : '') + ' failed (reference ' + (pi || sid) + '). The portal told them; nothing was booked.');
  } catch (e) {}
  return { status: 200, out: { ok: true, status: next } };
}

module.exports = { KEY: KEY, METHODS: METHODS, CHECK_SAY: CHECK_SAY, processor: processor, setupMissing: setupMissing, viewInfo: viewInfo, checkout: checkout, status: status, webhook: webhook, report: report,
  verifySig: verifySig, billedToInsurance: billedToInsurance, receiptPdf: receiptPdf, form: form, _deps: _deps };
