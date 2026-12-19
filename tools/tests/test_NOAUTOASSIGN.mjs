// test_NOAUTOASSIGN.mjs — owner decision (PMJAN): leads are NOT auto-assigned to anyone by default — not the 48-hour auto-assign to the
// head estimator / senior PM (TEXTRULES 2, switch lead_auto48) and not the 5 PM lead auto-assign (lead_auto_assign). An unclaimed lead
// stays unassigned and stays in the 🙋 Unclaimed leads queue (PMs / APMs / estimators claim it); the office's lead ladder is unchanged.
// Both stay admin switches (⚡ Automations): ON again → they assign as before. Made-up people; Supabase / Twilio / Resend mocked.
// PMTEXTONLY (owner 12/18) replaced part of this: "Lead estimator gets auto assigned after 48 hours to jobs admin didn't set estimator
// or pm for … If no lead estimator no one gets assigned" (_lib/roleassign.js rule C / D). BEFORE: a 49 h lead always stayed with nobody.
// AFTER: a COMMERCIAL one goes to the Lead Estimator role (the one person with the Estimator role) with ONE "Nobody assigned this lead in 48 h" text
// (owner 12/19: "Just commercial [for] 48 hours. Residential jobs go to unassigned where anyone can get it" — a residential one stays in 🙋 Unclaimed);
// with nobody in that role it still stays with nobody, in the 🙋 queue, no text (the original checks, kept). The two old switches stay retired.
// Usage: node tools/tests/test_NOAUTOASSIGN.mjs
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.join(HERE, '..', '..', 'netlify', 'functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-noauto', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1', CLAIM_LEAD_ALERTS: '0' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'SMS_ALERTS_OFF', 'TWILIO_FROM_ALERTS', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'LEAD_AUTO48', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'APPR_PING_OFF'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }

const KV = new Map(), SMS = [], MAIL = [];
const EM = { o1: 'ann.owner@grayco-cs.com', o2: 'ben.owner@grayco-cs.com', pat: 'pat@grayco-cs.com', off: 'olive@grayco-cs.com', est: 'eddie@grayco-cs.com' };
let STAFF = { [EM.o1]: ['admin', 'Ann Owner'], [EM.o2]: ['admin', 'Ben Owner'], [EM.off]: ['office', 'Olive Office'], [EM.pat]: ['Project Manager', 'Pat Miller'], [EM.est]: ['Estimator', 'Eddie Est'] };
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') return J(200, Object.keys(STAFF).map(x => ({ email: x, role: STAFF[x][0], active: true, name: STAFF[x][1] })));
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
  if (u.host === 'api.twilio.com') { const p = Object.fromEntries(new URLSearchParams(init.body)); SMS.push(p); return J(201, { sid: 'SM' + SMS.length }); }
  if (u.host === 'api.resend.com') { try { MAIL.push(JSON.parse(init.body)); } catch (e) {} return J(200, { id: 'm' + MAIL.length }); }
  return J(404, {});
};
function s(v){ return v == null ? '' : String(v); }
const AUTO = require(path.join(SRC, '_lib/automations.js'));
const DEFAULTS = AUTO.defaults();
let AUTO_ON = Object.assign({}, DEFAULTS, { staff_text_alerts: true });
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ON : null, put: async () => true });
const ST = require(path.join(SRC, '_lib/stafftext.js'));
const SA = require(path.join(SRC, '_lib/smsalert.js'));
const BI = require(path.join(SRC, 'bid-inbox.js'));
const LQ = require(path.join(SRC, '_lib/leadqueue.js'));
const ESTR = require(path.join(SRC, '_lib/estimator.js'));
const SQ = require(path.join(SRC, '_lib/staffquiet.js'));
let T = Date.parse('2026-12-10T16:00:00Z');   /* Thu 10:00 AM Central */
const clock = () => T;
SA._D.now = clock; BI._now = clock; ST._D.now = clock;
SQ.settings = async () => Object.assign({}, SQ.DEF);
const U = {
  ann: { id: 'u-ann', name: 'Ann Owner', email: EM.o1, role: 'Admin', title: 'Owner 1', cell: '9015552001', active: true },
  ben: { id: 'u-ben', name: 'Ben Owner', email: EM.o2, role: 'Admin', title: 'Owner 2', cell: '9015552002', active: true },
  off: { id: 'u-off', name: 'Olive Office', email: EM.off, role: 'Office', cell: '9015552004', active: true },
  pat: { id: 'u-pat', name: 'Pat Miller', email: EM.pat, role: 'Project Manager', title: 'Senior Project Manager', cell: '9015552003', active: true },
  est: { id: 'u-est', name: 'Eddie Est', email: EM.est, role: 'Estimator', title: 'Senior Estimator', cell: '9015552005', active: true } };
const USERS = [U.ann, U.ben, U.off, U.pat, U.est];
const iso = ms => new Date(ms).toISOString(), H = 3600e3;
const item = id => (getKv('gc_lead_inbox') || []).find(x => x.id === id);
const nobody = x => !!x && !x.pm && !x.pmEmail && !x.estimator && !x.estimatorEmail && !x.apm && !x.assignee && !x.assigneeEmail && !x.auto48 && !(x.hold && x.hold.state === 'auto');
/* noLeadEst: nobody in the Lead Estimator role (Eddie moved to PM, owner 12/18 "If no lead estimator no one gets assigned") */
function fresh(noLeadEst){ KV.clear(); SMS.length = 0; MAIL.length = 0; ESTR._reset && ESTR._reset(); ST._reset();
  const est2 = Object.assign({}, U.est, noLeadEst ? { role: 'Project Manager', title: 'Project Manager' } : {}); STAFF[EM.est] = [noLeadEst ? 'Project Manager' : 'Estimator', 'Eddie Est'];
  setKv('users', USERS.map(u => u === U.est ? est2 : u)); setKv('leads', []); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', []); }
const web = (id, o) => Object.assign({ id, title: 'Roof leak at ' + id, source: 'Website', origin: 'website', websiteLead: true, type: 'Residential', status: 'new', receivedAt: iso(T), contact: { name: 'Sam Sample ' + id, phone: '9015550101' } }, o || {});
/* the one lead the clock may still give at 5 PM (LEADSADM autoOk): a commercial lead held for the lead estimator, 24 h old */
const held = (id, o) => web(id, Object.assign({ type: 'Commercial', title: 'Office build-out at ' + id, receivedAt: iso(T - 30 * H), hold: { state: 'held', name: 'Eddie Est', email: EM.est, field: 'estimator', autoEst: true, label: 'Lead estimator', k: 'autoest', until: iso(Date.parse('2026-12-10T23:00:00Z')), at: iso(T - 30 * H) } }, o || {}));

(async () => {
  console.log('0. the defaults');
  ok(DEFAULTS.lead_auto_assign === false, '"5 PM lead auto-assign" (lead_auto_assign) is OFF by default', DEFAULTS.lead_auto_assign);
  ok(DEFAULTS.lead_auto48 === false, '"48-hour auto-assign to the head estimator" (lead_auto48) is OFF by default', DEFAULTS.lead_auto48);
  ok(!!AUTO.LIST.find(a => a.key === 'lead_auto48') && !!AUTO.LIST.find(a => a.key === 'lead_auto_assign'), 'both are still switches an admin can turn on (⚡ Automations)');

  console.log('1. rule D: nobody holds the Lead Estimator role → an unclaimed lead older than 48 hours stays unassigned and in the 🙋 queue');
  fresh(true); T = Date.parse('2026-12-10T16:00:00Z');
  setKv('gc_lead_inbox', [web('LI-a1', { receivedAt: iso(T - 49 * H) })]);
  let r = await BI._lib.releaseHolds([]);
  let a1 = item('LI-a1');
  ok(nobody(a1), '49 h old, nobody has it → still nobody (no head estimator / senior PM)', { a1, auto48: r.auto48 });
  ok(!!(a1 && a1.lq && a1.lq.queuedAt) && LQ.queueOf(getKv('gc_lead_inbox'), []).some(x => s(x.id) === 'LI-a1' || s(x.inboxId) === 'LI-a1' || /LI-a1|a1/.test(JSON.stringify(x))), 'it is in the 🙋 Unclaimed leads queue (PMs / APMs / estimators can claim it)', { lq: a1 && a1.lq, q: LQ.queueOf(getKv('gc_lead_inbox'), []) });
  ok(!SMS.some(x => /yours|assigned/i.test(String(x.Body))), 'no "now yours" assign text to anyone', SMS);

  console.log('1b. rule C (PMTEXTONLY, owner 12/18 + 12/19 commercial only): someone holds the Lead Estimator role → the 49 h COMMERCIAL lead is his, ONE text');
  fresh(); T = Date.parse('2026-12-10T16:00:00Z');
  setKv('gc_lead_inbox', [web('LI-c1', { type: 'Commercial', receivedAt: iso(T - 49 * H) })]);
  r = await BI._lib.releaseHolds([]);
  const c1 = item('LI-c1'), toEst = SMS.filter(x => x.To === '+1' + U.est.cell);
  ok(c1 && c1.estimator === 'Eddie Est' && c1.estimatorEmail === EM.est && !c1.pm && !c1.pmEmail, 'the 49 h lead goes to the Lead Estimator (Eddie, the one Estimator) — no PM set', c1);
  ok(toEst.length === 1 && /^GrayCo: Nobody assigned this lead in 48 h — it's yours: Sam Sample LI-c1 · \(901\) 555-0101 · CRM: https:\/\/crm\.grayco-cs\.com\/#leads&lead=/.test(toEst[0].Body), 'he gets ONE text: "Nobody assigned this lead in 48 h — it\'s yours" with the number and the CRM link', toEst);
  ok(SMS.length === toEst.length, 'nobody else is texted (no PM, no Owner)', SMS.map(x => x.To));
  r = await BI._lib.releaseHolds([]);
  ok(SMS.length === 1 && item('LI-c1').estimator === 'Eddie Est', 'the next run changes nothing and texts nobody again', SMS.length);

  console.log('1c. owner 12/19 ("Residential jobs go to unassigned where anyone can get it"): a RESIDENTIAL lead 49 h unassigned never goes to the Lead Estimator');
  fresh(); T = Date.parse('2026-12-10T16:00:00Z');
  setKv('gc_lead_inbox', [web('LI-r1', { type: 'Residential', receivedAt: iso(T - 49 * H) })]);
  r = await BI._lib.releaseHolds([]);
  const r1 = item('LI-r1');
  ok(nobody(r1), 'a 49 h residential lead stays with nobody — even with a Lead Estimator in the role', r1);
  ok(!SMS.some(x => x.To === '+1' + U.est.cell) && !SMS.some(x => /yours|assigned/i.test(String(x.Body))), 'no Lead Estimator text, no "now yours" text to anyone', SMS);
  ok(!!(r1 && r1.lq && r1.lq.queuedAt) && LQ.queueOf(getKv('gc_lead_inbox'), []).some(x => /LI-r1/.test(JSON.stringify(x))), 'it is in the 🙋 Unclaimed leads queue (anyone can claim it)', { lq: r1 && r1.lq, q: LQ.queueOf(getKv('gc_lead_inbox'), []) });
  T += 3 * H; r = await BI._lib.releaseHolds([]);
  ok(nobody(item('LI-r1')) && !SMS.some(x => x.To === '+1' + U.est.cell), '3 h later (51 h) still nobody, still no text', SMS.length);

  console.log('2. a held lead past 5 PM stays unassigned');
  fresh(); T = Date.parse('2026-12-10T16:00:00Z');
  setKv('gc_lead_inbox', [held('LI-h1'), web('LI-w1')]);
  T = Date.parse('2026-12-10T23:01:00Z');   /* 5:01 PM Central */
  r = await BI._lib.releaseHolds([]);
  const h1 = item('LI-h1'), w1 = item('LI-w1');
  ok(nobody(h1) && h1.hold && h1.hold.state === 'held', '5:01 PM: the commercial lead held for the lead estimator is not given to him — it stays "Suggested"', { h1, r: r.dflt });
  ok(nobody(w1), '5:01 PM: the website lead nobody has stays unassigned', w1);

  console.log('3. NOAUTO2 (owner 12/17: "No one gets auto assigned now"): a stored ON no longer assigns — both switches are retired (no Lead Estimator, so rule C cannot take it)');
  AUTO_ON = Object.assign({}, AUTO_ON, { lead_auto48: true, lead_auto_assign: true }); AUTO._t.reset();
  fresh(true); T = Date.parse('2026-12-10T16:00:00Z');
  setKv('gc_lead_inbox', [web('LI-b1', { receivedAt: iso(T - 49 * H) })]);
  r = await BI._lib.releaseHolds([]);
  const b1 = item('LI-b1');
  ok(nobody(b1), 'lead_auto48 stored ON → the 49 h lead still goes to nobody (retired)', { b1, r: r.auto48 });
  fresh(); T = Date.parse('2026-12-10T16:00:00Z');
  setKv('gc_lead_inbox', [held('LI-h2')]);
  T = Date.parse('2026-12-10T23:01:00Z');
  r = await BI._lib.releaseHolds([]);
  const h2 = item('LI-h2');
  ok(nobody(h2), 'lead_auto_assign stored ON → the held lead still goes to nobody at 5 PM (retired)', { h2 });

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(1); });
