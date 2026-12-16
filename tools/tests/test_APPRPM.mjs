// test_APPRPM.mjs <build-dir> [--node-only] — APPRPM (owner 12/3: "what sends, i want to be able to send the lead to a pm too").
// Made-up people, leads and addresses only; nothing leaves this computer: the REAL portal function (approvalAction, op 'topm') and the
// REAL 📤 Send to PM path (_lib/sendpm.js: people / send) run in node on the harness's in-memory cloud; Resend / Twilio are recorded,
// never sent. The browser part (offline harness, Chromium) talks to those same functions.
//  node:
//   1. roles: a PM cannot move an approval to a PM (403); only the PM ROLE can receive it (an estimator → 404); an approval with no lead
//      → 400; the office moves the first e-mail to a new lead to a PM: steps start over at the PM, sentToPm { name, by, at }; nothing sent
//   2. the PM may act on it (✅ Approve — don't send → recorded, nothing sent); an admin still may (another one, approve & send → 1 e-mail)
//  browser:
//   3. the office, desk: "👷 Send to a PM" only on the approvals tied to a lead; the inline picker lists the PM-role staff only (not the
//      estimator / the owner); a tap → ?sendpm (the lead is the PM's, his GrayCo text) + op topm; the card says "👷 Sent to Demo PM · by
//      Office Demo · <time>" and "Waits on: PM Demo PM — or the office …"; the lead's Notes & activity: "👷 Sent to Demo PM from Approvals"; no customer
//      e-mail / text
//   4. the confirm row says what each button does; ⏸ data-entry mode → "won't actually be sent — data-entry mode" next to Yes, approve
//   5. the PM, phone: the card waits on him; ✅ Approve & send → Yes, approve → sent (by him); no sideways scroll
//   6. no pop-ups, no page errors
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
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };

/* ── the node side: every fetch the functions make is answered here, from the harness cloud ── */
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
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-apprpm', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com' });
['PORTAL_MAIL_OFF', 'OWNER_EMAILS', 'SMS_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'APPR_PING_OFF'].forEach(k => delete process.env[k]);
const FN = path.join(BUILD, 'netlify/functions');
const portal = require(FN + '/portal.js'); const C = portal._core;
const SPM = require(FN + '/_lib/sendpm.js');
const PZ = require(FN + '/_lib/pause.js');
try { const AUTO = require(FN + '/_lib/automations.js'); const on = Object.assign(AUTO.defaults(), { staff_text_alerts: true, lead_good_text: false, lead_qualify_text: false }); AUTO._t.setStore({ get: async k => k === AUTO.KEY ? on : null, put: async () => true }); } catch (e) {}

const CUST = 'eason@lead-customer.test', CUSTPH = '9015550188', PMCELL = '9015550111';
H.ACCOUNTS['pm2@grayco-cs.com'] = { id: 'u-pm2', name: 'Other PM', role: 'staff' };
const USERS = [
  { id: 'u-wesley', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u-nick', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u-office', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office', active: true },
  { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', cell: PMCELL, active: true },
  { id: 'u-pm2', name: 'Other PM', email: 'pm2@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u-sbiffle', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Estimator', cell: '9015550112', active: true }];
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
function seed(){
  resetCloud(); MAILS.length = 0; SMS.length = 0;
  cset('users', USERS);
  cset('projects', [{ id: 'P1', name: 'Sample Reroof', client: 'Pat Sample', clientEmail: 'pat@sample-customer.test', address: '1 Sample Ln', pm: 'Demo PM', status: 'Active', autoPO: 'T101', createdAt: ago(900), updatedAt: ago(900) }]);
  cset('leads', [
    { id: 'LEADIN-e1', inboxId: 'LI-e1', name: 'Website lead — Eason Sample', contactName: 'Eason Sample', email: CUST, phone: '(901) 555-0188', address: '4 Sample Cv', city: 'Bartlett', source: 'Website (grayco-cs.com)', websiteLead: true, origin: 'website', stage: 'New Lead', leadKind: 'Residential', createdAt: ago(2), updatedAt: ago(2) },
    { id: 'LEADIN-e2', inboxId: 'LI-e2', name: 'Website lead — Gia Sample', contactName: 'Gia Sample', email: 'gia@lead-customer.test', phone: '(901) 555-0189', source: 'Website (grayco-cs.com)', websiteLead: true, stage: 'New Lead', createdAt: ago(3), updatedAt: ago(3) }]);
  cset('gc_automation_pause', { on: false });
  cset('gc_approval_queue', '[]');
  try { PZ.reset(); } catch (e) {}
}
const ADM = { email: 'wjohnson@grayco-cs.com', role: 'admin', name: 'Wesley Johnson' };
const OFF = { email: 'office@grayco-cs.com', role: 'office', name: 'Office Demo' };
const PMW = { email: 'pm@grayco-cs.com', role: 'staff', name: 'Demo PM' };
const list = () => { const v = cget('gc_approval_queue'); return typeof v === 'string' ? JSON.parse(v) : (v || []); };
const item = id => list().find(x => x.id === id);
const act = (who, op, id, extra) => C.approvalAction(Object.assign({ op, id }, extra || {}), who).catch(e => ({ status: 'threw', out: { error: String(e && e.stack || e) } }));
const qLead = (id, leadId, to, name) => C.queueApproval({ id, kind: 'lead_first_contact', pid: leadId, jobName: 'Website lead — ' + name, pm: null, to, subject: 'GrayCo Construction — we received your request',
  html: '<p>Hi ' + name + ',</p><p>Thanks for reaching out to GrayCo Construction. A project manager will contact you shortly.</p>', attachments: [], meta: { leadId, name, email: to, at: new Date().toISOString() } });
const custMail = () => MAILS.filter(mm => JSON.stringify([mm.to, mm.cc, mm.bcc]).indexOf('lead-customer.test') >= 0);
const custSms = () => SMS.filter(x => /555018[89]/.test(String(x.To || '')));

/* ═════ node ═════ */
seed();
await qLead('N1', 'LEADIN-e1', CUST, 'Eason Sample');
await C.queueApproval({ id: 'NX', kind: 'portal_link', pid: 'P1', jobName: 'Sample Reroof', pm: null, to: 'pat@sample-customer.test', subject: 'Your portal', html: '<p>Hi</p>', meta: {} });
ok('setup: the first e-mail to a new lead waits on the admins (no PM)', item('N1') && item('N1').step === 'admin' && !item('N1').pm, item('N1'));
let r = await act(PMW, 'topm', 'N1', { to: 'pm2@grayco-cs.com' });
ok('1a. a PM cannot send an approval to a PM (403), unchanged', r.status === 403 && item('N1').step === 'admin', r);
r = await act(OFF, 'topm', 'N1', { to: 'sbiffle@grayco-cs.com' });
ok('1b. only the PM role receives it: the estimator → 404', r.status === 404 && item('N1').step === 'admin', r);
r = await act(OFF, 'topm', 'NX', { to: 'pm@grayco-cs.com' });
ok('1c. an approval with no lead → 400', r.status === 400 && !item('NX').sentToPm, r);
r = await act(OFF, 'topm', 'N1', { to: 'pm@grayco-cs.com' });
const n1 = item('N1');
ok('1d. the office → Demo PM: waits on the PM now (steps start at the PM), sentToPm by Office Demo, nothing sent', r.status === 200 && r.out.ok && n1.status === 'waiting' && n1.step === 'pm' && JSON.stringify(n1.steps) === '["pm"]' && n1.pm === 'Demo PM' && n1.pmEmail === 'pm@grayco-cs.com'
  && n1.sentToPm && n1.sentToPm.by === 'Office Demo' && n1.sentToPm.at && n1.sentToPm.was.step === 'admin' && MAILS.length === 0 && SMS.length === 0, { r: r.out, n1, MAILS: MAILS.length, SMS: SMS.length });
r = await act(PMW, 'approve', 'N1', { noSend: true });
ok('2a. the PM may act on it himself: ✅ Approve — don\'t send → recorded (role pm), nothing sent', r.status === 200 && item('N1').status === 'recorded' && item('N1').approvals.slice(-1)[0].role === 'pm' && MAILS.length === 0, { r: r.out, it: item('N1') });
r = await act(OFF, 'topm', 'N1', { to: 'pm@grayco-cs.com' });
ok('2b. not waiting any more → 409', r.status === 409, r);
await qLead('N2', 'LEADIN-e2', 'gia@lead-customer.test', 'Gia Sample');
await act(OFF, 'topm', 'N2', { to: 'pm2@grayco-cs.com' });
r = await act(ADM, 'approve', 'N2');
ok('2c. an admin still may act on one sent to a PM (approve & send → 1 e-mail to the lead)', r.status === 200 && r.out.sent === true && item('N2').status === 'sent' && custMail().length === 1, { r: r.out, mails: MAILS.length });
const ppl = await SPM.people();
ok('2d. the people list carries the role (Demo PM / Other PM are pm; the estimator is not)', ppl.filter(p => p.role === 'pm').map(p => p.name).sort().join() === 'Demo PM,Other PM' && ppl.some(p => p.role === 'estimator'), ppl);

if (NODE_ONLY) { const n = R.filter(Boolean).length; console.log('APPRPM ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1); }

/* ═════ the browser ═════ */
seed();
await qLead('LF1', 'LEADIN-e1', CUST, 'Eason Sample');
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
  if (method === 'POST' && !query.open && !query.log) { const o = await SPM.send(body, me); return o.ok ? o : { status: o.code || 400, body: o }; }
  return { ok: true };
});
H.onFn('automation-pause', async () => ({ ok: true, paused: PAUSED, flag: { on: PAUSED } }));
const errsOf = A => A.errs.filter(e => !/ResizeObserver|Script error/.test(e));
const SHOTS = process.env.GC_SHOTS || '';
const O = await H.computer('office@grayco-cs.com', { build: BUILD, viewport: { width: 1280, height: 900 } });
await H.signIn(O, 'office@grayco-cs.com', 20000);
await H.waitFor(O, () => !!(window._crm && (window._crm.leads || []).length >= 2 && window._gcSendPm && window._gcLeadsHub), null, 90000);
await sleep(4000);
await O.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
const has = await H.waitFor(O, () => { const a = document.querySelector('.apx-row[data-k="ap2:LF1"]'), b = document.querySelector('.apx-row[data-k="ap2:PL1"]'); if (!a || !b) return null;
  const t = el => [...el.querySelectorAll('button')].map(x => x.textContent.trim()); return { lf: t(a), pl: t(b) }; }, null, 40000);
ok('3a. "👷 Send to a PM" on the lead\'s approval only (not on the portal-link one)', has && has.lf.includes('👷 Send to a PM') && !has.pl.some(x => /Send to a PM/.test(x)), has);
await O.ev(() => [...document.querySelectorAll('.apx-row[data-k="ap2:LF1"] button')].find(b => b.textContent.trim() === '👷 Send to a PM').click());
const pk = await H.waitFor(O, () => { const b = document.querySelector('[data-apx-pmbox="ap2:LF1"]'); if (!b) return null; const p = [...b.querySelectorAll('[data-apx-pm]')]; return p.length ? { emails: p.map(x => x.getAttribute('data-apx-pm')), names: p.map(x => x.textContent.trim()), text: b.innerText, inRow: !!b.closest('.apx-row') } : null; }, null, 20000);
ok('3b. the inline picker (in the card, no popup) lists the PM-role staff only: Demo PM, Other PM (📵) — not the estimator / the owners', pk && pk.inRow && pk.emails.slice().sort().join() === 'pm2@grayco-cs.com,pm@grayco-cs.com' && pk.names.some(n => /Other PM 📵/.test(n)) && /Nothing goes to the customer/.test(pk.text), pk);
if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await O.page().locator('.apx-row[data-k="ap2:LF1"]').screenshot({ path: SHOTS + '/apprpm_picker_desk.png', timeout: 8000 }).catch(e => console.log('shot:', e.message.slice(0, 200))); }
await O.ev(() => document.querySelector('[data-apx-pmbox="ap2:LF1"] [data-apx-pm="pm@grayco-cs.com"]').click());
const line = await H.waitFor(O, () => { const r0 = document.querySelector('.apx-row[data-k="ap2:LF1"]'); const l = r0 && r0.querySelector('[data-apx-spm]'); return l ? { line: l.innerText, waits: (r0.querySelector('.apx-w') || {}).innerText, msg: ((r0.parentNode || document).querySelector('[data-apx-spm-msg="ap2:LF1"]') || {}).innerText || '' } : null; }, null, 30000);
const send = CALLS.find(c => c.fn === 'texts' && c.method === 'POST'), topm = CALLS.find(c => c.fn === 'portal' && c.op === 'topm');
ok('3c. the tap → the existing 📤 Send to PM (?sendpm: the lead, Demo PM) then the approval op topm', send && send.body.leadId === 'LEADIN-e1' && send.body.to === 'pm@grayco-cs.com' && topm && topm.id === 'LF1' && topm.to === 'pm@grayco-cs.com' && CALLS.indexOf(send) < CALLS.indexOf(topm), { send, topm });
ok('3d. the card: "👷 Sent to Demo PM · by Office Demo · <time>" and "Waits on: PM Demo PM — or the office …"', line && /👷 Sent to Demo PM · by Office Demo · \d+\/\d+/.test(line.line) && /Waits on: (you \()?PM Demo PM — or the office/.test(line.waits), line);
const lf1 = item('LF1');
ok('3e. the approval waits on Demo PM (server)', lf1 && lf1.status === 'waiting' && lf1.step === 'pm' && lf1.pmEmail === 'pm@grayco-cs.com' && lf1.sentToPm && lf1.sentToPm.by === 'Office Demo', lf1);
const pmText = SMS.filter(x => /9015550111/.test(String(x.To || '').replace(/\D/g, '')));
ok('3f. Demo PM got the lead the usual way (his GrayCo text with the lead; the 🧭 trail logs "sent")', pmText.length >= 1 && /Eason Sample/.test(pmText[0].Body || '') && (await SPM.trail('LEADIN-e1')).some(e => e.kind === 'sent' && e.to === 'Demo PM' && e.by === 'Office Demo'), { pmText, SMS: SMS.length });
ok('3g. nothing went to the customer (no e-mail, no text)', custMail().length === 0 && custSms().length === 0, { mails: MAILS.map(m => m.to), sms: SMS.map(x => x.To) });
const ld = await H.waitFor(O, () => { const l = (window._crm.leads || []).find(x => x.id === 'LEADIN-e1'); return l && (l.activity || []).some(a => /👷 Sent to Demo PM from Approvals/.test(a.text)) ? { pm: l.pm, act: (l.activity || []).map(a => a.text) } : null; }, null, 15000);
ok('3h. the lead is Demo PM\'s and its Notes & activity says "👷 Sent to Demo PM from Approvals"', ld && ld.pm === 'Demo PM' && ld.act.some(t => /📤 Sent to Demo PM/.test(t)), ld);
await O.ev(() => { try { window._gcLeadsHub.open('LEADIN-e1'); } catch (e) {} });
const na = await H.waitFor(O, () => { const d = document.getElementById('gcl-drawer'); return d && /👷 Sent to Demo PM from Approvals/.test(d.innerText) ? true : null; }, null, 15000);
ok('3i. …shown in the lead window\'s Notes & activity', !!na);
await O.ev(() => { try { window._gcLeadsHub.close(); } catch (e) {} window._setView('approvals'); });
await sleep(1500);
/* 4. the confirm row */
await O.ev(() => { const b = [...document.querySelectorAll('.apx-row[data-k="ap2:LF1"] button')].find(x => /Approve & send/.test(x.textContent)); if (b) b.click(); });
const cf = await H.waitFor(O, () => { const l = document.querySelector('[data-apx-legend="ap2:LF1"]'); return l ? { text: l.innerText, paused: !!document.querySelector('.apx-row[data-k="ap2:LF1"] [data-apx-paused]') } : null; }, null, 15000);
ok('4a. the confirm row says what each button does', cf && /Yes, approve — sends this e-mail to eason@lead-customer\.test now/.test(cf.text) && /Approve — don’t send — marks it done, nothing is e-mailed \(do this if you’ll reach out yourself\)/.test(cf.text) && /Cancel — closes this, nothing changes/.test(cf.text) && !cf.paused, cf);
if (SHOTS) await O.page().locator('.apx-row[data-k="ap2:LF1"]').screenshot({ path: SHOTS + '/apprpm_confirm_desk.png' }).catch(() => {});
PAUSED = true; await O.ev(() => window._gcPause.refresh()); await O.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} }); await sleep(1500);
const cp = await H.waitFor(O, () => { const r0 = document.querySelector('.apx-row[data-k="ap2:LF1"]'), y = r0 && r0.querySelector('[data-apx-conf="yes"]'), p = r0 && r0.querySelector('[data-apx-paused]'); return y && p ? { p: p.textContent, next: (() => { let n = y.nextElementSibling; while (n && n.classList.contains('gc-nosend')) n = n.nextElementSibling; return n === p; })() } : null; }, null, 15000);
ok('4b. ⏸ data-entry mode: "won’t actually be sent — data-entry mode" next to Yes, approve', cp && /won’t actually be sent — data-entry mode/.test(cp.p) && cp.next, cp);
await O.ev(() => document.querySelector('.apx-row[data-k="ap2:LF1"] [data-apx-conf="no"]').click()); await sleep(800);
ok('4c. Cancel closes it, nothing changes', await O.ev(() => !document.querySelector('[data-apx-legend="ap2:LF1"]')) && item('LF1').status === 'waiting' && custMail().length === 0);
PAUSED = false; await O.ev(() => window._gcPause.refresh());
ok('6a. office: no pop-ups, no page errors', !O.dialogs.length && !errsOf(O).length, { d: O.dialogs.map(d => d.message), e: errsOf(O) });
await O.close();

/* 5. the PM, phone */
const P = await H.computer('pm@grayco-cs.com', { build: BUILD, mobile: true, viewport: { width: 390, height: 844 } });
await H.signIn(P, 'pm@grayco-cs.com', 20000);
await H.waitFor(P, () => !!(window._crm && (window._crm.users || []).length >= 3), null, 90000);
await sleep(4000);
await P.ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
const pr = await H.waitFor(P, () => { const r0 = document.querySelector('.apx-row[data-k="ap2:LF1"]'); return r0 ? { btns: [...r0.querySelectorAll('button')].map(b => b.textContent.trim()), waits: (r0.querySelector('.apx-w') || {}).innerText, line: (r0.querySelector('[data-apx-spm]') || {}).innerText } : null; }, null, 40000);
ok('5a. the PM (phone) has it waiting on him, with "👷 Sent to Demo PM", and can approve (no 👷 Send to a PM for a PM)', pr && /Waits on: you/.test(pr.waits) && /Sent to Demo PM/.test(pr.line || '') && pr.btns.some(t => /Approve & send/.test(t)) && !pr.btns.some(t => /Send to a PM/.test(t)), pr);
const vw = await P.ev(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }));
ok('5b. phone width: no sideways scroll', vw.sw <= vw.w + 1, vw);
if (SHOTS) await P.page().locator('.apx-row[data-k="ap2:LF1"]').screenshot({ path: SHOTS + '/apprpm_pm_phone.png' }).catch(() => {});
await P.ev(() => [...document.querySelectorAll('.apx-row[data-k="ap2:LF1"] button')].find(b => /Approve & send/.test(b.textContent)).click());
await H.waitFor(P, () => document.querySelector('.apx-row[data-k="ap2:LF1"] [data-apx-conf="yes"]') ? true : null, null, 10000);
await P.ev(() => document.querySelector('.apx-row[data-k="ap2:LF1"] [data-apx-conf="yes"]').click());
for (let i = 0; i < 60 && item('LF1').status !== 'sent'; i++) await sleep(250);
const s1 = item('LF1');
ok('5c. his Yes, approve → sent to the lead by Demo PM (role pm) — one e-mail', s1.status === 'sent' && s1.sentBy === 'Demo PM' && s1.approvals.slice(-1)[0].role === 'pm' && custMail().length === 1, { st: s1.status, by: s1.sentBy, ap: s1.approvals, mails: custMail().length });
ok('6b. PM: no pop-ups, no page errors', !P.dialogs.length && !errsOf(P).length, { d: P.dialogs.map(d => d.message), e: errsOf(P) });
await P.close();
const n = R.filter(Boolean).length; console.log('APPRPM ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
