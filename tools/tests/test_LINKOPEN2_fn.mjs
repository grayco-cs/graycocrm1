// test_LINKOPEN2_fn.mjs <repo> [index.html] — the CRM is open on the phone, on a full page (Subs), so its Home is not on the screen; a notification is tapped. The screen it names opens at once,
// not after a quarter of a minute. When the app has only just been started, Home still comes first. The page's own script, no browser.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const H = fs.readFileSync(process.argv[3] || path.join(path.resolve(process.argv[2] || '.'), 'index.html'), 'utf8'), a = H.indexOf('<script id="gc-patch-linkopen">'), code = H.slice(H.indexOf('>', a) + 1, H.indexOf('</script>', a));
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c ? '' : ' ' + JSON.stringify(i))); };
function world(age, home){ let clock = 1e12; const w = { opened: [], q: [], h: {}, location: { hash: '', search: '', pathname: '/' }, history: { state: null, replaceState() { w.location.hash = ''; } }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, console,
    __GC_AUTH__: { email: () => 'pat@example.test', isAdmin: () => false }, _gcMeNow: { id: 'u' }, _crm: { users: [{}] }, _setView: v => w.opened.push([v, clock - 1e12]), _gcViewAllowed: () => true, _gcFieldSimple: { todos: () => w.opened.push(['todo', clock - 1e12]) }, _gcPmField: { open: () => w.opened.push(['sched', clock - 1e12]) }, _gcOpenPmApprovals: () => w.opened.push(['approvals', clock - 1e12]),
    performance: { now: () => age + clock - 1e12 }, addEventListener: (k, f) => { w.h[k] = f; }, setTimeout: (f, ms) => { w.q.push([clock + ms, f]); return 1; },
    document: { documentElement: { classList: { contains: c => c === '_fieldmode' } }, getElementById: () => null, querySelector: q => home.on && /_gcJobPick/.test(q) ? { remove() { home.on = false; } } : null } };
  w.window = w; w.Date = { now: () => clock }; vm.createContext(w); vm.runInContext(code, w);
  w.tap = (l, ms) => { const t = clock; w.location.hash = l; w.h.hashchange(); while (w.q.length) { w.q.sort((x, y) => x[0] - y[0]); if (w.q[0][0] > t + ms) break; const [at, f] = w.q.shift(); clock = Math.max(clock, at); f(); } return w.opened.splice(0).map(x => [x[0], x[1] - (t - 1e12)]); }; return w; }
for (const [l, v] of [['#todo', 'todo'], ['#schedule', 'sched'], ['#approvals', 'approvals']]) { const r = world(600000, { on: false }).tap(l, 60000); ok('open for ten minutes, on the Subs page: ' + l + ' opens in under 2 seconds', r.length === 1 && r[0][0] === v && r[0][1] < 2000, r); }
{ const r = world(3000, { on: false }).tap('#todo', 5000); ok('just started, Home not there yet: it waits for Home', !r.length, r); }
{ const r = world(3000, { on: true }).tap('#todo', 5000); ok('just started, Home is there: at once', r.length === 1 && r[0][1] < 2000, r); }
console.log(`LINKOPEN2_fn: ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
