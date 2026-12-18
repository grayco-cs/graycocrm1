/* __GC_PATCH_ROLEDAY2__ — FIRST DAYS rows in the 👋 Welcome card + the draw payment sheet (owner 12/18: "When we hire 2 new PMs I need to
   make sure this CRM works for them day one").   (tools/patch_ROLEDAY2.py; word for word in tools/roleday2_block.js; tools/tests/test_ROLEDAY.mjs)
   • There is ONE welcome: patch PMJAN's 👋 Welcome card (#_gcHelpWelcome, tools/pmjan_block.js). This block only gives it a short
     "Your first days" list for the PM tour (PM / APM / estimator / superintendent — by ROLE, never an admin; and only while the person's
     start date — people list: startDate, else hireDate, else the day the person was added — is in the last 14 days, or not set yet):
     📱 your mobile number (✅ when set), 🪪 a photo of your ID, ⏱ clock in, 🙋 Unclaimed leads, and how an estimate is sent.
     Each row has one plain button. No LSA rating row: the owner keeps the LSA good / bad rating on the ◈ Leads tab only.
   • Page only: no timers, no network, no browser dialogs.
   • 💵 + Pay on a job's draw (💰 Invoices & Payments → the draws table) asked with two browser prompt boxes. W._gcRdPay is a small
     sheet instead: the amount (filled with what is left on the draw) and a note → 💾 Save payment. The payment is saved exactly as before
     (the job's drawPayments: draw, amount, date, note). */
(function(){
'use strict';
if (window.__GC_PATCH_ROLEDAY2__) return; window.__GC_PATCH_ROLEDAY2__ = true;
var W = window, D = document, DAYS = 14;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function me(){ var e = myEmail(); if (!e) return null; var u = ((W._crm || {}).users || []).filter(function(x){ return x && low(x.email) === e; })[0]; return u || null; }
function isAdmin(u){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} return /admin|owner/i.test(s(u && u.role)) || /owner/i.test(s(u && u.payType)); }
function started(u){ var d = s(u.startDate || u.hireDate || u.start_date || u.createdAt || u.addedAt || u.created); var t = Date.parse(d.length === 10 ? d + 'T12:00:00' : d); return isNaN(t) ? null : t; }
/* the first-days rows: staff (never an admin / owner), active, start date in the last 14 days or not set yet */
function due(u){ if (!u || u.active === false || isAdmin(u)) return false; var t = started(u); if (t == null) return true; var age = (Date.now() - t) / 864e5; return age >= -30 && age <= DAYS; }
function go(v){ try { if (W._setView) W._setView(v); } catch (e) {} }
var B = 'display:inline-block;padding:6px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#0f5132;font:600 13px/1.3 inherit;cursor:pointer;white-space:nowrap';
function rows(u){
  var hasPhone = s(u.phone || u.mobile || u.cell).replace(/\D/g, '').length >= 10;
  return [
    { k: 'phone', t: '📱 Your mobile number', d: hasPhone ? 'Set — new leads and jobs are texted to it.' : 'Add it so new leads and jobs reach you.', b: 'My profile', done: hasPhone },
    { k: 'id', t: '🪪 A photo of your ID', d: 'Driver\'s license, in My profile.', b: 'My profile' },
    { k: 'clock', t: '⏱ Clock in', d: 'Hourly: clock in when you start, out when you leave.', b: 'Clock in' },
    { k: 'leads', t: '🙋 Unclaimed leads', d: 'In ◈ Leads: the leads given to you, and open leads you can take.', b: 'Open Leads' },
    { k: 'send', t: '📤 Send an estimate', d: 'In the estimate: 📤 Send → 📲 Text customer (the PDF and their portal link). Saving never sends.', b: '' }
  ];
}
function html(u){
  u = u || me(); if (!due(u)) return '';
  return '<div data-rd-first="1" style="margin:0 0 14px;border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px">'
    + '<div style="font:700 13px Inter,Arial,sans-serif;margin:0 0 2px">Your first days</div>'
    + rows(u).map(function(x){ return '<div data-rd-row="' + x.k + '" style="display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #f1f5f9">'
      + '<div style="flex:1 1 auto;min-width:0"><div style="font-weight:600;font-size:13px">' + (x.done ? '✅ ' : '') + esc(x.t) + '</div><div style="color:#4b5563;font-size:12px;line-height:1.35">' + esc(x.d) + '</div></div>'
      + (x.b ? '<button type="button" data-rd-go="' + x.k + '" style="' + B + '">' + esc(x.b) + '</button>' : '') + '</div>'; }).join('')
    + '</div>';
}
function act(k){
  if (k === 'phone' || k === 'id') return go('myprofile');
  if (k === 'clock') { try { if (typeof W._gcClockInNow === 'function') return W._gcClockInNow(); } catch (e) {} return; }
  if (k === 'leads') return go('leads');
}
function wire(card){
  if (!card || card.__gcRd) return; card.__gcRd = true;
  card.addEventListener('click', function(e){ var g = e.target && e.target.closest && e.target.closest('[data-rd-go]'); if (g) act(g.getAttribute('data-rd-go')); });
}
W._gcRdStart = { due: function(u){ return due(u || me()); }, rows: function(u){ u = u || me(); return u ? rows(u) : []; }, html: html, wire: wire };
/* 💵 the draw payment sheet (replaces the two browser prompt boxes) */
function money(n){ n = Math.round((+n || 0) * 100) / 100; return n > 0 ? n.toFixed(2) : ''; }
function paySheet(o, done){
  o = o || {}; var old = D.getElementById('gc-rd-pay'); if (old) old.remove();
  var w = D.createElement('div'); w.id = 'gc-rd-pay'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', s(o.title) || 'Record a payment'); w.setAttribute('data-gc-keep', '1');
  w.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box';
  var I = 'width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #cbd5e1;border-radius:8px;font:15px inherit';
  w.innerHTML = '<form style="background:#fff;border-radius:12px;padding:16px;width:100%;max-width:360px;box-sizing:border-box;color:#111827;box-shadow:0 10px 30px rgba(0,0,0,.18)">'
    + '<div style="font-weight:700;font-size:15px;margin-bottom:2px">💵 ' + esc(s(o.title) || 'Record a payment') + '</div>' + (o.job ? '<div style="color:#64748b;font-size:12px;margin-bottom:10px">' + esc(o.job) + '</div>' : '')
    + '<label style="display:block;font-size:12px;font-weight:600;margin:8px 0 4px">Amount received ($)</label><input data-rd-amt inputmode="decimal" autocomplete="off" value="' + esc(money(o.amt)) + '" style="' + I + '">'
    + '<label style="display:block;font-size:12px;font-weight:600;margin:10px 0 4px">Note (optional)</label><input data-rd-note autocomplete="off" placeholder="Check #, card, ACH…" style="' + I + '">'
    + '<div data-rd-msg style="color:#b91c1c;font-size:12px;min-height:16px;margin-top:6px"></div>'
    + '<div style="display:flex;gap:8px;margin-top:6px"><button type="submit" style="' + B + ';flex:1;background:#15803d;color:#fff;border-color:#15803d">💾 Save payment</button><button type="button" data-rd-cancel style="' + B + ';flex:1;color:#334155">Cancel</button></div></form>';
  var f = w.querySelector('form'), a = w.querySelector('[data-rd-amt]'), m = w.querySelector('[data-rd-msg]');
  w.addEventListener('click', function(e){ if (e.target === w || (e.target.closest && e.target.closest('[data-rd-cancel]'))) w.remove(); });
  w.addEventListener('keydown', function(e){ if (e.key === 'Escape') w.remove(); });
  f.addEventListener('submit', function(e){ e.preventDefault(); var v = parseFloat(s(a.value).replace(/[$,\s]/g, '')); if (!(v > 0)) { m.textContent = 'Type the amount received.'; a.focus(); return; }
    w.remove(); try { done(v, s(w.querySelector('[data-rd-note]').value)); } catch (er) {} });
  D.body.appendChild(w); try { a.focus(); a.select(); } catch (e) {}
  return w;
}
W._gcRdPay = paySheet;
})();
