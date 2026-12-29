// test_POSITIONS0.mjs <worktree> — Phase 0 of docs/POSITIONS-PLAN.md: a SNAPSHOT of every legacy role check, per built-in preset.
//   For each made-up person of posfix.mjs (one per preset + the edge cases), record what today's code answers:
//   SERVER  _lib/staff-role (isAdmin, isOfficeOrAdmin), _lib/office-access.isOfficeRow, _lib/mm.isMarketingRow,
//           gc_can_payroll's rule, _lib/notifyprefs (roleOf + default text / mail / duties), _lib/estimator.isEst,
//           _lib/people (isPm / isApm / isSuper), _lib/emergency (officeOf / mitigationMgrs), _lib/owners.admins,
//           _lib/office-kinds (which approval kinds the office takes — the same for everyone, recorded once).
//   CLIENT  every local definition in index.html of isAdmin / isOffice / isOwner / isMM / isAdminLike / isPM / isPm / isPmRole /
//           isSuper / canMoney / isOwnerUser / isOfficeUser / isAdminUser (≈ 160 distinct definitions), run in a sandbox with the
//           person's sign-in answers and people-list record; keyed by a hash of the definition's text (line numbers move).
//   The answers are compared with tools/tests/fixtures/positions_snapshot.json. A CHANGED answer is a FAIL: a later phase
//   changed who may do what. Definitions added / removed by other work are listed (FAIL only with STRICT=1).
//   UPDATE=1 rewrites the snapshot (do it only on origin/main, never to make a phase pass).
// Usage: node tools/tests/test_POSITIONS0.mjs [worktree]
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import crypto from 'crypto'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
import { FIX, USERS, STAFF, OWNER_ENV_EMAIL } from './posfix.mjs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..')), FN = WT + '/netlify/functions/_lib/';
const SNAP = path.join(HERE, 'fixtures', 'positions_snapshot.json');
process.env.OWNER_EMAILS = OWNER_ENV_EMAIL; delete process.env.LEAD_ADMINS;
let pass = 0, fail = 0, notes = 0;
const ok = (c, m, i) => { if (c) pass++; else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const note = m => { notes++; if (notes <= 40) console.log('  · ' + m); };

/* ── SERVER ── */
const SR = require(FN + 'staff-role.js'), OA = require(FN + 'office-access.js'), MM = require(FN + 'mm.js'), NP = require(FN + 'notifyprefs.js');
const EST = require(FN + 'estimator.js'), PE = require(FN + 'people.js'), EM = require(FN + 'emergency.js'), OW = require(FN + 'owners.js'), OK = require(FN + 'office-kinds.js');
function serverOf(f){
  const who = Object.assign({ ok: true }, f.row, { email: f.email });
  who.office = OA.isOfficeRow(f.row, USERS, f.email);
  const admin = SR.isAdmin(who), owner = OW.admins(USERS, STAFF).some(x => x.email === f.email) && (f.user.payType === 'owner' || /owner/i.test(f.user.title || ''));
  const r = NP.roleOf(Object.assign({}, f.user, { profile: f.row.profile }), f.row.role, owner);
  const dflt = NP.defaults(r, true);
  return {
    'staff-role.isAdmin': admin,
    'staff-role.isOfficeOrAdmin': SR.isOfficeOrAdmin(who),
    'office-access.isOfficeRow': who.office,
    'mm.isMarketingRow': MM.isMarketingRow(f.row),
    'sql.gc_can_payroll': f.row.active !== false && (f.row.role === 'admin' || f.row.payroll === true),
    'sql.gc_is_staff': f.row.active !== false,
    'notifyprefs.roleOf': r,
    'notifyprefs.defaults.text': Object.keys(dflt.text).filter(k => dflt.text[k]).sort().join(','),
    'notifyprefs.defaults.mail': Object.keys(dflt.mail).filter(k => dflt.mail[k]).sort().join(','),
    'notifyprefs.duties': NP.DUTIES.filter(d => d.role === (admin ? 'admin' : who.office ? 'office' : '__')).map(d => d.id).join(','),
    'estimator.isEst': !!EST.isEst({ role: f.user.role, profile: f.row.profile }),
    'people.isPm': PE.isPm(Object.assign({}, f.user, { profile: f.row.profile })),
    'people.isApm': PE.isApm(Object.assign({}, f.user, { profile: f.row.profile })),
    'people.isSuper': PE.isSuper(Object.assign({}, f.user, { profile: f.row.profile })),
    'emergency.officeOf': EM.officeOf(USERS).indexOf(f.email) > -1,
    'emergency.mitigationMgrs': EM.mitigationMgrs(USERS.map(u => u.email === f.email ? Object.assign({}, u, { profile: f.row.profile }) : u)).indexOf(f.email) > -1,
    'owners.admins': OW.admins(USERS, STAFF).some(x => x.email === f.email)
  };
}

/* ── CLIENT ── */
const HTML = fs.readFileSync(WT + '/index.html', 'utf8');
const NAMES = ['isAdmin', 'isOffice', 'isOwner', 'isMM', 'isAdminLike', 'isPM', 'isPm', 'isPmRole', 'isSuper', 'canMoney', 'isOwnerUser', 'isOfficeUser', 'isAdminUser'];
function defEnd(t, i){
  let depth = 0, q = '', started = false;
  for (let j = t.indexOf('{', i); j < t.length; j++) {
    const c = t[j];
    if (q) { if (c === '\\') { j++; continue; } if (c === q) q = ''; continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; continue; }
    if (c === '/' && t[j + 1] === '*') { j = t.indexOf('*/', j + 2) + 1; if (j === 0) return -1; continue; }
    if (c === '/' && t[j + 1] === '/') { j = t.indexOf('\n', j); if (j < 0) return -1; continue; }
    if (c === '{') { depth++; started = true; } else if (c === '}') { depth--; if (started && depth === 0) return j + 1; }
    if (j - i > 4000) return -1;
  }
  return -1;
}
function defs(){
  const out = [];
  const rx = new RegExp('function (' + NAMES.join('|') + ')\\s*\\(', 'g'); let m;
  while ((m = rx.exec(HTML))) {
    const ls = HTML.lastIndexOf('\n', m.index), le = HTML.indexOf('\n', m.index);
    if (le - ls > 3000) continue;                                   /* the compiled bundle: fed by the projected role, not snapshotted here */
    const end = defEnd(HTML, m.index); if (end < 0) continue;
    const text = HTML.slice(m.index, end);
    out.push({ name: m[1], text, hash: crypto.createHash('sha1').update(text).digest('hex').slice(0, 12), line: HTML.slice(0, m.index).split('\n').length });
  }
  return out;
}
function family(t){
  const auth = /__GC_AUTH__|__gcAuthIsAdmin|auth\(\)\.isAdmin|__GC_SEC2?\b|\bP\(\)|\bkit\(\)|\bC\(\)/.test(t), off = /OfficeFull|office/i.test(t), pl = /payType|\.role\b|role\(\)|myRole|user\(\)/.test(t), vas = /_gcVAS/.test(t);
  return [auth ? 'auth' : '', off ? 'office' : '', pl ? 'peoplelist' : '', vas ? 'viewas' : ''].filter(Boolean).join('+') || 'other';
}
function sandbox(f, sv){
  const adm = sv['staff-role.isAdmin'], mkt = sv['mm.isMarketingRow'], off = sv['office-access.isOfficeRow'] && !adm;
  const u = Object.assign({}, f.user), name = u.name, low = v => (v == null ? '' : String(v)).trim().toLowerCase(), str = v => (v == null ? '' : String(v)).trim();
  const ls = { grayco_user: JSON.stringify(u), gc_sec2_access: JSON.stringify({ email: f.email, known: true, admin: adm, payroll: sv['sql.gc_can_payroll'], office: off }) };
  const access = () => ({ known: true, admin: adm, payroll: sv['sql.gc_can_payroll'], office: off, email: f.email });
  const W = {
    __GC_AUTH__: { isAdmin: () => adm, marketing: () => mkt, email: () => f.email }, __gcAuthIsAdmin: () => adm,
    _gcIsOfficeFull: () => off, _gcFullAccess: () => adm || off, _gcVAS: { active: () => false, role: () => '' }, _gcMeNow: u, _crm: { users: USERS },
    __GC_SEC2: { access }, __GC_SEC: { access }, _gcMeUserJSON: () => JSON.stringify(u), _gcMeUser: () => u, meUser: () => u,
    _gcIsOwnerPerson: () => low(u.payType) === 'owner', _gcRoleOf: x => (x || {}).role, document: { documentElement: { classList: { contains: () => false } } }
  };
  W.window = W;
  const me = () => u;
  return Object.assign({}, {
    W, window: W, localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem(){}, removeItem(){} }, sessionStorage: { getItem: () => null },
    s: str, low, arr: v => (Array.isArray(v) ? v : []), txt: x => [x && x.role, x && x.title, x && x.name, x && x.email].map(low).join(' '),
    me, meU: me, meUser: me, myUser: me, meRole: me, mu: me, user: () => u.role, role: () => low(u.role), myRole: () => low(u.role),
    P: () => ({ isAdmin: () => adm }), kit: () => ({ isAdmin: () => adm }), C: () => ({ admin: adm }), auth: () => ({ isAdmin: () => adm }), access,
    realAdmin: () => adm, realAdminV: () => adm, officeVault: () => false, isOwner: () => low(u.payType) === 'owner' || u.role === 'Admin',
    /* the neighbours a local definition calls (each answers from the same person) */
    roleText: x => [x && x.role, x && x.profile, x && x.title].map(low).join(' | '), isAdmin: () => adm, isMM: () => mkt, isOffice: () => off,
    isApm: x => /assistant\s*(pm|project\s*manager)|(^|[^a-z])apm([^a-z]|$)/.test(low((x || u).role)), isOfficeUser: x => /^office/i.test(str((x || u).role)), isPrivileged: () => adm,
    myEmail: () => f.email, seesAll: () => adm || off, viewingAs: () => false, rp: () => f.row, users: () => USERS, userByName: () => u, OFFICE: 'office@grayco-cs.com',
    PM_RX: /project manager|\bpm\b/i, rk: () => ({ 'project manager': 'pm', superintendent: 'super' })[low(u.role)] || '', console: { log(){}, warn(){} }
  });
}
function runDef(d, ctx){
  try {
    const c = vm.createContext(Object.assign({}, ctx));
    const v = vm.runInContext('(function(){ ' + d.text + '\n return ' + d.name + '(me()); })()', c, { timeout: 200 });
    return typeof v === 'boolean' ? v : v == null ? String(v) : typeof v === 'object' ? 'obj' : String(v).slice(0, 40);
  } catch (e) { return 'ERR'; }
}

const server = {}, client = {}, fams = {};
const SV = {}; FIX.forEach(f => { SV[f.id] = server[f.id] = serverOf(f); });
const D = defs();
D.forEach(d => {
  const k = d.name + ':' + d.hash; if (client[k]) return;
  const fam = family(d.text); fams[d.name + ' ' + fam] = (fams[d.name + ' ' + fam] || 0) + 1;
  const ans = {}; FIX.forEach(f => { ans[f.id] = runDef(d, sandbox(f, SV[f.id])); });
  client[k] = { name: d.name, family: fam, line: d.line, answers: ans };
});
const officeKinds = { office: OK.OFFICE_KINDS.slice().sort(), adminOnly: OK.ADMIN_ONLY_KINDS.slice().sort(), adminOnlyRe: String(OK.ADMIN_ONLY_RE) };
const snapNow = { version: 1, fixtures: FIX.map(f => f.id), server, officeKinds, client };

console.log('== Phase 0: legacy snapshot — ' + FIX.length + ' people × ' + Object.keys(server[FIX[0].id]).length + ' server checks; ' + D.length + ' client definitions (' + Object.keys(client).length + ' distinct)');
Object.keys(fams).sort().forEach(k => console.log('   ' + k + ': ' + fams[k]));
if (process.env.UPDATE === '1') {
  fs.mkdirSync(path.dirname(SNAP), { recursive: true });
  fs.writeFileSync(SNAP, JSON.stringify(snapNow, null, 1) + '\n');
  console.log('snapshot written: ' + path.relative(WT, SNAP));
  process.exit(0);
}
const G = JSON.parse(fs.readFileSync(SNAP, 'utf8'));
/* answers changed on purpose after the snapshot (patch OWNWEEK, owner 12/9, _lib/notifyprefs.js roleOf / defaults): the Superintendent, the
   Mitigation Manager and the Marketing Manager get their position's alerts instead of "every e-mail list"; an owner's emergency TEXT default is gone */
const DECIDED = {
  'owner · notifyprefs.defaults.text': 'newAll,on',
  'inactive_admin · notifyprefs.defaults.text': 'newAll,on',
  'mitigation_manager · notifyprefs.roleOf': 'mitigation',
  'mitigation_manager · notifyprefs.defaults.text': 'emerg,newMine,on',
  'mitigation_manager · notifyprefs.defaults.mail': 'approvals,assigned,emerg,routed',
  'superintendent · notifyprefs.roleOf': 'super',
  'superintendent · notifyprefs.defaults.text': 'newMine,on',
  'superintendent · notifyprefs.defaults.mail': 'approvals,assigned,routed',
  'marketing_manager · notifyprefs.roleOf': 'marketing',
  'marketing_manager · notifyprefs.defaults.mail': 'approvals,routed'
};
console.log('== server');
G.fixtures.forEach(id => {
  if (!server[id]) { ok(false, 'fixture ' + id + ' is gone'); return; }
  Object.keys(G.server[id]).forEach(k => { const want = DECIDED[id + ' · ' + k] !== undefined ? DECIDED[id + ' · ' + k] : G.server[id][k];
    ok(JSON.stringify(server[id][k]) === JSON.stringify(want), id + ' · ' + k + (want === G.server[id][k] ? ' unchanged' : ' = the owner\'s 12/9 rule (OWNWEEK)'), { want, now: server[id][k] }); });
});
/* approval kinds added on purpose after the snapshot — each with its patch / owner date (see _lib/office-kinds.js). Any other kind added, moved or lost is a FAIL */
const KINDS_ADDED = {
  office: ['pchoice_submit' /* PORTALCHOICES */, 'lead_good_text', 'customer_welcome' /* APPRINBOX, owner 12/13 */, 'pay_draft', 'pay_week' /* PAYWEEKLY, owner 12/28; Admin only by its name, see isAdminOnly */, 'clockout_review' /* PAYREVIEW, owner 12/14 */, 'dup_review' /* NODUPES, owner 12/17 */],
  adminOnly: ['lead_source', 'lead_source_adj' /* LEADSRC: the owner's lead-source decisions */] };
const kindsWant = { office: G.officeKinds.office.concat(KINDS_ADDED.office).sort(), adminOnly: G.officeKinds.adminOnly.concat(KINDS_ADDED.adminOnly).sort(), adminOnlyRe: G.officeKinds.adminOnlyRe };
ok(JSON.stringify(officeKinds) === JSON.stringify(kindsWant), 'office-kinds lists = the snapshot + the kinds added on purpose', officeKinds);
console.log('== client');
let same = 0, gone = 0, added = 0;
Object.keys(G.client).forEach(k => {
  const was = G.client[k], now = client[k];
  if (!now) { gone++; note('definition no longer in index.html: ' + k + ' (was line ' + was.line + ', ' + was.family + ')'); if (process.env.STRICT === '1') ok(false, 'definition removed ' + k); return; }
  same++;
  G.fixtures.forEach(id => ok(now.answers[id] === was.answers[id], k + ' (line ' + now.line + ') answers the same for ' + id, { was: was.answers[id], now: now.answers[id] }));
});
Object.keys(client).forEach(k => { if (!G.client[k]) { added++; note('new definition: ' + k + ' line ' + client[k].line + ' (' + client[k].family + ')'); if (process.env.STRICT === '1') ok(false, 'definition added ' + k); } });
console.log('   ' + same + ' definitions compared, ' + gone + ' gone, ' + added + ' new');
console.log('\n' + pass + ' passed, ' + fail + ' failed' + (notes ? ' (' + notes + ' notes)' : ''));
process.exit(fail ? 1 : 0);
