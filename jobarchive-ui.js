/* jobarchive-ui.js — patch JOBARCHIVE: the CRM page side of the quarterly archive of finished jobs' FILES into the company Google
   Drive (owner 12/14, revised).
   · 💎 → 📦 Archive (Admins and the office; approving / "Archive this job now" / Try again: Admins; 🔌 Connect Google Drive: Owners —
     by role): the Drive connection, Waiting for approval (the quarter's batch: jobs, file counts, sizes; hold a job back; ✅ Approve),
     Upcoming (the date each job becomes eligible; 📦 Archive this job now past 3 months with nothing open), Working, Archived (with
     the Drive folder), Skipped (with the reasons) and the history. Drive not connected → "Connect Google Drive"; nothing is archived.
   · On a job page: one line under Files & Docs — when its files leave the CRM, or "Archived <date> — Google Drive" with 📁 Drive
     folder (staff only), ♻ Restore (the job ZIP uploaded, or pulled straight from Drive; matched through manifest.csv, each file back
     in its folder; or single files back into their records).
   · Marks: once a job is archived, an Admin / office session marks its file records (projectDocs.fileArchive = { at, note, link,
     kept }) through the page's own save path; the records (name, folder, size, who / when) are never removed. Portal papers stay in
     CRM storage (kept: true) and still open.
   Talks to the server only when 📦 Archive opens or a job is opened (once per job per session); the 1.5 s paint is local only.
   No pop-up dialogs. Console: _gcJobArchive.state() */
(function(W, D){
'use strict';
if (W._gcJobArchive) return;
var C = W.GCJobArchive; if (!C) return;
var SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC job archive]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} var t = D.createElement('div'); t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); t.textContent = m;
  t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483600;background:#1f2937;color:#fff;padding:10px 16px;border-radius:10px;font:14px/1.4 Inter,Arial,sans-serif;max-width:calc(100vw - 32px)'; D.body.appendChild(t); later(function(){ t.remove(); }, 5000); }
function day(v){ var x = C.ymd(v); if (!x) return '—'; var d = new Date(x + 'T12:00:00Z'); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); }

/* ── who (roles, never names) ── */
function role(){ try { if (W._gcRP && typeof W._gcRP.role === 'function') { var r = s(W._gcRP.role()); if (r) return r; } } catch (e) {} try { var m = W._gcMeNow || (typeof W._gcMeUser === 'function' ? W._gcMeUser() : null); return s(m && m.role); } catch (e) { return ''; } }
function isAdmin(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} return /^admin/i.test(role()); }
function isOffice(){ try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {} return /^office/i.test(role()); }
function isPm(){ return /project manager|\bpm\b|\bapm\b|assistant p/i.test(role()); }
function staffOk(){ return isAdmin() || isOffice(); }
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
function api(body, fn){
  return W.fetch('/.netlify/functions/' + (fn || 'jobarchive'), { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'HTTP ' + r.status }; }); }, function(){ return { ok: false, error: 'Cannot reach the server — check the connection.' }; });
}

/* ── styles (light; no navy) ── */
function css(){
  if (D.getElementById('gcja-css')) return;
  var st = D.createElement('style'); st.id = 'gcja-css';
  st.textContent = '#gcja-page{position:fixed;inset:0;z-index:2147483000;background:#f6f7f9;color:#14202e;overflow:auto;font:14px/1.5 Inter,-apple-system,Segoe UI,Arial,sans-serif}' +
    '#gcja-page .wrap{max-width:1100px;margin:0 auto;padding:16px}#gcja-page header{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}#gcja-page h1{font-size:20px;margin:0;flex:1 1 auto}' +
    '#gcja-page .sub{color:#5b6573;font-size:13px;margin:0 0 14px}#gcja-page section{background:#fff;border:1px solid #e3e6ea;border-radius:12px;padding:12px 14px;margin:0 0 14px}' +
    '#gcja-page h2{font-size:15px;margin:0 0 8px;display:flex;align-items:center;gap:8px}#gcja-page h2 .n{background:#eef2f6;border-radius:999px;padding:0 8px;font-size:12px;color:#334155}' +
    '#gcja-page table{width:100%;border-collapse:collapse;font-size:13px}#gcja-page th{text-align:left;font-size:11px;text-transform:uppercase;color:#64748b;padding:6px;border-bottom:1px solid #e3e6ea}#gcja-page td{padding:7px 6px;border-bottom:1px solid #f0f2f4;vertical-align:top}' +
    '#gcja-page .empty{color:#64748b;font-size:13px}#gcja-page .why{color:#9a3412;font-size:12.5px}#gcja-page .ok{color:#166534}#gcja-page .mut{color:#64748b;font-size:12.5px}' +
    '.gcja-b{min-height:36px;border:1px solid #d6dbe3;background:#fff;color:#1f2937;border-radius:8px;padding:6px 12px;font:600 13px Inter,Arial,sans-serif;cursor:pointer}.gcja-b.pri{background:#b45309;border-color:#b45309;color:#fff}.gcja-b.go{background:#15803d;border-color:#15803d;color:#fff}.gcja-b:disabled{opacity:.55;cursor:default}' +
    '.gcja-card{border:2px solid #f59e0b;background:#fffbeb;border-radius:12px;padding:12px 14px}.gcja-card .acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}' +
    '.gcja-pill{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11.5px;font-weight:700;background:#eef2f6;color:#334155;white-space:nowrap}.gcja-pill.g{background:#dcfce7;color:#166534}.gcja-pill.a{background:#fef3c7;color:#92400e}.gcja-pill.r{background:#fee2e2;color:#991b1b}' +
    '#gcja-page .drv{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#gcja-page .drv.ok{background:#f0fdf4;border-color:#bbf7d0}#gcja-page .drv.off{background:#fff7ed;border-color:#fdba74}#gcja-page .drv .mut{flex:1 1 100%}' +
    '#gcja-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0;padding:8px 12px;border-radius:10px;background:#f1f5f9;border:1px solid #e2e8f0;font:13px/1.45 Inter,Arial,sans-serif;color:#1f2937}#gcja-bar span{flex:1 1 240px;min-width:0;overflow-wrap:anywhere}#gcja-bar.arc{background:#f5f3ff;border-color:#ddd6fe}' +
    '#gcja-modal{position:fixed;inset:0;z-index:2147483300;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;padding:60px 16px;box-sizing:border-box;overflow:auto}#gcja-modal .box{background:#fff;color:#14202e;border-radius:14px;width:min(560px,100%);padding:18px;box-sizing:border-box;font:14px/1.5 Inter,Arial,sans-serif}#gcja-modal h3{margin:0 0 8px;font-size:16px}' +
    '@media (max-width:640px){#gcja-page .wrap{padding:12px 16px}#gcja-page table,#gcja-page tbody,#gcja-page tr,#gcja-page td{display:block;width:100%;box-sizing:border-box}#gcja-page thead{display:none}#gcja-page tr{border-bottom:1px solid #e3e6ea;padding:6px 0}#gcja-page td{border:0;padding:2px 0}}';
  D.head.appendChild(st);
}

/* ── 💎 → 📦 Archive ── */
var S = { list: null, busy: false, hold: {}, jobs: {}, jobBusy: {} };
function size(n){ return C.fmtSize(n || 0); }
function stateLabel(e){
  if (!e) return '';
  var m = { waiting: ['Waiting for approval', 'a'], approved: ['Approved — filing to Google Drive', 'a'], building: ['Filing to Google Drive', 'a'],
    archived: ['Archived — Google Drive', 'g'], failed: ['Not archived', 'r'], skipped: ['Skipped', 'r'], held: ['Held back', ''], restored: ['Restored', 'g'] }[e.state] || [e.state, ''];
  return '<span class="gcja-pill ' + m[1] + '">' + esc(m[0]) + '</span>';
}
function jobCell(x){ return '<b>' + esc([x.po, x.name].filter(Boolean).join(' ') || x.pid) + '</b>' + (x.pm ? '<div class="mut">PM: ' + esc(x.pm) + '</div>' : ''); }
function render(){
  var pg = D.getElementById('gcja-page'); if (!pg) return;
  var L = S.list, adm = isAdmin();
  var h = '<div class="wrap"><header><h1>📦 Archive — finished jobs’ files</h1><button type="button" class="gcja-b" data-gcja-close>✕ Close</button></header>' +
    '<p class="sub">Each quarter the files of finished jobs (PM closed out, fully paid, nothing open, at least 3 months ago) go into one ZIP per job in the company Google Drive (GrayCo Job Archives/&lt;year&gt;/&lt;job&gt;). After the Drive copy is checked they leave CRM storage — papers shown in the customer portal stay. Every job record and file name stays in the CRM.</p>';
  if (!L) { pg.innerHTML = h + '<section><p class="empty">' + (S.busy ? 'Loading…' : esc(S.err || 'Could not load.')) + '</p></section></div>'; return; }
  var run = L.run || {}, dv = L.drive || {};
  h += dv.connected ? '<section data-gcja-drive class="drv ok"><b>✅ Google Drive connected</b>' + (dv.account ? ' — ' + esc(dv.account) : '') + (L.owner ? ' <button type="button" class="gcja-b" data-gcja-drvoff>Disconnect</button>' : '') + '</section>'
    : '<section data-gcja-drive class="drv off"><b>🔌 Connect Google Drive</b><div class="mut">Nothing is archived until the company Google Drive is connected (an Owner signs in with Google once; the CRM only sees the folders it makes).' + (dv.setup ? ' ' + esc(dv.setup) : '') + '</div>' +
      (L.owner ? '<button type="button" class="gcja-b pri" data-gcja-drvon>🔌 Connect Google Drive</button>' : '<div class="mut">Ask an Owner to connect it.</div>') + '</section>';
  h += '<p class="sub">Last quarter end: <b>' + day(run.quarterEnd) + '</b> · quarterly run on <b>' + day(run.runOn) + '</b>' + (L.batches && L.batches[run.quarter] ? ' (done)' : '') + '.</p>';
  /* waiting: the approval card */
  var w = arr(L.waiting);
  h += '<section data-gcja-sec="waiting"><h2>✅ Waiting for approval <span class="n">' + w.length + '</span></h2>';
  if (!w.length) h += '<p class="empty">Nothing is waiting.</p>';
  else {
    var tf = 0, tb = 0; w.forEach(function(x){ tf += +(x.entry && x.entry.files) || 0; tb += +(x.entry && x.entry.bytes) || 0; });
    h += '<div class="gcja-card" data-gcja-card><b>' + w.length + ' job(s) · ' + tf + ' files · ' + size(tb) + '</b><div class="mut">Approve to file each job\u2019s ZIP in Google Drive; after the Drive copy checks out its files leave CRM storage (customer-portal papers stay). Untick a job to hold it back.</div>' +
      '<table><thead><tr><th></th><th>Job</th><th>Finished</th><th>Files</th><th>Size</th></tr></thead><tbody>' + w.map(function(x){ var e = x.entry || {};
        return '<tr><td><input type="checkbox" data-gcja-pick="' + esc(x.pid) + '"' + (S.hold[x.pid] ? '' : ' checked') + (adm ? '' : ' disabled') + ' aria-label="Include"></td><td>' + jobCell(x) + '</td><td>' + day(x.finished) + '</td><td>' + (e.files || 0) + '</td><td>' + size(e.bytes) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="acts">' + (adm ? '<button type="button" class="gcja-b go" data-gcja-approve="' + esc((w[0].entry || {}).batch || '') + '"' + (dv.connected ? '' : ' disabled') + '>✅ Approve the archive</button>' + (dv.connected ? '' : '<span class="mut">Connect Google Drive first.</span>') : '<span class="mut">Only an Admin can approve.</span>') + '</div></div>';
  }
  h += '</section>';
  /* upcoming */
  var u = arr(L.upcoming);
  h += '<section data-gcja-sec="upcoming"><h2>🗓 Upcoming <span class="n">' + u.length + '</span></h2>' + (u.length ? '<table><thead><tr><th>Job</th><th>Finished</th><th>Eligible on</th><th></th></tr></thead><tbody>' + u.map(function(x){
    return '<tr><td>' + jobCell(x) + '</td><td>' + day(x.finished) + '</td><td><b>' + day(x.runOn) + '</b><div class="mut">3 months: ' + day(x.threeMonths) + ' → quarter end + 5 days</div>' + (x.blockers && x.blockers.length ? '<div class="why">Open: ' + esc(x.blockers.join('; ')) + '</div>' : '') + '</td><td>' +
      (adm && x.nowOk && dv.connected ? '<button type="button" class="gcja-b pri" data-gcja-now="' + esc(x.pid) + '">📦 Archive this job now</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">No closed-out job is coming up.</p>') + '</section>';
  /* working */
  var sn = arr(L.working);
  h += '<section data-gcja-sec="working"><h2>⚙ Working <span class="n">' + sn.length + '</span></h2>' + (sn.length ? '<table><thead><tr><th>Job</th><th>Status</th><th></th></tr></thead><tbody>' + sn.map(function(x){ var e = x.entry || {};
    return '<tr><td>' + jobCell(x) + '</td><td>' + stateLabel(e) + (e.error ? '<div class="why">' + esc(e.error) + ' — nothing was removed.</div>' : '') + (e.approvedAt ? '<div class="mut">Approved ' + day(e.approvedAt) + (e.approvedBy ? ' by ' + esc(e.approvedBy) : '') + '</div>' : '') + '</td><td>' +
      (adm && e.state === 'failed' && dv.connected ? '<button type="button" class="gcja-b" data-gcja-retry="' + esc(x.pid) + '">↻ Try again</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">Nothing in progress.</p>') + '</section>';
  /* archived */
  var ar = arr(L.archived);
  h += '<section data-gcja-sec="archived"><h2>🗄 Archived <span class="n">' + ar.length + '</span></h2>' + (ar.length ? '<table><thead><tr><th>Job</th><th>Archived</th><th>Files</th></tr></thead><tbody>' + ar.map(function(x){ var e = x.entry || {};
    return '<tr><td>' + jobCell(x) + '</td><td>' + stateLabel(e) + '<div class="mut">' + esc(e.note || '') + '</div>' + (e.folderUrl ? '<a href="' + esc(e.folderUrl) + '" target="_blank" rel="noopener">📁 ' + esc(e.folderPath || 'Drive folder') + '</a>' : '') + '</td><td>' + (e.files || 0) + ' (' + size(e.bytes) + ')' + (e.keptPortal ? '<div class="mut">' + e.keptPortal + ' kept in the CRM (customer portal)</div>' : '') + (e.keptShared ? '<div class="mut">' + e.keptShared + ' kept (used elsewhere)</div>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">No job archived yet.</p>') + '</section>';
  /* skipped */
  var sk = arr(L.skipped);
  h += '<section data-gcja-sec="skipped"><h2>⏭ Skipped <span class="n">' + sk.length + '</span></h2>' + (sk.length ? '<table><thead><tr><th>Job</th><th>Why (re-checked every run)</th></tr></thead><tbody>' + sk.map(function(x){
    return '<tr><td>' + jobCell(x) + '</td><td class="why">' + esc(arr(x.blockers).join('; ')) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">Nothing skipped.</p>') + '</section>';
  h += '<section><h2>🕘 History</h2>' + (arr(L.log).length ? '<table><tbody>' + arr(L.log).slice(0, 30).map(function(g){ return '<tr><td class="mut" style="white-space:nowrap">' + day(g.at) + '</td><td>' + esc(g.what) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">Nothing yet.</p>') + '</section></div>';
  pg.innerHTML = h;
}
function load(){
  S.busy = true; render();
  return Promise.all([api({ action: 'list' }), api({ op: 'status' }, 'jobarchive-drive')]).then(function(rr){ var r = rr[0], d = rr[1] || {}; S.busy = false; if (!r || !r.ok) { S.list = null; S.err = (r && r.error) || 'Could not load.'; render(); return; }
    r.owner = !!d.owner; S.list = r; render(); applyMarks(r.marks || {}); });
}
function openPage(){
  if (!staffOk()) { toast('The 📦 Archive page is for Admins and the office.'); return; }
  css(); var pg = D.getElementById('gcja-page');
  if (!pg) { pg = D.createElement('div'); pg.id = 'gcja-page'; pg.setAttribute('data-gc-keep', '1'); pg.setAttribute('role', 'dialog'); pg.setAttribute('aria-label', 'Archive'); D.body.appendChild(pg); }
  load();
}
function closePage(){ var pg = D.getElementById('gcja-page'); if (pg) pg.remove(); }

/* ── marks on the file records (the page's own save path) ── */
function applyMarks(marks){
  if (typeof W._setProjectDocs !== 'function') return;
  Object.keys(marks).forEach(function(pid){
    var m = marks[pid] || {}, kept = {}, ids = arr(m.ids).map(function(x){ var id = String(x && x.id != null ? x.id : x); if (x && x.kept) kept[id] = 1; return id; });
    var put = function(l){ return arr(l).map(function(x){ if (!x || ids.indexOf(String(x.id)) < 0 || x.fileArchive) return x;
      var n = Object.assign({}, x, { fileArchive: { at: s(m.at), note: s(m.note) + (kept[String(x.id)] ? ' (still in the customer portal)' : ''), link: s(m.link), kept: !!kept[String(x.id)] } });
      if (!kept[String(x.id)] && /^data:/i.test(s(n.data))) n.data = '';   /* the inline bytes are in Google Drive now */
      return n; }); };
    try { W._setProjectDocs(function(prev){ return put(prev); }); if (W._crm) W._crm.projectDocs = put(crm().projectDocs); } catch (e) { warn(e); return; }
    api({ action: 'marked', pid: pid });
  });
}

/* ── job page line ── */
function openJob(){ var j = W._gcOpenProject; return j && j.id ? j : null; }
function stripEl(){ var b = [].slice.call(D.querySelectorAll('main button, #root button')).filter(function(x){ return /^Files & Docs \(/.test(s(x.textContent)); })[0]; return b ? b.parentElement : null; }
function jobInfo(pid){
  if (S.jobs[pid] || S.jobBusy[pid]) return S.jobs[pid] || null;
  S.jobBusy[pid] = 1;
  api({ action: 'job', pid: pid }).then(function(r){ S.jobs[pid] = r && r.ok ? r : { ok: false }; delete S.jobBusy[pid]; SIG = ''; });
  return null;
}
var SIG = '';
function paint(){
  try {
    if (D.hidden) return;
    var j = openJob(), bar = D.getElementById('gcja-bar'), st = j ? stripEl() : null;
    if (!j || !st || !(staffOk() || isPm())) { if (bar) bar.remove(); return; }
    var info = jobInfo(String(j.id)); if (!info || !info.ok) { if (bar) bar.remove(); return; }
    var e = info.entry, html = '', cls = '';
    if (e && /^(archived)$/.test(e.state)) { cls = 'arc'; html = '<span>🗄 <b>' + esc(e.note || 'Archived') + '</b>. The file list stays here' + (e.keptPortal ? '; ' + e.keptPortal + ' customer-portal paper(s) are still in the CRM' : '') + '.</span>' +
      (e.folderUrl ? '<a class="gcja-b" href="' + esc(e.folderUrl) + '" target="_blank" rel="noopener" style="text-decoration:none">📁 Drive folder</a>' : '') + '<button type="button" class="gcja-b" data-gcja-restore="' + esc(j.id) + '">♻ Restore</button>'; }
    else if (e && /^(approved|building)$/.test(e.state)) html = '<span>📦 File archive: ' + stateLabel(e) + '. Files stay in the CRM until the Google Drive copy checks out.</span>';
    else if (e && e.state === 'waiting') html = '<span>📦 This job’s files are in the quarterly archive waiting for Admin approval.</span>';
    else if (e && e.state === 'restored') html = '<span>♻ Files restored from the job ZIP.</span>';
    else if (info.runOn) html = '<span>📦 Files leave the CRM around <b>' + day(info.runOn) + '</b> (3 months after the job finished ' + day(info.finished) + ', rounded to the quarter end) — into one ZIP for the PM.' + (info.blockers.length ? ' <span class="why" style="color:#9a3412">Still open: ' + esc(info.blockers.join('; ')) + '.</span>' : '') + '</span>' +
      (info.admin && info.nowOk ? '<button type="button" class="gcja-b pri" data-gcja-now="' + esc(j.id) + '">📦 Archive this job now</button>' : '');
    if (!html) { if (bar) bar.remove(); return; }
    var sig = j.id + '|' + html;
    if (bar && sig === SIG && bar.parentNode) return;
    SIG = sig; css();
    if (!bar) { bar = D.createElement('div'); bar.id = 'gcja-bar'; bar.setAttribute('data-gc-keep', '1'); }
    bar.className = cls; bar.innerHTML = html;
    var after = D.getElementById('gcfdl-bar') || st;
    if (bar.previousElementSibling !== after) after.parentNode.insertBefore(bar, after.nextSibling);
  } catch (x) { warn(x); }
}

/* ── ♻ Restore from ZIP ── */
function jszip(){
  if (W.JSZip) return Promise.resolve(W.JSZip);
  return new Promise(function(res, rej){ var sc = D.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; sc.onload = function(){ res(W.JSZip); }; sc.onerror = function(){ rej(new Error('could not load the ZIP reader')); }; D.head.appendChild(sc); });
}
function hex(buf){ return Array.prototype.map.call(new Uint8Array(buf), function(b){ return ('0' + b.toString(16)).slice(-2); }).join(''); }
function modal(title, body){ css(); var m = D.getElementById('gcja-modal'); if (m) m.remove(); m = D.createElement('div'); m.id = 'gcja-modal'; m.setAttribute('data-gc-keep', '1'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = '<div class="box"><h3>' + esc(title) + '</h3><div data-gcja-mbody>' + body + '</div></div>'; D.body.appendChild(m); m.addEventListener('click', function(e){ if (e.target === m) m.remove(); }); return m.querySelector('[data-gcja-mbody]'); }
function restore(pid){
  var body = modal('♻ Restore', '<p><b>From the job ZIP</b> — pull it straight from Google Drive, or upload the ZIP (or all its parts). Each file is matched to its archived record through manifest.csv and put back in its folder.</p>' +
    '<div data-gcja-pulls class="mut">Looking up the Drive copy…</div><p style="margin:10px 0 4px"><label>Upload ZIP: <input type="file" accept=".zip,application/zip" multiple data-gcja-zipin></label></p>' +
    '<p style="margin:14px 0 4px"><b>Single files</b> — upload one file back into its record:</p><div data-gcja-singles class="mut">…</div>' +
    '<div class="mut" data-gcja-msg style="margin-top:8px"></div><div style="display:flex;justify-content:flex-end;margin-top:10px"><button type="button" class="gcja-b" data-gcja-mclose>Close</button></div>');
  var inp = body.querySelector('[data-gcja-zipin]'), msg = body.querySelector('[data-gcja-msg]'), say = function(t){ msg.innerHTML = t; };
  inp.onchange = function(){ var files = [].slice.call(inp.files || []); if (!files.length) return; say('Reading…'); restoreFiles(pid, files, say); };
  api({ action: 'restore-list', pid: pid }).then(function(r){
    var pulls = body.querySelector('[data-gcja-pulls]'), singles = body.querySelector('[data-gcja-singles]');
    if (!r || !r.ok) { pulls.textContent = (r && r.error) || 'Could not read the archived list.'; singles.textContent = ''; return; }
    pulls.innerHTML = arr(r.parts).length ? arr(r.parts).map(function(x, i){ return '<button type="button" class="gcja-b" data-gcja-pull="' + (i + 1) + '">⬇ Pull ' + esc(x.name) + ' from Google Drive (' + C.fmtSize(x.size) + ')</button>'; }).join(' ') : 'No ZIP on file.';
    singles.innerHTML = arr(r.files).length ? '<table style="width:100%;font-size:13px">' + arr(r.files).slice(0, 200).map(function(f){ return '<tr><td>' + esc(f.folder) + ' / <b>' + esc(f.name) + '</b></td><td style="text-align:right"><button type="button" class="gcja-b" data-gcja-one="' + esc(f.id) + '">⬆ Upload</button></td></tr>'; }).join('') + '</table>' : 'Every file is back.';
    [].forEach.call(pulls.querySelectorAll('[data-gcja-pull]'), function(b){ b.onclick = function(){ b.disabled = true; say('Getting the ZIP from Google Drive…');
      api({ action: 'restore-pull', pid: pid, part: +b.getAttribute('data-gcja-pull') }).then(function(x){ if (!x || !x.ok) throw new Error((x && x.error) || 'could not get it');
        return W.fetch(x.url).then(function(rr){ return rr.blob(); }).then(function(bl){ return restoreFiles(pid, [new File([bl], x.name, { type: 'application/zip' })], say); });
      }).catch(function(e){ b.disabled = false; say('Could not: ' + esc(s(e && e.message))); }); }; });
    [].forEach.call(singles.querySelectorAll('[data-gcja-one]'), function(b){ b.onclick = function(){ var f = arr(r.files).filter(function(x){ return String(x.id) === b.getAttribute('data-gcja-one'); })[0]; if (f) putOne(pid, f, b, say); }; });
  });
}
/* one file back into its record (a different file than the archived one is allowed; the page says so) */
function putOne(pid, f, btn, say, picked){
  function go(file){
    btn.disabled = true; say('Uploading ' + esc(file.name) + '…');
    return file.arrayBuffer().then(function(ab){ return (W.crypto && W.crypto.subtle ? W.crypto.subtle.digest('SHA-256', ab).then(hex) : Promise.resolve('')); }).then(function(h){
      if (typeof W._gcStoreFile !== 'function') throw new Error('the file store is not ready — reload the CRM');
      return Promise.resolve(W._gcStoreFile(file, { kind: f.kind === 'photo' ? 'photo' : 'doc', pid: pid, name: f.name })).then(function(meta){
        if (!meta || !meta.ref) throw new Error('the file store did not answer');
        if (typeof W._setProjectDocs === 'function') W._setProjectDocs(function(prev){ return arr(prev).map(function(x){ if (!x || String(x.id) !== String(f.id)) return x; var n = Object.assign({}, x, { ref: meta.ref, data: meta.ref, size: meta.size || x.size, restoredFromZipAt: new Date().toISOString() }); delete n.fileArchive; return n; }); });
        return api({ action: 'restored', pid: pid, ids: [f.id] }).then(function(){ btn.textContent = '✅ Back'; delete S.jobs[pid]; SIG = ''; say('✅ ' + esc(f.name) + ' is back' + (f.sha256 && h && h !== f.sha256 ? ' (a different file than the one archived)' : '') + '.'); });
      });
    }).catch(function(e){ btn.disabled = false; say('Could not: ' + esc(s(e && e.message))); });
  }
  if (picked) return go(picked);
  var inp = D.createElement('input'); inp.type = 'file'; inp.style.display = 'none'; inp.setAttribute('data-gcja-onein', String(f.id));
  inp.onchange = function(){ var file = inp.files && inp.files[0]; inp.remove(); if (file) go(file); };
  D.body.appendChild(inp); inp.click();
}
function restoreFiles(pid, files, say){
  var recs = null, done = [], skipped = [];
  return api({ action: 'restore-list', pid: pid }).then(function(r){
    if (!r || !r.ok) throw new Error((r && r.error) || 'could not read the archived list');
    recs = arr(r.files);
    return jszip();
  }).then(function(JSZip){
    var chain = Promise.resolve();
    files.forEach(function(f){ chain = chain.then(function(){ return JSZip.loadAsync(f).then(function(z){
      var man = z.file('manifest.csv'); if (!man) { skipped.push({ name: f.name, why: 'no manifest.csv in this ZIP' }); return; }
      return man.async('string').then(function(csv){
        var paths = Object.keys(z.files).filter(function(p){ return !z.files[p].dir; });
        var m = C.matchRestore(C.parseManifest(csv), paths, recs.filter(function(x){ return done.indexOf(String(x.id)) < 0; }));
        m.unmatched.forEach(function(u){ skipped.push(u); });
        var c2 = Promise.resolve();
        m.matched.forEach(function(it){ c2 = c2.then(function(){ say('Putting back ' + esc(it.rec.name) + ' (' + (done.length + 1) + ')…'); return putBack(pid, z, it).then(function(ok){ if (ok) done.push(String(it.rec.id)); else skipped.push({ name: it.rec.name, why: 'could not store it' }); }); }); });
        return c2;
      });
    }); }); });
    return chain;
  }).then(function(){
    if (!done.length) { say('Nothing could be matched.' + (skipped.length ? '<br>' + skipped.slice(0, 6).map(function(x){ return esc(x.name) + ': ' + esc(x.why); }).join('<br>') : '')); return; }
    var ids = done.slice();
    if (typeof W._setProjectDocs === 'function') { var put = function(l){ return arr(l).map(function(x){ if (!x || ids.indexOf(String(x.id)) < 0 || !x.fileArchive) return x; var n = Object.assign({}, x, { restoredFromZipAt: new Date().toISOString() }); delete n.fileArchive; return n; }); };
      try { W._setProjectDocs(function(prev){ return put(prev); }); if (W._crm) W._crm.projectDocs = put(crm().projectDocs); } catch (e) { warn(e); } }
    return api({ action: 'restored', pid: pid, ids: ids }).then(function(r){
      delete S.jobs[pid]; SIG = '';
      say('✅ ' + ids.length + ' file(s) back in their folders.' + (r && r.left ? ' ' + r.left + ' still archived (pick the other ZIP parts).' : '') + (skipped.length ? '<br><span class="mut">' + skipped.length + ' not matched: ' + skipped.slice(0, 4).map(function(x){ return esc(x.name); }).join(', ') + '</span>' : ''));
    });
  }).catch(function(e){ say('Could not restore: ' + esc(s(e && e.message))); });
}
function putBack(pid, z, it){
  return z.file(it.zipPath).async('arraybuffer').then(function(ab){
    var check = W.crypto && W.crypto.subtle ? W.crypto.subtle.digest('SHA-256', ab).then(hex) : Promise.resolve('');
    return check.then(function(h){
      if (it.sha256 && h && h !== it.sha256) return false;   /* not the file that was archived */
      var type = s(it.rec.type) || ({ pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' })[(/\.([a-z0-9]+)$/i.exec(it.rec.name) || [])[1]] || 'application/octet-stream';
      var file = new File([ab], it.rec.name, { type: type });
      if (typeof W._gcStoreFile !== 'function') throw new Error('the file store is not ready — reload the CRM');
      return Promise.resolve(W._gcStoreFile(file, { kind: it.kind === 'photo' ? 'photo' : 'doc', pid: pid, name: it.rec.name })).then(function(meta){
        if (!meta || !meta.ref) return false;
        if (s(meta.ref) !== s(it.rec.ref) && it.kind !== 'photo' && typeof W._setProjectDocs === 'function') {   /* a legacy record (inline bytes / old link): point it at the stored file */
          W._setProjectDocs(function(prev){ return arr(prev).map(function(x){ return x && String(x.id) === String(it.rec.id) ? Object.assign({}, x, { ref: meta.ref, data: meta.ref, size: meta.size || x.size }) : x; }); });
        }
        return true;
      });
    });
  });
}

/* ── clicks ── */
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target : null; if (!t) return;
  var b = t.closest('[data-gcja-close]'); if (b) { closePage(); return; }
  b = t.closest('[data-gcja-mclose]'); if (b) { var m = D.getElementById('gcja-modal'); if (m) m.remove(); return; }
  b = t.closest('[data-gcja-pick]'); if (b) { var id = b.getAttribute('data-gcja-pick'); if (b.checked) delete S.hold[id]; else S.hold[id] = 1; return; }
  b = t.closest('[data-gcja-approve]'); if (b) { b.disabled = true; b.textContent = 'Approving…';
    api({ action: 'approve', batch: b.getAttribute('data-gcja-approve'), exclude: Object.keys(S.hold) }).then(function(r){ if (r && r.ok) toast('✅ Approved: ' + arr(r.approved).length + ' job(s) are being filed to Google Drive.'); else toast('Could not approve: ' + s(r && r.error)); load(); }); return; }
  b = t.closest('[data-gcja-now]'); if (b) { var pid = b.getAttribute('data-gcja-now'); b.disabled = true; b.textContent = 'Starting…';
    api({ action: 'now', pid: pid }).then(function(r){ if (r && r.ok) toast('📦 Filing the job ZIP to Google Drive — its files leave CRM storage once the Drive copy checks out.'); else { toast(s(r && r.error) || 'Could not start.'); b.disabled = false; b.textContent = '📦 Archive this job now'; } delete S.jobs[pid]; SIG = ''; if (D.getElementById('gcja-page')) load(); }); return; }
  b = t.closest('[data-gcja-retry]'); if (b) { b.disabled = true; api({ action: 'retry', pid: b.getAttribute('data-gcja-retry') }).then(function(r){ toast(r && r.ok ? '↻ Filing to Google Drive again.' : 'Could not: ' + s(r && r.error)); load(); }); return; }
  b = t.closest('[data-gcja-drvon]'); if (b) { b.disabled = true; api({ op: 'start' }, 'jobarchive-drive').then(function(r){ b.disabled = false; if (r && r.ok && r.url) { var w = W.open(r.url, '_blank', 'noopener'); if (!w) W.location.href = r.url; toast('Sign in with Google in the new tab, then come back and reopen 📦 Archive.'); } else toast(s(r && r.error) || 'Could not start the Google sign-in.'); }); return; }
  b = t.closest('[data-gcja-drvoff]'); if (b) { b.disabled = true; api({ op: 'disconnect' }, 'jobarchive-drive').then(function(r){ toast(r && r.ok ? 'Google Drive disconnected — nothing is archived until it is connected again.' : s(r && r.error)); load(); }); return; }
  b = t.closest('[data-gcja-restore]'); if (b) { restore(b.getAttribute('data-gcja-restore')); return; }
}, false);

/* ── 💎 menu item (Admins and the office) ── */
D.addEventListener('gc-hub-open', function(ev){
  var p = (ev && ev.detail && ev.detail.panel) || D.querySelector('.gc-hub-panel');
  later(function(){
    try {
      if (!p || !p.isConnected || !staffOk() || p.querySelector('#gc-dm-jobarchive')) return;
      var host = p.querySelector('#gc-dm-shortcuts') || p;
      var el = D.createElement('div'); el.id = 'gc-dm-jobarchive'; el.className = 'gc-hub-item'; el.setAttribute('data-label', 'Archive (finished jobs’ files)');
      el.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;color:#1f2937;border-bottom:1px solid #f1f5f9;';
      el.innerHTML = '<span class="gc-hub-icon" style="font-size:18px">📦</span><span>Archive (finished jobs’ files)</span>';
      el.addEventListener('click', function(){ try { if (typeof W._gcCloseHub === 'function') W._gcCloseHub(); } catch (e) {} openPage(); });
      host.appendChild(el);
    } catch (e) { warn(e); }
  }, 350);
});
if (/^#jobarchive$/.test(W.location.hash)) later(openPage, 1500);

SI.call(W, paint, 1500);   /* local only (the DOM); each job is asked about once per session */
W._gcJobArchive = { putOne: putOne, open: openPage, close: closePage, load: load, paint: function(){ SIG = ''; paint(); }, restoreFiles: restoreFiles, applyMarks: applyMarks,
  state: function(){ return { list: !!S.list, jobs: Object.keys(S.jobs), admin: isAdmin(), office: isOffice() }; } };
try { console.log('[GC] 📦 Quarterly archive of finished jobs’ files (patch JOBARCHIVE) — _gcJobArchive.state()'); } catch (e) {}
})(window, document);
