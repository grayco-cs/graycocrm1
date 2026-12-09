/* __GC_PATCH_LEJOBS__ — 🧾 Log Expense: the Job list (patch LEJOBS, owner 12/9 screenshot: "the Job drop-down only offers one job").
   ROOT CAUSE: GrayCo Field's 🧾 Log Expense built its Job <select> ONCE, from window._crm.projects as it was the moment the
   screen opened, with no other rule: on a phone that opens it before the company's job list is in (Home is drawn from the
   phone's own saved list first) the list was empty or partial and never filled in afterwards — the only job left was the one
   patch POGUARD's PO box adds when a PO is picked ("PO L705 · <that job's name>", a job named after a person). When the list
   WAS there it held every job, deleted / lost / finished ones included, in storage order, labelled by name only.
   NOW (window._gcLeJobs):
   • WHO (owner 12/9, role / assignment based, never names):
     · Owners / admins / the office (the Projects screen's rule, window._gcProjSeesAll; an admin's "View as" follows the
       viewed person): every open job; the receipt posts directly.
     · PMs and estimators: "Your jobs" (PM / APM / estimator on it) first — posts directly; then "Other jobs (needs
       approval)" — any other open job (they were helping someone). A receipt there is saved as pending and put on the
       existing expense approval list (gc_expense_approvals pending_pm, that job's PM; no PM → the office; the office can
       always approve — ✅ Approvals / Expenses to Approve, _gcApproveExpense / _gcRejectExpense). "⏳ Sent to <PM> / office
       for approval". Approved → on the job as normal; not approved → kept on record (never deleted), and the poster sees
       it on this screen ("Your receipts on other jobs").
     · everyone else (field crew …): the jobs the existing role scope gives them (window._gcProjScope) plus the jobs they are
       on the crew of, or on the schedule of (two weeks either side).
     The company filter (window._gcCo) is kept.
   • WHICH: active, in progress, on hold and the pipeline (lead / bidding / estimating / estimate sent …). Never a deleted,
     archived, lost, cancelled, complete or closed job — except the job the screen was opened on.
   • ORDER: active jobs first, then the most recently updated.
   • LABEL: "PO L705 · <job name> — <customer>"; a job named after its customer (or a staff member) shows its street or type
     as the job part, never a person's name alone.
   • FRESH: the list is drawn again from the current job list whenever the drop-down is touched and the jobs changed, so a
     list that came in after the screen opened is there. ＋ New project… and the PO box (picking a job fills it) are kept;
     saving is unchanged except a PM / estimator's receipt on a job that is not theirs (above).
   No timers, no network. */
(function(){
'use strict';
if (window.__GC_PATCH_LEJOBS__) return; window.__GC_PATCH_LEJOBS__ = true;
var W = window, D = document;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }

/* the job list: the app's own; while that is still empty, the list the phone opened with */
function allJobs(){
  var L = arr(crm().projects);
  if (!L.length) { try { var b = W._gcBootLists && W._gcBootLists.lists && W._gcBootLists.lists(); if (b) L = arr(b.projects); } catch (e) {} }
  try { if (L.length && typeof W._gcStripDeletedProjects === 'function') L = arr(W._gcStripDeletedProjects(L)); } catch (e) {}
  return L.filter(function(p){ return p.id != null && s(p.id) !== ''; });
}

var GONE = /(delet|archiv|\blost\b|cancel|complete|\bclosed?\b|\bdead\b|\bvoid|declin|reject|not awarded|no bid)/;
var ACTIVE = /(^|[^a-z])(active|in[ -]?progress|started|underway|production|mobiliz)/;
function removed(p){ return p.deleted === true || p._deleted === true || p.archived === true || p.isArchived === true || p.lost === true || !!s(p.deletedAt); }
function open(p){ return !removed(p) && !GONE.test(low(p.status || p.stage)); }
function active(p){ var t = low(p.status || p.stage); return ACTIVE.test(t) && !/inactive/.test(t); }
function when(p){ var t = 0; ['updatedAt', '_updatedAt', 'lastUpdated', 'modifiedAt', 'savedAt', 'createdAt', 'created'].some(function(k){ var x = Date.parse(s(p[k])); if (isFinite(x) && x > 0) { t = x; return true; } return false; }); return t; }

/* who is looking */
function auth(){ try { return W.__GC_AUTH__ || null; } catch (e) { return null; } }
function viewer(){ var v = null; try { if (typeof W._gcProjViewer === 'function') v = W._gcProjViewer(); } catch (e) {} if (!v) { try { v = W._gcMeNow || null; } catch (e) {} } return v; }
function seesAll(){
  var v = viewer();
  if (v && (s(v.name) || s(v.email))) { try { if (typeof W._gcProjSeesAll === 'function') return !!W._gcProjSeesAll(); } catch (e) {} }
  try { var a = auth(); if (a && a.isAdmin && a.isAdmin()) return true; } catch (e) {}
  try { if (typeof W._gcFullAccess === 'function' && W._gcFullAccess()) return true; } catch (e) {}
  return false;
}
function myKeys(){
  var v = viewer() || {}, k = [low(v.name), low(v.email)], em = '';
  try { var a = auth(); em = low(a && a.email && a.email()); } catch (e) {}
  if (em) { k.push(em); k.push(em.split('@')[0]); }
  return k.filter(function(x, i, l){ return x && l.indexOf(x) === i; });
}
var CREW_F = ['pm', 'apm', 'assistantPm', 'projectManager', 'superintendent', 'superName', 'mitTech', 'envTech', 'tech', 'cleanTech', 'abatementSupervisor', 'crew', 'crewNames', 'assigned', 'assignedTo', 'team'];
var SCHED_F = ['assignee', 'assignees', 'assignedTo', 'crew', 'who', 'people', 'tech', 'techs', 'employee', 'employees', 'user'];
function namesOf(x, fields){
  var out = [];
  fields.forEach(function(f){ var v = x && x[f]; (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\s*[,;\/&]\s*|\s+and\s+/) : []).forEach(function(n){ n = low(typeof n === 'object' && n ? (n.name || n.email) : n); if (n && out.indexOf(n) < 0) out.push(n); }); });
  return out;
}
function assignedIds(list){
  var ids = {}, keys = myKeys();
  try { if (typeof W._gcProjScope === 'function') arr(W._gcProjScope(list)).forEach(function(p){ ids[s(p.id)] = 1; }); } catch (e) {}
  if (!keys.length) return ids;
  list.forEach(function(p){ if (namesOf(p, CREW_F).some(function(n){ return keys.indexOf(n) > -1; })) ids[s(p.id)] = 1; });
  var lo = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10), hi = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  arr(crm().schedule).forEach(function(x){
    var d = s(x.date || x.start).slice(0, 10), pid = s(x.pid || x.projectId || x.jobId);
    if (!pid || x.deleted || !d || d < lo || d > hi) return;
    if (namesOf(x, SCHED_F).some(function(n){ return keys.indexOf(n) > -1; })) ids[pid] = 1;
  });
  return ids;
}
function coPass(p){ try { var C = W._gcCo; if (C && C.filter && C.filter() !== 'all' && C.passJob) return !!C.passJob(p); } catch (e) {} return true; }

/* PMs and estimators (owner 12/9): their own jobs (PM / APM / estimator) post directly; any other open job may be picked
   ("they were helping someone") and then waits for that job's PM or the office to approve it */
function role(){ var r = ''; try { if (W._gcRP && typeof W._gcRP.role === 'function') r = s(W._gcRP.role()); } catch (e) {} if (!r) r = s((viewer() || {}).role); return r; }
function pmEst(){ return /project manager|^pm$|\bapm\b|assistant pm|estimat/i.test(role()); }
function mode(){ return seesAll() ? 'all' : pmEst() ? 'pmest' : 'assigned'; }
var OWN_F = ['apm', 'assistantPm', 'projectManager', 'estimator', 'estimatorName', 'estimatorEmail'];
function ownIds(list){
  var ids = {}, v = viewer() || {}, keys = myKeys();
  list.forEach(function(p){
    var id = s(p.id), hit = false;
    try { if (typeof W._gcSamePM === 'function' && s(p.pm)) hit = !!W._gcSamePM(p.pm, v, p); else hit = !!s(p.pm) && keys.indexOf(low(p.pm)) > -1; } catch (e) {}
    try { if (!hit && W._gcEstProjects && typeof W._gcEstProjects.estimatedBy === 'function') hit = !!W._gcEstProjects.estimatedBy(p, v); } catch (e) {}
    try { if (!hit && typeof W._gcProjMine === 'function') hit = !!W._gcProjMine(p, v); } catch (e) {}
    if (!hit && keys.length) hit = namesOf(p, OWN_F).some(function(n){ return keys.indexOf(n) > -1; });
    if (hit) ids[id] = 1;
  });
  return ids;
}
function order(L){
  return L.map(function(p, i){ return { p: p, a: active(p) ? 0 : 1, t: when(p), i: i }; })
    .sort(function(x, y){ return x.a - y.a || y.t - x.t || x.i - y.i; }).map(function(x){ return x.p; });
}
/* { mode, own: [jobs posted directly], other: [jobs that need approval] }; keepPid = the job the screen is on (always kept) */
function groups(keepPid){
  keepPid = s(keepPid);
  var L = allJobs(), m = mode(), seen = {};
  L = L.filter(function(p){ var id = s(p.id); if (seen[id]) return false; seen[id] = 1; return (keepPid && id === keepPid) || (open(p) && coPass(p)); });
  if (m === 'all') return { mode: m, own: order(L), other: [] };
  if (m === 'pmest') { var o = ownIds(L); return { mode: m, own: order(L.filter(function(p){ return o[s(p.id)]; })), other: order(L.filter(function(p){ return !o[s(p.id)]; })) }; }
  var a = assignedIds(L);
  return { mode: m, own: order(L.filter(function(p){ return a[s(p.id)] || (keepPid && s(p.id) === keepPid); })), other: [] };
}
function list(keepPid){ var g = groups(keepPid); return g.own.concat(g.other); }
/* does a receipt on this job wait for approval? (a PM / estimator on a job that is not theirs) */
function needsApproval(pid){ pid = s(pid); if (!pid || mode() !== 'pmest') return false; var p = allJobs().filter(function(x){ return s(x.id) === pid; })[0]; return !!p && !ownIds([p])[pid]; }

/* the label: "PO L705 · <job> — <customer>" */
function staffNames(){ var m = {}; arr(crm().users).forEach(function(u){ if (s(u.name)) m[low(u.name)] = 1; }); return m; }
function label(p, staff){
  staff = staff || staffNames();
  var po = s(p.autoPO || p.poNumber || p.po), name = s(p.name || p.projectName || p.title), cust = s(p.client || p.customer || p.clientName || p.customerName || p.company);
  var street = s(p.address || p.jobAddress || p.siteAddress || p.street).split(',')[0].trim(), kind = s(p.type || p.jobType || p.trade);
  var job = name;
  if (cust && job && low(job).indexOf(low(cust)) === 0 && job.length > cust.length) job = job.slice(cust.length).replace(/^[\s—–:,·-]+/, '') || name;   /* "EAN Holdings — remodel" → "remodel" */
  var person = !job || (cust && low(job) === low(cust)) || !!staff[low(job)];
  if (person) {
    if (!cust && job && !staff[low(job)]) cust = job;   /* a job named after its customer */
    job = street || (kind ? kind + ' job' : '') || (cust ? 'Job' : (s(p.id) ? 'Job ' + s(p.id) : 'Job'));
  }
  var head = (po ? 'PO ' + po + ' · ' : '') + job;
  return cust && low(cust) !== low(job) ? head + ' — ' + cust : head;
}

var OTHER = 'Other jobs (needs approval)';
function optionsHtml(selPid){
  selPid = s(selPid); var staff = staffNames(), g = groups(selPid);
  var one = function(p){ var id = s(p.id); return '<option value="' + esc(id) + '" data-gc-keep="1" data-lej="1"' + (id === selPid ? ' selected' : '') + '>' + esc(label(p, staff)) + '</option>'; };
  if (g.mode !== 'pmest') return g.own.map(one).join('');
  return '<optgroup label="Your jobs" data-lej="1">' + g.own.map(one).join('') + '</optgroup>' + (g.other.length ? '<optgroup label="' + esc(OTHER) + '" data-lej="1">' + g.other.map(one).join('') + '</optgroup>' : '');
}
function sig(g){ var f = function(p){ return s(p.id) + ':' + when(p) + ':' + low(p.status); }; return g.mode + '#' + g.own.map(f).join('|') + '#' + g.other.map(f).join('|'); }

/* draw the Job drop-down again from the current job list (only when the jobs changed); keeps its pick, the
   "-- pick a job --" line, ＋ New project… and anything else that is not a job */
function refresh(sel, force){
  if (!sel || !sel.options) return false;
  var cur = s(sel.value), g = groups(cur), k = sig(g);
  if (!force && sel.__lejSig === k) return false;
  sel.__lejSig = k;
  var ids = {}; g.own.concat(g.other).forEach(function(p){ ids[s(p.id)] = 1; });
  [].slice.call(sel.querySelectorAll('optgroup[data-lej]')).forEach(function(o){ o.remove(); });
  [].slice.call(sel.options).forEach(function(o){ var v = s(o.value); if (o.getAttribute('data-lej') || (v && v.indexOf('__') !== 0 && ids[v])) o.remove(); });
  var staff = staffNames();
  var mk = function(p){ var o = D.createElement('option'); o.value = s(p.id); o.textContent = label(p, staff); o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-lej', '1'); return o; };
  if (g.mode !== 'pmest') { var fr = D.createDocumentFragment(); g.own.forEach(function(p){ fr.appendChild(mk(p)); }); sel.appendChild(fr); }
  else {
    var g1 = D.createElement('optgroup'); g1.label = 'Your jobs'; g1.setAttribute('data-lej', '1'); g.own.forEach(function(p){ g1.appendChild(mk(p)); }); sel.appendChild(g1);
    if (g.other.length) { var g2 = D.createElement('optgroup'); g2.label = OTHER; g2.setAttribute('data-lej', '1'); g.other.forEach(function(p){ g2.appendChild(mk(p)); }); sel.appendChild(g2); }
  }
  if (cur) sel.value = cur;
  return true;
}

/* ── a receipt on someone else's job: saved, NOT on the job yet — the existing expense approval (gc_expense_approvals,
   ✅ Approvals / Expenses to Approve, _gcApproveExpense / _gcRejectExpense) for that job's PM or the office ── */
function myEmail(){ try { var a = auth(); return low(a && a.email && a.email()); } catch (e) { return ''; } }
function myName(){ var v = viewer() || {}; return s(v.name) || myEmail() || 'someone'; }
function jobOf(pid){ pid = s(pid); return allJobs().filter(function(p){ return s(p.id) === pid; })[0] || null; }
function toWhom(p){ return s(p && p.pm) ? s(p.pm) + ' / office' : 'the office'; }
function lsQ(){ try { var v = JSON.parse(localStorage.getItem('gc_expense_approvals') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
/* called by the Save button right before the expense is stored: marks it waiting when it is not this person's job */
function beforeSave(exp){
  if (!exp || !needsApproval(exp.pid)) return null;
  var p = jobOf(exp.pid), now = new Date().toISOString();
  exp.status = 'pending'; exp.approved = false; exp.needsApproval = true; exp.crossJob = true;
  exp.approvalTo = toWhom(p); exp.approvalPm = s(p && p.pm); exp.lejBy = myName(); exp.lejByEmail = myEmail(); exp.enteredAt = exp.enteredAt || now;
  return { to: exp.approvalTo };
}
/* … and right after: the approval entry for that job's PM (no PM: the office; the office can always approve) */
function afterSave(exp, ov){
  if (!exp || !exp.crossJob) return;
  var p = jobOf(exp.pid), now = new Date().toISOString(), q = lsQ().filter(function(a){ return !(a && s(a.expId) === s(exp.id)); });
  q.unshift({ id: 'expId:' + exp.id, expId: exp.id, jobId: exp.pid, pm: s(p && p.pm) || null, amount: exp.amt, payee: s(exp.vendor), desc: s(exp.desc || exp.category),
    matched: true, status: 'pending_pm', enteredAt: now, source: 'field', crossJob: true, by: exp.lejBy, byEmail: exp.lejByEmail, updatedAt: now });
  try { localStorage.setItem('gc_expense_approvals', JSON.stringify(q)); } catch (e) {}
  try { if (W.idbSet) W.idbSet('gc_expense_approvals', q); } catch (e) {}
  try { if (typeof W._supaUpsert === 'function') W._supaUpsert('gc_expense_approvals', q); } catch (e) {}
  try { if (W.__GC_ALERT_BAR__ && W.__GC_ALERT_BAR__.addAlert) W.__GC_ALERT_BAR__.addAlert(); } catch (e) {}
  var msg = ov && ov.querySelector('#_leMsg');
  if (msg) { msg.style.color = '#fbbf24'; msg.textContent = '⏳ Sent to ' + exp.approvalTo + ' for approval — it goes on ' + (p ? label(p) : 'the job') + ' once approved.'; }
}
/* the poster's own receipts that waited for approval (last 30 days): waiting / approved / not approved — shown on this screen */
function mineHtml(){
  var em = myEmail(), nm = low(myName()); if (!em && !nm) return '';
  var cut = Date.now() - 30 * 864e5, qa = {};
  lsQ().concat(arr(crm().gc_expense_approvals)).forEach(function(a){ if (a && a.expId) qa[s(a.expId)] = low(a.status) + '|' + s(a.approvedBy); });
  var L = arr(crm().expenses).filter(function(e){ return e.crossJob === true && (em ? low(e.lejByEmail) === em : low(e.lejBy) === nm) && Date.parse(s(e.enteredAt || e.at)) >= cut; })
    .sort(function(a, b){ return s(b.enteredAt || b.at).localeCompare(s(a.enteredAt || a.at)); }).slice(0, 5);
  if (!L.length) return '';
  return '<div style="font-size:12px;color:#9fb3c8;margin:0 0 4px">Your receipts on other jobs</div>' + L.map(function(e){
    var st = (qa[s(e.id)] || '').split('|'), rej = e.rejected === true || /^(rejected|denied)$/.test(st[0]) || /^(rejected|denied)$/.test(low(e.status));
    var ok = !rej && (e._posted === true || /^approved/.test(st[0]) || low(e.status) === 'approved');
    var p = jobOf(e.pid), amt = '$' + (parseFloat(e.amt) || 0).toFixed(2);
    var what = rej ? '✕ Not approved' + (st[1] ? ' by ' + st[1] : '') + ' — kept on record, not on the job' : ok ? '✓ Approved — on the job' : '⏳ Waiting for ' + (s(e.approvalTo) || toWhom(p));
    return '<div data-lej-mine="' + esc(e.id) + '" data-st="' + (rej ? 'rejected' : ok ? 'approved' : 'waiting') + '" style="font-size:12.5px;padding:6px 8px;margin:0 0 4px;border-radius:8px;background:rgba(255,255,255,.06);color:' + (rej ? '#fca5a5' : ok ? '#86efac' : '#fde68a') + '">' +
      esc(amt + ' · ' + (p ? label(p) : 'job ' + s(e.pid))) + '<br>' + esc(what) + '</div>';
  }).join('');
}
function wire(sel){
  if (!sel || sel.__lej) return; sel.__lej = true;
  sel.__lejSig = sig(groups(s(sel.value)));
  var go = function(){ try { refresh(sel); } catch (e) {} };
  ['pointerdown', 'touchstart', 'mousedown', 'focus', 'keydown'].forEach(function(ev){ sel.addEventListener(ev, go, ev === 'touchstart' ? { passive: true } : false); });
  /* a PM / estimator: a note under the drop-down when the job picked is not theirs, and their receipts that waited */
  if (mode() !== 'pmest') return;
  var note = D.createElement('div'); note.id = '_lejNote'; note.style.cssText = 'display:none;font-size:12.5px;color:#fde68a;margin:-6px 0 10px';
  sel.parentNode.insertBefore(note, sel.nextSibling);
  var show = function(){ var p = jobOf(sel.value); if (p && needsApproval(p.id)) { note.style.display = ''; note.textContent = '⏳ Not your job — this receipt goes to ' + toWhom(p) + ' for approval before it is on the job.'; } else { note.style.display = 'none'; note.textContent = ''; } };
  sel.addEventListener('change', show); show();
  var h = mineHtml(); if (h) { var box = D.createElement('div'); box.id = '_lejMine'; box.style.cssText = 'margin:0 0 12px'; box.innerHTML = h; var lab = sel.previousElementSibling; sel.parentNode.insertBefore(box, lab && lab.tagName === 'LABEL' ? lab : sel); }
}

W._gcLeJobs = { list: list, groups: groups, label: label, options: optionsHtml, refresh: refresh, wire: wire, open: open, seesAll: seesAll, mode: mode, needsApproval: needsApproval, beforeSave: beforeSave, afterSave: afterSave };
try { console.log('[GC] 🧾 Log Expense job list (patch LEJOBS) — _gcLeJobs'); } catch (e) {}
})();
