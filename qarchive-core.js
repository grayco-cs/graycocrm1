/* qarchive-core.js — patch QARCHIVE: 🗄 Quarterly archive (owner 12/16). Shared by the CRM page (qarchive-ui.js) and the server
   (netlify/functions/_lib/qarchive.js). Pure rules: no network, no clock of its own (the caller passes "today", Central time).

   THE OWNER'S MODEL (12/16, revised the same day):
     · DATA STAYS in the CRM: jobs, invoices, payments, schedule, notes, logs, messages and every file RECORD remain where they are.
     · FILES LEAVE: each quarter, the stored files of FINISHED jobs go into one ZIP for the company computer
       ("GrayCo-Archive-2027-Q1.zip"). After the ZIP is verified 100% and an Admin taps "✅ Saved — remove files from storage",
       the files are scheduled for removal 30 days later (↩ Cancel inside the window), then deleted from storage. Each record keeps
       a stub: name, size, SHA-256, date and "📦 In archive <zip> → <folder>/<file>". Restore = pick the file (or the ZIP) on the
       computer; the CRM checks the SHA-256 and puts it back. Google Drive links are left alone and listed.
     · PHOTOS stay in the CRM for 1 year after the job's completion (marketing, warranty calls), then go into a separate photo ZIP
       ("GrayCo-Photos-2028-Q1.zip"), one folder per job, with a small thumbnail (< 30 KB) kept in the CRM. Never photos on a job with
       an open warranty claim, never photos starred ⭐ Keep for marketing. An image filed as a DOCUMENT (Contracts, Receipts, Plans …)
       follows the document rules; when unsure it is a photo (the longer keep).

   FINISHED (default rules, Admin-editable): status Complete / Closed, the PM's closeout (rules.needCloseout), fully paid, nothing
   open (GCJobArchive.blockers: open invoices, sub bills, change orders, punch, warranty / claims, approvals, signatures, RFIs,
   submittals, future schedule), and the last activity on or before the quarter end. Lost / dead leads closed before the quarter
   end are copied (data and files) but their files are not removed (only completed jobs' files leave).

   Window: GCQArchive (browser) / module.exports (server). Needs jobarchive-core.js (GCJobArchive). */
(function(root, factory){
  var JA = (typeof module === 'object' && module.exports) ? require('./jobarchive-core.js') : (root && root.GCJobArchive);
  var api = factory(JA);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GCQArchive = api;
})(typeof self !== 'undefined' ? self : this, function(JA){
'use strict';

var DEFAULT_RULES = {
  needCloseout: true,        /* the PM's ✅ Close out job (or an Admin waiver) is required */
  matchContract: true,       /* contract + approved change orders must equal the invoices, to the cent */
  photoMonths: 12,           /* photos stay this long after the job's completion */
  docKeepWarranty: false,    /* true: documents stay until the job's whole warranty term ends (off: only an open claim keeps them) */
  copyLostLeads: true,       /* lost / dead leads closed before the quarter are copied into the ZIP (their files stay in the CRM) */
  partMB: 2000,              /* each ZIP part ≤ this size (≤ 2 GB) */
  windowDays: 30,            /* days between "✅ Saved" and the removal from storage */
  firstQuarter: '2027-Q1'    /* the first real run (the current quarter is too new) */
};
var DOC_FOLDERS = { 'Plans': 1, 'Contracts': 1, 'Permits': 1, 'Sub Docs': 1, 'Receipts': 1, 'Change Orders': 1, 'Invoices': 1, 'Insurance Certs': 1, 'Bid Responses': 1, 'Warranty': 1, 'Specs': 1 };
var IMG_RE = /^image\//i, IMG_EXT = /\.(jpe?g|png|gif|webp|heic|heif|bmp|tiff?)$/i;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function list(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function cents(v){ return Math.round(num(v) * 100); }
function money(c){ var neg = c < 0; c = Math.abs(c); var d = Math.floor(c / 100), r = c % 100; return (neg ? '-' : '') + '$' + String(d).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + (r < 10 ? '0' : '') + r; }
function pidOf(r){ return s(r && (r.pid != null && r.pid !== '' ? r.pid : (r.projectId || r.jobId || r.project_id))); }
function ymd(v){ return JA.ymd(v); }
function maxYmd(list){ return list.map(ymd).filter(Boolean).sort().pop() || ''; }
function alive(r){ return r && r.deleted !== true && r._deleted !== true; }
function onJob(pid){ return function(r){ return alive(r) && pidOf(r) === pid; }; }
function pad(n){ return (n < 10 ? '0' : '') + n; }
function uniqBy(list, key){ var seen = {}, out = []; list.forEach(function(r){ var k = key(r); if (k && seen[k]) return; if (k) seen[k] = 1; out.push(r); }); return out; }
function listOf(data, keys){ var out = []; keys.forEach(function(k){ out = out.concat(arr(data && data[k])); }); return uniqBy(out, function(r){ return s(r.id); }); }

function rulesOf(r){
  r = obj(r); var o = {};
  Object.keys(DEFAULT_RULES).forEach(function(k){ var d = DEFAULT_RULES[k], v = r[k];
    if (typeof d === 'boolean') o[k] = typeof v === 'boolean' ? v : d;
    else if (typeof d === 'number') { var n = num(v); o[k] = v != null && v !== '' && n > 0 ? n : d; }
    else o[k] = /^\d{4}-Q[1-4]$/.test(s(v)) ? s(v) : d; });
  o.partMB = Math.min(Math.max(o.partMB, 1), 2000); o.photoMonths = Math.min(Math.max(Math.round(o.photoMonths), 1), 120); o.windowDays = Math.min(Math.max(Math.round(o.windowDays), 30), 365);
  return o;
}

/* ── quarters (Central calendar days 'YYYY-MM-DD') ── */
function lastDay(y, m){ return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
function quarterOf(day){ var y = +day.slice(0, 4), q = Math.ceil(+day.slice(5, 7) / 3), m0 = q * 3 - 2, m1 = q * 3;
  return { id: y + '-Q' + q, year: y, q: q, start: y + '-' + pad(m0) + '-01', end: y + '-' + pad(m1) + '-' + pad(lastDay(y, m1)) }; }
function quarterById(id){ var m = /^(\d{4})-Q([1-4])$/.exec(s(id)); if (!m) return null; return quarterOf(m[1] + '-' + pad(+m[2] * 3) + '-01'); }
function prevQuarter(q){ return quarterOf(JA.addDays(q.start, -1)); }
/* the practice days of a quarter: the last day of its first two months (Q1: Jan 31, Feb 28 / 29) */
function practiceDays(q){ var y = q.year, m0 = q.q * 3 - 2; return [y + '-' + pad(m0) + '-' + pad(lastDay(y, m0)), y + '-' + pad(m0 + 1) + '-' + pad(lastDay(y, m0 + 1))]; }
/* what the daily sweep should do today → [{ kind: 'practice' | 'real', qid, cutoff }] (each once; `done` = { key: 1 }) */
function due(today, done, rules){
  var R = rulesOf(rules), q = quarterOf(today), out = []; done = obj(done);
  if (practiceDays(q).indexOf(today) >= 0 && q.id >= R.firstQuarter) { var k = 'practice:' + q.id + ':' + today; if (!done[k]) out.push({ kind: 'practice', qid: q.id, cutoff: today, key: k }); }
  /* the real run: on the quarter's last day, or later until it has run (a missed sweep catches up) */
  var cand = today === q.end ? q : prevQuarter(q);
  if (cand.id >= R.firstQuarter && today >= cand.end && !done['real:' + cand.id]) out.push({ kind: 'real', qid: cand.id, cutoff: cand.end, key: 'real:' + cand.id });
  return out;
}
function zipName(qid, kind, part, parts){ var base = 'GrayCo-' + (kind === 'photos' ? 'Photos' : 'Archive') + '-' + qid; return base + (parts > 1 ? '-part' + part + '-of-' + parts : '') + '.zip'; }
function zipBase(qid, kind){ return 'GrayCo-' + (kind === 'photos' ? 'Photos' : 'Archive') + '-' + qid + '.zip'; }

/* ── the job ── */
function addrOf(p){ return s(p && (p.address || p.jobAddress || p.siteAddress || p.location)); }
function jobName(p){ return s(p && (p.name || p.title)) || 'Job'; }
function completedOf(p, data){ return maxYmd([JA.finishedOf(p, data), ymd(p && (p.completionDate || p.completedAt))]) || (JA.closeoutOf(p) || {}).at || ''; }
var ACT_KEYS = ['projectDocs', 'gc_photos', 'invs', 'invoices', 'projectPayments', 'invoicePayments', 'schedule', 'logs', 'gc_daily_logs', 'gc_job_messages', 'cos', 'changeOrders', 'punch', 'expenses', 'estimates'];
function recDay(r){ return maxYmd([r.updatedAt, r.date, r.at, r.createdAt, r.uploaded, r.uploadedAt, r.paidDate, r.paidAt, r.savedAt, r.sentDate, r.start, r.startDate]); }
/* the last thing that happened on the job (any record) */
function lastActivity(p, data){
  var pid = s(p.id), days = [p.updatedAt, p.completionDate, p.completedAt, (JA.closeoutOf(p) || {}).at];
  ACT_KEYS.forEach(function(k){ arr(data && data[k]).filter(onJob(pid)).forEach(function(r){ days.push(recDay(r)); }); });
  arr(p.notesLog || p.noteLog).forEach(function(n){ days.push(n.at || n.date); });
  return maxYmd(days);
}
function warrantyEnd(p, data){
  var start = completedOf(p, data); if (!start) return '';
  var wt = p.warrantyTerm && typeof p.warrantyTerm === 'object' && +p.warrantyTerm.months > 0 ? Math.round(+p.warrantyTerm.months) : 12;
  return ymd(p.warrantyEnd) || JA.addMonths(start, wt);
}
/* can this job's files leave at the quarter end `cutoff`? → { ok, why[] } */
function jobCheck(p, data, cutoff, rules){
  var R = rulesOf(rules), why = [];
  if (!p || !alive(p)) return { ok: false, why: ['deleted'] };
  var b = JA.blockers(p, data, cutoff);
  if (!R.needCloseout) b = b.filter(function(x){ return !/closed out by the PM/.test(x); });
  why = why.concat(b);
  var last = lastActivity(p, data);
  if (last && last > cutoff) why.push('activity after the quarter end (' + last + ')');
  if (R.docKeepWarranty) { var we = warrantyEnd(p, data); if (we && we > cutoff) why.push('in its warranty period until ' + we); }
  return { ok: !why.length, why: why, last: last };
}
function openClaim(p, data){ var pid = s(p.id); return arr(data.gc_warranty_tickets).concat(arr(data.warrClaims), arr(data.gc_claims), arr(data.warrs)).filter(onJob(pid))
  .some(function(x){ return !/closed|resolved|done|complete|denied|cancel|void|archiv/i.test(s(x.status)) && x.archived !== true; }); }

/* ── which files: documents vs photos ── */
function isImage(rec){ return IMG_RE.test(s(rec && rec.type)) || IMG_EXT.test(s(rec && (rec.name || rec.fileName || rec.ref))); }
/* 'doc' | 'photo' — gc_photos are photos; an image in the job's documents is a document only when it is filed in a document folder */
function classOf(rec, src){
  if (src === 'gc_photos' || src === 'photos') return 'photo';
  if (!isImage(rec)) return 'doc';
  var f = JA.folderOf(rec, 'doc');
  return DOC_FOLDERS[f] ? 'doc' : 'photo';
}
var DRIVE_RE = /^https:\/\/(drive|docs)\.google\.com\//i;
function driveLink(rec){ var u = s(rec && (rec.url || rec.link || rec.href || rec.driveUrl || rec.gdocUrl)); return DRIVE_RE.test(u) ? u : ''; }
function stubOf(rec){ var q = rec && rec.qArchive; return q && typeof q === 'object' && s(q.zip) && q.state !== 'cancelled' && q.state !== 'restored' ? q : null; }
/* 'scheduled' (still in storage, removal on q.removeOn) | 'removed' | '' */
function stubState(rec, today){ var q = stubOf(rec); if (!q) return ''; if (q.state === 'removed') return 'removed'; return s(q.removeOn) && today && today >= q.removeOn ? 'removed' : 'scheduled'; }
function fmtDay(d){ d = ymd(d); if (!d) return ''; var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return M[+d.slice(5, 7) - 1] + ' ' + (+d.slice(8, 10)) + ', ' + d.slice(0, 4); }
function stubLabel(rec, today){ var q = stubOf(rec); if (!q) return ''; var st = stubState(rec, today);
  return st === 'scheduled' ? '📦 Scheduled for removal on ' + fmtDay(q.removeOn) + ' — saved in ' + q.zip : '📦 In archive ' + q.zip + ' → ' + s(q.path); }
function safe(n){ return (s(n) || 'file').replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120) || 'file'; }
function uniquePath(used, folder, name){ var path = folder + '/' + name, n = 2; while (used[low(path)]) { var dot = name.lastIndexOf('.'); path = folder + '/' + (dot > 0 ? name.slice(0, dot) + ' (' + n + ')' + name.slice(dot) : name + ' (' + n + ')'); n++; } used[low(path)] = 1; return path; }
function fileOf(rec, src, kind, folder, name, pid){
  var w = JA.where(rec);
  return { id: s(rec.id), src: src, kind: kind, pid: pid, name: JA.nameOf(rec), folder: folder, zipName: name, size: num(rec.size), type: s(rec.type),
    at: ymd(rec.uploaded || rec.uploadedAt || rec.createdAt || rec.date || rec.at), by: s(rec.by || rec.uploadedBy || rec.author), where: w,
    ref: w.kind === 'ref' ? w.ref : '', thumbRef: s(rec.thumbRef), superseded: rec.docArchived === true || !!s(rec.replacedBy) || !!s(rec.supersededBy) };
}
/* a job's DOCUMENT files → { files: [...], links: [{ name, url }], inDrive: n, already: n } (zipPath relative to the job folder) */
function docFiles(pid, data){
  var out = [], links = [], used = {}, inDrive = 0, already = 0;
  arr(data.projectDocs).filter(onJob(pid)).forEach(function(r){
    var dl = driveLink(r); if (dl && JA.where(r).kind === 'none') { links.push({ id: s(r.id), name: JA.nameOf(r), url: dl }); return; }
    if (s(r.type) === 'link') { var u = s(r.url || r.link); if (u) links.push({ id: s(r.id), name: JA.nameOf(r), url: u }); return; }
    if (r.fileArchive && !r.fileArchive.kept) { inDrive++; return; }   /* already in the job's Google Drive archive (JOBARCHIVE) */
    if (stubOf(r)) { already++; return; }
    if (classOf(r, 'projectDocs') !== 'doc') return;
    if (JA.where(r).kind === 'none') { out.push(Object.assign(fileOf(r, 'projectDocs', 'doc', JA.folderOf(r, 'doc'), '', pid), { missing: true })); return; }
    var folder = JA.folderOf(r, 'doc'), f = fileOf(r, 'projectDocs', 'doc', folder, '', pid);
    f.zipPath = uniquePath(used, folder, safe(JA.nameOf(r)));
    out.push(f);
  });
  return { files: out, links: links, inDrive: inDrive, already: already };
}
/* a job's PHOTOS (gc_photos + images in the documents that are not filed as documents) → { files, starred } */
function photoFiles(pid, data){
  var out = [], used = {}, starred = [];
  function push(r, src){
    if (stubOf(r) || (r.fileArchive && !r.fileArchive.kept) || r.flag === true || r.source === 'ccflag') return;
    if (r.mktKeep === true) { starred.push({ id: s(r.id), src: src, name: JA.nameOf(r) }); return; }
    if (JA.where(r).kind === 'none') return;
    var f = fileOf(r, src, 'photo', 'Photos', '', pid), d = f.at || '0000-00-00';
    f.zipPath = uniquePath(used, '', d + ' ' + safe(JA.nameOf(r))).replace(/^\//, '');
    out.push(f);
  }
  arr(data.gc_photos).filter(function(r){ return alive(r) && s(r.jobId || pidOf(r)) === pid; }).forEach(function(r){ push(r, 'gc_photos'); });
  arr(data.projectDocs).filter(onJob(pid)).filter(function(r){ return classOf(r, 'projectDocs') === 'photo' && !driveLink(r) && s(r.type) !== 'link'; }).forEach(function(r){ push(r, 'projectDocs'); });
  return { files: out, starred: starred };
}

/* ── money, to the cent ── */
var CO_OK = /approv|sign|accept|execut|billed|paid|complete/i;
/* patch SIGNFIRST (owner 12/28): a change order counts when the customer signed it, or it is billed already (/signfirst-core.js) */
function coIn(c, p, invs, cos){ var R = typeof window !== 'undefined' && window && window._gcSignFirstCore; if (!R && typeof require === 'function') { try { R = require('./signfirst-core.js'); } catch (e) { R = null; } } return R ? R.coCounts(c, { invs: Array.isArray(invs) ? invs : [], job: p, cos: cos }) : CO_OK.test(s(c.status)) && !/declin|reject|void|cancel/i.test(s(c.status)); }
function invVoid(i){ return /void|cancel|archiv|written\s*off|draft/i.test(s(i.status)) || i.archived === true; }
function isCustInv(i){ return !(/^(sub|vendor|bill)/i.test(s(i.kind || i.type)) || i.isSubInvoice === true || s(i.subId)); }
function invTotal(i){ return cents(i.total != null && i.total !== '' ? i.total : (i.amount != null ? i.amount : i.grandTotal)); }
function invPaid(i){ if (i.paid != null && i.paid !== '') return cents(i.paid); if (i.amountPaid != null) return cents(i.amountPaid); return /paid/i.test(s(i.status)) && !/unpaid|partial/i.test(s(i.status)) ? invTotal(i) : 0; }
function payAmt(p){ return cents(p.amount != null ? p.amount : (p.amt != null ? p.amt : p.total)); }
function contractOf(p){ return cents(num(p.contractAmount) || num(p.contract) || num(p.contractAmt)); }
/* → { contract, cos, expected, invoiced, paid, balance, ok, why[] } (all in cents) */
function reconcile(p, data, rules){
  var R = rulesOf(rules), pid = s(p.id), why = [];
  var cos0 = listOf(data, ['cos', 'changeOrders']).filter(onJob(pid)), invs0 = arr(data.invs).concat(arr(data.invoices)), cos = cos0.filter(function(c){ return coIn(c, p, invs0, cos0); });
  var coC = cos.reduce(function(t, c){ return t + cents(c.amount != null ? c.amount : (c.total != null ? c.total : c.price)); }, 0);
  var invs = arr(data.invs).filter(onJob(pid)).filter(isCustInv).filter(function(i){ return !invVoid(i); });
  var invoiced = invs.reduce(function(t, i){ return t + invTotal(i); }, 0);
  var pays = listOf(data, ['projectPayments', 'invoicePayments']).filter(onJob(pid)).filter(function(x){ return !/void|refund|bounce|nsf|cancel/i.test(s(x.status)); });
  var paid = pays.length ? pays.reduce(function(t, x){ return t + payAmt(x); }, 0) : invs.reduce(function(t, i){ return t + invPaid(i); }, 0);
  var contract = contractOf(p), expected = contract + coC;
  if (invoiced !== paid) why.push('invoices ' + money(invoiced) + ' ≠ payments ' + money(paid) + ' (off by ' + money(invoiced - paid) + ')');
  if (R.matchContract && contract > 0 && expected !== invoiced) why.push('contract + change orders ' + money(expected) + ' ≠ invoices ' + money(invoiced) + ' (off by ' + money(expected - invoiced) + ')');
  return { contract: contract, cos: coC, expected: expected, invoiced: invoiced, paid: paid, balance: invoiced - paid, ok: !why.length, why: why, nInv: invs.length, nPay: pays.length, nCo: cos.length };
}

/* ── the job's data for job.json ── */
function strip(r){ var o = {}; Object.keys(r || {}).forEach(function(k){ var v = r[k]; if (typeof v === 'string' && /^data:[^,]*,/.test(v)) o[k] = '(file — see the job folder)'; else o[k] = v; }); return o; }
function bundle(p, data){
  var pid = s(p.id), J = onJob(pid);
  var cust = arr(data.customers).filter(function(c){ var n = low(p.client || p.customer || p.clientName); return n && low(c.name || c.company) === n; })[0] || null;
  var notes = [].concat(p.notes ? [{ text: s(p.notes), at: ymd(p.updatedAt) }] : [], arr(p.notesLog || p.noteLog));
  return {
    job: strip(p), customer: cust ? strip(cust) : null,
    estimates: arr(data.estimates).filter(J).map(strip),
    invoices: arr(data.invs).filter(J).map(strip),
    payments: listOf(data, ['projectPayments', 'invoicePayments']).filter(J).map(strip),
    bills: arr(data.invoices).filter(J).map(strip),
    changeOrders: listOf(data, ['cos', 'changeOrders']).filter(J).map(strip),
    schedule: arr(data.schedule).filter(J).map(strip),
    logs: listOf(data, ['logs', 'gc_daily_logs']).filter(J).map(strip),
    messages: listOf(data, ['gc_job_messages', 'gc_jobchat']).filter(J).map(strip),
    notes: notes,
    punch: arr(data.punch).filter(J).map(strip),
    expenses: arr(data.expenses).filter(J).map(strip),
    documents: arr(data.projectDocs).filter(J).map(function(r){ var w = JA.where(r); var o = strip(r); o._file = w.kind === 'ref' ? w.ref : (w.kind === 'data' ? 'inline' : ''); return o; })
  };
}
var COUNT_KEYS = ['estimates', 'invoices', 'payments', 'bills', 'changeOrders', 'schedule', 'logs', 'messages', 'notes', 'punch', 'expenses', 'documents'];
function bundleCounts(b){ var c = {}; COUNT_KEYS.forEach(function(k){ c[k] = arr(b && b[k]).length; }); return c; }
function addCounts(a, b){ Object.keys(b).forEach(function(k){ a[k] = (a[k] || 0) + b[k]; }); return a; }

/* ── scope ── */
function leadLost(l){ return /lost|dead|declin|no\s*sale|not\s*interested|closed\s*lost|disqualif/i.test(s(l.status || l.stage)); }
/* kind 'docs' → jobs whose documents leave; 'photos' → jobs whose photos leave (completed + photoMonths ≤ cutoff, no open claim) */
function scope(data, cutoff, rules, kind){
  var R = rulesOf(rules), jobs = [], kept = [], leads = [];
  arr(data.projects).forEach(function(p){
    if (!p || !alive(p) || p.id == null) return;
    var pid = s(p.id), c = jobCheck(p, data, cutoff, R), base = { pid: pid, name: jobName(p), po: s(p.autoPO || p.po), address: addrOf(p), completed: completedOf(p, data), last: c.last };
    if (kind === 'photos') {
      var why = c.why.slice();
      var done = base.completed, due = done ? JA.addMonths(done, R.photoMonths) : '';
      if (!done) why.push('no completion date');
      else if (due > cutoff) why.push('photos stay until ' + due + ' (' + R.photoMonths + ' months after completion)');
      if (openClaim(p, data)) why.push('open warranty claim');
      var pf = photoFiles(pid, data);
      if (!pf.files.length && !pf.starred.length) return;
      if (why.length) { if (done) kept.push(Object.assign(base, { why: why, photoDue: due })); return; }
      jobs.push(Object.assign(base, { photoDue: due }));
      return;
    }
    if (!c.ok) { if (/complete|closed/i.test(s(p.status)) || JA.closeoutOf(p)) kept.push(Object.assign(base, { why: c.why })); return; }
    jobs.push(base);
  });
  if (kind !== 'photos' && R.copyLostLeads) arr(data.leads).forEach(function(l){
    if (!alive(l) || !leadLost(l)) return;
    var d = maxYmd([l.lostAt, l.closedAt, l.statusAt, l.updatedAt, l.date]);
    if (d && d <= cutoff) leads.push({ id: s(l.id), name: s(l.name || l.title || l.customer || l.client) || 'Lead', address: addrOf(l), status: s(l.status || l.stage), at: d });
  });
  var byName = function(a, b){ return a.name.localeCompare(b.name); };
  return { cutoff: cutoff, kind: kind || 'docs', jobs: jobs.sort(byName), kept: kept.sort(byName), leads: leads.sort(byName) };
}
function jobFolder(x, used){ var n = safe(x.name + (x.po ? ' – ' + x.po : '')).slice(0, 90); if (x.kindPhotos) n = safe(x.name + (x.address ? ' — ' + x.address : '')).slice(0, 110); var f = n, i = 2; while (used[low(f)]) f = n + ' (' + (i++) + ')'; used[low(f)] = 1; return f; }
/* everything the package needs for ONE job (the server answers this; the page packages it; verification re-asks it) */
function jobPack(p, data, rules, kind){
  var pid = s(p.id);
  if (kind === 'photos') { var pf = photoFiles(pid, data); return { pid: pid, name: jobName(p), address: addrOf(p), po: s(p.autoPO || p.po), completed: completedOf(p, data), files: pf.files, starred: pf.starred }; }
  var df = docFiles(pid, data), b = bundle(p, data);
  return { pid: pid, name: jobName(p), address: addrOf(p), po: s(p.autoPO || p.po), completed: completedOf(p, data), recon: reconcile(p, data, rules), counts: bundleCounts(b), bundle: b, files: df.files, links: df.links, inDrive: df.inDrive, already: df.already };
}
function leadPack(l, data){
  var id = s(l.id), used = {}, files = [];
  arr(data.projectDocs).filter(function(r){ return alive(r) && s(r.leadId) === id && !pidOf(r); }).forEach(function(r){ if (JA.where(r).kind === 'none' || stubOf(r)) return; var f = fileOf(r, 'projectDocs', 'lead', 'Files', '', ''); f.zipPath = uniquePath(used, 'Files', safe(JA.nameOf(r))); f.keep = true; files.push(f); });
  return { id: id, lead: strip(l), files: files };
}
/* what verification compares (fresh from the CRM): per job → recon (cents), counts, the file ids */
function expectOf(packs){
  var jobs = {}, counts = { jobs: 0, files: 0 };
  arr(packs).forEach(function(x){ counts.jobs++; counts.files += x.files.length;
    jobs[x.pid] = { recon: x.recon ? { contract: x.recon.contract, cos: x.recon.cos, invoiced: x.recon.invoiced, paid: x.recon.paid, ok: x.recon.ok, why: x.recon.why } : null, counts: x.counts || null, ids: x.files.map(function(f){ return f.src + ':' + f.id; }) };
    if (x.counts) addCounts(counts, x.counts); });
  return { jobs: jobs, counts: counts };
}

/* ── generated files: job.html, index.html, CSVs ── */
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function href(path){ return path.split('/').map(encodeURIComponent).join('/'); }
var PAGE_CSS = 'body{font:14px/1.5 Arial,sans-serif;color:#1f2937;margin:0;background:#f8fafc}main{max-width:1000px;margin:0 auto;padding:16px}h1{font-size:20px}h2{font-size:16px;margin:18px 0 6px}table{border-collapse:collapse;width:100%;background:#fff}td,th{border-bottom:1px solid #e5e7eb;padding:5px 6px;text-align:left;font-size:13px;vertical-align:top}th{background:#f1f5f9}.mut{color:#64748b}.bad{color:#b91c1c}.ok{color:#166534}input{padding:8px;width:100%;max-width:420px;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px}.grid{display:flex;flex-wrap:wrap;gap:8px}.grid a{display:block;width:150px;font-size:11px;color:#334155;text-decoration:none;overflow-wrap:anywhere}.grid img{width:150px;height:110px;object-fit:cover;border-radius:6px;background:#e2e8f0}';
function page(title, body){ return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title><style>' + PAGE_CSS + '</style></head><body><main>' + body + '</main></body></html>'; }
function table(rows, cols){ if (!rows.length) return '<p class="mut">None.</p>'; return '<table><tr>' + cols.map(function(c){ return '<th>' + esc(c[0]) + '</th>'; }).join('') + '</tr>' + rows.map(function(r){ return '<tr>' + cols.map(function(c){ return '<td>' + esc(c[1](r)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>'; }
function jobHtml(x){
  var b = x.bundle || {}, j = b.job || {}, r = x.recon || {}, c = b.customer || {};
  var h = '<h1>' + esc(x.name) + (x.po ? ' <span class="mut">' + esc(x.po) + '</span>' : '') + '</h1><p>' + esc(x.address) + '</p>' +
    '<p>Customer: <b>' + esc(c.name || c.company || j.client || j.customer || '') + '</b> ' + esc(c.phone || '') + ' ' + esc(c.email || '') + '</p>' +
    '<p>Status: ' + esc(j.status) + ' · PM: ' + esc(j.pm || j.projectManager) + ' · Completed: ' + esc(x.completed) + '</p>' +
    '<p>Scope: ' + esc(j.scope || j.scopeOfWork || j.description || j.type || '') + '</p>' +
    '<h2>Money</h2><table><tr><th>Contract</th><th>Change orders</th><th>Contract + COs</th><th>Invoiced</th><th>Paid</th><th>Balance</th></tr><tr><td>' + money(r.contract || 0) + '</td><td>' + money(r.cos || 0) + '</td><td>' + money(r.expected || 0) + '</td><td>' + money(r.invoiced || 0) + '</td><td>' + money(r.paid || 0) + '</td><td>' + money(r.balance || 0) + '</td></tr></table>' +
    (r.ok ? '<p class="ok">Totals match.</p>' : '<p class="bad">' + esc(list(r.why).join('; ')) + '</p>') +
    '<h2>Change orders</h2>' + table(arr(b.changeOrders), [['#', function(o){ return o.number || o.num || o.id; }], ['What', function(o){ return o.desc || o.title || o.description; }], ['Status', function(o){ return o.status; }], ['Amount', function(o){ return money(cents(o.amount != null ? o.amount : o.total)); }]]) +
    '<h2>Invoices</h2>' + table(arr(b.invoices), [['#', function(o){ return o.number || o.invNum || o.id; }], ['Date', function(o){ return ymd(o.date || o.createdAt); }], ['Status', function(o){ return o.status; }], ['Total', function(o){ return money(invTotal(o)); }], ['Paid', function(o){ return money(invPaid(o)); }]]) +
    '<h2>Payments</h2>' + table(arr(b.payments), [['Date', function(o){ return ymd(o.date || o.paidDate || o.at); }], ['Method', function(o){ return o.method || o.type; }], ['Amount', function(o){ return money(payAmt(o)); }]]) +
    '<h2>Schedule</h2>' + table(arr(b.schedule), [['Date', function(o){ return ymd(o.date || o.start || o.startDate); }], ['What', function(o){ return o.title || o.task || o.trade || o.desc; }], ['Who', function(o){ return o.crew || o.sub || o.assignee || o.who; }]]) +
    '<h2>Daily logs</h2>' + table(arr(b.logs), [['Date', function(o){ return ymd(o.date || o.at); }], ['By', function(o){ return o.by || o.author || o.user; }], ['Notes', function(o){ return o.notes || o.text || o.summary || o.work; }]]) +
    '<h2>Notes</h2>' + table(arr(b.notes), [['Date', function(o){ return ymd(o.at || o.date); }], ['Note', function(o){ return o.text || o.note; }]]) +
    '<h2>Messages</h2>' + table(arr(b.messages), [['Date', function(o){ return ymd(o.at || o.date || o.createdAt); }], ['From', function(o){ return o.from || o.by || o.author; }], ['Message', function(o){ return o.text || o.body || o.message; }]]) +
    '<h2>Files</h2>' + (arr(x.files).length ? '<table>' + arr(x.files).map(function(f){ return '<tr><td><a href="' + href(f.zipPath) + '">' + esc(f.zipPath) + '</a>' + (f.superseded ? ' <span class="mut">(older version)</span>' : '') + '</td><td>' + esc(f.at) + '</td><td>' + esc(f.by) + '</td></tr>'; }).join('') + '</table>' : '<p class="mut">No stored files.</p>') +
    (arr(x.links).length ? '<h2>Google Drive links (left in place)</h2><ul>' + arr(x.links).map(function(l){ return '<li><a href="' + esc(l.url) + '">' + esc(l.name) + '</a></li>'; }).join('') + '</ul>' : '');
  return page(x.name, h);
}
function photoSheet(x){
  return page(x.name + ' — photos', '<h1>' + esc(x.name) + '</h1><p>' + esc(x.address) + ' · completed ' + esc(x.completed) + ' · ' + arr(x.files).length + ' photos</p><div class="grid">' +
    arr(x.files).map(function(f){ return '<a href="' + href(f.zipPath) + '"><img loading="lazy" src="' + href(f.zipPath) + '" alt=""><br>' + esc(f.zipPath) + '</a>'; }).join('') + '</div>');
}
function indexHtml(M){
  var photos = M.kind === 'photos';
  var rows = arr(M.jobs).map(function(j){ return '<tr data-q="' + esc(low(j.name + ' ' + j.address + ' ' + j.po)) + '"><td><a href="' + href(j.folder + '/' + (photos ? 'index.html' : 'job.html')) + '"><b>' + esc(j.name) + '</b></a> ' + esc(j.po || '') + '<div class="mut">' + esc(j.address) + '</div></td><td>' + esc(j.completed) + '</td><td>' + j.files + '</td>' + (photos ? '' : '<td>' + money(j.invoiced || 0) + '</td><td>' + money(j.paid || 0) + '</td>') + '</tr>'; }).join('');
  return page(M.name, '<h1>GrayCo ' + (photos ? 'photo ' : '') + 'archive — ' + esc(M.quarter) + (M.practice ? ' (practice)' : '') + '</h1><p class="mut">Built ' + esc(M.builtAt) + ' · cut-off ' + esc(M.cutoff) + ' · ' + arr(M.jobs).length + ' jobs · ' + arr(M.files).filter(function(f){ return f.kind !== 'generated'; }).length + ' files' + (list(M.parts).length > 1 ? ' · parts: ' + list(M.parts).map(esc).join(', ') + ' (extract all parts into the same folder)' : '') + '</p>' +
    '<p><input type="search" placeholder="Find a job, an address…" oninput="var q=this.value.toLowerCase();[].forEach.call(document.querySelectorAll(\'tr[data-q]\'),function(r){r.style.display=r.getAttribute(\'data-q\').indexOf(q)>=0?\'\':\'none\'})"></p>' +
    '<table><tr><th>Job</th><th>Completed</th><th>Files</th>' + (photos ? '' : '<th>Invoiced</th><th>Paid</th>') + '</tr>' + rows + '</table>' +
    (arr(M.leads).length ? '<h2>Lost / dead leads</h2><ul>' + arr(M.leads).map(function(l){ return '<li><a href="' + href(l.folder + '/lead.json') + '">' + esc(l.name) + '</a> <span class="mut">' + esc(l.status) + ' · ' + esc(l.at) + '</span></li>'; }).join('') + '</ul>' : '') +
    (photos ? '' : '<h2>Accounting</h2><ul><li><a href="Accounting/invoices.csv">invoices.csv</a></li><li><a href="Accounting/payments.csv">payments.csv</a></li><li><a href="Accounting/bills.csv">bills.csv</a></li><li><a href="Accounting/payroll.csv">payroll.csv</a></li><li><a href="Accounting/job-totals.csv">job-totals.csv</a></li></ul>') +
    '<p class="mut">manifest.json lists every file with its SHA-256 fingerprint.</p>');
}
function csvCell(v){ v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function csv(rows, cols){ return [cols.map(function(c){ return csvCell(c[0]); }).join(',')].concat(rows.map(function(r){ return cols.map(function(c){ return csvCell(c[1](r)); }).join(','); })).join('\r\n') + '\r\n'; }
function dollars(c){ return (c / 100).toFixed(2); }
function inQ(d, q){ d = ymd(d); return !!d && d >= q.start && d <= q.end; }
/* the accounting CSVs: every invoice / payment / bill of the archived jobs; payroll lines dated in the quarter; job totals */
function csvs(packs, data, qid, cutoff){
  var q = Object.assign({}, quarterById(qid) || quarterOf(ymd(new Date().toISOString()))); if (cutoff && cutoff < q.end) q.end = cutoff;
  var inv = [], pay = [], bill = [], tot = [];
  arr(packs).forEach(function(x){ var b = x.bundle || {};
    arr(b.invoices).forEach(function(i){ inv.push({ x: x, i: i }); }); arr(b.payments).forEach(function(i){ pay.push({ x: x, i: i }); }); arr(b.bills).forEach(function(i){ bill.push({ x: x, i: i }); });
    tot.push(x); });
  var payroll = listOf(data, ['logs', 'expenses', 'gc_payroll_lines']).filter(function(r){ return alive(r) && inQ(r.date || r.at || r.weekOf, q) && (num(r.hours) > 0 || /labor|payroll|wage|hours/i.test(s(r.category || r.type || r.kind))); });
  return {
    'Accounting/invoices.csv': csv(inv, [['job', function(r){ return r.x.name; }], ['po', function(r){ return r.x.po; }], ['invoice', function(r){ return r.i.number || r.i.invNum || r.i.id; }], ['date', function(r){ return ymd(r.i.date || r.i.createdAt); }], ['status', function(r){ return r.i.status; }], ['total', function(r){ return dollars(invTotal(r.i)); }], ['paid', function(r){ return dollars(invPaid(r.i)); }]]),
    'Accounting/payments.csv': csv(pay, [['job', function(r){ return r.x.name; }], ['po', function(r){ return r.x.po; }], ['date', function(r){ return ymd(r.i.date || r.i.paidDate || r.i.at); }], ['method', function(r){ return r.i.method || r.i.type; }], ['amount', function(r){ return dollars(payAmt(r.i)); }], ['id', function(r){ return r.i.id; }]]),
    'Accounting/bills.csv': csv(bill, [['job', function(r){ return r.x.name; }], ['po', function(r){ return r.x.po; }], ['vendor / sub', function(r){ return r.i.sub || r.i.vendor || r.i.subName || r.i.from; }], ['date', function(r){ return ymd(r.i.date || r.i.createdAt); }], ['status', function(r){ return r.i.status; }], ['amount', function(r){ return dollars(cents(r.i.amount != null ? r.i.amount : r.i.total)); }]]),
    'Accounting/payroll.csv': csv(payroll, [['date', function(r){ return ymd(r.date || r.at || r.weekOf); }], ['person', function(r){ return r.who || r.user || r.by || r.employee || r.name; }], ['job id', function(r){ return pidOf(r); }], ['hours', function(r){ return num(r.hours) || ''; }], ['amount', function(r){ return r.amount != null ? dollars(cents(r.amount)) : ''; }], ['category', function(r){ return r.category || r.type || ''; }]]),
    'Accounting/job-totals.csv': csv(tot, [['job', function(x){ return x.name; }], ['po', function(x){ return x.po; }], ['address', function(x){ return x.address; }], ['completed', function(x){ return x.completed; }], ['contract', function(x){ return dollars(x.recon.contract); }], ['change orders', function(x){ return dollars(x.recon.cos); }], ['invoiced', function(x){ return dollars(x.recon.invoiced); }], ['paid', function(x){ return dollars(x.recon.paid); }], ['balance', function(x){ return dollars(x.recon.balance); }], ['files', function(x){ return x.files.length; }]])
  };
}

/* ── ZIP (stored, no compression — every file at its original quality). Pure byte helpers; the page streams Blobs, the tests Buffers ── */
var CRC_T = (function(){ var t = new Int32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(u8, prev){ var c = prev == null ? -1 : (prev ^ -1); for (var i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function utf8(t){ return new TextEncoder().encode(String(t)); }
function utf8d(u8){ return new TextDecoder().decode(u8); }
function dos(d){ d = d || new Date(); return { t: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1), d: ((Math.max(d.getUTCFullYear(), 1980) - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate() }; }
function w16(v, o, x){ v.setUint16(o, x, true); } function w32(v, o, x){ v.setUint32(o, x >>> 0, true); }
function localHeader(name, size, crc, when){ var n = utf8(name), b = new Uint8Array(30 + n.length), v = new DataView(b.buffer), t = dos(when);
  w32(v, 0, 0x04034b50); w16(v, 4, 20); w16(v, 6, 0x0800); w16(v, 8, 0); w16(v, 10, t.t); w16(v, 12, t.d); w32(v, 14, crc); w32(v, 18, size); w32(v, 22, size); w16(v, 26, n.length); w16(v, 28, 0); b.set(n, 30); return b; }
function centralHeader(name, size, crc, off, when){ var n = utf8(name), b = new Uint8Array(46 + n.length), v = new DataView(b.buffer), t = dos(when);
  w32(v, 0, 0x02014b50); w16(v, 4, 20); w16(v, 6, 20); w16(v, 8, 0x0800); w16(v, 10, 0); w16(v, 12, t.t); w16(v, 14, t.d); w32(v, 16, crc); w32(v, 20, size); w32(v, 24, size); w16(v, 28, n.length); w32(v, 42, off); b.set(n, 46); return b; }
function endRecord(count, cdSize, cdOff){ var b = new Uint8Array(22), v = new DataView(b.buffer); w32(v, 0, 0x06054b50); w16(v, 8, count); w16(v, 10, count); w32(v, 12, cdSize); w32(v, 16, cdOff); return b; }
/* the end record from the last ≤ 64 KB of a ZIP → { count, cdSize, cdOff } */
function readEnd(tail){ var v = new DataView(tail.buffer, tail.byteOffset, tail.byteLength); for (var i = tail.length - 22; i >= 0; i--) if (v.getUint32(i, true) === 0x06054b50) return { count: v.getUint16(i + 10, true), cdSize: v.getUint32(i + 12, true), cdOff: v.getUint32(i + 16, true) }; throw new Error('not a ZIP (no directory)'); }
function readCentral(cd){ var v = new DataView(cd.buffer, cd.byteOffset, cd.byteLength), p = 0, out = [];
  while (p + 46 <= cd.length) { if (v.getUint32(p, true) !== 0x02014b50) throw new Error('ZIP directory damaged'); var nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    out.push({ path: utf8d(cd.subarray(p + 46, p + 46 + nl)), crc: v.getUint32(p + 16, true), csize: v.getUint32(p + 20, true), size: v.getUint32(p + 24, true), method: v.getUint16(p + 10, true), off: v.getUint32(p + 42, true) }); p += 46 + nl + xl + cl; }
  return out; }
function dataStart(h30){ var v = new DataView(h30.buffer, h30.byteOffset, 30); if (v.getUint32(0, true) !== 0x04034b50) throw new Error('ZIP entry damaged'); return 30 + v.getUint16(26, true) + v.getUint16(28, true); }
/* a ZIP part writer over any byte sink: add(name, u8 | { size, crc, chunk }) — the caller owns the bytes (Blob parts in the page) */
function zipPlan(){ var off = 0, cen = [], count = 0, when = new Date();
  return { header: function(name, size, crc){ var h = localHeader(name, size, crc, when); cen.push(centralHeader(name, size, crc, off, when)); off += h.length + size; count++; return h; },
    size: function(){ return off; }, count: function(){ return count; },
    finish: function(){ var cdLen = cen.reduce(function(t, c){ return t + c.length; }, 0), end = endRecord(count, cdLen, off); return cen.concat([end]); } }; }

/* ── the manifest ── */
function manifest(o){
  return { name: o.name, kind: o.kind, quarter: o.qid, practice: !!o.practice, builtAt: o.builtAt, cutoff: o.cutoff, by: s(o.by), parts: list(o.parts).map(function(p){ return typeof p === 'string' ? p : p.name; }),
    counts: o.counts || {}, totals: o.totals || {}, jobs: arr(o.jobs), leads: arr(o.leads),
    files: arr(o.files).map(function(f){ return { path: f.path, sha256: f.sha256, size: f.size, part: f.part, kind: f.kind || 'generated', src: f.src || '', id: f.id || '', pid: f.pid || '', ref: f.ref || '' }; }) };
}

/* ── verification: re-read the ZIP and check it against the CRM (fresh) ──
   reader = { entries(): Promise<[{ path, size, part }]>, read(path): Promise<Uint8Array> }; sha256(u8) → Promise<hex>;
   expect = expectOf(fresh packs) from the CRM now. → { ok, jobs, files, bytes, problems: [{ what, path?, pid? }] } */
function isPdfName(p){ return /\.pdf$/i.test(p); }
function pdfOk(u8){ var h = utf8d(u8.subarray(0, Math.min(1024, u8.length))); return h.indexOf('%PDF-') >= 0; }
async function verify(M, reader, sha256, expect){
  var P = [], add = function(what, x){ P.push(Object.assign({ what: what }, x || {})); };
  var ents = await reader.entries(), have = {}, bytes = 0, fileCount = 0;
  ents.forEach(function(e){ have[e.path] = e; });
  var listed = {}; arr(M.files).forEach(function(f){ listed[f.path] = 1; });
  ents.forEach(function(e){ if (e.path !== 'manifest.json' && !listed[e.path]) add('in the ZIP but not in the manifest', { path: e.path }); });
  if (!have['manifest.json']) add('manifest.json is missing from the ZIP');
  var jobJson = {};
  for (var i = 0; i < arr(M.files).length; i++) {
    var f = M.files[i], e = have[f.path];
    if (!e) { add('missing from the ZIP', { path: f.path, pid: f.pid }); continue; }
    if (e.size !== f.size) add('size changed (' + e.size + ' ≠ ' + f.size + ' bytes)', { path: f.path, pid: f.pid });
    var u8 = await reader.read(f.path), h = await sha256(u8);
    if (h !== f.sha256) { add('changed — the SHA-256 fingerprint does not match', { path: f.path, pid: f.pid }); continue; }
    if (f.kind !== 'generated') { fileCount++; bytes += u8.length;
      if (!u8.length) add('empty file (0 bytes)', { path: f.path, pid: f.pid });
      else if (isPdfName(f.path) && !pdfOk(u8)) add('does not open as a PDF (no %PDF header)', { path: f.path, pid: f.pid }); }
    if (/\/job\.json$/.test(f.path)) { try { jobJson[f.pid] = JSON.parse(utf8d(u8)); } catch (x) { add('job.json does not read', { path: f.path, pid: f.pid }); } }
  }
  if (expect) {
    var ej = obj(expect.jobs), mj = {}; arr(M.jobs).forEach(function(j){ mj[j.pid] = j; });
    Object.keys(ej).forEach(function(pid){ if (!mj[pid]) add('a finished job the CRM lists is not in the ZIP', { pid: pid }); });
    Object.keys(mj).forEach(function(pid){ if (!ej[pid]) add('in the ZIP but no longer finished in the CRM (reopened, changed or deleted)', { pid: pid }); });
    Object.keys(ej).forEach(function(pid){ if (!mj[pid]) return;
      var want = ej[pid], inZip = {}; arr(M.files).forEach(function(f){ if (f.pid === pid && f.kind !== 'generated') inZip[f.src + ':' + f.id] = f; });
      (Array.isArray(want.ids) ? want.ids : []).forEach(function(id){ if (!inZip[id]) add('a file the CRM lists for this job is not in the ZIP', { pid: pid, id: id }); });
      Object.keys(inZip).forEach(function(id){ if ((Array.isArray(want.ids) ? want.ids : []).indexOf(id) < 0) add('a file in the ZIP is no longer on this job in the CRM', { pid: pid, path: inZip[id].path }); });
      if (want.recon) {
        var jj = jobJson[pid], zr = jj && jj.recon;
        if (!zr) { if (M.kind !== 'photos') add('job.json with the money totals is missing', { pid: pid }); }
        else ['contract', 'cos', 'invoiced', 'paid'].forEach(function(k){ if (zr[k] !== want.recon[k]) add(k + ' in the ZIP ' + money(zr[k] || 0) + ' ≠ CRM ' + money(want.recon[k] || 0), { pid: pid }); });
        if (!want.recon.ok) list(want.recon.why).forEach(function(w){ add('money does not reconcile: ' + w, { pid: pid }); });
      }
      if (want.counts && jobJson[pid]) { var zc = bundleCounts(jobJson[pid].bundle || {}); Object.keys(want.counts).forEach(function(k){ if (zc[k] !== want.counts[k]) add(k + ': ' + zc[k] + ' in the ZIP ≠ ' + want.counts[k] + ' in the CRM', { pid: pid }); }); }
    });
  }
  if (expect && expect.counts && M.counts) Object.keys(expect.counts).forEach(function(k){ if ((M.counts[k] || 0) !== expect.counts[k]) add('record count “' + k + '”: ' + (M.counts[k] || 0) + ' in the manifest ≠ ' + expect.counts[k] + ' in the CRM'); });
  var names = {}; arr(M.jobs).forEach(function(j){ names[j.pid] = j.name; }); P.forEach(function(p){ if (p.pid && names[p.pid]) p.job = names[p.pid]; });
  return { ok: !P.length, jobs: arr(M.jobs).length, files: fileCount, bytes: bytes, problems: P,
    summary: P.length ? '⚠ ' + P.length + ' problem' + (P.length === 1 ? '' : 's') + ' — nothing leaves the CRM until they are fixed' : '✅ ' + arr(M.jobs).length.toLocaleString('en-US') + (arr(M.jobs).length === 1 ? ' job · ' : ' jobs · ') + fileCount.toLocaleString('en-US') + ' files · totals match' };
}

/* ── the removal sweep: which files may be deleted from storage now ──
   entry files [{ src, id, pid, ref, sha256 }], data = the CRM now, today. A file is removed only when its job still qualifies, its record
   still carries this quarter's stub, it was not cancelled / restored, and no OTHER record uses the same stored object. */
var REF_PATH_RE = /([0-9a-f]{64}\.[a-z0-9]{1,8})/gi;
function usedElsewhere(data, skip){
  var used = {};
  Object.keys(data || {}).forEach(function(k){ var l = data[k]; if (!Array.isArray(l)) return;
    l.forEach(function(r){ if (!r || typeof r !== 'object') return; if (skip[k + ':' + s(r.id)] || ((k === 'projectDocs' || k === 'gc_photos') && skip['*:' + s(r.id)])) return; var t; try { t = JSON.stringify(r); } catch (e) { return; } var m; REF_PATH_RE.lastIndex = 0; while ((m = REF_PATH_RE.exec(t))) used[m[1].toLowerCase()] = 1; }); });
  return used;
}
function removable(entry, data, today, rules){
  var R = rulesOf(rules), files = arr(entry.files), skip = {}, out = { del: [], keep: [] }, P = {};
  arr(data.projects).forEach(function(p){ if (p && p.id != null) P[s(p.id)] = p; });
  files.forEach(function(f){ skip[f.src + ':' + f.id] = 1; });
  var used = usedElsewhere(data, skip), jobOk = {};
  files.forEach(function(f){
    if (f.removed || f.restored || f.cancelled) return;
    var p = P[f.pid], why = '';
    if (!(f.pid in jobOk)) { var c = p ? jobCheck(p, data, today, R) : { ok: false };
      if (entry.kind === 'photos' && p) { var done = completedOf(p, data); c = { ok: c.ok && !!done && JA.addMonths(done, R.photoMonths) <= today && !openClaim(p, data) }; }
      jobOk[f.pid] = !!c.ok; }
    var rec = arr(data[f.src]).filter(function(r){ return r && s(r.id) === f.id; })[0], st = rec && stubOf(rec);
    if (!jobOk[f.pid]) why = 'the job no longer qualifies (reopened or something open)';
    else if (!rec) why = 'the record is gone';
    else if (!st || st.zip !== entry.zip) why = 'the record has no archive stub yet';
    else if (rec.mktKeep === true) why = 'starred ⭐ Keep for marketing';
    else { var path = s(f.ref).split('/').pop().toLowerCase(), tp = s(rec.thumbRef).split('/').pop().toLowerCase(); if (!path) why = 'no stored file'; else if (used[path]) why = 'another record uses the same file'; else if (entry.kind === 'photos' && (!tp || tp === path)) why = 'no separate thumbnail kept'; }
    if (why) out.keep.push({ f: f, why: why }); else out.del.push(f);
  });
  return out;
}

/* ── the package layout: packs (from the server) → the ZIP's entries ──
   → { jobs: [manifest rows], leads: [...], files: [{ path, f }] (stored files, bytes read by the caller), generated: [{ path, text }] } */
function packageEntries(packs, leadPacks, o){
  o = o || {}; var photos = o.kind === 'photos', used = {}, jobs = [], files = [], gen = [], leads = [];
  arr(packs).forEach(function(x){
    var folder = jobFolder({ name: x.name, po: x.po, address: x.address, kindPhotos: photos }, used);
    var fl = arr(x.files).filter(function(f){ return !f.missing; }).map(function(f){ return Object.assign({}, f, { zipPath: f.zipPath }); });
    fl.forEach(function(f){ files.push({ path: folder + '/' + f.zipPath, f: f }); });
    var view = Object.assign({}, x, { files: fl });
    if (photos) gen.push({ path: folder + '/index.html', text: photoSheet(view), pid: x.pid });
    else {
      gen.push({ path: folder + '/job.json', text: JSON.stringify({ pid: x.pid, name: x.name, address: x.address, po: x.po, completed: x.completed, recon: x.recon, counts: x.counts, links: x.links, files: fl.map(function(f){ return { path: f.zipPath, name: f.name, folder: f.folder, at: f.at, by: f.by, size: f.size, superseded: f.superseded, id: f.id, src: f.src }; }), bundle: x.bundle }, null, 1), pid: x.pid });
      gen.push({ path: folder + '/job.html', text: jobHtml(view), pid: x.pid });
    }
    jobs.push({ pid: x.pid, name: x.name, address: x.address, po: x.po, completed: x.completed, folder: folder, files: fl.length, links: arr(x.links).length,
      contract: x.recon ? x.recon.contract : undefined, cos: x.recon ? x.recon.cos : undefined, invoiced: x.recon ? x.recon.invoiced : undefined, paid: x.recon ? x.recon.paid : undefined });
  });
  arr(leadPacks).forEach(function(l){
    var folder = 'Lost leads/' + jobFolder({ name: l.name || 'Lead' }, used);
    gen.push({ path: folder + '/lead.json', text: JSON.stringify(l.lead, null, 1) });
    arr(l.files).forEach(function(f){ files.push({ path: folder + '/' + f.zipPath, f: Object.assign({}, f, { keep: true }) }); });
    leads.push({ id: l.id, name: l.name, status: l.status, at: l.at, folder: folder });
  });
  if (!photos) { var c = csvs(packs, {}, o.qid); if (o.payrollCsv) c['Accounting/payroll.csv'] = o.payrollCsv; Object.keys(c).forEach(function(k){ gen.push({ path: k, text: c[k] }); }); }
  return { jobs: jobs, leads: leads, files: files, generated: gen };
}
function totalsOf(jobs){ var t = { contract: 0, cos: 0, invoiced: 0, paid: 0 }; arr(jobs).forEach(function(j){ Object.keys(t).forEach(function(k){ t[k] += +j[k] || 0; }); }); return t; }
function portalHidden(rec, today){ return stubState(rec, today) === 'removed'; }

return { DEFAULT_RULES: DEFAULT_RULES, rulesOf: rulesOf, quarterOf: quarterOf, quarterById: quarterById, prevQuarter: prevQuarter, practiceDays: practiceDays, due: due, zipName: zipName, zipBase: zipBase,
  lastActivity: lastActivity, completedOf: completedOf, warrantyEnd: warrantyEnd, jobCheck: jobCheck, openClaim: openClaim, classOf: classOf, isImage: isImage, driveLink: driveLink,
  stubOf: stubOf, stubState: stubState, stubLabel: stubLabel, fmtDay: fmtDay, docFiles: docFiles, photoFiles: photoFiles, reconcile: reconcile, cents: cents, money: money,
  bundle: bundle, bundleCounts: bundleCounts, scope: scope, jobFolder: jobFolder, jobPack: jobPack, leadPack: leadPack, expectOf: expectOf,
  jobHtml: jobHtml, photoSheet: photoSheet, indexHtml: indexHtml, csvs: csvs, csvCell: csvCell,
  crc32: crc32, utf8: utf8, utf8d: utf8d, localHeader: localHeader, centralHeader: centralHeader, endRecord: endRecord, readEnd: readEnd, readCentral: readCentral, dataStart: dataStart, zipPlan: zipPlan,
  manifest: manifest, verify: verify, pdfOk: pdfOk, usedElsewhere: usedElsewhere, removable: removable, packageEntries: packageEntries, totalsOf: totalsOf, portalHidden: portalHidden, addrOf: addrOf, jobName: jobName, ymd: ymd };
});
