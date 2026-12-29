// test_TRAINROLE_fn.mjs <repo> — 🎓 Training: which courses a position gets, and that the page names the person's own position. The page's own lines, no browser.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const H = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'index.html'), 'utf8'); let n = 0, bad = 0;
const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  → ' + String(i).slice(0, 200))); };
const a = H.indexOf("var ROLES = [['admin', 'Admin'], ['office', 'Office']"), code = H.slice(a, H.indexOf('/* ── the content ── */', a)), b = H.indexOf('function roleLabel(k){', a);
let me = {}; const w = { low: v => String(v || '').trim().toLowerCase(), s: v => String(v == null ? '' : v).trim(), me: () => me, myEmail: () => 'me@example.test', isAdmin: () => false, _gcRoleOf: u => u.role }; w.W = w; vm.createContext(w); vm.runInContext(code + H.slice(b, H.indexOf('\n', b)), w);
for (const [r, k] of [['Field Technician', 'super'], ['Crew Lead', 'super'], ['General Laborer', 'super'], ['Field Supervisor', 'super'], ['Superintendent', 'super'], ['Bookkeeper', 'office'], ['Accounting', 'office'], ['Receptionist', 'office'],
  ['Mitigation Technician', 'insurance'], ['Environmental Technician', 'enviro'], ['Insurance PM', 'insurance'], ['Assistant Project Manager', 'apm'], ['Project Manager', 'pm'], ['Senior Project Manager', 'pm'], ['Office Manager', 'office'], ['Admin', 'admin'], ['Estimator', 'estimator'], ['Marketing Manager', 'marketing']]) {
  me = { role: r, email: 'me@example.test' }; ok(r + ' gets the ' + k + ' training', w.roleOf() === k, w.roleOf()); }
me = { role: 'Field Technician' }; const hd = H.match(/Required for you \(' \+ esc\((\w+)\(rk\)\)/); ok('the head line names the own position', hd && typeof w[hd[1]] === 'function' && w[hd[1]](w.roleOf()) === 'Field Technician', hd && w[hd[1]] && w[hd[1]](w.roleOf()));
console.log('TRAINROLE: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
