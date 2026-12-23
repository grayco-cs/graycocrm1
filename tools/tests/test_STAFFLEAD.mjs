// test_STAFFLEAD.mjs — patch STAFFLEAD (offline): GrayCo staff text the GrayCo number to add a lead, an appointment or schedule work.
// The real-user case first: the owner (Admin) texted "Add this phone number and name as a lead <name> <phone>. Attic build out …" and got
// "your text was not sent to anyone". Made-up names / numbers only. Mocks: Supabase REST (in-memory gc_kv), Twilio, Resend.
// Usage: node tools/tests/test_STAFFLEAD.mjs [functionsDir | repo folder]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
let SRC = path.resolve(process.argv[2] || path.join(HERE, '../../netlify/functions'));
if (!fs.existsSync(path.join(SRC, 'missed-call.js'))) SRC = path.join(SRC, 'netlify/functions');   /* the repo folder works too */
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', OWNER_EMAILS: 'owner@grayco-cs.com', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', TEXTIN_INLINE: '1' });
['ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }
const KV = new Map(), SMS = [], MAIL = [];
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => Buffer.from('img') });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => (KV.get(k) || {}).value;
const STORED = [];
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname.startsWith('/storage/v1/object/')) { STORED.push(u.pathname); return J(200, {}); }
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
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body)); return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const MC = require(path.join(SRC, 'missed-call.js'));
let SL = null; try { SL = require(path.join(SRC, '_lib/stafflead.js')); } catch (e) { SL = null; }
const NOW = Date.parse('2026-12-21T16:00:00Z');   /* Mon 12/21 10:00 AM Central */
if (SL) SL._D.now = () => NOW;
const ADMIN = '9015550111', OFFICE = '9015550122', SUB = '9015550133', LEADPH = '9015550100';
const leads = () => (getKv('gc_lead_inbox') || []).filter(x => x && !x.stub);
const byPhone = ph => leads().filter(x => (x.contact || {}).phone && x.contact.phone.replace(/\D/g, '').endsWith(ph));
const listOf = k => { let v = getKv(k); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return Array.isArray(v) ? v : (v && (v.list || v.v || v.items)) || []; };
const work = () => listOf('schedule').filter(x => x.type === 'work');   /* TEXTJOB: a customer's texted appointment is on the job's schedule too */
const appts = () => listOf('gc_text_appts');
const lastTo = ph => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(ph)).slice(-1)[0];
const toLead = ph => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(ph));
function world(){
  KV.clear(); SMS.length = 0; MAIL.length = 0;
  setKv('users', [
    { id: 'u1', name: 'Owen Admin', email: 'owner@grayco-cs.com', role: 'Admin', active: true, phone: '(901) 555-0111' },
    { id: 'u2', name: 'Olive Office', email: 'office@grayco-cs.com', role: 'Office Manager', active: true, phone: '901-555-0122' },
    { id: 'u3', name: 'Sam Super', email: 'super@grayco-cs.com', role: 'Superintendent', active: true, phone: '901-555-0144' }]);
  setKv('subs', [{ id: 's1', name: 'Rex Roofing', phone: '901-555-0133' }]);
  setKv('projects', [
    { id: 'P1', name: 'Hill Kitchen', client: 'Ann Hill', autoPO: 'Z4101', address: '77 Maple Dr, Memphis, TN', status: 'In Progress' },
    { id: 'P2', name: 'Hill Bath', client: 'Bo Hill', autoPO: 'Z4102', address: '77 Maple Dr Unit B, Memphis, TN', status: 'In Progress' }]);
  setKv('customers', []); setKv('leads', []); setKv('gc_job_messages', []); setKv('gc_office_tasks', []); setKv('schedule', []);
  /* the owner's cell is in the 🔔 alerts table (the "not sent to anyone" answer came from there) */
  setKv('gc_sms_alerts', { at: 'x', people: { 'owner@grayco-cs.com': { on: true, phone: ADMIN, newAll: true }, 'office@grayco-cs.com': { on: true, phone: OFFICE, newAll: true } } });
}
let n = 0;
const sms = (from, body, extra) => MC._test.inboundSms(Object.assign({ From: '+1' + from, To: '+19015550000', Body: body, MessageSid: 'SMT' + (++n) }, extra || {}));

(async () => {
  world();
  /* ── 1. exactly what the owner did ── */
  const OWNER_TEXT = 'Add this phone number and name as a lead Jordan Pratt +1 (901) 555-0100. Attic build out he will finish the drywall before we do the build out';
  let r = await sms(ADMIN, OWNER_TEXT);
  let reply = lastTo(ADMIN);
  ok(!(reply && /not sent to anyone/.test(reply.Body)), 'the owner is no longer told "your text was not sent to anyone"', reply && reply.Body);
  const L1 = byPhone(LEADPH)[0];
  ok(!!L1, 'a lead exists in the Lead Inbox with that phone', leads().map(x => x.contact));
  ok(L1 && L1.contact.name === 'Jordan Pratt' && L1.contact.phone === '(901) 555-0100', 'name + normalized phone', L1 && L1.contact);
  ok(L1 && /^Attic build out he will finish the drywall/.test(L1.scope), 'the rest of the words are the scope / note', L1 && L1.scope);
  ok(L1 && L1.source === 'Text from Admin' && L1.leadExtra.addedByEmail === 'owner@grayco-cs.com', 'source "Text from Admin", created by the sender', L1 && { s: L1.source, x: L1.leadExtra });
  ok(L1 && L1.leadExtra.unassigned === true && !!L1.leadExtra.receivedAt, 'shows as 📥 New (unassigned, received now) at the top of Leads', L1 && L1.leadExtra);
  ok(L1 && !L1.address && !L1.contact.email, 'nothing invented (no address / e-mail in the text → blank)', L1 && { a: L1.address, e: L1.contact.email });
  ok(reply && /^GrayCo: Lead added — Jordan Pratt, 0100\. Job [A-Z]\d{4} made\.$/.test(reply.Body), 'reply: "GrayCo: Lead added — Jordan Pratt, 0100. Job <PO> made." (TEXTJOB, owner 12/23)', reply && reply.Body);
  ok(toLead(LEADPH).length === 0 && !MAIL.some(x => JSON.stringify(x).includes('555-0100')), 'nothing sent to the lead (no text, no e-mail)', toLead(LEADPH));
  ok(SMS.filter(x => !String(x.To).endsWith(ADMIN)).length === 0, 'no lead texts / pushes to anyone else', SMS.map(x => x.To));
  /* a Twilio retry → handled once */
  const before = SMS.length;
  await MC._test.inboundSms({ From: '+1' + ADMIN, To: '+19015550000', Body: OWNER_TEXT, MessageSid: 'SMT1' });
  ok(SMS.length === before && byPhone(LEADPH).length === 1, 'a Twilio retry adds nothing and answers once');

  /* ── 2. the same phone again → a note on that lead, no second lead ── */
  r = await sms(OFFICE, 'new lead Jordan Pratt 901-555-0100 wants a second quote for the porch');
  reply = lastTo(OFFICE);
  ok(byPhone(LEADPH).length === 1, 'duplicate phone: still ONE lead');
  ok(byPhone(LEADPH)[0].notes.some(x => /Olive Office: wants a second quote/.test(x)), 'the note is added to the existing lead', byPhone(LEADPH)[0].notes);
  ok(reply && reply.Body === 'GrayCo: Already a lead — note added to Jordan Pratt.', 'reply: "Already a lead — note added to Jordan Pratt."', reply && reply.Body);

  /* ── 3. no phone → not added ── */
  r = await sms(ADMIN, 'add lead Pat Quinn roof leak');
  ok(lastTo(ADMIN).Body === 'GrayCo: Not added — I need a name and phone.', 'no phone → "Not added — I need a name and phone."', lastTo(ADMIN).Body);

  /* ── 4. a sub's number → refused (goes on as before: no staff lead, no "Lead added") ── */
  r = await sms(SUB, 'add lead Max Lowe 901-555-0155 deck job');
  ok(!SMS.some(x => String(x.To).endsWith(SUB) && /Lead added/.test(x.Body)) && !leads().some(x => /^Text from/.test(x.source || '')  && /Max Lowe/.test(JSON.stringify(x.contact))), 'a sub texting "add lead" is refused', r);
  ok(!r.staffLead, 'the sub path is not the staff lead path', r);
  /* a super (not in the allowed roles) → not this path */
  r = await sms('9015550144', 'add lead Max Lowe 901-555-0155 deck job');
  ok(!r.staffLead, 'a superintendent is not this path (roles: admin / office / PM / APM / estimator / marketing)', r);

  /* ── 5. lead + appointment in the first text; reply-to-add ── */
  r = await sms(ADMIN, 'New lead Casey Ford 901-555-0177 roof leak appointment Wed 2pm');
  const L2 = byPhone('9015550177')[0], a2 = appts().find(a => a.leadId === (L2 && L2.id));
  ok(L2 && L2.contact.name === 'Casey Ford' && /roof leak/.test(L2.scope), 'lead + appointment: the lead', L2 && { c: L2.contact, s: L2.scope });
  ok(a2 && a2.date === '2026-12-23' && a2.time === '14:00' && a2.byEmail === 'owner@grayco-cs.com', 'lead + appointment: on the sender\'s schedule, Wed 12/23 2 PM, linked to the lead', appts());
  ok(/^GrayCo: Lead added — Casey Ford, 0177\. Job [A-Z]\d{4} made\. Appointment set — Casey Ford, Wed 12\/23 2:00 PM\.$/.test(lastTo(ADMIN).Body), 'reply: lead added + appointment set', lastTo(ADMIN).Body);
  r = await sms(ADMIN, 'new appointment Dana Reed 901-555-0188 455 Oak St Thu 10am');
  const L3 = byPhone('9015550188')[0], a3 = appts().find(a => a.leadId === (L3 && L3.id));
  ok(L3 && L3.contact.name === 'Dana Reed' && L3.address === '455 Oak St', '"new appointment <name> <phone> <address>" → a lead with the address', L3 && { c: L3.contact, a: L3.address });
  ok(a3 && a3.date === '2026-12-24' && a3.time === '10:00', '… and the appointment Thu 12/24 10 AM', appts());
  r = await sms(ADMIN, 'appointment Fri 3pm');
  let a4 = appts().slice(-1)[0];
  ok(a4 && a4.leadId === L3.id && a4.date === '2026-12-25' && a4.time === '15:00', 'reply-to-add: "appointment Fri 3pm" → the lead just texted in', a4);
  ok(lastTo(ADMIN).Body === 'GrayCo: Appointment set — Dana Reed, Fri 12/25 3:00 PM.', 'reply-to-add answer', lastTo(ADMIN).Body);
  r = await sms(ADMIN, 'Sat 9am');
  a4 = appts().slice(-1)[0];
  ok(a4 && a4.leadId === L3.id && a4.date === '2026-12-26' && a4.time === '09:00', 'reply-to-add: just "Sat 9am" works too', a4);

  /* ── 6. the owner's short texts ── */
  r = await sms(ADMIN, 'appointment at 230 with mr brown');
  let a = appts().slice(-1)[0];
  ok(a && a.date === '2026-12-21' && a.time === '14:30' && /Mr Brown/.test(a.title) && !a.leadId && !a.pid, '"appointment at 230 with mr brown" → today 2:30 PM, personal, titled Mr Brown', a);
  ok(lastTo(ADMIN).Body === 'GrayCo: Appointment set — Mr Brown, today 2:30 PM.', 'reply "Appointment set — Mr Brown, today 2:30 PM."', lastTo(ADMIN).Body);
  ok(byPhone('').length === leads().length && !leads().some(x => /Brown/.test(JSON.stringify(x.contact))), 'no lead made for Mr Brown');
  r = await sms(ADMIN, 'appt tomorrow 10 with Smith');
  a = appts().slice(-1)[0];
  ok(a && a.date === '2026-12-22' && a.time === '10:00' && /Smith/.test(a.title), '"appt tomorrow 10 with Smith" → 12/22 10 AM', a);
  ok(lastTo(ADMIN).Body === 'GrayCo: Appointment set — Smith, tomorrow 12/22 10:00 AM.', 'reply says tomorrow 12/22', lastTo(ADMIN).Body);
  r = await sms(ADMIN, 'appointment at 9 with Green');
  a = appts().slice(-1)[0];
  ok(a && a.date === '2026-12-22' && a.time === '09:00', 'past time today (9 AM at 10 AM) → tomorrow', a);
  ok(lastTo(ADMIN).Body === 'GrayCo: Appointment set — Green, tomorrow 12/22 9:00 AM.', 'reply says the date', lastTo(ADMIN).Body);
  r = await sms(ADMIN, 'appointment at 7 with Jones');
  a = appts().slice(-1)[0];
  ok(a && a.time === '07:00', 'a bare 7 = 7:00 AM', a);
  r = await sms(ADMIN, 'appointment 7pm with Jones');
  a = appts().slice(-1)[0];
  ok(a && a.date === '2026-12-21' && a.time === '19:00', '"7pm" = 7:00 PM (typed pm wins)', a);
  /* "with <name>" that matches exactly one open lead → linked */
  r = await sms(ADMIN, 'appointment 4pm with Casey Ford');
  a = appts().slice(-1)[0];
  ok(a && a.leadId === L2.id, '"with <name>" matching exactly one open lead → linked to it', a);
  const nA = appts().length;
  r = await sms(ADMIN, 'appointment with Smith tomorrow');
  ok(appts().length === nA && lastTo(ADMIN).Body === 'GrayCo: Not added — what day and time?', 'no time → "Not added — what day and time?" (nothing guessed)', lastTo(ADMIN).Body);
  r = await sms(ADMIN, 'appointment tomorrow morning with Smith');
  ok(appts().length === nA && /what day and time/.test(lastTo(ADMIN).Body), '"morning" → asks', lastTo(ADMIN).Body);

  /* ── 7. emergencies: no am / pm → ask ── */
  r = await sms(ADMIN, 'emergency appointment at 7 with Davis');
  ok(appts().length === nA && lastTo(ADMIN).Body === 'GrayCo: Emergency — 7 AM or 7 PM? Reply AM or PM.', 'emergency with a bare 7 → asks AM or PM', lastTo(ADMIN).Body);
  r = await sms(ADMIN, 'PM');
  a = appts().slice(-1)[0];
  ok(a && a.time === '19:00' && a.date === '2026-12-21' && /Davis/.test(a.title), 'reply "PM" → 7:00 PM set', a);
  ok(lastTo(ADMIN).Body === 'GrayCo: Appointment set — Davis, today 7:00 PM.', 'answer after PM', lastTo(ADMIN).Body);
  r = await sms(ADMIN, 'emergency 2am water leak with Lee');
  a = appts().slice(-1)[0];
  ok(a && a.time === '02:00' && a.date === '2026-12-22' && /Lee/.test(a.title), '"emergency 2am water leak with Lee" → 2:00 AM set directly (overnight OK)', a);

  /* ── 8. jobs by PO / address / job name ── */
  r = await sms(OFFICE, 'schedule 77 Maple Dr drywall Mon-Wed');
  ok(/^GrayCo: Not added — which job\? Z4101 Hill Kitchen \/ Z4102 Hill Bath/.test(lastTo(OFFICE).Body) && !work().length, 'two jobs at that address → asks which (job names / POs only)', lastTo(OFFICE).Body);
  ok(!/555|@/.test(lastTo(OFFICE).Body), 'the choices carry no customer phone / e-mail');
  r = await sms(OFFICE, 'schedule Z4101 drywall 12/28-12/30');
  const sr = work()[0];
  ok(sr && sr.pid === 'P1' && sr.date === '2026-12-28' && sr.endDateSch === '2026-12-30' && sr.type === 'work' && sr.scope === 'company' && /drywall/.test(sr.title), 'schedule by PO → a work row on that job, 12/28–12/30', sr);
  ok(lastTo(OFFICE).Body === 'GrayCo: Scheduled — Z4101 Hill Kitchen, drywall, Mon 12/28–Wed 12/30.', 'reply "Scheduled — …"', lastTo(OFFICE).Body);
  r = await sms(OFFICE, 'schedule Hill Bath tile Tue');
  const sr2 = work()[1];
  ok(sr2 && sr2.pid === 'P2' && sr2.date === '2026-12-22' && /tile/.test(sr2.title), 'schedule by job name', sr2);
  r = await sms(OFFICE, 'schedule Z4101 paint');
  ok(lastTo(OFFICE).Body === 'GrayCo: Not added — what day(s)?', 'schedule with no day → asks', lastTo(OFFICE).Body);
  r = await sms(ADMIN, 'appointment Hill Kitchen Fri 9am walkthrough');
  a = appts().slice(-1)[0];
  ok(a && a.pid === 'P1' && a.date === '2026-12-25' && a.time === '09:00', 'appointment by job name → linked to that job, on the sender\'s schedule', a);
  ok(lastTo(ADMIN).Body === 'GrayCo: Appointment set — Z4101 Hill Kitchen, Fri 12/25 9:00 AM.', 'reply names the job', lastTo(ADMIN).Body);
  r = await sms(ADMIN, 'appointment 77 Maple Dr Fri 1pm');
  ok(/which job\?/.test(lastTo(ADMIN).Body), 'appointment at an address two jobs share → asks which', lastTo(ADMIN).Body);

  /* ── nobody outside GrayCo heard a thing ── */
  const staffNums = [ADMIN, OFFICE, SUB, '9015550144'];
  ok(SMS.every(x => staffNums.some(p => String(x.To).endsWith(p))), 'every text went to the staff sender only — never to a lead / customer', SMS.map(x => x.To));
  ok(!SMS.some(x => String(x.To).endsWith(SUB) && /GrayCo: (Lead added|Appointment set|Scheduled)/.test(x.Body)), 'the sub got no staff answer');

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
