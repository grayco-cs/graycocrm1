/* RACE409 (cured by patch KEEP409): an upload with the check "only if nobody was first" that the database answers with 409 (somebody else is writing right now) must read and join again; the whole older list must never follow without the check.
   A coworker's new bill went from the office that way (shuffled day 9008). usage: node tools/tests/test_RACE409_fn.mjs <dir> */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const t = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8'), p = t.indexOf('__GC_PATCH_IFSAME__'), o = t.lastIndexOf('<script', p), code = t.slice(t.indexOf('>', o) + 1, t.indexOf('</script>', p));
let ok = 0, bad = 0; const is = (n, c) => { c ? ok++ : bad++; console.log((c ? '  ok   ' : '  FAIL ') + n); };
async function day(status, landed){
  const row = { value: ['old', 'NEW BILL'], at: 't2' }, sent = [];   /* the coworker's bill is in; this phone read at t1 */
  const w = { fetch: async (u, i) => { const b = JSON.parse(i.body), r = Array.isArray(b) ? b[0] : b; sent.push(i.method); if (i.method === 'PATCH') { const hit = String(u).includes('updated_at=eq.' + row.at); if (hit && (landed || status === 200)) { row.value = r.value; row.at = r.updated_at; } return status === 200 ? new Response(JSON.stringify(hit ? [{ updated_at: row.at }] : []), { status: 200 }) : new Response('{}', { status }); } row.value = r.value; return new Response(null, { status: 201 }); } };
  w.window = w; vm.runInNewContext(code, { window: w, Response, Headers, Object, JSON, Array, String, encodeURIComponent, Promise });
  const a = await w.fetch('https://db.test/rest/v1/gc_kv', { method: 'POST', headers: {}, body: JSON.stringify([{ key: 'invs', value: ['old', 'word from the phone'], updated_at: 't3' }]), __gcIfAt: 't1' });
  return { row, sent, a };
}
for (const [n, s, l] of [['409, nothing written', 409, 0], ['409 although it was written', 409, 1], ['503', 503, 0], ['somebody was first', 200, 0]]) { const r = await day(s, l); is(n + ": the coworker's new bill stays, and the page is told to read and join again", r.row.value.includes('NEW BILL') && r.a.headers.get('x-gc-raced') === '1' && !r.sent.includes('POST')); }
{ const r = await day(403, 0); is('the check itself is not allowed (403): the upload goes as before', r.a.status === 201 && r.sent.join() === 'PATCH,POST'); }
console.log('RACE409_fn: ' + ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
