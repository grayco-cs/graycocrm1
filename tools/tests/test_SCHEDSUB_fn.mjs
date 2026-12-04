// SCHEDSUB (owner 12/4: "when a sub is scheduled on a job that goes to his sub portal")
// A live, posted schedule row naming the sub puts that job in their portal; tentative / deleted / other subs / Removed-from-job do not.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const root = process.argv[2] || '.';
const m = require(require('path').resolve(root, 'netlify/functions/portal-access.js'))._subjobs;
let pass = 0, fail = 0; const ok = (c, t) => { if (c) { pass++; console.log('  ✓ ' + t); } else { fail++; console.log('  ✗ FAIL ' + t); } };
const sub = { id: 'S1', name: 'Acme Roofing LLC', email: 'a@acme.test' };
const data = { schedule: [
  { id: 'a', pid: 'P1', date: '2026-12-10', subId: 'S1' },
  { id: 'b', pid: 'P2', date: '2026-12-11', vendor: 'Acme Roofing LLC' },
  { id: 'c', pid: 'P3', date: '2026-12-11', subId: 'S1', tentative: true },
  { id: 'd', pid: 'P4', date: '2026-12-11', subId: 'S1', deleted: true },
  { id: 'e', pid: 'P5', date: '2026-12-11', subId: 'S9' },
  { id: 'f', pid: 'P6', date: '2026-12-12', subId: 'S1' },
  { id: 'g', pid: 'P7', date: '2026-12-12', subId: 'S1', scope: 'personal' } ] };
const P = m.schedSubPids(data, sub);
ok([...P].sort().join() === 'P1,P2,P6', 'scheduled by sub id or by the sub\'s name → those jobs');
ok(m.schedOnJob({ id: 'P1', subs: [] }, sub, P), 'a job the sub is only scheduled on shows in their portal');
ok(!m.schedOnJob({ id: 'P3' }, sub, P), 'a tentative (not posted) schedule row does not');
ok(!m.schedOnJob({ id: 'P4' }, sub, P), 'a deleted schedule row does not');
ok(!m.schedOnJob({ id: 'P5' }, sub, P), 'another sub\'s schedule row does not');
ok(!m.schedOnJob({ id: 'P6', subs: [{ subId: 'S1', status: 'Removed' }] }, sub, P), 'a sub Removed from the job does not see it even if a schedule row remains');
ok(!m.schedOnJob({ id: 'P7' }, sub, P), 'a 🔒 personal row does not');
console.log(fail ? `FAILED ${pass} passed, ${fail} failed` : `SCHEDSUB_fn ${pass}/${pass}`);
process.exit(fail ? 1 : 0);
