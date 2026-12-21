// test_COMPANYNOTICE.mjs — patch COMPNOTICE (offline): the owner texts "company notice: …" to the GrayCo number → asked to confirm →
// YES → every ACTIVE employee gets one text + a 📣 Notices card; inactive staff, subs and customers get nothing.
// The real request (owner 12/21): "if I text 'company notice:' then that will auto send to everyone so the company can know".
// Made-up names / numbers only. Mocks: Supabase REST (in-memory gc_kv), Twilio. No real text is ever sent.
// Usage: node tools/tests/test_COMPANYNOTICE.mjs [repoDir | functionsDir]
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
let SRC = path.resolve(process.argv[2] || path.join(HERE, '../..'));
if (fs.existsSync(path.join(SRC, 'netlify/functions/missed-call.js'))) SRC = path.join(SRC, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', OWNER_EMAILS: 'owner@grayco-cs.com', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550009', CRM_URL: 'https://crm.grayco-cs.com', TEXTIN_INLINE: '1' });
['ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'CUST_QUIET_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }
const KV = new Map(), SMS = [];
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => Buffer.from('img') });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { let v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname.startsWith('/storage/v1/object/sign/')) return J(200, { signedURL: '/object/sign/crm-files/x.jpg?token=t' });
    if (u.pathname.startsWith('/storage/v1/object/')) return J(200, {});
    if (u.pathname === '/rest/v1/gc_staff') return J(200, [{ email: 'gone2@grayco-cs.com', role: 'pm', active: false }]);
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at || new Date().toISOString() }); return J(200, [{ key }]); }
      if (m === 'POST') { if (KV.has(body.key) && /ignore-duplicates/.test(JSON.stringify(init.headers || {}))) return J(201, null); KV.set(body.key, { value: body.value, updated_at: body.updated_at || new Date().toISOString() }); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { if (m === 'GET') return J(200, {}); SMS.push(Object.fromEntries(new URLSearchParams(init.body))); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') return J(200, { id: 'm' });
  return J(404, {});
};
const MC = require(path.join(SRC, 'missed-call.js'));
let CN = null; try { CN = require(path.join(SRC, '_lib/compnotice.js')); } catch (e) { CN = null; }
let NOW = Date.parse('2026-12-21T16:00:00Z');   /* Mon 12/21 10:00 AM Central */
if (CN) { CN._D.now = () => NOW; CN._D.gapMs = 0; }
const ADMIN = '9015550111', OFFICE = '9015550122', SUPER = '9015550144', PM = '9015550155', CREW = '9015550166', GONE = '9015550177', GONE2 = '9015550188', SUBPH = '9015550133', CUST = '9015550100', STOPPED = '9015550199';
const to = ph => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(ph));
const last = ph => to(ph).slice(-1)[0];
const notices = ph => to(ph).filter(x => /^GrayCo notice: /.test(x.Body));
const cards = () => { const v = getKv('gc_appr_cards'); return (Array.isArray(v) ? v : (v && (v.list || v.v)) || []).filter(c => c && c.kind === 'notices'); };
function world(){
  KV.clear(); SMS.length = 0;
  setKv('users', [
    { id: 'u1', name: 'Owen Admin', email: 'owner@grayco-cs.com', role: 'Admin', active: true, phone: '(901) 555-0111' },
    { id: 'u2', name: 'Olive Office', email: 'office@grayco-cs.com', role: 'Office Manager', active: true, phone: '901-555-0122' },
    { id: 'u3', name: 'Sam Super', email: 'super@grayco-cs.com', role: 'Superintendent', active: true, phone: '901-555-0144' },
    { id: 'u4', name: 'Pat Pm', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true, cell: '901.555.0155' },
    { id: 'u5', name: 'Cal Crew', email: 'crew@grayco-cs.com', role: 'Crew', active: true, phone: '9015550166' },
    { id: 'u6', name: 'Gus Gone', email: 'gone@grayco-cs.com', role: 'Crew', active: false, phone: '9015550177' },
    { id: 'u7', name: 'Ivy Inactive', email: 'gone2@grayco-cs.com', role: 'Project Manager', active: true, phone: '9015550188' },
    { id: 'u8', name: 'Ned Nocell', email: 'nocell@grayco-cs.com', role: 'Estimator', active: true },
    { id: 'u9', name: 'Stu Stopped', email: 'stopped@grayco-cs.com', role: 'Crew', active: true, phone: '9015550199' },
    { id: 'u10', name: 'Rex Roofing', email: 'rex@roofco.test', role: 'Sub', active: true, phone: '9015550133', isSub: true },
    { id: 'u11', name: 'Ann Customer', email: 'ann@home.test', role: 'Customer', active: true, phone: '9015550100', isCustomer: true }]);
  setKv('subs', [{ id: 's1', name: 'Rex Roofing', phone: '901-555-0133' }]);
  setKv('customers', [{ id: 'c1', name: 'Ann Customer', phone: '901-555-0100' }]);
  setKv('projects', []); setKv('leads', []);
  setKv('gc_sms_state', { calls: {}, texted: {}, optout: { [STOPPED]: '2026-12-01T00:00:00Z' }, owner: {} });
}
let n = 0;
const sms = (from, body, extra) => MC._test.inboundSms(Object.assign({ From: '+1' + from, To: '+19015550000', Body: body, MessageSid: 'SMCN' + (++n) }, extra || {}));
const EMPLOYEES = [OFFICE, SUPER, PM, CREW];   /* + nocell@ (no cell) and stopped@ (STOP): cards only */   /* active, with a cell, not the sender, not STOP */
const NOBODY = [GONE, GONE2, SUBPH, CUST, STOPPED];

(async () => {
  world();
  /* ── 1. exactly what the owner asked for ── */
  let r = await sms(ADMIN, 'company notice: Office closed 12/25 for Christmas');
  let a = last(ADMIN);
  ok(a && /^GrayCo: Send this notice to 6 employees\? Reply YES within 10 min\./.test(a.Body), 'the owner is asked to confirm with the count (6 active employees, not him)', a && a.Body);
  ok(EMPLOYEES.concat(NOBODY).every(ph => to(ph).length === 0), 'nothing goes to anyone before YES', SMS.map(x => x.To));
  ok(cards().length === 0, 'no Notices card before YES', cards().length);

  const before = SMS.length;
  r = await sms(ADMIN, 'YES');
  ok(EMPLOYEES.every(ph => to(ph).length === 1), 'YES → every active employee with a cell gets exactly ONE text', EMPLOYEES.map(ph => to(ph).length));
  ok(EMPLOYEES.every(ph => to(ph)[0] && to(ph)[0].Body === 'GrayCo notice: Office closed 12/25 for Christmas'), 'the text is "GrayCo notice: <words>"', to(OFFICE)[0]);
  ok(EMPLOYEES.every(ph => to(ph)[0] && to(ph)[0].From === '+19015550009'), 'sent from the staff alerts number', to(PM)[0] && to(PM)[0].From);
  ok(NOBODY.every(ph => to(ph).length === 0), 'inactive / archived staff, subs, customers and a STOP phone get no text', NOBODY.map(ph => to(ph).length));
  const c = cards();
  const emails = c.map(x => x.emails[0]).sort();
  ok(c.length === 6 && JSON.stringify(emails) === JSON.stringify(['crew@grayco-cs.com', 'nocell@grayco-cs.com', 'office@grayco-cs.com', 'pm@grayco-cs.com', 'stopped@grayco-cs.com', 'super@grayco-cs.com']),
    '6 Notices cards — one per active employee (also the one with no cell and the STOP one)', emails);
  ok(c.every(x => x.emails.length === 1 && x.roles.length === 0 && /^📣 Notices: Office closed 12\/25/.test(x.title)), 'each card only for that person, type Notices', c[0]);
  ok(!c.some(x => /gone|rex|ann|owner@/.test(x.emails[0])), 'no card for inactive staff, subs, customers or the sender', emails);
  a = last(ADMIN);
  ok(a && /^GrayCo: Notice sent to 4 employees\. 2 couldn't get it by text \(/.test(a.Body), 'the owner is told how many got it and how many could not', a && a.Body);
  const hist = (getKv('gc_company_notices') || {}).list || [];
  const h = hist.find(x => x.status === 'sent');
  ok(h && h.by === 'Owen Admin' && h.n === 6 && h.texted === 4 && h.failed.length === 2, 'history: who sent it, how many, failures', h);
  ok(MC._test && SMS.length - before === 5, 'YES made 4 notice texts + 1 answer — nothing else', SMS.slice(before).map(x => x.To));

  /* ── 2. the same notice again within the hour is not sent twice ── */
  NOW += 20 * 60e3; let k = SMS.length;
  await sms(ADMIN, 'Company Notice: Office closed 12/25 for Christmas');
  a = last(ADMIN);
  ok(a && /already went out/.test(a.Body) && SMS.length - k === 1, 'duplicate within 1 hour → "already went out", no confirmation, nothing sent', a && a.Body);
  await sms(ADMIN, 'YES');
  ok(EMPLOYEES.every(ph => notices(ph).length === 1), 'a YES after a refused duplicate sends nothing', EMPLOYEES.map(ph => to(ph).length));

  /* ── 3. a non-admin employee is refused ── */
  k = SMS.length;
  await sms(SUPER, 'company notice: free pizza friday');
  a = last(SUPER);
  ok(a && a.Body === 'GrayCo: Only an admin can send a company notice.', 'a Superintendent is refused', a && a.Body);
  await sms(SUPER, 'YES');
  ok(SMS.length - k === 1, 'nothing goes out for the refused one (YES ignored)', SMS.slice(k).map(x => x.To + ' ' + x.Body));

  /* ── 4. NO sends nothing; no answer in 10 minutes sends nothing ── */
  k = SMS.length;
  await sms(OFFICE, 'notice to all: Marketing day Saturday 9am');
  a = last(OFFICE);
  ok(a && /Send this notice to 6 employees\?/.test(a.Body), 'the Office Manager may send (asked to confirm)', a && a.Body);
  await sms(OFFICE, 'no');
  ok(last(OFFICE).Body === 'GrayCo: Notice not sent.' && SMS.length - k === 2, 'NO → "Notice not sent." and nothing else goes', SMS.slice(k).map(x => x.Body));
  k = SMS.length;
  await sms(ADMIN, 'all staff - Safety meeting Monday 7am at the shop');
  NOW += 11 * 60e3;
  await sms(ADMIN, 'yes');
  ok(/expired/.test(last(ADMIN).Body) && SMS.length - k === 2 && EMPLOYEES.every(ph => notices(ph).length === 1), 'YES after 10 minutes → expired, nothing sent', SMS.slice(k).map(x => x.Body));

  /* ── 5. a customer / sub texting the trigger is never answered by this (their text goes on as before) ── */
  k = SMS.length;
  let rc = null; try { rc = await sms(CUST, 'company notice: hello'); } catch (e) {}
  ok(!(rc && rc.companyNotice) && !SMS.slice(k).some(x => String(x.To).endsWith(CUST) && /Send this notice|Only an admin/.test(x.Body)), 'a customer texting it is not handled as a notice (never answered by this)', rc && rc.companyNotice);
  let rs = null; try { rs = await sms(SUBPH, 'company notice: hi all'); } catch (e) {}
  ok(!(rs && rs.companyNotice), 'a sub texting it is not handled as a notice', rs && rs.companyNotice);

  /* ── 6. a photo goes with it (a link in the text), a Twilio retry is handled once ── */
  NOW += 2 * 3600e3;
  if (CN) CN._D.media = async () => ({ ok: true, buf: Buffer.from('jpegdata'), type: 'image/jpeg' });
  const pr = { NumMedia: '1', MediaUrl0: 'https://api.twilio.com/media/ME1', MediaContentType0: 'image/jpeg', MessageSid: 'SMPHOTO1' };
  await MC._test.inboundSms(Object.assign({ From: '+1' + ADMIN, To: '+19015550000', Body: 'company notice: Holiday party flyer' }, pr));
  await MC._test.inboundSms(Object.assign({ From: '+1' + ADMIN, To: '+19015550000', Body: 'company notice: Holiday party flyer' }, pr));
  ok(to(ADMIN).filter(x => /Send this notice/.test(x.Body)).length === 3, 'the same Twilio text twice → asked once', to(ADMIN).map(x => x.Body));
  await sms(ADMIN, 'Yes');
  const ph1 = last(PM);
  ok(ph1 && /^GrayCo notice: Holiday party flyer Photo: https:\/\/sb\.test\/storage\/v1\/object\/sign\//.test(ph1.Body), 'the photo goes as a link in the text', ph1 && ph1.Body);
  const pc = cards().find(x => /Holiday party/.test(x.title));
  ok(pc && pc.meta && /^https:/.test(pc.meta.photo || ''), 'the photo is on the CRM card', pc && pc.meta);

  /* ── 7. the history for admins / the Office Manager only ── */
  if (CN) {
    const hA = await CN.history({ email: 'owner@grayco-cs.com', admin: true });
    ok(hA.status === 200 && hA.out.notices.length >= 3 && hA.out.notices.some(x => x.status === 'sent' && x.by === 'Owen Admin'), 'an admin sees the company notices history', hA.out.notices && hA.out.notices.map(x => x.status));
    const hS = await CN.history({ email: 'super@grayco-cs.com' });
    ok(hS.status === 403, 'a Superintendent does not', hS.status);
  } else ok(false, 'the history (no compnotice module)');

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
