/* patch SWAPBACK: On hold -> Active within seconds stays Active. usage: node test_SWAPBACK_fn.mjs <repo folder> */
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const t = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8');
const a = t.indexOf('var _gcsvBase = {}'), b = t.indexOf('/* SAVES: this computer has what the cloud lacks', a), src = t.slice(a, b);
let ok = 0, bad = 0; const is = (n, c) => { c ? ok++ : bad++; console.log((c ? 'ok   ' : 'FAIL ') + n); };
const page = () => { const w = {}; const c = vm.createContext({ window: w, console }); vm.runInContext(src, c); return { see: (l) => w._gcsvSeeCloud('schedule', l), sent: (l) => w._gcsvSent && w._gcsvSent('schedule', l), last: (c, m) => { w._gcUnionMerge = (k, a, b) => w._gcsv3way('schedule', a, b) || (String(b.updatedAt) >= String(a.updatedAt) ? b : a); return (w._gcMineLast || w._gcUnionMerge)('schedule', c, m); }, join: (x, y) => w._gcsv3way('schedule', x, y) || (String(y.updatedAt) >= String(x.updatedAt) ? Object.assign({}, x, y) : x) }; };
const T = n => '2026-12-28T01:' + String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0') + '.000Z';
const on = (n, x) => Object.assign({ id: 'v1', tentative: false, heldByStatus: '', note: '', updatedAt: T(n) }, x), held = (n, x) => on(n, Object.assign({ tentative: true, heldByStatus: 'On hold' }, x));
{ const p = page(); p.see([on(0)]); p.sent([held(47)]); const m = p.join(on(60), held(47)); is('hold then Active within seconds: the visit is on', m.tentative === false && m.heldByStatus === ''); is('…with the later time', m.updatedAt === T(60));
  p.see([on(0)]); const m2 = p.join(on(60), held(47)); is('…and also when the pull reads the older copy', m2.tentative === false); }
{ const p = page(); p.see([held(0)]); p.sent([on(20)]); is('Active then hold within seconds: the visit is held', p.join(held(30), on(20)).tentative === true); }
{ const p = page(); p.see([on(0)]); is('somebody else puts it on hold: still held here', p.join(on(0), held(40)).tentative === true); }
{ const p = page(); p.see([on(0)]); const m = p.join(on(50, { note: 'gate code' }), held(40)); is('somebody else holds it while I type a note: both stay', m.tentative === true && m.note === 'gate code'); }
{ const p = page(); p.see([on(0)]); p.sent([held(10)]); p.sent([on(20)]); p.see([on(20)]); const m = p.join(on(60, { note: 'n' }), held(50)); is('my own old hold is forgotten after a pull: a later hold by somebody else counts', m.tentative === true && m.note === 'n'); }
{ const p = page(); p.see([on(0)]); p.sent([held(47)]); is('the uploads that hand the office copy over first: the visit is on too', p.last(held(47), on(60)).tentative === false);
  const q = page(); q.see([on(0)]); q.sent([held(10)]); is('…and a hold of mine that is not in the office yet is not lost there', q.last(on(20, { note: 'x' }), held(10)).tentative === true); }
/* two devices, one record, random order: the last change of a field is what the cloud ends with */
{ let wrong = 0, seed = 7; const R = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let run = 0; run < 3000; run++) { let now = 0, cloud = on(0); const dev = [page(), page()], loc = [on(0), on(0)], last = { tentative: false, note: '' }, age = { tentative: 0, note: 0 }, pend = [0, 0];
    dev.forEach(d => d.see([cloud]));
    for (let i = 0; i < 12; i++) { now += 3; const d = R(2), k = d ? 'note' : 'tentative';   /* each device its own field: nothing may be lost */
      const act = R(3);
      if (act < 2) { const v = k === 'note' ? ['', 'a', 'b'][R(3)] : !loc[d].tentative; loc[d] = Object.assign({}, loc[d], { [k]: v, updatedAt: T(now) }); last[k] = v; if (R(3)) { dev[d].sent([loc[d]]); cloud = JSON.parse(JSON.stringify(R(2) ? dev[d].join(loc[d], cloud) : dev[d].last(cloud, loc[d]))); } }
      else { const c = JSON.parse(JSON.stringify(cloud)); loc[d] = dev[d].join(loc[d], c); dev[d].see([c]); } }
    for (const d of [0, 1]) { dev[d].sent([loc[d]]); cloud = JSON.parse(JSON.stringify(dev[d].join(loc[d], cloud))); }
    if (cloud.tentative !== last.tentative || cloud.note !== last.note) wrong++; }
  is('3,000 random orders on two devices: wrong ' + wrong, wrong === 0); }
console.log(ok + ' ok, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
