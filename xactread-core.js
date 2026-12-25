/* ============================================================================
   GrayCo — ONE READER FOR XACTIMATE FILES.   /xactread-core.js   (patch XACTIN)

   The estimate PDF (its printed text, read by where each word sits on the page), the Excel / CSV export and an ESX whose parts are plain XML
   → one estimate: header, rooms with sizes, lines, totals, coverages. No AI, no key, no library, nothing leaves the computer.
   The same file runs in the CRM page, in PlanBuilder and in the Netlify functions.

   THE CONTRACT (docs/XACTIMATE-CONNECT.md → "For the next developer")
     GCXactRead.read(bytes, { name, pdfjs }) → Promise<R>         bytes: ArrayBuffer | Uint8Array | Buffer | File
     GCXactRead.fromPages(pages, { name })   → R                  pages: [{ w, h, items: [{ x, y, w, s, size, bold }] }]  (y from the top)
     R = { ok, kind: 'estimate' | 'photos' | 'drying' | 'other' | 'scan' | 'locked' | 'unreadable', message (plain words when not ok),
           source: 'pdf' | 'xlsx' | 'csv' | 'esx', pages, xactimate,
           header { estimateName, claimNumber, policyNumber, insured, insuredPhone, insuredEmail, lossAddress, dateOfLoss 'YYYY-MM-DD', typeOfLoss, priceList,
                    deductible, carrier, company, estimator, estimatorPhone, estimatorEmail, adjusterName, adjusterCompany, adjusterPhone, adjusterEmail },
           rooms  [{ name, level, parent, page, height, length, width (feet), wallSF, ceilingSF, floorSF, floorPerimLF, ceilPerimLF, roofSF, roofSQ …, openings [{ kind, w, h, into }], printed { rcv … } }],
           lines  [{ line, room, level, cat, sel, act, desc, qty, unit, unitPrice, remove, replace, reset, tax, op, rcv, age, life, depPct, dep, acv, recoverable, notes [], page }],
           totals { lineItems, tax, overhead, profit, op, other, rcv, dep, recDep, nonRecDep, acv, deductible, prior, net }, coverages [{ name, … }],
           checks [{ k, ok, text, page }], verified, warnings [], layout 'pdf|<columns>' (the same for every file of one report style) }
     Only what is printed is in R: a column that is not printed is left out of the line, never worked out.  verified = every printed total was
     compared with the lines and agrees. When something does not agree, a check with ok:false says what, how much and on which page.
   ========================================================================== */
(function (root, make) { var M = make(); if (typeof module === 'object' && module.exports) module.exports = M; if (root) root.GCXactRead = M; })(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function () {
'use strict';
var VERSION = 1;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function r2(v){ return Math.round((v + (v < 0 ? -1e-9 : 1e-9)) * 100) / 100; }
function r4(v){ return Math.round(v * 1e4) / 1e4; }
function money(v){ var n = Math.abs(r2(v)); return (v < -0.004 ? '-$' : '$') + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
/* a printed number, or null: 1,234.50   $1,234.50   (12.00)   <12.00>   -12.00 */
function numOf(t){
  t = s(t).replace(/[$\s]/g, ''); var neg = /^[(<-]/.test(t); t = t.replace(/^[(<-]+|[)>+=]+$/g, '');
  return /^\d{1,3}(,\d{3})+(\.\d+)?$|^\d+(\.\d+)?$|^\.\d+$/.test(t) ? (neg ? -1 : 1) * parseFloat(t.replace(/,/g, '')) : null;
}
function ymd(t){
  t = s(t); var m = /(\d{4})-(\d{2})-(\d{2})/.exec(t); if (m) return m[0];
  m = /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4}|\d{2})\b/.exec(t); if (m) { var y = +m[3]; if (y < 100) y += y < 70 ? 2000 : 1900; return +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31 ? y + '-' + ('0' + +m[1]).slice(-2) + '-' + ('0' + +m[2]).slice(-2) : ''; }
  if (/^\d{5}(\.\d+)?$/.test(t)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 864e5).toISOString().slice(0, 10);
  return '';
}
/* 14' 2"   8'   14.5'   6"  → feet */
function feet(t){ t = s(t).replace(/[’′]/g, "'").replace(/[”″]|''/g, '"'); var m = /^(\d+(?:\.\d+)?)\s*'\s*(?:(\d+(?:\.\d+)?)?\s*(?:(\d+)\/(\d+))?\s*"?)?/.exec(t); if (m) return r4(+m[1] + ((+m[2] || 0) + (m[3] ? +m[3] / +m[4] : 0)) / 12); m = /^(\d+(?:\.\d+)?)\s*"/.exec(t); if (m) return r4(+m[1] / 12); m = /^\d+(\.\d+)?$/.exec(t); return m ? +t : null; }

/* ══ 1. BYTES → PAGES OF PLACED WORDS ═══════════════════════════════════════════════════════════ */
function u8(b){ return b instanceof Uint8Array ? b : b instanceof ArrayBuffer ? new Uint8Array(b) : b && b.buffer instanceof ArrayBuffer ? new Uint8Array(b.buffer, b.byteOffset || 0, b.byteLength) : new Uint8Array(b || 0); }
function latin(b){ var o = [], n = b.length; for (var i = 0; i < n; i += 8192) o.push(String.fromCharCode.apply(null, b.subarray(i, Math.min(n, i + 8192)))); return o.join(''); }
var ZLIB = null; try { if (typeof process !== 'undefined' && process.versions && process.versions.node && typeof require === 'function') ZLIB = require('zlib'); } catch (e) {}
/* a small file can unpack to gigabytes: one part may give 30 MB, a whole file 80 MB. b.left = what this file may still use */
var ONE = 30 * 1048576, ALL = 80 * 1048576;
function inflate(b, raw, bud){
  bud = bud || { left: ALL }; var cap = Math.min(ONE, bud.left); if (cap <= 0) { bud.over = true; return Promise.resolve(null); }
  if (ZLIB) { try { var z = u8(raw ? ZLIB.inflateRawSync(b, { maxOutputLength: cap }) : ZLIB.inflateSync(b, { finishFlush: ZLIB.constants.Z_SYNC_FLUSH, maxOutputLength: cap })); bud.left -= z.length; return Promise.resolve(z); } catch (e) { if (e && e.code === 'ERR_BUFFER_TOO_LARGE') { bud.over = true; bud.left -= cap; } return Promise.resolve(null); } }
  if (typeof DecompressionStream !== 'function') return Promise.resolve(null);
  try {
    var rd = new Blob([b]).stream().pipeThrough(new DecompressionStream(raw ? 'deflate-raw' : 'deflate')).getReader(), parts = [], n = 0;
    var done = function(){ bud.left -= n; if (!n) return null; var o = new Uint8Array(n), p = 0; parts.forEach(function(x){ o.set(x, p); p += x.length; }); return o; };
    var next = function(){ return rd.read().then(function(r){ if (r.done) return done(); n += r.value.length; if (n > cap || n > bud.left) { bud.over = true; bud.left -= n; try { rd.cancel(); } catch (e) {} return null; } parts.push(r.value); return next(); }, done); };   /* trailing bytes after the data: keep what came out */
    return next();
  } catch (e) { return Promise.resolve(null); }
}
/* every object of the PDF: number → { body, raw } ; later copies (saved changes) win */
function pdfObjects(b){
  var bud = { left: ALL }, src = latin(b), out = {}, re = /(\d+)[ \r\n\t]+(\d+)[ \r\n\t]+obj\b/g, m, jobs = [];
  while ((m = re.exec(src))) {
    var at = re.lastIndex, eo = src.indexOf('endobj', at), st = src.indexOf('stream', at); if (eo < 0) eo = src.length;
    var rec = { body: '' }; out[+m[1]] = rec;
    if (st >= 0 && st < eo && /^\s*<</.test(src.slice(at, at + 20))) {
      rec.body = src.slice(at, st); var p = st + 6; if (src[p] === '\r') p++; if (src[p] === '\n') p++;
      var lm = /\/Length\s+(\d+)(\s+\d+\s+R)?/.exec(rec.body), end = lm && !lm[2] ? p + (+lm[1]) : -1;
      if (end < 0 || end > src.length || src.slice(end, end + 24).indexOf('endstream') < 0) { end = src.indexOf('endstream', p); if (end < 0) end = src.length; }
      rec.raw = b.subarray(p, end); re.lastIndex = end;
    } else { rec.body = src.slice(at, eo); re.lastIndex = eo; }
  }
  function filt(r){ var f = /\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(r.body); return f ? f[1].replace(/[\[\]\s]/g, '').split('/').filter(Boolean) : []; }
  function dec(r){   /* the decoded bytes; pictures and anything else we do not need stay undecoded */
    if (r.stream !== undefined) return Promise.resolve(r.stream);
    if (!r.raw) return Promise.resolve(r.stream = null);
    return filt(r).reduce(function(p, f){ return p.then(function(d){ return !d ? null : /^Fl(ateDecode)?$/.test(f) ? inflate(d, false, bud) : /^(ASCII85Decode|A85)$/.test(f) ? a85(d) : /^(ASCIIHexDecode|AHx)$/.test(f) ? ahx(d) : null; }); }, Promise.resolve(r.raw)).then(function(d){ if (d && /\/Predictor\s+1[0-5]/.test(r.body)) d = unpredict(d, +(/\/Columns\s+(\d+)/.exec(r.body) || [0, 1])[1]); return (r.stream = d); });
  }
  Object.keys(out).forEach(function(k){ if (/\/Type\s*\/ObjStm/.test(out[k].body)) jobs.push(k); });
  return Promise.all(jobs.map(function(k){ var o = out[k]; return dec(o).then(function(d){
    if (!d) return; var n = +(/\/N\s+(\d+)/.exec(o.body) || [0, 0])[1], first = +(/\/First\s+(\d+)/.exec(o.body) || [0, 0])[1], t = latin(d), h = t.slice(0, first).trim().split(/\s+/).map(Number);
    for (var i = 0; i < n; i++) { var id = h[2 * i], off = h[2 * i + 1], nx = i + 1 < n ? h[2 * i + 3] : t.length - first; if (isFinite(id) && (!out[id] || out[id].fromStm)) out[id] = { body: t.slice(first + off, first + nx), fromStm: 1 }; }
  }); })).then(function(){ return { o: out, dec: dec, src: src, locked: /\/Encrypt\s+\d+\s+\d+\s+R|\/Encrypt\s*<</.test(src) }; });
}
function a85(b){ var o = [], t = 0, n = 0; for (var i = 0; i < b.length; i++) { var c = b[i]; if (c === 126) break; if (c === 122 && !n) { o.push(0, 0, 0, 0); continue; } if (c < 33 || c > 117) continue; t = t * 85 + (c - 33); if (++n === 5) { o.push(Math.floor(t / 16777216) & 255, Math.floor(t / 65536) & 255, Math.floor(t / 256) & 255, t & 255); t = n = 0; } } if (n > 1) { for (var k = n; k < 5; k++) t = t * 85 + 84; o = o.concat([Math.floor(t / 16777216) & 255, Math.floor(t / 65536) & 255, Math.floor(t / 256) & 255].slice(0, n - 1)); } return new Uint8Array(o); }
function ahx(b){ var h = latin(b).replace(/>[\s\S]*$/, '').replace(/\s+/g, ''); if (h.length % 2) h += '0'; var o = new Uint8Array(h.length / 2); for (var i = 0; i < o.length; i++) o[i] = parseInt(h.substr(2 * i, 2), 16); return o; }
function unpredict(d, cols){ var row = cols + 1, n = Math.floor(d.length / row), o = new Uint8Array(n * cols); for (var r = 0; r < n; r++) { var f = d[r * row]; for (var c = 0; c < cols; c++) { var x = d[r * row + 1 + c], a = c ? o[r * cols + c - 1] : 0, up = r ? o[(r - 1) * cols + c] : 0, ul = r && c ? o[(r - 1) * cols + c - 1] : 0, p = a + up - ul, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - ul); o[r * cols + c] = (x + (f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? up : ul) : 0)) & 255; } } return o; }

/* the value of a key in a dictionary: balanced << >>, [ ], a name, a number or a reference */
function dictVal(d, key){
  var re = new RegExp('/' + key + '(?![A-Za-z0-9])\\s*'), m = re.exec(d); if (!m) return ''; var i = m.index + m[0].length, c = d.substr(i, 2);
  if (c === '<<' || c[0] === '[') { var dep = 0, j = i; for (; j < d.length; j++) { if (d[j] === '(') { for (j++; j < d.length && d[j] !== ')'; j++) if (d[j] === '\\') j++; continue; } if (d.substr(j, 2) === '<<') { dep++; j++; } else if (d.substr(j, 2) === '>>') { dep--; j++; } else if (d[j] === '[') dep++; else if (d[j] === ']') dep--; if (!dep) break; } return d.slice(i, j + 1); }
  m = /^(\d+\s+\d+\s+R|\/[^\s\/<>\[\]()]+|[-\d.]+|\((?:\\.|[^\\)])*\)|true|false|null)/.exec(d.slice(i, i + 400)); return m ? m[1] : '';
}
function refOf(v){ var m = /^\s*(\d+)\s+\d+\s+R/.exec(v || ''); return m ? +m[1] : null; }
var HELV = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
var GLYPH = { space: ' ', quotedbl: '"', numbersign: '#', dollar: '$', percent: '%', ampersand: '&', quotesingle: "'", quoteright: "'", parenleft: '(', parenright: ')', asterisk: '*', plus: '+', comma: ',', hyphen: '-', minus: '-', period: '.', slash: '/', colon: ':', semicolon: ';', less: '<', equal: '=', greater: '>', question: '?', at: '@', bracketleft: '[', bracketright: ']', underscore: '_', bar: '|', endash: '-', emdash: '-', bullet: '•', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' };
var WIN = { 145: "'", 146: "'", 147: '"', 148: '"', 149: '•', 150: '-', 151: '-', 160: ' ' };
function cmapOf(t){
  var map = {};
  function uh(h){ if (h.length === 2) return String.fromCharCode(parseInt(h, 16)); var o = ''; for (var i = 0; i + 3 < h.length; i += 4) o += String.fromCharCode(parseInt(h.substr(i, 4), 16)); return o; }
  t.replace(/beginbfchar([\s\S]*?)endbfchar/g, function(_, b){ b.replace(/<([0-9a-f]+)>\s*<([0-9a-f\s]*)>/gi, function(_, a, c){ map[parseInt(a, 16)] = uh(c.replace(/\s/g, '')); }); });
  t.replace(/beginbfrange([\s\S]*?)endbfrange/g, function(_, b){ b.replace(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(?:<([0-9a-f\s]+)>|\[([^\]]*)\])/gi, function(_, a, z, c, list){ var x = parseInt(a, 16), y = Math.min(parseInt(z, 16), x + 65535), i; if (list) { var L = list.match(/<[0-9a-f\s]*>/gi) || []; for (i = 0; i < L.length && x + i <= y; i++) map[x + i] = uh(L[i].replace(/[<>\s]/g, '')); } else { var h = uh(c.replace(/\s/g, '')), last = h.charCodeAt(h.length - 1), pre = h.slice(0, -1); for (i = 0; x + i <= y; i++) map[x + i] = pre + String.fromCharCode(last + i); } }); });
  return map;
}
function mul(a, b){ return [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]]; }
function pagesOf(P){
  var O = P.o, memo = {};
  function deref(v){ var n = refOf(v); return n != null ? (O[n] ? O[n].body : '') : v || ''; }
  function get(d, k){ return deref(dictVal(d, k)); }
  function nums(t){ t = t.replace(/[\[\]]/g, ' ').trim(); return t ? t.split(/\s+/).map(Number) : []; }
  function font(ref, dict){
    var key = refOf(ref) != null ? 'r' + refOf(ref) : dict; if (memo[key]) return memo[key];
    var f = { w: {}, dw: 500, map: null, two: /\/Subtype\s*\/Type0/.test(dict), enc: {}, bold: /Bold|Black|Heavy|Demi/i.test(dictVal(dict, 'BaseFont')) }, tu = refOf(dictVal(dict, 'ToUnicode'));
    if (f.two) {
      var df = get(dict, 'DescendantFonts'); df = deref((/\d+\s+\d+\s+R/.exec(df) || [df.replace(/^\[|\]$/g, '')])[0]); f.dw = +(dictVal(df, 'DW') || 1000);
      var W = get(df, 'W').replace(/^\[/, '').replace(/\]$/, ''), wm, wr = /(\d+)\s*(?:\[([^\]]*)\]|\s(\d+)\s+([\d.]+))/g; while ((wm = wr.exec(W))) { if (wm[2] != null) nums(wm[2]).forEach(function(v, i){ f.w[+wm[1] + i] = v; }); else for (var c = +wm[1]; c <= +wm[3] && c < 70000; c++) f.w[c] = +wm[4]; }
    } else {
      var fc = +(dictVal(dict, 'FirstChar') || 0), Ws = get(dict, 'Widths');
      if (Ws) { nums(Ws).forEach(function(v, i){ f.w[fc + i] = v; }); f.dw = +(dictVal(get(dict, 'FontDescriptor'), 'MissingWidth') || 0) || 500; }
      else { var cou = /Courier/i.test(dict); for (var i = 0; i < 95; i++) f.w[32 + i] = cou ? 600 : HELV[i] * (f.bold ? 1.05 : 1); f.dw = cou ? 600 : 556; }
      var df2 = dictVal(get(dict, 'Encoding'), 'Differences'), code = 0; if (df2) df2.replace(/\/([^\s\/\[\]]+)|(\d+)/g, function(_, g, n){ if (n != null) code = +n; else f.enc[code++] = GLYPH[g] || (g.length === 1 ? g : /^uni[0-9A-F]{4}/.test(g) ? String.fromCharCode(parseInt(g.slice(3, 7), 16)) : ''); });
    }
    memo[key] = f; f.ready = tu != null && O[tu] ? P.dec(O[tu]).then(function(d){ if (d) f.map = cmapOf(latin(d)); }) : Promise.resolve();
    return f;
  }
  function fonts(res){ var out = {}, F = get(res, 'Font'); F.replace(/^<<|>>$/g, '').replace(/\/([^\s\/<>\[\]()]+)\s*(\d+\s+\d+\s+R|<<)/g, function(_, n, v){ if (v !== '<<') out[n] = font(v, deref(v)); else out[n] = font('', dictVal(F, n)); }); return Promise.all(Object.keys(out).map(function(k){ return out[k].ready; })).then(function(){ return out; }); }
  /* the page tree, in order, with what pages inherit */
  var list = [], seen = {}, rootRef = null, cat = ''; (P.src.match(/\/Root\s+\d+\s+\d+\s+R/g) || []).forEach(function(t){ rootRef = refOf(t.replace('/Root', '')); }); if (rootRef != null && O[rootRef]) cat = O[rootRef].body;
  if (!cat) Object.keys(O).forEach(function(k){ if (/\/Type\s*\/Catalog/.test(O[k].body)) cat = O[k].body; });
  (function walk(n, inh){ if (n == null || seen[n] || !O[n]) return; seen[n] = 1; var d = O[n].body, me = { res: get(d, 'Resources') || inh.res || '', box: get(d, 'MediaBox') || inh.box || '', rot: dictVal(d, 'Rotate') || inh.rot }; var kids = /\/Kids/.test(d) ? get(d, 'Kids') : ''; if (kids) (kids.match(/\d+\s+\d+\s+R/g) || []).forEach(function(k){ walk(refOf(k), me); }); else list.push(Object.assign({ d: d }, me)); })(refOf(dictVal(cat, 'Pages')), {});
  if (!list.length) Object.keys(O).forEach(function(k){ if (/\/Type\s*\/Page\b(?!s)/.test(O[k].body)) list.push({ d: O[k].body, res: get(O[k].body, 'Resources'), box: get(O[k].body, 'MediaBox'), rot: dictVal(O[k].body, 'Rotate') }); });
  function run(t, res, ctm, items, depth){
    return fonts(res).then(function(F){
      var st = [], stack = [], g = { m: ctm, f: null, fs: 0, tc: 0, tw: 0, tz: 1, tl: 0, rise: 0 }, tm = [1, 0, 0, 1, 0, 0], lm = tm, forms = [], i = 0, n = t.length;
      function show(str){
        var f = g.f || { w: {}, dw: 500, enc: {} }, out = '', wsum = 0, a = mul([g.fs * g.tz, 0, 0, g.fs, 0, g.rise], mul(tm, g.m));
        for (var k = 0; k < str.length; k += f.two ? 2 : 1) { var c = f.two ? (str.charCodeAt(k) << 8) | (str.charCodeAt(k + 1) || 0) : str.charCodeAt(k), ch = f.map && f.map[c] != null ? f.map[c] : f.enc && f.enc[c] ? f.enc[c] : f.two ? '' : WIN[c] || String.fromCharCode(c); out += ch; wsum += ((f.w[c] != null ? f.w[c] : f.dw) / 1000 * g.fs + g.tc + (c === 32 && !f.two ? g.tw : 0)) * g.tz; }
        var m = mul(tm, g.m), sx = Math.sqrt(m[0] * m[0] + m[1] * m[1]);
        if (out.trim()) items.push({ s: out, x: a[4], y: a[5], w: wsum * sx, dx: m[0], dy: m[1], size: Math.sqrt(a[2] * a[2] + a[3] * a[3]) || 1, bold: !!f.bold });
        tm = mul([1, 0, 0, 1, wsum, 0], tm);
      }
      function td(x, y){ lm = tm = mul([1, 0, 0, 1, x, y], lm); }
      function v(k){ var z = st[st.length - k]; return z && z.v != null ? z.v : 0; }
      while (i < n) {
        var ch = t[i];
        if (ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t' || ch === '\f' || ch === '\0') { i++; continue; }
        if (ch === '%') { while (i < n && t[i] !== '\n' && t[i] !== '\r') i++; continue; }
        if (ch === '(') { var d = 1, o = ''; i++; while (i < n && d) { var c = t[i++]; if (c === '\\') { c = t[i++]; var od = /^[0-7]{1,3}/.exec(t.substr(i - 1, 3)); if (od) { o += String.fromCharCode(parseInt(od[0], 8) & 255); i += od[0].length - 1; } else if (c === '\r') { if (t[i] === '\n') i++; } else if (c !== '\n') o += ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' })[c] || c; } else if (c === '(') { d++; o += c; } else if (c === ')') { if (--d) o += c; } else o += c; } st.push({ s: o }); continue; }
        if (ch === '<' && t[i + 1] !== '<') { var e = t.indexOf('>', i); if (e < 0) break; var h = t.slice(i + 1, e).replace(/\s+/g, ''), hs = ''; if (h.length % 2) h += '0'; for (var q = 0; q < h.length; q += 2) hs += String.fromCharCode(parseInt(h.substr(q, 2), 16)); st.push({ s: hs }); i = e + 1; continue; }
        if (ch === '<' || ch === '>') { i += 2; continue; }
        if (ch === '[') { st.push({ open: 1 }); i++; continue; }
        if (ch === ']') { var arr = []; while (st.length && !st[st.length - 1].open) arr.unshift(st.pop()); st.pop(); st.push({ a: arr }); i++; continue; }
        var tk = /^\/?[^\s\/<>\[\]()%]*/.exec(t.substr(i, 256))[0] || t[i]; i += tk.length;
        if (tk[0] === '/') { st.push({ n: tk.slice(1) }); continue; }
        if (/^[-+.\d]/.test(tk)) { st.push({ v: parseFloat(tk) || 0 }); continue; }
        var top = st[st.length - 1] || {};
        if (tk === 'q') stack.push(Object.assign({}, g)); else if (tk === 'Q') { if (stack.length) g = stack.pop(); }
        else if (tk === 'cm') g.m = mul([v(6), v(5), v(4), v(3), v(2), v(1)], g.m);
        else if (tk === 'BT') tm = lm = [1, 0, 0, 1, 0, 0]; else if (tk === 'Tm') tm = lm = [v(6), v(5), v(4), v(3), v(2), v(1)];
        else if (tk === 'Td') td(v(2), v(1)); else if (tk === 'TD') { g.tl = -v(1); td(v(2), v(1)); } else if (tk === 'T*') td(0, -g.tl); else if (tk === 'TL') g.tl = v(1);
        else if (tk === 'Tf') { g.fs = v(1); var fn = st[st.length - 2]; g.f = fn && F[fn.n] || null; }
        else if (tk === 'Tc') g.tc = v(1); else if (tk === 'Tw') g.tw = v(1); else if (tk === 'Tz') g.tz = v(1) / 100; else if (tk === 'Ts') g.rise = v(1);
        else if (tk === 'Tj') show(top.s || ''); else if (tk === "'") { td(0, -g.tl); show(top.s || ''); } else if (tk === '"') { g.tw = v(3); g.tc = v(2); td(0, -g.tl); show(top.s || ''); }
        else if (tk === 'TJ') (top.a || []).forEach(function(z){ if (z.s != null) show(z.s); else tm = mul([1, 0, 0, 1, -(z.v || 0) / 1000 * g.fs * g.tz, 0], tm); });
        else if (tk === 'Do' && depth < 4) forms.push({ n: top.n, m: g.m });
        else if (tk === 'BI') { var ei = /\sEI\s/.exec(t.slice(i)); i += ei ? ei.index + ei[0].length : 0; }
        st = [];
      }
      if (!forms.length) return; var X = get(res, 'XObject');
      return forms.reduce(function(p, f){ return p.then(function(){ var o = O[refOf(dictVal(X, f.n))]; if (!o || !/\/Subtype\s*\/Form/.test(o.body)) return; return P.dec(o).then(function(d){ if (!d) return; var mx = nums(dictVal(o.body, 'Matrix')); return run(latin(d), get(o.body, 'Resources') || res, mx.length === 6 ? mul(mx, f.m) : f.m, items, depth + 1); }); }); }, Promise.resolve());
    });
  }
  return list.reduce(function(p, pg){ return p.then(function(out){
    var cv = dictVal(pg.d, 'Contents'), rf = refOf(cv), refs = rf != null && O[rf] && !O[rf].raw && /^\s*\[/.test(O[rf].body) ? O[rf].body : cv, items = [];
    return Promise.all((refs.match(/\d+\s+\d+\s+R/g) || []).map(function(r){ var o = O[refOf(r)]; return o ? P.dec(o) : null; })).then(function(ds){ return run(ds.map(function(d){ return d ? latin(d) : ''; }).join('\n'), pg.res, [1, 0, 0, 1, 0, 0], items, 0); }).then(function(){
      var B = nums(pg.box), bx = B.length === 4 && isFinite(B[2]) ? B : [0, 0, 612, 792], w = bx[2] - bx[0], h = bx[3] - bx[1], rot = ((+pg.rot || 0) % 360 + 360) % 360;
      out.push({ w: rot % 180 ? h : w, h: rot % 180 ? w : h, items: items.map(function(it){ var x = it.x - bx[0], y = it.y - bx[1], X = rot === 90 ? y : rot === 180 ? w - x : rot === 270 ? h - y : x, Y = rot === 90 ? x : rot === 180 ? y : rot === 270 ? w - x : h - y, flat = rot % 180 ? Math.abs(it.dy) >= Math.abs(it.dx) : Math.abs(it.dx) >= Math.abs(it.dy); return { s: it.s, x: X, y: Y, w: it.w, size: it.size, bold: it.bold, up: !flat }; }).filter(function(it){ return !it.up; }) });
      return out;
    });
  }); }, Promise.resolve([]));
}
/* the browser's own PDF reader (pdf.js) → the same pages; used first in the page when it is there: it also opens protected PDFs */
function pagesFromPdfjs(lib, bytes){
  return Promise.resolve(lib.getDocument({ data: u8(bytes).slice(), isEvalSupported: false }).promise).then(function(doc){
    var out = [];
    function go(n){
      if (n > doc.numPages) return out;
      return doc.getPage(n).then(function(pg){ var vp = pg.getViewport({ scale: 1 }), v = vp.transform; return pg.getTextContent().then(function(tc){
        out.push({ w: vp.width, h: vp.height, items: (tc.items || []).filter(function(it){ return it.str && it.str.trim(); }).map(function(it){ var t = it.transform, ex = v[0] * t[0] + v[2] * t[1], ey = v[1] * t[0] + v[3] * t[1], ff = ((tc.styles || {})[it.fontName] || {}).fontFamily || ''; return { s: it.str, x: v[0] * t[4] + v[2] * t[5] + v[4], y: v[1] * t[4] + v[3] * t[5] + v[5], w: it.width, size: Math.sqrt(t[2] * t[2] + t[3] * t[3]) || it.height || 9, bold: /bold/i.test(it.fontName || '') || /bold/i.test(ff), up: Math.abs(ey) > Math.abs(ex) }; }).filter(function(it){ return !it.up; }) });
        try { pg.cleanup(); } catch (e) {} return go(n + 1); }); });
    }
    return Promise.resolve(go(1)).then(function(r){ try { doc.destroy(); } catch (e) {} return r; });
  });
}

/* ══ 2. PAGES → ROWS OF WORDS ═══════════════════════════════════════════════════════════════════ */
function cleanStr(t){ return String(t).replace(/[\u00a0\u2000-\u200b\u202f]/g, ' ').replace(/[\u2018\u2019\u2032]/g, "'").replace(/[\u201c\u201d\u2033]/g, '"').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\ufb01/g, 'fi').replace(/\ufb02/g, 'fl').replace(/\s/g, ' '); }
function join(r){ var t = '', at = []; r.w.forEach(function(w, i){ if (i) t += ' '; at.push(t.length); t += w.t; }); r.t = t; r.at = at; return r; }
function wordAt(r, off){ for (var i = r.at.length - 1; i >= 0; i--) if (r.at[i] <= off) return i; return 0; }
function rowsOf(page, pn){
  var ws = [];
  page.items.forEach(function(it){ var t = cleanStr(it.s), n = t.length || 1, cw = it.w / n, re = /\S+/g, m; while ((m = re.exec(t))) ws.push({ t: m[0], x: it.x + m.index * cw, r: it.x + (m.index + m[0].length) * cw, y: it.y, z: it.size, b: it.bold }); });
  ws.sort(function(a, b){ return a.y - b.y || a.x - b.x; });
  var rows = [], cur = null;
  ws.forEach(function(w){ if (cur && Math.abs(w.y - cur.y) <= Math.max(1.6, Math.min(w.z, cur.z) * 0.33)) cur.w.push(w); else { cur = { p: pn, y: w.y, z: w.z, w: [w] }; rows.push(cur); } });
  rows.forEach(function(r){
    r.w.sort(function(a, b){ return a.x - b.x; });
    var o = [];   /* the same word drawn twice (a printed bold); a word drawn in pieces */
    r.w.forEach(function(w){ var l = o[o.length - 1]; if (l && l.t === w.t && Math.abs(l.x - w.x) < w.z * 0.12) { l.b = true; return; } var gap = l ? w.x - l.r : 99; if (l && gap < w.z * 0.06 && gap > -w.z * 0.4 && !(/[a-z]$/.test(l.t) && /^\d[\d,]*\.\d\d([A-Z]{2})?$/.test(w.t)) /* a long text that runs into its quantity: two coats|39.30 */) { l.t += w.t; l.r = Math.max(l.r, w.r); return; } o.push(Object.assign({}, w)); });
    r.w = o; r.x = o[0].x; r.r = o[o.length - 1].r; r.z = Math.max.apply(null, o.map(function(w){ return w.z; })); r.b = o.every(function(w){ return w.b; }); join(r);
  });
  return rows;
}
/* the small plan Xactimate prints beside a room's sizes: its room names (small, often drawn twice) and wall lengths stand on the same lines as the
   heading and the sizes, and part of it lies outside the page. It is a picture, so its words are left out before the rows are made. */
function bodySize(pages){ var n = {}, b = 0; pages.forEach(function(p){ p.items.forEach(function(it){ var z = Math.round(it.size * 2) / 2; n[z] = (n[z] || 0) + String(it.s).replace(/\s/g, '').length; }); }); Object.keys(n).forEach(function(z){ if (!b || n[z] > n[b]) b = z; }); return +b; }
function noPlan(page, body){
  if (!page.items.some(function(it){ return /^\s*(SF Walls|Height\s*:|Surface Area|Number of Squares)/i.test(it.s) || /\d (SF Walls|Surface Area|Number of Squares)|Height\s*:\s*\d/i.test(it.s); })) return page;
  var at = {}; function key(it){ return cleanStr(it.s).trim() + '@' + Math.round(it.x) + ',' + Math.round(it.y); } page.items.forEach(function(it){ var k = key(it); at[k] = (at[k] || 0) + 1; });
  return Object.assign({}, page, { items: page.items.filter(function(it){
    if (it.x < -2 || it.y < -2 || (page.h && it.y > page.h + 2) || (page.w && it.x > page.w + 2)) return false;
    return !(it.size < body - 0.7 && at[key(it)] > 1 || it.size < body * 0.72 || Math.abs(it.size - body) > 0.7 && /^[\d\s'"\/.]*['"][\d\s'"\/.]*$/.test(cleanStr(it.s)));
  }) });
}
/* page headers and footers: the same words at the same height on many pages */
function dropFurniture(pages){
  var seen = {}, n = pages.length;
  pages.forEach(function(rs){ var here = {}; rs.forEach(function(r){ var b = (/\bpage\b|\d+\/\d+\/\d{2,4}/i.test(r.t) ? r.t.replace(/\d+/g, '#') : r.t) + '@', y3 = Math.round(r.y / 3); r.k = b + y3; here[b + (y3 - 1)] = here[b + y3] = here[b + (y3 + 1)] = 1; }); Object.keys(here).forEach(function(k){ seen[k] = (seen[k] || 0) + 1; }); });
  /* only the run of repeated rows at the very top and the very bottom of a page is its letterhead or footer: a row inside the table never is */
  return pages.map(function(rs, i){
    function furn(r){ if (/(^|\s)page:?\s*\d+(\s*of\s*\d+)?$/i.test(r.t) && !/\d\.\d\d(\s|$)/.test(r.t)) return true;
      return !(n < 3 || seen[r.k] < Math.max(3, n * 0.45) || headRow(r) || /^(CONTINUED|Totals?:|\d+[a-z]?\.\s)/i.test(r.t) || r.w.some(function(w){ return /^[(<$]*[\d,]+\.\d\d[)>]*$/.test(w.t); })); }
    var a = 0, b = rs.length; while (a < b && furn(rs[a])) a++; while (b > a && furn(rs[b - 1])) b--;
    return i === 0 ? rs.slice(0, b) : rs.slice(a, b);   /* page 1 keeps its letterhead: the company name */
  });
}

/* ══ 3. THE TABLE HEADINGS → COLUMNS ════════════════════════════════════════════════════════════ */
var UNITS = 'SF|LF|SY|SQ|EA|HR|CY|CF|GA|GAL|DA|DAY|WK|MO|LS|FT|PR|BX|TN|TB|RL|SH|MH|BG|RM|MI|LB|BF|MN|PC|YD|CW|CL|MX|IN|DZ|KW|AC|VC';
var UNIT_RX = new RegExp('^(' + UNITS + ')$', 'i'), QTYU_RX = new RegExp('^(-?\\(?[\\d,]*\\.\\d{1,3}\\)?)(' + UNITS + ')$', 'i');
var COLS = [[/^(DESCRIPTION|DESC\.?|LINE ITEM|ITEM)$/, 'desc'], [/^(QTY|QNTY|QUANTITY|QUAN\.?)$/, 'qty'], [/^(UNIT PRICE|UNIT COST|UNIT|PRICE|UNIT\/PRICE)$/, 'unitPrice'], [/^(REMOVE|REM\.?)$/, 'remove'], [/^(REPLACE|REPL\.?)$/, 'replace'], [/^(RESET|DETACH & RESET|D&R)$/, 'reset'],
  [/^(TAX|SALES TAX|TAXES)$/, 'tax'], [/^(O&P|GCO&P|GC O&P|O & P|OH&P|OP)$/, 'op'], [/^(OVERHEAD|O\/H|OH)$/, 'overhead'], [/^PROFIT$/, 'profit'], [/^(RCV|TOTAL|REPLACEMENT COST|REPL\. COST|REPLACEMENT COST TOTAL|AMOUNT)$/, 'rcv'], [/^(AGE\/LIFE|AGE \/ LIFE|LIFE|AGE)$/, 'agelife'], [/^(COND\.?|CONDITION)$/, 'cond'],
  [/^(DEP %|DEP\. %|DEPREC\. %|DEPREC %|DEP%|%)$/, 'depPct'], [/^(DEPREC\.?|DEP\.?|DEPRECIATION|LESS DEPREC\.?)$/, 'dep'], [/^(ACV|ACTUAL CASH VALUE)$/, 'acv'], [/^CAT\.?$/, 'cat'], [/^SEL\.?$/, 'sel'], [/^ACT\.?$/, 'act'], [/^CALC\.?$/, 'calc'], [/^(COVERAGE|COV\.?)$/, 'cov']];
function colName(t){ t = t.toUpperCase(); for (var i = 0; i < COLS.length; i++) if (COLS[i][0].test(t)) return COLS[i][1]; return ''; }
/* a row of headings → [{ k, x, r }] ; null when it is not one */
function headRow(r){
  if (r.hd !== undefined) return r.hd; r.hd = null; if (r.w.length < 2 || r.w.length > 26 || /\d\.\d\d/.test(r.t)) return null;
  var out = [], i = 0, bad = 0, W = r.w, k = {};
  while (i < W.length) {
    var hit = '';
    for (var n = 3; n >= 1 && !hit; n--) { if (i + n > W.length) continue; var j = W.slice(i, i + n); if (n > 1 && j.some(function(w, q){ return q && w.x - j[q - 1].r > w.z * 1.1; })) continue; hit = colName(j.map(function(w){ return w.t; }).join(' ')); if (hit) { out.push({ k: hit, x: j[0].x, r: j[n - 1].r }); i += n; } }
    if (!hit) { bad++; i++; }
  }
  out.forEach(function(c){ k[c.k] = 1; });
  if (bad <= 1 && ((k.qty && (k.unitPrice || k.replace || k.remove || k.rcv || k.tax)) || (k.cat && k.sel) || (k.unitPrice && k.rcv && k.desc) || (k.desc && k.qty))) r.hd = out;
  return r.hd;
}
/* put the printed values (left to right) under the headings (left to right); each value under the nearest heading it can belong to */
function place(vals, cols){
  var n = vals.length, m = cols.length, D = [], B = [], out = {}, lost = [], a = n, b = m;
  function cost(v, c){
    if (v.t === 'pct') { if (c.k !== 'depPct') return 1e4; } else if (c.k === 'depPct' && v.t !== 'na') return 400;
    if (v.t === 'age') { if (c.k !== 'agelife') return 1e4; } else if (c.k === 'agelife' && v.t !== 'na') return 500;
    if (v.t === 'txt') { if (c.k !== 'cond') return 1e4; } else if (c.k === 'cond' && v.t !== 'na') return 500;
    if (v.t === 'qty' && c.k !== 'qty') return 900; if (v.t === 'num' && c.k === 'qty') return 300;
    return Math.min(Math.abs(v.r - c.r), Math.abs((v.x + v.r) / 2 - (c.x + c.r) / 2), Math.abs(v.x - c.x) + 1);
  }
  for (var i = 0; i <= n; i++) { D.push([]); B.push([]); for (var j = 0; j <= m; j++) { if (!i) { D[i][j] = 0; continue; } var best = D[i - 1][j] + 2e4, how = 0; if (j) { if (D[i][j - 1] < best) { best = D[i][j - 1]; how = 1; } var c = D[i - 1][j - 1] + cost(vals[i - 1], cols[j - 1]); if (c < best) { best = c; how = 2; } } D[i][j] = best; B[i][j] = how; } }
  while (a > 0) { var h = B[a][b]; if (h === 2) { if (cost(vals[a - 1], cols[b - 1]) < 1e4) out[cols[b - 1].k] = vals[a - 1]; else lost.push(vals[a - 1]); a--; b--; } else if (h === 1) b--; else { lost.push(vals[a - 1]); a--; } }
  return { v: out, lost: lost };
}
/* the printed values in the words from `i` on, or null when a word is not a value */
function valuesFrom(W, i){
  var out = [];
  for (; i < W.length; i++) {
    var w = W[i], t = w.t, nx = W[i + 1], m;
    if (t.length > 1 && /\d\*$/.test(t)) t = t.slice(0, -1);   /* 2,750.00*: a price changed by hand */
    if (/^[=@x+$]$/.test(t) || (t === '*' && out.length) || (t === 'M' && out.length && out[out.length - 1].t === 'pct') /* 90% M: at its maximum */ || /^\[[^\]]{0,3}\]$/.test(t)) continue;
    if ((m = QTYU_RX.exec(t))) { out.push({ t: 'qty', v: numOf(m[1]), u: m[2].toUpperCase(), x: w.x, r: w.r }); continue; }
    if (/^\d+(\.\d+)?\/(\d+|NA)$/i.test(t) && !(nx && /^(SF|LF|EA)$/i.test(nx.t))) { var r = w.r; if (nx && /^yrs?\.?$/i.test(nx.t)) { r = nx.r; i++; } m = t.split('/'); out.push({ t: 'age', age: +m[0], life: numOf(m[1]), x: w.x, r: r }); continue; }
    if (/^\(?-?[\d.]+%\)?$/.test(t)) { out.push({ t: 'pct', v: parseFloat(t.replace(/[()]/g, '')), x: w.x, r: w.r }); continue; }
    if (/^(NA|N\/A|-|--)$/i.test(t)) { out.push({ t: 'na', x: w.x, r: w.r }); continue; }
    if (/^(new|avg\.?|average|below|above|good|poor|fair|excellent|very|normal)$/i.test(t)) { var l = out[out.length - 1]; if (l && l.t === 'txt') { l.v += ' ' + t; l.r = w.r; } else out.push({ t: 'txt', v: t, x: w.x, r: w.r }); continue; }
    var v = /^[($<-]*[\d,]*\.\d+[)>+=]*$/.test(t) || /^\$[\d,]+$/.test(t) ? numOf(t) : null;
    if (v === null) return null;
    if (nx && UNIT_RX.test(nx.t) && nx.x - w.r < w.z * 6) { out.push({ t: 'qty', v: v, u: nx.t.toUpperCase(), x: w.x, r: nx.r }); i++; continue; }
    out.push({ t: 'num', v: v, nr: /^\$?</.test(t), x: w.x, r: w.r });
  }
  return out;
}

/* ══ 4. HEADER, ROOM SIZES, SUMMARY ═════════════════════════════════════════════════════════════ */
var LAB = /(?:^|\s)((?:Named )?Insured|Policyholder|Client|Property Address|Property|Loss Location|Loss Address|Home|Business|Cellular|Cell|Mobile|Primary Phone|Phone|Other|Fax|E-?mail|Claim Representative|Claim Rep\.?|Adjuster|Estimator|Contractor|Insurance Company|Carrier|Company|Position|Member Number|Claim Number|Claim No\.?|Claim #|Policy Number|Policy No\.?|Policy #|Type of Loss|Cause of Loss|Date Contacted|Date of Loss|Date Received|Date Inspected|Date Entered|Date Est\. Completed|Date Completed|Date Job Completed|Date Assigned|Price List|Estimate Number|Estimate|Deductible|Reference|Coverage|Depreciate Material|Depreciate Non-material|Depreciate Taxes|Depreciate O&P|Depreciate Removal|Labor Efficiency)\s*:/gi;
function fields(r){
  var out = [], m; LAB.lastIndex = 0; while ((m = LAB.exec(r.t))) out.push({ k: low(m[1]).replace(/\.$/, ''), at: m.index + (/^\s/.test(m[0]) ? 1 : 0), end: m.index + m[0].length });
  out.forEach(function(f, i){ f.v = s(r.t.slice(f.end, i + 1 < out.length ? out[i + 1].at : r.t.length)); f.x = f.v ? r.w[wordAt(r, r.t.indexOf(f.v, f.end))].x : r.w[wordAt(r, f.at)].r + 4; }); return out;
}
var INSURER = /insur|mutual|assurance|casualty|indemnity|underwriters|state farm|allstate|usaa|farm bureau|nationwide|progressive|travelers|farmers|\berie\b|chubb|american family|auto.?owners|safeco|hartford|geico|amica|westfield|shelter|metlife|kemper|homesite|foremost|liberty/i;
function readHeader(rows, H){
  var party = '', prop = null, first = -1, inCov = false;
  function set(n, x){ if (s(x) && !H[n]) H[n] = s(x); }
  rows.forEach(function(r, i){
    var F = fields(r); if (F.length && first < 0 && F.some(function(f){ return /insured|property|claim|policyholder|estimate/.test(f.k); })) first = i;
    if (prop && prop.n < 3 && !/\b\d{5}(-\d{4})?\b/.test(H.lossAddress || '')) {   /* the second (city) line of the address, under the first */
      var part = s(r.t.slice(0, F.length ? F[0].at : r.t.length));
      if (part && Math.abs(r.w[0].x - prop.x) < 14) { H.lossAddress = s(H.lossAddress + (H.lossAddress ? ', ' : '') + part); prop.n++; } else if (r.p !== prop.p || r.y - prop.y > 60) prop = null;
    }
    F.forEach(function(f){
      var k = f.k, v = f.v;
      if (/insured|policyholder|^client$/.test(k)) { party = 'insured'; set('insured', v); }
      else if (/^(property|loss location|loss address|property address)$/.test(k)) { party = 'insured'; if (!H.lossAddress) { H.lossAddress = v; prop = { x: f.x, y: r.y, p: r.p, n: 0 }; } }
      else if (/claim rep|adjuster/.test(k)) { party = 'adjuster'; set('adjusterName', v); } else if (k === 'estimator') { party = 'estimator'; set('estimator', v); }
      else if (k === 'contractor') { party = 'contractor'; set('contractor', v); } else if (/insurance company|carrier/.test(k)) set('carrier', v);
      else if (k === 'company') { if (party === 'adjuster') set('adjusterCompany', v); else if (party === 'estimator') set('estimatorCompany', v); }
      else if (/^(home|business|cellular|cell|mobile|phone|primary phone|other)$/.test(k)) { if (/\d{3}.*\d{4}/.test(v)) set((party || 'insured') + 'Phone', v); }
      else if (/^e-?mail$/.test(k)) { if (/@/.test(v)) set((party || 'insured') + 'Email', v.split(/\s/)[0]); }
      else if (/claim (number|no|#)/.test(k)) set('claimNumber', v); else if (/policy (number|no|#)/.test(k)) set('policyNumber', v);
      else if (/type of loss|cause of loss/.test(k)) set('typeOfLoss', v); else if (k === 'date of loss') set('dateOfLoss', ymd(v)); else if (k === 'date inspected') set('dateInspected', ymd(v)); else if (/date (est\. )?completed/.test(k)) set('dateCompleted', ymd(v));
      else if (k === 'price list') set('priceList', v.split(/\s/)[0]); else if (/^estimate( number)?$/.test(k)) set('estimateName', v); else if (k === 'deductible') { if (H.deductible == null && numOf(v.split(/\s/)[0]) != null) H.deductible = numOf(v.split(/\s/)[0]); }
    });
    /* the coverage box: "Coverage  Deductible  Policy Limit" and its rows */
    if (/^Coverage\s+Deductible\s+Policy Limit/i.test(r.t)) inCov = true; else if (inCov) { var m = /^(.+?)\s+\$?([\d,]+\.\d\d)\s+\$?([\d,]+\.\d\d)$/.exec(r.t); if (!m) inCov = false; else if (H.deductible == null && numOf(m[2])) H.deductible = numOf(m[2]); }
  });
  var lh = first > 0 ? rows.slice(0, first).filter(function(r){ return /[A-Za-z]{3}/.test(r.t) && !/^page|^\(?\d{3}\)?[ -]/i.test(r.t) && !/\b[A-Z]{2}\s+\d{5}\b/.test(r.t) && !/^\d+\s/.test(r.t); }) : [];
  if (lh.length && !H.company) H.company = s(lh.sort(function(a, b){ return b.z - a.z || a.y - b.y; })[0].t);
  if (!H.company && H.estimatorCompany) H.company = H.estimatorCompany;
  if (!H.carrier) { var c = [H.company, H.adjusterCompany].filter(function(x){ return x && INSURER.test(x); })[0]; if (c) H.carrier = c; }
  if (H.lossAddress) H.lossAddress = H.lossAddress.replace(/\s+,/g, ',').replace(/,\s*,/g, ',');
}
var DIM = "\\d+(?:\\.\\d+)?\\s*'\\s*(?:\\d+(?:\\s+\\d+\\/\\d+)?(?:\\.\\d+)?\\s*\")?|\\d+(?:\\s+\\d+\\/\\d+)?\\s*\"";
var MEAS = [[/([\d,.]+)\s*SF Walls & Ceiling/i, 'wallCeilingSF'], [/([\d,.]+)\s*SF Walls(?! &)/i, 'wallSF'], [/([\d,.]+)\s*SF Ceiling/i, 'ceilingSF'], [/([\d,.]+)\s*SF (?:Floor|Flr)(?!ing| ?Perim)/i, 'floorSF'], [/([\d,.]+)\s*SY Flooring/i, 'flooringSY'], [/([\d,.]+)\s*LF (?:Floor|Flr)\.? Perim/i, 'floorPerimLF'], [/([\d,.]+)\s*LF Ceil(?:ing)?\.? Perim/i, 'ceilPerimLF'], [/([\d,.]+)\s*SF (?:Long|Short) Wall/i, ''],
  [/([\d,.]+)\s*Surface Area/i, 'roofSF'], [/([\d,.]+)\s*Number of Squares/i, 'roofSQ'], [/([\d,.]+)\s*Total Perimeter Length/i, 'roofPerimLF'], [/([\d,.]+)\s*Total Ridge Length/i, 'ridgeLF'], [/([\d,.]+)\s*Total Hip Length/i, 'hipLF']];
var OPENING = new RegExp('(Missing Wall(?:\\s*-\\s*Goes to (?:neither )?(?:Floor|Ceiling)(?:\\/Ceiling)?)?|Door|Window)\\s*:?\\s*(?:(\\d+)\\s*-?\\s+)?(' + DIM + ')\\s*[xX]\\s*(' + DIM + ')(?:\\s*Opens into\\s*:?\\s*(.+))?', 'i');
var LWH = new RegExp('L\\s*x\\s*W\\s*x\\s*H\\s*:?\\s*(' + DIM + ')\\s*x\\s*(' + DIM + ')\\s*x\\s*(' + DIM + ')', 'i'), HGT = new RegExp('Height\\s*:\\s*(' + DIM + '|[A-Za-z]+)', 'i'), DIM_ONLY = new RegExp('^((' + DIM + ')\\s*)+$');
function measure(r, R){
  var hit = false, m;
  MEAS.forEach(function(x){ if ((m = x[0].exec(r.t))) { hit = true; if (x[1] && R[x[1]] == null && numOf(m[1]) != null) R[x[1]] = numOf(m[1]); } });
  if ((m = LWH.exec(r.t))) { hit = true; R.length = feet(m[1]); R.width = feet(m[2]); if (R.height == null) R.height = feet(m[3]); }
  if ((m = HGT.exec(r.t))) { hit = true; if (feet(m[1])) { if (R.height == null) R.height = feet(m[1]); } else R.heightNote = m[1]; }
  if ((m = OPENING.exec(r.t))) { hit = true; (R.openings = R.openings || []).push({ kind: /^door/i.test(m[1]) ? 'Door' : /^win/i.test(m[1]) ? 'Window' : 'Missing Wall', w: feet(m[3]), h: feet(m[4]), n: m[2] ? +m[2] : 1, into: s(m[5]) }); }
  return hit;
}
/* the summary: one block per coverage. Every printed amount is kept; a label we do not know goes to `other` */
var SUM = [[/^line item totals?\b/i, 'lineItems'], [/^total (sales |cleaning |material )*tax(es)?\b/i, 'tax'], [/^sub-?total\b/i, 'subtotal'], [/^(contractors? |general contractor )?(overhead (and|&) profit|o&p)\b/i, 'op'], [/^(contractors? |general contractor )?overhead\b/i, 'overhead'], [/^(contractors? |general contractor )?profit\b/i, 'profit'], [/^(replacement cost value|total replacement cost( value)?|rcv|replacement cost)\b/i, 'rcv'],
  [/^less.*non.?-?recoverable.*dep/i, 'nonRecDep'], [/^less.*recoverable.*dep/i, 'recDep'], [/^less.*dep/i, 'dep'], [/^(total )?(actual cash value|acv)\b/i, 'acv'], [/^less.*deductible/i, 'deductible'], [/^less.*prior pay/i, 'prior'], [/^less.*limit/i, 'overLimit'], [/^total recoverable dep/i, 'recDepBack'], [/^total (non-?recoverable|depreciation)/i, 'skip'],
  [/^net (claim|estimate|actual cash value).*(if|recovered)/i, 'netRecovered'], [/^(net claim|net actual cash value( payment)?|net estimate|net payment|net)\b/i, 'net'], [/^(grand )?total\b/i, 'grand'], [/\btax(es)?\b/i, 'tax']];
function sumLine(r){
  var W = r.w, k = W.length - 1, l = W[k]; if (W.length < 2 || !/\d\.\d\d[)>]?$/.test(l.t)) return null; var v = numOf(l.t); if (v == null) return null;
  while (k > 0 && /^\$$|^[($<-]*[\d,]*\.\d+[)>]*$|^@$|^x$|%$/.test(W[k - 1].t)) k--; var lab = s(W.slice(0, k).map(function(w){ return w.t; }).join(' ')); if (!/[A-Za-z]{2}/.test(lab)) return null;
  for (var i = 0; i < SUM.length; i++) if (SUM[i][0].test(lab)) return { k: SUM[i][1], v: v, label: lab }; return { k: 'other', v: v, label: lab };
}

/* ══ 5. ROWS → THE ESTIMATE ═════════════════════════════════════════════════════════════════════ */
function actOf(d){ var m = /^(R&R|Remove and replace|Remove & Replace|Detach & Reset|Detach and reset|D&R|Remove|Replace|Install|Reset|Tear off|Tear out|Clean)\b/i.exec(d); if (!m) return ''; var t = low(m[1]); return /r&r|remove (and|&) rep/.test(t) ? 'R&R' : /detach|d&r/.test(t) ? 'Detach & reset' : /tear|^remove/.test(t) ? 'Remove' : t === 'replace' ? 'Replace' : t === 'install' ? 'Install' : t === 'reset' ? 'Reset' : 'Clean'; }
var ITEM_RX = /^(\*?\s*)(\d{1,4}[a-z]?)\.(?=\s|$|[A-Za-z*])/;
/* which columns this file prints: one name per layout, so a person looks at a new one once */
function seenLay(R, ks){ var k = ks.sort().join('.'), l = R.layout.split('|'); if (l.indexOf(k) < 0) R.layout = [l[0]].concat(l.slice(1).concat(k).sort()).join('|'); }
function blankR(source, meta, pages){ return { ok: false, kind: 'other', message: '', source: source, layout: source, reader: VERSION, fileName: s(meta && meta.name), pages: pages || 0, header: {}, rooms: [], lines: [], totals: {}, coverages: [], checks: [], verified: false, warnings: [] }; }
function words(W){ return W.map(function(w){ return w.t; }).join(' '); }
function looksHead(r){ return r.t.length < 90 && /[A-Za-z]{2}/.test(r.t) && !/\d\.\d\d(\s|$)/.test(r.t) && !/[.;,]$/.test(r.t) && !measure(r, {}) && !/^(note|includes?|totals?\b|page|\()/i.test(r.t) && !DIM_ONLY.test(r.t) && !fields(r).length; }
function fromPages(pages, meta){
  var R = blankR('pdf', meta, pages.length);
  var body = bodySize(pages), raw = pages.map(function(p, i){ return rowsOf(noPlan(p, body), i + 1); }), chars = raw.map(function(rs){ return rs.reduce(function(t, r){ return t + r.t.replace(/\s/g, '').length; }, 0); });
  var all = raw.map(function(rs){ return rs.map(function(r){ return r.t; }).join('\n'); }).join('\n'), blank = []; chars.forEach(function(c, i){ if (c < 25) blank.push(i + 1); });
  if (!pages.length || blank.length === pages.length || chars.reduce(function(a, b){ return a + b; }, 0) < 60) { R.kind = 'scan'; R.message = 'This PDF is a scan (a picture of the pages), so there are no words in it to read. In Xactimate use Documents → Reports → Export PDF File and add that file, or ask the adjuster for the original PDF.'; return R; }
  var H = R.header, rows = [].concat.apply([], dropFurniture(raw));
  rows.forEach(function(r){ if (/\bHeight\s*:|\bSubroom\s*:/i.test(r.t)) { var n = 0; while (n < r.w.length - 1 && /^[\d\/.]*['"]+$|^\d+(\/\d+)?$/.test(r.w[n].t)) n++; if (n && /['"]$/.test(r.w[n - 1].t)) { r.w = r.w.slice(n); r.x = r.w[0].x; join(r); } } });   /* a wall length of the plan, in the size of the text, in front of the heading */
  readHeader(rows, H);
  var cols = null, inTable = false, item = null, pre = [], room = null, sumBlk = null, recap = '', levelFrom = 0, afterTotals = true, roomsBy = {}, printed = {}, lineTot = null, contd = false;
  function textRoom(name){ return s(name).replace(/^CONTINUED\s*-\s*/i, '').replace(/\s*(?:Ceiling )?Height\s*:.*$/i, '').replace(/\s*L\s*x\s*W\s*x\s*H.*$/i, '').replace(/^(Room|Area)\s*:\s*/i, ''); }
  function headName(r){   /* "8' 9"  Main Bathroom   Height: 8'": the sketch's sizes stand in the same row in small print */
    var k = -1; r.w.forEach(function(w, i){ if (k < 0 && /^Height:?/i.test(w.t)) k = i; }); if (k < 1) return textRoom(r.t);
    var z = r.w[k].z, a = r.w.slice(0, k).filter(function(w){ return Math.abs(w.z - z) < 0.7; }); while (a.length && !/[A-Za-z]{2}/.test(a[0].t) && /['"]$/.test(a[0].t)) a.shift(); return textRoom(words(a)) || textRoom(r.t);
  }
  function newRoom(name, p){ var k = low(name), r = roomsBy[k]; if (r && !r.closed) return r; if (r) { var q = 2; while (roomsBy[k + ' #' + q]) q++; r = null; if (name) k = k + ' #' + q; } r = { name: s(name), page: p }; roomsBy[k] = r; r.key = k; R.rooms.push(r); return r; }
  function flushNotes(list){ if (item) list.forEach(function(r){ if (!measure(r, {})) item.notes.push(r); }); }
  /* the rows between the last line and a new table heading: which one names the room? */
  function openSection(){
    var buf = pre, hi = -1, i, q; pre = [];
    for (i = buf.length - 1; i >= 0; i--) if (/\bHeight\s*:/i.test(buf[i].t) && headName(buf[i]) && !/^Subroom/i.test(buf[i].t)) { hi = i; break; }
    if (hi < 0) for (i = buf.length - 1; i >= 0 && hi < 0; i--) if (/L\s*x\s*W\s*x\s*H/i.test(buf[i].t) && !/^Subroom/i.test(buf[i].t)) { if (textRoom(buf[i].t)) hi = i; else for (q = i - 1; q >= 0 && hi < 0; q--) if (looksHead(buf[q])) hi = q; }
    if (hi < 0) { var meas = -1; for (i = 0; i < buf.length && meas < 0; i++) if (measure(buf[i], {})) meas = i; for (i = meas - 1; i >= 0 && hi < 0; i--) if (looksHead(buf[i])) hi = i; }
    if (hi < 0) for (i = buf.length - 1; i >= 0 && hi < 0; i--) if (looksHead(buf[i]) && (afterTotals || !item || buf[i].b || buf[i].z > (item.z || 0) + 0.6)) hi = i;
    if (hi < 0) { flushNotes(buf); return; }
    flushNotes(buf.slice(0, hi)); item = null;
    var nm = headName(buf[hi]), tgt; room = newRoom(nm, buf[hi].p); tgt = room; room.above = buf.slice(Math.max(0, hi - 3), hi).filter(looksHead).map(function(r){ return r.t; });
    buf.slice(hi).forEach(function(r){ var sm = /^Subroom\s*:?\s*(.+)/i.exec(r.t); if (sm) { tgt = { name: textRoom(sm[1]), parent: nm, page: r.p }; R.rooms.push(tgt); } measure(r, tgt); });
  }
  function putDesc(it, W){ if (!W.length) return; it.desc = s(it.desc + ' ' + words(W)); it.dr = W[W.length - 1].r; if (it.dx == null) it.dx = W[0].x; }
  function numbers(it, W, i, r){
    var vals = valuesFrom(W, i); if (!vals || !vals.length) return false; var v = place(vals, cols.filter(function(c){ return !/^(desc|cat|sel|act|calc|cov)$/.test(c.k); })).v, n = function(k){ return v[k] && typeof v[k].v === 'number' ? v[k].v : null; };
    if (!v.qty) return false; it.qty = v.qty.v; if (v.qty.u) it.unit = v.qty.u; ['remove', 'replace', 'reset', 'tax', 'op', 'overhead', 'profit', 'rcv', 'acv'].forEach(function(k){ if (n(k) != null) it[k] = n(k); });
    if (n('unitPrice') != null) it.unitPrice = n('unitPrice'); else if (it.remove != null || it.replace != null || it.reset != null) it.unitPrice = r2((it.remove || 0) + (it.replace || 0) + (it.reset || 0));
    if (it.op == null && (it.overhead != null || it.profit != null)) it.op = r2((it.overhead || 0) + (it.profit || 0));
    if (n('dep') != null) { it.dep = Math.abs(n('dep')); it.recoverable = !v.dep.nr; } if (v.agelife && v.agelife.t === 'age') { it.age = v.agelife.age; if (v.agelife.life != null) it.life = v.agelife.life; } if (n('depPct') != null) it.depPct = n('depPct'); if (v.cond && v.cond.t === 'txt') it.cond = v.cond.v;
    if (it.rcv == null && cols.has.rcv && it.unitPrice != null) { it.rcv = r2(it.qty * it.unitPrice + (it.tax || 0) + (it.op || 0)); it.worked = true; }   /* the file prints no total for this line: worked out, and it must fit the room total */
    it.got = true; it.page = r.p; it.qx = W[i].x; return true;
  }
  /* where do the printed values start in this row? the quantity that sits under the QTY heading, with only values after it */
  function valueStart(W, i0){
    var qc = cols.has.qty, best = -1, bd = 1e9;
    for (var i = i0; i < W.length; i++) { var a = QTYU_RX.test(W[i].t) ? 1 : numOf(W[i].t) != null && /\.\d/.test(W[i].t) && W[i + 1] && UNIT_RX.test(W[i + 1].t) ? 2 : 0; if (!a || !valuesFrom(W, i)) continue; var r = W[i + a - 1].r, d = Math.min(Math.abs(r - qc.r), Math.abs((W[i].x + r) / 2 - (qc.x + qc.r) / 2)); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  function totalsRow(r, label){
    var m = /^((?:Grand )?(?:Line Item )?(?:Area |Room |Sub)?(?:Sub)?Totals?)\s*:?\s*(.*)$/i.exec(r.t); if (!m || !cols) return null; var i = r.w.length; while (i > 0 && valuesFrom(r.w, i - 1)) i--; var vals = valuesFrom(r.w, i) || [], o = {};
    var P = place(vals, cols.filter(function(c){ return /^(tax|op|overhead|profit|rcv|dep|acv)$/.test(c.k); })); Object.keys(P.v).forEach(function(k){ if (P.v[k].v != null) o[k] = k === 'dep' ? Math.abs(P.v[k].v) : P.v[k].v; });
    return { name: s(words(r.w.slice(0, i)).replace(/^[^:]*:\s*/, '')), v: o, single: /^Total$/i.test(m[1]), page: r.p };
  }
  for (var ri = 0; ri < rows.length; ri++) {
    var r = rows[ri], W = r.w, m, hd = headRow(r);
    if (hd) {   /* a table heading (one or two rows) */
      var nx = rows[ri + 1], h2 = nx && nx.p === r.p && nx.y - r.y < r.z * 2.4 ? headRow(nx) : null;
      if (h2) { ri++; cols = hd.concat(h2.filter(function(c){ return !hd.some(function(d){ return d.k === c.k; }); })); } else cols = hd.slice();
      cols.sort(function(a, b){ return a.x - b.x; }); cols.has = {}; cols.forEach(function(c){ cols.has[c.k] = c; }); if (!cols.has.qty) { cols = null; continue; } seenLay(R, Object.keys(cols.has));
      if (contd) { flushNotes(pre); pre = []; } else openSection(); contd = false; inTable = true; afterTotals = false; recap = ''; sumBlk = null; continue;
    }
    if ((m = /^CONTINUED\s*-\s*(.+)$/i.exec(r.t))) { contd = true; var cn = textRoom(m[1]); if (!room || room.closed || low(room.name) !== low(cn)) { flushNotes(pre); pre = []; room = newRoom(cn, r.p); item = null; } continue; }
    if ((m = /^Summary(?: for)?\b\s*:?\s*(.*)$/i.exec(r.t)) && !/\d\.\d\d/.test(r.t)) { flushNotes(pre); pre = []; inTable = false; item = null; sumBlk = { name: s(m[1]) || 'Estimate', page: r.p, t: {}, other: [], n: 0 }; R.coverages.push(sumBlk); recap = ''; continue; }
    if ((m = /^(Recap (?:of|by)\b.*|Grand Total Areas\s*:?.*|Photo Sheet.*|Statement of Loss.*)$/i.exec(r.t))) { flushNotes(pre); pre = []; inTable = false; item = null; sumBlk = null; recap = m[1]; continue; }
    if (/^(Grand )?Line Item (Sub)?totals?\b/i.test(r.t) && !sumBlk) {
      var lt = /:/.test(r.t) || W.length > 5 ? totalsRow(r) : null; if (lt && lt.v.rcv != null) { lineTot = { v: lt.v, page: r.p }; flushNotes(pre); pre = []; item = null; inTable = false; continue; }
      flushNotes(pre); pre = []; item = null; sumBlk = { name: 'Estimate', page: r.p, t: {}, other: [], n: 0 }; R.coverages.push(sumBlk); inTable = false; recap = '';
    }
    /* some files print the summary first: the heading of a room with its height or sizes ends it (or a recap) */
    if ((sumBlk || recap) && !/\$|\d\.\d\d(\s|$)/.test(r.t) && (HGT.test(r.t) && headName(r) || LWH.test(r.t))) { sumBlk = null; recap = ''; inTable = false; item = null; pre = []; }
    if (sumBlk) {
      var sl = sumLine(r), T = sumBlk.t; if (!sl) continue;
      sumBlk.n++; if (/^(dep|recDep|nonRecDep|deductible|prior|overLimit)$/.test(sl.k)) sl.v = Math.abs(sl.v);
      if (sl.k === 'tax') { if (T.rcv == null) T.tax = r2((T.tax || 0) + sl.v); } else if (sl.k === 'other') { if (T.rcv == null) sumBlk.other.push({ label: sl.label, v: sl.v, page: r.p }); } else if (sl.k !== 'skip' && T[sl.k] == null) T[sl.k] = sl.v; continue;
    }
    if (recap) { if (/by room/i.test(recap) && (m = /^(Total|Subtotal of Areas)\s+\$?([\d,]+\.\d\d)/i.exec(r.t))) printed[/^Total/i.test(m[1]) ? 'recapTotal' : 'recapAreas'] = { v: numOf(m[2]), page: r.p }; continue; }
    /* totals of a room or a level */
    var tr = /^(Area |Room |Sub)?Totals?\s*:/i.test(r.t) ? totalsRow(r) : null;
    if (tr) {
      flushNotes(pre); pre = []; item = null; afterTotals = true; if (!Object.keys(tr.v).length) continue;
      if (room && !room.closed && (low(tr.name) === low(room.name) || !tr.single)) { if (tr.name && low(tr.name) !== low(room.name)) { room.above = (room.above || []).concat([room.name]); room.name = tr.name; delete roomsBy[room.key]; room.key = low(tr.name); roomsBy[room.key] = room; } room.printed = tr.v; room.totPage = r.p; room.closed = true; }
      else { R.rooms.slice(levelFrom).forEach(function(x){ if (!x.level) x.level = tr.name; }); levelFrom = R.rooms.length; }
      continue;
    }
    if (!inTable) { pre.push(r); if (pre.length > 60) pre.shift(); continue; }
    /* a line */
    m = ITEM_RX.exec(r.t);
    if (m && (!item || (Math.abs(W[0].x - item.x0) < 14 && (item.got || W[0].x <= item.x0 + 6)))) {
      flushNotes(pre); pre = []; item = { line: m[2], room: '', desc: '', notes: [], page: r.p, x0: W[0].x, z: r.z }; R.lines.push(item);
      if (!room) room = newRoom('General', r.p); item.rm = room;
      var i0 = 0, dot = W[0].t.indexOf('.') + 1; if (/^\*$/.test(W[0].t)) i0 = 2; else if (dot && dot < W[0].t.length) W = [Object.assign({}, W[0], { t: W[0].t.slice(dot), x: W[0].x + (W[0].r - W[0].x) * dot / W[0].t.length })].concat(W.slice(1)); else i0 = 1;
      if (cols.has.cat && cols.has.sel) {   /* CAT SEL ACT DESCRIPTION: the codes are the words under their own headings */
        var C = cols.has, dx = C.desc ? C.desc.x : 1e9, bits = { cat: [], sel: [], act: [] }, rest = [];
        W.slice(i0).forEach(function(w){ if (w.x >= dx - 4) { rest.push(w); return; } var k = ['cat', 'sel', 'act'].filter(function(k){ return C[k]; }).sort(function(a, b){ return Math.abs(C[a].x - w.x) - Math.abs(C[b].x - w.x); })[0]; bits[k].push(w.t); });
        item.cat = bits.cat.join(' ').toUpperCase(); item.sel = bits.sel.join(' ').toUpperCase(); if (bits.act.length) item.act = ({ '+': 'Replace', '-': 'Remove', '&': 'R&R', R: 'Detach & reset', M: 'Material only', I: 'Install' })[bits.act[0]] || bits.act.join(' '); W = rest; i0 = 0;
      }
      var q1 = valueStart(W, i0); if (q1 >= i0 && numbers(item, W, q1, r)) putDesc(item, W.slice(i0, q1)); else putDesc(item, W.slice(i0));
      continue;
    }
    if (item && !item.got) {   /* the values on their own row under the words (carrier layout, or CALC QTY …) */
      var q2 = valueStart(W, 0);
      if (q2 >= 0 && numbers(item, W, q2, r)) { if (q2) { if (cols.has.calc) item.calc = words(W.slice(0, q2)); else putDesc(item, W.slice(0, q2)); } item.own = true; continue; }
      if (/[A-Za-z0-9]/.test(r.t)) { putDesc(item, W); continue; }
    }
    pre.push(r);
  }
  flushNotes(pre);
  /* a long description goes on to the next row, under itself: that is so when the next row's first word would not have fitted in the column.
     The column is as wide as the widest description row of this file. Anything else under a line is its note. */
  var wide = 0; R.lines.forEach(function(l){ if (l.got && !l.own && l.dr != null) wide = Math.max(wide, l.dr); });
  R.lines.forEach(function(l){
    var N = l.notes || []; while (N.length && l.got && !l.own && Math.abs(N[0].x - l.dx) < 14 && Math.abs(N[0].z - l.z) < 0.4 && l.dr - l.dx > (l.qx - l.dx) * 0.45 && l.dr + (N[0].w[0].r - N[0].w[0].x) + l.z * 0.2 > wide && !/\d\.\d\d$/.test(N[0].t)) { var q = N.shift(); l.desc = s(l.desc + ' ' + q.t); l.dr = q.r; }
    l.notes = N.map(function(r){ return r.t; });
  });
  finish(R, { lineTot: lineTot, printed: printed, blank: blank, all: all });
  if (!R.ok && R.kind === 'other') { var sk = raw.map(isPlan).reduce(function(l, y, i){ return y ? l.concat(i + 1) : l; }, []); if (sk.length) { R.kind = 'sketch'; R.sketchPages = sk; R.message = 'Only the floor plan is in this PDF, no line items.'; } }
  return R;
}

/* ══ 6. IT MUST PROVE ITSELF ════════════════════════════════════════════════════════════════════ */
function add(lines, k){ var t = 0; lines.forEach(function(l){ t += l[k] || 0; }); return r2(t); }
var XCATS = 'ACC ACT APP APS AWN BID BSM BTF CAB CLN CNC CNT CON CPS CSF DMO DOR DRY ELE ELS ENC EQU EXC FCC FCR FCS FCT FCV FCW FEE FEN FIN FNC FNH FPL FPS FRM FRN GLS HMR HVC INM INS LAB LIT LND MAS MBL MBN MPR MSC MSD MSK MTL OBS ORI PLA PLM PNL PNT POL PRM RFG SCF SDG SFG SPE SPR STJ STL STR STU TBA TCR TIL TMB TMP TRE ULC USR VTC WDA WDP WDR WDS WDT WDV WDW WPR WTR XST'.split(' ');
var SKEYS = ['lineItems', 'tax', 'overhead', 'profit', 'op', 'rcv', 'dep', 'recDep', 'nonRecDep', 'acv', 'deductible', 'prior', 'net'];
function finish(R, X){
  var C = R.checks, T = R.totals, compared = 0, all = X.all || '';
  function chk(k, ok, text, page){ C.push({ k: k, ok: !!ok, text: text, page: page || 0 }); }
  R.rooms.forEach(function(r, i){ if (R.rooms.some(function(x, j){ return j < i && low(x.name) === low(r.name) && !r.parent && !x.parent; })) { var q = 2; while (R.rooms.some(function(x){ return x.name === r.name + ' (' + q + ')'; })) q++; r.name += ' (' + q + ')'; } });   /* two rooms with one name stay two rooms */
  R.lines = R.lines.filter(function(l){ return l.desc || l.rcv != null; });
  R.lines.forEach(function(l){
    l.desc = s(l.desc).replace(/\s{2,}/g, ' ');
    if (!l.cat) { var c = /^([A-Z]{3})\s+([A-Z0-9][A-Z0-9+\-\/<>.&]{0,8})\s+(?=[A-Z]|R&R)/.exec(l.desc); if (c && XCATS.indexOf(c[1]) >= 0) { l.cat = c[1]; l.sel = c[2]; l.desc = s(l.desc.slice(c[0].length)); } }
    if (!l.act) l.act = actOf(l.desc); if (!l.act) delete l.act; if (l.rm) { l.room = l.rm.name; if (l.rm.level) l.level = l.rm.level; }
    if (!l.notes || !l.notes.length) delete l.notes; else l.notes = l.notes.slice(0, 12);
    l.bad = !l.got; ['rm', 'got', 'own', 'x0', 'dx', 'dr', 'qx', 'z', 'shut'].forEach(function(k){ delete l[k]; });
  });
  if (!X.keepRooms) R.rooms = R.rooms.filter(function(r){ return r.parent || r.wallSF != null || r.floorSF != null || r.roofSF != null || r.length != null || R.lines.some(function(l){ return l.room === r.name; }); });
  R.rooms.forEach(function(r){ ['above', 'closed', 'key'].forEach(function(k){ delete r[k]; }); });
  /* the totals of the whole estimate: one summary, or the coverages added up (unless one of them already covers them all) */
  var cv = R.coverages.filter(function(c){ return c.t.rcv != null || c.t.lineItems != null || c.t.net != null || c.t.grand != null; });
  cv.forEach(function(c){
    var t = c.t; if (t.op == null && (t.overhead != null || t.profit != null)) t.op = r2((t.overhead || 0) + (t.profit || 0)); if (t.rcv == null && t.grand != null) t.rcv = t.grand; if (t.rcv == null && t.net != null && t.dep == null && t.recDep == null && t.deductible == null) t.rcv = t.net;
    if (t.rcv != null && c.other.length) t.other = r2(c.other.reduce(function(a, o){ return a + o.v; }, 0)); if (t.dep == null && (t.recDep != null || t.nonRecDep != null)) t.dep = r2((t.recDep || 0) + (t.nonRecDep || 0));
    if (t.recDep == null && t.recDepBack != null && t.dep != null && t.nonRecDep == null && t.recDepBack <= t.dep + 0.02) { t.recDep = t.recDepBack; t.nonRecDep = r2(t.dep - t.recDepBack); }   /* "Total Recoverable Depreciation" is printed under the net claim */
  });
  if (cv.length > 1 && cv.some(function(c){ return c.t.acv != null; })) cv.forEach(function(c){ if (c.t.acv == null && c.t.dep == null && c.t.rcv != null) c.t.acv = c.t.rcv; });   /* a coverage with no depreciation prints no ACV row */
  var whole = cv.length > 1 ? cv.filter(function(c){ var rest = cv.filter(function(x){ return x !== c; }).reduce(function(a, x){ return a + (x.t.rcv || 0); }, 0); return c.t.rcv != null && Math.abs(c.t.rcv - rest) < 0.02; })[0] : null, use = whole ? [whole] : cv;
  use.forEach(function(c){ SKEYS.concat(['other']).forEach(function(k){ if (c.t[k] != null) T[k] = r2((T[k] || 0) + c.t[k]); }); });
  R.coverages = cv.map(function(c){ var o = { name: c.name, page: c.page }; SKEYS.forEach(function(k){ if (c.t[k] != null) o[k] = c.t[k]; }); if (c.other.length) o.other = c.other; return o; });
  var fromLines = false; if (T.rcv == null && X.lineTot && X.lineTot.v.rcv != null) { fromLines = true; ['tax', 'op', 'rcv', 'dep', 'acv'].forEach(function(k){ if (X.lineTot.v[k] != null) T[k] = X.lineTot.v[k]; }); }
  var sumPage = use.length ? use[0].page : X.lineTot ? X.lineTot.page : 0, onP = function(p){ return p ? ' (page ' + p + ')' : ''; };
  /* the depreciation split: from the lines, only when their depreciation is the summary's */
  if (T.dep != null && T.nonRecDep == null) { var nr = add(R.lines.filter(function(l){ return l.recoverable === false; }), 'dep'); if (Math.abs(add(R.lines, 'dep') - T.dep) < 0.5) { T.nonRecDep = nr; if (T.recDep == null) T.recDep = r2(T.dep - nr); } }
  if (R.header.deductible == null && T.deductible != null) R.header.deductible = T.deductible;

  var n = R.lines.length, tol = 0.02 + n * 0.006;
  if (n) {
    var badL = 0, noVal = 0;
    R.lines.forEach(function(l){
      var at = 'line ' + (l.line || '?') + ' (' + l.desc.slice(0, 50) + (l.page ? ', page ' + l.page : '') + ')', isBad = l.bad && l.rcv == null || l.qty == null && l.rcv == null; delete l.bad;
      if (isBad) { noVal++; l.check = false; if (noVal <= 6) chk('line', false, 'The numbers of ' + at + ' could not be read.', l.page); return; }
      if (l.unitPrice != null && l.rcv != null && l.qty != null) {
        var ext = l.qty * l.unitPrice, want = ext + (l.tax || 0) + (l.op || 0), t = 0.021 + Math.abs(l.qty) * 0.0051 + Math.abs(l.unitPrice) * 0.0051;
        if (Math.abs(want - l.rcv) > t && Math.abs(ext - l.rcv) > t) { badL++; l.check = false; if (badL <= 6) chk('line', false, 'On ' + at + ' ' + l.qty + ' ' + (l.unit || '') + ' × ' + money(l.unitPrice) + (l.tax ? ' + tax ' + money(l.tax) : '') + (l.op ? ' + O&P ' + money(l.op) : '') + ' = ' + money(want) + ', but the file prints ' + money(l.rcv) + '.', l.page); }
      }
      if (l.dep != null && l.acv != null && l.rcv != null && Math.abs(l.rcv - l.dep - l.acv) > 0.02) { badL++; l.check = false; if (badL <= 6) chk('line', false, 'On ' + at + ' ' + money(l.rcv) + ' − depreciation ' + money(l.dep) + ' is not the printed ACV ' + money(l.acv) + '.', l.page); }
    });
    if (badL > 6) chk('line', false, (badL - 6) + ' more line' + (badL > 7 ? 's do' : ' does') + ' not add up.');
    if (!badL && !noVal) chk('lines', true, 'Every line adds up (' + n + ' line' + (n === 1 ? '' : 's') + ').');
    var rb = 0, rc = 0;
    R.rooms.forEach(function(r){ if (!r.printed || r.printed.rcv == null) return; var ls = R.lines.filter(function(l){ return l.room === r.name; }), t = add(ls, 'rcv'); rc++; if (Math.abs(t - r.printed.rcv) > 0.02 + ls.length * 0.006) { rb++; chk('room', false, r.name + ': its lines add up to ' + money(t) + ', the file prints ' + money(r.printed.rcv) + onP(r.totPage) + '.', r.totPage); } });
    if (rc) { compared++; if (!rb) chk('rooms', true, rc === 1 ? 'The room total matches its lines.' : 'All ' + rc + ' room totals match the lines.'); }
    var L = add(R.lines, 'rcv'), hasTax = R.lines.some(function(l){ return l.tax != null; }), hasOp = R.lines.some(function(l){ return l.op != null; }), near = function(a, b, t){ return Math.abs(a - b) <= (t || tol); };
    if (X.lineTot && X.lineTot.v.rcv != null) { compared++; var okL = near(L, X.lineTot.v.rcv); chk('lineTotals', okL, okL ? 'The lines add up to the printed line item total ' + money(X.lineTot.v.rcv) + '.' : 'The lines read here add up to ' + money(L) + '; the file prints line item totals of ' + money(X.lineTot.v.rcv) + onP(X.lineTot.page) + ', a difference of ' + money(Math.abs(L - X.lineTot.v.rcv)) + '.', X.lineTot.page); }
    if (T.rcv != null && !fromLines) {
      var plus = (T.tax || 0) + (T.op || 0) + (T.other || 0), ex = L + (hasTax ? 0 : T.tax || 0) + (hasOp ? 0 : T.op || 0) + (T.other || 0), ok1 = near(ex, T.rcv) || near(L, T.rcv);
      var bare = r2(R.lines.reduce(function(a, l){ return a + (l.qty != null && l.unitPrice != null ? r2(l.qty * l.unitPrice) : l.rcv || 0); }, 0));
      if (!ok1 && T.lineItems != null && (near(bare, T.lineItems, tol + n * 0.01) || near(L, T.lineItems))) ok1 = near(T.lineItems + plus, T.rcv);
      compared++; chk('summary', ok1, ok1 ? 'The lines add up to the summary: ' + money(T.rcv) + ' replacement cost.' : 'The lines read here come to ' + money(ex) + ' with tax and O&P; the summary says ' + money(T.rcv) + onP(sumPage) + ', a difference of ' + money(Math.abs(ex - T.rcv)) + '.', sumPage);
    }
    if (!compared) chk('nototal', false, R.lines.some(function(l){ return l.rcv != null; }) ? 'This file prints no totals to check against. The lines add up to ' + money(L) + '.' : 'This file has the lines and quantities but no prices, so there is no money to check.');
  } else if (T.rcv != null) chk('nolines', false, 'Only the summary was read; no line items were found.', sumPage);
  if (T.rcv != null && T.lineItems != null && !fromLines) { var a1 = T.lineItems + (T.tax || 0) + (T.op || 0) + (T.other || 0); if (Math.abs(a1 - T.rcv) > 0.05 && Math.abs(T.lineItems - T.rcv) > 0.05) chk('sum1', false, 'On the summary' + onP(sumPage) + ' line items ' + money(T.lineItems) + ' + tax ' + money(T.tax || 0) + ' + O&P ' + money(T.op || 0) + (T.other ? ' + other ' + money(T.other) : '') + ' = ' + money(a1) + ', not the printed ' + money(T.rcv) + '.', sumPage); }
  if (T.rcv != null && T.dep != null && T.acv != null && Math.abs(T.rcv - T.dep - T.acv) > 0.05) chk('sum2', false, 'On the summary' + onP(sumPage) + ' ' + money(T.rcv) + ' − depreciation ' + money(T.dep) + ' is not the printed ACV ' + money(T.acv) + '.', sumPage);
  if (T.acv != null && T.net != null && T.deductible != null && !use.some(function(c){ return c.t.overLimit != null; }) && Math.abs(T.acv - T.deductible - (T.prior || 0) - T.net) > 0.05) chk('sum3', false, 'On the summary' + onP(sumPage) + ' ACV ' + money(T.acv) + ' − deductible ' + money(T.deductible) + ' is not the printed net claim ' + money(T.net) + '.', sumPage);
  if (n && C.some(function(c){ return !c.ok && /^(summary|lineTotals|room)$/.test(c.k); })) { var nums = {}, mx = 0, miss = []; R.lines.forEach(function(l){ var q = parseInt(l.line, 10); nums[q] = 1; mx = Math.max(mx, q); }); for (var q = 1; q <= mx; q++) if (!nums[q]) miss.push(q); if (miss.length && miss.length < Math.max(3, mx / 3)) chk('missing', false, 'Line number' + (miss.length > 1 ? 's ' : ' ') + miss.slice(0, 8).join(', ') + (miss.length > 8 ? ' …' : '') + (miss.length > 1 ? ' are' : ' is') + ' not in the file.'); }
  if (X.blank && X.blank.length && n) { var bl = X.blank; R.warnings.push('Page' + (bl.length > 1 ? 's ' : ' ') + bl.slice(0, 8).join(', ') + (bl.length > 8 ? ' …' : '') + (bl.length > 1 ? ' are pictures' : ' is a picture') + ' (sketch, photos or a scan); nothing was read there.'); }
  R.warnings = C.filter(function(c){ return !c.ok; }).map(function(c){ return c.text; }).concat(R.warnings);
  R.verified = n > 0 && compared > 0 && C.every(function(c){ return c.ok; });
  R.ok = n > 0 || T.rcv != null || (!!X.keepRooms && R.rooms.length > 0);
  R.xactimate = /xactimate|price list|line item total|replacement cost value/i.test(all) || R.source === 'esx' || (R.source !== 'pdf' && n > 0);
  var isPhotos = /photo sheet|date taken\s*:|photo report|photos? (id|#|no)\s*:/i.test(all), isDry = /psychrometric|moisture (map|content|log|reading)|drying (log|report|chamber)|grains per pound|\bGPP\b/i.test(all);
  R.kind = R.ok ? 'estimate' : isDry ? 'drying' : isPhotos ? 'photos' : 'other';
  if (!R.ok) R.message = R.kind === 'photos' ? 'This is a photo report: there are no line items in it.' : R.kind === 'drying' ? 'This is a drying or moisture report: there are no line items in it.' : 'No Xactimate line items or totals were found in this file. Is it the estimate?';
  return R;
}

/* ══ 7. EXCEL / CSV ═════════════════════════════════════════════════════════════════════════════ */
function unzip(b, bud){
  bud = bud || { left: ALL }; var o = {}, eo = -1, d2 = function(i){ return b[i] | b[i + 1] << 8; }, d4 = function(i){ return (b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24) >>> 0; };
  for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (d4(i) === 0x06054b50) { eo = i; break; } if (eo < 0) return Promise.resolve(null);
  var n = d2(eo + 10), p = d4(eo + 16), jobs = [];
  function one(){
    var fl = d2(p + 8), me = d2(p + 10), cs = d4(p + 20), nl = d2(p + 28), xl = d2(p + 30), cl = d2(p + 32), lo = d4(p + 42), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl; if (d4(lo) !== 0x04034b50) return;
    var st = lo + 30 + d2(lo + 26) + d2(lo + 28), data = b.subarray(st, st + cs);
    if (fl & 1 || me === 99) o[name] = { locked: true }; else if (me === 0) o[name] = { d: data }; else if (me === 8) jobs.push(function(){ return inflate(data, true, bud).then(function(x){ o[name] = x ? { d: x } : { bad: true }; }); }); else o[name] = { bad: true };
  }
  for (var k = 0; k < n && p + 46 <= b.length && d4(p) === 0x02014b50; k++) one();
  return jobs.reduce(function(q, j){ return q.then(j); }, Promise.resolve()).then(function(){ return o; });   /* one after the other: never the whole file unpacked at once */
}
function unent(t){ return t.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, function(_, e){ return ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" })[e.toLowerCase()] || String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)); }); }
function decode(b){ return b[0] === 0xff && b[1] === 0xfe ? new TextDecoder('utf-16le').decode(b.subarray(2)) : b[0] === 0xfe && b[1] === 0xff ? new TextDecoder('utf-16be').decode(b.subarray(2)) : new TextDecoder('utf-8').decode(b).replace(/^\ufeff/, ''); }
function tTexts(x){ var t = ''; x.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '').replace(/<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g, function(_, y){ t += unent(y || ''); return ''; }); return t; }
function sheets(z){
  var ss = [], sx = z['xl/sharedStrings.xml']; if (sx && sx.d) decode(sx.d).replace(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g, function(_, b){ ss.push(tTexts(b || '')); return ''; });
  var no = function(a){ return parseInt(a.replace(/\D/g, ''), 10) || 0; };
  return Object.keys(z).filter(function(k){ return /^xl\/worksheets\/[^\/]+\.xml$/i.test(k) && z[k].d; }).sort(function(a, b){ return no(a) - no(b); }).map(function(k){
    var rows = []; decode(z[k].d).replace(/<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g, function(_, b){
      var row = [], auto = 0; (b || '').replace(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g, function(_, at, c){ var ref = /\br="([A-Z]+)\d+"/.exec(at), ci = auto; c = c || ''; if (ref) { ci = 0; for (var i = 0; i < ref[1].length; i++) ci = ci * 26 + ref[1].charCodeAt(i) - 64; ci--; } auto = ci + 1; var ty = (/\bt="(\w+)"/.exec(at) || [])[1], v = (/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c) || [])[1]; row[ci] = ty === 's' ? ss[+v] || '' : ty === 'inlineStr' ? tTexts(c) : v == null ? '' : unent(v); return ''; });
      for (var j = 0; j < row.length; j++) if (row[j] == null) row[j] = ''; rows.push(row); return ''; }); return rows; });
}
function csv(t){ var l1 = t.split(/\r?\n/)[0], sep = (l1.match(/\t/g) || []).length > 2 ? '\t' : (l1.match(/;/g) || []).length > 3 ? ';' : ',', rows = [], row = [], c = '', q = false; for (var i = 0; i < t.length; i++) { var h = t[i]; if (q) { if (h !== '"') c += h; else if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else if (h === '"') q = true; else if (h === sep) { row.push(c); c = ''; } else if (h === '\n' || h === '\r') { if (h === '\r' && t[i + 1] === '\n') i++; row.push(c); rows.push(row); row = []; c = ''; } else c += h; } if (c || row.length) { row.push(c); rows.push(row); } return rows; }
var XL = [[/^(#|line ?#?|line number|line num|item ?#|no\.?)$/, 'line'], [/^(group description|room|room name|area|location|group desc)$/, 'room'], [/^(group code|group)$/, 'group'], [/^(cat|category|cat\.)$/, 'cat'], [/^(sel|selector|sel\.)$/, 'sel'], [/^(act|activity|action)$/, 'act'], [/^(desc|description|item description|line item)$/, 'desc'], [/^(qty|quantity)$/, 'qty'], [/^(unit|uom|unit of measure|units)$/, 'unit'],
  [/^(unit cost|unit price|price)$/, 'unitPrice'], [/^remove$/, 'remove'], [/^replace$/, 'replace'], [/^reset$/, 'reset'], [/^(item amount|amount|extension|subtotal)$/, 'amount'], [/^(sales tax|tax|total tax)$/, 'tax'], [/^(o&p|o & p|overhead (and|&) profit|gco&p)$/, 'op'], [/^overhead$/, 'overhead'], [/^profit$/, 'profit'], [/^(rcv|total|replacement cost|replacement cost value)$/, 'rcv'],
  [/^(depreciation amount|deprec(iation)?\.?|dep\.?|dep amount)$/, 'dep'], [/^(recoverable|recoverable\?|is recoverable)$/, 'recov'], [/^depreciation type$/, 'dtype'], [/^(acv|actual cash value)$/, 'acv'], [/^age$/, 'age'], [/^life$/, 'life'], [/^(coverage|coverage name)$/, 'coverage'], [/^(note ?1?|notes?|f9 note)$/, 'note']];
function pseudo(cells, p, i){ var r = { t: '', w: [], p: p, y: i * 12, z: 9 }; cells.forEach(function(c, k){ c.split(/\s+/).forEach(function(w, q){ r.w.push({ t: w, x: k * 100 + q * 10, r: k * 100 + q * 10 + 8, z: 9 }); }); }); return join(r); }
function fromRows(sh, meta){
  var R = blankR(meta && meta.source || 'xlsx', meta, 0), blk = null, rooms = {}, lineTot = null, txt = '';
  sh.forEach(function(rows, si){
    var map = null, room = '';
    rows.forEach(function(row, i){
      var cells = row.map(function(c){ return s(c); }), full = cells.filter(Boolean), hit = {}, n = 0; if (!full.length) return; txt += full.join(' ') + '\n';
      cells.forEach(function(c, j){ var t = low(c).replace(/\s+/g, ' '); for (var k = 0; k < XL.length; k++) if (XL[k][0].test(t)) { if (hit[XL[k][1]] == null) { hit[XL[k][1]] = j; n++; } break; } });
      if (n >= 3 && hit.desc != null && (hit.qty != null || hit.rcv != null)) { map = hit; seenLay(R, Object.keys(hit)); return; }
      var g = function(k){ return map && map[k] != null ? cells[map[k]] || '' : ''; }, gn = function(k){ var v = g(k); return v === '' ? null : /e[-+]?\d+$/i.test(v) && isFinite(+v) ? +v : numOf(v); };
      if (map && g('desc') && (gn('qty') != null || gn('rcv') != null) && !/^(sub|line item )?totals?\b|^grand total/i.test(g('desc')) && !(!g('unit') && SUM.some(function(z){ return z[1] !== 'tax' && z[0].test(g('desc')); })) && !(!g('unit') && map.unit != null && /\btax\b/i.test(g('desc')))) {
        var rm = g('room') || g('group') || room || 'General', l = { line: g('line') || String(R.lines.length + 1), room: rm, desc: g('desc'), page: 0, row: i + 1, got: true, notes: g('note') ? [g('note')] : [] };
        if (g('cat')) l.cat = g('cat').toUpperCase(); if (g('sel')) l.sel = g('sel').toUpperCase(); if (g('act')) l.act = ({ '+': 'Replace', '-': 'Remove', '&': 'R&R' })[g('act')] || g('act'); if (g('coverage')) l.coverage = g('coverage'); if (g('unit')) l.unit = g('unit').toUpperCase();
        ['qty', 'unitPrice', 'remove', 'replace', 'reset', 'tax', 'op', 'overhead', 'profit', 'rcv', 'acv', 'age', 'life'].forEach(function(k){ var v = gn(k); if (v != null) l[k] = /^(qty|unitPrice)$/.test(k) ? r4(v) : /age|life/.test(k) ? v : r2(v); });
        if (l.unitPrice == null && (l.remove != null || l.replace != null || l.reset != null)) l.unitPrice = r2((l.remove || 0) + (l.replace || 0) + (l.reset || 0)); if (l.op == null && (l.overhead != null || l.profit != null)) l.op = r2((l.overhead || 0) + (l.profit || 0));
        var am = gn('amount'), dp = gn('dep'); if (l.rcv == null && am != null) l.rcv = r2(am); if (dp != null) { l.dep = Math.abs(r2(dp)); l.recoverable = !(/^(no|n|false|0)$/i.test(g('recov')) || /non.?rec/i.test(g('dtype') + g('recov'))); }
        R.lines.push(l); if (!rooms[low(rm)]) { rooms[low(rm)] = 1; R.rooms.push({ name: rm, page: 0 }); } return;
      }
      if (map && full.length === 1 && map.room == null && full[0].length < 60 && /[A-Za-z]/.test(full[0]) && !/total/i.test(full[0])) { room = full[0]; return; }
      /* label | value rows: the claim's facts and the summary */
      if (full.length >= 2 && !/:$/.test(full[0]) && fields(pseudo([full[0] + ':', full[1]], si + 1, i)).length) readHeader([pseudo([full[0] + ':'].concat(full.slice(1)), si + 1, i)], R.header); else { var r = pseudo(full, si + 1, i); if (fields(r).length) readHeader([r], R.header); }
      var nv = numOf(full[full.length - 1]); if (full.length < 2 || nv == null || !/[A-Za-z]/.test(full[0])) return;
      var sl = sumLine(pseudo([full[0], (nv < 0 ? '-' : '') + Math.abs(nv).toFixed(2)], si + 1, i)); if (!sl || sl.k === 'other') return;
      if (sl.k === 'grand') { if (map) lineTot = { v: { rcv: sl.v }, page: 0 }; return; }
      if (!blk) { blk = { name: 'Estimate', page: 0, t: {}, other: [] }; R.coverages.push(blk); } if (sl.k === 'tax') blk.t.tax = r2((blk.t.tax || 0) + sl.v); else if (sl.k !== 'skip' && blk.t[sl.k] == null) blk.t[sl.k] = /^(dep|recDep|nonRecDep|deductible|prior)$/.test(sl.k) ? Math.abs(sl.v) : sl.v;
    });
  });
  delete R.header.company; return finish(R, { lineTot: lineTot, all: txt });
}

/* ══ 8. ESX (only when its parts are plain XML) ═════════════════════════════════════════════════ */
function xmlTree(t){
  var root = { tag: '', a: {}, k: [], x: '' }, st = [root], m, re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][\s\S]*?>|<\/\s*([^\s>]+)\s*>|<\s*([^\s\/>]+)((?:[^>"'\/]|"[^"]*"|'[^']*'|\/(?!>))*)(\/?)>|([^<]+)/g;
  while ((m = re.exec(t))) {
    var top = st[st.length - 1]; if (m[1] != null) top.x += m[1]; else if (m[2]) { for (var i = st.length - 1; i > 0; i--) if (st[i].tag === m[2]) { st.length = i; break; } }
    else if (m[3]) { var e = { tag: m[3], a: {}, k: [], x: '', up: top }; attrs(e, m[4]); top.k.push(e); if (!m[5]) st.push(e); } else if (m[6]) top.x += unent(m[6]);
  }
  return root;
}
function attrs(e, t){ (t || '').replace(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, function(_, k, a, b){ e.a[k.toLowerCase()] = unent(a != null ? a : b); return ''; }); }
function pick(e, names){ for (var i = 0; i < names.length; i++) { var v = e.a[names[i].toLowerCase()]; if (s(v) !== '') return s(v); } var L = names.map(low), hit = e.k.filter(function(c){ return !c.k.length && L.indexOf(low(c.tag)) >= 0 && s(c.x); })[0]; return hit ? s(hit.x) : ''; }
function parts(b, depth, pre){ return unzip(b).then(function(z){ return Promise.all(Object.keys(z || {}).map(function(k){ var f = z[k]; if (f.d && depth < 2 && f.d[0] === 0x50 && f.d[1] === 0x4b && f.d[2] === 3) return parts(f.d, depth + 1, pre + k + '/'); return [{ name: pre + k, d: f.d, locked: f.locked }]; })).then(function(l){ return [].concat.apply([], l); }); }); }
var HK = { claimNumber: ['claimNumber', 'claimNum', 'claim_number', 'claimNo'], policyNumber: ['policyNumber', 'policyNum', 'policy_number', 'policyNo'], dateOfLoss: ['dateOfLoss', 'lossDate', 'date_of_loss', 'dol'], typeOfLoss: ['typeOfLoss', 'lossType', 'causeOfLoss', 'type_of_loss'], insured: ['insuredName', 'insured'], carrier: ['carrier', 'insuranceCompany', 'insCompany'], company: ['companyName'], priceList: ['priceList', 'priceListName'], estimateName: ['estimateName', 'projectName', 'estimate_name'], deductible: ['deductible', 'deductibleAmount'], lossAddress: ['lossAddress', 'propertyAddress'] };
var IK = [['qty', ['qty', 'quantity']], ['unitPrice', ['unitPrice', 'unit_price', 'price', 'unitCost']], ['remove', ['remove']], ['replace', ['replace']], ['tax', ['tax', 'salesTax', 'matTax']], ['op', ['op', 'ohp', 'oandp', 'overheadProfit']], ['overhead', ['overhead', 'oh']], ['profit', ['profit']], ['rcv', ['rcv', 'rcvTotal', 'total', 'replacementCost']], ['dep', ['dep', 'depreciation', 'depAmt', 'deprec']], ['acv', ['acv', 'acvTotal', 'actualCashValue']]];
var TK = [['rcv', ['rcv', 'rcvTotal', 'replacementCost', 'totalRcv']], ['acv', ['acv', 'acvTotal', 'totalAcv']], ['dep', ['dep', 'depreciation', 'totalDep']], ['recDep', ['recDep', 'recoverableDep', 'recoverableDepreciation']], ['tax', ['tax', 'salesTax']], ['overhead', ['overhead', 'oh']], ['profit', ['profit']], ['lineItems', ['lineItemTotal', 'lineItems', 'subtotal']], ['deductible', ['deductible']], ['net', ['net', 'netClaim']]];
function fromEsx(b, meta){
  return parts(b, 0, '').then(function(ps){
    var R = blankR('esx', meta, 0), best = null, hdr = {}, locked = ps.filter(function(p){ return p.locked; }).length, xml = 0;
    ps.forEach(function(p){
      if (!p.d || /\.(jpe?g|png|gif|bmp|tiff?)$/i.test(p.name)) return; var t = decode(p.d), L = [], RM = [], T = {}, seen = {}; if (!/^\s*(<\?xml|<[A-Za-z_])/.test(t.slice(0, 200))) return; xml++;
      (function walk(e){
        var tag = e.tag.toUpperCase(); Object.keys(HK).forEach(function(k){ if (hdr[k] == null || hdr[k] === '') { var v = pick(e, HK[k]); if (v) hdr[k] = k === 'dateOfLoss' ? ymd(v) : k === 'deductible' ? numOf(v) : v; } });
        if (/^(ROOM|SUBROOM|GROUP|AREA)$/.test(tag)) { var nm = pick(e, ['desc', 'name', 'roomName', 'title']); if (nm && !seen[nm] && !/level/i.test(e.a.type || '')) { seen[nm] = 1; var ro = { name: nm, page: 0 }, l1 = feet(pick(e, ['length'])), w1 = feet(pick(e, ['width'])), h1 = feet(pick(e, ['height', 'ceilingHeight'])); if (l1 && w1) { ro.length = l1; ro.width = w1; } if (h1) ro.height = h1; RM.push(ro); } }
        if (/^(ITEM|LINE_ITEM|LINEITEM|ESTIMATE_ITEM)$/.test(tag)) {
          var d = pick(e, ['desc', 'description', 'itemDesc']), o = { line: pick(e, ['lineNum', 'line', 'num', 'lineNumber']) || String(L.length + 1), room: '', desc: d, got: true, page: 0 }, up = e.up;
          IK.forEach(function(z){ var v = numOf(pick(e, z[1])); if (v != null) o[z[0]] = v; });
          if (d && (o.qty != null || o.rcv != null)) {
            while (up && !o.room) { if (/^(ROOM|SUBROOM|GROUP|AREA|LEVEL)$/i.test(up.tag)) o.room = pick(up, ['desc', 'name', 'roomName', 'title']); up = up.up; } o.room = o.room || 'General';
            var cat = pick(e, ['cat', 'category']), sel = pick(e, ['sel', 'selector']), ac = pick(e, ['act', 'action', 'activity']), un = pick(e, ['unit', 'uom', 'units']); if (cat) o.cat = cat.toUpperCase(); if (sel) o.sel = sel.toUpperCase(); if (ac) o.act = ({ '+': 'Replace', '-': 'Remove', '&': 'R&R' })[ac] || ac; if (un) o.unit = un.toUpperCase();
            if (o.unitPrice == null && (o.remove != null || o.replace != null)) o.unitPrice = r2((o.remove || 0) + (o.replace || 0)); if (o.op == null && (o.overhead != null || o.profit != null)) o.op = r2((o.overhead || 0) + (o.profit || 0)); if (o.dep != null) { o.dep = Math.abs(o.dep); o.recoverable = !/non.?rec/i.test(pick(e, ['depType'])) && pick(e, ['recoverable']) !== 'false'; } L.push(o);
          }
        } else if (T.rcv == null && /TOTAL|SUMMARY|RECAP/.test(tag)) TK.forEach(function(z){ var v = numOf(pick(e, z[1])); if (v != null) T[z[0]] = v; });
        e.k.forEach(walk);
      })(xmlTree(t));
      if (!best || L.length > best.L.length || (!best.L.length && RM.length > best.RM.length)) best = { L: L, RM: RM, T: T, name: p.name };
    });
    if (!best || (!best.L.length && !best.RM.length)) { R.kind = locked || !xml ? 'locked' : 'unreadable'; R.message = 'This ESX keeps its line items in a part Xactimate does not open to other programs' + (locked ? ' (it is encrypted)' : '') + '. In Xactimate use Documents → Reports → Export PDF File, with the sketch pages, and add that PDF instead.'; return R; }
    R.header = hdr; R.lines = best.L; R.rooms = best.RM; if (Object.keys(best.T).length) R.coverages = [{ name: 'Estimate', page: 0, t: best.T, other: [] }];
    finish(R, { all: '', keepRooms: true }); R.part = best.name; if (locked) R.warnings.push(locked + ' part' + (locked > 1 ? 's' : '') + ' of the ESX could not be opened; check the total against the PDF.'); return R;
  });
}

/* ══ 9. ONE DOOR ════════════════════════════════════════════════════════════════════════════════ */
function bad(kind, msg, meta, source){ var R = blankR(source || '', meta, 0); R.kind = kind; R.message = msg; return R; }
/* ══ SKETCH FILES ═══════════════════════════════════════════════════════════════════════════════════
   What a sketch file from Xactimate is, and whether its walls can be read (docs/XACTIMATE-CONNECT.md says what was proven):
     .dxf   lines and words in plain text: open              .pdf with only the floor plan pages: open
     .esx   the whole project; its inside is Xactimate's own: kept, not opened by force       .skx .sfz   only Xactimate opens them: kept
   sketch(bytes, { name }) → null (not a sketch) | { type, open, say (one line for the person when it is not open), claimNumber, lossAddress, pages }
   unpack(bytes, { name }) → null (not a plain ZIP) | { files: [{ name, d }], left: [names that stay in the ZIP] } */
var LOCKED_SK = 'This file is locked by Xactimate. Export the sketch as DXF, or print the estimate with the sketch pages.', SK_EXT = /\.(dxf|skx|sfz|esx)$/i, IN_ZIP = /\.(pdf|xlsx|csv|esx|dxf|skx|sfz)$/i;
/* a page that is a drawing: wall lengths, no table, hardly any money (the same rule as the plan builder's reader) */
function isPlan(rows){
  var all = rows.map(function(r){ return r.t; }).join('\n'), len = 0, mon = 0; if (!/\bPage:\s*\d+/.test(all) || /SF (Walls|Ceiling|Floor)|Opens into|LF (Floor|Ceil)|^(DESCRIPTION|QTY|QUANTITY)\b|\bft2\b/mi.test(all)) return false;   /* Xactimate prints "Page: 58" on every page: a plan sheet of somebody else is not a sketch */
  rows.forEach(function(r){ r.w.forEach(function(w, i){ if (/^\d+'(\d+(\/\d+)?")?$/.test(w.t) || (/^\d+(\/\d+)?"$/.test(w.t) && !(i && /^\d+'$/.test(r.w[i - 1].t)))) len++; else if (/\d\.\d\d$/.test(w.t)) mon++; }); }); return len >= 5 && mon < 4;
}
function dxfOf(b){
  var no = function(say){ return { type: 'dxf', open: false, say: say }; }; if (/^AutoCAD Binary DXF/.test(latin(b.subarray(0, 22)))) return no('This DXF is saved in the binary form, which cannot be read here. Export it again as a normal (ASCII) DXF.');
  var L = decode(b).split(/\r\n|\r|\n/), sec = '', ent = '', lines = 0, T = [], i = 0, got = false; while (i < L.length && !s(L[i])) i++;
  for (; i + 1 < L.length; i += 2) {
    var c = s(L[i]), v = L[i + 1]; if (!/^-?\d+$/.test(c)) return no('This DXF is damaged. Export it from Xactimate again.');
    if (c === '0') { ent = s(v).toUpperCase(); if (ent === 'EOF') break; if (ent === 'SECTION') { got = true; sec = '?'; } else if (ent === 'ENDSEC') sec = ''; else if ((sec === 'ENTITIES' || sec === 'BLOCKS') && /^(LINE|LWPOLYLINE|POLYLINE)$/.test(ent)) lines++; }
    else if (c === '2' && sec === '?') sec = s(v).toUpperCase();
    else if ((c === '1' || c === '3') && /^(TEXT|MTEXT|ATTRIB)$/.test(ent) && T.length < 5000) T.push(s(v.replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;\\{}]*;/g, '').replace(/[{}]/g, '')));
  }
  if (!got) return no('This DXF is damaged. Export it from Xactimate again.'); if (!lines) return no('There are no walls in this DXF. Export the sketch from Xactimate again, or print the estimate with the sketch pages.');
  return Object.assign({ type: 'dxf', open: true, say: '' }, whose(T));
}
/* the claim number and the address, when the drawing prints them */
function whose(T){
  var o = { claimNumber: '', lossAddress: '' }; T.forEach(function(t, i){
    var m = /\bclaim\s*(?:number|num|no\.?|#)?\s*[:#]\s*#?\s*([A-Z0-9][A-Z0-9-]{3,})/i.exec(t); if (m && /\d/.test(m[1]) && !o.claimNumber) o.claimNumber = m[1];
    m = /\b(?:property|loss address|address|location)\s*:\s*(\d+\w?\s+.{3,})$/i.exec(t) || /^(\d+\w?\s+[A-Za-z].*\b[A-Z]{2}\.?,?\s+\d{5}(?:-\d{4})?)$/.exec(t); if (m && !o.lossAddress) o.lossAddress = s(m[1]);
  }); return o;
}
function sketch(input, meta){
  var name = s((meta && meta.name) || (input && input.name)), x = (/\.([a-z0-9]+)$/i.exec(name) || ['', ''])[1].toLowerCase(); if (!/^(dxf|skx|sfz|esx|pdf)$/.test(x)) return Promise.resolve(null);
  return Promise.resolve(input && typeof input.arrayBuffer === 'function' && !(input instanceof Uint8Array) ? input.arrayBuffer() : input).then(function(a){
    var b = u8(a); if (!b.length) return { type: x, open: false, say: 'The file is empty.' }; if (x === 'dxf') return dxfOf(b); if (x === 'skx' || x === 'sfz') return { type: x, open: false, say: LOCKED_SK };
    return read(b, { name: name }).then(function(R){ return sketchOf(R); });
  });
}
/* from what read() already found out */
function sketchOf(R){
  if (!R || R.ok) return null; if (R.kind === 'sketch') return { type: 'pdf', open: true, say: '', claimNumber: s(R.header && R.header.claimNumber), lossAddress: s(R.header && R.header.lossAddress), pages: R.sketchPages };
  return R.source === 'esx' || (R.kind !== 'scan' && /\.esx$/i.test(R.fileName)) ? { type: 'esx', open: false, say: /damaged|empty/.test(R.message) ? 'This ESX is damaged. Export it from Xactimate again.' : LOCKED_SK } : null;
}
function unpack(input, meta){
  var name = s((meta && meta.name) || (input && input.name)); if (/\.(esx|xlsx|docx|pptx)$/i.test(name)) return Promise.resolve(null);
  return Promise.resolve(input && typeof input.arrayBuffer === 'function' && !(input instanceof Uint8Array) ? input.arrayBuffer() : input).then(function(a){
    var b = u8(a); if (b[0] !== 0x50 || b[1] !== 0x4b) return null;
    return unzip(b).then(function(z){
      if (!z) return null; var K = Object.keys(z).filter(function(n){ return !/\/$/.test(n) && !/(^|\/)(__MACOSX\/|\.)/.test(n); }); if (K.some(function(n){ return /^(xl|word|ppt)\//i.test(n) || /^XACTDOC\./i.test(n); })) return null;
      var o = { files: [], left: [] }; K.forEach(function(n){ var base = n.split('/').pop(); if (z[n].d && IN_ZIP.test(base) && o.files.length < 20) o.files.push({ name: base, d: z[n].d }); else o.left.push(base); }); return o;
    });
  });
}
function kindOf(b, name){ var h = latin(b.subarray(0, 1024)); if (/%PDF-/.test(h)) return 'pdf'; if (b[0] === 0x50 && b[1] === 0x4b) return 'zip'; if (b[0] === 0xd0 && b[1] === 0xcf) return 'xls'; if (/\.(csv|tsv|txt)$/i.test(name)) return 'csv'; return ''; }
var LOCKED = 'This PDF is locked by whoever made it, so the words in it cannot be read here. Open it, print it to a new PDF, and add that one.';
function readPdf(b, meta){
  meta = meta || {}; b = u8(b);
  function own(){ return pdfObjects(b).then(function(P){ return P.locked ? bad('locked', LOCKED, meta, 'pdf') : pagesOf(P).then(function(pg){ return fromPages(pg, meta); }); }).catch(function(){ return bad('unreadable', 'The PDF is damaged and cannot be opened.', meta, 'pdf'); }); }
  if (!meta.pdfjs) return own();
  return pagesFromPdfjs(meta.pdfjs, b).then(function(pg){ return fromPages(pg, meta); }, function(e){ return /password/i.test(s(e && (e.name || e.message))) ? bad('locked', LOCKED, meta, 'pdf') : own(); });
}
function read(input, meta){
  meta = Object.assign({}, meta || {}); if (input && input.name && !meta.name) meta.name = input.name;
  return Promise.resolve(input && typeof input.arrayBuffer === 'function' && !(input instanceof Uint8Array) ? input.arrayBuffer() : input).then(function(a){
    var b = u8(a), k = kindOf(b, s(meta.name)); if (!b.length) return bad('unreadable', 'The file is empty.', meta);
    if (k === 'pdf') return readPdf(b, meta);
    if (k === 'xls') return bad('unreadable', 'This is an old-style Excel file (.xls). Open it in Excel and save it as .xlsx, then add it again.', meta, 'xlsx');
    if (k === 'csv') return fromRows([csv(decode(b))], Object.assign({}, meta, { source: 'csv' }));
    if (k === 'zip') return unzip(b).then(function(z){ if (!z) return bad('unreadable', 'The file is damaged and cannot be opened.', meta); return Object.keys(z).some(function(n){ return /^xl\/worksheets\//i.test(n); }) ? fromRows(sheets(z), Object.assign({}, meta, { source: 'xlsx' })) : fromEsx(b, meta); });
    return bad('unreadable', 'Add the estimate as a PDF, an Excel file (.xlsx) or an ESX.', meta);
  });
}
/* ══ THE CRM'S ESTIMATE from R: one shape for the page and the server (what claims keep in claim.estimates) ══ */
function layKey(l){ return s(l).replace(/[^a-z0-9|]+/gi, '_').slice(0, 180); }
function toEstimate(R, meta){
  meta = meta || {}; var n = function(v){ return typeof v === 'number' && isFinite(v) ? v : 0; }, H = R.header || {}, T = R.totals || {}, sum = function(L, k){ return r2(L.reduce(function(t, l){ return t + l[k]; }, 0)); };
  var L = (R.lines || []).map(function(x, i){
    var tax = r2(n(x.tax)), op = r2(n(x.op)), rcv = x.rcv != null ? r2(x.rcv) : r2(n(x.qty) * n(x.unitPrice) + tax + op), dep = r2(n(x.dep));
    var o = { id: 'L' + (i + 1), line: s(x.line || i + 1), room: s(x.room) || 'General', cat: s(x.cat).toUpperCase(), sel: s(x.sel).toUpperCase(), act: s(x.act), desc: s(x.desc), qty: r2(n(x.qty)), unit: s(x.unit).toUpperCase(), unitPrice: r2(n(x.unitPrice)), tax: tax, op: op, rcv: rcv, dep: dep, acv: x.acv != null ? r2(x.acv) : r2(rcv - dep), recoverable: x.recoverable !== false };
    if (x.page) o.page = x.page; return o;
  }).filter(function(l){ return l.desc || l.rcv; });
  var lt = sum(L, 'tax'), lo = sum(L, 'op'), ohp = n(T.overhead) || n(T.profit) ? r2(n(T.overhead) + n(T.profit)) : lo, op = T.op != null ? n(T.op) : ohp, tax = T.tax != null ? n(T.tax) : lt, items = T.lineItems != null ? n(T.lineItems) : r2(sum(L, 'rcv') - lt - lo), rcv = T.rcv != null ? n(T.rcv) : r2(items + tax + op);
  var dep = T.dep != null ? n(T.dep) : sum(L, 'dep'), non = T.nonRecDep != null ? n(T.nonRecDep) : sum(L.filter(function(l){ return !l.recoverable; }), 'dep'), acv = T.acv != null ? n(T.acv) : r2(rcv - dep), ded = T.deductible != null ? n(T.deductible) : n(H.deductible);
  var hd = {}; ['estimateName', 'carrier', 'claimNumber', 'policyNumber', 'insured', 'dateOfLoss', 'typeOfLoss', 'priceList', 'estimator', 'company', 'lossAddress', 'adjusterName', 'adjusterEmail', 'adjusterPhone'].forEach(function(k){ hd[k] = s(H[k]); }); hd.deductible = n(H.deductible);
  var est = { id: s(meta.id), version: meta.version || 1, kind: s(meta.kind) || 'original', label: s(meta.label), source: s(meta.source || R.source), fileName: s(meta.fileName || R.fileName), fileRef: s(meta.fileRef), importedAt: s(meta.importedAt), by: s(meta.by), status: 'Draft', header: hd, side: s(meta.side), lines: L,
    totals: { lineItems: r2(items), tax: r2(tax), overhead: r2(n(T.overhead)), profit: r2(n(T.profit)), op: r2(op), rcv: r2(rcv), dep: r2(dep), recDep: r2(T.recDep != null ? n(T.recDep) : dep - non), nonRecDep: r2(non), acv: r2(acv), deductible: r2(ded), net: r2(T.net != null ? n(T.net) : acv - ded) }, warnings: (R.warnings || []).map(s) };
  est.rooms = (R.rooms || []).map(function(r){ var o = {}; ['name', 'level', 'height', 'length', 'width', 'wallSF', 'ceilingSF', 'floorSF', 'floorPerimLF', 'ceilPerimLF', 'roofSF', 'roofSQ', 'page'].forEach(function(k){ if (r[k] != null && r[k] !== '') o[k] = r[k]; }); return o; });
  est.reader = VERSION; est.layout = R.layout; est.verified = !!R.verified; est.pages = R.pages; est.checks = (R.checks || []).filter(function(c){ return !c.ok; }).slice(0, 12); if (R.coverages && R.coverages.length > 1) est.coverages = R.coverages.map(function(c){ return { name: c.name, t: c.t }; });
  return est;
}
/* who wrote it: 'grayco' | 'carrier' | '' (ask) — by the printed company and estimator, never by the insured */
var CARRIER = /state farm|allstate|usaa|farm bureau|liberty mutual|nationwide|progressive|travelers|farmers|erie|chubb|american family|auto.?owners|safeco|hartford|geico|amica|cincinnati|westfield|shelter|metlife|kemper|homesite|assurant|citizens|insurance|adjust|claims? (office|dept|department)|desk review|crawford|sedgwick|eberl|pilot catastrophe/i;
function sideFrom(H, carrier){ H = H || {}; var who = [H.company, H.estimator, H.estimateName].map(s).join(' | '), c = s(carrier || H.carrier); if (/gray\s*co\b|grayco/i.test(who)) return 'grayco'; if (c.length >= 3 && low(who).indexOf(low(c)) >= 0) return 'carrier'; return (s(H.company) || s(H.estimator)) && CARRIER.test(who) ? 'carrier' : ''; }

/* patch XACTSKETCH: the files in the jobs' and leads' own Files that may be an estimate or a sketch and are on none of that job's claims yet.
   o = { claims, docs, leads, now } → [{ key, f, via: 'job'|'lead', claims: [claims, newest first] }]. Only names, sizes and dates are looked at; no file is opened. */
var MARK_NAME = /\.(dxf|skx|sfz|esx|zip|pdf|xlsx|csv)$/i, MARK_REF = /^sb:crm-files\/([0-9a-f]{64})\.[a-z0-9]{1,8}$/i, MARK_MAX = 30 * 1048576, MARK_DAYS = 30;
function refHash(r){ var m = MARK_REF.exec(s(r)); return m ? m[1].toLowerCase() : ''; }
function filesDue(o){
  var A = function(v){ return Array.isArray(v) ? v : []; }, by = {}, out = [], seen = {}, now = o.now || Date.now();
  A(o.claims).forEach(function(c){ if (!c || c.deleted === true) return; [c.projectId && 'j' + c.projectId, c.leadId && 'l' + c.leadId].forEach(function(k){ if (k) (by[k] = by[k] || []).push(c); }); });
  Object.keys(by).forEach(function(k){ by[k].sort(function(a, b){ return s(a.createdAt) < s(b.createdAt) ? 1 : -1; }); });
  function one(f, k, via){
    if (!f || !by[k] || f.deleted === true || f.archived === true || !MARK_NAME.test(s(f.name)) || (+f.size || 0) > MARK_MAX) return; var h = refHash(f.ref); if (!h) return;
    if (!/\.(dxf|skx|sfz|esx)$/i.test(s(f.name))) { var t = Date.parse(s(f.uploadedAt || f.savedAt || f.uploaded || f.at || f.updatedAt)); if (!isFinite(t) || now - t > MARK_DAYS * 864e5) return; }   /* old papers of the job are left alone */
    if (by[k].some(function(c){ return A(c.sketches).some(function(x){ return x && refHash(x.ref) === h; }) || A(c.estimates).some(function(x){ return x && refHash(x.fileRef) === h; }) || A(c.estIn).some(function(x){ return x && refHash(x.ref) === h; }); })) return;
    var key = 'gc_skm_' + h.slice(0, 24) + '_' + by[k].map(function(c){ return s(c.id).replace(/[^A-Za-z0-9-]/g, ''); }).sort().join('.').slice(0, 80); if (seen[key]) return; seen[key] = 1; out.push({ key: key, f: f, via: via, claims: by[k] });
  }
  A(o.docs).forEach(function(d){ if (d) { one(d, 'j' + s(d.pid), 'job'); one(d, 'l' + s(d.pid), 'lead'); } });
  A(o.leads).forEach(function(l){ if (l && l.deleted !== true) A(l.files).concat(A(l.docs)).forEach(function(f){ one(f, 'l' + s(l.id), 'lead'); [l.pid, l.projectId, l.convertedTo].forEach(function(p){ if (s(p)) one(f, 'j' + s(p), 'lead'); }); }); });
  return out;
}
/* the same estimate again, whatever the file is called and however it came: every line, quantity and amount */
function sameEst(a, b){ var x = a && a.lines, y = b && b.lines, n = function(v){ return Math.round((+v || 0) * 100); }; if (!x || !y || !x.length || x.length !== y.length || n((a.totals || {}).rcv) !== n((b.totals || {}).rcv)) return false; return x.every(function(l, i){ return low(l.desc) === low(y[i].desc) && n(l.qty) === n(y[i].qty) && n(l.rcv) === n(y[i].rcv); }); }

/* ══ whose paper is it: the same address, the same name (the page and the server use these) ══ */
var DIR = { north: 'n', south: 's', east: 'e', west: 'w' };
/* "120 N. Demo Street, Memphis TN 38104" → { no: '120', st: 'demo', zip: '38104' } */
function addr(a){ var t = low(a).replace(/[.,#]/g, ' ').replace(/\s+/g, ' ').trim(), m = /^(\d+[a-z]?)\s+(.*)$/.exec(t); if (!m) return null; var w = m[2].split(' ').filter(function(x){ return !DIR[x] && !/^[nsew]$/.test(x); }), z = /\b(\d{5})(?:-\d{4})?\b/.exec(m[2]); return { no: m[1], st: w[0] || '', zip: z ? z[1] : '' }; }
function sameAddr(a, b){ a = addr(a); b = addr(b); return !!(a && b && a.st && a.no === b.no && a.st === b.st && (!a.zip || !b.zip || a.zip === b.zip)); }
var CO = /\b(llc|inc|corp|company|church|apartments?|properties|hoa|association|school|management|trust)\b/;
function names(n){ return low(n).replace(/\b(mr|mrs|ms|dr|and|jr|sr|the|estate of)\b/g, ' ').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(function(x){ return x.length > 1; }); }
function sameName(a, b){ var x = names(a), y = names(b); if (!x.length || !y.length) return false; if (CO.test(low(a)) || CO.test(low(b))) return x.join('') === y.join(''); var hit = x.filter(function(w){ return y.indexOf(w) >= 0; }).length; return hit >= Math.min(2, x.length, y.length) && hit >= 1 && (x.length > 1 && y.length > 1 ? hit >= 2 : hit === 1); }
/* patch CLAIMWAY (12/24): an estimate (H = what it prints) for a claim that has no claim number to compare it with: does it speak of somebody else? Both the insured and the
   address differ; both have an address, it is another house, and a name is missing or only a surname fits; or, with an address on one side only, not one word of the name fits. → '' = no, else the line for the person who looks */
function stranger(H, c, job){
  H = H || {}; c = c || {}; job = job || {}; var n = function(v){ return low(v).replace(/[^a-z0-9]/g, '').replace(/^0+/, ''); }, a = n(H.claimNumber), b = n(c.claimNumber); if (a && b) return '';
  var ours = s(c.insured) || s(job.client), addr1 = s(c.address) || s(job.address), x = names(H.insured), y = names(ours); if (sameAddr(H.lossAddress, addr1)) return '';
  var other = !!(addr(H.lossAddress) && addr(addr1));   /* both have an address and it is another house: then no name, or only a surname that fits, is not enough */
  if (sameName(H.insured, ours) && !(other && Math.min(x.length, y.length) < 2)) return '';
  if ((!x.length || !y.length) && !other) return '';
  if (!other && x.some(function(w){ return y.indexOf(w) >= 0; })) return '';
  return 'It is for ' + [s(H.insured), s(H.lossAddress)].filter(Boolean).join(', ') + '. This claim is for ' + (x.length && ours && !sameName(H.insured, ours) ? ours : [ours, addr1].filter(Boolean).join(', ')) + '. Is it the right one?';
}

return { stranger: stranger, sameAddr: sameAddr, sameName: sameName, filesDue: filesDue, refHash: refHash, sameEst: sameEst, VERSION: VERSION, read: read, sketch: sketch, sketchOf: sketchOf, unpack: unpack, SK_EXT: SK_EXT, LOCKED_SK: LOCKED_SK, toEstimate: toEstimate, sideFrom: sideFrom, layKey: layKey, readPdf: readPdf, fromPages: fromPages, fromRows: fromRows, kindOf: kindOf, pdfPages: function(b){ return pdfObjects(u8(b)).then(pagesOf); }, _t: { place: place, valuesFrom: valuesFrom, headRow: headRow, rowsOf: rowsOf, feet: feet, numOf: numOf, ymd: ymd } };
});
