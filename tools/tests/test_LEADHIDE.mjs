// test_LEADHIDE.mjs [worktree] [shot-dir] — patch LEADHIDE (owner 12/10: "I don't really want employees knowing where we are getting these
// leads from, but sometimes that's the only way we can send the jobs. I want to make sure who we are sending to, whose e-mail it's to, is
// automatically the e-mail for the bid. How can we not show the plan rooms etc. to employees other than admin?"). Made-up data only;
// nothing leaves the machine (an in-memory Supabase, a fake Resend, no SMS / push / AI).
//   A. the rules (_lib/leadhide.js): a lead / inbox item / plan card / staff text for a non-admin carries no source; the bid address
//   B. the servers, as a PM / estimator / the office vs an Owner: bid-inbox (?leads, ?list, ?sources, ?planroom, ?bidto), plan-scan,
//      permit-watch, send-email mode bid (To = the bid's address, locked; none known → ✅ "Bid recipient needed" card, nothing sent)
//   C. texts / pushes / e-mails: LEADINFO staff texts (smsalert notify), bid-alerts e-mails — no source to a non-admin, all of it to an admin
//   D. the CRM (browser): a PM sees "GrayCo lead" everywhere (hub, drawer, search, export, print window), no plan-room link, the
//      planning / permits views gone, "Send bid to 🔒" = the invite's bid e-mail; an Owner sees the source. Screenshots → shot-dir.
import path from 'path'; import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SHOTS = process.argv[3] || process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const FN = path.join(WT, 'netlify/functions');
const Q = await import(path.join(HERE, 'qaa_world.mjs'));
const H = Q.H;
Q.install();
Object.assign(process.env, { RESEND_API_KEY: 're_test', OWNER_EMAILS: 'wjohnson@grayco-cs.com', CRM_URL: 'https://crm.test' });
delete process.env.LEAD_ADMINS;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
const SRC_RX = /planhub|building\s*connected|buildingconnected/i;

/* ── the world ── */
const ADM = 'wjohnson@grayco-cs.com', PM = 'pm@grayco-cs.com', EST = 'sbiffle@grayco-cs.com', OFF = 'office@grayco-cs.com';
Q.DB.gc_staff.push({ email: ADM, name: 'Wesley Johnson', role: 'admin', active: true }, { email: PM, name: 'Demo PM', role: 'pm', active: true },
  { email: EST, name: 'Demo Estimator', role: 'estimator', active: true }, { email: OFF, name: 'Office Demo', role: 'office', active: true });
const tok = e => 'utok-' + H.ACCOUNTS[e].id + '-1';
const at = new Date().toISOString(), due = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
const L1 = { id: 'LH-1', name: 'Demo Clinic Reroof', client: 'Demo Clinic Reroof', stage: 'New Lead', leadKind: 'Commercial', createdAt: at, updatedAt: at, bidDue: due,
  source: 'PlanHub', leadSource: 'PlanHub', origin: 'watch', sourceUrl: 'https://app.planhub.com/project/12345', inboxId: 'LI-lh1',
  plansLinks: [{ url: 'https://app.planhub.com/project/12345/files', board: 'PlanHub', label: 'PlanHub project files' }],
  gc: 'Acme Builders', dueToCompany: 'Acme Builders', dueToContact: 'Sam Est', dueToEmail: 'sam@acmebuilders.test',
  pm: 'Demo PM', pmEmail: PM, estimator: 'Demo PM', estimatorEmail: PM, leadSourceTag: 'grayco',
  activity: [{ type: 'note', at, text: 'Found on PlanHub via bids@ — first seen via PlanHub (https://app.planhub.com/project/12345)' }] };
const L2 = { id: 'LH-2', name: 'Demo Library Gutters', client: 'Demo Library Gutters', stage: 'New Lead', leadKind: 'Commercial', createdAt: at, updatedAt: at, bidDue: due,
  source: 'BuildingConnected', origin: 'watch', gc: 'Zed Co', dueToCompany: 'Zed Co', pm: 'Demo PM', pmEmail: PM };
const ITEM = { id: 'LI-lh1', status: 'imported', title: 'Demo Clinic Reroof', source: 'PlanHub', from: 'no-reply@planhub.com', fromEmail: 'no-reply@planhub.com',
  submitWhere: 'Submit bids by e-mail to bids@acmebuilders.test', submitMethod: 'email', gc: 'Acme Builders', bidDue: due, receivedAt: at, rev: 1,
  sources: [{ name: 'PlanHub', url: 'https://app.planhub.com/project/12345' }], raw: 'PlanHub notification: you are invited', text: 'You were invited on PlanHub' };
H.cset('leads', [L1, L2]);
H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
  { id: 'u3', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true }]);
H.cset('gc_bid_bidders', { 'lead:LH-1': { list: [{ id: 'b1', company: 'Acme Builders', contact: 'Sam Est', email: 'sam@acmebuilders.test', status: 'not sent', fromLead: true }] },
  'lead:LH-2': { list: [{ id: 'b1', company: 'Zed Co', contact: '', email: '', status: 'not sent' }] } });
Q.DB.lkv.set('gc_lead_inbox', { key: 'gc_lead_inbox', value: [ITEM], updated_at: at });
Q.DB.lkv.set('gc_lead_inbox_settings', { key: 'gc_lead_inbox_settings', value: { sources: [{ name: 'PlanHub', url: 'https://app.planhub.com' }], keywords: ['roof'] }, updated_at: at });
const MAILS = [];
{ const f0 = globalThis.fetch; globalThis.fetch = async (url, init) => { if (/api\.resend\.com/.test(String(url))) { MAILS.push(JSON.parse(init.body)); return { ok: true, status: 200, json: async () => ({ id: 're_' + MAILS.length }), text: async () => '{}' }; } return f0(url, init); }; }

/* ═════ A. the rules ═════ */
console.log('A. the rules (_lib/leadhide.js)');
const LH = require(FN + '/_lib/leadhide.js');
const r1 = LH.redactRec(L1), j1 = JSON.stringify(r1);
ok('A1 a lead for a non-admin: no plan room / bid site name or link anywhere (source, links, history)', !SRC_RX.test(j1) && r1.source === 'GrayCo lead' && r1.srcHidden === true, j1);
ok('A2 …the project, the GC, the bid due date, the "Send bid to" contact and the GrayCo / own-lead tag stay', r1.gc === 'Acme Builders' && r1.dueToEmail === 'sam@acmebuilders.test' && r1.bidDue === due && r1.leadSourceTag === 'grayco' && r1.name === L1.name, r1);
ok('A3 …a plan-room link becomes "Ask an admin for the plans" (no URL)', r1.plansLinks.length === 1 && r1.plansLinks[0].askAdmin === true && !r1.plansLinks[0].url && r1.plansLinks[0].label === LH.ASK, r1.plansLinks);
const card = LH.redactPlanCard({ site: { name: 'PlanHub', kind: 'linkonly', set: false }, status: { state: 'linkonly', site: 'PlanHub', msg: 'Open in PlanHub' }, canCheck: true, canReread: true, mails: 2,
  files: [{ ref: 'r1', name: 'A-101.pdf', kind: 'plans', site: 'PlanHub', via: 'e-mail' }, { linkOnly: true, page: 'https://app.planhub.com/p/1', label: 'Specs (PlanHub)', kind: 'specs' }],
  listed: [{ name: 'S-201.pdf', page: 'https://app.planhub.com/p/2' }], notes: [{ id: 'n1', text: 'Register on PlanHub', url: 'https://app.planhub.com/signup' }] });
ok('A4 📐 Plans card for a non-admin: the CRM copy opens; plan-room rows say "Ask an admin for the plans"; no room name / login / link', !SRC_RX.test(JSON.stringify(card).replace(/Specs \(PlanHub\)/, '')) && card.files[0].ref === 'r1' && card.files[1].askAdmin && !card.files[1].page && card.listed[0].askAdmin && !card.notes.length && card.status.msg === LH.ASK, card);
ok('A5 "Send bid to": the invite\'s bid e-mail beats the GC contact; an admin\'s choice beats both; nothing known → empty (never guessed)',
  LH.pickBidTo({ lead: L1, item: ITEM }).to === 'bids@acmebuilders.test' && LH.pickBidTo({ lead: L1, item: ITEM, set: { 'LH-1|b1': { to: 'x@acme.test' } }, gcId: 'b1' }).to === 'x@acme.test' && LH.pickBidTo({ lead: L2 }).to === '' && LH.pickBidTo({ lead: L2, row: { id: 'b2', email: 'typed@x.test' }, trustRow: false }).to === '');
const tx = LH.staffText('GrayCo: Google LSA lead AB12 for you — found on PlanHub https://app.planhub.com/x (Website form) Reply GOOD AB12');
ok('A6 a staff text: no board name / link / channel words; the code and reply words stay', !SRC_RX.test(tx) && !/Google LSA|Website form|planhub/i.test(tx) && /AB12/.test(tx) && /Reply GOOD AB12/.test(tx), tx);
ok('A7 the rule is by role, never by name: admin / owner yes; office, PM, estimator, marketing no', LH.isSrcAdmin({ ok: true, role: 'admin', email: 'a@x.test' }) && LH.isSrcAdmin({ ok: true, role: 'owner', email: 'b@x.test' }) && !LH.isSrcAdmin({ ok: true, role: 'office', email: 'c@x.test' }) && !LH.isSrcAdmin({ ok: true, role: 'pm', email: 'd@x.test' }) && !LH.isSrcAdmin({ ok: true, role: 'estimator', email: 'e@x.test' }) && !LH.isSrcAdmin({ ok: true, role: 'admin', profile: 'marketing', email: 'f@x.test' }));

/* ═════ B. the servers ═════ */
console.log('\nB. the servers');
const BI = require(FN + '/bid-inbox.js');
const call = async (F, email, method, qs, body) => { const r = await F.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok(email), origin: 'https://crm.grayco-cs.com' }, queryStringParameters: qs || {}, body: body ? JSON.stringify(body) : '', path: '/' }); let j = {}; try { j = JSON.parse(r.body || '{}'); } catch (e) {} return { code: r.statusCode, j, raw: String(r.body || '') }; };
let a = await call(BI, PM, 'GET', { leads: '1' }), b = await call(BI, ADM, 'GET', { leads: '1' });
ok('B1 ?leads=1 (the CRM\'s import list): a PM gets the item with no source; an Owner gets PlanHub', a.code === 200 && a.j.items && a.j.items.length === 1 && !SRC_RX.test(a.raw) && b.code === 200 && SRC_RX.test(b.raw), { a: a.raw.slice(0, 300), b: b.code });
a = await call(BI, EST, 'GET', { list: '1' }); b = await call(BI, ADM, 'GET', { list: '1' });
ok('B2 ?list=1 (the Lead Inbox): an estimator gets no source, no board settings, no watcher state; an Owner gets them', a.code === 200 && !SRC_RX.test(a.raw) && a.j.watch === null && a.j.me && a.j.me.srcAdmin === false && b.code === 200 && SRC_RX.test(b.raw) && b.j.me.srcAdmin === true, a.raw.slice(0, 400));
const gates = [];
for (const q of [{ sources: '1' }, { boards: '1' }, { settings: '1' }, { watch: '1' }]) { const x = await call(BI, OFF, 'GET', q); gates.push(Object.keys(q)[0] + ':' + x.code + ':' + (SRC_RX.test(x.raw) ? 'LEAK' : 'ok')); }
ok('B3 the bid-board / plan-room / scan settings: the office is refused (admin only) and gets no names', gates.every(g => /:(401|403|404|405):ok$/.test(g)), gates);
a = await call(BI, PM, 'GET', { bidto: '1', lead: 'LH-1', gc: 'b1' });
ok('B4 ?bidto=1: a PM sees the bid\'s "Send bid to" = the invite\'s bid e-mail, locked', a.code === 200 && a.j.to === 'bids@acmebuilders.test' && a.j.locked === true && a.j.canEdit === false, a.j);
a = await call(BI, PM, 'POST', { bidto: '1' }, { leadId: 'LH-1', gcId: 'b1', to: 'me@elsewhere.test' });
ok('B5 …and cannot change it (403)', a.code === 403, a);

const SE = require(FN + '/send-email.js');
const bid = (to, pid, gcId) => ({ mode: 'bid', to, subject: 'Bid — Demo Clinic Reroof', html: '<p>Our bid is attached.</p>', gc: 'Acme Builders', avoid: [], pid, gcId, attachments: [{ filename: 'GrayCo Bid.pdf', content: Buffer.from('%PDF-1.4 demo').toString('base64') }], about: 'bid' });
let m0 = MAILS.length;
a = await call(SE, PM, 'POST', {}, bid('sam@acmebuilders.test', 'LH-1', 'b1'));
ok('B6 send-email (bid) from a PM to another address → refused, names the bid\'s address, nothing sent', a.code === 403 && /bids@acmebuilders\.test/.test(a.j.error) && MAILS.length === m0, a.j);
a = await call(SE, PM, 'POST', {}, bid('bids@acmebuilders.test', 'LH-1', 'b1'));
ok('B7 …to the bid\'s own address → sent, To = bids@acmebuilders.test only', a.code === 200 && MAILS.length === m0 + 1 && JSON.stringify(MAILS[MAILS.length - 1].to) === '["bids@acmebuilders.test"]', { code: a.code, j: a.j, to: MAILS.length && MAILS[MAILS.length - 1].to });
m0 = MAILS.length;
a = await call(SE, PM, 'POST', {}, bid('guess@zedco.test', 'LH-2', 'b1'));
const queue = () => { let v = H.cget('gc_approval_queue'); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return (Array.isArray(v) ? v : (v && (v.items || v.list)) || []).filter(x => x && x.kind === 'bid_recipient'); };
const qa = queue();
ok('B8 no bid e-mail known (LH-2) → 409, nothing sent, ONE ✅ Approvals card "Bid recipient needed — Demo Library Gutters"', a.code === 409 && a.j.needRecipient === true && MAILS.length === m0 && qa.length === 1 && /^Bid recipient needed — Demo Library Gutters/.test(qa[0].title), { a: a.j, qa });
await call(SE, EST, 'POST', {}, bid('guess@zedco.test', 'LH-2', 'b1'));
ok('B9 …asked again → still one card', queue().length === 1, queue().length);
a = await call(BI, ADM, 'POST', { bidto: '1' }, { leadId: 'LH-2', gcId: 'b1', to: 'bids@zedco.test' });
const a2 = await call(BI, PM, 'GET', { bidto: '1', lead: 'LH-2', gc: 'b1' });
ok('B10 an Owner sets it → the PM\'s "Send bid to" is that address', a.code === 200 && a2.j.to === 'bids@zedco.test', { a: a.j, a2: a2.j });
a = await call(SE, ADM, 'POST', {}, bid('anyone@acme.test', 'LH-1', 'b1'));
ok('B11 an Owner may still send a bid anywhere', a.code === 200, a.j);
const PS = require(FN + '/plan-scan.js'), PW = require(FN + '/permit-watch.js');
const psWho = { ok: true, email: EST, role: 'estimator', admin: false }, offWho = { ok: true, email: OFF, role: 'office', admin: false, office: true };
PS._test.D.isEstimator = async () => true;
const ps1 = await PS._test.staffAction({ action: 'list' }, psWho, {}), ps2 = await PS._test.staffAction({ action: 'list' }, offWho, {});
PW._test.D.staffAuth = async () => offWho;
const pw1 = await PW.handler({ httpMethod: 'POST', headers: {}, queryStringParameters: {}, body: JSON.stringify({ action: 'list' }) });
ok('B12 🏛 Planning pipeline and 📋 Permits: an estimator / the office are refused (403)', ps1.statusCode === 403 && ps2.statusCode === 403 && pw1.statusCode === 403, [ps1.statusCode, ps2.statusCode, pw1.statusCode]);

/* ═════ C. texts, pushes, e-mails ═════ */
console.log('\nC. texts / pushes / e-mails');
const SA = require(FN + '/_lib/smsalert.js');
const sent = [], kv = {};
const USERS = [{ name: 'Wesley Johnson', email: ADM, role: 'admin', cell: '9015550002', active: true }, { name: 'Demo PM', email: PM, role: 'PM', cell: '9015550003', active: true }];
Object.assign(SA._D, { now: () => Date.parse('2026-10-29T15:00:00Z'), kvGet: async k => kv[k], kvCas: async (k, f) => { const nv = f(kv[k] == null ? null : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { ok: true, value: kv[k] }; },
  send: async (to, body) => { sent.push({ to, body }); return { ok: true }; }, paused: async () => false, optouts: async () => ({}), consentNo: async () => false, hours: async () => null,
  people: async () => ({ users: USERS, staff: [] }), textLog: async () => true, vetTodo: async () => true, postReply: async m => ({ id: m.id }), inboxLead: async () => null, officeTask: async () => ({ ok: true }), tasksDone: async () => ({ ok: true }), intakeTodo: async () => ({ ok: true }), ack: async () => ({ ok: true }), lsaVerified: async () => true, jobs: async () => ({ projects: [] }) });
process.env.TWILIO_FROM = '+19015550999';
const text = 'GrayCo: new bid lead Demo Clinic Reroof — found on PlanHub (https://app.planhub.com/project/12345). Bid due ' + due + '. Open: crm.test/#leads';
try { await SA.notify({ type: 'lead', text, body: () => text, only: [ADM, PM], mine: [ADM, PM], leadId: 'LI-lh1', thread: 'lh-test' }); } catch (e) { ok('C0 notify ran', false, String(e && e.stack || e).slice(0, 300)); }
const toPm = sent.filter(x => x.to === '9015550003').map(x => x.body).join('\n'), toAdm = sent.filter(x => x.to === '9015550002').map(x => x.body).join('\n');
ok('C1 LEADINFO / lead text to a PM: no plan room / source / link; the lead and the CRM link stay', toPm && !SRC_RX.test(toPm) && /Demo Clinic Reroof/.test(toPm) && /crm\.test\/#leads/.test(toPm), { toPm, n: sent.length });
ok('C2 …the same text to an Owner names PlanHub', SRC_RX.test(toAdm), toAdm);
const LI = require(FN + '/_lib/leadinfo.js');
const said = LI.short({ source: 'Google LSA', leadExtra: { leadSource: 'Google LSA', lsaCall: true, callTranscript: { text: 'Caller: my roof leaks over the garage', kind: 'call' } } }, 200, { admin: false });
ok('C3 the 🔔 "Assigned to you" line (leadinfo.short, admin:false): what they said, no channel', /roof leaks/.test(said) && !/Google LSA|Local Services/i.test(said), said);
const BA = require(FN + '/_lib/bid-alerts.js');
const api = BA.make({ env: k => process.env[k] || '', s: v => v == null ? '' : String(v).trim(), low: v => (v == null ? '' : String(v)).trim().toLowerCase(), arr: v => Array.isArray(v) ? v : [], nowIso: () => new Date().toISOString(),
  sb: async p => /^gc_staff/.test(p) ? { ok: true, json: async () => Q.DB.gc_staff } : { ok: true, json: async () => [] }, kvCas: async () => ({ ok: true }), kvGet: async () => null, now: () => Date.parse('2026-10-29T15:00:00Z') });
m0 = MAILS.length;
await api.deliver({ subject: '📐 New bid invite: Demo Clinic Reroof (from PlanHub)', html: '<p>Found on <a href="https://app.planhub.com/project/12345">PlanHub</a></p>', text: 'Found on PlanHub https://app.planhub.com/project/12345', push: { title: 'New bid', body: 'from PlanHub' } }, null, [ADM, PM], [], {});
const mails = MAILS.slice(m0), mPm = mails.filter(x => (x.to || []).includes(PM)), mAdm = mails.filter(x => (x.to || []).includes(ADM));
ok('C4 a bid-alert e-mail: the PM\'s copy has no plan room name / link; the Owner\'s copy is whole', mPm.length === 1 && !SRC_RX.test(JSON.stringify(mPm[0]).replace(/"to":\[[^\]]*\]/, '')) && mAdm.length === 1 && SRC_RX.test(mAdm[0].html) && !(mPm[0].to || []).includes(ADM), mails.map(x => ({ to: x.to, s: x.subject })));

/* ═════ D. the CRM (browser) ═════ */
console.log('\nD. the CRM');
H.onFn('bid-inbox', async ({ query, body, method, A }) => { const r = await BI.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok(A.name), origin: 'http://app.local' }, queryStringParameters: query, body: typeof body === 'string' ? body : JSON.stringify(body || {}), path: '/' }); return { status: r.statusCode, body: r.body || '{}' }; });
H.onFn('send-email', async ({ body, A }) => { const r = await SE.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + tok(A.name), origin: 'http://app.local' }, queryStringParameters: {}, body: typeof body === 'string' ? body : JSON.stringify(body || {}) }); return { status: r.statusCode, body: r.body || '{}' }; });
const sleep = H.sleep;
async function view(email, tag){
  const A = await H.computer(email, { build: WT });
  const signed = await H.signIn(A, email, 60000);
  const ready = () => H.waitFor(A, () => !!(window._gcLeadsHub && window._gcLH && window._gcLH.state() !== 'unknown' && window._crm && (window._crm.leads || []).some(l => l.id === 'LH-1')), null, 40000);
  await ready(); await sleep(4000); await ready();   /* the CRM reloads once after the sign-in */
  await A.ev(() => window._setView('leads')); await sleep(3000);
  const st = await A.ev(() => window._gcLH.st());
  await A.ev(() => window._gcLeadsHub.open('LH-1')); await sleep(2500);
  const drawer = await A.ev(() => { const d = document.getElementById('gcl-drawer'); return d ? d.innerText : ''; });
  const hub = await A.ev(() => { const h = document.getElementById('gc-leads-hub'); return h ? h.innerText : ''; });
  if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, 'LEADHIDE_' + tag + '_lead.png'), fullPage: false });
  return { A, signed, st, drawer, hub };
}
try {
  const P = await view(PM, 'pm');
  ok('D1 a PM signs in; _gcLH knows they are not an Owner (gc-lh-staff on the page)', P.signed && P.st.state === 'staff' && P.st.cls === true, P.st);
  ok('D2 the PM\'s lead page and Leads list: "GrayCo lead", no PlanHub / BuildingConnected anywhere (history included)', P.drawer && !SRC_RX.test(P.drawer) && /GrayCo lead/.test(P.drawer) && !SRC_RX.test(P.hub) && !SRC_RX.test(await P.A.ev(() => document.body.innerText)), (() => { const all = P.drawer + '\n' + P.hub; const m = SRC_RX.exec(all); return m ? all.slice(Math.max(0, m.index - 200), m.index + 120) : P.drawer.slice(0, 300); })());
  const hid = await P.A.ev(() => ({ src: [].some.call(document.querySelectorAll('[data-gcl-f="src"],[data-gcl-f="ch"],[data-gcppl-leads],[data-gcl-kpi="src"]'), e => e.offsetParent !== null), plan: !!(window._gcPlanScan && window._gcPlanScan.canSee()), permits: !!(window._gcPermitJobs && window._gcPermitJobs.canSee()) }));
  ok('D3 …no source / channel filter, no Sources KPI, no 📐 Plan rooms; 🏛 Planning and 📋 Permits views not offered', !hid.src && !hid.plan && !hid.permits, hid);
  const sr = await P.A.ev(() => { const i = document.querySelector('#gc-leads-hub [data-gcl-f="q"]'); if (!i) return null; i.value = 'planhub'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true })); return true; }); await sleep(1500);
  const srTxt = await P.A.ev(() => { const h = document.getElementById('gc-leads-hub'); return h ? h.innerText : ''; });
  ok('D4 search "planhub" finds nothing for a PM (the source is not searchable)', sr && !/Demo Clinic Reroof/.test(srTxt.replace(/Search[^\n]*/g, '')), srTxt.slice(0, 300));
  await P.A.ev(() => { const i = document.querySelector('#gc-leads-hub [data-gcl-f="q"]'); if (i) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true })); } });
  const ex = await P.A.ev(async () => { const b = new Blob(['Lead,Source\nDemo Clinic Reroof,PlanHub https://app.planhub.com/project/1\n'], { type: 'text/csv' }); const w = window.open('', '_blank'); let pr = ''; if (w) { w.document.write('<p>Source: PlanHub</p>'); pr = w.document.body.innerText; w.close(); } return { csv: await b.text(), pr, room: window.open('https://app.planhub.com/project/1', '_blank') === null }; });
  ok('D5 exports and print windows: a CSV made in the browser and a print window say "GrayCo lead"; a plan-room link does not open', !SRC_RX.test(ex.csv) && /GrayCo lead/.test(ex.csv) && !SRC_RX.test(ex.pr) && ex.room, ex);
  await P.A.ev(() => { try { window._gcLeadsHub.close(); } catch (e) {} });
  await P.A.ev(() => window._gcBidSend.openList('lead:LH-1')); await sleep(2500);
  const to = await P.A.ev(() => { const i = document.querySelector('#gcbs-pop [data-lhto]'); return { v: i ? i.value : null, ro: !!(i && i.readOnly), edit: !!document.querySelector('#gcbs-pop input[data-f="email"]'), txt: (document.getElementById('gcbs-pop') || {}).innerText || '' }; });
  if (SHOTS) await P.A.page().screenshot({ path: path.join(SHOTS, 'LEADHIDE_pm_bidto.png') });
  ok('D6 🏢 Bidding to (PM): "Send bid to 🔒" = bids@acmebuilders.test (the invite), read-only, no editable e-mail box, no plan room', to.v === 'bids@acmebuilders.test' && to.ro && !to.edit && !SRC_RX.test(to.txt), to);
  await P.A.ev(() => { const p = document.getElementById('gcbs-pop'); if (p) p.remove(); });
  const errsP = P.A.errs.slice(), dlgP = P.A.dialogs.length;
  ok('D7 PM: no page errors, no alert / confirm', errsP.length === 0 && dlgP === 0, { errsP, dlgP });
  await P.A.close();

  const O = await view(ADM, 'admin');
  ok('D8 an Owner sees the source: PlanHub on the lead page', O.signed && O.st.state === 'admin' && SRC_RX.test(O.drawer), { st: O.st, d: O.drawer.slice(0, 400) });
  const plan = await O.A.ev(() => !!(window._gcPlanScan && window._gcPlanScan.canSee()));
  ok('D9 …and keeps 🏛 Planning', plan);
  await O.A.close();
} catch (e) { ok('D browser run', false, String(e && e.stack || e).slice(0, 600)); }

const n = R.filter(Boolean).length;
console.log('\nLEADHIDE ' + n + '/' + R.length + (SHOTS ? '   screenshots: ' + SHOTS : ''));
process.exit(n === R.length ? 0 : 1);
