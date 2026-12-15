// test_PAPERLOST.mjs <dir with index.html> — patch PAPERLOST (owner 12/14: lost jobs were "suggested" in Needs you · 📑 papers to send).
// node only: the PAPERS block's live() run in a sandbox with made-up jobs and leads.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const dir = process.argv[2] || '.';
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); } };
const t = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const a = t.indexOf('var LOSTW = '), b = t.indexOf('\n', t.indexOf('function live(p){', a));
ok(a > 0 && b > a, 'patch PAPERLOST is in the PAPERS block');
const leads = [ { id: 'L1', stage: 'Lost' }, { id: 'L2', stage: 'Estimating', bidStatus: 'Lost', reopenedAt: '2026-12-14' }, { id: 'L6', stage: 'Bid Submitted', bidStatus: 'Lost' }, { id: 'L3', stage: 'Won' }, { id: 'L4', stage: '', bidStatus: 'No bid' }, { id: 'L5', stage: 'Bidding', notBidding: true } ];
const W = { _crm: { leads } };
const ctx = { W, s: v => v == null ? '' : String(v).trim(), arr: v => Array.isArray(v) ? v : [], GONE: /lost|cancel|dead|archiv/i, FINISHED: /complete|closed/i, older: () => false };
vm.createContext(ctx); vm.runInContext(t.slice(a, b) + '\nthis.live = live;', ctx);
const L = ctx.live;
ok(L({ id: 'P0', status: 'Active' }) === true, 'an active job with no lead → suggested');
ok(L({ id: 'P1', status: 'Estimating', leadId: 'L1' }) === false, 'its lead is Lost → not suggested');
ok(L({ id: 'P2', status: 'Bidding', fromLeadId: 'L2' }) === true, 'a lead ↺ reopened to Estimating (an old "Lost" bid mark left) → live again');
ok(L({ id: 'P3', status: 'Active', leadId: 'L3' }) === true, 'its lead is Won → suggested');
ok(L({ id: 'P4', status: 'Bidding', leadId: 'L4' }) === false, 'its lead is No bid (no stage) → not suggested');
ok(L({ id: 'P5', status: 'Bidding', leadId: 'L5' }) === false, 'not bidding (stage never moved) → not suggested');
ok(L({ id: 'P5b', status: 'Bidding', leadId: 'L6' }) === false, 'bid result Lost while the stage still says Bid Submitted → not suggested');
ok(L({ id: 'P6', status: 'Estimating', bidStatus: 'Lost' }) === false, 'the job itself marked Lost (bid status) → not suggested');
ok(L({ id: 'P7', status: 'Lead', lostAt: '2026-10-01' }) === false && L({ id: 'P8', status: 'Active', lostAt: '2026-10-01', signedAt: '2026-11-01' }) === true, 'lost-at without a later signing → not suggested; signed after → suggested');
ok(L({ id: 'P9', status: 'Lost' }) === false, 'a job whose status is Lost → not suggested (as before)');
ok(!/data-ep-fa="send" style="[^"]*background:#241968/.test(t), 'the 📤 Send button is not navy');
console.log('\n' + (fail ? 'FAIL' : 'PASS') + ' PAPERLOST ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
