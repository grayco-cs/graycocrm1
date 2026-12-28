/* The made-up GrayCo of the Google-lead tests (people of every role, a fake database, fake texts, mail and phone notifications).
   Made-up people, numbers and links only; nothing leaves the computer. Used by test_LSASENDNOPH_fn.mjs. */
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-pmtextonly', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'LEAD_INTAKE_ALERTS', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'WEBSITE_AUTO_REPLY', 'LSA_DEFAULT_PM_EMAIL',
  'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'LEAD_ADMINS', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'ESTMAIL_OFF'].forEach(k => delete process.env[k]);
const cnt = { pass: 0, fail: 0 };
function ok(c, m, i){ if (c) { cnt.pass++; console.log('  ok   ' + m); } else { cnt.fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1600) : '')); } }

const PUSH = [];   /* phone notifications asked for: { to, title, body, url } */
const KV = new Map(), SMS = [], MAIL = [], CALLS = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pm: 'sam.pmtest@grayco-cs.com', off: 'olive@grayco-cs.com', apm: 'abby.apm@grayco-cs.com', est: 'eli.est@grayco-cs.com', sup: 'sid.super@grayco-cs.com', fld: 'fay.field@grayco-cs.com', pm2: 'pia.pmtwo@grayco-cs.com', mm: 'mkt.person@example.test' };
const USERS_BY_TOKEN = { 'tok-o1': EM.o1, 'tok-o2': EM.o2, 'tok-pm': EM.pm, 'tok-off': EM.off, 'tok-mm': EM.mm, 'tok-apm': EM.apm, 'tok-est': EM.est, 'tok-sup': EM.sup, 'tok-fld': EM.fld, 'tok-pm2': EM.pm2 };
const W = { mm: true };   /* W.mm = false: nobody has the Marketing Manager role */
const STAFF = () => Object.assign({ [EM.o1]: { role: 'admin', name: 'Ann Owner', active: true }, [EM.o2]: { role: 'admin', name: 'Ben Owner', active: true }, [EM.off]: { role: 'office', name: 'Olive Office', active: true },
  [EM.pm]: { role: 'Project Manager', name: 'Sam Pmtest', active: true }, [EM.pm2]: { role: 'Project Manager', name: 'Pia Pmtwo', active: true }, [EM.apm]: { role: 'Assistant Project Manager', name: 'Abby Apm', active: true }, [EM.est]: { role: 'Estimator', name: 'Eli Est', active: true },
  [EM.sup]: { role: 'Superintendent', name: 'Sid Super', active: true }, [EM.fld]: { role: 'Field', name: 'Fay Field', active: true } }, W.mm ? { [EM.mm]: { role: 'staff', name: 'Mark Eting', active: false, profile: 'marketing', mkt_active: true } } : {});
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
let T = Date.now(); const clock = () => T, setT = v => { T = v; };
const SPU = require(path.join(SRC, '_lib/staffpush.js')); SPU.send = async (to, p) => { PUSH.push(Object.assign({ to: [].concat(to), at: T }, p)); return { sent: 1, to: [].concat(to) }; };
const IB = require(path.join(SRC, '_lib/apprinbox.js')); IB.D.now = clock;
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
  { id: 'u-pm2', name: 'Pia Pmtwo', email: EM.pm2, role: 'Project Manager', cell: '9015552005', active: true }, { id: 'u-apm', name: 'Abby Apm', email: EM.apm, role: 'Assistant Project Manager', active: true },
  { id: 'u-est', name: 'Eli Est', email: EM.est, role: 'Estimator', cell: '9015552006', active: true }, { id: 'u-sup', name: 'Sid Super', email: EM.sup, role: 'Superintendent', cell: '9015552007', active: true },
  { id: 'u-fld', name: 'Fay Field', email: EM.fld, role: 'Field', cell: '9015552008', active: true }];
const MMU = { id: 'u-mm', name: 'Mark Eting', email: EM.mm, role: 'marketing', profile: 'marketing', cell: MMC, active: true };
function world(){
  KV.clear(); SMS.length = 0; MAIL.length = 0; CALLS.length = 0;
  setKv('users', W.mm ? USERS.concat([MMU]) : USERS); PUSH.length = 0;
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
const pmTexts = () => toPh(PMC).map(x => x.Body);
const cards = () => (getKv('gc_appr_cards') || []).filter(c => c && c.kind === 'lsa_unassigned');
const waiting = () => cards().filter(c => c.status === 'waiting');
const REC = 'RE' + 'a'.repeat(32);
export { require, path, WT, SRC, W, cnt, ok, EM, KV, SMS, MAIL, PUSH, setKv, getKv, SA, LR, TX, BI, IB, setT, clock, O1, O2, PMC, OFF, MMC, USERS, world, iso, H, CALL, lsaLead, autoPm, stampBy, bidLead, webLead, inbox, item, toPh, tasks, bells, api, alerts, tick, ticks, pmTexts, cards, waiting, REC };
