// test_SUBBLOCK.mjs <build-dir> — patch SUBBLOCK (owner 12/10, an invite row "<sub e-mail> · … [Copy Link] ✕": "remove him from
// everything forever"). Offline: an in-memory Supabase (qaa_world.mjs) behind the REAL functions; made-up subs on .test domains (and one
// made-up public-mail address); every send goes to a fake (nobody is contacted).
//   A. _lib/subblock.js: the e-mail / company-domain match, public mail never domain-blocked, GrayCo never; roles (Owners / Executives /
//      the office block, Owners unblock — by role); unblock keeps the entry and its history
//   B. bid-hub.js: GET ?subblocks (me.canBlock / canUnblock by role), op subblock → invites on OPEN bid jobs archived "⛔ blocked sub"
//      (a closed job's invite and every past bid untouched), the bid-site account signed out + banned, the phones kept; the invite picker /
//      Invite all never offer them; a manual invite is refused with a message (a mixed one goes to the others and says who not)
//   C. subportal.js: sign-in refused on every request (open sessions end), a person at the blocked domain too, sign-up / reset refused,
//      the invite link is no link, invite-send refused with the message, any invite saved for them is saved archived
//   D. no e-mail / text from the CRM: pause.js takes the address off (nothing left → skipped), a text to their number is skipped
//   E. bid-inbox.js: their e-mail to bids@ / invoices@ is kept, marked "⛔ blocked sub", on no job, nobody told
//   F. ✅ Unblock (Owner only): sign-in works again, the archived invites stay archived, the history is kept
//   G. the pages: index.html patch idempotent, no alert / confirm / navy; portal.grayco-cs.com refuses them; the bid site bundle rebuilt
//      (old bundle kept) with ⛔ on the invite rows
import fs from 'fs'; import path from 'path'; import os from 'os'; import crypto from 'crypto'; import { execFileSync } from 'child_process';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };

const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData, H } = W;
W.install();
const SENT = [], BANS = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1) { if (init && init.body) SENT.push({ kind: 'email', body: JSON.parse(init.body) }); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + SENT.length }), text: async () => '{}', clone() { return this; } }; }
  if (u.indexOf('api.twilio.com') > -1) { SENT.push({ kind: 'sms', body: String(init && init.body) }); return { ok: true, status: 201, headers: { get: () => null }, json: async () => ({ sid: 'SM' + SENT.length }), text: async () => '{}', clone() { return this; } }; }
  if (/\/auth\/v1\/admin\/users\/[^/]+$/.test(u) && init && init.method === 'PUT') { BANS.push({ id: u.split('/').pop(), body: JSON.parse(init.body) }); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}), text: async () => '{}' }; }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tw-test' });
delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS', 'LEAD_ADMINS'].forEach(k => delete process.env[k]);
const SBK = require(FN + '/_lib/subblock.js');
/* the block list in the harness cloud (gc_kv), compare-and-set on its updated_at */
SBK._D.read = async () => { const r = H.cloud.get('gc_sub_blocks'); return { v: r ? JSON.parse(JSON.stringify(r.value)) : {}, at: r ? r.updated_at + '#' + (r.n || 0) : '' }; };
SBK._D.cas = async (value, at) => { const r = H.cloud.get('gc_sub_blocks'); const cur = r ? r.updated_at + '#' + (r.n || 0) : ''; if (cur !== at) return false; H.cloud.set('gc_sub_blocks', { key: 'gc_sub_blocks', value: JSON.parse(JSON.stringify(value)), updated_at: new Date().toISOString(), n: (r && r.n || 0) + 1 }); return true; };
SBK._D.mailRead = async () => { const r = H.cloud.get('gc_sub_blocked_mail'); return { v: r ? JSON.parse(JSON.stringify(r.value)) : [], at: r ? r.updated_at + '#' + (r.n || 0) : '' }; };
SBK._D.mailCas = async (value, at) => { const r = H.cloud.get('gc_sub_blocked_mail'); const cur = r ? r.updated_at + '#' + (r.n || 0) : ''; if (cur !== at) return false; H.cloud.set('gc_sub_blocked_mail', { key: 'gc_sub_blocked_mail', value: JSON.parse(JSON.stringify(value)), updated_at: new Date().toISOString(), n: (r && r.n || 0) + 1 }); return true; };
const F = W.fns(BUILD);
const BI = require(FN + '/bid-inbox.js');
const PA = require(FN + '/_lib/pause.js'); require(FN + '/_lib/newcust.js')._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */

/* ── made-up people ── */
const OWN = 'owner@grayco-cs.com', EXE = 'exec@grayco-cs.com', OFF = 'desk@grayco-cs.com', EST = 'est@grayco-cs.com';
const SUB = 'dusty@demointeriors.test', MATE = 'pat@demointeriors.test', OTHER = 'ok@goodsub.test', FREE = 'joe.demo.sub@gmail.com', FREE2 = 'someone.else@gmail.com';
H.resetCloud();
H.cset('gc_automation_pause', { on: false });   /* D: the block itself is under test, not data-entry mode (a missing setting counts as paused until the go-live) */
H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }, { id: 'u-est', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true }]);
H.cset('vendors', [
  { id: 'V-DI', isSub: true, name: 'Demo Interiors LLC', email: SUB, phone: '(901) 555-0188', trade: 'Drywall', contacts: [{ name: 'Pat', email: MATE, phone: '901-555-0177' }] },
  { id: 'V-OK', isSub: true, name: 'Good Sub Co', email: OTHER, phone: '901-555-0100', trade: 'Drywall' },
  { id: 'V-FREE', isSub: true, name: 'Joe Demo Painting', email: FREE, phone: '901-555-0166', trade: 'Painting' }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: EXE, name: 'Demo Exec', role: 'admin', admin_tier: 'executive', active: true },
  { email: OFF, name: 'Demo Desk', role: 'staff', profile: 'office', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', profile: 'estimator', active: true });
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const T = { own: tokOf(OWN), exe: tokOf(EXE), off: tokOf(OFF), est: tokOf(EST), sub: tokOf(SUB), mate: tokOf(MATE), other: tokOf(OTHER) };
for (const [e, id] of [[OWN, 'st_own'], [EXE, 'st_exe'], [OFF, 'st_off'], [EST, 'st_est']]) putRow('users', id, { id, email: e, name: e.split('@')[0], role: 'admin', approved: true }, { user_id: id, email: e });
putRow('users', 'u_dusty', { id: 'u_dusty', email: SUB, role: 'sub', approved: true, name: 'Dusty Demo', company: 'Demo Interiors LLC', phone: '9015550199', authUserId: '0f0e0d0c-0000-4000-8000-00000000d001', trades: ['Drywall'] }, { user_id: 'u_dusty', email: SUB });
putRow('users', 'u_ok', { id: 'u_ok', email: OTHER, role: 'sub', approved: true, name: 'Okay Demo', company: 'Good Sub Co', trades: ['Drywall'] }, { user_id: 'u_ok', email: OTHER });
ACC[SUB] = { pw: 'x', id: '0f0e0d0c-0000-4000-8000-00000000d001' };
const job = (id, st) => putRow('jobs', id, { id, title: 'Demo job ' + id, status: st, visibility: 'private', draft: false, tradesSought: ['Drywall'] }, { job_id: id });
job('j_open', 'open'); job('j_open2', 'open'); job('j_done', 'closed');
const inv = (id, jid, e) => putRow('invites', id, { id, jobId: jid, email: e, token: crypto.randomBytes(16).toString('hex'), createdAt: '2026-12-01T12:00:00Z' }, { job_id: jid, email: e });
inv('i1', 'j_open', SUB); inv('i2', 'j_done', SUB); inv('i3', 'j_open2', MATE); inv('i4', 'j_open', OTHER); inv('i5', 'signup', SUB);
putRow('bids', 'b_past', { id: 'b_past', jobId: 'j_done', userId: 'u_dusty', userEmail: SUB, amount: 12345, accepted: true }, { job_id: 'j_done', user_id: 'u_dusty' });
const hub = async (tok, method, q, body) => { const r = await F.hub.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok, origin: 'https://app.local' }, queryStringParameters: q || {}, body: body ? JSON.stringify(body) : undefined }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const sp = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.7.' + Math.floor(Math.random() * 250) + '.1' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };

/* ── A. the rules ── */
ok('A1 public mail (gmail / yahoo / outlook …) is never a domain block; a company domain is; GrayCo never', SBK.publicDomain('gmail.com') && SBK.publicDomain('yahoo.com') && SBK.publicDomain('outlook.com') && SBK.domainBlockable(SUB) && !SBK.domainBlockable(FREE) && !SBK.domainBlockable('x@grayco-cs.com'));
ok('A2 roles: an Owner, an Executive and the office may block; only an Owner (not an Executive) unblocks; an estimator neither',
  SBK.canBlock({ admin: true }) && SBK.canBlock({ admin: true, exec: true }) && SBK.canBlock({ office: true }) && !SBK.canBlock({ estimator: true }) && SBK.canUnblock({ admin: true }) && !SBK.canUnblock({ admin: true, exec: true }) && !SBK.canUnblock({ office: true }));
const idx = SBK.index({ blocks: { a: { id: 'a', email: SUB, domain: 'demointeriors.test', active: true }, b: { id: 'b', email: FREE, domain: 'gmail.com', active: true }, c: { id: 'c', email: OTHER, active: false } } });
ok('A3 the match: the e-mail and everyone @ its blocked domain; a public domain never spreads; an unblocked entry matches nothing',
  !!SBK.hitIn(idx, SUB) && !!SBK.hitIn(idx, 'Someone <New@DemoInteriors.test>') && !!SBK.hitIn(idx, FREE) && !SBK.hitIn(idx, FREE2) && !SBK.hitIn(idx, OTHER) && !SBK.hitIn(idx, 'owner@grayco-cs.com'));

/* ── B. bid-hub ── */
const g1 = await hub(T.own, 'GET', { subblocks: '1' }), g2 = await hub(T.exe, 'GET', { subblocks: '1' }), g3 = await hub(T.off, 'GET', { subblocks: '1' }), g4 = await hub(T.est, 'GET', { subblocks: '1' });
ok('B1 GET ?subblocks: Owner block+unblock, Executive block only, office block only, estimator neither (by role)', g1.b.me && g1.b.me.canBlock && g1.b.me.canUnblock && g2.b.me.canBlock && !g2.b.me.canUnblock && g3.b.me.canBlock && !g3.b.me.canUnblock && !g4.b.me.canBlock && !g4.b.me.canUnblock, [g1.b.me, g2.b.me, g3.b.me, g4.b.me]);
const pre = await hub(T.est, 'GET', { subs: '1', job: 'j_open' });
ok('B2 before: the sub is in the invite picker', pre.code === 200 && (pre.b.subs || []).some(x => x.email === SUB), pre.code);
const e1 = await hub(T.est, 'POST', null, { op: 'subblock', email: SUB, domain: true });
ok('B3 an estimator cannot block (403), nothing stored', e1.code === 403 && !H.cloud.get('gc_sub_blocks'), e1);
const st0 = await hub(T.own, 'POST', null, { op: 'subblock', email: 'someone@grayco-cs.com' });
ok('B4 a GrayCo address cannot be blocked', st0.code === 400 && /GrayCo address/.test(st0.b.error || ''), st0);
const b1 = await hub(T.off, 'POST', null, { op: 'subblock', email: SUB, domain: true, reason: 'demo: no-show twice', company: 'Demo Interiors LLC', crmSubId: 'V-DI', phones: ['(901) 555-0188'] });
ok('B5 the office blocks the sub + everyone @demointeriors.test: who / when / why kept', b1.code === 200 && b1.b.block && b1.b.block.email === SUB && b1.b.block.domain === 'demointeriors.test' && b1.b.block.by === OFF && b1.b.block.reason === 'demo: no-show twice' && !!b1.b.block.at, b1);
ok('B6 the open bid jobs\' invites (the e-mail + the coworker @ the domain) and the sign-up link are archived "⛔ blocked sub" — 3 invites, 2 open jobs',
  b1.b.applied && b1.b.applied.invites === 3 && b1.b.applied.jobs === 2 && ['i1', 'i3', 'i5'].every(i => { const d = rowData('invites/' + i); return d && d.archivedAt && d.archivedWhy === '⛔ blocked sub'; }), b1.b.applied);
ok('B7 archive, never purge: the closed job\'s invite, another sub\'s invite and the sub\'s past (accepted) bid are untouched', !rowData('invites/i2').archivedAt && !rowData('invites/i4').archivedAt && rowData('bids/b_past') && rowData('bids/b_past').amount === 12345 && rowData('bids/b_past').accepted === true);
const ud = rowData('users/u_dusty');
ok('B8 the bid-site account: signed out now + marked blocked (kept, not deleted); its sign-in banned at Supabase', ud && !!ud.signedOutAt && ud.blockedSub && ud.blockedSub.id === b1.b.block.id && BANS.some(x => x.id === '0f0e0d0c-0000-4000-8000-00000000d001' && x.body.ban_duration === '876000h'), { ud, BANS });
const stored = H.cloud.get('gc_sub_blocks').value.blocks[b1.b.block.id];
ok('B9 their phones (the CRM record, the coworker, the bid-site account) are on the block, so texts are refused too', ['9015550188', '9015550177', '9015550199'].every(p => stored.phones.indexOf(p) > -1), stored.phones);
ok('B10 the CRM record now reads ⛔ Do not use for every picker on the server (crmSubs)', ((await F.sp._hub.crmSubs()).find(c => c.id === 'V-DI') || {}).flag === 'dnu');
F.sp._hub.poCacheClear();
const post = await hub(T.est, 'GET', { subs: '1', job: 'j_open' });
ok('B11 after: never in the invite picker / Invite all / trade matching (neither the sub nor the coworker); the good sub still is', post.code === 200 && !(post.b.subs || []).some(x => /@demointeriors\.test$/.test(x.email)) && (post.b.subs || []).some(x => x.email === OTHER), (post.b.subs || []).map(x => x.email));
const iv1 = await hub(T.est, 'POST', null, { op: 'invite', jobId: 'j_open2', emails: [SUB] });
ok('B12 a manual invite of the blocked e-mail is refused with the message', iv1.code === 409 && /⛔ Blocked sub/.test(iv1.b.error || '') && (iv1.b.subBlocked || []).indexOf(SUB) > -1, iv1);
const iv2 = await hub(T.est, 'POST', null, { op: 'invite', jobId: 'j_open2', emails: ['new@demointeriors.test', 'fresh@goodsub.test'] });
const liveNew = W.rowsOf('invites').filter(r => r.data && !r.data.archivedAt && r.data.jobId !== 'j_done' && /demointeriors/.test(r.data.email));
ok('B13 a mixed invite: the other sub is invited, the person @ the blocked domain is not (and it says so)', iv2.code === 200 && (iv2.b.subBlocked || []).indexOf('new@demointeriors.test') > -1 && /Blocked sub/.test(iv2.b.subBlockedMsg || '') && !liveNew.length && W.rowsOf('invites').some(r => r.data && r.data.email === 'fresh@goodsub.test' && !r.data.archivedAt), { iv2, liveNew: liveNew.length });
const all = await hub(T.est, 'POST', null, { op: 'invite', jobId: 'j_open2', all: true, trades: ['drywall'] });
ok('B14 "Invite all" drywall subs: nobody @demointeriors.test on an open job', all.code === 200 && !W.rowsOf('invites').some(r => r.data && !r.data.archivedAt && r.data.jobId !== 'j_done' && /demointeriors/.test(r.data.email)), all);
const again = await hub(T.own, 'POST', null, { op: 'subblock', email: SUB, domain: true });
ok('B15 blocking again: already blocked, the first who / when / why kept', again.code === 200 && again.b.already === true && again.b.block.by === OFF && again.b.block.reason === 'demo: no-show twice', again.b);

/* ── C. the bid site ── */
const me1 = await sp(T.sub, { action: 'me' });
ok('C1 bid-site sign-in refused on every request (an open session ends at once): "This account is closed"', me1.code === 401 && /account is closed/.test(me1.b.error || ''), me1);
const me2 = await sp(T.mate, { action: 'load', keys: ['jobs'] });
ok('C2 a coworker @ the blocked domain is refused too', me2.code === 401, me2);
const me3 = await sp(T.other, { action: 'me' });
ok('C3 another sub signs in as before', me3.code === 200, me3);
const rg = await sp('', { action: 'register', email: 'newguy@demointeriors.test', check: true });
const rg2 = await sp('', { action: 'register', email: FREE2, check: true });
ok('C4 sign-up with the blocked domain refused; an unrelated gmail sign-up check is not', rg.code === 401 && /closed/.test(rg.b.error || '') && rg2.code === 200, [rg, rg2]);
const rs = await sp('', { action: 'reset-password', email: SUB });
ok('C5 a password reset for the blocked e-mail: refused, nothing sent', rs.code === 401 && !SENT.some(x => JSON.stringify(x.body).indexOf(SUB) > -1), rs);
const ii = await sp('', { action: 'invite-info', invite: rowData('invites/i1').token, job: 'j_open' });
ok('C6 their invite link is no link (invite-info answers nothing)', ii.code === 200 && ii.b.ok === false, ii);
const is1 = await sp(T.own, { action: 'invite-send', jobId: 'j_open', emails: [SUB] });
ok('C7 the bid site\'s ✉ Invite: the blocked e-mail is refused with the message', is1.code === 409 && /Blocked sub/.test(is1.b.error || ''), is1);
await F.sp._hub.upsertRows([F.sp._hub.rowFor('invites', { id: 'i_sneak', jobId: 'j_open', email: 'x@demointeriors.test', token: 'ab'.repeat(16) })], 'test');
const sn = rowData('invites/i_sneak'), snRow = DB.sp_rows.find(r => r.key === 'invites/i_sneak');
ok('C8 any other path that saves an invite for them saves it ARCHIVED (off the job / e-mail columns): no link, no job view', sn && sn.archivedAt && sn.archivedWhy === '⛔ blocked sub' && /^archived:/.test(snRow.job_id), sn);

/* ── D. no e-mail / text ── */
SENT.length = 0;
PA.reset(); SBK.reset();
const r1 = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer x', 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'GrayCo <bids@grayco-cs.com>', to: [SUB], subject: 'Plans posted', html: '<p>x</p>' }) });
ok('D1 an e-mail to the blocked sub is not sent (answered like a success, marked blocked)', SENT.length === 0 && r1.ok && r1.headers.get('x-gc-sub-blocked') === '1', SENT);
await fetch('https://api.resend.com/emails', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'x@grayco-cs.com', to: [MATE, OTHER], cc: ['n2@demointeriors.test'], subject: 'Reminder', html: 'x' }) });
ok('D2 a shared e-mail: their addresses (and the domain\'s) taken off, the others still get it', SENT.length === 1 && JSON.stringify(SENT[0].body.to) === JSON.stringify([OTHER]) && !SENT[0].body.cc, SENT);
SENT.length = 0;
await fetch('https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ To: '+19015550188', From: '+19015550000', Body: 'Award' }).toString() });
await fetch('https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ To: '+19015550100', From: '+19015550000', Body: 'Hi' }).toString() });
ok('D3 a text to their number is not sent; a text to another sub is', SENT.length === 1 && /9015550100/.test(SENT[0].body), SENT);
const rb = await fetch('https://api.resend.com/emails/batch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify([{ from: 'x@grayco-cs.com', to: [SUB], subject: 'a', html: 'a' }, { from: 'x@grayco-cs.com', to: [OTHER], subject: 'b', html: 'b' }]) });
ok('D4 a batch: theirs dropped, the rest sent', SENT.length === 2 && JSON.stringify(SENT[1].body.map(m => m.to)) === JSON.stringify([[OTHER]]) && rb.ok, SENT[1]);

/* ── E. their mail to bids@ / invoices@ ── */
if (BI._test.resetKvTable) BI._test.resetKvTable();
const before = JSON.stringify((DB.lkv.get('gc_sub_bids_email') || {}).value || []);
const pdfBuf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
const pe = await BI._test.processEvent({ type: 'email.received', data: { from: 'Dusty Demo <' + SUB + '>', to: ['bids@grayco-cs.com'], subject: 'Our bid for Demo job j_open', text: 'Our price is $45,000 for drywall on Demo job j_open.', message_id: '<blk1@demo.test>', headers: [], created_at: new Date().toISOString(),
  attachments: [{ filename: 'bid.pdf', content_type: 'application/pdf', content: pdfBuf.toString('base64'), size: pdfBuf.length }] } }, { inline: true });
const kept = (H.cloud.get('gc_sub_blocked_mail') || { value: [] }).value;
ok('E1 a bid e-mailed to bids@ by the blocked sub: kept (with its file), marked "⛔ blocked sub", on no job, not a sub bid', kept.length === 1 && kept[0].mark === '⛔ blocked sub' && kept[0].inbox === 'bids@' && (kept[0].files || []).length === 1 && !kept[0].jobId && JSON.stringify((DB.lkv.get('gc_sub_bids_email') || {}).value || []) === before, { pe, kept });
await BI._test.processEvent({ type: 'email.received', data: { from: 'Pat <' + MATE + '>', to: ['invoices@in.grayco-cs.com'], subject: 'Invoice 1001', text: 'Invoice attached. Amount due $3,000.', message_id: '<blk2@demo.test>', headers: [], created_at: new Date().toISOString(), attachments: [] } }, { inline: true });
const kept2 = (H.cloud.get('gc_sub_blocked_mail') || { value: [] }).value;
ok('E2 an invoice e-mailed to invoices@ from the blocked domain: kept, marked, not filed', kept2.length === 2 && kept2[1].inbox === 'invoices@' && kept2[1].mark === '⛔ blocked sub', kept2.map(x => x.inbox));
ok('E3 nobody was told (no e-mail went out for either)', SENT.length === 2);
const ml = await hub(T.own, 'GET', { subblocks: '1', mail: '1' });
ok('E4 the quiet log is readable by those who may block (GET ?subblocks&mail)', ml.code === 200 && (ml.b.mail || []).length === 2 && ml.b.mail.every(m => m.blockId === b1.b.block.id), ml.b.mail);

/* ── E5–E8. the e-mail history copy (mail@), the invoice detector's mailbox copy, the team confirm link ── */
const CMm = require(FN + '/_lib/comms.js'), IMm = require(FN + '/_lib/invmail.js');
const fj0 = CMm.fromJournal, tk0 = IMm.take; let fjN = 0, tkN = 0;
CMm.fromJournal = async () => { fjN++; return { ok: true, inbox: 'history', stored: 1 }; };
IMm.take = async () => { tkN++; return { invmail: 'ignore', ignored: 'demo' }; };
const ev = (from, to, id, extra) => ({ type: 'email.received', data: Object.assign({ from, to, subject: 'Re: Demo job j_open', text: 'About the job. Invoice 77 attached, amount due $1,200.', message_id: '<' + id + '@demo.test>', headers: [], created_at: new Date().toISOString(), attachments: [] }, extra || {}) });
const jA = await BI._test.processEvent(ev('Dusty Demo <' + SUB + '>', [CMm.journalAddrs()[0]], 'blk3'), { inline: true });
const kept3 = (H.cloud.get('gc_sub_blocked_mail') || { value: [] }).value;
ok('E5 the mail@ history copy of their e-mail: the quiet blocked log only — not the job e-mail history, no bid reply, no invoice read', jA.status === 200 && jA.body.inbox === 'blocked-sub' && jA.body.via === 'history' && fjN === 0 && tkN === 0 && kept3.length === 3 && kept3[2].inbox === 'mail@ (e-mail history copy)' && kept3[2].mark === '⛔ blocked sub', { jA, fjN, tkN, n: kept3.length });
const jB = await BI._test.processEvent(ev('Good Sub <fresh@goodsub.test>', [CMm.journalAddrs()[0]], 'ok3'), { inline: true });
ok('E6 another sender\'s history copy still goes to the job e-mail history', jB.status === 200 && jB.body.inbox === 'history' && fjN === 1, { jB, fjN });
const cA = await BI._test.processEvent(ev('Pat <' + MATE + '>', [IMm.copyAddrs()[0]], 'blk4'), { inline: true });
const kept4 = (H.cloud.get('gc_sub_blocked_mail') || { value: [] }).value;
ok('E7 the invoice detector\'s mailbox copy from the blocked domain: skipped (no invoice / receipt / 📥 Possible invoices), kept in the quiet log', cA.status === 200 && cA.body.invmail === 'blocked-sub' && cA.body.blockedSub === true && tkN === 0 && kept4.length === 4 && /mailbox copy/.test(kept4[3].inbox), { cA, tkN, n: kept4.length });
const cB = await BI._test.processEvent(ev('Good Sub <fresh@goodsub.test>', [IMm.copyAddrs()[0]], 'ok4'), { inline: true });
ok('E8 another sender\'s mailbox copy is still read by the invoice detector', cB.status === 200 && tkN === 1 && cB.body.invmail !== 'blocked-sub', { cB, tkN });
CMm.fromJournal = fj0; IMm.take = tk0;
const teamTok = () => { const t = crypto.randomBytes(32).toString('base64url'); return { t, h: crypto.createHash('sha256').update(t).digest('hex') }; };
const tb = teamTok(), tg = teamTok(), exp = new Date(Date.now() + 3600e3).toISOString();
putRow('team', 'tm_blk', { id: 'tm_blk', company: 'sub:demo', companyName: 'Demo Interiors LLC', email: 'newhand@demointeriors.test', name: 'New Hand', status: 'verify', verifyHash: tb.h, verifyExp: exp }, { user_id: 'sub:demo', email: 'newhand@demointeriors.test' });
putRow('team', 'tm_ok', { id: 'tm_ok', company: 'sub:good', companyName: 'Good Sub Co', email: 'kim@goodsub.test', name: 'Kim', status: 'verify', verifyHash: tg.h, verifyExp: exp }, { user_id: 'sub:good', email: 'kim@goodsub.test' });
const tc1 = await sp('', { action: 'team-confirm', token: tb.t });
const tc2 = await sp('', { action: 'team-confirm', token: tg.t });
ok('E9 a team confirm link for the blocked domain is refused (stays unconfirmed, no access); another company\'s still works', tc1.code === 403 && /closed/i.test(String(tc1.b.error)) && rowData('team/tm_blk').status === 'verify' && tc2.code === 200 && rowData('team/tm_ok').status === 'active', { tc1, tc2: tc2.code, s: rowData('team/tm_ok').status });

/* ── F. ✅ Unblock ── */
const u0 = await hub(T.exe, 'POST', null, { op: 'subunblock', id: b1.b.block.id });
const u1 = await hub(T.off, 'POST', null, { op: 'subunblock', id: b1.b.block.id });
ok('F1 an Executive or the office cannot unblock (Owners only)', u0.code === 403 && u1.code === 403, [u0, u1]);
const u2 = await hub(T.own, 'POST', null, { op: 'subunblock', id: b1.b.block.id, why: 'demo: talked it out' });
SBK.reset();
const me4 = await sp(T.sub, { action: 'me' });
const lst = await hub(T.own, 'GET', { subblocks: '1', all: '1' });
const ent = (lst.b.blocks || []).find(x => x.id === b1.b.block.id) || {};
ok('F2 the Owner unblocks: sign-in works again, the ban lifted, the archived invites stay archived', u2.code === 200 && me4.code === 200 && BANS.some(x => x.body.ban_duration === 'none') && !!rowData('invites/i1').archivedAt && !rowData('users/u_dusty').blockedSub, { u2: u2.code, me4: me4.code });
ok('F3 archive, never purge: the entry stays (inactive) with its history: block by the office, unblock by the Owner', ent.active === false && (ent.history || []).map(h => h.what).join() === 'block,block-again,unblock' && ent.unblockedBy && ent.byName, ent);
const fb = await hub(T.own, 'POST', null, { op: 'subblock', email: FREE, domain: true });
SBK.reset();
ok('F4 a gmail sub: only that one address is blocked (the domain box is ignored for public mail)', fb.code === 200 && fb.b.block.domain === '' && await SBK.isBlocked(FREE) && !(await SBK.isBlocked(FREE2)), fb.b.block);

/* ── G. the pages ── */
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const a = html.indexOf('<script id="gc-patch-subblock">'), blk = a > -1 ? html.slice(a, html.indexOf('</script>', a)) : '';
ok('G1 index.html carries the block and its hosts (sub page, Subs rows + ⛔ Block, Show blocked)', !!blk && html.includes('"data-gcsb-host"') && html.includes('"data-gcsb-row"') && html.includes('"data-gcsb-rowbtn"') && html.includes('"data-gcsb-cards"') && blk.includes('⛔ Block this sub (forever)') && blk.includes('Show blocked'));
ok('G2 no alert() / confirm() / prompt(), no navy in the block', !/\b(alert|confirm|prompt)\s*\(/.test(blk.replace(/W\._gcToast|toast\(/g, '')) && !/navy|#0f2440|#241968|#140665|#1b1640|#1e3a8a|#172554/i.test(blk));
const tmp = path.join(os.tmpdir(), 'subblock_idx_' + process.pid + '.html');
/* SUBBLOCK is in main now (this used to patch a main without it): the committed page itself is checked */
fs.writeFileSync(tmp, html);
const p1 = execFileSync('python3', [path.join(BUILD, 'tools/patch_SUBBLOCK.py'), tmp]).toString();
ok('G3 index.html carries the patch once: a re-run says "already patched" and changes nothing', /already patched/.test(p1) && fs.readFileSync(tmp, 'utf8') === html && html.split('<script id="gc-patch-subblock">').length === 2, p1);
try { fs.unlinkSync(tmp); } catch (e) {}
const pa = fs.readFileSync(path.join(FN, 'portal-access.js'), 'utf8'), pz = fs.readFileSync(path.join(FN, '_lib/pause.js'), 'utf8');
ok('G4 portal.grayco-cs.com: the sub behind a link / code / password / device session is checked against the block (subSure)', (pa.match(/await subBlockCheck\(sub\)/g) || []).length === 2 && /subblock\.js'\)\.anyHit/.test(pa));
ok('G5 the send guard is in pause.js (every function installs it), before the per-person switches', pz.indexOf("require('./subblock.js')") > -1 && pz.indexOf("require('./subblock.js')") < pz.indexOf("require('./contactpref.js')"));
const idxh = fs.readFileSync(path.join(BUILD, 'subportal/index.html'), 'utf8'), main = (/assets\/(index-[^"]+\.js)/.exec(idxh) || [])[1];
const bundle = main ? fs.readFileSync(path.join(BUILD, 'subportal/assets', main), 'utf8') : '';
ok('G6 the bid site is rebuilt: ⛔ Block on the invite rows (data-invite-block, the domain tick, the in-page panel); the previous bundle is kept', bundle.includes('data-invite-block') && bundle.includes('data-invite-block-dom') && bundle.includes('sub-block') && fs.existsSync(path.join(BUILD, 'subportal/assets/index-CiCdwEf7.js')), main);

console.log('SUBBLOCK ' + R.filter(Boolean).length + '/' + R.length);
process.exit(R.every(Boolean) ? 0 : 1);
