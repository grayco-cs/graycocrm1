#!/usr/bin/env python3
r"""Idempotent patch TEXTIN (owner 12/9): "I should be able to text plans, documents, whatever I want into the GrayCo text too".

Server: netlify/functions/_lib/textin.js (missed-call.js hands it every text in; files from a staff phone are kept and filed on the
job / bid / lead / receipts the words name exactly) + netlify/functions/textin.js (this page's list / attach).
The page gets ONE self-contained block (<script id="gc-patch-textin">, window._gcTextIn):
  · 📱 Texted in — a sheet (phone: full screen; desk: a centred card): "To file" (files nobody could place — open each file,
    "Attach to job / bid / lead…" or "✓ Not needed") and "Filed" (where each went; on a job: "＋ Add to the job's Documents" —
    added NOT shared, portalShare false, so the customer portal never shows it until someone shares it there).
  · opened by: the Office To-Do the server makes for an unsure text (kind 'textin' → "📱 Open Texted in"), the link
    crm…/?textin=1 in that To-Do, and a "📱 Texted in" button beside a job's "Documents (n)" heading (that job's files).
  · nothing polls the cloud: the list is read when the sheet opens (and after an attach); the Documents button is placed by a
    local check of the page only.
Usage: python3 tools/patch_TEXTIN.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
MARK = '__GC_PATCH_TEXTIN__'

ANCHOR = """try { console.log('[GC] 📋 Sub scopes — Entire job · Their trades · Pick line items, on the sub\\'s job row; the sub portal shows only theirs (patch SUBSCOPE) — _gcSubScope.state()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
</script>"""

BLOCK = r"""
<script id="gc-patch-textin">
/* """ + MARK + r""" patch TEXTIN: 📱 Texted in — files staff texted to the GrayCo number (netlify/functions/textin.js, _lib/textin.js) */
(function(W, D){
'use strict';
if (!W || !D || W._gcTextIn) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function when(iso){ var d = new Date(iso); if (isNaN(d)) return ''; try { return d.toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(iso).slice(0, 16).replace('T', ' '); } }
function kb(n){ n = +n || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
var KIND = { job: 'Job', bid: 'Bid job', lead: 'Lead', receipt: 'Receipts', general: 'General' };
var S = { items: [], ch: null, tab: 'open', pid: '', busy: false, err: '', urls: {} };
function api(q, body){
  var f = W.fetch || fetch;
  return f('/.netlify/functions/textin' + (q || ''), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' } : { cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok || j.ok === false) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); });
}
function css(){
  if (D.getElementById('gc-ti-css')) return;
  var st = D.createElement('style'); st.id = 'gc-ti-css';
  st.textContent = '#gc-ti{position:fixed;inset:0;z-index:100080;background:rgba(17,24,39,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;-webkit-overflow-scrolling:touch}'
    + '#gc-ti .tb{background:#fff;color:#1f2937;width:100%;max-width:760px;min-height:100%;font:15px/1.4 -apple-system,Segoe UI,Roboto,Arial,sans-serif;box-sizing:border-box}'
    + '@media(max-width:799px){#gc-ti .tb{padding-bottom:calc(150px + env(safe-area-inset-bottom,0px))}}@media(min-width:800px){#gc-ti{padding:32px 12px}#gc-ti .tb{min-height:0;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.25)}}'
    + '#gc-ti .hd{position:sticky;top:0;background:#fff;display:flex;align-items:center;gap:8px;padding:calc(12px + env(safe-area-inset-top,0px)) 16px 10px;border-bottom:1px solid #e5e7eb;z-index:2}'
    + '#gc-ti .hd b{flex:1;font-size:18px}#gc-ti .x{border:0;background:#f3f4f6;border-radius:18px;width:36px;height:36px;font-size:17px;cursor:pointer}'
    + '#gc-ti .tabs{display:flex;gap:6px;padding:10px 16px 0}#gc-ti .tabs button{flex:1;padding:10px 8px;border:1px solid #d1d5db;background:#f9fafb;border-radius:10px;font-weight:700;font-size:14px;cursor:pointer;color:#374151}'
    + '#gc-ti .tabs button.on{background:#fef3c7;border-color:#d97706;color:#92400e}#gc-ti .bd{padding:10px 16px 28px}'
    + '#gc-ti .note{color:#6b7280;font-size:13px;margin:6px 0 10px}#gc-ti .card{border:1px solid #e5e7eb;border-radius:12px;padding:12px;margin:10px 0;background:#fff}'
    + '#gc-ti .card.un{border-color:#f59e0b;background:#fffbeb}#gc-ti .who{font-weight:700}#gc-ti .em{color:#6b7280;font-size:12.5px}'
    + '#gc-ti .said{margin:6px 0;padding:6px 10px;border-left:3px solid #d1d5db;color:#374151;white-space:pre-wrap;word-break:break-word}'
    + '#gc-ti .files{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}#gc-ti .f{display:flex;flex-direction:column;align-items:center;gap:4px;width:96px;border:1px solid #e5e7eb;border-radius:10px;padding:6px;background:#fff;cursor:pointer;font-size:11.5px;color:#374151;text-align:center;word-break:break-all}'
    + '#gc-ti .f .th{width:82px;height:82px;border-radius:7px;background:#f3f4f6 center/cover no-repeat;display:flex;align-items:center;justify-content:center;font-size:30px}'
    + '#gc-ti .where{font-weight:700;color:#166534}#gc-ti .acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}'
    + '#gc-ti select{flex:1 1 220px;min-width:0;max-width:100%;padding:10px;border:1px solid #d1d5db;border-radius:9px;font-size:15px;background:#fff;color:#111827}'
    + '#gc-ti .btn{padding:10px 14px;border-radius:9px;border:1px solid #d1d5db;background:#fff;font-weight:700;font-size:14px;cursor:pointer;color:#1f2937}'
    + '#gc-ti .btn.go{background:#15803d;border-color:#15803d;color:#fff}#gc-ti .msg{font-size:13px;color:#b45309}#gc-ti .warn{color:#b45309;font-size:13px}'
    + '[data-ti-jobbtn]{margin-left:8px;padding:3px 9px;border:1px solid #d97706;background:#fffbeb;color:#92400e;border-radius:8px;font-weight:700;font-size:12px;cursor:pointer}';
  (D.head || D.body).appendChild(st);
}
function shell(){
  css();
  var o = D.getElementById('gc-ti'); if (o) return o;
  o = D.createElement('div'); o.id = 'gc-ti'; o.setAttribute('data-gc-keep', '');
  o.innerHTML = '<div class="tb" role="dialog" aria-label="Texted in"><div class="hd"><b>📱 Texted in</b><button type="button" class="x" data-ti-x aria-label="Close">✕</button></div><div class="tabs"></div><div class="bd"></div></div>';
  D.body.appendChild(o);
  o.addEventListener('click', function(ev){ if (ev.target === o || (ev.target.closest && ev.target.closest('[data-ti-x]'))) o.remove(); else act(ev); });
  o.addEventListener('change', pick);
  return o;
}
function targetLine(x){
  var t = x.target || {};
  if (x.status === 'done') return '<span class="em">✓ Not needed' + (x.doneBy ? ' — ' + esc(x.doneBy) : '') + '</span>';
  if (x.status !== 'filed') return '<span class="warn">Not filed yet — pick where it goes</span>';
  var lbl = t.kind === 'bid' ? esc(t.title) + ' — Plans &amp; Documents (bid site)' : t.kind === 'receipt' ? '🧾 Receipts' + (t.title ? ' (' + esc(t.title) + ')' : '') : esc(t.title || KIND[t.kind] || '');
  return '<span class="where">✓ ' + esc(KIND[t.kind] || '') + ': ' + lbl + '</span>' + (t.po ? ' <span class="em">PO ' + esc(t.po) + '</span>' : '') + (x.filedBy ? ' <span class="em">· ' + esc(x.filedBy) + '</span>' : '');
}
function fileTiles(x){
  return '<div class="files">' + arr(x.files).map(function(f, i){
    var img = /^image\//.test(s(f.type)), ic = img ? '🖼️' : /pdf/.test(s(f.type)) ? '📄' : /^video\//.test(s(f.type)) ? '🎞️' : '📎';
    return '<button type="button" class="f" data-ti-f="' + esc(x.id) + '|' + i + '"><span class="th"' + (img ? ' data-ti-img="' + esc(f.ref) + '"' : '') + '>' + (img ? '' : ic) + '</span>' + esc(f.name) + '<span class="em">' + kb(f.size) + '</span></button>';
  }).join('') + arr(x.skipped).map(function(k){ return '<span class="f" style="cursor:default"><span class="th">⚠️</span>' + esc(k.name) + '<span class="em">' + esc(k.why) + '</span></span>'; }).join('') + '</div>';
}
function options(x){
  var ch = S.ch || { jobs: [], bids: [], leads: [] }, h = '<option value="">Attach to job / bid / lead…</option>';
  var c = arr(x.cands); if (c.length) h += '<optgroup label="Named in the text">' + c.map(function(k){ return '<option value="' + esc(k.kind + '|' + k.id) + '">' + esc((KIND[k.kind] || '') + ': ' + k.title) + '</option>'; }).join('') + '</optgroup>';
  h += '<optgroup label="Jobs">' + arr(ch.jobs).map(function(j){ return '<option value="job|' + esc(j.id) + '">' + esc(j.name) + (j.po ? ' · PO ' + esc(j.po) : '') + (j.street ? ' · ' + esc(j.street) : '') + '</option>'; }).join('') + '</optgroup>';
  h += '<optgroup label="Bid jobs">' + arr(ch.bids).map(function(b){ return '<option value="bid|' + esc(b.id) + '">' + esc(b.title) + (b.po ? ' · PO ' + esc(b.po) : '') + '</option>'; }).join('') + '</optgroup>';
  h += '<optgroup label="Leads">' + arr(ch.leads).map(function(l){ return '<option value="lead|' + esc(l.id) + '">' + esc(l.name) + (l.street ? ' · ' + esc(l.street) : '') + '</option>'; }).join('') + '</optgroup>';
  return h + '<optgroup label="Other"><option value="general|general">General files</option></optgroup>';
}
function card(x){
  var un = x.status === 'unfiled', said = s(x.text), ctx = arr(x.ctx);
  var h = '<div class="card' + (un ? ' un' : '') + '" data-ti-card="' + esc(x.id) + '"><div><span class="who">' + esc(x.by && x.by.name || 'Staff') + '</span> <span class="em">· ' + esc(when(x.at)) + ' · ' + arr(x.files).length + ' file' + (arr(x.files).length === 1 ? '' : 's') + '</span></div>'
    + (said ? '<div class="said">' + esc(said) + '</div>' : '<div class="em">(no words with the files)</div>')
    + (ctx.length ? '<div class="em">Earlier: ' + ctx.map(function(c){ return '“' + esc(c.body) + '”'; }).join(' · ') + '</div>' : '')
    + fileTiles(x) + '<div>' + targetLine(x) + '</div><div class="acts">';
  if (un) h += '<select data-ti-pick="' + esc(x.id) + '">' + options(x) + '</select><button type="button" class="btn" data-ti-done="' + esc(x.id) + '">✓ Not needed</button>';
  else if (x.status === 'filed' && x.target && x.target.kind === 'job') h += arr(x.inDocs).length ? '<span class="em">In the job\'s Documents (not shared — share it there when the customer should see it)</span>' : '<button type="button" class="btn" data-ti-docs="' + esc(x.id) + '">＋ Add to the job\'s Documents</button><span class="em">🔒 staff only until shared</span>';
  return h + '<span class="msg" data-ti-msg="' + esc(x.id) + '"></span></div></div>';
}
function draw(){
  var o = D.getElementById('gc-ti'); if (!o) return;
  var open = S.items.filter(function(x){ return x.status === 'unfiled'; }), filed = S.items.filter(function(x){ return x.status !== 'unfiled'; });
  var job = S.pid ? ((W._crm && W._crm.projects) || []).filter(function(p){ return p && String(p.id) === S.pid; })[0] : null;
  o.querySelector('.hd b').textContent = '📱 Texted in' + (S.pid ? ' — ' + s(job && job.name || 'this job') : '');
  o.querySelector('.tabs').innerHTML = S.pid ? '' : '<button type="button" data-ti-tab="open" class="' + (S.tab === 'open' ? 'on' : '') + '">To file (' + open.length + ')</button><button type="button" data-ti-tab="filed" class="' + (S.tab === 'filed' ? 'on' : '') + '">Filed (' + filed.length + ')</button>';
  var list = S.pid ? S.items : S.tab === 'open' ? open : filed;
  o.querySelector('.bd').innerHTML = (S.err ? '<div class="warn">' + esc(S.err) + '</div>' : '')
    + '<div class="note">' + (S.pid ? 'Files texted to the GrayCo number that went on this job. 🔒 Staff only until added to the job\'s Documents and shared.' : 'Photos, PDFs and files GrayCo staff texted to the GrayCo number. Ones the text did not name exactly wait here — open each file and attach it. Tip: put the PO or street address in the text (e.g. “214 Lakeview”).') + '</div>'
    + (S.busy && !S.items.length ? '<div class="em">Loading…</div>' : list.length ? list.map(card).join('') : '<div class="em" data-ti-empty>' + (S.tab === 'open' && !S.pid ? 'Nothing waiting to be filed.' : 'Nothing here yet.') + '</div>');
  thumbs(o);
}
function url(ref){ if (S.urls[ref]) return Promise.resolve(S.urls[ref]); if (typeof W._gcFileUrl !== 'function') return Promise.reject(new Error('the file store is not ready')); return Promise.resolve(W._gcFileUrl(ref)).then(function(u){ S.urls[ref] = u; return u; }); }
function thumbs(o){ Array.prototype.forEach.call(o.querySelectorAll('[data-ti-img]'), function(el){ var ref = el.getAttribute('data-ti-img'); url(ref).then(function(u){ el.style.backgroundImage = 'url("' + String(u).replace(/"/g, '%22') + '")'; }, function(){ el.textContent = '🖼️'; }); }); }
function msg(id, t){ var m = D.querySelector('#gc-ti [data-ti-msg="' + id + '"]'); if (m) m.textContent = t; }
function load(){
  S.busy = true; draw();
  return api('?list=1' + (S.pid ? '&pid=' + encodeURIComponent(S.pid) + '&choices=0' : '')).then(function(j){ S.items = arr(j.items); if (j.choices) S.ch = j.choices; S.busy = false; S.err = ''; draw(); return S; },
    function(e){ S.busy = false; S.err = 'Could not load: ' + s(e && e.message); draw(); return S; });
}
function find(id){ return S.items.filter(function(x){ return x.id === id; })[0]; }
function act(ev){
  var b = ev.target.closest && ev.target.closest('button'); if (!b) return;
  if (b.hasAttribute('data-ti-tab')) { S.tab = b.getAttribute('data-ti-tab'); draw(); return; }
  if (b.hasAttribute('data-ti-f')) { var p = b.getAttribute('data-ti-f').split('|'), x = find(p[0]), f = x && arr(x.files)[+p[1]]; if (!f) return;
    var w = null; try { w = W.open('', '_blank'); } catch (e) {}
    url(f.ref).then(function(u){ if (w) w.location.href = u; else W.location.href = u; }, function(e){ if (w) try { w.close(); } catch (e2) {} msg(p[0], 'Could not open the file: ' + s(e && e.message)); }); return; }
  if (b.hasAttribute('data-ti-done')) { var id = b.getAttribute('data-ti-done'); b.disabled = true; msg(id, 'Saving…'); api('', { op: 'done', id: id }).then(load, function(e){ b.disabled = false; msg(id, s(e && e.message)); }); return; }
  if (b.hasAttribute('data-ti-docs')) { toDocs(b.getAttribute('data-ti-docs'), b); }
}
function pick(ev){
  var sel = ev.target; if (!sel || !sel.hasAttribute || !sel.hasAttribute('data-ti-pick') || !sel.value) return;
  var id = sel.getAttribute('data-ti-pick'), v = sel.value.split('|'), title = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : '';
  sel.disabled = true; msg(id, 'Attaching…');
  api('', { op: 'attach', id: id, kind: v[0], targetId: v.slice(1).join('|'), title: title }).then(function(){ msg(id, '✓ Attached'); return load(); }, function(e){ sel.disabled = false; msg(id, 'Not attached: ' + s(e && e.message)); });
}
/* ＋ Add to the job's Documents: ref-only documents (no file copied into the job record), portalShare false = not shared */
function toDocs(id, b){
  var x = find(id); if (!x || !x.target || x.target.kind !== 'job') return;
  b.disabled = true; msg(id, 'Adding…');
  var by = ''; try { by = localStorage.getItem('grayco_user') || ''; } catch (e) {}
  Promise.resolve(typeof W._gcRecIDBget === 'function' ? W._gcRecIDBget('projectDocs') : null).then(function(d){ return Array.isArray(d) ? d : ((W._crm && W._crm.projectDocs) || []).slice(); }).then(function(docs){
    var ids = [];
    arr(x.files).forEach(function(f, i){
      var did = 'DOC' + Date.now().toString(36) + 'ti' + i;
      if (docs.some(function(d){ return d && d.ref === f.ref && String(d.pid) === String(x.target.id); })) return;
      ids.push(did);
      docs.push({ id: did, pid: x.target.id, cat: /^image\//.test(s(f.type)) ? 'Photo' : /plan|drawing/i.test(s(x.text)) ? 'Plans/Drawings' : 'Other', name: f.name, size: f.size || 0, type: f.type || 'application/octet-stream',
        ref: f.ref, uploaded: new Date().toISOString().slice(0, 10), by: by || s(x.by && x.by.name), confirmed: false, portalShare: false, source: 'text', textinId: x.id, note: s(x.text).slice(0, 200) });
    });
    try { if (W._gcApplySync) W._gcApplySync('projectDocs', docs); } catch (e) {}
    try { if (W._supaUpsert) W._supaUpsert('projectDocs', docs); } catch (e) {}
    try { if (W._gcRecIDBput) W._gcRecIDBput('projectDocs', docs); } catch (e) {}
    return api('', { op: 'docs', id: id, docIds: ids });
  }).then(function(){ msg(id, '✓ In the job\'s Documents (not shared)'); return load(); }, function(e){ b.disabled = false; msg(id, 'Not added: ' + s(e && e.message)); });
}
function open(o){ o = o || {}; S.pid = s(o.pid); S.tab = o.tab || 'open'; S.items = []; shell(); return load(); }
W._gcTextIn = { open: open, state: function(){ return { items: S.items.length, open: S.items.filter(function(x){ return x.status === 'unfiled'; }).length, pid: S.pid, err: S.err }; } };

/* the Office To-Do the server makes for an unsure text: its one button */
var prevHook = W._gcTodoStoredHook;
W._gcTodoStoredHook = function(o, t){
  if (typeof prevHook === 'function') { try { prevHook(o, t); } catch (e) {} }
  if (t && t.kind === 'textin') { o.act = { l: '📱 Open Texted in', f: function(){ open({}); } }; o.cat = o.cat || 'office'; }
};
/* crm…/?textin=1 (the To-Do's link) */
try { if (/[?&]textin=1\b/.test(W.location.search)) W.addEventListener('load', function(){ open({}); }); } catch (e) {}
/* a "📱 Texted in" button beside a job's "Documents (n)" heading — placed by a local look at the page (no cloud call) */
function jobBtn(){
  var h = D.getElementById('_jobDocs'); if (!h || h.querySelector('[data-ti-jobbtn]')) return;
  var pid = s(W._gcOpenPid); if (!pid) return;
  css();
  var b = D.createElement('button'); b.type = 'button'; b.setAttribute('data-ti-jobbtn', '1'); b.textContent = '📱 Texted in';
  b.title = 'Files staff texted to the GrayCo number for this job';
  b.onclick = function(ev){ ev.stopPropagation(); open({ pid: s(W._gcOpenPid) || pid }); };
  var lbl = h.querySelector('b'); if (lbl && lbl.parentNode === h) h.insertBefore(b, lbl.nextSibling); else h.appendChild(b);
}
setInterval(function(){ try { jobBtn(); } catch (e) {} }, 2500);
try { console.log('[GC] 📱 Texted in — files staff text to the GrayCo number (patch TEXTIN) — _gcTextIn.open()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
</script>"""

src = open(path, encoding='utf-8').read()
if MARK in src:
    print('TEXTIN: already patched'); sys.exit(0)
n = src.count(ANCHOR)
assert n == 1, ('TEXTIN anchor count != 1', n)
src = src.replace(ANCHOR, ANCHOR + BLOCK)
open(path, 'w', encoding='utf-8').write(src)
print('TEXTIN: patched (1 block)')
