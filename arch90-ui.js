/* arch90-ui.js — patch ARCH90: ⚙ Admin → 📦 Restore from archive file (the Owner only; the server checks the role too).
   Rules: arch90-core.js. Top: the monthly To-Do "📦 Archive file ready — download, then confirm" — everything archived more than
   90 days ago is put into one ZIP IN THIS BROWSER (files at original quality + every record as JSON + records.csv + index.html +
   manifest.json), then VERIFIED (re-read, every SHA-256 re-computed, every record's SHA-256 compared with the server's):
     1) ⬇ Download   2) ✅ I saved it — delete from the system (a 30-day ↩ Cancel window)   3) the sweep deletes them after 30 days.
   Below: 📦 Restore from archive file — pick the whole ZIP (a pick list of what can come back) or one file from it (matched by its
   SHA-256 to the stub it left). Restored records come back still archived.
   Talks to the server only when the section opens or on a tap (no timers reach the cloud). No pop-up dialogs. */
(function(W, D){
'use strict';
if (W._gcArch90) return;
var A = W.GCArch90, QA = W.GCQArchive, JA = W.GCJobArchive; if (!A || !QA || !JA) return;
var ST0 = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST0.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function size(n){ n = +n || 0; if (n < 1024) return n + ' B'; if (n < 1048576) return (n / 1024).toFixed(0) + ' KB'; if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB'; return (n / 1073741824).toFixed(1) + ' GB'; }
function fmtDay(d){ return QA.fmtDay(d); }
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
function api(body){
  return W.fetch('/.netlify/functions/arch90', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'HTTP ' + r.status }; }); }, function(){ return { ok: false, error: 'Cannot reach the server — check the connection.' }; });
}
function hex(buf){ var u = new Uint8Array(buf), o = ''; for (var i = 0; i < u.length; i++) o += (u[i] < 16 ? '0' : '') + u[i].toString(16); return o; }
function sha256(u8){ return W.crypto.subtle.digest('SHA-256', u8).then(hex); }

/* ── styles (light colors only) ── */
function css(){
  if (D.getElementById('gca9-css')) return;
  var st = D.createElement('style'); st.id = 'gca9-css';
  st.textContent = '.gca9{font:14px/1.5 Inter,-apple-system,Segoe UI,Arial,sans-serif;color:#1f2937;max-width:100%;overflow-wrap:anywhere}.gca9 p{margin:0 0 8px;color:#475569}.gca9 h3{font-size:15px;margin:0 0 6px}.gca9 h4{font-size:14px;margin:14px 0 6px}' +
    '.gca9-card{border:1px solid #e2dccd;border-radius:12px;padding:12px 14px;margin:10px 0;background:#fff}.gca9-card.todo{border-color:#fcd34d;background:#fffbeb}.gca9-card.ok{border-color:#86efac;background:#f0fdf4}.gca9-card.bad{border-color:#fca5a5;background:#fef2f2}' +
    '.gca9-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0}.gca9-b{min-height:40px;border:1px solid #d6d3c4;background:#fff;color:#334155;border-radius:8px;padding:6px 12px;font:600 13.5px Inter,Arial,sans-serif;cursor:pointer}' +
    '.gca9-b.go{background:#15803d;border-color:#15803d;color:#fff}.gca9-b.pri{background:#b45309;border-color:#b45309;color:#fff}.gca9-b.red{color:#b91c1c;border-color:#fca5a5}.gca9-b[disabled]{opacity:.45;cursor:not-allowed}' +
    '.gca9-steps{margin:6px 0 0;padding:0;list-style:none}.gca9-steps li{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px dashed #e5e7eb}.gca9-steps li:first-child{border-top:0}.gca9-n{flex:0 0 26px;height:26px;border-radius:50%;background:#fde68a;color:#78350f;font-weight:700;display:flex;align-items:center;justify-content:center}.gca9-steps li.done .gca9-n{background:#bbf7d0;color:#14532d}.gca9-steps li>div{flex:1;min-width:0}' +
    '.gca9-mut{color:#64748b;font-size:12.5px}.gca9-big{font-size:16px;font-weight:700;margin:2px 0 6px}.gca9-bar{height:8px;border-radius:99px;background:#e2e8f0;overflow:hidden;margin:6px 0}.gca9-bar i{display:block;height:100%;background:#16a34a}' +
    '.gca9-list{margin:4px 0 0;padding:0 0 0 18px;font-size:13px}.gca9-list li{margin:2px 0}.gca9-pick{list-style:none;padding:0;margin:6px 0}.gca9-pick li{display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-top:1px solid #f1f5f9}.gca9-pick input{margin-top:3px;width:18px;height:18px}' +
    '.gca9-pill{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11.5px;font-weight:700;background:#f1f5f9;color:#475569;margin-left:4px}.gca9-drop{display:block;border:2px dashed #d6d3c4;border-radius:12px;padding:14px;text-align:center;background:#fafaf7;cursor:pointer;margin:6px 0}.gca9-drop input{display:block;margin:8px auto 0;max-width:100%}' +
    '.gca9-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:640px){.gca9-grid{grid-template-columns:1fr}.gca9-b{flex:1 1 auto}}';
  D.head.appendChild(st);
}

/* ── state ── */
var S = { v: null, err: '', busy: '', B: null, pick: null, msg: '' };
var BOX = null;
function load(){ S.busy = 'load'; paint();
  return api({ action: 'state' }).then(function(r){ S.busy = ''; if (!r || !r.ok) { S.err = (r && r.error) || 'Could not load.'; S.v = null; } else { S.err = ''; S.v = r; } paint(); return r; }); }

/* ── the ZIP writer (Blob parts ≤ 2 GB) and reader ── */
function Writer(partMax){
  var parts = [], cur = null;
  function open(){ cur = { chunks: [], plan: QA.zipPlan() }; }
  function close(){ if (!cur || !cur.plan.count()) return; cur.chunks = cur.chunks.concat(cur.plan.finish()); parts.push(new Blob(cur.chunks, { type: 'application/zip' })); cur = null; }
  open();
  return { add: function(path, data, n, crc){ var need = 76 + 2 * QA.utf8(path).length + n; if (cur.plan.count() && cur.plan.size() + need + 65536 > partMax) { close(); open(); } cur.chunks.push(cur.plan.header(path, n, crc), data); return parts.length; },
    close: function(){ close(); return parts; } };
}
function reader(blobs){
  var idx = null;
  function index(){ if (idx) return Promise.resolve(idx); var map = {}, list = [];
    return blobs.reduce(function(p, b, n){ return p.then(function(){ var tail = Math.min(b.size, 65557);
      return b.slice(b.size - tail).arrayBuffer().then(function(ab){ var end = QA.readEnd(new Uint8Array(ab)); if (!end) throw new Error('not a ZIP file'); return b.slice(end.cdOff, end.cdOff + end.cdSize).arrayBuffer(); })
        .then(function(cd){ QA.readCentral(new Uint8Array(cd)).forEach(function(e){ e.part = n; map[e.path] = e; list.push({ path: e.path, size: e.size, part: n }); }); }); }); }, Promise.resolve())
      .then(function(){ idx = { map: map, list: list }; return idx; }); }
  return { entries: function(){ return index().then(function(x){ return x.list; }); },
    read: function(path){ return index().then(function(x){ var e = x.map[path]; if (!e) throw new Error('not in the ZIP: ' + path); if (e.method) throw new Error('compressed entries are not read here: ' + path); var b = blobs[e.part];
      return b.slice(e.off, e.off + 30).arrayBuffer().then(function(h){ var st = e.off + QA.dataStart(new Uint8Array(h)); return b.slice(st, st + e.size).arrayBuffer(); }).then(function(ab){ return new Uint8Array(ab); }); }); },
    has: function(path){ return index().then(function(x){ return !!x.map[path]; }); } };
}
function bytesOf(it){
  if (it.inline) { var w = JA.where(it.rec || {}), m = /^data:([^,;]*)(;base64)?,([\s\S]*)$/.exec(s(w.value)); if (!m) return Promise.resolve(null);
    var u8; if (m[2]) { var bin = atob(m[3]); u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); } else u8 = QA.utf8(decodeURIComponent(m[3])); return Promise.resolve(u8); }
  if (!it.ref || typeof W._gcFileBlob !== 'function') return Promise.resolve(null);
  return Promise.resolve(W._gcFileBlob(it.ref)).then(function(b){ return b ? b.arrayBuffer().then(function(ab){ return new Uint8Array(ab); }) : null; }).catch(function(){ return null; });
}

/* ── make → verify → report ── */
function make(){
  var v = S.v, run = v && v.run; if (!run || S.B) return Promise.resolve();
  var B = S.B = { phase: 'scope', note: 'Reading what is archived…', done: 0, total: 0, parts: [], downloaded: {} }; paint();
  var sc, W8 = Writer(2000 * 1048576), files = [], out = [], gen = [];
  return api({ action: 'scope', runId: run.runId }).then(function(r){
    if (!r || !r.ok) throw new Error((r && r.error) || 'could not read the archive list');
    sc = r; B.total = sc.items.length; B.phase = 'zip'; B.name = sc.zip;
    var chain = Promise.resolve();
    sc.items.forEach(function(it){ chain = chain.then(function(){
      var u8 = QA.utf8(A.canon(it.rec)), crc = QA.crc32(u8), o = { key: it.key, id: it.id, recSha: '', fileSha: '', fileMissing: false };
      return sha256(u8).then(function(h){ o.recSha = h; files.push({ path: it.recPath, sha256: h, size: u8.length, part: W8.add(it.recPath, u8, u8.length, crc), kind: 'generated', src: it.key, id: it.id }); })
        .then(function(){ if (!it.path) return; return bytesOf(it).then(function(fb){ if (!fb) { o.fileMissing = true; return; }
          return sha256(fb).then(function(h){ o.fileSha = h; files.push({ path: it.path, sha256: h, size: fb.length, part: W8.add(it.path, fb, fb.length, QA.crc32(fb)), kind: 'file', src: it.key, id: it.id, ref: it.ref || '' }); }); }); })
        .then(function(){ out.push(o); B.done++; B.note = 'Putting into the ZIP… ' + B.done + ' / ' + B.total; paint(); }); }); });
    return chain;
  }).then(function(){
    var byId = {}; out.forEach(function(o){ byId[o.key + ':' + o.id] = o; });
    var its = sc.items.map(function(it){ var o = byId[it.key + ':' + it.id] || {}; var x = Object.assign({}, it, { recSha: o.recSha, fileSha: o.fileSha, fileMissing: o.fileMissing }); return x; });
    gen.push(['records.json', JSON.stringify(its, null, 1)], ['records.csv', A.recordsCsv(its)], ['index.html', A.indexHtml({ name: sc.zip, items: its, builtAt: sc.builtAt, by: sc.by })]);
    return gen.reduce(function(p, g){ return p.then(function(){ var u8 = QA.utf8(g[1]); return sha256(u8).then(function(h){ files.push({ path: g[0], sha256: h, size: u8.length, part: W8.add(g[0], u8, u8.length, QA.crc32(u8)), kind: 'generated' }); }); }); }, Promise.resolve())
      .then(function(){ var M = QA.manifest({ name: sc.zip, kind: 'arch90', qid: sc.runId, builtAt: sc.builtAt, by: sc.by, counts: A.countsOf(its), files: files });
        M.items = its.map(function(it){ return { key: it.key, kind: it.kind, id: it.id, name: it.name, day: it.day, parent: it.parent, path: it.path || '', recPath: it.recPath, recSha: it.recSha, fileSha: it.fileSha || '', fileMissing: !!it.fileMissing }; });
        var mt = QA.utf8(JSON.stringify(M)); W8.add('manifest.json', mt, mt.length, QA.crc32(mt));
        var blobs = W8.close(); B.parts = blobs.map(function(b, i){ return { blob: b, size: b.size, name: blobs.length > 1 ? sc.zip.replace(/\.zip$/, '-part' + (i + 1) + '-of-' + blobs.length + '.zip') : sc.zip }; });
        B.phase = 'verify'; B.note = 'Checking the ZIP (every SHA-256)…'; paint();
        return QA.verify(M, reader(blobs), sha256, null).then(function(rep){
          var miss = out.filter(function(o){ return o.fileMissing; }).length;
          sc.items.forEach(function(it){ var o = byId[it.key + ':' + it.id]; if (!o || o.recSha !== it.recSha) rep.problems.push({ what: 'the record in the ZIP is not the CRM’s record', path: it.recPath }); });
          rep.ok = !rep.problems.length; rep.missing = miss;
          var zipSha = blobs.length === 1 && blobs[0].size < 300 * 1048576 ? blobs[0].arrayBuffer().then(function(ab){ return sha256(new Uint8Array(ab)); }) : Promise.resolve('');
          return zipSha.then(function(zs){ return api({ action: 'report', runId: sc.runId, report: { ok: rep.ok, files: rep.files, problems: rep.problems.slice(0, 200), missing: miss }, items: out, size: blobs.reduce(function(t, b){ return t + b.size; }, 0), zipSha: zs }); })
            .then(function(r){ B.phase = 'done'; B.ok = !!(r && r.ok && r.verified); B.problems = arr(r && r.problems).length ? r.problems : rep.problems; B.missing = miss; B.files = rep.files; B.items = sc.items.length; return load(); });
        }); });
  }).catch(function(e){ B.phase = 'failed'; B.err = s(e && e.message || e); paint(); });
}
function download(i){ var B = S.B, p = B && B.parts[i]; if (!p) return; var u = URL.createObjectURL(p.blob), a = D.createElement('a'); a.href = u; a.download = p.name; a.setAttribute('data-gc-keep', '1'); D.body.appendChild(a); a.click(); later(function(){ try { URL.revokeObjectURL(u); a.remove(); } catch (e) {} }, 60000);
  B.downloaded[i] = 1; paint();
  if (B.parts.every(function(x, n){ return B.downloaded[n]; })) api({ action: 'downloaded', runId: S.v.run.runId }).then(function(r){ if (r && r.ok) load(); else { S.msg = '⛔ ' + s(r && r.error); paint(); } }); }
function confirmSaved(){ var run = S.v && S.v.run; if (!run) return; api({ action: 'confirm', runId: run.runId }).then(function(r){ S.msg = r && r.ok ? '✅ Saved. The items leave the CRM on ' + fmtDay(r.removeOn) + ' — ↩ Cancel until then.' : '⛔ ' + s(r && r.error); S.B = null; load(); }); }
function cancelRun(){ var run = S.v && S.v.run; if (!run) return; api({ action: 'cancel', runId: run.runId }).then(function(r){ S.msg = r && r.ok ? '↩ Cancelled — nothing is deleted.' : '⛔ ' + s(r && r.error); S.B = null; load(); }); }
function makeNow(){ api({ action: 'make' }).then(function(r){ S.msg = r && r.ok ? (r.empty ? 'Nothing is archived 90+ days ago — no file is needed.' : '') : '⛔ ' + s(r && r.error); load(); }); }

/* ── restore ── */
function showBack(key, rec){   /* the page lists: the record shows at once (still archived) */
  if (!rec) return; try { if (typeof W._gcClearTombstone === 'function') W._gcClearTombstone(key, rec.id); } catch (e) {}
  var L = A.LIST_OF[key], set = L && L.setter && W[L.setter];
  try { if (typeof set === 'function') set(function(l){ l = arr(l); return l.some(function(x){ return x && String(x.id) === String(rec.id); }) ? l : l.concat([rec]); }); } catch (e) {}
}
function putFile(h, u8){   /* a file's bytes back into storage — the server checks the SHA-256 before and after */
  return api({ action: 'restore-sign', runId: h.runId, key: h.key, id: h.id, sha256: h.fileSha }).then(function(r){
    if (!r || !r.ok) return r || { ok: false };
    var up = r.inStorage ? Promise.resolve({ ok: true }) : W.fetch(r.url, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: new Blob([u8]) }).then(function(x){ return { ok: x.ok }; }, function(){ return { ok: false }; });
    return up.then(function(u){ if (!u.ok) return { ok: false, error: 'The upload did not go through.' }; return api({ action: 'restore-done', runId: h.runId, key: h.key, id: h.id }); });
  }).then(function(r){ if (r && r.ok && r.rec) showBack(r.key, r.rec); return r; });
}
function putRecord(h, text){ return api({ action: 'restore-rec', runId: h.runId, key: h.key, id: h.id, text: text }).then(function(r){ if (r && r.ok) showBack(r.key, r.rec); return r; }); }
function say(t){ S.msg = t; paint(); }
function oneFile(file){
  say('Checking ' + esc(file.name) + '…');
  return file.arrayBuffer().then(function(ab){ var u8 = new Uint8Array(ab); return sha256(u8).then(function(h){ return api({ action: 'find', sha: [h] }).then(function(r){
    var hit = arr(r && r.hits)[0]; if (!hit) return say('⛔ ' + esc(file.name) + ' does not match anything deleted by an archive file (its SHA-256 is not in any stub).');
    if (hit.recSha === h) { if (hit.recordBack) return say('ℹ ' + esc(hit.name) + ' is already back.'); return putRecord(hit, QA.utf8d(u8)).then(function(x){ say(x && x.ok ? '✅ ' + esc(hit.name) + ' is back (archived) — SHA-256 matches.' : '⛔ ' + esc(s(x && x.error))); }); }
    if (hit.fileBack) return say('ℹ The file of ' + esc(hit.name) + ' is already back.');
    return putFile(hit, u8).then(function(x){ say(x && x.ok ? '✅ ' + esc(hit.name) + ' is back on its ' + (hit.key === 'projectDocs' || hit.key === 'gc_photos' ? 'job' : 'record') + ' (archived) — SHA-256 matches.' : '⛔ ' + esc(s(x && x.error))); });
  }); }); }).catch(function(e){ say('⛔ Could not read the file: ' + esc(s(e && e.message))); });
}
function wholeZip(blobs){
  say('Reading ' + esc(blobs.map(function(b){ return b.name; }).join(', ')) + '…');
  var R = reader(blobs);
  return R.read('manifest.json').then(function(u8){ var M = JSON.parse(QA.utf8d(u8)); if (M.kind !== 'arch90') throw new Error('this is not a 📦 archive file');
    var shas = []; arr(M.items).forEach(function(it){ shas.push(it.recSha); if (it.fileSha) shas.push(it.fileSha); });
    return api({ action: 'find', sha: shas }).then(function(r){ var hits = {}; arr(r && r.hits).forEach(function(h){ hits[h.key + ':' + h.id] = h; });
      S.pick = { R: R, zip: M.name, items: arr(M.items).map(function(it){ return Object.assign({}, it, { hit: hits[it.key + ':' + it.id] || null }); }) }; S.msg = ''; paint(); }); })
    .catch(function(e){ say('⛔ Could not read the ZIP: ' + esc(s(e && e.message))); });
}
function restorePicked(){
  var P = S.pick; if (!P) return; var ids = [].slice.call(BOX.querySelectorAll('[data-a9-pick]:checked')).map(function(i){ return i.getAttribute('data-a9-pick'); });
  if (!ids.length) return say('Tick what to bring back first.');
  var back = 0, bad = [], chain = Promise.resolve();
  ids.forEach(function(k){ var it = P.items.filter(function(x){ return x.key + ':' + x.id === k; })[0], h = it && it.hit; if (!h) return;
    chain = chain.then(function(){ say('Putting back ' + esc(it.name) + '…');
      var rec = h.recordBack ? Promise.resolve({ ok: true }) : P.R.read(it.recPath).then(function(u8){ return putRecord(h, QA.utf8d(u8)); });
      return rec.then(function(x){ if (!x || !x.ok) { bad.push(it.name + ': ' + s(x && x.error)); return; }
        if (!it.path || !h.hasFile || h.fileBack) { back++; return; }
        return P.R.read(it.path).then(function(u8){ return putFile(Object.assign({}, h, { recordBack: true }), u8); }).then(function(y){ if (y && y.ok) back++; else bad.push(it.name + ' (file): ' + s(y && y.error)); });
      }).catch(function(e){ bad.push(it.name + ': ' + s(e && e.message)); }); }); });
  return chain.then(function(){ W._gcArch90.lastRestore = { back: back, bad: bad }; S.pick = null; say((back ? '✅ ' + back + ' item(s) back (still archived), each SHA-256 checked.' : 'Nothing was put back.') + (bad.length ? '<br>' + bad.slice(0, 8).map(esc).join('<br>') : '')); });
}

/* ── the section ── */
var STATE_TXT = { due: 'ready to make', verified: 'verified — download it', failed: 'problems found', scheduled: 'deleting after 30 days', removed: 'deleted (stubs kept)', cancelled: 'cancelled' };
function todoCard(){
  var v = S.v, run = v.run, B = S.B;
  if (!run) return '<div class="gca9-card"><h3>📦 Archive file</h3><p data-a9-none>No archive file is waiting. ' + (v.ready ? '<b>' + v.ready + '</b> archived item(s) are older than 90 days.' : 'Nothing has been archived for more than 90 days.') + ' A new file is made on the 1st of each month.</p>' +
    '<div class="gca9-row"><button type="button" class="gca9-b pri" data-a9="make"' + (v.ready ? '' : ' disabled') + '>📦 Make it now</button></div></div>';
  var st = run.state, c = run.counts || {}, made = st === 'verified' || st === 'scheduled', dl = !!run.downloadedAt, sched = st === 'scheduled';
  var what = A.LISTS.filter(function(l){ return c[l.key]; }).map(function(l){ return c[l.key] + ' ' + l.label.toLowerCase(); }).join(' · ');
  var h = '<div class="gca9-card todo" data-a9-todo><h3>📦 Archive file ready — download, then confirm</h3>' +
    '<p><b>' + esc(run.zip) + '</b> · ' + (run.items || 0) + ' item(s) archived more than 90 days ago' + (what ? ' — ' + esc(what) : '') + (c.files ? ' · ' + c.files + ' file(s)' : '') + ' <span class="gca9-pill">' + esc(STATE_TXT[st] || st) + '</span></p><ol class="gca9-steps">';
  /* step 1 — make + verify + download */
  var s1 = '';
  if (B && B.phase && B.phase !== 'done' && B.phase !== 'failed') s1 = '<div class="gca9-bar"><i style="width:' + (B.total ? Math.round(B.done / B.total * 100) : 4) + '%"></i></div><div class="gca9-mut" data-a9-progress>' + esc(B.note) + '</div>';
  else if (B && B.phase === 'failed') s1 = '<p>⛔ ' + esc(B.err) + '</p><button type="button" class="gca9-b" data-a9="build">Try again</button>';
  else if (st === 'due' || st === 'failed') s1 = (run.report && !run.report.ok ? '<p data-a9-problems>' + esc(run.report.summary) + '</p><ul class="gca9-list">' + arr(run.report.problems).slice(0, 20).map(function(p){ return '<li>' + esc(p.what) + (p.path ? ' — <span class="gca9-mut">' + esc(p.path) + '</span>' : '') + '</li>'; }).join('') + '</ul>' : '') +
    '<button type="button" class="gca9-b pri" data-a9="build">📦 Make the file</button> <span class="gca9-mut">Built and checked here, on this computer.</span>';
  else if (made) { var R = run.report || {};
    s1 = '<div class="gca9-big" data-a9-summary>' + esc(R.summary || '') + '</div>' + (R.missing ? '<p class="gca9-mut">' + R.missing + ' record(s) had no stored file — their record is in the ZIP.</p>' : '');
    if (B && B.parts && B.parts.length) s1 += '<div class="gca9-row">' + B.parts.map(function(p, i){ return '<button type="button" class="gca9-b' + (B.downloaded[i] ? '' : ' go') + '" data-a9-dl="' + i + '">⬇ ' + esc(p.name) + ' (' + size(p.size) + ')' + (B.downloaded[i] ? ' ✓' : '') + '</button>'; }).join('') + '</div>';
    else if (!dl && !sched) s1 += '<button type="button" class="gca9-b" data-a9="build">📦 Make the file again to download it</button>';
    if (dl) s1 += '<div class="gca9-mut">⬇ Downloaded ' + esc(fmtDay(run.downloadedAt)) + '</div>'; }
  h += '<li class="' + (dl ? 'done' : '') + '"><span class="gca9-n">1</span><div><b>⬇ Download</b> — keep it on the company computer.<div>' + s1 + '</div></div></li>';
  /* step 2 — I saved it */
  h += '<li class="' + (sched ? 'done' : '') + '"><span class="gca9-n">2</span><div><b>✅ I saved it — delete from the system</b>' +
    (sched ? '<div>Confirmed ' + esc(fmtDay(run.confirmedAt)) + (run.confirmedBy ? ' by ' + esc(run.confirmedBy) : '') + '.</div>' :
      '<div class="gca9-row"><button type="button" class="gca9-b go" data-a9="confirm"' + (st === 'verified' && dl ? '' : ' disabled') + '>✅ I saved it — delete from the system</button></div><div class="gca9-mut">Starts a 30-day window; ↩ Cancel any time before it ends.</div>') + '</div></li>';
  /* step 3 — the 30 days */
  h += '<li><span class="gca9-n">3</span><div><b>🗑 Deleted after 30 days</b>' + (sched ? '<div data-a9-removeon>The files leave storage and the records leave the lists on <b>' + esc(fmtDay(run.removeOn)) + '</b>. A small stub stays for each so it can be restored.</div>' : '<div class="gca9-mut">Each item is checked again first (still archived 90+ days, nothing open, unchanged).</div>') +
    '<div class="gca9-row"><button type="button" class="gca9-b red" data-a9="cancel">↩ Cancel</button></div></div></li>';
  return h + '</ol></div>';
}
function restoreCard(){
  var h = '<div class="gca9-card" data-a9-restore><h3>📦 Restore from archive file</h3><p>Pick the whole ZIP to choose what comes back, or one file from it. Each one is matched by its SHA-256 fingerprint to what it left behind, and goes back to its job or record — still archived.</p>' +
    '<div class="gca9-grid"><label class="gca9-drop">🗂 <b>The whole ZIP</b><br><span class="gca9-mut">GrayCo-Archived-….zip (all parts)</span><input type="file" accept=".zip,application/zip" multiple data-a9-zip></label>' +
    '<label class="gca9-drop">📄 <b>One file from it</b><br><span class="gca9-mut">a document, photo or record (.json)</span><input type="file" data-a9-one></label></div>';
  var P = S.pick;
  if (P) { var can = P.items.filter(function(it){ return it.hit && !(it.hit.recordBack && (!it.hit.hasFile || it.hit.fileBack)); });
    h += '<h4>' + esc(P.zip) + ' — ' + P.items.length + ' item(s)</h4>' + (can.length ? '' : '<p data-a9-nothing>Nothing in this ZIP is waiting to come back (still in the CRM, or already restored).</p>') +
      '<ul class="gca9-pick" data-a9-picklist>' + P.items.map(function(it){ var h2 = it.hit, k = it.key + ':' + it.id, ok = can.indexOf(it) >= 0;
        return '<li><input type="checkbox" data-a9-pick="' + esc(k) + '"' + (ok ? '' : ' disabled') + ' id="a9p-' + esc(k) + '"><label for="a9p-' + esc(k) + '"><b>' + esc(it.name) + '</b> <span class="gca9-pill">' + esc((A.LIST_OF[it.key] || {}).label || it.key) + '</span><br><span class="gca9-mut">archived since ' + esc(fmtDay(it.day)) + (it.path ? ' · with file' : '') + ' · ' + (h2 ? (h2.recordBack && (!h2.hasFile || h2.fileBack) ? 'already back' : 'deleted — can come back') : 'still in the CRM') + '</span></label></li>'; }).join('') + '</ul>' +
      (can.length ? '<div class="gca9-row"><button type="button" class="gca9-b" data-a9="pickall">Tick all</button><button type="button" class="gca9-b go" data-a9="restore">↩ Restore selected</button></div>' : ''); }
  return h + '<p data-a9-msg>' + S.msg + '</p></div>';
}
function paint(){
  if (!BOX || !BOX.isConnected) return; css();
  var v = S.v, h = '<div class="gca9" data-a9-root>';
  h += '<p>Anything <b>archived</b> for more than 90 days goes into one ZIP each month (files, every record as JSON/CSV and an index page). After you save it and confirm, the items leave the CRM 30 days later. Never included: open or unpaid money, ⭐ Keep for marketing, open warranty claims, anything archived less than 90 days ago.</p>';
  if (!v) { BOX.innerHTML = h + '<p>' + esc(S.busy ? 'Loading…' : S.err || 'Could not load.') + '</p>' + (S.err ? '' : '') + '</div>'; return; }
  h += todoCard() + restoreCard();
  if (arr(v.kept).length) h += '<details><summary class="gca9-mut">Kept in the CRM (' + v.kept.length + ')</summary><ul class="gca9-list">' + v.kept.map(function(k){ return '<li>' + esc(k.name) + ' — <span class="gca9-mut">' + esc(k.why) + '</span></li>'; }).join('') + '</ul></details>';
  if (arr(v.log).length) h += '<details><summary class="gca9-mut">🕘 History</summary><ul class="gca9-list">' + v.log.map(function(g){ return '<li>' + esc(fmtDay(g.at)) + ' — ' + esc(g.what) + '</li>'; }).join('') + '</ul></details>';
  BOX.innerHTML = h + '</div>';
}
function onClick(e){
  var t = e.target && e.target.closest ? e.target : null; if (!t) return; var b = t.closest('[data-a9]'), dl = t.closest('[data-a9-dl]');
  if (dl) { download(+dl.getAttribute('data-a9-dl')); return; }
  if (!b || b.disabled) return; var a = b.getAttribute('data-a9');
  if (a === 'make') makeNow(); else if (a === 'build') { S.B = null; make(); } else if (a === 'confirm') { b.disabled = true; confirmSaved(); } else if (a === 'cancel') { b.disabled = true; cancelRun(); }
  else if (a === 'restore') { b.disabled = true; restorePicked(); } else if (a === 'pickall') [].forEach.call(BOX.querySelectorAll('[data-a9-pick]:not([disabled])'), function(i){ i.checked = true; });
}
function onChange(e){ var t = e.target; if (!t || !t.files || !t.files.length) return;
  if (t.hasAttribute('data-a9-zip')) wholeZip([].slice.call(t.files)); else if (t.hasAttribute('data-a9-one')) oneFile(t.files[0]); }
function render(box){
  BOX = box; css();
  if (!box.__gca9) { box.__gca9 = true; box.addEventListener('click', onClick); box.addEventListener('change', onChange); }
  paint(); load();
}

/* ── ⚙ Admin section ── */
var tries = 0;
function addSection(){
  if (typeof W._gcAdmAddSection !== 'function') { if (++tries < 40) later(addSection, 1000); return; }
  W._gcAdmAddSection({ id: 'arch90', after: 'qarchive', ic: '📦', t: 'Restore from archive file', d: 'Archived 90+ days → one verified ZIP a month, then deleted after 30 days; put things back from it (the Owner)', render: render,
    count: function(){ var r = S.v && S.v.run; return r ? (STATE_TXT[r.state] || '') : ''; } });
}
var hashTries = 0;
function fromHash(){ try { if (!/gcadm=arch90/.test(W.location.hash)) return; if (W._gcAdm && typeof W._gcAdm.open === 'function' && W._gcAdm.state().admin) { W._gcAdm.open('arch90'); return; } if (++hashTries < 20) later(fromHash, 1500); } catch (e) {} }
W._gcArch90 = { render: render, load: load, make: make, oneFile: oneFile, wholeZip: wholeZip, restorePicked: restorePicked, reader: reader,
  state: function(){ var B = S.B; return { run: S.v && S.v.run, phase: B && B.phase, ok: B && B.ok, parts: B ? arr(B.parts).map(function(p){ return { name: p.name, size: p.size }; }) : [], pick: S.pick ? S.pick.items.length : 0 }; },
  _parts: function(){ return S.B ? S.B.parts : []; } };
addSection();
W.addEventListener('hashchange', fromHash);
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', fromHash); else fromHash();
try { console.log('[GC] 📦 90-day archive file (patch ARCH90) — _gcArch90.state()'); } catch (e) {}
})(window, document);
