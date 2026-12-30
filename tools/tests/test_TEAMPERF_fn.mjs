// test_TEAMPERF_fn.mjs (patch TEAMPERF): the arithmetic of the performance report against answers worked out by hand (teamperf_world.mjs). No browser, no cloud.
//   TZ=America/Chicago node tools/tests/test_TEAMPERF_fn.mjs
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url'; import { world, EXPECT } from './teamperf_world.mjs';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), req = createRequire(import.meta.url);
const C = req(path.join(R, 'teamperf-core.js')), AI = req(path.join(R, 'aiwork-core.js')), ONE = req(path.join(R, 'onesource-core.js'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  → got ' + JSON.stringify(x))); };
const eq = (n, a, b) => T(n + ' = ' + JSON.stringify(b), JSON.stringify(a) === JSON.stringify(b), a);
function setup(now, o) {
  const w = world(now); o = o || {}; const low = x => String(x || '').toLowerCase(), isEst = n => /^(ed estimator|carl changed)$/.test(low(n));
  const opts = { isEst, today: l => l.estimator || '', nameOf: k => (w.users.find(u => low(u.email) === low(k) || low(u.id) === low(k)) || {}).name || '' };
  const kinds = u => ({ owner: u.role === 'Admin', pm: /^Project Manager$/.test(u.role), apm: /Assistant/.test(u.role), office: /Office/.test(u.role), est: u.role === 'Estimator' });
  const D = Object.assign({}, w, o.data || {}); D.aiwork = w.aiwork.map(r => r.value);
  const X = C.make(D, Object.assign({ now, ai: AI, aiOpts: opts, isBid: l => l.type === 'Commercial', kinds, inv: ONE.inv, since: { activity: '2026-01-01', ai: '2026-01-01' }, overdue: r => r.id === 'I2', finished: p => p.status === 'Completed' }, o.opts || {}));
  return { w, X };
}
const NOW = Date.parse('2026-12-28T22:00:00Z'), { w, X } = setup(NOW), P = C.period('30', X.today);
eq('last 30 days', [P.from, P.to, P.pfrom, P.pto], ['2026-11-29', '2026-12-28', '2026-10-30', '2026-11-28']);
eq('last month', (x => [x.from, x.to, x.days])(C.period('last', '2026-03-05')), ['2026-02-01', '2026-02-28', 28]);
eq('own dates typed the wrong way round, and past today', (x => [x.from, x.to])(C.period('own', '2026-12-28', '2026-12-31', '2026-12-20')), ['2026-12-20', '2026-12-28']);
eq('a day alone stays that day', C.when('2026-12-20T00:00:00.000Z'), { d: '2026-12-20', t: null });
eq('11:30 PM in Memphis is still that day', C.when('2026-12-09T05:30:00.000Z').d, '2026-12-08');
eq('a typed Memphis clock time, winter and summer', [new Date(C.wall('2026-12-20T17:00')).toISOString(), new Date(C.wall('2026-07-01T17:00')).toISOString()], ['2026-12-20T23:00:00.000Z', '2026-07-01T22:00:00.000Z']);
const by = n => X.people.find(p => p.name === n), val = m => m.f === 'of' && m.v != null ? m.v + ' of ' + m.of : m.f === 'of' ? null : m.v;
for (const n of Object.keys(EXPECT).filter(k => by(k))) {
  const a = X.person(by(n).key, P.from, P.to), b = X.person(by(n).key, P.pfrom, P.pto), e = EXPECT[n];
  for (const k of Object.keys(e)) { if (k === 'attention') { eq(n + ' · attention', a.attention, e[k]); continue; } const x = e[k];
    if (Array.isArray(x)) eq(n + ' · ' + k + ' (now, before)', [val(a.q[k]), val(b.q[k])], x.map(v => v === '0 of 0' ? null : v)); else eq(n + ' · ' + k, val(a.q[k]), x); }
}
const ed = X.person('est1@demo.test', P.from, P.to), titles = l => l.map(r => r.id.replace(/^l:/, '')).sort();
eq('Ed’s list has only what is assigned to him', titles(ed.rows), ['L1', 'L10', 'L11', 'L12', 'L13', 'L2', 'L3', 'L4', 'L5', 'L9']);
const everything = JSON.stringify(ed); T('nothing of L6 (taken away), L7 (nobody), L8 (homeowner) anywhere on Ed’s page', !/Elm Office|Birch Hotel|Demo Homeowner|l:L14/.test(everything), everything.match(/Elm Office|Birch Hotel|Demo Homeowner|l:L14/));
eq('Ed · missing', ed.miss.map(g => [g.k, titles(g.recs)]), [['past', ['L4']], ['soon', ['L10']], ['nodue', ['L5']], ['notake', ['L13', 'L2', 'L9']], ['noamt', ['L13']], ['draft', ['L4']], ['nothing', ['L10', 'L5']]]);
const L3 = ed.rows.find(r => r.id === 'l:L3'); eq('the row of L3', [L3.asg, L3.due, L3.take, L3.late, L3.sent, L3.time, L3.res], [w.d(16), w.d(6), w.d(7), true, w.d(6), 'no', 'lost']);
eq('a bid marked Submitted at 8 PM on the due day is not late', ed.rows.find(r => r.id === 'l:L2').time, 'yes');
eq('taken over: L12 was given one minute before the first day', ed.q.assigned.recs.some(r => r.id === 'l:L12'), false);
const own = X.person('owner1@demo.test', P.from, P.to); eq('the owner has the bid he took over, and its takeoff', [own.q.sent.v, own.q.takeoffs.v, own.blocks.map(b => b.k)], [1, 1, ['owner', 'est']]);
const chg = X.person('chg1@demo.test', P.from, P.to); eq('role changed: PM page plus the bids he had', chg.blocks.map(b => b.k), ['pm', 'est']);
const nw = X.person('new1@demo.test', P.from, P.to); eq('an empty person: noughts and blanks, no error', [nw.q.active.v, nw.q.joblog.txt, nw.miss.length, nw.rows.length], [0, 'No active jobs', 0, 0]);
for (const n of ['Andy Assist', 'Stu Super']) { const p = X.person(by(n).key, P.from, P.to); T(n + ': no money anywhere on the page', !/\$|invoice/i.test(JSON.stringify(p.blocks.map(b => b.list.map(k => p.q[k]))) + JSON.stringify(p.miss)), JSON.stringify(p.miss).slice(0, 300)); }
const t = X.team(P.from, P.to), N = t.notes; eq('team: one row a person who is here', t.rows.length, 11); eq('team: grouped by role', [t.rows[0].role, t.rows[1].role, t.rows.at(-1).role], ['estimator', 'pm', 'owner']);
eq('team · work without the right assignment', titles(N.unassigned), ['L6', 'L7', 'e:E20']); eq('team · old automatic rule, not counted', titles(N.oldauto), EXPECT.oldauto); eq('team · on somebody by the CRM, counted', titles(N.bysystem), EXPECT.bysystem);
eq('team · no name', N.noname.length, EXPECT.noname); eq('team · no PM', N.nopm.length, EXPECT.nopm); eq('team · left', N.left.map(x => x.title), EXPECT.left);
const pt = C.points(ed, X.person('est1@demo.test', P.pfrom, P.pto), 30, {}); T('at most three points, each with numbers and a step', pt.better.length === 3 && pt.better.every(x => x.n && x.step), pt.better); console.log('  ' + JSON.stringify(pt));
eq('an empty person gets no praise and no blame', (x => [x.good.length, x.better.length])(C.points(nw, X.person('new1@demo.test', P.pfrom, P.pto), 30, {})), [0, 0]);
eq('a target is only used when typed; months are scaled to the dates', [C.target({}, 'estimator', 'sent', 30), C.target({ estimator: { sent: 9 } }, 'estimator', 'sent', 10), C.target({ estimator: { ontime: 90 } }, 'estimator', 'ontime', 10)], [null, 3, 90]);
{ const q = setup(NOW, { data: { activity: w.activity.filter(r => r.value.day >= '2026-12-26').concat(w.activity.filter(r => r.value.email === 'est1@demo.test' && r.value.day === '2026-12-25').map(r => r)) }, opts: { since: { activity: '2026-12-26', ai: '2026-12-28' }, src: { photos: 'failed' } } }).X, a = q.person('est1@demo.test', P.from, P.to), b = q.person('est1@demo.test', P.pfrom, P.pto), s = q.person('super1@demo.test', P.from, P.to); eq('not recorded is said, never 0', [b.q.actdays.txt, b.q.takeoffs.txt, s.q.photos.txt, /Counted from Dec 26/.test(a.q.actdays.note)], ['Not recorded', 'Not recorded', 'Could not be read', true]); }
{ const s = setup(Date.parse('2026-12-29T05:59:00Z')).X.today, n = setup(Date.parse('2026-12-29T06:01:00Z')).X.today; eq('midnight in Memphis turns the day', [s, n], ['2026-12-28', '2026-12-29']); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
