/* __GC_PATCH_OPENPDF__ (owner 12/17): "be able to click open those signed copies and anytime it says pdf so I can read and check things.
   In approving, if I'm approving something I should be able to see everything about it."

   1. window.GCOpen — ONE way to open a file anywhere in the staff CRM:
      · GCOpen.link(rec, text) → a tappable link (<a data-gcop>) for a file record of any shape (a job document, a bid file, an
        attachment, an approval's file { name, src }, a file just picked { name, blob }); a record with no file stays plain text.
      · GCOpen.open(rec) → the file through the existing paths: window._gcFileDl.open (every record shape; the company file store's
        fresh signed link / bytes, never a new storage path) → the CRM's viewer (window._gcViewer). On a phone the viewer is full
        screen with ✕ Close and ⬇️ Download; on a computer it is the same viewer (an http link opens in a new tab).
      · <a data-gcop-doc="<job document id>"> opens that job document; <a data-gcop-ref="sb:…" data-gcop-name="…"> a stored file.
   2. window._gcApprDetails — ✅ Approvals: every card gets "🔍 Details": everything about what is being approved before Approve —
      the record's fields (amounts, line items, who / when / why), the job and the customer / sub, the history (approvals, edits,
      the approval history) and every attached file as an open link, plus the card's own document buttons (invoice PDF, sub invoice,
      the file). Staff only, by role (the Approvals tab is staff only; a sub / customer role never gets it); prices stay in the CRM.
   No alert / confirm / prompt; no timer; nothing is sent; nothing is saved. Console: GCOpen.state(), _gcApprDetails.state() */
(function(){
'use strict';
if (window.__GC_PATCH_OPENPDF__) return; window.__GC_PATCH_OPENPDF__ = true;
var W = window, D = document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC open file]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function phone(){ try { return W.matchMedia ? W.matchMedia('(max-width: 760px)').matches : W.innerWidth <= 760; } catch (e) { return false; } }
function toast(m){
  try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {}
  try { var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status'); t.textContent = m;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483600;background:#fff;color:#1f2937;border:1px solid #d6dbe3;box-shadow:0 8px 24px rgba(15,23,42,.16);padding:10px 16px;border-radius:10px;font:600 14px Inter,Arial,sans-serif;max-width:calc(100vw - 32px)';
    D.body.appendChild(t); (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ t.remove(); }, 4200); } catch (e) {}
}

/* ── who: staff only (by role, never by name) ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return u && e && low(u.email) === e; })[0] || null; }
function role(){ var r = ''; try { if (W._gcRP && typeof W._gcRP.role === 'function') r = s(W._gcRP.role()); } catch (e) {} if (!r) { var u = meU(); r = s(u && u.role); } return r; }
function staff(){ return !!myEmail() && !/\b(sub|subcontractor|customer|client|portal|vendor|supplier)\b/i.test(role()); }

/* ═══ 1. GCOpen ═══ */
var REG = new Map(), STATS = { opened: 0, links: 0, none: 0, last: null };
function F(){ return W._gcFileDl || null; }
function docById(id){ id = s(id); if (!id) return null; var L = arr(W._gcProjectDocs).length ? arr(W._gcProjectDocs) : arr(crm().projectDocs); return L.filter(function(d){ return d && s(d.id) === id; })[0] || arr(crm().projectDocs).filter(function(d){ return d && s(d.id) === id; })[0] || null; }
/* any file shape → a record _gcFileDl understands */
function norm(rec){
  if (!rec || typeof rec !== 'object') return null;
  var o = Object.assign({}, rec);
  if (!o.name) o.name = s(rec.fileName || rec.filename || rec.docName || rec.title || rec.label) || 'Document';
  var src = s(rec.src);
  if (src) { if (/^sb:/i.test(src)) o.ref = o.ref || src; else if (/^data:/i.test(src)) o.data = o.data || src; else if (/^https?:/i.test(src)) o.url = o.url || src; else if (!o.ref) o.ref = src; }
  if (!o.ref && rec.fileRef) o.ref = s(rec.fileRef);
  if (!o.data && s(rec.content) && /^[A-Za-z0-9+\/=\s]{40,}$/.test(String(rec.content).slice(0, 200))) o.data = 'data:' + (s(rec.type || rec.contentType) || 'application/octet-stream') + ';base64,' + String(rec.content).replace(/\s+/g, '');
  if (!o.type) o.type = s(rec.fileType || rec.mime || rec.contentType);
  return o;
}
function kindOf(rec){
  var o = norm(rec); if (!o) return 'none';
  if (o.blob instanceof Blob) return 'blob';
  var f = F(); if (f && f.resolve) { var r = f.resolve(o); if (r.kind !== 'none') return r.kind; }
  else if (o.ref || o.data || o.url || o.html) return 'ref';
  if (s(rec.docId || rec.projectDocId) && docById(rec.docId || rec.projectDocId)) return 'doc';
  return 'none';
}
function hasFile(rec){ return kindOf(rec) !== 'none'; }
function keyOf(rec){
  var o = norm(rec) || {}, f = F(), r = f && f.resolve ? f.resolve(o) : null, v = r && r.kind !== 'none' ? s(r.value) : '';
  if (v && v.length < 300) return 'v:' + v + '|' + s(o.name);
  if (s(rec.id)) return 'id:' + s(rec.id) + '|' + s(o.name);
  if (v) return 'h:' + v.length + ':' + v.slice(0, 60) + v.slice(-60) + '|' + s(o.name);
  return 'n:' + s(o.name) + ':' + (o.blob ? o.blob.size : '');
}
function reg(rec){
  var k = keyOf(rec), id = 'f' + hash(k);
  if (REG.has(id)) REG.delete(id);
  REG.set(id, rec);
  if (REG.size > 1500) REG.delete(REG.keys().next().value);
  return id;
}
function hash(t){ var h = 5381; for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function link(rec, text, cls){
  var label = text == null ? s(norm(rec) && norm(rec).name) : String(text);
  if (!rec || !hasFile(rec)) { STATS.none++; return '<span class="gcop-nf" title="No file saved with this record">' + esc(label) + '</span>'; }
  STATS.links++;
  return '<a href="#" role="button" class="gcop-a' + (cls ? ' ' + cls : '') + '" data-gcop="' + reg(rec) + '" title="Open ' + esc(s(norm(rec).name)) + '">' + esc(label) + '</a>';
}
function css(){
  if (D.getElementById('gcop-css')) return;
  var st = D.createElement('style'); st.id = 'gcop-css';
  st.textContent = 'a.gcop-a{color:#1d4ed8;text-decoration:underline;text-decoration-color:#93c5fd;text-underline-offset:2px;cursor:pointer;overflow-wrap:anywhere;font-weight:inherit}a.gcop-a:hover{color:#1e40af;text-decoration-color:#1e40af}a.gcop-a:focus-visible{outline:2px solid #2563eb;outline-offset:2px;border-radius:3px}' +
    '#gc-viewer.gcop-v .gv-bar{background:#fff;color:#0f172a;border-bottom:1px solid #e2e8f0;box-shadow:0 2px 8px rgba(15,23,42,.08)}#gc-viewer.gcop-v .gv-b{background:#f1f5f9;color:#0f172a;border:1px solid #cbd5e1}#gc-viewer.gcop-v .gv-b[data-gv="back"]{background:#fff;color:#0f172a;border-color:#94a3b8}#gc-viewer.gcop-v .gv-b[data-gv="dl"]{background:#dcfce7;border-color:#86efac;color:#166534}';
  (D.head || D.documentElement).appendChild(st);
}
/* the viewer as this helper opens it: light bar; on a phone "✕ Close" (the same close as ‹ Back) */
function dress(){
  var v = D.getElementById('gc-viewer'); if (!v) return;
  css(); v.classList.add('gcop-v'); v.setAttribute('data-gcop-viewer', phone() ? 'phone' : 'desk');
  if (phone()) v.setAttribute('data-gc-pu-own', '1');   /* the phone look leaves it alone: its own full-screen page (✕ Close at the top, over the tab bar) */
  var b = v.querySelector('[data-gv="back"]'); if (b && phone()) { b.textContent = '✕ Close'; b.setAttribute('aria-label', 'Close'); b.classList.remove('gc-pu-hide'); }
}
function open(rec){
  try {
    css();
    if (!rec) { toast('No file saved with this record.'); return false; }
    var o = norm(rec), V = W._gcViewer, f = F();
    STATS.last = { name: s(o.name), at: new Date().toISOString() };
    if (o.blob instanceof Blob) { if (V && V.open) { V.open({ name: o.name, blob: o.blob, type: o.type || o.blob.type }); dress(); STATS.opened++; return true; } return false; }
    if (kindOf(o) === 'doc') o = docById(rec.docId || rec.projectDocId);
    var ok = false;
    if (f && f.open) ok = f.open(o) !== false;
    else if (s(o.ref) && typeof W._gcOpenRef === 'function') { W._gcOpenRef(o.ref, o.name); ok = true; }
    else if (V && V.open && (o.data || o.html)) { V.open({ name: o.name, data: o.data, html: o.html, type: o.type }); ok = true; }
    else if (s(o.url)) { W.open(o.url, '_blank', 'noopener'); ok = true; }
    if (ok) { STATS.opened++; dress(); }
    return ok;
  } catch (e) { warn(e); toast('That file could not be opened right now.'); return false; }
}
function onClick(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-gcop],[data-gcop-doc],[data-gcop-ref]') : null; if (!t) return;
  e.preventDefault(); e.stopPropagation();
  if (t.hasAttribute('data-gcop')) { var rec = REG.get(t.getAttribute('data-gcop')); if (!rec) { toast('Open it again from the list — the page was redrawn.'); return; } open(rec); return; }
  if (t.hasAttribute('data-gcop-doc')) { var d = docById(t.getAttribute('data-gcop-doc')); if (!d) { toast('That document is not on this computer yet — reload.'); return; } open(d); return; }
  open({ ref: t.getAttribute('data-gcop-ref'), name: t.getAttribute('data-gcop-name') || s(t.textContent).replace(/^[^\w]+/, '') });
}
D.addEventListener('click', onClick, true);
/* the main app's screens (change orders — a job's ✎ Change orders tab and the Change Orders page —, a job's sub bids, a sub's files,
   a lead's 📄 Plans & Documents …): a file name drawn as <a href=… download=…> opens here instead of downloading straight away
   (Ctrl / ⌘ / Shift-click still downloads; a "⬇️ Download" link stays a download). A record saved without its bytes in the link
   (a stored file) is found by its name in the CRM's lists. */
var RS = { opened: 0 }, DL_TXT = /^\s*(⬇|💾|📥|download\b|save\b)/i;
function namedFile(name){
  name = s(name); if (!name) return null;
  var hit = null, n = 0, c = crm();
  function walk(v, d){
    if (hit || !v || typeof v !== 'object' || d > 5 || ++n > 40000) return;
    if (Array.isArray(v)) { for (var i = 0; i < v.length && !hit; i++) walk(v[i], d + 1); return; }
    if (s(v.name || v.fileName || v.filename) === name && hasFile(v)) { hit = v; return; }
    for (var k in v) { if (!hit && Object.prototype.hasOwnProperty.call(v, k) && !/^(users|qb|quickbooks|intuit|realm)/i.test(k)) { var x = v[k]; if (x && typeof x === 'object') walk(x, d + 1); } }
  }
  try { walk([c.projects, c.changeOrders, c.subs, c.invoices, c.expenses, arr(W._gcProjectDocs).length ? W._gcProjectDocs : c.projectDocs], 0); } catch (e) {}
  return hit;
}
D.addEventListener('click', function(e){
  if (e.defaultPrevented || e.button > 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  var a = e.target && e.target.closest ? e.target.closest('a[download]') : null; if (!a) return;
  if (!a.closest('#root') || a.closest('#gc-viewer') || a.hasAttribute('data-gcop') || a.hasAttribute('data-gc-fdl-dl') || a.hasAttribute('data-gcop-skip')) return;
  var txt = s(a.textContent); if (DL_TXT.test(txt) || !staff()) return;
  var name = s(a.getAttribute('download')) || txt.replace(/^[^\w]+/, '') || 'Document', href = s(a.getAttribute('href')), rec = null;
  if (/^data:/i.test(href)) rec = { name: name, data: href };
  else if (/^(blob:|https?:)/i.test(href)) rec = { name: name, url: href };
  else rec = namedFile(name) || (/^sb:/i.test(href) ? { name: name, ref: href } : null);
  if (!rec || !hasFile(rec)) return;
  e.preventDefault(); e.stopPropagation();
  if (open(rec)) RS.opened++;
}, true);
W.GCOpen = { open: open, link: link, reg: reg, has: hasFile, norm: norm, doc: docById,
  state: function(){ return { reg: REG.size, opened: STATS.opened, links: STATS.links, none: STATS.none, last: STATS.last, app: RS.opened, viewer: !!D.getElementById('gc-viewer') }; } };

/* ═══ 2. ✅ Approvals — 🔍 Details ═══ */
var OPEN = {}, ACT = {}, DS = { drawn: 0, opened: 0 };
var LABEL = { amt: 'Amount', amount: 'Amount', total: 'Total', desc: 'Description', description: 'Description', sub: 'Sub', subName: 'Sub', vendor: 'Vendor', payee: 'Payee',
  invNum: 'Invoice #', po: 'PO', autoPO: 'PO', recvDate: 'Received', dueDate: 'Due date', due: 'Due', date: 'Date', status: 'Status', by: 'Entered by', createdAt: 'Created',
  updatedAt: 'Last changed', enteredAt: 'Entered', submittedAt: 'Submitted', at: 'When', to: 'To', cc: 'Cc', subject: 'Subject', kind: 'Kind', channel: 'Sent by', step: 'Step now',
  steps: 'Steps', pm: 'PM', pmName: 'PM', pmEmail: 'PM e-mail', jobName: 'Job', client: 'Customer', clientEmail: 'Customer e-mail', clientPhone: 'Customer phone', address: 'Address',
  category: 'Category', cat: 'Category', drawType: 'Draw', title: 'Title', note: 'Note', notes: 'Notes', reason: 'Why', why: 'Why', madeBy: 'Made by', source: 'Came from', qty: 'Qty',
  item: 'Item', unit: 'Unit', rate: 'Rate', price: 'Price', cost: 'Cost', trade: 'Trade', company: 'Company', email: 'E-mail', phone: 'Phone', name: 'Name', num: 'Number', coNum: 'CO #',
  scope: 'Scope', fileName: 'File', approvals: 'Approvals so far', history: 'History', log: 'Log', edits: 'Edits', lines: 'Line items', items: 'Line items', lineItems: 'Line items' };
var SKIP = /^(id|pid|jobId|projectId|companyId|uid|key|html|data|fileData|dataUrl|dataURL|content|base64|b64|blob|thumb|thumbnail|preview|imgData|imageUrl|photo|password|token|secret|apiKey|hash|sha|sha256|ref|fileRef|storageRef|sbRef|url|fileUrl|downloadUrl|signedUrl|publicUrl|pdfUrl|src|href|path|storage_path|storagePath|filePath|attachments|files|docs|documents|receipts|_files|act|act2|f|text|body|message)$/;
var QBX = /^(qb|quickbooks|intuit|realm)/i;
var MONEYK = /(^|[a-z])(amt|amount|total|subtotal|price|cost|balance|paid|retain(age)?|tax|fee|contract|budget|owed|gross|net)$/i;
var HISTK = /^(history|log|logs|edits|editLog|audit|auditLog|changes|changeLog|events|trail|activity|approvals|comments|notes)$/i;
function label(k){ return LABEL[k] || s(k).replace(/^_+/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^\w/, function(c){ return c.toUpperCase(); }); }
function money(v){ var n = parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : s(v); }
function isoish(v){ return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}|$)/.test(v); }
function when(v){ if (/^\d{11,}$/.test(s(v))) v = +v; var d = new Date(v); if (typeof v === 'number') return isNaN(d) ? String(v) : d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); if (isNaN(d)) return s(v); return /T|:/.test(String(v)) ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : new Date(String(v).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function scrub(t){ return String(t).replace(/QuickBooks(\s+Online)?/gi, 'accounting'); }
function val(k, v){
  if (v === true) return 'Yes'; if (v === false) return 'No';
  if (typeof v === 'number') return MONEYK.test(k) ? money(v) : String(v);
  if (typeof v === 'string') { if (MONEYK.test(k) && /^\$?-?[\d,]+(\.\d+)?$/.test(v.trim())) return money(v); if (isoish(v)) return when(v); return scrub(v.length > 600 ? v.slice(0, 600) + '…' : v); }
  return '';
}
function scalar(v){ return v == null || typeof v !== 'object'; }
function empty(v){ return v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length); }
/* a file-like object (has a name and a file field) */
function fileLike(o){ return o && typeof o === 'object' && !Array.isArray(o) && hasFile(o) && !!s(o.name || o.fileName || o.filename || o.title || o.label || o.src || o.ref || o.fileRef); }
function walkFiles(rec, out, depth){
  if (!rec || typeof rec !== 'object' || depth > 3) return;
  if (Array.isArray(rec)) { rec.forEach(function(x){ walkFiles(x, out, depth + 1); }); return; }
  if (fileLike(rec) && (rec.fileName || rec.filename || rec.fileData || rec.fileRef || rec.ref || rec.data || rec.url || rec.src)) out.push(rec);
  Object.keys(rec).forEach(function(k){ var v = rec[k]; if (v && typeof v === 'object' && !QBX.test(k)) walkFiles(v, out, depth + 1); });
}
function histHtml(L){
  return '<ul class="apdt-h">' + L.slice(0, 40).map(function(x){
    if (scalar(x)) return '<li>' + esc(val('', x)) + '</li>';
    var who = s(x.by || x.who || x.name || x.user || x.byName), at = s(x.at || x.when || x.date || x.ts || x.createdAt), what = s(x.what || x.action || x.decision || x.note || x.text || x.change || x.status || x.step || x.role);
    var rest = Object.keys(x).filter(function(k){ return !/^(by|who|name|user|byName|at|when|date|ts|createdAt|what|action|decision|note|text|change|status|step|role|id|key|kind|title|job|pm|from|src|device)$/.test(k) && !SKIP.test(k) && !QBX.test(k) && scalar(x[k]) && !empty(x[k]); }).slice(0, 5).map(function(k){ return label(k) + ': ' + val(k, x[k]); });
    return '<li>' + (at ? '<span class="apdt-mut">' + esc(when(at)) + '</span> · ' : '') + (who ? '<b>' + esc(who) + '</b> ' : '') + esc(scrub([what, x.role && what !== x.role ? '(' + s(x.role) + ')' : '', x.note && what !== s(x.note) ? '— ' + s(x.note) : ''].filter(Boolean).join(' '))) + (rest.length ? ' <span class="apdt-mut">' + esc(rest.join(' · ')) + '</span>' : '') + '</li>';
  }).join('') + (L.length > 40 ? '<li class="apdt-mut">+' + (L.length - 40) + ' more</li>' : '') + '</ul>';
}
function tableHtml(L){
  var cols = [], seen = {};
  L.slice(0, 60).forEach(function(x){ if (x && typeof x === 'object') Object.keys(x).forEach(function(k){ if (!seen[k] && scalar(x[k]) && !SKIP.test(k) && !QBX.test(k) && !/^_/.test(k)) { seen[k] = 1; cols.push(k); } }); });
  cols = cols.filter(function(k){ return L.some(function(x){ return x && !empty(x[k]); }); }).slice(0, 8);
  if (!cols.length) return '';
  return '<div class="apdt-tw"><table class="apdt-tb"><thead><tr>' + cols.map(function(k){ return '<th>' + esc(label(k)) + '</th>'; }).join('') + '</tr></thead><tbody>' +
    L.slice(0, 60).map(function(x){ return '<tr>' + cols.map(function(k){ return '<td>' + esc(x && !empty(x[k]) ? val(k, x[k]) : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' + (L.length > 60 ? '<div class="apdt-mut">+' + (L.length - 60) + ' more lines</div>' : '');
}
function msgOf(rec){
  var t = s(rec.text || rec.body || rec.message);
  if (!t && s(rec.html)) { try { var d = D.createElement('div'); d.innerHTML = String(rec.html).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ''); t = s(d.textContent); } catch (e) {} }
  return t;
}
function fieldsHtml(rec, depth){
  if (!rec || typeof rec !== 'object') return '';
  var rows = '', more = '';
  Object.keys(rec).forEach(function(k){
    var v = rec[k];
    if (typeof v === 'function' || SKIP.test(k) || QBX.test(k) || /^_/.test(k) || empty(v)) return;
    if (scalar(v)) { var t = val(k, v); if (t !== '') rows += '<tr><th>' + esc(label(k)) + '</th><td>' + esc(t) + '</td></tr>'; return; }
    if (Array.isArray(v)) {
      if (v.every(scalar)) { rows += '<tr><th>' + esc(label(k)) + '</th><td>' + esc(scrub(v.map(function(x){ return val(k, x); }).join(', '))) + '</td></tr>'; return; }
      var objs = v.filter(function(x){ return x && typeof x === 'object' && !fileLike(x); }); if (!objs.length) return;
      more += '<div class="apdt-sub"><div class="apdt-st">' + esc(label(k)) + ' (' + objs.length + ')</div>' + (HISTK.test(k) ? histHtml(objs) : tableHtml(objs) || histHtml(objs)) + '</div>';
      return;
    }
    if (depth < 2 && !fileLike(v)) { var inner = fieldsHtml(v, depth + 1); if (inner) more += '<div class="apdt-sub"><div class="apdt-st">' + esc(label(k)) + '</div>' + inner + '</div>'; }
  });
  return (rows ? '<table class="apdt-f"><tbody>' + rows + '</tbody></table>' : '') + more;
}
function jobHtml(p){
  if (!p) return '';
  var o = { name: p.name, client: p.client || p.customer, clientEmail: p.clientEmail || p.customerEmail, clientPhone: p.clientPhone || p.phone, address: p.address || p.jobAddress, po: p.autoPO || p.po, pm: p.pm || p.projectManager, status: p.status };
  return '<div class="apdt-sec"><div class="apdt-st">🏗 The job</div>' + fieldsHtml(o, 1) + '</div>';
}
function css2(){
  if (D.getElementById('apdt-css')) return;
  var st = D.createElement('style'); st.id = 'apdt-css';
  st.textContent = '.apdt{margin:6px 0 0}.apdt-t{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:6px 12px;min-height:36px;font:700 13px Inter,Arial,sans-serif;cursor:pointer}.apdt-t[aria-expanded="true"]{background:#eef2ff;border-color:#a5b4fc;color:#3730a3}' +
    '.apdt-p{margin-top:6px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;padding:10px 12px;font:13px/1.45 Inter,Arial,sans-serif;color:#0f172a;text-align:left;overflow-wrap:anywhere}' +
    '.apdt-sec{margin:0 0 10px}.apdt-sec:last-child{margin-bottom:0}.apdt-st{font-weight:800;margin:0 0 4px;color:#1f2937}.apdt-sub{margin:6px 0 4px 0;padding-left:8px;border-left:3px solid #e2e8f0}.apdt-mut{color:#64748b}' +
    '.apdt-f{border-collapse:collapse;width:100%}.apdt-f th{text-align:left;font-weight:600;color:#475569;padding:2px 10px 2px 0;vertical-align:top;width:34%;min-width:90px}.apdt-f td{padding:2px 0;vertical-align:top}' +
    '.apdt-tw{overflow-x:auto;max-width:100%}.apdt-tb{border-collapse:collapse;font-size:12.5px;min-width:100%}.apdt-tb th,.apdt-tb td{border:1px solid #e2e8f0;padding:3px 6px;text-align:left;vertical-align:top;background:#fff}.apdt-tb th{background:#f1f5f9}' +
    '.apdt-h{margin:2px 0;padding-left:18px}.apdt-msg{white-space:pre-wrap;background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:8px;max-height:260px;overflow:auto}' +
    '.apdt-files{display:flex;flex-direction:column;gap:6px}.apdt-files a.gcop-a{display:inline-block;padding:6px 10px;border:1px solid #bfdbfe;background:#eff6ff;border-radius:8px;text-decoration:none;font-weight:700;min-height:20px}' +
    '.apdt-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}.apdt-acts button{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:8px;padding:6px 10px;min-height:36px;font:700 13px Inter,Arial,sans-serif;cursor:pointer}' +
    '@media (max-width:760px){.apdt-f th{width:40%}.apdt-p{padding:10px}}';
  (D.head || D.documentElement).appendChild(st);
}
function bare(k){ return s(k).replace(/#\d+$/, ''); }
function findById(id){
  id = s(id).replace(/^expId:/, ''); if (!id) return null;
  var c = crm(), hit = null;
  Object.keys(c).some(function(k){ var L = c[k]; if (!Array.isArray(L) || QBX.test(k) || k === 'users') return false; hit = L.filter(function(x){ return x && typeof x === 'object' && s(x.id) === id; })[0] || null; if (hit) hit = { label: label(k).replace(/s$/, ''), rec: hit }; return !!hit; });
  if (!hit) { var d = docById(id); if (d) hit = { label: 'Document', rec: d }; }
  return hit;
}
function panel(r, info){
  info = info || {};
  var recs = arr(info.recs).filter(function(x){ return x && x.rec; });
  /* a card another module adds (bid portal, sub COI / W-9, crm@, "Where does this go?", ZIP import, trade reviews, PM picks, lead
     assignments …) hands over its source record: apdtSrc() */
  try { var sr = typeof r.apdtSrc === 'function' ? r.apdtSrc() : null; if (sr && typeof sr === 'object' && !recs.some(function(x){ return x.rec === sr; })) recs.unshift({ label: s(r.kindL) || 'The record', rec: sr }); } catch (e) { warn(e); }
  if (!recs.length) { var g = findById(r.id); if (g) recs.push(g); }
  var h = '<div class="apdt-p" data-apdt-panel="' + esc(r.key) + '">';
  /* what the card says */
  h += '<div class="apdt-sec"><div class="apdt-st">' + esc(s(r.icon)) + ' ' + esc(s(r.kindL) || 'Approval') + '</div>' + fieldsHtml({ title: r.title, waits: r.waits, step: r.step, since: r.since ? new Date(r.since).toISOString() : '', amount: r.amount || '', chain: r.chain, pm: r.pm }, 1) + '</div>';
  /* the files: every one opens */
  var files = [], seen = {};
  function addF(x){ if (!x || !hasFile(x)) return; var k = keyOf(x); if (seen[k]) return; seen[k] = 1; files.push(x); }
  arr(info.files).forEach(addF);
  recs.forEach(function(x){ var L = []; walkFiles(x.rec, L, 0); L.forEach(addF); });
  var acts = [];
  var ar = info.row || r;
  ['view', 'doc', 'edit', 'open'].forEach(function(k){ var o = ar[k]; if (o && typeof o.f === 'function' && s(o.l) && !o.form) { var id = r.key + '|' + k; ACT[id] = o.f; acts.push('<button type="button" data-apdt-act="' + esc(id) + '">' + esc(o.l) + '</button>'); } });
  h += '<div class="apdt-sec" data-apdt-files="' + files.length + '"><div class="apdt-st">📎 Files (' + files.length + ')</div>' +
    (files.length ? '<div class="apdt-files">' + files.map(function(x){ var n = s(norm(x).name) || 'Document'; return link(x, (/\.(png|jpe?g|gif|webp|heic)$/i.test(n) ? '🖼 ' : '📄 ') + n); }).join('') + '</div>' : '<div class="apdt-mut">No file attached to this record.</div>') +
    (acts.length ? '<div class="apdt-acts">' + acts.join('') + '</div>' : '') + '</div>';
  /* the records */
  recs.forEach(function(x){
    var m = msgOf(x.rec);
    h += '<div class="apdt-sec" data-apdt-rec="' + esc(x.label) + '"><div class="apdt-st">' + esc(x.label) + '</div>' + fieldsHtml(x.rec, 0) + (m ? '<div class="apdt-sub"><div class="apdt-st">The message</div><div class="apdt-msg">' + esc(scrub(m.slice(0, 8000))) + '</div></div>' : '') + '</div>';
  });
  if (!recs.length) h += '<div class="apdt-sec apdt-mut">The card above is everything saved for this approval on this computer.</div>';
  h += jobHtml(info.job);
  /* the approval history (who decided what, when) */
  var hist = [];
  try { if (W._gcApprHist && W._gcApprHist.all) hist = arr(W._gcApprHist.all()).filter(function(e){ return e && bare(e.key) === bare(r.key); }); } catch (e) {}
  if (hist.length) h += '<div class="apdt-sec"><div class="apdt-st">🕘 Approval history</div>' + histHtml(hist) + '</div>';
  return h + '</div>';
}
function rowHtml(r, where, recs){
  try {
    if (!r || !r.key || !staff()) return '';
    css2(); DS.drawn++;
    var on = !!OPEN[r.key], info = null;
    if (on) { try { info = typeof recs === 'function' ? recs() : recs; } catch (e) { warn(e); } }
    return '<div class="apdt" data-apdt="' + esc(r.key) + '"><button type="button" class="apdt-t" data-apdt-toggle="' + esc(r.key) + '" aria-expanded="' + on + '">' + (on ? '▾ Hide details' : '🔍 Details') + '</button>' + (on ? panel(r, info) : '') + '</div>';
  } catch (e) { warn(e); return ''; }
}
/* the toggle redraws the card at once (the Approvals tab draws the open panel from OPEN on every later paint) */
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-apdt-toggle],[data-apdt-act]') : null; if (!t) return;
  e.preventDefault(); e.stopPropagation();
  if (t.hasAttribute('data-apdt-act')) { var f = ACT[t.getAttribute('data-apdt-act')]; if (typeof f === 'function') { try { f(); } catch (x) { warn(x); } } return; }
  var k = t.getAttribute('data-apdt-toggle');
  if (OPEN[k]) delete OPEN[k]; else { OPEN[k] = 1; DS.opened++; }
  var redrawn = false;
  try { if (typeof W._gcApprDetailsPaint === 'function') { W._gcApprDetailsPaint(); redrawn = true; } } catch (x) { warn(x); }
  var box = t.closest('.apdt');
  if (box && box.isConnected && box.querySelector('[data-apdt-toggle]') === t && !!box.querySelector('.apdt-p') !== !!OPEN[k]) {   /* not redrawn: flip this card by hand */
    var p = box.querySelector('.apdt-p'); if (p) p.remove();
    t.setAttribute('aria-expanded', OPEN[k] ? 'true' : 'false'); t.textContent = OPEN[k] ? '▾ Hide details' : '🔍 Details';
    if (OPEN[k]) { var g = W._gcApprDetailsInfo ? W._gcApprDetailsInfo(k) : null; if (g && g.row) box.insertAdjacentHTML('beforeend', panel(g.row, g.info)); }
  }
  void redrawn;
}, true);
W._gcApprDetails = { rowHtml: rowHtml, panel: panel, isOpen: function(k){ return !!OPEN[k]; }, open: function(k, on){ if (on === false) delete OPEN[k]; else OPEN[k] = 1; try { if (typeof W._gcApprDetailsPaint === 'function') W._gcApprDetailsPaint(); } catch (e) {} },
  state: function(){ return { open: Object.keys(OPEN), drawn: DS.drawn, opened: DS.opened, staff: staff() }; } };
try { console.log('[GC] 📄 every file name opens (GCOpen) · ✅ Approvals 🔍 Details (patch OPENPDF)'); } catch (e) {}
})();
