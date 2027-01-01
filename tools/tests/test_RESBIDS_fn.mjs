// test_RESBIDS_fn.mjs [worktree] — patch RESBIDS (owner 12/16: "jobs that aren't commercial leads that I put priority 10 go on private bids if it
// even goes on there. I kinda don't want those residential ones' whole jobs going to bid. Maybe trade by trade …").
// Offline: the REAL bid-hub.js (op postjob) on qaa_world's in-memory Supabase, the real prio10 / adminpost / ppready / resbids rules.
// Made-up people and leads; roles only. Nothing leaves this computer; no sub is e-mailed or texted.
//   R. a residential lead (priority 10): setting it to 10 posts nothing; 📢 Ready to post (automation-made draft) is refused; a post with no
//      trades (📢 Put selected) is refused; trade by trade → 🔒 private even when 🌐 was sent; 🏠 Whole job only as a person's choice;
//      🌐 public only with the sheet's own residential public choice; a job already public stays as it is (no live change)
//   C. a commercial lead (priority 10): exactly as before (no trades OK, Ready to post OK, public OK)
//   K. the rule: which leads are residential; which bid jobs are "residential and public"
//   P. owner 12/16 (all leads): a lead set to priority 10 → ONE pre-filled ✅ Approvals card for whoever set it (an automation → the estimator;
//      none → the Owners), a 🔔 (no text unless the bid is due within 48 h → urgent), 0 postings until ✅ Post it; Post it → the reviewed
//      fields; ✖ Don't post → nothing posted, the card archived; residential → 🔒 private + trade by trade
// Usage: node tools/tests/test_RESBIDS_fn.mjs [worktree]
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, PDF, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); };
W.install();
Object.assign(process.env, { CRM_URL: 'https://crm.grayco-cs.com' });
['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'RESEND_API_KEY'].forEach(k => delete process.env[k]);
const OUT = [];
const base = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = new URL(String(url));
  if (u.host === 'api.twilio.com' || u.host === 'api.resend.com') { OUT.push(u.host); return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ id: 'x' }), text: async () => '{}' }; }
  return base(url, init); };
const F = W.fns(BUILD);
let RB = null; try { RB = require(path.join(FN, '_lib/resbids.js')); } catch (e) { RB = null; }
const PPR = require(path.join(FN, '_lib/ppready.js'));
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const hub = async (tok, body) => { const r = await F.hub.handler({ httpMethod: 'POST', headers: { origin: 'https://app.local', authorization: 'Bearer ' + tok }, queryStringParameters: {}, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };

/* ════ the world (made up) ════ */
const OWN = 'owner@grayco-cs.com', EST = 'est@grayco-cs.com';
const SID = e => 'st_' + e.split('@')[0].replace(/[^a-z0-9]+/g, '_');
W.H.resetCloud(); ['subs', 'vendors', 'schedule', 'estimates', 'projectDocs', 'gc_job_messages'].forEach(k => W.H.cset(k, []));
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', active: true });
[[OWN, 'Demo Owner'], [EST, 'Demo Estimator']].forEach(([e, n], i) => { putRow('users', SID(e), { id: SID(e), email: e, name: n, role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-r' + i }, { user_id: SID(e), email: e }); ACC[e] = { pw: 'x', id: 'auth-r' + i }; });
const AT = '2026-12-15T15:00:00.000Z';
const P10 = { priority: 10, prioritySetAt: AT, prioritySetBy: 'Demo Owner', estimator: 'Demo Estimator', estimatorEmail: EST };
const L = (id, name, extra) => Object.assign({ id, name, address: id + '0 Demo Way', bidDue: '2026-12-29' }, P10, extra || {});
const LEADS = [
  L('R1', 'Demo Rose Kitchen', { type: 'Residential Reno' }),
  L('R2', 'Demo Reed Bath', { type: 'Bath', source: 'CompanyCam' }),
  L('R3', 'Demo Rye Whole Home', { type: 'Whole-Home Reno' }),
  L('R4', 'Demo Rush Roof Claim', { type: 'Insurance Claim' }),
  L('R5', 'Demo Ruby Addition', { type: 'Addition' }),
  L('R6', 'Demo Rowan Porch', { type: 'Residential Reno' }),
  L('R7', 'Demo Raven Deck', { type: 'Residential Reno', priority: 4 }),
  L('C1', 'Demo Cedar Clinic', { type: 'Commercial Reno' }),
  L('C2', 'Demo Cove Office TI', { type: 'Commercial TI' }),
  L('C3', 'Demo Crest Church Roof', { type: 'Roofing', leadKind: 'commercial', source: 'BuildingConnected' }),
  L('C4', 'Demo Cliff Depot', { type: 'Commercial Reno' }),
  L('P1', 'Demo Pine Clinic', { type: 'Commercial Reno', city: 'Memphis', state: 'TN', scope: 'Interior refresh, 4,000 SF', trades: ['Drywall', 'Paint'], files: [{ ref: 'sb:crm-files/leads/p1-plans.pdf', name: 'A-1 Plans.pdf', type: 'application/pdf', size: 700 }, { ref: 'sb:crm-files/leads/p1-form.pdf', name: 'Bid Form.pdf', type: 'application/pdf', size: 700, category: 'bidform' }] }),
  L('P2', 'Demo Poplar Office', { type: 'Commercial Reno', trades: ['Flooring'] }),
  L('P3', 'Demo Plum Bath', { type: 'Bath', trades: ['Tile', 'Plumbing'] }),
  L('P4', 'Demo Palm Depot', { type: 'Commercial Reno', prioritySetBy: 'Auto: rule' }),
  L('P5', 'Demo Pecan Shop', { type: 'Commercial Reno', prioritySetBy: 'Auto: rule', estimator: '', estimatorEmail: '' }),
  L('P6', 'Demo Peach Hall', { type: 'Commercial Reno', bidDue: '2026-12-17T14:00' })
];
STORE.set('crm-files/leads/p1-plans.pdf', PDF('p1-plans.pdf'));
W.H.cset('leads', LEADS); W.H.cset('projects', []);
W.H.cset('gc_lead_keep', { recs: [] });
const OT = tokOf(OWN), ET = tokOf(EST);
const byId = id => LEADS.find(l => l.id === id);
const jobsFor = id => rowsOf('jobs').map(r => r.data).filter(j => j && j.crmLeadId === id);
const post = (tok, id, extra) => hub(tok, Object.assign({ op: 'postjob', leadId: id, title: byId(id).name, address: byId(id).address, due: '2026-12-28', ourDue: '2026-12-29', visibility: 'private', trades: ['Drywall'], files: [], links: [] }, extra || {}));
const readyCtx = drafts => ({ get: async () => ({ drafts }), cas: async f => f({ drafts }), now: () => Date.parse(AT), postjob: (w, b) => F.hub._ops.postjob(w, b) });
const RE = { email: EST, name: 'Demo Estimator', estimator: true };
const draftFor = (did, id) => ({ id: did, itemId: 'LI-' + did, state: 'open', mode: 'post', leadId: id, estimatorEmail: EST, body: { title: byId(id).name, address: byId(id).address, visibility: 'private', trades: ['Roofing'], leadId: id }, files: [] });

(async () => {
  console.log('K. the rule');
  ok('K0 the shared rule file exists (netlify/functions/_lib/resbids.js)', !!RB);
  if (!RB) { const pass = R.filter(Boolean).length; console.log(`\nRESBIDS_fn ${pass}/${R.length} passed`); process.exit(1); }
  const kinds = { 'Residential Reno': RB.kindOf({ type: 'Residential Reno' }), 'Whole-Home Reno': RB.kindOf({ type: 'Whole-Home Reno' }), 'Insurance Claim': RB.kindOf({ type: 'Insurance Claim' }),
    'CompanyCam, no type': RB.kindOf({ source: 'CompanyCam' }), 'Commercial Reno': RB.kindOf({ type: 'Commercial Reno' }), 'Commercial TI': RB.kindOf({ type: 'Commercial TI' }),
    'Roofing from a plan room': RB.kindOf({ type: 'Roofing', source: 'PlanHub' }), 'Roofing, leadKind commercial': RB.kindOf({ type: 'Roofing', leadKind: 'commercial' }), 'nothing': RB.kindOf({ name: 'x' }) };
  ok('K1 residential: Residential Reno, Whole-Home Reno, Insurance Claim, a CompanyCam lead', ['Residential Reno', 'Whole-Home Reno', 'Insurance Claim', 'CompanyCam, no type'].every(k => kinds[k] === 'residential'), kinds);
  ok('K2 commercial: Commercial Reno / TI, a plan-room bid, leadKind commercial; nothing said → "" (today\'s behavior)', ['Commercial Reno', 'Commercial TI', 'Roofing from a plan room', 'Roofing, leadKind commercial'].every(k => kinds[k] === 'commercial') && kinds.nothing === '', kinds);
  ok('K3 publicRes: a residential job on the portal and 🌐 public → yes; private / archived / commercial → no',
    RB.publicRes({ visibility: 'public', status: 'open' }, { type: 'Bath' }) === true && RB.publicRes({ visibility: 'private', status: 'open' }, { type: 'Bath' }) === false
    && RB.publicRes({ visibility: 'public', status: 'archived' }, { type: 'Bath' }) === false && RB.publicRes({ visibility: 'public', status: 'open' }, { type: 'Commercial Reno' }) === false
    && RB.publicRes({ visibility: 'public', status: 'open', projectType: 'residential' }, null) === true);

  console.log('R. a residential lead at priority 10');
  const j0 = rowsOf('jobs').length;
  W.H.cset('leads', LEADS.map(l => l.id === 'R7' ? Object.assign({}, l, { priority: 10, prioritySetAt: '2026-12-16T15:00:00.000Z' }) : l));
  await new Promise(r0 => setTimeout(r0, 30));
  ok('R1 a residential lead set to priority 10 → nothing goes on the bid portal by itself', rowsOf('jobs').length === j0 && !jobsFor('R7').length);
  let r = await PPR.post('D1', RE, readyCtx({ D1: draftFor('D1', 'R1') }));
  ok('R2 📢 Ready to post (the automation\'s prepared draft) on a residential P10 lead → refused, nothing posted', r.code === 409 && r.error === RB.MSG_READY && !jobsFor('R1').length, r);
  r = await hub(ET, { op: 'postjob', leadId: 'R1', title: byId('R1').name, address: byId('R1').address, visibility: 'private', trades: [], due: '2026-12-28', files: [], links: [] });
  ok('R3 📢 Put selected (no trades = the whole job) on a residential P10 lead → refused, nothing posted', r.code === 409 && r.j.error === RB.MSG_TRADES && !jobsFor('R1').length, r);
  r = await post(ET, 'R2', { visibility: 'public', trades: ['Tile'] });
  const j2 = jobsFor('R2')[0] || {};
  ok('R4 trade by trade (Tile) with 🌐 sent → posted 🔒 private, only that trade', r.code === 200 && r.j.visibility === 'private' && j2.visibility === 'private' && j2.tradesSought === 'Tile', { r, vis: j2.visibility, t: j2.tradesSought });
  r = await post(ET, 'R3', { trades: [], wholeJob: true });
  const j3 = jobsFor('R3')[0] || {};
  ok('R5 🏠 Whole job chosen by a person → posted, 🔒 private', r.code === 200 && j3.visibility === 'private' && j3.resMode === 'whole', { r, j3: { v: j3.visibility, m: j3.resMode } });
  r = await post(OT, 'R4', { visibility: 'public', trades: ['Roofing'], resPublic: true, files: [{ ref: 'sb:crm-files/leads/p1-plans.pdf', name: 'A-1 Plans.pdf', type: 'application/pdf', size: 700 }] });   /* patch PLANSPUB: public only with plans */
  ok('R6 🌐 public only with the sheet\'s own residential public choice (an Owner) → public', r.code === 200 && (jobsFor('R4')[0] || {}).visibility === 'public', r);
  /* a residential job already public before this change: its edit keeps it public (no live data changed) */
  putRow('jobs', 'J_OLD', { id: 'J_OLD', title: 'Demo Ruby Addition', address: 'R50 Demo Way', crmLeadId: 'R5', status: 'open', visibility: 'public', draft: false, postedAt: AT, postedBy: OWN, publishedAt: AT, publishedBy: OWN, bidDueDate: '2026-12-28', tradesSought: '' }, { job_id: 'J_OLD' });
  r = await post(ET, 'R5', { jobId: 'J_OLD', visibility: 'public', trades: ['Framing'], scope: 'edited' });
  ok('R7 a residential job already 🌐 public → an edit saves and it stays public (only a person\'s Make private / Take down changes it)', r.code === 200 && rowData('jobs/J_OLD').visibility === 'public' && rowData('jobs/J_OLD').status === 'open', r);

  console.log('C. a commercial lead at priority 10: an admin posts it; the estimator\'s try goes to the admins');
  /* patch BPREADY (owner 12/28: "9 needs approval for portal to admin" · "Priority 10 go auto" when an admin set it): what an estimator, a PM or the office posts goes to the admins as a filled-in card */
  const RO = { email: OWN, name: 'Demo Owner', owner: true, adm: true }; for (const id of ['C1', 'C2', 'C4']) { r = await post(ET, id); ok('C0 the estimator posts ' + id + ' → sent to an admin, nothing on the portal', r.code === 409 && /Sent to an admin/.test(r.j.error) && !jobsFor(id).length, r); }
  r = await hub(OT, { op: 'postjob', leadId: 'C1', title: byId('C1').name, address: byId('C1').address, visibility: 'private', trades: [], due: '2026-12-28', files: [], links: [] });
  ok('C1 📢 Put selected (no trades) → posted, as before', r.code === 200 && jobsFor('C1').length === 1, r);
  r = await PPR.post('D2', RO, readyCtx({ D2: draftFor('D2', 'C3') }));
  ok('C2 📢 Ready to post a commercial P10 lead → posted, as before', r.ok === true && jobsFor('C3').length === 1, r);
  r = await post(OT, 'C2', { visibility: 'public', trades: ['Drywall'], files: [{ ref: 'sb:crm-files/leads/p1-plans.pdf', name: 'A-1 Plans.pdf', type: 'application/pdf', size: 700 }] });
  ok('C3 🌐 public → public, as before', r.code === 200 && (jobsFor('C2')[0] || {}).visibility === 'public', r);
  r = await post(OT, 'C4', { visibility: 'private', trades: ['Paint'] });
  ok('C4 a plain private post → as before', r.code === 200 && (jobsFor('C4')[0] || {}).visibility === 'private', r);

  console.log('P. priority 10 → a pre-filled card, never a post (all leads)');
  const PC = require(path.join(FN, '_lib/p10card.js')), BR = require(path.join(FN, '_lib/bidready.js')); BR._D.now = () => Date.parse('2026-12-16T10:00:00-06:00');
  const BELL = [], PING = [], STOREP = { drafts: {} };
  Object.assign(PC._D, { now: () => Date.parse('2026-12-16T10:00:00-06:00'), owners: async () => [OWN], subs: async () => [{ id: 's1', company: 'Demo Wall Co', email: 'wall@demosub.test', trades: ['Drywall'] }, { id: 's3', company: 'Demo Paint Co', email: 'paint@demosub.test', trades: ['Paint'] }, { id: 's2', company: 'Demo Floor Co', email: 'floor@demosub.test', trades: ['Flooring'] }],
    post: async m => { BELL.push(m); return { ok: true }; }, ping: async (w, b) => { PING.push(b); return { ok: true }; } });
  const PX = { get: async () => STOREP, cas: async f => { const v = f(STOREP); if (v) Object.assign(STOREP, v); }, now: () => Date.parse(AT), jobs: async () => rowsOf('jobs').map(r0 => r0.data), postjob: (w, b) => F.hub._ops.postjob(w, b), invite: (w, b) => { IVC.push(b); return F.hub._ops.invite(w, b); } };
  const IVC = [];
  const cards = id => Object.values(STOREP.drafts).filter(d => d.kind === 'p10' && d.leadId === id);
  const jb0 = rowsOf('jobs').length;
  r = await PC.create('P1', { email: EST }, PX); const r1b = await PC.create('P1', { email: EST }, PX);
  const c1 = cards('P1')[0] || {}, b1 = c1.body || {};
  ok('P1 the estimator sets P1 to 10 → exactly one card, for the admins and the estimator; again → no second card', r.state === 'open' && r1b.state === 'exists' && cards('P1').length === 1 && c1.forEmails.slice().sort().join() === [EST, OWN].sort().join() && c1.group === 'bid', { r, r1b, c1 });
  ok('P2 … pre-filled: title, scope, trades from the lead, plan files (no bid form), sub due 1 business day before ours, address, 🔒 private, matching subs (shown only)',
    b1.title === 'Demo Pine Clinic' && /4,000 SF/.test(b1.scope) && b1.trades.join() === 'Drywall,Paint' && c1.files.length === 1 && c1.files[0].name === 'A-1 Plans.pdf' && b1.due === '2026-12-28', { b1, files: c1.files });
  ok('P2b … location: the full address (private) and the city for a public post; the visibility private; subs ticked: Demo Wall Co + Demo Paint Co', /P10 Demo Way/.test(b1.address) && b1.city === 'Memphis, TN' && b1.visibility === 'private' && (c1.invite || []).map(x => x.name).join() === 'Demo Wall Co,Demo Paint Co' && c1.invite.every(x => x.selected === true), { b1, inv: c1.invite });
  ok('P3 no single notice for the card (one grouped notice a day: _lib/bidready.js), no text; the bid site has 0 postings; nobody invited yet', !BELL.length && !PING.length && rowsOf('jobs').length === jb0 && !jobsFor('P1').length && !IVC.length && !rowsOf('invites').length, { BELL, PING });
  STOREP.drafts['p10:P1'].body.trades = ['Paint']; STOREP.drafts['p10:P1'].body.scope = 'Reviewed: paint only';   /* the reviewer changed it (✏️) */
  ok('P3b the estimator cannot approve it', (await PPR.post('p10:P1', RE, PX)).code === 403 && !jobsFor('P1').length);
  r = await PPR.post('p10:P1', RO, PX);
  const jP1 = jobsFor('P1')[0] || {};
  ok('P4 ✅ Post it → on the bid portal with the reviewed fields (Paint only, the reviewed scope, 🔒 private, the plan file); the card is done', r.ok === true && jP1.tradesSought === 'Paint' && /Reviewed: paint only/.test(jP1.scope) && jP1.visibility === 'private' && cards('P1')[0].state === 'posted', { r, j: { t: jP1.tradesSought, s: jP1.scope, v: jP1.visibility } });
  const invP1 = rowsOf('invites').map(x => x.data || {}).filter(x => x.jobId === jP1.id).map(x => x.email).sort();
  ok('P4b … the 2 ticked subs invited through the existing path (bid-hub op invite, once, after the post)', IVC.length === 1 && IVC[0].jobId === jP1.id && IVC[0].emails.slice().sort().join() === 'paint@demosub.test,wall@demosub.test' && invP1.join() === 'paint@demosub.test,wall@demosub.test', { IVC, invP1, r });
  r = await PC.create('P2', { email: OWN }, PX);
  r = await PPR.dismiss('p10:P2', { email: OWN, owner: true, adm: true, title: 'Owner' }, PX);
  const c2 = cards('P2')[0] || {};
  ok('P5 ✖ Don\'t post → nothing posted, nobody invited; the card archived (kept, not deleted)', r.ok === true && !jobsFor('P2').length && IVC.length === 1 && c2.state === 'dismissed' && c2.archived === true, { r, c2 });
  r = await PC.create('P3', { email: EST }, PX); const c3 = cards('P3')[0] || {};
  ok('P6 a residential lead → 🔒 private + 🔧 trade by trade by default', c3.body && c3.body.visibility === 'private' && c3.body.residential === true && c3.body.resMode === 'trades' && c3.body.wholeJob === false, c3.body);
  r = await PC.create('P4', { auto: true }, PX); const c4 = cards('P4')[0] || {};
  r = await PC.create('P5', { auto: true }, PX); const c5 = cards('P5')[0] || {};
  ok('P7 set to 10 by an automation → the card goes to the admins (its estimator sees it too)', c4.forEmails.slice().sort().join() === [EST, OWN].sort().join() && JSON.stringify(c5.forEmails) === JSON.stringify([OWN]) && c5.forAdmins === true, { c4: c4.forEmails, c5: c5.forEmails });
  ok('P8 the card is only for its person (+ Owners): another estimator cannot post the Owners\' card', (await PPR.post('p10:P5', { email: 'other@grayco-cs.com', estimator: true }, PX)).code === 403);
  const p0 = PING.length;
  r = await PC.create('P6', { email: EST }, PX); const c6 = cards('P6')[0] || {};
  ok('P9 bid due within 48 h → the card is urgent (the grouped urgent notice: _lib/bidready.js)', c6.urgent === true && PING.length === p0, { c6: c6.urgent, PING });
  ok('P10 none of P2–P6 is on the bid site (only the one Posted)', ['P2', 'P3', 'P4', 'P5', 'P6'].every(id => !jobsFor(id).length));

  console.log('Z. nobody contacted');
  const invAll = rowsOf('invites').map(x => x.data || {});
  ok('Z1 no text; the only invites are the 2 from ✅ Post it (P1)', !OUT.includes('api.twilio.com') && invAll.length === 2 && invAll.every(x => x.jobId === (jobsFor('P1')[0] || {}).id) && !rowsOf('invitations').length, { OUT, invAll });
  const pass = R.filter(Boolean).length;
  console.log(`\nRESBIDS_fn ${pass}/${R.length} passed`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
