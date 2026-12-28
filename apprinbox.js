/* apprinbox.js — patch APPRINBOX: the ONE Approvals inbox (owner 12/13: "Everything automated; people only review and approve").
   Loaded by index.html (tools/patch_APPRINBOX.py). The cards come from the server (netlify/functions/appr-inbox.js — the feed is built
   there from every approval list, so nothing depends on this page being open); this page only shows them and routes the decisions.
     · one screen for every role, the same on desktop and phone; what each person sees is decided on the server by ROLE
     · risk Low / Medium / High; "Approve all low-risk (N)" shows the summary first (each one can be unticked); High is opened one at a time
     · one-tap Approve with a 5-second Undo (nothing is sent until the 5 seconds pass; offline → kept on this device and sent when back online)
     · a push opens #inbox=<key> (that card); a card this inbox cannot act on opens its own screen (the old #apx= link)
     · ⚙ Auto-approve rules (Owner / Admin): per kind, off by default, with pause, daily cap and the log; never for High
   Console: _gcInbox.open(), _gcInbox.state() */
(function(){
'use strict';
if (window._gcInbox) return;
var W = window, D = document, FN = '/.netlify/functions/appr-inbox', UNDO_MS = 5000, OUTBOX = 'gc_inbox_outbox';
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return '$' + (+n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function warn(e){ try { console.warn('[GC INBOX]', e && e.message || e); } catch (x) {} }
function lsGet(k, d){ try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function device(){ try { if (W._gcAwayDevice) return W._gcAwayDevice(); } catch (e) {} return /iPhone|Android.+Mobile/i.test(navigator.userAgent) ? 'phone' : 'computer'; }
function call(body, keep){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', keepalive: !!keep })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: t.slice(0, 200) }; } j.__status = r.status; return j; }); }, function(e){ return { error: 'No internet', offline: true, __status: 0 }; });
}

var S = { job: null, open: false, tab: 'mine', risk: 'all', data: null, loading: false, err: '', pending: {}, gone: {}, want: '', rules: null, sheet: null };

/* ── styles (house neutral — no navy) ── */
function css(){
  if (D.getElementById('gc-inbox-css')) return;
  var st = D.createElement('style'); st.id = 'gc-inbox-css';
  st.textContent = [
    '#gc-inbox{position:fixed;inset:0;z-index:2147483000;background:rgba(17,24,39,.45);display:flex;justify-content:center;align-items:stretch;font:14px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111827}',
    '#gc-inbox .ib-w{background:#f8fafc;width:100%;max-width:980px;display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.25)}',
    '@media(min-width:800px){#gc-inbox{padding:24px}#gc-inbox .ib-w{border-radius:14px;overflow:hidden}}',
    '#gc-inbox .ib-h{background:#fff;border-bottom:1px solid #e5e7eb;padding:14px 16px 0}',
    '#gc-inbox .ib-t{display:flex;align-items:center;gap:10px}#gc-inbox .ib-t h2{margin:0;font-size:19px;flex:1}',
    '#gc-inbox .ib-x{border:1px solid #d1d5db;background:#fff;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer}',
    '#gc-inbox .ib-role{font-size:12.5px;color:#4b5563;margin:2px 0 8px}',
    '#gc-inbox .ib-tabs{display:flex;gap:4px;overflow-x:auto}#gc-inbox .ib-tab{border:0;background:none;padding:9px 12px;font-weight:700;color:#4b5563;border-bottom:3px solid transparent;cursor:pointer;white-space:nowrap}',
    '#gc-inbox .ib-tab.on{color:#065f46;border-color:#059669}',
    '#gc-inbox .ib-b{flex:1;overflow-y:auto;padding:12px 16px 90px}',
    '#gc-inbox .ib-f{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}#gc-inbox .ib-chip{border:1px solid #d1d5db;background:#fff;border-radius:999px;padding:5px 11px;font-weight:600;cursor:pointer;font-size:13px}',
    '#gc-inbox .ib-chip.on{background:#ecfdf5;border-color:#059669;color:#065f46}',
    '#gc-inbox .ib-batch{display:flex;align-items:center;gap:10px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;padding:10px 12px;margin-bottom:12px;flex-wrap:wrap}',
    '#gc-inbox .ib-batch span{flex:1;min-width:180px;font-size:13px;color:#065f46}',
    '#gc-inbox .ib-c{background:#fff;border:1px solid #e5e7eb;border-left:5px solid #9ca3af;border-radius:10px;padding:11px 12px;margin-bottom:9px;transition:opacity .25s}',
    '#gc-inbox .ib-c.r-high{border-left-color:#dc2626}#gc-inbox .ib-c.r-medium{border-left-color:#d97706}#gc-inbox .ib-c.r-low{border-left-color:#059669}',
    '#gc-inbox .ib-c.flash{box-shadow:0 0 0 3px #fbbf24}#gc-inbox .ib-c.pend{opacity:.45}',
    '#gc-inbox .ib-ct{font-weight:700;font-size:15px;word-break:break-word}#gc-inbox .ib-cs{color:#4b5563;font-size:13px;margin-top:2px;word-break:break-word}',
    '#gc-inbox .ib-m{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0;font-size:12px}',
    '#gc-inbox .ib-r{border-radius:6px;padding:1px 7px;font-weight:800;font-size:11.5px;letter-spacing:.02em}',
    '#gc-inbox .ib-r.high{background:#fee2e2;color:#991b1b}#gc-inbox .ib-r.medium{background:#fef3c7;color:#92400e}#gc-inbox .ib-r.low{background:#d1fae5;color:#065f46}',
    '#gc-inbox .ib-g{background:#f3f4f6;color:#374151;border-radius:6px;padding:1px 7px}',
    '#gc-inbox .ib-on{font-size:12.5px;color:#374151;background:#f9fafb;border-radius:7px;padding:6px 8px;margin:6px 0}',
    '#gc-inbox .ib-bs{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}',
    '#gc-inbox .ib-btn{border:1px solid #d1d5db;background:#fff;border-radius:8px;padding:9px 13px;font-weight:700;cursor:pointer;font-size:14px;min-height:40px}',
    '#gc-inbox .ib-btn.go{background:#059669;border-color:#059669;color:#fff}#gc-inbox .ib-btn.no{color:#b91c1c}',
    '#gc-inbox .ib-btn[disabled]{opacity:.5;cursor:default}',
    '#gc-inbox .ib-empty{text-align:center;color:#6b7280;padding:40px 10px}',
    '#gc-inbox .ib-sheet{position:fixed;inset:0;z-index:2147483100;background:rgba(17,24,39,.5);display:flex;align-items:flex-end;justify-content:center}',
    '@media(min-width:800px){#gc-inbox .ib-sheet{align-items:center}}',
    '#gc-inbox .ib-sh{background:#fff;width:100%;max-width:620px;max-height:86vh;overflow-y:auto;border-radius:14px 14px 0 0;padding:16px}',
    '@media(min-width:800px){#gc-inbox .ib-sh{border-radius:14px}}',
    '#gc-inbox .ib-sh h3{margin:0 0 8px;font-size:17px}#gc-inbox .ib-li{display:flex;gap:8px;align-items:flex-start;padding:7px 0;border-top:1px solid #f3f4f6}',
    '#gc-inbox .ib-li input{width:20px;height:20px;margin-top:1px}',
    '#gc-inbox-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(24px + env(safe-area-inset-bottom,0px));z-index:2147483200;background:#fff;color:#111827;border:1px solid #d1d5db;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:10px 12px;display:flex;gap:12px;align-items:center;font:600 14px system-ui;max-width:calc(100vw - 32px)}',
    '#gc-inbox-toast button{border:1px solid #059669;color:#065f46;background:#ecfdf5;border-radius:8px;padding:7px 12px;font-weight:800;cursor:pointer}',
    '#gc-inbox .ib-rule{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin-bottom:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}',
    '#gc-inbox .ib-rule b{flex:1;min-width:160px}#gc-inbox .ib-rule input[type=number]{width:64px;padding:5px;border:1px solid #d1d5db;border-radius:6px}',
    '#gc-inbox .ib-note{font-size:12.5px;color:#4b5563;margin:0 0 10px}',
    '#gc-inbox .ib-made{font-size:12px;color:#4b5563;margin:4px 0}',
    '#gc-inbox .ib-hold{border-radius:8px;padding:7px 10px;margin:6px 0;font-weight:700;font-size:13px}#gc-inbox .ib-hold.red{background:#fee2e2;color:#991b1b;border:1px solid #fca5a5}#gc-inbox .ib-hold.amber{background:#fef3c7;color:#92400e;border:1px solid #fcd34d}'
  ].join('\n');
  D.head.appendChild(st);
}

/* ── toast with Undo ── */
var TOAST = null;
function toast(msg, undo, ms){
  try { if (TOAST) TOAST.remove(); } catch (e) {}
  var t = D.createElement('div'); t.id = 'gc-inbox-toast'; t.setAttribute('data-gc-keep', '1');
  t.innerHTML = '<span data-ib-tmsg>' + esc(msg) + '</span>' + (undo ? '<button type="button" data-ib-undo>Undo <span data-ib-left>' + Math.round((ms || UNDO_MS) / 1000) + '</span></button>' : '');
  D.body.appendChild(t); TOAST = t;
  if (undo) {
    t.querySelector('[data-ib-undo]').addEventListener('click', function(){ undo(); try { t.remove(); } catch (e) {} });
    var left = Math.round((ms || UNDO_MS) / 1000);
    (function tick(){ if (!t.parentNode) return; left--; var l = t.querySelector('[data-ib-left]'); if (l) l.textContent = Math.max(0, left); if (left > 0) later(tick, 1000); else later(function(){ try { t.remove(); } catch (e) {} }, 300); })();
  } else later(function(){ try { if (TOAST === t) t.remove(); } catch (e) {} }, 4200);
}

/* ── data ── */
function load(){
  S.loading = true; S.err = ''; paint();
  return call({ op: 'list', all: S.tab === 'all' }).then(function(j){
    S.loading = false;
    if (!j || !j.ok) { S.err = (j && j.error) || 'Could not load the inbox.'; paint(); return; }
    S.data = j; paint(); afterLoad();
  });
}
function cards(){
  var d = S.data || {}, l = S.tab === 'all' && d.all ? d.all : arr(d.cards);
  return l.filter(function(c){ return !S.gone[c.key] && (!S.job || onJob(c)); });
}
/* patch MONEYSTRIP: "📥 Approvals inbox — this job" from the job's money strip — only that job's cards (by their record, else the job's name) */
function onJob(c){
  var j = S.job, k = s(c.key).replace(/#\d+$/, ''), id = k.split(':').slice(1).join(':');
  if (arr(j.keys).indexOf(k) >= 0 || (id && arr(j.ids).indexOf(id) >= 0)) return true;
  if (s(c.pid)) return s(c.pid) === s(j.pid);   /* patch EXPJOB: the card knows its job */
  var nm = s(j.name).toLowerCase(); return nm.length >= 3 && (s(c.title) + ' ' + s(c.sub) + ' ' + s(c.job)).toLowerCase().indexOf(nm) >= 0;
}
function afterLoad(){
  if (!S.want) return;
  var k = S.want; S.want = '';
  var c = arr(S.data && S.data.cards).concat(arr(S.data && S.data.all)).filter(function(x){ return x.key === k; })[0];
  if (!c) {   /* not in my inbox (done, or someone else's): the old screen knows best */
    close(); try { location.hash = '#apx=' + encodeURIComponent(k); } catch (e) {} return;
  }
  later(function(){ var el = D.querySelector('#gc-inbox .ib-c[data-k="' + k.replace(/["\\]/g, '\\$&') + '"]'); if (el) { try { el.scrollIntoView({ block: 'center' }); } catch (e) {} el.classList.add('flash'); later(function(){ el.classList.remove('flash'); }, 2600); } if (c.risk === 'high') sheetCard(c); }, 60);
}

/* ── the outbox: a decision waits UNDO_MS, then goes; offline → kept here and sent when back online (no timer polls the cloud) ── */
function outbox(){ return arr(lsGet(OUTBOX, [])); }
function saveOut(l){ lsSet(OUTBOX, l.slice(-50)); }
function decide(c, op){
  if (S.pending[c.key]) return;
  if (op === 'approve' && c.hold && c.hold.active) { toast('On hold: ' + s(c.hold.reason)); return; }   /* patch CARDSRC */
  var rec = { key: c.key, op: op, at: Date.now(), device: device() };
  S.pending[c.key] = rec; S.gone[c.key] = true; saveOut(outbox().concat([rec])); paint();
  var word = c.notice && op === 'approve' ? 'Marked read' /* patch COMPNOTICE */ : op === 'approve' ? 'Approved' : op === 'reject' ? 'Not approved' : op === 'nosend' ? 'Approved — not sent' : 'On hold';
  var timer = later(function(){ send(rec); }, UNDO_MS);
  rec.timer = timer;
  toast(word + ': ' + s(c.title).slice(0, 60), function(){
    try { clearTimeout(timer); } catch (e) {}
    delete S.pending[c.key]; delete S.gone[c.key];
    saveOut(outbox().filter(function(x){ return x.key !== c.key; })); paint();
    toast('Undone — nothing was sent.');
  });
}
function post(rec){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'act', key: rec.key, decision: rec.op, device: rec.device, reason: rec.reason }), cache: 'no-store', keepalive: true })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j.__status = r.status; return j; }); }, function(){ return { offline: true, __status: 0 }; });
}
function send(rec){
  if (!S.pending[rec.key] && !outbox().some(function(x){ return x.key === rec.key; })) return Promise.resolve();
  return post(rec).then(function(j){
    if (j.offline || j.__status === 0) { delete S.pending[rec.key]; toast('No internet — it will be sent when you are back online.'); return; }
    delete S.pending[rec.key]; saveOut(outbox().filter(function(x){ return x.key !== rec.key; }));
    if (j.open) { delete S.gone[rec.key]; paint(); toast(j.error || 'Open it to approve it.'); return; }
    if (!j.ok && !j.already && !j.gone) { delete S.gone[rec.key]; paint(); toast('Not done: ' + s(j.error || 'try again')); return; }
    if (S.data) ['cards', 'all'].forEach(function(k){ if (S.data[k]) S.data[k] = S.data[k].filter(function(c){ return c.key !== rec.key; }); });
    try { if (j.ok && !j.already) W.dispatchEvent(new CustomEvent('gc-inbox-decided', { detail: { key: rec.key, op: rec.op, status: s(j.status) } })); } catch (e) {}   /* patch ESTLOOP: the page's own code acts on its card (estimate → Pipeline) */
    paint();
  });
}
function flush(){ outbox().forEach(function(rec){ if (!S.pending[rec.key] && Date.now() - (rec.at || 0) >= UNDO_MS) { S.pending[rec.key] = rec; send(rec); } }); }
W.addEventListener('online', flush);
W.addEventListener('pagehide', function(){ Object.keys(S.pending).forEach(function(k){ var r = S.pending[k]; if (r && r.timer) { try { clearTimeout(r.timer); } catch (e) {} } }); });   /* an un-undone decision stays in the outbox; it goes next time (never sent before its 5 s) */

/* ── batch ── */
function batchOpen(){
  var ok = cards().filter(function(c){ return c.batchable; });
  if (!ok.length) return;
  call({ op: 'batch', keys: ok.map(function(c){ return c.key; }) }).then(function(j){
    if (!j || !j.ok) { toast(s(j && j.error) || 'Could not get the list.'); return; }
    S.sheet = { kind: 'batch', items: arr(j.items), refused: arr(j.refused), pick: {} };
    arr(j.items).forEach(function(x){ S.sheet.pick[x.key] = true; });   /* all low-risk ones are included (the welcome cards too) — untick to skip */
    paint();
  });
}
function batchGo(){
  var keys = Object.keys(S.sheet.pick).filter(function(k){ return S.sheet.pick[k]; });
  if (!keys.length) { S.sheet = null; paint(); return; }
  S.sheet.busy = true; paint();
  call({ op: 'batch', keys: keys, confirm: true, device: device() }).then(function(j){
    S.sheet = null;
    if (!j || !j.ok) { toast(s(j && j.error) || 'Not done — try again.'); paint(); return; }
    arr(j.done).forEach(function(d){ S.gone[d.key] = true; });
    toast('Approved ' + (j.approved || 0) + (arr(j.failed).length ? ' · ' + j.failed.length + ' could not go (they stay here)' : ''));
    load();
  });
}

/* ── open the real thing ── */
function openReal(c){
  var o = c.open;
  if (o && o.fn && typeof W[o.fn] === 'function') { close(); try { o.arg != null ? W[o.fn](o.arg) : W[o.fn](); } catch (e) { warn(e); } return; }
  close(); try { location.hash = c.link || ('#apx=' + encodeURIComponent(c.key)); } catch (e) {}
}
/* patch EXPJOB (12/22, a PM: "this expense is for another job"): ↔ Wrong job? → pick the right one here; it still waits for the approval */
function canMove(c){ return c.src === 'exp' && typeof W._gcSetExpenseJob === 'function'; }
function moveBtn(c){ return canMove(c) ? '<button type="button" class="ib-btn" data-ib-move="' + esc(c.key) + '">↔ Wrong job?</button>' : ''; }
function moveJobs(){ return arr(W._crm && W._crm.projects).filter(function(p){ return p && p.id != null && !p.deleted && !/^(lost|archived|cancel)/i.test(s(p.status)); }).sort(function(a, b){ return s(a.name || a.address).localeCompare(s(b.name || b.address)); }); }
function jobWords(p){ return s(p.name || p.address || 'Job') + (p.autoPO || p.po ? ' · PO ' + s(p.autoPO || p.po) : ''); }
function moveGo(c, pid){
  var p = moveJobs().filter(function(x){ return s(x.id) === s(pid); })[0]; if (!p) { toast('Pick the job first.'); return; }
  W._gcSetExpenseJob(s(c.key).replace(/^exp:/, '').replace(/#\d+$/, ''), s(p.id));
  ['cards', 'all'].forEach(function(k){ arr(S.data && S.data[k]).forEach(function(x){ if (x.key === c.key) { var d = s(x.sub).split(' — ').slice(1).join(' — '); x.pid = s(p.id); x.sub = '🏗 ' + jobWords(p) + (d ? ' — ' + d : ''); } }); });
  S.sheet = null; paint(); toast('Moved to ' + s(p.name || p.address) + '. It still needs Approve.');
}
function sheetCard(c){ S.sheet = { kind: 'card', c: c }; paint(); }

/* ── painting ── */
function riskChip(r){ return '<span class="ib-r ' + esc(r) + '">' + (r === 'high' ? 'HIGH' : r === 'medium' ? 'MEDIUM' : 'LOW') + '</span>'; }
function waited(h){ if (h == null) return ''; return h < 1 ? 'just now' : h < 48 ? h + ' h waiting' : Math.round(h / 24) + ' days waiting'; }
function cardHtml(c){
  var h = '<div class="ib-c r-' + esc(c.risk) + (S.pending[c.key] ? ' pend' : '') + '" data-k="' + esc(c.key) + '">';
  h += '<div class="ib-ct">' + esc(c.title) + '</div>' + (c.sub ? '<div class="ib-cs">' + esc(c.sub) + '</div>' : '');
  h += '<div class="ib-m">' + riskChip(c.risk) + (c.riskWhy ? '<span class="ib-g">' + esc(c.riskWhy) + '</span>' : '') + (c.amount ? '<span class="ib-g">' + esc(money(c.amount)) + '</span>' : '') + (c.waitH != null ? '<span class="ib-g">' + esc(waited(c.waitH)) + '</span>' : '') + (c.held ? '<span class="ib-g">⏸ on hold</span>' : '') + (c.coverFor ? '<span class="ib-g">covering for ' + esc(c.coverFor) + '</span>' : '') + (S.tab === 'all' && c.mine === false ? '<span class="ib-g">waits on someone else</span>' : '') + '</div>';
  if (c.nudge) return h + nudgeBtns(c) + '</div>';   /* NUDGEPM */
  if (c.lsa24) return h + lsaHtml(c) + '</div>';   /* patch LSASENDNOPH: a Google lead nobody took in 24 hours */
  if (c.notice) return h + noticeHtml(c) + '</div>';   /* patch COMPNOTICE */
  h += '<div class="ib-on"><b>On approve:</b> ' + esc(c.onApprove) + (c.where ? ' · <span style="color:#6b7280">in ' + esc(c.where) + '</span>' : '') + '</div>';
  h += holdHtml(c) + (c.madeBy ? '<div class="ib-made" data-ib-made>' + esc(c.madeBy) + '</div>' : '');   /* patch CARDSRC */
  var held = !!(c.hold && c.hold.active);
  h += '<div class="ib-bs">';
  if (held) h += '<button type="button" class="ib-btn go" disabled title="On hold">⛔ On hold — not sent</button>' + (c.hold.needsPerson && c.src === 'ap2' ? '<button type="button" class="ib-btn" data-ib-release="' + esc(c.key) + '">▶ Release hold</button>' : '');
  else if (c.risk === 'high') h += '<button type="button" class="ib-btn go" data-ib-review="' + esc(c.key) + '">Review (one at a time)</button>';
  else if (c.act === 'server') h += '<button type="button" class="ib-btn go" data-ib-ok="' + esc(c.key) + '">✅ Approve</button>';
  h += '<button type="button" class="ib-btn" data-ib-open="' + esc(c.key) + '">📄 Open</button>' + moveBtn(c);   /* patch EXPJOB */
  if (c.kind === 'supplier_po' && W._gcPoPaper) h += '<button type="button" class="ib-btn" data-popaper="appr" data-id="' + esc(c.key) + '">📄 PO paper</button>';   /* patch POPAPER: the PO as the supplier will get it (PDF attached on approve) */
  if (c.act === 'server' && c.risk !== 'high') h += (c.src === 'ap2' && c.audience !== 'internal' ? '<button type="button" class="ib-btn" data-ib-nosend="' + esc(c.key) + '">Approve — don\'t send</button>' : '') + '<button type="button" class="ib-btn no" data-ib-no="' + esc(c.key) + '">Not approved</button>';
  return h + '</div></div>';
}
/* patch COMPNOTICE: 📣 a company notice (texted by an admin / the Office Manager) — the words, the photo, ✓ Got it (marks it read) */
function noticeHtml(c){
  var n = c.notice || {};
  return '<div class="ib-on" style="white-space:pre-wrap">' + esc(n.text || '') + '</div>' + (n.photo ? '<div class="ib-made"><a href="' + esc(n.photo) + '" target="_blank" rel="noopener">📷 Open the photo</a></div>' : '')
    + '<div class="ib-bs"><button type="button" class="ib-btn go" data-ib-ok="' + esc(c.key) + '">✓ Got it</button></div>';
}
function noticesHtml(){
  var r = S.notices;
  if (!r) return '<div class="ib-empty">Loading…</div>';
  if (!r.ok) return '<div class="ib-empty">' + esc(r.error || 'Could not load the notices.') + '</div>';
  var h = '<p class="ib-note">Text the GrayCo number <b>company notice: your words</b> (a photo can go with it), then reply <b>YES</b> within 10 minutes. Every active employee gets one text and a 📣 Notices card here. The same words are not sent twice within an hour.</p>';
  if (!arr(r.notices).length) return h + '<div class="ib-empty">No company notices yet.</div>';
  var ST = { sent: 'Sent', sending: 'Sending…', confirmed: 'Sending…', waiting: 'Waiting for YES', cancelled: 'Not sent (NO)', expired: 'Not sent (no YES in 10 min)' };
  return h + arr(r.notices).map(function(x){
    var when = s(x.sentAt || x.at); try { when = new Date(when).toLocaleString('en-US', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) {}
    return '<div class="ib-c r-low"><div class="ib-ct">📣 ' + esc(x.text || '(photo)') + (x.photo ? ' 📷' : '') + '</div><div class="ib-cs">' + esc(x.by) + ' · ' + esc(when) + ' · ' + esc(ST[x.status] || x.status) + '</div>'
      + (x.status === 'sent' ? '<div class="ib-made">Texted ' + esc(x.texted) + ' of ' + esc(x.n) + ' employees' + (arr(x.failed).length ? ' · couldn\'t text: ' + esc(arr(x.failed).map(function(f){ return s(f.name) + (f.why ? ' (' + s(f.why) + ')' : ''); }).join(', ')) + ' — they have the card' : '') + '</div>' : '') + '</div>';
  }).join('');
}
function loadNotices(){ S.notices = null; call({ op: 'notices' }).then(function(j){ S.notices = j || { ok: false }; paint(); }); }
/* patch CARDSRC: the hold banner (red: HOLD / DO NOT SEND, a person releases it; amber: SEND AFTER <date>, waits for the day) */
function holdHtml(c){
  var hd = c.hold; if (!hd) return '';
  if (!hd.active) return hd.released ? '<div class="ib-made">▶ Hold released by ' + esc(hd.released.by) + ' — still needs Approve</div>' : (hd.type === 'after' ? '<div class="ib-made">' + esc(hd.reason.replace(/ — it can go from .*/, '')) + ' — the date has passed</div>' : '');
  return '<div class="ib-hold ' + (hd.type === 'after' ? 'amber' : 'red') + '" data-ib-hold>⛔ On hold: ' + esc(hd.reason) + '</div>';
}
function releaseHold(c){
  W.fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'approval', op: 'holdrelease', id: s(c.key).replace(/^ap2:/, '') }), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return { error: 'No internet' }; })
    .then(function(j){ if (!j || !j.ok) { toast('Not released: ' + s(j && j.error || 'try again')); return; } toast('Hold released — nothing was sent. It still needs Approve.'); load(); });
}
/* patch LSASENDNOPH: ▶ Hear the call · 📤 Send to <name> · 👍 / 👎 (the page's own block does it: tools/lsasend_ui.js); 📄 opens the lead */
function lsaHtml(c){
  var G = W._gcLsaSend, h = ''; try { h = G && G.card24 ? G.card24(c.lsa24, c.key) : ''; } catch (e) { warn(e); }
  return h + '<div class="ib-bs"><button type="button" class="ib-btn" data-ib-open="' + esc(c.key) + '">📄 Open the lead</button></div>';
}
function goneCard(key, back){ if (back) delete S.gone[key]; else S.gone[key] = true; paint(); ST2(load, 1500); }
function ST2(f, ms){ W.setTimeout(f, ms); }
/* NUDGEPM: a 🔔 nudge about a lead (netlify/functions/_lib/leadnudge.js) — 📞 Call / ✓ Mark contacted / Open, no approve wording */
function nudgeBtns(c){
  var n = c.nudge || {}, ph = s(n.phone).replace(/\D/g, '');
  return '<div class="ib-bs">' + (ph.length >= 10 ? '<a class="ib-btn go" style="text-decoration:none;display:inline-flex;align-items:center" href="tel:' + esc(ph) + '">📞 Call ' + esc(n.lead || 'them') + '</a>' : '')
    + '<button type="button" class="ib-btn" data-ib-nudgedone="' + esc(c.key) + '">✓ Mark contacted</button><button type="button" class="ib-btn" data-ib-open="' + esc(c.key) + '">📄 Open the lead</button></div>';
}
function nudgeDone(c, b){
  var id = s(c.nudge && c.nudge.leadId), H = W._gcLeadsHub, p = false;
  if (b) { b.disabled = true; b.textContent = 'Saving…'; }
  try { p = H && typeof H.markContacted === 'function' ? H.markContacted(id) : false; } catch (e) { p = false; }
  return Promise.resolve(p).then(function(ok){
    if (!ok && !(H && typeof H.markContacted === 'function')) { toast('Open the lead to mark it contacted.'); return openReal(c); }
    S.gone[c.key] = true; paint(); call({ op: 'act', key: c.key, decision: 'approve', device: device() });
  });
}
function rulesHtml(){
  var r = S.rules;
  if (!r) return '<div class="ib-empty">Loading…</div>';
  if (!r.admin) return '<div class="ib-empty">Only an Owner / Admin can change auto-approve rules.</div>';
  var rs = (r.rules && r.rules.rules) || {}, paused = r.rules && r.rules.paused;
  var h = '<p class="ib-note">Off by default. Turn one on for a kind and every new item of that kind goes like an approval once it has waited the hours you set — up to the daily cap. High-risk kinds (money out, payroll, prices, contracts, legal, access, ad spend) can never be auto-approved. Data-entry mode and the quiet hours still apply. Every one is logged.</p>';
  h += '<div class="ib-batch" style="background:' + (paused ? '#fef3c7' : '#f9fafb') + ';border-color:#e5e7eb"><span style="color:#374151">' + (paused ? '⏸ All rules are paused.' : 'Rules run every 15 minutes.') + '</span><button type="button" class="ib-btn" data-ib-pauseall="' + (paused ? '0' : '1') + '">' + (paused ? '▶ Resume all' : '⏸ Pause all') + '</button></div>';
  arr(r.kinds).filter(function(k){ return k.allowed; }).forEach(function(k){
    var x = rs[k.kind] || {};
    h += '<div class="ib-rule" data-ib-rule="' + esc(k.kind) + '"><b>' + esc(k.kind.replace(/_/g, ' ')) + ' ' + riskChip(k.risk) + (k.customer ? ' <span class="ib-g">goes to customers</span>' : '') + '</b>'
      + '<label><input type="checkbox" data-ib-ron ' + (x.on ? 'checked' : '') + '> On</label>'
      + '<label>Cap/day <input type="number" min="1" max="200" data-ib-rcap value="' + esc(x.cap || 10) + '"></label>'
      + '<label>Wait h <input type="number" min="0" max="168" data-ib-rwait value="' + esc(x.waitH == null ? 1 : x.waitH) + '"></label>'
      + (k.customer ? '<label><input type="checkbox" data-ib-rcust ' + (x.customerOk ? 'checked' : '') + '> Yes, send these to customers without a person</label>' : '')
      + (x.on ? '<label><input type="checkbox" data-ib-rpause ' + (x.paused ? 'checked' : '') + '> Paused</label>' : '')
      + '<button type="button" class="ib-btn" data-ib-rsave>Save</button></div>';
  });
  h += '<h3 style="font-size:15px;margin:14px 0 6px">Log</h3>' + (arr(r.log).length ? arr(r.log).map(function(e){ return '<div class="ib-cs">' + esc(s(e.at).replace('T', ' ').slice(0, 16)) + ' — ' + esc(e.by) + ': ' + esc(e.what || ((e.sent ? 'auto-approved ' : '') + (e.title || e.kind))) + '</div>'; }).join('') : '<div class="ib-cs">Nothing yet.</div>');
  return h;
}
function sheetHtml(){
  var sh = S.sheet; if (!sh) return '';
  var h = '<div class="ib-sheet" data-ib-sheetbg><div class="ib-sh">';
  if (sh.kind === 'batch') {
    var n = Object.keys(sh.pick).filter(function(k){ return sh.pick[k]; }).length;
    h += '<h3>Approve all low-risk — check the list</h3><p class="ib-note">Each one is approved under your name. Untick any you want to skip (it stays in the inbox).</p>';
    h += sh.items.map(function(x){ return '<label class="ib-li"><input type="checkbox" data-ib-pick="' + esc(x.key) + '" ' + (sh.pick[x.key] ? 'checked' : '') + '><span><b>' + esc(x.title) + '</b>' + (x.sub ? '<br><span class="ib-cs">' + esc(x.sub) + '</span>' : '') + '<br><span class="ib-cs">On approve: ' + esc(x.onApprove) + '</span></span></label>'; }).join('');
    if (sh.refused.length) h += '<p class="ib-note" style="margin-top:8px">Not included (open each one): ' + sh.refused.map(function(x){ return esc(x.title); }).join(' · ') + '</p>';
    h += '<div class="ib-bs" style="margin-top:12px"><button type="button" class="ib-btn go" data-ib-batchgo ' + (sh.busy || !n ? 'disabled' : '') + '>' + (sh.busy ? 'Working…' : 'Approve ' + n) + '</button><button type="button" class="ib-btn" data-ib-sheetx>Cancel</button></div>';
  } else if (sh.kind === 'move') {   /* patch EXPJOB */
    h += '<h3>Which job is this for?</h3><div class="ib-cs">' + esc(sh.c.title) + '<br>Now on: ' + esc(sh.c.sub || 'no job') + '</div>'
      + '<select data-ib-mjob aria-label="Job" style="width:100%;box-sizing:border-box;padding:12px;margin:12px 0;border:1px solid #d1d5db;border-radius:10px;font-size:16px;background:#fff;color:#111827"><option value="">Pick the job…</option>'
      + moveJobs().map(function(p){ return '<option value="' + esc(p.id) + '">' + esc(jobWords(p)) + '</option>'; }).join('') + '</select>'
      + '<div class="ib-bs"><button type="button" class="ib-btn go" data-ib-mgo>Move it</button><button type="button" class="ib-btn" data-ib-sheetx>Cancel</button></div>';
  } else {
    var c = sh.c;
    h += '<h3>' + esc(c.title) + '</h3>' + (c.sub ? '<div class="ib-cs">' + esc(c.sub) + '</div>' : '') + '<div class="ib-m">' + riskChip(c.risk) + '<span class="ib-g">' + esc(c.riskWhy) + '</span>' + (c.amount ? '<span class="ib-g">' + esc(money(c.amount)) + '</span>' : '') + '</div>';
    h += '<div class="ib-on"><b>On approve:</b> ' + esc(c.onApprove) + '</div><p class="ib-note">High risk: look at the real document before you approve it.</p>';
    h += '<div class="ib-bs"><button type="button" class="ib-btn" data-ib-open="' + esc(c.key) + '">📄 Open the document' + (c.where ? ' (' + esc(c.where) + ')' : '') + '</button>';
    h = h.replace('<div class="ib-bs">', holdHtml(c) + (c.madeBy ? '<div class="ib-made">' + esc(c.madeBy) + '</div>' : '') + '<div class="ib-bs">');   /* patch CARDSRC */
    if (c.act === 'server') h += (c.hold && c.hold.active ? '<button type="button" class="ib-btn go" disabled>⛔ On hold — not sent</button>' : '<button type="button" class="ib-btn go" data-ib-ok="' + esc(c.key) + '">✅ Approve</button>') + '<button type="button" class="ib-btn no" data-ib-no="' + esc(c.key) + '">Not approved</button>';
    h += moveBtn(c) + '<button type="button" class="ib-btn" data-ib-sheetx>Close</button></div>';
  }
  return h + '</div></div>';
}
function paint(){
  if (!S.open) return;
  css();
  var box = D.getElementById('gc-inbox');
  if (!box) { box = D.createElement('div'); box.id = 'gc-inbox'; box.setAttribute('data-gc-keep', '1'); D.body.appendChild(box); box.addEventListener('click', onClick); }
  var d = S.data || {}, admin = d.role === 'admin', l = cards(), shown = S.risk === 'all' ? l : l.filter(function(c){ return c.risk === S.risk; });
  var nb = l.filter(function(c){ return c.batchable && !S.pending[c.key]; }).length;
  var cnt = function(r){ return l.filter(function(c){ return c.risk === r; }).length; };
  var h = '<div class="ib-w" role="dialog" aria-label="Approvals inbox"><div class="ib-h"><div class="ib-t"><h2>📥 Approvals inbox</h2><button type="button" class="ib-x" data-ib-close>Close</button></div>';
  h += '<div class="ib-role">' + (d.roleLabel ? 'Your screen: <b>' + esc(d.roleLabel) + '</b> · ' : '') + 'Everything that needs a person, in one place.</div>';
  h += '<div class="ib-tabs"><button type="button" class="ib-tab' + (S.tab === 'mine' ? ' on' : '') + '" data-ib-tab="mine">Waiting on me' + (d.counts ? ' (' + arr(d.cards).filter(function(c){ return !S.gone[c.key]; }).length + ')' : '') + '</button>'
    + (admin ? '<button type="button" class="ib-tab' + (S.tab === 'all' ? ' on' : '') + '" data-ib-tab="all">Everything</button><button type="button" class="ib-tab' + (S.tab === 'rules' ? ' on' : '') + '" data-ib-tab="rules">⚙ Auto-approve rules</button>' : '') + (admin || d.role === 'office' ? '<button type="button" class="ib-tab' + (S.tab === 'notices' ? ' on' : '') + '" data-ib-tab="notices">📣 Company notices</button>' : '') /* patch COMPNOTICE */ + '</div></div><div class="ib-b">';
  if (S.job && S.tab !== 'rules' && S.tab !== 'notices') h += '<div class="ib-batch" data-ib-jobf="' + esc(S.job.pid) + '"><span>Only this job: <b>' + esc(S.job.name || 'this job') + '</b></span><button type="button" class="ib-btn" data-ib-alljobs>Show every job</button></div>';   /* patch MONEYSTRIP */
  if (S.tab === 'notices') h += noticesHtml();   /* patch COMPNOTICE */
  else if (S.tab === 'rules') h += rulesHtml();
  else if (S.loading && !S.data) h += '<div class="ib-empty">Loading…</div>';
  else if (S.err) h += '<div class="ib-empty" style="color:#b91c1c">' + esc(S.err) + '</div>';
  else {
    h += '<div class="ib-f">' + [['all', 'All (' + l.length + ')'], ['high', 'High (' + cnt('high') + ')'], ['medium', 'Medium (' + cnt('medium') + ')'], ['low', 'Low (' + cnt('low') + ')']].map(function(x){ return '<button type="button" class="ib-chip' + (S.risk === x[0] ? ' on' : '') + '" data-ib-risk="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>';
    if (nb && S.tab === 'mine') h += '<div class="ib-batch"><span>Low risk only: reminders, confirmations, welcome notices. You see the list first.</span><button type="button" class="ib-btn go" data-ib-batch>Approve all low-risk (' + nb + ')</button></div>';
    h += shown.length ? shown.map(cardHtml).join('') : '<div class="ib-empty">' + (S.job ? '✅ Nothing waiting on this job.' : '✅ Nothing waiting here.') + '</div>';
  }
  h += '</div></div>' + sheetHtml();
  box.innerHTML = h;
}
function find(k){ return arr(S.data && S.data.cards).concat(arr(S.data && S.data.all)).filter(function(c){ return c.key === k; })[0]; }
function onClick(e){
  var t = e.target.closest ? e.target.closest('button,input,[data-ib-sheetbg]') : null; if (!t) return;
  var g = function(a){ return t.getAttribute(a); };
  if (t.hasAttribute('data-ib-close')) return close();
  if (t.hasAttribute('data-ib-alljobs')) { S.job = null; paint(); return; }   /* patch MONEYSTRIP */
  if (g('data-ib-tab')) { S.tab = g('data-ib-tab'); if (S.tab === 'rules') loadRules(); else if (S.tab === 'notices') loadNotices(); else load(); paint(); return; }
  if (g('data-ib-risk')) { S.risk = g('data-ib-risk'); paint(); return; }
  if (t.hasAttribute('data-ib-batch')) return batchOpen();
  if (t.hasAttribute('data-ib-batchgo')) return batchGo();
  if (g('data-ib-pick') != null) { S.sheet.pick[g('data-ib-pick')] = t.checked; var b = D.querySelector('[data-ib-batchgo]'); var n = Object.keys(S.sheet.pick).filter(function(k){ return S.sheet.pick[k]; }).length; if (b) { b.textContent = 'Approve ' + n; b.disabled = !n; } return; }
  if (t.hasAttribute('data-ib-sheetx') || (t.hasAttribute('data-ib-sheetbg') && e.target === t)) { S.sheet = null; paint(); return; }
  var c;
  if (g('data-ib-ok') && (c = find(g('data-ib-ok')))) { S.sheet = null; return decide(c, 'approve'); }
  if (g('data-ib-no') && (c = find(g('data-ib-no')))) { S.sheet = null; return decide(c, 'reject'); }
  if (g('data-ib-nosend') && (c = find(g('data-ib-nosend')))) return decide(c, 'nosend');
  if (g('data-ib-move') && (c = find(g('data-ib-move')))) { S.sheet = { kind: 'move', c: c }; paint(); return; }   /* patch EXPJOB */
  if (t.hasAttribute('data-ib-mgo')) { var ms = D.querySelector('#gc-inbox [data-ib-mjob]'); return moveGo(S.sheet.c, ms && ms.value); }
  if (g('data-ib-review') && (c = find(g('data-ib-review')))) return sheetCard(c);
  if (g('data-ib-release') && (c = find(g('data-ib-release')))) return releaseHold(c);   /* patch CARDSRC */
  if (g('data-ib-open') && (c = find(g('data-ib-open')))) { S.sheet = null; return openReal(c); }
  if (g('data-ib-nudgedone') && (c = find(g('data-ib-nudgedone')))) return nudgeDone(c, t);   /* NUDGEPM */
  if (g('data-ib-pauseall') != null) return saveRule({ paused: g('data-ib-pauseall') === '1' });
  if (t.hasAttribute('data-ib-rsave')) { var row = t.closest('[data-ib-rule]'), q = function(sel){ return row.querySelector(sel); };
    return saveRule({ kind: row.getAttribute('data-ib-rule'), on: q('[data-ib-ron]').checked, cap: q('[data-ib-rcap]').value, waitH: q('[data-ib-rwait]').value, customerOk: q('[data-ib-rcust]') ? q('[data-ib-rcust]').checked : undefined, rulePaused: q('[data-ib-rpause]') ? q('[data-ib-rpause]').checked : undefined }); }
}
function loadRules(){ S.rules = null; call({ op: 'rules' }).then(function(j){ S.rules = j && j.ok ? j : { admin: false }; paint(); }); }
function saveRule(b){ call(Object.assign({ op: 'rules_set' }, b)).then(function(j){ if (!j || !j.ok) { toast('Not saved: ' + s(j && j.error)); return; } toast('Saved.'); loadRules(); }); }

function open(key, opt){ S.job = opt && opt.job && typeof opt.job === 'object' ? { pid: s(opt.job.pid), name: s(opt.job.name), keys: arr(opt.job.keys).map(s), ids: arr(opt.job.ids).map(s) } : null; S.open = true; if (key) S.want = key; if (S.tab === 'rules' || S.tab === 'notices') S.tab = 'mine'; paint(); load(); report(); flush(); }
function close(){ S.job = null; S.open = false; S.sheet = null; var b = D.getElementById('gc-inbox'); if (b) b.remove(); if (/^#inbox/.test(location.hash || '')) { try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {} } }

/* the CRM page's own approvals → kept on the server (event-driven, at most every 5 minutes; no timer) */
var REP = { sig: '', at: 0 };
function report(){
  try {
    if (!W._gcAPX || !W._gcAPX.rows) return;
    var items = W._gcAPX.rows().filter(function(r){ return /^(td:|inv:|bp:|to:|mat:)/.test(s(r.key)); }).map(function(r){ return { key: s(r.key).replace(/#\d+$/, ''), title: s(r.title).slice(0, 160), sub: s(r.job).slice(0, 100), kind: s(r.kind || r.src) }; });
    var sig = items.map(function(x){ return x.key; }).sort().join('|');
    if (sig === REP.sig && Date.now() - REP.at < 5 * 60e3) return;
    REP.sig = sig; REP.at = Date.now();
    call({ op: 'report', items: items });
  } catch (e) { warn(e); }
}
W.addEventListener('gc-approvals-changed', function(){ later(report, 1500); });

/* the deep link: #inbox | #inbox=<key> (the push) */
function readHash(){ var m = /^#inbox(?:=([^&]+))?/.exec(location.hash || ''); if (!m) return; var k = m[1] ? decodeURIComponent(m[1]) : ''; (function go(n){ if (D.body && (W._crm || n > 40)) open(k); else later(function(){ go(n + 1); }, 250); })(0); }
W.addEventListener('hashchange', readHash);
D.addEventListener('click', function(e){ var b = e.target && e.target.closest ? e.target.closest('[data-gc-inbox-open]') : null; if (b) { e.preventDefault(); open(''); } });
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', function(){ readHash(); later(flush, 3000); }); else { readHash(); later(flush, 3000); }

W._gcInbox = { open: open, close: close, gone: goneCard, state: function(){ return S; }, report: report, UNDO_MS: UNDO_MS };
})();
