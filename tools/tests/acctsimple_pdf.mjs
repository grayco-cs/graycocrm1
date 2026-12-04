// acctsimple_pdf.mjs — a tiny, valid one-page PDF with plain text lines (no compression), for test_ACCTSIMPLE*. Made-up data only.
export function pdfOf(lines){
  const esc = t => String(t).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const body = 'BT /F1 10 Tf 40 760 Td 14 TL\n' + lines.map(l => '(' + esc(l) + ') Tj 0 -14 Td').join('\n') + '\nET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    '<< /Length ' + Buffer.byteLength(body) + ' >>\nstream\n' + body + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out)); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const x = Buffer.byteLength(out);
  out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF\n';
  return Buffer.from(out, 'latin1');
}
/* an ABC-style supplier statement (made up) */
export const ABC_STMT = ['ABC Supply Co', '100 Supply Way, Memphis TN', 'STATEMENT', 'Statement Date: 11/30/2026', 'Account No: 445566', 'Balance Forward 0.00',
  'Date Invoice # PO Ship To Amount', '11/02/2026 2345678-00 T601 100 Demo St 412.50', '11/09/2026 2345690-00 B202 200 Demo Ave 220.10', '11/16/2026 2345701-00 D404 5 Shore Rd 135.00',
  '11/23/2026 2345777-00 ZZ999 77 Nowhere Ln 99.99', 'Current 867.59 1-30 0.00 31-60 0.00 Over 90 0.00', 'Amount Due $867.59', 'Please remit to ABC Supply Co'];
/* a QuickBooks invoice (GrayCo's own, as QuickBooks prints it; made up) */
export const QB_INV = ['Demo Builders LLC', '9 Office Pkwy, Memphis TN', 'INVOICE', 'BILL TO', 'Pat Demo', '100 Demo St', 'Memphis, TN 38101', 'INVOICE # 1047', 'DATE 11/28/2026', 'DUE DATE 12/28/2026', 'TERMS Net 30',
  'DATE ACTIVITY DESCRIPTION AMOUNT', '11/28/2026 Services Kitchen draw 3 1,200.00', 'TOTAL $1,200.00', 'BALANCE DUE $1,200.00'];
