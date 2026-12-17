/* qarchive-ui.js — patch QARCHIVE: ⚙ Admin → 🗄 Quarterly archive (Admins only; the server checks the role too). Rules: qarchive-core.js.
   · 🧪 Practice archive (the quarter so far — nothing is removed) and, from each quarter end, 🗄 Build <quarter> archive. The sweep
     (Jan 31, Feb 28, Mar 31 …) marks a run due and rings the Admins' bell; the next Admin who opens this section builds it here.
   · The ZIP is built IN THIS BROWSER, file by file (streamed into Blob parts ≤ 2 GB, every file stored at its original quality), from
     the server's answers; then VERIFIED: the ZIP is re-read, every SHA-256 re-computed, every record count and money total compared
     with a FRESH answer from the CRM, every listed document present and opening (non-zero, %PDF header). The report card says
     "✅ 142 jobs · 3,812 files · totals match" or lists every problem. ⬇ Download each part; a copy goes to the company Google Drive
     when jobarchive's Drive connection is set up (the card says so when it is not). Never e-mailed.
   · "✅ Saved — remove files from storage" (real run, 100% verified, every part downloaded): the files are scheduled for removal in
     30 days (↩ Cancel inside the window); each record keeps a stub (name, size, SHA-256, "📦 In archive <zip> → <path>"). Photos keep
     a small thumbnail (< 30 KB). Job DATA never leaves the CRM.
   · Restore file (the file picked from the computer; the SHA-256 must match) · ↩ Restore job (pick the ZIP) · Find in archives.
   · On a job page (Admins): one line when the job has archived files, with Restore.
   Talks to the server only when the section opens, on a tap, or once per opened job per session (no timers reach the cloud; the
   1.5 s paint is local only). No pop-up dialogs. Console: _gcQArchive.state() */
(function(W, D){
'use strict';
if (W._gcQArchive) return;
var C = W.GCQArchive; if (!C) return;
var SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval, ST0 = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST0.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC quarterly archive]', e && e.message || e); } catch (x) {} }
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} var t = D.createElement('div'); t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); t.textContent = m;
  t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483600;background:#1f2937;color:#fff;padding:10px 16px;border-radius:10px;font:14px/1.4 Inter,Arial,sans-serif;max-width:calc(100vw - 32px)'; D.body.appendChild(t); later(function(){ t.remove(); }, 5000); }
function today(){ try { var o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).forEach(function(p){ o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; } catch (e) { return new Date().toISOString().slice(0, 10); } }
function size(n){ n = +n || 0; if (n < 1024) return n + ' B'; if (n < 1048576) return (n / 1024).toFixed(0) + ' KB'; if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB'; return (n / 1073741824).toFixed(1) + ' GB'; }
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} try { var m = W._gcMeNow || (typeof W._gcMeUser === 'function' ? W._gcMeUser() : null); return s(m && m.role); } catch (e) { return ''; } }
function isAdmin(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} return /^(admin|owner)/i.test(role()); }
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
function api(body){
  return W.fetch('/.netlify/functions/qarchive', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'HTTP ' + r.status }; }); }, function(){ return { ok: false, error: 'Cannot reach the server — check the connection.' }; });
}
function hex(buf){ var u = new Uint8Array(buf), o = ''; for (var i = 0; i < u.length; i++) o += (u[i] < 16 ? '0' : '') + u[i].toString(16); return o; }
function sha256(u8){ return W.crypto.subtle.digest('SHA-256', u8).then(hex); }

/* ── styles (light; no navy) ── */
function css(){
  if (D.getElementById('gcqa-css')) return;
  var st = D.createElement('style'); st.id = 'gcqa-css';
  st.textContent = '.gcqa{font:14px/1.5 Inter,-apple-system,Segoe UI,Arial,sans-serif;color:#1f2937;max-width:100%;overflow-wrap:anywhere}.gcqa p{margin:0 0 8px;color:#475569}.gcqa h3{font-size:15px;margin:0 0 6px}.gcqa h4{font-size:13.5px;margin:10px 0 4px}' +
    '.gcqa-card{border:1px solid #e2dccd;border-radius:12px;padding:12px 14px;margin:10px 0;background:#fff}.gcqa-card.ok{border-color:#86efac;background:#f0fdf4}.gcqa-card.bad{border-color:#fca5a5;background:#fef2f2}.gcqa-card.wait{border-color:#fcd34d;background:#fffbeb}' +
    '.gcqa-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0}.gcqa-b{min-height:36px;border:1px solid #d6d3c4;background:#fff;color:#334155;border-radius:8px;padding:6px 12px;font:600 13px Inter,Arial,sans-serif;cursor:pointer}' +
    '.gcqa-b.go{background:#15803d;border-color:#15803d;color:#fff}.gcqa-b.pri{background:#b45309;border-color:#b45309;color:#fff}.gcqa-b.red{color:#b91c1c;border-color:#fca5a5}.gcqa-b[disabled]{opacity:.5;cursor:default}' +
    '.gcqa-big{font-size:16px;font-weight:700;margin:2px 0 6px}.gcqa-mut{color:#64748b;font-size:12.5px}.gcqa-bar{height:8px;border-radius:99px;background:#e2e8f0;overflow:hidden;margin:6px 0}.gcqa-bar i{display:block;height:100%;background:#d97706}' +
    '.gcqa-list{margin:4px 0 0;padding:0 0 0 18px;font-size:13px}.gcqa-list li{margin:2px 0}.gcqa-pill{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11.5px;font-weight:700;background:#f1f5f9;color:#475569}.gcqa-pill.g{background:#dcfce7;color:#166534}.gcqa-pill.a{background:#fef3c7;color:#92400e}.gcqa-pill.r{background:#fee2e2;color:#991b1b}' +
    '.gcqa input[type=search],.gcqa input[type=number]{padding:8px;border:1px solid #cbd5e1;border-radius:8px;font:14px Inter,Arial,sans-serif;max-width:100%;box-sizing:border-box}.gcqa input[type=search]{width:min(420px,100%)}.gcqa input[type=number]{width:90px}.gcqa label{display:flex;gap:6px;align-items:center;font-size:13px;margin:3px 0}' +
    '#gcqa-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0;padding:8px 12px;border-radius:10px;background:#f5f3ff;border:1px solid #ddd6fe;font:13px/1.45 Inter,Arial,sans-serif;color:#1f2937}#gcqa-bar span{flex:1 1 240px;min-width:0;overflow-wrap:anywhere}' +
    '#gcqa-modal{position:fixed;inset:0;z-index:2147483300;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;padding:60px 16px;box-sizing:border-box;overflow:auto}#gcqa-modal .box{background:#fff;color:#14202e;border-radius:14px;width:min(620px,100%);padding:18px;box-sizing:border-box;font:14px/1.5 Inter,Arial,sans-serif;overflow-wrap:anywhere}#gcqa-modal h3{margin:0 0 8px;font-size:16px}';
  D.head.appendChild(st);
}

/* ── state ── */
var S = { v: null, err: '', busy: '', builds: {}, hits: null, auto: {}, jobs: {}, jobBusy: {} };
var BOX = null;
function load(){
  S.busy = 'load'; paint();
  return api({ action: 'state' }).then(function(r){ S.busy = ''; if (!r || !r.ok) { S.err = (r && r.error) || 'Could not load.'; S.v = null; paint(); return; } S.err = ''; S.v = r; applyMarks(r.marks); paint(); autoRun(); });
}
/* the sweep marked a run due → build and verify it now, here (practice: nothing is removed; real: waits for "✅ Saved") */
function autoRun(){
  var p = S.v && S.v.pending; if (!p || S.auto[p.qid + p.kind + p.at] || anyBusy()) return;
  S.auto[p.qid + p.kind + p.at] = 1;
  runBoth(p.qid, p.kind === 'practice');
}
function anyBusy(){ return Object.keys(S.builds).some(function(k){ var b = S.builds[k]; return b && b.phase && !/^(done|failed)$/.test(b.phase); }); }
function runBoth(qid, practice){ return build(qid, 'docs', practice).then(function(){ return build(qid, 'photos', practice); }).then(function(){ return load(); }); }

/* ── the file bytes ── */
function blobOf(f){
  var w = f.where || {};
  if (w.kind === 'data') { var m = /^data:([^,;]*)(;base64)?,([\s\S]*)$/.exec(s(w.value)); if (!m) return Promise.resolve(null); var bin, u8;
    if (m[2]) { bin = atob(m[3]); u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); } else u8 = C.utf8(decodeURIComponent(m[3]));
    return Promise.resolve(new Blob([u8], { type: m[1] || 'application/octet-stream' })); }
  if (!f.ref || typeof W._gcFileBlob !== 'function') return Promise.resolve(null);
  return Promise.resolve(W._gcFileBlob(f.ref)).catch(function(){ return null; });
}

/* ── the ZIP writer (Blob parts) and reader ── */
function Writer(partMax){
  var parts = [], cur = null;
  function open(){ cur = { chunks: [], plan: C.zipPlan() }; }
  function close(){ if (!cur || !cur.plan.count()) return; cur.chunks = cur.chunks.concat(cur.plan.finish()); parts.push(new Blob(cur.chunks, { type: 'application/zip' })); cur = null; }
  open();
  return {
    add: function(path, data, size, crc){ var need = 30 + C.utf8(path).length + size + 46 + C.utf8(path).length;
      if (cur.plan.count() && cur.plan.size() + need + 65536 > partMax) { close(); open(); }
      cur.chunks.push(cur.plan.header(path, size, crc), data); return parts.length; },
    close: function(){ close(); return parts; }, index: function(){ return parts.length; }
  };
}
function blobReader(blobs){
  var idx = null;
  function index(){
    if (idx) return Promise.resolve(idx);
    var map = {}, list = [];
    return blobs.reduce(function(p, b, n){ return p.then(function(){ var tail = Math.min(b.size, 65557);
      return b.slice(b.size - tail).arrayBuffer().then(function(ab){ var end = C.readEnd(new Uint8Array(ab)); return b.slice(end.cdOff, end.cdOff + end.cdSize).arrayBuffer(); })
        .then(function(cd){ C.readCentral(new Uint8Array(cd)).forEach(function(e){ e.part = n; map[e.path] = e; list.push({ path: e.path, size: e.size, part: n }); }); }); }); }, Promise.resolve())
      .then(function(){ idx = { map: map, list: list }; return idx; });
  }
  return {
    entries: function(){ return index().then(function(x){ return x.list; }); },
    read: function(path){ return index().then(function(x){ var e = x.map[path]; if (!e) throw new Error('not in the ZIP: ' + path); var b = blobs[e.part];
      return b.slice(e.off, e.off + 30).arrayBuffer().then(function(h){ var st = e.off + C.dataStart(new Uint8Array(h)); return b.slice(st, st + e.size).arrayBuffer(); }).then(function(ab){ return new Uint8Array(ab); }); }); },
    has: function(path){ return index().then(function(x){ return !!x.map[path]; }); }
  };
}

/* ── build → verify → report ── */
function packsOf(qid, kind, practice, pids, leadIds, B){
  var out = [], leads = [], payroll = null, i = 0;
  function next(){
    if (i >= pids.length && (i > 0 || !leadIds.length || leads.length)) return Promise.resolve();
    var batch = pids.slice(i, i + 10), first = i === 0; i += 10;
    return api({ action: 'packs', qid: qid, kind: kind, practice: practice, pids: batch, leads: first ? leadIds : [], csv: first }).then(function(r){
      if (!r || !r.ok) throw new Error((r && r.error) || 'could not read the jobs');
      out = out.concat(arr(r.packs)); if (first) { leads = arr(r.leads); payroll = r.payrollCsv || null; }
      if (B) { B.note = 'Reading the CRM… ' + Math.min(i, pids.length) + ' / ' + pids.length + ' jobs'; paint(); }
      if (!pids.length) return; return next(); });
  }
  return next().then(function(){ return { packs: out, leads: leads, payroll: payroll }; });
}
function build(qid, kind, practice){
  var B = S.builds[kind] = { qid: qid, kind: kind, practice: !!practice, phase: 'scope', done: 0, total: 0, note: 'Finding what is finished…', parts: [], downloaded: {}, startedAt: new Date().toISOString() };
  paint();
  var sc, P, E, W8, recs = [], partOf = [], missing = [];
  return api({ action: 'scope', qid: qid, kind: kind, practice: practice }).then(function(r){
    if (!r || !r.ok) throw new Error((r && r.error) || 'could not read the scope');
    sc = r; B.cutoff = r.cutoff; B.name = r.name; B.kept = arr(r.kept); B.leadsN = arr(r.leads).length;
    return packsOf(qid, kind, practice, arr(r.jobs).map(function(j){ return j.pid; }), arr(r.leads).map(function(l){ return l.id; }), B);
  }).then(function(p){
    P = p; B.phase = 'zip';
    E = C.packageEntries(P.packs, P.leads, { qid: qid, kind: kind, payrollCsv: P.payroll });
    B.total = E.files.length + E.generated.length; B.links = []; P.packs.forEach(function(x){ arr(x.links).forEach(function(l){ B.links.push({ job: x.name, name: l.name, url: l.url }); }); });
    B.starred = P.packs.reduce(function(t, x){ return t + arr(x.starred).length; }, 0);
    var partMax = (+((S.v && S.v.rules) || {}).partMB || 2000) * 1048576;
    W8 = Writer(partMax);
    var chain = Promise.resolve();
    E.files.forEach(function(x){ chain = chain.then(function(){
      return blobOf(x.f).then(function(blob){
        if (!blob) { missing.push(x); B.done++; paint(); return; }
        return blob.arrayBuffer().then(function(ab){ var u8 = new Uint8Array(ab); return sha256(u8).then(function(h){
          var crc = C.crc32(u8), part = W8.add(x.path, blob, u8.length, crc);
          recs.push({ path: x.path, sha256: h, size: u8.length, kind: x.f.kind, src: x.f.src, id: x.f.id, pid: x.f.pid, ref: x.f.ref, name: x.f.name, keep: !!x.f.keep, thumbRef: x.f.thumbRef || '', type: x.f.type || blob.type || '' }); partOf.push(part);
          B.done++; B.note = 'Packing ' + B.done + ' / ' + B.total + ' — ' + x.path; if (B.done % 5 === 0 || B.done === B.total) paint(); }); });
      }); }); });
    E.generated.forEach(function(g){ chain = chain.then(function(){ var u8 = C.utf8(g.text); return sha256(u8).then(function(h){ var part = W8.add(g.path, u8, u8.length, C.crc32(u8)); recs.push({ path: g.path, sha256: h, size: u8.length, kind: 'generated', pid: g.pid || '' }); partOf.push(part); B.done++; }); }); });
    return chain;
  }).then(function(){
    /* the manifest goes last, in the last part */
    var n = W8.index() + 1, names = []; for (var i = 1; i <= n; i++) names.push(C.zipName(qid, kind, i, n));
    recs.forEach(function(r, k){ r.part = names[partOf[k]]; });
    var counts = { jobs: P.packs.length, files: P.packs.reduce(function(t, x){ return t + arr(x.files).length; }, 0) };
    P.packs.forEach(function(x){ if (x.counts) Object.keys(x.counts).forEach(function(k){ counts[k] = (counts[k] || 0) + x.counts[k]; }); });
    var who = ''; try { who = s(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
    var base = { name: names[0], kind: kind, qid: qid, practice: practice, builtAt: new Date().toISOString(), cutoff: B.cutoff, by: who, parts: names, counts: counts, totals: C.totalsOf(E.jobs), jobs: E.jobs, leads: E.leads };
    var mi = C.utf8(C.indexHtml(C.manifest(Object.assign({ files: recs }, base))));   /* index.html: open it offline and browse by job */
    return sha256(mi).then(function(h){
      recs.push({ path: 'index.html', sha256: h, size: mi.length, kind: 'generated', part: names[names.length - 1] }); W8.add('index.html', mi, mi.length, C.crc32(mi));
      var M = C.manifest(Object.assign({ files: recs }, base));
      var mu = C.utf8(JSON.stringify(M, null, 1)); W8.add('manifest.json', mu, mu.length, C.crc32(mu));
      return M; });
  }).then(function(M){
    B.manifest = M;
    var blobs = W8.close();
    B.parts = blobs.map(function(b, i){ return { name: M.parts[i] || C.zipName(qid, kind, i + 1, blobs.length), blob: b, size: b.size }; });
    B.phase = 'verify'; B.note = 'Verifying — re-reading the ZIP and checking it against the CRM…'; paint();
    /* a FRESH answer from the CRM */
    return api({ action: 'scope', qid: qid, kind: kind, practice: practice }).then(function(r2){ if (!r2 || !r2.ok) throw new Error((r2 && r2.error) || 'could not re-read the CRM');
      return packsOf(qid, kind, practice, arr(r2.jobs).map(function(j){ return j.pid; }), [], null); })
      .then(function(fresh){ return C.verify(M, blobReader(blobs), sha256, C.expectOf(fresh.packs)); });
  }).then(function(rep){
    B.report = rep; B.removable = recs.filter(function(r){ return (r.kind === 'doc' || r.kind === 'photo') && !r.keep; });
    B.freeBytes = B.removable.reduce(function(t, r){ return t + r.size; }, 0); B.files = recs;
    B.phase = 'done'; B.note = '';
    paint();
    return api({ action: 'report', qid: qid, kind: kind, practice: practice, cutoff: B.cutoff, report: { ok: rep.ok, summary: rep.summary, jobs: rep.jobs, files: rep.files, bytes: rep.bytes, problems: rep.problems.slice(0, 200) },
      parts: B.parts.map(function(p){ return { name: p.name, size: p.size }; }), jobs: B.manifest.jobs, links: B.links.length, kept: B.kept.length, removable: B.removable.length, freeBytes: B.freeBytes });
  }).then(function(){
    if (!practice && B.report && B.report.ok) return driveCopy(B);
  }).catch(function(e){ B.phase = 'failed'; B.err = s(e && e.message) || 'failed'; paint(); });
}
/* the copy in the company Google Drive: the server opens a resumable upload; this page sends the pieces (8 MB) */
function driveCopy(B){
  if (!(S.v && S.v.drive && S.v.drive.connected)) { B.drive = { off: true }; paint(); return Promise.resolve(); }
  B.drive = { busy: true, done: [] }; paint();
  var chain = Promise.resolve();
  B.parts.forEach(function(p){ chain = chain.then(function(){
    return api({ action: 'drive-start', qid: B.qid, kind: B.kind, name: p.name, size: p.size }).then(function(r){
      if (!r || !r.ok) throw new Error((r && r.error) || 'Drive did not open the upload');
      var off = 0, CH = 8 * 1048576, id = '';
      function put(){ var end = Math.min(off + CH, p.size);
        return W.fetch(r.url, { method: 'PUT', headers: { 'Content-Range': 'bytes ' + off + '-' + (end - 1) + '/' + p.size }, body: p.blob.slice(off, end) }).then(function(x){
          if (x.status === 308) { off = end; return put(); }
          if (!x.ok) throw new Error('Google Drive answered ' + x.status);
          return x.json().then(function(j){ id = s(j && j.id); }); }); }
      return put().then(function(){ return api({ action: 'drive-done', qid: B.qid, kind: B.kind, name: p.name, size: p.size, fileId: id }); }).then(function(d){ if (!d || !d.ok) throw new Error((d && d.error) || 'Drive copy not checked'); B.drive.done.push(p.name); B.drive.link = d.link; });
    }); }); });
  return chain.then(function(){ B.drive.busy = false; paint(); }, function(e){ B.drive = { err: s(e && e.message) }; paint(); });
}
function download(B, i){ var p = B.parts[i]; if (!p) return; var u = URL.createObjectURL(p.blob), a = D.createElement('a'); a.href = u; a.download = p.name; a.setAttribute('data-gc-keep', '1'); D.body.appendChild(a); a.click(); later(function(){ a.remove(); URL.revokeObjectURL(u); }, 60000); B.downloaded[p.name] = 1; paint(); }

/* ── ✅ Saved — remove files from storage ── */
function thumbOf(r){
  if (r.kind !== 'photo') return Promise.resolve('');
  if (r.thumbRef && r.thumbRef !== r.ref) return Promise.resolve(r.thumbRef);   /* the small copy GrayCo Photos made on upload */
  return blobOf(r).then(function(b){ if (!b || typeof W.createImageBitmap !== 'function') return '';
    return W.createImageBitmap(b).then(function(img){
      function shot(px, q){ var k = Math.min(1, px / Math.max(img.width, img.height)), c = D.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return new Promise(function(res){ c.toBlob(res, 'image/jpeg', q); }); }
      return shot(240, 0.7).then(function(t){ return t && t.size < 30720 ? t : shot(160, 0.5); });
    }).then(function(t){ if (!t || t.size >= 30720 || typeof W._gcStoreFile !== 'function') return '';
      return Promise.resolve(W._gcStoreFile(new File([t], 'thumb-' + (r.name || 'photo') + '.jpg', { type: 'image/jpeg' }), { kind: 'doc', pid: r.pid, name: 'thumb-' + (r.name || 'photo') + '.jpg' })).then(function(m){ return s(m && m.ref); }); }, function(){ return ''; });
  });
}
function saveRemove(kind){
  var B = S.builds[kind]; if (!B || B.practice || !B.report || !B.report.ok) return;
  B.saving = 'Saving the file list…'; paint();
  var files = B.removable.slice(), out = [], i = 0;
  var chain = Promise.resolve();
  files.forEach(function(r){ chain = chain.then(function(){ return thumbOf(r).then(function(t){ out.push({ src: r.src, id: r.id, pid: r.pid, ref: r.ref, sha256: r.sha256, size: r.size, path: r.path, name: r.name, thumb: t }); if (kind === 'photos') { B.saving = 'Keeping small thumbnails… ' + out.length + ' / ' + files.length; paint(); } }); }); });
  return chain.then(function(){
    var send = Promise.resolve();
    for (i = 0; i < out.length; i += 500) (function(k){ send = send.then(function(){ return api({ action: 'confirm-files', qid: B.qid, kind: kind, first: k === 0, files: out.slice(k, k + 500) }).then(function(r){ if (!r || !r.ok) throw new Error((r && r.error) || 'could not save the list'); }); }); })(i);
    return send;
  }).then(function(){ return api({ action: 'confirm', qid: B.qid, kind: kind, total: out.length }); }).then(function(r){
    if (!r || !r.ok) throw new Error((r && r.error) || 'could not schedule');
    setStubs(arr(r.docStubs));
    B.saving = ''; B.scheduled = r.removeOn; toast('✅ ' + out.length + ' file(s) scheduled for removal on ' + C.fmtDay(r.removeOn) + ' — ↩ Cancel until then.');
    return load();
  }).catch(function(e){ B.saving = ''; toast('Could not: ' + s(e && e.message)); paint(); });
}
function setDocs(fn){ if (typeof W._setProjectDocs !== 'function') return false; try { W._setProjectDocs(function(prev){ return fn(arr(prev)); }); if (W._crm) W._crm.projectDocs = fn(arr(W._crm.projectDocs)); return true; } catch (e) { warn(e); return false; } }
function setStubs(list){ if (!list.length) return; var by = {}; list.forEach(function(x){ by[String(x.id)] = x.stub; });
  setDocs(function(l){ return l.map(function(d){ var st = d && by[String(d.id)]; if (!st) return d; var n = Object.assign({}, d, { qArchive: st }); if (st.thumb) n.thumbRef = st.thumb; return n; }); }); }
function clearStubs(ids){ if (!ids.length) return; var by = {}; ids.forEach(function(id){ by[String(id)] = 1; });
  setDocs(function(l){ return l.map(function(d){ if (!d || !by[String(d.id)] || !d.qArchive) return d; var n = Object.assign({}, d); delete n.qArchive; return n; }); }); }
function applyMarks(marks){ marks = arr(marks); if (!marks.length) return; var ids = marks.filter(function(m){ return m.op === 'clear'; }).map(function(m){ return m.id; });
  if (ids.length && setDocs(function(l){ return l; }) !== false) { clearStubs(ids); api({ action: 'marks-done', ids: ids }); } }
function cancel(qid, kind){ api({ action: 'cancel', qid: qid, kind: kind }).then(function(r){ if (!r || !r.ok) { toast('Could not: ' + s(r && r.error)); return; } clearStubs(arr(r.docIds)); toast('↩ Cancelled — every file stays in the CRM.'); load(); }); }

/* ── restore ── */
function modal(title, body){ css(); var m = D.getElementById('gcqa-modal'); if (m) m.remove(); m = D.createElement('div'); m.id = 'gcqa-modal'; m.setAttribute('data-gc-keep', '1'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = '<div class="box gcqa"><h3>' + esc(title) + '</h3><div data-gcqa-mbody>' + body + '</div><div class="gcqa-row" style="justify-content:flex-end"><button type="button" class="gcqa-b" data-gcqa-mclose>Close</button></div></div>'; D.body.appendChild(m);
  m.addEventListener('click', function(e){ if (e.target === m) m.remove(); }); return m.querySelector('[data-gcqa-mbody]'); }
/* one file back: its SHA-256 must be the archived one */
function putBack(f, u8){
  return sha256(u8).then(function(h){
    if (h !== f.sha256) return { ok: false, refused: true, error: 'Not the archived file — its SHA-256 fingerprint does not match.' };
    return api({ action: 'restore-sign', qid: f.qid, kind: f.kind, src: f.src, id: f.id, sha256: h }).then(function(r){
      if (!r || !r.ok) return r || { ok: false };
      var up = r.inStorage ? Promise.resolve({ ok: true }) : W.fetch(r.url, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: new Blob([u8]) }).then(function(x){ return { ok: x.ok }; }, function(){ return { ok: false }; });
      return up.then(function(u){ if (!u.ok) return { ok: false, error: 'the upload did not go through' }; return api({ action: 'restore-done', qid: f.qid, kind: f.kind, src: f.src, id: f.id }); })
        .then(function(d){ if (d && d.ok && f.src === 'projectDocs') clearStubs([f.id]); return d; });
    });
  });
}
function restore(pid, name){
  var body = modal('↩ Restore — ' + (name || 'job'), '<p class="gcqa-mut" data-gcqa-msg>Looking up the archived files…</p>');
  api({ action: 'files', pid: pid }).then(function(r){
    var files = arr(r && r.files);
    if (!r || !r.ok) { body.innerHTML = '<p>' + esc((r && r.error) || 'Could not read the archive.') + '</p>'; return; }
    if (!files.length) { body.innerHTML = '<p>Nothing of this job is in an archive.</p>'; return; }
    var zips = {}; files.forEach(function(f){ zips[f.zip] = 1; });
    body.innerHTML = '<p><b>↩ Restore job</b> — pick ' + Object.keys(zips).map(function(z){ return '<b>' + esc(z) + '</b>'; }).join(' / ') + ' (all its parts) from the company computer; each file is checked by its SHA-256 and put back.</p>' +
      '<div class="gcqa-row"><label class="gcqa-b">📂 Pick the ZIP… <input type="file" accept=".zip,application/zip" multiple data-gcqa-zipin style="display:none"></label></div>' +
      '<h4>Restore file</h4><ul class="gcqa-list">' + files.map(function(f, i){ return '<li data-gcqa-f="' + i + '">' + esc(f.path) + ' <span class="gcqa-mut">' + (f.removed ? 'removed' : 'removal on ' + esc(C.fmtDay(f.removeOn))) + ' · ' + size(f.size) + '</span> <label class="gcqa-b" style="min-height:28px;padding:3px 8px">Pick file… <input type="file" data-gcqa-onein="' + i + '" style="display:none"></label></li>'; }).join('') + '</ul>' +
      '<p class="gcqa-mut" data-gcqa-msg></p>';
    var msg = body.querySelector('[data-gcqa-msg]'), say = function(t){ msg.innerHTML = t; };
    [].forEach.call(body.querySelectorAll('[data-gcqa-onein]'), function(inp){ inp.onchange = function(){ var file = inp.files && inp.files[0], f = files[+inp.getAttribute('data-gcqa-onein')]; if (!file || !f) return; say('Checking ' + esc(file.name) + '…');
      file.arrayBuffer().then(function(ab){ return putBack(f, new Uint8Array(ab)); }).then(function(x){ if (x && x.ok) { say('✅ ' + esc(f.name || f.path) + ' is back (SHA-256 matches).'); inp.closest('li').style.opacity = '.5'; delete S.jobs[pid]; SIG = ''; } else say('⛔ ' + esc((x && x.error) || 'Refused.')); }); }; });
    body.querySelector('[data-gcqa-zipin]').onchange = function(e){ var picked = [].slice.call(e.target.files || []); if (!picked.length) return; restoreFromZip(files, picked, say).then(function(){ delete S.jobs[pid]; SIG = ''; }); };
  });
}
function restoreFromZip(files, blobs, say){
  var R = blobReader(blobs), back = 0, bad = [], chain = Promise.resolve(), picked = {};
  blobs.forEach(function(b){ picked[s(b.name).replace(/-part\d+-of-\d+(\.zip)$/i, '$1')] = 1; });
  files.forEach(function(f){ chain = chain.then(function(){ return R.has(f.path).then(function(h){ if (!h) { if (picked[f.zip]) bad.push(f.path + ': not in this ZIP'); return; } say('Putting back ' + esc(f.path) + '…');
    return R.read(f.path).then(function(u8){ return putBack(f, u8); }).then(function(x){ if (x && x.ok) back++; else bad.push(f.path + ': ' + s(x && x.error)); }); }); }); });
  return chain.then(function(){ say((back ? '✅ ' + back + ' file(s) back, each SHA-256 checked.' : 'Nothing was put back.') + (bad.length ? '<br>' + bad.slice(0, 8).map(esc).join('<br>') : '')); W._gcQArchive.lastRestore = { back: back, bad: bad }; },
    function(e){ say('Could not read the ZIP: ' + esc(s(e && e.message))); });
}

/* ── the section ── */
function stateOf(kind){ var q = S.v && (S.builds[kind] ? S.builds[kind].qid : (S.v.realQuarter || S.v.quarter.id)); return q ? ((S.v.runs[q] || {})[kind] || null) : null; }
function runCard(kind){
  var B = S.builds[kind], ttl = kind === 'photos' ? '📸 Photos' : '📄 Documents', h = '';
  if (!B) return '';
  var name = B.name || C.zipBase(B.qid, kind), cls = B.phase === 'failed' ? 'bad' : B.phase !== 'done' ? 'wait' : (B.report && B.report.ok ? 'ok' : 'bad');
  h += '<div class="gcqa-card ' + cls + '" data-gcqa-card="' + kind + '"><h3>' + ttl + ' — ' + esc(name) + (B.practice ? ' <span class="gcqa-pill a">🧪 practice — nothing is removed</span>' : '') + '</h3>';
  h += '<div class="gcqa-mut">Cut-off ' + esc(C.fmtDay(B.cutoff)) + '</div>';
  if (B.phase === 'failed') return h + '<p>⛔ ' + esc(B.err) + '</p></div>';
  if (B.phase !== 'done') return h + '<div class="gcqa-bar"><i style="width:' + (B.total ? Math.round(B.done / B.total * 100) : 3) + '%"></i></div><div class="gcqa-mut" data-gcqa-progress>' + esc(B.note) + '</div></div>';
  var R = B.report;
  h += '<div class="gcqa-big" data-gcqa-summary>' + esc(R.summary) + '</div>';
  if (!R.ok) h += '<ul class="gcqa-list" data-gcqa-problems>' + R.problems.slice(0, 100).map(function(p){ return '<li><b>' + esc(p.job || '') + '</b> ' + esc(p.what) + (p.path ? ' — <span class="gcqa-mut">' + esc(p.path) + '</span>' : '') + '</li>'; }).join('') + (R.problems.length > 100 ? '<li>… and ' + (R.problems.length - 100) + ' more</li>' : '') + '</ul>';
  h += '<p data-gcqa-free>' + (B.practice ? 'Would free' : 'Frees') + ' <b>' + size(B.freeBytes) + '</b> of storage · ' + B.removable.length + ' file(s)' + (B.links && B.links.length ? ' · ' + B.links.length + ' Google Drive link(s) left in place' : '') + (B.starred ? ' · ' + B.starred + ' ⭐ marketing photo(s) stay' : '') + '</p>';
  if (B.links && B.links.length) h += '<details><summary class="gcqa-mut">Google Drive links (not touched)</summary><ul class="gcqa-list">' + B.links.slice(0, 200).map(function(l){ return '<li>' + esc(l.job) + ' — <a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.name) + '</a></li>'; }).join('') + '</ul></details>';
  if (B.kept && B.kept.length) h += '<details><summary class="gcqa-mut">' + B.kept.length + ' job(s) stay in the CRM (and why)</summary><ul class="gcqa-list">' + B.kept.slice(0, 200).map(function(k){ return '<li><b>' + esc(k.name) + '</b> — ' + esc(arr(k.why).join('; ')) + (kind === 'photos' ? '' : '') + '</li>'; }).join('') + '</ul></details>';
  h += '<div class="gcqa-row">' + B.parts.map(function(p, i){ return '<button type="button" class="gcqa-b" data-gcqa-dl="' + kind + ':' + i + '">' + (B.downloaded[p.name] ? '✅ ' : '⬇ ') + 'Download ' + esc(p.name) + ' (' + size(p.size) + ')</button>'; }).join('') + '</div>';
  if (!B.practice) {
    var dv = B.drive || {};
    h += '<div class="gcqa-mut" data-gcqa-drive>' + (dv.off ? '☁ Google Drive is not connected — no Drive copy was saved (💎 → 📦 Archive → 🔌 Connect Google Drive, an Owner). The ZIP on the company computer is the copy.' : dv.err ? '☁ Drive copy failed: ' + esc(dv.err) : dv.busy ? '☁ Copying to Google Drive…' : arr(dv.done).length ? '☁ Copy saved in Google Drive' + (dv.link ? ' — <a href="' + esc(dv.link) + '" target="_blank" rel="noopener">open</a>' : '') : '') + '</div>';
    var all = B.parts.every(function(p){ return B.downloaded[p.name]; }), can = R.ok && all && !B.saving && B.removable.length && !B.scheduled;
    h += '<div class="gcqa-row"><button type="button" class="gcqa-b go" data-gcqa-confirm="' + kind + '"' + (can ? '' : ' disabled') + '>✅ Saved — remove files from storage</button><span class="gcqa-mut">' + esc(B.saving || (B.scheduled ? 'Scheduled for removal on ' + C.fmtDay(B.scheduled) : !R.ok ? 'Fix every problem first (100% is required).' : !all ? 'Download every part and save it on the company computer first.' : 'Files are removed ' + ((S.v && S.v.rules.windowDays) || 30) + ' days after you tap; ↩ Cancel until then. Job data stays in the CRM.')) + '</span></div>';
  }
  return h + '</div>';
}
function serverRun(qid, kind){
  var r = ((S.v.runs[qid] || {})[kind]) || null; if (!r || !r.state) return '';
  var name = r.zip || C.zipBase(qid, kind), t = today();
  if (r.state === 'scheduled') return '<div class="gcqa-card wait" data-gcqa-sched="' + kind + '"><b>' + esc(name) + '</b>: ' + (r.files || 0) + ' file(s), ' + size(r.bytes) + ' scheduled for removal on <b>' + esc(C.fmtDay(r.removeOn)) + '</b>' + (r.confirmedBy ? ' (saved by ' + esc(r.confirmedBy) + ')' : '') + '. <button type="button" class="gcqa-b red" data-gcqa-cancel="' + esc(qid) + ':' + kind + '"' + (t >= r.removeOn ? ' disabled' : '') + '>↩ Cancel</button></div>';
  if (r.state === 'removed') return '<div class="gcqa-card ok"><b>' + esc(name) + '</b>: ' + (r.removedFiles || 0) + ' file(s) removed from storage (' + size(r.freed) + ' freed)' + (r.keptFiles ? '; ' + r.keptFiles + ' stayed (job reopened / file used elsewhere)' : '') + '.</div>';
  if (r.state === 'cancelled') return '<div class="gcqa-card"><b>' + esc(name) + '</b>: removal cancelled — every file stayed.</div>';
  if (r.state === 'due' || r.state === 'failed' || r.state === 'verified') { var rp = r.report || r.preflight || {}; return '<div class="gcqa-card ' + (rp.ok ? 'ok' : 'wait') + '"><b>' + esc(name) + '</b>: ' + esc(r.state === 'due' ? 'ready to build' : r.state) + (rp.summary ? ' — ' + esc(rp.summary) : rp.jobs != null ? ' — data check: ' + rp.jobs + ' jobs · ' + rp.files + ' files' + (rp.problemCount ? ' · ' + rp.problemCount + ' to fix' : ' · totals match') : '') + '</div>'; }
  return '';
}
function paint(){
  if (!BOX || !BOX.isConnected) return; css();
  var v = S.v, h = '<div class="gcqa" data-gcqa-root>';
  h += '<p>Each quarter the stored files of <b>finished</b> jobs (closed, paid, nothing open) go into one ZIP for the company computer — job data stays in the CRM. Photos stay ' + ((v && v.rules.photoMonths) || 12) + ' months after completion, then go into their own photo ZIP. Nothing leaves until the ZIP is verified 100% and an Admin taps ✅ Saved.</p>';
  if (!v) { BOX.innerHTML = h + '<p>' + esc(S.busy ? 'Loading…' : S.err || 'Could not load.') + '</p></div>'; return; }
  var q = v.quarter, pd = v.practiceDays;
  h += '<div class="gcqa-card"><div class="gcqa-row" style="justify-content:space-between"><span><b>' + esc(q.id) + '</b> · practice runs ' + pd.map(function(d){ return esc(C.fmtDay(d)); }).join(' and ') + ' · ' + (v.realQuarter ? 'the <b>' + esc(v.realQuarter) + '</b> archive is ready to build' : 'first real archive <b>' + esc(C.fmtDay(v.nextReal)) + '</b>') + '</span></div>' +
    '<div class="gcqa-row"><button type="button" class="gcqa-b pri" data-gcqa-practice' + (anyBusy() ? ' disabled' : '') + '>🧪 Practice archive</button>' +
    (v.realQuarter && ['docs', 'photos'].some(function(k){ return !/^(scheduled|removed)$/.test((((v.runs[v.realQuarter] || {})[k]) || {}).state || ''); }) ? '<button type="button" class="gcqa-b go" data-gcqa-real="' + esc(v.realQuarter) + '"' + (anyBusy() ? ' disabled' : '') + '>🗄 Build ' + esc(v.realQuarter) + ' archive</button>' : '') +
    '<span class="gcqa-mut" data-gcqa-drivest>' + (v.drive.connected ? '☁ Google Drive connected — a copy is saved there too.' : '☁ Google Drive not connected — the ZIP is only on the company computer (connect it in 💎 → 📦 Archive).') + '</span></div></div>';
  h += runCard('docs') + runCard('photos');
  Object.keys(v.runs).sort().reverse().slice(0, 6).forEach(function(qid){ ['docs', 'photos'].forEach(function(k){ if (S.builds[k] && S.builds[k].qid === qid && !S.builds[k].practice && !/scheduled|removed|cancelled/.test(((v.runs[qid] || {})[k] || {}).state || '')) return; h += serverRun(qid, k); }); });
  var lastP = []; Object.keys(v.runs).forEach(function(qid){ arr(v.runs[qid].practice).forEach(function(p){ lastP.push(Object.assign({ qid: qid }, p)); }); });
  lastP.sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); });
  if (lastP.length) h += '<h4>Practice runs</h4><ul class="gcqa-list">' + lastP.slice(0, 6).map(function(p){ var pf = p.preflight; return '<li>' + esc(C.fmtDay(p.at)) + ' · ' + esc(p.qid) + ' ' + esc(p.kind || '') + ': ' + esc(p.summary || (pf ? 'data check — ' + pf.docs.jobs + ' jobs, ' + pf.docs.files + ' files, ' + pf.photos.files + ' photos' + ((pf.docs.problemCount + pf.photos.problemCount) ? ', ' + (pf.docs.problemCount + pf.photos.problemCount) + ' to fix' : ', totals match') : '')) + (pf && pf.docs.problems.length ? '<ul class="gcqa-list">' + pf.docs.problems.slice(0, 10).map(function(x){ return '<li>' + esc(x.job || '') + ' — ' + esc(x.what) + '</li>'; }).join('') + '</ul>' : '') + '</li>'; }).join('') + '</ul>';
  h += '<h4>🔎 Find in archives</h4><div class="gcqa-row"><input type="search" data-gcqa-q placeholder="Job name, address or PO#" value="' + esc(S.q || '') + '"><button type="button" class="gcqa-b" data-gcqa-find>Find</button></div>';
  if (S.hits) h += S.hits.length ? '<ul class="gcqa-list" data-gcqa-hits>' + S.hits.map(function(x){ return '<li><b>' + esc(x.name) + '</b> ' + esc(x.po) + ' — ' + esc(x.address) + ' <span class="gcqa-mut">' + esc(x.zip) + ' · ' + esc(x.state) + '</span> <button type="button" class="gcqa-b" data-gcqa-restore="' + esc(x.pid) + '" data-name="' + esc(x.name) + '">↩ Restore job</button></li>'; }).join('') + '</ul>' : '<p class="gcqa-mut">Nothing found.</p>';
  var R = v.rules;
  h += '<details data-gcqa-rules><summary><b>⚙ Rules</b> <span class="gcqa-mut">(what counts as finished)</span></summary>' +
    '<label><input type="checkbox" data-r="needCloseout"' + (R.needCloseout ? ' checked' : '') + '> The PM’s ✅ Close out job is required</label>' +
    '<label><input type="checkbox" data-r="matchContract"' + (R.matchContract ? ' checked' : '') + '> Contract + change orders must equal the invoices, to the cent</label>' +
    '<label><input type="checkbox" data-r="docKeepWarranty"' + (R.docKeepWarranty ? ' checked' : '') + '> Keep documents until the job’s warranty term ends (off: only an open claim keeps them)</label>' +
    '<label><input type="checkbox" data-r="copyLostLeads"' + (R.copyLostLeads ? ' checked' : '') + '> Copy lost / dead leads into the ZIP</label>' +
    '<label>Photos stay <input type="number" min="1" max="120" data-r="photoMonths" value="' + esc(R.photoMonths) + '"> months after completion</label>' +
    '<label>Removal <input type="number" min="30" max="365" data-r="windowDays" value="' + esc(R.windowDays) + '"> days after ✅ Saved</label>' +
    '<label>ZIP parts up to <input type="number" min="1" max="2000" data-r="partMB" value="' + esc(R.partMB) + '"> MB</label>' +
    '<div class="gcqa-row"><button type="button" class="gcqa-b" data-gcqa-saverules>Save rules</button></div></details>';
  if (arr(v.log).length) h += '<details><summary class="gcqa-mut">🕘 History</summary><ul class="gcqa-list">' + v.log.slice(0, 30).map(function(g){ return '<li>' + esc(C.fmtDay(g.at)) + ' — ' + esc(g.what) + '</li>'; }).join('') + '</ul></details>';
  var focus = D.activeElement && D.activeElement.getAttribute && D.activeElement.getAttribute('data-gcqa-q') != null;
  BOX.innerHTML = h + '</div>';
  if (focus) { var qi = BOX.querySelector('[data-gcqa-q]'); if (qi) { qi.focus(); qi.selectionStart = qi.selectionEnd = qi.value.length; } }
}
function render(box){
  BOX = box; css();
  if (!isAdmin()) { box.innerHTML = '<div class="gcqa"><p>The quarterly archive is for Admins.</p></div>'; return; }
  if (!box.__gcqa) { box.__gcqa = true; box.addEventListener('click', onClick); box.addEventListener('keydown', function(e){ if (e.key === 'Enter' && e.target.getAttribute('data-gcqa-q') != null) find(); }); }
  paint(); load();
}
function find(){ var i = BOX && BOX.querySelector('[data-gcqa-q]'); S.q = s(i && i.value); api({ action: 'search', q: S.q }).then(function(r){ S.hits = arr(r && r.hits); paint(); }); }
function onClick(e){
  var t = e.target && e.target.closest ? e.target : null; if (!t) return; var b;
  if ((b = t.closest('[data-gcqa-practice]'))) { if (!b.disabled) runBoth(S.v.quarter.id, true); return; }
  if ((b = t.closest('[data-gcqa-real]'))) { if (!b.disabled) runBoth(b.getAttribute('data-gcqa-real'), false); return; }
  if ((b = t.closest('[data-gcqa-dl]'))) { var p = b.getAttribute('data-gcqa-dl').split(':'); download(S.builds[p[0]], +p[1]); return; }
  if ((b = t.closest('[data-gcqa-confirm]'))) { if (!b.disabled) saveRemove(b.getAttribute('data-gcqa-confirm')); return; }
  if ((b = t.closest('[data-gcqa-cancel]'))) { var c = b.getAttribute('data-gcqa-cancel').split(':'); b.disabled = true; cancel(c[0], c[1]); return; }
  if ((b = t.closest('[data-gcqa-find]'))) { find(); return; }
  if ((b = t.closest('[data-gcqa-restore]'))) { restore(b.getAttribute('data-gcqa-restore'), b.getAttribute('data-name')); return; }
  if ((b = t.closest('[data-gcqa-saverules]'))) { var nr = {}; [].forEach.call(BOX.querySelectorAll('[data-r]'), function(i){ nr[i.getAttribute('data-r')] = i.type === 'checkbox' ? i.checked : +i.value; });
    api({ action: 'rules', rules: nr }).then(function(r){ toast(r && r.ok ? '✓ Rules saved' : 'Could not: ' + s(r && r.error)); load(); }); return; }
}
D.addEventListener('click', function(e){ var t = e.target && e.target.closest ? e.target : null; if (!t) return;
  if (t.closest('[data-gcqa-mclose]')) { var m = D.getElementById('gcqa-modal'); if (m) m.remove(); return; }
  var b = t.closest('#gcqa-bar [data-gcqa-jrestore]'); if (b) restore(b.getAttribute('data-gcqa-jrestore'), b.getAttribute('data-name')); }, false);

/* ── the job page line (Admins) ── */
function openJob(){ var j = W._gcOpenProject; return j && j.id ? j : null; }
function stripEl(){ var b = [].slice.call(D.querySelectorAll('main button, #root button')).filter(function(x){ return /^Files & Docs \(/.test(s(x.textContent)); })[0]; return b ? b.parentElement : null; }
var SIG = '';
function jobFiles(pid){
  if (S.jobs[pid] || S.jobBusy[pid]) return S.jobs[pid] || null;
  var local = arr(W._crm && W._crm.projectDocs).some(function(d){ return d && String(d.pid || d.projectId) === pid && C.stubOf(d); });
  if (!local && !S.v) return (S.jobs[pid] = { files: [] });
  S.jobBusy[pid] = 1; api({ action: 'files', pid: pid }).then(function(r){ S.jobs[pid] = { files: arr(r && r.files) }; delete S.jobBusy[pid]; SIG = ''; });
  return null;
}
function jobPaint(){
  try {
    if (D.hidden) return;
    var j = openJob(), bar = D.getElementById('gcqa-bar'), st = j ? stripEl() : null;
    if (!j || !st || !isAdmin()) { if (bar) bar.remove(); return; }
    var info = jobFiles(String(j.id)), fl = info ? arr(info.files) : [];
    if (!fl.length) { if (bar) bar.remove(); return; }
    var t = today(), rem = fl.filter(function(f){ return f.removed || (f.removeOn && t >= f.removeOn); }).length, zips = {}; fl.forEach(function(f){ zips[f.zip] = f.removeOn; });
    var html = '<span>📦 <b>' + fl.length + ' file(s)</b> of this job are in ' + Object.keys(zips).map(esc).join(', ') + (rem === fl.length ? ' (removed from storage)' : ' — scheduled for removal on ' + esc(C.fmtDay(fl[0].removeOn))) + '. The records stay here.</span><button type="button" class="gcqa-b" data-gcqa-jrestore="' + esc(j.id) + '" data-name="' + esc(j.name || '') + '">↩ Restore file / job</button>';
    var sig = j.id + '|' + html; if (bar && sig === SIG && bar.parentNode) return; SIG = sig; css();
    if (!bar) { bar = D.createElement('div'); bar.id = 'gcqa-bar'; bar.setAttribute('data-gc-keep', '1'); }
    bar.innerHTML = html;
    var after = D.getElementById('gcja-bar') || D.getElementById('gcfdl-bar') || st;
    if (bar.previousElementSibling !== after) after.parentNode.insertBefore(bar, after.nextSibling);
  } catch (x) { warn(x); }
}

/* ── ⚙ Admin section ── */
var tries = 0;
function addSection(){
  if (typeof W._gcAdmAddSection !== 'function') { if (++tries < 40) later(addSection, 1000); return; }
  W._gcAdmAddSection({ id: 'qarchive', after: 'security', ic: '🗄', t: 'Quarterly archive', d: 'Finished jobs’ files → one verified ZIP per quarter for the company computer (Admins)', render: render,
    count: function(){ var v = S.v; if (!v) return ''; var n = 0; Object.keys(v.runs).forEach(function(q){ ['docs', 'photos'].forEach(function(k){ if (((v.runs[q] || {})[k] || {}).state === 'scheduled') n++; }); }); return n ? n + ' scheduled' : (v.pending ? 'run due' : ''); } });
}
var hashTries = 0;
function fromHash(){ try { if (!/gcadm=qarchive/.test(W.location.hash)) return; if (W._gcAdm && typeof W._gcAdm.open === 'function' && W._gcAdm.state().admin) { W._gcAdm.open('qarchive'); return; } if (++hashTries < 20) later(fromHash, 1500); } catch (e) {} }
W._gcQArchive = { render: render, load: load, build: build, runBoth: runBoth, saveRemove: saveRemove, cancel: cancel, restore: restore, restoreFromZip: restoreFromZip, putBack: putBack, blobReader: blobReader,
  keepForMarketing: function(ids, on){ return api({ action: 'mkt-keep', ids: [].concat(ids || []), on: on !== false }); },
  paint: function(){ SIG = ''; jobPaint(); },
  state: function(){ var b = {}; Object.keys(S.builds).forEach(function(k){ var x = S.builds[k]; b[k] = { phase: x.phase, qid: x.qid, practice: x.practice, ok: !!(x.report && x.report.ok), problems: x.report ? x.report.problems.length : null, parts: arr(x.parts).map(function(p){ return p.name; }), downloaded: Object.keys(x.downloaded || {}) }; }); return { loaded: !!S.v, err: S.err, builds: b, admin: isAdmin() }; },
  _builds: S.builds };
addSection();
SI.call(W, jobPaint, 1500);   /* local only (the DOM); a job's archive is asked once per session */
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', fromHash); else fromHash();
try { console.log('[GC] 🗄 Quarterly archive (patch QARCHIVE) — _gcQArchive.state()'); } catch (e) {}
})(window, document);
