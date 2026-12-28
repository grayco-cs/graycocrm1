// test_PMTEXTFIX.mjs [worktree] — patch PMTEXTFIX (owner 12/14).
//   A. the 10-minute CRM job run (jobassign.sweepCrm) only announces a REAL new PM / estimator assignment:
//      a job back from Closed / archived, a name that now resolves, a merge / id change, a run with no staff list → nothing;
//      a different person with a person-made assignLog entry → ONE notice + ONE text in work hours; a brand-new job → ONE.
//   B. 💲 Monthly prices: number → blank / 0 is "no price now", never a "-100 %" drop; "N changed" = real changes only.
// Offline: jobassign's I/O (_D) swapped for in-memory fakes; made-up people and jobs; roles only.
// Usage: node tools/tests/test_PMTEXTFIX.mjs [worktree]
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const JA = require(path.join(BUILD, 'netlify/functions/_lib/jobassign.js'));

let T = Date.parse('2026-12-14T13:08:00-06:00');   /* a Monday, 1:08 PM Central (work hours) */
const ISO = t => new Date(t).toISOString();
const OWN = 'owner@grayco-cs.com', PM = 'pm@grayco-cs.com', PM2 = 'pm2@grayco-cs.com', EST = 'est@grayco-cs.com';
const people = { [OWN]: 'Demo Owner', [PM]: 'Demo PM', [PM2]: 'Demo PM Two', [EST]: 'Demo Estimator' };
const mkIx = (list) => { const ix = { byEmail: {}, byId: {}, byName: {}, byUid: {}, uid: {}, role: {}, admin: {}, user: {}, staff: {} };
  Object.keys(list).forEach(e => { ix.byEmail[e] = { email: e, name: list[e] }; ix.byName[list[e].toLowerCase()] = e; }); return ix; };
let IX = mkIx(people);
let KV = {}; const POSTS = [], TEXTS = [];
Object.assign(JA._D, {
  now: () => T,
  kvCas: async (k, f) => { const nv = f(KV[k] ? JSON.parse(JSON.stringify(KV[k])) : null); if (nv !== undefined) KV[k] = nv; return { ok: true }; },
  kvGet: async k => KV[k] || null,
  people: async () => ({}),
  post: async m => { POSTS.push(m); return true; },
  target: async () => 'assignee',
  quiet: async () => false,
  textsOn: async () => true,
  text: async (e, body) => { TEXTS.push({ e, body }); return { sent: 1 }; }
});
const run = (projects, ix) => JA.sweepCrm(projects, { ix: ix || IX });
const job = (id, o) => Object.assign({ id, name: 'Demo job ' + id, status: 'Active' }, o || {});
const cnt = () => ({ p: POSTS.length, t: TEXTS.length });
const same = (a, b) => a.p === b.p && a.t === b.t;

console.log('A. CRM jobs — only real new assignments');
/* boot: the owner has been PM on three old jobs for months; an unresolved PM on a fourth */
let base = [job('Z1', { pm: 'Demo Owner', name: 'Demo Boardwalk Redecking' }), job('Z2', { pm: 'Demo Owner' }), job('Z3', { pm: 'Demo Owner', status: 'Closed' }), job('Z4', { pm: 'W. Demo' })];
let w = await run(base);
ok('A0 the first run takes note only', w.first === true && POSTS.length === 0 && TEXTS.length === 0, w);
let c0 = cnt();
/* (a) a job re-enters the run: Closed → Active (stage sync / no-auto-active / unarchive), Z1 archived and back */
await run([job('Z1', { pm: 'Demo Owner', archived: true }), job('Z2', { pm: 'Demo Owner' }), job('Z3', { pm: 'Demo Owner', status: 'Closed' }), job('Z4', { pm: 'W. Demo' })]);
w = await run([job('Z1', { pm: 'Demo Owner' }), job('Z2', { pm: 'Demo Owner' }), job('Z3', { pm: 'Demo Owner', status: 'Active' }), job('Z4', { pm: 'W. Demo' })]);
ok('A1 an old job re-appearing (Closed → Active, archived → back) → no notice, no text', same(cnt(), c0), { w, POSTS, TEXTS });
/* a job that was never in `seen` at all (e.g. it was closed before the first run, or the state lost it) */
w = await run([job('Z1', { pm: 'Demo Owner' }), job('Z2', { pm: 'Demo Owner' }), job('Z3', { pm: 'Demo Owner' }), job('Z4', { pm: 'W. Demo' }), job('Z5', { pm: 'Demo Owner', assignLog: [{ field: 'pm', to: 'Demo Owner', by: 'Demo Owner Two', at: '2025-03-01T10:00:00Z' }] })]);
ok('A1b an old job never seen before (assignLog months old) → nothing', same(cnt(), c0), { w, POSTS });
/* (b) the PM's name now resolves (people record fixed / pmEmail filled) */
w = await run([job('Z1', { pm: 'Demo Owner' }), job('Z2', { pm: 'Demo Owner' }), job('Z3', { pm: 'Demo Owner' }), job('Z4', { pm: 'W. Demo', pmEmail: OWN }), job('Z5', { pm: 'Demo Owner' })]);
ok('A2 a name that newly resolves to a staff e-mail → nothing', same(cnt(), c0), { w, POSTS });
/* a run whose staff list could not be read must not wipe `seen` (then the next run re-announced everything) */
w = await run([job('Z1', { pm: 'Demo Owner' })], mkIx({}));
const seenAfter = Object.keys((KV[JA.KEY] || {}).seen || {}).length;
w = await run([job('Z1', { pm: 'Demo Owner' }), job('Z2', { pm: 'Demo Owner' }), job('Z3', { pm: 'Demo Owner' }), job('Z4', { pm: 'W. Demo', pmEmail: OWN }), job('Z5', { pm: 'Demo Owner' })]);
ok('A2b a run with no staff list changes nothing; the next run sends nothing', seenAfter >= 5 && same(cnt(), c0), { seenAfter, POSTS });
/* (c) a merge: Z2 merged into a new id Z2B (dup archived with mergedInto), then undone */
w = await run([job('Z1', { pm: 'Demo Owner' }), job('Z2', { pm: 'Demo Owner', archived: true, mergedInto: 'Z2B' }), job('Z2B', { pm: 'Demo Owner', assignLog: [{ field: 'pm', to: 'Demo Owner', by: 'auto: duplicate merge', auto: 'duplicate merge', at: ISO(T - 60000) }] }), job('Z3', { pm: 'Demo Owner' }), job('Z4', { pm: 'W. Demo', pmEmail: OWN }), job('Z5', { pm: 'Demo Owner' })]);
w = await run([job('Z1', { pm: 'Demo Owner' }), job('Z2', { pm: 'Demo Owner' }), job('Z2B', { pm: 'Demo Owner' }), job('Z3', { pm: 'Demo Owner' }), job('Z4', { pm: 'W. Demo', pmEmail: OWN }), job('Z5', { pm: 'Demo Owner' })]);
ok('A3 a merge / id change (and its undo) → nothing', same(cnt(), c0), { w, POSTS });
/* a real PM change: Z1 owner → Demo PM Two, assigned by the owner a few minutes ago */
const cur = () => [job('Z1', { pm: 'Demo PM Two', assignLog: [{ field: 'pm', from: 'Demo Owner', to: 'Demo PM Two', by: 'Demo Owner', at: ISO(T - 5 * 60000) }] }), job('Z2', { pm: 'Demo Owner' }), job('Z2B', { pm: 'Demo Owner' }), job('Z3', { pm: 'Demo Owner' }), job('Z4', { pm: 'W. Demo', pmEmail: OWN }), job('Z5', { pm: 'Demo Owner' })];
w = await run(cur());
let pm2P = POSTS.filter(m => m.notify.some(n => n.e === PM2)), pm2T = TEXTS.filter(x => x.e === PM2);
ok('A4 a real PM change (a different person, a person-made assignLog entry) → ONE notice + ONE text in work hours', pm2P.length === 1 && pm2T.length === 1 && /Project Manager/.test(pm2T[0].body) && POSTS.length === c0.p + 1 && TEXTS.length === c0.t + 1, { w, POSTS, TEXTS });
w = await run(cur());
ok('A4b the next run → nothing again', POSTS.length === c0.p + 1 && TEXTS.length === c0.t + 1, w);
/* from empty to a person with a fresh person-made log entry */
const c1 = cnt();
w = await run(cur().concat([job('Z6', { pm: '', estimator: '' })]));
w = await run(cur().concat([job('Z6', { pm: 'Demo PM', assignLog: [{ field: 'pm', from: '', to: 'Demo PM', by: 'Demo Owner', at: ISO(T - 2 * 60000) }] })]));
ok('A5 empty → a person, assigned by someone a minute ago → ONE notice + text', POSTS.length === c1.p + 1 && TEXTS.filter(x => x.e === PM).length === 1, { w, POSTS });
/* brand-new job with a PM + estimator */
const c2 = cnt();
w = await run(cur().concat([job('Z6', { pm: 'Demo PM' }), job('N1', { pm: 'Demo PM Two', estimator: 'Demo Estimator', createdAt: ISO(T - 30 * 60000), createdBy: 'Demo Owner' })]));
ok('A6 a brand-new job with a PM and an estimator → ONE notice + text each', POSTS.length === c2.p + 2 && TEXTS.filter(x => x.e === EST).length === 1 && TEXTS.filter(x => x.e === PM2).length === 2, { w, POSTS: POSTS.slice(c2.p), TEXTS });
/* self assignment stays silent; an auto entry does not count */
const c3 = cnt();
w = await run(cur().concat([job('Z6', { pm: 'Demo PM' }), job('N1', { pm: 'Demo PM Two', estimator: 'Demo Estimator', createdAt: ISO(T - 30 * 60000) }), job('Z7', { pm: 'Demo PM', assignLog: [{ field: 'pm', to: 'Demo PM', by: 'auto: GrayCo Photos import', auto: 'GrayCo Photos import', at: ISO(T - 60000) }] }), job('Z8', { pm: 'Demo PM Two', assignLog: [{ field: 'pm', to: 'Demo PM Two', by: 'Demo PM Two', at: ISO(T - 60000) }] })]));
ok('A7 an auto assignLog entry → nothing; a person who put himself on → nothing', same(cnt(), c3), { w, POSTS: POSTS.slice(c3.p) });

console.log('B. 💲 Monthly prices text');
const blk = fs.readFileSync(path.join(BUILD, 'tools/patch_PBEST.block.js'), 'utf8');
const a = blk.indexOf('/* patch PMTEXTFIX */ function pcPrice'), b = blk.indexOf('function addTodo');
ok('B0 the fix is in the block and in index.html', a > 0 && b > a && fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8').indexOf('/* patch PMTEXTFIX */ function pcPrice') > 0);
const batchText = new Function(blk.slice(a, b) + '; return batchText;')();
const pend = [{ name: 'Demo sod material', oldCost: 4.25, newCost: null }, { name: 'Demo mulch', oldCost: 3, newCost: 0 }, { name: 'Demo gravel', oldCost: 40, newCost: 30 }, { name: 'Demo pavers', oldCost: 2, newCost: 2.5 }]
  .concat(Array.from({ length: 5 }, (_, i) => ({ name: 'Demo new ' + i, oldCost: null, newCost: 10 + i })), [{ name: 'Demo blank rate', oldCost: 0, newCost: 12 }]);
const t = batchText({ kind: 'online' }, pend), all = t.title + ' ' + t.body;
ok('B1 number → blank / 0 is never a drop (no "-100%"), counted as "no price now"', !/-100%/.test(all) && /2 with no price now/.test(t.body) && !/sod material -/.test(all), t);
ok('B2 "N changed" counts only real number → number changes (1 up, 1 down)', /: 2 changed \(1 up, 1 down\)/.test(t.title) && /Down most: Demo gravel -25%/.test(t.body) && /Up most: Demo pavers \+25%/.test(t.body), t);
ok('B3 blank / 0 old price → "no price yet" (6), never a rise', /6 with no price yet/.test(t.body) && !/blank rate \+/.test(all), t);
const t2 = batchText({ kind: 'online' }, [{ name: 'Demo sod', oldCost: 9.5, newCost: '' }]);
ok('B4 only a missing price → "1 with no price now" (PRICETITLE), nothing invented', /: 1 with no price now — review$/.test(t2.title) && !/changed/.test(t2.title) && /1 with no price now/.test(t2.body) && !/Down most/.test(t2.body), t2);

const n = R.filter(Boolean).length;
console.log((n === R.length ? 'PASS ' : 'FAIL ') + n + '/' + R.length);
process.exit(n === R.length ? 0 : 1);
