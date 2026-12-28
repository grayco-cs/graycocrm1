/* test_HOMEAPPR_fn (12/28): a PM with 600 jobs opens the phone's Home. "My jobs — what's next" may make the approvals list once, not once per job; the waiting approvals still show on their job. No browser.
   node tools/tests/test_HOMEAPPR_fn.mjs <repo or folder with index.html> */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const html = fs.readFileSync(path.join(process.argv[2] || '.', 'index.html'), 'utf8'), S = html.slice(html.indexOf('<script id="gc-patch-pmfield2">')); let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x))); };
const line = a => { const i = S.indexOf(a); if (i < 0) return ''; return S.slice(i, S.indexOf('\n', i)); }, block = a => { const i = S.indexOf(a); return S.slice(i, S.indexOf('\n}\n', i) + 2); };
let made = 0; const jobs = []; for (let i = 0; i < 600; i++) jobs.push({ id: 'P' + i, name: 'Demo Job ' + i + ' end', status: 'Active' });
const appr = [{ id: 'a1', title: 'Invoice Demo Job 7 end', sub: '' }, { id: 'a2', title: 'Text', sub: 'Demo Job 7 end' }, { id: 'mat:1', title: 'Demo Job 9 end', sub: '' }];
const src = `var arr=function(v){return Array.isArray(v)?v:[]}, s=function(v){return v==null?'':String(v)}, low=function(v){return s(v).toLowerCase()}, esc=s, W={};
var FLD=function(){return {approvals:function(){made(1);return APPR;}}}, myJobs=function(){return JOBS}, noCo=function(){return false};
var nextsAll=function(p){var ap=apprFor(p).filter(function(x){return !/^mat:/.test(s(x.id))});return ap.length?[{tone:'r',ic:'',t:ap.length+' approvals waiting on you'}]:[]}, nexts=nextsAll;
${line('var APL = null;')}\n${line('function apprList()')}\n${line('function apprFor(p)')}\n${block('function homeHtml(){')}\n({ home: homeHtml, one: apprFor });`;
const F = vm.runInNewContext(src, { JOBS: jobs, APPR: appr, made: () => { made++; } });
const h = F.home(); ok(made === 1, 'Home with 600 jobs makes the approvals list once', made);
ok(/data-pid="P7"[^>]*><b>Demo Job 7 end<\/b>[\s\S]{0,60}2 approvals waiting on you/.test(h) && h.indexOf('data-pid="P7"') < h.indexOf('data-pid="P0"'), 'the job with 2 approvals is first and says so', h.slice(0, 500));
ok(/All 600/.test(h), 'All 600 is still there'); appr.push({ id: 'a3', title: 'Demo Job 7 end', sub: '' });
ok(F.one(jobs[7]).length === 3, 'an approval that comes in after the drawing is seen by the job page at once');
ok(/3 approvals waiting/.test(F.home()), 'and by the next drawing of Home'); console.log(`\nHOMEAPPR ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
