// test_PMTEXTONLY.mjs [worktree] — patch PMTEXTONLY (owner 12/18, after PMLSA went live): "He should only be getting texts if we assign
// them to him only. No PMs get leads unless it says 'admin with my name - assigned you lead with phone number and link to lsa or whatever
// the lead is'. I do not want to bombard my team like that." (The PM: "I've got 8 Text already about these lsa things still coming in".)
// Node only; everything mocked (Supabase REST: an in-memory gc_kv; Twilio: recorded, never sent; the mailer: recorded). Made-up people,
// numbers, codes and links.
//   a. THE OWNER'S CASE: an admin assigns an LSA lead with a number to the PM, and a Priority 10 bid an admin gave him is due the next
//      morning; the full 10-minute tick (bid-alerts remind: the LSA steps, the dispute / reply ladders, bid reminders, speed to lead,
//      held texts) runs every 10 minutes for 48 h. BEFORE: the PM got the rating / bid-due texts too → AFTER: exactly ONE text.
//   b. that one text is the assignment text: "GrayCo: <first> assigned you a lead: <name> · <phone> · CRM: <crm link>[ · LSA: <link>]"
//      (owner 12/18, later: the first name only — no "(Admin)"; the CRM link and the LSA link both tappable) — also from the office, also for a website lead, "no phone number yet" for a no-phone LSA lead; no e-mail to him;
//      the To-Dos / 🔔 notices are still in the CRM.
//   c. an automatic assignment (Auto · …, the 5 PM rule) → 0 texts.
//   d. re-saving the same assignment → no second text.
//   e. the owners' / admins' own alerts and the Marketing Manager's LSA turn are unchanged.
//   g. THE ONLY AUTOMATIC ASSIGNMENTS, BY ROLE (owner 12/18, _lib/roleassign.js): A a mitigation lead → the Mitigation Manager at
//      once + ONE text; B an insurance claim / TPA lead nobody has at 2 h → the Lead Insurance PM + ONE text (1 h 59 → nothing; an admin
//      assigned it at 30 min → no rule); his hand-off to another PM → the normal assignment text; C any lead nobody has at 48 h → the Lead
//      Estimator + ONE text (47 h → nothing; an admin at 10 h → nothing; a no-phone LSA lead → never); D an empty role → nobody — at 48 h
//      the lead opens in 🙋 Unclaimed to every PM / APM / estimator (47 h: the PM does not see it; 48 h: he sees it, takes it, 0 texts);
//      an admin assigns at any time; E the roofing / trade routing assigns nobody.
//   h. THE EMERGENCY CHAIN OF COMMAND (owner 12/18, final — _lib/emergladder.js, emerg-voice.js). BEFORE: keyword "emergency" leads
//      rang / texted a ladder → AFTER: only a VETTED emergency starts it — canStartEmergency(): (a) an APPROVED TPA (admin list
//      gc_emerg_cfg.tpas; exact sender domain, no free mail / look-alike / Reply-To mismatch / failed DMARC) whose own STRUCTURED
//      priority field says emergency; (b) "✅ Verified emergency" by the Office / Admin / Mitigation Manager ROLE with a note; (c) "LSA
//      emergency screening" (default OFF): the classifier says yes + high confidence, after hours (7 PM–7 AM Central or a weekend).
//      Keywords, unscreened LSA, forms, texts → 0 texts, 0 calls, only "⚠ Possible emergency — verify". ONE chain, day and night
//      (EMERG_CHAINS): Mitigation Manager → Lead Insurance PM → Foreman → Admin (owners together) → the FINAL ROUND (everyone in 1–3 who
//      did not answer + the On call crew, a text + one call each at once: "admin <first> is handling …" after an Admin ack, "NOBODY has
//      answered yet" after Admin's sequence). Each person: a text (no customer phone) → 2 min → call #1 → call #2 at once → the next.
//      Any ack stops it; the office gets an FYI by day; the call: 1 connects (<Dial>, no digits spoken), 2 texts the details, 3 (the
//      Foreman) the owner, 9 passes; a bad X-Twilio-Signature → 403; voice off → "voice unavailable" + texts. "ADMIN" / 📞 Call admin
//      bring Admin in; 🛑 Stop emergency (Admin); On call set by Admin / Office; a NOT reply on an LSA chain = a false screen (counted).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-pmtextonly', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'LEAD_INTAKE_ALERTS', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'WEBSITE_AUTO_REPLY', 'LSA_DEFAULT_PM_EMAIL',
  'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'LEAD_ADMINS', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'ESTMAIL_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1600) : '')); } }

const KV = new Map(), SMS = [], MAIL = [], CALLS = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pm: 'sam.pmtest@grayco-cs.com', off: 'olive@grayco-cs.com', mm: 'mkt.person@example.test' };
const USERS_BY_TOKEN = { 'tok-o1': EM.o1, 'tok-o2': EM.o2, 'tok-pm': EM.pm, 'tok-off': EM.off, 'tok-mm': EM.mm };
let XSTAFF = {};   /* section g: the role holders */
const STAFF = () => Object.assign({ [EM.o1]: { role: 'admin', name: 'Ann Owner', active: true }, [EM.o2]: { role: 'admin', name: 'Ben Owner', active: true }, [EM.off]: { role: 'office', name: 'Olive Office', active: true },
  [EM.pm]: { role: 'Project Manager', name: 'Sam Pmtest', active: true }, [EM.mm]: { role: 'staff', name: 'Mark Eting', active: false, profile: 'marketing', mkt_active: true } }, XSTAFF);
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
let KVT = 0; const kvAt = () => new Date(Date.UTC(2026, 0, 1) + (++KVT) * 1000).toISOString();
const setKv = (k, v) => KV.set(k, { value: v, updated_at: kvAt() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/auth/v1/user') { const h = init.headers || {}; const t = String(h.Authorization || h.authorization || '').replace(/^Bearer\s+/, ''); const e = USERS_BY_TOKEN[t]; return e ? J(200, { email: e }) : J(401, {}); }
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const S = STAFF(), e = (u.searchParams.get('email') || '').replace(/^eq\./, ''); const row = x => Object.assign({ email: x }, S[x]); return J(200, e ? (S[e] ? [row(e)] : []) : Object.keys(S).map(row)); }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: kvAt() }); return J(200, [{ key }]); }
      if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach(b => KV.set(b.key, { value: b.value, updated_at: kvAt() })); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com' && /\/Calls\.json$/.test(u.pathname)) { const p = Object.fromEntries(new URLSearchParams(init.body)); CALLS.push(p); return J(201, { sid: 'CA' + CALLS.length }); }   /* the voice calls (section h, nights) */
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body || '{}')); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
const AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true });
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const LR = require(path.join(SRC, '_lib/lsarate.js'));
const TX = require(path.join(SRC, 'texts.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
let T = Date.now(); const clock = () => T;
SA._D.now = clock; BI._now = clock;
try { require(path.join(SRC, 'missed-call.js'))._now = clock; } catch (e) {}
LR._D.mail = async (to, subject, html) => { MAIL.push({ to, subject, html }); return { ok: true }; };
let PT = null; try { PT = require(path.join(SRC, '_lib/pmtextonly.js')); } catch (e) { PT = null; }

const O1 = '9015552001', O2 = '9015552002', PMC = '9015552003', OFF = '9015552004', MMC = '9015552009';
const USERS = [
  { id: 'u-pm', name: 'Sam Pmtest', email: EM.pm, role: 'Project Manager', cell: PMC, active: true, createdAt: '2022-01-01T12:00:00Z' },
  { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', title: 'Owner 2', cell: O2, active: true, createdAt: '2020-06-01T12:00:00Z' },
  { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', title: 'Owner 1', cell: O1, active: true, createdAt: '2019-01-01T12:00:00Z' },
  { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
  { id: 'u-mm', name: 'Mark Eting', email: EM.mm, role: 'marketing', profile: 'marketing', cell: MMC, active: true }];
function world(){
  KV.clear(); SMS.length = 0; MAIL.length = 0; CALLS.length = 0;
  setKv('users', USERS);
  setKv('projects', []); setKv('customers', []); setKv('leads', []); setKv('gc_job_messages', []); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', []);
}
const iso = ms => new Date(ms).toISOString();
const H = 3600e3;
const CALL = Date.parse('2026-12-16T19:47:00Z');   /* Wed 12/16 1:47 PM Central → Google's due 12/18 1:47 PM */
const LSAURL = id => 'https://ads.google.com/localservices/leads/DEMO' + id;
const lsaLead = (id, o) => Object.assign({ id, title: 'Google LSA call', source: 'Google LSA', status: 'imported',
  contact: { name: 'Google LSA caller (1:47 PM)', phone: '' },
  leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true, lsaCallAt: iso(CALL), receivedAt: iso(CALL), lsaJob: 'Roofing — roof repair', lsaLink: LSAURL(id.slice(-2)) }, receivedAt: iso(CALL) }, o || {});
const autoPm = at => ({ pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Auto · 5 PM default PM (nobody assigned it)', assignedAt: iso(at), autoAssignedAt: iso(at),
  hold: { state: 'auto', name: 'Sam Pmtest', email: EM.pm, field: 'pm', label: 'Default PM', k: 'default', until: iso(at), at: iso(at), doneAt: iso(at), doneBy: 'auto' }, lwSent: { at: iso(at), to: 'Sam Pmtest', how: '5pm' } });
/* what the CRM page writes when a person assigns on the Leads list (PMLSA stamp: name + role) */
const stampBy = (byName, byEmail, role, at) => ({ pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: byName, assignedAt: iso(at), pmAssign: { email: EM.pm, name: 'Sam Pmtest', by: byName, byEmail, role, at: iso(at) } });
const bidLead = (id, asg) => Object.assign({ id, name: 'Demo Armory Building Reroof ' + id, title: 'Demo Armory Building Reroof ' + id, stage: 'New Lead', bidRole: 'prime', gc: 'Demo General Contractors', bidDue: '2026-12-17T10:00', priority: 10,
  receivedAt: iso(CALL - 24 * H), createdAt: iso(CALL - 24 * H) }, asg);
const webLead = (id, asg) => Object.assign({ id, name: 'Quinn Zed', title: 'Quinn Zed', stage: 'New Lead', source: 'Website', leadKind: 'Residential', websiteForm: 'Roof repair', contact: { name: 'Quinn Zed', phone: '9015557010' },
  receivedAt: iso(CALL), createdAt: iso(CALL) }, asg);
const inbox = () => (getKv('gc_lead_inbox') || []).filter(x => x && !x.stub);
const item = id => inbox().find(x => x.id === id) || {};
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const mailTo = e => MAIL.filter(x => [].concat(x.to || []).map(v => String(v).toLowerCase()).indexOf(e) >= 0);
const tasks = () => { const v = getKv('gc_office_tasks'); return Array.isArray(v) ? v : []; };
const bells = e => (getKv('gc_staff_bell') || []).filter(x => x && String(x.to).toLowerCase() === e);
const api = (tok, method, qs, body) => TX.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: qs, body: body ? JSON.stringify(body) : '' }).then(r => Object.assign(JSON.parse(r.body), { __code: r.statusCode }));
let A = null;
async function alerts(){ A = BI._lib.alertsApi(); await A.loadPeople(getKv('users')); return A; }
async function tick(){ return A.remind({ leads: getKv('leads') || [], items: inbox(), tombs: {}, users: getKv('users') }); }
async function ticks(from, to){ for (T = from; T <= to; T += 600e3) await tick(); }
const PRIV = /Zelda|Quixote|Quinn|555-70/;
const pmTexts = () => toPh(PMC).map(x => x.Body);
const FMT = /^GrayCo: (\S+) assigned you a lead: (.+?) · (\(\d{3}\) \d{3}-\d{4}|no phone number yet) · CRM: (https:\/\/crm\.grayco-cs\.com\/#leads&lead=\S+)( · (LSA|Source): https:\/\/\S+)?$/;

(async () => {
  console.log('a. THE OWNER\'S CASE: an admin-assigned LSA lead with a number + a Priority 10 bid an admin gave him, 48 h of 10-minute ticks');
  world(); T = CALL - 20 * 60e3;
  setKv('gc_lead_inbox', [lsaLead('LI-g1', { contact: { name: 'Zelda Quixote', phone: '(901) 555-7001' } })]);
  setKv('leads', [bidLead('L-bid1', stampBy('Ann Owner', EM.o1, 'admin', CALL - 20 * H))]);
  await alerts(); await tick();   /* the first run of the assignment sweep only takes note */
  T = CALL;
  let r = await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-g1', pmEmail: EM.pm });
  ok(r.ok && (item('LI-g1').pmAssign || {}).role === 'admin', 'the admin assigns the LSA lead in the CRM (recorded: by Ann, role admin)', { r, pa: item('LI-g1').pmAssign });
  const atAssign = pmTexts().slice();
  await ticks(CALL + 10 * 60e3, CALL + 48 * H + 600e3);
  const pa = pmTexts();
  ok(pa.length === 1, 'BEFORE: the PM got the assignment text + the "⏰ … not rated yet" / "⏰ BID DUE TODAY" texts → AFTER: exactly ONE text (' + pa.length + ')', pa.map(x => x.slice(0, 110)));
  ok(!pa.some(x => /not rated yet|BID DUE|reach out|rate it in Google|please text back|LAST REMINDER/i.test(x)), 'no rating / bid-due / reach-out / ladder text to the PM', pa.map(x => x.slice(0, 90)));
  ok(mailTo(EM.pm).length === 0, 'no e-mail to the PM either (bid due in 1 hour / due tomorrow / assigned to you) — ' + mailTo(EM.pm).length, mailTo(EM.pm).map(x => x.subject));
  console.log('b. the one text: the assignment text, the exact format');
  const want = 'GrayCo: Ann assigned you a lead: Zelda Quixote · (901) 555-7001 · CRM: https://crm.grayco-cs.com/#leads&lead=LEADIN-g1 · LSA: ' + LSAURL('g1');
  ok(atAssign.length === 1 && atAssign[0] === want, 'sent at the moment of the assignment: "' + want + '"', atAssign);
  ok(FMT.test(pa[0] || ''), 'the format: GrayCo: <first> assigned you a lead: <name> · <phone> · CRM: <crm link> · LSA: <link> (no "(Admin)")', pa[0]);
  const td = tasks().find(x => x.id === 'LSARATE_LI-g1');
  ok(td && (td.assignees || []).indexOf(EM.pm) >= 0, 'the CRM keeps his ⭐ "Rate it in Google LSA" To-Do', td);
  ok(bells(EM.pm).some(x => /BID DUE/i.test(x.title)), 'the bid due today is a 🔔 notice in the CRM for him', bells(EM.pm).map(x => x.title));
  ok(toPh(MMC).filter(x => /Your turn: rate/.test(x.Body)).length === 1 && toPh(MMC).filter(x => /LAST REMINDER/.test(x.Body)).length === 1, 'e. the Marketing Manager keeps his 24 h turn + the last-hour step (unchanged)', toPh(MMC).map(x => x.Body.slice(0, 60)));
  ok(!toPh(O1).length && !toPh(O2).length && !toPh(OFF).length, 'e. the owners and the office get no LSA reminder text for it (unchanged, OWNWEEK)', SMS.filter(x => !/(2003|2009)$/.test(x.To)).map(x => [x.To.slice(-4), x.Body.slice(0, 60)]));
  fs.mkdirSync('/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/pmtextonly', { recursive: true });
  try { fs.writeFileSync('/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/pmtextonly/sms_' + (PT ? 'after' : 'before') + '.json', JSON.stringify({ pm: pa, mm: toPh(MMC).map(x => x.Body), all: SMS.length }, null, 1)); } catch (e) {}
  console.log('d. re-saving the same assignment → no second text');
  SMS.length = 0; T = CALL + 49 * H;
  r = await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-g1', pmEmail: EM.pm });
  await alerts(); r = await A.notifyAssigned(Object.assign({}, item('LI-g1'), { id: 'LEADIN-g1' }), { by: EM.o1, byName: 'Ann Owner', manual: true });
  ok(pmTexts().length === 0, 'the admin saves it again (📞 Google calls, then the Leads page) → 0 new texts (' + pmTexts().length + ')', pmTexts());

  console.log('b2. the office assigns a website lead → "Olive assigned you a lead"; 48 h → still one text');
  world(); T = CALL - 20 * 60e3; setKv('leads', [webLead('L-web1', {})]); await alerts(); await tick();
  T = CALL; const wl = webLead('L-web1', stampBy('Olive Office', EM.off, 'office', CALL)); setKv('leads', [wl]);
  r = await A.notifyAssigned(wl, { by: EM.off, byName: 'Olive Office', manual: true });
  await ticks(CALL + 10 * 60e3, CALL + 48 * H + 600e3);
  const pw = pmTexts();
  ok(pw.length === 1 && pw[0] === 'GrayCo: Olive assigned you a lead: Quinn Zed · (901) 555-7010 · CRM: https://crm.grayco-cs.com/#leads&lead=L-web1', 'BEFORE: the lead text + "⏰ reach out" 24 h later → AFTER: one text, "Olive assigned you a lead: …" (no role, no LSA part) (' + pw.length + ')', pw.map(x => x.slice(0, 120)));
  ok(mailTo(EM.pm).length === 0, 'no e-mail to the PM', mailTo(EM.pm).map(x => x.subject));
  await alerts(); await A.notifyAssigned(wl, { by: EM.off, byName: 'Olive Office', manual: true });
  ok(pmTexts().length === 1, 'd. the office saves it again → no second text', pmTexts().length);

  console.log('b3. an LSA lead with no caller number assigned by an admin anyway → "no phone number yet"');
  world(); T = CALL; setKv('gc_lead_inbox', [lsaLead('LI-np')]); await alerts(); await tick();
  r = await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-np', pmEmail: EM.pm });
  await ticks(CALL + 10 * 60e3, CALL + 30 * H);
  const pn = pmTexts();
  ok(pn.length === 1 && pn[0] === 'GrayCo: Ann assigned you a lead: New caller · no phone number yet · CRM: https://crm.grayco-cs.com/#leads&lead=LEADIN-np · LSA: ' + LSAURL('np'), 'one text, "New caller · no phone number yet" (' + pn.length + ')', pn);
  ok(tasks().some(x => x.id === 'LSANOPH_LI-np' && !x.done), 'it is still the Marketing Manager\'s "📞 Find the caller\'s number" To-Do (PMLSA)', tasks().map(x => x.id));

  console.log('c. an automatic assignment → 0 texts');
  world(); T = CALL - 20 * 60e3; setKv('gc_lead_inbox', [lsaLead('LI-a1', Object.assign(autoPm(CALL), { contact: { name: 'Zelda Quixote', phone: '(901) 555-7002' } }))]);
  setKv('leads', [bidLead('L-bid2', { pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Auto · Senior Roofing PM', autoAssignedAt: iso(CALL - 20 * H) }), webLead('L-web2', { pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Auto · 5 PM default PM', autoAssignedAt: iso(CALL), assignedAt: iso(CALL) })]);
  await alerts(); await tick(); T = CALL;
  await A.notifyAssigned(Object.assign({}, item('LI-a1'), { id: 'LEADIN-a1' }), { by: 'auto' });
  await A.notifyAssigned(getKv('leads')[1], { by: 'auto' });
  await ticks(CALL + 10 * 60e3, CALL + 48 * H + 600e3);
  ok(pmTexts().length === 0, 'automation put him on an LSA lead, a bid and a website lead → 0 texts in 48 h (' + pmTexts().length + ')', pmTexts().map(x => x.slice(0, 100)));
  ok(mailTo(EM.pm).length === 0, 'and 0 e-mails', mailTo(EM.pm).map(x => x.subject));

  console.log('e. the owners\' / admins\' own alerts are unchanged');
  world(); T = Date.parse('2026-12-18T13:00:00Z');
  setKv(SA.KEY, { at: iso(T - 864e5), people: Object.fromEntries([[EM.o1, { phone: O1, name: 'Ann Owner', on: true, v: 2, set: ['t:on'] }]]) });
  r = await SA.bidDueText('today', { id: 'B-own', key: 'B-own', title: 'Demo Armory Building Reroof B-own', bidRole: 'prime', bidDue: '2026-12-18T10:00', prio: 10, assignee: 'Ann Owner', assigneeEmail: EM.o1, asg: { pm: 'Ann Owner', pmEmail: EM.o1, assignedBy: 'Auto · Owner' } });
  ok(toPh(O1).filter(x => /BID DUE TODAY: Demo Armory/.test(x.Body)).length === 1, 'an owner on a Priority 10 bid due today → their "⏰ BID DUE TODAY" text', { r, sms: SMS.map(x => [x.To.slice(-4), x.Body.slice(0, 60)]) });
  world(); T = CALL; setKv('gc_lead_inbox', [lsaLead('LI-o1', { contact: { name: 'Zelda Quixote', phone: '(901) 555-7003' } })]);
  r = await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-o1', pmEmail: EM.o2 });
  const ob = toPh(O2).map(x => x.Body);
  ok(ob.length === 1 && /^GrayCo: Google LSA lead \S{4} for you from Ann: Zelda Quixote/.test(ob[0]), 'an admin gives a lead to the other owner → the owner\'s own full lead text (unchanged)', ob);

  console.log('g. the only automatic assignments, by role (A mitigation / B insurance 2 h / C Lead Estimator 48 h / D empty role / E nobody else)');
  {
    const RR = BI._lib.roleRules || (async () => ({ base: 'no role rules' }));
    const LQ = require(path.join(SRC, '_lib/leadqueue.js'));
    const R = { mit: 'mia.mitig@grayco-cs.com', ins: 'ivy.ins@grayco-cs.com', est: 'eli.est@grayco-cs.com' };
    const MITC = '9015552011', INSC = '9015552012', ESTC = '9015552013';
    const ROLEU = [{ id: 'u-mit', name: 'Mia Mitig', email: R.mit, role: 'Mitigation Manager', title: 'Mitigation Manager', cell: MITC, active: true },
      { id: 'u-ins', name: 'Ivy Insure', email: R.ins, role: 'Project Manager', title: 'Senior Insurance PM', profile: 'insurance', cell: INSC, active: true },
      { id: 'u-est', name: 'Eli Estim', email: R.est, role: 'Estimator', cell: ESTC, active: true }];
    const FOREC = '9015552014', FOREU = { id: 'u-fore', name: 'Finn Foreman', email: 'finn.fore@grayco-cs.com', role: 'Superintendent', title: 'Foreman', cell: FOREC, active: true };
    const roles = (o) => { o = o || {}; const u = USERS.concat(ROLEU.filter(x => o[x.id.slice(2)] !== false)).concat(o.fore ? [FOREU] : []); setKv('users', u);
      XSTAFF = {}; u.filter(x => ROLEU.indexOf(x) >= 0 || x === FOREU).forEach(x => { XSTAFF[x.email] = { role: x.role === 'Estimator' ? 'Estimator' : 'staff', name: x.name, active: true, profile: x.profile || '' }; });
      setKv('gc_team_settings', o.ins === false ? {} : { leadRoles: { insurancePm: { email: R.ins, name: 'Ivy Insure' } } });
      setKv(SA.KEY, { at: iso(T - 864e5), people: Object.fromEntries(u.map(x => [x.email, { phone: x.cell, name: x.name, on: true, v: 2, set: ['t:on'] }])) }); };
    const B0 = Date.parse('2026-12-21T15:00:00Z');   /* Mon 9 AM Central */
    const web = (id, o) => Object.assign({ id, title: 'Website request', source: 'Website', origin: 'website', websiteLead: true, status: 'imported', type: 'Residential', contact: { name: 'Yara Testcase', phone: '(901) 555-7020' }, createdAt: iso(B0), receivedAt: iso(B0) }, o || {});
    const go = async at => { T = at; return RR(getKv('leads') || []); };
    const head = (ph, re) => toPh(ph).filter(x => re.test(x.Body));

    /* A. mitigation */
    world(); roles(); T = B0;
    setKv('gc_lead_inbox', [web('LI-m1', { title: 'Burst pipe — water everywhere', type: 'Water damage', jobType: 'water', emergency: true, websiteForm: 'Emergency water damage', message: 'EMERGENCY burst pipe, water everywhere in the kitchen' })]);
    let g = await go(B0 + 5 * 60e3);
    const mi = item('LI-m1'), mt = toPh(MITC).map(x => x.Body);
    ok(mi.pmEmail === R.mit && (mi.roleRule || {}).rule === 'mit' && /Mitigation rule/.test(mi.assignedBy || ''), 'A. a mitigation lead → the Mitigation Manager role at once (logged on the lead)', { g, pm: mi.pmEmail, by: mi.assignedBy, rr: mi.roleRule });
    ok(mt.length === 1 && mt[0] === 'GrayCo: 🚨 Mitigation lead — it\'s yours: Yara Testcase · (901) 555-7020 · CRM: https://crm.grayco-cs.com/#leads&lead=LEADIN-m1', 'A. ONE text: "GrayCo: 🚨 Mitigation lead — it\'s yours: <name> · <phone> · CRM: <link>"', mt);
    await go(B0 + 30 * 60e3);
    ok(toPh(MITC).length === 1, 'A. the next run → no second text', toPh(MITC).map(x => x.Body));
    world(); roles({ mit: false }); setKv('gc_lead_inbox', [web('LI-m2', { title: 'Basement flooded', type: 'Water damage', jobType: 'water', emergency: true })]);
    await go(B0 + 5 * 60e3);
    ok(!item('LI-m2').pm && !SMS.length, 'D. no Mitigation Manager → nobody (it stays in 🙋 Unclaimed)', { pm: item('LI-m2').pm, sms: SMS.length });

    /* B. insurance claim / TPA at 2 h */
    world(); roles();
    setKv('gc_lead_inbox', [web('LI-i1', { title: 'Roof replacement — insurance claim (adjuster visit next week)' /* not an emergency: emergency.js counts hail / wind damage words as one */, type: 'Insurance', leadKind: 'Insurance', isInsurance: true, claimNumber: 'CLM-DEMO-1' }),
      web('LI-i2', { title: 'Siding replacement — TPA assignment', type: 'Insurance', isInsurance: true, contact: { name: 'Xena Demo', phone: '(901) 555-7021' } })]);
    await go(B0 + 30 * 60e3);
    /* an admin assigns LI-i2 at 30 min (the CRM's stamp) */
    { const l = getKv('gc_lead_inbox'); const x = l.find(y => y.id === 'LI-i2'); Object.assign(x, { pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Ann Owner', assignedAt: iso(B0 + 30 * 60e3), pmAssign: { email: EM.pm, name: 'Sam Pmtest', by: 'Ann Owner', byEmail: EM.o1, role: 'admin', at: iso(B0 + 30 * 60e3) } }); setKv('gc_lead_inbox', l); }
    await go(B0 + 2 * H - 60e3);
    ok(!item('LI-i1').pm && !toPh(INSC).length, 'B. an insurance claim lead at 1 h 59 → nobody yet', { pm: item('LI-i1').pm, sms: toPh(INSC).length });
    g = await go(B0 + 2 * H + 60e3);
    const it1 = toPh(INSC).map(x => x.Body);
    ok(item('LI-i1').pmEmail === R.ins && (item('LI-i1').roleRule || {}).rule === 'ins', 'B. at 2 h with nobody assigned → the Lead Insurance PM role', { g, pm: item('LI-i1').pmEmail });
    ok(it1.length === 1 && /^GrayCo: Insurance lead not assigned in 2 h — it's yours: Yara Testcase · \(901\) 555-7020 · CRM: https:\/\/crm\.grayco-cs\.com\/#leads&lead=LEADIN-i1$/.test(it1[0]), 'B. ONE text: "GrayCo: Insurance lead not assigned in 2 h — it\'s yours: …"', it1);
    ok(item('LI-i2').pmEmail === EM.pm && !(item('LI-i2').roleRule || {}).rule, 'B. the TPA lead an admin assigned at 30 min → no rule (stays the admin\'s choice)', item('LI-i2').pmEmail);
    /* the Lead Insurance PM gives it to another PM (the CRM's save, reported with manual) */
    SMS.length = 0; await alerts();
    const hand = Object.assign({}, item('LI-i1'), { id: 'LEADIN-i1', inboxId: 'LI-i1', pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Ivy Insure', assignedAt: iso(T) });
    await A.notifyAssigned(hand, { by: R.ins, byName: 'Ivy Insure', manual: true });
    const hp = pmTexts();
    ok(hp.length === 1 && /^GrayCo: Ivy assigned you a lead: Yara Testcase · \(901\) 555-7020 · CRM: /.test(hp[0]), 'B. the Lead Insurance PM hands it to a PM → the normal "GrayCo: Ivy assigned you a lead: …" text', hp);
    const other = Object.assign({}, item('LI-i2'), { id: 'LEADIN-i2', inboxId: 'LI-i2', pm: 'Eli Estim', pmEmail: R.est, assignedBy: 'Ivy Insure' });
    await A.notifyAssigned(other, { by: R.ins, byName: 'Ivy Insure', manual: true });
    ok(!toPh(ESTC).length, 'B. …but only for a lead the 2-hour rule gave HIM (another lead: no text)', toPh(ESTC).map(x => x.Body));
    world(); roles({ ins: false }); setKv('gc_lead_inbox', [web('LI-i3', { title: 'Roof claim — adjuster visit', type: 'Insurance', isInsurance: true })]);
    await go(B0 + 3 * H);
    ok(!item('LI-i3').pm && !SMS.length, 'D. no Lead Insurance PM → nobody', { pm: item('LI-i3').pm, n: SMS.length });

    /* C. 48 h → the Lead Estimator — COMMERCIAL leads only (owner 12/19: "Just commercial [for] 48 hours. Residential jobs go to unassigned
       where anyone can get it"); LI-r9 is residential and stays with nobody */
    world(); roles();
    setKv('gc_lead_inbox', [web('LI-c1', { title: 'Office build-out', type: 'Commercial' }), web('LI-r9', { title: 'Kitchen remodel', contact: { name: 'Rory Demo', phone: '(901) 555-7029' } }), web('LI-c2', { title: 'Bathroom remodel', contact: { name: 'Wanda Demo', phone: '(901) 555-7022' } }),
      lsaLead('LI-c3', { createdAt: iso(B0), receivedAt: iso(B0), leadExtra: { leadSource: 'Google LSA', lsaCheck: 'good', receivedAt: iso(B0), lsaJob: 'Roofing' } })]);
    { const l = getKv('gc_lead_inbox'); const x = l.find(y => y.id === 'LI-c2'); Object.assign(x, { pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Ann Owner', assignedAt: iso(B0 + 10 * H), pmAssign: { email: EM.pm, name: 'Sam Pmtest', by: 'Ann Owner', byEmail: EM.o1, role: 'admin', at: iso(B0 + 10 * H) } }); setKv('gc_lead_inbox', l); }
    await go(B0 + 47 * H);
    ok(!item('LI-c1').estimator && !toPh(ESTC).length, 'C. 47 h → nobody', { e: item('LI-c1').estimator });
    g = await go(B0 + 48 * H + 60e3);
    const ct = toPh(ESTC).map(x => x.Body);
    ok(item('LI-c1').estimatorEmail === R.est && /48-hour rule/.test(item('LI-c1').assignedBy || ''), 'C. 48 h with nobody assigned → the Lead Estimator role ("assigned by: 48-hour rule (nobody assigned it)")', { g, e: item('LI-c1').estimatorEmail, by: item('LI-c1').assignedBy });
    ok(ct.length === 1 && /^GrayCo: Nobody assigned this lead in 48 h — it's yours: Yara Testcase · \(901\) 555-7020 · CRM: https:\/\/crm\.grayco-cs\.com\/#leads&lead=LEADIN-c1$/.test(ct[0]), 'C. ONE text: "GrayCo: Nobody assigned this lead in 48 h — it\'s yours: …"', ct);
    ok(!item('LI-r9').estimator && !item('LI-r9').pm && !ct.some(x => /Rory Demo/.test(x)), 'C. a RESIDENTIAL lead 48 h unassigned → never the Lead Estimator, no text (it opens in 🙋 Unclaimed)', { e: item('LI-r9').estimator, ct });
    ok(item('LI-c2').pmEmail === EM.pm && !item('LI-c2').estimator, 'C. an admin assigned someone at 10 h → no 48-hour action', { pm: item('LI-c2').pmEmail, e: item('LI-c2').estimator });
    ok(!item('LI-c3').estimator && !item('LI-c3').pm, 'C. a Google LSA lead with no phone number → never', item('LI-c3').estimator);
    await go(B0 + 60 * H);
    ok(toPh(ESTC).length === 1, 'C. once per lead', toPh(ESTC).length);

    /* D at 48 h: an empty Lead Estimator role → the lead opens in 🙋 Unclaimed to everyone */
    world(); roles({ est: false }); setKv('gc_lead_inbox', [web('LI-u1', { title: 'Deck repair' })]);
    const deps = () => Object.assign(BI._lib.lqDeps(getKv('leads') || []), { now: () => T });
    const seen = async (em) => (await LQ.view(deps(), em)).items.filter(x => x.id === 'LI-u1');
    await go(B0 + 47 * H); await LQ.sweep(deps());
    const pm47 = await seen(EM.pm), ad47 = await seen(EM.o1);
    ok(!pm47.length, 'D. empty Lead Estimator role, 47 h → a PM does not see it in 🙋 Unclaimed', pm47);
    ok(ad47.length === 1, 'D. …an admin does (before 48 h unassigned leads are the admins\' / office\'s)', ad47);
    const tk0 = await LQ.take(deps(), 'LI-u1', EM.pm);
    ok(!tk0.ok, 'D. …and the PM cannot take it yet', tk0);
    SMS.length = 0; T = B0 + 48 * H + 60e3; await go(T); await LQ.sweep(deps());
    const pm48 = await seen(EM.pm);
    ok(!item('LI-u1').estimator && !item('LI-u1').pm && pm48.length === 1, 'D. 48 h → nobody assigned; it opens to every PM / APM / estimator in 🙋 Unclaimed', { pm48, it: item('LI-u1').lq });
    ok(bells(EM.pm).some(x => /New unclaimed lead open to everyone/.test(x.title)), 'D. a 🔔 "🙋 New unclaimed lead open to everyone" (in the CRM only)', bells(EM.pm).map(x => x.title));
    const tk = await LQ.take(deps(), 'LI-u1', EM.pm);
    ok(tk.ok && item('LI-u1').pmEmail === EM.pm && (item('LI-u1').pmAssign || {}).role === 'self', 'D. the PM takes it → his ("took it himself", logged)', { tk, pa: item('LI-u1').pmAssign });
    await alerts(); await A.notifyAssigned(Object.assign({}, item('LI-u1'), { id: 'LEADIN-u1', inboxId: 'LI-u1' }), { by: EM.pm, byName: 'Sam Pmtest', manual: true });
    ok(SMS.length === 0, 'D. 0 texts about the opening or the claim (' + SMS.length + ')', SMS.map(x => [x.To.slice(-4), x.Body.slice(0, 60)]));
    world(); roles({ est: false }); setKv('gc_lead_inbox', [web('LI-u2', { title: 'Gutter repair' })]); T = B0 + 3 * H;
    const gv = await LQ.give(deps(), 'LI-u2', EM.o1, { name: 'Sam Pmtest', email: EM.pm });
    ok(gv.ok && item('LI-u2').pmEmail === EM.pm && (item('LI-u2').pmAssign || {}).role === 'admin', 'an admin can still assign at any time (3 h)', { gv, pa: item('LI-u2').pmAssign });

    /* E. roofing / trade routing → nobody */
    world(); roles({ est: false }); setKv('gc_team_settings', { leadRoles: { roofingMgr: { email: EM.pm, name: 'Sam Pmtest' }, insurancePm: { email: R.ins, name: 'Ivy Insure' } } });
    setKv('gc_lead_inbox', [web('LI-r1', { title: 'Roof repair — shingles missing', type: 'Roofing', leadKind: 'Residential', websiteForm: 'Roof repair', isInsurance: false })]);
    T = B0; await BI._lib.routeLead('LI-r1'); await go(B0 + 3 * H); await go(B0 + 30 * H);
    ok(!item('LI-r1').pm && !item('LI-r1').estimator && !/Auto · /.test(item('LI-r1').assignedBy || '') && !SMS.length, 'E. a roofing lead (the Senior Roofing PM role set) → nobody by itself, no "Auto · Senior Roofing PM", 0 texts', { it: item('LI-r1'), sms: SMS.length });

    console.log('h. the emergency chain of command (vetted emergencies only)');
    let EL = null; try { EL = require(path.join(SRC, '_lib/emergladder.js')); } catch (e) { EL = null; }
    ok(!!EL, 'h. netlify/functions/_lib/emergladder.js exists');
    let EV = null; try { EV = require(path.join(SRC, 'emerg-voice.js')); } catch (e) { EV = null; }
    ok(!!EV, 'h. netlify/functions/emerg-voice.js (the TwiML webhook) exists');
    if (EL && EV) {
    const CHAIN = EL.EMERG_CHAINS;   /* the tests read the same config */
    ok(JSON.stringify(CHAIN) === JSON.stringify(['mit', 'ins', 'foreman', 'admin']) && EL.EMERG_FINAL.after === 'admin' && EL.EMERG_FINAL.calls === 1, 'h. ONE chain of command (EMERG_CHAINS): Mitigation Manager → Lead Insurance PM → Foreman → Admin, then the final round (one call each)', { CHAIN, F: EL.EMERG_FINAL });
    const EFMT = (kind) => new RegExp('^GrayCo EMERGENCY: Yara Testcase · ' + kind + ' · Reply anything for the number, or open: https://crm\\.grayco-cs\\.com/\\S+$');
    const NOPH = t => !/555|\(901\)|\d{3}\D?\d{3}\D?\d{4}/.test(String(t).replace(/https:\/\/\S+/g, ''));
    const n = ph => toPh(ph).length;
    const em = ph => toPh(ph).filter(x => /^GrayCo EMERGENCY/.test(x.Body)).length;
    const callsTo = ph => CALLS.filter(x => String(x.To).replace(/\D/g, '').endsWith(ph));
    const ER = () => SMS.filter(x => /GrayCo EMERGENCY/.test(x.Body));
    const CENT = (d, hm) => Date.parse(d + 'T' + hm + ':00-06:00');   /* a Central (CST) clock time */
    const FOREC = '9015552014', CREWC = '9015552015';
    const FOREU = { id: 'u-fore', name: 'Finn Foreman', email: 'finn.fore@grayco-cs.com', role: 'Superintendent', title: 'Foreman', cell: FOREC, active: true };
    const CREWU = { id: 'u-crew', name: 'Cal Crew', email: 'cal.crew@grayco-cs.com', role: 'Crew Lead', title: 'Crew Lead', cell: CREWC, active: true };
    const TPAS = [{ name: 'Alacrity', domains: ['alacrity-demo.test'], portals: [] }];
    /* the world for this section: the role holders (+ Foreman, + an on-call crew member), the approved TPA list, the settings */
    const eworld = (o) => { o = o || {}; world(); roles(o); const u = getKv('users').concat(o.fore === false ? [] : [FOREU]).concat(o.crew === false ? [] : [CREWU]); setKv('users', u);
      u.filter(x => x === FOREU || x === CREWU).forEach(x => { XSTAFF[x.email] = { role: 'staff', name: x.name, active: true }; });
      const st = getKv(SA.KEY); u.forEach(x => { st.people[x.email] = { phone: x.cell, name: x.name, on: true, v: 2, set: ['t:on'] }; }); setKv(SA.KEY, st);
      setKv('gc_emerg_cfg', { tpas: TPAS, lsaScreen: o.lsa === true });
      setKv('gc_emerg_oncall', o.oncall === false ? {} : { people: { [CREWU.email]: { on: true, by: EM.o1, at: iso(B0) } } }); };
    const tpa = (id, at, o) => web(id, Object.assign({ title: 'Water loss — claim', source: 'Claims e-mail (claims@)', origin: 'claims', websiteLead: false, fromEmail: 'Dispatch <dispatch@alacrity-demo.test>', tpa: 'Alacrity',
      tpaFields: { priority: 'Emergency' }, damageType: 'Water', isInsurance: true, type: 'Insurance', leadKind: 'Insurance', message: 'Assignment: water loss at the insured property', createdAt: iso(at), receivedAt: iso(at) }, o || {}));
    const crypto = require('crypto');
    const tsig = (url, p) => crypto.createHmac('sha1', 'tok-pmtextonly').update(Buffer.from(url + Object.keys(p).sort().map(k => k + p[k]).join(''), 'utf8')).digest('base64');
    const hook = async (url, p, bad) => { if (!url) return { statusCode: 0, body: '' }; const u = new URL(url); const qs = Object.fromEntries(u.searchParams); const body = new URLSearchParams(p).toString();
      return EV.handler({ httpMethod: 'POST', rawUrl: url, headers: { 'x-twilio-signature': bad ? 'AAAA' + tsig(url, p).slice(4) : tsig(url, p), 'content-type': 'application/x-www-form-urlencoded' }, queryStringParameters: qs, body, isBase64Encoded: false }); };
    const lastCall = ph => callsTo(ph).slice(-1)[0] || {};
    const noAnswer = async ph => { const c = lastCall(ph); if (!c.StatusCallback) return null; return hook(c.StatusCallback, { CallSid: 'CA' + CALLS.length, CallStatus: 'no-answer' }); };
    const actionOf = tw => ((/action="([^"]+)"/.exec(String(tw && tw.body)) || [])[1] || '').replace(/&amp;/g, '&');
    const press = async (ph, digit) => { const c = lastCall(ph); const tw = await hook(c.Url, { CallSid: 'CAx', AnsweredBy: 'human' }); const k = await hook(actionOf(tw), { CallSid: 'CAx', Digits: digit }); return { tw, k }; };
    const LED = id => (getKv(EL.KEY) || {})[id] || {};
    const linkOf = ph => (((toPh(ph).filter(x => /^GrayCo EMERGENCY/.test(x.Body))[0] || {}).Body || '').match(/open: (https:\/\/\S+)$/) || [])[1] || '';
    const tokOf = ph => decodeURIComponent((/[?&]emopen=([^&\s]+)/.exec(linkOf(ph)) || [])[1] || '');
    const page = (tok) => BI.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { emopen: tok }, body: '' });
    const act = (tok, op) => BI.handler({ httpMethod: 'POST', headers: { 'content-type': 'application/json' }, queryStringParameters: { emopen: tok }, body: JSON.stringify({ op }) }).then(r => { let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return Object.assign({ __code: r.statusCode }, j); });
    Object.assign(USERS_BY_TOKEN, { 'tok-mit': R.mit, 'tok-ins': R.ins });
    const api = (tok, method, body, q) => BI.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, queryStringParameters: Object.assign({ emerg: '1' }, q || {}), body: body ? JSON.stringify(body) : '' }).then(r => { let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return Object.assign({ __code: r.statusCode }, j); });
    const run30 = async (t0) => { for (let m = 1; m <= 31; m += 2) await go(t0 + m * 60e3); };

    /* 1. THE GATE — each of these: 0 emergency texts, 0 calls */
    ok(EL.canStartEmergency(tpa('x', B0), { tpas: TPAS }) && !EL.canStartEmergency(tpa('x', B0), { tpas: [] }), 'h1. the gate: an approved TPA (exact domain) with its emergency field → yes; no approved TPAs on the list → no');
    ok(!EL.canStartEmergency(tpa('x', B0, { fromEmail: 'dispatch@alacrity-demo.test.co' }), { tpas: TPAS }) && !EL.canStartEmergency(tpa('x', B0, { fromEmail: 'alacrity.dispatch@gmail.com' }), { tpas: TPAS })
      && !EL.canStartEmergency(tpa('x', B0, { fromEmail: 'dispatch@alacrlty-demo.test' }), { tpas: TPAS }) && !EL.canStartEmergency(tpa('x', B0, { replyTo: 'claims@other-demo.test' }), { tpas: TPAS })
      && !EL.canStartEmergency(tpa('x', B0, { mailAuth: { dmarc: 'fail' } }), { tpas: TPAS }), 'h1. the gate: a look-alike / free-mail / misspelled domain, a different Reply-To, a failed DMARC → no');
    ok(!EL.canStartEmergency(tpa('x', B0, { tpaFields: {}, message: 'EMERGENCY — water everywhere, urgent!!', title: 'EMERGENCY water loss', urgency: 'Emergency', emergency: true }), { tpas: TPAS }), 'h1. the gate: an approved TPA with "emergency" only in the words (no structured field) → no');
    const quiet = async (label, lead, o) => { eworld(o); setKv('gc_lead_inbox', [lead]); await run30(B0); await run30(CENT('2026-12-21', '23:00'));
      ok(!ER().length && !CALLS.length, label + ' → 0 emergency texts, 0 calls', { sms: ER().map(x => x.Body.slice(0, 50)), calls: CALLS.length }); };
    const lsaLead = (id, at, said, o) => web(id, Object.assign({ title: 'Google LSA call', source: 'Google LSA', origin: 'lsa', websiteLead: false, emergency: true, urgency: 'Emergency', message: said, createdAt: iso(at), receivedAt: iso(at),
      leadExtra: { leadSource: 'Google LSA', lsaCallAt: iso(at), callTranscript: { text: said, at: iso(at) } } }, o || {}));
    await quiet('h1. an LSA lead saying "EMERGENCY water everywhere"', lsaLead('LI-g1', B0, 'EMERGENCY water everywhere'));
    await quiet('h1. an e-mail from a look-alike TPA domain', tpa('LI-g2', B0, { fromEmail: 'dispatch@alacrity-demo-claims.test' }));
    await quiet('h1. an approved TPA e-mail with "emergency" only in the body text', tpa('LI-g3', B0, { tpaFields: {}, message: 'EMERGENCY! Active water, please send someone now' }));
    await quiet('h1. a customer texting "emergency"', web('LI-g4', { title: 'Text from a customer', source: 'Text message', origin: 'sms', websiteLead: false, textLead: true, emergency: true, message: 'emergency!! water coming through the ceiling' }));
    await quiet('h1. a website form saying "EMERGENCY burst pipe"', web('LI-g5', { title: 'EMERGENCY burst pipe', emergency: true, urgency: 'Emergency', message: 'EMERGENCY burst pipe flooding', isInsurance: true, type: 'Insurance' }));
    eworld(); setKv('gc_lead_inbox', [web('LI-g6', { title: 'Burst pipe', emergency: true, message: 'water everywhere' })]);
    const vPm = await api('tok-pm', 'POST', { op: 'verify', id: 'LI-g6', note: 'active water, spoke to homeowner' });
    const vNo = await api('tok-off', 'POST', { op: 'verify', id: 'LI-g6', note: '' });
    await run30(B0);
    ok(vPm.__code === 403 && vNo.__code === 400 && !getKv('gc_lead_inbox')[0].emergVerified && !ER().length && !CALLS.length, 'h1. a verify by a PM role → 403; a verify with no note → 400; 0 texts, 0 calls', { vPm, vNo });
    const badge = await api('tok-off', 'GET', null, { id: 'LI-g6' });
    ok(badge.__code === 200 && badge.possible === true && badge.vetted && badge.vetted.ok === false, 'h1. the lead shows "⚠ Possible emergency — verify" (possible, not vetted)', badge);
    /* the positive: an approved TPA with the emergency field → the chain starts */
    eworld(); setKv('gc_lead_inbox', [tpa('LI-p1', B0)]); await go(B0 + 60e3);
    ok(em(MITC) === 1 && EFMT('water').test(toPh(MITC)[0].Body) && NOPH(toPh(MITC)[0].Body) && LED('LI-p1').vetted === 'tpa', 'h1. an approved TPA with its emergency field set → the chain starts (the Mitigation Manager texted, no phone in it)', { sms: ER().map(x => x.Body), led: LED('LI-p1').vetted });

    /* 2. EACH PERSON: text t0, 2 min, call #1, call #2 at once, then the next step at once */
    eworld(); setKv('gc_lead_inbox', [tpa('LI-t1', B0)]);
    await go(B0 + 60e3);
    ok(em(MITC) === 1 && em(OFF) === 1 && !CALLS.length, 'h2. t0 (day): the Mitigation Manager texted + the office FYI; no call yet', { sms: ER().map(x => x.To.slice(-4)), calls: CALLS.length });
    await go(B0 + 2 * 60e3);
    ok(!CALLS.length, 'h2. t+1 min: still waiting for a reply', CALLS.length);
    await go(B0 + 3 * 60e3);
    ok(callsTo(MITC).length === 1 && !em(INSC), 'h2. t+2 min, no reply → voice call #1', CALLS.map(x => x.To.slice(-4)));
    const c1 = lastCall(MITC);
    ok(/emerg-voice\?op=call/.test(c1.Url || '') && /op=status/.test(c1.StatusCallback || '') && /^Enable/.test(c1.MachineDetection || ''), 'h2. the call: our TwiML webhook, a status callback, voicemail detection', c1);
    await noAnswer(MITC);
    ok(callsTo(MITC).length === 2 && !em(INSC), 'h2. call #1 not answered → call #2 at once', CALLS.map(x => x.To.slice(-4)));
    await noAnswer(MITC);
    ok(em(INSC) === 1 && callsTo(MITC).length === 2, 'h2. call #2 not answered → the next step at once: the Lead Insurance PM texted', ER().map(x => x.To.slice(-4)));
    await go(B0 + 5 * 60e3); await noAnswer(INSC); await noAnswer(INSC);
    ok(callsTo(INSC).length === 2 && em(FOREC) === 1, 'h2. the Lead Insurance PM: 2 min, 2 calls → the Foreman', { calls: CALLS.map(x => x.To.slice(-4)), sms: ER().map(x => x.To.slice(-4)) });
    await go(B0 + 7 * 60e3); await noAnswer(FOREC); await noAnswer(FOREC);
    ok(callsTo(FOREC).length === 2 && em(O1) === 1 && em(O2) === 1, 'h2. the Foreman: 2 min, 2 calls → Admin (Owner 1 + Owner 2 together)', ER().map(x => x.To.slice(-4)));
    await go(B0 + 9 * 60e3);
    ok(callsTo(O1).length === 1 && callsTo(O2).length === 1, 'h2. Admin: 2 min → call #1 each', CALLS.map(x => x.To.slice(-4)));
    await noAnswer(O1); await noAnswer(O2); await noAnswer(O1); await noAnswer(O2);
    const fin = ER().filter(x => /NOBODY has answered yet/.test(x.Body));
    ok(callsTo(O1).length === 2 && fin.length === 4 && [MITC, INSC, FOREC, CREWC].every(p => toPh(p).some(x => /^GrayCo EMERGENCY — NOBODY has answered yet: Yara Testcase · water · Reply anything for the number, or open: https:/.test(x.Body))),
      'h2. Admin unanswered → the FINAL ROUND at once: everyone in 1–3 + the on-call crew, "NOBODY has answered yet"', fin.map(x => [x.To.slice(-4), x.Body.slice(0, 60)]));
    ok(callsTo(MITC).length === 3 && callsTo(INSC).length === 3 && callsTo(FOREC).length === 3 && callsTo(CREWC).length === 1 && !callsTo(OFF).length, 'h2. …and ONE call each at once (no wait); never the office', CALLS.map(x => x.To.slice(-4)));
    await go(B0 + 20 * 60e3); await go(B0 + 40 * 60e3);
    ok(callsTo(CREWC).length === 1 && callsTo(MITC).length === 3 && callsTo(O1).length === 2, 'h2. it never escalates further', CALLS.length);
    ok((item('LI-t1').notes || []).some(x => /🚨 Emergency water ladder \(TPA\)/.test(x) && /called \(auto\) #2/.test(x) && /Final round \(nobody answered\)/.test(x)), 'h2. the lead\'s timeline: texted → called (auto) #1 / #2 → the final round', item('LI-t1').notes);
    /* coordinator 12/19 (screenshot review): the timeline shows FULL names (two people can share a first name) … */
    { const ln = (item('LI-t1').notes || []).filter(x => /🚨 Emergency water ladder/.test(x)).slice(-1)[0] || '', g = await api('tok-off', 'GET', null, { id: 'LI-t1' }), tl = String(((g || {}).chain || {}).timeline || '');
      ok(/Mia Mitig texted /.test(ln) && /Ivy Insure texted /.test(ln) && /Finn Foreman texted /.test(ln) && /Mia Mitig texted /.test(tl) && /Ivy Insure texted /.test(tl), 'h2. the timeline (lead note + the lead page) shows full names — "Mia Mitig texted …", never just "Mia"', { ln: ln.slice(0, 160), tl: tl.slice(0, 160) }); }
    /* … and each person's steps in time order (oldest first; same minute → texted, seen, called, pressed, acknowledged) */
    { const at = m => iso(CENT('2026-12-21', '07:' + String(m).padStart(2, '0'))), full = e => e === R.mit ? 'Mia Mitig' : e === R.ins ? 'Ivy Insure' : '';
      const rec = { water: true, kind: 'water', vetted: 'verified', texted: { [R.mit]: { at: at(38) }, [R.ins]: { at: at(44) } }, seen: { [R.mit]: at(39) }, acked: { [R.mit]: { at: at(42), via: 'call, pressed 1' } },
        steps: { mit: { at: at(38), ppl: { [R.mit]: { textAt: at(38), c1: { state: 'done', at: at(40), result: 'no-answer' }, c2: { state: 'done', at: at(42), answeredAt: at(42), key: '1' } } } }, ins: { at: at(44), ppl: { [R.ins]: { textAt: at(44) } } } } };
      const tl = EL.timeline(rec, full), mia = tl.split(' | ')[0], pos = ['texted 7:38', 'seen 7:39', 'called (auto) #1 7:40', 'called (auto) #2 7:42', 'pressed 1', 'acknowledged 7:42'].map(k => mia.indexOf(k));
      ok(pos.every((x, i) => x >= 0 && (i === 0 || x > pos[i - 1])) && /^🚨 Emergency water ladder \(verified\): Mia Mitig texted 7:38/.test(tl) && / \| Ivy Insure texted 7:44/.test(tl), 'h2. each person\'s steps are in time order: texted 7:38 · seen 7:39 · called #1 7:40 · called #2 7:42 · pressed 1 · acknowledged 7:42', { mia, pos }); }

    /* 3. a text back at 1 min → stopped before any call */
    eworld(); setKv('gc_lead_inbox', [tpa('LI-t2', B0)]); await go(B0 + 60e3); T = B0 + 2 * 60e3;
    await SA.staffInbound(MITC, 'ok', 'SMem-t2');
    await go(B0 + 3 * 60e3); await go(B0 + 10 * 60e3); await go(B0 + 30 * 60e3);
    ok(!CALLS.length && !em(INSC) && !em(O1) && toPh(MITC).some(x => /Yara Testcase: \(901\) 555-7020 · CRM: https:/.test(x.Body)), 'h3. a reply at 1 min → acknowledged, his number answer; no call, nobody else', { calls: CALLS.length, sms: SMS.map(x => [x.To.slice(-4), x.Body.slice(0, 40)]) });

    /* 4. the Lead Insurance PM answers → stop: no Foreman, no Admin, no final round */
    eworld(); setKv('gc_lead_inbox', [tpa('LI-t3', B0)]); await go(B0 + 60e3); await go(B0 + 3 * 60e3); await noAnswer(MITC); await noAnswer(MITC);
    T = B0 + 4 * 60e3; await SA.staffInbound(INSC, 'on it', 'SMem-t3');
    await go(B0 + 10 * 60e3); await go(B0 + 30 * 60e3);
    ok(!em(FOREC) && !em(O1) && !ER().some(x => /NOBODY|is handling/.test(x.Body)), 'h4. the Lead Insurance PM acknowledges → stop: no Foreman, no Admin, no final round', ER().map(x => x.To.slice(-4)));
    /* the Foreman answers → no Admin */
    eworld(); setKv('gc_lead_inbox', [tpa('LI-t4', B0)]); await go(B0 + 60e3); await go(B0 + 3 * 60e3); await noAnswer(MITC); await noAnswer(MITC); await go(B0 + 5 * 60e3); await noAnswer(INSC); await noAnswer(INSC);
    T = B0 + 6 * 60e3; await SA.staffInbound(FOREC, 'got it', 'SMem-t4');
    await go(B0 + 10 * 60e3); await go(B0 + 30 * 60e3);
    ok(em(FOREC) === 1 && !em(O1) && !em(O2) && !ER().some(x => /NOBODY|is handling/.test(x.Body)), 'h4. the Foreman acknowledges → stop (he handles it with his crew): no Admin, no final round', ER().map(x => x.To.slice(-4)));

    /* 5. NIGHT: the same chain, no office FYI; Admin acknowledges → the final round "admin <first> is handling it" */
    const N0 = CENT('2026-12-21', '23:00');
    eworld(); setKv('gc_lead_inbox', [tpa('LI-n1', N0)]); await go(N0 + 60e3);
    ok(em(MITC) === 1 && !em(OFF), 'h5. 11 PM: the Mitigation Manager texted; no office FYI at night', ER().map(x => x.To.slice(-4)));
    await go(N0 + 3 * 60e3); await noAnswer(MITC); await noAnswer(MITC); await go(N0 + 5 * 60e3); await noAnswer(INSC); await noAnswer(INSC); await go(N0 + 7 * 60e3); await noAnswer(FOREC); await noAnswer(FOREC);
    ok(em(O1) === 1 && callsTo(MITC).length === 2 && callsTo(INSC).length === 2 && callsTo(FOREC).length === 2, 'h5. night water, no answers: Mitigation Manager ×(text + 2 calls) → Lead Insurance PM ×(text + 2 calls) → Foreman ×(text + 2 calls) → Admin', CALLS.map(x => x.To.slice(-4)));
    T = N0 + 8 * 60e3; await SA.staffInbound(O1, 'ok', 'SMem-n1');
    const hand = ER().filter(x => /is handling/.test(x.Body));
    ok(hand.length === 4 && [MITC, INSC, FOREC, CREWC].every(p => toPh(p).some(x => /^GrayCo EMERGENCY — admin Ann is handling Yara Testcase · water · CRM: https:/.test(x.Body))) && !toPh(O2).some(x => /is handling/.test(x.Body)),
      'h5. Admin (Ann) acknowledges → the final round: the non-answerers (1–3) + the on-call crew, "admin Ann is handling …" (no phone)', hand.map(x => [x.To.slice(-4), x.Body.slice(0, 60)]));
    ok(callsTo(CREWC).length === 1 && callsTo(MITC).length === 3 && hand.every(x => NOPH(x.Body)), 'h5. …and one call each at once', CALLS.map(x => x.To.slice(-4)));
    const fc = lastCall(CREWC), ftw = await hook(fc.Url, { CallSid: 'CAf', AnsweredBy: 'human' });
    ok(EL.HANDS_MSG === 'GrayCo emergency, the owner is handling it, check your texts. Press 1 to confirm.' && /<Say[^>]*>GrayCo emergency, the owner is handling it, check your texts\. Press one to confirm\.<\/Say>/.test(ftw.body), 'h5. the final-round call says "GrayCo emergency, the owner is handling it, check your texts. Press 1 (spoken: one) to confirm."', ftw.body);
    await hook(actionOf(ftw), { CallSid: 'CAf', Digits: '1' });
    T = N0 + 9 * 60e3; await SA.staffInbound(FOREC, 'ok', 'SMem-n1b');
    const fp = (LED('LI-n1').final || {}).people || {};
    ok((fp[CREWU.email] || {}).confirmedAt && (fp['finn.fore@grayco-cs.com'] || {}).confirmedAt && !(fp[R.mit] || {}).confirmedAt, 'h5. who confirmed is logged (the crew pressed 1, the Foreman replied)', fp);
    ok((item('LI-n1').notes || []).some(x => /Final round \(admin Ann Owner handling\)/.test(x) && /confirmed/.test(x)), 'h5. admins see the list on the lead timeline (full names — BEFORE 12/19: "admin Ann handling")', item('LI-n1').notes);
    await go(N0 + 20 * 60e3); await go(N0 + 40 * 60e3);
    ok(callsTo(CREWC).length === 1 && callsTo(O2).length <= 2, 'h5. the final round never escalates further', CALLS.length);
    /* nobody on call → only the non-answerers */
    eworld({ oncall: false }); setKv('gc_lead_inbox', [tpa('LI-n2', N0)]); await go(N0 + 60e3); await go(N0 + 3 * 60e3); await noAnswer(MITC); await noAnswer(MITC); await go(N0 + 5 * 60e3); await noAnswer(INSC); await noAnswer(INSC); await go(N0 + 7 * 60e3); await noAnswer(FOREC); await noAnswer(FOREC);
    T = N0 + 8 * 60e3; await SA.staffInbound(O2, 'ok', 'SMem-n2');
    ok(!toPh(CREWC).length && ER().filter(x => /is handling/.test(x.Body)).length === 3, 'h5. nobody on call → the final round is only the non-answerers', ER().filter(x => /is handling/.test(x.Body)).map(x => x.To.slice(-4)));
    /* no chain role filled → Admin directly (text + 2 calls) */
    eworld({ mit: false, ins: false, fore: false }); setKv('gc_lead_inbox', [tpa('LI-n3', N0)]); await go(N0 + 60e3);
    ok(em(O1) === 1 && em(O2) === 1 && !em(MITC), 'h5. no chain role filled → Admin directly', ER().map(x => x.To.slice(-4)));
    await go(N0 + 3 * 60e3); await noAnswer(O1); await noAnswer(O2);
    ok(callsTo(O1).length === 2 && callsTo(O2).length === 2, 'h5. …with the same text + 2 calls', CALLS.map(x => x.To.slice(-4)));

    /* 6. staff "✅ Verified emergency" (Office / Mitigation Manager role, with a note) → the chain */
    eworld(); setKv('gc_lead_inbox', [web('LI-v1', { title: 'Burst pipe', emergency: true, message: 'water everywhere', createdAt: iso(B0), receivedAt: iso(B0) })]); T = B0 + 5 * 60e3;
    const vOk = await api('tok-off', 'POST', { op: 'verify', id: 'LEADIN-v1', note: 'active water, spoke to homeowner' });
    const vx = getKv('gc_lead_inbox')[0].emergVerified || {};
    ok(vOk.__code === 200 && vOk.started && vx.email === EM.off && vx.role === 'office' && /spoke to homeowner/.test(vx.note) && em(MITC) === 1, 'h6. the Office taps ✅ Verified emergency with a note → logged (who, when, the note) and the chain starts at once', { vOk, vx, sms: ER().map(x => x.To.slice(-4)) });
    ok((item('LI-v1').notes || []).some(x => /✅ Verified emergency — Olive Office \(office\): active water/.test(x)), 'h6. the verification is on the lead', item('LI-v1').notes);
    eworld(); setKv('gc_lead_inbox', [web('LI-v2', { title: 'Kitchen fire', emergency: true, message: 'fire in the kitchen', createdAt: iso(B0), receivedAt: iso(B0) })]); T = B0 + 5 * 60e3;
    const vM = await api('tok-mit', 'POST', { op: 'verify', id: 'LI-v2', note: 'smoke damage, owner on site' });
    ok(vM.__code === 200 && vM.started, 'h6. the Mitigation Manager role can verify too', vM);
    /* 🛑 Stop emergency: Admin only */
    const sPm = await api('tok-pm', 'POST', { op: 'stop', id: 'LI-v2' }), sAd = await api('tok-o1', 'POST', { op: 'stop', id: 'LI-v2' });
    await go(B0 + 8 * 60e3); await go(B0 + 20 * 60e3);
    ok(sPm.__code === 403 && sAd.__code === 200 && LED('LI-v2').stoppedBy === EM.o1 && !CALLS.length && (LED('LI-v2').log || []).some(x => /🛑 stopped by admin/.test(x.what)), 'h6. 🛑 Stop emergency: a PM → 403; an Admin → stopped at once, logged; no calls after', { sPm, sAd, calls: CALLS.length });

    /* 7. the voice webhook: signature, no digits spoken, 1 / 2 / voicemail / the Foreman's 3 */
    eworld(); setKv('gc_lead_inbox', [tpa('LI-w1', N0)]); await go(N0 + 60e3); await go(N0 + 3 * 60e3);
    const wc = lastCall(MITC);
    const bad = await hook(wc.Url, { CallSid: 'CA1', AnsweredBy: 'human' }, true);
    ok(bad.statusCode === 403, 'h7. a bad X-Twilio-Signature → refused (403)', bad.statusCode);
    const tw = await hook(wc.Url, { CallSid: 'CA1', AnsweredBy: 'human' }), says = String(tw.body).match(/<Say[^>]*>[^<]*<\/Say>/g) || [];
    ok(/<Gather/.test(tw.body) && says.some(x => /GrayCo emergency\. Water damage lead, Yara\. Press one to be connected to the customer now\. Press two to get the details by text\. Press nine to pass\./.test(x)) && says.every(x => !/\d/.test(x)), 'h7. the call says "GrayCo emergency. Water damage lead, Yara. Press 1 … Press 2 … Press 9 to pass." — no digit spoken', tw.body);
    const k1 = await hook(actionOf(tw), { CallSid: 'CA1', Digits: '1' }), says1 = String(k1.body).match(/<Say[^>]*>[^<]*<\/Say>/g) || [];
    ok(/<Dial[^>]*><Number>\+19015557020<\/Number><\/Dial>/.test(k1.body) && says1.every(x => !/\d/.test(x)) && /call, pressed 1/.test(((LED('LI-w1').acked || {})[R.mit] || {}).via || ''), 'h7. press 1 → acknowledged ("via call") + <Dial> the customer (the number only in <Number>)', k1.body);
    eworld(); setKv('gc_lead_inbox', [tpa('LI-w2', N0)]); await go(N0 + 60e3); await go(N0 + 3 * 60e3);
    const p2 = await press(MITC, '2');
    ok(/<Hangup/.test(p2.k.body) && toPh(MITC).some(x => /Yara Testcase: \(901\) 555-7020 · CRM: https:/.test(x.Body)) && LED('LI-w2').doneAt, 'h7. press 2 → acknowledged + the number and CRM link by text; stopped', toPh(MITC).map(x => x.Body.slice(0, 50)));
    eworld(); setKv('gc_lead_inbox', [tpa('LI-w3', N0)]); await go(N0 + 60e3); await go(N0 + 3 * 60e3);
    const vm = await hook(lastCall(MITC).Url, { CallSid: 'CAv', AnsweredBy: 'machine_end_beep' });
    ok(/<Hangup/.test(vm.body) && !/<Say/.test(vm.body), 'h7. a voicemail → hung up, nothing left on it', vm.body);
    await hook(lastCall(MITC).StatusCallback, { CallSid: 'CAv', CallStatus: 'completed', AnsweredBy: 'machine_end_beep' });
    ok(callsTo(MITC).length === 2 && (LED('LI-w3').log || []).some(x => /voicemail/.test(x.what)), 'h7. …logged; call #2 at once', CALLS.map(x => x.To.slice(-4)));
    eworld(); setKv('gc_lead_inbox', [tpa('LI-w4', N0)]); await go(N0 + 60e3); await go(N0 + 3 * 60e3); await noAnswer(MITC); await noAnswer(MITC); await go(N0 + 5 * 60e3); await noAnswer(INSC); await noAnswer(INSC); await go(N0 + 7 * 60e3);
    const p3 = await press(FOREC, '3');
    ok(/Press three to be connected to the owner\./.test(p3.tw.body) && /<Dial[^>]*><Number>\+19015552001<\/Number><\/Dial>/.test(p3.k.body), 'h7. the Foreman\'s call offers 3 → bridged to the Admin role\'s phone (Owner 1)', p3.k.body);
    ok((LED('LI-w4').log || []).some(x => /foreman escalated to admin/.test(x.what)) && em(O1) === 1 && em(O2) === 1, 'h7. logged "foreman escalated to admin"; Admin gets the emergency text', LED('LI-w4').log);
    /* voice not set up → texts, "voice unavailable", the next step after 2 min */
    process.env.EMERG_VOICE = '0'; eworld(); setKv('gc_lead_inbox', [tpa('LI-w5', N0)]); await go(N0 + 60e3); await go(N0 + 3 * 60e3);
    ok(!CALLS.length && em(INSC) === 1 && (LED('LI-w5').log || []).some(x => /voice unavailable/.test(x.what)), 'h7. voice off → no call; "voice unavailable" logged; the next step texted after the 2 minutes', { calls: CALLS.length, log: LED('LI-w5').log });
    delete process.env.EMERG_VOICE;

    /* 8. the Foreman brings Admin in: "ADMIN" by text; 📞 Call admin on the page */
    eworld(); setKv('gc_lead_inbox', [tpa('LI-f1', N0)]); await go(N0 + 60e3); await go(N0 + 3 * 60e3); await noAnswer(MITC); await noAnswer(MITC); await go(N0 + 5 * 60e3); await noAnswer(INSC); await noAnswer(INSC);
    T = N0 + 6 * 60e3; await SA.staffInbound(FOREC, 'ADMIN', 'SMem-f1');
    ok(em(O1) === 1 && em(O2) === 1 && EFMT('water').test(toPh(O1)[0].Body) && (LED('LI-f1').log || []).some(x => /foreman escalated to admin/.test(x.what)), 'h8. the Foreman texts "ADMIN" → Admin gets the same emergency text; logged', SMS.map(x => [x.To.slice(-4), x.Body.slice(0, 40)]));
    eworld(); setKv('gc_lead_inbox', [tpa('LI-f2', N0)]); await go(N0 + 60e3); await go(N0 + 3 * 60e3); await noAnswer(MITC); await noAnswer(MITC); await go(N0 + 5 * 60e3); await noAnswer(INSC); await noAnswer(INSC);
    T = N0 + 6 * 60e3; const tkF = tokOf(FOREC), pgF = await page(tkF);
    ok(/📞 Call admin/.test(pgF.body) && !/Yara|555-70/.test(pgF.body), 'h8. the emergency page has 📞 Call admin; the HTML holds no customer data', String(pgF.body).slice(0, 80));
    const ca = await act(tkF, 'calladmin');
    ok(ca.ok && ca.tel === 'tel:+19015552001' && em(O1) === 1 && (LED('LI-f2').log || []).some(x => /foreman escalated to admin/.test(x.what)), 'h8. 📞 Call admin → dials Owner 1 (by role); Admin texted; logged', ca);

    /* 9. the page: seen (does not stop) / 📞 Call (acknowledged) / ✅ Accept; a changed link */
    eworld(); setKv('gc_lead_inbox', [tpa('LI-s1', B0, { address: '12 Demo Lane, Demo City, TN', message: 'pipe burst under the sink' })]); await go(B0 + 60e3);
    const tk9 = tokOf(MITC); T = B0 + 90e3; const sn = await act(tk9, 'seen');
    ok(sn.ok && /Demo Lane/.test(sn.address || '') && String(sn.phone || '').replace(/\D/g, '').slice(-4) === '7020' && (LED('LI-s1').seen || {})[R.mit], 'h9. the page logs "seen" and shows the details', sn);
    await go(B0 + 3 * 60e3);
    ok(callsTo(MITC).length === 1, 'h9. "seen" alone does not stop it (call #1 at 2 min)', CALLS.length);
    const cl = await act(tk9, 'called');
    ok(cl.ok && /^tel:\+1\d{10}$/.test(cl.tel || '') && LED('LI-s1').doneAt, 'h9. 📞 Call → acknowledged, dials', cl);
    eworld(); setKv('gc_lead_inbox', [tpa('LI-s2', B0)]); await go(B0 + 60e3); T = B0 + 90e3;
    const ac = await act(tokOf(MITC), 'accept');
    ok(ac.ok && item('LI-s2').pmEmail === R.mit && (item('LI-s2').pmAssign || {}).role === 'self', 'h9. ✅ Accept → his ("took it himself")', ac);
    ok((await act('LI-s2|' + R.mit + '.0123456789abcdef01234567', 'seen')).__code >= 400, 'h9. a changed link → refused');
    /* two open emergencies, one reply → both numbers; a stranger gets nothing */
    eworld(); setKv('gc_lead_inbox', [tpa('LI-s3', B0), tpa('LI-s4', B0, { contact: { name: 'Xena Demo', phone: '(901) 555-7021' } })]); await go(B0 + 60e3);
    T = B0 + 90e3; await SA.staffInbound('9015559999', 'PHONE', 'SMem-x'); await SA.staffInbound(PMC, 'PHONE', 'SMem-y');
    ok(!SMS.some(x => /555-7020|555-7021/.test(x.Body)), 'h9. a stranger / a staff member not on the chain → no number', SMS.map(x => x.To.slice(-4)));
    await SA.staffInbound(MITC, 'ok', 'SMem-z');
    const rep = toPh(MITC).filter(x => !/^GrayCo EMERGENCY/.test(x.Body)).map(x => x.Body);
    ok(rep.length === 1 && /Yara Testcase: \(901\) 555-7020/.test(rep[0]) && /Xena Demo: \(901\) 555-7021/.test(rep[0]), 'h9. one reply → one answer with both numbers', rep);
    /* a person assigns it → it stops */
    eworld(); setKv('gc_lead_inbox', [tpa('LI-s5', B0)]); await go(B0 + 60e3);
    { const l = getKv('gc_lead_inbox'); Object.assign(l[0], { pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Ann Owner', pmAssign: { email: EM.pm, name: 'Sam Pmtest', by: 'Ann Owner', byEmail: EM.o1, role: 'admin', at: iso(B0 + 90e3) } }); setKv('gc_lead_inbox', l); }
    await go(B0 + 3 * 60e3);
    ok(!CALLS.length && LED('LI-s5').doneAt, 'h9. an admin assigns it → stopped, no call', LED('LI-s5').endWhy);
    /* a mitigation lead that is NOT vetted keeps rule A — and rings nobody */
    eworld(); setKv('gc_lead_inbox', [web('LI-m9', { title: 'Burst pipe', type: 'Water damage', jobType: 'water', emergency: true, message: 'EMERGENCY burst pipe' })]); await go(B0 + 60e3); await go(B0 + 5 * 60e3);
    ok(item('LI-m9').pmEmail === R.mit && !ER().length && !CALLS.length, 'h9. an unvetted water emergency → rule A (assigned), no emergency texts, no calls', { pm: item('LI-m9').pmEmail, sms: SMS.map(x => x.Body.slice(0, 40)) });

    /* 10. ON CALL: Admin / Office set it; a PM can't */
    eworld({ oncall: false });
    const o1 = await api('tok-off', 'POST', { op: 'oncall', email: CREWU.email, on: true }), o2 = await api('tok-pm', 'POST', { op: 'oncall', email: EM.pm, on: true });
    const ol = await api('tok-o1', 'GET', null, { oncall: '1' });
    ok(o1.__code === 200 && o2.__code === 403 && ol.__code === 200 && (ol.people || []).some(p => p.email === CREWU.email && p.on) && !(ol.people || []).some(p => p.email === EM.pm && p.on), 'h10. On call: the Office sets it; a PM → 403; the list shows it', { o1, o2 });

    /* 11. LSA SCREENING (mocked classifier; the setting OFF by default) */
    const said = { pipe: 'Hi, a pipe just burst in my kitchen, water is pouring through the ceiling right now, I am at the house, please send someone tonight.',
      week: 'We had a leak last week, it is dry now, I just want a quote for the drywall.', drywall: 'It is an emergency, how much do you charge for drywall?', low: 'There is some water I think, not sure, maybe tomorrow?' };
    BI._classify = async t => t === said.pipe ? { ok: true, emergency: true, confidence: 'high', reason: 'active water from a burst pipe, caller at the house wants service tonight', quote: 'a pipe just burst in my kitchen, water is pouring through the ceiling right now' }
      : t === said.low ? { ok: true, emergency: true, confidence: 'low', reason: 'unclear', quote: 'There is some water I think' }
      : { ok: true, emergency: false, confidence: 'high', reason: t === said.week ? 'past leak, quote only' : 'price shopping, no active damage', quote: t.slice(0, 40) };
    const L23 = CENT('2026-12-21', '23:00'), L14 = CENT('2026-12-21', '14:00');
    await quiet('h11. the setting OFF: a burst pipe at 11 PM', lsaLead('LI-l0', L23, said.pipe), { lsa: false });
    eworld({ lsa: true }); setKv('gc_lead_inbox', [lsaLead('LI-l1', L23, said.pipe)]); await go(L23 + 60e3);
    const lt = toPh(MITC)[0] ? toPh(MITC)[0].Body : '';
    ok(/^GrayCo EMERGENCY \(LSA call screened as emergency\): Yara Testcase · water · active water from a burst pipe/.test(lt) && /“a pipe just burst/.test(lt) && /&rec=1/.test(lt) && NOPH(lt), 'h11. the setting ON: an active burst pipe at 11 PM → the chain starts; the text says "LSA call screened as emergency", the reason, the key quote and the ▶ recording link (no phone)', lt);
    await go(L23 + 3 * 60e3); const lc = await hook(lastCall(MITC).Url, { CallSid: 'CAl', AnsweredBy: 'human' });
    ok(/LSA call screened as emergency/.test(lc.body), 'h11. …and the call says it too', lc.body);
    T = L23 + 4 * 60e3; await SA.staffInbound(MITC, 'NOT', 'SMem-l1');
    const st = getKv('gc_emerg_stats') || {};
    ok(LED('LI-l1').falseScreen && LED('LI-l1').doneAt && (st.lsa || {}).false === 1 && (st.lsa || {}).screened === 1, 'h11. a NOT reply stops it and counts a false screen (screened 1, false 1)', { fs: LED('LI-l1').falseScreen, st });
    await go(L23 + 10 * 60e3);
    ok(!em(INSC) && callsTo(MITC).length === 1, 'h11. …nobody else after it', CALLS.length);
    const sts = await api('tok-o1', 'GET', null, { oncall: '1' });
    ok(sts.stats && sts.stats.rate === 100, 'h11. Admin sees the false-screen rate', sts.stats);
    for (const [lab, lead] of [['the same call at 2 PM (daytime)', lsaLead('LI-l2', L14, said.pipe)], ['"had a leak last week, want a quote"', lsaLead('LI-l3', L23, said.week)], ['"it\'s an emergency, how much for drywall"', lsaLead('LI-l4', L23, said.drywall)], ['low confidence', lsaLead('LI-l5', L23, said.low)]]) {
      eworld({ lsa: true }); setKv('gc_lead_inbox', [lead]); await run30(Date.parse(lead.receivedAt));
      const b2 = await api('tok-off', 'GET', null, { id: lead.id });
      ok(!ER().length && !CALLS.length && b2.possible === true, 'h11. ' + lab + ' → badge only (0 texts, 0 calls)', { sms: ER().length, calls: CALLS.length, scr: (item(lead.id) || {}).emergScreen });
    }
    delete BI._classify;
    }
    XSTAFF = {};
  }

  console.log('f. the rule itself');
  if (PT) {
    const pp = { users: USERS, staff: Object.entries(STAFF()).map(([email, v]) => Object.assign({ email }, v)) };
    ok(PT.isTeam(pp, [EM.o1, EM.o2], EM.pm) === true && PT.isTeam(pp, [EM.o1, EM.o2], EM.o1) === false && PT.isTeam(pp, [EM.o1, EM.o2], EM.off) === false && PT.isTeam(pp, [EM.o1, EM.o2], EM.mm) === false, 'by role: a PM is on the team; an owner, the office, the Marketing Manager are not');
    ok(PT.isTeam({ users: [{ name: 'Eddie Est', email: 'eddie@grayco-cs.com', role: 'Estimator' }, { name: 'Al Apm', email: 'al@grayco-cs.com', role: 'APM' }], staff: [] }, [], 'eddie@grayco-cs.com') && PT.isTeam({ users: [{ name: 'Al Apm', email: 'al@grayco-cs.com', role: 'APM' }], staff: [] }, [], 'al@grayco-cs.com'), 'an estimator and an APM too (by role, never a name)');
  } else ok(false, 'netlify/functions/_lib/pmtextonly.js exists');
  const src = fs.readFileSync(path.join(SRC, '_lib/smsalert.js'), 'utf8') + (PT ? fs.readFileSync(path.join(SRC, '_lib/pmtextonly.js'), 'utf8') : '');
  ok(!PRIV.test(src) && !/claude|anthropic|gpt-|opus|sonnet/i.test(PT ? fs.readFileSync(path.join(SRC, '_lib/pmtextonly.js'), 'utf8') : 'x'), 'no customer data and no model names in the code');

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(1); });
