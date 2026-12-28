// test_SUBREACCT_fn.mjs <build-dir> — patch SUBREACCT (owner 12/9: "One sub is having an issue getting into his account. Can he have an
// option to make another account with the same e-mail? If they try to do that, send it for Owner approval of making a new account.")
// Offline: the REAL server functions (subportal.js, sub-accounts.js, _lib/subreacct.js) on qaa_world's in-memory Supabase + a stand-in for
// Supabase's admin sign-in API (get / change / ban / create). Made-up people and companies only; e-mail captured, nothing leaves this computer.
//   A. sign-up with an e-mail that already has an account → 409 code "exists" (any case, spaces around it); "Reset password" e-mails the
//      one-time link (back to the bid site) — the e-mail in any case / with spaces
//   B. "Request a new account": refused for an e-mail with no account / a sign-up not confirmed yet; makes NO account (no sign-in, the profile
//      untouched), keeps the password only sealed, e-mails / texts nobody; the bid site's answer only with the request's own key
//   C. the owners' card (sub-accounts reacct-list): the old account (company, trades, last sign-in, papers, bids) next to the request; the
//      office looks, plain staff 403; only an owner decides (office 403)
//   D. ✕ Deny → "Request not approved — call the office" on the bid site, the password wiped, nothing else changed
//   E. ✅ Approve → the old sign-in archived (placeholder address, turned off, kept — never deleted) + an archived copy of the profile; a new
//      sign-in with the same e-mail and the chosen password; the SAME account record (company link, trades old + new, papers, bids, invites);
//      held until the mailbox is confirmed — ONE e-mail "Your new GrayCo account is ready" with the confirm link (no text code); confirm →
//      signed in to the same account; the old password no longer works; nobody else is e-mailed; the audit list says what happened
//   F. sign-in failure causes: a turned-off account answers 401 "turned off"; the archived sign-in is not listed as a broken "orphan"
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowsOf, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
W.install();
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test' });
['PORTAL_MAIL_OFF', 'OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'STAFF_EMAILS', 'TWILIO_ACCOUNT_SID'].forEach(k => delete process.env[k]);
const MAIL = []; const META = {};   /* auth id → { user_metadata, banned_until, last_sign_in_at } */
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
const emailOfId = id => Object.keys(ACC).find(e => ACC[e].id === id);
const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  init = init || {}; const u = new URL(String(url)), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return res(200, { id: 'm' + MAIL.length }); }
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/admin/generate_link') { const b = JSON.parse(init.body); if (!ACC[String(b.email)]) return res(404, {}); return res(200, { action_link: 'https://sb.test/auth/v1/verify?type=recovery&redirect_to=' + encodeURIComponent(b.redirect_to) + '&for=' + encodeURIComponent(b.email) }); }
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/admin/users' && m === 'GET') return res(200, { users: Object.keys(ACC).map(e => Object.assign({ id: ACC[e].id, email: e }, META[ACC[e].id] || { user_metadata: { portal: 'sub' } })) });
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/admin/users' && m === 'POST') { const b = JSON.parse(init.body); if (ACC[b.email]) return res(422, { msg: 'A user with this email address has already been registered' }); const id = 'auth-' + crypto.randomBytes(3).toString('hex'); ACC[b.email] = { pw: b.password, id }; META[id] = { user_metadata: b.user_metadata || {} }; return res(200, { id }); }
  if (u.host === 'sb.test' && u.pathname.startsWith('/auth/v1/admin/users/') && (m === 'GET' || m === 'PUT')) {
    const id = decodeURIComponent(u.pathname.split('/').pop()), e = emailOfId(id); if (!e) return res(404, {});
    if (m === 'PUT') { const b = JSON.parse(init.body); META[id] = Object.assign({ user_metadata: {} }, META[id]);
      if (b.email && b.email !== e) { ACC[b.email] = ACC[e]; delete ACC[e]; }
      if (b.password) ACC[b.email || e].pw = b.password;
      if (b.ban_duration) META[id].banned_until = b.ban_duration === 'none' ? null : '2126-01-01T00:00:00Z';
      if (b.user_metadata) META[id].user_metadata = b.user_metadata; }
    return res(200, Object.assign({ id, email: emailOfId(id) }, META[id] || {}));
  }
  return f0(url, init);
};
const SPF = require(path.join(BUILD, 'netlify/functions/subportal.js'));
const SA = require(path.join(BUILD, 'netlify/functions/sub-accounts.js'));
let IPN = 0;
const call = async (fn, body, tok) => { const r = await fn.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.7.' + (IPN++ % 250) + '.9' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const signIn = (e, pw) => { const a = ACC[e]; return !!(a && a.pw === pw && !((META[a.id] || {}).banned_until)); };   /* what Supabase's password sign-in answers */
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com', OFF = 'office@grayco-cs.com', PM = 'pm@grayco-cs.com';
W.H.resetCloud(); W.H.cset('subs', []); W.H.cset('vendors', []); W.H.cset('projects', []);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }, { id: 'u-office', name: 'Demo Office', email: OFF, role: 'Office Manager', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: OFF, name: 'Demo Office', role: 'office', active: true }, { email: PM, name: 'Demo PM', role: 'staff', profile: 'pm', active: true });
const SUBE = 'sam@democoncrete.test', OLDPW = 'Old-Pass-1111', NEWPW = 'Brand-New-2222';
const OLD = { id: 'u_demoCon', role: 'sub', approved: true, email: SUBE, name: 'Sam Demo', phone: '901-555-0142', company: 'Demo Concrete East', trades: ['Concrete', 'Masonry'], authUserId: 'auth-old', crmSubId: 'SBPdemoconcrete',
  bidsApprovedAt: ago(30), createdAt: ago(60), emailVerifiedAt: ago(59), lang: 'en' };
putRow('users', OLD.id, OLD, { user_id: OLD.id, email: SUBE });
ACC[SUBE] = { pw: OLDPW, id: 'auth-old' }; META['auth-old'] = { user_metadata: { portal: 'sub', name: 'Sam Demo' }, last_sign_in_at: ago(20) };
putRow('subdocs', OLD.id, { items: [{ id: 'd1', type: 'w9', label: 'W-9', fileRef: 'u/u_demoCon/w9.pdf', uploadedAt: ago(50) }, { id: 'd2', type: 'insurance_general', label: 'COI', fileRef: 'u/u_demoCon/coi.pdf', expirationDate: '2027-06-01', uploadedAt: ago(50) }] });
putRow('bids', 'B1', { id: 'B1', jobId: 'J1', userId: OLD.id, amount: 12500, status: 'submitted' }, { job_id: 'J1', user_id: OLD.id });
const UNC = 'new@unconfirmed.test';
putRow('users', 'u_unc', { id: 'u_unc', role: 'sub', approved: false, email: UNC, name: 'Una Confirmed', company: 'Unconfirmed Co', emailUnverified: true, emailVerify: { hash: 'x'.repeat(64), exp: ago(-20) }, createdAt: ago(1) }, { user_id: 'u_unc', email: UNC });
const FORM = { name: 'Sam Demo', company: 'Demo Concrete East', phone: '(901) 555-0142', businessCity: 'Memphis', businessState: 'tn', trades: ['Concrete', 'Brick'], lang: 'en', spForm: true, description: 'Concrete and brick work for commercial jobs around Memphis — slabs, curbs, block walls.' };
const NACC = Object.keys(ACC).length;
const T = { own: tokOf(OWN), off: tokOf(OFF), pm: tokOf(PM) };
const snap = () => JSON.stringify({ u: rowData('users/' + OLD.id), acc: Object.keys(ACC).sort() });

/* ═══ A ═══ */
for (const e of [SUBE, '  Sam@DemoConcrete.TEST ']) {
  const r = await call(SPF, { action: 'register', email: e, password: 'Some-Pass-9', profile: FORM });
  ok('A1 sign-up with the e-mail of an account (typed "' + e.replace(/[^ A-Z]/g, '') + '…") → 409 code "exists" "This e-mail already has an account."', r.code === 409 && r.b.code === 'exists' && r.b.error === 'This e-mail already has an account.', r);
}
ok('A2 nothing was made by it (no new sign-in, the account untouched)', Object.keys(ACC).length === NACC && rowData('users/' + OLD.id).authUserId === 'auth-old');
MAIL.length = 0;
const rp = await call(SPF, { action: 'reset-password', email: ' SAM@democoncrete.test ', back: 'https://bids.grayco-cs.com/' });
const rm = MAIL.find(m => /Reset your GrayCo password/.test(m.subject));
ok('A3 [Reset password] → "Reset your GrayCo password" to the account\'s e-mail (any case / spaces), the one-time link back to bids.grayco-cs.com', rp.code === 200 && !!rm && JSON.stringify(rm.to) === JSON.stringify([SUBE]) && /redirect_to=https%3A%2F%2Fbids\.grayco-cs\.com%2F/.test(rm.html), { rp, to: rm && rm.to });
const rp2 = await call(SPF, { action: 'reset-password', email: 'nobody@nowhere.test', back: 'https://bids.grayco-cs.com/' });
ok('A4 the same answer for an e-mail with no account (no lookup by strangers), and no e-mail', rp2.code === 200 && rp2.b.ok === true && !MAIL.some(m => JSON.stringify(m.to).includes('nobody@')));

/* ═══ B ═══ */
const none = await call(SPF, { action: 'reacct-request', email: 'nobody@nowhere.test', password: NEWPW, profile: FORM });
ok('B1 a request for an e-mail with no account → "use Sign up instead"', none.code === 404 && /Sign up/.test(none.b.error), none);
const unc = await call(SPF, { action: 'reacct-request', email: UNC, password: NEWPW, profile: FORM });
ok('B2 a request for a sign-up not confirmed yet → told to confirm the e-mail', unc.code === 409 && /confirm/.test(unc.b.error), unc);
const short = await call(SPF, { action: 'reacct-request', email: SUBE, password: 'short', profile: FORM });
ok('B3 the sign-up form\'s own checks (password 8+)', short.code === 400, short);
const before = snap(); MAIL.length = 0;
const rq = await call(SPF, { action: 'reacct-request', email: ' Sam@DemoConcrete.test', password: NEWPW, profile: Object.assign({}, FORM, { name: 'Sam Demo Jr', contactTitle: 'Owner' }) });
const RQ1 = rq.b.requestId, K1 = rq.b.key;
const row1 = () => rowData('reacct/' + RQ1);
ok('B4 "Request a new account" → a pending request (id + its own key back to that browser)', rq.code === 200 && /^ra_/.test(RQ1) && String(K1).length >= 30 && row1() && row1().status === 'pending' && row1().oldId === OLD.id, rq);
ok('B5 it makes NO account: no sign-in, the account record untouched', snap() === before);
ok('B6 the password is kept only sealed (not in the record as typed), the key only as a hash', !JSON.stringify(rowsOf('reacct')).includes(NEWPW) && !JSON.stringify(rowsOf('reacct')).includes(K1) && String(row1().pwSealed).split('.').length === 3);
ok('B7 nobody is e-mailed (no e-mail / text to the owners — an in-CRM card only)', MAIL.length === 0, MAIL.map(m => m.subject));
const st0 = await call(SPF, { action: 'reacct-status', requestId: RQ1, key: 'x'.repeat(32) }), st1 = await call(SPF, { action: 'reacct-status', requestId: RQ1, key: K1 });
ok('B8 the bid site\'s answer: only with the request\'s own key → "pending"', st0.b.ok === false && st1.b.ok === true && st1.b.status === 'pending', { st0: st0.b, st1: st1.b });

/* ═══ C ═══ */
const lp = await call(SA, { action: 'reacct-list' }, T.pm), lo = await call(SA, { action: 'reacct-list' }, T.off), lw = await call(SA, { action: 'reacct-list' }, T.own);
ok('C1 plain staff 403; the office looks (canDecide false); an owner decides', lp.code === 403 && lo.code === 200 && lo.b.canDecide === false && lw.code === 200 && lw.b.canDecide === true, { lp: lp.code, lo: lo.b.canDecide, lw: lw.b.canDecide });
const c = (lw.b.requests || [])[0] || {};
ok('C2 the card: the old account (company, trades, last sign-in, papers on file W-9 + COI, 1 bid) next to the request (name, trades, phone same)',
  c.id === RQ1 && c.old && c.old.company === 'Demo Concrete East' && c.old.trades.join() === 'Concrete,Masonry' && !!c.old.lastSignInAt && c.old.papers.w9 && c.old.papers.gl && c.old.bids === 1
  && c.request.name === 'Sam Demo Jr' && c.request.trades.join() === 'Concrete,Brick' && c.request.phoneSame === true, c);
ok('C3 the card never carries the password, the key or a hash', !/pwSealed|keyHash|Brand-New/.test(JSON.stringify(lw.b)));
const dOff = await call(SA, { action: 'reacct-decide', requestId: RQ1, approve: true }, T.off);
ok('C4 the office cannot decide (403) — nothing changed', dOff.code === 403 && row1().status === 'pending' && ACC[SUBE].id === 'auth-old', dOff);

/* ═══ D. deny (a second request from another browser replaces the first; deny it) ═══ */
const rqD = await call(SPF, { action: 'reacct-request', email: SUBE, password: NEWPW, profile: FORM });
ok('D0 asking again keeps ONE pending request (the newest form; the old key stops working)', rqD.b.requestId === RQ1 && rowsOf('reacct').length === 1 && (await call(SPF, { action: 'reacct-status', requestId: RQ1, key: K1 })).b.ok === false);
const KD = rqD.b.key;
const dn = await call(SA, { action: 'reacct-decide', requestId: RQ1, approve: false }, T.own);
const stD = await call(SPF, { action: 'reacct-status', requestId: RQ1, key: KD });
ok('D1 ✕ Deny → the bid site says "Request not approved — call the office 901-585-0944."', dn.code === 200 && dn.b.status === 'denied' && stD.b.status === 'denied' && /^Request not approved — call the office/.test(stD.b.message), { dn: dn.b, stD: stD.b });
ok('D2 the sealed password is wiped; the account and its sign-in unchanged; nobody e-mailed', !row1().pwSealed && snap() === before && MAIL.length === 0);
ok('D3 the card is gone', ((await call(SA, { action: 'reacct-list' }, T.own)).b.requests || []).length === 0);

/* ═══ E. approve ═══ */
const rqA = await call(SPF, { action: 'reacct-request', email: SUBE, password: NEWPW, profile: Object.assign({}, FORM, { name: 'Sam Demo Jr', contactTitle: 'Owner' }) });
const RQ2 = rqA.b.requestId, KA = rqA.b.key;
ok('E0 a new request after a denial is a new card', RQ2 && RQ2 !== RQ1 && ((await call(SA, { action: 'reacct-list' }, T.own)).b.requests || []).length === 1);
MAIL.length = 0;
const ap = await call(SA, { action: 'reacct-decide', requestId: RQ2, approve: true }, T.own);
const P = () => rowData('users/' + OLD.id);
ok('E1 ✅ Approve (an owner) → ok', ap.code === 200 && ap.b.status === 'approved' && ap.b.mailed === true, ap);
const oldAcc = Object.keys(ACC).find(e => ACC[e].id === 'auth-old');
ok('E2 the old sign-in is archived, not deleted: a placeholder address, turned off, marked archived', /^reacct-.+@archived\.grayco-cs\.com$/.test(oldAcc || '') && !!META['auth-old'].banned_until && META['auth-old'].user_metadata.portal === 'archived', { oldAcc, meta: META['auth-old'] });
const arch = rowsOf('acctarch')[0];
ok('E3 an archived copy of the old profile is kept (its old sign-in id, who / when / why)', !!arch && arch.data.profileId === OLD.id && arch.data.oldAuthUserId === 'auth-old' && arch.data.archivedBy === OWN && /new account approved/.test(arch.data.archivedWhy) && arch.data.name === 'Sam Demo', arch && arch.data);
ok('E4 a NEW sign-in with the same e-mail and the password they chose', !!ACC[SUBE] && ACC[SUBE].id !== 'auth-old' && ACC[SUBE].pw === NEWPW && P().authUserId === ACC[SUBE].id);
ok('E5 the SAME account record: id, company, CRM sub link, approval kept for after the confirm; trades old + new; the request\'s contact name / title',
  P().id === OLD.id && P().company === 'Demo Concrete East' && P().crmSubId === 'SBPdemoconcrete' && P().onConfirm.approved === true && P().trades.join() === 'Concrete,Masonry,Brick' && P().name === 'Sam Demo Jr' && P().contactTitle === 'Owner', P());
ok('E6 papers (W-9 / COI) and the bid stay on it (nothing moved, nothing deleted); one profile for the e-mail', (rowData('subdocs/' + OLD.id).items || []).length === 2 && rowData('bids/B1').userId === OLD.id && rowsOf('users').filter(r => r.email === SUBE).length === 1);
ok('E7 the request: approved, the sealed password wiped', !rowData('reacct/' + RQ2).pwSealed && rowData('reacct/' + RQ2).status === 'approved');
const ready = MAIL.filter(m => /new GrayCo account is ready/.test(m.subject));
ok('E8 ONE e-mail, to the sub only: "Your new GrayCo account is ready" with the confirm link; nobody else e-mailed', MAIL.length === 1 && ready.length === 1 && JSON.stringify(ready[0].to) === JSON.stringify([SUBE]) && /signup-confirm=/.test(ready[0].html), MAIL.map(m => [m.subject, m.to]));
const stA = await call(SPF, { action: 'reacct-status', requestId: RQ2, key: KA });
ok('E9 the bid site shows it first: "approved"', stA.b.status === 'approved', stA.b);
const t0 = tokOf(SUBE); TOK[t0] = SUBE;
const me0 = await call(SPF, { action: 'me' }, t0);
ok('E10 before the mailbox is confirmed the new sign-in gets nothing (403 "check your e-mail") — anyone can type an e-mail', me0.code === 403 && /confirm/i.test(me0.b.error), me0);
ok('E11 no text code for it (the phone on a request is whatever was typed): only the e-mailed link confirms', !(P().emailVerify || {}).codeHash);
const again = await call(SA, { action: 'reacct-decide', requestId: RQ2, approve: true }, T.own);
ok('E12 deciding twice does nothing more', again.code === 200 && again.b.already === true && Object.keys(ACC).length === NACC + 1);
const tok = decodeURIComponent((/signup-confirm=([A-Za-z0-9_%-]+)/.exec(ready[0].html) || [])[1] || '');
MAIL.length = 0;
const cf = await call(SPF, { action: 'signup-confirm', token: tok, password: NEWPW });   /* the confirm page asks for the password (patch DOORGUARD) */
ok('E13 the e-mail\'s link confirms → approved again (as the old account was)', cf.code === 200 && cf.b.approved === true && P().approved === true && !!P().emailVerifiedAt, { cf, p: P() });
ok('E14 confirming tells nobody (not a new sign-up — no owner e-mail)', MAIL.length === 0, MAIL.map(m => m.subject));
const me1 = await call(SPF, { action: 'me' }, tokOf(SUBE));
ok('E15 signed in with the new sign-in: the same account (id, company)', me1.code === 200 && me1.b.user && me1.b.user.id === OLD.id && me1.b.user.company === 'Demo Concrete East', me1);
ok('E16 the new password signs in; the old one does not', signIn(SUBE, NEWPW) && !signIn(SUBE, OLDPW));
const g = await call(SA, { action: 'get', id: OLD.id }, T.off);
ok('E17 the account\'s sheet (office can look) lists the request: approved, who, when', g.code === 200 && (g.b.reacct || []).some(x => x.id === RQ2 && x.status === 'approved' && x.decidedBy === OWN) && (g.b.reacct || []).some(x => x.id === RQ1 && x.status === 'denied'), g.b.reacct);
const log = W.H.cget('gc_sub_acct_log') || [];
ok('E18 the audit list: "new account approved" / "new account denied" (never a password)', log.some(e => e.action === 'new account approved' && e.by === OWN) && log.some(e => e.action === 'new account denied') && !JSON.stringify(log).includes(NEWPW), log.slice(0, 3));

/* ═══ F ═══ */
const ls = await call(SA, { action: 'list', filter: 'orphan' }, T.own);
ok('F1 the archived old sign-in is not listed as a broken "sign-in with no profile"', ls.code === 200 && !(ls.b.accounts || []).some(a => /archived/.test(a.email)), ls.b.accounts);
const lsAll = await call(SA, { action: 'list' }, T.own);
ok('F2 one account for the company in 🔐 Sub portal accounts (the archived copy is not a second sub)', (lsAll.b.accounts || []).filter(a => a.company === 'Demo Concrete East').length === 1, (lsAll.b.accounts || []).map(a => a.company));
putRow('users', OLD.id, Object.assign({}, P(), { signinDisabled: true }), { user_id: OLD.id, email: SUBE });
const off = await call(SPF, { action: 'me' }, tokOf(SUBE));
ok('F3 a turned-off account answers 401 "This account is turned off …call GrayCo" (the bid site shows it and drops the sign-in)', off.code === 401 && /turned off/.test(off.b.error), off);

const n = R.filter(Boolean).length; console.log('\nSUBREACCT_fn ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
