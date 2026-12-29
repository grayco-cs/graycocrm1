// test_LEADWELCOME_fn.mjs [worktree] — found 12/24 by the Design Studio's launch test: staff press "Set appointment" on a homeowner's lead that came from the
// website, Google or the phone, and no welcome text follows. The Lead Inbox writes bidStatus 'Reviewing' on every lead it brings in and the server
// took that word for a bid. Owner 12/10 + 12/21: the first appointment brings the ONE welcome with the portal link. Never a mass text: whatever was in
// the CRM before the rule came sends nothing, also when it is opened, moved or saved again. The leads have the shape the CRM's own import writes.
// Offline: in-memory cloud; texts / e-mails recorded, never sent. Made-up people only.
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-w',
  TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'CUST_QUIET_OFF', 'PORTAL_BASE_URL', 'LOGO_BASE_URL', 'PORTAL_MAIL_OFF', 'TWILIO_LOCAL_NUMBERS', 'URL', 'DEPLOY_PRIME_URL', 'APPT_WELCOME_OFF', 'BID_SEND_FROM'].forEach(k => { delete process.env[k]; });
let pass = 0, fail = 0; const ONLY = process.argv[3] || '';   /* '7' = only the last two parts */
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
USERS.push({ id: 'u-adm', name: 'Owen Admin', email: 'owner@grayco-cs.com', role: 'Admin', phone: '9015552001', active: true });
const MC = require(path.join(SRC, 'missed-call.js')), SL = require(path.join(SRC, '_lib/stafflead.js')), TI = require(path.join(SRC, '_lib/textin.js')); SL._D.now = clock; TI._D.now = clock; require(path.join(SRC, '_lib/textjob.js'))._D.now = clock;
const iso = ms => new Date(ms).toISOString(), list = k => getKv(k) || [], put = (k, r) => setKv(k, list(k).concat([r])), upd = (k, id, f) => setKv(k, list(k).map(x => x.id === id ? Object.assign({}, x, f) : x));
const to = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d)), welc = d => to(d).filter(x => /^Welcome to GrayCo!/.test(x.Body)), st = () => getKv('gc_welcome') || {};
const jobsOf = d => list('projects').filter(p => String(p.clientPhone || '').replace(/\D/g, '').endsWith(d));
let NIGHT = [];
/* the server's own 10-minute runs until … (no browser anywhere) */
async function until(when){ const e = CT(when); while (T < e) { T = Math.min(e, T + 10 * 60e3); P.reset(); const h = new Date(T - 6 * 3600e3).getUTCHours(), n0 = SMS.length + MAIL.length; await W.tick({}); if ((h < 9 || h >= 17) && SMS.length + MAIL.length > n0) NIGHT.push(iso(T)); } }
async function world(paused){
  KV.clear(); SMS.length = 0; MAIL.length = 0; PORTAL.length = 0; setKv('users', USERS); setKv('gc_automation_pause', { on: paused !== false, at: '2026-12-01T12:00:00Z', by: 'office' }); setKv('gc_sms_state', { optout: {} }); setKv('gc_job_messages', []); setKv('gc_photos', []);
  setKv('customers', [{ id: 'C-old', name: 'Ellen Oldham', type: 'homeowner', phone: '9015557100', email: 'ellen@example.com', createdAt: OLD }]);
  setKv('projects', [{ id: 'P-old', name: 'Oldham Roof', client: 'Ellen Oldham', customerId: 'C-old', clientPhone: '9015557100', status: 'active', pm: 'Pat Miller', createdAt: OLD, leadId: 'L-x' }]);
  setKv('leads', [{ id: 'LEADBEFORE', name: 'Before Rule', contactName: 'Before Rule', phone: '9015557000', address: '7 Before St', createdBy: 'Olive Office', createdVia: 'desk', stage: 'New Lead', source: 'Walk in', createdAt: '2026-12-15T15:00:00Z' }]);
  setKv('schedule', []); T = CT('2026-12-28 08:00'); if (paused === false) T = CT('2027-01-11 08:00'); await W.tick({}); T += 600e3; await W.tick({});
}
let N = 0;
const lead = (name, ph, o) => { const r = Object.assign({ id: 'LEADT' + (++N), name, client: name, contactName: name, contact: name, phone: ph, email: '', address: N + '1 Entry St', type: 'Residential Reno', stage: 'New Lead', status: 'new', priority: 'Medium', source: 'Yard sign', scope: 'needs a new roof', createdBy: 'Owen Admin', createdByEmail: 'owner@grayco-cs.com', createdVia: 'desk', createdAt: iso(T), updatedAt: iso(T) }, o || {}); put('leads', r); return r; };
const appt = (o) => { const r = Object.assign({ id: 'SCH' + (++N), type: 'appointment', apptKind: 'Estimate', title: 'Estimate — customer', time: '10:00 AM', endTime: '', assignee: 'Pat Miller', pid: '', leadId: '', address: N + '2 Appt Ave', scope: 'company', source: 'GrayCo Field', by: 'Pat Miller', createdBy: 'Pat Miller', createdAt: iso(T), updatedAt: iso(T) }, o); put('schedule', r); return r; };
const inb = (n, name, ph, o) => { const r = Object.assign({ id: 'LEADIN-' + n, inboxId: 'LI-' + n, inboxRev: 1, name, contactName: name, stage: 'New Lead', bidStatus: 'Reviewing', inboxState: 'new', pm: '', pmEmail: '', phone: ph, email: '', address: n + ' Inbox St, Memphis, TN', type: 'Residential Reno', leadKind: 'Residential', source: 'Website', origin: 'website',
  websiteLead: true, websiteForm: 'Free estimate', bidDue: '', preBid: '', bidNumber: '', gc: '', owner: 'GrayCo', trades: [], plansLinks: [], scope: 'needs a new fence', notes: 'needs a new fence', createdBy: 'Lead Inbox', createdAt: iso(T), date: iso(T).slice(0, 10) }, o || {}); put('leads', r); return r; };
/* the lead's own 📅 Set appointment (window._gcSendPm.appt): this row, and the visit on the lead */
const book = (l, date, o) => { const r = Object.assign({ id: 'SCH_SPM_' + (++N), leadId: l.id, pid: '', title: '💲 Estimate — ' + l.name, date, time: '10:30', endTime: '', assignee: 'Pat Miller', assigneeEmail: EM.pat, vendor: '', type: 'estimate', apptKind: 'estimate', address: '', phone: l.phone, notes: '', scope: 'job', private: false, internal: false, by: 'Pat Miller', source: 'sendpm', addedAt: iso(T) }, o || {}); put('schedule', r); upd('leads', l.id, { apptDate: date, apptSchedId: r.id, stage: l.stage === 'New Lead' ? 'Site Visit' : l.stage }); return r; };
const LSA = { source: 'Google LSA', leadSource: 'Google LSA', origin: 'lsa', websiteLead: undefined, websiteForm: '', lsaCheck: 'good' }, CALL = { source: 'Missed call', origin: 'missed-call', websiteLead: undefined, websiteForm: '', missedCall: true };
const one = (d, n) => ok(welc(d).length === 1 && to(d).length === 1 && /https:\/\/portal\.grayco-cs\.com\/#t=/.test(welc(d)[0].Body) && /Your appointment: /.test(welc(d)[0].Body) && jobsOf(d).length === 1, n, { texts: to(d).map(x => x.Body.slice(0, 160)), jobs: jobsOf(d).map(p => [p.id, p.status]) });
const wipe = () => { const v = st(); delete v.leadArm; setKv('gc_welcome', v); };   /* the welcome list as it is on the day before the release */

(async () => {
  for (const paused of [true, false]) {
    const D = d => new Date(Date.parse(paused ? '2026-12-28T12:00:00Z' : '2027-01-11T12:00:00Z') + d * 86400e3).toISOString().slice(0, 10), H = paused ? 'data-entry mode on' : 'after January 8';
    if (!ONLY) {
    console.log('1. 200 leads that are there already (' + H + ')'); await world(paused); await until(D(0) + ' 09:30'); wipe();
    const olds = []; for (let i = 0; i < 200; i++) { const l = inb('OLD' + i, 'Old Person' + String.fromCharCode(65 + i % 26) + String.fromCharCode(97 + Math.floor(i / 26)), '901555' + (4000 + i), Object.assign({ createdAt: iso(i % 2 ? T - 70 * 60e3 + i * 1000 : T - 3 * 3600e3 - i * 600e3) }, i % 3 === 1 ? LSA : i % 3 === 2 ? CALL : {})); olds.push(l); if (i % 5) olds[i].row = book(l, D(2 + i % 20), { addedAt: iso(i % 2 ? T - 60 * 60e3 + i * 1000 : T - 2 * 3600e3 - i * 300e3) }); }
    { const v = st(); olds.forEach(l => { if (l.row) v.pend['a:' + l.row.id] = { at: iso(T - 3600e3), pausePass: true, leadId: l.id, why: 'no customer on it yet', noContactSince: iso(T - 3600e3) }; }); setKv('gc_welcome', v); }
    const quietAll = (n) => ok(!SMS.length && !MAIL.length && list('projects').length === 1, n, { s: SMS.length, m: MAIL.length, j: list('projects').length });
    await until(D(0) + ' 13:00'); quietAll('the release comes, 160 of them have an appointment ahead: nothing goes, no job is made');
    setKv('leads', list('leads').map(l => Object.assign({}, l, { updatedAt: iso(T), savedAt: iso(T), notes: s0(l.notes) + ' opened and saved' }))); setKv('schedule', list('schedule').map((r, i) => Object.assign({}, r, { updatedAt: iso(T), savedAt: iso(T), notes: 'saved again' }, i % 2 ? { date: D(9), time: '2:00 PM' } : {}))); await until(D(1) + ' 16:50'); quietAll('every one opened and saved again, half of the appointments moved: nothing');
    const l5 = olds[5], l2 = olds[2], others = () => SMS.filter(x => ![l5.phone, l2.phone].some(d => String(x.To).endsWith(d)));
    await until(D(2) + ' 09:30'); book(l5, D(4)); book(l2, D(5)); await until(D(2) + ' 12:00'); ok(welc(l5.phone).length === 1 && to(l5.phone).length === 1, 'a NEW appointment on one of them: that person gets the welcome', to(l5.phone).map(x => x.Body.slice(0, 60)));
    ok(!welc(l2.phone).length && to(l2.phone).length <= 1 && !others().length, 'one whose lead is older than the welcome rule itself: no welcome (a customer we had), at most the usual appointment text; nobody else', SMS.map(x => x.To + ' ' + x.Body.slice(0, 60)));
    setKv('leads', list('leads').map(l => Object.assign({}, l, { stage: 'Contacted', bidStatus: 'Estimating', pm: 'Pat Miller' }))); if (paused) { await until(D(3) + ' 16:50'); setKv('gc_automation_pause', { on: false, at: iso(T), by: 'office' }); }
    setKv('schedule', list('schedule').map(r => Object.assign({}, r, { updatedAt: iso(T), notes: 'saved once more' }))); await until(D(11) + ' 16:50'); ok(!others().length && SMS.filter(x => /^Welcome/.test(x.Body)).length === 1, 'all given to a PM and moved on' + (paused ? ', data-entry mode switched off over New Year' : '') + ', saved again, nine days later: nobody new', others().map(x => x.To + ' ' + x.Body.slice(0, 60)));

    console.log('2. booked from now on'); await world(paused); await until(D(0) + ' 09:30');
    book(inb('W1', 'Wanda Web', '9015551101'), D(2)); T += 60e3; book(inb('G1', 'Gus Google', '9015551102', LSA), D(2)); T += 60e3; book(inb('C1', 'Cal Caller', '9015551103', CALL), D(2)); T += 60e3; book(inb('R1', 'Rhea Friend', '9015551104', { source: 'Referral', origin: '', websiteLead: undefined }), D(2)); T += 60e3; book(inb('E1', 'Ed Word', '9015551105', { bidStatus: 'Estimating' }), D(2));
    const pend = inb('W9', 'Nobody Booked', '9015551109'); await until(D(0) + ' 10:30'); one('9015551101', 'a website lead'); one('9015551102', 'a Google lead'); one('9015551103', 'a missed call'); one('9015551104', 'a referral'); one('9015551105', 'whatever word stands in bidStatus'); ok(!to(pend.phone).length && !jobsOf(pend.phone).length, 'a lead with no appointment: nothing');
    const j = jobsOf('9015551101')[0] || {}; ok(j.leadId === 'LEADIN-W1' && j.status === 'bidding' && list('schedule').find(r => r.leadId === 'LEADIN-W1').pid === j.id, 'the job is the lead\'s own, the appointment is on it', j);
    upd('schedule', list('schedule')[0].id, { date: D(3), time: '3:00 PM', updatedAt: iso(T) }); book(list('leads').find(l => l.id === 'LEADIN-G1'), D(5)); book(inb('W1b', 'Wanda Web', '9015551101', { address: '9 Other St' }), D(6)); await until(D(1) + ' 16:50');
    ok(['9015551101', '9015551102'].every(d => welc(d).length === 1), 'moved, a second appointment, the same person with a second lead: still one welcome each', ['9015551101', '9015551102'].map(d => to(d).map(x => x.Body.slice(0, 70)))); console.log('     what they got besides: ' + JSON.stringify(['9015551101', '9015551102'].map(d => to(d).filter(x => !/^Welcome/.test(x.Body)).map(x => x.Body.slice(0, 60)))));

    console.log('3. the hours'); await world(paused); await until(D(0) + ' 21:00'); book(inb('N1', 'Nat Night', '9015551201'), D(3)); await until(D(1) + ' 08:55'); ok(!SMS.length, 'booked at 9 PM: nothing in the night'); await until(D(1) + ' 09:30'); one('9015551201', 'it goes at 9 AM');
    await until(D(5) + ' 11:00'); book(inb('N2', 'Sat Saturday', '9015551202'), D(8)); await until(D(7) + ' 08:55'); ok(!to('9015551202').length, 'booked on a Saturday: nothing on the weekend'); await until(D(7) + ' 09:30'); one('9015551202', 'it goes Monday at 9 AM');
    if (paused) { await until(D(10) + ' 21:00'); book(inb('N3', 'Thea Thursday', '9015551203'), D(14)); await until(D(11) + ' 09:30'); ok(!to('9015551203').length, 'booked on the evening of January 7: what waited from before the start (January 8, 9 AM) does not go (NEWONLY; the office has it on its list)'); }

    console.log('4. who never gets one'); await world(paused); await until(D(0) + ' 09:30'); setKv('gc_sms_state', { optout: { '9015551390': { at: iso(T) } } });
    const no = { 'a GC on it': { gc: 'Big Builder Inc', websiteLead: undefined, origin: 'email', source: 'Lead Inbox' }, 'a sub bid': { bidRole: 'sub' }, 'a prime bid': { bidRole: 'prime' }, 'commercial': { leadKind: 'Commercial', type: 'Commercial Reno' }, 'government': { leadKind: 'Government' }, 'a GC job': { gcJob: true }, 'a bid due date': { bidDue: D(9) }, 'a due-to company': { dueToCompany: 'City Builders' }, 'a bid number': { bidNumber: 'B-7' }, 'a pre-bid': { preBid: D(3) },
      'BuildingConnected': { source: 'BuildingConnected', websiteLead: undefined, origin: 'api' }, 'PlanHub': { source: 'PlanHub', websiteLead: undefined, origin: 'email' }, 'the bid watcher': { source: 'City of Memphis', websiteLead: undefined, origin: 'watch' }, 'plans to bid': { plansLinks: [{ url: 'https://plans.example.com/x' }], websiteLead: undefined, origin: 'email', source: 'E-mail' }, 'nobody knows from where': { source: 'Lead Inbox', leadKind: '', type: '', websiteLead: undefined, origin: 'email' },
      'a Google lead marked bad': Object.assign({}, LSA, { lsaCheck: 'bad' }), 'marked bad by a PM': Object.assign({}, LSA, { lsaCheck: 'pm_bad' }), 'lost': { stage: 'Lost' }, 'spam': { inboxState: 'spam' }, 'dismissed': { inboxState: 'dismissed' }, 'archived': { archived: true }, 'merged away': { mergedInto: 'LEADIN-x' }, 'no number, no e-mail': { phone: '' }, 'a job applicant': { websiteForm: 'Careers' }, 'keyed in from old records': { dataEntry: { via: 'x' } }, 'replied STOP': { phone: '9015551390' }, 'our own person': { name: 'Eddie Est', contactName: 'Eddie Est', phone: '9015552005' }, 'a customer we had': { name: 'Ellen Oldham', contactName: 'Ellen Oldham', phone: '9015557100' } };
    let k = 0; for (const n in no) { k++; const o = no[n]; book(inb('X' + k, o.name || 'Never Person' + String.fromCharCode(64 + k % 26 + 1), '90155513' + String(k).padStart(2, '0'), o), D(3)); T += 61e3; } await until(D(2) + ' 16:50');
    const bad = Object.keys(no).filter((n, i) => { const ph = 'phone' in no[n] ? no[n].phone : '90155513' + String(i + 1).padStart(2, '0'); return ph && welc(ph).length; }); ok(!bad.length && !SMS.some(x => /^Welcome/.test(x.Body)) && !MAIL.some(m => /^Welcome/.test(m.subject)), 'no welcome for: ' + Object.keys(no).join(', '), bad);
    ok(list('projects').filter(p => p.id !== 'P-old').every(p => /1390/.test(p.clientPhone)), 'and no job was made for them', list('projects').map(p => [p.client, p.leadId]));

    console.log('5. a person texts the appointment to the GrayCo number'); await world(paused); await until(D(0) + ' 09:30'); inb('T1', 'Tess Text', '9015551401'); T += 120e3;
    await MC._test.inboundSms({ From: '+19015552003', To: '+19015550000', Body: 'new appointment Tess Text 901-555-1401 T1 Inbox St Wed 10', MessageSid: 'SMT' + (++N), NumMedia: '0' }); await until(D(1) + ' 12:00'); one('9015551401', 'the same: one welcome with the appointment, one job');

    console.log('5b. the field form and the phone app (one form)'); await world(paused); await until(D(0) + ' 09:30');
    const fld = (l, date, o) => { const r = Object.assign({ id: 'SCHpm' + (++N), type: 'appointment', apptKind: 'Estimate', title: 'Estimate — ' + l.name, date, time: '10:30 AM', endTime: '', assignee: 'Pat Miller', pid: '', leadId: l.id, address: l.address, companyId: '', notes: '', source: 'GrayCo Field', scope: 'company', by: 'Pat Miller', createdBy: 'Pat Miller', createdAt: iso(T), updatedAt: iso(T) }, o || {}); put('schedule', r); return r; };
    fld(inb('F1', 'Fay Field', '9015551451'), D(2)); T += 61e3;
    { const l = inb('F2', 'Fred Form', '9015551452', LSA); put('projects', { id: 'PRJF2', name: l.name, client: l.name, clientPhone: '(901) 555-1452', address: l.address, status: 'bidding', type: 'Residential Reno', leadId: l.id, createdVia: 'lead inbox', pm: 'Pat Miller', createdAt: iso(T) }); fld(l, D(2), { pid: 'PRJF2' }); }
    await until(D(1) + ' 12:00'); one('9015551451', 'the lead picked in the form: one welcome, one job'); one('9015551452', '"Before you book" made the job on the page: one welcome, still one job');

    console.log('6. at once'); await world(paused); await until(D(0) + ' 09:00'); for (let i = 0; i < 40; i++) { book(inb('M' + i, 'Many Person' + String.fromCharCode(65 + i % 26) + String.fromCharCode(97 + Math.floor(i / 26)), '90155520' + String(i).padStart(2, '0')), D(3)); T += 30e3; } await until(D(0) + ' 16:50'); ok(SMS.length > 0 && SMS.length <= 12 && Object.values(SMS.reduce((o, x) => { o[x.To] = (o[x.To] || 0) + 1; return o; }, {})).every(n => n === 1), '40 booked in one day: ' + SMS.length + ' go (the daily limit of 12 holds), nobody twice', SMS.length);
    }
    /* 12/24 (security check of this branch + the owner's own words): what happens BETWEEN the booking and 9 AM counts, and who is never a customer */
    console.log('7. changed between the booking and 9 AM (' + H + ')'); await world(paused); await until(D(0) + ' 21:00'); const say7 = d => to(d).map(x => x.Body.slice(0, 70)).concat(MAIL.filter(m => JSON.stringify(m.to).includes(d)).map(m => 'mail ' + m.subject));
    const ch = { 'marked Lost': { stage: 'Lost' }, 'marked Lost (status)': { status: 'lost' }, 'a Google lead marked bad': { lsaCheck: 'bad' }, 'marked a duplicate': { inboxState: 'duplicate' }, 'merged into another': { mergedInto: 'LEADIN-z' }, 'archived': { archived: true }, 'dismissed': { inboxState: 'dismissed' }, 'deleted': { deleted: true }, 'not bidding': { notBidding: true } };
    let q = 0; const L7 = {}; for (const n in ch) { q++; const l = inb('Z' + q, 'Zed Person' + String.fromCharCode(64 + q), '901555160' + q, n.includes('Google') ? LSA : {}); L7[n] = l; book(l, D(3)); T += 61e3; }
    const cxl = inb('ZC', 'Cora Cancel', '9015551621'), cxr = book(cxl, D(3)); T += 61e3; const del = inb('ZD', 'Dora Deleted', '9015551622'), delr = book(del, D(3)); T += 61e3; const stay = inb('ZS', 'Sue Stays', '9015551623'); book(stay, D(3));
    await until(D(0) + ' 22:30'); const jobs7 = list('projects').length;
    for (const n in ch) upd('leads', L7[n].id, Object.assign({ updatedAt: iso(T) }, ch[n])); upd('schedule', cxr.id, { status: 'cancelled', updatedAt: iso(T) }); setKv('schedule', list('schedule').filter(r => r.id !== delr.id));
    await until(D(1) + ' 16:50'); const got7 = Object.keys(ch).filter(n => say7(L7[n].phone).length); ok(jobs7 > 5 && !got7.length, 'booked at 9 PM and before 9 AM the lead was ' + Object.keys(ch).join(', ') + ': no text, no e-mail', got7.map(n => [n, say7(L7[n].phone)]));
    ok(!say7(cxl.phone).length && !say7(del.phone).length, 'the appointment was cancelled or taken off the schedule meanwhile: nothing', [say7(cxl.phone), say7(del.phone)]); one(stay.phone, 'the one nothing changed on: the welcome at 9 AM');

    console.log('8. never a customer (' + H + ')'); await world(paused); await until(D(0) + ' 09:30');
    setKv('subs', [{ id: 'S1', name: 'Sam Sheetrock', company: 'Sheetrock Pros', phone: '(901) 555-1701', email: 'sam@example.com' }]); setKv('vendors', [{ id: 'V1', name: 'Vera Vendor', company: 'Tile Depot', phone: '9015551702', email: 'vera@example.com' }]);
    const nv = { 'a sub': inb('Q1', 'Samuel Rock', '9015551701'), 'a vendor (by e-mail)': inb('Q2', 'V Sells', '9015551792', { email: 'Vera@Example.com' }), 'staff (cell)': inb('Q3', 'Paddy Home', '9015559993'), 'a sub typed in by staff': lead('Rocky Sam', '901-555-1701') };
    for (const n in nv) { book(nv[n], D(3)); T += 61e3; }
    const pv = { 'private': { private: true, scope: 'personal' }, 'personal': { personal: true }, 'my own': { scope: 'mine' }, 'internal': { internal: true } }; const P8 = {}; let z = 0; for (const n in pv) { z++; P8[n] = inb('PV' + z, 'Priv Person' + String.fromCharCode(64 + z), '901555171' + z); book(P8[n], D(3), pv[n]); T += 61e3; }
    /* the same on a job staff made themselves */
    const pj = inb('PJ', 'Jo Private', '9015551721'); put('projects', { id: 'PRJPV', name: 'Jo Private', client: 'Jo Private', clientPhone: '9015551721', status: 'bidding', type: 'Residential Reno', leadId: pj.id, pm: 'Pat Miller', createdAt: iso(T), createdBy: 'Owen Admin' }); book(pj, D(3), { pid: 'PRJPV', private: true, scope: 'personal' });
    /* claims@: the insured gets the ONE welcome when staff book the visit; not when the number on the lead is the adjuster's */
    const CL = { source: 'Claims e-mail (claims@)', origin: 'claims', sourceKind: 'claims-email', websiteLead: false, websiteForm: '', type: 'insurance', leadKind: '', isInsurance: true, claimNumber: 'CLM-7', carrier: 'Example Mutual' };
    const c1 = inb('CL1', 'Ina Insured', '9015551731', Object.assign({ notes: 'Adjuster: Al Adjuster · 901-555-1799 · al@example.com\nFrom: Al <al@example.com>' }, CL)); book(c1, D(3)); T += 61e3; const c2 = inb('CL2', 'Ivan Insured', '9015551732', Object.assign({ notes: 'New claim\nAdjuster: Ann Adjuster · (901) 555-1732' }, CL)); book(c2, D(3));
    await until(D(2) + ' 16:50'); const g8 = Object.keys(nv).filter(n => welc(nv[n].phone.replace(/\D/g, '')).length || MAIL.some(m => /^Welcome/.test(m.subject) && JSON.stringify(m.to).toLowerCase().includes(String(nv[n].email || 'no-mail')))); ok(!g8.length, 'on our own sub, vendor or staff list: ' + Object.keys(nv).join(', '), g8);
    const p8 = Object.keys(P8).filter(n => say7(P8[n].phone).length); ok(!p8.length && !say7('9015551721').length, 'an appointment marked private, personal, my own or internal: nothing', p8.concat(say7('9015551721')));
    one('9015551731', 'an insurance lead from claims@, visit booked: the one welcome'); ok(!say7('9015551732').length, 'the number on it is the adjuster\'s: nothing to the adjuster', say7('9015551732'));
  }
  ok(!NIGHT.length, 'nothing left outside 9 AM-5 PM', NIGHT);
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
function s0(v){ return v == null ? '' : String(v); }
