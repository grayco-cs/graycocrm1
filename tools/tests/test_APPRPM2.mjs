// test_APPRPM2.mjs <build-dir> [--node-only] — APPRPM2 (owner 12/3: "when i approve here the email i should also match with a pm so when
// i send it it says who will get the lead for us and who will be calling, and then if i send the lead to a pm they get the grayco text
// notification for the lead to call any documents for them will be in the link for the crm").
// Made-up people, leads and addresses only; nothing leaves this computer: the REAL portal function (approvalAction: setpm / pmdefault /
// approve) and the REAL 📤 Send to PM path (_lib/sendpm.js) run in node on the harness's in-memory cloud; Resend / Twilio are recorded.
//  node:
//   1. roles: a PM cannot pick the PM (403); only the PM ROLE (estimator → 404); not a first e-mail → 400; the office puts Demo PM on
//      it: meta.pm { id, name }, the line in html + text (customer phone, his WORK number, work e-mail — never his cell); another PM
//      replaces it (one line; no work number → that part left out); "no PM" → the e-mail as it was; the default PM (Lead settings)
//   2. approved → the customer e-mail carries the line; 📤 Send to PM with deep → "New lead to call: …" + crm…/#leads&lead=<id> (text + e-mail)
//   3. data-entry mode: the customer e-mail is held, the PM's text still goes
//  browser:
//   4. office, desk: "👷 PM for this lead" on the first e-mail card only, preselected (the default PM); pick → the line on the card and
//      in ✉️ The e-mail; confirm row "This sends it to <addr> — Demo PM will call them."; Yes, approve → the customer e-mail with the line,
//      Demo PM's GrayCo text with the CRM link, the lead is his
//   5. ✅ Approve — don't send with the lead's own PM preselected → that PM put on it, the lead goes to them (text + link), no customer e-mail
//   6. ⏸ data-entry mode → the customer e-mail is held, the PM is still texted
//   7. office, phone: the picker fits (no sideways scroll)
//   8. the PM, phone: opens the link (#leads&lead=<id>) → the lead with the customer's message, contact, the plan file and the 3D scan link
//   9. no pop-ups (beyond APPRNOSEND's own "Approve WITHOUT sending?" question, answered in the page), no page errors
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
/* a weekday 10 AM Central clock (Mon Dec 7 2026 16:00 UTC; time still moves): the staff (9 PM–7 AM) and customer (7 PM–7 AM CT)
   quiet hours never hold a send, whatever hour the test runs (same pattern as test_AUTOPANEL.mjs) */
const RealDate = Date, CLOCK_OFFSET = RealDate.parse('2026-12-07T16:00:00Z') - RealDate.now();
class FakeDate extends RealDate { constructor(...a){ if (a.length) super(...a); else super(RealDate.now() + CLOCK_OFFSET); } static now(){ return RealDate.now() + CLOCK_OFFSET; } }
FakeDate.parse = RealDate.parse; FakeDate.UTC = RealDate.UTC;
globalThis.Date = FakeDate;
const BUILD = path.resolve(process.argv[2] || '.'), NODE_ONLY = process.argv.includes('--node-only');
const SP0 = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
const { cset, cget, cloud, resetCloud, sleep } = H;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); };

const MAILS = [], SMS = [];
let tick = 0;
const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => 'application/json' }, arrayBuffer: async () => new ArrayBuffer(0) });
const dv = v => decodeURIComponent(String(v || ''));
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {}; const m = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (/api\.resend\.com/.test(url)) { try { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => MAILS.push(x)); } catch (e) {} return res(200, { id: 'em_' + MAILS.length }); }
  if (/api\.twilio\.com/.test(url)) { SMS.push(Object.fromEntries(new URLSearchParams(o.body || ''))); return res(201, { sid: 'SM' + SMS.length }); }
  const u = new URL(url);
  if (u.pathname === '/rest/v1/gc_kv') {
    const k = u.searchParams.get('key') || '';
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => cloud.set(x.key, { key: x.key, value: x.value, updated_at: new Date(Date.now() + (++tick)).toISOString() })); return res(201, {}); }
    if (m === 'PATCH') { const key = dv(k).replace(/^eq\./, ''), r = cloud.get(key), at = dv(u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return res(200, []); const b = JSON.parse(o.body || '{}'); cloud.set(key, { key, value: b.value, updated_at: new Date(Date.now() + (++tick)).toISOString() }); return res(200, [{ key }]); }
    const keys = k.startsWith('in.') ? dv(k.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => cloud.has(x)).map(x => cloud.get(x)));
  }
  if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return res(404, { code: 'PGRST205', message: 'schema cache' });
  return res(m === 'POST' ? 201 : 200, []);
};
Object.assign(process.env, { SUPABASE_URL: 'https://ieeonhpfahmwwecizdut.supabase.co', SUPABASE_SERVICE_KEY: 'sb_secret_test_only', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-apprpm2', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com' });
['PORTAL_MAIL_OFF', 'OWNER_EMAILS', 'SMS_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'APPR_PING_OFF'].forEach(k => delete process.env[k]);
const FN = path.join(BUILD, 'netlify/functions');
const portal = require(FN + '/portal.js'); const C = portal._core;
const SPM = require(FN + '/_lib/sendpm.js');
const PZ = require(FN + '/_lib/pause.js');
try { const AUTO = require(FN + '/_lib/automations.js'); const on = Object.assign(AUTO.defaults(), { staff_text_alerts: true, lead_good_text: false, lead_qualify_text: false }); AUTO._t.setStore({ get: async k => k === AUTO.KEY ? on : null, put: async () => true }); } catch (e) {}

const CUST = 'eason@lead-customer.test', PMCELL = '9015550111', PMWORK = '9015550177', PM3CELL = '9015550133';
H.ACCOUNTS['pm2@grayco-cs.com'] = { id: 'u-pm2', name: 'Other PM', role: 'staff' };
H.ACCOUNTS['pm3@grayco-cs.com'] = { id: 'u-pm3', name: 'Third PM', role: 'staff' };
const USERS = [
  { id: 'u-wesley', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u-nick', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u-office', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office', active: true },
  { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', cell: PMCELL, workPhone: PMWORK, active: true },
  { id: 'u-pm2', name: 'Other PM', email: 'pm2@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u-pm3', name: 'Third PM', email: 'pm3@grayco-cs.com', role: 'Project Manager', cell: PM3CELL, active: true },
  { id: 'u-sbiffle', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', cell: '9015550112', active: true }];
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const SCAN = 'https://scan.sample-3d.test/show/?m=SampleScan1';
function seed(){
  resetCloud(); MAILS.length = 0; SMS.length = 0;
  cset('users', USERS);
  cset('projects', [{ id: 'P1', name: 'Sample Reroof', client: 'Pat Sample', clientEmail: 'pat@sample-customer.test', address: '1 Sample Ln', pm: 'Demo PM', status: 'Active', autoPO: 'T101', createdAt: ago(900), updatedAt: ago(900) }]);
  cset('leads', [
    { id: 'LEADIN-e1', inboxId: 'LI-e1', name: 'Website lead — Eason Sample', contactName: 'Eason Sample', email: CUST, phone: '(901) 555-0188', address: '4 Sample Cv', city: 'Bartlett', source: 'Website (grayco-cs.com)', websiteLead: true, origin: 'website', stage: 'New Lead', leadKind: 'Residential',
      notes: 'Website form: Roof repair\nMessage: Water comes through the kitchen ceiling when it rains.',
      docs: [{ ref: 'sb:crm-files/leads/LI-e1/roof-plan.pdf', name: 'Roof plan.pdf', type: 'application/pdf', size: 52000 }], plansLinks: [{ url: SCAN, label: '3D scan (from the website form)' }], createdAt: ago(2), updatedAt: ago(2) },
    { id: 'LEADIN-e2', inboxId: 'LI-e2', name: 'Website lead — Gia Sample', contactName: 'Gia Sample', email: 'gia@lead-customer.test', phone: '(901) 555-0189', source: 'Website (grayco-cs.com)', websiteLead: true, stage: 'New Lead', pm: 'Other PM', pmEmail: 'pm2@grayco-cs.com', createdAt: ago(3), updatedAt: ago(3) },
    { id: 'LEADIN-e3', inboxId: 'LI-e3', name: 'Website lead — Hal Sample', contactName: 'Hal Sample', email: 'hal@lead-customer.test', phone: '(901) 555-0187', address: '9 Sample Rd', source: 'Website (grayco-cs.com)', websiteLead: true, stage: 'New Lead', createdAt: ago(4), updatedAt: ago(4) }]);
  cset('gc_automation_pause', { on: false });
  cset('gc_approval_queue', '[]');
  cset('gc_lead_inbox_settings', { lsaDefaultPm: 'u-pm' });
  try { PZ.reset(); } catch (e) {}
}
const ADM = { email: 'wjohnson@grayco-cs.com', role: 'admin', name: 'Wesley Johnson' };
const OFF = { email: 'office@grayco-cs.com', role: 'office', name: 'Office Demo' };
const PMW = { email: 'pm@grayco-cs.com', role: 'staff', name: 'Demo PM' };
const list = () => { const v = cget('gc_approval_queue'); return typeof v === 'string' ? JSON.parse(v) : (v || []); };
const item = id => list().find(x => x.id === id);
const act = (who, op, id, extra) => C.approvalAction(Object.assign({ op, id }, extra || {}), who).catch(e => ({ status: 'threw', out: { error: String(e && e.stack || e) } }));
/* the website form's own first e-mail (website-intake.js replyFor shape) */
const HTML0 = n => '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#1a1a1a;line-height:1.55;max-width:560px"><p>Hi ' + n + ',</p><p>Thanks for reaching out to GrayCo Construction. A GrayCo estimator will call you shortly.</p>'
  + '<p style="margin-top:22px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:12px;color:#666">GrayCo Construction Services<br>901-585-0944 · office@grayco-cs.com</p></div>';
const qLead = (id, leadId, to, name, phone) => C.queueApproval({ id, kind: 'lead_first_contact', pid: leadId, jobName: 'Website lead — ' + name, pm: null, to, subject: 'GrayCo Construction — we received your request',
  html: HTML0(name.split(' ')[0]), attachments: [], meta: { source: 'Website (grayco-cs.com)', phone: phone || '', name, email: to, at: new Date().toISOString() } });
const custMail = () => MAILS.filter(mm => JSON.stringify([mm.to, mm.cc, mm.bcc]).indexOf('lead-customer.test') >= 0);
const custSms = () => SMS.filter(x => /55501(8[789])/.test(String(x.To || '')));
const smsTo = d => SMS.filter(x => String(x.To || '').replace(/\D/g, '').endsWith(d));
const LINE1 = 'Demo PM, your GrayCo project manager, will call you shortly at (901) 555-0188 — you can reach them at (901) 555-0177 / pm@grayco-cs.com.';
const DEEP1 = 'crm.grayco-cs.com/#leads&lead=LEADIN-e1';

/* ═════ node ═════ */
seed();
await qLead('N1', 'LEADIN-e1', CUST, 'Eason Sample', '(901) 555-0188');
await C.queueApproval({ id: 'NX', kind: 'portal_link', pid: 'P1', jobName: 'Sample Reroof', pm: null, to: 'pat@sample-customer.test', subject: 'Your portal', html: '<p>Hi</p>', meta: {} });
const h0 = item('N1').html, t0 = item('N1').text;
let r = await act(PMW, 'setpm', 'N1', { to: 'pm@grayco-cs.com' });
ok('1a. a PM cannot pick the PM for the e-mail (403), unchanged', r.status === 403 && !(item('N1').meta || {}).pm, r);
r = await act(OFF, 'setpm', 'N1', { to: 'sbiffle@grayco-cs.com' });
ok('1b. only the PM role: the estimator → 404', r.status === 404 && !(item('N1').meta || {}).pm, r);
r = await act(OFF, 'setpm', 'NX', { to: 'pm@grayco-cs.com' });
ok('1c. not a first e-mail to a lead → 400', r.status === 400, r);
r = await act(OFF, 'setpm', 'N1', { to: 'pm@grayco-cs.com' });
let n1 = item('N1');
ok('1d. the office → Demo PM: meta.pm { id, name }, the line in the html and the text (customer phone, his work number + work e-mail), nothing sent',
  r.status === 200 && n1.meta.pm && n1.meta.pm.id === 'u-pm' && n1.meta.pm.name === 'Demo PM' && n1.status === 'waiting' && n1.html.indexOf(LINE1) > 0 && n1.text.indexOf(LINE1) >= 0
  && n1.html.indexOf(LINE1) < n1.html.indexOf('margin-top:22px') && !/555-0111/.test(n1.html + n1.text) && MAILS.length === 0 && SMS.length === 0, { r: r.out, html: n1.html, text: n1.text });
r = await act(OFF, 'setpm', 'N1', { to: 'pm2@grayco-cs.com' });
n1 = item('N1');
ok('1e. another PM replaces the line (one line); no work number on file → that part is left out',
  r.status === 200 && n1.meta.pm.name === 'Other PM' && (n1.html.match(/your GrayCo project manager/g) || []).length === 1 && n1.html.indexOf('Other PM, your GrayCo project manager, will call you shortly at (901) 555-0188 — you can reach them at pm2@grayco-cs.com.') > 0 && n1.html.indexOf('Demo PM') < 0, n1.html);
r = await act(OFF, 'setpm', 'N1', { to: '' });
n1 = item('N1');
ok('1f. "no PM" → the e-mail as it was', r.status === 200 && !n1.meta.pm && n1.html === h0 && n1.text === t0, { html: n1.html });
r = await act(OFF, 'pmdefault', 'N1');
ok('1g. the default PM for leads (Lead settings) is offered — a PM by role', r.status === 200 && r.out.pm && r.out.pm.email === 'pm@grayco-cs.com', r);
/* lead-intake.js's first e-mail names "<someone> handles our estimates" — the picked PM replaces that line */
await C.queueApproval({ id: 'NL', kind: 'lead_first_contact', pid: 'LEADIN-e2', jobName: 'New lead — Gia Sample', pm: null, to: 'gia@lead-customer.test', subject: 'GrayCo Construction — we received your message',
  html: '<div style="font-family:Arial"><p>Hi Gia,</p><p>Thanks for reaching out — someone from our team will call you shortly.</p><p>Sample Senior handles our estimates and you can reach them directly at <b>(901) 555-0100</b>.</p><p style="margin-top:22px;padding-top:12px">GrayCo Construction Services<br>office@grayco-cs.com</p></div>', attachments: [], meta: { leadId: 'LEADIN-e2', phone: '9015550189', name: 'Gia Sample', email: 'gia@lead-customer.test' } });
r = await act(OFF, 'setpm', 'NL', { to: 'pm3@grayco-cs.com' });
const nl = item('NL');
ok('1h. a lead-intake e-mail: "<someone> handles our estimates" gives way to the picked PM (one person named); no work number / no phone left out', r.status === 200 && !/handles our estimates|Sample Senior/.test(nl.html + nl.text)
  && nl.html.indexOf('Third PM, your GrayCo project manager, will call you shortly at (901) 555-0189 — you can reach them at pm3@grayco-cs.com.') > 0 && !/555-0133/.test(nl.html), nl.html);
await act(OFF, 'setpm', 'NL', { to: '' });
ok('1i. …and "no PM" brings it back', /Sample Senior handles our estimates/.test(item('NL').html) && !item('NL').meta.pm);
await act(OFF, 'setpm', 'N1', { to: 'pm@grayco-cs.com' });
r = await act(OFF, 'approve', 'N1');
const cm = custMail()[0] || {};
ok('2a. approved → the customer e-mail says who will call: "' + LINE1.slice(0, 60) + '…"', r.status === 200 && r.out.sent && custMail().length === 1 && String(cm.html).indexOf(LINE1) > 0 && (!cm.text || String(cm.text).indexOf(LINE1) >= 0), { r: r.out, html: String(cm.html).slice(0, 1500) });
MAILS.length = 0; SMS.length = 0;
let sp = await SPM.send({ leadId: 'LEADIN-e1', to: 'pm@grayco-cs.com', note: 'Their first e-mail is approved: it says you will call them.', deep: true }, { name: 'Office Demo', email: 'office@grayco-cs.com', office: true });
const tx = (smsTo(PMCELL)[0] || {}).Body || '';
const pmMail = MAILS.find(mm => JSON.stringify(mm.to).indexOf('pm@grayco-cs.com') >= 0);
/* BEFORE: "New lead to call (from Office): <name>, <phone>, <address>". AFTER (PMTEXTONLY, owner 12/18 "admin with my name - assigned you lead with
   phone number and link"): the one PM lead text "GrayCo: <first> assigned you a lead: <name> · <phone> · CRM: <link>" */
ok('2b. 📤 Send to PM (deep): his GrayCo text "Office assigned you a lead: Eason Sample · (901) 555-0188" with the CRM link to the lead', sp.ok && /^GrayCo: Office assigned you a lead: Eason Sample · \(901\) 555-0188 · CRM: /.test(tx) && tx.indexOf(DEEP1) > 0 && tx.length <= 460, { sp: { ok: sp.ok, sms: sp.sms }, tx });
ok('2c. …and the e-mail (when it goes) carries the link too; the plain 📤 Send to PM text is unchanged (no link)', (!pmMail || String(pmMail.html).indexOf('https://' + DEEP1) > 0)
  && SPM.textOf({ sid: 'ABC', nm: 'X', addr: '', ph: '', note: '' }).indexOf('#leads&lead=') < 0, { mail: pmMail && pmMail.html });
/* 3. data-entry mode */
await qLead('N3', 'LEADIN-e3', 'hal@lead-customer.test', 'Hal Sample', '(901) 555-0187');
await act(OFF, 'setpm', 'N3', { to: 'pm3@grayco-cs.com' });
cset('gc_automation_pause', { on: true }); PZ.reset(); MAILS.length = 0; SMS.length = 0;
r = await act(OFF, 'approve', 'N3');
sp = await SPM.send({ leadId: 'LEADIN-e3', to: 'pm3@grayco-cs.com', note: 'x', deep: true }, { name: 'Office Demo', email: 'office@grayco-cs.com', office: true });
ok('3. ⏸ data-entry mode: the customer e-mail is held (not sent), the PM\'s GrayCo text with the link still goes', custMail().length === 0 && smsTo(PM3CELL).length === 1 && smsTo(PM3CELL)[0].Body.indexOf('crm.grayco-cs.com/#leads&lead=LEADIN-e3') > 0, { r: r.out, mails: MAILS.map(m => m.to), sms: SMS.length, sp: sp.sms });
cset('gc_automation_pause', { on: false }); PZ.reset();

if (NODE_ONLY) { const n = R.filter(Boolean).length; console.log('APPRPM2 ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1); }

/* ═════ the browser ═════ */
seed();
await qLead('LF1', 'LEADIN-e1', CUST, 'Eason Sample', '(901) 555-0188');
await qLead('LF2', 'LEADIN-e2', 'gia@lead-customer.test', 'Gia Sample', '(901) 555-0189');
await C.queueApproval({ id: 'PL1', kind: 'portal_link', pid: 'P1', jobName: 'Sample Reroof', pm: null, to: 'pat@sample-customer.test', title: '🔗 Portal link — Sample Reroof', subject: 'Your portal', html: '<p>Hi</p>', meta: {} });
const CALLS = []; let PAUSED = false;
const whoOf = e => { const a = H.ACCOUNTS[e] || {}; return { email: e, name: a.name, role: a.role === 'staff' ? 'staff' : a.role }; };
H.onFn('portal', async ({ body, A }) => {
  if (body && body.action === 'approval') { CALLS.push(Object.assign({ fn: 'portal', who: A.name }, body)); const o = await C.approvalAction(body, whoOf(A.name)); return { status: o.status, body: o.out }; }
  return { ok: true };
});
H.onFn('texts', async ({ query, body, method, A }) => {
  if (!query.sendpm) return { ok: true, items: [], pms: [] };
  const w = whoOf(A.name), me = { name: w.name, email: w.email, admin: w.role === 'admin', office: w.role === 'office' };
  CALLS.push({ fn: 'texts', who: A.name, method, query, body });
  if (method === 'GET' && query.people) return (me.admin || me.office) ? { ok: true, people: await SPM.people() } : { status: 403, body: { ok: false } };
  if (method === 'GET' && query.trail) return { ok: true, events: await SPM.trail(String(query.trail)) };
  if (method === 'POST' && query.open) { const o = await SPM.opened(body, me); return o.ok ? o : { status: o.code || 400, body: o }; }
  if (method === 'POST' && !query.log) { const o = await SPM.send(body, me); return o.ok ? o : { status: o.code || 400, body: o }; }
  return { ok: true };
});
H.onFn('automation-pause', async () => ({ ok: true, paused: PAUSED, flag: { on: PAUSED } }));
const errsOf = A => A.errs.filter(e => !/ResizeObserver|Script error/.test(e));
const SHOTS = process.env.GC_SHOTS || '';
const O = await H.computer('office@grayco-cs.com', { build: BUILD, viewport: { width: 1280, height: 900 } });
await H.signIn(O, 'office@grayco-cs.com', 20000);
await H.waitFor(O, () => !!(window._crm && (window._crm.leads || []).length >= 3 && window._gcSendPm && window._gcLeadsHub), null, 90000);
await sleep(4000);
await O.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
const box = k => O.ev(k => { const r0 = document.querySelector('.apx-row[data-k="' + k + '"]'); if (!r0) return null; const b = (r0.parentNode || document).querySelector('[data-apx-pm2="' + k + '"]');
  return { b: !!b, text: b ? b.innerText : '', pre: b && b.querySelector('[data-apx-pm2-pre]') ? b.querySelector('[data-apx-pm2-pre]').getAttribute('data-apx-pm2-pre') : '', cur: b && b.querySelector('[data-apx-pm2-cur]') ? b.querySelector('[data-apx-pm2-cur]').getAttribute('data-apx-pm2-cur') : '',
    line: b && b.querySelector('[data-apx-pm2line]') ? b.querySelector('[data-apx-pm2line]').innerText : '', chips: b ? [...b.querySelectorAll('[data-apx-pm2p]')].map(x => x.getAttribute('data-apx-pm2p')) : [], inRow: !!(b && (b.closest('.apx-row') || b.parentNode)) }; }, k);
const b1 = await H.waitFor(O, () => { const a = document.querySelector('[data-apx-pm2="ap2:LF1"] [data-apx-pm2-pre]'), p = document.querySelector('.apx-row[data-k="ap2:PL1"]'); return a && p ? { pl: !!document.querySelector('[data-apx-pm2="ap2:PL1"]') } : null; }, null, 40000);
const bb1 = await box('ap2:LF1');
ok('4a. "👷 PM for this lead" on the first e-mail card only (not the portal-link one), preselected: the default PM for leads (Demo PM)', b1 && !b1.pl && bb1.pre === 'pm@grayco-cs.com' && /the default PM for leads/.test(bb1.text), { b1, bb1 });
await O.ev(() => [...document.querySelectorAll('[data-apx-pm2="ap2:LF1"] button')].find(b => /change/.test(b.textContent)).click());
const ch = await H.waitFor(O, () => { const b = document.querySelector('[data-apx-pm2="ap2:LF1"]'); const c = b ? [...b.querySelectorAll('[data-apx-pm2p]')].map(x => x.getAttribute('data-apx-pm2p')) : []; return c.length ? c : null; }, null, 20000);
ok('4b. the inline picker lists the PM-role staff only (Demo PM, Other PM, Third PM — not the estimator / owners / office)', ch && ch.slice().sort().join() === 'pm2@grayco-cs.com,pm3@grayco-cs.com,pm@grayco-cs.com', ch);
if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await O.page().locator('[data-apx-pm2="ap2:LF1"]').screenshot({ path: SHOTS + '/apprpm2_picker_desk.png' }).catch(() => {}); }
await O.ev(() => document.querySelector('[data-apx-pm2="ap2:LF1"] [data-apx-pm2p="pm@grayco-cs.com"]').click());
const ln = await H.waitFor(O, () => { const l = document.querySelector('[data-apx-pm2="ap2:LF1"] [data-apx-pm2line]'); return l ? l.innerText : null; }, null, 20000);
ok('4c. tap Demo PM → saved (op setpm) and the card shows the line the e-mail says', ln && ln.indexOf(LINE1) >= 0 && item('LF1').meta.pm && item('LF1').meta.pm.name === 'Demo PM' && CALLS.some(c => c.op === 'setpm' && c.to === 'pm@grayco-cs.com'), { ln, meta: item('LF1').meta });
await O.ev(() => window._gcAp2Preview('LF1'));
const pv = await H.waitFor(O, () => { const f = document.querySelector('#_gcAp2Prev ._ap2PvMail'), t = document.querySelector('#_gcAp2Prev ._ap2PvText'); return f ? { html: f.srcdoc || '', text: t ? t.value : '' } : null; }, null, 15000);
ok('4d. ✉️ The e-mail (preview) shows the line', pv && pv.html.indexOf(LINE1) > 0 && pv.text.indexOf(LINE1) >= 0, pv && pv.html.slice(0, 900));
await O.ev(() => { const x = document.querySelector('#_gcAp2Prev ._ap2PvX'); if (x) x.click(); });
await sleep(500);
await O.ev(() => { const b = [...document.querySelectorAll('.apx-row[data-k="ap2:LF1"] button')].find(x => /Approve & send/.test(x.textContent)); if (b) b.click(); });
const cf = await H.waitFor(O, () => { const w = document.querySelector('[data-apx-what="ap2:LF1"]'); return w ? w.innerText : null; }, null, 15000);
ok('4e. the confirm row: "This sends it to eason@lead-customer.test — Demo PM will call them."', cf === 'This sends it to ' + CUST + ' — Demo PM will call them.', cf);
if (SHOTS) await O.page().locator('.apx-row[data-k="ap2:LF1"]').screenshot({ path: SHOTS + '/apprpm2_confirm_desk.png' }).catch(() => {});
MAILS.length = 0; SMS.length = 0; CALLS.length = 0;
await O.ev(() => document.querySelector('.apx-row[data-k="ap2:LF1"] [data-apx-conf="yes"]').click());
for (let i = 0; i < 80 && !(item('LF1').status === 'sent' && smsTo(PMCELL).length); i++) await sleep(250);
const c1 = custMail()[0] || {}, t1 = (smsTo(PMCELL)[0] || {}).Body || '';
ok('4f. Yes, approve → ONE customer e-mail, with the line', item('LF1').status === 'sent' && custMail().length === 1 && String(c1.html).indexOf(LINE1) > 0 && custSms().length === 0, { st: item('LF1').status, n: custMail().length });
const spc = CALLS.find(c => c.fn === 'texts' && c.method === 'POST' && !c.query.open);
ok('4g. …then the lead goes to Demo PM through 📤 Send to PM (deep): his GrayCo text "Office assigned you a lead: Eason Sample · (901) 555-0188 …" + ' + DEEP1, spc && spc.body.leadId === 'LEADIN-e1' && spc.body.to === 'pm@grayco-cs.com' && spc.body.deep === true
  && /^GrayCo: Office assigned you a lead: Eason Sample · \(901\) 555-0188 · CRM: /.test(t1)   /* PMTEXTONLY format, as 2b */ && t1.indexOf(DEEP1) > 0 && CALLS.indexOf(spc) > CALLS.findIndex(c => c.op === 'approve'), { spc: spc && spc.body, t1 });
const ld = await H.waitFor(O, () => { const l = (window._crm.leads || []).find(x => x.id === 'LEADIN-e1'); return l && l.pm === 'Demo PM' && (l.activity || []).some(a => /📤 Sent to Demo PM/.test(a.text)) ? { pm: l.pm, act: (l.activity || []).map(a => a.text) } : null; }, null, 20000);
ok('4h. the lead is Demo PM\'s (Notes & activity: "📤 Sent to Demo PM")', !!ld, ld);
/* 5. Approve — don't send, the lead's own PM preselected */
const b2 = await box('ap2:LF2');
ok('5a. the lead\'s own PM is preselected (Other PM — the lead\'s PM)', b2 && b2.pre === 'pm2@grayco-cs.com' && /the lead’s PM/.test(b2.text), b2);
MAILS.length = 0; SMS.length = 0; CALLS.length = 0;
await O.ev(() => { const b = [...document.querySelectorAll('.apx-row[data-k="ap2:LF2"] button')].find(x => /Approve & send/.test(x.textContent)); if (b) b.click(); });
await H.waitFor(O, () => document.querySelector('.apx-row[data-k="ap2:LF2"] .gc-nosend') ? true : null, null, 15000);
await O.ev(() => document.querySelector('.apx-row[data-k="ap2:LF2"] .gc-nosend').click());
/* APPRNOSEND's own question — a sheet on the page since FIELDALL (no window.confirm()): it must say nothing is sent; answer ✅ Approve — don't send */
const ask2 = await H.waitFor(O, () => { const o = document.getElementById('gc-fa-ask'); return o ? o.innerText : null; }, null, 15000);
ok('5a2. "Approve — don\'t send" asks on the page (no pop-up): "Approve WITHOUT sending?" with the customer\'s address', !!ask2 && /Approve WITHOUT sending\?/.test(ask2) && ask2.indexOf('gia@lead-customer.test') >= 0, ask2);
await O.ev(() => { const b = [...document.querySelectorAll('#gc-fa-ask button')].find(x => /Approve — don.t send/.test(x.textContent)); if (b) b.click(); });
for (let i = 0; i < 80 && !(item('LF2').status === 'recorded' && CALLS.some(c => c.fn === 'texts' && c.method === 'POST')); i++) await sleep(250);
const sp2 = CALLS.find(c => c.fn === 'texts' && c.method === 'POST' && !c.query.open), ev2 = (await SPM.trail('LEADIN-e2')).filter(e => e.kind === 'sent').slice(-1)[0] || {};
ok('5b. ✅ Approve — don\'t send → recorded, NO customer e-mail; Other PM put on it; the lead goes to Other PM (📤 Send to PM, deep: the CRM link)',
  item('LF2').status === 'recorded' && item('LF2').meta.pm && item('LF2').meta.pm.name === 'Other PM' && custMail().length === 0 && custSms().length === 0 && sp2 && sp2.body.to === 'pm2@grayco-cs.com' && sp2.body.deep === true && ev2.to === 'Other PM' && /#leads&lead=LEADIN-e2$/.test(ev2.deep || ''),
  { st: item('LF2').status, meta: item('LF2').meta && item('LF2').meta.pm, sp2: sp2 && sp2.body, ev2, cm: custMail().length });
/* 6. data-entry mode */
await qLead('LF3', 'LEADIN-e3', 'hal@lead-customer.test', 'Hal Sample', '(901) 555-0187');
cset('gc_automation_pause', { on: true }); PZ.reset(); PAUSED = true;
await O.ev(() => window._gcPause.refresh()); await O.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} });
await H.waitFor(O, () => document.querySelector('[data-apx-pm2="ap2:LF3"]') ? true : null, null, 30000);
await O.ev(() => [...document.querySelectorAll('[data-apx-pm2="ap2:LF3"] button')].find(b => /change|pick/.test(b.textContent)).click());
await H.waitFor(O, () => document.querySelector('[data-apx-pm2="ap2:LF3"] [data-apx-pm2p="pm3@grayco-cs.com"]') ? true : null, null, 15000);
await O.ev(() => document.querySelector('[data-apx-pm2="ap2:LF3"] [data-apx-pm2p="pm3@grayco-cs.com"]').click());
await H.waitFor(O, () => document.querySelector('[data-apx-pm2="ap2:LF3"] [data-apx-pm2line]') ? true : null, null, 15000);
MAILS.length = 0; SMS.length = 0;
await O.ev(() => { const b = [...document.querySelectorAll('.apx-row[data-k="ap2:LF3"] button')].find(x => /Approve & send/.test(x.textContent)); if (b) b.click(); });
const cp = await H.waitFor(O, () => { const w = document.querySelector('[data-apx-what="ap2:LF3"]'); return w ? { w: w.innerText, p: !!document.querySelector('.apx-row[data-k="ap2:LF3"] [data-apx-paused]') } : null; }, null, 15000);
await O.ev(() => document.querySelector('.apx-row[data-k="ap2:LF3"] [data-apx-conf="yes"]').click());
for (let i = 0; i < 80 && !smsTo(PM3CELL).length; i++) await sleep(250);
ok('6. ⏸ data-entry mode: "— Third PM will call them" + "won’t actually be sent"; the customer e-mail is held (nothing to the customer), Third PM still gets his text with the link',
  cp && /— Third PM will call them\./.test(cp.w) && cp.p && custMail().length === 0 && smsTo(PM3CELL).length === 1 && smsTo(PM3CELL)[0].Body.indexOf('crm.grayco-cs.com/#leads&lead=LEADIN-e3') > 0, { cp, st: item('LF3').status, mails: MAILS.map(m => m.to), sms: SMS.map(x => x.To) });
cset('gc_automation_pause', { on: false }); PZ.reset(); PAUSED = false; await O.ev(() => window._gcPause.refresh());
ok('9a. office (desk): no pop-ups (APPRNOSEND\'s question answered in the page), no page errors', !O.dialogs.length && !errsOf(O).length, { d: O.dialogs.map(d => d.message), e: errsOf(O) });
await O.close();

/* 7. office, phone: the picker fits */
await qLead('LF4', 'LEADIN-e3', 'hal@lead-customer.test', 'Hal Sample', '(901) 555-0187');
const OP = await H.computer('office@grayco-cs.com', { build: BUILD, mobile: true, viewport: { width: 390, height: 844 } });
await H.signIn(OP, 'office@grayco-cs.com', 20000);
await H.waitFor(OP, () => !!(window._crm && (window._crm.leads || []).length >= 3 && window._gcSendPm), null, 90000);
await sleep(4000);
await OP.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
const ph = await H.waitFor(OP, () => document.querySelector('[data-apx-pm2="ap2:LF4"]') ? true : null, null, 40000);
if (ph) { await OP.ev(() => [...document.querySelectorAll('[data-apx-pm2="ap2:LF4"] button')].find(b => /change|pick/.test(b.textContent)).click()); await H.waitFor(OP, () => document.querySelector('[data-apx-pm2="ap2:LF4"] [data-apx-pm2p]') ? true : null, null, 15000); }
const vw0 = await OP.ev(() => { const b = document.querySelector('[data-apx-pm2="ap2:LF4"]'), r = b && b.getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, w: window.innerWidth, right: r ? r.right : 0, chips: b ? b.querySelectorAll('[data-apx-pm2p]').length : 0 }; });
ok('7. office, phone: the picker is on the card with its PMs and fits (no sideways scroll)', ph && vw0.chips === 3 && vw0.sw <= vw0.w + 1 && vw0.right <= vw0.w + 1, vw0);
if (SHOTS) await OP.page().locator('[data-apx-pm2="ap2:LF4"]').screenshot({ path: SHOTS + '/apprpm2_picker_phone.png' }).catch(() => {});
ok('9b. office (phone): no pop-ups, no page errors', !OP.dialogs.length && !errsOf(OP).length, { d: OP.dialogs.map(d => d.message), e: errsOf(OP) });
await OP.close();

/* 8. the PM, phone: the link in his text */
const P = await H.computer('pm@grayco-cs.com', { build: BUILD, mobile: true, viewport: { width: 390, height: 844 } });
await H.signIn(P, 'pm@grayco-cs.com', 20000);
await H.waitFor(P, () => !!(window._crm && (window._crm.leads || []).length >= 3), null, 90000);
await sleep(3000);
await P.ev(() => { location.hash = '#leads&lead=LEADIN-e1'; });
const dr = await H.waitFor(P, () => { const d = document.getElementById('gcl-drawer'); if (!d || !/Eason Sample/.test(d.innerText)) return null;
  return { text: d.innerText, file: [...d.querySelectorAll('[data-d="file"]')].map(b => b.textContent.trim()), links: [...d.querySelectorAll('a[href]')].map(a => a.getAttribute('href')), tel: !!d.querySelector('a[href^="tel:"]') }; }, null, 60000);
ok('8a. the PM opens the link → the lead window: the customer\'s message and contact (tap to call)', dr && /kitchen ceiling/.test(dr.text) && /\(901\) 555-0188/.test(dr.text) && dr.tel && /eason@lead-customer\.test/.test(dr.text), dr && { t: dr.text.slice(0, 1500) });
ok('8b. …and every document that came with the lead: the plan file and the 3D scan link', dr && dr.file.some(f => /Roof plan\.pdf/.test(f)) && dr.links.indexOf(SCAN) >= 0, dr && { file: dr.file, links: dr.links });
const vw = await P.ev(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }));
ok('8c. phone width: no sideways scroll', vw.sw <= vw.w + 1, vw);
if (SHOTS) await P.page().screenshot({ path: SHOTS + '/apprpm2_pm_lead_phone.png' }).catch(() => {});
ok('9c. PM: no pop-ups, no page errors', !P.dialogs.length && !errsOf(P).length, { d: P.dialogs.map(d => d.message), e: errsOf(P) });
await P.close();
const n = R.filter(Boolean).length; console.log('APPRPM2 ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
