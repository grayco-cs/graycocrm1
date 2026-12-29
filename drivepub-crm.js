/* drivepub-crm.js — patch DLFIX-DRIVE (owner 12/16: "the google drive links we get should be sent to admin to make public or for everyone to
   view; if we send them in, that should be a notification admin or office gets"). The CRM's ✅ Approvals (overlay list, or the left-menu
   Approvals tab) shows "🔗 Make these Google Drive links viewable by anyone" for the admin and office roles (the server decides: anyone else
   → 403 → nothing shown): each waiting link with its job / bid, the file name, 📂 Open in Drive (the link itself — staff screen only), the
   steps, and ✅ Done. ✅ Done checks the link again without a Google sign-in (bid-hub op drivepub → _lib/drivepublic.js): opens for anyone →
   "public ✓" and it leaves the list; still private → it stays, "still private — anyone-with-link not set yet". The same items are also plain
   ✅ Approvals cards (🔔) — Approve there does the same check. Nothing changes Drive sharing; no text, no e-mail. One call when Approvals
   opens (kept 60 s); no timer. Console: _gcDrivePub.state() */
(function(W, D){
'use strict';
if (W._gcDrivePub) return;
var S = { data: null, at: 0, busy: '', denied: false, said: {} }, card = null, loading = null;
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function safe(u){ return /^https:\/\/(drive|docs)\.google\.com\//i.test(String(u || '')) ? String(u) : ''; }
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} }
function call(body){
  var tok = ''; try { tok = (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) {}
  return W.fetch('/.netlify/functions/bid-hub', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) { var e = new Error(j.error || ('failed (' + r.status + ')')); e.status = r.status; throw e; } return j; }); });
}
function load(force){
  if (S.denied) return Promise.resolve(null);
  if (!force && S.data && Date.now() - S.at < 60000) return Promise.resolve(S.data);
  if (loading) return loading;
  loading = call({ op: 'drivepub' }).then(function(d){ S.data = d; S.at = Date.now(); loading = null; return d; },
    function(e){ loading = null; if (e && (e.status === 401 || e.status === 403)) S.denied = true; return null; });
  return loading;
}
function html(d){
  var items = d.waiting || [];
  return '<div style="font-weight:800;font-size:15px;margin-bottom:4px">🔗 Make these Google Drive links viewable by anyone (' + items.length + ')</div>'
    + '<div style="font-size:13px;color:#334155;margin-bottom:8px">' + esc(d.steps || '') + '</div>'
    + items.map(function(x){ var u = safe(x.url), said = S.said[x.key];
      return '<div data-drivepub="' + esc(x.key) + '" style="background:#fff;border:1px solid #BFDBFE;border-radius:8px;padding:10px;margin-bottom:8px">'
        + '<div style="font-weight:700">' + esc(x.where || 'Bid job') + '</div><div style="font-size:13px;margin:2px 0 8px">' + esc(x.file || 'Google Drive link') + '</div>'
        + (said ? '<div data-drivepub-said="1" style="font-size:13px;color:#B45309;font-weight:700;margin-bottom:6px">' + esc(said) + '</div>' : '')
        + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
        + (u ? '<a data-drivepub-open="1" href="' + esc(u) + '" target="_blank" rel="noopener" style="padding:8px 14px;border-radius:8px;border:1px solid #1D4ED8;color:#1D4ED8;font-weight:700;text-decoration:none">📂 Open in Drive</a>' : '')
        + '<button type="button" data-drivepub-done="' + esc(x.key) + '" style="padding:8px 14px;border-radius:8px;border:none;background:#15803D;color:#fff;font-weight:700;cursor:pointer"' + (S.busy === x.key ? ' disabled' : '') + '>' + (S.busy === x.key ? 'Checking…' : '✅ Done') + '</button>'
        + '</div></div>'; }).join('');
}
function paint(){
  var d = S.data;
  if (!d || !d.ok || !(d.waiting || []).length) { if (card && card.parentNode) card.parentNode.removeChild(card); return; }
  if (!card) { card = D.createElement('div'); card.setAttribute('data-drivepub-card', '1'); card.setAttribute('data-gc-keep', '1');
    card.style.cssText = 'border:2px solid #3B82F6;background:#EFF6FF;border-radius:12px;padding:14px;margin:0 0 12px;font-family:inherit';
    card.addEventListener('click', onClick); }
  card.innerHTML = html(d);
  var list = D.querySelector('#_gcApprOv ._apList'), apx = D.getElementById('gc-apx-mount');
  if (list) { if (card.parentNode !== list || list.firstElementChild !== card) list.insertBefore(card, list.firstChild); }
  else if (apx && apx.parentNode) { if (card.parentNode !== apx.parentNode || apx.previousSibling !== card) apx.parentNode.insertBefore(card, apx); }
}
function done(key){
  S.busy = key; paint();
  call({ op: 'drivepub', done: key }).then(function(r){
    if (r.public) { toast('🔗 public ✓'); delete S.said[key]; } else S.said[key] = r.said || 'still private — anyone-with-link not set yet';
    S.data = Object.assign({}, S.data, { waiting: r.waiting || [] }); S.at = Date.now();
  }, function(e){ S.said[key] = (e && e.message) || 'Not checked — try again'; }).then(function(){ S.busy = ''; paint(); });
}
function onClick(ev){ var b = ev.target.closest('[data-drivepub-done]'); if (b) done(b.getAttribute('data-drivepub-done')); }
var shown = false;
function check(){
  var on = !!(D.querySelector('#_gcApprOv ._apList') || D.getElementById('gc-apx-mount'));
  if (on && (!shown || (card && !card.isConnected))) load().then(paint);
  shown = on;
}
/* patch STAYBEHIND (owner 12/29, the box on Projects: "shouldnt be on every page"): off Approvals the box is not shown. A style rule, so it is
   gone in the same moment as the page */
function css(){ var c = D.createElement('style'); c.id = 'gc-drivepub-css'; c.textContent = '.gc-main-in:not(:has(> #gc-apx-mount)) > [data-drivepub-card]{display:none!important}'; (D.head || D.documentElement).appendChild(c); }
function start(){ css(); try { new MutationObserver(function(){ try { check(); } catch (e) {} }).observe(D.body, { childList: true, subtree: true }); } catch (e) {} check(); }
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
W._gcDrivePub = { state: function(){ return S; }, load: load, paint: paint };
})(window, document);
