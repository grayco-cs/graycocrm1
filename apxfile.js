/* apxfile.js — patch CARDSRC2 (owner screenshot 12/14, live r228: on ✅ Approvals an invoice card's file chip
   "HOLD UNTIL WORK DONE - Invoice G…" opened the side viewer with only a big broken-image X).

   Root causes: the viewer took the record's file from a short list of fields (newer uploads keep it in `ref`, older ones in
   path / storage_path / signedUrl / a bare "crm-files/<sha256>.pdf"), passed anything that was not "sb:" straight to <img> (an
   expired signed storage link → broken image), and reused the file store's cached blob link — which the viewer itself revokes when
   it closes, so the SECOND look at the same file showed a dead link.

   Now (window._gcApxFile, used by the viewer behind 📎 Attachments (n), the card's file chips, 📄 Open document (OPENDOC) and the job
   page's 👁 lines):
   · the file is found with the same resolver as the job file rows (filedl.js → window._gcFileDl.resolve / asRef): ref, data, a
     storage path, a public / signed (maybe expired) storage link turned back into its ref, data: URLs, http(s) links;
   · every look fetches the bytes fresh from the company file store and makes its own short-lived link (never a cached one);
   · PDFs open in the viewer, images inline (the type is read from the file's first bytes, not only its name);
   · a file that is truly gone (not in the store, a link from an old session, an empty data link) shows
     "File missing — upload again" with an ⬆ Upload again button — never a broken image;
   · a card that is on hold (patch CARDSRC: hold words, or a change order whose work is not done) shows its banner in the viewer and
     Approve & send is off there too.
   Console: _gcApxFile.state() */
(function(W, D){
'use strict';
if (W._gcApxFile) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function F(){ return W._gcFileDl || null; }
var STATS = { opened: 0, missing: 0, remote: 0, offline: 0, last: null };
var REF_RE = /^sb:[a-z0-9][a-z0-9_-]{1,62}\/[0-9a-f]{64}\.[a-z0-9]{1,8}$/;
var PATH_RE = /^(?:\/?(?:storage\/v1\/object\/(?:public|sign|authenticated)\/)?([a-z0-9][a-z0-9_-]{1,62})\/)?([0-9a-f]{64}\.[a-z0-9]{1,8})(?:\?.*)?$/i;
var SBURL_RE = /^https?:\/\/[^\/]+\/storage\/v1\/object\/(?:public|sign|authenticated)\/([a-z0-9][a-z0-9_-]{1,62})\/([0-9a-f]{64}\.[a-z0-9]{1,8})(?:[?#].*)?$/i;
/* the same rule as filedl.js asRef (used when that file has not loaded yet) */
function asRef(v){
  v = s(v); if (!v) return ''; var f = F(); if (f && f.asRef) return f.asRef(v);
  if (REF_RE.test(v)) return v;
  var m = SBURL_RE.exec(v); if (m) return 'sb:' + m[1].toLowerCase() + '/' + m[2].toLowerCase();
  if (/^[a-z]+:/i.test(v)) return '';
  m = PATH_RE.exec(v); return m ? 'sb:' + low(m[1] || 'crm-files') + '/' + m[2].toLowerCase() : '';
}
/* a record's file as the viewer's src: an sb: ref, a data: / http(s) link; a dead link (blob: from an old session, an empty data
   link) is kept as it is so the chip still shows and opening it says "File missing" */
function srcOf(rec){
  if (!rec) return '';
  if (typeof rec === 'string') { var r0 = asRef(rec); return r0 || (/^(data:|https?:|blob:)/i.test(rec) ? rec : ''); }
  var f = F();
  if (f && f.resolve) {
    var r = f.resolve(rec);
    if (r.kind === 'ref' || r.kind === 'data' || r.kind === 'url') return s(r.value);
    var bad = ['data', 'url', 'fileUrl', 'dataUrl', 'fileData', 'src'].map(function(k){ return s(rec[k]); }).filter(function(v){ return /^(blob:|data:)/i.test(v); })[0];
    return bad || '';
  }
  var L = [rec.ref, rec.fileRef, rec.storageRef, rec.storagePath, rec.storage_path, rec.filePath, rec.path, rec.data, rec.dataUrl, rec.fileData, rec.url, rec.fileUrl, rec.downloadUrl, rec.signedUrl, rec.publicUrl, rec.src, rec.href].map(s).filter(Boolean);
  for (var i = 0; i < L.length; i++) { var r1 = asRef(L[i]); if (r1) return r1; }
  return L.filter(function(v){ return /^data:[^,]*,./i.test(v); })[0] || L.filter(function(v){ return /^https?:/i.test(v); })[0] || L.filter(function(v){ return /^(blob:|data:)/i.test(v); })[0] || '';
}
/* top-level file fields the viewer's own list does not read */
var EXTRA = ['ref', 'fileRef', 'storageRef', 'storagePath', 'storage_path', 'filePath', 'signedUrl', 'path'];
function extra(rec, nm, out){
  if (!rec || typeof rec !== 'object' || !out) return;
  EXTRA.forEach(function(k){
    var v = s(rec[k]); if (!v) return;
    var src = asRef(v) || (k === 'signedUrl' && /^https?:/i.test(v) ? v : '');
    if (src && !out.some(function(o){ return o.src === src; })) out.push({ name: nm || s(rec.name) || 'Document', type: s(rec.fileType || rec.fileMime), src: src });
  });
}
function extOf(n){ var m = /\.([a-z0-9]{1,8})(?:[?#].*)?$/i.exec(s(n)); return m ? m[1].toLowerCase() : ''; }
function typeByName(name, type, src){
  var t = low(type), e = extOf(name) || extOf(src);
  if (/pdf/.test(t) || e === 'pdf') return 'pdf';
  if (/^image\//.test(t) || /^(png|jpe?g|gif|webp|bmp|svg)$/.test(e) || /^data:image\//i.test(s(src))) return 'img';
  if (/^data:application\/pdf/i.test(s(src))) return 'pdf';
  return 'file';
}
/* the type from the file's first bytes (a scan saved as ".pdf" that is really a JPEG, a name with no extension) */
function sniff(b){
  return b.slice(0, 16).arrayBuffer().then(function(ab){
    var u = new Uint8Array(ab), h = String.fromCharCode.apply(null, Array.prototype.slice.call(u, 0, 5));
    if (h.indexOf('%PDF') === 0) return 'pdf';
    if (u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4e && u[3] === 0x47) return 'img';
    if (u[0] === 0xff && u[1] === 0xd8) return 'img';
    if (h.indexOf('GIF8') === 0) return 'img';
    if (h.indexOf('RIFF') === 0 && String.fromCharCode(u[8], u[9], u[10], u[11]) === 'WEBP') return 'img';
    return '';
  }, function(){ return ''; });
}
function miss(why){ var e = new Error(why || 'not in the company file storage'); e.kind = 'missing'; return e; }
function off(why){ var e = new Error(why || 'offline'); e.kind = 'offline'; return e; }
/* the bytes, fresh each time → { blob } | { url (an outside link) } */
function bytes(src){
  src = s(src); var ref = asRef(src);
  if (ref) {
    if (typeof W._gcFileBlob !== 'function') return Promise.reject(off('the file store is not ready yet'));
    return Promise.resolve(W._gcFileBlob(ref)).then(function(b){ if (!b || !b.size) throw miss('the stored file is empty'); return { blob: b, ref: ref }; },
      function(e){ throw (e && e.kind === 'missing') || (e && e.kind === 'bad') ? miss(e.message) : off(e && e.message); });
  }
  if (/^data:/i.test(src)) { var i = src.indexOf(','); if (i < 0 || i === src.length - 1) return Promise.reject(miss('an empty data link'));
    return W.fetch(src).then(function(r){ return r.blob(); }).then(function(b){ if (!b.size) throw miss('an empty file'); return { blob: b }; }, function(){ throw miss('a broken data link'); }); }
  if (/^blob:/i.test(src)) return W.fetch(src).then(function(r){ return r.blob(); }).then(function(b){ return { blob: b }; }, function(){ throw miss('a link from an old session'); });
  if (/^https?:\/\//i.test(src)) return Promise.resolve({ url: src });
  return Promise.reject(miss('no file saved with this record'));
}
function upBtn(adv){
  var key = esc(adv && adv.key || ''), ln = adv && adv.line;
  return '<button type="button" class="apxf-up" data-apxd-add="' + key + '"' + (ln ? ' data-apxd-line-add="' + esc(ln.k + '|' + ln.id) + '" data-apxd-pid="' + esc(ln.pid) + '"' : '') + '>⬆ Upload again</button>';
}
function missHtml(x, adv, why){
  STATS.missing++;
  return '<div class="apxd-load apxf-miss" data-od-missing="1" data-apxf-missing="1"><div class="apxf-ic">📄</div><b>File missing — upload again</b>'
    + '<div class="apxf-sub">' + esc(x && x.name || 'This file') + ' is not in the company file storage' + (why && !/storage/.test(why) ? ' (' + esc(why) + ')' : '') + '.</div>' + upBtn(adv) + '</div>';
}
/* draw one file into the viewer body; never rejects (→ false: the viewer's old drawing code is skipped) */
function render(body, x, adv){
  if (!body || !x) return Promise.resolve(false);
  css();
  var want = s(x.src);
  body.removeAttribute('data-apxd-shown');
  return bytes(want).then(function(got){
    if (!body.isConnected) return false;
    if (got.url) {   /* an outside link (not the company file store): shown as it is; a picture that fails says so */
      STATS.remote++;
      var ty0 = typeByName(x.name, x.type, got.url);
      body.innerHTML = ty0 === 'img' ? '<img class="apxd-img" alt="' + esc(x.name) + '" src="' + esc(got.url) + '">'
        : ty0 === 'pdf' ? '<iframe class="apxd-frame" title="' + esc(x.name) + '" src="' + esc(got.url) + '"></iframe>'
        : '<div class="apxd-load">This file opens outside the CRM. <a href="' + esc(got.url) + '" target="_blank" rel="noopener">Open ' + esc(x.name) + '</a></div>';
      wireImg(body, x, adv); body.setAttribute('data-apxd-shown', x.name); body.setAttribute('data-apxf-kind', ty0);
      return false;
    }
    return sniff(got.blob).then(function(sn){
      if (!body.isConnected) return false;
      var ty = sn || typeByName(x.name, got.blob.type || x.type, want);
      var b = got.blob;
      if (ty === 'pdf' && b.type !== 'application/pdf') b = new Blob([b], { type: 'application/pdf' });
      var url = URL.createObjectURL(b);   /* our own link for this one look — the file store's cached link is never handed out (the viewer revokes what it shows) */
      if (adv && adv.url && adv.url !== url && /^blob:/.test(adv.url)) { try { URL.revokeObjectURL(adv.url); } catch (e) {} }
      if (adv) adv.url = url;
      STATS.opened++; STATS.last = { name: x.name, type: ty, bytes: b.size, at: Date.now() };
      body.innerHTML = ty === 'img' ? '<img class="apxd-img" alt="' + esc(x.name) + '" src="' + url + '">'
        : ty === 'pdf' ? '<iframe class="apxd-frame" title="' + esc(x.name) + '" src="' + url + '"></iframe>'
        : '<div class="apxd-load">This file cannot be shown here. <a href="' + url + '" download="' + esc(x.name) + '">⬇ Download ' + esc(x.name) + '</a></div>';
      wireImg(body, x, adv); body.setAttribute('data-apxd-shown', x.name); body.setAttribute('data-apxf-kind', ty);
      return false;
    });
  }).catch(function(e){
    if (!body.isConnected) return false;
    if (e && e.kind === 'missing') { body.innerHTML = missHtml(x, adv, e.message); return false; }
    STATS.offline++;
    body.innerHTML = '<div class="apxd-load" data-apxf-offline="1">Could not reach the company file storage right now (' + esc(e && e.message || 'offline') + '). Try again when online.</div>';
    return false;
  });
}
function wireImg(body, x, adv){
  var im = body.querySelector('img.apxd-img'); if (!im) return;
  im.addEventListener('error', function(){ if (body.isConnected) body.innerHTML = missHtml(x, adv, 'the picture could not be read'); }, { once: true });
}
/* the hold, in the viewer */
function rowOf(key){ var m = /^(ap2|inv):(.+?)(?:#\d+)?$/.exec(s(key)); return m ? { key: s(key), src: m[1] === 'ap2' ? 'queue' : 'inv', id: m[2] } : null; }
function holdOf(key){ var C = W._gcCardSrc, r = rowOf(key); if (!C || !r) return null; try { var c = C.card(r); return c && c.hold && c.hold.active ? c.hold : null; } catch (e) { return null; } }
function heldKey(key){ return !!holdOf(key); }
function holdBar(adv){
  var h = adv && adv.key && !adv.line ? holdOf(adv.key) : null; if (!h) return '';
  if (h.type === 'cowait') return '<div class="csrc-hold amber apxf-hold" data-apxf-hold="cowait">⏳ <b>Waiting — CO work not done yet.</b> ' + esc(h.reason.replace(/^CO work not done yet — /, '')) + '. Approve &amp; send is off.</div>';
  return '<div class="csrc-hold ' + (h.type === 'after' ? 'amber' : 'red') + ' apxf-hold" data-apxf-hold="' + esc(h.type) + '">⛔ <b>On hold:</b> ' + esc(h.reason) + ' — Approve &amp; send is off' + (h.type === 'after' ? ' until then.' : ' until a person releases it (on the card).') + '</div>';
}
function offBtn(key){
  var h = holdOf(key); if (!h) return '';
  return '<button type="button" class="apxd-act approve" disabled data-csrc-off="' + esc(key) + '" title="' + esc(h.reason) + '">' + (h.type === 'cowait' ? '⏳ Waiting — CO work not done' : '⛔ On hold — Approve &amp; send is off') + '</button>';
}
function css(){
  if (D.getElementById('apxf-css')) return;
  var st = D.createElement('style'); st.id = 'apxf-css';
  st.textContent = '.apxf-miss{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;padding:40px 16px;color:#7f1d1d;font:14px/1.45 Arial,sans-serif}'
    + '.apxf-miss .apxf-ic{font-size:40px;opacity:.6}.apxf-miss .apxf-sub{color:#475569;font-size:13px;max-width:420px;overflow-wrap:anywhere}'
    + '.apxf-up{border:1px solid #b45309;background:#b45309;color:#fff;border-radius:8px;padding:8px 14px;font:600 13px Arial,sans-serif;cursor:pointer;min-height:40px}'
    + '.apxf-hold{margin:8px 12px 0}';
  (D.head || D.documentElement).appendChild(st);
}
W._gcApxFile = { render: render, srcOf: srcOf, isRef: function(v){ return !!asRef(v); }, extra: extra, bytes: bytes, holdBar: holdBar, heldKey: heldKey, offBtn: offBtn, missHtml: missHtml,
  state: function(){ return Object.assign({}, STATS, { resolver: !!F() }); } };
try { console.log('[GC] 📎 Approvals viewer: every file shape, fresh bytes each look, "File missing — upload again", hold banner (patch CARDSRC2) — _gcApxFile.state()'); } catch (e) {}
})(window, document);
