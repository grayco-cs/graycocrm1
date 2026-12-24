/* ============================================================================
   GrayCo — "💵 Which invoice is this payment for?" (patch CLOSEOUT2, owner 12/17)   /paymatch-ui.js
   The server's payment matcher (netlify/functions/_lib/paymatch.js, run in the 15-minute server sweep) records a payment on its invoice
   by itself only when it is sure. Anything less sure becomes ONE office card in ✅ Approvals whose link is #paymatch=<payment id>.
   This sheet opens on that link (or window._gcPayMatch.open(id)): the payment, the top 3 open invoices with why each one matched, and
   "None of these". A pick records the payment on that invoice (a part payment lowers its balance) through the approved-change list;
   the page applies it with the CRM's own setters. Office / admin only (the server checks too). No pop-up dialogs, no timers.
   ============================================================================ */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PAYMATCH_UI__) return; W.__GC_PAYMATCH_UI__ = true;
var FN = '/.netlify/functions/automations';
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ var x = Math.round((parseFloat(n) || 0) * 100) / 100; return '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function post(body){
  var f = typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch;
  return Promise.resolve(f.call(W, FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))
    .then(function(r){ return r && r.json ? r.json().catch(function(){ return { ok: false, error: 'No answer.' }; }) : { ok: false, error: 'No answer.' }; }, function(){ return { ok: false, error: 'Could not reach the server just now.' }; });
}
function css(){
  if (D.getElementById('gc-pmx-css')) return;
  var st = D.createElement('style'); st.id = 'gc-pmx-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '.gc-pmx-ov{position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.45);display:flex;justify-content:center;align-items:flex-start;padding:24px 16px;overflow-y:auto;box-sizing:border-box;font:14px Inter,-apple-system,Arial,sans-serif;color:#0f172a}'
    + '.gc-pmx{background:#fff;border-radius:14px;max-width:560px;width:100%;box-sizing:border-box;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.25)}'
    + '.gc-pmx h3{margin:0;font-size:17px;flex:1;min-width:0;overflow-wrap:anywhere}.gc-pmx .hd{display:flex;gap:8px;align-items:center}'
    + '.gc-pmx .x{min-width:44px;min-height:44px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;font-size:18px;cursor:pointer}'
    + '.gc-pmx .pay{margin:10px 0;padding:10px 12px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;font-size:13px;line-height:1.5}'
    + '.gc-pmx .ch{display:block;width:100%;text-align:left;margin:8px 0 0;padding:10px 12px;border-radius:10px;border:1px solid #d1d5db;background:#fff;cursor:pointer;font:inherit;color:inherit;min-height:44px}'
    + '.gc-pmx .ch:hover{border-color:#16a34a;background:#f0fdf4}.gc-pmx .ch b{display:block;font-size:14px}.gc-pmx .ch span{display:block;font-size:12px;color:#475569;margin-top:2px}'
    + '.gc-pmx .ch .n{display:inline-block;min-width:22px;height:22px;line-height:22px;border-radius:11px;background:#16a34a;color:#fff;text-align:center;font-weight:800;font-size:12px;margin-right:6px}'
    + '.gc-pmx .none{margin-top:10px;border:1px dashed #94a3b8;background:#fff;color:#334155}.gc-pmx .msg{margin-top:10px;font-size:13px;font-weight:600}'
    + '.gc-pmx .why{font-size:12px;color:#92400e;margin-top:6px}';
  D.head.appendChild(st);
}
function close(){ var o = D.getElementById('gc-pmx-ov'); if (o) o.remove(); try { if (/^#paymatch=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
function sheet(inner){
  css(); var o = D.getElementById('gc-pmx-ov');
  if (!o) { o = D.createElement('div'); o.id = 'gc-pmx-ov'; o.className = 'gc-pmx-ov'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Which invoice is this payment for?');
    o.addEventListener('click', function(ev){ if (ev.target === o) close(); }); D.body.appendChild(o); }
  o.innerHTML = '<div class="gc-pmx" data-pmx="1"><div class="hd"><h3>💵 Which invoice is this payment for?</h3><button type="button" class="x" data-pmx-x="1" aria-label="Close">✕</button></div>' + inner + '</div>';
  o.querySelector('[data-pmx-x]').onclick = close;
  return o;
}
function draw(id, c){
  var p = c.payment || {}, ch = c.choices || [];
  var h = '<div class="pay" data-pmx-pay="1"><b>' + esc(money(p.amount)) + '</b>' + (p.payer ? ' from <b>' + esc(p.payer) + '</b>' : '') + (p.date ? ' · ' + esc(p.date) : '') + (p.method ? ' · ' + esc(p.method) : '')
    + (p.memo ? '<br>Memo / reference: “' + esc(p.memo) + '”' : '') + (c.why ? '<div class="why">Not sure enough to record it by itself: ' + esc(c.why) + '</div>' : '') + '</div>';
  if (c.status && c.status !== 'waiting') h += '<div class="msg" data-pmx-msg="1">This one is already answered (' + esc(c.status) + ').</div>';
  else {
    h += ch.map(function(x, i){ var part = (parseFloat(p.amount) || 0) < (parseFloat(x.balance) || 0) - 0.005;
      return '<button type="button" class="ch" data-pmx-pick="' + esc(x.invoiceId) + '"><b><span class="n">' + (i + 1) + '</span>' + esc(x.label) + '</b><span>Open balance ' + esc(money(x.balance)) + (part ? ' — a part payment: the balance goes down to ' + esc(money((parseFloat(x.balance) || 0) - (parseFloat(p.amount) || 0))) : ' — this pays it') + '</span>' + (x.why ? '<span>Matched on: ' + esc(x.why) + '</span>' : '') + '</button>'; }).join('')
      + '<button type="button" class="ch none" data-pmx-pick="none"><b>None of these</b><span>' + (c.payment && c.payment.pid ? 'The CRM records it on this job: its own paid invoice, or the last paid one when the contract is all billed.' : 'Nothing is recorded — the office records it by hand.') + '</span></button><div class="msg" data-pmx-msg="1"></div>';
  }
  var o = sheet(h);
  Array.prototype.forEach.call(o.querySelectorAll('[data-pmx-pick]'), function(b){ b.onclick = function(){ pick(id, b.getAttribute('data-pmx-pick'), o); }; });
}
function pick(id, inv, o){
  var m = o.querySelector('[data-pmx-msg]'); Array.prototype.forEach.call(o.querySelectorAll('[data-pmx-pick]'), function(b){ b.disabled = true; });
  if (m) { m.textContent = 'Saving…'; m.style.color = '#334155'; }
  return post({ op: 'paymatch_pick', id: id, invoiceId: inv }).then(function(r){
    if (m) { m.textContent = r && r.ok ? (r.made ? '✓ Its own paid invoice is on its way to the job.' : r.none ? 'Left for the office to record by hand.' : r.already ? 'Already answered.' : '✓ Recorded — the invoice updates on this computer in a moment.') : ((r && r.error) || 'Not saved.'); m.style.color = r && r.ok ? '#065f46' : '#92400e'; }
    if (!(r && r.ok)) Array.prototype.forEach.call(o.querySelectorAll('[data-pmx-pick]'), function(b){ b.disabled = false; });
    return r;
  });
}
function open(id){
  id = s(id); if (!id) return Promise.resolve(null);
  sheet('<div class="msg">Loading…</div>');
  return post({ op: 'paymatch_get', id: id }).then(function(r){ if (!r || !r.ok) { sheet('<div class="msg" data-pmx-msg="1" style="color:#92400e">' + esc((r && r.error) || 'Could not load it.') + '</div>'); return r; } draw(id, r.card || {}); return r; });
}
function fromHash(){ var m = /^#paymatch=([A-Za-z0-9_.:-]+)/.exec(location.hash || ''); if (m) open(decodeURIComponent(m[1])); }
W.addEventListener('hashchange', fromHash);
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', fromHash); else fromHash();
W._gcPayMatch = { open: open, draw: draw, close: close };
})();
