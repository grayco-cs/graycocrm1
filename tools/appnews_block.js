/* __GC_PATCH_APPNEWS__ — 📣 News & offers (owner 12/22: offers, discounts and news go "to their apps. No texts or emails"). ⚙ Admin → 📣 News &
   offers: an admin writes a title and a message; it shows on every customer's portal home and pops up on the phones of customers who added the
   portal to their phone and turned notifications on. app-news.js / _lib/appnews.js; tools/patch_APPNEWS.py; word for word here. */
(function(){
'use strict';
if (window._gcAppNews) return;
var W = window, D = document, FN = '/.netlify/functions/app-news';
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function call(body){ return W.fetch(FN, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' }).then(function(r){ return r.json().catch(function(){ return { ok: false }; }); }, function(){ return { ok: false, error: 'Could not reach the server.' }; }); }
var IN = 'width:100%;box-sizing:border-box;padding:10px;border:1px solid #cbd5e1;border-radius:8px;font:15px Inter,Arial,sans-serif;margin:4px 0 10px';
function when(v){ var t = new Date(v); return isNaN(t) ? '' : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
function draw(box, o, say){
  var n = o.phones, id = 'n' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  box.innerHTML = '<div data-an="1" style="max-width:560px;font:14px/1.45 Inter,Arial,sans-serif;color:#1f2937">'
    + '<p style="margin:0 0 10px">Shows on every customer’s portal and pops up on phones that have the portal app. <b>Never a text or an e-mail.</b></p>'
    + '<label style="font-weight:700">Title<input data-an-t maxlength="80" placeholder="Spring roof check special" style="' + IN + '"></label>'
    + '<label style="font-weight:700">Message<textarea data-an-m rows="4" maxlength="1000" placeholder="What is the offer or news?" style="' + IN + '"></textarea></label>'
    + '<button type="button" data-an-go style="padding:11px 16px;border:0;border-radius:10px;background:#16a34a;color:#fff;font:800 14px Inter,Arial,sans-serif;cursor:pointer">Send to the portal app</button>'
    + '<div data-an-say role="status" style="margin:8px 0;color:#4b5563">' + esc(say || (typeof n === 'number' ? n + (n === 1 ? ' phone has' : ' phones have') + ' notifications on right now.' : '')) + '</div>'
    + (o.list || []).map(function(x){ return '<div style="border-top:1px solid #e5e7eb;padding:8px 0;display:flex;gap:8px"><div style="flex:1;min-width:0"><b>' + esc(x.title) + '</b> <span style="color:#4b5563">' + esc(when(x.at)) + ' · ' + (x.status === 'sent' ? 'sent to ' + (+x.phones || 0) + (x.phones === 1 ? ' phone' : ' phones') : 'on the portal; phone notification waiting') + '</span><div style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(x.text) + '</div></div><button type="button" data-an-x="' + esc(x.id) + '" style="flex:none;align-self:flex-start;padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#1f2937;cursor:pointer">Take down</button></div>'; }).join('') + '</div>';
  var q = function(x){ return box.querySelector(x); }, go = q('[data-an-go]'), sayEl = q('[data-an-say]'), armed = false;
  function reset(){ armed = false; go.textContent = 'Send to the portal app'; }
  q('[data-an-t]').addEventListener('input', reset); q('[data-an-m]').addEventListener('input', reset);
  go.addEventListener('click', function(){
    var t = s(q('[data-an-t]').value), m = s(q('[data-an-m]').value); if (!t || !m) { sayEl.textContent = 'Write a title and a message first.'; return; }
    if (!armed) { armed = true; go.textContent = 'Yes, send it to customers'; sayEl.textContent = 'Every customer with a portal will see this. Tap again to send.'; return; }
    go.disabled = true; sayEl.textContent = 'Sending…';
    call({ op: 'send', id: id, title: t, text: m }).then(function(r){ if (!r.ok) { go.disabled = false; reset(); sayEl.textContent = r.error || 'Not sent. Try again.'; return; }
      draw(box, r, r.held ? 'It is on every portal. The phone notification waits (' + r.held + ') and goes by itself.' : 'Sent to ' + (r.sent || 0) + (r.sent === 1 ? ' phone' : ' phones') + ' and on every portal.'); });
  });
  box.querySelectorAll('[data-an-x]').forEach(function(b){ b.addEventListener('click', function(){ b.disabled = true; call({ op: 'archive', id: b.getAttribute('data-an-x') }).then(function(r){ if (r.ok) draw(box, r, 'Taken off the portals.'); else { b.disabled = false; sayEl.textContent = r.error || 'Not saved.'; } }); }); });
}
function render(box){
  if (!isAdmin()) { box.innerHTML = '<p style="color:#4b5563">Only an admin sends news to customers.</p>'; return; }
  box.innerHTML = '<p style="color:#4b5563">Loading…</p>';
  call().then(function(o){ if (o.ok) draw(box, o); else box.innerHTML = '<p style="color:#b91c1c">' + esc(o.error || 'Could not load.') + '</p>'; });
}
W._gcAppNews = { render: render };
(function add(n){ if (typeof W._gcAdmAddSection === 'function') { W._gcAdmAddSection({ id: 'appnews', after: 'texts', ic: '📣', t: 'News & offers', d: 'Offers, discounts and news to customers’ portal app. Never a text or an e-mail', render: render, count: function(){ return ''; } }); return; } if (n < 60) setTimeout(function(){ add(n + 1); }, 500); })(0);
})();
