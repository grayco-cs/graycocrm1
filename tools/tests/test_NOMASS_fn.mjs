/* test_NOMASS_fn.mjs — patches NOMASS + CUST95 (owner 12/23: "never think it's ok to mass email or text anyone, don't let that happen";
   "9-5 max"). The real server guard (pause.js → custquiet / mailguard) with a made-up database and made-up numbers; nothing leaves this
   machine. It counts what would really go out. */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.TZ = 'America/Chicago';
Object.assign(process.env, { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_KEY: 'svc.k.k', TWILIO_ACCOUNT_SID: 'ACx', TWILIO_AUTH_TOKEN: 't', TWILIO_FROM: '+19015550100', RESEND_API_KEY: 'r' });
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + (x === undefined ? '' : ' — ' + JSON.stringify(x))); } };
const log0 = console.log; const quietLog = async fn => { const o = console.log; console.log = (...a) => { if (process.env.DBG && /nomass\] (card|ledger)/.test(a[0])) o(a[0]); }; try { return await fn(); } finally { console.log = o; } };
/* clock */
const realNow = Date.now.bind(Date); let T = realNow(); Date.now = () => T; const at = iso => { T = Date.parse(iso); };
/* database: rows per table, real compare-and-set */
let DB = {}, OUT = [], down = null, seq = 0;
const row = (t, k) => (DB[t] = DB[t] || {})[k];
const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { 'Content-Type': 'application/json' } });
const LAG = () => new Promise(r => setImmediate(r));
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(String(url)), m = (o.method || 'GET').toUpperCase(); await LAG();
  if (u.hostname === 'api.twilio.com') { const p = new URLSearchParams(String(o.body)); OUT.push({ sms: 1, to: p.get('To'), body: p.get('Body'), t: T }); return J({ sid: 'SM' + (++seq) }, 201); }
  if (u.hostname === 'api.resend.com') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => OUT.push({ mail: 1, to: [].concat(x.to).join(','), subject: x.subject, t: T })); return J({ id: 'e' + (++seq) }); }
  if (u.hostname !== 'db.test') throw new Error('no network in a test: ' + u.hostname);
  const tb = u.pathname.replace('/rest/v1/', '');
  if (/^rpc\//.test(tb)) return J({}, 404);
  const key = (u.searchParams.get('key') || '').replace(/^eq\./, '');
  if (down && down(tb, key || (() => { try { return JSON.parse(o.body).key; } catch (e) { return ''; } })())) return J({ message: 'down' }, 500);
  if (m === 'GET') { if (key && !/^in\./.test(key)) { const r = row(tb, key); return J(r ? [{ key, value: r.value, updated_at: r.at }] : []); } return J(Object.entries(DB[tb] || {}).filter(([k]) => !key || key.includes(k)).map(([k, r]) => ({ key: k, value: r.value, updated_at: r.at }))); }
  const b = o.body ? JSON.parse(o.body) : {};
  if (m === 'POST') { (Array.isArray(b) ? b : [b]).forEach(x => { if (!x.key) return; const ex = row(tb, x.key); if (ex && !/merge-duplicates/.test((o.headers || {}).Prefer || '')) throw 0; (DB[tb] = DB[tb] || {})[x.key] = { value: x.value, at: 'v' + (++seq) }; }); return J([], 201); }
  if (m === 'PATCH') { const r = row(tb, key), w = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (w && r.at !== w)) return J([]); r.value = b.value; r.at = 'v' + (++seq); return J([{ key }]); }
  return J([]);
};
const F0 = globalThis.fetch; const wrapF = async (u, o) => { try { return await F0(u, o); } catch (e) { if (e === 0) return J({ message: 'duplicate' }, 409); throw e; } }; globalThis.fetch = wrapF;
const FN = new URL('../../netlify/functions/', import.meta.url).pathname;
/* one server process = one fresh set of modules, the same database */
function server(){ Object.keys(require.cache).forEach(k => { if (k.includes('/netlify/functions/') || /-core\.js$/.test(k)) delete require.cache[k]; }); globalThis.fetch = wrapF; require(FN + '_lib/pause.js').install(); require(FN + '_lib/newcust.js')._t.set({ off: true }); /* the new-customers-only rule has its own test (NEWONLY) */ const f = globalThis.fetch;
  const S = { f, CQ: require(FN + '_lib/custquiet.js'), GL: require(FN + '_lib/golive.js'), CR: require(FN + 'cust-release.js'), P: require(FN + '_lib/pause.js'), core: require(FN + 'portal.js')._core, stale: require(FN + '_lib/custstale.js') }; S.P._clock.now = () => T; return S; }
/* a second server at the same time: its own copy of the code (same database) */
function other(){ const fs = require('fs'), path = require('path'), d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'nomass-')), R = path.join(FN, '..', '..'); fs.cpSync(FN, d + '/netlify/functions', { recursive: true }); fs.readdirSync(R).filter(f => /\.js(on)?$/.test(f)).forEach(f => fs.copyFileSync(path.join(R, f), path.join(d, f)));
  process.on('exit', () => { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} }); const L = d + '/netlify/functions/', keep = globalThis.fetch; globalThis.fetch = wrapF; require(L + '_lib/newcust.js')._t.set({ off: true }); const P = require(L + '_lib/pause.js'); P.install(); P._clock.now = () => T; const f = globalThis.fetch; globalThis.fetch = keep; return { f, CQ: require(L + '_lib/custquiet.js') }; }
let S; function fresh(iso, o){ at(iso); DB = {}; OUT = []; down = null; S = server(); DB.gc_kv = Object.assign({ gc_data_entry: undefined }, {}); delete DB.gc_kv.gc_data_entry; Object.assign(DB.gc_kv, (o || {}).kv || {}); }
const sms = (to, body, srv) => (srv || S).f('https://api.twilio.com/2010-04-01/Accounts/ACx/Messages.json', { method: 'POST', body: new URLSearchParams({ To: '+1' + to, From: '+19015550100', Body: body }).toString() });
const mail = (to, subject, html) => S.f('https://api.resend.com/emails', { method: 'POST', body: JSON.stringify({ from: 'a@grayco-cs.com', to: [to], subject, html }) });
const ph = i => '901555' + String(2000 + i), NAMES = 'Sam,Ann,Lee,Kim,Joe,Max,Ivy,Gus,Eve,Ned,Ola,Pam,Quinn,Ray,Sue,Tom,Una,Vic,Wes,Zoe'.split(',');
const autoText = (i, srv) => srvAuto(srv || S, i, () => sms(ph(i), 'GrayCo: Hi ' + NAMES[i % 20] + ', a friendly reminder — your invoice #' + (1000 + i) + ' for $' + (900 + i * 7) + '.00 is due tomorrow. See it and pay in your GrayCo Portal: portal.grayco-cs.com/#t=abc' + i + ' Reply STOP to opt out.', srv));
const srvAuto = (srv, i, fn) => srv.CQ.run('customer', fn, { mainFive: 'ctext_due:due|INV' + i + '|1', pid: 'PRJ' + i, cust: 'C' + i });
const cards = () => { const v = row('gc_kv', 'gc_approval_queue'); let l = v ? v.value : []; if (typeof l === 'string') l = JSON.parse(l); return (l || []).filter(x => x.kind === 'mass_hold'); };
const queue = st => ((row('gc_lead_inbox_kv', 'gc_cust_quiet') || {}).value || { items: [] }).items.filter(x => !st || x.status === st);
async function runTo(iso){ const end = Date.parse(iso); while (T < end) { T += 5 * 60000; await S.CR._t.customerTurn({}); } }
const noStale = () => S.CQ._t.setStale(async () => '');

/* 1 — 60 customers due at 9:00 */
await quietLog(async () => { fresh('2027-02-02T09:00:00-06:00'); noStale(); for (let i = 0; i < 60; i++) await autoText(i); });
{ const now0 = OUT.length, held = queue('held').length, m = queue('mass').length;
  ok(now0 === 1, '60 due at 9:00: 1 goes at 9:00', { now0, held, m }); ok(held === 4 && m === 55, '4 wait their turn, 55 are stopped on the card', { held, m });
  ok(cards().length === 1 && /5[05] more people/.test(cards()[0].title) && cards()[0].status === 'waiting' && cards()[0].meta.neverAuto, 'ONE approval card', cards().map(c => c.title));
  await quietLog(() => runTo('2027-02-02T17:30:00-06:00')); const gaps = OUT.slice(1).map((x, i) => x.t - OUT[i].t);
  ok(OUT.length === 5, 'the whole day, nobody approves: 5 of 60 go out', OUT.length); ok(Math.min(...gaps) >= 4.5 * 60000, 'at least 4.5 minutes between two', gaps);
  ok(/ 55 more people/.test(cards()[0].title) && cards().length === 1, 'the card says 55', cards().map(c => c.title));
  /* approved the next morning */
  await quietLog(async () => { at('2027-02-03T08:00:00-06:00'); const r = await S.CQ.massApprove(cards()[0].meta.mass); if (r !== 55) throw new Error('approve ' + r); await runTo('2027-02-03T08:55:00-06:00'); });
  ok(OUT.length === 5, 'approved at 8 AM: nothing before 9', OUT.length); await quietLog(() => runTo('2027-02-03T10:00:00-06:00')); const h1 = OUT.length - 5;
  ok(h1 >= 11 && h1 <= 13, 'approved: they go one by one (about 12 an hour), not at once', h1); await quietLog(() => runTo('2027-02-03T17:30:00-06:00')); ok(OUT.length === 60, 'approved: all 60 got it once by the end of the day', OUT.length); ok(new Set(OUT.map(x => x.to)).size === 60, 'nobody twice'); }

/* 2 — loops of 200 */
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); noStale(); for (let i = 0; i < 200; i++) await autoText(i); await runTo('2027-02-02T17:30:00-06:00'); });
ok(OUT.length === 5 && cards().length === 1, 'an automation loop of 200: 5 go, one card', { out: OUT.length, cards: cards().length }); ok(queue('mass').length === 100, 'at most 100 are kept for the card, the rest is dropped', queue('mass').length);
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); for (let i = 0; i < 200; i++) await sms(ph(i), 'Hi ' + NAMES[i % 20] + ', GrayCo will be in your area this week. Call us for a free roof check, we would love to help you out.'); });
ok(OUT.length === 5, 'a bug / unmarked job looping 200 texts: 5 go', OUT.length);
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); await S.CQ.byPerson(async () => { for (let i = 0; i < 200; i++) await S.CQ.run('customer', () => mail('c' + i + '@example.com', 'Your invoice #' + i + ' from GrayCo', '<p>Hello ' + NAMES[i % 20] + ', your invoice is ready. Thank you for your business with us.</p>'), { person: true }); }); });
ok(OUT.length === 12 && cards().length === 1, '200 e-mails from one staff screen: 12 go, one card', { out: OUT.length, cards: cards().length });
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); for (let i = 0; i < 200; i++) await S.CQ.run('manual', () => sms(ph(i), 'We have openings next week for new roofs. Interested?'), { manual: true }); });
ok(OUT.length === 5 && cards().length === 1, 'the same typed words to 200 people: 5 go, one card', OUT.length);
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); for (let i = 0; i < 200; i++) await S.CQ.run('customer', () => S.f('https://api.resend.com/emails/batch', { method: 'POST', body: JSON.stringify([...Array(50)].map((_, k) => ({ from: 'a@grayco-cs.com', to: ['b' + i + '_' + k + '@example.com'], subject: 'News from GrayCo', html: 'Spring sale on every roof' }))) })); });
ok(OUT.length === 0, 'batches of 50 addresses: none go', OUT.length);
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); for (let i = 0; i < 200; i++) await autoText(7); }); ok(OUT.length === 1, 'a loop of 200 to ONE customer: 1 goes', OUT.length);

/* 3 — two functions at once */
await quietLog(async () => { fresh('2027-02-02T11:00:00-06:00'); const A = S, B = other(); B.CQ._t.setStale(async () => ''); A.CQ._t.setStale(async () => ''); await Promise.all([...Array(30)].flatMap((_, i) => [autoText(i, A), autoText(i + 30, B)])); });
{ const n = queue('held').length + OUT.length; ok(OUT.length === 1 && n <= 5, 'two functions at once, 30 each: 1 now, at most 5 in all', { out: OUT.length, all: n, card: cards().length }); await quietLog(() => runTo('2027-02-02T17:30:00-06:00')); ok(OUT.length <= 5, 'and at most 5 by the end of the day', OUT.length); ok(cards().length === 1, 'still ONE card', cards().length); }

/* 4 — the counter cannot be read */
await quietLog(async () => { fresh('2027-02-02T11:00:00-06:00'); down = (t, k) => /gc_send_mass|gc_cust_quiet/.test(k); for (let i = 0; i < 20; i++) await autoText(i); for (let i = 0; i < 20; i++) await sms(ph(50 + i), 'Automatic note number to a person about nothing much'); });
ok(OUT.length === 0, 'counter unreadable: 0 of 40 automatic sends go', OUT.length); let r4;
await quietLog(async () => { r4 = await autoText(3); }); ok(r4.status === 503, 'the job is told it did NOT go (it tries again later)', r4.status);
await quietLog(async () => { await S.CQ.run('manual', () => sms(ph(90), 'Running ten minutes late, sorry'), { manual: true }); }); ok(OUT.length === 1, 'counter unreadable: a person\'s own text to one person still goes', OUT.length);
await quietLog(async () => { for (let i = 0; i < 50; i++) await S.CQ.run('manual', () => sms(ph(100 + i), 'Big sale on every roof this week, call us now'), { manual: true }); }); ok(OUT.length === 6, 'counter unreadable: the same typed words to 50 people still stop at 5', OUT.length - 1);
await quietLog(async () => { down = null; DB.gc_lead_inbox_kv = {}; OUT = []; down = t => true; for (let i = 0; i < 10; i++) await autoText(i); }); ok(OUT.length === 0, 'the whole database down: no automatic send goes', OUT.length);

/* 5 — January 4: a pile of held messages (kept from before the go-live; then a pile dated after it, e.g. a restored list) */
const pile = heldAt => [...Array(80)].map((_, i) => ({ id: 'cq_old' + i, kind: 'sms', to: '+1' + ph(i), from: '+19015550100', body: 'GrayCo: Hi ' + NAMES[i % 20] + ', your new portal is ready. Sign in any time to see your job at portal.grayco-cs.com/#t=z' + i, heldAt, releaseAt: '2027-01-04T06:00:00.000Z', status: 'held', tries: 0, meta: {}, who: ['t:' + ph(i)] }));
for (const [name, heldAt, cap] of [['kept from before the go-live', '2026-12-31T20:00:00.000Z', 0], ['dated after the go-live (a restored list)', '2027-01-04T06:06:00.000Z', 40]]) {
  await quietLog(async () => { fresh('2027-01-04T00:05:00-06:00'); noStale(); DB.gc_lead_inbox_kv = { gc_cust_quiet: { value: { items: pile(heldAt) }, at: 'v0' } }; await runTo('2027-01-04T09:00:00-06:00'); });
  const nine = OUT.length; await quietLog(() => runTo('2027-01-04T10:00:00-06:00')); const h = OUT.length; await quietLog(() => runTo('2027-01-04T17:30:00-06:00')); const hr = Math.max(0, ...OUT.map(x => OUT.filter(y => y.t >= x.t && y.t < x.t + 3600000).length));
  ok(nine <= 1 && OUT.length <= cap && hr <= 12, 'January 4, 80 held messages ' + name + ': never at once', { nine, firstHour: h, day: OUT.length, hr }); ok(OUT.every(x => { const g = new Date(x.t).getHours(); return g >= 9 && g < 17; }) && cards().length <= 1, 'all between 9 AM and 5 PM, one card');
  log0('     January 4 pile of 80 ' + name + ': at 9:00 ' + nine + ', first hour ' + h + ', most in an hour ' + hr + ', whole day ' + OUT.length + ', on the card ' + queue('mass').length);
}
/* 5b — the same pile made by automations */
await quietLog(async () => { fresh('2027-02-01T00:05:00-06:00'); noStale(); const items = [...Array(80)].map((_, i) => ({ id: 'cq_a' + i, kind: 'sms', to: '+1' + ph(i), body: 'GrayCo: your invoice is due, please see it in your portal ' + NAMES[i % 20], heldAt: '2027-01-31T20:00:00.000Z', releaseAt: '2027-02-01T06:00:00.000Z', status: 'held', auto: true, key: 'ctext_due:due|I' + i + '|1', meta: { mainFive: 'ctext_due:due|I' + i + '|1' }, tries: 0, who: ['t:' + ph(i)] }));
  DB.gc_lead_inbox_kv = { gc_cust_quiet: { value: { items }, at: 'v0' } }; await runTo('2027-02-01T17:30:00-06:00'); });
{ const hr = Math.max(...OUT.map(x => OUT.filter(y => y.t >= x.t && y.t < x.t + 3600000).length)); ok(OUT.length === 12 && hr <= 5, 'a restored pile of 80 automatic ones: 12 in the day, 5 an hour, the rest on one card', { out: OUT.length, hr, cards: cards().length, mass: queue('mass').length }); ok(cards().length === 1, 'one card', cards().length); }

/* 6 — subs, and what must keep working */
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); for (let i = 0; i < 40; i++) await S.CQ.run('trade', () => mail('sub' + i + '@example.com', 'New bid posted near you', '<p>A new job is open for bids. Sign in to see the plans and send your number.</p>')); }); ok(OUT.length === 5 && cards().length === 1, 'a job writing 40 subs by itself: 5 go, one card', OUT.length);
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); await S.CQ.byPerson(async () => { for (let i = 0; i < 40; i++) await S.CQ.run('trade', () => mail('sub' + i + '@example.com', 'GrayCo invited you to bid: School roof', '<p>GrayCo invited you to bid. Open the plans and send your number.</p>')); }); }); ok(OUT.length === 12 && cards().length === 1, 'a person inviting 40 subs: 12 go, 28 on one card', { out: OUT.length, mass: queue('mass').length });
await quietLog(async () => { at('2027-02-02T10:30:00-06:00'); await S.CQ.massApprove(cards()[0].meta.mass); await S.CR._t.customerTurn({}); }); ok(OUT.length === 22, 'the office approves: 10 a run', OUT.length); await quietLog(() => runTo('2027-02-02T10:45:00-06:00')); ok(OUT.length === 40, 'all 40 within 15 minutes', OUT.length);
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); for (let i = 0; i < 20; i++) await S.CQ.run('staff', () => sms(ph(i), 'Notice from GrayCo: the shop is closed Friday. ' + i), {}); }); ok(OUT.length === 20 && !cards().length, 'the staff notice to 20 employees: all go, no card', OUT.length);
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); for (let i = 0; i < 30; i++) await S.CQ.run('reply', () => sms(ph(i), 'Your GrayCo code is ' + (100000 + i)), {}); }); ok(OUT.length === 30, 'sign-in codes: all go', OUT.length);
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); const t = ['On my way, there in 20', 'Can we move to Tuesday morning?', 'The tile came in today', 'Your color sample is on the porch', 'Did you get my estimate?', 'Permit is approved', 'Thanks for the coffee!', 'Painter starts at 8', 'Please call when you can', 'All done, gate is locked']; for (let i = 0; i < 10; i++) await S.CQ.run('manual', () => sms(ph(i), t[i]), { manual: true }); }); ok(OUT.length === 10 && !cards().length, 'a PM texting 10 different customers their own words: all go', OUT.length);
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); noStale(); for (let i = 0; i < 30; i++) await autoText(i); await S.CQ.massReject(cards()[0].meta.mass); await runTo('2027-02-02T17:30:00-06:00'); }); ok(OUT.length === 5 && !queue('mass').length, 'Don\'t send: nobody on the card gets it', OUT.length);
/* the card through the real Approvals action */
await quietLog(async () => { fresh('2027-02-02T10:00:00-06:00'); noStale(); for (let i = 0; i < 20; i++) await autoText(i); }); { const c = cards()[0]; let a; await quietLog(async () => { a = await S.core.aqSend(c, new Date(T)); }); ok(a && a.ok && queue('mass').length === 0 && queue('held').length === 19, 'aqSend on the card lets its messages take their turn', { a, m: queue('mass').length, h: queue('held').length });
  const ex = require(FN + '_lib/autoappr.js'); ok((ex.excluded || (ex._t || {}).excluded || (() => 'x'))(c, null) !== '', 'the card is never approved by the 24-hour rule'); }

/* 8 — CUST95: 9 AM–5 PM, one automatic message a day and three a week per customer, nothing late */
const auto1 = (key, body, pid) => S.CQ.run('customer', () => sms(ph(1), body), { mainFive: key, pid: pid || 'PRJ1', cust: 'C1' });
await quietLog(async () => { fresh('2027-02-01T07:00:00-06:00'); noStale(); await auto1('ctext_invoice:inv|A', 'Your invoice A is ready'); await runTo('2027-02-01T08:55:00-06:00'); }); ok(OUT.length === 0 && queue('held').length === 1, 'an automatic text at 7 AM waits', OUT.length);
await quietLog(() => runTo('2027-02-01T09:05:00-06:00')); ok(OUT.length === 1 && new Date(OUT[0].t).getHours() === 9, 'and goes from 9 AM', OUT.length);
await quietLog(async () => { T += 60000; await S.CQ.run('customer', () => mail('sam@example.com', 'Your invoice A', '<p>Invoice A is ready</p>'), { mainFive: 'ctext_invoice:inv|A', pid: 'PRJ1', cust: 'C1' }); }); ok(OUT.length === 2, 'the e-mail of the same message goes with it', OUT.length);
await quietLog(async () => { at('2027-02-01T13:00:00-06:00'); await auto1('ctext_sign7:sign7|Q', 'Paper B still waits for your signature'); }); ok(OUT.length === 2, 'a second automatic message the same day waits', OUT.length);
await quietLog(() => runTo('2027-02-02T09:10:00-06:00')); ok(OUT.length === 3, '… until the next day', OUT.length);
await quietLog(async () => { at('2027-02-03T10:00:00-06:00'); await auto1('ctext_due:due|A|3', 'Invoice A is due in three days'); at('2027-02-04T10:00:00-06:00'); await auto1('ctext_due:due|A|1', 'Invoice A due tomorrow, a reminder'); }); ok(OUT.length === 4, 'three a week, the fourth waits', OUT.length);
await quietLog(() => runTo('2027-02-07T17:00:00-06:00')); ok(OUT.length === 4 && queue('skipped').length === 1, 'and is dropped after 3 days, not sent late', { o: OUT.length, q: queue('skipped').map(x => x.error) });
await quietLog(async () => { fresh('2027-02-01T18:00:00-06:00'); await S.CQ.run('manual', () => sms(ph(1), 'See you tomorrow, Dana'), { manual: true }); }); ok(OUT.length === 1, 'a text a person typed goes at 6 PM');
await quietLog(async () => { await S.CQ.run('emergency', () => sms(ph(2), 'We are on the way to the leak'), {}); }); ok(OUT.length === 2, 'an emergency goes at any hour');
await quietLog(async () => { await S.CQ.run('trade', () => mail('sub1@example.com', 'Plans updated', '<p>See the new plans</p>')); }); ok(OUT.length === 3, 'a sub e-mail keeps 7 AM–7 PM', OUT.length);
/* the real "is it still true?" check */
{ let paid = false, signed = false; const mk = (key, extra) => Object.assign({ key, heldAt: new Date(T).toISOString() }, extra); at('2027-02-03T09:00:00-06:00');
  S.stale._D.data = async () => ({ invs: [{ id: 'I1', amount: 100, dueDate: '2027-02-04', status: 'Sent', emailedAt: '2027-01-05T16:00:00.000Z' }], projects: [{ id: 'P1', status: 'active' }] }); S.stale._D.core = () => Object.assign({}, S.core, { invBalance: () => paid ? 0 : 100 }); S.stale._D.list = async () => [{ id: 'Q1', status: signed ? 'signed' : 'pending' }];
  S.stale._D.welcome = async () => ({ items: [{ id: 'w1', apptId: 'S1' }], appts: { S1: { startMs: T + 3600000, key: 'a', status: 'ok' } } });
  ok(await S.stale.why(mk('ctext_due:due|I1|1'), T) === '' && await S.stale.why(mk('ctext_sign7:sign7|Q1'), T) === '' && await S.stale.why(mk('welcome_appt:w1'), T) === '', 'still true → it goes');
  paid = true; signed = true; ok(/paid/.test(await S.stale.why(mk('ctext_due:due|I1|1'), T)) && /paid/.test(await S.stale.why(mk('ctext_invoice:inv|I1'), T)), 'paid meanwhile → dropped'); ok(/signed/.test(await S.stale.why(mk('ctext_sign7:sign7|Q1'), T)), 'signed meanwhile → dropped');
  paid = false; ok(/day passed/.test(await S.stale.why(mk('ctext_due:due|I1|1'), T + 86400000)), '"due tomorrow" on the wrong day → dropped'); ok(/passed/.test(await S.stale.why(mk('welcome_appt:w1'), T + 7200000)), 'appointment time passed → dropped'); ok(/again/.test(await S.stale.why(mk('thank_you_queue:thanks|P1'), T)), 'job opened again → no thank-you'); }

/* 7 — every sender is behind the guard */
{ const fs = await import('fs'), path = await import('path'); const bad = [];
  for (const f of fs.readdirSync(FN).filter(x => x.endsWith('.js'))) { const src = fs.readFileSync(path.join(FN, f), 'utf8'); if (/^(db-watch-scheduled)\.js$/.test(f)) continue; const sends = /api\.resend\.com|api\.twilio\.com|_lib\//.test(src); if (sends && !/_lib\/pause(\.js)?'\)\.install\(\)/.test(src)) bad.push(f); }
  ok(bad.every(f => f === 'gdrive.js'), 'every function file installs the guard before anything else (only the staff database alarm and the Drive reader do not)', bad);
  const raw = fs.readdirSync(FN + '_lib').filter(f => /__gcRaw/.test(fs.readFileSync(FN + '_lib/' + f, 'utf8')) && f !== 'pause.js').filter(f => { const src = fs.readFileSync(FN + '_lib/' + f, 'utf8'); return /(rawFetch\(\)|raw)\s*\(\s*'https:\/\/api\.(resend|twilio)/.test(src); }); ok(raw.length === 0, 'no library sends with the unguarded fetch', raw); }
log0((fail ? 'FAILED ' : 'NOMASS: all passed ') + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
