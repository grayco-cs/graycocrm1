// test_PHOTOSAFE_fn.mjs [repo folder] — patch PHOTOSAFE: a job photo (or a job chat line) that was told "saved" stays, whoever saves in the same moment.
// The real customer portal, the real sub upload and the page's own list code (taken out of index.html) on one made-up database that writes a row like the
// real one (a condition on updated_at, the stamp the writer sent). Made-up people and jobs; nothing leaves this computer.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PHOTOSAFE_fn.mjs "$PWD"
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), require = createRequire(import.meta.url), F = path.join(ROOT, 'netlify/functions');
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href), S = W.S;
W.setAt(new Date(W.realNow()).toISOString()); W.seedSample({ crmDocs: false });
let pass = 0, fail = 0; const LOST = [], ok = (c, m, x) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; LOST.push(m); console.log('  FAIL ' + m + (x !== undefined ? '  ' + String(JSON.stringify(x)).slice(0, 420) : '')); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), KEY = 'gc_photos', CHAT = 'gc_jobchat', NEWK = 'gc_photos_new';
const quiet = console.error; console.error = (...a) => { if (!/\[kvlist\]/.test(String(a[0]))) quiet(...a); };

/* ── the database: the made-up world's, with the writer's own stamp, a line that can be slow, and answers that get lost ── */
const base = globalThis.fetch, J = (st, v) => new Response(v == null ? null : JSON.stringify(v), { status: st, headers: { 'Content-Type': 'application/json' } });
let LAT = () => 1 + Math.random() * 3, SLOW = [], AFTER = null, NOWRITE = 0, RACE = 0, READS = 0, log = [];
/* SLOW: [{ who, ms }] = the next write of this person is so long on its way · AFTER(who) = what happens to the answer of a write that landed */
async function db(who, url, o){
  const u = new URL(String(url)); if (u.pathname !== '/rest/v1/gc_kv') return base(url, o);
  const m = String((o && o.method) || 'GET').toUpperCase(), b0 = o && o.body ? JSON.parse(o.body) : null, b = Array.isArray(b0) ? b0[0] : b0, k = m === 'GET' ? '' : (u.searchParams.get('key') || '').slice(3) || (b && b.key);
  if (m === 'GET') { if (k === KEY || /eq\.gc_photos$/.test(u.searchParams.get('key') || '')) { if (/value/.test(u.searchParams.get('select') || '')) READS++; } await wait(LAT()); const r = await base(url, o); await wait(LAT()); return r; }
  if (k !== KEY && k !== CHAT && k !== NEWK) return base(url, o);
  await wait(LAT()); if (NOWRITE) return J(NOWRITE, {});
  const i = SLOW.findIndex(x => x.who === who); if (i >= 0) { const x = SLOW.splice(i, 1)[0]; await wait(x.ms); }
  if (RACE > 0 && k === KEY && m === 'PATCH') { RACE--; W.KV[k].at = new Date(Date.parse(W.KV[k].at) + 1000).toISOString(); }   /* somebody else was quicker */
  const was = W.KV[k] && W.KV[k].at, cond = u.searchParams.get('updated_at'); log.push(who + ' ' + m + (cond ? ' if' : ''));
  if (m === 'POST' && !/on_conflict/.test(u.search) && W.KV[k]) return J(409, { code: '23505' });
  if (m === 'PATCH' && (!W.KV[k] || (cond && cond.replace(/^eq\./, '') !== was))) return J(200, []);
  W.KV[k] = { value: b.value, at: b.updated_at };
  if (AFTER) { const f = AFTER; const a = f(who); if (a) { if (a === 'reset') throw new Error('the answer got lost'); return J(a, {}); } }
  return m === 'PATCH' ? J(200, [{ key: k, updated_at: b.updated_at }]) : J(201, null);
}
globalThis.fetch = (u, o) => db((o && o.__who) || WHO(), u, o);
import { AsyncLocalStorage } from 'async_hooks'; const AL = new AsyncLocalStorage(), WHO = () => AL.getStore() || 'server';

/* ── a staff page: the save guard and the synced list as they stand in index.html (old: true = a page opened before this update) ── */
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), g = html.indexOf('<script id="gc-patch-ifsame">'), GUARD = html.slice(html.indexOf('>', g) + 1, html.indexOf('</script>', g)), i0 = html.indexOf('function stampOf(r){ return s(r && (r.updatedAt || r.at)); }\nfunction mergeLists('), LISTS = html.slice(i0, html.indexOf('\nvar PH = SyncList(KEY_PH', i0));
async function page(who, key, old){
  const w = { fetch: (u, o) => { o = Object.assign({}, o, { __who: who }); return db(who, u, o); } }; new Function('window', GUARD)(w);
  if (old) { const f = w.fetch; w.fetch = (u, o) => { o = Object.assign({}, o); delete o.__gcIfAt; return f(u, o); }; }
  const DISK = {}, timers = [];
  const L = new Function('window', 's', 'arr', 'iall', 'iget', 'iput', 'iputMany', 'emit', 'later', 'nowIso', 'ready', 'online', 'creds', 'myKey', LISTS + '\nreturn SyncList(' + JSON.stringify(key || KEY) + ', "recs");')(w, v => v == null ? '' : String(v).trim(), v => Array.isArray(v) ? v : [], async () => [], async () => null, async () => {}, async () => {}, () => {},
    (fn, ms) => { const t = setTimeout(fn, Math.min(ms, 1200)); if (t.unref) t.unref(); timers.push(ms); return t; }, () => new Date(W.realNow()).toISOString(), () => true, () => true, () => ({ u: W.SB, k: 'k' }), () => who + '@demo.example');
  await L.load(); await L.pull(true); L.who = who; L.timers = timers;
  /* he saves, and his page works until it says it is done (its own waits) */
  L.go = async (rec, ms) => { if (rec) await L.save(rec); await L.push(); const t0 = Date.now(); while (L.dirty && Date.now() - t0 < (ms || 9000)) await wait(25); return !L.dirty; };
  L.stop = () => { if (L.pushT) clearTimeout(L.pushT); L.dirty = false; }; return L;
}
/* ── people ── */
let n = 0; const iso = (d) => new Date(W.realNow() - (d || 0) * 1000).toISOString();
const rec = (id, o) => Object.assign({ id, jobId: S.pid, ref: 'sb:crm-files/' + W.sha(id) + '.jpg', thumbRef: 'sb:crm-files/' + W.sha(id) + '.jpg', hash: W.sha(id), tag: 'During', by: 'Demo', at: iso(60), updatedAt: iso(60), source: 'camera', shared: true }, o || {});
const jpg = () => Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.from('demo picture ' + (++n)), crypto.randomBytes(24)]).toString('base64');
const SP = require(F + '/sub-photos.js')._core, SUB = { id: 'SDEMO', name: 'Sample Framing', company: 'Sample Framing', email: 'sub@demo.example', jobIds: [S.pid] };
const customer = (data, who) => AL.run(who || 'customer', async () => { const r = await W.handlerCall('portal', { action: 'photo-add', data: data || jpg(), name: 'x.jpg' }, { 'x-portal-token': S.link }); return { said: r.status === 200 && r.data.ok === true, id: r.data.id, error: r.data.error, dup: r.data.duplicate }; });
const TOK = 'demo-sub-token-' + 'x'.repeat(30); SP.validate = async t => t === TOK ? SUB : null;
const sub = (data, who) => AL.run(who || 'sub', async () => { const r = await W.handlerCall('sub-photos', { action: 'upload', jobId: S.pid, data: data || jpg(), name: 'y.jpg', tag: 'During' }, { 'x-sub-token': TOK }); return { said: r.status === 200 && r.data.ok === true, id: r.data.id, error: r.data.error }; });
const list = k => { const v = W.KV[k || KEY]; if (!v) return []; return typeof v.value === 'string' ? JSON.parse(v.value) : v.value; }, has = (id, k) => list(k).some(x => x.id === id), times = id => list().filter(x => x.id === id).length;
const seed = (l, text) => { W.resetCaches(); SP._reset(); SLOW = []; AFTER = null; NOWRITE = 0; RACE = 0; READS = 0; log = []; LAT = () => 1 + Math.random() * 3; delete W.KV[NEWK]; for (const k of [KEY, CHAT]) W.KV[k] = { value: text ? JSON.stringify(l || []) : (l || []), at: iso(3600).replace('Z', '123+00:00') }; };
const start = [rec('g1'), rec('g2', { tag: 'Before' })];
/* after a loss: does it come back when the open pages look again? */
const heal = async (pages, id, k) => { for (const p of pages) { await p.pull(true); await p.go(null, 3000); } return has(id, k) ? 'comes back when an open page that has it looks again' : 'gone for good'; };

console.log('1. a customer adds a photo in the portal while the office\'s open page saves the same list');
{ seed(start); const A = await page('office'); SLOW = [{ who: 'office', ms: 900 }]; const a = A.go(rec('office1')); await wait(60); const c = await customer(); const t = await a;
  ok(t && has('office1'), 'the office\'s photo is there'); ok(c.said && has(c.id), 'office save on its way when the customer adds: the customer\'s photo is there', { c, how: await heal([A], c.id) }); A.stop(); }
{ seed(start); const A = await page('office'); SLOW = [{ who: 'customer', ms: 700 }]; const c0 = customer(); await wait(120); const t = await A.go(rec('office2')); const c = await c0;
  ok(t && has('office2'), 'customer\'s photo on its way when the office saves: the office\'s photo is there', { how: await heal([A], 'office2') }); ok(c.said && has(c.id), '… and the customer\'s', c); A.stop(); }

console.log('2. a sub uploads while a customer uploads');
for (const [slow, l] of [['sub', 'the sub\'s is on its way'], ['customer', 'the customer\'s is on its way']]) { seed(start); SLOW = [{ who: slow, ms: 2500 }]; const x = slow === 'sub' ? sub() : customer(); await wait(120); const y = slow === 'sub' ? await customer() : await sub(), z = await x;
  ok(y.said && has(y.id), l + ': the other photo is there', y); ok(z.said && has(z.id), l + ': it is there too', z); }
{ seed(start); const A = await page('office'); SLOW = [{ who: 'sub', ms: 900 }]; const x = sub(); await wait(100); const t = await A.go(rec('office3')); const z = await x; ok(t && has('office3') && z.said && has(z.id), 'the sub\'s is on its way when the office saves: both are there', { office: has('office3'), sub: has(z.id) }); A.stop(); }

console.log('3. staff pages at the same moment');
{ seed(start); const A = await page('office'), B = await page('pm'); SLOW = [{ who: 'office', ms: 800 }]; const a = A.go(rec('a1')); await wait(60); const tb = await B.go(rec('b1')), ta = await a; const there = has('b1');
  ok(ta && has('a1'), 'two pages: the slower one\'s photo is there'); ok(tb && there, 'two pages: the quicker one\'s photo is there', { how: there ? '' : await heal([A, B], 'b1') }); A.stop(); B.stop(); }
{ seed(start); const P = []; for (let i = 0; i < 5; i++) P.push(await page('staff' + i)); LAT = () => 5 + Math.random() * 40; const all = await Promise.all(P.map(async (p, i) => { const r = []; for (let k = 0; k < 3; k++) r.push(await p.go(rec('s' + i + '_' + k), 15000)); return r; })); const ids = P.flatMap((_, i) => [0, 1, 2].map(k => 's' + i + '_' + k));
  ok(all.flat().every(Boolean) && ids.every(x => has(x)), 'five pages, three photos each: all 15 are there', { missing: ids.filter(x => !has(x)), notSaid: all.flat().filter(x => !x).length }); P.forEach(p => p.stop()); }
{ seed(start); const P = [await page('office'), await page('pm')]; LAT = () => 5 + Math.random() * 40; let stop = false, k = 0; const work = P.map(async (p, i) => { while (!stop) { await p.go(rec('w' + i + '_' + (k++)), 15000); await wait(30); } });
  const r = await Promise.all([0, 1, 2, 3, 4, 5].map(i => wait(i * 90).then(() => i % 2 ? sub(null, 'sub' + i) : customer(null, 'cust' + i)))); stop = true; await Promise.all(work); const lost = r.filter(x => x.said && !has(x.id)).length, no = r.filter(x => !x.said).length;
  ok(!lost && !no, 'two pages at work, three customers and three subs: all are there', { lost, toldNotSaved: no }); ok(Array.from({ length: k }, (_, i) => 'w0_' + i).concat(Array.from({ length: k }, (_, i) => 'w1_' + i)).filter(x => has(x)).length === k, '… and all ' + k + ' photos of the two pages', { there: list().filter(x => /^w/.test(x.id)).length }); P.forEach(p => p.stop()); }
{ seed([{ id: 'm0', jobId: S.pid, text: 'hello', at: iso(90), updatedAt: iso(90) }]); const A = await page('office', CHAT), B = await page('pm', CHAT), msg = id => ({ id, jobId: S.pid, text: 'demo ' + id, fromKey: 'x', at: iso(1) }); SLOW = [{ who: 'office', ms: 800 }]; const a = A.go(msg('mA')); await wait(60); await B.go(msg('mB')); await a;
  ok(has('mA', CHAT) && has('mB', CHAT), 'the job chat: two lines sent at the same moment are both there', { mA: has('mA', CHAT), mB: has('mB', CHAT) }); A.stop(); B.stop(); }

console.log('4. a removed photo stays removed');
{ seed(start); const A = await page('office'), B = await page('pm'); await B.go(Object.assign({}, B.map.g1, { deleted: true })); SLOW = [{ who: 'office', ms: 600 }]; const a = A.go(rec('a4')); await wait(50); const c = await customer(); await a;   /* the office page still shows the old copy */
  const x = list().find(r => r.id === 'g1'); ok(x && x.deleted === true, 'removed by the PM, the office\'s older page and a customer save after: still removed', x); ok(has('a4') && has(c.id), '… and their photos are there', { office: has('a4'), customer: has(c.id) }); A.stop(); B.stop(); }
{ seed(start); const A = await page('office'), B = await page('pm'); SLOW = [{ who: 'office', ms: 700 }]; const a = A.go(rec('a5')); await wait(60); await B.go(Object.assign({}, B.map.g2, { deleted: true })); await a; const x = list().find(r => r.id === 'g2');
  ok(x && x.deleted === true, 'removed while the office\'s save was on its way: still removed', { deleted: x && x.deleted }); await A.pull(true); ok(A.map.g2.deleted === true, '… and gone on the office\'s page too'); const y = await sub(); ok(list().find(r => r.id === 'g2').deleted === true && y.said, '… also after a sub\'s upload'); A.stop(); B.stop(); }

{ seed(start); const A = await page('office'), B = await page('pm'); const K = require(F + '/portal.js')._core; await K.kvListUpdate(KEY, l => ({ list: l.map(x => x.id === 'g1' ? Object.assign({}, x, { mktKeep: true }) : x), check: () => true }));   /* the server's own mark: "keep for marketing" */
  await A.go(rec('a45')); await B.go(rec('b45')); ok(list().find(r => r.id === 'g1').mktKeep === true && has('a45') && has('b45'), 'a mark the server put on a photo stays when open pages save the list after it'); A.stop(); B.stop(); }

console.log('5. an answer that gets lost');
for (const how of ['reset', 504]) { for (const [who, f] of [['customer', customer], ['sub', sub]]) { seed(start); let once = true; AFTER = w => w === who && once ? (once = false, how) : 0; const d = jpg(); let c = await f(d); const first = c; if (!c.said) c = await f(d);   /* told "not saved": they send it again */
    ok(c.said && times(c.id) === 1 && list().length === 3, who + ', the save landed, the answer did not (' + how + '): the photo is there once' + (first.said ? '' : ' (after sending it again)'), { said: first.said, rows: list().length }); } }
{ seed(start); const A = await page('office'), B = await page('pm'); let once = true, bs = null; AFTER = w => { if (w === 'office' && once) { once = false; bs = B.go(rec('b6')); return 504; } return 0; }; const t = await A.go(rec('a6'), 12000); await bs; ok(t && times('a6') === 1 && times('b6') === 1, 'an office save whose answer got lost while the PM saves: both once', { a: times('a6'), b: times('b6') }); A.stop(); B.stop(); }

console.log('6. the list is very long (15,000 photos) and the line is slow');
{ const big = Array.from({ length: 15000 }, (_, i) => rec('old' + i, { note: 'made-up note number ' + i, labels: ['Demo', 'Job ' + (i % 90)], updatedAt: iso(9000 + i), at: iso(9000 + i) })); seed(big); const mb = JSON.stringify(big).length / 1e6, A = await page('office'), t0 = Date.now(); LAT = () => 150 + Math.random() * 150; SLOW = [{ who: 'office', ms: 1200 }];
  const a = A.go(rec('a7'), 20000); await wait(500); const [c, z] = await Promise.all([customer(), sub()]); const t = await a; const ids = [c, z].filter(x => x.said).map(x => x.id).concat(t ? ['a7'] : []);
  ok(ids.length === 3 && ids.every(x => has(x)) && list().length === 15003, 'an office page, a customer and a sub at once on ' + mb.toFixed(1) + ' MB: all three and all 15,000 are there', { said: ids.length, there: ids.filter(x => has(x)).length, rows: list().length, ms: Date.now() - t0 }); A.stop(); }

console.log('7. a save that keeps failing says so');
{ seed(start); NOWRITE = 503; const c = await customer(), z = await sub(); ok(!c.said && c.error && !/\bis saved\b|^saved/i.test(c.error), 'the customer is told it did not work', c.error); ok(!z.said && z.error && !/load the photos/.test(z.error), 'the sub is told the photo did not go through (not that photos could not be loaded)', z.error); ok(list().length === 2, 'the list is untouched');
  const A = await page('office'); await A.go(rec('a8'), 1500); ok(A.dirty === true && !!A.err && !A.lastPush, 'the office page keeps it as not sent yet', { dirty: A.dirty, err: A.err }); NOWRITE = 0; ok(await A.go(null) && has('a8'), '… and sends it by itself when the database answers again'); A.stop(); }
{ for (const bad of ['{"a":1}', 'not a list']) { seed(start); W.KV[KEY].value = bad; const c = await customer(), z = await sub(); ok(!c.said && !z.said && W.KV[KEY].value === bad, 'a list that cannot be read is never written over, and nobody is told "saved" (' + bad + ')', { customer: c.said, sub: z.said, now: String(JSON.stringify(W.KV[KEY].value)).slice(0, 60) }); } }

console.log('8. a page opened before this update');
{ for (const [who, f] of [['customer', customer], ['sub', sub]]) { seed(start); const O = await page('oldpage', KEY, true); SLOW = [{ who: 'oldpage', ms: 700 }]; const a = O.go(rec('o1')); await wait(60); const c = await f(); await a; ok(c.said && has(c.id) && has('o1'), 'its save lands after the ' + who + '\'s: both photos are there', { said: c.said, there: has(c.id), old: has('o1') }); O.stop(); } }

console.log('9. what is stored can be read by everybody, kept as a list or as text');
for (const text of [false, true]) { seed(start.concat([rec('gone', { deleted: true })]), text); const c = await customer(), z = await sub(), how = text ? ' (was text)' : ' (was a list)'; const N = await page('new'), O = await page('oldpage', KEY, true); for (const p of [N, O]) ok(['g1', 'g2', c.id, z.id].every(x => p.map[x]) && p.map.gone.deleted === true, (p === O ? 'a page opened before' : 'the page') + how);
  const P = (await W.handlerCall('portal', { action: 'photos' }, { 'x-portal-token': S.link })).data.photos || []; ok(P.some(x => x.id === c.id) && !P.some(x => x.id === z.id || x.id === 'gone'), 'the customer portal: his photo, not the sub\'s, not the removed one' + how, P.map(x => x.id).slice(0, 8));
  const M = await require(F + '/_lib/mkt.js').crmData([KEY]), K = await require(F + '/_lib/kvpieces.js').list(KEY), C = (await require(F + '/portal.js')._core.kvRead([KEY]))[KEY], CC = typeof C === 'string' ? JSON.parse(C) : C; ok([M[KEY], K, CC].every(l => Array.isArray(l) && l.length === 5), 'marketing, the photo tags, the archive' + how, [M[KEY], K, CC].map(l => l && l.length));
  SP._reset(); const L = await SP.photosForSub(SUB, S.pid); ok(L.ok && JSON.stringify(L.photos).includes(list().find(x => x.id === z.id).ref.slice(13)) && !JSON.stringify(L.photos).includes(list().find(x => x.id === c.id).ref.slice(13)), 'the sub site: his photo, not the customer\'s' + how, L.ok);
  await N.go(rec('n9')); await O.go(rec('o9')); ok(has('n9') && has('o9') && list().length === 7, 'both pages save on it' + how, list().length); N.stop(); O.stop(); }

/* the server's own look every five minutes (db-watch-scheduled), as the clock starts it; the database's health answers "fine" here */
const DW = require(F + '/db-watch-scheduled.js'); DW._test._D.fetch = async () => ({ ok: true, status: 200 });
const five = async () => { const say = console.log; console.log = (...a) => { if (a[0] !== '[db-watch]') say(...a); }; try { return await AL.run('clock', () => DW.handler({})); } finally { console.log = say; } }, put = l => { if (W.KV[NEWK]) W.KV[NEWK].value = JSON.stringify(l); };
const age = min => put(list(NEWK).map(x => Object.assign(x, { at: new Date(W.realNow() - min * 60000).toISOString() })));

console.log('10. a page opened before this update, on a slow line: its save lands long after the photo was told "saved"');
for (const [who, f] of [['customer', customer], ['sub', sub]]) for (const ms of [1300, 1800, 3000, 6000]) { seed(start); const O = await page('oldpage', KEY, true); SLOW = [{ who: 'oldpage', ms }]; const a = O.go(rec('o1')); await wait(60); const c = await f(); await a; const gone = !has(c.id); await five();
  ok(c.said && times(c.id) === 1 && times('o1') === 1 && list().length === 4, ms + ' ms late, the ' + who + '\'s photo: on the list' + (gone ? ' again after the five-minute look' : ''), { said: c.said, there: has(c.id), rows: list().length }); O.stop(); }
{ seed(start); const O = await page('oldpage', KEY, true); SLOW = [{ who: 'oldpage', ms: 2600 }]; const d = jpg(), a = O.go(rec('o2')); await wait(60); const c = await customer(d); await a; const c2 = await customer(d); await five();
  ok(c.said && c2.said && list().filter(x => x.source === 'customer').length === 1, 'the customer sent the same photo again before the look: it is there once', list().map(x => x.id)); O.stop(); }
{ seed(start); const B = await page('pm'); const c = await customer(); await B.pull(true); await B.go(Object.assign({}, B.map[c.id], { deleted: true })); await five();
  W.KV[KEY] = { value: list().filter(x => x.id !== c.id), at: iso(0) }; await five(); const x = list().find(r => r.id === c.id); ok(!x || x.deleted === true, 'a customer\'s photo the PM removed, then an older page wrote the list without it: the look does not bring it back to life', x && { deleted: x.deleted }); B.stop(); }
{ seed(start); const c = await customer(), z = await sub(); await five(); READS = 0; await five(); await five(); ok(READS === 0, 'nothing changed since the last look: the list is not read again', READS); age(45); await five(); ok(W.KV[NEWK] && list(NEWK).length === 0 && has(c.id) && has(z.id), 'after half an hour on the list the look is over', list(NEWK).length); READS = 0; await five(); ok(READS === 0 && list().length === 4, '… and costs nothing any more', READS); }
{ seed(start); const c = await customer(); W.KV[KEY] = { value: 'not a list', at: iso(0) }; await five(); ok(W.KV[KEY].value === 'not a list' && list(NEWK).length === 1, 'a list that cannot be read is not written over by the look, and the photo is kept for the next one'); W.KV[KEY] = { value: start, at: iso(0) }; await five(); ok(has(c.id), '… which puts it back'); }

console.log('11. a phone on a busy list: others are quicker again and again');
for (const [n, most] of [[10, 60], [25, 300]]) { seed(start); const A = await page('phone'); A.timers.length = 0; RACE = n; const t = await A.go(rec('busy' + n), 60000), s = Math.round(A.timers.reduce((a, b) => a + b, 0) / 1000); ok(t && has('busy' + n) && s <= most, n + ' times in a row: it is in, its waits are at most ' + most + ' s together', { there: has('busy' + n), waits: s }); A.stop(); }
{ seed(start); NOWRITE = 503; const A = await page('phone'); A.timers.length = 0; await A.go(rec('down'), 14000); const m = Math.max(...A.timers); ok(A.dirty && m >= 30000, 'the database takes no saves at all: the waits still get longer (the list is not sent every few seconds)', { longest: m, tries: A.timers.length }); NOWRITE = 0; A.stop(); }

console.log('12. two people on the same photo, one page has not seen the other\'s change yet');
{ seed(start); const A = await page('office'), B = await page('pm'); await A.go(Object.assign({}, A.map.g1, { deleted: true, deletedBy: 'Ada' })); await wait(5); await B.go(Object.assign({}, B.map.g1, { tag: 'After' })); const x = list().find(r => r.id === 'g1'); ok(x.deleted === true && x.deletedBy === 'Ada', 'the office removed it, then the PM changes the tag on his older page: it stays removed', x); ok(B.map.g1.deleted === true, '… and it is gone on the PM\'s page too'); await A.pull(true); await A.go(null); await B.pull(true); await B.go(null); const n0 = log.length; await A.pull(true); await B.pull(true); await wait(50); ok(log.length === n0 && !A.dirty && !B.dirty, '… and the pages come to rest'); A.stop(); B.stop(); }
{ seed(start); const A = await page('office'), B = await page('pm'); A.map.g1 = Object.assign({}, A.map.g1, { deleted: true, updatedAt: iso(30) }); await B.go(Object.assign({}, B.map.g1, { tag: 'After' })); await A.go(rec('x12')); ok(list().find(r => r.id === 'g1').deleted === true && has('x12'), 'removed with no signal, the PM changed the tag meanwhile: removed once the signal is back'); A.stop(); B.stop(); }
{ seed(start.concat([{ id: 'ccf_9', jobId: S.pid, ccId: '9', source: 'ccflag', deleted: true, at: iso(60), updatedAt: iso(60) }])); const A = await page('office'); await A.go(Object.assign({}, A.map.ccf_9, { deleted: false, shared: true })); ok(list().find(r => r.id === 'ccf_9').deleted === false, 'the "customer can see" choice of a CompanyCam photo can still be set again'); A.stop(); }
{ const K = require(F + '/portal.js')._core, mark = (id, o) => K.kvListUpdate(KEY, l => ({ list: l.map(x => { if (x.id !== id) return x; const n = Object.assign({}, x, o); for (const k in o) if (o[k] === undefined) delete n[k]; return n; }), check: () => true }));
  seed(start); const B = await page('pm'); await mark('g1', { mktKeep: true, mktKeepBy: 'Demo' }); await mark('g2', { qArchive: { zip: 'demo.zip', state: 'removed' }, thumbRef: 'sb:crm-files/' + W.sha('small') + '.jpg' }); await B.go(Object.assign({}, B.map.g1, { tag: 'After' })); await B.go(Object.assign({}, B.map.g2, { note: 'demo note' }));
  const a = list().find(r => r.id === 'g1'), b = list().find(r => r.id === 'g2'); ok(a.tag === 'After' && a.mktKeep === true && a.mktKeepBy === 'Demo', 'the tag changed on a page that has not seen "keep for marketing": both stay', a); ok(b.note === 'demo note' && b.qArchive && b.qArchive.state === 'removed' && b.thumbRef === 'sb:crm-files/' + W.sha('small') + '.jpg', 'the same for an archived photo, with its small picture', b);
  await mark('g1', { mktKeep: undefined, mktKeepBy: undefined }); await B.go(Object.assign({}, B.map.g1, { tag: 'Before' })); const c = list().find(r => r.id === 'g1'); ok(c.tag === 'Before' && c.mktKeep === undefined, 'the mark taken off again stays off when an older page saves the photo', c); B.stop(); }

console.log('PHOTOSAFE: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
