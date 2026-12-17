/* patch SCOPEACC — ✅ Review scopes: the estimator's fast check of what the 📐 Plans → Scopes finder found (owner 12/16: "the estimator
   tool for me to review needs to be top notch").
     · opened from 📐 Plans to bid → 📝 Draft scopes → "✅ Review scopes" (window._gcScopeReview.open(jobId, { drafts, onDone }))
     · every trade the finder found, LOWEST % FIRST, with its % (the evidence tier's hit rate on the labelled benchmark — scopeacc-core.js),
       why ("found: '60 MIL TPO MEMBRANE' on sheet A-501 · spec 07 54 23") and 📄 sheet / page buttons that open the plan at that page
     · one tap each: ✅ Keep · ✖ Not in scope · ✏️ Rename (an inline box — no pop-ups); ↩ undo
     · "Accept all ≥ 90 %" — one tap, only the scopes at ≥ 90 % that HAVE evidence
     · 💾 Save → the drafts (op 'save', the same as 📝 Draft scopes) + the decisions as LABELS ONLY (op 'scopelabels': trade key, tier, %,
       decision — no job, no customer, no plan words) for the nightly real-accuracy check
   Staff only (the planscope function checks the seat). Nothing reaches a sub — publishing stays on 📝 Draft scopes. Phone: one column,
   44 px buttons. No timers, no pop-ups, nothing sent by itself. */
(function(W, D){
'use strict';
if (W._gcScopeReview) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function A(){ return W.GCScopeAcc; }
function warn(e){ try { console.warn('[GC] SCOPEACC', e); } catch (x) {} }
function fn(path, body){
  try { if (W._gcSys && typeof W._gcSys.fn === 'function') return W._gcSys.fn(path, body); } catch (e) { warn(e); }
  return W.fetch('/.netlify/functions/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}
function me(){ try { var u = W._gcMeNow || {}; return s(u.name) || 'GrayCo'; } catch (e) { return 'GrayCo'; } }

function css(){
  if (D.getElementById('gc-sar-css')) return;
  var st = D.createElement('style'); st.id = 'gc-sar-css';
  st.textContent = '#gc-sar{position:fixed;inset:0;z-index:2147483100;background:rgba(20,22,25,.5);display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:14px 10px}'
    + '#gc-sar .w{background:#f4f5f7;color:#22272b;width:min(900px,100%);border-radius:12px;padding:14px 14px 0;font:14px Inter,"Segoe UI",Arial,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.25)}'
    + '#gc-sar .hd{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}#gc-sar h1{font-size:18px;margin:0}#gc-sar .mut{color:#6b737b}#gc-sar .sm{font-size:12px}'
    + '#gc-sar .bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}'
    + '#gc-sar .btn{border:1px solid #d5d9de;border-radius:9px;padding:8px 14px;font:600 13.5px inherit;font-family:inherit;background:#fff;color:#22272b;cursor:pointer;min-height:44px}'
    + '#gc-sar .btn.p{background:#D4A017;border-color:#D4A017;color:#fff}#gc-sar .btn[disabled]{opacity:.5;cursor:not-allowed}'
    + '#gc-sar .btn.keep{border-color:#2f8a4e;color:#22743d}#gc-sar .btn.no{border-color:#c2483d;color:#a5332a}#gc-sar .btn.ren{border-color:#b98a0c;color:#8a6a07}'
    + '#gc-sar .card{background:#fff;border:1px solid #e3e6ea;border-radius:10px;padding:12px 14px;margin-bottom:10px}#gc-sar .card.done{opacity:.72}'
    + '#gc-sar .row{display:grid;grid-template-columns:76px 1fr;gap:12px;align-items:start}'
    + '#gc-sar .pct{border-radius:10px;text-align:center;padding:8px 4px;font-weight:800;font-size:20px;line-height:1.1}#gc-sar .pct small{display:block;font-size:10px;font-weight:600;margin-top:2px}'
    + '#gc-sar .hi{background:#e8f5ec;color:#22743d}#gc-sar .md{background:#fff6dd;color:#8a6200}#gc-sar .lo{background:#fdeceb;color:#a5332a}'
    + '#gc-sar .tr{font-weight:700;font-size:15.5px}#gc-sar .why{margin:4px 0 6px;color:#3a4148}#gc-sar .ev{display:flex;flex-direction:column;gap:4px;margin:6px 0}'
    + '#gc-sar .evb{display:flex;gap:8px;align-items:center;text-align:left;border:1px solid #e3e6ea;background:#fafbfc;border-radius:8px;padding:6px 9px;font:13px inherit;font-family:inherit;color:#22272b;cursor:pointer;min-height:44px;width:100%}'
    + '#gc-sar .evb b{white-space:nowrap;color:#2457b8}#gc-sar .evb.neg{background:#fdf3f2}#gc-sar .acts{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px}'
    + '#gc-sar .chip{display:inline-block;padding:3px 9px;border-radius:999px;font-size:12px;font-weight:700}#gc-sar input[type=text]{border:1px solid #d5d9de;border-radius:8px;padding:8px 10px;font:inherit;min-height:44px;box-sizing:border-box;flex:1;min-width:160px}'
    + '#gc-sar .foot{position:sticky;bottom:0;background:#f4f5f7;border-top:1px solid #e3e6ea;margin:0 -14px;padding:10px 14px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;border-radius:0 0 12px 12px}'
    + '#gc-sar .warnbox{background:#fff6dd;border:1px solid #e9cf7a;border-radius:9px;padding:9px 12px;margin:8px 0}'
    + '@media (max-width: 640px){#gc-sar{padding:0}#gc-sar h1{font-size:16px}#gc-sar .w{border-radius:0;min-height:100vh}#gc-sar .row{grid-template-columns:1fr}#gc-sar .pct{display:flex;gap:8px;justify-content:center;align-items:baseline}'
    + '#gc-sar .acts .btn{flex:1 1 0;padding:8px 6px;font-size:13px}#gc-sar .acts input[type=text]{flex:1 1 100%}#gc-sar .bar .btn{flex:1 1 100%}#gc-sar .foot .btn{flex:1 1 100%}}';
  D.head.appendChild(st);
}

var ST = { jobId: '', title: '', drafts: [], busy: false, err: '', ren: '', dirty: 0, sent: {}, ask: false, onDone: null };
function host(){ return D.getElementById('gc-sar'); }
function open(jobId, opt){
  opt = obj(opt); ST.jobId = s(jobId); if (!ST.jobId) return; ST.onDone = typeof opt.onDone === 'function' ? opt.onDone : null; ST.err = ''; ST.ren = ''; ST.dirty = 0; ST.sent = {}; ST.ask = false; ST.title = s(opt.title);
  css(); var m = host();
  if (!m) { m = D.createElement('div'); m.id = 'gc-sar'; m.setAttribute('data-gc-keep', '1'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Review scopes'); D.body.appendChild(m);
    m.addEventListener('click', onClick); m.addEventListener('keydown', function(e){ if (e.key === 'Enter' && e.target && e.target.hasAttribute('data-sar-name')) { e.preventDefault(); rename(e.target.getAttribute('data-sar-name'), e.target.value); } }); }
  if (arr(opt.drafts).length) { ST.drafts = JSON.parse(JSON.stringify(opt.drafts)); draw(); return Promise.resolve(); }
  ST.busy = true; ST.drafts = []; draw();
  return fn('planscope?job=' + encodeURIComponent(ST.jobId)).then(function(v){ ST.drafts = JSON.parse(JSON.stringify(arr(obj(v.ps).drafts))); ST.title = ST.title || s(obj(v.job).title); },
    function(e){ ST.err = s(e && e.message) || 'Could not load the scopes.'; }).then(function(){ ST.busy = false; draw(); });
}
function close(force){ if (ST.dirty && !force) { ST.ask = true; return draw(); } var m = host(); if (m) m.remove(); }

function band(p){ return p >= 90 ? 'hi' : p >= 60 ? 'md' : 'lo'; }
function byId(id){ return ST.drafts.filter(function(d){ return s(d.id) === s(id); })[0]; }
function evRow(d, e){
  var where = e.sheet ? e.sheet : e.kind === 'spec' || e.kind === 'specnum' ? 'Spec' : 'Page';
  var lbl = e.kind === 'neg' ? '🚫 ' : e.kind === 'schedule' ? '📋 ' : e.kind === 'spec' || e.kind === 'specnum' ? '📘 ' : '📄 ';
  return '<button type="button" class="evb' + (e.kind === 'neg' ? ' neg' : '') + '" data-sar="jump" data-file="' + esc(e.file) + '" data-page="' + esc(e.page || 1) + '" title="Open ' + esc(e.file) + ' at page ' + esc(e.page || 1) + '">'
    + '<b>' + lbl + esc(where) + (e.page ? ' · p.' + esc(e.page) : '') + '</b><span>' + esc(e.quote) + (e.ocr ? ' <span class="mut sm">(read from a scan)</span>' : '') + '</span></button>';
}
function card(d){
  var p = A() ? A().confOf(d) : (+d.conf || 0), rv = obj(d.review), done = !!rv.decision;
  var chip = rv.decision === 'keep' ? '<span class="chip hi">✅ Kept</span>' : rv.decision === 'no' ? '<span class="chip lo">✖ Not in scope</span>' : rv.decision === 'rename' ? '<span class="chip md">✏️ Renamed from ' + esc(obj(rv.was).trade) + '</span>' : '';
  var ev = arr(d.evidence).slice(0, 4).map(function(e){ return evRow(d, e); }).join('');
  var acts = ST.ren === d.id
    ? '<div class="acts"><input type="text" data-sar-name="' + esc(d.id) + '" value="' + esc(d.trade) + '" aria-label="New trade name"><button type="button" class="btn p" data-sar="rensave" data-id="' + esc(d.id) + '">Save name</button><button type="button" class="btn" data-sar="rencancel">Cancel</button></div>'
    : done ? '<div class="acts">' + chip + ' <button type="button" class="btn" data-sar="undo" data-id="' + esc(d.id) + '">↩ Undo</button></div>'
    : '<div class="acts"><button type="button" class="btn keep" data-sar="keep" data-id="' + esc(d.id) + '">✅ Keep</button><button type="button" class="btn no" data-sar="no" data-id="' + esc(d.id) + '">✖ Not in scope</button><button type="button" class="btn ren" data-sar="ren" data-id="' + esc(d.id) + '">✏️ Rename</button></div>';
  return '<div class="card' + (done ? ' done' : '') + '" data-sar-card="' + esc(d.id) + '"><div class="row"><div class="pct ' + band(p) + '" title="' + esc(d.confRule || '') + '">' + p + '%<small>' + esc(d.confLabel || (d.question ? 'Question' : 'Found')) + '</small></div><div>'
    + '<div class="tr">' + esc(d.trade) + (d.question && !done ? ' <span class="chip md">⚠ not posted unless you keep it</span>' : '') + '</div>'
    + '<div class="why sm">' + esc(d.confWhy || d.why || 'No evidence was recorded for this trade — check the plans.') + '</div>'
    + (ev ? '<div class="ev">' + ev + '</div>' : '') + (d.confBasis ? '<div class="mut sm">Why ' + p + '%: ' + esc(d.confRule || '') + ' — ' + esc(d.confBasis) + '.</div>' : '') + acts + '</div></div></div>';
}
function draw(){
  var m = host(); if (!m) return;
  var Ac = A(), list = Ac ? Ac.order(ST.drafts) : ST.drafts, left = Ac ? Ac.pending(ST.drafts) : 0;
  var ready = ST.drafts.filter(function(d){ return !d.review && !d.question && Ac && Ac.confOf(d) >= 90 && Ac.hasEvidence(d); }).length;
  var body = ST.err ? '<div class="card"><b>' + esc(ST.err) + '</b></div>' : ST.busy && !ST.drafts.length ? '<div class="card mut">Loading the scopes…</div>'
    : !ST.drafts.length ? '<div class="card mut">No scopes yet — build them from the plans on 📝 Draft scopes first.</div>' : list.map(card).join('');
  m.innerHTML = '<div class="w"><div class="hd"><div><h1>✅ Review scopes' + (ST.title ? ' — ' + esc(ST.title) : '') + '</h1><div class="mut sm">Lowest % first. The % is how often that kind of evidence was right on our test plans — tap a sheet to see it.</div></div>'
    + '<button type="button" class="btn" data-sar="x" aria-label="Close">✕</button></div>'
    + '<div class="bar"><button type="button" class="btn p" data-sar="all"' + (ready ? '' : ' disabled') + '>✅ Accept all ≥ 90 % with evidence (' + ready + ')</button><span class="mut sm">' + left + ' left to check · ' + (ST.drafts.length - left) + ' done</span></div>'
    + (ST.ask ? '<div class="warnbox">You have ' + ST.dirty + ' unsaved decision' + (ST.dirty === 1 ? '' : 's') + '. <button type="button" class="btn p" data-sar="save">💾 Save</button> <button type="button" class="btn" data-sar="discard">Close without saving</button></div>' : '')
    + body
    + '<div class="foot"><button type="button" class="btn p" data-sar="save"' + (ST.dirty && !ST.busy ? '' : ' disabled') + '>💾 Save ' + (ST.dirty ? ST.dirty + ' decision' + (ST.dirty === 1 ? '' : 's') : '') + '</button><span class="mut sm">Saved scopes stay drafts — publish them on 📝 Draft scopes. Subs never see the % or the evidence.</span></div></div>';
}
function tap(id, decision, to){
  var d = byId(id); if (!d || !A()) return;
  A().decide(d, decision, to, me(), new Date().toISOString()); ST.dirty++; ST.ren = ''; draw();
  try { var nx = host().querySelector('.card:not(.done) [data-sar="keep"]'); if (nx) nx.focus({ preventScroll: true }); } catch (e) {}
}
function rename(id, name){ name = s(name); if (!name) return; tap(id, 'rename', name); }
function undo(id){ var d = byId(id); if (!d || !d.review) return; var w = obj(d.review.was); d.trade = s(w.trade) || d.trade; if (w.question) { d.question = true; d.skip = true; } else d.skip = false; delete d.review; ST.dirty++; draw(); }
function jump(file, page){
  var tab = null; try { tab = W.open('', '_blank'); } catch (e) { tab = null; }
  fn('planscope?planpage=' + encodeURIComponent(ST.jobId) + '&file=' + encodeURIComponent(file) + '&page=' + encodeURIComponent(page)).then(function(r){
    if (tab && !tab.closed) tab.location.href = r.url; else W.location.assign(r.url);
  }, function(e){ try { if (tab) tab.close(); } catch (x) {} ST.err = ''; toast(s(e && e.message) || 'Could not open the plan file.'); });
}
function toast(t){
  try { if (typeof W._gcToast === 'function') return W._gcToast(t); } catch (e) {}
  var m = host(); if (!m) return; var d = D.createElement('div'); d.setAttribute('role', 'status'); d.textContent = t;
  d.style.cssText = 'position:sticky;bottom:64px;margin:6px auto;max-width:90%;background:#22272b;color:#fff;padding:9px 14px;border-radius:8px;font:600 13px system-ui,sans-serif;text-align:center';
  var w = m.querySelector('.w'); if (w) w.appendChild(d);
}
function save(){
  if (!A()) return;
  var labels = ST.drafts.filter(function(d){ return d.review && !ST.sent[s(d.id) + '|' + d.review.decision + '|' + s(d.trade)]; }).map(A().labelOf).filter(Boolean);
  ST.busy = true; draw();
  return fn('planscope', { op: 'save', jobId: ST.jobId, drafts: ST.drafts }).then(function(r){
    ST.drafts.forEach(function(d){ if (d.review) ST.sent[s(d.id) + '|' + d.review.decision + '|' + s(d.trade)] = 1; });
    if (r && arr(r.drafts).length) ST.drafts = JSON.parse(JSON.stringify(r.drafts));
    ST.dirty = 0; ST.ask = false;
    return labels.length ? fn('planscope', { op: 'scopelabels', labels: labels }).catch(warn) : null;
  }).then(function(){ ST.busy = false; draw(); toast('Review saved'); try { if (ST.onDone) ST.onDone(); } catch (e) { warn(e); } },
    function(e){ ST.busy = false; draw(); toast(s(e && e.message) || 'Could not save.'); });
}
function onClick(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-sar]') : null;
  if (!b) { if (e.target === host()) close(); return; }
  var a = b.getAttribute('data-sar'), id = b.getAttribute('data-id');
  if (a === 'x') return close();
  if (a === 'discard') { ST.dirty = 0; return close(true); }
  if (a === 'keep' || a === 'no') return tap(id, a);
  if (a === 'ren') { ST.ren = id; draw(); try { var i = host().querySelector('[data-sar-name]'); if (i) { i.focus(); i.select(); } } catch (x) {} return; }
  if (a === 'rencancel') { ST.ren = ''; return draw(); }
  if (a === 'rensave') { var inp = host().querySelector('[data-sar-name="' + id + '"]'); return rename(id, inp && inp.value); }
  if (a === 'undo') return undo(id);
  if (a === 'all') { var n = A() ? A().acceptAll(ST.drafts, 90, me(), new Date().toISOString()) : 0; ST.dirty += n; draw(); return toast(n + ' scope' + (n === 1 ? '' : 's') + ' kept'); }
  if (a === 'jump') return jump(b.getAttribute('data-file'), b.getAttribute('data-page'));
  if (a === 'save') return save();
}
W._gcScopeReview = { open: open, close: close, state: function(){ return { jobId: ST.jobId, n: ST.drafts.length, dirty: ST.dirty }; } };
try { console.log('[GC] patch SCOPEACC: ✅ Review scopes (_gcScopeReview.open(jobId))'); } catch (e) {}
})(window, document);
