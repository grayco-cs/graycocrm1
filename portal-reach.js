/* patch ESTSEND (owner 12/18): "they can mark they want texts and emails on portal when they first get in instead of only portal".
   📲 "How should we keep you updated?" on Home while the customer has no choice saved (one portal request when Home first shows,
   action 'reach' op 'state' — never their number or address). ☐ Text me too · ☐ E-mail me too (only the ways the job has on file) →
   Save, or "Portal only is fine" (the default, saved so it is not asked again). The SAME setting staff see on the job
   (📣 How they want to hear from us). A staff preview shows it but never saves. No timers. Never on the sub portal. EN / ES here; the other languages: portal-i18n.js. */
(function(){
'use strict';
if (window.__GC_PREACH__) return; window.__GC_PREACH__ = true;
var FN = '/.netlify/functions/portal', st = {}, gone = {}, card = null, painted = '';
var L = {
  en: { t: '📲 How should we keep you updated?', p: 'Everything is always here in your portal. Want a text or an e-mail too when something needs you — like an estimate to review and sign?',
    text: 'Text me too', email: 'E-mail me too', save: 'Save', portal: 'Portal only is fine', saved: 'Saved — thank you!', err: 'Not saved — please try again.' },
  es: { t: '📲 ¿Cómo le avisamos?', p: 'Todo está siempre aquí en su portal. ¿Quiere también un mensaje de texto o un correo cuando algo lo necesite, como un presupuesto para revisar y firmar?',
    text: 'Enviarme textos también', email: 'Enviarme correos también', save: 'Guardar', portal: 'Solo el portal está bien', saved: '¡Guardado, gracias!', err: 'No se guardó; inténtelo de nuevo.' }
};
function M(){ try { return window.GCPortalMain && window.GCPortalMain.cur(); } catch (e) { return null; } }
function homeShown(){ var t = document.getElementById('tabs'); if (!t || t.hidden) return false; var b = document.querySelector('nav.tabs button[data-tab="home"]'); return !b || b.getAttribute('aria-selected') === 'true'; }
function api(m, body){
  var hd = { 'Content-Type': 'application/json' }; if (m.session) hd['x-portal-session'] = m.session; else hd['x-portal-token'] = m.token || '';
  return fetch(FN, { method: 'POST', headers: hd, body: JSON.stringify(Object.assign({ action: 'reach', projectId: m.pid || undefined }, m.preview ? { preview: true } : {}, body)), cache: 'no-store', credentials: 'omit' })
    .then(function(r){ return r.json().catch(function(){ return {}; }); });
}
function remove(){ if (card && card.parentNode) card.parentNode.removeChild(card); card = null; painted = ''; }
function el(tag, attrs, kids){
  var e = document.createElement(tag);
  Object.keys(attrs || {}).forEach(function(k){ var v = attrs[k]; if (v == null || v === false) return; if (k === 'text') e.textContent = v; else if (k === 'on') Object.keys(v).forEach(function(n){ e.addEventListener(n, v[n]); }); else e.setAttribute(k, v === true ? '' : String(v)); });
  (kids || []).forEach(function(c){ if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
  return e;
}
function build(m, s0){
  var W = L[m.lang === 'es' ? 'es' : 'en'], key = m.pid || 'x';
  var box = function(id, label){ return el('label', { class: 'pr-ck', style: 'display:flex;align-items:center;gap:10px;min-height:44px;font-size:15px;cursor:pointer' }, [el('input', { type: 'checkbox', 'data-pr': id, style: 'width:22px;height:22px' }), label]); };
  var msg = el('p', { class: 'pr-msg', 'aria-live': 'polite', style: 'margin:0;font-size:14px;color:var(--mute,#55626F)' });
  var save = function(ch){
    if (m.preview) { msg.textContent = 'Preview — nothing is saved.'; return; }
    var bs = c.querySelectorAll('button'); Array.prototype.forEach.call(bs, function(b){ b.disabled = true; });
    api(m, { op: 'save', ch: ch }).then(function(j){
      if (j && j.ok) { msg.textContent = W.saved; st[key] = { set: true, ch: j.ch }; setTimeout(function(){ gone[key] = 1; remove(); }, 1500); }   /* a one-off fade after the tap (no cloud call) */
      else { msg.textContent = (j && j.error) || W.err; Array.prototype.forEach.call(bs, function(b){ b.disabled = false; }); }
    }, function(){ msg.textContent = W.err; Array.prototype.forEach.call(bs, function(b){ b.disabled = false; }); });
  };
  var picks = function(){ return Array.prototype.filter.call(c.querySelectorAll('input[data-pr]'), function(i){ return i.checked; }).map(function(i){ return i.getAttribute('data-pr'); }); };
  var c = el('section', { class: 'card', id: 'gcReach', 'aria-label': W.t, style: 'border-top:4px solid var(--gold,#D4A017)' }, [
    el('h2', { text: W.t, style: 'font-size:17px' }), el('p', { text: W.p, style: 'margin:0;font-size:15px;line-height:1.45' }),
    s0.canText ? box('text', W.text) : null, s0.canEmail ? box('email', W.email) : null,
    el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, [
      el('button', { type: 'button', class: 'btn gold', id: 'gcReachSave', text: W.save, on: { click: function(){ save(picks()); } } }),
      el('button', { type: 'button', class: 'btn', id: 'gcReachPortal', text: W.portal, on: { click: function(){ save([]); } } })]),
    msg]);
  return c;
}
function place(){
  var main = document.getElementById('main'); if (!main || !card) return;
  var host = main.querySelector('.col-r') || main, wel = document.getElementById('gcWelcome');
  if (wel && wel.parentNode === host) { if (wel.nextElementSibling !== card) host.insertBefore(card, wel.nextElementSibling); return; }
  var first = host.firstElementChild; while (first && first.classList && first.classList.contains('jobbar')) first = first.nextElementSibling;
  if (first !== card) host.insertBefore(card, first || null);
}
function tick(){
  if (window.GCPartner) { remove(); return; }
  var m = M(); if (!m || !m.shown || !homeShown() || !(m.token || m.session)) { if (card && card.parentNode) card.parentNode.removeChild(card); return; }
  var key = m.pid || 'x';
  if (!(key in st)) { st[key] = null; api(m, { op: 'state' }).then(function(j){ st[key] = j && j.ok ? j : { set: true }; tick(); }, function(){ st[key] = { set: true }; }); return; }
  var s0 = st[key];
  if (!s0 || s0.set || gone[key] || (!s0.canText && !s0.canEmail)) { remove(); return; }
  var sig = [key, m.lang, s0.canText, s0.canEmail].join('|');
  if (!card || sig !== painted) { var c = build(m, s0); if (card && card.parentNode) card.parentNode.replaceChild(c, card); card = c; painted = sig; }
  place();
}
try {
  var mainEl = document.getElementById('main'); if (mainEl) new MutationObserver(function(){ tick(); }).observe(mainEl, { childList: true, subtree: true });
  var tb = document.getElementById('tabs'); if (tb) new MutationObserver(function(){ tick(); }).observe(tb, { attributes: true, subtree: true, attributeFilter: ['hidden', 'aria-selected'] });
} catch (e) {}
tick();
window._gcPortalReach = { refresh: tick, words: L };
})();
