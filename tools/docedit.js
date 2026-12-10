/* __GC_PATCH_DOCEDIT__ — ✏️ EDIT BEFORE SENDING (tools/patch_DOCEDIT.py, owner 12/9: "be able to edit any documents from jobs directly
   before i send to the portals or to customers").
   ONE step, the same everywhere a job paper leaves the CRM by a person's click:
     📄 Documents (phone + desk sheet) → each paper's ✏️ Edit, and ✉️ E-mail / 💬 Text → the list of the files going, each with ✏️ Edit;
     ✉️ the personal e-mail (attach the job's files) → ✏️ Edit next to each file;
     🏠 Customer portal → "What the customer sees" → ✏️ Edit on each file;
     📦 Closeout → ✉️ Send closeout package → the ticked papers, each with ✏️ Edit (when that sheet is in the CRM — it is looked for,
       never required, so either can come first).
   THE EDITOR (a full-screen page — phone and desk):
     · a generated paper (HTML: 📚 Documents, the job's document set, a paper the CRM filled in) or a Word file (.docx, read by the CRM's
       own pinned Word reader) → the page itself, editable in place (letterhead and layout kept): type, bold / italic / underline,
       lists, undo / redo, find & replace. 💾 Save makes the PDF that is sent (the CRM's html2pdf, as for every generated paper).
       A Word file keeps its words, headings, lists, tables and pictures — not Word's exact page layout (said on the page).
     · a PDF (or a photo / scan, made into a one-page PDF): the pages as they look, with 🔤 Text · ✏️ Cover & type (white box + text,
       to replace words) · ⬜ White-out · 📝 Note · ✍️ Sign · 📅 Date, each one moved / sized / removed with a finger or the mouse;
       each page ▲ ▼ moved or 🗑 taken out. Saved with pdf-lib (/vendor). White-out is REAL: a page with white-out is made flat (a
       picture of the page with the box painted in), so the covered words are gone from the file, not just hidden — that needs the
       page picture (pdf.js); without it white-out is refused, never saved half-done.
     · anything else (a spreadsheet, a big plan set, a link) → "⬆ Replace with an edited upload" (the same new-version rules).
   SAVE = a NEW VERSION on the job (projectDocs): the same paper (name, kind, category, who it is for — so every rule that decides who
     may get it, on the phone and on the server, reads it the same way), its own file, "✏️ Edited by <name> · <date>" and a note of
     what changed. The ORIGINAL IS KEPT, archived (editedTo → the new one) — never deleted, never purged; the job's lists show the
     newest version (the original stays on the record and comes back if the new one is deleted). The send / share sheet that was open
     now carries the edited version. NOTHING IS SENT: the person still taps Send (approvals, data-entry mode and the automation pause
     apply exactly as before). Portal: "Show this edited version in the customer's portal" (a tick, off unless the original was there)
     puts it there and takes the old one off (replacedBy — the portals' version rule, docver-core.js); otherwise the portal is untouched.
   NOT EDITABLE: a signed paper (customer, sub or GrayCo signature — it would no longer be what was signed: make a new paper), a
     proposal / invoice / change order that has no PDF yet (edit it in its own editor so its numbers and the paper agree), a Google Doc
     link (edit it in Google Docs), a big plan set. Sub papers keep the server's blocks: an edited sub invoice / W-9 / sub price is
     still a sub paper (netlify/functions/_lib/jobshare.js reads the original's kind for every edited version).
   WHO: staff who send papers — by ROLE (window._gcRP.role()), never by a name: owners / admins / executives, office, PMs / APMs,
     estimators, insurance, mitigation, superintendents, billing. Crew / field techs / subs / viewers: no ✏️.
   No pop-up dialogs, no timers that reach the cloud (one write of the new version, flushed once). Console: _gcDocEdit.state()
   API: window._gcDocEdit = { canEdit(), why(item), open(item | { pid, id }, { pid }), decorateShare(sheet, list, job), current(list),
     currentDocs(records), swapItem(item, rec), state() } */
(function(W){
'use strict';
if (W.__GC_PATCH_DOCEDIT__) return; W.__GC_PATCH_DOCEDIT__ = true;
var D = W.document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC DOCEDIT]', e && e.message || e); } catch (x) {} S.errs.push(s(e && e.message || e).slice(0, 200)); }
function C(){ return W._crm || {}; }
function proj(pid){ pid = s(pid); if (!pid) return null; var p = null; try { if (W._gcAut && W._gcAut.proj) p = W._gcAut.proj(pid); } catch (e) {} return p || arr(C().projects).filter(function(x){ return s(x.id) === pid; })[0] || null; }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function myName(){ var e = myEmail(), u = arr(C().users).filter(function(x){ return e && low(x.email) === e; })[0]; return u ? s(u.name) : (e.split('@')[0] || 'Staff'); }
function role(){ try { return W._gcRP && typeof W._gcRP.role === 'function' ? s(W._gcRP.role()) : ''; } catch (e) { return ''; } }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDay(v){ var t = s(v); if (!/^\d{4}-\d{2}-\d{2}/.test(t)) return ''; var d = new Date(t); if (isNaN(d)) return ''; return MON[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(); }
function todayUS(){ var d = new Date(); return ('0' + (d.getMonth() + 1)).slice(-2) + '/' + ('0' + d.getDate()).slice(-2) + '/' + d.getFullYear(); }
var S = { opens: 0, saves: [], errs: [], last: null, render: null, refused: [], sources: [] };

/* ── who: staff who send papers (by role, never a name) ── */
var CAN = /admin|owner|exec|office|project\s*manager|\bp\.?m\b|\bapm\b|assistant\s*p|estimat|insurance|mitigation|superintendent|\bsuper\b|sales|billing|account|bookkeep|manager|coordinator/i;
var NOT = /crew|labou?rer|helper|technician|\btech\b|driver|\bsub(contractor)?s?\b|viewer|read.?only|intern|apprentice|guest/i;
function canEdit(){
  if (realAdmin()) return true;
  var r = role(); if (!r) return false;
  if (NOT.test(r) && !/admin|owner/i.test(r)) return false;
  return CAN.test(r);
}

/* ── the job's papers (projectDocs) ── */
function idb(k){ try { return Promise.resolve(W.idbGet ? W.idbGet(k) : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return Array.isArray(v) ? v : []; }, function(){ return []; }); } catch (e) { return Promise.resolve([]); } }
function memDocs(){ var a = arr(C().projectDocs), b = arr(W._gcProjectDocs), seen = {}, out = []; a.concat(b).forEach(function(d){ var k = s(d.id); if (k && seen[k]) return; if (k) seen[k] = 1; out.push(d); }); return out; }
function allDocs(){ return idb('projectDocs').then(function(l){ var seen = {}, out = []; arr(l).concat(memDocs()).forEach(function(d){ var k = s(d.id); if (k && seen[k]) return; if (k) seen[k] = 1; out.push(d); }); return out; }); }
function live(d){ return !!d && d.deleted !== true; }
/* the newer edited version of a record ('' = none, or it was deleted) */
function newer(d, docs){ var to = s(d && d.editedTo); if (!to) return null; return arr(docs).filter(function(x){ return s(x.id) === to && live(x); })[0] || null; }
function newest(d, docs){ var seen = {}, cur = d; while (cur && !seen[s(cur.id)]) { seen[s(cur.id)] = 1; var n = newer(cur, docs); if (!n) return cur; cur = n; } return cur; }
/* records list → only the current versions (an archived original whose edit is on the job is left out) */
function currentDocs(list){ var L = arr(list), rep = {}; L.concat(memDocs()).forEach(function(d){ if (live(d) && s(d.editOf) && !blockedEdit(d, L.concat(memDocs()))) rep[s(d.editOf)] = 1; }); return L.filter(function(d){ return !rep['doc:' + s(d.id)] && !blockedEdit(d, L.concat(memDocs())); }); }
function editLine(d){ return d && s(d.editedAt) ? '✏️ Edited by ' + (s(d.editedBy) || 'staff') + ' · ' + fmtDay(d.editedAt) : ''; }
/* UI items (📄 Documents, closeout, the share sheets): the originals an edit on the job replaces are left out; edits say so */
function current(list, pid, more){
  var L = arr(list); if (!L.length) return L;
  var docs = memDocs(), h = {}, seen = {};
  docs.forEach(function(d){ seen[s(d.id)] = 1; });
  /* records the list itself carries, and (from the wrapped lists) the saved copy: the memory list can lag a sync */
  L.map(function(it){ return it && it.d; }).concat(arr(more)).forEach(function(d){ if (d && s(d.id) && !seen[s(d.id)]) { seen[s(d.id)] = 1; docs.push(d); } });
  docs.forEach(function(d){ if (live(d) && s(d.editOf) && !blockedEdit(d, docs) && (!pid || s(d.pid) === s(pid))) h[s(d.editOf)] = d; });
  return L.filter(function(it){ var by = h[s(it.k) + ':' + s(it.id)]; return (!by || s(by.id) === s(it.id)) && !(it.k === 'doc' && blockedEdit(it.d || docs.filter(function(x){ return s(x.id) === s(it.id); })[0], docs)); }).map(function(it){
    var d = it.k === 'doc' ? (it.d && it.d.editedAt ? it.d : docs.filter(function(x){ return s(x.id) === s(it.id) && x.editedAt; })[0]) : null;
    if (d && !it.__gcde) { it.__gcde = true; it.edited = { by: s(d.editedBy), at: s(d.editedAt), note: s(d.editNote) }; it.sub = [editLine(d), s(it.sub)].filter(Boolean).join(' · '); }
    return it;
  });
}
function wrapLists(){
  var F = W._gcFP2;
  if (F && typeof F.papers === 'function' && !F.papers.__gcde) { var o1 = F.papers; F.papers = function(pid){ return Promise.resolve(o1.apply(this, arguments)).then(function(l){ return allDocs().then(function(m){ return current(l, pid, m); }, function(){ return current(l, pid); }); }); }; F.papers.__gcde = true; }
  var M = W._gcJobPapersMore;
  if (typeof M === 'function' && !M.__gcde) { W._gcJobPapersMore = function(p, have){ var pid = typeof p === 'object' ? s(p && p.id) : s(p); return Promise.resolve(M.apply(this, arguments)).then(function(l){ return allDocs().then(function(m){ return current(l, pid, m); }, function(){ return current(l, pid); }); }); }; W._gcJobPapersMore.__gcde = true; }
}

/* ── patch DOCEDIT2 (owner 12/9): estimates, invoices, change orders and pay apps are never edited here — not even their PDF on the
   job. Their numbers live in their own editors; the button opens that editor instead. netlify/functions/_lib/moneypaper.js has the
   same core (the server refuses to send or show a hand-edited copy). ── */
/* MONEYPAPER-CORE ▼ (the same text in tools/docedit.js) */
var MP_WORD = function(re){ return new RegExp('(^|[^a-z0-9])(' + re + ')(?=[^a-z0-9]|$)', 'i'); };
var MP_KINDS = [
  { k: 'payapp', label: 'pay app', ids: ['payAppId', 'payappId', 'drawId', 'g702Id'], kind: /^(pay[ _-]?apps?|pay[ _-]?application|draws?|g70[23]|aia)$/i, name: MP_WORD('pay[\\s_-]*app(lication)?s?|(aia[\\s_-]*)?g70[23]') },
  { k: 'co', label: 'change order', ids: ['coId', 'changeOrderId'], kind: /^(co|cos|change[ _-]?orders?)$/i, name: MP_WORD('change[\\s_-]*orders?|co[\\s_]*(#|no\\.?)?[\\s_-]*\\d+') },
  { k: 'inv', label: 'invoice', ids: ['invoiceId', 'invId'], kind: /^(inv|invs|invoices?|invoicepdf|invoice[ _-]?pdf|bill|billing)$/i, name: MP_WORD('invoices?|inv[\\s_]*(#|no\\.?)[\\s_-]*\\d+') },
  { k: 'est', label: 'estimate', ids: ['estimateId', 'estId', 'proposalId'], kind: /^(est|ests|estimates?|proposals?|estimate[ _-]?builder|est[ _-]?pdf|estin)$/i, name: MP_WORD('estimates?|proposals?') }
];
var MP_FIELDS = ['kind', 'docKind', 'type', 'docType', 'source', 'src', 'from', 'gen', 'generator', 'madeBy', 'madeFrom', 'cat', 'category', 'portalSection'];
var MP_NAMES = ['name', 'fileName', 'title', 'editOfName', 'originalName'];
/* a job paper (a projectDocs record, or a list item { k, id, t, d }) → { k: 'est'|'inv'|'co'|'payapp', label, id } or null */
function moneyPaper(x){
  if (!x || typeof x !== 'object') return null;
  var str = function(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); };
  var d = x.d && typeof x.d === 'object' ? x.d : x, i, j, m;
  if (x.d || x.k) { for (i = 0; i < MP_KINDS.length; i++) if (MP_KINDS[i].k === str(x.k)) return { k: MP_KINDS[i].k, label: MP_KINDS[i].label, id: str(x.id) }; }
  for (i = 0; i < MP_KINDS.length; i++) { m = MP_KINDS[i];
    for (j = 0; j < m.ids.length; j++) if (str(d[m.ids[j]])) return { k: m.k, label: m.label, id: str(d[m.ids[j]]) }; }
  for (i = 0; i < MP_KINDS.length; i++) { m = MP_KINDS[i];
    for (j = 0; j < MP_FIELDS.length; j++) if (m.kind.test(str(d[MP_FIELDS[j]]))) return { k: m.k, label: m.label, id: '' }; }
  var names = MP_NAMES.map(function(f){ return str(d[f]); }).concat([str(x.t), str(x.name)]).filter(Boolean).join(' | ');
  for (i = 0; i < MP_KINDS.length; i++) { m = MP_KINDS[i]; if (m.name.test(names)) return { k: m.k, label: m.label, id: '' }; }
  return null;
}
/* an edited copy (✏️ Edit before sending) of one of those papers — never valid; with the job's records, along the whole chain of edits */
function blockedEdit(d, list){
  var seen = {}, cur = d, L = Array.isArray(list) ? list : [];
  if (!d || typeof d !== 'object' || !String(d.editOf || '').trim()) return false;
  while (cur && typeof cur === 'object' && !seen[String(cur.id)]) { seen[String(cur.id)] = 1; if (moneyPaper(cur)) return true;
    var eo = String(cur.editOf || '').trim(); if (!eo) return false; cur = L.filter(function(x){ return x && 'doc:' + String(x.id) === eo; })[0]; }
  return false;
}
/* MONEYPAPER-CORE ▲ */
function moneyOf(it){
  it = it || {}; var m = moneyPaper(it); if (m) return m;
  var rec = it.d && it.d.id ? it.d : (it.k === 'doc' || (!it.k && it.id)) ? memDocs().filter(function(x){ return s(x.id) === s(it.id); })[0] : null;
  var seen = {};
  while (rec && !seen[s(rec.id)]) { seen[s(rec.id)] = 1; m = moneyPaper(rec); if (m) { if (!m.id && m.k === 'est') m.id = s(rec.estimateId || rec.estId); return m; }
    var eo = s(rec.editOf); if (!/^doc:/.test(eo)) break; rec = memDocs().filter(function(x){ return 'doc:' + s(x.id) === eo; })[0]; }
  return null;
}
var SRC_BTN = { est: '📐 Open the estimate', inv: '🧾 Open the invoice', co: '△ Open the change order', payapp: '🏗 Open the pay apps' };
function moneyWhy(m){ return 'Change this in the ' + m.label + ' itself — its PDF is not edited here (the numbers live in the ' + m.label + ').'; }
function srcBtn(m, pid, style){ return '<button type="button" class="gcde-eb" data-gcde-src="' + esc(m.k) + '" data-gcde-sid="' + esc(m.id || '') + '" data-gcde-pid="' + esc(pid || '') + '"' + (style ? ' style="' + style + '"' : '') + '>' + SRC_BTN[m.k] + '</button>'; }
/* the buttons a paper row gets: ✏️ Edit, or (estimate / invoice / change order / pay app) the way to its own editor, or nothing */
function rowBtn(it, attr, style, pid){
  if (!canEdit()) return '';
  var m = moneyOf(it); if (m) { var rec = srcOf(it, pid || ''); return '<small class="gcde-mp" style="' + (style || '') + ';display:block;color:#4b5563;font-size:12.5px">' + esc(moneyWhy(m)) + '</small>' + srcBtn(m, rec.pid, style); }
  return why(it) ? '' : '<button type="button" ' + attr + (style ? ' style="' + style + '"' : '') + '>✏️ Edit' + (/data-gcde-fs/.test(attr) ? ' before sending' : '') + '</button>';
}
/* opens the paper's own editor: the estimate in the builder, the invoices / change orders tab, the job's pay apps */
function openSource(k, id, pid, from){
  S.sources.push({ k: k, id: id, pid: pid });
  try { if (pid) W._gcCurrentJob = pid; } catch (e) {}
  try { var el = from; var top = null; while (el && el !== D.body) { if (el.id === 'gc-de' || (W.getComputedStyle && W.getComputedStyle(el).position === 'fixed')) top = el; el = el.parentElement; } if (top) top.remove(); } catch (e) {}
  try {
    if (k === 'est' && id && typeof W._gcOpenEstimateInBuilder === 'function') { W._gcOpenEstimateInBuilder(id); return 'builder'; }
    if (k === 'payapp' && pid && typeof W._gcGoToTaskJob === 'function') { W._gcGoToTaskJob(pid); toast('Pay apps: on the job → 🧰 Job tools → 🏗 Pay apps.'); return 'job'; }
    var v = { est: 'estimates', inv: 'invoices', co: 'changeorders', payapp: 'invoices' }[k];
    if (v && typeof W._setView === 'function') { W._setView(v); return v; }
  } catch (e) { warn(e); }
  toast('Open it from its own tab and change it there.'); return '';
}

/* ── one paper: what it is, and whether it can be edited ── */
function srcOf(it, pid){
  it = it || {};
  var rec = it.k === 'doc' ? (it.d && it.d.id ? it.d : memDocs().filter(function(x){ return s(x.id) === s(it.id); })[0] || null) : (it.pid && it.id && !it.k ? it : null);
  if (!it.k && rec) it = { k: 'doc', id: s(rec.id), d: rec };
  var d = it.d || rec || {};
  var name = s(it.name) || s(d.name || d.fileName || d.title) || s(it.t).replace(/^[^\w(]+/, '') || 'Document';
  return { key: s(it.k) + ':' + s(it.id), k: s(it.k), id: s(it.id), pid: s(pid || d.pid || it.pid), rec: it.k === 'doc' ? rec || (d.id ? d : null) : null, item: it, name: name,
    ref: s(it.ref || d.ref || d.fileRef), data: /^data:/.test(s(d.data)) ? s(d.data) : /^data:/.test(s(d.dataUrl)) ? s(d.dataUrl) : '', type: s(d.type || d.mime || d.fileType), cat: s(d.cat || d.category) };
}
function kindOf(src){
  var d = src.rec || {}, t = low(src.type), n = low(src.name), r = low(src.ref), da = src.data.slice(0, 40).toLowerCase();
  if (src.k === 'paper') return 'html';
  if (s(d.editHtml)) return 'html';
  if (/html/.test(t) || /\.html?$/.test(n) || /^data:text\/html/.test(da) || /\.html?$/.test(r)) return 'html';
  if (/pdf/.test(t) || /\.pdf$/.test(n) || /\.pdf$/.test(r) || /^data:application\/pdf/.test(da)) return 'pdf';
  if (/wordprocessingml|msword/.test(t) || /\.docx$/.test(n) || /\.docx$/.test(r)) return 'docx';
  if (/^image\/(png|jpe?g)/.test(t) || /\.(png|jpe?g)$/.test(n) || /\.(png|jpe?g)$/.test(r) || /^data:image\/(png|jpe?g)/.test(da)) return 'image';
  return 'other';
}
function signedNow(src){
  var d = src.rec, it = src.item || {};
  if (it.k === 'est' && /sign|accept|won|contract|approv/i.test(s(it.sub))) return true;
  if (it.k === 'co' && /approv|sign|accept/i.test(s(it.sub))) return true;
  if (!d) return false;
  if (s(d.source) === 'portal-signature' || s(d.signRequestId)) return true;
  try { if (W.GCDocVer && W.GCDocVer.signOf) return !!W.GCDocVer.signOf(d, []).signed; } catch (e) {}
  return !!(d.signedAt || d.customerSignedAt || d.subSignedAt || d.gcSignedAt || d.countersignedAt);
}
/* why this one cannot be edited here ('' = it can) */
function why(it){
  if (!canEdit()) return 'Editing papers is for the staff who send them.';
  it = it || {};
  if (it.k === 'plan' || it.big) return 'A big plan set — download it, change it on the computer, and add the new set.';
  if (it.k === 'sign') return 'A signature request — edit the paper it was made from, then send a new request.';
  if (it.k === 'link' || (it.url && !it.ref && !(it.d && (it.d.data || it.d.ref)))) return 'A link (Google Doc) — edit it where it lives.';
  var mp = moneyOf(it); if (mp) return moneyWhy(mp);   /* patch DOCEDIT2 */
  var src = srcOf(it, '');
  if (signedNow(src)) return 'Signed — it can\'t be changed (it would no longer be what was signed). Make a new paper and send that.';
  if (it.k === 'paper') return W._gcDocLib && W._gcDocLib.render ? '' : 'The paper maker is still loading — try again in a moment.';
  if (!src.ref && !src.data && !(src.rec && s(src.rec.editHtml))) return it.k === 'est' || it.k === 'inv' || it.k === 'co' ? 'No PDF yet — change it in its own editor (so the numbers and the paper agree), then edit its PDF here.' : 'No stored file to edit.';
  return '';
}

/* ── storing: the file, then the new record, then the original's link to it ── */
function b64(t){ try { return W.btoa(unescape(encodeURIComponent(t))); } catch (e) { return ''; } }
function storeFile(blob, name, pid){
  if (typeof W._gcStoreFile !== 'function') return Promise.reject(new Error('The file store is not ready — reload and try again.'));
  var file; try { file = new W.File([blob], name, { type: blob.type || 'application/pdf' }); } catch (e) { file = blob; }
  return Promise.resolve(W._gcStoreFile(file, { kind: 'doc', pid: pid, name: name })).then(function(m){ if (!m || !m.ref) throw new Error('The file was not stored — check the signal and try again.'); return m; });
}
function writeDocs(fn){
  return idb('projectDocs').then(function(all){
    if (!all.length) all = memDocs().slice();
    var next = fn(all.slice()); if (!next) return false;
    try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ return Array.isArray(prev) ? fn(prev.slice()) || prev : next; }); } catch (e) {}
    try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
    /* 💾 Save is an explicit save: the new version goes to the cloud now, through the CRM's own upload (its tombstone strip and
       data-loss guard), not the queue that waits while anyone types or taps — a Send right after must find it on the job (the
       server reads the cloud). Bounded: a slow line never holds the editor; the queue still sends it later. */
    var up = null;
    try { if (typeof W._supaUpsertNow === 'function' && !(W.__gcFG && typeof W.__gcFG.isHeld === 'function' && W.__gcFG.isHeld('projectDocs'))) up = W._supaUpsertNow('projectDocs', next); } catch (e) { up = null; }
    try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {}
    S.push = { at: nowIso(), now: !!up };
    return Promise.resolve(W.idbSet ? W.idbSet('projectDocs', next) : null).then(null, function(){}).then(function(){
      if (!up || typeof up.then !== 'function') return true;
      return Promise.race([Promise.resolve(up).then(function(){ S.push.done = nowIso(); return true; }, function(){ return true; }), new Promise(function(r){ later(function(){ r(true); }, 8000); })]);
    });
  });
}
/* the new version and the original's link to it in ONE write (stamped, so the CRM's merge keeps both) */
function addDoc(rec, origId, fn){ return writeDocs(function(l){ if (l.some(function(d){ return d && d.id === rec.id; })) return null; return l.map(function(d){ if (!d || !origId || s(d.id) !== s(origId)) return d; var q = Object.assign({}, d); fn(q); q.updatedAt = q.savedAt = rec.updatedAt; return q; }).concat([rec]); }); }
/* what the new version carries over: everything that says what the paper is and who it is for — never the file, the signatures,
   the portal state or the version links */
var NO_CARRY = /^(id|ref|data|dataUrl|fileRef|url|hash|size|type|mime|fileType|uploaded|uploadedAt|savedAt|updatedAt|createdAt|by|name|fileName|portalShare|portalLive|portalLiveAt|portalLiveBy|portalPostedAt|replacedBy|replacedAt|replacedByWho|editedTo|editedToAt|editedToBy|editHtml|signed|signedAt|signedBy|customerSignedAt|custSignedAt|clientSignedAt|customerSigned|subSignedAt|subSigned|gcSignedAt|countersignedAt|counterSignedAt|graycoSignedAt|gcSigned|esign|executedAt|signRequestId|status|statusAt|needsReview|oversize|confirmed|deleted|archived|shareLog|estimateId|sentPdf|__gc\w*)$/;
function carry(d){ var o = {}; Object.keys(d || {}).forEach(function(k){ if (!NO_CARRY.test(k)) o[k] = d[k]; }); return o; }
function stem(n){ return s(n).replace(/\.(pdf|html?|docx?|png|jpe?g|xlsx?|csv|txt)$/i, '') || 'Document'; }
function saveVersion(ctx, blob, o){
  var src = ctx.src, pid = src.pid, now = nowIso();
  var mp0 = moneyOf(src.item || {}) || moneyPaper(src.rec || {}) || moneyPaper({ name: src.name });   /* patch DOCEDIT2: never a version of a money paper */
  if (mp0) return Promise.reject(new Error(moneyWhy(mp0)));
  var name = o.name || (stem(src.name) + '.pdf');
  if (src.k === 'paper') { var pj = proj(pid); if (pj && pj.name && name.indexOf(s(pj.name)) < 0) name = stem(name) + ' — ' + s(pj.name).replace(/[\\/:*?"<>|]+/g, '-') + '.pdf'; }
  return storeFile(blob, name, pid).then(function(meta){
    var prev = src.rec || {}, base = carry(prev);
    if (!src.rec) { base.cat = src.cat || (src.item && src.item.g === 'money' ? 'Invoices' : ''); base.editOfKind = src.k; if (src.item && src.item.d) ['subName', 'subId', 'subInvId', 'trade', 'labels', 'tag', 'category', 'kind', 'source', 'audience', 'subFacing', 'coId', 'changeOrderId', 'coNum'].forEach(function(k){ if (src.item.d[k] != null && base[k] == null) base[k] = src.item.d[k]; }); }
    var rec = Object.assign(base, {
      id: 'de_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pid: pid, name: name, type: blob.type || 'application/pdf', size: meta.size || blob.size || 0,
      ref: meta.ref, hash: meta.hash || '', uploaded: now.slice(0, 10), uploadedAt: now, savedAt: now, updatedAt: now, by: myName(),
      editOf: src.key, editOfName: src.name, editRoot: s(prev.editRoot) || src.key, editVersion: (+prev.editVersion || 1) + 1,
      editedBy: myName(), editedByEmail: myEmail(), editedAt: now, editKind: o.kind, editNote: s(o.note).slice(0, 400),
      portalShare: !!o.portal
    });
    if (o.portal) { rec.portalLive = true; rec.portalLiveAt = now; rec.portalLiveBy = myName(); }
    if (o.html && o.html.length < 1500000) rec.editHtml = 'data:text/html;base64,' + b64(o.html);
    if (!s(rec.cat) && src.k === 'paper') rec.cat = 'Other';
    if (src.k === 'paper') rec.fromTemplate = src.id;
    return addDoc(rec, src.rec ? src.rec.id : '', function(q){ q.editedTo = rec.id; q.editedToAt = now; q.editedToBy = myName(); if (o.portal) { q.replacedBy = rec.id; q.replacedAt = now; q.portalShare = false; q.portalLive = false; } }).then(function(){
      try { if (typeof W._gcFlushSyncNow === 'function') W._gcFlushSyncNow(); } catch (e) {}
      if (o.portal) { try { if (W._gcPortal && W._gcPortal.notify) W._gcPortal.notify(pid); } catch (e) {} }   /* the portal's own "new papers" note — it waits on ✅ Approvals as before */
      S.saves.push({ id: rec.id, of: src.key, kind: o.kind, portal: !!o.portal, at: now, pages: o.pages || 0 });
      return rec;
    });
  });
}
/* a send / share sheet's item now points at the edited version (in place: the sheet's own list reads the same object) */
function swapItem(it, rec){
  if (!it || !rec) return it;
  var old = { k: it.k, id: it.id, name: it.name };
  Object.assign(it, { k: 'doc', id: s(rec.id), ref: s(rec.ref), name: s(rec.name), t: s(rec.name), d: rec, data: '', url: '', file: true, att: true, edited: { by: s(rec.editedBy), at: s(rec.editedAt), note: s(rec.editNote) }, was: old });
  if (it.d) it.d = rec;
  if (rec.portalShare) it.shown = true;
  return it;
}

/* ── libraries: pinned CDN files (the SUPPLY patch checks them), pdf-lib from /vendor first ── */
function loadScript(urls){
  urls = [].concat(urls);
  return new Promise(function(res, rej){
    var i = 0; (function next(){ if (i >= urls.length) return rej(new Error('could not load')); var sc = D.createElement('script'); sc.src = urls[i++]; sc.onload = function(){ res(); }; sc.onerror = function(){ sc.remove(); next(); }; D.head.appendChild(sc); })();
  });
}
function pdfLib(){ if (W.PDFLib) return Promise.resolve(W.PDFLib); return loadScript(['/vendor/pdf-lib-1.17.1.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js']).then(function(){ if (!W.PDFLib) throw new Error('The PDF maker did not load'); return W.PDFLib; }); }
var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
function pdfJs(){
  if (W.pdfjsLib && !W.pdfjsLib.__gcLocal && typeof W.pdfjsLib.version === 'string') { try { if (!W.pdfjsLib.GlobalWorkerOptions.workerSrc) W.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; } catch (e) {} return Promise.resolve(W.pdfjsLib); }
  /* the CRM's own text-only stand-in (window.pdfjsLib.__gcLocal) cannot draw pages: the real pdf.js is loaded (it then wins everywhere) */
  return loadScript(PDFJS + 'pdf.min.js').then(function(){ if (!W.pdfjsLib || W.pdfjsLib.__gcLocal || typeof W.pdfjsLib.getDocument !== 'function') throw new Error('no pdf.js'); W.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; return W.pdfjsLib; });
}
function h2p(){ if (W.html2pdf) return Promise.resolve(W.html2pdf); return loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js').then(function(){ if (!W.html2pdf) throw new Error('The PDF maker did not load — check the signal.'); return W.html2pdf; }); }
function mammoth(){ if (typeof W.__gcMammoth === 'function') return W.__gcMammoth(); if (W.mammoth) return Promise.resolve(W.mammoth); return loadScript('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js').then(function(){ if (!W.mammoth) throw new Error('The Word reader did not load'); return W.mammoth; }); }
function htmlToPdf(h, name){
  return h2p().then(function(lib){
    var holder = D.createElement('div'); holder.className = 'gcde-pdfh'; holder.style.cssText = 'position:fixed;left:-99999px;top:0;width:816px;background:#fff';
    holder.innerHTML = W._gcPdfHolderHtml ? W._gcPdfHolderHtml(h, '.gcde-pdfh') : h; D.body.appendChild(holder);
    S.render = { text: s(holder.textContent).replace(/\s+/g, ' ').slice(0, 4000), at: nowIso(), name: name };
    var opt = { margin: 0, filename: name, image: { type: 'jpeg', quality: 0.95 }, html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' }, jsPDF: { unit: 'pt', format: 'letter', orientation: 'portrait' }, pagebreak: { mode: ['css', 'legacy'] } };
    return Promise.resolve(lib().set(opt).from(holder).toPdf().get('pdf')).then(function(pdf){ try { holder.remove(); } catch (e) {} return pdf.output('blob'); }, function(e){ try { holder.remove(); } catch (x) {} throw e; });
  }).then(function(b){ return b.type === 'application/pdf' ? b : new Blob([b], { type: 'application/pdf' }); });
}
function getBlob(src){
  if (src.ref && typeof W._gcFileBlob === 'function') return Promise.resolve(W._gcFileBlob(src.ref)).then(function(b){ if (!b) throw new Error('no file'); return b; });
  if (src.data) return W.fetch(src.data).then(function(r){ return r.blob(); });
  return Promise.reject(new Error('No stored file to open.'));
}
function getHtml(src){
  if (src.rec && /^data:text\/html/.test(s(src.rec.editHtml))) return W.fetch(src.rec.editHtml).then(function(r){ return r.text(); });
  if (src.k === 'paper') return Promise.resolve(W._gcDocLib.render(src.id, src.pid)).then(function(r){ var h = r && (r.page || r.body); if (!h) throw new Error('Could not fill this paper for the job.'); return h; });
  return getBlob(src).then(function(b){ return b.text(); });
}

/* ═════ the page ═════ */
function css(){
  if (D.getElementById('gcde-css')) return;
  var st = D.createElement('style'); st.id = 'gcde-css';
  st.textContent = [
    '#gc-de{position:fixed;inset:0;z-index:2147483350;background:#f3f4f6;display:flex;flex-direction:column;font:15px Inter,-apple-system,Arial,sans-serif;color:#111827}',
    '#gc-de *{box-sizing:border-box}',
    '#gc-de .gcde-top{display:flex;align-items:center;gap:8px;padding:calc(8px + env(safe-area-inset-top,0px)) 10px 8px;background:#fff;border-bottom:1px solid #e5e7eb}',
    '#gc-de .gcde-t{flex:1;min-width:0}#gc-de .gcde-t b{display:block;font-size:16px}#gc-de .gcde-t small{display:block;color:#4b5563;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#gc-de button,#gc-de label.gcde-up{min-height:44px;border:1px solid #d1d5db;background:#fff;color:#111827;border-radius:10px;padding:0 12px;font:700 14px Inter,Arial,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:4px;white-space:nowrap}',
    '#gc-de button.pri{background:#0f766e;border-color:#0f766e;color:#fff}#gc-de button.on{background:#ccfbf1;border-color:#0f766e;color:#134e4a}#gc-de button:disabled{opacity:.5;cursor:default}',
    '#gc-de .gcde-tools{display:flex;gap:6px;padding:8px 10px;background:#fff;border-bottom:1px solid #e5e7eb;overflow-x:auto;-webkit-overflow-scrolling:touch;flex-wrap:nowrap}',
    '#gc-de .gcde-tools > *{flex:0 0 auto}',
    '#gc-de .gcde-tools .sep{width:1px;background:#e5e7eb;margin:0 2px;flex:0 0 1px}',
    '#gc-de .gcde-find{display:flex;gap:6px;padding:6px 10px;background:#fff;border-bottom:1px solid #e5e7eb;flex-wrap:wrap}#gc-de .gcde-find input{flex:1;min-width:120px;min-height:40px;border:1px solid #d1d5db;border-radius:8px;padding:0 8px;font:16px Inter,Arial,sans-serif}',
    '#gc-de .gcde-body{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:10px}',
    '#gc-de .gcde-info{max-width:860px;margin:0 auto 8px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px;font-size:13px;color:#374151}',
    '#gc-de .gcde-info.warn{border-color:#f59e0b;background:#fffbeb;color:#78350f}',
    '#gc-de iframe.gcde-ifr{display:block;width:100%;max-width:860px;margin:0 auto;border:1px solid #d1d5db;border-radius:6px;background:#fff;min-height:70vh}',
    '#gc-de .gcde-foot{background:#fff;border-top:1px solid #e5e7eb;padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:6px}',
    '#gc-de .gcde-foot input[type=text]{width:100%;min-height:42px;border:1px solid #d1d5db;border-radius:8px;padding:0 10px;font:16px Inter,Arial,sans-serif}',
    '#gc-de .gcde-foot label.ck{display:flex;gap:8px;align-items:flex-start;font-size:13.5px}#gc-de .gcde-foot label.ck input{width:22px;height:22px;flex:0 0 22px;accent-color:#0f766e;-webkit-appearance:checkbox;appearance:auto;opacity:1;position:static;display:inline-block;visibility:visible;margin:0}',
    '#gc-de .gcde-st{font-size:13.5px;min-height:18px;color:#374151}#gc-de .gcde-st.bad{color:#b91c1c;font-weight:700}#gc-de .gcde-st.ok{color:#15803d;font-weight:700}',
    '#gc-de .gcde-pgw{max-width:860px;margin:0 auto 14px}',
    '#gc-de .gcde-pgh{display:flex;align-items:center;gap:6px;margin:0 0 4px;font-size:13px;color:#374151}#gc-de .gcde-pgh b{flex:1}#gc-de .gcde-pgh button{min-height:36px;padding:0 10px}',
    '#gc-de .gcde-pg{position:relative;background:#fff;border:1px solid #d1d5db;box-shadow:0 1px 3px rgba(0,0,0,.12);overflow:hidden;touch-action:pan-y;user-select:none;-webkit-user-select:none}',
    '#gc-de .gcde-pg > canvas,#gc-de .gcde-pg > img.bg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}',
    '#gc-de .gcde-pg .nopv{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#9ca3af;font-size:13px;text-align:center;padding:20px;pointer-events:none}',
    '#gc-de .gcde-pgw.del .gcde-pg{opacity:.35}#gc-de .gcde-pgw.del .gcde-pgh b::after{content:" — taken out";color:#b91c1c}',
    '#gc-de.tool .gcde-pg{cursor:crosshair}',
    '#gc-de .gcde-it{position:absolute;border:1px dashed #0f766e;min-width:16px;min-height:12px}',
    '#gc-de .gcde-it .tx{width:100%;height:100%;outline:none;line-height:1.2;padding:0 2px;font-family:Helvetica,Arial,sans-serif;color:#000;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text;cursor:text}',
    '#gc-de .gcde-it.white{background:#fff;border-color:#b91c1c}#gc-de .gcde-it.cover{background:#fff}#gc-de .gcde-it.note{background:#fef3c7;border:1px solid #d97706}',
    '#gc-de .gcde-it img{width:100%;height:100%;object-fit:contain;pointer-events:none}',
    '#gc-de .gcde-it .h{position:absolute;width:26px;height:26px;border-radius:50%;background:#0f766e;color:#fff;border:2px solid #fff;font:700 13px Arial;display:flex;align-items:center;justify-content:center;touch-action:none;cursor:move;padding:0;min-height:0}',
    '#gc-de .gcde-it .h.mv{left:-13px;top:-13px}#gc-de .gcde-it .h.rm{right:-13px;top:-13px;background:#b91c1c;cursor:pointer}#gc-de .gcde-it .h.rz{right:-13px;bottom:-13px;cursor:nwse-resize}',
    '#gc-de .gcde-sig{position:absolute;inset:0;background:rgba(17,24,39,.45);display:flex;align-items:center;justify-content:center;padding:12px;z-index:5}',
    '#gc-de .gcde-sig > div{background:#fff;border-radius:12px;padding:12px;width:100%;max-width:640px}#gc-de .gcde-sig canvas{width:100%;height:200px;border:1px solid #9ca3af;border-radius:8px;touch-action:none;background:#fff}',
    '#gc-de .gcde-sig .r{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}',
    '.gcde-list{border:1px solid #e5e7eb;border-radius:10px;padding:6px 8px;margin:6px 0;background:#f9fafb;font:13.5px Inter,Arial,sans-serif;color:#111827}',
    '.gcde-list .r{display:flex;align-items:center;gap:8px;padding:4px 0}.gcde-list .r + .r{border-top:1px solid #e5e7eb}.gcde-list .n{flex:1;min-width:0;overflow-wrap:anywhere}.gcde-list .n small{display:block;color:#4b5563}',
    '.gcde-list button,.gcde-eb{min-height:38px;border:1px solid #0f766e;background:#fff;color:#0f766e;border-radius:9px;padding:0 10px;font:700 13.5px Inter,Arial,sans-serif;cursor:pointer;white-space:nowrap}',
    '.gcde-list .no{color:#6b7280;font-size:12px;max-width:50%}',
    '@media (max-width:600px){#gc-de .gcde-top button{padding:0 9px}#gc-de .gcde-t b{font-size:15px}}'
  ].join('\n');
  D.head.appendChild(st);
}
function shell(src, kind){
  var old = D.getElementById('gc-de'); if (old) old.remove();
  css();
  var p = proj(src.pid) || {};
  var o = D.createElement('div'); o.id = 'gc-de'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Edit before sending — ' + src.name);   /* PHONEUI: its own full-screen page (‹ Back, its own scroll) */
  var portalWas = !!(src.rec && (src.rec.portalShare === true));
  o.innerHTML = '<div class="gcde-top"><button type="button" data-de="x">‹ Back</button><div class="gcde-t"><b>✏️ Edit before sending</b><small>' + esc(src.name) + (p.name ? ' · ' + esc(p.name) : '') + '</small></div><button type="button" class="pri" data-de="save">💾 Save</button></div>' +
    '<div class="gcde-tools" data-de-tools></div><div data-de-find></div><div class="gcde-body" data-de-body><div class="gcde-info">Opening the paper…</div></div>' +
    '<div class="gcde-foot"><input type="text" data-de-f="note" maxlength="400" placeholder="What changed? (optional — kept with the version)" aria-label="What changed">' +
    (src.pid ? '<label class="ck"><input type="checkbox" data-de-f="portal"' + (portalWas ? ' checked' : '') + '><span><b>Show this edited version in the customer\'s portal</b> — ' + (portalWas ? 'the old one is there now and comes off.' : 'it is not there now.') + ' Untick to keep the portal as it is.</span></label>' : '') +
    '<div class="gcde-st" data-de-st role="status">Nothing is sent from here — 💾 Save makes a new version on the job (the original is kept), then you send it.</div></div>';
  D.body.appendChild(o);
  return o;
}
function stat(o, m, cls){ var e = o.querySelector('[data-de-st]'); if (!e) return; e.textContent = m; e.className = 'gcde-st' + (cls ? ' ' + cls : ''); }
function infoHtml(src, kind){
  var d = src.rec || {}, h = '';
  if (s(d.editedAt)) h += editLine(d) + (s(d.editNote) ? ' — “' + esc(d.editNote) + '”' : '') + '. ';
  h += 'The original is kept on the job (archived, never deleted). ';
  if (kind === 'docx') h += '<br><b>Word file:</b> its words, headings, lists, tables and pictures are here; Word\'s exact page layout (headers / footers, columns, text boxes) is not. If that layout matters, change it in Word and use ⬆ Replace with an edited upload.';
  if (kind === 'image') h += 'A photo / scan becomes a one-page PDF with your changes on it.';
  if (src.k === 'est' || src.k === 'inv' || src.k === 'co') h += '<br><b>This changes the paper only</b> — the amounts saved in the CRM stay as they are; change numbers in its own editor.';
  return '<div class="gcde-info' + (src.k === 'est' || src.k === 'inv' || src.k === 'co' || kind === 'docx' ? ' warn' : '') + '">' + h + '</div>';
}
function uploadBtn(){ return '<label class="gcde-up" title="Replace with a file you changed elsewhere">⬆ Replace with an edited upload<input type="file" data-de-up hidden accept=".pdf,.png,.jpg,.jpeg,.docx,.doc,.xlsx,.xls,.csv,.txt,application/pdf,image/*"></label>'; }

/* ── the HTML page editor (generated papers, Word files) ── */
function cleanHtml(h){
  h = String(h || '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/javascript:/gi, '');
  if (!/<html[\s>]/i.test(h)) h = '<!doctype html><html><head><meta charset="utf-8"></head><body>' + h + '</body></html>';
  return h;
}
var ED_CSS = '<style id="gcde-ed-style">html{background:#fff}body{max-width:816px;margin:0 auto!important;min-height:60vh;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}*:focus{outline:none}</style>';
function htmlEditor(o, ctx, html, kind){
  var tools = o.querySelector('[data-de-tools]'), body = o.querySelector('[data-de-body]'), find = o.querySelector('[data-de-find]');
  var B = function(c, l, t){ return '<button type="button" data-de-cmd="' + c + '" title="' + esc(t) + '" aria-label="' + esc(t) + '">' + l + '</button>'; };
  tools.innerHTML = B('bold', '<b>B</b>', 'Bold') + B('italic', '<i>I</i>', 'Italic') + B('underline', '<u>U</u>', 'Underline') + B('insertUnorderedList', '• List', 'Bullet list') + B('insertOrderedList', '1. List', 'Numbered list') +
    '<span class="sep"></span>' + B('undo', '↶', 'Undo') + B('redo', '↷', 'Redo') + '<span class="sep"></span><button type="button" data-de="find">🔎 Find &amp; replace</button>' + uploadBtn();
  body.innerHTML = infoHtml(ctx.src, kind);
  var ifr = D.createElement('iframe'); ifr.className = 'gcde-ifr'; ifr.title = 'The paper — tap the text to change it'; ifr.setAttribute('sandbox', 'allow-same-origin');
  var h = cleanHtml(html); h = /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, function(m){ return m + ED_CSS; }) : h.replace(/<html[^>]*>/i, function(m){ return m + '<head>' + ED_CSS + '</head>'; });
  ifr.srcdoc = h; body.appendChild(ifr);
  var doc = null, fit = function(){ try { ifr.style.height = Math.max(D.documentElement.clientHeight * 0.7, doc.documentElement.scrollHeight + 24) + 'px'; } catch (e) {} };
  ctx.ready = new Promise(function(res){ ifr.addEventListener('load', function(){
    doc = ifr.contentDocument; try { doc.designMode = 'on'; } catch (e) {}
    try { doc.body.setAttribute('spellcheck', 'true'); } catch (e) {}
    doc.addEventListener('input', function(){ ctx.dirty = true; fit(); });
    fit(); later(fit, 400); res(doc);
  }); });
  W.addEventListener('resize', fit);
  tools.addEventListener('mousedown', function(e){ if (e.target.closest('[data-de-cmd]')) e.preventDefault(); });
  tools.addEventListener('click', function(e){
    var b = e.target.closest('[data-de-cmd]'); if (!b || !doc) return;
    try { doc.execCommand(b.getAttribute('data-de-cmd'), false, null); ctx.dirty = true; fit(); } catch (x) {}
  });
  o.addEventListener('click', function(e){
    var b = e.target.closest('[data-de="find"]'); if (!b) return;
    if (find.innerHTML) { find.innerHTML = ''; find.className = ''; return; }
    find.className = 'gcde-find';
    find.innerHTML = '<input data-de-f="find" placeholder="Find" aria-label="Find"><input data-de-f="with" placeholder="Replace with" aria-label="Replace with"><button type="button" data-de="repl">Replace all</button>';
    find.querySelector('[data-de="repl"]').onclick = function(){ var n = replaceAll(doc, find.querySelector('[data-de-f="find"]').value, find.querySelector('[data-de-f="with"]').value); if (n) ctx.dirty = true; stat(o, n ? '✓ Replaced ' + n + ' time' + (n === 1 ? '' : 's') + '.' : 'Not found.', n ? 'ok' : 'bad'); fit(); };
  });
  ctx.getHtml = function(){
    if (!doc) return '';
    var root = doc.documentElement.cloneNode(true), st = root.querySelector('#gcde-ed-style'); if (st) st.remove();
    Array.prototype.forEach.call(root.querySelectorAll('[contenteditable]'), function(e){ e.removeAttribute('contenteditable'); });
    var b = root.querySelector('body'); if (b) b.removeAttribute('spellcheck');
    return '<!doctype html>\n' + root.outerHTML;
  };
  ctx.save = function(note, portal){
    var h2 = ctx.getHtml(); if (!h2) return Promise.reject(new Error('The page is still opening.'));
    var name = stem(ctx.src.name) + '.pdf';
    stat(o, 'Making the PDF…');
    return htmlToPdf(h2, name).then(function(blob){ stat(o, 'Saving the new version…'); return saveVersion(ctx, blob, { kind: kind === 'docx' ? 'docx' : 'html', html: h2, note: note, portal: portal, name: name }); });
  };
}
function replaceAll(doc, a, b){
  a = String(a || ''); if (!doc || !a) return 0;
  var rx = new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), n = 0, w = doc.createTreeWalker(doc.body, 4), t, L = [];
  while ((t = w.nextNode())) if (rx.test(t.nodeValue)) L.push(t);
  L.forEach(function(t){ t.nodeValue = t.nodeValue.replace(rx, function(){ n++; return b; }); });
  return n;
}

/* ── the PDF editor ── */
var DEF = { text: [180, 22, 11], cover: [180, 22, 11], white: [140, 28, 0], note: [180, 56, 10], sign: [150, 50, 0], date: [90, 20, 11] };
function pdfEditor(o, ctx, bytes, kind){
  var tools = o.querySelector('[data-de-tools]'), body = o.querySelector('[data-de-body]');
  var st = ctx.pdf = { pages: [], tool: '', sig: '', bytes: bytes, js: null, n: 0 };
  var T = function(k, l, t){ return '<button type="button" data-de-tool="' + k + '" title="' + esc(t) + '">' + l + '</button>'; };
  tools.innerHTML = T('text', '🔤 Text', 'Add words on the page') + T('cover', '✏️ Cover &amp; type', 'A white box with your words — to replace words on the page') + T('white', '⬜ White-out', 'Cover something so it is gone from the file') +
    T('note', '📝 Note', 'A yellow note on the page') + T('sign', '✍️ Sign', 'Your signature') + T('date', '📅 Date', 'Today\'s date') + '<span class="sep"></span>' + uploadBtn();
  body.innerHTML = infoHtml(ctx.src, kind) + '<div class="gcde-info" data-de-pv>Reading the pages…</div><div data-de-pages></div>';
  var host = body.querySelector('[data-de-pages]');
  ctx.ready = pdfLib().then(function(L){ return L.PDFDocument.load(bytes, { ignoreEncryption: true }); }).then(function(doc){
    doc.getPages().forEach(function(pg, i){
      var cb = pg.getCropBox ? pg.getCropBox() : { x: 0, y: 0, width: pg.getWidth(), height: pg.getHeight() }, rot = ((pg.getRotation().angle % 360) + 360) % 360;
      var vw = rot === 90 || rot === 270 ? cb.height : cb.width, vh = rot === 90 || rot === 270 ? cb.width : cb.height;
      st.pages.push({ i: i, uid: 'p' + i, x0: cb.x, y0: cb.y, w: cb.width, h: cb.height, rot: rot, vw: vw, vh: vh, del: false, items: [], el: null });
    });
    st.pages.forEach(function(pg){ host.appendChild(pageEl(pg)); });
    layout(); paintHdr();
    var pv = body.querySelector('[data-de-pv]');
    return pdfJs().then(function(lib){ return lib.getDocument({ data: bytes.slice(0) }).promise; }).then(function(pdf){
      st.js = pdf; pv.textContent = 'Tap a tool, then tap the page where it goes. Drag ✥ to move, ◢ to size, ✕ to remove. ▲ ▼ move a page, 🗑 takes it out.';
      var i = 0; return (function next(){ if (i >= st.pages.length || !D.body.contains(o)) return; var pg = st.pages[i++]; return drawPage(pg).then(next, next); })();
    }, function(e){
      pv.className = 'gcde-info warn';
      pv.textContent = 'The page pictures could not load (no signal?). You can still add text, a note, a signature or the date and move / take out pages — white-out needs the pictures (it makes the page flat so the covered words are really gone).';
      Array.prototype.forEach.call(host.querySelectorAll('.gcde-pg'), function(el){ if (!el.querySelector('.nopv')) { var d = D.createElement('div'); d.className = 'nopv'; d.textContent = 'Page preview not available'; el.appendChild(d); } });
    });
  }, function(e){ body.querySelector('[data-de-pv]').textContent = 'This PDF could not be read (' + s(e && e.message) + '). Use ⬆ Replace with an edited upload.'; ctx.broken = true; });
  function pageEl(pg){
    var w = D.createElement('div'); w.className = 'gcde-pgw'; w.setAttribute('data-de-pg', pg.uid);
    w.innerHTML = '<div class="gcde-pgh"><b></b><button type="button" data-de-p="up" aria-label="Move page up">▲</button><button type="button" data-de-p="down" aria-label="Move page down">▼</button><button type="button" data-de-p="del" aria-label="Take page out">🗑</button></div><div class="gcde-pg"></div>';
    pg.el = w; pg.box = w.querySelector('.gcde-pg');
    if (ctx.bg && pg.i === 0) { var im = D.createElement('img'); im.className = 'bg'; im.alt = ''; im.src = ctx.bg; pg.box.appendChild(im); }
    return w;
  }
  function drawPage(pg){
    return st.js.getPage(pg.i + 1).then(function(page){
      var vp1 = page.getViewport({ scale: 1 }), k = Math.min(2.5, Math.max(1, (Math.min(860, pg.box.clientWidth || 800) * (W.devicePixelRatio || 1)) / vp1.width));
      var vp = page.getViewport({ scale: k }), cv = D.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      return page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise.then(function(){ var old = pg.box.querySelector('canvas,.nopv,img.bg'); if (old) old.remove(); pg.box.insertBefore(cv, pg.box.firstChild); });
    });
  }
  function layout(){ st.pages.forEach(function(pg){ var wd = pg.box.clientWidth || 800; pg.box.style.height = (wd * pg.vh / pg.vw) + 'px'; pg.box.style.fontSize = (wd / pg.vw) + 'px'; pg.items.forEach(place); }); }
  W.addEventListener('resize', layout);
  function paintHdr(){ var n = st.pages.filter(function(p){ return !p.del; }).length, j = 0; st.pages.forEach(function(pg){ pg.el.classList.toggle('del', pg.del); pg.el.querySelector('.gcde-pgh b').textContent = pg.del ? 'Page (was ' + (pg.i + 1) + ')' : 'Page ' + (++j) + ' of ' + n + (pg.i !== j - 1 ? ' (was ' + (pg.i + 1) + ')' : ''); pg.el.querySelector('[data-de-p="del"]').textContent = pg.del ? '↩ Put back' : '🗑'; }); }
  function place(it){ var e = it.el, pg = it.pg; e.style.left = (100 * it.x / pg.vw) + '%'; e.style.top = (100 * it.y / pg.vh) + '%'; e.style.width = (100 * it.w / pg.vw) + '%'; e.style.height = (100 * it.h / pg.vh) + '%'; var tx = e.querySelector('.tx'); if (tx) tx.style.fontSize = it.size + 'em'; }
  function addItem(pg, t, x, y, extra){
    var d = DEF[t], it = Object.assign({ t: t, pg: pg, w: d[0], h: d[1], size: d[2], text: t === 'date' ? todayUS() : '' }, extra || {});
    it.x = Math.max(0, Math.min(pg.vw - it.w, x)); it.y = Math.max(0, Math.min(pg.vh - it.h, y));
    var e = D.createElement('div'); e.className = 'gcde-it ' + t; it.el = e;
    e.innerHTML = (t === 'sign' ? '<img alt="signature" src="' + esc(it.png) + '">' : t === 'white' ? '' : '<div class="tx" contenteditable="true" spellcheck="true" data-ph="' + (t === 'note' ? 'Note' : 'Type here') + '"></div>') +
      '<span class="h mv" data-h="mv" role="button" aria-label="Move">✥</span><span class="h rm" data-h="rm" role="button" aria-label="Remove">✕</span><span class="h rz" data-h="rz" role="button" aria-label="Size">◢</span>';
    var tx = e.querySelector('.tx'); if (tx) { tx.textContent = it.text; tx.addEventListener('input', function(){ it.text = tx.innerText.replace(/ /g, ' '); ctx.dirty = true; }); }
    pg.box.appendChild(e); pg.items.push(it); place(it); ctx.dirty = true;
    if (tx) later(function(){ try { tx.focus(); var r = D.createRange(); r.selectNodeContents(tx); r.collapse(false); var sl = W.getSelection(); sl.removeAllRanges(); sl.addRange(r); } catch (x) {} }, 30);
    return it;
  }
  ctx.addItem = function(pageNo, t, x, y, extra){ var pg = st.pages[pageNo]; return pg ? addItem(pg, t, x, y, extra) : null; };   /* tests / console */
  /* tools */
  tools.addEventListener('click', function(e){
    var b = e.target.closest('[data-de-tool]'); if (!b) return;
    var t = b.getAttribute('data-de-tool');
    st.tool = st.tool === t ? '' : t;
    Array.prototype.forEach.call(tools.querySelectorAll('[data-de-tool]'), function(x){ x.classList.toggle('on', x.getAttribute('data-de-tool') === st.tool); });
    o.classList.toggle('tool', !!st.tool);
    if (st.tool === 'sign' && !st.sig) return sigPad(function(png){ st.sig = png; stat(o, 'Tap where the signature goes.'); });
    if (st.tool) stat(o, st.tool === 'white' ? 'Tap the page where the white-out goes, then size it over what must go.' : 'Tap the page where it goes.');
  });
  host.addEventListener('click', function(e){
    var pb = e.target.closest('[data-de-p]');
    if (pb) { var w = pb.closest('[data-de-pg]'), i = st.pages.map(function(p){ return p.uid; }).indexOf(w.getAttribute('data-de-pg')), pg = st.pages[i], a = pb.getAttribute('data-de-p');
      if (a === 'del') pg.del = !pg.del;
      if (a === 'up' && i > 0) { st.pages.splice(i, 1); st.pages.splice(i - 1, 0, pg); host.insertBefore(pg.el, st.pages[i].el); }
      if (a === 'down' && i < st.pages.length - 1) { st.pages.splice(i, 1); st.pages.splice(i + 1, 0, pg); host.insertBefore(st.pages[i].el, pg.el); }
      ctx.dirty = true; paintHdr(); return; }
    var rm = e.target.closest('[data-h="rm"]');
    if (rm) { var el = rm.closest('.gcde-it'); st.pages.forEach(function(pg){ pg.items = pg.items.filter(function(x){ if (x.el === el) { el.remove(); return false; } return true; }); }); ctx.dirty = true; return; }
    if (!st.tool || e.target.closest('.gcde-it')) return;
    var box = e.target.closest('.gcde-pg'); if (!box) return;
    var pg2 = st.pages.filter(function(p){ return p.box === box; })[0]; if (!pg2 || pg2.del) return;
    if (st.tool === 'sign' && !st.sig) return sigPad(function(png){ st.sig = png; stat(o, 'Tap where the signature goes.'); });
    var r = box.getBoundingClientRect(), k = pg2.vw / r.width;
    addItem(pg2, st.tool, (e.clientX - r.left) * k, (e.clientY - r.top) * k, st.tool === 'sign' ? { png: st.sig } : null);
    st.tool = ''; o.classList.remove('tool'); Array.prototype.forEach.call(tools.querySelectorAll('[data-de-tool]'), function(x){ x.classList.remove('on'); });
    stat(o, 'Added. ✥ moves it, ◢ sizes it, ✕ removes it.');
  });
  /* drag / size */
  host.addEventListener('pointerdown', function(e){
    var hd = e.target.closest('[data-h="mv"],[data-h="rz"]'); if (!hd) return;
    var el = hd.closest('.gcde-it'), it = null; st.pages.forEach(function(pg){ pg.items.forEach(function(x){ if (x.el === el) it = x; }); }); if (!it) return;
    e.preventDefault(); try { hd.setPointerCapture(e.pointerId); } catch (x) {}
    var r = it.pg.box.getBoundingClientRect(), k = it.pg.vw / r.width, sx = e.clientX, sy = e.clientY, a = { x: it.x, y: it.y, w: it.w, h: it.h }, mv = hd.getAttribute('data-h') === 'mv';
    var move = function(ev){ var dx = (ev.clientX - sx) * k, dy = (ev.clientY - sy) * k;
      if (mv) { it.x = Math.max(0, Math.min(it.pg.vw - it.w, a.x + dx)); it.y = Math.max(0, Math.min(it.pg.vh - it.h, a.y + dy)); }
      else { it.w = Math.max(12, Math.min(it.pg.vw - it.x, a.w + dx)); it.h = Math.max(8, Math.min(it.pg.vh - it.y, a.h + dy)); }
      place(it); ctx.dirty = true; };
    var up = function(){ hd.removeEventListener('pointermove', move); hd.removeEventListener('pointerup', up); hd.removeEventListener('pointercancel', up); };
    hd.addEventListener('pointermove', move); hd.addEventListener('pointerup', up); hd.addEventListener('pointercancel', up);
  });
  function sigPad(done){
    var pad = D.createElement('div'); pad.className = 'gcde-sig';
    pad.innerHTML = '<div><b>✍️ Sign here</b><div style="font-size:12.5px;color:#4b5563;margin:2px 0 6px">With a finger or the mouse. It goes on the page where you tap next.</div><canvas width="1200" height="400"></canvas><div class="r"><button type="button" class="pri" data-s="ok">Use this signature</button><button type="button" data-s="clr">Clear</button><button type="button" data-s="x">Cancel</button></div></div>';
    o.appendChild(pad);
    var cv = pad.querySelector('canvas'), g = cv.getContext('2d'), drawing = false, any = false;
    g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#111827';
    var pt = function(e){ var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener('pointerdown', function(e){ drawing = true; any = true; try { cv.setPointerCapture(e.pointerId); } catch (x) {} var p = pt(e); g.beginPath(); g.moveTo(p[0], p[1]); e.preventDefault(); });
    cv.addEventListener('pointermove', function(e){ if (!drawing) return; var p = pt(e); g.lineTo(p[0], p[1]); g.stroke(); });
    cv.addEventListener('pointerup', function(){ drawing = false; });
    pad.addEventListener('click', function(e){ var b = e.target.closest('[data-s]'); if (!b) return; var a = b.getAttribute('data-s');
      if (a === 'clr') { g.clearRect(0, 0, cv.width, cv.height); any = false; return; }
      if (a === 'ok' && !any) { stat(o, 'Sign in the box first.', 'bad'); return; }
      var png = a === 'ok' ? cv.toDataURL('image/png') : ''; pad.remove(); if (png) done(png); else { st.tool = ''; o.classList.remove('tool'); Array.prototype.forEach.call(tools.querySelectorAll('[data-de-tool]'), function(x){ x.classList.remove('on'); }); } });
  }
  ctx.setSignature = function(png){ st.sig = png; };
  ctx.save = function(note, portal){
    if (ctx.broken) return Promise.reject(new Error('This PDF could not be read — use ⬆ Replace with an edited upload.'));
    var keep = st.pages.filter(function(p){ return !p.del; });
    if (!keep.length) return Promise.reject(new Error('Every page is taken out — put at least one back.'));
    var flat = keep.filter(function(p){ return p.items.some(function(x){ return x.t === 'white'; }); });
    if (flat.length && !st.js) return Promise.reject(new Error('White-out needs the page pictures (they did not load) — nothing was saved. Remove the white-out or try again with a signal.'));
    stat(o, 'Making the PDF…');
    return pdfLib().then(function(L){
      return Promise.all([L.PDFDocument.load(st.bytes, { ignoreEncryption: true }), L.PDFDocument.create()]).then(function(dd){
        var src = dd[0], out = dd[1];
        return out.embedFont(L.StandardFonts.Helvetica).then(function(font){
          var chain = Promise.resolve();
          keep.forEach(function(pg){
            chain = chain.then(function(){
              var white = pg.items.some(function(x){ return x.t === 'white'; });
              if (white) return flatPage(pg).then(function(jpg){ return out.embedJpg(jpg); }).then(function(img){ var page = out.addPage([pg.vw, pg.vh]); page.drawImage(img, { x: 0, y: 0, width: pg.vw, height: pg.vh }); return drawItems(L, out, page, font, pg, { rot: 0, w: pg.vw, h: pg.vh, x0: 0, y0: 0 }); });
              return out.copyPages(src, [pg.i]).then(function(cp){ var page = out.addPage(cp[0]); return drawItems(L, out, page, font, pg, pg); });
            });
          });
          return chain.then(function(){ try { out.setModificationDate(new Date()); out.setProducer('GrayCo CRM'); } catch (e) {} return out.save(); });
        });
      });
    }).then(function(u8){
      var blob = new Blob([u8], { type: 'application/pdf' });
      stat(o, 'Saving the new version…');
      return saveVersion(ctx, blob, { kind: kind === 'image' ? 'image' : 'pdf', note: note, portal: portal, name: stem(ctx.src.name) + '.pdf', pages: keep.length });
    });
  };
  function flatPage(pg){
    return st.js.getPage(pg.i + 1).then(function(page){
      var vp1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 2 }), cv = D.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
      return page.render({ canvasContext: g, viewport: vp }).promise.then(function(){
        var k = cv.width / vp1.width; g.fillStyle = '#fff';
        pg.items.forEach(function(x){ if (x.t === 'white') g.fillRect(x.x * k, x.y * k, x.w * k, x.h * k); });
        return new Promise(function(res){ cv.toBlob(function(b){ res(b); }, 'image/jpeg', 0.92); }).then(function(b){ return b.arrayBuffer(); });
      });
    });
  }
}
/* page (viewport, top-left, points) → PDF user space */
function toUser(m, vx, vy){ var x, y; switch (m.rot) { case 90: x = vy; y = vx; break; case 180: x = m.w - vx; y = vy; break; case 270: x = m.w - vy; y = m.h - vx; break; default: x = vx; y = m.h - vy; } return { x: x + m.x0, y: y + m.y0 }; }
function rectOf(m, it){ var a = toUser(m, it.x, it.y), b = toUser(m, it.x + it.w, it.y + it.h); return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) }; }
function ansi(font, t){ var o = ''; String(t || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/ /g, ' ').split('').forEach(function(c){ if (c === '\n') { o += c; return; } try { font.widthOfTextAtSize(c, 10); o += c; } catch (e) { o += '?'; } }); return o; }
function wrapLines(font, text, size, width){
  var out = [];
  ansi(font, text).split('\n').forEach(function(par){
    var words = par.split(/(\s+)/), line = '';
    words.forEach(function(w){ var t = line + w; if (line && font.widthOfTextAtSize(t.replace(/\s+$/, ''), size) > width) { out.push(line.replace(/\s+$/, '')); line = w.replace(/^\s+/, ''); } else line = t; });
    out.push(line.replace(/\s+$/, ''));
  });
  return out;
}
function drawItems(L, out, page, font, pg, m){
  var chain = Promise.resolve(), rgb = L.rgb, deg = L.degrees(m.rot || 0);
  pg.items.forEach(function(it){
    chain = chain.then(function(){
      if (it.t === 'white') return;   /* painted into the flat page picture already */
      if (it.t === 'cover') page.drawRectangle(Object.assign(rectOf(m, it), { color: rgb(1, 1, 1) }));
      if (it.t === 'note') page.drawRectangle(Object.assign(rectOf(m, it), { color: rgb(1, 0.953, 0.78), borderColor: rgb(0.85, 0.47, 0.02), borderWidth: 0.8 }));
      if (it.t === 'sign') return out.embedPng(it.png).then(function(img){ var sc = img.scale(1), k = Math.min(it.w / sc.width, it.h / sc.height), w = sc.width * k, h = sc.height * k, p0 = toUser(m, it.x + (it.w - w) / 2, it.y + (it.h + h) / 2); page.drawImage(img, { x: p0.x, y: p0.y, width: w, height: h, rotate: deg }); });
      var size = it.size || 11, lines = wrapLines(font, it.text, size, Math.max(10, it.w - 4));
      lines.forEach(function(ln, j){ if (!ln) return; var p = toUser(m, it.x + 2, it.y + size * 0.95 + j * size * 1.2); page.drawText(ln, { x: p.x, y: p.y, size: size, font: font, color: rgb(0, 0, 0), rotate: deg }); });
    });
  });
  return chain;
}
/* a photo / scan → a one-page PDF (then the PDF editor) */
function imageToPdf(blob){
  return pdfLib().then(function(L){ return Promise.all([L.PDFDocument.create(), blob.arrayBuffer()]).then(function(a){
    var doc = a[0], png = /png/i.test(blob.type) || (new Uint8Array(a[1].slice(0, 4))[1] === 0x50);
    return (png ? doc.embedPng(a[1]) : doc.embedJpg(a[1])).then(function(img){ var w = 612, h = Math.round(612 * img.height / img.width); var pg = doc.addPage([w, h]); pg.drawImage(img, { x: 0, y: 0, width: w, height: h }); return doc.save(); });
  }); });
}

/* ═════ open: the one entry point ═════ */
function open(it, opts){
  opts = opts || {}; wrapLists();
  var w = why(it); if (w) { S.refused.push({ k: it && it.k, id: it && it.id, why: w }); return Promise.resolve(null).then(function(){ toast(w); return null; }); }
  var src = srcOf(it, opts.pid), kind = kindOf(src); S.opens++;
  var ctx = { src: src, kind: kind, dirty: false };
  var o = shell(src, kind); S.last = ctx; ctx.o = o;
  var done, result = new Promise(function(r){ done = r; });
  var close = function(rec){ try { o.remove(); } catch (e) {} done(rec || null); };
  var leaveArmed = false, busy = false;
  o.addEventListener('click', function(e){
    var b = e.target.closest('[data-de]'); if (!b) return; var a = b.getAttribute('data-de');
    if (a === 'x') { if (ctx.dirty && !leaveArmed) { leaveArmed = true; stat(o, 'Not saved yet — tap ‹ Back again to leave without saving.', 'bad'); return; } return close(null); }
    if (a === 'save') {
      if (busy) return; if (!ctx.save) { stat(o, 'Still opening…'); return; }
      busy = true; b.disabled = true;
      var note = s((o.querySelector('[data-de-f="note"]') || {}).value), portal = !!(o.querySelector('[data-de-f="portal"]') || {}).checked;
      Promise.resolve(ctx.ready).then(function(){ return ctx.save(note, portal); }).then(function(rec){
        stat(o, '✓ Saved as a new version — ' + rec.name + '. Nothing was sent.', 'ok'); ctx.rec = rec;
        toast('✓ Edited version saved — the original is kept. Nothing was sent.');
        later(function(){ close(rec); }, 600);
      }, function(err){ busy = false; b.disabled = false; warn(err); stat(o, 'Not saved — ' + s(err && err.message || err), 'bad'); });
    }
  });
  o.addEventListener('change', function(e){
    var f = e.target.closest('[data-de-up]'); if (!f || !f.files || !f.files[0]) return;
    var file = f.files[0]; f.value = '';
    if (file.size > 25 * 1048576) { stat(o, 'That file is over 25 MB.', 'bad'); return; }
    busy = true; stat(o, 'Saving your upload as the new version…');
    var note = s((o.querySelector('[data-de-f="note"]') || {}).value), portal = !!(o.querySelector('[data-de-f="portal"]') || {}).checked;
    saveVersion(ctx, file, { kind: 'upload', note: note, portal: portal, name: stem(src.name) + (/\.[a-z0-9]{2,5}$/i.exec(file.name) || ['.pdf'])[0].toLowerCase() }).then(function(rec){ ctx.rec = rec; toast('✓ Your upload is the new version — the original is kept.'); close(rec); }, function(err){ busy = false; stat(o, 'Not saved — ' + s(err && err.message), 'bad'); });
  });
  var go;
  if (kind === 'html') go = getHtml(src).then(function(h){ htmlEditor(o, ctx, h, 'html'); });
  else if (kind === 'docx') go = getBlob(src).then(function(b){ return Promise.all([mammoth(), b.arrayBuffer()]); }).then(function(a){ return a[0].convertToHtml({ arrayBuffer: a[1] }); }).then(function(r){
    var h = '<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Arial,Helvetica,sans-serif;font-size:11pt;line-height:1.4;color:#111;padding:54px 60px}table{border-collapse:collapse}td,th{border:1px solid #9ca3af;padding:4px 6px;vertical-align:top}img{max-width:100%}h1{font-size:18pt}h2{font-size:15pt}h3{font-size:13pt}</style></head><body>' + s(r && r.value) + '</body></html>';
    htmlEditor(o, ctx, h, 'docx'); });
  else if (kind === 'pdf') go = getBlob(src).then(function(b){ return b.arrayBuffer(); }).then(function(ab){ pdfEditor(o, ctx, new Uint8Array(ab), 'pdf'); });
  else if (kind === 'image') go = getBlob(src).then(function(b){ ctx.bg = URL.createObjectURL(b); return imageToPdf(b); }).then(function(u8){ pdfEditor(o, ctx, u8, 'image'); });
  else go = Promise.resolve().then(function(){
    o.querySelector('[data-de-tools]').innerHTML = uploadBtn();
    o.querySelector('[data-de-body]').innerHTML = infoHtml(src, kind) + '<div class="gcde-info warn"><b>This kind of file can\'t be changed in the browser</b> (' + esc(src.name) + '). Download it, change it on the computer, then ⬆ Replace with an edited upload — it is saved as the new version the same way (the original is kept).</div>';
    o.querySelector('[data-de="save"]').disabled = true;
  });
  go.then(null, function(err){ warn(err); o.querySelector('[data-de-body]').innerHTML = infoHtml(src, kind) + '<div class="gcde-info warn">Could not open it — ' + esc(s(err && err.message || err)) + '. You can still ⬆ Replace with an edited upload.</div>'; o.querySelector('[data-de-tools]').innerHTML = uploadBtn(); });
  ctx.opened = go;
  return result;
}
function toast(m){
  try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {}
  var t = D.getElementById('gcde-toast'); if (!t) { t = D.createElement('div'); t.id = 'gcde-toast'; t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status'); t.style.cssText = 'position:fixed;left:50%;bottom:calc(90px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483400;background:#111827;color:#fff;padding:10px 14px;border-radius:12px;font:600 14px Inter,Arial,sans-serif;max-width:92vw;text-align:center'; D.body.appendChild(t); }
  t.textContent = m; t.style.display = 'block'; clearTimeout(t.__t); t.__t = later(function(){ t.style.display = 'none'; }, 4000);
}

/* ═════ the send / share sheets ═════ */
function rowHtml(it, i){
  var w = why(it), e = it.edited || (it.d && it.d.editedAt ? { by: it.d.editedBy, at: it.d.editedAt } : null);
  return '<div class="r" data-gcde-row="' + i + '"><span class="n">' + esc(it.name || it.t) + (e ? '<small>✏️ Edited by ' + esc(e.by || 'staff') + ' · ' + esc(fmtDay(e.at)) + ' — this version is sent</small>' : '') + '</span>' +
    (moneyOf(it) ? '<span class="no">' + esc(w) + '</span>' + srcBtn(moneyOf(it), srcOf(it, '').pid) : w ? '<span class="no">' + esc(w) + '</span>' : '<button type="button" data-gcde-i="' + i + '">✏️ Edit</button>') + '</div>';
}
/* 📄 Documents → ✉️ E-mail / 💬 Text (FIELDSIMPLE's sheet): the files going, each with ✏️ Edit */
function decorateShare(o, L, p){
  if (!o || !canEdit() || !Array.isArray(L) || !L.length) return;
  css();
  var box = D.createElement('div'); box.className = 'gcde-list'; box.setAttribute('data-gcde-share', '1');
  var paint = function(){ box.innerHTML = '<div style="font-weight:700;margin-bottom:2px">✏️ Edit before sending</div>' + L.map(rowHtml).join(''); var m = o.querySelector('.m'); if (m && /^\d+ files?:/.test(s(m.textContent))) m.textContent = L.length + ' file' + (L.length === 1 ? '' : 's') + ': ' + L.map(function(x){ return x.name; }).join(', '); };
  paint();
  var first = o.querySelector('.m'); if (first && first.parentNode) first.parentNode.insertBefore(box, first.nextSibling); else (o.querySelector('.bd,.body') || o).appendChild(box);
  box.addEventListener('click', function(e){
    var b = e.target.closest('[data-gcde-i]'); if (!b) return; var it = L[+b.getAttribute('data-gcde-i')]; if (!it) return;
    open(it, { pid: s(p && p.id) }).then(function(rec){ if (!rec) return; swapItem(it, rec); paint(); });
  });
}
/* 📦 Closeout → ✉️ Send closeout package (the closeout build): the ticked papers, each with ✏️ Edit — looked for, never required */
function closeoutBox(){
  var CL = W._gcCloseout; if (!CL || typeof CL.state !== 'function' || !canEdit()) return;
  var box = D.querySelector('[data-cl-send]'); if (!box || box.hidden || box.querySelector('[data-gcde-cl]')) return;
  var S2 = CL.state() || {}, L = arr(S2.items).filter(function(it){ return S2.sel && S2.sel[it.key]; }); if (!L.length) return;
  css();
  var d = D.createElement('div'); d.className = 'gcde-list'; d.setAttribute('data-gcde-cl', '1');
  var paint = function(){ d.innerHTML = '<div style="font-weight:700;margin-bottom:2px">✏️ Edit before sending</div>' + L.map(rowHtml).join(''); };
  paint();
  var h = box.querySelector('h4'); if (h && h.nextSibling) box.insertBefore(d, h.nextSibling.nextSibling || null); else box.insertBefore(d, box.firstChild);
  d.addEventListener('click', function(e){ var b = e.target.closest('[data-gcde-i]'); if (!b) return; var it = L[+b.getAttribute('data-gcde-i')]; if (!it) return;
    open(it, { pid: s(S2.pid) }).then(function(rec){ if (!rec) return; swapItem(it, rec); paint(); }); });
}
D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  if (t.closest('[data-cl-a="send"]')) { later(closeoutBox, 0); later(closeoutBox, 250); return; }
  /* patch DOCEDIT2: an estimate / invoice / change order / pay app → its own editor */
  var sb = t.closest('[data-gcde-src]');
  if (sb) { e.preventDefault(); e.stopPropagation(); openSource(s(sb.getAttribute('data-gcde-src')), s(sb.getAttribute('data-gcde-sid')), s(sb.getAttribute('data-gcde-pid')), sb); return; }
  /* 📄 Documents rows (FIELDSIMPLE): ✏️ Edit */
  var fb = t.closest('[data-gcde-fs]');
  if (fb) {
    var row = fb.closest('[data-fs-key]'), sh = fb.closest('.gc-fs-sheet'), key = row && row.getAttribute('data-fs-key'), L = (sh && sh.__items) || [], it = L.filter(function(x){ return x.key === key; })[0];
    if (!it) return; var pid = s(sh.getAttribute('data-fs-pid'));
    open(it, { pid: pid }).then(function(rec){ if (!rec) return; swapItem(it, rec); it.key = 'doc:' + rec.id; row.setAttribute('data-fs-key', it.key);
      var v = row.querySelector('[data-fs-d="view"]'); if (v) v.innerHTML = esc(rec.name) + '<small>' + esc(editLine(rec)) + (rec.portalShare ? ' · <span class="vis">👁 Customer sees it</span>' : '') + '</small>'; });
    return;
  }
  /* ✉️ personal e-mail (AP2 compose): ✏️ Edit next to a job file */
  var cb = t.closest('[data-gcde-cm]');
  if (cb) {
    e.preventDefault(); e.stopPropagation();
    var ov = cb.closest('[data-gcde-compose]'), api = ov && ov.__gcde; if (!api) return;
    var f = api.files()[+cb.getAttribute('data-gcde-cm')]; if (!f || !f.id) return;
    var d = memDocs().filter(function(x){ return s(x.id) === s(f.id); })[0]; if (!d) return;
    open({ k: 'doc', id: s(d.id), d: d, ref: s(d.ref), name: f.filename }, { pid: s(d.pid) }).then(function(rec){ if (!rec) return; api.set(+cb.getAttribute('data-gcde-cm'), { ref: rec.ref, filename: rec.name, id: rec.id, edited: true }); });
    return;
  }
  /* 🏠 Customer portal → What the customer sees: ✏️ Edit on a file */
  var qb = t.closest('[data-gcde-q]');
  if (qb) {
    e.preventDefault(); e.stopPropagation();
    var id = s(qb.getAttribute('data-gcde-q'));
    allDocs().then(function(docs){ var d2 = docs.filter(function(x){ return s(x.id) === id; })[0]; if (!d2) return null;
      return open({ k: 'doc', id: id, d: d2, ref: s(d2.ref), name: s(d2.name) }, { pid: s(d2.pid) }).then(function(rec){ if (rec && W._gcPortal && W._gcPortal.docs) W._gcPortal.docs(s(d2.pid)); return rec; }); });
  }
}, false);

wrapLists(); later(wrapLists, 1500);
W._gcDocEdit = { canEdit: canEdit, why: why, open: open, money: moneyOf, rowBtn: rowBtn, openSource: openSource, decorateShare: decorateShare, current: current, currentDocs: currentDocs, swapItem: swapItem, kindOf: function(it){ return kindOf(srcOf(it, '')); },
  ctx: function(){ return S.last; }, toUser: toUser, state: function(){ return { opens: S.opens, saves: S.saves.slice(-20), errs: S.errs.slice(-10), refused: S.refused.slice(-10), push: S.push || null, render: S.render, can: canEdit(), role: role() }; } };
try { console.log('[GC] ✏️ Edit before sending: papers, PDFs, Word files — a new version, the original kept, nothing sent (patch DOCEDIT) — _gcDocEdit.state()'); } catch (e) {}
})(window);
