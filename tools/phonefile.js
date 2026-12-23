/* __GC_PATCH_PHONEFILE__ — 📷 Add Photo/File on the phone job screen: a receipt is read and becomes a job expense; nothing freezes.   (patch PHONEFILE, tools/patch_PHONEFILE.py)
   Owner 12/19 (iPhone, a commercial job): "I'm trying to add file and a receipt in here and it's not reading taking it and froze here",
   then: after picking the receipt he left the app and came back to a BLACK screen, and on reopening the app it was frozen again.
   ROOT CAUSES (seen in the offline harness):
     • Add Photo/File sent every picture to GrayCo Photos ("Customer can see this photo?") — a receipt was never read and never became
       an expense; only a non-image file reached the job's Documents.
     • The picture went into GrayCo Photos' upload queue at FULL size (a 12 MP phone photo, several MB), held in memory and in the
       phone's storage. Every start of the app (and every return to it) retried that queue: the full picture was read and decoded
       again for the upload and the thumbnail, again and again, with no limit on tries — on an iPhone that is enough for the system
       to kill the page (black screen) and to do it again at the next start (frozen).
     • GrayCo Photos' camera kept a stream that iOS had stopped while the app was in the background, so on return the camera
       stayed black.
   NOW:
     • Add Photo/File asks once: 🧾 Receipt (read it → a job expense) · 📷 Job photo (GrayCo Photos) · 📄 Save to the job's Documents.
     • A receipt: the picture is turned upright, made small (≤ 1600 px) first, saved to the job's Documents, then read with a clear
       "Reading the receipt…" state and a time limit. Read → a form with the vendor, date, total and tax filled in → 💾 Save
       expense (the job's Spent goes up). Not read (no AI, no signal, too long) → a plain message with "Save without reading": the
       file is already on the job and the same form opens empty to type it in.
     • Big photos are made small before they are kept anywhere (photos, documents, receipts, GrayCo Photos' camera roll picks).
     • GrayCo Photos' queue: a picture that failed twice stops retrying and shows "📎 Couldn't save — tap to retry or discard";
       a big one waiting from before is made small first; each try has a time limit; the first try waits until the app is up.
     • Leaving the app stops the camera; coming back closes anything left over that would cover the screen (a dark empty layer,
       GrayCo Photos' "hide everything else" without its screen) and a camera opens a fresh stream.
   Desktop is not changed (the same flow only runs where Add Photo/File is tapped). No alert / confirm / prompt. */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_PHONEFILE__) return; W.__GC_PATCH_PHONEFILE__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC PHONEFILE]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function proj(id){ id = s(id); return arr(crm().projects).filter(function(p){ return p && s(p.id) === id; })[0] || null; }
function me(){ try { var u = typeof W._gcMe === 'function' ? W._gcMe() : null; if (u) return u; } catch (e) {} var e0 = ''; try { e0 = s(localStorage.getItem('grayco_user')); } catch (e) {} return arr(crm().users).filter(function(u){ return u && (s(u.email).toLowerCase() === e0.toLowerCase() || s(u.name) === e0); })[0] || { name: e0 }; }
function today(){ try { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); } catch (e) { return new Date().toISOString().slice(0, 10); } }
function uid(p){ return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function money(n){ return '$' + (Math.round(num(n) * 100) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function timeout(p, ms, why){ return new Promise(function(res, rej){ var done = false; later(function(){ if (!done) { done = true; rej(new Error(why || 'it took too long')); } }, ms); Promise.resolve(p).then(function(v){ if (!done) { done = true; res(v); } }, function(e){ if (!done) { done = true; rej(e); } }); }); }
var isImg = function(f){ return !!f && (/^image\//.test(s(f.type)) || /\.(jpe?g|png|heic|heif|webp|gif|bmp)$/i.test(s(f.name))); };

/* ── a picture made small and upright before it is kept anywhere ── */
var MAXPX = 1600, JPGQ = 0.8, SMALL = 150 * 1024, CAP = 25 * 1024 * 1024, STATS = { last: null, n: 0 };
function decode(blob){
  var viaImg = function(){ return new Promise(function(res, rej){
    var u = ''; try { u = URL.createObjectURL(blob); } catch (e) { return rej(e); }
    var im = new Image(); im.decoding = 'async';
    im.onload = function(){ res({ src: im, w: im.naturalWidth, h: im.naturalHeight, done: function(){ try { URL.revokeObjectURL(u); } catch (e) {} } }); };
    im.onerror = function(){ try { URL.revokeObjectURL(u); } catch (e) {} rej(new Error('this phone could not open the picture')); };
    im.src = u;
  }); };
  var p = typeof W.createImageBitmap === 'function'
    ? W.createImageBitmap(blob, { imageOrientation: 'from-image' }).then(function(b){ return { src: b, w: b.width, h: b.height, done: function(){ try { b.close(); } catch (e) {} } }; }, viaImg)
    : viaImg();
  return timeout(p, 15000, 'the picture took too long to open');
}
/* opt: { max, q, enhance(ctx, w, h) } — returns a File (the original when it is small already, not a picture, or cannot be opened) */
function shrink(file, opt){
  opt = opt || {};
  if (!file || !isImg(file)) return Promise.resolve(file);
  var name = s(file.name) || 'photo.jpg';
  if (!opt.force && !opt.enhance && file.size <= SMALL && /jpe?g/i.test(s(file.type))) return Promise.resolve(file);
  return decode(file).then(function(d){
    try {
      var max = opt.max || MAXPX, sc = Math.min(1, max / Math.max(d.w, d.h)), w = Math.max(1, Math.round(d.w * sc)), h = Math.max(1, Math.round(d.h * sc));
      var c = D.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(d.src, 0, 0, w, h);
      if (typeof opt.enhance === 'function') { try { opt.enhance(x, w, h); } catch (e) { warn(e); } }
      return new Promise(function(res){ c.toBlob(function(b){ c.width = c.height = 1; res(b); }, 'image/jpeg', opt.q || JPGQ); }).then(function(b){
        if (!b || (!opt.enhance && b.size >= file.size && /jpe?g/i.test(s(file.type)) && sc === 1)) return file;
        var out; try { out = new File([b], name.replace(/\.[a-z0-9]{2,5}$/i, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified || Date.now() }); } catch (e) { out = b; out.name = name; }
        STATS.n++; STATS.last = { name: name, inBytes: file.size, outBytes: out.size, inW: d.w, inH: d.h, outW: w, outH: h };
        return out;
      });
    } finally { d.done(); }
  }, function(e){
    if (file.size > CAP) throw new Error('the picture is too big (' + Math.round(file.size / 1048576) + ' MB) and could not be made smaller');
    return file;
  });
}

/* ── a small sheet (light, like the phone job screen) ── */
var CSS = '#gc-pf-ov{position:fixed;inset:0;z-index:2147483200;background:rgba(15,23,42,.45);display:flex;align-items:flex-end;justify-content:center;font:15px Inter,-apple-system,sans-serif;color:#0f172a}' +
  '#gc-pf-ov .pf-card{background:#fff;width:100%;max-width:520px;max-height:92vh;overflow:auto;border-radius:18px 18px 0 0;padding:16px 16px calc(18px + env(safe-area-inset-bottom,0px));box-shadow:0 -10px 30px rgba(0,0,0,.25)}' +
  '#gc-pf-ov h3{margin:0 0 4px;font:800 18px Inter,-apple-system,sans-serif}#gc-pf-ov .pf-sub{color:#64748b;font-size:13px;margin-bottom:12px;word-break:break-word}' +
  '#gc-pf-ov .pf-btn{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;margin:0 0 8px;padding:10px 14px;border-radius:14px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font:700 16px Inter,-apple-system,sans-serif;text-align:left;cursor:pointer}' +
  '#gc-pf-ov .pf-btn.go{background:#16a34a;border-color:#16a34a;color:#fff;justify-content:center}#gc-pf-ov .pf-btn.pick{border-color:#2563eb;background:#eff6ff}#gc-pf-ov .pf-btn small{display:block;font-weight:500;font-size:12.5px;color:#64748b}' +
  '#gc-pf-ov .pf-btn.ghost{justify-content:center;color:#475569}#gc-pf-ov .pf-row{display:flex;gap:8px}#gc-pf-ov .pf-row>*{flex:1}' +
  '#gc-pf-ov label.pf-f{display:block;font-size:12.5px;font-weight:700;color:#475569;margin:8px 0 3px}#gc-pf-ov input.pf-in,#gc-pf-ov select.pf-in{width:100%;box-sizing:border-box;min-height:46px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:11px;font:16px Inter,-apple-system,sans-serif;background:#fff;color:#0f172a}' +
  '#gc-pf-ov .pf-check{border-color:#f59e0b!important;background:#fffbeb!important;box-shadow:0 0 0 2px rgba(245,158,11,.25)}#gc-pf-ov .pf-hint{font-size:12px;color:#b45309;margin-top:2px}' +
  '#gc-pf-ov .pf-msg{padding:12px;border-radius:12px;margin:0 0 12px;font-size:14.5px;line-height:1.4}#gc-pf-ov .pf-msg.bad{background:#fef2f2;border:1px solid #fecaca;color:#991b1b}#gc-pf-ov .pf-msg.ok{background:#f0fdf4;border:1px solid #bbf7d0;color:#166534}#gc-pf-ov .pf-msg.wait{background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a}' +
  '#gc-pf-ov .pf-spin{display:inline-block;width:16px;height:16px;border:3px solid #bfdbfe;border-top-color:#2563eb;border-radius:50%;animation:gcpfspin .9s linear infinite;vertical-align:-3px;margin-right:8px}@keyframes gcpfspin{to{transform:rotate(360deg)}}' +
  '#gc-pf-ov .pf-thumb{display:block;max-width:100%;max-height:160px;margin:0 auto 10px;border-radius:10px;border:1px solid #e2e8f0}' +
  'body:has(#gc-pf-ov) [data-gc-nodupes-toast],html._fieldmode [data-gc-nodupes-toast]{pointer-events:none!important}' +   /* the "already in the CRM" note does not block the sheet's buttons or the phone tabs */
  '#gc-pf-toast{position:fixed;left:50%;transform:translateX(-50%);top:calc(12px + env(safe-area-inset-top,0px));z-index:2147483300;pointer-events:none;max-width:92vw;background:#0f172a;color:#fff;padding:11px 16px;border-radius:12px;font:700 14px Inter,-apple-system,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3)}' +
  '#gc-pf-stuck{position:fixed;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:2147482000;min-height:46px;border-radius:13px;border:1px solid #fca5a5;background:#fff1f2;color:#9f1239;font:800 14.5px Inter,-apple-system,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.15)}';
CSS += '@media (min-width:800px){#gc-pf-ov{align-items:center}#gc-pf-ov .pf-card{border-radius:18px}}';   /* patch PMEXP: a computer: in the middle */
function css(){ if (D.getElementById('gc-pf-css')) return; var st = D.createElement('style'); st.id = 'gc-pf-css'; st.textContent = CSS; D.head.appendChild(st); }
function toast(t){ try { var o = D.getElementById('gc-pf-toast'); if (o) o.remove(); css(); o = D.createElement('div'); o.id = 'gc-pf-toast'; o.setAttribute('role', 'status'); o.textContent = t; D.body.appendChild(o); later(function(){ try { o.remove(); } catch (e) {} }, 4200); } catch (e) {} }
var SH = null;
function sheet(html){
  css(); closeSheet();
  var ov = D.createElement('div'); ov.id = 'gc-pf-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gc-pu-own', '1');   /* a bottom sheet of its own: the phone app does not turn it into a page */
  try { ov.style.setProperty('visibility', 'visible', 'important'); } catch (e) {}
  ov.innerHTML = '<div class="pf-card">' + html + '</div>';
  D.body.appendChild(ov);
  SH = { ov: ov, card: ov.firstChild, set: function(h){ ov.firstChild.innerHTML = h; } };
  return SH;
}
function closeSheet(){ try { var o = D.getElementById('gc-pf-ov'); if (o) o.remove(); } catch (e) {} SH = null; }

/* ── the job's Documents (the field file flow's own store, patch FIELDFILE) ── */
function fp(){ return W._gcFP || {}; }
function saveDoc(p, file, cat){
  if (typeof W._gcStoreFile !== 'function') return Promise.reject(new Error('file storage is not ready yet'));
  return timeout(W._gcStoreFile(file, { kind: 'doc', pid: s(p.id), name: s(file.name) || 'file' }), 30000, 'saving the file took too long').then(function(m){
    if (!m || !m.ref) throw new Error('no file reference');
    var t = new Date().toISOString(), u = me();
    var rec = { id: 'fdoc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pid: s(p.id), projectId: s(p.id), name: s(file.name) || 'File', fileName: s(file.name),
      cat: cat || 'document', type: s(m.type || file.type), size: m.size || file.size || 0, ref: m.ref, hash: s(m.hash), uploaded: today(), uploadedAt: t, by: s(u.name), source: 'field', savedAt: t, updatedAt: t };
    if (cat === 'receipt') { rec.tag = 'receipt'; rec.kind = 'receipt'; }
    var add = fp().addJobDoc;
    return Promise.resolve(typeof add === 'function' ? add(rec) : null).then(function(){ return rec; });
  });
}

/* ── 📷 Add Photo/File ── */
/* the job's "✍ Signed copies?" card (patch SIGNREPLACE) asks about every non-image pick; a picture named .HEIC has no type in some browsers: not a signed paper */
W.addEventListener('change', function(e){ try { var t = e.target; if (t && t.getAttribute && t.type === 'file' && t.files && t.files.length && Array.prototype.every.call(t.files, isImg)) t.setAttribute('data-bp-pick', '1'); } catch (x) {} }, true);
var ACCEPT = 'image/*,.heic,.heif,application/pdf,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt';
function pick(p, opt){
  if (!p || !p.id) return null;
  var i = D.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = ACCEPT;
  i.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; i.setAttribute('data-gc-keep', '1'); i.setAttribute('data-gc-pf', '1');
  i.onchange = function(){ var all = Array.prototype.slice.call(i.files || []); try { i.remove(); } catch (e) {} if (all.length) chooseKind(p, all, opt || {}); };
  D.body.appendChild(i); i.click();
  return i;
}
function chooseKind(p, files, opt){
  var imgs = files.filter(isImg), allImg = imgs.length === files.length;
  var names = files.map(function(f){ return s(f.name) || 'file'; });
  var guess = files.some(function(f){ return /receipt|rcpt|invoice|ticket/i.test(s(f.name)); });
  var h = '<h3>What did you add?</h3><div class="pf-sub">' + esc(names.slice(0, 4).join(', ') + (names.length > 4 ? ' + ' + (names.length - 4) + ' more' : '')) + ' · ' + esc(p.name) + '</div>' +
    '<button type="button" class="pf-btn' + (guess ? ' pick' : '') + '" data-pf="receipt">🧾 <span>Receipt<small>Read it and add it to this job\'s expenses</small></span></button>' +
    (allImg ? '<button type="button" class="pf-btn" data-pf="photo">📷 <span>Job photo<small>GrayCo Photos for this job</small></span></button>' : '') +
    '<button type="button" class="pf-btn" data-pf="doc">📄 <span>File for the job<small>Saved to this job\'s Documents</small></span></button>' +
    '<button type="button" class="pf-btn ghost" data-pf="x">Cancel</button>';
  var sh = sheet(h);
  sh.ov.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-pf]'); if (!b) { if (e.target === sh.ov) closeSheet(); return; }
    var k = b.getAttribute('data-pf'); closeSheet();
    if (k === 'receipt') receipts(p, files);
    else if (k === 'photo') photos(p, files);
    else if (k === 'doc') docs(p, files);
  });
}
/* ── 🧾 Receipt on the job screen: 📷 Take photo · 🖼 Choose photo · 📄 Choose file (several at once) → read onto THIS job ── */
var RC_SRC = { cam: { accept: 'image/*', capture: 1, multi: 0 }, lib: { accept: 'image/*,.heic,.heif', multi: 1 }, file: { accept: 'application/pdf,.pdf,image/*,.heic,.heif', multi: 1 } };
function receiptInput(p, k){
  var o = RC_SRC[k]; if (!o || !p) return null;
  var i = D.createElement('input'); i.type = 'file'; i.accept = o.accept; if (o.multi) i.multiple = true; if (o.capture) i.setAttribute('capture', 'environment');
  i.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; i.setAttribute('data-gc-keep', '1'); i.setAttribute('data-bp-pick', '1'); i.setAttribute('data-gc-rc', k);
  i.onchange = function(){ var all = Array.prototype.slice.call(i.files || []); try { i.remove(); } catch (e) {} if (all.length) receipts(p, all); };
  D.body.appendChild(i); i.click();
  return i;
}
function receiptMenu(p){
  if (!p || !p.id) return null;
  var h = '<h3>🧾 Add a receipt</h3><div class="pf-sub">It is read and added to ' + esc(p.name) + '\'s expenses; the picture or file goes in this job\'s files. You can pick several.</div>' +
    '<button type="button" class="pf-btn pick" data-rc-src="cam">📷 <span>Take photo<small>Use the camera</small></span></button>' +
    '<button type="button" class="pf-btn" data-rc-src="lib">🖼 <span>Choose photo<small>From your photos (one or more)</small></span></button>' +
    '<button type="button" class="pf-btn" data-rc-src="file">📄 <span>Choose file<small>A PDF or picture, like an e-mailed receipt</small></span></button>' +
    (typeof W._gcFieldLogExpense === 'function' ? '<button type="button" class="pf-btn" data-rc-src="type">✏️ <span>Type it in<small>You can add the PDF or photo there too</small></span></button>' : '') +
    '<button type="button" class="pf-btn ghost" data-rc-src="x">Cancel</button>';
  var sh = sheet(h); sh.ov.setAttribute('data-gc-rcmenu', s(p.id));
  sh.ov.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-rc-src]'); if (!b) { if (e.target === sh.ov) closeSheet(); return; }
    var k = b.getAttribute('data-rc-src'); closeSheet();
    if (k === 'type') typed(p);   /* patch PMEXP */
    else if (k !== 'x') receiptInput(p, k);
  });
  return sh;
}
function jobNow(){ var cj = W._gcCurrentJob, pid = cj && typeof cj === 'object' ? s(cj.id) : s(cj); if (!pid) { var d = D.getElementById('_gcJobDash'), e = d && (d.querySelector('.gcfp-body [data-pid]') || d.querySelector('[data-pid]')); pid = e ? s(e.getAttribute('data-pid')) : ''; } return proj(pid); }
/* the job screen's 🧾 Snap a receipt tile (and the PM layout's 🧾 Receipt button) opens the menu above */
W.addEventListener('click', function(e){
  try {
    var b = e.target && e.target.closest && e.target.closest('#_gcJobDash [data-pmf-a="receipt"],#_gcJobDash [data-fs-j="receipt"],#_gcJobDash [data-fm="receipt"]'); if (!b) return;
    var p = proj(b.getAttribute('data-pid')) || jobNow(); if (!p) return;
    e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    receiptMenu(p);
  } catch (x) { warn(x); }
}, true);
function photos(p, files){
  var P = W._gcPhotos;
  if (!(P && typeof P.capture === 'function')) return docs(p, files);
  toast('Getting ' + files.length + ' photo' + (files.length === 1 ? '' : 's') + ' ready…');
  return files.reduce(function(pr, f){ return pr.then(function(l){ return shrink(f).then(function(x){ return l.concat([x]); }, function(e){ toast('Not added: ' + s(f.name) + ' (' + s(e && e.message) + ')'); return l; }); }); }, Promise.resolve([])).then(function(small){
    if (!small.length) return null;
    return P.capture(p.id, small, 'During').then(function(o){
      if (o && !o.cancelled) { var n = arr(o.added).length; toast(n ? '📸 ' + n + ' photo' + (n === 1 ? '' : 's') + ' added to GrayCo Photos' : (o.dup ? 'Already in GrayCo Photos' : 'No photo added')); }
      return o;
    });
  }).then(null, function(e){ toast('The photo was not saved: ' + s(e && e.message || e)); });
}
function docs(p, files){
  toast('Saving ' + files.length + ' file' + (files.length === 1 ? '' : 's') + ' to this job…');
  return files.reduce(function(pr, f){ return pr.then(function(l){ return shrink(f).then(function(x){ return l.concat([x]); }, function(){ return l.concat([f]); }); }); }, Promise.resolve([])).then(function(list){
    if (typeof fp().docsUpload === 'function') return fp().docsUpload(p, list);
    var ok = 0; return list.reduce(function(pr, f){ return pr.then(function(){ return saveDoc(p, f, 'document').then(function(){ ok++; }, warn); }); }, Promise.resolve()).then(function(){ toast('📄 ' + ok + ' file' + (ok === 1 ? '' : 's') + ' added to this job\'s Documents'); return ok; });
  });
}

/* ── 🧾 a receipt → the job's Documents + a job expense ── */
var PDF_MAX = 8 * 1048576, READ_MS = 40000, CATS = ['Materials', 'Fuel', 'Equipment', 'Tools', 'Permits & fees', 'Dump / disposal', 'Meals', 'Other'];
var R = null;   /* the receipt on the sheet: { p, file, small, doc, state, at, out, err } */
function receipts(p, files){
  var list = files.slice();
  (function next(){ var f = list.shift(); if (!f) return; receipt(p, f, list.length).then(function(){ if (list.length) later(next, 300); }); })();
}
function receipt(p, file, more){
  var r = R = { p: p, file: file, small: null, doc: null, state: 'reading', at: Date.now(), out: null, err: '', more: more || 0, id: uid('rc') };
  return new Promise(function(done){
    r.done = done;
    paintReading(r);
    shrink(file, prep()).then(null, function(e){ if (file.size > CAP) throw e; return file; }).then(function(small){
      r.small = small;
      paintReading(r);
      var saved = saveDoc(p, small, 'receipt').then(function(d){ r.doc = d; return d; }, function(e){ r.docErr = s(e && e.message || e); warn(e); return null; });
      return saved.then(function(){ return read(r); });
    }).then(function(o){
      if (R !== r || r.state !== 'reading') return;
      r.out = o; r.state = 'form'; paintForm(r, o);
    }, function(e){
      if (R !== r || r.state !== 'reading') return;
      r.err = s(e && e.message || e) || 'it could not be read'; r.state = 'failed'; paintFailed(r);
    });
  });
}
function prep(){ var f = W._gcPhoneFile && W._gcPhoneFile.prep; return typeof f === 'function' ? f() : {}; }   /* PHONEFILE2: upright, contrast for a crumpled receipt */
function read(r){
  var A = W._gcAUTAI;
  if (!A || typeof A.readReceipt !== 'function') return Promise.reject(new Error('the receipt reader is not loaded on this phone'));
  if (W.navigator && W.navigator.onLine === false) return Promise.reject(new Error('no signal right now'));
  var f = r.small || r.file;
  if (/\.pdf$/i.test(s(f.name)) && !/pdf/i.test(s(f.type))) { try { f = new File([f], s(f.name), { type: 'application/pdf' }); } catch (e) {} }   /* a PDF the phone gave no type: still read as a PDF */
  if (/pdf/i.test(s(f.type)) && f.size > PDF_MAX) return Promise.reject(new Error('this PDF is too big to read (' + Math.round(f.size / 1048576) + ' MB) — type in the store and total'));
  return timeout(A.readReceipt(f), READ_MS, 'reading took longer than ' + Math.round(READ_MS / 1000) + ' seconds');
}
function head(r, t){ return '<h3>' + t + '</h3><div class="pf-sub">' + esc((r.file && s(r.file.name)) || 'Receipt') + ' · ' + esc(r.p.name) + (r.more ? ' · ' + r.more + ' more after this' : '') + '</div>'; }
function paintReading(r){
  if (R !== r) return;
  var sh = SH && SH.ov.getAttribute('data-rc') === r.id ? SH : sheet(''); sh.ov.setAttribute('data-rc', r.id);
  sh.set(head(r, '🧾 Receipt') + '<div class="pf-msg wait" data-pf-state="reading"><span class="pf-spin"></span>Reading the receipt… <small style="display:block;margin-top:4px;color:#475569">This can take up to ' + Math.round(READ_MS / 1000) + ' seconds.' + (r.doc ? ' The file is saved on the job.' : '') + '</small></div>' +
    '<button type="button" class="pf-btn ghost" data-rc-a="manual">Save without reading</button>');
  bind(sh, r);
}
function paintFailed(r){
  if (R !== r) return;
  var sh = sheet(''); sh.ov.setAttribute('data-rc', r.id);
  sh.set(head(r, '🧾 Receipt') + '<div class="pf-msg bad" data-pf-state="failed"><b>Couldn\'t read this receipt.</b> ' + esc(plain(r.err)) + '<br>' +
    (r.doc ? 'The file is saved on this job\'s Documents.' : (r.docErr ? 'The file was not saved yet (' + esc(r.docErr) + ').' : '')) + '</div>' +
    '<button type="button" class="pf-btn go" data-rc-a="manual">Save without reading</button>' +
    '<div class="pf-row"><button type="button" class="pf-btn" data-rc-a="again" style="justify-content:center">↻ Try again</button><button type="button" class="pf-btn ghost" data-rc-a="x">Close</button></div>');
  bind(sh, r);
}
function plain(e){
  e = s(e);
  if (/api[_ ]?key|\bkey\b|not configured|not set|ANTHROPIC|\b50[03]\b/i.test(e)) return 'The receipt reader is not set up on the server yet.';
  if (/took long|timeout|too long/i.test(e)) return 'Reading took too long.';
  if (/signal|offline|failed to fetch|network|load failed/i.test(e)) return 'No signal right now.';
  return e.charAt(0).toUpperCase() + e.slice(1) + (/[.!?]$/.test(e) ? '' : '.');
}
function field(id, label, val, type, check, extra){
  return '<label class="pf-f" for="' + id + '">' + label + '</label><input id="' + id + '" class="pf-in' + (check ? ' pf-check' : '') + '" type="' + (type || 'text') + '" value="' + esc(val) + '"' + (extra || '') + '>' + (check ? '<div class="pf-hint">' + esc(check) + '</div>' : '');
}
/* o: what was read (or null for "Save without reading"); conf: { vendor, date, total, tax: 'high'|'medium'|'low' } (PHONEFILE2) */
function paintForm(r, o){
  if (R !== r) return;
  o = o || {};
  var conf = (W._gcPhoneFile && typeof W._gcPhoneFile.confOf === 'function') ? W._gcPhoneFile.confOf(o) : {};
  var chk = function(k){ return conf[k] === 'low' ? 'Check this — it was hard to read' : (conf[k] === 'missing' ? 'Could not read it — type it in' : ''); };
  var tot = o.total == null || o.total === '' || !(num(o.total) > 0) ? '' : num(o.total).toFixed(2);
  var date = /^\d{4}-\d{2}-\d{2}$/.test(s(o.date)) ? s(o.date) : today();
  var cat = ''; try { cat = W._gcAUTAI && W._gcAUTAI.catFor ? s(W._gcAUTAI.catFor(s(o.vendor))) : ''; } catch (e) {}
  var thumb = ''; try { if (r.small && isImg(r.small)) { r.url = r.url || URL.createObjectURL(r.small); thumb = '<img class="pf-thumb" alt="the receipt" src="' + r.url + '">'; } } catch (e) {}
  var read = !!r.out;
  var sh = sheet(''); sh.ov.setAttribute('data-rc', r.id);
  sh.set(head(r, read ? '🧾 Receipt read — check it' : '🧾 Type in the receipt') +
    (read ? '<div class="pf-msg ok" data-pf-state="form">Read' + (Object.keys(conf).some(function(k){ return conf[k] === 'low' || conf[k] === 'missing'; }) ? ' — the boxes in yellow need a look.' : '.') + '</div>' : '<div class="pf-msg wait" data-pf-state="manual">' + (r.doc ? 'The receipt is saved on the job. ' : '') + 'Type the store and the total.</div>') + thumb +
    field('gc-pf-vendor', 'Store / vendor', s(o.vendor), 'text', read ? chk('vendor') : '') +
    '<div class="pf-row"><div>' + field('gc-pf-date', 'Date', date, 'date', read ? chk('date') : '') + '</div><div>' + field('gc-pf-total', 'Total $', tot, 'text', read ? (tot ? chk('total') : 'Could not read the total — type it in') : '', ' inputmode="decimal" placeholder="0.00"') + '</div></div>' +
    '<div class="pf-row"><div>' + field('gc-pf-tax', 'Tax $', o.tax == null || o.tax === '' ? '' : num(o.tax).toFixed(2), 'text', read ? chk('tax') : '', ' inputmode="decimal" placeholder="optional"') + '</div><div><label class="pf-f" for="gc-pf-cat">Category</label><select id="gc-pf-cat" class="pf-in">' +
      CATS.map(function(c){ return '<option' + (c === (cat || 'Materials') ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + (cat && CATS.indexOf(cat) < 0 ? '<option selected>' + esc(cat) + '</option>' : '') + '</select></div></div>' +
    '<div class="pf-msg bad" data-pf-err style="display:none;margin-top:10px"></div>' +
    '<button type="button" class="pf-btn go" data-rc-a="save" style="margin-top:12px">💾 Save expense to ' + esc(r.p.name) + '</button>' +
    '<button type="button" class="pf-btn ghost" data-rc-a="x">Cancel' + (r.doc ? ' (the file stays on the job)' : '') + '</button>');
  bind(sh, r);
}
function bind(sh, r){
  if (sh.ov.__pfb === r.id) return; sh.ov.__pfb = r.id;
  sh.ov.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-rc-a]'); if (!b || R !== r) return;
    var a = b.getAttribute('data-rc-a');
    if (a === 'manual') { r.state = 'form'; r.out = null; paintForm(r, null); }
    else if (a === 'again') { r.state = 'reading'; r.at = Date.now(); paintReading(r); read(r).then(function(o){ if (R === r && r.state === 'reading') { r.out = o; r.state = 'form'; paintForm(r, o); } }, function(er){ if (R === r && r.state === 'reading') { r.err = s(er && er.message || er); r.state = 'failed'; paintFailed(r); } }); }
    else if (a === 'save') saveExpense(r);
    else if (a === 'attach') attach(r);   /* patch PMEXP */
    else if (a === 'x') finish(r);
  });
}
/* ── patch PMEXP: ✏️ type an expense on the job (phone, and ＋ Add expense on a computer); a PDF or photo can be attached and fills the empty boxes ── */
function typed(p){
  if (!p || !p.id) return null;
  var r = R = { p: p, file: null, small: null, doc: null, state: 'form', typed: true, at: Date.now(), out: null, err: '', more: 0, id: uid('rc') };
  var sh = sheet(''); sh.ov.setAttribute('data-rc', r.id); sh.ov.setAttribute('data-gc-exp-type', s(p.id));
  sh.set('<h3>＋ Add expense</h3><div class="pf-sub">' + esc(p.name) + '. If the receipt or card charge comes in by itself later, it joins this one and is counted once.</div>' +
    '<button type="button" class="pf-btn" data-rc-a="attach">📎 <span>Attach the PDF or a photo<small>It fills in the boxes. Not required.</small></span></button><div data-pf-att></div>' +
    field('gc-pf-vendor', 'Store / vendor', '', 'text', '', ' autocomplete="off"') +
    '<div class="pf-row"><div>' + field('gc-pf-date', 'Date', today(), 'date', '') + '</div><div>' + field('gc-pf-total', 'Total $', '', 'text', '', ' inputmode="decimal" placeholder="0.00"') + '</div></div>' +
    '<div class="pf-row"><div>' + field('gc-pf-tax', 'Tax $', '', 'text', '', ' inputmode="decimal" placeholder="optional"') + '</div><div><label class="pf-f" for="gc-pf-cat">Category</label><select id="gc-pf-cat" class="pf-in">' + CATS.map(function(c){ return '<option>' + esc(c) + '</option>'; }).join('') + '</select></div></div>' +
    field('gc-pf-note', 'What was it for?', '', 'text', '', ' placeholder="optional"') +
    '<label style="display:flex;align-items:center;gap:10px;margin:12px 0 0;font-size:14px;cursor:pointer"><input id="gc-pf-own" type="checkbox" style="width:22px!important;height:22px!important;min-height:0!important;flex:none;-webkit-appearance:checkbox!important;appearance:auto!important;margin:0">I paid with my own card or cash. Pay me back.</label>' +
    '<div class="pf-msg bad" data-pf-err style="display:none;margin-top:10px"></div>' +
    '<button type="button" class="pf-btn go" data-rc-a="save" style="margin-top:12px">Save expense</button><button type="button" class="pf-btn ghost" data-rc-a="x">Cancel</button>');
  bind(sh, r);
  if (!/iPhone|iPad|Android/i.test(W.navigator.userAgent)) later(function(){ var v = D.getElementById('gc-pf-vendor'); if (v && !v.value) v.focus(); }, 60);
  return sh;
}
function attach(r){
  var i = D.createElement('input'); i.type = 'file'; i.accept = RC_SRC.file.accept;
  i.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; i.setAttribute('data-gc-keep', '1'); i.setAttribute('data-bp-pick', '1'); i.setAttribute('data-gc-rc', 'attach');
  i.onchange = function(){ var f = i.files && i.files[0]; try { i.remove(); } catch (e) {} if (f && R === r) attached(r, f); };
  D.body.appendChild(i); i.click(); return i;
}
function attached(r, f){
  var say = function(c, h){ var o = SH && R === r && SH.ov.querySelector('[data-pf-att]'); if (o) o.innerHTML = '<div class="pf-msg ' + c + '" data-pf-att-st="' + c + '">' + h + '</div>'; };
  r.file = f; r.small = null; r.doc = null; r.docErr = '';
  say('wait', '<span class="pf-spin"></span>Reading ' + esc(f.name) + '… you can keep typing.');
  r.wait = shrink(f, prep()).then(null, function(e){ if (f.size > CAP) throw e; return f; }).then(function(small){ r.small = small; return saveDoc(r.p, small, 'receipt'); })
    .then(function(d){ r.doc = d; }, function(e){ r.docErr = s(e && e.message || e); warn(e); });
  return r.wait.then(function(){ return r.small ? read(r) : Promise.reject(new Error(r.docErr)); }).then(function(o){
    if (R !== r || !o) return; r.out = o;
    var put = function(id, v){ var b = D.getElementById(id); if (b && v && !s(b.value)) b.value = v; };
    put('gc-pf-vendor', s(o.vendor)); if (num(o.total) > 0) put('gc-pf-total', num(o.total).toFixed(2)); if (o.tax != null && o.tax !== '') put('gc-pf-tax', num(o.tax).toFixed(2));
    var d = D.getElementById('gc-pf-date'); if (d && d.value === today() && /^\d{4}-\d{2}-\d{2}$/.test(s(o.date))) d.value = s(o.date);
    try { var c = W._gcAUTAI && W._gcAUTAI.catFor ? s(W._gcAUTAI.catFor(s(o.vendor))) : '', q = D.getElementById('gc-pf-cat'); if (c && q && q.value === CATS[0] && CATS.indexOf(c) >= 0) q.value = c; } catch (e) {}
    var t = D.getElementById('gc-pf-total'), off = t && num(o.total) > 0 && Math.abs(num(t.value) - num(o.total)) > 0.009;
    say(off ? 'wait' : 'ok', '📎 ' + esc(f.name) + (off ? '. It says ' + money(num(o.total)) + ', you typed ' + money(num(t.value)) + '. Check the total.' : ' attached. Check the boxes, then save.'));
  }).then(null, function(e){ if (R !== r) return; say(r.doc ? 'wait' : 'bad', '📎 ' + esc(f.name) + (r.doc ? ' is attached. ' + esc(plain(e && e.message)) + ' Type the store and total.' : ' was not saved: ' + esc(r.docErr || s(e && e.message)))); });
}
/* the same purchase is on the job already: a person's own → say so once; one that came in by itself → join it (one expense) */
function already(exp, list){
  var B = W._gcSameBuy, out = { auto: null, other: null }; if (!B || !B.handMatch) return out;
  arr(list).forEach(function(e){ if (!e || !B.live(e)) return; var m = B.handMatch(exp, e); if (m && (!out.auto || m.diff < out.auto.m.diff)) out.auto = { e: e, m: m }; });
  if (!out.auto) { var h = B.find(exp, arr(list).filter(function(e){ return e && s(e.pid) === s(exp.pid); })), id = h.sure ? h.sure.id : h.maybe[0] ? h.maybe[0].id : ''; if (id) out.other = arr(list).filter(function(e){ return e && s(e.id) === id; })[0] || null; }
  return out;
}
function finish(r){ r.state = 'closed'; try { if (r.url) URL.revokeObjectURL(r.url); } catch (e) {} if (R === r) { R = null; closeSheet(); } if (r.done) r.done(); }
function saveExpense(r){
  var q = function(id){ return D.getElementById(id); }, err = SH && SH.ov.querySelector('[data-pf-err]');
  if (err && !err.__pfc) { err.__pfc = 1; SH.ov.addEventListener('input', function(){ err.style.display = 'none'; }); }   /* patch EXPERR */
  var vendor = s(q('gc-pf-vendor').value), total = num(q('gc-pf-total').value), tax = s(q('gc-pf-tax').value) === '' ? null : num(q('gc-pf-tax').value);
  var date = /^\d{4}-\d{2}-\d{2}$/.test(s(q('gc-pf-date').value)) ? s(q('gc-pf-date').value) : today(), cat = s(q('gc-pf-cat').value) || 'Materials';
  if (!(total > 0)) { if (err) { err.style.display = ''; err.textContent = 'Type the total first.'; } try { q('gc-pf-total').focus(); } catch (e) {} return; }
  var u = me(), t = new Date().toISOString(), o = r.out || {};
  var exp = { id: uid('EXP'), pid: s(r.p.id), type: 'expense', vendor: vendor || '(receipt)', desc: 'Receipt - ' + (vendor || 'field purchase'), amt: Math.round(total * 100) / 100, tax: tax,
    category: cat, status: 'approved', date: date, source: 'field', by: s(u.name), at: t, savedAt: t, updatedAt: t, receipt: true,
    receiptRef: r.doc ? r.doc.ref : '', receiptDocId: r.doc ? r.doc.id : '', receiptName: s((r.small || r.file || {}).name), aiRead: !!r.out };
  if (r.typed) { exp.typed = true; exp.receipt = !!r.doc; exp.desc = s(q('gc-pf-note').value).slice(0, 300) || (vendor ? 'Purchase - ' + vendor : 'Purchase'); if (q('gc-pf-own').checked) { exp.paidOwn = true; exp.paidOwnAt = t; } if (r.out && s(r.out.ticketNo)) exp.ticketNo = s(r.out.ticketNo); }   /* patch PMEXP */
  if (r.typed && !vendor) { if (err) { err.style.display = ''; err.textContent = 'Type the store or vendor.'; } try { q('gc-pf-vendor').focus(); } catch (e) {} return; }
  if (r.out) { exp.aiVendor = s(o.vendor); try { var c = W._gcPhoneFile.confOf ? W._gcPhoneFile.confOf(o) : null; if (c && Object.keys(c).length) exp.readConfidence = c; } catch (e) {} }
  try { if (W._gcSuppliers && r.out) { var td = W._gcSuppliers.tender([s(o.tenderLines), s(o.paidWith)].join('\n')); if (td) { exp.paidWith = td.paidWith; if (td.card) exp.cardType = td.card; if (td.last4) exp.cardLast4 = td.last4; } } } catch (e) {}
  try { if (W._gcPayback) W._gcPayback.stamp(exp, null); } catch (e) {}
  var lej = null; try { if (W._gcLeJobs) lej = W._gcLeJobs.beforeSave(exp); } catch (e) {}
  var btn = SH && SH.ov.querySelector('[data-rc-a="save"]'), joined = null, stop = false; if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
  Promise.resolve(r.wait || null).then(function(){ if (r.typed && r.doc) { exp.receipt = true; exp.receiptRef = r.doc.ref; exp.receiptDocId = r.doc.id; exp.receiptName = s(r.small && r.small.name); } return W.idbGet ? W.idbGet('expenses') : null; }).then(null, function(){ return null; }).then(function(list){
    if (typeof list === 'string') { try { list = JSON.parse(list); } catch (e) { list = null; } }
    if (!Array.isArray(list)) list = arr(crm().expenses).slice();
    if (r.typed) {   /* patch PMEXP */
      var al = already(exp, list), at = new Date().toISOString();
      if (al.other && r.sure !== s(al.other.id)) { r.sure = s(al.other.id); stop = true; if (btn) { btn.disabled = false; btn.textContent = 'It is a different one. Save it'; }
        if (err) { err.style.display = ''; err.textContent = 'Already on this job: ' + (s(al.other.vendor) || 'an expense') + ', ' + money(num(al.other.amt)) + ' on ' + s(al.other.date).slice(0, 10) + (s(al.other.by) ? ' (' + s(al.other.by) + ')' : '') + '.'; err.scrollIntoView({ block: 'center' }); } return null; }
      if (al.other) exp.notSameAs = [s(al.other.id)];
      if (al.auto) { joined = al.auto.e; var J = joined, m = al.auto.m; exp = W._gcSameBuy.join(exp, J, m, at);
        list = list.map(function(e){ return e && s(e.id) === s(J.id) ? Object.assign({}, e, { archived: true, _dupOf: exp.id, statusWas: s(e.status), status: 'duplicate', sameBuy: { keep: exp.id, why: m.why, at: at, by: 'same-purchase check', hand: true }, updatedAt: at }) : e; }); }
    }
    list = list.concat([exp]);
    try { W.__GC_MANUAL_SAVE__ = true; } catch (e) {}
    return Promise.resolve(W.idbSet ? W.idbSet('expenses', list) : null).then(null, function(){}).then(function(){
      try { if (W._gcHerOwnNow) W._gcHerOwnNow(); if (W._setExpenses) W._setExpenses(list); } catch (e) {}
      try { if (W._crm) W._crm.expenses = list; } catch (e) {}
      try { if (W._gcPushAll) W._gcPushAll(); } catch (e) {}
      later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500);
    });
  }).then(function(){
    if (stop) return;   /* patch PMEXP */
    toast('✅ ' + money(exp.amt) + ' expense saved to ' + s(r.p.name) + (r.doc ? ' with the receipt' : '') + (joined ? '. It was already in from ' + (joined.mailId ? 'e-mail' : 'the card') + ', so it is counted once' : '') + (lej ? ' — sent for approval' : ''));
    try { if (lej && W._gcLeJobs.afterSave) W._gcLeJobs.afterSave(exp, null); } catch (e) {}
    finish(r);
    [500, 2000, 5000].forEach(function(ms){ later(function(){ refreshDash(r.p.id); }, ms); });   /* the saved list reaches the money tiles a moment later */
  }, function(e){ if (btn) { btn.disabled = false; btn.textContent = '💾 Save expense'; } if (err) { err.style.display = ''; err.textContent = 'Not saved: ' + s(e && e.message || e); } });
}
/* the phone job screen's money tiles (Spent) are drawn once: draw the screen again for this job */
function refreshDash(pid){
  try {
    var d = D.getElementById('_gcJobDash'), cj = W._gcCurrentJob, cur = cj && typeof cj === 'object' ? s(cj.id) : s(cj);
    if (!d || cur !== s(pid) || typeof W._gcJobDashboard !== 'function' || D.getElementById('gc-pf-ov')) return;
    var sc = 0, b = null; Array.prototype.forEach.call(d.querySelectorAll('div'), function(e){ if (!b && e.scrollTop > 0) { b = e; sc = e.scrollTop; } });
    W._gcJobDashboard(pid);
    if (sc) later(function(){ var d2 = D.getElementById('_gcJobDash'); if (!d2) return; Array.prototype.some.call(d2.querySelectorAll('div'), function(e){ var cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight) { e.scrollTop = sc; return true; } return false; }); }, 120);
  } catch (e) { warn(e); }
}

/* ── leaving the app / coming back: nothing left covering the screen, the camera stopped ── */
var HID = 0;
function stopMedia(){
  Array.prototype.forEach.call(D.querySelectorAll('video'), function(v){
    try { var so = v.srcObject; if (so && so.getTracks) { so.getTracks().forEach(function(t){ try { t.stop(); } catch (e) {} }); v.srcObject = null; } } catch (e) {}
  });
}
function lum(c){ var m = s(c).match(/rgba?\(([^)]+)\)/); if (!m) return { l: 1, a: 0 }; var p = m[1].split(',').map(function(x){ return parseFloat(x); }); var a = p.length > 3 ? p[3] : 1; return { l: (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255, a: a }; }
function visible(e){ if (!e || !e.isConnected) return false; var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false; var r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; }
var KEEP = /^(gcuOv|_gcJobDash|_gcJobPick|_gcFieldHomeOv|gc-pf-ov|root)$|^(gc-auth|gc-fresh|gc-epoch|_gcHold|gc-hold)/;
function heal(why){
  var fixed = [];
  try {
    /* GrayCo Photos hides everything else while it is open: its screen gone → show the rest again */
    var ph = D.getElementById('gcuOv');
    if (D.documentElement.classList.contains('gcu-open') && !(ph && visible(ph))) { D.documentElement.classList.remove('gcu-open'); fixed.push('gcu-open'); }
    /* the camera after the app was in the background: a fresh stream (the old one was stopped) */
    try { var S = W._gcPhotos && W._gcPhotos.state; if (S && S.screen === 'camera' && ph && visible(ph) && typeof W._gcPhotos.render === 'function') { W._gcPhotos.render(); fixed.push('camera'); } } catch (e) {}
    /* a full-screen layer with nothing on it (nothing to read, nothing to tap) left covering the app — black on the owner's phone */
    var vw = W.innerWidth || 390, vh = W.innerHeight || 800;
    Array.prototype.forEach.call(D.body.children, function(e){
      if (!e || e.tagName === 'SCRIPT' || e.tagName === 'STYLE' || KEEP.test(e.id || '')) return;
      var cs = getComputedStyle(e); if (cs.position !== 'fixed' || !visible(e)) return;
      var r = e.getBoundingClientRect(); if (r.width < vw * 0.9 || r.height < vh * 0.85) return;
      var bg = lum(cs.backgroundColor); if (!(bg.a >= 0.3) && !e.querySelector('video,canvas')) return;
      var ctl = Array.prototype.some.call(e.querySelectorAll('button,input,select,textarea,a,[role=button]'), visible);
      if (ctl || s(e.innerText).length > 2) return;
      try { e.remove(); fixed.push('dark layer ' + (e.id || e.className || e.tagName)); } catch (x) {}
    });
    /* a receipt still "reading" after the time limit (the phone slept through it) */
    if (R && R.state === 'reading' && Date.now() - R.at > READ_MS + 2000) { R.err = 'reading took too long'; R.state = 'failed'; paintFailed(R); fixed.push('reading'); }
    else if (R && R.state !== 'closed' && !D.getElementById('gc-pf-ov')) { if (R.state === 'reading') paintReading(R); else if (R.state === 'failed') paintFailed(R); else if (R.state === 'form') paintForm(R, R.out); fixed.push('sheet back'); }
    /* nothing of the app on the screen at all: the job screen again */
    var t = D.elementFromPoint(vw / 2, vh / 2);
    if ((!t || t === D.body || t === D.documentElement) && D.documentElement.classList.contains('_fieldmode')) {
      var cj = W._gcCurrentJob, pid = cj && typeof cj === 'object' ? s(cj.id) : s(cj);
      if (pid && proj(pid) && typeof W._gcJobDashboard === 'function') { W._gcJobDashboard(pid); fixed.push('job screen'); }
    }
  } catch (e) { warn(e); }
  if (fixed.length) { HEALS.push({ at: Date.now(), why: why, fixed: fixed }); try { console.log('[GC PHONEFILE] back in the app (' + why + '): ' + fixed.join(', ')); } catch (e) {} }
  stuckSoon();
  return fixed;
}
var HEALS = [];
function onHide(){ HID = Date.now(); stopMedia(); }
function onShow(why){ [250, 1500].forEach(function(ms){ later(function(){ if (!D.hidden) heal(why); }, ms); }); }
D.addEventListener('visibilitychange', function(){ if (D.hidden) onHide(); else onShow('visible'); });
W.addEventListener('pagehide', onHide);
W.addEventListener('pageshow', function(e){ onShow(e && e.persisted ? 'pageshow (restored)' : 'pageshow'); });

/* ── GrayCo Photos: pictures that could not be saved ── */
var SQ = false;
function stuckList(){ var P = W._gcPhotos; return P && typeof P.stuck === 'function' ? Promise.resolve(P.stuck()).then(null, function(){ return []; }) : Promise.resolve([]); }
function stuckSoon(){ if (SQ) return; SQ = true; later(function(){ SQ = false; stuckPaint(); }, 400); }
function stuckPaint(){
  return stuckList().then(function(l){
    var b = D.getElementById('gc-pf-stuck');
    if (!l.length || !D.documentElement.classList.contains('_fieldmode')) { if (b) b.remove(); return l; }
    css();
    if (!b) { b = D.createElement('button'); b.type = 'button'; b.id = 'gc-pf-stuck'; b.setAttribute('data-gc-keep', '1'); b.onclick = stuckSheet; D.body.appendChild(b); }
    b.textContent = '📎 Couldn\'t save ' + (l.length === 1 ? '1 photo' : l.length + ' photos') + ' — tap to retry or discard';
    return l;
  });
}
function stuckSheet(){
  stuckList().then(function(l){
    if (!l.length) { stuckPaint(); return; }
    var sh = sheet('<h3>📎 Couldn\'t save</h3><div class="pf-sub">These stayed on this phone after two tries. Retry them, or discard the copy on this phone.</div>' +
      l.map(function(x){ var p = proj(x.jobId); return '<div style="border:1px solid #e2e8f0;border-radius:12px;padding:10px;margin-bottom:8px"><b>' + esc(x.name || 'Photo') + '</b><div class="pf-sub" style="margin:2px 0 8px">' + esc((p ? p.name + ' · ' : '') + (x.size ? Math.round(x.size / 1024) + ' KB · ' : '') + (x.err || '')) + '</div>' +
        '<div class="pf-row"><button type="button" class="pf-btn" data-st-retry="' + esc(x.qid) + '" style="justify-content:center">↻ Retry</button><button type="button" class="pf-btn" data-st-discard="' + esc(x.qid) + '" style="justify-content:center;color:#b91c1c">Discard</button></div></div>'; }).join('') +
      '<button type="button" class="pf-btn ghost" data-st-x>Close</button>');
    sh.ov.addEventListener('click', function(e){
      var b = e.target.closest && e.target.closest('[data-st-retry],[data-st-discard],[data-st-x]'); if (!b) return;
      var P = W._gcPhotos, q;
      if ((q = b.getAttribute('data-st-retry'))) { Promise.resolve(P.retryStuck(q)).then(function(){ toast('Trying again…'); closeSheet(); stuckSoon(); }); }
      else if ((q = b.getAttribute('data-st-discard'))) { Promise.resolve(P.discardStuck(q)).then(function(){ toast('Discarded the copy on this phone'); closeSheet(); stuckSoon(); }); }
      else closeSheet();
    });
  });
}
W.addEventListener('gc-photos-stuck', stuckSoon);
later(stuckPaint, 9000);

W._gcPhoneFile = { pick: pick, choose: chooseKind, typed: typed, receiptMenu: receiptMenu, receiptInput: receiptInput, receipts: receipts, shrink: shrink, receipt: receipt, photos: photos, docs: docs, heal: heal, stuck: stuckPaint,
  stats: function(){ return { shrinks: STATS.n, last: STATS.last, heals: HEALS.slice(-10), receipt: R ? { state: R.state, err: R.err, doc: R.doc ? R.doc.id : '' } : null }; } };
try { console.log('[GC] 📷 PHONEFILE: Add Photo/File reads receipts into job expenses, makes big photos small, and nothing is left covering the screen'); } catch (e) {}
})();
