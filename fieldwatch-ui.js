/* __GC_PATCH_FIELDWATCH_UI__ — patch FIELDWATCH: ⚙ Admin settings → 📡 What broke for people (admins, by ROLE; the server checks too).
   What the 📡 Field watch (fieldwatch.js on the CRM, the portal and the bid site → netlify/functions/fieldwatch.js) saw break for real
   people: Today · 7 days · 30 days, the top problems by how many people hit them (opaque per-device ids — never a name), with
   🆕 New since the last release, ✅ Fixed in rNNN (by itself: not seen for 3 days after a newer build went live) and ↩ Came back.
   View only — nothing to mark: problems resolve by themselves. Reads only when the section is opened or ↻ Refresh is pressed; no timers
   to the cloud. API: window._gcFieldWatchUI = { render(box), load(box), added() } */
(function(W){
'use strict';
if (!W || W.__GC_PATCH_FIELDWATCH_UI__) return; W.__GC_PATCH_FIELDWATCH_UI__ = true;
var D = W.document, FN = '/.netlify/functions/fieldwatch?op=list';
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
var ICON = { error: '⚠️', rejection: '⚠️', api: '📡', save: '💾', slow: '🐢', deadtap: '👆', blank: '⬜', boot: '⛔' };
var KIND = { error: 'Page error', rejection: 'Page error', api: 'Failed call', save: 'Failed save', slow: 'Slow open', deadtap: 'Tap did nothing', blank: 'Blank screen', boot: 'Could not open' };
var APP = { crm: 'CRM', 'desk-app': 'CRM app', 'portal-customer': 'Customer portal', 'portal-sub': 'Sub portal', bids: 'Bid site' };
var UI = { win: 'd7', data: null, busy: false, err: '', showFixed: false };
function s(v){ return v == null ? '' : String(v); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function auth(){ var h = {}; try { var a = JSON.parse(W.localStorage.getItem('gc_auth_v1') || 'null'); if (a && a.access_token) h.Authorization = 'Bearer ' + a.access_token; } catch (e) {} return h; }
function css(){
  if (D.getElementById('gc-fwu-css')) return;
  var st = D.createElement('style'); st.id = 'gc-fwu-css';
  st.textContent = '.gc-fwu{font:13px Inter,system-ui,Arial,sans-serif;color:#1f2937;max-width:100%}.gc-fwu p{margin:0 0 8px;color:#4b5563}'
    + '.gc-fwu-bar{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px;align-items:center}.gc-fwu-b{border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:999px;padding:6px 12px;font:600 13px Inter,Arial,sans-serif;cursor:pointer;min-height:34px}'
    + '.gc-fwu-b[aria-pressed=true]{background:#0f766e;border-color:#0f766e;color:#fff}.gc-fwu-sum{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px}.gc-fwu-tile{flex:1 1 120px;border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px;background:#f9fafb}'
    + '.gc-fwu-tile b{display:block;font-size:20px;color:#111827}.gc-fwu-tile span{color:#6b7280;font-size:12px}.gc-fwu-row{border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin:0 0 8px;background:#fff;overflow-wrap:anywhere}'
    + '.gc-fwu-row.fx{background:#f9fafb;color:#6b7280}.gc-fwu-t{font:700 14px Inter,Arial,sans-serif;color:#111827}.gc-fwu-row.fx .gc-fwu-t{color:#4b5563}.gc-fwu-m{font:12px Inter,Arial,sans-serif;color:#4b5563;margin-top:3px}'
    + '.gc-fwu-chip{display:inline-block;border-radius:999px;padding:1px 8px;font:700 11px Inter,Arial,sans-serif;margin-left:6px;vertical-align:1px}.gc-fwu-chip.new{background:#fef3c7;color:#92400e}.gc-fwu-chip.fix{background:#dcfce7;color:#166534}.gc-fwu-chip.back{background:#fee2e2;color:#991b1b}'
    + '.gc-fwu code{font:11.5px ui-monospace,Menlo,Consolas,monospace;background:#f3f4f6;border-radius:4px;padding:0 4px}.gc-fwu-ppl{font:700 13px Inter,Arial,sans-serif;color:#0f766e;white-space:nowrap}';
  D.head.appendChild(st);
}
function load(box){
  UI.busy = true; UI.err = ''; paint(box);
  return W.fetch(FN, { cache: 'no-store', headers: auth() }).then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'The server answered ' + r.status + '.' }; }); }, function(){ return { ok: false, error: 'Could not reach the server — try again.' }; })
    .then(function(j){ UI.busy = false; if (!j || !j.ok) { UI.err = (j && j.error) || 'Could not load.'; UI.data = null; } else UI.data = j; paint(box); return j; });
}
function top(o, n){ return Object.keys(o || {}).sort(function(a, b){ return o[b] - o[a]; }).slice(0, n || 4).map(function(k){ return esc(k) + ' ×' + o[k]; }).join(', '); }
function chip(g){
  if (g.status === 'new') return '<span class="gc-fwu-chip new" data-fw-chip="new">🆕 New since the last release</span>';
  if (g.status === 'fixed') return '<span class="gc-fwu-chip fix" data-fw-chip="fixed">✅ Fixed in ' + esc(g.fixedIn) + '</span>';
  if (g.status === 'back') return '<span class="gc-fwu-chip back" data-fw-chip="back">↩ Came back' + (g.cameBackAfter ? ' after ' + esc(g.cameBackAfter) : '') + '</span>';
  return '';
}
function row(g){
  var w = UI.win, ppl = (g.people || {})[w] || 0, n = (g.count || {})[w] || 0, fx = g.status === 'fixed';
  return '<div class="gc-fwu-row' + (fx ? ' fx' : '') + '" data-fw-row="' + esc(g.id) + '">'
    + '<div style="display:flex;gap:10px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap"><div style="flex:1 1 260px;min-width:0">'
    + '<div class="gc-fwu-t">' + (ICON[g.kind] || '•') + ' ' + esc(KIND[g.kind] || g.kind) + chip(g) + '</div>'
    + '<div class="gc-fwu-m" style="color:#374151">“' + esc(g.message) + '”' + (g.file ? ' <code>' + esc(g.file) + '</code>' : '') + '</div>'
    + '<div class="gc-fwu-m">' + esc(APP[g.app] || g.app) + (arr(g.screens).length ? ' · ' + arr(g.screens).map(esc).join(', ') : '') + ' · ' + top(g.roles, 3) + '</div>'
    + '<div class="gc-fwu-m">' + top(g.devices, 3) + ' · ' + top(g.browsers, 3) + ' · ' + top(g.os, 3) + (arr(g.builds).length ? ' · builds ' + arr(g.builds).slice(0, 3).map(esc).join(', ') : '') + '</div>'
    + (g.slow ? '<div class="gc-fwu-m">Usable after ' + esc(g.slow.avgS) + ' s on average (worst ' + esc(g.slow.worstS) + ' s)' + (g.slow.fullLoadS ? ' · full load ' + esc(g.slow.fullLoadS) + ' s' : '') + '</div>' : '')
    + '<div class="gc-fwu-m" style="color:#6b7280">First ' + esc(g.first) + ' · last ' + esc(g.last) + ' · ' + esc((g.count || {}).all || 0) + '× in all</div>'
    + '</div><div class="gc-fwu-ppl">' + ppl + ' ' + (ppl === 1 ? 'person' : 'people') + '<div style="font:12px Inter,Arial,sans-serif;color:#6b7280;text-align:right">' + n + '×</div></div></div></div>';
}
function paint(box){
  if (!box) return;
  if (!isAdmin()) { box.innerHTML = '<p data-fw-noadmin>Only an admin can see this.</p>'; return; }
  css();
  var d = UI.data, w = UI.win, all = d ? arr(d.sigs) : [];
  var inWin = all.filter(function(g){ return ((g.count || {})[w] || 0) > 0; }).sort(function(a, b){ return (b.people[w] - a.people[w]) || (b.count[w] - a.count[w]); });
  var open = inWin.filter(function(g){ return g.status !== 'fixed'; }), fixed = all.filter(function(g){ return g.status === 'fixed'; });
  var h = '<div class="gc-fwu" data-fw-card><p>What broke for real people on every app — the CRM (desk, phone, the installed app), the customer and sub portal and the bid site: page errors, failed saves and calls, slow opens, taps that did nothing and blank screens. Found by itself; no names or customer data, only the role, the screen and the device type. Problems resolve by themselves when they stop after a release.</p>'
    + '<div class="gc-fwu-bar" role="group" aria-label="Time window">'
    + [['today', 'Today'], ['d7', '7 days'], ['d30', '30 days']].map(function(x){ return '<button type="button" class="gc-fwu-b" data-fw-win="' + x[0] + '" aria-pressed="' + (w === x[0]) + '">' + x[1] + '</button>'; }).join('')
    + '<button type="button" class="gc-fwu-b" data-fw-re style="margin-left:auto">↻ Refresh</button></div>';
  if (UI.busy && !d) h += '<p>Loading…</p>';
  else if (UI.err) h += '<p data-fw-err style="color:#b91c1c;font-weight:600">' + esc(UI.err) + '</p>';
  else if (d) {
    var nw = open.filter(function(g){ return g.status === 'new'; }).length;
    h += '<div class="gc-fwu-sum"><div class="gc-fwu-tile"><b data-fw-n>' + open.length + '</b><span>problems ' + (w === 'today' ? 'today' : w === 'd7' ? 'in 7 days' : 'in 30 days') + '</span></div>'
      + '<div class="gc-fwu-tile"><b>' + nw + '</b><span>new since the last release' + (d.latest && d.latest.crm ? ' (' + esc(d.latest.crm) + ')' : '') + '</span></div>'
      + '<div class="gc-fwu-tile"><b>' + fixed.length + '</b><span>fixed by a release (30 days)</span></div></div>';
    h += open.length ? open.slice(0, 40).map(row).join('') : '<p data-fw-none style="color:#15803d;font-weight:700">✅ Nothing broke for anyone ' + (w === 'today' ? 'today' : 'in this window') + '.</p>';
    if (fixed.length) {
      h += '<div class="gc-fwu-bar" style="margin-top:12px"><button type="button" class="gc-fwu-b" data-fw-fixed aria-pressed="' + UI.showFixed + '">' + (UI.showFixed ? 'Hide fixed' : '✅ Fixed by a release (' + fixed.length + ')') + '</button></div>';
      if (UI.showFixed) h += fixed.slice(0, 40).map(row).join('');
    }
  }
  box.innerHTML = h + '</div>';
}
function render(box){
  if (!box) return;
  if (!box.__gcFw) {
    box.__gcFw = true;
    box.addEventListener('click', function(ev){
      try {
        var t = ev.target; if (!t || !t.closest) return;
        var b = t.closest('[data-fw-win]'); if (b) { UI.win = b.getAttribute('data-fw-win'); paint(box); return; }
        if (t.closest('[data-fw-re]')) { load(box); return; }
        if (t.closest('[data-fw-fixed]')) { UI.showFixed = !UI.showFixed; paint(box); return; }
      } catch (e) {}
    });
  }
  if (!isAdmin()) { paint(box); return; }
  load(box);
}
var added = false, tries = 0;
function add(){
  try {
    if (added) return true;
    if (typeof W._gcAdmAddSection !== 'function' || !isAdmin()) return false;   /* admins only, by role */
    W._gcAdmAddSection({ id: 'fieldwatch', after: 'portalhealth', ic: '📡', t: 'What broke for people', d: 'Errors, failed saves, slow opens and dead taps real people hit on every app — today, 7 and 30 days', render: render });
    added = true; return true;
  } catch (e) { return false; }
}
function wait(){ if (add() || ++tries > 180) return; ST.call(W, wait, 1000); }   /* local only: waits for ⚙ Admin settings and the sign-in */
wait();
W.addEventListener('gc-signed-in', function(){ add(); });   /* patch HEALTH2: an admin who signs in after the 3 minutes above still gets the card (the page's own sign-in event; no timer, no cloud call) */
W._gcFieldWatchUI = { render: render, load: load, added: function(){ return added; } };
})(typeof window !== 'undefined' ? window : null);
