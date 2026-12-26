// test_JOBSTATUS_fn.mjs <build-dir> — a PM picks a stage in ✏️ Update job on the phone, or adds a job there; the office opens the accounting, PM pay,
// report and bid lists (the real save, the real list conditions, cut from index.html). Made-up data only.
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const B = path.resolve(process.argv[2] || '.'), T = fs.readFileSync(path.join(B, 'index.html'), 'utf8'), L = T.split('\n');
let p = 0, f = 0; const ok = (n, c, i) => { c ? p++ : f++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + String(JSON.stringify(i)).slice(0, 420))); };
const at = (re, from = 0) => { const i = L.findIndex((x, k) => k >= from && re.test(x)); if (i < 0) throw new Error('not found ' + re); return i; };
const w = { console, Promise, Math, Object, Array, String, RegExp, s: v => v == null ? '' : String(v).trim(), low: v => String(v == null ? '' : v).trim().toLowerCase() }; w.window = w; w.W = w; vm.createContext(w);
const js = T.indexOf('<script id="gc-patch-jobstatus">'); if (js > 0) vm.runInContext(T.slice(T.indexOf('>', js) + 1, T.indexOf('</script>', js)), w); else vm.runInContext(L[at(/^window\._gcLiveSt = /)], w);
const c0 = at(/^function qbImportStatus/); vm.runInContext(L.slice(c0, at(/^function rank\(p\)/, c0)).join('\n'), w);
const st0 = at(/^var STAGES = \['Active', 'In Progress'/), us = at(/^function updateSheet\(p\)/); vm.runInContext(L.slice(st0, us).join('\n'), w);
for (const n of ['updateSheet', 'saveUpdate']) { const a = at(new RegExp('^function ' + n + '\\(')); let b = a; while (L[b] !== '}') b++; vm.runInContext(L.slice(a, b + 1).join('\n'), w); }
let job; Object.assign(w, { arr: v => Array.isArray(v) ? v : [], ymd: v => w.s(v).slice(0, 10), esc: v => String(v == null ? '' : v), opt: (v, l, sel) => '<option value="' + v + '"' + (sel ? ' selected' : '') + '>', myName: () => 'Test PM', nowIso: () => '2026-12-26T12:00:00Z', seesAll: () => false, myJobIds: () => ({ P1: 1 }), err: (o, t) => { w.E = t; return false; }, warn: e => { w.E = String(e); }, toast(){}, closeSheets(){}, HC: {}, later(){}, repaint(){}, segv: () => '', C: () => ({ projects: [job] }), openJob: () => true,
  proj: () => job, F: () => ({ saveProject: async (id, fn) => { fn(job); } }), sheet: (t, h) => { w.H = h; return { addEventListener(){} }; } });
const shown = () => { w.updateSheet(job); return (/value="([^"]*)" selected/.exec(w.H) || [])[1]; };
const save = async stage => { w.val = (o, k) => k === 'stage' ? stage : ''; w.E = ''; await w.saveUpdate({ __pmf: { p: job, pct: 0 }, querySelector: () => null }, {}); };
/* the lists: the filter each one really uses */
const cond = (re, v) => { const m = T.match(re); if (!m) throw new Error('list not found ' + re); return j => { w[v] = j; return !!vm.runInContext(m[1], w); }; };
const LISTS = { 'expense job picker': cond(/return (\['approved','active','on_hold','completed'\]\.includes\([^;]*\));/, 'p'), 'accounting active projects': cond(/function\(p\)\{return (\['active','approved','completed','on_hold'\]\.includes\([^;]*\));\}/, 'p'),
  'over-budget alert': cond(/return (\['active','approved','on_hold'\]\.includes\([^;]*\));/, 'p'), 'PM pay list': cond(/&& (\['approved','active','completed','on_hold'\]\.indexOf\([^;]*>=0);/, 'p') };
const missing = () => Object.keys(LISTS).filter(k => !LISTS[k](job)).concat(w.cls(job) === 'active' ? [] : ['Projects working card']);
for (const st of ['Active', 'In Progress', 'Waiting on materials', 'On Hold', 'Punch List']) {
  job = { id: 'P1', name: 'Test job', status: st === 'Active' ? 'on_hold' : 'active', pm: 'Test PM' }; await save(st);
  ok('phone stage "' + st + '": the job is on every list', !missing().length, [job.status, missing(), w.E]);
  ok('… and the phone shows that stage the next time', shown() === st, [job.status, job.fieldStage, shown()]);
}
for (const st of ['Active', 'In Progress', 'On Hold', 'Punch List', 'Waiting on materials']) { job = { id: 'P1', name: 'Old job', status: st }; ok('a job already saved as "' + st + '" is on every list again', !missing().length, missing()); }
job = { id: 'P1', status: 'Active', source: 'quickbooks' }; ok('an imported customer is still no working job', LISTS['PM pay list'](job) === false && w.cls(job) === 'other');
job = { id: 'P1', status: 'lost' }; ok('a lost job is on none of them', missing().length === 5);
/* 34: Add job on the phone, a split work order (page + server) */
const word = [...T.matchAll(/status: '([^']*)', stage: 'Bidding'/g)].map(m => m[1]); const srv = /status: '([^']*)', stage: 'Bidding'/.exec(fs.readFileSync(path.join(B, 'netlify/functions/_lib/acctjob.js'), 'utf8'))[1];
const BID = { 'inbound bids picker': cond(/return (\['approved','active','on_hold','completed','bidding','estimating'\]\.includes\([^;]*\));/, 'p'), 'Bidding / Pipeline report': cond(/"Bidding \/ Pipeline"\}\),\(window\._gcCoJobs\?window\._gcCoJobs\(Wt\):Wt\)\.filter\(function\(p\)\{return (.*?)\}\)\.length/, 'p'), 'bid due reminders': cond(/if \((p && [^{]{5,60} === 'bidding' && p\.bidDue)\)/, 'p') };
for (const st of [...new Set([...word, srv, 'Bidding'])]) { const j = { id: 'P1', name: 'New bid', status: st, bidDue: '2026-12-29' }, no = Object.keys(BID).filter(k => !BID[k](j)); ok('a new bid saved as "' + st + '" is on the bid lists', !no.length, no); }
ok('new jobs are saved with the CRM\'s own code', word.length === 2 && word.every(x => x === 'bidding') && srv === 'bidding', [word, srv]);
console.log('JOBSTATUS: ' + p + '/' + (p + f)); process.exit(f ? 1 : 0);
