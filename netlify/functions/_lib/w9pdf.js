/* ============================================================================
   GrayCo — TODAY'S DATE ON GRAYCO'S SIGNED W-9.   netlify/functions/_lib/w9pdf.js   (patch W9AUTO)

   Owner 12/3: "we should have automatic w9s created with current date for requests from companies".
   stamp(buf, { text, layout, box, size }) → a NEW PDF (Buffer): the signed W-9 exactly as it is, plus, on page 1, a white
   box over the old date in the "Sign Here" row and the new date (Helvetica, black) on the date line. Nothing else changes:
   the file is written as a PDF incremental update — the original bytes stay byte-for-byte at the start of the file, and only
   page 1's object gets a new version (its own contents wrapped in q … Q, then the date drawn on top; its resources plus one
   Helvetica font). No outside package: the objects, the cross-reference table or stream (with the PNG predictors), the object
   streams, and the dictionaries are read here.
   The date spot (PDF points, page 1, from the bottom-left of a US-letter page):
     '2024' — IRS Form W-9 (Rev. March 2024): the "Date ►" label ends at x 401, the Sign Here row runs y 192–215;
     '2018' — IRS Form W-9 (Rev. October 2018): the label (with its ►) ends at x 409, the row runs y 229–252.
   layout 'auto' picks 2018 when the file's own text says "October 2018", else 2024. A page that is not 612 × 792 is scaled.
   Deterministic: the same file and the same date give the same bytes (the caller caches by that).
   Throws on an encrypted or unreadable PDF (the caller says "could not date it" and nothing goes out).
   ========================================================================== */
'use strict';
const zlib = require('zlib');

const LAYOUTS = {
  '2024': { x: 404, y: 193, w: 174, h: 21, tx: 410, ty: 197, size: 10 },
  '2018': { x: 410, y: 230, w: 168, h: 21, tx: 414, ty: 234, size: 10 }
};
const FONT = 'GcW9Date';

function lat(b){ return Buffer.isBuffer(b) ? b.toString('latin1') : String(b); }
function fail(m){ const e = new Error(m); e.w9pdf = true; return e; }
const DELIM = /[\s\0()<>\[\]{}\/%]/;

/* ── the tokenizer: one PDF value starting at i → { v (its text), end } ── */
function ws(t, i){ for (;;) { while (i < t.length && /[\s\0]/.test(t[i])) i++; if (t[i] === '%') { while (i < t.length && t[i] !== '\n' && t[i] !== '\r') i++; continue; } return i; } }
function strEnd(t, i){ let d = 0; for (; i < t.length; i++) { const c = t[i]; if (c === '\\') { i++; continue; } if (c === '(') d++; else if (c === ')') { d--; if (!d) return i + 1; } } throw fail('unclosed string'); }
function value(t, i){
  i = ws(t, i); const st = i, c = t[i];
  if (c === undefined) throw fail('unexpected end');
  if (c === '<' && t[i + 1] === '<') { i += 2; for (;;) { i = ws(t, i); if (t[i] === '>' && t[i + 1] === '>') return { v: t.slice(st, i + 2), end: i + 2 }; i = value(t, i).end; } }
  if (c === '[') { i++; for (;;) { i = ws(t, i); if (t[i] === ']') return { v: t.slice(st, i + 1), end: i + 1 }; i = value(t, i).end; } }
  if (c === '(') { const e = strEnd(t, i); return { v: t.slice(st, e), end: e }; }
  if (c === '<') { const e = t.indexOf('>', i); if (e < 0) throw fail('unclosed hex'); return { v: t.slice(st, e + 1), end: e + 1 }; }
  if (c === '/') { i++; while (i < t.length && !DELIM.test(t[i])) i++; return { v: t.slice(st, i), end: i }; }
  if (c === '>' || c === ']' || c === ')') throw fail('stray ' + c);
  while (i < t.length && !DELIM.test(t[i])) i++;
  const tok = t.slice(st, i);
  if (/^\d+$/.test(tok)) { const m = /^\s+(\d+)\s+R(?=[\s\0()<>\[\]{}\/%]|$)/.exec(t.slice(i, i + 40)); if (m) return { v: tok + ' ' + m[1] + ' R', end: i + m[0].length }; }
  return { v: tok, end: i };
}
/* a dictionary's text → [[key, value], …] in order */
function dict(txt){
  const t = String(txt || '').trim(); if (t.slice(0, 2) !== '<<') throw fail('not a dictionary');
  const out = []; let i = 2;
  for (;;) { i = ws(t, i); if (t[i] === '>' && t[i + 1] === '>') return out; const k = value(t, i); if (k.v[0] !== '/') throw fail('bad key'); const v = value(t, k.end); out.push([k.v, v.v]); i = v.end; }
}
function items(txt){ const t = String(txt || '').trim(); if (t[0] !== '[') return [t]; const out = []; let i = 1; for (;;) { i = ws(t, i); if (t[i] === ']') return out; const v = value(t, i); out.push(v.v); i = v.end; } }
function get(d, k){ const e = d.find(x => x[0] === k); return e ? e[1] : null; }
function put(d, k, v){ const e = d.find(x => x[0] === k); if (e) e[1] = v; else d.push([k, v]); return d; }
function ser(d){ return '<< ' + d.map(x => x[0] + ' ' + x[1]).join(' ') + ' >>'; }
function refOf(v){ const m = /^(\d+) (\d+) R$/.exec(String(v || '').trim()); return m ? { n: +m[1], g: +m[2] } : null; }

/* ── streams ── */
function inflate(b){ try { return zlib.inflateSync(b); } catch (e) {} try { return zlib.inflateSync(b, { finishFlush: zlib.constants.Z_SYNC_FLUSH }); } catch (e) {} throw fail('bad stream'); }
function unpredict(buf, cols){
  const row = cols + 1, out = Buffer.alloc(Math.floor(buf.length / row) * cols); let prev = Buffer.alloc(cols);
  for (let r = 0; r * row < buf.length - cols; r++) {
    const f = buf[r * row], cur = Buffer.from(buf.slice(r * row + 1, r * row + 1 + cols));
    for (let i = 0; i < cols; i++) {
      const a = i > 0 ? cur[i - 1] : 0, b = prev[i], c = i > 0 ? prev[i - 1] : 0;
      if (f === 1) cur[i] = (cur[i] + a) & 255; else if (f === 2) cur[i] = (cur[i] + b) & 255; else if (f === 3) cur[i] = (cur[i] + ((a + b) >> 1)) & 255;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); cur[i] = (cur[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
    }
    cur.copy(out, r * cols); prev = cur;
  }
  return out;
}
function streamAt(buf, src, dictTxt, from, lenOf){
  let p = src.indexOf('stream', from); if (p < 0) throw fail('no stream'); p += 6; if (src[p] === '\r') p++; if (src[p] === '\n') p++;
  const d = dict(dictTxt); let len = get(d, '/Length'); if (refOf(len)) len = lenOf(refOf(len).n);
  len = +len; let end = isFinite(len) && len >= 0 && src.slice(p + len, p + len + 30).indexOf('endstream') >= 0 ? p + len : src.indexOf('endstream', p);
  if (end < 0) throw fail('no endstream');
  let data = buf.slice(p, end);
  const f = String(get(d, '/Filter') || '').replace(/[\[\]\s]/g, '');
  if (f && f !== '/FlateDecode') throw fail('filter ' + f);
  if (f) data = inflate(data);
  const dp = get(d, '/DecodeParms'); if (dp && /^<</.test(dp.trim())) { const pd = dict(dp), pr = +(get(pd, '/Predictor') || 1); if (pr >= 10) data = unpredict(data, +(get(pd, '/Columns') || 1)); }
  return { d, data };
}

/* ── the file: the cross-reference sections (newest first), the objects ── */
function open(buf){
  const src = lat(buf);
  const sx = src.lastIndexOf('startxref'); if (sx < 0) throw fail('no startxref');
  const first = +((/startxref\s+(\d+)/.exec(src.slice(sx)) || [])[1]);
  const where = {};   /* obj number → { off, gen } | { stm, idx } (the newest wins) */
  let trailer = null, kind = '', seen = {}, at = first;
  const lenOf = n => { const w = where[n]; if (!w || w.off == null) return NaN; return +objText(w.off).trim(); };
  function objText(off){ const m = /^\s*(\d+)\s+(\d+)\s+obj\b/.exec(src.slice(off, off + 40)); if (!m) throw fail('no object at ' + off); return src.slice(off + m[0].length, off + m[0].length + value(src, off + m[0].length).end - (off + m[0].length)); }
  while (isFinite(at) && at > 0 && !seen[at]) {
    seen[at] = 1;
    if (/^\s*xref\b/.test(src.slice(at, at + 12))) {
      kind = kind || 'table';
      let i = src.indexOf('xref', at) + 4;
      for (;;) {
        const h = /^\s*(\d+)\s+(\d+)\s*[\r\n]+/.exec(src.slice(i, i + 40)); if (!h) break;
        i += h[0].length; const s0 = +h[1], n = +h[2];
        for (let k = 0; k < n; k++) { const e = src.slice(i, i + 20), m = /^(\d{10}) (\d{5}) ([nf])/.exec(e); if (!m) throw fail('bad xref'); if (m[3] === 'n' && !where[s0 + k]) where[s0 + k] = { off: +m[1], gen: +m[2] }; else if (!where[s0 + k]) where[s0 + k] = { free: true }; i += 20; }
      }
      const tp = src.indexOf('trailer', i); const td = dict(value(src, tp + 7).v);
      if (!trailer) trailer = td;
      const xs = get(td, '/XRefStm'); if (xs) xrefStream(+xs);
      at = +(get(td, '/Prev') || 0);
    } else {
      kind = kind || 'stream';
      const td = xrefStream(at); if (!trailer) trailer = td;
      at = +(get(td, '/Prev') || 0);
    }
  }
  function xrefStream(off){
    const m = /^\s*(\d+)\s+(\d+)\s+obj\b/.exec(src.slice(off, off + 40)); if (!m) throw fail('bad xref stream');
    const dv = value(src, off + m[0].length), x = streamAt(buf, src, dv.v, dv.end, lenOf), W = items(get(x.d, '/W')).map(Number);
    const idx = get(x.d, '/Index') ? items(get(x.d, '/Index')).map(Number) : [0, +get(x.d, '/Size')];
    const rl = W[0] + W[1] + W[2]; let p = 0;
    const rd = (n) => { let v = 0; for (let k = 0; k < n; k++) v = v * 256 + x.data[p++]; return v; };
    for (let j = 0; j < idx.length; j += 2) for (let k = 0; k < idx[j + 1]; k++) {
      if (p + rl > x.data.length) break;
      const t = W[0] ? rd(W[0]) : 1, f2 = rd(W[1]), f3 = rd(W[2]), n = idx[j] + k;
      if (where[n]) continue;
      where[n] = t === 1 ? { off: f2, gen: f3 } : t === 2 ? { stm: f2, idx: f3 } : { free: true };
    }
    return x.d;
  }
  if (!trailer) throw fail('no trailer');
  if (get(trailer, '/Encrypt')) throw fail('encrypted');
  const stmCache = {};
  function obj(n){
    const w = where[n]; if (!w || w.free) return null;
    if (w.off != null) return objText(w.off);
    if (!stmCache[w.stm]) {
      const so = where[w.stm]; if (!so || so.off == null) throw fail('object stream missing');
      const m = /^\s*(\d+)\s+(\d+)\s+obj\b/.exec(src.slice(so.off, so.off + 40)), dv = value(src, so.off + m[0].length), x = streamAt(buf, src, dv.v, dv.end, lenOf);
      const t = lat(x.data), first = +get(x.d, '/First'), N = +get(x.d, '/N'), head = t.slice(0, first).trim().split(/\s+/).map(Number), o = {};
      for (let k = 0; k < N; k++) o[head[2 * k]] = first + head[2 * k + 1];
      stmCache[w.stm] = { t, o };
    }
    const c = stmCache[w.stm], st = c.o[n]; if (st == null) return null;
    return value(c.t, st).v;
  }
  function resolve(v){ const r = refOf(v); return r ? obj(r.n) : v; }
  return { src, kind, trailer, where, obj, resolve, startxref: first };
}

/* page 1: its object number, generation, dictionary and inherited attributes */
function firstPage(P){
  const root = P.resolve(get(P.trailer, '/Root')); if (!root) throw fail('no catalog');
  let ref = refOf(get(dict(root), '/Pages')), guard = 0; const chain = [];
  while (ref && guard++ < 40) {
    const d = dict(P.obj(ref.n)); chain.push(d);
    if (String(get(d, '/Type') || '') === '/Page' || !get(d, '/Kids')) return { n: ref.n, g: P.where[ref.n] && P.where[ref.n].gen || 0, d, inh: k => { for (let i = chain.length - 1; i >= 0; i--) { const v = get(chain[i], k); if (v != null) return v; } return null; } };
    ref = refOf(items(P.resolve(get(d, '/Kids')))[0]);
  }
  throw fail('no page');
}
function num(v){ return Number(String(v).trim()); }
function pickLayout(buf, o){
  if (o && o.box && isFinite(o.box.x)) return Object.assign({ size: 10 }, o.box, { tx: o.box.tx != null ? o.box.tx : o.box.x + 6, ty: o.box.ty != null ? o.box.ty : o.box.y + 4 });
  const l = s(o && o.layout);
  if (LAYOUTS[l]) return LAYOUTS[l];
  let t = ''; try { t = require('./pdftext.js').text(buf, { maxChars: 4000 }) || ''; } catch (e) {}
  return /October\s+2018/i.test(t) ? LAYOUTS['2018'] : LAYOUTS['2024'];
}
function s(v){ return v == null ? '' : String(v).trim(); }
function pdfStr(t){ return '(' + String(t).replace(/[^\x20-\x7e]/g, '').replace(/[\\()]/g, '\\$&') + ')'; }
function f2(n){ return (Math.round(n * 100) / 100).toString(); }

/* the new PDF: page 1 as it was (wrapped in q … Q), then `draw` (a content stream using the font /GcW9Date) on top */
function overlay(buf, drawFn){
  const P = open(buf), pg = firstPage(P);
  const mb = items(P.resolve(pg.inh('/MediaBox') || '[0 0 612 792]')).map(num);
  const sx = (mb[2] - mb[0]) / 612 || 1, sy = (mb[3] - mb[1]) / 792 || 1, X = v => f2(mb[0] + v * sx), Y = v => f2(mb[1] + v * sy);
  const draw = drawFn({ X, Y, sx, sy, k: Math.min(sx, sy) });
  let size = +get(P.trailer, '/Size'); if (!isFinite(size) || size < 1) throw fail('no size');
  const nF = size, nPre = size + 1, nPost = size + 2; size += 3;
  /* contents: q, the page as it was, Q, then the overlay */
  let cont = pg.d.find(x => x[0] === '/Contents'); let old = [];
  if (cont) { const r = refOf(cont[1]); if (r) { const t = P.obj(r.n); old = t && t.trim()[0] === '[' ? items(t) : [cont[1]]; } else old = items(cont[1]); }
  /* resources: the page's own or inherited, inline, with the font added */
  const resRaw = pg.inh('/Resources'), res = resRaw ? dict(P.resolve(resRaw) || '<< >>') : [];
  const fontRaw = get(res, '/Font'), fd = fontRaw ? dict(P.resolve(fontRaw) || '<< >>') : [];
  put(fd, '/' + FONT, nF + ' 0 R'); put(res, '/Font', ser(fd));
  const pd = pg.d.map(x => [x[0], x[1]]);
  put(pd, '/Contents', '[' + [nPre + ' 0 R'].concat(old, [nPost + ' 0 R']).join(' ') + ']');
  put(pd, '/Resources', ser(res));
  const body = 'Q\n' + draw;
  const objs = [
    [nF, 0, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'],
    [nPre, 0, '<< /Length 2 >>\nstream\nq\n\nendstream'],
    [nPost, 0, '<< /Length ' + Buffer.byteLength(body, 'latin1') + ' >>\nstream\n' + body + '\nendstream'],
    [pg.n, P.where[pg.n] && P.where[pg.n].off != null ? pg.g : 0, ser(pd)]
  ];
  let out = lat(buf); if (!/[\r\n]$/.test(out)) out += '\n';
  const base = Buffer.byteLength(out, 'latin1'); let add = '';
  const offs = {};
  objs.forEach(function(x){ offs[x[0]] = { off: base + Buffer.byteLength(add, 'latin1'), gen: x[1] }; add += x[0] + ' ' + x[1] + ' obj\n' + x[2] + '\nendobj\n'; });
  const keep = ['/Root', '/Info', '/ID'].map(k => [k, get(P.trailer, k)]).filter(x => x[1] != null);
  if (P.kind === 'stream') {
    const nX = size; size += 1; const xoff = base + Buffer.byteLength(add, 'latin1'); offs[nX] = { off: xoff, gen: 0 };
    const nums = Object.keys(offs).map(Number).sort((a, b) => a - b), rows = Buffer.alloc(nums.length * 7);
    nums.forEach(function(n, i){ const e = offs[n]; rows[i * 7] = 1; rows.writeUInt32BE(e.off, i * 7 + 1); rows.writeUInt16BE(e.gen, i * 7 + 5); });
    const d = [['/Type', '/XRef'], ['/Size', String(size)], ['/W', '[1 4 2]'], ['/Index', '[' + nums.map(n => n + ' 1').join(' ') + ']'], ['/Prev', String(P.startxref)], ['/Length', String(rows.length)]].concat(keep);
    add += nX + ' 0 obj\n' + ser(d) + '\nstream\n' + rows.toString('latin1') + '\nendstream\nendobj\nstartxref\n' + xoff + '\n%%EOF\n';
  } else {
    const xoff = base + Buffer.byteLength(add, 'latin1'), nums = Object.keys(offs).map(Number).sort((a, b) => a - b);
    let x = 'xref\n', i = 0;
    while (i < nums.length) { let j = i; while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++; x += nums[i] + ' ' + (j - i + 1) + '\n'; for (let k = i; k <= j; k++) x += String(offs[nums[k]].off).padStart(10, '0') + ' ' + String(offs[nums[k]].gen).padStart(5, '0') + ' n \n'; i = j + 1; }
    const d = [['/Size', String(size)]].concat(keep, [['/Prev', String(P.startxref)]]);
    add += x + 'trailer\n' + ser(d) + '\nstartxref\n' + xoff + '\n%%EOF\n';
  }
  return Buffer.concat([Buffer.from(out, 'latin1'), Buffer.from(add, 'latin1')]);
}
function textOp(t, X, Y, k){ return 'BT\n0 0 0 rg\n/' + FONT + ' ' + f2((t.size || 10) * k) + ' Tf\n1 0 0 1 ' + X(t.x) + ' ' + Y(t.y) + ' Tm\n' + pdfStr(t.text) + ' Tj\nET\n'; }
/* the signed W-9 + today's date (the old date spot whited out first) */
function stamp(buf, o){
  o = o || {};
  const text = s(o.text); if (!/^[0-9A-Za-z ,./-]{4,24}$/.test(text)) throw fail('bad date text');
  const L = pickLayout(buf, o);
  return overlay(buf, function(g){
    return 'q\n1 1 1 rg\n' + g.X(L.x) + ' ' + g.Y(L.y) + ' ' + f2(L.w * g.sx) + ' ' + f2(L.h * g.sy) + ' re\nf\nQ\nq\n' + textOp({ x: L.tx, y: L.ty, text: text, size: L.size }, g.X, g.Y, g.k) + 'Q\n';
  });
}
/* patch OWNERDEC: the BLANK IRS form filled in — o.texts [{ x, y, text, size }] in PDF points on page 1 (nothing is whited
   out: the blank form has nothing to cover). Text is plain ASCII (anything else is dropped). */
function fill(buf, o){
  o = o || {};
  const t = (Array.isArray(o.texts) ? o.texts : []).filter(x => x && isFinite(x.x) && isFinite(x.y) && s(x.text));
  if (!t.length) throw fail('nothing to fill');
  return overlay(buf, function(g){ return 'q\n' + t.map(x => textOp(x, g.X, g.Y, g.k)).join('') + 'Q\n'; });
}

module.exports = { stamp, fill, overlay, open, firstPage, LAYOUTS, FONT, _t: { value, dict, items, unpredict } };
