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
// owner 12/10 (2): "For the jobs with plan rooms if they require no email and only entering on the plan room then flag that to admin or
// office" — the office (office role / Office Admin) sees the sources too; a plan-room-only bid (the invite says so, or the office's
// "Submit on plan room only" switch) has no 📤 Send: the PM taps "Ready to submit" → ONE ✅ card "Submit bid on <room> — <job>, due
// <date>" for Admin / Office → "Submitted ✓" (+ confirmation #) → logged on the lead, stage moves on; due within 24 h → escalated.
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
const L3 = { id: 'LH-3', name: 'Demo School Reroof', client: 'Demo School Reroof', stage: 'Estimating', leadKind: 'Commercial', createdAt: at, updatedAt: at, bidDue: due,
  source: 'PlanHub', origin: 'watch', inboxId: 'LI-lh3', sourceUrl: 'https://app.planhub.com/project/777', plansLinks: [{ url: 'https://app.planhub.com/project/777/files', board: 'PlanHub', label: 'PlanHub project files' }],
  gc: 'Acme Builders', dueToCompany: 'Acme Builders', dueToContact: 'Sam Est', dueToEmail: 'sam@acmebuilders.test', pm: 'Demo PM', pmEmail: PM, estimator: 'Demo PM', estimatorEmail: PM, activity: [] };
const ITEM3 = { id: 'LI-lh3', status: 'imported', title: 'Demo School Reroof', source: 'PlanHub', from: 'no-reply@planhub.com', fromEmail: 'no-reply@planhub.com',
  submitWhere: 'Bids must be submitted through PlanHub. No e-mailed bids will be accepted.', gc: 'Acme Builders', bidDue: due, receivedAt: at, rev: 1,
  sources: [{ name: 'PlanHub', url: 'https://app.planhub.com/project/777' }], raw: 'PlanHub notification: you are invited', text: 'You were invited on PlanHub' };
H.cset('leads', [L1, L2, L3]);
H.cset('estimates', [{ id: 'E-LH3', name: 'Demo School Reroof — base bid', leadId: 'LH-3', gc: 'Acme Builders', date: due, status: 'Draft', totalCharge: 48250, lines: [] }]);
H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
  { id: 'u3', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true }, { id: 'u4', name: 'Office Demo', email: OFF, role: 'Office Admin', active: true }]);
H.cset('gc_bid_bidders', { 'lead:LH-1': { list: [{ id: 'b1', company: 'Acme Builders', contact: 'Sam Est', email: 'sam@acmebuilders.test', status: 'not sent', fromLead: true }] },
  'lead:LH-2': { list: [{ id: 'b1', company: 'Zed Co', contact: '', email: '', status: 'not sent' }] },
  'lead:LH-3': { list: [{ id: 'b1', company: 'Acme Builders', contact: 'Sam Est', email: 'sam@acmebuilders.test', status: 'not sent', fromLead: true }] } });
Q.DB.lkv.set('gc_lead_inbox', { key: 'gc_lead_inbox', value: [ITEM, ITEM3], updated_at: at });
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
ok('A7 the rule is by role, never by name: admin / owner / the office / Office Admin yes; PM, estimator, super, marketing no', LH.isSrcAdmin({ ok: true, role: 'admin', email: 'a@x.test' }) && LH.isSrcAdmin({ ok: true, role: 'owner', email: 'b@x.test' }) && LH.isSrcAdmin({ ok: true, role: 'office', email: 'c@x.test' }) && LH.isSrcAdmin({ ok: true, role: 'Office Admin', email: 'c2@x.test' }) && !LH.isSrcAdmin({ ok: true, role: 'super', email: 'g@x.test' }) && !LH.isSrcAdmin({ ok: true, role: 'office', profile: 'marketing', email: 'h@x.test' }) && !LH.isSrcAdmin({ ok: true, role: 'pm', email: 'd@x.test' }) && !LH.isSrcAdmin({ ok: true, role: 'estimator', email: 'e@x.test' }) && !LH.isSrcAdmin({ ok: true, role: 'admin', profile: 'marketing', email: 'f@x.test' }));
const ro = (l, i) => LH.roomOnly(l, i).on;
ok('A8 plan-room-only, from the invite\'s words: "must be submitted through PlanHub. No e-mailed bids" / "submit through BuildingConnected" / "via the portal" → yes; an e-mailed bid → no',
  ro(L3, ITEM3) && ro({ id: 'x' }, { submitWhere: 'Please submit your bid through BuildingConnected.' }) && ro({ id: 'x' }, { text: 'Bids must be submitted via the portal by 2 PM.' }) && ro({ id: 'x' }, { notes: 'No emailed bids.' }) && !ro(L1, ITEM) && !ro(L2, null), [ro(L3, ITEM3), ro(L1, ITEM)]);
ok('A9 …the office\'s switch wins both ways ("Submit on plan room only")', ro(Object.assign({}, L2, { roomOnly: true }), null) && !ro(Object.assign({}, L3, { roomOnly: false }), ITEM3));
const rof = LH.roomOf(L3, ITEM3);
ok('A10 …and which plan room: PlanHub + the project link (for Admin / Office only)', rof.name === 'PlanHub' && /app\.planhub\.com\/project\/777/.test(rof.link), rof);

/* ═════ B. the servers ═════ */
console.log('\nB. the servers');
const BI = require(FN + '/bid-inbox.js');
const call = async (F, email, method, qs, body) => { const r = await F.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok(email), origin: 'https://crm.grayco-cs.com' }, queryStringParameters: qs || {}, body: body ? JSON.stringify(body) : '', path: '/' }); let j = {}; try { j = JSON.parse(r.body || '{}'); } catch (e) {} return { code: r.statusCode, j, raw: String(r.body || '') }; };
let a = await call(BI, PM, 'GET', { leads: '1' }), b = await call(BI, ADM, 'GET', { leads: '1' });
ok('B1 ?leads=1 (the CRM\'s import list): a PM gets the item with no source; an Owner gets PlanHub', a.code === 200 && a.j.items && a.j.items.length === 2 && !SRC_RX.test(a.raw) && b.code === 200 && SRC_RX.test(b.raw), { a: a.raw.slice(0, 300), b: b.code });
a = await call(BI, EST, 'GET', { list: '1' }); b = await call(BI, ADM, 'GET', { list: '1' });
ok('B2 ?list=1 (the Lead Inbox): an estimator gets no source, no board settings, no watcher state; an Owner gets them', a.code === 200 && !SRC_RX.test(a.raw) && a.j.watch === null && a.j.me && a.j.me.srcAdmin === false && b.code === 200 && SRC_RX.test(b.raw) && b.j.me.srcAdmin === true, a.raw.slice(0, 400));
const gates = [];
for (const q of [{ sources: '1' }, { boards: '1' }, { settings: '1' }, { watch: '1' }]) { const x = await call(BI, EST, 'GET', q); gates.push(Object.keys(q)[0] + ':' + x.code + ':' + (SRC_RX.test(x.raw) ? 'LEAK' : 'ok')); }
ok('B3 the bid-board / plan-room / scan settings: an estimator is refused and gets no names', gates.every(g => /:(401|403|404|405):ok$/.test(g)), gates);
a = await call(BI, OFF, 'GET', { sources: '1' }); b = await call(BI, OFF, 'GET', { list: '1' });
ok('B3b …the office keeps them (owner 12/10 (2)): the board list and the Lead Inbox with PlanHub', a.code === 200 && SRC_RX.test(a.raw) && b.code === 200 && SRC_RX.test(b.raw) && b.j.me && b.j.me.srcAdmin === true, { a: a.code, b: b.code, me: b.j.me });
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
PW._test.D.staffAuth = async () => psWho;
const pw1 = await PW.handler({ httpMethod: 'POST', headers: {}, queryStringParameters: {}, body: JSON.stringify({ action: 'list' }) });
PW._test.D.staffAuth = async () => offWho;
const pw2 = await PW.handler({ httpMethod: 'POST', headers: {}, queryStringParameters: {}, body: JSON.stringify({ action: 'list' }) });
ok('B12 🏛 Planning pipeline and 📋 Permits: an estimator is refused (403); the office keeps them', ps1.statusCode === 403 && ps2.statusCode !== 403 && pw1.statusCode === 403 && pw2.statusCode !== 403, [ps1.statusCode, ps2.statusCode, pw1.statusCode, pw2.statusCode]);

/* B13–B22: a plan-room-only bid (LH-3) */
const BT = require(FN + '/_lib/bidto.js'), PO = require(FN + '/portal.js')._core, OK_ = require(FN + '/_lib/office-kinds.js');
a = await call(BI, PM, 'GET', { bidto: '1', lead: 'LH-3', gc: 'b1' }); b = await call(BI, OFF, 'GET', { bidto: '1', lead: 'LH-3', gc: 'b1' });
ok('B13 ?bidto=1 on LH-3: a PM is told "plan-room only" with no plan-room name / link; the office gets PlanHub + the link', a.code === 200 && a.j.roomOnly === true && !SRC_RX.test(a.raw) && a.j.room === undefined && b.code === 200 && b.j.roomOnly === true && b.j.room === 'PlanHub' && /planhub\.com/.test(b.j.roomLink), { a: a.j, b: b.j });
m0 = MAILS.length;
a = await call(SE, PM, 'POST', {}, bid('sam@acmebuilders.test', 'LH-3', 'b1'));
ok('B14 send-email (bid) from a PM on LH-3 → 409 "GrayCo office submits this bid on the plan room", nothing e-mailed', a.code === 409 && a.j.roomOnly === true && /GrayCo office submits this bid on the plan room/.test(a.j.error) && !SRC_RX.test(a.raw) && MAILS.length === m0, a.j);
const subQ = () => { let v = H.cget('gc_approval_queue'); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return (Array.isArray(v) ? v : []).filter(x => x && x.kind === 'bid_portal_submit'); };
const PDF = { filename: 'GrayCo Bid — Demo School Reroof.pdf', content: Buffer.from('%PDF-1.4 demo').toString('base64') };
a = await call(BI, PM, 'POST', { bidto: '1' }, { op: 'ready', leadId: 'LH-3', gcId: 'b1', estId: 'E-LH3', estName: 'Demo School Reroof — base bid', amount: 48250, pdf: PDF });
let sq = subQ();
ok('B15 "Ready to submit" (PM) → ONE ✅ card "Submit bid on PlanHub — Demo School Reroof, due <date>": link, estimate PDF, amount; the office may approve it; the PM\'s answer names no room',
  a.code === 200 && !SRC_RX.test(a.raw) && sq.length === 1 && sq[0].title === 'Submit bid on PlanHub — Demo School Reroof, due ' + sq[0].title.split(', due ')[1] && /due \S/.test(sq[0].title) && /app\.planhub\.com\/project\/777/.test(sq[0].html) && /48,250/.test(sq[0].html)
  && (sq[0].attachments || []).length === 1 && /\.pdf$/.test(sq[0].attachments[0].filename) && sq[0].officeOk === true && sq[0].meta.amount === 48250 && sq[0].status === 'waiting', { a: a.j, sq: sq.map(x => ({ t: x.title, st: x.status, off: x.officeOk, att: (x.attachments || []).length })) });
await call(BI, PM, 'POST', { bidto: '1' }, { op: 'ready', leadId: 'LH-3', gcId: 'b1', estId: 'E-LH3', amount: 48250, pdf: PDF });
ok('B16 …tapped again → still one card', subQ().length === 1, subQ().length);
a = await call(BI, PM, 'POST', { bidto: '1' }, { op: 'ready', leadId: 'LH-1', gcId: 'b1', estId: 'E-LH3', amount: 1 });
ok('B17 an e-mailed bid (LH-1) has no "Ready to submit" (409)', a.code === 409, a.j);
ok('B18 the office kinds (_lib/office-kinds.js): bid_portal_submit and bid_recipient are the office\'s, not admin-only', OK_.isOfficeKind('bid_portal_submit') && OK_.isOfficeKind('bid_recipient') && !OK_.isAdminOnly('bid_portal_submit'));
const staffTo = await BT._D.srcStaff();
ok('B19 who hears about it: the Owners / Admins and the office; never a PM / estimator', staffTo.includes(ADM) && staffTo.includes(OFF) && !staffTo.includes(PM) && !staffTo.includes(EST), staffTo);
const NOTES = [], now0 = BT._D.now;
BT._D.now = () => Date.parse(due + 'T23:00:00Z') - 20 * 3600e3;   /* due 5 PM Central */
const e0 = await BT.escalateRoom({ core: PO, staff: async () => [ADM, OFF], sms: { notify: async m => { NOTES.push(m); return { ok: true }; } } });
sq = subQ();
ok('B20 the 5-minute approvals run (apprping): due within 24 h, not submitted → the card turns urgent "⚠️ DUE WITHIN 24 H", ONE text / push to Admin + Office', e0.escalated === 1 && sq[0].priority === 'urgent' && /^⚠️ DUE WITHIN 24 H — Submit bid on PlanHub/.test(sq[0].title) && NOTES.length === 1 && JSON.stringify(NOTES[0].only) === JSON.stringify([ADM, OFF]), { e0, t: sq[0].title, NOTES });
BT._D.now = () => Date.parse(due + 'T23:00:00Z') - 10 * 3600e3;
const e1 = await BT.escalateRoom({ core: PO, staff: async () => [ADM, OFF], sms: { notify: async m => { NOTES.push(m); return { ok: true }; } } });
BT._D.now = now0;
ok('B21 …the next runs say nothing more', e1.escalated === 0 && NOTES.length === 1, e1);
const cid = sq[0].id;
const ap1 = await PO.approvalAction({ op: 'approve', id: cid, confirmation: 'X' }, { email: PM, name: 'Demo PM', role: 'pm' });
const ap2 = await PO.approvalAction({ op: 'approve', id: cid, confirmation: 'PH-778' }, { email: OFF, name: 'Office Demo', role: 'office', office: true });
const subm = (() => { let v = Q.DB.lkv.get('gc_bid_submitted'); v = v && v.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } if (!v) { v = H.cget('gc_bid_submitted'); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } } return v || {}; })();
ok('B22 a PM cannot mark it (403); the office marks "Submitted ✓" with the confirmation # → recorded, nothing e-mailed, kept on the lead\'s record',
  ap1.status === 403 && ap2.status === 200 && ap2.out.submitted === true && ap2.out.confirmation === 'PH-778' && subQ()[0].status === 'recorded' && subm['LH-3|b1'] && subm['LH-3|b1'].confirmation === 'PH-778', { ap1: ap1.status, ap2: ap2.out && { ok: ap2.out.ok, s: ap2.out.submitted, e: ap2.out.error }, st: subQ()[0].status, subm });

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
const whoOf = e => { const a = H.ACCOUNTS[e] || {}; return { email: e, name: a.name, role: a.role === 'staff' ? 'staff' : a.role, office: a.role === 'office' || undefined }; };
H.onFn('portal', async ({ body, A }) => { if (body && body.action === 'approval') { const o = await PO.approvalAction(body, whoOf(A.name)); return { status: o.status, body: o.out }; } return { ok: true }; });
/* the browser run starts the plan-room bid over: no card yet, not submitted */
{ let v = H.cget('gc_approval_queue'); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } H.cset('gc_approval_queue', JSON.stringify((Array.isArray(v) ? v : []).filter(x => x && x.kind !== 'bid_portal_submit'))); Q.DB.lkv.delete('gc_bid_submitted'); }
const sleep = H.sleep;
async function view(email, tag, leadId){
  const A = await H.computer(email, { build: WT });
  const signed = await H.signIn(A, email, 60000);
  const ready = () => H.waitFor(A, () => !!(window._gcLeadsHub && window._gcLH && window._gcLH.state() !== 'unknown' && window._crm && (window._crm.leads || []).some(l => l.id === 'LH-1')), null, 40000);
  await ready(); await sleep(4000); await ready();   /* the CRM reloads once after the sign-in */
  await A.ev(() => window._setView('leads')); await sleep(3000);
  const st = await A.ev(() => window._gcLH.st());
  await A.ev(id => window._gcLeadsHub.open(id), leadId || 'LH-1'); await sleep(2500);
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
  /* the plan-room-only bid (LH-3): no 📤 Send — "GrayCo office submits this bid on the plan room" + Ready to submit */
  await P.A.ev(() => window._gcLeadsHub.open('LH-3')); await sleep(2500);
  const d3 = await P.A.ev(() => { const d = document.getElementById('gcl-drawer'); return d ? d.innerText : ''; });
  ok('D8 PM, LH-3 lead page: "GrayCo office submits this bid on the plan room", no plan-room name, no switch', /GrayCo office submits this bid on the plan room/.test(d3) && !SRC_RX.test(d3) && !(await P.A.ev(() => !!document.querySelector('[data-lhroom]'))), d3.slice(0, 500));
  await P.A.ev(() => { try { window._gcLeadsHub.close(); } catch (e) {} window._gcBidSend.openSend('lead:LH-3'); });
  const rs = await H.waitFor(P.A, () => { const p = document.getElementById('gcbs-pop'); return p && p.querySelector('[data-lhready]') ? { txt: p.innerText, dis: p.querySelector('[data-lhready]').disabled, send: [].some.call(p.querySelectorAll('button'), b => /^\s*📤?\s*Send\b/.test(b.textContent) && !/Ready/.test(b.textContent)) } : null; }, null, 20000);
  if (SHOTS) await P.A.page().screenshot({ path: path.join(SHOTS, 'LEADHIDE_pm_ready.png') });
  ok('D9 PM, 📤 Send bid on LH-3: the green "GrayCo office submits this bid on the plan room" note + ✅ Ready to submit (no Send, no plan room)', rs && /GrayCo office submits this bid on the plan room/.test(rs.txt) && /Ready to submit/.test(rs.txt) && !rs.dis && !rs.send && !SRC_RX.test(rs.txt), rs);
  await P.A.ev(() => { const b = document.querySelector('#gcbs-pop [data-lhready]'); if (b) b.click(); });
  const rr = await H.waitFor(P.A, () => { const r = document.querySelector('#gcbs-pop [data-lhres]'); return r && /Sent to the office|rror|not|Could/.test(r.textContent) && !/Making the PDF/.test(r.textContent) ? r.textContent : null; }, null, 30000);
  const q3 = subQ();
  ok('D10 …tap it → "Sent to the office…"; ONE ✅ card with the estimate PDF; the lead\'s history says "Ready to submit"', /Sent to the office/.test(rr || '') && q3.length === 1 && (q3[0].attachments || []).length === 1 && await P.A.ev(() => (window._crm.leads.find(l => l.id === 'LH-3').activity || []).some(a => /Ready to submit/.test(a.text))), { rr, q3: q3.map(x => ({ t: x.title, att: (x.attachments || []).length })) });
  if (SHOTS) await P.A.page().screenshot({ path: path.join(SHOTS, 'LEADHIDE_pm_ready_sent.png') });
  await P.A.ev(() => { const p = document.getElementById('gcbs-pop'); if (p) p.remove(); });
  const errsP = P.A.errs.slice(), dlgP = P.A.dialogs.length;
  ok('D11 PM: no page errors, no alert / confirm', errsP.length === 0 && dlgP === 0, { errsP, dlgP });
  await P.A.close();

  /* the office (Office Admin): sees the sources + plan rooms, the switch, and submits the bid from ✅ Approvals */
  const F = await view(OFF, 'office');
  const fPlan = await F.A.ev(() => ({ plan: !!(window._gcPlanScan && window._gcPlanScan.canSee()), permits: !!(window._gcPermitJobs && window._gcPermitJobs.canSee()) }));
  ok('D12 the office sees the source (PlanHub on the lead page) and keeps 🏛 Planning and 📋 Permits', F.signed && F.st.state === 'office' && F.st.cls === false && SRC_RX.test(F.drawer) && fPlan.plan && fPlan.permits, { st: F.st, fPlan, d: F.drawer.slice(0, 300) });
  await F.A.ev(() => window._gcLeadsHub.open('LH-3')); await sleep(2500);
  const sw = await F.A.ev(() => { const c = document.querySelector('[data-lhroom="LH-3"]'); if (c) c.scrollIntoView({ block: 'center' }); return c ? { on: c.checked, txt: (c.closest('.kv') || {}).innerText || '' } : null; });
  if (SHOTS) await F.A.page().screenshot({ path: path.join(SHOTS, 'LEADHIDE_office_switch.png') });
  ok('D13 …LH-3 has "Submit on plan room only" switched on (found in the bid invite)', sw && sw.on && /Submit on plan room only/.test(sw.txt), sw);
  await F.A.ev(() => { try { window._gcLeadsHub.close(); } catch (e) {} try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
  const row = await H.waitFor(F.A, () => { const t = document.body.innerText; return /Submit bid on PlanHub — Demo School Reroof/.test(t) ? true : null; }, null, 40000);
  const cid = subQ()[0] && subQ()[0].id;
  const card = await F.A.ev(id => { const r = document.querySelector('.apx-row[data-k="ap2:' + id + '"]'); if (!r) return null; r.scrollIntoView({ block: 'start' }); const vis = [...r.querySelectorAll('button')].filter(b => b.offsetParent !== null).map(b => b.textContent.trim()); return { txt: r.innerText, vis }; }, cid);
  if (SHOTS) await F.A.page().screenshot({ path: path.join(SHOTS, 'LEADHIDE_office_approvals.png') });
  ok('D14 ✅ Approvals (office): "Submit bid on PlanHub — Demo School Reroof, due …" with ✅ Submitted ✓ — no "Approve & send", no "Goes to the customer", no e-mail / edit / send-to-PM buttons',
    !!row && card && /Submit bid on PlanHub — Demo School Reroof, due/.test(card.txt) && card.vis.includes('✅ Submitted ✓') && !/Approve & send|Goes to the customer|sends this e-mail/.test(card.txt) && !card.vis.some(v => /Edit before sending|The e-mail|Send to a PM/.test(v)) && card.vis.includes('📄 Plan room + estimate PDF'), card);
  const cv = await F.A.ev(id => { const b = [...document.querySelectorAll('.apx-row[data-k="ap2:' + id + '"] button')].find(x => /Plan room \+ estimate PDF/.test(x.textContent)); if (b) b.click(); const o = document.getElementById('gclh-card'); const r = o ? { txt: o.innerText, link: !!o.querySelector('a[href*="planhub.com/project/777"]'), pdf: !!o.querySelector('a[download][href^="data:application/pdf;base64,"]') } : null; return r; }, cid);
  if (SHOTS) await F.A.page().screenshot({ path: path.join(SHOTS, 'LEADHIDE_office_card.png') });
  await F.A.ev(() => { const o = document.getElementById('gclh-card'); if (o) o.remove(); });
  ok('D14b …📄 Plan room + estimate PDF: the PlanHub project link, the amount and the estimate PDF', cv && cv.link && cv.pdf && /48,250/.test(cv.txt), cv);
  await F.A.ev(id => { window.__lhR = null; const w = window._gcApprovalAct; window._gcApprovalAct = function(){ const p = Promise.resolve(w.apply(this, arguments)); p.then(j => { window.__lhR = j || {}; }); return p; }; Object.keys(w).forEach(k => { window._gcApprovalAct[k] = w[k]; });
    const b = [...document.querySelectorAll('.apx-row[data-k="ap2:' + id + '"] button')].find(x => x.textContent.trim() === '✅ Submitted ✓'); if (b) b.click(); }, cid);
  const cs = await H.waitFor(F.A, () => { const o = document.getElementById('gclh-conf'); return o ? o.innerText : null; }, null, 15000);
  await F.A.ev(() => { const i = document.querySelector('#gclh-conf [data-lhconf]'); if (i) i.value = 'PH-778'; });
  if (SHOTS) await F.A.page().screenshot({ path: path.join(SHOTS, 'LEADHIDE_office_submitted.png') });
  await F.A.ev(() => { const b = document.querySelector('#gclh-conf [data-lhok]'); if (b) b.click(); });
  const fr = await H.waitFor(F.A, () => window.__lhR, null, 20000);
  const l3 = await H.waitFor(F.A, () => { const l = window._crm.leads.find(x => x.id === 'LH-3'); return l && l.bidSubmittedAt ? { stage: l.stage, conf: l.bidConfirmation, act: (l.activity || []).map(a => a.text).filter(x => /submitted/i.test(x)) } : null; }, null, 15000);
  ok('D15 Submitted ✓ (a sheet on the page, confirmation # PH-778) → the card is done; the lead moves to "Estimate Sent" and its history says "Bid submitted on the plan room — confirmation # PH-778"',
    /Submitted ✓/.test(cs || '') && fr && fr.submitted === true && subQ()[0].status === 'recorded' && l3 && l3.stage === 'Estimate Sent' && l3.conf === 'PH-778' && l3.act.some(x => /Bid submitted on the plan room — confirmation # PH-778/.test(x)), { cs, fr, l3, st: subQ()[0] && subQ()[0].status });
  const errsF = F.A.errs.slice(), dlgF = F.A.dialogs.length;
  ok('D16 office: no page errors, no alert / confirm / prompt', errsF.length === 0 && dlgF === 0, { errsF, dlgF });
  await F.A.close();

  const O = await view(ADM, 'admin');
  ok('D17 an Owner sees the source: PlanHub on the lead page', O.signed && O.st.state === 'admin' && SRC_RX.test(O.drawer), { st: O.st, d: O.drawer.slice(0, 400) });
  const plan = await O.A.ev(() => !!(window._gcPlanScan && window._gcPlanScan.canSee()));
  ok('D18 …and keeps 🏛 Planning', plan);
  await O.A.close();
} catch (e) { ok('D browser run', false, String(e && e.stack || e).slice(0, 600)); }

const n = R.filter(Boolean).length;
console.log('\nLEADHIDE ' + n + '/' + R.length + (SHOTS ? '   screenshots: ' + SHOTS : ''));
process.exit(n === R.length ? 0 : 1);
