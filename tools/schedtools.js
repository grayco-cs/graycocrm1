/* __GC_PATCH_SCHEDTOOLS__ — patch SCHEDTOOLS (owner 12/14, Schedule page: "these should be buttons down below all the schedule
   stuff — the buttons and crew capacity, whatever that is").
   On the Schedule page the schedule itself (title + item count, 👁 View As, the list / calendar) is at the top. The panels and
   buttons other patches put above it — 👷 Crew capacity (DASHPLUS2), 🌧 Weather day + 🚗 Drive times (SCHEDPLUS), 📅 Sub schedules
   (SUBSCHED), 🏖 Who's out / 🙋 My schedule & time off / 🏖 Requests (TIMEOFF) — stay where their own patch draws them but are
   hidden there, and get one compact "🧰 Schedule tools" button row BELOW the schedule (same look as the job page's 🧰 Job tools).
   Each button does exactly what the old one did (it clicks it, or carries the same data-to-a action). The two cards that used to
   open inline (🏖 Who's out, 🚗 Drive times) open as a side drawer (a sheet from the bottom on a phone); ✕ / Esc / a tap outside
   closes it. Nothing the panels compute changes — only where they show. Page-only: reads the DOM, never the cloud.
   API: window._gcSchedTools = { paint(), items(), open(key), close() } */
(function(W){
'use strict';
if (W.__GC_PATCH_SCHEDTOOLS__) return; W.__GC_PATCH_SCHEDTOOLS__ = true;
var D = W.document, SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function view(){ try { return W.localStorage.getItem('grayco_view') || ''; } catch (e) { return ''; } }
function vis(el){ return !!(el && el.getClientRects().length); }
var ROOT = D.documentElement, OPEN = { key: '' };
/* the Schedule page's own heading (not a sheet's, not the job's Schedule tab) */
function schedH1(){
  if (view() !== 'schedule') return null;   /* patch NIGHTSCHED: the phone (field view) gets the tools row below the schedule too */
  var main = D.querySelector('#root main') || D.querySelector('main'); if (!main) return null;
  return [].filter.call(main.querySelectorAll('h1'), function(h){ return /^Schedule\b/.test(s(h.textContent)) && !h.closest('.gcsub-sheet,#gcss-sheet,[role="dialog"]') && vis(h); })[0] || null;
}
/* the whole schedule screen (h1 → title block → header row → screen) */
function screenOf(h1){
  var main = h1.closest('main'), el = h1.parentNode && h1.parentNode.parentNode && h1.parentNode.parentNode.parentNode;
  return el && el !== main && main.contains(el) ? el : null;
}
function css(){
  if (D.getElementById('gc-st-css')) return;
  var ACC = '#7c3aed', st = D.createElement('style'); st.id = 'gc-st-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = 'html.gc-st-on main>.dp2-mount[data-v="schedule"],html.gc-st-on #gc-sp-bar,html.gc-st-on main [data-gcss-open]:not([data-st-k]),html.gc-st-on #gc-to-schedbar:not(.gc-st-open),html.gc-st-on #gc-sp-drive:not(.gc-st-open){display:none!important}'
    + '#gc-st-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:6px 10px;margin:12px 0 10px;font:600 12.5px Inter,Arial,sans-serif;color:#0f172a;box-sizing:border-box;max-width:100%}'
    + '#gc-st-row>b{margin-right:4px;white-space:nowrap}'
    + '#gc-st-row button{display:inline-flex;flex-direction:column;align-items:flex-start;justify-content:center;border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:6px 11px;font:700 12.5px Inter,Arial,sans-serif;cursor:pointer;min-height:34px;max-width:100%;text-align:left}'
    + '#gc-st-row button:hover{border-color:' + ACC + ';color:' + ACC + '}'
    + '#gc-st-row button[aria-expanded="true"]{background:' + ACC + ';border-color:' + ACC + ';color:#fff}'
    + '#gc-st-row button small{display:block;font:600 11px Inter,Arial,sans-serif;color:#64748b;max-width:280px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#gc-st-row button[aria-expanded="true"] small{color:#ede9fe}'
    + '#gc-st-row .n{display:inline-block;margin-left:6px;min-width:18px;padding:0 5px;border-radius:999px;background:#fef3c7;color:#92400e;border:1px solid #fcd34d;font:800 11px Inter,Arial,sans-serif;line-height:16px;text-align:center}'
    + '#gc-st-row .n.bad{background:#fee2e2;color:#991b1b;border-color:#fca5a5}'
    + '#gc-st-bd{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:10010}'
    + 'html.gc-st-on #root:has(.gc-st-open),html.gc-st-on #root :has(.gc-st-open){contain:none!important}'   /* patch NIGHTSCHED: the open card is not framed by <main> or its holders */
    + '#gc-st-head{position:fixed;top:0;right:0;width:min(780px,100vw);height:52px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:0 12px 0 16px;background:#fff;border-bottom:1px solid #e2e8f0;z-index:10012;font:800 16px Inter,Arial,sans-serif;color:#0f172a;box-shadow:-12px 0 30px rgba(15,23,42,.18)}'
    + '#gc-st-head .t{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#gc-st-head button{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:6px 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;min-height:36px}'
    + 'html.gc-st-on #gc-to-schedbar.gc-st-open,html.gc-st-on #gc-sp-drive.gc-st-open{position:fixed!important;top:52px!important;right:0!important;bottom:0!important;left:auto!important;width:min(780px,100vw)!important;max-width:100vw!important;max-height:none!important;margin:0!important;border-radius:0!important;box-sizing:border-box!important;overflow:auto!important;z-index:10011!important;background:#fff!important;padding:12px 16px 24px!important;box-shadow:-12px 0 30px rgba(15,23,42,.18)}'
    + '@media (max-width:640px){#gc-st-row{padding:6px 8px}#gc-st-row button{flex:1 1 calc(50% - 6px);min-width:0}#gc-st-row button small{max-width:100%}#gc-st-row>b{flex:1 1 100%}'
    + '#gc-st-head{top:6vh;width:100vw;border-radius:16px 16px 0 0}html.gc-st-on #gc-to-schedbar.gc-st-open,html.gc-st-on #gc-sp-drive.gc-st-open{top:calc(6vh + 52px)!important;width:100vw!important;padding:10px 12px 24px!important}}';
  D.head.appendChild(st);
}
/* the tools, from what the other patches drew (a tool shows only when its source is there) */
function items(){
  var L = [], cap = D.querySelector('main>.dp2-mount[data-v="schedule"] [data-a="cap"]');
  if (cap) {
    var mut = D.querySelector('main>.dp2-mount[data-v="schedule"] .dp2-mut'), sum = s(mut && mut.textContent), cf = /(\d+)\s+conflict/.exec(sum);
    L.push({ key: 'cap', name: '👷 Crew capacity', sub: sum.replace(/^this week:\s*/i, 'This week: '), n: cf ? +cf[1] : 0, bad: !!cf, tip: 'Crew capacity — ' + sum + '. Opens the capacity calendar (who is booked where, open slots, conflicts).' });
  }
  var wx = D.querySelector('#gc-sp-bar [data-sp-wxopen]'); if (wx) L.push({ key: 'wx', name: '🌧 Weather day', tip: 'Push a rained-out day: the picked jobs move +1 work day (preview first, Undo after).' });
  var dr = D.querySelector('#gc-sp-bar [data-sp-drvopen]'); if (dr) L.push({ key: 'drive', name: '🚗 Drive times', open: OPEN.key === 'drive', tip: 'Drive time and leave-by time between each person’s stops.' });
  var ss = D.querySelector('main [data-gcss-open]:not([data-st-k])');
  if (ss) { var m = /\((\d+) to confirm\)/.exec(s(ss.textContent)); L.push({ key: 'subs', name: '📅 Sub schedules', n: m ? +m[1] : 0, tip: s(ss.textContent) }); }
  var to = D.getElementById('gc-to-schedbar');
  if (to) {
    var outN = to.querySelectorAll('.grid .blk').length, warns = to.querySelectorAll('.warn').length;
    L.push({ key: 'out', name: '🏖 Who’s out', open: OPEN.key === 'out', n: warns || 0, bad: !!warns, tip: 'Who is off or out sick in the next 2 weeks' + (outN ? '' : ' (nobody right now)') + (warns ? ' — ' + warns + ' warning' + (warns === 1 ? '' : 's') : '') });
    if (to.querySelector('[data-to-a="mine"]')) L.push({ key: 'mine', act: 'mine', name: '🙋 My schedule & time off', tip: 'Your next 2 weeks, request time off, call in sick' });
    var tm = to.querySelector('[data-to-a="team"]');
    if (tm) { var w = /\((\d+) waiting\)/.exec(s(tm.textContent)); L.push({ key: 'team', act: 'team', name: '🏖 Requests', n: w ? +w[1] : 0, tip: s(tm.textContent) }); }
  }
  return L;
}
function rowHtml(L){
  return '<b>🧰 Schedule tools</b>' + L.map(function(o){
    return '<button type="button" data-st-k="' + o.key + '"' + (o.act ? ' data-to-a="' + o.act + '"' : '') + (o.key === 'drive' || o.key === 'out' ? ' aria-expanded="' + (o.open ? 'true' : 'false') + '"' : '') + ' title="' + esc(o.tip || o.name) + '">'
      + '<span>' + esc(o.name) + (o.n ? '<span class="n' + (o.bad ? ' bad' : '') + '">' + o.n + '</span>' : '') + '</span>' + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</button>';
  }).join('');
}
/* the drawer (🏖 Who's out, 🚗 Drive times) */
function drawer(title, onClose){
  var bd = D.getElementById('gc-st-bd'), hd = D.getElementById('gc-st-head');
  if (!bd) { bd = D.createElement('div'); bd.id = 'gc-st-bd'; bd.setAttribute('data-gc-keep', '1'); bd.setAttribute('data-gc-pu-own', '1');   /* patch NIGHTSCHED: the phone's page maker leaves the backdrop alone */ bd.addEventListener('click', function(){ close(); }); D.body.appendChild(bd); }
  if (!hd) { hd = D.createElement('div'); hd.id = 'gc-st-head'; hd.setAttribute('data-gc-keep', '1'); hd.innerHTML = '<span class="t"></span><button type="button" data-st-close>✕ Close</button>'; hd.querySelector('button').addEventListener('click', function(){ close(); }); D.body.appendChild(hd); }
  hd.querySelector('.t').textContent = title; OPEN.onClose = onClose;
}
function undrawer(){ ['gc-st-bd', 'gc-st-head'].forEach(function(id){ var x = D.getElementById(id); if (x) x.remove(); }); [].forEach.call(D.querySelectorAll('.gc-st-open'), function(x){ x.classList.remove('gc-st-open'); }); }
function open(key){
  if (key === 'cap') { var c = D.querySelector('main>.dp2-mount[data-v="schedule"] [data-a="cap"]'); if (c) c.click(); return; }
  if (key === 'wx') { var w = D.querySelector('#gc-sp-bar [data-sp-wxopen]'); if (w) w.click(); return; }
  if (key === 'subs') { var b = D.querySelector('main [data-gcss-open]:not([data-st-k])'); if (b) b.click(); return; }
  if (key === 'drive') {
    if (OPEN.key === 'drive') { close(); return; }
    var d = D.querySelector('#gc-sp-bar [data-sp-drvopen]'); if (!d) return; close();
    if (!D.getElementById('gc-sp-drive')) d.click();   /* SCHEDPLUS draws the card (it may already be there, hidden: remembered open) */
    OPEN.key = 'drive'; paint(); return;
  }
  if (key === 'out') { if (OPEN.key === 'out') { close(); return; } close(); OPEN.key = 'out'; paint(); }
}
function close(){
  var k = OPEN.key; OPEN.key = ''; undrawer();
  if (k === 'drive' && D.getElementById('gc-sp-drive')) { var d = D.querySelector('#gc-sp-bar [data-sp-drvopen]'); if (d) d.click(); }   /* SCHEDPLUS toggles it off (and remembers) */
  paint();
}
var BUSY = false;
function paint(){
  if (BUSY) return; BUSY = true;
  try {
    var h1 = schedH1(), row = D.getElementById('gc-st-row');
    if (!h1) { ROOT.classList.remove('gc-st-on'); if (row) row.remove(); if (OPEN.key) { OPEN.key = ''; undrawer(); } return; }
    css(); ROOT.classList.add('gc-st-on');
    var scr = screenOf(h1), main = h1.closest('main');
    if (!row) { row = D.createElement('div'); row.id = 'gc-st-row'; row.setAttribute('data-gc-keep', '1'); }
    if (scr) { if (row.parentNode !== scr || scr.lastElementChild !== row) scr.appendChild(row); }
    else if (row.parentNode !== main || main.lastElementChild !== row) main.appendChild(row);
    var L = items(), h = rowHtml(L);
    if (row.__h !== h) { row.innerHTML = h; row.__h = h; }
    row.style.display = L.length ? '' : 'none';
    /* the open drawer follows its card (SCHEDPLUS / TIMEOFF redraw them) */
    var dc = D.getElementById('gc-sp-drive'), to = D.getElementById('gc-to-schedbar');
    if (OPEN.key === 'drive' && !dc) { OPEN.key = ''; undrawer(); }
    if (OPEN.key === 'out' && !to) { OPEN.key = ''; undrawer(); }
    if (OPEN.key === 'drive') { if (to) to.classList.remove('gc-st-open'); dc.classList.add('gc-st-open'); drawer('🚗 Drive times'); }
    else if (OPEN.key === 'out') { if (dc) dc.classList.remove('gc-st-open'); to.classList.add('gc-st-open'); drawer('🏖 Who’s out — next 2 weeks'); }
  } catch (e) { W.__gcStErr = String(e && e.stack || e); }
  finally { BUSY = false; }
}
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('#gc-st-row [data-st-k]') : null;
  if (t) {
    if (t.hasAttribute('data-to-a')) { if (OPEN.key) { OPEN.key = ''; undrawer(); } return; }   /* 🙋 / 🏖 Requests: TIMEOFF's own handler opens its sheet */
    e.preventDefault(); e.stopPropagation(); open(t.getAttribute('data-st-k')); return;
  }
  /* a button inside the Who's out drawer that opens a TIMEOFF sheet: the drawer steps aside so the sheet is on top */
  var b = e.target && e.target.closest ? e.target.closest('#gc-to-schedbar.gc-st-open [data-to-a]') : null;
  if (b && OPEN.key === 'out') { OPEN.key = ''; undrawer(); }
}, true);
D.addEventListener('keydown', function(e){ if (e.key === 'Escape' && OPEN.key) close(); }, true);
SI.call(W, function(){ try { if (!D.hidden) paint(); } catch (e) {} }, 700);   /* page-only: reads the DOM, never the cloud */
W._gcSchedTools = { paint: paint, items: items, open: open, close: close };
})(window);
