// test_PAYTWOTODO.mjs <build> — owner 12/29: "nick also gets payroll todos not wesley owner 2 gets them": by the role Owner 2. Made-up data.
import path from 'path'; import { pathToFileURL } from 'url';
const H = await import(pathToFileURL(process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), { computer, signIn, sleep, cset, resetCloud, ACCOUNTS, waitFor } = H;
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 400))); };
const id = i => Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === i), ONE = id('u-wesley'), TWO = id('u-nick'), today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), at = new Date().toISOString();
resetCloud(); cset('users', [{ id: 'u1', name: 'Owner One', email: ONE, role: 'Admin', title: 'Owner 1', active: true }, { id: 'u2', name: 'Owner Two', email: TWO, role: 'Admin', title: 'Owner 2', active: true }]);
const T = (i, label, o) => Object.assign({ id: i, label, done: false, due: today, addedAt: at, updatedAt: at, prio: 'high' }, o);
cset('gc_office_tasks', JSON.stringify([T('autopay_missing_2026-12-31', '💵 Payroll for Thursday 2026-12-31 is not drafted yet', { by: 'CRM' }), T('mk1', 'Call the made-up plumber', {}), T('mk2', 'Check the payroll sheet with me', { assignees: [ONE], assignee: 'Owner One', personal: true })]));
const see = async (who, mail) => { const A = await computer('pt' + who, { build: path.resolve(process.argv[2] || '.'), viewport: { width: 1440, height: 900 } }); ok(await signIn(A, mail, 40000), who + ': signed in');
  await waitFor(A, () => !!(window._gcTD2 && window._gcTD2.state && window._crm && !document.getElementById('gc-boot-cover')), null, 60000); await sleep(3500);
  const r = await A.ev(() => { const s = window._gcTD2.state(); return { two: window._gcRoleHolders.email('owner2'), t: s.items.map(x => x.title) }; }); await A.close(); return r; };
const [a, b] = await Promise.all([see('Owner 1', ONE), see('Owner 2', TWO)]), has = (r, w) => r.t.some(x => x.indexOf(w) >= 0);
ok(a.two === TWO.toLowerCase(), 'Owner 2 is known', a.two); ok(!has(a, 'is not drafted yet'), 'Owner 1: no payroll line', a.t); ok(has(b, 'is not drafted yet'), 'Owner 2: the payroll line is there', b.t);
ok(has(a, 'Check the payroll sheet with me'), 'a line given to Owner 1 by hand stays', a.t); ok(has(a, 'made-up plumber') === has(b, 'made-up plumber'), 'other lines are the same for both', [a.t, b.t]);
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
