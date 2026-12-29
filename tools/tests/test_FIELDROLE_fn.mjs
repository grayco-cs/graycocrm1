/* test_FIELDROLE_fn.mjs <repo> — which phone app a role opens (patch FIELDROLE): the real rk() of the page, every role ⚙ Admin → 👤 Employees and the positions list offer. */
import fs from 'fs'; import path from 'path';
const R = path.resolve(process.argv[2] || '.'), H = fs.readFileSync(path.join(R, 'index.html'), 'utf8'), i = H.indexOf("function rk(){\n  var r = role();"), src = H.slice(i, H.indexOf('\nfunction isSuper()', i));
let bad = 0; const ok = (c, t) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t); };
ok(i > 0 && src.length < 4000, 'the role list is found');
const app = r => new Function('role', 'holderIs', 'meU', 's', 'isAdmin', src + ';return rk();')(() => r, () => false, () => ({}), v => String(v == null ? '' : v).trim(), () => false);
for (const [r, w] of [['Field Supervisor', 'super'], ['Field Technician', 'super'], ['Superintendent', 'super'], ['Crew Lead', 'super'], ['Foreman', 'super'], ['Laborer', 'super'], ['Helper', 'super'],
  ['Project Manager', 'pm'], ['Assistant PM', 'pm'], ['Estimator', 'est'], ['Insurance', 'ins'], ['Mitigation', 'mit'], ['Mitigation Technician', 'mit'], ['Environmental Technician', 'env'], ['Office Manager', 'office'], ['Marketing Manager', 'mkt'], ['Admin', 'admin']]) { const g = app(r); ok(g === w, r + ' opens the ' + w + ' app' + (g === w ? '' : ' — got ' + g)); }
console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);
