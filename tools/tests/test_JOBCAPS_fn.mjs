// test_JOBCAPS_fn.mjs <dir> — a job saved as "Active" (capital A) counts like "active" on the dashboard tile, and the CRM saves new jobs in small letters.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const B = path.resolve(process.argv[2] || '.'), h = fs.readFileSync(path.join(B, 'index.html'), 'utf8'), q = fs.readFileSync(path.join(B, 'qbmatch-ui.js'), 'utf8');
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(i))); };
const a = h.indexOf('window._gcJobBuckets = function(list){'), src = h.slice(a, h.indexOf('\n};', a) + 3), W = {}; vm.runInNewContext(src, { window: W });
const r = W._gcJobBuckets(['Active', 'active', 'Approved', 'On Hold', 'on_hold', 'Bidding', 'estimating', 'Completed', 'Lost', '', undefined].map(status => ({ status })));
ok('Active, active, Approved, On Hold, on_hold = 5 active; Bidding, estimating = 2 pipeline; the rest not counted', r.active === 5 && r.pipeline === 2, r);
const made = [...h.matchAll(/contract:[^;\n]{0,120}?status:"Active",autoPO|address:"",status:"Active",autoPO|type: 'Commercial', status: 'Active'/g)].length + (q.match(/status: 'Active', type: ''/g) || []).length;
ok('no button of the CRM saves a new job as "Active" any more', made === 0, made);
console.log('JOBCAPS_fn: ' + p + ' passed, ' + f + ' failed'); process.exit(f ? 1 : 0);
