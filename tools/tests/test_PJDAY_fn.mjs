/* 12/28: a PM saves an estimate at 8:40 in the evening; the job's phone page said "Dec 28" on the 27th. node test_PJDAY_fn.mjs <repo folder> */
import fs from 'fs'; import path from 'path'; process.env.TZ = 'America/Chicago';
const R = process.argv[2] || process.cwd(), T = fs.readFileSync(path.join(R, 'index.html'), 'utf8'), at = T.indexOf('window._gcPmJob = {') > 0 ? T.indexOf('window._gcPmJob = {') : T.indexOf('W._gcPmJob = {'), A = T.slice(at - 120000, at + 1000);
const f = n => { const i = A.lastIndexOf('\nfunction ' + n + '(v){'); return A.slice(i, A.indexOf('\n', i + 1)); }; const dt = new Function('var s=function(v){return String(v==null?"":v).trim();};' + f('ymd') + f('dt') + ';return dt;')();
let bad = 0; const eq = (v, w) => { const g = dt(v); if (g !== w) { bad++; console.log('FAIL', v, '→', g, 'wanted', w); } };
eq('2026-12-28T02:40:48.102Z', 'Dec 27'); eq('2026-12-28', 'Dec 28'); eq('2026-12-28T00:00:00.000Z', 'Dec 28'); eq('2026-12-28T18:00:00Z', 'Dec 28'); eq('', ''); eq('later', '');
if (!/e\.amount != null \? e\.amount : e\.totalCharge/.test(A)) { bad++; console.log('FAIL the phone estimate shows its price'); } if (!A.includes(fs.readFileSync(path.join(R, 'tools/pmfield2_tail.js'), 'utf8').match(/function dt\(v\)\{.*/)[0])) { bad++; console.log('FAIL the copy in tools/ is not the same'); }
console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0);
