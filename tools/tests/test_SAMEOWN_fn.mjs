/* test_SAMEOWN_fn.mjs [build-dir] : patch SAMEOWN (12/28, shuffled day 30020), no browser, made-up data: the page's own "a list the office already has is not sent again" block (gc-patch-samekv).
   What the people did: a phone sent its list; a colleague's save of the same list landed in the same second, over it. The phone then asked for the row's time to remember "this is mine" and got the COLLEAGUE's time. From then on
   its own list was "already at the office": every later upload was dropped and answered "saved", for ever. Two words typed on bills were gone everywhere. */
import fs from 'fs'; import path from 'path';
const t = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8'), i = t.indexOf('<script id="gc-patch-samekv">'), code = t.slice(t.indexOf('\n', i), t.indexOf('</script>', i));
let n = 0, bad = 0; const ok = (g, m, x) => { n++; if (!g) bad++; console.log((g ? '  ok   ' : '  FAIL ') + m + (g ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 200))); };
const wait = ms => new Promise(r => setTimeout(r, ms)), T = s => new Date(Date.parse('2026-12-28T10:00:00.000Z') + s * 1000).toISOString();
const list = (...w) => ['a', 'b', 'c'].map(id => ({ id, updatedAt: T(0), pad: 'x'.repeat(3500) })).concat(w.map(x => ({ id: x, updatedAt: T(1), text: 'word ' + x })));
function page(known, trigger) {   /* one page on a made-up office; trigger = the office writes its own time on every save */
  const cloud = new Map(), posts = []; let after = null, tick = 500; const kv = new Map(known ? [['known', known]] : []);
  const put = (k, value, at) => cloud.set(k, { key: k, value: JSON.parse(JSON.stringify(value)), updated_at: trigger ? T(++tick) : at });
  const fetch = async (u, o = {}) => { const m = o.method || 'GET', url = decodeURIComponent(String(u)); await wait(1);
    if (m === 'POST') { const b = JSON.parse(o.body), rows = Array.isArray(b) ? b : [b]; posts.push(rows.map(r => r.key).join()); rows.forEach(r => put(r.key, r.value, r.updated_at)); if (after) { const f = after; after = null; f(); } return new Response(null, { status: 201 }); }
    const ks = [...url.matchAll(/"([^"]+)"/g)].map(x => x[1]), one = /key=eq\.([^&]+)/.exec(url); if (one) ks.push(one[1]); const val = /select=[^&]*value/.test(url);
    return new Response(JSON.stringify(ks.map(k => cloud.get(k)).filter(Boolean).map(r => val ? r : { key: r.key, updated_at: r.updated_at })), { status: 200 }); };
  const rq = v => { const r = {}; setTimeout(() => r.onsuccess && r.onsuccess(), 1); r.result = v; return r; };
  const w = { fetch, setTimeout, localStorage: { getItem: () => null } }, idb = { open: () => rq({ transaction: () => ({ objectStore: () => ({ get: k => rq(kv.get(k)), put: (v, k) => { kv.set(k, v); return rq(); } }) }) }) };
  new Function('window', 'indexedDB', 'location', code)(w, idb, { href: 'https://crm.example/' });
  const up = (k, value, at) => w.fetch('https://db.example/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: {}, body: JSON.stringify({ key: k, value, updated_at: at }) }).then(r => r.status);
  return { w, cloud, posts, up, put, between: f => { after = f; }, has: (k, x) => cloud.get(k).value.some(r => r.id === x) }; }
for (const [name, trigger] of [['the office keeps the time that was sent', false], ['the office writes its own time', true]]) {
  const p = page(null, trigger); await wait(10); p.put('invs', list(), T(1));
  p.between(() => p.put('invs', list('colleague'), T(3)));   /* a colleague's save lands right behind it */
  await p.up('invs', list('mine'), T(2)); await wait(20); const before = p.posts.length;
  const st = await p.up('invs', list('mine'), T(4)); await wait(20);
  ok(p.posts.length === before + 1 && p.has('invs', 'mine'), `${name}: a colleague's save landed right behind this one: the next upload goes up, it is not answered "saved" without being sent`, { st, posts: p.posts.length }); }
{ const p = page(null, false); await wait(10); p.put('invs', list(), T(1)); await p.up('invs', list('mine'), T(2)); await wait(20); const a = p.posts.length; await p.up('invs', list('mine'), T(4)); await p.up('invs', list('mine'), T(5)); await wait(10);
  ok(p.posts.length === a, 'nobody else saved: the same list is not sent again (as before)', p.posts.length); await p.up('invs', list('mine', 'more'), T(6)); ok(p.posts.length === a + 1 && p.has('invs', 'more'), 'a changed list goes up'); }
{ const p = page(null, true); await wait(10); p.put('invs', list('mine'), T(1)); await (await p.w.fetch('https://db.example/rest/v1/gc_kv?key=eq.invs&select=key,value,updated_at', {})).text(); await wait(10); await p.up('invs', list('mine'), T(4)); ok(!p.posts.length, 'the office has it, as this page just read: not sent (as before)', p.posts.length); }
{ const q = page(null, false); await wait(10); q.put('invs', list('colleague'), T(3)); await q.up('invs', list('mine'), T(2)); await wait(20); const good = JSON.parse(JSON.stringify(q.w.__gcSame.known.invs)); delete good.own;
  const p = page({ invs: { ...good, at: T(3) } }, false); await wait(20); p.put('invs', list('colleague'), T(3)); await p.up('invs', list('mine'), T(4)); ok(p.has('invs', 'mine'), 'a wrong "this is mine" remembered from before this repair is not believed either'); }
console.log(`SAMEOWN_fn: ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
