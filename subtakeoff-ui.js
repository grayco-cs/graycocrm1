/* subtakeoff-ui.js — patch SUBTKVIEW (owner 12/15): 📐 THEIR TAKEOFF in the CRM (staff by role, read only).
   Where: 🏗 Bid portal → a job → 📊 Sub bids (📊 All bids): a "📐 Subs' takeoffs" bar under the project line (every sub who measured
   or kept a material list on this job's plans), and "📐 Their takeoff" on each bid row whose sub has one. Console: window._gcSubTk.open(jobId, subId)
   One sub's own work on the bid job's plans: measurements with their labels and the scale each was measured at, highlights and text
   notes, the job notes and the material list (waste % and the quantity with waste) — exactly as the sub saved them; nothing is worked
   out, priced or changed here. ⬇ Notes (PDF / CSV) and material list (PDF / CSV) through /planmeasure-core.js, the same files the sub gets.
   The data comes only from bid-hub ?subtakeoffs= (Owners / admins, Executives, the office, estimators, the job's PM; anyone else gets a
   403 and sees nothing here). Read only: no save, no stamp, nothing the sub can see. No timers, no polling. */
(function(W){
'use strict';
if (W._gcSubTk) return;
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC SUBTKVIEW]', e && e.message || e); } catch (x) {} }
function isMk(m){ var C = W.GCPMCore; return C && C.isMark ? C.isMark(m) : m.type === 'note' || m.type === 'highlight'; }   /* patch PLANMARK */
function core(){ return W.GCPMCore || null; }
function fn(path){
  var S = W._gcSys; if (S && S.fn) return S.fn(path);
  return W.fetch('/.netlify/functions/' + path, { method: 'GET', cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) { var e = new Error(j.error || ('The server answered ' + r.status)); e.status = r.status; throw e; } return j; }); });
}
function when(t){ if (!t) return ''; try { return new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(t); } }
function subName(x){ return s(x && (x.company || x.name || x.email)) || 'Sub'; }
function jobTitle(jobId){ try { var S = W._gcSys; var l = S && S.bp && S.bp.jobs ? arr(S.bp.jobs()) : []; var j = l.filter(function(y){ return y && y.id === jobId; })[0]; return s(j && j.title); } catch (e) { return ''; } }

var LIST = {};   /* jobId → { subs, at } | { denied } | { err } — read again when the bids sheet is drawn more than a minute later (no timer) */
var UI = { jobId: '', subId: '', data: null, err: '' };

function css(){
  if (D.getElementById('gc-subtk-css')) return;
  var st = D.createElement('style'); st.id = 'gc-subtk-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = ''
    + '.subtk-bar{border:1px solid #e5e7eb;background:#f9fafb;border-radius:10px;padding:8px 10px;margin:8px 0;display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:13px}'
    + '.subtk-bar b{margin-right:4px}.subtk-bar button,.subtk-row{border:1px solid #d1d5db;background:#fff;color:#1f2937;border-radius:8px;padding:5px 10px;font:600 12.5px Inter,system-ui,Arial,sans-serif;cursor:pointer;min-height:32px}'
    + '.subtk-bar button:hover,.subtk-row:hover{background:#f3f4f6}'
    + '#gc-subtk{position:fixed;inset:0;z-index:100500;background:#fff;color:#1f2937;overflow:auto;font:14px/1.45 Inter,system-ui,Arial,sans-serif;-webkit-text-size-adjust:100%}'
    + '#gc-subtk *{box-sizing:border-box}#gc-subtk .tk-in{max-width:1200px;margin:0 auto;padding:14px 16px 60px}'
    + '#gc-subtk .tk-top{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start;justify-content:space-between;border-bottom:1px solid #e5e7eb;padding-bottom:10px;margin-bottom:12px}'
    + '#gc-subtk h2{margin:0;font-size:19px;line-height:1.25}#gc-subtk h3{margin:18px 0 6px;font-size:15.5px}#gc-subtk h4{margin:12px 0 4px;font-size:14px}'
    + '#gc-subtk .mut{color:#6b7280;font-size:12.5px}#gc-subtk .ro{display:inline-block;background:#f3f4f6;border:1px solid #d1d5db;border-radius:999px;padding:1px 9px;font-size:11.5px;font-weight:700;color:#374151;margin-left:6px;vertical-align:middle}'
    + '#gc-subtk button{border:1px solid #d1d5db;background:#fff;color:#1f2937;border-radius:8px;padding:7px 11px;font:600 13px Inter,system-ui,Arial,sans-serif;cursor:pointer;min-height:36px}'
    + '#gc-subtk button:hover{background:#f9fafb}#gc-subtk .acts{display:flex;gap:6px;flex-wrap:wrap}'
    + '#gc-subtk .wrap{overflow-x:auto;border:1px solid #e5e7eb;border-radius:10px;max-width:100%}'
    + '#gc-subtk table{border-collapse:collapse;width:100%;min-width:560px}#gc-subtk th,#gc-subtk td{border-bottom:1px solid #e5e7eb;padding:6px 8px;text-align:left;vertical-align:top;font-size:13px}'
    + '#gc-subtk th{background:#f9fafb;font-size:12px;color:#4b5563}#gc-subtk td.n{text-align:right;white-space:nowrap}'
    + '#gc-subtk .kind{display:inline-block;border-radius:999px;padding:0 8px;font-size:11.5px;font-weight:700;background:#ecfdf5;color:#166534}'
    + '#gc-subtk .kind.hl{background:#fef9c3;color:#854d0e}#gc-subtk .kind.nt{background:#f3f4f6;color:#374151}'
    + '#gc-subtk .notes{white-space:pre-wrap;border:1px solid #e5e7eb;background:#f9fafb;border-radius:10px;padding:8px 10px}'
    + '@media (max-width:640px){#gc-subtk .tk-in{padding:12px 12px 50px}#gc-subtk h2{font-size:17px}#gc-subtk table{min-width:0}#gc-subtk thead{display:none}'
    + '#gc-subtk tr{display:block;border-bottom:1px solid #e5e7eb;padding:6px 4px}#gc-subtk td{display:block;border:0;padding:1px 4px}#gc-subtk td.n{text-align:left}'
    + '#gc-subtk td[data-l]:before{content:attr(data-l) ": ";color:#6b7280;font-size:11.5px;font-weight:600}#gc-subtk td[data-l]:empty{display:none}}';
  D.head.appendChild(st);
}

/* ── the bar on 📊 All bids (W._gcBidEst draw → paint) ── */
function paint(box, jobId){
  jobId = s(jobId); if (!box || !jobId) return;
  css();
  var c = LIST[jobId];
  if (c && !c.loading && !c.denied && Date.now() - (c.at || 0) > 60000) c = null;
  if (!c) { LIST[jobId] = { loading: true, at: Date.now() }; fn('bid-hub?subtakeoffs=' + encodeURIComponent(jobId)).then(function(r){ LIST[jobId] = { subs: arr(r && r.subs), at: Date.now() }; redraw(jobId); },
    function(e){ LIST[jobId] = e && (e.status === 403 || /only an owner/i.test(s(e.message))) ? { denied: true } : { err: s(e && e.message) || 'Could not load the subs\' takeoffs.', at: Date.now() }; redraw(jobId); }); return; }
  if (c.loading || c.denied) return;   /* not this person's to see: nothing shown */
  var old = box.querySelector('[data-subtk-bar]'); if (old) old.remove();
  var bar = D.createElement('div'); bar.className = 'subtk-bar'; bar.setAttribute('data-subtk-bar', jobId);
  if (c.err) bar.innerHTML = '<b>📐 Subs\' takeoffs</b><span class="mut">' + esc(c.err) + '</span>';
  else if (!c.subs.length) bar.innerHTML = '<b>📐 Subs\' takeoffs</b><span class="mut" style="color:#6b7280">No sub has measured or made a material list on these plans yet.</span>';
  else bar.innerHTML = '<b>📐 Subs\' takeoffs (' + c.subs.length + ')</b>' + c.subs.map(function(x){
    return '<button type="button" data-subtk-open="' + esc(x.id) + '" title="' + esc([x.items + ' measurement / note' + (x.items === 1 ? '' : 's'), x.rows + ' list row' + (x.rows === 1 ? '' : 's'), when(x.updatedAt)].join(' · ')) + '">📐 ' + esc(subName(x)) + '</button>'; }).join('');
  var at = box.querySelector('[data-be-proj]'); if (at && at.parentNode) at.parentNode.insertBefore(bar, at.nextSibling); else box.insertBefore(bar, box.firstChild ? box.firstChild.nextSibling : null);
  /* 📐 Their takeoff on each bid row whose sub (by e-mail) has one */
  if (c.subs && c.subs.length) Array.prototype.slice.call(box.querySelectorAll('tr[data-be-bid]')).forEach(function(tr){
    if (tr.querySelector('[data-subtk-row]')) return;
    var txt = low(tr.textContent), hit = c.subs.filter(function(x){ return x.email && txt.indexOf(low(x.email)) > -1; })[0]; if (!hit) return;
    var acts = tr.querySelector('.acts'); if (!acts) return;
    var b = D.createElement('button'); b.type = 'button'; b.className = 'b subtk-row'; b.setAttribute('data-subtk-row', hit.id); b.setAttribute('data-subtk-open', hit.id); b.textContent = '📐 Their takeoff';
    acts.appendChild(b);
  });
  if (!box.__subtk) { box.__subtk = 1; box.addEventListener('click', function(ev){ var t = ev.target && ev.target.closest ? ev.target.closest('[data-subtk-open]') : null; if (!t) return; ev.preventDefault(); ev.stopPropagation(); open(box.getAttribute('data-subtk-job') || jobId, t.getAttribute('data-subtk-open')); }, true); }
  box.setAttribute('data-subtk-job', jobId);
}
function redraw(jobId){
  var box = D.querySelector('[data-subtk-host]') || (function(){ var l = D.querySelectorAll('[data-be-proj]'); return l.length ? l[l.length - 1].parentNode : null; })();
  if (box) paint(box, jobId);
}

/* ── the read-only view ── */
function open(jobId, subId){
  UI.jobId = s(jobId); UI.subId = s(subId); UI.data = null; UI.err = '';
  css(); draw();
  return fn('bid-hub?subtakeoffs=' + encodeURIComponent(UI.jobId) + '&sub=' + encodeURIComponent(UI.subId)).then(function(r){ UI.data = r; draw(); return r; },
    function(e){ UI.err = s(e && e.message) || 'Could not load this takeoff.'; draw(); return null; });
}
function close(){ var o = D.getElementById('gc-subtk'); if (o) o.remove(); D.removeEventListener('keydown', onKey); }
function onKey(e){ if (e.key === 'Escape' && !D.querySelector('.gcpm')) close(); }
function shell(){
  var o = D.getElementById('gc-subtk');
  if (!o) { o = D.createElement('div'); o.id = 'gc-subtk'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Their takeoff'); D.body.appendChild(o);
    o.addEventListener('click', onClick); D.addEventListener('keydown', onKey); }
  return o;
}
/* patch PLANMARK (owner 12/23): the plan viewer in the CRM — a sub's marks and measurements on the plan (read only), and GrayCo's own mark-up
   (saved apart from every sub's, never shown to them). The viewer file loads on the first tap. */
var PMP = null;
function viewer(){ if (W.GCPlanMeasure) return Promise.resolve(W.GCPlanMeasure); if (!PMP) { PMP = new Promise(function(ok, no){ var x = D.createElement('script'); x.src = 'planmeasure.js'; x.onload = function(){ W.GCPlanMeasure ? ok(W.GCPlanMeasure) : no(new Error('The plan viewer did not load.')); }; x.onerror = function(){ no(new Error('The plan viewer did not load. Check the connection and try again.')); }; D.head.appendChild(x); }); PMP.catch(function(){ PMP = null; }); } return PMP; }
function openIn(o){ return viewer().then(function(PM){ var v = PM.open(Object.assign({ staff: true }, o)); v.root.style.zIndex = '100600'; v.root.classList.add('gcpm-staff'); v.root.setAttribute('data-gc-keep', '1'); return v; }); }
function say(m){ if (typeof W.showToast === 'function') W.showToast(m, 'error'); else warn(m); }
function openMarks(i){ var d = UI.data && arr(UI.data.docs)[i]; if (!d) return; if (!d.url) { say('This plan is not on the job any more, so their marks can only be read in the list.'); return; }
  openIn({ readOnly: true, ownerLabel: subName(UI.data.sub), jobName: jobTitle(UI.jobId), file: { name: d.file.name, type: d.file.type, url: d.url }, doc: { pages: d.pages, items: d.items } }).catch(function(e){ say(s(e && e.message)); }); }
/* ✏️ Mark up on a bid job's plan (📂 Manage, the job's / lead's plans): GrayCo's own notes on it */
function mark(o){ var S = W._gcSys, f = { name: s(o.name), type: s(o.type) || (/\.pdf$/i.test(s(o.name)) ? 'application/pdf' : '') };
  var api = function(b){ return S && S.fn ? S.fn('subportal', Object.assign({ jobId: s(o.jobId) }, b)) : Promise.reject(new Error('Sign in first.')); };
  var tk = function(op, x){ return api(Object.assign({ action: 'takeoffs', op: op, file: f }, x || {})); };
  return api({ action: 'file-url', fileRef: s(o.ref) }).then(function(r){ var u = s(r && r.file && r.file.url); if (!u) throw new Error('This plan could not be opened.');
    return openIn({ start: 'mark', file: { name: f.name, type: f.type, url: u }, jobName: jobTitle(o.jobId), load: function(){ return tk('get').then(function(x){ return x.doc || null; }); }, save: function(doc){ return tk('put', { doc: doc }); } }); })
    .catch(function(e){ say(s(e && e.message) || 'This plan could not be opened.'); }); }
var canMark = function(f){ return /\.(pdf|png|jpe?g|webp|gif)$/i.test(s(f && f.name)) || /pdf|image\//i.test(s(f && f.type)); };
function markBtn(jobId, f, cls){ return !f || !jobId || !(f.fileRef || f.ref) || !canMark(f) ? '' : '<button type="button" class="' + (cls || 'b') + '" data-gc-planmark="' + esc(jobId) + '" data-ref="' + esc(f.fileRef || f.ref) + '" data-name="' + esc(f.name) + '" data-type="' + esc(f.type) + '" title="Draw and write on this plan. Subs do not see it; the file stays as it is.">✏️ Mark up</button>'; }
D.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest ? ev.target.closest('[data-gc-planmark]') : null; if (!b || b.disabled) return; ev.preventDefault(); ev.stopPropagation(); b.disabled = true;
  mark({ jobId: b.getAttribute('data-gc-planmark'), ref: b.getAttribute('data-ref'), name: b.getAttribute('data-name'), type: b.getAttribute('data-type') }).then(function(){ b.disabled = false; }); }, true);
function kindOf(m){ var C = core(); return (C && C.TOOL_NAMES[m.type]) || m.type || ''; }
function scaleOf(m, pg){ if (isMk(m) || m.type === 'count') return ''; return s(m.scale) || s(pg && pg.label) || (pg && pg.ppf ? 'set' : 'no scale'); }
function draw(){
  var o = shell(), C = core(), d = UI.data, sub = d && d.sub, job = jobTitle(UI.jobId);
  var h = '<div class="tk-in"><div class="tk-top"><div><h2>📐 Their takeoff — ' + esc(sub ? subName(sub) : 'Sub') + '<span class="ro" data-subtk-ro>🔒 Read only</span></h2>'
    + '<div class="mut">' + esc([job, sub && sub.company && sub.name && sub.name !== sub.company ? sub.name : '', sub && sub.email].filter(Boolean).join(' · ')) + '</div>'
    + '<div class="mut">What this sub measured and noted on the bid plans, as they saved it. Nothing here changes their takeoff.</div></div>'
    + '<div class="acts"><button type="button" data-subtk="close">✕ Close</button></div></div>';
  if (UI.err) h += '<div style="color:#b91c1c" data-subtk-err>' + esc(UI.err) + '</div>';
  else if (!d) h += '<div class="mut">Loading…</div>';
  else {
    var docs = arr(d.docs), its0 = function(x){ return arr(x.items).filter(C && C.listed ? C.listed : function(){ return true; }); }, L = d.matList || { rows: [], notes: '' }, rows = arr(L.rows), nItems = docs.reduce(function(n, x){ return n + its0(x).length; }, 0);
    h += '<div class="acts" data-subtk-dl style="margin:4px 0 6px">'
      + '<button type="button" data-subtk-x="notes">⬇ Notes (PDF)</button><button type="button" data-subtk-x="notescsv">⬇ Notes (CSV)</button>'
      + '<button type="button" data-subtk-x="list">⬇ Material list (PDF)</button><button type="button" data-subtk-x="listcsv">⬇ Material list (CSV)</button></div>';
    h += '<h3>Measurements, highlights and notes <span class="mut">(' + nItems + ')</span></h3>';
    if (!nItems) h += '<div class="mut">None on the plans.</div>';
    docs.forEach(function(doc, di){
      var its = its0(doc).sort(function(a, b){ return (a.page || 0) - (b.page || 0); }), drawn = arr(doc.items).length - its.length; if (!its.length && !drawn) return;
      h += '<h4>📄 ' + esc(doc.file && doc.file.name) + (doc.updatedAt ? ' <span class="mut">· saved ' + esc(when(doc.updatedAt)) + '</span>' : '') + '</h4>'
        + (doc.url ? '<div class="acts" style="margin:2px 0 6px"><button type="button" data-subtk-plan="' + di + '">🖍 See it on the plan</button></div>' : '') + (drawn ? '<div class="mut" data-subtk-drawn>+ ' + drawn + ' drawn mark' + (drawn === 1 ? '' : 's') + (doc.url ? '' : ' (the plan is not on the job any more)') + '</div>' : '')
        + (its.length ? '<div class="wrap"><table data-subtk-items="' + esc(doc.file && doc.file.name) + '"><thead><tr><th>Sheet</th><th>Kind</th><th>Label</th><th>Quantity</th><th>Scale</th><th>Text / notes</th></tr></thead><tbody>'
        + its.map(function(m){ var pg = (doc.pages || {})[m.page] || {}, isN = isMk(m);
          var q = !C || isN ? '' : C.mainText(m, pg.ppf);
          return '<tr data-subtk-item="' + esc(m.id) + '"><td data-l="Sheet">' + esc(pg.sheet || ('Sheet ' + m.page)) + ' <span class="mut">p.' + esc(m.page) + '</span></td>'
            + '<td data-l="Kind"><span class="kind' + (m.type === 'highlight' ? ' hl' : m.type === 'note' ? ' nt' : '') + '">' + esc(kindOf(m)) + '</span></td>'
            + '<td data-l="Label">' + esc(m.name) + '</td><td data-l="Quantity" class="n">' + esc(q) + '</td><td data-l="Scale">' + esc(scaleOf(m, pg)) + '</td>'
            + '<td data-l="Notes">' + esc([isN ? s(m.text) : '', s(m.note)].filter(Boolean).join(' — ')) + '</td></tr>'; }).join('')
        + '</tbody></table></div>' : '');
    });
    h += '<h3>Job notes</h3>' + (s(L.notes) ? '<div class="notes" data-subtk-jobnotes>' + esc(L.notes) + '</div>' : '<div class="mut">None.</div>');
    h += '<h3>Material list <span class="mut">(' + rows.length + ')</span></h3>';
    if (!rows.length) h += '<div class="mut">Nothing on their list.</div>';
    else h += '<div class="wrap"><table data-subtk-list><thead><tr><th>Item / material</th><th>Qty</th><th>Unit</th><th>Waste %</th><th>With waste</th><th>Notes</th><th>From</th></tr></thead><tbody>'
      + rows.map(function(r){ var sr = r.src || {}, ww = C ? C.withWaste(r) : r.qty;
        return '<tr><td data-l="Item">' + esc(r.item) + '</td><td data-l="Qty" class="n">' + esc(r.qty == null ? '' : (C ? C.num(+r.qty || 0) : r.qty)) + '</td><td data-l="Unit">' + esc(r.unit) + '</td>'
          + '<td data-l="Waste %" class="n">' + esc(+r.waste ? r.waste + '%' : '') + '</td><td data-l="With waste" class="n" data-subtk-ww>' + esc(+r.waste ? (C ? C.num(ww) : ww) + ' ' + s(r.unit) : '') + '</td>'
          + '<td data-l="Notes">' + esc(r.notes) + '</td><td data-l="From">' + esc(sr.file ? sr.file + ' · ' + (sr.label || ('page ' + sr.page)) : '') + '</td></tr>'; }).join('')
      + '</tbody></table></div>';
    if (L.updatedAt) h += '<div class="mut" style="margin-top:4px">List saved ' + esc(when(L.updatedAt)) + '</div>';
  }
  o.innerHTML = h + '</div>';
}
function fileName(kind, ext){ var d = UI.data || {}; return (subName(d.sub) + ' - ' + (jobTitle(UI.jobId) || 'bid job') + ' - ' + kind).replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) + '.' + ext; }
function save(text, name, type){
  var bytes = type === 'application/pdf' ? (function(){ var u = new Uint8Array(text.length); for (var i = 0; i < text.length; i++) u[i] = text.charCodeAt(i) & 255; return u; })() : text;
  var url = URL.createObjectURL(new Blob([bytes], { type: type })), a = D.createElement('a'); a.href = url; a.download = name; D.body.appendChild(a); a.click(); a.remove();
  W.__gcSubTkLast = { name: name, type: type, text: typeof text === 'string' ? text : '' };
  var T = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout; T.call(W, function(){ URL.revokeObjectURL(url); }, 4000);
}
function onClick(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-subtk],[data-subtk-x],[data-subtk-plan]') : null; if (!t) return;
  if (t.hasAttribute('data-subtk-plan')) return openMarks(+t.getAttribute('data-subtk-plan'));
  if (t.getAttribute('data-subtk') === 'close') return close();
  var x = t.getAttribute('data-subtk-x'), C = core(), d = UI.data; if (!x || !d) return;
  if (!C) { UI.err = 'The download helper did not load. Reload the page and try again.'; draw(); return; }
  var who = subName(d.sub), opt = { job: jobTitle(UI.jobId), who: who };
  try {
    if (x === 'notes') save(C.notesPdf(d.docs, d.matList, Object.assign({ title: who + ' — plan notes', sub: 'this sub\'s notes, markups and measurements (no plan sheets)' }, opt)), fileName('notes', 'pdf'), 'application/pdf');
    else if (x === 'notescsv') save(C.notesCsv(d.docs), fileName('notes', 'csv'), 'text/csv');
    else if (x === 'list') save(C.listPdf(d.matList, Object.assign({ title: who + ' — material list', sub: 'this sub\'s own quantities (waste % as they set it)' }, opt)), fileName('material list', 'pdf'), 'application/pdf');
    else if (x === 'listcsv') save(C.listCsv(d.matList), fileName('material list', 'csv'), 'text/csv');
  } catch (e) { warn(e); }
}

W._gcPlanMark = { open: mark, btn: markBtn };   /* patch PLANMARK */
W._gcSubTk = { paint: paint, open: open, close: close, _ui: UI, _list: LIST, reset: function(jobId){ if (jobId) delete LIST[s(jobId)]; else LIST = W._gcSubTk._list = {}; } };
})(window);
