/* __GC_PATCH_JOBTOOLSBTN__ — patch JOBTOOLSBTN (owner 12/14: "everything below this make a button like those buttons at top, it's
   too busy"; then: "I want to see the ones I'll use the most, like automations and portals; the rest are tools").
   The desk job page keeps in view: ⚙ Automations, 🔗 Portals (customer | sub), the 🧰 Job tools row, the crew-cert warning,
   and ONE compact line for what needs action now (the next REQUIRED step with its buttons; an overdue / blocking warning).
   Every other panel in #gc-job-widgets (🧭 Steps & papers, 🦺 Safety docs, 📏 Measure / Plans, 💵 Payment schedule, …)
   stays where its own patch draws it but is hidden there, and gets a button in the 🧰 Job tools row (a small count badge
   when something is missing / due). The button opens that same panel as a side drawer (a sheet from the bottom on a phone);
   ✕ / Esc / a tap outside closes it. Nothing a panel does changes — only where it shows. Every button shows in the row (it wraps); no ⋯ More (JOBPAGE2's ⋯ More is flattened, 📄 Papers / 🎬 Media too at ≤ 3).
   The Project Info / Financial Summary table always stays on the page.
   API: window._gcJtb = { paint(), items(), open(key), close(), keep } */
(function(W){
'use strict';
if (W.__GC_PATCH_JOBTOOLSBTN__) return; W.__GC_PATCH_JOBTOOLSBTN__ = true;
var D = W.document, SI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function field(){ return D.documentElement.classList.contains('_fieldmode'); }
/* what stays in view on the job page (everything else in the box becomes a button) */
var KEEP = '.gc-a8-bar,#gc-jp2-tools,.gcja-bar,#gc-jp2-auto,#gc-jp2-portals,.gccp-jobwarn,#gcjtb-now,.gcjp2-inl,.gcf-row,style,script';
/* nicer names for the panels we know (anything else: its own heading) */
var NAMES = [['#gc-js', '🧭 Steps & papers'], ['#gcsf-job', '🦺 Safety docs'], ['#gc-jp2-measure', '📏 Measure / Plans'], ['#gc-payterms-job', '💵 Payment schedule'],
  ['#gc-ec', '🌿 Environmental'], ['#gc-sds-jc', '🧪 Materials & SDS'], ['#gc-ownrules-job', '💲 Costs to confirm'], ['.gcx9-bars', '💬 Communication'],
  ['.gcx10-jobbar', '📋 Inspections & codes'], ['.gcgp-bar', '🏗 GC portal'], ['.gcsp-bar', '📋 Templates'], ['#gc-bidgc', '🏗 Bidding to'], ['.gcsrc-line', '🏷 Lead source'],
  ['#gc-jd', '📑 Paperwork'], ['.bks', '✍️ Needs signing'], ['#gc-bp-card', '🗂 Plan files'], ['.gcacct', '🧾 Accounting']];
var FIRST = ['#gc-js', '#gcsf-job'];
/* owner 12/14: the job's info table (Project Info / Financial Summary) always stays on the page */
function INFO(el){ return [].some.call(el.querySelectorAll('b,h2,h3,h4,strong'), function(h){ return /^(Project Info|Financial Summary)$/i.test(s(h.textContent)); }); }
function css(){
  if (D.getElementById('gcjtb-css')) return;
  var st = D.createElement('style'); st.id = 'gcjtb-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '#gc-job-widgets>.gcjtb-dock:not(.gcjtb-open){display:none!important}'
    + '#gc-job-widgets>#gcjtb-now{order:-5}#gc-job-widgets>.gccp-jobwarn{order:-5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#gcjtb-now{display:flex;flex-direction:column;gap:4px;margin:0 0 10px;font:600 12.5px Inter,Arial,sans-serif;color:#0f172a}'
    + '#gcjtb-now .r{display:flex;align-items:center;gap:6px;min-width:0;background:#fff;border:1px solid #e2e8f0;border-left:4px solid #7c3aed;border-radius:10px;padding:4px 8px 4px 10px}'
    + '#gcjtb-now .r.w{background:#fffbeb;border-color:#fde68a;border-left-color:#d97706;color:#78350f}#gcjtb-now .r.b{background:#fef2f2;border-color:#fecaca;border-left-color:#dc2626;color:#7f1d1d}'
    + '#gcjtb-now .t{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#gcjtb-now button{flex:0 0 auto;border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:4px 10px;font:700 12px Inter,Arial,sans-serif;cursor:pointer;min-height:30px}'
    + '#gcjtb-now button:hover{border-color:#7c3aed;color:#7c3aed}'
    + '.gcjp2-tools button[data-jtb-k] .gcjtb-n{display:inline-block;margin-left:6px;min-width:18px;padding:0 5px;border-radius:999px;background:#fef3c7;color:#92400e;border:1px solid #fcd34d;font:800 11px Inter,Arial,sans-serif;line-height:16px;text-align:center}'
    + '.gcjp2-tools button[data-jtb-k].bad .gcjtb-n{background:#fee2e2;color:#991b1b;border-color:#fca5a5}'
    + '#gcjtb-bd{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:2147482990}'
    + '#gcjtb-head{position:fixed;top:0;right:0;width:min(780px,100vw);height:52px;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:0 12px 0 16px;background:#fff;border-bottom:1px solid #e2e8f0;z-index:2147482992;font:800 16px Inter,Arial,sans-serif;color:#0f172a;box-shadow:-12px 0 30px rgba(15,23,42,.18)}'
    + '#gcjtb-head .t{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#gcjtb-head button{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:6px 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;min-height:36px}'
    + '#gc-job-widgets>.gcjtb-open{position:fixed!important;top:52px!important;right:0!important;bottom:0!important;left:auto!important;width:min(780px,100vw)!important;max-width:100vw!important;max-height:none!important;margin:0!important;border-radius:0!important;box-sizing:border-box!important;overflow:auto!important;z-index:2147482991!important;background:#fff!important;padding:12px 16px 24px!important;box-shadow:-12px 0 30px rgba(15,23,42,.18)}'
    + '#gc-job-widgets>details.gcjtb-open>summary{display:none}'
    + '@media (max-width:640px){#gcjtb-head{top:6vh;width:100vw;border-radius:16px 16px 0 0}#gc-job-widgets>.gcjtb-open{top:calc(6vh + 52px)!important;width:100vw!important;padding:10px 12px 24px!important}}'
    + 'html.gcjtb-lock [style*="overflow"]:has(.gcjtb-open){contain:none!important}'   /* the site rule contain:paint on the page's scroller pinned the open panel to it: off the screen once scrolled */
    + 'html.gcjtb-lock,html.gcjtb-lock body{overflow:hidden!important}';
  (D.head || D.documentElement).appendChild(st);
}
function keyOf(el){ if (el.id) return '#' + el.id; var c = s(el.className).split(' ').filter(function(x){ return x && !/^gcjtb-/.test(x); })[0]; return c ? '.' + c : ''; }
function nameOf(el, key){
  for (var i = 0; i < NAMES.length; i++) if (NAMES[i][0] === key || (NAMES[i][0].charAt(0) === '.' && el.classList.contains(NAMES[i][0].slice(1)))) return NAMES[i][1];
  var a = s(el.getAttribute('aria-label')), h = el.querySelector('h2,h3,h4,summary,b,strong,button'), t = a && !/^job tools$/i.test(a) ? a : h ? s(h.textContent) : s(el.textContent);
  t = t.split(/ — | · |\(|:|▾/)[0].trim(); if (t.length > 28) t = t.slice(0, 27).trim() + '…';
  if (!t) t = 'Tool';
  if (!/^[←-⯿\ud83c-\ud83e]/.test(t)) t = '🧩 ' + t;
  return t;
}
/* the small badge + a warning for the line under the row */
function attention(el, key){
  var n = 0, bad = false, warn = '';
  if (key === '#gcsf-job') {
    var c = el.querySelector('h3 .gcsf-chip'), m = c && s(c.textContent).match(/\d+/); n = m ? +m[0] : 0;
    var blk = el.querySelector('h3 .chip.miss'); if (blk) { bad = true; warn = '⛔ Safety docs: ' + (n ? n + ' missing — ' : '') + s(blk.textContent).replace(/^⛔\s*/, ''); }
  } else if (key === '#gc-js') {
    n = [].filter.call(el.querySelectorAll('.st.req:not(.done)'), function(r){ var cb = r.querySelector('input[data-js-done]'); return !(cb && cb.checked); }).length;
  } else {
    var tx = s(el.textContent);
    if (/\boverdue\b|\bpast due\b/i.test(tx)) { n = (tx.match(/\boverdue\b|\bpast due\b/gi) || []).length; bad = true; warn = '⚠ ' + nameOf(el, key).replace(/^\S+\s/, '') + ': something is overdue'; }
  }
  return { n: n, bad: bad, warn: warn };
}
function box(){ if (field()) return null; var b = D.getElementById('gc-job-widgets'); return b && b.isConnected ? b : null; }
function items(){
  var b = box(); if (!b) return [];
  var out = [];
  [].forEach.call(b.children, function(el, i){
    if (el.matches(KEEP) || el.hasAttribute('hidden') || el.style.display === 'none') { el.classList.remove('gcjtb-dock'); return; }
    if (!s(el.textContent) || INFO(el)) { el.classList.remove('gcjtb-dock'); return; }
    var key = keyOf(el) || ('@' + i); el.setAttribute('data-jtb', key); el.classList.add('gcjtb-dock');
    var at = attention(el, key), o = { key: key, el: el, name: nameOf(el, key), n: at.n, bad: at.bad, warn: at.warn, pos: i };
    out.push(o);
  });
  var rank = function(o){ var f = FIRST.indexOf(o.key); return f >= 0 ? f : o.n ? 10 : 20; };
  out.sort(function(a, z){ return rank(a) - rank(z) || a.pos - z.pos; });
  return out;
}
function btn(o){ return '<button type="button" data-jtb-k="' + esc(o.key) + '"' + (o.bad ? ' class="bad"' : '') + ' title="Open ' + esc(o.name.replace(/^\S+\s/, '')) + '">' + esc(o.name) + (o.n ? '<span class="gcjtb-n">' + o.n + '</span>' : '') + '</button>'; }
function frag(html){ var t = D.createElement('template'); t.innerHTML = html; return t.content; }
/* owner 12/14: no ⋯ More — its tools are direct buttons; 📄 Papers ▾ / 🎬 Media ▾ too when they hold 3 or fewer */
function flatten(bar){
  [].forEach.call(bar.querySelectorAll(':scope > [data-jp2-g]'), function(g){
    var k = g.getAttribute('data-jp2-g'), pn = bar.querySelector(':scope > [data-jp2-panel="' + k + '"]');
    var bs = pn ? [].filter.call(pn.children, function(x){ return x.tagName === 'BUTTON' && !x.hasAttribute('data-jtb-k'); }) : [];
    if (k !== 'more' && bs.length > 3) return;
    var f = D.createDocumentFragment(); bs.forEach(function(x){ f.appendChild(x); });
    bar.insertBefore(f, g); g.remove(); if (pn) pn.remove();
  });
}
function paintRow(bar, list){
  flatten(bar);
  var sig = list.map(function(o){ return o.key + ':' + o.name + ':' + o.n + ':' + o.bad; }).join('|');
  var nB = bar.querySelectorAll(':scope > [data-jtb-k]').length;
  if (bar.__jtbSig === sig && nB === list.length) return;
  [].forEach.call(bar.querySelectorAll('[data-jtb-k]'), function(x){ x.remove(); });
  bar.__jtbSig = sig;
  if (!list.length) return;
  var at = bar.querySelector(':scope > [data-jp2-g]') || bar.querySelector(':scope > .gcjp2-panel');
  bar.insertBefore(frag(list.map(btn).join('')), at);   /* every panel's button in the row (wraps) — no overflow */
}
/* the one compact "needs action now" area under the row */
function nextStep(list){
  var js = list.filter(function(o){ return o.key === '#gc-js'; })[0]; if (!js) return null;
  var r = [].filter.call(js.el.querySelectorAll('.st.req:not(.done)'), function(x){ var cb = x.querySelector('input[data-js-done]'); return !(cb && cb.checked); })[0]; if (!r) return null;
  var w = r.querySelector('.w'), x = r.querySelector('.x'), wt = w ? s(w.textContent).replace(/\s*Required\s*$/, '') : '', xt = x ? s(x.textContent) : s(r.textContent);
  var acts = [].filter.call(r.querySelectorAll('button'), function(b){ return s(b.textContent) && !b.disabled && b.offsetParent !== undefined; }).slice(0, 3).map(function(b){ return s(b.textContent); });
  var cb = r.querySelector('input[data-js-done]:not([disabled])');
  return { id: r.getAttribute('data-step') || '', pks: r.getAttribute('data-pks') || '', text: '📌 Next: ' + (wt && xt ? wt + ' — ' + xt : wt || xt), acts: acts, done: !!cb };
}
function paintNow(b, list){
  var nx = nextStep(list), warns = list.filter(function(o){ return o.warn; });
  var h = '';
  if (nx) h += '<div class="r" data-jtb-step="' + esc(nx.id) + '" data-jtb-pks="' + esc(nx.pks) + '"><span class="t" title="' + esc(nx.text) + '">' + esc(nx.text) + '</span>' + nx.acts.map(function(a, i){ return '<button type="button" data-jtb-act="' + i + '" data-jtb-t="' + esc(a) + '">' + esc(a) + '</button>'; }).join('') + (nx.done ? '<button type="button" data-jtb-done="1">✓ Done</button>' : '') + '</div>';
  if (warns.length) { var t = warns.map(function(o){ return o.warn; }).join(' · '); h += '<div class="r ' + (warns.some(function(o){ return o.bad; }) ? 'b' : 'w') + '"><span class="t" title="' + esc(t) + '">' + esc(t) + '</span><button type="button" data-jtb-k="' + esc(warns[0].key) + '">Open</button></div>'; }
  var cur = D.getElementById('gcjtb-now');
  if (!h) { if (cur) cur.remove(); return; }
  if (!cur || cur.parentNode !== b) { if (cur) cur.remove(); cur = D.createElement('div'); cur.id = 'gcjtb-now'; cur.setAttribute('data-gc-keep', '1'); cur.setAttribute('role', 'status'); cur.setAttribute('aria-label', 'Needs action now'); var tools = D.getElementById('gc-jp2-tools'); b.insertBefore(cur, tools && tools.parentNode === b ? tools.nextSibling : null); }
  if (cur.__h !== h) { cur.__h = h; cur.innerHTML = h; }
}
/* the drawer */
var OPEN = { key: '', pid: '', det: null };
function pidNow(){ var op = W._gcOpenProject; return op && op.id ? String(op.id) : ''; }
function find(key){ var b = box(); if (!b) return null; return [].filter.call(b.children, function(el){ return el.getAttribute('data-jtb') === key; })[0] || null; }
function chrome(name){
  var bd = D.getElementById('gcjtb-bd'), hd = D.getElementById('gcjtb-head');
  if (!bd) { bd = D.createElement('div'); bd.id = 'gcjtb-bd'; bd.setAttribute('data-gc-keep', '1'); bd.addEventListener('click', close); D.body.appendChild(bd); }
  if (!hd) { hd = D.createElement('div'); hd.id = 'gcjtb-head'; hd.setAttribute('data-gc-keep', '1'); hd.setAttribute('role', 'dialog'); hd.innerHTML = '<span class="t"></span><button type="button" data-jtb-x="1" aria-label="Close">✕ Close</button>'; hd.querySelector('button').addEventListener('click', close); D.body.appendChild(hd); }
  hd.querySelector('.t').textContent = name; hd.setAttribute('aria-label', name);
}
function apply(){
  if (!OPEN.key) return;
  var el = find(OPEN.key);
  if (!el || pidNow() !== OPEN.pid) { close(); return; }
  if (!el.classList.contains('gcjtb-open')) { [].forEach.call(D.querySelectorAll('.gcjtb-open'), function(x){ if (x !== el) x.classList.remove('gcjtb-open'); }); el.classList.add('gcjtb-open'); if (el.tagName === 'DETAILS') { OPEN.det = el.open; el.open = true; } }
}
function open(key){
  var el = find(key); if (!el) return false;
  if (OPEN.key && OPEN.key !== key) close();
  css(); OPEN.key = key; OPEN.pid = pidNow(); OPEN.det = null;
  var it = items().filter(function(o){ return o.key === key; })[0];
  chrome(it ? it.name : key); D.documentElement.classList.add('gcjtb-lock');
  apply(); onTop(); try { el.scrollTop = 0; } catch (e) {}
  return true;
}
function close(){
  var el = OPEN.key ? find(OPEN.key) : null;
  if (el) { el.classList.remove('gcjtb-open'); if (el.tagName === 'DETAILS' && OPEN.det != null) el.open = OPEN.det; }
  [].forEach.call(D.querySelectorAll('.gcjtb-open'), function(x){ x.classList.remove('gcjtb-open'); });
  OPEN.key = ''; OPEN.det = null; offTop();
  ['gcjtb-bd', 'gcjtb-head'].forEach(function(id){ var x = D.getElementById(id); if (x) x.remove(); });
  D.documentElement.classList.remove('gcjtb-lock');
}
var BUSY = false;
function paint(){
  if (BUSY) return; BUSY = true;
  try {
    var b = box();
    if (!b) { if (OPEN.key) close(); var n0 = D.getElementById('gcjtb-now'); if (n0 && !n0.isConnected) n0.remove(); return; }
    css();
    var list = items(), bar = D.getElementById('gc-jp2-tools');
    if (bar && bar.parentNode === b) paintRow(bar, list);
    else [].forEach.call(b.children, function(el){ el.classList.remove('gcjtb-dock'); });   /* no tools row (yet): leave the panels where they are */
    paintNow(b, list); apply();
  } catch (e) { W.__gcJtbErr = String(e && e.stack || e); }
  finally { BUSY = false; }
}
/* patch TOOLTOP: a window opened from the drawer (the bid portal form …) stood under it, half hidden: while the drawer is open every new window stands in front of it */
var TOP = null;
function onTop(){
  if (TOP || !MO || !D.body) return;
  var up = function(n){ try { if (!n.isConnected || !OPEN.key || /^gcjtb-/.test(n.id)) return; [n].concat([].slice.call(n.children || [], 0, 4)).forEach(function(x){ var c = W.getComputedStyle(x), q = x.getBoundingClientRect(); if (c.position === 'fixed' && c.display !== 'none' && (+c.zIndex || 0) < 2147482993 && q.width > 280 && q.height > 140) x.style.setProperty('z-index', '2147482994', 'important'); }); } catch (e) {} };
  try { TOP = new MO(function(L){ L.forEach(function(r){ [].forEach.call(r.addedNodes, function(n){ if (n.nodeType !== 1 || /^(SCRIPT|STYLE|LINK)$/.test(n.tagName)) return; up(n); (W.__GC_NATIVE_SETTIMEOUT__ || setTimeout).call(W, function(){ up(n); }, 250); }); }); }); TOP.observe(D.body, { childList: true }); } catch (e) { TOP = null; }
}
function offTop(){ if (TOP) { try { TOP.disconnect(); } catch (e) {} TOP = null; } }
/* watch the box so a panel never shows full-size for a moment: the browser's own observer (the app's governed one waits while clicking) */
var Native = null; try { var pr = new W.MutationObserver(function(){}); Native = pr && pr._n && pr._n.constructor; if (Native === W.MutationObserver) Native = null; } catch (e) {}
var MO = Native || W.MutationObserver, OBS = null, OBOX = null;
function watch(){ var b = box(); if (b === OBOX) return; if (OBS) { try { OBS.disconnect(); } catch (e) {} } OBOX = b; OBS = null; if (!b) return;
  try { OBS = new MO(function(){ paint(); }); OBS.observe(b, { childList: true }); var bar = D.getElementById('gc-jp2-tools'); if (bar) OBS.observe(bar, { childList: true }); } catch (e) {} }
function tick(){ try { if (D.hidden) return; watch(); var bar = D.getElementById('gc-jp2-tools'); if (bar && OBS && bar.__jtbObs !== OBS) { bar.__jtbObs = OBS; try { OBS.observe(bar, { childList: true }); } catch (e) {} } paint(); } catch (e) {} }
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-jtb-k],[data-jtb-act],[data-jtb-done]') : null; if (!t) return;
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  if (t.hasAttribute('data-jtb-k')) { open(t.getAttribute('data-jtb-k')); return; }
  /* the next-step line: the same buttons as the step's own row in 🧭 Steps & papers */
  var r = t.closest('[data-jtb-step]'), js = D.getElementById('gc-js'); if (!r || !js) return;
  var id = r.getAttribute('data-jtb-step'), pks = r.getAttribute('data-jtb-pks');
  var row = [].filter.call(js.querySelectorAll('.st'), function(x){ return id ? x.getAttribute('data-step') === id : x.getAttribute('data-pks') === pks; })[0]; if (!row) return;
  if (t.hasAttribute('data-jtb-done')) { var cb = row.querySelector('input[data-js-done]'); if (cb && !cb.disabled) cb.click(); return; }
  var want = t.getAttribute('data-jtb-t'), ob = [].filter.call(row.querySelectorAll('button'), function(x){ return s(x.textContent) === want; })[0];
  if (ob) { if (/send|open|email|e-mail|fill|view/i.test(want) && !/done|n\/a/i.test(want)) open('#gc-js'); ob.click(); }
}, true);
D.addEventListener('keydown', function(e){ if (e.key === 'Escape' && OPEN.key && !D.querySelector('.gcsf-ov,.gc-a8-ov')) close(); }, true);
try { (W.__gcJobPaint = W.__gcJobPaint || []).push(tick); } catch (e) {}
SI.call(W, tick, 700);   /* page-only: reads the DOM, never the cloud */
W._gcJtb = { paint: tick, items: function(){ return items().map(function(o){ return { key: o.key, name: o.name, n: o.n, bad: o.bad, warn: o.warn }; }); }, open: open, close: close, keep: KEEP };
})(window);
