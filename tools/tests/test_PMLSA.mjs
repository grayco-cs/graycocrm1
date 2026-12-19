// test_PMLSA.mjs [worktree] — patch PMLSA (owner 12/18): "Steven is getting too many texts from Lsa and he shouldn't get any leads to
// him unless they are assigned directly from admin or office no pms get automatic leads … all Lsa need to have phone numbers or they need
// to automatically be marked not good lead make that a todo for marketing manager".
// Node only; everything mocked (Supabase REST: an in-memory gc_kv; Twilio: recorded, never sent; the mailer: recorded). Made-up people,
// numbers, codes and links.
//   1. THE SCREENSHOTS: a Google LSA call 12/16 1:47 PM, "caller number not known", auto-assigned to a PM (the 5 PM default PM), the
//      10-minute tick every 10 minutes through Google's 48 h window → BEFORE: the PM got "⏰ Google LSA lead … is not rated yet" again and
//      again → AFTER: no text to anyone; the lead is marked "⚠ Not a good lead — no phone number" by itself; the Marketing Manager has the
//      To-Do "📞 Find the caller's number …" (redacted).
//   2. A lead an admin assigned, with a number → the PM gets exactly ONE deadline text (the first step, "assigned to you by …").
//   3. "⏰ BID DUE TODAY" (Priority 10, 7 AM): not to a PM automation put on the bid; to one an admin assigned.
//   4. ⚙ Settings → 🧹 Remove automatic PM assignments: preview / apply / undo; a PM's own lead and an admin's assignment untouched.
//   5. A number added → the mark clears, the To-Do closes, the lead is a normal one again.
//   6. Every assignment records who gave it (name + role); the Marketing Manager no longer assigns (only the office or an admin).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-pmlsa', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'LEAD_INTAKE_ALERTS', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'WEBSITE_AUTO_REPLY', 'LSA_DEFAULT_PM_EMAIL', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'LEAD_ADMINS'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

const KV = new Map(), SMS = [], MAIL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pm: 'sam.pmtest@grayco-cs.com', pm2: 'tia.pmtwo@grayco-cs.com', off: 'olive@grayco-cs.com', mm: 'mkt.person@example.test' };
const USERS_BY_TOKEN = { 'tok-o1': EM.o1, 'tok-o2': EM.o2, 'tok-pm': EM.pm, 'tok-off': EM.off, 'tok-mm': EM.mm };
let MM_ON = true;
const STAFF = () => Object.assign({ [EM.o1]: { role: 'admin', name: 'Ann Owner', active: true }, [EM.o2]: { role: 'admin', name: 'Ben Owner', active: true }, [EM.off]: { role: 'office', name: 'Olive Office', active: true },
  [EM.pm]: { role: 'Project Manager', name: 'Sam Pmtest', active: true }, [EM.pm2]: { role: 'Project Manager', name: 'Tia Pmtwo', active: true } }, MM_ON ? { [EM.mm]: { role: 'staff', name: 'Mark Eting', active: false, profile: 'marketing', mkt_active: true } } : {});
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
let KVT = 0; const kvAt = () => new Date(Date.UTC(2026, 0, 1) + (++KVT) * 1000).toISOString();
const setKv = (k, v) => KV.set(k, { value: v, updated_at: kvAt() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  if (/^https:\/\/c\.gle\//.test(String(url))) return new Response('', { status: 302, headers: { location: String(url).replace('https://c.gle/', 'https://ads.google.com/lsa/') } });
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
      if (m === 'POST') { KV.set(body.key, { value: body.value, updated_at: kvAt() }); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { MAIL.push(JSON.parse(init.body || '{}')); return J(200, { id: 'm1' }); }
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
const AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true });
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const LR = require(path.join(SRC, '_lib/lsarate.js'));
const TX = require(path.join(SRC, 'texts.js'));
const MC = require(path.join(SRC, 'missed-call.js'));
let PL = null; try { PL = require(path.join(SRC, '_lib/pmlsa.js')); } catch (e) { PL = null; }
let SQ = null; try { SQ = require(path.join(SRC, '_lib/staffquiet.js')); SQ.settings = async () => SQ.clean(null); } catch (e) {}
let T = Date.now(); const clock = () => T;
SA._D.now = clock; MC._now = clock;
LR._D.mail = async (to, subject, html) => { MAIL.push({ to, subject, html }); return { ok: true }; };

const O1 = '9015552001', O2 = '9015552002', PMC = '9015552003', OFF = '9015552004', MMC = '9015552009', PM2C = '9015552007';
function world(){
  KV.clear(); SMS.length = 0; MAIL.length = 0; MM_ON = true;
  setKv('users', [
    { id: 'u-pm', name: 'Sam Pmtest', email: EM.pm, role: 'Project Manager', cell: PMC, active: true },
    { id: 'u-pm2', name: 'Tia Pmtwo', email: EM.pm2, role: 'Project Manager', cell: PM2C, active: true },
    { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', title: 'Owner 2', cell: O2, active: true },
    { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', title: 'Owner 1', cell: O1, active: true },
    { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
    { id: 'u-mm', name: 'Mark Eting', email: EM.mm, role: 'marketing', profile: 'marketing', cell: MMC, active: true }]);
  setKv('projects', []); setKv('customers', []); setKv('leads', []); setKv('gc_job_messages', []); setKv('gc_office_tasks', []);
}
const iso = ms => new Date(ms).toISOString();
const H = 3600e3;
const CALL = Date.parse('2026-12-16T19:47:00Z');   /* Wed 12/16 1:47 PM Central (the screenshot) → Google's due 12/18 1:47 PM */
const lsaLead = (id, o) => Object.assign({ id, title: 'Google LSA call', source: 'Google LSA', status: 'imported',
  contact: { name: 'Google LSA caller (1:47 PM)', phone: '' },
  leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true, lsaCallAt: iso(CALL), receivedAt: iso(CALL), lsaJob: 'Roofing — roof repair', lsaLink: 'https://c.gle/DEMO1' }, receivedAt: iso(CALL) }, o || {});
/* how the 5 PM rule / a released hold left it (bid-inbox defaultAssign before LEADSADM / NOAUTO2) */
const autoPm = (at) => ({ pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Auto · 5 PM default PM (nobody assigned it)', assignedAt: iso(at), autoAssignedAt: iso(at),
  hold: { state: 'auto', name: 'Sam Pmtest', email: EM.pm, field: 'pm', label: 'Default PM', k: 'default', until: iso(at), at: iso(at), doneAt: iso(at), doneBy: 'auto' }, lwSent: { at: iso(at), to: 'Sam Pmtest', how: '5pm' } });
const inbox = () => (getKv('gc_lead_inbox') || []).filter(x => x && !x.stub);
const item = id => inbox().find(x => x.id === id) || {};
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const tasks = () => { const v = getKv('gc_office_tasks'); return Array.isArray(v) ? v : []; };
const task = id => tasks().find(x => x.id === id);
const api = (tok, method, qs, body) => TX.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com' }, queryStringParameters: qs, body: body ? JSON.stringify(body) : '' }).then(r => Object.assign(JSON.parse(r.body), { __code: r.statusCode }));
let sid = 0; const txt = (ph, body) => SA.staffInbound(ph, body, 'SMF' + (++sid));
const due = ph => toPh(ph).filter(x => /⏰ .*Google LSA lead .* is not rated yet/.test(x.Body));
const rateTexts = () => SMS.filter(x => /not rated yet|rate it in Google LSA|Your turn: rate|Rate Google LSA/i.test(x.Body));
async function ticks(from, to){ for (T = from; T <= to; T += 600e3) await LR.tick(); }
const PRIV = /9015557\d{3}|555-7\d{3}|Zelda|Quixote/;

(async () => {
  console.log('1. THE SCREENSHOTS: LSA call 12/16 1:47 PM, no caller number, auto-assigned to the PM, every 10-minute tick to the deadline');
  world(); T = CALL + 3 * H;
  setKv('gc_lead_inbox', [lsaLead('LI-s1', autoPm(CALL + 3 * H)), lsaLead('LI-s2', Object.assign(autoPm(CALL + 3 * H), { leadExtra: { leadSource: 'Google LSA', lsaCheck: 'pending', lsaCall: true, lsaCallAt: iso(CALL + 6e5), receivedAt: iso(CALL + 6e5), lsaJob: 'Roofing — leak', lsaLink: 'https://c.gle/DEMO2' }, receivedAt: iso(CALL + 6e5) }))]);
  const c1 = SA._lsaCode('LI-s1'), c2 = SA._lsaCode('LI-s2');
  await ticks(CALL + 3 * H, CALL + 48 * H + 600e3);
  const pmDue = due(PMC);
  ok(pmDue.length === 0, 'BEFORE: the PM got "⏰ Google LSA lead … is not rated yet" over and over → AFTER: none (' + pmDue.length + ' sent)', pmDue.map(x => x.Body.slice(0, 90)));
  ok(rateTexts().length === 0 && SMS.length === 0, 'nobody gets any text for a no-number lead (no PM step, no 24 h turn, no 1 h step) — ' + SMS.length + ' texts', SMS.map(x => [x.To.slice(-4), x.Body.slice(0, 70)]));
  const s1 = item('LI-s1');
  ok(s1.noPhone && s1.noPhone.auto === true && /no phone number/.test(s1.noPhone.label) && /no caller phone number/.test(s1.noPhone.why), 'the lead is marked "⚠ Not a good lead — no phone number" by itself (auto, with why)', s1.noPhone);
  const td = task('LSANOPH_LI-s1');
  ok(td && !td.done && JSON.stringify(td.assignees) === JSON.stringify([EM.mm]) && td.forRole === 'marketing' && td.label === '📞 Find the caller\'s number for LSA lead ' + c1 + ' — or dispute it in Google LSA', 'the Marketing Manager (by profile) has the To-Do "📞 Find the caller\'s number for LSA lead <code> — or dispute it in Google LSA"', td);
  ok(td && /Call 12\/16, 1:47 PM/.test(td.note) && /Roofing — roof repair/.test(td.note) && !PRIV.test(td.note) && !/Sam|caller \(/.test(td.note), 'its note: the call time and the service only (no name, no phone)', td && td.note);
  ok(task('LSANOPH_LI-s2') && task('LSANOPH_LI-s2').label.includes(c2), 'the second screenshot lead (' + c2 + ') too', task('LSANOPH_LI-s2'));
  ok(tasks().filter(x => /^LSANOPH_/.test(x.id)).length === 2, 'one To-Do per lead (not one per tick)', tasks().map(x => x.id));
  ok(!SMS.some(x => /dispute/i.test(x.Body)) && !MAIL.length, 'no automatic dispute, no e-mail, no customer contact', { m: MAIL.length });
  /* the same lead, no Marketing Manager → the office role's To-Do */
  world(); MM_ON = false; T = CALL + H; setKv('gc_lead_inbox', [lsaLead('LI-s3')]); await LR.tick();
  ok(task('LSANOPH_LI-s3') && JSON.stringify(task('LSANOPH_LI-s3').assignees) === '["office"]' && !task('LSANOPH_LI-s3').forRole, 'no active Marketing Manager → the office role\'s To-Do', task('LSANOPH_LI-s3'));
  MM_ON = true;
  /* older than Google's 30-day dispute window, or already disputed / marked bad → nothing new raised */
  world(); T = CALL + H; setKv('gc_lead_inbox', [lsaLead('LI-s6', { lsaDisputedAt: iso(CALL + 2 * H) }), lsaLead('LI-s7', { lsaCheck: 'bad' })]); await LR.tick();
  T = CALL + 45 * 864e5; setKv('gc_lead_inbox', getKv('gc_lead_inbox').concat([lsaLead('LI-s5')])); await LR.tick();
  ok(!task('LSANOPH_LI-s5') && !item('LI-s5').noPhone && !task('LSANOPH_LI-s6') && !task('LSANOPH_LI-s7'), 'no To-Do for a call older than 30 days, one already disputed, or one a person already marked bad', tasks().map(x => x.id));

  console.log('2. a lead an admin assigned, with a number → exactly ONE deadline text to the PM');
  world(); T = CALL;
  setKv('gc_lead_inbox', [lsaLead('LI-g1', { contact: { name: 'Zelda Quixote', phone: '(901) 555-7001' } })]);
  let r = await api('tok-o1', 'POST', { lsaassign: '1' }, { leadId: 'LI-g1', pmEmail: EM.pm });
  const pa = item('LI-g1').pmAssign || {};
  ok(r.ok && pa.email === EM.pm && pa.role === 'admin' && pa.by === 'Ann Owner' && pa.byEmail === EM.o1 && pa.at, 'the assignment records who gave it: name + role (admin)', pa);
  SMS.length = 0; await ticks(CALL + 10 * 60e3, CALL + 48 * H + 600e3);
  const g = due(PMC);
  /* PMTEXTONLY (owner 12/18, later: "He should only be getting texts if we assign them to him only"): BEFORE (PMLSA) exactly ONE deadline
     text to the PM ("… assigned to you by Ann … The only text for this lead") → AFTER none: his ⭐ To-Do is in the CRM; his one text is the
     assignment text ("GrayCo: Ann assigned you a lead: …", sent when Ann assigned it — test_PMTEXTONLY) */
  ok(g.length === 0, 'BEFORE: 8 / 6 / 4 / 2 / 1 h → 5 texts to the PM → PMLSA: 1 → PMTEXTONLY: 0 deadline texts (' + g.length + ')', g.map(x => x.Body.slice(0, 100)));
  ok(toPh(PMC).length === 0 && (task('LSARATE_LI-g1') || {}).assignees && task('LSARATE_LI-g1').assignees.indexOf(EM.pm) >= 0, 'the rating reminder is his ⭐ To-Do in the CRM (no text)', { sms: toPh(PMC).map(x => x.Body.slice(0, 80)), td: task('LSARATE_LI-g1') });
  ok(!item('LI-g1').noPhone && !task('LSANOPH_LI-g1'), 'a lead with a number is never marked', item('LI-g1').noPhone);
  ok(due(MMC).length === 1 && toPh(MMC).filter(x => /Your turn: rate/.test(x.Body)).length === 1, 'the Marketing Manager keeps the rating job (the 24 h turn + the last 1 h step)', toPh(MMC).map(x => x.Body.slice(0, 60)));
  ok(!toPh(O1).length && !toPh(O2).length && !toPh(OFF).length, 'the owners and the office get no LSA reminder text (unchanged)', SMS.map(x => x.To));
  /* the same, with a number, but the PM set by automation → no PM text at all */
  world(); T = CALL;
  setKv('gc_lead_inbox', [lsaLead('LI-g2', Object.assign(autoPm(CALL + H), { contact: { name: 'Zelda Quixote', phone: '(901) 555-7002' } }))]);
  await ticks(CALL + 10 * 60e3, CALL + 48 * H + 600e3);
  ok(due(PMC).length === 0 && !item('LI-g2').noPhone, 'a lead with a number but a PM set by automation → no deadline text to the PM', due(PMC).map(x => x.Body.slice(0, 80)));
  ok(due(MMC).length === 1, 'the Marketing Manager still gets his last-hour step', due(MMC).length);
  /* office assigns → ok; another PM "assigned" it → no */
  if (PL) {
    const c = await PL.ctx();
    ok(PL.verdict({ pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Olive Office' }, EM.pm, c).ok === true, 'verdict: assigned by the office role → ok');
    ok(PL.verdict({ pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Tia Pmtwo' }, EM.pm, c).ok === false, 'verdict: "assigned" by another PM → not ok (role, never a name)');
    ok(PL.verdict({ pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Sam Pmtest (text)' }, EM.pm, c).ok === true, 'verdict: he took it himself → ok');
    ok(PL.verdict({ pm: 'Sam Pmtest', pmEmail: EM.pm }, EM.pm, c).ok === false, 'verdict: no record of who assigned it → not ok');
    ok(PL.verdict({ pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Auto · Senior PM', autoAssignedAt: iso(CALL) }, EM.pm, c).auto === true, 'verdict: Auto · … → set by automation');
    ok(PL.verdict({ pm: 'Sam Pmtest', pmEmail: EM.pm, pmOwn: { state: 'approved', pm: 'Sam Pmtest' } }, EM.pm, c).ok === true, 'verdict: his own lead (LEADORIGIN approved) → ok');
  } else ok(false, 'netlify/functions/_lib/pmlsa.js exists');

  console.log('3. "⏰ BID DUE TODAY" (Priority 10, 7 AM) — only to a PM the office / an admin put on the bid');
  world(); T = Date.parse('2026-12-18T13:00:00Z');   /* Fri 12/18 7:00 AM Central */
  setKv(SA.KEY, { at: iso(T - 864e5), people: Object.fromEntries([[EM.pm, { phone: PMC, name: 'Sam Pmtest', on: true, newMine: true, v: 2, set: ['t:on'] }], [EM.o1, { phone: O1, name: 'Ann Owner', on: true, v: 2, set: ['t:on'] }]]) });
  const bid = (id, asg) => ({ id, key: id, title: 'Demo Armory Building Renovation Reroof ' + id, bidRole: 'prime', bidDue: '2026-12-18T10:00', prio: 10, assignee: 'Sam Pmtest', assigneeEmail: EM.pm, assignedBy: s0(asg.assignedBy), asg: Object.assign({ pm: 'Sam Pmtest', pmEmail: EM.pm }, asg) });
  function s0(v){ return v == null ? '' : String(v); }
  SMS.length = 0; r = await SA.bidDueText('today', bid('B-auto', { assignedBy: 'Auto · Senior Roofing PM', autoAssignedAt: iso(T - 864e5) }));
  ok(!toPh(PMC).some(x => /BID DUE TODAY/.test(x.Body)), 'BEFORE: "GrayCo ⏰ BID DUE TODAY: …" at 7:00 AM to the PM automation put on the bid → AFTER: no text', { r, sms: SMS.map(x => [x.To.slice(-4), x.Body.slice(0, 60)]) });
  SMS.length = 0; r = await SA.bidDueText('today', bid('B-adm', { assignedBy: 'Ann Owner', assignedAt: iso(T - 864e5) }));
  /* PMTEXTONLY (owner 12/18): BEFORE the PM an admin put on the bid got the one morning text → AFTER a 🔔 in the CRM only (no text) */
  ok(!toPh(PMC).length && (getKv('gc_staff_bell') || []).some(x => x.to === EM.pm && /BID DUE TODAY: Demo Armory/.test(x.title)), 'the same bid assigned by an admin → the PM\'s 🔔 in the CRM (PMTEXTONLY: no text)', { r, sms: SMS.map(x => [x.To.slice(-4), x.Body.slice(0, 60)]) });
  SMS.length = 0; r = await SA.bidDueText('today', Object.assign(bid('B-own', {}), { assignee: 'Ann Owner', assigneeEmail: EM.o1, asg: { pm: 'Ann Owner', pmEmail: EM.o1, assignedBy: 'Auto · Owner' } }));
  ok(toPh(O1).filter(x => /BID DUE TODAY/.test(x.Body)).length === 1, 'an owner / admin on the bid → their own alert unchanged', { r, sms: SMS.map(x => [x.To.slice(-4), x.Body.slice(0, 60)]) });
  /* the bid-alerts entry carries the lead's assignment record */
  try { const BA = require(path.join(SRC, '_lib/bid-alerts.js')); const src = fs.readFileSync(path.join(SRC, '_lib/bid-alerts.js'), 'utf8');
    ok(/asg: \(\(\) => \{ try \{ return require\('\.\/pmlsa\.js'\)\.asgOf\(it\)/.test(src) && typeof BA === 'object', 'bid-alerts: every lead entry carries its assignment record (asg) for the check'); } catch (e) { ok(false, 'bid-alerts loads', String(e)); }

  console.log('4. ⚙ Settings → 🧹 Remove automatic PM assignments (preview / apply / undo)');
  world(); T = Date.parse('2026-12-18T16:00:00Z');
  setKv('gc_lead_inbox', [
    lsaLead('LI-c1', Object.assign(autoPm(CALL + 3 * H), { contact: { name: 'Zelda Quixote', phone: '(901) 555-7003' } })),
    lsaLead('LI-c2', { pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Ann Owner', assignedAt: iso(CALL), contact: { phone: '(901) 555-7004' } }),
    lsaLead('LI-c3', Object.assign(autoPm(CALL), { status: 'dismissed' })),
    lsaLead('LI-c4', Object.assign(autoPm(CALL), { pmOwn: { state: 'approved', pm: 'Sam Pmtest' } }))]);
  setKv('leads', [
    { id: 'L-a1', name: 'Demo commercial lead', stage: 'New Lead', pm: 'Tia Pmtwo', pmEmail: EM.pm2, assignedBy: 'Auto · Senior PM', assignedAt: iso(CALL), autoAssignedAt: iso(CALL), rev: 3 },
    { id: 'L-own', name: 'Demo own lead', stage: 'New Lead', pm: 'Tia Pmtwo', pmEmail: EM.pm2, assignedBy: 'GrayCo Photos (own lead — confirm)', ownLead: true, leadOwner: 'Tia Pmtwo', rev: 2 },
    { id: 'L-adm', name: 'Demo given lead', stage: 'New Lead', pm: 'Tia Pmtwo', pmEmail: EM.pm2, assignedBy: 'Olive Office', assignedAt: iso(CALL), rev: 2 },
    { id: 'L-won', name: 'Demo won lead', stage: 'Won', pm: 'Tia Pmtwo', pmEmail: EM.pm2, assignedBy: 'Auto · Senior PM', autoAssignedAt: iso(CALL), rev: 2 }]);
  r = await api('tok-pm', 'GET', { pmclean: '1' });
  ok(r.__code === 403, 'a PM cannot open it (admins only, by role)', r);
  r = await api('tok-off', 'GET', { pmclean: '1' });
  ok(r.__code === 403, 'the office cannot run it (admins only)', r);
  r = await api('tok-o1', 'GET', { pmclean: '1' });
  const keys = (r.rows || []).map(x => x.key).sort();
  ok(r.ok && JSON.stringify(keys) === JSON.stringify(['inbox:LI-c1', 'lead:L-a1']), 'preview: only the open leads automation gave a PM (not the admin\'s / office\'s, not a PM\'s own, not closed)', r.rows);
  ok((r.rows || []).every(x => x.why && x.pm && !PRIV.test(JSON.stringify(x))), 'each row: the lead, the PM, why — no customer phone', r.rows);
  fs.mkdirSync('/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/pmlsa', { recursive: true });
  try { fs.writeFileSync('/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/pmlsa/preview.json', JSON.stringify(r)); } catch (e) {}
  r = await api('tok-o1', 'POST', { pmclean: '1' }, { op: 'apply', keys });
  const c1x = item('LI-c1'), la1 = (getKv('leads') || []).find(x => x.id === 'L-a1');
  ok(r.ok && r.done === 2 && !c1x.pm && !c1x.pmEmail && !c1x.hold && !c1x.autoAssignedAt && c1x.pmAutoCleared && c1x.pmAutoCleared.was.pm === 'Sam Pmtest', 'apply: the inbox lead\'s PM is cleared (the old values kept in pmAutoCleared.was)', { r, c1x });
  ok(la1 && !la1.pm && la1.pmAutoCleared && la1.pmAutoCleared.was.pmEmail === EM.pm2 && la1._fe && la1._fe.pm && la1._fe.pm.v === '' && la1.rev === 4, 'apply: the Leads-list lead too (stamped as a person\'s value, rev +1)', la1);
  ok(item('LI-c2').pm === 'Sam Pmtest' && item('LI-c4').pm === 'Sam Pmtest' && item('LI-c3').pm === 'Sam Pmtest', 'untouched: the admin\'s assignment, a PM\'s own lead, a closed lead', [item('LI-c2').pm, item('LI-c4').pm, item('LI-c3').pm]);
  ok((getKv('leads') || []).filter(x => x.id !== 'L-a1').every(x => x.pm === 'Tia Pmtwo'), 'untouched on the Leads list: own lead, office-given lead, won lead');
  const log = getKv(PL ? PL.LOG_KEY : 'gc_pm_autoclean') || {};
  ok(log.runs && log.runs.length === 1 && log.runs[0].items.length === 2 && log.runs[0].by === 'Ann Owner', 'each change logged (gc_pm_autoclean — archive, never purge)', log);
  ok(!SMS.length && !MAIL.length, 'nothing is sent by the cleanup', SMS.length);
  r = await api('tok-o1', 'GET', { pmclean: '1' });
  ok(r.ok && r.rows.length === 0 && r.last && r.last.n === 2, 'preview again: nothing left; the last run is shown for undo', r);
  /* someone gives L-a1 to a PM meanwhile → undo leaves it */
  setKv('leads', getKv('leads').map(x => x.id === 'L-a1' ? Object.assign({}, x, { pm: 'Sam Pmtest', pmEmail: EM.pm, assignedBy: 'Ann Owner' }) : x));
  r = await api('tok-o1', 'POST', { pmclean: '1' }, { op: 'undo' });
  ok(r.ok && r.undone === 1 && item('LI-c1').pm === 'Sam Pmtest' && item('LI-c1').autoAssignedAt && item('LI-c1').hold && !item('LI-c1').pmAutoCleared && item('LI-c1').pmAutoClearedWas, 'undo: puts back what nobody changed since', { r, c1: item('LI-c1') });
  ok((getKv('leads') || []).find(x => x.id === 'L-a1').pm === 'Sam Pmtest', 'undo: a lead someone assigned since keeps the new PM');
  ok((((getKv(PL ? PL.LOG_KEY : 'gc_pm_autoclean') || {}).runs || [])[0] || {}).undoneAt, 'the run is marked undone (kept in the log)');
  r = await api('tok-o1', 'POST', { pmclean: '1' }, { op: 'undo' });
  ok(r.__code === 400, 'nothing more to undo', r);

  console.log('5. a number is added → the mark clears, the To-Do closes');
  world(); T = CALL + H; setKv('gc_lead_inbox', [lsaLead('LI-p1')]); await LR.tick();
  ok(item('LI-p1').noPhone && task('LSANOPH_LI-p1') && !task('LSANOPH_LI-p1').done, 'marked, To-Do open', item('LI-p1').noPhone);
  r = await api('tok-pm', 'POST', { lsaphone: '1' }, { leadId: 'LI-p1', phone: '901-555-7005' });
  ok(r.__code === 403, 'a PM cannot add it here (the office / an admin / the Marketing Manager)', r);
  r = await api('tok-mm', 'POST', { lsaphone: '1' }, { leadId: 'LI-p1', phone: '901-555-70' });
  ok(r.__code === 400, 'not 10 digits → refused', r);
  r = await api('tok-mm', 'POST', { lsaphone: '1' }, { leadId: 'LI-p1', phone: '901-555-7005' });
  const p1 = item('LI-p1');
  ok(r.ok && r.cleared && !p1.noPhone && p1.noPhoneWas && p1.noPhoneWas.length === 1 && p1.contact.phone === '9015557005', 'the Marketing Manager adds the number → the mark clears (kept in noPhoneWas)', { r, p1 });
  ok(task('LSANOPH_LI-p1').done === true, 'the To-Do closes', task('LSANOPH_LI-p1'));
  ok(!p1.pm && !SMS.length, 'a normal unassigned lead; nobody texted', { pm: p1.pm, sms: SMS.length });
  /* a number arriving another way (Google's sync) → the next tick clears it */
  setKv('gc_lead_inbox', [lsaLead('LI-p2')]); T += 600e3; await LR.tick();
  setKv('gc_lead_inbox', inbox().map(x => x.id === 'LI-p2' ? Object.assign({}, x, { contact: Object.assign({}, x.contact, { phone: '(901) 555-7006' }) }) : x)); T += 600e3; await LR.tick();
  ok(!item('LI-p2').noPhone && task('LSANOPH_LI-p2') && task('LSANOPH_LI-p2').done, 'a number from Google\'s sync → the next tick clears it and closes the To-Do', item('LI-p2'));
  r = await api('tok-o1', 'GET', { lsaleads: '1' });
  ok(r.ok && r.items.some(x => x.id === 'LI-p2' && !x.noPhone), 'the 📞 Google calls list knows the flag', r.items && r.items.map(x => [x.id, x.noPhone]));

  console.log('6. the Marketing Manager no longer assigns; the turn text says the office / an admin assigns');
  world(); T = CALL; setKv('gc_lead_inbox', [lsaLead('LI-m1', { contact: { name: 'Zelda Quixote', phone: '(901) 555-7001' } })]);
  r = await api('tok-mm', 'POST', { lsaassign: '1' }, { leadId: 'LI-m1', pmEmail: EM.pm });
  ok(r.__code === 403 && !item('LI-m1').pm, 'in the CRM: the Marketing Manager cannot give a lead to a PM', r);
  T = CALL + 25 * H; SMS.length = 0; await LR.tick();
  const mt = (toPh(MMC)[0] || {}).Body || '';
  ok(/Your turn: rate/.test(mt) && !/To assign it reply/.test(mt) && /office or an admin assigns it/.test(mt), 'his 24 h turn no longer offers "reply <code> <name>"', mt);
  r = await txt(MMC, SA._lsaCode('LI-m1') + ' Sam');
  ok(r && r.refused && !item('LI-m1').pm, 'by text: "<code> Sam" → refused, nothing changed', { r, pm: item('LI-m1').pm });

  console.log('7. the CRM side (index.html)');
  const html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
  ok(html.includes('/* __GC_PATCH_PMLSA__ */'), 'index.html carries patch PMLSA');
  ok(/Remove automatic PM assignments/.test(html) && /pmclean=1/.test(html), '⚙ Settings → 🧹 Remove automatic PM assignments (preview / apply / undo via texts?pmclean)');
  ok(/Not a good lead — no phone number/.test(html) && /lsaphone=1/.test(html), '📞 Google calls: the "⚠ Not a good lead — no phone number" chip + add the number');
  const seg = (html.split('/* __GC_PATCH_PMLSA__ */')[1] || '').split('</script>')[0];
  ok(seg && !/\b(alert|confirm|prompt)\s*\(/.test(seg) && !/#0f1d2f|#241968|#1b1640|navy/i.test(seg), 'the new UI: no alert / confirm / prompt, no navy', seg.length);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(1); });
