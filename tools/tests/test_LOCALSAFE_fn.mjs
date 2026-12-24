// test_LOCALSAFE_fn.mjs — patch LOCALSAFE on its own (no browser): the rules (/localsafe-core.js) and the server
// (netlify/functions/localsafe.js, localsafe-scheduled.js). Nothing leaves the machine: gc_admin_kv / gc_kv, the sign-in check, the 🔔 post,
// the push and the quiet hours are in-memory stand-ins. Made-up jobs and people only.
//   1. per record: a change is kept as record id + changed fields + when; a second change of the same record merges into it;
//      a held write's entry survives a "reload" (the outbox is plain data);
//   2. two devices' queued edits to different fields of the same record both land; the same field → the newer; notes union by id;
//   3. never brought back: a record archived / deleted LATER than the queued edit (deleted earlier → parked, not brought back either);
//   4. the admins' alert: a refusal at once, the rest after 30 min; ONCE per device per reason per 6 h; "✅ caught up" once; no customer data;
//   5. the nightly cross-check flags a cloud list that lost records (and only when most devices, at least two, have more);
//   6. a restore needs an admin's tap; asking / reading the inbox is Owner / admin only; offering needs a staff sign-in; portals refused.
//   node tools/tests/test_LOCALSAFE_fn.mjs
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-key-test';
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const C = require(path.join(ROOT, 'localsafe-core.js'));
const T0 = Date.parse('2026-12-17T15:00:00Z');
const at = m => new Date(T0 + m * 60e3).toISOString();
const clone = v => JSON.parse(JSON.stringify(v));

/* made-up jobs (the "cloud" list as the devices last pulled it) */
const CLOUD0 = [
  { id: 'P1', name: 'Sample Deck', client: 'Sample Homeowner A', clientPhone: '9015550101', address: '101 Demo St', status: 'Active', notes: [{ id: 'n1', text: 'Kickoff call', at: at(-600) }], updatedAt: at(-600) },
  { id: 'P2', name: 'Sample Porch', client: 'Sample Homeowner B', address: '202 Demo Ave', status: 'Active', updatedAt: at(-600) },
  { id: 'P3', name: 'Sample Roof', client: 'Sample Homeowner C', address: '303 Demo Rd', status: 'Active', updatedAt: at(-600) }
];

console.log('1 · per record: id + changed fields + when; merged; survives a reload');
{
  const base = C.baseOf(CLOUD0);
  const mine = clone(CLOUD0); mine[0].endDate = '2027-01-20'; mine[0].updatedAt = at(1);
  mine.push({ id: 'P9', name: 'Sample Shed', client: 'Sample Homeowner D', status: 'Active', updatedAt: at(2) });
  const es = C.diff('projects', mine, base, { now: T0 + 3 * 60e3, why: 'held' });
  ok(es.length === 2, 'two changed records (one edited, one new) — nothing else', es.map(e => e.id));
  const e1 = es.find(e => e.id === 'P1');
  ok(e1 && JSON.stringify(Object.keys(e1.f)) === '["endDate"]' && e1.at.endDate === at(1) && e1.u === at(1) && e1.was.endDate, 'the edit is the changed field only, with its time and the base it changed from', e1);
  ok(es.find(e => e.id === 'P9').isNew, 'a new record is marked new');
  const o = C.newOutbox(); C.addEntries(o, es, 'held', T0 + 3 * 60e3);
  const mine2 = clone(mine); mine2[0].status = 'On hold'; mine2[0].updatedAt = at(5);
  C.addEntries(o, C.diff('projects', mine2, base, { now: T0 + 6 * 60e3, why: 'held' }), 'held', T0 + 6 * 60e3);
  const m1 = o.items['projects|P1'];
  ok(Object.keys(o.items).length === 2 && m1.f.endDate === '2027-01-20' && m1.f.status === 'On hold' && m1.t === T0 + 3 * 60e3, 'a second change of the same record merges into its entry (first time kept)', m1);
  const reloaded = C.okOutbox(JSON.parse(JSON.stringify(o)));
  ok(C.pending(reloaded).length === 2 && C.summary(reloaded, T0 + 7 * 60e3).reasons.held.n === 2, 'the outbox is plain data: after a reload the held changes are still there');
  const noBase = C.diff('projects', mine, null, { now: T0 + 3 * 60e3, since: at(0) });
  ok(noBase.length === 2 && noBase.every(e => e.was[Object.keys(e.f)[0]] === null), 'no base yet: the records saved since the last good upload are kept (all fields, base unknown)', noBase.map(e => e.id));
}

console.log('2 · two devices, one record, different fields — both land; same field → newer; notes union');
{
  const base = C.baseOf(CLOUD0);
  const A = clone(CLOUD0); A[0].endDate = '2027-02-01'; A[0].notes = A[0].notes.concat([{ id: 'nA', text: 'Phone note', at: at(10) }]); A[0].updatedAt = at(10);
  const B = clone(CLOUD0); B[0].status = 'Punch list'; B[0].notes = B[0].notes.concat([{ id: 'nB', text: 'Desk note', at: at(20) }]); B[0].updatedAt = at(20);
  const eA = C.diff('projects', A, base, { now: T0 + 11 * 60e3 }), eB = C.diff('projects', B, base, { now: T0 + 21 * 60e3 });
  let cloud = clone(CLOUD0);
  cloud = C.applyEntries(cloud, eB).list;   /* B came back online first */
  cloud = C.applyEntries(cloud, eA).list;   /* then A */
  const p = cloud.find(r => r.id === 'P1');
  ok(p.endDate === '2027-02-01' && p.status === 'Punch list', 'both edits land (A: end date, B: status)', p);
  ok(p.notes.map(n => n.id).join(',') === 'n1,nB,nA', 'both notes are kept (union by id)', p.notes);
  ok(p.updatedAt === at(20), 'the record keeps the newest save stamp');
  const other = C.applyEntries(clone(CLOUD0), eA).list; const back = C.applyEntries(other, eB).list.find(r => r.id === 'P1');
  ok(back.endDate === '2027-02-01' && back.status === 'Punch list', 'the other order gives the same record');
  /* the same field on both: the newer change wins */
  const A2 = clone(CLOUD0); A2[1].status = 'Lost'; A2[1].updatedAt = at(30);
  const B2 = clone(CLOUD0); B2[1].status = 'Won'; B2[1].updatedAt = at(40);
  let c2 = C.applyEntries(clone(CLOUD0), C.diff('projects', B2, base, {})).list;
  c2 = C.applyEntries(c2, C.diff('projects', A2, base, {})).list;
  ok(c2[1].status === 'Won', 'the same field changed on both: the newer change wins (the older queued one does not overwrite it)', c2[1]);
  ok(typeof C.notesUnion === 'function' && C.notesUnion([{ id: 'a', t: 1 }], [{ id: 'a', t: 1 }, { id: 'b' }]).length === 2, 'notesUnion is the shared helper (fix-pmjan can call it)');
  ok(C.reflected(cloud, eA[0]) && !C.reflected(clone(CLOUD0), eA[0]), 'reflected(): the list carries the entry (sent) / does not yet');
}

console.log('3 · never brought back: archived / deleted later than the edit');
{
  const base = C.baseOf(CLOUD0);
  const A = clone(CLOUD0); A[2].name = 'Sample Roof (re-measured)'; A[2].updatedAt = at(10);
  const es = C.diff('projects', A, base, {});
  const cloud = clone(CLOUD0); cloud[2] = Object.assign({}, cloud[2], { archived: true, archivedAt: at(50), updatedAt: at(50) });
  const r = C.applyEntries(cloud, es);
  ok(!r.changed && r.list[2].archived === true && r.list[2].name === 'Sample Roof' && r.skipped[0].why === 'archived-later', 'a queued edit does not touch (or bring back) a record archived later', r.skipped);
  const gone = clone(CLOUD0).filter(x => x.id !== 'P3');
  const r2 = C.applyEntries(gone, es, { 'projects:P3': at(50) });
  ok(!r2.changed && !r2.list.some(x => x.id === 'P3') && r2.skipped[0].why === 'deleted-later', 'a record deleted later (tombstone) is not brought back', r2.skipped);
  const r3 = C.applyEntries(gone, es, { 'projects:P3': at(5) });
  ok(!r3.changed && r3.skipped[0].why === 'deleted-before', 'deleted before the edit: parked for an admin, not brought back either', r3.skipped);
  const archBefore = clone(CLOUD0); archBefore[2] = Object.assign({}, archBefore[2], { archived: true, archivedAt: at(1), updatedAt: at(1) });
  const r4 = C.applyEntries(archBefore, es);
  ok(r4.changed && r4.list[2].name === 'Sample Roof (re-measured)' && r4.list[2].archived === true, 'archived BEFORE the edit: the edit lands and the record stays archived');
  const o = C.newOutbox(); C.addEntries(o, es, 'offline', T0); C.park(o, 'projects', 'P3', 'archived-later', T0);
  ok(!C.pending(o).length && o.parked.length === 1 && o.parked[0].f.name, 'a skipped change is parked (kept, with the change) — not dropped');
}

console.log('4 · the admins\' alert: once per device per reason per 6 h, no customer data');
{
  const base = C.baseOf(CLOUD0);
  const A = clone(CLOUD0); A[0].client = 'Sample Homeowner A (new phone)'; A[0].clientPhone = '9015550199'; A[0].updatedAt = at(1);
  const o = C.newOutbox(); C.addEntries(o, C.diff('projects', A, base, { now: T0 }), 'held', T0);
  let p = C.alertPlan(o, T0);
  ok(JSON.stringify(p.send) === '["held"]', 'held (the cloud refused): told at once', p.send);
  C.told(o, p.send, T0);
  ok(!C.alertPlan(o, T0 + 5 * 3600e3).send.length, 'not again within 6 hours');
  ok(JSON.stringify(C.alertPlan(o, T0 + 6 * 3600e3 + 1).send) === '["held"]', 'again after 6 hours');
  const o2 = C.newOutbox(); C.addEntries(o2, C.diff('projects', A, base, { now: T0 }), 'offline', T0);
  ok(!C.alertPlan(o2, T0 + 29 * 60e3).send.length && JSON.stringify(C.alertPlan(o2, T0 + 30 * 60e3).send) === '["offline"]', 'offline / no answer: told only once a change waited 30 minutes');
  const st = C.statusOf(o, T0 + 60e3, { role: 'Project Manager', kind: 'phone' });
  const js = JSON.stringify(st) + C.alertText(st, 'held', T0 + 60e3);
  ok(!/Sample|Demo|9015550|Homeowner|P1/.test(js), 'the status and the alert carry no customer data (no names, addresses, phones, record ids)', js);
  ok(/^⚠ Project Manager on phone has 1 change not saved to the cloud since \d{1,2}:\d\d [AP]M — this copy of the CRM was out of date/.test(C.alertText(st, 'held', T0 + 60e3)), 'the alert reads "⚠ <role> on <device> has N changes not saved to the cloud since <time> — reason"', C.alertText(st, 'held', T0 + 60e3));
  C.markSent(o, 'projects', null, T0 + 2 * 3600e3);
  const pc = C.alertPlan(o, T0 + 2 * 3600e3); ok(pc.clear && !pc.send.length, 'all sent after an alert: "caught up" is due'); C.cleared(o);
  ok(!C.alertPlan(o, T0 + 2 * 3600e3).clear, '…once');
  ok(C.classify(401) === 'auth' && C.classify(403) === 'refused' && C.classify(503) === 'server' && C.classify(0, { online: false }) === 'offline' && C.classify(0) === 'timeout' && C.classify(0, { held: true }) === 'held', 'reasons: held, auth, refused (4xx), server (5xx), offline, timeout');
}

console.log('5 · the nightly cross-check');
{
  const rep = (dev, n, ago) => ({ dev, at: new Date(T0 - (ago || 1) * 3600e3).toISOString(), lists: { projects: { n, h: 'x' }, leads: { n: 40, h: 'y' } } });
  const f = C.crossCheck({ projects: { n: 360 }, leads: { n: 40 } }, [rep('d1', 375), rep('d2', 375), rep('d3', 376), rep('d4', 375), rep('d5', 360)], { now: T0 });
  ok(f.length === 1 && f[0].key === 'projects' && f[0].msg === '🧩 Jobs list: cloud has 360, 4 devices have 375 — check', 'a cloud list that lost records is flagged in plain words', f);
  ok(!C.crossCheck({ projects: { n: 360 } }, [rep('d1', 375)], { now: T0 }).length, 'one device alone is not enough');
  ok(!C.crossCheck({ projects: { n: 360 } }, [rep('d1', 375), rep('d2', 360), rep('d3', 360), rep('d4', 361)], { now: T0 }).length, 'not when most devices agree with the cloud');
  ok(!C.crossCheck({ projects: { n: 360 } }, [rep('d1', 375, 100), rep('d2', 375, 100)], { now: T0 }).length, 'old reports (over 3 days) are not used');
  ok(!C.crossCheck({ projects: { n: 360 } }, [rep('d1', 361), rep('d2', 362)], { now: T0 }).length, 'a difference of one or two (a record added a moment ago) is not flagged');
}

console.log('6 · a restore needs an admin tap');
{
  let threw = '';
  try { C.restoreApply(clone(CLOUD0), { id: 'P3', name: 'Sample Roof' }); } catch (e) { threw = e.message; }
  ok(/admin to tap Restore/.test(threw), 'no tap: refused', threw);
  try { C.restoreApply(clone(CLOUD0), { id: 'P3' }, { trusted: false, admin: true }); threw = ''; } catch (e) { threw = e.message; }
  ok(!!threw, 'a script (untrusted) "tap": refused');
  try { C.restoreApply(clone(CLOUD0), { id: 'P3' }, { trusted: true, admin: false }); threw = ''; } catch (e) { threw = e.message; }
  ok(!!threw, 'a non-admin tap: refused');
  const gone = clone(CLOUD0).filter(x => x.id !== 'P3');
  const r = C.restoreApply(gone, CLOUD0[2], { trusted: true, admin: true, at: T0 });
  ok(r.list.length === 3 && r.list[2].id === 'P3' && r.list[2].restoredAt && r.prev === null, 'an admin tap: the chosen copy is back (marked restored)');
  const rows = C.restoreRows(null, [{ dev: 'a', role: 'PM', kind: 'phone', rec: CLOUD0[2] }, { dev: 'b', role: 'Office', kind: 'computer', rec: Object.assign({}, CLOUD0[2], { name: 'Sample Roof v2' }) }]);
  ok(rows.cloudMissing && rows.rows.find(x => x.field === 'name').differs && rows.copies.length === 2, 'side by side: the cloud (missing) and each device\'s copy, differences marked');
}

console.log('2b · a whole-list save from an older copy never puts a newer record back (the choke point: IndexedDB save)');
{
  const disk0 = clone(CLOUD0);
  const copyA = clone(disk0);                                 /* a screen's own copy, taken earlier */
  const copyB = clone(disk0);                                 /* elsewhere: a decision / an archive mark on P2, a new note on P1 */
  copyB[1] = Object.assign({}, copyB[1], { status: 'Archived', archived: true, archivedAt: at(5), updatedAt: at(5) });
  copyB[0] = Object.assign({}, copyB[0], { notes: copyB[0].notes.concat([{ id: 'nB', text: 'Desk note', at: at(5) }]), updatedAt: at(5) });
  copyA[2] = Object.assign({}, copyA[2], { name: 'Sample Roof (A)', updatedAt: at(8) });   /* copy A's own real edit, newer */
  copyA[0] = Object.assign({}, copyA[0], { flagA: 1 });       /* a field only copy A has (no stamp bump) */
  const disk = copyB;                                         /* B saved first: this is on disk */
  const naive = copyA;                                        /* today: the last write wins */
  ok(naive[1].status === 'Active' && naive[0].notes.length === 1, 'the bug, reproduced: saving the older copy A after B puts P2 back to Active and drops B\'s note');
  const g = C.guardList(copyA, disk);
  const p1 = g.list.find(r => r.id === 'P1'), p2 = g.list.find(r => r.id === 'P2'), p3 = g.list.find(r => r.id === 'P3');
  ok(p2.status === 'Archived' && p2.archived === true, 'guarded: B\'s newer archive mark stays', p2);
  ok(p1.notes.map(n => n.id).join() === 'n1,nB' && p1.flagA === 1, 'guarded: B\'s note stays and copy A\'s extra field is kept too', p1);
  ok(p3.name === 'Sample Roof (A)', 'copy A\'s own newer edit still lands (newest per record)');
  ok(JSON.stringify(g.kept.sort()) === '["P1","P2"]', 'only the records newer on disk are kept back', g.kept);
  const g2 = C.guardList([clone(CLOUD0[0]), Object.assign({}, CLOUD0[1], { endDate: '2027-03-03', _fe: { endDate: { v: '2027-03-03', at: at(9) } } }), clone(CLOUD0[2])], disk);
  ok(g2.list[1].endDate === '2027-03-03' && g2.list[1].status === 'Archived', 'a field the older copy changed with a newer field stamp lands; the rest stays newest', g2.list[1]);
  const g3 = C.guardList(copyA, disk, { P2: 1 });
  ok(g3.list.find(r => r.id === 'P2').status === 'Active', 'a caller may name records to save exactly as given (not used by the page: the CRM\'s Undo stamps a newer time)');
  ok(C.guardList(copyA, []).list === copyA, 'nothing on disk yet: the save is as given');
}

/* ── the server ── */
const KV = { gc_admin_kv: new Map(), gc_kv: new Map() };
let SEQ = 0;
globalThis.fetch = async () => { throw new Error('no network in tests'); };
const L = require(path.join(ROOT, 'netlify/functions/localsafe.js'));
const S = require(path.join(ROOT, 'netlify/functions/localsafe-scheduled.js'));
const D = L._test.D;
let NOW = T0; D.now = () => NOW;
D.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url); const m = init.method || 'GET';
  const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
  if (u.host !== 'sb.test') throw new Error('unexpected host');
  const t = u.pathname.replace('/rest/v1/', ''); const M = KV[t]; if (!M) return res(404, {});
  const keyQ = u.searchParams.get('key') || '';
  if (m === 'GET') {
    if (/^like\./.test(keyQ)) { const pre = decodeURIComponent(keyQ.slice(5)).replace(/\*$/, ''); return res(200, [...M.entries()].filter(([k]) => k.startsWith(pre)).map(([k, v]) => ({ key: k, value: clone(v.value), updated_at: v.updated_at }))); }
    if (/^in\./.test(keyQ)) { const ks = keyQ.slice(4, -1).split(','); return res(200, ks.filter(k => M.has(k)).map(k => ({ key: k, value: clone(M.get(k).value) }))); }
    const r = M.get(keyQ.replace(/^eq\./, '')); return res(200, r ? [{ value: clone(r.value), updated_at: r.updated_at }] : []);
  }
  const b = JSON.parse(init.body || '{}');
  if (m === 'PATCH') { const k = keyQ.replace(/^eq\./, ''), r = M.get(k), want = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || r.updated_at !== want) return res(200, []); M.set(k, { value: b.value, updated_at: new Date(NOW).toISOString() + '#' + (++SEQ) }); return res(200, [{ key: k }]); }
  M.set(b.key, { value: b.value, updated_at: new Date(NOW).toISOString() + '#' + (++SEQ) }); return res(201, [{ key: b.key }]);
};
const POSTS = [], PUSH = [];
D.recipients = async () => [{ e: 'owner1@grayco-cs.com', id: 'u1', n: 'Owner One' }, { e: 'owner2@grayco-cs.com', id: 'u2', n: 'Owner Two' }];
D.post = async msg => { POSTS.push(msg); return true; };
D.push = async (to, payload) => { PUSH.push({ to, payload }); return { sent: to.length }; };
D.quiet = () => ({ settings: async () => ({}), owners: async () => ({}), tierOf: () => 'owner', quiet: () => false, hold: async () => {} });
const WHO = { 'tok-admin': { ok: true, email: 'owner1@grayco-cs.com', role: 'admin', admin: true }, 'tok-pm': { ok: true, email: 'pm@grayco-cs.com', role: 'staff', admin: false } };
D.staffAuth = async ev => { const t = String((ev.headers || {}).authorization || '').replace(/^Bearer /, ''); return WHO[t] || { ok: false, code: 401, error: 'Sign in to the GrayCo CRM first.' }; };
const call = async (method, body, opt) => { opt = opt || {}; const r = await L.handler({ httpMethod: method, body: body ? JSON.stringify(body) : '', queryStringParameters: opt.q || {}, headers: Object.assign({ origin: opt.origin || 'https://crm.grayco-cs.com' }, opt.tok ? { authorization: 'Bearer ' + opt.tok } : {}) }); return { status: r.statusCode, j: JSON.parse(r.body || '{}') }; };
const stat = (n, reasons, extra) => Object.assign({ v: 1, n, oldest: n ? at(-1) : '', reasons, lists: n ? { projects: n } : {}, role: 'Project Manager', kind: 'phone' }, extra || {});

console.log('7a · QUIETCRM (owner 12/22: "i dont want error messages in my CRM"): the server keeps the record and tells nobody');
{
  await call('POST', { op: 'status', dev: 'Pquiet01', status: stat(376, { held: { n: 376, since: at(-1) } }) });
  ok(POSTS.length === 0 && PUSH.length === 0, 'a device with 376 changes waiting: no message, no push', { POSTS, PUSH });
  const g = await call('GET', null, { q: { digest: '1' } });
  ok(g.status === 200 && g.j.devices.length === 1 && g.j.devices[0].n === 376 && g.j.devices[0].reasons.held.n === 376, 'the count is on the digest that gets read and fixed', g);
  ok(!/Pquiet01|owner1|@|Sample|9015550/.test(JSON.stringify(g.j)), 'the digest has no device id, name, e-mail or record', g.j);
  /* the same answer is open to anybody: a list the nightly check flagged says how much is missing as a step, never how many leads or jobs there are */
  { const n0 = NOW; NOW += 6 * 60e3; await L._test.kvCas('gc_ls_state', v => Object.assign({}, v || {}, { flags: [['leads', 1234, 1298], ['projects', 700, 720], ['invs', 700, 704], ['gc_timeclock_jane_doe', 10, 99]].map(([key, cloud, have]) => ({ at: at(-60), key, cloud, have, devices: 3 })) }));
    const o = await call('GET', null, { q: { digest: '1' } }), l = o.j.lists; ok(JSON.stringify(l.map(x => [x.key, x.less, x.devices])) === JSON.stringify([['leads', 'more than 50', '1–5'], ['projects', '6–50', '1–5'], ['invs', '1–5', '1–5'], ['another list', 'more than 50', '1–5']]) && !/1234|1298|700|720|704|jane/.test(JSON.stringify(l)), 'flagged lists: how much is missing as a step, no number of records, no name in a key', l);
    const i = await call('GET', null, { q: { op: 'inbox' }, tok: 'tok-admin' }); ok(i.status === 200 && i.j.flags.some(f => f.key === 'leads' && f.cloud === 1234 && f.have === 1298), 'a signed-in admin still sees the exact counts in the inbox', i.j.flags); await L._test.kvCas('gc_ls_state', v => { delete v.flags; return v; }); NOW = n0; }
  await call('POST', { op: 'status', dev: 'Pquiet01', status: stat(0, {}) });
  ok(POSTS.length === 0, 'caught up: no message either');
  const f0 = D.fetch; D.fetch = async (u, o) => /like\.doc%3A/.test(u) ? { ok: true, status: 206, headers: { get: () => '0-0/2745' }, json: async () => [] } : f0(u, o);
  ok((await S._test.cloudCount('projectDocs')) === 2745, 'photos and documents are counted where they are kept ("cloud has 61, devices have 2745" was a false alarm)'); D.fetch = f0;
}
process.env.LOCALSAFE_NOTICE = '1';   /* the old notices, still there when turned on */
console.log('7 · server: the device status → the admins\' notice');
{
  let r = await call('POST', { op: 'status', dev: 'Pdev0001', status: stat(3, { held: { n: 3, since: at(-1) } }) });
  ok(r.status === 200 && POSTS.length === 1 && PUSH.length === 1, 'a held device: ONE 🔔 notice + push to the admins', { r, POSTS: POSTS.length });
  ok(/^⚠ Project Manager on phone has 3 changes not saved to the cloud since .+ — this copy of the CRM was out of date/.test(POSTS[0].text) && POSTS[0].notify.length === 2, 'the notice text and its recipients (by the route, never a name in code)', POSTS[0].text);
  ok(!/Sample|Demo|9015550/.test(JSON.stringify(POSTS[0]) + JSON.stringify(PUSH[0])), 'no customer data in the notice or the push');
  NOW = T0 + 3600e3; r = await call('POST', { op: 'status', dev: 'Pdev0001', status: stat(4, { held: { n: 4, since: at(-1) } }) });
  ok(r.status === 200 && POSTS.length === 1, 'the same device + reason within 6 hours: no second notice');
  r = await call('POST', { op: 'status', dev: 'Pdev0001', status: stat(4, { held: { n: 3, since: at(-1) }, offline: { n: 1, since: at(55) } }) });
  ok(POSTS.length === 1, 'a second reason that is not 30 minutes old yet: not told yet');
  r = await call('POST', { op: 'status', dev: 'Pdev0002', status: stat(1, { auth: { n: 1, since: at(59) } }) });
  ok(POSTS.length === 2 && /sign-in expired/.test(POSTS[1].text), 'another device (sign-in expired): its own notice');
  NOW = T0 + 6 * 3600e3 + 60e3; r = await call('POST', { op: 'status', dev: 'Pdev0001', status: stat(4, { held: { n: 4, since: at(-1) } }) });
  ok(POSTS.length === 3, 'after 6 hours: told again');
  r = await call('POST', { op: 'status', dev: 'Pdev0001', status: stat(0, {}) });
  ok(POSTS.length === 4 && /^✅ caught up/.test(POSTS[3].text), 'all sent: "✅ caught up" to the admins', POSTS[3] && POSTS[3].text);
  r = await call('POST', { op: 'status', dev: 'Pdev0001', status: stat(0, {}) });
  ok(POSTS.length === 4, '…once');
  const kept = [...KV.gc_admin_kv.keys()].filter(k => k.startsWith('gc_ls_dev_'));
  ok(kept.length === 3 && kept.every(k => !/Pdev/.test(k)) && !/Sample|Demo/.test(JSON.stringify([...KV.gc_admin_kv.values()])), 'kept in gc_admin_kv (service only) under a hashed device key; no customer data');
  r = await call('POST', { op: 'status', dev: 'Pdev0003', status: stat(1, { held: { n: 1, since: at(0) } }) }, { origin: 'https://portal.grayco-cs.com' });
  ok(r.status === 403, 'the customer portal / bid site cannot call it');
  r = await call('POST', { op: 'status', dev: 'Pdev0003', status: { n: 1, reasons: { held: { n: 1 } }, x: 'y'.repeat(5000) } });
  ok(r.status === 413, 'a status over 4 KB is refused');
}

console.log('8 · server: restore requests (Owner / admin), offers (staff), the inbox');
{
  let r = await call('POST', { op: 'ask', key: 'projects', rid: 'P3' }, { tok: 'tok-pm' });
  ok(r.status === 403, 'a PM cannot ask the devices (Owner / admin only)');
  r = await call('POST', { op: 'ask', key: 'projects', rid: 'P3' }, { tok: 'tok-admin' });
  ok(r.status === 200 && r.j.ask && r.j.ask.id, 'an admin asks for a record');
  const ask = r.j.ask;
  r = await call('GET', null, { q: { op: 'ask' } });
  ok(r.status === 401, 'no sign-in: the open requests are not shown');
  r = await call('GET', null, { q: { op: 'ask' }, tok: 'tok-pm' });
  ok(r.status === 200 && r.j.asks.length === 1 && r.j.asks[0].rid === 'P3', 'a signed-in staff device sees the request (on its next open / return)');
  r = await call('POST', { op: 'offer', ask: ask.id, dev: 'Pdev0001', key: 'projects', rid: 'P3', rec: CLOUD0[2], role: 'Project Manager', kind: 'phone' });
  ok(r.status === 401, 'an offer without a staff sign-in is refused');
  r = await call('POST', { op: 'offer', ask: ask.id, dev: 'Pdev0001', key: 'projects', rid: 'P3', rec: CLOUD0[1] }, { tok: 'tok-pm' });
  ok(r.status === 400, 'not the record asked for: refused');
  r = await call('POST', { op: 'offer', ask: ask.id, dev: 'Pdev0001', key: 'projects', rid: 'P3', rec: CLOUD0[2], role: 'Project Manager', kind: 'phone' }, { tok: 'tok-pm' });
  ok(r.status === 200, 'a device with a copy offers just that record');
  r = await call('GET', null, { q: { op: 'inbox' }, tok: 'tok-pm' });
  ok(r.status === 403, 'the inbox is Owner / admin only');
  r = await call('GET', null, { q: { op: 'inbox' }, tok: 'tok-admin' });
  ok(r.status === 200 && r.j.offers.length === 1 && r.j.offers[0].rec.id === 'P3' && r.j.devices.length >= 1, 'the admin\'s inbox: the offer, and devices with unsent changes', { offers: r.j.offers.length, devices: r.j.devices.length });
  KV.gc_kv.set('gc_tombstones', { value: { 'projects:P3': at(-5), 'projects:P7': at(-5), 'leads:L1': at(-5) }, updated_at: 'tomb0' });   /* P3 was deleted before the restore */
  r = await call('POST', { op: 'restored', ask: ask.id, key: 'projects', rid: 'P3' }, { tok: 'tok-admin' });
  const st = KV.gc_admin_kv.get('gc_ls_state').value;
  ok(r.status === 200 && st.asks.find(a => a.id === ask.id).done, 'restored: the request is marked done (kept)');
  const tb = KV.gc_kv.get('gc_tombstones').value;
  ok(!('projects:P3' in tb) && tb['projects:P7'] && tb['leads:L1'] && st.restores.some(x => x.key === 'projects' && x.rid === 'P3'), 'restored: the cloud\'s delete list lets go of that one mark (the others stay); the restore is remembered', tb);
  KV.gc_kv.set('gc_tombstones', { value: Object.assign({}, tb, { 'projects:P3': at(-5) }), updated_at: 'tomb1' });   /* a device that had not heard sends the old mark back */
  r = await call('GET', null, { q: { op: 'ask' }, tok: 'tok-pm' });
  ok(r.status === 200 && r.j.restores.some(x => x.rid === 'P3') && !('projects:P3' in KV.gc_kv.get('gc_tombstones').value), 'a device checking in hears of the restore; an old mark sent back up is lifted again', r.j.restores);
  const later = C.liftTombs({ 'projects:P3': at(30) }, [{ key: 'projects', rid: 'P3', at: at(0) }]);
  ok(later.lifted.length === 0 && later.map['projects:P3'], 'deleted again AFTER the restore: that delete stands');
  const asText = C.liftTombs({ 'projects:P3': Date.parse(at(-5)) }, [{ key: 'projects', rid: 'P3', at: at(0) }]);
  ok(asText.lifted[0] === 'projects:P3', 'a mark stored as a number (ms) is read too');
  r = await call('POST', { op: 'offer', ask: ask.id, dev: 'Pdev0002', key: 'projects', rid: 'P3', rec: CLOUD0[2] }, { tok: 'tok-pm' });
  ok(r.status === 404, 'a closed request takes no more offers');
}

console.log('8 · subs that were merged, archived or deleted on purpose are not missing (12/24: "subs: 6–50 less in the cloud" after a day of merges)');
{
  for (const k of [...KV.gc_admin_kv.keys()]) if (/^gc_ls_(dig_|state)/.test(k)) KV.gc_admin_kv.delete(k);
  const N0 = NOW, ids = n => Array.from({ length: n }, (_, i) => ({ id: 'S' + i, name: 'Sample Sub ' + i })), dig = l => { const d = C.digestList(l); return { subs: d, vendors: d }; };
  const report = (d, hoursAgo, l) => KV.gc_admin_kv.set('gc_ls_dig_' + d, { value: { dk: d, at: new Date(NOW - hoursAgo * 3600e3).toISOString(), lists: dig(l) }, updated_at: new Date(NOW - hoursAgo * 3600e3).toISOString() });
  const cloud = l => ['subs', 'vendors'].forEach(k => KV.gc_kv.set(k, { value: l, updated_at: new Date(NOW).toISOString() })), all = ids(120), mark = (list, h) => { const o = {}; list.forEach(i => ['subs', 'vendors'].forEach(k => { o[k + ':S' + i] = new Date(NOW - h * 3600e3).toISOString(); })); return o; };
  const marks = (o, text) => KV.gc_kv.set('gc_tombstones', { value: text ? JSON.stringify(o) : o, updated_at: 'tm' + (++SEQ) }), night = async () => { const x = (await S._test.run()).flags; return x.map(f => f.key + ' ' + f.cloud + '/' + f.have).sort().join(', '); };
  ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'].forEach(d => report(d, 30, all)); cloud(all.slice(8)); marks(mark([0, 1, 2, 3, 4, 5, 6, 7], 10));
  let f = await night(); ok(f === '', '8 subs merged after the devices reported: not flagged', f);
  marks(mark([0, 1, 2, 3, 4, 5, 6, 7], 10), true); f = await night(); ok(f === '', '… the delete list kept as text: the same', f);
  cloud(all.slice(13)); f = await night(); ok(f === 'subs 107/112, vendors 107/112', '5 more are gone that nobody deleted, on the same day: flagged, and only those 5 counted', f);
  cloud(all.slice(8)); marks(mark([0, 1, 2, 3, 4, 5, 6, 7], 40)); f = await night(); ok(f === 'subs 112/120, vendors 112/120', 'deleted BEFORE the report, so the device had already left them out: not subtracted again', f);
  marks({}); f = await night(); ok(f === 'subs 112/120, vendors 112/120', 'no delete marks at all: flagged as before', f);
  /* a real loss must not go quiet (found by a second tester) */
  ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'].forEach(d => report(d, 1, all.slice(8))); cloud(all.slice(16)); marks(mark([0, 1, 2, 3, 4, 5, 6, 7], -48)); f = await night(); ok(f === 'subs 104/112, vendors 104/112', 'delete marks from a clock that is two days ahead, 8 other subs truly gone: flagged', f);
  cloud(all.slice(8)); marks(mark([0, 1, 2, 3, 4, 5, 6, 7], -0.1)); f = await night(); ok(f === '', '… a clock a few minutes ahead is still an ordinary mark', f);
  ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'].forEach(d => report(d, 30, all)); cloud(all.slice(5)); { const o = {}; for (let i = 0; i < 5; i++) ['subs', 'vendors'].forEach(k => { o[k + ':v_' + (NOW - 6 * 3600e3 + i) + '_a'] = new Date(NOW - 5 * 3600e3).toISOString(); }); marks(o); } f = await night(); ok(f === 'subs 115/120, vendors 115/120', '5 others made (their id says when) and deleted after the report, 5 truly gone: flagged', f);
  cloud(all.slice(8)); { const o = {}, w = NOW - 10 * 3600e3; for (let i = 0; i < 8; i++) { o['subs:S' + i] = i % 2 ? String(w) : w; o['vendors:S' + i] = { at: new Date(w).toISOString() }; } marks(o); } f = await night(); ok(f === '', 'marks kept as a number, a number in text or a record: read the same', f);
  marks(mark([0, 1, 2, 3, 4, 5, 6, 7], 10)); { const f1 = D.fetch; D.fetch = async (u, o) => /gc_tombstones/.test(u) ? { ok: false, status: 503, json: async () => ({}) } : f1(u, o); f = await night(); D.fetch = f1; } ok(f === 'subs 112/120, vendors 112/120', 'the delete list could not be read: flagged (never silent because of it)', f);
  /* the open answer, yes / no: is something missing NOW (not only: was there a finding), and did the CRM merge by itself in those days */
  { const open = async () => { NOW += 31 * 60e3; const g0 = await call('GET', null, { q: { digest: '1' } }); return g0.j.subs; }, merges = m => KV.gc_kv.set('gc_sub_merges', { value: { v: 1, merges: m }, updated_at: 'mg' + (++SEQ) }), mg = (h, x) => ({ dup: { id: 'S0', name: 'Secret Sub', phone: '9015550101' }, mainId: 'S9', mainName: 'Secret Main', at: new Date(NOW - h * 3600e3).toISOString(), by: 'someone@demo.test', ...x }), both = (o, x) => ['subs', 'vendors'].every(k => JSON.stringify(o[k]) === JSON.stringify(x));
    const again = () => ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'].forEach(d => report(d, 30, all)); again(); KV.gc_admin_kv.delete('gc_ls_state'); marks({}); merges({}); cloud(all); let o = await open(); ok(both(o, { foundMissing: false, missingNow: false }), 'open answer: nothing was found, nothing is missing', o);
    cloud(all.slice(8)); await night(); again(); merges({ S0: mg(12, { auto: true }) }); marks(mark([0, 1, 2, 3, 4, 5, 6, 7], 10)); o = await open(); ok(both(o, { foundMissing: true, missingNow: false, crmMergedByItself: true, mergedOrArchivedByHand: false }), '… found before this check knew the marks, all 8 merged by the CRM itself: nothing is missing now', o);
    ok(!/Secret|9015|demo\.test|S0|S9|112|120|\d{4}-/.test(JSON.stringify(o)), '… no name, id, count or date in it', o);
    cloud(all.slice(13)); await night(); again(); o = await open(); ok(o.subs.missingNow === true && o.vendors.missingNow === true, '… 8 on purpose and 5 truly lost: missing now, yes', o);
    KV.gc_admin_kv.delete('gc_ls_state'); o = await open(); ok(o.subs.missingNow === true && o.subs.foundMissing === false, '… also before the night has found it', o);
    merges({ S0: mg(12, { auto: false }), S1: mg(12, { auto: true, undone: { at: 'x' } }) }); await night(); again(); o = await open(); ok(o.subs.mergedOrArchivedByHand === true && o.subs.crmMergedByItself === false, '… merged by hand; one that was undone does not count', o);
    { const f1 = D.fetch; D.fetch = async (u, x) => /gc_tombstones|gc_sub_merges/.test(u) ? { ok: false, status: 503, json: async () => ({}) } : f1(u, x); o = await open(); D.fetch = f1; } ok(o.subs.missingNow === null && o.subs.crmMergedByItself === null, '… not readable: null, never "no"', o);
    ['d2', 'd3', 'd4', 'd5', 'd6'].forEach(d => KV.gc_admin_kv.delete('gc_ls_dig_' + d)); o = await open(); ok(o.subs.missingNow === null, '… only one device has reported: cannot be told', o); KV.gc_kv.delete('gc_sub_merges'); NOW = N0; again(); cloud(all.slice(8)); marks(mark([0, 1, 2, 3, 4, 5, 6, 7], 10)); }
  /* Restore: a merged or archived sub has its own way back, a deleted record says so */
  KV.gc_kv.set('gc_sub_merges', { value: { v: 1, merges: { S0: { dup: { id: 'S0', name: 'Sample Sub 0' }, mainId: 'S50', mainName: 'Sample Roofing', at: new Date(NOW - 36e6).toISOString() }, S1: { dup: { id: 'S1' }, archived: true, at: new Date(NOW - 36e6).toISOString() }, S2: { dup: { id: 'S2' }, mainId: 'S50', mainName: 'Sample Roofing', at: new Date(NOW - 36e6).toISOString(), undone: { at: new Date(NOW - 18e6).toISOString() } } } }, updated_at: 'mg0' });
  const askFor = async rid => (await call('POST', { op: 'ask', key: 'vendors', rid }, { tok: 'tok-admin' })).j.ask, a0 = await askFor('S0'), a1 = await askFor('S1'), a3 = await askFor('S3'), a9 = await askFor('S9');
  let g = await call('GET', null, { q: { op: 'inbox' }, tok: 'tok-admin' }); const mk = a => (g.j.asks.find(x => x.id === a.id) || {}).mark || null;
  ok(mk(a0) && mk(a0).kind === 'merged' && mk(a0).into === 'Sample Roofing' && mk(a1).kind === 'archived' && mk(a3).kind === 'deleted' && mk(a9) === null, 'the admin\'s inbox says: merged into whom, archived, deleted on purpose, or nothing', [mk(a0), mk(a1), mk(a3), mk(a9)]);
  const st0 = JSON.stringify(KV.gc_kv.get('gc_tombstones').value);
  for (const [a, w] of [[a0, /^This one was merged into Sample Roofing.*Undo/], [a1, /^This sub was archived.*Put back/]]) { const x = await call('POST', { op: 'restored', ask: a.id, key: 'vendors', rid: a.rid }, { tok: 'tok-admin' }); ok(x.status === 409 && w.test(x.j.error) && JSON.stringify(KV.gc_kv.get('gc_tombstones').value) === st0, 'Restore is refused in plain words, the mark stays: ' + x.j.error, x); }
  let c3 = await call('POST', { op: 'restored', check: true, ask: a3.id, key: 'vendors', rid: 'S3' }, { tok: 'tok-admin' }); ok(c3.status === 200 && c3.j.ok && JSON.stringify(KV.gc_kv.get('gc_tombstones').value) === st0 && !KV.gc_admin_kv.get('gc_ls_state').value.asks.find(x => x.id === a3.id).done, 'asking first changes nothing', c3);
  c3 = await call('POST', { op: 'restored', ask: a3.id, key: 'vendors', rid: 'S3' }, { tok: 'tok-admin' }); ok(c3.status === 200 && !('vendors:S3' in KV.gc_kv.get('gc_tombstones').value), 'a record somebody deleted can still be brought back by an admin', c3);
  const pmx = await call('POST', { op: 'restored', check: true, ask: a0.id, key: 'vendors', rid: 'S0' }, { tok: 'tok-pm' }); ok(pmx.status === 403 && !/Sample Roofing/.test(JSON.stringify(pmx.j)), 'nobody but an admin learns whom a sub was merged into', pmx);
  g = await call('GET', null, { q: { digest: '1' } }); ok(!/Sample|"into"|"mark"|"S\d/.test(JSON.stringify(g.j)), 'the open answer names nobody and no record', g.j); NOW = N0;
}

console.log('8c · the check counts the copy of a list that counts: the newer of the one row and its pieces');
{ /* 12/24: Subs and Vendors had old pieces and a newer one row; the check compared the devices with the size written on the old pieces */
  const N0 = NOW, KP = require(ROOT + '/netlify/functions/_lib/kvpieces.js'), w0 = KP.D.wait, n0 = KP.D.now; KP.D.wait = async () => {}; KP.D.now = () => NOW; NOW += 3 * 864e5;   /* past the answer kept from the part before */
  const ids = (n, from) => Array.from({ length: n }, (_, i) => ({ id: 'S' + (i + (from || 0)), name: 'Secret Sub ' + i, updatedAt: at(-900) })), two = ['subs', 'vendors'], iso = h => new Date(NOW - h * 3600e3).toISOString();
  const devs = n => ['d1', 'd2', 'd3', 'd4'].forEach(d => KV.gc_admin_kv.set('gc_ls_dig_' + d, { value: { dk: d, role: 'Office', kind: 'computer', at: iso(5), lists: { subs: { n, live: n, h: 'h' }, vendors: { n, live: n, h: 'h' } } }, updated_at: iso(5) }));
  const row = (l, h) => two.forEach(k => l === null ? KV.gc_kv.delete(k) : KV.gc_kv.set(k, { value: l, updated_at: iso(h) }));
  const wipe = () => { [...KV.gc_kv.keys()].filter(k => /^(subs|vendors)(__|$)/.test(k)).forEach(k => KV.gc_kv.delete(k)); [...KV.gc_admin_kv.keys()].filter(k => /^gc_ls_(dig_|state)/.test(k)).forEach(k => KV.gc_admin_kv.delete(k)); KV.gc_kv.set('gc_tombstones', { value: {}, updated_at: 'tc' + (++SEQ) }); };
  const pieces = (l, h, x) => two.forEach(k => { const c = [l.slice(0, l.length >> 1), l.slice(l.length >> 1)]; c.forEach((p, i) => KV.gc_kv.set(k + '__chunk' + i, { value: p, updated_at: iso(h) })); KV.gc_kv.set(k + '__manifest', { value: { chunked: true, count: 2, total: l.length, at: iso(h), gen: 'g', sig: c.map(KP.sig), ...x }, updated_at: iso(h) }); });
  const see = async () => { NOW += 31 * 60e3; const g = (await call('GET', null, { q: { digest: '1' } })).j.subs, f = (await S._test.run()).flags.filter(x => two.indexOf(x.key) > -1).map(x => x.key + ' ' + x.cloud + '/' + x.have).sort().join(', '); return { now: [g.subs.missingNow, g.vendors.missingNow], f }; };
  const is = (x, now, f) => x.now.every(y => y === now) && x.f === f;
  const both = (c, h) => 'subs ' + c + '/' + h + ', vendors ' + c + '/' + h; let r;
  wipe(); pieces(ids(100), 90); row(ids(112), 2); devs(112); r = await see(); ok(is(r, false, ''), 'old pieces (100), a newer and longer one row (112), devices 112: nothing is missing', r);
  row(ids(90), 2); r = await see(); ok(is(r, true, both(90, 112)), '… a newer and SHORTER one row (90): missing, with the right number', r);
  devs(100); r = await see(); ok(is(r, true, both(90, 100)), '… also when the devices have just what the old pieces say (100): it was hidden before', r);
  wipe(); row(ids(60), 90); pieces(ids(112), 2); devs(112); r = await see(); ok(is(r, false, ''), 'the pieces (112) are the newer ones, an old one row of 60: nothing is missing', r);
  pieces(ids(95), 2); r = await see(); ok(is(r, true, both(95, 112)), '… the newer pieces lost records: missing', r);
  wipe(); pieces(ids(112), 2); devs(112); r = await see(); ok(is(r, false, ''), 'only pieces, no one row: nothing is missing', r);
  wipe(); pieces(ids(100), 90); row(JSON.stringify(ids(112)), 2); devs(112); r = await see(); ok(is(r, false, ''), 'the newer one row kept as text, 112: nothing is missing', r);
  row(JSON.stringify(ids(90)), 2); r = await see(); ok(is(r, true, both(90, 112)), '… kept as text, 90: missing', r);
  /* found by a second tester: two ways a real loss stayed quiet */
  const mk = (l, h) => { const o = {}; l.forEach(x => two.forEach(k => { o[k + ':' + x.id] = iso(h); })); KV.gc_kv.set('gc_tombstones', { value: o, updated_at: 'tc' + (++SEQ) }); };
  wipe(); devs(120); row(ids(115, 5), 2); mk(ids(8, 5), 1); r = await see(); ok(is(r, true, both(107, 112)), '8 deleted after the reports still lie in the cloud\'s list, 5 others are truly gone: missing', r);
  wipe(); devs(120); row(ids(110).concat(ids(10)), 2); r = await see(); ok(is(r, true, both(110, 120)), '10 truly gone and 10 others twice in the cloud\'s list: missing', r);
  /* not certain: null and no notice, never a number */
  row('[{"id":"S1"', 2); r = await see(); ok(is(r, null, ''), 'the newer one row is a broken text: cannot be told', r);
  row(null); pieces(ids(112), 2); two.forEach(k => KV.gc_kv.delete(k + '__chunk1')); r = await see(); ok(is(r, null, ''), 'a piece is missing: cannot be told', r);
  wipe(); pieces(ids(112), 0); two.forEach(k => KV.gc_kv.set(k + '__chunk0', { value: ids(50), updated_at: iso(0) })); devs(112); r = await see(); ok(is(r, null, ''), 'the pieces are of two saves: cannot be told', r);
  wipe(); devs(112); r = await see(); ok(is(r, true, both(0, 112)), 'the whole list is gone from the cloud: missing', r);
  row([], 1); r = await see(); ok(is(r, true, both(0, 112)), '… or lies there empty: missing', r); row(JSON.stringify([]), 1); r = await see(); ok(is(r, true, both(0, 112)), '… empty, kept as text: missing', r);
  KV.gc_admin_kv.set('gc_ls_dig_d1', { value: { dk: 'd1', at: iso(5), lists: { logs: { n: 50 } } }, updated_at: iso(5) }); KV.gc_admin_kv.set('gc_ls_dig_d2', { value: { dk: 'd2', at: iso(5), lists: { logs: { n: 50 } } }, updated_at: iso(5) }); ok(!(await S._test.run()).flags.some(f => f.key === 'logs'), '… a list that is not kept in the cloud under that name: nothing');
  wipe(); row(ids(90), 2); devs(112); { const f1 = D.fetch; D.fetch = async (u, o) => /value/.test(u) && /subs|vendors/.test(u) && !/tombstones/.test(u) ? { ok: false, status: 503, json: async () => ({}) } : f1(u, o); r = await see(); D.fetch = f1; } ok(is(r, null, ''), 'the database does not answer: cannot be told', r);
  { let n = 0; const f1 = D.fetch; D.fetch = async (u, o) => { const a = await f1(u, o); if (/select=value/.test(u) && /eq\.subs(&|$)/.test(u) && n++ === 0) { pieces(ids(112), -0.01); } return a; }; const c = await S._test.cloudCount('subs'); D.fetch = f1; ok(c === 112, 'saved in pieces while it was being read: the new one is counted', c); }
  /* the night has 30 seconds: many lists at the same time, an end in time, and a list that stays broken is said (once a week) */
  { wipe(); const keys = Array.from({ length: 22 }, (_, i) => 'zlist' + i); keys.forEach(k => KV.gc_kv.set(k, { value: ids(30), updated_at: iso(2) })); ['d1', 'd2', 'd3'].forEach(d => KV.gc_admin_kv.set('gc_ls_dig_' + d, { value: { dk: d, at: iso(5), lists: Object.fromEntries(keys.map(k => [k, { n: k === 'zlist21' ? 40 : 30 }])) }, updated_at: iso(5) }));
    let fly = 0, top = 0, ms = 1; const f1 = D.fetch; D.fetch = async (u, o) => { fly++; top = Math.max(top, fly); await new Promise(r => setTimeout(r, ms)); try { return await f1(u, o); } finally { fly--; } };
    let x = await S._test.run(); ok(top > 2 && top <= 8 && x.flags.length === 1 && x.flags[0].key === 'zlist21', 'the night looks at several lists at the same time, the finding in the last one is told', [top, x.flags]);
    ms = 60; S._test.LIMITS.MS = 500; const t0 = Date.now(); x = await S._test.run(); ok(Date.now() - t0 < 4000 && x.unsure.length > 0 && x.unsure.length < 22 && !!KV.gc_admin_kv.get('gc_ls_state').value.checkedAt, 'a slow database: it ends in time and says how far it came', [Date.now() - t0, x.unsure.length]); const left = x.unsure; x = await S._test.run(); const did = keys.filter(k => x.unsure.indexOf(k) < 0); ok(did.length > 0 && did.length < left.length && did.every(k => left.indexOf(k) > -1), '… the next night starts with the ones that were left', [left, x.unsure]); S._test.LIMITS.MS = 20000; D.fetch = f1;
    KV.gc_admin_kv.delete('gc_ls_state'); keys.forEach(k => KV.gc_kv.delete(k)); wipe(); row('[{"id":"S1"', 2); devs(112); const said = async h => { NOW += h * 36e5; devs(112); const n = POSTS.length; await S._test.run(); NOW += 6 * 60e3; const g = (await call('GET', null, { q: { digest: '1' } })).j; return [POSTS.length - n, (g.uncounted || []).filter(x => x.key === 'subs').map(x => x.nights).join()]; };
    const a = await said(24), a2 = await said(1), b = await said(24); ok(JSON.stringify([a, a2, b]) === '[[0,"1"],[0,"1"],[0,"2 or more"]]', 'a list that cannot be counted: named in the open answer with the number of nights as a step, no message', [a, a2, b]);
    row(ids(112), 2); ok((await said(24))[1] === '', '… and forgotten when it is whole again'); POSTS.length = 0; }
  wipe(); KP.D.wait = w0; KP.D.now = n0; NOW = N0;
}

console.log('9 · the nightly cross-check (server schedule)');
{
  POSTS.length = 0;
  { const l = Array.from({ length: 360 }, (_, i) => ({ id: 'P' + i })); KV.gc_kv.delete('projects'); [0, 1].forEach(i => KV.gc_kv.set('projects__chunk' + i, { value: l.slice(i * 180, i * 180 + 180), updated_at: at(-90) })); KV.gc_kv.set('projects__manifest', { value: { chunked: true, count: 2, total: 360, at: at(-90) }, updated_at: at(-90) }); }
  KV.gc_kv.set('leads', { value: Array.from({ length: 40 }, (_, i) => ({ id: 'L' + i })), updated_at: 'x' });
  const dig = (dev, n) => call('POST', { op: 'digest', dev, role: 'Office', kind: 'computer', lists: { projects: { n, live: n, h: 'h1' }, leads: { n: 40, live: 40, h: 'h2' } } }, { tok: 'tok-pm' });
  let r = await call('POST', { op: 'digest', dev: 'Pdig0001', lists: { projects: { n: 375 } } });
  ok(r.status === 401, 'a digest needs a staff sign-in');
  for (const [d, n] of [['Pdig0001', 375], ['Pdig0002', 375], ['Pdig0003', 375], ['Pdig0004', 376], ['Pdig0005', 360]]) await dig(d, n);
  const out = await S._test.run();
  ok(out.flags.length === 1 && out.flags[0].msg === '🧩 Jobs list: cloud has 360, 4 devices have 375 — check' && POSTS.length === 1 && /🧩 Jobs list: cloud has 360, 4 devices have 375 — check/.test(POSTS[0].text), 'the cloud\'s job list lost records: the admins are told in plain words', out);
  const out2 = await S._test.run();
  ok(POSTS.length === 1 && out2.flags.length === 1, 'the same night again: not told twice');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
