/* After ↩ Undo of a signed contract, the job guide and "Finish job setup" ask one helper: is the contract signed? What was signed before the Undo must
   not count (it did, whenever the signed file or estimate was on that computer); a new signature does. node tools/tests/test_SIGNUNDO_fn.mjs [build] */
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const R = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')), H = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const a = H.indexOf('/* ══ B. required / suggested — the one helper ══ */'), z = H.indexOf('\n', H.indexOf('W._gcSetupReq = { isRequired', a)); let bad = 0;
const ok = (m, c, i) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(i))); };
const W = {}; new Function('W', 's', 'low', 'arr', 'esc', H.slice(a, z))(W, v => v == null ? '' : String(v).trim(), v => String(v == null ? '' : v).trim().toLowerCase(), v => Array.isArray(v) ? v : [], v => v);
const T = h => '2026-12-10T' + h + ':00:00.000Z', U = { contractSignUndoneAt: T('12'), contractSignUndone: { at: T('12') } };
const ask = (p, est, docs) => { W._crm = { estimates: est || [], projectDocs: docs || [] }; return W._gcSetupReq.contractSigned(Object.assign({ id: 'J1' }, p)); };
const est = o => [Object.assign({ id: 'E1', pid: 'J1', name: 'Proposal', status: 'Signed' }, o)], doc = o => [Object.assign({ id: 'D1', pid: 'J1', name: 'Signed proposal.pdf' }, o)];
for (const [n, E, D] of [['signed estimate', o => est(o), () => []], ['signed file', () => [], o => doc(o)]]) {
  let r = ask({}, E({ signedAt: T('10') }), D({ signedAt: T('10') })); ok(n + ': counts, as before', r.signed, r);
  r = ask(U, E({ signedAt: T('10') }), D({ signedAt: T('10'), uploadedAt: T('13') })); ok(n + ' from before the Undo: does not count', !r.signed, r);
  r = ask(U, E({ signedAt: T('14') }), D({ signedAt: T('14') })); ok(n + ' from after the Undo: counts', r.signed, r); }
let r = ask({}, est({}), []); ok('no Undo, a signed estimate without a date: counts, as before', r.signed, r);
r = ask(U, est({}), []); ok('Undo, no date: does not count', !r.signed, r);
r = ask(U, [], doc({ uploadedAt: T('14') })); ok('a signed file put on the job after the Undo: counts', r.signed, r);
console.log(bad ? 'SIGNUNDO ' + bad + ' broken' : 'SIGNUNDO all work'); process.exit(bad ? 1 : 0);
