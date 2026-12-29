<script id="gc-patch-payopts">
/* __GC_PATCH_PAYOPTS__ — 💳 CUSTOMER PAYMENTS (tools/patch_PAYOPTS.py).
   Owner 12/9: on each open invoice in the customer portal the customer sees (1) card + bank through Stripe — only when it is connected,
   (2) Venmo Business, (3) check / call us. GrayCo absorbs every fee (no surcharge, no fee lines).
   Owner 12/9 (later): "we don't want Venmo business in there willy nilly" — Venmo is OFF by default everywhere; it shows on a job's
   invoices ONLY after the office / an admin turned on "Allow Venmo" for THAT job (who + when kept). The master switch + handle below
   alone show nothing.
   · ⚙ Admin → Admin settings → 💳 Customer payments (Owners / admins only — the server checks: portal-pay.js ?opts=1):
       Stripe status (portal-pay ?ping=1: "Connected (live / test)" or "Not connected" + the setup steps), show card / bank on-off,
       the Venmo business handle (@name) + master on-off, the jobs Venmo is allowed on, the check wording + mailing address.
       Saved on the server (service-only "gc_pay_options") — the customer portal reads only the handle (allowed jobs) and the check text.
   · A job's 💵 Payment Ledger (any invoice) and its Invoices & Payments tab: "Venmo for this job" — Allow / Turn off (office / admins;
     a PM or estimator sees it, cannot change it — the server says no too: ?venmojob=1).
   · "I paid with Venmo" / "I mailed a check" in the portal → an office To-Do with ✓ Confirm received (paid, method Venmo / Check — the
     PORTALPAY booking then puts it on the invoice) and ✕ Not received (in the To-Do's ⋯ menu). The ledger and the invoice list show a
     customer-reported payment as ⏳ waiting — never as paid. Nothing here e-mails or texts a customer.
   No timer: the waiting list rides AUTO5's existing minute pull (bookPays); a section / ledger fetches only when it is opened.
   API: window._gcPayOpts = { open(), state(), ledger(list), pill(invId), pendingHtml(invId), jobSlot(pid) }, window._gcPayOptsDecide(id, verdict, done) */
(function(W){
'use strict';
if (W.__GC_PATCH_PAYOPTS__) return; W.__GC_PATCH_PAYOPTS__ = true;
var D = W.document, FN = '/.netlify/functions/portal-pay';
var S = { busy: false, data: null, ping: null, err: '', denied: false, msg: '', msgBad: false, waiting: [], waitAt: 0, decided: {} };
var PEND = {};   /* invId → [customer-reported, still waiting] (from AUTO5's pull of gc_portal_payments) */
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function usd(n){ return '$' + (Math.round((+n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function day(t){ try { var d = new Date(String(t).length === 10 ? t + 'T12:00:00' : t); return isNaN(d) ? s(t) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return s(t); } }
var MLABEL = { venmo: 'Venmo', check: 'Check' };
function api(method, q, body){
  return W.fetch(FN + '?' + q, method === 'GET' ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.__s = r.status; return j; }); }, function(){ return { ok: false, error: 'No signal — try again.' }; });
}
function css(){
  if (D.getElementById('gc-po-css')) return;
  var st = D.createElement('style'); st.id = 'gc-po-css';
  st.textContent = '.gc-po{font:14px Inter,Arial,sans-serif;color:#0f172a;max-width:900px}.gc-po p{margin:0 0 8px;color:#334155}.gc-po h4{margin:18px 0 6px;font-size:15px;color:#0f766e}'
    + '.gc-po .card{border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin:0 0 10px;background:#fff}.gc-po label.row{display:flex;gap:8px;align-items:center;margin:6px 0;font-weight:600}'
    + '.gc-po .fld{display:flex;flex-direction:column;gap:4px;margin:8px 0}.gc-po .fld span{font-size:12px;color:#64748b;font-weight:600}'
    + '.gc-po input[type=text]{min-height:40px;border:1px solid #cbd5e1;border-radius:8px;padding:0 10px;font:14px Inter,Arial,sans-serif;width:100%;max-width:520px;box-sizing:border-box}'
    + '.gc-po input.bad{border-color:#b91c1c}.gc-po .st{display:inline-block;font-weight:700;border-radius:999px;padding:3px 10px;font-size:13px}.gc-po .st.on{background:#dcfce7;color:#166534}.gc-po .st.off{background:#fef3c7;color:#92400e}'
    + '.gc-po ol{margin:6px 0 0 18px;padding:0;color:#334155;font-size:13px;line-height:1.55}.gc-po code{background:#f1f5f9;border-radius:5px;padding:1px 5px;font-size:12px;word-break:break-all}'
    + '.gc-po .acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}.gc-po .btn,.gc-po-j .btn,.gc-po-p .btn{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid #0f766e;background:#0f766e;color:#fff;font:700 13px Inter,Arial,sans-serif;cursor:pointer}'
    + '.gc-po .btn.sec,.gc-po-j .btn.sec,.gc-po-p .btn.sec{background:#fff;color:#0f766e}.gc-po .msg{font-size:13px}.gc-po .msg.bad,.gc-po-j .bad{color:#b91c1c}.gc-po .msg.ok{color:#15803d}.gc-po .note,.gc-po-j .note{font-size:12.5px;color:#64748b}'
    + '.gc-po .wt{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;border-top:1px solid #f1f5f9;padding:8px 0}'
    + '.gc-po-j{font:13px Inter,Arial,sans-serif;color:#0f172a;border:1px solid #e2e8f0;border-radius:10px;padding:8px 12px;margin:0 0 12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#f8fafc}'
    + '.gc-po-p{font:13px Inter,Arial,sans-serif;background:#fffbeb;border:1px solid #fde68a;color:#78350f;border-radius:10px;padding:8px 12px;margin:0 0 12px}.gc-po-p .wt{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:4px 0}'
    + '.gc-po-pill{display:inline-block;margin-left:4px;background:#fef3c7;color:#92400e;border-radius:999px;padding:1px 7px;font-size:10px;font-weight:700;white-space:nowrap}'
    + '@media (max-width:640px){.gc-po .wt{flex-direction:column;align-items:flex-start}.gc-po .btn{width:100%}}';
  (D.head || D.documentElement).appendChild(st);
}
function jobName(pid){ try { var p = arr(W._crm && W._crm.projects).filter(function(x){ return x && String(x.id) === String(pid); })[0]; return p ? s(p.name) + (p.autoPO ? ' · ' + s(p.autoPO) : '') : s(pid); } catch (e) { return s(pid); } }
var STEPS = '<ol data-po-steps="1"><li>Create a Stripe account at stripe.com (business details + GrayCo\'s bank account for payouts).</li>'
  + '<li>Stripe → <b>Developers → API keys</b> → copy the <b>Secret key</b> (starts sk_live_ — or sk_test_ to try it first).</li>'
  + '<li>Stripe → <b>Developers → Webhooks → Add endpoint</b>: <code>https://portal.grayco-cs.com/.netlify/functions/portal-pay?hook=stripe</code> with the events '
  + '<code>checkout.session.completed</code>, <code>checkout.session.async_payment_succeeded</code>, <code>checkout.session.async_payment_failed</code>, <code>checkout.session.expired</code> → copy its <b>Signing secret</b> (whsec_…).</li>'
  + '<li>Netlify → <b>Site settings → Environment variables</b>: add <code>STRIPE_SECRET_KEY</code> and <code>STRIPE_WEBHOOK_SECRET</code>, then redeploy. Never paste a key in the CRM or an e-mail.</li>'
  + '<li>For bank (ACH) payments: Stripe → Settings → Payment methods → turn on <b>ACH Direct Debit</b>.</li></ol>';
function stripeRow(){
  var p = S.ping;
  if (!p) return '<p class="note">Checking Stripe…</p>';
  if (p.ready) return '<p><span class="st on" data-po-stripe="on">Connected (' + esc(p.mode || 'test') + ')</span> ' + (p.mode === 'test' ? '<span class="note">Test keys — no real money moves until the live keys are in Netlify.</span>' : '') + '</p>';
  return '<p><span class="st off" data-po-stripe="off">Not connected — add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in Netlify</span></p>'
    + '<p class="note">Until then customers do not see card / bank at all — they see Venmo (allowed jobs only) and the check instructions.' + (arr(p.missing).length ? ' Still missing: ' + arr(p.missing).map(esc).join(', ') + '.' : '') + '</p>' + STEPS;
}
function html(){
  if (S.denied) return '<div class="gc-po"><p><b>Only an Owner or an admin can open this.</b> The office confirms customer-reported payments from the To-Do.</p></div>';
  if (!S.data) return '<div class="gc-po"><p>' + (S.err ? '<span class="msg bad">' + esc(S.err) + '</span>' : 'Loading…') + '</p></div>';
  var d = S.data, st = d.settings || {}, ve = st.venmo || {}, ch = st.check || {}, df = d.defaults || {};
  var h = '<div class="gc-po" data-po-box="1"><p>What customers see under each open invoice in the portal. GrayCo pays every fee — the customer pays the invoice amount, no surcharge.</p>';
  h += '<h4>💳 Card + bank account (Stripe)</h4><div class="card">' + stripeRow()
    + '<label class="row"><input type="checkbox" data-po-f="stripeOn"' + ((st.stripe || {}).on !== false ? ' checked' : '') + '> Show card / bank to customers when Stripe is connected</label></div>';
  h += '<h4>Venmo Business</h4><div class="card"><p class="note"><b>Off on every job by default.</b> A job shows "Pay with Venmo" only after the office or an admin turns on <b>Allow Venmo</b> for that job (a job\'s 💵 Payment Ledger → Venmo for this job). The customer pays first; the office confirms it in Venmo before the invoice is marked paid.</p>'
    + '<label class="row"><input type="checkbox" data-po-f="venmoOn"' + (ve.on ? ' checked' : '') + '> Venmo is available (on allowed jobs only)</label>'
    + '<label class="fld"><span>Venmo business handle</span><input type="text" data-po-f="handle" placeholder="@GrayCo-Construction" autocomplete="off" value="' + esc(ve.handle ? '@' + ve.handle : '') + '"></label>'
    + '<div class="note" data-po-hmsg="1"></div>';
  var jobs = arr(d.venmoJobs);
  h += '<p style="margin-top:8px"><b>Jobs with Venmo allowed (' + jobs.length + ')</b></p>' + (jobs.length ? jobs.map(function(j){ return '<div class="wt" data-po-vjob="' + esc(j.pid) + '"><span>' + esc(jobName(j.pid)) + ' <span class="note">— allowed by ' + esc(j.by) + ', ' + esc(day(j.at)) + '</span></span><button type="button" class="btn sec" data-po-act="jobOff" data-pid="' + esc(j.pid) + '">Turn off</button></div>'; }).join('') : '<p class="note">None.</p>') + '</div>';
  h += '<h4>🧾 Check / call us</h4><div class="card"><label class="row"><input type="checkbox" data-po-f="checkOn"' + (ch.on !== false ? ' checked' : '') + '> Show the check instructions</label>'
    + '<label class="fld"><span>Make checks payable to</span><input type="text" data-po-f="payTo" maxlength="120" placeholder="' + esc(df.payTo) + '" value="' + esc(ch.payTo) + '"></label>'
    + '<label class="fld"><span>Mailing address (empty = the company address: ' + esc(df.address) + ')</span><input type="text" data-po-f="address" maxlength="200" placeholder="' + esc(df.address) + '" value="' + esc(ch.address) + '"></label>'
    + '<label class="fld"><span>Extra line (optional)</span><input type="text" data-po-f="note" maxlength="300" placeholder="Questions? Text (901) 582-8255 any time" value="' + esc(ch.note) + '"></label></div>';
  h += '<div class="acts"><button type="button" class="btn" data-po-act="save">Save customer payments</button><span class="msg ' + (S.msgBad ? 'bad' : 'ok') + '" role="status" aria-live="polite" data-po-msg="1">' + esc(S.msg) + '</span></div>'
    + (d.at ? '<p class="note" style="margin-top:8px">Last changed ' + esc(day(d.at)) + '.</p>' : '');
  h += '<h4>⏳ Customer-reported payments waiting (' + S.waiting.length + ')</h4><div class="card">' + (S.waiting.length ? S.waiting.map(waitRow).join('') : '<p class="note">None waiting.</p>') + '</div></div>';
  return h;
}
function waitRow(w){
  return '<div class="wt" data-po-wait="' + esc(w.id) + '"><span><b>' + esc(w.customer || 'Customer') + '</b> says they paid <b>' + usd(w.amount) + '</b> by ' + esc(MLABEL[w.method] || w.method) + (w.date ? ' on ' + esc(day(w.date)) : '')
    + ' — invoice ' + esc(w.invNum ? '#' + w.invNum : w.invId) + (w.po ? ' (PO ' + esc(w.po) + ')' : '') + (w.ref ? ' <span class="note">· ' + (w.method === 'venmo' ? 'Venmo ID …' : 'check #') + esc(w.ref) + '</span>' : '') + '</span>'
    + '<span style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn" data-po-dec="confirm" data-id="' + esc(w.id) + '">✓ Confirm received</button><button type="button" class="btn sec" data-po-dec="not_received" data-id="' + esc(w.id) + '">✕ Not received</button></span></div>';
}
var BOX = null;
function paint(){ if (BOX && BOX.isConnected) { var h = html(); if (BOX.__h !== h) { BOX.__h = h; BOX.innerHTML = h; } } }
function load(){
  if (S.busy) return; S.busy = true;
  Promise.all([api('GET', 'ping=1'), api('GET', 'opts=1'), api('GET', 'reported=1')]).then(function(r){
    S.busy = false; S.ping = r[0] && r[0].ok ? r[0] : { ready: false, missing: [] };
    var j = r[1];
    if (j.__s === 403) { S.denied = true; S.data = null; } else if (j && j.ok) { S.denied = false; S.data = j; S.err = ''; } else S.err = s(j && j.error) || 'Could not read the customer payment settings.';
    if (r[2] && r[2].ok) { S.waiting = arr(r[2].waiting); S.waitAt = Date.now(); }
    paint();
  });
}
function okHandle(v){ v = s(v).replace(/^@+/, ''); return !v || /^[A-Za-z0-9_-]{5,30}$/.test(v); }
function read(box){
  var f = function(k){ return box.querySelector('[data-po-f="' + k + '"]'); };
  return { stripe: { on: f('stripeOn').checked }, venmo: { on: f('venmoOn').checked, handle: s(f('handle').value) },
    check: { on: f('checkOn').checked, payTo: s(f('payTo').value), address: s(f('address').value), note: s(f('note').value) } };
}
function say(t, bad){ S.msg = t; S.msgBad = !!bad; paint(); }
function render(box){ css(); BOX = box; box.__h = ''; S.msg = ''; paint(); load(); }

/* ── the office decides: ✓ Confirm received / ✕ Not received ── */
function decide(id, verdict, done){
  if (S.decided[id]) return Promise.resolve(S.decided[id]);
  return api('POST', 'decide=1', { id: id, verdict: verdict }).then(function(j){
    if (!j || !j.ok) { note((j && j.error) || 'Not saved — try again.', true); return j; }
    S.decided[id] = j; S.waiting = S.waiting.filter(function(w){ return w.id !== id; });
    Object.keys(PEND).forEach(function(k){ PEND[k] = PEND[k].filter(function(e){ return e.id !== id; }); });
    try { if (typeof done === 'function') done(j); } catch (e) {}
    note(j.already ? 'Already decided.' : (verdict === 'confirm' ? '✓ Confirmed — the invoice is marked paid (' + (MLABEL[j.method] || 'payment') + ').' : '✕ Marked not received — the invoice stays open.'));
    if (verdict === 'confirm') { try { if (W._gcAuto5 && W._gcAuto5.pullPays) W._gcAuto5.pullPays(true); } catch (e) {} }   /* book it now (PORTALPAY's booking) */
    paint(); repaintLedger();
    return j;
  });
}
W._gcPayOptsDecide = function(id, verdict, done){ return decide(s(id), verdict === 'not_received' ? 'not_received' : 'confirm', done); };
var NOTE = null;
function note(t, bad){
  if (!NOTE || !NOTE.isConnected) { NOTE = D.createElement('div'); NOTE.setAttribute('role', 'status'); NOTE.setAttribute('data-po-note', '1'); NOTE.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;max-width:92vw;padding:10px 16px;border-radius:10px;font:600 14px Inter,Arial,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.18)'; D.body.appendChild(NOTE); }
  NOTE.style.background = bad ? '#fee2e2' : '#dcfce7'; NOTE.style.color = bad ? '#991b1b' : '#166534'; NOTE.textContent = t; NOTE.hidden = false;
  clearTimeout(NOTE.__t); NOTE.__t = setTimeout(function(){ if (NOTE) NOTE.hidden = true; }, 5000);
}
function repaintLedger(){ try { var ov = D.getElementById('gc-pl-overlay'); if (ov && ov.classList.contains('visible') && W.gcPaymentLedger && W.gcPaymentLedger.__inv) W.gcPaymentLedger.open(W.gcPaymentLedger.__inv); } catch (e) {} }

/* ── the waiting reports, from AUTO5's pull (no fetch of its own) ── */
function ledger(list){
  var p = {};
  arr(list).forEach(function(e){ if (e && /^pr_/.test(s(e.id)) && e.status === 'reported' && !S.decided[e.id] && e.invId) (p[e.invId] = p[e.invId] || []).push(e); });
  PEND = p;
}
function pill(invId){ var l = PEND[s(invId)] || []; if (!l.length) return ''; var t = l.reduce(function(a, e){ return a + (+e.amount || 0); }, 0);
  return '<span class="gc-po-pill" data-po-pill="' + esc(invId) + '" title="The customer says they paid — not confirmed yet">⏳ ' + usd(t) + ' ' + esc(l.map(function(e){ return MLABEL[e.method] || ''; }).filter(function(v, i, a){ return a.indexOf(v) === i; }).join(' / ')) + ' reported</span>'; }
function pendingHtml(invId, pid){
  css();
  var l = PEND[s(invId)] || [];
  var h = l.length ? '<div class="gc-po-p" data-po-pend="' + esc(invId) + '"><b>⏳ Customer-reported — NOT confirmed, not counted as paid</b>' + l.map(function(e){
    return '<div class="wt"><span>' + esc(e.customer || 'The customer') + ' says they paid <b>' + usd(e.amount) + '</b> by ' + esc(MLABEL[e.method] || e.method) + (e.reported && e.reported.date ? ' on ' + esc(day(e.reported.date)) : '') + (e.reported && e.reported.ref ? ' · ' + (e.method === 'venmo' ? 'Venmo ID …' : 'check #') + esc(e.reported.ref) : '') + '.</span>'
      + '<button type="button" class="btn" data-po-dec="confirm" data-id="' + esc(e.id) + '">✓ Confirm received</button><button type="button" class="btn sec" data-po-dec="not_received" data-id="' + esc(e.id) + '">✕ Not received</button></div>'; }).join('') + '</div>' : '';
  return h + (pid ? jobSlot(pid) : '');
}
/* "Venmo for this job" — a placeholder filled once, right after the view that asked for it is on the page */
var JQ = [];
function jobSlot(pid){
  pid = s(pid); if (!pid) return ''; css();
  if (!JQ.length) Promise.resolve().then(function(){ var q = JQ; JQ = []; q.forEach(function(x){ fillJob(x); }); });
  JQ.push(pid);
  return '<div class="gc-po-j" data-po-job="' + esc(pid) + '"><span class="note">Venmo for this job: checking…</span></div>';
}
function fillJob(pid){
  var els = D.querySelectorAll('[data-po-job="' + pid.replace(/"/g, '') + '"]'); if (!els.length) return;
  api('GET', 'venmojob=1&pid=' + encodeURIComponent(pid)).then(function(j){ jobPaint(pid, j); });
}
function jobPaint(pid, j){
  var h;
  if (!j || !j.ok) h = '<span class="note">Venmo for this job: ' + esc((j && j.error) || 'could not check') + '</span>';
  else {
    h = '<b>Venmo for this job:</b> ' + (j.allowed ? '<span data-po-jstate="on">✅ Allowed — by ' + esc(j.by) + ', ' + esc(day(j.at)) + '</span>' : '<span data-po-jstate="off">Not allowed (off by default)</span>')
      + (j.allowed && !j.master ? ' <span class="note">— Venmo is off in ⚙ Admin → 💳 Customer payments, so the customer does not see it.</span>' : '')
      + (j.canEdit ? '<button type="button" class="btn' + (j.allowed ? ' sec' : '') + '" data-po-jact="' + (j.allowed ? 'off' : 'on') + '" data-pid="' + esc(pid) + '">' + (j.allowed ? 'Turn Venmo off' : 'Allow Venmo') + '</button>' : '<span class="note">Only the office or an admin can change this.</span>');
  }
  Array.prototype.forEach.call(D.querySelectorAll('[data-po-job="' + pid.replace(/"/g, '') + '"]'), function(el){ el.innerHTML = h; });
}
function setJob(pid, on){
  return api('POST', 'venmojob=1', { pid: pid, on: !!on }).then(function(j){
    if (!j || !j.ok) { note((j && j.error) || 'Not saved — try again.', true); return j; }
    jobPaint(pid, j); note(on ? '✅ Venmo allowed on this job — the customer sees "Pay with Venmo" on its open invoices.' : 'Venmo turned off for this job.');
    if (S.data) { var l = arr(S.data.venmoJobs).filter(function(x){ return x.pid !== pid; }); if (on) l.push({ pid: pid, by: j.by, at: j.at }); S.data.venmoJobs = l; paint(); }
    return j;
  });
}

D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target : null; if (!t) return;
  var dec = t.closest('[data-po-dec]');
  if (dec) { e.preventDefault(); e.stopPropagation(); if (dec.disabled) return; dec.disabled = true; decide(dec.getAttribute('data-id'), dec.getAttribute('data-po-dec')).then(function(){ dec.disabled = false; }); return; }
  var ja = t.closest('[data-po-jact]');
  if (ja) { e.preventDefault(); e.stopPropagation(); ja.disabled = true; setJob(ja.getAttribute('data-pid'), ja.getAttribute('data-po-jact') === 'on').then(function(){ ja.disabled = false; }); return; }
  var b = t.closest('[data-po-act]'); if (!b || !BOX || !BOX.contains(b)) return;
  e.preventDefault(); e.stopPropagation();
  var a = b.getAttribute('data-po-act');
  if (a === 'jobOff') { setJob(b.getAttribute('data-pid'), false); return; }
  if (a === 'save') {
    var v = read(BOX), hi = BOX.querySelector('[data-po-f="handle"]'), hm = BOX.querySelector('[data-po-hmsg]');
    if (!okHandle(v.venmo.handle) || (v.venmo.on && !s(v.venmo.handle).replace(/^@+/, ''))) { if (hi) hi.classList.add('bad'); var t0 = !okHandle(v.venmo.handle) ? 'The Venmo handle looks wrong — type it like @GrayCo-Construction (5–30 letters, numbers, - or _).' : 'Type the Venmo business handle to turn Venmo on.'; if (hm) { hm.textContent = t0; hm.className = 'note bad'; } say(t0, true); return; }
    say('Saving…');
    api('POST', 'opts=1', v).then(function(j){
      if (j.__s === 403) { S.denied = true; paint(); return; }
      if (!j || !j.ok) { say(s(j && j.error) || 'Not saved — try again.', true); return; }
      S.data = j; say('✓ Saved — the portal shows the new choices.');
    });
  }
}, true);
D.addEventListener('input', function(e){ var t = e.target; if (t && t.getAttribute && t.getAttribute('data-po-f') === 'handle') { var ok = okHandle(t.value); t.classList.toggle('bad', !ok); var hm = BOX && BOX.querySelector('[data-po-hmsg]'); if (hm) { hm.textContent = ok ? '' : 'Letters, numbers, - or _ (5–30), like @GrayCo-Construction.'; hm.className = ok ? 'note' : 'note bad'; } } }, true);

/* the Admin settings card (patch ADM's custom sections); the office's view of ⚙ Admin leaves it out (OFFICE_CUT_SECS) */
var L = (W._gcAdmCustom = Array.isArray(W._gcAdmCustom) ? W._gcAdmCustom : []);
if (!L.some(function(x){ return x && x.id === 'payopts'; })) L.push({ id: 'payopts', after: 'notifyroute', ic: '💳', t: 'Customer payments', d: 'Stripe card / bank · Venmo (allowed jobs only) · check — what customers see in the portal · Owners only', render: render });
W._gcPayOpts = {
  open: function(){ try { if (W._gcAdm && W._gcAdm.open) { W._gcAdm.open('payopts'); return true; } } catch (e) {} return false; },
  state: function(){ return { denied: S.denied, err: S.err, ping: S.ping, settings: S.data ? S.data.settings : null, venmoJobs: S.data ? arr(S.data.venmoJobs) : [], waiting: S.waiting.length, pending: Object.keys(PEND).reduce(function(t, k){ return t + PEND[k].length; }, 0) }; },
  ledger: ledger, pill: pill, pendingHtml: pendingHtml, jobSlot: jobSlot, decide: W._gcPayOptsDecide, setJob: setJob
};
try { console.log('[GC] 💳 Customer payments: ⚙ Admin → Admin settings → 💳 Customer payments (patch PAYOPTS) — _gcPayOpts'); } catch (e) {}
})(window);
</script>
