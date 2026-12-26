/* ============================================================================
   GrayCo — ONE JOB PER CUSTOMER (patch DUPJOB5, owner 12/14: two pipeline jobs for one caller — same phone, same PM, two POs —
   "clearly a duplicate job here, shouldn't have those issues").   /dupjob.js  (rules: /dupjob-core.js → window.GCDupJob)
   Loaded at the end of index.html (tools/patch_DUPJOB5.py), after the CCMATCH guard and /onesource.js.

   1. PREVENT — every path that makes a job on this computer (Projects → New Project, 🚀 Launch Job / lead → job, estimate → pipeline,
      📤 Send estimate, Post job files, claim quick-create, invoice entry …) writes through the projects setter, whose bottom layer hands
      the list to window.__gcJobGuard. This file wraps that guard: a job NEW in that write is checked against the OPEN jobs by the
      customer's phone (last 10 digits), e-mail and site address (+ the last name), and the intake's own pointer (the server marks a call /
      LSA / website / e-mail lead from an open job's customer: leadExtra.attachToPid).
        · a person just clicked (Create / Save …) and it looks like an open job → the job waits and an in-page box asks
          "This looks like <job> — Open it / Create anyway" (no popup). Open it = the new details go onto that job as a note, nothing new;
          Create anyway = made as typed (remembered: _dupOk, dupjobOk).
        · made by code (a lead / call / estimate turned into a job by itself) and SURE → no second job: the call / note / lead goes onto
          the open job (activity note, leadIds, blanks filled), a toast says so; likely → made, with the existing "Same as …?" question.
        · only a FINISHED job for the same customer → a new job is fine (repeat customer): it gets the same customerId.
      A lead that arrives already marked by the server (attachToPid) is linked to that open job with a note on the job — no new job.
   2. DETECT — 🧮 Data check → "Jobs · duplicates": open jobs sharing a phone / e-mail / site address (onesource-core.js dup_contact) with
      "Merge…": the jobs side by side (customer, phone, e-mail, address, PM, PO, status, how each was made, what is on it), the one to keep
      (a radio), "Merge into <PO>" (tap twice — no popup) or "Not the same job". A merge moves the other job's estimates, invoices,
      change orders, expenses, schedule, files, payments, leads, job messages, RFIs / submittals / logs onto the kept job, folds its notes,
      activity, portal posts, contacts, photos and blank fields in, and ARCHIVES it (never deleted) with "Merged into <PO>". ↩ Undo: the
      toast right away, and the Data check lists merges of the last 7 days with "Undo merge".
      Projects row: a small "⧉ possible duplicate" chip → the Data check at that group.
   Roles, never names: the chip / the Data check for staff; Merge / Undo for admins, the office and PMs. Customers / subs never.
   No timer, no cloud read, nothing sent to anyone.
   Console: _gcDupJob.state()
   ========================================================================== */
(function (W, D) {
'use strict';
if (!W || !D || W._gcDupJob) return;
var C = W.GCDupJob; if (!C) { try { console.warn('[GC DUPJOB5] dupjob-core.js did not load'); } catch (e) {} return; }
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function jobs(){ return arr(crm().projects); }
function job(id){ return jobs().filter(function(p){ return p && s(p.id) === s(id); })[0] || null; }
function warn(e){ try { console.warn('[GC DUPJOB5]', e && e.message || e); } catch (x) {} }
function nowIso(){ return new Date().toISOString(); }
function ms(v){ if (v == null || v === '') return 0; if (typeof v === 'number') return v < 1e12 ? v * 1000 : v; var n = Date.parse(v); return isNaN(n) ? 0 : n; }
function hereDay(){ try { return W._gcDay ? s(W._gcDay()) : new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return ''; } }
function born(j){
  var a = ms(j && j.createdAt); if (a) return a;
  var c = s(j && j.created);
  /* ROLEDAY fix: Projects → + New Project writes only created: 'YYYY-MM-DD' (the UTC day, no time). Read as midnight it looked hours old, so
     the guard waved the new job through as "an older job a sync brought in" and the office never got the duplicate question. Today's bare
     date = just made (checked as new); an earlier day = that day. */
  if (/^\d{4}-\d{2}-\d{2}$/.test(c)) return c === new Date().toISOString().slice(0, 10) || c === hereDay() ? 0 : ms(c);   /* the date is the Memphis day now: after 6 PM it is one behind the UTC day */
  return ms(c) || 0;
}
var S = { held: 0, attached: 0, asked: 0, created: 0, opened: 0, merged: 0, unmerged: 0, linkedLeads: 0, repeat: 0, log: [] };
function log(x){ S.log.push(Object.assign({ at: nowIso() }, x)); if (S.log.length > 40) S.log.shift(); }

/* ── who ── */
function role(){ try { return W._gcRP && W._gcRP.role ? low(W._gcRP.role()) : ''; } catch (e) { return ''; } }
function meRec(){ var c = crm(); return W._gcMeNow || c.currentUser || c.user || {}; }
function meName(){ var m = meRec(); var n = s(m.name); if (n) return n; try { return s(W.localStorage.getItem('grayco_user')) || 'staff'; } catch (e) { return 'staff'; } }
function outsider(){ return /^(sub|subcontractor|customer|client|vendor)/.test(role()); }
function admin(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} var r = low(meRec().role) + ' ' + role(); return /admin|owner/.test(r) || low(meRec().payType) === 'owner'; }
function mayMerge(){ if (outsider()) return false; if (admin()) return true; var r = low(meRec().role || meRec().title) + ' ' + role(); return /office|\bpm\b|project manager|apm|assistant project manager|estimator/.test(r); }

/* ── a person's click: the last pointer / key press (a job made within 8 s of it is a person's) ── */
var LAST = 0;
['pointerdown', 'keydown', 'click'].forEach(function(t){ try { D.addEventListener(t, function(ev){ if (ev && ev.isTrusted !== false) LAST = Date.now(); }, true); } catch (e) {} });
function byPerson(){ return Date.now() - LAST < 8000; }   /* a real (trusted) press, not script-made activation */

/* ── toast (in page; optional Undo) ── */
function toast(msg, undo){
  try {
    var old = D.getElementById('gc-dj-toast'); if (old) old.remove();
    var t = D.createElement('div'); t.id = 'gc-dj-toast'; t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status');
    t.style.cssText = 'position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483400;background:#fff;color:#1f2937;border:1px solid #cbd5e1;padding:9px 12px;border-radius:10px;font:600 13px system-ui,-apple-system,Segoe UI,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.18);display:flex;gap:10px;align-items:center;max-width:92vw';
    var sp = D.createElement('span'); sp.textContent = msg; t.appendChild(sp);
    if (undo) { var b = D.createElement('button'); b.type = 'button'; b.textContent = '↩ Undo'; b.setAttribute('data-dj-undo', '1'); b.style.cssText = 'border:1px solid #cbd5e1;background:#f8fafc;color:#1f2937;border-radius:7px;padding:4px 10px;font:700 12px inherit;cursor:pointer';
      b.onclick = function(){ try { t.remove(); } catch (e) {} undo(); }; t.appendChild(b); }
    D.body.appendChild(t); later(function(){ try { t.remove(); } catch (e) {} }, undo ? 15000 : 6000);
  } catch (e) { warn(e); }
}

/* ══ 1 · the guard ══ */
var SEEN = Object.create(null), SEENn = 0, HELD = {}, ASKED = {};
W._gcJobRedirect = W._gcJobRedirect || {};
function prime(){ if (SEENn) return; jobs().forEach(function(p){ if (p && p.id != null && !(born(p) && Date.now() - born(p) < 3 * 60e3)) { SEEN[p.id] = 1; SEENn++; } }); if (!SEENn) SEENn = -1; }
function mine(r){ var by = s(r.createdBy || (r.auto && r.auto.by)); return !by || low(by) === low(meName()) || /^(crm|system|auto)/i.test(by); }
function guard(next){
  if (!Array.isArray(next)) return next;
  prime();
  var now = Date.now(), drop = {}, fold = {}, liveL = null;
  next.forEach(function(r){ if (r && r.id != null && !SEEN[r.id] && born(r) && now - born(r) > 3 * 60e3) SEEN[r.id] = 1; });   /* older jobs (a load / a sync) first */
  next.forEach(function(r){
    if (!r || r.id == null || SEEN[r.id] || r._dupOk === true || r.dupjobOk || r.dupQuestion || r._ccServer || r.deleted || r.archived || r.mergedInto) return;
    var b = born(r); if (b && now - b > 3 * 60e3) { SEEN[r.id] = 1; return; }   /* an older job a sync brought in */
    if (!mine(r)) { SEEN[r.id] = 1; return; }   /* another person's computer checked it */
    if (HELD[r.id]) { HELD[r.id].rec = r; drop[r.id] = 1; return; }   /* the same new job written again while the question is open */
    liveL = liveL || next.filter(function(p){ return p && p.id != null && SEEN[p.id] && !p.deleted && !p.archived && !p.mergedInto; });
    var m = C.match(r, liveL, { now: now });
    if (m.outcome === 'none') {
      if (m.repeatOf && m.customer && m.customer.customerId && !s(r.customerId)) { r.customerId = m.customer.customerId; r.repeatOf = s(m.repeatOf.id); S.repeat++; log({ op: 'repeat', id: r.id, of: m.repeatOf.id }); }
      SEEN[r.id] = 1; return;
    }
    if (byPerson() && !ASKED[r.id]) { HELD[r.id] = { rec: r, m: m }; drop[r.id] = 1; S.held++; later(function(){ ask(r.id); }, 0); return; }
    if (m.outcome === 'sure') {
      var k = fold[m.job.id] || m.job; fold[m.job.id] = C.attachFields(k, r, { why: 'same ' + C.byText(m.by), who: 'CRM' });
      drop[r.id] = 1; W._gcJobRedirect[r.id] = s(m.job.id); S.attached++; log({ op: 'attach', id: r.id, into: m.job.id, by: m.by });
      later(function(){ relink(r, m.job); toast('Same customer as ' + C.labelPo(m.job) + ' (same ' + C.byText(m.by) + ') — added to that job, not a second job.'); }, 0);
      return;
    }
    /* likely, made by code: made, with the "Same as …?" question the office already answers (patch CCMATCH) */
    r.dupQuestion = { job: s(m.job.id), name: s(m.job.name), why: s(m.why).slice(0, 200), at: new Date(now).toISOString(), via: 'DUPJOB5' };
    SEEN[r.id] = 1; log({ op: 'question', id: r.id, job: m.job.id });
  });
  if (!Object.keys(drop).length && !Object.keys(fold).length) return next;
  return next.filter(function(r){ return !(r && drop[r.id]); }).map(function(r){ return r && fold[r.id] ? fold[r.id] : r; });
}
var PREV = W.__gcJobGuard;
W.__gcJobGuard = function(list){ var l = list; try { l = guard(list); } catch (e) { warn(e); } return typeof PREV === 'function' ? PREV(l) : l; };

/* what pointed at the new job now points at the job it is: its estimate / lead (and anything else saved against the new id) */
function relink(r, into){
  var map = {}; map[s(r.id)] = s(into.id);
  moveChildren(map).then(function(){
    var lid = s(r.leadId || r.fromLeadId);
    if (lid && typeof W._setLeads === 'function') { try { W._setLeads(function(l){ return arr(l).map(function(x){ return x && s(x.id) === lid && (!s(x.projectId) || s(x.projectId) === s(r.id)) ? Object.assign({}, x, { projectId: s(into.id), pid: s(into.id), updatedAt: nowIso() }) : x; }); }); } catch (e) { warn(e); } }
  });
}

/* the in-page question for a person (no popup) */
function css(){
  if (D.getElementById('gc-dj-css')) return;
  var st = D.createElement('style'); st.id = 'gc-dj-css';
  st.textContent = [
    '.gc-dj-ov{position:fixed;inset:0;z-index:2147483350;background:rgba(17,24,39,.45);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font:14px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111827}',
    '.gc-dj-w{background:#fff;border-radius:12px;width:100%;max-width:520px;max-height:calc(100vh - 32px);overflow-y:auto;box-shadow:0 10px 40px rgba(0,0,0,.25);box-sizing:border-box;padding:16px}',
    '.gc-dj-w.wide{max-width:980px}.gc-dj-w h3{margin:0 0 4px;font-size:17px}.gc-dj-sub{color:#4b5563;font-size:13px;margin:0 0 10px}',
    '.gc-dj-job{border:1px solid #fcd34d;background:#fffbeb;border-radius:10px;padding:10px 12px;margin:8px 0}',
    '.gc-dj-b{border-radius:8px;padding:8px 12px;font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;border:1px solid #d1d5db;background:#fff;color:#374151}',
    '.gc-dj-b.pri{background:#166534;border-color:#166534;color:#fff}.gc-dj-b.arm{background:#b45309;border-color:#b45309;color:#fff}',
    '.gc-dj-row{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:10px}',
    '.gc-dj-cols{display:flex;gap:10px;flex-wrap:wrap}.gc-dj-col{flex:1;min-width:230px;border:1px solid #e5e7eb;border-radius:10px;padding:10px;box-sizing:border-box}',
    '.gc-dj-col.keep{border-color:#16a34a;box-shadow:0 0 0 2px #bbf7d0}.gc-dj-f{font-size:12.5px;margin-top:3px;word-break:break-word}.gc-dj-f span{color:#6b7280}',
    '.gc-dj-x{background:none;border:none;font-size:20px;cursor:pointer;color:#6b7280;line-height:1;float:right}',
    '@media (max-width:480px){.gc-dj-ov{padding:0;align-items:stretch}.gc-dj-w{max-height:100vh;border-radius:0}.gc-dj-col{min-width:100%}}'
  ].join('\n');
  D.head.appendChild(st);
}
function ask(id){
  var h = HELD[id]; if (!h) return; css(); S.asked++;
  var r = h.rec, m = h.m, j = m.job;
  var old = D.querySelector('[data-dj-ask="' + id + '"]'); if (old) return;
  var ov = D.createElement('div'); ov.className = 'gc-dj-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-dj-ask', id);
  ov.innerHTML = '<div class="gc-dj-w" role="dialog" aria-label="Possible duplicate job"><h3>This looks like a job you already have</h3>' +
    '<div class="gc-dj-sub">You are making <b>' + esc(r.name || 'a new job') + '</b>' + (s(r.client) ? ' for ' + esc(r.client) : '') + '.</div>' +
    '<div class="gc-dj-job"><b>' + esc(C.labelPo(j)) + '</b>' + (s(j.status) ? ' · ' + esc(j.status) : '') + (s(j.pm) ? ' · PM ' + esc(j.pm) : '') +
    '<div class="gc-dj-f"><span>Why:</span> ' + esc(m.why) + '</div>' + (s(j.client) ? '<div class="gc-dj-f"><span>Customer:</span> ' + esc(j.client) + '</div>' : '') +
    (s(j.address) ? '<div class="gc-dj-f"><span>Address:</span> ' + esc(j.address) + '</div>' : '') + '</div>' +
    '<div class="gc-dj-sub">Open it adds what you typed to that job as a note (no second job). Create anyway if this is separate work.</div>' +
    '<div class="gc-dj-row"><button type="button" class="gc-dj-b" data-dj-create="1">Create anyway</button><button type="button" class="gc-dj-b pri" data-dj-open="1">Open ' + esc(C.labelPo(j)) + '</button></div></div>';
  ov.addEventListener('click', function(ev){
    var t = ev.target; if (!t.closest) return;
    if (t.closest('[data-dj-open]')) { ov.remove(); useExisting(id); }
    else if (t.closest('[data-dj-create]')) { ov.remove(); createAnyway(id); }
  });
  ov.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') { ov.remove(); createAnyway(id); } });   /* closing never loses what was typed */
  D.body.appendChild(ov);
  later(function(){ try { ov.querySelector('[data-dj-open]').focus(); } catch (e) {} }, 30);
}
function setProjects(f){ var sp = W._setProjects; if (typeof sp !== 'function') { if (W._crm) W._crm.projects = f(jobs()); return; } try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {} sp(f); later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); }
function useExisting(id){
  var h = HELD[id]; if (!h) return; delete HELD[id]; ASKED[id] = 1; S.opened++;
  var j = job(h.m.job.id) || h.m.job, k2 = C.attachFields(j, h.rec, { why: 'same ' + C.byText(h.m.by), who: meName() });
  W._gcJobRedirect[id] = s(j.id);
  setProjects(function(l){ return arr(l).map(function(p){ return p && s(p.id) === s(j.id) ? k2 : p; }); });
  relink(h.rec, j); log({ op: 'open', id: id, into: j.id });
  try { if (typeof W._navToJob === 'function') W._navToJob(s(j.id)); else if (typeof W._openJobDetail === 'function') W._openJobDetail(k2); } catch (e) { warn(e); }
  toast('Opened ' + C.labelPo(j) + ' — what you typed is on it as a note.');
}
function createAnyway(id){
  var h = HELD[id]; if (!h) return; delete HELD[id]; ASKED[id] = 1; S.created++;
  var r = Object.assign({}, h.rec, { _dupOk: true, dupjobOk: { job: s(h.m.job.id), by: h.m.by, at: nowIso(), who: meName() } });
  if (h.m.repeatOf && h.m.customer && h.m.customer.customerId && !s(r.customerId)) r.customerId = h.m.customer.customerId;
  SEEN[id] = 1;
  setProjects(function(l){ l = arr(l); return l.some(function(p){ return p && s(p.id) === s(id); }) ? l : [r].concat(l); });
  log({ op: 'create', id: id, despite: h.m.job.id });
}

/* a lead the server already tied to an open job (same phone / e-mail): linked to that job + a note on the job; no new job is made */
var LINKED = {};
function linkLeads(){
  if (outsider() || typeof W._setLeads !== 'function') return;
  var todo = arr(crm().leads).filter(function(l){ var p = s(l && (l.attachToPid || (l.leadExtra && l.leadExtra.attachToPid))); return p && !LINKED[s(l.id)] && !l.dupjobLinked && !s(l.projectId) && C.open(job(p) || {}); });
  if (!todo.length) return;
  var at = nowIso(), byJob = {};
  todo.forEach(function(l){ LINKED[s(l.id)] = 1; var p = s(l.attachToPid || l.leadExtra.attachToPid); (byJob[p] = byJob[p] || []).push(l); });
  try { W._setLeads(function(L){ return arr(L).map(function(x){ return x && LINKED[s(x.id)] && !x.dupjobLinked && !s(x.projectId) ? Object.assign({}, x, { projectId: s(x.attachToPid), pid: s(x.attachToPid), dupjobLinked: at, updatedAt: at }) : x; }); }); } catch (e) { warn(e); return; }
  setProjects(function(list){ return arr(list).map(function(p){
    var ls = p && byJob[s(p.id)]; if (!ls) return p; var k = p;
    ls.forEach(function(l){ if (arr(k.activity).some(function(a){ return a && a.id === 'dupjob_t_' + s(l.id); })) return; k = C.attachFields(k, { id: l.id, name: l.name, leadId: l.id, notes: l.notes || l.scope }, { why: 'same ' + s(l.customerMatch || 'phone'), who: 'CRM', at: at }); });
    return k; }); });
  S.linkedLeads += todo.length; log({ op: 'leads', n: todo.length });
}
var pendL = false;
function soonLeads(){ if (pendL) return; pendL = true; later(function(){ pendL = false; try { linkLeads(); } catch (e) { warn(e); } }, 600); }
try { W.addEventListener('gc-sync-updated', soonLeads); } catch (e) {}

/* ══ 2 · groups, the Projects chip, merge / unmerge ══ */
var GC = { sig: '', g: [], by: {} };
function groups(){
  var l = jobs(), sig = l.length + '|' + (l[0] && l[0].id) + '|' + l.reduce(function(t, p){ return t + (p && p.updatedAt ? ms(p.updatedAt) % 9973 : 0); }, 0);
  if (GC.sig === sig) return GC.g;
  GC.sig = sig; GC.g = C.groups(l, { count: counts1 }); GC.by = {};
  GC.g.forEach(function(g){ g.pids.forEach(function(id){ GC.by[id] = g; }); });
  return GC.g;
}
var PILL = { fontSize: 9.5, fontWeight: 700, borderRadius: 999, padding: '1px 7px', marginLeft: 5, whiteSpace: 'nowrap', display: 'inline-block', lineHeight: '15px', verticalAlign: 'middle', fontFamily: 'inherit', cursor: 'pointer', background: '#fff7ed', color: '#9a3412', border: '1px solid #fdba74' };
function chip(jt, e){
  try {
    if (!jt || !e || outsider() || !C.open(jt)) return null;
    groups(); var g = GC.by[s(jt.id)]; if (!g) return null;
    var others = g.recs.filter(function(p){ return s(p.id) !== s(jt.id); }).map(function(p){ return C.labelPo(p); }).join(', ');
    return e.jsx('button', { type: 'button', 'data-gc-dupjob-chip': s(jt.id), title: 'Possible duplicate: same ' + C.byText(g.by) + ' as ' + others + ' — open the 🧮 Data check to merge',
      onClick: function(ev){ try { ev.stopPropagation(); ev.preventDefault(); } catch (x) {} openCheck(g); }, style: PILL, children: '⧉ possible duplicate' });
  } catch (x) { warn(x); return null; }
}
function openCheck(g){
  var O = W._gcOneSrc;
  if (O && O.openArea) { var f = arr(O.all && O.all().flags).filter(function(x){ return x.code === 'dup_contact' && x.fix && arr(x.fix.pids).join('|') === g.key; })[0]; return O.openArea('job', f && f.key); }
  return openMerge(g.pids);
}

/* what is on a job (shown in the merge view) */
var CHILD = ['estimates', 'invs', 'cos', 'expenses', 'schedule', 'projectDocs', 'projectPayments', 'leads', 'gc_job_messages', 'rfis', 'submittals', 'dailyLogs', 'punchList'];
var SETTER = { estimates: '_gcSetEstimates', invs: '_setInvoices', expenses: '_setExpenses', schedule: '_setSchedule', leads: '_setLeads', projectDocs: '_setProjectDocs' };
function pidIs(r, id){ return r && (s(r.pid) === id || s(r.projectId) === id || s(r.jobId) === id); }
function counts(j){ var c = crm(), id = s(j.id), n = function(k){ return arr(c[k]).filter(function(r){ return pidIs(r, id); }).length; };
  return { estimates: n('estimates'), invoices: arr(c.invs).length ? n('invs') : n('invoices'), schedule: n('schedule'), files: n('projectDocs') + arr(j.files).length, messages: arr(j.portalPosts).length + arr(j.messages).length, notes: arr(j.activity).length }; }
function counts1(j){ var c = counts(j); return c.estimates * 2 + c.invoices * 2 + c.schedule + c.files; }
function moveChildren(map, only){
  var moved = {};
  return CHILD.reduce(function(pr, key){ return pr.then(function(){
    return Promise.resolve(W.idbGet ? W.idbGet(key) : crm()[key]).catch(function(){ return null; }).then(function(list){
      if (!Array.isArray(list)) return;
      var ch = false, ids = [];
      var next = list.map(function(r){
        if (!r || typeof r !== 'object') return r;
        if (only && arr(only[key]).indexOf(r.id) < 0) return r;
        var o = null;
        ['pid', 'projectId', 'jobId'].forEach(function(f){ if (r[f] != null && map[s(r[f])]) { o = o || Object.assign({}, r); o[f] = map[s(r[f])]; } });
        if (o) { ch = true; ids.push(r.id); o.updatedAt = nowIso(); return o; } return r;
      });
      if (!ch) return;
      moved[key] = ids;
      var done = [];
      if (W.idbSet) done.push(Promise.resolve(W.idbSet(key, next)).catch(function(){}));
      try { if (W._gcApplySync) W._gcApplySync(key, next); } catch (e) {}
      try { if (SETTER[key] && typeof W[SETTER[key]] === 'function') W[SETTER[key]](next); else if (W._crm && Array.isArray(W._crm[key])) W._crm[key] = next; } catch (e) {}
      try { if (!W._gcApplySync && W._supaUpsert) W._supaUpsert(key, next); } catch (e) {}
      return Promise.all(done);
    });
  }); }, Promise.resolve()).then(function(){ return moved; });
}
function merge(dupId, keepId, why){
  if (!mayMerge()) return Promise.resolve({ ok: false, error: 'Only an admin, the office or a PM can merge jobs.' });
  var dup = job(dupId), keep = job(keepId);
  if (!dup || !keep || s(dupId) === s(keepId)) return Promise.resolve({ ok: false, error: 'Those jobs are not here.' });
  if (dup.mergedInto || dup.archived) return Promise.resolve({ ok: false, error: C.labelPo(dup) + ' is already archived.' });
  var map = {}; map[s(dupId)] = s(keepId);
  return moveChildren(map).then(function(moved){
    var keepNow = job(keepId) || keep, r = C.mergeFields(keepNow, job(dupId) || dup, { who: meName(), why: why, moved: moved });
    setProjects(function(l){ return arr(l).map(function(p){ return p && s(p.id) === s(keepId) ? r.keep : p && s(p.id) === s(dupId) ? r.dup : p; }); });
    W._gcJobRedirect[s(dupId)] = s(keepId); S.merged++; GC.sig = ''; try { if (W._gcOneSrc && W._gcOneSrc.clear) W._gcOneSrc.clear(); } catch (e) {} log({ op: 'merge', dup: dupId, keep: keepId, moved: moved });
    return { ok: true, moved: moved };
  });
}
function unmerge(dupId){
  if (!mayMerge()) { toast('Only an admin, the office or a PM can undo a merge.'); return Promise.resolve({ ok: false }); }
  var dup = job(dupId); if (!dup || !dup.mergedInto || !dup.mergeUndo) { toast('Nothing to undo.'); return Promise.resolve({ ok: false }); }
  var keepId = s(dup.mergedInto), map = {}; map[keepId] = s(dupId);
  return moveChildren(map, dup.mergeUndo.moved || {}).then(function(){
    var keep = job(keepId), r = keep ? C.unmergeFields(keep, job(dupId) || dup, { who: meName() }) : { keep: null, dup: C.unmergeFields({}, dup, {}).dup };
    setProjects(function(l){ return arr(l).map(function(p){ return p && r.keep && s(p.id) === keepId ? r.keep : p && s(p.id) === s(dupId) ? r.dup : p; }); });
    delete W._gcJobRedirect[s(dupId)]; S.unmerged++; GC.sig = ''; log({ op: 'unmerge', dup: dupId });
    toast('↩ ' + C.labelPo(dup) + ' is its own job again.'); repaint();
    return { ok: true };
  });
}
function notSameJobs(pids){
  if (!mayMerge()) return toast('Only an admin, the office or a PM can decide this.');
  var at = nowIso(), set = {}; pids.forEach(function(id){ set[s(id)] = 1; });
  setProjects(function(l){ return arr(l).map(function(p){ if (!p || !set[s(p.id)]) return p; var o = arr(p.dupNotSame).map(String); pids.forEach(function(id){ if (s(id) !== s(p.id) && o.indexOf(s(id)) < 0) o.push(s(id)); }); return Object.assign({}, p, { dupNotSame: o, dupNotSameBy: meName(), dupNotSameAt: at, updatedAt: at }); }); });
  GC.sig = ''; toast('Noted: they are different jobs — they will not be flagged again.'); repaint();
}
function undoFlags(){
  if (outsider()) return [];
  var now = Date.now();
  return jobs().filter(function(j){ return j && j.mergedInto && j.mergeUndo && j.mergeUndo.via === 'DUPJOB5' && now - ms(j.mergedAt) <= 7 * 864e5; }).map(function(j){
    var k = job(j.mergedInto);
    return { id: 'dup_merged:' + s(j.id), key: 'dupm_' + s(j.id), sev: 'low', area: 'job', code: 'dup_merged', what: 'Merged ' + C.labelPo(j) + ' into ' + (k ? C.labelPo(k) : s(j.mergedIntoPO || j.mergedInto)) + ' on ' + s(j.mergedAt).slice(0, 10) + (j.mergeUndo.by ? ' by ' + j.mergeUndo.by : '') + ' — archived, not deleted.',
      where: { pid: s(j.mergedInto), name: k ? s(k.name) : '', po: k ? C.po(k) : '', kind: 'merged' }, fix: { label: '↩ Undo merge', act: 'dupUnmerge', pid: s(j.id) } };
  });
}
function repaint(){ try { if (W._gcOneSrc && W._gcOneSrc.clear) W._gcOneSrc.clear(); } catch (e) {} try { if (D.querySelector('[data-os-modal="admin"]') && W._gcOneSrc) W._gcOneSrc.openAll(); } catch (e) {} try { if (W.__GC_REFRESH_UI__) W.__GC_REFRESH_UI__(); } catch (e) {} }

/* the merge view: the jobs side by side, the one to keep, Merge (tap twice) / Not the same job */
var MV = { pids: [], keep: '', arm: false };
function openMerge(pids){
  if (outsider()) return;
  css();
  var ps = arr(pids).map(job).filter(function(p){ return p && !p.mergedInto && !p.archived; });
  if (ps.length < 2) { toast('Already merged or archived.'); return; }
  if (MV.pids.join('|') !== ps.map(function(p){ return s(p.id); }).join('|')) { MV.pids = ps.map(function(p){ return s(p.id); }); MV.keep = s((C.keepOf(ps, { count: counts1 }) || ps[0]).id); }
  MV.arm = false;
  var old = D.querySelector('[data-dj-merge]'); if (old) old.remove();
  var ov = D.createElement('div'); ov.className = 'gc-dj-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-dj-merge', '1'); ov.style.zIndex = '2147483360';
  function draw(){
    var kp = job(MV.keep) || ps[0], may = mayMerge(), g = C.groups(ps, {})[0];
    var F = [['PO', function(p){ return C.po(p); }], ['Status', function(p){ return p.status; }], ['Customer', function(p){ return p.client || p.customerName; }], ['Phone', function(p){ return C.tidyPhone(p.clientPhone || p.phone || p.customerPhone) || p.clientPhone || p.phone; }],
      ['E-mail', function(p){ return p.clientEmail || p.email; }], ['Site address', function(p){ return p.jobAddress || p.address; }], ['PM', function(p){ return p.pm; }], ['Created', function(p){ return s(p.createdAt || p.created).slice(0, 10); }],
      ['How it was made', function(p){ return C.originOf(p); }], ['On it', function(p){ var c = counts(p); return c.estimates + ' estimate(s) · ' + c.invoices + ' invoice(s) · ' + c.schedule + ' schedule · ' + c.files + ' file(s) · ' + c.messages + ' message(s) · ' + c.notes + ' note(s)'; }]];
    var cols = ps.map(function(p){ var k = s(p.id) === MV.keep;
      return '<label class="gc-dj-col' + (k ? ' keep' : '') + '" data-dj-col="' + esc(p.id) + '"><div><input type="radio" name="gc-dj-keep" data-dj-keep="' + esc(p.id) + '"' + (k ? ' checked' : '') + (may ? '' : ' disabled') + '> <b>' + (k ? 'Keep: ' : '') + esc(p.name || p.id) + '</b></div>' +
        F.map(function(f){ return '<div class="gc-dj-f"><span>' + esc(f[0]) + ':</span> ' + esc(f[1](p) || '—') + '</div>'; }).join('') + '</label>'; }).join('');
    ov.innerHTML = '<div class="gc-dj-w wide" role="dialog" aria-label="Merge duplicate jobs"><button class="gc-dj-x" data-dj-x="1" aria-label="Close">×</button><h3>Merge duplicate jobs</h3>' +
      '<div class="gc-dj-sub">Same ' + esc(C.byText(g ? g.by : ['phone'])) + '. Pick the job to keep. The other' + (ps.length > 2 ? 's’' : '’s') + ' notes, messages, files, estimates, invoices, schedule and contacts move onto it, and ' + (ps.length > 2 ? 'they are' : 'it is') + ' archived (never deleted) with “Merged into ' + esc(C.po(kp) || C.label(kp)) + '”. ↩ Undo any time in the 🧮 Data check for 7 days.</div>' +
      '<div class="gc-dj-cols">' + cols + '</div>' +
      (may ? '<div class="gc-dj-row"><button type="button" class="gc-dj-b" data-dj-notsame="1">Not the same job</button><button type="button" class="gc-dj-b ' + (MV.arm ? 'arm' : 'pri') + '" data-dj-go="1">' + (MV.arm ? 'Tap again to merge into ' + esc(C.labelPo(kp)) : 'Merge into ' + esc(C.labelPo(kp))) + '</button></div>'
        : '<div class="gc-dj-sub" style="margin-top:10px">An admin, the office or a PM can merge these.</div>') + '</div>';
  }
  draw();
  ov.addEventListener('change', function(ev){ var t = ev.target; if (t && t.hasAttribute && t.hasAttribute('data-dj-keep')) { MV.keep = t.getAttribute('data-dj-keep'); MV.arm = false; draw(); } });
  ov.addEventListener('click', function(ev){
    var t = ev.target; if (!t.closest) return;
    if (t === ov || t.closest('[data-dj-x]')) return ov.remove();
    if (t.closest('[data-dj-notsame]')) { ov.remove(); return notSameJobs(MV.pids); }
    if (!t.closest('[data-dj-go]')) return;
    if (!MV.arm) { MV.arm = true; return draw(); }
    var keepId = MV.keep, dups = MV.pids.filter(function(id){ return id !== keepId; }), kp = job(keepId), why = 'same ' + C.byText(C.groups(ps, {})[0] ? C.groups(ps, {})[0].by : ['phone']);
    var b = t.closest('[data-dj-go]'); b.disabled = true; b.textContent = 'Merging…';
    dups.reduce(function(pr, id){ return pr.then(function(acc){ return merge(id, keepId, why).then(function(x){ acc.push(x); return acc; }); }); }, Promise.resolve([])).then(function(res){
      ov.remove(); MV.pids = [];
      var bad = res.filter(function(x){ return !x.ok; });
      if (bad.length) toast(bad[0].error || 'Could not merge.');
      else toast('Merged into ' + C.labelPo(kp) + ' — the other job is archived.', function(){ dups.reduce(function(pr, id){ return pr.then(function(){ return unmerge(id); }); }, Promise.resolve()); });
      repaint();
    });
  });
  D.body.appendChild(ov);
}

/* lists arrive → link the server-tied leads once (no timer) */
var T0 = Date.now();
(function first(){ if (arr(crm().projects).length && arr(crm().leads).length) return soonLeads(); if (Date.now() - T0 < 60000) later(first, 2000); })();

W._gcDupJob = { core: C, guard: guard, chip: chip, groups: groups, openMerge: openMerge, merge: merge, unmerge: unmerge, notSame: notSameJobs, undoFlags: undoFlags, linkLeads: linkLeads, ask: ask,
  held: function(){ return Object.keys(HELD); }, state: function(){ var o = {}; Object.keys(S).forEach(function(k){ o[k] = k === 'log' ? S.log.slice(-20) : S[k]; }); o.held = Object.keys(HELD).length; return o; } };
try { console.log('[GC] One job per customer: phone / e-mail / site address checked before a job is made; Data check → Merge (patch DUPJOB5) — _gcDupJob.state()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
