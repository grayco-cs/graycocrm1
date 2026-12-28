/* test_BACKSAVE_fn.mjs [build-dir] : patch BACKSAVE (12/28, the checker's shuffled day 9053: a word typed on a bill while the page refreshed was gone from every screen), the page's own writer, no browser, made-up data only.
   A person types; within the same second the page's refresh writes the bills it had read. Its copy of the bill may not get a time newer than what was typed. (The whole day: shuffle seeds 9053.) */
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const build = path.resolve(process.argv[2] || '.'), html = fs.readFileSync(path.join(build, 'index.html'), 'utf8'); let good = 0, bad = 0; const ok = (c, t, x) => { c ? good++ : bad++; console.log((c ? '  ok   ' : '  FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x))); };
const NOW = Date.parse('2026-12-28T16:00:05.000Z'); class D extends Date { constructor(...a){ a.length ? super(...a) : super(NOW); } static now(){ return NOW; } }
const w = { Date: D, console, localStorage: { getItem: () => null, setItem(){} }, document: { addEventListener(){}, documentElement: {} }, addEventListener(){}, setTimeout(){} }; w.window = w; vm.createContext(w);
const at = html.indexOf('W.__GC_STATUSFIX__ = {'), s0 = html.lastIndexOf('<script', at); vm.runInContext(html.slice(html.indexOf('>', s0) + 1, html.indexOf('</script>', at)), w);
/* the refresh's own small writer, over the page's stamping writer */
w.idbSet = (k, v) => { w.__GC_STATUSFIX__.stampChanged(k, v, new D().toISOString(), !w.__GC_IS_ACTIVE__); w.disk = v; return Promise.resolve(true); };
const e = html.indexOf('var _busy=false, _lastPush={}'), i0 = html.lastIndexOf('  async function idbSet(k,v){', e), line = html.slice(i0, html.indexOf('\n', i0)); const back = vm.runInContext('(function(){' + line + '\nreturn idbSet; })()', w);
const bill = (t, x) => [{ id: 'B1', updatedAt: t, savedAt: t, ...x }], read = '2026-12-28T15:59:00.000Z', typed = '2026-12-28T16:00:04.950Z';
await back('invs', bill('2026-12-28T15:58:00.000Z', {})); w.__GC_IS_ACTIVE__ = true; await back('invs', bill(read, { terms: 'net 15' }));
ok(w.disk[0].updatedAt < typed, 'the refresh writes a bill in the second somebody types: its copy is older than the typed word', w.disk[0]); ok(w.disk[0].updatedAt > read, 'and still newer than the copy it read (it goes up)', w.disk[0]);
w.idbSet('invs', bill(read, { terms: 'net 15', memo: 'gate code' })); ok(w.disk[0].updatedAt === new D().toISOString(), "a person's own save gets the time of now, as before", w.disk[0]);
await back('invs', [{ id: 'B1', memo: 'x' }]); ok(w.disk[0].updatedAt === new D().toISOString(), 'a bill with no time at all gets one', w.disk[0]);
console.log('BACKSAVE_fn: ' + good + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
