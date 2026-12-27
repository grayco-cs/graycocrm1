/* test_OFFTICK_fn.mjs <repo folder>: no signal: a PM ticks one line of a job's list; the office changes the same job in that time. When the
   phone is back his tick goes onto the newer copy and nothing of the office's is taken off. Made-up data. */
import path from 'path'; import { createRequire } from 'module';
const C = createRequire(import.meta.url)(path.join(path.resolve(process.argv[2] || '.'), 'localsafe-core.js'));
let good = 0, bad = 0; const ok = (c, t, x) => { if (c) good++; else bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x))); };
const T = m => '2026-12-26T10:' + String(m).padStart(2, '0') + ':00.000Z', I = (id, x) => Object.assign({ id, subject: 'q ' + id, status: 'open' }, x || {}), J = (m, l) => ({ id: 'P', name: 'Job', updatedAt: T(m), rfis: l });
/* what he had, what he makes of it (one or more saves), what the office has by then → what goes up */
function go(base, saves, cloud, was){ const ob = C.newOutbox(), B = C.baseOf([base]); saves.forEach((r, i) => { if (i && !was && C.takenBack) C.takenBack(ob, 'projects', [r], B); C.addEntries(ob, C.diff('projects', [r], B, { now: Date.parse(r.updatedAt), why: 'offline', itemsWas: (id, f) => id === 'P' ? (was ? was(i, f) : base[f]) : null }), 'offline', Date.parse(r.updatedAt)); });
  const r = C.applyEntries([cloud], JSON.parse(JSON.stringify(C.pending(ob))), {}); return r.list[0].rfis.map(x => x.id + ':' + x.status + (x.answer ? '(' + x.answer + ')' : '')).join(); }
const b = J(0, [I('R1'), I('R2')]), tick = J(5, [I('R1', { status: 'answered' }), I('R2')]); let g;
g = go(b, [tick], J(6, [I('R1'), I('R2'), I('T')])); ok(g === 'R1:answered,R2:open,T:open', 'his tick is on the newer copy, the office\'s item stays', g);
g = go(b, [tick], J(6, [I('R1'), I('R2', { status: 'closed' })])); ok(g === 'R1:answered,R2:closed', 'the office ticked another line: both ticks', g);
g = go(b, [tick], J(6, [I('R1', { answer: 'yes' }), I('R2')])); ok(g === 'R1:answered(yes),R2:open', 'another part of the same line: both changes', g);
g = go(b, [tick], J(6, [I('R1', { status: 'void', updatedAt: T(6) }), I('R2')])); ok(g === 'R1:void,R2:open', 'the same part, the office\'s has a later time of its own: it stays', g);
g = go(b, [tick, J(7, [I('R1'), I('R2')])], J(8, [I('R1'), I('R2'), I('T')])); ok(g === 'R1:open,R2:open,T:open', 'ticked and taken back with no signal: open', g);
g = go(b, [tick, J(7, [I('R1'), I('R2', { status: 'closed' })])], J(8, [I('R1', { status: 'answered' }), I('R2')]), i => i ? tick.rfis : b.rfis); ok(g === 'R1:open,R2:closed', 'his tick had gone up, then he took it back with no signal: open', g);
g = go(b, [J(5, [I('R1'), I('R2'), I('M')])], J(6, [I('R1'), I('R2'), I('T')])); ok(g === 'R1:open,R2:open,T:open,M:open', 'his new line and the office\'s new line: both', g);
g = go(b, [J(5, [I('R2')])], J(6, [I('R1'), I('R2'), I('T')])); ok(g === 'R1:open,R2:open,T:open', 'a line taken off with no signal: the newer copy keeps it (nothing is lost)', g);
g = go(b, [tick], J(6, [I('R1'), I('R2'), I('T')]), () => null); ok(g === 'R1:open,R2:open,T:open', 'the screen had not shown the newer copy yet: nothing is turned back', g);
const one = (saves, cloud) => { const ob = C.newOutbox(), B = C.baseOf([{ id: 'P', name: 'Job', note: 'a', updatedAt: T(0) }]); saves.forEach((x, i) => { const r = Object.assign({ id: 'P', name: 'Job', note: 'a' }, x); if (i && C.takenBack) C.takenBack(ob, 'projects', [r], B); C.addEntries(ob, C.diff('projects', [r], B, { now: Date.parse(r.updatedAt), why: 'offline' }), 'offline', Date.parse(r.updatedAt)); }); return C.applyEntries([cloud], C.pending(ob), {}).list[0]; };
g = one([{ note: 'b', updatedAt: T(5) }, { note: 'a', updatedAt: T(7) }], { id: 'P', name: 'Job', note: 'a', updatedAt: T(8) }); ok(g.note === 'a', 'a field changed and changed back with no signal: as it was', g);
g = one([{ note: 'b', name: 'New', updatedAt: T(5) }, { note: 'a', name: 'New', updatedAt: T(7) }], { id: 'P', name: 'Job', note: 'a', updatedAt: T(8) }); ok(g.note === 'a' && g.name === 'New', '  his other change of that job still goes up', g);
console.log('OFFTICK_fn ' + good + '/' + (good + bad)); process.exit(bad ? 1 : 0);
