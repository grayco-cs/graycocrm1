// test_GOLIVESCOPE_fn.mjs [worktree] — patch GOLIVESCOPE (owner 12/16: "all data entry for our company that's on hold starts January 1
// auto but all texts and emails that go out maybe we can try portal … and just keep it in portals"; "… customer emails and texts beside the
// welcome text we can do a trial run as welcome text with portal and everything else do in portal or in person").
// The go-live stays 2027-01-01 00:00 Central. It turns ON: staff / internal automations, everything to subs, customer portal publishing,
// and for customers ONLY the 👋 welcome text with the portal link. Every other automatic customer e-mail / text is turned OFF.
// Node only; everything mocked (Supabase REST = an in-memory gc_kv + gc_portal; Twilio / Resend recorded, never sent). Fake clock.
// MADE-UP people, numbers and jobs; roles only. Usage: node tools/tests/test_GOLIVESCOPE_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-w',
  TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'CUST_QUIET_OFF', 'PORTAL_BASE_URL', 'LOGO_BASE_URL', 'PORTAL_MAIL_OFF', 'TWILIO_LOCAL_NUMBERS', 'URL', 'DEPLOY_PRIME_URL', 'GOLIVE_TRIAL_OFF', 'WELCOME_APPR_OFF', 'APPT_WELCOME_OFF'].forEach(k => { delete process.env[k]; });
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); } }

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
  if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init.body))); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
require(path.join(SRC, '_lib/pause.js')).install();
const G = require(path.join(SRC, '_lib/golive.js'));
const A = require(path.join(SRC, '_lib/automations.js'));
const W = require(path.join(SRC, '_lib/welcome.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const CQ = require(path.join(SRC, '_lib/custquiet.js'));
const P = require(path.join(SRC, '_lib/pause.js'));
let T = 0; const clock = () => T;
W._D.now = clock; SA._D.now = clock; CQ._t.setNow(clock); G._D.now = clock;
W._D.contactOff = async () => ({ text: false, email: false });
const CT = s => { const [d, hm] = s.split(' '); return Date.parse(d + 'T' + hm + ':00Z') + 6 * 3600e3; };   /* Central wall clock (winter UTC-6) */
const iso = ms => new Date(ms).toISOString();

(async () => {
  /* ═════ A. the go-live itself (state in a made-up gc_kv) ═════ */
  console.log('A. the go-live switch list and the run at 2027-01-01 00:00 Central');
  ok(G.DEFAULT_DATE === '2027-01-01' && G.midnightUtc(G.DEFAULT_DATE) === '2027-01-01T06:00:00.000Z' && P.ENDS_AT === Date.parse('2027-01-01T06:00:00Z'), 'the date stays Jan 1, 2027 12:00 AM Central (go-live and the end of data-entry mode)');
  ok(G.SWITCH_CUST.join() === 'customer_welcome,portal_gate_queue,ctext_sign7,ctext_invoice,ctext_due,thank_you_queue', 'customers: ONLY the welcome + portal publishing + the main-5 texts (CUSTTEXT3, owner 12/17) switch on', G.SWITCH_CUST);
  ok(A.LIST.filter(a => a.group === 'sub' && a.key !== 'coi_requests').every(a => G.SWITCH.includes(a.key)), 'every sub automation switches on (the replaced old paper run stays as it is)', G.SWITCH_SUB);
  ok(A.LIST.filter(a => a.group === 'staff').every(a => G.SWITCH.includes(a.key)), 'every staff / internal automation switches on', A.LIST.filter(a => a.group === 'staff' && !G.SWITCH.includes(a.key)).map(a => a.key));
  ok(A.LIST.filter(a => a.group === 'cust' && G.SWITCH.includes(a.key)).map(a => a.key).sort().join() === 'ctext_due,ctext_invoice,ctext_sign7,customer_welcome,portal_gate_queue,thank_you_queue', 'no other customer automation is in the ON list');
  ok(['appt_confirmations', 'estimate_followups', 'invoice_email_queue', 'final_invoice_reminders', 'ar_reminders', 'portal_invite_email', 'we_need_reminders'].every(k => G.SWITCH_OFF.includes(k)) && !['lead_qualify_text', 'lead_good_text', 'text_auto_answers'].some(k => G.SWITCH_OFF.includes(k)), 'the other customer e-mails / texts are in the OFF list', G.SWITCH_OFF);
  ok(G.SWITCH.concat(G.SWITCH_OFF).every(k => A.BY[k]) && !G.SWITCH.some(k => G.SWITCH_OFF.includes(k)), 'every key is a real ⚡ automation, none in both lists');

  const GK = new Map();
  GK.set(A.KEY, { estimate_followups: true, lead_good_text: true, portal_gate_queue: false, sub_doc_expiry: false, daily_plan: false, call_recording: false });
  GK.set(P.KEY, { on: true, at: '2026-11-02T15:00:00.000Z', by: 'Sample Admin' });
  const ANN = [], LINKS = [];
  G._D.kvGet = async k => GK.has(k) ? JSON.parse(JSON.stringify(GK.get(k))) : null;
  G._D.kvPut = async (k, v) => { GK.set(k, JSON.parse(JSON.stringify(v))); return true; };
  G._D.crmData = async () => ({ projects: [{ id: 'PJ1', name: 'Sample Roof', status: 'in progress' }], users: [{ name: 'Sample PM', email: 'pm.sample@grayco-cs.com', role: 'Project Manager', active: true }] });
  G._D.activePids = async () => LINKS.slice();
  G._D.createLinks = async pids => { LINKS.push(...pids); return pids.length; };
  G._D.announce = async rec => { ANN.push(rec); return true; };
  G.resetCutoff();

  T = CT('2026-12-31 00:10'); await G.tick();
  const an = ANN[0] || {};
  ok(ANN.length === 1 && /ONLY the 👋 welcome text/.test(an.text) && /Every other automatic customer e-mail or text stays OFF/.test(an.text) && /everything to subs/.test(an.text) && /staff \/ internal/.test(an.text), 'Dec 31: the staff announcement says exactly what turns on and what stays off', an.text);
  ok(GK.get(P.KEY).on === true && !(GK.get('gc_golive').golive || {}).state, 'Dec 31: nothing switched yet, data-entry mode still on');
  ok(G.trialBlocks('appt', CT('2026-12-31 23:59')) === false, 'before go-live the trial rule is not in play (data-entry mode holds everything)');

  T = CT('2027-01-01 00:05'); await G.tick();
  const row = GK.get(A.KEY), gst = GK.get('gc_golive');
  ok((gst.golive || {}).state === 'done' && GK.get(P.KEY).on === false, 'Jan 1 12:05 AM: go-live ran, data-entry mode OFF', gst.golive);
  ok(G.SWITCH_STAFF.every(k => A.valueOf(row, k) === true), 'Jan 1: every internal (staff) automation is ON');
  ok(G.SWITCH_SUB.every(k => A.valueOf(row, k) === true) && row.sub_doc_expiry === true, 'Jan 1: every sub automation is ON (sub papers, schedule texts, bid nudges, W-9s, lien waivers per job)');
  ok(A.valueOf(row, 'portal_gate_queue') === true, 'Jan 1: customer portal publishing is ON (it had been turned off)');
  ok(A.valueOf(row, 'customer_welcome') === true, 'Jan 1: the customer welcome is ON');
  ok(G.SWITCH_OFF.every(k => A.valueOf(row, k) === false) && row.estimate_followups === false && row.lead_good_text === true, 'Jan 1: every other customer e-mail / text is OFF (also ones someone had turned on); the lead intake texts stay as they are (owner 12/16)');
  ok(row.call_recording === false && A.valueOf(row, 'bid_result_emails') === false && A.valueOf(row, 'adjuster_followups') === false, 'the ones the owner decides himself stay as they were');
  ok((P.autoEnded(GK.get(P.KEY)) === false) && P.autoEnded({ on: true, at: '2026-11-02T15:00:00.000Z' }, CT('2027-01-01 00:05')) === true, 'data-entry mode also ends by its own date rule on Jan 1 (a sub e-mail is no longer held)');
  const v = await G.view();
  ok(v.keys.find(k => k.key === 'customer_welcome').group === 'customer' && /ONLY the welcome text/.test(v.keys.find(k => k.key === 'customer_welcome').desc) && v.keys.find(k => k.key === 'sub_doc_expiry').group === 'sub' && /^👷 Subs — /.test(v.keys.find(k => k.key === 'sub_doc_expiry').name), 'Admin → ⚡ Automations → Go-live: the list is grouped (customer / subs / staff) and the welcome says "trial"');
  ok(v.steps.some(x => /ONLY the 👋 welcome text/.test(x) && /every other automatic customer e-mail or text/.test(x)) && v.off.some(k => k.key === 'appt_confirmations'), 'the Go-live steps say exactly what turns on and what stays off', v.steps);

  /* ═════ B. after go-live: the welcome goes, the other customer messages do not, a staff send is unchanged ═════ */
  console.log('B. after go-live (data-entry mode off): welcome yes, appointment notice / 1-hour reminder no, manual send unchanged');
  const EM = { pat: 'pat@grayco-cs.com', off: 'olive@grayco-cs.com' };
  const USERS = [{ id: 'u-pat', name: 'Pat Sample', email: EM.pat, role: 'Project Manager', title: 'Project Manager', phone: '9015552003', active: true },
    { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', title: 'Office Manager', phone: '9015552004', active: true }];
  let customers = [{ id: 'C-old', name: 'Ellen Oldsample', type: 'homeowner', phone: '9015557100', email: 'ellen@example.com', created: '2026-05-01' }];
  let projects = [{ id: 'P-old', name: 'Oldsample Roof', client: 'Ellen Oldsample', customerId: 'C-old', clientPhone: '9015557100', status: 'active', pm: 'Pat Sample', createdAt: '2026-06-01T15:00:00Z' }];
  let schedule = [];
  const save = () => { setKv('projects', projects); setKv('customers', customers); setKv('leads', []); setKv('schedule', schedule); };
  setKv('users', USERS); setKv('gc_sms_state', { optout: {} }); setKv('gc_job_messages', []); setKv('gc_automations', row);
  setKv('gc_automation_pause', { on: false, at: '2027-01-01T06:05:00.000Z', by: 'go-live' });
  const run = async () => { save(); P.reset(); return W.tick({}); };
  const store = () => getKv('gc_welcome') || {};
  const smsTo = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
  const mailTo = e => MAIL.filter(x => (x.to || []).indexOf(e) >= 0);
  const cards = () => (getKv('gc_approval_queue') || []).filter(x => x && typeof x === 'object');

  T = CT('2027-01-01 00:10'); await run();   /* the first run arms (what is already in the CRM counts as known) */
  T = CT('2027-01-05 10:00');
  customers.push({ id: 'C-1', name: 'Cara Samplenew', type: 'homeowner', phone: '9015557301', email: 'cara@example.com', created: '2027-01-05', createdAt: iso(T) });
  projects.push({ id: 'P-1', name: 'Samplenew Kitchen', client: 'Cara Samplenew', customerId: 'C-1', clientPhone: '9015557301', clientEmail: 'cara@example.com', address: '9 Oak St', status: 'bidding', pm: 'Pat Sample', createdAt: iso(T) });
  await run();
  schedule.push({ id: 'S-1', pid: 'P-1', title: '🏠 Site visit', type: 'site visit', apptKind: 'site visit', scope: 'job', source: 'sendpm', addedAt: iso(T), date: '2027-01-07', time: '14:30', address: '9 Oak St', assignee: 'Pat Sample', assigneeEmail: EM.pat, by: 'Pat Sample' });
  await run();
  const wi = (store().items || []).find(x => x.kind === 'welcome' && x.custId === 'C-1') || {};
  const wcards = cards().filter(x => /welcome/i.test(String(x.kind) + ' ' + String(x.title)));
  ok(wi.status === 'sent' && (wi.result || {}).why !== G.TRIAL_SAY && (smsTo('9015557301').length === 1 || wcards.length >= 1), 'the 👋 welcome text (with the portal link) goes — by text, or (January rule) as its ✅ Approvals card that sends on approval', { wi, sms: SMS.length, cards: wcards.map(x => x.title) });
  const wtext = (smsTo('9015557301')[0] || {}).Body || JSON.stringify(wcards.map(x => x.meta || x.body || x.text || ''));
  ok(/portal\.grayco-cs\.com\/#t=/.test(wtext), 'the welcome carries the portal link', wtext.slice(0, 300));

  const sms0 = SMS.length, mail0 = MAIL.length, cards0 = cards().length;
  T = CT('2027-01-05 11:00');
  schedule.push({ id: 'S-12', pid: 'P-old', title: '🏠 Site visit', type: 'site visit', apptKind: 'site visit', scope: 'job', source: 'sendpm', addedAt: iso(T), date: '2027-01-08', time: '10:00', address: '1 Oldsample St', assignee: 'Pat Sample', assigneeEmail: EM.pat });
  await run();
  const ai = (store().items || []).find(x => x.kind === 'appt' && x.custId === 'C-old') || {};
  /* owner 12/17 (patch CUSTMSG): appointment confirmations are ON — an existing customer's later appointment gets ONE confirmation */
  ok(ai.status === 'sent' && (ai.result || {}).why !== G.TRIAL_SAY, 'an existing customer\'s appointment confirmation → goes (owner 12/17: appointment confirmations on)', ai);
  const aCards = cards().length - cards0;
  ok(smsTo('9015557100').length + aCards === 1, '… exactly one confirmation (a text, or its ✅ Approvals card)', { sms: smsTo('9015557100').map(x => x.Body), cards: aCards });
  const sms1 = SMS.length, mail1 = MAIL.length;

  /* the 1-hour reminder for Cara's appointment (her welcome carried the appointment) */
  const st0 = getKv('gc_welcome'); const ap = (st0.appts || {})['S-1'];
  if (ap && !ap.notifiedAt) { ap.notifiedAt = iso(CT('2027-01-05 10:00')); setKv('gc_welcome', st0); }
  T = CT('2027-01-07 13:30'); P.reset(); await W.reminders();
  const ri = (store().items || []).find(x => x.kind === 'reminder' && x.apptId === 'S-1') || {};
  ok(ri.status !== 'sent' && SMS.length === sms1 && MAIL.length === mail1, 'the automatic 1-hour reminder → NOT sent (stays off — owner list)', { ri, sms: SMS.slice(sms1) });

  /* a staff member's own send is not touched by the trial rule */
  T = CT('2027-01-07 15:00');
  const mr = await W.manual({ op: 'send', custId: 'C-old', pid: 'P-old', kind: 'newproj' }, { name: 'Olive Office', email: EM.off, office: true, role: 'office' });
  const mi = (store().items || []).filter(x => x.kind === 'newproj' && x.custId === 'C-old').pop() || {};
  ok(mi.auto === false && (mi.result || {}).why !== G.TRIAL_SAY && mi.status === 'sent', 'a staff "Send new-project text" by hand → goes as before (never blocked by the trial rule)', { mr, mi });
  ok(G.trialBlocks('welcome') === false && G.trialBlocks('welcome_welcome') === false && G.trialBlocks('appt') === false && G.trialBlocks('appt_update') === false && G.trialBlocks('appt_cancel') === false && G.trialBlocks('reminder') === true && G.trialBlocks('newproj') === true, 'the rule: the welcome and the appointment notices go by themselves after go-live (owner 12/17); reminder + new-project stay held');
  process.env.GOLIVE_TRIAL_OFF = '1'; ok(G.trialBlocks('reminder') === false, 'GOLIVE_TRIAL_OFF=1 lifts it'); delete process.env.GOLIVE_TRIAL_OFF;

  console.log('\nGOLIVESCOPE_fn: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(1); });
