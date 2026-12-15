/* ════════════════════════════════════════════════════════════════════════
   patch SPECMATS — 📦 Specified materials in the CRM's 📐 Plans to bid window (📝 Draft scopes tab). Inlined into index.html by
   tools/patch_SPECMATS.py. Owner 12/15: "We should automatically give all subs the materials or specced materials if notified in notes
   of the project". The plan read (netlify/functions/_lib/specmats.js) lists every material the plans / specs specify, by trade, with
   where it is written; the lines with a sure trade go to that trade's subs on the bid site by themselves (no Publish click).
   Here staff ✕ Hide / ↺ Show / ✎ Edit any line (item, spec, where, or equal / no substitutions, trade) — the edit stays when the plans
   are read again. A line whose trade the read was not sure of waits here until someone gives it a trade.
   GET planscope?specmats=<job> · POST planscope {op:'specmats', jobId, id, …}. No timers: it loads when the tab is shown.
   ════════════════════════════════════════════════════════════════════════ */
(function(W, D){
'use strict';
if (W._gcSpecMatsStaff) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC] SPECMATS', e); } catch (x) {} }
function fn(path, body){
  try { if (W._gcSys && typeof W._gcSys.fn === 'function') return W._gcSys.fn(path, body); } catch (e) { warn(e); }
  return W.fetch('/.netlify/functions/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}
function when(iso){ var d = Date.parse(iso); if (!d) return ''; return new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }); }
var ST = { job: '', v: null, err: '', busy: false, edit: '', msg: '' };
function css(){
  if (D.getElementById('gc-smst-css')) return;
  var st = D.createElement('style'); st.id = 'gc-smst-css';
  st.textContent = '#gc-smst .ln{display:flex;gap:8px;align-items:flex-start;justify-content:space-between;padding:7px 0;border-top:1px solid #eef0f2}'
    + '#gc-smst .ln:first-of-type{border-top:0}#gc-smst .ln.hid{opacity:.55}#gc-smst .ln .t{min-width:0;flex:1}'
    + '#gc-smst .ref{color:#2457b8;font-size:11.5px}#gc-smst .acts{white-space:nowrap}#gc-smst .acts .btn{margin:0 0 4px 4px;padding:4px 9px;font-size:12px}'
    + '#gc-smst .tr{font-weight:700;margin:10px 0 2px}#gc-smst .ed{display:grid;grid-template-columns:1fr;gap:6px;margin:6px 0;background:#fafbfc;border:1px solid #e3e6ea;border-radius:8px;padding:8px}'
    + '#gc-smst .ed input,#gc-smst .ed select{width:100%}@media(min-width:720px){#gc-smst .ed{grid-template-columns:1fr 2fr 1fr 1fr 1fr}}';
  D.head.appendChild(st);
}
function chip(subs){ return subs === 'no substitutions' ? ' <span class="pill red" data-smst-subs="no">No substitutions</span>' : subs === 'or equal' ? ' <span class="pill grn" data-smst-subs="eq">Or equal</span>' : ''; }
function lineHtml(l){
  var e = ST.edit === l.id;
  var h = '<div class="ln' + (l.hidden ? ' hid' : '') + '" data-smst-line="' + esc(l.id) + '"><div class="t"><b>' + esc(l.item) + '</b>' + (l.spec ? ' — ' + esc(l.spec) : '') + ' <span class="ref">(' + esc(l.ref) + ')</span>' + chip(l.subs)
    + (l.upd ? ' <span class="pill gold">Updated by ' + esc(l.upd) + '</span>' : '') + (l.by === 'ai' ? ' <span class="mut sm">· read by the AI pass, checked against the text</span>' : '')
    + (l.hidden ? ' <span class="pill" style="background:#eceef1">Hidden' + (l.hidden.by ? ' by ' + esc(l.hidden.by) : '') + '</span>' : '') + (l.edited ? ' <span class="mut sm">✎ ' + esc(l.edited.by) + ' ' + esc(when(l.edited.at)) + '</span>' : '') + '</div>'
    + '<div class="acts">' + (l.hidden ? '<button type="button" class="btn" data-smst="show" data-id="' + esc(l.id) + '">↺ Show</button>' : '<button type="button" class="btn" data-smst="hide" data-id="' + esc(l.id) + '">✕ Hide</button>')
    + '<button type="button" class="btn" data-smst="edit" data-id="' + esc(l.id) + '">✎ Edit</button>' + (l.edited || l.hidden ? '<button type="button" class="btn" data-smst="reset" data-id="' + esc(l.id) + '" title="Back to what the plans say">⟲ As read</button>' : '') + '</div></div>';
  if (e) h += '<div class="ed" data-smst-form="' + esc(l.id) + '"><input type="text" data-f="item" aria-label="Item" value="' + esc(l.item) + '"><input type="text" data-f="spec" aria-label="Spec" value="' + esc(l.spec) + '">'
    + '<input type="text" data-f="ref" aria-label="Where it is written" value="' + esc(l.ref) + '"><select data-f="subs" aria-label="Substitutions"><option value=""' + (!l.subs ? ' selected' : '') + '>—</option><option value="or equal"' + (l.subs === 'or equal' ? ' selected' : '') + '>Or equal</option><option value="no substitutions"' + (l.subs === 'no substitutions' ? ' selected' : '') + '>No substitutions</option></select>'
    + '<input type="text" data-f="trade" aria-label="Trade" placeholder="Trade" value="' + esc(l.trade) + '"><div><button type="button" class="btn p" data-smst="save" data-id="' + esc(l.id) + '">Save</button><button type="button" class="btn" data-smst="cancel">Cancel</button></div></div>';
  return h;
}
function html(){
  var v = ST.v || {}, lines = arr(v.lines);
  var h = '<div class="card" id="gc-smst" data-smst-job="' + esc(ST.job) + '"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><h2 style="margin:0">📦 Specified materials</h2>'
    + '<button type="button" class="btn" data-smst="reload">↻</button></div>'
    + '<div class="mut sm" style="margin:2px 0 8px">Read from the plans / specs — each line with where it is written. Lines with a trade go to that trade\'s subs on the bid site by themselves; ✕ Hide keeps one off, ✎ Edit changes it (your change stays when the plans are read again). No quantities, no prices.'
    + (v.at ? ' Last read ' + esc(when(v.at)) + (v.run && v.run.auto ? ' (automatic)' : '') + '.' : '') + (v.running ? ' <b>Reading the plans now…</b>' : '') + '</div>';
  if (ST.err) h += '<div class="pill red">' + esc(ST.err) + '</div>';
  if (ST.msg) h += '<div class="pill grn" data-smst-msg>' + esc(ST.msg) + '</div>';
  if (!ST.v && !ST.err) return h + '<div class="mut">Loading…</div></div>';
  if (!lines.length) return h + '<div class="mut" data-smst-empty>No specified materials found yet — they are read with the plans (📝 Build from the plans, or automatically when plans / addenda are added).</div></div>';
  var by = {}, order = [];
  lines.forEach(function(l){ var k = s(l.trade) || '~'; if (!by[k]) { by[k] = []; order.push(k); } by[k].push(l); });
  order.sort(function(a, b){ return a === '~' ? 1 : b === '~' ? -1 : a.localeCompare(b); });
  order.forEach(function(k){
    var L = by[k], live = L.filter(function(l){ return !l.hidden; }).length;
    h += '<div class="tr" data-smst-trade="' + esc(k === '~' ? '' : k) + '">' + (k === '~' ? '⚠ Trade not clear — not on the bid site until you give it a trade (✎ Edit)' : '🔨 ' + esc(k) + ' <span class="mut sm">· ' + live + ' on the bid site</span>') + '</div>';
    L.forEach(function(l){ h += lineHtml(l); });
  });
  return h + '</div>';
}
function mount(){
  var m = D.getElementById('gc-psc'), P = W._gcPlanScope; if (!m || !P || typeof P.state !== 'function') return;
  var st = P.state(); if (!st || st.tab !== 'scopes' || !st.jobId) return;
  var w = m.querySelector('.w'), tabs = w && w.querySelector('.tabs'); if (!tabs) return;
  css();
  if (ST.job !== st.jobId) { ST.job = st.jobId; ST.v = null; ST.err = ''; ST.edit = ''; ST.msg = ''; load(); }
  var el = D.getElementById('gc-smst');
  if (el && el.getAttribute('data-smst-job') === ST.job && el.getAttribute('data-r') === String(rev)) return;
  if (el) el.remove();
  var d = D.createElement('div'); d.innerHTML = html(); var card = d.firstChild; card.setAttribute('data-r', String(rev));
  tabs.parentNode.insertBefore(card, tabs.nextSibling);
}
var rev = 0;
function redraw(){ rev++; var el = D.getElementById('gc-smst'); if (el) el.remove(); mount(); }
function load(){
  var id = ST.job; ST.busy = true;
  return fn('planscope?specmats=' + encodeURIComponent(id)).then(function(v){ if (ST.job !== id) return; ST.v = v; ST.err = ''; }, function(e){ if (ST.job === id) ST.err = e.message; })
    .then(function(){ ST.busy = false; redraw(); });
}
function post(body){
  body.op = 'specmats'; body.jobId = ST.job;
  return fn('planscope', body).then(function(r){ ST.v = Object.assign({}, ST.v, { lines: r.lines }); ST.err = ''; ST.edit = ''; ST.msg = r.pushed && r.pushed.changed ? 'Saved — the bid site shows it now.' : 'Saved.'; redraw(); }, function(e){ ST.err = e.message; ST.msg = ''; redraw(); });
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('#gc-smst [data-smst]'); if (!b) return;
  var a = b.getAttribute('data-smst'), id = b.getAttribute('data-id');
  if (a === 'reload') { ST.msg = ''; ST.v = null; redraw(); return load(); }
  if (a === 'hide') return post({ id: id, hidden: true });
  if (a === 'show') return post({ id: id, hidden: false });
  if (a === 'reset') return post({ id: id, reset: true });
  if (a === 'edit') { ST.edit = id; ST.msg = ''; return redraw(); }
  if (a === 'cancel') { ST.edit = ''; return redraw(); }
  if (a === 'save') { var f = D.querySelector('#gc-smst [data-smst-form="' + id + '"]'); if (!f) return; var o = { id: id };
    Array.prototype.forEach.call(f.querySelectorAll('[data-f]'), function(x){ o[x.getAttribute('data-f')] = x.value; }); return post(o); }
}, true);
function start(){ try { new MutationObserver(function(){ if (D.getElementById('gc-psc')) mount(); }).observe(D.body, { childList: true, subtree: true }); } catch (e) { warn(e); } if (D.getElementById('gc-psc')) mount(); }
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
W._gcSpecMatsStaff = { state: function(){ return { job: ST.job, lines: arr(ST.v && ST.v.lines).length, err: ST.err }; }, load: load, mount: mount };
})(window, document);
