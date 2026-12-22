// test_BSPMAPPR.mjs <build-dir> [shots-dir] — patch BSPMAPPR (owner 12/8: "show PM approvals from bid site in CRM approvals too") in the
// CRM (offline harness) with the REAL bid-hub.js / subportal.js behind it (qaa_world's in-memory Supabase). Made-up people and jobs; roles
// only; nobody is contacted (the lead-assigned notice — the PM's text — is answered by the test and counted).
//   1. a bid-site PM pick (BSFILL pmPending) is a card on the Owner's ✅ Approvals: "⏳ PM: Demo PM Two (Senior Project Manager) for <job> —
//      picked by Demo Estimator on the bid site" — ✅ Approve / 👤 Pick another / ✕ Decline; counted in the Approvals badge
//   2. a CRM lead with the same pick as its linked bid job → ONE card (PORTFORM's lead card is not shown)
//   3. ✅ Approve → the bid job's PM (pending cleared) AND the CRM lead's PM through the normal assign: ONE PM text, logged on both
//   4. 👤 Pick another (the PM list on the card) → that person on both; ✕ Decline → cleared on both, the picker told in the app
//   5. decided on the bid site → the CRM card closes (a fresh load) and the CRM lead waiting on the same pick is brought in step
//   6. Owners only: a non-Owner's CRM (the office) has no card and gets 403 from the server; no popups, no page errors
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
W.install();
const F = W.fns(BUILD), SP = F.sp._hub;
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const sp = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.4.' + (R.length % 200) + '.1' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com', EST = 'est@grayco-cs.com', PM = 'pm@grayco-cs.com', PM2 = 'pm2@grayco-cs.com', OFF = 'office@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };   /* made-up sign-ins for the offline CRM */
const SID = e => 'st_' + e.split('@')[0].replace(/[^a-z0-9]+/g, '_');
W.H.resetCloud(); W.H.cset('subs', []); W.H.cset('vendors', []); W.H.cset('schedule', []); W.H.cset('gc_automation_pause', { on: false });
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', phone: '(901) 555-0101', active: true },
  { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', phone: '(901) 555-0102', active: true }, { id: 'u4', name: 'Demo PM Two', email: PM2, role: 'Senior Project Manager', phone: '(901) 555-0103', active: true }, { id: 'u5', name: 'Demo Office', email: OFF, role: 'Office', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', active: true }, { email: PM, name: 'Demo PM', role: 'pm', active: true }, { email: PM2, name: 'Demo PM Two', role: 'pm', active: true }, { email: OFF, name: 'Demo Office', role: 'office', active: true });
[[OWN, 'Demo Owner'], [EST, 'Demo Estimator'], [PM, 'Demo PM'], [PM2, 'Demo PM Two']].forEach(([e, n], i) => { putRow('users', SID(e), { id: SID(e), email: e, name: n, role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-st' + i }, { user_id: SID(e), email: e }); ACC[e] = { pw: 'x', id: 'auth-st' + i }; });
const at0 = ago(30), at1 = ago(20);
const lead = (id, name, extra) => Object.assign({ id, name, title: name, type: 'Commercial', stage: 'New Lead', status: 'New', address: id + ' Demo St', city: 'Memphis', state: 'TN', estimator: 'Demo Estimator', bidDue: DAY(12), createdAt: ago(48), updatedAt: ago(48) }, extra || {});
const LPEND = { name: 'Demo PM Two', email: PM2, by: 'Demo Estimator', byEmail: EST, byRole: 'Estimator', at: at0 };
W.H.cset('leads', [lead('LA', 'Demo Aspen Clinic'), lead('LB', 'Demo Birch Depot', { pmPending: LPEND }), lead('LC', 'Demo Cedar Annex'), lead('LD', 'Demo Dogwood Hall'),
  lead('LE', 'Demo Elm Library', { pmPending: LPEND }), lead('LF', 'Demo Fir Office'), lead('LG', 'Demo Gum Plaza', { pmPending: Object.assign({}, LPEND, { name: 'Demo PM' }) })]);
W.H.cset('projects', []); W.H.cset('estimates', []); W.H.cset('projectDocs', []);
const BPEND = { id: SID(PM2), name: 'Demo PM Two', by: EST, byName: 'Demo Estimator', at: at1, via: 'bid-site' };
const job = (id, leadId, title, extra) => putRow('jobs', id, Object.assign({ id, title, address: leadId + ' Demo St', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(10), crmLeadId: leadId, crmLinkedVia: 'bid-site',
  pmId: '', estimatorId: SID(EST), postedAt: ago(40), postedBy: EST, tradeScopes: [], plans: [], pmPending: BPEND }, extra || {}), { job_id: id });
job('j_a', 'LA', 'Demo Aspen Clinic'); job('j_b', 'LB', 'Demo Birch Depot'); job('j_c', 'LC', 'Demo Cedar Annex'); job('j_d', 'LD', 'Demo Dogwood Hall'); job('j_e', 'LE', 'Demo Elm Library'); job('j_f', 'LF', 'Demo Fir Office');
const OT = tokOf(OWN);
/* j_e: an Owner already approved it on the bid site (the CRM lead LE still waits on the same pick) */
let r0 = await sp(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/j_e'), { pmId: SID(PM2) })], del: [] });
ok('0 the world: j_e decided on the bid site by an Owner (pmDecided, via bid-site)', r0.code === 200 && !rowData('jobs/j_e').pmPending && rowData('jobs/j_e').pmDecided && rowData('jobs/j_e').pmDecided.via === 'bid-site', { code: r0.code, j: r0.j, d: rowData('jobs/j_e').pmDecided });

/* the lead-assigned notice (bid-inbox ?notify=1 — the PM's text) and the in-app notices: answered here, counted */
const INBOX = [], NOTE = [];
W.H.onFn('bid-inbox', ({ body, query }) => { if (query && query.notify) { const b = body && body.body ? body.body : body; INBOX.push(Object.assign({}, b && b.lead, { __manual: !!(b && b.manual) })); } return { ok: true, items: [], sent: true }; });
/* ASGTEXT: the PM's text goes out for the page's report of a person's assignment ({ manual: true }); the page's older plain report of the same
   change is never a second text (bid-inbox / bid-alerts, test_ASGTEXT_fn) — so ONE text = ONE manual report for that lead + PM */
const manual = (list, id, pm) => list.filter(l => l && l.id === id && l.pm === pm && l.__manual);
const leadOf = (C, id) => C.ev(id => { const f = x => x && x.id === id; const l = (window._gcLeadsHubKit && window._gcLeadsHubKit.all().find(f)) || ((window._crm || {}).leads || []).find(f); return l ? { pm: l.pm || '', pend: l.pmPending ? l.pmPending.name : '', declined: l.pmDeclined ? l.pmDeclined.name : '', act: (l.activity || []).map(a => a.text) } : null; }, id);
const bsRows = C => C.ev(() => window._gcBsPm.rows({ kind: 'admin' }, Date.now()).map(r => ({ key: r.key, t: r.title, a: r.approve && r.approve.l, e: r.edit && r.edit.l, d: r.doc && r.doc.l, chain: r.chain })));
const allRows = C => C.ev(() => (window._gcAPX ? window._gcAPX.rows() : []).map(r => ({ key: r.key, t: r.title })));

const O = await W.H.computer(OWN, { build: BUILD, viewport: { width: 1280, height: 900 } });
try {
  await W.wireCrm(O, BUILD, F);
  await O.ctx.exposeFunction('__note', x => NOTE.push(x)).catch(() => {});
  ok('1a the Owner signs in to the CRM', await W.H.signIn(O, OWN, 60000));
  await W.H.waitFor(O, () => !!window._gcBsPm && !!window._gcPortForm && !!window._gcLeadsHub && ((window._crm || {}).leads || []).length >= 7, null, 90000);
  await O.ev(() => { const n = window._gcNotify; window._gcNotify = function(to, o){ try { window.__note({ to, o }); } catch (e) {} return n ? n.apply(this, arguments) : Promise.resolve({ ok: true }); }; });
  await O.ev(() => window._gcBsPm.load(true));
  const rows = await until(async () => { const x = await bsRows(O); return x.length >= 4 ? x : null; }, 30000) || [];
  const ra = rows.find(r => r.key === 'bp:pm:j_a');
  ok('1b the card: "⏳ PM: Demo PM Two (Senior Project Manager) for Demo Aspen Clinic — picked by Demo Estimator on the bid site" — ✅ Approve / 👤 Pick another / ✕ Decline',
    !!ra && ra.t === '⏳ PM: Demo PM Two (Senior Project Manager) for Demo Aspen Clinic — picked by Demo Estimator on the bid site' && ra.a === '✅ Approve' && ra.e === '👤 Pick another' && ra.d === '✕ Decline', rows);
  const apx = await until(async () => { const x = await allRows(O); return x.some(r => r.key === 'bp:pm:j_a') ? x : null; }, 20000) || [];
  ok('1c it is on the ✅ Approvals list itself (with the bid portal\'s cards)', apx.some(r => r.key === 'bp:pm:j_a') && apx.some(r => r.key === 'bp:pm:j_f'), apx.map(r => r.key));
  const set = await O.ev(() => { window._gcApprovalSetFresh && window._gcApprovalSetFresh(); const s = window._gcApprovalSet(); return { total: s.total, ids: (s.groups.other || []).map(x => x.id), tip: s.tip }; });
  ok('1d counted in the Approvals badge (one per card: the bid-site picks + PORTFORM\'s own lead pick)', ['pmpick_bs_j_a', 'pmpick_bs_j_b', 'pmpick_bs_j_c', 'pmpick_bs_j_d', 'pmpick_bs_j_f', 'pmpick_L_LG'].every(i => set.ids.includes(i)) && !set.ids.includes('pmpick_L_LB') && set.total >= 6 && /PM pick/.test(set.tip), set);
  /* 2. one card for a lead + its bid job with the same pick */
  const pf = await O.ev(() => window._gcPortForm.rows({ kind: 'admin' }, Date.now()).map(r => r.key));
  const apx2 = await until(async () => { const x = await allRows(O); return x.some(r => r.key === 'pmpick:L:LG') ? x : null; }, 20000) || [];
  ok('2 the CRM lead LB and its bid job have the same pick → ONE card (the bid job\'s, "the same pick as the CRM lead"); a different pick (LG) keeps its own — one card each on the list', !pf.includes('pmpick:L:LB') && apx2.filter(r => /LB|Demo Birch Depot/.test(r.key + r.t)).length === 1 && apx2.filter(r => /LG|Demo Gum Plaza/.test(r.key + r.t)).length === 1 && !apx2.some(r => /^td:pmpick/.test(r.key))
    && /same pick as the CRM lead/.test((rows.find(r => r.key === 'bp:pm:j_b') || {}).chain || '') && pf.includes('pmpick:L:LG'), { pf, pm: apx2.filter(r => /pmpick|^bp:pm:/.test(r.key)).map(r => r.key) });
  /* 5. decided on the bid site before → no card, the lead in step */
  const le = await until(async () => { const l = await leadOf(O, 'LE'); return l && l.pm === 'Demo PM Two' && !l.pend ? l : null; }, 20000);
  ok('5a decided on the bid site (j_e) → no CRM card, and the CRM lead waiting on the same pick gets the PM (the normal assign) — no card for LE either', !rows.some(r => r.key === 'bp:pm:j_e') && !pf.includes('pmpick:L:LE') && !!le && le.act.some(t => /PM approved: Demo PM Two/.test(t)), { le, pf });
  await shot('1_approvals_cards');

  /* 3. approve */
  await O.ev(() => { window._setView('approvals'); });
  const n0 = INBOX.length;
  await O.ev(() => window._gcBsPm.rows({ kind: 'admin' }, Date.now()).find(r => r.key === 'bp:pm:j_a').approve.f());
  const la = await until(async () => { const l = await leadOf(O, 'LA'); return l && l.pm === 'Demo PM Two' ? l : null; }, 20000);
  await sleep(2500);
  const ja = rowData('jobs/j_a');
  const texts = manual(INBOX.slice(n0), 'LA', 'Demo PM Two');
  ok('3a ✅ Approve → the bid job: Demo PM Two is the PM, nothing waits (the bid site shows no "waiting" any more), logged', ja.pmId === SID(PM2) && ja.pmEmail === PM2 && !ja.pmPending && ja.pmDecided.act === 'approved' && ja.log.some(x => /PM approved: Demo PM Two/.test(x.what)), ja);
  ok('3b … the linked CRM lead: the PM through the normal assign, logged on the lead', !!la && la.act.some(t => /PM approved: Demo PM Two/.test(t)), la);
  ok('3c … the page reports the assignment of Demo PM Two on LA to ASGTEXT\'s text path (the same assignment each time — counted as ONE text in 3f), and nobody else', texts.length >= 1 && new Set(texts.map(l => l.assignedAt)).size === 1 && !INBOX.slice(n0).some(l => l && l.id === 'LA' && l.pm !== 'Demo PM Two'), INBOX.slice(n0).map(l => l && [l.id, l.pm, l.__manual, l.assignedAt]));
  ok('3d … the card is gone from ✅ Approvals', !(await bsRows(O)).some(r => r.key === 'bp:pm:j_a') && !(await allRows(O)).some(r => r.key === 'bp:pm:j_a'));
  /* the merged card (LB + j_b): approve closes both */
  await O.ev(() => window._gcBsPm.rows({ kind: 'admin' }, Date.now()).find(r => r.key === 'bp:pm:j_b').approve.f());
  const lb = await until(async () => { const l = await leadOf(O, 'LB'); return l && l.pm === 'Demo PM Two' && !l.pend ? l : null; }, 20000);
  ok('3e the one card for LB + j_b → both decided: the lead\'s own waiting pick cleared too (no card left on either side)', !!lb && !rowData('jobs/j_b').pmPending && !(await O.ev(() => window._gcPortForm.rows({ kind: 'admin' }, Date.now()).some(r => r.key === 'pmpick:L:LB'))), { lb, jb: rowData('jobs/j_b').pmPending });

  /* 4. pick another — the PM list on the card */
  await O.ev(() => { window._setView('approvals'); });
  const btn = await until(() => O.ev(() => { const row = document.querySelector('.apx-row[data-k="bp:pm:j_d"]'); const b = row && [...row.querySelectorAll('button')].find(x => /Pick another/.test(x.textContent)); if (b) { b.click(); return true; } return false; }), 30000);
  const picker = await until(() => O.ev(() => { const p = document.querySelector('.apx-row[data-k="bp:pm:j_d"] [data-bspm-pick]'); return p ? [...p.querySelectorAll('option')].map(o => o.value).filter(Boolean) : null; }), 15000);
  ok('4a 👤 Pick another → a PM list right on the card (no popup), without the one picked', !!btn && !!picker && picker.includes('Demo PM') && !picker.includes('Demo PM Two'), picker);
  await shot('2_pick_another');
  const n1 = INBOX.length;
  await O.ev(() => { const p = document.querySelector('.apx-row[data-k="bp:pm:j_d"] [data-bspm-pick]'); const s = p.querySelector('select'); s.value = 'Demo PM'; s.dispatchEvent(new Event('change', { bubbles: true })); p.querySelector('[data-bspm-go]').click(); });
  const ld = await until(async () => { const l = await leadOf(O, 'LD'); return l && l.pm === 'Demo PM' ? l : null; }, 20000);
  await sleep(2000);
  ok('4b ✅ Make PM → Demo PM on the bid job and the CRM lead (not the pick), one text to Demo PM', rowData('jobs/j_d').pmId === SID(PM) && !rowData('jobs/j_d').pmPending && rowData('jobs/j_d').pmDecided.act === 'other' && !!ld
    && manual(INBOX.slice(n1), 'LD', 'Demo PM').length >= 1 && !INBOX.slice(n1).some(l => l && l.id === 'LD' && l.pm === 'Demo PM Two'), { ld, j: rowData('jobs/j_d').pmDecided, inbox: INBOX.slice(n1).map(l => l && [l.id, l.pm, l.__manual]) });
  /* decline */
  const nn = NOTE.length, n2 = INBOX.length;
  await O.ev(() => window._gcBsPm.rows({ kind: 'admin' }, Date.now()).find(r => r.key === 'bp:pm:j_c').doc.f());
  await until(() => !rowData('jobs/j_c').pmPending, 15000);
  const lc = await until(async () => { const l = await leadOf(O, 'LC'); return l && l.act.some(t => /PM pick declined: Demo PM Two/.test(t)) ? l : null; }, 15000);
  const told = await until(() => NOTE.slice(nn).find(x => x && /declined/i.test(JSON.stringify(x.o)) && x.to === EST), 10000);
  ok('4c ✕ Decline → cleared on the bid job (kept as declined) and logged on the CRM lead; no PM set, no PM text', !rowData('jobs/j_c').pmPending && rowData('jobs/j_c').pmDeclined.name === 'Demo PM Two' && !!lc && !lc.pm && !INBOX.slice(n2).some(l => l && l.id === 'LC'), { lc, j: rowData('jobs/j_c') });
  ok('4d … the estimator who picked is told in the app (a quiet notice — never a text)', !!told && told.o.quiet === true, NOTE.slice(nn));

  /* 5b. decided on the bid site while the card is up → a fresh load closes it */
  ok('5b (before) the card for j_f is up', (await bsRows(O)).some(r => r.key === 'bp:pm:j_f'));
  const r5 = await sp(OT, { action: 'save', key: 'jobs', upsert: [Object.assign({}, rowData('jobs/j_f'), { pmId: SID(PM2) })], del: [] });
  await O.ev(() => window._gcBsPm.load(true));
  const gone = await until(async () => !(await bsRows(O)).some(r => r.key === 'bp:pm:j_f'), 15000);
  ok('5b an Owner approves j_f on the bid site → the CRM card closes on the next load', r5.code === 200 && !!gone && rowData('jobs/j_f').pmId === SID(PM2));
  const d5 = await O.ev(() => fetch('/.netlify/functions/bid-hub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'pmpick', jobId: 'j_f', act: 'approve' }) }).then(r => r.status));
  ok('5c … and deciding it again from the CRM is refused (409 — never two decisions)', d5 === 409, d5);
  ok('1e no popups, no page errors (Owner)', !O.dialogs.length && !O.errs.length, { d: O.dialogs, e: O.errs.slice(0, 4) });
} finally { await O.close().catch(() => {}); }

/* 6. Owners only (the office here; the estimator's own decisions are refused the same way in test_BSPMAPPR_fn) */
const E = await W.H.computer(OFF, { build: BUILD, viewport: { width: 1280, height: 900 } });
try {
  await W.wireCrm(E, BUILD, F);
  ok('6a the office signs in to the CRM', await W.H.signIn(E, OFF, 60000));
  await W.H.waitFor(E, () => !!window._gcBsPm && !!window._gcPortForm, null, 90000); await sleep(1500);
  await E.ev(() => window._gcBsPm.load(true));
  await sleep(1500);
  const er = await E.ev(() => ({ rows: window._gcBsPm.rows({ kind: 'admin' }, Date.now()).length, picks: window._gcBsPm.picks().length }));
  const st = await E.ev(() => Promise.all([fetch('/.netlify/functions/bid-hub?pmpicks=1').then(r => r.status), fetch('/.netlify/functions/bid-hub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'pmpick', jobId: 'j_c', act: 'approve' }) }).then(r => r.status)]));
  ok('6b not an Owner (the office): no PM-pick cards (nothing loaded); the server answers 403 to the list and to a decision', er.rows === 0 && er.picks === 0 && st[0] === 403 && st[1] === 403, { er, st });
  ok('6c no popups, no page errors (office)', !E.dialogs.length && !E.errs.length, { d: E.dialogs, e: E.errs.slice(0, 4) });
} finally { await E.close().catch(() => {}); }

/* 3c / 4b replayed: every report the Owner's page made (in order) through the REAL bid-inbox ?notify=1 (ASGTEXT, Twilio answered here) →
   the PM gets ONE text per decision (sent now, or held to 7 AM by staff quiet hours — either way one) */
{
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-bspm', TWILIO_FROM: '+19015550000', TWILIO_FROM_ALERTS: '+19015550099', CRM_URL: 'https://crm.grayco-cs.com', CUST_QUIET_OFF: '1' });
  ['OWNER_EMAILS', 'SMS_ALERTS_OFF', 'BID_ALERTS_OFF', 'APPR_PING_OFF'].forEach(k => delete process.env[k]);
  const SMS = [], f0 = globalThis.fetch;
  globalThis.fetch = async (url, init) => { const u = new URL(String(url)); if (u.host === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(init.body))); return { ok: true, status: 201, headers: { get: () => 'application/json' }, json: async () => ({ sid: 'SM' + SMS.length }), text: async () => '{}' }; } if (u.host === 'api.resend.com') return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ id: 'm' }), text: async () => '{}' }; return f0(url, init); };
  const FN = path.join(BUILD, 'netlify/functions'), AUTO = require(path.join(FN, '_lib/automations.js'));
  AUTO._t.setStore({ get: async k => k === AUTO.KEY ? Object.assign(AUTO.defaults(), { staff_text_alerts: true, lead_good_text: false, lead_qualify_text: false }) : null, put: async () => true });
  const BI = require(path.join(FN, 'bid-inbox.js'));
  W.H.cset('users', (W.H.cget('users') || []).map(u => Object.assign({}, u, { cell: String(u.phone || '').replace(/\D/g, '') })));
  const T2 = tokOf(OWN), SAID = [];
  for (const l of INBOX) { const b = Object.assign({}, l); const man = b.__manual; delete b.__manual;
    const rr = await BI.handler({ httpMethod: 'POST', queryStringParameters: { notify: '1' }, headers: { authorization: 'Bearer ' + T2, origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify({ lead: b, manual: man }) }).catch(e => ({ body: String(e && e.stack || e) })); SAID.push([b.id, b.pm, man, String(rr && rr.body || '').slice(0, 500)]); }
  let tl0 = W.H.cget('gc_text_log'); if (typeof tl0 === 'string') { try { tl0 = JSON.parse(tl0); } catch (e) {} } if (tl0 && !Array.isArray(tl0)) tl0 = tl0.v || tl0.list || tl0.items || Object.values(tl0);
  const tl = (Array.isArray(tl0) ? tl0 : []).filter(x => x && x.type === 'assigned');
  /* ASSIGNTEXT2 (one new-lead text per person and role across a lead and its linked bid job): the bid job's own text (job.assignTexted, stamped only when
     it went or was held) counts; the lead's report is then told "already" — so the two together are exactly one */
  const jobTxt = (jid, e) => Object.keys((rowData('jobs/' + jid) || {}).assignTexted || {}).filter(k => k === 'pm:' + e).length;
  const one = (id, jid, e) => tl.filter(x => x.leadId === id).length + jobTxt(jid, e);
  ok('3f (replayed through the real ASGTEXT path) ONE assignment text for the approved PM on LA, and one for Demo PM on LD (by the lead or its bid job; sent or held to 7 AM); none on the declined LC', one('LA', 'j_a', PM2) === 1 && one('LD', 'j_d', PM) === 1 && !tl.some(x => x.leadId === 'LC') && !jobTxt('j_c', PM2), { tl: tl.map(x => [x.leadId, x.to || x.name, x.held]), job: ['j_a', 'j_c', 'j_d'].map(k => [k, (rowData('jobs/' + k) || {}).assignTexted]), said: SAID, n: INBOX.length });
  globalThis.fetch = f0;
}

async function shot(n){ if (!SHOTS) return; try { await O.page().screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: false }); } catch (e) {} }
const pass = R.filter(Boolean).length;
console.log(`\nBSPMAPPR ${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
