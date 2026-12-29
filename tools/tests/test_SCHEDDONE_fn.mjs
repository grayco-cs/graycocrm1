// test_SCHEDDONE_fn.mjs <repo> [index.html] — Schedule › "✅ Complete …" pressed as the page's own code runs it, by somebody who sees money and by somebody who does not.
import fs from 'fs'; import vm from 'vm';
const src = fs.readFileSync(process.argv[3] || process.argv[2] + '/index.html', 'utf8'); let ok = 0, bad = 0; const t = (c, m, x) => { c ? ok++ : bad++; console.log((c ? '  ok ' : '  FAIL ') + m + (c ? '' : ' ' + JSON.stringify(x))); };
const line = src.split('\n').find(l => l.includes('Complete & Invoice"')), z = line.indexOf('✅ Complete & Invoice"})') + '✅ Complete & Invoice"})'.length, a = line.lastIndexOf('e.jsx("button",{"data-pgk":"1"', z), code = line.slice(a, z);
function press(no, entry) { const L = { inv: [], sched: [Object.assign({ id: 'S1', pid: 'P1', title: 'Drywall hang' }, entry)], say: [], box: 0 };
  const w = { _gcSeesMoney: { no: () => no, yes: () => !no }, _gcSetProjectPct() {} }, H = L.sched[0];
  const c = { window: w, e: { jsx: (k, p) => p }, ot: {}, H, la: L.sched, se: x => L.say.push(x), _: () => 0, Wt: [{ id: 'P1', name: 'Demo Kitchen', pct: 40, subs: [{ name: 'Ace Demo', bidAmt: 5000 }] }], rn: f => { L.sched = f(L.sched); }, Oa: f => { L.inv = f(L.inv); }, $t: () => 'INV1', Lt: () => '2026-12-28', prompt: () => { L.box++; return null; }, setTimeout: f => f(), u: {} };
  vm.createContext(c); const b = vm.runInContext('(' + code + ')', c); L.label = b.children; b.onClick(); return L; }
const S = { vendor: 'Ace Demo' };
let r = press(true, S); t(r.label === '✅ Mark complete', 'superintendent: the button says what it does', r.label); t(r.sched[0].completed === true, 'the entry is complete', r.sched); t(!r.inv.length, 'no bill with the sub\'s bid is booked', r.inv); t(!r.say.some(x => /bill|invoice/i.test(x)), 'nothing about bills in the answer', r.say);
r = press(true, {}); t(r.sched[0].completed === true && !r.box, 'own crew: no browser box about draw invoices', r.box);
r = press(false, S); t(r.label === '✅ Complete & Invoice' && r.inv.length === 1 && r.inv[0].amt === 5000, 'PM and office: as before', r); r = press(false, {}); t(r.box === 1, 'PM, own crew: asked for the percent as before', r.box);
console.log(ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
