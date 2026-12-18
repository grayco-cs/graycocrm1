// test_HELDREASSIGN_fn.mjs [worktree] — patch LEADWATCH (owner 11/19: "I need to make sure all my leads don't get ignored, get sent to PM etc.").
// patch HELDREASSIGN (owner 12/15): a lead text held for staff quiet hours goes at 7 AM only if that person is still on the lead.
//      8. the PM's free reply → the lead's / job's notes + "Saved to <name> notes. Open: <job or lead>"; "not a good lead" → the bad path
//   6. nobody outside GrayCo is texted except the switched customer texts (qualify ask, "a PM will reach out shortly")
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-leadwatch', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1400) : '')); } }

const KV = new Map(), SMS = [], MAIL = [], ALL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', off: 'olive@grayco-cs.com', est: 'eddie@grayco-cs.com' };
const STAFF = { [EM.o1]: ['admin', 'Ann Owner'], [EM.o2]: ['admin', 'Ben Owner'], [EM.off]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'], [EM.est]: ['Estimator', 'Eddie Est'] };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') { const row = x => ({ email: x, role: STAFF[x][0], active: true, name: STAFF[x][1] }); return J(200, Object.keys(STAFF).map(row)); }
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at }); return J(200, [{ key }]); }
      if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach(b => KV.set(b.key, { value: b.value, updated_at: b.updated_at || new Date().toISOString() })); return J(201, null); }
    }
    return J(200, []);
  }
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); ALL.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
let AUTO_ON = Object.assign(AUTO.defaults(), { staff_text_alerts: true });   /* the real defaults (lead_auto_assign ON, NOCUSTTEXT: no customer texts) */
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const LW = require(path.join(SRC, '_lib/lead-watch.js'));
const LH = require(path.join(SRC, '_lib/lead-hold.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
let T = Date.now(); const clock = () => T;
SA._D.now = clock; BI._now = clock;
try { require(path.join(SRC, 'missed-call.js'))._now = clock; } catch (e) {}

const O1 = '9015552001', O2 = '9015552002', PAT = '9015552003', OFF = '9015552004', EST = '9015552005';
const CUST = ['9015557001', '9015557002', '9015557003', '9015557004', '9015557005', '9015557006'];
const USERS = [
  { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', cell: PAT, active: true, createdAt: '2022-01-01T12:00:00Z' },
  { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', title: 'Owner 2', cell: O2, active: true, createdAt: '2020-06-01T12:00:00Z' },
  { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', title: 'Owner 1', cell: O1, active: true, createdAt: '2019-01-01T12:00:00Z' },
  { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: OFF, active: true },
  { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', cell: EST, active: true }];
function world(){ KV.clear(); SMS.length = 0; MAIL.length = 0; setKv('users', USERS); setKv('leads', []); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', []); }
const H = 3600e3, iso = ms => new Date(ms).toISOString();
const THU10 = Date.parse('2026-11-19T16:00:00Z');   /* Thu 10:00 AM Central */
const toPh = d => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(d));
const custSms = () => ALL.filter(x => CUST.some(c => String(x.To).replace(/\D/g, '').endsWith(c)));
const staffPh = [O1, O2, PAT, OFF, EST];
const CUST_OK = /this is GrayCo Construction Services\. We (got|received) your request|A project manager will reach out to you shortly\./;   /* CUSTTEXT2: the qualify ask and the GOOD text are the only customer texts */
const custOther = () => custSms().filter(x => !CUST_OK.test(x.Body));
const web = (id, n, o) => Object.assign({ id, name: 'Website lead — Cus Tomer' + n, source: 'Website (grayco-cs.com)', origin: 'website', websiteLead: true, stage: 'New Lead', contactName: 'Cus Tomer' + n,
  phone: '(901) 555-' + CUST[n].slice(-4), createdAt: iso(T), leadKind: 'Residential', said: { message: 'Roof leak over the kitchen' } }, o || {});
const strip = () => { const st = getKv('gc_sms_alerts_state') || {}; Object.keys(st.held || {}).forEach(e => (st.held[e] || []).forEach(x => { if (/Cus Tomer1\b/.test(x.text || '')) delete x.asgLead; })); setKv('gc_sms_alerts_state', st); };
(async () => {
  world(); T = Date.parse('2026-12-15T00:19:00Z');   /* Mon 6:19 PM Central — Pat (an employee) is in quiet hours */
  /* PMTEXTONLY (owner 12/18): a PM gets his lead text only when the lead's record shows the office / an admin assigned it — BEFORE the
     fixture had no "assigned by"; AFTER it carries Ann's record (what her CRM save stamps: assignedBy) */
  const L1 = web('W1', 1, { pm: 'Pat Miller', pmEmail: EM.pat, assignedBy: 'Ann Owner' }), L2 = web('W2', 2, { pm: 'Pat Miller', pmEmail: EM.pat, assignedBy: 'Ann Owner' }), L3 = web('W3', 3, { pm: 'Pat Miller', pmEmail: EM.pat, assignedBy: 'Ann Owner' });
  setKv('leads', [L1, L2, L3]);
  for (const L of [L1, L2, L3]) await SA.pmLeadText({ name: 'Pat Miller', email: EM.pat }, L, { by: 'Ann Owner' });
  const st0 = getKv('gc_sms_alerts_state') || {}, h0 = (st0.held || {})[EM.pat] || [];
  ok(!toPh(PAT).length && h0.length === 3 && h0.every(x => x.asgLead), '6:19 PM: three lead texts to Pat are held for 7 AM (each knows its lead)', h0.map(x => [x.asgLead, x.kind]));
  strip();   /* W1 as a text held before this release (no asgLead — only lsa.leadId) */
  /* the owner meant himself: W1 and W3 go to Ann; W2 stays Pat's */
  setKv('leads', [Object.assign({}, L1, { pm: 'Ann Owner', pmEmail: EM.o1 }), L2, Object.assign({}, L3, { pm: 'Ann Owner', pmEmail: '' })]);
  T = Date.parse('2026-12-15T13:10:00Z');   /* Tue 7:10 AM Central */
  const r = await SA.flushHeld();
  const bodies = toPh(PAT).map(x => x.Body).join(' | ');
  ok(/Cus Tomer2/.test(bodies), '7:10 AM: the lead still Pat\'s goes to Pat', bodies);
  ok(!/Cus Tomer1\b/.test(bodies), 'a lead given to someone else overnight (a text held before this release) is NOT sent to Pat', bodies);
  ok(!/Cus Tomer3/.test(bodies), 'reassigned by name only (no e-mail on the lead) → NOT sent to Pat', bodies);
  ok(r && r.dropped === 2, 'two held texts dropped', r);
  ok(!toPh(O1).some(x => /Cus Tomer1\b|Cus Tomer3/.test(x.Body)), 'nothing extra is sent to the new person by the 7 AM run (their own assignment text is the CRM\'s, as before)');
  const st1 = getKv('gc_sms_alerts_state') || {};
  ok(!((st1.held || {})[EM.pat] || []).length, 'nothing left held for Pat');
  /* a lead not found → the old behavior (sent) */
  world(); T = Date.parse('2026-12-15T00:19:00Z'); const L4 = web('W4', 4, { pm: 'Pat Miller', pmEmail: EM.pat, assignedBy: 'Ann Owner' });   /* PMTEXTONLY: Ann's record, as above */ setKv('leads', [L4]);
  await SA.pmLeadText({ name: 'Pat Miller', email: EM.pat }, L4, { by: 'Ann Owner' }); setKv('leads', []);
  T = Date.parse('2026-12-15T13:10:00Z'); await SA.flushHeld();
  ok(toPh(PAT).some(x => /Cus Tomer4/.test(x.Body)), 'a held text whose lead is not found goes as before', toPh(PAT).map(x => x.Body));
  console.log('\n' + (fail ? 'FAIL' : 'PASS') + ' HELDREASSIGN ' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack); process.exit(1); });
