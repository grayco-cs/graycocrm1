/* __GC_PATCH_JOBEST__ — 📐 ESTIMATE on a job, on the phone: the job's estimates and signed contracts as they were (owner 12/15).
   "On projects in your phone the estimate button should pull up your estimates and signed contracts in original form and also a
   button to make a new estimate and be a different version or added estimate / change order"
   • Where: the job page's 📐 Estimate tile (patch FIELD's tool registry 'est' — FIELDMORE's tile, the job card) and FIELDSIMPLE's
     📐 Estimate button. A job with nothing on file (no estimate, no signed contract) — or only one unsent draft — keeps the 📐 New estimate door as before
     (it resumes that draft).
   • The page (one light sheet, big touch targets):
       ESTIMATES — every estimate of the job (patch ESTGROUP's one-entry-per-job list): name / number, version, status (draft / sent /
         approved / signed), date, total. A tap opens it in its ORIGINAL form: the signed copy on file (Files & Docs, Contracts) → the
         exact PDF that was sent (patch ESTPDF's stored versions, All versions there) → the uploaded paper (its own file) → else the
         estimate's paper view, read-only (patch ESTPDF's proposalHtml — the customer copy the send makes) in the CRM's viewer.
       SIGNED CONTRACTS — the job's signed papers (portal e-sign copies, ✍️ signed contract uploads, Contracts in Files & Docs), opened
         as the file itself (window._gcViewer).
       ＋ NEW — "New version of <estimate>" (a copy as a held draft: v2, v3 …, linked by versionOf / versionFrom; the original is never
         changed), "Added estimate" (FIELDDOCS' 📐 New estimate for this job), "Change order" (the job's existing 🔁 Change order tool).
   • Who: the roles that make estimates (FIELDDOCS canEstimate — by role, never by name); everyone else keeps the tile's old door.
   • Nothing is sent, posted or e-mailed from here; a new version is a held draft (estinHold). No timers, no pop-up dialogs.
   Kill switch (this device): localStorage gc_jobest_off = "1".
   API: window._gcJobEst = { want(pid), open(pid), close(), list(pid), contracts(pid), newVersion(estId), state() } */
(function(){
'use strict';
if (window.__GC_PATCH_JOBEST__) return; window.__GC_PATCH_JOBEST__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function money(n){ return '$' + (Math.round(num(n) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(), p = function(n){ return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
function day(v){ v = s(v); if (!v) return ''; var d = new Date(v.length === 10 ? v + 'T12:00:00' : v); return isFinite(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : v.slice(0, 10); }
function warn(e){ try { console.warn('[GC JOBEST]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
var S = { opens: 0, versions: [], last: '', made: {} };

function off(){ try { return localStorage.getItem('gc_jobest_off') === '1'; } catch (e) { return false; } }
function toast(t){ try { if (typeof W._gcToast === 'function') return W._gcToast(t); } catch (e) {}
  var el = D.getElementById('gc-jobest-toast'); if (!el) { el = D.createElement('div'); el.id = 'gc-jobest-toast'; el.setAttribute('role', 'status'); el.setAttribute('data-gc-keep', '1'); D.body.appendChild(el); }
  el.style.cssText = 'position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);background:#1f2937;color:#fff;padding:11px 16px;border-radius:12px;z-index:2147483450;font:600 14px Inter,Arial,sans-serif;max-width:92vw';
  el.textContent = t; el.style.display = 'block'; later(function(){ el.style.display = 'none'; }, 4500); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meName(){ var m = myEmail(), u = arr(C().users).filter(function(x){ return m && low(x.email) === m; })[0]; return u ? s(u.name) : (m || 'GrayCo'); }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }

/* ── the lists ── */
function proj(pid){ pid = s(pid); if (!pid) return null; return arr(C().projects).filter(function(p){ return s(p.id) === pid; })[0] || (W._gcCurrentJob && s(W._gcCurrentJob.id) === pid ? W._gcCurrentJob : null); }
function builderEsts(){ try { return typeof estimates !== 'undefined' && Array.isArray(estimates) ? estimates : []; } catch (e) { return []; } }
function stamp(e){ var a = s(e && (e.updatedAt || e.updated_at)), b = s(e && e.savedAt); return a > b ? a : b; }
function allEsts(){
  var by = {};
  [arr(C().estimates), arr(W._gcEstimatesState), arr(builderEsts()), Object.keys(S.made).map(function(k){ return S.made[k]; })].forEach(   /* + a version made here, until the app's lists hand it back */
  function(L){ L.forEach(function(e){ if (!s(e.id)) return; var o = by[e.id]; if (!o || stamp(e) > stamp(o)) by[e.id] = e; }); });
  return by;
}
function dead(id){
  try { if (W._gcxDeadIds) { var m = W._gcxDeadIds('estimates') || {}; if (m[id]) return true; } } catch (e) {}
  try { return !!(W._gcIsTombstoned && W._gcIsTombstoned('estimates', id)); } catch (e) { return false; }
}
function realEst(e){ return !!e && !/^draft_/.test(s(e.id)) && !e._promotedTo && !e._supersededBy && e.deleted !== true && e._deleted !== true && !e.isTemplate && low(e.status) !== 'template' && !dead(s(e.id)); }
function pidOf(e){ return s(e && (e.pid || e.jobId || e.projectId)); }
/* the job's estimates: patch ESTGROUP's group for the job (its own fold / dead rules) — else the same rule here */
function jobEsts(pid){
  var by = allEsts(), out = [];
  try { var EG = W._gcESTGROUP; if (EG && typeof EG.group === 'function') { if (EG._flush) EG._flush(); out = arr(EG.group('p:' + s(pid))).map(function(i){ return by[s(i.id)]; }).filter(Boolean); } } catch (e) { warn(e); out = []; }
  if (!out.length) out = Object.keys(by).map(function(k){ return by[k]; }).filter(function(e){ return pidOf(e) === s(pid); });
  return out.filter(realEst);
}
function docs(){ var d = arr(W._gcProjectDocs); if (!d.length) d = arr(C().projectDocs); return d; }
function docGone(d){ return !d || d.deleted === true || d._deleted === true || d.archived === true || !!s(d.archivedAt) || !!s(d.supersededBy) || d.portalHide === true; }
function docOf(d, pid){ return s(d.pid || d.projectId) === s(pid); }
function isSignedDoc(d){
  if (low(d.cat) === 'change orders' || /^change order/i.test(s(d.name))) return false;
  if (d.signed === true || d.customerSigned === true || /^(portal-signature|estin-signed)$/.test(s(d.source))) return true;
  return d.cat === 'Contracts' && /sign|contract|agreement/i.test(s(d.name));
}
function contracts(pid){
  return docs().filter(function(d){ return docOf(d, pid) && !docGone(d) && (s(d.ref) || s(d.dataUrl) || s(d.url)) && isSignedDoc(d); })
    .sort(function(a, b){ return s(b.signedAt || b.uploadedAt || b.uploaded).localeCompare(s(a.signedAt || a.uploadedAt || a.uploaded)); });
}
function lock(e){ try { return W._gcEstSigned ? W._gcEstSigned.info(e) : null; } catch (x) { return null; } }   /* patch ESTSIGNED */
function signedDocFor(e){ var g = lock(e); if (g && g.doc) return g.doc; var ids = {}; [e.id, e.estBuilderId].forEach(function(x){ if (s(x)) ids[s(x)] = 1; }); return docs().filter(function(d){ return ids[s(d.estimateId)] && !docGone(d) && s(d.ref) && isSignedDoc(d); })[0] || null; }
function sentVersions(e){ try { return W._gcEstPdf && W._gcEstPdf.versions ? arr(W._gcEstPdf.versions(e)) : []; } catch (x) { return []; } }
function statusOf(e){
  var st = low(e.status); if (lock(e)) return 'signed';
  if (/sign|contract|won|accept|award/.test(st) || e.customerSigned === true || s(e.signedAt) || s(e.contractSignedAt)) return 'signed';
  if (/approv/.test(st)) return 'approved';
  if (/lost|declin|reject|cancel|void/.test(st)) return 'lost';
  if (/sent|submit|pending|portal/.test(st) || sentVersions(e).length || s(e.sentDate) || s(e.portalPostedAt)) return 'sent';
  return 'draft';
}
function totalOf(e){
  var v = num(e.totalCharge) || num(e.total) || num(e.quoteTotal) || num(e.priceVal) || num(e.amount);
  if (!v) { try { if (W._gcEstimateInfo) v = num((W._gcEstimateInfo(e) || {}).total); } catch (x) {} }
  return v;
}
function verN(e){ return Math.max(1, Math.floor(num(e.version)) || 1); }
function rootOf(e){ return s(e.versionOf) || s(e.id); }
function baseName(e){ return (s(e.name) || s(e.num) || 'Estimate').replace(/\s+—\s+v\d+$/i, ''); }
function whenOf(e, st){
  var c = sentVersions(e).slice(-1)[0];
  if (st === 'signed') return s(e.signedAt || e.contractSignedAt) || s(c && c.sentAt) || s(e.date);
  if (st === 'sent' || st === 'approved') return s(c && (c.sentAt || c.heldAt)) || s(e.sentDate || e.portalPostedAt) || s(e.date);
  return s(e.date || e.created || e.createdAt || e.savedAt);
}
/* the original form of one estimate: what it is and how it opens */
function origOf(e){
  var sd = signedDocFor(e); if (sd) return { kind: 'signed', label: '✍️ Signed copy', doc: sd };
  if (sentVersions(e).length) return { kind: 'sent', label: '📄 PDF that was sent' };
  if (s(e.sourceRef)) return { kind: 'upload', label: '📎 Uploaded paper' };
  return { kind: 'paper', label: '👁 Paper view (not sent yet)' };
}
function list(pid){
  var L = jobEsts(pid).map(function(e){ var st = statusOf(e), o = origOf(e); return { id: s(e.id), name: s(e.name) || s(e.num) || 'Estimate', num: s(e.num || e.estNum || e.po), version: verN(e), root: rootOf(e), versionFrom: s(e.versionFrom), status: st, locked: !!lock(e), at: whenOf(e, st), total: totalOf(e), orig: o.kind, origLabel: o.label }; });
  var rootAt = {}; L.forEach(function(x){ var a = s(x.at); if (!rootAt[x.root] || a > rootAt[x.root]) rootAt[x.root] = a; });
  return L.sort(function(a, b){ return a.root === b.root ? b.version - a.version : s(rootAt[b.root]).localeCompare(s(rootAt[a.root])); });
}
/* something to pull up: a signed contract, a sent / signed estimate, or more than one estimate. A lone unsent draft keeps the old door
   (the 📐 New estimate form resumes it — patch PHONEEST / QUICKEST "reopening 📐 Estimate resumes the draft") */
function hasAny(pid){ var L = jobEsts(pid); return contracts(pid).length > 0 || L.length > 1 || L.some(function(e){ return statusOf(e) !== 'draft'; }); }

/* ── who ── */
function canEst(pid){
  try { if (W._gcFieldDocs && typeof W._gcFieldDocs.canEstimate === 'function') return !!W._gcFieldDocs.canEstimate(s(pid)); } catch (e) {}
  return isAdmin();
}
function want(pid){ return !off() && !!proj(pid) && canEst(pid) && hasAny(pid); }

/* ── open the original ── */
function viewer(o){ if (W._gcViewer && typeof W._gcViewer.open === 'function') return W._gcViewer.open(o); if (W._gcEstPdf && W._gcEstPdf.showPdf && o.ref) return W._gcEstPdf.showPdf({ ref: o.ref, name: o.name }); toast('The file viewer is not on this phone yet.'); return null; }
function openDoc(d){ return viewer({ ref: s(d.ref), data: s(d.dataUrl || d.url), name: s(d.name) || 'Signed contract.pdf', type: s(d.type) || 'application/pdf' }); }
function openOrig(id){
  var e = allEsts()[s(id)]; if (!e) { toast('That estimate is not on this phone.'); return null; }
  var o = origOf(e); S.last = o.kind;
  /* patch ESTPDFOPEN: the same door as the computer (a file that cannot be read, no lines yet: said, with the way on) */
  if (W._gcEstPdfDoor && e.id) return W._gcEstPdfDoor.open(e, o.kind === 'signed' ? { doc: o.doc } : o.kind !== 'paper' ? {} : { paper: function(){ return paperView(e); } });
  if (o.kind === 'signed') return openDoc(o.doc);
  if (o.kind === 'sent') { try { return W._gcEstPdf.view(e.id); } catch (x) { warn(x); } }
  if (o.kind === 'upload') return viewer({ ref: s(e.sourceRef), name: s(e.sourceName) || (baseName(e) + '.pdf'), type: s(e.sourceType) || 'application/pdf' });
  return paperView(e);
}
function paperView(e){
  var html = ''; try { html = W._gcEstPdf && W._gcEstPdf.proposalHtml ? W._gcEstPdf.proposalHtml(e, s(e.proposalTemplate) || undefined) : ''; } catch (x) { warn(x); }
  if (!html) { toast('No paper view for this estimate on this phone — ✏ Edit opens it.'); return null; }
  return viewer({ html: html, name: s(e.name) || 'Estimate', edit: !lock(e) ? function(){ edit(e.id); } : undefined });
}

/* ── edit (a draft): the door that made it ── */
function edit(id){
  var e = allEsts()[s(id)]; if (!e) return false; var pid = pidOf(e);
  if (lock(e)) { toast('This estimate is signed. To add something, make a 🔁 change order.'); return false; }   /* patch ESTSIGNED */
  close();
  try { if (e.quick && W._gcQuickEst && (W._gcQuickEst.want() || W._gcQuickEst.desk()) && W._gcQuickEst.fits(e)) {   /* patch QELINES */ W._gcQuickEst.open({ pid: pid, estId: s(e.id) }); return true; } } catch (x) { warn(x); }
  try { var PE = W._gcPhoneEst; if (s(e.source) === 'phone-simple' && PE && PE.want() && PE.draftOf && s((PE.draftOf(pid) || {}).id) === s(e.id)) { PE.open({ pid: pid }); return true; } } catch (x) { warn(x); }
  try { if (typeof W._gcJumpToEstimates === 'function') { W._gcJumpToEstimates(pid, s(e.id)); return true; } } catch (x) { warn(x); }
  try { if (W._gcEST3 && W._gcEST3.open) { W._gcEST3.open(s(e.id)); return true; } } catch (x) { warn(x); }
  toast('The estimate editor is not on this phone yet.'); return false;
}

/* ── ⧉ a new version: a copy as a held draft; the original is never changed ── */
var NOT_COPIED = /^(sent|portal|signed|signer|sign[A-Z_]|signCheck|signReq|contract|customerSigned|approv|accept|won|declin|lost|gdoc|esign|eSign|estin(Review|Now|Lead)|proposalSent|followup|viewed|startDateOffer|source(Ref|Name|Type|Hash|Size)|estBuilderId|_promoted|_superseded|_recovered|recoveredNote|_fe$|deleted|_deleted|archived|discarded)/;
function put(est){
  var rep = function(l){ var a = Array.isArray(l) ? l.slice() : []; if (!a.some(function(x){ return x && s(x.id) === s(est.id); })) a.unshift(est); return a; };
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('estimate (new version)'); } catch (e) {} later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
  var done = false;
  try { if (typeof W._gcSetEstimates === 'function') { W._gcSetEstimates(function(prev){ return rep(prev); }); done = true; } } catch (e) { warn(e); }
  try { if (W._crm && Array.isArray(W._crm.estimates)) W._crm.estimates = rep(W._crm.estimates); } catch (e) {}
  if (!done) { try { Promise.resolve(W.idbGet ? W.idbGet('estimates') : null).then(function(v){ var a = rep(arr(v)); try { W.idbSet('estimates', a); } catch (e) {} try { if (W._gcApplySync) W._gcApplySync('estimates', a); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('estimates', a); } catch (e) {} }); } catch (e) { warn(e); } }
  try { if (W._gcESTGROUP && W._gcESTGROUP._flush) W._gcESTGROUP._flush(); } catch (e) {}
  return est;
}
/* the copy is on the app's own lists (its state draws a moment after the save) — the editors read those lists */
function inApp(id){ return [arr(C().estimates), arr(W._gcEstimatesState)].some(function(L){ return L.some(function(e){ return s(e.id) === s(id); }); }); }
function seen(id){ var t0 = Date.now(); return new Promise(function(res){ (function go(){ if (inApp(id) || Date.now() - t0 > 4000) return res(); later(go, 150); })(); }); }
function newVersion(id){
  var by = allEsts(), e = by[s(id)]; if (!e) { toast('That estimate is not on this phone.'); return null; }
  var root = rootOf(e), n = 1;
  Object.keys(by).forEach(function(k){ var x = by[k]; if (s(x.id) === root || s(x.versionOf) === root) n = Math.max(n, verN(x)); });
  n += 1;
  var c = JSON.parse(JSON.stringify(e)), at = nowIso();
  Object.keys(c).forEach(function(k){ if (NOT_COPIED.test(k)) delete c[k]; });
  Object.assign(c, { id: 'EV' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: baseName(e) + ' — v' + n, version: n, versionOf: root, versionFrom: s(e.id), versionAt: at, versionBy: meName(),
    status: 'Draft', estinHold: true, _isDraft: false, date: today(), created: today(), createdAt: at, firstSavedAt: at, savedAt: at, updatedAt: at, portalShare: false });
  if (s(e.source) === 'upload' || s(e.source) === 'email' || /^estin/.test(s(e.source))) c.source = 'version';   /* an uploaded paper's copy is not that paper */
  S.made[c.id] = c; put(c); S.versions.push({ at: at, from: s(e.id), id: c.id, v: n });
  return c;
}

/* ── the sheet ── */
function css(){
  if (D.getElementById('gc-jobest-css')) return;
  var st = D.createElement('style'); st.id = 'gc-jobest-css';
  st.textContent = '#gc-jobest{position:fixed;inset:0;z-index:2147483000;background:rgba(17,24,39,.45);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,Arial,sans-serif;color:#111827}' +
    '#gc-jobest .in{background:#fff;width:min(640px,100%);max-height:96vh;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;border-radius:18px 18px 0 0;box-sizing:border-box;padding:0 14px calc(14px + env(safe-area-inset-bottom,0px))}' +
    '@media(min-width:700px){#gc-jobest{align-items:center}#gc-jobest .in{border-radius:16px}}' +
    '#gc-jobest .hd{position:sticky;top:0;z-index:2;background:#fff;display:flex;align-items:center;gap:10px;padding:calc(12px + env(safe-area-inset-top,0px)) 0 10px;border-bottom:1px solid #e5e7eb}' +
    '#gc-jobest h3{margin:0;font-size:19px}#gc-jobest .job{font-size:13px;color:#4b5563;overflow-wrap:anywhere}' +
    '#gc-jobest .x{min-width:48px;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;font-size:20px;color:#111827;cursor:pointer}' +
    '#gc-jobest .k{font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#8a5a00;margin:14px 0 6px}' +
    '#gc-jobest .it{border:1px solid #e5e7eb;border-radius:14px;margin:0 0 8px;background:#fff;overflow:hidden}' +
    '#gc-jobest .op{display:block;width:100%;min-height:56px;text-align:left;border:0;background:none;padding:10px 12px;font:inherit;color:inherit;cursor:pointer}' +
    '#gc-jobest .op:active{background:#fffbeb}#gc-jobest .t{display:flex;gap:8px;align-items:baseline;justify-content:space-between}#gc-jobest .t b{font-size:15px;overflow-wrap:anywhere}' +
    '#gc-jobest .amt{font-weight:800;font-size:15px;white-space:nowrap}#gc-jobest .m{font-size:12.5px;color:#4b5563;margin-top:3px;overflow-wrap:anywhere}#gc-jobest .o{font-size:12.5px;color:#92400e;font-weight:700;margin-top:3px}' +
    '#gc-jobest .ch{display:inline-block;font-size:11.5px;font-weight:800;border-radius:999px;padding:1px 8px;margin-right:6px;vertical-align:1px}' +
    '#gc-jobest .ch.draft{background:#f3f4f6;color:#374151}#gc-jobest .ch.sent{background:#eff6ff;color:#1d4ed8}#gc-jobest .ch.approved{background:#ecfdf5;color:#047857}#gc-jobest .ch.signed{background:#dcfce7;color:#166534}#gc-jobest .ch.lost{background:#fef2f2;color:#b91c1c}' +
    '#gc-jobest .ac{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 10px}#gc-jobest .sm{min-height:44px;border:1px solid #d1d5db;border-radius:10px;background:#fff;color:#111827;font:700 13.5px Inter,Arial,sans-serif;padding:6px 12px;cursor:pointer}' +
    '#gc-jobest .none{font-size:13.5px;color:#6b7280;padding:6px 2px 4px}' +
    '#gc-jobest .new{position:sticky;bottom:0;background:#fff;padding:10px 0 0;border-top:1px solid #f1f5f9;margin-top:10px}' +
    '#gc-jobest .go{display:block;width:100%;min-height:56px;border:0;border-radius:14px;background:#b45309;color:#fff;font:800 17px Inter,Arial,sans-serif;cursor:pointer}' +
    '#gc-jobest .ch3{display:flex;flex-direction:column;gap:8px;margin-top:10px}#gc-jobest .ch3[hidden]{display:none}' +
    '#gc-jobest .c{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;text-align:left;border:1px solid #e5e7eb;border-radius:14px;background:#fff;padding:10px 12px;font:700 15px Inter,Arial,sans-serif;color:#111827;cursor:pointer}' +
    '#gc-jobest .c .e{font-size:22px;width:28px;text-align:center}#gc-jobest .c small{display:block;font-weight:500;font-size:12.5px;color:#4b5563;margin-top:2px}' +
    '#gc-jobest .lk{min-height:44px;border:0;background:none;color:#92400e;font:600 14px Inter,Arial,sans-serif;text-decoration:underline;padding:6px 0;cursor:pointer;text-align:left}';
  (D.head || D.documentElement).appendChild(st);
}
function close(){ var o = D.getElementById('gc-jobest'); if (o) o.remove(); }
var SL = { draft: 'Draft', sent: 'Sent', approved: 'Approved', signed: 'Signed', lost: 'Lost' };
function estHtml(x){
  return '<div class="it" data-je-est="' + esc(x.id) + '"><button type="button" class="op" data-je="orig" data-id="' + esc(x.id) + '">' +
    '<div class="t"><b>' + esc(x.name) + '</b><span class="amt">' + (x.total > 0 ? esc(money(x.total)) : '—') + '</span></div>' +
    '<div class="m"><span class="ch ' + x.status + '">' + SL[x.status] + '</span>v' + x.version + (x.num ? ' · #' + esc(x.num) : '') + (x.at ? ' · ' + esc(day(x.at)) : '') + '</div>' +
    '<div class="o">' + esc(x.origLabel) + ' ›</div></button>' +
    '<div class="ac">' + (x.locked ? '<button type="button" class="sm" data-je="co" data-id="' + esc(x.id) + '">🔁 Change order</button>' : '<button type="button" class="sm" data-je="ver" data-id="' + esc(x.id) + '">⧉ New version</button>') + (!x.locked ? '<button type="button" class="sm" data-je="edit" data-id="' + esc(x.id) + '">✏ Edit</button>' : '') + '</div></div>';
}
function docHtml(d){
  var who = s(d.signedBy) ? 'Signed by ' + s(d.signedBy) : (s(d.by) ? 'Added by ' + s(d.by) : '');
  return '<div class="it" data-je-doc="' + esc(d.id) + '"><button type="button" class="op" data-je="doc" data-id="' + esc(d.id) + '"><div class="t"><b>' + esc(d.name || 'Signed contract') + '</b>' + (num(d.contractAmount) > 0 ? '<span class="amt">' + esc(money(d.contractAmount)) + '</span>' : '') + '</div>' +
    '<div class="m">' + esc([day(d.signedAt || d.uploadedAt || d.uploaded), who].filter(Boolean).join(' · ')) + '</div><div class="o">Open the file as it is ›</div></button></div>';
}
function paint(o){
  var pid = o.getAttribute('data-pid'), L = list(pid), K = contracts(pid);
  var latest = {}; L.forEach(function(x){ if (!latest[x.root] || x.version > latest[x.root].version) latest[x.root] = x; });
  var vers = Object.keys(latest).map(function(k){ return latest[k]; });
  o.querySelector('[data-je-body]').innerHTML =
    '<div class="k">Estimates</div>' + (L.length ? L.map(estHtml).join('') : '<div class="none">No estimates on this job yet.</div>') +
    '<div class="k">Signed contracts</div>' + (K.length ? K.map(docHtml).join('') : '<div class="none">No signed contract on file.</div>');
  o.querySelector('[data-je-ch]').innerHTML =
    vers.filter(function(x){ return !x.locked; }).map(function(x){ return '<button type="button" class="c" data-je="ver" data-id="' + esc(x.id) + '"><span class="e">⧉</span><span>New version of ' + esc(x.name.replace(/\s+—\s+v\d+$/i, '')) + '<small>A copy as v' + (x.version + 1) + ' to change — v' + x.version + ' stays as it is</small></span></button>'; }).join('') +
    '<button type="button" class="c" data-je="add"><span class="e">📐</span><span>Added estimate<small>A separate new estimate on this job</small></span></button>' +
    '<button type="button" class="c" data-je="co"><span class="e">🔁</span><span>Change order<small>For this job — the change order form</small></span></button>' +
    '<button type="button" class="lk" data-je="upload">📎 Upload a paper or ✍️ a signed contract</button>';
}
function open(pid){
  pid = s(pid); var p = proj(pid); if (!p) return null;
  if (!canEst(pid)) { toast('Estimates are for the roles that make them.'); return null; }
  css(); close(); S.opens++;
  var o = D.createElement('div'); o.id = 'gc-jobest'; o.setAttribute('data-pid', pid); o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Estimates and contracts');
  o.innerHTML = '<div class="in"><div class="hd"><div style="flex:1;min-width:0"><h3>📐 Estimates &amp; contracts</h3><div class="job">' + esc(s(p.name) || 'Job') + (s(p.client) && s(p.client) !== s(p.name) ? ' · ' + esc(p.client) : '') + '</div></div><button type="button" class="x" data-je="x" aria-label="Close">✕</button></div>' +
    '<div data-je-body></div><div class="new"><button type="button" class="go" data-je="new" aria-expanded="false">＋ New</button><div class="ch3" data-je-ch hidden></div></div></div>';
  D.body.appendChild(o);
  paint(o);
  o.addEventListener('click', function(ev){
    if (ev.target === o) { close(); return; }
    var b = ev.target.closest && ev.target.closest('[data-je]'); if (!b || !o.contains(b)) return;
    ev.preventDefault(); ev.stopPropagation();
    var a = b.getAttribute('data-je'), id = b.getAttribute('data-id');
    if (a === 'x') { close(); return; }
    if (a === 'orig') { openOrig(id); return; }
    if (a === 'doc') { var d = contracts(pid).filter(function(x){ return s(x.id) === s(id); })[0]; if (d) openDoc(d); return; }
    if (a === 'edit') { edit(id); return; }
    if (a === 'new') { var c = o.querySelector('[data-je-ch]'); c.hidden = !c.hidden; b.setAttribute('aria-expanded', String(!c.hidden)); b.textContent = c.hidden ? '＋ New' : '✕ Not now'; if (!c.hidden) { try { c.scrollIntoView({ block: 'end' }); } catch (x) {} } return; }
    if (a === 'ver') { var v = newVersion(id); if (!v) return; toast('⧉ v' + v.version + ' made as a draft — the original stays as it was.'); close(); seen(v.id).then(function(){ edit(v.id); }); return; }
    if (a === 'add') { close(); try { if (W._gcFieldDocs && W._gcFieldDocs.newEstimate) { W._gcFieldDocs.newEstimate(pid); return; } } catch (x) { warn(x); } runOrig('est', pid); return; }
    if (a === 'co') { close(); if (!runOrig('co', pid)) { try { if (W.gcAddCO && W.gcAddCO.open) W.gcAddCO.open(p.id, p.name, p.autoPO || p.po, p.client, p.pm); } catch (x) { warn(x); } } return; }
    if (a === 'upload') { close(); try { if (W._gcField && W._gcField.estimate) W._gcField.estimate({ pid: pid, name: s(p.name), phonePicker: true }); } catch (x) { warn(x); } return; }
  });
  return o;
}

/* ── the 📐 Estimate tool: this page for the estimating roles when the job has something on file ── */
var ORIG = null;
function runOrig(id, pid){ var T = W._gcFieldTools; if (!T) return false; var f = ORIG || T.run; try { return !!f.call(T, id, pid); } catch (e) { warn(e); return false; } }
function hook(){
  var T = W._gcFieldTools; if (!T || typeof T.run !== 'function') return false; if (T.run.__jobest) return true;
  ORIG = T.run;
  var w = function(id, pid){ if (id === 'est' && want(pid)) { open(pid); return true; } return ORIG.apply(this, arguments); };
  w.__jobest = true; T.run = w; return true;
}
if (!hook()) { var tries = 0; (function again(){ if (hook() || ++tries > 20) return; later(again, 500); })(); }   /* this page only — nothing reaches the cloud */

W._gcJobEst = { want: want, open: open, close: close, list: list, contracts: function(pid){ return contracts(pid).map(function(d){ return { id: s(d.id), name: s(d.name), ref: s(d.ref) }; }); }, newVersion: newVersion, openOriginal: openOrig, edit: edit,
  state: function(){ return { opens: S.opens, versions: S.versions.slice(-10), last: S.last, hooked: !!ORIG, off: off() }; } };
try { console.log('[GC] 📐 Job estimates & signed contracts on the phone (patch JOBEST) — _gcJobEst.state()'); } catch (e) {}
})();
