/* patch APPRTRUST — server tests: node tools/tests/test_APPRTRUST_fn.mjs [build-dir]
   Made-up people, jobs and customers; a mocked cloud; nothing leaves the machine (Resend / Twilio are only counted).
   Owner 12/16: "I want PMs to do their own approvals and if they click something it doesn't need an approval. Approvals are mainly for
   anything that is automatic … until we … automatic it because we trust it … we're in testing mode all month."
   A. routing of each kind (_lib/apprtrust.js): Super → APM → PM, APM → PM, estimator → PM, who set it → PM, office, admins; an admin who is
      the job's PM gets the PM cards; the "For: Super → APM → PM" line
   B. the $ limits: change orders / POs up to $10,000 → the PM; over → an admin; over the job budget → an admin; a super's field limit $500
   C. click = no card (except the owner's list: own-lead claim, budgets, payroll, money out, security, legal, prices, ad spend, the Jan-1 welcome)
   D. trust stats + the 💡 suggestion threshold (≥ 20 approvals, ≥ 95 % unchanged, ≥ 14 days) — never flips by itself
   E. testing mode: customer kinds stay "Ask each time" until the go-live end date; internal / sub kinds follow the switch
   F. escalation: super → end of day → APM; APM → 1 business day → PM; PM → 1 business day → 👀 watch (no text); office → 24 h → admins
   G. portal.js: a click runs at once (no card); an Automatic kind runs (no card) with ↩ Undo while held; the chain approves; a PM who is not
      on the job is refused; the office takes step 'office'; 🤝 Trust switches are the admin ROLE's only; AUTOAPPROVE never touches them
   I. owner 12/16 (later): proposals → the estimator while bidding / the PM once sold, a person's own finish = no card; an automatic invoice →
      the job's PM (never the office) until that PM turns on Automatic in HIS Trust; each PM's own Ask / Automatic per action, may let the
      office / admins act on his cards; only admins change everyone's; marketing → the Marketing Manager, the admins too after 3 days;
      proposal maker + approval escalation are ON */
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-key-test', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1', CRM_URL: 'https://crm.test' });
delete process.env.PORTAL_MAIL_OFF; delete process.env.OWNER_EMAILS;

const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const KV = {}, SENT = [];
let tick = 0;
const res = (status, body) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
globalThis.fetch = async (url, o) => {
  o = o || {}; url = String(url); const m = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (/api\.resend\.com/.test(url)) { SENT.push(JSON.parse(o.body)); return res(200, { id: 'em_' + SENT.length }); }
  if (/twilio/.test(url)) { SENT.push({ sms: true }); return res(201, {}); }
  const u = new URL(url);
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = { key: x.key, value: x.value, updated_at: new Date(Date.UTC(2030, 0, 1) + (++tick)).toISOString() }; }); return res(201, []); }
    const k = decodeURIComponent(u.searchParams.get('key') || '');
    const keys = k.startsWith('in.') ? k.slice(3).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [k.replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x]).map(x => KV[x]));
  }
  return res(m === 'POST' ? 201 : 200, []);
};
const set = (k, v) => { KV[k] = { key: k, value: v, updated_at: new Date(Date.UTC(2030, 0, 1) + (++tick)).toISOString() }; };
const get = k => { const v = KV[k] && KV[k].value; return typeof v === 'string' ? JSON.parse(v) : v; };

const T = require(FN + '/_lib/apprtrust.js');
const DOM = '@grayco-cs.com';
const USERS = [
  { id: 'u1', name: 'Demo Owner', email: 'owner.demo' + DOM, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Office Demo', email: 'office.demo' + DOM, role: 'Office Admin', active: true },
  { id: 'u3', name: 'Demo PM', email: 'pm.demo' + DOM, role: 'Project Manager', active: true },
  { id: 'u4', name: 'Demo Estimator', email: 'est.demo' + DOM, role: 'Estimator', active: true },
  { id: 'u5', name: 'Demo Apm', email: 'apm.demo' + DOM, role: 'Assistant Project Manager', active: true },
  { id: 'u6', name: 'Demo Super', email: 'super.demo' + DOM, role: 'Superintendent', active: true },
  { id: 'u7', name: 'Other Pm', email: 'pm2.demo' + DOM, role: 'Project Manager', active: true },
  { id: 'u8', name: 'Demo Marketer', email: 'mm.demo' + DOM, role: 'Marketing Manager', active: true }];
const J1 = { id: 'J1', name: 'Sample Chapel', client: 'Pat Sample', clientEmail: 'pat@sample-customer.test', address: '1 Sample Ln', pm: 'Demo PM', apm: 'Demo Apm', superintendent: 'Demo Super', estimator: 'Demo Estimator', status: 'Active', budget: 50000 };
const J2 = { id: 'J2', name: 'Sample Kitchen', client: 'Lee Sample', clientEmail: 'lee@sample-customer.test', address: '2 Sample Ln', pm: 'Demo Owner', status: 'Active' };   /* an admin is the PM, no APM / super */
const J3 = { id: 'J3', name: 'Sample Porch', client: 'Kim Sample', clientEmail: 'kim@sample-customer.test', address: '3 Sample Ln', pm: '', status: 'Active' };                /* no one on it */
const J4 = { id: 'J4', name: 'Sample Deck', client: 'Ash Sample', clientEmail: 'ash@sample-customer.test', address: '4 Sample Ln', pm: 'Demo PM', apm: 'Demo Apm', status: 'Active' };   /* APM, no super */
const NOW = Date.parse('2026-12-16T16:00:00Z'), JAN = Date.parse('2027-02-01T06:00:00Z'), FEB = Date.parse('2027-02-10T16:00:00Z');
const ctx = (job, o) => Object.assign({ job, users: USERS, cfg: null, nowMs: NOW, janEndMs: JAN }, o || {});
const roles = p => p.chain.map(c => c.role).join('>');

/* ── A. routing ── */
{
  let p = T.plan({ kind: 'daily_log', pid: 'J1' }, ctx(J1));
  ok('A1 a field card on a job with super + APM + PM → Super first; chain Super → APM → PM', p.level === 'super' && roles(p) === 'super>apm>pm' && p.holder.name === 'Demo Super' && p.say === 'For: Super → APM → PM' && p.steps[0] === 'pm', p);
  p = T.plan({ kind: 'daily_log', pid: 'J4' }, ctx(J4));
  ok('A2 no super on the job → the field card goes straight to the APM (APM → PM)', roles(p) === 'apm>pm' && p.holder.name === 'Demo Apm', p);
  p = T.plan({ kind: 'appt_confirm', pid: 'J1' }, ctx(J1));
  ok('A3 a PM-level card (customer message) with an APM → the APM first, the PM after (For: APM → PM)', roles(p) === 'apm>pm' && p.holder.role === 'apm' && p.say === 'For: APM → PM', p);
  p = T.plan({ kind: 'appt_confirm', pid: 'J2', pm: 'Demo Owner' }, ctx(J2));
  ok('A4 an admin who is the job\'s PM, no APM → he gets the PM card (by the assignment, not the role)', roles(p) === 'pm' && p.holder.email === 'owner.demo' + DOM && p.steps[0] === 'pm', p);
  p = T.plan({ kind: 'appt_confirm', pid: 'J3' }, ctx(J3));
  ok('A5 no one on the job → the office first (step office), the admins after', p.steps[0] === 'office' && !p.chain.length && /Office/.test(p.say), p);
  p = T.plan({ kind: 'bid_invite', pid: 'J1' }, ctx(J1));
  ok('A6 bid / estimate items → the estimator, then the PM', roles(p) === 'estimator>pm' && p.holder.name === 'Demo Estimator', p);
  p = T.plan({ kind: 'p10', pid: 'J1', meta: { setBy: 'est.demo' + DOM } }, ctx(J1));
  ok('A7 RESBIDS P10 posting → whoever set P10, then the PM', roles(p) === 'setter>pm' && p.holder.email === 'est.demo' + DOM, p);
  p = T.plan({ kind: 'drive_public', pid: 'J1' }, ctx(J1));
  ok('A8 office kinds (Drive link to make public) → the office', p.level === 'office' && p.steps[0] === 'office', p);
  for (const k of ['sched_revision', 'sub_coi_expired', 'sub_sched_change', 'sub_invoice', 'supplier_order', 'cneeds_remind', 'thank_you', 'kickoff', 'customer_welcome']) {
    const q = T.plan({ kind: k, pid: 'J4' }, ctx(J4)); if (!(q.level === 'pm' && roles(q) === 'apm>pm')) { ok('A9 ' + k + ' → the job\'s PM (APM first)', false, q); }
  }
  ok('A9 PM-level kinds (schedule revision, COI reminder, sub schedule change, sub bill, supplier order, we-need reminder, thank-you, kickoff, welcome) → APM → PM', true);
  for (const k of ['lead_unassigned', 'sub_doc_request', 'contact_update', 'dup_merge']) { const q = T.plan({ kind: k, pid: 'J1' }, ctx(J1)); if (q.steps[0] !== 'office') ok('A10 ' + k + ' → the office', false, q); }
  ok('A10 unassigned leads, COI / W-9 requests, contact updates, duplicate merges → the office', true);
  const cfg = T.cfgOf({ route: { appt_confirm: 'office' } });
  p = T.plan({ kind: 'appt_confirm', pid: 'J1' }, ctx(J1, { cfg }));
  ok('A11 the route is an admin setting per kind (appointment notice → office)', p.steps[0] === 'office', p);
}
/* ── B. limits ── */
{
  let p = T.plan({ kind: 'sign_change_order', pid: 'J1', meta: { amount: 9500 } }, ctx(J1));
  ok('B1 a change order of $9,500 → the PM (APM first, within the PM\'s limit)', p.steps[0] === 'pm' && roles(p) === 'apm>pm' && !p.limit, p);
  p = T.plan({ kind: 'sign_change_order', pid: 'J1', meta: { amount: 10000 } }, ctx(J1));
  ok('B2 exactly $10,000 → still the PM', p.steps[0] === 'pm', p);
  p = T.plan({ kind: 'sign_change_order', pid: 'J1', meta: { amount: 10001 } }, ctx(J1));
  ok('B3 over $10,000 → an admin ("over the PM limit")', p.steps[0] === 'admin' && p.limit === 'over_limit' && /PM limit/.test(p.why), p);
  p = T.plan({ kind: 'sign_change_order', pid: 'J1', meta: { amount: 4000, committed: 47000 } }, ctx(J1));
  ok('B4 a $4,000 change order that puts the job over its budget → an admin ("over the job budget")', p.steps[0] === 'admin' && p.limit === 'over_budget', p);
  p = T.plan({ kind: 'supplier_po', pid: 'J1', meta: { amount: 12000 } }, ctx(J1));
  ok('B5 a $12,000 PO → an admin (PO limit, default $10,000)', p.steps[0] === 'admin' && p.limit === 'over_limit', p);
  p = T.plan({ kind: 'supplier_po', pid: 'J1', meta: { amount: 12000 } }, ctx(J1, { cfg: { limits: { po: 15000 } } }));
  ok('B6 the PO limit is its own admin setting ($15,000 → the PM)', p.steps[0] === 'pm', p);
  p = T.plan({ kind: 'sign_change_order', pid: 'J1', meta: { amount: 12000 } }, ctx(J1, { cfg: { limits: { po: 15000 } } }));
  ok('B7 … and does not move the change-order limit ($12,000 CO still → admin)', p.steps[0] === 'admin', p);
  p = T.plan({ kind: 'material_request', pid: 'J1', meta: { amount: 300 } }, ctx(J1));
  ok('B8 a $300 material request → the super (field limit $500)', p.holder && p.holder.role === 'super', p);
  p = T.plan({ kind: 'material_request', pid: 'J1', meta: { amount: 900 } }, ctx(J1));
  ok('B9 a $900 material request → over the field limit → APM / PM (never the super)', p.limit === 'field_over' && roles(p) === 'apm>pm', p);
  p = T.plan({ kind: 'appt_confirm', pid: 'J1' }, ctx(J1, { cfg: { route: { appt_confirm: 'super' } } }));
  ok('B10 a customer message is never a super card by default (appointment notice → APM / PM)', T.def('appt_confirm').level === 'pm' && ['customer'].includes(T.def('appt_confirm').aud), T.def('appt_confirm'));
  const c2 = T.cleanSet({ limits: { co: 20000, field: 0 } }, null, { name: 'Demo Owner' }, NOW, JAN);
  ok('B11 limits change with a log line; 0 is refused', c2.cfg.limits.co === 20000 && c2.cfg.limits.field === 500 && c2.changes.length === 1 && c2.errors.length === 1, c2);
}
/* ── C. click = no card ── */
{
  const click = { name: 'Demo PM', email: 'pm.demo' + DOM };
  let p = T.plan({ kind: 'portal_docs', pid: 'J1', clickBy: click }, ctx(J1));
  ok('C1 a person\'s own send (new-papers notice) → runs at once, no card', p.direct === 'click', p);
  for (const k of ['document', 'walkthrough_sign', 'msg_reply', 'preq_reply', 'supplier_po']) { const q = T.plan({ kind: k, pid: 'J1', clickBy: click, meta: { amount: 100 } }, ctx(J1)); if (q.direct !== 'click') ok('C2 ' + k, false, q); }
  ok('C2 clicks: library paper, walkthrough to sign, Messages reply, portal-request reply, supplier PO → no card', true);
  const keepers = { own_lead_claim: 'own_lead', job_budget: 'budget', payroll_run: 'payroll', refund: 'money_out', staff_access: 'security', price_change: 'price', ad_budget: 'ads' };
  const bad = Object.keys(keepers).map(k => [k, T.plan({ kind: k, pid: 'J1', clickBy: click }, ctx(J1))]).filter(([k, q]) => q.direct || q.keep !== keepers[k]);
  ok('C3 still a card even after a click: own-lead claim, budgets, payroll, money out, security, prices, ad spend', !bad.length, bad);
  ok('C3b a contract the PM / estimator finished and sent himself → no card (owner 12/16: a finished contract goes into the portal)', T.plan({ kind: 'contract', pid: 'J1', clickBy: click }, ctx(J1)).direct === 'click');
  p = T.plan({ kind: 'portal_link', pid: 'J1', clickBy: click, meta: { welcomeAppr: true } }, ctx(J1));
  ok('C4 the until-Jan-1 welcome / portal invite stays an admin / office card (data-entry rule)', p.keep === 'golive' && !p.direct, p);
  p = T.plan({ kind: 'supplier_po', pid: 'J1', clickBy: click, meta: { amount: 25000 } }, ctx(J1));
  ok('C5 a PM\'s own $25,000 PO click → still an admin card (over the PO limit)', !p.direct && p.steps[0] === 'admin', p);
  p = T.plan({ kind: 'portal_docs', pid: 'J1' }, ctx(J1));
  ok('C6 the same kind made by the automation (no click) → a card', !p.direct && p.steps[0] === 'pm', p);
}
/* ── D. trust stats + suggestion ── */
{
  const day = 864e5, list = [];
  for (let i = 0; i < 25; i++) list.push({ id: 'x' + i, kind: 'sub_coi_expired', status: 'sent', approvals: [{ at: new Date(NOW - (i * 0.7 + 1) * day).toISOString(), role: 'pm' }], ...(i === 3 ? { editedBy: 'Demo PM' } : {}), ...(i === 7 ? { status: 'rejected', rejectedAt: new Date(NOW - 5 * day).toISOString(), approvals: [] } : {}) });
  list.push({ id: 'auto1', kind: 'sub_coi_expired', status: 'sent', trustAuto: { at: '' }, approvals: [{ at: new Date(NOW - day).toISOString(), role: 'auto', auto: true }] });
  list.push({ id: 'old', kind: 'sub_coi_expired', status: 'sent', approvals: [{ at: new Date(NOW - 45 * day).toISOString(), role: 'pm' }] });
  const st = T.stats(list, NOW, 30).sub_coi_expired;
  ok('D1 approvals vs edits vs declines in the last 30 days (automatic runs and older ones not counted)', st.approved === 23 && st.edited === 1 && st.declined === 1 && st.total === 25, st);
  ok('D2 the line: "Approved 23 of 25 without changes (92%) in the last 30 days"', /^Approved 23 of 25 without changes \(92%\) in the last 30 days/.test(T.statLine(st, 30)), T.statLine(st, 30));
  ok('D3 92 % → no 💡 suggestion (needs ≥ 95 %)', T.suggest(st) === false);
  const good = []; for (let i = 0; i < 21; i++) good.push({ id: 'g' + i, kind: 'sub_coi_expired', status: 'sent', approvals: [{ at: new Date(NOW - (i * 0.8 + 0.5) * day).toISOString(), role: 'pm' }] });
  const sg = T.stats(good, NOW, 30).sub_coi_expired;
  ok('D4 21 approvals, 100 %, over 16 days → 💡 suggest Automatic', T.suggest(sg) === true && sg.spanDays >= 14, sg);
  const short = good.map((x, i) => Object.assign({}, x, { approvals: [{ at: new Date(NOW - (i * 0.3 + 0.5) * day).toISOString(), role: 'pm' }] }));
  ok('D5 the same in only 6 days → no suggestion (needs ≥ 14 days)', T.suggest(T.stats(short, NOW, 30).sub_coi_expired) === false);
  ok('D6 19 approvals → no suggestion (needs ≥ 20)', T.suggest(T.stats(good.slice(0, 19), NOW, 30).sub_coi_expired) === false);
  const rows = T.rows(good, null, NOW, JAN), r = rows.find(x => x.kind === 'sub_coi_expired');
  ok('D7 a Trust row per automatic kind: mode Ask, the suggestion chip, never flipped by itself', r.mode === 'ask' && r.suggest === true && !r.set && rows.length > 30, r);
}
/* ── E. testing mode ── */
{
  const cfg = T.cfgOf({ mode: { appt_confirm: { mode: 'auto', at: 'x', by: 'y' }, sub_coi_expired: { mode: 'auto', at: 'x', by: 'y' } } });
  ok('E1 before the go-live end date a customer kind stays "Ask each time" even if switched', T.modeOf('appt_confirm', cfg, NOW, JAN) === 'ask');
  ok('E2 a sub kind follows its switch (Automatic)', T.modeOf('sub_coi_expired', cfg, NOW, JAN) === 'auto');
  ok('E3 after the end date the customer kind follows its switch', T.modeOf('appt_confirm', cfg, FEB, JAN) === 'auto');
  const c = T.cleanSet({ mode: { appt_confirm: 'auto', sub_coi_expired: 'auto' } }, null, { name: 'Demo Owner', email: 'owner.demo' + DOM }, NOW, JAN);
  ok('E4 an admin cannot switch a customer kind to Automatic in testing mode (said why); the sub kind switches with date + who', !c.cfg.mode.appt_confirm && c.cfg.mode.sub_coi_expired.mode === 'auto' && c.cfg.mode.sub_coi_expired.by === 'Demo Owner' && /testing mode/.test(c.errors[0]), c);
  ok('E5 a kept kind (payroll) is never Automatic', T.modeOf('payroll_run', T.cfgOf({ mode: { payroll_run: { mode: 'auto' } } }), FEB, JAN) === 'ask');
  const p = T.plan({ kind: 'sub_coi_expired', pid: 'J1' }, ctx(J1, { cfg }));
  ok('E6 an Automatic kind → runs with no card (direct auto)', p.direct === 'auto', p);
}
/* ── F. escalation ── */
{
  const CT = (s) => Date.parse(s);
  const mk = (role, since) => { const p = T.plan({ kind: 'daily_log', pid: 'J1' }, ctx(J1)); const it = { id: 'e' + role, kind: 'daily_log', status: 'waiting', createdAt: since }; T.apply(it, p, since); if (role !== 'super') { it.holder = Object.assign({}, it.chain.find(c => c.role === role)); } return it; };
  const s1 = mk('super', '2026-12-16T15:00:00Z');   /* 9 AM Central Wednesday */
  ok('F1 a super card before 6 PM stays with the super', T.escalate(s1, CT('2026-12-16T23:30:00Z')) === null && s1.holder.role === 'super');
  const c1 = T.escalate(s1, CT('2026-12-17T00:05:00Z'));
  ok('F2 not handled by 6 PM → the APM (logged)', c1 && c1.to === 'apm' && s1.holder.role === 'apm' && /end of the day/.test(s1.log.slice(-1)[0].what), s1);
  ok('F3 an APM card: not before 1 business day', T.escalate(s1, CT('2026-12-17T20:00:00Z')) === null);
  const c2 = T.escalate(s1, CT('2026-12-18T00:10:00Z'));
  ok('F4 after 1 business day → the PM', c2 && c2.to === 'pm' && s1.holder.role === 'pm', s1.holder);
  const fri = mk('pm', '2026-12-18T22:00:00Z');   /* Friday afternoon */
  ok('F5 a PM card from Friday is not due on the weekend', T.escalate(fri, CT('2026-12-20T22:00:00Z')) === null);
  const c3 = T.escalate(fri, CT('2026-12-21T22:30:00Z'));
  ok('F6 … Monday after → the 👀 watch list (no text), card stays with the PM', c3 && c3.to === 'watch' && fri.watch && fri.holder.role === 'pm' && /no text/.test(fri.log.slice(-1)[0].what), fri);
  ok('F7 the watch list does not repeat', T.escalate(fri, CT('2026-12-28T22:30:00Z')) === null);
  const of = { id: 'o1', kind: 'drive_public', status: 'waiting', step: 'office', steps: ['office'], officeSince: '2026-12-16T15:00:00Z', createdAt: '2026-12-16T15:00:00Z' };
  const c4 = T.escalate(of, CT('2026-12-17T15:30:00Z'));
  ok('F8 an office card after 24 h → the admins', c4 && of.step === 'admin', of);
}

/* ── I. owner 12/16 (later) ── */
{
  const BID = Object.assign({}, J1, { id: 'J5', status: 'Bidding' });
  let p = T.plan({ kind: 'proposal_send', pid: 'J5' }, ctx(BID));
  ok('I1 a proposal on a job still bidding → the estimator, then the PM (never office / admin)', roles(p) === 'estimator>pm' && p.holder.name === 'Demo Estimator' && p.steps[0] === 'pm', p);
  p = T.plan({ kind: 'proposal_send', pid: 'J1' }, ctx(J1));
  ok('I2 the same on a sold (active) job → the PM side (APM → PM)', roles(p) === 'apm>pm' && p.steps[0] === 'pm', p);
  p = T.plan({ kind: 'proposal_send', pid: 'J5', clickBy: { name: 'Demo Estimator', email: 'est.demo' + DOM } }, ctx(BID));
  ok('I3 an estimator finishing the estimate himself → no card (a click)', p.direct === 'click' && !p.keep, p);
  p = T.plan({ kind: 'invoice', pid: 'J1', meta: { amount: 8000 } }, ctx(J1));
  ok('I4 an automatic invoice → the job\'s PM side (APM → PM), not the office, not an admin', p.steps[0] === 'pm' && roles(p) === 'apm>pm' && !p.keep && !p.direct, p);
  const c1 = T.cleanSet({ pm: { email: 'pm.demo' + DOM, mode: { invoice: 'auto' } } }, null, { name: 'Demo PM', email: 'pm.demo' + DOM }, NOW, JAN, { admin: false });
  ok('I5 a PM\'s own Automatic for invoices is refused in testing mode (customer kind, said why)', !(c1.cfg.pm['pm.demo' + DOM] || { mode: {} }).mode.invoice && /testing mode/.test(c1.errors[0] || ''), c1);
  const c2 = T.cleanSet({ pm: { email: 'pm.demo' + DOM, mode: { invoice: 'auto' } } }, null, { name: 'Demo PM', email: 'pm.demo' + DOM }, FEB, JAN, { admin: false });
  ok('I6 after testing mode the PM turns on Automatic for his invoices (logged, his name)', c2.cfg.pm['pm.demo' + DOM].mode.invoice.mode === 'auto' && c2.changes[0].by === 'Demo PM', c2);
  p = T.plan({ kind: 'invoice', pid: 'J1' }, ctx(J1, { cfg: c2.cfg, nowMs: FEB }));
  ok('I7 … then his own job\'s automatic invoice runs with no card', p.direct === 'auto', p);
  p = T.plan({ kind: 'invoice', pid: 'J2' }, ctx(J2, { cfg: c2.cfg, nowMs: FEB }));
  ok('I8 … another PM\'s job still asks (each PM decides for his own jobs)', !p.direct, p);
  const co = T.cfgOf({ mode: { sub_coi_expired: { mode: 'auto' } }, pm: { ['pm.demo' + DOM]: { mode: { sub_coi_expired: { mode: 'ask' } } } } });
  ok('I9 a PM\'s own "Ask each time" wins over the company\'s Automatic on his jobs', T.plan({ kind: 'sub_coi_expired', pid: 'J1' }, ctx(J1, { cfg: co })).direct === '' && T.plan({ kind: 'sub_coi_expired', pid: 'J2' }, ctx(J2, { cfg: co })).direct === 'auto');
  const c3 = T.cleanSet({ pm: { email: 'pm.demo' + DOM, office: true } }, null, { name: 'Other Pm', email: 'pm2.demo' + DOM }, NOW, JAN, { admin: false });
  ok('I10 a PM cannot change another PM\'s settings', !c3.changes.length && /only your own/.test(c3.errors[0]), c3);
  const c4 = T.cleanSet({ pm: { email: 'pm.demo' + DOM, office: true } }, null, { name: 'Demo Owner', email: 'owner.demo' + DOM }, NOW, JAN, { admin: true });
  ok('I11 an admin may change anyone\'s', c4.cfg.pm['pm.demo' + DOM].office === true, c4);
  ok('I12 a non-admin cannot change the company settings', /Only an admin/.test(T.cleanSet({ mode: { sub_coi_expired: 'auto' } }, null, { name: 'Demo PM' }, NOW, JAN, { admin: false }).errors[0]));
  p = T.plan({ kind: 'appt_confirm', pid: 'J1' }, ctx(J1, { cfg: c4.cfg }));
  ok('I13 the PM let the office act on his cards → the card says so (officeMay)', p.officeMay === true && p.steps[0] === 'pm', p);
  p = T.plan({ kind: 'social_post' }, ctx(null));
  ok('I14 a marketing card → the Marketing Manager (admin step, mmOk), "For: Marketing Manager → admins (after 3 days)"', p.level === 'marketing' && p.mmOk && p.holder && p.holder.email === 'mm.demo' + DOM && p.steps[0] === 'admin' && /after 3 days/.test(p.say), p);
  p = T.plan({ kind: 'mkt_spend', meta: { amount: 300 } }, ctx(null));
  ok('I15 an ad spend suggestion is the Marketing Manager\'s (not kept for the admins)', !p.keep && p.level === 'marketing', p);
  p = T.plan({ kind: 'social_post' }, ctx(null, { users: USERS.filter(u => !/marketing/i.test(u.role)) }));
  ok('I16 no Marketing Manager on staff → the admins', p.steps[0] === 'admin' && !p.mmOk && p.say === 'For: Admins', p);
  const mi = { id: 'm1', kind: 'social_post', status: 'waiting', createdAt: '2026-12-14T15:00:00Z' }; T.apply(mi, T.plan({ kind: 'social_post' }, ctx(null)), '2026-12-14T15:00:00Z');
  ok('I17 2 days on the Marketing Manager → stays with him', T.escalate(mi, Date.parse('2026-12-16T15:00:00Z')) === null && !mi.mmEsc);
  const e = T.escalate(mi, Date.parse('2026-12-17T15:30:00Z'));
  ok('I18 3 days → the admins too (send back or do it), a calm log line', e && e.to === 'admin' && mi.mmEsc && /admins can do it now too/.test(mi.log.slice(-1)[0].what) && !/urgent|overdue|alert|!/i.test(mi.log.slice(-1)[0].what), mi);
  const AU = require(FN + '/_lib/automations.js');
  const reg = (AU.REGISTRY || AU.registry || AU.LIST || []);
  const row = k => (Array.isArray(reg) ? reg : []).find(r => (Array.isArray(r) ? r[0] : r.key) === k);
  const onOf = r => Array.isArray(r) ? !!r[4] : !!(r && (r.defaultOn || r.on));
  ok('I19 the proposal maker and approval escalation are ON by default', row('proposal_maker') && row('approval_escalation') && onOf(row('proposal_maker')) && onOf(row('approval_escalation')), { pm: row('proposal_maker'), ae: row('approval_escalation'), keys: Object.keys(AU) });
}

/* ── G. portal.js ── */
const esc8 = require(FN + '/approval-escalate.js');   /* installs the data-entry guard first, like production */
const portal = require(FN + '/portal.js'), C = portal._core;
const AA = require(FN + '/_lib/autoappr.js');
const PZ = require(FN + '/_lib/pause.js');
const P = (o) => ({ email: o + DOM });
const WHO = { admin: { email: 'owner.demo' + DOM, role: 'admin', name: 'Demo Owner' }, office: { email: 'office.demo' + DOM, role: 'office', name: 'Office Demo' }, pm: { email: 'pm.demo' + DOM, role: 'staff', name: 'Demo PM' },
  apm: { email: 'apm.demo' + DOM, role: 'staff', name: 'Demo Apm' }, sup: { email: 'super.demo' + DOM, role: 'staff', name: 'Demo Super' }, pm2: { email: 'pm2.demo' + DOM, role: 'staff', name: 'Other Pm' } };
function seed(){
  for (const k of Object.keys(KV)) delete KV[k]; SENT.length = 0;
  set('users', USERS); set('projects', [J1, J2, J3, J4]);
  set('gc_automation_pause', { on: false }); PZ.reset();
  set('gc_approval_queue', '[]');
}
const Q = () => get('gc_approval_queue') || [];
const qi = id => Q().find(x => x.id === id);
const act = (who, body) => C.approvalAction(body, who);
const pmJ1 = { name: 'Demo PM', email: 'pm.demo' + DOM };
const mail = (id, kind, pid, extra) => Object.assign({ id, kind, pid, jobName: 'Sample', pm: pid === 'J2' ? { name: 'Demo Owner', email: 'owner.demo' + DOM } : pid === 'J3' ? null : pmJ1, to: 'pat@sample-customer.test', subject: 'Sample', html: '<p>Sample</p>', meta: {} }, extra || {});
{
  seed();
  await C.queueApproval(mail('aq1', 'appt_confirm', 'J1'));
  let x = qi('aq1');
  ok('G1 an automatic card on J1 → waits on the APM first, chain APM → PM, "For: APM → PM"', x && x.status === 'waiting' && x.holder && x.holder.role === 'apm' && x.chainSay === 'For: APM → PM' && x.pm === 'Demo PM', x);
  let r = await act(WHO.pm2, { op: 'approve', id: 'aq1' });
  ok('G2 a PM who is not on the job is refused', r.status === 403 && qi('aq1').status === 'waiting', r.out);
  r = await act(WHO.apm, { op: 'approve', id: 'aq1', noSend: true });
  x = qi('aq1');
  ok('G3 the job\'s APM approves it (role apm), final at the PM step', r.status === 200 && x.status !== 'waiting' && x.approvals.some(a => a.role === 'apm'), { out: r.out, st: x && x.status, ap: x && x.approvals });
  await C.queueApproval(mail('aq2', 'daily_log', 'J1', { channel: 'crm', to: '' }));
  x = qi('aq2');
  ok('G4 a field card → the super holds it (Super → APM → PM)', x.holder && x.holder.role === 'super' && x.chainSay === 'For: Super → APM → PM', x);
  r = await act(WHO.sup, { op: 'approve', id: 'aq2', noSend: true });
  ok('G5 the super approves his field card', r.status === 200 && qi('aq2').approvals.some(a => a.role === 'super'), r.out);
  await C.queueApproval(mail('aq3', 'daily_log', 'J1', { channel: 'crm', to: '' }));
  r = await act(WHO.apm, { op: 'approve', id: 'aq3', noSend: true });
  ok('G6 the APM sees and may approve the super\'s card too ("APMs get super and PM approvals")', r.status === 200, r.out);
  await C.queueApproval(mail('aq4', 'appt_confirm', 'J3'));
  x = qi('aq4');
  ok('G7 no one on the job → step office', x.step === 'office', x);
  r = await act(WHO.pm, { op: 'approve', id: 'aq4', noSend: true });
  ok('G8 a PM cannot take an office card on a job he is not on', r.status === 403, r.out);
  r = await act(WHO.office, { op: 'approve', id: 'aq4', noSend: true });
  ok('G9 the office takes step office', r.status === 200, r.out);
  await C.queueApproval(mail('aq5', 'appt_confirm', 'J2'));
  x = qi('aq5');
  ok('G10 an admin who is the job\'s PM (no APM) holds the card himself', x.holder && x.holder.email === 'owner.demo' + DOM && x.holder.role === 'pm', x);
  await C.queueApproval(mail('aq6', 'sign_change_order', 'J1', { meta: { amount: 15000 } }));
  x = qi('aq6');
  ok('G11 a $15,000 change order → the admins\' step (not the PM)', x.step === 'admin' && x.trust.limit === 'over_limit', x);
  r = await act(WHO.pm, { op: 'approve', id: 'aq6', noSend: true });
  ok('G12 the PM cannot approve it', r.status === 403, r.out);

  /* a click → no card */
  const before = SENT.length;
  await C.queueApproval(mail('aq7', 'portal_docs', 'J1', { clickBy: { name: 'Demo PM', email: 'pm.demo' + DOM } }));
  x = qi('aq7');
  ok('G13 a PM\'s own click → not left waiting (sent, or held only by data-entry mode / quiet hours), recorded who + when', x && x.status !== 'waiting' && x.byClick && x.byClick.name === 'Demo PM' && !x.autoApproved && x.approvals.some(a => a.click === true && a.by === 'Demo PM'), x);
  ok('G14 … and it went through the normal send path (data-entry mode / go-live still decide)', x.status === 'sent' ? SENT.length > before : x.status === 'scheduled', { st: x.status, sent: SENT.length - before });
  /* trust: admin only */
  r = await act(WHO.pm, { op: 'trust_set', set: { mode: { sub_coi_expired: 'auto' } } });
  ok('G15 only the admin ROLE switches 🤝 Trust (a PM is refused)', r.status === 403);
  r = await act(WHO.office, { op: 'trust_set', set: { mode: { sub_coi_expired: 'auto' } } });
  ok('G16 the office is refused too', r.status === 403);
  r = await act(WHO.admin, { op: 'trust_set', set: { mode: { sub_coi_expired: 'auto', appt_confirm: 'auto' } } });
  const tc = get('gc_appr_trust');
  ok('G17 an admin switches a sub kind to Automatic (date + who saved); a customer kind is refused in testing mode', r.status === 200 && tc.mode.sub_coi_expired.mode === 'auto' && tc.mode.sub_coi_expired.by === 'Demo Owner' && !tc.mode.appt_confirm && r.out.errors.length === 1, { out: r.out, tc });
  r = await act(WHO.pm, { op: 'trust_cfg' });
  const row = r.out.rows.find(x => x.kind === 'sub_coi_expired');
  ok('G18 staff may read the Trust rows (mode, who switched, testing mode on)', r.status === 200 && row.mode === 'auto' && row.set.by === 'Demo Owner' && r.out.testing === true, row);
  await C.queueApproval(mail('aq8', 'sub_coi_expired', 'J1', { to: 'sub@sample-sub.test' }));
  x = qi('aq8');
  ok('G19 the next Automatic kind runs with no card, logged (trustAuto)', x && x.status !== 'waiting' && x.trustAuto && x.trustRun && !x.autoApproved, x);
  if (x.status === 'scheduled') {
    r = await act(WHO.pm, { op: 'trust_undo', id: 'aq8' });
    ok('G20 ↩ Undo while it is held → back on ✅ Approvals, waiting for a person', r.status === 200 && qi('aq8').status === 'waiting' && qi('aq8').undone, r.out);
  } else {
    r = await act(WHO.pm, { op: 'trust_undo', id: 'aq8' });
    ok('G20 ↩ Undo after it went out → "It already went out"', r.status === 409 && /already went out/.test(r.out.error), r.out);
  }
  await C.queueApproval(mail('aq9', 'appt_confirm', 'J1'));
  ok('G21 a customer kind in testing mode → still a card', qi('aq9').status === 'waiting');
  /* AUTOAPPROVE never touches a click / a trusted run */
  ok('G22 AUTOAPPROVE: a click / an Automatic run is "trust" (never the 24 h rule); a card left on Ask keeps its own rules', AA.excluded({ kind: 'sub_coi_expired', byClick: { name: 'x' } }) === 'trust' && AA.excluded({ kind: 'sub_coi_expired', trustAuto: { at: 'x' } }) === 'trust' && AA.excluded({ kind: 'thank_you' }) === 'review');
  /* the sweep */
  const list = Q(); const it = list.find(z => z.id === 'aq9'); it.holderSince = '2026-12-10T15:00:00Z'; set('gc_approval_queue', JSON.stringify(list));
  const sw = await C.trustSweep({ now: '2026-12-16T16:00:00Z' });
  ok('G23 the 15-min sweep moves an APM card left 1 business day → the PM', sw.ok && sw.moved.some(m => m.id === 'aq9' && m.to === 'pm') && qi('aq9').holder.role === 'pm', sw);
  const src = fs.readFileSync(FN + '/approval-escalate.js', 'utf8');
  ok('G24 approval-escalate.js runs the sweep', /trustSweep\(/.test(src));
}
/* ── J. portal.js — per-PM settings, invoices, proposals, marketing ── */
{
  seed();
  await C.queueApproval(mail('in1', 'invoice', 'J1', { meta: { invoiceId: 'INV1', amount: 8000 } }));
  let x = qi('in1');
  ok('J1 an automatic invoice card → waits on the job\'s people (APM → PM), not the office', x && x.status === 'waiting' && x.step === 'pm' && x.holder && x.holder.role === 'apm' && !x.officeMay, x);
  let r = await act(WHO.office, { op: 'approve', id: 'in1', noSend: true });
  ok('J2 the office cannot approve it (the PM has not let the office act)', r.status === 403 && qi('in1').status === 'waiting', r.out);
  r = await act(WHO.pm2, { op: 'trust_set', set: { pm: { email: 'pm.demo' + DOM, office: true } } });
  ok('J3 another PM cannot change this PM\'s settings', r.status === 403);
  r = await act(WHO.pm, { op: 'trust_set', set: { pm: { email: 'pm.demo' + DOM, office: true } } });
  ok('J4 the PM lets the office act on his jobs (his own setting)', r.status === 200 && get('gc_appr_trust').pm['pm.demo' + DOM].office === true, r.out);
  r = await act(WHO.pm, { op: 'trust_set', set: { mode: { sub_coi_expired: 'auto' } } });
  ok('J5 … but he still cannot change the company setting', r.status === 403);
  await C.queueApproval(mail('in2', 'invoice', 'J1', { meta: { invoiceId: 'INV2', amount: 9000 } }));
  ok('J6 the next card on his job carries "the office may act"', qi('in2').officeMay === true, qi('in2'));
  r = await act(WHO.office, { op: 'approve', id: 'in2', noSend: true });
  ok('J7 … and the office may approve it now', r.status === 200, r.out);
  r = await act(WHO.pm, { op: 'trust_cfg' });
  ok('J8 the PM reads his own rows (mine) and settings (my); never another PM\'s', r.status === 200 && Array.isArray(r.out.mine) && r.out.my.office === true && Object.keys(r.out.cfg.pm).every(k => k === 'pm.demo' + DOM), r.out.cfg.pm);
  r = await act(WHO.admin, { op: 'trust_set', set: { pm: { email: 'pm2.demo' + DOM, admin: true } } });
  ok('J9 an admin sets another PM\'s settings', r.status === 200 && get('gc_appr_trust').pm['pm2.demo' + DOM].admin === true, r.out);
  await C.queueApproval(mail('pr1', 'proposal_send', 'J1', { clickBy: { name: 'Demo Estimator', email: 'est.demo' + DOM } }));
  ok('J10 a person\'s own finished proposal → no card (sent, or held by data-entry mode)', qi('pr1') && qi('pr1').status !== 'waiting' && qi('pr1').byClick, qi('pr1'));
  await C.queueApproval(mail('mk1', 'social_post', '', { pm: null, channel: 'crm', to: '' }));
  x = qi('mk1');
  ok('J11 a marketing card → the Marketing Manager holds it (admin step, mmOk)', x && x.holder && x.holder.role === 'marketing' && x.mmOk === true && x.step === 'admin', x);
  const src2 = fs.readFileSync(FN + '/portal-sign.js', 'utf8');
  ok('J12 portal-sign: a person\'s own send to sign is a click (the estimate maker\'s draft is not)', /clickBy:\s*body\.estin !== true/.test(src2));
}
/* the page copy is word for word the server copy */
ok('H1 apprtrust-core.js (the page) is a word-for-word copy of _lib/apprtrust.js', fs.existsSync(ROOT + '/apprtrust-core.js') && fs.readFileSync(ROOT + '/apprtrust-core.js', 'utf8') === fs.readFileSync(FN + '/_lib/apprtrust.js', 'utf8'));
const f = R.filter(x => !x).length;
console.log(`\n${R.length - f}/${R.length} passed`);
process.exit(f ? 1 : 0);
