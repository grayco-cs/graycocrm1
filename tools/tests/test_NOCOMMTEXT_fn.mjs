// test_NOCOMMTEXT_fn.mjs [worktree] — patch NOCOMMTEXT (owner 12/17, item 9, absolute): never an automatic text to a commercial-bid number.
//   · the shared check (_lib/nocommtext.js): isCommercialRecord / isCommercialBidNumber;
//   · a commercial bid lead with a phone gets no qualify text and no "a PM will call" text; a homeowner's lead still gets both;
//   · a missed call from a commercial-bid number gets no text-back; a homeowner's still does;
//   · a commercial job's invoice / due / thank-you texts don't send; a homeowner's invoice text does.
// Node only; everything mocked (in-memory Supabase, Twilio / Resend recorded, never sent); made-up people.
// Usage: node tools/tests/test_NOCOMMTEXT_fn.mjs [worktree]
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
require(path.join(SRC, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */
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
const NC = require(path.join(SRC, '_lib/nocommtext.js'));
const CT3 = require(path.join(SRC, '_lib/custtext3.js'));
const MC = require(path.join(SRC, 'missed-call.js'));
const CM = require(path.join(SRC, '_lib/custmsg.js'));
const PORTAL_CORE = require(path.join(SRC, 'portal.js'))._core;
const realNow = Date.now; Date.now = () => T;   /* every module's clock */
CM._D.now = clock;
const fresh = () => { NC._t.reset(); CM._t.reset(); P.reset(); try { AUTO._t.reset(); } catch (e) {} };
const COMM = '9015558801', COMM2 = '9015558802', RESI = '9015558901', RESI2 = '9015558902', GCPH = '9015558803';

(async () => {
  KV.clear(); setKv('users', USERS); setKv('gc_automation_pause', { on: false }); setKv('gc_sms_state', { optout: {} }); setKv('gc_job_messages', []);
  setKv('gc_automations', { lead_qualify_text: true, lead_good_text: true });
  T = CT('2026-12-17 10:00');
  /* the Lead Inbox: two commercial bid leads (BuildingConnected; an e-mailed ITB) and two homeowners */
  setKv('gc_lead_inbox', [
    { id: 'LI-c1', title: 'Plaza TI — Suite 200', source: 'BuildingConnected', gc: 'Acme Builders', bidDue: '2027-01-10', contact: { name: 'Gina GC', phone: COMM }, createdAt: iso(T) },
    { id: 'LI-c2', title: 'Clinic Reroof', source: 'bids@ e-mailed ITB', websiteLead: true, contact: { name: 'Ivan ITB', phone: COMM2 }, createdAt: iso(T) },
    { id: 'LI-r1', title: 'Roof leak', source: 'Website (grayco-cs.com)' /* LEADVET: a real website request */, websiteLead: true, contact: { name: 'Rhoda Home', phone: RESI }, createdAt: iso(T) },
    { id: 'LI-r2', title: 'Gutters', source: 'Website', websiteLead: true, contact: { name: 'Ray Home', phone: RESI2 }, createdAt: iso(T) }]);
  setKv('leads', [{ id: 'L-gc', name: 'Office Park bid', type: 'Commercial', customerType: 'General Contractor', gcPhone: GCPH, createdAt: OLD }]);
  setKv('projects', []); setKv('customers', []);

  console.log('A. the shared check (_lib/nocommtext.js)');
  ok(NC.isCommercialRecord({ type: 'Commercial' }) && NC.isCommercialRecord({ source: 'BuildingConnected' }) && NC.isCommercialRecord({ leadSource: 'PlanHub' }) && NC.isCommercialRecord({ source: 'bid inbox' })
    && NC.isCommercialRecord({ source: 'E-mailed ITB' }) && NC.isCommercialRecord({ customerType: 'General Contractor' }) && NC.isCommercialRecord({ bidId: 'B1' }), 'commercial: type Commercial · BuildingConnected / PlanHub / bid inbox / e-mailed ITB · a GC customer · from a bid');
  ok(!NC.isCommercialRecord({ type: 'Residential', source: 'Website' }) && !NC.isCommercialRecord({ source: 'Missed call', type: 'estimate' }) && !NC.isCommercialRecord({ customerType: 'Homeowner' }), 'not commercial: a homeowner, a website lead, a missed call');
  fresh();
  ok(await NC.isCommercialBidNumber(COMM) && await NC.isCommercialBidNumber('+1 (901) 555-8803') && !(await NC.isCommercialBidNumber(RESI)), 'a number on a commercial bid / GC record matches (any format); a homeowner\'s does not');

  console.log('B. a commercial bid lead with a phone → no qualify text, no "a PM will call" text; a homeowner still gets theirs');
  fresh();
  let r = await SA.webAsk(COMM2, { leadId: 'LI-c2', name: 'Ivan ITB', svc: 'reroof' });
  ok(r && /commercial/.test(r.skipped) && !smsTo(COMM2).length, 'the e-mailed ITB lead: no qualify text', r);
  r = await SA.lsaAsk(COMM, { leadId: 'LI-c1', code: 'C1', name: 'Gina GC', svc: 'Google LSA: Roofing' });
  ok(r && /commercial/.test(r.skipped) && !smsTo(COMM).length, 'the BuildingConnected lead: no qualify text', r);
  r = await SA.goodCust('LI-c2', { name: 'Pat Miller', email: EM.pat });
  ok(!smsTo(COMM2).length && (!r || /commercial/.test(String(r.skipped))), 'no "a PM will reach out" (good) text', r);
  r = await SA.webAsk(RESI, { leadId: 'LI-r1', name: 'Rhoda Home', svc: 'roof leak' });
  ok(r && r.sent && smsTo(RESI).length === 1, 'the homeowner\'s website lead: the qualify text goes', r);
  r = await SA.goodCust('LI-r2', { name: 'Pat Miller', email: EM.pat });
  const aq = () => { const q = getKv('gc_approval_queue'); return Array.isArray(q) ? q : []; };
  ok(r && r.sent && aq().some(x => String(x.to).replace(/\D/g, '').endsWith(RESI2)), 'the homeowner\'s good text goes its usual way (an ✅ Approvals card, owner 12/13)', { r, q: aq().map(x => x.title) });
  ok(!aq().some(x => String(x.to).replace(/\D/g, '').endsWith(COMM2) || String(x.to).replace(/\D/g, '').endsWith(COMM)), 'and no card at all for the commercial bid leads', aq().map(x => x.to));

  console.log('C. a missed call from a commercial-bid number → no text-back; a homeowner\'s missed call still gets one');
  fresh(); T = CT('2026-12-17 11:00');
  r = await MC._test.missed({ From: '+1' + GCPH, CallSid: 'CA-nc1', CallerName: 'Acme Builders' }, 'test', {});
  ok(r && r.commercial && !smsTo(GCPH).length, 'the GC\'s number (a contact on a commercial bid) → no text-back', r && r.text);
  r = await MC._test.missed({ From: '+19015558999', CallSid: 'CA-nc2', CallerName: 'Hal Home' }, 'test', {});
  ok(smsTo('9015558999').length === 1, 'a homeowner\'s missed call → the text-back goes', r && r.text);

  console.log('D. a commercial job: no invoice / due / thank-you text; a homeowner\'s job still gets its invoice text');
  fresh(); T = CT('2026-12-18 10:00');
  const D0 = '2026-12-18';
  setKv('projects', [
    { id: 'P-com', name: 'Plaza TI — Suite 200', client: 'Acme Builders', clientPhone: '9015558810', source: 'BuildingConnected', status: 'active', pm: 'Pat Miller', contract: 50000, createdAt: iso(T) },
    { id: 'P-gcph', name: 'Side Job', client: 'Gina GC', clientPhone: COMM, jobType: 'residential', status: 'active', pm: 'Pat Miller', contract: 4000, createdAt: iso(T) },
    { id: 'P-done', name: 'Tower Lobby', client: 'Acme Builders', clientPhone: '9015558811', jobType: 'Commercial', status: 'completed', completedAt: iso(T - 3600e3), closedOutAt: iso(T - 3600e3), pm: 'Pat Miller', contract: 1000, createdAt: OLD },
    { id: 'P-res', name: 'Home Roof', client: 'Rhoda Home', clientPhone: '9015558920', jobType: 'residential', status: 'active', pm: 'Pat Miller', contract: 9000, createdAt: iso(T) }]);
  setKv('invs', [
    { id: 'I-com', pid: 'P-com', invNum: '7001', type: 'client', amt: 20000, status: 'Sent', date: D0, emailedAt: D0 + 'T16:00:00.000Z', dueDate: '2026-12-21' },
    { id: 'I-gcph', pid: 'P-gcph', invNum: '7002', type: 'client', amt: 4000, status: 'Sent', date: D0, emailedAt: D0 + 'T16:00:00.000Z', dueDate: '2026-12-21' },
    { id: 'I-done', pid: 'P-done', invNum: '7003', type: 'client', amt: 1000, status: 'Paid', date: '2026-12-01', paidDate: '2026-12-10' },
    { id: 'I-res', pid: 'P-res', invNum: '7004', type: 'client', amt: 3000, status: 'Sent', date: D0, emailedAt: D0 + 'T16:00:00.000Z', dueDate: '2027-01-18' }]);
  let sw = await CT3.sweep({}); fresh(); sw = await CT3.sweep({});
  ok(!smsTo('9015558810').length, 'the commercial (BuildingConnected) job: no invoice text', sw);
  ok(!smsTo(COMM).length, 'a job whose customer\'s number is a commercial-bid contact: no invoice text', smsTo(COMM).map(x => x.Body));
  ok(smsTo('9015558920').length === 1 && /invoice #?7004/.test(smsTo('9015558920')[0].Body), 'the homeowner\'s job: the invoice text goes', { sw, b: smsTo('9015558920').map(x => x.Body) });
  T = CT('2026-12-20 10:00'); fresh(); sw = await CT3.sweep({});
  ok(!smsTo('9015558810').length && !smsTo(COMM).length, 'the due-in-1-day reminder: not to the commercial job / the bid contact', sw);
  ok(!smsTo('9015558811').length, 'the commercial job closed out and paid: no thank-you / review text', smsTo('9015558811').map(x => x.Body));

  Date.now = realNow;
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
