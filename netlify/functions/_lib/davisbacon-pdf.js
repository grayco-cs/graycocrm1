/* ============================================================================
   GrayCo — DAVIS-BACON PAYROLL PAPERS AS PDF (patch DAVIS, owner 12/23).   netlify/functions/_lib/davisbacon-pdf.js

   build({ docs: [...], title }) → Buffer. The wording and the page layout of the packet GrayCo hands in today:
     { t: 'payroll' }    Certified Payroll (WH-347 format), landscape: letterhead, employer, prime, payroll no., week, project, contract / wage
                         determination no., the worker table (O and S lines), 8 workers a page. blank: true = empty rows to fill in by hand
     { t: 'statement' }  Statement of Compliance (29 CFR Part 3)
     { t: 'waiver' }     Conditional Waiver and Release of Lien – Progress Payment, for the week
     { t: 'db3' }        Form DB-3 Worker Classification and Wage Rate Acknowledgment, one worker
     { t: 'cover' }      the list in front of a packet that goes out with a bill
   Pages are drawn from the saved numbers, so one PDF can hold several weeks and subs. Same dependency-free writer as invoice-pdf.js /
   liennotice-pdf.js (Helvetica, the logo, dark ink, no navy). Nothing here reads or sends anything.
   ========================================================================== */
'use strict';
const IP = require('./invoice-pdf.js');
const LOGO = require('./logo-wide.js');
const C = require('../../../davisbacon-core.js');
const width = IP.width, clean = IP.clean;
const s = C.s, INK = '0.10 0.12 0.15', MUTED = '0.38 0.41 0.46', LINE = '0.45 0.48 0.53', HEAD = '0.93 0.93 0.91', GOLD = '0.831 0.627 0.090';
const LEGAL = 'GrayCo Construction Services, LLC';
function str(t){ return '(' + clean(t).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)') + ')'; }
function wrap(t, size, maxW, bold){
  const words = clean(t).split(' '), out = []; let cur = '';
  words.forEach(function(w){
    const tryL = cur ? cur + ' ' + w : w; if (width(tryL, size, bold) <= maxW) { cur = tryL; return; }
    if (cur) out.push(cur);
    while (width(w, size, bold) > maxW && w.length > 1) { let k = w.length; while (k > 1 && width(w.slice(0, k), size, bold) > maxW) k--; out.push(w.slice(0, k)); w = w.slice(k); }
    cur = w;
  });
  if (cur) out.push(cur); return out.length ? out : [''];
}
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function longDate(d){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(d)); return m ? MON[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] : ''; }
function nth(n){ n = +n; return n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'th', 'th'][n % 10]); }
function m2(v){ return (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function h2(v){ const n = Number(v) || 0; return n ? String(Math.round(n * 100) / 100) : ''; }

/* one page to draw on: PW x PH, helpers with y from the top */
function Page(PW, PH, foot){
  const ops = [], P = { PW: PW, PH: PH, ops: ops, foot: foot || '' };
  P.text = function(x, y, t, size, bold, color){ if (s(t) === '') return; ops.push('BT ' + (color || INK) + ' rg /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + x.toFixed(2) + ' ' + (PH - y).toFixed(2) + ' Td ' + str(t) + ' Tj ET'); };
  P.mid = function(x, w, y, t, size, bold, color){ const c = clean(t); P.text(x + Math.max(0, (w - width(c, size, bold)) / 2), y, t, size, bold, color); };
  P.right = function(x2, y, t, size, bold, color){ P.text(x2 - width(clean(t), size, bold), y, t, size, bold, color); };
  P.fit = function(x, w, y, t, size, bold){ let z = size; while (z > 4.5 && width(clean(t), z, bold) > w) z -= 0.25; P.mid(x, w, y, t, z, bold); };
  P.line = function(x1, y1, x2, y2, wd, color){ ops.push((color || LINE) + ' RG ' + (wd || 0.6) + ' w ' + x1.toFixed(2) + ' ' + (PH - y1).toFixed(2) + ' m ' + x2.toFixed(2) + ' ' + (PH - y2).toFixed(2) + ' l S'); };
  P.box = function(x, y, w, h, fill){ ops.push((fill ? fill + ' rg ' : '') + LINE + ' RG 0.5 w ' + x.toFixed(2) + ' ' + (PH - y - h).toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re ' + (fill ? 'B' : 'S')); };
  P.tick = function(x, y, on, z){ z = z || 9; P.ops.push(INK + ' RG 0.9 w ' + x.toFixed(2) + ' ' + (PH - y).toFixed(2) + ' ' + z + ' ' + z + ' re S'); if (on) { P.line(x + 1.5, y - 1.5, x + z - 1.5, y - z + 1.5, 1.4, INK); P.line(x + 1.5, y - z + 1.5, x + z - 1.5, y - 1.5, 1.4, INK); } };
  P.para = function(x, y, t, size, w, bold, color){ wrap(t, size, w, bold).forEach(function(l){ P.text(x, y, l, size, bold, color); y += size * 1.32; }); return y; };
  P.logo = function(y, h){ const w = h * LOGO.W / LOGO.H; ops.push('q ' + w.toFixed(1) + ' 0 0 ' + h.toFixed(1) + ' ' + ((PW - w) / 2).toFixed(1) + ' ' + (PH - y - h).toFixed(1) + ' cm /Im1 Do Q'); };
  /* the drawn signature: strokes on the portal's 600 x 200 pad, scaled into w x h (h above the line at y) */
  P.sign = function(x, y, w, h, strokes){
    const L = (Array.isArray(strokes) ? strokes : []).filter(function(k){ return Array.isArray(k) && k.length; }); if (!L.length) return;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; L.forEach(function(k){ k.forEach(function(p){ x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); });
    const k = Math.min(w / Math.max(40, x1 - x0), h / Math.max(20, y1 - y0), 0.6);
    ops.push(INK + ' RG 1.1 w 1 J 1 j');
    L.forEach(function(st){ const pt = function(p){ return (x + (p[0] - x0) * k).toFixed(1) + ' ' + (PH - y + (y1 - p[1]) * k + 1.5).toFixed(1); };
      ops.push(st.length === 1 ? pt(st[0]) + ' m ' + (x + (st[0][0] - x0) * k + 0.8).toFixed(1) + ' ' + (PH - y + (y1 - st[0][1]) * k + 1.5).toFixed(1) + ' l S' : st.map(function(p, i){ return pt(p) + (i ? ' l' : ' m'); }).join(' ') + ' S'); });
    ops.push('0 J 0 j');
  };
  return P;
}
function letterhead(P, title, sub, co){
  co = co || {}; P.logo(16, 38);
  P.mid(0, P.PW, 66, co.legalName || LEGAL, 11.5, true); P.mid(0, P.PW, 77, [co.address, co.phone, co.licenses].filter(Boolean).join('  |  '), 7.5, false, MUTED);
  P.line(P.PW > 700 ? 28 : 54, 83, P.PW - (P.PW > 700 ? 28 : 54), 83, 1.1, GOLD);
  P.mid(0, P.PW, 98, title, 12, true); if (sub) P.mid(0, P.PW, 110, sub, 8.5, false, MUTED);
}
/* label + value on a line; an empty value leaves a line to write on */
function lv(P, x, y, l, v, w, size){ size = size || 8.5; P.text(x, y, l, size, true); const x2 = x + width(clean(l), size, true) + 4; if (s(v)) P.text(x2, y, wrap(v, size, w - (x2 - x), false)[0], size, false); else P.line(x2, y + 1.5, x + w, y + 1.5, 0.5); }

const COLS = [100, 28, 70, 12, 26, 26, 26, 26, 26, 26, 26, 32, 42, 74, 38, 38, 38, 40, 42];
function payrollPages(d){
  const own = d.own === true, rows = d.blank ? [] : C.arr(d.rows), per = 8, n = Math.max(1, Math.ceil(rows.length / per)), out = [], days = C.weekDays(d.week);
  for (let pg = 0; pg < n; pg++) {
    const P = Page(792, 612, LEGAL + '  |  Certified Payroll No. ' + (s(d.payrollNo) || '____') + ' – ' + (s(d.site) || s(d.project))), L = 28;
    letterhead(P, 'CERTIFIED PAYROLL – DAVIS-BACON (WH-347 FORMAT)' + (n > 1 ? ' – page ' + (pg + 1) + ' of ' + n : ''), '', d.co);
    lv(P, L, 113, own ? 'Contractor (employer):' : 'Subcontractor (employer):', d.company, 360); lv(P, 400, 113, 'Address:', d.address, 364);
    lv(P, L, 125, 'Prime contractor:', LEGAL + (d.co && d.co.address ? ' – ' + d.co.address : ''), 360); lv(P, 400, 125, 'Payroll No.:', s(d.payrollNo), 120); lv(P, 540, 125, 'Week ending:', mdy(d.week), 224);
    lv(P, L, 137, 'Project and location:', d.project, 360); lv(P, 400, 137, 'Contract no.:', d.contractNo, 170); lv(P, 575, 137, 'Wage Determination:', d.wdNo, 189);
    const X = [L]; COLS.forEach(function(w, i){ X.push(X[i] + w); });
    const y0 = 145, hh = 46, rh = 27;
    P.box(L, y0, 736, hh, HEAD);
    const H = function(i, lines, span){ const x = X[i], w = X[i + (span || 1)] - x; lines.forEach(function(t, k){ P.fit(x + 1, w - 2, y0 + 9 + k * 7.4, t, 6, k === 0 && /^\(/.test(t)); }); };
    H(0, ['(1)', 'Name and individual', 'identifying no.', '(last 4 of SSN)']); H(1, ['(2)', 'No. of', 'withh.', 'exempt.']); H(2, ['(3)', 'Work', 'classification']); H(3, ['O', 'or', 'S']);
    H(4, ['(4) Day and date – hours worked each day'], 7); ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach(function(t, i){ P.mid(X[4 + i], COLS[4 + i], y0 + 26, t, 6.5, true); P.mid(X[4 + i], COLS[4 + i], y0 + 37, days.length ? C.md(days[i]) : '', 6, false); });
    H(11, ['(5)', 'Total', 'hours']); H(12, ['(6)', 'Rate', 'of pay']); H(13, ['(7)', 'Gross amount earned', 'this project /', 'all work']); H(14, ['(8) Deductions'], 4);
    ['FICA', 'With-|holding', 'Other', 'Total|deduct.'].forEach(function(t, i){ t.split('|').forEach(function(q, k){ P.mid(X[14 + i], COLS[14 + i], y0 + 26 + k * 7.4, q, 6, false); }); }); H(18, ['(9)', 'Net wages', 'paid for', 'week']);
    P.line(X[4], y0 + 15, X[11], y0 + 15, 0.4); P.line(X[14], y0 + 15, X[18], y0 + 15, 0.4);
    for (let i = 0; i < per; i++) {
      const y = y0 + hh + i * rh, r = rows[pg * per + i]; P.box(L, y, 736, rh); P.line(X[3], y + rh / 2, X[13], y + rh / 2, 0.35);
      P.mid(X[3], COLS[3], y + 9.5, 'O', 6.5, true); P.mid(X[3], COLS[3], y + 23, 'S', 6.5, true);
      if (!r) { if (!d.blank) continue; P.text(X[0] + 3, y + 24, 'xxx-xx-', 6.5, false, MUTED); continue; }
      P.text(X[0] + 3, y + 10, wrap(r.name, 7, 94, true)[0], 7, true); P.text(X[0] + 3, y + 21, 'xxx-xx-' + r.last4, 7, false);
      P.fit(X[1] + 1, 26, y + 16, r.kind === '1099' ? '1099' : r.kind === 'owner' ? 'Owner' : r.exempt, 7, false);
      wrap(r.cls, 6.5, 65, false).slice(0, 3).forEach(function(t, k){ P.text(X[2] + 2.5, y + 9 + k * 7.5, t, 6.5, false); });
      for (let k = 0; k < 7; k++) { P.mid(X[4 + k], 26, y + 9.5, h2(r.ot[k]), 7, false); P.mid(X[4 + k], 26, y + 23, h2(r.st[k]), 7, false); }
      P.mid(X[11], 32, y + 9.5, h2(r.otHours), 7, false); P.mid(X[11], 32, y + 23, h2(r.stHours), 7, true);
      if (r.otHours) P.fit(X[12] + 1, 40, y + 9.5, m2(r.otRate), 7, false); P.fit(X[12] + 1, 40, y + 23, r.rate ? m2(r.rate) : 'Needs info', 7, false);
      P.fit(X[13] + 2, 70, y + 16, r.rate ? '$' + m2(r.gross) + ' / $' + m2(r.grossAll) : 'Needs info', 6.8, false);
      const nd = function(v){ return r.needDed ? 'Needs info' : m2(v); };
      P.fit(X[14] + 1, 36, y + 16, nd(r.fica), 6.8, false); P.fit(X[15] + 1, 36, y + 16, nd(r.wh), 6.8, false); P.fit(X[16] + 1, 36, y + 16, nd(r.other), 6.8, false); P.fit(X[17] + 1, 38, y + 16, nd(r.ded), 6.8, false);
      P.fit(X[18] + 1, 40, y + 16, r.net == null ? (r.needDed ? 'Needs info' : 'see above') : m2(r.net), 6.8, true);
    }
    const yb = y0 + hh + per * rh; for (let i = 1; i < COLS.length; i++) P.line(X[i], (i > 4 && i < 11) || (i > 14 && i < 18) ? y0 + 15 : y0, X[i], yb, 0.4);
    const oth = rows.filter(function(r){ return r.other > 0; }).map(function(r){ return r.name + ' – ' + r.otherWhat; }), rem = [s(d.remarks), oth.length ? 'Other deductions: ' + oth.join('; ') : ''].filter(Boolean).join('  ');
    P.text(L, yb + 13, 'Remarks:', 8, true); if (rem) P.para(L + 42, yb + 13, rem, 7.5, 690); else P.line(L + 42, yb + 14, 764, yb + 14, 0.5);
    P.text(L, yb + 34, d.blank ? 'O = overtime hours (over 40 in the week, at 1½ times the basic rate). S = straight-time hours. Only the last 4 digits of the Social Security number. Sign the Statement of Compliance with this sheet.'
      : 'O = overtime hours (over 40 in the week, all jobs, at 1½ times the basic rate). S = straight-time hours. The Statement of Compliance follows.', 7, false, MUTED);
    if (d.draft) P.text(L, yb + 46, 'DRAFT – not signed', 9, true, '0.70 0.15 0.10');
    out.push(P);
  }
  return out;
}
function mdy(d){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(d)); return m ? m[2] + '/' + m[3] + '/' + m[1] : ''; }
function sigLines(P, y, sig, L, R, lab){
  sig = sig || {}; P.sign(L + 4, y, 220, 30, sig.strokes); P.line(L, y + 1, L + 270, y + 1, 0.7); P.text(L, y + 11, lab || 'Signature', 7.5, false, MUTED);
  if (s(sig.date)) P.text(L + 310, y - 3, mdy(sig.date), 10, false); P.line(L + 300, y + 1, R, y + 1, 0.7); P.text(L + 300, y + 11, 'Date', 7.5, false, MUTED);
}
function statementPages(d){
  const P = Page(612, 792, LEGAL + '  |  Statement of Compliance – Payroll No. ' + (s(d.payrollNo) || '____') + ' – ' + (s(d.site) || s(d.project))), L = 54, W = 504, B = '____________________';
  const sig = d.sig || {}, a = C.weekStart(d.week), co = s(d.company) || B, A = /^(\d{4})-(\d{2})-(\d{2})/.exec(a);
  letterhead(P, 'STATEMENT OF COMPLIANCE', s(d.project) + '  –  Payroll No. ' + (s(d.payrollNo) || '____') + '  –  Week ending ' + mdy(d.week), d.co);
  let y = 130; const p = function(t, bold){ y = P.para(L, y, t, 8.8, W, bold) + 5; };
  p('Date: ' + (longDate(sig.date) || B)); p('I, ' + (s(sig.name) || B) + ', ' + (s(sig.title) || B) + ', do hereby state:');
  p('(1) That I pay or supervise the payment of the persons employed by ' + co + ' on the ' + s(d.project) + '; that during the payroll period commencing on the ' + nth(A[3]) + ' day of ' + MON[+A[2] - 1] + ', ' + A[1] + ' and ending the ' + nth(d.week.slice(8, 10)) + ' day of ' + MON[+d.week.slice(5, 7) - 1] + ', ' + d.week.slice(0, 4) +
    ', all persons employed on said project have been paid the full weekly wages earned, that no rebates have been or will be made either directly or indirectly to or on behalf of said ' + co + ' from the full weekly wages earned by any person and that no deductions have been made either directly or indirectly from the full wages earned by any person, other than permissible deductions as defined in Regulations, Part 3 (29 CFR Subtitle A), issued by the Secretary of Labor under the Copeland Act, as amended (48 Stat. 948, 63 Stat. 108, 72 Stat. 967; 76 Stat. 357; 40 U.S.C. 3145), and described below: ' +
    (d.blank ? B : C.arr(d.rows).some(function(r){ return r.ded > 0; }) ? 'as shown in column (8) of the payroll' + (C.arr(d.rows).some(function(r){ return r.other > 0; }) ? '; other: ' + C.arr(d.rows).filter(function(r){ return r.other > 0; }).map(function(r){ return r.otherWhat; }).filter(function(x, i, l){ return l.indexOf(x) === i; }).join(', ') : '') + '.' : 'None.'));
  p('(2) That any payrolls otherwise under this contract required to be submitted for the above period are correct and complete; that the wage rates for laborers or mechanics contained therein are not less than the applicable wage rates contained in any wage determination incorporated into the contract; that the classifications set forth therein for each laborer or mechanic conform with the work he performed.');
  p('(3) That any apprentices employed in the above period are duly registered in a bona fide apprenticeship program registered with a State apprenticeship agency recognized by the Bureau of Apprenticeship and Training, United States Department of Labor, or if no such recognized agency exists in a State, are registered with the Bureau of Apprenticeship and Training, United States Department of Labor.');
  p('(4) That:');
  P.tick(L + 14, y, d.fringe === 'plan'); y = P.para(L + 30, y, '(a) WHERE FRINGE BENEFITS ARE PAID TO APPROVED PLANS, FUNDS, OR PROGRAMS – in addition to the basic hourly wage rates paid to each laborer or mechanic listed in the above referenced payroll, payments of fringe benefits as listed in the contract have been or will be made to appropriate programs for the benefit of such employees, except as noted in Section 4(c) below.' + (d.fringe === 'plan' && s(d.plan) ? ' Plan: ' + s(d.plan) + '.' : ''), 8.8, W - 30) + 6;
  P.tick(L + 14, y, d.fringe === 'cash'); y = P.para(L + 30, y, '(b) WHERE FRINGE BENEFITS ARE PAID IN CASH – each laborer or mechanic listed in the above referenced payroll has been paid, as indicated on the payroll, an amount not less than the sum of the applicable basic hourly wage rate plus the amount of the required fringe benefits as listed in the contract, except as noted in Section 4(c) below.', 8.8, W - 30) + 6;
  y = P.para(L + 14, y, '(c) EXCEPTIONS: ' + (d.blank ? B + B + B : s(d.exceptions) || 'None.'), 8.8, W - 14) + 5;
  p('Remarks: ' + (d.blank ? B + B + B : s(d.remarks) || 'None.'));
  y += 8; lv(P, L, y, 'Name and title:', [sig.name, sig.title].map(s).filter(Boolean).join(', '), W, 9.5); y += 46; sigLines(P, y, sig, L, 558); y += 30;
  if (s(sig.name) && !(sig.strokes || []).length) P.text(L + 6, y - 34, s(sig.name), 13, false);
  if (sig.how) { P.text(L, y, sig.how, 7, false, MUTED); y += 12; }
  P.para(L, y + 4, 'The willful falsification of any of the above statements may subject the contractor or subcontractor to civil or criminal prosecution. See Section 1001 of Title 18 and Section 3729 of Title 31 of the United States Code.', 8, W, true);
  return [P];
}
function waiverPages(d){
  const P = Page(612, 792, LEGAL + '  |  Conditional Waiver – ' + (s(d.site) || s(d.project)) + ' – week ending ' + mdy(d.week)), L = 54, W = 504, B = '____________________', sig = d.sig || {}, co = s(d.company) || B;
  letterhead(P, 'CONDITIONAL WAIVER AND RELEASE OF LIEN – PROGRESS PAYMENT', s(d.project) + '  –  ' + co + '  –  Week Ending ' + mdy(d.week), d.co);
  let y = 134; const f = function(l, v){ lv(P, L, y, l, v, W, 9.5); y += 17; };
  f('Date:', longDate(sig.date)); f('Subcontractor:', co + (s(d.address) ? ', ' + d.address : '')); f('Paid by:', LEGAL); f('Owner:', d.owner); f('Project:', d.project); f('Work period:', mdy(C.weekStart(d.week)) + ' through ' + mdy(d.week)); f('Payment amount:', d.waiverAmt ? '$' + m2(C.num(d.waiverAmt)) : '');
  y += 8; P.text(L, y, 'WAIVER AND RELEASE', 10.5, true); y += 17; const th = longDate(d.week);
  ['Upon receipt of the payment amount above, ' + co + ' waives and releases all lien, bond and payment rights against the property, the Owner and GrayCo for labor, services, equipment and materials furnished through ' + th + ', for the amount paid.',
    'This waiver is conditional. It takes effect only when ' + co + ' has received the payment and the payment has cleared.', 'This waiver does not cover retainage, extras or change orders not yet paid, or work after ' + th + '.',
    co + ' confirms that all of its workers on this project have been paid in full for this period at not less than the Davis-Bacon wage rates, and that its certified payrolls for this period (No. ' + (s(d.payrollNo) || '____') + ') have been submitted to GrayCo.'
  ].forEach(function(t){ P.text(L + 4, y, '·', 12, true); y = P.para(L + 16, y, t, 9.5, W - 16) + 6; });
  y += 6; P.text(L, y, 'SIGNATURE', 10.5, true); y += 46; sigLines(P, y, sig, L, 558); if (s(sig.name) && !(sig.strokes || []).length) P.text(L + 6, y - 4, s(sig.name), 13, false);
  y += 32; lv(P, L, y, 'Printed name / title:', [sig.name, sig.title].map(s).filter(Boolean).join(', '), W, 9.5); if (sig.how) P.text(L, y + 18, sig.how, 7, false, MUTED);
  return [P];
}
function db3Pages(d){
  const P = Page(612, 792, LEGAL + '  |  Form DB-3 – ' + (s(d.worker) || 'worker') + ' – ' + (s(d.site) || s(d.project))), L = 54, W = 504, B = '____________________', w = d.workerSig || {}, rp = d.repSig || {}, rf = d.refused || null;
  letterhead(P, 'FORM DB-3 – WORKER CLASSIFICATION AND WAGE RATE ACKNOWLEDGMENT', 'One per worker, once per wage determination', d.co);
  let y = 134; const f = function(l, v){ lv(P, L, y, l, v, W, 9.5); y += 17; };
  f('Employer:', s(d.company) ? d.company + (s(d.ownerName) ? ' (' + d.ownerName + ', Owner)' : '') + ' – Subcontractor to ' + LEGAL : ''); f('Worker name:', d.worker); f('Project:', d.project);
  P.text(L, y, 'Classification:', 9.5, true); y += 15; C.arr(d.classes).forEach(function(c){ P.tick(L + 12, y, C.s(c.name).toLowerCase() === s(d.cls).toLowerCase()); P.text(L + 27, y, c.name + '  –  ' + (c.rate == null ? 'rate: Needs info' : '$' + m2(c.rate)) + ' + ' + (c.fringe == null ? 'fringe: Needs info' : '$' + m2(c.fringe) + ' fringe'), 9.5, false); y += 15; });
  if (!C.arr(d.classes).length) { P.line(L + 12, y, 558, y, 0.5); y += 15; }
  y += 3; f('Wage determination no.:', d.wdNo); f('ID (last 4 of SSN):', d.last4 ? 'xxx-xx-' + d.last4 : '');
  P.tick(L, y, !!s(d.apprentice)); y = P.para(L + 15, y, 'Registered apprentice – program and step: ' + (s(d.apprentice) || B) + ' (registration attached)', 9.5, W - 15) + 8;
  y = P.para(L, y, 'I am paid ' + (d.rate ? '$' + m2(d.rate) : '$________') + ' an hour for all work on this project, which is not less than the required rate plus fringe for the classification I work in.', 9.5, W) + 6;
  y = P.para(L, y, 'I have been told my classification and the Davis-Bacon rate and fringe for this project, that I will be paid at least weekly, that overtime over 40 hours in a week is paid at 1½ times my basic rate, and where the wage rates and WH-1321 poster are posted. No one may require me to give back any part of my wages. I may contact the U.S. Department of Labor at 1-866-487-9243 with questions.', 9.5, W) + 40;
  sigLines(P, y, rf ? {} : w, L, 558, 'Worker signature'); y += 52; sigLines(P, y, rp, L, 558, 'Employer representative' + (s(rp.name) ? ' – ' + rp.name + (s(rp.title) ? ', ' + rp.title : '') : '')); if (s(rp.name) && !(rp.strokes || []).length) P.text(L + 6, y - 4, s(rp.name), 13, false);
  y += 34; P.tick(L, y, !!rf); P.text(L + 15, y, 'Worker refused to sign – informed on ' + (rf ? mdy(rf.on) : '__________') + ' by ' + (rf ? s(rf.by) : '______') + ' (initials)', 9.5, false);
  return [P];
}
function coverPages(d){
  const out = [], per = 24, L = 54, rows = C.arr(d.items), n = Math.max(1, Math.ceil(rows.length / per));
  for (let pg = 0; pg < n; pg++) { const P = Page(612, 792, LEGAL + '  |  Certified payroll packet – ' + s(d.project)); letterhead(P, 'CERTIFIED PAYROLL PACKET', s(d.project), d.co);
    let y = 134; if (!pg) { lv(P, L, y, 'Goes with:', d.bill, 504, 9.5); y += 17; lv(P, L, y, 'Contract no.:', d.contractNo, 240, 9.5); lv(P, 320, y, 'Wage Determination:', d.wdNo, 238, 9.5); y += 17; lv(P, L, y, 'To:', d.to, 504, 9.5); y += 26; }
    rows.slice(pg * per, pg * per + per).forEach(function(r){ P.text(L, y, 'Week ending ' + mdy(r.week), 9.5, true); P.text(L + 130, y, wrap(r.who, 9.5, 150)[0], 9.5, false); P.text(L + 286, y, wrap(r.what, 8.5, 218)[0], 8.5, false, MUTED); P.line(L, y + 5, 558, y + 5, 0.3); y += 21; });
    if (pg === n - 1 && C.arr(d.notes).length) { y += 6; C.arr(d.notes).forEach(function(x){ y = P.para(L, y, x.t, 8.5, 504, false, MUTED) + 4; }); }
    out.push(P); }
  return out;
}
const KIND = { payroll: payrollPages, statement: statementPages, waiver: waiverPages, db3: db3Pages, cover: coverPages };
function build(m){
  m = m || {}; let pages = []; C.arr(m.docs).forEach(function(d){ if (KIND[d.t]) pages = pages.concat(KIND[d.t](d)); });
  if (!pages.length) return null;
  const objs = [], img = Buffer.from(LOGO.jpegBase64, 'base64');
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>'; objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'; objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  objs[5] = '<< /Producer (GrayCo CRM) /Title ' + str(m.title || 'Certified payroll') + ' >>';
  objs[6] = { head: '<< /Type /XObject /Subtype /Image /Width ' + LOGO.W + ' /Height ' + LOGO.H + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.length + ' >>\nstream\n', bin: img, tail: '\nendstream' };
  const kids = [];
  pages.forEach(function(P, i){ P.text(P.PW > 700 ? 28 : 54, P.PH - 18, P.foot + '  |  Page ' + (i + 1) + ' of ' + pages.length, 7, false, MUTED);
    const pn = 7 + i * 2, c = P.ops.join('\n'); kids.push(pn + ' 0 R');
    objs[pn] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + P.PW + ' ' + P.PH + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 6 0 R >> >> /Contents ' + (pn + 1) + ' 0 R >>';
    objs[pn + 1] = '<< /Length ' + Buffer.byteLength(c, 'latin1') + ' >>\nstream\n' + c + '\nendstream'; });
  objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pages.length + ' >>';
  const parts = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')], off = []; let at = parts[0].length; const add = function(b){ parts.push(b); at += b.length; };
  for (let i = 1; i < objs.length; i++) { off[i] = at; const o = objs[i]; add(Buffer.from(i + ' 0 obj\n', 'latin1')); if (o.bin) { add(Buffer.from(o.head, 'latin1')); add(o.bin); add(Buffer.from(o.tail, 'latin1')); } else add(Buffer.from(o, 'latin1')); add(Buffer.from('\nendobj\n', 'latin1')); }
  const x = at; add(Buffer.from('xref\n0 ' + objs.length + '\n0000000000 65535 f \n' + off.slice(1).map(function(o){ return ('0000000000' + o).slice(-10) + ' 00000 n \n'; }).join('') + 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R /Info 5 0 R >>\nstartxref\n' + x + '\n%%EOF\n', 'latin1'));
  return Buffer.concat(parts);
}
module.exports = { build: build, longDate: longDate, LEGAL: LEGAL };
