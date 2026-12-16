// test_ROLEADMIN_fn.mjs [build-dir] — patch ROLEADMIN, the server side (owner 12/10, ⚙ Admin → 👥 Team roles: "also create roles in
// this and orders of operation/importance if i need to from here"). Node only; made-up people; nothing is read from or written to
// any live service (the gc_roles doc is built here and handed to the helpers).
//   S1 create a role "works like PM" (the Admin's change passes the guard), assign it → the PM gates pass, the admin gates fail
//   S2 a record whose role holds the created NAME reads as its base once the roles are known; before that it fails closed
//   S3 a non-admin can't create / rename / reorder; Admin / Owner are never a base; the base never changes; never deleted
//   S4 the server rejects an escalation attempt: a tampered gc_roles (base Admin, an "owner" name, a built-in's name) is dropped,
//      and no gate ever reads it as an admin
//   S5 archive is blocked while the role is assigned; allowed once nobody has it
//   S6 order of importance: nothing reads it until saved (today's order), then the rank decides (role holders on the server:
//      the call order's mitigation slot); per-role / order merge keeps both sides; the order guard
//   S7 the page carries roles.js word for word; the patch re-run is a no-op; the gates call roles.js; no pop-ups / navy / names
// Usage: timeout 900 node tools/tests/test_ROLEADMIN_fn.mjs [build-dir]
import path from 'path'; import fs from 'fs'; import os from 'os'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const require = createRequire(import.meta.url);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const FN = path.join(BUILD, 'netlify/functions');
const RL = require(path.join(FN, '_lib/roles.js'));
const ADMIN = { admin: true }, STAFF = { admin: false };
const T0 = '2026-12-10T10:00:00.000Z';
const empty = RL.normDoc(null);

/* ═════ S1. create "works like PM", assign it ═════ */
const coord = { id: 'r_field_coordinator_ab12', name: 'Field Coordinator', base: 'Project Manager', canPm: true, createdBy: 'test', createdAt: T0, updatedAt: T0, rev: 'x1' };
const doc1 = { v: 1, roles: { [coord.id]: coord }, order: { list: [] } };
ok('S1 an Admin creates "Field Coordinator" — works like Project Manager (the guard passes)', RL.guardChange(ADMIN, empty, doc1, []) === '', RL.guardChange(ADMIN, empty, doc1, []));
RL.remember(doc1);
const amy = { id: 'u2', name: 'Amy Coord', email: 'acoord@example.com', role: 'Project Manager', roleId: coord.id, active: true };
const amyByName = { id: 'u3', name: 'Ann Typed', email: 'atyped@example.com', role: 'Field Coordinator', active: true };
const pat = { id: 'u4', name: 'Pat Pm', email: 'ppm@example.com', role: 'Project Manager', active: true };
ok('S1 the person shows the created name, keeps the base role for every check', RL.labelOf(amy) === 'Field Coordinator' && RL.roleOf(amy) === 'Project Manager' && RL.flagOf(amy, 'canPm') && !RL.flagOf(amy, 'canEstimate'), { l: RL.labelOf(amy), r: RL.roleOf(amy) });
const WE = require(path.join(FN, '_lib/welcome.js'));
const PL = require(path.join(FN, '_lib/plan.js'));
const MS = require(path.join(FN, '_lib/myscope.js'));
const NP = require(path.join(FN, '_lib/notifyprefs.js'));
const PT = require(path.join(FN, '_lib/pmtext.js'));
const pmGates = u => ({ welcome: WE.canSend({ role: u.role }), plan: (PL.people({ users: [u], staff: [] }, { owners: [] })[0] || {}).roles, myscope: MS.person({ email: u.email, role: RL.roleOf(u) }, {}, []).family, np: NP.roleOf({ role: RL.roleOf(u) }, 'staff', false), file: PT.canFile({ role: RL.roleOf(u) }) });
const g1 = pmGates(amy);
ok('S1 the PM gates pass (welcome sender, the daily plan\'s PM, my scope = PM family, PM alert defaults, PMTEXT filing)', g1.welcome && g1.plan.pm && g1.myscope === 'pm' && g1.np === 'pm' && g1.file, g1);
ok('S1 the admin gates fail (plan admin / money, notifyprefs owner / admin, no office)', !g1.plan.admin && !g1.plan.office && !(PL.people({ users: [amy], staff: [] }, { owners: [] })[0] || {}).money && !/owner|admin|office/.test(g1.np), g1);
const C = require(path.join(FN, '_lib/positions-core.js'));
ok('S1 positions: the person derives the PM preset (staff tier), not an admin', (() => { const d = C.derive({ ok: true, active: true, role: 'staff', profile: '', payroll: false, peopleRole: RL.roleOf(amy), email: amy.email }); return d.preset === 'pm' && d.tier === 'staff' && !C.isAdmin({ peopleRole: RL.roleOf(amy) }); })());

/* ═════ S2. a record that holds the created NAME ═════ */
const g2 = pmGates(amyByName);
ok('S2 role "Field Coordinator" (the created name) reads as Project Manager: the PM gates pass, the admin gates fail', g2.welcome && g2.plan.pm && !g2.plan.admin && g2.myscope === 'pm', g2);
ok('S2 every role gate the APM map lists calls roles.js (plan, poguard, smsalert, welcome, subportal, send-email, field-auto, auto-emails, appr-away)',
  ['_lib/plan.js', '_lib/poguard.js', '_lib/smsalert.js', '_lib/welcome.js', 'subportal.js', 'send-email.js', 'field-auto.js', 'auto-emails.js', 'appr-away.js'].every(f => /roles\.js'\)\.gateText\(/.test(fs.readFileSync(path.join(FN, f), 'utf8'))));
const FA = require(path.join(FN, 'field-auto.js'))._test;
FA.D.staff = async () => [];
const sup = { id: 'r_site_lead_cd34', name: 'Site Lead', base: 'Superintendent', createdAt: T0, updatedAt: T0, rev: 'y' };
const dataS = { users: [{ name: 'Sid Site', email: 'ssite@example.com', role: 'Site Lead', active: true }, { name: 'Ann Typed', email: 'atyped@example.com', role: 'Field Coordinator', active: true }], gc_roles: { v: 1, roles: { [sup.id]: sup, [coord.id]: coord } } };
const sups = (await FA.supers(dataS)).map(x => x.email);
ok('S2 field dispatch to supers: "Site Lead" (works like Superintendent) is a super; the PM-based role is not', sups.includes('ssite@example.com') && !sups.includes('atyped@example.com'), sups);
RL._reset();
const cold = { welcome: WE.canSend({ role: 'Field Coordinator' }), plan: PL.people({ users: [amyByName], staff: [] }, { owners: [] })[0].roles };
ok('S2 roles not loaded yet: the created name passes no gate (fails closed — never more)', !cold.welcome && !cold.plan.pm && !cold.plan.admin && !cold.plan.office, cold);
ok('S2 portal.js reads gc_roles with the CRM\'s records and warms roles.js', /'gc_roles'/.test(fs.readFileSync(path.join(FN, 'portal.js'), 'utf8')) && /roles\.js'\)\.remember\(out\[k\]\)/.test(fs.readFileSync(path.join(FN, 'portal.js'), 'utf8')));
RL.remember(doc1);

/* ═════ S3. who may change roles ═════ */
ok('S3 a non-admin can\'t create a role', /Only an Admin/.test(RL.guardChange(STAFF, empty, doc1, [])));
ok('S3 … nor reorder, nor with no sign-in', /Only an Admin/.test(RL.guardChange(STAFF, doc1, Object.assign({}, doc1, { order: { list: ['Estimator', 'Admin'] } }), [])) && /Only an Admin/.test(RL.guardChange(null, empty, doc1, [])));
const mk = (o) => ({ v: 1, roles: { [o.id]: Object.assign({ createdAt: T0, updatedAt: T0 }, o) }, order: { list: [] } });
ok('S3 Admin / Owner are never a base — even for an Admin', /never Admin or Owner/.test(RL.guardChange(ADMIN, empty, mk({ id: 'r_ops_boss', name: 'Ops Boss', base: 'Admin' }), [])) && /never Admin or Owner/.test(RL.guardChange(ADMIN, empty, mk({ id: 'r_ops_boss', name: 'Ops Boss', base: 'Owner' }), [])) && /never Admin or Owner/.test(RL.guardChange(ADMIN, empty, mk({ id: 'r_x', name: 'Helper', base: 'Wizard' }), [])));
ok('S3 a name that says Admin / Owner / payroll, a built-in\'s name, or another role\'s words is refused', ['Office Admin Helper', 'Junior Owner', 'Payroll Clerk'].every(n => /never says Admin/.test(RL.guardChange(ADMIN, empty, mk({ id: 'r_y', name: n, base: 'Office Manager' }), [])))
  && /built-in role already/.test(RL.guardChange(ADMIN, empty, mk({ id: 'r_y', name: 'Project Manager', base: 'Estimator' }), [])) && /says “Estimator”/.test(RL.guardChange(ADMIN, empty, mk({ id: 'r_y', name: 'Lead Estimator', base: 'Project Manager' }), [])));
const rebase = JSON.parse(JSON.stringify(doc1)); rebase.roles[coord.id].base = 'Office Manager';
ok('S3 what a role works like never changes (make a new role instead)', /never changes/.test(RL.guardChange(ADMIN, doc1, rebase, [])));
ok('S3 roles are archived, never deleted', /never deleted/.test(RL.guardChange(ADMIN, doc1, empty, [])));
const ren = JSON.parse(JSON.stringify(doc1)); ren.roles[coord.id].name = 'Project Coordinator';
ok('S3 an Admin renames a role', RL.guardChange(ADMIN, doc1, ren, [amy]) === '' && RL.guardChange(STAFF, doc1, ren, [amy]) !== '');

/* ═════ S4. escalation through a tampered gc_roles ═════ */
const tamper = { v: 1, roles: {
  r_ops_boss: { id: 'r_ops_boss', name: 'Ops Boss', base: 'Admin', createdAt: T0, updatedAt: T0 },
  r_site_owner: { id: 'r_site_owner', name: 'Site Owner', base: 'Project Manager', createdAt: T0, updatedAt: T0 },
  r_twin: { id: 'r_twin', name: 'Office', base: 'Estimator', createdAt: T0, updatedAt: T0 },
  'bad id': { id: 'bad id', name: 'Weird', base: 'Estimator', createdAt: T0, updatedAt: T0 },
  [coord.id]: coord }, order: { list: [] } };
const cl = RL.clean(tamper);
ok('S4 the server drops a tampered role: base Admin, an "Owner" name, a built-in\'s name, a made-up id', Object.keys(cl.roles).join() === coord.id, Object.keys(cl.roles));
RL.remember(tamper);
const boss = { name: 'Bo Boss', email: 'bboss@example.com', role: 'Ops Boss', roleId: 'r_ops_boss', active: true };
const pb = PL.people({ users: [boss], staff: [] }, { owners: [] })[0];
ok('S4 a person on the tampered "works like Admin" role is never an admin (plan admin / money, notifyprefs, positions, send-email\'s sender list words)', RL.gateText('Ops Boss') === 'Ops Boss' && !pb.roles.admin && !pb.money && !/owner|admin/.test(NP.roleOf({ role: RL.roleOf(boss) }, 'staff', false)) && !C.isAdmin({ peopleRole: RL.roleOf(boss) }) && !/admin|owner/i.test(RL.roleOf(boss)), { pb: pb.roles, np: NP.roleOf({ role: RL.roleOf(boss) }, 'staff', false) });
ok('S4 the same edit through the guard is refused (works like Admin / name says Owner)', /never Admin or Owner/.test(RL.guardChange(ADMIN, doc1, tamper, [])) || /never says Admin/.test(RL.guardChange(ADMIN, doc1, tamper, [])));
const esc1 = JSON.parse(JSON.stringify(doc1)); esc1.roles[coord.id].base = 'Admin';
ok('S4 turning an existing role into an Admin one is refused (base never changes), and the server never reads it so', /never changes/.test(RL.guardChange(ADMIN, doc1, esc1, [])) && !RL.clean(esc1).roles[coord.id]);
RL.remember(doc1);

/* ═════ S5. archive ═════ */
const arch = JSON.parse(JSON.stringify(doc1)); arch.roles[coord.id].archived = true;
const why = RL.guardChange(ADMIN, doc1, arch, [amy, pat]);
ok('S5 archive is blocked while someone has the role (names who)', /1 person still has this role \(Amy Coord\)/.test(why), why);
ok('S5 … a person who left does not block it; nobody has it → archived', RL.guardChange(ADMIN, doc1, arch, [Object.assign({}, amy, { active: false }), pat]) === '' && RL.guardChange(ADMIN, doc1, arch, [pat]) === '');
ok('S5 a person whose role was changed away (role ≠ the base) no longer counts as having it', RL.holders(doc1, [Object.assign({}, amy, { role: 'Estimator' })], coord.id).length === 0 && RL.labelOf(Object.assign({}, amy, { role: 'Estimator' })) === 'Estimator');

/* ═════ S6. order of importance ═════ */
const o0 = RL.order(doc1);
ok('S6 the default order: today\'s built-in order, a created role right after its base', o0.slice(0, 3).join('|') === 'Admin|Project Manager|' + coord.id && o0.length === RL.BUILTIN.length + 1, o0);
const ppl = [pat, amy];
ok('S6 nothing reads the rank until an Admin saves one (cmp 0, the list kept as it is)', !RL.ordered(doc1) && RL.cmp(doc1)(pat, amy) === 0 && RL.sortPeople(ppl, doc1) === ppl);
const moved = JSON.parse(JSON.stringify(doc1)); moved.order = { list: [coord.id].concat(o0.filter(k => k !== coord.id)), updatedAt: '2026-12-10T11:00:00.000Z', rev: 'o1' };
ok('S6 an Admin\'s reorder passes the guard; a non-admin\'s does not; an unknown key is refused', RL.guardChange(ADMIN, doc1, moved, []) === '' && /Only an Admin/.test(RL.guardChange(STAFF, doc1, moved, []))
  && /does not know/.test(RL.guardChange(ADMIN, doc1, Object.assign({}, moved, { order: { list: ['Wizard'] } }), [])));
ok('S6 saved: the created role ranks first, then the list follows the rank (stable)', RL.ordered(moved) && RL.rankOf(amy, moved) === 0 && RL.rankOf(pat, moved) === 2 && RL.sortPeople(ppl, moved)[0] === amy);
const CO = require(path.join(FN, '_lib/callorder.js'));
const mit = { id: 'r_drying_lead_ef56', name: 'Drying Lead', base: 'Mitigation', createdAt: T0, updatedAt: T0, rev: 'm' };
const mUsers = [{ id: 'm1', name: 'Mo Mit', email: 'mmit@example.com', role: 'Mitigation', title: 'Mitigation Manager', phone: '9015550101', active: true },
  { id: 'm2', name: 'Dee Dry', email: 'ddry@example.com', role: 'Mitigation', roleId: mit.id, title: 'Mitigation lead', phone: '9015550102', active: true }];
const mDoc = { v: 1, roles: { [mit.id]: mit }, order: { list: [] } };
const slot = x => CO.slotNumber({ on: true, kind: 'mitigation' }, { users: mUsers, gc_roles: x }).name;
const mDoc2 = JSON.parse(JSON.stringify(mDoc)); mDoc2.order = { list: [mit.id, 'Mitigation'], updatedAt: T0, rev: 'o' };
ok('S6 the call order\'s mitigation slot: the first in the list until an order is saved, then the higher role ("Drying Lead" above Mitigation)', slot(mDoc) === 'Mo Mit' && slot(mDoc2) === 'Dee Dry', [slot(mDoc), slot(mDoc2)]);
const other = { id: 'r_pc_9a9a', name: 'Project Coordinator', base: 'Project Manager', createdAt: '2026-12-10T12:00:00.000Z', updatedAt: '2026-12-10T12:00:00.000Z', rev: 'p' };
const side = JSON.parse(JSON.stringify(doc1)); side.roles[other.id] = other;
const merged = RL.mergeDocs(side, moved);
ok('S6 merge: two Admins\' changes both stay (a new role here, a reorder there); the newer order wins', !!merged.roles[other.id] && !!merged.roles[coord.id] && merged.order.list[0] === coord.id && RL.order(merged).indexOf(other.id) > -1, merged);

/* ═════ S7. the page ═════ */
const HTML = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const lib = fs.readFileSync(path.join(FN, '_lib/roles.js'), 'utf8').replace(/\n$/, '');
const a = HTML.indexOf('/* ── roles.js (begin) ── */\n'), b = HTML.indexOf('\n/* ── roles.js (end) ── */');
ok('S7 the page\'s roles.js is the server\'s, word for word', a > 0 && b > a && HTML.slice(a + '/* ── roles.js (begin) ── */\n'.length, b) === lib);
const blk = (HTML.match(/<script id="gc-patch-roleadmin">[\s\S]*?<\/script>/) || [''])[0];
ok('S7 the block: no alert() / confirm() / prompt(), no navy, no model names, never a person\'s name', blk.length > 5000 && !/\balert\(|\bconfirm\(|\bprompt\(/.test(blk) && !/#0f2440|#0a1628|#1e3a8a|#172554|navy/i.test(blk)
  && !/\b(claude|opus|sonnet|haiku|gpt-?\d)\b/i.test(blk) && !/\b(Juan|Wesley|Nick|Glenn|Steven|Brittany|Malcolm)\b/.test(blk));
ok('S7 the SEC2 list makes gc_roles admin-written on the page; docs/roles.sql does it in the database', /'gc_reassign_log', 'gc_roles'[,\]]/.test(HTML) /* later patches (bid fit, cost codes) add keys after it */ && /adminwrite/.test(fs.readFileSync(path.join(BUILD, 'docs/roles.sql'), 'utf8')));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'roleadmin-')); const f = path.join(tmp, 'index.html'); fs.copyFileSync(path.join(BUILD, 'index.html'), f);
const out = execFileSync('python3', [path.join(BUILD, 'tools', 'patch_ROLEADMIN.py'), f], { encoding: 'utf8' });
ok('S7 the patch re-run says "already patched" and changes nothing', /already patched/.test(out) && fs.readFileSync(f, 'utf8') === HTML, out);
fs.rmSync(tmp, { recursive: true, force: true });

const pass = R.filter(Boolean).length;
console.log((pass === R.length ? '' : 'FAILED ') + 'ROLEADMIN_fn ' + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
