/* test_PAYFRI_fn.mjs [repo] — patch PAYFRI (12/24) without a browser: the sub check run and this week's Friday. Made-up dates only. */
import fs from 'fs'; import vm from 'vm'; import path from 'path';
const R = path.resolve(process.argv[2] || '.'), t = fs.readFileSync(R + '/index.html', 'utf8');
const cut = (a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('not found: ' + a); return t.slice(i, t.indexOf(b, i) + b.length); };
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10), dt = s => { const d = new Date(String(s).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? null : d; };
let p = 0, f = 0; const eq = (a, b, m) => { a === b ? p++ : f++; console.log((a === b ? '  ok ' : '  FAIL ') + m + (a === b ? '' : '  got ' + a + ', want ' + b)); };
/* patch PAYFRI: the sub check run offers (and opens on) this week's Friday, also on a Thursday and on the Friday itself */
const add = (s, n) => { const d = dt(s); d.setDate(d.getDate() + n); return iso(d); }, X = vm.createContext({ addDays: add, dow: s => { const d = dt(s); return d ? d.getDay() : -1; }, periodsAround: () => [], Object });
vm.runInContext(cut('function weeklyPayDate(ds, crs){', '\n}'), X); vm.runInContext(cut('function subRunDates(crs, cfg, today, n){', '\n}'), X);
const open = d => X.subRunDates({ cutoffDay: 3, payDay: 5 }, {}, d, 3).map(x => x.date).filter(x => x >= d)[0];
for (const [d, w, n] of [['2027-01-04', '2027-01-08', 'Monday'], ['2027-01-06', '2027-01-08', 'Wednesday'], ['2027-01-07', '2027-01-08', 'Thursday'], ['2027-01-08', '2027-01-08', 'Friday'], ['2027-01-09', '2027-01-15', 'Saturday']]) eq(open(d), w, 'opened on a ' + n + ' the check run stands on Friday ' + w);
console.log('PAYFRI_fn: ' + p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
