/* patch FOLLOWFIX — server tests: node tools/tests/test_FOLLOWFIX_fn.mjs [build-dir]   (made-up entries; an in-memory gc_kv; nothing leaves the machine)
   gc_sched_history (the schedule change history) grew without bound. Owner rule: archive, never purge.
   · _lib/schedsync.js histArchive: entries older than 365 days (and any beyond the newest 3 000) MOVE to gc_sched_history_archive_<year>;
     recent ones stay live; every entry is in exactly one place afterwards — nothing lost, nothing doubled
   · the archive is written first; when it cannot be written (busy / failing) nothing leaves the live list
   · run twice: nothing more moves; an entry sent up again later (a computer's old copy) is archived once, not twice
   · the PM's ✅ Approve (the server's own history write) archives as it goes; the 15-minute clock runs it once an hour
   · the CRM page (index.html, patch FOLLOWFIX) no longer drops the oldest entries (.slice(-MAXN) is gone) */
import { createRequire } from 'module';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_SERVICE_KEY = 'svc-key-test';
delete process.env.SUB_TEXTS_OFF;

let pass = 0, fail = 0;
async function t(name, fn){ try { await fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '\n     ', e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n      ') : e); } }

/* ── a tiny Supabase gc_kv (values stored as JSON text, like the CRM) ── */
const KV = {}; let FAIL_WRITE = null;
const put = (k, v) => { KV[k] = { value: typeof v === 'string' ? v : JSON.stringify(v), updated_at: new Date(Date.now() + Math.random()).toISOString() }; };
const get = k => { const v = KV[k] && KV[k].value; return v == null ? undefined : typeof v === 'string' ? JSON.parse(v) : v; };
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
globalThis.fetch = async (url, init) => {
  init = init || {}; const u = new URL(String(url)), q = u.searchParams, m = (init.method || 'GET').toUpperCase();
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname !== '/rest/v1/gc_kv') return res(200, []);
  if (m === 'POST') { const b = JSON.parse(init.body); if (FAIL_WRITE && FAIL_WRITE.test(b.key)) return res(503, {}); put(b.key, b.value); return res(201, null); }
  const kq = q.get('key') || ''; const k = kq.startsWith('eq.') ? decodeURIComponent(kq.slice(3)) : '';
  return res(200, KV[k] ? [{ key: k, value: KV[k].value, updated_at: KV[k].updated_at }] : []);
};

const SY = require(path.join(FN, '_lib/schedsync.js'));
const core = require(path.join(FN, 'portal.js'))._core;
const DAY = 864e5, NOW = Date.now();
const iso = ms => new Date(ms).toISOString();
const ent = (id, ageDays) => ({ id, pid: 'P1', at: iso(NOW - ageDays * DAY), kind: 'changed', how: 'manual', by: 'Demo PM', title: 'Demo task ' + id, text: 'Moved “Demo task” Mon → Tue' });
const ids = l => (l || []).map(x => x.id).sort();
const yearOf = days => new Date(NOW - days * DAY).toISOString().slice(0, 4);

await t('old entries move to gc_sched_history_archive_<year>; recent ones stay live; each entry in exactly one place', async () => {
  for (const k of Object.keys(KV)) delete KV[k];
  const all = [ent('SHa', 2), ent('SHb', 40), ent('SHc', 364), ent('SHd', 400), ent('SHe', 800), ent('SHf', 1200)];
  put('gc_sched_history', all);
  const r = await SY.histArchive(core, NOW);
  assert.ok(r.ok && r.moved === 3, JSON.stringify(r));
  assert.deepStrictEqual(ids(get('gc_sched_history')), ['SHa', 'SHb', 'SHc']);
  const arch = Object.keys(KV).filter(k => k.startsWith('gc_sched_history_archive_'));
  const inArch = arch.flatMap(k => get(k));
  assert.deepStrictEqual(ids(inArch), ['SHd', 'SHe', 'SHf']);
  for (const [id, d] of [['SHd', 400], ['SHe', 800], ['SHf', 1200]]) assert.ok(ids(get('gc_sched_history_archive_' + yearOf(d))).includes(id), id + ' in its year');
  assert.deepStrictEqual(ids(get('gc_sched_history').concat(inArch)), ids(all), 'nothing lost, nothing doubled');
  assert.deepStrictEqual(inArch.find(x => x.id === 'SHe'), all.find(x => x.id === 'SHe'), 'the archived entry is the same entry (who, when, what)');
});

await t('run again: nothing more moves; an old entry sent up again later is archived once (not doubled)', async () => {
  let r = await SY.histArchive(core, NOW); assert.ok(r.ok && r.moved === 0, JSON.stringify(r));
  const live = get('gc_sched_history'); put('gc_sched_history', live.concat([ent('SHe', 800)]));   /* a computer's old copy pushed it back */
  r = await SY.histArchive(core, NOW); assert.ok(r.ok && r.moved === 1, JSON.stringify(r));
  const a = get('gc_sched_history_archive_' + yearOf(800));
  assert.strictEqual(a.filter(x => x.id === 'SHe').length, 1, 'one copy per id in the archive');
  assert.ok(!get('gc_sched_history').some(x => x.id === 'SHe'));
});

await t('the live list is capped: beyond the newest 3 000 the oldest move to the archive (never dropped)', async () => {
  for (const k of Object.keys(KV)) delete KV[k];
  const many = []; for (let i = 0; i < SY.HIST_LIVE_MAX + 25; i++) many.push(ent('SHn' + String(i).padStart(5, '0'), 1 + i * 0.05));
  put('gc_sched_history', many);
  const r = await SY.histArchive(core, NOW);
  assert.ok(r.ok && r.moved === 25, JSON.stringify(r));
  assert.strictEqual(get('gc_sched_history').length, SY.HIST_LIVE_MAX);
  const inArch = Object.keys(KV).filter(k => k.startsWith('gc_sched_history_archive_')).flatMap(k => get(k));
  assert.strictEqual(inArch.length, 25); assert.ok(inArch.every(x => Number(x.id.slice(3)) >= SY.HIST_LIVE_MAX), 'the oldest ones moved');
});

await t('the archive cannot be written → nothing leaves the live list', async () => {
  for (const k of Object.keys(KV)) delete KV[k];
  const all = [ent('SHx', 3), ent('SHy', 500)];
  put('gc_sched_history', all);
  FAIL_WRITE = /^gc_sched_history_archive_/;
  const r = await SY.histArchive(core, NOW); FAIL_WRITE = null;
  assert.ok(!r.ok && r.moved === 0, JSON.stringify(r));
  assert.deepStrictEqual(ids(get('gc_sched_history')), ['SHx', 'SHy'], 'both still live');
});

await t('the PM\'s ✅ Approve writes its history entry and archives as it goes; the 15-minute clock archives once an hour', async () => {
  const src = fs.readFileSync(path.join(FN, '_lib/schedsync.js'), 'utf8');
  assert.ok(/kvListUpdate\(HIST, function\(l\)\{ if \(l\.some[^\n]+\n\s+\} catch \(e\) \{\}\n\s+try \{ await histArchive\(core\); \} catch \(e\) \{\}/.test(src), 'approve → histArchive after the history write');
  const sch = fs.readFileSync(path.join(FN, 'sub-texts-scheduled.js'), 'utf8');
  assert.ok(/getUTCMinutes\(\) < 15\) \{ try \{ hist = await require\('\.\/_lib\/schedsync\.js'\)\.histArchive\(require\('\.\/portal\.js'\)\._core\)/.test(sch), 'the clock calls it');
  assert.ok(sch.indexOf('histArchive') < sch.indexOf("process.env.SUB_TEXTS_OFF"), 'runs even when the sub texts are switched off');
  assert.ok(!/gc_sched_history[^\n]*(delete|splice|slice\(-)/.test(src), 'no purge of the history in schedsync.js');
});

await t('the CRM page keeps every history entry (no .slice(-MAXN)); patch FOLLOWFIX applied once', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const a = html.indexOf("var KEY = 'gc_sched_history', MAXN = 4000;"); assert.ok(a > 0);
  const block = html.slice(a, html.indexOf('</script>', a));
  assert.ok(!/\.slice\(-MAXN\)/.test(block), 'no purge');
  assert.ok(/patch FOLLOWFIX: archive, never purge/.test(block));
  assert.strictEqual(html.split('__GC_PATCH_FOLLOWFIX__').length - 1, 1);
});

console.log(fail ? 'FAILED ' + pass + '/' + (pass + fail) : 'ALL ' + pass + ' PASSED');
process.exit(fail ? 1 : 0);
