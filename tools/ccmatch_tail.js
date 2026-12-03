/* __GC_PATCH_CCMATCH__ — owner 12/3: "Don't allow duplicate jobs." One matcher (/photo-match-core.js, window.GCPhotoMatch) for:

   1. THE GUARD on every job this computer makes (New Project, Launch Job / lead → job, bid → job, Post job files "Create job",
      estimate → job …): they all go through the projects setter, whose bottom layer (window.__gcSafeSetter) hands every list to
      window.__gcJobGuard. A job that is NEW in that write (an id the list did not have, made in the last 3 minutes, not one a person
      already said "it's a different job" to — _dupOk) is checked with GCPhotoMatch.guardNew against the live jobs:
        · sure = the PO exactly the same, or an external id (photo project, QuickBooks, bid-site, lead id) already on a live job →
          it is NOT added: its data goes onto the job it is (blanks, notes, qbIds, photo projects — foldInto); a note says
          "Already in the CRM: <job>"; window._gcJobRedirect[newId] = that job's id. A PO alone on a job a person typed (no import,
          no external id) is never dropped silently — it is the question below (the ➕ New project form asks before saving:
          "Did you mean …?" with the PO, and "Create a NEW project anyway");
        · likely (the same address + customer, a close name — the owner runs separate jobs for one customer at one address) →
          added, with dupQuestion { job, why }: the office / PM To-Do "Same as <job>? Yes, merge / It's a different job".
      The servers (companycam-sync.js) never make a job without a person; the QuickBooks import makes customers, not jobs (33.123).
   2. 🧹 DUPLICATE JOBS (admin / office — the role, never a name): Admin → ⚙ Admin settings → 🧹 Duplicate jobs, the To-Do line, and
      📸 CompanyCam sync status. Groups of jobs that are one job: the same PO; the same address + customer; a job made from a
      CompanyCam project that is another job; QuickBooks copies (QB_…). Never across different customers; never a finished job and a
      newer job at the same address (a repeat customer). Each group: its records (name, PO, status, created, source, photo projects,
      invoices, schedule items); the one to keep (default: not a copy, most complete, newest live — a person can pick another);
      "Merge into <job>" (two taps, no popup) and "Merge all sure groups" (the PO-exact / same-photo-project ones; a person taps it).
      A merge moves estimates, invoices, change orders, expenses, schedule, files, payments and leads (pid / projectId / jobId),
      the photo projects, notes, QuickBooks ids and blank fields onto the kept job, and ARCHIVES the others (archived: true,
      archivedWhy 'merged', mergedInto) — never deleted. "Unmerge" puts it back for 7 days (the undo record rides on the archived job).
   API: window._gcCCMatchMerge = { groups, html, click, merge, unmerge, mergeAllSure, open }, window._gcDupReview() */
(function(){
'use strict';
if (window.__GC_PATCH_CCMATCH__) return; window.__GC_PATCH_CCMATCH__ = true;
var W = window, D = document;
var RI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function isOffice(){ try { if (W._gcRP && typeof W._gcRP.role === 'function' && /office/i.test(s(W._gcRP.role()))) return true; } catch (e) {} try { return /office/i.test(s(W._gcMeNow && (W._gcMeNow.role || W._gcMeNow.title))); } catch (e) { return false; } }
function allowed(){ return isAdmin() || isOffice(); }
function me(){ try { return s(W._gcMeNow && W._gcMeNow.name) || 'staff'; } catch (e) { return 'staff'; } }
function M(){ return W.GCPhotoMatch; }
function jobs(){ return arr(W._crm && W._crm.projects); }
function ms(v){ var t = typeof v === 'number' ? (v < 1e12 ? v * 1000 : v) : Date.parse(v); return isNaN(t) ? 0 : t; }
function born(j){ return ms(j.createdAt) || ms(j.created) || ms(j.date) || 0; }
function po(j){ return s(j && (j.po || j.autoPO)); }
var ST = { arm: '', msg: '', open: false, keep: {}, last: null };

/* ── 1. the guard ── */
W._gcJobRedirect = W._gcJobRedirect || {};
var said = {};
var SEEN = Object.create(null), SEENn = 0;
function note(t){ try { if (W._gcToast) return W._gcToast(t); } catch (e) {}
  try { var d = D.createElement('div'); d.setAttribute('role', 'status'); d.textContent = t; d.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:100001;background:#0f172a;color:#fff;padding:10px 16px;border-radius:10px;font-weight:600;max-width:92vw';
    D.body.appendChild(d); setTimeout(function(){ d.remove(); }, 6000); } catch (e) {} }
function imported(r){ return M().extIds(r).length > 0 || /quickbooks|companycam|grayco_photos|import|bid|website|lead|portal/i.test(s(r.source) + ' ' + s(r.createdVia) + ' ' + s(r.importedFrom)); }
function guardList(next){
  var Mx = M(); if (!Mx || !Array.isArray(next)) return next;
  /* the ids this guard has already let through (a page may put the new list on window._crm before the write — so not that) */
  if (!SEENn) jobs().forEach(function(p){ if (p && p.id != null && !SEEN[p.id] && !(born(p) && Date.now() - born(p) < 3 * 60e3)) { SEEN[p.id] = 1; SEENn++; } });
  var had = SEEN, now = Date.now();
  var live = next.filter(function(p){ return p && p.id != null && had[p.id] && !p.deleted && !p.archived && !p.mergedInto; });
  var drop = {}, fold = {}, out = next;
  next.forEach(function(r){
    if (!r || r.id == null || had[r.id] || r._dupOk === true || r.dupQuestion || r._ccServer || r.deleted || r.archived) return;
    var b = born(r); if (b && now - b > 3 * 60e3) return;   /* not made just now (a sync bringing an older job in) */
    var g = Mx.guardNew(r, live, { now: now });
    /* a PO alone on a record a person typed (no import, no external id) is never dropped silently: it becomes the question */
    if (g.outcome === 'sure' && g.by === 'PO' && !imported(r)) g = { outcome: 'likely', job: g.job, why: g.why + ' — open that job instead, or keep this as a separate job?' };
    if (g.outcome === 'sure' && g.job) { drop[r.id] = 1; fold[g.job.id] = Mx.foldInto(fold[g.job.id] || g.job, r); W._gcJobRedirect[r.id] = g.job.id;
      if (!said[r.id]) { said[r.id] = 1; setTimeout(function(){ note('Already in the CRM: ' + (g.job.name || g.job.id) + ' (matched by ' + (g.by || 'its details') + ') — added there, not a second job.'); }, 0); } }
    else if (g.outcome === 'likely' && g.job) { r.dupQuestion = { job: s(g.job.id), name: s(g.job.name), why: s(g.why).slice(0, 200), at: new Date(now).toISOString() }; }
  });
  if (Object.keys(drop).length) out = next.filter(function(r){ return !(r && drop[r.id]); }).map(function(r){ return r && fold[r.id] ? fold[r.id] : r; });
  out.forEach(function(p){ if (p && p.id != null && !SEEN[p.id]) { SEEN[p.id] = 1; SEENn++; } });
  return out;
}
/* the hook: the projects setter's bottom layer (window.__gcSafeSetter, every write of every path, person or job) calls this
   with the list about to be drawn (patch CCMATCH in index.html) */
W.__gcJobGuard = function(list){ try { return guardList(list); } catch (e) { return list; } };
W._gcJobDupGuard = function(job){ var Mx = M(); return Mx ? Mx.guardNew(job, jobs().filter(function(p){ return p && !p.deleted && !p.archived && !p.mergedInto; })) : { outcome: 'none' }; };

/* ── 2. groups ── */
function sameCust(a, b){ var Mx = M(), x = Mx.customerOf(a), y = Mx.customerOf(b); return !x || !y || Mx.sameCustomer(x, y) || Mx.sameCustomer(x, b.name) || Mx.sameCustomer(a.name, y); }
function custKey(j){ var Mx = M(); return Mx.customerOf(j) || s(j.name); }
function oneCust(a, b){ var Mx = M(), x = custKey(a), y = custKey(b); if (!x || !y) return true; return Mx.sameCustomer(x, y) || Mx.nameSim(x, y) >= 0.8; }
function endOf(j){ return ms(j.completionDate || j.endDate || j.closedAt || j.completedAt) || born(j); }
function repeat(a, b){ var Mx = M(); var c = Mx.closed(a) ? a : Mx.closed(b) ? b : null, o = c === a ? b : a; return !!c && !Mx.closed(o) && born(o) > endOf(c); }
function groups(){
  var Mx = M(); if (!Mx) return [];
  var list = jobs().filter(function(j){ return j && j.id != null && !j.deleted && !j.archived && !j.mergedInto; });
  var A = list.map(function(j){ return Mx.addr(Mx.addrOf(j)); }), P = list.map(function(j){ return Mx.posOf(j); }), C = list.map(function(j){ return Mx.linkedIds(j); });
  var par = list.map(function(_, i){ return i; }), mem = list.map(function(_, i){ return [i]; }), why = {};
  function root(i){ while (par[i] !== i) i = par[i] = par[par[i]]; return i; }
  for (var i = 0; i < list.length; i++) for (var k = i + 1; k < list.length; k++) {
    var a = list[i], b = list[k], by = '';
    if (P[i].length && P[k].length && P[i].some(function(x){ return P[k].indexOf(x) >= 0; })) by = 'PO';
    else if (C[i].length && C[k].length && C[i].some(function(x){ return C[k].indexOf(x) >= 0; })) by = 'same photo project';
    else if (A[i] && A[k] && Mx.sameAddr(A[i], A[k]) && Mx.customerOf(a) && Mx.customerOf(b) && sameCust(a, b)) by = 'address + customer';
    else if (A[i] && A[k] && Mx.sameAddr(A[i], A[k]) && (Mx.photoMade(a) || Mx.photoMade(b))) by = 'address (made from CompanyCam)';
    if (!by || !sameCust(a, b) || repeat(a, b)) continue;
    var ra = root(i), rb = root(k);
    if (ra !== rb) {
      /* never across different customers: every pair of the two groups must be the same customer (no chain "Harry Davis" — "Peggy Davis") */
      var ok = mem[ra].every(function(x){ return mem[rb].every(function(y){ return oneCust(list[x], list[y]) && !repeat(list[x], list[y]); }); });
      if (!ok) continue;
      par[rb] = ra; mem[ra] = mem[ra].concat(mem[rb]); mem[rb] = [];
    }
    var r = root(i); why[r] = why[r] || {}; why[r][by] = 1;
  }
  var g = {}; list.forEach(function(j, i){ var r = root(i); (g[r] = g[r] || []).push(j); });
  return Object.keys(g).filter(function(r){ return g[r].length > 1; }).map(function(r){
    var by = Object.keys(why[r] || {}), recs = g[r], keep = keepOf(recs);
    var kid = ST.keep[recs.map(function(x){ return x.id; }).sort().join('|')];
    if (kid) keep = recs.filter(function(x){ return x.id === kid; })[0] || keep;
    return { key: recs.map(function(x){ return x.id; }).sort().join('|'), recs: recs, keep: keep, by: by, sure: by.every(function(x){ return x === 'PO' || x === 'same photo project'; }) };
  }).sort(function(a, b){ return b.recs.length - a.recs.length; });
}
function counts(j){
  var c = W._crm || {}, n = function(l){ return arr(l).filter(function(r){ return r && (r.pid === j.id || r.projectId === j.id); }).length; };
  return { photos: M().linkedIds(j).length, invoices: n(c.invoices), schedule: n(c.schedule), estimates: n(c.estimates) };
}
function keepOf(recs){
  var Mx = M();
  return recs.slice().sort(function(a, b){
    var f = function(j){ var c = counts(j); return (Mx.photoMade(j) ? 0 : Mx.qbCopy(j) ? 1000 : 2000) + (+j.contract > 0 ? 50 : 0) + (c.invoices + c.schedule + c.estimates) * 5 + c.photos + (s(j.client) ? 2 : 0) + (s(j.address) ? 2 : 0); };
    return f(b) - f(a) || born(b) - born(a);
  })[0];
}
function srcOf(j){ var Mx = M(); return Mx.qbCopy(j) ? 'QuickBooks copy' : Mx.photoMade(j) ? 'CompanyCam' : s(j.source) || 'CRM'; }
function day(j){ var t = born(j); return t ? new Date(t).toISOString().slice(0, 10) : ''; }

/* ── merge / unmerge ── */
var CHILD = ['estimates', 'invs', 'cos', 'expenses', 'schedule', 'projectDocs', 'projectPayments', 'leads'];
var SETTER = { estimates: '_gcSetEstimates', invs: '_setInvoices', expenses: '_setExpenses', schedule: '_setSchedule' };
var KEEP_FIELDS = ['ccProjectId', 'ccamId', 'ccamUrl', 'companyCamUrl', 'ccMoreIds', 'photoLinks', 'notes', 'mergedFrom', 'qbIds', 'client', 'clientPhone', 'clientEmail', 'address', 'po', 'claimNumber', 'portalIds'];
function moveChildren(map, back){
  /* map: { fromId: toId } — every record whose pid / projectId / jobId is a from-id moves; back: { key: [ids] } limits it to those records */
  var moved = {};
  return CHILD.reduce(function(pr, key){ return pr.then(function(){
    return Promise.resolve(W.idbGet ? W.idbGet(key) : null).then(function(list){
      if (!Array.isArray(list)) return;
      var ch = false, ids = moved[key] = [];
      var next = list.map(function(r){
        if (!r || typeof r !== 'object') return r;
        if (back && arr(back[key]).indexOf(r.id) < 0) return r;
        var o = null;
        ['pid', 'projectId', 'jobId'].forEach(function(f){ if (r[f] != null && map[r[f]]) { o = o || Object.assign({}, r); o[f] = map[r[f]]; } });
        if (o) { ch = true; ids.push(r.id); return o; } return r;
      });
      if (!ch) return;
      return Promise.resolve(W.idbSet(key, next)).then(function(){
        try { if (W._gcApplySync) W._gcApplySync(key, next); } catch (e) {}
        try { if (SETTER[key] && W[SETTER[key]]) W[SETTER[key]](next); } catch (e) {}
        try { if (!W._gcApplySync && W._supaUpsert) W._supaUpsert(key, next); } catch (e) {}
      });
    }).catch(function(){});
  }); }, Promise.resolve()).then(function(){ return moved; });
}
function canMerge(dup, keep){
  if (!dup || !keep || dup.id === keep.id) return 'Those jobs are not here.';
  if (!sameCust(dup, keep)) return 'Different customers — not merged.';
  if (repeat(dup, keep)) return 'A finished job and a newer job at the same address (a repeat customer) — not merged.';
  return '';
}
function merge(dupId, keepId){
  var Mx = M(); if (!allowed() || !Mx) return Promise.resolve({ ok: false, error: 'Only an admin or the office can merge jobs.' });
  var list = jobs(), dup = list.filter(function(p){ return p && p.id === dupId; })[0], keep = list.filter(function(p){ return p && p.id === keepId; })[0];
  var bad = canMerge(dup, keep); if (bad) return Promise.resolve({ ok: false, error: bad });
  var now = new Date().toISOString(), prev = {};
  KEEP_FIELDS.forEach(function(f){ prev[f] = keep[f] === undefined ? null : keep[f]; });
  var k2 = Mx.foldInto(keep, dup, now);
  Mx.linkedIds(dup).forEach(function(id){
    k2.photoLinks = arr(k2.photoLinks).concat([Mx.linkRecord({ photoSource: s(dup.photoSource) || 'companycam', projectId: id, job: { id: keepId } }, { by: 'merge', why: 'merged from ' + dupId, auto: false, who: me(), at: now })]);
  });
  if (!Mx.linkedIds(keep).length && arr(k2.ccMoreIds).length) { var f0 = s(k2.ccMoreIds[0]); k2.ccMoreIds = k2.ccMoreIds.slice(1); Object.assign(k2, { ccProjectId: f0, ccamId: f0, ccamUrl: 'https://app.companycam.com/projects/' + f0, companyCamUrl: 'https://app.companycam.com/projects/' + f0 }); }
  if (arr(dup.portalIds).length) k2.portalIds = arr(k2.portalIds).concat(dup.portalIds);
  k2.mergedFrom = arr(k2.mergedFrom).concat([dupId]);
  try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {}
  var map = {}; map[dupId] = keepId;
  return moveChildren(map).then(function(moved){
    var d2 = Object.assign({}, dup, { archived: true, archivedWhy: 'merged', archivedAt: now, archivedBy: me(), mergedInto: keepId, mergedAt: now, updatedAt: now, savedAt: now,
      mergeUndo: { keepPrev: prev, moved: moved, prevStatus: s(dup.status) } });
    try { if (W._setProjects) W._setProjects(function(l){ return arr(l).map(function(p){ return p && p.id === keepId ? k2 : p && p.id === dupId ? d2 : p; }); }); } catch (e) {}
    W._gcJobRedirect[dupId] = keepId;
    setTimeout(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
    return { ok: true, moved: moved };
  });
}
function unmerge(dupId){
  if (!allowed()) return Promise.resolve({ ok: false, error: 'Only an admin or the office can unmerge.' });
  var list = jobs(), dup = list.filter(function(p){ return p && p.id === dupId; })[0];
  if (!dup || !dup.mergedInto || !dup.mergeUndo) return Promise.resolve({ ok: false, error: 'Nothing to unmerge.' });
  if (Date.now() - ms(dup.mergedAt) > 7 * 864e5) return Promise.resolve({ ok: false, error: 'Merged more than 7 days ago.' });
  var keepId = dup.mergedInto, u = dup.mergeUndo, now = new Date().toISOString(), map = {}; map[keepId] = dupId;
  try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {}
  return moveChildren(map, u.moved).then(function(){
    try { if (W._setProjects) W._setProjects(function(l){ return arr(l).map(function(p){
      if (p && p.id === keepId) { var k = Object.assign({}, p); Object.keys(u.keepPrev || {}).forEach(function(f){ if (u.keepPrev[f] === null) delete k[f]; else k[f] = u.keepPrev[f]; }); k.updatedAt = now; k.savedAt = now; return k; }
      if (p && p.id === dupId) { var d = Object.assign({}, p, { archived: false, archiveRestoredAt: now, unmergedAt: now, updatedAt: now, savedAt: now }); delete d.mergedInto; delete d.mergeUndo; delete d.archivedWhy; return d; }
      return p; }); }); } catch (e) {}
    delete W._gcJobRedirect[dupId];
    setTimeout(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
    return { ok: true };
  });
}
function mergeGroup(g){ var p = Promise.resolve(), n = 0, errs = [];
  g.recs.forEach(function(r){ if (r.id === g.keep.id) return; p = p.then(function(){ return merge(r.id, g.keep.id).then(function(x){ if (x.ok) n++; else errs.push(x.error); }); }); });
  return p.then(function(){ return { n: n, errs: errs }; }); }
function mergeAllSure(){ var gs = groups().filter(function(g){ return g.sure; }), p = Promise.resolve(), n = 0;
  gs.forEach(function(g){ p = p.then(function(){ return mergeGroup(g).then(function(x){ n += x.n; }); }); });
  return p.then(function(){ return { groups: gs.length, merged: n }; }); }
function recent(){ return jobs().filter(function(j){ return j && j.mergedInto && j.mergeUndo && Date.now() - ms(j.mergedAt) <= 7 * 864e5; }); }
function questions(){ return jobs().filter(function(j){ return j && j.dupQuestion && !j.archived && !j.deleted && !j.mergedInto; }); }

/* ── the screen ── */
var BTN = 'padding:6px 10px;border-radius:8px;cursor:pointer;font-weight:700;';
function btn(attr, label, main, armed){ return '<button type="button" ' + attr + ' style="' + BTN + (armed ? 'border:0;background:#b45309;color:#fff' : main ? 'border:0;background:#2563eb;color:#fff' : 'border:1px solid #cbd5e1;background:#fff;color:#0f172a') + '">' + label + '</button>'; }
function html(){
  if (!allowed() || !M()) return '';
  var gs = groups(), qs = questions(), rc = recent(), sure = gs.filter(function(g){ return g.sure; }).length;
  var extra = gs.reduce(function(n, g){ return n + g.recs.length - 1; }, 0);
  var h = '<div data-ccm-merge-box style="margin-top:14px;border-top:1px solid #e2e8f0;padding-top:10px"><div style="font-weight:800;font-size:16px">🧹 Duplicate jobs</div>'
    + '<div style="font-size:12px;color:#475569;margin:2px 0 6px">' + gs.length + ' group' + (gs.length === 1 ? '' : 's') + ' · ' + extra + ' extra record' + (extra === 1 ? '' : 's') + '. A merge moves everything onto the job you keep and archives the others — nothing is deleted; Unmerge for 7 days.</div>'
    + (ST.msg ? '<div role="status" style="color:#166534;font-weight:600;margin:4px 0">' + esc(ST.msg) + '</div>' : '');
  qs.slice(0, 20).forEach(function(j){ var q = j.dupQuestion;
    h += '<div style="border:1px solid #fcd34d;background:#fffbeb;border-radius:10px;padding:8px 10px;margin-top:6px;font-size:13px"><b>' + esc(j.name || j.id) + '</b> — same as <b>' + esc(q.name || q.job) + '</b>? <span style="color:#64748b">' + esc(q.why) + '</span><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">'
      + btn('data-ccm-qyes="' + esc(j.id) + '" data-into="' + esc(q.job) + '"', ST.arm === 'q:' + j.id ? 'Tap again to merge' : 'Yes, merge', true, ST.arm === 'q:' + j.id) + btn('data-ccm-qno="' + esc(j.id) + '"', 'It’s a different job', false) + '</div></div>'; });
  if (gs.length) {
    h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">' + (ST.open ? '' : btn('data-ccm-show', 'Show the groups', false)) + (sure ? btn('data-ccm-all', ST.arm === 'all' ? 'Tap again: merge ' + sure + ' sure group' + (sure === 1 ? '' : 's') : 'Merge all sure groups (' + sure + ')', true, ST.arm === 'all') : '') + '</div>';
    if (ST.open) gs.slice(0, 30).forEach(function(g){
      h += '<div data-ccm-group="' + esc(g.key) + '" style="border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin-top:6px;font-size:13px"><div style="font-weight:700">' + esc(g.keep.name || g.keep.id) + ' <span style="color:#64748b;font-weight:400">— same ' + esc(g.by.join(', ')) + (g.sure ? ' · sure' : '') + '</span></div>';
      g.recs.forEach(function(r){ var c = counts(r), k = r.id === g.keep.id;
        h += '<label style="display:flex;gap:6px;align-items:flex-start;margin-top:4px"><input type="radio" name="k_' + esc(g.key) + '" data-ccm-keep="' + esc(r.id) + '" data-g="' + esc(g.key) + '"' + (k ? ' checked' : '') + '><span>' + (k ? '<b>Keep</b> ' : '') + esc(r.name || r.id) + ' <span style="color:#64748b">' + esc([r.id, po(r) ? 'PO ' + po(r) : '', r.status, day(r), srcOf(r), c.photos + ' photo project' + (c.photos === 1 ? '' : 's'), c.invoices + ' invoice' + (c.invoices === 1 ? '' : 's'), c.schedule + ' schedule', c.estimates + ' estimate' + (c.estimates === 1 ? '' : 's')].filter(Boolean).join(' · ')) + '</span></span></label>'; });
      h += '<div style="margin-top:6px">' + btn('data-ccm-merge="' + esc(g.key) + '"', ST.arm === g.key ? 'Tap again to merge into ' + esc(g.keep.name || g.keep.id) : 'Merge into ' + esc(g.keep.name || g.keep.id), true, ST.arm === g.key) + '</div></div>';
    });
  }
  if (rc.length) h += '<div style="font-weight:700;margin-top:10px">Merged in the last 7 days</div>' + rc.slice(0, 20).map(function(j){ return '<div style="font-size:13px;margin-top:4px">' + esc(j.name || j.id) + ' → ' + esc(j.mergedInto) + ' ' + btn('data-ccm-unmerge="' + esc(j.id) + '"', 'Unmerge', false) + '</div>'; }).join('');
  return h + '</div>';
}
function setDupOk(id){ var now = new Date().toISOString();
  try { if (W._setProjects) W._setProjects(function(l){ return arr(l).map(function(p){ if (p && p.id === id) { var o = Object.assign({}, p, { _dupOk: true, dupAnswered: { at: now, by: me() }, updatedAt: now, savedAt: now }); delete o.dupQuestion; return o; } return p; }); }); } catch (e) {} }
function click(t, repaint){
  if (!t || !t.closest) return false;
  var done = function(m){ ST.msg = m; repaint(); };
  if (t.closest('[data-ccm-show]')) { ST.open = true; repaint(); return true; }
  var kp = t.closest('[data-ccm-keep]'); if (kp) { ST.keep[kp.getAttribute('data-g')] = kp.getAttribute('data-ccm-keep'); ST.arm = ''; repaint(); return true; }
  var um = t.closest('[data-ccm-unmerge]'); if (um) { unmerge(um.getAttribute('data-ccm-unmerge')).then(function(r){ done(r.ok ? 'Unmerged — both jobs are back.' : 'Could not unmerge: ' + s(r.error)); }); return true; }
  var qn = t.closest('[data-ccm-qno]'); if (qn) { setDupOk(qn.getAttribute('data-ccm-qno')); done('OK — kept as its own job.'); return true; }
  var qy = t.closest('[data-ccm-qyes]'); if (qy) { var qid = qy.getAttribute('data-ccm-qyes');
    if (ST.arm !== 'q:' + qid) { ST.arm = 'q:' + qid; repaint(); return true; }
    ST.arm = ''; merge(qid, qy.getAttribute('data-into')).then(function(r){ done(r.ok ? 'Merged.' : 'Could not merge: ' + s(r.error)); }); return true; }
  if (t.closest('[data-ccm-all]')) { if (ST.arm !== 'all') { ST.arm = 'all'; repaint(); return true; }
    ST.arm = ''; mergeAllSure().then(function(r){ done('Merged ' + r.merged + ' record' + (r.merged === 1 ? '' : 's') + ' in ' + r.groups + ' group' + (r.groups === 1 ? '' : 's') + '.'); }); return true; }
  var b = t.closest('[data-ccm-merge]'); if (!b) return false;
  var key = b.getAttribute('data-ccm-merge');
  if (ST.arm !== key) { ST.arm = key; repaint(); return true; }
  ST.arm = ''; b.disabled = true;
  var g = groups().filter(function(x){ return x.key === key; })[0];
  if (!g) { done('That group changed — look again.'); return true; }
  mergeGroup(g).then(function(r){ done('Merged ' + r.n + ' into ' + (g.keep.name || g.keep.id) + (r.errs.length ? ' · ' + r.errs[0] : '') + '.'); });
  return true;
}

/* its own window (the To-Do line, the admin section) */
var OV = null, ADM = null;
function paint(){ if (ADM && !ADM.isConnected) ADM = null; if (ADM) ADM.innerHTML = html(); if (OV) { var b = OV.querySelector('[data-ccm-box]'); if (b) b.innerHTML = html() + '<div style="text-align:right;margin-top:12px"><button type="button" data-ccm-close style="padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer">Close</button></div>'; } }
function open(){
  if (!allowed()) return;
  if (!OV) { OV = D.createElement('div'); OV.id = 'gc-dupjobs-ov'; OV.setAttribute('data-gc-keep', '1');
    OV.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 12px';
    OV.innerHTML = '<div data-ccm-box style="background:#fff;color:#0f172a;max-width:760px;width:100%;border-radius:14px;padding:18px;box-shadow:0 10px 40px rgba(0,0,0,.25)"></div>';
    OV.addEventListener('click', function(e){ if (e.target === OV || e.target.closest('[data-ccm-close]')) { OV.remove(); OV = null; return; } click(e.target, paint); });
    D.body.appendChild(OV); }
  ST.open = true; paint();
}
W._gcDupReview = open;
W._gcCCMatchMerge = { groups: groups, html: html, click: click, merge: merge, unmerge: unmerge, mergeAllSure: mergeAllSure, open: open, guardList: guardList };
function addSection(){
  if (typeof W._gcAdmAddSection !== 'function') return false;
  W._gcAdmAddSection({ id: 'dupjobs', after: 'ccsync', ic: '🧹', t: 'Duplicate jobs', d: 'The same job more than once (PO, address + customer, CompanyCam / QuickBooks copies) · Merge into · Unmerge',
    render: function(box){ ADM = box; box.onclick = function(e){ click(e.target, paint); }; ST.open = true; box.innerHTML = html(); },
    count: function(){ var n = groups().length + questions().length; return n ? n + ' to look at' : ''; } });
  return true;
}
if (!addSection()) { var tr = 0, iv0 = RI.call(W, function(){ if (addSection() || ++tr > 120) clearInterval(iv0); }, 500); }
(function wrapTodo(){
  var n = 0, iv = RI.call(W, function(){
    var f = W._gcJOfficeTasks; if (typeof f !== 'function') { if (n++ > 120) clearInterval(iv); return; }
    clearInterval(iv); if (f.__ccmatch) return;
    var w = function(){
      var out = []; try { out = f.apply(this, arguments) || []; } catch (e) {}
      try { if (allowed()) {
        questions().slice(0, 5).forEach(function(j){ out.push({ id: 'dupq_' + j.id, cat: 'Jobs', label: '🧹 Same as ' + (j.dupQuestion.name || j.dupQuestion.job) + '? ' + (j.name || j.id), sub: 'Yes / It’s a different job', color: '#b45309', action: open }); });
      } } catch (e) {}
      return out;
    };
    Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} });
    w.__ccmatch = true; W._gcJOfficeTasks = w;
  }, 1000);
})();
})();
