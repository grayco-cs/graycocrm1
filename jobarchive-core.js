/* jobarchive-core.js — patch JOBARCHIVE: the quarterly archive of finished jobs' FILES (owner decisions 12/14). Shared by the CRM
   page (jobarchive-ui.js) and the server (netlify/functions/_lib/jobarchive.js). Pure rules: no network, no clock of its own.

   WHAT "FINISHED" MEANS (owner): a job is final only when the PM has closed it out (✅ Close out job — the PM's manual closeout,
   or an Admin waiver) AND all money is paid, papers signed, punch done and nothing else is open. The archive clock starts at the
   later of the closeout date and the last payment date.
     closeoutOf(p) reads the closeout record: p.closeout.{at|date} (claude/payreview), else p.closedOutAt / p.closeoutAt /
     p.pmCloseoutAt / p.closeoutDate; an Admin waiver p.closeoutWaived = { at, by } counts too. No closeout → never eligible.
   TIMING: finished + 3 months, rounded UP to the next quarter end (Mar 31 / Jun 30 / Sep 30 / Dec 31), + 5 days' grace.
   BLOCKERS (re-checked at every step): status not Complete/Closed, no closeout, not fully paid, open client invoices, unpaid /
   unapproved sub bills, open change orders, open punch items, future schedule entries, open warranty / claim items, pending
   approvals, papers waiting for a signature, open RFIs / submittals.
   Window: GCJobArchive (browser) / module.exports (server). */
(function(root, factory){
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GCJobArchive = api;
})(this, function(){
'use strict';
var GRACE_DAYS = 5, MONTHS = 3, LINK_DAYS = 30, REMIND_DAYS = 14, ZIP_KEEP_DAYS = 30;
var FOLDERS = ['Plans', 'Contracts', 'Permits', 'Sub Docs', 'Receipts', 'Change Orders', 'Invoices', 'Insurance Certs', 'Bid Responses', 'Warranty', 'Specs', 'Photos', 'Other'];

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function pidOf(r){ return s(r && (r.pid != null && r.pid !== '' ? r.pid : (r.projectId || r.jobId || r.project_id))); }
function ymd(v){
  var t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  if (!t) return ''; var d = new Date(t); return isNaN(d) ? '' : d.toISOString().slice(0, 10);
}
function maxYmd(list){ return list.map(ymd).filter(Boolean).sort().pop() || ''; }

/* ── dates (UTC calendar days, 'YYYY-MM-DD') ── */
function lastDay(y, m){ return new Date(Date.UTC(y, m, 0)).getUTCDate(); }   /* m = 1..12 */
function pad(n){ return (n < 10 ? '0' : '') + n; }
function addMonths(day, n){
  var y = +day.slice(0, 4), m = +day.slice(5, 7), d = +day.slice(8, 10);
  m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; }
  return y + '-' + pad(m) + '-' + pad(Math.min(d, lastDay(y, m)));
}
function addDays(day, n){ var t = new Date(day + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
function daysBetween(a, b){ return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
/* the quarter end on or after `day` */
function quarterEnd(day){ var y = +day.slice(0, 4), m = +day.slice(5, 7), qm = Math.ceil(m / 3) * 3; return y + '-' + pad(qm) + '-' + pad(lastDay(y, qm)); }
function quarterId(qe){ return qe.slice(0, 4) + '-Q' + Math.ceil(+qe.slice(5, 7) / 3); }
/* the last quarter end strictly before `day` */
function prevQuarterEnd(day){ var y = +day.slice(0, 4), m = +day.slice(5, 7), qm = (Math.ceil(m / 3) - 1) * 3; if (qm === 0) { y--; qm = 12; } return y + '-' + pad(qm) + '-' + pad(lastDay(y, qm)); }
/* finished → { threeMonths, quarterEnd, runOn, quarter } */
function schedule(finished){
  finished = ymd(finished); if (!finished) return null;
  var t3 = addMonths(finished, MONTHS), qe = quarterEnd(t3);
  return { finished: finished, threeMonths: t3, quarterEnd: qe, runOn: addDays(qe, GRACE_DAYS), quarter: quarterId(qe) };
}
/* the quarterly run due on `today` (the 5th day after the last quarter end, or later until it has run) */
function currentRun(today){ var qe = prevQuarterEnd(today); return { quarterEnd: qe, runOn: addDays(qe, GRACE_DAYS), quarter: quarterId(qe), due: today >= addDays(qe, GRACE_DAYS) }; }

/* ── the job ── */
function closeoutOf(p){
  p = p || {};
  var c = obj(p.closeout), at = ymd(c.at || c.date || c.closedAt || p.closedOutAt || p.closeoutAt || p.pmCloseoutAt || p.closeoutDate);
  if (at) return { at: at, by: s(c.by || p.closedOutBy || p.closeoutBy), how: 'pm' };
  var w = obj(p.closeoutWaived); if (ymd(w.at) && s(w.by)) return { at: ymd(w.at), by: s(w.by), how: 'waived' };
  return null;
}
function isDoneStatus(p){ return /complete|closed/i.test(s(p && p.status)) && !/not\s*complete|incomplete/i.test(s(p && p.status)); }
function onJob(pid){ return function(r){ return pidOf(r) === pid && r.deleted !== true && r._deleted !== true; }; }
function lastPayment(p, data){
  var pid = s(p.id), d = data || {};
  var pays = arr(d.projectPayments).concat(arr(d.invoicePayments)).filter(onJob(pid)).map(function(x){ return x.date || x.paidDate || x.paidAt || x.at || x.createdAt; });
  arr(d.invs).filter(onJob(pid)).forEach(function(i){ pays.push(i.paidDate || i.paidAt); arr(i.payments).forEach(function(x){ pays.push(x.date || x.at); }); });
  arr(p.payments).forEach(function(x){ pays.push(x.date || x.at); });
  return maxYmd(pays);
}
function finishedOf(p, data){ var c = closeoutOf(p); if (!c) return ''; return maxYmd([c.at, lastPayment(p, data)]); }

var CLOSED_RE = /paid|void|cancel|archiv|written\s*off|credit/i;
function invOpen(i){ if (i.archived === true || CLOSED_RE.test(s(i.status))) return false; var bal = i.balance != null && i.balance !== '' ? num(i.balance) : num(i.amount || i.total) - num(i.paid || i.amountPaid); return bal > 0.009 || /draft|sent|due|open|partial|overdue|unpaid|pending/i.test(s(i.status)); }
function subBillOpen(i){ if (i.archived === true || /void|cancel|archiv|reject|declin/i.test(s(i.status))) return false; return !/paid/i.test(s(i.status)) && !i.paidDate && !i.paidAt; }
function coOpen(c){ return !/approved|signed|executed|accepted|declin|reject|void|cancel|complete|closed|billed|paid|archiv/i.test(s(c.status)) && c.archived !== true; }
function punchOpen(x){ return !(x.done === true || x.completed === true || /done|complete|closed|resolved|verified|fixed/i.test(s(x.status))); }
function warrOpen(x){ return !/closed|resolved|done|complete|denied|cancel|void|archiv/i.test(s(x.status)) && x.archived !== true; }
function apprOpen(x){ return /waiting|pending|sending|held/i.test(s(x.status || 'waiting')); }
function rfiOpen(x){ return !/closed|answered|done|void|cancel|resolved/i.test(s(x.status)); }
function subOpen(x){ return !/approved|closed|void|cancel|no exception|as noted|accepted/i.test(s(x.status)); }
function signOpen(x){ return /sent|waiting|pending|viewed|draft|out/i.test(s(x.status)) && !/signed|void|cancel|declin|expired/i.test(s(x.status)); }
/* every reason this job cannot be archived today ([] = none) */
function blockers(p, data, today){
  var d = data || {}, pid = s(p && p.id), out = [], j = onJob(pid);
  function add(n, what){ if (n > 0) out.push(n + ' ' + what); }
  if (!isDoneStatus(p)) out.push('status is "' + (s(p && p.status) || 'not set') + '" (not Complete / Closed)');
  if (!closeoutOf(p)) out.push('not closed out by the PM yet (✅ Close out job, or an Admin waiver)');
  var bal = num(p && (p.balanceDue != null ? p.balanceDue : p.balance));
  if (bal > 0.009) out.push('not fully paid (balance due)');
  add(arr(d.invs).filter(j).filter(invOpen).length, 'open client invoice(s)');
  add(arr(d.invoices).filter(j).filter(subBillOpen).length, 'unpaid / unapproved sub bill(s)');
  add(arr(d.changeOrders).concat(arr(d.cos)).filter(j).filter(coOpen).length, 'open change order(s)');
  add(arr(d.punch).filter(j).filter(punchOpen).length, 'open punch item(s)');
  add(arr(d.schedule).filter(j).filter(function(x){ var day = ymd(x.date || x.start || x.startDate); return day && day > today && !/cancel/i.test(s(x.status)); }).length, 'future schedule entr(ies)');
  add(arr(d.gc_warranty_tickets).concat(arr(d.warrClaims), arr(d.gc_claims)).filter(j).filter(warrOpen).length, 'open warranty / claim item(s)');
  add(arr(d.gc_approval_queue).filter(j).filter(apprOpen).length, 'pending approval(s)');
  add(arr(d.gc_sign_requests).filter(j).filter(signOpen).length, 'paper(s) waiting for a signature');
  add(arr(d.rfis).concat(arr(p && p.rfis)).filter(function(x){ return !pidOf(x) || pidOf(x) === pid; }).filter(rfiOpen).length, 'open RFI(s)');
  var idx = obj(obj(d.gc_submittals_index).rows);
  add(Object.keys(idx).map(function(k){ return idx[k]; }).filter(function(x){ return x && s(x.pid) === pid; }).filter(subOpen).length, 'open submittal(s)');
  return out;
}
/* → { pid, name, finished, sched, blockers, eligible (today ≥ runOn and no blockers), nowOk (an Admin may archive now: ≥ 3 months, no blockers) } */
function evaluate(p, data, today){
  var fin = finishedOf(p, data), sc = schedule(fin), b = blockers(p, data, today);
  return { pid: s(p.id), name: s(p.name || p.title), po: s(p.autoPO || p.po), pm: s(p.pm || p.projectManager), finished: fin, sched: sc, blockers: b,
    eligible: !!(sc && !b.length && today >= sc.runOn), nowOk: !!(sc && !b.length && today >= sc.threeMonths) };
}

/* ── the files ── */
var FOLDER_OF = { 'plans/drawings': 'Plans', 'plans': 'Plans', 'drawings': 'Plans', 'contracts': 'Contracts', 'contract': 'Contracts', 'permits': 'Permits', 'sub docs': 'Sub Docs',
  'receipts': 'Receipts', 'change orders': 'Change Orders', 'invoices': 'Invoices', 'insurance certs': 'Insurance Certs', 'bid responses': 'Bid Responses',
  'warranty docs': 'Warranty', 'warranty': 'Warranty', 'warranties': 'Warranty', 'specs': 'Specs', 'photos': 'Photos', 'photo': 'Photos' };
function folderOf(rec, kind){ if (kind === 'photo') return 'Photos'; var c = low(rec && (rec.cat || rec.category || rec.folder)); return FOLDER_OF[c] || (/^image\//.test(s(rec && rec.type)) && /photo/.test(c) ? 'Photos' : 'Other'); }
var REF_RE = /^sb:([a-z0-9][a-z0-9_-]{1,62})\/([0-9a-f]{64}\.[a-z0-9]{1,8})$/;
var SBURL_RE = /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([a-z0-9][a-z0-9_-]{1,62})\/([0-9a-f]{64}\.[a-z0-9]{1,8})/i;
var PATH_RE = /^(?:([a-z0-9][a-z0-9_-]{1,62})\/)?([0-9a-f]{64}\.[a-z0-9]{1,8})$/i;
var FIELDS = ['ref', 'fileRef', 'storageRef', 'sbRef', 'data', 'dataUrl', 'dataURL', 'fileData', 'url', 'fileUrl', 'downloadUrl', 'signedUrl', 'publicUrl', 'src', 'path', 'storage_path', 'storagePath', 'filePath', 'key'];
/* where are the bytes? → { kind: 'ref', bucket, path, ref } | { kind: 'data', value } | { kind: 'none' }  (filedl.js shapes) */
function where(rec){
  rec = rec || {}; var i, v, m;
  for (i = 0; i < FIELDS.length; i++) { v = s(rec[FIELDS[i]]); if (!v) continue;
    m = REF_RE.exec(v); if (m) return { kind: 'ref', bucket: m[1], path: m[2].toLowerCase(), ref: 'sb:' + m[1] + '/' + m[2].toLowerCase(), field: FIELDS[i] };
    m = SBURL_RE.exec(v); if (m) return { kind: 'ref', bucket: m[1].toLowerCase(), path: m[2].toLowerCase(), ref: 'sb:' + m[1].toLowerCase() + '/' + m[2].toLowerCase(), field: FIELDS[i] };
    if (!/^[a-z]+:/i.test(v)) { m = PATH_RE.exec(v); if (m) { var b = low(m[1] || 'crm-files'); return { kind: 'ref', bucket: b, path: m[2].toLowerCase(), ref: 'sb:' + b + '/' + m[2].toLowerCase(), field: FIELDS[i] }; } } }
  for (i = 0; i < FIELDS.length; i++) { v = s(rec[FIELDS[i]]); if (/^data:[^,]*,./i.test(v)) return { kind: 'data', value: v, field: FIELDS[i] }; }
  var sub = rec.file || rec.attachment; if (sub && typeof sub === 'object' && sub !== rec) { var r = where(sub); if (r.kind !== 'none') return r; }
  return { kind: 'none' };
}
function nameOf(rec){ return s(rec && (rec.name || rec.fileName || rec.filename || rec.title)) || 'file'; }
function safe(n){ return (s(n) || 'file').replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 150) || 'file'; }
/* this job's files → [{ id, kind: 'doc'|'photo', folder, name, zipPath, size, by, at, where }] (unique paths inside the ZIP) */
function jobFiles(pid, data){
  var d = data || {}, out = [], used = {};
  function push(rec, kind){
    var w = where(rec); if (w.kind === 'none') return;
    var folder = folderOf(rec, kind), name = safe(nameOf(rec)), base = folder + '/' + name, path = base, n = 2;
    while (used[low(path)]) { var dot = name.lastIndexOf('.'); path = folder + '/' + (dot > 0 ? name.slice(0, dot) + ' (' + n + ')' + name.slice(dot) : name + ' (' + n + ')'); n++; }
    used[low(path)] = 1;
    out.push({ id: s(rec.id), kind: kind, folder: folder, name: nameOf(rec), zipPath: path, size: num(rec.size), by: s(rec.by || rec.uploadedBy || rec.author), at: ymd(rec.uploaded || rec.uploadedAt || rec.createdAt || rec.date || rec.at), where: w });
  }
  arr(d.projectDocs).filter(onJob(pid)).filter(function(r){ return !r.fileArchive && s(r.type) !== 'link'; }).forEach(function(r){ push(r, 'doc'); });
  arr(d.gc_photos).filter(onJob(pid)).filter(function(r){ return !r.fileArchive && r.flag !== true; }).forEach(function(r){ push(r, 'photo'); });
  return out;
}
/* ── manifest.csv ── */
var MCOLS = ['file name', 'folder', 'zip path', 'uploaded by', 'uploaded date', 'size (bytes)', 'record id', 'kind', 'sha256'];
function csvCell(v){ v = s(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function manifestCsv(rows){ return [MCOLS.join(',')].concat(rows.map(function(r){ return [r.name, r.folder, r.zipPath, r.by, r.at, r.size || '', r.id, r.kind, r.sha256 || ''].map(csvCell).join(','); })).join('\r\n') + '\r\n'; }
function parseCsv(t){
  var rows = [], row = [], cell = '', q = false, i, c; t = String(t || '').replace(/^﻿/, '');
  for (i = 0; i < t.length; i++) { c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(function(r){ return r.some(function(x){ return s(x); }); });
}
function parseManifest(t){
  var rows = parseCsv(t); if (!rows.length) return [];
  var h = rows[0].map(low), ix = function(n){ return h.indexOf(n); };
  return rows.slice(1).map(function(r){ return { name: s(r[ix('file name')]), folder: s(r[ix('folder')]), zipPath: s(r[ix('zip path')]), by: s(r[ix('uploaded by')]), at: s(r[ix('uploaded date')]), size: num(r[ix('size (bytes)')]), id: s(r[ix('record id')]), kind: s(r[ix('kind')]) || 'doc', sha256: low(r[ix('sha256')]) }; });
}
/* restore: manifest rows + the ZIP's entry paths + the job's archived records → [{ rec, zipPath, folder }] and what is left over */
function matchRestore(manifest, entryPaths, records){
  var have = {}; entryPaths.forEach(function(p){ have[low(p)] = p; });
  var byId = {}; arr(records).forEach(function(r){ byId[s(r.id)] = r; });
  var matched = [], unmatched = [], used = {};
  arr(manifest).forEach(function(m){
    var path = have[low(m.zipPath)];
    var rec = byId[m.id] || arr(records).filter(function(r){ return !used[s(r.id)] && low(nameOf(r)) === low(m.name) && folderOf(r, m.kind) === m.folder; })[0];
    if (path && rec && !used[s(rec.id)]) { used[s(rec.id)] = 1; matched.push({ rec: rec, zipPath: path, folder: m.folder, kind: m.kind || 'doc', sha256: m.sha256 }); }
    else unmatched.push({ name: m.name, why: !path ? 'not in this ZIP' : 'no archived record on this job' });
  });
  return { matched: matched, unmatched: unmatched, missing: arr(records).filter(function(r){ return !used[s(r.id)]; }) };
}

/* ── who gets the link ── */
function activeUser(u){ return !!u && u.active !== false && u.departed !== true && u.fired !== true && u.deleted !== true && !/^(terminated|inactive|former|departed|fired)$/i.test(s(u.status)); }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function isAdminUser(u){ return /^admin$/i.test(s(u && u.role)) || low(u && u.payType) === 'owner'; }
function admins(users){ return arr(users).filter(function(u){ return activeUser(u) && isAdminUser(u) && okEmail(u.email); }).map(function(u){ return { name: s(u.name), email: low(u.email) }; }); }
/* the job's PM if still an active employee with an e-mail, else the Admins → { to: [{name,email}], cc: [...], pmGone, pmName } */
function recipients(p, users){
  var key = s(p && (p.pmEmail || p.pmId || p.pm || p.projectManager)), U = arr(users), k = low(key);
  var u = k ? U.filter(function(x){ return s(x.id) === key || low(x.email) === k || low(x.name) === k || (p.pm && low(x.name) === low(p.pm)); })[0] : null;
  var A = admins(U);
  if (u && activeUser(u) && okEmail(u.email)) return { to: [{ name: s(u.name), email: low(u.email) }], cc: A.filter(function(a){ return a.email !== low(u.email); }), pmGone: false, pmName: s(u.name) };
  return { to: A, cc: [], pmGone: true, pmName: s(p && (p.pm || p.projectManager)) || '' };
}

/* ── the Admin page buckets (ledger = gc_kv gc_jobarchive) ── */
function buckets(L, projects, data, today){
  L = obj(L); var jobs = obj(L.jobs), out = { upcoming: [], waiting: [], sent: [], archived: [], skipped: [], eligibleNow: [] };
  arr(projects).forEach(function(p){
    if (!p || p.deleted || p._deleted) return;
    var e = jobs[s(p.id)], ev = evaluate(p, data, today);
    if (e && /^(waiting)$/.test(e.state)) return out.waiting.push(Object.assign({}, ev, { entry: e }));
    if (e && /^(approved|building|sent|downloaded|failed|expired)$/.test(e.state)) return out.sent.push(Object.assign({}, ev, { entry: e }));
    if (e && /^(archived|restored)$/.test(e.state)) return out.archived.push(Object.assign({}, ev, { entry: e }));
    if (e && e.state === 'skipped' && ev.blockers.length) return out.skipped.push(Object.assign({}, ev, { entry: e }));
    if (!ev.sched) return;   /* not closed out: not on the list at all */
    if (ev.blockers.length) { if (today >= ev.sched.runOn) out.skipped.push(Object.assign({}, ev, { entry: e || { state: 'skipped', why: ev.blockers } })); else out.upcoming.push(ev); return; }
    out.upcoming.push(ev); if (ev.nowOk) out.eligibleNow.push(ev.pid);
  });
  out.upcoming.sort(function(a, b){ return s(a.sched && a.sched.runOn).localeCompare(s(b.sched && b.sched.runOn)); });
  return out;
}
function fmtSize(n){ n = num(n); if (n < 1024) return n + ' B'; if (n < 1048576) return (n / 1024).toFixed(0) + ' KB'; if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB'; return (n / 1073741824).toFixed(2) + ' GB'; }
function archivedNote(at, pmName){ return 'Archived ' + ymd(at) + ' — in ' + (s(pmName) ? s(pmName) + '’s' : 'the') + ' job ZIP'; }

return { GRACE_DAYS: GRACE_DAYS, MONTHS: MONTHS, LINK_DAYS: LINK_DAYS, REMIND_DAYS: REMIND_DAYS, ZIP_KEEP_DAYS: ZIP_KEEP_DAYS, FOLDERS: FOLDERS,
  ymd: ymd, addMonths: addMonths, addDays: addDays, daysBetween: daysBetween, quarterEnd: quarterEnd, prevQuarterEnd: prevQuarterEnd, quarterId: quarterId, schedule: schedule, currentRun: currentRun,
  closeoutOf: closeoutOf, lastPayment: lastPayment, finishedOf: finishedOf, blockers: blockers, evaluate: evaluate,
  folderOf: folderOf, where: where, jobFiles: jobFiles, manifestCsv: manifestCsv, parseManifest: parseManifest, parseCsv: parseCsv, matchRestore: matchRestore,
  recipients: recipients, admins: admins, buckets: buckets, fmtSize: fmtSize, archivedNote: archivedNote, nameOf: nameOf };
});
