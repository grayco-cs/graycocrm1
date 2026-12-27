/* patch FILEDL — every job file row opens / downloads, whatever shape its record has (owner 12/14: a contract PDF in a job's
   Docs → Contracts showed in the list, but its 📥 download icon made the browser say "Couldn't download - No file"; the same job's
   money strip said CONTRACT $0.00 / "No signed contract on file" although the contract PDF was right there).

   Root cause: the job Docs folder row (and the Files & Docs grid) built the download link from `record.data` only. Records written
   since the file store came in keep the file in `ref` ("sb:crm-files/<sha256>.<ext>") and have no `data` at all (ZIP import, the
   field app, the portals, estimate uploads …), and some older ones use url / fileUrl / dataUrl / path / a Supabase signed URL that has
   since expired. With no `data` the link pointed at "undefined" → the server answered 404 → "No file".

   Now (window._gcFileDl):
   · resolve(rec) finds the file in any field shape: sb: refs, a bare "<sha256>.<ext>" / "crm-files/…" path, a Supabase storage URL
     (public / signed / authenticated — turned back into the ref, so an expired signed link still works), a data: URL, an http(s) link,
     inline html, and a nested { file: {…} }. A blob: URL from an old session or an empty data: URL counts as "no file".
   · Clicking the file name opens it in the in-page viewer (_gcViewer: ‹ Back · ⬇️ Download · 📤 Share). 📥 / ⬇ Download fetches the
     bytes fresh each time (no cached link that can go stale) and saves them under the file's own name; the temporary link lives 60 s.
   · A file that is truly not in the company file storage (or a record with no file) shows "File missing — upload again" on its row
     (with an ⬆ Upload again button for Docs rows) instead of a broken download, and the job shows a staff count:
     "⚠ N files on this job are missing". Each stored file is looked up once per session, only while that job is open (no timer
     reaches the cloud; the 1.5 s paint is local only).
   · A job with no contract amount and a contract file (Contracts folder or a contract-like name, PDF / Word) offers
     "📄 Read contract amount from <file>" (admin, office, PM / APM — by role). It reuses the contract reader (_gcCAmt.read); a person
     checks the amount and presses Save — nothing is saved by itself, and an unclear paper shows blanks, never a guess.
   Console: _gcFileDl.state(), .resolve(rec), .check(rec) */
(function(W, D){
'use strict';
if (W._gcFileDl) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
var REF_RE = /^sb:([a-z0-9][a-z0-9_-]{1,62})\/([0-9a-f]{64})\.([a-z0-9]{1,8})$/;
var PATH_RE = /^(?:\/?(?:storage\/v1\/object\/(?:public|sign|authenticated)\/)?([a-z0-9][a-z0-9_-]{1,62})\/)?([0-9a-f]{64}\.[a-z0-9]{1,8})(?:\?.*)?$/i;
var SBURL_RE = /^https?:\/\/[^\/]+\/storage\/v1\/object\/(?:public|sign|authenticated)\/([a-z0-9][a-z0-9_-]{1,62})\/([0-9a-f]{64}\.[a-z0-9]{1,8})(?:[?#].*)?$/i;
var FIELDS = ['ref', 'fileRef', 'storageRef', 'sbRef', 'data', 'dataUrl', 'dataURL', 'fileData', 'url', 'fileUrl', 'downloadUrl', 'signedUrl', 'publicUrl', 'src', 'href', 'path', 'storage_path', 'storagePath', 'filePath', 'key'];
var MIME = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', txt: 'text/plain', csv: 'text/csv', html: 'text/html' };

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function later(f, ms){ return ST.call(W, f, ms || 0); }
function warn(e){ try { console.warn('[GC file download]', e && e.message || e); } catch (x) {} }
function money(v){ return '$' + (Math.round((+v || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function toast(m){
  try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {}
  try { var t = D.createElement('div'); t.className = 'gcfdl-toast'; t.textContent = m; t.setAttribute('role', 'status');
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483600;background:#1f2937;color:#fff;padding:10px 16px;border-radius:10px;font:14px/1.4 Inter,Arial,sans-serif;max-width:calc(100vw - 32px)';
    D.body.appendChild(t); later(function(){ t.remove(); }, 4500); } catch (e) {}
}

/* ── where is this record's file? ── */
function nameOf(d){ return s(d && (d.name || d.fileName || d.filename || d.title)) || 'file'; }
function extOf(n){ var m = /\.([a-z0-9]{1,8})$/i.exec(s(n)); return m ? m[1].toLowerCase() : ''; }
function asRef(v){
  v = s(v); if (!v) return '';
  if (REF_RE.test(v)) return v;
  var m = SBURL_RE.exec(v); if (m) return 'sb:' + m[1].toLowerCase() + '/' + m[2].toLowerCase();   /* a public / signed (maybe expired) storage link */
  if (/^[a-z]+:/i.test(v)) return '';
  m = PATH_RE.exec(v); if (m) return 'sb:' + low(m[1] || 'crm-files') + '/' + m[2].toLowerCase();
  return '';
}
function dataOk(v){ var i = v.indexOf(','); return i > 4 && v.length - i - 1 > 0; }
/* → { kind: 'ref' | 'data' | 'url' | 'html' | 'none', value, field, why } */
function resolve(d, depth){
  if (!d || typeof d !== 'object') return { kind: 'none', why: 'no record' };
  var i, f, v, r, bad = '';
  for (i = 0; i < FIELDS.length; i++) { f = FIELDS[i]; r = asRef(d[f]); if (r) return { kind: 'ref', value: r, field: f }; }
  for (i = 0; i < FIELDS.length; i++) { f = FIELDS[i]; v = s(d[f]); if (/^data:/i.test(v)) { if (dataOk(v)) return { kind: 'data', value: v, field: f }; bad = bad || 'an empty data link'; } }
  for (i = 0; i < FIELDS.length; i++) { f = FIELDS[i]; v = s(d[f]); if (/^https?:\/\//i.test(v)) return { kind: 'url', value: v, field: f }; if (/^blob:/i.test(v)) bad = bad || 'a link from an old session'; }
  if (s(d.link) && /^https?:\/\//i.test(s(d.link))) return { kind: 'url', value: s(d.link), field: 'link' };
  if (s(d.html)) return { kind: 'html', value: String(d.html), field: 'html' };
  if (typeof d.text === 'string' && s(d.text) && /^(txt|html?|)$/.test(extOf(nameOf(d)))) return { kind: 'html', value: '<pre style="white-space:pre-wrap;font:14px/1.5 monospace">' + esc(d.text) + '</pre>', field: 'text' };
  if ((depth || 0) < 2) { var sub = d.file || d.attachment || d.doc; if (sub && typeof sub === 'object') { r = resolve(sub, (depth || 0) + 1); if (r.kind !== 'none') { r.field = 'file.' + r.field; return r; } } }
  return { kind: 'none', why: bad || 'no file saved with this record' };
}

/* ── is it really there? (once per file per session; only while its job is open) ── */
var CHK = new Map(), CHKQ = [], CHKN = 0, STATS = { checks: 0, missing: 0, downloads: 0, opens: 0, fails: 0 };
function sbUrl(){ var u = s(W.__GC_FILEDL_SB__); if (!u) { try { u = s(localStorage.getItem('grayco_sb_url')); } catch (e) {} } return (u || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function keyOf(d){ var r = resolve(d); return r.kind === 'ref' ? r.value : (s(d && d.id) ? 'id:' + s(d.id) : ''); }
function qarDay(){ try { var o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).forEach(function(p){ o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; } catch (e) { return new Date().toISOString().slice(0, 10); } }
function qarOf(d){ try { var Q = W.GCQArchive; if (!Q || !d || !d.qArchive) return null; var t = qarDay(); return Q.stubState(d, t) === 'removed' ? { note: Q.stubLabel(d, t), qar: true } : null; } catch (e) { return null; } }   /* patch QARCHIVE: the file is in the quarter's ZIP on the company computer */
function archOf(d){ return (d && d.fileArchive && typeof d.fileArchive === 'object' && !d.fileArchive.kept ? d.fileArchive : null) || qarOf(d); }   /* patch JOBARCHIVE: in Google Drive (jobarchive-ui.js); a portal paper (kept) still opens */
function archMsg(d){ var a = archOf(d); if (a && a.qar) return a.note + ' — an Admin can put it back (Restore file on the job, or ⚙ Admin → 🗄 Quarterly archive).'; return (s(a && a.note) || 'Archived') + ' — ' + nameOf(d) + ' is in the job\u2019s Google Drive folder (♻ Restore on the job puts it back).'; }
function stateOf(d){ if (archOf(d)) return 'archived'; var r = resolve(d); if (r.kind === 'none') return 'missing'; if (r.kind !== 'ref') return 'ok'; return CHK.get(r.value) || 'unknown'; }
function isMissing(d){ return stateOf(d) === 'missing'; }
function setState(ref, st){ var was = CHK.get(ref); CHK.set(ref, st); if (st === 'missing' && was !== 'missing') STATS.missing++; SIG = ''; }
function lookup(ref){
  var m = REF_RE.exec(ref), hash = m[2], path = m[2] + '.' + m[3];
  STATS.checks++;
  return Promise.resolve(W.fetch(sbUrl() + '/storage/v1/object/list/' + m[1], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: '', search: hash, limit: 3, offset: 0 }) }))
    .then(function(r){ return r && r.ok ? r.json() : null; }, function(){ return null; })
    .then(function(a){
      if (!Array.isArray(a)) return 'unknown';   /* offline / not signed in: say nothing */
      if (a.some(function(o){ return o && o.name === path; })) return 'ok';
      /* not in the store: still waiting on this computer's upload queue? (_gcFileBlob looks there first) */
      if (typeof W._gcFileBlob !== 'function') return 'missing';
      return Promise.resolve(W._gcFileBlob(ref)).then(function(){ return 'ok'; }, function(e){ return e && e.kind === 'offline' ? 'unknown' : 'missing'; });
    });
}
function pump(){
  while (CHKN < 2 && CHKQ.length) {
    var ref = CHKQ.shift(); CHKN++;
    lookup(ref).then(function(st){ return st; }, function(){ return 'unknown'; }).then((function(r){ return function(st){ CHKN--; setState(r, st); pump(); }; })(ref));
  }
}
function check(d){
  var r = resolve(d);
  if (r.kind === 'none') return Promise.resolve('missing');
  if (r.kind !== 'ref') return Promise.resolve('ok');
  var st = CHK.get(r.value);
  if (st && st !== 'queued') return Promise.resolve(st);
  if (!st) { CHK.set(r.value, 'queued'); CHKQ.push(r.value); pump(); }
  return new Promise(function(res){ var n = 0; (function wait(){ var x = CHK.get(r.value); if (x !== 'queued' || n++ > 200) return res(x === 'queued' ? 'unknown' : x); later(wait, 100); })(); });
}

/* ── the bytes, fresh every time ── */
function b64Blob(du, type){
  var m = /^data:([^;,]*)(;base64)?,([\s\S]*)$/.exec(du); if (!m) throw new Error('not a data link');
  var raw = m[2] ? atob(m[3].replace(/\s+/g, '')) : decodeURIComponent(m[3]), b = new Uint8Array(raw.length);
  for (var i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i);
  return new Blob([b], { type: m[1] || type || 'application/octet-stream' });
}
function blobOf(d){
  var r = resolve(d), type = s(d && d.type) || MIME[extOf(nameOf(d))] || '';
  if (r.kind === 'ref') {
    if (typeof W._gcFileBlob !== 'function') return Promise.reject(Object.assign(new Error('the file store is not on this page'), { kind: 'offline' }));
    return Promise.resolve(W._gcFileBlob(r.value)).then(function(b){ setState(r.value, 'ok'); return b; }, function(e){ if (e && e.kind === 'missing') setState(r.value, 'missing'); throw e; });
  }
  if (r.kind === 'data') { try { return Promise.resolve(b64Blob(r.value, type)); } catch (e) { return Promise.reject(e); } }
  if (r.kind === 'html') return Promise.resolve(new Blob([r.value], { type: 'text/html' }));
  return Promise.reject(Object.assign(new Error(r.why || 'no file'), { kind: 'missing' }));
}
function safeName(n, type){
  n = s(n) || 'file'; n = n.replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim() || 'file';
  if (!extOf(n)) { var k = Object.keys(MIME).filter(function(x){ return MIME[x] === type; })[0]; if (k) n += '.' + k; }
  return n.slice(0, 180);
}
function saveBlob(b, name){
  var u = URL.createObjectURL(b), a = D.createElement('a');
  a.href = u; a.download = safeName(name, b.type); a.rel = 'noopener'; a.style.display = 'none'; a.setAttribute('data-gcfdl-save', '1');
  (D.body || D.documentElement).appendChild(a);
  HTMLAnchorElement.prototype.click.call(a);
  later(function(){ try { a.remove(); } catch (e) {} }, 2000);
  later(function(){ try { URL.revokeObjectURL(u); } catch (e) {} }, 60000);   /* long after the browser has the bytes */
  return a;
}
function missingMsg(d){ return 'File missing — upload again (' + nameOf(d) + ' is not in the company file storage).'; }
function download(d){
  if (archOf(d)) { toast(archMsg(d)); return Promise.resolve(false); }
  var r = resolve(d);
  if (r.kind === 'url') { STATS.downloads++; try { W.open(r.value, '_blank', 'noopener'); } catch (e) {} return Promise.resolve(true); }
  if (r.kind === 'none' || isMissing(d)) { toast(missingMsg(d)); SIG = ''; paint(); return Promise.resolve(false); }
  STATS.downloads++;
  return blobOf(d).then(function(b){ saveBlob(b, nameOf(d)); return true; }, function(e){
    STATS.fails++;
    if (e && e.kind === 'missing') { toast(missingMsg(d)); SIG = ''; paint(); }
    else toast('Could not get ' + nameOf(d) + ' right now (' + s(e && e.message || 'offline') + '). Try again when online.');
    return false;
  });
}
function open(d){
  if (archOf(d)) { toast(archMsg(d)); return false; }
  var r = resolve(d);
  if (r.kind === 'none' || isMissing(d)) { toast(missingMsg(d)); SIG = ''; paint(); return false; }
  if (r.kind === 'url') { STATS.opens++; try { W.open(r.value, '_blank', 'noopener'); } catch (e) {} return true; }
  STATS.opens++;
  var V = W._gcViewer;
  if (!V || typeof V.open !== 'function') { download(d); return true; }
  var o = { name: nameOf(d), type: s(d.type) };
  if (r.kind === 'ref') { o.ref = r.value; check(d).then(function(){ SIG = ''; paint(); }); }
  else if (r.kind === 'data') o.data = r.value;
  else o.html = r.value;
  V.open(o);
  return true;
}

/* ── who ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return u && e && low(u.email) === e; })[0] || null; }
function role(){ var r = ''; try { if (W._gcRP && typeof W._gcRP.role === 'function') r = s(W._gcRP.role()); } catch (e) {} if (!r) { var u = meU() || crm().currentUser || crm().user; r = s(u && u.role); } return r; }
function myName(){ var u = meU() || crm().currentUser; if (u && s(u.name)) return s(u.name); try { return s(localStorage.getItem('grayco_user')) || myEmail(); } catch (e) { return myEmail(); } }
function isAdmin(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} var u = meU(); return /^admin/i.test(role()) || !!(u && low(u.payType) === 'owner'); }
function moneyRole(){ return isAdmin() || /office|project manager|\bpm\b|\bapm\b|assistant\s*(pm|project)/i.test(role()); }
function isSubOrCustomer(){ return /\bsub|customer|client|portal/i.test(role()); }

/* ── the job ── */
function docsAll(){ var a = W._gcProjectDocs; return Array.isArray(a) && a.length ? a : arr(crm().projectDocs); }
function docPid(d){ return s(d && (d.pid != null && d.pid !== '' ? d.pid : (d.projectId || d.jobId))); }
function live(d){ return d && d.deleted !== true && d._deleted !== true && d.docArchived !== true && d.archived !== true; }
function jobDocs(pid){ pid = s(pid); return docsAll().filter(function(d){ return live(d) && docPid(d) === pid; }); }
function proj(pid){ pid = s(pid); return arr(crm().projects).filter(function(p){ return p && s(p.id) === pid; })[0] || null; }
function openJob(){ var j = W._gcOpenProject; return j && j.id ? (proj(j.id) || j) : null; }
function subtab(){ try { return sessionStorage.getItem('grayco_subtab') || ''; } catch (e) { return ''; } }
function curContract(p){ return num(p && (p.contract != null && p.contract !== '' ? p.contract : p.contractAmount)); }
function docById(id){ id = s(id); var d = docsAll().filter(function(x){ return x && s(x.id) === id; })[0]; if (d) return d; var j = openJob(); return arr(j && j.files).filter(function(x){ return x && s(x.id) === id; })[0] || null; }
var CT_NOT = /\bsub ?contract|\bsub(contractor)? ?agreement|change ?order|\bco[ _-]?\d|invoice|\blien\b|waiver|insurance|\bcoi\b|\bw ?9\b|payroll|pay ?app|vendor|supplier/i;
function contractFiles(pid){
  return jobDocs(pid).filter(function(d){
    var n = nameOf(d), cat = low(d.cat || d.category);
    if (!/^(pdf|docx)$/.test(extOf(n) || extOf(resolve(d).value))) return false;
    if (/\bsub/.test(cat) || CT_NOT.test(n)) return false;
    return cat === 'contracts' || /contract|agreement/i.test(n);
  }).sort(function(a, b){
    var ac = low(a.cat) === 'contracts' ? 1 : 0, bc = low(b.cat) === 'contracts' ? 1 : 0; if (ac !== bc) return bc - ac;
    return s(b.uploadedAt || b.uploaded).localeCompare(s(a.uploadedAt || a.uploaded));
  });
}

/* ── the contract amount (a person confirms) ── */
var CT_SKIP = {};
function textOf(d, b){
  var x = extOf(nameOf(d)) || extOf(resolve(d).value);
  return b.arrayBuffer().then(function(ab){
    var u8 = new Uint8Array(ab);
    if (x === 'pdf' && typeof W._gcPdfText === 'function') return W._gcPdfText(u8);
    if (x === 'docx' && typeof W._gcDocxText === 'function') return W._gcDocxText(u8);
    return '';
  }).then(s);
}
function readerOf(text){
  var C = W._gcCAmt;
  if (C && typeof C.read === 'function') { try { return C.read(text) || { unsure: true, why: 'the reader found nothing' }; } catch (e) { return { unsure: true, why: 'the reader stopped: ' + s(e && e.message) }; } }
  return { unsure: true, why: 'the contract reader is not on this page' };
}
function closeModal(){ var m = D.getElementById('gcfdl-modal'); if (m) m.remove(); }
function readContract(pid, docId){
  var d = docById(docId), p = proj(pid) || openJob(); if (!d || !p) return Promise.resolve(null);
  if (!moneyRole()) { toast('Only an admin, the office or a PM can set the contract amount.'); return Promise.resolve(null); }
  closeModal(); css();
  var m = D.createElement('div'); m.id = 'gcfdl-modal'; m.setAttribute('data-gc-keep', '1'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = '<div class="box"><h3>📄 Contract amount from ' + esc(nameOf(d)) + '</h3><div class="body" data-gcfdl-body><p>Reading the file…</p></div></div>';
  D.body.appendChild(m);
  m.addEventListener('click', function(e){ if (e.target === m) closeModal(); });
  var body = m.querySelector('[data-gcfdl-body]');
  return blobOf(d).then(function(b){ return textOf(d, b); }).then(function(text){
    var rd = text ? readerOf(text) : { unsure: true, why: 'no words could be read from the file (a scan?)' };
    var amt = !rd.unsure && num(rd.amount) > 0 ? Math.round(num(rd.amount) * 100) / 100 : 0;
    var cands = arr(rd.cands).map(num).filter(function(v){ return v > 0; });
    body.innerHTML = (amt ? '<p>The file says <b>' + money(amt) + '</b>' + (rd.label ? ' <span class="mut">(“' + esc(rd.label) + '”)</span>' : '') + '. Check it against the paper before saving.</p>'
        : '<p>The amount is not clear: <b>' + esc(rd.why || 'no labelled total') + '</b>. Open the file and type the contract amount.</p>') +
      (cands.length ? '<p class="mut">Amounts found in the file (tap one to fill it in): ' + cands.map(function(v){ return '<button type="button" class="gcfdl-chip" data-gcfdl-cand="' + v + '">' + money(v) + '</button>'; }).join(' ') + '</p>' : '') +
      '<label class="lbl">Contract amount<input type="text" inputmode="decimal" data-gcfdl-amt placeholder="enter value" value="' + (amt ? amt.toFixed(2) : '') + '"></label>' +
      '<div class="acts"><button type="button" class="gcfdl-b" data-gcfdl-view>👁 Open the file</button><span style="flex:1"></span><button type="button" class="gcfdl-b" data-gcfdl-cancel>Cancel</button><button type="button" class="gcfdl-b pri" data-gcfdl-save>Save contract amount</button></div>' +
      '<div class="mut" data-gcfdl-msg></div>';
    wireModal(m, p, d, amt, rd);
    return rd;
  }, function(e){
    var miss = e && e.kind === 'missing';
    body.innerHTML = '<p>' + (miss ? esc(missingMsg(d)) : 'Could not read the file right now (' + esc(s(e && e.message) || 'offline') + ').') + '</p><div class="acts"><span style="flex:1"></span><button type="button" class="gcfdl-b" data-gcfdl-cancel>Close</button></div>';
    m.querySelector('[data-gcfdl-cancel]').onclick = closeModal; SIG = ''; paint();
    return null;
  });
}
function wireModal(m, p, d, amt, rd){
  var inp = m.querySelector('[data-gcfdl-amt]'), msg = m.querySelector('[data-gcfdl-msg]');
  m.querySelector('[data-gcfdl-cancel]').onclick = closeModal;
  m.querySelector('[data-gcfdl-view]').onclick = function(){ closeModal(); open(d); };
  Array.prototype.forEach.call(m.querySelectorAll('[data-gcfdl-cand]'), function(b){ b.onclick = function(){ inp.value = (+b.getAttribute('data-gcfdl-cand')).toFixed(2); inp.focus(); }; });
  var save = m.querySelector('[data-gcfdl-save]');
  save.onclick = function(){
    var v = Math.round(num(inp.value) * 100) / 100;
    if (!(v > 0)) { msg.textContent = 'Type the contract amount from the paper first.'; inp.focus(); return; }
    save.disabled = true; msg.textContent = 'Saving…';
    saveContract(p, d, v, amt, rd).then(function(ok){
      if (!ok) { save.disabled = false; msg.textContent = 'Could not save — open the job again and retry.'; return; }
      closeModal(); toast('✅ Contract set to ' + money(v) + ' (from ' + nameOf(d) + ')'); SIG = ''; paint();
    });
  };
}
function saveContract(p, d, v, read, rd){
  var C = W._gcCAmt, at = new Date().toISOString(), by = myName();
  var go = C && C.camt2 && typeof C.camt2.enter === 'function'
    ? Promise.resolve(C.camt2.enter(String(p.id), s(d.id), v))   /* the reader's own "typed" path: logged on the job (contractLog) with ↩ Undo */
    : (typeof W._gcxPatchJob === 'function' ? Promise.resolve(W._gcxPatchJob(String(p.id), { contract: v, contractTypedAt: at }, 'Contract ' + money(v) + ' confirmed from ' + nameOf(d))) : Promise.resolve(false));
  return go.then(function(ok){
    if (!ok || typeof W._gcxPatchJob !== 'function') return !!ok;
    /* where it came from (shown by the contract tiles): the file, what the reader saw, who confirmed */
    return Promise.resolve(W._gcxPatchJob(String(p.id), { contractFrom: { file: nameOf(d), docId: s(d.id), amount: v, read: read || null, label: s(rd && rd.label), confirmedBy: by, at: at, via: 'filedl-confirm' } }, 'contract source: ' + nameOf(d)))
      .then(function(){ return true; }, function(){ return true; });
  }, function(e){ warn(e); return false; });
}

/* ── ⬆ Upload again (a Docs row whose file is missing) ── */
function reupload(docId){
  var d = docById(docId); if (!d) return;
  if (typeof W._gcStoreFile !== 'function' || typeof W._setProjectDocs !== 'function') { toast('Uploading is not ready yet — reload the CRM and try again.'); return; }
  var inp = D.createElement('input'); inp.type = 'file'; inp.style.display = 'none';
  inp.onchange = function(){
    var f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
    toast('Uploading ' + f.name + '…');
    Promise.resolve(W._gcStoreFile(f, { kind: 'doc', pid: docPid(d), name: f.name })).then(function(meta){
      if (!meta || !meta.ref) throw new Error('the file store did not answer');
      var at = new Date().toISOString(), by = myName();
      W._setProjectDocs(function(prev){ return arr(prev).map(function(x){
        if (!x || s(x.id) !== s(d.id)) return x;
        var n = Object.assign({}, x, { ref: meta.ref, data: meta.ref, type: meta.type || f.type || x.type, size: meta.size || f.size, hash: meta.hash || '', reuploadedAt: at, reuploadedBy: by, updatedAt: at, savedAt: at });
        if (extOf(f.name) && extOf(f.name) !== extOf(x.name)) n.name = f.name;
        ['url', 'fileUrl', 'dataUrl', 'dataURL', 'fileData', 'path', 'storage_path', 'storagePath', 'signedUrl'].forEach(function(k){ if (k in n) n[k] = ''; });
        return n; }); });
      CHK.set(meta.ref, 'ok'); SIG = ''; later(paint, 300);
      toast('✅ ' + f.name + ' is back on ' + nameOf(d));
    }).catch(function(e){ toast('Could not upload ' + f.name + ' (' + s(e && e.message) + ').'); });
  };
  D.body.appendChild(inp); inp.click();
}

/* ── the page ── */
function css(){
  if (D.getElementById('gcfdl-css')) return;
  var st = D.createElement('style'); st.id = 'gcfdl-css';
  st.textContent = '.gcfdl-miss{display:inline-flex;align-items:center;gap:6px;margin-left:8px;padding:1px 8px;border-radius:999px;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-size:11px;font-weight:700;white-space:nowrap}' +
    '.gcfdl-miss button{border:1px solid #b91c1c;background:#fff;color:#b91c1c;border-radius:6px;padding:0 6px;font:700 11px inherit;cursor:pointer;min-height:20px}' +
    '[data-gcfdl-off]{opacity:.35;cursor:not-allowed!important}' +
    '.gcfdl-arc{display:inline-flex;align-items:center;margin-left:8px;padding:1px 8px;border-radius:999px;background:#f5f3ff;border:1px solid #ddd6fe;color:#5b21b6;font-size:11px;font-weight:700;white-space:nowrap}' +
    '#gcfdl-bar{display:flex;flex-direction:column;gap:6px;margin:8px 0;font:13px/1.45 Inter,-apple-system,Segoe UI,Arial,sans-serif}' +
    '#gcfdl-bar .row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;border-radius:10px;padding:8px 12px}' +
    '#gcfdl-bar .miss{background:#fef2f2;border:1px solid #fecaca;color:#7f1d1d}#gcfdl-bar .ct{background:#fffbeb;border:1px solid #fcd34d;color:#78350f}' +
    '#gcfdl-bar .row span{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}' +
    '.gcfdl-b{min-height:36px;border:1px solid #d6dbe3;background:#fff;color:#1f2937;border-radius:8px;padding:6px 12px;font:600 13px Inter,Arial,sans-serif;cursor:pointer}' +
    '.gcfdl-b.pri{background:#b45309;border-color:#b45309;color:#fff}.gcfdl-b:disabled{opacity:.6;cursor:default}' +
    '.gcfdl-chip{border:1px solid #d6dbe3;background:#f8fafc;border-radius:999px;padding:2px 9px;font:600 12px Inter,Arial,sans-serif;cursor:pointer;margin:2px 0}' +
    '#gcfdl-modal{position:fixed;inset:0;z-index:2147483300;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;padding:60px 16px;box-sizing:border-box;overflow:auto}' +
    '#gcfdl-modal .box{background:#fff;color:#14202e;border-radius:14px;width:min(520px,100%);padding:18px;box-sizing:border-box;box-shadow:0 20px 60px rgba(0,0,0,.3);font:14px/1.5 Inter,-apple-system,Arial,sans-serif}' +
    '#gcfdl-modal h3{margin:0 0 8px;font-size:16px;overflow-wrap:anywhere}#gcfdl-modal .mut{color:#64748b;font-size:12.5px}' +
    '#gcfdl-modal .lbl{display:block;font-weight:700;margin:10px 0}#gcfdl-modal input{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px 10px;border:1px solid #cbd5e1;border-radius:8px;font:16px Inter,Arial,sans-serif}' +
    '#gcfdl-modal .acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}';
  D.head.appendChild(st);
}
function rowOf(el){ var r = el; for (var i = 0; i < 3 && r && r.parentElement; i++) { r = r.parentElement; if (r.querySelector && r.querySelector('button[title="Download"],button[data-gcfdl-off]')) return r; } return el.parentElement; }
function markRows(){
  Array.prototype.forEach.call(D.querySelectorAll('[data-gc-fdl-open]'), function(el){
    var d = docById(el.getAttribute('data-gc-fdl-open')); if (!d) return;
    var st = stateOf(d); if (st === 'unknown') check(d).then(function(){ SIG = ''; });
    var row = rowOf(el), badge = row && row.querySelector('.gcfdl-miss'), dl = row && row.querySelector('button[title="Download"],button[data-gcfdl-off]');
    var ab = row && row.querySelector('.gcfdl-arc');
    if (st === 'archived') {   /* patch JOBARCHIVE */
      if (badge) badge.remove();
      if (!ab) { ab = D.createElement('span'); ab.className = 'gcfdl-arc'; ab.setAttribute('data-gcfdl-arc', s(d.id)); ab.textContent = '🗄 ' + (s(archOf(d).note) || 'Archived'); el.insertAdjacentElement('afterend', ab); }
      if (dl && !dl.hasAttribute('data-gcfdl-off')) { dl.setAttribute('data-gcfdl-off', '1'); dl.setAttribute('aria-disabled', 'true'); dl.title = s(archOf(d).note) || 'Archived'; }
      return;
    }
    if (ab) ab.remove();
    if (st === 'missing') {
      if (!badge) { badge = D.createElement('span'); badge.className = 'gcfdl-miss'; badge.setAttribute('data-gcfdl-miss', s(d.id));
        badge.innerHTML = 'File missing — upload again' + (typeof W._setProjectDocs === 'function' ? ' <button type="button" data-gcfdl-re="' + esc(d.id) + '">⬆ Upload again</button>' : '');
        el.insertAdjacentElement('afterend', badge); }
      if (dl && !dl.hasAttribute('data-gcfdl-off')) { dl.setAttribute('data-gcfdl-off', '1'); dl.setAttribute('aria-disabled', 'true'); dl.title = 'File missing — upload again'; }
    } else {
      if (badge) badge.remove();
      if (dl && dl.hasAttribute('data-gcfdl-off')) { dl.removeAttribute('data-gcfdl-off'); dl.removeAttribute('aria-disabled'); dl.title = 'Download'; }
    }
  });
  Array.prototype.forEach.call(D.querySelectorAll('a[data-gc-fdl-dl]'), function(a){
    var id = a.getAttribute('data-gc-fdl-dl'); if (!id) return; var d = docById(id); if (!d || d.link) return;
    var st = stateOf(d); if (st === 'unknown') check(d).then(function(){ SIG = ''; });
    if (st === 'archived') { if (!a.hasAttribute('data-gcfdl-off')) { a.setAttribute('data-gcfdl-off', '1'); a.setAttribute('data-gcfdl-was', a.textContent); a.textContent = '🗄 ' + (s(archOf(d).note) || 'Archived'); a.style.color = '#5b21b6'; } return; }   /* patch JOBARCHIVE */
    var miss = st === 'missing', on = a.hasAttribute('data-gcfdl-off');
    if (miss && !on) { a.setAttribute('data-gcfdl-off', '1'); a.setAttribute('data-gcfdl-was', a.textContent); a.textContent = 'File missing — upload again'; a.style.color = '#b91c1c'; }
    else if (!miss && on) { a.removeAttribute('data-gcfdl-off'); a.textContent = a.getAttribute('data-gcfdl-was') || '⬇ Download'; a.style.color = ''; }
  });
}
function stripEl(){ var b = [].slice.call(D.querySelectorAll('main button, #root button')).filter(function(x){ return /^Files & Docs \(/.test(s(x.textContent)); })[0]; return b ? b.parentElement : null; }
var SIG = '', DISMISS = {};
function jobState(j){
  var L = jobDocs(j.id).concat(arr(j.files).filter(function(f){ return f && !f.link; }));
  L.forEach(function(d){ if (stateOf(d) === 'unknown') check(d).then(function(){ SIG = ''; }); });
  var miss = L.filter(isMissing);
  var cts = curContract(j) > 0 ? [] : contractFiles(j.id).filter(function(d){ return !isMissing(d); });
  return { miss: miss, cts: cts };
}
function paint(){
  try {
    if (D.hidden) return;
    css(); markRows();
    var j = openJob(), bar = D.getElementById('gcfdl-bar'), st = j ? stripEl() : null, tab = subtab();
    if (!j || !st || isSubOrCustomer() || !/^(projfiles|docs|overview|)$/.test(tab)) { if (bar) bar.remove(); return; }
    var o = jobState(j), showCt = o.cts.length && moneyRole() && !DISMISS[j.id];
    var sig = j.id + '|' + tab + '|' + o.miss.map(function(d){ return s(d.id) || nameOf(d); }).join(',') + '|' + (showCt ? s(o.cts[0].id) + ':' + o.cts.length : '');
    if (!o.miss.length && !showCt) { if (bar) bar.remove(); SIG = sig; return; }
    if (bar && sig === SIG && bar.parentNode) return;
    SIG = sig;
    if (!bar) { bar = D.createElement('div'); bar.id = 'gcfdl-bar'; bar.setAttribute('data-gc-keep', '1'); }
    var c = showCt ? o.cts[0] : null;
    bar.innerHTML = (o.miss.length ? '<div class="row miss" data-gcfdl-misscount="' + o.miss.length + '"><span>⚠ <b>' + o.miss.length + ' file' + (o.miss.length === 1 ? '' : 's') + '</b> on this job ' + (o.miss.length === 1 ? 'is' : 'are') + ' missing from the company file storage: ' +
        o.miss.slice(0, 4).map(function(d){ var nm = nameOf(d); try { if (W._gcJobUpdates && W._gcJobUpdates.words) nm = W._gcJobUpdates.words(nm); } catch (x) {} /* patch CLAIMAMT: an amount in a file's name is never drawn for people who see no money */ return '<b>' + esc(nm) + '</b>'; }).join(', ') + (o.miss.length > 4 ? ' …' : '') + '. Each shows “File missing — upload again” on its row.</span></div>' : '') +
      (c ? '<div class="row ct" data-gcfdl-ctrow="' + esc(c.id) + '"><span>💲 This job has no contract amount yet' + (o.cts.length > 1 ? ' (' + o.cts.length + ' contract files)' : '') + '.</span>' +
        '<button type="button" class="gcfdl-b pri" data-gcfdl-ct="' + esc(c.id) + '">📄 Read contract amount from ' + esc(nameOf(c)) + '</button><button type="button" class="gcfdl-b" data-gcfdl-ctno="1">Not now</button></div>' : '');
    if (bar.parentNode !== st.parentNode || bar.previousElementSibling !== st) st.parentNode.insertBefore(bar, st.nextSibling);
  } catch (e) { warn(e); }
}
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target : null; if (!t) return;
  var b = t.closest('[data-gcfdl-re]'); if (b) { e.preventDefault(); e.stopPropagation(); reupload(b.getAttribute('data-gcfdl-re')); return; }
  b = t.closest('[data-gcfdl-ct]'); if (b) { var j = openJob(); if (j) readContract(j.id, b.getAttribute('data-gcfdl-ct')); return; }
  b = t.closest('[data-gcfdl-ctno]'); if (b) { var j2 = openJob(); if (j2) DISMISS[j2.id] = 1; SIG = ''; paint(); return; }
  b = t.closest('[data-gcfdl-off]'); if (b) { e.preventDefault(); e.stopPropagation(); var id = b.getAttribute('data-gc-fdl-dl'); if (!id) { var r = b.closest('div'); var o = r && r.parentElement && r.parentElement.querySelector('[data-gc-fdl-open]'); id = o && o.getAttribute('data-gc-fdl-open'); } var d = id ? docById(id) : null; toast(d ? (archOf(d) ? archMsg(d) : missingMsg(d)) : 'File missing — upload again'); }
}, true);
SI.call(W, paint, 1500);   /* local only: the DOM; each file is looked up once per session */

W._gcFileDl = { resolve: resolve, asRef: asRef, check: check, isMissing: isMissing, stateOf: stateOf, download: download, open: open, blobOf: blobOf,
  readContract: readContract, contractFiles: contractFiles, reupload: reupload, paint: function(){ SIG = ''; paint(); },
  state: function(){ var j = openJob(), o = j ? jobState(j) : null; return Object.assign({}, STATS, { known: CHK.size, job: j ? s(j.id) : '', missingOnJob: o ? o.miss.map(nameOf) : [], contractOffer: o && o.cts[0] ? nameOf(o.cts[0]) : '' }); } };
try { console.log('[GC] 📥 Job files open / download whatever their record shape; missing files flagged; contract amount from a contract file (patch FILEDL) — _gcFileDl.state()'); } catch (e) {}
})(window, document);
