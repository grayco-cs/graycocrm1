/* __GC_PATCH_HOMEBTNS__ — ✏️ the phone Home's main buttons: 4 at most, each person picks their own.   (tools/patch_HOMEPHOTOS.py)
   Owner 12/23: "photos and new job are the most important buttons to be up there on their Home Screen … All people 4 max widgets up there …
   let them select their own main button widgets … everyone in company can do their own. Default what I said."
   • The row at the top of the phone Home: the usual four by ROLE (USUAL below), or the person's own pick. Every other button of that Home
     stays on the same page, right below, as a short list — nothing is taken away.
   • "✏️ Edit buttons" → a page: the four places (↑ ↓ ✕), every button THIS person already has (their Home's own buttons + the role's tools
     that patch ROLEAPPS shows them), ↺ Back to the usual. A button the role may not use any more drops out by itself.
   • Hourly people always see the clock: off the four, it is one full-width line under them.
   • Kept per person: gc_kv "gc_homebtns__<e-mail>" { b: [ids] | null, at } and on this phone first (the same way as "gc_navpins__"): no signal
     → kept here, and the newer copy goes up / comes down the next time the app opens.
   window._gcHomeBtns = { top(a, h, kit), list(), usual(), set(ids), edit(), state(), ver } */
(function(W){
'use strict';
var D = W.document; if (!D || W._gcHomeBtns) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC HOMEBTNS]', e && e.message || e); } catch (x) {} }
var MAX = 4;
/* the usual four by role app (the first four this person has) */
var OFFICE4 = ['photo', 'addjob', 'appt', 'est', 'receipt', 'msgs', 'appr', 'sched'];
var CREW4 = ['clock', 'photo', 'log', 'myday', 'sched', 'punch'];
var USUAL = { admin: OFFICE4, pm: OFFICE4, est: ['photo', 'addjob', 'est', 'visit', 'bids', 'leads'], office: ['photo', 'addjob', 'receipt', 'msgs', 'appr'], ins: ['photo', 'addjob', 'claims', 'appt', 'receipt'],
  crew: CREW4, mit: ['photo', 'addjob', 'mws_read', 'appt', 'receipt'], env: ['photo', 'addjob', 'ews_air', 'appt', 'receipt'], dual: ['photo', 'addjob', 'mws_read', 'appt'], clean: CREW4 };
var TECH4 = { mit: ['clock', 'photo', 'mws_read', 'mws_log'], env: ['clock', 'photo', 'ews_air', 'ews_contain'], dual: ['clock', 'photo', 'mws_read', 'mws_log'], clean: ['clock', 'photo', 'fclean', 'mws_note'] };
var NAME = { photo: ['📸', 'GrayCo Photos'], addjob: ['＋', 'New job'], myday: ['📅', 'My day'], sched: ['📅', 'My schedule'], log: ['📝', 'Daily log'], docs: ['📄', 'Add documents'], receipt: ['🧾', 'Snap a receipt'] };
/* the role's tools (patch ROLEAPPS' own list and its own gate) offered besides the Home's buttons */
var MORE = ['addjob', 'appr', 'msgs', 'log', 'clock', 'receipt', 'todo', 'search', 'leads', 'myleads', 'estimates', 'bids', 'bidportal', 'visit', 'claims', 'drying', 'equip', 'oncall', 'tpa', 'punch', 'speak', 'sendest', 'newcust', 'money', 'match', 'accts', 'maint'];
var S = { a: '', cat: {}, order: [], row: [], kit: null, pulled: '', pullAt: 0, pg: null };

/* ── who ── */
function email(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active()); } catch (e) { return false; } }
function hourly(a){ if (a === 'crew' || a === 'clean') return true; try { return !!(W._gcPmField && W._gcPmField.hourly && W._gcPmField.hourly()) && /^(mit|env|dual|pm|ins|office)$/.test(a) && a !== 'office'; } catch (e) { return false; } }
function mayAdd(a){ if (a !== 'crew' && a !== 'clean') return true; try { return !!(W._gcNewProjectCan && W._gcNewProjectCan()); } catch (e) { return false; } }

/* ── my pick ── */
function KEY(){ return 'gc_homebtns__' + email(); }
function mine(){ if (!email()) return null; try { var v = JSON.parse(W.localStorage.getItem(KEY()) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
function up(v){ try { var was = W.__GC_MANUAL_SAVE__; W.__GC_MANUAL_SAVE__ = true; var u = W._supaUpsertNow || W._supaUpsert; if (u) Promise.resolve(u(KEY(), v)).catch(function(){}); later(function(){ W.__GC_MANUAL_SAVE__ = was; }, 1200); } catch (e) { warn(e); } }
function set(ids){
  if (!email() || vas()) return false;
  var v = { b: ids ? arr(ids).filter(function(x, i, l){ return l.indexOf(x) === i; }).slice(0, MAX) : null, at: new Date().toISOString() };
  try { W.localStorage.setItem(KEY(), JSON.stringify(v)); } catch (e) { warn(e); }
  up(v); redraw(); return true;
}
/* once when the app opens, and when it is shown again after 10 minutes (no timer) */
function pull(){
  var em = email(); if (!em || (S.pulled === em && Date.now() - S.pullAt < 600000)) return; S.pulled = em; S.pullAt = Date.now();
  try {
    var u = s(W.localStorage.getItem('grayco_sb_url')).replace(/\/$/, ''), k = s(W.localStorage.getItem('grayco_sb_key')); if (!u || !k) return;
    W.fetch(u + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(KEY()) + '&select=value', { headers: { apikey: k, Authorization: 'Bearer ' + k }, cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(rows){
      if (!rows) { S.pulled = ''; return; }
      var v = rows[0] && rows[0].value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
      var l = mine();
      if (v && v.at && (!l || s(v.at) > s(l.at))) { try { W.localStorage.setItem(KEY(), JSON.stringify(v)); } catch (e) {} redraw(); }
      else if (l && (!v || s(l.at) > s(v.at))) up(l);   /* picked with no signal: it goes up now */
    }).catch(function(){ S.pulled = ''; });
  } catch (e) { warn(e); }
}
D.addEventListener('visibilitychange', function(){ if (D.visibilityState === 'visible') pull(); });
W.addEventListener('online', pull);

/* ── the buttons this person has ── */
function idOf(b){
  var v = b.getAttribute('data-ud-a'); if (v === 'open') return 'docs';
  v = b.getAttribute('data-pmf-a'); if (v) return v;
  v = b.getAttribute('data-fs-a'); if (v) return v === 'more' ? '' : /^(log|docs)$/.test(v) ? v : 'fs-' + v;
  v = b.getAttribute('data-ra-a'); if (v) return /^(photos|camera)$/.test(v) ? 'photo' : v === 'quickest' ? 'est' : v;
  if (b.hasAttribute('data-gcne')) return 'est';
  if (b.hasAttribute('data-vl-open')) return 'talklog';
  if (b.hasAttribute('data-df-home')) return 'missing';
  return '';
}
function txt(b, sel){ var e = b.querySelector(sel); return e ? s(e.textContent) : ''; }
function put(cat, order, id, ic, l, n){ if (!id || cat[id] || /roofscout|planbuilder/.test(id)) return; var N = NAME[id]; cat[id] = { id: id, ic: N ? N[0] : ic, l: N ? N[1] : l, n: n || '' }; order.push(id); }
function top(a, h, kit){
  try {
    if (!a || typeof h !== 'string' || !(W._gcDevice ? W._gcDevice.phone() : true)) return h;
    S.kit = kit || S.kit; pull();
    var t = D.createElement('template'); t.innerHTML = h;
    var cat = {}, order = [], boxes = t.content.querySelectorAll('.gc-pmf-q,.gc-ra-q,.gc-fs-mg');
    put(cat, order, 'photo', '', '');
    if (mayAdd(a) && W._gcField && W._gcField.addJob) put(cat, order, 'addjob', '', '');
    Array.prototype.forEach.call(boxes, function(x){
      x.classList.add('gc-hq-rest');
      Array.prototype.forEach.call(x.querySelectorAll('button'), function(b){
        var id = idOf(b); if (!id || (id === 'addjob' && !mayAdd(a))) return;
        b.setAttribute('data-hq-id', id);
        put(cat, order, id, txt(b, '.e'), txt(b, '.l') || s(b.textContent), txt(b, '.gc-ra-n'));
      });
    });
    if (W._gcMyDay && W._gcMyDay.eligible && W._gcMyDay.eligible()) put(cat, order, 'myday', '', '');
    if (W._gcPmField && W._gcPmField.open) put(cat, order, 'sched', '', '');
    var K = S.kit, R = K && K.actions ? arr(K.actions(a)).concat(arr(K.actions(a, 'more')), hourly(a) ? ['clock', 'log'] : []) : [];   /* only what this role's own app has (Money is the admins') */
    if (K && K.A) MORE.forEach(function(id){ if (R.indexOf(id) < 0 || cat[id] || !K.A[id] || !K.shown(id) || (id === 'addjob' && !mayAdd(a))) return; put(cat, order, id, K.A[id].ic, K.label(id), K.count(id) || ''); });
    var row = rowOf(a, cat), clk = '';
    S.a = a; S.cat = cat; S.order = order; S.row = row;
    Array.prototype.forEach.call(t.content.querySelectorAll('[data-hq-id]'), function(b){ if (row.indexOf(b.getAttribute('data-hq-id')) >= 0) b.classList.add('gc-hq-dup'); });
    if (hourly(a) && cat.clock && row.indexOf('clock') < 0) {
      clk = '<button type="button" class="gc-hq-clk" data-hq="clock"><span class="e">🕒</span><span>' + esc(cat.clock.l || 'Clock in') + '</span><span class="go">›</span></button>';
      Array.prototype.forEach.call(t.content.querySelectorAll('[data-hq-id="clock"]'), function(b){ b.classList.add('gc-hq-dup'); });
    }
    css();
    return '<div class="gc-hq" data-hq-row data-n="' + row.length + '"' + (row.indexOf('myday') >= 0 ? ' data-md' : '') + '>' + row.map(function(id){ var x = cat[id]; return '<button type="button" class="gc-hq-b' + (/[a-z]{11}/i.test(x.l) ? ' lg' : '') + '" data-hq="' + esc(id) + '"><span class="e">' + esc(id === 'clock' ? '🕒' : x.ic) + '</span><span class="l">' + esc(x.l) + '</span>' + (x.n ? '<b class="gc-ra-n">' + esc(x.n) + '</b>' : '') + '</button>'; }).join('') + '</div>' + clk +
      (vas() ? '' : '<div class="gc-hq-ed"><button type="button" data-hq-edit>✏️ Edit buttons</button></div>') + t.innerHTML;
  } catch (e) { warn(e); return h; }
}
function usual(a, cat){ var L = (hourly(a) && TECH4[a]) || USUAL[a] || OFFICE4; return L.filter(function(id){ return !!cat[id]; }).slice(0, MAX); }
function rowOf(a, cat){ var m = vas() ? null : mine(); return m && Array.isArray(m.b) ? m.b.filter(function(id){ return !!cat[id]; }).slice(0, MAX) : usual(a, cat); }
function redraw(){ API.ver++; later(function(){ try { if (W._gcRA && W._gcRA.sync) W._gcRA.sync(); } catch (e) { warn(e); } }, 0); }

/* ── a tap: the same button, run the same way as before ── */
function run(id){
  if (!S.cat[id]) return;
  if (id === 'photo') { if (W._gcPhoneSimple && W._gcPhoneSimple.open('photo')) return; if (W._gcPhotos) W._gcPhotos.open(); return; }
  var b = D.querySelector('#_gcJobPick.gc-fh [data-hq-id="' + id + '"]'); if (b) { b.click(); return; }
  if (id === 'addjob') { W._gcField.addJob(); return; }
  if (id === 'myday') { W._gcMyDay.open(); return; }
  if (id === 'sched') { W._gcPmField.open({ reset: true }); return; }
  if (W._gcRA && W._gcRA.run) W._gcRA.run(id);
}

/* ── ✏️ Edit buttons ── */
function pageHtml(say, at){
  var row = S.row, h = '<div class="k">On top (' + row.length + ' of ' + MAX + ')</div>';
  for (var i = 0; i < MAX; i++) { var x = S.cat[row[i]];
    h += x ? '<div class="hqs" data-hq-slot="' + esc(x.id) + '"><span class="e">' + esc(x.ic) + '</span><span class="l">' + esc(x.l) + '</span><button type="button" data-hq-up="' + i + '"' + (i ? '' : ' disabled') + ' aria-label="Move up ' + esc(x.l) + '">↑</button><button type="button" data-hq-dn="' + i + '"' + (i < row.length - 1 ? '' : ' disabled') + ' aria-label="Move down ' + esc(x.l) + '">↓</button><button type="button" data-hq-off="' + i + '" aria-label="Take off ' + esc(x.l) + '">✕</button></div>'
      : '<div class="hqs none">Empty. Pick a button below.</div>'; }
  h += '<button type="button" class="big" data-hq-usual style="min-height:48px;font-size:16px;margin-top:8px">↺ Back to the usual</button><div class="k">Your other buttons</div>';
  S.order.filter(function(id){ return row.indexOf(id) < 0; }).forEach(function(id){ var x = S.cat[id];
    h += '<button type="button" class="row" data-hq-add="' + esc(id) + '"><span class="e" style="font-size:22px">' + esc(x.ic) + '</span><span class="tx">' + esc(x.l) + '</span><span class="go">＋</span></button>' + (say && at === id ? '<div class="hq-say" role="status">' + esc(say) + '</div>' : ''); });
  return h;
}
function edit(){
  var P = W._gcPhoneSimple; if (!P || !P.page || vas()) return false;
  var o = P.page('homebtns', '✏️ My Home buttons', pageHtml());
  o.addEventListener('click', function(ev){
    var b = ev.target.closest && ev.target.closest('button'); if (!b) return;
    var r = S.row.slice(), v, x;
    if (b.hasAttribute('data-hq-usual')) { set(null); S.row = usual(S.a, S.cat); return draw(o); }
    if ((v = b.getAttribute('data-hq-up')) != null) { v = +v; if (v > 0) { x = r[v - 1]; r[v - 1] = r[v]; r[v] = x; } }
    else if ((v = b.getAttribute('data-hq-dn')) != null) { v = +v; if (v < r.length - 1) { x = r[v + 1]; r[v + 1] = r[v]; r[v] = x; } }
    else if ((v = b.getAttribute('data-hq-off')) != null) r.splice(+v, 1);
    else if ((v = b.getAttribute('data-hq-add'))) { if (r.length >= MAX) return draw(o, '4 at most: take one off first.', v); r.push(v); }
    else return;
    S.row = r; set(r); draw(o);
  });
  return true;
}
function draw(o, say, at){ var bd = o.querySelector('.bd'); if (!bd) return; var y = bd.scrollTop; bd.innerHTML = pageHtml(say, at); bd.scrollTop = y; }

function css(){
  if (D.getElementById('gc-hq-css')) return;
  var st = D.createElement('style'); st.id = 'gc-hq-css'; st.setAttribute('data-gc-keep', '1'); var P = '#gc-ps-page[data-ps="homebtns"]', F = '#_gcJobPick.gc-fh ';
  st.textContent = [
    F + '.gc-hq{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:4px 0 0}',
    F + '.gc-hq-b{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0;height:88px;padding:6px 3px;background:#fff;border:1px solid #d1d5db;border-radius:14px;color:#111827;font:800 12.5px/1.15 Inter,-apple-system,Arial,sans-serif;text-align:center;cursor:pointer;box-shadow:0 1px 2px rgba(16,24,40,.06)}',
    F + '.gc-hq-b .e{font-size:26px;line-height:1.1}' + F + '.gc-hq-b .l{overflow-wrap:break-word;max-width:100%}' + F + '.gc-hq-b.lg .l{font-size:11px;letter-spacing:-.2px}',
    F + '.gc-hq-ed{display:flex;justify-content:flex-end}' + F + '.gc-hq-ed button{min-height:44px;padding:0 6px;border:0;background:transparent;color:#1d4ed8;font:700 13.5px Inter,-apple-system,Arial,sans-serif;cursor:pointer}',
    F + '.gc-hq-clk{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;margin:8px 0 0;padding:0 14px;border:1px solid #86efac;border-radius:14px;background:#ecfdf5;color:#065f46;font:800 16px Inter,-apple-system,Arial,sans-serif;text-align:left;cursor:pointer}' + F + '.gc-hq-clk .go{margin-left:auto;font-size:20px}',
    /* everything else of that Home: a short list, two in a row */
    F + '.gc-hq-rest{display:grid!important;grid-template-columns:1fr 1fr!important;gap:8px!important;margin:6px 0 8px!important}',
    F + '.gc-hq-rest .gc-ud-split{display:contents!important}',
    F + '.gc-hq-rest button{position:relative!important;display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:8px!important;width:auto!important;min-width:0!important;min-height:48px!important;height:auto!important;padding:6px 10px!important;border:1px solid #e5e7eb!important;border-radius:12px!important;background:#fff!important;color:#111827!important;font:700 14px/1.2 Inter,-apple-system,Arial,sans-serif!important;text-align:left!important;box-shadow:none!important}',
    F + '.gc-hq-rest button .e{font-size:20px!important;flex:0 0 auto}' + F + '.gc-hq-rest button .l{font-size:14px!important;min-width:0}' + F + '.gc-hq-rest button small{display:none!important}',
    F + '.gc-hq-rest button.gc-hq-dup{display:none!important}',
    F + '.gc-hq[data-md]~* [data-md-openb]{display:none!important}' + F + '.gc-hq:not([data-md])~* .gc-hq-rest [data-md-openb].gc-hq-dup,' + F + '.gc-hq:not([data-md])~.gc-hq-rest [data-md-openb].gc-hq-dup{display:flex!important}',
    P + ' .hqs{display:flex;align-items:center;gap:8px;min-height:60px;margin:0 0 8px;padding:6px 8px 6px 14px;border:1px solid #d1d5db;border-radius:14px;font:800 16px Inter,-apple-system,Arial,sans-serif;color:#111827}',
    P + ' .hqs .e{font-size:22px}' + P + ' .hqs .l{flex:1;min-width:0}' + P + ' .hqs button{flex:0 0 46px;width:46px;height:46px;border:1px solid #d1d5db;border-radius:12px;background:#fff;color:#111827;font:800 18px Inter,Arial,sans-serif;cursor:pointer}' + P + ' .hqs button:disabled{color:#d1d5db}',
    P + ' .hqs.none{border-style:dashed;color:#6b7280;font-weight:600}',
    P + ' .hq-say{margin:-2px 0 8px;padding:10px 14px;border-radius:12px;background:#fef3c7;color:#92400e;font:700 15px Inter,Arial,sans-serif}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
W.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest || !t.closest('#_gcJobPick.gc-fh')) return;
  var b = t.closest('[data-hq]'), e = t.closest('[data-hq-edit]'); if (!b && !e) return;
  ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
  try { if (e) edit(); else run(b.getAttribute('data-hq')); } catch (x) { warn(x); }
}, true);

var API = W._gcHomeBtns = { ver: 0, top: top, list: function(){ return S.order.slice(); }, usual: function(){ return usual(S.a, S.cat); }, set: set, edit: edit, row: function(){ return S.row.slice(); }, state: function(){ return { app: S.a, row: S.row.slice(), mine: mine() }; } };
redraw();
try { console.log('[GC] ✏️ The phone Home: 4 main buttons, each person picks their own (patch HOMEBTNS) — _gcHomeBtns.state()'); } catch (e) {}
})(window);
