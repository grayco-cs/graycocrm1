/* test_PAYFRI_fn.mjs [repo] — patch PAYFRI (12/24) without a browser: the sub check run and this week's Friday. Made-up dates only. */
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const R = path.resolve(process.argv[2] || '.'), t = fs.readFileSync(R + '/index.html', 'utf8');
const cut = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('not found: ' + a); return t.slice(i, t.indexOf(b, i) + b.length); };
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10), dt = s => { const d = new Date(String(s).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? null : d; };
let p = 0, f = 0; const eq = (a, b, m) => { a === b ? p++ : f++; console.log((a === b ? '  ok ' : '  FAIL ') + m + (a === b ? '' : '  got ' + a + ', want ' + b)); };
/* the sub check run offers (and opens on) the payday of this payroll week, also on a Thursday and on the Friday itself (patch PAYREL (owner 12/28): the paydays are the 1st and the 15th) */
const SP = require(R + '/netlify/functions/_lib/subpay.js'), CAL = SP.cal({ payAnchorStart: '2026-12-10' }, {});
const X = vm.createContext({ periodsAround: () => [], Object, SPR: () => ({ paydays: (d, b, n) => SP.paydays(CAL, d, b, n) }), ppOf: () => null }); vm.runInContext(cut('function subRunDates(crs, cfg, today, n, bills, termsOf){', '\n}'), X);
const open = d => X.subRunDates({ cutoffDay: 3 }, {}, d, 3).map(x => x.date).filter(x => x >= d)[0];
for (const [d, w, n] of [['2027-01-04', '2027-01-15', 'Monday'], ['2027-01-13', '2027-01-15', 'Wednesday'], ['2027-01-14', '2027-01-15', 'Thursday'], ['2027-01-15', '2027-01-15', 'Friday'], ['2027-01-16', '2027-02-01', 'Saturday']]) eq(open(d), w, 'opened on a ' + n + ' the check run stands on the payday ' + w);
console.log('PAYFRI_fn: ' + p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
