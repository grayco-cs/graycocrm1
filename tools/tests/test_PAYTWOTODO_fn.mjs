/* PAYTWOTODO (server): the payroll reminders go to Owner 2 only; no Owner 2 → every admin, as before; other admin cards to both. Made-up people. node tools/tests/test_PAYTWOTODO_fn.mjs [root] */
import { createRequire } from 'module'; import path from 'path';
const root = path.resolve(process.argv[2] || '.'), require = createRequire(path.join(root, 'tools/tests/x.cjs')), F = require('./sec28_world.cjs'), out = console.log; console.log = console.warn = () => {};
let n = 0, bad = 0; const ok = (c, m, x) => { n++; if (!c) { bad++; out('  FAIL ' + m + ' ' + JSON.stringify(x === undefined ? '' : x).slice(0, 400)); } }, D = '@grayco-cs.com', at = new Date().toISOString();
const card = (id, kind) => ({ id, kind, title: kind, status: 'waiting', step: 'admin', steps: ['admin'], createdAt: at, adminSince: at });
const run = async two => { const us = [['one', 'Owner 1'], ['two', two ? 'Owner 2' : '']].map(([k, title], i) => ({ id: 'u' + i, name: 'Made ' + k, email: k + D, role: 'Admin', title, active: true, createdAt: '2026-01-0' + (i + 1) }));
  F.T.gc_staff = us.map(u => ({ email: u.email, name: u.name, role: 'admin', active: true })); F.T.gc_kv = []; F.kv('users', us); F.kv('projects', []); F.kv('gc_approval_queue', [card('w', 'pay_week'), card('d', 'pay_draft'), card('p', 'price_change')]); F.kv('payrollRuns', [{ id: 'R1', status: 'pending', payDate: '2026-12-31', lines: [{}], createdAt: at }]);
  const r = await require('../../netlify/functions/_lib/auto-digest.js').collect(Date.now()), box = r.box || r; return k => (box[k + D] || []).map(x => x.key).sort().join(); };
let b = await run(true); ok(b('two') === 'ap2:d,ap2:p,ap2:w,pay:R1', 'Owner 2 gets payroll', b('two')); ok(b('one') === 'ap2:p', 'Owner 1 gets no payroll, only the other card', b('one'));
b = await run(false); ok(b('one') === b('two') && /pay:R1/.test(b('one')), 'nobody holds Owner 2: every admin, as before', [b('one'), b('two')]);
out(n - bad + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
