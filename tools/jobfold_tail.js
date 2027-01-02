/* patch JOBFOLD (owner 12/28: "These should be buttons I can open up, it's a lot to take in right there").
   One small helper for a closed row that opens right where it is. Nothing is moved, rebuilt or removed: a closed group is only not shown (CSS),
   so every card keeps being drawn by its own code, typed text stays, and a form saves the same record.
     1. the job page: Customer portal, Schedule, Sub portal, Davis-Bacon, Automations (the page's own boxes in #gc-job-widgets)
     2. Edit Project: who gets the e-mail, outside GC portal, Davis-Bacon, draws + who sourced it, scope of work (window._gcEdFold)
   A row says its name, one short status and, in amber words, what needs a person. Closed the first time; what a person opened stays open for that
   person on this device (local storage). Anything that jumps to something inside a closed group opens it first.
   The phone's own job screens are not touched. No timers that call the cloud.
   API: window._gcRowFold = { isOpen(key), set(key, on), reveal(el), paint() }, window._gcEdFold(key, e, z, element) */
(function(W){
'use strict';
if (W.__GC_PATCH_JOBFOLD__) return; W.__GC_PATCH_JOBFOLD__ = true;
var D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout, LS = 'gc_jobfold_v1';
function s(v){ return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function all(root, q){ return root ? [].slice.call(root.querySelectorAll(q)) : []; }
function tx(el){ return s(el && el.textContent); }
function cut(t, n){ t = s(t); return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; }
/* by role: an Assistant PM or a superintendent has no customer portal and no customer money: those boxes stay exactly as his page draws them */
function noCust(){ try { return !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) { return false; } }
function field(){ return D.documentElement.classList.contains('_fieldmode'); }

/* ── what is open: per person on this device; opened by a jump = only now ── */
var NOW = {}, NOWJ = '', MEM = null, MEMK = '';
function who(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()) || 'me'; } catch (e) { return 'me'; } }
function kept(){ var k = LS + ':' + who(); if (MEM && MEMK === k) return MEM; MEMK = k; try { MEM = JSON.parse(W.localStorage.getItem(k) || '{}') || {}; } catch (e) { MEM = {}; } return MEM; }
function job(){ var p = W._gcOpenProject; return s(p && p.id) || '-'; }
function now(){ var j = job(); if (j !== NOWJ) { NOWJ = j; NOW = {}; } return NOW; }
function isOpen(key){ return kept()[key] === 1 || now()[key] === 1; }
function set(key, on, justNow){
  if (on && justNow) { if (kept()[key] !== 1) now()[key] = 1; return; }
  delete now()[key]; var m = kept(); if (on) m[key] = 1; else delete m[key];
  try { W.localStorage.setItem(MEMK, JSON.stringify(m)); } catch (e) {}
}

/* ── what needs a person: said in words on the closed row ── */
function skip(el, root){
  for (var x = el; x && x !== root; x = x.parentElement) {
    if (/^(BUTTON|INPUT|SELECT|TEXTAREA|SCRIPT|STYLE|OPTION)$/.test(x.tagName) || x.hidden || x.hasAttribute('hidden') || W.getComputedStyle(x).display === 'none' || x.classList.contains('gcf-row')) return true;
    if (x.parentElement && x.parentElement.tagName === 'DETAILS' && !x.parentElement.open && x.tagName !== 'SUMMARY') return true;
  }
  return false;
}
function loud(el){ var m = /rgba?\((\d+), ?(\d+), ?(\d+)/.exec(W.getComputedStyle(el).color); return !!m && +m[1] >= 120 && +m[2] < m[1] * .66 && +m[3] < m[1] * .45; }   /* amber or red words */
function ownText(el){ return s([].map.call(el.childNodes, function(n){ return n.nodeType === 3 ? n.nodeValue : ''; }).join(' ')).replace(/^[^\p{L}\d]+/u, ''); }
function scan(roots, done){
  var out = [];
  roots.forEach(function(r){ [r].concat(all(r, '*')).forEach(function(el){
    var t = ownText(el); if (t.length < 4 || !/\p{L}{3}/u.test(t) || skip(el, r.parentElement) || !loud(el) || done.some(function(d){ return d.contains(el); })) return;
    out.push(cut(t.replace(/:$/, ''), 60)); }); });
  return out;
}
function needText(list){
  var n = {}, L = []; list.forEach(function(t){ t = s(t); if (!t) return; if (!n[t]) { n[t] = 0; L.push(t); } n[t]++; });
  return L.slice(0, 3).map(function(t){ return n[t] > 1 ? t + ' (' + n[t] + ')' : t; }).join(' · ') + (L.length > 3 ? ' · +' + (L.length - 3) + ' more' : '');
}
function count(n, one, many){ return n + ' ' + (n === 1 ? one : many || one + 's'); }

/* ── 1. the job page ── */
var G = {
  cust: { half: 'cust', name: '🏠 Customer portal', own: function(x){ return !x.classList.contains('gcsy'); }, say: function(L){
    var h = L[0].parentElement, p = proj(), seen = tx(h.querySelector('[data-q="seen"]')), st = tx(h.querySelector('[data-q="status"]')), out = [], need = [], done = [], ask = h.querySelector('[data-jp2-need]'), row = h.querySelector('[data-q="seerow"]');
    if (/^Opened/.test(seen)) out.push(low(seen)); else if (/link is off/i.test(st)) out.push('link is off'); else out.push(p && p.portalSentAt ? 'sent, not opened yet' : 'not invited yet');
    if (/waiting on the customer/.test(tx(ask))) out.push(tx(ask));
    if (row) { need.push('choose what the customer sees'); done.push(row); }
    var m = /(\d+) from the customer/.exec(tx(D.querySelector('#gc-jp2-portals .gcsub-row .gcsub-muted'))); if (m) need.push(count(+m[1], 'new message') + ' from the customer');
    return { st: out, need: need, done: done }; } },
  sched: { half: 'cust', name: '📅 Schedule', own: function(x){ return x.classList.contains('gcsy'); }, say: function(L){
    var c = L[0], on = c.querySelector('[data-sy="mode"][aria-pressed="true"]'), q = all(c, '[data-sy-req]').length, need = [];
    if (q) need.push(count(q, 'schedule change') + ' waiting for your answer');
    if (c.querySelector('[data-sy-diff]')) need.push('a new schedule to check'); if (c.querySelector('[data-sy-draft]')) need.push('a note to the customer to send');
    return { st: [on ? tx(on).replace(/^[^\p{L}]+/u, '') : ''], need: need, done: q ? all(c, '[data-sy-req]') : [] }; } },
  sub: { half: 'sub', name: '👷 Sub portal', own: function(x){ return !x.classList.contains('gcdb-box'); }, say: function(L){
    var h = L[0].parentElement, r = h.querySelector('.gcsub-row'), t = tx(r && r.querySelector('.gcsub-muted')), n = /^(\d+) subs?/.exec(t), b = tx(r && r.querySelector('.gcsub-badge')), need = [], w = r && r.querySelector('.gcsub-warn');
    if (+b) need.push(count(+b, 'new message')); (t.match(/\d+ (sub invoices? waiting|scopes? to approve)/g) || []).forEach(function(x){ need.push(x); });
    if (w) need.push(tx(w).replace(/^Add an e-mail or mobile number.*$/, 'the customer has no e-mail or mobile number'));
    return { st: [n ? n[0] : ''], need: need, done: w ? [w] : [] }; } },
  davis: { half: 'sub', name: '📋 Davis-Bacon', own: function(x){ return x.classList.contains('gcdb-box'); }, say: function(L){
    var c = L[0], ask = c.querySelector('[data-db-askrow]'), nd = c.querySelector('[data-db-needs]'), need = [], chk = all(c, '[data-db-review]').filter(function(b){ return /^Check it$/.test(tx(b)); }).length;
    if (ask) need.push('looks like a public job: turn it on?');
    if (nd) need.push('needs ' + cut(tx(nd).replace(/^.*?:\s*/, '').replace(/ · /g, ', '), 90)); if (chk) need.push(count(chk, 'payroll') + ' to check');
    return { st: [ask ? 'off' : 'on'], need: need, done: [ask, nd].filter(Boolean) }; } },
  auto: { half: '', name: '⚙ Automations', own: function(x){ return x.classList.contains('gcja-bar') || x.id === 'gc-jp2-auto'; }, say: function(L){
    var t = tx(L[0].querySelector('span')), on = /(\d+) on\b/.exec(t), off = /off: ([^()]*)/.exec(t); return { st: [on ? on[0] : '', off ? 'off: ' + cut(off[1], 60) : ''], need: [], done: L }; } }
};
function proj(){ var id = job(); return ((W._crm && W._crm.projects) || []).filter(function(p){ return p && s(p.id) === id; })[0] || W._gcOpenProject || null; }
function css(){
  if (D.getElementById('gc-jobfold-css')) return;
  var st = D.createElement('style'); st.id = 'gc-jobfold-css'; st.setAttribute('data-gc-keep', '1');
  var shut = function(root, key, what){ return root + '[data-gcf]:not([data-gcf-open~="' + key + '"])>' + what + '{display:none!important}'; }, H = '#gc-jp2-portals .gcjp2-half', C = H + '[data-jp2-half="cust"]', S = H + '[data-jp2-half="sub"]';
  st.textContent = '.gcf-row{display:flex;align-items:center;gap:4px 10px;width:100%;box-sizing:border-box;min-height:46px;margin:0 0 6px;padding:8px 12px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;color:#0f172a;font:14px Inter,Arial,sans-serif;text-align:left;cursor:pointer;box-shadow:none}'
    + '.gcf-row:hover{border-color:#94a3b8}.gcf-row:focus-visible{outline:2px solid #0f766e;outline-offset:1px}.gcf-row>b{flex:0 0 auto;font-weight:700;font-size:14px}.gcf-tx{flex:1 1 0;min-width:0;display:flex;flex-wrap:wrap;gap:1px 8px;font-size:13px;line-height:1.35}'
    + '.gcf-st{color:#475569}.gcf-nd{color:#92400e;font-weight:700}.gcf-st,.gcf-nd{overflow-wrap:anywhere}.gcf-ar{flex:0 0 auto;margin-left:auto;color:#475569;font-size:14px}'
    + '.gcf-row[aria-expanded="true"]{background:#f8fafc}'
    + shut(C, 'cust', ':not(.gcf-row):not(.gcsy)') + shut(C, 'sched', '.gcsy') + shut(S, 'sub', ':not(.gcf-row):not(.gcdb-box)') + shut(S, 'davis', '.gcdb-box') + shut('#gc-job-widgets', 'auto', '.gcja-bar') + shut('#gc-job-widgets', 'auto', '#gc-jp2-auto')
    + '.gcjp2-half[data-gcf]>.gcjp2-hh{display:none!important}.gcjp2-grid:has([data-gcf]){align-items:start}'
    + '.gcjp2-half>.gcf-row{order:-5}.gcjp2-half>.gcf-row[data-gcf-k="sched"],.gcjp2-half>.gcf-row[data-gcf-k="davis"]{order:5}.gcjp2-half>.gcsy,.gcjp2-half>.gcdb-box{order:6}.gcjp2-half>.gcf-row:last-of-type{margin-bottom:0}'
    + '#gc-job-widgets>.gcf-row{order:-9;margin:0 0 10px}'
    + '.gcf-ed{grid-column:span 2;min-width:0}.gcf-ed[data-open="1"]{grid-column:1 / -1}.gcf-ed>.gcf-row{margin:0}.gcf-ed[data-open="1"]>.gcf-row{margin:0 0 6px}.gcf-ed[data-open="0"]>.gcf-body{display:none}.gcf-body{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}'
    + '@media (max-width:700px){.gcf-tx{flex:1 1 60%;flex-direction:column}.gcf-ed,.gcf-ed[data-open="1"]{grid-column:1 / -1;max-width:calc(100vw - 62px)}.gcf-body{grid-template-columns:minmax(0,1fr)}.gcf-body>*{grid-column:1 / -1!important}}'
    + '@media print{.gcf-row{display:none!important}}';
  (D.head || D.documentElement).appendChild(st);
}
function rowIn(name, st, need, open){ return '<b>' + esc(name) + '</b><span class="gcf-tx">' + (st ? '<span class="gcf-st">' + esc(st) + '</span>' : '') + (need ? '<span class="gcf-nd">' + esc(need) + '</span>' : '') + '</span><span class="gcf-ar" aria-hidden="true">' + (open ? '▴' : '▾') + '</span>'; }
function rowOf(host, key){ return [].filter.call(host.children, function(x){ return x.classList.contains('gcf-row') && x.getAttribute('data-gcf-k') === key; })[0] || null; }
function paintHost(host, keys){
  var open = keys.filter(isOpen).join(' '), was = host.getAttribute('data-gcf-open');
  if (host.hasAttribute('data-gcf')) host.setAttribute('data-gcf-open', keys.join(' '));   /* read as if all were open (same moment, nothing shows): what the page itself hides for a role has no row and is not told */
  var shown = function(x){ return W.getComputedStyle(x).display !== 'none'; };
  keys.forEach(function(key){
    var g = G[key], L = [].filter.call(host.children, function(x){ return !x.classList.contains('gcf-row') && !x.classList.contains('gcjp2-hh') && !/^(STYLE|SCRIPT)$/.test(x.tagName) && g.own(x) && shown(x); }), row = rowOf(host, key);
    if (!L.length) { if (row) row.remove(); return; }
    if (!row) { row = D.createElement('button'); row.type = 'button'; row.className = 'gcf-row'; row.setAttribute('data-gcf-k', key); row.setAttribute('data-gc-keep', '1'); host.appendChild(row); }   /* at the end: the cards find each other by their place (CSS puts it on top) */
    var on = isOpen(key), say = { st: [], need: [], done: [] }; try { say = g.say(L); } catch (e) {}
    var need = say.need; try { need = need.concat(scan(L, say.done)); } catch (e) {}
    var h = rowIn(g.name, cut(say.st.filter(Boolean).join(' · '), 110), on ? '' : needText(need), on);
    if (row.__h !== h) { row.__h = h; row.innerHTML = h; }
    if (row.getAttribute('aria-expanded') !== String(on)) row.setAttribute('aria-expanded', String(on));
  });
  if (!keys.length) [].slice.call(host.children).forEach(function(x){ if (x.classList.contains('gcf-row')) x.remove(); });
  var any = keys.some(function(k){ return rowOf(host, k); });
  if (any !== host.hasAttribute('data-gcf')) { if (any) host.setAttribute('data-gcf', '1'); else host.removeAttribute('data-gcf'); }
  if (was !== open || any) host.setAttribute('data-gcf-open', open);
}
function hosts(){
  var box = D.getElementById('gc-job-widgets'); if (!box || field()) return [];
  return [[box, ['auto']]].concat(all(box, ':scope>#gc-jp2-portals .gcjp2-half').map(function(h){ return [h, h.getAttribute('data-jp2-half') === 'sub' ? ['sub', 'davis'] : noCust() ? [] : ['cust', 'sched']]; }));
}
/* a card drawn or changed later: the row says it at once (the browser's own observer: before anything shows) */
var MO = W.MutationObserver; try { var pr = new MO(function(){}), k = 0; while (pr && pr._n && k++ < 5) { MO = pr._n.constructor; pr = pr._n; } } catch (e) {}
var wait = false;
function ours(n){ n = n.nodeType === 1 ? n : n.parentElement; return !!(n && n.closest('.gcf-row')); }
var OB = new MO(function(ms){
  var card = function(n){ return n.nodeType === 1 && !n.classList.contains('gcf-row'); };
  if (ms.some(function(m){ return m.type === 'childList' && m.target.__gcf === 1 && ([].some.call(m.addedNodes, card) || [].some.call(m.removedNodes, card)); })) { paint(); return; }
  if (wait || ms.every(function(m){ return ours(m.target) || [].concat([].slice.call(m.addedNodes), [].slice.call(m.removedNodes)).some(function(n){ return n.nodeType === 1 && n.classList.contains('gcf-row'); }); })) return;
  wait = true; ST.call(W, function(){ wait = false; paint(); }, 120);
});
function watch(el, deep){ if (el.__gcf) return false; el.__gcf = deep === 2 ? 2 : 1; OB.observe(el, deep ? { childList: true, subtree: true, characterData: true } : { childList: true }); return true; }
function paint(){ try { var H = hosts(); if (!H.length) return; css(); H.forEach(function(x){ watch(x[0], x[0].id === 'gc-job-widgets' ? 0 : 1); paintHost(x[0], x[1]); }); all(H[0][0], ':scope>.gcja-bar').forEach(function(b){ watch(b, 2); }); } catch (e) { W.__gcFoldErr = String(e && e.stack || e); } }
/* a new job box or a new half is watched from the moment it is made */
['_gcJobBox', '_gcJp2Slot'].forEach(function(n){ var f = W[n]; if (typeof f !== 'function') return; W[n] = function(){ var r = f.apply(this, arguments); try { if (r && hosts().some(function(x){ return !x[0].__gcf; })) paint(); } catch (e) {} return r; }; });
try { (W.__gcJobPaint = W.__gcJobPaint || []).push(paint); } catch (e) {}

/* ── a press on a row ── */
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('.gcf-row') : null; if (!b) return;
  e.preventDefault(); e.stopPropagation();
  var key = b.getAttribute('data-gcf-k'), ed = b.closest('.gcf-ed'), on = b.getAttribute('aria-expanded') !== 'true';
  set(key, on); if (ed) edSet(ed, on); else paint();
}, true);
function edSet(ed, on){ ed.setAttribute('data-open', on ? '1' : '0'); var b = ed.querySelector('.gcf-row'), a = b && b.querySelector('.gcf-ar'); if (b) b.setAttribute('aria-expanded', String(on)); if (a) { var n = a.firstChild; if (n && n.nodeType === 3) n.nodeValue = on ? '▴' : '▾'; } }

/* ── a jump to something inside a closed group opens it ── */
function groupOf(el){
  if (!el || el.nodeType !== 1 || !el.closest || el.closest('.gcf-row')) return null;
  var ed = el.closest('.gcf-ed[data-open="0"]'); if (ed && el !== ed) return { ed: ed, key: ed.getAttribute('data-gcf-ed') };
  var H = el.closest('.gcjp2-half[data-gcf]') || el.closest('#gc-job-widgets[data-gcf]'); if (!H || el === H) return null;
  var c = el; while (c.parentElement !== H) c = c.parentElement;
  var keys = H.id === 'gc-job-widgets' ? ['auto'] : H.getAttribute('data-jp2-half') === 'sub' ? ['sub', 'davis'] : ['cust', 'sched'], key = keys.filter(function(k){ return G[k].own(c); })[0];
  return key && !isOpen(key) ? { key: key } : null;
}
function reveal(el){ var g = groupOf(el); if (!g) return false; set(g.key, true, true); if (g.ed) edSet(g.ed, true); else paint(); return true; }
[[W.Element && W.Element.prototype, 'scrollIntoView'], [W.HTMLElement && W.HTMLElement.prototype, 'focus']].forEach(function(x){
  var P = x[0], f = P && P[x[1]]; if (typeof f !== 'function') return;
  P[x[1]] = function(){ try { reveal(this); } catch (e) {} return f.apply(this, arguments); };
});
var inl = W._gcJp2Inline; if (typeof inl === 'function') W._gcJp2Inline = function(host){ try { reveal(host); } catch (e) {} return inl.apply(this, arguments); };

/* ── 2. Edit Project ── */
var ED = {
  mail: ['📧 Who gets this job’s e-mail', function(z, f){ var t = f('data-gc-amsend').replace(/^Invoices, statements, past-due reminders → TO /, 'Invoices go to '); return /^No e-mail on file/.test(t) ? ['', t.replace(/\.$/, '')] : [t, '']; }],
  gcout: ['🔗 Outside GC portal', function(z){ return [z.gcPortalOutside || 'none', '']; }],
  davis: ['📋 Davis-Bacon', function(z, f){ var w = f('data-db-why'), n = f('data-db-need'); return [/^On/.test(w) ? 'on' : 'off', n ? n.replace(/^Needs info:/, 'needs').replace(/ · /g, ', ') : /looks like a public job/.test(w) ? 'looks like a public job: turn it on?' : '']; }],
  more: ['💵 Draws, who sourced it, completion date', function(z){ return [[noCust() ? '' : z.drawSchedule ? 'draws ' + z.drawSchedule : 'no draw schedule', z.commissionSource === 'self' ? s(z.broughtInBy || z.leadSource || z.pm) + ' brought it in' : 'GrayCo lead', z.completionDate ? 'completed ' + z.completionDate : ''].filter(Boolean).join(' · '), '']; }],
  scope: ['📝 Scope of work', function(z){ return [cut(z.scope, 80) || 'nothing written yet', '']; }]
};
function find(x, attr){ if (!x || typeof x !== 'object') return ''; if (Array.isArray(x)) { for (var i = 0; i < x.length; i++) { var r = find(x[i], attr); if (r) return r; } return ''; } var p = x.props; if (!p) return ''; if (p[attr]) return words(p.children); return find(p.children, attr); }
function words(x){ return x == null || typeof x === 'boolean' ? '' : Array.isArray(x) ? x.map(words).join('') : typeof x === 'object' ? words(x.props && x.props.children) : String(x); }
W._gcEdFold = function(key, e, z, kid){
  try {
    if (!kid || Array.isArray(kid) && !kid.length || !ED[key] || field()) return kid || null;
    css(); var k = 'ed-' + key, on = isOpen(k), a = ED[key][1](z || {}, function(at){ return s(find(kid, at)); });
    var tag = function(c, t){ return t ? e.jsx('span', { className: c, children: t }) : null; };
    return e.jsxs('div', { className: 'gcf-ed', 'data-gcf-ed': k, 'data-open': on ? '1' : '0', children: [
      e.jsxs('button', { type: 'button', className: 'gcf-row', 'data-gcf-k': k, 'aria-expanded': on ? 'true' : 'false', children: [e.jsx('b', { children: key === 'more' && noCust() ? '👤 Who sourced it, completion date' : ED[key][0] }), e.jsxs('span', { className: 'gcf-tx', children: [tag('gcf-st', cut(a[0], 90)), tag('gcf-nd', cut(a[1], 110))] }), e.jsx('span', { className: 'gcf-ar', 'aria-hidden': 'true', children: on ? '▴' : '▾' })] }),
      Array.isArray(kid) ? e.jsxs('div', { className: 'gcf-body', children: kid }) : e.jsx('div', { className: 'gcf-body', children: kid })] });
  } catch (x) { return Array.isArray(kid) ? e.jsxs('div', { style: { display: 'contents' }, children: kid }) : kid; }
};
W._gcRowFold = { isOpen: isOpen, set: function(k, on){ set(k, on); paint(); }, reveal: reveal, paint: paint };
paint();
})(window);
