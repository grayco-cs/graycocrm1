/* bigplans-core.js — patch BIGPLANS (owner 12/1): "make sure I'm able to upload large plan sets 400 pages into CRM / this PlanBuilder
   somewhere to use; always store those after projects are ended in a separate file off the CRM and then deleted off the CRM; make a file
   when job is closed with all closing documents and plans …; jobs we lost delete [the plans] … If it's important information don't delete
   it". + "once the plans are loaded into the estimate builder and I have a model then we can delete the plan sets from our CRM" (done as a
   verified MOVE to Google Drive, never a plain delete).

   ONE file for the CRM page (index.html loads /bigplans-core.js → window.GCBigPlans) and the server (netlify/functions/_lib/bigplans.js
   requires '../../../bigplans-core.js'). Nothing here touches the network by itself: every caller passes its own fetch / storage.

     md5()                    incremental MD5 (Google Drive's md5Checksum is what an archive is verified against)
     crc32(crc, bytes)        the ZIP checksum
     zipWriter(sink, opts)    a STREAMED zip (stored, no compression — plans are already compressed PDFs): entries go out piece by piece,
                              never the whole archive in memory; ZIP64 for big archives; sink(bytes) may be async (back-pressure)
     tusUpload(o)             a RESUMABLE upload to Supabase Storage (TUS 1.0.0, /storage/v1/upload/resumable, 6 MB pieces):
                              resumes after a dropped connection (HEAD → Upload-Offset) and after a closed tab (the upload address
                              is kept by the file's fingerprint; pick the same file again); MD5 of the whole file as it goes
     textPdf(title, lines)    a small text PDF (the money summary / the job summary in an archive)
     policy                   the rules both sides use: what is a big file, lost / closed status, the 30-day lost schedule, what a
                              verified archive may delete, "model built", the open-bid guard */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCBigPlans = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }

/* ── MD5 (incremental) ─────────────────────────────────────────────────────────────────────────── */
var K = new Int32Array(64), SH = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
for (var ki = 0; ki < 64; ki++) K[ki] = Math.floor(Math.abs(Math.sin(ki + 1)) * 4294967296) | 0;
function md5(){
  var h = new Int32Array([0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476]), buf = new Uint8Array(64), bl = 0, total = 0, X = new Int32Array(16);
  function block(b, o){
    for (var i = 0; i < 16; i++) X[i] = b[o + i * 4] | (b[o + i * 4 + 1] << 8) | (b[o + i * 4 + 2] << 16) | (b[o + i * 4 + 3] << 24);
    var a = h[0], bb = h[1], c = h[2], d = h[3], f, g, t;
    for (var j = 0; j < 64; j++) {
      if (j < 16) { f = (bb & c) | (~bb & d); g = j; }
      else if (j < 32) { f = (d & bb) | (~d & c); g = (5 * j + 1) & 15; }
      else if (j < 48) { f = bb ^ c ^ d; g = (3 * j + 5) & 15; }
      else { f = c ^ (bb | ~d); g = (7 * j) & 15; }
      t = d; d = c; c = bb;
      var x = (a + f + K[j] + X[g]) | 0;
      bb = (bb + ((x << SH[j]) | (x >>> (32 - SH[j])))) | 0; a = t;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + bb) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
  }
  var me = {
    update: function(u8){
      if (!(u8 instanceof Uint8Array)) u8 = new Uint8Array(u8);
      var i = 0, n = u8.length; total += n;
      if (bl) { while (bl < 64 && i < n) buf[bl++] = u8[i++]; if (bl === 64) { block(buf, 0); bl = 0; } }
      while (i + 64 <= n) { block(u8, i); i += 64; }
      while (i < n) buf[bl++] = u8[i++];
      return me;
    },
    bytes: function(){ return total; },
    hex: function(){
      var save = { h: new Int32Array(h), buf: new Uint8Array(buf), bl: bl, total: total };
      var bits = total * 8, pad = new Uint8Array(((bl < 56) ? 56 - bl : 120 - bl) + 8); pad[0] = 0x80;
      var lo = bits % 4294967296, hi = Math.floor(bits / 4294967296), p = pad.length - 8;
      for (var i = 0; i < 4; i++) { pad[p + i] = (lo >>> (8 * i)) & 255; pad[p + 4 + i] = (hi >>> (8 * i)) & 255; }
      var tt = total; me.update(pad); total = tt;
      var out = ''; for (var k = 0; k < 4; k++) for (var q = 0; q < 4; q++) out += ('0' + ((h[k] >>> (8 * q)) & 255).toString(16)).slice(-2);
      h = save.h; buf = save.buf; bl = save.bl; total = save.total;   /* hex() can be asked mid-way and the hash goes on */
      return out;
    }
  };
  return me;
}

/* ── CRC-32 ─────────────────────────────────────────────────────────────────────────────────────── */
var CRC_T = (function(){ var t = new Int32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c; } return t; })();
function crc32(crc, u8){ var c = (crc ^ -1); for (var i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }

/* ── a streamed ZIP ─────────────────────────────────────────────────────────────────────────────── */
var enc = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
function utf8(t){ if (enc) return enc.encode(t); return new Uint8Array(Buffer.from(t, 'utf8')); }   /* eslint-disable-line no-undef */
function dosTime(d){ d = d instanceof Date && !isNaN(d) ? d : new Date(); var y = Math.max(1980, d.getFullYear());
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() }; }
function W(n){ var b = new Uint8Array(n), v = new DataView(b.buffer), o = 0;
  var me = { u16: function(x){ v.setUint16(o, x, true); o += 2; return me; }, u32: function(x){ v.setUint32(o, x >>> 0, true); o += 4; return me; },
    u64: function(x){ v.setUint32(o, x % 4294967296, true); v.setUint32(o + 4, Math.floor(x / 4294967296), true); o += 8; return me; },
    bytes: function(u){ b.set(u, o); o += u.length; return me; }, out: function(){ return b; } };
  return me; }
var MAX32 = 0xFFFFFFFF;
/* sink(Uint8Array) → (maybe) a promise; opts.forceZip64 (tests). add(name, source, { date, size }) — source: Uint8Array | string |
   Blob (read in 8 MB slices) | { size, chunks: async iterator of Uint8Array }. Every entry is stored (method 0) with a data descriptor. */
function zipWriter(sink, opts){
  opts = opts || {};
  var off = 0, list = [], names = {};
  function put(u){ off += u.length; return Promise.resolve(sink(u)); }
  function uniq(name){ name = s(name).replace(/\\/g, '/').replace(/^\/+/, '').replace(/\.\.+\//g, '') || 'file'; var n = name, i = 1;
    while (names[low(n)]) { var m = /^(.*?)(\.[^./]*)?$/.exec(name); n = m[1] + ' (' + (++i) + ')' + (m[2] || ''); } names[low(n)] = 1; return n; }
  async function* pieces(src){
    if (src == null) return;
    if (typeof src === 'string') { yield utf8(src); return; }
    if (src instanceof Uint8Array) { yield src; return; }
    if (typeof ArrayBuffer !== 'undefined' && src instanceof ArrayBuffer) { yield new Uint8Array(src); return; }
    if (typeof src.slice === 'function' && typeof src.size === 'number' && !src.chunks) {   /* a Blob / File */
      for (var p = 0; p < src.size; p += 8 * 1048576) yield new Uint8Array(await src.slice(p, Math.min(src.size, p + 8 * 1048576)).arrayBuffer());
      return;
    }
    if (src.chunks) { for await (var c of src.chunks) yield c instanceof Uint8Array ? c : new Uint8Array(c); }
  }
  async function add(name, src, o){
    o = o || {};
    var nm = utf8(uniq(name)), dt = dosTime(o.date ? new Date(o.date) : new Date());
    var hint = +(o.size || (src && src.size) || (src && src.length) || 0);
    var z64 = !!opts.forceZip64 || hint >= MAX32 - 1048576 || o.zip64 === true;
    var start = off;
    var lh = W(30 + nm.length + (z64 ? 20 : 0)).u32(0x04034b50).u16(z64 ? 45 : 20).u16(0x0808).u16(0).u16(dt.time).u16(dt.date).u32(0)
      .u32(z64 ? MAX32 : 0).u32(z64 ? MAX32 : 0).u16(nm.length).u16(z64 ? 20 : 0).bytes(nm);
    if (z64) lh.u16(1).u16(16).u64(0).u64(0);
    await put(lh.out());
    var crc = 0, size = 0;
    for await (var u of pieces(src)) { if (!u.length) continue; crc = crc32(crc, u); size += u.length; await put(u); }
    if (!z64 && size >= MAX32) throw new Error('A file in the archive is over 4 GB: build it again (it will use ZIP64).');
    await put(z64 ? W(24).u32(0x08074b50).u32(crc).u64(size).u64(size).out() : W(16).u32(0x08074b50).u32(crc).u32(size).u32(size).out());
    list.push({ nm: nm, crc: crc, size: size, start: start, dt: dt, z64: z64 });
    return { name: name, size: size, crc: crc };
  }
  async function finish(){
    var cdStart = off, any64 = !!opts.forceZip64;
    for (var i = 0; i < list.length; i++) {
      var e = list[i], big = e.z64 || e.start >= MAX32 || e.size >= MAX32; if (big) any64 = true;
      var c = W(46 + e.nm.length + (big ? 28 : 0)).u32(0x02014b50).u16(45).u16(big ? 45 : 20).u16(0x0808).u16(0).u16(e.dt.time).u16(e.dt.date).u32(e.crc)
        .u32(big ? MAX32 : e.size).u32(big ? MAX32 : e.size).u16(e.nm.length).u16(big ? 28 : 0).u16(0).u16(0).u16(0).u32(0).u32(big ? MAX32 : e.start).bytes(e.nm);
      if (big) c.u16(1).u16(24).u64(e.size).u64(e.size).u64(e.start);
      await put(c.out());
    }
    var cdSize = off - cdStart, n = list.length;
    if (any64 || n >= 0xFFFF || cdStart >= MAX32) {
      var z = off;
      await put(W(56).u32(0x06064b50).u64(44).u16(45).u16(45).u32(0).u32(0).u64(n).u64(n).u64(cdSize).u64(cdStart).out());
      await put(W(20).u32(0x07064b50).u32(0).u64(z).u32(1).out());
      await put(W(22).u32(0x06054b50).u16(0).u16(0).u16(0xFFFF).u16(0xFFFF).u32(MAX32).u32(MAX32).u16(0).out());
    } else {
      await put(W(22).u32(0x06054b50).u16(0).u16(0).u16(n).u16(n).u32(cdSize).u32(cdStart).u16(0).out());
    }
    return { bytes: off, entries: n, zip64: any64 };
  }
  return { add: add, finish: finish, bytes: function(){ return off; }, entries: function(){ return list.map(function(e){ return { size: e.size, crc: e.crc }; }); } };
}

/* pieces of a fixed size (Drive wants multiples of 256 KB; the last piece may be shorter) — feed(u8) / end() */
function chunker(size, send){
  var parts = [], have = 0, sent = 0;
  async function flush(last){
    while (have >= size || (last && have > 0)) {
      var n = Math.min(size, have), out = new Uint8Array(n), o = 0;
      while (o < n) { var p = parts[0], take = Math.min(p.length, n - o); out.set(p.subarray(0, take), o); o += take; if (take === p.length) parts.shift(); else parts[0] = p.subarray(take); }
      have -= n; var at = sent; sent += n;
      await send(out, at, last && have === 0);
    }
  }
  return { feed: async function(u){ if (!u || !u.length) return; parts.push(u); have += u.length; if (have >= size) await flush(false); },
    end: async function(){ if (have > 0) await flush(true); else await send(new Uint8Array(0), sent, true); }, sent: function(){ return sent; } };
}

/* ── resumable upload (TUS 1.0.0, Supabase Storage) ────────────────────────────────────────────── */
var TUS_CHUNK = 6 * 1024 * 1024;   /* Supabase requires 6 MB pieces */
function b64(t){ if (typeof btoa === 'function') return btoa(unescape(encodeURIComponent(t))); return Buffer.from(t, 'utf8').toString('base64'); }   /* eslint-disable-line no-undef */
function tusErr(kind, msg, extra){ var e = new Error(msg); e.kind = kind; if (extra) Object.keys(extra).forEach(function(k){ e[k] = extra[k]; }); return e; }
/* the storage said "too big" (the project's / the bucket's upload size limit) */
function tooBig(status, text){ return status === 413 || /payload too large|exceeded the maximum|maximum allowed size|too large|entity too large/i.test(s(text)); }
function fingerprint(file, extra){ return ['gcbp', s(extra), s(file && file.name), +(file && file.size) || 0, +(file && file.lastModified) || 0].join('|'); }
/* o: { fetch, endpoint, file, bucket, objectName, contentType, headers() → {…}, store: { get, set, del } (localStorage-like, JSON),
        fp, chunkSize, onProgress({ sent, size, resumed }), shouldStop(), retries, wait(ms) }
   → { size, md5, url, resumedFrom } ; throws e.kind = 'toobig' | 'denied' | 'stopped' | 'offline' | 'error' */
async function tusUpload(o){
  var F = o.fetch, file = o.file, size = +file.size, CH = o.chunkSize || TUS_CHUNK, fp = o.fp || fingerprint(file, o.objectName);
  var st = o.store || { get: function(){ return null; }, set: function(){}, del: function(){} };
  var wait = o.wait || function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  var hd = function(x){ return Object.assign({}, (o.headers && o.headers()) || {}, { 'Tus-Resumable': '1.0.0' }, x || {}); };
  var rec = null; try { rec = st.get(fp); } catch (e) {}
  var url = rec && rec.url, offset = 0, resumedFrom = 0;
  async function head(){
    var r = await F(url, { method: 'HEAD', headers: hd() });
    if (r.status === 404 || r.status === 410 || r.status === 403) return -1;
    if (!r.ok) throw tusErr('offline', 'The file store answered ' + r.status);
    var v = +(r.headers.get('upload-offset') || 'NaN'); return isFinite(v) ? v : -1;
  }
  if (url) { try { var h0 = await head(); if (h0 < 0) url = null; else offset = resumedFrom = h0; } catch (e) { url = url; } }
  if (url && rec && rec.objectName) o.objectName = rec.objectName;
  if (!url) {
    var meta = ['bucketName ' + b64(o.bucket), 'objectName ' + b64(o.objectName), 'contentType ' + b64(o.contentType || 'application/octet-stream'), 'cacheControl ' + b64('3600')].join(',');
    var r0;
    try { r0 = await F(o.endpoint, { method: 'POST', headers: hd({ 'Upload-Length': String(size), 'Upload-Metadata': meta, 'x-upsert': 'false' }) }); }
    catch (e) { throw tusErr('offline', 'Cannot reach the file store'); }
    if (r0.status !== 201) {
      var t0 = ''; try { t0 = await r0.text(); } catch (e) {}
      if (tooBig(r0.status, t0)) throw tusErr('toobig', 'The file store refused a file this big', { status: r0.status, body: t0.slice(0, 200) });
      if (r0.status === 401 || r0.status === 403) throw tusErr('denied', 'The file store refused the upload (' + r0.status + ')', { body: t0.slice(0, 200) });
      if (r0.status === 409) throw tusErr('exists', 'A file with this name is already stored', { body: t0.slice(0, 200) });
      throw tusErr('error', 'The file store answered ' + r0.status, { body: t0.slice(0, 200) });
    }
    url = r0.headers.get('location'); if (!url) throw tusErr('error', 'The file store gave no upload address');
    try { url = new URL(url, o.endpoint).href; } catch (e) {}
    try { st.set(fp, { url: url, objectName: o.objectName, size: size, name: file.name, at: Date.now() }); } catch (e) {}
  }
  /* MD5 of the whole file: what was sent before a resume is read again here (local, quick) */
  var H = md5(), hashed = 0;
  async function hashTo(n){ while (hashed < n) { var e2 = Math.min(n, hashed + 8 * 1048576); H.update(new Uint8Array(await file.slice(hashed, e2).arrayBuffer())); hashed = e2; } }
  await hashTo(offset);
  if (o.onProgress) o.onProgress({ sent: offset, size: size, resumed: resumedFrom > 0 });
  var tries = 0, max = o.retries == null ? 8 : o.retries;
  while (offset < size) {
    if (o.shouldStop && o.shouldStop()) throw tusErr('stopped', 'Paused');
    var end = Math.min(size, offset + CH), piece = new Uint8Array(await file.slice(offset, end).arrayBuffer());
    var r;
    try { r = await F(url, { method: 'PATCH', headers: hd({ 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream' }), body: piece }); }
    catch (e) { r = null; }
    if (r && r.status === 204) {
      var no = +(r.headers.get('upload-offset') || end);
      if (no > hashed) { if (no === end && hashed === offset) { H.update(piece); hashed = end; } else await hashTo(no); }
      offset = no; tries = 0;
      if (o.onProgress) o.onProgress({ sent: offset, size: size, resumed: resumedFrom > 0 });
      continue;
    }
    var tx = ''; if (r) { try { tx = await r.text(); } catch (e) {} }
    if (r && tooBig(r.status, tx)) throw tusErr('toobig', 'The file store refused a file this big', { status: r.status, body: tx.slice(0, 200) });
    if (r && (r.status === 404 || r.status === 410)) { try { st.del(fp); } catch (e) {} throw tusErr('error', 'The upload expired on the file store: pick the file again to start over'); }
    if (++tries > max) throw tusErr(r ? 'error' : 'offline', r ? 'The file store answered ' + r.status : 'The connection dropped — pick the same file again to go on from ' + Math.round(offset / size * 100) + '%');
    await wait(Math.min(30000, 500 * Math.pow(2, tries - 1)));
    try { var h1 = await head(); if (h1 >= 0) { if (h1 > hashed) await hashTo(h1); offset = h1; } } catch (e) {}   /* where did the store get to? */
  }
  try { st.del(fp); } catch (e) {}
  return { size: size, md5: H.hex(), url: url, resumedFrom: resumedFrom, objectName: o.objectName };
}

/* ── a small text PDF (Helvetica; non-Latin letters become "?") ───────────────────────────────────── */
function pdfStr(t){ return '(' + s(t).replace(/[^\x20-\x7e]/g, function(c){ var m = { '—': '-', '–': '-', '·': '-', '’': "'", '‘': "'", '“': '"', '”': '"', '•': '-', '✓': 'v', '…': '...' }; return m[c] || '?'; }).replace(/[\\()]/g, '\\$&') + ')'; }
function wrap(t, n){ var out = []; s(t).split(/\n/).forEach(function(line){ while (line.length > n) { var cut = line.lastIndexOf(' ', n); if (cut < 20) cut = n; out.push(line.slice(0, cut)); line = line.slice(cut).replace(/^ /, ''); } out.push(line); }); return out; }
function textPdf(title, lines){
  var all = [];
  arr(lines).forEach(function(l){ wrap(l, 95).forEach(function(x){ all.push(x); }); });
  var per = 58, pages = []; for (var i = 0; i < Math.max(1, all.length); i += per) pages.push(all.slice(i, i + per));
  var objs = [], np = pages.length;
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  var kids = [];
  pages.forEach(function(pg, k){
    var po = 5 + k * 2, co = po + 1; kids.push(po + ' 0 R');
    var body = 'BT /F2 13 Tf 50 750 Td ' + pdfStr(title) + ' Tj ET\nBT /F1 9 Tf 50 728 Td 12 TL\n' + pg.map(function(l){ return pdfStr(l) + " '"; }).join('\n') + '\nET\n'
      + 'BT /F1 8 Tf 50 30 Td ' + pdfStr('Page ' + (k + 1) + ' of ' + np) + ' Tj ET';
    objs[po] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + co + ' 0 R >>';
    objs[co] = '<< /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream';
  });
  objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + np + ' >>';
  var out = '%PDF-1.4\n', xref = [];
  for (var n = 1; n < objs.length; n++) { xref[n] = out.length; out += n + ' 0 obj\n' + objs[n] + '\nendobj\n'; }
  var xs = out.length;
  out += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n';
  for (var m = 1; m < objs.length; m++) out += ('000000000' + xref[m]).slice(-10) + ' 00000 n \n';
  out += 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R >>\nstartxref\n' + xs + '\n%%EOF\n';
  return utf8(out);   /* ASCII only, so its bytes = its length */
}

/* ── CSV ─────────────────────────────────────────────────────────────────────────────────────────── */
function csv(rows){ return arr(rows).map(function(r){ return arr(r).map(function(v){ var t = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(','); }).join('\r\n') + '\r\n'; }

/* ── the rules ───────────────────────────────────────────────────────────────────────────────────── */
var DAY = 864e5;
var policy = {
  BIG: 20 * 1048576,                   /* a file this size or bigger is a "big file" (plan sets, large drawings, 3D models) */
  LOST_DAYS: 30,
  BUCKET: 'crm-plans',
  isLost: function(st){ return /^(lost|lost bid|not awarded|bid lost)$/i.test(s(st)); },
  isClosed: function(st){ return /^(completed?|closed|finished|done|warranty|paid in full|closed out)$/i.test(s(st)); },
  isBigKind: function(f){ return /\.(pdf|dwg|dxf|dwf|rvt|ifc|skp|fbx|obj|glb|gltf|zip|tif|tiff)$/i.test(s(f && f.name)) || /pdf|dwg|dxf|model|zip|tiff/i.test(s(f && f.type)); },
  /* a stored big file that may go: never one a person marked "keep for records", never a stub */
  removable: function(f){ return !!f && f.kind !== 'archive' && f.state === 'stored' && f.keep !== true && (f.size >= policy.BIG || f.kind === 'plan') && policy.isBigKind(f); },
  /* the lost-job schedule: what to do with one file of a job whose status is st */
  lostStep: function(f, st, now){
    now = now || Date.now();
    if (!f || f.kind === 'archive' || f.state !== 'stored') return { act: 'none' };
    var lost = policy.isLost(st), due = Date.parse(s(f.lostDeleteAt));
    if (!lost) return isFinite(due) ? { act: 'cancel', why: 'the job is no longer Lost' } : { act: 'none' };
    if (f.keep === true) return isFinite(due) ? { act: 'cancel', why: 'kept for records' } : { act: 'none' };
    if (!policy.removable(f)) return { act: 'none' };
    if (!isFinite(due)) return { act: 'schedule', at: new Date(now + policy.LOST_DAYS * DAY).toISOString() };
    if (due <= now) return { act: 'delete' };
    return { act: 'wait', at: f.lostDeleteAt };
  },
  /* "the model is built": a PlanBuilder plan saved for this job (gc_pb_plans) after this plan set was opened in PlanBuilder
     (or, when it never was opened from here, after it was uploaded) — and it has something drawn in it */
  modelBuilt: function(f, plans){
    if (!f) return null;
    var since = Date.parse(s(f.pbUsedAt)) || Date.parse(s(f.uploadedAt)) || 0, best = null;
    arr(plans).forEach(function(p){
      if (!p || s(p.pid) !== s(f.pid)) return;
      var at = Date.parse(s(p.savedAt || p.updatedAt)); if (!isFinite(at) || at < since) return;
      var tied = s(p.planFileId || (p.data && p.data.planFileId) || (p.source && p.source.fileId)) === s(f.id);
      var drawn = !!(p.data && (arr(p.data.levels).some(function(l){ return l && (arr(l.walls).length || arr(l.rooms).length); }) || arr(p.data.walls).length)) || !!(p.est && arr(p.est.lines).length) || p.built === true;
      if (!drawn && !tied) return;
      if (!best || at > best.atMs) best = { planId: s(p.id), name: s(p.name) || 'PlanBuilder plan', at: new Date(at).toISOString(), atMs: at, tied: tied };
    });
    if (!best) return null; delete best.atMs; return best;
  },
  /* the bid portal is still serving plans to subs on an open bid of this job → the plan set must stay */
  bidOpen: function(jobs, now){
    now = now || Date.now();
    return arr(jobs).filter(function(j){
      if (!j || j.biddingClosed === true || j.draft === true) return false;
      if (/^(archived|deleted|closed|awarded|cancel+ed|lost|won)$/i.test(s(j.status))) return false;
      var due = Date.parse(s(j.bidDueDate || j.due) + 'T23:59:59'); if (isFinite(due) && due < now) return false;
      return true;
    })[0] || null;
  },
  days: function(a, b){ return Math.ceil((Date.parse(b) - (a || Date.now())) / DAY); }
};
function mb(n){ n = +n || 0; return n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : n >= 1048576 ? Math.round(n / 1048576) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
function safeName(t, n){ return s(t).replace(/[\\/:*?"<>|#%{}^~[\]`]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 120) || 'file'; }
function objectName(pid, id, name){ return 'jobs/' + safeName(pid, 60).replace(/[^A-Za-z0-9_-]/g, '_') + '/' + id + '/' + safeName(name, 140).replace(/[^A-Za-z0-9._ ()-]/g, '_'); }

return { md5: md5, crc32: crc32, zipWriter: zipWriter, chunker: chunker, tusUpload: tusUpload, TUS_CHUNK: TUS_CHUNK, fingerprint: fingerprint, tooBig: tooBig,
  textPdf: textPdf, csv: csv, policy: policy, mb: mb, safeName: safeName, objectName: objectName, utf8: utf8 };
});
