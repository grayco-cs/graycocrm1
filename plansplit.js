/* plansplit.js — patch PLANSPLIT (owner 12/14, binding: "when staff enter plans that big, SPLIT them before upload into loadable pieces").
   Runs in the browser before a plan upload (CRM 📢 Put on bid portal, the bid portal dialog, a job's 📎 Files, the bid queue's ⬆ plans,
   📂 Manage; the bid site's staff screens). Nothing here talks to the network except loading pdf-lib / JSZip (our own copies in /vendor,
   the same pinned versions on cdnjs as the fallback).
     · a PDF over 40 MB → parts under 40 MB each, whole sheets, in order, named
         "<original name> (part 1 of N, sheets 1–18).pdf"
       each part then goes through the EXISTING normal upload (≤ 45 MB), so no Supabase limit change is needed. Each part File carries
       file.gcPlanSet = { id, name, part, of, sheets: [first, last] } — the plan set they belong to (the order is kept).
     · one sheet that alone is over 40 MB: it becomes its own part and goes to the resumable big upload (/bigupload.js) when that works,
       else the uploader's "paste a Drive / Dropbox link" message (pdf-lib cannot re-compress page images safely)
     · a ZIP over 45 MB → unpacked here into its files (folders dropped from the name, macOS / Windows extras skipped); each file goes up
       normally (a PDF inside over 40 MB is split the same way)
     · any other single file over 45 MB → left as is (the resumable path, or the link suggestion)
   GCPlanSplit.expand(files, say) → Promise<File[]>   say(text) gets "Splitting <name>… 3/7 parts" while it works
   GCPlanSplit.splitPdf(file, { max, say }) → Promise<File[]> */
(function(root, factory){ var m = factory(root); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCPlanSplit = m; })(typeof self !== 'undefined' ? self : this, function(root){
'use strict';
var MB = 1048576, PART_MAX = 40 * MB, BIG = 45 * MB;
var PDFLIB = ['/vendor/pdf-lib-1.17.1.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'];
var JSZIP = ['/vendor/jszip-3.10.1.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'];
function s(v){ return v == null ? '' : String(v).trim(); }
function isPdf(f){ return /\.pdf$/i.test(s(f && f.name)) || /pdf/i.test(s(f && f.type)); }
function isZip(f){ return /\.zip$/i.test(s(f && f.name)) || /zip/i.test(s(f && f.type)); }
var libs = {};
function load(urls, test){
  if (test()) return Promise.resolve(test());
  var key = urls[0]; if (libs[key]) return libs[key];
  var D = root.document;
  libs[key] = urls.reduce(function(p, u){ return p.catch(function(){ return new Promise(function(ok, no){
    var sc = D.createElement('script'); sc.src = u; sc.async = true; if (/^https:/.test(u)) sc.crossOrigin = 'anonymous';
    sc.onload = function(){ test() ? ok(test()) : no(new Error('not loaded')); }; sc.onerror = function(){ no(new Error('could not load ' + u)); }; (D.head || D.body).appendChild(sc); }); }); }, Promise.reject(new Error('start')))
    .catch(function(e){ libs[key] = null; throw e; });
  return libs[key];
}
function pdfLib(){ return load(PDFLIB, function(){ return root.PDFLib && root.PDFLib.PDFDocument ? root.PDFLib : null; }); }
function jsZip(){ return load(JSZIP, function(){ return root.JSZip || null; }); }
function mkFile(parts, name, type){ try { return new File(parts, name, { type: type, lastModified: Date.now() }); } catch (e) { var b = new Blob(parts, { type: type }); b.name = name; b.lastModified = Date.now(); return b; } }
function base(name){ return s(name).replace(/\.pdf$/i, '') || 'Plans'; }
function sid(){ return 'ps_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/* the parts of one big PDF: ranges of whole sheets, each saved under max; a range that comes out too big is cut smaller and tried again */
async function splitPdf(file, o){
  o = o || {}; var max = o.max || PART_MAX, say = o.say || function(){};
  var P = o.PDFLib || await pdfLib();
  say('Splitting ' + file.name + '… reading the sheets');
  var src = await P.PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
  var n = src.getPageCount(), out = [], i = 0, per = Math.max(1, Math.floor(n * (max * 0.8) / Math.max(1, file.size)));
  var guessN = Math.max(2, Math.ceil(file.size / (max * 0.8)));
  while (i < n) {
    var k = Math.min(per, n - i), bytes = null;
    for (;;) {
      var doc = await P.PDFDocument.create(), idx = [];
      for (var x = i; x < i + k; x++) idx.push(x);
      (await doc.copyPages(src, idx)).forEach(function(pg){ doc.addPage(pg); });
      bytes = await doc.save({ useObjectStreams: true });
      if (bytes.length <= max || k === 1) break;
      k = Math.max(1, Math.min(k - 1, Math.floor(k * max * 0.9 / bytes.length)));   /* too big: fewer sheets */
    }
    out.push({ from: i + 1, to: i + k, bytes: bytes, over: bytes.length > max });
    say('Splitting ' + file.name + '… ' + out.length + '/' + Math.max(out.length, guessN) + ' parts');
    i += k;
    if (bytes.length < max * 0.5 && k === per) per = Math.min(n, per + Math.max(1, Math.floor(per / 2)));   /* sheets are lighter than they looked */
  }
  var N = out.length, set = { id: sid(), name: file.name, of: N };
  return out.map(function(p, j){
    var nm = base(file.name) + ' (part ' + (j + 1) + ' of ' + N + ', sheets ' + (p.from === p.to ? p.from : p.from + '–' + p.to) + ').pdf';
    var f = mkFile([p.bytes], nm, 'application/pdf');
    f.gcPlanSet = { id: set.id, name: set.name, part: j + 1, of: N, sheets: [p.from, p.to] };
    if (p.over) f.gcOversize = true;   /* one sheet over 40 MB: the resumable path or a link */
    return f;
  });
}
async function unzip(file, say){
  var Z = await jsZip(); say('Unpacking ' + file.name + '…');
  var z = await Z.loadAsync(file), out = [], names = Object.keys(z.files);
  for (var i = 0; i < names.length; i++) {
    var e = z.files[names[i]], nm = names[i].replace(/\\/g, '/'), b = nm.split('/').pop();
    if (e.dir || !b || /(^|\/)(__MACOSX|\.)/.test(nm) || /^thumbs\.db$/i.test(b)) continue;
    say('Unpacking ' + file.name + '… ' + (i + 1) + '/' + names.length);
    var blob = await e.async('blob');
    var t = /\.pdf$/i.test(b) ? 'application/pdf' : '';
    var g = mkFile([blob], b, t); g.gcFolder = nm.split('/').slice(0, -1).filter(Boolean).join(' / ').slice(0, 160); g.gcZip = file.name;   /* patch ONEPLAN: its folder is kept */
    out.push(g);
  }
  return out;
}
/* the files of one pick → the files to upload (big PDFs in parts, big ZIPs unpacked); anything that cannot be split stays as it is */
async function expand(files, say){
  say = typeof say === 'function' ? say : function(){};
  var list = Array.prototype.slice.call(files || []), out = [];
  for (var i = 0; i < list.length; i++) {
    var f = list[i];
    try {
      if (isPdf(f) && f.size > PART_MAX) { out.push.apply(out, await splitPdf(f, { say: say })); continue; }
      if (isZip(f) && f.size > BIG) { var inner = await unzip(f, say); out.push.apply(out, await expand(inner, say)); continue; }
    } catch (e) { say('Could not split ' + f.name + ' (' + s(e && e.message) + ') — it goes up as one file'); }
    out.push(f);
  }
  var parts = out.filter(function(x){ return x.gcPlanSet; }).length;
  if (parts) say('Split into ' + out.length + ' file' + (out.length === 1 ? '' : 's') + ' · Uploading…');
  return out;
}
/* the plan-set tag a record keeps (the same on every part; part / of give the order) */
function tagOf(f){ var p = f && f.gcPlanSet; return p ? { id: p.id, name: p.name, part: p.part, of: p.of, sheets: p.sheets } : null; }
return { expand: expand, splitPdf: splitPdf, unzip: unzip, tagOf: tagOf, PART_MAX: PART_MAX, BIG: BIG };
});
