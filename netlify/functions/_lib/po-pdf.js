/* ============================================================================
   GrayCo — THE PURCHASE ORDER AS A PDF (patch POPAPER).   netlify/functions/_lib/po-pdf.js
   build(model) → Buffer. model = _lib/popaper.js model() (supplier copy or internal copy). Same small dependency-free writer as the
   invoice PDF (_lib/invoice-pdf.js: Helvetica, WinAnsi, the logo from _lib/logo-wide.js). Letter size, dark ink — no navy.
   ========================================================================== */
'use strict';
const IP = require('./invoice-pdf.js');
const LOGO = require('./logo-wide.js');
const P = require('./popaper.js');
const width = IP.width, clean = IP.clean, usd = IP.usd;
function str(t){ return '(' + clean(t).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)') + ')'; }
function wrap(t, size, maxW, bold){
  const words = clean(t).split(' '), out = []; let cur = '';
  words.forEach(function(w){
    const tryL = cur ? cur + ' ' + w : w;
    if (width(tryL, size, bold) <= maxW) { cur = tryL; return; }
    if (cur) out.push(cur);
    while (width(w, size, bold) > maxW && w.length > 1) { let k = w.length; while (k > 1 && width(w.slice(0, k), size, bold) > maxW) k--; out.push(w.slice(0, k)); w = w.slice(k); }
    cur = w;
  });
  if (cur) out.push(cur);
  return out.length ? out : [''];
}

function build(m){
  const PW = 612, PH = 792, L = 44, R = 568;
  const INK = '0.122 0.161 0.216', MUTED = '0.420 0.447 0.502', GOLD = '0.831 0.627 0.090', AMBER = '0.706 0.325 0.035', SHADE = '0.961 0.945 0.910';
  const pages = []; let ops = [];
  function text(x, y, t, size, bold, color){ ops.push('BT ' + (color || INK) + ' rg /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Td ' + str(t) + ' Tj ET'); }
  function textR(x, y, t, size, bold, color){ text(x - width(clean(t), size, bold), y, t, size, bold, color); }
  function centered(y, t, size, bold, color){ text((PW - width(clean(t), size, bold)) / 2, y, t, size, bold, color); }
  function rect(x, y, w, h, color){ ops.push(color + ' rg ' + x + ' ' + y + ' ' + w + ' ' + h + ' re f'); }
  function line(x1, y1, x2, y2, color, wd){ ops.push((color || MUTED) + ' RG ' + (wd || 0.6) + ' w ' + x1 + ' ' + y1 + ' m ' + x2 + ' ' + y2 + ' l S'); }
  function foot(){ text(L, 22, m.company.name + '  \xb7  PO ' + m.no + '  \xb7  ' + m.copyLabel + '  \xb7  page ' + (pages.length + 1), 7.5, false, MUTED); }
  function newPage(){ if (ops.length) { foot(); pages.push(ops.join('\n')); } ops = []; }

  /* header */
  ops.push('q 83 0 0 50 ' + ((PW - 83) / 2).toFixed(1) + ' ' + (PH - 80) + ' cm /Im1 Do Q');
  centered(PH - 97, m.company.name, 15, true);
  centered(PH - 110, [m.company.address, m.company.phone, m.company.email].filter(Boolean).join('  \xb7  '), 8.5, false, MUTED);
  if (m.company.licenses) centered(PH - 122, m.company.licenses, 8, false, MUTED);
  line(L, PH - 130, R, PH - 130, GOLD, 1.5);
  text(L, PH - 152, 'PURCHASE ORDER  ' + m.no, 15, true);
  const cl = m.copyLabel; rect(R - width(cl, 8, true) - 12, PH - 157, width(cl, 8, true) + 12, 16, m.copy === 'internal' ? '0.996 0.953 0.780' : SHADE); textR(R - 6, PH - 152, cl, 8, true, m.copy === 'internal' ? AMBER : INK);

  /* blocks */
  let y = PH - 178;
  if (m.status === 'draft' && m.blockers.length) { wrap('DRAFT - not sendable yet: ' + m.blockers.join(' '), 9, R - L, true).forEach(function(t){ text(L, y, t, 9, true, AMBER); y -= 12; }); y -= 4; }
  const col2 = 318;
  function block(x, yy, title, rows, w){ text(x, yy, title, 7.5, true, MUTED); yy -= 13; rows.forEach(function(r){ wrap(r[0], 9.5, w, r[1]).forEach(function(t){ text(x, yy, t, 9.5, r[1], r[2]); yy -= 12; }); }); return yy; }
  const sup = [[m.supplier.name, true]].concat([m.supplier.contact ? 'Attn: ' + m.supplier.contact : '', m.supplier.address, m.supplier.phone, m.supplier.email].filter(Boolean).map(function(x){ return [x, false]; }));
  const det = [['PO #: ' + m.no, true], ['Date: ' + P.niceDate(m.date), false], [m.neededBy ? 'Needed by: ' + P.niceDate(m.neededBy) : 'Needed by: enter date', !!m.neededBy, m.neededBy ? null : AMBER], ['Status: ' + m.statusLabel, false]];
  if (m.shipTo.jobPo) det.push(['Job PO: ' + m.shipTo.jobPo, false]);
  let a = block(L, y, 'SUPPLIER', sup, 250), b = block(col2, y, 'PO DETAILS', det, 250);
  y = Math.min(a, b) - 8;
  a = block(L, y, 'SHIP TO (JOB SITE)', [[m.shipTo.job, true], [m.shipTo.address || 'enter address', false, m.shipTo.address ? null : AMBER]], 250);
  b = block(col2, y, 'CONTACT ON SITE', [[m.site.name || 'enter name', !!m.site.name, m.site.name ? null : AMBER], [m.site.phone || (m.company.phone ? 'Office ' + m.company.phone : ''), false]], 250);
  y = Math.min(a, b) - 10;

  /* lines */
  const cQty = L + 52, cUnit = L + 60, cDesc = L + 100, cSheet = m.priced ? 372 : 470, cPrice = 486, cExt = R - 6;
  const descW = (m.priced ? cSheet : cSheet) - cDesc - 8;
  function head(){
    rect(L, y - 6, R - L, 20, SHADE);
    text(L + 6, y, '#', 8.5, true); textR(cQty, y, 'QTY', 8.5, true); text(cUnit, y, 'UNIT', 8.5, true); text(cDesc, y, 'DESCRIPTION / SPEC', 8.5, true); text(cSheet, y, 'SHEET', 8.5, true);
    if (m.priced) { textR(cPrice + 30, y, m.copy === 'internal' ? 'UNIT COST' : 'AGREED', 8.5, true); textR(cExt, y, 'EXT.', 8.5, true); }
    y -= 22;
  }
  head();
  m.items.forEach(function(r){
    const d = wrap(r.desc, 9.5, descW), sp = r.spec ? wrap(r.spec, 8, descW) : [], sh = wrap(r.sheet || '', 8, (m.priced ? cPrice - 30 : R) - cSheet - 4);
    const hgt = d.length * 12 + sp.length * 10 + 6;
    if (y - hgt < 170) { newPage(); y = PH - 60; head(); }
    text(L + 6, y, String(r.n), 9.5, false, MUTED);
    if (r.qty == null) textR(cQty, y, 'enter qty', 9, true, AMBER); else textR(cQty, y, String(r.qty), 9.5, true);
    text(cUnit, y, r.unit || '', 9.5);
    sh.forEach(function(t, i){ text(cSheet, y - i * 10, t, 8, false, MUTED); });
    if (m.priced) { if (r.price == null) textR(cPrice + 30, y, m.copy === 'internal' ? 'enter cost' : '-', 8.5, false, AMBER); else textR(cPrice + 30, y, usd(r.price), 9.5); if (r.ext != null) textR(cExt, y, usd(r.ext), 9.5); }
    let yy = y; d.forEach(function(t){ text(cDesc, yy, t, 9.5); yy -= 12; }); sp.forEach(function(t){ text(cDesc, yy + 1, t, 8, false, MUTED); yy -= 10; });
    y = yy - 4; line(L, y + 8, R, y + 8, '0.90 0.90 0.88', 0.5);
  });
  if (m.total) { y -= 6; textR(R - 6, y, (m.copy === 'internal' ? 'PO total (internal cost, counts as Committed): ' : 'Total at agreed prices: ') + usd(m.total.amount) + (m.total.incomplete ? ' (some lines have no price)' : ''), 10.5, true); y -= 18; }

  /* tax, notes, terms, signatures */
  function para(title, body, size, bold, color){ if (y < 150) { newPage(); y = PH - 60; } if (title) { text(L, y, title, 7.5, true, MUTED); y -= 12; } wrap(body, size, R - L, bold).forEach(function(t){ text(L, y, t, size, bold, color); y -= size + 3; }); y -= 4; }
  if (m.taxNote) { y -= 2; para('', m.taxNote, 9.5, true, AMBER); }
  if (m.notes) para('NOTES', m.notes, 9.5, false);
  if (y < 200) { newPage(); y = PH - 60; }
  text(L, y, 'TERMS', 7.5, true, MUTED); y -= 12;
  m.terms.forEach(function(t, i){ wrap((i + 1) + '. ' + t, 8.5, R - L, false).forEach(function(x){ text(L, y, x, 8.5, false); y -= 11; }); });
  if (y < 110) { newPage(); y = PH - 60; }
  y = Math.min(y - 30, 120);
  if (m.approval.by) text(L, y + 10, 'Approved by ' + m.approval.by + (m.approval.at ? ' on ' + P.niceDate(m.approval.at) : ''), 9, true, '0.024 0.373 0.275');
  line(L, y, L + 240, y, MUTED, 0.8); line(col2, y, R, y, MUTED, 0.8);
  text(L, y - 11, 'Authorized for ' + m.company.name + ' - signature / date', 8, false, MUTED);
  text(col2, y - 11, 'Accepted by supplier - signature / date', 8, false, MUTED);
  newPage();

  /* assemble (the invoice writer's layout) */
  const objs = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  objs[5] = '<< /Producer (GrayCo CRM) /Title ' + str('Purchase order ' + m.no) + ' >>';
  const img = Buffer.from(LOGO.jpegBase64, 'base64');
  objs[6] = { head: '<< /Type /XObject /Subtype /Image /Width ' + LOGO.W + ' /Height ' + LOGO.H + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.length + ' >>\nstream\n', bin: img, tail: '\nendstream' };
  const kids = [];
  pages.forEach(function(c, i){
    const pn = 7 + i * 2, cn = pn + 1; kids.push(pn + ' 0 R');
    objs[pn] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 6 0 R >> >> /Contents ' + cn + ' 0 R >>';
    objs[cn] = '<< /Length ' + Buffer.byteLength(c, 'latin1') + ' >>\nstream\n' + c + '\nendstream';
  });
  objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + kids.length + ' >>';
  const parts = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')]; let len = parts[0].length;
  const put = function(bf){ parts.push(bf); len += bf.length; };
  const offs = [];
  for (let n = 1; n < objs.length; n++) {
    offs[n] = len; const o = objs[n];
    if (o && typeof o === 'object') { put(Buffer.from(n + ' 0 obj\n' + o.head, 'latin1')); put(o.bin); put(Buffer.from(o.tail + '\nendobj\n', 'latin1')); }
    else put(Buffer.from(n + ' 0 obj\n' + o + '\nendobj\n', 'latin1'));
  }
  const xref = len; let out = 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n';
  for (let n = 1; n < objs.length; n++) out += String(offs[n]).padStart(10, '0') + ' 00000 n \n';
  out += 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R /Info 5 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  put(Buffer.from(out, 'latin1'));
  return Buffer.concat(parts);
}
module.exports = { build: build };
