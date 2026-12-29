// test_PROFQUIET_fn.mjs <repo> — 👤 My Profile: a superintendent gets no money boxes and no commission table full of dashes; a PM keeps all of it. The page's own lines.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const H = fs.readFileSync(path.join(path.resolve(process.argv[2] || '.'), 'index.html'), 'utf8'); let n = 0, bad = 0;
const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : '  → ' + String(i).slice(0, 200))); };
const a = H.indexOf('function myDataHtml(u, srv, com, fl){'), code = H.slice(a, H.indexOf('function fleetMine(', a));
const go = no => { const w = { low: v => String(v || '').toLowerCase(), num: v => +v || 0, esc: v => String(v), usd: v => '$' + v, usd0: v => '$' + v, myEmail: () => 'sam@example.test', fleetMine: () => 'VEHICLE', _gcApprovalCount: () => 2, _gcSeesMoney: { no: () => no } }; w.W = w; vm.createContext(w); vm.runInContext(code, w);
  return w.myDataHtml({ email: 'sam@example.test' }, { numbers: { openJobs: 3, billed: 100, collected: 50, billedMonth: 1, collectedMonth: 1, leads: 2, closeRate: 40 } }, { expected: 9, paid: 1, pending: 8, jobs: [{ name: 'Demo Kitchen', po: 'T1', share: 9, state: 'job running' }] }, {}).replace(/<[^>]+>/g, ' '); };
const s = go(true), p = go(false);
ok('superintendent: no Billed / Collected / Commission', !/Billed|Collected|Commission|My share/.test(s), s);
ok('superintendent: open jobs, approvals and vehicle stay', /3\s+Open jobs/.test(s) && /2\s+Approvals waiting on me/.test(s) && /VEHICLE/.test(s), s);
ok('PM: everything as before', /\$100\s+Billed \(my jobs\)/.test(p) && /Collected this month/.test(p) && /Commission/.test(p) && /Demo Kitchen/.test(p) && /VEHICLE/.test(p), p);
console.log('PROFQUIET: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
