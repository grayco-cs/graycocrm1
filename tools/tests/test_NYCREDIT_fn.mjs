// test_NYCREDIT_fn.mjs [repo] — the New Year's $100 (owner 12/31/2026): who signs up on the website December 31 or January 1 gets $100 of
// GrayCo credit, once; staff put it on the job's invoice. Offline (custportal_world.mjs); made-up people.
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
let bad = 0; const ok = (c, m, i) => { console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 300))); if (!c) bad++; };
process.env.WEBSITE_MIN_SECONDS = '0'; process.env.WEBSITE_RATE = '50';
import { createRequire as cr_ } from 'module'; import path_ from 'path'; const require_ = cr_(import.meta.url);
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href), R = require(path.join(W.FNDIR, '_lib/referral.js')), WI = require(path.join(W.FNDIR, 'website-intake.js'));
W.setAt('2026-12-31T20:30:00Z'); W.seedSample({ photos: 5, crmDocs: false }); W.resetCaches();
let ip = 1; const H = () => ({ origin: 'https://grayco-cs.com', 'x-forwarded-for': '10.1.1.' + (ip++), 'content-type': 'application/json' });
const sign = async (name, phone, email, o) => { const t = JSON.parse((await WI.handler({ httpMethod: 'GET', headers: H(), queryStringParameters: { form: '1' } })).body).token;
  const r = await WI.handler({ httpMethod: 'POST', headers: H(), queryStringParameters: {}, body: JSON.stringify(Object.assign({ type: 'referral', name, phone, email, how_know: "New Year's $100 on the website", via: 'grayco-cs.com new year 2027', page: 'https://grayco-cs.com/', website: '', token: t }, o)) }); return Object.assign({ st: r.statusCode }, JSON.parse(r.body)); };
const mem = async e => (await R.members()).find(m => m.email === e), bal = async e => { const m = await mem(e); return m ? R.balance(m.id) : null; };
let r = await sign('Rosa Demo', '901-555-0142', 'rosa.demo@gmail.com');
ok(r.st === 200 && /^R-/.test(r.member.code) && r.credit === 100, 'December 31: the sign-up answers with the member code and $100', r); ok(await bal('rosa.demo@gmail.com') === 100, '$100 is on the balance');
r = await sign('Rosa Demo', '901-555-0142', 'rosa.demo@gmail.com'); ok(r.credit === 100 && await bal('rosa.demo@gmail.com') === 100, 'signing up twice: still $100, not $200', r);
r = await sign('Rosa D', '(901) 555-0142', 'rosa.second@gmail.com'); ok(await bal('rosa.second@gmail.com') === 0 && !r.credit, 'the same phone with another e-mail: no second $100', r);
const old = (await R.upsertMember({ name: 'Olive Early', email: 'olive.early@gmail.com', phone: '901-555-0150', source: 'website' })).member; ok(await R.balance(old.id) === 0, '(a member the page saved without the gift)');
W.setAt('2027-01-01T18:00:00Z'); r = await sign('Jan One', '901-555-0151', 'jan.one@gmail.com'); ok(r.credit === 100, 'January 1: $100 too', r);
const sw = await R.sweep({ force: true }); ok(await R.balance(old.id) === 100, 'the hourly run gives it to the one who missed it', sw); await R.sweep({ force: true }); ok(await R.balance(old.id) === 100, 'and only once');
const ov = await R.overview(), row = ov.members.find(m => m.email === 'rosa.demo@gmail.com'); ok(row && row.balance === 100 && ov.ledger.some(e => e.memberId === row.id && /New Year/.test(e.note)), 'the CRM (Marketing → Referral program) shows the member, $100 and why', row);
const ap = await R.applyCredit({ memberId: row.id, pid: W.S.pid || W.get('projects')[0].id, amount: 100, by: 'office', key: 'k1' }); ok(ap.code === 200 && await bal('rosa.demo@gmail.com') === 0, 'staff put the $100 on a job: the balance is $0', ap); await R.sweep({ force: true }); ok(await bal('rosa.demo@gmail.com') === 0, 'used credit does not come back');
/* owner 12/31: "That credit gets recorded on customers own portal": the member's job page shows it by itself (their e-mail is on the job) */
{ const own = { id: 'PJAN', name: 'Jan kitchen', client: 'Jan One', clientEmail: 'jan.one@gmail.com', clientPhone: '9015550151' }, no = { id: 'PNO', name: 'Other', client: 'Otto Other', clientEmail: 'otto@example.test', clientPhone: '9015550151' };
  const a = (await R.portal({}, own, { op: 'state' }, {})).body, b = (await R.portal({}, no, { op: 'state' }, {})).body;
  ok(a.balance === 100 && a.history.some(h => h.amount === 100 && /New Year/.test(h.text)), 'the customer\'s own portal shows $100 and "New Year" in the credit history', a.history); ok(!b.member && !b.balance, 'nobody else\'s portal shows it', b.member); }
/* owner 12/31: "make sure all of it can be used in portal and counts and we account for it when it's used" */
{ const P0 = W.get('projects')[0], own = Object.assign({}, P0, { client: 'Jan One', clientEmail: 'jan.one@gmail.com', clientPhone: '9015550151' }), costs = () => (W.get('expenses') || []).filter(e => e.referralUse), n0 = costs().length;
  const u = await R.portal({}, own, { op: 'use', amount: 60, nonce: 'n1' }, {}); ok(u.code === 200 && u.body.balance === 40, 'the customer uses $60 in the portal, no approval: $40 is left', u.body);
  const u2 = await R.portal({}, own, { op: 'use', amount: 60, nonce: 'n1' }, {}); ok(u2.body.balance === 40, 'the same tap twice counts once', u2.body);
  const pe = (await R.pending()).find(x => x.pid === own.id && x.amount === 60); ok(!!pe && costs().length === n0, 'it waits for the job\'s invoice; nothing is in the books yet', pe);
  await R.markApplied(pe.id, 'INV_T1', 'office'); const c1 = costs().slice(n0)[0]; ok(costs().length === n0 + 1 && c1.amt === 60 && c1.overhead === true && !c1.pid && c1.category === 'Marketing' && c1.date === '2027-01-01', 'on the invoice: one $60 marketing cost, not a job cost, dated that day', c1);
  await R.markApplied(pe.id, 'INV_T1', 'office'); await R.sweep({ force: true }); ok(costs().length === n0 + 1, 'booked once, also after the hourly run');
  const g = await R.portal({}, own, { op: 'gift', amount: 40, nonce: 'g1' }, {}), code = g.body.gift && g.body.gift.code; const rd = await R.portal({}, own, { op: 'redeem', code }, {}); const pg = (await R.pending()).find(x => x.kind === 'card'); ok(!!code && rd.code === 200 && !!pg, 'a gift code made and used in the portal', rd.body);
  await R.markApplied(pg.id, 'INV_T1', 'office'); ok(costs().length === n0 + 2 && costs().slice(-1)[0].amt === 40, 'the gift code is booked too: one $40 cost'); ok((await R.portal({}, own, { op: 'state' }, {})).body.balance === 0, 'the balance is $0');
  { const SB = require_(path_.join(process.argv[2] || process.cwd(), 'netlify/functions/_lib/samebuy.js')), a1 = Object.assign({}, c1, { id: 'EXP_CREDIT_A', invNum: 'RL_A', amt: 100 }), b1 = Object.assign({}, a1, { id: 'EXP_CREDIT_B', invNum: 'RL_B' }), f = SB.find(b1, [a1]); ok(!f.sure, 'two customers use $100 on the same day: not taken for the same cost twice', f); } }
W.setAt('2027-01-04T05:30:00Z'); r = await sign('Sunday Sue', '901-555-0160', 'sunday.sue@gmail.com'); ok(r.credit === 100, 'Sunday night, 11:30 PM: $100 too', r);
{ /* a post brings a rush: 60 sign-ups in an hour, everybody gets the code and the $100; a real request in between is still a lead */
  const D = require(path.join(W.FNDIR, '_lib/mailguard.js')).D, hit0 = D.hit, seen = {}; D.hit = async k => (seen[k] = (seen[k] || 0) + 1);   /* the shared counter of the database */
  let good = 0; const mails0 = (W.RESEND || []).length; for (let k = 0; k < 60; k++) { const x = await sign('Rush Person ' + k, '901-555-1' + String(100 + k), 'rush' + k + '@gmail.com'); if (/^R-/.test((x.member || {}).code || '') && x.credit === 100) good++; }
  ok(good === 60, 'a rush of 60 sign-ups in an hour: all 60 get the code and the $100', good); const m1 = (W.RESEND || []).length - mails0; ok(m1 <= 16, 'the office is not flooded with e-mails', m1);
  ok(seen['wform:join'] === 60 && !seen['wform:all'], 'sign-ups do not use up the count that protects real requests', seen['wform:all']); D.hit = hit0; }
W.setAt('2027-01-04T07:00:00Z'); r = await sign('Late Larry', '901-555-0152', 'late.larry@gmail.com'); await R.sweep({ force: true }); ok(r.st === 200 && !r.credit && await bal('late.larry@gmail.com') === 0, 'January 4: a member, without the $100', r);
ok(!W.RESEND.some(m => !/gift code/i.test(m.subject || '') && /gmail\.com/.test([].concat(m.to || []).join(','))), 'nobody who signed up was e-mailed by this');
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
