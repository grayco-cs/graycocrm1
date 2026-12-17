/* __GC_PATCH_CRMINBOX__ — 📥 SENT TO CRM (crm@) (owner: "Make a crm@grayco-cs.com for us to send anything we want into the CRM … If we
   forward to that email it should go into CRM for review by admin and office.")
   Everything e-mailed or forwarded to crm@grayco-cs.com waits here (netlify/functions/_lib/crminbox.js) — nothing is filed by itself.
   Each card: who forwarded it, the original sender, the subject, a short preview, the attachments (open them), what the CRM thinks it
   is and the job / customer / sub it matched. One tap: "File as <that>" (the same intake as invoices@ / receipts@ / leads@ / claims@ /
   orders@ / estimates@ / Hiring), "File as…" (another kind), "Attach to job…" (the job's e-mail history + its documents, staff only) or
   "Archive (not needed)" (kept, never deleted).
   Shown ONLY to the Admin and Office roles (by role, never by name), in ✅ Approvals (the tab and the APPROVE list). The count rides on
   the ✅ Approvals badge; the list comes with the office's e-mailed-invoice read (patch MONEY, no new poll) or when someone opens it.
   Nothing here texts or e-mails anyone. API: window._gcCrmInbox = { feed, load, state, open, allowed } */
(function(){
'use strict';
if (window.__GC_PATCH_CRMINBOX__) return; window.__GC_PATCH_CRMINBOX__ = true;
var W = window, D = document;
var RI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function me(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u) return u; } } catch (e) {} return {}; }
function viewingAs(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
/* Admin and Office roles only — by role, never by name */
function allowed(){ var u = me(); if (viewingAs()) return false; return /^(admin|office)/i.test(s(u.role)) || /^office/i.test(s(u.profile)); }
function projects(){ return arr(W._crm && W._crm.projects).filter(function(p){ return p && !p.deleted; }); }
function proj(pid){ return projects().filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
var FN = '/.netlify/functions/bid-inbox?crminbox=1';
var CATS0 = [['invoice', 'Invoice / bill', '🧾'], ['receipt', 'Receipt', '🧾'], ['lead', 'Lead / opportunity', '🌐'], ['claim', 'Insurance / claim', '🛡'], ['order', 'Supplier order', '📦'],
  ['estimate', 'Estimate / takeoff', '📐'], ['resume', 'Résumé / applicant', '📄'], ['message', 'Customer / sub message', '💬'], ['other', 'Other', '📎']];
var M = { items: [], done: [], cats: CATS0.map(function(c){ return { k: c[0], l: c[1], i: c[2] }; }), open: 0, at: 0, busy: false, err: '', denied: false, msg: '', busyId: '', menu: '', pick: '', pid: {}, hl: '', show: true };
function cat(k){ return M.cats.filter(function(c){ return c.k === k; })[0] || { k: k, l: k || 'Other', i: '📎' }; }
function api(body){
  return W.fetch(FN, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' } : { cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (r.status === 403) M.denied = true; if (!r.ok) { var e = new Error(j.error || ('HTTP ' + r.status)); e.j = j; throw e; } return j; }); });
}
/* the list: fed by the office's e-mailed-invoice read (patch MONEY) or read when someone opens / refreshes it */
function feed(sm){
  if (!sm || typeof sm !== 'object' || !Array.isArray(sm.items)) return;
  if (!allowed()) { M.items = []; M.done = []; M.open = 0; return; }   /* Admin and Office roles only, whatever reaches the page */
  M.items = arr(sm.items); M.done = arr(sm.done); if (arr(sm.cats).length) M.cats = sm.cats; M.open = +sm.open || M.items.length; M.at = Date.now(); M.err = '';
  fresh(); paint();
}
function load(){
  if (M.busy || M.denied || !allowed()) return Promise.resolve(M);
  M.busy = true; paint();
  return api().then(function(j){ M.busy = false; feed(j); }, function(e){ M.busy = false; M.err = s(e && e.message); paint(); }).then(function(){ return M; });
}
function openItems(){ return M.items.filter(function(x){ return x && x.status === 'open'; }); }

/* ── the ✅ Approvals count (the set behind the badge / To-Do chip) and the rows of the ✅ Approvals tab ── */
function fresh(){ try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {} }
function wrapSet(){
  var f = W._gcApprovalSet; if (typeof f !== 'function' || f.__gcCrmIn) return;
  var w = function(){
    var r = f.apply(this, arguments);
    try {
      if (!r || !r.groups || !allowed()) return r;
      var g = r.groups.other = arr(r.groups.other), have = {}, n = 0;
      g.forEach(function(x){ have[s(x && x.id)] = 1; });
      openItems().forEach(function(x){ var id = 'crm_' + x.id; if (have[id]) return; have[id] = 1; n++;
        g.push({ id: id, title: '📥 Sent to CRM: ' + s(x.subject || '(no subject)').slice(0, 80), sub: 'looks like ' + cat(x.sug && x.sug.cat).l + ' — review in ✅ Approvals', act: { l: 'Review', f: function(){ openCard(x.id); } } }); });
      if (n) { r.total = (r.total || 0) + n; r.tip = (s(r.tip) ? s(r.tip) + ' · ' : '') + n + ' sent to crm@'; }
    } catch (e) {}
    return r;
  };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcCrmIn = true; W._gcApprovalSet = w; fresh();
}
/* the ✅ Approvals tab: one row per card (it replaces the plain set row — no Deny: a crm@ e-mail is filed, attached or archived) */
function apxRows(sc){
  if (!allowed() || (sc && sc.kind && !/^(admin|office)$/.test(s(sc.kind)))) return [];
  return openItems().map(function(x){
    var c = cat(x.sug && x.sug.cat), j = x.match && x.match.job;
    return { apdtSrc: function(){ return x; } /* patch OPENPDF: 🔍 Details */, key: 'crm:' + x.id, drop: 'td:crm_' + x.id, id: x.id, src: 'crm', group: 'other', kind: 'crm', kindL: 'Sent to CRM (crm@)', icon: '📥',
      title: s(x.subject || '(no subject)').slice(0, 90) + ' — looks like ' + c.l, pid: j ? s(j.pid) : '', job: j ? s(j.name) : '', pm: '', step: 'me', waits: 'an admin or the office',
      since: Date.parse(x.at) || 0, clock: '', amount: 0, mine: true, escalated: false, chain: 'from ' + who(x.from) + (x.by ? ' · forwarded by ' + who(x.by) : ''),
      approve: null, open: { l: '📥 Review — File / Attach / Archive', f: function(){ openCard(x.id); } }, edit: null, doc: null };
  });
}
W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(apxRows);

/* ── the cards ── */
function who(p){ p = p || {}; return s(p.name) ? s(p.name) + ' <' + s(p.email) + '>' : s(p.email) || '?'; }
function when(v){ var d = new Date(v); if (isNaN(d)) return ''; return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function kb(n){ n = +n || 0; return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
var CSS = '.gc-crmin{margin:12px 0;padding:12px 14px;border-radius:12px;background:#fff;border:1px solid #e5e7eb;color:#1f2937;font:14px/1.4 Inter,-apple-system,Segoe UI,Arial,sans-serif;max-width:900px;box-sizing:border-box}'
  + '.gc-crmin *{box-sizing:border-box}.gc-crmin summary{cursor:pointer;font-weight:800;font-size:15px;color:#111827;list-style:none}.gc-crmin summary::-webkit-details-marker{display:none}'
  + '.gc-crmin .n{display:inline-block;margin-left:6px;background:#dc2626;color:#fff;border-radius:10px;padding:0 7px;font-size:12px;font-weight:800}'
  + '.gc-crmin .hint{color:#6b7280;font-size:12px;margin:6px 0 8px}.gc-crmin .hint a{color:#047857}'
  + '.gc-crmin .card{border:1px solid #e5e7eb;border-left:4px solid #059669;border-radius:10px;padding:10px 12px;margin:10px 0;background:#fafafa}'
  + '.gc-crmin .card.hl{outline:3px solid #f59e0b;outline-offset:2px}.gc-crmin .sj{font-weight:800;color:#111827;overflow-wrap:anywhere}'
  + '.gc-crmin .meta{color:#4b5563;font-size:12px;overflow-wrap:anywhere;margin-top:2px}.gc-crmin .pv{color:#374151;font-size:13px;margin-top:6px;max-height:4.2em;overflow:hidden;overflow-wrap:anywhere}'
  + '.gc-crmin .files{margin-top:6px;display:flex;flex-wrap:wrap;gap:6px}.gc-crmin .files a{color:#047857;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;padding:2px 8px;font-size:12px;text-decoration:none;overflow-wrap:anywhere}'
  + '.gc-crmin .sug{margin-top:7px;font-size:13px;color:#1f2937}.gc-crmin .chip{display:inline-block;border-radius:8px;padding:1px 8px;font-weight:700;font-size:12px;margin-right:6px}'
  + '.gc-crmin .chip.c{background:#fef3c7;color:#92400e}.gc-crmin .why{color:#6b7280;font-size:12px}'
  + '.gc-crmin .bs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.gc-crmin button{border:none;border-radius:8px;padding:7px 12px;font-weight:800;cursor:pointer;font:inherit;font-weight:800;font-size:13px}'
  + '.gc-crmin button[disabled]{opacity:.55;cursor:default}.gc-crmin .go{background:#047857;color:#fff}.gc-crmin .op{background:#f3f4f6;color:#1f2937;border:1px solid #d1d5db}.gc-crmin .ar{background:#fff;color:#6b7280;border:1px solid #d1d5db}'
  + '.gc-crmin .menu{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;padding:8px;border:1px dashed #d1d5db;border-radius:9px;background:#fff}'
  + '.gc-crmin select{max-width:100%;padding:6px 8px;border:1px solid #d1d5db;border-radius:8px;font:inherit;font-size:13px;background:#fff;color:#1f2937}'
  + '.gc-crmin .msg{color:#047857;font-size:13px;margin:4px 0}.gc-crmin .err{color:#b91c1c;font-size:13px;margin:4px 0}.gc-crmin .done{color:#6b7280;font-size:12px;margin-top:8px}';
function css(){ if (D.getElementById('gc-crmin-css')) return; var st = D.createElement('style'); st.id = 'gc-crmin-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }
function btn(attr, id, label, cls, extra){ return '<button type="button" class="' + cls + '" ' + attr + '="' + esc(id) + '"' + (extra || '') + (M.busyId === id ? ' disabled' : '') + '>' + label + '</button>'; }
function matchHtml(m){
  m = m || {}; var out = [];
  if (m.job) out.push('🏗 Job: <b>' + esc(m.job.name || m.job.pid) + '</b> <span class="why">(' + esc(m.job.how) + ')</span>');
  if (m.customer) out.push('👤 Customer: <b>' + esc(m.customer.name) + '</b> <span class="why">(' + esc(m.customer.how) + ')</span>');
  if (m.sub) out.push('🔧 Sub / supplier: <b>' + esc(m.sub.name) + '</b> <span class="why">(' + esc(m.sub.how) + ')</span>');
  return out.length ? '<div class="meta">' + out.join(' · ') + '</div>' : '<div class="meta">No job, customer or sub matched.</div>';
}
function jobOpts(sel){
  var l = projects().slice().sort(function(a, b){ return s(a.name).localeCompare(s(b.name)); });
  return '<option value="">— pick the job —</option>' + l.map(function(p){ return '<option value="' + esc(p.id) + '"' + (s(p.id) === s(sel) ? ' selected' : '') + '>' + esc(s(p.name).slice(0, 70)) + (p.address ? ' — ' + esc(s(p.address).slice(0, 40)) : '') + '</option>'; }).join('');
}
function cardHtml(x){
  var sug = x.sug || {}, c = cat(sug.cat), id = x.id, fileable = sug.cat && sug.cat !== 'other' && !(sug.cat === 'message' && !(x.match && x.match.job));
  var h = '<div class="card' + (M.hl === id ? ' hl' : '') + '" data-crm-card="' + esc(id) + '">'
    + '<div class="sj">' + esc(x.subject || '(no subject)') + '</div>'
    + '<div class="meta">From <b>' + esc(who(x.from)) + '</b>' + (x.by ? ' · forwarded by <b>' + esc(who(x.by)) + '</b>' : '') + ' · ' + esc(when(x.sent || x.at)) + (x.again ? ' · came ' + (x.again + 1) + ' times (kept once)' : '') + '</div>'
    + (s(x.preview) ? '<div class="pv">' + esc(x.preview) + '</div>' : '')
    + (arr(x.files).length ? '<div class="files">' + arr(x.files).map(function(f){ return '<a href="#" data-crm-file="' + esc(f.ref) + '" data-crm-name="' + esc(f.name) + '">📎 ' + esc(f.name) + ' <span style="color:#6b7280">' + esc(kb(f.size)) + '</span></a>'; }).join('') + '</div>' : '')
    + (arr(x.skipped).length ? '<div class="why">Not kept: ' + esc(arr(x.skipped).map(function(k){ return k.name + ' (' + k.why + ')'; }).join(', ')) + '</div>' : '')
    + '<div class="sug"><span class="chip c">' + c.i + ' Looks like: ' + esc(c.l) + '</span><span class="why">' + esc(sug.why) + '</span>'
    + (arr(sug.alt).length ? ' <span class="why">· could also be ' + esc(arr(sug.alt).map(function(k){ return cat(k).l; }).join(', ')) + '</span>' : '') + '</div>'
    + matchHtml(x.match);
  h += '<div class="bs">'
    + (fileable ? btn('data-crm-file-as', id, '📥 File as ' + esc(c.l), 'go', ' data-cat="' + esc(sug.cat) + '"') : '')
    + btn('data-crm-menu', id, 'File as…', 'op')
    + btn('data-crm-pick', id, '🏗 Attach to job…', 'op')
    + btn('data-crm-archive', id, 'Archive (not needed)', 'ar') + '</div>';
  if (M.menu === id) h += '<div class="menu" data-crm-menu-box="' + esc(id) + '">' + M.cats.filter(function(k){ return k.k !== 'other' && k.k !== sug.cat; }).map(function(k){
      return btn('data-crm-file-as', id + '|' + k.k, k.i + ' ' + esc(k.l), 'op', ' data-cat="' + esc(k.k) + '"'); }).join('') + '</div>';
  if (M.pick === id) h += '<div class="menu"><select data-crm-job="' + esc(id) + '" aria-label="Job">' + jobOpts(M.pid[id] || (x.match && x.match.job && x.match.job.pid) || '') + '</select>'
    + btn('data-crm-attach', id, '📎 Attach to this job', 'go') + '<span class="why" style="width:100%">The e-mail goes on the job\'s e-mail history and its files on the job\'s documents (staff only — never the customer portal).</span></div>';
  return h + '</div>';
}
function listHtml(){
  if (M.err) return '<div class="err">Could not read the list: ' + esc(M.err) + '</div>';
  var open = openItems(), h = '';
  if (!open.length) h += '<div class="hint">' + (M.busy ? 'Loading…' : M.at ? 'Nothing waiting — everything sent to crm@ has been filed or archived.' : 'Open to load.') + '</div>';
  h += open.map(cardHtml).join('');
  if (M.done.length) h += '<div class="done">Lately: ' + M.done.map(function(x){ var f = x.filed || x.archived || {};
    return esc((x.status === 'archived' ? '🗄 Archived' : '✓ ' + (f.cat === 'attach' ? 'Attached to ' + s(f.job) : 'Filed as ' + cat(f.cat).l)) + ' — ' + s(x.subject).slice(0, 50) + (f.by ? ' (' + f.by + ')' : '')); }).join(' · ') + '</div>';
  return h;
}
var els = [];
function make(){
  css();
  var w = D.createElement('details'); w.className = 'gc-crmin'; w.setAttribute('data-gc-keep', '1'); w.open = true;
  w.innerHTML = '<summary>📥 Sent to CRM (crm@) <span data-crm-n></span></summary>'
    + '<div class="hint">Anything e-mailed or forwarded to <b>crm@grayco-cs.com</b>. Nothing is filed until you choose. Admins and the office only. <a href="#" data-crm-reload>Refresh</a></div>'
    + '<div class="msg" data-crm-msg></div><div data-crm-list></div>';
  w.addEventListener('toggle', function(){ M.show = w.open; if (w.open && !M.at) load(); });
  w.addEventListener('click', onClick);
  w.addEventListener('change', function(e){ var t = e.target; if (t && t.getAttribute && t.getAttribute('data-crm-job')) M.pid[t.getAttribute('data-crm-job')] = t.value; });
  return w;
}
function after(j){ if (j && j.crm) feed(j.crm); }
function onClick(e){
  var t = e.target; if (!t || !t.closest) return;
  if (t.closest('[data-crm-reload]')) { e.preventDefault(); load(); return; }
  var f = t.closest('[data-crm-file]');
  if (f) { e.preventDefault(); try { if (typeof W._gcOpenRef === 'function') W._gcOpenRef(f.getAttribute('data-crm-file'), f.getAttribute('data-crm-name')); } catch (x) {} return; }
  var b;
  if ((b = t.closest('[data-crm-menu]'))) { var id0 = b.getAttribute('data-crm-menu'); M.menu = M.menu === id0 ? '' : id0; M.pick = ''; paint(); return; }
  if ((b = t.closest('[data-crm-pick]'))) { var id1 = b.getAttribute('data-crm-pick'); M.pick = M.pick === id1 ? '' : id1; M.menu = ''; paint(); return; }
  if ((b = t.closest('[data-crm-archive]'))) return run(b.getAttribute('data-crm-archive'), { op: 'archive' }, function(){ return '🗄 Archived (kept, never deleted).'; });
  if ((b = t.closest('[data-crm-file-as]'))) { var raw = b.getAttribute('data-crm-file-as'), id2 = raw.split('|')[0], k = b.getAttribute('data-cat');
    return run(id2, { op: 'file', cat: k, busy: raw }, function(j){ return '✓ Filed as ' + cat(k).l + (j && j.result && j.result.to ? ' → ' + j.result.to : '') + (j && j.result && j.result.already ? ' (it was already there)' : '') + '.'; }, k); }
  if ((b = t.closest('[data-crm-attach]'))) { var id3 = b.getAttribute('data-crm-attach'), x = M.items.filter(function(y){ return y.id === id3; })[0];
    var pid = M.pid[id3] || (x && x.match && x.match.job && x.match.job.pid) || '';
    if (!pid) { M.msg = ''; M.err0 = 'Pick the job first.'; paint(); return; }
    return run(id3, { op: 'attach', pid: pid }, function(j){ addDocs(j); return '📎 Attached to ' + s(j && j.job) + ' (e-mail history + documents).'; }); }
}
function run(id, body, say, k){
  var busy = body.busy || id; delete body.busy;
  M.busyId = busy; M.err0 = ''; paint();
  return api(Object.assign({ id: id }, body)).then(function(j){
    M.msg = say(j); M.menu = ''; M.pick = ''; after(j);
    if ((k === 'invoice' || k === 'receipt') && W._gcMoneyMail && typeof W._gcMoneyMail.pull === 'function') { try { W._gcMoneyMail.pull(); } catch (e) {} }   /* the invoice / receipt shows now, not at the next read */
  }, function(e){ M.msg = ''; M.err0 = 'Could not do that: ' + s(e && e.message); after(e && e.j); })
    .then(function(){ M.busyId = ''; paint(); });
}
/* Attach to job…: the files on the job's documents (internal — never the customer portal) */
function addDocs(j){
  try {
    if (!j || !j.pid || !arr(j.files).length) return;
    var at = nowIso(), by = s(me().name) || s(me().email);
    var recs = arr(j.files).map(function(f){ return { id: 'crmdoc_' + s(f.sha || f.ref).replace(/[^a-z0-9]/gi, '').slice(-12) + '_' + s(j.pid), pid: s(j.pid), projectId: s(j.pid), name: s(f.name), cat: 'Other', type: s(f.type), size: +f.size || 0,
      ref: s(f.ref), hash: s(f.sha), uploaded: at.slice(0, 10), uploadedAt: at, by: by, uploadedBy: by, source: 'crm@', savedAt: at, updatedAt: at, portalShare: false, internal: true, portalNever: true, portalOffWhy: 'e-mailed to crm@ (staff only)' }; });
    var cur = arr(W._crm && W._crm.projectDocs), have = {}; cur.forEach(function(d){ if (d && d.id) have[d.id] = 1; });
    var add = recs.filter(function(r){ return !have[r.id]; }); if (!add.length) return;
    var next = cur.concat(add);
    try { if (typeof W.idbSet === 'function') W.idbSet('projectDocs', next); } catch (e) {}
    try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ if (!Array.isArray(prev)) return next; var h = {}; prev.forEach(function(d){ if (d && d.id) h[d.id] = 1; }); return prev.concat(add.filter(function(r){ return !h[r.id]; })); }); } catch (e) {}
    try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
    try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {}
  } catch (e) {}
}
function paint(){
  var n = openItems().length;
  els.forEach(function(w){
    var c = w.querySelector('[data-crm-n]'); if (c) { var t = n ? '<span class="n">' + n + '</span>' : ''; if (c.__h !== t) { c.innerHTML = t; c.__h = t; } }
    var m = w.querySelector('[data-crm-msg]'); if (m) { m.className = M.err0 ? 'err' : 'msg'; m.textContent = M.err0 || M.msg; }
    var l = w.querySelector('[data-crm-list]'); if (l) { var h = listHtml(); if (l.__h !== h) { l.innerHTML = h; l.__h = h; } }
  });
}
function openCard(id){
  M.hl = s(id); M.show = true;
  try { if (W._setView) W._setView('approvals'); } catch (e) {}
  mount(); els.forEach(function(w){ w.open = true; }); paint();
  if (!M.at) load();
  var go = function(){ var el = D.querySelector('[data-crm-card="' + String(id).replace(/["\\]/g, '\\$&') + '"]'); if (el && el.scrollIntoView) try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} };
  go(); (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ mount(); paint(); go(); }, 400);
}
/* ✅ Approvals: above the tab's list, and at the top of the APPROVE list */
var A = null, B = null;
function place(el, parent, before){ if (el.parentNode !== parent || el.nextSibling !== before) parent.insertBefore(el, before); }
function mount(){
  wrapSet();
  if (M.denied || !allowed()) { els.forEach(function(w){ if (w.parentNode) w.parentNode.removeChild(w); }); return; }
  var apx = D.getElementById('gc-apx-mount');
  if (apx && apx.parentNode && (apx.offsetParent || apx.getClientRects().length)) { if (!A) { A = make(); els.push(A); } place(A, apx.parentNode, apx); }
  else if (A && A.isConnected) A.parentNode.removeChild(A);
  var list = D.querySelector('#_gcApprOv ._apList');
  if (list) { if (!B) { B = make(); els.push(B); } if (B.parentNode !== list) list.insertBefore(B, list.firstChild); }
  else if (B && B.isConnected) B.parentNode.removeChild(B);
  paint();
}
RI.call(W, function(){ try { mount(); } catch (e) {} }, 1500);   /* the page only — never a cloud read */
if (W.__gcCrmFeed) { try { feed(W.__gcCrmFeed); } catch (e) {} }
W._gcCrmInbox = { feed: feed, load: load, state: function(){ return M; }, open: openCard, allowed: allowed, mount: mount };
try { console.log('[GC] 📥 Sent to CRM (crm@) review queue (patch CRMINBOX)'); } catch (e) {}
})();
