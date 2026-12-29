/* test_EVENINGDAY_fn.mjs <repo> — a sub makes an invoice in the portal at 6:48 PM on December 27 and takes photos the same evening.
   Found 12/28: the Pay screen said "Submitted Dec 28" and the photos "Dec 28" (the server's day, not Memphis'); the date next to the signature
   on a paper was filled in as tomorrow too. The portals' own date readers are run here on the moments the database keeps. Exit 1 on failure. */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const R = path.resolve(process.argv[2] || '.'), req = createRequire(import.meta.url);
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ FAIL ' + n + (x === undefined ? '' : '  ' + JSON.stringify(x))); } };
for (const [f, what] of [['netlify/functions/portal-access.js', 'sub portal'], ['netlify/functions/portal.js', 'customer portal'], ['netlify/functions/_lib/subwork.js', 'sub schedule']]) {
  const src = fs.readFileSync(path.join(R, f), 'utf8'), a = src.indexOf('function ymd(v){'), b = src.indexOf('\n}\n', a) + 2;
  const ymd = new Function('require', 's', src.slice(a, b) + 'return ymd;')(p => req(path.resolve(path.join(R, path.dirname(f)), p)), v => (v == null ? '' : String(v)).trim());
  const t = { '2026-12-28T00:48:17.123Z': '2026-12-27', '2026-12-28T00:48:17.123456+00:00': '2026-12-27', '2026-07-05T03:30:00Z': '2026-07-04', '2026-12-28T18:00:00Z': '2026-12-28',
    '2026-12-28': '2026-12-28', '2026-12-28T00:00:00.000Z': '2026-12-28', '2026-12-28T00:00:00+00:00': '2026-12-28', '2026-12-28T19:30': '2026-12-28', '': '' };
  const bad = Object.keys(t).filter(k => ymd(k) !== t[k]).map(k => k + ' → ' + ymd(k)); ok(!bad.length, what + ': the evening keeps its own day, a plain date stays as it is', bad);
}
const app = fs.readFileSync(path.join(R, 'portal-app.js'), 'utf8').split('\n').filter(l => l.includes("id: 'signDate'") || l.includes("inp('signDate'"));
ok(app.length > 0 && app.every(l => /todayYmd\(\)/.test(l) && !/toISOString/.test(l)), 'the date next to the signature is today here, not tomorrow', app);
console.log('EVENINGDAY_fn ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
