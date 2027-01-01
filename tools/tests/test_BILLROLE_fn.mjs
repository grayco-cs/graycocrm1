// BILLROLE — a contract is read on a job by a PM or the office; the "billing terms" suggestion was refused (403), because the sign-in list
// calls everybody but admins "staff" and the position is on the people list. Made-up people only.   node tools/tests/test_BILLROLE_fn.mjs <repo>
import path from 'path'; import { createRequire } from 'module';
const ROOT = path.resolve(process.argv[2] || '.'); process.env.SEC_ROOT = ROOT; const require = createRequire(import.meta.url);
const W = require(path.join(ROOT, 'tools/tests/sec28_world.cjs')); W.people();
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + ' ' + (x || '')); } };
const users = W.T.gc_kv.find(r => r.key === 'users').value;
[['pm', 'Project Manager'], ['office', 'Office'], ['apm', 'Assistant Project Manager'], ['super', 'Superintendent'], ['est', 'Estimator'], ['mkt', 'Marketing Manager'], ['oldpm', 'Project Manager']].forEach(([k, role]) => {
  const email = k + '@example.test'; W.login('T_' + k, email);
  W.T.gc_staff.push({ email, name: 'Made Up ' + k, role: 'staff', active: k !== 'oldpm', ...(k === 'mkt' ? { profile: 'marketing' } : {}) });
  users.push({ id: 'u_' + k, email, name: 'Made Up ' + k, role, active: k !== 'oldpm' });
});
W.kv('projects', [{ id: 'J1', name: 'Made Up Job', status: 'active', contractAmount: 1000 }]);
const fn = W.fn('billmethods').handler, TEXT = 'Payment terms: retainage of 10% shall be withheld from each progress payment. Applications for payment are due by the 25th of each month. Payment due net 30.';
const go = async (tok, b) => { const r = await fn(W.ev(b, tok)); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { c: r.statusCode, j }; };
const sug = { action: 'suggest', projectId: 'J1', text: TEXT, file: 'contract.pdf', docId: 'd1', found: [{ k: 'retainage', label: 'Retainage', value: '10%' }] };
for (const k of ['pm', 'office', 'apm']) {
  let r = await go('T_' + k, { action: 'detect', text: TEXT }); ok(r.c === 200 && r.j.ok && r.j.found.length > 0, k + ': the contract words are read', r.c + ' ' + r.j.error);
  r = await go('T_' + k, sug); ok(r.c === 200 && r.j.ok, k + ': the suggestion goes to Approvals', r.c + ' ' + JSON.stringify(r.j).slice(0, 160));
}
let r = await go('T_ADMIN', sug); ok(r.c === 200, 'admin: as before', r.c);
for (const k of ['T_FIELD', 'T_super', 'T_est', 'T_mkt']) for (const b of [sug, { action: 'detect', text: TEXT }]) { r = await go(k, b); ok(r.c === 403, k + ' ' + b.action + ': still refused', r.c); }
for (const k of ['T_oldpm', 'T_FIRED', 'T_CUST', undefined]) { r = await go(k, sug); ok(r.c === 401 || r.c === 403, (k || 'nobody') + ': still refused', r.c); }
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
