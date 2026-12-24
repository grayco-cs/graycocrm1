// test_APMSPELL_fn.mjs — 24 Dec (security check): an Assistant PM or a superintendent in any spelling is one everywhere: no customer money, never a full
// PM. The server's rules and the page's own copies say the same. Made-up people.
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import vm from 'vm'; import { fileURLToPath } from 'url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), require = createRequire(import.meta.url), L = f => require(path.join(R, 'netlify/functions/_lib', f));
let n = 0, bad = 0; const ok = (m, c, i) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c ? '' : '  ' + JSON.stringify(i ?? '').slice(0, 300))); };
const E = 'andy@example.test', NM = L('nomoney.js'), AR = L('apmrole.js'), PR = L('pickroles.js'), PE = L('people.js');
const money = role => !NM.noMoney({ email: E, role: 'staff' }, { users: [{ email: E, name: 'Andy Sample', role }] });
const APMS = ['Assistant PM', 'Assistant P.M.', 'Assistant Project Manager', 'APM', 'Asst. Project Manager', 'Asst Project Manager', 'Asst PM', 'Asst. P.M.', 'Assist. PM', 'PM Assistant', 'Project Manager Assistant', 'Project Manager (Assistant)', 'Residential Asst. Project Manager'];
const SUP = ['Superintendent', 'Supt', 'Supt.', 'Site Supt', 'Field Supervisor'], REST = ['Project Manager', 'Senior Project Manager', 'PM', 'Insurance', 'Insurance PM', 'Estimator', 'Office Manager', 'Office Assistant', 'Admin', 'Assistant Estimator', 'Support'];
for (const r of APMS) ok('"' + r + '": an Assistant PM (role, pickers, people list), no customer money', AR.isApmRole(r) && PR.kinds({ role: r }).apm && !PR.kinds({ role: r }).pm && PE.isApm({ role: r }) && !PE.isPm({ role: r }) && !money(r), [AR.isApmRole(r), PR.kinds({ role: r }), PE.isApm({ role: r }), money(r)]);
for (const r of SUP) ok('"' + r + '": no customer money', !money(r));
for (const r of REST) ok('"' + r + '": stays as it is, not an Assistant PM', !AR.isApmRole(r) && !PR.kinds({ role: r }).apm && !PE.isApm({ role: r }) && money(r), [AR.isApmRole(r), PR.kinds({ role: r }), money(r)]);
ok('two jobs in two fields are not mixed up: role PM, title "Office assistant" stays a PM', PE.isPm({ role: 'Project Manager', title: 'Office assistant' }) && !PE.isApm({ role: 'Project Manager', title: 'Assistant to the owner' }));
/* the page's copies */
const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8'), one = (a, w) => { const i = html.indexOf(a); ok(w + ': once in the page', i > 0 && html.indexOf(a, i + 1) < 0, i); return i < 0 ? '' : html.slice(i, html.indexOf('\n', i)); };
const cx = vm.createContext({ s: v => v == null ? '' : String(v).trim(), low: v => (v == null ? '' : String(v).trim()).toLowerCase(), W: {} });
const reS = fs.readFileSync(path.join(R, 'netlify/functions/_lib/apmrole.js'), 'utf8').match(/const APM_RE = (.*);/)[1]; one('var RE = ' + reS + ';', 'the Assistant PM rule, the same as the server’s');
vm.runInContext('var LC = ' + JSON.stringify([...APMS, ...REST]) + ';' + "function roleText(u){ return [u.role, u.profile, u.title].map(low).join(' | '); }" + one('function isApm(u){ var t = roleText(u);', 'the people list’s rule') + ';' + one('function isSuperTxt(r){', 'the superintendent rule'), cx);
ok('the page’s people list: the same answers', APMS.every(r => cx.isApm({ role: r })) && !REST.some(r => cx.isApm({ role: r })), [APMS.filter(r => !cx.isApm({ role: r })), REST.filter(r => cx.isApm({ role: r }))]);
ok('the page: "Supt" is a superintendent', SUP.every(r => cx.isSuperTxt(r)) && !REST.some(r => cx.isSuperTxt(r)), [SUP.filter(r => !cx.isSuperTxt(r)), REST.filter(r => cx.isSuperTxt(r))]);
{ const cy = vm.createContext({ window: {}, console }); const src = fs.readFileSync(path.join(R, 'tools/nonames_roles.js'), 'utf8'), i = src.indexOf('var TESTS = {'), blk = src.slice(i, src.indexOf('\n};', i) + 3); ok('the page’s Team roles: the same text as tools/nonames_roles.js', html.includes(blk));
  vm.runInContext("var low = function(v){ return String(v == null ? '' : v).trim().toLowerCase(); }, isOffice = function(){ return false; }, txt = function(u){ return low(u.role); };" + blk, cy); ok('… and the same answers', APMS.every(r => cy.TESTS.apm({ role: r }) && !cy.TESTS.pm({ role: r })) && SUP.slice(0, 4).every(r => cy.TESTS.super({ role: r })) && cy.TESTS.pm({ role: 'Project Manager' })); }
console.log('APMSPELL: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
