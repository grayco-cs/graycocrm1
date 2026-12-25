// "Pick a PM" lists: an Assistant PM or superintendent never gets a PM's contract total written into the list (patch PMLISTAMT).
// Run: node tools/tests/test_PMLISTAMT_fn.mjs .
import fs from 'node:fs'; import path from 'node:path';
const t = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8'), f = (t.match(/^function loadLine\(w\)\{.*$/m) || [])[0]; if (!f) { console.log('FAIL loadLine not found'); process.exit(1); }
const line = (sees) => new Function('W', 'k0', f + '; return loadLine({ jobs: 1, leads: 0, contract: 49000, overdue: 2 });')(sees === null ? {} : { _gcSeesMoney: { yes: () => sees } }, (n) => '$' + n / 1000 + 'k');
let bad = 0; const ok = (n, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n); if (!c) bad++; };
ok('no money: jobs, leads and overdue stay, no amount', line(false) === '1 job · 0 leads · 2 overdue'); ok('sees money: amount shown as before', line(true) === '1 job · 0 leads · $49k · 2 overdue');
process.exit(bad ? 1 : 0);
