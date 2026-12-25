/* __GC_PATCH_FIELDDOCS__ — GrayCo Field: ⬇ Job documents + 📐 New estimate (owner 12/1).
   "I need on the jobs on field view too to have a button where the PM can download certain or all job documents he needs so
   he can give them in person, but all those will also be on the portal." + "Steven will have to create an estimate in the app".
   • The Field job page (#_gcJobDash): "⬇ Job documents" under the tiles — admins / owner / office on every job, a PM / APM on his
     own jobs (patch FIELDPORTAL's rule: window._gcFP.perms(pid).cust — roles, never names). A sheet lists the job's papers
     (the same list as 📄 Documents — patch FIELDPORTAL2's _gcFP2.papers — plus the big plan sets of patch BIGPLANS when that is
     on the site) grouped: Contract & change orders · Estimates / proposals · Invoices & receipts · Permits / inspections · Plans
     · Warranty · Lien waivers · Photos & reports · Other; each with its size and a checkbox; "Select all".
     Download: one file → shared (iPhone share sheet: AirDrop / Print / Messages) or saved; several → the share sheet with the
     files when the phone has one (navigator.share), else ONE ZIP made in the browser file by file (each file read in pieces for
     its checksum; the ZIP is put together from the files themselves — no copy of everything in memory; on a computer that can,
     written straight to disk), else one by one. Big plan sets go by their own signed link (never in the ZIP), with a size
     warning (cellular data). "These are also on the customer's portal." Every download is logged on the job (who, when, which,
     how) in gc_kv "gc_jobdocs_dl:<job id>" and shown at the bottom of the sheet.
   • 📐 New estimate: a tile on the Field home (PM / admin / office / estimator) and on a Field job — opens the 📐 Estimate
     Builder for that job with the person's template pre-selected (patch PORTALTPL: its "default for" setting).
   Nothing here contacts a customer. No timers beyond a re-check right after the job page opens. API: window._gcFieldDocs */
(function(){
'use strict';
if (window.__GC_PATCH_FIELDDOCS__) return; window.__GC_PATCH_FIELDDOCS__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC FIELDDOCS]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
function nowIso(){ return new Date().toISOString(); }
var SB = 'https://ieeonhpfahmwwecizdut.supabase.co';
function proj(pid){ pid = s(pid); var p = arr(C().projects).filter(function(x){ return x && s(x.id) === pid; })[0]; if (!p && W._gcCurrentJob && s(W._gcCurrentJob.id) === pid) p = W._gcCurrentJob; return p || null; }
function myEmail(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.email) return low(W.__GC_AUTH__.email()); } catch (e) {} return ''; }
function me(){ var m = myEmail(); return arr(C().users).filter(function(u){ return u && m && low(u.email) === m; })[0] || null; }
function meName(){ var u = me(); return u ? s(u.name) : (myEmail() || 'someone'); }
function role(){ try { return W._gcRP && W._gcRP.role ? s(W._gcRP.role()) : ''; } catch (e) { return ''; } }
function seesAll(){ try { if (typeof W._gcProjSeesAll === 'function') return !!W._gcProjSeesAll(); } catch (e) {} try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
/* who gets ⬇ Job documents: admin / owner / office on every job; a PM on his own (FIELDPORTAL's customer-portal rule) */
function canDocs(p){
  if (!p) return false;
  try { if (W._gcFP && typeof W._gcFP.perms === 'function') return !!W._gcFP.perms(p.id).cust; } catch (e) {}
  return seesAll();
}
/* who gets 📐 New estimate: the roles that make estimates */
function canEstimate(p){
  if (seesAll()) return true;
  var r = role(); if (/estimat|admin|office/i.test(r)) return true;
  if (/project manager|\bapm\b|assistant p/i.test(r)) return p ? canDocs(p) : true;
  return false;
}
function toast(t){
  var el = D.getElementById('gcfd-toast'); if (!el) { el = D.createElement('div'); el.id = 'gcfd-toast'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'status'); D.body.appendChild(el); }
  el.textContent = t; el.style.display = 'block'; clearTimeout(el.__t); el.__t = later(function(){ el.style.display = 'none'; }, 5000);
}
function mb(n){ n = +n || 0; if (!n) return ''; if (n < 1024) return n + ' B'; if (n < 1048576) return Math.round(n / 1024) + ' KB'; if (n < 1073741824) return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB'; return (n / 1073741824).toFixed(2) + ' GB'; }
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }

/* ══ the list ══ */
var GROUPS = [['contract', 'Contract & change orders'], ['est', 'Estimates / proposals'], ['money', 'Invoices & receipts'], ['permit', 'Permits / inspections'], ['plans', 'Plans'], ['warranty', 'Warranty'], ['lien', 'Lien waivers'], ['photos', 'Photos & reports'], ['other', 'Other']];
function groupOf(it){
  var t = low([it.t, it.sub, it.d && it.d.cat, it.d && it.d.name, it.d && it.d.kind].join(' ')), ty = low(it.d && (it.d.type || it.d.mime));
  if (it.k === 'plan') return 'plans';
  if (it.k === 'co' || /change.?order/.test(t)) return 'contract';
  if (/lien|waiver/.test(t)) return 'lien';
  if (/warrant/.test(t)) return 'warranty';
  if (it.k === 'inv' || /invoice|receipt|payment|pay app|\bdraw\b/.test(t)) return 'money';
  if (/permit|inspection|certificate of occupancy/.test(t)) return 'permit';
  if (it.k === 'sign' || /contract|agreement|signed|work.?auth|authori[sz]ation/.test(t)) return 'contract';
  if (it.k === 'est' || /estimate|proposal|\bbid\b|quote/.test(t)) return 'est';
  if (/\bplans?\b|drawing|blueprint|\bsheets?\b|\.(dwg|dxf)\b/.test(t)) return 'plans';
  if (/photo|report|companycam|\.(jpe?g|png|heic|webp)\b/.test(t) || /^image\//.test(ty)) return 'photos';
  return 'other';
}
function nameOf(it){
  var n = s(it.d && (it.d.name || it.d.fileName)) || s(it.t).replace(/^[^\w(]+/, '') || 'Document';
  var ext = (/\.([a-z0-9]{2,5})$/i.exec(n) || [])[1];
  if (!ext) { var r = /\.([a-z0-9]{2,5})$/i.exec(s(it.ref)); if (r) n += '.' + r[1]; else if (/pdf/i.test(s(it.d && it.d.type))) n += '.pdf'; }
  return n.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').slice(0, 150);
}
function sizeOf(it){ var d = it.d || {}; return +(d.size || d.bytes || d.fileSize || d.sizeBytes || it.size || 0) || 0; }
function bigPlans(pid){
  return W.fetch('/.netlify/functions/bigplans', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify({ action: 'list', pid: pid }), cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; })
    .then(function(r){ return r && r.ok ? arr(r.files).filter(function(f){ return f && f.kind !== 'archive' && f.state === 'stored'; }) : []; }, function(){ return []; });
}
function items(pid){
  var P = W._gcFP2 && W._gcFP2.papers ? Promise.resolve(W._gcFP2.papers(pid)).then(arr, function(){ return []; }) : Promise.resolve([]);
  /*FIELDSIMPLE*/ /* the places FIELDPORTAL2's list does not read (job files, permits, work orders, paper photos, receipts, sub COIs) — patch FIELDSIMPLE */
  if (typeof W._gcJobPapersMore === 'function') P = P.then(function(l){ return Promise.resolve(W._gcJobPapersMore(pid, l)).then(function(m){ var seen = {}; l.forEach(function(x){ seen[x.k + ':' + x.id] = 1; }); return l.concat(arr(m).filter(function(x){ return x && !seen[x.k + ':' + x.id]; })); }, function(){ return l; }); });
  return Promise.all([P, bigPlans(pid)]).then(function(a){
    var out = a[0].map(function(x){
      var it = Object.assign({}, x); it.g = groupOf(x); it.name = x.photo && x.name ? s(x.name) : nameOf(x); it.size = sizeOf(x);
      it.file = !!(s(x.ref) || (x.d && /^data:/.test(s(x.d.data))) || (x.url && !/docs\.google\.com|drive\.google\.com/.test(x.url) && /\.[a-z0-9]{2,5}(\?|$)/i.test(x.url)));
      it.key = x.k + ':' + x.id;
      return it;
    });
    /* patch APMMARGIN: the papers with a customer's price, as on the computer: not for an Assistant PM / superintendent */
    try { if (W._gcNoCustMoney && W._gcNoCustMoney()) out = out.filter(function(it){ var d = it.d || {}; return !/^(est|inv|co|exp)$/.test(it.k) && !W._gcPMPostAll.docPriced([it.t, it.sub, it.name, d.cat, d.category, d.name, d.kind].map(s).join(' ')); }); } catch (e) { out = []; }
    a[1].forEach(function(f){ out.push({ k: 'plan', id: s(f.id), key: 'plan:' + s(f.id), g: 'plans', t: s(f.name), name: s(f.name).replace(/[\\/:*?"<>|]+/g, '-'), sub: 'Plan set (big file)', size: +f.size || 0, big: true, file: true, shown: false, at: s(f.uploadedAt), bp: f }); });
    return out;
  });
}

/* ══ getting one file ══ */
function blobOf(it){
  if (it.ref && typeof W._gcFileBlob === 'function') return Promise.resolve(W._gcFileBlob(it.ref));
  if (it.d && /^data:/.test(s(it.d.data))) return W.fetch(it.d.data).then(function(r){ return r.blob(); });
  if (it.url) return W.fetch(it.url).then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); });
  return Promise.reject(new Error('no file'));
}
function planUrl(it){
  return W.fetch('/.netlify/functions/bigplans', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify({ action: 'sign', id: it.id, download: true }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return {}; }).then(function(r){ if (!r || !r.ok || !r.url) throw new Error((r && r.error) || 'no link'); return r.url; });
}
function saveBlob(blob, name){
  name = s(name).replace(/[\u2012-\u2015]/g, '-').replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '') || 'download';   /* a plain name: some browsers drop a name with long dashes */
  var u = URL.createObjectURL(blob), a = D.createElement('a'); a.href = u; a.download = name; a.rel = 'noopener'; a.style.display = 'none'; D.body.appendChild(a); a.click();
  later(function(){ a.remove(); try { URL.revokeObjectURL(u); } catch (e) {} }, 60000);
}
function saveUrl(url, name){ var a = D.createElement('a'); a.href = url; a.download = name || ''; a.rel = 'noopener'; a.target = '_blank'; a.style.display = 'none'; D.body.appendChild(a); a.click(); later(function(){ a.remove(); }, 2000); }
function shareOk(files){ try { return !!(W.navigator.share && W.navigator.canShare && W.navigator.canShare({ files: files })); } catch (e) { return false; } }
function asFile(b, name){ try { return new File([b], name, { type: b.type || 'application/octet-stream' }); } catch (e) { return null; } }

/* ══ the ZIP (stored, the files put together as they are — PDFs and photos are already compressed) ══ */
var CRCT = (function(){ var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crcOf(blob){
  /* the blob read in pieces (its stream) — never one copy of the whole file */
  var c = 0xFFFFFFFF, add = function(u){ for (var i = 0; i < u.length; i++) c = CRCT[(c ^ u[i]) & 255] ^ (c >>> 8); };
  if (blob.stream) { var rd = blob.stream().getReader(); return (function pump(){ return rd.read().then(function(x){ if (x.done) return (c ^ 0xFFFFFFFF) >>> 0; add(x.value); return pump(); }); })(); }
  var CH = 4194304, at = 0;
  return (function next(){ if (at >= blob.size) return Promise.resolve((c ^ 0xFFFFFFFF) >>> 0); var part = blob.slice(at, at + CH); at += CH; return part.arrayBuffer().then(function(b){ add(new Uint8Array(b)); return next(); }); })();
}
function u8(n){ return new Uint8Array(n); }
function dosTime(d){ return { t: (d.getHours() << 11) | (d.getMinutes() << 5) | (Math.floor(d.getSeconds() / 2)), d: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() }; }
function zipParts(entries, onp){
  /* entries: [{ name, get() → Promise<Blob> }] → { parts: [Uint8Array | Blob …], size, names } */
  var enc = new TextEncoder(), parts = [], cd = [], off = 0, dt = dosTime(new Date()), used = {}, names = [], i = 0, skipped = [];
  function uniqName(n){ var b = n, k = 2; while (used[low(n)]) { var m = /^(.*?)(\.[^.\/]+)?$/.exec(b); n = m[1] + ' (' + (k++) + ')' + (m[2] || ''); } used[low(n)] = 1; return n; }
  function one(){
    if (i >= entries.length) return Promise.resolve();
    var en = entries[i++];
    if (onp) onp(i, entries.length, en.name);
    return Promise.resolve(en.get()).then(function(blob){
      if (!blob) throw new Error('empty');
      return crcOf(blob).then(function(crc){
        var nm = uniqName(en.name), nb = enc.encode(nm), sz = blob.size;
        if (off + sz > 0xFFFFFFF0) throw Object.assign(new Error('too big for one ZIP'), { big: true });
        var h = u8(30 + nb.length), v = new DataView(h.buffer);
        v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true); v.setUint16(10, dt.t, true); v.setUint16(12, dt.d, true);
        v.setUint32(14, crc, true); v.setUint32(18, sz, true); v.setUint32(22, sz, true); v.setUint16(26, nb.length, true); v.setUint16(28, 0, true); h.set(nb, 30);
        var c = u8(46 + nb.length), w = new DataView(c.buffer);
        w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x0800, true); w.setUint16(10, 0, true); w.setUint16(12, dt.t, true); w.setUint16(14, dt.d, true);
        w.setUint32(16, crc, true); w.setUint32(20, sz, true); w.setUint32(24, sz, true); w.setUint16(28, nb.length, true); w.setUint32(42, off, true); c.set(nb, 46);
        parts.push(h, blob); cd.push(c); off += h.length + sz; names.push(nm);
      });
    }).then(null, function(e){ if (e && e.big) throw e; skipped.push(en.name + ' (' + s(e && e.message) + ')'); }).then(function(){ return one(); });
  }
  return one().then(function(){
    var cdLen = cd.reduce(function(a, x){ return a + x.length; }, 0), e = u8(22), v = new DataView(e.buffer);
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, cd.length, true); v.setUint16(10, cd.length, true); v.setUint32(12, cdLen, true); v.setUint32(16, off, true);
    return { parts: parts.concat(cd, [e]), size: off + cdLen + 22, names: names, skipped: skipped };
  });
}
function zipTo(entries, fname, onp){
  return zipParts(entries, onp).then(function(z){
    if (!z.names.length) throw new Error('none of the files could be read');
    /* a computer that can write straight to disk (Chrome / Edge): piece by piece */
    if (typeof W.showSaveFilePicker === 'function' && !/iphone|ipad|android/i.test(W.navigator.userAgent || '') && !W.__gcfdNoPicker) {
      return W.showSaveFilePicker({ suggestedName: fname, types: [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }] }).then(function(h){ return h.createWritable(); }).then(function(wr){
        var k = 0; return (function next(){ if (k >= z.parts.length) return wr.close(); return wr.write(z.parts[k++]).then(next); })();
      }).then(function(){ return z; }, function(e){ if (e && e.name === 'AbortError') throw e; saveBlob(new Blob(z.parts, { type: 'application/zip' }), fname); return z; });
    }
    saveBlob(new Blob(z.parts, { type: 'application/zip' }), fname);   /* a Blob made of the files themselves — the browser keeps them, no second copy */
    return z;
  });
}

/* ══ the log on the job ══ */
function creds(){ try { return { u: (localStorage.getItem('grayco_sb_url') || SB).replace(/\/$/, ''), k: localStorage.getItem('grayco_sb_key') || '' }; } catch (e) { return { u: SB, k: '' }; } }
function logKey(pid){ return 'gc_jobdocs_dl:' + s(pid); }
function logRead(pid){
  var c = creds(), h = c.k ? { apikey: c.k, Authorization: 'Bearer ' + c.k } : {};
  return W.fetch(c.u + '/rest/v1/gc_kv?select=value&key=eq.' + encodeURIComponent(logKey(pid)), { headers: h, cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : null; }, function(){ return null; })
    .then(function(rows){ var v = Array.isArray(rows) && rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return arr(v && v.list); });
}
function logAdd(pid, entry){
  var c = creds(), h = { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }; if (c.k) { h.apikey = c.k; h.Authorization = 'Bearer ' + c.k; }
  return logRead(pid).then(function(l){
    if (!l.some(function(x){ return x && x.id === entry.id; })) l.push(entry);
    l = l.slice(-300);
    try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {} later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
    return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: h, body: JSON.stringify({ key: logKey(pid), value: { list: l, pid: s(pid), updatedAt: nowIso() }, updated_at: nowIso() }) }).then(function(r){ return !!(r && r.ok); }, function(){ return false; });
  }).then(function(ok){ S.log[pid] = null; return ok; });
}
function logged(pid, how, list, bytes){
  var p = proj(pid) || {};
  var e = { id: 'dl' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: nowIso(), by: meName(), email: myEmail(), how: how, n: list.length, files: list.slice(0, 200), bytes: bytes || 0, job: s(p.name), po: s(p.autoPO || p.po) };
  return logAdd(pid, e).then(function(){ return e; });
}

/* ══ the sheet ══ */
var S = { pid: '', items: [], sel: {}, busy: false, log: {} };
function cell(){ try { var c = W.navigator.connection; if (!c) return ''; if (c.type === 'cellular') return 'cell'; if (/2g|3g/.test(s(c.effectiveType))) return 'slow'; return c.type || ''; } catch (e) { return ''; } }
function sheet(html){
  css();
  Array.prototype.forEach.call(D.querySelectorAll('.gcfd-ov'), function(o){ o.remove(); });
  var o = D.createElement('div'); o.className = 'gcfd-ov'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1');   /* PHONEUI: its own header, scroll and buttons */
  o.innerHTML = '<div class="gcfd-in" role="dialog" aria-label="Job documents">' + html + '</div>';
  o.addEventListener('click', function(e){ if (e.target === o || (e.target.closest && e.target.closest('[data-fd-x]'))) o.remove(); });
  D.body.appendChild(o); return o;
}
function open(pid){
  var p = proj(pid); if (!p) { toast('Open a job first.'); return null; }
  if (!canDocs(p)) { toast('Job documents are for the job\'s PM, the office and admins.'); return null; }
  S.pid = s(p.id); S.sel = {}; S.items = [];
  var o = sheet('<div class="gcfd-hd"><b>⬇ Job documents</b><button type="button" class="gcfd-x" data-fd-x aria-label="Close">✕</button></div>' +
    '<div class="gcfd-sub">' + esc(s(p.name)) + '</div><div class="gcfd-note">📱 These are also on the customer\'s portal — download what you want to hand over in person.</div>' +
    '<div class="gcfd-body" data-fd-body><div class="gcfd-mut">Loading the job\'s documents…</div></div>' +
    '<div class="gcfd-bar" data-fd-bar></div><div class="gcfd-log" data-fd-log></div>');
  o.setAttribute('data-fd-pid', S.pid);
  items(S.pid).then(function(list){ if (!D.body.contains(o) || S.pid !== s(p.id)) return; S.items = list; paint(o); }, function(e){ warn(e); var b = o.querySelector('[data-fd-body]'); if (b) b.innerHTML = '<div class="gcfd-mut">Could not load the documents — try again with a signal.</div>'; });
  paintLog(o);
  return o;
}
function selected(){ return S.items.filter(function(it){ return S.sel[it.key]; }); }
function paint(o){
  var body = o.querySelector('[data-fd-body]'), by = {};
  S.items.forEach(function(it){ (by[it.g] = by[it.g] || []).push(it); });
  var files = S.items.filter(function(it){ return it.file; });
  var h = files.length ? '<label class="gcfd-all"><input type="checkbox" data-fd-all> <b>Select all</b> <span>(' + files.length + ' file' + (files.length === 1 ? '' : 's') + ')</span></label>' : '';
  GROUPS.forEach(function(g){
    var l = by[g[0]] || []; if (!l.length) return;
    h += '<div class="gcfd-g" data-fd-g="' + g[0] + '"><div class="gcfd-gk">' + esc(g[1]) + ' (' + l.length + ')</div>' + l.map(function(it){
      var meta = [it.big ? '📐 ' + mb(it.size) + ' — big file' : mb(it.size), it.sub, it.at ? s(it.at).slice(0, 10) : '', it.shown ? '👁 on the portal' : ''].filter(Boolean).join(' · ');
      return '<label class="gcfd-it' + (it.file ? '' : ' off') + '" data-fd-key="' + esc(it.key) + '"><input type="checkbox" data-fd-ck="' + esc(it.key) + '"' + (it.file ? '' : ' disabled') + '>' +
        '<span class="tx"><b>' + esc(it.t) + '</b><small>' + esc(meta) + (it.file ? '' : (it.url ? ' · a link — opens in the browser' : ' · no file to download yet')) + '</small></span>' +
        (it.url && !it.file ? '<a class="gcfd-ln" href="' + esc(it.url) + '" target="_blank" rel="noopener">Open</a>' : '') + '</label>';
    }).join('') + '</div>';
  });
  if (!S.items.length) h += '<div class="gcfd-mut">No documents on this job yet.</div>';
  body.innerHTML = h;
  bar(o);
}
function bar(o){
  var b = o.querySelector('[data-fd-bar]'), L = selected(), small = L.filter(function(x){ return !x.big; }), big = L.filter(function(x){ return x.big; });
  var bytes = L.reduce(function(a, x){ return a + (x.size || 0); }, 0), unknown = L.some(function(x){ return !x.size; });
  var all = o.querySelector('[data-fd-all]'); if (all) { var n = S.items.filter(function(x){ return x.file; }).length; all.checked = !!n && L.length === n; all.indeterminate = !!L.length && L.length < n; }
  if (!L.length) { b.innerHTML = '<div class="gcfd-mut">Tick the documents you need.</div>'; return; }
  var c = cell(), warnBig = big.length ? '<div class="gcfd-warn" data-fd-bigwarn>⚠ ' + big.length + ' plan set' + (big.length === 1 ? '' : 's') + ' — ' + mb(big.reduce(function(a, x){ return a + x.size; }, 0)) + (c === 'cell' || c === 'slow' ? ' on cellular data — use Wi-Fi if you can.' : '. Big files download on their own (not in the ZIP) — on cellular data use Wi-Fi if you can.') + '</div>' : '';
  var share = W.navigator.share && W.navigator.canShare;
  var lbl = L.length + ' selected' + (bytes ? ' · ' + mb(bytes) + (unknown ? '+' : '') : '');
  var btns = small.length === 1
    ? '<button type="button" class="gcfd-b pri" data-fd-go="one">' + (share ? '📤 Share / save' : '⬇ Download') + '</button>' + (big.length ? '<button type="button" class="gcfd-b" data-fd-go="plans">⬇ Plan set' + (big.length === 1 ? '' : 's') + ' (' + big.length + ')</button>' : '')
    : (small.length ? (share ? '<button type="button" class="gcfd-b pri" data-fd-go="share">📤 Share ' + small.length + ' files</button><button type="button" class="gcfd-b" data-fd-go="zip">🗜 ZIP</button>' : '<button type="button" class="gcfd-b pri" data-fd-go="zip">⬇ Download ZIP (' + small.length + ')</button><button type="button" class="gcfd-b" data-fd-go="each">One by one</button>') : '') +
      (big.length ? '<button type="button" class="gcfd-b' + (small.length ? '' : ' pri') + '" data-fd-go="plans">⬇ Plan set' + (big.length === 1 ? '' : 's') + ' (' + big.length + ')</button>' : '');
  b.innerHTML = '<div class="gcfd-sel" data-fd-sel>' + esc(lbl) + '</div>' + warnBig + '<div class="gcfd-acts">' + btns + '</div><div class="gcfd-msg" data-fd-msg></div>';
}
function msg(o, t, bad){ var m = o.querySelector('[data-fd-msg]'); if (m) { m.textContent = t; m.className = 'gcfd-msg' + (bad ? ' bad' : ''); } }
function paintLog(o){
  var box = o.querySelector('[data-fd-log]'), pid = S.pid; if (!box) return;
  logRead(pid).then(function(l){
    if (!D.body.contains(box)) return;
    l = l.slice(-5).reverse();
    box.innerHTML = l.length ? '<div class="gcfd-gk">🕘 Downloaded from this job</div>' + l.map(function(x){ var d = new Date(x.at); return '<div class="gcfd-lr" data-fd-lr="' + esc(x.id) + '"><b>' + esc(x.by) + '</b> · ' + esc(isNaN(d) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + ' · ' + esc(x.n + ' file' + (x.n === 1 ? '' : 's') + ' (' + ({ zip: 'ZIP', share: 'shared', one: 'one file', each: 'one by one', plans: 'plan sets' }[x.how] || x.how) + ')') + '<small>' + esc(arr(x.files).slice(0, 6).join(', ') + (x.n > 6 ? ' …' : '')) + '</small></div>'; }).join('') : '';
  });
}
function go(o, how){
  if (S.busy) return; var L = selected(), small = L.filter(function(x){ return !x.big; }), big = L.filter(function(x){ return x.big; });
  if (!L.length) return;
  S.busy = true; var pid = S.pid, done = function(){ S.busy = false; paintLog(o); };
  var job = proj(pid) || {}, base = (s(job.autoPO || job.po) ? s(job.autoPO || job.po) + ' ' : '') + s(job.name || 'Job');
  var entries = small.map(function(it){ var g = GROUPS.map(function(x){ return x[0]; }).indexOf(it.g); return { name: ('0' + (g + 1)).slice(-2) + ' ' + GROUPS[g][1].replace(/\//g, '-') + '/' + it.name, it: it, get: function(){ return blobOf(it); } }; });
  var finish = function(h, list, bytes, text){ return logged(pid, h, list, bytes).then(function(){ msg(o, text); done(); }, function(){ msg(o, text); done(); }); };
  if (how === 'plans') {
    msg(o, 'Getting the plan set link' + (big.length === 1 ? '' : 's') + '…');
    var k = 0; (function next(){ if (k >= big.length) return finish('plans', big.map(function(x){ return x.name; }), big.reduce(function(a, x){ return a + x.size; }, 0), '✓ ' + big.length + ' plan set' + (big.length === 1 ? '' : 's') + ' downloading (big — keep the app open).');
      var it = big[k++]; planUrl(it).then(function(u){ saveUrl(u, it.name); later(next, 600); }, function(e){ msg(o, 'Could not get ' + it.name + ': ' + s(e && e.message), true); done(); }); })();
    return;
  }
  if (how === 'one') {
    var it1 = small[0]; msg(o, 'Getting ' + it1.name + '…');
    blobOf(it1).then(function(b){
      var f = asFile(b, it1.name);
      if (f && shareOk([f])) return W.navigator.share({ files: [f], title: it1.name }).then(function(){ return finish('share', [it1.name], b.size, '✓ Shared ' + it1.name); }, function(e){ if (e && e.name === 'AbortError') { msg(o, 'Not shared.'); done(); return; } saveBlob(b, it1.name); return finish('one', [it1.name], b.size, '✓ Downloaded ' + it1.name); });
      saveBlob(b, it1.name); return finish('one', [it1.name], b.size, '✓ Downloaded ' + it1.name);
    }, function(e){ msg(o, 'Could not get ' + it1.name + ' — ' + s(e && e.message) + '. Try again with a signal.', true); done(); });
    return;
  }
  if (how === 'share') {
    msg(o, 'Getting ' + small.length + ' files…');
    var got = [], i = 0;
    (function next(){
      if (i >= small.length) {
        var files = got.map(function(x){ return x.f; }).filter(Boolean);
        if (files.length && shareOk(files)) return W.navigator.share({ files: files, title: base + ' — documents' }).then(function(){ return finish('share', got.map(function(x){ return x.n; }), got.reduce(function(a, x){ return a + x.f.size; }, 0), '✓ Shared ' + files.length + ' files'); },
          function(e){ if (e && e.name === 'AbortError') { msg(o, 'Not shared.'); done(); return; } go2('zip'); });
        go2('zip'); return;
      }
      var it = small[i++]; blobOf(it).then(function(b){ got.push({ f: asFile(b, it.name), n: it.name }); next(); }, function(){ next(); });
    })();
    return;
  }
  function go2(h){ S.busy = false; go(o, h); }
  if (how === 'each') {
    var j = 0, names = [], bytes2 = 0;
    (function next(){ if (j >= small.length) return finish('each', names, bytes2, '✓ ' + names.length + ' files downloaded one by one.');
      var it = small[j++]; msg(o, 'Downloading ' + j + ' of ' + small.length + ': ' + it.name);
      blobOf(it).then(function(b){ saveBlob(b, it.name); names.push(it.name); bytes2 += b.size; later(next, 400); }, function(){ later(next, 0); }); })();
    return;
  }
  /* zip */
  msg(o, 'Making the ZIP…');
  zipTo(entries, base.replace(/[\\/:*?"<>|]+/g, '-') + ' — documents.zip', function(n, t, nm){ msg(o, 'Adding ' + n + ' of ' + t + ': ' + nm.split('/').pop()); }).then(function(z){
    return finish('zip', z.names.map(function(x){ return x.split('/').pop(); }), z.size, '✓ ZIP saved — ' + z.names.length + ' file' + (z.names.length === 1 ? '' : 's') + ', ' + mb(z.size) + (z.skipped.length ? ' · not included: ' + z.skipped.join(', ') : '') + (big.length ? ' · the plan sets: tap ⬇ Plan sets' : ''));
  }, function(e){
    if (e && e.name === 'AbortError') { msg(o, 'Not saved.'); done(); return; }
    warn(e); msg(o, 'The ZIP could not be made (' + s(e && e.message) + ') — downloading them one by one.'); go2('each');
  });
}
D.addEventListener('change', function(e){
  var t = e.target, o = t && t.closest && t.closest('.gcfd-ov'); if (!o) return;
  if (t.hasAttribute('data-fd-all')) { S.items.forEach(function(it){ if (it.file) S.sel[it.key] = t.checked; }); Array.prototype.forEach.call(o.querySelectorAll('[data-fd-ck]'), function(c){ if (!c.disabled) c.checked = t.checked; }); bar(o); return; }
  var k = t.getAttribute('data-fd-ck'); if (k) { S.sel[k] = t.checked; bar(o); }
}, true);
D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  var b = t.closest('[data-fd-go]'); if (b) { var o = b.closest('.gcfd-ov'); if (o) go(o, b.getAttribute('data-fd-go')); return; }
  b = t.closest('[data-gcfd="open"]'); if (b) { e.preventDefault(); e.stopPropagation(); open(b.getAttribute('data-pid')); return; }
  b = t.closest('[data-gcne]'); if (b) { e.preventDefault(); e.stopPropagation(); newEstimate(b.getAttribute('data-pid') || ''); }
}, true);

/* ══ 📐 New estimate: the builder for this job, the person's template pre-selected (patch PORTALTPL) ══ */
function newEstimate(pid){
  var p = pid ? proj(pid) : null;
  if (W._gcPhoneEst && W._gcPhoneEst.want()) { try { D.querySelectorAll('.gcfp-sheet,.gc-ra-sheet').forEach(function(o){ o.remove(); }); } catch (e) {} W._gcPhoneEst.open(p ? { pid: s(p.id), name: s(p.name) } : {}); return true; }   /*PHONEEST*/ /* a PM on a phone: the simple estimate, not the builder */
  try { D.querySelectorAll('.gcfp-sheet,.gc-ra-sheet').forEach(function(o){ o.remove(); }); } catch (e) {}
  var after = function(){ later(function(){ try { if (W._gcEstTpl && W._gcEstTpl.mountBuilder) W._gcEstTpl.mountBuilder(); } catch (e) { warn(e); } }, 1500); };
  if (W._gcEST3 && typeof W._gcEST3.newEst === 'function') {
    try { var dash = D.getElementById('_gcJobDash'); if (dash) dash.remove(); } catch (e) {}
    try { if (W._gcField && W._gcField.close) W._gcField.close(); } catch (e) {}
    W._gcEST3.newEst(p ? s(p.id) : ''); after(); return true;
  }
  if (W._gcField && typeof W._gcField.estimate === 'function') { W._gcField.estimate(p ? { pid: s(p.id), name: s(p.name) } : {}); after(); return true; }
  toast('The Estimate Builder is not on this phone yet.'); return false;
}
var NE_TILE = '<button type="button" class="gc-pmf-t" data-gcne="home"><span class="e">📐</span><span class="l">New estimate</span><small>Builder · your template</small></button>';
function neTile(){ try { if ((W._gcPhoneEst && W._gcPhoneEst.want()) || (W._gcQuickEst && W._gcQuickEst.want())) /* patch NETILE */ return NE_TILE.replace('Builder · your template', W._gcQuickEst && W._gcQuickEst.want() ? 'Notes · screenshot · file → our template' /* patch ESTANY */ : 'Your template → portal');   /* QUICKEST */ } catch (e) {} return NE_TILE; }   /*PHONEEST*/
function wrapHome(){
  var f = W._gcRaFieldTop; if (typeof f !== 'function' || f.__gcFD) return;
  var w = function(a, h0, kit){
    var h = f.apply(this, arguments);
    try {
      if (typeof h === 'string' && h.indexOf('data-gcne') < 0 && canEstimate(null) && !/data-ra-a="quickest"/.test(h)) {
        var i = h.indexOf('<div class="gc-pmf-q">');
        if (i >= 0) { var j = h.indexOf('</div>', i); if (j > 0) h = h.slice(0, j) + neTile() + h.slice(j); }
        else if ((i = h.indexOf('<div class="gc-ra-q"')) >= 0) { var j2 = h.indexOf('</div>', i); if (j2 > 0) h = h.slice(0, j2) + neTile().replace('gc-pmf-t', 'gc-ra-qb') + h.slice(j2); }
      }
    } catch (e) { warn(e); }
    return h;
  };
  Object.keys(f).forEach(function(k){ w[k] = f[k]; }); if (f.takes) w.takes = f.takes;
  w.__gcFD = true; W._gcRaFieldTop = w;
}

/* ══ the Field job page: ⬇ Job documents · 📐 New estimate ══ */
function decorate(pid){
  var ov = D.getElementById('_gcJobDash'), p = proj(pid); if (!ov || !p) return false;
  if (ov.querySelector('.gcfd-row[data-pid="' + s(p.id).replace(/"/g, '') + '"]')) return true;
  Array.prototype.forEach.call(ov.querySelectorAll('.gcfd-row'), function(x){ x.remove(); });
  var docs = canDocs(p), est = canEstimate(p); if (!docs && !est) return false;
  var row = D.createElement('div'); row.className = 'gcfd-row'; row.setAttribute('data-pid', s(p.id));
  row.innerHTML = (docs ? '<button type="button" class="gcfd-open" data-gcfd="open" data-pid="' + esc(p.id) + '"><span class="e">⬇</span><span>Job documents<small>Pick some or all — ZIP, share or print</small></span></button>' : '') +
    (est ? '<button type="button" class="gcfd-open ne" data-gcne="job" data-pid="' + esc(p.id) + '"><span class="e">📐</span><span>New estimate<small>For this job — your template</small></span></button>' : '');
  var top = ov.querySelector('.gcfp-top'), body = ov.querySelector('.gcfp-body') || ov.children[1];
  if (top) top.appendChild(row); else if (body) body.insertBefore(row, body.firstChild); else ov.appendChild(row);
  css();
  return true;
}
function wrapDash(){
  var f = W._gcJobDashboard; if (typeof f !== 'function' || f.__gcFD) return;
  var w = function(jobId){ var r = f.apply(this, arguments); var id = jobId && jobId.id ? jobId.id : jobId; later(function(){ try { decorate(id); } catch (e) { warn(e); } }, 0); later(function(){ try { decorate(id); } catch (e) {} }, 400); return r; };   /* after the page is on screen — never in the tap's own work */
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcFD = true; W._gcJobDashboard = w;
}

function css(){
  if (D.getElementById('gcfd-css')) return;
  var st = D.createElement('style'); st.id = 'gcfd-css';
  st.textContent = [
    '.gcfd-row{display:flex;flex-direction:column;gap:8px;margin:10px 0 4px}',
    '.gcfd-open{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;min-height:56px;padding:10px 14px;border:1px solid #e5e7eb;border-radius:14px;background:#fff;color:#111827;text-align:left;font:700 15px Inter,-apple-system,sans-serif;cursor:pointer;touch-action:manipulation}',
    '.gcfd-open .e{font-size:22px;width:30px;text-align:center}.gcfd-open small{display:block;font-weight:500;font-size:12px;color:#4b5563;margin-top:2px}.gcfd-open:active{transform:scale(.98)}',
    '.gcfd-ov{position:fixed;inset:0;z-index:2147483100;background:rgba(17,24,39,.45);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,Arial,sans-serif}',
    '.gcfd-in{background:#f9fafb;color:#111827;width:min(640px,100%);max-height:94vh;display:flex;flex-direction:column;border-radius:18px 18px 0 0;box-sizing:border-box;padding:12px 14px calc(12px + env(safe-area-inset-bottom,0px))}',
    '@media(min-width:700px){.gcfd-ov{align-items:center}.gcfd-in{border-radius:16px}}',
    '.gcfd-hd{display:flex;align-items:center;gap:8px}.gcfd-hd b{flex:1;font-size:18px}.gcfd-x{border:0;background:#e5e7eb;color:#111827;border-radius:999px;width:36px;height:36px;font-size:16px;cursor:pointer}',
    '.gcfd-sub{font-size:13px;color:#4b5563;margin:2px 0 6px}.gcfd-note{font-size:12.5px;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;border-radius:10px;padding:7px 10px;margin-bottom:8px}',
    '.gcfd-body{flex:1 1 auto;min-height:120px;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
    '.gcfd-all{display:flex;align-items:center;gap:10px;padding:10px 12px;margin:0 0 6px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;font-size:15px;cursor:pointer}.gcfd-all span{color:#4b5563;font-weight:500;font-size:13px}',
    '.gcfd-gk{font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#8a5a00;margin:12px 0 6px}',
    '.gcfd-it{display:flex;align-items:center;gap:10px;min-height:52px;margin:0 0 6px;padding:9px 12px;border:1px solid #e5e7eb;border-radius:12px;background:#fff;cursor:pointer;box-sizing:border-box}',
    '.gcfd-it input,.gcfd-all input{-webkit-appearance:checkbox!important;appearance:auto!important;display:inline-block!important;opacity:1!important;position:static!important;visibility:visible!important;width:22px!important;height:22px!important;min-width:22px;margin:0!important;flex:0 0 auto;accent-color:#b45309}.gcfd-it .tx{flex:1;min-width:0;overflow-wrap:anywhere;font-size:14px}.gcfd-it small{display:block;color:#4b5563;font-size:12px;margin-top:2px}',
    '.gcfd-it.off{opacity:.65;cursor:default}.gcfd-ln{flex:0 0 auto;font-size:13px;font-weight:700;color:#b45309;text-decoration:none;padding:6px 8px}',
    '.gcfd-bar{border-top:1px solid #e5e7eb;padding-top:8px;margin-top:6px}.gcfd-sel{font-size:13px;font-weight:700;margin-bottom:6px}',
    '.gcfd-acts{display:flex;gap:8px;flex-wrap:wrap}.gcfd-b{flex:1 1 auto;min-height:46px;border:1px solid #d1d5db;border-radius:12px;background:#fff;color:#111827;font:800 14px Inter,-apple-system,sans-serif;padding:8px 12px;cursor:pointer}.gcfd-b.pri{background:#b45309;border-color:#b45309;color:#fff}',
    '.gcfd-warn{font-size:12.5px;background:#fff7ed;color:#9a3412;border:1px solid #fdba74;border-radius:10px;padding:7px 10px;margin:0 0 8px}',
    '.gcfd-msg{font-size:13px;margin-top:6px;color:#166534;overflow-wrap:anywhere}.gcfd-msg.bad{color:#b42318}.gcfd-mut{color:#4b5563;font-size:13px;padding:8px 0}',
    '.gcfd-log{max-height:22vh;overflow:auto}.gcfd-lr{font-size:12.5px;padding:5px 0;border-bottom:1px solid #eef0f3}.gcfd-lr small{display:block;color:#4b5563}',
    '#gcfd-toast{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483300;background:#111827;color:#fff;padding:10px 16px;border-radius:10px;font:600 14px Inter,Arial,sans-serif;max-width:92vw;display:none}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
function start(){ css(); wrapDash(); wrapHome(); }
start(); later(start, 1500);
W._gcFieldDocs = { open: open, items: items, groupOf: groupOf, zipParts: zipParts, zipTo: zipTo, blobOf: blobOf, saveBlob: saveBlob, saveUrl: saveUrl, planUrl: planUrl, nameOf: nameOf, groups: GROUPS,   /*FIELDSIMPLE*/ canDocs: function(pid){ return canDocs(proj(pid)); }, canEstimate: function(pid){ return canEstimate(pid ? proj(pid) : null); }, newEstimate: newEstimate, decorate: decorate, logRead: logRead, state: function(){ return S; } };
try { console.log('[GC] ⬇ Field job documents (pick, ZIP, share) + 📐 New estimate (patch FIELDDOCS) — _gcFieldDocs'); } catch (e) {}
})();
