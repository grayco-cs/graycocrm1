/* docclass-ui.js — patch DOCCLASS (owner 12/14). The CRM side of docclass-core.js (window.GCDocClass):
     • 📄 Post job files: the done card's 📂 Folder picker — moving a file re-checks "Who sees it" (out of Sub Docs → 👁 / 📣 can be
       picked again; into Sub Docs → 🔒 CRM only), logged on the file (docMoves) with ↩ Undo.
     • the job's Documents folders: each file row gets "Move to…" (the same rule, logged, ↩ Undo); the Sub Docs header gets
       "🔎 Re-check filing" — each file read again with the fixed rules; "This looks like a Customer proposal — move to Contracts?" one
       tap. Nothing ever moves by itself (on open it only counts the files that look misfiled, by their names).
     • "Documents that need a job": a sub's COMPANY papers (COI, workers' comp, W-9, business license, master subcontract agreement,
       insurance card) → [File to <Sub>'s documents] (the sub's documents, the COI / W-9 reader for the expiry) / [Pick a job] / [Other…];
       "File all N to <Sub>" when they came from the same sub. A generic name (image.jpg, a uuid, PDFfiller.pdf) is read first (the
       same reader as Post job files), with a thumbnail and the guess. "Pick the job" stays the first choice only for job papers.
   Console: _gcDocClass.state()
   ========================================================================== */
(function(W){
'use strict';
var D = W.document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function me(){ try { var u = W._gcMeUser && W._gcMeUser(); return s(u && u.name) || s(localStorage.getItem('grayco_user')) || 'Office'; } catch (e) { return 'Office'; } }
function crm(){ return W._crm || {}; }
function C(){ return W.GCDocClass || null; }
function DS(){ return W._gcDocShare || null; }
function FOLDERS(){ var L = Array.isArray(W._AJ_DOC_CATS) && W._AJ_DOC_CATS.length ? W._AJ_DOC_CATS.slice() : ['Plans/Drawings', 'Contracts', 'Permits', 'Sub Docs', 'Receipts', 'Change Orders', 'Invoices', 'Insurance Certs', 'Bid Responses', 'Warranty Docs', 'Specs', 'Other']; return L; }
function isSubDocs(c){ return /^sub\s*docs?$/i.test(s(c)); }
function setDoc(id, fn){ var P = W._gcPostDoc; return P && P._setDoc ? Promise.resolve(P._setDoc(id, fn)) : Promise.reject(new Error('The documents are not loaded yet — try again in a moment.')); }
function allDocs(){ var g = arr(W._gcProjectDocs); return g.length ? g : arr(crm().projectDocs); }
function docById(id){ return allDocs().filter(function(d){ return String(d.id) === String(id); })[0] || null; }
var STATE = { moves: [], rechecked: {}, filed: [] };

function css(){
  if (D.getElementById('gcdc-css')) return;
  var st = D.createElement('style'); st.id = 'gcdc-css';
  st.textContent = '.gcdc-row{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:6px 0;font:13px Inter,Arial,sans-serif;color:#1f2937}' +
    '.gcdc-btn{min-height:36px;border:1px solid #d97706;background:#fff;color:#1f2937;border-radius:10px;padding:0 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer}' +
    '.gcdc-btn.g{background:#f59e0b;border-color:#d97706;color:#1f2937}.gcdc-btn[disabled]{opacity:.5;cursor:default}' +
    '.gcdc-sel{min-height:36px;border:1px solid #d97706;background:#fffbeb;color:#1f2937;border-radius:10px;padding:0 8px;font:600 13px Inter,Arial,sans-serif;max-width:100%}' +
    '.gcdc-mut{color:#64748b;font-size:12px}.gcdc-why{color:#92400e;font-size:12px}' +
    '.gcdc-sug{border:1px solid #fcd34d;background:#fffbeb;border-radius:10px;padding:8px 10px;margin:6px 0;font:13px Inter,Arial,sans-serif;color:#1f2937}' +
    '.gcdc-nj{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:8px 0;border-top:1px solid #f1e7cf}' +
    '.gcdc-nj .nm{flex:1 1 200px;min-width:0;overflow-wrap:anywhere}.gcdc-th{width:44px;height:44px;border-radius:8px;object-fit:cover;border:1px solid #e5e7eb;background:#f8fafc;display:inline-flex;align-items:center;justify-content:center;font-size:20px;flex:0 0 44px}' +
    '.gcdc-toast{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:100050;background:#fff;border:1px solid #d97706;border-radius:12px;padding:10px 14px;box-shadow:0 6px 24px rgba(0,0,0,.18);font:13px Inter,Arial,sans-serif;color:#1f2937;display:flex;gap:10px;align-items:center;max-width:calc(100vw - 32px)}' +
    '[data-gcdc-up]{background:#fff!important;color:#1f2937!important;border:1px solid #d97706!important;border-radius:8px!important;font-weight:700!important;cursor:pointer}' +
    '.gcdc-mv{background:none;border:1px solid #e2c48a;border-radius:6px;color:#92400e;font:600 11px Inter,Arial,sans-serif;padding:2px 6px;cursor:pointer;white-space:nowrap}' +
    '.gcdc-rc{background:#fff;border:1px solid #d97706;border-radius:6px;color:#92400e;font:700 10px Inter,Arial,sans-serif;padding:3px 8px;cursor:pointer;margin-right:6px}' +
    '@media(max-width:560px){.gcdc-nj .nm{flex-basis:100%}.gcdc-sel{width:100%}}';
  D.head.appendChild(st);
}
var TT = null;
function toast(msg, undo){
  css(); var old = D.querySelector('.gcdc-toast'); if (old) old.remove(); if (TT) clearTimeout(TT);
  var t = D.createElement('div'); t.className = 'gcdc-toast'; t.setAttribute('data-gcdc-toast', '');
  t.innerHTML = '<span>' + esc(msg) + '</span>' + (undo ? '<button type="button" class="gcdc-btn" data-gcdc-undo>↩ Undo</button>' : '') + '<button type="button" class="gcdc-btn" data-gcdc-x aria-label="Close">✕</button>';
  D.body.appendChild(t);
  t.querySelector('[data-gcdc-x]').onclick = function(){ t.remove(); };
  if (undo) t.querySelector('[data-gcdc-undo]').onclick = function(){ t.remove(); Promise.resolve(undo()).then(function(m){ if (m) toast(m); }); };
  TT = setTimeout(function(){ try { t.remove(); } catch (e) {} }, 180000);   /* the 3 minutes to undo */
  return t;
}

/* ── the folder of a posted paper (a customer's scope → Contracts, a sub's → Sub Docs) ── */
function cat(m, CAT){ try { return C() ? C().catFor(m.kind, m.audience, CAT) : (CAT[m.kind] || 'Other'); } catch (e) { return CAT[m.kind] || 'Other'; } }
/* the "Who sees it" lock of a file as it is now (the portal's own rules: _gcDocShare.block → GCDocSuper) */
function lockWhy(d){
  try { var B = DS(); return B ? s(B.block({ name: d.name, path: d.zipPath, cat: d.cat, portalRule: d.portalRule, subMoney: d.subMoney === true, scopeFor: d.scopeFor, sub: (s(d.subOnly) || d.hideFromCustomer === true) ? 'A sub’s paper — it stays off the customer’s portal' : '' })) : ''; } catch (e) { return ''; }
}
var KEEP = ['cat', 'subMoney', 'scopeFor', 'hideFromCustomer', 'subOnly', 'shareSubs', 'portalShare', 'portalLive', 'docShare'];
/* move one file to another folder: the lock is worked out again; logged; ↩ undo puts every field back */
function moveTo(id, to){
  var prev = null, why = '', at = nowIso(), by = me();
  return setDoc(id, function(q){
    prev = {}; KEEP.forEach(function(k){ prev[k] = q[k] === undefined ? '__none' : q[k]; });
    var from = s(q.cat); q.cat = to;
    if (isSubDocs(to)) { q.subMoney = true; q.hideFromCustomer = true; }   /* into Sub Docs: a sub's paper — locked */
    else if (isSubDocs(from)) { q.subMoney = false; q.hideFromCustomer = false; if (q.scopeFor === 'subs') q.scopeFor = ''; q.subOnly = ''; }   /* out of Sub Docs: the sub stamp goes */
    why = lockWhy(q);
    if (why) { q.portalShare = false; q.portalLive = false; q.docShare = 'crm'; }
    q.docMoves = arr(q.docMoves).concat([{ from: from, to: to, at: at, by: by, locked: !!why }]).slice(-20);
  }).then(function(){
    STATE.moves.push({ id: id, to: to, at: at, locked: !!why });
    return { why: why, prev: prev, undo: function(){ return setDoc(id, function(q){ var to2 = q.cat; KEEP.forEach(function(k){ if (prev[k] === '__none') delete q[k]; else q[k] = prev[k]; });
      q.docMoves = arr(q.docMoves).concat([{ from: to2, to: q.cat, at: nowIso(), by: me(), undo: true }]).slice(-20); }).then(function(){ return '↩ Moved back to ' + (prev.cat === '__none' ? 'its folder' : prev.cat) + '.'; }); } };
  });
}
function folderSel(cur, attr){ return '<select class="gcdc-sel" ' + attr + ' aria-label="Folder">' + FOLDERS().map(function(f){ return '<option value="' + esc(f) + '"' + (f === cur ? ' selected' : '') + '>' + esc(f) + '</option>'; }).join('') + (FOLDERS().indexOf(cur) < 0 && cur ? '<option value="' + esc(cur) + '" selected>' + esc(cur) + '</option>' : '') + '</select>'; }

/* 📄 Post job files: the done card's 📂 Folder picker */
function cardFolder(card, rec){
  if (!card || !rec || !rec.id) return;
  css();
  var row = D.createElement('div'); row.className = 'gcdc-row'; row.setAttribute('data-gcdc-cardfolder', rec.id);
  row.innerHTML = '<span class="gcdc-mut">📂 Folder:</span>' + folderSel(rec.cat, 'data-gcdc-cardsel') + '<span class="gcdc-mut" data-gcdc-cardmsg></span>';
  var sh = card.querySelector('[data-gcsh-cardrow]'); if (sh) card.insertBefore(row, sh); else card.appendChild(row);
  var sel = row.querySelector('[data-gcdc-cardsel]'), msg = row.querySelector('[data-gcdc-cardmsg]');
  sel.onchange = function(){
    var to = sel.value; if (!to || to === rec.cat) return; sel.disabled = true;
    moveTo(rec.id, to).then(function(r){
      rec.cat = to; sel.disabled = false;
      var line = card.querySelector('[data-gcpd-line]'); if (line) line.textContent = line.textContent.replace(/the job’s [^(]+?(?= \(|$)/, 'the job’s ' + to);
      var shr = card.querySelector('[data-gcsh-cardrow]');
      if (shr && shr.__gcReWhy) shr.__gcReWhy(r.why, r.why ? 'crm' : (docById(rec.id) || {}).docShare || 'crm');
      msg.textContent = r.why ? '🔒 ' + r.why : 'Moved — 👁 / 📣 can be picked.';
      toast('📂 ' + rec.name + ' → ' + to, function(){ return r.undo().then(function(m){ rec.cat = r.prev.cat; sel.value = r.prev.cat; var d = docById(rec.id) || {}; if (shr && shr.__gcReWhy) shr.__gcReWhy(lockWhy(d), d.docShare || 'crm'); msg.textContent = ''; return m; }); });
    }, function(e){ sel.disabled = false; msg.textContent = s(e && e.message); });
  };
}

/* ── the job's Documents folders: "Move to…" on each file row, 🔎 Re-check filing on Sub Docs ── */
function openPid(){ var j = W._gcOpenProject; return j && j.id != null ? String(j.id) : ''; }
function jobFiles(pid, folder){ return allDocs().filter(function(d){ return String(d.pid) === String(pid) && d.deleted !== true && d.archived !== true && (!folder || s(d.cat) === folder); }); }
function paintFolders(){
  try {
    var heads = D.querySelectorAll('[data-gcdc-folder]'); if (!heads.length) return;
    css();
    var pid = openPid();
    Array.prototype.forEach.call(D.querySelectorAll('[data-gcdc-doc]'), function(row){
      if (row.querySelector('[data-gcdc-mv]')) return;
      var tools = row.lastElementChild || row; var b = D.createElement('button'); b.type = 'button'; b.className = 'gcdc-mv'; b.setAttribute('data-gcdc-mv', row.getAttribute('data-gcdc-doc')); b.textContent = 'Move to…';
      tools.insertBefore(b, tools.firstChild);
    });
    Array.prototype.forEach.call(heads, function(h){
      var f = h.getAttribute('data-gcdc-folder'); if (!isSubDocs(f) || h.querySelector('[data-gcdc-recheck]')) return;
      var n = pid ? jobFiles(pid, f).filter(function(d){ return !d.recheckKept && C() && C().recheck(d, ''); }).length : 0;
      var b = D.createElement('button'); b.type = 'button'; b.className = 'gcdc-rc'; b.setAttribute('data-gcdc-recheck', f); b.textContent = '🔎 Re-check filing' + (n ? ' (' + n + ' may be misfiled)' : '');
      var up = h.querySelector('[data-gcdc-up]'); if (up) up.parentNode.insertBefore(b, up); else h.appendChild(b);
    });
  } catch (e) { try { console.warn('[GC docclass]', e && e.message || e); } catch (x) {} }
}
function moveMenu(btn){
  var id = btn.getAttribute('data-gcdc-mv'), d = docById(id) || { id: id, cat: '' }, row = btn.closest('[data-gcdc-doc]');
  var old = row && row.nextElementSibling && row.nextElementSibling.hasAttribute && row.nextElementSibling.hasAttribute('data-gcdc-mvbox') ? row.nextElementSibling : null; if (old) { old.remove(); return; }
  var box = D.createElement('div'); box.className = 'gcdc-row'; box.setAttribute('data-gcdc-mvbox', id);
  box.innerHTML = '<span class="gcdc-mut">Move ' + esc(d.name || 'this file') + ' to</span>' + folderSel(s(d.cat), 'data-gcdc-mvsel') + '<button type="button" class="gcdc-btn g" data-gcdc-mvgo>Move</button><button type="button" class="gcdc-btn" data-gcdc-mvno>Cancel</button><span class="gcdc-why" data-gcdc-mvwhy></span>';
  row.parentNode.insertBefore(box, row.nextSibling);
  var sel = box.querySelector('[data-gcdc-mvsel]'), why = box.querySelector('[data-gcdc-mvwhy]');
  var preview = function(){ var t = Object.assign({}, d, { cat: sel.value }); if (isSubDocs(sel.value)) t.subMoney = true; else if (isSubDocs(d.cat)) { t.subMoney = false; t.hideFromCustomer = false; t.subOnly = ''; t.scopeFor = ''; } var w = lockWhy(t); why.textContent = w ? '🔒 After the move: ' + w : 'After the move: 👁 / 📣 can be picked'; };
  sel.onchange = preview; preview();
  box.querySelector('[data-gcdc-mvno]').onclick = function(){ box.remove(); };
  box.querySelector('[data-gcdc-mvgo]').onclick = function(){ var to = sel.value; if (!to || to === s(d.cat)) { box.remove(); return; }
    moveTo(id, to).then(function(r){ box.remove(); toast('📂 ' + (d.name || 'File') + ' → ' + to + (r.why ? ' · 🔒 ' + r.why : ' · 👁 / 📣 can be picked'), r.undo); }, function(e){ why.textContent = s(e && e.message); }); };
}
function post(body){ return W.fetch('/.netlify/functions/doc-post', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return { ok: false, error: 'No connection.' }; }); }
function recheck(btn){
  var f = btn.getAttribute('data-gcdc-recheck'), pid = openPid(), h = btn.closest('[data-gcdc-folder]'); if (!pid || !h) return;
  var host = h.parentNode.querySelector('[data-gcdc-rcbox]'); if (host) host.remove();
  host = D.createElement('div'); host.setAttribute('data-gcdc-rcbox', f); host.className = 'gcdc-sug'; h.parentNode.insertBefore(host, h.nextSibling);
  var L = jobFiles(pid, f); host.innerHTML = '<b>🔎 Re-check filing — ' + L.length + ' file' + (L.length === 1 ? '' : 's') + ' in ' + esc(f) + '</b><div class="gcdc-mut" data-gcdc-rcst>Reading…</div>';
  var out = [];
  L.reduce(function(pr, d){ return pr.then(function(){
    var g = C() ? C().recheck(d, '') : null; if (g) { out.push({ d: d, g: g }); return; }
    if (!/^sb:/.test(s(d.ref))) return;
    return post({ action: 'read', items: [{ ref: d.ref, name: s(d.name), mime: s(d.type) }], pid: pid }).then(function(j){ var r = j && j.ok && j.items && j.items[0], m = r && r.match;
      if (m && m.side === 'gc') out.push({ d: d, g: { cat: m.kind === 'change_order' ? 'Change Orders' : 'Contracts', label: m.label || 'Customer proposal', why: arr(m.sideWhy).join(' · ') || (m.sideWhy || []).join(' · ') } }); });
  }); }, Promise.resolve()).then(function(){
    STATE.rechecked[pid] = out.length;
    if (!out.length) { host.innerHTML = '<b>🔎 Re-check filing</b><div class="gcdc-mut">Every file in ' + esc(f) + ' reads as a sub’s paper — nothing to move.</div>'; return; }
    host.innerHTML = '<b>🔎 Re-check filing — nothing moves until you tap</b>' + out.map(function(x){
      return '<div class="gcdc-row" data-gcdc-sug="' + esc(x.d.id) + '"><span style="flex:1 1 240px">' + esc(x.d.name) + ': this looks like a <b>' + esc(x.g.label) + '</b> — move to ' + esc(x.g.cat) + '?' + (x.g.why ? '<br><span class="gcdc-mut">' + esc(x.g.why) + '</span>' : '') + '</span>' +
        '<button type="button" class="gcdc-btn g" data-gcdc-sugmove="' + esc(x.g.cat) + '">Move to ' + esc(x.g.cat) + '</button><button type="button" class="gcdc-btn" data-gcdc-sugkeep>Keep in ' + esc(f) + '</button></div>';
    }).join('');
    Array.prototype.forEach.call(host.querySelectorAll('[data-gcdc-sug]'), function(r){ var id = r.getAttribute('data-gcdc-sug');
      r.querySelector('[data-gcdc-sugmove]').onclick = function(){ var to = this.getAttribute('data-gcdc-sugmove'); moveTo(id, to).then(function(m){ r.innerHTML = '<span>✅ Moved to ' + esc(to) + (m.why ? ' · 🔒 ' + esc(m.why) : ' · 👁 / 📣 can be picked now (still 🔒 CRM only until you pick)') + '</span>'; toast('📂 Moved to ' + to, m.undo); }); };
      r.querySelector('[data-gcdc-sugkeep]').onclick = function(){ setDoc(id, function(q){ q.recheckKept = { at: nowIso(), by: me() }; }).then(function(){ r.innerHTML = '<span class="gcdc-mut">Kept — it will not be suggested again.</span>'; }); };
    });
  });
}
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target : null; if (!t) return;
  var mv = t.closest('[data-gcdc-mv]'); if (mv) { e.stopPropagation(); moveMenu(mv); return; }
  var rc = t.closest('[data-gcdc-recheck]'); if (rc) { e.stopPropagation(); e.preventDefault(); recheck(rc); }
}, true);
var MO = null, PEND = 0;
function startObserve(){ if (MO || !W.MutationObserver || !D.body) return; MO = new MutationObserver(function(){ if (PEND) return; PEND = W.requestAnimationFrame ? W.requestAnimationFrame(function(){ PEND = 0; paintFolders(); }) : setTimeout(function(){ PEND = 0; paintFolders(); }, 50); }); MO.observe(D.body, { childList: true, subtree: true }); paintFolders(); }
if (D.body) startObserve(); else D.addEventListener('DOMContentLoaded', startObserve);

/* ── "Documents that need a job": a sub's company papers → the sub's documents ── */
function subsAll(){ return arr(crm().subs).filter(function(x){ return x.deleted !== true; }); }
function subName(x){ return s(x && (x.company || x.companyName || x.name)); }
function subFor(d, text){
  var L = subsAll(), id = s(d.subId || d.subOnly || d.fromSubId || d.uploaderSubId || d.uploadedBySub);
  if (id) { var h = L.filter(function(x){ return s(x.id) === id; })[0]; if (h) return { sub: h, why: 'sent by ' + subName(h) }; }
  var who = low([d.by, d.uploadedBy, d.from, d.sender, d.fromEmail, d.email].map(s).join(' '));
  if (who) { var hw = L.filter(function(x){ var n = low(subName(x)), em = low(x.email), nn = low(x.name); return (em && who.indexOf(em) > -1) || (n.length > 3 && who.indexOf(n) > -1) || (nn.length > 3 && who.indexOf(nn) > -1); }); if (hw.length === 1) return { sub: hw[0], why: 'sent by ' + subName(hw[0]) }; }
  var DSC = W.GCDocSuper, names = L.map(subName).filter(Boolean);
  try { var nmHit = DSC && DSC.subNamed ? DSC.subNamed(s(d.name), names) || (text ? DSC.subNamed(s(text).slice(0, 4000), names) : '') : ''; if (nmHit) { var hn = L.filter(function(x){ return subName(x) === nmHit; })[0]; if (hn) return { sub: hn, why: 'the name ' + nmHit + ' is on it' }; } } catch (e) {}
  return null;
}
var READER_KIND = { coi: 'coi', wc: 'coi', w9: 'w9' };
function storeKey(k){ return k === 'coi' ? 'coi' : k === 'w9' ? 'w9' : k === 'agreement' ? 'agreement' : k; }
function subDocsLoad(){ try { var v = W._gcSubDocs ? W._gcSubDocs() : JSON.parse(localStorage.getItem('gc_sub_docs') || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function subDocsSave(v){ try { localStorage.setItem('gc_sub_docs', JSON.stringify(v)); } catch (e) {} try { if (W.idbSet) W.idbSet('gc_sub_docs', v); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('gc_sub_docs', v); } catch (e) {} }
function fileToSub(d, sub, g){
  var sid = s(sub.id), key = storeKey(g.kind), at = nowIso(), by = me(), all = subDocsLoad(), before = null;
  all[sid] = all[sid] || {};
  before = all[sid][key] === undefined ? '__none' : all[sid][key];
  var entry = { name: s(d.name), type: s(d.type), size: +d.size || 0, data: s(d.ref) || s(d.data), uploadedAt: at, uploadedBy: by, fromDoc: s(d.id), label: g.label, kind: g.kind };
  all[sid][key] = entry;
  all[sid].files = arr(all[sid].files).concat([entry]).slice(-60);
  subDocsSave(all);
  var rd = READER_KIND[g.kind] && /^sb:/.test(s(d.ref)) ? W.fetch('/.netlify/functions/sub-doc-read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: d.ref, name: d.name, subId: sid, kind: READER_KIND[g.kind], source: 'needs-job' }) }).then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return {}; }) : Promise.resolve(null);
  return Promise.all([rd, setDoc(d.id, function(q){ q.archived = true; q.archivedAt = at; q.archivedBy = by; q.archivedWhy = 'filed on ' + subName(sub) + '’s documents'; q.subId = sid; q.movedToSub = { subId: sid, kind: g.kind, at: at, by: by }; })]).then(function(two){
    STATE.filed.push({ id: d.id, sub: sid, kind: g.kind });
    return { read: two[0], undo: function(){ var a2 = subDocsLoad(); if (a2[sid]) { if (before === '__none') delete a2[sid][key]; else a2[sid][key] = before; a2[sid].files = arr(a2[sid].files).filter(function(x){ return s(x.fromDoc) !== s(d.id); }); subDocsSave(a2); }
      return setDoc(d.id, function(q){ q.archived = false; q.archivedWhy = ''; q.movedToSub = null; }).then(function(){ return '↩ ' + s(d.name) + ' is back in Documents that need a job.'; }); } };
  });
}
function isImg(d){ return /^image\//i.test(s(d.type)) || /\.(jpe?g|png|gif|heic|webp)$/i.test(s(d.name)); }
function thumb(d){ var src = /^data:image\//.test(s(d.data)) ? s(d.data) : ''; return src ? '<img class="gcdc-th" alt="" src="' + esc(src) + '">' : '<span class="gcdc-th" aria-hidden="true">' + (isImg(d) ? '🖼' : '📄') + '</span>'; }
/* body: the sheet; L: the papers on no job; h: { jobs (the job options), setDoc, queue, ensureRef, docName } from Post job files */
function needsJob(body, L, h){
  css(); h = h || {};
  var box = D.createElement('div'); box.className = 'gcdu'; box.setAttribute('data-gcdu-nojob', ''); box.setAttribute('data-gcdc-nojob', '');
  box.innerHTML = '<div style="font-weight:800;font-size:12px;color:#8A5A00">📄 Documents that need a home</div><div data-gcdc-bulk></div><div data-gcdc-rows></div>';
  body.appendChild(box);
  var rows = box.querySelector('[data-gcdc-rows]'), info = {};
  var subOpts = function(){ return '<option value="">Another sub…</option>' + subsAll().slice(0, 400).map(function(x){ return '<option value="' + esc(x.id) + '">' + esc(subName(x)) + '</option>'; }).join(''); };
  var paintBulk = function(){
    var by = {}; Object.keys(info).forEach(function(id){ var x = info[id]; if (x.done || !x.g || !x.sub) return; var k = s(x.sub.id); (by[k] = by[k] || { sub: x.sub, ids: [] }).ids.push(id); });
    var bk = box.querySelector('[data-gcdc-bulk]');
    bk.innerHTML = Object.keys(by).filter(function(k){ return by[k].ids.length >= 2; }).map(function(k){ return '<div class="gcdc-row"><button type="button" class="gcdc-btn g" data-gcdc-all="' + esc(k) + '">📁 File all ' + by[k].ids.length + ' to ' + esc(subName(by[k].sub)) + '’s documents</button></div>'; }).join('');
    Array.prototype.forEach.call(bk.querySelectorAll('[data-gcdc-all]'), function(b){ b.onclick = function(){ var g = by[b.getAttribute('data-gcdc-all')]; b.disabled = true; var undos = [];
      g.ids.reduce(function(pr, id){ return pr.then(function(){ var x = info[id]; return fileToSub(x.d, x.sub, x.g).then(function(r){ x.done = true; undos.push(r.undo); paintRow(id); }); }); }, Promise.resolve()).then(function(){ paintBulk();
        toast('📁 ' + g.ids.length + ' files → ' + subName(g.sub) + '’s documents', function(){ return Promise.all(undos.map(function(u){ return u(); })).then(function(){ g.ids.forEach(function(id){ info[id].done = false; paintRow(id); }); paintBulk(); return '↩ Back in Documents that need a job.'; }); }); }); }; });
  };
  var paintRow = function(id){
    var x = info[id], row = rows.querySelector('[data-gcdc-nj="' + id + '"]'); if (!row) { row = D.createElement('div'); row.className = 'gcdc-nj gcdu-u'; row.setAttribute('data-gcdc-nj', id); row.setAttribute('data-gcdu-nj', id); rows.appendChild(row); }
    var d = x.d, nm = h.docName ? h.docName(d) : s(d.name);
    if (x.done) { row.innerHTML = thumb(d) + '<span class="nm">✅ ' + esc(nm) + ' → ' + esc(subName(x.sub)) + '’s documents' + (x.g && READER_KIND[x.g.kind] ? ' <span class="gcdc-mut">(read for the expiry — the office confirms it on the sub)</span>' : '') + '</span>'; return; }
    if (x.reading) { row.innerHTML = thumb(d) + '<span class="nm">' + esc(nm) + '<br><span class="gcdc-mut">Reading it first (the name says nothing)…</span></span>'; return; }
    var guess = x.g ? x.g.label + (x.sub ? ' — ' + subName(x.sub) + '’s' : ' — a sub’s company paper') : x.job ? (x.jobWhy || 'a job paper') : (x.read ? 'Could not tell what it is' : '');
    var jobSel = '<select class="gcdc-sel" data-gcdu-job data-gcdc-job aria-label="Pick the job"><option value="">' + (x.g ? 'Pick a job →' : 'Pick the job →') + '</option>' + (h.jobs || '') + '</select>';
    row.innerHTML = thumb(d) + '<span class="nm"><b>' + esc(nm) + '</b>' + (guess ? '<br><span class="gcdc-mut" data-gcdc-guess>' + esc(guess) + (x.why ? ' · ' + esc(x.why) : '') + '</span>' : '') + '</span>' +
      (x.g && x.sub ? '<button type="button" class="gcdc-btn g" data-gcdc-tosub>📁 File to ' + esc(subName(x.sub)) + '’s documents</button>' : '') +
      (x.g ? '<button type="button" class="gcdc-btn" data-gcdc-pickjob>Pick a job</button><span data-gcdc-jobwrap hidden>' + jobSel + '</span>' : jobSel) +
      '<button type="button" class="gcdc-btn" data-gcdc-other>Other…</button><span data-gcdc-otherwrap hidden><select class="gcdc-sel" data-gcdc-othersub aria-label="File to another sub">' + subOpts() + '</select></span>';
    var js = row.querySelector('[data-gcdc-job]');
    js.onchange = function(){ var pid = this.value; if (!pid || !h.setDoc) return; h.setDoc(id, function(q){ q.pid = pid; q.projectId = pid; q.jobPickedBy = me(); q.jobPickedAt = nowIso(); }).then(function(q){ row.remove(); delete info[id]; paintBulk(); if (q && h.queue) h.queue(q, { again: true }); }); };
    var pj = row.querySelector('[data-gcdc-pickjob]'); if (pj) pj.onclick = function(){ row.querySelector('[data-gcdc-jobwrap]').hidden = false; pj.hidden = true; };
    var ts = row.querySelector('[data-gcdc-tosub]'); if (ts) ts.onclick = function(){ ts.disabled = true; fileToSub(d, x.sub, x.g).then(function(r){ x.done = true; paintRow(id); paintBulk(); toast('📁 ' + nm + ' → ' + subName(x.sub) + '’s documents', function(){ return r.undo().then(function(m){ x.done = false; paintRow(id); paintBulk(); return m; }); }); }); };
    row.querySelector('[data-gcdc-other]').onclick = function(){ row.querySelector('[data-gcdc-otherwrap]').hidden = false; this.hidden = true; };
    row.querySelector('[data-gcdc-othersub]').onchange = function(){ var sid = this.value; if (!sid) return; var sb = subsAll().filter(function(y){ return s(y.id) === sid; })[0]; if (!sb) return; x.sub = sb; x.why = 'you picked ' + subName(sb); x.g = x.g || { kind: 'other', label: 'Sub document', reader: '' }; paintRow(id); paintBulk(); };
  };
  L.forEach(function(d){
    var g = C() ? C().subCompany(s(d.name), '') : null, sm = subFor(d, ''), gen = C() ? C().generic(s(d.name), s(d.type)) : false;
    info[d.id] = { d: d, g: g, sub: sm ? sm.sub : null, why: sm ? sm.why : '', reading: gen && !g };
    paintRow(d.id);
  });
  paintBulk();
  /* generic names: read the paper first (the same reader as Post job files: its words, or the AI reader for a photo / scan) */
  L.filter(function(d){ return info[d.id].reading; }).reduce(function(pr, d){ return pr.then(function(){
    var x = info[d.id], ref = h.ensureRef ? h.ensureRef(d) : Promise.resolve(s(d.ref));
    return Promise.resolve(ref).then(function(rf){ if (!rf) return null; return post({ action: 'read', items: [{ ref: rf, name: s(d.name), mime: s(d.type) }] }); }).then(function(j){
      var r = j && j.ok && j.items && j.items[0], m = r && r.match, rd = r && r.read; x.reading = false; x.read = true;
      if (m) {
        var k = m.kind; x.g = k === 'coi' ? { kind: 'coi', label: 'Certificate of insurance', reader: 'coi' } : k === 'w9' ? { kind: 'w9', label: 'W-9', reader: 'w9' } : (C() ? C().subCompany(s(m.label) + ' ' + s(d.name), s(rd && rd.sub)) : null);
        if (!x.sub && m.sub && m.sub.id) { var sb = subsAll().filter(function(y){ return s(y.id) === s(m.sub.id); })[0]; if (sb) { x.sub = sb; x.why = s(m.sub.why) || 'read on the paper'; } }
        if (!x.sub && rd && rd.sub) { var sm2 = subFor({ name: rd.sub }, ''); if (sm2) { x.sub = sm2.sub; x.why = 'the paper names ' + subName(sm2.sub); } }
        if (!x.g && m.job && m.job.pid) { x.job = true; x.jobWhy = (m.label || 'A job paper') + ' · ' + s(m.job.why); }
      }
      paintRow(d.id); paintBulk();
    }, function(){ x.reading = false; x.read = true; paintRow(d.id); });
  }); }, Promise.resolve());
  return box;
}

W._gcDocClass = { cat: cat, lockWhy: lockWhy, moveTo: moveTo, cardFolder: cardFolder, paintFolders: paintFolders, recheck: recheck, needsJob: needsJob, fileToSub: fileToSub, subFor: subFor, toast: toast,
  state: function(){ return JSON.parse(JSON.stringify(STATE)); } };
try { console.log('[GC] 📂 document filing checks (patch DOCCLASS) — _gcDocClass'); } catch (e) {}
})(window);
