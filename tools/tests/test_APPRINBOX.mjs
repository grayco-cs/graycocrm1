/* test_APPRINBOX.mjs [build-dir] [shot-dir] — patch APPRINBOX (owner 12/13: "Everything automated; people only review and approve").
   Made-up people (example.test), in-memory gc_kv, mocked approvals / sends; nothing leaves the machine.
   Server: the risk map (ad spend / payroll / money out / contracts = High), the Feb 1 rule never takes a customer-facing item (allowlist
   lead_good_text), subs wait, High never; the always-card customer messages (lead_good_text, customer_welcome); the card feed (addCard
   dedupe, status, resolve), role filtering (PM / office / crew — no amounts for crew), the router (batch only Low, High refused, others
   open), opt-in rules (never High, customer needs the extra tick, pause, daily cap, data-entry mode, the log), the page's approvals kept.
   Page: the inbox on desktop 1440 and phone 390 — one-tap Approve with a 5-second Undo (Undo = nothing sent), the batch summary with
   the welcome cards pre-selected, High opened one at a time, the #inbox=<key> deep link, no dialogs, no page errors. */
import { createRequire } from 'module';
import path from 'path'; import fs from 'fs';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const SHOTS = process.argv[3] || '';
const FN = path.join(ROOT, 'netlify/functions');
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-test'; process.env.CRM_URL = 'https://crm.test';
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 300) : '')); } };
globalThis.fetch = async () => ({ ok: false, status: 599, json: async () => ({}), text: async () => '' });   /* nothing real is ever called */

/* ── 1. the risk map ── */
const R = require(path.join(FN, '_lib/apprrisk.js'));
const lv = k => R.riskOf({ kind: k }).level;
console.log('risk map');
for (const k of ['lsa_budget', 'mkt_ad', 'ad_spend', 'payroll_run', 'sub_invoice', 'expense', 'check_sign', 'refund', 'contract', 'sign_contract', 'proposal_send', 'pricechg', 'contract_override', 'cost_review', 'offer_letter', 'portal_signup', 'legal_notice', 'staff_access'])
  ok(lv(k) === 'high', k + ' is High', lv(k));
for (const k of ['payment_reminder', 'final_reminder', 'appt_confirm', 'appt_reminder', 'lien_waiver', 'customer_welcome', 'lead_good_text', 'cc_link'])
  ok(lv(k) === 'low', k + ' is Low', lv(k));
for (const k of ['invoice', 'sign_co', 'checkup', 'lead_hold', 'supplier_po', 'estimate_followup'])
  ok(lv(k) === 'medium', k + ' is Medium', lv(k));
ok(R.riskOf({ kind: 'payment_reminder', risk: 'high' }).level === 'high', 'a card may RAISE its risk');
ok(R.riskOf({ kind: 'payroll_run', risk: 'low' }).level === 'high', 'a card can never LOWER a High kind');
ok(R.riskOf({ kind: 'anything', meta: { adSpend: true } }).level === 'high', 'meta.adSpend → High');
ok(fs.readFileSync(path.join(ROOT, 'apprrisk-core.js'), 'utf8') === fs.readFileSync(path.join(FN, '_lib/apprrisk.js'), 'utf8'), 'the page copy apprrisk-core.js is identical to the server file');

/* ── 2. the Feb 1 rule: OWNER DECISION — never customer-facing ── */
console.log('Feb 1 auto-approve rule');
const AA = require(path.join(FN, '_lib/autoappr.js'));
const cfg = AA.cfgOf({});
const made = '2027-02-03T15:00:00.000Z';   /* a Wednesday 9 AM Central */
const it = (kind, extra) => Object.assign({ id: 'x', kind, status: 'waiting', createdAt: made }, extra || {});
for (const k of ['invoice', 'appt_confirm', 'payment_reminder', 'customer_welcome', 'jan_welcome_appt', 'gcp_payapp_invoice', 'mkt_campaign', 'social_post', 'preq_reply', 'portal_publish', 'estimate_followup', 'claim_adjuster_followup', 'newsletter'])
  ok(AA.dueAt(it(k), cfg) === 0 && AA.excluded(it(k), cfg) !== '', k + ' (customer / GC / adjuster / public) never goes by itself', AA.excluded(it(k), cfg));
ok(AA.excluded(it('autoemail', { channel: 'email', to: 'someone@example.test' }), cfg) === 'customer', 'an unknown kind to an outside address counts as a customer (fail closed)');
ok(AA.dueAt(it('lead_good_text'), cfg) > Date.parse(made), 'lead_good_text (the explicit allowlist) still goes after 24 h from Feb 1');
ok(AA.dueAt(it('lead_good_text', { createdAt: '2027-01-20T15:00:00.000Z' }), cfg) === 0, '… but not a card made before Feb 1');
ok(AA.dueAt(it('lead_assign'), cfg) > 0 && AA.dueAt(it('announcement'), cfg) > 0, 'internal items (lead assignment, a staff announcement) keep the 24 h rule');
ok(AA.excluded(it('lien_waiver'), cfg) === 'outside', 'a sub e-mail waits by default (outside)');
ok(AA.excluded(it('lien_waiver'), AA.cfgOf({ exclude: { outside: false } })) === 'customer' || AA.excluded(it('lien_waiver'), AA.cfgOf({ exclude: { outside: false } })) === '', 'an admin may let sub e-mails go (exclude.outside off)');
ok(AA.excluded(it('check_sign'), cfg) !== '', 'High risk never goes by itself');
ok(!!AA.EXCL_LABEL.customer && !!AA.EXCL_LABEL.outside && !!AA.EXCL_LABEL.high, 'the reasons have words');
const OK4 = require(path.join(FN, '_lib/office-kinds.js'));
ok(OK4.isOfficeKind('lead_good_text') && OK4.isOfficeKind('customer_welcome'), 'the office can approve lead_good_text and customer_welcome cards');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok(html.includes('W._gcApprRisk.autoBlock(x, c)') && html.includes('"w9_reply","lead_good_text","customer_welcome","pay_draft","clockout_review","dup_review"]'), /* STALE: PAYREVIEW (owner 12/14) added pay_draft + clockout_review to both lists; NODUPES (12/17) dup_review */ 'the page copies of the rule and the office kinds match');

/* ── 3. the always-card customer messages ── */
console.log('always a card: lead_good_text, customer_welcome');
const portal = require(path.join(FN, 'portal.js'));
const AQ = [];
portal._core.kvListUpdate = async (key, f) => { const m = f(JSON.parse(JSON.stringify(AQ))); if (m && m.list) { AQ.length = 0; m.list.forEach(x => AQ.push(x)); } return { ok: true, result: m && m.result }; };
const GL = require(path.join(FN, '_lib/golive.js'));
ok(GL.alwaysCardOf('lead_good_text') === 'lead_good_text' && GL.alwaysCardOf('welcome_appt') === 'customer_welcome' && GL.alwaysCardOf('welcome_welcome') === 'customer_welcome', 'which kinds are always a card');
ok(GL.alwaysCardOf('lead_qualify_text') === '' && GL.alwaysCardOf('missed_call') === '', 'the missed-call text-back and the lead qualify text stay automatic');
await GL.januaryCard('sms', 'To=%2B15555550100&Body=Hi%2C+a+project+manager+will+reach+out', { kind: 'lead_good_text', key: 'L1', jobName: 'Test Lead' });
await GL.januaryCard('email', JSON.stringify({ to: ['cust@example.test'], subject: 'Welcome', html: '<p>Hi</p>' }), { kind: 'welcome_welcome', key: 'W1', jobName: 'Test Job' });
const lg = AQ.find(x => x.kind === 'lead_good_text'), cw = AQ.find(x => x.kind === 'customer_welcome');
ok(lg && lg.status === 'waiting' && lg.meta.autoCard === 'lead_good_text' && lg.meta.january === false && lg.meta.replay, 'the GOOD text becomes a waiting card with the message kept', lg && lg.meta);
ok(cw && cw.meta.preselect === true && R.riskOf(cw).level === 'low' && R.preselect(cw), 'the welcome becomes a Low, pre-selected card');
ok(AA.excluded(cw, cfg) === 'customer' && AA.excluded(Object.assign({}, lg, { createdAt: made }), cfg) === '', 'Feb 1 rule: the welcome card never goes by itself, the GOOD-text card may');
ok(/item\.meta\.january === true \|\| item\.meta\.autoCard/.test(fs.readFileSync(path.join(FN, 'portal.js'), 'utf8')) && /GL\.alwaysCardOf\(ac\.kind\)/.test(fs.readFileSync(path.join(FN, '_lib/pause.js'), 'utf8')), 'pause.js turns those sends into cards; an approved card is replayed as written');

/* ── 4. the feed, roles, the router, rules ── */
console.log('the inbox feed');
const IB = require(path.join(FN, '_lib/apprinbox.js'));
const KV = {}; let NOW = Date.parse('2026-12-14T16:00:00Z');
const APPROVALS = [], SENT = [], AUD = [];
let PAUSED = false;
const DOM = '@grayco-cs.com';   /* made-up staff addresses (the staff domain is how a staff address is recognised) */
const ADM = 'test-owner-a' + DOM, OFF = 'test-office-o' + DOM, PM = 'test-pm-p' + DOM, PM2 = 'test-pm-q' + DOM, CREW = 'test-crew-c' + DOM;
const USERS = [{ name: 'Owner A', email: ADM, role: 'Admin', payType: 'owner' }, { name: 'Office O', email: OFF, role: 'Office' }, { name: 'PM P', email: PM, role: 'Project Manager' }, { name: 'PM Q', email: PM2, role: 'Project Manager' }, { name: 'Crew C', email: CREW, role: 'Crew' }];
Object.assign(IB.D, {
  now: () => NOW,
  kvRead: async keys => { const o = {}; keys.forEach(k => { if (KV[k] !== undefined) o[k] = KV[k]; }); return o; },
  kvListRead: async k => ({ list: JSON.parse(JSON.stringify(Array.isArray(KV[k]) ? KV[k] : [])), at: '' }),
  kvListUpdate: async (k, f) => { const m = f(JSON.parse(JSON.stringify(Array.isArray(KV[k]) ? KV[k] : []))); if (m && m.list) KV[k] = m.list; return { ok: true, result: m && m.result }; },
  kvSet: async (k, v) => { KV[k] = JSON.parse(JSON.stringify(v)); },
  money: async () => [],
  approval: async (b, who) => { APPROVALS.push({ b, who: who.email }); return { status: 200, out: { ok: true } }; },
  ruleSend: async (id, ro) => { const x = KV.gc_approval_queue.find(y => y.id === id); if (!x || !ro.ok(x)) return { skipped: true }; x.status = 'sent'; SENT.push({ id, note: ro.note }); return { ok: true }; },
  paused: async () => PAUSED,
  audit: async rec => { AUD.push(rec); return { ok: true }; }
});
const sm = await import('module');
const ap2 = (id, kind, title, extra) => Object.assign({ id, kind, title, status: 'waiting', createdAt: new Date(NOW - 3 * 36e5).toISOString() }, extra || {});
KV.gc_approval_queue = [ap2('r1', 'payment_reminder', 'Reminder #2 — Smith'), ap2('w1', 'customer_welcome', '👋 Welcome — Jones', { meta: { autoCard: 'customer_welcome', preselect: true } }),
  ap2('c1', 'contract', '✍️ Contract — Lee'), ap2('i1', 'invoice', 'Invoice #12 — Kim')];
/* the gather (apprping) mocked: the existing routing, per person */
const box = () => {
  const q = KV.gc_approval_queue.filter(x => x.status === 'waiting').map(x => ({ key: 'ap2:' + x.id, title: x.title, sub: 'Job', raw: x }));
  const sub = { key: 'sub:S1', title: '👷 Sub invoice $4,200.00 from Acme', sub: 'Job', amt: 4200, raw: { kind: 'sub_invoice', createdAt: new Date(NOW - 864e5).toISOString() } };
  const b = { [ADM]: q.slice(), [OFF]: q.filter(x => OK4.isOfficeKind(x.raw)), [PM]: [sub], [CREW]: [] };
  return b;
};
IB.D.gather = async now => { const b = box(); const data = { users: USERS }; const ex = await IB.extraItems(data, now); ex.forEach(e => e.to.forEach(m => { (b[m] = b[m] || []).push(e.it); })); return { box: b, all: b, users: USERS }; };
const who = (email, admin) => ({ email, name: email.split('@')[0], admin: !!admin, role: admin ? 'admin' : 'staff' });

ok(IB.roleOf(who(ADM, true), USERS[0]) === 'admin' && IB.roleOf(who(OFF), USERS[1]) === 'office' && IB.roleOf(who(PM), USERS[2]) === 'pm' && IB.roleOf(who(CREW), USERS[4]) === 'crew', 'roles from the role text (never the name)');
ok(IB.roleOf(who('x@example.test'), { role: 'Assistant PM' }) === 'apm' && IB.roleOf(who('y@example.test'), { role: 'Estimator' }) === 'estsup' && IB.roleOf(who('z@example.test'), { role: 'Marketing' }) === 'marketing', 'APM, estimator / super, marketing');

let r = await IB.addCard({ key: 'po:J1:a', kind: 'supplier_po', title: 'PO to ABC Supply $1,234.50', roles: ['pm'], pmEmail: PM, onApprove: 'E-mails the PO to the supplier', amount: 1234.5 });
ok(r.ok && r.key === 'card:po:J1:a', 'addCard — one helper for server code');
await IB.addCard({ key: 'po:J1:a', kind: 'supplier_po', title: 'PO to ABC Supply (updated)', roles: ['pm'], pmEmail: PM });
ok(KV.gc_appr_cards.length === 1 && KV.gc_appr_cards[0].title === 'PO to ABC Supply (updated)', 'adding the same key again refreshes it (never a second card)');
await IB.addCard({ key: 'log:D1', kind: 'daily_log', title: 'Daily log — approve $ hours', emails: [CREW], amount: 99 });
await IB.addCard({ key: 'lsa:wk', kind: 'lsa_budget', title: 'Raise LSA budget', roles: ['admin'] });
ok(await IB.cardStatus('po:J1:a') === 'waiting', 'cardStatus');

const pmBox = await IB.inbox(who(PM));
ok(pmBox.role === 'pm' && pmBox.cards.some(c => c.key === 'card:po:J1:a') && pmBox.cards.some(c => c.key === 'sub:S1') && !pmBox.cards.some(c => c.key === 'ap2:c1'), 'a PM sees his own job items, not the owner\'s', pmBox.cards.map(c => c.key));
const pm2 = await IB.inbox(who(PM2));
ok(!pm2.cards.some(c => c.key === 'card:po:J1:a'), 'another PM does not get that job\'s PO card');
const crew = await IB.inbox(who(CREW));
ok(crew.cards.length === 1 && crew.cards[0].key === 'card:log:D1' && crew.cards[0].amount === undefined && !/\$\s?\d/.test(crew.cards[0].title), 'crew see only their own item, never an amount', crew.cards);
const offBox = await IB.inbox(who(OFF));
ok(offBox.cards.some(c => c.key === 'ap2:w1') && !offBox.cards.some(c => c.key === 'card:lsa:wk'), 'the office gets the customer cards, not ad spend');
const adm = await IB.inbox(who(ADM, true), { all: true });
const ck = k => adm.cards.concat(adm.all || []).find(c => c.key === k);
ok(ck('card:lsa:wk').risk === 'high' && ck('ap2:c1').risk === 'high' && ck('ap2:r1').risk === 'low' && ck('ap2:w1').preselect === true, 'risk on each card; the welcome is pre-selected');
ok(ck('sub:S1').act === 'open' && ck('sub:S1').risk === 'high' && ck('ap2:r1').act === 'server', 'a sub invoice opens its own screen (High); a queue item is approved here');
ok(adm.cards.every(c => c.onApprove && c.link), 'every card says what happens on approve and links to the real document');

const pv = await IB.batch(who(ADM, true), {});
ok(pv.out.preview && pv.out.items.map(x => x.key).sort().join() === '', 'batch preview: a reminder or a welcome to a customer is never in it (12/29)', pv.out.items);
const bad = await IB.batch(who(ADM, true), { keys: ['ap2:c1', 'ap2:r1'], confirm: true });
ok(!bad.out.approved && bad.out.refused.some(x => x.key === 'ap2:c1' && /High/.test(x.why)) && bad.out.refused.some(x => x.key === 'ap2:r1' && /customer/.test(x.why)), 'a High item and a customer message in a batch are refused', bad.out);
ok(APPROVALS.length === 0, 'nothing went out'); await IB.act(who(ADM, true), { key: 'ap2:r1', op: 'approve' });
ok(APPROVALS.length === 1 && APPROVALS[0].b.op === 'approve' && APPROVALS[0].b.id === 'r1' && APPROVALS[0].who === ADM, 'one at a time it is approved under the person\'s own name');
const one = await IB.act(who(ADM, true), { key: 'ap2:c1', op: 'approve' });
ok(one.out.ok && APPROVALS.length === 2, 'a High item may be approved one at a time');
const op1 = await IB.act(who(PM), { key: 'sub:S1', op: 'approve' });
ok(op1.out.open === true, 'a sub invoice is routed to its own screen (not approved blind)');
const nope = await IB.act(who(PM2), { key: 'ap2:i1', op: 'approve' });
ok(nope.status === 404, 'nobody approves what is not theirs');
const g1 = await IB.act(who(PM), { key: 'card:po:J1:a', op: 'approve', device: 'phone' });
ok(g1.out.status === 'approved' && await IB.cardStatus('po:J1:a') === 'approved' && AUD.some(a => a.key === 'card:po:J1:a' && a.decision === 'approved'), 'a server card: decision saved + audited');
await IB.addCard({ key: 'po:J1:a', title: 'again' });
ok(await IB.cardStatus('po:J1:a') === 'approved', 'adding a decided card again never re-opens it');
await IB.resolveCard('log:D1', 'done', 'approved on the field app');
ok(await IB.cardStatus('log:D1') === 'done', 'resolveCard (done elsewhere)');

/* the page's own approvals: kept on the server */
await IB.report(who(OFF), [{ key: 'td:co_override_J9', title: 'Contract override — Job 9' }, { key: 'pay:P1', title: 'payroll (server list wins)' }]);
ok(KV.gc_appr_cards.some(c => c.key === 'td:co_override_J9' && c.status === 'waiting') && !KV.gc_appr_cards.some(c => c.key === 'pay:P1'), 'a page-only approval is kept on the server (no open admin page needed)');
const adm2 = await IB.inbox(who(ADM, true));
ok(adm2.cards.some(c => c.key === 'td:co_override_J9' && c.act === 'open'), '… it reaches the admins\' inbox and opens on the To-Do');
await IB.report(who(OFF), []);
ok(KV.gc_appr_cards.find(c => c.key === 'td:co_override_J9').status === 'done', '… and leaves when the page that reported it no longer has it');

/* opt-in rules */
console.log('auto-approve rules');
ok((await IB.rulesSet(who(PM), { kind: 'payment_reminder', on: true })).status === 403, 'only an Owner / Admin sets rules');
ok(/never/.test((await IB.rulesSet(who(ADM, true), { kind: 'lsa_budget', on: true })).out.error) && /never/.test((await IB.rulesSet(who(ADM, true), { kind: 'payroll_run', on: true })).out.error), 'never for High (ad spend, payroll)');
ok((await IB.rulesSet(who(ADM, true), { kind: 'payment_reminder', on: true })).status === 400, 'a customer kind needs the extra tick');
ok(Object.keys((await IB.rulesGet()).rules).length === 0, 'everything is off by default');
KV.gc_approval_queue = [1, 2, 3].map(i => ap2('pr' + i, 'payment_reminder', 'Reminder ' + i)).concat([ap2('new1', 'payment_reminder', 'Too new', { createdAt: new Date(NOW - 10 * 60e3).toISOString() }), ap2('ann', 'lead_assign', 'Assign lead')]);
r = await IB.rulesSet(who(ADM, true), { kind: 'payment_reminder', on: true, customerOk: true, cap: 2, waitH: 1 });
ok(r.out.ok && r.out.rules.rules.payment_reminder.on, 'an admin turns one rule on (cap 2/day, waits 1 h)');
PAUSED = true; ok((await IB.runRules()).paused === true && SENT.length === 0, 'data-entry mode holds the rules');
PAUSED = false;
await IB.rulesSet(who(ADM, true), { paused: true });
ok((await IB.runRules()).off === true && SENT.length === 0, '⏸ Pause all');
await IB.rulesSet(who(ADM, true), { paused: false });
let rr = await IB.runRules();
ok(rr.sent === 2 && rr.capped >= 1 && SENT.length === 2 && !SENT.some(x => x.id === 'new1') && !SENT.some(x => x.id === 'ann'), 'the daily cap, the wait, only that kind', rr);
rr = await IB.runRules();
ok(rr.sent === 0, 'the cap holds for the rest of the day');
ok(KV.gc_appr_rules_log.filter(e => e.sent).length === 2 && KV.gc_appr_rules_log.some(e => /ON — payment_reminder/.test(e.what || '')), 'every auto-approval and every change is in the log');
NOW += 864e5; rr = await IB.runRules();
ok(rr.sent === 2, 'next day the cap starts again (the two still waiting go)');

/* ── 5. the page ── */
console.log('the inbox screen');
let pw = null; try { pw = require('playwright'); } catch (e) { pw = null; }
if (!pw) ok(false, 'playwright is available');
else {
  const page0 = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>t</title></head><body style="margin:0;background:#eef2f7"><div style="padding:20px;font:16px system-ui">CRM</div>
<script>window._crm = { users: [] }; window.__ACTS = []; window.__CALLS = [];
const CARDS = ${JSON.stringify([
    { key: 'ap2:w1', src: 'ap2', kind: 'customer_welcome', title: '👋 Welcome + first appointment — Jones', sub: 'Jones roof · 12 Oak St', risk: 'low', riskWhy: 'routine', audience: 'customer', onApprove: 'Sends the welcome / appointment notice to this new customer', where: '✅ Approvals', link: '#apx=ap2:w1', act: 'server', batchable: true, preselect: true, waitH: 2 },
    { key: 'ap2:w2', src: 'ap2', kind: 'customer_welcome', title: '👋 Welcome — Patel', sub: 'Patel siding', risk: 'low', riskWhy: 'routine', audience: 'customer', onApprove: 'Sends the welcome / appointment notice to this new customer', where: '✅ Approvals', link: '#apx=ap2:w2', act: 'server', batchable: true, preselect: true, waitH: 1 },
    { key: 'ap2:r1', src: 'ap2', kind: 'payment_reminder', title: '💵 Payment reminder #2 — Smith', sub: 'Smith gutters', risk: 'low', riskWhy: 'routine', audience: 'customer', onApprove: 'Sends it exactly as shown', where: '✅ Approvals', link: '#apx=ap2:r1', act: 'server', batchable: true, waitH: 5 },
    { key: 'ap2:i1', src: 'ap2', kind: 'invoice', title: '🧾 Invoice #1042 e-mail — Kim', sub: 'Kim kitchen', risk: 'medium', riskWhy: 'goes to a customer', audience: 'customer', onApprove: 'Sends it exactly as shown', where: '✅ Approvals', link: '#apx=ap2:i1', act: 'server', batchable: false, waitH: 20 },
    { key: 'hold:L7', src: 'hold', kind: 'lead_hold', title: '👤 Lead hold — Garcia → PM P', sub: 'assigns by itself at 5:00 PM', risk: 'medium', riskWhy: 'needs a look', audience: 'internal', onApprove: 'Assigns the lead to the suggested person now', where: 'Leads → hold', link: '#apx=hold:L7', act: 'open', batchable: false, waitH: 3 },
    { key: 'ap2:c1', src: 'ap2', kind: 'contract', title: '✍️ Contract for signature — Lee', sub: 'Lee addition', risk: 'high', riskWhy: 'contract / prices', audience: 'customer', onApprove: 'Sends it exactly as shown', where: '✅ Approvals', link: '#apx=ap2:c1', act: 'server', batchable: false, waitH: 26 },
    { key: 'sub:S1', src: 'sub', kind: 'sub_invoice', title: '👷 Sub invoice from Acme Framing', sub: 'Lee addition', amount: 4200, risk: 'high', riskWhy: 'money out', audience: 'outside', onApprove: 'Approves the sub invoice for the Wednesday pay list', where: 'Sub invoices', link: '#apx=sub:S1', act: 'open', batchable: false, waitH: 30 },
    { key: 'card:lsa:wk', src: 'card', kind: 'lsa_budget', title: '📈 Raise the Google LSA weekly budget', sub: 'Marketing', risk: 'high', riskWhy: 'ad spend', audience: 'internal', onApprove: 'Approves it', where: 'Approvals inbox', link: '#apx=card:lsa:wk', act: 'server', batchable: false, waitH: 4 }])};
window.alert = window.confirm = window.prompt = function(){ window.__DIALOG = true; };
window.fetch = async function(url, o){ const b = JSON.parse(o.body); window.__CALLS.push(b);
  const J = x => ({ status: 200, text: async () => JSON.stringify(x), json: async () => x });
  if (b.op === 'list') return J({ ok: true, role: 'admin', roleLabel: 'Owner / Admin', cards: CARDS.filter(c => !window.__ACTS.some(a => a.key === c.key)), all: CARDS, counts: {} });
  if (b.op === 'act') { window.__ACTS.push(b); return J({ ok: true, key: b.key }); }
  if (b.op === 'batch') { const it = CARDS.filter(c => (b.keys || []).includes(c.key) && c.batchable); if (!b.confirm) return J({ ok: true, preview: true, items: it.map(c => ({ key: c.key, title: c.title, sub: c.sub, onApprove: c.onApprove })), refused: [] }); it.forEach(c => window.__ACTS.push({ key: c.key, decision: 'approve', batch: true })); return J({ ok: true, approved: it.length, done: it.map(c => ({ key: c.key })), failed: [] }); }
  if (b.op === 'rules') return J({ ok: true, admin: true, rules: { paused: false, rules: { payment_reminder: { on: true, cap: 5, waitH: 2, customerOk: true } } }, kinds: [{ kind: 'payment_reminder', risk: 'low', customer: true, allowed: true }, { kind: 'lead_assign', risk: 'medium', customer: false, allowed: true }], log: [{ at: '2026-12-14T15:00:00Z', by: 'Owner A', what: 'ON — payment_reminder, cap 5/day, waits 2 h' }] });
  return J({ ok: true }); };
</script><script src="apprinbox.js"></script></body></html>`;
  fs.writeFileSync(path.join(ROOT, '__inbox_test.html'), page0);
  const browser = await pw.chromium.launch();
  const errs = [];
  try {
    for (const vp of [{ name: 'desktop', width: 1440, height: 900, mobile: false }, { name: 'phone', width: 390, height: 844, mobile: true }]) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile });
      const page = await ctx.newPage();
      page.on('pageerror', e => errs.push(vp.name + ': ' + e.message));
      await page.goto('file://' + path.join(ROOT, '__inbox_test.html') + '#inbox=ap2:c1');
      await page.waitForSelector('#gc-inbox .ib-c', { timeout: 8000 });
      await page.waitForTimeout(400);
      const sheet = await page.$('#gc-inbox .ib-sheet');
      ok(!!sheet, vp.name + ': the push deep link #inbox=ap2:c1 opens that High card for review, one at a time');
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'inbox_' + vp.name + '_review_high.png') });
      await page.click('[data-ib-sheetx]');
      const hi = await page.$eval('.ib-c[data-k="ap2:c1"]', el => ({ ok: !!el.querySelector('[data-ib-ok]'), rev: !!el.querySelector('[data-ib-review]') }));
      ok(!hi.ok && hi.rev, vp.name + ': a High card has no one-tap Approve — "Review (one at a time)"');
      const sub = await page.$eval('.ib-c[data-k="sub:S1"]', el => !!el.querySelector('[data-ib-ok]'));
      ok(!sub, vp.name + ': a sub invoice is not approved blind');
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'inbox_' + vp.name + '.png'), fullPage: false });
      /* one tap + Undo */
      const before = await page.evaluate(() => window.__ACTS.length);
      await page.click('.ib-c[data-k="ap2:i1"] [data-ib-ok]');
      await page.waitForSelector('#gc-inbox-toast [data-ib-undo]');
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'inbox_' + vp.name + '_undo.png') });
      await page.click('#gc-inbox-toast [data-ib-undo]');
      await page.waitForTimeout(5600);
      ok(await page.evaluate(() => window.__ACTS.length) === before && !!(await page.$('.ib-c[data-k="ap2:i1"]')), vp.name + ': Undo within 5 seconds — nothing sent, the card is back');
      await page.click('.ib-c[data-k="ap2:i1"] [data-ib-ok]');
      await page.waitForTimeout(1500);
      ok(await page.evaluate(() => window.__ACTS.length) === before, vp.name + ': nothing is sent before the 5 seconds pass');
      await page.waitForTimeout(4200);
      const acts = await page.evaluate(() => window.__ACTS);
      ok(acts.some(a => a.key === 'ap2:i1' && a.decision === 'approve'), vp.name + ': after 5 seconds it is approved', acts);
      /* batch */
      await page.click('[data-ib-batch]');
      await page.waitForSelector('[data-ib-pick]');
      const picks = await page.$$eval('[data-ib-pick]', l => l.map(x => ({ k: x.getAttribute('data-ib-pick'), c: x.checked })));
      ok(picks.length === 3 && picks.every(p => p.c), vp.name + ': "Approve all low-risk (3)" shows the list first, all ticked (the welcome cards included)', picks);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'inbox_' + vp.name + '_batch.png') });
      await page.click('[data-ib-pick="ap2:w2"]');
      await page.click('[data-ib-batchgo]');
      await page.waitForTimeout(500);
      const acts2 = await page.evaluate(() => window.__ACTS.filter(a => a.batch).map(a => a.key).sort());
      ok(acts2.join() === 'ap2:r1,ap2:w1', vp.name + ': unticked customer skipped; the rest approved', acts2);
      await page.evaluate(() => { window.__ACTS = []; });
      if (vp.name === 'desktop') {
        await page.click('[data-ib-tab="rules"]'); await page.waitForSelector('[data-ib-rule]');
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'inbox_desktop_rules.png') });
        ok(!(await page.$('[data-ib-rule="lsa_budget"]')), 'rules list never offers a High kind');
      }
      const wide = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      ok(wide, vp.name + ': no sideways scroll');
      await ctx.close();
    }
    ok(errs.length === 0, 'no page errors', errs);
  } finally { await browser.close(); try { fs.unlinkSync(path.join(ROOT, '__inbox_test.html')); } catch (e) {} }
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
