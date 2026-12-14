/* patch CUPLOAD — the Projects list's "❓ add contract amount" → 📄 Upload (owner 12/14: "clicking Upload does nothing").

   Root cause: the button did not open a file picker at all. It called window._gcPostDoc.open() (the generic "📄 Post job files"
   sheet) inside a try/catch that swallowed every failure without a word — when that sheet could not open for the signed-in person
   (its own role check, or an error while it built), the click did nothing but focus the button.

   Now 📄 Upload (window._gcCUpload.pick):
   · opens the phone's / computer's file picker right inside the click (PDF or a photo of the paper);
   · stores the file in the company file store (window._gcStoreFile) and files it on the job's Docs → Contracts folder — the same
     record shape the job file rows (FILEDL) read: { id, pid, cat: 'Contracts', name, ref, type, size, uploaded, uploadedAt, by };
   · runs the existing contract reader (FILEDL readContract → _gcCAmt.read) and shows the amount it found for a person to check:
     Save / ✏️ Edit / Cancel. Nothing is saved without Save. No amount found → "Couldn't read an amount — type it" with a blank box.
   Who: admin, office, PM / APM — by role (the list shows the button only to them). The buttons never open the job row.
   Console: _gcCUpload.state() */
(function(W, D){
'use strict';
if (W._gcCUpload) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
var ACCEPT = 'application/pdf,.pdf,image/*';
var STATE = { picks: 0, stored: 0, read: 0, found: 0, fails: 0, last: '' };
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function crm(){ return W._crm || {}; }
function warn(e){ try { console.warn('[GC contract upload]', e && e.message || e); } catch (x) {} }
function toast(m){
  try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {}
  try { var t = D.createElement('div'); t.setAttribute('role', 'status'); t.setAttribute('data-gccu-toast', '1'); t.textContent = m;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483600;background:#1f2937;color:#fff;padding:10px 16px;border-radius:10px;font:14px/1.4 Inter,Arial,sans-serif;max-width:calc(100vw - 32px);box-sizing:border-box';
    D.body.appendChild(t); ST.call(W, function(){ t.remove(); }, 4500); } catch (e) {}
}
function proj(pid){ pid = s(pid); return arr(crm().projects).filter(function(p){ return p && s(p.id) === pid; })[0] || null; }
function myName(){
  try { var u = W._gcMeUser && W._gcMeUser(); if (u && s(u.name)) return s(u.name); } catch (e) {}
  try { return s(localStorage.getItem('grayco_user')) || s(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; }
}
function rid(){ return 'doc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function idb(k){ try { return Promise.resolve(W.idbGet ? W.idbGet(k) : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return Array.isArray(v) ? v : null; }, function(){ return null; }); } catch (e) { return Promise.resolve(null); } }
/* the same write path the other modules use for a job document (React state, the in-memory copy, this computer, the cloud) */
function addDoc(d){
  var put = function(l){ var a = arr(l).slice(); if (!a.some(function(x){ return x && s(x.id) === s(d.id); })) a.unshift(d); return a; };
  try { if (typeof W._setProjectDocs === 'function') W._setProjectDocs(function(prev){ return put(prev); }); } catch (e) { warn(e); }
  try { if (W._crm) W._crm.projectDocs = put(crm().projectDocs); } catch (e) {}
  try { if (Array.isArray(W._gcProjectDocs)) W._gcProjectDocs = put(W._gcProjectDocs); } catch (e) {}
  return idb('projectDocs').then(function(v){
    var next = put(v || crm().projectDocs);
    try { if (W.idbSet) W.idbSet('projectDocs', next); } catch (e) {}
    try { if (W._gcApplySync) W._gcApplySync('projectDocs', next); } catch (e) {}
    try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {}
  });
}
var NOAMT = 'Couldn’t read an amount — type it';
/* dress the reader's box: an ✏️ Edit button, and the plain "Couldn't read an amount" line when it found none */
function dress(rd){
  var m = D.getElementById('gcfdl-modal'); if (!m) return;
  m.setAttribute('data-gccu', '1');
  var inp = m.querySelector('[data-gcfdl-amt]'), acts = m.querySelector('.acts'), save = m.querySelector('[data-gcfdl-save]');
  var found = !!(rd && !rd.unsure && +rd.amount > 0);
  if (!found) {
    var body = m.querySelector('[data-gcfdl-body]'), p = D.createElement('p');
    p.setAttribute('data-gccu-noamt', '1'); p.style.cssText = 'margin:0 0 6px;color:#b45309;font-weight:700'; p.textContent = NOAMT;
    if (body) body.insertBefore(p, body.firstChild);
    if (inp) { inp.value = ''; try { inp.focus(); } catch (e) {} }
  }
  if (inp && acts && save && !m.querySelector('[data-gccu-edit]')) {
    var ed = D.createElement('button'); ed.type = 'button'; ed.className = 'gcfdl-b'; ed.setAttribute('data-gccu-edit', '1'); ed.textContent = '✏️ Edit';
    ed.onclick = function(){ inp.readOnly = false; try { inp.focus(); inp.select(); } catch (e) {} };
    acts.insertBefore(ed, save);
  }
  if (save) save.textContent = 'Save';
}
function readIt(pid, d){
  var F = W._gcFileDl;
  if (!F || typeof F.readContract !== 'function') { toast('✅ ' + d.name + ' is on the job (Contracts). ' + NOAMT + ' on the job.'); return Promise.resolve(null); }
  STATE.read++;
  return Promise.resolve(F.readContract(pid, d.id)).then(function(rd){
    if (rd && !rd.unsure && +rd.amount > 0) STATE.found++;
    if (rd) dress(rd);
    else if (!D.getElementById('gcfdl-modal')) toast('\u2705 ' + d.name + ' is on the job (Contracts). ' + NOAMT + ' on the job.');
    return rd;
  });
}
function upload(pid, f){
  var p = proj(pid);
  if (!p) { toast('That job is not loaded — reload the CRM and try again.'); return Promise.resolve(null); }
  if (typeof W._gcStoreFile !== 'function') { toast('Uploading is not ready yet — reload the CRM and try again.'); return Promise.resolve(null); }
  toast('Uploading ' + (f.name || 'the contract') + '…');
  return Promise.resolve(W._gcStoreFile(f, { kind: 'doc', pid: s(pid), name: f.name || 'Contract.pdf' })).then(function(meta){
    if (!meta || !meta.ref) throw new Error('the file store did not answer');
    var at = new Date().toISOString();
    var d = { id: rid(), pid: s(pid), cat: 'Contracts', name: f.name || 'Contract.pdf', ref: meta.ref, type: meta.type || f.type || '', size: meta.size || f.size || 0,
      hash: meta.hash || '', uploaded: at.slice(0, 10), uploadedAt: at, by: myName(), createdAt: at, updatedAt: at, savedAt: at, via: 'projects-list-upload' };
    /* a person confirms this paper's amount: the automatic readers leave it alone (no fill without Save) */
    d.docRead = { at: at, by: d.by, via: 'projects-list-upload', kind: 'contract' }; d.docFilled = true;
    STATE.stored++; STATE.last = d.id;
    return hold(p, d).then(function(){ return addDoc(d); }).then(function(){ return readIt(s(pid), d); });
  }).catch(function(e){ STATE.fails++; warn(e); toast('Could not upload ' + (f.name || 'the file') + ' (' + s(e && e.message || e) + ').'); return null; });
}
/* the Projects list's contract reader (_gcCAmt, patch CAMT2): this paper is "not sure — waiting for a person" from the start, so it
   never fills the contract by itself (here or on the server); the box's Save goes through its own Enter amount (logged, ↩ Undo) */
function hold(p, d){
  if (typeof W._gcxPatchJob !== 'function') return Promise.resolve(false);
  var RV = (W._gcCAmt && +W._gcCAmt.RV) || 3, got = {};
  got[d.id] = { u: 1, w: 'uploaded \u2014 waiting for a person to confirm the amount', sig: 1, at: d.uploadedAt, v: RV, via: 'cupload', sv: { st: 'skip', why: 'a person confirms it', at: d.uploadedAt } };
  return Promise.resolve(W._gcxPatchJob(s(p.id), { contractDocReads: Object.assign({}, (proj(p.id) || p).contractDocReads || {}, got) }, 'contract paper uploaded: ' + d.name)).catch(function(e){ warn(e); return false; });
}
/* called straight from the button's click: the picker must open inside that same tap (phones block it otherwise) */
function pick(pid){
  STATE.picks++;
  var old = D.querySelector('input[data-gccu-input]'); if (old) old.remove();
  var inp = D.createElement('input'); inp.type = 'file'; inp.accept = ACCEPT; inp.setAttribute('data-gccu-input', s(pid));
  inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
  inp.addEventListener('click', function(e){ e.stopPropagation(); });
  inp.onchange = function(){ var f = inp.files && inp.files[0]; inp.remove(); if (f) upload(pid, f); };
  D.body.appendChild(inp);
  try { inp.click(); } catch (e) { warn(e); toast('Could not open the file picker — open the job and add the contract under Docs.'); }
  return inp;
}
W._gcCUpload = { pick: pick, upload: upload, state: function(){ return Object.assign({}, STATE); } };
try { console.log('[GC] 📄 Projects list Upload: file picker → Contracts → read the amount → a person confirms (patch CUPLOAD) — _gcCUpload.state()'); } catch (e) {}
})(window, document);
