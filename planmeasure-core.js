/* patch PLANMEASURE (owner 12/14: "Make sure they can measure on my bid portal with scales etc." · "up to 1/8 of 1 foot")
   The plan viewer's math — pure functions, no page, no network. Loaded by planmeasure.js in the browser (window.GCPMCore) and by
   netlify/functions/_lib/takeoffs.js on the server (require), so the bid site, the portal and the saved totals use one formula.
     · Units: every point is in PDF page units at zoom 1 (72 per paper inch, the page as pdf.js shows it unrotated by the viewer).
       A sheet's scale is ppf = page units per real foot (1/8"=1' → 9; 1"=20' → 3.6).
     · Lengths show in feet-inches to the nearest 1/8 inch (12' 4 3/8"); areas in sq ft and squares (100 sq ft).
     · Measurement types: line (polyline LF) · wall (polyline LF × height = wall SF) · perimeter (closed outline LF) ·
       area (polygon SF; deducts = cut-out polygons; pitch "6/12" → sloped SF) · rect (older takeoffs: two corners) · count (EA) · note.
   The scale-note reader is the same idea as PlanBuilder's planscale.js (parseFraction / parseDim / parseScaleText), written here
   as a plain script so the bid site and the server can load it. Nothing here holds a price. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GCPMCore = api;
})(this, function () {
  'use strict';
  var PT_IN = 72;

  /* ── scales ── */
  var ARCH = [['1/16"=1\'', 1 / 16], ['3/32"=1\'', 3 / 32], ['1/8"=1\'', 1 / 8], ['3/16"=1\'', 3 / 16], ['1/4"=1\'', 1 / 4], ['3/8"=1\'', 3 / 8],
    ['1/2"=1\'', 1 / 2], ['3/4"=1\'', 3 / 4], ['1"=1\'', 1], ['1-1/2"=1\'', 1.5], ['3"=1\'', 3]];
  var ENG = [10, 20, 30, 40, 50, 60, 80, 100];
  var SCALES = ARCH.map(function (a) { return { label: a[0], ppf: a[1] * PT_IN, kind: 'arch' }; })
    .concat(ENG.map(function (f) { return { label: '1"=' + f + '\'', ppf: PT_IN / f, kind: 'eng' }; }));
  function scaleByLabel(lb) { var k = normLabel(lb); for (var i = 0; i < SCALES.length; i++) if (normLabel(SCALES[i].label) === k) return SCALES[i]; return null; }
  function normLabel(s) { return String(s || '').replace(/\s+/g, '').replace(/-0"?$/, '').replace(/'-0"/, "'").toLowerCase(); }

  /* ── text → numbers ── */
  function q(s) { return String(s == null ? '' : s).replace(/[″“”]/g, '"').replace(/[′‘’]/g, "'").replace(/\s+/g, ' ').trim(); }
  function parseFraction(s) {
    var t = String(s).trim().replace(/-/g, ' '), m;
    if ((m = t.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return +m[1] + +m[2] / +m[3];
    if ((m = t.match(/^(\d+)\/(\d+)$/))) return +m[1] / +m[2];
    if (/^\d*\.?\d+$/.test(t)) return +t;
    return NaN;
  }
  /* a length typed by a person → feet: 12' 4 3/8" · 12'-4 3/8" · 12'4" · 12 ft 4 in · 12.5 · 150" · 4 3/8" · 3/8" */
  function parseLen(str) {
    var t = q(str).toLowerCase().replace(/\s*(feet|foot|ft|pies)\b\.?/g, "'").replace(/\s*(inches|inch|in|pulg)\b\.?/g, '"').trim();
    if (!t) return null;
    var m = t.match(/^(\d+(?:\.\d+)?)\s*'\s*-?\s*(?:(\d+(?:\.\d+)?(?:[\s-]+\d+\/\d+)?|\d+\/\d+)\s*"?)?$/);
    if (m) { var inch = m[2] ? parseFraction(m[2].replace(/(\d)-(\d+\/)/, '$1 $2')) : 0; if (!(inch >= 0)) return null; var v = +m[1] + inch / 12; return v > 0 ? v : null; }
    m = t.match(/^(\d+(?:\.\d+)?(?:[\s-]+\d+\/\d+)?|\d+\/\d+)\s*"$/);
    if (m) { var i2 = parseFraction(m[1].replace(/(\d)-(\d+\/)/, '$1 $2')); return i2 > 0 ? i2 / 12 : null; }
    if (/^\d*\.?\d+$/.test(t)) { var x = +t; return x > 0 ? x : null; }
    return null;
  }
  /* every scale note in a sheet's text: [{ ppf, label, std }] (std = one of SCALES). NTS → [] */
  function parseScaleText(text) {
    var t = q(text).toUpperCase(), out = [], m;
    if (isNts(t) && !/\d\s*"\s*=|SCALE\s*:?\s*1\s*:\s*\d/.test(t)) return out;   /* patch PLANTAKEOFF: an NTS detail on a sheet that also has real scales keeps them */
    var re = /(\d+(?:[\s-]\d+\/\d+)?(?:\/\d+)?|\d*\.\d+)\s*"\s*=\s*(\d+)\s*'\s*(?:-?\s*(\d+(?:\s+\d+\/\d+)?)\s*")?/g;
    while ((m = re.exec(t))) {
      var paper = parseFraction(m[1]), ft = +m[2] + (m[3] ? parseFraction(m[3]) / 12 : 0);
      if (paper > 0 && ft > 0) { var ppf = paper * PT_IN / ft; out.push({ ppf: ppf, label: stdLabel(ppf) || q(m[0]), std: !!stdLabel(ppf), at: m.index }); }
    }
    var rr = /SCALE\s*:?\s*1\s*:\s*(\d{1,5})\b/g;   /* patch PLANTAKEOFF: a ratio scale (SCALE: 1:100) */
    while ((m = rr.exec(t))) { var nn = +m[1]; if (nn > 0) out.push({ ppf: PT_IN * 12 / nn, label: '1:' + nn, std: false, at: m.index }); }
    return out;
  }
  function isNts(text) { return /\bN\.?T\.?S\.?(\s|$|[^A-Z])|NOT TO SCALE/.test(q(text).toUpperCase()); }
  /* patch PLANTAKEOFF: is the page a standard plan sheet size? (a PDF shrunk / enlarged when it was saved → its printed scale is off) */
  var SHEETS = [[8.5, 11], [11, 17], [12, 18], [18, 24], [22, 34], [24, 36], [30, 42], [36, 48], [17, 22], [34, 44], [28, 40], [9, 12], [15, 21], [26, 38], [8.27, 11.69], [11.69, 16.54], [16.54, 23.39], [23.39, 33.11], [33.11, 46.81]];
  function sheetSize(wPt, hPt) {
    var a = Math.min(wPt, hPt) / PT_IN, b = Math.max(wPt, hPt) / PT_IN, r = function (v) { return Math.round(v * 10) / 10; };
    var std = SHEETS.some(function (x) { return Math.abs(x[0] - a) / x[0] < 0.015 && Math.abs(x[1] - b) / x[1] < 0.015; });
    return { std: std, label: r(b) + ' × ' + r(a) + ' in', w: r(b), h: r(a) };
  }
  function stdLabel(ppf) { for (var i = 0; i < SCALES.length; i++) if (Math.abs(SCALES[i].ppf - ppf) < 1e-6 * Math.max(1, ppf)) return SCALES[i].label; return ''; }
  /* the scale a sheet's text suggests (the most frequent note; the person confirms it) → { ppf, label, count, all } | null */
  function detectScale(text) {
    var found = parseScaleText(text); if (!found.length) return null;
    var by = {}; found.forEach(function (f) { var k = f.ppf.toFixed(6); (by[k] = by[k] || { ppf: f.ppf, label: f.label, count: 0 }).count++; });
    var list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.count - a.count; });
    return { ppf: list[0].ppf, label: list[0].label, count: list[0].count, all: list };
  }
  /* a sheet number in the title block text (A-101, A1.01, S2, E-3.1) — the last one on the page text wins */
  function sheetNumber(text) {
    var m, re = /\b([ACDEFGLMPSTI]{1,2}-?\d{1,3}(?:\.\d{1,2})?[A-Z]?)\b/g, last = '';
    var t = q(text).toUpperCase(); while ((m = re.exec(t))) last = m[1];
    return last;
  }

  /* ── formatting: feet-inches to 1/8" ── */
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function fmtFtIn(ft) {
    if (!(isFinite(ft))) return '';
    var neg = ft < 0, e = Math.round(Math.abs(ft) * 96);   // eighths of an inch
    var f = Math.floor(e / 96), rest = e - f * 96, inch = Math.floor(rest / 8), frac = rest - inch * 8, fs = '';
    if (frac) { var g = gcd(frac, 8); fs = (frac / g) + '/' + (8 / g); }
    var ins = inch ? inch + (fs ? ' ' + fs : '') : (fs || '0');
    return (neg ? '-' : '') + f + "' " + ins + '"';
  }
  function num(v, d) { var p = Math.pow(10, d == null ? 2 : d); return (Math.round(v * p) / p).toLocaleString('en-US', { maximumFractionDigits: d == null ? 2 : d }); }
  function fmtSf(sf) { return num(sf, 2) + ' sq ft'; }
  function fmtSq(sf) { return num(sf / 100, 2) + ' sq'; }

  /* ── roofs ── pitch "6/12", "6:12", "6" (rise per 12 run) or "26.57°" → factor = slope length / run */
  function parsePitch(p) {
    var t = q(p).toLowerCase(); if (!t) return null; var m;
    if ((m = t.match(/^(\d+(?:\.\d+)?)\s*(?:\/|:|in)\s*(\d+(?:\.\d+)?)$/))) { var r = +m[1], run = +m[2]; return run > 0 ? { rise: r * 12 / run, label: m[1] + '/' + m[2] } : null; }
    if ((m = t.match(/^(\d+(?:\.\d+)?)\s*(?:°|deg)$/))) { var a = +m[1]; return a >= 0 && a < 89 ? { rise: Math.tan(a * Math.PI / 180) * 12, label: m[1] + '°' } : null; }
    if ((m = t.match(/^(\d+(?:\.\d+)?)$/))) { return { rise: +m[1], label: m[1] + '/12' }; }
    return null;
  }
  function pitchFactor(p) { var x = typeof p === 'number' ? { rise: p } : parsePitch(p); return x && x.rise >= 0 ? Math.sqrt(x.rise * x.rise + 144) / 12 : 1; }

  /* ── geometry ── */
  function dist(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
  function pathLen(p) { var t = 0; for (var i = 1; i < p.length; i++) t += dist(p[i - 1], p[i]); return t; }
  function ringLen(p) { return p.length < 2 ? 0 : pathLen(p) + dist(p[p.length - 1], p[0]); }
  function shoelace(p) { var t = 0; for (var i = 0; i < p.length; i++) { var j = (i + 1) % p.length; t += p[i][0] * p[j][1] - p[j][0] * p[i][1]; } return Math.abs(t) / 2; }
  function ring(m) { if (m.type !== 'rect' && m.type !== 'highlight' && m.type !== 'box' && m.type !== 'cloud') return m.pts || []; var a = m.pts[0], b = m.pts[1] || a; return [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]]; }
  function centroid(p) { var x = 0, y = 0; p.forEach(function (q2) { x += q2[0]; y += q2[1]; }); return p.length ? [x / p.length, y / p.length] : [0, 0]; }
  /* hold Shift / ortho: the point snapped to 0 / 45 / 90° from the last one */
  function ortho(a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], ang = Math.atan2(dy, dx), s = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4), d = Math.hypot(dx, dy); return [a[0] + Math.cos(s) * d, a[1] + Math.sin(s) * d]; }

  /* ── one measurement's quantities (ppf = the sheet's scale; none → only counts) ── */
  function measure(m, ppf) {
    if (!m) return {};
    if (m.type === 'count') return { ea: (m.pts || []).length };
    if (+m.ppf > 0) ppf = +m.ppf;   /* patch PLANTAKEOFF: the scale it was measured with (a sheet with several scales) */
    if (isMark(m) || !(ppf > 0)) return {};
    var h = +m.height > 0 ? +m.height : 0, o;
    if (m.type === 'line' || m.type === 'wall') { o = { lf: pathLen(m.pts) / ppf }; if (h) o.wallSf = o.lf * h; return o; }
    if (m.type === 'perimeter') { o = { lf: ringLen(m.pts) / ppf }; if (h) o.wallSf = o.lf * h; return o; }
    var r = ring(m); if (r.length < 3) return {};
    var gross = shoelace(r) / (ppf * ppf), ded = 0;
    (m.deducts || []).forEach(function (d) { if (d && d.length >= 3) ded += shoelace(d) / (ppf * ppf); });
    var net = Math.max(0, gross - ded), f = m.pitch ? pitchFactor(m.pitch) : 1;
    o = { sf: net, grossSf: gross, deductSf: ded, lf: ringLen(r) / ppf };
    if (m.pitch) { o.pitchFactor = f; o.slopedSf = net * f; o.squares = net * f / 100; } else o.squares = net / 100;
    if (+m.depth > 0) o.cy = net * m.depth / 12 / 27;
    if (h) o.wallSf = o.lf * h;
    return o;
  }
  var TOOL_NAMES = { line: 'Linear', wall: 'Wall', perimeter: 'Perimeter', area: 'Area', rect: 'Area', count: 'Count', note: 'Note', highlight: 'Highlight', pen: 'Pen', marker: 'Highlighter', text: 'Text', arrow: 'Arrow', box: 'Box', cloud: 'Cloud' };
  /* ── patch PLANMARK (owner 12/23: "people on bid portal should be able to edit, measure download"): marks on a plan. They have no quantity.
     pen / marker = a freehand line · arrow = [tail, tip] · box / cloud = two corners · text = words at a point (their top left).
     w (line width) and size (letter height) are in the sheet's own units, so a mark keeps its place and size at any zoom and in the PDF. ── */
  var DRAWN = { pen: 1, marker: 1, arrow: 1, box: 1, cloud: 1, text: 1 };
  function isDrawn(m) { return !!(m && DRAWN[m.type]); }
  function isMark(m) { return !!(m && (m.type === 'note' || m.type === 'highlight' || DRAWN[m.type])); }
  function words(m) { return String(m.text || '').replace(/\s*\n\s*/g, ' / '); }
  function listed(m) { return !isDrawn(m) || m.type === 'text' || !!m.note; }   /* a pen line has nothing to say in a list */
  /* the lines that make a mark, as points on the sheet: [{ pts, closed, fill }] (the screen and the PDF draw the same ones) */
  function markLines(m) {
    var p = m.pts || [], w = +m.w > 0 ? +m.w : 2;
    if (m.type === 'pen' || m.type === 'marker') return [{ pts: p.length === 1 ? [p[0], p[0]] : p }];
    if (m.type === 'arrow') {
      var a = p[0], b = p[1] || a, d = dist(a, b); if (!d) return [];
      var ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d, L = Math.min(d * 0.6, w * 6), S = L * 0.5, c = [b[0] - ux * L, b[1] - uy * L];
      return [{ pts: [a, [b[0] - ux * L * 0.8, b[1] - uy * L * 0.8]] }, { pts: [b, [c[0] - uy * S, c[1] + ux * S], [c[0] + uy * S, c[1] - ux * S]], closed: true, fill: true }];
    }
    if (m.type === 'box') return [{ pts: ring(m), closed: true }];
    if (m.type === 'cloud') {   /* small bumps, outward, all the way around */
      var r = ring(m), x0 = Math.min(r[0][0], r[2][0]), x1 = Math.max(r[0][0], r[2][0]), y0 = Math.min(r[0][1], r[2][1]), y1 = Math.max(r[0][1], r[2][1]);
      var B = Math.max(w * 5, Math.min(x1 - x0, y1 - y0) / 5, (x1 - x0 + y1 - y0) / 60), out = [];
      [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].forEach(function (s) {
        var len = Math.hypot(s[2] - s[0], s[3] - s[1]); if (!len) return; var n = Math.max(1, Math.round(len / B)), ang = Math.atan2(s[3] - s[1], s[2] - s[0]), rr = len / n / 2;
        for (var i = 0; i < n; i++) { var f = (i + 0.5) / n, cx = s[0] + (s[2] - s[0]) * f, cy = s[1] + (s[3] - s[1]) * f;
          for (var k = i ? 1 : 0; k <= 8; k++) { var th = ang + Math.PI + Math.PI * k / 8; out.push([cx + Math.cos(th) * rr, cy + Math.sin(th) * rr]); } }
      });
      return [{ pts: out, closed: true }];
    }
    return [];
  }
  /* a freehand line with the points that do not matter taken out (at most `max` left) */
  function thin(pts, tol, max) {
    function sd(p, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, u = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy); }
    function go(t2) { var keep = {}, st = [[0, pts.length - 1]]; keep[0] = keep[pts.length - 1] = 1;
      while (st.length) { var s = st.pop(), bi = -1, bd = t2; for (var i = s[0] + 1; i < s[1]; i++) { var d = sd(pts[i], pts[s[0]], pts[s[1]]); if (d > bd) { bd = d; bi = i; } } if (bi > 0) { keep[bi] = 1; st.push([s[0], bi], [bi, s[1]]); } }
      return pts.filter(function (x, i2) { return keep[i2]; }); }
    if (pts.length < 3) return pts.slice(); var out = go(tol), n = 0; while (out.length > (max || 380) && n++ < 24) { tol *= 1.6; out = go(tol); } return out.slice(0, max || 380);
  }
  /* the main figure of a measurement, for labels and lists */
  function mainText(m, ppf) {
    var x = measure(m, ppf); if (+m.ppf > 0) ppf = +m.ppf;
    if (m.type === 'count') return x.ea + ' EA';
    if (isMark(m)) return '';
    if (!(ppf > 0)) return 'set scale';
    if (m.type === 'line') return fmtFtIn(x.lf) + (x.wallSf ? ' · ' + fmtSf(x.wallSf) : '');
    if (m.type === 'wall') return x.wallSf ? fmtSf(x.wallSf) + ' (' + fmtFtIn(x.lf) + ')' : fmtFtIn(x.lf) + ' · height?';
    if (m.type === 'perimeter') return fmtFtIn(x.lf) + (x.wallSf ? ' · ' + fmtSf(x.wallSf) : '');
    var a = x.slopedSf != null ? x.slopedSf : x.sf;
    return fmtSf(a) + ' · ' + fmtSq(a);
  }

  /* ── totals: per tool (the running totals) and per name + unit (the bid summary; same shape the server always sent) ── */
  function byTool(doc) {
    var t = { line: 0, wall: 0, wallLf: 0, perimeter: 0, area: 0, roof: 0, count: 0, n: 0 };
    (doc && doc.items || []).forEach(function (m) {
      var ppf = doc.pages && doc.pages[m.page] && doc.pages[m.page].ppf, x = measure(m, ppf);
      if (m.type === 'line') t.line += x.lf || 0;
      else if (m.type === 'wall') { t.wall += x.wallSf || 0; t.wallLf += x.lf || 0; }
      else if (m.type === 'perimeter') t.perimeter += x.lf || 0;
      else if (m.type === 'area' || m.type === 'rect') { if (m.pitch) t.roof += x.slopedSf || 0; else t.area += x.sf || 0; }
      else if (m.type === 'count') t.count += x.ea || 0;
      if (!isMark(m)) t.n++;
    });
    return t;
  }
  function totals(docs) {
    if (docs && !Array.isArray(docs)) docs = [docs];
    var g = {}, order = [];
    function add(name, unit, v, note) { if (!(v > 0)) return; var k = name.toLowerCase() + '|' + unit; if (!g[k]) { g[k] = { name: name, unit: unit, qty: 0, n: 0, notes: [] }; order.push(k); } g[k].qty += v; g[k].n++; if (note && g[k].notes.length < 5) g[k].notes.push(String(note).slice(0, 200)); }
    (docs || []).forEach(function (d) { (d && d.items || []).forEach(function (m) {
      var ppf = d.pages && d.pages[m.page] && d.pages[m.page].ppf, x = measure(m, ppf), nm = String(m.name || '').trim() || TOOL_NAMES[m.type] || '';
      if (m.type === 'line') { add(nm, 'LF', x.lf, m.note); add(nm + ' (wall)', 'SF', x.wallSf); }
      else if (m.type === 'wall') { add(nm, 'SF', x.wallSf, m.note); add(nm + ' (length)', 'LF', x.lf); }
      else if (m.type === 'perimeter') { add(nm, 'LF', x.lf, m.note); add(nm + ' (wall)', 'SF', x.wallSf); }
      else if (m.type === 'rect' || m.type === 'area') {
        if (m.pitch) { add(nm, 'SF', x.slopedSf, m.note); add(nm, 'SQ', x.squares); add(nm + ' (plan)', 'SF', x.sf); }
        else add(nm, 'SF', x.sf, m.note);
        add(nm + ' (perimeter)', 'LF', x.lf); add(nm, 'CY', x.cy);
      } else if (m.type === 'count') add(nm, 'EA', x.ea, m.note);
    }); });
    return order.map(function (k) { var x = g[k], p = x.unit === 'EA' ? 1 : 100; return { name: x.name, unit: x.unit, qty: Math.round(x.qty * p) / p, n: x.n, notes: x.notes }; });
  }

  /* ── export: CSV rows and a one-file PDF summary (text only, made here — no library) ── */
  function rows(doc, fileName) {
    var out = [['Plan', 'Sheet', 'Scale', 'Tool', 'Name', 'Quantity', 'Unit', 'Feet-inches', 'Gross SF', 'Deduct SF', 'Pitch', 'Squares', 'Height ft', 'Wall SF', 'Note']];
    (doc.items || []).filter(listed).forEach(function (m) {
      var pg = doc.pages && doc.pages[m.page] || {}, x = measure(m, pg.ppf), main = ['', ''];
      if (m.type === 'count') main = [x.ea, 'EA'];
      else if (m.type === 'line' || m.type === 'perimeter') main = [x.lf, 'LF'];
      else if (m.type === 'wall') main = [x.wallSf != null ? x.wallSf : x.lf, x.wallSf != null ? 'SF' : 'LF'];
      else if (m.type === 'area' || m.type === 'rect') main = [x.slopedSf != null ? x.slopedSf : x.sf, 'SF'];
      else if (isMark(m)) main = ['', m.type];
      var r2 = function (v) { return v == null || v === '' ? '' : Math.round(v * 100) / 100; };
      out.push([fileName || (doc.file && doc.file.name) || '', (pg.sheet || ('Sheet ' + m.page)), pg.label || '', TOOL_NAMES[m.type] || m.type, m.name || '', r2(main[0]), main[1],
        x.lf != null ? fmtFtIn(x.lf) : '', r2(x.grossSf), r2(x.deductSf), m.pitch || '', x.squares != null ? r2(x.squares) : '', m.height || '', r2(x.wallSf), isMark(m) ? words(m) : (m.note || '')]);
    });
    out.push([]); out.push(['TOTALS']);
    totals([doc]).forEach(function (t) { out.push(['', '', '', '', t.name, t.qty, t.unit]); });
    return out;
  }
  function csv(doc, fileName) { return rows(doc, fileName).map(function (r) { return r.map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n'); }
  /* a plain PDF (Letter, Helvetica): title, the totals per tool, the totals by name, every measurement */
  function pdfSummary(doc, opt) {
    opt = opt || {};
    var lines = [], t = byTool(doc);
    lines.push(['B', 'Plan takeoff — ' + (opt.fileName || (doc.file && doc.file.name) || 'plan')]);
    if (opt.who) lines.push(['', opt.who]);
    lines.push(['', 'Made ' + (opt.date || new Date().toISOString().slice(0, 10)) + ' · lengths to the nearest 1/8 inch · 1 square = 100 sq ft']);
    lines.push(['', '']); lines.push(['B', 'Totals by tool']);
    if (t.line) lines.push(['', 'Linear: ' + fmtFtIn(t.line) + '  (' + num(t.line) + ' LF)']);
    if (t.perimeter) lines.push(['', 'Perimeter: ' + fmtFtIn(t.perimeter) + '  (' + num(t.perimeter) + ' LF)']);
    if (t.area) lines.push(['', 'Area: ' + fmtSf(t.area) + '  (' + fmtSq(t.area) + ')']);
    if (t.roof) lines.push(['', 'Roof (pitch adjusted): ' + fmtSf(t.roof) + '  (' + fmtSq(t.roof) + ')']);
    if (t.wall) lines.push(['', 'Wall area: ' + fmtSf(t.wall) + '  (' + num(t.wallLf) + ' LF of wall)']);
    if (t.count) lines.push(['', 'Count: ' + t.count + ' EA']);
    lines.push(['', '']); lines.push(['B', 'Totals by name']);
    totals([doc]).forEach(function (r) { lines.push(['', r.name + ': ' + num(r.qty) + ' ' + r.unit]); });
    lines.push(['', '']); lines.push(['B', 'Every measurement']);
    (doc.items || []).filter(listed).forEach(function (m, i) {
      var pg = doc.pages && doc.pages[m.page] || {};
      lines.push(['', (i + 1) + '. ' + (pg.sheet || 'Sheet ' + m.page) + ' · ' + (TOOL_NAMES[m.type] || m.type) + (m.name ? ' · ' + m.name : '') + ' · ' + (isMark(m) ? words(m) : mainText(m, pg.ppf)) + (pg.label ? ' · ' + pg.label : '') + (m.pitch ? ' · pitch ' + m.pitch : '')]);
      if (m.note) lines.push(['', '      ' + m.note]);
    });
    return makePdf(lines);
  }
  function pdfEsc(s) { return String(s).replace(/[^\x20-\x7e]/g, function (c) { var map = { '—': '-', '–': '-', '·': '-', '’': "'", '“': '"', '”': '"', '″': '"', '′': "'", '°': ' deg' }; return map[c] || '?'; }).replace(/([\\()])/g, '\\$1'); }
  function wrap(s, n) { var out = [], t = String(s); while (t.length > n) { var k = t.lastIndexOf(' ', n); if (k < 20) k = n; out.push(t.slice(0, k)); t = '      ' + t.slice(k).trim(); } out.push(t); return out; }
  function makePdf(lines) {
    var flat = []; lines.forEach(function (l) { wrap(l[1], l[0] === 'B' ? 70 : 95).forEach(function (w) { flat.push([l[0], w]); }); });
    var per = 52, pages = []; for (var i = 0; i < flat.length || i === 0; i += per) pages.push(flat.slice(i, i + per));
    var objs = [], kids = [];
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    pages.forEach(function (pl, k) {
      var y = 750, s = 'BT\n';
      pl.forEach(function (l) { s += (l[0] === 'B' ? '/F2 13 Tf' : '/F1 10 Tf') + '\n1 0 0 1 50 ' + y + ' Tm\n(' + pdfEsc(l[1]) + ') Tj\n'; y -= l[0] === 'B' ? 18 : 13.5; });
      s += '/F1 8 Tf\n1 0 0 1 50 30 Tm\n(Page ' + (k + 1) + ' of ' + pages.length + ') Tj\nET';
      var cn = 5 + k * 2, pn = 6 + k * 2;
      objs[cn] = '<< /Length ' + s.length + ' >>\nstream\n' + s + '\nendstream';
      objs[pn] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + cn + ' 0 R >>';
      kids.push(pn + ' 0 R');
    });
    objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + kids.length + ' >>';
    var out = '%PDF-1.4\n', offs = [];
    for (var n = 1; n < objs.length; n++) { offs[n] = out.length; out += n + ' 0 obj\n' + objs[n] + '\nendobj\n'; }
    var xref = out.length; out += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n';
    for (var n2 = 1; n2 < objs.length; n2++) out += String(offs[n2]).padStart(10, '0') + ' 00000 n \n';
    out += 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    return out;
  }

  /* ── patch PLANTAKEOFF: the sub's own material list + "my notes only" (their numbers — nothing worked out or priced here) ── */
  /* a measurement → a material-list row: length → LF, area → SF (roof: sloped SF), wall → SF, count → EA */
  function toRow(m, ppf, fileName, sheet) {
    var x = measure(m, ppf), q2 = null, u = '';
    if (m.type === 'count') { q2 = x.ea; u = 'EA'; }
    else if (m.type === 'line' || m.type === 'perimeter') { q2 = x.lf; u = 'LF'; }
    else if (m.type === 'wall') { q2 = x.wallSf != null ? x.wallSf : x.lf; u = x.wallSf != null ? 'SF' : 'LF'; }
    else if (m.type === 'area' || m.type === 'rect') { q2 = x.slopedSf != null ? x.slopedSf : x.sf; u = 'SF'; }
    if (q2 == null || !(q2 >= 0)) return null;
    return { item: String(m.name || '').trim() || TOOL_NAMES[m.type] || '', qty: Math.round(q2 * 100) / 100, unit: u, waste: 0, notes: m.note || '',
      src: { file: fileName || '', page: m.page || 1, mid: m.id || '', label: (sheet || ('Sheet ' + (m.page || 1))) } };
  }
  function withWaste(r) { var q3 = +r.qty || 0, w = +r.waste || 0; return Math.round(q3 * (1 + w / 100) * 100) / 100; }
  function listRows(list) {
    var out = [['Item / material', 'Quantity', 'Unit', 'Waste %', 'Quantity with waste', 'Notes', 'Plan file', 'Sheet', 'Page']];
    (list && list.rows || []).forEach(function (r) { var sr = r.src || {}; out.push([r.item || '', r.qty == null ? '' : r.qty, r.unit || '', r.waste || 0, withWaste(r), r.notes || '', sr.file || '', sr.label || '', sr.file ? (sr.page || '') : '']); });
    if (list && list.notes) { out.push([]); out.push(['Job notes']); String(list.notes).split('\n').forEach(function (l) { out.push([l]); }); }
    return out;
  }
  function toCsv(rs) { return rs.map(function (r) { return r.map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n'); }
  function listCsv(list) { return toCsv(listRows(list)); }
  function listLines(list, opt) {
    opt = opt || {}; var lines = [];
    lines.push(['B', (opt.title || 'My material list') + (opt.job ? ' — ' + opt.job : '')]);
    if (opt.who) lines.push(['', opt.who]);
    lines.push(['', 'Made ' + (opt.date || new Date().toISOString().slice(0, 10)) + ' · ' + (opt.sub || 'your own quantities (waste % added where you set it)')]);
    lines.push(['', '']);
    (list && list.rows || []).forEach(function (r, i) { var sr = r.src || {};
      lines.push(['', (i + 1) + '. ' + (r.item || '(no name)') + ': ' + num(+r.qty || 0) + ' ' + (r.unit || '') + (+r.waste ? '  + ' + r.waste + '% waste = ' + num(withWaste(r)) + ' ' + (r.unit || '') : '')]);
      if (sr.file) lines.push(['', '      from ' + sr.file + ' · ' + (sr.label || ('page ' + sr.page))]);
      if (r.notes) lines.push(['', '      ' + r.notes]); });
    if (!(list && list.rows || []).length) lines.push(['', '(nothing on the list yet)']);
    if (list && list.notes) { lines.push(['', '']); lines.push(['B', 'Job notes']); String(list.notes).split('\n').forEach(function (l) { lines.push(['', l]); }); }
    return lines;
  }
  function listPdf(list, opt) { return makePdf(listLines(list, opt)); }
  /* every note / markup / measurement of theirs on the job's plan files, without the sheets */
  function notesRows(docs) {
    var out = [['Plan file', 'Sheet', 'Page', 'Kind', 'Label', 'Quantity', 'Unit', 'Text / notes']];
    (docs || []).forEach(function (d) { (d && d.items || []).filter(listed).forEach(function (m) {
      var pg = d.pages && d.pages[m.page] || {}, x = toRow(m, pg.ppf, '', ''), txt = isMark(m) ? words(m) : '';
      out.push([(d.file && d.file.name) || '', pg.sheet || ('Sheet ' + m.page), m.page, TOOL_NAMES[m.type] || m.type, m.name || '', x ? x.qty : '', x ? x.unit : '', [txt, m.note || ''].filter(Boolean).join(' — ')]);
    }); });
    return out;
  }
  function notesCsv(docs) { return toCsv(notesRows(docs)); }
  function notesPdf(docs, list, opt) {
    opt = opt || {}; var lines = [['B', (opt.title || 'My plan notes') + (opt.job ? ' — ' + opt.job : '')]];
    if (opt.who) lines.push(['', opt.who]);
    lines.push(['', 'Made ' + (opt.date || new Date().toISOString().slice(0, 10)) + ' · ' + (opt.sub || 'your notes, markups and measurements (no plan sheets)')]);
    var any = false;
    (docs || []).forEach(function (d) { var its = (d && d.items || []).filter(listed); if (!its.length) return; any = true;
      lines.push(['', '']); lines.push(['B', (d.file && d.file.name) || 'Plan']);
      its.slice().sort(function (a, b) { return (a.page || 0) - (b.page || 0); }).forEach(function (m) {
        var pg = d.pages && d.pages[m.page] || {}, txt = isMark(m) ? words(m) : mainText(m, pg.ppf);
        lines.push(['', (pg.sheet || 'Sheet ' + m.page) + ' (page ' + m.page + ') · ' + (TOOL_NAMES[m.type] || m.type) + (m.name ? ' · ' + m.name : '') + (txt ? ' · ' + txt : '') + (pg.label && !isMark(m) ? ' · ' + pg.label : '')]);
        if (m.note) lines.push(['', '      ' + m.note]);
      }); });
    if (!any) { lines.push(['', '']); lines.push(['', '(no notes or measurements yet)']); }
    if (list && list.notes) { lines.push(['', '']); lines.push(['B', 'Job notes']); String(list.notes).split('\n').forEach(function (l) { lines.push(['', l]); }); }
    return makePdf(lines);
  }

  return { isMark: isMark, isDrawn: isDrawn, listed: listed, markLines: markLines, thin: thin, isNts: isNts, sheetSize: sheetSize, toRow: toRow, withWaste: withWaste, listRows: listRows, listCsv: listCsv, listLines: listLines, listPdf: listPdf, notesRows: notesRows, notesCsv: notesCsv, notesPdf: notesPdf,
    PT_IN: PT_IN, SCALES: SCALES, scaleByLabel: scaleByLabel, stdLabel: stdLabel, parseFraction: parseFraction, parseLen: parseLen, parseScaleText: parseScaleText,
    detectScale: detectScale, sheetNumber: sheetNumber, fmtFtIn: fmtFtIn, fmtSf: fmtSf, fmtSq: fmtSq, num: num, parsePitch: parsePitch, pitchFactor: pitchFactor,
    dist: dist, pathLen: pathLen, ringLen: ringLen, shoelace: shoelace, ring: ring, centroid: centroid, ortho: ortho, measure: measure, mainText: mainText,
    TOOL_NAMES: TOOL_NAMES, byTool: byTool, totals: totals, rows: rows, csv: csv, pdfSummary: pdfSummary, makePdf: makePdf };
});
