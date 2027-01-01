// test_MKTMEET_fn.mjs <build-dir> — patch MKTMEET (owner 12/28: "The first and 15th we will have auto marketing meetings in our schedule this
// coming year if it falls on weekend go to following Monday" · "We are doing the meeting for Jan 1 right now so ignore that one. Mark the rest on
// schedule. Always do after holidays or weekends"). The date rule, the server call (soc.js op mktmeet), the phone calendar feed. No browser,
// a fake database, made-up people and data only.
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url), build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + String(JSON.stringify(info)).slice(0, 700) : '')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/* a clock the test sets */
const RD = Date; let NOW = RD.parse('2026-12-28T20:00:00Z'), tick = 0;
class FD extends RD { constructor(...a){ if (a.length) super(...a); else super(NOW); } static now(){ return NOW; } }
globalThis.Date = FD;
const at = iso => { NOW = RD.parse(iso); };

/* ── the fake database ── */
const A1 = 'admin1@demo.example', A2 = 'admin2@demo.example', MM1 = 'mkt1@demo.example', MM2 = 'mkt2@demo.example', OFF = 'desk@demo.example', PM = 'pm@demo.example', SUP = 'super@demo.example', EST = 'est@demo.example', CREW = 'crew@demo.example';
const STAFF = { [A1]: { email: A1, name: 'Demo Admin One', role: 'admin', active: true }, [A2]: { email: A2, name: 'Demo Admin Two', role: 'admin', active: true },
  [MM1]: { email: MM1, name: 'Demo Marketer', role: 'staff', active: false, profile: 'marketing', mkt_active: true }, [MM2]: { email: MM2, name: 'Demo Marketer Two', role: 'staff', active: true, profile: null },
  [OFF]: { email: OFF, name: 'Demo Desk', role: 'staff', active: true, profile: 'office' }, [PM]: { email: PM, name: 'Demo PM', role: 'staff', active: true }, [SUP]: { email: SUP, name: 'Demo Super', role: 'staff', active: true },
  [EST]: { email: EST, name: 'Demo Estimator', role: 'staff', active: true }, [CREW]: { email: CREW, name: 'Demo Crew', role: 'staff', active: true } };
const USERS = [['u1', A1, 'Demo Admin One', 'Admin'], ['u2', A2, 'Demo Admin Two', 'Admin'], ['u3', MM1, 'Demo Marketer', 'Marketing Manager'], ['u4', MM2, 'Demo Marketer Two', 'Marketing Manager'], ['u5', OFF, 'Demo Desk', 'Office Admin'],
  ['u6', PM, 'Demo PM', 'Project Manager'], ['u7', SUP, 'Demo Super', 'Superintendent'], ['u8', EST, 'Demo Estimator', 'Estimator'], ['u9', CREW, 'Demo Crew', 'Field Crew']].map(x => ({ id: x[0], email: x[1], name: x[2], role: x[3], active: true }));
const T = { gc_kv: new Map(), gc_lead_inbox_kv: new Map() };
const stamp = () => new RD(1.8e12 + (++tick) * 1000).toISOString();
const put = (k, v, t = 'gc_kv') => T[t].set(k, { key: k, value: v, updated_at: stamp() });
const resp = (st, b) => ({ ok: st >= 200 && st < 300, status: st, json: async () => JSON.parse(JSON.stringify(b)), text: async () => JSON.stringify(b), headers: { get: () => 'application/json' } });
const keysOf = q => q.startsWith('eq.') ? [decodeURIComponent(q.slice(3))] : q.startsWith('in.(') ? q.slice(4, -1).split(',').map(x => decodeURIComponent(x.replace(/^"|"$/g, ''))) : null;
let DOWN = false; const sent = [], wrote = [];
global.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), m = (init.method || 'GET').toUpperCase(), hd = init.headers || {}; let body = null; try { body = JSON.parse(init.body); } catch (e) { body = init.body; }
  if (u.host !== 'sb.test') { sent.push(u.host); return resp(404, {}); }
  if (u.pathname === '/auth/v1/user') { const e = String(hd.Authorization || hd.authorization || '').replace('Bearer tok-', ''); return STAFF[e] || /^(customer|sub)@/.test(e) ? resp(200, { id: 'u-' + e, email: e }) : resp(401, {}); }
  const t = (/^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname) || [])[1], q = u.searchParams; if (!t) return resp(200, {});
  if (t === 'gc_staff') { const e = (q.get('email') || '').replace(/^eq\./, ''), r = (q.get('role') || '').replace(/^eq\./, ''); let L = e ? (STAFF[e] ? [STAFF[e]] : []) : Object.values(STAFF); if (r) L = L.filter(x => x.role === r); return resp(200, L); }
  const TB = T[t]; if (!TB) return resp(200, []);
  if (DOWN && t === 'gc_lead_inbox_kv') return resp(503, {});
  await new Promise(r => setTimeout(r, Math.random() * 6));
  if (m === 'GET') { const ks = keysOf(q.get('key') || ''); return resp(200, (ks || [...TB.keys()]).map(k => TB.get(k)).filter(Boolean)); }
  if (m === 'PATCH') { const k = keysOf(q.get('key') || '')[0], a = (q.get('updated_at') || '').replace(/^eq\./, ''), c = TB.get(k); if (!c || (a && c.updated_at !== a)) return resp(200, []); wrote.push(k); TB.set(k, { key: k, value: body.value, updated_at: body.updated_at || stamp() }); return resp(200, [TB.get(k)]); }
  if (m === 'POST') { for (const b of [].concat(body)) { if (TB.has(b.key) && !/merge/.test(String(hd.Prefer || ''))) return resp(409, {}); wrote.push(b.key); TB.set(b.key, { key: b.key, value: b.value, updated_at: b.updated_at || stamp() }); } return resp(201, []); }
  return resp(204, []);
};
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc', SITE_ORIGIN: 'https://crm.test', OWNER_EMAILS: A1 + ',' + A2 });
['STAFF_EMAILS', 'ANTHROPIC_API_KEY', 'CALENDAR_FEED_SECRET'].forEach(k => delete process.env[k]);
put('users', USERS); put('probe', 1, 'gc_lead_inbox_kv');
const FN = path.join(build, 'netlify/functions');

/* ── 1. the dates ── */
console.log('1. the dates');
let K = null; try { K = require(FN + '/_lib/mktmeet-core.js'); } catch (e) { ok(false, 'the date rule is there (netlify/functions/_lib/mktmeet-core.js)', String(e.message).slice(0, 120)); console.log('MKTMEET_fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(1); }
K.use(require(FN + '/_lib/taxcal.js').holidays);
const D27 = ['01-15', '02-01', '02-16', '03-01', '03-15', '04-01', '04-15', '05-03', '05-17', '06-01', '06-15', '07-01', '07-15', '08-02', '08-16', '09-01', '09-15', '10-01', '10-15', '11-01', '11-15', '12-01', '12-15'].map(x => '2027-' + x);
const L27 = K.list(null, '2027-01-01', '2027-12-31');
ok(same(L27.map(x => x.date), D27), '2027: the 23 dates', L27.map(x => x.date));
ok(new Set(L27.map(x => x.id)).size === 23 && L27.every(x => x.time === '09:00' && x.mins === 60), 'one row each, its own fixed id, 9:00 for one hour');
ok(!K.list(null, '2026-01-01', '2027-01-14').length, 'nothing before January 15, 2027: January 1, 2027 is never made');
const L28 = K.list(null, '2028-01-01', '2028-12-31').map(x => x.date);
ok(L28.length === 24 && L28[0] === '2028-01-03', 'it goes on in 2028: 24 meetings, the first on Monday January 3 (January 1 is a Saturday)', L28);
ok(same(L28.slice(0, 8), ['2028-01-03', '2028-01-18', '2028-02-01', '2028-02-15', '2028-03-01', '2028-03-15', '2028-04-03', '2028-04-17']), '2028: January 15 is a Saturday and the Monday is Martin Luther King Jr. Day, so Tuesday January 18', L28.slice(0, 8));
const wd = d => new RD(d + 'T12:00:00Z').getUTCDay();
let bad = []; for (let y = 2027; y <= 2060; y++) K.list(null, y + '-01-01', y + '-12-31').forEach(x => { if (wd(x.date) === 0 || wd(x.date) === 6 || K.holiday(x.date)) bad.push(x.date); });
ok(!bad.length, 'through 2060 never on a weekend or a holiday', bad);
let cnt = []; for (let y = 2028; y <= 2060; y++) { const n = K.list(null, y + '-01-01', y + '-12-31').length; if (n !== 24) cnt.push([y, n]); }
ok(!cnt.length, 'and always two a month', cnt);
ok(/Presidents/.test(L27[2].why) && /Saturday/.test(L27[7].why) && /Sunday/.test(L27[13].why) && !L27[0].why, 'a moved date says why', [L27[2].why, L27[7].why, L27[13].why]);
const pd = K.holidayList(2027).find(h => /Presidents/.test(h.name)), c1 = K.norm({ rules: [{ from: '', time: '09:00', mins: 60, work: [pd.id] }] });
ok(same(K.list(c1, '2027-02-01', '2027-02-28').map(x => x.date), ['2027-02-01', '2027-02-15']) && K.list(c1, '2027-01-01', '2027-12-31').length === 23, 'Presidents’ Day unticked: back on February 15, nothing else changes', K.list(c1, '2027-02-01', '2027-02-28').map(x => x.date));
ok(!K.holidayList(2027).some(h => /Emancipation/.test(h.name)) && K.holidayList(2027).length === 11, 'the 11 federal holidays', K.holidayList(2027).map(h => h.name));
ok(same(K.central(RD.parse('2027-01-15T05:30:00Z')), { ymd: '2027-01-14', hm: '23:30' }) && same(K.central(RD.parse('2027-03-15T04:30:00Z')), { ymd: '2027-03-14', hm: '23:30' }), 'late evening Central is still that day, winter and summer time', [K.central(RD.parse('2027-01-15T05:30:00Z')), K.central(RD.parse('2027-03-15T04:30:00Z'))]);
ok(K.startMs(K.list(null, '2027-03-15', '2027-03-15')[0]) === RD.parse('2027-03-15T14:00:00Z') && K.startMs(K.list(null, '2027-11-15', '2027-11-15')[0]) === RD.parse('2027-11-15T15:00:00Z') && K.startMs(K.list(null, '2027-03-01', '2027-03-01')[0]) === RD.parse('2027-03-01T15:00:00Z'), '9:00 stays 9:00 Central on both sides of the clock changes (March 14 and November 7)');

/* ── 2. the server ── */
console.log('2. who, move, cancel, time');
const soc = require(FN + '/soc.js');
const call = async (who, b) => { const r = await soc.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok-' + who, origin: 'https://crm.test' }, body: JSON.stringify(Object.assign({ op: 'mktmeet' }, b)) }); let o = {}; try { o = JSON.parse(r.body); } catch (e) {} o.st = r.statusCode; return o; };
const g = {}; for (const e of Object.keys(STAFF)) g[e] = await call(e, { act: 'get' });
ok([A1, A2, MM1, MM2].every(e => g[e].ok && g[e].member === true) && g[A1].admin === true && !g[MM1].admin && !g[MM2].admin, 'the Admins and both kinds of marketing sign-in have it; only the Admins change it', g);
ok([PM, SUP, EST, CREW, OFF].every(e => g[e].member !== true && !g[e].cfg), 'nobody else: not a PM, superintendent, estimator, crew, nor the office until ticked', [PM, SUP, EST, CREW, OFF].map(e => g[e]));
ok(g[A1].can.some(p => p.email === OFF) && ![PM, SUP, EST, CREW].some(e => g[A1].can.some(p => p.email === e)), 'an Admin can tick the office person; field, PM and estimator are not offered', g[A1].can);
ok(!(await call(MM1, { act: 'move', key: '2027-03-01', date: '2027-03-02', time: '10:00' })).ok && !(await call(MM2, { act: 'rule', time: '08:00' })).ok && !(await call(PM, { act: 'open', key: '2027-01-15' })).ok && !(await call(OFF, { act: 'note', key: '2027-01-15', text: 'x' })).ok, 'the server says no to anyone else changing, opening or writing');
await call(A1, { act: 'rule', people: [OFF, PM, SUP] });
const go = await call(OFF, { act: 'get' }), gp = await call(PM, { act: 'get' });
ok(go.member === true && !go.admin && gp.member !== true && (await call(SUP, { act: 'get' })).member !== true, 'ticked: the office person has it; a PM or superintendent cannot be ticked in', [go, gp]);
at('2027-02-10T16:00:00Z');
let r = await call(A1, { act: 'move', key: '2027-03-01', date: '2027-03-03', time: '14:30' });
const days = (o, a, b) => K.list(o.cfg, a, b).map(x => x.date + ' ' + x.time);
ok(r.ok && same(days(r, '2027-02-15', '2027-03-31'), ['2027-02-16 09:00', '2027-03-03 14:30', '2027-03-15 09:00']), 'one meeting moved: only that one', days(r, '2027-02-15', '2027-03-31'));
r = await call(A2, { act: 'cancel', key: '2027-04-01' });
ok(r.ok && same(days(r, '2027-04-01', '2027-04-30'), ['2027-04-15 09:00']), 'one cancelled: only that one', days(r, '2027-04-01', '2027-04-30'));
r = await call(A1, { act: 'rule', time: '13:00', mins: 45 });
ok(same(days(r, '2027-01-01', '2027-04-30'), ['2027-01-15 09:00', '2027-02-01 09:00', '2027-02-16 13:00', '2027-03-03 14:30', '2027-03-15 13:00', '2027-04-15 13:00']), 'the general time: only later ones that were not moved by hand; the past stays as it was, the cancelled one stays away', days(r, '2027-01-01', '2027-04-30'));
r = await call(A1, { act: 'back', key: '2027-04-01' }); ok(days(r, '2027-04-01', '2027-04-02')[0] === '2027-04-01 13:00', 'a cancelled one can be put back');
await call(A1, { act: 'cancel', key: '2027-04-01' });
r = await call(A1, { act: 'rule', work: [pd.id] }); ok(days(r, '2027-02-10', '2027-02-20')[0] === '2027-02-15 13:00', 'the company works Presidents’ Day: back to its normal day', days(r, '2027-02-10', '2027-02-20'));
r = await call(A1, { act: 'rule', work: [] }); ok(days(r, '2027-02-10', '2027-02-20')[0] === '2027-02-16 13:00', 'ticked again: the day after');
const no = [await call(A1, { act: 'move', key: '2027-01-01', date: '2027-03-09', time: '09:00' }), await call(A1, { act: 'move', key: '2027-05-01', date: '2027-02-31', time: '09:00' }), await call(A1, { act: 'move', key: '2027-05-01', date: '2027-05-04', time: '99:00' }), await call(A1, { act: 'move', key: '2027-01-15', date: '2027-03-09', time: '09:00' }), await call(A1, { act: 'move', key: '2027-05-01', date: '2027-02-01', time: '09:00' }), await call(A1, { act: 'rule', time: 'noon' }), await call(A1, { act: 'move', key: '2027-05-01', date: '2027-05-17', time: '09:00' })];
ok(no.every(x => !x.ok && x.error), 'a wrong date or time, January 1, a past meeting, a day in the past or a day that already has the meeting is refused in words', no.map(x => x.error));

const seat = { 'Admin': 'admin', 'Owner': 'admin', 'Admin Assistant': 'ok', 'Office Manager': 'ok', 'Bookkeeper': 'ok', 'Marketing Manager': 'mkt', 'Project Manager': '', 'Assistant PM': '', 'Superintendent': '', 'Estimator': '', 'Field Crew': '', 'Painter': '', 'Subcontractor': '', 'Customer': '' };
ok(Object.keys(seat).every(x => K.seat(x) === seat[x]), 'by position: an “Admin Assistant” is the office (an Admin ticks it), a painter is field', Object.keys(seat).map(x => x + ':' + K.seat(x)));
for (const w of ['customer@demo.example', 'sub@demo.example']) { const x = await call(w, { act: 'open', key: '2027-03-15' }), y = await call(w, { act: 'get' }); ok(!x.ok && !y.ok && x.st >= 400 && y.st >= 400 && !x.agenda && !y.cfg, 'a signed-in ' + w.split('@')[0] + ' is refused', [x, y]); }
const { readFileSync, existsSync } = await import('fs'); ok(['portal.html', 'portal-app.js', 'subportal/index.html', 'netlify/functions/portal.js', 'netlify/functions/bid-hub.js'].every(f => !existsSync(path.join(build, f)) || !/mktmeet|Marketing meeting/i.test(readFileSync(path.join(build, f), 'utf8'))), 'the customer portal and the bid site do not know the meeting');

/* ── 3. many at once ── */
console.log('3. many people at once');
const crowd = [A1, A2, MM1, MM2, OFF, A1, A2, MM1, MM2, OFF, A1, A2]; wrote.length = 0;
const all = await Promise.all(crowd.map(e => call(e, { act: 'get' })));
ok(all.every(x => { const l = K.list(x.cfg, '2027-01-01', '2027-12-31'); return l.length === 22 && new Set(l.map(y => y.date)).size === 22; }) && !wrote.length, '12 people open the CRM at the same moment: each meeting once for each, and nothing is written', wrote);
ok(!T.gc_kv.has('schedule'), 'no row is ever saved in the schedule');
const mv = ['2027-06-01', '2027-06-15', '2027-07-01', '2027-07-15', '2027-08-01', '2027-08-15'];
const w = await Promise.all(mv.map((k, i) => call(i % 2 ? A1 : A2, { act: 'move', key: k, date: k.slice(0, 8) + (i % 2 ? '18' : '08'), time: '11:00' })));
r = await call(A1, { act: 'get' }); ok(w.every(x => x.ok) && mv.every(k => (r.cfg.moves[k] || {}).time === '11:00'), 'two Admins change six meetings at the same moment: all six are kept', r.cfg && r.cfg.moves);
DOWN = true; const dn = await call(A1, { act: 'get' }), dw = await call(A1, { act: 'cancel', key: '2027-09-01' }); DOWN = false;
ok(!dn.ok && dn.st === 503 && !dw.ok, 'the database does not answer: it says so, no wrong dates and no "saved"', [dn, dw]);

/* ── 4. what to go over, notes ── */
console.log('4. what to go over, notes');
const doc = { reviews: { r1: { id: 'r1', source: 'google', author: 'Demo K', rating: 5, date: '2027-02-05', at: '2027-02-05T15:00:00Z' }, r0: { id: 'r0', source: 'google', rating: 5, date: '2027-01-20' } },
  posts: { p1: { id: 'p1', title: 'Demo roof tip', status: 'posted', postedAt: '2027-02-04T16:00:00Z' }, p0: { id: 'p0', title: 'Old', status: 'posted', postedAt: '2027-01-20T16:00:00Z' }, p2: { id: 'p2', title: 'Kitchen for $54,321', status: 'waiting' }, p3: { id: 'p3', title: 'Del', status: 'waiting', del: true } },
  experiments: { x1: { id: 'x1', title: 'Yard signs in Bartlett', stage: 'running', createdAt: '2027-01-20T16:00:00Z' }, x2: { id: 'x2', title: 'Short videos', stage: 'idea', createdAt: '2027-02-08T16:00:00Z' } } };
put('gc_mkt_v1', doc);
put('leads', [{ id: 'L1', name: 'Demo Secretname', source: 'Google Ads', attrib: { gclid: 'x' }, stage: 'New Lead', createdAt: '2027-02-03T16:00:00Z', address: '77 Demo Secret St' }, { id: 'L2', name: 'Demo B', source: 'Google Ads', attrib: { gclid: 'x' }, stage: 'Won', createdAt: '2027-02-06T16:00:00Z', wonAmount: 98765 },
  { id: 'L3', name: 'Demo C', source: 'Website', sourceKind: 'website', stage: 'New Lead', createdAt: '2027-02-07T16:00:00Z' }, { id: 'L4', name: 'Demo old', source: 'Website', sourceKind: 'website', createdAt: '2027-01-05T16:00:00Z' }]);
put('projects', [{ id: 'J1', name: 'Demo Oak Kitchen', status: 'Active', contract: 54321 }]);
put('gc_photos', [{ id: 'g1', jobId: 'J1', ref: 'sb:crm-files/a.jpg', at: '2027-02-04T16:00:00Z' }, { id: 'g2', jobId: 'J1', ref: 'sb:crm-files/b.jpg', at: '2027-02-05T16:00:00Z' }, { id: 'g0', jobId: 'J1', ref: 'sb:crm-files/c.jpg', at: '2027-01-05T16:00:00Z' }]);
put('gc_office_tasks', JSON.stringify([{ id: 'T1', label: 'Order door hangers, $450', forRole: 'marketing', done: false }, { id: 'T2', label: 'Done one', forRole: 'marketing', done: true }, { id: 'T3', label: 'Somebody else’s', assignees: [PM], done: false }, { id: 'mkt_pay_1', label: 'Pay the agency', forRole: 'marketing', done: false }]));
let o = await call(MM1, { act: 'open', key: '2027-02-15' }); const by = k => ((o.agenda || []).find(x => x.k === k) || {});
ok(o.ok && o.since === '2027-02-01', 'counted from the last meeting (February 1)', o);
ok(by('leads').n === 3 && /Google Ads 2/.test(by('leads').d) && /Website 1/.test(by('leads').d), 'new leads by source since then', by('leads'));
ok(by('posts').n === 1 && by('waiting').n === 1 && by('reviews').n === 1 && by('photos').n === 2, 'posts out, waiting for approval, reviews, photos', o.agenda);
ok(/Yard signs/.test(by('ideas').d) && by('tasks').n === 1 && /door hangers/.test(by('tasks').d), 'ideas running and new, open marketing tasks (not a pay-out, not somebody else’s)', [by('ideas'), by('tasks')]);
ok(!/54,?321|98,?765|450|Secretname|77 Demo|contract|sold/i.test(JSON.stringify(o)), 'no dollar amount, customer name or address for the marketing person', o);
ok(/^2027-02-01/.test((await call(MM1, { act: 'open', key: '2027-08-15' })).later || '') === false && !!(await call(MM1, { act: 'open', key: '2027-08-15' })).later, 'a meeting months ahead: the list is not there yet and it says from when');
o = await call(MM1, { act: 'open', key: '2027-01-15' }); ok(o.since === '2026-12-28' && by('leads').n === 1, 'the first one counts from the December 28 meeting up to that day', o);
put('gc_mkt_v1', Object.assign({}, doc, { reviews: Object.assign({}, doc.reviews, { r9: { id: 'r9', source: 'google', rating: 4, date: '2026-11-20', replyStatus: 'posted', at: '2027-02-09T15:00:00Z' } }) }));
o = await call(MM1, { act: 'open', key: '2027-02-15' }); ok(by('reviews').n === 1 && !/4 star/.test(by('reviews').d), 'an old review that was answered since the last meeting is not counted as a new one', by('reviews')); put('gc_mkt_v1', doc);
ok(o.cfg && o.cfg.moves && !o.cfg.people && !!(await call(A1, { act: 'open', key: '2027-02-15' })).cfg.people, 'opening a meeting also brings the newest times (a page left open since yesterday); who was ticked goes to Admins only', o.cfg);
T.gc_kv.delete('gc_mkt_v1'); T.gc_kv.delete('leads'); o = await call(A1, { act: 'open', key: '2027-02-15' });
ok(o.ok && !['leads', 'posts', 'waiting', 'reviews', 'ideas'].some(k => by(k).k), 'not known: the line is left out, no made-up zero', o.agenda); put('gc_mkt_v1', doc);
const n1 = await call(A1, { act: 'note', key: '2027-02-01', text: 'Ask for more reviews. Budget $2,500 for signs.' }), n2 = await call(MM1, { act: 'note', key: '2027-02-01', text: 'I film the kitchen on Friday' });
ok(n1.ok && n2.ok, 'notes are saved');
o = await call(MM1, { act: 'open', key: '2027-02-15' });
ok(o.last && o.last.date === '2027-02-01' && o.last.notes.length === 2 && o.last.notes.some(x => /more reviews/.test(x.text)) && !/2,500/.test(JSON.stringify(o)), 'the next meeting shows last meeting’s notes, amounts hidden for marketing', o.last);
o = await call(MM1, { act: 'open', key: '2027-02-01' }); ok(o.mine === 'I film the kitchen on Friday' && o.others.length === 1, 'his own words come back as he wrote them, the other person’s next to them', o);
ok(/2,500/.test(JSON.stringify(await call(A1, { act: 'open', key: '2027-02-01' }))), 'the Admin sees his own words in full');
await Promise.all([A1, A2, MM1, MM2, OFF].map(e => call(e, { act: 'note', key: '2027-02-15', text: 'note of ' + e.split('@')[0] }))); o = await call(A1, { act: 'open', key: '2027-02-15' });
ok(o.mine === 'note of admin1' && o.others.length === 4, 'five people write at the same moment: nobody’s notes are lost', o);
await call(A1, { act: 'note', key: '2027-02-15', text: '' }); const kept = JSON.stringify([...T.gc_lead_inbox_kv.values()]); ok(/note of admin1/.test(kept), 'emptied notes are kept in the history, never purged');

/* ── 5. the phone calendar feed ── */
console.log('5. the phone calendar feed');
at('2027-02-10T16:00:00Z');
const F = require(FN + '/calendar-feed.js'), feed = async n => { const x = await F.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { who: n, t: F._feedSig(n.toLowerCase()) } }); return String(x.body).split('BEGIN:VEVENT').slice(1).filter(b => /Marketing meeting/.test(b)); };
put('schedule', []); let f = await feed('Demo Admin One');
ok(f.length >= 20 && f.filter(b => /DTSTART:20270216T130000/.test(b)).length === 1 && /DTEND:20270216T134500/.test(f.find(b => /20270216/.test(b)) || '') && f.some(b => /20270303T143000/.test(b)) && !f.some(b => /20270401/.test(b)), 'an Admin’s phone calendar: each once, the moved one moved, the cancelled one away', f.length);
ok(new Set(f.map(b => (/UID:(.*)/.exec(b) || [])[1])).size === f.length, 'each with its own fixed id');
ok((await feed('Demo Marketer Two')).length === f.length && (await feed('Demo Desk')).length === f.length && !(await feed('Demo PM')).length && !(await feed('Demo Super')).length && !(await feed('')).length, 'the marketing employee and the ticked office person too; not a PM, superintendent or the company feed');
ok(!sent.length, 'nothing went to anyone: no text, e-mail or push', sent);
console.log('MKTMEET_fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
