/* __GC_PATCH_ESTSIGNED__ — A SAVED ESTIMATE CAN BE CHANGED UNTIL IT IS SIGNED; THEN IT IS A CHANGE ORDER (owner 12/22).
   "once the estimate is created, saved … be able to edit that direct estimate if not signed yet from the pdf or from the estimate saved
   buttons … if it's signed I have to do a change order to add something. All estimates that are signed automatically take place in the
   estimate saved area as a signed estimate and archives the previous document that wasn't signed" · "when customer signs in portal or we
   put document in that was signed then it should replace".
   • SIGNED = the customer signed it in the portal (gc_sign_requests, kind estimate) · a signed copy is on the job (signedrep-core's
     signedEstId / estimateId) · the estimate's own signed marks. An ↩ Undo of the job's signing after that date wins.
   • NOT SIGNED: ✏ Edit on the saved list, the job's estimate card, the PDF viewers and the phone's estimate page — the same estimate, not a copy.
   • SIGNED: the lists say Signed, the PDF buttons open the SIGNED copy, the builder shows it to look at only (nothing saves over it) with
     🔁 Change order. Its other unsigned versions made before the signature are archived (signedReplacedBy — kept, never deleted; 🗄 on the card).
   • The unsigned PDFs are archived by the signed-copies rule (signedrep-core.js), on every portal by docver-core.js.
   No timers that call the cloud, no pop-up dialogs, nothing is sent from here. API: window._gcEstSigned */
(function(){
'use strict';
if (window.__GC_PATCH_ESTSIGNED__) return; window.__GC_PATCH_ESTSIGNED__ = true;
var W = window, D = document;
function later(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC ESTSIGNED]', e && e.message || e); } catch (x) {} }
function ts(v){ return Date.parse(s(v)) || 0; }
function day(v){ v = s(v); if (!v) return ''; var d = new Date(v.length === 10 ? v + 'T12:00:00' : v); return isFinite(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''; }
function crm(){ return W._crm || {}; }
function toast(t){ try { if (W._gcToast) return W._gcToast(t); } catch (e) {} }
function builder(){ try { return typeof estimates !== 'undefined' && Array.isArray(estimates) ? estimates : []; } catch (e) { return []; } }
function docs(){ var d = arr(W._gcProjectDocs); return d.length ? d : arr(crm().projectDocs); }
function stamp(e){ var a = s(e.updatedAt), b = s(e.savedAt); return a > b ? a : b; }
function all(){ var by = {}; [crm().estimates, W._gcEstimatesState, builder()].forEach(function(L){ arr(L).forEach(function(e){ if (!s(e.id)) return; var o = by[e.id]; if (!o || stamp(e) > stamp(o)) by[e.id] = e; }); }); return by; }
function byId(id){ id = s(id); return id ? all()[id] || null : null; }
function proj(pid){ pid = s(pid); return pid ? arr(crm().projects).filter(function(p){ return s(p.id) === pid; })[0] || null : null; }
function jobOf(e){ return proj(e.pid || e.projectId || e.jobId) || arr(crm().projects).filter(function(p){ return s(p.estimateId) === s(e.id) || s(p._lastEstId) === s(e.id); })[0] || null; }
function me(){ try { var m = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()), u = arr(crm().users).filter(function(x){ return m && low(x.email) === m; })[0]; return s(u && u.name) || m || 'GrayCo'; } catch (e) { return 'GrayCo'; } }
/* who changes estimates: the roles that make them (by role) */
function can(){ try { if (W._gcESTGROUP && W._gcESTGROUP.canPick) return !!W._gcESTGROUP.canPick(); } catch (e) {} return false; }

/* ── signed? ── */
var REQS = [], IX = null, Q = null;
function index(){
  var d = docs(); if (IX && IX.d === d && IX.r === REQS) return IX;
  var req = {}, doc = {}, SR = W.GCSignedRep;
  REQS.forEach(function(r){ if (low(r.kind) === 'estimate' && r.status === 'signed' && r.signed && s(r.refId)) { var o = req[s(r.refId)]; if (!o || s(r.signed.at) > s(o.signed.at)) req[s(r.refId)] = r; } });
  d.forEach(function(x){ if (x.deleted === true || x.docArchived === true || !(s(x.ref) || s(x.url) || s(x.dataUrl))) return;
    var id = s(x.signedEstId) || (SR && SR.estSigned && SR.estSigned(x) ? s(x.estimateId) : ''); if (!id) return; var o = doc[id]; if (!o || s(x.signedAt || x.uploadedAt) > s(o.signedAt || o.uploadedAt)) doc[id] = x; });
  return (IX = { d: d, r: REQS, req: req, doc: doc });
}
function info(e){
  if (e && typeof e !== 'object') e = byId(e); if (!e || !s(e.id)) return null;
  var ix = index(), r = ix.req[s(e.id)], d = ix.doc[s(e.id)] || (r ? ix.d.filter(function(x){ return s(x.ref) === s(r.signed.docRef) && x.deleted !== true; })[0] : null);
  var rec = e.customerSigned === true || low(e.contractStatus) === 'signed' || !!s(e.signedAt) || !!s(e.contractSignedAt) || /^(signed|accepted)$/i.test(s(e.status));
  if (!r && !d && !rec) return null;
  var at = r ? s(r.signed.at) : s(e.contractSignedAt || e.signedAt) || s(d && (d.signedAt || d.signedCopyAt || d.uploadedAt));
  var p = jobOf(e), U = p ? Math.max(ts(p.contractSignUndoneAt), ts(p.contractSignUndone && p.contractSignUndone.at)) : 0; if (U && ts(at) <= U) return null;
  var ref = s(d && d.ref) || s(r && r.signed.docRef) || s(e.signedDocRef);
  return { id: s(e.id), at: at, by: r ? s(r.signed.name) : s(e.signedBy) || s(d && d.signedBy), via: r ? 'portal' : d ? 'copy' : 'mark', ref: ref, doc: d || (ref ? { ref: ref, name: s(r && r.signed.docName) || 'Signed estimate.pdf', type: 'application/pdf' } : null) };
}
function is(e){ return !!info(e); }
function line(g){ return '✍️ Signed' + (g.by ? ' by ' + g.by : '') + (day(g.at) ? ' · ' + day(g.at) : ''); }

/* ── doors ── */
function openSigned(id){
  var g = info(id); if (!g) return false;
  if (!g.doc) { toast('Marked signed — the signed paper is not on file. 📎 Upload it on the job.'); return false; }
  var o = { ref: s(g.doc.ref), data: s(g.doc.dataUrl || g.doc.url), name: s(g.doc.name) || 'Signed estimate.pdf', type: s(g.doc.type) || 'application/pdf' };
  if (W._gcViewer && W._gcViewer.open) { W._gcViewer.open(o); return true; }
  if (W._gcEstPdf && W._gcEstPdf.showPdf) { W._gcEstPdf.showPdf({ ref: o.ref, name: o.name }); return true; }
  return false;
}
function changeOrder(id){
  var e = byId(id), p = e && jobOf(e); if (!p) { toast('Link the estimate to its job first — a change order belongs to the job.'); return false; }
  if (!W.gcAddCO || !W.gcAddCO.open) { toast('The change order form is still loading — try again in a moment.'); return false; }
  W.gcAddCO.open(p.id, p.name, p.autoPO || p.po, p.client, p.pm); return true;
}
function edit(id){
  var e = byId(id); if (!e) return false; closeViews();
  if (W._gcJobEst && W._gcJobEst.edit && W._gcQuickEst && W._gcQuickEst.want && W._gcQuickEst.want()) return W._gcJobEst.edit(id);   /* a phone: the form that made it */
  if (W._gcEST3 && W._gcEST3.open) { W._gcEST3.open(s(id)); return true; } return false;
}
function closeViews(){ ['gc-estpdf-view', 'gc-est-pdfview', 'gc-estpdf-vers'].forEach(function(k){ var o = D.getElementById(k); if (o) o.remove(); }); }
var CUR = '';
function viewerBtn(id){ id = s(id) || CUR; var e = byId(id); if (!e || !can()) return ''; var st = 'border:none;border-radius:6px;padding:8px 12px;font-weight:700;cursor:pointer;min-height:36px;';
  return is(e) ? '<button type="button" data-gces="co" data-id="' + esc(id) + '" style="' + st + 'background:#fff;color:#111">🔁 Change order</button>' : '<button type="button" data-gces="edit" data-id="' + esc(id) + '" style="' + st + 'background:#16a34a;color:#fff">✏ Edit estimate</button>'; }

/* ── the job's estimate card (patch ESTPDF's slot) of a signed estimate → true when it is drawn here ── */
function olderOf(id){ var m = all(); return Object.keys(m).map(function(k){ return m[k]; }).filter(function(e){ return s(e.signedReplacedBy) === s(id) && e.deleted !== true; }); }
function paintCard(el, id){
  var e = byId(id), g = e && info(e); if (!g) return false;
  var old = olderOf(id), open = el.__old === true, edited = g.via === 'portal' && ts(e.savedAt) > 0 && e.signedDiffers === true;
  var h = (g.doc ? '<button type="button" class="gcep-pdf" data-gces="open" data-id="' + esc(id) + '">✍️ Signed estimate</button>' : '') + '<span class="m" data-gces-line>' + esc(line(g)) + '</span>' +
    (can() ? '<button type="button" class="gcep-sm" data-gces="co" data-id="' + esc(id) + '" style="font-weight:700">🔁 Change order</button>' : '') + '<button type="button" class="gcep-sm" data-gces="look" data-id="' + esc(id) + '">👁 See the lines</button>' +
    (!g.doc && can() ? '<button type="button" class="gcep-sm" data-gces="unmark" data-id="' + esc(id) + '">↩ Not signed yet</button>' : '') +
    (edited ? '<div class="w" style="flex-basis:100%">⚠ The lines were changed after the copy the customer signed went out — the signed PDF is what counts.</div>' : '') +
    (old.length ? '<div style="flex-basis:100%"><button type="button" class="gcep-sm" data-gces="old">🗄 ' + old.length + ' unsigned version' + (old.length === 1 ? '' : 's') + ' archived ' + (open ? '▴' : '▾') + '</button>' + (open ? old.map(function(x){ return '<div class="m" style="margin-top:6px">' + esc(s(x.name) || 'Estimate') + (can() ? ' <button type="button" class="gcep-sm" data-gces="back" data-id="' + esc(x.id) + '">↩ Bring back</button>' : '') + '</div>'; }).join('') : '') + '</div>' : '');
  el.className = 'gcep-slot'; if (el.__h !== h) { el.__h = h; el.innerHTML = h; }
  el.onclick = function(ev){ var b = ev.target.closest('[data-gces="old"]'); ev.stopPropagation(); if (b) { el.__old = !open; paintCard(el, id); return; } act(ev); };
  return true;
}

/* ── the builder: a signed estimate is there to look at ── */
function paintBuilder(e){
  var w = D.getElementById('gc-est-wrap'); if (!w) return false;
  var g = e ? info(e) : null, b = D.getElementById('gc-es-lock'), bar = D.getElementById('gc-est-bar');
  if (bar) Array.prototype.forEach.call(bar.querySelectorAll('[data-a="send"],[data-a="del"],[data-sendbid]'), function(x){ x.style.display = g ? 'none' : ''; });   /* a signed one is not sent again or deleted from here */
  if (!g) { if (b) b.remove(); if (w.__es) { w.inert = false; w.__es = ''; } return false; }
  var key = [g.id, g.at, !!g.doc, can()].join('|'); if (b && b.__k === key && w.inert) return true;
  if (!b) { b = D.createElement('div'); b.id = 'gc-es-lock'; b.setAttribute('data-gc-keep', '1'); b.setAttribute('role', 'status'); w.parentNode.insertBefore(b, w); }
  b.__k = key; w.inert = true; w.__es = g.id;
  b.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:#dcfce7;color:#14532d;border:1px solid #86efac;border-radius:12px;padding:12px 14px;margin:10px 12px;font:600 14px Inter,Arial,sans-serif;position:sticky;top:0;z-index:5';
  var bs = 'min-height:40px;border-radius:9px;padding:8px 14px;font:700 14px Inter,Arial,sans-serif;cursor:pointer;border:1px solid #166534;';
  b.innerHTML = '<div style="flex:1;min-width:200px"><b>' + esc(line(g)) + '</b><div style="font-weight:500;font-size:13px">To look at only. To add or change something, make a change order.</div></div>' +
    (can() ? '<button type="button" data-gces="co" data-id="' + esc(g.id) + '" style="' + bs + 'background:#166534;color:#fff">🔁 Change order</button>' : '') +
    (g.doc ? '<button type="button" data-gces="open" data-id="' + esc(g.id) + '" style="' + bs + 'background:#fff;color:#166534">📄 Signed copy</button>' : can() ? '<button type="button" data-gces="unmark" data-id="' + esc(g.id) + '" style="' + bs + 'background:#fff;color:#166534">↩ Not signed yet</button>' : '');
  return true;
}

/* ── the records ── */
function setEst(id, ch){
  var at = new Date().toISOString(), put = function(L){ return (Array.isArray(L) ? L : []).map(function(x){ return x && s(x.id) === s(id) ? Object.assign({}, x, ch, { updatedAt: at }) : x; }); };
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('signed estimate'); } catch (e) {} later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
  var done = false;
  try { if (typeof W._gcSetEstimates === 'function') { W._gcSetEstimates(function(p){ return put(p); }); done = true; } } catch (e) { warn(e); }
  try { if (Array.isArray(crm().estimates)) W._crm.estimates = put(crm().estimates); } catch (e) {}
  try { if (Array.isArray(W._gcEstimatesState)) W._gcEstimatesState = put(W._gcEstimatesState); } catch (e) {}
  try { var b = builder(); b.forEach(function(x, i){ if (x && s(x.id) === s(id)) b[i] = put([x])[0]; }); } catch (e) {}
  try { if (W._gcESTGROUP && W._gcESTGROUP._flush) W._gcESTGROUP._flush(); } catch (e) {}
  return Promise.resolve(W.idbGet ? W.idbGet('estimates') : null).then(function(v){ if (!Array.isArray(v)) return; var n = put(v); return Promise.resolve(W.idbSet('estimates', n)).then(function(){ if (!done && W._gcApplySync) W._gcApplySync('estimates', n); if (W._supaUpsert) W._supaUpsert('estimates', n); }); }).catch(warn);
}
var NEW_DAYS = 14;   /* an older signature is shown as signed everywhere but its record is left alone (no late "order materials" for old jobs) */
function rootOf(e){ return s(e.versionOf) || s(e.id); }
function sync(){
  if (Q) return Q;
  Q = Promise.resolve(W.idbGet ? W.idbGet('gc_sign_requests') : null).catch(function(){ return null; }).then(function(v){
    if (Array.isArray(v)) { REQS = arr(v); IX = null; }
    if (!can()) return 0;
    var m = all(), ix = index(), ids = {}, n = 0, work = [];
    Object.keys(ix.req).concat(Object.keys(ix.doc)).forEach(function(k){ ids[k] = 1; });
    Object.keys(m).forEach(function(k){ if (s(m[k].signedAt) || m[k].customerSigned === true) ids[k] = 1; });
    Object.keys(ids).forEach(function(id){
      var e = m[id], g = e && e.deleted !== true && !/^draft_/.test(id) ? info(e) : null; if (!g || !g.at) return;
      if (e.customerSigned !== true && Date.now() - ts(g.at) < NEW_DAYS * 864e5) {
        var sent = (Array.isArray(e.sentPdfs) ? e.sentPdfs : []).slice(-1)[0], cs = W._gcEstPdf && W._gcEstPdf.contentSig;
        work.push([id, { status: 'Signed', contractStatus: 'signed', customerSigned: true, signedAt: g.at, contractSignedAt: g.at, signedBy: g.by, signedVia: g.via === 'portal' ? 'portal' : 'signed copy', signedDocRef: g.ref, statusBefore: s(e.status), noSend: true, estinNow: false,
          signedDiffers: !!(cs && sent && sent.contentSig && cs(e) !== sent.contentSig) }]);
      }
      Object.keys(m).forEach(function(k){ var o = m[k];
        if (k === id || rootOf(o) !== rootOf(e) || o.deleted === true || s(o.signedReplacedBy) || o.signedTwinKeep === true || info(o)) return;
        if (ts(o.createdAt || o.firstSavedAt || o.savedAt || o.date) > ts(g.at)) return;   /* made after the signature: its own work */
        work.push([k, { signedReplacedBy: id, _supersededBy: id, signedReplacedAt: new Date().toISOString(), archivedWhy: 'its signed version took its place' }]);
      });
    });
    return work.reduce(function(pr, w){ return pr.then(function(){ n++; return setEst(w[0], w[1]); }); }, Promise.resolve()).then(function(){ if (n) repaint(); return n; });
  }).then(function(x){ Q = null; return x; }, function(e){ Q = null; warn(e); return 0; });
  return Q;
}
function repaint(){ IX = null; Array.prototype.forEach.call(D.querySelectorAll('.gcep-slot[data-est]'), function(el){ el.__h = ''; try { W._gcEstPdf.paintSlot(el, el.getAttribute('data-est'), el.getAttribute('data-pid')); } catch (e) {} }); }
function unmark(id){ var e = byId(id), g = e && info(e); if (!g || g.doc || !can()) return; var st = s(e.statusBefore); setEst(id, { status: st && !/^(signed|accepted|won)$/i.test(st) ? st : 'Sent', contractStatus: '', customerSigned: false, signedAt: '', contractSignedAt: '', signedBy: '', noSend: false, signUnmarkedBy: me() }).then(function(){ IX = null; paintBuilder(byId(id)); repaint(); toast('↩ Not signed — it can be edited again.'); }); }
function act(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-gces]') : null; if (!b) return; var a = b.getAttribute('data-gces'), id = b.getAttribute('data-id'); if (!id) return;
  ev.preventDefault(); ev.stopPropagation();
  if (a === 'edit') edit(id); else if (a === 'open') openSigned(id); else if (a === 'co') { closeViews(); changeOrder(id); } else if (a === 'look') { closeViews(); if (W._gcEST3) W._gcEST3.open(id); }
  else if (a === 'unmark') unmark(id); else if (a === 'back') setEst(id, { signedReplacedBy: '', _supersededBy: '', signedTwinKeep: true }).then(repaint);
}
D.addEventListener('click', act);
D.addEventListener('gc:contract-signed', function(){ later(sync, 800); });
var tries = 0; (function first(){ if (arr(crm().estimates).length && arr(crm().projects).length) { later(sync, 4000); return; } if (++tries < 60) later(first, 2000); })();   /* this page only */
W._gcEstSigned = { info: info, is: is, line: line, open: openSigned, changeOrder: changeOrder, edit: edit, can: can, sync: sync, paintCard: paintCard, paintBuilder: paintBuilder, viewerBtn: viewerBtn, cur: function(id){ CUR = s(id); }, older: function(id){ return olderOf(id).map(function(e){ return s(e.id); }); } };
})();
