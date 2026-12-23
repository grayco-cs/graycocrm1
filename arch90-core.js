/* arch90-core.js — patch ARCH90: 📦 90-day archive file (owner 12/17). Rules only (pure; the page and the server share them).
   Anything ARCHIVED in the CRM for more than 90 days (documents, photos, jobs, leads, customers, schedule items, paid/void money
   records) goes into one export ZIP: the files + every record as JSON (one file each, plus records.json / records.csv) + index.html
   + manifest.json with each entry's SHA-256. The Owner downloads it, then taps "✅ I saved it — delete from the system": a 30-day
   ↩ Cancel window starts; after it the files leave storage and the records leave the live lists. A tiny stub per item stays
   (id, name, archived date, ZIP name, SHA-256) so ⚙ Admin → 📦 Restore from archive file can match an uploaded file to it.
   NEVER included (and so never deleted): anything not archived; archived less than 90 days ago; open/unpaid money; ⭐ Keep for
   marketing; an item on a job with an open warranty claim; a job with unpaid invoices or a ⭐ photo; a customer with a live job;
   a file still inside the quarterly archive's 30-day window. Records come back from a restore still archived (and restoredAt
   restarts the 90 days). */
(function(root, factory){
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./jobarchive-core.js'), require('./qarchive-core.js'));
  else root.GCArch90 = factory(root.GCJobArchive, root.GCQArchive);
})(typeof self !== 'undefined' ? self : this, function(JA, QA){
'use strict';
var DAYS = 90, WINDOW = 30;
/* the lists the export looks at — each has a page setter so a restored record shows at once */
var LISTS = [
  { key: 'projects', kind: 'job', label: 'Jobs', setter: '_setProjects' },
  { key: 'leads', kind: 'lead', label: 'Leads', setter: '_setLeads' },
  { key: 'customers', kind: 'customer', label: 'Customers', setter: '_setCustomers' },
  { key: 'projectDocs', kind: 'doc', label: 'Documents', setter: '_setProjectDocs' },
  { key: 'gc_photos', kind: 'photo', label: 'Photos', setter: '' },
  { key: 'schedule', kind: 'schedule', label: 'Schedule', setter: '_setSchedule' },
  { key: 'invs', kind: 'money', label: 'Invoices', setter: '_setInvoices' },
  { key: 'expenses', kind: 'money', label: 'Expenses', setter: '_setExpenses' }
];
var LIST_OF = {}; LISTS.forEach(function(l){ LIST_OF[l.key] = l; });

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function ymd(v){ return JA.ymd(v); }
function alive(r){ return r && r.deleted !== true && r._deleted !== true; }
function pidOf(r){ return s(r && (r.pid != null && r.pid !== '' ? r.pid : (r.projectId || r.jobId || r.project_id))); }
function addDays(day, n){ return JA.addDays(day, n); }

/* stable JSON (sorted keys) — the text of Records/<list>/<id>.json, and what each record's SHA-256 is taken over */
function canon(v){
  if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return '[' + v.map(function(x){ return x === undefined ? 'null' : canon(x); }).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(function(k){ return v[k] !== undefined; }).map(function(k){ return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
}

/* ── archived? since when? ── */
function isArchived(rec){
  if (!rec) return false;
  if (rec.archived === true || rec.docArchived === true) return true;
  if (rec.portalOff && typeof rec.portalOff === 'object' && /archiv/i.test(s(rec.portalOff.why)) && s(rec.portalOff.at)) return true;
  return /^archived$/i.test(s(rec.status));
}
function archivedOn(rec){ return ymd(rec && (rec.archivedAt || rec.docArchivedAt || rec.signedReplacedAt || (rec.portalOff && rec.portalOff.at))) || ''; }
/* the day the 90 days count from: when it was archived (or first seen archived), restarted by a restore */
function since(rec, seen){ var a = archivedOn(rec) || ymd(seen) || '', r = ymd(rec && rec.restoredAt); return r && r > a ? r : a; }
function oldEnough(rec, seen, today, days){ var d = since(rec, seen); return !!d && addDays(d, days || DAYS) <= today; }

/* ── what keeps a record out ── */
function claimOpenOn(pid, data){ return !!pid && QA.openClaim({ id: pid }, data); }
function invOpen(i){ if (/void|cancel|written\s*off/i.test(s(i.status))) return false; return (typeof window !== 'undefined' && window.GCOneSrc ? window.GCOneSrc : require('./onesource-core.js')).inv.balance(i.amt == null && i.amount == null && i.total == null && i.grandTotal != null ? Object.assign({}, i, { amt: i.grandTotal }) : i) > 0.005; }   /* patch MONEYFLOW: the one paid / owed rule (an invoice whose total is kept in amt was read as $0 = not open) */
function expOpen(e){ if (/void|cancel/i.test(s(e.status))) return false; if (e.paid === false || e.reimbursed === false) return true; return /unpaid|pending|due|open|partial|submitted|awaiting/i.test(s(e.status || e.payStatus)); }
function moneyOpen(rec, key){ return key === 'invs' ? invOpen(rec) : key === 'expenses' ? expOpen(rec) : false; }
function qaBusy(rec){ var q = rec && rec.qArchive; return !!(q && typeof q === 'object' && s(q.zip) && /^(scheduled)$/.test(s(q.state))); }
function whyOut(rec, key, data){
  if (rec.mktKeep === true || rec.keepMarketing === true) return '⭐ Keep for marketing';
  if (qaBusy(rec)) return 'inside the quarterly archive’s 30-day window';
  if (moneyOpen(rec, key)) return 'open / unpaid money';
  var pid = key === 'projects' ? s(rec.id) : pidOf(rec);
  if ((key === 'projectDocs' || key === 'gc_photos' || key === 'projects' || key === 'schedule') && claimOpenOn(pid, data)) return 'open warranty claim on the job';
  return '';
}
function jobKids(pid, data){ return {
  docs: arr(data.projectDocs).filter(function(d){ return alive(d) && pidOf(d) === pid; }),
  photos: arr(data.gc_photos).filter(function(p){ return alive(p) && pidOf(p) === pid; }) }; }
function jobWhyOut(p, data){
  var w = whyOut(p, 'projects', data); if (w) return w;
  var pid = s(p.id);
  if (arr(data.invs).concat(arr(data.invoices)).some(function(i){ return alive(i) && pidOf(i) === pid && invOpen(i); })) return 'unpaid invoices on the job';
  var k = jobKids(pid, data);
  if (k.photos.concat(k.docs).some(function(x){ return x.mktKeep === true; })) return 'a ⭐ Keep for marketing photo on the job';
  if (k.docs.concat(k.photos).some(qaBusy)) return 'files inside the quarterly archive’s 30-day window';
  return '';
}
function nameOf(rec, key){ var n = s(rec && (rec.name || rec.title || rec.fileName || rec.filename || rec.number || rec.description || rec.vendor || rec.desc));
  if (key === 'invs' && rec.number) n = 'Invoice ' + s(rec.number) + (rec.client ? ' — ' + s(rec.client) : '');
  return n || (LIST_OF[key] ? LIST_OF[key].label.replace(/s$/, '') : 'Record') + ' ' + s(rec && rec.id); }
function safe(n){ return (s(n) || 'file').replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 100) || 'file'; }
function fileOf(rec){ if (!rec) return null; var w = JA.where(rec); if (w.kind === 'ref') return { ref: w.ref, field: w.field }; if (w.kind === 'data') return { data: true, field: w.field }; return null; }

/* ── the scope: what goes in this month's file ──
   data = the CRM (archived jobs included); today 'YYYY-MM-DD'; o.seen { 'list:id': day } — when an undated archived record was
   first seen archived (the server keeps it); o.busy { 'list:id': 1 } — already in an open export. → { items, skipped, seen } */
function scope(data, today, o){
  o = o || {}; var seen = obj(o.seen), busy = obj(o.busy), days = +o.days || DAYS, newSeen = {}, items = [], skipped = [], taken = {};
  function key2(k, id){ return k + ':' + id; }
  function seenOf(k, rec){ var kk = key2(k, s(rec.id)); if (archivedOn(rec)) return ''; if (!seen[kk]) newSeen[kk] = today; return seen[kk] || today; }
  function push(k, rec, parent, day){
    var id = s(rec.id), kk = key2(k, id); if (taken[kk]) return; taken[kk] = 1;
    var f = fileOf(rec), L = LIST_OF[k], nm = nameOf(rec, k);
    var it = { key: k, kind: L.kind, id: id, name: nm.slice(0, 140), day: day, pid: k === 'projects' ? id : pidOf(rec), parent: parent || '',
      recPath: 'Records/' + k + '/' + safe(id) + '.json' };
    if (f && f.ref && !(rec.qArchive && s(rec.qArchive.zip))) { it.ref = f.ref; it.size = +rec.size || 0; it.type = s(rec.type); it.path = 'Files/' + L.label + '/' + safe(id) + ' - ' + safe(JA.nameOf(rec)); }
    else if (f && f.data) { it.inline = true; it.path = 'Files/' + L.label + '/' + safe(id) + ' - ' + safe(JA.nameOf(rec)); }
    items.push(it);
  }
  function skip(k, rec, why){ skipped.push({ key: k, id: s(rec.id), name: nameOf(rec, k).slice(0, 140), why: why }); }
  /* jobs first: an archived job takes its documents and photos with it */
  arr(data.projects).forEach(function(p){
    if (!alive(p) || p.id == null || !isArchived(p)) return; var kk = key2('projects', s(p.id)); if (busy[kk]) return;
    var sd = seenOf('projects', p); if (!oldEnough(p, sd, today, days)) return;
    var w = jobWhyOut(p, data); if (w) return skip('projects', p, w);
    var day = since(p, sd); push('projects', p, '', day);
    var k = jobKids(s(p.id), data);
    k.docs.forEach(function(d){ if (!busy[key2('projectDocs', s(d.id))]) push('projectDocs', d, kk, since(d, '') || day); });
    k.photos.forEach(function(x){ if (!busy[key2('gc_photos', s(x.id))]) push('gc_photos', x, kk, since(x, '') || day); });
  });
  /* leads take their own documents (a doc with the lead's id and no job) */
  arr(data.leads).forEach(function(l){
    if (!alive(l) || l.id == null || !isArchived(l)) return; var kk = key2('leads', s(l.id)); if (busy[kk]) return;
    var sd = seenOf('leads', l); if (!oldEnough(l, sd, today, days)) return;
    var w = whyOut(l, 'leads', data); if (w) return skip('leads', l, w);
    var day = since(l, sd); push('leads', l, '', day);
    arr(data.projectDocs).forEach(function(d){ if (alive(d) && !pidOf(d) && s(d.leadId) === s(l.id) && !busy[key2('projectDocs', s(d.id))] && !d.mktKeep) push('projectDocs', d, kk, since(d, '') || day); });
  });
  /* everything else, one record at a time */
  ['projectDocs', 'gc_photos', 'schedule', 'invs', 'expenses'].forEach(function(k){
    arr(data[k]).forEach(function(r){
      if (!alive(r) || r.id == null || !isArchived(r)) return; var kk = key2(k, s(r.id)); if (busy[kk] || taken[kk]) return;
      var sd = seenOf(k, r); if (!oldEnough(r, sd, today, days)) return;
      var w = whyOut(r, k, data); if (w) return skip(k, r, w);
      push(k, r, '', since(r, sd));
    });
  });
  /* customers last: only when none of their jobs stays live */
  var going = {}; items.forEach(function(it){ if (it.key === 'projects') going[it.id] = 1; });
  arr(data.customers).forEach(function(c){
    if (!alive(c) || c.id == null || !isArchived(c)) return; var kk = key2('customers', s(c.id)); if (busy[kk]) return;
    var sd = seenOf('customers', c); if (!oldEnough(c, sd, today, days)) return;
    var w = whyOut(c, 'customers', data); if (w) return skip('customers', c, w);
    var cid = s(c.id), cn = low(c.name);
    var live = arr(data.projects).some(function(p){ return alive(p) && !going[s(p.id)] && (s(p.customerId || p.clientId || p.custId) === cid || (cn && low(p.client || p.customer) === cn)); });
    if (live) return skip('customers', c, 'the customer still has a job in the CRM');
    push('customers', c, '', since(c, sd));
  });
  return { items: items, skipped: skipped, seen: newSeen };
}
function recOf(data, it){ return arr(data[it.key]).filter(function(r){ return r && s(r.id) === it.id; })[0] || null; }
function countsOf(items){ var c = {}; LISTS.forEach(function(l){ c[l.key] = 0; }); c.files = 0; arr(items).forEach(function(it){ c[it.key] = (c[it.key] || 0) + 1; if (it.path) c.files++; }); return c; }
function zipName(runId){ return 'GrayCo-Archived-' + s(runId).replace(/^A/, '') + '.zip'; }
function runIdOf(today, runs){ var id = 'A' + today, n = 2; while (runs && runs[id]) id = 'A' + today + '-' + (n++); return id; }

/* ── what goes in the ZIP besides the files ── */
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function csvCell(v){ v = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function recordsCsv(items){ var rows = [['list', 'kind', 'id', 'name', 'archived since', 'belongs to', 'file in the ZIP', 'record file', 'record SHA-256', 'file SHA-256']];
  arr(items).forEach(function(it){ rows.push([it.key, it.kind, it.id, it.name, it.day, it.parent, it.path || '', it.recPath, it.recSha || '', it.fileSha || '']); });
  return rows.map(function(r){ return r.map(csvCell).join(','); }).join('\r\n') + '\r\n'; }
function indexHtml(o){
  var items = arr(o.items), c = countsOf(items), rows = items.map(function(it){ return '<tr><td>' + esc((LIST_OF[it.key] || {}).label || it.key) + '</td><td>' + esc(it.name) + '</td><td>' + esc(it.day) + '</td><td>' +
    (it.path ? '<a href="' + esc(encodeURI(it.path)) + '">' + esc(it.path.split('/').pop()) + '</a>' : '—') + '</td><td><a href="' + esc(encodeURI(it.recPath)) + '">record</a></td></tr>'; }).join('');
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(o.name) + '</title>' +
    '<style>body{font:14px/1.45 Arial,sans-serif;margin:16px;color:#1f2937;background:#fff}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #e5e7eb;padding:6px;text-align:left;vertical-align:top}th{background:#f3f4f6}</style></head><body>' +
    '<h1>📦 ' + esc(o.name) + '</h1><p>Made ' + esc(o.builtAt) + (o.by ? ' by ' + esc(o.by) : '') + ' · ' + items.length + ' archived item(s), archived 90+ days · ' + c.files + ' file(s).</p>' +
    '<p>Every record is in <b>Records/</b> (one JSON each), all together in <b>records.json</b> and <b>records.csv</b>. To put something back: ⚙ Admin → 📦 Restore from archive file, then pick this ZIP or one file from it.</p>' +
    '<table><tr><th>List</th><th>Name</th><th>Archived since</th><th>File</th><th>Record</th></tr>' + rows + '</table></body></html>';
}
/* the stub left behind once an item is deleted (tiny: id, name, date, ZIP, hashes — plus where a lone file goes back) */
function stubOf(it, zip, at){ var o = { key: it.key, kind: it.kind, id: it.id, name: s(it.name).slice(0, 140), day: it.day, zip: zip, recSha: it.recSha, at: at };
  if (it.fileSha) { o.fileSha = it.fileSha; o.ref = it.ref; o.size = it.size || 0; o.type = it.type || ''; o.pid = it.pid || ''; o.file = s(it.path).split('/').pop(); }
  return o; }
/* a record brought back from a lone file (its record JSON was not given): just enough to show it on its job, archived */
function bareRecord(st, at){ var r = { id: st.id, name: st.file ? st.file.replace(/^[^ ]+ - /, '') : st.name, ref: st.ref, size: st.size || 0, type: st.type || '', archived: true, archivedAt: st.day, restoredAt: at, restoredFrom: st.zip };
  if (st.key === 'projectDocs') { r.pid = st.pid; r.docArchived = true; } else if (st.key === 'gc_photos') r.jobId = st.pid; return r; }
function backArchived(rec, at, zip){ var r = Object.assign({}, rec); if (!isArchived(r)) { r.archived = true; r.archivedAt = r.archivedAt || at; } r.restoredAt = at; r.restoredFrom = zip; return r; }

return { DAYS: DAYS, WINDOW: WINDOW, LISTS: LISTS, LIST_OF: LIST_OF, canon: canon, isArchived: isArchived, archivedOn: archivedOn, since: since, oldEnough: oldEnough,
  whyOut: whyOut, jobWhyOut: jobWhyOut, moneyOpen: moneyOpen, scope: scope, recOf: recOf, countsOf: countsOf, zipName: zipName, runIdOf: runIdOf,
  recordsCsv: recordsCsv, indexHtml: indexHtml, stubOf: stubOf, bareRecord: bareRecord, backArchived: backArchived, safe: safe, nameOf: nameOf };
});
