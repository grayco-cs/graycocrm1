// test_APPRTRUST.mjs <build-dir> [shot-dir] — patch APPRTRUST part 2 in the real page (offline harness_N, made-up data). The approvals
// function is the REAL portal.js approvalAction (in this node process, on the same made-up cloud the page uses) — routing, clicks and
// 🤝 Trust are the server's, not a stand-in.
//   A. PM A (desktop): ✅ Approvals shows the card of HIS job with "For: PM", never PM B's; his own click (a paper from the library) makes
//      no card — it is not waiting anywhere; then the same on a phone (screenshot)
//   B. PM B (desktop, a second computer): sees only his job's card
//   C. the office (a third computer): the card of a job with no one on it waits on the office (step office)
//   D. an admin: the PM cards only in the collapsed "👀 PM approvals (N)"; ⚙ Admin → ⚡ Automations → 🤝 Trust: rows with the stats line,
//      a customer kind locked (testing mode), switching "COI reminder" to Automatic saves who + when; the next COI reminder runs with no card;
//      phone layout of the panel (screenshot)
//   No dialogs, no page errors. One computer open at a time (memory).
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HN = process.env.GC_HARNESS_N || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const H = await import(HN);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = [];
const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const shot = async (X, n) => { if (SHOTS) await X.page().screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: false }).catch(() => {}); };
const DOM = '@grayco-cs.com';
const old = new Date(Date.now() - 40 * 864e5).toISOString();

ACCOUNTS['pma' + DOM] = { id: 'u-pma', name: 'Demo PM', role: 'staff' };
ACCOUNTS['pmb' + DOM] = { id: 'u-pmb', name: 'Other Pm', role: 'staff' };
ACCOUNTS['officedemo' + DOM] = { id: 'u-office', name: 'Office Demo', role: 'staff' };
const ADMIN_EMAIL = Object.keys(ACCOUNTS).find(e => /admin|owner/.test(String(ACCOUNTS[e].role)) || ACCOUNTS[e].id === 'u1') || Object.keys(ACCOUNTS)[0];
resetCloud();
const USERS = [
  { id: 'u1', name: ACCOUNTS[ADMIN_EMAIL].name || 'Demo Owner', email: ADMIN_EMAIL, role: 'Admin', payType: 'owner', active: true },
  { id: 'u5', name: 'Demo PM', email: 'pma' + DOM, role: 'Project Manager', active: true },
  { id: 'u6', name: 'Other Pm', email: 'pmb' + DOM, role: 'Project Manager', active: true },
  { id: 'u7', name: 'Office Demo', email: 'officedemo' + DOM, role: 'Office Admin', active: true }];
cset('users', USERS);
const P = (id, o) => Object.assign({ id, status: 'Active', type: 'Residential Reno', created: old.slice(0, 10), createdAt: old, updatedAt: old, savedAt: old }, o);
cset('projects', [P('PT1', { name: 'Demo Alpha Kitchen', client: 'Pat Alpha', clientEmail: 'pat@alpha-customer.test', address: '1 Demo Way', pm: 'Demo PM', autoPO: 'T101' }),
  P('PT2', { name: 'Demo Beta Bath', client: 'Lee Beta', clientEmail: 'lee@beta-customer.test', address: '2 Demo Way', pm: 'Other Pm', autoPO: 'T102' }),
  P('PT3', { name: 'Demo Gamma Porch', client: 'Kim Gamma', clientEmail: 'kim@gamma-customer.test', address: '3 Demo Way', pm: '', autoPO: 'T103' })]);
['schedule', 'invs', 'invoices', 'expenses', 'estimates', 'leads', 'subs'].forEach(k => cset(k, []));
cset('gc_tombstones', {}); cset('gc_approval_queue', []); cset('gc_automation_pause', { on: false });

/* ── the real portal function on the same made-up cloud ── */
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-key-test', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1', CRM_URL: 'https://crm.test' });
delete process.env.PORTAL_MAIL_OFF; delete process.env.OWNER_EMAILS;
const SENT = [];
const res = (status, body) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
globalThis.fetch = async (url, o) => {
  o = o || {}; url = String(url); const m = (o.method || 'GET').toUpperCase();
  if (/api\.resend\.com/.test(url)) { SENT.push(JSON.parse(o.body)); return res(200, { id: 'em_' + SENT.length }); }
  if (/twilio/.test(url)) { SENT.push({ sms: true }); return res(201, {}); }
  const u = new URL(url); if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { let v = x.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } cset(x.key, v); }); return res(201, []); }
    const k = decodeURIComponent(u.searchParams.get('key') || '');
    const keys = k.startsWith('in.') ? k.slice(3).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [k.replace(/^eq\./, '')];
    return res(200, keys.map(x => ({ key: x, v: cget(x) })).filter(x => x.v !== undefined && x.v !== null).map(x => ({ key: x.key, value: x.v, updated_at: new Date().toISOString() })));
  }
  return res(m === 'POST' ? 201 : 200, []);
};
await import(path.join(BUILD, 'netlify/functions/approval-escalate.js'));
const portal = require(path.join(BUILD, 'netlify/functions/portal.js')), C = portal._core;
try { require(path.join(BUILD, 'netlify/functions/_lib/pause.js')).reset(); } catch (e) {}
const B4 = await import(new URL('./lib/before4.mjs', import.meta.url)); B4.off(require, path.join(BUILD, 'netlify/functions'));
const WHO = { pma: { email: 'pma' + DOM, name: 'Demo PM', role: 'staff' }, pmb: { email: 'pmb' + DOM, name: 'Other Pm', role: 'staff' }, office: { email: 'officedemo' + DOM, name: 'Office Demo', role: 'office' }, admin: { email: ADMIN_EMAIL, name: USERS[0].name, role: 'admin' } };
const whoOf = A => WHO[String(A && A.name || '').split(':')[1]] || null;
H.onFn('portal', async ({ body, A }) => {
  const b = body || {}; if (b.action !== 'approval') return { ok: true };
  const who = whoOf(A); if (!who) return { status: 401, body: { ok: false } };
  const r = await C.approvalAction(b, who);
  return { status: r.status, body: r.out };
});
H.onFn('automations', () => ({ ok: true, row: {}, log: [], admin: true, held: {} }));
const Q = () => { const v = cget('gc_approval_queue'); return Array.isArray(v) ? v : (typeof v === 'string' ? JSON.parse(v) : []); };
const qi = id => Q().find(x => x.id === id);
const mail = (id, kind, pid, pm, extra) => Object.assign({ id, kind, pid, jobName: pid, pm, to: 'pat@alpha-customer.test', subject: 'Demo', html: '<p>Demo</p>', meta: {} }, extra || {});
await C.queueApproval(mail('t_a', 'appt_confirm', 'PT1', { name: 'Demo PM', email: 'pma' + DOM }, { title: 'Appointment notice — Demo Alpha Kitchen' }));
await C.queueApproval(mail('t_b', 'appt_confirm', 'PT2', { name: 'Other Pm', email: 'pmb' + DOM }, { title: 'Appointment notice — Demo Beta Bath', to: 'lee@beta-customer.test' }));
await C.queueApproval(mail('t_c', 'appt_confirm', 'PT3', null, { title: 'Appointment notice — Demo Gamma Porch', to: 'kim@gamma-customer.test' }));
ok('S0 the server routed them: PT1 → Demo PM, PT2 → Other Pm, PT3 (no one) → the office', qi('t_a').holder.name === 'Demo PM' && qi('t_b').holder.name === 'Other Pm' && qi('t_c').step === 'office', Q().map(x => [x.id, x.step, x.holder]));

const READY = () => !!(window._gcApprTrust && window._gcRP && window._crm && (window._crm.projects || []).length > 0 && window._gcCustApprovals);
const ready = async X => { await waitFor(X, READY, null, 60000); await sleep(1500); return await waitFor(X, READY, null, 30000); };
const apText = async X => { await X.ev(() => window._setView('approvals')); for (let i = 0; i < 30; i++) { await sleep(700); const t = await X.ev(() => { const el = document.querySelector('.apx'); return el ? el.textContent : ''; }); if (t && /Approvals/.test(t) && !/Loading/.test(t)) { await sleep(1200); return await X.ev(() => { const el = document.querySelector('.apx'); return el ? el.textContent : ''; }); } } return ''; };
const allErrs = [];

/* A. PM A */
{
  const A = await computer('desk:pma', { build: BUILD });
  ok('A0 PM A signs in', await signIn(A, 'pma' + DOM, 30000));
  await ready(A);
  await A.ev(() => { try { window._gcCustApprovalsRefresh && window._gcCustApprovalsRefresh(); } catch (e) {} });
  const t = await waitFor(A, () => { window._setView && window._setView('approvals'); const el = document.querySelector('.apx'); return el && /Demo Alpha Kitchen/.test(el.textContent) ? el.textContent : ''; }, null, 40000);
  ok('A1 PM A sees the card of his job, with the job name and "For: PM"', /Demo Alpha Kitchen/.test(t || '') && /For: PM/.test(t || ''), (t || '').slice(0, 400));
  ok('A2 … never PM B\'s card', !/Demo Beta Bath/.test(t || ''));
  ok('A3 one tap: ✅ Approve / ✏️ Edit / ✖ on his card', await A.ev(() => { const row = Array.from(document.querySelectorAll('.apx .apx-row')).find(r => /Demo Alpha Kitchen/.test(r.textContent)); return !!row && /Approve/.test(row.textContent) && /Edit/.test(row.textContent) && /(Deny|Don.t approve|✖)/.test(row.textContent); }));
  await shot(A, 'desk_pm_approvals');
  const r = await A.ev(async () => { const x = await fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'approval', op: 'queue', kind: 'document', projectId: 'PT1', ref: 'demo_doc', subject: 'Your paper', html: '<p>Demo paper</p>' }) }); return x.json(); });
  const it = Q().find(x => x.kind === 'document' && x.jobId === 'PT1');
  ok('A4 his own click (a paper from the library) makes no card: not waiting, recorded who + when', !!it && it.status !== 'waiting' && it.byClick && it.byClick.name === 'Demo PM', { r, st: it && it.status, trust: it && it.trust, byClick: it && it.byClick, fail: it && it.autoFailed, log: it && it.log, holder: it && it.holder });
  const t2 = await apText(A);
  ok('A5 … and nothing new waits on him', !/Your paper/.test(t2) || !/Waits on: you/.test((t2.split('Your paper')[1] || '').slice(0, 200)), (t2.split('Your paper')[1] || '').slice(0, 400));
  /* owner 12/16 (later): 🤝 My approvals — his own Ask / Automatic per action and "the office may approve my cards" */
  await A.ev(() => window._gcApprTrust.openMine());
  const mj = await waitFor(A, () => { const el = document.querySelector('#gc-gtr-sheet [data-gtr-aud="mine"]'); return el && el.querySelector('[data-gtr-mine]') ? el.textContent : ''; }, null, 20000);
  ok('A6a 🤝 My approvals opens with "My jobs": one row per action, Ask / Automatic, the office / admins boxes', /My jobs/.test(mj || '') && /office may approve my cards/.test(mj || '') && /Ask each time/.test(mj || ''), (mj || '').slice(0, 300));
  ok('A6b … no company settings for a PM (no limits to save, no routes)', await A.ev(() => !document.querySelector('#gc-gtr-sheet [data-gtr-limsave], #gc-gtr-sheet [data-gtr-route]')));
  await shot(A, 'desk_my_approvals');
  await A.page().click('#gc-gtr-sheet [data-gtr-let="office"]');
  const tc = await (async () => { for (let i = 0; i < 30; i++) { await sleep(300); const v = cget('gc_appr_trust'); const o = typeof v === 'string' ? JSON.parse(v) : v; if (o && o.pm && o.pm['pma' + DOM] && o.pm['pma' + DOM].office === true) return o; } return null; })();
  ok('A6c ticking "The office may approve my cards" saves HIS setting (his name, logged)', !!tc && tc.pm['pma' + DOM].by === 'Demo PM' && tc.log.some(l => l.what === 'pm lets office'), tc && tc.pm);
  await A.page().click('#gc-gtr-sheet [data-gtr-let="office"]');
  await (async () => { for (let i = 0; i < 30; i++) { await sleep(300); const v = cget('gc_appr_trust'); const o = typeof v === 'string' ? JSON.parse(v) : v; if (o && o.pm && o.pm['pma' + DOM] && o.pm['pma' + DOM].office === false) return; } })();
  ok('A6d … and unticking it takes it back', (() => { const v = cget('gc_appr_trust'); const o = typeof v === 'string' ? JSON.parse(v) : v; return o.pm['pma' + DOM].office === false; })());
  await A.ev(() => { const b = document.querySelector('#gc-gtr-sheet [data-gtr-close]'); if (b) b.click(); });
  allErrs.push(...A.errs); ok('A6 no dialogs on PM A\'s computer', A.dialogs.length === 0, A.dialogs);
  await A.close().catch(() => {});
  const Ap = await computer('phone:pma', { build: BUILD, mobile: true });
  await signIn(Ap, 'pma' + DOM, 30000); await ready(Ap);
  const tp = await waitFor(Ap, () => { window._setView && window._setView('approvals'); const el = document.querySelector('.apx'); return el && /Demo Alpha Kitchen/.test(el.textContent) ? el.textContent : ''; }, null, 40000);
  const pw = await Ap.ev(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  ok('A7 on a phone: his card is there, no sideways scroll', !!tp && pw.sw <= pw.cw + 1, pw);
  await shot(Ap, 'phone_pm_approvals');
  allErrs.push(...Ap.errs); await Ap.close().catch(() => {});
}
/* B. PM B */
{
  const B = await computer('desk:pmb', { build: BUILD });
  ok('B0 PM B signs in (a second computer)', await signIn(B, 'pmb' + DOM, 30000));
  await ready(B);
  const t = await waitFor(B, () => { window._setView && window._setView('approvals'); const el = document.querySelector('.apx'); return el && /Demo Beta Bath/.test(el.textContent) ? el.textContent : ''; }, null, 40000);
  ok('B1 PM B sees only his job\'s card', /Demo Beta Bath/.test(t || '') && !/Demo Alpha Kitchen/.test(t || ''), (t || '').slice(0, 300));
  allErrs.push(...B.errs); ok('B2 no dialogs', B.dialogs.length === 0); await B.close().catch(() => {});
}
/* C. the office */
{
  const O = await computer('desk:office', { build: BUILD });
  ok('C0 the office signs in', await signIn(O, 'officedemo' + DOM, 30000));
  await ready(O);
  const t = await waitFor(O, () => { window._setView && window._setView('approvals'); const el = document.querySelector('.apx'); return el && /Demo Gamma Porch/.test(el.textContent) ? el.textContent : ''; }, null, 40000);
  ok('C1 the job with no one on it waits on the office ("For: Office → admins")', /Demo Gamma Porch/.test(t || '') && /Office → admins/.test(t || ''), (t || '').slice(0, 300));
  const oc = await O.ev(() => { const r = Array.from(document.querySelectorAll('.apx .apx-row')).find(x => /Demo Alpha Kitchen/.test(x.textContent)); return r ? { act: /Approve/.test(r.textContent) } : null; });
  ok('C2 a card of a job with a PM (who has not let the office act) has no ✅ Approve for the office', !oc || oc.act === false, oc);
  allErrs.push(...O.errs); await O.close().catch(() => {});
}
/* D. the admin */
{
  const D = await computer('desk:admin', { build: BUILD });
  ok('D0 the admin signs in', await signIn(D, ADMIN_EMAIL, 30000));
  await ready(D);
  await waitFor(D, () => { window._setView && window._setView('approvals'); return !!document.querySelector('.apx'); }, null, 30000);
  /* owner 12/21 (patch APPRSLIM): a PM card is not on the owner's list at all — "Waiting on a PM" holds it; past 3 business days it is one ⏰ line */
  const pmc = await waitFor(D, () => { const c = Array.from(document.querySelectorAll('.apx [data-apx-f="pm"]')).map(b => b.textContent)[0] || ''; return /^\s*[1-9]/.test(c) && document.querySelector('.apx [data-slim-sec="only"]') ? { chip: c } : null; }, null, 30000);
  const main = await D.ev(() => Array.from(document.querySelectorAll('.apx .apx-list .apx-row')).map(r => r.textContent).join(' | '));
  ok('D1 owners do not get PM cards on their list ("Waiting on a PM" holds them; overdue = one line)', !!pmc && !/Demo Alpha Kitchen|Demo Beta Bath/.test(main), { pmc, main: main.slice(0, 300) });
  await D.ev(() => window._gcAutoPanel && window._gcAutoPanel.open());
  /* the offline harness has no automations function sign-in: when the list cannot load, the same 🤝 Trust host is mounted where the panel puts it */
  const mount = `(() => { if (document.querySelector('[data-gc-trust-host]')) return 'panel'; const g = document.querySelector('.gcap'); const box = document.createElement('div'); box.setAttribute('data-gc-trust-host', '1'); (g ? g.parentNode : document.body).appendChild(box); if (!g) { box.style.cssText = 'position:fixed;inset:0;overflow:auto;background:#fff;z-index:2147482000;padding:16px'; } window._gcApprTrust.panel(box); return 'mounted'; })()`;
  await sleep(4000); const how = await D.ev(mount);
  const idx = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  const HOST = `html += '<div data-gc-trust-host="1"></div></div>';`, CALL = "W._gcApprTrust.panel(box.querySelector('[data-gc-trust-host]'))", APU = fs.readFileSync(path.join(BUILD, 'tools/autopanel_ui.js'), 'utf8');
  ok('D2a the ⚡ Automations panel draws the 🤝 Trust host (page + tools/autopanel_ui.js)', idx.includes(HOST) && idx.includes(CALL) && APU.includes(HOST) && APU.includes(CALL), how);
  const rowsN = await waitFor(D, () => document.querySelectorAll('[data-gc-trust-host] .gtr-row').length, null, 30000);
  ok('D2 ⚙ Admin → ⚡ Automations has 🤝 Trust, one row per automatic action', rowsN > 20, rowsN);
  if (!(rowsN > 20)) console.log('   D2 diag: ' + JSON.stringify(await D.ev(() => ({ ap: typeof window._gcAutoPanel, host: !!document.querySelector('[data-gc-trust-host]'), gtr: (document.querySelector('[data-gc-trust-host]') || {}).textContent, gcap: ((document.querySelector('.gcap') || {}).textContent || '').slice(0, 200), st: window._gcApprTrust && window._gcApprTrust.state() }))));
  const ap = await D.ev(() => { const r = document.querySelector('[data-gtr-kind="appt_confirm"]'); return r ? { t: r.textContent, dis: r.querySelector('[data-gtr-mode="auto"]').disabled } : null; });
  ok('D3 a customer action is locked in testing mode (Automatic disabled, 🔒)', ap && ap.dis && /Testing mode/.test(ap.t) && /in the last 30 days/.test(ap.t), ap);
  await D.ev(() => { const d = document.querySelector('[data-gtr-aud="sub"]'); if (d) d.open = true; });
  await shot(D, 'desk_trust');
  await D.ev(() => document.querySelector('[data-gtr-kind="sub_coi_expired"] [data-gtr-mode="auto"]').click());
  const saved = await (async () => { for (let i = 0; i < 30; i++) { const c = cget('gc_appr_trust'); const v = typeof c === 'string' ? JSON.parse(c) : c; if (v && v.mode && v.mode.sub_coi_expired) return v; await sleep(400); } return null; })();
  ok('D4 switching "COI reminder" to Automatic saves it with who + when', saved && saved.mode.sub_coi_expired.mode === 'auto' && saved.mode.sub_coi_expired.by === USERS[0].name && !!saved.mode.sub_coi_expired.at, saved);
  const shown = await waitFor(D, () => { const r = document.querySelector('[data-gtr-kind="sub_coi_expired"]'); return r && /Switched to Automatic/.test(r.textContent) ? r.textContent : ''; }, null, 10000);
  ok('D5 the row says "Switched to Automatic <date> by <who>"', !!shown, shown);
  await C.queueApproval(mail('t_coi', 'sub_coi_expired', 'PT1', { name: 'Demo PM', email: 'pma' + DOM }, { to: 'sub@demo-sub.test' }));
  const x = qi('t_coi');
  ok('D6 the next COI reminder runs with no card (logged as trusted)', x && x.status !== 'waiting' && x.trustAuto && x.trustRun, x);
  allErrs.push(...D.errs); ok('D7 no dialogs on the admin\'s computer', D.dialogs.length === 0, D.dialogs);
  await D.close().catch(() => {});
  const Dp = await computer('phone:admin', { build: BUILD, mobile: true });
  await signIn(Dp, ADMIN_EMAIL, 30000); await ready(Dp);
  await Dp.ev(() => window._gcAutoPanel && window._gcAutoPanel.open()); await sleep(4000); await Dp.ev(mount);
  await waitFor(Dp, () => document.querySelectorAll('[data-gc-trust-host] .gtr-row').length > 0, null, 30000);
  await Dp.ev(() => { const h = document.querySelector('[data-gc-trust-host]'); if (h) h.scrollIntoView(); });
  const pw = await Dp.ev(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  ok('D8 the Trust panel on a phone: no sideways scroll', pw.sw <= pw.cw + 1, pw);
  await shot(Dp, 'phone_trust');
  allErrs.push(...Dp.errs); await Dp.close().catch(() => {});
}
ok('E1 no page errors on any computer', allErrs.length === 0, allErrs.slice(0, 4));
{ const toCust = SENT.filter(m => m.sms || !/@grayco-cs\.com/.test(JSON.stringify(m.to || ''))); console.log('INFO to customers during the page test: ' + toCust.length);
  const b = await B4.check({ req: require, FN: path.join(BUILD, 'netlify/functions'), C, admin: WHO.admin, pid: 'PT2', oldTo: 'lee@beta-customer.test', sent: () => SENT, addLead: async l => cset('leads', [l]) });
  ok('E2 January 12: a customer from before January 8 gets 0 by itself, a new one gets 1', b.old === 0 && b.fresh === 1, b); }
const f = R.filter(x => !x).length;
console.log(`\n${R.length - f}/${R.length} passed`);
process.exit(f ? 1 : 0);
