// test_MAILGUARD.mjs <build-dir> [shot-dir] — patch MAILGUARD (owner 12/14): 🛡 the mail & attack guard. Made-up people / addresses only
// (example.test, grayco-cs.com test names) — nothing live, every store in memory.
//   part 1 (node): crm@ team-only + SPF/DKIM/DMARC; invoices@ unknown → quarantine, approve → known + released; floods (sender blocked,
//          known sender held first, address paused + resume); file caps + same-file dedupe (a retry of the same e-mail is not a repeat);
//          reader budget (only inside an inbound / public request); outbound caps (per address, staff untouched, a looping automation
//          pauses, outbound flood pauses); bounce storm; public guard (oversize, bad JSON, honeypot → device blocked, disposable sign-up,
//          per-IP flood → IP blocked, failed logins → account locked, staff self-unlock by e-mailed code, the IP stays blocked);
//          incidents grouped; the 7 AM digest (Admins by role, only when something happened, once a day) + the Sunday card; the admin
//          function (non-admin 403, unlock ops public); bid-inbox / claim-inbox / pause.js / public functions are wired.
//   part 2 (browser): ⚙ Admin → 🛡 Security renders (quarantine, blocks, incidents, limits), taps post the right ops, no dialogs;
//          desktop 1440 + phone 390 screenshots.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
process.env.SUPABASE_SERVICE_KEY = ''; process.env.RESEND_API_KEY = '';

console.log('part 1 — server rules');
const MG = require(path.join(build, 'netlify/functions/_lib/mailguard.js'));
const PG = require(path.join(build, 'netlify/functions/_lib/pubguard.js'));
let NOW = Date.parse('2026-12-14T03:00:00Z');   /* 9 PM Central Sunday — night */
const KV = {}, HITS = {}, DELIV = [];
function resetStore(){ for (const k of Object.keys(KV)) delete KV[k]; for (const k of Object.keys(HITS)) delete HITS[k]; DELIV.length = 0; MG._reset(); }
Object.assign(MG.D, {
  now: () => NOW,
  table: async () => 'gc_guard_kv',
  read: async k => ({ exists: k in KV, v: k in KV ? JSON.parse(JSON.stringify(KV[k])) : null, at: '' }),
  cas: async (k, fn) => { const n = fn(k in KV ? JSON.parse(JSON.stringify(KV[k])) : null); if (n === undefined) return { ok: true, unchanged: true }; KV[k] = n; return { ok: true, value: n }; },
  hit: async (k, win, n) => { const b = Math.floor(NOW / 1000 / win), mk = k + '|' + b; HITS[mk] = (HITS[mk] || 0) + (n == null ? 1 : n); return HITS[mk]; },
  people: async () => ({ users: [{ email: 'owner.one@grayco-cs.com', role: 'Admin', active: true }, { email: 'exec.two@grayco-cs.com', role: 'Admin', active: true }, { email: 'pm.sam@grayco-cs.com', role: 'PM', active: true }, { email: 'left.co@grayco-cs.com', role: 'PM', active: false, departed: true }],
    staff: [{ email: 'office.kim@grayco-cs.com', role: 'office', active: true }, { email: 'gone.guy@grayco-cs.com', role: 'staff', active: false }] }),
  crmEmails: async () => new Set(['billing@acmesupply.example.test']),
  deliver: async (admins, d) => { DELIV.push({ admins: admins.slice().sort(), key: d.key, title: d.title, sub: d.sub, push: d.push }); return { card: true, push: admins.length, mail: admins.length }; }
});
const PASS = { 'authentication-results': 'mx.resend.example; spf=pass smtp.mailfrom=grayco-cs.com; dkim=pass header.d=grayco-cs.com; dmarc=pass header.from=grayco-cs.com' };
const FAILH = { 'authentication-results': 'mx.resend.example; spf=fail; dkim=none; dmarc=fail header.from=grayco-cs.com' };
const mailOf = (from, headers, files, id) => ({ id: id || 'em_' + Math.random().toString(36).slice(2), from: { email: from, name: 'Test' }, subject: 'Test subject', text: 'hi', headers: headers || {}, files: files || [], skipped: [] });
const dataOf = (from, to, id) => ({ email_id: id || 'em_' + Math.random().toString(36).slice(2), from: 'Test <' + from + '>', to: [to], subject: 'Test subject', created_at: new Date(NOW).toISOString() });

resetStore();
// ── crm@ ──
{
  let g = await MG.post(dataOf('stranger@example.test', 'crm@in.grayco-cs.com'), mailOf('stranger@example.test', PASS), ['crm@in.grayco-cs.com'], 'bid');
  ok(g && g.body.quarantined && g.body.guard === 'not-team', 'crm@: an outsider is quarantined (not processed, no reply)', g && g.body);
  g = await MG.post(dataOf('pm.sam@grayco-cs.com', 'crm@in.grayco-cs.com'), mailOf('pm.sam@grayco-cs.com', PASS), ['crm@in.grayco-cs.com'], 'bid');
  ok(g === null, 'crm@: an active team member whose mail passes DMARC goes through');
  g = await MG.post(dataOf('pm.sam@grayco-cs.com', 'crm@in.grayco-cs.com'), mailOf('pm.sam@grayco-cs.com', FAILH), ['crm@in.grayco-cs.com'], 'bid');
  ok(g && g.body.guard === 'spoof', 'crm@: a forged GrayCo From (DMARC fail) is quarantined as spoofed');
  g = await MG.post(dataOf('pm.sam@grayco-cs.com', 'crm@in.grayco-cs.com'), mailOf('pm.sam@grayco-cs.com', {}), ['crm@in.grayco-cs.com'], 'bid');
  ok(g && g.body.guard === 'unverified', 'crm@: no SPF/DKIM/DMARC verdict → quarantined (default)');
  g = await MG.post(dataOf('gone.guy@grayco-cs.com', 'crm@in.grayco-cs.com'), mailOf('gone.guy@grayco-cs.com', PASS), ['crm@in.grayco-cs.com'], 'bid');
  ok(g && g.body.guard === 'not-team', 'crm@: a deactivated employee is not a team member');
  const ARC = { 'arc-authentication-results': 'i=1; mx.google.com; dkim=pass header.d=grayco-cs.com; spf=pass; dmarc=pass header.from=grayco-cs.com' };
  g = await MG.post(dataOf('office.kim@grayco-cs.com', 'crm@in.grayco-cs.com'), mailOf('office.kim@grayco-cs.com', ARC), ['crm@in.grayco-cs.com'], 'bid');
  ok(g === null, 'crm@: through the Google group hop, Google\'s ARC verdict counts');
}
// ── invoices@ known / unknown, approve ──
{
  let g = await MG.post(dataOf('scammer@example.test', 'invoices@in.grayco-cs.com'), mailOf('scammer@example.test', PASS), ['invoices@in.grayco-cs.com'], 'bid');
  ok(g && g.body.guard === 'unknown', 'invoices@: an unknown sender → 🛡 Quarantine — review (never a bill)');
  g = await MG.post(dataOf('billing@acmesupply.example.test', 'invoices@grayco-cs.com'), mailOf('billing@acmesupply.example.test', PASS), ['invoices@grayco-cs.com'], 'bid');
  ok(g === null, 'invoices@: a supplier the CRM knows is processed normally');
  g = await MG.post(dataOf('ar@acmesupply.example.test', 'invoices@grayco-cs.com'), mailOf('ar@acmesupply.example.test', PASS), ['invoices@grayco-cs.com'], 'bid');
  ok(g === null, 'invoices@: another address at a known company domain counts as known');
  g = await MG.post(dataOf('newsub@roofers.example.test', 'claims@in.grayco-cs.com'), mailOf('newsub@roofers.example.test', PASS), [], 'claims');
  ok(g && g.body.guard === 'unknown', 'claims@: an unknown sender is quarantined');
  g = await MG.post(dataOf('invite@planhub.com', 'bids@in.grayco-cs.com'), mailOf('invite@planhub.com', PASS), ['bids@in.grayco-cs.com'], 'bid');
  ok(g === null, 'bids@: a plan-room domain is known');
  g = await MG.post(dataOf('anyone@example.test', 'leads@in.grayco-cs.com'), mailOf('anyone@example.test', PASS), ['leads@in.grayco-cs.com'], 'bid');
  ok(g === null, 'leads@: open to the public (flood rules only)');
  const q = (await MG.view()).quarantine, rec = q.find(x => x.from === 'scammer@example.test');
  ok(rec && !('evt' in rec), 'the admin view lists the held e-mail (the raw event stays on the server)');
  const ran = [];
  const r = await MG.act({ op: 'approve', id: rec.id }, { email: 'owner.one@grayco-cs.com', name: 'Owner 1' }, { run: (x, evt) => { ran.push(evt); return { queued: true }; } });
  ok(r.ok && ran.length === 1 && MG.releaseOk(ran[0]) && ran[0].data.email_id, 'Approve sender → the e-mail goes back through the intake, signed', r);
  ok(!MG.releaseOk(Object.assign({}, ran[0], { mgTok: 'forged' })), 'a forged release token is refused');
  g = await MG.post(dataOf('scammer@example.test', 'invoices@in.grayco-cs.com'), mailOf('scammer@example.test', PASS), ['invoices@in.grayco-cs.com'], 'bid');
  ok(g === null, 'after Approve, that sender is known at invoices@');
  const r2 = await MG.act({ op: 'approve', id: rec.id }, { email: 'owner.one@grayco-cs.com' }, { run: () => ({}) });
  ok(!r2.ok, 'a held e-mail is handled once');
}
// ── floods ──
resetStore();
{
  let last = null; for (let i = 0; i < 21; i++) last = await MG.pre(dataOf('bomber@example.test', 'invoices@in.grayco-cs.com'), 'bid');
  ok(last && last.body.guard === 'flood', '21 e-mails in an hour from one unknown sender → quarantined');
  ok(await MG.isBlocked('sender', 'bomber@example.test'), '… and that sender is blocked until an Admin unblocks it');
  NOW += 3 * 3600e3;
  const g = await MG.pre(dataOf('bomber@example.test', 'invoices@in.grayco-cs.com'), 'bid');
  ok(g && g.body.guard === 'blocked', 'hours later the block still holds (no timeout)');
  last = null; for (let i = 0; i < 21; i++) last = await MG.pre(dataOf('billing@acmesupply.example.test', 'invoices@in.grayco-cs.com'), 'bid');
  ok(last && last.body.guard === 'slow' && !(await MG.isBlocked('sender', 'billing@acmesupply.example.test')), 'a KNOWN sender over the limit is held for review, not blocked');
  for (let i = 0; i < 80; i++) last = await MG.pre(dataOf('billing@acmesupply.example.test', 'invoices@in.grayco-cs.com'), 'bid');
  ok(await MG.isBlocked('sender', 'billing@acmesupply.example.test'), 'a known sender far over the limit (clear abuse) is blocked');
  NOW += 3600e3;
  for (let i = 0; i < 101; i++) last = await MG.pre(dataOf('p' + i + '@example.test', 'receipts@in.grayco-cs.com'), 'bid');
  const st = await MG.state(true);
  ok(st.paused && st.paused.receipts && last.body.guard === 'flood', '101 e-mails to receipts@ in an hour → that address is paused');
  const g2 = await MG.pre(dataOf('fine@example.test', 'receipts@in.grayco-cs.com'), 'bid');
  ok(g2 && g2.body.guard === 'paused', '… everything to it waits in quarantine until an Admin resumes');
  await MG.act({ op: 'resume', what: 'receipts' }, { name: 'Owner 1' });
  NOW += 3600e3;
  ok((await MG.pre(dataOf('fine@example.test', 'receipts@in.grayco-cs.com'), 'bid')) === null, 'Resume → mail flows again');
  const incs = KV.mg_incidents || [], blk = incs.filter(x => x.kind === 'block-sender');
  ok(blk.length === 2 && blk.every(x => x.count === 1), 'incidents are grouped (one per blocked sender, not one per e-mail)', blk.map(x => x.count));
}
// ── files ──
resetStore();
{
  const f = n => ({ name: 'inv' + n + '.pdf', type: 'application/pdf', size: 10, buf: Buffer.from('%PDF-1.4 invoice ' + n) });
  const m1 = mailOf('billing@acmesupply.example.test', PASS, [f(1), f(2)], 'em_a');
  ok((await MG.post(dataOf('billing@acmesupply.example.test', 'invoices@in.grayco-cs.com', 'em_a'), m1, ['invoices@in.grayco-cs.com'], 'bid')) === null && m1.files.length === 2, 'first e-mail with 2 invoices goes through');
  const m1b = mailOf('billing@acmesupply.example.test', PASS, [f(1), f(2)], 'em_a');
  ok((await MG.post(dataOf('billing@acmesupply.example.test', 'invoices@in.grayco-cs.com', 'em_a'), m1b, ['invoices@in.grayco-cs.com'], 'bid')) === null && m1b.files.length === 2, 'a retry of the SAME e-mail is not a repeat (files kept)');
  const m2 = mailOf('billing@acmesupply.example.test', PASS, [f(1), f(2)], 'em_b');
  const g = await MG.post(dataOf('billing@acmesupply.example.test', 'invoices@in.grayco-cs.com', 'em_b'), m2, ['invoices@in.grayco-cs.com'], 'bid');
  ok(g === null && m2.files.length === 2, 'the same files in a new e-mail → passed on whole (every inbox looks in what it keeps: test_MAILSAME_fn)');
  const m3 = mailOf('billing@acmesupply.example.test', PASS, [f(1), f(3)], 'em_c');
  ok((await MG.post(dataOf('billing@acmesupply.example.test', 'invoices@in.grayco-cs.com', 'em_c'), m3, ['invoices@in.grayco-cs.com'], 'bid')) === null && m3.files.length === 2 && !m3.skipped.length, 'one repeated + one new file → both are read (a repeated logo never drops a new paper)');
  const many = []; for (let i = 10; i < 25; i++) many.push(f(i));
  const m4 = mailOf('billing@acmesupply.example.test', PASS, many, 'em_d');
  await MG.post(dataOf('billing@acmesupply.example.test', 'invoices@in.grayco-cs.com', 'em_d'), m4, ['invoices@in.grayco-cs.com'], 'bid');
  ok(m4.files.length === 10 && m4.skipped.filter(x => /more than 10/.test(x.why)).length === 5, '15 attachments → 10 read, 5 dropped (noted)');
}
// ── reader budget ──
resetStore();
{
  const doc = JSON.stringify({ messages: [{ role: 'user', content: [{ type: 'document', source: { type: 'base64', data: 'A'.repeat(800000) } }] }] });
  ok(MG.pagesOf(doc) >= 7, 'pages are estimated from the documents sent (' + MG.pagesOf(doc) + ')');
  ok((await MG.readerTake(doc)).ok, 'outside a request context nothing is counted (staff tools are not limited)');
  let r = null; await MG.within('inbound', async () => { for (let i = 0; i < 25; i++) r = await MG.readerTake(doc); });
  ok(r && !r.ok, 'inside an inbound e-mail the hourly page budget stops the readers', r);
  const pz = fs.readFileSync(path.join(build, 'netlify/functions/_lib/pause.js'), 'utf8');
  ok(/readerTake\(bodyText\(o\)\)/.test(pz) && /status: 429/.test(pz), 'pause.js refuses an AI call over budget with 429');
}
// ── outbound ──
resetStore();
{
  const body = to => ({ method: 'POST', body: JSON.stringify({ from: 'GrayCo <noreply@grayco-cs.com>', to: [to], subject: 'x', html: 'x' }) });
  const auto = { kind: 'estimate_followup' };
  let g = null; for (let i = 0; i < 4; i++) g = await MG.outGuard('email', body('cust@example.test'), { auto });
  ok(g && g.fake && g.why === 'per-address cap', 'the 4th automatic e-mail to one address in a day is skipped');
  ok((await MG.outGuard('email', body('pm.sam@grayco-cs.com'), { auto })) === null, 'staff mail is never capped');
  ok((await MG.outGuard('email', body('cust@example.test'), { auto, tag: 'emergency' })) === null, 'an emergency is never capped');
  for (const who of ['b@example.test', 'c@example.test']) for (let i = 0; i < 4; i++) await MG.outGuard('email', body(who), { auto });
  const st = await MG.state(true);
  ok(!(st.autoPaused && st.autoPaused.estimate_followup), 'PERSONWALL (12/24): the limit per person never switches an automation off for everybody');
  g = await MG.outGuard('email', body('new@example.test'), { auto });
  ok(g === null, '… the next customer still gets the message');
  ok((await MG.outGuard('email', body('new@example.test'), {})) === null, 'a person\'s own send (not automatic) still goes');
  const sms = { method: 'POST', body: 'To=%2B15555550111&Body=hi' };
  let s4 = null; await MG.within('public', async () => { for (let i = 0; i < 4; i++) s4 = await MG.outGuard('sms', sms, {}); });
  ok(s4 && s4.fake, 'texts triggered by a public form are capped per number too (a form flood never becomes a text flood)');
  resetStore();
  await MG.saveSettings(Object.assign({}, MG.DEF, { out: Object.assign({}, MG.DEF.out, { allHour: 10 }) }), 't');
  let gf = null; for (let i = 0; i < 12; i++) gf = await MG.outGuard('email', body('u' + i + '@example.test'), { auto: { kind: 'k' + i } });
  ok(!gf && !(await MG.state(true)).outPaused, 'owner 12/22: no total limit — many different customers in an hour never pause the sends');
  resetStore();
  let b = null; for (let i = 0; i < 26; i++) b = await MG.onDelivery({ type: 'email.bounced' });
  ok(b && b.paused && (await MG.state(true)).outPaused, 'a bounce storm pauses automatic sends');
}
// ── public guard ──
resetStore();
{
  let calls = 0;
  const inner = async ev => { calls++; let b = {}; try { b = JSON.parse(ev.body || '{}'); } catch (e) {} if (b.action === 'signin-password') return { statusCode: 200, body: JSON.stringify({ ok: false, error: 'Wrong password.' }) }; return { statusCode: 200, body: JSON.stringify({ ok: true }) }; };
  const form = PG.wrap('website-intake', inner, { preset: 'form' }), login = PG.wrap('portal-access', inner, { preset: 'login' });
  const ev = (ip, body, extra) => Object.assign({ httpMethod: 'POST', headers: Object.assign({ 'x-nf-client-connection-ip': ip, 'user-agent': 'UA-' + ip, 'content-type': 'application/json' }, (extra && extra.headers) || {}), body: typeof body === 'string' ? body : JSON.stringify(body) }, extra && extra.ev);
  ok((await form(ev('1.1.1.1', { name: 'Pat', email: 'pat@example.test' }))).statusCode === 200 && calls === 1, 'a normal form post goes through');
  ok((await form(ev('1.1.1.1', '{bad json'))).statusCode === 400, 'malformed JSON is refused early');
  ok((await form(ev('1.1.1.1', JSON.stringify({ msg: 'x'.repeat(600 * 1024) })))).statusCode === 413, 'an oversized post is refused before reading');
  const c0 = calls, hp = await form(ev('2.2.2.2', { name: 'bot', gc_hp: 'http://spam.example' }));
  ok(hp.statusCode === 200 && calls === c0, 'honeypot filled → a quiet 200, nothing stored');
  ok((await form(ev('2.2.2.2', { name: 'again' }))).statusCode === 429, '… and that device is blocked from then on');
  ok((await form(ev('2.2.2.3', { n: 1 }, { headers: { 'x-gc-hp': '1' } }))).statusCode === 200 && (await form(ev('2.2.2.3', { n: 2 }))).statusCode === 429, 'the x-gc-hp header (gc-hp.js) catches JSON forms too');
  ok((await login(ev('3.3.3.3', { action: 'su-start', email: 'x@mailinator.com' }))).statusCode === 400, 'a disposable e-mail is refused on sign-up');
  let last = null; for (let i = 0; i < 61; i++) last = await form(ev('4.4.4.4', { i }));
  ok(last.statusCode === 429 && await MG.isBlocked('ip', '4.4.4.4'), 'a burst of posts from one IP → the IP is blocked');
  NOW += 5 * 3600e3;
  ok((await form(ev('4.4.4.4', { later: 1 }))).statusCode === 429, '… still blocked hours later (until an Admin unblocks)');
  // failed logins
  for (let i = 0; i < 21; i++) await login(ev('5.5.5.' + (i % 3), { action: 'signin-password', email: 'pm.sam@grayco-cs.com', password: 'wrong' + i }));
  const lk = await login(ev('6.6.6.6', { action: 'signin-password', email: 'pm.sam@grayco-cs.com', password: 'right' }));
  const lb = JSON.parse(lk.body);
  ok(lk.statusCode === 423 && lb.locked && lb.staff && /unlock\.html/.test(lb.error), 'a staff account with 21 wrong tries is locked (says how to unlock)', lb);
  for (let i = 0; i < 21; i++) await login(ev('7.7.7.7', { action: 'signin-password', email: 'cust@example.test', password: 'w' + i }));
  const lc = JSON.parse((await login(ev('8.8.8.8', { action: 'signin-password', email: 'cust@example.test', password: 'p' }))).body);
  ok(lc.locked && !lc.staff && /call/.test(lc.error), 'a customer account lock says to call the office');
  for (let i = 0; i < 52; i++, NOW += 2500) await login(ev('9.9.9.9', { action: 'signin-password', email: 'u' + i + '@example.test', password: 'w' }));
  ok(await MG.isBlocked('ip', '9.9.9.9'), 'password guessing across many accounts from one IP → the IP is blocked');
  // staff self-unlock
  const sent = [];
  await MG.unlockStart('cust@example.test', { send: (to, c) => sent.push(c) });
  ok(sent.length === 0, 'a non-staff account gets no unlock code (an Admin must unblock it)');
  const r0 = await MG.unlockStart('pm.sam@grayco-cs.com', { send: (to, c) => sent.push({ to, c }) });
  ok(sent.length === 1 && sent[0].to === 'pm.sam@grayco-cs.com' && /^\d{6}$/.test(sent[0].c) && r0.ok, 'a locked staff account gets a code at its own GrayCo e-mail');
  ok(!(await MG.unlockFinish('pm.sam@grayco-cs.com', '000000')).ok, 'a wrong code does not unlock');
  ok((await MG.unlockFinish('pm.sam@grayco-cs.com', sent[0].c)).ok && !(await MG.isBlocked('acct', 'pm.sam@grayco-cs.com')), 'the right code unlocks the staff account');
  ok(await MG.isBlocked('ip', '9.9.9.9'), '… the attacking IP stays blocked until reviewed');
  const sameAns = await MG.unlockStart('nobody@grayco-cs.com', { send: () => sent.push('x') });
  ok(sameAns.say === r0.say && sent.length === 1, 'unlock answers the same for anyone (nothing to learn)');
  const v = await MG.view(), ipb = v.blocks.find(x => x.kind === 'ip');
  ok(ipb && (await MG.act({ op: 'unblock', key: ipb.key }, { name: 'Owner 1' })).ok, 'Admin can unblock with one tap');
  ok((await MG.view()).blocks.length === v.blocks.length - 1, '… the block is gone from the active list');
}
// ── digest + weekly ──
resetStore();
{
  NOW = Date.parse('2026-12-14T13:17:00Z');   /* Monday 7:17 AM Central */
  let o = await MG.tick({ now: NOW });
  ok(DELIV.length === 0 && o.digest && o.digest.incidents === 0, '7 AM with nothing overnight → no notice (no "all clear" spam)');
  resetStore();
  NOW = Date.parse('2026-12-14T08:00:00Z');   /* 2 AM — an attack at night */
  await MG.block('ip', '10.0.0.1', 'test flood', 'IP on website-intake'); await MG.incident('pub-flood', 'website-intake', 'Request flood on website-intake', 'critical'); await MG.incident('pub-flood', 'website-intake', 'Request flood on website-intake', 'critical');
  ok(DELIV.length === 0, 'nothing is sent at night, even for a critical incident (default)');
  NOW = Date.parse('2026-12-14T13:17:00Z');
  o = await MG.tick({ now: NOW });
  ok(DELIV.length === 1 && /2 incidents/.test(DELIV[0].title) && /1 blocked/.test(DELIV[0].sub), 'at 7 AM ONE digest lists the incidents and the blocks', DELIV[0]);
  ok(JSON.stringify(DELIV[0].admins) === JSON.stringify(['exec.two@grayco-cs.com', 'owner.one@grayco-cs.com']), 'it goes to every Admin (by role) — not the PM, not the office', DELIV[0].admins);
  ok(/×2/.test(DELIV[0].sub), 'repeats are grouped (×2)');
  await MG.tick({ now: NOW + 600e3 });
  ok(DELIV.length === 1, 'once a day');
  DELIV.length = 0; NOW = Date.parse('2026-12-20T14:17:00Z');   /* Sunday 8:17 AM Central */
  await MG.tick({ now: NOW });
  const wk = DELIV.find(x => /^sec:weekly:/.test(x.key));
  ok(wk && /Security summary/.test(wk.title) && wk.push === false, 'Sunday 8 AM → the weekly Security summary card');
  resetStore(); await MG.saveSettings(Object.assign({}, MG.DEF, { alerts: { digestHour: 7, weekly: true, breakQuiet: true } }), 't');
  await MG.incident('mail-flood-box', 'invoices', 'Mail flood to invoices@', 'critical');
  ok(DELIV.length === 1, 'with the (off by default) setting on, a critical incident notifies at once');
  ok(MG.clean(null).alerts.breakQuiet === false, 'that setting is OFF by default');
  ok(MG.clean({ mail: { boxes: { crm: 'open' } } }).mail.boxes.crm === 'team', 'crm@ cannot be opened up by a setting');
}
// ── the admin function + the wiring ──
{
  const FN = require(path.join(build, 'netlify/functions/mailguard.js'));
  FN._t.D.auth = async () => ({ ok: true, email: 'pm.sam@grayco-cs.com', admin: false });
  let r = await FN._t.handler({ httpMethod: 'GET', headers: {} });
  ok(r.statusCode === 403, 'a non-admin cannot open 🛡 Security');
  FN._t.D.auth = async () => ({ ok: true, email: 'owner.one@grayco-cs.com', admin: true });
  r = await FN._t.handler({ httpMethod: 'GET', headers: {} });
  ok(r.statusCode === 200 && JSON.parse(r.body).settings, 'an Admin reads it');
  r = await FN._t.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ op: 'unlock-start', email: 'x@example.test' }) });
  ok(r.statusCode === 200 && JSON.parse(r.body).ok, 'unlock-start is public and answers the same');
  const src = f => fs.readFileSync(path.join(build, 'netlify/functions', f), 'utf8');
  ok(/mailguard\.js'\)\.pre\(data, 'bid'\)/.test(src('bid-inbox.js')) && /\.post\(data, mail, rc, 'bid'\)/.test(src('bid-inbox.js')) && /within\('inbound'/.test(src('bid-inbox.js')), 'bid-inbox.js: pre + post gates and the reader context');
  ok(/MG\.pre\(data, 'claims'\)/.test(src('claim-inbox.js')), 'claim-inbox.js: the claims@ gate');
  ok(/outGuard\(lk, o/.test(src('_lib/pause.js')), 'pause.js: the outbound guard on every send');
  ok(/mailguard\.js'\)\.onDelivery/.test(src('mail-events.js')), 'mail-events.js: bounce storms');
  const pubs = ['website-intake', 'mkt-public', 'portal-access', 'password-reset', 'subportal', 'sub-photos', 'portal', 'gc-portal', 'lead-intake', 'partner-api', 'referral', 'hire-profile', 'company-address'];
  const unwrapped = pubs.filter(n => !/pubguard\.js'\)\.wrap\('/.test(src(n + '.js')));
  ok(!unwrapped.length, 'every public function is wrapped (' + pubs.length + ' checked)', unwrapped);
  ok(/mailguard-scheduled/.test(fs.readFileSync(path.join(build, 'netlify.toml'), 'utf8')), 'netlify.toml: the hourly digest run');
  ok(['roofcheck.html', 'giveaway.html', 'coupon.html', 'partner.html', 'portal.html'].every(f => /gc-hp\.js/.test(fs.readFileSync(path.join(build, f), 'utf8'))), 'the public pages load the honeypot');
  const sql = fs.readFileSync(path.join(build, 'docs/mailguard.sql'), 'utf8');
  ok(/enable row level security/.test(sql) && /if not exists/.test(sql) && /RECOVERY/.test(sql), 'docs/mailguard.sql: idempotent, RLS on, recovery lines');
}

/* ═════ part 2: browser ═════ */
console.log('part 2 — ⚙ Admin → 🛡 Security');
const { chromium } = require('playwright');
const browser = await chromium.launch();
const VIEW = { ok: true, sqlReady: false, settings: MG.clean(null), defaults: MG.clean(null), paused: { invoices: { at: '2026-12-14T08:00:00Z', why: '140 e-mails in one hour (limit 100)' } }, outPaused: null, autoPaused: {},
  blocks: [{ key: 'ip:abc', kind: 'ip', label: 'IP on website-intake', why: 'Too many requests to website-intake (62 a minute)', at: '2026-12-14T08:01:00Z', hits: 4 }, { key: 'acct:def', kind: 'acct', label: 'pm.sam@grayco-cs.com', why: '21 wrong sign-in tries in an hour (portal-access)', at: '2026-12-14T08:05:00Z', hits: 1 }],
  quarantine: [{ id: 'Q-1', at: '2026-12-14T08:02:00Z', box: 'invoices', from: 'billing@unknown-vendor.example.test', fromName: 'Unknown Vendor', subject: 'Invoice #4471 — past due', reason: 'Unknown sender — review (Approve sender once and it is known from then on)', code: 'unknown', files: 1 },
    { id: 'Q-2', at: '2026-12-14T07:40:00Z', box: 'crm', from: 'ceo@lookalike-grayco.example.test', fromName: 'Owner', subject: 'Urgent wire', reason: 'Not an active GrayCo team member — crm@ takes only GrayCo people', code: 'not-team', files: 0 }],
  reviewed: [], incidents: [{ id: 'a', kind: 'pub-flood', label: 'Request flood on website-intake — the IP is blocked', sev: 'high', count: 3, first: '2026-12-14T08:01:00Z', last: '2026-12-14T08:30:00Z' }, { id: 'b', kind: 'spoof', label: 'Spoofed sender rejected (crm@)', sev: 'high', count: 1, first: '2026-12-14T07:40:00Z', last: '2026-12-14T07:40:00Z' }], known: 12 };
const uiSrc = fs.readFileSync(path.join(build, 'mailguard-ui.js'), 'utf8');
async function page(w, h, scale){
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale || 2 });
  const p = await ctx.newPage(); const posts = [], dialogs = [];
  p.on('dialog', d => { dialogs.push(d.type()); d.dismiss(); });
  await p.exposeFunction('__post', b => { posts.push(JSON.parse(b)); });
  await p.setContent('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#f6f4ef;font-family:system-ui,sans-serif}.sec{max-width:980px;margin:0 auto;padding:16px}.sec h2{font-size:18px;margin:0 0 8px}</style></head><body><div class="sec"><h2>🛡 Security — mail &amp; attack guard</h2><div id="box"></div></div></body></html>');
  await p.evaluate(v => {
    window.__V = v;
    window.fetch = function(u, o){ if (o && o.method === 'POST') { window.__post(o.body); return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })); } return Promise.resolve(new Response(JSON.stringify(window.__V), { status: 200 })); };
    window._gcAdmAddSection = function(c){ window.__sec = c; return true; };
  }, VIEW);
  await p.addScriptTag({ content: uiSrc });
  await p.evaluate(() => { window.__sec.render(document.getElementById('box')); });
  await p.waitForSelector('.gcmg-row');
  return { ctx, p, posts, dialogs };
}
{
  const { ctx, p, posts, dialogs } = await page(1440, 1000);
  const t = await p.textContent('#box');
  ok(/Run docs\/mailguard\.sql first/.test(t) && /invoices@ paused/.test(t) && /Invoice #4471/.test(t), 'the section shows the SQL note, the paused address and the quarantine');
  ok(await p.$('[data-mg-approve="Q-2"]') === null && await p.$('[data-mg-approve="Q-1"]'), 'crm@ outsiders cannot be "approved" (team only); invoices@ unknowns can');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'security_desktop_quarantine.png'), fullPage: true });
  await p.click('[data-mg-approve="Q-1"]'); await p.waitForTimeout(150);
  ok(posts.some(x => x.op === 'approve' && x.id === 'Q-1'), 'Approve sender posts op approve');
  await p.click('[data-mg-tab="b"]');
  ok(/IP on website-intake/.test(await p.textContent('#box')) && /unlock\.html/.test(await p.textContent('#box')), 'Blocks tab lists the blocks + the staff unlock page');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'security_desktop_blocks.png'), fullPage: true });
  await p.click('[data-mg-unblock="ip:abc"]'); await p.waitForTimeout(150);
  ok(posts.some(x => x.op === 'unblock' && x.key === 'ip:abc'), 'Unblock posts op unblock');
  await p.click('[data-mg-resume="invoices"]'); await p.waitForTimeout(150);
  ok(posts.some(x => x.op === 'resume' && x.what === 'invoices'), 'Resume posts op resume');
  await p.click('[data-mg-tab="i"]');
  ok(/×3/.test(await p.textContent('#box')), 'Incidents show grouped counts');
  await p.click('[data-mg-tab="s"]');
  await p.fill('[data-mg-set="mail.senderHour"]', '30');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'security_desktop_limits.png'), fullPage: true });
  await p.click('[data-mg-save]'); await p.waitForTimeout(150);
  const sv = posts.find(x => x.op === 'save');
  ok(sv && sv.settings.mail.senderHour === 30 && sv.settings.mail.boxes.crm === 'team', 'Save limits posts the settings (crm@ stays team-only)');
  ok(dialogs.length === 0, 'no browser dialogs');
  await ctx.close();
}
{
  const { ctx, p } = await page(390, 844);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth);
  ok(wide <= 391, 'phone: no sideways scroll (' + wide + ')');
  if (SHOTS) { await p.screenshot({ path: path.join(SHOTS, 'security_phone_quarantine.png'), fullPage: true }); await p.click('[data-mg-tab="b"]'); await p.screenshot({ path: path.join(SHOTS, 'security_phone_blocks.png'), fullPage: true }); }
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  await p.route('**/*', r => r.request().url().endsWith('/gc-hp.js') ? r.fulfill({ body: fs.readFileSync(path.join(build, 'gc-hp.js'), 'utf8'), contentType: 'text/javascript' }) : r.request().url().includes('/.netlify/functions/mailguard') ? r.fulfill({ body: JSON.stringify({ ok: true, say: 'If that is a locked GrayCo staff account, a code is on its way to that GrayCo e-mail.' }), contentType: 'application/json' }) : r.fulfill({ body: fs.readFileSync(path.join(build, 'unlock.html'), 'utf8'), contentType: 'text/html' }));
  await p.goto('https://crm.example.test/unlock.html');
  await p.waitForTimeout(300);
  ok(await p.$('input[name="gc_hp"]'), 'unlock page: the honeypot field is added to its forms');
  await p.fill('#e', 'pm.sam@grayco-cs.com'); await p.click('#b1'); await p.waitForSelector('#f2:not([hidden])');
  ok(/code is on its way/.test(await p.textContent('#m')), 'unlock page: asks for the code');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'unlock_phone.png'), fullPage: true });
  await ctx.close();
}
await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
