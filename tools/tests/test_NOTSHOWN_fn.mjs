// test_NOTSHOWN_fn.mjs [index.html] — patch NOTSHOWN, in node, MADE-UP records only. A coworker's new item is in this page's store but not on the screen yet (a few
// seconds): what the person saves then must not take it off. Found by two people in the browser (test_TWOSAVE part 1). The page's own code: gc-patch-job3.
import fs from 'fs'; import vm from 'vm'; import path from 'path';
let P = path.resolve(process.argv[2] || 'index.html'); if (fs.statSync(P).isDirectory()) P = path.join(P, 'index.html'); const html = fs.readFileSync(P, 'utf8');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const block = id => { const i = html.indexOf('<script id="' + id + '">'); return html.slice(html.indexOf('>', i) + 1, html.indexOf('</script>', i)); }, CODE = new vm.Script(block('gc-patch-job3'));
const J = JSON.stringify, C = x => JSON.parse(J(x)); let NOW = Date.parse('2026-12-25T04:00:00Z'); const iso = () => new Date(NOW += 1000).toISOString();
class D2 extends Date { constructor(...a){ a.length ? super(...a) : super(NOW); } static now(){ return NOW; } }
/* a page: its screen (the CRM's own list), its store and the office's list */
function world(first){
  const w = { localStorage: { getItem: () => null }, indexedDB: { open: () => ({}) }, IDBObjectStore: function(){} }; w.IDBObjectStore.prototype.put = function(){}; const tap = []; w.addEventListener = (n, f) => tap.push(f);
  CODE.runInContext(vm.createContext({ window: w, console, JSON, Date: D2, Object, Array, String, Math, isNaN })); const p = w._gcJob3, W = { db: C(first), screen: C(first) }; p.seen(C(first)); p.disk(C(first)); W.screen = p.fresh(W.screen, W.screen);
  W.store = () => { NOW += 50; p.seen(C(W.db)); p.disk(C(W.db)); };                      /* the page read the office's list */
  W.show = () => { NOW += 50; W.screen = p.fresh(W.screen, C(W.db)); };                    /* ... and the screen has it */
  W.he = f => { NOW += 50; p._touch(); const n = C(W.screen); f(n[0]); n[0].updatedAt = n[0].savedAt = iso(); W.screen = p.fresh(W.screen, n); W.send(); };
  W.send = between => { const b = { key: 'projects', value: C(W.screen) }, cl = C(W.db), m = p.wire([b], cl, 'projects', NOW); p.settle([b], cl, 'projects'); W.db = C(b.value); p.sent([b], 'projects', m); };
  W.co = f => { const n = C(W.db); f(n[0]); n[0].updatedAt = n[0].savedAt = iso(); W.db = n; }; W.ids = () => W.db[0].punch.map(x => x.id).sort().join(); W.it = id => W.db[0].punch.find(x => x.id === id) || {}; return W;
}
const I = (id, x) => Object.assign({ id, text: 'item ' + id, done: false }, x || {}), S = () => [{ id: 'A', name: 'Sample Kitchen', status: 'active', gate: '1111', notes: 'n0', updatedAt: iso(), punch: [I('p1'), I('p2')], crew: { a: 'Sam' } }];
const add = id => j => { j.punch.push(I(id)); }, off = id => j => { j.punch = j.punch.filter(x => x.id !== id); }, tick = (id, v) => j => { j.punch = j.punch.map(x => x.id === id ? Object.assign({}, x, { done: v !== false }) : x); };
{ const W = world(S()); W.co(add('co')); W.he(add('me')); ok(W.ids() === 'co,me,p1,p2', 'both add one in the same moment', W.ids()); W.store(); W.he(off('me')); ok(W.ids() === 'co,p1,p2', 'his store has the coworker\'s, his screen not yet, he takes his own off: the coworker\'s stays', W.ids());
  W.he(add('me2')); ok(W.ids() === 'co,me2,p1,p2', 'and it stays with his next save, still not on his screen', W.ids()); W.show(); W.he(off('co')); ok(W.ids() === 'me2,p1,p2', 'it is on his screen now and he takes it off: it is off', W.ids()); W.show(); W.he(off('p1')); ok(W.ids() === 'me2,p2', 'an old item taken off: off', W.ids()); }
{ const W = world(S()); W.co(tick('p2')); W.store(); W.he(tick('p1')); ok(W.it('p1').done && W.it('p2').done, 'a coworker\'s tick not on his screen yet, he ticks another one: both', W.db[0].punch); W.show(); W.he(tick('p2', false)); ok(W.it('p1').done && !W.it('p2').done, 'on his screen now, he takes it back: off', W.db[0].punch); }
{ const W = world(S()); W.co(j => { j.gate = '2222'; j.crew.b = 'Lee'; }); W.store(); W.he(j => { j.notes = 'mine'; }); ok(W.db[0].gate === '2222' && W.db[0].crew.b === 'Lee' && W.db[0].notes === 'mine', 'a coworker\'s new gate code not on his screen yet, he writes a note: both', W.db[0]); W.show(); W.he(j => { j.gate = '1111'; }); ok(W.db[0].gate === '1111', 'on his screen now, he puts the old code back: his', W.db[0].gate); }
{ const W = world(S()); W.co(j => { j.gate = '2222'; }); W.store(); W.he(j => { j.gate = '3333'; }); ok(W.db[0].gate === '3333', 'he changes the same code himself: his (the later save)', W.db[0].gate); W.he(j => { j.gate = '1111'; }); ok(W.db[0].gate === '1111', 'and his next one too, also when it is the first code again', W.db[0].gate); }
{ const W = world(S()); W.co(add('c1')); W.store(); W.co(add('c2')); W.store(); W.he(add('me')); ok(W.ids() === 'c1,c2,me,p1,p2', 'two new ones one after the other, none on his screen: both stay', W.ids()); }
{ const W = world(S()); W.co(off('p1')); W.store(); W.he(add('me')); ok(W.ids() === 'me,p2', 'one a coworker took off does not come back from his screen', W.ids()); }
/* two people at random, each item has its own name: what is there at the end is exactly what nobody took off */
{ let seed = 7; const rnd = n => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) % n; }; let wrong = [], runs = 400, saves = 0;
  for (let r = 0; r < runs && wrong.length < 3; r++) { const W = world(S()), gone = {}, tk = {}, all = { p1: 0, p2: 0 }, log = []; let n = 0;
    for (let i = 0; i < 14; i++) { const k = rnd(8), who = rnd(2) ? 'he' : 'co', L = (who === 'he' ? W.screen : W.db)[0].punch; saves++;
      if (k < 2) { W.store(); log.push('store'); } else if (k < 3) { W.store(); W.show(); log.push('show'); } else if (k < 6 || !L.length) { const id = 'i' + n++; all[id] = 0; W[who](add(id)); log.push(who + '+' + id); } else if (k < 7) { const id = L[rnd(L.length)].id; gone[id] = 1; W[who](off(id)); log.push(who + '-' + id); } else { const id = L[rnd(L.length)].id; tk[id] = 1; if (!gone[id]) all[id] = 1; W[who](tick(id)); log.push(who + '*' + id); } }
    const want = Object.keys(all).filter(x => !gone[x]).sort().join(), have = W.db[0].punch.filter(x => !gone[x.id]).map(x => x.id).sort().join(), back = W.db[0].punch.filter(x => gone[x.id] && !tk[x.id]).map(x => x.id), lost = Object.keys(all).filter(x => all[x] && !gone[x] && !W.it(x).done);
    if (want !== have || back.length || lost.length) wrong.push({ want, have, back, lost, log: log.join(' ') }); }
  ok(!wrong.length, runs + ' random days of two people (' + saves + ' steps): nothing lost, nothing back (but one that somebody ticked while the other took it off), every tick there', wrong); }
console.log('NOTSHOWN_fn ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
