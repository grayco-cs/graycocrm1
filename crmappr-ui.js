/* crmappr-ui.js — patch CRMATAPPR (owner 12/14, about the "📥 Sent to CRM (crm@)" panel): "don't want this; it'll just go in Approvals,
   and if it isn't read correctly we can manually put it in the correct place."
   Loaded by index.html (tools/patch_CRMATAPPR.py). The panel is gone; every e-mail sent / forwarded to crm@ (GrayCo staff only — patch
   MAILGUARD) is ONE card in the ✅ Approvals tab:
     📥 From <staff> via crm@: <subject>
     Looks like: sub invoice for <job> → Sub bills   (the CRM's readers; docclass-core.js for contracts / sub scopes / sub papers)
     the attachments (tap to view), the original sender, a short preview
     [✅ Approve — file it there] [📝 Note] [📂 Move to… (record type / job + folder / sub)] [🗄 Deny / archive]
   "Not sure — is this a: Customer contract / Sub scope / Other" when the reader is torn (patch DOCCLASS).
   Admin + Office only (by role — the crm@ list itself is only served to them). The server (netlify/functions/_lib/crmappr.js) keeps the
   same card in the Approvals inbox (phone pings, Approve / Reject there). Nothing here texts or e-mails anyone; no timers.
   Console: _gcCrmAppr.state() */
(function(){
'use strict';
if (window._gcCrmAppr) return;
var W = window, D = document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC CRMATAPPR]', e && e.message || e); } catch (x) {} }
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} try { var t = D.createElement('div'); t.textContent = m; t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#111827;color:#fff;padding:10px 18px;border-radius:10px;z-index:2147483001;font:14px Inter,Arial,sans-serif;max-width:92vw'; D.body.appendChild(t); (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ t.remove(); }, 3200); } catch (e) {} }
function CI(){ return W._gcCrmInbox || null; }
function M(){ var c = CI(); return c && c.state ? c.state() : { items: [], done: [] }; }
function crm(){ return W._crm || {}; }
function me(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u) return u; } } catch (e) {} return {}; }
function projects(){ return arr(crm().projects).filter(function(p){ return p && !p.deleted; }); }
function subsAll(){ return arr(crm().subs).filter(function(x){ return x && x.deleted !== true; }); }
function subName(x){ return s(x && (x.company || x.companyName || x.name)); }
function proj(pid){ return projects().filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function redraw(){ try { if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); } catch (e) { warn(e); } }

var FOLDERS = ['Contracts', 'Change Orders', 'Sub Docs', 'Invoices', 'Receipts', 'Insurance Certs', 'Lien Waivers', 'Plans/Drawings', 'Permits', 'Warranty Docs', 'Specs', 'Photos', 'Other'];
var TYPES = [['invoice', 'Sub bill / invoice', 'Sub bills'], ['receipt', 'Receipt', 'Expenses'], ['lead', 'Lead / opportunity', 'Leads'], ['claim', 'Insurance / claim', 'Claims'],
  ['order', 'Supplier order', 'the job\'s deliveries'], ['estimate', 'Estimate / takeoff', 'Estimates'], ['resume', 'Résumé / applicant', 'Hiring']];
var SUBKINDS = [['coi', 'Certificate of insurance (COI)'], ['wc', 'Workers’ comp certificate'], ['w9', 'W-9'], ['license', 'Business license'], ['agreement', 'Subcontractor agreement'], ['insurance', 'Insurance card / proof'], ['other', 'Other sub document']];
function typeOf(k){ return TYPES.filter(function(t){ return t[0] === k; })[0] || null; }
/* per card, on this page only: the "Not sure" answer, the Move to… picker, busy / messages */
var S = { pick: {}, mv: {}, busy: {}, msg: {}, docsBusy: {}, loaded: false };

function ready(to){ if (!to) return false; if (to.kind === 'cat') return !!typeOf(to.cat); if (to.kind === 'jobdoc') return !!s(to.pid); if (to.kind === 'subdoc') return !!s(to.subId); return false; }
function lookOf(to){
  if (!to) return '';
  if (to.kind === 'cat') { var t = typeOf(to.cat); return t ? t[1].toLowerCase() + ' → ' + t[2] : ''; }
  if (to.kind === 'jobdoc') { var p = proj(to.pid); var j = s(to.job) || s(p && p.name); return (j ? j + ' → ' : 'pick the job → ') + (s(to.folder) || 'e-mails'); }
  if (to.kind === 'subdoc') { var sb = subsAll().filter(function(x){ return s(x.id) === s(to.subId); })[0]; var n = s(to.sub) || subName(sb); return n ? n + '’s documents' : 'pick the sub → documents'; }
  return '';
}
function who(p){ p = p || {}; return s(p.name) || s(p.email).split('@')[0] || 'someone'; }
function staffOf(x){ return x.by && (x.by.email || x.by.name) ? x.by : x.from || {}; }
function when(v){ var d = new Date(v); if (isNaN(d)) return ''; return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function kb(n){ n = +n || 0; return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
/* where Approve files it: the "Not sure" answer, else the reader's guess */
function target(x){ var id = x.id; if (S.pick[id]) return S.pick[id]; return (x.guess && x.guess.to) || null; }

/* ── the ✅ Approvals tab rows (patch APX: window._gcApxExtra — wired in by the CRMINBOX block) ── */
function rows(sc, now){
  var c = CI(); if (!c || !c.allowed || !c.allowed()) return [];
  if (sc && sc.kind && !/^(admin|office)$/.test(s(sc.kind))) return [];
  var st = M();
  if (!st.at && !S.loaded && c.load) { S.loaded = true; try { Promise.resolve(c.load()).then(redraw, function(){}); } catch (e) {} }   /* one read when the tab is first shown — no poll */
  docsCatchUp(st);
  return arr(st.items).filter(function(x){ return x && x.status === 'open'; }).map(function(x){
    var g = x.guess || {}, to = target(x), j = to && to.kind === 'jobdoc' && to.pid ? proj(to.pid) : null, mj = x.match && x.match.job;
    var pid = j ? s(j.id) : mj ? s(mj.pid) : '', job = j ? s(j.name) : mj ? s(mj.name) : '';
    var r = { apdtSrc: function(){ return x; } /* patch OPENPDF: 🔍 Details */, key: 'crm:' + x.id, drop: 'td:crm_' + x.id, id: x.id, src: 'crm', group: 'other', kind: 'crm', kindL: 'crm@', icon: '📥',
      title: 'From ' + who(staffOf(x)) + ' via crm@: ' + (s(x.subject) || '(no subject)').slice(0, 110), pid: pid, job: job, pm: '', step: 'me', waits: 'an admin or the office',
      since: Date.parse(x.at) || 0, clock: '', amount: 0, mine: true, escalated: false, chain: '', crm: x,
      approve: { l: S.busy[x.id] ? 'Working…' : '✅ Approve — file it there', f: function(){ approve(x.id); } },
      edit: { l: '📂 Move to…', f: function(){ toggleMove(x.id); } },
      coiDeny: { l: '🗄 Deny / archive', f: function(){ archive(x.id); } },
      open: null, doc: null };
    return r;
  });
}
function item(id){ return arr(M().items).filter(function(y){ return y && y.id === id; })[0] || null; }

/* the card body (patch APX rowHtml → window._gcCrmApprRow) */
function rowHtml(r, where){
  if (!r || r.src !== 'crm' || !r.crm) return '';
  var x = item(r.id) || r.crm, g = x.guess || {}, id = x.id, to = target(x), st = staffOf(x);
  var h = '<div class="gcca" data-crm-card="' + esc(id) + '">';
  var look = S.pick[id] ? lookOf(S.pick[id]) : s(g.look) || 'not sure — pick where it goes';
  h += '<div class="gcca-look" data-gcca-look="' + esc(id) + '"><span class="gcca-chip">Looks like:</span> <b>' + esc(look) + '</b>' + (s(g.why) && !S.pick[id] ? ' <span class="gcca-why">(' + esc(g.why) + ')</span>' : '') + '</div>';
  if (g.conflict && arr(g.ask).length) {
    h += '<div class="gcca-ask" data-gcca-ask="' + esc(id) + '"><b>Not sure — is this a:</b> ' + arr(g.ask).map(function(a){
      var on = S.pick[id] && S.pick[id].__ans === a.id;
      return '<button type="button" class="gcca-b' + (on ? ' on' : '') + '" data-gcca-ans="' + esc(id) + '" data-a="' + esc(a.id) + '">' + esc(a.label) + (on ? ' ✓' : '') + '</button>'; }).join('') + '</div>';
  }
  if (!ready(to)) h += '<div class="gcca-warn">Approve needs a place — use 📂 Move to… (or answer above).</div>';
  var orig = x.by && x.from && low(x.from.email) !== low(st.email) ? 'original sender: ' + who(x.from) : '';
  h += '<div class="gcca-meta">Sent by <b>' + esc(who(st)) + '</b> to crm@ · ' + esc(when(x.sent || x.at)) + (orig ? ' · ' + esc(orig) : '') + (x.again ? ' · came ' + (x.again + 1) + ' times (kept once)' : '') + '</div>';
  if (s(x.preview)) h += '<div class="gcca-pv">' + esc(x.preview) + '</div>';
  if (arr(x.files).length) h += '<div class="gcca-files">' + arr(x.files).map(function(f){ return '<button type="button" class="gcca-f" data-gcca-file="' + esc(f.ref) + '" data-gcca-name="' + esc(f.name) + '" title="View ' + esc(f.name) + '">📎 ' + esc(f.name) + ' <span class="gcca-why">' + esc(kb(f.size)) + '</span></button>'; }).join('') + '</div>';
  if (S.mv[id]) h += moveHtml(x);
  var m = S.msg[id]; if (m) h += '<div class="gcca-msg' + (m.bad ? ' bad' : '') + '">' + esc(m.t) + '</div>';
  return h + '</div>';
}
function opt(v, l, sel){ return '<option value="' + esc(v) + '"' + (s(v) === s(sel) ? ' selected' : '') + '>' + esc(l) + '</option>'; }
function moveHtml(x){
  var id = x.id, mv = S.mv[id];
  var h = '<div class="gcca-move" data-gcca-move="' + esc(id) + '"><b style="width:100%">📂 Move to…</b>'
    + '<label>What is it <select data-gcca-k="type" data-id="' + esc(id) + '">'
    + opt('', '— pick —', mv.type) + TYPES.map(function(t){ return opt('cat:' + t[0], t[1] + ' → ' + t[2], mv.type); }).join('')
    + opt('jobdoc', 'A job document → the job’s folder', mv.type) + opt('subdoc', 'A sub’s company paper → the sub’s documents', mv.type) + '</select></label>';
  if (mv.type === 'jobdoc') {
    h += '<label>Job <select data-gcca-k="pid" data-id="' + esc(id) + '">' + opt('', '— pick the job —', mv.pid) + projects().slice().sort(function(a, b){ return s(a.name).localeCompare(s(b.name)); }).map(function(p){ return opt(p.id, s(p.name).slice(0, 60) + (p.address ? ' — ' + s(p.address).slice(0, 36) : ''), mv.pid); }).join('') + '</select></label>'
      + '<label>Folder <select data-gcca-k="folder" data-id="' + esc(id) + '">' + FOLDERS.map(function(f){ return opt(f, f, mv.folder); }).join('') + '</select></label>';
  }
  if (mv.type === 'subdoc') {
    h += '<label>Sub <select data-gcca-k="subId" data-id="' + esc(id) + '">' + opt('', '— pick the sub —', mv.subId) + subsAll().slice().sort(function(a, b){ return subName(a).localeCompare(subName(b)); }).map(function(b){ return opt(b.id, subName(b), mv.subId); }).join('') + '</select></label>'
      + '<label>Paper <select data-gcca-k="subKind" data-id="' + esc(id) + '">' + SUBKINDS.map(function(k){ return opt(k[0], k[1], mv.subKind); }).join('') + '</select></label>';
  }
  h += '<div style="width:100%;display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="gcca-b go" data-gcca-go="' + esc(id) + '"' + (S.busy[id] ? ' disabled' : '') + '>📂 Move here</button><button type="button" class="gcca-b" data-gcca-x="' + esc(id) + '">Cancel</button></div>'
    + '<span class="gcca-why" style="width:100%">Files go on the job / sub as staff-only (never the customer portal). A record type goes through the same intake as invoices@ / receipts@ / leads@ …</span></div>';
  return h;
}
function moveTo(mv){
  if (!mv || !mv.type) return null;
  if (/^cat:/.test(mv.type)) return { kind: 'cat', cat: mv.type.slice(4) };
  if (mv.type === 'jobdoc') { var p = proj(mv.pid); return { kind: 'jobdoc', pid: s(mv.pid), job: s(p && p.name), folder: s(mv.folder) || 'Other' }; }
  if (mv.type === 'subdoc') { var sb = subsAll().filter(function(x){ return s(x.id) === s(mv.subId); })[0]; return { kind: 'subdoc', subId: s(mv.subId), sub: subName(sb), subKind: s(mv.subKind) || 'other' }; }
  return null;
}
function toggleMove(id){
  if (S.mv[id]) { delete S.mv[id]; redraw(); return; }
  var x = item(id) || {}, to = target(x) || {}, mj = x.match && x.match.job;
  S.mv[id] = { type: to.kind === 'cat' ? 'cat:' + to.cat : to.kind || '', pid: s(to.pid) || s(mj && mj.pid), folder: s(to.folder) || 'Other', subId: s(to.subId) || s(x.match && x.match.sub && x.match.sub.id), subKind: s(to.subKind) || 'coi' };
  delete S.msg[id]; redraw();
}

/* ── actions ── */
function post(body){
  var c = CI();
  if (c && c.api) return c.api(body);
  return W.fetch('/.netlify/functions/bid-inbox?crminbox=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) { var e = new Error(j.error || ('HTTP ' + r.status)); e.j = j; throw e; } return j; }); });
}
function after(j){ try { if (j && j.crm && CI() && CI().feed) CI().feed(j.crm); } catch (e) { warn(e); } }
function run(id, body, say){
  if (S.busy[id]) return Promise.resolve(null);
  S.busy[id] = 1; delete S.msg[id]; redraw();
  return post(Object.assign({ id: id }, body)).then(function(j){
    delete S.busy[id]; delete S.mv[id]; delete S.pick[id];
    try { putDocs(id, j); } catch (e) { warn(e); }
    after(j); var t = say(j || {}); toast(t); redraw();
    if (j && j.cat && /^(invoice|receipt)$/.test(j.cat) && W._gcMoneyMail && typeof W._gcMoneyMail.pull === 'function') { try { W._gcMoneyMail.pull(); } catch (e) {} }
    return j;
  }, function(e){ delete S.busy[id]; S.msg[id] = { t: '⚠ Could not do that: ' + s(e && e.message), bad: 1 }; after(e && e.j); redraw(); return null; });
}
function approve(id){
  var x = item(id); if (!x) return;
  var to = target(x);
  if (!ready(to)) { if (!S.mv[id]) toggleMove(id); S.msg[id] = { t: 'Pick where it goes first (📂 Move to…).', bad: 1 }; redraw(); return; }
  run(id, { op: 'move', to: to }, function(j){ return '✓ Filed: ' + lookOf(to) + (j.result && j.result.already ? ' (it was already there)' : '') + '.'; });
}
function moveGo(id){
  var to = moveTo(S.mv[id]);
  if (!ready(to)) { S.msg[id] = { t: to && to.kind === 'subdoc' ? 'Pick the sub.' : to && to.kind === 'jobdoc' ? 'Pick the job.' : 'Pick what it is.', bad: 1 }; redraw(); return; }
  run(id, { op: 'move', to: to }, function(){ return '📂 Moved: ' + lookOf(to) + '.'; });
}
function archive(id){ run(id, { op: 'archive', why: 'denied in Approvals' }, function(){ return '🗄 Archived (kept, never deleted).'; }); }

/* the files on the job's documents / the sub's documents (the page's own stores — staff only, never the portal) */
function putDocs(id, j){
  if (!j || !arr(j.files).length) return false;
  if (j.pid) { var c = CI(); if (c && c.addDocs) c.addDocs(j); jobFolder(j); return true; }
  if (j.subId) { toSub(j); return true; }
  return false;
}
/* CRMINBOX's addDocs files them as "Other" — put them in the folder picked */
function jobFolder(j){
  var folder = s(j.folder) || 'Other'; if (folder === 'Other') return;
  var ids = {}; arr(j.files).forEach(function(f){ ids['crmdoc_' + s(f.sha || f.ref).replace(/[^a-z0-9]/gi, '').slice(-12) + '_' + s(j.pid)] = 1; });
  var cur = arr(crm().projectDocs), ch = false;
  var next = cur.map(function(d){ if (d && ids[d.id] && d.cat !== folder) { ch = true; return Object.assign({}, d, { cat: folder, updatedAt: nowIso() }); } return d; });
  if (!ch) return;
  try { if (typeof W.idbSet === 'function') W.idbSet('projectDocs', next); } catch (e) {}
  try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ return Array.isArray(prev) ? prev.map(function(d){ return d && ids[d.id] ? Object.assign({}, d, { cat: folder }) : d; }) : next; }); } catch (e) {}
  try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
  try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {}
}
/* the same store as patch DOCCLASS "File to <Sub>'s documents" (gc_sub_docs: { <subId>: { <kind>: entry, files: [] } }) */
function subDocsLoad(){ try { var v = W._gcSubDocs ? W._gcSubDocs() : JSON.parse(localStorage.getItem('gc_sub_docs') || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function subDocsSave(v){ try { localStorage.setItem('gc_sub_docs', JSON.stringify(v)); } catch (e) {} try { if (W.idbSet) W.idbSet('gc_sub_docs', v); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('gc_sub_docs', v); } catch (e) {} }
var READER = { coi: 'coi', wc: 'coi', w9: 'w9' };
function toSub(j){
  var sid = s(j.subId), kind = s(j.subKind) || 'other', all = subDocsLoad(), at = nowIso(), by = s(me().name) || s(me().email);
  all[sid] = all[sid] || {};
  var have = {}; arr(all[sid].files).forEach(function(f){ if (f && f.fromCrm) have[s(f.fromCrm)] = 1; });
  var lab = (SUBKINDS.filter(function(k){ return k[0] === kind; })[0] || [0, 'Sub document'])[1];
  arr(j.files).forEach(function(f){
    var k = s(f.sha || f.ref); if (have[k]) return;
    var entry = { name: s(f.name), type: s(f.type), size: +f.size || 0, data: s(f.ref), uploadedAt: at, uploadedBy: by, fromCrm: k, label: lab, kind: kind, source: 'crm@' };
    all[sid][kind === 'wc' ? 'coi' : kind] = entry;
    all[sid].files = arr(all[sid].files).concat([entry]).slice(-60);
    if (READER[kind] && /^sb:/.test(s(f.ref))) { try { W.fetch('/.netlify/functions/sub-doc-read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: f.ref, name: f.name, subId: sid, kind: READER[kind], source: 'crm@' }) }).catch(function(){}); } catch (e) {} }
  });
  subDocsSave(all);
}
/* a card approved in the server Approvals inbox (phone): the server filed it; the files reach the job / sub the next time a page with
   the crm@ list sees it (filed.docs.pending) — once, then it says so (op docsdone) */
function docsCatchUp(st){
  arr(st.done).forEach(function(x){
    var f = x && x.filed, d = f && f.docs; if (!d || !d.pending || S.docsBusy[x.id]) return;
    S.docsBusy[x.id] = 1;
    var j = { files: arr(x.files).map(function(y){ return { name: y.name, type: y.type, size: y.size, ref: y.ref, sha: y.sha || y.ref }; }) };
    if (f.cat === 'jobdoc') { j.pid = s(f.pid); j.folder = s(f.folder); } else if (f.cat === 'subdoc') { j.subId = s(f.subId); j.subKind = s(f.subKind); } else return;
    try { putDocs(x.id, j); } catch (e) { warn(e); return; }
    post({ op: 'docsdone', id: x.id }).then(after, function(e){ warn(e); delete S.docsBusy[x.id]; });
  });
}

/* ── clicks / picks inside the card body ── */
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var b = t.closest('[data-gcca-file]');
  if (b) { ev.preventDefault(); try { if (typeof W._gcOpenRef === 'function') W._gcOpenRef(b.getAttribute('data-gcca-file'), b.getAttribute('data-gcca-name')); else toast('The file viewer is not ready yet — try again.'); } catch (e) { warn(e); } return; }
  if ((b = t.closest('[data-gcca-ans]'))) {
    ev.preventDefault(); var id = b.getAttribute('data-gcca-ans'), a = b.getAttribute('data-a'), x = item(id) || {}, g = x.guess || {}, mj = x.match && x.match.job;
    var pid = (g.to && g.to.pid) || s(mj && mj.pid), p = proj(pid);
    var to = a === 'contract' ? { kind: 'jobdoc', pid: pid, job: s(p && p.name), folder: 'Contracts' } : a === 'sub_scope' ? { kind: 'jobdoc', pid: pid, job: s(p && p.name), folder: 'Sub Docs' } : (pid ? { kind: 'jobdoc', pid: pid, job: s(p && p.name), folder: 'Other' } : null);
    if (to) { to.__ans = a; S.pick[id] = to; } else { delete S.pick[id]; if (!S.mv[id]) toggleMove(id); }
    if (to && !to.pid) { S.mv[id] = { type: 'jobdoc', pid: '', folder: to.folder, subId: '', subKind: 'coi' }; S.msg[id] = { t: 'Pick the job for it.', bad: 1 }; }
    redraw(); return;
  }
  if ((b = t.closest('[data-gcca-go]'))) { ev.preventDefault(); moveGo(b.getAttribute('data-gcca-go')); return; }
  if ((b = t.closest('[data-gcca-x]'))) { ev.preventDefault(); delete S.mv[b.getAttribute('data-gcca-x')]; redraw(); return; }
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.getAttribute || !t.hasAttribute('data-gcca-k')) return;
  var id = t.getAttribute('data-id'), k = t.getAttribute('data-gcca-k'); if (!S.mv[id]) return;
  S.mv[id][k] = t.value; delete S.msg[id];
  if (k === 'type') redraw();
}, true);

/* styles (house neutral — no navy) */
(function css(){
  if (D.getElementById('gcca-css')) return;
  var st = D.createElement('style'); st.id = 'gcca-css';
  st.textContent = '.gcca{margin:6px 0 2px;font-size:13px;color:#1f2937;overflow-wrap:anywhere;max-width:100%;box-sizing:border-box}'
    + '.gcca *{box-sizing:border-box}.gcca-look{background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:6px 8px}.gcca-chip{font-weight:800;color:#92400e}'
    + '.gcca-why{color:#6b7280;font-size:12px}.gcca-meta{color:#4b5563;font-size:12px;margin-top:5px}.gcca-pv{color:#374151;margin-top:4px;max-height:3.9em;overflow:hidden}'
    + '.gcca-warn{margin-top:5px;color:#b45309;font-size:12.5px}.gcca-ask{margin-top:6px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}'
    + '.gcca-files{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.gcca-f{border:1px solid #a7f3d0;background:#ecfdf5;color:#065f46;border-radius:8px;padding:4px 9px;font:600 12.5px Inter,Arial,sans-serif;cursor:pointer;max-width:100%;text-align:left;overflow-wrap:anywhere}'
    + '.gcca-b{border:1px solid #d1d5db;background:#fff;color:#1f2937;border-radius:8px;padding:6px 11px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;min-height:36px}.gcca-b.on{background:#fef3c7;border-color:#f59e0b}.gcca-b.go{background:#047857;color:#fff;border-color:#047857}.gcca-b[disabled]{opacity:.55}'
    + '.gcca-move{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin-top:7px;padding:9px;border:1px dashed #9ca3af;border-radius:9px;background:#f9fafb}'
    + '.gcca-move label{display:flex;flex-direction:column;gap:3px;font-size:12px;font-weight:700;color:#374151;min-width:0;flex:1 1 200px}.gcca-move select{width:100%;padding:7px 8px;border:1px solid #d1d5db;border-radius:8px;background:#fff;color:#111827;font:13px Inter,Arial,sans-serif}'
    + '.gcca-msg{margin-top:5px;color:#047857}.gcca-msg.bad{color:#b45309}';
  (D.head || D.documentElement).appendChild(st);
})();

W._gcCrmApprRow = rowHtml;
W._gcCrmAppr = { rows: rows, row: rowHtml, ready: ready, lookOf: lookOf, approve: approve, archive: archive, move: toggleMove, state: function(){ return S; } };
try { console.log('[GC] 📥 crm@ e-mails are ✅ Approvals cards (patch CRMATAPPR) — _gcCrmAppr.state()'); } catch (e) {}
})();
