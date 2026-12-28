/* HOMEPAYDAY — Accounting > Home names the day the sub checks go out: node tools/tests/test_HOMEPAYDAY_fn.mjs [repo]
   New Year week: the run pays on Thu 12/31, not on Friday January 1. A usual week still says "this Friday". */
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const R = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const line = html.split('\n').filter(l => l.includes('<h3>⬆ Money going out</h3>') && l.includes('cards.push')); let bad = 0, n = 0; const ok = (t, c, i) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t + (c ? '' : '   ' + JSON.stringify(i))); };
ok('the card is there once', line.length === 1, line.length);
const card = o => { const cards = []; new Function('cards', 'out', 'money', 'fmtDay', line[0])(cards, o, x => '$' + x, d => d); return cards[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); }, T = { thisFri: 0, late: 0, nextFri: 500 };
let c = card({ thisFri: '2027-01-01', payThis: '2026-12-31', totals: T }); ok('New Year week: this week, 2026-12-31', /this week, 2026-12-31 · next Friday \$500/.test(c) && !/2027-01-01/.test(c), c);
c = card({ thisFri: '2027-01-08', payThis: '2027-01-08', totals: T }); ok('a usual week: this Friday 2027-01-08', /this Friday 2027-01-08/.test(c), c); console.log('HOMEPAYDAY ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
