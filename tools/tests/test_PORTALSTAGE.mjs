// test_PORTALSTAGE.mjs <build-dir> [shot.png] — patch PORTALSTAGE (owner 12/10: "if i put these on portal the stage should be on portal").
// A lead whose bid job a person put ON the bid portal moves to "📢 On Portal" (after Site Visit; then 📐 Estimating, before Estimate Sent): only forward, once,
// recorded in its stage history. Offline harness, made-up people / leads / bid jobs; the bid-hub answers are fakes.
//   A. node: the server's send-to-PM report and the Lead scoreboard name the stage; the scoreboard's page copy stays word for word
//   A4–A9. node: _lib/jobassign.js leadInvite (🔔 + a work-hours text, once, never to a non-estimating role / themselves, the quiet rule)
//      and leadPickup (🔔 to the admins, not the person)
//   B. a PM (by role) on the Leads page: only the lead he may post moves
//   O. the office: 👤 Give to… (and the lead's Assign ▾) only ASK — the lead waits for an admin; screenshot portalstage_5 (left half)
//   F. the admin: the scan makes the estimate's maker the estimator (never over someone); ✅ Approvals card "Office wants to give …"
//      Approve / Deny (portalstage_5 right half); 👤 Invite estimator…; 👤 Give to… directly; Start / Open estimate labels; the
//      "🙋 Open to pick up" filter; the 48-hour / weekend clock (America/Chicago)
//   S. the (senior) estimator: the panel with 📐 Start estimate, 👤 Invite, 🙋 Pick up (portalstage_3); ✅ Accept; 🙋 Pick up; 📐 Start
//      estimate → the builder linked to the lead, Estimating "started by", the estimator; the saved estimate carries leadId / createdBy;
//      the lead after (portalstage_4); forward only
//   C. the admin on the Leads page: the existing linked leads (crmLeadId — a bulk post / a BSFILL-adopted bid-site job —, the lead's
//      subPortal, the CRM job's crmProjectId, the Lead Inbox item) at New Lead / Contacted → On Portal; drafts, deleted jobs, Estimate
//      Sent, Lost, a lead moved off On Portal before → untouched; the history line; a second run changes nothing; the table cell, the stage
//      filter, the board column + count, the lead panel's stage menu; a new post (the job list fetched again) → moved at once; taken off
//      the portal → it stays; a person moves it back → never moved again. No pop-ups, no page errors.
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
import { computer, signIn, sleep, cset, cget, resetCloud, waitFor, onFn } from './lib/wN/harness_N.mjs';
const BUILD = path.resolve(process.argv[2] || '.'), SHOT = process.argv[3] || '';
const require = createRequire(import.meta.url);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };

/* ── A. node ── */
const SP = require(BUILD + '/netlify/functions/_lib/sendpm.js');
const now = Date.now(), ago = h => new Date(now - h * 3600e3).toISOString();
const rep = SP.reportOf([{ kind: 'sent', leadId: 'LX1', toEmail: 'pm@grayco-cs.com', to: 'Demo PM', at: ago(30) }], [{ id: 'LX1', name: 'Demo', stage: 'On Portal' }], now, { days: 30 });
const row = rep.pms[0] && rep.pms[0].rows[0];
ok('A1 sendpm report: a lead at On Portal reads "On Portal" (not New Lead), not an estimate', row && row.stage === 'On Portal' && row.estimate === false, row);
const LSsrc = fs.readFileSync(BUILD + '/netlify/functions/_lib/leadscore.js', 'utf8'), T = fs.readFileSync(BUILD + '/index.html', 'utf8');
ok('A2 Lead scoreboard: On Portal is its own stage ("On portal")', /if \(\/portal\/\.test\(st\)\) return 'portal';/.test(LSsrc) && /portal: 'On portal'/.test(LSsrc));
const a = '/* LEADSCORE */ /* ═══ netlify/functions/_lib/leadscore.js (word for word) ═══ */\n', i0 = T.indexOf(a), i1 = T.indexOf('\n/* LEADSCORE */ /* ═══ tools/leadscore_tail.js', i0);
ok('A3 …and the page carries leadscore.js word for word', i0 > 0 && T.slice(i0 + a.length, i1) === LSsrc);
{
  const JA = require(BUILD + '/netlify/functions/_lib/jobassign.js'), D0 = Object.assign({}, JA._D);
  let kv = {}, posts = [], texts = [], quiet = false;
  Object.assign(JA._D, { now: () => now, kvCas: async (k, f) => { const r = f(kv[k] ? JSON.parse(JSON.stringify(kv[k])) : null); if (r !== undefined) kv[k] = r; return { ok: true }; }, kvGet: async k => kv[k] || null,
    people: async () => ({ users: [{ id: 'u-wesley', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u-nick', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', active: true },
      { id: 'u-sbiffle', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Senior Estimator', active: true, phone: '6015550101' }, { id: 'u-crew', name: 'Demo Crew', email: 'crew@grayco-cs.com', role: 'Crew', active: true }] }),
    post: async m => { posts.push(m); return true; }, target: async () => 'assignee', quiet: async () => quiet, textsOn: async () => true, text: async (e, b) => { texts.push({ e, b }); return { sent: 1 }; } });
  const lead = { id: 'LX9', name: 'Demo Quince Clinic', bidDue: '2030-01-15' }, wes = { email: 'wjohnson@grayco-cs.com', name: 'Wesley Johnson' };
  const r1 = await JA.leadInvite(lead, 'sbiffle@grayco-cs.com', wes);
  ok('A4 invite: the estimator gets a 🔔 notice ("Wesley Johnson invites you … ✅ Accept", the lead link) and a text in work hours', r1.told === 1 && r1.texted === 1 && posts.length === 1 && /@Demo Estimator — Wesley Johnson invites you to estimate the lead “Demo Quince Clinic”/.test(posts[0].text) && /✅ Accept/.test(posts[0].text) && /#leads&lead=LX9/.test(posts[0].link) && posts[0].notify[0].e === 'sbiffle@grayco-cs.com' && texts.length === 1 && /^GrayCo: Wesley invites you to estimate Demo Quince Clinic — accept on the lead: /.test(texts[0].b), { r1, posts, texts });
  const r2 = await JA.leadInvite(lead, 'sbiffle@grayco-cs.com', wes), r3 = await JA.leadInvite(lead, 'crew@grayco-cs.com', wes), r4 = await JA.leadInvite(lead, 'wjohnson@grayco-cs.com', wes), r5 = await JA.leadInvite(lead, 'someone@example.com', wes);
  ok('A5 …once per lead and person; never to a role that does not estimate, to themselves, or to someone outside GrayCo', r2.why === 'already invited' && r3.why === 'not an estimator, PM or APM' && r4.why === 'invited themselves' && r5.why === 'not active GrayCo staff' && posts.length === 1 && texts.length === 1, { r2, r3, r4, r5 });
  quiet = true; const r6 = await JA.leadInvite({ id: 'LX10', name: 'Demo Night Job' }, 'sbiffle@grayco-cs.com', wes);
  ok('A6 …outside work hours: the 🔔 notice only, no text, nothing held', r6.told === 1 && r6.texted === 0 && /outside work hours/.test(r6.text) && texts.length === 1, r6);
  posts = []; texts = [];
  const r7 = await JA.leadPickup(lead, { email: 'sbiffle@grayco-cs.com', name: 'Demo Estimator' });
  ok('A7 picked up: ONE 🔔 notice to both admins ("🙋 Demo Estimator picked up the lead …"), no text', r7.told === 2 && posts.length === 1 && /🙋 Demo Estimator picked up the lead “Demo Quince Clinic” as its estimator/.test(posts[0].text) && posts[0].notify.map(x => x.e).sort().join() === 'ngray@grayco-cs.com,wjohnson@grayco-cs.com' && !texts.length, { r7, posts });
  const r8 = await JA.leadPickup(lead, { email: 'sbiffle@grayco-cs.com', name: 'Demo Estimator' }), r9 = await JA.leadPickup({ id: 'LX11', name: 'Demo Own' }, wes);
  ok('A8 …once; an admin who picks it up is not told about himself', r8.why === 'already told' && r9.told === 1 && posts.length === 2 && posts[1].notify.map(x => x.e).join() === 'ngray@grayco-cs.com', { r8, r9 });
  const BI = fs.readFileSync(BUILD + '/netlify/functions/bid-inbox.js', 'utf8');
  ok('A9 the routes: bid-inbox ?estinvite=1 / ?estpickup=1 (signed-in staff) call them', /if \(qs\.estinvite \|\| qs\.estpickup\) \{\n    const who = await staffAuth\(event\);/.test(BI) && /JA\.leadInvite\(lead, s\(b\.email\), actor\) : await JA\.leadPickup\(lead, actor\)/.test(BI));
  Object.assign(JA._D, D0);
}

/* ── the world (made up) ── */
const at = ago(48), due = new Date(now + 9 * 864e5).toISOString().slice(0, 10);
const L = (id, o) => Object.assign({ id, name: 'Demo ' + id + ' Clinic (GC: Demo Builders)', client: 'Demo Builders', gc: 'Demo Builders', stage: 'New Lead', leadKind: 'Commercial', type: 'Commercial', bidDue: due, createdAt: at, updatedAt: at, estimator: 'Demo Estimator' }, o);
const LEADS = [
  L('PS1', { name: 'Demo Oak Clinic — bulk posted' }),                                   // job crmLeadId (bulk post / BSFILL adoption)
  L('PS2', { name: 'Demo Cedar Bank — posted', subPortal: { jobId: 'j2', visibility: 'public', state: 'public', at } }),
  L('PS3', { name: 'Demo Elm School — inbox draft', bidPortalJob: 'j3', inboxId: 'LI-ps3' }),   // the Lead Inbox's draft → stays
  L('PS4', { name: 'Demo Pine Office — estimate sent', stage: 'Estimate Sent' }),          // later stage → stays
  L('PS5', { name: 'Demo Birch Lab — lost', stage: 'Lost', lostReason: 'price' }),         // closed → stays
  L('PS6', { name: 'Demo Maple Store — CRM job posted', stage: 'Contacted', contactedAt: at }),   // its CRM job's bid job
  L('PS7', { name: 'Demo Ash Hall — moved back', stage: 'Contacted', stageHistory: [{ from: 'On Portal', to: 'Contacted', at: ago(5), by: 'Wesley Johnson' }] }),
  L('PS8', { name: 'Demo Fir Depot — deleted job' }),                                       // job deleted → stays
  L('PS9', { name: 'Demo Spruce Yard — inbox item', inboxId: 'LI-ps9' }),                  // bid-site job adopted for its inbox item
  L('PS10', { name: 'Demo Walnut Gym — not posted yet' }),
  L('PS11', { name: 'Demo Willow Plaza — PM own', pm: 'Demo PM', estimator: '' }),         // the PM's own lead
  L('PS12', { name: 'Demo Hickory Mall — other', estimator: 'Demo Estimator' }),
  /* 📐 Estimating (owner: "an active estimate being built for it anywhere in crm") */
  L('PS13', { name: 'Demo Poplar Shop — draft estimate' }),                                // estimate leadId, draft
  L('PS14', { name: 'Demo Linden Inn — posted AND estimating' }),                           // a portal job + an estimate → straight to Estimating
  L('PS15', { name: 'Demo Alder Café — on portal, estimate started', stage: 'On Portal', portalStageAt: ago(20) }),   // estimate pid = the lead id
  L('PS16', { name: 'Demo Cherry Hall — estimate sent' }),                                  // its estimate is sent → not Estimating here
  L('PS17', { name: 'Demo Beech Barn — deleted estimate' }),                                // deleted estimate → stays
  L('PS18', { name: 'Demo Larch Lofts — already sent', stage: 'Estimate Sent' }),          // later stage → stays
  L('PS19', { name: 'Demo Cypress Den — quick estimate on its job', stage: 'Site Visit' }), // ⚡ quick estimate on the lead's CRM job
  L('PS20', { name: 'Demo Juniper Gate — bid items out' }),                                 // a bid job with crmEstId (sub prices for our estimate)
  L('PS21', { name: 'Demo Hemlock Row — PlanBuilder plan' }),                              // a PlanBuilder plan, no estimate made yet
  L('PS22', { name: 'Demo Sequoia Yard — moved off Estimating', stage: 'Contacted', stageHistory: [{ from: 'Estimating', to: 'Contacted', at: ago(5), by: 'Wesley Johnson' }] }),
  L('PS23', { name: 'Demo Magnolia Park — estimate started later' }),
  /* who gets the lead (unassigned leads) */
  L('PS30', { name: 'Demo Aspen Works — start here', estimator: '', createdAt: ago(5) }),
  L('PS31', { name: 'Demo Redwood Hall — invited', estimator: '', createdAt: ago(5) }),
  L('PS32', { name: 'Demo Sycamore Plaza — office gives', estimator: '', createdAt: ago(5) }),
  L('PS33', { name: 'Demo Chestnut Barn — admin gives', estimator: '', createdAt: ago(5) }),
  L('PS34', { name: 'Demo Dogwood Court — not open yet', estimator: '', createdAt: ago(10) }),
  L('PS35', { name: 'Demo Laurel Yard — open to pick up', estimator: '', createdAt: ago(200) }),   // AUTOASG: past the routing pass's 7 days (no fresh lead-estimator hold, whose auto-assign pick-up must wait for)
  L('PS36', { name: 'Demo Olive Mill — estimate by the PM', estimator: '', createdAt: ago(5) })];
const E = (id, o) => Object.assign({ id, name: 'Demo estimate ' + id, status: 'draft', createdAt: at, updatedAt: at, lines: [{ desc: 'Demo line', qty: 1 }] }, o);
const ESTIMATES = [E('E13', { leadId: 'PS13', name: 'Roof v2', num: '1042', createdBy: 'Demo PM' }), E('E36', { leadId: 'PS36', name: 'Olive Mill roof', createdBy: 'Demo PM' }), E('E14', { leadId: 'PS14' }), E('E15', { pid: 'PS15' }), E('E16', { leadId: 'PS16', status: 'Sent', sentDate: ago(3) }),
  E('E17', { leadId: 'PS17', deleted: true }), E('E18', { leadId: 'PS18' }), E('E19', { pid: 'P-PS19', quick: { starter: 'roofing' } }), E('E20', { name: 'Bid items est' }), E('E22', { leadId: 'PS22' }), E('E07', { leadId: 'PS7', status: 'archived' })];
const J = (id, o) => Object.assign({ id, title: 'Demo job ' + id, status: 'open', visibility: 'private', draft: false, autoDraft: false, deleted: false, archived: false, crmLeadId: '', crmProjectId: '', leadId: '', postedBy: 'wjohnson@grayco-cs.com', postedAt: at }, o);
let JOBS = [J('j1', { crmLeadId: 'PS1' }), J('j2', { visibility: 'public' }), J('j3', { draft: true, autoDraft: true, visibility: 'draft', leadId: 'LI-ps3' }), J('j4', { crmLeadId: 'PS4' }), J('j5', { crmLeadId: 'PS5' }),
  J('j6', { crmProjectId: 'P-PS6' }), J('j7', { crmLeadId: 'PS7' }), J('j8', { crmLeadId: 'PS8', deleted: true, status: 'archived' }), J('j9', { leadId: 'LI-ps9', crmLeadId: '' }), J('j11', { crmLeadId: 'PS11' }), J('j12', { crmLeadId: 'PS12' }),
  J('j14', { crmLeadId: 'PS14' }), J('j20', { crmLeadId: 'PS20', crmEstId: 'E20' })];
onFn('bid-hub', ({ query }) => query.jobs ? { ok: true, jobs: JOBS, me: { admin: true } } : { ok: true });
const BI = [];
onFn('bid-inbox', ({ query, body }) => { if (query.estinvite || query.estpickup || query.notify) { BI.push({ q: query.estinvite ? 'invite' : query.estpickup ? 'pickup' : 'notify', body }); return { ok: true, sent: 1 }; } return { ok: true, items: [], leads: [], list: [] }; });
function world(){
  resetCloud();
  cset('users', [{ id: 'u-wesley', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
    { id: 'u-pm', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true },
    { id: 'u-sbiffle', name: 'Demo Estimator', email: 'sbiffle@grayco-cs.com', role: 'Senior Estimator', active: true },
    { id: 'u-office', name: 'Office Demo', email: 'office@grayco-cs.com', role: 'Office', active: true }]);
  cset('leads', LEADS);
  cset('projects', [{ id: 'P-PS6', name: 'Demo Maple Store', client: 'Demo Builders', leadId: 'PS6', status: 'bidding', createdAt: at }, { id: 'P-PS19', name: 'Demo Cypress Den', client: 'Demo Builders', leadId: 'PS19', status: 'bidding', createdAt: at }]);
  cset('estimates', ESTIMATES);
  cset('gc_pb_plans', PLANS);
}
const PLANS = [{ id: 'pl21', name: 'Hemlock kitchen', pid: 'PS21', kind: 'lead', updatedAt: at }];
const seedPlans = A => A.ev(p => { try { return window.idbSet ? Promise.resolve(window.idbSet('gc_pb_plans', p)).then(() => true) : false; } catch (e) { return false; } }, PLANS);
const stages = A => A.ev(() => Object.fromEntries((window._crm.leads || []).filter(l => /^PS\d+$/.test(l.id)).map(l => [l.id, l.stage])));
const errs = [];
const SHOTDIR = SHOT ? path.dirname(SHOT) : '';
const lead = (P0, id) => P0.ev(i => { const l = (window._crm.leads || []).find(x => x.id === i); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
const drawer = P0 => P0.ev(() => { const d = document.getElementById('gcl-drawer'); if (!d) return null; const se = d.querySelector('[data-gcl-se]'); return { txt: d.innerText, se: se ? se.innerText : '', btn: Array.from(d.querySelectorAll('[data-gcl-se] button')).map(b => b.textContent.trim()), sel: (d.querySelector('select[data-d="stage"]') || {}).value }; });
const clickD = (P0, k) => P0.ev(x => { const b = document.querySelector('#gcl-drawer [data-d="' + x + '"]'); if (b) b.click(); return !!b; }, k);
const pickWho = (P0, v) => P0.ev(x => { const s = document.querySelector('#gcl-drawer select[data-d="sewho"]'); if (!s) return null; const o = Array.from(s.options).map(o => o.textContent); s.value = x; return o; }, v);
async function shotEl(P0, file, sel, h){
  const cdp = await P0.ctx.newCDPSession(P0.page());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: h || 1000, deviceScaleFactor: 2, mobile: false }); await sleep(900);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (sel) await P0.ev(x => { const el = document.querySelector(x); if (el) el.scrollIntoView({ block: 'center' }); }, sel); await sleep(400);
  await P0.page().screenshot({ path: file });
  await cdp.send('Emulation.clearDeviceMetricsOverride'); await sleep(300);
  return fs.existsSync(file);
}

/* ── B. the PM: only his own lead ── */
world();
{
  const P = await computer('pm@grayco-cs.com', { build: BUILD });
  P.page().on('pageerror', e => errs.push('pm: ' + String(e.message).slice(0, 200)));
  await signIn(P, 'pm@grayco-cs.com', 15000); await sleep(3000);
  await P.ev(() => window._setView('leads'));
  const st = await waitFor(P, () => { const l = (window._crm.leads || []).find(x => x.id === 'PS11'); return l && l.stage === 'On Portal' ? true : (window._gcPortalStage && window._gcPortalStage.run(), false); }, null, 25000);
  await sleep(1500);
  const s = await stages(P);
  ok('B1 a PM (by role): his own posted lead → On Portal', st && s.PS11 === 'On Portal', s);
  ok('B2 …the leads he may not post stay as they were (On Portal and Estimating alike)', s.PS1 === 'New Lead' && s.PS12 === 'New Lead' && s.PS2 === 'New Lead' && s.PS13 === 'New Lead', s);
  ok('B3 PM: no pop-ups', !P.dialogs.length, P.dialogs);
  for (let i = 0; i < 40 && ((cget('leads') || []).find(l => l.id === 'PS11') || {}).stage !== 'On Portal'; i++) await sleep(500);
  await P.close();
}
const afterPm = cget('leads') || [];
/* ── O. the office: 👤 Give to… asks an admin ── */
{
  const O = await computer('office@grayco-cs.com', { build: BUILD });
  O.page().on('pageerror', e => errs.push('office: ' + String(e.message).slice(0, 200)));
  await signIn(O, 'office@grayco-cs.com', 15000); await sleep(3000);
  await O.ev(() => window._setView('leads')); await sleep(1500);
  const can = await waitFor(O, () => window._gcPortalStage && window._gcPortalStage.can().needsOk ? window._gcPortalStage.can() : null, null, 20000);
  ok('O1 the office (by role): may Give to… but only by asking an admin; may start an estimate; does not pick up', can && can.give && can.needsOk && can.start && !can.pick, can || await O.ev(() => window._gcPortalStage.can()));
  await waitFor(O, () => { const d = document.querySelector('#gcl-drawer [data-gcl-se]'); if (d && /Sycamore/.test(document.getElementById('gcl-drawer').innerText)) return true; if (window._gcLeadsHub) window._gcLeadsHub.open('PS32'); return false; }, null, 20000); await sleep(600);
  const d0 = await drawer(O);
  ok('O2 the office sees the unassigned lead right away with 👤 Give to… (and 🙋 the pick-up time, not a Pick up button)', d0 && d0.btn.includes('👤 Give to…') && !d0.btn.includes('🙋 Pick up this lead') && /🙋 Open to pick up /.test(d0.se), d0 && { btn: d0.btn, se: d0.se });
  await clickD(O, 'segive'); await sleep(900);
  const opts = await pickWho(O, 'sbiffle@grayco-cs.com');
  ok('O3 the picker lists the estimators / PMs / APMs only (not the admin, not the office)', opts && opts.some(o => /^Demo Estimator — Senior Estimator/.test(o)) && opts.some(o => /^Demo PM — Project Manager/.test(o)) && !opts.some(o => /Wesley|Office Demo/.test(o)), opts);
  const bl = await O.ev(() => (document.querySelector('#gcl-drawer [data-d="sesend"]') || {}).textContent);
  if (SHOTDIR) await shotEl(O, path.join(SHOTDIR, 'ps5_office.png'), '#gcl-drawer [data-gcl-se]', 1000);
  await clickD(O, 'sesend');
  const g = await waitFor(O, () => { const l = window._crm.leads.find(x => x.id === 'PS32'); return l && l.estGive ? l.estGive : null; }, null, 8000);
  const l32 = await lead(O, 'PS32');
  ok('O4 "⏳ Ask an admin" → the request waits on the lead (estGive: Demo Estimator, asked by the office); nobody is assigned yet; logged', bl === '⏳ Ask an admin' && g && g.name === 'Demo Estimator' && /^Office/.test(g.by) && !l32.estimator && (l32.activity || []).some(a => /Office asked to give it to Demo Estimator — waiting for admin approval/.test(a.text)), { bl, l32 });
  await sleep(800); const d1 = await drawer(O);
  ok('O5 the panel says "⏳ Waiting for admin approval: give to Demo Estimator"', d1 && /⏳ Waiting for admin approval: give to Demo Estimator \(asked by Office( Demo)?\)/.test(d1.se), d1 && d1.se);
  /* the lead's own Assign ▾ asks the same way for the office */
  await O.ev(() => window._gcLeadsHub.open('PS34')); await sleep(1200);
  await O.ev(() => { const s = document.querySelector('#gcl-drawer select[data-d="assign"]'); if (!s) return; s.value = 'Demo PM'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  const g34 = await waitFor(O, () => { const l = window._crm.leads.find(x => x.id === 'PS34'); return l && l.estGive ? l.estGive : null; }, null, 8000);
  const l34 = await lead(O, 'PS34');
  ok('O6 the office\'s Assign ▾ on the lead asks too (no PM / estimator set)', g34 && g34.name === 'Demo PM' && !l34.pm && !l34.estimator, l34 && { estGive: l34.estGive, pm: l34.pm, est: l34.estimator });
  ok('O7 office: no pop-ups, nothing sent yet', !O.dialogs.length && !BI.length, { d: O.dialogs, BI });
  const inCloud = () => { const c = cget('leads') || []; return ['PS32', 'PS34'].every(id => ((c.find(l => l.id === id) || {}).estGive || {}).name); };
  for (let i = 0; i < 60 && !inCloud(); i++) await sleep(500);
  ok('O8 both requests are saved to the cloud', inCloud(), (cget('leads') || []).filter(l => /^PS3[24]$/.test(l.id)).map(l => l.id + ':' + JSON.stringify(l.estGive || null)));
  await O.close();
}
ok('B4 the PM\'s move is saved to the cloud', (afterPm.find(l => l.id === 'PS11') || {}).stage === 'On Portal', afterPm.map(l => l.id + ':' + l.stage));

/* ── C. the admin ── */
const A = await computer('wjohnson@grayco-cs.com', { build: BUILD });
A.page().on('pageerror', e => errs.push('admin: ' + String(e.message).slice(0, 200)));
await signIn(A, 'wjohnson@grayco-cs.com', 15000); await sleep(3000);
await seedPlans(A);
await A.ev(() => window._setView('leads'));
await waitFor(A, () => { const l = (window._crm.leads || []).find(x => x.id === 'PS1'); const m = (window._crm.leads || []).find(x => x.id === 'PS21'); return l && l.stage === 'On Portal' && m && m.stage === 'Estimating' ? true : (window._gcPortalStage && window._gcPortalStage.run(), false); }, null, 40000);
await sleep(2000);
let s = await stages(A);
ok('C1 existing linked leads → On Portal: crmLeadId (PS1), subPortal (PS2), the CRM job\'s bid job (PS6, from Contacted), the inbox item\'s job (PS9)',
  s.PS1 === 'On Portal' && s.PS2 === 'On Portal' && s.PS6 === 'On Portal' && s.PS9 === 'On Portal', s);
ok('C2 untouched: the inbox draft (PS3), Estimate Sent (PS4), Lost (PS5), moved off On Portal by a person (PS7), a deleted job (PS8), not posted (PS10)',
  s.PS3 === 'New Lead' && s.PS4 === 'Estimate Sent' && s.PS5 === 'Lost' && s.PS7 === 'Contacted' && s.PS8 === 'New Lead' && s.PS10 === 'New Lead', s);
ok('E1 Estimating: a draft estimate on the lead (PS13), portal job + estimate → straight to Estimating (PS14), from On Portal (PS15, estimate pid = the lead), a quick estimate on its CRM job (PS19, from Site Visit), bid items out for sub prices (PS20, the bid job\'s crmEstId), a PlanBuilder plan (PS21)',
  s.PS13 === 'Estimating' && s.PS14 === 'Estimating' && s.PS15 === 'Estimating' && s.PS19 === 'Estimating' && s.PS20 === 'Estimating' && s.PS21 === 'Estimating', s);
ok('E2 not Estimating: estimate sent (PS16), deleted (PS17), Estimate Sent stage (PS18), moved off Estimating by a person (PS22), an archived estimate (PS7), no estimate (PS23)',
  s.PS16 === 'New Lead' && s.PS17 === 'New Lead' && s.PS18 === 'Estimate Sent' && s.PS22 === 'Contacted' && s.PS7 === 'Contacted' && s.PS23 === 'New Lead', s);
const he = await A.ev(() => { const g = id => window._crm.leads.find(x => x.id === id); return { h13: g('PS13').stageHistory, a13: g('PS13').estStageAt, e13: g('PS13').estStageEst, h14: g('PS14').stageHistory, h15: (g('PS15').stageHistory || []).slice(-1)[0], h21: (g('PS21').stageHistory || []).slice(-1)[0] }; });
const h13 = (he.h13 || [])[0] || {};
ok('E3 history: one line "New Lead → Estimating", by "Auto: estimate being built", why "estimate Roof v2 #1042", estStageAt / estStageEst stamped',
  (he.h13 || []).length === 1 && h13.from === 'New Lead' && h13.to === 'Estimating' && h13.by === 'Auto: estimate being built' && h13.why === 'estimate Roof v2 #1042' && h13.estId === 'E13' && he.a13 && he.e13 === 'E13', he);
ok('E4 …PS14 one line only (no On Portal stop on the way); PS15 "On Portal → Estimating"; PS21 names the PlanBuilder plan',
  (he.h14 || []).length === 1 && he.h14[0].to === 'Estimating' && he.h15 && he.h15.from === 'On Portal' && he.h15.to === 'Estimating' && he.h21 && /PlanBuilder: Hemlock kitchen/.test(he.h21.why), he);
ok('E5 the CRM\'s own "estimate sent → Estimate Sent" moves (CRM send, upload, Google Docs) also move On Portal / Estimating leads', (T.match(/\/\^\(new lead\|new\|lead\|contacted\|site visit\|on portal\|estimating\|\)\$\/i/g) || []).length === 3 && !/\/\^\(new lead\|new\|lead\|contacted\|site visit\|\)\$\/i/.test(T));
const h1 = await A.ev(() => { const l = window._crm.leads.find(x => x.id === 'PS1'); return { h: l.stageHistory, at: l.portalStageAt, job: l.portalStageJob, ch: l.stageChangedAt }; });
const hl = (h1.h || []).slice(-1)[0] || {};
ok('C3 the lead\'s history: "New Lead → On Portal" by "Auto: on the bid portal" with the job; portalStageAt / stageChangedAt stamped',
  (h1.h || []).length === 1 && hl.from === 'New Lead' && hl.to === 'On Portal' && hl.by === 'Auto: on the bid portal' && hl.jobId === 'j1' && /bid portal/.test(hl.why) && h1.at && h1.job === 'j1' && h1.ch === h1.at, h1);
const h6 = await A.ev(() => (window._crm.leads.find(x => x.id === 'PS6').stageHistory || []).slice(-1)[0]);
ok('C4 …from Contacted too (forward only)', h6 && h6.from === 'Contacted' && h6.to === 'On Portal', h6);
await A.ev(() => window._gcPortalStage.run()); await sleep(2500);
const again = await A.ev(() => window._crm.leads.filter(x => /^PS\d+$/.test(x.id)).map(x => (x.stageHistory || []).length).join(','));
const st2 = await A.ev(() => window._gcPortalStage.state());
ok('C5 a second run changes nothing (idempotent)', st2.plan === 0 && again === await A.ev(() => window._crm.leads.filter(x => /^PS\d+$/.test(x.id)).map(x => (x.stageHistory || []).length).join(',')), { st2, again });
/* the drawer's timeline line */
await A.ev(() => window._gcLeadsHub.open('PS1')); await sleep(1200);
const dr = await A.ev(() => { const d = document.getElementById('gcl-drawer'); if (!d) return null; const sel = d.querySelector('select[data-d="stage"]'); return { txt: d.innerText, sel: sel ? sel.value : '', opts: sel ? Array.from(sel.options).map(o => o.value) : [] }; });
ok('C6 the lead panel: stage menu on "On Portal" (after Site Visit, then Estimating, then Estimate Sent); the timeline shows the move',
  dr && dr.sel === 'On Portal' && dr.opts.join('|') === 'New Lead|Contacted|Site Visit|On Portal|Estimating|Estimate Sent|Negotiating|Won|Lost' && /New Lead → On Portal/.test(dr.txt) && /Auto: on the bid portal/.test(dr.txt), dr && { sel: dr.sel, opts: dr.opts });
await A.ev(() => window._gcLeadsHub.close()); await sleep(500);
/* the list: the table cell and the stage filter */
await A.ev(() => { const b = document.querySelector('#gc-leads-hub [data-gcl-v="list"]'); if (b) b.click(); }); await sleep(1500);
const cells = await A.ev(() => Array.from(document.querySelectorAll('#gc-leads-hub tr.gcl-lr')).map(tr => (tr.getAttribute('data-gcl-id') || '') + '=' + ((tr.querySelector('.c-stage') || {}).textContent || '').trim()));
ok('C7 the Leads table: "📢 On Portal" in the Stage column', cells.includes('PS1=📢 On Portal') && cells.includes('PS2=📢 On Portal') && cells.includes('PS10=🆕 New Lead'), cells);
const openAdv = async () => { if (await A.ev(() => !!document.querySelector('#gc-leads-hub select[data-gcl-f="stage"]'))) return;
  await A.ev(() => { const m = document.querySelector('#gc-leads-hub [data-gclu-more]'); if (m) m.click(); }); await sleep(700);
  await A.ev(() => { const b = document.querySelector('#gc-leads-hub [data-gclu-adv]'); if (b) b.click(); }); await sleep(700); };
await openAdv(); await sleep(1200);
const fopts = await A.ev(() => { const f = document.querySelector('#gc-leads-hub select[data-gcl-f="stage"]'); return f ? Array.from(f.options).map(o => o.textContent) : []; });
ok('C8 the stage filter offers On Portal', fopts.includes('On Portal'), fopts);
if (SHOT) {
  const cdp = await A.ctx.newCDPSession(A.page());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await sleep(800);
  const tb = await A.page().$('#gc-leads-hub');
  await A.page().evaluate(() => { const t = document.querySelector('#gc-leads-hub tr.gcl-lr'); if (t) t.scrollIntoView({ block: 'center' }); });
  await sleep(500);
  fs.mkdirSync(path.dirname(SHOT), { recursive: true });
  await A.page().screenshot({ path: SHOT });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  ok('C9 screenshot taken', fs.existsSync(SHOT) && !!tb);
}
await openAdv(); await sleep(800);
await A.ev(() => { const f = document.querySelector('#gc-leads-hub select[data-gcl-f="stage"]'); f.value = 'On Portal'; f.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(1500);
const fl = await A.ev(() => Array.from(document.querySelectorAll('#gc-leads-hub tr.gcl-lr')).map(tr => tr.getAttribute('data-gcl-id')).sort());
ok('C10 filtering by On Portal lists exactly those leads', fl.join() === ['PS1', 'PS11', 'PS12', 'PS2', 'PS6', 'PS9'].sort().join(), fl);
await A.ev(() => { const f = document.querySelector('#gc-leads-hub select[data-gcl-f="stage"]'); f.value = ''; f.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(800);
/* the board */
await A.ev(() => { const b = document.querySelector('#gc-leads-hub [data-gcl-v="board"]'); if (b) b.click(); }); await sleep(1800);
const col = await A.ev(() => { const c = document.querySelector('#gc-leads-hub .gcl-col[data-gcl-stage="On Portal"]'), ce = document.querySelector('#gc-leads-hub .gcl-col[data-gcl-stage="Estimating"]'); const all = Array.from(document.querySelectorAll('#gc-leads-hub .gcl-col')).map(x => x.getAttribute('data-gcl-stage')); return c ? { h: c.querySelector('h4').textContent, he: ce ? ce.querySelector('h4').textContent : '', all } : { all }; });
ok('C11 the board has a "📢 On Portal (6)" column (the admin also moved PS12), then "📐 Estimating (7)", then Estimate Sent', col.h && /📢 On Portal \(6\)/.test(col.h) && col.all.indexOf('On Portal') === col.all.indexOf('Site Visit') + 1 && col.all.indexOf('Estimating') === col.all.indexOf('On Portal') + 1 && col.all.indexOf('Estimate Sent') === col.all.indexOf('Estimating') + 1 && /📐 Estimating \(7\)/.test(col.he || ''), col);
await A.ev(() => { const b = document.querySelector('#gc-leads-hub [data-gcl-v="list"]'); if (b) b.click(); }); await sleep(800);
/* a new post: the job list is fetched again → moved at once */
JOBS = JOBS.concat([J('j10', { crmLeadId: 'PS10' })]);
await A.ev(() => window._gcBidPost.jobs(true));
const mv = await waitFor(A, () => { const l = window._crm.leads.find(x => x.id === 'PS10'); return l && l.stage === 'On Portal'; }, null, 8000);
ok('C12 "📢 Put on bid portal" (the job list fetched again) → that lead is On Portal within seconds', mv, await stages(A));
/* taken off the portal → it stays */
JOBS = JOBS.map(j => j.id === 'j10' ? Object.assign({}, j, { deleted: true, status: 'archived' }) : j);
await A.ev(() => window._gcBidPost.jobs(true)); await sleep(1500); await A.ev(() => window._gcPortalStage.run()); await sleep(1500);
s = await stages(A);
ok('C13 taken off the portal → it stays On Portal', s.PS10 === 'On Portal', s);
/* a person moves it back → never moved again */
await A.ev(() => window._gcLeadsHub.moveStage('PS2', 'Contacted')); await sleep(1500);
await A.ev(() => window._gcPortalStage.run()); await sleep(2000);
s = await stages(A);
ok('C14 a person moves it back to Contacted → it stays there (the job still on the portal)', s.PS2 === 'Contacted', s);
await sleep(1500);
const cl = cget('leads') || [];
ok('C15 saved to the cloud (PS1 On Portal with its history)', (cl.find(l => l.id === 'PS1') || {}).stage === 'On Portal' && ((cl.find(l => l.id === 'PS1') || {}).stageHistory || []).length === 1, cl.map(l => l.id + ':' + l.stage));
/* Estimating: the lead panel's timeline names the estimate; a new estimate started later → moved; screenshot 2 */
await A.ev(() => window._gcLeadsHub.open('PS13')); await sleep(1200);
const dt = await A.ev(() => { const d = document.getElementById('gcl-drawer'); const sel = d && d.querySelector('select[data-d="stage"]'); return d ? { txt: d.innerText, sel: sel ? sel.value : '' } : null; });
ok('E6 the lead panel: stage "Estimating"; the timeline line "New Lead → Estimating (estimate Roof v2 #1042)"', dt && dt.sel === 'Estimating' && /New Lead → Estimating \(estimate Roof v2 #1042\)/.test(dt.txt), dt && { sel: dt.sel });
await A.ev(() => window._gcLeadsHub.close()); await sleep(500);
await A.ev(e => { const st = window._gcEstimatesState; if (Array.isArray(st)) st.push(e); else window._gcEstimatesState = [e]; }, E('E23', { leadId: 'PS23', name: 'Magnolia paint' }));
await A.ev(() => window._gcPortalStage.run());
const mv23 = await waitFor(A, () => { const l = window._crm.leads.find(x => x.id === 'PS23'); return l && l.stage === 'Estimating'; }, null, 8000);
ok('E7 an estimate started later for a lead → Estimating on the next run', mv23, await stages(A));
await A.ev(() => window._gcPortalStage.run()); await sleep(1500);
ok('E8 a second run changes nothing', (await A.ev(() => window._gcPortalStage.state())).plan === 0, await A.ev(() => window._gcPortalStage.state()));
const SHOT2 = SHOT ? path.join(path.dirname(SHOT), 'portalstage_2.png') : '';
await A.ev(() => { const b = document.querySelector('#gc-leads-hub [data-gcl-v="list"]'); if (b) b.click(); }); await sleep(1000);
await openAdv(); await sleep(600);
await A.ev(() => { const f = document.querySelector('#gc-leads-hub select[data-gcl-f="stage"]'); f.value = 'Estimating'; f.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(1500);
const fe = await A.ev(() => Array.from(document.querySelectorAll('#gc-leads-hub tr.gcl-lr')).map(tr => (tr.getAttribute('data-gcl-id') || '') + '=' + ((tr.querySelector('.c-stage') || {}).textContent || '').trim()).sort());
ok('E9 filtering by Estimating: exactly those leads, "📐 Estimating" in the Stage column', fe.join() === ['PS13', 'PS14', 'PS15', 'PS19', 'PS20', 'PS21', 'PS23', 'PS36'].sort().map(x => x + '=📐 Estimating').join(), fe);
if (SHOT2) {
  await A.ev(() => { const f = document.querySelector('#gc-leads-hub select[data-gcl-f="stage"]'); f.value = ''; f.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(1200);
  const cdp = await A.ctx.newCDPSession(A.page());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1400, deviceScaleFactor: 2, mobile: false });
  await sleep(800);
  await A.page().evaluate(() => { const t = document.querySelector('#gc-leads-hub tr.gcl-lr'); if (t) t.scrollIntoView({ block: 'start' }); window.scrollBy(0, -60); });
  await sleep(500);
  await A.page().screenshot({ path: SHOT2 });
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  ok('E10 screenshot 2 taken', fs.existsSync(SHOT2));
}
/* ── F. the admin: who gets the lead ── */
{
  const can = await A.ev(() => window._gcPortalStage.can());
  ok('F1 the admin may start, invite and give directly (no approval); he does not "pick up"', can.start && can.invite && can.give && !can.needsOk && !can.pick, can);
  const l36 = await lead(A, 'PS36'), l13 = await lead(A, 'PS13');
  ok('F2 the scan: the estimate\'s maker (createdBy Demo PM) becomes the estimator of the unassigned lead PS36 — logged, assignedBy him (no notice to himself)',
    l36.stage === 'Estimating' && l36.estimator === 'Demo PM' && l36.estimatorEmail === 'pm@grayco-cs.com' && l36.assignedBy === 'Demo PM' && (l36.activity || []).some(a => /📐 Estimator: Demo PM — made the estimate Olive Mill roof/.test(a.text)), l36 && { st: l36.stage, est: l36.estimator, by: l36.assignedBy, act: l36.activity });
  ok('F3 …never over someone already on the lead (PS13 keeps Demo Estimator though its estimate was made by Demo PM)', l13.estimator === 'Demo Estimator' && !(l13.activity || []).some(a => /Estimator:/.test(a.text)), l13 && l13.estimator);
  /* ✅ Approvals: the office's two requests */
  await A.ev(() => window._gcLeadsHub.close()); await sleep(300);
  await A.ev(() => window._setView('approvals'));
  const card = await waitFor(A, () => { if (window._gcApprovalsRefresh) window._gcApprovalsRefresh(); const r = document.querySelector('.apx-row[data-k="estgive:PS32"]'); return r ? r.innerText : null; }, null, 20000);
  ok('F4 the admins\' ✅ Approvals card: "Office wants to give Demo Sycamore Plaza — office gives to Demo Estimator", with ✅ Approve and ✕ Deny', card && /Office wants to give Demo Sycamore Plaza — office gives to Demo Estimator/.test(card) && /✅ Approve/.test(card) && /✕ Deny/.test(card) && !!(await A.ev(() => document.querySelector('.apx-row[data-k="estgive:PS34"]'))), card || await A.ev(() => ({ rows: Array.from(document.querySelectorAll('.apx-row')).map(r => r.getAttribute('data-k')), mine: window._gcPortalStage.rows({ kind: 'admin' }).map(r => r.key), ps32: (window._crm.leads.find(x => x.id === 'PS32') || {}).estGive || null })));
  if (SHOTDIR) { await A.ev(() => { const r = document.querySelector('.apx-row[data-k="estgive:PS32"]'); if (r) r.scrollIntoView({ block: 'center' }); }); await shotEl(A, path.join(SHOTDIR, 'ps5_card.png'), '.apx-row[data-k="estgive:PS32"]', 1000); }
  const n0 = BI.length;
  await A.ev(() => { const b = Array.from(document.querySelectorAll('.apx-row[data-k="estgive:PS32"] button')).find(x => /✅ Approve/.test(x.textContent)); if (b) b.click(); });
  await sleep(600); await A.ev(() => { const b = Array.from(document.querySelectorAll('.apx-row[data-k="estgive:PS32"] button')).find(x => /^(✅ )?(Yes|Approve|Confirm)/.test(x.textContent.trim()) && !/Undo/.test(x.textContent)); if (b && !/✅ Approve/.test(b.textContent)) b.click(); });
  const ap = await waitFor(A, () => { const l = window._crm.leads.find(x => x.id === 'PS32'); return l && l.estimator === 'Demo Estimator' && !l.estGive; }, null, 25000);
  const l32 = await lead(A, 'PS32'), nt = BI.slice(n0).find(x => x.q === 'notify' && x.body && x.body.lead && x.body.lead.id === 'PS32');
  ok('F5 ✅ Approve → Demo Estimator is the estimator at once; logged ("the office (Office Demo) asked, approved by Wesley Johnson"); the usual "assigned to you" (🔔 + text: bid-inbox ?notify=1, manual)',
    ap && (l32.estGiveLog || []).slice(-1)[0].state === 'approved' && (l32.activity || []).some(a => /📐 Estimator: Demo Estimator — the office \(Office( Demo)?\) asked, approved by Wesley Johnson/.test(a.text)) && nt && nt.body.manual === true && nt.body.lead.estimator === 'Demo Estimator', { ap, log: l32 && l32.estGiveLog, nt: !!nt, BI: BI.map(x => x.q) });
  await A.ev(() => { const b = Array.from(document.querySelectorAll('.apx-row[data-k="estgive:PS34"] button')).find(x => /✕ Deny/.test(x.textContent)); if (b) b.click(); });
  const dn = await waitFor(A, () => { const l = window._crm.leads.find(x => x.id === 'PS34'); return l && !l.estGive; }, null, 15000);
  const l34 = await lead(A, 'PS34');
  ok('F6 ✕ Deny → the request is gone, nobody assigned, logged as denied', dn && !l34.estimator && !l34.pm && (l34.estGiveLog || []).slice(-1)[0].state === 'denied' && (l34.activity || []).some(a => /was denied by Wesley Johnson/.test(a.text)), l34 && { log: l34.estGiveLog, est: l34.estimator });
  await A.ev(() => window._setView('leads')); await sleep(1500);
  /* 👤 Invite estimator… */
  await A.ev(() => window._gcLeadsHub.open('PS31')); await sleep(1200);
  const d31 = await drawer(A);
  ok('F7 the admin\'s panel on an unassigned lead: 📐 Start estimate, 👤 Invite estimator…, 👤 Give to…', d31 && ['📐 Start estimate', '👤 Invite estimator…', '👤 Give to…'].every(x => d31.btn.includes(x)), d31 && d31.btn);
  await clickD(A, 'seinv'); await sleep(800); await pickWho(A, 'sbiffle@grayco-cs.com');
  const n1 = BI.length; await clickD(A, 'sesend');
  const inv = await waitFor(A, () => { const l = window._crm.leads.find(x => x.id === 'PS31'); return l && (l.estInvites || []).length ? l.estInvites : null; }, null, 8000);
  await sleep(800); const ic = BI.slice(n1).find(x => x.q === 'invite');
  const l31 = await lead(A, 'PS31');
  ok('F8 🔔 Send invite → an open invite for Demo Estimator on the lead, logged, the server told (?estinvite=1 with his e-mail); nobody assigned yet',
    inv && inv[0].state === 'open' && inv[0].email === 'sbiffle@grayco-cs.com' && inv[0].by === 'Wesley Johnson' && ic && ic.body.email === 'sbiffle@grayco-cs.com' && ic.body.lead.id === 'PS31' && !l31.estimator && (l31.activity || []).some(a => /👤 Invited Demo Estimator to estimate/.test(a.text)), { inv, ic: !!ic });
  /* 👤 Give to… directly */
  await A.ev(() => window._gcLeadsHub.open('PS33')); await sleep(1200);
  await clickD(A, 'segive'); await sleep(800); await pickWho(A, 'pm@grayco-cs.com');
  const bl = await A.ev(() => (document.querySelector('#gcl-drawer [data-d="sesend"]') || {}).textContent);
  const n2 = BI.length; await clickD(A, 'sesend');
  const gv = await waitFor(A, () => { const l = window._crm.leads.find(x => x.id === 'PS33'); return l && l.estimator === 'Demo PM'; }, null, 8000);
  await sleep(600); const l33 = await lead(A, 'PS33');
  ok('F9 the admin\'s "👤 Give" → Demo PM is the estimator at once (no approval), logged, the usual notice', bl === '👤 Give' && gv && !l33.estGive && (l33.activity || []).some(a => /Estimator: Demo PM — given by Wesley Johnson/.test(a.text)) && BI.slice(n2).some(x => x.q === 'notify' && x.body.lead.id === 'PS33'), { bl, gv });
  /* Start / Open estimate labels; the row's 📐 */
  await A.ev(() => window._gcLeadsHub.open('PS13')); await sleep(1000);
  const d13 = await drawer(A);
  await A.ev(() => window._gcLeadsHub.close()); await sleep(400);
  await A.ev(() => { const b = document.querySelector('#gc-leads-hub [data-gcl-v="list"]'); if (b) b.click(); }); await sleep(800); await openAdv();
  const rowB = [];
  for (const [id, sg] of [['PS13', 'Estimating'], ['PS30', 'New Lead'], ['PS5', 'Lost']]) {
    await A.ev(v => { const f = document.querySelector('#gc-leads-hub select[data-gcl-f="stage"]'); f.value = v; f.dispatchEvent(new Event('change', { bubbles: true })); }, sg); await sleep(1200);
    rowB.push(await A.ev(i => { const tr = document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="' + i + '"]'), b = tr && tr.querySelector('[data-gcl-se-row]'); return i + '=' + (!tr ? 'no row' : b ? b.title : '-'); }, id));
  }
  await A.ev(() => { const f = document.querySelector('#gc-leads-hub select[data-gcl-f="stage"]'); f.value = ''; f.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(800);
  ok('F10 a lead with an active estimate reads "📐 Open estimate"; the list row has 📐 (Start / Open), none on a lost lead', d13 && d13.btn.includes('📐 Open estimate') && !d13.btn.includes('📐 Start estimate') && /^PS13=📐 Open estimate,PS30=📐 Start estimate,PS5=(-|no row)$/.test(rowB.join()), { btn: d13 && d13.btn, rowB });
  /* the pick-up clock (America/Chicago) */
  const clk = await A.ev(() => { const P = window._gcPortalStage, o = c => new Date(P.openAt({ createdAt: c })).toISOString();
    return { thu: o('2026-12-10T18:00:00Z'), tue: o('2026-12-08T15:00:00Z'), fri: o('2026-12-11T20:00:00Z'), dst: o('2026-03-06T18:00:00Z'), fall: o('2026-10-30T19:00:00Z'), w: P.when(Date.parse('2026-12-14T23:00:00Z')) }; });
  ok('F11 the clock: 48 h after it came in; a Saturday / Sunday mark → Monday 5:00 PM Central (DST-safe)', clk.thu === '2026-12-14T23:00:00.000Z' && clk.tue === '2026-12-10T15:00:00.000Z' && clk.fri === '2026-12-14T23:00:00.000Z' && clk.dst === '2026-03-09T22:00:00.000Z' && clk.fall === '2026-11-02T23:00:00.000Z' && /^Mon (12\/14 )?5:00 PM$/.test(clk.w), clk);
  /* the filter */
  await A.ev(() => { const b = document.querySelector('#gc-leads-hub [data-gclu-chip="pk"]'); if (b) b.click(); }); await sleep(1500);
  const pk = await A.ev(() => ({ label: (document.querySelector('#gc-leads-hub [data-gclu-chip="pk"]') || {}).textContent, rows: Array.from(document.querySelectorAll('#gc-leads-hub tr.gcl-lr')).map(tr => tr.getAttribute('data-gcl-id')).filter(x => /^PS/.test(x)) }));
  ok('F12 the Leads filter "🙋 Open to pick up": only the unassigned lead past its clock (PS35)', pk.label === '🙋 Open to pick up' && pk.rows.join() === 'PS35', pk);
  await A.ev(() => { const b = document.querySelector('#gc-leads-hub [data-gclu-chip="pk"]'); if (b) b.click(); }); await sleep(600);
  await A.ev(() => window._gcLeadsHub.open('PS30')); await sleep(1000);
  const d30 = await drawer(A); const oa = await A.ev(() => window._gcPortalStage.when(window._gcPortalStage.openAt(window._crm.leads.find(x => x.id === 'PS30'))));
  ok('F13 not open yet: the panel says when ("🙋 Open to pick up ' + oa + '")', d30 && d30.se.includes('🙋 Open to pick up ' + oa) && !d30.btn.includes('🙋 Pick up this lead'), d30 && d30.se);
  await A.ev(() => window._gcLeadsHub.close()); await sleep(300);
}
ok('C16 no pop-ups', !A.dialogs.length, A.dialogs);
ok('C17 no page errors', !errs.length && !A.errs.length, errs.concat(A.errs));
await A.close();
for (let i = 0; i < 40 && !(((cget('leads') || []).find(l => l.id === 'PS31') || {}).estInvites); i++) await sleep(500);

/* ── S. the senior estimator ── */
{
  const S = await computer('sbiffle@grayco-cs.com', { build: BUILD });
  S.page().on('pageerror', e => errs.push('est: ' + String(e.message).slice(0, 200)));
  await signIn(S, 'sbiffle@grayco-cs.com', 15000); await sleep(3000);
  await S.ev(() => window._setView('leads')); await sleep(1500);
  const can = await waitFor(S, () => window._gcPortalStage && window._gcPortalStage.can().pick ? window._gcPortalStage.can() : null, null, 15000);
  ok('S1 a senior estimator (by role): starts, invites and picks up; gives only through an admin (no 👤 Give to…)', can && can.start && can.invite && can.pick && !can.give, can);
  await S.ev(() => window._gcLeadsHub.open('PS35')); await sleep(1300);
  const d35 = await drawer(S);
  ok('S2 the lead panel (PS35, unassigned 8 days): 📐 Start estimate, 👤 Invite estimator…, 🙋 Pick up this lead', d35 && ['📐 Start estimate', '👤 Invite estimator…', '🙋 Pick up this lead'].every(x => d35.btn.includes(x)), d35 && d35.btn);
  if (SHOTDIR) ok('S3 screenshot portalstage_3.png (the lead panel with the buttons)', await shotEl(S, path.join(SHOTDIR, 'portalstage_3.png'), '#gcl-drawer [data-gcl-se]', 1000));
  /* ✅ Accept */
  await S.ev(() => window._gcLeadsHub.open('PS31')); await sleep(1200);
  const d31 = await drawer(S);
  await clickD(S, 'seacc');
  const acc = await waitFor(S, () => { const l = window._crm.leads.find(x => x.id === 'PS31'); return l && l.estimator === 'Demo Estimator'; }, null, 8000);
  const l31 = await lead(S, 'PS31');
  ok('S4 the invited estimator sees ✅ Accept; accepting makes him the estimator; the invite is marked accepted; logged', d31 && d31.btn.includes('✅ Accept — be the estimator') && acc && l31.estInvites[0].state === 'accepted' && (l31.activity || []).some(a => /📐 Estimator: Demo Estimator — accepted the invite from Wesley Johnson/.test(a.text)), { btn: d31 && d31.btn, inv: l31 && l31.estInvites });
  /* 🙋 Pick up */
  await S.ev(() => window._gcLeadsHub.open('PS35')); await sleep(1000);
  const n0 = BI.length; await clickD(S, 'sepick');
  const pk = await waitFor(S, () => { const l = window._crm.leads.find(x => x.id === 'PS35'); return l && l.estimator === 'Demo Estimator'; }, null, 8000);
  await sleep(800); const l35 = await lead(S, 'PS35');
  ok('S5 🙋 Pick up → he is the estimator, logged, the admins are told (?estpickup=1)', pk && l35.pickedUpBy === 'Demo Estimator' && (l35.activity || []).some(a => /🙋 picked it up \(nobody was assigned by /.test(a.text)) && BI.slice(n0).some(x => x.q === 'pickup' && x.body.lead.id === 'PS35'), { pk, BI: BI.slice(n0).map(x => x.q) });
  /* 📐 Start estimate */
  await S.ev(() => window._gcLeadsHub.open('PS30')); await sleep(1000);
  const n1 = BI.length; await clickD(S, 'startest');
  const st = await waitFor(S, () => { const l = window._crm.leads.find(x => x.id === 'PS30'), E3 = window._gcEST3 && window._gcEST3.status(); return l && l.stage === 'Estimating' && (E3 && E3.session && E3.session.leadId === 'PS30' && document.getElementById('ej-name') ? E3 : /* QELINES (12/22): the simple estimate */ window._gcQuickEst && (window._gcQuickEst.state().cur || {}).leadId === 'PS30' && document.querySelector('#gc-qe [data-qe-o=project]') ? { view: 'simple' } : null) || null; }, null, 20000);
  const nm = await S.ev(() => (document.querySelector('#gc-qe [data-qe-o=project]') || document.getElementById('ej-name') || {}).value);
  const l30 = await lead(S, 'PS30'), h = (l30.stageHistory || []).slice(-1)[0] || {};
  ok('S6 📐 Start estimate → the Estimate Builder opens linked to the lead (session leadId PS30, the name filled in)', st && /^(simple|estbuilder)$/.test(st.view) && nm === 'Demo Aspen Works — start here', { st, nm });
  ok('S7 …the lead moved to Estimating right then: "New Lead → Estimating", by Demo Estimator, why "started by Demo Estimator"', l30.stage === 'Estimating' && h.from === 'New Lead' && h.to === 'Estimating' && h.by === 'Demo Estimator' && h.why === 'started by Demo Estimator' && l30.estStageAt, h);
  ok('S8 …and, nobody being on it, he is its estimator (logged; no notice to himself)', l30.estimator === 'Demo Estimator' && l30.assignedBy === 'Demo Estimator' && (l30.activity || []).some(a => /📐 Estimator: Demo Estimator — started the estimate from the lead/.test(a.text)) && !BI.slice(n1).length, { est: l30.estimator, BI: BI.slice(n1) });
  await sleep(1500);
  await S.ev(() => { const v = (i, x) => { const e = document.getElementById(i); if (e) e.value = x; }; v('nl-desc', 'Demo shingles'); v('nl-cost', '100'); v('nl-qty', '2'); window.addLine(); }); await sleep(600);
  const svr = await S.ev(() => { try { return window._gcEST3.save(); } catch (e) { return 'err ' + e.message; } }); await sleep(1500);
  let sv = null;
  for (let i = 0; i < 20 && !sv; i++) { sv = await S.ev(() => Promise.resolve(window.idbGet ? window.idbGet('estimates') : []).then(l => { const e = (Array.isArray(l) ? l : []).find(x => x && x.leadId === 'PS30'); return e ? { id: e.id, leadId: e.leadId, createdBy: e.createdBy, where: 'the CRM estimate store' } : null; })); if (!sv) await sleep(500); }
  ok('S9 the saved estimate carries the lead (leadId PS30) and its maker (createdBy Demo Estimator)', sv && sv.createdBy === 'Demo Estimator', sv || { svr, st: await S.ev(() => window._gcEST3.status()), b: await S.ev(() => (typeof estimates !== 'undefined' ? estimates : []).slice(0, 3).map(e => ({ id: e.id, name: e.name, leadId: e.leadId, by: e.createdBy }))), n: await S.ev(() => ({ name: (document.getElementById('ej-name') || {}).value, lines: typeof lines !== 'undefined' ? lines.length : -1 })) });
  await S.ev(() => window._setView('leads')); await sleep(1500);
  await S.ev(() => window._gcLeadsHub.open('PS30')); await sleep(1300);
  const d30 = await drawer(S);
  ok('S10 the lead after: stage Estimating, the timeline "New Lead → Estimating (started by Demo Estimator)", the estimator, "📐 Open estimate"', d30 && d30.sel === 'Estimating' && /New Lead → Estimating \(started by Demo Estimator\)/.test(d30.txt) && /Demo Estimator/.test(d30.txt) && d30.btn.includes('📐 Open estimate'), d30 && { sel: d30.sel, btn: d30.btn });
  if (SHOTDIR) ok('S11 screenshot portalstage_4.png (the lead after the click)', await shotEl(S, path.join(SHOTDIR, 'portalstage_4.png'), '#gcl-drawer .gclu-s-status', 1900));
  /* forward only: Estimate Sent stays */
  await S.ev(() => window._gcLeadsHub.close()); await sleep(300);
  await S.ev(() => window._gcPortalStage.start('PS4')); await sleep(1500);
  ok('S12 forward only: Start estimate on an Estimate Sent lead opens the builder, the stage stays', (await lead(S, 'PS4')).stage === 'Estimate Sent');
  ok('S13 estimator: no pop-ups', !S.dialogs.length, S.dialogs);
  await S.close();
}
if (SHOTDIR) {
  const { execFileSync } = await import('child_process');
  const out = path.join(SHOTDIR, 'portalstage_5.png');
  try { execFileSync('python3', ['-c', "import sys\nfrom PIL import Image\na,b=Image.open(sys.argv[1]),Image.open(sys.argv[2])\nh=max(a.height,b.height)\nc=Image.new('RGB',(a.width+b.width+40,h+40),(241,245,249))\nc.paste(a,(10,20));c.paste(b,(a.width+30,20))\nc.save(sys.argv[3])", path.join(SHOTDIR, 'ps5_office.png'), path.join(SHOTDIR, 'ps5_card.png'), out]); } catch (e) { console.log(String(e).slice(0, 300)); }
  ok('S14 screenshot portalstage_5.png (the office\'s Give to… | the admin\'s approval card)', fs.existsSync(out));
}
ok('S15 no page errors (office, estimator)', !errs.length, errs);
const n = R.filter(Boolean).length; console.log('PORTALSTAGE ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
