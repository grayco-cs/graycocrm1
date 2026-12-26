// test_ROLEDAY_e2e.mjs <build-dir> <role> [shot-dir] — ROLEDAY (owner 12/15: test "the way people actually use the CRM"; "don't do so
// many checks, do better checks"). One short, realistic day per role, click by click, on the LOCAL mocked copy (offline harness for the
// CRM; the REAL netlify functions on in-memory fakes for the bid site and the portals). Made-up people (example.test), jobs and amounts
// only; nothing leaves this computer; never the live site, never live data, nobody contacted.
//   owner      (desktop) Home → To-Do → Approvals → a priority-10 lead → assign it → open an estimate → post to bid portal → approve a card
//   office     (desktop) a new lead + customer → the duplicate-job warning → a PO / supplier bill → documents; no plan-room logins,
//                        no admin-only pay contracts
//   pm, apm    (390 phone) My jobs → the job page buttons → a photo / a message → daily log → change a sub's date (→ an Approvals card)
//                        → a change order; approvals only on his own jobs
//   estimator  (desktop) leads → plans / measure → Plans → Scopes → Estimate Builder (prices only from CRM prices, labor = Sub needed,
//                        the low-bid panel) → post the estimate
//   super      (390 phone) today's work, daily log, photos; no prices anywhere
//   sub        (390 phone) the bid site: open / download plans, measure, submit a bid; never another sub's data, prices or our takeoffs
//   customer   (390 phone) the customer portal: their job, no internal prices
// Each step is recorded as works / broken / confusing / slow (> 3 s) / console error / wrong permission. Exit 1 when a step is broken or
// a permission is wrong. Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_ROLEDAY_e2e.mjs . owner
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const ROLE = String(process.argv[3] || 'owner');
const SHOTS = process.argv[4] || process.env.GC_SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const SP0 = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
let WAITED = 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pause = ms => { WAITED += ms; return sleep(ms); };   /* a fixed wait the walkthrough adds (not counted as the app being slow) */
const ROWS = [];
const NOISE = /Failed to load resource|net::ERR|ResizeObserver|favicon|Script error|status of 40[134]|downloadable font|Refused to (load|apply|connect)|preload/i;
let CUR = null;   /* the page whose console counts for the running step */
function watch(page, who){
  page.__cerr = [];
  page.on('console', m => { if (m.type() === 'error' && !NOISE.test(m.text())) page.__cerr.push(who + ': ' + m.text().slice(0, 200)); });
  if (process.env.RD_WARN) page.on('console', m => { if (new RegExp(process.env.RD_WARN).test(m.text())) console.log('    [console] ' + m.text().slice(0, 200)); });
  page.on('pageerror', e => page.__cerr.push(who + ' PAGE ERROR: ' + String(e && e.message || e).slice(0, 200)));
}
/* one step: fn() returns { ok, why, perm?, confusing? } (or a bool); timed; console errors in that window recorded */
async function step(name, fn){
  if (process.env.RD_ONLY && !/^sign in|no alert/.test(name) && !new RegExp(process.env.RD_ONLY).test(name)) return true;
  const p = CUR, n0 = p && p.__cerr ? p.__cerr.length : 0, t0 = Date.now(); WAITED = 0;
  let r; try { r = await fn(); } catch (e) { r = { ok: false, why: 'threw: ' + String(e && e.message || e).split('\n')[0].slice(0, 240) }; }
  if (typeof r !== 'object' || r === null) r = { ok: !!r };
  const ms = Date.now() - t0 - WAITED, ce = p && p.__cerr ? p.__cerr.slice(n0) : [];
  const v = !r.ok ? (r.perm ? 'wrong permission' : 'broken') : r.confusing ? 'confusing' : ce.length ? 'console error' : ms > 3000 && !r.slowOk ? 'slow' : 'works';
  ROWS.push({ role: ROLE, step: name, v, ms, why: r.why || '', ce });
  console.log((v === 'works' ? '  ✓ ' : '  ✗ ') + '[' + v + '] ' + name + ' (' + (ms / 1000).toFixed(1) + ' s)' + (r.why && v !== 'works' ? ' — ' + String(r.why).slice(0, 500) : '') + (ce.length ? ' · ' + ce.slice(0, 3).join(' | ') : ''));
  return v !== 'broken' && v !== 'wrong permission';
}
function finish(){
  const bad = ROWS.filter(r => r.v === 'broken' || r.v === 'wrong permission');
  const c = {}; ROWS.forEach(r => { c[r.v] = (c[r.v] || 0) + 1; });
  console.log('ROLEDAY ' + ROLE + ': ' + Object.keys(c).map(k => c[k] + ' ' + k).join(', '));
  process.exit(bad.length ? 1 : 0);
}
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const RealNow = Date;   /* the browser runs on the real day; the made-up schedule must too */
const ymd = d => new RealNow(RealNow.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const SECRET_PRICE = 17345;      /* the customer contract on P1 — never shown to a super, a sub or the customer */
const SUB_PRICE = 6420;          /* Demo Drywall's price on P1 — never to another sub / the customer */
const fmt = n => Number(n).toLocaleString('en-US');

/* ═══════════════════════════ the CRM roles (offline harness) ═══════════════════════════ */
const CRM_ROLES = { owner: 1, office: 1, pm: 1, apm: 1, estimator: 1, super: 1 };
if (CRM_ROLES[ROLE]) {
  /* a weekday 10 AM Central clock in node (the approvals server code: quiet hours never hold a send) */
  const RealDate = Date, DAY = new RealDate(RealDate.now() - 864e5); while ([2, 3, 4].indexOf(DAY.getUTCDay()) < 0) DAY.setUTCDate(DAY.getUTCDate() - 1);   /* the last Tuesday–Thursday, 10 AM: a fixed date went stale (bid dates passed) */
  const OFF = RealDate.parse(DAY.toISOString().slice(0, 10) + 'T16:00:00Z') - RealDate.now();
  class FakeDate extends RealDate { constructor(...a){ if (a.length) super(...a); else super(RealDate.now() + OFF); } static now(){ return RealDate.now() + OFF; } }
  FakeDate.parse = RealDate.parse; FakeDate.UTC = RealDate.UTC; globalThis.Date = FakeDate;
  const H = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs');
  const { cset, cget, cloud } = H;
  /* node side: the REAL approvals code (portal.js approvalAction) on the harness's in-memory gc_kv; mail / texts recorded */
  const MAILS = [], SMS = []; let tick = 0;
  const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => 'application/json' }, arrayBuffer: async () => new ArrayBuffer(0) });
  const dv = v => decodeURIComponent(String(v || ''));
  globalThis.fetch = async (url, o) => {
    url = String(url); o = o || {}; const m = (o.method || 'GET').toUpperCase();
    await new Promise(r => setImmediate(r));
    if (/api\.resend\.com/.test(url)) { try { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => MAILS.push(x)); } catch (e) {} return res(200, { id: 'em_' + MAILS.length }); }
    if (/api\.twilio\.com/.test(url)) { SMS.push(Object.fromEntries(new URLSearchParams(o.body || ''))); return res(201, { sid: 'SM' + SMS.length }); }
    const u = new URL(url);
    if (u.pathname === '/rest/v1/gc_kv') {
      const k = u.searchParams.get('key') || '';
      if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => cloud.set(x.key, { key: x.key, value: x.value, updated_at: new Date(Date.now() + (++tick)).toISOString() })); return res(201, {}); }
      if (m === 'PATCH') { const key = dv(k).replace(/^eq\./, ''), r = cloud.get(key), at = dv(u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return res(200, []); const b = JSON.parse(o.body || '{}'); cloud.set(key, { key, value: b.value, updated_at: new Date(Date.now() + (++tick)).toISOString() }); return res(200, [{ key }]); }
      const keys = k.startsWith('in.') ? dv(k.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [dv(k).replace(/^eq\./, '')];
      return res(200, keys.filter(x => cloud.has(x)).map(x => cloud.get(x)));
    }
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return res(404, { code: 'PGRST205', message: 'schema cache' });
    return res(m === 'POST' ? 201 : 200, []);
  };
  Object.assign(process.env, { SUPABASE_URL: 'https://ieeonhpfahmwwecizdut.supabase.co', SUPABASE_SERVICE_KEY: 'sb_secret_test_only', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1',
    TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-roleday', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.example.test' });
  ['PORTAL_MAIL_OFF', 'OWNER_EMAILS', 'SMS_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'APPR_PING_OFF'].forEach(k => delete process.env[k]);
  const PC = require(path.join(BUILD, 'netlify/functions/portal.js'))._core;

  /* the people: made up, gated by ROLE */
  const ACC = { owner: ['owner-rd@example.test', 'Demo Owner', 'admin', 'Admin'], office: ['office-rd@example.test', 'Demo Office', 'office', 'Office'],
    pm: ['pm-rd@example.test', 'Demo PM', 'staff', 'Project Manager'], pm2: ['pm2-rd@example.test', 'Other PM', 'staff', 'Project Manager'],
    apm: ['apm-rd@example.test', 'Demo APM', 'staff', 'Assistant Project Manager'], estimator: ['est-rd@example.test', 'Demo Estimator', 'staff', 'Estimator'],
    super: ['super-rd@example.test', 'Demo Super', 'staff', 'Superintendent'] };
  const USERS = Object.keys(ACC).map(k => { const [email, name, hr, role] = ACC[k]; H.ACCOUNTS[email] = { id: 'u-rd-' + k, name, role: hr }; return Object.assign({ id: 'u-rd-' + k, name, email, role, active: true }, k === 'owner' ? { payType: 'owner' } : {}); });
  const EMAIL = ACC[ROLE][0], ME = USERS.find(u => u.email === EMAIL);
  H.resetCloud();
  cset('users', USERS);
  cset('projects', [
    { id: 'P1', autoPO: 'R101', name: 'Demo Kitchen Remodel', client: 'Pat Sample', clientPhone: '901-555-0190', clientEmail: 'pat@sample-customer.test', address: '12 Sample St, Memphis TN', pm: 'Demo PM', apm: 'Demo APM', superintendent: 'Demo Super', status: 'active', contract: SECRET_PRICE, contractSigned: true, type: 'Residential', startDate: ymd(-5), endDate: ymd(20),
      subs: [{ subId: 'S1', name: 'Demo Drywall Co', trade: 'Drywall', status: 'Awarded', price: SUB_PRICE, startDate: ymd(2), endDate: ymd(4) }], createdAt: ago(30), updatedAt: ago(1) },
    { id: 'P2', autoPO: 'R102', name: 'Other PM Bath', client: 'Lee Sample', clientPhone: '901-555-0191', address: '14 Sample St, Memphis TN', pm: 'Other PM', status: 'active', contract: 9100, contractSigned: true, type: 'Residential', createdAt: ago(40), updatedAt: ago(2) },
    { id: 'P3', autoPO: 'C201', name: 'Demo Clinic TI', client: 'Sample Health LLC', address: '300 Sample Pkwy, Memphis TN', pm: 'Demo PM', status: 'estimating', type: 'Commercial TI', sqft: 6000, createdAt: ago(5), updatedAt: ago(1) }]);
  cset('subs', [{ id: 'S1', name: 'Demo Drywall Co', company: 'Demo Drywall Co', trade: 'Drywall', isSub: true, email: 'dd@demo-sub.test', w9: true, coi: true, coiExp: '2030-01-01' },
    { id: 'S2', name: 'Demo Paint Co', company: 'Demo Paint Co', trade: 'Paint', isSub: true, email: 'dp@demo-sub.test' }]);
  cset('vendors', [{ id: 'V1', name: 'Demo Lumber Supply', company: 'Demo Lumber Supply', supplier: true, type: 'Supplier', email: 'ar@demo-lumber.test' }]);
  cset('customers', [{ id: 'CU1', name: 'Pat Sample', phone: '901-555-0190', email: 'pat@sample-customer.test', address: '12 Sample St, Memphis TN' }]);
  cset('schedule', [
    { id: 'SC1', pid: 'P1', title: 'Hang drywall — kitchen', date: ymd(2), endDate: ymd(4), time: '8:00 AM', vendor: 'Demo Drywall Co', subId: 'S1', type: 'work', scope: 'company', updatedAt: ago(1) },
    { id: 'SC2', pid: 'P1', title: 'Demo crew — cabinets out', date: ymd(0), time: '8:00 AM', assignee: 'Demo Super', type: 'work', scope: 'company', updatedAt: ago(1) }]);
  cset('leads', [
    { id: 'L10', name: 'Demo Ten Church Reroof', type: 'Commercial', leadKind: 'Commercial', stage: 'New Lead', address: '3 Demo Ln, Memphis TN', contactName: 'Pastor Sample', phone: '901-555-0170', priority: 10, prioritySetAt: ago(1), prioritySetBy: 'Demo Owner', ...(ROLE === 'estimator' ? { estimator: 'Demo Estimator', estimatorEmail: ACC.estimator[0], assignManual: true } : {}), bidDue: ymd(9) + 'T14:00', createdAt: ago(1), updatedAt: ago(1),
      docs: [{ ref: 'sb:crm-files/leads/L10/roof-plan.pdf', name: 'Roof plan A-1.pdf', type: 'application/pdf', size: 52000 }] },
    { id: 'L4', name: 'Demo Small Patio', type: 'Residential', stage: 'New Lead', address: '8 Demo Ct', contactName: 'Sam Sample', phone: '901-555-0171', priority: 4, createdAt: ago(2), updatedAt: ago(2) }]);
  cset('rates', [{ id: 'RB1', desc: '1/2" drywall sheet', cost: 14.5, unit: 'sheet', cat: 'Drywall', type: 'material' }, { id: 'RB2', desc: 'Drywall labor', cost: 1.1, unit: 'sf', cat: 'Drywall', type: 'labor' }]);
  cset('estimates', [{ id: 'E1', name: 'Demo Clinic TI estimate', num: 'C-201', pid: 'P3', jobType: 'Commercial', status: 'Draft', date: ymd(-1), savedAt: ago(1), updatedAt: ago(1),
    lines: [{ id: 'e1', cat: 'Drywall', desc: 'Drywall (sample)', qty: 1, unit: 'lump sum', cost: 9000, charge: 12000, type: 'sub' }], totalCharge: 12000 }]);
  cset('invs', [{ id: 'INV1', pid: 'P1', type: 'sub', subId: 'S1', sub: 'Demo Drywall Co', amt: 2100, invNum: 'DD-1', status: 'received', recvDate: ymd(-1) }]);
  cset('expenses', []); cset('punch', []); cset('timesheets', []); cset('dailyLogs', []); cset('projectDocs', [
    { id: 'D1', pid: 'P1', name: 'Kitchen plan.pdf', cat: 'Plans/Drawings', ref: 'crm-files/p1/plan.pdf', type: 'application/pdf', uploadedAt: ago(3) }]);
  cset('gc_automation_pause', { on: false });
  cset('gc_approval_queue', '[]');
  /* the approvals queue: a customer e-mail on the PM's job, one on the other PM's job */
  await PC.queueApproval({ id: 'AQ1', kind: 'portal_link', pid: 'P1', jobName: 'Demo Kitchen Remodel', pm: { name: 'Demo PM', email: ACC.pm[0] }, to: 'pat@sample-customer.test', title: '🔗 Portal link — Demo Kitchen Remodel', subject: 'Your GrayCo portal', html: '<p>Hi Pat, here is your portal.</p>', meta: {} });
  await PC.queueApproval({ id: 'AQ2', kind: 'portal_link', pid: 'P2', jobName: 'Other PM Bath', pm: { name: 'Other PM', email: ACC.pm2[0] }, to: 'lee@sample-customer.test', title: '🔗 Portal link — Other PM Bath', subject: 'Your GrayCo portal', html: '<p>Hi Lee</p>', meta: {} });
  /* a change of plans the PM already approved: now the owner's (step admin) */
  await PC.queueApproval({ id: 'AQ3', kind: 'portal_link', pid: 'P1', jobName: 'Demo Kitchen Remodel', pm: 'Demo PM', pmEmail: ACC.pm[0], to: 'pat@sample-customer.test', title: '🔗 Portal link (2) — Demo Kitchen Remodel', subject: 'Your GrayCo portal', html: '<p>Hi Pat, your portal again.</p>', meta: {} });
  { const r = cloud.get('gc_approval_queue'); const l = JSON.parse(r.value); l.forEach(x => { if (x.id === 'AQ3') { x.step = 'admin'; x.pmApprovedBy = 'Demo PM'; } }); cloud.set('gc_approval_queue', Object.assign({}, r, { value: JSON.stringify(l) })); }
  const APPR = [];
  const AQ = () => { const v = cget('gc_approval_queue'); return typeof v === 'string' ? JSON.parse(v) : (v || []); };
  const whoOf = e => { const u = USERS.find(x => x.email === e) || {}; const a = H.ACCOUNTS[e] || {}; return { ok: true, email: e, name: u.name || a.name, role: a.role, admin: a.role === 'admin' }; };
  /* ✅ Approvals inbox: the REAL feed + router (netlify/functions/_lib/apprinbox.js, as appr-inbox.js calls it) for the signed-in person */
  const IB = require(path.join(BUILD, 'netlify/functions/_lib/apprinbox.js'));
  H.onFn('appr-inbox', async ({ body }) => { const b = body || {}, who = whoOf(EMAIL); let a;
    if (b.op === 'list') a = { status: 200, out: await IB.inbox(who, { all: b.all === true }) };
    else if (b.op === 'act') a = await IB.act(who, Object.assign({}, b, { op: String(b.decision || '') }));
    else if (b.op === 'batch') a = await IB.batch(who, b);
    else if (b.op === 'report') a = { status: 200, out: await IB.report(who, b.items) };
    else a = { status: 200, out: { ok: true } };
    APPR.push({ fn: 'appr-inbox', op: b.op, key: b.key, status: a.status }); return { status: a.status, body: a.out }; });
  H.onFn('portal', async ({ body, A }) => {
    if (body && body.action === 'approval') { const o = await PC.approvalAction(body, whoOf(EMAIL)); APPR.push({ op: body.op, id: body.id, status: o.status }); return { status: o.status, body: o.out }; }
    return { ok: true };
  });
  const BH = [];
  H.onFn('bid-hub', x => { if (x.method === 'POST') { BH.push(x.body); return { ok: true, jobId: 'BJ' + BH.length, created: true, files: 0, notCopied: [] }; }
    return { ok: true, jobs: [], subs: [], bids: [], me: { email: EMAIL, admin: ROLE === 'owner', estimator: ROLE === 'estimator', canInvite: true, canPublic: true } }; });
  /* the plan-room list: the real server answers 403 to anyone but the Admin role (netlify/functions/bid-inbox.js "Only an Admin opens the 📐 plan rooms") */
  H.onFn('bid-inbox', x => { if (x.query && x.query.planpick && ROLE !== 'owner') return { status: 403, body: { error: 'Only an Admin opens the 📐 plan rooms — ask an admin.', askAdmin: true } };
    return { ok: true, items: [], drafts: [] }; });

  const PHONE = { pm: 1, apm: 1, super: 1 }[ROLE];
  const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
  const DEV = `(() => { const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} }; d(Navigator.prototype, 'userAgent', ${JSON.stringify(UA)}); d(Navigator.prototype, 'maxTouchPoints', 5); })()`;
  const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
  const C = await H.computer(ROLE, PHONE ? { build: BUILD, mobile: true, viewport: { width: 390, height: 844 }, init: [DEV, NOWRONG] } : { build: BUILD, viewport: process.env.RD_W ? { width: +process.env.RD_W, height: 844 } : { width: 1440, height: 900 }, init: [NOWRONG] });
  const page = C.page(); watch(page, ROLE); CUR = page;
  const ev = (f, a) => C.ev(f, a);
  const until = (f, a, ms) => H.waitFor(C, f, a, ms || 15000);
  const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'roleday_' + ROLE + '_' + n + '.png') }).catch(() => {}); };
  const bodyText = () => ev(() => document.body.innerText);
  const view = v => ev(v => { window._setView(v); }, v);

  await step('sign in as ' + ME.role + ' — the CRM opens with the jobs', async () => {
    const okIn = await H.signIn(C, EMAIL, 20000);
    const ready = await until(() => !!(window._crm && (window._crm.projects || []).length >= 3 && (window._crm.leads || []).length >= 2), null, 90000);
    return { ok: okIn && !!ready, why: 'signed in ' + okIn + ', data ' + !!ready, slowOk: true };
  });
  await sleep(4000);

  /* ─────────────── OWNER (desktop) ─────────────── */
  if (ROLE === 'owner') {
    await step('Home: the dashboard greets me; To-Do and Approvals are in the menu', async () => {
      const t = await bodyText(); await shot('1home');
      return { ok: /Welcome, Demo Owner/.test(t) && /To-Do/.test(t) && /Approvals/.test(t), why: t.slice(0, 200) };
    });
    await step('To-Do: opens', async () => {
      await view('todo'); await pause(1500);
      const t = await bodyText();
      return { ok: /to-?do/i.test(t) && !/Something went wrong/.test(t), why: t.slice(0, 300) };
    });
    await step('Approvals: the card the PM already approved is waiting on me (PM-step cards stay with their PMs)', async () => {
      await ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
      const r = await until(() => document.querySelector('.apx-row[data-k="ap2:AQ3"]') ? true : null, null, 40000);
      await shot('2approvals');
      return { ok: !!r, why: 'rows: ' + JSON.stringify(await ev(() => [...document.querySelectorAll('.apx-row')].map(x => x.getAttribute('data-k')))) };
    });
    await step('Leads: the priority-10 lead is on the list with its 10', async () => {
      await view('leads');
      const r = await until(() => { const tr = document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="L10"]'); return tr ? tr.innerText.replace(/\s+/g, ' ') : null; }, null, 30000);
      return { ok: !!r && /\b10\b/.test(r), why: r };
    });
    await step('Assign the priority-10 lead to the estimator (the row\'s assign picker)', async () => {
      const pick = await ev(async () => { const b = document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="L10"] [data-gcl-asg]'); if (!b) return { err: 'no assign button on the row' }; b.click(); await new Promise(z => setTimeout(z, 600));
        const p = document.getElementById('gcl-asgpick'); const names = p ? [...p.querySelectorAll('[data-asg-to]')].map(x => x.getAttribute('data-asg-to')) : []; const t = p && p.querySelector('[data-asg-to="Demo Estimator"]'); if (t) t.click(); return { names, clicked: !!t }; });
      const saved = await until(() => { const l = (window._crm.leads || []).find(x => x.id === 'L10'); return l && /Demo Estimator/.test(JSON.stringify([l.estimator, l.assignedTo, l.assignee, l.pm])) ? true : null; }, null, 10000);
      const row = await ev(() => { const tr = document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="L10"] td.c-who'); return tr ? tr.innerText : ''; });
      return { ok: !!pick.clicked && !!saved && /Demo Estimator/.test(row), why: JSON.stringify({ pick, saved, row }) };
    });
    await step('Estimates: the clinic estimate is listed and opens in the Estimate Builder', async () => {
      await view('estimates'); await pause(1200);
      const listed = /Demo Clinic TI estimate|C-201/.test(await bodyText());
      let clicked = false; try { await page.locator('div', { has: page.getByText('Demo Clinic TI estimate', { exact: true }) }).getByRole('button', { name: /^(✏ )?(Open|Edit)$/ }).last().click({ timeout: 5000 }); clicked = true; } catch (e) {}
      const open = await until(() => { const sm = document.getElementById('est-summary'); return sm && sm.offsetParent && typeof lines !== 'undefined' && lines.some(l => l && l.desc === 'Drywall (sample)') ? true : null; }, null, 30000);
      await shot('3estimate');
      return { ok: listed && clicked && !!open, why: 'listed ' + listed + ', Open clicked ' + clicked + ', builder ' + open };
    });
    await step('📢 Put the priority-10 lead on the bid portal (one post, no dialog)', async () => {
      const n0 = BH.length;
      await ev(() => window._gcBidPost.open({ leadId: 'L10' }));
      const m = await until(() => document.querySelector('#gcbp-modal [data-bp="post"]') ? true : null, null, 15000);
      const prio = await ev(() => !!document.querySelector('#gcbp-modal [data-bp-prio10]'));
      await ev(() => { const t = document.querySelector('#gcbp-modal [data-bp="trade"]'); if (t && !t.checked) t.click(); document.querySelector('#gcbp-modal [data-bp="post"]').click(); });
      for (let i = 0; i < 30 && BH.length === n0; i++) await pause(300);
      const err = await ev(() => (document.querySelector('#gcbp-modal [data-bp-err]') || {}).textContent || '');
      return { ok: !!m && !prio && BH.length > n0, why: JSON.stringify({ sheet: !!m, prioBlock: prio, posted: BH.length - n0, err }) };
    });
    await step('Approvals: Approve the PM-approved portal e-mail (Approve → Yes) — it goes and leaves the list', async () => {
      await ev(() => { const m = document.getElementById('gcbp-modal'); if (m) m.remove(); try { window._gcApprovalsRefresh(); } catch (e) {} window._setView('approvals'); });
      await until(() => document.querySelector('.apx-row[data-k="ap2:AQ3"]') ? true : null, null, 20000);
      const b = await ev(() => { const x = [...document.querySelectorAll('.apx-row[data-k="ap2:AQ3"] button')].find(b => /Approve/.test(b.textContent)); if (x) { x.click(); return x.textContent.trim(); } return null; });
      await pause(600);
      await ev(() => { const y = document.querySelector('.apx-row[data-k="ap2:AQ3"] [data-apx-conf="yes"]'); if (y) y.click(); });
      let done = null; for (let i = 0; i < 40 && !done; i++) { const it = AQ().find(x => x.id === 'AQ3'); if (it && it.status !== 'waiting') done = it.status; else await pause(300); }
      const gone = await until(() => !document.querySelector('.apx-row[data-k="ap2:AQ3"]') || /sent|approved/i.test((document.querySelector('.apx-row[data-k="ap2:AQ3"]') || {}).innerText || '') ? true : null, null, 10000);
      await shot('4approved');
      return { ok: !!b && !!done && !!gone, why: JSON.stringify({ b, done, gone, calls: APPR.slice(-3), mails: MAILS.length }) };
    });
  }

  /* ─────────────── OFFICE (desktop) ─────────────── */
  if (ROLE === 'office') {
    const L0 = (await ev(() => (window._crm.leads || []).map(l => l.id)));
    await step('Leads → 📞 Log a phone call: an existing customer (same phone as her open job) calls about a leak → 💾 Save lead', async () => {
      await view('leads'); await pause(1500);
      await page.getByRole('button', { name: /Log a phone call/ }).first().click({ timeout: 8000 });
      await page.waitForSelector('#gc-cl-ov [data-cl="name"], #gc-cl-ov input', { timeout: 8000 });
      const f = (k, v) => ev(([k, v]) => { const ov = document.getElementById('gc-cl-ov'); const e = ov.querySelector('[name="' + k + '"]') || ov.querySelector('[data-cl="' + k + '"]'); if (!e) return false; e.focus(); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set; set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [k, v]);
      const filled = [await f('name', 'Pat Sample'), await f('phone', '901-555-0190'), await f('need', 'Leak over the new kitchen window'), await f('service', 'remodel'), await f('address', '12 Sample St, Memphis TN'), await f('heard', 'Repeat customer')];
      const say = await ev(() => document.getElementById('gc-cl-ov').innerText.replace(/\s+/g, ' '));
      await ev(() => { const b = [...document.querySelectorAll('#gc-cl-ov button')].find(b => /Save lead/.test(b.textContent)); b.click(); });
      const made = await until(L0 => { const l = (window._crm.leads || []).find(x => L0.indexOf(x.id) < 0 && /Pat Sample/.test(JSON.stringify(x))); return l ? { id: l.id, stage: l.stage, pid: l.pid || l.attachToPid || l.projectId || '', repeat: l.repeatOf || l.existingJob || '' } : null; }, L0, 10000);
      const after = await ev(() => { const ov = document.getElementById('gc-cl-ov'); return ov && ov.offsetParent ? ov.innerText.replace(/\s+/g, ' ').slice(0, 300) : ''; });
      const warned = /already|open job|existing|R101|Demo Kitchen/i.test(say + ' ' + after);
      await shot('1calllead');
      return { ok: filled.every(Boolean) && !!made, confusing: !!made && !warned && !made.pid, why: JSON.stringify({ filled, made, warned, after: after.slice(0, 160) }) + (made && !warned && !made.pid ? ' — the caller already has an open job (R101, same phone) but the form never says so and the lead is not tied to it' : '') };
    });
    await step('Projects → + New Project for the same customer → the duplicate-job question ("looks like a job you already have")', async () => {
      await ev(() => { const ov = document.getElementById('gc-cl-ov'); if (ov) { const x = [...ov.querySelectorAll('button')].find(b => b.textContent.trim() === '✕'); if (x) x.click(); else ov.remove(); } });
      await view('projects'); await pause(1500);
      await page.getByRole('button', { name: /New Project/ }).first().click({ timeout: 8000 }); await pause(600);
      const form = page.locator('div', { has: page.locator('input[placeholder="Type or select customer"]') }).filter({ has: page.getByRole('button', { name: 'Create', exact: true }) }).last();
      await form.locator('input').first().fill('Pat Sample — window leak');
      await form.locator('input[placeholder="Type or select customer"]').fill('Pat Sample');
      const sug = await ev(() => [...document.querySelectorAll('datalist option')].map(o => o.textContent).filter(t => /Pat Sample/.test(t))[0] || null);
      await form.locator('input').nth(2).fill('12 Sample St, Memphis TN', { timeout: 3000 }).catch(() => {});
      await page.getByRole('button', { name: 'Create', exact: true }).first().click({ timeout: 5000 });
      const ask = await until(() => { const a = document.querySelector('[data-dj-ask]'); return a ? a.innerText.replace(/\s+/g, ' ').slice(0, 240) : null; }, null, 6000);
      const made = await ev(() => (window._crm.projects || []).filter(p => /window leak/.test(p.name || '')).map(p => p.id));
      await shot('2dupjob');
      return { ok: !!ask && /already have/i.test(ask) && !made.length, why: JSON.stringify({ sug, ask, made }) };
    });
    await step('Duplicate question → "Open" the job she already has (nothing new made)', async () => {
      const r = await ev(() => { const a = document.querySelector('[data-dj-ask]'); if (!a) return null; const b = [...a.querySelectorAll('button')].find(b => /^Open/.test(b.textContent.trim())); if (b) { b.click(); return b.textContent.trim(); } return null; });
      await pause(1500);
      const made = await ev(() => (window._crm.projects || []).filter(p => /window leak/.test(p.name || '')).length);
      return { ok: !!r && made === 0, why: JSON.stringify({ r, made }) };
    });
    await step('Expenses → + Add a supplier bill on the job (project R101, Demo Lumber Supply, $412.50) → Save', async () => {
      await ev(() => document.querySelectorAll('[data-dj-ask], .gc-dj-ov').forEach(x => x.remove()));
      await view('expenses'); await pause(1500);
      await page.getByRole('button', { name: '+ Add', exact: true }).first().click({ timeout: 8000 }); await pause(600);
      const form = page.locator('div', { has: page.getByText('Add New', { exact: true }) }).last();
      const sels = form.locator('select'); const ins = form.locator('input');
      const pv = await sels.nth(0).evaluate(s => { const o = [...s.options].find(o => /R101/.test(o.textContent)); return o ? o.value : null; });
      await sels.nth(0).selectOption(pv);
      await form.locator('input[placeholder="Type or select..."]').fill('Demo Lumber Supply');
      const txt = form.locator('input:not([type=date]):not([placeholder])');
      await txt.nth(0).fill('Window trim lumber'); await txt.nth(1).fill('412.50');
      const po = await txt.nth(2).inputValue().catch(() => '');
      await form.getByRole('button', { name: 'Save', exact: true }).click();
      const saved = await until(() => { const e = (window._crm.expenses || []).find(x => /Window trim/.test(x.desc || x.description || '')); return e ? { pid: e.pid || e.projectId, amt: e.amt || e.amount, po: e.po || e.poNum || '', vendor: e.vendor } : null; }, null, 8000);
      await shot('3bill');
      return { ok: !!saved && saved.pid === 'P1' && Math.abs(parseFloat(saved.amt) - 412.5) < 0.01, confusing: !!saved && !/R101/.test(String(saved.po) + po), why: JSON.stringify({ pv, po, saved }) + (saved && !/R101/.test(String(saved.po) + po) ? ' — the PO # box stays empty after picking the job (its PO is R101); the office has to type it' : '') };
    });
    await step('The job page → 📄 Documents: the kitchen plan is there', async () => {
      await view('projects'); await pause(1500);
      await page.locator('table').getByText('Demo Kitchen Remodel', { exact: true }).first().click({ timeout: 6000 }).catch(() => {}); await pause(2500);
      const tab = await ev(() => { const b = [...document.querySelectorAll('button, [role=tab]')].find(b => b.getClientRects().length && /^(📄|📁|🗂)?\s*(Documents|Docs|Files)\b/.test(b.textContent.trim())); if (b) { b.click(); return b.textContent.trim().slice(0, 30); } return { tabs: [...document.querySelectorAll('button, [role=tab]')].filter(b => b.getClientRects().length && b.getBoundingClientRect().top < 400 && b.getBoundingClientRect().left > 200).map(b => b.textContent.trim().slice(0, 18)).slice(0, 40) }; });
      const seen = await until(() => /Kitchen plan\.pdf/.test(document.body.innerText) ? true : null, null, 10000);
      await shot('4docs');
      return { ok: !!seen, why: JSON.stringify({ tab, seen }) };
    });
    await step('Permission: Admin → 📐 Plan rooms shows no plan-room logins for the office ("ask an admin")', async () => {
      await view('admin'); await pause(2500);
      const r = await ev(async () => { const b = [...document.querySelectorAll('button, [role=button], a, div')].filter(x => x.getClientRects().length && /Plan rooms/.test(x.textContent) && x.textContent.length < 160).pop(); if (b) b.click(); await new Promise(z => setTimeout(z, 2500));
        const t = document.body.innerText; return { clicked: !!b, ask: /ask an admin/i.test(t), pw: [...document.querySelectorAll('input[type=password]')].filter(i => i.offsetParent).length, user: /Username|Login:|password on file/i.test(t) }; });
      return { ok: r.pw === 0 && !r.user, perm: true, why: JSON.stringify(r) };
    });
    await step('Permission: Payroll → Employees: pay contracts read "Contract on file — admin only" (office still sees pay)', async () => {
      await view('payroll'); await pause(2000);
      await ev(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Employees'); if (b) b.click(); }); await pause(2000);
      const r = await ev(() => { const t = document.body.innerText; return { adminOnly: /admin only/i.test(t), addContract: [...document.querySelectorAll('button')].some(b => b.offsetParent && /Add contract/i.test(b.textContent)), words: /What the contract says/i.test(t) }; });
      await shot('5payroll');
      return { ok: !r.addContract && !r.words, perm: true, why: JSON.stringify(r) };
    });
  }

  /* ─────────────── PM / APM (390 phone) ─────────────── */
  const visBtns = () => ev(() => [...document.querySelectorAll('button, a, [role=button]')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0 && getComputedStyle(b).visibility !== 'hidden'; }).map(b => b.textContent.replace(/\s+/g, ' ').trim().slice(0, 24)).filter(Boolean).slice(-40));
  const tap = async (rx, within) => { const loc = page.locator((within || '') + ' button:visible, ' + (within || '') + ' [role=button]:visible, ' + (within || '') + ' a:visible').filter({ hasText: rx }).last(); await loc.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); await loc.tap({ timeout: 5000 }); };
  const topSheet = () => ev(() => { const c = [...document.querySelectorAll('.gc-ra-sheet, .gc-fs-sheet, .gc-fh-sheet, #gc-ps-page, #gc-fs-sh, #gc-pj-sh, [role=dialog], .gcu-layer')].filter(x => x.getClientRects().length && x.offsetHeight > 50); const x = c[c.length - 1]; return x ? { id: x.id, cls: String(x.className).slice(0, 40), text: x.innerText.replace(/\s+/g, ' ').slice(0, 400) } : null; });
  const closeSheets = () => ev(() => { try { if (window._gcPhotos && window._gcPhotos.state && window._gcPhotos.state.open) window._gcPhotos.close(); } catch (e) {} document.querySelectorAll('.gc-ra-sheet, .gc-fs-sheet, .gc-fh-sheet, #gc-ps-page, #gc-fs-sh, #gc-pj-sh, #_gcJobMsgOv, .gcu-layer').forEach(o => o.remove()); document.documentElement.classList.remove('gc-ps-open'); });
  const openJob = async () => {
    await closeSheets();
    if (!(await ev(() => /Edit job info/.test(document.body.innerText) && /Change order/.test(document.body.innerText)))) {
      await page.locator('#gc-fh-tabs [data-t="home"]').first().tap({ timeout: 4000 }).catch(() => {}); await pause(1200);
      await page.locator('.gc-pj-home [data-pid="P1"]:visible, [data-pid="P1"]:visible').first().tap({ timeout: 5000 }).catch(() => {});
    }
    return until(() => /Edit job info/.test(document.body.innerText) && /Change order/.test(document.body.innerText) ? true : null, null, 10000);
  };
  if (ROLE === 'pm' || ROLE === 'apm') {
    const who = ROLE === 'pm' ? 'Demo PM' : 'Demo APM';
    await step('Home (phone): my job is on "My jobs"; the other PM\'s job is not', async () => {
      await until(() => document.querySelector('.gc-pj-home') ? true : null, null, 6000); await pause(400);   /* "My jobs — what's next" comes in a moment later: read it too */
      const t = await bodyText(); await shot('1home');
      const other = ROLE === 'pm' && /Other PM Bath/.test(t);   /* an APM works on every job (patch PMPOSTALL, owner) */
      return { ok: /Demo Kitchen Remodel/.test(t) && !other, perm: other, why: t.replace(/\s+/g, ' ').slice(0, 300) };
    });
    await step('Tap the job → the job page: Call / Navigate and the job buttons (Update, Photos, Message, Change order, Documents …)', async () => {
      const okJ = await openJob(); await pause(500);
      const b = (await visBtns()).join(' | ');
      await shot('2job');
      const want = ['Update', 'Photos', 'Message', 'Change order', 'Documents', 'Schedule'];
      return { ok: !!okJ && want.every(w => b.indexOf(w) >= 0), why: b.slice(0, 500) };
    });
    await step('📸 Photos → 📷 Take photos → the camera → a picture of the cabinets out → saved to the job', async () => {
      const w0 = H.writes.length;
      await tap(/^📸\s*Photos$/); await pause(900);
      await tap(/^📷\s*Take photos$/); await pause(1500);
      const scr = await ev(() => { const S = window._gcPhotos && window._gcPhotos.state; return S ? S.screen : null; });
      let extra = '';
      if (scr !== 'camera') { extra = '"📷 Take photos" opened the job\'s photo gallery (screen ' + scr + '), not the camera — the camera button is one more tap'; await page.locator('.gcu-fab:visible').first().tap({ timeout: 4000 }).catch(() => {}); await pause(1200); }
      if (await page.locator('button:visible', { hasText: /^No thanks$/ }).count()) { await tap(/^No thanks$/); await pause(600); }   /* first photo: "Save where photos are taken?" */
      await shot('3camera');
      const fc = page.waitForEvent('filechooser', { timeout: 6000 }).catch(() => null);
      await page.locator('label:visible', { hasText: /Phone camera/ }).first().tap({ timeout: 4000 }).catch(() => {});
      const ch = await fc;
      if (ch) await ch.setFiles({ name: 'cabinets-out.png', mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.from(' cab')]) });
      await pause(1000);
      if (await page.getByText('Customer can see this photo?').count()) { await page.getByText('Yes — on the customer portal').first().tap({ timeout: 3000 }).catch(() => {}); await page.locator('button:visible', { hasText: /^Upload$/ }).first().tap({ timeout: 3000 }).catch(() => {}); }
      let stored = false; for (let i = 0; i < 40 && !stored; i++) { stored = await ev(() => { try { return window._gcPhotos.records().some(r => String(r.jobId) === 'P1'); } catch (e) { return false; } }); if (!stored) await sleep(300); }
      await shot('3photo');
      return { ok: scr === 'camera' && !!ch && stored, why: JSON.stringify({ screen: scr, chooser: !!ch, stored, storageWrites: H.writes.slice(w0).filter(w => w.table === 'storage').length }) + (extra ? ' — ' + extra : '') };
    });
    await step('💬 Message → a note to the customer → sent / logged on the job (nothing goes without the tap)', async () => {
      await openJob(); await pause(400);
      const f0 = C.fn.length;
      await tap(/^💬\s*Message$/); await pause(900);
      const sh = await topSheet();
      const ta = page.locator('textarea:visible').last();
      const has = await ta.count();
      if (has) await ta.fill('Hi Pat, the cabinets are out today — drywall starts Thursday.');
      const sent0 = C.fn.slice(f0).map(x => x.name);
      if (has) await tap(/^(📤\s*|💬\s*)?(Send|Text|Post)\b/i).catch(() => {});
      await pause(1200);
      const calls = C.fn.slice(f0).map(x => x.name + ':' + (x.body && (x.body.action || x.body.op) || ''));
      return { ok: !!has && calls.length > sent0.length, why: JSON.stringify({ sheet: sh && sh.text.slice(0, 200), calls }) };
    });
    await step('📒 Today\'s daily log → what we did → Save → in the Site Book\'s log', async () => {
      await openJob(); await pause(400);
      await tap(/Today.s daily log/); await pause(800);
      const box = page.locator('#gc-fs-sh [data-fs-l="work"]');
      const has = await box.count();
      if (has) { await box.fill('Cabinets out, kitchen ready for drywall'); await page.locator('#gc-fs-sh [data-fs-lsave]').tap(); }
      const lg = await until(() => { try { const d = new Date(), t = d.toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); const l = window._gcRP.site().logGet('P1', t); return l && /Cabinets out/.test(l.work || '') ? l.work : null; } catch (e) { return null; } }, null, 8000);
      await shot('4dailylog');
      return { ok: !!has && !!lg, why: JSON.stringify({ has, lg, sheet: has ? '' : (await topSheet()) }) };
    });
    await step('Change Demo Drywall\'s start by two days (📅 Schedule) → saved, and it shows up for approval / the sub', async () => {
      await openJob(); await pause(400);
      const a0 = AQ().length, s0 = JSON.stringify((cget('schedule') || []).find(x => x.id === 'SC1'));
      await tap(/^📅\s*Schedule$/); await pause(1200);
      const sh = await topSheet();
      const row = page.locator('button:visible, [role=button]:visible, div[data-sid]:visible, li:visible').filter({ hasText: /Hang drywall/ }).last();
      const hasRow = await row.count();
      if (hasRow) { await row.tap({ timeout: 4000 }).catch(() => {}); await pause(900); }
      const sh2 = await topSheet();
      const date = page.locator('input[type=date]:visible').first();
      const hasDate = await date.count();
      if (hasDate) { await date.fill(ymd(4)); await pause(200); await tap(/^(💾\s*|✓\s*)?(Save|Update|Change)\b/i).catch(() => {}); }
      await pause(1500);
      const s1 = (cget('schedule') || []).find(x => x.id === 'SC1') || {};
      const local = await ev(() => { const x = ((window._crm || {}).schedule || []).find(y => y.id === 'SC1') || {}; return { date: x.date, pending: x.pendingDate || x.proposed || x.pending || null }; });
      const aq = AQ().slice(a0).map(x => x.kind + ':' + x.step);
      const cards = await ev(() => document.querySelector('#gc-fh-tabs [data-t="appr"]') ? document.querySelector('#gc-fh-tabs [data-t="appr"]').innerText.replace(/\s+/g, ' ') : '');
      await shot('5subdate');
      return { ok: !!hasDate && (local.date === ymd(4) || !!local.pending || aq.length > 0), why: JSON.stringify({ sheet: sh && sh.text.slice(0, 160), row: hasRow, sheet2: sh2 && sh2.text.slice(0, 200), hasDate, cloud: { date: s1.date, before: s0 && JSON.parse(s0).date }, local, newApprovals: aq, apprTab: cards }) };
    });
    await step('🔁 Change order → "Add a pantry cabinet" $850 → saved on the job', async () => {
      for (let i = 0; i < 3 && await page.locator('button:visible', { hasText: /^‹?\s*Back$/ }).count(); i++) { await page.locator('button:visible', { hasText: /^‹?\s*Back$/ }).first().tap({ timeout: 3000 }).catch(() => {}); await pause(600); }   /* off the schedule page, as a person would */
      await openJob(); await pause(400);
      await tap(/^🔁\s*Change order$/); await pause(1000);
      const sh = await topSheet();
      const amt = page.locator('[data-fs-co="amt"]:visible, input[inputmode=decimal]:visible').first();
      const has = await amt.count();
      if (has) { const d = page.locator('[data-fs-co="desc"]:visible, textarea:visible').first(); if (await d.count()) await d.fill('Add a pantry cabinet'); const t = page.locator('[data-fs-co="title"]:visible').first(); if (await t.count()) await t.fill('Pantry cabinet'); await amt.fill('850'); await tap(/^(💾\s*|✓\s*)?(Save|Create|Send to)\b/i).catch(() => {}); }
      else if (ROLE === 'apm') {   /* an APM writes what changed; the price is the PM's */
        await page.locator('.gc-fs-sheet textarea:visible, #gc-fs-sh textarea:visible, #gc-fs-sh input[type=text]:visible, textarea:visible').first().fill('Add a pantry cabinet').catch(() => {});
        await page.locator('button:visible, label:visible').filter({ hasText: /^Owner request$/ }).first().tap({ timeout: 2000 }).catch(() => {});
        await tap(/Send to the PM$/).catch(() => {}); }
      const co = await until(() => { const l = [].concat((window._crm || {}).changeOrders || [], (window._crm || {}).change_orders || []); const p = ((window._crm || {}).projects || []).find(x => x.id === 'P1') || {}; const all = l.concat(p.changeOrders || []); const c = all.find(x => /pantry/i.test(JSON.stringify(x))); return c ? { amt: c.amount || c.amt || c.total, status: c.status } : null; }, null, 8000);
      await shot('6co');
      return { ok: (ROLE === 'apm' ? !has : !!has) && !!co, why: JSON.stringify({ sheet: sh && sh.text.slice(0, 300), co }) };
    });
    await step(ROLE === 'apm' ? '✅ Approvals: my job\'s customer e-mail is mine first (APM → PM, owner 12/16); the other PM\'s never shown' : '✅ Approvals: the customer e-mail waits on the job\'s APM first and the PM may act on it; the other PM\'s is not shown', async () => {
      await closeSheets();
      await ev(() => { try { window._gcApprovalsRefresh(); } catch (e) {} });
      await page.locator('#gc-fh-tabs [data-t="appr"]').tap({ timeout: 5000 }).catch(() => {});
      await pause(1500);
      if (ROLE === 'apm') {   /* an APM takes the PM's step only when an admin turned "APMs may approve" on (off here): none of the PM cards are his */
        await until(() => window._gcCustApprovals && window._gcCustApprovals().loadedAt ? true : null, null, 15000); await pause(800);
        const c = await ev(() => window._gcCustApprovals().mine.map(x => x.id)), t = await bodyText(); await shot('7approvals');
        return { ok: c.join() === 'AQ1' && !/Other PM Bath/.test(t), perm: true, why: JSON.stringify({ mine: c }) };
      }
      const r = await until(() => { const c = window._gcCustApprovals && window._gcCustApprovals(), x = c && c.loadedAt && c.all.find(y => y.id === 'AQ1'); return x ? { holder: (x.holder || {}).role, may: (x.chain || []).some(p => p.role === 'pm' && p.name === 'Demo PM') || x.pm === 'Demo PM' } : null; }, null, 20000);
      await shot('7approvals'); const t = await bodyText();
      return { ok: !!r && r.holder === 'apm' && r.may && !/Other PM Bath/.test(t), perm: /Other PM Bath/.test(t), why: JSON.stringify(r) };
    });
    await step('Permission (server): approving the other PM\'s card is refused', async () => {
      const o = await PC.approvalAction({ op: 'approve', id: 'AQ2' }, whoOf(EMAIL));
      const it = AQ().find(x => x.id === 'AQ2');
      return { ok: o.status === 403 && it.status === 'waiting', perm: true, why: JSON.stringify({ status: o.status, err: o.out && o.out.error, st: it.status }) };
    });
  }

  /* ─────────────── ESTIMATOR (desktop) ─────────────── */
  if (ROLE === 'estimator') {
    await step('Leads: the priority-10 bid assigned to me is on my list', async () => {
      await view('leads');
      const r = await until(() => { const tr = document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="L10"]'); return tr ? tr.innerText.replace(/\s+/g, ' ') : null; }, null, 30000);
      return { ok: !!r && /Demo Estimator/.test(r), why: r };
    });
    await step('Open the lead → its plan file is there (📐 plans / measure)', async () => {
      await page.locator('#gc-leads-hub tr.gcl-lr[data-gcl-id="L10"] td').nth(1).click({ timeout: 5000 }).catch(() => {}); await pause(1500);
      const r = await ev(() => { const t = document.body.innerText; return { plan: /Roof plan A-1\.pdf/.test(t), btns: [...document.querySelectorAll('button, a')].filter(b => b.offsetParent && /plan|measure|takeoff|📐/i.test(b.textContent) && b.textContent.length < 40).map(b => b.textContent.trim()).slice(0, 12) }; });
      await shot('1lead');
      return { ok: r.plan, why: JSON.stringify(r) };
    });
    await step('Estimates → Open the clinic estimate in the Estimate Builder', async () => {
      await ev(() => { [...document.querySelectorAll('button')].filter(b => b.offsetParent && /^[✕×✖]$/.test(b.textContent.trim())).forEach(b => b.click()); });
      await page.keyboard.press('Escape').catch(() => {});
      await view('estimates'); await pause(1200);
      await page.locator('div', { has: page.getByText('Demo Clinic TI estimate', { exact: true }) }).getByRole('button', { name: /^(✏ )?(Open|Edit)$/ }).last().click({ timeout: 6000 });
      const open = await until(() => { const sm = document.getElementById('est-summary'); return sm && sm.offsetParent && typeof lines !== 'undefined' && lines.some(l => l && l.desc === 'Drywall (sample)') ? true : null; }, null, 30000);
      return { ok: !!open, why: 'builder ' + open };
    });
    await step('📉 Low-bid panel shows under the totals', async () => {
      const underMore = async rx => { if (await page.locator('button:visible').filter({ hasText: rx }).count()) return; await page.locator('button:visible').filter({ hasText: /^⋯ More$/ }).first().click({ timeout: 4000 }).catch(() => {}); await pause(500); };   /* folded under More */
      await until(() => document.querySelector('#gc-lb-panel .p-thin, #gc-lb-panel .pill') ? true : null, null, 10000);   /* the panel comes a moment after the builder opens */
      await underMore(/Low-bid check/); await page.locator('button:visible').filter({ hasText: /Low-bid check/ }).last().click({ timeout: 3000 }).catch(() => {});
      const r = await until(() => { const el = document.getElementById('gc-lb-panel'); return el && el.offsetParent ? el.innerText.replace(/\s+/g, ' ').slice(0, 160) : null; }, null, 12000);
      return { ok: !!r, why: r };
    });
    await step('Scope & Plans → 📐 Plans → scope text (says what to do when the plans are not read yet)', async () => {
      await ev(() => { const b = [...document.querySelectorAll('button, [role=tab]')].find(b => b.offsetParent && b.textContent.trim() === 'Scope & Plans'); if (b) b.click(); }); await pause(800);
      const tb = Date.now();
      const has = await until(() => { const b = document.querySelector('[data-ef6t="plans"]'); return b && b.offsetParent ? true : null; }, null, 55000);
      const barMs = Date.now() - tb, typing = await ev(() => !!window.__GC_IS_TYPING__);
      if (has) await page.locator('[data-ef6t="plans"]').click();
      const msg = await until(() => { const m = /No bid job with plans[^\n]*|The plans have not been read[^\n]*|📐 \d+ trade scope[^\n]*/.exec(document.body.innerText); return m ? m[0].slice(0, 200) : null; }, null, 6000);
      await shot('2scope');
      const late = barMs > 3000;
      return { ok: !!has && !!msg, slowOk: !late, why: JSON.stringify({ msg, barAppearedAfterMs: barMs, typingFlagNow: typing }) + (late ? ' — the 📐 bar only appears once the page thinks you stopped typing (up to 45 s after the last key — page watchers pause while typing)' : '') };
    });
    await step('(server) the auto-estimate reader: material prices only from our books, labor = 🔎 Sub needed (the AI\'s own numbers dropped)', async () => {
      const AI = require(path.join(BUILD, 'netlify/functions/_lib/ai.js')); const keep = AI.ask; let prompt = '';
      AI.ask = async o => { prompt = o.content[0].text; const idx = (/(\d+)\. 1\/2" drywall sheet/.exec(prompt) || [])[1];
        return { ok: true, out: { jobName: 'Demo Clinic TI', lines: [{ desc: '1/2" drywall sheets', book: idx ? +idx : null, qty: 180, unit: 'sheet', cat: 'Drywall', type: 'material', cost: 99 },
          { desc: 'Hang and finish drywall', qty: 6000, unit: 'sf', cat: 'Drywall', type: 'labor', cost: 1.1 }, { desc: 'Corner bead', qty: 40, unit: 'lf', cat: 'Drywall', type: 'material', cost: 3.25 }] } }; };
      let r; try { const PS = require(path.join(BUILD, 'netlify/functions/planscope.js'))._t;
        const book = cget('rates').map(r => Object.assign({ from: 'rate book' }, r));   /* the Rate Book as the builder sends it (a labor rate in it too) */
        r = await PS.autoEst({ ok: true, email: EMAIL, name: ME.name, role: 'staff', estimator: true }, { input: '6,000 SF of drywall partitions, 1/2" board, corner bead at all outside corners.', jobName: 'Demo Clinic TI', book });
        r.laborInPrompt = /Drywall labor/.test(prompt); } finally { AI.ask = keep; }
      const L = (r.lines || []).map(l => ({ d: l.desc, c: l.cost, sub: !!l.subNeeded, need: !!l.priceNeeded }));
      const sheet = L.find(l => /drywall sheets/.test(l.d)), lab = L.find(l => /Hang and finish/.test(l.d)), bead = L.find(l => /Corner bead/.test(l.d));
      return { ok: !!sheet && sheet.c === 14.5 && !!lab && lab.sub && !lab.c && !!bead && bead.need && !bead.c && !r.laborInPrompt, why: JSON.stringify({ L, laborRateOfferedToReader: r.laborInPrompt }) };
    });
    await step('📢 Put on bid portal from the builder → posted (one post)', async () => {
      const n0 = BH.length;
      const underMore = async rx => { if (await page.locator('button:visible').filter({ hasText: rx }).count()) return; await page.locator('button:visible').filter({ hasText: /^⋯ More$/ }).first().click({ timeout: 4000 }).catch(() => {}); await pause(500); };   /* folded under More */
      await until(() => document.querySelector('#gcbp-est>[data-bidpost]') ? true : null, null, 10000);
      await underMore(/Put on bid portal/); await page.locator('button:visible').filter({ hasText: /Put on bid portal/ }).last().click({ timeout: 6000 });
      const m = await until(() => document.querySelector('#gcbp-modal [data-bp="post"]') ? document.querySelector('#gcbp-modal').innerText.replace(/\s+/g, ' ').slice(0, 200) : null, null, 15000);
      await ev(() => { const t = document.querySelector('#gcbp-modal [data-bp="trade"]'); if (t && !t.checked) t.click(); const b = document.querySelector('#gcbp-modal [data-bp="post"]'); if (b) b.click(); });
      for (let i = 0; i < 30 && BH.length === n0; i++) await sleep(300);
      const err = await ev(() => (document.querySelector('#gcbp-modal [data-bp-err]') || {}).textContent || '');
      await shot('3post');
      return { ok: !!m && BH.length > n0, why: JSON.stringify({ sheet: m, posted: BH.length - n0, err }) };
    });
  }

  /* ─────────────── SUPERINTENDENT (390 phone) ─────────────── */
  if (ROLE === 'super') {
    const priceRx = /17,?345|6,?420|\$\s?[1-9][\d,]*(\.\d\d)?/;
    /* a price the super can SEE: the text node is laid out and is the top thing at its spot once scrolled to (the desk page under the
       phone app is not counted) */
    const seenPrice = () => ev(src => { const rx = new RegExp(src), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { const el = n.parentElement; if (!el || !rx.test(n.nodeValue) || !el.getClientRects().length) continue;
        el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
        const top = document.elementFromPoint(r.left + Math.min(6, r.width / 2), r.top + r.height / 2);
        if (top && (el.contains(top) || top.contains(el))) return '…' + (el.closest('div') || el).innerText.replace(/\s+/g, ' ').slice(0, 160) + '…'; }
      return ''; }, priceRx.source);
    const leakAt = () => seenPrice();
    const home = async () => { await closeSheets(); await ev(() => { const d = document.getElementById('_gcJobDash'); if (d) d.remove(); }); await page.locator('#gc-fh-tabs [data-t="home"], button:visible:has-text("Home")').first().tap({ timeout: 4000 }).catch(() => {}); await pause(1000); };
    await step('Home (phone): today\'s work — the crew day on the kitchen job', async () => {
      const t = await bodyText(); await shot('1home');
      return { ok: /Today: Demo crew — cabinets out|Demo crew — cabinets out/.test(t), why: t.replace(/\s+/g, ' ').slice(0, 300) };
    });
    await step('No prices on Home (contract, sub price, money)', async () => { const l = await leakAt(); await ev(() => scrollTo(0, 0)); return { ok: !l, perm: true, why: l }; });
    await step('📒 Daily log (top tile) → what we did → Save → in the Site Book\'s log', async () => {
      await home(); await tap(/^\S*\s*Daily log$/); await pause(1200);
      if (await page.locator('button:visible', { hasText: /^Start the daily log$/ }).count()) { await tap(/^Start the daily log$/); await pause(1200); }
      if (await page.locator('button:visible', { hasText: /Fill in today$/ }).count()) { await tap(/Fill in today$/); await pause(1200); }   /* the tile opens My day */
      const sh = await ev(() => [...document.querySelectorAll('textarea, input:not([type=date]):not([type=hidden]), button')].filter(x => x.offsetParent).map(x => (x.tagName === 'BUTTON' ? 'B:' + x.textContent.trim() : x.tagName[0] + ':' + (x.getAttribute('placeholder') || x.name || x.id || x.getAttribute('data-sb') || '')).slice(0, 40)).slice(0, 40).join(' | '));
      const box = page.locator('#gc-fs-sh [data-fs-l="work"]:visible, textarea:visible').first(); const has = await box.count();
      if (has) { await box.fill('Cabinets out, dumpster swapped'); const sv = page.locator('#gc-fs-sh [data-fs-lsave]:visible'); if (await sv.count()) await sv.tap(); else await tap(/^(💾\s*|✓\s*)?Save/i).catch(() => {}); }
      const lg = await until(() => { try { const t = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); const l = window._gcRP.site().logGet('P1', t); return l && /dumpster/.test(JSON.stringify(l)) ? true : null; } catch (e) { return null; } }, null, 8000);
      await shot('3log');
      return { ok: !!has && !!lg, why: JSON.stringify({ has, lg, sheet: sh }) };
    });
    await step('📸 Photos (top tile) → camera → a picture → saved to the job', async () => {
      await home(); await tap(/^📸?\s*Photos$/); await pause(1500);
      if (await page.locator('button:visible', { hasText: /^No thanks$/ }).count()) { await tap(/^No thanks$/); await pause(600); }   /* first photo: "Save where photos are taken?" */
      const st = await ev(() => { const S = window._gcPhotos && window._gcPhotos.state; return S ? { screen: S.screen, job: S.jobId } : null; });
      let scr = st && st.screen;
      if (scr !== 'camera') { const b = page.locator('.gcu-fab:visible, button:visible:has-text("Take photos")').first(); if (await b.count()) { await b.tap({ timeout: 4000 }).catch(() => {}); await pause(1200); } scr = await ev(() => window._gcPhotos && window._gcPhotos.state ? window._gcPhotos.state.screen : null); }
      if (await page.locator('button:visible', { hasText: /^No thanks$/ }).count()) { await tap(/^No thanks$/); await pause(600); }
      const fc = page.waitForEvent('filechooser', { timeout: 6000 }).catch(() => null);
      await page.locator('label:visible', { hasText: /Phone camera/ }).first().tap({ timeout: 4000 }).catch(() => {});
      const ch = await fc; if (ch) await ch.setFiles({ name: 'dumpster.png', mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.from(' dmp')]) });
      await pause(1000);


      let waits = ''; if (ROLE === 'super' && await page.locator('#gcu-camjob').count() && !(await page.locator('#gcu-camjob').inputValue())) {   /* the picture was taken first, the job is picked after: the picture must not be lost */
        waits = await ev(() => (document.querySelector('.gcu-view .gcu-ov') || {}).innerText || ''); await shot('4wait'); await page.locator('#gcu-camjob').selectOption('P1'); await pause(600); }
      let asked = false;
      if (await page.getByText('Customer can see this photo?').count()) { asked = true; await shot('4share'); await page.getByText('No — GrayCo only').first().tap({ timeout: 3000 }).catch(() => {}); await page.locator('button:visible', { hasText: /^Upload$/ }).first().tap({ timeout: 3000 }).catch(() => {}); }
      let stored = false; for (let i = 0; i < 40 && !stored; i++) { stored = await ev(() => { try { return window._gcPhotos.records().some(r => String(r.jobId) === 'P1'); } catch (e) { return false; } }); if (!stored) await sleep(300); }
      await shot('4photo');
      return { ok: !!ch && stored, why: JSON.stringify({ first: st, screen: scr, chooser: !!ch, askedCustomerCanSee: asked, stored }) + (st && st.screen !== 'camera' ? ' — the Photos tile opens the gallery; the camera is one more tap' : '') };
    });
    await step('📍 Today tab → today\'s job screen: the work, and no prices (contract / sub price / money)', async () => {
      await closeSheets(); await ev(() => { try { window._gcPhotos.close(); } catch (e) {} const d = document.getElementById('_gcJobDash'); if (d) d.remove(); }); await page.locator('#gc-fh-tabs [data-t]:visible, nav button:visible').filter({ hasText: /Today/ }).first().tap({ timeout: 5000 }).catch(() => {}); await pause(1500);
      const t = await bodyText(); await shot('5today'); const l = await leakAt();
      return { ok: /cabinets out|Hang drywall/.test(t) && !l, perm: !!l, why: l || t.replace(/\s+/g, ' ').slice(0, 200) };
    });
  }

  await step('no alert / confirm / prompt all day', async () => ({ ok: !C.dialogs.length, why: JSON.stringify(C.dialogs) }));
  await C.b.close().catch(() => {});
  finish();
}

/* ═════════════════════ SUB (390 phone) — the bid site: the REAL subportal function on the in-memory store ═════════════════════ */
if (ROLE === 'sub') {
  const W = await import('./qaa_world.mjs');
  const { DB, ACC, TOK, STORE, putRow, rowData, rowsOf } = W;
  W.install();
  Object.assign(process.env, { BIDS_URL: 'https://bids.test', PORTAL_MAIL_OFF: '1' });
  ['RESEND_API_KEY', 'TWILIO_ACCOUNT_SID', 'OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS'].forEach(k => delete process.env[k]);
  const f0 = globalThis.fetch; globalThis.fetch = async (url, init) => { const u = String(url); if (/api\.resend\.com|api\.twilio\.com/.test(u)) return res0(200, { id: 'x' }); return f0(url, init); };
  function res0(status, body){ return { ok: status < 400, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) }; }
  const F = W.fns(BUILD);
  const call = async (email, body) => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = email; const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + t, 'x-nf-client-connection-ip': '10.7.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
  const hago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  /* the world (made up): GrayCo staff, two approved subs, one job with a real one-sheet plan PDF and OUR takeoff on it (staff only) */
  const OWN = 'owner-rd@example.test';
  W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
  W.H.resetCloud(); ['schedule', 'leads', 'subs', 'vendors', 'projects'].forEach(k => W.H.cset(k, []));
  DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
  putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
  const SA = { id: 'u_sa', email: 'alex-rd@demo-drywall.test', pw: 'Alpha-Pass-1', company: 'Alpha Demo Drywall' }, SB = { id: 'u_sb', email: 'bea-rd@demo-walls.test', pw: 'Beta-Pass-1', company: 'Beta Demo Walls' };
  for (const x of [SA, SB]) { putRow('users', x.id, { id: x.id, role: 'sub', approved: true, email: x.email, name: x.company + ' Person', company: x.company, trades: ['Drywall'], authUserId: 'auth-' + x.id, finishedAt: hago(200) }, { user_id: x.id, email: x.email }); putRow('subdocs', x.id, { items: [] }, { user_id: x.id }); ACC[x.email] = { pw: x.pw, id: 'auth-' + x.id }; }
  const PL = require(path.join(BUILD, 'vendor/pdf-lib-1.17.1.min.js'));
  const d = await PL.PDFDocument.create(); const pg0 = d.addPage([2592, 1728]); const ft = await d.embedFont(PL.StandardFonts.Helvetica);
  pg0.drawText('A-101 FLOOR PLAN', { x: 80, y: 1600, size: 48, font: ft }); pg0.drawText('SCALE: 1/4" = 1\'-0"', { x: 80, y: 80, size: 28, font: ft }); pg0.drawRectangle({ x: 400, y: 400, width: 720, height: 360, borderWidth: 4, borderColor: PL.rgb(0, 0, 0) });
  const PLAN = Buffer.from(await d.save()); STORE.set('subportal-files/staff/rd/a101.pdf', PLAN);
  const J = 'j_rd_clinic';
  putRow('jobs', J, { id: J, title: 'Demo Clinic TI', address: '5 Demo Way, Memphis TN', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(6), bidDueTime: '14:00', grayCoRole: 'sub',
    tradesSought: 'Drywall', pmId: 'st_own', estimatorId: 'st_own', postedAt: hago(30), postedBy: OWN, createdAt: hago(30), scope: 'Drywall: hang, tape and finish all new partitions per A-101.',
    plans: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', size: PLAN.length, category: 'Plans' }],
    takeoff: { lines: [{ desc: 'GC-TAKEOFF-SECRET drywall 6000 sf', unitPrice: 4.44 }] }, internalMaterials: [{ desc: 'GC-TAKEOFF-SECRET board', unitPrice: 14.5 }] }, { job_id: J });
  putRow('plans', J, { items: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', fileRef: 'staff/rd/a101.pdf', category: 'Plans' }] }, { job_id: J });
  putRow('bids', 'b_beta', { id: 'b_beta', jobId: J, userId: SB.id, userEmail: SB.email, userName: 'Beta Person', userCompany: SB.company, trade: 'Drywall', amount: 29999, scope: 'BETA-SECRET scope', status: 'submitted', submittedAt: hago(5) }, { job_id: J, user_id: SB.id, email: SB.email });

  const PW = require('playwright');
  const B = await PW.chromium.launch();
  const ctx = await W.bidsCtx(B, BUILD, F, 'phone');
  await ctx.route(u => { const x = new URL(u); return x.host === W.SBH && x.pathname === '/auth/v1/user'; }, async r => { const t = String(r.request().headers().authorization || '').replace(/^Bearer\s+/i, ''), e = TOK[t]; if (!e) return r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"bad token"}' }); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: ACC[e].id, email: e }) }); });
  await ctx.route(u => { const x = new URL(u); return x.host === 'bids.test' && /^\/planbuilder\/(vendor|js)\//.test(x.pathname); }, r => { const f = path.join(BUILD, decodeURIComponent(new URL(r.request().url()).pathname).slice(1)); return fs.existsSync(f) ? r.fulfill({ path: f, contentType: /\.m?js$/.test(f) ? 'text/javascript' : undefined }) : r.fulfill({ status: 404, body: '' }); });
  const P = await ctx.newPage(); watch(P, 'sub'); CUR = P; const dialogs = []; P.on('dialog', x => { dialogs.push(x.message()); x.dismiss().catch(() => {}); });
  const shot = async n => { if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'roleday_sub_' + n + '.png') }).catch(() => {}); };
  const body = () => P.evaluate(() => document.body.innerText);
  const openBidJob = async () => { await P.waitForSelector('h3:has-text("Demo Clinic TI")', { timeout: 30000 }); await P.click('h3:has-text("Demo Clinic TI")'); await P.waitForSelector('text=Plans & Documents', { timeout: 20000 }); await pause(1000); };
  const LEAK = /GC-TAKEOFF-SECRET|BETA-SECRET|29,?999|Beta Demo Walls|4\.44|14\.50?\b/;
  await P.goto('https://bids.test/');
  await step('sign in as a sub (phone) → the open bid jobs', async () => { await W.bidsLogin(P, SA.email, SA.pw); return { ok: !!(await P.waitForSelector('h3:has-text("Demo Clinic TI")', { timeout: 30000 }).catch(() => null)), slowOk: true }; });
  await step('Tap the job → plans, scope, the bid form; nothing of another sub, no GrayCo takeoff / prices', async () => {
    await openBidJob(); const t = await body(); await shot('1job'); const m = LEAK.exec(t);
    return { ok: /A-101 Floor Plan\.pdf/.test(t) && /hang, tape and finish/i.test(t) && !m, perm: !!m, why: m ? 'shows "' + m[0] + '"' : t.replace(/\s+/g, ' ').slice(0, 200) };
  });
  await step('📄 Open the plan → it opens; the open is logged for GrayCo', async () => {
    const pop0 = ctx.__popups ? ctx.__popups.length : 0;
    await P.click('[data-plan-open="0"]');
    const opened = await (async () => { for (let i = 0; i < 40; i++) { if ((ctx.__popups && ctx.__popups.length > pop0) || await P.$('iframe[src^="blob:"], canvas, [data-pv], [role=dialog]')) return true; await sleep(300); } return false; })();
    let logged = false; for (let i = 0; i < 30 && !logged; i++) { logged = rowsOf('activity').some(r => r.data.userId === SA.id && /download|view|open/.test(r.data.kind)); if (!logged) await sleep(300); }
    await shot('2plan');
    return { ok: opened && logged, why: JSON.stringify({ opened, logged }) };
  });
  await step('📐 Measure → the takeoff viewer with its tools, fits the phone', async () => {
    await P.keyboard.press('Escape').catch(() => {}); await P.goto('https://bids.test/'); await openBidJob();
    const mb = await P.waitForSelector('[data-plan-measure="0"]', { timeout: 10000 }).catch(() => null); if (!mb) return { ok: false, why: 'no 📐 Measure button' };
    await mb.click();
    const tools = await P.waitForSelector('[data-pm-tool="line"], [data-pm-tool="scale"]', { timeout: 30000 }).catch(() => null);
    const w = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth }));
    await shot('3measure');
    return { ok: !!tools && w.sw <= w.w + 1, why: JSON.stringify(w), slowOk: true };
  });
  await step('Submit a bid: $41,200 + scope + PDF → on the server, the page says submitted', async () => {
    await P.goto('https://bids.test/'); await openBidJob();
    const BC = P.locator('[data-bid-form="1"]'); await BC.scrollIntoViewIfNeeded();
    await BC.locator('[data-bid-amount]').fill('41,200'); await BC.locator('[data-bid-scope]').fill('All drywall per A-101, level 4');
    await BC.locator('input[type=file]').first().setInputFiles({ name: 'alpha-bid.pdf', mimeType: 'application/pdf', buffer: W.PDF('bid') }); await pause(300);
    await BC.locator('[data-bid-submit]').click();
    const mine = () => rowsOf('bids').map(r => r.data).find(b => b.userId === SA.id && b.jobId === J);
    let ok = false; for (let i = 0; i < 40 && !ok; i++) { ok = !!(mine() && mine().amount === 41200); if (!ok) await sleep(300); }
    let shown = ''; for (let i = 0; i < 30 && !/41,200 submitted/.test(shown); i++) { shown = await P.evaluate(() => (document.querySelector('[data-bid-submitted]') || {}).innerText || ''); if (!/41,200/.test(shown)) await sleep(300); }
    await shot('4bid');
    return { ok: ok && /41,200 submitted/.test(shown), why: JSON.stringify({ saved: mine() && mine().amount, shown }) };
  });
  await step('Permission (server): the sub\'s load has only his own bid, no GrayCo takeoff, no prices of others', async () => {
    const a = (await call(SA.email, { action: 'load', keys: ['bids', 'jobs'] })).b.data || {};
    const txt = JSON.stringify(a), m = LEAK.exec(txt);
    return { ok: !m && (a.bids || []).every(b => b.userId === SA.id), perm: true, why: m ? 'load has "' + m[0] + '"' : '' };
  });
  await step('Permission: the other sub signs in → never sees Alpha\'s bid', async () => {
    const b = (await call(SB.email, { action: 'load', keys: ['bids'] })).b.data || {};
    const leak = (b.bids || []).some(x => x.userId === SA.id) || /41,?200|Alpha Demo Drywall/.test(JSON.stringify(b));
    return { ok: !leak, perm: true, why: JSON.stringify((b.bids || []).map(x => x.userId)) };
  });
  await step('no alert / confirm / prompt all day', async () => ({ ok: !dialogs.length, why: JSON.stringify(dialogs) }));
  await B.close().catch(() => {});
  finish();
}

/* ═════════════════════ CUSTOMER (390 phone) — the portal: the REAL portal functions behind a local server ═════════════════════ */
if (ROLE === 'customer') {
  const W = await import('./custportal_world.mjs');
  W.seedSample();
  const srv = await W.startServer(); const B = await W.launch();
  const ctx = await W.context(B, 'phone'); const P = await ctx.newPage(); watch(P, 'customer'); CUR = P;
  const dialogs = []; P.on('dialog', x => { dialogs.push(x.message()); x.dismiss().catch(() => {}); });
  const NET = []; P.on('response', async r => { try { if (/\/\.netlify\/functions\//.test(r.url())) NET.push(await r.text()); } catch (e) {} });
  const shot = async n => { if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'roleday_customer_' + n + '.png') }).catch(() => {}); };
  const S = W.S, LEAK = new RegExp([String(S.subPrice), S.subPrice.toLocaleString('en-US'), S.sub, 'INTERNAL NOTE', 'margin 31', 'Job costing', 'Subcontract agreement', '31,000', 'slow on paperwork', 'Other Person'].map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'));
  await step('the portal link (phone) → their job: where it is, the next step, the PM', async () => {
    await P.goto(srv.ORIGIN + '/#t=' + S.link); const ok = await P.waitForSelector('#track', { timeout: 20000 }).catch(() => null); await pause(2500);
    const t = await P.evaluate(() => document.body.innerText); await shot('1home');
    return { ok: !!ok && /Roof|Kitchen/.test(t) && new RegExp(S.pm.name).test(t), slowOk: true, why: t.replace(/\s+/g, ' ').slice(0, 200) };
  });
  await step('Documents tab: their papers; no sub agreement / job costing', async () => {
    await P.click('#tabs button[data-tab="docs"]').catch(() => {}); await pause(1200);
    const t = await P.evaluate(() => document.body.innerText); await shot('2docs'); const m = LEAK.exec(t);
    return { ok: /Signed contract|Estimate #1042/.test(t) && !m, perm: !!m, why: m ? 'shows "' + m[0] + '"' : t.replace(/\s+/g, ' ').slice(0, 200) };
  });
  await step('Permission: nothing on the screen or in what the server sent has a sub price, the sub, margins or internal notes', async () => {
    for (const tab of ['photos', 'pay', 'home']) { await P.click('#tabs button[data-tab="' + tab + '"]').catch(() => {}); await pause(700); }
    const t = await P.evaluate(() => document.body.innerText), all = t + '\n' + NET.join('\n'); const m = LEAK.exec(all);
    return { ok: !m, perm: true, why: m ? '"' + m[0] + '" in ' + (LEAK.test(t) ? 'the page' : 'a server answer') : '' };
  });
  await step('no alert / confirm / prompt all day', async () => ({ ok: !dialogs.length, why: JSON.stringify(dialogs) }));
  await B.close().catch(() => {}); await srv.close().catch(() => {});
  finish();
}
