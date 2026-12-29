/* TEXTFIRST (owner 11/10): whoever gets a lead / CRM alert by text gets no e-mail / push for it too. node tools/tests/test_TEXTFIRST.js (mocked; nothing sent) */
'use strict';
const assert = require('assert'), path = require('path');
process.env.TWILIO_FROM = '+19015550999'; process.env.RESEND_API_KEY = 'k';
const SA = require(path.join(__dirname, '../../netlify/functions/_lib/smsalert.js'));
/* TEXTRULES (owner 12/11): an Owner gets a new-lead text only for a lead assigned to them — this test is about "texted → no e-mail too",
   so its leads are the Owners' (Wesley assigned, Nick on it) unless a lead names its own person */
const OWNED = x => Object.assign({ assigneeEmail: 'wjohnson@grayco-cs.com', coEmails: ['nthomas@grayco-cs.com'] }, x);
{ const AUTO = require(path.join(__dirname, '../../netlify/functions/_lib/automations.js')); const _on = AUTO.isOn; AUTO.isOn = async function(k, o){ return /^lead_(qualify|good)_text$/.test(k) ? true : _on.call(AUTO, k, o); }; }   /* NOCUSTTEXT: these tests cover the customer texts, so the switch is ON here */
const BA = require(path.join(__dirname, '../../netlify/functions/_lib/bid-alerts.js'));
const USERS = [{ name: 'Nick Thomas', email: 'nthomas@grayco-cs.com', role: 'admin', cell: '9015550001', active: true },
  { name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'admin', cell: '9015550002', active: true },
  { name: 'Pat PM', email: 'pat@grayco-cs.com', role: 'PM', cell: '9015550003', active: true }];
const skv = {}, texts = [], mails = [];
Object.assign(SA._D, { now: () => Date.parse('2026-11-10T18:00:00Z'),   /* a Tuesday noon Central: the office is open */ kvGet: async k => skv[k], kvCas: async (k, f) => { const nv = f(skv[k] == null ? null : JSON.parse(JSON.stringify(skv[k]))); if (nv !== undefined) skv[k] = nv; return { ok: true, value: skv[k] }; },
  send: async (to, body) => { texts.push({ to, body }); return { ok: true }; }, paused: async () => false, optouts: async () => ({}), consentNo: async () => false,
  people: async () => ({ users: USERS, staff: [] }), hours: async () => null, postReply: async m => ({ id: m.id }), lsaDecide: async () => ({ inbox: true }), textLog: async row => { tlog.push(row); return true; }, vetTodo: async o => { vets.push(o); return true; }, intakeTodo: async o => { intakes.push(o); return { todo: true }; }, textAppt: async row => { appts.push(row); return true; }, textNote: async row => { notesT.push(row); return true; },
  jobs: async () => ({ projects: [{ id: 'P1', autoPO: 'S251', name: 'Hyatt Studios', client: 'John Smith', address: '123 Main St, Bartlett TN', pm: 'Pat PM', clientPhone: '9015557777' }, { id: 'P2', autoPO: 'R100', name: 'Smith Roof', client: 'Ann Smith', address: '55 Oak Ave' }], gc_deleted_projects: [] }) });
const notesT = [];
const appts = [];
const vets = [], intakes = [];
const tlog = [];
global.fetch = async (url, init) => { if (/resend/.test(url)) { mails.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: 'x' }) }; } return { ok: false, status: 404, json: async () => [] }; };
const store = {}, kv = { gc_lead_inbox_settings: { alertTo: ['none'] }, users: USERS };
const sb = async p => { const m = /^gc_kv\?select=value&key=eq\.(.+)$/.exec(p); if (m) { const k = decodeURIComponent(m[1]); return { ok: true, json: async () => (k in kv ? [{ value: kv[k] }] : []) }; } return { ok: false, json: async () => [] }; };
const ENV = { RESEND_API_KEY: 'k', OWNER_EMAILS: '', CRM_URL: 'https://crm.test' };
const A = BA.make({ env: k => ENV[k] != null ? ENV[k] : '', s: v => v == null ? '' : String(v).trim(), low: v => v == null ? '' : String(v).trim().toLowerCase(), arr: v => Array.isArray(v) ? v : [], nowIso: () => new Date().toISOString(), sb,
  kvGet: async k => store[k], kvCas: async (k, fn) => { const nv = fn(store[k]); if (nv !== undefined) store[k] = nv; return { value: store[k] }; }, now: () => Date.now() });
/* LEADVET: the same made-up world for the one first text */
let li = []; Object.assign(SA._D, { inboxLead: async id => li.find(x => x.id === id) || null });
Object.assign(require(path.join(__dirname, '../../netlify/functions/_lib/leadvet.js'))._D, { texts: async () => skv.gc_sms_state || {}, now: () => SA._D.now(), kvGet: k => SA._D.kvGet(k), kvCas: (k, f) => SA._D.kvCas(k, f), inbox: async () => li, inboxCas: async f => { const v = f(JSON.parse(JSON.stringify(li))); if (v) li = v; }, leadsUpdate: async () => null, read: async () => ({ users: USERS }), held: async () => [], status: async () => null, bell: async () => true, sms: () => ({ stateGet: async () => ({}), stateCas: async () => ({}) }) });
{ const NN = A.notifyNew; A.notifyNew = (items, o) => { (items || []).forEach(x => { if (!li.some(y => y.id === x.id)) li.push(x); }); return NN((items || []).map(OWNED), o); }; }   /* TEXTRULES: the test leads are the Owners' */
(async () => {
  /* 1. an LSA lead: Wesley + Nick are texted → the e-mail goes to office only */
  await A.notifyNew([{ id: 'l1', title: 'Roof replacement quote', source: 'Google LSA', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending' }, contact: { name: 'Pat', phone: '9015550111' } }]);
  assert.deepStrictEqual(texts.map(x => x.to).filter(n => n !== '9015550111').sort(), ['9015550001', '9015550002'], 'both admins texted: ' + JSON.stringify(texts));
  assert.strictEqual(mails.length, 1, 'one e-mail');
  assert.deepStrictEqual(mails[0].to, ['office@grayco-cs.com'], 'texted admins get no e-mail: ' + JSON.stringify(mails[0].to));
  /* TEXTLOG: both alert texts are logged on lead l1; Wesley's GOOD answer + its confirmation too */
  assert.ok(tlog.filter(r => r.dir === 'out' && r.leadId === 'l1' && r.kind === 'staff').length === 2, 'alerts logged: ' + JSON.stringify(tlog));
  const r1 = await SA.staffInbound('9015550002', 'Good Pat', 'SMx1');
  assert.ok(r1 && r1.lsa === 'l1', JSON.stringify(r1));
  assert.ok(tlog.some(r => r.dir === 'in' && r.leadId === 'l1' && r.text === 'Good Pat' && r.result === 'GOOD' && r.email === 'wjohnson@grayco-cs.com'), 'reply logged: ' + JSON.stringify(tlog.slice(-3)));
  assert.ok(tlog.some(r => r.dir === 'out' && r.phone === '9015550002' && r.code === SA._lsaCode('l1') && /marked GOOD/.test(r.text)), 'confirmation logged with the lead code: ' + JSON.stringify(tlog.slice(-3)));
  /* 2. texting off for everyone (SMS_ALERTS_OFF) → the e-mail still reaches all three */
  texts.length = 0; mails.length = 0; process.env.SMS_ALERTS_OFF = '1';
  await A.notifyNew([{ id: 'l2', title: 'Gutter quote', source: 'Google LSA', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true }, contact: { name: 'Q', phone: '9015550112' } }]);
  delete process.env.SMS_ALERTS_OFF;
  assert.strictEqual(texts.length, 0);
  assert.ok(mails.length === 1 && mails[0].to.join() === 'office@grayco-cs.com' && /Google LSA call/.test(mails[0].subject), 'LSA e-mail is the office only (LSAOFFICE): ' + JSON.stringify(mails.map(m => m.to)));
  /* 3. LSADIRECT (owner 11/19, replaces LSAVET): a Google LSA CALL with no number → Wesley + Nick are texted at once (no office gate);
     the office gets the "📞 Google call — fill in the lead" To-Do (intakeTodo) and the e-mail says "fill in the lead" */
  texts.length = 0; mails.length = 0;
  await A.notifyNew([{ id: 'l3', title: 'Google LSA caller (2:31 PM)', source: 'Google LSA', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true }, contact: { name: 'Google LSA caller (2:31 PM)' } }]);
  assert.deepStrictEqual(texts.map(x => x.to).sort(), ['9015550001', '9015550002'], 'LSADIRECT: Wesley + Nick texted at once: ' + JSON.stringify(texts));
  assert.ok(texts.every(x => x.body.startsWith('GrayCo: Google LSA call to the office ' + SA._lsaCode('l3') + ' from Google LSA caller (2:31 PM)') && /\/#leads&lead=l3 /.test(x.body)), JSON.stringify(texts));
  assert.ok(intakes.some(v => v.leadId === 'l3' && v.code === SA._lsaCode('l3')), 'office intake To-Do: ' + JSON.stringify(intakes));
  assert.ok(!vets.length, 'no LSAVET To-Do any more');
  assert.ok(mails.length === 1 && mails[0].to.join() === 'office@grayco-cs.com' && /Office: fill in the lead/.test(mails[0].html) && !/is it a real lead/.test(mails[0].html), 'office e-mail: fill in the lead');
  const r3 = await SA.staffInbound('9015550001', 'good ' + SA._lsaCode('l3') + ' Pat', 'SMx3');
  assert.ok(r3 && r3.lsa === 'l3' && r3.good === true, 'GOOD works on it: ' + JSON.stringify(r3));
  /* APPTTEXT: "appt …" from a staff cell → my schedule; Pat (a PM, not on the alerts list) can text it too; a lead code fills the lead */
  texts.length = 0;
  let ra = await SA.staffInbound('9015550003', 'estimate Jane Doe 901-555-1234 11/14 9:30am 77 Pine Ave', 'SMa1');
  assert.ok(ra && ra.appt === 'added' && appts[0].byEmail === 'pat@grayco-cs.com' && appts[0].date === '2026-11-14' && appts[0].time === '09:30' && appts[0].phone === '9015551234' && appts[0].address === '77 Pine Ave', JSON.stringify([ra, appts[0]]));
  assert.ok(texts.some(x => x.to === '9015550003' && /^GrayCo: on your schedule — Estimate — Jane Doe · Sat 11\/14 9:30 AM · 77 Pine Ave\. /.test(x.body)), JSON.stringify(texts));
  ra = await SA.staffInbound('9015550002', 'appt ' + SA._lsaCode('l1') + ' thu 2pm', 'SMa2');
  assert.ok(ra && ra.appt === 'added' && appts[1].leadId === 'l1' && appts[1].customer === 'Pat' && appts[1].phone === '9015550111' && appts[1].date === '2026-11-12', JSON.stringify(appts[1]));
  /* JOBFIND: the job named by PO / address / customer / job name */
  ra = await SA.staffInbound('9015550002', 'meeting 123 Main Street fri 10am', 'SMj1');
  assert.ok(ra && ra.appt === 'added' && appts.slice(-1)[0].pid === 'P1' && appts.slice(-1)[0].po === 'S251' && /S251 Hyatt Studios/.test(appts.slice(-1)[0].title) && /on job S251 Hyatt/.test(texts.slice(-1)[0].body), JSON.stringify([appts.slice(-1)[0], texts.slice(-1)[0]]));
  ra = await SA.staffInbound('9015550002', 'estimate Ann Smith thu 9am', 'SMj2');
  assert.ok(appts.slice(-1)[0].pid === 'P2', JSON.stringify(appts.slice(-1)[0]));
  ra = await SA.staffInbound('9015550002', 'note 55 Oak Ave: tear off done, dumpster full', 'SMj3');
  assert.ok(ra && ra.jobNote === 'added' && notesT.slice(-1)[0].pid === 'P2' && notesT.slice(-1)[0].text === 'tear off done, dumpster full', JSON.stringify([ra, notesT]));
  ra = await SA.staffInbound('9015550002', 'note Nobody Here: x y', 'SMj4');
  assert.ok(ra && ra.jobNote === 'no job' && /no job found/.test(texts.slice(-1)[0].body), JSON.stringify(ra));
  const apN = appts.length;
  ra = await SA.staffInbound('9015550002', 'appt John Smith', 'SMa3');
  appts.length = apN;
  assert.ok(ra && ra.appt === 'no day' && appts.length === apN && /what day and time/.test(texts.slice(-1)[0].body));
  /* OVERNIGHT (owner 11/10): after hours an LSA call is NOT texted — it waits; at opening time (flushHeld, every 10 minutes) it goes, with its code */
  texts.length = 0; vets.length = 0; const hrs0 = SA._D.hours, now0 = SA._D.now;
  SA._D.hours = async () => null; SA._D.now = () => Date.parse('2026-11-14T03:00:00Z');   /* Friday 9 PM Central */
  await A.notifyNew([{ id: 'l4', title: 'Google LSA caller (9:02 PM)', source: 'Google LSA', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true }, contact: { name: 'Google LSA caller (9:02 PM)' } }]);
  assert.ok(!vets.some(v => v.leadId === 'l4') && !texts.length, 'after hours: no text, no office check: ' + JSON.stringify(texts));
  let fh = await SA.flushHeld(); assert.strictEqual(fh.sent, 0, 'still night: nothing sent');
  SA._D.now = () => Date.parse('2026-11-16T13:05:00Z');   /* Monday 7:05 AM Central */
  fh = await SA.flushHeld();
  assert.ok(fh.sent === 2 && ['9015550001', '9015550002'].every(n => texts.some(x => x.to === n && /Google LSA call to the office/.test(x.body) && x.body.indexOf(SA._lsaCode('l4')) > 0)), '7 AM: the overnight lead goes to both: ' + JSON.stringify([fh, texts]));
  const r4 = await SA.staffInbound('9015550001', 'good Pat', 'SMx4');
  assert.ok(r4 && r4.lsa === 'l4' && r4.good === true, 'GOOD works on the morning text: ' + JSON.stringify(r4));
  fh = await SA.flushHeld(); assert.strictEqual(fh.sent, 0, 'sent once');
  SA._D.hours = hrs0; SA._D.now = now0;
  /* NIGHTREPLY: an LSA lead at 9 PM (Monday) → the customer gets the answer right away: we got it, we'll call in the morning, what do you need + address, EMERGENCY */
  { texts.length = 0; const now1 = SA._D.now, hrs1 = SA._D.hours; SA._D.now = () => Date.parse('2026-11-10T03:00:00Z'); SA._D.hours = async () => null;
    await A.notifyNew([{ id: 'l5', title: 'Roof repair quote', source: 'Google LSA', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', service: 'Roof repair' }, contact: { name: 'Dana Lee', phone: '9015550155' } }]);
    const cust = texts.filter(x => x.to === '9015550155');
    /* CUSTTEXT2 (owner 11/19: the customer texts obey the customer quiet hours): no night wording — the text is tagged 'customer', so the quiet
       hours hold it to 7 AM (custquiet.js), and it reads right then */
    assert.ok(cust.length === 1 && /^Hi Dana, welcome to GrayCo Construction Services! We got your request\. What do you need done, and what is the address\?/.test(cust[0].body) /* LEADVET */ && !/office is closed/.test(cust[0].body), 'night: the day wording (held to 7 AM by the customer quiet hours): ' + JSON.stringify(cust));
    assert.ok(!texts.some(x => x.to === '9015550001' || x.to === '9015550002'), 'staff are not texted at 9 PM (held for the morning)');
    SA._D.now = () => Date.parse('2026-11-14T03:00:00Z');   /* Friday 9 PM → Monday */
    texts.length = 0;
    await A.notifyNew([{ id: 'l6', title: 'Gutters', source: 'Google LSA', leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending' }, contact: { name: 'Eli Ray', phone: '9015550156' } }]);
    assert.ok(texts.some(x => x.to === '9015550156' && /What do you need done/.test(x.body) && !/Monday morning/.test(x.body)), 'Friday night: the day wording too (held by the quiet hours): ' + JSON.stringify(texts));
    SA._D.now = now1; SA._D.hours = hrs1; }
  /* WEBTEXT: a website lead with a cell → one text right away (day / night wording), once */
  { texts.length = 0; const now2 = SA._D.now; SA._D.now = () => Date.parse('2026-11-10T18:00:00Z');
    await A.notifyNew([{ id: 'w1', title: 'Roof estimate', source: 'Website (grayco-cs.com)', websiteForm: 'estimate', leadExtra: { service: 'roof repair' }, contact: { name: 'Gail Fox', phone: '9015550170' } }]);
    let c = texts.filter(x => x.to === '9015550170');
    assert.ok(c.length === 1 && /^Hi Gail, welcome to GrayCo Construction Services! We got your request\. What do you need done, and what is the address\?/.test(c[0].body), 'day web text: ' + JSON.stringify(texts));
    await A.notifyNew([{ id: 'w1', title: 'Roof estimate', source: 'Website (grayco-cs.com)', contact: { name: 'Gail Fox', phone: '9015550170' } }]);
    assert.strictEqual(texts.filter(x => x.to === '9015550170').length, 1, 'once');
    SA._D.now = () => Date.parse('2026-11-11T03:30:00Z');   /* Tue 9:30 PM */
    await A.notifyNew([{ id: 'w2', title: 'Kitchen remodel', source: 'Website (grayco-cs.com)', contact: { name: 'Hal Ng', phone: '9015550171' } }]);
    c = texts.filter(x => x.to === '9015550171');
    assert.ok(c.length === 1 && /What do you need done/.test(c[0].body) && !/office is closed/.test(c[0].body), 'night web text: the day wording (held to 7 AM by the customer quiet hours): ' + JSON.stringify(c));
    SA._D.now = now2; }
  console.log('TEXTFIRST: all passed');
})().catch(e => { console.error('FAIL', e && e.stack || e); process.exit(1); });
