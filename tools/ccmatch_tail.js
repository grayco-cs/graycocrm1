/* __GC_PATCH_CCMATCH__ — "Merge into <job>": the duplicate jobs already in the data (owner 12/3: "Don't duplicate").
   Which ones: the shared matcher (/photo-match-core.js, window.GCPhotoMatch):
     · findDuplicates — a job made from a CompanyCam project (PRJcc_…, or a Bidding placeholder the old browser importers made) that is
       another job: the same photo project, the same PO, the same address, or the same customer + job name;
     · findCopies — copies of one job with the same PO (the QuickBooks re-imports QB_…): the kept one is the one live job that is not a
       copy, else the newest copy.
   Shown in 📸 CompanyCam sync status (admin / office: the role, never a name), 30 at a time, nothing done until a person taps
   "Merge into <job>" twice (no popup). A merge:
     · the kept job gets the duplicate's photo projects (ccMoreIds + photoLinks, source-neutral: photoSource), its notes (appended),
       and any blank field (customer, phone, e-mail, address, PO);
     · its invoices, schedule items, expenses and files (projectDocs) move to the kept job (as 🔗 Merge Projects does);
     · the duplicate is ARCHIVED (archived: true, archivedWhy 'merged', mergedInto) — never deleted, never a tombstone;
     · "↩ Undo" puts both jobs and the moved records back (this session).
   API: window._gcCCMatchMerge = { groups, html, click, merge, undo } */
(function(){
'use strict';
if (window.__GC_PATCH_CCMATCH__) return; window.__GC_PATCH_CCMATCH__ = true;
var W = window;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function isOffice(){ try { if (W._gcRP && typeof W._gcRP.role === 'function' && /office/i.test(s(W._gcRP.role()))) return true; } catch (e) {} try { return /office/i.test(s(W._gcMeNow && (W._gcMeNow.role || W._gcMeNow.title))); } catch (e) { return false; } }
function allowed(){ return isAdmin() || isOffice(); }
function me(){ try { return s((W._gcMeNow && W._gcMeNow.name) || (W.__GC_AUTH__ && W.__GC_AUTH__.name && W.__GC_AUTH__.name())) || 'staff'; } catch (e) { return 'staff'; } }
function jobs(){ return arr(W._crm && W._crm.projects); }
var ST = { arm: '', last: null, msg: '', open: false };

function groups(){
  var M = W.GCPhotoMatch; if (!M) return [];
  var list = jobs(), out = [], seen = {};
  M.findDuplicates(list).forEach(function(d){ if (seen[d.dup.id]) return; seen[d.dup.id] = 1; out.push({ dup: d.dup, into: d.into, by: d.by, check: !!d.check }); });
  M.findCopies(list).forEach(function(g){ g.copies.forEach(function(c){ if (seen[c.id] || !g.keep) return; seen[c.id] = 1; out.push({ dup: c, into: g.keep, by: 'copy (PO ' + g.po + ')', check: false }); }); });
  return out;
}
function po(j){ return s(j && (j.po || j.autoPO)); }
function html(){
  if (!allowed() || !W.GCPhotoMatch) return '';
  var g = groups(); if (!g.length && !ST.msg) return '';
  var h = '<div data-ccm-merge-box style="margin-top:14px;border-top:1px solid #e2e8f0;padding-top:10px"><div style="font-weight:800">Duplicate jobs (' + g.length + ')</div>'
    + '<div style="font-size:12px;color:#475569;margin:2px 0 6px">Jobs made from CompanyCam (or QuickBooks copies) that are another job. “Merge into” moves its photos, links, notes and files to that job and archives the copy — nothing is deleted.</div>'
    + (ST.msg ? '<div role="status" style="color:#166534;font-weight:600;margin:4px 0">' + esc(ST.msg) + (ST.last ? ' <button type="button" data-ccm-undo style="padding:4px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer">↩ Undo</button>' : '') + '</div>' : '');
  if (!g.length) return h + '</div>';
  if (!ST.open) return h + '<button type="button" data-ccm-show style="padding:6px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;font-weight:600;cursor:pointer">Show them</button></div>';
  g.slice(0, 30).forEach(function(x){
    var armed = ST.arm === x.dup.id;
    h += '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin-top:6px;font-size:13px">'
      + '<div><b>' + esc(x.dup.name || x.dup.id) + '</b> <span style="color:#64748b">' + esc(x.dup.id) + (po(x.dup) ? ' · PO ' + esc(po(x.dup)) : '') + ' · ' + esc(x.dup.status || '') + '</span></div>'
      + '<div style="color:#475569">same ' + esc(x.by) + ' as <b>' + esc(x.into.name || x.into.id) + '</b> <span style="color:#64748b">' + esc(x.into.id) + (po(x.into) ? ' · PO ' + esc(po(x.into)) : '') + ' · ' + esc(x.into.status || '') + '</span>' + (x.check ? ' — check first (a finished job, or matched by name)' : '') + '</div>'
      + '<button type="button" data-ccm-merge="' + esc(x.dup.id) + '" data-into="' + esc(x.into.id) + '" style="margin-top:6px;padding:6px 10px;border-radius:8px;border:0;background:' + (armed ? '#b45309' : '#2563eb') + ';color:#fff;font-weight:700;cursor:pointer">'
      + (armed ? 'Tap again to merge into ' + esc(x.into.name || x.into.id) : 'Merge into ' + esc(x.into.name || x.into.id)) + '</button></div>';
  });
  return h + (g.length > 30 ? '<div style="color:#64748b;font-size:12px;margin-top:4px">… and ' + (g.length - 30) + ' more after these.</div>' : '') + '</div>';
}

var CHILD = [['invoices', '_setInvoices'], ['schedule', '_setSchedule'], ['expenses', '_setExpenses']];
function merge(dupId, keepId){
  if (!allowed()) return Promise.resolve({ ok: false, error: 'Only an admin or the office can merge jobs.' });
  var list = jobs(), dup = list.filter(function(p){ return p && p.id === dupId; })[0], keep = list.filter(function(p){ return p && p.id === keepId; })[0], M = W.GCPhotoMatch;
  if (!dup || !keep || dup === keep || !M) return Promise.resolve({ ok: false, error: 'Those jobs are not here.' });
  var now = new Date().toISOString(), undo = { dup: Object.assign({}, dup), keep: Object.assign({}, keep), moved: {} };
  var ids = M.linkedIds(dup).filter(function(id){ return M.linkedIds(keep).indexOf(id) < 0; });
  var k2 = Object.assign({}, keep, { updatedAt: now, savedAt: now });
  ids.forEach(function(id){
    if (!M.linkedIds(k2).length) Object.assign(k2, { ccProjectId: id, ccamId: id, ccamUrl: 'https://app.companycam.com/projects/' + id, companyCamUrl: 'https://app.companycam.com/projects/' + id });
    else k2.ccMoreIds = arr(k2.ccMoreIds).concat([id]);
    k2.photoLinks = arr(k2.photoLinks).concat([M.linkRecord({ photoSource: s(dup.photoSource) || 'companycam', projectId: id, job: { id: keepId } }, { by: 'merge', why: 'merged from ' + dupId, auto: false, who: me(), at: now })]);
  });
  ['client', 'clientPhone', 'clientEmail', 'address', 'po', 'claimNumber'].forEach(function(f){ if (!s(k2[f]) && s(dup[f])) k2[f] = dup[f]; });
  if (s(dup.notes)) k2.notes = (s(k2.notes) ? s(k2.notes) + '\n\n' : '') + 'Merged from ' + (dup.name || dupId) + ' (' + dupId + '): ' + s(dup.notes);
  k2.mergedFrom = arr(k2.mergedFrom).concat([dupId]);
  var d2 = Object.assign({}, dup, { archived: true, archivedWhy: 'merged', archivedAt: now, archivedBy: me(), mergedInto: keepId, updatedAt: now, savedAt: now });
  try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {}
  try { if (W._setProjects) W._setProjects(function(l){ return arr(l).map(function(p){ return p && p.id === keepId ? k2 : p && p.id === dupId ? d2 : p; }); }); } catch (e) {}
  CHILD.forEach(function(c){
    var fn = W[c[1]]; if (typeof fn !== 'function') return;
    var moved = undo.moved[c[0]] = [];
    try { fn(function(l){ return arr(l).map(function(r){ if (r && r.pid === dupId) { moved.push(r.id); return Object.assign({}, r, { pid: keepId }); } return r; }); }); } catch (e) {}
  });
  var docs = Promise.resolve(W.idbGet ? W.idbGet('projectDocs') : null).then(function(l){
    if (!Array.isArray(l)) return; var moved = undo.moved.projectDocs = [], ch = false;
    var next = l.map(function(r){ if (r && (r.pid === dupId || r.projectId === dupId)) { moved.push(r.id); ch = true; return Object.assign({}, r, r.pid === dupId ? { pid: keepId } : {}, r.projectId === dupId ? { projectId: keepId } : {}); } return r; });
    if (!ch) return;
    return Promise.resolve(W.idbSet ? W.idbSet('projectDocs', next) : null).then(function(){ try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {} });
  }).catch(function(){});
  return docs.then(function(){ setTimeout(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); ST.last = undo; ST.msg = 'Merged ' + (dup.name || dupId) + ' into ' + (keep.name || keepId) + ' — the copy is archived.'; return { ok: true }; });
}
function undo(){
  var u = ST.last; if (!u || !allowed()) return Promise.resolve({ ok: false });
  ST.last = null;
  try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {}
  try { if (W._setProjects) W._setProjects(function(l){ var now = new Date().toISOString(); return arr(l).map(function(p){ return p && p.id === u.keep.id ? Object.assign({}, u.keep, { updatedAt: now, savedAt: now }) : p && p.id === u.dup.id ? Object.assign({}, u.dup, { updatedAt: now, savedAt: now }) : p; }); }); } catch (e) {}
  CHILD.forEach(function(c){ var fn = W[c[1]], ids = arr(u.moved[c[0]]); if (typeof fn !== 'function' || !ids.length) return;
    try { fn(function(l){ return arr(l).map(function(r){ return r && ids.indexOf(r.id) >= 0 ? Object.assign({}, r, { pid: u.dup.id }) : r; }); }); } catch (e) {} });
  var dids = arr(u.moved.projectDocs);
  return Promise.resolve(dids.length && W.idbGet ? W.idbGet('projectDocs') : null).then(function(l){
    if (!Array.isArray(l)) return; var next = l.map(function(r){ return r && dids.indexOf(r.id) >= 0 ? Object.assign({}, r, { pid: u.dup.id }) : r; });
    return Promise.resolve(W.idbSet ? W.idbSet('projectDocs', next) : null).then(function(){ try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {} });
  }).catch(function(){}).then(function(){ setTimeout(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); ST.msg = 'Undone — both jobs are back as they were.'; return { ok: true }; });
}
function click(t, repaint){
  if (!t || !t.closest) return false;
  if (t.closest('[data-ccm-show]')) { ST.open = true; repaint(); return true; }
  if (t.closest('[data-ccm-undo]')) { undo().then(repaint); return true; }
  var b = t.closest('[data-ccm-merge]'); if (!b) return false;
  var id = b.getAttribute('data-ccm-merge'), into = b.getAttribute('data-into');
  if (ST.arm !== id) { ST.arm = id; repaint(); return true; }
  ST.arm = ''; b.disabled = true;
  merge(id, into).then(function(r){ if (!r.ok) ST.msg = 'Could not merge: ' + s(r.error); repaint(); });
  return true;
}
W._gcCCMatchMerge = { groups: groups, html: html, click: click, merge: merge, undo: undo };
})();
