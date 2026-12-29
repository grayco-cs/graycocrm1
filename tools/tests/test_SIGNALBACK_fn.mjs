/* test_SIGNALBACK_fn.mjs [build dir] — a tick made with no signal goes up once the signal is back (part 3 of test_TWOSAVE.mjs on a made-up clock, many orders; the page's own code). Made-up data only.
   A PM works on job 2 with the office, then loses his signal and ticks an item on job 3; the office adds one to job 3 meanwhile. The signal comes back: his tick is with the office within 30 seconds, every time,
   and the office's item stays. On a good computer, without the live line, and on a slow phone that stops for a moment now and then. N=60 for more orders. */
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), B = path.resolve(process.argv[2] || path.join(here, '../..')), { world } = await import(pathToFileURL(path.join(here, 'lib/jobsim.mjs')).href);
const N = +process.env.N || 25, U = '2026-12-20T15:00:00Z', I = id => ({ id, n: id, subject: 'item#' + id, status: 'open' }); let bad = 0;
for (const [name, opt] of [['a good computer', {}], ['without the live line', { feed: false }], ['a slow phone', { feed: false, lat: [60, 600], slow: 3000, freeze: 2500 }]]) {
  const took = [], late = []; let lost = 0, errs = 0;
  for (let s = 1; s <= N; s++) {
    const W = world(B, s, Object.assign({ lat: [40, 200] }, opt));
    W.cset('projects', [1, 2, 3, 4].map(n => ({ id: 'P' + n, autoPO: 'T20' + n, name: 'Place ' + n, client: 'K' + n, address: n + ' B St', status: 'active', rfis: [I('R1'), I('R2')], createdAt: U, updatedAt: U }))); for (const k of ['schedule', 'leads', 'expenses', 'invs']) W.cset(k, []);
    const a = W.computer('office'), p = W.computer('pm'); await W.run(20000);
    const st = (n, id) => ((((W.cget('projects') || []).find(x => x.id === 'P' + n) || {}).rfis || []).find(r => r.id === id) || {}).status;
    const save = (c, n, fn) => c.edit('projects', 'P' + n, q => { q.rfis = fn(q.rfis || []); q.updatedAt = new Date(W.now).toISOString(); return q; }), tick = (c, n, id, v) => save(c, n, L => L.map(x => x.id === id ? Object.assign({}, x, { status: v }) : x));
    tick(p, 2, 'R1', 'answered'); await W.run(200); tick(a, 2, 'R2', 'answered'); await W.until(() => st(2, 'R1') === 'answered' && st(2, 'R2') === 'answered', 60000); await W.run(9000);
    tick(p, 2, 'R1', 'open'); await W.until(() => st(2, 'R1') === 'open', 60000); await W.run(10000);
    p.online(false); tick(p, 3, 'R1', 'answered'); await W.run(3000); save(a, 3, L => L.concat([I('THEIRS')])); await W.until(() => st(3, 'THEIRS'), 60000); await W.run(3000);
    const t0 = W.now; p.online(true); const ok = await W.until(() => st(3, 'R1') === 'answered', 30000);
    if (ok) took.push((W.now - t0) / 1000); else late.push(s); if (!st(3, 'THEIRS')) lost++; errs += W.errs.length;
  }
  took.sort((x, y) => x - y); const good = !late.length && !lost && !errs; if (!good) bad++;
  console.log((good ? '  ok   ' : '  FAIL ') + name + ': ' + took.length + ' of ' + N + ' ticks reached the office within 30 s (middle ' + took[took.length >> 1] + ' s, longest ' + took[took.length - 1] + ' s)' + (late.length ? '; not in time: order ' + late.join(', ') : '') + (lost ? '; ' + lost + ' items of the office gone' : '') + (errs ? '; ' + errs + ' page errors' : ''));
}
/* 2: his tick and the office's on two items of one job, then he takes his own back while the office's is not on his screen yet (a slow phone, just opened). His goes up within a minute, both ways, and the office's stays */
for (const [name, opt] of [['a slow phone, just opened', { feed: false, lat: [60, 600], slow: 3000, freeze: 2500 }], ['the same with the live line', { lat: [60, 600], slow: 3000, freeze: 2500 }]]) {
  const late = [], undone = []; let unseen = 0;
  for (let s = 1; s <= N; s++) { let q = s * 7919 >>> 0; const D = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; }, W = world(B, s, opt);
    W.cset('projects', [1, 2, 3, 4].map(n => ({ id: 'P' + n, autoPO: 'T20' + n, name: 'Place ' + n, client: 'K' + n, address: n + ' B St', status: 'active', rfis: [I('R1'), I('R2')], createdAt: U, updatedAt: U }))); for (const k of ['schedule', 'leads', 'expenses', 'invs']) W.cset(k, []);
    const a = W.computer('office'), p = W.computer('pm'), of = (l, id) => ((((l || []).find(x => x.id === 'P2') || {}).rfis || []).find(r => r.id === id) || {}).status, st = id => of(W.cget('projects'), id); await W.run(20000);
    const tick = (c, id, v) => c.edit('projects', 'P2', q => { q.rfis = (q.rfis || []).map(x => x.id === id ? Object.assign({}, x, { status: v }) : x); q.updatedAt = new Date(W.now).toISOString(); return q; });
    tick(p, 'R1', 'answered'); await W.run(Math.floor(D() * 2500)); tick(a, 'R2', 'answered'); if (!await W.until(() => st('R1') === 'answered' && st('R2') === 'answered', 60000)) { late.push(s); continue; }
    await W.run(3000 + Math.floor(D() * 9000)); if (of(p.scr('projects'), 'R2') !== 'answered') unseen++; tick(p, 'R1', 'open'); if (!await W.until(() => st('R1') === 'open', 60000)) late.push(s); await W.run(10000); if (st('R2') !== 'answered') undone.push(s); }
  const good = !late.length && !undone.length; if (!good) bad++;
  console.log((good ? '  ok   ' : '  FAIL ') + name + ': ' + N + ' orders (' + unseen + ' where the office\'s was not on his screen yet)' + (late.length ? '; his tick not there within a minute: order ' + late.join(', ') : '') + (undone.length ? '; the office\'s tick undone: order ' + undone.join(', ') : ''));
}
console.log('SIGNALBACK ' + (5 - bad) + '/5'); process.exit(bad ? 1 : 0);
