// payapp_pdf.mjs — made-up pay application papers for the tests (a tiny PDF with its own words, no library)
export function pdf(lines){
  const esc = t => String(t).replace(/[\\()]/g, m => '\\' + m);
  const c = 'BT /F1 10 Tf 40 760 Td 14 TL ' + lines.map(l => '(' + esc(l) + ') Tj T*').join(' ') + ' ET';
  const o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${c.length}>>\nstream\n${c}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let t = '%PDF-1.4\n'; const at = []; o.forEach((x, i) => { at.push(t.length); t += `${i + 1} 0 obj\n${x}\nendobj\n`; });
  const x = t.length; t += `xref\n0 ${o.length + 1}\n0000000000 65535 f \n` + at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(t, 'latin1');
}
const m = v => '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/* the words of one application: { n, from, to, contract, cos, completed, retainage, previous, due } */
export function words(a){
  const ctd = a.contract + (a.cos || 0);
  return ['APPLICATION AND CERTIFICATE FOR PAYMENT', 'TO OWNER: Made Up General Contractors', 'PROJECT: Made-up school gym', 'APPLICATION NO: ' + a.n, 'APPLICATION DATE: ' + a.to, 'PERIOD FROM ' + a.from + ' TO ' + a.to,
    '1. ORIGINAL CONTRACT SUM ' + m(a.contract), '2. Net change by Change Orders ' + m(a.cos || 0), '3. CONTRACT SUM TO DATE (Line 1 + 2) ' + m(ctd), '4. TOTAL COMPLETED & STORED TO DATE (Column G) ' + m(a.completed),
    '5. RETAINAGE: 10% of Completed Work', 'Total Retainage ' + m(a.retainage), '6. TOTAL EARNED LESS RETAINAGE ' + m(a.completed - a.retainage), '7. LESS PREVIOUS CERTIFICATES FOR PAYMENT ' + m(a.previous),
    '8. CURRENT PAYMENT DUE ' + m(a.due), '9. BALANCE TO FINISH, INCLUDING RETAINAGE (Line 3 less Line 6) ' + m(ctd - a.completed + a.retainage)];
}
export const payAppPdf = a => pdf(words(a));
/* a year on one job: contract 100,000 + a 10,000 change order in number 4, 10 % held, 1 and 2 the same size, number 6 gives the retainage back */
export const YEAR = (() => {
  const C = 100000, done = [20000, 40000, 55000, 80000, 110000, 110000], ends = ['02-28', '04-30', '06-30', '08-31', '10-31', '12-31'], from = ['02-01', '04-01', '06-01', '08-01', '10-01', '12-01']; let prev = 0;
  return done.map((d, i) => { const ret = i === 5 ? 0 : d / 10, a = { n: i + 1, from: '2027-' + from[i], to: '2027-' + ends[i], contract: C, cos: i >= 3 ? 10000 : 0, completed: d, retainage: ret, previous: prev, due: d - ret - prev }; prev += a.due; return a; });
})();
