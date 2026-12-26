// test_WHOPAID_fn.mjs index.html — a payment says the real person's name, not the built-in "Office", whichever of the two is first in the staff list. Made-up people only.
import fs from 'fs';
const H = fs.readFileSync(process.argv[2] || 'index.html', 'utf8'), i = H.indexOf('/*__GC_PAIDCHECKS_WHO__*/by:'), src = H.slice(i + '/*__GC_PAIDCHECKS_WHO__*/by:'.length, H.indexOf("return 'staff';}})()", i) + "return 'staff';}})()".length);
let bad = 0; const ok = (c, m, x) => { console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x))); if (!c) bad++; };
const who = (users, me) => new Function('window', 'localStorage', 'return ' + src)({ __GC_AUTH__: { email: () => me }, _crm: { users } }, { getItem: () => null });
const O = 'desk@example.test', built = { id: 'U5', name: 'Office', email: O }, real = { id: 'u-office', name: 'Dana Desk', email: O };
ok(who([real, built], O) === 'Dana Desk', 'the real person first', who([real, built], O)); ok(who([built, real], O) === 'Dana Desk', 'the built-in Office first: still the real name', who([built, real], O));
ok(who([built], O) === 'Office', 'only the built-in one: "Office"', who([built], O)); ok(who([], O) === O, 'nobody loaded yet: the e-mail', who([], O));
console.log('WHOPAID ' + (4 - bad) + '/4'); process.exit(bad ? 1 : 0);
