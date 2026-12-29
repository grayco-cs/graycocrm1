// test_MKTPHOTOS_fn.mjs [build-dir] — patch MKTPHOTOS (owner 12/28: "Marketing should be able to see all our photos for all jobs active and
// completed"). The real soc.js / referral.js handlers against an in-memory database (made-up jobs, people and photos; no network):
//   1. every kind of job photo an admin has in GrayCo Photos is in the Marketing Manager's list; nothing else is
//   2. All / Active / Completed, search, one job, page after page without a gap or a repeat
//   3. the picture links: small, big, marked-up, CompanyCam (our copy first), put away; no other file
//   4. both kinds of sign-in; every other role as before   5. the post picker is unchanged; nothing is written   6. no money
//   7. 20,000 photos on 400 jobs: small answers, few reads   8. the referral 403 (his page's background look for waiting credits)
import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), F = path.join(ROOT, 'netlify/functions');
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== undefined ? '  ' + String(JSON.stringify(x)).slice(0, 400) : '')); } };
Object.assign(process.env, { SUPABASE_URL: 'https://fn.sb.test', SUPABASE_SERVICE_KEY: 'svc', CRM_URL: 'https://app.local', COMPANYCAM_TOKEN: 'T'.repeat(40), CC_BACKOFF_MS: '0' });
['STAFF_EMAILS', 'OWNER_EMAILS', 'LEAD_ADMINS', 'ANTHROPIC_API_KEY'].forEach(k => delete process.env[k]);
/* ── people ── */
const STAFF = {
  'mm1@demo.example': { email: 'mm1@demo.example', name: 'Demo Marketing One', role: 'staff', active: false, profile: 'marketing', mkt_active: true },
  'mm2@demo.example': { email: 'mm2@demo.example', name: 'Demo Marketing Two', role: 'staff', active: true, profile: null },
  'mmsup@demo.example': { email: 'mmsup@demo.example', name: 'Demo Mixed', role: 'staff', active: true, profile: 'superintendent' },
  'mmoff@demo.example': { email: 'mmoff@demo.example', name: 'Demo Off', role: 'staff', active: false, profile: null },
  'mmgone@demo.example': { email: 'mmgone@demo.example', name: 'Demo Gone', role: 'staff', active: true, profile: null },
  'pm@demo.example': { email: 'pm@demo.example', name: 'Demo PM', role: 'staff', active: true, profile: null },
  'super@demo.example': { email: 'super@demo.example', name: 'Demo Super', role: 'staff', active: true, profile: 'superintendent' },
  'office@demo.example': { email: 'office@demo.example', name: 'Demo Office', role: 'staff', active: true, profile: 'office' },
  'admin@demo.example': { email: 'admin@demo.example', name: 'Demo Admin', role: 'admin', active: true, profile: null } };
const USERS = [['mm1', 'Marketing Manager'], ['mm2', 'Marketing Manager'], ['mmsup', 'Marketing Manager'], ['mmoff', 'Marketing Manager'], ['pm', 'Project Manager'], ['super', 'Superintendent'], ['office', 'Office Admin'], ['admin', 'Admin']]
  .map(x => ({ id: 'u-' + x[0], name: 'Demo ' + x[0], email: x[0] + '@demo.example', role: x[1] })).concat([{ id: 'u-g', name: 'Demo Gone', email: 'mmgone@demo.example', role: 'Marketing Manager', departed: true }]);
/* ── the database ── */
const kv = new Map(), log = { kv: [], sign: 0, cc: [], writes: [] }; let tick = 0, bytes = 0;
const put = (k, v) => kv.set(k, { key: k, value: v, updated_at: new Date(1.8e12 + (++tick) * 1000).toISOString() });
const OUTSIDE = new Set(['cust@demo.example', 'sub@demo.example']);   /* a customer and a sub, signed in at the portals: no staff row */
let BREAK = null;   /* the database does not answer for these keys */
const GONE = new Set();   /* files that are not in storage any more */
const J = (st, b) => ({ ok: st < 300, status: st, json: async () => JSON.parse(JSON.stringify(b)), text: async () => JSON.stringify(b), headers: { get: () => 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), m = (init.method || 'GET').toUpperCase(); let body = null; try { body = JSON.parse(init.body); } catch (e) {}
  if (u.host === 'api.companycam.com') { log.cc.push(u.pathname); const id = u.pathname.split('/').pop(); return id === '9104' ? J(404, {}) : J(200, { id: +id, uris: [{ type: 'web', uri: 'https://img.cc.test/fresh/' + id + '.jpg' }, { type: 'thumbnail', uri: 'https://img.cc.test/fresh/t' + id + '.jpg' }] }); }
  if (u.host !== 'fn.sb.test') throw new Error('no network in this test: ' + u.host);
  if (u.pathname === '/auth/v1/user') { const e = String((init.headers || {}).Authorization || '').replace('Bearer tok-', ''); return STAFF[e] || OUTSIDE.has(e) ? J(200, { id: 'id-' + e, email: e }) : J(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = (u.searchParams.get('email') || '').slice(3); return J(200, e ? (STAFF[e] ? [STAFF[e]] : []) : Object.values(STAFF)); }
  if (u.pathname.startsWith('/storage/v1/object/sign/crm-files')) { log.sign++; const one = decodeURIComponent(u.pathname.split('/sign/crm-files')[1].replace(/^\//, ''));
    if (one) return GONE.has(one) ? J(400, { error: 'not_found' }) : J(200, { signedURL: '/object/sign/crm-files/' + one + '?token=t' });
    return J(200, (body.paths || []).map(p => GONE.has(p) ? { error: 'Either the object does not exist or you do not have access to it', path: p, signedURL: null } : { error: null, path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' })); }
  if (u.pathname === '/rest/v1/gc_kv' && m === 'GET') { const q = u.searchParams.get('key') || '', sel = u.searchParams.get('select') || '*';
    const ks = q.startsWith('eq.') ? [q.slice(3)] : q.startsWith('in.(') ? q.slice(4, -1).split(',').map(x => decodeURIComponent(x.replace(/^"|"$/g, ''))) : [...kv.keys()];
    if (BREAK && BREAK.test(ks.join())) return J(500, {}); const rows = ks.map(k => kv.get(k)).filter(Boolean).slice(0, 1000).map(r => { const o = {}; ['key', 'value', 'updated_at'].forEach(f => { if (sel === '*' || sel.split(',').includes(f)) o[f] = r[f]; }); return o; }); log.kv.push(sel + ' ' + ks.length); const t = JSON.stringify(rows); bytes += t.length; return J(200, rows); }
  if (m !== 'GET') { log.writes.push(m + ' ' + u.pathname); return J(201, []); }
  return J(200, []);
};
const soc = require(F + '/soc.js'), ref = require(F + '/referral.js');
const ev = (who, m, body, q) => ({ httpMethod: m, headers: who ? { authorization: 'Bearer tok-' + who + '@demo.example' } : {}, queryStringParameters: q || {}, body: body ? JSON.stringify(body) : '' });
const call = async (who, body) => { const r = await soc.handler(ev(who, 'POST', body)); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { st: r.statusCode, j, txt: String(r.body || '') }; };
const refc = async (who, q, body) => { const r = await ref.handler(ev(who, body ? 'POST' : 'GET', body, q)); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { st: r.statusCode, j, txt: String(r.body || '') }; };
const day = n => new Date(Date.now() - n * 864e5).toISOString(), H = c => c.repeat(64), sb = n => 'sb:crm-files/' + n;
/* ── made-up jobs and one photo of every kind ── */
function seed(){
  kv.clear(); GONE.clear(); put('users', USERS); put('gc_mkt_v1', {});
  put('projects', [
    { id: 'JA', name: 'Demo Oak Kitchen', client: 'Demo Oak', address: '100 Demo Oak St, Bartlett, TN', status: 'Active', type: 'Remodel', autoPO: 'GC-1', pm: 'Demo PM', contract: 54321, leadId: 'L1', ccProjectId: '501', ccMoreIds: ['502'] },
    { id: 'JC', name: 'Demo Elm Roof', client: 'Demo Elm', address: '200 Demo Elm Ave, Memphis, TN', status: 'Completed', type: 'Roofing', contract: 65432, completedAt: day(200), marketingOk: true },
    { id: 'JZ', name: 'Demo Ash Bath', address: '300 Demo Ash', status: 'Closed', paidInFull: true, archived: true },
    { id: 'PRJcc_503', name: 'Demo Fir Deck', address: '400 Demo Fir', status: 'in progress' },
    { id: 'JB', name: 'Demo Bid Tower', address: '1 Bid Way', status: 'bidding', contract: 99999 },
    { id: 'JX', name: 'Demo Deleted', status: 'Active', deleted: true }, { id: 'JY', name: 'Demo Removed', status: 'Active' }]);
  put('gc_deleted_projects', [{ id: 'JY' }]);
  put('leads', [{ id: 'L1', name: 'Demo Oak', stage: 'Won' }, { id: 'L2', name: 'Demo Elm', stage: 'Won', projectId: 'JC', companyCamUrl: 'https://app.companycam.com/projects/504' }, { id: 'L9', name: 'Demo Open Lead', stage: 'New' }]);
  put('gc_photos', [
    { id: 'g-act', jobId: 'JA', ref: sb('act.jpg'), thumbRef: sb('act_t.jpg'), tag: 'During', note: 'Cabinets in, balance $54,321.00 due', at: day(2), by: 'Demo PM', shared: false },
    { id: 'g-done', jobId: 'JC', ref: sb('done.jpg'), thumbRef: sb('done_t.jpg'), tag: 'After', at: day(210), shared: true },
    { id: 'g-dmg', jobId: 'JC', ref: sb('dmg.jpg'), tag: 'Damage', at: day(230), shared: true },
    { id: 'g-arch', jobId: 'JZ', ref: sb('arch.jpg'), thumbRef: sb('arch_t.jpg'), tag: 'After', at: day(600), qArchive: { zip: 'z' } },
    { id: 'g-bid', jobId: 'JB', ref: sb('bid.jpg'), at: day(1) },
    { id: 'g-lead', jobId: 'L1', ref: sb('lead.jpg'), tag: 'Before', at: day(60), note: 'First visit' }, { id: 'g-lead2', jobId: 'L2', ref: sb('lead2.jpg'), tag: 'Before', at: day(260) },
    { id: 'g-mark', jobId: 'JA', ref: sb('mark.jpg'), annotatedRef: sb('mark_a.jpg'), thumbRef: sb('mark_t.jpg'), at: day(3) },
    { id: 'g-sub', jobId: 'JA', ref: sb('sub.jpg'), source: 'sub', subId: 'S1', by: 'Demo Sub (sub)', at: day(4), shared: false },
    { id: 'g-b', jobId: 'JA', ref: sb('b.jpg'), tag: 'Before', pairId: 'p1', at: day(30) }, { id: 'g-a', jobId: 'JA', ref: sb('a.jpg'), tag: 'After', pairId: 'p1', at: day(5) },
    { id: 'g-punch', jobId: 'JC', ref: sb('punch.jpg'), tag: 'Punch', at: day(205) },
    { id: 'g-up', jobId: 'JA', ref: '', tag: 'During', at: day(0.5) },
    { id: 'g-dup1', jobId: 'JC', ref: sb('dup.jpg'), hash: H('d'), at: day(220) }, { id: 'g-dup2', jobId: 'JC', ref: sb('dup.jpg'), hash: H('d'), at: day(219) },
    { id: 'x-del', jobId: 'JA', ref: sb('xdel.jpg'), deleted: true, at: day(1) }, { id: 'x-flag', jobId: 'JA', source: 'ccflag', ref: sb('xflag.jpg'), at: day(1) },
    { id: 'x-dj', jobId: 'JX', ref: sb('xdj.jpg'), at: day(1) }, { id: 'x-dj2', jobId: 'JY', ref: sb('xdj2.jpg'), at: day(1) }, { id: 'x-lead', jobId: 'L9', ref: sb('xlead.jpg'), at: day(1) }]);
  const cc = (pid, ph, g) => put('ccidx:' + pid, { v: 1, pid, done: true, n: ph.length, u: ['Demo Crew'], ph, g: g || {} }), sec = n => Math.floor(Date.now() / 1000 - n * 86400), w = id => 'https://img.cc.test/old/' + id + '.jpg', t = id => 'https://img.cc.test/old/t' + id + '.jpg';
  cc('501', [[9101, sec(6), w(9101), t(9101), 0, 'During', 'Paid $1,200 to frame'], [9102, sec(7), w(9102), t(9102), 0, '', '']], { 9101: [H('1') + '.jpg', H('2') + '.jpg', 1000] });
  cc('502', [[9103, sec(8), w(9103), t(9103), 0, 'After', '']]); cc('503', [[9104, sec(9), w(9104), t(9104), -1, '', '']]); cc('504', [[9105, sec(240), w(9105), t(9105), 0, 'Before', '']]);
  cc('599', [[9199, sec(1), w(9199), t(9199), 0, '', '']], { 9199: [H('9') + '.jpg', 0, 10] });
  GONE.add('arch.jpg');
}
const ALL = ['g-act', 'g-done', 'g-dmg', 'g-arch', 'g-bid', 'g-lead', 'g-lead2', 'g-mark', 'g-sub', 'g-b', 'g-a', 'g-punch', 'g-up', 'g-dup1', 'cc_9101', 'cc_9102', 'cc_9103', 'cc_9104', 'cc_9105'].sort();
const DONE = ['g-done', 'g-dmg', 'g-arch', 'g-lead2', 'g-punch', 'g-dup1', 'cc_9105'].sort(), ACT = ALL.filter(x => !DONE.includes(x) && x !== 'g-bid');
const ids = r => ((r.j || {}).photos || []).map(p => p.id), same = (a, b) => JSON.stringify(a.slice().sort()) === JSON.stringify(b.slice().sort());

console.log('1. every kind of job photo');
seed(); let r = await call('mm1', { op: 'mm_photos', f: 'all' });
ok(r.st === 200 && same(ids(r), ALL), 'his list has every photo of every job: GrayCo, first visit (lead), CompanyCam (4 ways it is linked), sub, before / after, punch, damage, archived', { st: r.st, missing: ALL.filter(x => !ids(r).includes(x)), extra: ids(r).filter(x => !ALL.includes(x)) });
ok(r.j.total === ALL.length && r.j.counts && r.j.counts.all === ALL.length && r.j.counts.active === ACT.length && r.j.counts.done === DONE.length, 'and counts them: all, active, completed', r.j.counts);
const at = (r.j.photos || []).map(p => p.at); ok(at.length > 5 && at.every((x, i) => !i || x <= at[i - 1]), 'newest first', at);
const P = {}; (r.j.photos || []).forEach(p => { P[p.id] = p; });
ok((P['g-lead'] || {}).jobId === 'JA' && (P['cc_9105'] || {}).jobId === 'JC' && r.j.jobs && r.j.jobs.JA.name === 'Demo Oak Kitchen' && /Demo Oak St/.test(r.j.jobs.JA.address), 'a first-visit photo stands under its job, with name and address');
console.log('2. choices, search, one job, pages');
r = await call('mm1', { op: 'mm_photos', f: 'active' }); ok(same(ids(r), ACT), 'Active', ids(r)); r = await call('mm1', { op: 'mm_photos', f: 'done' }); ok(same(ids(r), DONE), 'Completed (finished, closed, archived)', ids(r));
r = await call('mm1', { op: 'mm_photos', job: 'JA' }); ok(same(ids(r), ACT.filter(x => x !== 'cc_9104')), 'one job: its photos, its first visit, its CompanyCam', ids(r));
r = await call('mm1', { op: 'mm_photos', q: 'elm roofing' }); ok(ids(r).length === 0, 'search is one phrase, as before'); r = await call('mm1', { op: 'mm_photos', q: 'demo elm' }); ok(same(ids(r), DONE.filter(x => x !== 'g-arch')) && r.j.counts.active === 0 && r.j.counts.done === 6, 'search by job, the counts follow', r.j.counts);
r = await call('mm1', { op: 'mm_photos', q: 'before' }); ok(same(ids(r), ['g-lead', 'g-lead2', 'g-b', 'cc_9105']), 'search "before"', ids(r));
{ const got = []; let skip = 0, n = 0, last; do { last = await call('mm1', { op: 'mm_photos', n: 7, skip }); got.push(...ids(last)); skip = last.j.next; n++; } while (skip && n < 9); ok(n === 3 && got.length === ALL.length && same(got, ALL), 'page after page: every photo once', { n, got: got.length }); }
console.log('3. picture links');
r = await call('mm1', { op: 'mm_photos' }); const Q = {}; (r.j.photos || []).forEach(p => { Q[p.id] = p; });
ok(/act_t\.jpg\?token/.test((Q['g-act'] || {}).u || '') && (Q['cc_9101'] || {}).u && Q['cc_9101'].u.includes(H('2')) && (Q['cc_9102'] || {}).u === 'https://img.cc.test/old/t9102.jpg' && /arch_t/.test((Q['g-arch'] || {}).u || ''), 'the small pictures come with the list (our copy of a CompanyCam photo first, else its link)');
ok((Q['g-up'] || {}).u === '' && Q['g-up'].why === 'phone', 'a photo still on the phone that took it says so');
r = await call('mm1', { op: 'mm_files', ids: ['g-act', 'g-mark', 'cc_9101', 'cc_9102', 'g-arch', 'g-lead', 'x-lead', 'cc_9199', 'x-del', 'nope'], big: true }); let U = r.j.byId || {};
ok(/\/act\.jpg/.test(U['g-act'] || '') && /mark_a\.jpg/.test(U['g-mark'] || '') && (U['cc_9101'] || '').includes(H('1')) && U['cc_9102'] === 'https://img.cc.test/old/9102.jpg' && /lead\.jpg/.test(U['g-lead'] || ''), 'the big pictures (the marked-up one when there is one)', U);
ok(!U['g-arch'] && (r.j.why || {})['g-arch'] === 'away', 'a full-size picture that was put away says so', r.j.why); ok(!U['x-lead'] && !U['cc_9199'] && !U['x-del'] && !U.nope, 'never a photo that is not on a job');
r = await call('mm1', { op: 'mm_files', ids: ['cc_9102', 'cc_9104', 'g-act'], again: true }); U = r.j.byId || {}; ok(U['cc_9102'] === 'https://img.cc.test/fresh/t9102.jpg' && !U['cc_9104'] && /act_t\.jpg/.test(U['g-act'] || ''), 'a CompanyCam link that ran out: a fresh one; gone at CompanyCam: none', U);
r = await call('mm1', { op: 'mm_files', refs: [sb('act.jpg'), sb(H('1') + '.jpg'), sb('lead.jpg'), sb('mark_a.jpg'), sb('some-w9.pdf'), sb('xlead.jpg'), sb('xdj.jpg'), sb('xdel.jpg'), sb(H('9') + '.jpg')] }); U = r.j.urls || {};
ok(Object.keys(U).length === 4 && U[sb('lead.jpg')] && U[sb(H('1') + '.jpg')], 'the files he may open grew by exactly those photos', Object.keys(U));
r = await call('mm1', { op: 'mm_file', ref: sb(H('1') + '.jpg') }); ok(r.st === 200 && r.j.url, 'one file at a time: a CompanyCam copy opens'); for (const x of ['some-w9.pdf', 'xlead.jpg', 'xdj2.jpg', H('9') + '.jpg']) { r = await call('mm1', { op: 'mm_file', ref: sb(x) }); ok(r.st === 403, '… and ' + x.slice(0, 12) + ' does not', r.st); }
console.log('4. who');
const before = JSON.stringify(ids(await call('mm1', { op: 'mm_photos' })));
r = await call('mm2', { op: 'mm_photos' }); ok(r.st === 200 && JSON.stringify(ids(r)) === before, 'the other kind of sign-in (an employee whose position is Marketing Manager) sees the same photos', r.st);
r = await call('mm2', { op: 'mm_jobsfull', slim: 1 }); ok(r.st === 200 && (r.j.jobs || []).length === 5, '… and the same jobs', r.st); r = await call('mm2', { op: 'mm_files', ids: ['g-act'], big: true }); ok(r.st === 200 && !!(r.j.byId || {})['g-act'], '… and opens a picture');
{ r = await call('mm2', { op: 'mm_approvals' }); ok(r.st === 200 && (r.j.items || []).every(x => /^(social_post|soc_week|mkt_postretry)$/.test(x.kind)), '… only the posts that wait for a yes (owner 12/28)', r.j); }
for (const op of ['mm_kv_read', 'my_leads', 'mm_jobs', 'plan_week', 'mm_leadscore', 'set_stage']) { r = await call('mm2', { op, key: 'gc_mkt_v1', stage: 3 }); ok(r.st === 403, '… nothing else opened for him: ' + op, r.st); }
for (const who of ['pm', 'super', 'office', 'admin', 'mmsup', 'mmoff', 'mmgone', 'cust', 'sub', null]) for (const op of ['mm_photos', 'mm_files', 'mm_file', 'mm_jobsfull', 'mm_addphoto']) { r = await call(who, { op, ids: ['g-act'], refs: [sb('act.jpg')], ref: sb('act.jpg'), jobId: 'JA' }); ok(r.st >= 400 && !/act\.jpg|Demo Oak/.test(r.txt), (who || 'no sign-in') + ' · ' + op + ': refused as before', r.st); }
console.log('5. seeing is not publishing');
r = await call('mm1', { op: 'mm_jobs' }); { const g = (r.j.photos || []).map(p => p.id); ok(['g-done', 'g-dup1', 'g-dup2', 'g-punch', 'g-act', 'g-bid', 'g-arch'].every(x => g.includes(x)) && !g.some(x => /^(g-dmg|x-)/.test(x)) && (r.j.jobs || []).every(j => j.marketingOk), 'he can pick a picture of any job for a post (owner 12/28: no customer OK needed); no damage photo, none of a deleted job', (r.j.photos || []).map(p => p.id)); }
ok(!log.writes.length, 'looking wrote nothing', log.writes);
console.log('6. no money');
{ const all = []; for (const b of [{ op: 'mm_photos' }, { op: 'mm_photos', q: '$54,321' }, { op: 'mm_jobsfull' }, { op: 'mm_jobsfull', slim: 1 }, { op: 'mm_files', ids: ALL.slice(0, 60), big: true }]) all.push((await call('mm1', b)).txt); const t = all.join('\n'); ok(/Cabinets in/.test(t) && !/54,?321|65,?432|99,?999|1,?200\b|contract/i.test(t), 'no amount in any answer (typed ones are masked)', (t.match(/.{30}(54,?321|65,?432|99,?999|1,200|contract).{10}/i) || [])[0]);
  r = await call('mm1', { op: 'mm_photos', q: '54,321' }); ok(r.st === 200 && ids(r).length === 0, 'an amount cannot be found by searching for it', ids(r)); }
{ const MK = require(F + '/_lib/mm.js').maskMoney, hid = ['Balance 54,321 due', 'paid 1200 to the framer', 'cost 45k', '1.5k deposit', 'owes 850', 'price: 1,200.50', '54,321.00', '1200 USD', 'deposit of 5000', 'amount due is 9,999'], kept = ['total 2,400 sf', '2400 sf total', 'paid 12/28/2026', 'contract 2026-014', '14 windows total', 'estimate 3 days', '10,000 sf of roof', 'Roof 24x36', 'Unit 204 total rehab'];
  ok(hid.every(x => !/\d/.test(MK(x))), 'an amount typed without the dollar sign is masked too', hid.map(MK).filter(x => /\d/.test(x))); ok(kept.every(x => MK(x) === x), '… a size, a count or a date stays', kept.map(MK));
  const L = kv.get('gc_photos').value.map(x => x.id === 'g-b' ? Object.assign({}, x, { note: 'Framer paid 1200, owes 54,321' }) : x); put('gc_photos', L); r = await call('mm1', { op: 'mm_photos', job: 'JA' }); ok(!/1200|54,321/.test(r.txt) && /Framer paid/.test(r.txt), '… in a caption he sees', (r.txt.match(/Framer.{40}/) || [])[0]); r = await call('mm1', { op: 'mm_photos', q: '1200' }); ok(r.j.total === 0, '… and cannot search for'); }
console.log('6b. the database does not answer for a moment');
{ seed(); const G = kv.get('gc_photos').value; await call('mm1', { op: 'mm_photos' }); put('gc_photos__manifest', { chunked: true, count: 2 }); put('gc_photos__chunk0', G.slice(0, 5)); put('gc_photos__chunk1', G.slice(5));
  BREAK = /gc_photos__chunk\d/; r = await call('mm1', { op: 'mm_photos' }); const bad = r.st; BREAK = null; r = await call('mm1', { op: 'mm_photos' }); ok(bad >= 500 && same(ids(r), ALL), 'a read that failed says so and is not kept as "no photos"', [bad, ids(r).length]);
  put('gc_photos__chunk0', G.slice(1, 5)); r = await call('mm1', { op: 'mm_photos' }); ok(!ids(r).includes('g-act') && ids(r).length === ALL.length - 1, 'a piece the server changed by itself is seen at once');
  seed(); await call('mm1', { op: 'mm_photos' }); put('gc_photos', G.filter(x => x.id !== 'g-act')); let bt = 0; const f0 = globalThis.fetch; globalThis.fetch = async (u, o) => { if (/ccidx/.test(String(u)) && !bt++) throw new Error('cut off'); return f0(u, o); };
  await call('mm1', { op: 'mm_photos' }); globalThis.fetch = f0; r = await call('mm1', { op: 'mm_files', ids: ['g-act', 'g-mark'], refs: [sb('act.jpg')], big: true }); ok(bt === 1 && !(r.j.byId || {})['g-act'] && !(r.j.urls || {})[sb('act.jpg')] && !!(r.j.byId || {})['g-mark'], 'a photo deleted while the signal was cut is not handed out from memory', r.j); }
{ seed(); const P = kv.get('projects').value.concat([{ id: 'JR', name: 'Demo Reopened', status: 'Active', completedAt: day(90) }, { id: 'JV', name: 'Demo Archived', status: 'Completed', archived: true }]); put('projects', P); put('gc_photos', kv.get('gc_photos').value.concat([{ id: 'g-re', jobId: 'JR', ref: sb('re.jpg'), at: day(95) }, { id: 'g-av', jobId: 'JV', ref: sb('av.jpg'), at: day(95) }]));
  const A = ids(await call('mm1', { op: 'mm_photos', f: 'active' })), D = ids(await call('mm1', { op: 'mm_photos', f: 'done' })); ok(A.includes('g-re') && !D.includes('g-re') && D.includes('g-av') && !A.includes('g-av'), 'a reopened job is Active again; an archived one is under Completed'); }
console.log('7. 20,000 photos, 400 jobs');
{ seed(); const PJ = [], PH = []; for (let i = 0; i < 400; i++) PJ.push({ id: 'B' + i, name: 'Demo Big ' + i, client: 'Demo Client ' + i, address: i + ' Demo Rd, Memphis, TN', status: i % 4 ? 'Completed' : 'Active', type: 'Roofing', notes: 'Demo note '.repeat(100), ccProjectId: String(70000 + i) });
  for (let i = 0; i < 12000; i++) PH.push({ id: 'big' + i, jobId: 'B' + i % 400, ref: sb(H('a').slice(0, 58) + String(100000 + i) + '.jpg'), thumbRef: sb(H('b').slice(0, 58) + String(100000 + i) + '.jpg'), tag: 'During', note: 'Demo photo note ' + i, by: 'Demo PM', at: day(i / 40), hash: H('c').slice(0, 58) + String(100000 + i), addedAt: day(i / 40) });
  put('projects', PJ); put('gc_photos', []); const n = 12; put('gc_photos__manifest', { chunked: true, count: n }); for (let c = 0; c < n; c++) put('gc_photos__chunk' + c, PH.slice(c * 1000, (c + 1) * 1000));
  for (let i = 0; i < 400; i++) put('ccidx:' + (70000 + i), { v: 1, pid: String(70000 + i), done: true, u: ['Demo Crew'], g: {}, ph: Array.from({ length: 20 }, (_, k) => [7e6 + i * 100 + k, Math.floor(Date.now() / 1000 - (i + k) * 3600), 'https://img.cc.test/x/' + i + '-' + k + '.jpg', 'https://img.cc.test/x/t' + i + '-' + k + '.jpg', 0, '', '']) });
  bytes = 0; let t0 = Date.now(); r = await call('mm1', { op: 'mm_photos' }); const first = Date.now() - t0, b1 = bytes; ok(r.j.total === 20000 && ids(r).length === 60 && r.txt.length < 60000, 'the first 60 of 20,000 in a small answer', { total: r.j.total, kb: Math.round(r.txt.length / 1024), ms: first });
  bytes = 0; log.sign = 0; t0 = Date.now(); r = await call('mm1', { op: 'mm_photos', skip: 60 }); const ms = Date.now() - t0; ok(ids(r).length === 60 && bytes < b1 / 100 && log.sign <= 2, 'the next 60: only the change stamps are read again', { bytes, was: b1, sign: log.sign, ms }); console.log('       first ' + first + ' ms, next ' + ms + ' ms');
  ok(first < 8000 && ms < 1500, 'fast enough'); r = await call('mm1', { op: 'mm_photos', skip: 19980 }); ok(ids(r).length === 20 && !r.j.next, 'the oldest ones can be reached');
  r = await call('mm1', { op: 'mm_jobsfull', slim: 1 }); ok(r.st === 200 && r.txt.length < 400000 && r.j.ph && r.j.ph.B0[0] === 50, 'the jobs with how many photos each: a small answer', { kb: Math.round(r.txt.length / 1024) });
  r = await call('mm1', { op: 'mm_jobsfull' }); ok(r.st === 200 && r.txt.length < 5.5e6 && (r.j.photos || []).length > 5000, 'a page left open from before still gets an answer that fits', { mb: r.txt.length / 1e6 });
  put('gc_photos__chunk0', PH.slice(1, 1000)); put('gc_photos__manifest', { chunked: true, count: n }); r = await call('mm1', { op: 'mm_files', ids: ['big0', 'big1'], big: true }); ok(!(r.j.byId || {}).big0 && !!(r.j.byId || {}).big1, 'a photo deleted a second ago is not handed out any more'); }
console.log('8. referral');
seed(); r = await refc('mm1', { pending: '1' }); ok(r.st === 200 && Array.isArray(r.j.cards) && !r.j.cards.length, 'his page asks in the background if a referral credit waits for an invoice: an empty answer, not a 403', [r.st, r.j]);
r = await refc('mm1', { list: '1' }); ok(r.st === 200 && r.j.readOnly === true, 'the referral list: read-only, as before'); r = await refc('mm2', { list: '1' }); ok(r.st === 200 && r.j.readOnly === true && !r.j.admin, '… the other kind of sign-in: the same read-only list', r.st);
for (const who of ['mm1', 'mm2']) { r = await refc(who, { act: 'member' }, { name: 'X' }); ok(who === 'mm1' ? r.st === 403 : r.st !== 500, who + ' adds no member through this change', r.st); }
for (const who of ['pm', 'super', 'mmsup']) { r = await refc(who, { list: '1' }); ok(r.st === 403, who + ' · referral list: refused as before', r.st); }
console.log('MKTPHOTOS_fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
