// test_WELCOMEPROFILE.mjs [worktree] — patch WELCOMEPROFILE (owner 12/10): the new hire's welcome text carries ONE link → their own
// password (signed in, the role an admin gave them) → "Finish your GrayCo profile" → put GrayCo on the phone. Staff send it from the
// Employees row (📱 Send welcome text: preview → Send now / Send at 7 AM, ↻ Resend). Made-up people (roles only), made-up 555
// numbers; Supabase / Twilio are mocked in this process — nothing leaves this computer, nobody is texted.
//   N. node — the link is in the welcome text (preview = the exact text, nothing sent); it is for one person, runs out, works once,
//      Resend kills the old one; password → signed in as staff (never admin, no escalation, office-sent link needs Team access first);
//      a person who already chose a password must type it; rate limit; the profile saves the right fields with stamps (private ones
//      go up for users_private), never payroll fields; Spanish flag; quiet hours (held for 7 AM); no cell; role gate (admin / office);
//      the 3-day Office To-Do (once, in the CRM only).
//   B. browser (the offline harness, when present) — the Employees row: button, preview, send, chip; the new hire's page on a phone:
//      password step, profile, Spanish, iPhone / Android install steps, manifest; screenshots to $SHOTS.
// Usage: node tools/tests/test_WELCOMEPROFILE.mjs [worktree]      (SHOTS=<dir> for the screenshots)
import { createRequire } from 'module';
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-wp', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'SMS_ALERTS_OFF', 'HIREPROF_SECRET', 'OPENAI_API_KEY'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }

/* ── the mocked cloud ── */
const KV = new Map(), SMS = [], STAFF = new Map(), AUTH = new Map(), GRANTS = [];
const EM = { own: 'owner.demo@grayco-cs.com', off: 'office.demo@grayco-cs.com', pm: 'pm.demo@grayco-cs.com', hire: 'pm@grayco-cs.com', field: 'fieldhand.demo@example.com', had: 'had.pw@grayco-cs.com', nocell: 'nocell.demo@grayco-cs.com', boss: 'boss.demo@grayco-cs.com' };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
let tokN = 0;
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') {
      if (m === 'GET') { const e = (u.searchParams.get('email') || '').replace(/^eq\./, ''); const rows = [...STAFF.values()]; return J(200, e ? rows.filter(r => r.email === e) : rows); }
      if (m === 'POST') { const b = JSON.parse(init.body); if (!STAFF.has(b.email)) STAFF.set(b.email, b); return J(201, null); }
    }
    if (u.pathname === '/auth/v1/admin/users' && m === 'GET') return J(200, { users: [...AUTH.values()] });
    if (u.pathname === '/auth/v1/admin/users' && m === 'POST') { const b = JSON.parse(init.body); const id = 'auth-' + (AUTH.size + 1); AUTH.set(b.email, { id, email: b.email, pw: b.password, app_metadata: b.app_metadata, last_sign_in_at: null }); return J(200, { id }); }
    if (u.pathname.startsWith('/auth/v1/admin/users/') && m === 'PUT') { const id = decodeURIComponent(u.pathname.split('/').pop()), b = JSON.parse(init.body); const a = [...AUTH.values()].find(x => x.id === id); if (!a) return J(404, {}); if (b.password) a.pw = b.password; if (b.app_metadata) a.app_metadata = b.app_metadata; return J(200, {}); }
    if (u.pathname === '/auth/v1/token') { const b = JSON.parse(init.body); const a = AUTH.get(b.email); GRANTS.push(b.email); if (!a || a.pw !== b.password) return J(400, { error: 'invalid_grant' }); a.last_sign_in_at = new Date().toISOString();
      const acct = b.email === EM.hire ? 'u-pm' : 'x'; return J(200, { access_token: 'utok-' + acct + '-' + (++tokN), refresh_token: 'r-utok-' + acct + '-' + tokN, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: a.id, email: b.email } }); }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at || new Date(Date.now() + Math.random()).toISOString() }); return J(200, [{ key }]); }
      if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach(b => KV.set(b.key, { value: b.value, updated_at: b.updated_at || new Date(Date.now() + Math.random()).toISOString() })); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init.body))); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') return J(200, { id: 'm' });
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
let AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true, welcome_profile: true });   /* the owner turns 👋 New-hire welcome link on */
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const HP = require(path.join(SRC, '_lib/hireprof.js'));
const SQ = require(path.join(SRC, '_lib/staffquiet.js'));
const TX = require(path.join(SRC, 'texts.js'));
const HPF = require(path.join(SRC, 'hire-profile.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
let T = Date.now(); const clock = () => T;
SA._D.now = clock; HP._D.now = clock; SQ.D.now = clock; BI._now = clock;
const WHO = { [EM.own]: { ok: true, email: EM.own, name: 'Demo Owner', role: 'admin', admin: true, office: false }, [EM.off]: { ok: true, email: EM.off, name: 'Demo Office', role: 'staff', admin: false, office: true },
  [EM.pm]: { ok: true, email: EM.pm, name: 'Demo PM', role: 'staff', admin: false, office: false } };
const authOf = ev => { const h = (ev && ev.headers) || {}, a = String(h.authorization || h.Authorization || ''), m = /^Bearer\s+(\S+)$/.exec(a); if (!m) return { ok: false, code: 401, error: 'Sign in' };
  if (WHO[m[1]]) return WHO[m[1]]; if (/^utok-u-pm-/.test(m[1])) return { ok: true, email: EM.hire, role: 'staff', admin: false, office: false }; return { ok: false, code: 401 }; };
BI._test.staffAuth = async ev => authOf(ev);
HPF._auth = async ev => authOf(ev);
const PH = { own: '9015553001', off: '9015553002', pm: '9015553003', hire: '9015553004', field: '9015553005', had: '9015553006', boss: '9015553007' };
const USERS = () => [
  { id: 'u-own', name: 'Demo Owner', email: EM.own, role: 'Admin', payType: 'owner', phone: PH.own, active: true },
  { id: 'u-off', name: 'Demo Office', email: EM.off, role: 'Office', phone: PH.off, active: true },
  { id: 'u-pm', name: 'Demo PM', email: EM.pm, role: 'Project Manager', phone: PH.pm, active: true },
  { id: 'u-hire', name: 'Demo Fieldtech', email: EM.hire, role: 'Crew Lead', title: 'Field tech', phone: PH.hire, active: true, shirtSize: 'L', updatedAt: '2026-12-10T12:00:00.000Z' },
  { id: 'u-field', name: 'Demo Laborer', email: EM.field, role: 'Laborer', phone: PH.field, active: true, speaksEs: 'yes' },
  { id: 'u-had', name: 'Demo Returning', email: EM.had, role: 'Estimator', phone: PH.had, active: true },
  { id: 'u-boss', name: 'Demo Exec', email: EM.boss, role: 'Project Manager', phone: PH.boss, active: true },
  { id: 'u-nocell', name: 'Demo Nocell', email: EM.nocell, role: 'Laborer', phone: '', active: true }];
function world(){
  KV.clear(); SMS.length = 0; STAFF.clear(); AUTH.clear(); GRANTS.length = 0; SQ._reset();
  setKv('users', USERS()); setKv('gc_office_tasks', []); setKv('users_private', {});
  [[EM.own, 'admin'], [EM.off, 'staff'], [EM.pm, 'staff'], [EM.hire, 'staff'], [EM.had, 'staff'], [EM.boss, 'admin'], [EM.nocell, 'staff']].forEach(([e, r]) => STAFF.set(e, { email: e, role: r, active: true, name: e }));
  AUTH.set(EM.hire, { id: 'auth-hire', email: EM.hire, pw: 'TEMP-from-team-access', app_metadata: { must_change_password: true }, last_sign_in_at: null });   /* added today in 🔐 Team access, never signed in */
  AUTH.set(EM.had, { id: 'auth-had', email: EM.had, pw: 'their-own-password-1', app_metadata: { must_change_password: false }, last_sign_in_at: '2026-11-01T12:00:00Z' });
}
const TUE2PM = Date.parse('2026-12-01T20:00:00Z');   /* Tue 2:00 PM Central */
const TUE7PM = Date.parse('2026-12-02T01:00:00Z');   /* Tue 7:00 PM Central */
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const tx = async (who, body) => { const r = await TX.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + who, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: { nprefs: '1', welcome: '1' }, body: JSON.stringify(body) }); return Object.assign({ __status: r.statusCode }, JSON.parse(r.body)); };
const hp = async (m, q, body, bearer, ip) => { const r = await HPF.handler({ httpMethod: m, headers: Object.assign({ 'x-nf-client-connection-ip': ip || '10.0.0.1' }, bearer ? { authorization: 'Bearer ' + bearer } : {}), queryStringParameters: q || {}, body: body ? JSON.stringify(body) : '' }); return Object.assign({ __status: r.statusCode }, JSON.parse(r.body)); };
const tokOf = text => (String(text).match(/#t=([A-Za-z0-9_.-]+?)\.?(\s|$)/) || [])[1] || '';
const rec = id => (getKv('users') || []).find(x => x.id === id) || {};

console.log('N1. the welcome text carries the link — preview, send, one person');
world(); T = TUE2PM;
let pv = await tx(EM.off, { email: EM.hire, preview: true });
const LINE = /^GrayCo: Welcome to GrayCo texts, Demo! You'll get your lead and job alerts here\. Finish your profile \(2 min\): https:\/\/crm\.grayco-cs\.com\/hire-profile\.html#t=[A-Za-z0-9_.-]+\. Reply STOP to turn them off\.$/;
ok(pv.ok && pv.preview && LINE.test(pv.text) && !pv.quiet && pv.to === '(901) 555-3004' && !SMS.length, 'the office previews: the exact text with "Finish your profile (2 min): <link>", nothing sent', pv);
const sent1 = await tx(EM.off, { email: EM.hire });
ok(sent1.ok && !sent1.held && toPh(PH.hire).length === 1 && toPh(PH.hire)[0].Body === pv.text && SMS.length === 1, 'Send now: ONE text to the new hire, word for word the preview (same link)', { sent1, SMS });
ok(toPh(PH.hire)[0].From === '+19015550099', 'through the existing welcome path (the staff-alerts number)', toPh(PH.hire)[0].From);
const tok1 = tokOf(pv.text);
ok(!!tok1 && rec('u-hire').wpSentAt && (rec('u-hire')._pfAt || {}).wpSentAt, 'the record says ⏳ waiting (wpSentAt, stamped)', rec('u-hire'));
const p1 = HP.parse(tok1);
ok(p1 && p1.id === 'u-hire' && Math.abs(p1.exp - (T + 7 * 86400e3)) < 5000, 'the link is signed for ONE person (their id) and runs out in 7 days', p1);
const forged = HP.sign('u-own', p1.exp, p1.n);
ok((await hp('GET', { t: forged })).code === 'replaced' && (await hp('GET', { t: tok1.slice(0, -2) + (tok1.endsWith('AA') ? 'BB' : 'AA') })).code === 'bad', 'the same nonce on another person, or a changed signature → refused', null);
const op = await hp('GET', { t: tok1 });
ok(op.ok && op.first === 'Demo' && op.mode === 'set' && !op.es && !('email' in op) && !('phone' in op), 'the page opens: first name, "make a password" — no e-mail or other account details', op);
AUTO_ON.welcome_profile = false; AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const offTxt = (await tx(EM.own, { email: EM.pm, preview: true })).text;
ok(offTxt === "GrayCo: Welcome to GrayCo texts, Demo! You'll get your lead and job alerts here. Reply STOP to turn them off.", 'switch 👋 New-hire welcome link OFF (the default): the welcome text is exactly as before', offTxt);
ok(AUTO.defaults().welcome_profile === true, 'the switch is ON by default (owner 12/10: send it now)', AUTO.defaults().welcome_profile);
AUTO_ON.welcome_profile = true; AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });

console.log('N2. Resend kills the old link; expiry; single use');
SMS.length = 0;
const pv2 = await tx(EM.own, { email: EM.hire, preview: true }), tok2 = tokOf(pv2.text);
ok(tok2 && tok2 !== tok1 && (await hp('GET', { t: tok1 })).ok, '↻ Resend preview: a NEW link; the old one still works until it is sent', null);
await tx(EM.own, { email: EM.hire });
const old = await hp('GET', { t: tok1 });
ok(!old.ok && old.code === 'replaced' && old.error === 'Ask the office for a new link.' && !old.first, 'after Resend the OLD link is dead: "Ask the office for a new link." — no name', old);
ok((await hp('GET', { t: tok2 })).ok, '…the new one works', null);
T = TUE2PM + 7 * 86400e3 + 60e3;
const ex = await hp('GET', { t: tok2 });
ok(!ex.ok && ex.code === 'expired' && ex.error === 'Ask the office for a new link.', 'after 7 days the link has run out', ex);
const exC = await hp('POST', {}, { action: 'claim', t: tok2, password: 'a-long-password-1' });
ok(!exC.ok && !AUTH.get(EM.hire).pw.startsWith('a-long'), '…and an expired link sets no password', exC);
T = TUE2PM + 3600e3;

console.log('N3. password → signed in, the right role, never admin');
const short = await hp('POST', {}, { action: 'claim', t: tok2, password: 'short' });
ok(!short.ok && short.code === 'short' && AUTH.get(EM.hire).pw === 'TEMP-from-team-access', 'a password under 10 characters is refused (the CRM rule)', short);
const cl = await hp('POST', {}, { action: 'claim', t: tok2, password: 'Brick-and-mortar-42' });
ok(cl.ok && cl.session && /^utok-u-pm-/.test(cl.session.access_token) && cl.session.user.email === EM.hire && AUTH.get(EM.hire).pw === 'Brick-and-mortar-42' && AUTH.get(EM.hire).app_metadata.must_change_password === false, 'their password is set on THEIR sign-in and they are signed in (a session for them)', cl);
ok(STAFF.get(EM.hire).role === 'staff' && STAFF.size === 7, 'the role stays the one an admin gave (staff) — nothing added or raised', [...STAFF.values()]);
const used = await hp('POST', {}, { action: 'claim', t: tok2, password: 'Another-password-99' });
ok(!used.ok && used.code === 'used' && AUTH.get(EM.hire).pw === 'Brick-and-mortar-42' && (await hp('GET', { t: tok2 })).code === 'used', 'the link works ONCE: used → refused, nothing changed', used);
/* an admin's record can never be claimed by a link */
let pvB = await tx(EM.own, { email: EM.boss, preview: true }); await tx(EM.own, { email: EM.boss });
const boss = await hp('POST', {}, { action: 'claim', t: tokOf(pvB.text), password: 'Owner-takeover-123' });
ok(!boss.ok && boss.code === 'owner' && !AUTH.has(EM.boss) && STAFF.get(EM.boss).role === 'admin', 'an admin (gc_staff role admin) is never signed in or changed by a link', boss);
/* a field hire with no company e-mail and no gc_staff row: the office's link cannot make a sign-in; an admin's can — as staff */
let pvF = await tx(EM.off, { id: 'u-field', preview: true }); await tx(EM.off, { id: 'u-field' });
const offF = await hp('POST', {}, { action: 'claim', t: tokOf(pvF.text), password: 'Field-hand-2026' });
ok(!offF.ok && offF.code === 'noaccess' && !STAFF.has(EM.field) && !AUTH.has(EM.field), 'no Team access yet + the office sent it → refused (an admin adds them first) — no escalation through the office', offF);
pvF = await tx(EM.own, { id: 'u-field', preview: true }); await tx(EM.own, { id: 'u-field' });
const admF = await hp('POST', {}, { action: 'claim', t: tokOf(pvF.text), password: 'Field-hand-2026' });
ok(admF.ok && STAFF.get(EM.field) && STAFF.get(EM.field).role === 'staff' && STAFF.get(EM.field).active === true && AUTH.get(EM.field).pw === 'Field-hand-2026', 'an admin sent it → their sign-in is made as STAFF (never admin)', [admF.ok, STAFF.get(EM.field)]);
ok(admF.es === true, 'a person flagged Speaks Spanish: the page gets es (the EN / ES button)', admF.es);
/* someone who already chose a password: the link asks for it (it never signs anyone in by itself) */
let pvH = await tx(EM.own, { email: EM.had, preview: true }); await tx(EM.own, { email: EM.had }); const tH = tokOf(pvH.text);
ok((await hp('GET', { t: tH })).mode === 'signin', 'already has their own password → the page asks for it (the safer option)', null);
const wrong = await hp('POST', {}, { action: 'claim', t: tH, password: 'not-their-password' });
ok(!wrong.ok && wrong.code === 'wrongpw' && AUTH.get(EM.had).pw === 'their-own-password-1' && (await hp('GET', { t: tH })).ok, 'a wrong password: refused, their password untouched, the link not used up', wrong);
const right = await hp('POST', {}, { action: 'claim', t: tH, password: 'their-own-password-1' });
ok(right.ok && right.mode === 'signin' && AUTH.get(EM.had).pw === 'their-own-password-1', 'their own password → signed in (nothing changed)', right.mode);
/* rate limit */
const tries = []; for (let i = 0; i < 22; i++) tries.push((await hp('POST', {}, { action: 'claim', t: 'AAAA.' + 'B'.repeat(22), password: 'x' }, null, '10.9.9.9')).__status);
ok(tries.slice(0, 20).every(x => x === 403) && tries.slice(20).every(x => x === 429), 'tries are rate limited per internet address (20 an hour)', tries);
pvH = await tx(EM.own, { email: EM.had, preview: true }); await tx(EM.own, { email: EM.had }); const tH2 = tokOf(pvH.text); const per = [];
for (let i = 0; i < 9; i++) per.push((await hp('POST', {}, { action: 'claim', t: tH2, password: 'guess-' + i }, null, '10.1.1.' + i)).__status);
ok(per.slice(0, 8).every(x => x === 400) && per[8] === 429, '…and per link (8 an hour), whatever the address', per);

console.log('N4. the profile — saved as them, the right fields, stamped; never payroll');
const bear = cl.session.access_token;
const me0 = await hp('GET', { me: '1' }, null, bear);
ok(me0.ok && me0.fields.phone === '(901) 555-3004' && me0.fields.shirtSize === 'L', 'the page prefills their cell (and what is on file)', me0);
T += 60e3; const at0 = new Date(T).toISOString();
const sv = await hp('POST', {}, { action: 'save', fields: { aka: 'Dee', phone: '901-555-3004', personalEmail: 'dee.home@example.com', address: '12 Sample St', city: 'Memphis', state: 'TN', zip: '38103',
  emergName: 'Sample Contact', emergPhone: '9015559999', emergRelation: 'Sister', shirtSize: 'XL', bootSize: '11', vehicle: '2018 Ford F-150', vehiclePlate: 'ABC123', hasDL: 'yes', licExp: '2029-05-01',
  certs: 'OSHA 10, OSHA 30', languages: 'English, Spanish', ppeNeeds: 'T-shirts, Hard hat',
  ssn: '123-45-6789', ssn4: '6789', bankName: 'Sample Bank', routing: '111000025', acctLast4: '1234', w4: { filing: 'single' }, taxId: '12', directDeposit: true, driversLic: 'D1234567', salary: 99, role: 'Admin' },
  cards: [{ name: 'osha.jpg', data: 'data:image/jpeg;base64,/9j/AAAA' }] }, bear);
const R = rec('u-hire'); if (!sv.ok) console.log('save:', JSON.stringify(sv));
ok(sv.ok && R.aka === 'Dee' && R.shirtSize === 'XL' && R.bootSize === '11' && R.vehicle === '2018 Ford F-150' && R.vehiclePlate === 'ABC123' && R.personalEmail === 'dee.home@example.com' && R.certs === 'OSHA 10, OSHA 30' && R.languages === 'English, Spanish' && R.ppeNeeds === 'T-shirts, Hard hat' && R.hasDL === 'yes' && R.certCards === 1, 'saved into THEIR people record, field by field', R);
ok(R.address === '12 Sample St' && R.emergName === 'Sample Contact' && R.emergPhone === '(901) 555-9999' && R.licExp === '2029-05-01', 'home address, emergency contact, license expiry sent with the record for the database guard to file into users_private', R);
const pf = R._pfAt || {};
ok(['aka', 'shirtSize', 'bootSize', 'vehicle', 'vehiclePlate', 'personalEmail', 'certs', 'languages', 'ppeNeeds', 'hasDL', 'address', 'emergName', 'licExp', 'wpDoneAt', 'speaksEs', 'certCards'].every(f => pf[f] === at0) && R.updatedAt === at0 && R.wpDoneAt === at0, 'every changed field carries its own typed stamp (PEOPLEKEEP), + wpDoneAt', pf);
ok(!pf.phone && R.phone === '9015553004', 'an unchanged field (the cell) keeps its value and gets no new stamp', [pf.phone, R.phone]);
ok(['ssn', 'ssn4', 'bankName', 'routing', 'acctLast4', 'w4', 'taxId', 'directDeposit', 'driversLic', 'salary'].every(f => !(f in R)) && R.role === 'Crew Lead' && sv.refused.indexOf('ssn') > -1 && sv.refused.indexOf('role') > -1, 'NO payroll fields (SSN, bank, tax, W-4, license number, pay) and no role — dropped and listed', [sv.refused, R.role]);
ok(R.speaksEs === 'yes', 'Languages with Spanish → Speaks Spanish = yes', R.speaksEs);
ok((getKv('gc_hireprof_cards') || {})['u-hire'].length === 1 && !JSON.stringify(R).includes('base64,/9j/AAAA'), 'cert card pictures → the service-only store, not the people list', null);
const leak = await hp('POST', {}, { action: 'save', fields: { aka: 'x' } }, null);
ok(leak.__status === 401 && rec('u-hire').aka === 'Dee', 'the profile saves only for the signed-in person (no token → refused)', leak);
const bad = await hp('POST', {}, { action: 'save', fields: { emergPhone: '123' } }, bear);
ok(!bad.ok && bad.fields.indexOf('emergPhone') > -1, 'a bad phone is refused with the field named', bad);

console.log('N5. quiet hours, no cell, role gate');
world(); T = TUE7PM; SMS.length = 0;
const q1 = await tx(EM.own, { email: EM.hire, preview: true });
ok(q1.ok && q1.quiet === true && q1.until === '7 AM', '7 PM: the preview says quiet hours (the button offers "Send at 7 AM")', q1);
const q2 = await tx(EM.own, { email: EM.hire });
ok(q2.ok && q2.held && !SMS.length, '…Send at 7 AM: held, NOT texted at 7 PM', q2);
SQ._reset(); T = Date.parse('2026-12-02T13:05:00Z');   /* Wed 7:05 AM Central */
await SA.flushHeld();
ok(toPh(PH.hire).length === 1 && toPh(PH.hire)[0].Body === q1.text && SMS.length === 1, '7:05 AM: the same ONE text goes (with its link)', SMS);
ok((await hp('GET', { t: tokOf(q1.text) })).ok, 'the held text\'s link is the live one', null);
const nc = await tx(EM.own, { email: EM.nocell, preview: true });
ok(!nc.ok && nc.noCell && /no cell number/.test(nc.why), 'no cell on file → "no cell number" (the button is disabled: add a cell first)', nc);
const pmTry = await tx(EM.pm, { email: EM.hire, preview: true });
const pmSend = await tx(EM.pm, { email: EM.hire });
ok(pmTry.__status === 403 && pmSend.__status === 403, 'role gate: a PM can neither preview nor send (admins and the office only)', [pmTry, pmSend]);
const offOk = await tx(EM.off, { email: EM.hire, preview: true });
ok(offOk.ok, '…the office can', offOk.ok);
ok(SMS.every(x => String(x.To).replace(/\D/g, '').endsWith(PH.hire)), 'only the new hire was ever texted in this test', SMS.map(x => x.To));

console.log('N6. not done in 3 days → ONE Office To-Do (in the CRM, no text)');
world(); T = TUE2PM; SMS.length = 0;
await tx(EM.own, { email: EM.hire, preview: true }); await tx(EM.own, { email: EM.hire }); SMS.length = 0;
T += 2 * 86400e3; await HP.remindSweep();
ok(!(getKv('gc_office_tasks') || []).length, 'day 2: nothing yet', getKv('gc_office_tasks'));
T += 86400e3 + 60e3; await HP.remindSweep(); await HP.remindSweep();
const td = (getKv('gc_office_tasks') || []).filter(x => x.id === 'HIREPROF_u-hire');
ok(td.length === 1 && /has not finished their GrayCo profile/.test(td[0].label) && !SMS.length, 'day 3: ONE Office To-Do, no text; a second run adds nothing', [td, SMS.length]);
ok((await HP.remindSweep()).reminded === 0, '…at most one reminder', null);

/* ═══ B. browser ═══ */
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const HPATH = process.env.GC_HARNESS || [SP + '/wN/harness_PS.mjs', SP + '/wN/harness_N.mjs'].find(p => fs.existsSync(p)) || '';
const T0 = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
console.log('B0. index.html');
const blk = (T0.split('<script id="gc-patch-welcomeprofile">')[1] || '').split('</script>')[0];
ok(T0.split('<script id="gc-patch-welcomeprofile">').length === 2 && blk && !/setTimeout|setInterval|alert\(|confirm\(/.test(blk), 'the block is in index.html once; no timers, no alert / confirm', null);
ok(!/#0f1d2f|#0F1D2F|navy/i.test(blk), 'no navy in the staff UI block', null);
ok(T0.includes('<link rel="manifest" href="/crm.webmanifest">') && fs.existsSync(path.join(WT, 'crm-icon-192.png')) && fs.existsSync(path.join(WT, 'crm-icon-512.png')), 'the CRM has a real manifest with icons', null);
const MF = JSON.parse(fs.readFileSync(path.join(WT, 'crm.webmanifest'), 'utf8'));
ok(MF.start_url === '/' && MF.display === 'standalone' && MF.icons.some(i => i.sizes === '192x192') && MF.icons.some(i => i.sizes === '512x512'), 'manifest: start_url /, standalone, 192 + 512 icons', MF);
const PG = fs.readFileSync(path.join(WT, 'hire-profile.html'), 'utf8');
ok(PG.includes('href="/crm.webmanifest"') && /Payroll papers come separately from the office\./.test(PG) && !/(id|name)="(ssn\w*|bank\w*|routing\w*|acct\w*|w4|tax\w*|driversLic|dob)"/i.test(PG), 'the page links the manifest, says "Payroll papers come separately from the office." and asks no payroll fields', null);
const PK = (T0.split('<script id="gc-patch-peoplekeep">')[1] || '').split('</script>')[0];
ok(/'speaksEs', 'personalEmail', 'bootSize', 'languages', 'ppeNeeds', 'hasDL', 'certCards', 'wpSentAt', 'wpDoneAt'\]/.test(PK), 'PEOPLEKEEP keeps the new fields field by field', null);
ok(T0.includes('l:"Speaks Spanish"') && T0.includes('speaksEs:K.speaksEs||""'), '✏️ EDIT / Create Employee: Speaks Spanish', null);

if (!HPATH) { console.log('B skipped — no harness'); console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
const H = await import(pathToFileURL(HPATH).href);
const SHOTS = process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const shot = async (pg, name, o) => { if (!SHOTS) return; try { await pg.screenshot(Object.assign({ path: path.join(SHOTS, name) }, o || {})); console.log('  📸 ' + path.join(SHOTS, name)); } catch (e) { console.log('  (screenshot ' + name + ': ' + e.message + ')'); } };
const ADM = Object.keys(H.ACCOUNTS).filter(e => H.ACCOUNTS[e].role === 'admin');
const HIRE = 'pm@grayco-cs.com', OFFICE = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'office');
const NOHELP = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
/* the CRM's people list in the harness cloud = the node world's (made-up) records + the harness's sign-in people */
world(); T = TUE2PM;
setKv('users', USERS().map(u => u.id === 'u-hire' ? Object.assign({}, u, { email: HIRE }) : u).concat(ADM.map((e, i) => ({ id: 'u-a' + i, name: H.ACCOUNTS[e].name, email: e, role: 'Admin', payType: 'owner', active: true, phone: '901555300' + (8 + i) }))));
STAFF.set(HIRE, { email: HIRE, role: 'staff', active: true }); ADM.forEach(e => STAFF.set(e, { email: e, role: 'admin', active: true }));
WHO[ADM[0]] = { ok: true, email: ADM[0], name: 'Owner', role: 'admin', admin: true, office: false };
if (OFFICE) WHO[OFFICE] = { ok: true, email: OFFICE, role: 'staff', admin: false, office: true };
H.resetCloud(); H.cset('users', getKv('users')); H.cset('projects', []); H.cset('leads', []);
let SIGNED = ADM[0];
H.onFn('texts', async ({ body, query, method }) => { const r = await TX.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + SIGNED, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: query, body: JSON.stringify(body || {}) }); return { status: r.statusCode, body: r.body }; });
const access = r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ sec2: true, admin: true, payroll: true, office: false }) });
console.log('B1. ⚙ Admin → 👤 Employees: 📱 Send welcome text, preview, chip');
const A = await H.computer('A', { build: WT, init: [NOHELP] });
await A.ctx.route('**/rest/v1/rpc/gc_my_access', access);
ok(await H.signIn(A, ADM[0], 25000), 'an Owner signed in');
await H.waitFor(A, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 8 && window._gcWelcomeUI), null, 90000);
await H.sleep(2500);
const openEmp = () => A.ev(async () => {
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const btn = re => [...document.querySelectorAll('button')].filter(vis).find(b => new RegExp(re).test((b.innerText || '').trim()));
  window._setView('admin'); await new Promise(z => setTimeout(z, 2500));
  for (let i = 0; i < 8 && !document.querySelector('[data-gcwp-row="u-hire"]'); i++) { const b = btn('Back to Employees') || btn('Employees'); if (b) b.click(); await new Promise(z => setTimeout(z, 1000)); }
  return !!document.querySelector('[data-gcwp-row="u-hire"]');
});
ok(await openEmp(), 'the Employees list shows the row controls', null);
const rowState = () => A.ev(() => { const g = id => document.querySelector('[data-gcwp-row="' + id + '"]'); const tr = id => g(id) && g(id).closest('tr');
  return { hire: g('u-hire') && g('u-hire').innerText, nocell: g('u-nocell') && g('u-nocell').innerText, nocellDis: !!(g('u-nocell') && g('u-nocell').querySelector('button[disabled]')), owner: !!document.querySelector('[data-gcwp-row="u-own"]'), chip: tr('u-hire') && (tr('u-hire').querySelector('[data-gcwp-chip]') || {}).innerText }; });
let rs = await rowState();
ok(/📱 Send welcome text/.test(rs.hire || '') && rs.nocellDis && /add a cell first/.test(rs.nocell || '') && !rs.owner, 'the button on the new hire\'s row; "add a cell first" (disabled) with no cell; none on an Owner', rs);
await A.ev(() => document.querySelector('[data-gcwp-row="u-hire"] [data-gcwp-send]').click());
const pvT = await H.waitFor(A, () => { const b = document.querySelector('[data-gcwp-panel] [data-gcwp-text]'); return b && b.innerText; }, null, 15000);
ok(/Finish your profile \(2 min\): https:\/\/crm\.grayco-cs\.com\/hire-profile\.html#t=/.test(pvT || '') && !SMS.length, 'the inline preview shows the exact text with the link; nothing sent yet', pvT);
await A.ev(() => { const p = document.querySelector('[data-gcwp-panel]'); p && p.scrollIntoView({ block: 'center' }); });
await shot(A.page(), 'f_send_button_preview.png');
await A.ev(() => document.querySelector('[data-gcwp-go]').click());
await H.waitFor(A, () => /Sent to/.test((document.querySelector('[data-gcwp-panel]') || {}).innerText || ''), null, 15000);
ok(toPh(PH.hire).length === 1 && toPh(PH.hire)[0].Body === pvT, '"Send now": one text, the previewed words', SMS.map(x => x.Body));
rs = await rowState();
ok(/↻ Resend/.test(rs.hire || '') && /Waiting on profile/.test(rs.chip || ''), 'then the button reads "↻ Resend" and the row "⏳ Waiting on profile"', rs);
await shot(A.page(), 'f2_sent.png');
/* the chip ✅ after the profile is done (the people list catches up) */
await A.ev(() => window._setUsers(p => p.map(u => u.id === 'u-hire' ? Object.assign({}, u, { wpDoneAt: new Date().toISOString(), wpSentAt: u.wpSentAt || new Date().toISOString() }) : u)));
await H.sleep(800);
rs = await rowState();
ok(/Profile done/.test(rs.chip || ''), 'a finished profile → "✅ Profile done" on the row', rs);
await A.ev(() => { const r = document.querySelector('[data-gcwp-row="u-hire"]'); r && r.closest('tr').scrollIntoView({ block: 'center' }); });
await shot(A.page(), 'e_team_row_chip.png');
const gate = await A.ev(() => { const fake = { jsx: (t, p) => ({ t, p }), jsxs: (t, p) => ({ t, p }) }; window.__GC_SEC2 && 0; const was = window.__GC_AUTH__.isAdmin; window.__GC_AUTH__.isAdmin = () => false; const was2 = window._gcIsOfficeFull; window._gcIsOfficeFull = () => false;
  const r = window._gcCoUserChips({ id: 'u-hire', name: 'x', active: true }, fake); window.__GC_AUTH__.isAdmin = was; window._gcIsOfficeFull = was2; return JSON.stringify(r || null); });
ok(!/gcwp/.test(gate), 'role gate on the page: neither admin nor office → no button, no chip', gate);
ok(!A.dialogs.length && !A.errs.filter(e => !/ResizeObserver/.test(e)).length, 'no dialogs, no page errors', { d: A.dialogs, e: A.errs.slice(0, 5) });
await A.close();

/* the SMS as the phone shows it */
console.log('B2. the new hire\'s phone');
const route = async ctx => ctx.route('**/.netlify/functions/hire-profile**', async r => { const rq = r.request(), u = new URL(rq.url()); const out = await HPF.handler({ httpMethod: rq.method(), headers: rq.headers(), queryStringParameters: Object.fromEntries(u.searchParams.entries()), body: rq.postData() || '' });
  return r.fulfill({ status: out.statusCode, contentType: 'application/json', body: out.body }); });
const P = await H.computer('P', { build: WT, mobile: true, init: [NOHELP] });
await P.page().setContent('<html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;font:15px -apple-system,system-ui,sans-serif;background:#fff}.bar{text-align:center;padding:14px;border-bottom:1px solid #e5e7eb;font-weight:600}.bar small{display:block;color:#6b7280;font-weight:400;font-size:12px}.b{margin:16px 12px;max-width:80%;background:#e5e5ea;color:#111;border-radius:18px 18px 18px 4px;padding:10px 14px;line-height:1.35;word-break:break-word}.b a{color:#0a66d8}.t{color:#6b7280;font-size:11px;text-align:center;margin-top:16px}</style></head><body><div class="bar">GrayCo<small>Text Message</small></div><div class="t">Today 2:00 PM</div><div class="b">'
  + pvT.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/(https:\/\/\S+?)(\.?)( |$)/, '<a href="#">$1</a>$2$3') + '</div></body></html>');
await shot(P.page(), 'a_welcome_text_sms.png');
await route(P.ctx);
const tokB = tokOf(toPh(PH.hire)[0].Body);
await P.page().goto('http://app.local/hire-profile.html#t=' + tokB, { waitUntil: 'domcontentloaded' });
await H.waitFor(P, () => !document.getElementById('pwStep').hidden, null, 15000);
const pw0 = await P.ev(() => ({ head: document.getElementById('pwHead').innerText, lang: !!document.getElementById('langBtn'), html: document.documentElement.lang, eye: !!document.getElementById('eye') }));
ok(pw0.head === 'Welcome, Demo!' && !pw0.lang && pw0.html === 'en' && pw0.eye, 'the link opens "Welcome, <first name>" + make a password (show / hide); not Spanish-flagged → NO EN / ES button', pw0);
await P.page().fill('#pw', 'Brick-and-mortar-42');
await P.ev(() => document.getElementById('eye').click());
await shot(P.page(), 'g_password_step.png');
await P.ev(() => document.getElementById('pwStep').requestSubmit());
await H.waitFor(P, () => !document.getElementById('f').hidden, null, 15000);
const ses = await P.ev(() => { try { return JSON.parse(localStorage.getItem('gc_auth_v1')); } catch (e) { return null; } });
ok(ses && ses.email === HIRE && /^utok-u-pm-/.test(ses.access_token) && !(await P.ev(() => location.hash.includes('t='))), 'signed in on this phone as them (the token left the address bar)', ses && ses.email);
ok(await P.ev(() => document.getElementById('phone').value === '(901) 555-3004'), 'the profile opens with their cell filled in', null);
await shot(P.page(), 'b_profile_top.png');
await P.ev(() => { document.getElementById('aka').value = 'Dee'; document.getElementById('shirtSize').value = 'XL'; document.getElementById('emergName').value = 'Sample Contact'; document.getElementById('emergPhone').value = '9015559999';
  document.querySelector('input[name="cert"][value="osha10"]').checked = true; document.querySelector('input[name="hasDL"][value="yes"]').click(); document.getElementById('licExp').value = '2029-05-01'; document.querySelector('input[name="ppe"][value="tshirt"]').checked = true; document.getElementById('saveBtn').scrollIntoView({ block: 'end' }); });
await shot(P.page(), 'c_profile_bottom_save.png');
await P.ev(() => document.getElementById('f').requestSubmit());
await H.waitFor(P, () => !document.getElementById('app').hidden, null, 15000);
const R2 = rec('u-hire');
ok(R2.aka === 'Dee' && R2.shirtSize === 'XL' && R2.emergName === 'Sample Contact' && R2.certs === 'OSHA 10' && R2.wpDoneAt && (R2._pfAt || {}).aka, 'Save → their record, stamped', R2);
const andr = await P.ev(() => ({ dev: document.body.getAttribute('data-device'), and: !document.getElementById('appAnd').hidden, ios: !document.getElementById('appIos').hidden, url: location.pathname }));
ok(andr.dev === 'android' || andr.dev === 'ios' || andr.dev === 'other', 'the install step shows for this device', andr);
await P.close();
/* iPhone and Android */
for (const [name, ua, file] of [['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', 'h_install_iphone.png'],
  ['Android', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36', 'i_install_android.png']]) {
  const Q = await H.computer(name, { build: WT, mobile: true, init: [NOHELP, '(' + (ua => { Object.defineProperty(navigator, 'userAgent', { get: () => ua }); }).toString() + ')(' + JSON.stringify(ua) + ')'] });
  await route(Q.ctx);
  await Q.ev(s0 => localStorage.setItem('gc_auth_v1', JSON.stringify(s0)), ses);
  await Q.page().goto('http://app.local/hire-profile.html', { waitUntil: 'domcontentloaded' });
  await H.waitFor(Q, () => !document.getElementById('f').hidden, null, 15000);
  await Q.ev(() => document.getElementById('f').requestSubmit());
  await H.waitFor(Q, () => !document.getElementById('app').hidden, null, 15000);
  if (name === 'Android') await Q.ev(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => {}; e.userChoice = Promise.resolve({ outcome: 'dismissed' }); window.dispatchEvent(e); });
  const st = await Q.ev(() => ({ dev: document.body.getAttribute('data-device'), ios: !document.getElementById('appIos').hidden, and: !document.getElementById('appAnd').hidden, inst: !document.getElementById('installBtn').hidden, text: document.getElementById('app').innerText, path: location.pathname }));
  if (name === 'iPhone') ok(st.dev === 'ios' && st.ios && !st.and && /Share/.test(st.text) && /Add to Home Screen/.test(st.text) && st.path === '/', 'iPhone: Share ⬆ → Add to Home Screen → Add (the icon opens the CRM home)', st);
  else ok(st.dev === 'android' && st.and && !st.ios && st.inst && /Install app/.test(st.text), 'Android: the "Install app" button (beforeinstallprompt), the ⋮ steps otherwise', st);
  await shot(Q.page(), file);
  if (name === 'Android') { await Q.ev(() => document.getElementById('doneBtn').click()); await H.sleep(1500); ok(await Q.ev(() => location.pathname === '/'), '"Done" lands on the CRM home', null); }
  await Q.close();
}
/* Spanish: a flagged person starts in English with the button; the choice is remembered */
const S2 = await H.computer('ES', { build: WT, mobile: true, init: [NOHELP] }); await route(S2.ctx);
setKv('users', (getKv('users') || []).map(u => u.id === 'u-hire' ? Object.assign({}, u, { speaksEs: 'yes' }) : u));
let pvE = await tx(ADM[0], { email: HIRE, preview: true }); await tx(ADM[0], { email: HIRE });
await S2.page().goto('http://app.local/hire-profile.html#t=' + tokOf(pvE.text), { waitUntil: 'domcontentloaded' });
await H.waitFor(S2, () => !document.getElementById('pwStep').hidden, null, 15000);
const e0 = await S2.ev(() => ({ btn: !!document.getElementById('langBtn'), lang: document.documentElement.lang, head: document.getElementById('pwHead').innerText }));
ok(e0.btn && e0.lang === 'en' && e0.head === 'Welcome, Dee!', 'flagged Speaks Spanish: starts in ENGLISH, with the EN / ES button', e0);
await S2.ev(() => document.getElementById('langBtn').click());
const e1 = await S2.ev(() => ({ lang: document.documentElement.lang, head: document.getElementById('pwHead').innerText, kept: localStorage.getItem('gc_lang_hire') }));
ok(e1.lang === 'es' && e1.head === '¡Bienvenido, Dee!' && e1.kept === 'es', 'tap → Español, remembered', e1);
ok(await S2.ev(() => document.getElementById('pwLab').innerText === 'Su contraseña de GrayCo'), 'they have their password now → the link asks for it (in Spanish)', null);
await S2.page().fill('#pw', 'Brick-and-mortar-42'); await S2.ev(() => document.getElementById('pwStep').requestSubmit());
await H.waitFor(S2, () => !document.getElementById('f').hidden, null, 15000);
ok(await S2.ev(() => !document.getElementById('f').hidden && document.documentElement.lang === 'es' && /Payroll|nómina/.test(document.getElementById('payLine').innerText) && document.querySelector('[data-t="sAbout"]').innerText === 'Sobre usted'), 'the profile in Spanish (the choice kept), "Los papeles de nómina llegan aparte, de la oficina."', null);
await shot(S2.page(), 'd_profile_spanish.png');
ok(!S2.dialogs.length, 'no dialogs on the new hire\'s page', S2.dialogs);
await S2.close();
const U = await H.computer('USED', { build: WT, mobile: true, init: [NOHELP] }); await route(U.ctx);
await U.page().goto('http://app.local/hire-profile.html#t=' + tokB, { waitUntil: 'domcontentloaded' });
const usedTxt = await H.waitFor(U, () => !document.getElementById('err').hidden && document.getElementById('errMsg').innerText, null, 15000);
ok(usedTxt === 'Ask the office for a new link.', 'a used link on another phone: "Ask the office for a new link." — nothing else', usedTxt);
await shot(U.page(), 'j_used_link.png');
await U.close();
console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
