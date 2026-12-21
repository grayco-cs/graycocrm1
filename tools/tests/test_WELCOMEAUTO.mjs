// test_WELCOMEAUTO.mjs [worktree] — patch WELCOMEAUTO (owner 12/21: "we can turn that on right now, welcome texts with portal goes out. As long
// as our portal is live it should go out" — "make sure it's in its own approval category"). In data-entry mode the welcome text with the
// portal link goes by itself while the portal answers (once per customer, quiet hours / STOP as before); a held one (portal down, quiet
// hours, no mobile) is a "Welcome texts" card with Send; a sent one is a "Welcome texts" record that clears after a day. Every other customer
// automation stays paused. Node only; every send is stubbed (never a real text); made-up people.
// Usage: node tools/tests/test_WELCOMEAUTO.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-w',
  TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'CUST_QUIET_OFF', 'PORTAL_BASE_URL', 'LOGO_BASE_URL', 'PORTAL_MAIL_OFF', 'TWILIO_LOCAL_NUMBERS', 'URL', 'DEPLOY_PRIME_URL', 'APPT_WELCOME_OFF', 'BID_SEND_FROM'].forEach(k => { delete process.env[k]; });
let pass = 0, fail = 0;
const redact = v => JSON.stringify(v === undefined ? null : v).replace(/\+?1?\d{10}/g, '<phone>').replace(/[A-Za-z0-9._%+-]+@(?!grayco-cs\.com)[A-Za-z0-9.-]+\.[a-z]{2,}/gi, '<email>').slice(0, 1200);
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + redact(i) : '')); } }

const KV = new Map(), SMS = [], MAIL = [], PORTAL = [];
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: k => /content-type/i.test(k) ? 'application/json' : null }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
let TICK = 0; const stampNow = () => new Date(Date.parse('2026-01-01T00:00:00Z') + (++TICK) * 1000).toISOString();
const setKv = (k, v) => KV.set(k, { value: v, updated_at: stampNow() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(typeof url === 'object' && url.url ? url.url : url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') return J(200, []);
    if (u.pathname === '/rest/v1/gc_portal') {
      const pidq = (u.searchParams.get('project_id') || '').replace(/^eq\./, ''), tq = (u.searchParams.get('token') || '').replace(/^eq\./, '');
      if (m === 'GET') return J(200, PORTAL.filter(r => (!pidq || r.project_id === pidq) && (!tq || r.token === tq) && !r.revoked));
      if (m === 'POST') { PORTAL.push(JSON.parse(init.body)); return J(201, null); }
      return J(200, []);
    }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: stampNow() }); return J(200, [{ key }]); }
      if (m === 'POST') {
        const list = Array.isArray(body) ? body : [body], prefer = String((init.headers || {}).Prefer || '');
        if (/ignore-duplicates/.test(prefer) && list.every(b => KV.has(b.key))) return J(201, []);
        list.forEach(b => KV.set(b.key, { value: b.value, updated_at: stampNow() })); return J(201, /representation/.test(prefer) ? list : null);
      }
    }
    return J(200, []);
  }
  /* every send is stubbed here: recorded, never sent */
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
require(path.join(SRC, '_lib/pause.js')).install();
const W = require(path.join(SRC, '_lib/welcome.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const CQ = require(path.join(SRC, '_lib/custquiet.js'));
const P = require(path.join(SRC, '_lib/pause.js'));
const GL = require(path.join(SRC, '_lib/golive.js'));
const AUTO = require(path.join(SRC, '_lib/automations.js'));
let T = 0; const clock = () => T;
W._D.now = clock; SA._D.now = clock; CQ._t.setNow(clock); P._clock.now = clock; GL._D.now = clock;
const CT = ms => { /* a Central wall-clock moment: 'YYYY-MM-DD HH:MM' (winter: UTC-6) */ const [d, hm] = ms.split(' '); return Date.parse(d + 'T' + hm + ':00Z') + 6 * 3600e3; };
W._D.contactOff = async () => ({ text: false, email: false });

const EM = { pat: 'pat@grayco-cs.com', est: 'eddie@grayco-cs.com', off: 'olive@grayco-cs.com' };
const USERS = [
  { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', title: 'Project Manager', phone: '9015552003', cell: '9015559993', active: true },
  { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', title: 'Senior Estimator', phone: '9015552005', active: true },
  { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', title: 'Office Manager', phone: '9015552004', active: true }];
const OLD = '2026-06-01T15:00:00Z';
let projects = [], customers = [], leads = [], schedule = [];
function save(){ setKv('projects', projects); setKv('customers', customers); setKv('leads', leads); setKv('schedule', schedule); }
const iso = ms => new Date(ms).toISOString();
const smsTo = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const mailTo = e => MAIL.filter(x => (x.to || []).indexOf(e) >= 0);
const store = () => getKv('gc_welcome') || {};
const itemsOf = custId => (store().items || []).filter(i => i.custId === custId);
const pauseOn = () => setKv('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', by: 'office' });
function addLead(id, name, phone, email, extra){ leads.push(Object.assign({ id, name: name + ' — repair', contactName: name, phone, email, source: 'Phone', stage: 'Site Visit', createdAt: iso(T) }, extra || {})); }
function addJob(id, name, leadId, extra){ const l = leads.find(x => x.id === leadId) || {}; projects.push(Object.assign({ id, name, client: l.contactName, clientPhone: l.phone, clientEmail: l.email, leadId, fromLeadId: leadId, address: '1 ' + name + ' St', status: 'bidding', jobType: 'residential', pm: 'Pat Miller', createdAt: iso(T) }, extra || {})); }
function addAppt(id, o){ schedule.push(Object.assign({ id, title: '🏠 Site visit', type: 'site visit', apptKind: 'site visit', scope: 'job', source: 'sendpm', assignee: 'Pat Miller', assigneeEmail: EM.pat, by: 'Pat Miller', addedAt: iso(T) }, o)); }
const run = async () => { save(); P.reset(); return W.tick({}); };


const PH = { a: '9015558101', b: '9015558102', c: '9015558103', d: '9015558104' };
let PORTAL_UP = true, PINGS = 0;
W._D.portalUp = async () => { PINGS++; return PORTAL_UP ? { up: true, status: 200 } : { up: false, why: 'no answer' }; };
const portalReset = () => { try { W._t.portalReset(); } catch (e) {} };
const queueL = () => { const q = getKv('gc_approval_queue'); return Array.isArray(q) ? q : []; };
const welCards = () => queueL().filter(x => x && x.kind === 'welcome_text');
const cardFor = name => welCards().find(x => String(x.title).indexOf(name) >= 0) || null;
const noDigits = x => !/\d{3}\D?\d{3}\D?\d{4}/.test(String(x.title) + ' ' + String(x.text || ''));

(async () => {
  console.log('0. data-entry mode ON (until 2027-01-01): the first runs arm; nothing is sent');
  KV.clear(); setKv('users', USERS); pauseOn(); setKv('gc_sms_state', { optout: {} }); setKv('gc_job_messages', []); setKv('gc_photos', []); setKv('gc_sign_requests', []); setKv('gc_approval_queue', []);
  T = CT('2026-12-21 09:00');
  customers = []; projects = [{ id: 'P-old', name: 'Old Roof', client: 'Olga Old', clientPhone: '9015558100', status: 'active', pm: 'Pat Miller', createdAt: OLD }]; leads = []; schedule = [];
  await run(); T += 10 * 60e3; await run();
  ok(!SMS.length && !MAIL.length, 'arming runs send nothing', SMS.length);

  console.log('1. portal live → the welcome with the portal link SENDS by itself (no approval), once; listed under "Welcome texts" as sent');
  T = CT('2026-12-21 11:00'); PORTAL_UP = true; portalReset();
  addLead('L-a', 'Ann Alpha', PH.a, 'ann@example.com'); addJob('P-a', 'Alpha Bath', 'L-a');
  addAppt('S-a', { leadId: 'L-a', pid: 'P-a', date: '2026-12-23', time: '10:00', address: '1 Alpha St' });
  await run();
  const ta = smsTo(PH.a);
  ok(ta.length === 1 && /^Welcome to GrayCo!/.test(ta[0].Body) && /https:\/\/portal\.grayco-cs\.com\/#t=/.test(ta[0].Body), 'one welcome text with the portal link (existing wording)', ta.map(x => x.Body.slice(0, 60)));
  ok(PINGS >= 1, 'the portal was checked before sending', PINGS);
  const ca = cardFor('Ann');
  ok(!!ca && ca.status === 'sent' && ca.type === 'welcome_texts' && /Welcome texts/.test(ca.group) && !!ca.sentAt, 'a "Welcome texts" record: sent ✓ with its time, no action needed', ca);
  ok(!!ca && ca.step === 'admin' && ca.officeOk === true && noDigits(ca), 'admins / office only; no phone number in its words', ca && ca.title);
  ok(!queueL().some(x => x && x.status === 'waiting' && /welcome/i.test(String(x.kind))), 'no waiting approval card for it', queueL().map(x => x.kind + ':' + x.status));
  T += 10 * 60e3; await run(); T += 10 * 60e3; await run();
  ok(smsTo(PH.a).length === 1 && welCards().filter(x => /Ann/.test(x.title)).length === 1, 'later runs: never a second welcome, still one record', { n: smsTo(PH.a).length });

  console.log('2. portal NOT live → held as a card (Send); retried on the next run; goes once when the portal answers');
  T = CT('2026-12-21 13:00'); PORTAL_UP = false; portalReset();
  addLead('L-b', 'Ben Bravo', PH.b, 'ben@example.com'); addJob('P-b', 'Bravo Deck', 'L-b');
  addAppt('S-b', { leadId: 'L-b', pid: 'P-b', date: '2026-12-24', time: '09:00', address: '2 Bravo St' });
  await run();
  ok(!smsTo(PH.b).length && !mailTo('ben@example.com').length, 'portal down → nothing sent', smsTo(PH.b).length);
  let cb = cardFor('Ben');
  ok(!!cb && cb.status === 'waiting' && cb.kind === 'welcome_text' && cb.type === 'welcome_texts' && /portal/i.test(cb.title + cb.text) && noDigits(cb), 'a waiting "Welcome texts" card says the portal is not answering', cb);
  T += 10 * 60e3; portalReset(); await run();
  ok(!smsTo(PH.b).length && welCards().filter(x => /Ben/.test(x.title)).length === 1, 'still down on the next run → still held, still one card', welCards().length);
  PORTAL_UP = true; T += 10 * 60e3; portalReset(); await run();
  cb = cardFor('Ben');
  ok(smsTo(PH.b).length === 1 && /portal\.grayco-cs\.com\/#t=/.test(smsTo(PH.b)[0].Body), 'portal back → the welcome goes by itself, once', smsTo(PH.b).length);
  ok(!!cb && cb.status === 'sent' && !!cb.sentAt, 'its card turns into a sent record', cb && cb.status);
  T += 10 * 60e3; await run();
  ok(smsTo(PH.b).length === 1, 'no second welcome afterwards', smsTo(PH.b).length);

  console.log('3. a held card: Send (admin / office) sends it once; the sweep never sends it again');
  T = CT('2026-12-21 14:00'); PORTAL_UP = false; portalReset();
  addLead('L-c', 'Cara Charlie', PH.c, 'cara@example.com'); addJob('P-c', 'Charlie Roof', 'L-c');
  addAppt('S-c', { leadId: 'L-c', pid: 'P-c', date: '2026-12-28', time: '11:00', address: '3 Charlie St' });
  await run();
  const cc = cardFor('Cara');
  ok(!!cc && cc.status === 'waiting' && !smsTo(PH.c).length, 'held card waiting', cc && cc.status);
  const rs = typeof W.cardSend === 'function' ? await W.cardSend(cc) : { ok: false, error: 'no cardSend' };
  ok(rs.ok && smsTo(PH.c).length === 1 && /portal\.grayco-cs\.com\/#t=/.test(smsTo(PH.c)[0].Body), 'Send → the welcome goes (with the portal link)', rs);
  const r2 = typeof W.cardSend === 'function' ? await W.cardSend(cc) : { ok: false };
  ok(smsTo(PH.c).length === 1, 'a second tap never sends twice', { r2, n: smsTo(PH.c).length });
  PORTAL_UP = true; T += 10 * 60e3; portalReset(); await run(); T += 10 * 60e3; await run();
  ok(smsTo(PH.c).length === 1, 'the sweep never sends it again', smsTo(PH.c).length);
  ok(require(path.join(SRC, '_lib/apprrisk.js')).autoBlock({ kind: 'welcome_text', status: 'waiting' }, {}) === 'customer', 'never auto-approved by the 24-hour rule (customer-facing)');

  console.log('4. customer quiet hours → held till morning (a card meanwhile), then it goes by itself');
  T = CT('2026-12-21 20:00'); PORTAL_UP = true; portalReset();
  addLead('L-d', 'Dora Delta', PH.d, 'dora@example.com'); addJob('P-d', 'Delta Patio', 'L-d');
  addAppt('S-d', { leadId: 'L-d', pid: 'P-d', date: '2026-12-29', time: '10:00', address: '4 Delta St' });
  await run();
  ok(!smsTo(PH.d).length, '8 PM → not sent (quiet hours)', smsTo(PH.d).length);
  const cd = cardFor('Dora');
  ok(!!cd && cd.status === 'waiting' && /7:00 AM|quiet/i.test(cd.title + ' ' + cd.text), 'a waiting card says it goes at 7:00 AM', cd && cd.title);
  T = CT('2026-12-22 07:05'); portalReset(); await run();
  ok(smsTo(PH.d).length === 1, '7:05 AM → the welcome goes, once', smsTo(PH.d).length);
  ok((cardFor('Dora') || {}).status === 'sent', 'its card is now a sent record', (cardFor('Dora') || {}).status);

  console.log('5. sent records clear themselves after a day (archived, never purged)');
  T = CT('2026-12-23 08:00'); portalReset(); await run();
  ok(!cardFor('Ann') && !cardFor('Ben'), 'sent records older than a day are off ✅ Approvals', welCards().map(x => x.title));
  const arch = getKv('gc_welcome_archive_2026') || {};
  ok((arch.items || []).some(x => x && x.type === 'card' && /Ann/.test(String(x.title))), 'and kept in the welcome archive', (arch.items || []).length);

  console.log('6. every other customer automation stays paused (data-entry mode until 2027-01-01)');
  const n6 = SMS.length;
  P.reset();
  const rv = await SA.sendC(PH.a, 'Thanks again — would you leave us a Google review?', 'customer', { kind: 'customer' }).catch(e => ({ ok: false, err: String(e) }));
  ok(SMS.length === n6, 'an automatic review-request text is held by data-entry mode (not sent)', { rv, n: SMS.length - n6 });
  const rm = await CQ.run('customer', () => fetch('https://api.resend.com/emails', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'GrayCo <billing@grayco-cs.com>', to: ['ann@example.com'], subject: 'Payment reminder', text: 'Your invoice is past due.' }) }));
  ok(!mailTo('ann@example.com').some(x => /Payment reminder/.test(x.subject)), 'an automatic payment-reminder e-mail is held too', rm && rm.status);
  const rr = await W.reminders();
  ok(SMS.length === n6 && rr && (rr.paused || !rr.sent), 'the 1-hour appointment reminder stays paused', rr);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
