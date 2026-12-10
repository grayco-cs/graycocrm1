// test_FN403.mjs [build-dir] — patch FN403: staff-console 403 / 404s that a role could never pass (device reports 12/10).
//   1. a PM's dashboard makes no owner-weekly call and no sub-accounts (trades-review) call; an Owner / the office still do
//   2. gc-backup leadkeep: the office (by the ONE office rule: role / profile, else the people list) is accepted; an admin too;
//      a PM / the Marketing Manager are not; every other gc-backup action stays admins only
//   3. the job row's portal check (portal-access s-link op 'account') is sent only for a record the server lists as a sub
//      (no s-link for a supplier → no 404); a real sub is still checked
// Node only: the index.html blocks run in a vm with a tiny fake page; fetch is mocked; made-up data only.
import fs from 'fs'; import path from 'path'; import vm from 'vm';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 400))); };
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok('patched once (marker)', HTML.split('__GC_PATCH_FN403__').length === 2);
function block(test){ const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/g; let m; while ((m = re.exec(HTML))) if (test(m[1] || '', m[2])) return m[2]; throw new Error('block not found'); }
const OWNWEEK = block((a, b) => /id="gc-patch-ownweek"/.test(a));
const SUBTRADES = block((a, b) => /id="gc-patch-subtrades"/.test(a));
const SUBJOB = block((a, b) => b.indexOf("var MARK = '__GC_PATCH_SUBJOB__'") > -1);

/* a tiny page: timers are collected (run by hand), fetch is recorded */
function page(o){
  const calls = [], timers = [], intervals = [];
  const el = () => ({ style: {}, setAttribute(){}, getAttribute(){ return null; }, addEventListener(){}, appendChild(){}, remove(){}, insertBefore(){}, querySelector(){ return null; }, innerHTML: '', textContent: '' });
  const dash = { textContent: o.h1 || 'My Dashboard' }; const head = el(); dash.parentElement = { parentElement: { parentElement: el() } };
  const D = { hidden: false, head, body: el(), documentElement: el(), getElementById(){ return null; }, querySelector(q){ return q === '#root h1' ? dash : null; }, querySelectorAll(){ return []; }, createElement: el, addEventListener(){} };
  const me = o.me;
  const W = {
    document: D, console: { log(){}, warn(){} }, localStorage: { getItem(){ return null; }, setItem(){} },
    __GC_NATIVE_SETTIMEOUT__: function(f, ms){ timers.push({ f, ms }); return timers.length; },
    __GC_NATIVE_SETINTERVAL__: function(f, ms){ intervals.push({ f, ms }); return intervals.length; },
    fetch: (url, init) => { calls.push({ url: String(url), body: init && init.body ? JSON.parse(init.body) : null }); return Promise.resolve({ ok: false, status: 403, json: async () => ({ ok: false }), text: async () => '{}' }); },
    __gcExec: { me: () => me },
    __GC_AUTH__: { session: () => ({ email: o.email || 'pm@demo.test', role: o.staffRole || 'staff', roleKnown: true }), isAdmin: () => !!me.admin, email: () => o.email || 'pm@demo.test' },
    _gcIsOfficeFull: () => !!o.office,
    GC: { position: () => ({ id: o.pos || '' }) },
    _crm: { users: [{ email: o.email || 'pm@demo.test', role: o.peopleRole || 'Project Manager', active: true }], subs: o.subs || [], vendors: o.vendors || [] },
    MutationObserver: function(){ this.observe = function(){}; }, Date, Promise, JSON, Math, Object, Array, String, RegExp, isNaN, parseInt
  };
  W.window = W; W.setTimeout = W.__GC_NATIVE_SETTIMEOUT__; W.setInterval = W.__GC_NATIVE_SETINTERVAL__; W.clearTimeout = () => {}; W.clearInterval = () => {};
  Object.assign(W, o.extra || {});
  const ctx = vm.createContext(W);
  return { W, ctx, calls, run(src){ vm.runInContext(src, ctx); },
    async tick(n){ for (let k = 0; k < (n || 1); k++) { const ts = timers.splice(0); ts.forEach(t => { try { t.f(); } catch (e) {} }); intervals.forEach(t => { try { t.f(); } catch (e) {} }); await new Promise(r => setTimeout(r, 0)); } } };
}
const PM = { known: true, admin: false, owner: false, exec: false };
const OWNER = { known: true, admin: true, owner: true, exec: false };

/* 1a. owner-weekly */
{ const p = page({ me: PM, pos: 'pm' }); p.run(OWNWEEK); await p.tick(3);
  ok('PM dashboard (field view): no owner-weekly call', !p.calls.some(c => /owner-weekly/.test(c.url)), p.calls); }
{ const p = page({ me: { known: false }, pos: '' }); p.run(OWNWEEK); await p.tick(2);
  ok('role still loading: no owner-weekly call yet', !p.calls.some(c => /owner-weekly/.test(c.url)), p.calls); }
{ const p = page({ me: { known: true, admin: true, owner: false, exec: true } }); p.run(OWNWEEK); await p.tick(2);
  ok('an Executive (admin, not an Owner): no owner-weekly call', !p.calls.some(c => /owner-weekly/.test(c.url)), p.calls); }
{ const p = page({ me: OWNER, h1: 'Company Dashboard', staffRole: 'admin', peopleRole: 'Admin' }); p.run(OWNWEEK); await p.tick(2);
  ok('an Owner still loads the Friday update', p.calls.filter(c => /owner-weekly/.test(c.url)).length === 1, p.calls); }

/* 1b. sub-accounts trades-review */
{ const p = page({ me: PM, pos: 'pm' }); p.run(SUBTRADES); p.W._gcSubTrades.rows(); await p.tick(3); p.W._gcSubTrades.rows();
  ok('PM dashboard: no sub-accounts call (the Approvals refresh and the forced one at 5 s)', !p.calls.some(c => /sub-accounts/.test(c.url)), p.calls); }
{ const p = page({ me: PM, pos: 'superintendent', peopleRole: 'Superintendent' }); p.run(SUBTRADES); p.W._gcSubTrades.rows(); await p.tick(2);
  ok('field seat: no sub-accounts call', !p.calls.some(c => /sub-accounts/.test(c.url)), p.calls); }
{ const p = page({ me: PM, office: true, pos: 'office', peopleRole: 'Office Admin' }); p.run(SUBTRADES); p.W._gcSubTrades.rows(); await p.tick(2);
  const c = p.calls.filter(c => /sub-accounts/.test(c.url));
  ok('the office still asks trades-review', c.length >= 1 && c.every(x => x.body && x.body.action === 'trades-review'), p.calls); }
{ const p = page({ me: OWNER, staffRole: 'admin', peopleRole: 'Admin' }); p.run(SUBTRADES); p.W._gcSubTrades.rows(); await p.tick(1);
  ok('an Owner still asks trades-review', p.calls.some(c => /sub-accounts/.test(c.url)), p.calls); }
{ const p = page({ me: PM, pos: 'estimator', peopleRole: 'Estimator', extra: {} }); p.W._crm.users[0].title = 'Vice President'; p.run(SUBTRADES); p.W._gcSubTrades.rows(); await p.tick(1);
  ok('an executive by title (not a PM seat) still asks', p.calls.some(c => /sub-accounts/.test(c.url)), p.calls); }

/* 3. portal-access s-link op 'account' only for a record the server lists as a sub */
{ const SUP = { id: 'VSUP1', name: 'Demo Lumber Supply', isSub: false, type: 'supplier' }, LOOSE = { id: 'VLOOSE', name: 'Demo Loose Trade', trade: 'Paint' }, SUB = { id: 'SUB1', name: 'Demo Drywall', isSub: true, trade: 'Drywall' };
  const api = [];
  const SJ = { subs: () => [SUB, LOOSE], subById: id => [SUP, LOOSE, SUB].find(r => r.id === id) || null, isRemoved: () => false, sameSub: (a, b) => a.id === b.id, exactSub: () => null };
  const p = page({ me: OWNER, vendors: [SUP, LOOSE, SUB], extra: { _gcSubJobs: SJ, _gcSubHub: { api: b => { api.push(b); return Promise.resolve({ ok: true, data: { account: true } }); } } } });
  p.run(SUBJOB);
  const J = p.W._gcSubJob;
  J.noteHtml({ id: 'r1', vendorId: 'VSUP1', name: 'Demo Lumber Supply', status: 'Ordered' });
  J.noteHtml({ id: 'r2', subId: 'VLOOSE', name: 'Demo Loose Trade', status: 'Pending' });
  ok('a supplier row / a vendors record with isSub unset: no s-link (was 404 "That sub is not in the CRM.")', api.length === 0, api);
  J.noteHtml({ id: 'r3', subId: 'SUB1', name: 'Demo Drywall', status: 'Pending' });
  ok('a real sub is still checked (s-link op account)', api.length === 1 && api[0].action === 's-link' && api[0].op === 'account' && api[0].subId === 'SUB1', api); }

/* 2. gc-backup leadkeep: the ONE office rule */
process.env.SUPABASE_SERVICE_KEY = 'svc-test'; process.env.SUPABASE_URL = 'https://sb.example';
const OFFICE = 'office@demo.test';
let staff = {}, people = [], wrote = [];
globalThis.fetch = async (url, o) => {
  url = String(url); if (o && o.method && o.method !== 'GET') wrote.push(url);
  const J = (v, st) => ({ ok: (st || 200) < 400, status: st || 200, json: async () => v });
  if (/\/auth\/v1\/user/.test(url)) return J({ id: 'u1', email: OFFICE });
  if (/\/rest\/v1\/gc_staff/.test(url)) return J([Object.assign({ email: OFFICE, active: true, name: 'Demo Office' }, staff)]);
  if (/gc_kv\?select=value&key=eq\.users/.test(url)) return J([{ value: people }]);
  if (/gc_backups\?select=id,taken_at/.test(url)) return J([{ id: 7, taken_at: '2026-11-12T07:00:00Z' }]);
  if (/gc_backups\?select=snapshot&id=eq\.7/.test(url)) return J([{ snapshot: [{ key: 'leads', value: [{ id: 'L1', priority: 5 }] }] }]);
  if (/gc_backups\?select=source/.test(url)) return J([]);
  return J(null, 404);
};
const OA = require(path.join(ROOT, 'netlify/functions/_lib/office-access.js'));
const G = require(path.join(ROOT, 'netlify/functions/gc-backup.js'));
const call = body => { OA._reset(); return G.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok', origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify(body) }); };
staff = { role: 'staff' }; people = [{ email: OFFICE, role: 'Office Admin', active: true }];
let r = await call({ action: 'leadkeep' });
ok('office by the people list (Office Admin, no profile): leadkeep accepted (was 403)', r.statusCode === 200 && JSON.parse(r.body).ok === true, r);
r = await call({ action: 'last' }); ok('…the same person: every other action stays admins only (last → 403)', r.statusCode === 403, r.statusCode);
r = await call({}); ok('…and no backup run (no action → 403)', r.statusCode === 403, r.statusCode);
staff = { role: 'staff', profile: 'office' }; people = [];
r = await call({ action: 'leadkeep' }); ok('office by the gc_staff profile: leadkeep accepted', r.statusCode === 200, r.statusCode);
staff = { role: 'admin' }; r = await call({ action: 'leadkeep' }); ok('an admin: leadkeep accepted', r.statusCode === 200, r.statusCode);
staff = { role: 'staff', profile: 'pm' }; people = [{ email: OFFICE, role: 'Office Admin', active: true }];
r = await call({ action: 'leadkeep' }); ok('a PM profile (people list says Office): 403', r.statusCode === 403, r.statusCode);
staff = { role: 'staff', profile: 'marketing' }; r = await call({ action: 'leadkeep' }); ok('the Marketing Manager: 403', r.statusCode === 403, r.statusCode);
staff = { role: 'staff' }; people = [{ email: OFFICE, role: 'Project Manager', active: true }];
r = await call({ action: 'leadkeep' }); ok('a PM on the people list: 403', r.statusCode === 403, r.statusCode);
ok('nothing written by any of it', wrote.length === 0, wrote);

const n = R.filter(Boolean).length; console.log('FN403 ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
