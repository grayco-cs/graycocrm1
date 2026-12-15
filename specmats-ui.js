/* ============================================================================
   GrayCo — SPECIFIED MATERIALS on the bid site's job page (patch SPECMATS, owner 12/15: "automatically give all subs the materials or
   specced materials if notified in notes of the project" · "If we havnt put a scope in at the least show them materials for their trade").
   A plain script beside the bid site app (subportal/index.html) — no rebuild. Server: netlify/functions/_lib/specmats.js forSub
   (subportal subJobView → job.specMaterials: the sub's own trades only, no quantities, no prices).

   The data: the app's own 'load' of the jobs (read from the page's own call — nothing extra is fetched, no timers).
   Where: inside the trade's box of the "Trade-Specific Scopes" card ("Specified materials"), or — no scope written for that trade —
   its own card "Materials for <trade>" in the scope's place (after the trade scopes / the bid details).
   Each line: item — spec — (sheet / section) + an "Or equal" / "No substitutions" chip.
   window._gcSpecMats = { state(), paint() }
   ========================================================================== */
(function(W){
'use strict';
if (W._gcSpecMats) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nrm(v){ return s(v).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function same(a, b){ a = nrm(a); b = nrm(b); return !!a && !!b && (a === b || a.indexOf(b) > -1 || b.indexOf(a) > -1); }
function es(){ try { return /^es/i.test(D.documentElement.lang || '') || /Alcances por Especialidad/.test(D.body ? D.body.textContent.slice(0, 200000) : ''); } catch (e) { return false; } }
var BY = {};   /* job id → [{ trade, noScope, lines }] */

/* read (never change) the page's own 'load' answer */
var nativeFetch = W.fetch;
if (typeof nativeFetch === 'function') {
  W.fetch = function(u, o){
    var p = nativeFetch.apply(this, arguments);
    try {
      var url = typeof u === 'string' ? u : (u && u.url) || '';
      if (url.indexOf('/.netlify/functions/subportal') > -1 && o && typeof o.body === 'string' && /"action"\s*:\s*"load"/.test(o.body) && o.body.indexOf('jobs') > -1) {
        p.then(function(r){ try { r.clone().json().then(take, function(){}); } catch (e) {} }, function(){});
      }
    } catch (e) {}
    return p;
  };
}
function take(j){
  var jobs = j && j.data && j.data.jobs; if (!Array.isArray(jobs)) return;
  jobs.forEach(function(x){ if (x && x.id) { if (arr(x.specMaterials).length) BY[s(x.id)] = x.specMaterials; else delete BY[s(x.id)]; } });
  schedule();
}

function css(){
  if (D.getElementById('gc-sm-css')) return;
  var st = D.createElement('style'); st.id = 'gc-sm-css';
  st.textContent = '.gcsm{font:14px Inter,system-ui,sans-serif;color:#1f2933}.gcsm h4{margin:0 0 6px;font-size:13px;font-weight:700;color:#374151}'
    + '.gcsm ul{margin:4px 0 0;padding-left:18px}.gcsm li{margin:4px 0;line-height:1.45}.gcsm .ref{color:#6b7280;font-size:12.5px}'
    + '.gcsm .chip{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:700;vertical-align:1px}'
    + '.gcsm .chip.eq{background:#e8f5ec;color:#22743d}.gcsm .chip.no{background:#fdeceb;color:#a5332a}.gcsm .upd{color:#8a6a07;font-size:12px}'
    + '.gcsm-in{margin-top:10px;padding-top:10px;border-top:1px dashed #e5e7eb}'
    + '.gcsm-card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;margin-bottom:16px}'
    + '.gcsm-card h3{margin:0 0 10px;font-size:16px;font-weight:700;color:#111827}';
  D.head.appendChild(st);
}
function listHtml(g){
  var E = es();
  return '<ul>' + arr(g.lines).map(function(l){
    return '<li data-specmat="' + esc(l.item) + '"><b>' + esc(l.item) + '</b>' + (l.spec ? ' — ' + esc(l.spec) : '') + (l.ref ? ' <span class="ref">(' + esc(l.ref) + ')</span>' : '')
      + (l.subs ? ' <span class="chip ' + (l.subs === 'no substitutions' ? 'no' : 'eq') + '" data-specsubs="' + esc(l.subs) + '">' + (l.subs === 'no substitutions' ? (E ? 'Sin sustituciones' : 'No substitutions') : (E ? 'O igual' : 'Or equal')) + '</span>' : '')
      + (l.upd ? ' <span class="upd" data-specupd="' + esc(l.upd) + '">· ' + (E ? 'Actualizado por ' : 'Updated by ') + esc(l.upd) + '</span>' : '') + '</li>';
  }).join('') + '</ul>';
}
function sig(id, g){ return id + '|' + nrm(g.trade) + '|' + arr(g.lines).length + '|' + (g.noScope ? 1 : 0); }
/* the "Trade-Specific Scopes" card the app shows a sub, and its trade boxes */
function scopeCard(page){
  var hs = page.querySelectorAll('h3'); for (var i = 0; i < hs.length; i++) { if (/Trade-Specific Scopes|Alcances por Especialidad/.test(hs[i].textContent || '')) return hs[i].parentElement; }
  return null;
}
function boxes(card){
  var out = []; if (!card) return out;
  var list = card.querySelector('h3 + div'); if (!list) return out;
  Array.prototype.forEach.call(list.children, function(b){ var badge = b.firstElementChild; var name = s(badge && badge.textContent).replace(/^🔨\s*/, ''); out.push({ el: b, trade: name }); });
  return out;
}
function paint(){
  var mark = D.querySelector('[data-bn-job]'), id = mark ? s(mark.getAttribute('data-bn-job')) : '';
  var groups = id ? arr(BY[id]) : [];
  Array.prototype.forEach.call(D.querySelectorAll('[data-gcsm]'), function(n){ if (!id || n.getAttribute('data-gcsm').split('|')[0] !== id || !groups.some(function(g){ return sig(id, g) === n.getAttribute('data-gcsm'); })) n.remove(); });
  if (!id || !groups.length) return;
  var page = mark.closest('.fade-in') || mark.parentElement; if (!page) return;
  css();
  var card = scopeCard(page), bx = boxes(card), E = es();
  var after = card || (page.querySelector('[data-bid-details]') && page.querySelector('[data-bid-details]').parentElement) || mark;
  groups.forEach(function(g){
    if (!arr(g.lines).length) return;
    var key = sig(id, g); if (D.querySelector('[data-gcsm="' + key.replace(/"/g, '') + '"]')) return;
    var box = !g.noScope ? bx.filter(function(b){ return same(b.trade, g.trade); })[0] : null;
    var el = D.createElement('div'); el.setAttribute('data-gcsm', key); el.setAttribute('data-specmats', g.trade);
    if (box) { el.className = 'gcsm gcsm-in'; el.innerHTML = '<h4>' + (E ? 'Materiales especificados' : 'Specified materials') + '</h4>' + listHtml(g); box.el.appendChild(el); return; }
    el.className = 'gcsm gcsm-card'; el.setAttribute('data-specmats-noscope', '1');
    el.innerHTML = '<h3>' + (E ? 'Materiales para ' : 'Materials for ') + esc(g.trade) + '</h3>' + listHtml(g);
    if (after.parentNode) after.parentNode.insertBefore(el, after.nextSibling); after = el;
  });
}
var queued = false;
function schedule(){ if (queued) return; queued = true; (W.requestAnimationFrame || function(f){ return W.setTimeout(f, 16); })(function(){ queued = false; try { paint(); } catch (e) {} }); }
function start(){ try { new MutationObserver(function(){ if (Object.keys(BY).length) schedule(); }).observe(D.body, { childList: true, subtree: true }); } catch (e) {} schedule(); }
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
W._gcSpecMats = { state: function(){ return { jobs: Object.keys(BY).length }; }, paint: paint, _take: take };
})(window);
