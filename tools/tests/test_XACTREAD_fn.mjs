// test_XACTREAD_fn.mjs — patch XACTIN: the one reader for Xactimate files (xactread-core.js), no AI key, no network, made-up estimates only.
//   Every file made by tools/tests/fixtures/xactin/make.py (18 files, the layouts Xactimate prints) is read and compared with what was put in it:
//   every line (room, words, quantity, unit, price, tax, O&P, RCV, depreciation, ACV, recoverable), every room size, the summary, the claim facts.
//   A file with a wrong printed total must SAY so, with the page. A scan, a photo report and a locked file must say what they are.
// Usage: node tools/tests/test_XACTREAD_fn.mjs [dir]   (needs python3 + reportlab to make the files, else uses the kept ones)
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '../..'), X = createRequire(import.meta.url)(path.join(ROOT, 'xactread-core.js'));
let DIR = process.argv[2]; if (!DIR) { DIR = fs.mkdtempSync('/dev/shm/xactread-'); try { execFileSync('python3', [path.join(HERE, 'fixtures/xactin/make.py'), DIR], { stdio: 'ignore' }); } catch (e) { DIR = path.join(HERE, 'fixtures/xactin/files'); } }
const truth = JSON.parse(fs.readFileSync(DIR + '/truth.json', 'utf8')); let pass = 0, fail = 0;
const ok = (m, c, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 900))); };
const near = (a, b) => a != null && Math.abs(a - b) < 0.006;
export function diff(R, T) {
  const D = []; if (R.lines.length !== T.lines.length) D.push('lines ' + R.lines.length + ' of ' + T.lines.length);
  T.lines.forEach((t, i) => { const l = R.lines[i] || {}; if (l.desc !== t.desc) D.push((i + 1) + ' desc: ' + l.desc + ' ≠ ' + t.desc); if (l.room !== t.room) D.push((i + 1) + ' room: ' + l.room + ' ≠ ' + t.room); if (l.unit !== t.unit) D.push((i + 1) + ' unit ' + l.unit);
    ['qty', 'unitPrice', 'tax', 'op', 'rcv', 'dep', 'acv'].forEach(k => { if (t[k] != null && !near(l[k], t[k])) D.push((i + 1) + ' ' + k + ' ' + l[k] + ' ≠ ' + t[k]); }); if (t.dep && l.recoverable !== t.recoverable) D.push((i + 1) + ' recoverable'); ['cat', 'sel'].forEach(k => { if (t[k] && l[k] !== t[k]) D.push((i + 1) + ' ' + k + ' ' + l[k]); }); });
  (T.rooms || []).forEach(t => { const r = R.rooms.find(x => x.name === t.name); if (!r) return D.push('no room ' + t.name); ['wallSF', 'ceilingSF', 'floorSF', 'floorPerimLF', 'roofSF', 'roofSQ'].forEach(k => { if (t[k] != null && !near(r[k], t[k])) D.push(t.name + ' ' + k + ' ' + r[k] + ' ≠ ' + t[k]); }); });
  Object.keys(T.totals || {}).forEach(k => { if (T.totals[k] && !near(R.totals[k], T.totals[k])) D.push('total ' + k + ' ' + R.totals[k] + ' ≠ ' + T.totals[k]); });
  Object.keys(T.header || {}).forEach(k => { if (T.header[k] && R.header[k] !== T.header[k]) D.push('header ' + k + ': ' + R.header[k] + ' ≠ ' + T.header[k]); });
  return D;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let n = 0, all = 0;
  for (const f of Object.keys(truth).sort()) {
    const T = truth[f], t0 = Date.now(), R = await X.read(fs.readFileSync(DIR + '/' + f), { name: f }), ms = Date.now() - t0;
    if (T.kind) { ok(f + ': says it is a ' + T.kind + ' in plain words, no numbers made up', R.kind === T.kind && !R.ok && !R.lines.length && R.message.length > 30, [R.kind, R.message]); continue; }
    if (/protected/.test(f)) { ok(f + ': a protected PDF is not guessed at on the server: it says so (the browser reads it)', R.kind === 'locked' && !R.lines.length, [R.kind, R.message]); continue; }
    const D = diff(R, T); n += T.lines.length - new Set(D.filter(x => /^\d+ /.test(x)).map(x => x.split(' ')[0])).size; all += T.lines.length;
    ok(f + ': ' + T.lines.length + ' lines, ' + (T.rooms || []).length + ' rooms, ' + R.pages + ' pages — all as made (' + ms + ' ms)', !D.length, D.slice(0, 8));
    ok('   … checks: ' + (R.verified ? 'verified' : R.checks.filter(c => !c.ok).map(c => c.text).join(' | ').slice(0, 230)), R.verified === !!T.verified, R.checks.filter(c => !c.ok).slice(0, 4));
    if (T.wrong) ok('   … the wrong total is named with its amount and page', R.checks.some(c => !c.ok && /\d/.test(c.text) && c.page > 0 && (T.wrong === 'room' ? /Hall Bath/.test(c.text) : /summary/i.test(c.text))), R.checks);
  }
  ok('every line of every made-up estimate: ' + n + ' of ' + all + ' right', n === all && all > 100);
  for (const [name, b] of [['empty.pdf', Buffer.alloc(0)], ['x.pdf', Buffer.from('%PDF-1.4 broken')], ['old.xls', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3, 4])], ['photo.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2])]]) { const R = await X.read(b, { name }); ok(name + ': an answer in words, no crash', !R.ok && R.message.length > 10, R.message); }
  const src = fs.readFileSync(path.join(ROOT, 'xactread-core.js'), 'utf8'); ok('the reader calls nothing outside: no fetch, no timers, no key', !/\bfetch\(|XMLHttp|setInterval|setTimeout|api\.|apikey/i.test(src));
  /* layouts met in public sample estimates, written again with made-up rooms and prices */
{
  const words = (y, list, z = 9, bold = false) => list.map(([x, s, zz]) => ({ s, x, y, w: s.length * (zz || z) * 0.5, size: zz || z, bold })), HEAD = y => words(y, [[36, 'DESCRIPTION'], [230, 'QTY'], [290, 'RESET'], [340, 'REMOVE'], [395, 'REPLACE'], [450, 'TAX'], [495, 'O&P'], [545, 'TOTAL']], 9, true);
  const line = (y, d, q, u, rs, rm, rp, tx, op, tot) => words(y, [[36, d], [228, q + ' ' + u], [300, rs], [350, rm], [405, rp], [452, tx], [495, op]].concat(tot ? [[545, tot]] : []).filter(x => x[1]));
  const pg = items => ({ w: 612, h: 792, items: [].concat(...items) });
  const p1 = pg([words(60, [[100, "8' 9\"", 6], [140, "2' 6\"", 6], [170, 'Demo Bath', 10], [480, "Height: 8'", 10]], 10, true), HEAD(90), line(108, '1. Demo tile floor', '10.00', 'SF', '', '1.00', '2.00', '0.50', '6.10', '36.60'), words(130, [[36, 'Totals: Demo Bath'], [452, '0.50'], [495, '6.10'], [545, '36.60']], 9, true),
    words(170, [[200, 'Rear Side']], 10, true), HEAD(190), line(208, '2. Demo gutter', '20.00', 'LF', '', '0.50', '1.50', '1.00', '8.20', '49.20'), words(230, [[36, 'Totals: Rear Side'], [452, '1.00'], [495, '8.20'], [545, '49.20']], 9, true),
    words(270, [[200, 'Rear Side']], 10, true), HEAD(290), line(308, '3. Demo window', '1.00', 'EA', '', '20.00', '300.00', '10.00', '66.00', '')]);   /* no total printed for this line */
  const p2 = pg([words(60, [[170, 'CONTINUED - Rear Side']], 10, true), HEAD(90), line(108, '4. Demo awning detach', '1.00', 'EA', '40.00', '0.00', '0.00', '0.00', '8.00', '48.00'), words(130, [[36, 'Totals: Rear Side'], [452, '10.00'], [495, '74.00'], [545, '444.00']], 9, true), words(160, [[36, 'Line Item Totals: DEMO'], [452, '11.50'], [495, '88.30'], [545, '529.80']], 9, true),
    words(220, [[240, 'Summary for Dwelling']], 12, true), words(240, [[36, 'Line Item Total'], [540, '430.00']]), words(254, [[36, 'Overhead'], [540, '44.15']]), words(268, [[36, 'Profit'], [540, '44.15']]), words(282, [[36, 'Total Tax'], [545, '11.50']]), words(300, [[36, 'Replacement Cost Value'], [540, '$529.80']], 10, true)]);
  const r = X.fromPages([p1, p2], { name: 'made-up.pdf' }), rm = r.rooms.map(x => x.name);
  ok('sketch sizes printed in front of a room are not its name', rm[0] === 'Demo Bath', rm); ok('two rooms with one name, the second goes on over the page: each keeps its lines', rm.length === 3 && r.lines.filter(l => l.room === rm[2]).length === 2, [rm, r.lines.map(l => l.room)]);
  ok('a line without a printed total is worked out and must fit the room total', r.lines[2].rcv === 396 && r.lines[2].worked === true && r.checks.some(c => c.k === 'rooms' && c.ok), r.lines[2]); ok('"Total Tax" is tax; the whole file adds up', r.totals.tax === 11.5 && r.verified, [r.totals, r.warnings]);
  const Z = createRequire(import.meta.url)('zlib'), big = Z.deflateSync(Buffer.alloc(120 * 1048576, 32)), pdf = Buffer.concat([Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R>>endobj\n4 0 obj<</Filter/FlateDecode/Length ' + big.length + '>>stream\n'), big, Buffer.from('\nendstream endobj\ntrailer<</Root 1 0 R>>')]);
  const m0 = process.memoryUsage().rss, b = await X.read(pdf, { name: 'big.pdf' }); ok('a small file that unpacks to 120 MB is stopped', !b.ok && process.memoryUsage().rss - m0 < 150e6, Math.round((process.memoryUsage().rss - m0) / 1e6) + ' MB');
}
  /* the small plan beside the sizes: its names and wall lengths stand on the same lines as the heading, the sizes and the quantities; the summary is printed first. Made-up. */
  {
    const it = (s, x, y, size = 10) => ({ s, x, y, w: s.length * size * 0.5, size, bold: false }), twice = (s, x, y, z = 6) => [it(s, x, y, z), it(s, x, y, z)];
    const head = y => [it('DESCRIPTION', 36, y), it('QUANTITY', 177, y), it('UNIT PRICE', 256, y), it('TAX', 407, y), it('GCO&P', 460, y), it('RCV', 551, y)];
    const line = (n, d, y, q, u, p, tax, op, rcv) => [it(n + '.  ' + d, 36, y), it(q, 187, y), it(u, 214, y), it(p, 290, y), it(tax, 407, y), it(op, 465, y), it(rcv, 545, y)];
    const pages = [
      { w: 612, h: 792, items: [it('Insured: Rowan Sample', 36, 60), it('Property: 1 Example Oak Dr', 36, 75), it('Claim Number: SMP-26-1', 36, 90), it('Summary for Dwelling', 200, 200), it('Line Item Total', 36, 220), it('1,870.00', 540, 220), it('Replacement Cost Value', 36, 240), it('$1,870.00', 540, 240), it('Net Claim', 36, 260), it('$1,870.00', 540, 260), it('Recap of Taxes, Overhead and Profit', 200, 400)] },
      { w: 612, h: 792, items: [it('Main Level', 282, 100), ...twice('Pantry', -11, 143), it("4'", 64, 143, 6), it("2' 10\"", 80, 143, 6), it('Den', 165, 143), it("Height: 9' 8\"", 520, 143), ...twice('Bathroom', 60, 163), it('439.56', 243, 163), it('SF Walls', 274, 163), it('162.44', 438, 163), it('SF Ceiling', 469, 163), it('602.00', 243, 176), it('SF Walls & Ceiling', 274, 176), it('162.44', 438, 176), it('SF Floor', 469, 176), it('Window', 36, 238), ...twice('Laundry Room', 70, 238, 7), it("2' 10\" X 5'", 237, 238), it('Opens into Exterior', 379, 238), it('Missing Wall - Goes to Floor', 36, 253), it("3' X 6' 8\"", 237, 253), it('Opens into STUDY', 379, 253),
        it("1' 8\"", 78, 314), it('Subroom:  Den Closet (1)', 165, 314), it("Height: 9' 8\"", 520, 314), it('103.11', 243, 336), it('SF Walls', 274, 336), it('6.11', 448, 336), it('SF Ceiling', 469, 336), it('6.11', 448, 350), it('SF Floor', 469, 350),
        ...head(420), ...twice('Master Bedroom', 120, 420), ...line('1', 'Clean the floor', 450, '10.00', 'SF', '20.00', '0.00', '0.00', '200.00'), it('Hallway', 205, 450, 5.8), ...line('2', 'Permits (Bid Item)', 480, '1.00', 'EA', '1,250.00', '0.00', '0.00', '1,250.00'), it('*', 330, 480),
        it('3.  Paint the base, two coats', 36, 510), it('42.00', 178, 510), it('LF', 214, 510), it('10.00', 290, 510), it('0.00', 407, 510), it('0.00', 465, 510), it('420.00', 545, 510), it('Totals:  Den', 36, 540), it('0.00', 407, 540), it('0.00', 465, 540), it('1,870.00', 538, 540), it('Line Item Totals:  SAMPLE', 36, 600), it('0.00', 407, 600), it('0.00', 465, 600), it('1,870.00', 538, 600)] }];
    pages[1].items.find(x => /two coats/.test(x.s)).w = 143;   /* the text runs into its quantity */
    const R = X.fromPages(pages, {}), den = R.rooms.find(r => r.name === 'Den') || {}, clo = R.rooms.find(r => /Closet/.test(r.name)) || {};
    ok('a plan beside the sizes: the room is there with its size, height and openings', near(den.floorSF, 162.44) && near(den.ceilingSF, 162.44) && near(den.wallSF, 439.56) && Math.abs(den.height - 9.6667) < .001 && (den.openings || []).map(o => o.kind + '>' + o.into).join() === 'Window>Exterior,Missing Wall>STUDY', R.rooms);
    ok('… its closet too, under the room', clo.name === 'Den Closet (1)' && clo.parent === 'Den' && near(clo.floorSF, 6.11), clo);
    ok('… a plan name inside a quantity, a price changed by hand (*), a text that runs into its quantity: every line read', R.lines.map(l => [l.qty, l.unit, l.rcv].join(' ')).join() === '10 SF 200,1 EA 1250,42 LF 420' && R.lines[2].desc === 'Paint the base, two coats', R.lines.map(l => [l.desc, l.qty, l.unit, l.rcv]));
    ok('… and the sums are the printed ones', R.checks.every(c => c.ok) && R.lines.every(l => l.room === 'Den'), [R.checks, R.lines.map(l => l.room)]);
    ok('90% M (at its maximum) is a percentage', (X._t.valuesFrom([['20/15'], ['yrs'], ['Avg.'], ['90%'], ['M'], ['(93.32)'], ['10.36']].map((w, i) => ({ t: w[0], x: i * 40, r: i * 40 + 30, z: 9 })), 0) || []).map(v => v.t).join() === 'age,txt,pct,num,num');
  }
console.log((fail ? 'FAILED' : 'PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
}
