// test_JOBPM_fn.mjs — 24 Dec (coordinator's OK): the server says the same as the position. The Insurance PM is the PM of HIS OWN job (award a bid,
// lien waivers), never of another job; an assistant in any spelling is never read as a full PM. Made-up people, no page, no cloud.
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), require = createRequire(import.meta.url), L = f => require(path.join(R, 'netlify/functions/_lib', f));
const JP = L('jobpm.js'), P = L('positions-core.js'); let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : '  ' + JSON.stringify(i ?? '').slice(0, 300))); };
const E = 'ivy@example.test', me = { email: E, role: 'staff', prof: '' }, row = x => [{ id: 'u1', name: 'Ivy Sample', email: E, ...x }], MINE = { id: 'J1', pm: 'Ivy Sample' }, MINE2 = { id: 'J2', pm: 'Old Name', pmEmail: E }, OTHER = { id: 'J3', pm: 'Pat Sample', pmEmail: 'pat@example.test' };
for (const [m, who, u] of [['role "Insurance" (as + Add Employee writes it)', me, { role: 'Insurance' }], ['sign-in profile insurance', { ...me, prof: 'insurance' }, {}], ['Senior Insurance PM', me, { role: 'Senior Insurance PM' }], ['Insurance Restoration Manager', me, { role: 'Insurance Restoration Manager' }], ['a Project Manager', me, { role: 'Project Manager' }]]) {
  const U = row(u); ok(m + ': PM of his own job, by name and by e-mail; not of another PM\'s', JP.isJobPm(who, MINE, U) && JP.isJobPm(who, MINE2, U) && !JP.isJobPm(who, OTHER, U) && !JP.isJobPm(who, null, U), [JP.pmRole(who, U)]); }
for (const role of ['Superintendent', 'Field Supervisor', 'Crew Lead', 'Insurance clerk', 'Insurance adjuster', 'Mitigation', 'Office helper', 'Sales', '']) ok((role || 'no role') + ': not a PM here, also when typed in as the job\'s PM', !JP.isJobPm(me, MINE, row({ role })), role);
ok('a crew lead whose sign-in profile says insurance: not', !JP.isJobPm({ ...me, prof: 'insurance' }, MINE, row({ role: 'Crew Lead' })));
ok('the position allows it: the Insurance PM may award a bid, own jobs only', P.PRESETS.insurance_pm.caps.join() .includes('jobs.close') && P.PRESETS.insurance_pm.scope.jobs === 'own' && P.PRESETS.pm.caps.every(c => P.PRESETS.insurance_pm.caps.includes(c)));
/* an assistant in any spelling */
const pos = r => P.derive({ ok: true, active: true, role: 'staff', profile: '', peopleRole: r, email: E }).preset;
for (const r of ['Asst. Project Manager', 'Asst Project Manager', 'Assist. Project Manager', 'Assistant Project Manager', 'Project Manager Assistant', 'Project Manager (Assistant)', 'APM / Project Manager', 'Residential Asst. Project Manager']) ok('"' + r + '" is an Assistant PM, not a full PM', pos(r) === 'apm' && !P.PRESETS[pos(r)].caps.includes('jobs.close'), pos(r));
for (const r of ['asst pm', 'Assist PM', 'PM assistant']) ok('"' + r + '" is not a full PM', pos(r) !== 'pm', pos(r));
for (const r of ['Project Manager', 'Senior Project Manager', 'Residential Project Manager']) ok('"' + r + '" stays a full PM', pos(r) === 'pm', pos(r));
/* the page's copy says the same */
const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8'), cut = t => t.slice(t.indexOf('function fromPeopleRole(r){'), t.indexOf('function presetOf(id)')), a = cut(fs.readFileSync(path.join(R, 'netlify/functions/_lib/positions-core.js'), 'utf8'));
ok('the page reads a role with the same lines as the server', a.length > 500 && html.split(a).length === 2);
console.log('JOBPM: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
