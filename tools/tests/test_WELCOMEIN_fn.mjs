// test_WELCOMEIN_fn.mjs [worktree] — owner 12/23: "The welcome text should already be made if we put the lead and appointment in our system, PM,
// office, admin, whoever, but sometimes it falls through appointments." Every way a person puts a customer in → exactly ONE welcome with the
// portal link, ever; 9 AM–5 PM; never an old or imported record, never a batch; STOP respected. The records have the shapes the CRM's own
// forms save (desktop ＋ Add lead, Log a phone call, the phone's 📅 New appointment, the Schedule page, 📷 GrayCo Photos).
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
USERS.push({ id: 'u-adm', name: 'Owen Admin', email: 'owner@grayco-cs.com', role: 'Admin', phone: '9015552001', active: true });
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
  setKv('schedule', []); T = CT('2026-12-28 08:00'); if (paused === false) T = CT('2027-01-04 08:00'); await W.tick({}); T += 600e3; await W.tick({});
}
let N = 0;
const lead = (name, ph, o) => { const r = Object.assign({ id: 'LEADT' + (++N), name, client: name, contactName: name, contact: name, phone: ph, email: '', address: N + '1 Entry St', type: 'Residential Reno', stage: 'New Lead', status: 'new', priority: 'Medium', source: 'Yard sign', scope: 'needs a new roof', createdBy: 'Owen Admin', createdByEmail: 'owner@grayco-cs.com', createdVia: 'desk', createdAt: iso(T), updatedAt: iso(T) }, o || {}); put('leads', r); return r; };
const appt = (o) => { const r = Object.assign({ id: 'SCH' + (++N), type: 'appointment', apptKind: 'Estimate', title: 'Estimate — customer', time: '10:00 AM', endTime: '', assignee: 'Pat Miller', pid: '', leadId: '', address: N + '2 Appt Ave', scope: 'company', source: 'GrayCo Field', by: 'Pat Miller', createdBy: 'Pat Miller', createdAt: iso(T), updatedAt: iso(T) }, o); put('schedule', r); return r; };
const one = (d, n, extra) => ok(welc(d).length === 1 && to(d).length === 1 && /https:\/\/portal\.grayco-cs\.com\/#t=/.test(welc(d)[0].Body) && jobsOf(d).length === 1 && (!extra || extra(welc(d)[0].Body)), n, { texts: to(d).map(x => x.Body.slice(0, 160)), jobs: jobsOf(d).map(p => [p.id, p.status]) });

(async () => {
  for (const paused of [true, false]) {
    const D = d => new Date(Date.parse(paused ? '2026-12-28T12:00:00Z' : '2027-01-04T12:00:00Z') + d * 86400e3).toISOString().slice(0, 10), H = paused ? 'data-entry mode on' : 'after January 1';
    console.log('1. a new lead typed in (' + H + ')'); await world(paused);
    await until(D(0) + ' 09:00'); lead('Ada Admin-Lead', '9015551101'); T += 60e3;
    await until(D(0) + ' 10:00'); lead('Olga Office-Lead', '9015551102', { createdBy: 'Olive Office', createdByEmail: EM.off, id: 'LCALL_1', source: 'Phone call', origin: 'phone', phoneCall: true, addedBy: 'Olive Office' });
    await until(D(0) + ' 11:00'); const pl = lead('Paul Pm-Lead', '9015551103', { createdBy: 'Pat Miller', createdByEmail: EM.pat, pm: 'Pat Miller', assignedTo: 'Pat Miller' });
    await until(D(0) + ' 12:00'); lead('Etta Est-Lead', '9015551104', { createdBy: 'Eddie Est', createdByEmail: EM.est, estimator: 'Eddie Est' });
    await until(D(0) + ' 16:30');
    one('9015551101', 'typed by an admin → one welcome with the portal link, one job'); one('9015551102', 'by the office (📞 Log a phone call)'); one('9015551103', 'by a PM'); one('9015551104', 'by an estimator');
    const pj = jobsOf('9015551103')[0] || {}; ok(pj.leadId === pl.id && pj.pm === 'Pat Miller' && pj.status === 'bidding' && !!pj.autoPO && /new roof/.test(pj.scope + pj.notes), 'its job: the lead\'s own, Bidding, a PO, the PM, the words', pj);

    console.log('2. an appointment made from the lead'); await world(paused); await until(D(0) + ' 09:30');
    const l2 = lead('Beth Booked', '9015551201', { createdBy: 'Pat Miller', pm: 'Pat Miller' }); T += 120e3;
    appt({ id: 'SCH_SPM_1', leadId: l2.id, date: D(2), time: '14:00', type: 'site visit', apptKind: 'site visit', title: '🏠 Site visit — Beth Booked', source: 'sendpm', scope: 'job', assigneeEmail: EM.pat, address: l2.address, addedAt: iso(T) });
    await until(D(1) + ' 12:00'); one('9015551201', 'no job and no CRM open anywhere → ONE welcome that says when we come (it was dropped after 30 minutes)', b => /Your appointment: /.test(b));
    ok(list('schedule')[0].pid === (jobsOf('9015551201')[0] || {}).id, 'the appointment is on the job', list('schedule')[0]);

    console.log('3. an appointment put straight in, no lead first'); await world(paused); await until(D(0) + ' 09:30');
    appt({ title: 'Estimate — Cora Straight', customer: 'Cora Straight', phone: '(901) 555-1301', date: D(2) });
    await until(D(0) + ' 10:30'); const l3 = lead('Cody Phoneform', '9015551302', { id: 'LFLD_1', source: 'GrayCo Field', leadSource: 'Staff', stage: 'Site Visit', createdBy: 'Pat Miller', addedBy: 'Pat Miller', pm: 'Pat Miller', customerId: 'CFLD_1', apptDate: D(2) }); put('customers', { id: 'CFLD_1', name: 'Cody Phoneform', phone: '9015551302', address: l3.address, source: 'GrayCo Field', createdBy: 'Pat Miller', createdAt: iso(T), leadId: l3.id });
    appt({ title: 'Estimate — Cody Phoneform', leadId: l3.id, date: D(2) });
    await until(D(0) + ' 11:30'); appt({ title: 'Estimate - Cleo Desktop 901-555-1303', apptKind: undefined, source: undefined, date: D(3), notes: 'gate code 4411' });
    await until(D(0) + ' 16:30');
    one('9015551301', 'name + phone on the appointment, nothing else in the CRM', b => /Your appointment: /.test(b)); one('9015551302', 'the phone\'s 📅 New appointment → ＋ A new customer', b => /Your appointment: /.test(b)); one('9015551303', 'the Schedule page, the number typed in the title', b => /Your appointment: /.test(b));
    ok((jobsOf('9015551303')[0] || {}).client === 'Cleo Desktop', 'the name read out of the title', (jobsOf('9015551303')[0] || {}).client);

    console.log('4. the phone / e-mail comes later'); await world(paused); await until(D(0) + ' 09:30');
    const l4 = lead('Dora Later', ''), l5 = lead('Dean Visit', '', { createdBy: 'Pat Miller', pm: 'Pat Miller' }); appt({ leadId: l5.id, date: D(0), time: '1:00 PM', title: 'Estimate — Dean Visit' }); const a6 = appt({ title: 'Estimate — Dina Row', customer: 'Dina Row', date: D(0), time: '11:00 AM' }); const l7 = lead('Dale Mail', '');
    await until(D(0) + ' 13:40'); ok(!SMS.length && !MAIL.length, 'no phone, no e-mail → nothing yet', SMS.length); upd('leads', l5.id, { phone: '9015551402' }); upd('schedule', a6.id, { phone: '901-555-1403' });
    await until(D(1) + ' 10:00'); upd('leads', l4.id, { phone: '(901) 555-1401' }); upd('leads', l7.id, { email: 'dale@example.com' }); await until(D(1) + ' 16:30');
    one('9015551401', 'a lead: the phone added the next day → the welcome goes then'); one('9015551402', 'the phone added at the visit, after its time → still the welcome, no old appointment in it', b => !/appointment/i.test(b.split('portal.grayco')[0])); one('9015551403', 'the same on an appointment with no lead', b => !/Your appointment: /.test(b));
    ok(MAIL.filter(m => m.to[0] === 'dale@example.com').length === 1, 'only an e-mail → one welcome e-mail', MAIL.length);

    console.log('5. saved with no signal, uploaded later'); await world(paused); await until(D(0) + ' 09:30');
    const t0 = T; await until(D(0) + ' 14:30'); const l8 = lead('Finn Offline', '9015551501', { createdAt: iso(t0), createdBy: 'Pat Miller', pm: 'Pat Miller' }); appt({ leadId: l8.id, date: D(0), time: '1:00 PM', createdAt: iso(t0), title: 'Estimate — Finn Offline' });
    const l9 = lead('Faye Offline', '9015551502', { createdAt: iso(t0), createdBy: 'Pat Miller', pm: 'Pat Miller' }); appt({ leadId: l9.id, date: D(1), time: '2:00 PM', createdAt: iso(t0), title: 'Estimate — Faye Offline' });
    await until(D(0) + ' 16:50'); one('9015551501', 'the visit was over before the phone had signal → the welcome still goes', b => !/Your appointment: /.test(b)); one('9015551502', 'the visit still ahead → the welcome says when', b => /Your appointment: /.test(b));

    console.log('6. 📷 the photo job from the phone Home'); await world(paused); await until(D(0) + ' 13:00');
    put('projects', { id: 'PRJPH1', name: 'Gina Photo', client: 'Gina Photo', clientPhone: '(901) 555-1601', address: '61 Photo St', type: 'Residential Reno', status: 'bidding', createdFrom: 'GrayCo Photos (phone Home)', createdBy: 'Pat Miller', pm: 'Pat Miller', createdAt: iso(T) }); put('gc_photos', { id: 'ph1', jobId: 'PRJPH1', at: iso(T + 60e3), by: 'Pat Miller', source: 'camera', shared: false });
    await until(D(0) + ' 14:00'); one('9015551601', 'first photos → one welcome');

    console.log('7. exactly one, ever'); await world(paused); await until(D(0) + ' 09:30');
    const h1 = lead('Hal Once', '9015551701', { email: 'hal@example.com' }); appt({ leadId: h1.id, date: D(3), title: 'Estimate — Hal Once' }); await until(D(0) + ' 12:00');
    lead('Hal Again', '9015551701', { address: '9 Second St' }); lead('H. Once', '9015551799', { email: 'hal@example.com', address: '10 Third St' }); appt({ customer: 'Hal Once', phone: '9015551701', title: 'Estimate — Hal Once', date: D(4), address: '77 Fourth St' });
    const hj = jobsOf('9015551701')[0]; if (hj) put('gc_photos', { id: 'ph2', jobId: hj.id, at: iso(T), by: 'Pat Miller', source: 'camera', shared: true }); await until(D(3) + ' 16:30');
    ok(welc('9015551701').length === 1 && !welc('9015551799').length && MAIL.filter(m => /^Welcome/.test(m.subject)).length === 1, 'a lead, an appointment, a second lead, the same e-mail under another phone, photos → one welcome', { a: welc('9015551701').length, b: welc('9015551799').length, m: MAIL.map(m => m.subject) });
    await until(D(4) + ' 10:00'); const p = lead('Pia Page', '9015551702', { pm: 'Pat Miller', createdBy: 'Pat Miller' }); T += 60e3;
    put('projects', { id: 'PRJPAGE', name: 'Pia Page', client: 'Pia Page', clientPhone: '9015551702', address: p.address, status: 'bidding', leadId: p.id, createdVia: 'lead inbox', pm: 'Pat Miller', createdAt: iso(T) });
    await until(D(4) + ' 16:00'); one('9015551702', 'a CRM page made the lead\'s job itself → one welcome, still one job');

    console.log('8. the hours'); await world(paused); await until(D(0) + ' 17:30'); const e1 = lead('Ivy Evening', '9015551801', { createdBy: 'Pat Miller', pm: 'Pat Miller' }); appt({ leadId: e1.id, date: D(1), time: '8:00 AM', title: 'Estimate — Ivy Evening' });
    await until(D(1) + ' 08:55'); ok(!SMS.length, 'put in at 5:30 PM → nothing in the evening or the early morning', SMS.length); await until(D(1) + ' 09:30'); one('9015551801', 'the visit was at 8:00, before customer hours → the welcome goes from 9:00 (it was dropped for good)', b => !/Your appointment: /.test(b));

    console.log('9. who never gets one'); await world(paused); await until(D(0) + ' 09:30');
    upd('leads', 'LEADBEFORE', { updatedAt: iso(T), notes: 'touched' }); appt({ id: 'S-b', leadId: 'LEADBEFORE', date: D(2), title: 'Estimate — Before Rule', createdAt: '2026-12-15T15:30:00Z' });
    const no = [['old customer, a new lead', () => lead('Ellen Oldham', '9015557100')], ['imported', () => lead('Imp Orted', '9015551901', { importedAt: iso(T) })], ['typed from old records', () => lead('Data Entry', '9015551902', { dataEntry: { via: 'x' } })], ['a Google lead nobody qualified', () => lead('Goo Gle', '9015551903', { id: 'LEADIN-77', inboxId: 'LI-77', source: 'Google Local Services', lsaCheck: 'pending', createdBy: '' })],
      ['a website lead', () => lead('Web Site', '9015551904', { websiteLead: true, source: 'Website' })], ['a GC / commercial bid', () => lead('Big Builder Inc', '9015551905', { type: 'Commercial', gc: 'Big Builder Inc', bidDue: D(3) })], ['marked Lost', () => lead('Los T', '9015551906', { stage: 'Lost' })], ['written down after the visit', () => appt({ customer: 'Past Visit', phone: '9015551907', date: '2026-12-02', title: 'Estimate — Past Visit' })],
      ['our own person', () => appt({ customer: 'Eddie Est', phone: '9015552005', date: D(2), title: 'Meeting — Eddie Est' })], ['a personal appointment', () => appt({ customer: 'Den Tist', phone: '9015551908', date: D(2), title: 'Appointment — Den Tist', private: true })], ['a sub\'s day', () => appt({ vendor: 'Sam Sub', customer: 'Sam Sub', phone: '9015551909', date: D(2), title: 'Estimate' })]];
    no.forEach(x => { x[1](); T += 90e3; }); setKv('gc_sms_state', { optout: { '9015551910': { at: iso(T) } } }); lead('Stop Ped', '9015551910'); await until(D(2) + ' 16:50');
    ok(!SMS.length && !MAIL.length, 'nobody of: before the rule, ' + no.map(x => x[0]).join(', ') + ', replied STOP', SMS.map(x => x.To + ' ' + x.Body.slice(0, 60)));
    ok(list('projects').filter(p => !/^P-old$/.test(p.id)).every(p => /Stop Ped/.test(p.client)), 'and no job was made for them', list('projects').map(p => p.client));

    console.log('10. many at once'); await world(paused); await until(D(0) + ' 09:00');
    for (let i = 0; i < 30; i++) lead('Bulk ' + i, '90155530' + String(i).padStart(2, '0'), { createdAt: iso(T + i * 1000) }); await until(D(0) + ' 16:50'); ok(!SMS.length && list('projects').length === 1, 'a list of 30 put in at once: nothing goes, no jobs', { n: SMS.length, j: list('projects').length });
    await world(paused); await until(D(0) + ' 09:00'); for (let i = 0; i < 40; i++) { lead('Busy ' + i, '90155540' + String(i).padStart(2, '0'), { createdAt: iso(T - i * 0) }); T += 61e3; } const by = {}; let c0 = 0; await until(D(0) + ' 16:50'); const n1 = SMS.length;
    const cards = list('gc_approval_queue').filter(x => /mass|limit|many/i.test(x.id + ' ' + x.title)); ok(n1 > 0 && n1 <= 12, '40 different customers typed in one morning: ' + n1 + ' welcomes that day (never more than 12)', n1); console.log('     a person sees the rest: ' + JSON.stringify(cards.map(x => x.title)).slice(0, 200) + ' · waiting in the welcome list: ' + (st().items || []).filter(i => i.status === 'held').length);
    ok(Object.values(SMS.reduce((o, x) => { o[x.To] = (o[x.To] || 0) + 1; return o; }, {})).every(n => n === 1), 'nobody twice');
  }
  console.log('11. the switch'); process.env.ENTRY_WELCOME_OFF = '1'; await world(true); await until('2026-12-28 09:30'); lead('Swi Tch', '9015552101'); const sl = lead('Swa Appt', '9015552102'); appt({ leadId: sl.id, date: '2026-12-30', title: 'Estimate — Swa Appt' }); await until('2026-12-28 12:00');
  ok(!to('9015552101').length && welc('9015552102').length === 1, 'ENTRY_WELCOME_OFF=1: a lead alone sends nothing, an appointment still does', SMS.length); delete process.env.ENTRY_WELCOME_OFF;
  ok(!NIGHT.length, 'over the whole test nothing left outside 9 AM–5 PM', NIGHT);
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
