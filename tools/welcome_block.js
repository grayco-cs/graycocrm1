<script>
/* ═══ patch WELCOME (owner 12/4): 👋 the customer welcome on the customer profile ═══════════════════════════════════════════
   The server (netlify/functions/_lib/welcome.js) sends ONE welcome (text + e-mail) to a new customer — the first appointment, a
   project in Estimating, or (safety net) a signed job — with the portal link (portal.grayco-cs.com) and the PM's name, title,
   work phone and work e-mail; appointment notices, the 1-hour reminder, the customer's reply. This block only SHOWS it, on
   👤 Customer 360 → Overview:
     · "👋 Welcome sent ✓ <date>" (or waiting until 7 AM / Monday, or not sent and why) + the last few lines of its log;
     · ⚠ "New-project text not sent — set customer type" with a Send button (a repeat customer whose type is unknown);
     · the appointments: ✓ Confirmed / ⚠ Customer replied "<words>";
     · 👋 Send / Resend welcome and 🆕 Send new-project text — admin, office and PM (the server checks the role);
     · admins: the "new project" text for repeat homeowner / insurance customers On / Off (default On).
   One read when the profile opens (no timers). Answers show inline, never a pop-up. */
(function(){
'use strict';
var W = window, D = document;
if (W._gcWelcome) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function day(v){ var t = Date.parse(s(v)); if (!isFinite(t)) return ''; try { return new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return new Date(t).toISOString().slice(0, 16); } }
function api(method, q, body){
  return W.fetch('/.netlify/functions/texts?' + q, method === 'GET' ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.__s = r.status; return j; }); }, function(){ return { ok: false, error: 'No signal — try again.' }; });
}
function custs(){ var g = W._graycoCustomers; if (Array.isArray(g) && g.length) return g; try { return arr(W._crm && W._crm.customers); } catch (e) { return []; } }
function findCust(idOrName){
  var k = s(idOrName), list = custs();
  return list.filter(function(c){ return c && s(c.id) === k; })[0] || list.filter(function(c){ return c && k && (low(c.name) === low(k) || low(c.company) === low(k)); })[0] || null;
}
var CSS = '.gcwel{margin:10px 0;padding:10px 12px;border:1px solid #d6e4d9;border-radius:10px;background:#f6fbf7;font:13px/1.45 Inter,Arial,sans-serif;color:#1f2937}' +
  '.gcwel b.h{font-size:14px}.gcwel .ok{color:#166534;font-weight:700}.gcwel .wait{color:#92400e;font-weight:700}.gcwel .no{color:#6b7280}' +
  '.gcwel .hint{margin:6px 0;padding:6px 8px;border-radius:8px;background:#fff7e6;border:1px solid #f5d08a}' +
  '.gcwel .ap{margin:3px 0}.gcwel .rep{color:#b45309;font-weight:700}.gcwel .log{margin-top:6px;color:#4b5563;font-size:12px}' +
  '.gcwel button{min-height:34px;padding:0 10px;margin:6px 6px 0 0;border-radius:8px;border:1px solid #9ca3af;background:#fff;font:600 13px Inter,Arial,sans-serif;cursor:pointer;color:#1f2937}' +
  '.gcwel button.g{border-color:#166534;background:#166534;color:#fff}.gcwel .msg{margin-top:6px;font-weight:700}.gcwel .msg.bad{color:#b91c1c}.gcwel .msg.good{color:#166534}';
function css(){ if (D.getElementById('gcwel-css')) return; var st = D.createElement('style'); st.id = 'gcwel-css'; st.textContent = CSS; D.head.appendChild(st); }
function welLine(w){
  if (!w) return '<span class="no">👋 No welcome sent</span>';
  if (w.status === 'sent') return '<span class="ok">👋 Welcome sent ✓ ' + esc(day(w.sentAt || w.at)) + '</span>' + (w.how ? ' <span class="no">(' + esc(w.how) + ')</span>' : '') + (w.via ? ' <span class="no">· ' + esc(w.via) + '</span>' : '');
  if (w.status === 'held' || w.status === 'sending') return '<span class="wait">👋 Welcome waiting to go</span> <span class="no">(quiet hours / weekend)</span>';
  return '<span class="no">👋 Welcome not sent' + (w.status === 'skipped' ? ' (data-entry mode or blocked)' : w.status === 'failed' ? ' (it did not go)' : '') + '</span>';
}
function html(j, c){
  var h = '<b class="h">👋 GrayCo welcome</b><div>' + welLine(j.welcome) + '</div>';
  var held = arr(j.items).filter(function(i){ return i.status === 'held'; })[0];
  if (held) h += '<div class="wait" style="font-weight:400">⏰ ' + esc(held.label) + ' goes ' + esc(day(held.releaseAt)) + '</div>';
  if (j.hint) h += '<div class="hint" data-gcwel-hint>⚠ New-project text not sent — set customer type' + (j.hint.job ? ' (' + esc(j.hint.job) + ')' : '') + '. Homeowner / insurance customers get “Your new project … is in your portal”; GCs, property managers and businesses do not.' +
    (j.canSend ? '<br><button type="button" data-gcwel="newproj" data-pid="' + esc(j.hint.pid) + '">🆕 Send new-project text</button>' : '') + '</div>';
  arr(j.appts).filter(function(a){ return a.status === 'set'; }).forEach(function(a){
    h += '<div class="ap">📅 ' + esc(a.when) + (a.confirmedAt ? ' · <span class="ok">✓ Confirmed</span>' : '') + (a.reply ? ' · <span class="rep">⚠ Customer replied: “' + esc(a.reply.text) + '”</span>' : '') + (a.reminderAt ? ' · ⏰ reminder sent' : '') + '</div>';
  });
  if (j.canSend) h += '<div><button type="button" class="g" data-gcwel="welcome">' + (j.welcome && j.welcome.status === 'sent' ? '👋 Resend welcome' : '👋 Send welcome') + '</button></div>';
  if (j.canSet) h += '<div style="margin-top:6px"><label><input type="checkbox" data-gcwel-set' + (j.settings && j.settings.newProjText !== false ? ' checked' : '') + '> 🆕 “New project” text for repeat homeowner / insurance customers (admin setting)</label></div>';
  var log = arr(j.log).slice(-5).reverse();
  if (log.length) h += '<div class="log">' + log.map(function(x){ return esc(day(x.at)) + ' — ' + esc(x.what); }).join('<br>') + '</div>';
  h += '<div class="msg" data-gcwel-msg role="status"></div>';
  return h;
}
function paint(box, c){
  var q = 'wel=1&cust=' + encodeURIComponent(s(c.id)) + '&phone=' + encodeURIComponent(s(c.phone)) + '&email=' + encodeURIComponent(s(c.email));
  return api('GET', q).then(function(j){
    if (!j || j.ok === false) { box.innerHTML = '<b class="h">👋 GrayCo welcome</b><div class="no">' + esc((j && j.error) || 'Could not load it just now.') + '</div>'; return; }
    box.innerHTML = html(j, c); box.__j = j;
  });
}
function wire(box, c){
  box.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest && ev.target.closest('[data-gcwel]'); if (!b) return;
    var m = box.querySelector('[data-gcwel-msg]'), kind = b.getAttribute('data-gcwel');
    b.disabled = true; if (m) { m.className = 'msg'; m.textContent = 'Sending…'; }
    api('POST', 'wel=1', { op: 'send', kind: kind, custId: s(c.id), pid: s(b.getAttribute('data-pid')) }).then(function(r){
      var good = !!(r && r.ok);
      return paint(box, c).then(function(){
        var m2 = box.querySelector('[data-gcwel-msg]'); if (!m2) return;
        m2.className = 'msg ' + (good ? 'good' : 'bad');
        m2.textContent = good ? '✓ ' + (kind === 'newproj' ? 'New-project text' : 'Welcome') + ' sent' + (r.text === 'sent' && r.email === 'sent' ? ' (text + e-mail)' : r.text === 'sent' ? ' (text)' : ' (e-mail)') + (r.held ? ' — the text goes at 7:00 AM (quiet hours)' : '') + (r.why ? ' · ' + r.why : '') : '✗ ' + s((r && r.error) || 'Not sent.');
      });
    });
  });
  box.addEventListener('change', function(ev){
    var cb = ev.target && ev.target.closest && ev.target.closest('[data-gcwel-set]'); if (!cb) return;
    api('POST', 'wel=1', { op: 'setting', newProjText: !!cb.checked }).then(function(r){ var m = box.querySelector('[data-gcwel-msg]'); if (m) { m.className = 'msg ' + (r && r.ok ? 'good' : 'bad'); m.textContent = r && r.ok ? '✓ Saved — “new project” text ' + (cb.checked ? 'on' : 'off') : '✗ ' + s((r && r.error) || 'Not saved.'); } });
  });
}
function decorate(idOrName){
  var c = findCust(idOrName); if (!c || c._pseudo) return;
  var cards = D.querySelectorAll('.gcd1-card[data-sec="top"]'); var cd = cards[cards.length - 1]; if (!cd) return;
  if (cd.querySelector('[data-gcwel-box]')) return;
  css();
  var box = D.createElement('div'); box.className = 'gcwel'; box.setAttribute('data-gcwel-box', s(c.id));
  box.innerHTML = '<b class="h">👋 GrayCo welcome</b><div class="no">Loading…</div>';
  cd.appendChild(box); wire(box, c); paint(box, c);
}
function hook(){
  var o = W._gcCustomer360; if (typeof o !== 'function' || o.__gcwel) return !!o;
  var f = function(idOrName){ var r = o.apply(this, arguments); Promise.resolve(r).then(function(){ try { decorate(idOrName); } catch (e) {} }); return r; };
  f.__gcwel = true; W._gcCustomer360 = f; return true;
}
if (!hook()) D.addEventListener('DOMContentLoaded', hook);
W._gcWelcome = { decorate: decorate, paint: paint, hook: hook };
try { console.log('[GC] 👋 Customer welcome card (patch WELCOME): _gcWelcome'); } catch (e) {}
})();
</script>
