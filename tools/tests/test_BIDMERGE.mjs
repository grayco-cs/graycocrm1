/* patch BIDMERGE tests: node tools/tests/test_BIDMERGE.mjs [repo dir] [mirror.json]
   One project, many invitations → ONE lead, ONE alert, every GC and trade on it.
     1. the server, end to end (the leads@ webhook's slow half: Resend's receiving API, the AI's answer, gc_lead_inbox, the
        admins' alert e-mail — all mocked at fetch()): 11 realistic invitation e-mails for "UrgentVet - Memphis" from 2 GCs
        across 9 trades (BuildingConnected per-trade invites, a reminder, the PlanHub copy, the GC's BuildingConnected copy)
        → 1 inbox item, exactly 1 new-lead e-mail, the GC / trade list right, quiet "+1 GC" history;
     2. two different projects from the same GC stay two leads (and two alerts);
     3. a later invitation with an EARLIER bid due → one "📅 moved sooner" note, never twice; later dues → nothing;
     4. SALESBLOCK: a pitch is never folded in; a portal / website lead matches only by its own id;
     5. the inbox's merged / unmerge actions (the merge tool's undo on the server);
     6. the CRM page: the hooks, the rules copied verbatim, the merge tool's dry run → apply → Recently deleted → undo;
     7. the real-data mirror: how many duplicate groups exist today (read only). */
import { createRequire } from 'module';
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
/* a weekday 10 AM Central clock (Mon Dec 7 2026 16:00 UTC; time still moves): the staff (9 PM–7 AM) and customer (7 PM–7 AM CT)
   quiet hours never hold a send, whatever hour the test runs (same pattern as test_AUTOPANEL.mjs) */
const RealDate = Date, CLOCK_OFFSET = RealDate.parse('2026-12-07T16:00:00Z') - RealDate.now();
class FakeDate extends RealDate { constructor(...a){ if (a.length) super(...a); else super(RealDate.now() + CLOCK_OFFSET); } static now(){ return RealDate.now() + CLOCK_OFFSET; } }
FakeDate.parse = RealDate.parse; FakeDate.UTC = RealDate.UTC;
globalThis.Date = FakeDate;
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const FN = path.join(ROOT, 'netlify/functions');
const MIRRORS = [process.argv[3], process.env.MIRROR, '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wUPG/mirror/rows.json',
  '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/loop/mirror.json'].filter(Boolean);

let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }

Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test', RESEND_API_KEY: 're_test', ANTHROPIC_API_KEY: 'sk-test', BID_INBOUND_SECRET: 'handoff-test',
  PLANS_FETCH: '0', BID_PORTAL_DRAFTS: '0', ONCALL_OFF: '1', EMERG_OFF: '1' });
const BM = require(FN + '/_lib/bid-merge.js');
const BI = require(FN + '/bid-inbox.js');
const LEAD_TOOL = BI._lib.LEAD_TOOL || { name: 'record_bid_leads' };

/* ── realistic invitations: UrgentVet - Memphis, 8050 Dexter Road, Suite 103 — 2 GCs, 9 trades ── */
const ADDR = '8050 Dexter Road, Suite 103 104', BC = 'team@buildingconnected.com', PH = 'projectnotifications@planhub.com';
const LOB = { gc_name: 'Loberg Construction', submit_to_company: 'Loberg Construction', contact_name: 'Dana Whitfield', contact_email: 'estimating@lobergconstruction.com', contact_phone: '(847) 392-4300', submit_to_email: 'estimating@lobergconstruction.com' };
const BAG = { gc_name: 'Brasfield & Gorrie, LLC', submit_to_company: 'Brasfield & Gorrie, LLC', contact_name: 'Marcus Hale', contact_email: 'mhale@brasfieldgorrie.com', contact_phone: '(901) 555-0142', submit_to_email: 'mhale@brasfieldgorrie.com' };
const UV = { address: ADDR, city: 'Memphis', state: 'TN', zip: '38016', scope_summary: 'Renovation of an existing tenant space for UrgentVet (urgent care for pets).', submit_method: 'portal' };
const bcLink = id => ({ url: 'https://app.buildingconnected.com/opportunities/' + id + '/info', label: 'View Opportunity' });
const phLink = { url: 'https://app.planhub.com/project/details/5d1b2c3a-7e44', label: 'View Project' };
function mail(id, from, fromName, subject, text, lead, kind){ return { id, from, fromName, subject, text, ai: { kind: kind || 'invitation', leads: [Object.assign({}, UV, lead)] } }; }
const bcText = (gc, trade, due) => gc + ' has invited you to bid on UrgentVet - Memphis.\nBid Package: ' + trade + '\nBids Due: ' + due + '\nLocation: ' + ADDR + ', Memphis, TN 38016\nView Opportunity: https://app.buildingconnected.com/opportunities/64f0a1b2c3d4e5f6a7b8c9d0/info\nUnsubscribe';
const UVMAIL = [
  mail('uv-1', BC, 'BuildingConnected', 'Invitation to Bid: UrgentVet - Memphis - Acoustical Ceilings', bcText('Loberg Construction', 'Acoustical Ceilings', 'Nov 3, 2026 12:00 PM CST'),
    Object.assign({ project_name: 'UrgentVet - Memphis - Acoustical Ceilings', trades: ['Acoustical Ceilings'], bid_due_date: '2026-11-03', bid_due_time: '12:00', bid_number: 'B26-0243', source_board: 'BuildingConnected', plans_links: [bcLink('64f0a1b2c3d4e5f6a7b8c9d0')] }, LOB)),
  mail('uv-2', BC, 'BuildingConnected', 'Invitation to Bid: UrgentVet - Memphis - Drywall & Framing', bcText('Loberg Construction', 'Drywall & Framing', 'Nov 3, 2026 12:00 PM CST'),
    Object.assign({ project_name: 'UrgentVet - Memphis - Drywall & Framing', trades: ['Drywall & Framing'], bid_due_date: '2026-11-03', bid_due_time: '12:00', bid_number: 'B26-0243', source_board: 'BuildingConnected', plans_links: [bcLink('64f0a1b2c3d4e5f6a7b8c9d1')] }, LOB)),
  mail('uv-3', BC, 'BuildingConnected', 'Invitation to Bid: UrgentVet - Memphis - Painting', bcText('Loberg Construction', 'Painting', 'Nov 3, 2026 12:00 PM CST'),
    Object.assign({ project_name: 'UrgentVet - Memphis (Painting)', trades: ['Painting'], bid_due_date: '2026-11-03', bid_due_time: '12:00', bid_number: 'B26-0243', source_board: 'BuildingConnected', plans_links: [bcLink('64f0a1b2c3d4e5f6a7b8c9d2')] }, LOB)),
  mail('uv-4', BC, 'BuildingConnected', 'Invitation to Bid: UrgentVet - Memphis - Membrane Roofing', bcText('Loberg Construction', 'Membrane Roofing', 'Nov 3, 2026 12:00 PM CST'),
    Object.assign({ project_name: 'UrgentVet - Memphis - Membrane Roofing', trades: ['Membrane Roofing'], bid_due_date: '2026-11-03', bid_due_time: '12:00', bid_number: 'B26-0243', source_board: 'BuildingConnected', plans_links: [bcLink('64f0a1b2c3d4e5f6a7b8c9d3')] }, LOB)),
  mail('uv-5', BC, 'BuildingConnected', 'Invitation to Bid: UrgentVet - Memphis - Bid Package 08 - Doors, Frames & Hardware', bcText('Loberg Construction', 'BP-08 Doors, Frames & Hardware', 'Nov 3, 2026 12:00 PM CST'),
    Object.assign({ project_name: 'UrgentVet - Memphis - Bid Package 08 - Doors, Frames & Hardware', trades: ['Doors, Frames & Hardware'], bid_due_date: '2026-11-03', bid_due_time: '12:00', bid_number: 'BP-08', source_board: 'BuildingConnected', plans_links: [bcLink('64f0a1b2c3d4e5f6a7b8c9d4')] }, LOB)),
  mail('uv-6', BC, 'BuildingConnected', 'Reminder to bid - UrgentVet - Memphis - UrgentVet - Memphis', 'Reminder: bids for UrgentVet - Memphis are due Nov 3, 2026 12:00 PM CST.\nLoberg Construction\nView Opportunity: https://app.buildingconnected.com/opportunities/64f0a1b2c3d4e5f6a7b8c9d0/info',
    Object.assign({ project_name: 'UrgentVet - Memphis', trades: ['Acoustical Ceilings', 'Drywall & Framing', 'Painting'], bid_due_date: '2026-11-03', bid_due_time: '12:00', source_board: 'BuildingConnected', plans_links: [bcLink('64f0a1b2c3d4e5f6a7b8c9d0')] }, LOB), 'reminder'),
  /* the second GC: PlanHub (project page), then its own BuildingConnected invitations — due a day LATER (no "sooner" note) */
  mail('uv-7', PH, 'PlanHub', 'New Project Invitation: UrgentVet Memphis TN - Flooring', 'Brasfield & Gorrie, LLC invited you to bid.\nProject: UrgentVet Memphis TN\nTrades: Flooring\nBid Date: 11/04/2026 2:00 PM\nAddress: 8050 Dexter Rd, Memphis, TN 38016\nView Project: https://app.planhub.com/project/details/5d1b2c3a-7e44',
    Object.assign({ project_name: 'UrgentVet Memphis TN', trades: ['Flooring'], bid_due_date: '2026-11-04', bid_due_time: '14:00', source_board: 'PlanHub', plans_links: [phLink], address: '8050 Dexter Rd' }, BAG)),
  mail('uv-8', PH, 'PlanHub', 'New Project Invitation: UrgentVet Memphis TN - Toilet Accessories, Signage', 'Brasfield & Gorrie, LLC invited you to bid.\nProject: UrgentVet Memphis TN\nTrades: Toilet Accessories, Signage\nBid Date: 11/04/2026 2:00 PM\nView Project: https://app.planhub.com/project/details/5d1b2c3a-7e44',
    Object.assign({ project_name: 'UrgentVet Memphis TN', trades: ['Toilet Accessories', 'Signage'], bid_due_date: '2026-11-04', bid_due_time: '14:00', source_board: 'PlanHub', plans_links: [phLink], address: '' }, BAG)),
  mail('uv-9', BC, 'BuildingConnected', 'Invitation to Bid: UrgentVet - Memphis: Storefront & Glazing', bcText('Brasfield & Gorrie, LLC', 'Storefront & Glazing', 'Nov 4, 2026 2:00 PM CST'),
    Object.assign({ project_name: 'UrgentVet - Memphis: Storefront & Glazing', trades: ['Storefront & Glazing'], bid_due_date: '2026-11-04', bid_due_time: '14:00', source_board: 'BuildingConnected', plans_links: [bcLink('650aa1b2c3d4e5f6a7b8c9e0')] }, BAG)),
  mail('uv-10', 'mhale@brasfieldgorrie.com', 'Marcus Hale', 'RE: UrgentVet - Memphis - bid invite (Flooring)', 'Marcus here — following up on the PlanHub invite for UrgentVet Memphis, flooring. Bids due 11/4 by 2 PM. Thanks, Marcus Hale, Brasfield & Gorrie',
    Object.assign({ project_name: 'UrgentVet - Memphis', trades: ['Flooring'], bid_due_date: '2026-11-04', bid_due_time: '14:00', source_board: 'GC direct' }, BAG), 'gc_direct'),
  mail('uv-11', BC, 'BuildingConnected', 'Invitation to Bid: UrgentVet - Memphis - Acoustical Ceilings', bcText('Brasfield & Gorrie, LLC', 'Acoustical Ceilings', 'Nov 4, 2026 2:00 PM CST'),
    Object.assign({ project_name: 'UrgentVet - Memphis - Acoustical Ceilings', trades: ['Acoustical Ceilings'], bid_due_date: '2026-11-04', bid_due_time: '14:00', source_board: 'BuildingConnected', plans_links: [bcLink('650aa1b2c3d4e5f6a7b8c9e1')] }, BAG))
];
const NINE = ['Acoustical Ceilings', 'Drywall & Framing', 'Painting', 'Membrane Roofing', 'Doors, Frames & Hardware', 'Flooring', 'Toilet Accessories', 'Signage', 'Storefront & Glazing'];

/* ── the fake world behind fetch() ── */
/* o.mailOn: the estimator switched lead / bid e-mails back ON in his 🔔 profile (NOTIFYPROF 5723159, owner 12/1: by default an estimator
   gets lead / bid invitations in the CRM, not by e-mail; LEADWATCH 57191f3, owner 11/19: a SUB bid invitation texts nobody — CRM only) */
function world(mails, o){
  o = o || {}; require(FN + '/_lib/mailguard.js')._reset();   /* patch MAILGUARD counts e-mails per sender per hour: each made-up world starts at zero */
  const tables = { gc_kv: {}, gc_lead_inbox_kv: {} }, byId = {}, sent = [], calls = [];
  mails.forEach(m => { byId[m.id] = m; });
  const put = (T, k, v) => { tables[T][k] = { key: k, value: v, updated_at: new Date(Date.now() + Math.random()).toISOString() }; };
  put('gc_kv', 'users', JSON.stringify([{ name: 'Gale Reyes', email: 'gale@grayco-cs.com', role: 'Estimator', active: true }]));
  if (o.mailOn) put('gc_lead_inbox_kv', 'gc_sms_alerts', JSON.stringify({ at: '2026-11-01T12:00:00.000Z', by: 'gale@grayco-cs.com', people: { 'gale@grayco-cs.com': { on: true, name: 'Gale Reyes', mail: { assigned: true, bids: true }, set: ['m:assigned', 'm:bids'], v: 2 } } }));
  const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => (typeof body === 'string' ? JSON.parse(body || 'null') : body), text: async () => (typeof body === 'string' ? body : JSON.stringify(body)), arrayBuffer: async () => new ArrayBuffer(0) });
  const fetchImpl = async (u, o) => {
    o = o || {}; const m = (o.method || 'GET').toUpperCase(); u = String(u); calls.push(m + ' ' + u);
    let mm;
    if ((mm = /api\.resend\.com\/emails\/receiving\/([^/?]+)\/attachments/.exec(u))) return res(200, { object: 'list', data: [] });
    if ((mm = /api\.resend\.com\/emails\/receiving\/([^/?]+)$/.exec(u))) { const x = byId[decodeURIComponent(mm[1])]; if (!x) return res(404, {}); return res(200, { object: 'email', id: x.id, created_at: x.at || '2026-11-02T15:00:00.000Z', from: (x.fromName ? x.fromName + ' ' : '') + '<' + x.from + '>', to: ['leads@in.grayco-cs.com'], cc: [], subject: x.subject, text: x.text, html: '', headers: {}, attachments: [] }); }
    if (/api\.resend\.com\/emails$/.test(u) && m === 'POST') { const b = JSON.parse(o.body); sent.push(b); return res(200, { id: 'sent_' + sent.length }); }
    if (/api\.anthropic\.com\/v1\/messages/.test(u)) {
      const b = JSON.parse(o.body), txt = b.messages[0].content.map(c => c.text || '').join('\n'), sub = (/\nSubject: (.*)\n/.exec(txt) || [])[1];
      const x = mails.find(y => y.subject === sub && txt.includes(y.text.slice(0, 120))); if (!x) return res(500, {});
      return res(200, { stop_reason: 'tool_use', content: [{ type: 'tool_use', name: LEAD_TOOL.name, input: x.ai }] });
    }
    if (/\/storage\/v1\/object\//.test(u)) return res(200, { Key: 'x' });
    mm = /\/rest\/v1\/([a-z_]+)\?(.*)$/.exec(u) || /\/rest\/v1\/([a-z_]+)$/.exec(u);
    if (mm && tables[mm[1]]) {
      const T = mm[1], q = new URLSearchParams(mm[2] || '');
      if (m === 'GET') { const k = q.get('key') || ''; if (/^eq\./.test(k)) { const r = tables[T][decodeURIComponent(k.slice(3))]; return res(200, r ? [r] : []); } return res(200, Object.values(tables[T]).slice(0, 1)); }
      if (m === 'POST') { const b = JSON.parse(o.body); put(T, b.key, b.value); return res(201, ''); }
      if (m === 'PATCH') { const k = decodeURIComponent((q.get('key') || '').slice(3)), at = decodeURIComponent((q.get('updated_at') || '').slice(3)); const r = tables[T][k]; if (!r || r.updated_at !== at) return res(200, []); put(T, k, JSON.parse(o.body).value); return res(200, [tables[T][k]]); }
    }
    if (mm) return res(200, []);
    return res(404, 'no route');
  };
  const kv = k => { for (const T of ['gc_lead_inbox_kv', 'gc_kv']) { const r = tables[T][k]; if (r) return typeof r.value === 'string' ? JSON.parse(r.value) : r.value; } return null; };
  return { tables, sent, calls, fetchImpl, kv, mails, byId };
}
async function deliver(W, m){
  const evt = { type: 'email.received', created_at: '2026-11-02T15:00:01.000Z', data: { email_id: m.id, created_at: '2026-11-02T15:00:00.000Z', from: m.from, to: ['leads@in.grayco-cs.com'], subject: m.subject, attachments: [] } };
  const of = globalThis.fetch; globalThis.fetch = W.fetchImpl; const ol = console.log, ow = console.warn, oe = console.error; const logs = []; console.log = console.warn = console.error = (...a) => logs.push(a.join(' '));
  let r; try { BI._test.resetKvTable(); r = await BI._test.processEvent(evt, { inline: true }); } finally { globalThis.fetch = of; console.log = ol; console.warn = ow; console.error = oe; }
  return Object.assign(r, { logs });
}
const live = W => (W.kv('gc_lead_inbox') || []).filter(x => x && !x.stub && x.status !== 'merged' && x.status !== 'dismissed');
const newLeadMails = W => W.sent.filter(b => /New lead|new leads/.test(b.subject));
const soonMails = W => W.sent.filter(b => /moved sooner/.test(b.subject));

console.log('BIDMERGE — the server, end to end (11 invitation e-mails, 2 GCs, 9 trades)');
/* the default world (CRM only), then the same 11 e-mails with the estimator's lead e-mails switched on */
const W0 = world(UVMAIL);
const R0 = [];
for (const m of UVMAIL) R0.push(await deliver(W0, m));
const alerted = R => R.filter(r => r.body && r.body.alerts && r.body.alerts.messages > 0);
await t('a SUB bid invitation is CRM only by default: ONE alert run for the project (the first invitation), no e-mail, no text', () => {
  assert.strictEqual(live(W0).length, 1, JSON.stringify(live(W0).map(x => x.title)));
  const A = alerted(R0); assert.strictEqual(A.length, 1, JSON.stringify(R0.map(r => r.body.alerts)));
  assert.strictEqual(A[0], R0[0], 'the first invitation is the one alert');
  assert.ok(R0.slice(1).every(r => !r.body.alerts || !r.body.alerts.messages), 'the 10 later invitations alert nothing: ' + JSON.stringify(R0.slice(1).map(r => r.body.alerts)));
  const cell = [].concat(A[0].body.alerts.cell || []); assert.ok(cell.some(c => c && c.bid && c.crmOnly && c.role === 'sub'), 'sub bid → CRM only: ' + JSON.stringify(cell));
  assert.ok(cell.every(c => !(c && c.sent)), 'no text');
  assert.strictEqual(W0.sent.length, 0, W0.sent.map(b => b.subject).join(' | '));
});
const W1 = world(UVMAIL, { mailOn: true });
const R1 = [];
for (const m of UVMAIL) R1.push(await deliver(W1, m));
await t('every e-mail is read and stored (200, the bid path)', () => {
  R1.forEach((r, i) => { assert.strictEqual(r.status, 200, UVMAIL[i].id + ' ' + JSON.stringify(r.body)); assert.ok(Array.isArray(r.body.leads), UVMAIL[i].id + ' not the bid path: ' + JSON.stringify(r.body)); });
  assert.strictEqual(R1[0].body.leads[0].action, 'added'); R1.slice(1).forEach((r, i) => assert.ok(/^(merged|same)$/.test(r.body.leads[0].action), UVMAIL[i + 1].id + ' ' + r.body.leads[0].action));
});
await t('ONE lead: the 11 invitations are one inbox item, named for the project (not its first trade)', () => { const L = live(W1); assert.strictEqual(L.length, 1, JSON.stringify(L.map(x => x.title))); assert.strictEqual(L[0].title, 'UrgentVet - Memphis'); assert.strictEqual(L[0].titleRaw, 'UrgentVet - Memphis - Acoustical Ceilings'); });
/* OWNWEEK (owner 12/9: "stop new-lead and new-bid-invite e-mails" to Estimators — whatever a switch says) + leadsadm.js (an admin
   assigns; the lead waits for the suggested estimator): still ONE alert run for the project, now with no e-mail */
await t('estimator\'s lead e-mails ON: still exactly ONE alert for the 11 invitations, no new-lead e-mail (OWNWEEK); the lead waits for an admin, the estimator suggested', () => {
  const A = alerted(R1); assert.strictEqual(A.length, 1, JSON.stringify(R1.map(r => r.body.alerts))); assert.strictEqual(A[0], R1[0]); assert.strictEqual(A[0].body.alerts.messages, 1);
  assert.strictEqual(W1.sent.length, 0, W1.sent.map(b => b.subject).join(' | '));
  const h = live(W1)[0].hold || {}; assert.strictEqual(h.state, 'held'); assert.strictEqual(h.email, 'gale@grayco-cs.com'); assert.strictEqual(h.field, 'estimator');
});
const IT = live(W1)[0] || {};
await t('the GC list: Loberg (5 trades, due Nov 3 noon) and Brasfield & Gorrie (5 trades incl. flooring, due Nov 4 2 PM)', () => {
  assert.strictEqual(IT.gcs.length, 2, JSON.stringify(IT.gcs));
  const lob = IT.gcs.find(g => /Loberg/.test(g.name)), bag = IT.gcs.find(g => /Brasfield/.test(g.name));
  assert.deepStrictEqual(lob.trades.slice().sort(), ['Acoustical Ceilings', 'Doors, Frames & Hardware', 'Drywall & Framing', 'Membrane Roofing', 'Painting']);
  assert.deepStrictEqual(bag.trades.slice().sort(), ['Acoustical Ceilings', 'Flooring', 'Signage', 'Storefront & Glazing', 'Toilet Accessories']);
  assert.strictEqual(lob.due, '2026-11-03T12:00'); assert.strictEqual(bag.due, '2026-11-04T14:00');
  assert.strictEqual(lob.contact, 'Dana Whitfield'); assert.strictEqual(lob.email, 'estimating@lobergconstruction.com'); assert.strictEqual(bag.phone, '(901) 555-0142');
  assert.match(lob.link, /buildingconnected\.com\/opportunities\//); assert.ok(bag.link, 'a link for B&G');
  assert.ok(lob.packages.some(p => /Bid Package 08/.test(p)), 'the bid package is kept: ' + JSON.stringify(lob.packages));
});
await t('9 trades on the lead, the earliest bid due, both boards, every e-mail kept', () => {
  assert.deepStrictEqual(BM.tradesOf(IT).slice().sort(), NINE.slice().sort());
  assert.strictEqual(IT.bidDue, '2026-11-03T12:00'); assert.strictEqual(IT.flag || '', '');
  assert.ok(IT.sources.some(x => x.name === 'PlanHub') && IT.sources.some(x => x.name === 'BuildingConnected'), JSON.stringify(IT.sources));
  assert.strictEqual(IT.emailIds.length, 11);
  assert.strictEqual(BM.summary(IT).text, '2 GCs · 9 trades');
});
await t('quiet history: "+1 GC: Brasfield & Gorrie, LLC (Flooring)" once, and "+ Loberg …" lines for its new trades', () => {
  const h = IT.history.map(x => x.text);
  assert.strictEqual(h.filter(x => /^\+1 GC: Brasfield & Gorrie, LLC \(Flooring\)$/.test(x)).length, 1, JSON.stringify(h));
  assert.ok(h.some(x => /^\+ Loberg Construction \(Painting\)$/.test(x)), JSON.stringify(h));
  assert.ok(h.every(x => !/^\+1 GC: Loberg/.test(x)), 'the first GC is not "+1"');
});

console.log('BIDMERGE — different projects from the same GC stay separate');
const OTHER = [
  mail('lb-1', BC, 'BuildingConnected', 'Invitation to Bid: Equipment Share - Little Rock - Drywall & Framing', 'Loberg Construction has invited you to bid.', Object.assign({}, LOB, { project_name: 'Equipment Share-Little Rock - OPEN SHOP', address: '7620 Fluid Drive', city: 'Little Rock', state: 'AR', trades: ['Drywall & Framing'], bid_due_date: '2026-11-05', bid_due_time: '16:00', source_board: 'BuildingConnected' })),
  mail('lb-2', BC, 'BuildingConnected', 'Invitation to Bid: UrgentVet - Germantown - Painting', 'Loberg Construction has invited you to bid.', Object.assign({}, LOB, { project_name: 'UrgentVet - Germantown', address: '7850 Poplar Ave', city: 'Germantown', state: 'TN', trades: ['Painting'], bid_due_date: '2026-11-03', bid_due_time: '12:00', source_board: 'BuildingConnected' })),
  mail('lb-3', PH, 'PlanHub', 'Maintenance Shop Construction at GE Patterson Pointe', 'Memphis Housing Authority invitation', { project_name: 'Maintenance Shop Construction at GE Patterson Pointe', gc_name: 'Memphis Housing Authority', submit_to_company: 'Memphis Housing Authority', address: '920 Latham Street', city: 'Memphis', state: 'TN', bid_number: 'CI 26 B 00783', bid_due_date: '2026-11-18', bid_due_time: '18:59', source_board: 'PlanHub' }),
  mail('lb-4', PH, 'PlanHub', 'Maintenance Shop Construction at Kefauver Terrace', 'Memphis Housing Authority invitation', { project_name: 'Maintenance Shop Construction at Kefauver Terrace', gc_name: 'Memphis Housing Authority', submit_to_company: 'Memphis Housing Authority', address: '', city: 'Memphis', state: 'TN', bid_number: 'CI 27 B 00784', bid_due_date: '2026-11-20', bid_due_time: '18:59', source_board: 'PlanHub' })
];
const W2 = world(UVMAIL.slice(0, 1).concat(OTHER), { mailOn: true });
const R2 = []; for (const m of W2.mails) R2.push(await deliver(W2, m));
/* each new project is its own alert. The e-mail goes to the person the lead is assigned to; a lead the e-mail gives no bid due for
   (DUESEEN) is HELD for the suggested estimator (LEADHOLD) and his "assigned to you" notice comes when the hold ends — never a
   second new-lead e-mail, never one e-mail for two projects */
await t('Loberg\'s three projects (UrgentVet Memphis, UrgentVet Germantown, Equipment Share) are three leads, three alerts', () => {
  const L = live(W2); assert.strictEqual(L.filter(x => /Loberg/.test(JSON.stringify(x.gcs))).length, 3, JSON.stringify(L.map(x => x.title)));
  assert.strictEqual(L.length, 5);
  assert.strictEqual(alerted(R2).length, 5, JSON.stringify(R2.map(r => r.body.alerts)));
  R2.forEach((r, i) => assert.strictEqual(r.body.alerts.messages, 1, W2.mails[i].id + ' ' + JSON.stringify(r.body.alerts)));
  const held = L.filter(x => x.hold && x.hold.state === 'held'), now = L.filter(x => !(x.hold && x.hold.state === 'held'));
  held.forEach(x => assert.strictEqual(x.hold.email, 'gale@grayco-cs.com', x.title + ' held for the estimator'));
  now.forEach(x => assert.strictEqual(x.estimatorEmail, 'gale@grayco-cs.com', x.title + ' assigned to the estimator'));
  const NL = newLeadMails(W2); assert.strictEqual(NL.length, now.length, NL.map(b => b.subject).join(' | '));
  now.forEach(x => assert.strictEqual(NL.filter(b => b.subject.includes('New lead: ' + x.title + ' —')).length, 1, x.title + ': ' + NL.map(b => b.subject).join(' | ')));
  assert.strictEqual(W2.sent.length, NL.length, 'nothing else is sent: ' + W2.sent.map(b => b.subject).join(' | '));
});
await t('Memphis Housing Authority: Patterson Pointe and Kefauver Terrace (different bid #s) stay two leads', () => {
  const L = live(W2).filter(x => /Maintenance Shop/.test(x.title)); assert.strictEqual(L.length, 2);
  assert.ok(BM.same(L[0], L[1]).no || !BM.same(L[0], L[1]).ok);
});

console.log('BIDMERGE — the earliest bid due moving sooner: one short note');
const SOON = [UVMAIL[0], UVMAIL[6],
  mail('sn-1', BC, 'BuildingConnected', 'Invitation to Bid: UrgentVet - Memphis - Painting', bcText('Montgomery Martin Contractors', 'Painting', 'Nov 2, 2026 3:00 PM CST'), Object.assign({}, { gc_name: 'Montgomery Martin Contractors', submit_to_company: 'Montgomery Martin Contractors', contact_email: 'bids@mmcontractors.com' },
    { project_name: 'UrgentVet - Memphis - Painting', trades: ['Painting'], bid_due_date: '2026-11-02', bid_due_time: '15:00', source_board: 'BuildingConnected' })),
  mail('sn-2', BC, 'BuildingConnected', 'Reminder to bid - UrgentVet - Memphis', 'Reminder: Montgomery Martin Contractors — due Nov 2, 2026 3:00 PM', Object.assign({}, { gc_name: 'Montgomery Martin Contractors', submit_to_company: 'Montgomery Martin Contractors' },
    { project_name: 'UrgentVet - Memphis', trades: ['Painting', 'Drywall & Framing'], bid_due_date: '2026-11-02', bid_due_time: '15:00', source_board: 'BuildingConnected' }), 'reminder')];
const W3 = world(SOON, { mailOn: true });
/* an admin gives the lead to the estimator after the first invitation; the due dates seen after each e-mail */
const assignW3 = () => { const l = W3.kv('gc_lead_inbox'), x = l[0]; x.estimator = 'Gale Reyes'; x.estimatorEmail = 'gale@grayco-cs.com'; x.hold = Object.assign({}, x.hold, { state: 'assigned' }); W3.tables.gc_lead_inbox_kv.gc_lead_inbox.value = l; };
const R3 = [], DUE3 = []; for (const m of SOON) { R3.push(await deliver(W3, m)); DUE3.push(live(W3)[0].bidDue); if (R3.length === 1) assignW3(); }
const soonQ = () => { const q = (W3.kv('gc_est_mail') || {}).q || {}; return (q['gale@grayco-cs.com'] || []); };
await t('a later GC due Nov 4 changes nothing: the bid due stays Nov 3 noon (the first GC\'s), no "date change" note', () => {
  assert.strictEqual(DUE3[0], '2026-11-03T12:00'); assert.strictEqual(DUE3[1], '2026-11-03T12:00', 'the lead must keep the EARLIEST due, not the last e-mail\'s');
  assert.ok(!R3[1].body.dueMoved && !R3[1].body.sooner, JSON.stringify(R3[1].body)); assert.ok(!live(W3)[0].history.some(h => /📅 Bid due 2026-11-03T12:00 → 2026-11-04/.test(h.text)));
});
/* OWNWEEK: the note goes into the estimator's one batched e-mail (_lib/estmail.js), not an e-mail of its own */
await t('a third GC due Nov 2 3 PM (sooner than Nov 3 noon) → ONE "moved sooner" line for the estimator (batched, OWNWEEK); its reminder → nothing', () => {
  assert.strictEqual(live(W3).length, 1);
  assert.strictEqual(W3.sent.length, 0, W3.sent.map(b => b.subject).join(' | ')); assert.strictEqual(soonQ().length, 1, JSON.stringify(W3.kv('gc_est_mail')));
  assert.strictEqual(soonQ()[0].title, 'UrgentVet - Memphis'); assert.match(soonQ()[0].line, /^Bid due date moved sooner: Mon Nov 2 3:00 PM \(was Tue Nov 3 12:00 PM\)/);
  assert.ok(!R3[1].body.sooner && R3[2].body.sooner && R3[2].body.sooner.sent === 1, JSON.stringify(R3.map(r => r.body.sooner)));
  const it = live(W3)[0]; assert.strictEqual(it.bidDue, '2026-11-02T15:00'); assert.strictEqual(it.bidDueWas, '2026-11-03T12:00'); assert.strictEqual(it.gcs.length, 3);
});
await t('the same sooner date again (a re-run of that e-mail) is never a second note', async () => {
  await deliver(W3, SOON[2]); assert.strictEqual(soonQ().length, 1); assert.strictEqual(soonMails(W3).length, 0); assert.strictEqual(live(W3)[0].bidDue, '2026-11-02T15:00');
});
await t('a date a person typed on the lead stays (no sooner note, no change)', () => {
  const up = BI._test.upsert, rec = (id, due, gc) => ({ id, origin: 'email', source: 'BuildingConnected', title: 'Clinic X - Memphis', city: 'Memphis', bidDue: due, dueToCompany: gc, trades: ['Painting'], plansLinks: [], files: [], emails: [], emailIds: [id], notes: [], contact: {}, addendum: 0 });
  let o = up([], rec('a', '2026-11-10', 'GC A')); o.items[0].bidDue = '2026-11-12'; o.items[0].bidDueManual = true;
  o = up(o.items, rec('b', '2026-11-08', 'GC B')); assert.ok(!o.sooner); assert.strictEqual(o.items[0].bidDue, '2026-11-12'); assert.strictEqual(o.items[0].gcs.length, 2);
});

await t('an invitation whose GC the AI missed is not counted as a second GC (it takes the board\'s one named GC)', () => {
  let r = BM.addGc([BM.gcOf({ title: 'X', source: 'BuildingConnected', trades: ['Painting'] })], BM.gcOf({ title: 'X', source: 'BuildingConnected', dueToCompany: 'Loberg Construction', trades: ['Drywall'] }));
  assert.strictEqual(r.gcs.length, 1); assert.strictEqual(r.gcs[0].name, 'Loberg Construction'); assert.strictEqual(r.gcs[0].trades.join('|'), 'Painting|Drywall');
  r = BM.addGc(r.gcs, BM.gcOf({ title: 'X', source: 'BuildingConnected', dueToCompany: 'Brasfield & Gorrie', trades: ['Tile'] }));
  r = BM.addGc(r.gcs, BM.gcOf({ title: 'X', source: 'BuildingConnected', trades: ['Roofing'] }));
  assert.strictEqual(r.gcs.length, 3, 'two named GCs on the board: an unnamed one stays apart');
});

console.log('BIDMERGE — SALESBLOCK and the Lead Inbox\'s own-id matching');
await t('a sales pitch with the project\'s name is never folded into the lead (added on its own → the Sales & spam filter)', () => {
  const up = BI._test.upsert;
  let items = up([], { id: 'LI-p1', origin: 'email', source: 'BuildingConnected', title: 'UrgentVet - Memphis', city: 'Memphis', bidDue: '2026-11-03', dueToCompany: 'Loberg', trades: [], plansLinks: [], files: [], emails: [], emailIds: ['p1'], notes: [], contact: {}, addendum: 0 }).items;
  const pitch = { id: 'LI-p2', origin: 'email', source: 'Other', title: 'UrgentVet - Memphis', city: 'Memphis', bidDue: '', trades: [], plansLinks: [], files: [], emailIds: ['p2'], notes: [], contact: {}, addendum: 0,
    emails: [{ from: 'growth@leadgenius-marketing.com', subject: 'UrgentVet - Memphis', snippet: 'Hi, I\'m Kyle from LeadGenius. We help contractors like yours get more leads for your business with our AI agents. Can I send details? Book a 15-minute call.' }] };
  const o = up(items, pitch); assert.strictEqual(o.action, 'added'); assert.strictEqual(o.items.filter(x => x.status === 'new').length, 2);
  assert.strictEqual(o.items[0].gcs.length, 1);
});
await t('a portal request and a website lead match only by their own id (never folded into a bid)', () => {
  const up = BI._test.upsert, base = { origin: 'email', source: 'BuildingConnected', title: 'Roof repair - Memphis', city: 'Memphis', bidDue: '2026-11-03', dueToCompany: 'GC', trades: [], plansLinks: [], files: [], emails: [], emailIds: [], notes: [], contact: {}, addendum: 0 };
  let items = up([], Object.assign({ id: 'LI-b1' }, base)).items;
  let o = up(items, Object.assign({}, base, { id: 'LI-portal1', origin: 'portal' })); assert.strictEqual(o.action, 'added');
  o = up(o.items, Object.assign({}, base, { id: 'LI-web1', origin: 'website' })); assert.strictEqual(o.action, 'added'); assert.strictEqual(o.items.length, 3);
  o = up(o.items, Object.assign({}, base, { id: 'LI-portal1', origin: 'portal', scope: 'more' })); assert.strictEqual(o.id, 'LI-portal1');
});

console.log('BIDMERGE — the inbox\'s merged / unmerge (the merge tool\'s undo on the server)');
await t('merged: the target gets every GC, trade, link and e-mail; unmerge takes them off again', () => {
  const up = BI._test.upsert, A = BI._test.applyAct, who = { email: 'office@grayco-cs.com' };
  const rec = (id, title, gc, trade, due, city) => ({ id, origin: 'email', source: 'BuildingConnected', title, city: city || 'Murfreesboro', address: '', bidDue: due, dueToCompany: gc, trades: [trade], plansLinks: [{ url: 'https://app.buildingconnected.com/opportunities/' + id + 'aaaaaaaaaaaa/info' }], files: [], emails: [{ id: 'm' + id, subject: title }], emailIds: ['m' + id], notes: [], contact: {}, addendum: 0 });
  let items = up([], rec('h1', 'Hollister #30684 - Flooring', 'GGC National Contractors', 'Flooring', '2026-11-10')).items;
  items = up(items, rec('h2', 'The Avenue Murfreesboro AW-KK: Stucco', 'Axxys Construction', 'Stucco', '2026-11-09', 'Nashville')).items;   /* filed apart (different city typed) */
  assert.strictEqual(items.length, 2);
  const before = JSON.parse(JSON.stringify(items.find(x => x.id === 'LI-h1') || items[0]));
  const ids = items.map(x => x.id), tgt = ids[0], src = ids[1];
  let r = A(items, { id: src, op: 'merged', into: tgt }, who); assert.ok(!r.err, r.err);
  let T = r.items.find(x => x.id === tgt); assert.strictEqual(T.gcs.length, 2); assert.deepStrictEqual(T.trades.slice().sort(), ['Flooring', 'Stucco']); assert.strictEqual(T.bidDue, '2026-11-09'); assert.strictEqual(T.plansLinks.length, 2);
  assert.ok(T.history.some(h => /Merged/.test(h.text)));
  r = A(r.items, { id: src, op: 'unmerge' }, who); assert.ok(!r.err, r.err);
  T = r.items.find(x => x.id === tgt); const S = r.items.find(x => x.id === src);
  assert.strictEqual(S.status, 'new'); assert.ok(!S.mergedInto);
  assert.strictEqual(T.gcs.length, 1); assert.deepStrictEqual(T.trades, before.trades); assert.strictEqual(T.bidDue, before.bidDue); assert.strictEqual(T.plansLinks.length, 1); assert.deepStrictEqual(T.emailIds, before.emailIds);
});

await t('an Industrial bid lead with a bid due is a bid lead, like Commercial (PMFIELD 639a8a8); a residential one is not', () => {
  const base = { id: 'L-ind', origin: 'manual', bidDue: '2026-12-20' };
  assert.strictEqual(BM.isBidLead(Object.assign({}, base, { leadKind: 'Industrial' })), true);
  assert.strictEqual(BM.isBidLead(Object.assign({}, base, { leadKind: 'Commercial' })), true);
  assert.strictEqual(BM.isBidLead(Object.assign({}, base, { leadKind: 'Government' })), true);
  assert.strictEqual(BM.isBidLead(Object.assign({}, base, { leadKind: 'Residential' })), false);
  assert.strictEqual(BM.isBidLead({ id: 'L-ind2', origin: 'manual', leadKind: 'Industrial' }), false, 'no bid due, no bid source: not a bid');
});

console.log('BIDMERGE — the CRM page');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const LIB = fs.readFileSync(path.join(FN, '_lib/bid-merge.js'), 'utf8');
await t('the patch is in once, the rules are the server\'s copied verbatim, the hooks are there', () => {
  assert.strictEqual(HTML.split('<script id="gc-patch-bidmerge">').length, 2);
  const core = LIB.slice(LIB.indexOf('/* CORE-BEGIN'), LIB.indexOf('/* CORE-END */') + 14); assert.ok(HTML.includes(core), 'core verbatim');
  assert.strictEqual(HTML.split('/* patch BIDMERGE */').length - 1, 9);
  ['window._gcBidMerge.fromItem(l, it, prev)', 'act: act,', 'window._gcBidMerge.rowTag(l)', 'window._gcBidMerge.paneHtml(l)', "arr(l.gcs).forEach(function(g){ add(g && g.name); })", 'W._gcBidMerge.chip(l)', "it('data-gcl-bidmerge'", 'data-gcl-bidmerge title='].forEach(h => assert.ok(HTML.includes(h), h));
});
/* ── the CRM's OWN save path, its real code taken from index.html: the disk guard under IndexedDB ("WHAT YOU TYPED STAYS
   TYPED": repair / meld) and the cloud push (patch N "FIELD AND DESK SHARE RIGHT AWAY": union). Each runs in its own small
   context; one line hands out the function the script keeps to itself. ── */
function realCtx(){
  const noop = () => {}, store = {};
  class IDBObjectStore {} IDBObjectStore.prototype.put = function(v, k){ return { v, k }; }; IDBObjectStore.prototype.get = function(){ return { addEventListener: noop }; };
  const W = { console: { log: noop, warn: noop }, setTimeout: () => 0, setInterval: () => 0, clearInterval: noop, clearTimeout: noop, IDBObjectStore,
    document: { addEventListener: noop, removeEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], hidden: false, visibilityState: 'visible', createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop }), body: { appendChild: noop }, head: { appendChild: noop } },
    addEventListener: noop, removeEventListener: noop, navigator: { onLine: true }, location: { href: 'https://app.local/', hash: '' }, performance: { now: () => Date.now() },
    fetch: () => Promise.reject(new Error('offline')), Promise, JSON, Math, Date, Object, Array, String, Number, RegExp, Map, Set, WeakMap, isFinite, isNaN, parseInt, encodeURIComponent };
  W.Storage = function(){}; W.Storage.prototype = { getItem(k){ return store[k] || null; }, setItem(k, v){ store[k] = String(v); }, removeItem(k){ delete store[k]; } };
  W.localStorage = Object.create(W.Storage.prototype); W.window = W; W.self = W; vm.createContext(W); return W;
}
function realBlock(marker, hook, add){ const i = HTML.indexOf(marker); assert.ok(i > 0, marker); const a = HTML.lastIndexOf('<script', i), b = HTML.indexOf('</script>', i); const src = HTML.slice(HTML.indexOf('>', a) + 1, b); assert.strictEqual(src.split(hook).length, 2, hook); return src.replace(hook, add + hook); }
const KEEP = realCtx(); vm.runInContext(realBlock('if(window.__GC_KEEPFOREVER__) return;', 'var lastGood = {};', 'window.__bmRepair = repair; '), KEEP);
const LIVE = realCtx(); vm.runInContext(realBlock('if(window.__GC_LIVE_N__) return;', 'window._gcLiveStatus = function(){', 'window.__bmUnion = union; '), LIVE);
const J = v => JSON.parse(JSON.stringify(v));
await t('the CRM\'s own save path (real code): a field simply left out of a saved lead comes back — from the disk guard AND from the cloud push', () => {
  const snap = { id: 'L1', name: 'Rothys - Nashville, TN: Drywall & Framing', trades: ['Drywall & Framing'], updatedAt: '2026-11-02T10:00:00.000Z' };
  const merged = Object.assign({}, snap, { name: 'Rothys - Nashville, TN', nameWas: snap.name, gcs: [{ key: 'a' }, { key: 'b' }], mergedFrom: ['L2'], updatedAt: '2026-11-02T11:00:00.000Z' });
  const undone = Object.assign({}, snap, { updatedAt: '2026-11-02T12:00:00.000Z' }), tomb = Object.assign({}, undone, { nameWas: null, gcs: null, mergedFrom: null });
  KEEP.__GC_DELETING_AT__ = 0;
  let d = J(KEEP.__bmRepair('leads', [merged], [undone]))[0];
  assert.ok(d.gcs && d.gcs.length === 2 && d.nameWas && d.name === snap.name, 'disk guard: the old name back, gcs / nameWas back (what the probe saw) ' + JSON.stringify(d));
  d = J(KEEP.__bmRepair('leads', [merged], [tomb]))[0]; assert.strictEqual(d.gcs.length, 2, 'disk guard: a null loses to a value outside a delete');
  KEEP.__GC_DELETING_AT__ = Date.now(); assert.strictEqual(KEEP.__bmRepair('leads', [merged], [tomb]), null, 'disk guard: a person\'s delete under way — the write goes through as it is');
  let c = J(LIVE.__bmUnion('leads', [merged], [undone], new Date().toISOString()))[0];
  assert.ok(c.gcs && c.gcs.length === 2 && c.name === snap.name, 'cloud push: Object.assign(cloud, local) brings the left-out fields back ' + JSON.stringify(c));
  c = J(LIVE.__bmUnion('leads', [merged], [tomb], new Date().toISOString()))[0];
  assert.ok(c.gcs === null && c.nameWas === null && c.mergedFrom === null && c.name === snap.name, 'cloud push: an explicit null is kept ' + JSON.stringify(c));
});

/* the page script in a small fake browser: the Leads hub kit, 🗑 Recently deleted (_gcLDEL), the Lead Inbox, gc_kv */
function page(leads, opt){
  opt = opt || {};
  const i = HTML.indexOf('<script id="gc-patch-bidmerge">'), code = HTML.slice(HTML.indexOf('>', i) + 1, HTML.indexOf('</script>', i));
  const noop = () => {}, store = {}, acts = [], trash = {};
  const el = () => ({ style: {}, setAttribute: noop, getAttribute: () => null, appendChild: noop, remove: noop, addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], classList: { add: noop, remove: noop, contains: () => false } });
  const doc = { addEventListener: noop, removeEventListener: noop, getElementById: () => null, querySelector: () => null, createElement: el, head: el(), body: el(), documentElement: el() };
  let LIST = leads.slice(), DISK = J(leads), CLOUD = J(leads);
  const round = n => {   /* a save: the disk (through the real guard), the cloud (the real push), and back again (through the guard) */
    KEEP.__GC_DELETING_AT__ = W.__GC_DELETING_AT__ || 0;
    DISK = J(KEEP.__bmRepair('leads', DISK, n) || n);
    CLOUD = J(LIVE.__bmUnion('leads', CLOUD, DISK, new Date().toISOString()));
    LIST = DISK = J(KEEP.__bmRepair('leads', DISK, CLOUD) || CLOUD);
  };
  const W = { document: doc, console: { log: noop, warn: noop }, setTimeout: (f, ms) => setTimeout(f, (ms || 0) / 100),   /* the page's timers, 100× faster */ clearTimeout: noop, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); } }, Date, JSON, Math, Promise, Object, Array, String, Number, RegExp, isFinite, isNaN, parseInt, encodeURIComponent };
  W.window = W;
  const kv = {};
  W.fetch = async (u, o) => { u = String(u); o = o || {};
    if (/gc_kv\?key=eq\./.test(u)) { const k = decodeURIComponent(/key=eq\.([^&]+)/.exec(u)[1]); return { ok: true, json: async () => (kv[k] ? [{ value: kv[k] }] : []) }; }
    if (/gc_kv\?on_conflict/.test(u)) { writes.push('kv'); const b = JSON.parse(o.body); kv[b.key] = b.value; return { ok: true }; }
    return { ok: false, status: 404, json: async () => ({}) }; };
  const writes = [];
  W._gcLeadsHubKit = { all: () => LIST.filter(l => !trash[l.id]), setLeads: mut => { writes.push('setLeads'); const n = mut(LIST.slice()); if (Array.isArray(n)) { round(n); return Promise.resolve(true); } return Promise.resolve(false); }, me: () => 'Office Person' };
  W._gcLeadsHub = { kit: W._gcLeadsHubKit, redraw: noop };
  W._gcLDEL = { who: () => ({ all: opt.role !== 'pm', email: 'office@grayco-cs.com' }),
    /* as the real one: a delete opens the delete window, a restore closes it; both go through the same save path */
    remove: async ids => { writes.push('remove'); W.__GC_DELETING_AT__ = Date.now(); ids.forEach(id => { trash[id] = LIST.find(l => l.id === id); }); CLOUD = CLOUD.filter(l => !trash[l.id]); round(LIST.filter(l => !trash[l.id])); return { ok: true, deleted: ids.length, ids }; },
    restore: async ids => { writes.push('restore'); W.__GC_DELETING_AT__ = 0; const back = ids.map(id => trash[id]).filter(Boolean); ids.forEach(id => { delete trash[id]; }); round(LIST.concat(back)); return { ok: true, restored: back.length }; } };
  W._gcLeadInbox = { act: b => { writes.push('act'); acts.push(b); return Promise.resolve(); } };
  vm.createContext(W); vm.runInContext(code, W);
  return { W, B: W._gcBidMerge, list: () => LIST, trash, acts, kv, writes, edit: (id, f) => { LIST = LIST.map(l => l.id === id ? f(Object.assign({}, l)) || l : l); }, cloud: () => CLOUD, disk: () => DISK };
}
const FAKE = [
  { id: 'LEADIN-aaa1', inboxId: 'LI-aaa1', name: 'UrgentVet - Memphis - Drywall & Framing', source: 'BuildingConnected', city: 'Memphis', address: '8050 Dexter Road, Suite 103, Memphis, TN 38016', bidDue: '2026-11-03T12:00', dueToCompany: 'Loberg Construction', email: 'estimating@lobergconstruction.com', phone: '(847) 392-4300', contactName: 'Dana Whitfield', trades: ['Drywall & Framing'], estimator: 'Gale Reyes', docs: [{ ref: 'sb:crm-files/a.pdf', name: 'A1.pdf', hash: 'a' }], notes: 'Plans in A1', activity: [{ type: 'note', text: 'called Dana', at: '2026-10-30T15:00:00Z', by: 'Gale' }], inboxAt: '2026-10-29T18:51:00Z', stage: 'New Lead', leadKind: 'Commercial' },
  { id: 'LEADIN-aaa2', inboxId: 'LI-aaa2', name: 'UrgentVet - Memphis (Painting)', source: 'BuildingConnected', city: 'Memphis', address: '8050 Dexter Rd, Memphis, TN', bidDue: '2026-11-03T12:00', dueToCompany: 'Loberg Construction', trades: ['Painting'], docs: [{ ref: 'sb:crm-files/b.pdf', name: 'Spec.pdf', hash: 'b' }], inboxAt: '2026-10-29T19:00:00Z', stage: 'New Lead', leadKind: 'Commercial' },
  { id: 'LEADIN-aaa3', inboxId: 'LI-aaa3', name: 'UrgentVet Memphis TN', source: 'PlanHub', city: 'Memphis', address: 'Memphis, TN 38016', bidDue: '2026-11-04T14:00', dueToCompany: 'Brasfield & Gorrie, LLC', dueToContact: 'Marcus Hale', dueToPhone: '(901) 555-0142', trades: ['Flooring', 'Signage'], notes: 'B&G wants alternates', plansLinks: [{ url: 'https://app.planhub.com/project/details/5d1b2c3a-7e44', board: 'PlanHub' }], inboxAt: '2026-10-30T10:00:00Z', stage: 'New Lead', leadKind: 'Commercial' },
  { id: 'LEADIN-bbb1', inboxId: 'LI-bbb1', name: 'Equipment Share-Little Rock - OPEN SHOP', source: 'BuildingConnected', city: 'Little Rock', address: '7620 Fluid Drive, Little Rock, AR 72206', bidDue: '2026-11-05T16:00', dueToCompany: 'Loberg Construction', trades: ['Drywall & Framing'], inboxAt: '2026-10-28T10:00:00Z', stage: 'New Lead', leadKind: 'Commercial' },
  { id: 'LEADIN-ccc1', inboxId: 'LI-ccc1', name: 'Maintenance Shop Construction at GE Patterson Pointe', source: 'PlanHub', city: 'Memphis', address: '920 Latham Street, Memphis, TN 38106', bidDue: '2026-11-18T18:59', dueToCompany: 'Memphis Housing Authority', bidNumber: 'CI 26 B 00783', stage: 'New Lead' },
  { id: 'LEADIN-ccc2', inboxId: 'LI-ccc2', name: 'Maintenance Shop Construction at Kefauver Terrace', source: 'PlanHub', city: 'Memphis', address: 'Memphis, TN 38106', bidDue: '2026-11-20T18:59', dueToCompany: 'Memphis Housing Authority', bidNumber: 'CI 27 B 00784', stage: 'New Lead' },
  { id: 'LW1', name: 'UrgentVet - Memphis', websiteLead: true, origin: 'website', source: 'Website (grayco-cs.com)', city: 'Memphis', stage: 'New Lead' }
];
await t('dry run: one group (the 3 UrgentVet leads), nothing changed; same-GC and same-owner projects are not grouped; a website lead never', () => {
  const P = page(FAKE);
  const g = P.B.groups(); assert.strictEqual(g.length, 1, JSON.stringify(g.map(x => x.ids)));
  assert.strictEqual(JSON.stringify(g[0].ids.slice().sort()), JSON.stringify(['LEADIN-aaa1', 'LEADIN-aaa2', 'LEADIN-aaa3'])); assert.strictEqual(g[0].keeper, 'LEADIN-aaa1');
  assert.strictEqual(g[0].gcs.length, 2); assert.strictEqual(g[0].due, '2026-11-03T12:00'); assert.ok(g[0].why.length);
  assert.strictEqual(P.B.count(), 1); assert.strictEqual(P.B.label(), '🔗 Merge duplicate bid leads (1)');
  assert.strictEqual(P.list().length, FAKE.length); assert.strictEqual(JSON.stringify(P.list()), JSON.stringify(FAKE)); assert.strictEqual(P.acts.length, 0);
});
await t('the dry run (open + the groups + the count + the row tags) writes nothing and changes no lead', async () => {
  const P = page(FAKE), before = JSON.stringify(P.list());
  P.B.groups(); P.B.count(); P.B.label(); P.B.show(); P.list().forEach(l => { P.B.rowTag(l); P.B.chip(l); P.B.paneHtml(l); });
  P.B.open(); await new Promise(r => setImmediate(r)); P.B.close();
  assert.strictEqual(P.writes.length, 0, JSON.stringify(P.writes)); assert.strictEqual(JSON.stringify(P.list()), before);
});
await t('a PM does not get the tool', () => { const P = page(FAKE, { role: 'pm' }); assert.strictEqual(P.B.can(), false); assert.strictEqual(P.B.count(), 0); });
await t('merge: the kept lead lists both GCs and every trade, contact, file, link, note and history line; the copies go to Recently deleted; the inbox is told', async () => {
  const P = page(FAKE);
  const g = P.B.groups(); const r = await P.B.apply(g.map(x => ({ keeper: x.keeper, ids: x.ids })));
  assert.ok(r && r.ok, JSON.stringify(r)); assert.strictEqual(r.groups, 1); assert.strictEqual(JSON.stringify(r.folded.slice().sort()), JSON.stringify(['LEADIN-aaa2', 'LEADIN-aaa3']));
  const K = P.list().find(l => l.id === 'LEADIN-aaa1');
  assert.strictEqual(P.list().length, FAKE.length - 2); assert.ok(P.trash['LEADIN-aaa2'] && P.trash['LEADIN-aaa3'], 'in Recently deleted');
  assert.strictEqual(K.gcs.length, 2); assert.strictEqual(BM.tradesOf(K).slice().sort().join('|'), 'Drywall & Framing|Flooring|Painting|Signage');
  const bg = K.gcs.find(x => /Brasfield/.test(x.name)); assert.strictEqual(bg.contact, 'Marcus Hale'); assert.strictEqual(bg.phone, '(901) 555-0142'); assert.strictEqual(bg.due, '2026-11-04T14:00');
  assert.strictEqual(K.docs.map(d => d.name).sort().join('|'), 'A1.pdf|Spec.pdf'); assert.strictEqual(K.plansLinks.length, 1); assert.match(K.notes, /Plans in A1/); assert.match(K.notes, /B&G wants alternates/);
  assert.ok(K.activity.some(a => a.text === 'called Dana')); assert.ok(K.activity.some(a => a.type === 'bidmerge' && /Merged 2 duplicate bid leads/.test(a.text)));
  assert.strictEqual(K.estimator, 'Gale Reyes'); assert.strictEqual(K.bidDue, '2026-11-03T12:00'); assert.strictEqual(K.mergedFrom.slice().sort().join('|'), 'LEADIN-aaa2|LEADIN-aaa3');
  assert.strictEqual(P.acts.map(a => a.op + ':' + a.id + '>' + a.into).sort().join('|'), 'merged:LI-aaa2>LI-aaa1|merged:LI-aaa3>LI-aaa1');
  assert.strictEqual(P.kv.gc_bidmerge_log.entries.length, 1);
  assert.match(P.B.rowTag(K), /2 GCs · 4 trades/); assert.match(P.B.paneHtml(K), /2 GCs invited us · 4 trades/); assert.match(P.B.paneHtml(K), /Marcus Hale/);
  assert.strictEqual(P.B.count(), 0, 'nothing left to merge');
  /* undo */
  const u = await P.B.undo(); assert.strictEqual(u, true);
  assert.strictEqual(P.list().length, FAKE.length);
  /* exactly as before: the same keys (none added, none blanked), the same values; only the save stamps are new */
  /* the null tombstone counts as "not there"; nothing else is excused (not '' or [], not a value) */
  const STAMP = { updatedAt: 1, savedAt: 1, restoredAt: 1, restoredBy: 1 }, str = v => v === undefined || v === null ? 'undefined' : JSON.stringify(v);
  const exact = src => { const bad = []; ['LEADIN-aaa1', 'LEADIN-aaa2', 'LEADIN-aaa3'].forEach(id => { const a = FAKE.find(l => l.id === id), b = (src || P.list()).find(l => l.id === id);
    if (!b) { bad.push(id + ' missing'); return; } Object.keys(Object.assign({}, a, b)).forEach(k => { if (!STAMP[k] && str(a[k]) !== str(b[k])) bad.push(id + '.' + k + ': ' + str(a[k]).slice(0, 60) + ' → ' + str(b[k]).slice(0, 60)); }); }); return bad; };
  assert.deepStrictEqual(exact(), [], 'the screen'); assert.deepStrictEqual(exact(P.disk()), [], 'the disk'); assert.deepStrictEqual(exact(P.cloud()), [], 'the cloud');
  const K2 = P.list().find(l => l.id === 'LEADIN-aaa1'); assert.ok(['gcs', 'bidMerge', 'nameWas', 'mergedFrom'].every(k => K2[k] === null), 'the merged fields are tombstoned (null): ' + JSON.stringify(K2));
  /* a background copy of the list that still had the merged lead brings gcs / nameWas back onto the undo's own save → put back again */
  const M = JSON.parse(JSON.stringify(P.kv.gc_bidmerge_log.entries[0].before[0]));
  P.edit('LEADIN-aaa1', l => Object.assign(l, { gcs: [{ key: 'x', name: 'Stale GC' }], nameWas: 'stale', name: l.name })); P.W.__GC_DELETING_AT__ = 0;
  await new Promise(r => setTimeout(r, 200));
  assert.deepStrictEqual(exact(), [], 'a merged field that came back is taken off again');
  /* …but never over a person's own change made after the undo */
  P.edit('LEADIN-aaa1', l => Object.assign(l, { notes: 'typed after the undo', updatedAt: new Date(Date.now() + 1000).toISOString() }));
  await new Promise(r => setTimeout(r, 200));
  assert.strictEqual(P.list().find(l => l.id === 'LEADIN-aaa1').notes, 'typed after the undo'); void M;
  assert.ok(P.list().find(l => l.id === 'LEADIN-aaa3'), 'the copy is back');
  assert.strictEqual(P.acts.slice(2).map(a => a.op + ':' + a.id).sort().join('|'), 'unmerge:LI-aaa2|unmerge:LI-aaa3');
  assert.ok(P.kv.gc_bidmerge_log.entries[0].undone); assert.strictEqual(P.B.count(), 1);
});
await t('fromItem: the inbox item\'s GC list and "+1 GC" lines reach the lead (once)', () => {
  const P = page([]), l = { id: 'LEADIN-x', activity: [] };
  P.B.fromItem(l, IT); P.B.fromItem(l, IT);
  assert.strictEqual(l.gcs.length, 2); assert.strictEqual(l.trades.length, 9); assert.strictEqual(l.activity.filter(a => /^\+1 GC/.test(a.text)).length, 1);
  assert.match(P.B.rowTag(l), /· 2 GCs · 9 trades/);
});

console.log('BIDMERGE — the real-data mirror (read only)');
await t('duplicate bid lead groups in the mirror today', () => {
  const f = MIRRORS.find(p => { try { return fs.statSync(p).size > 0; } catch (e) { return false; } });
  if (!f) { console.log('    (no mirror file found — skipped)'); return; }
  const rows = JSON.parse(fs.readFileSync(f, 'utf8')), row = rows.find(r => r && r.key === 'leads');
  let L = row ? (row.v !== undefined ? row.v : row.value) : []; if (typeof L === 'string') L = JSON.parse(L);
  const bids = L.filter(l => BM.liveLead(l) && BM.isBidLead(l)), g = BM.groups(L);
  console.log('    mirror ' + f + ' (' + (row && row.updated_at) + '): ' + L.length + ' leads, ' + bids.length + ' open bid leads, ' + g.length + ' duplicate group(s), ' + g.reduce((t, x) => t + x.ids.length - 1, 0) + ' extra lead(s)');
  g.forEach(x => console.log('      · ' + x.leads.map(l => '"' + l.name + '"').join(' + ') + '  [' + x.why.join('; ') + ']  GCs: ' + x.gcs.map(y => y.name).join(', ')));
  /* never: the two Memphis Housing Authority projects */
  assert.ok(!g.some(x => x.leads.some(l => /Patterson/.test(l.name)) && x.leads.some(l => /Kefauver/.test(l.name))), 'MHA projects stay apart');
  g.forEach(x => { for (let i = 0; i < x.leads.length; i++) for (let j = i + 1; j < x.leads.length; j++) assert.ok(!BM.same(x.leads[i], x.leads[j]).no, 'no hard conflict inside a group'); });
});

console.log(failed ? 'FAILED ' + passed + '/' + (passed + failed) : 'OK ' + passed + '/' + passed);
process.exit(failed ? 1 : 0);
