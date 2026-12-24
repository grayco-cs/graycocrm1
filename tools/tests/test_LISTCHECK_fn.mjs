// test_LISTCHECK_fn.mjs — GET localsafe?digest=1 "copies": is there a newer, shorter one-row copy next to a list that lies in pieces? Steps only, nothing written.
// Made-up lists in memory. The same checks against a real PostgREST with an empty made-up database: PGRST=http://127.0.0.1:3999 (table gc_kv there; it is filled and emptied).
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_LISTCHECK_fn.mjs [folder of the site]
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url), root = path.resolve(process.argv[2] || '.'), PG = process.env.PGRST || '';
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-key-test';
const L = require(root + '/netlify/functions/localsafe.js'), D = L._test.D, KP = require(root + '/netlify/functions/_lib/kvpieces.js');
let pass = 0, bad = 0; const ok = (c, t, x) => { c ? pass++ : bad++; console.log((c ? 'ok   ' : 'FAIL ') + t + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 900))); };
let DB = {}, STATE = null, calls = [], NOW = Date.now(), down = false, slow = 0; D.now = () => NOW;
const J = (v, st = 200) => ({ ok: st < 300, status: st, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(v)) });
D.fetch = async (u, o = {}) => {
  u = new URL(String(u)); const q = u.searchParams, table = u.pathname.split('/').pop(); if (table === 'gc_admin_kv' && q.get('key') === 'eq.gc_ls_state' && STATE) return J([{ value: STATE, updated_at: 'x' }]); if (table !== 'gc_kv') return J([]);
  calls.push({ m: o.method || 'GET', q: decodeURIComponent(u.search) }); if (down) return J({}, 503);
  if (slow && /select=value/.test(u.search)) await new Promise((res, rej) => { const t = setTimeout(res, slow); o.signal && o.signal.addEventListener('abort', () => { clearTimeout(t); rej(new Error('aborted')); }); });
  if (PG) { const r = await fetch(PG + '/gc_kv' + u.search, { method: o.method || 'GET' }), v = await r.json(); calls[calls.length - 1].bytes = JSON.stringify(v).length; return J(v, r.status); }
  const k = q.get('key'), want = /^eq\./.test(k) ? [k.slice(3)] : k.slice(4, -1).split(',').map(x => x.replace(/"/g, '')), sel = q.get('select').split(','); let rows = want.filter(x => DB[x]).map(x => ({ key: x, value: DB[x].value, updated_at: DB[x].at }));
  for (const [f, v] of q) { if (/^value->/.test(f)) { if (v !== 'not.is.null') throw new Error('filter'); rows = rows.filter(r => f.split('->').slice(1).reduce((x, i) => Array.isArray(x) ? x.at(+i) : typeof x === 'string' && (+i === 0 || +i === -1) ? x : undefined, r.value) !== undefined); }   /* text answers to row 0 with itself, as PostgreSQL does */ }
  const out = rows.map(r => Object.fromEntries(sel.map(x => [x, r[x]]))); calls[calls.length - 1].bytes = JSON.stringify(out).length; return J(out);
};
const pgAt = min => new Date(NOW - min * 6e4).toISOString().replace('Z', '123+00:00'), row = (k, i) => ({ id: k + '-' + i, name: 'Secret Customer ' + i, phone: '9015550101', amount: 4711, pad: 'x'.repeat(300) }), all = (k, n) => Array.from({ length: n }, (_, i) => row(k, i));
const put = (k, v, min) => { DB[k] = { value: v, at: pgAt(min) }; };
const inPieces = (k, n, min) => { const l = all(k, n), ps = [l.slice(0, n >> 1), l.slice(n >> 1)]; ps.forEach((p, i) => put(k + '__chunk' + i, p, min)); put(k + '__manifest', { chunked: true, count: 2, total: n, at: pgAt(min), gen: 'g', sig: ps.map(KP.sig) }, min); };
const load = async () => { if (!PG) return; await fetch(PG + '/gc_kv?key=not.is.null', { method: 'DELETE' }); const r = await fetch(PG + '/gc_kv', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.keys(DB).map(k => ({ key: k, value: DB[k].value, updated_at: DB[k].at }))) }); if (!r.ok) throw new Error('fill ' + r.status + await r.text()); };
const ask = async ip => { const r = await L.handler({ httpMethod: 'GET', queryStringParameters: { digest: '1' }, headers: { 'x-nf-client-connection-ip': ip || '192.0.2.1' } }); return { code: r.statusCode, body: JSON.parse(r.body), text: r.body }; };
const look = async () => { await load(); calls = []; NOW += 6 * 60e3; Object.keys(DB).forEach(k => { DB[k].at = DB[k].at; }); const a = await ask(); return Object.assign(a, { of: k => (a.body.copies || []).find(x => x.list === k) }); };
const day = 24 * 60;

put('projects', all('projects', 30), 5); put('customers', JSON.stringify(all('customers', 4)), 5);
let a = await look(); ok(a.code === 200 && a.body.copies.length === 2 && a.body.copies.every(x => !x.inPieces && !x.oneRowNewer && !x.oneRowShorter && x.by === '0'), 'no list in pieces: every line says no', a.body.copies);
DB = {}; a = await look(); ok(a.code === 200 && a.body.copies.length === 0, 'an empty database: no line');

DB = {}; inPieces('projects', 720, 60); inPieces('estimates', 100, 60); put('estimates', all('estimates', 100), 9 * day); inPieces('leads', 80, 60); put('leads', all('leads', 20), 9 * day);
a = await look(); ok(a.of('projects').inPieces && a.of('projects').oneRow === 'none' && !a.of('projects').oneRowNewer && a.of('projects').by === '0', 'healthy: pieces, no one-row copy', a.of('projects'));
ok(!a.of('estimates').oneRowNewer && !a.of('estimates').oneRowShorter && a.of('estimates').oneRow === 'older' && a.of('estimates').pieces === 'today', 'healthy: an old one-row copy as long as the pieces', a.of('estimates'));
ok(!a.of('leads').oneRowNewer && a.of('leads').oneRowShorter && a.of('leads').by === 'more than 50', 'an old short copy left behind: shorter, but not newer (harmless)', a.of('leads'));

DB = {}; for (const [k, n] of [['projects', 700], ['estimates', 719], ['invs', 715], ['schedule', 714], ['cos', 670], ['expenses', 669], ['subs', 720], ['vendors', 725]]) { inPieces(k, 720, 60); put(k, all(k, n), 2); }
a = await look(); const by = Object.fromEntries(a.body.copies.map(x => [x.list, x.by]));
ok(JSON.stringify(by) === JSON.stringify({ projects: '6–50', estimates: '1–5', invs: '1–5', schedule: '6–50', cos: '6–50', expenses: 'more than 50', subs: '0', vendors: '0' }), 'a page with a part of the list wrote one row: 20, 1, 5, 6, 50, 51 less, the same, more', by);
ok(a.body.copies.every(x => x.oneRowNewer) && a.of('projects').oneRowShorter === true && a.of('subs').oneRowShorter === false, '… newer: yes; shorter: only the short ones');
const lens = calls.map(c => c.bytes); ok(Math.max(...lens) < 5000, 'no list was fetched for that', { most: Math.max(...lens), questions: calls.length });

DB = {}; inPieces('schedule', 720, 60); put('schedule', JSON.stringify([row('schedule', 1)]), 1); inPieces('gc_photos', 60, 60); put('gc_photos', JSON.stringify(all('gc_photos', 56)), 1); inPieces('estimates', 4, 5 * day); put('estimates', all('estimates', 1), 2 * day); inPieces('leads', 40, 60); put('leads', [], 1);
a = await look(); ok(a.of('schedule').oneRowNewer && a.of('schedule').by === 'more than 50' && a.of('gc_photos').by === '1–5', 'a server wrote one row as text next to the pieces (1 of 720; 56 of 60)', [a.of('schedule'), a.of('gc_photos')]);
ok(a.of('estimates').by === '1–5' && a.of('estimates').oneRowShorter && a.of('estimates').pieces === 'older' && a.of('estimates').oneRow === '1–3 days', 'a small list (1 of 4), days ago', a.of('estimates')); ok(a.of('leads').by === '6–50' && a.of('leads').oneRowShorter, 'an empty one-row copy', a.of('leads'));

DB = {}; inPieces('projects', 720, 60); put('projects', 'half a te{', 1); inPieces('leads', 10, 60); put('leads', all('leads', 9), 1); delete DB.leads__manifest.value.total; inPieces('gc_timeclock_jane_doe', 720, 60); put('gc_timeclock_jane_doe', [], 1);
a = await look(); ok(a.of('projects').by === null && a.of('leads').by === null && a.of('leads').oneRowNewer, 'cannot be read or counted: says so (null), never "0"', a.body.copies);
ok(a.body.copies.length === 2 && !/jane|timeclock/.test(a.text), 'a list that is not in the fixed set is never named (its key can carry a person\'s name)');
ok(!/Secret|9015550|4711|projects-\d|"sig"|720|\d{4}-\d\d-\d\d/.test(JSON.stringify(a.body.copies)), 'a stranger sees no name, id, count, amount or date', a.body.copies);
ok(calls.length > 0 && calls.every(c => c.m === 'GET'), 'nothing is written');

calls = []; NOW += 30e3; await Promise.all(Array.from({ length: 5 }, (_, i) => ask('192.0.2.' + (10 + i)))); ok(calls.length === 0, 'asked again within a minute: the database is left alone', calls.length);
NOW += 6 * 60e3; await Promise.all(Array.from({ length: 5 }, (_, i) => ask('192.0.2.' + (10 + i)))); const once = calls.length; ok(once > 0 && once <= 10, 'five at the same moment: looked at once', once);
{ const names = L._test.COPY_LISTS, keep = L._test.LIMITS.COPY_MS; L._test.LIMITS.COPY_MS = 900; DB = {}; names.forEach(k => { inPieces(k, 60, 60); put(k, JSON.stringify(all(k, 50)), 1); }); slow = 200; const t0 = Date.now(); a = await look(); const ms = Date.now() - t0; slow = 0; L._test.LIMITS.COPY_MS = keep;
  const known = a.body.copies.filter(x => x.by === '6–50').length, open = a.body.copies.filter(x => x.by === null).length; ok(keep === 4000 && a.code === 200 && Array.isArray(a.body.devices) && known > 0 && open > 0 && known + open === names.length && ms < 3000, 'every list as newer text and a slow database: it stops in time, the lists left over say null, the rest of the digest is there', { ms, known, open }); }
{ /* "subs": is the last finding explained by delete marks, and did the CRM merge by itself? */
  const iso = h => new Date(NOW - h * 3600e3).toISOString(), mk = (n, h, l = ['subs', 'vendors']) => Object.fromEntries([].concat(...l.map(k => Array.from({ length: n }, (_, i) => [k + ':S' + i, iso(h)])))), flag = { cloud: 112, have: 120, devices: 6 }, mg = (h, x) => ({ dup: { id: 'S0', name: 'Secret Sub', phone: '9015550101' }, mainId: 'S9', mainName: 'Secret Main', at: iso(h), by: 'someone@demo.test', ...x });
  const st = () => { STATE = { flags: [{ key: 'subs', at: iso(10), ...flag }, { key: 'vendors', at: iso(10), ...flag }] }; }; DB = {}; STATE = null; a = await look(); ok(JSON.stringify(a.body.subs) === '{"subs":{"gap":false},"vendors":{"gap":false}}', 'subs: nothing was found missing', a.body.subs);
  st(); a = await look(); ok(['subs', 'vendors'].every(k => a.body.subs[k].gap && a.body.subs[k].marksExplainIt === false && !a.body.subs[k].crmMergedByItself), '8 missing, no delete mark: not explained (a possible real loss)', a.body.subs);
  put('gc_tombstones', mk(8, 30), 5); put('gc_sub_merges', { merges: { S0: mg(30, { auto: true }) } }, 5); a = await look(); ok(a.body.subs.subs.marksExplainIt === true && a.body.subs.subs.crmMergedByItself === true && a.body.subs.subs.mergedOrArchivedByHand === false, '8 missing, 8 marks from those days, merged by the CRM itself: explained', a.body.subs); ok(!/Secret|9015|demo\.test|S0|S9|112|120|"8"|\d{4}-/.test(JSON.stringify(a.body.subs)), '… no name, id, count or date in it', a.body.subs);
  put('gc_tombstones', JSON.stringify({ ...mk(7, 30, ['subs']), ...mk(8, 200, ['vendors']) }), 5); put('gc_sub_merges', { merges: { S0: mg(30, { auto: false }), S1: mg(30, { auto: true, undone: { at: iso(20) } }) } }, 5); a = await look(); ok(a.body.subs.subs.marksExplainIt === false && a.body.subs.vendors.marksExplainIt === false && a.body.subs.subs.mergedOrArchivedByHand === true && a.body.subs.subs.crmMergedByItself === false, 'one mark too few, or marks from before those days: not explained; a merge by hand; one that was undone does not count', a.body.subs); STATE = null; }
down = true; NOW += 6 * 60e3; calls = []; a = await ask(); await ask(); ok(a.code === 200 && a.body.copies === null && a.body.subs && Array.isArray(a.body.devices) && calls.length === 3, 'the lists cannot be read: the rest of the digest answers as before, tried once', { code: a.code, n: calls.length });
console.log(bad ? bad + ' FAILED of ' + (pass + bad) : 'all ok, ' + pass); process.exit(bad ? 1 : 0);
