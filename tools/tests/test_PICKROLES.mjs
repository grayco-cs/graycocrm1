// test_PICKROLES.mjs [worktree] — patch PICKROLES (owner 12/10: "I added a new APM and superintendent that also can estimate. All APMs can
// estimate, so can PMs. If you're just an estimator you can only estimate.") Node only, offline, made-up people.
//   R. the rule (_lib/pickroles.js): an APM and a PM can estimate; a pure Estimator is not a PM; a Superintendent with "Can estimate" estimates,
//      without it not; a second role ("Also works as") counts; Owners both; the office neither; a deactivated person neither
//   C. the CRM page: its copy of the rule is word for word; DUPJOB's helpers (_gcCanPMUser, _gcCanEstimate, _gcCanEstUser, _pmList) and the
//      estimate builder's Estimator list follow it; the ✏️ EDIT "Can estimate" field and ➕ Add a person tick are there; the page's leadsadm.js
//      copy is current; tools/patch_PICKROLES.py is idempotent
//   S. the server checks: leadsadm canTake (the Owners' text menu / lead-watch assign choices), jobassign canEst (👤 Invite estimator),
//      bid-hub pickNoPm (an Owner's PM pick), subportal.js (the bid site): the staff list marked pick.est / pick.pm, a CRM-only APM super
//      listed (pick-only), a save with an estimator / PM the rule refuses → 400, the right ones → 200
//   B. the bid site picker (App.jsx staffPick) and its built bundle
import path from 'path'; import fs from 'fs'; import vm from 'vm'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }

/* made-up people (the CRM's people list) */
const P = {
  own: { id: 'p1', name: 'Ann Owner', email: 'ann@grayco-cs.com', role: 'Admin', payType: 'owner' },
  pm: { id: 'p2', name: 'Pat Pm', email: 'pat@grayco-cs.com', role: 'Project Manager', title: 'Roofing manager' },
  apm: { id: 'p3', name: 'Amy Apm', email: 'amy@grayco-cs.com', role: 'Assistant Project Manager' },
  est: { id: 'p4', name: 'Eddie Est', email: 'eddie@grayco-cs.com', role: 'Estimator', title: 'Commercial Estimator' },
  supApm: { id: 'p5', name: 'Sam Super', email: 'sam@grayco-cs.com', role: 'Superintendent', role2: 'Assistant PM', title: 'Assistant PM' },
  supFlag: { id: 'p6', name: 'Sue Super', email: 'sue@grayco-cs.com', role: 'Superintendent', canEstimate: true },
  sup: { id: 'p7', name: 'Stan Super', email: 'stan@grayco-cs.com', role: 'Superintendent' },
  off: { id: 'p8', name: 'Office', email: 'office@grayco-cs.com', role: 'Office', title: 'Office Manager' },
  mkt: { id: 'p9', name: 'Mo Market', email: 'mo@grayco-cs.com', role: 'Marketing Manager' },
  estPm: { id: 'p10', name: 'Eve Estpm', email: 'eve@grayco-cs.com', role: 'Estimator', role2: 'Project Manager' },
  gone: { id: 'p11', name: 'Gil Gone', email: 'gil@grayco-cs.com', role: 'Project Manager', active: false },
  estSup: { id: 'p12', name: 'Ezra Estsup', email: 'ezra@grayco-cs.com', role: 'Estimator', role2: 'Superintendent' },
  ins: { id: 'p13', name: 'Ivy Inspm', email: 'ivy@grayco-cs.com', role: 'Insurance' }   /* + Add Employee → Insurance Restoration Manager (24 Dec) */
};
const USERS = Object.values(P);
const names = l => l.map(u => u.name).sort().join(', ');

console.log('R. the rule');
const PR = require(path.join(SRC, '_lib/pickroles.js'));
const EST = names(PR.pick(USERS, 'est')), PMS = names(PR.pick(USERS, 'pm'));
ok(PR.canEstimate(P.apm) && PR.canEstimate(P.pm), 'R1 an APM and a PM are in the estimator list');
ok(!PR.canPm(P.est) && PR.onlyEstimator(P.est) && PR.canEstimate(P.est), 'R2 a pure Estimator estimates and is not in the PM list');
ok(PR.canEstimate(P.supFlag) && !PR.canEstimate(P.sup) && !PR.canPm(P.supFlag), 'R3 a Superintendent with "Can estimate" is in the estimator list, without it not (and neither is a PM)');
ok(PR.canEstimate(P.supApm) && PR.canPm(P.supApm) && PR.canPm(P.estPm) && !PR.onlyEstimator(P.estPm) && !PR.canPm(P.estSup), 'R4 a second role counts: Super + APM → both lists; Estimator + PM → a PM; Estimator + Super → still not a PM');
ok(PR.canEstimate(P.own) && PR.canPm(P.own) && !PR.canEstimate(P.off) && !PR.canPm(P.off) && !PR.canEstimate(P.mkt) && !PR.canEstimate(P.gone) && !PR.canPm(P.gone), 'R5 Owners both; the office, marketing and a deactivated PM neither');
ok(EST === 'Amy Apm, Ann Owner, Eddie Est, Eve Estpm, Ezra Estsup, Ivy Inspm, Pat Pm, Sam Super, Sue Super' && PMS === 'Amy Apm, Ann Owner, Eve Estpm, Ivy Inspm, Pat Pm, Sam Super', 'R6 the two lists', { EST, PMS });
ok(['APM', 'Assistant PM', 'assistant p.m.', 'Assistant Project Manager'].every(r => PR.canPm({ role: r }) && PR.canEstimate({ role: r })) && PR.canEstimate({ role: 'Senior Estimator' }) && !PR.canPm({ role: 'Senior Estimator' }), 'R7 every APM spelling; any Estimator title (Senior Estimator) estimates only');
ok(PR.canPm(P.ins) && ['Insurance PM', 'Senior Insurance PM', 'Insurance Restoration Manager'].every(r => PR.canPm({ role: r })) && PR.canPm(PR.person(null, { email: 'z@grayco-cs.com', role: 'staff', profile: 'insurance' })) && !['Insurance clerk', 'Insurance adjuster', 'Insurance Coordinator', 'Mitigation', 'Crew Lead'].some(r => PR.canPm({ role: r })), 'R7b the Insurance PM (role "Insurance", as + Add Employee writes it) is in the PM list; an insurance clerk is not');
ok(PR.canEstimate(PR.person(null, { email: 'x@grayco-cs.com', role: 'admin' })) && !PR.canEstimate(PR.person(null, { email: 'office@grayco-cs.com', role: 'admin' })) && PR.canEstimate(PR.person(null, { email: 'y@grayco-cs.com', role: 'staff', profile: 'estimator' })) && !PR.canPm(PR.person(null, { email: 'y@grayco-cs.com', role: 'staff', profile: 'estimator' })), 'R8 a sign-in row alone: admin → both; office@ never; an estimator profile → estimator only');
ok(PR.canEstimate(PR.person(P.supFlag, { email: P.supFlag.email, role: 'staff', profile: 'super' })) && !PR.canEstimate(PR.person(P.sup, { email: P.sup.email, role: 'staff', profile: 'super' })), 'R9 the people record + the sign-in row: the flag decides for a super');
ok(!/\b(Ann|Pat|Amy|Eddie|Sam|Sue|Stan|Glenn|Nick|Wesley|Steven)\b/.test(fs.readFileSync(path.join(SRC, '_lib/pickroles.js'), 'utf8')), 'R10 no names in the rule');

console.log('C. the CRM page');
const html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
const lib = fs.readFileSync(path.join(SRC, '_lib/pickroles.js'), 'utf8').replace(/\n+$/, '');
ok(html.indexOf('/* ── pickroles.js (begin) ── */\n' + lib + '\n/* ── pickroles.js (end) ── */') >= 0, 'C1 the page carries _lib/pickroles.js word for word');
const la = fs.readFileSync(path.join(SRC, '_lib/leadsadm.js'), 'utf8').replace(/\n+$/, '');
ok(html.indexOf('/* ── leadsadm.js (begin) ── */\n' + la + '\n/* ── leadsadm.js (end) ── */') >= 0, 'C2 the page carries the current _lib/leadsadm.js word for word');
const a = html.indexOf('/* __GC_PATCH_PICKROLES__'), b = html.indexOf('\nwindow._healUsers=', a);
ok(a > 0 && b > a, 'C3 the rule + DUPJOB block found');
const win = { __GC_NATIVE_SETINTERVAL__: () => 0, console, _crm: { users: USERS.map(u => Object.assign({ active: true }, u)) } };
win.window = win;
const ctx = vm.createContext({ window: win, document: { querySelectorAll: () => [], hidden: true, createElement: () => ({}) }, console, Date, JSON, Math, RegExp, Array, Object, String, Promise, Set, Map });
vm.runInContext(html.slice(a, b).replace(/^\/\* __GC_PATCH_PICKROLES__[^\n]*\n/, ''), ctx);
ok(!!win._gcPickRoles && typeof win._gcCanEstUser === 'function', 'C4 window._gcPickRoles and _gcCanEstUser are set');
const crmEst = USERS.filter(u => win._gcCanEstimate(u.name)).map(u => u.name).sort().join(', ');
const crmPm = USERS.filter(u => win._gcCanPMUser(win._crm.users.find(x => x.id === u.id))).map(u => u.name).sort().join(', ');
ok(crmEst === EST, 'C5 the CRM estimator helper (_gcCanEstimate) = the rule', crmEst);
ok(crmPm === PMS, 'C6 the CRM PM helper (_gcCanPMUser) = the rule', crmPm);
ok(names(win._pmList(win._crm.users)) === PMS, 'C7 _pmList (lead / job PM selects) = the rule', names(win._pmList(win._crm.users)));
ok(win._gcNewJobPeople({ pm: 'Eddie Est', estimator: '' }, null).pm === '' && win._gcNewJobPeople({ pm: 'Sam Super', estimator: 'Stan Super' }, null).pm === 'Sam Super', 'C8 a new job: a pure estimator is never its PM; the APM super is');
/* the estimate builder's Estimator list */
const ea = html.indexOf("/* ===== Populate the estimate builder's Estimator dropdown"), eb = html.indexOf('</script>', ea);
const sel = { value: '', _gcFilled: '', innerHTML: '' }, win2 = { _crm: { users: win._crm.users, projects: [{ status: 'active', pm: 'Stan Super' }, { status: 'active', pm: 'Pat Pm' }] }, _gcCanEstUser: win._gcCanEstUser, _gcCanEstimate: win._gcCanEstimate, _gcUserOf: win._gcUserOf, _gcIsOfficeUser: win._gcIsOfficeUser, _gcOwnerNames: win._gcOwnerNames, _gcCleanPerson: win._gcCleanPerson };
win2.window = win2;
vm.runInContext(html.slice(ea, eb), vm.createContext({ window: win2, document: { getElementById: id => id === 'ej-est' ? sel : null }, setInterval: () => 0, setTimeout: () => 0, console: { log(){} } }));
win2._gcRefreshEstimators();
const opts = (sel.innerHTML.match(/<option>([^<]*)<\/option>/g) || []).map(x => x.replace(/<\/?option>/g, '')).sort().join(', ');
ok(opts === EST, 'C9 the estimate builder\'s Estimator list = the rule (a super who is PM on a job is not added; the office is gone)', opts);
ok(/data-gc-canest/.test(html) && /K\.canEstimate===true/.test(html) && /canEstimateAt:new Date\(\)\.toISOString\(\),updatedAt:new Date\(\)\.toISOString\(\),\.\.\.\(\(window\._gcPeopleStamp/.test(html), 'C10 ✏️ EDIT: "Can estimate" No / Yes, saved and stamped (canEstimateAt, updatedAt, _gcPeopleStamp when PEOPLEKEEP is there)');
ok(/data-f="canEst"/.test(html) && /F\.canEst \? \{ canEstimate: true \}/.test(html) && /canEstimate: ce\.canEstimate/.test(html), 'C11 ➕ Add a person: the "Can estimate" tick is written on the new person\'s record');
ok(/an estimator select \*\//.test(html) && /pmNames\(\)\.filter\(function\(n\)\{ var P = window\._gcPickRoles/.test(html) && /_pk === 'pm' \? P\.canPm\(u\) : P\.canEstimate\(u\)/.test(html) && /SE_ROLE\.test\(seRoleTxt\(u\)\)\)\) return false;   \/\* patch PICKROLES/.test(html) && /k === 'pmName' \? P\.canPm\(u\) : k === 'estName'/.test(html) && /onlyEstimator\(u\)\); \}\); \}   \/\* patch PICKROLES/.test(html), 'C12 the other pickers use the rule (sweep, Lead Inbox assign, Leads 👤 Assign, Invite / Give to, bid contacts, Job team)');
ok(!/alert\(|confirm\(/.test(fs.readFileSync(path.join(WT, 'tools/patch_PICKROLES.py'), 'utf8')) && !/setInterval|setTimeout/.test(fs.readFileSync(path.join(WT, 'tools/patch_PICKROLES.py'), 'utf8')), 'C13 no pop-ups, no new timers');
const rerun = execFileSync('python3', [path.join(WT, 'tools/patch_PICKROLES.py'), path.join(WT, 'index.html')], { encoding: 'utf8' });
ok(/already patched/.test(rerun), 'C14 patch_PICKROLES.py is idempotent', rerun);

console.log('S. the server checks');
const LA = require(path.join(SRC, '_lib/leadsadm.js'));
const owners = [P.own.email];
ok(names(USERS.filter(u => LA.canTake(u, 'estimator', owners))) === EST.replace('Ann Owner, ', '') && names(USERS.filter(u => LA.canTake(u, 'pm', owners))) === PMS.replace('Ann Owner, ', ''), 'S1 leadsadm canTake (the Owners\' text menu / lead-watch assign): the rule, never an Owner',
  [names(USERS.filter(u => LA.canTake(u, 'estimator', owners))), names(USERS.filter(u => LA.canTake(u, 'pm', owners)))]);
const m = LA.menu({ id: 'L1' }, USERS, { field: 'pm', owners, max: 9 }).map(x => x.name);
ok(m.indexOf('Eddie Est') < 0 && m.indexOf('Stan Super') < 0 && m.indexOf('Sam Super') > -1, 'S2 the PM menu: no pure estimator, no plain super; the APM super is there', m);
const JA = require(path.join(SRC, '_lib/jobassign.js'));
const ix = { user: {}, staff: {}, role: {}, admin: {} }; USERS.forEach(u => { ix.user[u.email] = u; ix.role[u.email] = u.role; });
ok(JA.canEst(ix, P.supApm.email) && JA.canEst(ix, P.supFlag.email) && JA.canEst(ix, P.pm.email) && !JA.canEst(ix, P.sup.email) && !JA.canEst(ix, P.off.email), 'S3 jobassign 👤 Invite estimator: the rule (APM super, flagged super, PM yes; plain super, office no)');
const W = await import('./qaa_world.mjs');
const { DB, TOK, putRow, rowData } = W;
W.install();
const F = W.fns(WT);
const HUB = F.hub._test;
ok(HUB.pickNoPm({ email: P.est.email }, { users: USERS, staff: [] }) === 'Eddie Est' && HUB.pickNoPm({ email: P.supApm.email }, { users: USERS, staff: [] }) === '' && HUB.pickNoPm({ name: 'Someone New', email: 'new@else.test' }, { users: USERS, staff: [] }) === '',
  'S4 bid-hub: an Owner\'s PM pick — a pure estimator refused, the APM super taken, someone on no list left to the Owner');
/* the bid site */
const now = new Date().toISOString();
W.H.resetCloud(); W.H.cset('projects', []); W.H.cset('leads', []);
W.H.cset('users', USERS);
DB.gc_staff.push({ email: P.own.email, name: P.own.name, role: 'admin', active: true }, { email: P.pm.email, name: P.pm.name, role: 'staff', active: true },
  { email: P.est.email, name: P.est.name, role: 'estimator', active: true }, { email: P.off.email, name: 'GrayCo Office', role: 'office', active: true },
  { email: P.sup.email, name: P.sup.name, role: 'staff', profile: 'super', active: true }, { email: P.supFlag.email, name: P.supFlag.name, role: 'staff', profile: 'super', active: true },
  { email: P.mkt.email, name: P.mkt.name, role: 'staff', active: true });
/* the APM super has no CRM sign-in yet, and his e-mail is a sub's bid-site account (the 1099 superintendent's paperwork); the APM has neither */
putRow('users', 'u_sam', { id: 'u_sam', role: 'sub', approved: true, email: P.supApm.email, name: P.supApm.name, company: 'Sam Super LLC', trades: [] }, { user_id: 'u_sam', email: P.supApm.email });
putRow('jobs', 'J1', { id: 'J1', title: 'Demo Warehouse', status: 'open', visibility: 'private', draft: false, projectType: 'residential', pmId: '', estimatorId: '', createdAt: now }, { job_id: 'J1' });
TOK['tk-own'] = P.own.email; W.ACC[P.own.email] = { pw: 'x', id: 'auth-own' };
const call = async body => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer tk-own' }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };
let r = await call({ action: 'load', keys: ['users', 'jobs'] });
ok(r.code === 200, 'S5 the Owner loads the bid site', r.code);
const SU = (r.b.data && r.b.data.users || []).filter(u => u.role === 'admin');
const byE = e => SU.find(u => u.email === e) || null;
const sid = e => 'st_' + e.split('@')[0];
ok(SU.every(u => u.pick && typeof u.pick.est === 'boolean'), 'S6 every GrayCo person is marked pick.est / pick.pm');
ok(byE(P.supApm.email) && byE(P.supApm.email).pickOnly && byE(P.supApm.email).pick.est && byE(P.supApm.email).pick.pm && byE(P.supApm.email).id === sid(P.supApm.email), 'S7 the new APM super (no sign-in yet, his e-mail a sub\'s account) is listed for both pickers (pick-only)', byE(P.supApm.email));
ok(byE(P.apm.email) && byE(P.apm.email).pick.est && byE(P.apm.email).pick.pm, 'S8 an APM with no bid-site profile is listed for both');
ok(byE(P.est.email).pick.est && !byE(P.est.email).pick.pm && byE(P.pm.email).pick.est && byE(P.pm.email).pick.pm && byE(P.own.email).pick.pm && byE(P.own.email).pick.est, 'S9 the Estimator: estimator only; the PM and the Owner: both');
ok(!byE(P.sup.email).pick.est && byE(P.supFlag.email).pick.est && !byE(P.supFlag.email).pick.pm && !byE(P.off.email).pick.est && !byE(P.off.email).pick.pm && !byE(P.mkt.email).pick.est, 'S10 a super: only with "Can estimate"; the office and marketing in neither picker');
ok(!byE(P.gone.email) && !byE(P.estSup.email) || (byE(P.estSup.email) && !byE(P.estSup.email).pick.pm), 'S11 nobody deactivated is added');
ok(rowData('users/u_sam').role === 'sub' && !DB.sp_rows.some(x => x.collection === 'users' && x.id === sid(P.supApm.email)), 'S12 nothing is written for a pick-only person (the sub account stays a sub\'s)');
const J1 = Object.assign({}, rowData('jobs/J1'));
const save = async x => call({ action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/J1'), x)] });
r = await save({ estimatorId: sid(P.sup.email) });
ok(r.code === 400 && /cannot be the estimator/.test(r.b.error) && rowData('jobs/J1').estimatorId === '', 'S13 server: a plain super as the estimator → refused', r);
r = await save({ pmId: sid(P.est.email) });
ok(r.code === 400 && /cannot be the PM/.test(r.b.error) && rowData('jobs/J1').pmId === '', 'S14 server: a pure estimator as the PM → refused', r);
r = await save({ estimatorId: sid(P.supFlag.email), pmId: sid(P.supApm.email) });
ok(r.code === 200 && rowData('jobs/J1').estimatorId === sid(P.supFlag.email) && rowData('jobs/J1').pmId === sid(P.supApm.email), 'S15 server: the flagged super as the estimator, the APM super as the PM → saved', r);
r = await save({ estimatorId: sid(P.apm.email) });
ok(r.code === 200 && rowData('jobs/J1').estimatorId === sid(P.apm.email), 'S16 server: the APM as the estimator → saved', r);
r = await save({ title: 'Demo Warehouse 2' });
ok(r.code === 200, 'S17 a save that does not change the people is never checked', r);
void J1;

console.log('B. the bid site picker');
const app = fs.readFileSync(path.join(WT, 'subportal-app/src/App.jsx'), 'utf8');
const fm = /function staffPick\(users, kind\) \{[^\n]*\}/.exec(app);
ok(!!fm, 'B1 App.jsx staffPick(users, kind)');
const staffPick = new Function(fm[0] + '; return staffPick;')();
ok(names(staffPick(SU, 'est')) === names(SU.filter(u => u.pick.est)) && names(staffPick(SU, 'pm')) === names(SU.filter(u => u.pick.pm)), 'B2 the bid site\'s Estimator / PM selects list what the server marked');
ok(staffPick(SU, 'est').some(u => u.email === P.supApm.email) && staffPick(SU, 'pm').some(u => u.email === P.supApm.email) && !staffPick(SU, 'pm').some(u => u.email === P.est.email) && !staffPick(SU, 'est').some(u => u.email === P.off.email), 'B3 the APM super in both; the Estimator not a PM; the office not an estimator');
const old = [{ id: 'a', role: 'admin', name: 'X' }, { id: 'b', role: 'sub', name: 'Y' }];
ok(names(staffPick(old, 'est')) === 'X' && !staffPick(SU).some(u => u.pickOnly), 'B4 an older server (no marks) lists every GrayCo person as before; without a kind the pick-only people are left out');
ok((app.match(/staffPick\(users, 'pm'\)/g) || []).length >= 3 && (app.match(/staffPick\(users, 'est'\)/g) || []).length >= 3 && !/users\.filter\(u => u\.role === 'admin'\)\.map/.test(app), 'B5 ✎ Edit Job Details and + New job use it for both selects');
const ix2 = fs.readFileSync(path.join(WT, 'subportal/index.html'), 'utf8'), bm = /assets\/(index-[A-Za-z0-9_-]+\.js)/.exec(ix2);
const bundle = bm ? fs.readFileSync(path.join(WT, 'subportal/assets', bm[1]), 'utf8') : '';
ok(/pickOnly/.test(bundle) && /\.pick\[/.test(bundle), 'B6 the built bid site (subportal/) carries it', bm && bm[1]);

console.log('\nPICKROLES: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
