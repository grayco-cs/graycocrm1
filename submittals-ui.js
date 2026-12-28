/* submittals-ui.js — patch SUBMITTALS: the SUBMITTAL LOG in the CRM (index.html loads /submittal-core.js + /submittals-ui.js).
   Doors: 🧰 Job tools → 📑 Submittals (desk + phone), the link crm…/#submittals (my overdue / ball-in-court list) and
   #submittals=<job id>:<submittal id> (what a staff bell / push opens).
   One panel per job: 📋 Log (numbers by spec section, type, sub, required by — from the schedule when linked —, status, ball in court,
   revisions, reviewer, files, history), 📍 Plan pins (a plan sheet with every pinned submittal as a dot in its status color; click a dot
   to open it; "📍 Pin on plan" places one), ⏰ My list (overdue / waiting on GrayCo / the reviewer / a sub, every job I run).
   Plan sheets on main: 📐 Plan sets (big files, /.netlify/functions/bigplans) and the job's PDF / picture documents; pdf.js comes from
   /planbuilder/vendor/pdfjs. A pin = sheet id + x / y (0..1) + optional PlanBuilder element id / room — the same pin PlanBuilder 3D can
   show later (window._gcSubmittals.pins(pid) or the server's op 'pins').
   No browser dialogs (in-page toasts / confirms), no navy, no timers that poll the cloud (only a DOM paint for the button).
   API: window._gcSubmittals = { open(pid, id), mine(), pins(pid), _state } */
(function(W){
'use strict';
if (W._gcSubmittals) return;
var D = W.document, C = W.GCSubmittals;
if (!C) return;
var FN = '/.netlify/functions/submittals', ACC = '#7c3aed';
var SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function day(v){ var t = C.ymd(v); if (!t) return '—'; var d = new Date(t + 'T12:00:00'); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function when(v){ var d = new Date(s(v)); return isNaN(d) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
function post(url, body){
  return W.fetch(url, { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { ok: false, error: r.status === 404 ? 'The submittal log is not on this site yet.' : 'The server answered ' + r.status + '.' }; } if (!r.ok || j.ok === false) throw new Error(j.error || ('The server answered ' + r.status + '.')); return j; }); });
}
function api(body){ return post(FN, body); }
function toast(m, bad){
  try { if (!bad && typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {}
  var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status'); t.className = 'gcsm-toast' + (bad ? ' bad' : ''); t.textContent = m;
  D.body.appendChild(t); ST.call(W, function(){ try { t.remove(); } catch (e) {} }, 4200);
}
function crm(){ return W._crm || {}; }
function proj(pid){ return arr(crm().projects).filter(function(p){ return p && s(p.id) === s(pid); })[0] || null; }

function css(){
  if (D.getElementById('gcsm-css')) return;
  var st = D.createElement('style'); st.id = 'gcsm-css';
  st.textContent = [
    '#gcsm-ov{position:fixed;inset:0;z-index:100060;background:rgba(17,24,39,.45);display:flex;justify-content:center;align-items:stretch;font:14px Inter,Arial,sans-serif;color:#111827}',
    '#gcsm-ov .gcsm-box{background:#fff;width:min(1180px,100vw);max-width:100vw;display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.25);overflow:hidden}',
    '#gcsm-ov .gcsm-hd{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #e5e7eb;border-top:4px solid ' + ACC + '}',
    '#gcsm-ov .gcsm-hd h2{margin:0;font-size:17px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#gcsm-ov .gcsm-tabs{display:flex;gap:6px;padding:8px 16px;border-bottom:1px solid #f1f5f9;flex-wrap:wrap}',
    '#gcsm-ov button{font:600 13px Inter,Arial,sans-serif;border:1px solid #d1d5db;background:#fff;color:#111827;border-radius:8px;padding:7px 11px;cursor:pointer;min-height:36px}',
    '#gcsm-ov button.pri{background:' + ACC + ';border-color:' + ACC + ';color:#fff}#gcsm-ov button.on{background:#f5f3ff;border-color:' + ACC + ';color:#4c1d95}',
    '#gcsm-ov button.red{color:#b91c1c;border-color:#fca5a5}#gcsm-ov button:disabled{opacity:.5;cursor:default}',
    '#gcsm-ov .gcsm-body{flex:1;overflow:auto;padding:14px 16px 40px}',
    '#gcsm-ov .gcsm-split{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:14px;align-items:start}',
    '#gcsm-ov .gcsm-row{display:grid;grid-template-columns:auto 1fr auto;gap:4px 10px;align-items:center;padding:9px 10px;border:1px solid #e5e7eb;border-radius:10px;margin-bottom:6px;cursor:pointer;background:#fff}',
    '#gcsm-ov .gcsm-row:hover,#gcsm-ov .gcsm-row.sel{border-color:' + ACC + ';background:#faf5ff}',
    '#gcsm-ov .gcsm-num{font:700 13px ui-monospace,Menlo,Consolas,monospace;white-space:nowrap}',
    '#gcsm-ov .gcsm-t{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis}',
    '#gcsm-ov .gcsm-m{color:#6b7280;font-size:12px}',
    '#gcsm-ov .gcsm-chip{display:inline-block;border-radius:999px;padding:2px 9px;font:700 11.5px Inter,Arial,sans-serif;color:#fff;white-space:nowrap}',
    '#gcsm-ov .gcsm-late{color:#b91c1c;font-weight:700}',
    '#gcsm-ov .gcsm-card{border:1px solid #e5e7eb;border-radius:12px;padding:12px 14px;background:#fff;margin-bottom:12px}',
    '#gcsm-ov .gcsm-card h3{margin:0 0 8px;font-size:15px}',
    '#gcsm-ov label.f{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#374151;font-weight:600;margin-bottom:8px}',
    '#gcsm-ov input,#gcsm-ov select,#gcsm-ov textarea{font:14px Inter,Arial,sans-serif;border:1px solid #d1d5db;border-radius:8px;padding:7px 9px;color:#111827;background:#fff;min-height:36px;box-sizing:border-box;width:100%}',
    '#gcsm-ov .gcsm-g2{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}',
    '#gcsm-ov .gcsm-acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}',
    '#gcsm-ov .gcsm-filt{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;align-items:center}#gcsm-ov .gcsm-filt input,#gcsm-ov .gcsm-filt select{width:auto;flex:1;min-width:140px}',
    '#gcsm-ov .gcsm-sheet{position:relative;display:inline-block;max-width:100%;border:1px solid #d1d5db;border-radius:8px;overflow:hidden;background:#f9fafb;line-height:0}',
    '#gcsm-ov .gcsm-sheet canvas,#gcsm-ov .gcsm-sheet img{display:block;max-width:100%;height:auto}',
    '#gcsm-ov .gcsm-sheet.place{cursor:crosshair;outline:3px dashed ' + ACC + ';outline-offset:-3px}',
    '#gcsm-ov .gcsm-pin{position:absolute;width:22px;height:22px;margin:-22px 0 0 -11px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45);cursor:pointer;padding:0;min-height:0}',
    '#gcsm-ov .gcsm-pin span{display:block;transform:rotate(45deg);font:700 9px Inter,Arial,sans-serif;color:#fff;line-height:18px;text-align:center}',
    '#gcsm-ov .gcsm-pin.new{background:' + ACC + '!important;animation:gcsmp 1s infinite alternate}@keyframes gcsmp{to{box-shadow:0 0 0 6px rgba(124,58,237,.25)}}',
    '#gcsm-ov .gcsm-legend{display:flex;gap:10px;flex-wrap:wrap;font-size:12px;color:#374151;margin:8px 0}#gcsm-ov .gcsm-legend i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px;vertical-align:-1px}',
    '#gcsm-ov .gcsm-hist{font-size:12px;color:#4b5563;border-top:1px solid #f1f5f9;padding:4px 0}',
    '#gcsm-ov .gcsm-empty{color:#6b7280;padding:18px;text-align:center;border:1px dashed #d1d5db;border-radius:10px}',
    '#gcsm-ov .gcsm-grp h4{margin:12px 0 6px;font-size:14px}',
    '#gcsm-ov .gcsm-ask{background:#fefce8;border:1px solid #fde68a;border-radius:10px;padding:10px;margin-top:8px}',
    '.gcsm-toast{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483300;background:#fff;color:#111827;border:1px solid #e5e7eb;padding:10px 16px;border-radius:10px;font:600 14px Inter,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:calc(100vw - 32px)}',
    '.gcsm-toast.bad{background:#fef2f2;color:#991b1b;border-color:#fca5a5}',
    '@media (max-width:820px){#gcsm-ov .gcsm-split{grid-template-columns:1fr}#gcsm-ov .gcsm-g2{grid-template-columns:1fr}#gcsm-ov .gcsm-body{padding:12px 16px 90px}#gcsm-ov .gcsm-hd{padding:10px 16px}#gcsm-ov .gcsm-row{grid-template-columns:1fr auto}#gcsm-ov .gcsm-row .gcsm-num{grid-column:1/-1}}'
  ].join('\n');
  D.head.appendChild(st);
}

/* ── state ── */
var S = { pid: '', tab: 'log', data: null, sel: '', err: '', busy: false, filt: { q: '', st: 'live' }, mine: null, mineScope: '', sheet: null, sheets: null, place: null, newOpen: false, ask: null };
function item(id){ return arr(S.data && S.data.items).filter(function(x){ return x.id === id; })[0] || null; }
function chip(x){ return '<span class="gcsm-chip" style="background:' + esc(x.color || C.STATUS_COLOR[x.status] || '#64748b') + '">' + esc(x.statusLabel || C.STATUS_LABEL[x.status] || '') + '</span>'; }
function ballTxt(b, x){ return b === 'sub' ? '⚾ ' + (s(x && x.subName) || 'Sub') : b === 'gc' ? '⚾ GrayCo' : b === 'reviewer' ? '⚾ ' + (s(x && x.reviewer) || 'Reviewer') : ''; }

function open(pid, id){
  css(); if (s(pid) !== S.pid) { DOCS = {}; DRAWN = {}; } S.pid = s(pid); S.sel = s(id); S.tab = pid ? 'log' : 'mine'; S.data = null; S.err = ''; S.sheet = null; S.sheets = null; S.place = null; S.newOpen = false; S.ask = null;
  var ov = D.getElementById('gcsm-ov'); if (ov) ov.remove();
  ov = D.createElement('div'); ov.id = 'gcsm-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Submittal log');
  ov.innerHTML = '<div class="gcsm-box"><div class="gcsm-hd"><h2 data-sm="title">📑 Submittals</h2><button type="button" data-sm-a="close" aria-label="Close">✕ Close</button></div><div class="gcsm-tabs" data-sm="tabs"></div><div class="gcsm-body" data-sm="body"></div></div>';
  D.body.appendChild(ov);
  ov.addEventListener('click', onClick); ov.addEventListener('change', onChange);
  draw();
  if (S.pid) load(); else loadMine();
}
function close(){ var ov = D.getElementById('gcsm-ov'); if (ov) ov.remove(); try { if (/^#submittals/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
function load(){ S.busy = true; draw(); return api({ op: 'list', projectId: S.pid }).then(function(j){ S.data = j; S.busy = false; S.err = ''; draw(); }, function(e){ S.busy = false; S.err = e.message; draw(); }); }
function loadMine(scope){ S.mine = null; draw(); return api({ op: 'mine', scope: scope || S.mineScope || '' }).then(function(j){ S.mine = j; S.mineScope = j.scope; draw(); }, function(e){ S.mine = { err: e.message }; draw(); }); }
function q(n){ var ov = D.getElementById('gcsm-ov'); return ov && ov.querySelector('[data-sm="' + n + '"]'); }
function draw(){
  var ov = D.getElementById('gcsm-ov'); if (!ov) return;
  var p = proj(S.pid), jn = (S.data && S.data.job && S.data.job.name) || (p && p.name) || '';
  q('title').textContent = '📑 Submittals' + (jn ? ' — ' + jn : S.pid ? '' : ' — my list');
  var tabs = (S.pid ? [['log', '📋 Log'], ['pins', '📍 Plan pins']] : []).concat([['mine', '⏰ My list']]);
  q('tabs').innerHTML = tabs.map(function(t){ return '<button type="button" data-sm-tab="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('');
  var b = q('body');
  if (S.tab === 'mine') { b.innerHTML = mineHtml(); return; }
  if (S.err) { b.innerHTML = '<div class="gcsm-empty">⚠ ' + esc(S.err) + '</div>'; return; }
  if (!S.data) { b.innerHTML = '<div class="gcsm-empty">Loading the submittal log…</div>'; return; }
  if (S.tab === 'pins') { b.innerHTML = pinsHtml(); paintSheet(); return; }
  b.innerHTML = '<div class="gcsm-split"><div>' + listHtml() + '</div><div data-sm="detail">' + (S.newOpen ? newHtml() : S.sel && item(S.sel) ? detailHtml(item(S.sel)) : '<div class="gcsm-empty">Pick a submittal to see it, or ＋ New submittal.</div>') + '</div></div>';
}

/* ── 📋 the log ── */
function visible(){
  var f = S.filt, t = low(f.q);
  return arr(S.data.items).filter(function(x){
    if (f.st === 'live' && (x.archived || C.isClosed(x))) return false;
    if (f.st === 'late' && !x.overdue) return false;
    if (f.st === 'archived' && !x.archived) return false;
    if (f.st !== 'archived' && f.st !== 'all' && x.archived) return false;
    if (C.STATUS_LABEL[f.st] && x.status !== f.st) return false;
    if (t && low([x.number, x.title, x.spec, x.subName, x.reviewer, x.typeLabel].join(' ')).indexOf(t) < 0) return false;
    return true;
  }).sort(function(a, b){ return a.spec < b.spec ? -1 : a.spec > b.spec ? 1 : (+a.seq || 0) - (+b.seq || 0); });
}
function listHtml(){
  var L = visible(), all = arr(S.data.items), late = all.filter(function(x){ return x.overdue; }).length;
  return '<div class="gcsm-filt"><input type="search" data-sm-f="q" placeholder="Search number, title, sub…" value="' + esc(S.filt.q) + '" aria-label="Search submittals">' +
    '<select data-sm-f="st" aria-label="Show">' + [['live', 'Open (not approved)'], ['late', 'Overdue (' + late + ')'], ['all', 'All']].concat(C.STATUSES.map(function(x){ return [x[0], x[1]]; })).concat([['archived', '🗄 Archived']]).map(function(o){ return '<option value="' + o[0] + '"' + (S.filt.st === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>' +
    (S.data.canEdit ? '<button type="button" class="pri" data-sm-a="new">＋ New submittal</button>' : '') + '</div>' +
    '<div class="gcsm-m" style="margin-bottom:8px">' + all.filter(function(x){ return !x.archived; }).length + ' on this job · ' + late + ' overdue · ' + all.filter(function(x){ return !x.archived && x.ball === 'gc'; }).length + ' waiting on GrayCo</div>' +
    (L.length ? L.map(function(x){
      return '<div class="gcsm-row' + (S.sel === x.id ? ' sel' : '') + '" data-sm-sel="' + esc(x.id) + '" role="button" tabindex="0">' +
        '<span class="gcsm-num">' + esc(x.label) + '</span><span class="gcsm-t">' + esc(x.title) + '<div class="gcsm-m">' + esc([x.typeLabel, x.subName || 'no sub yet', x.requiredBy ? 'need by ' + day(x.requiredBy) : 'no date'].join(' · ')) + (x.overdue ? ' · <span class="gcsm-late">overdue</span>' : '') + (x.pin ? ' · 📍' : '') + '</div></span>' +
        '<span style="text-align:right">' + chip(x) + '<div class="gcsm-m">' + esc(ballTxt(x.ball, x)) + '</div></span></div>';
    }).join('') : '<div class="gcsm-empty">' + (all.length ? 'Nothing matches.' : 'No submittals on this job yet.' + (S.data.canEdit ? ' ＋ New submittal starts the log (numbers come from the spec section).' : '')) + '</div>');
}
function subOpts(sel){ return '<option value="">— pick the responsible sub —</option>' + arr(S.data.subs).map(function(x){ return '<option value="' + esc(x.id) + '"' + (x.id === sel ? ' selected' : '') + '>' + esc(x.name + (x.trade ? ' · ' + x.trade : '') + (x.onJob ? ' (on this job)' : '')) + '</option>'; }).join(''); }
function schedOpts(sel){ return '<option value="">— not linked (type the date) —</option>' + arr(S.data.schedule).map(function(x){ return '<option value="' + esc(x.id) + '"' + (x.id === sel ? ' selected' : '') + '>' + esc(day(x.date) + ' · ' + x.title) + '</option>'; }).join(''); }
function typeOpts(sel){ return C.TYPES.map(function(t){ return '<option value="' + t[0] + '"' + (t[0] === sel ? ' selected' : '') + '>' + esc(t[1]) + '</option>'; }).join(''); }
function newHtml(){
  return '<div class="gcsm-card" data-sm="newform"><h3>＋ New submittal</h3>' +
    '<div class="gcsm-g2"><label class="f">Spec section *<input name="spec" placeholder="09 29 00" autocomplete="off"></label><label class="f">Type<select name="type">' + typeOpts('product') + '</select></label></div>' +
    '<label class="f">Title *<input name="title" placeholder="e.g. Gypsum board — product data" maxlength="160"></label>' +
    '<label class="f">Responsible sub<select name="subId">' + subOpts('') + '</select></label>' +
    '<div class="gcsm-g2"><label class="f">Required by — from the schedule<select name="scheduleId">' + schedOpts('') + '</select></label><label class="f">…or this date<input type="date" name="requiredBy"></label></div>' +
    '<label class="f">Reviewer (architect / engineer / GrayCo)<input name="reviewer" maxlength="120" placeholder="Enter the reviewer"></label>' +
    '<div class="gcsm-m">The number is the spec section + the next number on this job (09 29 00-01, -02 …).</div>' +
    '<div class="gcsm-acts"><button type="button" class="pri" data-sm-a="create">Add to the log</button><button type="button" data-sm-a="cancelnew">Cancel</button></div></div>';
}
function detailHtml(x){
  var ed = S.data.canEdit && !x.archived, nx = arr(C.NEXT[x.status || 'open']);
  var h = '<div class="gcsm-card" data-sm="detailcard" data-id="' + esc(x.id) + '"><div style="display:flex;justify-content:space-between;gap:8px;align-items:start"><div><div class="gcsm-num" style="font-size:15px">' + esc(x.label) + '</div><h3 style="margin:2px 0 4px">' + esc(x.title) + '</h3><div class="gcsm-m">' + esc([x.typeLabel, 'spec ' + x.spec].join(' · ')) + '</div></div><div style="text-align:right">' + chip(x) + '<div class="gcsm-m" style="margin-top:4px">' + esc(ballTxt(x.ball, x) || 'Closed') + '</div>' + (x.overdue ? '<div class="gcsm-late">Overdue</div>' : '') + '</div></div>';
  /* status */
  if (ed && nx.length) {
    h += '<div style="margin-top:10px"><div class="gcsm-m" style="font-weight:700;color:#374151">Move to</div><div class="gcsm-acts">' + nx.map(function(k){ return '<button type="button" data-sm-st="' + k + '" style="border-color:' + C.STATUS_COLOR[k] + ';color:' + C.STATUS_COLOR[k] + '">' + esc(C.STATUS_LABEL[k]) + '</button>'; }).join('') + '</div>' +
      (S.ask && S.ask.id === x.id ? '<div class="gcsm-ask" data-sm="ask"><b>' + esc(C.STATUS_LABEL[S.ask.to]) + '</b>' + (C.RESULTS[S.ask.to] ? '<label class="f" style="margin-top:6px">Comments for the sub (shown in their portal)<textarea name="comments" rows="3" maxlength="3000"></textarea></label>' : '') + (S.ask.to === 'review' ? '<label class="f" style="margin-top:6px">Reviewer\'s answer due (optional)<input type="date" name="reviewDue" value="' + esc(x.reviewDue || '') + '"></label>' : '') + (S.ask.to === 'submitted' ? '<label class="f" style="margin-top:6px">Note (how it came in)<input name="note" maxlength="300" placeholder="e.g. e-mailed by the sub"></label>' : '') + '<div class="gcsm-acts"><button type="button" class="pri" data-sm-a="stgo">Save</button><button type="button" data-sm-a="stno">Cancel</button></div></div>' : '') + '</div>';
  }
  /* details */
  h += '<div style="margin-top:12px" data-sm="fields"><label class="f">Title<input name="title" value="' + esc(x.title) + '" maxlength="160"' + (ed ? '' : ' disabled') + '></label>' +
    '<div class="gcsm-g2"><label class="f">Type<select name="type"' + (ed ? '' : ' disabled') + '>' + typeOpts(x.type) + '</select></label><label class="f">Responsible sub<select name="subId"' + (ed ? '' : ' disabled') + '>' + subOpts(x.subId) + '</select></label></div>' +
    '<div class="gcsm-g2"><label class="f">Required by — from the schedule<select name="scheduleId"' + (ed ? '' : ' disabled') + '>' + schedOpts(x.scheduleId) + '</select></label><label class="f">Required by' + (x.scheduleId ? ' (from the schedule)' : '') + '<input type="date" name="requiredBy" value="' + esc(x.requiredBy || '') + '"' + (ed && !x.scheduleId ? '' : ' disabled') + '></label></div>' +
    '<div class="gcsm-g2"><label class="f">Reviewer<input name="reviewer" value="' + esc(x.reviewer || '') + '" maxlength="120" placeholder="Enter the reviewer"' + (ed ? '' : ' disabled') + '></label><label class="f">Reviewer\'s answer due<input type="date" name="reviewDue" value="' + esc(x.reviewDue || '') + '"' + (ed ? '' : ' disabled') + '></label></div>' +
    '<label class="f">GrayCo notes (staff only — never shown to the sub)<textarea name="notes" rows="2" maxlength="4000"' + (ed ? '' : ' disabled') + '>' + esc(x.notes || '') + '</textarea></label>' +
    (ed ? '<div class="gcsm-acts"><button type="button" class="pri" data-sm-a="savefields">Save details</button></div>' : '') + '</div></div>';
  /* files */
  var F = arr(x.files).filter(function(f){ return !f.removed; });
  h += '<div class="gcsm-card"><h3>📎 Files (' + F.length + ')</h3>' + (F.length ? F.map(function(f){ return '<div class="gcsm-hist" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span style="flex:1;min-width:140px"><b>' + esc(f.name) + '</b><div class="gcsm-m">' + esc((f.src === 'sub' ? 'from the sub' : 'GrayCo') + ' · Rev ' + (f.rev || 0) + ' · ' + when(f.at) + (f.src === 'crm' && f.shareSub ? ' · returned to the sub' : '')) + '</div></span><button type="button" data-sm-file="' + esc(f.id) + '">Open</button>' + (ed && f.src === 'crm' ? '<button type="button" data-sm-share="' + esc(f.id) + '">' + (f.shareSub ? 'Hide from sub' : '↩ Return to sub') + '</button>' : '') + (ed ? '<button type="button" class="red" data-sm-rmf="' + esc(f.id) + '">Remove</button>' : '') + '</div>'; }).join('') : '<div class="gcsm-m">No files yet. The sub uploads theirs in the sub portal.</div>') +
    (ed ? '<div class="gcsm-acts"><label style="display:inline-flex"><input type="file" data-sm-up="1" multiple style="display:none"><span role="button" tabindex="0" style="border:1px solid #d1d5db;border-radius:8px;padding:7px 11px;font-weight:600;cursor:pointer">⬆ Add GrayCo file(s)</span></label><label class="gcsm-m" style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-sm-upshare="1" style="width:auto;min-height:0"> return to the sub (e.g. reviewed markups)</label></div>' : '') + '</div>';
  /* pin */
  h += '<div class="gcsm-card"><h3>📍 On the plans</h3>' + (x.pin ? '<div>' + esc(x.pin.sheetLabel || x.pin.sheetId) + (x.pin.room ? ' · ' + esc(x.pin.room) : '') + (x.pin.elementId ? ' · element ' + esc(x.pin.elementId) : '') + '</div>' : '<div class="gcsm-m">Not pinned yet.</div>') +
    '<div class="gcsm-acts">' + (x.pin ? '<button type="button" data-sm-a="showpin">Show on the sheet</button>' : '') + (ed ? '<button type="button" data-sm-a="pinit">' + (x.pin ? 'Move the pin' : '📍 Pin on plan') + '</button>' + (x.pin ? '<button type="button" class="red" data-sm-a="unpin">Remove pin</button>' : '') : '') + (x.pin && /^bp:/.test(x.pin.sheetId) ? '<button type="button" data-sm-a="pb">📐 Open in PlanBuilder</button>' : '') + '</div></div>';
  /* revisions + history */
  h += '<div class="gcsm-card"><h3>🔁 Revisions</h3>' + (arr(x.revisions).length ? arr(x.revisions).slice().reverse().map(function(r){ return '<div class="gcsm-hist"><b>Rev ' + (r.rev || 0) + '</b> · submitted ' + esc(when(r.submittedAt)) + (r.submittedBy ? ' by ' + esc(r.submittedBy) : '') + (r.via === 'portal' ? ' (sub portal)' : '') + (r.result ? ' → <b style="color:' + C.STATUS_COLOR[r.result] + '">' + esc(C.STATUS_LABEL[r.result]) + '</b> ' + esc(when(r.reviewedAt)) : '') + (r.comments ? '<div>“' + esc(r.comments) + '”</div>' : '') + '</div>'; }).join('') : '<div class="gcsm-m">Not submitted yet.</div>') + '</div>' +
    '<div class="gcsm-card"><h3>🕘 History</h3>' + arr(x.history).slice().reverse().slice(0, 40).map(function(e){ return '<div class="gcsm-hist">' + esc(when(e.at)) + ' · ' + esc(e.who) + ' — ' + esc(e.what) + '</div>'; }).join('') + '</div>' +
    (S.data.canEdit ? '<div class="gcsm-acts">' + (x.archived ? '<button type="button" data-sm-a="restore">♻ Restore</button>' : (S.ask && S.ask.id === x.id && S.ask.to === 'archive' ? '<span class="gcsm-ask">Archive ' + esc(x.label) + '? It leaves the log (kept; ♻ Restore brings it back). <button type="button" class="red" data-sm-a="archivego">🗄 Archive</button> <button type="button" data-sm-a="stno">Cancel</button></span>' : '<button type="button" class="red" data-sm-a="archive">🗄 Archive</button>')) + '</div>' : '');
  return h;
}

/* ── ⏰ my list ── */
function mineHtml(){
  var M = S.mine;
  if (!M) return '<div class="gcsm-empty">Loading…</div>';
  if (M.err) return '<div class="gcsm-empty">⚠ ' + esc(M.err) + '</div>';
  var g = M.groups || {};
  var row = function(r){ return '<div class="gcsm-row" data-sm-go="' + esc(r.pid) + ':' + esc(r.id) + '" role="button" tabindex="0"><span class="gcsm-num">' + esc(r.label) + '</span><span class="gcsm-t">' + esc(r.title) + '<div class="gcsm-m">' + esc([r.job, r.subName || 'no sub', r.requiredBy ? 'need by ' + day(r.requiredBy) : 'no date'].join(' · ')) + (r.overdue ? ' · <span class="gcsm-late">' + (r.late ? r.late + ' day' + (r.late === 1 ? '' : 's') + ' late' : 'overdue') + '</span>' : '') + '</div></span><span style="text-align:right">' + chip(r) + '<div class="gcsm-m">' + esc(ballTxt(r.ball, r)) + '</div></span></div>'; };
  var grp = function(t, l, empty){ return '<div class="gcsm-grp"><h4>' + t + ' (' + arr(l).length + ')</h4>' + (arr(l).length ? arr(l).map(row).join('') : '<div class="gcsm-m">' + empty + '</div>') + '</div>'; };
  return '<div class="gcsm-filt"><span class="gcsm-m" style="flex:1">' + (M.scope === 'all' ? 'Every job' : 'Jobs where you are the PM / APM / super') + ' · ' + (g.open || 0) + ' open submittals</span>' + (M.canAll ? '<button type="button" data-sm-scope="' + (M.scope === 'all' ? 'mine' : 'all') + '">' + (M.scope === 'all' ? '👤 Only my jobs' : '🏢 Every job') + '</button>' : '') + '<button type="button" data-sm-a="reloadmine">↻ Refresh</button></div>' +
    grp('🚨 Overdue', g.overdue, 'Nothing overdue.') + grp('⚾ Ball in court: GrayCo', g.gc, 'Nothing waiting on GrayCo.') + grp('⚾ Ball in court: reviewer', g.reviewer, 'Nothing with a reviewer.') + grp('⚾ Ball in court: subs', g.sub, 'Nothing waiting on a sub.') + grp('📅 Due in the next 7 days', g.soon, 'Nothing due this week.');
}

/* ── 📍 plan pins: sheets on main = 📐 Plan sets (big files) + the job's PDF / picture documents ── */
function isPdf(d){ return /pdf/i.test(s(d.type)) || /\.pdf$/i.test(s(d.name || d.title)); }
function isImg(d){ return /^image\//i.test(s(d.type)) || /\.(png|jpe?g|webp|gif)$/i.test(s(d.name || d.title)); }
function loadSheets(){
  if (S.sheets) return Promise.resolve(S.sheets);
  var docs = arr(crm().projectDocs).filter(function(d){ return d && !d.deleted && !d.archived && s(d.pid || d.projectId) === S.pid && (d.ref || d.url) && (isPdf(d) || isImg(d)); })
    .map(function(d){ return { src: 'doc', id: s(d.id || d.ref), name: s(d.name || d.title || 'Document'), ref: s(d.ref || d.url), pdf: isPdf(d) }; });
  var bp = post('/.netlify/functions/bigplans', { action: 'list', pid: S.pid }).then(function(j){ return arr(j.files).filter(function(f){ return f && f.kind !== 'archive' && f.state === 'stored'; }).map(function(f){ return { src: 'bp', id: s(f.id), name: s(f.name || 'Plan set'), pdf: true }; }); }, function(){ return []; });
  return bp.then(function(b){ S.sheets = b.concat(docs); return S.sheets; });
}
function sheetUrl(sh){
  if (sh.src === 'bp') return post('/.netlify/functions/bigplans', { action: 'sign', id: sh.id }).then(function(j){ return j.url; });
  if (/^sb:/.test(sh.ref) && typeof W._gcFileUrl === 'function') return Promise.resolve(W._gcFileUrl(sh.ref));
  return Promise.resolve(sh.ref);
}
var PDFJS = null;
function pdfjs(){
  if (PDFJS) return PDFJS;
  PDFJS = import('/planbuilder/vendor/pdfjs/pdf.min.mjs').then(function(m){ m.GlobalWorkerOptions.workerSrc = '/planbuilder/vendor/pdfjs/pdf.worker.min.mjs'; return m; });
  PDFJS.catch(function(){ PDFJS = null; });
  return PDFJS;
}
var DOCS = {}, DRAWN = {};
function pinsHtml(){
  var pinned = arr(S.data.items).filter(function(x){ return !x.archived && x.pin; });
  var sheetsUsed = {}; pinned.forEach(function(x){ sheetsUsed[x.pin.sheetId] = x.pin.sheetLabel || x.pin.sheetId; });
  var opts = (S.sheets || []).map(function(sh){ return '<option value="' + esc(sh.src + ':' + sh.id) + '"' + (S.sheet && S.sheet.key === sh.src + ':' + sh.id ? ' selected' : '') + '>' + esc((sh.src === 'bp' ? '📐 ' : '📄 ') + sh.name) + '</option>'; }).join('');
  var placing = S.place ? item(S.place.id) : null;
  return (placing ? '<div class="gcsm-ask" style="margin:0 0 10px">📍 Placing <b>' + esc(placing.label) + ' — ' + esc(placing.title) + '</b>: pick the sheet and page, then tap the spot on the sheet.' +
      (S.place.pin ? '<div class="gcsm-g2" style="margin-top:8px"><label class="f">Room / area (optional)<input name="room" data-sm-pf="room" maxlength="80" value="' + esc(S.place.room || '') + '" placeholder="e.g. Corridor 104"></label><label class="f">PlanBuilder element id (optional)<input name="elementId" data-sm-pf="elementId" maxlength="120" value="' + esc(S.place.elementId || '') + '" placeholder="when the 3D model has it"></label></div><div class="gcsm-acts"><button type="button" class="pri" data-sm-a="pinsave">Save pin</button><button type="button" data-sm-a="pincancel">Cancel</button></div>' : '<div class="gcsm-acts"><button type="button" data-sm-a="pincancel">Cancel</button></div>') + '</div>' : '') +
    '<div class="gcsm-filt"><select data-sm-f="sheet" aria-label="Plan sheet">' + (S.sheets ? (opts ? '<option value="">— pick a plan sheet —</option>' + opts : '<option value="">No plan PDFs or pictures on this job yet</option>') : '<option value="">Loading the job\'s plans…</option>') + '</select>' +
    '<label class="gcsm-m" style="display:inline-flex;gap:4px;align-items:center">Page <input type="number" min="1" data-sm-f="page" value="' + (S.sheet ? S.sheet.page : 1) + '" style="width:72px;min-width:0;flex:none"' + (S.sheet && S.sheet.pdf ? '' : ' disabled') + '></label>' + (S.sheet && S.sheet.pages ? '<span class="gcsm-m">of ' + S.sheet.pages + '</span>' : '') + '</div>' +
    (Object.keys(sheetsUsed).length ? '<div class="gcsm-m" style="margin-bottom:6px">Sheets with pins: ' + Object.keys(sheetsUsed).map(function(k){ return '<button type="button" data-sm-goto="' + esc(k) + '" style="min-height:28px;padding:3px 8px">' + esc(sheetsUsed[k]) + '</button>'; }).join(' ') + '</div>' : '') +
    '<div class="gcsm-legend">' + C.STATUSES.map(function(x){ return '<span><i style="background:' + x[2] + '"></i>' + esc(x[1]) + '</span>'; }).join('') + '</div>' +
    '<div data-sm="sheetwrap">' + (S.sheet ? '<div class="gcsm-sheet' + (S.place ? ' place' : '') + '" data-sm="sheet"><div class="gcsm-m" style="padding:30px;line-height:1.4">Drawing the sheet…</div></div>' : '<div class="gcsm-empty">Pick a plan sheet to see the pins' + (S.place ? ' and place this one' : '') + '.</div>') + '</div>';
}
function sheetKeyId(){ return S.sheet ? C.sheetId(S.sheet.src, S.sheet.id, S.sheet.page) : ''; }
function paintSheet(){
  if (!S.sheets) { loadSheets().then(function(){ if (S.tab === 'pins') draw(); }); return; }
  var host = q('sheet'); if (!host || !S.sheet) return;
  var sh = S.sheet, key = sh.key + '|' + sh.page;
  var markers = function(){
    var sid = sheetKeyId();
    [].slice.call(host.querySelectorAll('.gcsm-pin')).forEach(function(n){ n.remove(); });
    arr(S.data.items).filter(function(x){ return !x.archived && x.pin && x.pin.sheetId === sid && !(S.place && S.place.id === x.id && S.place.pin); }).forEach(function(x){
      var b = D.createElement('button'); b.type = 'button'; b.className = 'gcsm-pin'; b.setAttribute('data-sm-pin', x.id); b.title = x.label + ' — ' + x.title + ' (' + x.statusLabel + ')'; b.setAttribute('aria-label', b.title);
      b.style.left = (x.pin.x * 100) + '%'; b.style.top = (x.pin.y * 100) + '%'; b.style.background = x.color; b.innerHTML = '<span>' + esc(String(x.seq || '')) + '</span>'; host.appendChild(b);
    });
    if (S.place && S.place.pin && S.place.pin.sheetId === sid) { var n = D.createElement('div'); n.className = 'gcsm-pin new'; n.style.left = (S.place.pin.x * 100) + '%'; n.style.top = (S.place.pin.y * 100) + '%'; host.appendChild(n); }
  };
  if (host.__key === key && host.querySelector('canvas,img')) { markers(); return; }
  host.__key = key;
  var done = function(el){ if (host.__key !== key) return; DRAWN[key] = el; host.innerHTML = ''; host.appendChild(el); markers(); };
  if (DRAWN[key]) { done(DRAWN[key]); return; }   /* drawn once per sheet + page while the panel is open */
  var fail = function(e){ if (host.__key !== key) return; host.innerHTML = '<div class="gcsm-m" style="padding:30px;line-height:1.4">⚠ The sheet could not be drawn here (' + esc(e && e.message || e) + ').</div>'; };
  sheetUrl(sh).then(function(url){
    if (!url) throw new Error('no address for the file');
    if (!sh.pdf) { var img = new Image(); img.alt = sh.name; img.onload = function(){ done(img); }; img.onerror = function(){ fail('the picture did not load'); }; img.src = url; return; }
    return pdfjs().then(function(lib){
      var dp = DOCS[sh.key] || (DOCS[sh.key] = lib.getDocument({ isEvalSupported: false, url: url, disableAutoFetch: true, disableStream: true, rangeChunkSize: 1048576 }).promise);
      return dp.then(function(doc){
        sh.pages = doc.numPages; if (sh.page > doc.numPages) sh.page = doc.numPages;
        return doc.getPage(sh.page).then(function(pg){
          var v0 = pg.getViewport({ scale: 1 }), scale = Math.min(2.5, Math.max(0.5, 2200 / Math.max(v0.width, v0.height)));
          var vp = pg.getViewport({ scale: scale }), cv = D.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
          return pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise.then(function(){ done(cv); var pp = q('body') && q('body').querySelector('[data-sm-f="page"]'); if (pp) pp.disabled = false; });
        });
      });
    });
  }).catch(fail);
}
function pickSheet(key, page){
  var sh = arr(S.sheets).filter(function(x){ return x.src + ':' + x.id === key; })[0];
  S.sheet = sh ? { key: key, src: sh.src, id: sh.id, name: sh.name, ref: sh.ref, pdf: sh.pdf, page: Math.max(1, +page || 1), pages: 0 } : null;
  draw();
}

/* ── clicks ── */
function vals(box){ var o = {}; (box ? [].slice.call(box.querySelectorAll('input[name],select[name],textarea[name]')) : []).forEach(function(n){ o[n.name] = n.value; }); return o; }
function run(pr, msg){ S.busy = true; return pr.then(function(j){ S.busy = false; if (j && j.item) { var l = S.data.items, i = l.findIndex(function(x){ return x.id === j.item.id; }); if (i >= 0) l[i] = j.item; else l.push(j.item); S.sel = j.item.id; } if (msg) toast(msg); draw(); return j; }, function(e){ S.busy = false; toast(e.message, true); }); }
function onClick(e){
  var t = e.target && e.target.closest ? e.target.closest('button,[data-sm-sel],[data-sm-go],.gcsm-sheet,[role="button"]') : null; if (!t) return;
  var a = t.getAttribute('data-sm-a'), x = item(S.sel);
  if (a === 'close') return close();
  if (t.getAttribute('data-sm-tab')) { S.tab = t.getAttribute('data-sm-tab'); if (S.tab === 'mine' && !S.mine) loadMine(); draw(); return; }
  if (t.getAttribute('data-sm-sel')) { S.sel = t.getAttribute('data-sm-sel'); S.newOpen = false; S.ask = null; draw(); return; }
  if (t.getAttribute('data-sm-go')) { var g = t.getAttribute('data-sm-go').split(':'); if (g[0] === S.pid && S.data) { S.tab = 'log'; S.sel = g.slice(1).join(':'); draw(); } else open(g[0], g.slice(1).join(':')); return; }
  if (t.getAttribute('data-sm-scope')) { loadMine(t.getAttribute('data-sm-scope')); return; }
  if (a === 'reloadmine') return loadMine();
  if (t.getAttribute('data-sm-pin')) { S.sel = t.getAttribute('data-sm-pin'); S.tab = 'log'; S.ask = null; draw(); return; }
  if (t.getAttribute('data-sm-goto')) { var so = C.sheetOf(t.getAttribute('data-sm-goto')); if (so) pickSheet(so.src + ':' + so.file, so.page); return; }
  if (t.classList && t.classList.contains('gcsm-sheet')) {   /* placing a pin: the spot as 0..1 of the drawn sheet */
    if (!S.place || !S.sheet) return;
    var el = t.querySelector('canvas,img'); if (!el) return;
    var r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
    S.place.pin = C.cleanPin({ sheetId: sheetKeyId(), sheetLabel: S.sheet.name + (S.sheet.pdf ? ' · p. ' + S.sheet.page : ''), x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
    var keep = vals(q('body')); S.place.room = keep.room != null ? keep.room : S.place.room; S.place.elementId = keep.elementId != null ? keep.elementId : S.place.elementId;
    draw(); return;
  }
  if (a === 'new') { S.newOpen = true; S.sel = ''; draw(); return; }
  if (a === 'cancelnew') { S.newOpen = false; draw(); return; }
  if (a === 'create') {
    var v = vals(q('newform'));
    if (!C.normSpec(v.spec)) return toast('Enter the spec section, like 09 29 00.', true);
    if (!s(v.title)) return toast('Give the submittal a title.', true);
    return run(api(Object.assign({ op: 'save', projectId: S.pid }, v))).then(function(j){ if (j && j.item) { S.newOpen = false; S.sel = j.item.id; draw(); toast(j.item.label + ' added'); } });
  }
  if (!x && a !== 'pincancel' && a !== 'pinsave') return;
  if (t.getAttribute('data-sm-st')) { S.ask = { id: x.id, to: t.getAttribute('data-sm-st') }; draw(); return; }
  if (a === 'stno') { S.ask = null; draw(); return; }
  if (a === 'stgo' && S.ask) { var av = vals(q('ask')), to = S.ask.to; S.ask = null; return run(api({ op: 'status', projectId: S.pid, id: x.id, status: to, comments: av.comments, note: av.note, reviewDue: av.reviewDue }), C.STATUS_LABEL[to]); }
  if (a === 'savefields') { var fv = vals(q('fields')); if (fv.scheduleId) delete fv.requiredBy; return run(api(Object.assign({ op: 'save', projectId: S.pid, id: x.id }, fv)), 'Saved'); }
  if (t.getAttribute('data-sm-file')) { var w = null; return api({ op: 'file', projectId: S.pid, id: x.id, fileId: t.getAttribute('data-sm-file') }).then(function(j){ w = W.open(j.url, '_blank', 'noopener'); if (!w) toast('Allow pop-ups to open the file.'); }, function(er){ toast(er.message, true); }); }
  if (t.getAttribute('data-sm-share')) { var f0 = arr(x.files).filter(function(f){ return f.id === t.getAttribute('data-sm-share'); })[0]; return run(api({ op: 'file-flags', projectId: S.pid, id: x.id, fileId: f0.id, shareSub: !f0.shareSub }), f0.shareSub ? 'Hidden from the sub' : 'Returned to the sub'); }
  if (t.getAttribute('data-sm-rmf')) return run(api({ op: 'file-flags', projectId: S.pid, id: x.id, fileId: t.getAttribute('data-sm-rmf'), removed: true }), 'Removed (kept in the history)');
  if (a === 'archive') { S.ask = { id: x.id, to: 'archive' }; draw(); return; }
  if (a === 'archivego') { S.ask = null; return run(api({ op: 'archive', projectId: S.pid, id: x.id }), 'Archived'); }
  if (a === 'restore') return run(api({ op: 'restore', projectId: S.pid, id: x.id }), 'Restored');
  if (a === 'unpin') return run(api({ op: 'pin', projectId: S.pid, id: x.id, pin: null }), 'Pin removed');
  if (a === 'pinit' || a === 'showpin') {
    S.tab = 'pins'; S.place = a === 'pinit' ? { id: x.id, pin: null, room: x.pin && x.pin.room || '', elementId: x.pin && x.pin.elementId || '' } : null;
    loadSheets().then(function(){ var so = x.pin && C.sheetOf(x.pin.sheetId); if (so && !S.sheet) pickSheet(so.src + ':' + so.file, so.page); else draw(); });
    draw(); return;
  }
  if (a === 'pb') { var sp = C.sheetOf(x.pin.sheetId); W.open('/planbuilder/?plan=bp:' + encodeURIComponent(sp.file) + '&job=' + encodeURIComponent(S.pid) + '&page=' + sp.page + '&submittal=' + encodeURIComponent(x.id) + (x.pin.elementId ? '&element=' + encodeURIComponent(x.pin.elementId) : ''), '_blank', 'noopener'); return; }
  if (a === 'pincancel') { S.place = null; draw(); return; }
  if (a === 'pinsave' && S.place && S.place.pin) {
    var pv = vals(q('body')), pin = Object.assign({}, S.place.pin, { room: pv.room, elementId: pv.elementId }), pidc = S.place.id; S.place = null;
    return api({ op: 'pin', projectId: S.pid, id: pidc, pin: pin }).then(function(j){ var l = S.data.items, i = l.findIndex(function(y){ return y.id === j.item.id; }); if (i >= 0) l[i] = j.item; S.sel = j.item.id; toast('📍 Pinned ' + j.item.label); draw(); }, function(er){ toast(er.message, true); draw(); });
  }
}
function onChange(e){
  var t = e.target; if (!t) return;
  var f = t.getAttribute && t.getAttribute('data-sm-f');
  if (f === 'q' || f === 'st') { S.filt[f] = t.value; draw(); if (f === 'q') { var n = q('body').querySelector('[data-sm-f="q"]'); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (x) {} } } return; }
  if (f === 'sheet') { pickSheet(t.value, 1); return; }
  if (f === 'page' && S.sheet) { S.sheet.page = Math.max(1, Math.min(S.sheet.pages || 9999, +t.value || 1)); draw(); return; }
  if (t.getAttribute && t.getAttribute('data-sm-pf') && S.place) { S.place[t.getAttribute('data-sm-pf')] = t.value; return; }
  if (t.getAttribute && t.getAttribute('data-sm-up')) {
    var x = item(S.sel), files = arr([].slice.call(t.files || [])); if (!x || !files.length) return;
    if (typeof W._gcStoreFile !== 'function') return toast('The file storage is not ready — try again in a moment.', true);
    var share = !!(q('body').querySelector('[data-sm-upshare]') || {}).checked;
    toast('Saving ' + files.length + ' file(s)…');
    Promise.all(files.map(function(fl){ return Promise.resolve(W._gcStoreFile(fl, { kind: 'doc', pid: S.pid, name: fl.name })).then(function(m){ return m && m.ref ? { ref: m.ref, name: fl.name, type: fl.type } : null; }); }))
      .then(function(l){ l = l.filter(Boolean); if (!l.length) throw new Error('The files were not saved.'); return run(api({ op: 'attach', projectId: S.pid, id: x.id, files: l, shareSub: share }), l.length + ' file(s) added'); })
      .catch(function(er){ toast(er.message, true); });
  }
}
D.addEventListener('keydown', function(e){ if (e.key !== 'Enter' && e.key !== ' ') return; var t = e.target; if (t && t.closest && t.closest('#gcsm-ov') && t.getAttribute('role') === 'button') { e.preventDefault(); t.click(); } });

/* ── the doors: 🧰 Job tools → 📑 Submittals (a [data-mkt2] child, kept through the bar's rebuilds) + the link ── */
function decoBars(){
  if (D.hidden) return;
  var bars = D.querySelectorAll('.gc-a8-bar[data-pid]:not(#gc-a8-admin)');
  for (var i = 0; i < bars.length; i++) {
    var b = bars[i]; if (b.querySelector(':scope > [data-mkt2="submittals"]')) continue;
    var w = D.createElement('span'); w.setAttribute('data-mkt2', 'submittals'); w.style.display = 'contents';
    w.innerHTML = '<button type="button" data-gcsm-open="' + esc(b.getAttribute('data-pid')) + '">📑 Submittals</button>';
    b.appendChild(w);
  }
}
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-gcsm-open]') : null; if (!b) return;
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  open(b.getAttribute('data-gcsm-open'));
}, true);
function fromHash(){
  var m = /^#submittals(?:=([^:]+)(?::(.+))?)?$/.exec(location.hash || ''); if (!m) return;
  open(m[1] ? decodeURIComponent(m[1]) : '', m[2] ? decodeURIComponent(m[2]) : '');
}
W.addEventListener('hashchange', fromHash);
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', function(){ ST.call(W, fromHash, 1500); }); else ST.call(W, fromHash, 1500);
SI.call(W, function(){ try { decoBars(); } catch (e) {} }, 1500);

W._gcSubmittals = { open: open, mine: function(){ open(''); }, pins: function(pid){ return api({ op: 'pins', projectId: pid }).then(function(j){ return j.pins; }); }, _state: S, _deco: decoBars };
})(window);
