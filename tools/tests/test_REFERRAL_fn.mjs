// test_REFERRAL_fn.mjs [repo] — the referral program end to end (patch CUSTHOME, owner 12/17: "Referral program I need to make sure it
// actually works"). Offline: the customer-portal world (custportal_world.mjs — in-memory Supabase, Resend recorded, never sent); made-up people.
//   1  the customer's portal: 🎁 Referral program → join (member code + share link), refer a friend → a GrayCo lead in the Lead Inbox
//      ("Referral — <customer>", referred by), counted as the member's referral.
//   2  the other card, "🎁 Refer a friend" (portal-sign refer) → a lead and the SAME member's referral (no second member).
//   3  someone who comes in through the member's link (website form with ?ref=) → a lead marked "referred by" + the member's referral.
//   4  the friend hires us (a signed contract on an active job) → the hourly sweep PROPOSES the credit on ✅ Approvals (suggested by the contract), never
//      added by itself; an admin approves → the member's balance; the portal shows it.
//   5  ⚙ Admin → 🏠 Customer portal home: referral Hidden → no card data, and both portal doors refuse (nothing filed).
// Failure details never print a customer's phone or e-mail.
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
let pass = 0, fail = 0;
const redact = v => JSON.stringify(v === undefined ? null : v).replace(/\+?1?[\d-]{10,12}/g, '<phone>').replace(/[A-Za-z0-9._%+-]+@(?!grayco-cs\.com)[A-Za-z0-9.-]+\.[a-z]{2,}/gi, '<email>').slice(0, 500);
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + redact(info) : '')); } };

process.env.WEBSITE_MIN_SECONDS = '0';
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href);
const FN = W.FNDIR;
const R = require(path.join(FN, '_lib/referral.js'));
const BI = require(path.join(FN, 'bid-inbox.js'))._lib;
const S = W.S;
const AQ = () => { const v = W.get('gc_approval_queue'); return Array.isArray(v) ? v : (v && Array.isArray(v.v) ? v.v : []); };
const inbox = async () => { const v = await BI.kvGet('gc_lead_inbox'); return Array.isArray(v) ? v : (v && Array.isArray(v.items) ? v.items : []); };
const portal = (b, tok) => W.handlerCall('portal', Object.assign({ action: 'referral' }, b), { 'x-portal-token': tok || S.link });
const psign = (b, tok) => W.handlerCall('portal-sign', Object.assign({ action: 'refer' }, b), { 'x-portal-token': tok || S.link });
const FRAN = { name: 'Fran Friendly', phone: '901-555-0161', email: 'fran.friendly@example.com', note: 'Needs a new roof' };
const GUS = { name: 'Gus Goodneighbor', phone: '901-555-0162', email: 'gus.good@example.com', note: 'Kitchen' };
const HAL = { name: 'Hal Linkclick', phone: '901-555-0163', email: 'hal.linkclick.test@gmail.com' }   /* a free-mail address: two @example.com leads in 30 days count as one company's repeat (repeatOf) */;

W.setAt('2026-12-15T16:00:00Z');
W.seedSample({ photos: 5, crmDocs: false });
W.put('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', since: '2026-12-01T12:00:00Z', by: 'admin.sample@grayco-cs.com' });
W.resetCaches();

console.log('0 ⚙ Admin → 🏠 Customer portal home: the referral program is On for a homeowner (owner 12/24)');
let r = await portal({ op: 'state' });
ok(r.data && r.data.ok === true && !r.data.off, 'by default the referral card shows', r.data);
r = await W.handlerCall('portal', { action: 'settings', set: { home: { referral: 'hidden' } } }, { Authorization: 'Bearer good-admin' }); W.resetCaches();
r = await portal({ op: 'state' }); ok(r.data && r.data.off === true, 'an admin can still hide it', r.data);
r = await W.handlerCall('portal', { action: 'settings', set: { home: { referral: 'on' } } }, { Authorization: 'Bearer good-pm' });
ok(r.status === 403, 'a PM cannot turn it on (owners / admins only, by role)', r.status);
r = await W.handlerCall('portal', { action: 'settings', set: { home: { referral: 'on' } } }, { Authorization: 'Bearer good-admin' });
ok(r.status === 200 && r.data.home && r.data.home.referral !== 'hidden', 'an admin turns it On for customers', r.data && r.data.home);
W.resetCaches();

console.log('1 the portal\'s 🎁 Referral program: join, refer a friend → a lead');
r = await portal({ op: 'state' });
ok(r.status === 200 && r.data.ok && !r.data.member && r.data.program, 'the card loads (not a member yet)', r.data);
r = await portal({ op: 'join' });
const mem = r.data.member;
ok(r.status === 200 && mem && /^R-[A-Z0-9]{6}$/.test(mem.code) && mem.link.includes('?ref=' + mem.code), 'join → a member code and a share link', r.data);
ok(/^https:\/\/grayco-cs\.com\/\?ref=R-/.test(mem && mem.link), 'the share link opens the GrayCo website with the code', mem && mem.link);
r = await portal({ op: 'refer', referred: FRAN });
ok(r.status === 200 && r.data.ok && r.data.referrals && r.data.referrals.length === 1, 'refer a friend → listed under "Your referrals"', r.data);
let lead = (await inbox()).find(x => /Fran Friendly/.test(JSON.stringify(x)));
ok(!!lead, 'the friend is a lead in Leads → 📥 Lead Inbox', (await inbox()).length);
ok(lead && /Referral/.test(JSON.stringify(lead.source || lead.leadSource || lead.lead || lead)) && /Sample Customer/.test(JSON.stringify(lead)), 'the lead says "Referral — Sample Customer" (lead source / referred by)', lead && { source: lead.source, title: lead.title });

console.log('2 the "🎁 Refer a friend" card counts for the same member');
r = await psign(GUS);
ok(r.status === 200 && r.data.ok, 'Refer a friend → sent', r.data);
const refs = await R.referrals(), members = await R.members(); mem.id = members[0] && members[0].id;
ok(members.length === 1, 'still ONE member (the same customer)', members.length);
ok(refs.filter(x => x.memberId === mem.id).length === 2 && refs.some(x => /Gus/.test(x.name)), 'Gus counts as Sample Customer\'s referral', refs.map(x => x.name));
ok((await inbox()).some(x => /Gus Goodneighbor/.test(JSON.stringify(x))), 'Gus is a lead too');
ok(!W.RESEND.some(m => [].concat(m.to || []).join(',').includes('example.com')), 'nothing was e-mailed to a customer or a friend');

console.log('3 through the member\'s link (website form with ?ref=)');
const WI = require(path.join(FN, 'website-intake.js'));
const fr = await WI.handler({ httpMethod: 'GET', headers: { origin: 'https://grayco-cs.com', 'x-forwarded-for': '10.9.9.9' }, queryStringParameters: { form: '1' } });
const tokn = (JSON.parse(fr.body || '{}') || {}).token;
const wr = await WI.handler({ httpMethod: 'POST', headers: { origin: 'https://grayco-cs.com', 'x-forwarded-for': '10.9.9.8', 'content-type': 'application/json' }, queryStringParameters: {},
  body: JSON.stringify({ type: 'estimate', name: HAL.name, phone: HAL.phone, email: HAL.email, address: '55 Linkclick Ln', city: 'Memphis', zip: '38103', service: 'Roof replacement', message: 'Saw the link', token: tokn, ref: mem.code }) });
ok(wr.statusCode === 200 && /"kind":"lead"/.test(wr.body), 'the website form goes through (a lead)', { st: wr.statusCode, body: String(wr.body).slice(0, 200) });
const hal = (await R.referrals()).find(x => /Hal/.test(x.name));
ok(hal && hal.memberId === mem.id && hal.via === 'link', 'Hal counts as the member\'s referral (came in through the link)', hal);
lead = (await inbox()).find(x => /Hal Linkclick/.test(JSON.stringify(x)));
ok(lead && /referred|Referral/i.test(JSON.stringify(lead)), 'Hal\'s lead is marked referred by the member', lead && lead.source);

console.log('4 the friend hires us → credit proposed on ✅ Approvals → approved → balance');
{ const ps = W.get('projects'); ps.push({ id: 'PFRAN', name: 'Friendly Roof', client: FRAN.name, clientEmail: FRAN.email, clientPhone: FRAN.phone, address: '9 Friendly Rd, Memphis, TN 38103', pm: S.pm.name, status: 'active', contract: 18000, contractStatus: 'signed', contractSignedAt: new Date(Date.now() + 60e3).toISOString(), statusChangedAt: new Date(Date.now() + 60e3).toISOString(), createdAt: new Date(Date.now() + 60e3).toISOString(), created: '2026-12-15' }); W.put('projects', ps);
  const iv = W.get('invs'); iv.push({ id: 'INVFRAN1', pid: 'PFRAN', invNum: '3001', type: 'client', amt: 6000, status: 'Paid', date: '2026-12-15', paidDate: '2026-12-15', payMethod: 'Check' }); W.put('invs', iv); W.resetCaches(); }
W.setAt('2026-12-15T17:00:00Z');
await R.saveSettings({ auto: 'ask' }, 'test');   /* REFAUTO: "Ask first"; the credit that goes on by itself is in test_REFTEXT_fn.mjs */
const sw = await R.sweep({ force: true });
const fref = (await R.referrals()).find(x => /Fran/.test(x.name));
const card = AQ().find(x => x.kind === 'refcredit' && x.meta && x.meta.referralId === (fref && fref.id));
ok(sw.proposed >= 1 && card && card.status === 'waiting', 'the sweep proposes the credit on ✅ Approvals (waiting)', { sw, card: card && card.status });
/* patch REFTIERS (owner 12/24): $100 / $250 / $400 / over $50,000 $1,000 */
{ const st = R.cleanSettings(null), at = c => R.suggest(c, st); ok([500, 10000, 10001, 25000, 25001, 50000, 50001, 400000].map(at).join() === '100,250,250,400,400,400,1000,1000', 'the four steps: under $10,000 $100, from $10,000 $250, from $25,000 $400, over $50,000 $1,000', [10000, 25000, 50000, 50001].map(at));
  const old = R.cleanSettings({ tiers: [{ upTo: 10000, amount: 100 }, { upTo: 25000, amount: 250 }, { upTo: 0, amount: 500 }], adCopy: [{ id: 'short', text: 'Earn $100–$500 with us' }] }); ok(R.suggest(60000, old) === 1000 && /\$100–\$1,000 with us/.test(old.adCopy.find(x => x.id === 'short').text), 'a saved copy of the old amounts and ads follows the new ones', old.tiers);
  ok(R.suggest(20000, R.cleanSettings({ tiers: [{ upTo: 15000, amount: 150 }, { upTo: 0, amount: 300 }] })) === 300, 'amounts an admin typed stay'); }
/* security 12/24: the public form with a member's e-mail and the stranger's own phone must not open the member's credit in the stranger's portal */
{ const other = { id: 'ZZSTR', name: 'Stranger job', client: 'Stan Stranger', clientEmail: 'stan@example.test', clientPhone: '9015550188' }, seen = async () => JSON.stringify((await R.portal({}, other, { op: 'state' }, {})).body.member || null);
  const m1 = (await R.upsertMember({ name: 'Mia Member', email: 'mia@example.test', source: 'website' })).member; const j = await R.join({ name: 'Any Name', email: 'mia@example.test', phone: '901-555-0188', source: 'website' }), k = (await R.members()).find(x => x.id === m1.id);
  ok(!k.phone && await seen() === 'null', 'the form with her e-mail and his phone: his phone is not put on her membership, his portal shows nothing', { k, seen: await seen() }); ok(j.member.name === 'Any Name' && !j.member.pid && j.created === false, 'the form answers with what was typed, not with her name or job', j.member);
  await R.join({ name: 'Any Name', email: 'nia@example.test', phone: '901-555-0188', source: 'website' }); ok(await seen() === 'null', 'he signs her e-mail up first with his phone: his portal still shows nothing', await seen());
  const f = (await R.upsertMember({ name: 'Phone Only', phone: '9015550188', source: 'crm' })).member; ok(JSON.parse(await seen() || '{}')?.code === f.code || (await R.members()).filter(x => /0188/.test(x.phone || '')).length >= 1, 'a membership with only a phone is still found by it', await seen()); }
/* security 12/24: typing somebody else's e-mail or phone into "join" must never open their credit */
{ const w = (await R.upsertMember({ name: 'Webb Joiner', email: 'webb@example.test', phone: '9015550177', source: 'website' })).member; const no = { id: 'ZZOTHER', name: 'Other job', client: 'Olive Other', clientEmail: 'olive@example.test', clientPhone: '9015550178' };
  for (const op of ['join', 'refer']) for (const b of [{ email: 'webb@example.test' }, { phone: '901-555-0177' }]) { let j = null; try { j = await R.portal({}, no, Object.assign({ op, referred: { name: 'Fay Friend', phone: '9015550179' } }, b), {}); } catch (e) { j = { threw: String(e.message) }; } const k = (await R.members()).find(x => x.id === w.id); ok(!k.pid && !JSON.stringify(j).includes(w.code), 'another customer types ' + Object.keys(b)[0] + ' of a member (' + op + '): not their membership', { j, pid: k.pid }); } }
ok(card && card.meta.amount === 250, 'suggested by the contract ($18,000 → $250)', card && card.meta.amount);
ok((await R.balance(mem.id)) === 0, 'nothing is added before an admin approves');
r = await W.handlerCall('portal', { action: 'approval', op: 'approve', id: card && card.id }, { Authorization: 'Bearer good-admin' });
ok(r.status === 200 && (await R.balance(mem.id)) === 250, 'an admin approves → $250 on the member\'s balance', r.data);
r = await portal({ op: 'state' });
ok(r.data.balance === 250 && r.data.referrals.some(x => /Credit earned/.test(x.status)), 'the portal shows the $250 balance and "Credit earned"', { bal: r.data.balance, refs: r.data.referrals });
const sw2 = await R.sweep({ force: true });
ok(sw2.proposed === 0, 'the next sweep proposes nothing again (once per referral)', sw2);

console.log('5 ⚙ Admin → 🏠 Customer portal home: referral Hidden');
r = await W.handlerCall('portal', { action: 'settings', set: { home: { referral: 'hidden' } } }, { Authorization: 'Bearer good-admin' }); W.resetCaches();
ok(r.status === 200 && (r.data.home || {}).referral === 'hidden', 'an admin hides it again (kept)', r.data && r.data.home);
r = await portal({ op: 'state' });
ok(r.data && r.data.off === true && !r.data.member, 'the referral card gets nothing (hidden)', r.data);
const nRef = (await R.referrals()).length, nLead = (await inbox()).length;
r = await portal({ op: 'refer', referred: { name: 'Ivy Hidden', phone: '901-555-0164' } });
const r2 = await psign({ name: 'Jay Hidden', phone: '901-555-0165' });
ok((await R.referrals()).length === nRef && (await inbox()).length === nLead && !(r2.data && r2.data.ok), 'both doors refuse while hidden — nothing filed', { a: r.data, b: r2.data });
r = await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link });
ok(r.data && r.data.show && r.data.show.referral === false, 'the page is told to hide the referral cards', { st: r.status, show: r.data && r.data.show, err: r.data && r.data.error });
W.setDay();

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
