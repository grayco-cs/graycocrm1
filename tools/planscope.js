/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   patch PLANSCOPE — 📐 plans-to-bid assistant in the CRM (phase 1). Inlined into index.html by tools/patch_PLANSCOPE.py.
     · 📐 Scopes button on each bid-portal job row and in the lead's 📨 Sub bids box → one window with five tabs:
         📋 Bid review (the owner's main view: per trade our crews / each sub bid ◉/○, includes / excludes, checklist ✓/✗, flags,
            General conditions for prime jobs, markup, total, ✅ Adopt as my estimate) · 📝 Draft scopes (build from the plans,
            edit, publish to the bid site) · 📊 Coverage · 🔔 Alert preview · ⚙ Scope rules / settings.
     · #bidreview=<bid job id> (the review-day schedule entry, the alerts) opens the review.
     · window.runClaudeAutoEstimate (the Estimate Builder's 🤖 auto-estimate) → the server reader: lines that match the
       Rate Book / Products / Labor Rates take that price; every other line comes back with NO price ("price needed");
       exclusions only when the documents say so.
   Server: netlify/functions/planscope.js (+ _lib/planscope.js rules, _lib/planscope-io.js). Sub prices never leave the
   estimating roles (the server strips them); nothing reaches a sub until "Publish to bid site".
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(W, D){
'use strict';
if (W._gcPlanScope) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC] PLANSCOPE', e); } catch (x) {} }
function num(v){ var n = parseFloat(v); return isFinite(n) ? n : 0; }
function money(n){ return n == null || !isFinite(n) ? '—' : '$' + Math.round(n).toLocaleString('en-US'); }
function norm(t){ return low(t).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }
function nowIso(){ return new Date().toISOString(); }
function fn(path, body){
  try { if (W._gcSys && typeof W._gcSys.fn === 'function') return W._gcSys.fn(path, body); } catch (e) { warn(e); }
  return W.fetch('/.netlify/functions/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}
function toast(t, bad){
  try { if (!bad && typeof W._gcToast === 'function') return W._gcToast(t); } catch (e) {}
  var d = D.createElement('div'); d.setAttribute('role', 'status'); d.setAttribute('data-gc-keep', '1'); d.textContent = t;
  d.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483400;background:' + (bad ? '#a5332a' : '#22272b') + ';color:#fff;padding:9px 14px;border-radius:8px;font:600 13px system-ui,sans-serif;max-width:90vw';
  D.body.appendChild(d); setTimeout(function(){ d.remove(); }, 4500);
}
function crm(){ return obj(W._crm); }
function me(){ try { var u = W._gcMeNow || {}; return s(u.name) || s(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()) || 'GrayCo'; } catch (e) { return 'GrayCo'; } }
/* the markup the Estimate Builder applies to a sub line (its own setting) */
function subMult(){
  try { if (typeof typeMultiplier === 'function') { var m = +typeMultiplier('sub'); if (m > 0) return m; } } catch (e) {}
  try { if (typeof settings !== 'undefined' && settings && +settings.subMult > 0) return +settings.subMult; } catch (e) {}
  return 1;
}
function confBadge(c){ return c === 'stated' ? '<span title="Stated on the plans / specs" style="color:#2457b8">🔵</span>' : c === 'derived' ? '<span title="Measured / worked out from the plans — check it">🟡</span>' : ''; }

/* ── styles (the owner's mock: gold #D4A017, light gray cards, pills) ── */
function css(){
  if (D.getElementById('gc-psc-css')) return;
  var st = D.createElement('style'); st.id = 'gc-psc-css';
  st.textContent = '#gc-psc{position:fixed;inset:0;z-index:2147483000;background:rgba(20,22,25,.45);display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:18px 10px}'
    + '#gc-psc .w{background:#f4f5f7;color:#22272b;width:min(1180px,100%);border-radius:12px;padding:16px;font:13px Inter,"Segoe UI",Arial,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.25)}'
    + '#gc-psc .card{background:#fff;border:1px solid #e3e6ea;border-radius:10px;padding:14px 16px;margin-bottom:12px}'
    + '#gc-psc h1{font-size:19px;margin:0 0 2px}#gc-psc h2{font-size:15px;margin:0 0 8px}#gc-psc .mut{color:#6b737b}#gc-psc .sm{font-size:11.5px}'
    + '#gc-psc .pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;margin-right:4px}'
    + '#gc-psc .gold{background:#fbf3d9;color:#8a6a07}#gc-psc .red{background:#fdeceb;color:#a5332a}#gc-psc .grn{background:#e8f5ec;color:#22743d}#gc-psc .blu{background:#e8f0fd;color:#2457b8}#gc-psc .yel{background:#fff6dd;color:#8a6200}#gc-psc .gry{background:#eef0f2;color:#555}'
    + '#gc-psc .btn{display:inline-block;border:1px solid #d5d9de;border-radius:8px;padding:7px 12px;font-weight:600;background:#fff;margin:0 6px 6px 0;font-size:12.5px;cursor:pointer;color:#22272b;text-decoration:none}'
    + '#gc-psc .btn.p{background:#D4A017;border-color:#D4A017;color:#fff}#gc-psc .btn[disabled]{opacity:.55;cursor:not-allowed}'
    + '#gc-psc .tabs{display:flex;gap:4px;flex-wrap:wrap;margin:8px 0 12px}#gc-psc .tab{border:1px solid #d5d9de;background:#fff;border-radius:999px;padding:6px 12px;font-weight:600;cursor:pointer;font-size:12.5px}#gc-psc .tab.on{background:#D4A017;border-color:#D4A017;color:#fff}'
    + '#gc-psc table{width:100%;border-collapse:collapse}#gc-psc th{font-size:10.5px;text-transform:uppercase;letter-spacing:.8px;color:#7a828a;text-align:left;padding:6px 8px;border-bottom:1px solid #dfe2e6}#gc-psc td{padding:7px 8px;border-bottom:1px solid #f0f1f3;vertical-align:top}'
    + '#gc-psc .r{text-align:right}#gc-psc .b{font-weight:700}#gc-psc ul{margin:4px 0 0 18px;padding:0}#gc-psc li{margin:2px 0}#gc-psc .src{color:#2457b8;font-size:11px}'
    + '#gc-psc .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:720px){#gc-psc .grid{grid-template-columns:1fr}}'
    + '#gc-psc .opt{padding:5px 7px;border-radius:7px;margin-bottom:4px;display:flex;justify-content:space-between;gap:8px;cursor:pointer;border:0;background:transparent;width:100%;text-align:left;font:inherit;color:inherit}'
    + '#gc-psc .opt.sel{background:#fffbea;outline:2px solid #D4A017}#gc-psc .opt:focus-visible{outline:2px solid #2457b8}'
    + '#gc-psc textarea,#gc-psc input[type=text],#gc-psc input[type=number],#gc-psc select{border:1px solid #d5d9de;border-radius:7px;padding:6px 8px;font:inherit;box-sizing:border-box;background:#fff;color:#22272b}#gc-psc textarea{width:100%;min-height:80px}'
    + '#gc-psc .x{border:1px solid #d5d9de;background:#fff;border-radius:7px;padding:4px 10px;cursor:pointer}#gc-psc details summary{cursor:pointer}';
  D.head.appendChild(st);
}

/* ── state ── */
var ST = { jobId: '', tab: 'review', v: null, err: '', busy: false, edit: false, cost: {}, drafts: null, master: [], dirty: false };
function host(){ return D.getElementById('gc-psc'); }
function close(){ var m = host(); if (m) m.remove(); ST.jobId = ''; try { if (/^#bidreview=/.test(W.location.hash)) history.replaceState(null, '', W.location.pathname + W.location.search); } catch (e) {} }
function open(jobId, tab){
  jobId = s(jobId); if (!jobId) return;
  css(); var m = host();
  if (!m) { m = D.createElement('div'); m.id = 'gc-psc'; m.setAttribute('data-gc-keep', '1'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Plans to bid'); D.body.appendChild(m);
    m.addEventListener('click', onClick); m.addEventListener('change', onChange); }
  if (ST.jobId !== jobId) { ST.v = null; ST.cost = {}; ST.edit = false; ST.drafts = null; ST.dirty = false; ST.off = null; ST.dlg = null; }
  ST.jobId = jobId; ST.tab = tab || ST.tab || 'review'; ST.err = '';
  draw(); return load();
}
function load(){
  var id = ST.jobId; ST.busy = true; draw();
  return fn('planscope?job=' + encodeURIComponent(id)).then(function(v){ if (ST.jobId !== id) return; ST.v = v; if (!ST.dirty) ST.drafts = JSON.parse(JSON.stringify(arr(obj(v.ps).drafts)));
      if (v.canOffer) { var tr = arr(obj(v.autoDraft).rows).map(function(r){ return r.trade; }); return fn('planscope?offers=' + encodeURIComponent(id) + '&trades=' + encodeURIComponent(tr.join('|'))).then(function(o){ ST.off = o; }, function(){ ST.off = null; }); } ST.off = null; },
    function(e){ ST.err = s(e && e.message) || 'Could not load.'; }).then(function(){ ST.busy = false; draw(); });
}
function post(body){ body.jobId = body.jobId || ST.jobId; return fn('planscope', body); }

/* ── drawing ── */
function draw(){
  var m = host(); if (!m) return;
  var v = ST.v, j = obj(v && v.job);
  var tabs = [['review', '📋 Bid review'], ['scopes', '📝 Draft scopes'], ['coverage', '📊 Coverage'], ['alerts', '🔔 Alert preview'], ['rules', '⚙ Scope rules']];
  var body = ST.err ? '<div class="card"><b>📐 ' + esc(ST.err) + '</b></div>' : !v ? '<div class="card mut">📐 Loading…</div>'
    : ST.tab === 'scopes' ? drawScopes(v) : ST.tab === 'coverage' ? drawCoverage(v) : ST.tab === 'alerts' ? drawAlerts(v) : ST.tab === 'rules' ? drawRules(v) : drawReview(v);
  m.innerHTML = '<div class="w"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><div class="b">📐 Plans to bid' + (j.title ? ' — ' + esc(j.title) : '') + (ST.busy ? ' <span class="mut sm">· working…</span>' : '') + '</div>'
    + '<button type="button" class="x" data-psc="x" aria-label="Close">✕</button></div>'
    + '<div class="tabs" role="tablist">' + tabs.map(function(t){ return '<button type="button" role="tab" aria-selected="' + (ST.tab === t[0]) + '" class="tab' + (ST.tab === t[0] ? ' on' : '') + '" data-psc="tab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>'
    + body + offerDlg() + '<div class="mut sm">Nothing here is shown to subs or customers. Sub prices come from their bids; our crews\' prices from our takeoff once approved (or what you type).</div></div>';
}
function when(iso){ var d = Date.parse(iso); if (!d) return ''; return new Date(d).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }); }
function dayLabel(day){ if (!/^\d{4}-\d{2}-\d{2}$/.test(s(day))) return ''; return new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); }
function view3d(v){
  var m = v && v.model3d;
  if (!m || !m.ready) return '<button type="button" class="btn" disabled title="3D not ready — plans not read yet">🧊 3D not ready — plans not read yet</button>';
  return '<button type="button" class="btn" data-psc="3d">🧊 View 3D</button>';
}
function open3d(){
  var v = ST.v || {}, m = obj(v.model3d), id = ST.jobId;
  try { var A = W._gcAutoTakeoff; if (A && typeof A.open3d === 'function') return A.open3d(id); } catch (e) { warn(e); }
  try { if (typeof W._gcOpen3D === 'function') return W._gcOpen3D(id); } catch (e) { warn(e); }
  var u = s(m.url); if (!/^\/planbuilder\/|^https:\/\//.test(u)) u = '/planbuilder/?job=' + encodeURIComponent(id) + '&view=3d';
  W.open(u, '_blank', 'noopener');
}

/* phase 2's 3D estimate: approved → "Tentative target (3D, approved)" = the working estimate until a real one is adopted; not approved → no number */
function targetHtml(v, bidTotal){
  var T = v && v.target; if (!T) return '';
  if (!T.approved) return '<div class="card"><span class="pill yel">🧊 3D estimate — needs approval</span> <span class="sm mut">No number is used until an Admin / estimator approves it as the tentative target.</span></div>';
  var diff = bidTotal != null && T.total ? bidTotal - T.total : null;
  return '<div class="card" style="border-left:4px solid ' + (T.superseded ? '#c9ced4' : '#2457b8') + '"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><div><b>🧊 Tentative target (3D, approved)</b> <span class="sm mut">approved by ' + esc(T.approvedBy) + (T.at ? ' · ' + esc(String(T.at).slice(0, 10)) : '') + '</span>'
    + '<div class="sm">' + (T.superseded ? '<span class="pill gry">Superseded' + (T.supersededBy ? ' by ' + esc(T.supersededBy) : ' by the adopted estimate') + '</span>' : '<span class="pill blu">Working estimate until you adopt one</span>') + '</div></div>'
    + '<div class="r"><div class="b" style="font-size:18px' + (T.superseded ? ';text-decoration:line-through;color:#6b737b' : '') + '">' + money(T.total) + '</div>' + (diff != null && !T.superseded ? '<div class="sm mut">bid total is ' + money(Math.abs(diff)) + (diff >= 0 ? ' above' : ' below') + ' the target</div>' : '') + '</div></div></div>';
}
function targetChip(T){
  if (!T) return '';
  if (!T.approved) return '<span class="gc-psc-tg" style="display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font:600 11px system-ui,sans-serif;background:#fff6dd;color:#8a6200">🧊 3D estimate — needs approval</span>';
  return '<span class="gc-psc-tg" title="Approved by ' + esc(T.approvedBy) + '" style="display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font:600 11px system-ui,sans-serif;' + (T.superseded ? 'background:#eef0f2;color:#555">🧊 Target superseded' : 'background:#e8f0fd;color:#2457b8">🧊 Tentative target (3D, approved)' + (T.total != null ? ': ' + money(T.total) : '')) + '</span>';
}
/* the lead box / bid-portal rows: <span data-psc-target="<job>"> filled from one batched call */
var TG = { at: 0, map: {}, busy: false, want: {} };
function fillTargets(){
  var els = D.querySelectorAll('[data-psc-target]:not([data-psc-done])'); if (!els.length || TG.busy) return;
  var ids = []; Array.prototype.forEach.call(els, function(e){ var id = e.getAttribute('data-psc-target'); if (id && ids.indexOf(id) < 0) ids.push(id); });
  var fresh = Date.now() - TG.at < 60000, need = ids.filter(function(id){ return !fresh || !(id in TG.map); });
  var paint = function(){ Array.prototype.forEach.call(D.querySelectorAll('[data-psc-target]:not([data-psc-done])'), function(e){ var id = e.getAttribute('data-psc-target'); if (!(id in TG.map)) return; e.innerHTML = targetChip(TG.map[id]); e.setAttribute('data-psc-done', '1'); }); };
  if (!need.length) return paint();
  TG.busy = true;
  fn('planscope?targets=' + encodeURIComponent(need.slice(0, 60).join(','))).then(function(r){ var m = obj(r.targets); need.forEach(function(id){ TG.map[id] = m[id] || null; }); TG.at = Date.now(); }, function(){ need.forEach(function(id){ TG.map[id] = null; }); })
    .then(function(){ TG.busy = false; paint(); });
}
var TGT = 0;
try { new MutationObserver(function(){ if (TGT) return; TGT = setTimeout(function(){ TGT = 0; fillTargets(); }, 400); }).observe(D.documentElement, { childList: true, subtree: true }); } catch (e) { warn(e); }

/* 📋 the review — the owner's main working view */
function drawReview(v){
  var j = v.job, ad = v.autoDraft, gc = v.gc, R = v.review || {};
  if (!v.money || !ad) return '<div class="card">📋 The bid review (sub prices) is for an Owner / admin, an Executive, the office or an estimator.</div>';
  var st = ad.skip === 'xactimate' ? '' : ad.status === 'adopted' ? '<span class="pill grn">✅ Adopted' + (ad.adoptedName ? ' — ' + esc(ad.adoptedName) : '') + '</span>' : ad.status === 'ready' ? '<span class="pill grn">✅ Ready for review</span>' : '<span class="pill gold">🧮 Auto draft — keeps updating</span>';
  var roleChip = v.insurance ? '<span class="pill blu">🛡 Insurance</span>' : v.role === 'sub' ? '<span class="pill gry">🔧 We bid as a SUB</span>' : v.role === 'prime' ? '<span class="pill gry">🏛 We bid as PRIME</span>'
    : (v.crmLeadId ? '<span class="pill yel" style="cursor:pointer" data-gc-role="' + esc(v.crmLeadId) + '" data-can="1" title="Not known — treated as prime. Tap to mark it.">Prime or sub?</span>' : '<span class="pill yel" title="Not known — treated as prime">Prime or sub?</span>');
  var head = '<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><h1>📋 Bid review — ' + esc(j.title || 'Bid job') + '</h1><div class="mut">'
    + (R.dueAt ? 'GrayCo bid due <b>' + esc(when(R.dueAt)) + '</b>' : 'GrayCo due date not set') + (R.reviewDay ? ' · review day ' + esc(dayLabel(R.reviewDay)) + ' (on the estimator\'s schedule)' : '') + (j.due ? ' · sub bids due ' + esc(dayLabel(j.due)) : '') + '</div></div><div>' + roleChip + st + '</div></div>';
  if (ad.skip === 'xactimate') return head + '<div class="card"><h2>🛡 Estimated in Xactimate</h2><div class="mut">Insurance work is priced in Xactimate — no auto estimate draft here.</div><div style="margin-top:8px"><a class="btn p" href="' + esc(ad.link || '#insurance') + '" target="_blank" rel="noopener">Open the claim\'s Xactimate import</a>' + view3d(v) + '</div></div>';
  var att = arr(obj(v.preview).ourdue2d && v.preview.ourdue2d.lines).filter(function(x){ return !/^🧮|^✅/.test(x); });
  var attention = att.length ? '<div class="card" style="border-left:4px solid #D4A017"><b>Needs your attention</b><ul class="sm">' + att.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '';
  var sub = v.role === 'sub', byLine = sub && ad.view === 'lines';
  var rows = arr(ad.rows).map(function(r){ return rowHtml(r, v, byLine); }).join('');
  var subtotal = arr(ad.rows).reduce(function(n, r){ return n + rowCost(r); }, 0);
  var gcOn = !sub && gc && gc.on, gcTot = gcOn ? num(gc.total) : 0;
  var mult = ad.markup ? subMult() : 1, TT = totals(subtotal, gcTot, mult, taxOf(v)), mk = TT.markup, total = TT.total;
  var miss = arr(ad.rows).filter(function(r){ return rowCost(r) <= 0; }).map(function(r){ return r.trade; });
  var tot = '<table style="margin-top:8px;max-width:460px;margin-left:auto"><tr><td>Subtotal' + (sub ? ' <span class="sm mut">(by ' + (byLine ? 'line item' : 'trade') + ')</span>' : '') + '</td><td class="r b">' + money(subtotal) + '</td></tr>'
    + (gcOn ? '<tr><td>General conditions <span class="sm mut">(above)</span></td><td class="r">' + money(gcTot) + '</td></tr>' : '')
    + (TT.tax ? '<tr data-psc-mstax="1"><td>' + esc(taxOf(v).label) + ' <span class="sm mut">(job site in ' + esc(taxOf(v).state) + ' — built into the cost like the Estimate Builder)</span></td><td class="r">' + money(TT.tax) + '</td></tr>' : '')
    + (ad.markup ? '<tr><td>Overhead &amp; profit <span class="sm mut">(margin ' + Math.round((1 - 1 / mult) * 1000) / 10 + '% — your Estimate Builder setting)</span></td><td class="r">' + money(mk) + '</td></tr>' : '<tr><td class="sm mut" colspan="2">A SUB bid: no overhead, no profit / fee, no general conditions.</td></tr>')
    + '<tr><td class="b">Bid total' + (miss.length ? ' <span class="sm mut">+ ' + esc(miss.join(', ')) + ' TBD</span>' : '') + '</td><td class="r b" style="font-size:16px">' + money(total) + '</td></tr></table>';
  var toggle = sub ? '<div style="margin-bottom:8px"><span class="mut sm">Show the sub bid </span><button type="button" class="btn' + (byLine ? '' : ' p') + '" data-psc="view" data-v="trade">By trade</button><button type="button" class="btn' + (byLine ? ' p' : '') + '" data-psc="view" data-v="lines">By line item</button></div>' : '';
  var adopted = !!ad.adoptedEstId;
  return head + targetHtml(v, total) + attention + (gcOn || (gc && !sub) ? gcHtml(gc) : '') + '<div class="card">' + toggle + '<table><thead><tr><th style="width:22%">Trade</th><th>Options — click to choose</th><th class="r" style="width:16%">In estimate</th></tr></thead><tbody>' + (rows || '<tr><td colspan="3" class="mut">No trades yet — build the scopes from the plans (📝 Draft scopes).</td></tr>') + '</tbody></table>' + tot
    + '<div style="margin-top:12px"><button type="button" class="btn" data-psc="edit">' + (ST.edit ? '✔ Done editing' : '✏️ Edit line items') + '</button><button type="button" class="btn" data-psc="compare">🔍 Compare bids side by side</button>' + view3d(v)
    + '<button type="button" class="btn p" data-psc="adopt"' + (adopted ? ' disabled title="Already adopted"' : '') + '>✅ Adopt as my estimate</button><button type="button" class="btn" data-psc="reload">↻ Refresh</button></div></div>';
}
/* Mississippi contractor's tax by the JOB SITE's state: the server's (claude/statelic _lib/statetax.js or the job address), else the page's
   _gcMsTax.forJob (claude/statelic) — never the Estimate Builder's global setting */
function taxOf(v){
  var t = obj(v && v.tax); if (t.state || t.applies != null) return { state: s(t.state), applies: !!t.applies, pct: num(t.pct) || 3.5, label: s(t.label) || 'Mississippi Contractor\'s Tax (3.5%), included', license: s(t.license) };
  try { if (W._gcMsTax && typeof W._gcMsTax.forJob === 'function') { var r = obj(W._gcMsTax.forJob(v.job)); return { state: s(r.state), applies: !!r.applies, pct: num(r.msPct) || 3.5, label: 'Mississippi Contractor\'s Tax (' + (num(r.msPct) || 3.5) + '%), included', license: s(r.license) }; } } catch (e) { warn(e); }
  return { state: '', applies: false, pct: 0, label: '', license: '' };
}
/* the same order as the server's reviewTotals: subtotal + GC → + MS tax (built in) → × markup (prime only) */
function totals(subtotal, gc, mult, tax){
  var base = Math.round(((+subtotal || 0) + (+gc || 0)) * 100) / 100, tx = tax && tax.applies ? Math.round(base * tax.pct) / 100 : 0, m = +mult > 0 ? +mult : 1, wt = base + tx, mk = Math.round(wt * (m - 1) * 100) / 100;
  return { base: base, tax: tx, markup: mk, total: Math.round((wt + mk) * 100) / 100 };
}
/* ── 💲 Offer a price to a sub (an Owner / admin or an estimator — the server checks too): one sub, one trade, what GrayCo will pay ── */
function same(a, b){ a = norm(a); b = norm(b); return !!a && !!b && (a === b || a.indexOf(b) > -1 || b.indexOf(a) > -1); }
function offersOf(trade){ return arr(obj(ST.off).offers).filter(function(o){ return same(o.trade, trade); }); }
function offerCell(v, trade){
  if (!v.canOffer || !ST.off) return '';
  var L = offersOf(trade).map(function(o){
    var gone = o.status === 'withdrawn', r = obj(o.response);
    var st = gone ? '<span class="pill gry">withdrawn</span>' : o.status === 'accepted' ? '<span class="pill grn">✅ accepted</span>' : o.status === 'countered' ? '<span class="pill blu">↔ countered ' + money(r.amount) + '</span>' : o.status === 'declined' ? '<span class="pill red">✖ declined</span>' : '<span class="pill gold">offered</span>';
    return '<div class="sm" data-psc-offer="' + esc(o.id) + '" style="margin-top:4px;font-weight:400' + (gone ? ';opacity:.6' : '') + '">💲 ' + esc(o.company) + ' — ' + money(o.amount) + ' ' + st
      + '<div class="mut">by ' + esc(o.by) + ' · ' + esc(String(o.at).slice(0, 10)) + (arr(o.notified).length ? ' · notified ' + esc(String(o.notified[o.notified.length - 1].at).slice(0, 10)) : ' · not sent') + '</div>'
      + (gone ? '' : '<div>' + (o.status !== 'accepted' ? '<button type="button" class="btn" style="padding:3px 8px;font-size:11px" data-psc="oedit" data-id="' + esc(o.id) + '">Edit</button>' : '') + '<button type="button" class="btn" style="padding:3px 8px;font-size:11px" data-psc="onotify" data-id="' + esc(o.id) + '">Notify them</button><button type="button" class="btn" style="padding:3px 8px;font-size:11px" data-psc="owd" data-id="' + esc(o.id) + '">Withdraw</button></div>')
      + '<details><summary class="mut">log</summary>' + arr(o.log).map(function(l){ return '<div class="mut">' + esc(String(l.at).slice(0, 16).replace('T', ' ')) + ' · ' + esc(l.by) + ' · ' + esc(l.what) + (l.amount != null ? ' ' + money(l.amount) : '') + '</div>'; }).join('') + '</details></div>';
  }).join('');
  return '<div><button type="button" class="btn" style="padding:4px 8px;font-size:11.5px;margin-top:6px" data-psc="offer" data-tr="' + esc(trade) + '">💲 Offer a price to a sub…</button></div>' + L;
}
function offerDlg(){
  var d = ST.dlg; if (!d) return '';
  var info = obj(obj(obj(ST.off).trades)[d.trade]), cands = arr(info.candidates), dflt = obj(info.dflt), c = cands.filter(function(x){ return x.userId === d.userId; })[0] || {};
  var body;
  if (d.step === 'preview') body = '<div class="sm mut" style="margin-bottom:6px">This is exactly what <b>' + esc(d.company || c.company) + '</b> will see — only them, only on the <b>' + esc(d.trade) + '</b> scope. No other trade, total, cost, markup, GC, target or other bids.</div>'
    + '<div style="border:2px solid #D4A017;background:#fffbea;border-radius:10px;padding:10px 12px"><b style="font-size:15px">💲 GrayCo offer for this scope: ' + money(d.amount) + '</b>' + (d.note ? '<div style="white-space:pre-wrap;margin-top:4px">' + esc(d.note) + '</div>' : '') + '<div class="sm mut" style="margin-top:4px">This price is for you only, for this trade on this job. · Accept · Counter · Decline</div></div>'
    + '<div class="sm mut" style="margin-top:6px">Nothing is sent — they see it next time they open the job. Use “Notify them” afterwards to send the bid-site notice.</div>'
    + '<div style="margin-top:10px"><button type="button" class="btn p" data-psc="oconfirm">✅ Confirm offer</button><button type="button" class="btn" data-psc="oback">← Back</button><button type="button" class="btn" data-psc="ocancel">Cancel</button></div>';
  else body = (d.id ? '<div class="sm">Editing the offer to <b>' + esc(d.company) + '</b></div>' : '<label class="sm b" for="psc-osub">Sub</label><div><select id="psc-osub" data-psc-o="userId" style="width:100%">' + '<option value="">— pick one sub —</option>' + cands.map(function(x){ return '<option value="' + esc(x.userId) + '"' + (x.userId === d.userId ? ' selected' : '') + '>' + esc(x.company) + ' (' + esc(x.how) + ')</option>'; }).join('') + '</select>' + (cands.length ? '' : '<div class="sm mut">No sub is invited to / bidding on this trade, and no preferred sub for it.</div>') + '</div>')
    + '<label class="sm b" for="psc-oamt" style="display:block;margin-top:8px">Amount GrayCo will pay $</label><input id="psc-oamt" type="number" min="0" step="1" data-psc-o="amount" value="' + esc(d.amount != null ? d.amount : '') + '" style="width:160px">'
    + '<div class="sm mut">' + (dflt.amount != null && !d.id ? 'Default: ' + esc(dflt.from) + ' (' + money(dflt.amount) + ') — that trade only.' : 'No approved number for this trade — type it.') + ' No Mississippi tax is added: this is what we pay the sub.</div>'
    + '<label class="sm b" for="psc-onote" style="display:block;margin-top:8px">Note / terms (optional)</label><textarea id="psc-onote" data-psc-o="note" style="min-height:60px">' + esc(d.note || '') + '</textarea>'
    + (d.err ? '<div class="sm" style="color:#a5332a">' + esc(d.err) + '</div>' : '')
    + '<div style="margin-top:10px"><button type="button" class="btn p" data-psc="opreview">Preview →</button><button type="button" class="btn" data-psc="ocancel">Cancel</button></div>';
  return '<div style="position:fixed;inset:0;background:rgba(20,22,25,.35);display:flex;align-items:flex-start;justify-content:center;padding-top:60px;z-index:2" data-psc-dlgbg="1"><div class="card" role="dialog" aria-modal="true" aria-label="Offer a price to a sub" style="width:min(520px,94vw);box-shadow:0 10px 40px rgba(0,0,0,.25)"><h2>💲 ' + (d.id ? 'Edit offer' : 'Offer a price to a sub') + ' — ' + esc(d.trade) + '</h2>' + body + '</div></div>';
}
function readDlg(){ var m = host(), d = ST.dlg; if (!m || !d) return; Array.prototype.forEach.call(m.querySelectorAll('[data-psc-o]'), function(e){ var k = e.getAttribute('data-psc-o'); d[k] = k === 'amount' ? (s(e.value) === '' ? null : num(e.value)) : e.value; }); }
function rowCost(r){ var o = ST.cost[norm(r.trade)]; return o != null && isFinite(o) ? +o : num(r.cost); }
function rowHtml(r, v, byLine){
  var flagsFor = function(co){ var F = obj(v.flags), out = [];
    arr(F.low).forEach(function(x){ if (x.trade === r.trade && x.company === co) out.push('<span class="pill red">📉 ' + (x.count ? x.has + ' vs ' + x.stated + ' stated' : x.pct + '% low') + '</span>'); });
    arr(F.high).forEach(function(x){ if (x.trade === r.trade && x.company === co) out.push('<span class="pill yel">📈 ' + x.pct + '% high</span>'); });
    arr(F.addendum).forEach(function(x){ if (x.trade === r.trade && x.company === co) out.push('<span class="pill yel">🔁 before Add. ' + esc(x.num) + '</span>'); });
    return out.join(''); };
  var opts = [];
  if (r.selfPerform) { var o = obj(r.ours);
    opts.push('<button type="button" class="opt' + (r.choice === 'ours' ? ' sel' : '') + '" data-psc="pick" data-tr="' + esc(r.trade) + '" data-c="ours" aria-pressed="' + (r.choice === 'ours') + '"><span>' + (r.choice === 'ours' ? '◉' : '○') + ' <b>Our crews</b><div class="sm mut">' + esc(o.amount != null ? (o.from || 'priced') : (o.status || 'takeoff needed')) + '</div></span><span class="b">' + (o.amount != null ? money(o.amount) : '—') + '</span></button>'
      + (ST.edit ? '<div class="sm" style="margin:0 0 6px 18px">Our price $ <input type="number" min="0" step="1" style="width:110px" data-psc-ours="' + esc(r.trade) + '" value="' + (o.from === 'typed on the review' && o.amount != null ? o.amount : '') + '" aria-label="Our price for ' + esc(r.trade) + '"></div>' : '')); }
  arr(r.options).forEach(function(x){
    var c = 'sub:' + x.key, sel = r.choice === c, ok = !x.gaps;
    var det = (ok ? '✓ covers the checklist' : arr(x.gapList).map(function(g){ return '✗ ' + esc(g); }).join(' · ')) + (arr(x.excl).length ? '<div>Excludes: ' + arr(x.excl).slice(0, 4).map(esc).join('; ') + '</div>' : '') + (arr(x.incl).length ? '<div>Includes: ' + arr(x.incl).slice(0, 4).map(esc).join('; ') + '</div>' : '');
    var lines = byLine && arr(x.lines).length ? '<table class="sm" style="margin:4px 0 0">' + arr(x.lines).map(function(l){ return '<tr><td>' + esc(l.desc) + '</td><td class="r">' + (l.qty != null && l.qty !== '' ? esc(l.qty) + ' ' + esc(l.unit) : '') + '</td><td class="r">' + (l.amount != null ? money(+l.amount) : '') + '</td></tr>'; }).join('') + '</table>' : '';
    opts.push('<button type="button" class="opt' + (sel ? ' sel' : '') + '" data-psc="pick" data-tr="' + esc(r.trade) + '" data-c="' + esc(c) + '" aria-pressed="' + sel + '"><span>' + (sel ? '◉' : '○') + ' <b>' + esc(x.company) + '</b> ' + (x.awarded ? '<span class="pill grn">🏆 awarded</span>' : '') + flagsFor(x.company) + (arr(r.options).length === 1 ? '<span class="pill yel">⚠ 1 bid</span>' : '') + '<div class="sm mut">' + det + '</div>' + lines + '</span><span class="b">' + money(x.amount) + '</span></button>');
  });
  var cov = arr(v.coverage).filter(function(c){ return c.trade === r.trade; })[0] || {};
  if (!opts.length) opts.push('<span class="pill red">❌ No bids — find a sub</span> <span class="mut sm">invited ' + (cov.invited || 0) + ' · viewed ' + (cov.viewed || 0) + '</span>');
  var cost = rowCost(r), using = r.source === 'ours' ? 'using ours' : r.source === 'sub' ? 'using sub' : 'needs pricing';
  var cell = ST.edit ? '<input type="number" min="0" step="1" style="width:110px;text-align:right" data-psc-cost="' + esc(r.trade) + '" value="' + (cost || '') + '" aria-label="Price in estimate for ' + esc(r.trade) + '">' : (cost > 0 ? money(cost) : '$0');
  return '<tr><td class="b">' + esc(r.trade) + (r.selfPerform ? ' <span class="pill gold">🏠 we self-perform</span>' : '') + offerCell(v, r.trade) + '</td><td>' + opts.join('') + '</td><td class="r b">' + cell + '<div class="sm mut">' + esc(cost > 0 ? using : 'No bid — $0, needs pricing') + '</div></td></tr>';
}
function gcHtml(gc){
  if (!gc.on) return '<div class="card"><b>General conditions</b> <span class="mut sm">— ' + esc(gc.why || 'none') + '</span> <button type="button" class="btn" data-psc="gcon" data-on="1">Add general conditions (we\'re prime)</button></div>';
  var L = arr(gc.lines).map(function(l){
    var conf = confBadge(l.conf);
    /* patch OWNERANS (owner 12/15, the Superintendent line: "show a spot to fill in the general conditions pricing"): every GC line is a
       fill-in field, always (not only in ✎ edit) — Superintendent $ / month, each item's price; blank = $0 and "needs a price" */
    var price = '<input type="number" min="0" step="1" inputmode="decimal" placeholder="fill in" style="width:100px" data-psc-gci="' + esc(l.name) + '" value="' + (l.price != null ? l.price : '') + '" aria-label="' + esc(l.name) + (l.basis === 'month' ? ' $ per month' : ' price') + '">' + (l.basis === 'month' ? ' <span class="sm mut">/mo</span>' : '');
    return '<tr><td>' + esc(l.name) + (l.from && l.name === 'Superintendent' ? ' <span class="sm mut">' + conf + ' ' + esc(l.from) + '</span>' : '') + '</td><td>' + price + '</td><td>' + (l.basis === 'month' ? (l.months != null ? '× ' + l.months + ' mo' : '') : 'lump sum') + '</td><td class="r">' + (l.amount != null ? money(l.amount) : '$0 <span class="pill yel">' + esc(l.needs) + '</span>') + '</td></tr>';
  }).join('');
  var d = obj(gc.duration);
  return '<div class="card"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><h2>🏗 General conditions <span class="sm mut">(GrayCo is prime)</span></h2><span class="sm">Duration: ' + (d.months != null ? confBadge(d.conf) + ' <b>' + d.months + ' months</b> <span class="mut">' + esc(d.from) + '</span>' : '<span class="pill yel">needs duration</span>')
    + ' · months <input type="number" min="0" step="0.5" inputmode="decimal" placeholder="fill in" style="width:70px" data-psc-gc="months" value="' + (d.months != null ? d.months : '') + '" aria-label="Duration in months">' + '</span></div>'   /* patch OWNERANS: always a fill-in (the super $ / month is on its line) */
    + '<table><thead><tr><th>Item</th><th>Price</th><th>Basis</th><th class="r">Amount</th></tr></thead><tbody>' + L
    + '<tr><td colspan="3">Cushion — ' + esc(obj(gc.cushion).label) + '</td><td class="r">' + money(obj(gc.cushion).amount) + '</td></tr><tr><td colspan="3" class="b">General conditions total</td><td class="r b">' + money(gc.total) + '</td></tr></tbody></table>'
    + (arr(gc.needs).length ? '<div class="sm mut" style="margin-top:4px">Left out until priced: ' + arr(gc.needs).map(esc).join(' · ') + '</div>' : '')
    + '<div style="margin-top:6px"><button type="button" class="btn" data-psc="gcon" data-on="0">Remove general conditions</button></div></div>';
}

/* 📝 draft scopes */
function linesOut(L){ return arr(L).map(function(x){ return s(x.text) + (s(x.ref) ? ' (' + s(x.ref) + ')' : ''); }).join('\n'); }
function linesIn(t){ return s(t).split('\n').map(function(l){ l = s(l); if (!l) return null; var m = /^(.*?)\s*\(([^()]{1,80})\)\s*$/.exec(l); return m ? { text: m[1], ref: m[2] } : { text: l, ref: '' }; }).filter(Boolean); }
/* patch SCOPEACC: the finder's % per trade (the evidence tier's hit rate on the labelled benchmark — scopeacc-core.js) + why */
function saPill(d){ if (typeof d.conf !== 'number') return ''; return ' <span class="pill ' + (d.conf >= 90 ? 'grn' : d.conf >= 60 ? 'yel' : 'red') + '" title="' + esc(s(d.confRule) + (d.confBasis ? ' — ' + d.confBasis : '')) + '">' + d.conf + '% · ' + esc(d.confLabel) + '</span>'
  + (d.review ? ' <span class="pill gry">' + (d.review.decision === 'keep' ? '✅ kept' : d.review.decision === 'no' ? '✖ not in scope' : '✏️ renamed') + '</span>' : d.question ? ' <span class="pill red">⚠ question</span>' : ''); }
function saWhy(d){ return s(d.confWhy) ? '<div class="sm src" style="margin:-2px 0 6px">' + esc(d.confWhy) + '</div>' : ''; }
function drawScopes(v){
  var ps = obj(v.ps), D2 = arr(ST.drafts), run = obj(ps.run);
  var top = '<div class="card"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><div><h2>📝 Draft scopes per trade</h2><div class="mut sm">Status: <b>' + esc(ps.status === 'published' ? 'published to the bid site' : ps.status === 'running' ? 'reading the plans…' : ps.status === 'error' ? 'error — ' + s(ps.why) : D2.length ? 'DRAFT — subs see nothing until you publish' : 'not built yet') + '</b>'
    + (run.pages ? ' · read ' + (Array.isArray(run.files) ? run.files.length : num(run.files)) + ' file(s), ' + run.pages + ' pages' + (run.capped ? ' (capped)' : '') : '') + '</div><div class="sm">🔵 stated on the plans · 🟡 measured / worked out — check · blank = not stated (no number)</div></div>'
    + '<div>' + (D2.length ? '<button type="button" class="btn p" data-psc="sareview" title="Lowest % first — keep / not in scope / rename in one tap">✅ Review scopes</button>' : '') + '<button type="button" class="btn' + (D2.length ? '' : ' p') + '" data-psc="build">📐 Build scopes from plans</button>' + (D2.length ? '<button type="button" class="btn" data-psc="save">💾 Save draft</button><button type="button" class="btn p" data-psc="publish">📢 Publish to bid site</button>' : '') + '</div></div></div>';
  return top + D2.map(function(d, i){
    var counts = arr(d.counts).map(function(c){ return '<tr><td>' + esc(c.item) + '</td><td>' + (c.qty != null ? confBadge(c.conf) + ' ' + esc(c.qty) + ' ' + esc(c.unit) : '<span class="mut">not stated</span>') + '</td><td class="src">' + esc(c.source) + '</td></tr>'; }).join('');
    return '<div class="card"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><h2>' + esc(d.trade) + saPill(d) + (d.selfPerform ? ' <span class="pill gold" title="Staff only — subs never see this">🏠 We also self-perform</span>' : '') + (d.status === 'published' ? ' <span class="pill grn">published</span>' : ' <span class="pill gry">draft</span>') + '</h2>'
      + '<label class="sm"><input type="checkbox" data-psc-skip="' + i + '"' + (d.skip ? '' : ' checked') + '> post this trade</label></div>' + saWhy(d)
      + '<div class="grid"><div><b>Includes</b> <span class="sm mut">(one per line; “(A-601)” = sheet ref)</span><textarea data-psc-f="inclusions" data-i="' + i + '" aria-label="Includes">' + esc(linesOut(d.inclusions)) + '</textarea></div>'
      + '<div><b>Excluded / by others</b><textarea data-psc-f="exclusions" data-i="' + i + '" aria-label="Excludes">' + esc(linesOut(d.exclusions)) + '</textarea></div></div>'
      + '<div style="margin-top:8px"><b>Stated counts</b>' + (counts ? '<table class="sm"><tbody>' + counts + '</tbody></table>' : ' <span class="mut sm">none stated on the plans</span>') + '</div>'
      + '<div class="sm" style="margin-top:6px"><b>References:</b> <span class="src">' + arr(d.refs).map(function(r){ return esc(r.ref); }).join(' · ') + '</span></div>'
      + '<div style="margin-top:8px"><b>Bid checklist — “your bid must cover”</b><textarea style="min-height:120px" data-psc-f="checklist" data-i="' + i + '" aria-label="Checklist">' + esc(arr(d.checklist).map(function(c){ return c.text; }).join('\n')) + '</textarea></div></div>';
  }).join('');
}
/* 📊 coverage */
function drawCoverage(v){
  return '<div class="card"><h2>📊 Bid coverage by trade</h2><table><thead><tr><th>Trade</th><th class="r">Invited</th><th class="r">Viewed</th><th class="r">Bids</th>' + (v.money ? '<th class="r">Low</th><th class="r">High</th>' : '') + '<th>Checklist coverage</th></tr></thead><tbody>'
    + arr(v.coverage).map(function(r){ var ck = obj(r.checklist);
      return '<tr' + (r.red ? ' style="background:#fdeceb"' : '') + '><td class="b">' + esc(r.trade) + (r.selfPerform ? ' <span class="pill gold">🏠</span>' : '') + '</td><td class="r">' + r.invited + '</td><td class="r">' + r.viewed + '</td><td class="r b"' + (r.red ? ' style="color:#a5332a"' : '') + '>' + (r.red ? '❌ 0' : r.bids) + '</td>'
        + (v.money ? '<td class="r">' + money(r.low) + '</td><td class="r">' + money(r.high) + '</td>' : '') + '<td>' + (ck.total ? ck.covered + ' / ' + ck.total + (ck.company ? ' <span class="sm mut">best: ' + esc(ck.company) + '</span>' : '') : '<span class="mut">—</span>') + '</td></tr>'; }).join('')
    + '</tbody></table></div>';
}
/* 🔔 alert preview */
function drawAlerts(v){
  var P = obj(v.preview), one = function(a, when){ a = obj(a); return '<div class="card"><h2>' + esc(a.title) + '</h2><div class="sm mut">' + esc(when) + '</div><ul>' + arr(a.lines).map(function(l){ return '<li>' + esc(l) + '</li>'; }).join('') + '</ul><div class="sm" style="margin-top:6px"><b>Text (to the estimator, held in quiet hours):</b> ' + esc(a.text) + '</div></div>'; };
  return one(P.subdue, 'When the sub bids are due — once per job, to the job\'s estimator (else Owner 1), 🔔 + text') + one(P.ourdue2d, '2 days before the GrayCo bid is due — once per job');
}
/* ⚙ scope rules + settings */
function drawRules(v){
  var st = obj(v.settings), R = obj(st.rules), sp = arr(st.selfPerform), G = obj(st.gc);
  var trades = arr(ST.drafts).map(function(d){ return d.trade; }); Object.keys(R).forEach(function(t){ if (trades.indexOf(t) < 0) trades.push(t); });
  var items = arr(G.items).length ? G.items : [];
  return '<div class="card"><h2>⚙ Scope rules per trade</h2><div class="sm mut">Applied on top of every build: always include / always exclude / always on the bid checklist (one per line). Owner / admin only.</div>'
    + trades.map(function(t){ var r = obj(R[t]); return '<details style="margin-top:8px"><summary class="b">' + esc(t) + '</summary><div class="grid" style="margin-top:6px"><div>Always include<textarea data-psc-rule="include" data-t="' + esc(t) + '">' + esc(arr(r.include).join('\n')) + '</textarea></div><div>Always exclude<textarea data-psc-rule="exclude" data-t="' + esc(t) + '">' + esc(arr(r.exclude).join('\n')) + '</textarea></div></div><div>Always on the checklist<textarea data-psc-rule="checklist" data-t="' + esc(t) + '">' + esc(arr(r.checklist).join('\n')) + '</textarea></div></details>'; }).join('')
    + '<div style="margin-top:8px"><input type="text" placeholder="Add a trade…" data-psc-newtrade aria-label="Add a trade"></div></div>'
    + '<div class="card"><h2>🏠 Trades our crews do</h2><div class="sm mut">Still posted to subs; staff see “🏠 We also self-perform” and pick ours or a sub bid on the review.</div><textarea data-psc-sp style="min-height:56px">' + esc(sp.join('\n')) + '</textarea>'
    + '<div style="margin-top:6px">Flag a bid 📉 below the others by <input type="number" min="5" max="90" style="width:64px" data-psc-low value="' + esc(st.lowPct || 25) + '">% · 📈 above by <input type="number" min="5" max="300" style="width:64px" data-psc-high value="' + esc(st.highPct || 40) + '">%</div></div>'
    + '<div class="card"><h2>🏗 General conditions template</h2><div class="sm mut">Prime commercial / multifamily jobs. No price = “needs price” (left out of the total).</div><table><thead><tr><th>Item</th><th>Basis</th><th>Price</th></tr></thead><tbody>'
    + items.map(function(it, i){ return '<tr><td><input type="text" data-psc-gt="name" data-i="' + i + '" value="' + esc(it.name) + '" aria-label="Item"></td><td><select data-psc-gt="basis" data-i="' + i + '"><option value="month"' + (it.basis === 'month' ? ' selected' : '') + '>per month</option><option value="lump"' + (it.basis === 'lump' ? ' selected' : '') + '>lump sum</option></select></td><td><input type="number" min="0" data-psc-gt="price" data-i="' + i + '" value="' + (it.price != null ? it.price : '') + '" aria-label="Price"></td></tr>'; }).join('')
    + '</tbody></table><div style="margin-top:6px">Cushion <input type="number" min="0" max="50" style="width:64px" data-psc-cush value="' + esc(G.cushionPct != null ? G.cushionPct : 10) + '">% of <select data-psc-cushon><option value="gc"' + (G.cushionOn !== 'job' ? ' selected' : '') + '>the GC items</option><option value="job"' + (G.cushionOn === 'job' ? ' selected' : '') + '>the job cost</option></select></div>'
    + '<div style="margin-top:10px"><button type="button" class="btn p" data-psc="saveset">💾 Save settings</button></div></div>';
}

/* ── actions ── */
function grabDrafts(){
  var m = host(); if (!m || !ST.drafts) return;
  Array.prototype.forEach.call(m.querySelectorAll('[data-psc-f]'), function(t){ var d = ST.drafts[+t.getAttribute('data-i')]; if (!d) return; var f = t.getAttribute('data-psc-f');
    if (f === 'checklist') d.checklist = s(t.value).split('\n').map(s).filter(Boolean).map(function(x){ return { text: x }; }); else d[f] = linesIn(t.value); });
  Array.prototype.forEach.call(m.querySelectorAll('[data-psc-skip]'), function(c){ var d = ST.drafts[+c.getAttribute('data-psc-skip')]; if (d) d.skip = !c.checked; });
}
function act(p, done){ ST.busy = true; draw(); return p.then(function(r){ if (done) toast(done); return r; }, function(e){ toast(s(e && e.message) || 'Failed', true); throw e; }).then(function(r){ ST.busy = false; return load().then(function(){ return r; }); }, function(){ ST.busy = false; draw(); }); }
function onChange(e){
  var t = e.target; if (!t) return;
  if (t.hasAttribute('data-psc-f') || t.hasAttribute('data-psc-skip')) { ST.dirty = true; grabDrafts(); return; }
  if (t.hasAttribute('data-psc-cost')) { var k = norm(t.getAttribute('data-psc-cost')); if (s(t.value) === '') delete ST.cost[k]; else ST.cost[k] = Math.max(0, num(t.value)); draw(); return; }
  if (t.hasAttribute('data-psc-ours')) { act(post({ op: 'pick', trade: t.getAttribute('data-psc-ours'), ours: s(t.value) === '' ? null : num(t.value) }), 'Our price saved'); return; }
  if (t.hasAttribute('data-psc-gc')) { var g = {}; g[t.getAttribute('data-psc-gc')] = s(t.value) === '' ? '' : num(t.value); act(post({ op: 'gc', gc: g }), 'General conditions updated'); return; }
  if (t.hasAttribute('data-psc-gci')) { var it = {}; it[t.getAttribute('data-psc-gci')] = { price: s(t.value) === '' ? null : num(t.value) };
    if (t.getAttribute('data-psc-gci') === 'Superintendent') act(post({ op: 'gc', gc: { superMonthly: s(t.value) === '' ? '' : num(t.value) } }), 'Super rate saved'); else act(post({ op: 'gc', gc: { items: it } }), 'Price saved'); return; }
  if (t.hasAttribute('data-psc-newtrade') && s(t.value)) { var R = obj(obj(ST.v).settings).rules = obj(obj(ST.v).settings.rules); R[s(t.value)] = { include: [], exclude: [], checklist: [] }; draw(); }
}
function readSettings(){
  var m = host(), st = obj(obj(ST.v).settings), out = { op: 'settings', rules: {}, gc: { items: [] } };
  Object.keys(obj(st.rules)).forEach(function(k){ out.rules[k] = obj(st.rules[k]); });
  Array.prototype.forEach.call(m.querySelectorAll('[data-psc-rule]'), function(t){ var k = t.getAttribute('data-t'); out.rules[k] = out.rules[k] || {}; out.rules[k][t.getAttribute('data-psc-rule')] = s(t.value).split('\n').map(s).filter(Boolean); });
  var spT = m.querySelector('[data-psc-sp]'); if (spT) out.selfPerform = s(spT.value).split(/\n|,/).map(s).filter(Boolean);
  var lo = m.querySelector('[data-psc-low]'), hi = m.querySelector('[data-psc-high]'); if (lo) out.lowPct = num(lo.value); if (hi) out.highPct = num(hi.value);
  var rows = {}; Array.prototype.forEach.call(m.querySelectorAll('[data-psc-gt]'), function(t){ var i = t.getAttribute('data-i'); rows[i] = rows[i] || {}; rows[i][t.getAttribute('data-psc-gt')] = t.value; });
  Object.keys(rows).forEach(function(i){ var r = rows[i]; if (s(r.name)) out.gc.items.push({ name: s(r.name), basis: r.basis === 'lump' ? 'lump' : 'month', price: s(r.price) === '' ? null : num(r.price) }); });
  var c = m.querySelector('[data-psc-cush]'), co = m.querySelector('[data-psc-cushon]'); out.gc.cushionPct = c ? num(c.value) : 10; out.gc.cushionOn = co && co.value === 'job' ? 'job' : 'gc';
  return out;
}
function onClick(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-psc]') : null;
  if (!b) { if (e.target === host()) close(); return; }
  var a = b.getAttribute('data-psc');
  if (a === 'x') return close();
  if (a === 'tab') { if (ST.tab === 'scopes') grabDrafts(); ST.tab = b.getAttribute('data-t'); return draw(); }
  if (a === 'reload') return load();
  if (a === 'sareview') { grabDrafts(); if (!W._gcScopeReview) return toast('The review is still loading — try again.', true);   /* patch SCOPEACC */
    return W._gcScopeReview.open(ST.jobId, { drafts: ST.dirty ? ST.drafts : null, title: s(obj(obj(ST.v).job).title), onDone: function(){ ST.dirty = false; load(); } }); }
  if (a === 'edit') { ST.edit = !ST.edit; return draw(); }
  if (a === '3d') return open3d();
  if (a === 'compare') { try { if (W._gcSys && W._gcSys.bp && W._gcSys.bp.bids) { close(); return W._gcSys.bp.bids(ST.jobId || b.getAttribute('data-job')); } } catch (x) { warn(x); } return toast('Open 📊 Bids on the bid job to compare side by side.'); }
  if (a === 'pick') { var c = b.getAttribute('data-c'); return act(post({ op: 'pick', trade: b.getAttribute('data-tr'), choice: c }), c === 'ours' ? 'Using our crews' : 'Using that sub bid'); }
  if (a === 'view') return act(post({ op: 'pick', view: b.getAttribute('data-v') }));
  if (a === 'gcon') return act(post({ op: 'gc', gc: { on: b.getAttribute('data-on') === '1' } }), 'General conditions ' + (b.getAttribute('data-on') === '1' ? 'added' : 'removed'));
  if (a === 'build') return act(post({ op: 'build' }).then(function(r){ ST.dirty = false; return r; }), 'Reading the plans — the drafts appear here when done');
  if (a === 'save') { grabDrafts(); return act(post({ op: 'save', drafts: ST.drafts }).then(function(r){ ST.dirty = false; return r; }), 'Draft saved — subs see nothing yet'); }
  if (a === 'publish') { grabDrafts(); var keep = ST.drafts; return act(post({ op: 'save', drafts: keep }).then(function(){ return post({ op: 'publish' }); }).then(function(r){ ST.dirty = false; return r; }), 'Published to the bid site'); }
  if (a === 'saveset') return act(post(readSettings()), 'Settings saved');
  if (a === 'adopt') return adopt();
  if (a === 'offer') { var tr = b.getAttribute('data-tr'), df = obj(obj(obj(obj(ST.off).trades)[tr]).dflt); ST.dlg = { trade: tr, step: 'form', userId: '', amount: df.amount != null ? df.amount : null, note: '' }; return draw(); }
  if (a === 'oedit') { var o0 = arr(obj(ST.off).offers).filter(function(o){ return o.id === b.getAttribute('data-id'); })[0]; if (!o0) return; ST.dlg = { id: o0.id, trade: o0.trade, step: 'form', userId: o0.userId, company: o0.company, amount: o0.amount, note: o0.note }; return draw(); }
  if (a === 'ocancel') { ST.dlg = null; return draw(); }
  if (a === 'oback') { ST.dlg.step = 'form'; return draw(); }
  if (a === 'opreview') { readDlg(); var d0 = ST.dlg; d0.err = !d0.id && !d0.userId ? 'Pick the sub.' : !(num(d0.amount) > 0) ? 'Type the amount GrayCo will pay.' : ''; if (!d0.err) { d0.step = 'preview'; if (!d0.id) { var cc = arr(obj(obj(obj(ST.off).trades)[d0.trade]).candidates).filter(function(x){ return x.userId === d0.userId; })[0]; d0.company = cc ? cc.company : ''; } } return draw(); }
  if (a === 'oconfirm') { var d1 = ST.dlg; ST.dlg = null; return act(post({ op: 'offer', id: d1.id || undefined, trade: d1.trade, userId: d1.userId, amount: d1.amount, note: d1.note }), d1.id ? 'Offer updated' : 'Offer saved — only ' + (d1.company || 'that sub') + ' sees it (nothing sent)'); }
  if (a === 'owd') return act(post({ op: 'offer-withdraw', id: b.getAttribute('data-id') }), 'Offer withdrawn — gone from the sub\'s view (kept in the log)');
  if (a === 'onotify') return act(post({ op: 'offer-notify', id: b.getAttribute('data-id') }), 'Notice sent through the bid site (the amount is not in it)');
}

/* ✅ Adopt as my estimate: a real Estimate Builder record (never over a staff estimate — always a new one), then the server notes it */
function estLines(v){
  var ad = obj(v.autoDraft), sub = v.role === 'sub', lineMult = sub ? 1 : 'type', at = nowIso(), out = [];
  arr(ad.rows).forEach(function(r, i){
    var cost = rowCost(r), base = { id: 'ps_' + Date.now().toString(36) + '_' + i, qty: 1, unit: 'lump sum', cat: r.trade, mult: lineMult, fromPlanScope: true };
    if (r.source === 'sub' && r.sub && cost > 0) {
      if (sub && ad.view === 'lines' && arr(r.sub.lines).some(function(l){ return l && l.amount != null; })) { arr(r.sub.lines).forEach(function(l, k){ if (l.amount == null) return; out.push(Object.assign({}, base, { id: base.id + '_' + k, desc: r.trade + ' — ' + s(l.desc), cost: num(l.amount), type: 'sub', supplier: r.sub.company, bidRef: { from: 'plan scope review', key: r.sub.key, jobId: ST.jobId, company: r.sub.company, trade: r.trade, amount: r.sub.amount, addedAt: at, addedBy: me() } })); }); return; }
      out.push(Object.assign({}, base, { desc: r.trade + ' — subcontractor bid (' + r.sub.company + ')', cost: cost, type: 'sub', supplier: r.sub.company, bidRef: { from: 'plan scope review', key: r.sub.key, jobId: ST.jobId, company: r.sub.company, trade: r.trade, amount: r.sub.amount, exclusions: arr(r.sub.excl), addedAt: at, addedBy: me() } }));
    } else if (r.source === 'ours') out.push(Object.assign({}, base, { desc: r.trade + ' — our crews' + (cost > 0 ? '' : ' (takeoff needed — price needed)'), cost: cost, type: 'labor' }));
    else out.push(Object.assign({}, base, { desc: r.trade + ' — No bid — $0, needs pricing', cost: cost, type: 'sub' }));
  });
  var gc = obj(v.gc);
  if (!sub && gc.on) { arr(gc.lines).forEach(function(l, k){ out.push({ id: 'psgc_' + Date.now().toString(36) + '_' + k, desc: 'General conditions — ' + l.name + (l.amount == null ? ' (' + l.needs + ')' : l.basis === 'month' ? ' (' + money(l.price) + '/mo × ' + l.months + ' mo)' : ''), cost: l.amount == null ? 0 : num(l.amount), qty: 1, unit: 'lump sum', cat: 'General', type: 'other', mult: 'type', fromPlanScope: true }); });
    if (obj(gc.cushion).amount > 0) out.push({ id: 'psgc_cush_' + Date.now().toString(36), desc: 'General conditions — cushion ' + s(gc.cushion.label), cost: num(gc.cushion.amount), qty: 1, unit: 'lump sum', cat: 'General', type: 'other', mult: 'type', fromPlanScope: true }); }
  return out;
}
function writeEst(rec){
  try { if (typeof W._gcSetEstimates === 'function') W._gcSetEstimates(function(prev){ var a = arr(prev).slice(); a.unshift(rec); return a; }); } catch (e) { warn(e); }
  try { if (typeof W.idbGet === 'function' && typeof W.idbSet === 'function') Promise.resolve(W.idbGet('estimates')).then(function(list){ list = arr(list).slice(); list.unshift(rec); return Promise.resolve(W.idbSet('estimates', list)).then(function(){ try { W.__GC_MANUAL_SAVE__ = true; if (W._supaUpsert) W._supaUpsert('estimates', list); } catch (e) { warn(e); } }); }).catch(warn); } catch (e) { warn(e); }
  return rec;
}
function adopt(){
  var v = ST.v; if (!v || !v.autoDraft) return;
  if (v.autoDraft.adoptedEstId) return toast('Already adopted into ' + (v.autoDraft.adoptedName || 'an estimate') + '.');
  var r = { pid: '', p: null }; try { if (W._gcBidEst && W._gcBidEst.resolve) r = W._gcBidEst.resolve(ST.jobId) || r; } catch (e) { warn(e); }
  var p = obj(r.p), lines = estLines(v), at = nowIso(), st = {};
  try { if (typeof settings !== 'undefined' && settings) st = JSON.parse(JSON.stringify(settings)); } catch (e) {}
  var tx = taxOf(v), txm = tx.applies ? 1 + tx.pct / 100 : 1;
  if (tx.state) { st.jobState = tx.applies ? 'MS' : tx.state; if (tx.applies) st.msContractorTax = tx.pct; }   /* the builder adds the MS tax into every line's cost (lineBaseCost) by this — the job site's state */
  var tc = lines.reduce(function(n, l){ return n + num(l.cost) * num(l.qty) * txm; }, 0), sub = v.role === 'sub';
  var th = lines.reduce(function(n, l){ return n + num(l.cost) * num(l.qty) * txm * (l.mult === 1 ? 1 : subMult()); }, 0);
  var rec = { id: 'est_' + Date.now() + '_' + Math.floor(Math.random() * 1000), _isDraft: false, name: s(p.name) || s(v.job.title) || 'Estimate', gc: s(p.client), num: s(p.autoPO || p.po), estimator: me(), date: at.slice(0, 10), status: 'Draft',
    notes: 'From the 📋 Bid review (plans to bid)' + (sub ? ' — a SUB bid: no overhead, profit or general conditions.' : '') + (tx.applies ? ' ' + tx.label + '.' : '') + (tx.license ? ' License (' + tx.state + '): ' + tx.license + '.' : ''), jobState: tx.state || undefined, address: s(p.address), pid: s(p.id), leadId: s(v.crmLeadId), bidJobId: ST.jobId,
    scope: { text: '', inc: '', exc: '', notes: '' }, settings: st, jobMult: 'mat', ovrMult: 1.5, useOvr: false, lines: lines, totalCost: Math.round(tc * 100) / 100, totalCharge: Math.round(th * 100) / 100,
    versions: [], versionNo: 1, createdAt: at, firstSavedAt: at, savedAt: at, updatedAt: at, source: 'plan scope review', createdFrom: 'bid review (sub bids + our crews)', createdBy: me() };
  ST.busy = true; draw();
  post({ op: 'adopt', estId: rec.id, estName: rec.name }).then(function(){
    writeEst(rec); TG.at = 0; toast('✅ Adopted — a new estimate "' + rec.name + '" (your own estimates are never overwritten)');
    try { if (typeof W._gcOpenEstimateObj === 'function') { close(); W._gcOpenEstimateObj(rec); return; } } catch (e) { warn(e); }
    return load();
  }, function(e){ toast(s(e && e.message) || 'Could not adopt', true); }).then(function(){ ST.busy = false; draw(); });
}

/* ── entry points: the 📐 buttons, the #bidreview= link ── */
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-psc-open]') : null; if (!b) return;
  e.preventDefault(); e.stopPropagation(); open(b.getAttribute('data-psc-open'), b.getAttribute('data-tab') || 'review');
}, true);
D.addEventListener('keydown', function(e){ if (e.key === 'Escape' && host()) close(); });
function fromHash(){ var m = /^#bidreview=([^&]+)/.exec(s(W.location && W.location.hash)); if (m) { try { open(decodeURIComponent(m[1]), 'review'); } catch (e) { warn(e); } } }
W.addEventListener('hashchange', fromHash);
if (D.readyState === 'complete') setTimeout(fromHash, 1500); else W.addEventListener('load', function(){ setTimeout(fromHash, 1500); });

/* ── the Estimate Builder's 🤖 auto-estimate: the server reader, prices only from our books ── */
function book(){
  var out = [];
  try { if (typeof rates !== 'undefined') arr(rates).forEach(function(r){ if (r && r.desc) out.push({ desc: r.desc, cost: num(r.cost), unit: r.unit, cat: r.cat, type: r.type, from: 'rate book' }); }); } catch (e) {}
  try { arr(crm().customProducts || W._gcAllProducts).forEach(function(p){ if (p && p.name) out.push({ desc: p.name, cost: num(p.cost), unit: p.unit, cat: p.cat, type: 'material', from: 'products' }); }); } catch (e) {}
  try { arr(crm().laborRates).forEach(function(l){ var n = s(l && (l.name || l.role || l.desc)); if (n) out.push({ desc: n, cost: num(l.rate || l.cost), unit: s(l.unit) || 'per hour', cat: 'Labor', type: 'labor', from: 'labor rates' }); }); } catch (e) {}
  return out.slice(0, 400);
}
function q(id){ return D.getElementById(id); }
W._gcPlanScopeAutoEst = function(){
  var inp = q('ca-input'), input = s(inp && inp.value), status = q('ca-status'), prev = q('ca-preview'), btn = q('ca-run-btn');
  var say = function(t, bad){ if (status) { status.style.display = 'block'; status.innerHTML = bad ? '<span style="color:var(--red)">' + esc(t) + '</span>' : esc(t); } else toast(t, bad); };
  if (!input) return say('Paste a scope, takeoff, or project description first.', true);
  var jobName = s(q('ca-jobname') && q('ca-jobname').value) || s(q('ej-name') && q('ej-name').value) || 'this project';
  var doScope = !!(q('ca-scope') && q('ca-scope').checked), doReplace = !!(q('ca-replace') && q('ca-replace').checked);
  say('Reading your takeoff — prices only from your Rate Book, Products and Labor Rates…'); if (prev) prev.style.display = 'none'; if (btn) { btn.disabled = true; btn.textContent = 'Processing...'; }
  return fn('planscope', { op: 'autoest', input: input, jobName: jobName, book: book() }).then(function(r){
    var made = arr(r.lines).map(function(l){ return { id: (typeof uid === 'function' ? uid() : 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)), desc: l.desc, cost: num(l.cost), qty: num(l.qty) || 1, cat: l.cat || 'General', type: l.type || 'other', mult: 'type', unit: l.unit || '', priceNeeded: !!l.priceNeeded,
      calcNote: l.priceNeeded ? 'price needed — not in the Rate Book / Products / Labor Rates' : 'price from ' + (l.from || 'rate book') + ': ' + l.book }; });
    try { if (doReplace) lines.length = 0; made.forEach(function(l){ lines.push(l); }); } catch (e) { warn(e); }
    if (doScope && (r.scopeText || arr(r.inclusions).length || arr(r.exclusions).length)) { try {
      scope.text = s(r.scopeText); scope.inc = arr(r.inclusions).join('\n'); scope.exc = arr(r.exclusions).join('\n');
      ['text', 'inc', 'exc'].forEach(function(k){ var el = q('scope-' + k); if (el) el.value = scope[k]; });
      openSlots[activeSlot].scope = Object.assign({}, scope); if (typeof saveScope === 'function') saveScope(); } catch (e) { warn(e); } }
    try { if (r.jobName && q('ej-name') && !s(q('ej-name').value)) q('ej-name').value = r.jobName; } catch (e) {}
    try { openSlots[activeSlot].lines = lines; } catch (e) {}
    var need = made.filter(function(l){ return l.priceNeeded; }).length;
    if (status) status.style.display = 'none';
    if (prev) { prev.style.display = 'block'; prev.innerHTML = '<div class="suc"><strong>' + made.length + ' line items</strong> — ' + (made.length - need) + ' priced from your books, <b>' + need + ' price needed</b> ($0 until you price them).</div><div style="font-size:11px;color:var(--text2);margin-top:6px">No price is ever invented. Exclusions come only from your documents.</div>'; }
    if (btn) { btn.disabled = false; btn.textContent = '🤖 Generate Again'; }
    try { if (typeof closeModal === 'function') closeModal('claude-auto-modal'); } catch (e) {}
    try { if (typeof goToEst === 'function') goToEst(); else if (typeof W.renderLines === 'function') W.renderLines(); } catch (e) { warn(e); }
    toast('Estimate lines built — ' + need + ' need a price');
  }, function(e){ say('Error: ' + (s(e && e.message) || 'failed') + '. Check your input and try again.', true); if (btn) { btn.disabled = false; btn.textContent = '🤖 Try Again'; } });
};
window.runClaudeAutoEstimate = W._gcPlanScopeAutoEst;
setTimeout(function(){ window.runClaudeAutoEstimate = W._gcPlanScopeAutoEst; }, 0);

W._gcPlanScope = { open: open, close: close, load: load, state: function(){ return { jobId: ST.jobId, tab: ST.tab, busy: ST.busy, err: ST.err, has: !!ST.v }; }, _estLines: estLines, _book: book, targetChip: targetChip, fillTargets: fillTargets };
try { console.log('[GC] patch PLANSCOPE: 📐 plans to bid — scopes from plans, coverage, alerts preview, 📋 bid review (_gcPlanScope.open(jobId))'); } catch (e) {}
})(window, document);
