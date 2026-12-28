// test_POSACCESS.mjs <worktree> — Phase 1 of docs/POSITIONS-PLAN.md: capabilities DERIVED from today's fields, zero behavior change.
//   A. netlify/functions/_lib/positions-core.js matches docs/positions-catalog.json (capability list, owner-only, never-grantable, presets).
//   B. the owner-only rules hold in every preset.
//   C. derive() for every made-up person of posfix.mjs gives the expected preset / tier, and AGREES with today's checks
//      (the Phase 0 snapshot): legacy.admin ⇔ staff-role.isAdmin; the office ⇔ isOfficeOrAdmin and not admin;
//      payroll.prepare ⇔ gc_can_payroll; restricted ⇔ mm.isMarketingRow; nobody inactive gets anything.
//   D. _lib/access.js staff(event) with a mocked Supabase: the gcStaffAuth answers (401 / 403 / 503 / STAFF_EMAILS) + the position.
//   E. index.html: the POSACCESS block is there once, carries positions-core.js verbatim, and tools/patch_POSACCESS.py is idempotent.
//   F. the page's GC.can() (the block run in a sandbox with each person's sign-in answers) equals the server's derive().
//   G. nothing in the page reads GC.can / _gcPos yet (zero behavior change).
// Usage: node tools/tests/test_POSACCESS.mjs [worktree]
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import os from 'os'; import { execFileSync } from 'child_process'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
import { FIX, USERS, STAFF, OWNER_ENV_EMAIL } from './posfix.mjs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..')), FN = WT + '/netlify/functions/_lib/';
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-test'; process.env.SUPABASE_ANON_KEY = 'anon-test';
process.env.OWNER_EMAILS = OWNER_ENV_EMAIL; delete process.env.LEAD_ADMINS; delete process.env.STAFF_EMAILS; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
let pass = 0, fail = 0;
const ok = (c, m, i) => { if (c) { pass++; if (process.env.VERBOSE) console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
const section = t => console.log('== ' + t);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const CORE = require(FN + 'positions-core.js');
const A = require(FN + 'access.js');
const CAT = JSON.parse(fs.readFileSync(WT + '/docs/positions-catalog.json', 'utf8'));
const SR = require(FN + 'staff-role.js'), OA = require(FN + 'office-access.js'), MM = require(FN + 'mm.js');

section('A. core = catalog');
ok(eq(CORE.CAPS, CAT.capabilities.map(c => c.id)), 'capability list identical (' + CORE.CAPS.length + ')');
ok(eq(CORE.OWNER_ONLY, CAT.capabilities.filter(c => c.owner_only).map(c => c.id)), 'owner-only list identical');
ok(eq(CORE.NEVER_GRANTABLE, CAT.capabilities.filter(c => c.never_grantable).map(c => c.id)), 'never-grantable list identical');
ok(eq(Object.keys(CORE.PRESETS), CAT.presets.map(p => p.id)), 'the same ' + CAT.presets.length + ' presets');
CAT.presets.forEach(p => {
  const c = CORE.PRESETS[p.id] || {};
  ok(eq(c.caps, p.caps) && eq(c.scope, p.scope) && eq(c.slots, p.slots_eligible) && c.acts_as === p.acts_as && c.title === p.title && (c.audience || '') === (p.audience || ''), 'preset ' + p.id + ' identical');
  ok(p.caps.every(x => CORE.CAPS.indexOf(x) > -1), 'preset ' + p.id + ': every cap is in the catalog');
});
ok(CORE.BASE.every(x => CORE.CAPS.indexOf(x) > -1), 'the base staff caps are in the catalog');
ok(new Set(CORE.CAPS).size === CORE.CAPS.length, 'no capability listed twice');

section('B. owner-only rules');
Object.keys(CORE.PRESETS).forEach(id => {
  const caps = CORE.PRESETS[id].caps;
  ok(caps.indexOf('audit.purge') < 0, id + ': nobody gets audit.purge');
  if (id !== 'owner') {
    ok(CORE.NEVER_GRANTABLE.every(x => caps.indexOf(x) < 0), id + ': no never-grantable cap');
    const oo = CORE.OWNER_ONLY.filter(x => caps.indexOf(x) > -1);
    ok(oo.length === 0 || (/^(office|bookkeeper)/.test(id) && eq(oo, ['money.bank'])), id + ': no owner-only cap (the office / bookkeeper keep money.bank until Phase 3)', oo);
  }
  if (['owner', 'executive'].indexOf(id) < 0) ok(caps.indexOf('legacy.admin') < 0, id + ': not legacy.admin');
});
ok(CORE.PRESETS.marketing_manager.audience === 'restricted', 'Marketing Manager is the restricted audience');

section('C. derive() = the preset, and agrees with today\'s checks');
const ctxOf = f => Object.assign({}, f.ctx);
FIX.forEach(f => {
  const d = A.fromRow(f.row, USERS, f.email, ctxOf(f));
  ok(d.preset === (f.want || '') || (!f.want && !d.ok), f.id + ': preset ' + (f.want || '(none)'), d.preset);
  ok(d.tier === f.tier, f.id + ': tier ' + f.tier, d.tier);
  if (f.want && f.want !== 'staff') {
    const want = CORE.PRESETS[f.want].caps.concat(f.extra || []).filter((x, i, a) => a.indexOf(x) === i).sort();
    ok(eq(d.caps, want), f.id + ': caps = the preset' + (f.extra ? ' + ' + f.extra.join(',') : ''), { more: d.caps.filter(x => want.indexOf(x) < 0), less: want.filter(x => d.caps.indexOf(x) < 0) });
  }
  if (f.want === 'staff') ok(eq(d.caps, CORE.BASE.slice().sort()), f.id + ': caps = the base staff caps');
  const who = Object.assign({ ok: true }, f.row, { email: f.email }); who.office = OA.isOfficeRow(f.row, USERS, f.email);
  const admin = SR.isAdmin(who), office = SR.isOfficeOrAdmin(who) && !admin, mkt = MM.isMarketingRow(f.row);
  ok(CORE.can(d, 'legacy.admin') === admin, f.id + ': legacy.admin ⇔ staff-role.isAdmin (' + admin + ')');
  ok((CORE.can(d, 'legacy.fullaccess') && !CORE.can(d, 'legacy.admin')) === office, f.id + ': the office ⇔ isOfficeOrAdmin and not admin (' + office + ')');
  ok(CORE.can(d, 'payroll.prepare') === (f.row.active !== false && (admin || f.row.payroll === true)), f.id + ': payroll.prepare ⇔ gc_can_payroll');
  ok((d.audience === 'restricted') === mkt, f.id + ': restricted ⇔ mm.isMarketingRow (' + mkt + ')');
  ok(d.ok === (f.row.active !== false || mkt), f.id + ': has caps ⇔ active staff or the Marketing Manager');
});
const snap = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'positions_snapshot.json'), 'utf8'));
FIX.forEach(f => { const g = snap.server[f.id]; if (!g) return; const d = A.fromRow(f.row, USERS, f.email, ctxOf(f)); ok(CORE.can(d, 'legacy.admin') === g['staff-role.isAdmin'], f.id + ': matches the Phase 0 snapshot (admin)'); });
ok(CORE.derive({}).ok === true && CORE.derive({ ok: false }).ok === false && CORE.derive(null).preset === 'staff', 'derive() never throws on odd input');
ok(CORE.derive({ active: true, role: 'staff', peopleRole: 'Admin', payType: 'owner', email: 'x' + '@example.test' }).caps.indexOf('legacy.admin') < 0, 'the people list alone never makes an admin');
ok(CORE.derive({ active: true, role: 'staff', peopleRole: 'Marketing Manager', email: 'y' + '@example.test' }).audience === 'staff', 'a people-list title alone never makes the restricted profile');

section('D. access.staff(event)');
let STAFF_DOWN = false, KV = { users: JSON.stringify(USERS), gc_senior_pm: JSON.stringify({ email: FIX.find(f => f.id === 'senior_pm').email }) };
const byEmail = {}; STAFF.forEach(r => { byEmail[r.email] = r; });
function res(status, body){ const t = JSON.stringify(body); return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(t), text: async () => t }; }
global.fetch = async function(url, opts){
  const u = new URL(String(url)); const h = (opts && opts.headers) || {}; const auth = String(h.Authorization || '');
  if (u.pathname === '/auth/v1/user') { const e = auth.replace(/^Bearer tok-/, ''); return /@/.test(e) ? res(200, { id: 'id-' + e, email: e }) : res(401, { msg: 'JWT expired' }); }
  if (u.pathname === '/rest/v1/gc_staff') { if (STAFF_DOWN) return res(503, {}); const e = decodeURIComponent((u.searchParams.get('email') || '').replace(/^eq\./, '')); return res(200, byEmail[e] ? [byEmail[e]] : []); }
  if (u.pathname === '/rest/v1/gc_kv') { const k = decodeURIComponent((u.searchParams.get('key') || '').replace(/^eq\./, '')); return res(200, k in KV ? [{ key: k, value: KV[k] }] : []); }
  return res(404, {});
};
const ev = tok => ({ headers: tok ? { Authorization: 'Bearer ' + tok } : {} });
for (const f of FIX) {
  if (f.ctx.team) KV.gc_team_settings = JSON.stringify(f.ctx.team); else delete KV.gc_team_settings;
  const w = await A.staff(ev('tok-' + f.email), { allowRestricted: true, seats: true });
  if (f.row.active === false && f.want !== 'marketing_manager') { ok(!w.ok && w.statusCode === 403, f.id + ': refused (inactive)'); continue; }
  const d = A.fromRow(f.row, USERS, f.email, { seniorSetting: KV.gc_senior_pm, team: f.ctx.team || null });
  ok(w.ok && w.preset === d.preset && eq(w.caps, d.caps), f.id + ': staff() → ' + d.preset, { got: w.preset });
  ok(w.email === f.email && w.name === f.row.name && w.userId === 'id-' + f.email, f.id + ': the gcStaffAuth fields');
  ok(w.admin === SR.isAdmin(Object.assign({ ok: true }, f.row)), f.id + ': who.admin as staff-role');
}
const mm = FIX.find(f => f.id === 'marketing_manager');
let w = await A.staff(ev('tok-' + mm.email)); ok(!w.ok && w.statusCode === 403, 'the Marketing Manager is refused by default (as gcStaffAuth)');
w = await A.staff(ev('tok-' + mm.email), { allowRestricted: true }); ok(w.ok && w.role === 'marketing' && w.marketing === true, 'allowRestricted: the Marketing Manager passes (as mm.orStaff)');
w = await A.staff(ev('')); ok(!w.ok && w.statusCode === 401, 'no token → 401');
w = await A.staff(ev('tok-expired')); ok(!w.ok && w.statusCode === 401, 'expired token → 401');
w = await A.staff(ev('tok-stranger@example.test')); ok(!w.ok && w.statusCode === 403, 'not on the staff list → 403');
STAFF_DOWN = true; process.env.STAFF_EMAILS = 'listed@example.test';
w = await A.staff(ev('tok-listed@example.test')); ok(!w.ok && w.statusCode === 503, 'staff list unreadable → try again (503), also for a STAFF_EMAILS address (DOORGUARD)');
w = await A.staff(ev('tok-stranger@example.test')); ok(!w.ok && w.statusCode === 503, 'staff list unreadable, anybody else → try again (503), never in');
STAFF_DOWN = false; delete process.env.STAFF_EMAILS;
const sp = FIX.find(f => f.id === 'senior_pm');
w = await A.staff(ev('tok-' + sp.email)); ok(w.ok && w.preset === 'pm', 'seats are read only when asked (seats: false → pm)');
w = await A.staff(ev('tok-' + sp.email), { seats: true }); ok(w.ok && w.preset === 'senior_pm' && w.slots.indexOf('senior_pm') > -1, 'seats: true → senior_pm');
ok(A.can(w, 'approvals.pmstep') && !A.can(w, 'payroll.prepare') && !A.can(null, 'x'), 'can()');
const dn = A.deny(w, 'payroll.prepare'); ok(dn.statusCode === 403 && /payroll\.prepare/.test(dn.body), 'deny() → 403 naming the capability');

section('E. index.html block + patch idempotent');
const HTML = fs.readFileSync(WT + '/index.html', 'utf8');
const core = fs.readFileSync(FN + 'positions-core.js', 'utf8').replace(/\n+$/, '');
ok((HTML.match(/<script id="gc-patch-posaccess">/g) || []).length === 1, 'the block is there once');
const blk = (/<script id="gc-patch-posaccess">([\s\S]*?)<\/script>/.exec(HTML) || [])[1] || '';
ok(blk.indexOf(core) > -1, 'the block carries positions-core.js verbatim');
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'posacc-'));
try {
  const mb = execFileSync('git', ['-C', WT, 'merge-base', 'HEAD', 'origin/main']).toString().trim();   /* the main this branch sits on */
  const base = execFileSync('git', ['-C', WT, 'show', mb + ':index.html'], { maxBuffer: 1 << 30 }).toString();
  if (base.indexOf('__GC_PATCH_POSACCESS__') < 0) {
    fs.writeFileSync(tmp + '/index.html', base);
    const r1 = execFileSync('python3', [WT + '/tools/patch_POSACCESS.py', tmp + '/index.html']).toString();
    const r2 = execFileSync('python3', [WT + '/tools/patch_POSACCESS.py', tmp + '/index.html']).toString();
    ok(/applied/.test(r1) && /already patched/.test(r2), 'patch: applied, then "already patched"', [r1, r2]);
    ok(fs.readFileSync(tmp + '/index.html', 'utf8') === HTML, 'patching main (the merge base) gives exactly this index.html');
  } else ok(true, 'origin/main already has the block');
} catch (e) { ok(false, 'patch run', String(e.message || e).slice(0, 300)); }
fs.rmSync(tmp, { recursive: true, force: true });

section('F. the page\'s GC.can() = the server\'s derive()');
function pageFor(f, d){
  const admin = CORE.can(d, 'legacy.admin'), office = CORE.can(d, 'legacy.fullaccess') && !admin, mkt = d.audience === 'restricted';
  const ls = { gc_sec2_access: JSON.stringify({ email: f.email, payroll: f.row.payroll === true || admin }), ['gc_rp_profile:' + f.email]: JSON.stringify({ p: f.row.profile || '' }) };
  const holder = k => { const t = f.ctx.team, e = f.email; if (k === 'bid') return f.ctx.seniorEstimatorEmail ? { email: f.ctx.seniorEstimatorEmail } : null; const key = k === 'insurance' ? 'insurancePm' : 'roofingMgr'; return t && t.leadRoles && t.leadRoles[key] ? { email: t.leadRoles[key].email } : null; };
  const W = { console: { log(){}, warn(){} }, localStorage: { getItem: k => (k in ls ? ls[k] : null) }, Date,
    __GC_AUTH__: { email: () => (f.row.active === false && !mkt ? '' : f.email), isAdmin: () => admin, marketing: () => mkt }, _gcIsOfficeFull: () => office,
    _crm: { users: USERS }, _gcPeople: { senior: () => (f.ctx.seniorSetting ? { email: f.ctx.seniorSetting.email } : null), team: () => f.ctx.team || {} }, _gcLeadRoles: { holder } };
  W.window = W; const c = vm.createContext(W); vm.runInContext(blk, c, { timeout: 2000 }); return W;
}
FIX.forEach(f => {
  const d = A.fromRow(f.row, USERS, f.email, ctxOf(f));
  let W; try { W = pageFor(f, d); } catch (e) { ok(false, f.id + ': block runs', String(e)); return; }
  const caps = W.GC.caps();
  ok(eq(caps, d.ok ? d.caps : []), f.id + ': GC.caps() = derive()', { more: caps.filter(x => d.caps.indexOf(x) < 0), less: d.caps.filter(x => caps.indexOf(x) < 0) });
  if (d.ok) ok(W.GC.position().id === d.preset && W.GC.scope('jobs') === d.scope.jobs && W.GC.isOwnerTier() === (d.tier !== 'none' && CORE.can(d, 'legacy.admin') && CORE.ownerSignal({ payType: f.user.payType, title: f.user.title })), f.id + ': position / scope / tier');
  /* the page cannot see OWNER_EMAILS or the gc_staff role text: its owner tier comes from the people list's pay type / title only (the caps are the same) */
  ok(W.GC.can('audit.purge') === false, f.id + ': GC.can(audit.purge) is false');
});
const W0 = pageFor(FIX[0], A.fromRow(FIX[0].row, USERS, FIX[0].email, {}));
const added = Object.keys(W0).filter(k => ['console', 'localStorage', 'Date', '__GC_AUTH__', '_gcIsOfficeFull', '_crm', '_gcPeople', '_gcLeadRoles', 'window'].indexOf(k) < 0).sort();
ok(eq(added, ['GC', '_gcPos', '__GC_PATCH_POSACCESS__', '__GC_POSCORE__'].sort()), 'the block adds only GC, _gcPos, __GC_POSCORE__ and its marker', added);
ok(eq(Object.keys(W0.GC).sort(), ['can', 'caps', 'isOwnerTier', 'position', 'scope']), 'GC gets only can / caps / position / scope / isOwnerTier');

section('G. zero behavior change: nothing reads it yet');
/* patch MYSCOPE (owner 12/8, "my work only") is the first reader: its block reads GC.position / GC.scope to hide other people's work on screen */
const outside = HTML.replace(/<script id="gc-patch-posaccess">[\s\S]*?<\/script>/, '').replace(/<script id="gc-patch-myscope">[\s\S]*?<\/script>/, '').replace(/<script id="gc-patch-posteam">[\s\S]*?<\/script>/, '')   /* + POSTEAM (Phase 4) carries positions-team.js */
  .replace(/<script id="gc-patch-(subprice|bidform|subtrades)">[\s\S]*?<\/script>/g, '');   /* + SUBTRADES: reads GC.position() for its 403 wording */   /* known readers that landed on main (r153): they read GC.position() for the title only */
ok(!/\bGC\.(can|caps|position|scope|isOwnerTier)\s*\(/.test(outside) && !/_gcPos\b|__GC_POSCORE__/.test(outside), 'no other code calls GC.can / _gcPos (only the known readers: MYSCOPE, SUBPRICE, BIDFORM, SUBTRADES)');
const users = fs.readdirSync(WT + '/netlify/functions').filter(n => /\.js$/.test(n)).filter(n => /_lib\/access\.js|positions-core/.test(fs.readFileSync(WT + '/netlify/functions/' + n, 'utf8')));
/* later phases moved these functions onto access.js staff() (the position-aware sign-in check): owner-weekly, site-edit, store-prices */
const KNOWN_ACCESS = ['positions.js', 'owner-weekly.js', 'site-edit.js', 'store-prices.js', 'photo-share.js', 'price-check.js'];   /* + photo-share (patch PHOTOSHARE: staff() gates making / turning off share links), price-check (patch PRICEUPD: staff(), then PC.canCheck / canTrack by role) */
ok(users.filter(n => !KNOWN_ACCESS.includes(n)).length === 0, 'no other Netlify function requires access.js — only positions.js (POSTEAM, Phase 4) and the known later users (owner-weekly, site-edit, store-prices, photo-share, price-check)', users);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
