// test_MKTWEEKS_fn.mjs — patch MKTCONNECT, what an independent check of auto marketing found (12/26): week cards left waiting do not go out
// late in a pile; "off" by a person is off; a week with a holiday does not get two posts on that day. The REAL functions, a made-up company and a
// made-up posting service.  Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_MKTWEEKS_fn.mjs
import { createRequire } from 'module'; import path from 'path'; const require = createRequire(import.meta.url);
const SRC = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..'), 'netlify', 'functions'), L = f => require(path.join(SRC, '_lib', f));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test-key', AYRSHARE_API_KEY: 'ay-test', RESEND_API_KEY: 're-test' });
['META_PAGE_ID', 'META_PAGE_TOKEN', 'META_IG_USER_ID', 'ANTHROPIC_API_KEY', 'GBP_ACCOUNT_ID', 'AUTOMATION_PAUSE_OFF', 'APPROVED_POST_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const users = [{ id: 'u1', name: 'Ann Owner', email: 'owner1@grayco-cs.com', role: 'Admin' }], staff = [{ email: 'owner1@grayco-cs.com', name: 'Ann Owner', role: 'admin', active: true }];
let KV, OUT, tick = 0; const fresh = m => { KV = { gc_mkt_v1: m ? { cfg: { main: Object.assign({ id: 'main' }, m) } } : {}, projects: [], customers: [], users: clone(users), gc_automation_pause: { on: false }, gc_approval_queue: [] }; OUT = []; };
global.fetch = async (u, o = {}) => {
  u = String(u && u.url || u); const m = String(o.method || 'GET').toUpperCase(), J = (b, st) => new Response(JSON.stringify(b), { status: st || 200, headers: { 'Content-Type': 'application/json' } });
  if (/sb\.test\/rest\/v1\/gc_kv/.test(u)) {
    const kp = new URL(u).searchParams.get('key') || '';
    if (m === 'GET') { const ks = /^in\./.test(kp) ? kp.slice(4, -1).split(',').map(x => x.replace(/"/g, '')) : [kp.replace(/^eq\./, '')]; return J(ks.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: JSON.stringify(KV[k]), updated_at: KV['@' + k] || '2026-10-01T00:00:00Z' }))); }
    if (m === 'DELETE') return J([]);
    const rows = [].concat(JSON.parse(o.body || '{}')); rows.forEach(b => { const k = b.key || kp.replace(/^eq\./, ''); let v = b.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } KV[k] = v; KV['@' + k] = new Date(Date.parse('2026-10-01T00:00:00Z') + ++tick * 1000).toISOString(); });
    return J(rows.map(b => ({ key: b.key, updated_at: KV['@' + b.key] })), m === 'PATCH' ? 200 : 201);
  }
  if (/sb\.test\/rest\/v1\/gc_staff/.test(u)) return J(staff);
  if (/sb\.test/.test(u)) return J([]);
  OUT.push({ u, m, b: String(o.body || '') });
  if (/ayrshare/.test(u)) return J({ status: 'success', id: 'ay' + OUT.length, postIds: [{ platform: 'facebook', status: 'success', id: 'f1' }, { platform: 'instagram', status: 'success', id: 'i1' }, { platform: 'gmb', status: 'success', id: 'g1' }] });
  return J({ id: 'x' });
};
fresh();
const P = require(path.join(SRC, 'portal.js')), H = L('holpost.js'), M = L('mkt.js'), S = L('soc.js'); L('newcust.js');
let NOW = Date.parse('2026-12-06T15:00:00Z'); Date.now = () => NOW; M._setNow(() => NOW); S._setNow(() => NOW);
const at = t => { NOW = Date.parse(t); }, q = () => KV.gc_approval_queue, cards = () => q().filter(x => x.kind === 'soc_week'), posts = () => Object.values((KV.gc_mkt_v1 || {}).posts || {}).filter(p => !p.del), sent = () => OUT.filter(x => /ayrshare/.test(x.u) && x.m === 'POST'), week = m => posts().filter(p => p.socWeek === m);
const approve = id => P._core.approvalAction({ op: 'approve', id }, { ok: true, email: staff[0].email, name: 'Ann Owner', role: 'admin' });
const ran = async n => { for (let i = 0; i < n; i++) { await M.runDue({}); await M.autopilot({}); await S.scheduled({}); NOW += 15 * 60e3; } };
const day = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });

console.log('1. nobody looks at the cards for three weeks');
let r; for (const d of ['2026-12-06T15:00:00Z', '2026-12-13T15:00:00Z', '2026-12-20T15:00:00Z']) { at(d); await ran(2); }
ok(cards().length === 3 && cards().filter(x => x.status === 'waiting').length === 1, 'one card waits: a week that is over left Approvals by itself', cards().map(x => [x.title, x.status]));
ok(week('2026-12-07').every(p => p.status === 'expired') && (KV.gc_mkt_v1.socweeks['2026-12-07'] || {}).status === 'expired', 'its posts are kept, marked as passed');
at('2026-12-26T16:00:00Z'); OUT = [];   /* back from a week away */
for (const c of cards()) { r = await approve(c.id); if (c.status === 'expired') ok(r.status !== 200 || r.out.ok === false, 'a passed week cannot be approved any more', r); } await ran(8);
ok(sent().length <= 1, 'Approve on everything: no pile of old posts', sent().map(x => x.b.slice(0, 80)));
fresh(); at('2026-12-06T15:00:00Z'); await ran(1); at('2026-12-10T16:00:00Z'); r = await approve(cards()[0].id); ok(r.status === 200, 'approved on Thursday'); OUT = []; await ran(3);
const st = () => week('2026-12-07').map(p => [p.socDay, p.status]); ok(JSON.stringify(st()) === '[["Mon","expired"],["Wed","posted"],["Fri","approved"]]', 'Monday’s is too old and stays away, yesterday’s goes out, Friday’s waits for Friday', st());
ok(/passed/.test((week('2026-12-07')[0] || {}).lastError || ''), 'Monday’s says why'); at('2026-12-11T17:15:00Z'); await ran(1); ok(week('2026-12-07')[2].status === 'posted', 'Friday’s goes out on Friday', st());
fresh(); at('2026-12-06T15:00:00Z'); await ran(1); r = await approve(cards()[0].id); OUT = []; for (const d of ['07', '09', '11']) { at('2026-12-' + d + 'T17:01:00Z'); await ran(1); } ok(week('2026-12-07').every(p => p.status === 'posted'), 'approved in time: all three go out on their days', st());
{ fresh(); KV.gc_mkt_v1 = { posts: { mine: { id: 'mine', title: 'Mine', caption: 'Our new truck is here.', networks: ['facebook'], scheduleAt: '2026-12-01T16:00:00Z', status: 'approved', approvedBy: 'Ann Owner', approvedEmail: staff[0].email, at: '2026-12-01T00:00:00Z' } } }; at('2026-12-06T15:00:00Z'); await M.runDue({}); ok(KV.gc_mkt_v1.posts.mine.status === 'posted', 'a post a person wrote and dated himself still goes out', KV.gc_mkt_v1.posts.mine); }
{ fresh(); KV.gc_mkt_v1 = { reviews: { r1: { id: 'r1', author: 'Pat', rating: 5, text: 'Very clean work and nice people.', at: '2026-11-06T00:00:00Z' } } }; at('2026-12-06T15:00:00Z'); await ran(1); at('2026-12-13T15:00:00Z'); await ran(2); ok(week('2026-12-07').some(p => p.reviewId === 'r1') && week('2026-12-14').some(p => p.reviewId === 'r1'), 'the thank-you of a week that passed unseen comes back in the next one', week('2026-12-14').map(p => p.title)); }

console.log('2. off is off');
const off = { on: false, onBy: 'Ann Owner', onAt: '2026-12-01T00:00:00Z' };
fresh({ autopilot: off, socPlan: { on: true, atSet: '2026-11-01T00:00:00Z' } }); at('2026-12-06T15:00:00Z'); await ran(2);
ok(!q().length && !posts().length, 'auto marketing switched off, an older tick on the week plan: no card', q().map(x => x.title));
fresh({ socPlan: { on: false, by: 'Ann Owner', atSet: '2026-11-01T00:00:00Z' } }); await ran(2);
ok(!q().length && !posts().length, 'only the week plan switched off: no weekly cards, not four single ones', q().map(x => x.title));
r = await M.autopilot({ force: true, forceWeek: true }); ok(q().length === 1 && cards().length === 1, 'a person presses “Draft this week’s posts now” all the same: one card', q().map(x => x.title));
fresh({ autopilot: off }); r = await M.autopilot({ force: true, forceWeek: true }); ok(q().length === 1 && cards().length === 1, 'also with everything off: one card', q().map(x => x.title));

console.log('3. a holiday in the week');
const HOL = { '2026-11-09': ['2026-11-09', '2026-11-12', '2026-11-13'], '2026-12-21': ['2026-12-21', '2026-12-23', '2026-12-24'], '2026-12-28': ['2026-12-28', '2026-12-30', '2026-12-31'], '2027-05-31': ['2027-06-01', '2027-06-02', '2027-06-04'], '2026-12-07': ['2026-12-07', '2026-12-09', '2026-12-11'] };
for (const m of Object.keys(HOL)) { const s = Array.from(S.slotsFor(m, {})).map(day); ok(JSON.stringify(s) === JSON.stringify(HOL[m]), 'the week of ' + m + ': ' + HOL[m].map(x => x.slice(5)).join(', '), s); }
fresh(); at('2026-12-20T15:00:00Z'); await H.scheduled({ now: NOW }); await ran(1);
const hd = posts().filter(p => p.holiday).map(p => day(p.scheduleAt)); ok(hd.includes('2026-12-25') && !week('2026-12-21').some(p => hd.includes(day(p.scheduleAt))), 'Christmas Day has the holiday post only', posts().map(p => [p.title, day(p.scheduleAt)]));
ok(JSON.stringify(week('2026-12-21').map(p => p.socDay)) === '["Mon","Wed","Thu"]' && /Mon \/ Wed \/ Thu/.test(cards()[0].title), 'the card names the real days', cards().map(x => x.title));
const y0 = new Date('2026-12-28T12:00:00Z'); let dbl = []; for (let i = 0; i < 520; i++) { const m = new Date(+y0 + i * 7 * 864e5).toISOString().slice(0, 10), d = Array.from(S.slotsFor(m, {})).map(day); if (new Set(d).size !== 3 || d.some(x => H.LIST.some(h => h[2](+x.slice(0, 4)) === x))) dbl.push([m, d]); } ok(!dbl.length, 'ten years of weeks: never on a holiday, never two on one day', dbl.slice(0, 4));
console.log((fail ? 'FAIL ' : 'PASS ') + pass + '/' + (pass + fail) + ' MKTWEEKS_fn'); process.exit(fail ? 1 : 0);
