/* ============================================================================
   GrayCo — THE PICTURES OF A SCANNED PDF.   netlify/functions/_lib/pdfimg.js   (patch ARPLAN2)

   A scanner's PDF (the Division of Building Authority's monthly report) is one picture per page and no words. This reads those
   pictures without any outside service: the page list (_lib/pdftext.js's object reader), each page's image XObject, and its
   pixels — black-and-white CCITT fax pictures (Group 3 / 4, pdf.js's decoder in _lib/ccitt.js) and plain Flate pictures
   (1-bit, gray or RGB). A JPEG page (DCTDecode) is skipped: this module has no JPEG decoder (the report's cover is the only one).

     pages(buf)               → [{ rotate, img: { w, h, bpc, filter, parms, raw } | null }]   (never throws; [] when not a PDF)
     gray(img)                → { w, h, px: Uint8Array (one byte a pixel, 0 black … 255 white) } | null
     rotate(g, deg)           → the picture turned clockwise by 90 / 180 / 270
     skew(g) → degrees the scan is crooked; deskew(g, deg?) → it turned straight
     crop(g, x, y, w, h), half(g) (half the size), pgm(g) → a PGM (P5) file the OCR reads
   ========================================================================== */
'use strict';
const zlib = require('zlib');
const PT = require('./pdftext.js');

function rawStream(src, at){
  const s0 = src.indexOf('stream', at); if (s0 < 0) return null;
  let p = s0 + 6; if (src[p] === '\r') p++; if (src[p] === '\n') p++;
  const dict = src.slice(at, s0), lm = /\/Length\s+(\d+)(\s+\d+\s+R)?/.exec(dict);
  let end = lm && !lm[2] ? p + (+lm[1]) : -1;
  if (end < 0 || src.slice(end, end + 30).indexOf('endstream') < 0) { end = src.indexOf('endstream', p); if (end < 0) return null; }
  return Buffer.from(src.slice(p, end), 'latin1');
}
function num(d, k){ const m = new RegExp('/' + k + '\\s+(-?\\d+)').exec(d); return m ? +m[1] : 0; }
function pages(buf){
  try {
    if (!buf || buf.length < 8 || buf.slice(0, 1024).toString('latin1').indexOf('%PDF') < 0) return [];
    const src = buf.toString('latin1'), objs = PT.objects(src), ref = PT.ref, list = [];
    const walk = (k, d) => { const o = objs[k]; if (!o || d > 30) return; if (/\/Type\s*\/Pages\b/.test(o.body)) { const km = /\/Kids\s*\[([^\]]*)\]/.exec(o.body); (km ? km[1].match(/\d+\s+\d+\s+R/g) || [] : []).map(ref).forEach(c => walk(c, d + 1)); } else if (/\/Type\s*\/Page\b/.test(o.body) && list.indexOf(k) < 0) list.push(k); };
    const root = ref((/\/Root\s+(\d+\s+\d+\s+R)/.exec(src) || [])[1]), cat = root != null && objs[root] ? objs[root].body : '';
    const top = ref((/\/Pages\s+(\d+\s+\d+\s+R)/.exec(cat) || [])[1]); if (top != null) walk(top, 0);
    if (!list.length) Object.keys(objs).map(Number).sort((a, b) => a - b).forEach(k => { if (/\/Type\s*\/Page\b(?!s)/.test(objs[k].body)) list.push(k); });
    const at = {}; { const re = /(\d+)\s+0\s+obj\b/g; let m; while ((m = re.exec(src))) at[+m[1]] = re.lastIndex; }
    return list.map(k => {
      let b = objs[k].body, g = 0, res = '';
      const rot = ((num(b, 'Rotate') % 360) + 360) % 360;
      while (g++ < 10) { const r = /\/Resources\s*(<<(?:[^<>]|<<(?:[^<>]|<<[^<>]*>>)*>>)*>>|\d+\s+\d+\s+R)/.exec(b); if (r) { res = r[1]; break; } const p = ref((/\/Parent\s+(\d+\s+\d+\s+R)/.exec(b) || [])[1]); if (p == null || !objs[p]) break; b = objs[p].body; }
      if (ref(res) != null && objs[ref(res)]) res = objs[ref(res)].body;
      const xo = /\/XObject\s*(<<[\s\S]*?>>|\d+\s+\d+\s+R)/.exec(res); let best = null;
      if (xo) { let d = xo[1]; if (ref(d) != null && objs[ref(d)]) d = objs[ref(d)].body;
        (d.match(/\/[^\s\/<>]+\s+\d+\s+\d+\s+R/g) || []).forEach(e => {
          const n = ref(e.replace(/^\/[^\s\/<>]+\s+/, '')), o = objs[n]; if (!o || !/\/Subtype\s*\/Image/.test(o.body) || at[n] == null) return;
          const w = num(o.body, 'Width'), h = num(o.body, 'Height'); if (!w || !h || (best && best.w * best.h >= w * h)) return;
          const filter = (/\/Filter\s*(?:\[\s*)?\/(\w+)/.exec(o.body) || [])[1] || '';
          const parms = (/\/DecodeParms\s*(?:\[\s*)?(<<[^>]*>>)/.exec(o.body) || [])[1] || '';
          best = { w, h, bpc: num(o.body, 'BitsPerComponent') || 1, filter, parms, rgb: /DeviceRGB/.test(o.body), decode1: /\/Decode\s*\[\s*1\s+0\s*\]/.test(o.body), raw: rawStream(src, at[n]) };
        }); }
      return { rotate: rot, img: best && best.raw ? best : null };
    });
  } catch (e) { return []; }
}
/* the picture's pixels, one gray byte each */
function gray(img){
  try {
    if (!img || !img.raw) return null;
    const w = img.w, h = img.h, px = new Uint8Array(w * h);
    if (img.filter === 'CCITTFaxDecode') {
      const { CCITTFaxDecoder } = require('./ccitt.js'), P = img.parms, raw = img.raw; let i = 0;
      const dec = new CCITTFaxDecoder({ next: () => (i < raw.length ? raw[i++] : -1) }, { K: num(P, 'K'), Columns: num(P, 'Columns') || w, Rows: num(P, 'Rows') || h,
        BlackIs1: /\/BlackIs1\s+true/.test(P), EncodedByteAlign: /\/EncodedByteAlign\s+true/.test(P), EndOfLine: /\/EndOfLine\s+true/.test(P), EndOfBlock: !/\/EndOfBlock\s+false/.test(P) });
      const rowBytes = Math.ceil(w / 8), inv = img.decode1;
      for (let y = 0; y < h; y++) for (let xb = 0; xb < rowBytes; xb++) {
        const c = dec.readNextChar(); if (c < 0) return { w, h, px };
        for (let bit = 0; bit < 8; bit++) { const x = xb * 8 + bit; if (x >= w) break; const one = (c >> (7 - bit)) & 1; px[y * w + x] = (one ? 255 : 0) ^ (inv ? 255 : 0); }
      }
      return { w, h, px };
    }
    if (img.filter === 'FlateDecode' || !img.filter) {
      let d = img.filter ? zlib.inflateSync(img.raw) : img.raw;
      if (/\/Predictor\s+1\d/.test(img.parms)) return null;   /* PNG predictors: not seen in a scanner's file */
      const ch = img.rgb ? 3 : 1, bpc = img.bpc;
      if (bpc === 1) { const rb = Math.ceil(w / 8); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const one = (d[y * rb + (x >> 3)] >> (7 - (x & 7))) & 1; px[y * w + x] = (one ? 255 : 0) ^ (img.decode1 ? 255 : 0); } return { w, h, px }; }
      if (bpc === 8) { for (let i = 0; i < w * h; i++) px[i] = ch === 3 ? (d[i * 3] * 0.3 + d[i * 3 + 1] * 0.59 + d[i * 3 + 2] * 0.11) | 0 : d[i]; return { w, h, px }; }
    }
    return null;   /* JPEG / JBIG2 / JPX pages are not read */
  } catch (e) { return null; }
}
function rotate(g, deg){
  deg = ((deg % 360) + 360) % 360; if (!deg) return g;
  const { w, h, px } = g, W = deg === 180 ? w : h, H = deg === 180 ? h : w, o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = px[y * w + x];
    if (deg === 90) o[x * W + (h - 1 - y)] = v; else if (deg === 270) o[(w - 1 - x) * W + y] = v; else o[(h - 1 - y) * W + (w - 1 - x)] = v;
  }
  return { w: W, h: H, px: o };
}
function crop(g, x0, y0, cw, ch){
  x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); cw = Math.min(g.w - x0, cw | 0); ch = Math.min(g.h - y0, ch | 0);
  const o = new Uint8Array(cw * ch); for (let y = 0; y < ch; y++) o.set(g.px.subarray((y0 + y) * g.w + x0, (y0 + y) * g.w + x0 + cw), y * cw);
  return { w: cw, h: ch, px: o };
}
function half(g){
  const W = g.w >> 1, H = g.h >> 1, o = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 2 * y * g.w + 2 * x; o[y * W + x] = (g.px[i] + g.px[i + 1] + g.px[i + g.w] + g.px[i + g.w + 1]) >> 2; }
  return { w: W, h: H, px: o };
}
/* a scan is often a little crooked (the report's table drifts ~20 pixels across the page): the angle (±2°) that makes the dark
   pixels fall on the fewest rows, then the picture turned back by it */
function skew(g){
  const { w, h, px } = g, pts = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x += 2) if (px[y * w + x] < 128) pts.push(x, y);
  if (pts.length < 200) return 0;
  let best = 0, bestScore = -1;
  for (let k = -40; k <= 40; k++) { const a = k / 20;
    const t = Math.tan(a * Math.PI / 180), bins = new Float64Array(h + w);
    for (let i = 0; i < pts.length; i += 2) { const yy = Math.round(pts[i + 1] - pts[i] * t) + w; if (yy >= 0 && yy < bins.length) bins[yy]++; }
    let sc = 0; for (let i = 0; i < bins.length; i++) sc += bins[i] * bins[i];
    if (sc > bestScore) { bestScore = sc; best = a; }
  }
  return best;
}
function deskew(g, deg){
  if (deg == null) deg = skew(g); if (!deg) return g;
  const { w, h, px } = g, o = new Uint8Array(w * h).fill(255), r = deg * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - cx, dy = y - cy, sx = Math.round(c * dx - sn * dy + cx), sy = Math.round(sn * dx + c * dy + cy);
    if (sx >= 0 && sx < w && sy >= 0 && sy < h) o[y * w + x] = px[sy * w + sx];
  }
  return { w, h, px: o };
}
function pgm(g){ return Buffer.concat([Buffer.from('P5\n' + g.w + ' ' + g.h + '\n255\n', 'latin1'), Buffer.from(g.px.buffer, g.px.byteOffset, g.px.length)]); }
module.exports = { pages, gray, rotate, crop, half, pgm, skew, deskew };
