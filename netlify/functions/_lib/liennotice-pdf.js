/* ============================================================================
   GrayCo — THE LIEN NOTICE AS A PRINT-READY PDF (patch LIENNOTICE).   netlify/functions/_lib/liennotice-pdf.js
   build({ company: { legalName, address, phone, licenses, email }, text, title }) → Buffer. Letter size, Helvetica, dark ink (no navy),
   the logo, the company letterhead from the company settings, the notice text exactly as the PM approved it (a paragraph that starts
   with **…** prints bold), a page number on every page. For certified mail / recording — the same small dependency-free writer as the
   invoice and PO PDFs (_lib/invoice-pdf.js, _lib/po-pdf.js).
   ========================================================================== */
'use strict';
const IP = require('./invoice-pdf.js');
const LOGO = require('./logo-wide.js');
const width = IP.width, clean = IP.clean;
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
  m = m || {}; const co = m.company || {};
  const PW = 612, PH = 792, L = 60, R = 552, INK = '0.122 0.161 0.216', MUTED = '0.420 0.447 0.502', GOLD = '0.831 0.627 0.090';
  const pages = []; let ops = [];
  function text(x, y, t, size, bold, color){ ops.push('BT ' + (color || INK) + ' rg /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Td ' + str(t) + ' Tj ET'); }
  function centered(y, t, size, bold, color){ text((PW - width(clean(t), size, bold)) / 2, y, t, size, bold, color); }
  function line(x1, y1, x2, y2, color, wd){ ops.push((color || MUTED) + ' RG ' + (wd || 0.6) + ' w ' + x1 + ' ' + y1 + ' m ' + x2 + ' ' + y2 + ' l S'); }
  function foot(){ text(L, 30, String(co.legalName || 'GrayCo Construction Services, LLC') + '  \xb7  page ' + (pages.length + 1), 7.5, false, MUTED); }
  function newPage(){ foot(); pages.push(ops.join('\n')); ops = []; }
  /* letterhead (company settings) */
  ops.push('q 83 0 0 50 ' + ((PW - 83) / 2).toFixed(1) + ' ' + (PH - 84) + ' cm /Im1 Do Q');
  centered(PH - 100, String(co.legalName || 'GrayCo Construction Services, LLC'), 13, true);
  centered(PH - 113, [co.address, co.phone, co.email].filter(Boolean).join('  \xb7  '), 8.5, false, MUTED);
  if (co.licenses) centered(PH - 125, co.licenses, 8, false, MUTED);
  line(L, PH - 133, R, PH - 133, GOLD, 1.2);
  let y = PH - 158;
  String(m.text || '').replace(/\r\n?/g, '\n').split(/\n{2,}/).forEach(function(par){
    const bold = /^\s*\*\*/.test(par), body = par.replace(/\*\*/g, '');
    body.split('\n').forEach(function(ln){
      wrap(ln, 10.5, R - L, bold).forEach(function(t){ if (y < 60) { newPage(); y = PH - 60; } text(L, y, t, 10.5, bold); y -= 14; });
    });
    y -= 8;
  });
  newPage();
  const objs = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  objs[5] = '<< /Producer (GrayCo CRM) /Title ' + str(m.title || 'Notice') + ' >>';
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
