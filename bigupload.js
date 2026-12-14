/* bigupload.js — patch BIGUPLOAD (owner 12/14: "make big plan upload, no limit").
   Plans, specs and addenda of ANY size go from this browser straight into Supabase Storage — TUS (resumable), 6 MB pieces, to
   /storage/v1/upload/resumable/sign with a short-lived signed upload token for ONE path that the staff-only server function
   /.netlify/functions/bigupload hands out (the service key never comes to the page). Used by the CRM (📢 Put on bid portal, the bid
   portal dialog, a job's 📎 Files, the Lead Inbox / bid-site 📂 Manage, the bid queue's plan upload) and by the bid site's staff screens.
     · a progress bar with % for every file, ⏸ Pause / ▶ Resume, two files at a time (the rest wait their turn)
     · a dropped connection: tried again by itself (1 s, 2 s, 4 s … 30 s; at once when the phone is back online), going on from the
       byte the file store has (HEAD → Upload-Offset)
     · a closed tab / reload: the upload address is kept in this browser (localStorage) by the file's name + size + date; the tray says
       "Unfinished — pick the same file again to finish" and picking it goes on from where it stopped (a TUS upload lives 24 hours)
     · Supabase refuses the size (413): the page says which limit and the owner's steps ("Raise the upload limit in Supabase → Storage
       settings to X GB", the bucket SQL) — see netlify/functions/_lib/bigupload.js limitHelp
   The finished file is recorded exactly like an ordinary upload:
     GCBigUpload.bid(file) → { name, size, type, fileRef }          (bid site: fileRef "staff/<yyyy-mm>/<hex>-<name>" in subportal-files)
     GCBigUpload.crm(file, opts) → { ref, name, type, size }        (CRM: ref "sb:crm-files/<64 hex>.<ext>", as window._gcStoreFile makes)
     GCBigUpload.prefetch(files, 'bid' | 'crm')                     start the big ones now (2 at a time); a later bid()/crm() of the same
                                                                    File gets the same upload
     GCBigUpload.configure({ token: async () => accessToken })     the bid site passes its own sign-in
   No timers poll the cloud: the only network calls are the upload itself. No blocking pop-ups. */
(function(root, factory){ var m = factory(root); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCBigUpload = m; })(typeof self !== 'undefined' ? self : this, function(root){
'use strict';
var CHUNK = 6 * 1024 * 1024, PAR = 2, KEY = 'gc_bigup_v1', DAY = 864e5;
var MIN = { bid: 45 * 1048576, crm: 45 * 1048576 };   /* 45 MB and under: today's upload paths, unchanged */
var NA = 'Big upload not available yet — paste a Drive/Dropbox link';
var SB_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';   /* public by design (also in index.html / the bid app) */
function s(v){ return v == null ? '' : String(v).trim(); }
function mb(n){ n = +n || 0; return n >= 1073741824 ? (Math.round(n / 1073741824 * 10) / 10) + ' GB' : (n >= 1048576 ? Math.round(n / 1048576) : Math.round(n / 1048576 * 10) / 10) + ' MB'; }
function b64(t){ if (typeof btoa === 'function') return btoa(unescape(encodeURIComponent(t))); return Buffer.from(t, 'utf8').toString('base64'); }   /* eslint-disable-line no-undef */
function fpOf(file, target){ return [target, s(file && file.name), +(file && file.size) || 0, +(file && file.lastModified) || 0].join('|'); }
function err(kind, msg, extra){ var e = new Error(msg); e.kind = kind; if (extra) for (var k in extra) e[k] = extra[k]; return e; }
function tooBig(status, text){ return status === 413 || /"statusCode"\s*:\s*"413"|payload too large|exceeded the maximum|maximum allowed size|entity too large/i.test(s(text)); }
function niceGb(size){ var want = (+size || 0) * 1.1 / 1073741824, st = [1, 2, 5, 10, 20, 50, 100, 200, 500]; for (var i = 0; i < st.length; i++) if (st[i] >= want) return st[i]; return 500; }
/* the same words as the server's limitHelp (the TUS 413 comes from Supabase, not from our function) */
function limitMsg(size, bucket){
  var g = niceGb(size), sql = "update storage.buckets set file_size_limit = null where id = '" + (bucket || 'subportal-files') + "';";
  return { gb: g, sql: sql, message: 'This file is ' + mb(size) + ' — more than Supabase lets this project store in one file. Raise the upload limit in Supabase → Storage settings to ' + g +
    ' GB (Supabase dashboard → Project Settings → Storage → Upload file size limit → ' + g + ' GB → Save; the Free plan stops at 50 MB, the Pro plan allows up to 500 GB). If it still stops, the bucket "' + (bucket || '') +
    '" has its own limit: Supabase → SQL Editor → run  ' + sql + '  (or docs/bigupload.sql). Until then, paste a Drive / Dropbox link instead.' };
}

function lsStore(){
  var ls = null; try { ls = root && root.localStorage; } catch (e) { ls = null; }
  function all(){ try { return JSON.parse(ls.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save(a){ try { ls.setItem(KEY, JSON.stringify(a)); } catch (e) {} }
  return { all: all, get: function(k){ return all()[k] || null; }, set: function(k, v){ var a = all(); a[k] = Object.assign({}, a[k] || {}, v); save(a); }, del: function(k){ var a = all(); delete a[k]; save(a); } };
}
function defaultToken(){
  try { var x = root.__GC_AUTH__ && root.__GC_AUTH__.session && root.__GC_AUTH__.session(); if (x && x.access_token) return Promise.resolve(x.access_token); } catch (e) {}
  try { var a = JSON.parse(root.localStorage.getItem('gc_auth_v1') || 'null'); if (a && a.access_token) return Promise.resolve(a.access_token); } catch (e) {}
  try { for (var i = 0; i < root.localStorage.length; i++) { var k = root.localStorage.key(i); if (/^sb-.*-auth-token$/.test(k)) { var v = JSON.parse(root.localStorage.getItem(k) || 'null'); if (v && v.access_token) return Promise.resolve(v.access_token); } } } catch (e) {}
  return Promise.resolve('');
}

/* ── the engine (tests make their own with fake fetch / store / wait) ─────────────────────────────── */
function create(o){
  o = o || {};
  var F = o.fetch || function(a, b){ return root.fetch(a, b); };
  var st = o.store || lsStore();
  var tokenFn = o.token || defaultToken;
  var apiUrl = o.apiUrl || '/.netlify/functions/bigupload';
  var anon = o.anon || SB_ANON;
  var sleep = o.wait || function(ms, job){ return new Promise(function(res){ var t = setTimeout(res, ms); if (job) job.wake = function(){ clearTimeout(t); res(); }; }); };
  var maxTries = o.retries == null ? 40 : o.retries;
  var jobs = [], listeners = [], seq = 0, memo = { bid: typeof WeakMap === 'function' ? new WeakMap() : null, crm: typeof WeakMap === 'function' ? new WeakMap() : null };
  function changed(j){ listeners.forEach(function(f){ try { f(j, jobs); } catch (e) {} }); }
  function api(body){
    return Promise.resolve(tokenFn()).then(function(tk){
      return F(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (tk || '') }, body: JSON.stringify(body), cache: 'no-store' });
    }).then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'HTTP ' + r.status }; }).then(function(j){ if (j && j.ok === false && !j.code) j.code = r.status; return j; }); },
      function(){ return { ok: false, offline: true, error: 'Cannot reach the server — check the connection.' }; });
  }
  function hd(rec, x){ return Object.assign({ 'Tus-Resumable': '1.0.0', 'x-signature': rec.token, apikey: anon }, x || {}); }
  function renew(rec, fp){
    return api({ action: 'renew', target: rec.target, path: rec.path }).then(function(r){
      if (!r || !r.ok || !r.token) throw err(r && r.offline ? 'offline' : 'denied', (r && r.error) || 'Could not renew the upload');
      rec.token = r.token; rec.tokenAt = Date.now(); st.set(fp, { token: rec.token, tokenAt: rec.tokenAt }); return rec;
    });
  }
  function head(rec){
    return F(rec.url, { method: 'HEAD', headers: hd(rec) }).then(function(r){
      if (r.status === 404 || r.status === 410) return -1;
      if (r.status === 401 || r.status === 403) return -2;
      if (!r.ok) throw err('offline', 'The file store answered ' + r.status);
      var v = +(r.headers.get('upload-offset') || 'NaN'); return isFinite(v) ? v : -1;
    });
  }
  /* one file: start (or pick up) the TUS upload and send it to the end */
  async function run(j){
    var file = j.file, size = +file.size, fp = j.fp, rec = st.get(fp), offset = 0;
    if (rec && rec.url && Date.now() - (+rec.at || 0) < DAY) {
      if (Date.now() - (+rec.tokenAt || 0) > 100 * 60e3) await renew(rec, fp);
      var h = -1; try { h = await head(rec); if (h === -2) { await renew(rec, fp); h = await head(rec); } } catch (e) { if (e.kind === 'denied') throw e; h = 0; }
      if (h >= 0) { offset = h; j.resumed = h > 0; } else { st.del(fp); rec = null; }
    } else if (rec) { st.del(fp); rec = null; }
    if (!rec || !rec.url) {
      var r = await api({ action: 'start', target: j.target, name: file.name, type: file.type || '', size: size });
      if (!r || !r.ok) {
        if (r && (r.code === 413 || r.toobig)) throw err('toobig', r.error || limitMsg(size, '').message, { limit: r.limit });
        throw err('unavailable', NA, { why: s(r && r.error), denied: !!(r && (r.code === 401 || r.code === 403)) });   /* no token: say so plainly, nothing else changes */
      }
      rec = { target: j.target, bucket: r.bucket, path: r.path, fileRef: r.fileRef, ref: r.ref, token: r.token, tokenAt: Date.now(), endpoint: r.endpoint,
        contentType: r.contentType, name: r.name, size: size, at: Date.now(), sent: 0 };
      var meta = ['bucketName ' + b64(rec.bucket), 'objectName ' + b64(rec.path), 'contentType ' + b64(rec.contentType), 'cacheControl ' + b64('3600')].join(',');
      var c = null, tries0 = 0;
      for (;;) {
        try { c = await F(rec.endpoint, { method: 'POST', headers: hd(rec, { 'Upload-Length': String(size), 'Upload-Metadata': meta, 'x-upsert': 'false' }) }); } catch (e) { c = null; }
        if (c && c.status === 201) break;
        var t0 = ''; if (c) { try { t0 = await c.text(); } catch (e) {} }
        if (c && tooBig(c.status, t0)) { var lm = limitMsg(size, rec.bucket); throw err('toobig', lm.message, { limit: { which: 'project', bucket: rec.bucket, gb: lm.gb, sql: lm.sql } }); }
        if (c && c.status >= 400 && c.status < 500) throw err('unavailable', NA, { why: 'the file store answered ' + c.status + (t0 ? ': ' + t0.slice(0, 160) : '') });
        if (++tries0 > 5) throw err('unavailable', NA, { why: 'cannot reach the file store' });
        await sleep(Math.min(30000, 1000 * Math.pow(2, tries0 - 1)), j);
      }
      var loc = c.headers.get('location'); if (!loc) throw err('error', 'The file store gave no upload address');
      try { loc = new URL(loc, rec.endpoint).href; } catch (e) {}
      rec.url = loc; st.set(fp, rec);
    }
    j.rec = rec; j.sent = offset; j.state = 'uploading'; changed(j);
    var tries = 0, auth = 0;
    while (offset < size) {
      if (j.stop) throw err('stopped', 'Paused');
      var end = Math.min(size, offset + CHUNK), piece = await file.slice(offset, end).arrayBuffer(), p = null;
      try { p = await F(rec.url, { method: 'PATCH', headers: hd(rec, { 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream' }), body: piece }); } catch (e) { p = null; }
      if (p && p.status === 204) {
        offset = +(p.headers.get('upload-offset') || end); tries = 0; auth = 0; j.firstOk = true;
        j.sent = offset; j.state = 'uploading'; j.note = ''; st.set(fp, { sent: offset }); changed(j); continue;
      }
      var tx = ''; if (p) { try { tx = await p.text(); } catch (e) {} }
      if (p && tooBig(p.status, tx)) { var lm2 = limitMsg(size, rec.bucket); throw err('toobig', lm2.message, { limit: { which: 'project', bucket: rec.bucket, gb: lm2.gb } }); }
      if (p && p.status >= 400 && p.status < 500 && offset === 0 && !j.firstOk && (auth > 0 || !(p.status === 401 || p.status === 403))) { st.del(fp); throw err('unavailable', NA, { why: 'the first piece was refused (' + p.status + ')' }); }   /* the first piece refused: the resumable path is not working here */
      if (p && (p.status === 401 || p.status === 403 || (p.status === 400 && /signature|jwt|expired|token/i.test(tx)))) {
        if (++auth > 3) throw err('denied', 'The file store refused the upload (' + p.status + ')');
        await renew(rec, fp); continue;
      }
      if (p && (p.status === 404 || p.status === 410)) { st.del(fp); throw err('error', 'The upload expired on the file store — pick the file again to start over'); }
      if (p && p.status === 409) { try { var h2 = await head(rec); if (h2 >= 0) { offset = h2; continue; } } catch (e) {} }
      if (++tries > maxTries) throw err('offline', 'The connection dropped');
      var ms = Math.min(30000, 1000 * Math.pow(2, tries - 1));
      j.state = 'retrying'; j.note = 'Connection dropped — trying again in ' + Math.round(ms / 1000) + ' s (it goes on from ' + Math.floor(offset / size * 100) + '%)'; changed(j);
      await sleep(ms, j); j.wake = null;
      if (j.stop) throw err('stopped', 'Paused');
      try { var h3 = await head(rec); if (h3 === -2) { await renew(rec, fp); h3 = await head(rec); } if (h3 >= 0) offset = h3; } catch (e) {}
    }
    st.del(fp);
    return rec;
  }
  function pump(){
    var running = jobs.filter(function(j){ return j.state === 'uploading' || j.state === 'retrying' || j.state === 'starting'; }).length;
    jobs.forEach(function(j){
      if (running >= PAR || j.state !== 'queued') return;
      running++; j.state = 'starting'; j.stop = false; changed(j);
      run(j).then(function(rec){
        j.state = 'done'; j.sent = j.size; j.rec = rec; changed(j);
        j.resolve(rec); pump();
        setTimeout(function(){ jobs = jobs.filter(function(x){ return x !== j; }); changed(null); }, o.keepDone == null ? 5000 : o.keepDone);
      }, function(e){
        if (e && e.kind === 'stopped') { j.state = 'paused'; j.note = ''; changed(j); pump(); return; }
        if (e && e.kind === 'offline') { j.state = 'paused'; j.note = 'Connection lost — ▶ Resume goes on from ' + Math.floor((j.sent || 0) / (j.size || 1) * 100) + '%'; changed(j); pump(); return; }   /* kept: the caller keeps waiting */
        j.state = 'error'; j.err = e; j.note = s(e && e.message); if (memo[j.target]) memo[j.target]['delete'](j.file); changed(j); j.reject(e); pump();
      });
    });
  }
  function add(file, target){
    target = target === 'crm' ? 'crm' : 'bid';
    var m = memo[target]; if (m && m.has(file)) return m.get(file).p;
    var j = { id: 'u' + (++seq), file: file, target: target, name: s(file && file.name) || 'file', size: +(file && file.size) || 0, sent: 0, state: 'queued', fp: fpOf(file, target) };
    j.p = new Promise(function(res, rej){ j.resolve = res; j.reject = rej; });
    j.p.catch(function(){});
    jobs.push(j); if (m) m.set(file, j);
    var old = st.get(j.fp); if (old && old.sent) { j.sent = +old.sent; j.resumed = true; }
    changed(j); pump();
    return j.p;
  }
  function pause(id){ jobs.forEach(function(j){ if (j.id === id && (j.state === 'uploading' || j.state === 'retrying' || j.state === 'starting')) { j.stop = true; if (j.wake) j.wake(); } }); }
  function resume(id){ jobs.forEach(function(j){ if (j.id === id && (j.state === 'paused' || (j.state === 'error' && !(j.err && /toobig|denied|unavailable/.test(j.err.kind))))) { if (j.state === 'error') { j.p = new Promise(function(res, rej){ j.resolve = res; j.reject = rej; }); j.p.catch(function(){}); } j.state = 'queued'; j.note = ''; j.stop = false; changed(j); } }); pump(); }
  function wakeAll(){ jobs.forEach(function(j){ if (j.state === 'retrying' && j.wake) j.wake(); if (j.state === 'paused' && /Connection lost/.test(s(j.note))) { j.state = 'queued'; j.note = ''; } }); pump(); }
  function dismiss(id){ jobs = jobs.filter(function(j){ return !(j.id === id && (j.state === 'error' || j.state === 'done')); }); changed(null); }
  function unfinished(){ var a = st.all ? st.all() : {}, out = []; Object.keys(a).forEach(function(k){ var r = a[k]; if (!r || !r.url || Date.now() - (+r.at || 0) > DAY) return; if (jobs.some(function(j){ return j.fp === k; })) return; out.push(Object.assign({ fp: k }, r)); }); return out; }
  function forget(fp){ st.del(fp); changed(null); }
  return {
    add: add, pause: pause, resume: resume, wakeAll: wakeAll, dismiss: dismiss, unfinished: unfinished, forget: forget,
    jobs: function(){ return jobs.slice(); }, on: function(f){ listeners.push(f); },
    setToken: function(f){ if (typeof f === 'function') tokenFn = f; },
    bid: function(file){ return add(file, 'bid').then(function(r){ return { name: r.name, size: +file.size, type: r.contentType, fileRef: r.fileRef }; }); },
    crm: function(file){ return add(file, 'crm').then(function(r){ return { ref: r.ref || r.fileRef, name: r.name, type: r.contentType, size: +file.size }; }); },
    prefetch: function(files, target){ target = target === 'crm' ? 'crm' : 'bid'; Array.prototype.forEach.call(files || [], function(f){ if (f && +f.size > MIN[target]) add(f, target); }); }
  };
}

/* ── the tray (the progress bars) ─────────────────────────────────────────────────────────────── */
function tray(E, D){
  var open = true, el = null;
  function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function css(){
    if (D.getElementById('gc-bigup-css')) return;
    var st = D.createElement('style'); st.id = 'gc-bigup-css'; st.setAttribute('data-gc-keep', '1');
    st.textContent = '#gc-bigup{--bu-bg:#fff;--bu-tx:#0f172a;--bu-mut:#475569;--bu-ln:#e2e8f0;--bu-tr:#e2e8f0;--bu-ok:#16a34a;--bu-warn:#b45309;--bu-bad:#b91c1c;--bu-btn:#f1f5f9;'
      + 'position:fixed;right:16px;bottom:16px;z-index:1000090;width:min(430px,calc(100vw - 32px));max-height:70vh;overflow:auto;background:var(--bu-bg);color:var(--bu-tx);border:1px solid var(--bu-ln);border-radius:14px;box-shadow:0 12px 32px rgba(15,23,42,.18);font:14px/1.4 Inter,system-ui,Arial,sans-serif;box-sizing:border-box}'
      + '@media (prefers-color-scheme:dark){#gc-bigup.gc-bu-auto{--bu-bg:#111827;--bu-tx:#f1f5f9;--bu-mut:#cbd5e1;--bu-ln:#374151;--bu-tr:#374151;--bu-btn:#1f2937}}'
      + '#gc-bigup *{box-sizing:border-box}#gc-bigup .hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border-bottom:1px solid var(--bu-ln);font-weight:700}'
      + '#gc-bigup .rw{padding:10px 14px;border-bottom:1px solid var(--bu-ln)}#gc-bigup .rw:last-child{border-bottom:0}#gc-bigup .nm{font-weight:600;word-break:break-all}'
      + '#gc-bigup .br{height:10px;border-radius:6px;background:var(--bu-tr);overflow:hidden;margin:6px 0 4px}#gc-bigup .br i{display:block;height:100%;background:var(--bu-ok);transition:width .3s}'
      + '#gc-bigup .rw[data-st=paused] .br i,#gc-bigup .rw[data-st=retrying] .br i{background:var(--bu-warn)}#gc-bigup .rw[data-st=error] .br i{background:var(--bu-bad)}'
      + '#gc-bigup .tx{font-size:12.5px;color:var(--bu-mut)}#gc-bigup .nt{font-size:12.5px;margin-top:4px;color:var(--bu-warn)}#gc-bigup .rw[data-st=error] .nt{color:var(--bu-bad)}'
      + '#gc-bigup button{font:600 13px Inter,system-ui,Arial,sans-serif;border:1px solid var(--bu-ln);background:var(--bu-btn);color:var(--bu-tx);border-radius:8px;padding:6px 12px;min-height:36px;cursor:pointer}'
      + '#gc-bigup .ac{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}#gc-bigup .x{border:0;background:transparent;min-height:32px;padding:4px 8px}'
      + '@media (max-width:520px){#gc-bigup{left:12px;right:12px;bottom:12px;width:auto}}';
    (D.head || D.body).appendChild(st);
  }
  function pctOf(j){ return j.size ? Math.min(100, Math.floor(j.sent / j.size * 100)) : 0; }
  function txOf(j){ var pct = pctOf(j);
    return j.state === 'done' ? '✓ Uploaded · ' + mb(j.size) : j.state === 'queued' ? 'Waiting its turn (2 at a time) · ' + mb(j.size) : j.state === 'starting' ? 'Starting… · ' + mb(j.size)
      : pct + '% · ' + mb(j.sent) + ' of ' + mb(j.size) + (j.resumed ? ' · resumed' : '') + (j.state === 'paused' ? ' · paused' : ''); }
  function row(j){
    var pct = pctOf(j), act = '';
    if (j.state === 'uploading' || j.state === 'retrying' || j.state === 'starting') act = '<button type="button" data-bu-act="pause" data-id="' + j.id + '">⏸ Pause</button>';
    else if (j.state === 'paused' || (j.state === 'error' && !(j.err && /toobig|denied|unavailable/.test(j.err.kind)))) act = '<button type="button" data-bu-act="resume" data-id="' + j.id + '">▶ Resume</button>';
    if (j.state === 'error' || j.state === 'done') act += '<button type="button" data-bu-act="dismiss" data-id="' + j.id + '">✕ Close</button>';
    return '<div class="rw" data-bu-row="' + j.id + '" data-st="' + j.state + '" data-sig="' + esc(sig(j)) + '"><div class="nm">' + esc(j.name) + '</div><div class="br" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="' + esc(j.name) + '"><i style="width:' + pct + '%"></i></div>'
      + '<div class="tx" data-bu-pct>' + esc(txOf(j)) + '</div>' + (j.note ? '<div class="nt" role="status">' + esc(j.note) + '</div>' : '') + (act ? '<div class="ac">' + act + '</div>' : '') + '</div>';
  }
  /* the row's look apart from the numbers: a change here rebuilds that row; otherwise only the bar and the % move (buttons stay put for a tap) */
  function sig(j){ return j.state + '|' + s(j.note) + '|' + (j.err && j.err.kind || ''); }
  function oldHtml(old){ return old.map(function(r){ var pct = r.size ? Math.floor((+r.sent || 0) / r.size * 100) : 0;
    return '<div class="rw" data-bu-old="1" data-st="paused"><div class="nm">' + esc(r.name) + '</div><div class="br"><i style="width:' + pct + '%"></i></div><div class="tx">Unfinished · ' + pct + '% of ' + mb(r.size) + ' — pick the same file again to finish it</div>'
      + '<div class="ac"><button type="button" data-bu-act="forget" data-fp="' + esc(r.fp) + '">✕ Forget</button></div></div>'; }).join(''); }
  function paint(){
    if (!D.body) return;
    var list = E.jobs(), old = E.unfinished();
    if (!list.length && !old.length) { if (el) { el.remove(); el = null; } return; }
    css();
    if (!el || !el.isConnected) {
      el = D.createElement('div'); el.id = 'gc-bigup'; el.className = 'gc-bu-auto'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Uploads');
      el.innerHTML = '<div class="hd"><span data-bu-hd></span><button type="button" class="x" data-bu-act="min"></button></div><div data-bu-list></div><div data-bu-olds></div><div class="rw tx" data-bu-keep>Keep this page open. If the connection drops it goes on by itself from where it stopped.</div>';
      D.body.appendChild(el);
      el.addEventListener('click', function(ev){ var b = ev.target.closest('button'); if (!b) return; var a = b.getAttribute('data-bu-act'), id = b.getAttribute('data-id');
        if (a === 'pause') E.pause(id); else if (a === 'resume') E.resume(id); else if (a === 'dismiss') E.dismiss(id); else if (a === 'forget') E.forget(b.getAttribute('data-fp')); else if (a === 'min') { open = !open; paint(); } });
    }
    var busy = list.filter(function(j){ return j.state !== 'done' && j.state !== 'error'; }).length;
    el.querySelector('[data-bu-hd]').textContent = '⬆ ' + (busy ? 'Uploading ' + busy + ' file' + (busy === 1 ? '' : 's') : list.length ? 'Uploads' : 'Unfinished uploads');
    var mn = el.querySelector('[data-bu-act=min]'); mn.textContent = open ? '▾' : '▸'; mn.setAttribute('aria-label', (open ? 'Hide' : 'Show') + ' uploads');
    var box = el.querySelector('[data-bu-list]'), ob = el.querySelector('[data-bu-olds]'), kp = el.querySelector('[data-bu-keep]');
    box.style.display = ob.style.display = open ? '' : 'none'; kp.style.display = open && busy ? '' : 'none';
    var ids = {};
    list.forEach(function(j, i){
      ids[j.id] = 1;
      var r = box.querySelector('[data-bu-row="' + j.id + '"]');
      if (!r || r.getAttribute('data-sig') !== sig(j)) {
        var tmp = D.createElement('div'); tmp.innerHTML = row(j); var n = tmp.firstChild;
        if (r) box.replaceChild(n, r); else box.insertBefore(n, box.children[i] || null);
        return;
      }
      var pct = pctOf(j); r.querySelector('.br i').style.width = pct + '%'; r.querySelector('.br').setAttribute('aria-valuenow', pct); r.querySelector('[data-bu-pct]').textContent = txOf(j);
    });
    Array.prototype.slice.call(box.children).forEach(function(r){ if (!ids[r.getAttribute('data-bu-row')]) r.remove(); });
    var oh = oldHtml(old); if (ob.getAttribute('data-h') !== oh) { ob.innerHTML = oh; ob.setAttribute('data-h', oh); }
  }
  var t = 0;
  E.on(function(){ if (t) return; t = setTimeout(function(){ t = 0; paint(); }, 120); });
  return { paint: paint };
}

var api = { create: create, limitMsg: limitMsg, niceGb: niceGb, MIN: MIN, CHUNK: CHUNK, fpOf: fpOf };
if (root && root.document && root.fetch) {
  var E = create({});
  var T = tray(E, root.document);
  Object.keys(E).forEach(function(k){ api[k] = E[k]; });
  api.configure = function(c){ if (c && c.token) E.setToken(c.token); };
  api.tray = T;
  try { root.addEventListener('online', function(){ E.wakeAll(); }); } catch (e) {}
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', function(){ T.paint(); }); else setTimeout(T.paint, 0);
}
return api;
});
