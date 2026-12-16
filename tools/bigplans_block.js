/* patch BIGPLANS (owner 12/1): BIG PLAN SETS on the job page — 📐 Plan sets (big files).
   "make sure I'm able to upload large plan sets 400 pages into CRM / this PlanBuilder somewhere to use; always store those after
   projects are ended in a separate file off the CRM and then deleted off the CRM; make a file when job is closed with all closing
   documents and plans …; jobs we lost delete from database if we upload plans and mark job as lost" + "If it's important information
   don't delete it … Use the recommended ways." + "once the plans are loaded into the estimate builder and I have a model then we can
   delete the plan sets from our CRM" (a verified MOVE to Google Drive).
     · ⬆ Upload a big plan set (300 MB – 2 GB): straight into the private bucket crm-plans in 6 MB pieces (/bigplans-core.js tusUpload);
       a progress bar; a dropped connection is picked up where it stopped, a closed tab too (pick the same file again — "⏸ … pick the
       same file to finish"); the file's MD5 is taken as it goes. When Supabase refuses the size: the owner's steps, plainly.
     · 📐 Open in PlanBuilder: a 6-hour signed address → planbuilder/?plan=… (pdf.js reads only the pages looked at).
     · Lost job: "🗑 Plans will be deleted <date> — job lost · Keep plans" (30 days; reopening or Keep plans cancels; the nightly run
       deletes — netlify/functions/gc-backup.js → _lib/bigplans.js sweep). ☐ Keep for records on each plan set.
     · 📦 Archive job (admins / the office; offered on the job when it is Closed / Completed): ONE streamed ZIP — closing documents,
       contract + change orders, invoices / payments summary PDF, lien waivers, permits / inspections, warranty, punch list, photos,
       notes / messages (CSV), the job record and the plan sets — uploaded to Google Drive "GrayCo Closed Jobs/<PO> <job>/" piece by
       piece (never the whole archive in memory), or, until Drive is connected, saved to this computer. The server checks Drive's
       md5Checksum + size (or the person re-selects the saved file) BEFORE the big plan files leave CRM storage; each leaves a stub
       "Archived to Google Drive · open · date · size". Everything else stays in the CRM.
     · 🧱 Model built (a PlanBuilder plan saved for the job after the plan set was opened there): "📦 Move plan set to Google Drive —
       model built" (admins / the office), never while the bid portal serves the job's plans for an open bid (the button says why);
       an admin may make it automatic N days after the model is built (default off).
     · 🕘 History: every upload, schedule, archive, move and delete (who, when, what, where) — kept forever (gc_kv gc_bigplans_log).
   PMs and everyone else see the status. Roles, never names. No blocking pop-ups. Nothing here contacts a customer.
   window._gcBigPlans = { paint(), load(pid), state, upload(files, pid), archive(pid, opts), _test } */
(function(W){
'use strict';
if (W._gcBigPlans) return;
var D = W.document, CORE = W.GCBigPlans;
if (!CORE) return;
var P = CORE.policy;
var SB = 'https://ieeonhpfahmwwecizdut.supabase.co';
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC BIGPLANS]', e && e.message || e); } catch (x) {} }
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status'); t.textContent = m;
  t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:1000080;background:#0f172a;color:#fff;padding:10px 16px;border-radius:10px;font:600 14px Inter,Arial,sans-serif;max-width:92vw'; D.body.appendChild(t); later(function(){ t.remove(); }, 4500); }
function day(iso){ var t = Date.parse(s(iso)); if (!isFinite(t)) return ''; return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function isOffice(){ try { return typeof W._gcIsOfficeFull === 'function' && !!W._gcIsOfficeFull(); } catch (e) { return false; } }
function canArchive(){ return isAdmin() || isOffice(); }   /* the server checks again (roles) */
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
function fn(body){
  return W.fetch('/.netlify/functions/bigplans', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'HTTP ' + r.status }; }); }, function(){ return { ok: false, error: 'Cannot reach the server — check the connection.' }; });
}
function proj(pid){ return arr(W._crm && W._crm.projects).filter(function(p){ return p && String(p.id) === String(pid); })[0] || null; }
function rid(){ return 'bp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/* ── state ── */
var S = { pid: '', data: {}, at: {}, ups: {}, limit: null, arc: {}, move: {}, open: { arc: false, hist: false }, busy: {} };
var UPKEY = 'gc_bp_up_v1';
var store = {
  all: function(){ try { return JSON.parse(localStorage.getItem(UPKEY) || '{}') || {}; } catch (e) { return {}; } },
  get: function(k){ return store.all()[k] || null; },
  set: function(k, v){ try { var a = store.all(); a[k] = Object.assign({}, a[k] || {}, v); localStorage.setItem(UPKEY, JSON.stringify(a)); } catch (e) {} },
  del: function(k){ try { var a = store.all(); delete a[k]; localStorage.setItem(UPKEY, JSON.stringify(a)); } catch (e) {} }
};
function unfinished(pid){ var a = store.all(), out = []; Object.keys(a).forEach(function(k){ var r = a[k]; if (r && s(r.pid) === s(pid) && !S.ups[r.id]) out.push(Object.assign({ fp: k }, r)); }); return out; }

function load(pid, force){
  pid = s(pid); if (!pid) return Promise.resolve(null);
  if (!force && S.at[pid] && Date.now() - S.at[pid] < 60000) return Promise.resolve(S.data[pid]);
  S.at[pid] = Date.now();
  return fn({ action: 'list', pid: pid }).then(function(r){
    if (!r || !r.ok) { S.data[pid] = Object.assign({}, S.data[pid] || {}, { err: (r && r.error) || 'Could not load the plan sets.' }); paint(true); return null; }
    S.data[pid] = r; paint(true);
    /* the job's status says Lost but its plans are not scheduled yet (or it was reopened) → the server fixes the schedule now */
    var need = arr(r.files).some(function(f){ var st = P.lostStep(f, r.status); return st.act === 'schedule' || st.act === 'cancel'; });
    if (need && !S.busy['lost' + pid]) { S.busy['lost' + pid] = 1; fn({ action: 'lost-sync', pid: pid }).then(function(){ S.busy['lost' + pid] = 0; S.at[pid] = 0; load(pid, true); }); }
    return r;
  });
}

/* ── ⬆ the big upload ── */
function upload(files, pid){
  pid = s(pid || S.pid); var job = proj(pid) || { id: pid };
  Array.prototype.forEach.call(files || [], function(file){
    var fp = CORE.fingerprint(file, pid), prev = store.get(fp);
    var id = prev && prev.id || rid(), path = prev && prev.objectName || CORE.objectName(pid, id, file.name);
    var u = S.ups[id] = { id: id, pid: pid, name: file.name, size: file.size, sent: 0, status: 'uploading', stop: false, resumed: false };
    store.set(fp, { id: id, pid: pid, name: file.name, size: file.size, objectName: path, at: Date.now() });
    paint(true);
    CORE.tusUpload({ fetch: function(a, b){ return W.fetch(a, b); }, endpoint: SB + '/storage/v1/upload/resumable', file: file, bucket: P.BUCKET, objectName: path,
      contentType: file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : 'application/octet-stream'), fp: fp,
      headers: function(){ return { Authorization: 'Bearer ' + token() }; },
      store: { get: function(k){ var r = store.get(k); return r && r.url ? r : null; }, set: function(k, v){ store.set(k, v); }, del: function(){ /* kept until the job knows the file */ } },
      onProgress: function(p){ u.sent = p.sent; u.resumed = p.resumed; bar(u); }, shouldStop: function(){ return u.stop; } })
    .then(function(res){
      u.status = 'saving'; bar(u);
      return fn({ action: 'register', pid: pid, id: id, name: file.name, size: file.size, type: file.type || 'application/pdf', path: path, md5: res.md5 }).then(function(r){
        if (!r.ok) throw Object.assign(new Error(r.error || 'The job did not take the plan set.'), { kind: 'register' });
        store.del(fp); delete S.ups[id]; S.at[pid] = 0; toast('📐 ' + file.name + ' is on the job (' + CORE.mb(file.size) + ')'); load(pid, true);
      });
    })
    .catch(function(e){
      u.status = e && e.kind === 'stopped' ? 'paused' : 'error'; u.err = s(e && e.message);
      if (e && e.kind === 'toobig') { S.limit = { name: file.name, size: file.size, at: Date.now() }; u.err = 'Supabase refused a file this big — see the steps above.'; }
      if (e && e.kind === 'exists') { store.del(fp); }
      paint(true);
    });
  });
}
function bar(u){
  var el = D.querySelector('#gc-bp-card [data-up="' + u.id + '"]'); if (!el) { paint(true); return; }
  var f = u.size ? u.sent / u.size : 0; el.querySelector('[data-upbar]').style.width = Math.round(f * 100) + '%';
  el.querySelector('[data-uptxt]').textContent = upText(u);
}
function upText(u){ var f = u.size ? u.sent / u.size : 0;
  return u.status === 'saving' ? 'Saving it on the job…' : u.status === 'paused' ? '⏸ Paused at ' + Math.round(f * 100) + '% — ▶ Resume goes on from there' : u.status === 'error' ? '⚠ ' + (u.err || 'Stopped') + ' — pick the same file again to go on from ' + Math.round(f * 100) + '%'
    : Math.round(f * 100) + '% · ' + CORE.mb(u.sent) + ' of ' + CORE.mb(u.size) + (u.resumed ? ' · resumed' : '') + ' · keep this page open (if the connection drops it goes on from where it stopped)'; }

/* ── open in PlanBuilder ── */
function openPB(f){
  if (f.state !== 'stored') { if (f.stub && f.stub.link) W.open('/planbuilder/?planDrive=' + encodeURIComponent(f.stub.link), '_blank', 'noopener'); return; }
  fn({ action: 'sign', id: f.id }).then(function(r){
    if (!r.ok) { toast(r.error || 'Could not open the plan set.'); return; }
    W.open('/planbuilder/?plan=' + encodeURIComponent(r.url) + '&bp=' + encodeURIComponent(f.id) + '&name=' + encodeURIComponent(f.name) + '&job=' + encodeURIComponent(f.pid), '_blank', 'noopener');
  });
}

/* ── the archive: what goes in it ── */
var CATS = [
  ['01 Contract & change orders', /contract|agreement|change\s*order|\bco[\s#-]*\d|proposal|signed|scope of work/i, 'Contract + change orders'],
  ['02 Invoices & payments', /invoice|payment|receipt|pay\s*app|draw|statement|retain/i, 'Invoices / payments'],
  ['03 Lien waivers', /lien|waiver|release/i, 'Lien waivers'],
  ['04 Permits & inspections', /permit|inspection|certificate of occupancy|\bc\.?o\.?\b|final insp/i, 'Permits / inspections'],
  ['05 Warranty', /warrant/i, 'Warranty'],
  ['06 Punch list & completion', /punch|completion|substantial|closeout|close-out|sign[\s-]*off|walkthrough|walk-through/i, 'Punch list / completion'],
  ['07 Photos', /photo|\.(jpe?g|png|heic|webp)$/i, 'Photos'],
  ['09 Plans & drawings', /plan|drawing|sheet|\.(dwg|dxf|ifc)$/i, 'Plans (small files)']
];
function catOf(name, cat, type){ var t = [cat, name].join(' '); for (var i = 0; i < CATS.length; i++) if (CATS[i][1].test(t)) return CATS[i][0]; if (/^image\//.test(s(type))) return '07 Photos'; return '10 Other documents'; }
function pidOf(x){ return s(x && (x.pid || x.projectId || x.jobId || x.project_id || x.job)); }
function money(n){ n = +n || 0; return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function docsFor(pid){
  var out = [], seen = {};
  function add(d, from){
    if (!d || d.deleted) return; var ref = s(d.ref || d.fileRef), data = s(d.data), url = s(d.url || d.link);
    var name = s(d.fileName || d.name || d.title) || 'document', key = (s(d.id) || name) + '|' + (ref || url || (data ? data.length + ':' + data.slice(-120) : ''));
    if (seen[key]) return; seen[key] = 1;
    out.push({ name: name, cat: s(d.cat || d.category || d.label || d.kind), type: s(d.type), ref: /^sb:/.test(ref) ? ref : /^sb:/.test(url) ? url : '', data: /^data:/.test(data) ? data : '', url: /^https?:\/\//.test(url) ? url : /^https?:\/\//.test(data) ? data : '', size: +d.size || 0, date: s(d.date || d.uploadedAt), from: from });
  }
  var p = proj(pid) || {};
  arr(p.files).forEach(function(f){ add(f, 'job files'); });
  arr(p.documents).forEach(function(f){ add(f, 'job documents'); });
  arr(W._crm && W._crm.projectDocs).forEach(function(d){ if (pidOf(d) === s(pid)) add(d, 'documents'); });
  return out;
}
function moneyOf(pid){
  var p = proj(pid) || {}, inv = [], pay = [], cos = [];
  function mine(x){ return x && pidOf(x) === s(pid); }
  arr(W._crm && W._crm.invoices).concat(arr(W._crm && W._crm.invs)).filter(mine).forEach(function(x){ inv.push(x); });
  arr(p.invoices).forEach(function(x){ inv.push(x); });
  arr(p.payments).concat(arr(W._crm && W._crm.projectPayments).filter(mine)).forEach(function(x){ pay.push(x); });
  arr(p.changeOrders).concat(arr(W._crm && W._crm.changeOrders).filter(mine)).forEach(function(x){ cos.push(x); });
  var seen = {}; function uniq(l){ return l.filter(function(x){ var k = s(x.id) || JSON.stringify(x).slice(0, 200); if (seen[k]) return false; seen[k] = 1; return true; }); }
  return { inv: uniq(inv), pay: uniq(pay), cos: uniq(cos) };
}
function notesOf(pid){
  var p = proj(pid) || {}, rows = [['kind', 'date', 'by', 'text']];
  Object.keys(p).forEach(function(k){
    if (!/note|message|activity|comment|log|history|timeline/i.test(k)) return;
    var v = p[k];
    if (typeof v === 'string' && v.trim()) rows.push([k, '', '', v]);
    arr(v).forEach(function(x){ if (!x) return; if (typeof x === 'string') rows.push([k, '', '', x]); else rows.push([k, s(x.date || x.at || x.createdAt || x.ts), s(x.by || x.author || x.user || x.from), s(x.text || x.note || x.body || x.message || x.msg || x.title || JSON.stringify(x))]); });
  });
  arr(W._crm && W._crm.punchlist).filter(function(x){ return pidOf(x) === s(pid); }).forEach(function(x){ rows.push(['punch list', s(x.date || x.createdAt), s(x.by || x.assignee), s(x.text || x.item || x.title) + (x.done ? ' (done)' : '')]); });
  return rows;
}
/* the plan of the archive: [{ path, size?, src() → Uint8Array | Blob | { chunks } , cat }] + the checklist */
function inventory(pid){
  var p = proj(pid) || { id: pid }, data = S.data[pid] || {}, items = [], have = {};
  var m = moneyOf(pid), docs = docsFor(pid), notes = notesOf(pid);
  CATS.forEach(function(c){ have[c[0]] = 0; }); have['08 Notes & messages'] = Math.max(0, notes.length - 1); have['10 Other documents'] = 0;
  var title = [s(p.po || p.autoPO), s(p.name)].filter(Boolean).join(' ') || 'Job';
  var lines = ['Job: ' + s(p.name), 'PO: ' + s(p.po || p.autoPO), 'Client: ' + s(p.client), 'Address: ' + s(p.address), 'Status: ' + s(p.status), 'PM: ' + s(p.pm), 'Contract: ' + money(p.contract || p.contractAmount),
    'Start: ' + s(p.startDate) + '   End: ' + s(p.endDate || p.completionDate), 'Archived: ' + new Date().toLocaleString('en-US') + ' by ' + s(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()), '',
    'The big plan sets in this archive leave the CRM only after this archive is verified. Everything else stays in the CRM.'];
  items.push({ path: '00 Job summary.pdf', src: function(){ return CORE.textPdf(title + ' — job summary', lines); } });
  items.push({ path: '00 Job record.json', src: function(){ return JSON.stringify(p, null, 2); } });
  var ml = ['INVOICES (' + m.inv.length + ')'];
  var invT = 0, payT = 0;
  m.inv.forEach(function(x){ var a = +(x.amount || x.total || x.amt || 0); invT += a; ml.push((s(x.number || x.invoiceNumber || x.num || x.id)) + '  ' + s(x.date || x.issued || x.createdAt).slice(0, 10) + '  ' + money(a) + '  ' + s(x.status)); });
  ml.push('Invoiced: ' + money(invT), '', 'PAYMENTS (' + m.pay.length + ')');
  m.pay.forEach(function(x){ var a = +(x.amount || x.amt || 0); payT += a; ml.push(s(x.date || x.at).slice(0, 10) + '  ' + money(a) + '  ' + s(x.method || x.type) + '  ' + s(x.ref || x.check || x.note)); });
  ml.push('Paid: ' + money(payT), 'Balance: ' + money(invT - payT), '', 'CHANGE ORDERS (' + m.cos.length + ')');
  m.cos.forEach(function(x){ ml.push(s(x.number || x.id) + '  ' + s(x.date || x.createdAt).slice(0, 10) + '  ' + money(x.amount || x.total) + '  ' + s(x.status) + '  ' + s(x.title || x.desc || x.description)); });
  items.push({ path: '02 Invoices & payments/Invoices and payments summary.pdf', src: function(){ return CORE.textPdf(title + ' — invoices & payments', ml); } });
  items.push({ path: '02 Invoices & payments/invoices.csv', src: function(){ return CORE.csv([['number', 'date', 'amount', 'status', 'due']].concat(m.inv.map(function(x){ return [x.number || x.invoiceNumber || x.id, x.date || x.createdAt, x.amount || x.total, x.status, x.due || x.dueDate]; }))); } });
  items.push({ path: '02 Invoices & payments/payments.csv', src: function(){ return CORE.csv([['date', 'amount', 'method', 'reference']].concat(m.pay.map(function(x){ return [x.date || x.at, x.amount || x.amt, x.method || x.type, x.ref || x.check || x.note]; }))); } });
  if (m.cos.length) items.push({ path: '01 Contract & change orders/change orders.csv', src: function(){ return CORE.csv([['number', 'date', 'amount', 'status', 'description']].concat(m.cos.map(function(x){ return [x.number || x.id, x.date || x.createdAt, x.amount || x.total, x.status, x.title || x.desc || x.description]; }))); } });
  have['02 Invoices & payments'] += m.inv.length + m.pay.length; have['01 Contract & change orders'] += m.cos.length;
  items.push({ path: '08 Notes & messages/notes and messages.csv', src: function(){ return CORE.csv(notes); } });
  var links = [['name', 'link', 'where it was']];
  docs.forEach(function(d){
    var folder = catOf(d.name, d.cat, d.type);
    if (d.url && !d.ref && !d.data) { links.push([d.name, d.url, d.from]); have[folder] = (have[folder] || 0) + 1; return; }
    have[folder] = (have[folder] || 0) + 1;
    items.push({ path: folder + '/' + CORE.safeName(d.name, 140), size: d.size, src: function(){
      if (d.ref && typeof W._gcFileBlob === 'function') return W._gcFileBlob(d.ref);
      if (d.data) return W.fetch(d.data).then(function(r){ return r.blob(); });
      return null; } });
  });
  if (links.length > 1) items.push({ path: '10 Other documents/links.csv', src: function(){ return CORE.csv(links); } });
  var big = arr(data.files).filter(function(f){ return f.kind !== 'archive' && f.state === 'stored'; });
  big.forEach(function(f){ items.push({ path: '09 Plans & drawings/' + CORE.safeName(f.name, 140), size: f.size, big: f, src: function(){ return streamOf(f); } }); });
  have['09 Plans & drawings'] = (have['09 Plans & drawings'] || 0) + big.length;
  return { items: items, have: have, big: big, removable: big.filter(function(f){ return P.removable(f); }), keep: big.filter(function(f){ return f.keep; }) };
}
/* a stored plan set read 8 MB at a time (range requests on a signed address) — never the whole file in memory */
function streamOf(f){
  return fn({ action: 'sign', id: f.id }).then(function(r){
    if (!r.ok) throw new Error(r.error || 'could not open ' + f.name);
    var CH = 8 * 1048576;
    return { size: f.size, chunks: (async function* (){
      for (var at = 0; at < f.size; at += CH) {
        var end = Math.min(f.size, at + CH) - 1, tries = 0, b = null;
        while (!b) {
          try { var x = await W.fetch(r.url, { headers: { Range: 'bytes=' + at + '-' + end } }); if (x.status !== 206 && !(x.status === 200 && at === 0 && end === f.size - 1)) throw new Error('HTTP ' + x.status); b = new Uint8Array(await x.arrayBuffer()); }
          catch (e) { if (++tries > 4) throw new Error(f.name + ': ' + (e && e.message || e)); await new Promise(function(z){ later(z, 1000 * tries); }); }
        }
        yield b;
      }
    })() };
  });
}

/* ── build + send the archive ── */
function driveSink(url, onp){
  var total = 0;
  var ch = CORE.chunker(8 * 1048576, async function(piece, start, last){
    var tries = 0;
    for (;;) {
      var head = piece.length ? 'bytes ' + start + '-' + (start + piece.length - 1) + '/' + (last ? start + piece.length : '*') : 'bytes */' + start;
      try {
        var r = await W.fetch(url, { method: 'PUT', headers: { 'Content-Range': head }, body: piece });
        if (r.status === 308 && !last) { onp(start + piece.length); return; }
        if (last && (r.status === 200 || r.status === 201)) { ch.file = await r.json().catch(function(){ return {}; }); onp(start + piece.length); return; }
        throw new Error('Google Drive answered ' + r.status);
      } catch (e) { if (++tries > 5) throw e; await new Promise(function(z){ later(z, 1500 * tries); }); }
    }
  });
  return ch;
}
function archive(pid, opt){
  opt = opt || {}; pid = s(pid);
  var A = S.arc[pid] = { stage: 'start', sent: 0, msg: 'Starting…' }; paint(true);
  var inv = inventory(pid), p = proj(pid) || {}, name = CORE.safeName([s(p.po || p.autoPO), s(p.name)].filter(Boolean).join(' ') || 'Job', 100) + ' — closed-job archive ' + new Date().toISOString().slice(0, 10) + '.zip';
  return fn({ action: 'archive-start', pid: pid, name: name, files: inv.removable.map(function(f){ return f.id; }), where: opt.where }).then(async function(st){
    if (!st.ok) throw new Error(st.error || 'The archive could not start.');
    A.id = st.archiveId; A.where = st.where; A.folderUrl = st.folderUrl; A.name = st.name;
    var H = CORE.md5(), size = 0, missing = [];
    var setp = function(n){ A.sent = n; A.msg = 'Sending ' + CORE.mb(n) + '…'; progress(pid); };
    var sink, finish, parts = null, writable = null;
    if (st.where === 'drive') { var ds = driveSink(st.uploadUrl, setp); sink = function(u){ H.update(u); size += u.length; return ds.feed(u); }; finish = async function(){ await ds.end(); return ds.file; }; }
    else {
      if (opt.picker !== false && typeof W.showSaveFilePicker === 'function') { try { var h = await W.showSaveFilePicker({ suggestedName: st.name, types: [{ description: 'ZIP archive', accept: { 'application/zip': ['.zip'] } }] }); writable = await h.createWritable(); } catch (e) { writable = null; } }
      if (!writable) parts = [];
      sink = async function(u){ H.update(u); size += u.length; if (writable) await writable.write(u); else parts.push(u); setp(size); };
      finish = async function(){ if (writable) { await writable.close(); return null; } var b = new Blob(parts, { type: 'application/zip' }); parts = null; var a = D.createElement('a'); a.href = URL.createObjectURL(b); a.download = st.name; a.setAttribute('data-gc-keep', '1'); D.body.appendChild(a); a.click(); later(function(){ a.remove(); }, 4000); A.blobUrl = a.href; return null; };
    }
    A.stage = 'building'; A.msg = 'Building the archive…'; progress(pid);
    var Z = CORE.zipWriter(sink);
    for (var i = 0; i < inv.items.length; i++) {
      var it = inv.items[i]; A.msg = 'Adding ' + it.path.split('/').pop() + '…'; progress(pid);
      var src = null; try { src = await it.src(); } catch (e) { if (it.big) throw e; missing.push(it.path + ' — ' + (e && e.message || e)); continue; }
      if (src == null) { missing.push(it.path + ' — not reachable from this computer'); continue; }
      await Z.add(it.path, src, { size: it.size });
    }
    if (missing.length) await Z.add('MISSING — files that could not be added.txt', 'These files are on the job in the CRM but could not be read into the archive (they stay in the CRM):\r\n' + missing.join('\r\n'));
    var zz = await Z.finish();
    var file = await finish();
    A.md5 = H.hex(); A.size = size; A.entries = zz.entries; A.missing = missing;
    if (st.where === 'drive') {
      A.stage = 'verifying'; A.msg = 'Checking the copy in Google Drive…'; progress(pid);
      var v = await fn({ action: 'archive-verify', archiveId: st.archiveId, driveFileId: s(file && file.id), md5: A.md5, size: size });
      if (!v.ok) throw new Error(v.error || 'Not verified — nothing was deleted.');
      A.stage = 'done'; A.link = v.link; A.removed = arr(v.removed).length; A.kept = arr(v.kept).length;
      A.msg = '✅ Verified in Google Drive (' + CORE.mb(size) + ', fingerprint matches). ' + (A.removed ? A.removed + ' big plan file' + (A.removed === 1 ? '' : 's') + ' left the CRM (stubs on the job). ' : '') + 'Everything else stays in the CRM.';
    } else {
      var b2 = await fn({ action: 'archive-built', archiveId: st.archiveId, md5: A.md5, size: size });
      if (!b2.ok) throw new Error(b2.error || 'Could not record the archive.');
      A.stage = 'saved'; A.msg = '💾 ' + st.name + ' (' + CORE.mb(size) + ') was saved to this computer. Pick the saved file below to check it — nothing is deleted from the CRM until it matches.';
    }
    S.at[pid] = 0; load(pid, true); paint(true);
    return A;
  }).catch(function(e){ A.stage = 'error'; A.msg = '⚠ ' + (e && e.message || e) + ' — nothing was deleted from the CRM.'; paint(true); return A; });
}
function hashFile(file, onp){
  var H = CORE.md5(), at = 0, CH = 8 * 1048576;
  return (async function(){ while (at < file.size) { var e = Math.min(file.size, at + CH); H.update(new Uint8Array(await file.slice(at, e).arrayBuffer())); at = e; if (onp) onp(at / file.size); } return { md5: H.hex(), size: file.size }; })();
}
function checkSaved(pid, file){
  var A = S.arc[pid] || {}; A.stage = 'verifying'; A.msg = 'Checking ' + file.name + '…'; paint(true);
  return hashFile(file, function(f){ A.msg = 'Checking ' + file.name + '… ' + Math.round(f * 100) + '%'; progress(pid); }).then(function(h){
    return fn({ action: 'archive-verify', archiveId: A.id, md5: h.md5, size: h.size });
  }).then(function(v){
    if (!v.ok) { A.stage = 'saved'; A.msg = '⚠ ' + (v.error || 'Not verified') + ' Pick the archive you saved (' + s(A.name) + ').'; }
    else { A.stage = 'done'; A.removed = arr(v.removed).length; A.msg = '✅ Your saved copy matches. ' + (A.removed ? A.removed + ' big plan file' + (A.removed === 1 ? '' : 's') + ' left the CRM (stubs on the job). ' : '') + 'Everything else stays in the CRM.'; }
    S.at[pid] = 0; load(pid, true); paint(true);
  });
}
/* 🧱 model built → move one plan set */
function move(f){
  var M = S.move[f.id] = { msg: 'Starting…' }; paint(true);
  return fn({ action: 'move', id: f.id }).then(function(r){
    if (!r.ok) { M.msg = '⚠ ' + (r.error || 'Could not move it.'); paint(true); return; }
    if (r.where === 'drive') { M.msg = '☁ Moving to Google Drive (GrayCo Plans) — the CRM copy is removed once Drive\'s copy is verified. This page can be closed.'; S.at[f.pid] = 0; later(function(){ load(f.pid, true); }, 4000); }
    else { M.download = r.url; M.msg = 'Google Drive is not connected: save the plan set (⬇ below), then pick the saved file to check it. Nothing is deleted until it matches.'; }
    paint(true);
  });
}
function moveCheck(f, file){
  var M = S.move[f.id] = S.move[f.id] || {}; M.msg = 'Checking ' + file.name + '…'; paint(true);
  return hashFile(file).then(function(h){ return fn({ action: 'move-verify', id: f.id, md5: h.md5, size: h.size }); }).then(function(v){
    M.msg = v.ok ? '✅ Your saved copy matches — the plan set left the CRM (a stub stays on the job).' : '⚠ ' + (v.error || 'Not verified');
    if (v.ok) M.download = ''; S.at[f.pid] = 0; load(f.pid, true); paint(true);
  });
}

/* ── the card on the job page ── */
function btn(attr, label, kind, extra){ var c = kind === 'pri' ? 'background:#3B2E8C;color:#fff;border:1px solid #3B2E8C' : kind === 'ok' ? 'background:#16a34a;color:#fff;border:1px solid #15803d' : kind === 'warn' ? 'background:#fff7ed;color:#9a3412;border:1px solid #fdba74' : 'background:#fff;color:#334155;border:1px solid #d6dbe3';
  return '<button type="button" ' + attr + ' style="' + c + ';border-radius:8px;padding:6px 11px;font:700 12px Inter,Arial,sans-serif;cursor:pointer' + (extra || '') + '">' + label + '</button>'; }
function stubHtml(f){
  var st = f.stub || {}, sz = CORE.mb(st.size || f.size), d = day(st.at);
  if (st.where === 'drive') return '📁 ' + (f.state === 'moved' ? 'Plans in Google Drive' : 'Archived to Google Drive') + ' · <a href="' + esc(st.link) + '" target="_blank" rel="noopener">open</a> · ' + esc(d) + ' · ' + esc(sz);
  if (st.where === 'download') return '💾 Saved off the CRM (download' + (st.savedBy ? ', checked by ' + esc(st.savedBy) : '') + ')' + (st.archiveName ? ' · ' + esc(st.archiveName) : '') + ' · ' + esc(d) + ' · ' + esc(sz);
  if (st.where === 'deleted') return '🗑 Deleted — ' + esc(st.why || 'job lost') + ' · ' + esc(d) + ' · ' + esc(sz);
  return esc(f.state);
}
function limitHtml(){
  if (!S.limit) return '';
  return '<div data-bp-limit style="background:#fef2f2;border:1px solid #fca5a5;color:#7f1d1d;border-radius:10px;padding:10px 12px;margin:8px 0;font-size:13px">'
    + '<b>⚠ Supabase refused ' + esc(S.limit.name) + ' (' + CORE.mb(S.limit.size) + ') — the file store\'s size limit is too low.</b>'
    + '<ol style="margin:6px 0 0 18px;padding:0"><li>Supabase dashboard → <b>Storage → Settings</b> → <b>Upload file size limit</b> → <b>5 GB</b> → Save (the Pro plan allows it; the Free plan stops at 50 MB).</li>'
    + '<li>Supabase → SQL Editor → paste <b>docs/bigplans.sql</b> → Run (the crm-plans bucket, 5 GB a file — every line says OK).</li>'
    + '<li>Pick the same file again here — it starts.</li></ol><div style="margin-top:4px">' + (isAdmin() ? 'This is an owner step.' : 'Ask an admin / the owner to do this.') + '</div></div>';
}
function render(pid){
  var d = S.data[pid] || {}, files = arr(d.files), plans = files.filter(function(f){ return f.kind !== 'archive'; }), arcs = files.filter(function(f){ return f.kind === 'archive'; });
  var stored = plans.filter(function(f){ return f.state === 'stored' || f.state === 'moving'; }), gone = plans.filter(function(f){ return f.state !== 'stored' && f.state !== 'moving'; });
  var bytes = stored.reduce(function(a, f){ return a + (+f.size || 0); }, 0), can = canArchive(), ups = Object.keys(S.ups).map(function(k){ return S.ups[k]; }).filter(function(u){ return u.pid === pid; });
  var A = S.arc[pid], verified = arcs.filter(function(a){ return a.state === 'verified'; }).pop();
  /* patch BPBTNS (owner 12/1): ⬆ Upload plan set / 📦 Archive job live in the job's top button row (topRow()); no explanation line;
     the card is only content and is hidden when there is none (render returns '') */
  var head = '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><b style="flex:1 1 200px">📐 Plan sets (big files)' + (stored.length ? ' · ' + stored.length + ' in the CRM · ' + CORE.mb(bytes) : '') + '</b></div>', h = '';
  if (d.err) h += '<div style="color:#b91c1c;font-size:12px;margin-top:4px">' + esc(d.err) + '</div>';
  h += limitHtml();
  /* closed → the offer (admins / the office) */
  if (d.closed && can && !verified && !A) h += '<div data-bp-closed style="background:#ecfdf5;border:1px solid #86efac;color:#14532d;border-radius:10px;padding:8px 12px;margin:8px 0;font-size:13px;display:flex;flex-wrap:wrap;gap:8px;align-items:center"><span style="flex:1 1 240px">✅ This job is <b>' + esc(d.status) + '</b>. Archive it: the closing documents and plans go into one file in Google Drive; the big plan files then leave the CRM. Records, documents, photos, notes and money stay.</span>' + btn('data-bp-arcopen', '📦 Archive job', 'ok') + '</div>';
  if (d.closed && !can && !verified) h += '<div style="color:#64748b;font-size:12px;margin:6px 0">This job is ' + esc(d.status) + ' — an admin or the office archives it.</div>';
  if (verified) h += '<div style="font-size:12px;color:#14532d;margin:6px 0">📦 Archived · ' + (verified.where === 'drive' ? '<a href="' + esc(verified.link) + '" target="_blank" rel="noopener">open in Google Drive</a>' : 'saved to a computer (checked by ' + esc(verified.verifiedBy) + ')') + ' · ' + esc(day(verified.verifiedAt)) + ' · ' + esc(CORE.mb(verified.size)) + '</div>';
  /* lost */
  var lostF = stored.filter(function(f){ return f.lostDeleteAt; });
  if (lostF.length) { var at = lostF.map(function(f){ return f.lostDeleteAt; }).sort()[0];
    h += '<div data-bp-lost style="background:#fff7ed;border:1px solid #fdba74;color:#7c2d12;border-radius:10px;padding:8px 12px;margin:8px 0;font-size:13px;display:flex;flex-wrap:wrap;gap:8px;align-items:center"><span style="flex:1 1 240px">🗑 <b>Plans will be deleted ' + esc(day(at)) + '</b> — job lost (' + lostF.length + ' plan set' + (lostF.length === 1 ? '' : 's') + ', ' + CORE.mb(lostF.reduce(function(a, f){ return a + f.size; }, 0)) + '). The job, notes, bids, e-mails and documents stay. Reopening the job cancels it.</span>' + btn('data-bp-keepall', 'Keep plans', 'warn') + '</div>'; }
  /* uploads in progress / unfinished */
  ups.forEach(function(u){ var f = u.size ? u.sent / u.size : 0;
    h += '<div data-up="' + esc(u.id) + '" style="border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin:8px 0"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="flex:1 1 180px;overflow-wrap:anywhere">⬆ ' + esc(u.name) + '</b>'
      + (u.status === 'uploading' ? btn('data-bp-pause="' + esc(u.id) + '"', '⏸ Pause', '') : '') + '</div>'
      + '<div style="background:#e2e8f0;border-radius:6px;height:10px;overflow:hidden;margin-top:6px"><div data-upbar style="height:10px;width:' + Math.round(f * 100) + '%;background:' + (u.status === 'error' ? '#f97316' : '#22c55e') + '"></div></div>'
      + '<div data-uptxt style="font-size:12px;color:#475569;margin-top:4px">' + esc(upText(u)) + '</div></div>'; });
  unfinished(pid).forEach(function(r){ h += '<div data-unf style="font-size:12px;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:6px 10px;margin:6px 0">⏸ ' + esc(r.name) + ' (' + CORE.mb(r.size) + ') did not finish — pick the same file with ⬆ Upload plan set (top of the job) to go on from where it stopped.</div>'; });
  /* the plan sets */
  if (plans.length) h += '<div style="margin-top:8px;display:flex;flex-direction:column;gap:6px">' + plans.map(function(f){
    var inCrm = f.state === 'stored' || f.state === 'moving', mv = S.move[f.id];
    var r = '<div data-bpf="' + esc(f.id) + '" style="border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;font-size:13px"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><span style="flex:1 1 220px;min-width:0;overflow-wrap:anywhere"><b>📐 ' + esc(f.name) + '</b> <span style="color:#64748b">' + esc(CORE.mb(f.size)) + ' · ' + esc(day(f.uploadedAt)) + (f.by ? ' · ' + esc(f.by) : '') + '</span></span>';
    if (inCrm) r += btn('data-bp-pb="' + esc(f.id) + '"', '📐 Open in PlanBuilder', '') + '<label style="font-size:12px;color:#334155;display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-bp-keep="' + esc(f.id) + '"' + (f.keep ? ' checked' : '') + (f.keep && !can ? ' disabled' : '') + '> Keep for records</label>';
    else r += (f.stub && f.stub.link ? btn('data-bp-pb="' + esc(f.id) + '"', '📐 Open in PlanBuilder', '') : '');
    r += '</div>';
    if (!inCrm) r += '<div data-bp-stub style="font-size:12px;color:#334155;margin-top:4px">' + stubHtml(f) + '</div>';
    if (f.state === 'moving') r += '<div style="font-size:12px;color:#1e40af;margin-top:4px">☁ Moving to Google Drive — the CRM copy is removed once Drive\'s copy is verified.</div>';
    if (f.state === 'stored' && f.model) {
      var guard = d.bid && d.bid.open ? 'The bid portal is serving these plans to subs for an open bid (' + s(d.bid.title) + (d.bid.due ? ', due ' + s(d.bid.due) : '') + '). They can move once bidding closes.' : d.bid && d.bid.unknown ? 'The bid portal could not be checked just now.' : f.keep ? 'Kept for records — it stays in the CRM.' : '';
      r += '<div data-bp-model style="font-size:12px;margin-top:6px;display:flex;flex-wrap:wrap;gap:8px;align-items:center"><span style="flex:1 1 220px;color:#334155">🧱 Model built in PlanBuilder' + (f.model.name ? ' (' + esc(f.model.name) + ')' : '') + ' · ' + esc(day(f.model.at)) + '</span>';
      if (can) r += btn('data-bp-move="' + esc(f.id) + '"' + (guard ? ' disabled title="' + esc(guard) + '"' : ''), d.drive && d.drive.configured ? '📦 Move plan set to Google Drive — model built' : '⬇ Save plan set off the CRM — model built', guard ? '' : 'ok', guard ? ';opacity:.55;cursor:not-allowed' : '');
      else r += '<span style="color:#64748b">An admin or the office can move it to Google Drive.</span>';
      r += '</div>' + (guard && can ? '<div data-bp-guard style="font-size:12px;color:#92400e">' + esc(guard) + '</div>' : '');
    }
    if (mv) r += '<div data-bp-movemsg style="font-size:12px;color:#334155;margin-top:4px">' + esc(mv.msg) + (mv.download ? ' <a href="' + esc(mv.download) + '" download>⬇ Save the plan set</a> <label style="color:#3B2E8C;cursor:pointer;font-weight:700">· Pick the saved file<input type="file" data-bp-movecheck="' + esc(f.id) + '" style="display:none"></label>' : '') + '</div>';
    if (f.lastMoveError && f.state === 'stored') r += '<div style="font-size:12px;color:#b91c1c;margin-top:4px">Last move did not finish: ' + esc(f.lastMoveError) + ' (nothing was deleted)</div>';
    return r + '</div>'; }).join('') + '</div>';
  /* the archive panel */
  if (can && (S.open.arc || A)) h += arcHtml(pid, d, A);
  /* settings (admins, only with plan sets on the job) + history */
  if (isAdmin() && plans.length) { var dd = +(d.settings && d.settings.autoMoveDays) || 0;
    h += '<div style="font-size:12px;color:#475569;margin-top:8px">Move plan sets to Google Drive automatically <select data-bp-auto>' + [0, 7, 14, 30, 60, 90].map(function(n){ return '<option value="' + n + '"' + (n === dd ? ' selected' : '') + '>' + (n ? n + ' days after the model is built' : 'never (off)') + '</option>'; }).join('') + '</select></div>'; }
  var lg = arr(d.log);
  if (lg.length) h += '<details data-bp-hist' + (S.open.hist ? ' open' : '') + ' style="margin-top:8px;font-size:12px"><summary style="cursor:pointer;color:#475569">🕘 History (' + lg.length + ')</summary><div style="max-height:220px;overflow:auto">' + lg.slice().reverse().map(function(x){
    return '<div style="border-top:1px solid #f1f5f9;padding:3px 0">' + esc(new Date(x.at).toLocaleString('en-US')) + ' · <b>' + esc(x.act) + '</b> · ' + esc(x.who) + (x.name ? ' · ' + esc(x.name) : '') + (x.size ? ' · ' + esc(CORE.mb(x.size)) : '') + (x.where ? ' · ' + esc(x.where) : '') + (x.why ? ' — ' + esc(x.why) : '') + '</div>'; }).join('') + '</div></details>';
  return h ? head + h : '';
}
function arcHtml(pid, d, A){
  var inv = inventory(pid), p = proj(pid) || {}, rm = inv.removable, rmB = rm.reduce(function(a, f){ return a + f.size; }, 0);
  var rows = [['01 Contract & change orders', 'Contract + change orders'], ['02 Invoices & payments', 'Invoices / payments (summary PDF + CSV)'], ['03 Lien waivers', 'Lien waivers'], ['04 Permits & inspections', 'Permits / inspections'],
    ['05 Warranty', 'Warranty'], ['06 Punch list & completion', 'Punch list / completion certificate'], ['07 Photos', 'Photos'], ['08 Notes & messages', 'Notes / messages (CSV)'], ['09 Plans & drawings', 'Plan sets & drawings'], ['10 Other documents', 'Other documents']];
  var dest = d.drive && d.drive.configured ? 'Google Drive › GrayCo Closed Jobs › ' + esc(CORE.safeName([s(p.po || p.autoPO), s(p.name)].filter(Boolean).join(' '), 100)) : 'Google Drive is not connected yet — the archive is saved to this computer. Nothing is deleted until you pick the saved file and it matches.';
  var h = '<div data-bp-arc style="border:2px solid #c9c3ea;background:#faf9fe;border-radius:12px;padding:10px 12px;margin-top:10px;font-size:13px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="flex:1">📦 Archive this job</b>' + btn('data-bp-arcclose', '✕', '', ';padding:3px 8px') + '</div>'
    + '<div style="color:#475569;margin:4px 0 6px">One ZIP file with everything below → <b>' + dest + '</b></div>'
    + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:2px 12px">' + rows.map(function(r){ var n = inv.have[r[0]] || 0; return '<div data-arcrow="' + esc(r[0]) + '">' + (n ? '✓' : '—') + ' ' + esc(r[1]) + ' <span style="color:#64748b">(' + n + ')</span></div>'; }).join('') + '</div>'
    + '<div style="margin:6px 0;color:#334155">Also: the job summary PDF and the full job record. ' + (rm.length ? 'After the archive is <b>verified</b>, <b>' + rm.length + ' big plan file' + (rm.length === 1 ? '' : 's') + ' (' + CORE.mb(rmB) + ')</b> ' + (rm.length === 1 ? 'leaves' : 'leave') + ' the CRM, each with a stub and the link.' : 'No big plan files to remove — this only makes the archive.') + (inv.keep.length ? ' ' + inv.keep.length + ' kept for records stay.' : '') + ' Records, documents, photos, notes and money stay in the CRM.</div>';
  if (!A || A.stage === 'error') h += (A ? '<div data-bp-arcmsg style="color:#b91c1c;margin:4px 0">' + esc(A.msg) + '</div>' : '') + btn('data-bp-arcgo', '📦 Build the archive' + (d.drive && d.drive.configured ? ' and send it to Google Drive' : ' (download)'), 'pri');
  else {
    var pct = A.stage === 'done' ? 100 : 0;
    h += '<div data-bp-arcmsg style="margin:4px 0">' + esc(A.msg) + (A.link ? ' <a href="' + esc(A.link) + '" target="_blank" rel="noopener">Open in Google Drive</a>' : '') + '</div>'
      + (A.stage === 'building' || A.stage === 'start' ? '<div style="color:#64748b;font-size:12px" data-bp-arcbytes>' + esc(CORE.mb(A.sent)) + ' sent</div>' : '')
      + (A.stage === 'saved' ? '<label style="display:inline-block;background:#3B2E8C;color:#fff;border-radius:8px;padding:6px 11px;font:700 12px Inter,Arial,sans-serif;cursor:pointer">✔ I saved it — pick the saved file to check it<input type="file" data-bp-arccheck accept=".zip,application/zip" style="display:none"></label>' + (A.blobUrl ? ' <a href="' + esc(A.blobUrl) + '" download="' + esc(A.name) + '">⬇ Save again</a>' : '') : '');
    void pct;
  }
  return h + '</div>';
}
function progress(pid){ var el = D.querySelector('#gc-bp-card [data-bp-arcmsg]'), A = S.arc[pid]; if (el && A) el.textContent = A.msg; var b = D.querySelector('#gc-bp-card [data-bp-arcbytes]'); if (b && A) b.textContent = CORE.mb(A.sent) + ' sent'; if (!el) paint(true); }

function jobPage(){ return [].some.call(D.querySelectorAll('main button'), function(b){ return /^\s*←\s*All Projects\s*$/.test(b.textContent || ''); }); }
function anchor(){
  var strip = [].slice.call(D.querySelectorAll('main button, #root button')).filter(function(x){ return /^Files & Docs \(/.test(s(x.textContent)); })[0];
  if (strip && strip.parentElement && strip.parentElement.parentNode) return { before: strip.parentElement };
  var row = D.getElementById('_gcCCLinkRow'); if (row && row.parentNode && !row.parentNode.classList.contains('gc-toprow') /* patch JOBHEAD */) return { after: row };
  var h1 = D.querySelector('main h1') || D.querySelector('h1'); return h1 && h1.parentNode ? { after: h1 } : null;
}
var SIG = '';
function paint(force){
  try {
    var op = W._gcOpenProject, pid = op && op.id ? String(op.id) : '', el = D.getElementById('gc-bp-card');
    if (!pid || !jobPage()) { if (el) el.remove(); topRow(''); S.pid = ''; return; }
    if (pid !== S.pid) { S.pid = pid; S.open.arc = false; load(pid); }
    var p = proj(pid), d = S.data[pid];
    if (d && p && s(p.status) !== s(d.status) && !S.busy['st' + pid]) { S.busy['st' + pid] = 1; later(function(){ S.busy['st' + pid] = 0; S.at[pid] = 0; load(pid, true); }, 1500); }   /* the status changed here (Lost / reopened / Closed) */
    topRow(pid);
    var a = anchor(); if (!a) return;
    if (!el) { el = D.createElement('div'); el.id = 'gc-bp-card'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('data-pid', pid);
      el.style.cssText = 'margin:8px 0;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;font:13px Inter,-apple-system,Arial,sans-serif;color:#0f172a;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere'; }
    /* JOBTOP3: this desk card goes into Job tools (#gc-job-widgets), never between the summary strip and the tab bar */
    var back = null; Array.prototype.forEach.call(D.querySelectorAll('main button'), function(b){ if (!back && /^\s*←\s*All Projects\s*$/.test(b.textContent || '')) back = b; }); var jbox = back && typeof W._gcJobBox === 'function' ? W._gcJobBox(back) : null;
    var placed = jbox ? el.parentNode === jbox : a.before ? el.nextElementSibling === a.before : el.previousElementSibling === a.after;
    if (!placed) { if (jbox) jbox.appendChild(el); else if (a.before) a.before.parentNode.insertBefore(el, a.before); else a.after.parentNode.insertBefore(el, a.after.nextSibling); }
    var html = render(pid), sig = pid + '|' + html.length + '|' + html.slice(0, 60) + html.slice(-200) + JSON.stringify(Object.keys(S.ups));
    if (!force && el.__sig === sig && el.getAttribute('data-pid') === pid) return;
    if (force || el.__html !== html) { el.innerHTML = html; el.__html = html; wire(el, pid); }
    el.style.display = html ? '' : 'none';
    el.__sig = sig; el.setAttribute('data-pid', pid);
  } catch (e) { warn(e); }
}
function openArc(){ S.open.arc = true; paint(true); var x = D.querySelector('#gc-bp-card [data-bp-arc]'); if (x && x.scrollIntoView) x.scrollIntoView({ block: 'nearest' }); }
/* ── patch BPBTNS: the job's top button row (📄 Generate Proposal · 📝 Word Doc · 📢 Put on bid portal · ✏️ Edit Project) gets
   ⬆ Upload plan set and 📦 Archive job (admins / the office) after ✏️ Edit Project, and every button there — and ✉️ E-mail next to the PO — one size:
   36 px high, 13 px bold, 8 px corners, centered (each keeps its own colors and what it does); on a phone the row wraps under the title. ── */
var TOPCSS = '.gc-jobhead .gc-toprow{display:flex!important;flex-wrap:wrap!important;gap:6px!important;align-items:center!important;justify-content:flex-end!important;margin-top:4px}'
  + '.gc-jobhead .gc-toprow>button,.gc-jobhead .gc-toprow>label,.gc-jobhead .gc-toprow>a,.gc-jobhead ._gcJobMailBtn{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:5px;box-sizing:border-box!important;height:36px!important;min-height:36px!important;max-height:36px!important;padding:0 12px!important;margin:0!important;font:700 13px/1.1 Inter,-apple-system,system-ui,Arial,sans-serif!important;border-radius:8px!important;white-space:nowrap!important;vertical-align:middle!important;align-self:center!important;cursor:pointer;text-decoration:none}'
  + '.gc-jobhead ._gcJobMailBtn{margin:6px 0!important}'
  + '.gc-jobhead .gc-bp-topbtn{background:#fff;color:#0b1a2e;border:1px solid #d5dbe5}.gc-jobhead .gc-bp-topbtn:hover{background:#f8fafc}.gc-jobhead .gc-bp-topbtn:focus-within{outline:2px solid #2563eb;outline-offset:1px}'
  + '@media (max-width:700px){.gc-jobhead{flex-wrap:wrap!important;gap:8px!important}.gc-jobhead>.gc-toprow-col{flex:1 1 100%!important;text-align:left!important}.gc-jobhead .gc-toprow{justify-content:flex-start!important}}';
W._gcBpTopRowPaint = function(){ try { var op = W._gcOpenProject; topRow(op && op.id ? String(op.id) : ''); } catch (e) {} };   /* patch JOBTOP2: JOBTOP's dress() runs it when the header first appears */
function topRow(pid){
  var up = D.getElementById('gc-bp-up'), ar = D.getElementById('gc-bp-arcbtn'), ed = null, main = pid && D.querySelector('main');
  if (main) { var bs = main.getElementsByTagName('button'); for (var i = 0; i < bs.length && i < 160; i++) if (/^\s*(✏️\s*)?Edit Project\s*$/.test(bs[i].textContent || '')) { ed = bs[i]; break; } }
  if (!ed || !ed.parentElement) { if (up) up.remove(); if (ar) ar.remove(); return; }
  if (!D.getElementById('gc-bp-topcss')) { var st = D.createElement('style'); st.id = 'gc-bp-topcss'; st.textContent = TOPCSS; (D.head || D.documentElement).appendChild(st); }
  var row = ed.parentElement, col = row.parentElement, hd = col && col.parentElement;
  if (!row.classList.contains('gc-toprow')) row.classList.add('gc-toprow');
  if (col && hd && col !== main && hd !== main) { if (!col.classList.contains('gc-toprow-col')) col.classList.add('gc-toprow-col'); if (!hd.classList.contains('gc-jobhead')) hd.classList.add('gc-jobhead'); }
  if (!up) { up = D.createElement('label'); up.id = 'gc-bp-up'; up.className = 'gc-bp-topbtn'; up.setAttribute('data-gc-keep', '1'); up.title = 'Big plan sets (300 MB – 2 GB) — smaller files go in 📎 Files';
    up.innerHTML = '⬆ Upload plan set<input type="file" data-bp-pick multiple accept=".pdf,.dwg,.dxf,.dwf,.zip,.tif,.tiff,.ifc,.rvt,.skp,.glb,.gltf,.obj,application/pdf" style="display:none">';
    var inp = up.querySelector('input'); inp.onchange = function(){ var fs = [].slice.call(inp.files || []); inp.value = ''; if (fs.length && up.__pid) upload(fs, up.__pid); }; }
  up.__pid = pid;
  if (canArchive()) { if (!ar) { ar = D.createElement('button'); ar.type = 'button'; ar.id = 'gc-bp-arcbtn'; ar.className = 'gc-bp-topbtn'; ar.setAttribute('data-gc-keep', '1'); ar.setAttribute('data-bp-arcopen', ''); ar.textContent = '📦 Archive job'; ar.onclick = function(){ openArc(); }; } }
  else if (ar) { ar.remove(); ar = null; }
  /* after ✏️ Edit Project — 📢 Put on bid portal (patch BPHEAD) keeps its place just before it, so the two never trade places */
  if (W._gcTopSlots) W._gcTopSlots(ed, up, ar);   /* patch WONPOST: one placer, fixed order (it was a tug of war with 📢 Bid items) */
  else { if (up.parentNode !== row || ed.nextSibling !== up) row.insertBefore(up, ed.nextSibling);
  if (ar && (ar.parentNode !== row || up.nextSibling !== ar)) row.insertBefore(ar, up.nextSibling); }
}
function fileById(pid, id){ return arr((S.data[pid] || {}).files).filter(function(f){ return f.id === id; })[0]; }
function wire(el, pid){
  var q = function(sel, f){ [].forEach.call(el.querySelectorAll(sel), f); };
  q('[data-bp-pick]', function(i){ i.onchange = function(){ var fs = [].slice.call(i.files || []); i.value = ''; if (fs.length) upload(fs, pid); }; });
  q('[data-bp-pause]', function(b){ b.onclick = function(){ var u = S.ups[b.getAttribute('data-bp-pause')]; if (u) u.stop = true; }; });
  q('[data-bp-pb]', function(b){ b.onclick = function(){ var f = fileById(pid, b.getAttribute('data-bp-pb')); if (f) openPB(f); }; });
  q('[data-bp-keep]', function(c){ c.onchange = function(){ var id = c.getAttribute('data-bp-keep'); fn({ action: 'keep', id: id, keep: c.checked }).then(function(r){ if (!r.ok) toast(r.error || 'Could not change it.'); else toast(c.checked ? '📌 Kept for records — it stays in the CRM' : 'No longer kept for records'); S.at[pid] = 0; load(pid, true); }); }; });
  q('[data-bp-keepall]', function(b){ b.onclick = function(){ var l = arr((S.data[pid] || {}).files).filter(function(f){ return f.lostDeleteAt && f.state === 'stored'; }); b.disabled = true;
    Promise.all(l.map(function(f){ return fn({ action: 'keep', id: f.id, keep: true }); })).then(function(){ toast('📌 Plans kept — they will not be deleted'); S.at[pid] = 0; load(pid, true); }); }; });
  q('[data-bp-arcopen]', function(b){ b.onclick = function(){ openArc(); }; });
  q('[data-bp-arcclose]', function(b){ b.onclick = function(){ S.open.arc = false; var A = S.arc[pid]; if (A && (A.stage === 'done' || A.stage === 'error')) delete S.arc[pid]; paint(true); }; });
  q('[data-bp-arcgo]', function(b){ b.onclick = function(){ b.disabled = true; archive(pid); }; });
  q('[data-bp-arccheck]', function(i){ i.onchange = function(){ var f = i.files && i.files[0]; i.value = ''; if (f) checkSaved(pid, f); }; });
  q('[data-bp-move]', function(b){ b.onclick = function(){ if (b.disabled) return; var f = fileById(pid, b.getAttribute('data-bp-move')); if (f) { b.disabled = true; move(f); } }; });
  q('[data-bp-movecheck]', function(i){ i.onchange = function(){ var f = fileById(pid, i.getAttribute('data-bp-movecheck')), x = i.files && i.files[0]; i.value = ''; if (f && x) moveCheck(f, x); }; });
  q('[data-bp-auto]', function(sel){ sel.onchange = function(){ fn({ action: 'settings', autoMoveDays: +sel.value }).then(function(r){ toast(r.ok ? (r.autoMoveDays ? '☁ Plan sets move ' + r.autoMoveDays + ' days after the model is built' : 'Automatic move off') : (r.error || 'Not saved')); S.at[pid] = 0; load(pid, true); }); }; });
  q('[data-bp-hist]', function(dt){ dt.ontoggle = function(){ S.open.hist = dt.open; }; });
}
SI.call(W, function(){ try { if (!D.hidden) paint(false); } catch (e) {} }, 1500);   /* the page only — the server is asked when a job opens or changes */
W.addEventListener('visibilitychange', function(){ if (!D.hidden && S.pid) { S.at[S.pid] = 0; load(S.pid, true); } });
W._gcBigPlans = { paint: paint, load: load, state: S, upload: upload, archive: archive, checkSaved: checkSaved, move: move, _test: { inventory: inventory, store: store, render: render } };
})(window);
