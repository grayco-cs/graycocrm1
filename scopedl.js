/* scopedl.js — patch PLANTAKEOFF (owner 12/15: "Subs can also download any scope we have made").
   On a bid job's page in the bid site (bids.grayco-cs.com), a "⬇ Scopes" button next to "⬇ All plans": it asks the server for this sub's
   scope pack (subportal.js action 'scope-pack' — only what their own job view already shows: the job scope, their trades' scopes, the
   scope documents; never a bid form, a staff-only file or a price) and lists:
     · the scopes as PDF — all in one, and one per trade
     · the original scope files (each opened through 'file-url', which checks it again)
   Nothing is fetched until the button is tapped; no timers; no pop-ups (alert / confirm / prompt). The page's own calls are only read
   (the job it is showing), never changed. */
(function(W, D){
'use strict';
if (W.__gcScopeDl) return; W.__gcScopeDl = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function tok(){ try { var j = JSON.parse(localStorage.getItem('gc_auth_v1') || 'null'); return (j && j.access_token) || ''; } catch (e) { return ''; } }
function es(){ try { return localStorage.getItem('gc_lang') === 'es'; } catch (e) { return false; } }
var T = es() ? { btn: '⬇ Alcances', all: 'Todos los alcances (PDF)', one: 'Alcance', files: 'Archivos originales', none: 'Este trabajo no tiene alcances todavía.', err: 'No se pudieron cargar los alcances. Intente otra vez.', load: 'Cargando…', close: 'Cerrar' }
  : { btn: '⬇ Scopes', all: 'All scopes (PDF)', one: 'Scope', files: 'Original scope files', none: 'No scopes on this job yet.', err: 'The scopes could not be loaded. Try again.', load: 'Loading…', close: 'Close' };
var nativeFetch = W.fetch, JOB = '';
function api(body, retried){
  return nativeFetch.call(W, '/.netlify/functions/subportal', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok() }, body: JSON.stringify(body) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){
      if (r.status === 401 && !retried && W.__gcBidsApi) return W.__gcBidsApi('me').catch(function(){}).then(function(){ return api(body, true); });
      if (!r.ok || j.error) throw new Error(j.error || ('status ' + r.status)); return j; }); });
}
/* read (never change) the page's own calls: which job it is showing */
if (typeof nativeFetch === 'function') W.fetch = function(u, o){
  try { var url = typeof u === 'string' ? u : (u && u.url) || '';
    if (url.indexOf('/.netlify/functions/subportal') > -1 && o && typeof o.body === 'string') {
      var b = JSON.parse(o.body), id = '';
      if (b && b.jobId && /^(takeoffs|plans-zip|bid-perm|shared-model3d|file-url)$/.test(s(b.action))) id = s(b.jobId);
      else if (b && b.action === 'load' && Array.isArray(b.keys)) b.keys.forEach(function(k){ var m = /^plans:(.+)$/.exec(s(k)); if (m) id = m[1]; });
      if (id && id !== JOB) { JOB = id; place(); }
    } } catch (e) {}
  return nativeFetch.apply(this, arguments);
};
function b64bytes(b){ var bin = atob(b), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
function save(name, bytes){ var url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), a = D.createElement('a'); a.href = url; a.download = name; D.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(url); }, 1500); }
function el(tag, css, txt){ var e = D.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; }
var BTN = 'border:1px solid #CBD5E1;background:#fff;color:#0F172A;border-radius:8px;padding:8px 12px;min-height:40px;font:600 14px Inter,system-ui,sans-serif;cursor:pointer;margin:4px 6px 4px 0';
function open(btn){
  var old = D.getElementById('gc-scopedl'); if (old) { old.remove(); return; }
  var box = el('div', 'border:1px solid #E2E8F0;border-radius:10px;padding:10px;margin:8px 0;background:#F8FAFC;font:14px Inter,system-ui,sans-serif;color:#0F172A;max-width:640px'); box.id = 'gc-scopedl'; box.setAttribute('data-scopedl', '1');
  box.appendChild(el('div', 'color:#64748B', T.load)); btn.insertAdjacentElement('afterend', box);
  var job = JOB;
  api({ action: 'scope-pack', jobId: job }).then(function(p){
    box.innerHTML = '';
    if (!p.pdfs.length && !p.docs.length && !p.trades.some(function(x){ return x.files.length; })) { box.appendChild(el('div', 'color:#64748B', T.none)); return; }
    p.pdfs.forEach(function(x){ var b = el('button', BTN, x.label === 'all' ? '📄 ' + T.all : '📄 ' + T.one + ': ' + x.label); b.type = 'button'; b.setAttribute('data-scopedl-pdf', x.label); b.onclick = function(){ save(x.name, b64bytes(x.pdf)); }; box.appendChild(b); });
    var files = p.docs.concat([].concat.apply([], p.trades.map(function(x){ return x.files; })));
    if (files.length) {
      box.appendChild(el('div', 'font-weight:700;margin:8px 0 2px', T.files));
      files.forEach(function(f){ var b = el('button', BTN, '📎 ' + f.name); b.type = 'button'; b.setAttribute('data-scopedl-file', f.fileRef);
        b.onclick = function(){ var w = null; try { w = W.open('', '_blank'); } catch (e) { w = null; }
          api({ action: 'file-url', jobId: job, fileRef: f.fileRef }).then(function(r){ var u = r.file.downloadUrl || r.file.url; if (w) w.location.href = u; else location.href = u; }, function(){ if (w) try { w.close(); } catch (e) {} b.textContent = '⚠ ' + f.name; }); };
        box.appendChild(b); });
    }
  }, function(){ box.innerHTML = ''; box.appendChild(el('div', 'color:#B91C1C;font-weight:600', T.err)); });
}
/* patch NIGHTPORTAL: [data-zip] is drawn only for 2+ plan files and [data-noplans-line] only for staff — a sub on a job with ONE plan file or
   only Drive links never got ⬇ Scopes. Then the button goes right under the job's plans section (the section holding the first plan / link). */
function fallbackHost(){
  var a = D.querySelector('[data-plan-dl]') || D.querySelector('[data-planlink]'); if (!a) return null;
  var e = a;
  while (e.parentElement && e.parentElement !== D.body) {
    var p = e.parentElement;
    if (p.querySelector('[data-bid-form], [data-bidding-closed], [data-mq-send]') && !e.querySelector('[data-bid-form], [data-bidding-closed], [data-mq-send]')) return e;
    e = p;
  }
  return null;
}
function place(){
  if (!JOB) return;
  var host = D.querySelector('[data-zip]') || D.querySelector('[data-noplans-line]') || fallbackHost(); if (!host) return;
  var have = D.querySelector('[data-scopedl-btn]'); if (have && have.getAttribute('data-scopedl-btn') === JOB && have.isConnected) return;
  if (have) have.remove(); var box = D.getElementById('gc-scopedl'); if (box) box.remove();
  var b = el('button', BTN, T.btn); b.type = 'button'; b.setAttribute('data-scopedl-btn', JOB); b.onclick = function(){ open(b); };
  host.insertAdjacentElement('afterend', b);
}
function boot(){ try { new MutationObserver(function(){ if (JOB) place(); }).observe(D.body, { childList: true, subtree: true }); } catch (e) {} }
if (D.body) boot(); else D.addEventListener('DOMContentLoaded', boot);
W.__gcScopeDlApi = { place: place, job: function(){ return JOB; } };
})(window, document);
