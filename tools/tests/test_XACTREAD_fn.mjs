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
  console.log((fail ? 'FAILED' : 'PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
}
