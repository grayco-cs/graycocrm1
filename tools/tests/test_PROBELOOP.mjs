// tools/tests/test_PROBELOOP.mjs — patch PROBELOOP (owner: "Frozen in this page", "it's froze"): the lead page locked up after a save made before the
// customer list was in. Asking the CRM for the list redraws it, the redraw saves the lists again, which asked again … without a pause.
//   node tools/tests/test_PROBELOOP.mjs <dir with index.html>
import fs from 'fs'; import vm from 'vm';
const B = process.argv[2] || '.', t = fs.readFileSync(B + '/index.html', 'utf8'); let bad = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!c) bad++; };
const a = t.lastIndexOf('<script', t.indexOf('/* CUSTALL-CORE-END */')), s = t.slice(t.indexOf('>', a) + 1, t.indexOf('</script>', a));
const now = new Date().toISOString(), lead = { id: 'L1', name: 'Nina New', phone: '901-555-0142', address: '7 Test Rd, Memphis TN', createdAt: now, savedAt: now };
let list = [], asks = 0; const el = () => ({ style: {}, setAttribute() {}, appendChild() {}, remove() {}, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} });
const W = { console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, Promise, Date, JSON, Math, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, addEventListener() {}, fetch: async () => ({ ok: false, json: async () => ({}) }),
  document: Object.assign(el(), { createElement: el, body: el(), head: el(), documentElement: el(), getElementById: () => null, readyState: 'complete' }), _crm: { currentUser: { role: 'Admin', name: 'Test Owner' }, leads: [lead], projects: [] } };
W.window = W; W.self = W; W.globalThis = W;
W.__gcSetCustomersNow = W._setCustomers = fn => { asks++; if (asks > 5000) return; list = fn(list); W._gcCustAllSaw('leads', W._crm.leads.map(x => ({ ...x }))); if (list.length) W._gcCustAllSaw('customers', list); };   // what the CRM does: redraw → its save step
vm.createContext(W); vm.runInContext(s, W);
const wait = ms => new Promise(r => setTimeout(r, ms));
W._gcCustAllSaw('leads', [lead]); await wait(300);
ok(asks >= 1 && asks <= 3, 'a lead saved before the customer list is in: the CRM is asked once, not in a circle', asks);
await wait(2500); ok(asks >= 2 && asks <= 5, 'it asks again a little later by itself', asks);
list = [{ id: 'CU1', name: 'Olive Old', phone: '901-555-0100', savedAt: now }]; W.__gcCloudSeen = { customers: { n: 1, ids: ['CU1'] } }; await wait(2600);
ok(list.some(c => /Nina/.test(c.name)) && list.some(c => c.id === 'CU1'), 'once the list is in, the new lead\'s person is on it (nobody lost)', { list, st: W._gcCustAllState() });
const n = asks; await wait(1500); ok(asks - n <= 1 && list.length === 2, 'and then it is quiet, no doubles', [asks - n, list.length]);
console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
