/* apology-crm.js — patch PLANDLHOT (owner 12/14): the 🙏 "Resend invites — apology" card on the CRM's ✅ Approvals (overlay list, or the
   left-menu Approvals tab), for Admins / Owners — the same list and the same Send as the bid site's card (subportal.js 'apology-invites',
   _lib/apology.js). The server decides who may see it (anyone else → 403 → no card). Nothing is sent until Send / Retry failed is pressed:
   each person once per job, never staff or customers, texts wait for 7 AM, STOP list skipped; a failed send can be retried.
   One call when Approvals opens (kept 60 s); no timer. Console: _gcApology.state() */
(function(W, D){
'use strict';
if (W._gcApology) return;
var S = { data: null, at: 0, busy: false, denied: false, open: false }, card = null, loading = null;
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} }
function call(body){
  var tok = ''; try { tok = (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) {}
  return W.fetch('/.netlify/functions/subportal', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) { var e = new Error(j.error || ('failed (' + r.status + ')')); e.status = r.status; throw e; } return j; }); });
}
function load(force){
  if (S.denied) return Promise.resolve(null);
  if (!force && S.data && Date.now() - S.at < 60000) return Promise.resolve(S.data);
  if (loading) return loading;
  loading = call({ action: 'apology-invites', op: 'list' }).then(function(d){ S.data = d; S.at = Date.now(); loading = null; return d; },
    function(e){ loading = null; if (e && (e.status === 401 || e.status === 403)) S.denied = true; return null; });
  return loading;
}
function html(d){
  if (d.deleted) return '<div data-apology-gone="1" role="status" style="font-size:14px;color:#475569">Deleted. <button type="button" data-apology-undo="1" style="background:none;border:0;padding:8px 6px;color:#92400E;font:700 14px inherit;text-decoration:underline;cursor:pointer">Undo</button>' + (S.err ? '<span role="alert" style="color:#B91C1C">' + esc(S.err) + '</span>' : '') + '</div>';
  var jobs = (d.jobs || []).map(function(j){ return esc(j.job) + ' (' + j.waiting + ')'; }).join(' · ');
  return '<button type="button" data-apology-x="1" aria-label="Delete this notice" title="Delete this notice" style="position:absolute;top:4px;right:4px;width:44px;height:44px;border:0;background:none;font-size:20px;color:#78350F;cursor:pointer">✕</button>'
    + '<div style="font-weight:800;font-size:15px;margin:0 40px 4px 0">🙏 Resend invites — apology</div>'
    + (S.err ? '<div role="alert" data-apology-err="1" style="font-size:14px;color:#B91C1C;margin-bottom:6px">' + esc(S.err) + '</div>' : '')
    + '<div style="font-size:13px;color:#78350F;margin-bottom:8px">' + d.waiting + ' people invited in the last ' + d.days + ' days still get it' + (jobs ? ' — ' + jobs : '') + '. Never to staff or customers; texts wait for 7 AM; each person once per job.' + (d.failed ? ' <b>' + d.failed + ' did not go — retry below.</b>' : '') + '</div>'
    + '<div data-apology-preview="1" style="font-size:13px;background:#fff;border:1px solid #FCD34D;border-radius:8px;padding:10px;white-space:pre-wrap;margin-bottom:8px">' + esc(d.preview) + '</div>'
    + (S.open ? '<div data-apology-list="1" style="font-size:12px;max-height:200px;overflow:auto;margin-bottom:8px">' + (d.people || []).map(function(p){ return '<div>' + (p.sent ? '✓ ' : p.failed ? '✕ ' : '• ') + esc(p.company || p.email) + ' — ' + esc(p.job) + '</div>'; }).join('') + '</div>' : '')
    + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
    + (d.waiting ? '<button type="button" data-apology-send="1" style="padding:8px 14px;border-radius:8px;border:none;background:#B45309;color:#fff;font-weight:700;cursor:pointer"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'Sending…' : 'Send to ' + d.waiting) + '</button>' : '')
    + (d.failed ? '<button type="button" data-apology-retry="1" style="padding:8px 14px;border-radius:8px;border:1px solid #B45309;background:#fff;color:#B45309;font-weight:700;cursor:pointer"' + (S.busy ? ' disabled' : '') + '>Retry failed (' + d.failed + ')</button>' : '')
    + '<button type="button" data-apology-who="1" style="padding:8px 14px;border-radius:8px;border:1px solid #CBD5E1;background:#fff;font-weight:600;cursor:pointer">' + (S.open ? 'Hide list' : 'Who gets it') + '</button>'
    + '<button type="button" data-apology-del="1" style="padding:8px 14px;border-radius:8px;border:1px solid #CBD5E1;background:#fff;font-weight:600;cursor:pointer">Delete this notice</button></div>';
}
function paint(){
  var d = S.data;
  if (!d || !d.ok || (d.deleted ? !S.gone : (!d.waiting && !d.failed))) { if (card && card.parentNode) card.parentNode.removeChild(card); return; }
  if (!card) { card = D.createElement('div'); card.setAttribute('data-apology', '1'); card.setAttribute('data-gc-keep', '1');
    card.style.cssText = 'position:relative;border:2px solid #F59E0B;background:#FFFBEB;border-radius:12px;padding:14px;margin:0 0 12px;font-family:inherit';
    card.addEventListener('click', onClick); }
  card.innerHTML = html(d);
  var list = D.querySelector('#_gcApprOv ._apList'), apx = D.getElementById('gc-apx-mount');
  if (list) { if (card.parentNode !== list || list.firstElementChild !== card) list.insertBefore(card, list.firstChild); }
  else if (apx && apx.parentNode) { if (card.parentNode !== apx.parentNode || apx.previousSibling !== card) apx.parentNode.insertBefore(card, apx); }
}
function send(op){
  S.busy = true; paint();
  call({ action: 'apology-invites', op: op }).then(function(r){ toast('🙏 Sent ' + r.sent + ' · waiting for 7 AM ' + r.queued + (r.skipped ? ' · portal only ' + r.skipped : '') + (r.failed ? ' · did not go ' + r.failed : '')); },
    function(e){ toast((e && e.message) || 'Not sent'); })
    .then(function(){ S.busy = false; return load(true); }).then(paint);
}
/* patch BIDINBOX (owner 12/28): ✕ / Delete this notice — gone at once, for every Admin and for good (the server keeps who and when); Undo for some seconds */
function del(on){
  if (S.busy) return; S.busy = true; S.err = ''; var was = S.data;
  if (on) { S.data = { ok: true, deleted: true }; S.gone = true; } paint();
  call({ action: 'apology-invites', op: on ? 'delete' : 'undo' }).then(function(d){ S.busy = false; S.data = d; S.at = Date.now(); S.gone = on; paint(); if (on) setTimeout(function(){ S.gone = false; paint(); }, 9000); },
    function(){ S.busy = false; S.data = was; S.gone = !on; S.err = on ? 'Not deleted: it could not be saved. Tap again when you have signal.' : ' Could not bring it back. Tap again.'; paint(); });
}
function onClick(ev){
  var t = ev.target;
  if (t.closest('[data-apology-x],[data-apology-del]')) { del(true); return; }
  if (t.closest('[data-apology-undo]')) { del(false); return; }
  if (t.closest('[data-apology-send]')) { send('send'); return; }
  if (t.closest('[data-apology-retry]')) { send('retry'); return; }
  if (t.closest('[data-apology-who]')) { S.open = !S.open; paint(); }
}
var shown = false;
function check(){
  var on = !!(D.querySelector('#_gcApprOv ._apList') || D.getElementById('gc-apx-mount'));
  if (!on && card && card.parentNode) card.parentNode.removeChild(card);   /* owner 12/21 "this is on every page": it lives on Approvals only */
  if (on && (!shown || (card && !card.isConnected))) load().then(paint);
  shown = on;
}
function start(){ try { new MutationObserver(function(){ try { check(); } catch (e) {} }).observe(D.body, { childList: true, subtree: true }); } catch (e) {} check(); }
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
W._gcApology = { state: function(){ return S; }, load: load, paint: paint };
})(window, document);
