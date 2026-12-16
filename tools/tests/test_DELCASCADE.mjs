// test_DELCASCADE.mjs <build-dir> — patch DELCASCADE, the browser part (the server part: test_DELCASCADE_fn.mjs).
// Owner 12/16, exactly what they did: the Leads table, 🗑 on a lead that is "On Portal" (posted to the bid site) → the in-page box →
// Delete. Then the same from Projects (🗑 on a job that is on the bid portal). The CRM (offline harness) talks to the REAL bid-hub.js
// and subportal.js on qaa_world's in-memory Supabase. Made-up people, jobs and addresses only; e-mail caught where it would reach Resend.
//   C1–C4  the lead's 🗑: the box says it also comes off the bid site and the customer portal; Delete → the bid job is 🗄 archived
//          (kept), the sub no longer sees it; Undo → back as it was
//   C5–C8  the job's 🗑: the box says the same; Delete → the job's bid posting archived, the job's delete mark in the cloud (the
//          customer / sub portals read it); the delete mark cleared (Recover jobs) → the posting is back
//   C9–C10 📦 Archive job done → portalOff + the posting archived; ↩ Put back → both back
//   C11    no browser dialog, zero e-mails / texts, no bid-site message; no page errors
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] && !/^--/.test(process.argv[2]) ? process.argv[2] : '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await sleep(250); } return false; };
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = new URL(String(url)); if (u.host === 'api.resend.com' || /twilio|telnyx/.test(u.host)) { MAIL.push(u.host); return { ok: true, status: 200, json: async () => ({ id: 'm' }), text: async () => '{}' }; } return f0(url, init); };
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);

/* ── the world (made up) ── */
const OWN = 'wjohnson@grayco-cs.com', SUBE = 'al@alpha.test';
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('gc_automation_pause', { on: false });
W.H.cset('users', [{ id: 'u-wesley', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }]);
const P = (id, name, po) => ({ id, name, client: 'Sample Client LLC', address: '100 Sample Pkwy, Memphis, TN 38118', status: 'active', stage: 'Active', pm: 'Demo Owner', autoPO: po, type: 'Commercial', created: DAY(-5), createdAt: ago(120), updatedAt: ago(100) });
W.H.cset('projects', [P('P_DC1', 'Sample Clinic Remodel', 'S7001'), P('P_DC2', 'Sample Closed Office', 'S7002'), P('P_KEEP', 'Sample Keep Job', 'S7003')]);
const LEAD = (id, name) => ({ id, name, title: name, company: 'Sample GC Inc', address: '200 Sample Dock Rd, Memphis, TN', type: 'Commercial', stage: 'On Portal', source: 'Manual', bidDue: DAY(9) + 'T14:00', createdAt: ago(96), updatedAt: ago(90), assignedTo: 'Demo Owner' });
W.H.cset('leads', [LEAD('L_DC1', 'Sample Warehouse Reroof'), LEAD('L_KEEP', 'Sample Keep Lead')]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'u_a', { id: 'u_a', role: 'sub', approved: true, email: SUBE, name: 'Al Alpha', company: 'Alpha Drywall LLC', trades: ['Drywall'], authUserId: 'auth-u_a' }, { user_id: 'u_a', email: SUBE });
ACC[SUBE] = { pw: 'Sub-Pass-1', id: 'auth-u_a' }; TOK['tok-' + SUBE] = SUBE;
const job = (id, x) => putRow('jobs', id, Object.assign({ id, status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(7), bidDueTime: '14:00', tradesSought: 'Drywall', tradesPicked: true, createdAt: ago(72), postedAt: ago(48), postedBy: OWN, personOpenedAt: ago(48) }, x), { job_id: id });
job('JL', { title: 'Sample Warehouse Reroof', address: '200 Sample Dock Rd', crmLeadId: 'L_DC1' });
job('JK', { title: 'Sample Keep Lead', address: '300 Sample Way', crmLeadId: 'L_KEEP' });
job('JP', { title: 'Sample Clinic Remodel', address: '100 Sample Pkwy', crmProjectId: 'P_DC1' });
job('JC', { title: 'Sample Closed Office', address: '100 Sample Pkwy', crmProjectId: 'P_DC2' });
const bid = async (email, action, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.grayco-cs.com', authorization: 'Bearer tok-' + email, 'x-nf-client-connection-ip': '10.9.0.' + (R.length % 200) }, body: JSON.stringify(Object.assign({ action }, body || {})) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return j; };
const subIds = async () => { const s = await bid(SUBE, 'load', { keys: ['jobs'] }); return (s.data && s.data.jobs || []).map(x => x.id); };
const st = id => (rowData('jobs/' + id) || {}).status;
const tomb = () => { let v = W.H.cget('gc_tombstones'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return v || {}; };
const M0 = MAIL.length, MSG0 = rowsOf('messages').length;

const { chromium } = require(path.join(process.env.NODE_PATH || '/opt/node22/lib/node_modules', 'playwright'));
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const OPEN = []; const dialogs = [];
try {
  const C = await W.H.computer(OWN, { build: BUILD }); OPEN.push(C);
  C.page().on('dialog', d => { dialogs.push(d.message().slice(0, 80)); d.dismiss().catch(() => {}); });
  await W.wireCrm(C, BUILD, F);
  const in0 = await W.H.signIn(C, OWN, 60000), ids0 = await subIds();
  ok('C0 the owner signs in; the sub sees JL / JP / JC / JK in open bids', in0 && ['JL', 'JP', 'JC', 'JK'].every(x => ids0.includes(x)), ids0);
  /* ── the lead: Leads → List → 🗑 ── */
  await W.H.waitFor(C, () => typeof window._setView === 'function' && !!window._gcLDEL, null, 60000);
  let btn = null;
  for (let i = 0; i < 10 && !btn; i++) {
    await C.ev(() => window._setView('leads')).catch(() => {}); await sleep(1500);
    await C.ev(() => { const b = [...document.querySelectorAll('[data-gclu-view],[data-gcl-view],button')].find(x => /^\s*(☰\s*)?List\s*$/.test(x.textContent || '')); if (b) b.click(); }).catch(() => {}); await sleep(800);
    btn = await C.ev(() => !!document.querySelector('[data-gcl-del="L_DC1"]')).catch(() => false);
  }
  ok('C1 the Leads list shows the 🗑 on the "On Portal" lead', btn);
  await C.ev(() => document.querySelector('[data-gcl-del="L_DC1"]').click());
  const q = await W.H.waitFor(C, () => { const b = document.getElementById('gcl-delq'); return b ? b.innerText : null; }, null, 10000);
  ok('C2 the in-page box (no browser dialog): "It also comes off the bid site and the customer portal" + restore from Recently deleted', !!q && /also comes off the bid site and the customer portal/.test(q) && /Recently deleted/.test(q) && /Undo is offered for 5 seconds/.test(q) && !dialogs.length, { q, dialogs });
  await C.ev(() => document.querySelector('#gcl-delq [data-a=delete]').click());
  ok('C3 Delete → the lead\'s bid-site job is 🗄 archived (kept, not purged), the sub no longer sees it; the other lead\'s posting stays', await until(() => st('JL') === 'archived', 30000) && !!rowData('jobs/JL') && rowData('jobs/JL').cascade && st('JK') === 'open' && !(await subIds()).includes('JL'), { st: st('JL'), calls: W.CALLS.filter(c => /delcascade/.test(c)) });
  await C.ev(() => { const u = document.querySelector('#gcl-deltoast [data-a=undo]'); if (u) u.click(); });
  ok('C4 Undo → the lead is back and so is its posting (open, public), the sub sees it again', await until(() => st('JL') === 'open', 30000) && rowData('jobs/JL').visibility === 'public' && (await subIds()).includes('JL'), { st: st('JL'), calls: W.CALLS.filter(c => /delcascade/.test(c)) });
  /* ── the job: Projects 🗑 (the row bin calls window._gcDeleteProject) ── */
  await C.ev(() => { window._gcDeleteProject('P_DC1'); return 1; });
  const qj = await W.H.waitFor(C, () => { const b = document.getElementById('gcx-deljob'); return b ? b.innerText : null; }, null, 10000);
  ok('C5 "Delete this job?" (in the page): it also comes off the bid site and the customer portal; restore with Recover jobs', !!qj && /also comes off the bid site and the customer portal/.test(qj) && /Recover jobs/.test(qj) && !/removed for good/.test(qj), qj);
  await C.ev(() => document.querySelector('#gcx-deljob [data-a=delete]').click());
  ok('C6 Delete job → its bid posting is archived (kept); the sub no longer sees it; the other job\'s posting stays', await until(() => st('JP') === 'archived', 30000) && rowData('jobs/JP').cascade && rowData('jobs/JP').cascade.kind === 'job' && !(await subIds()).includes('JP') && st('JC') === 'open', { st: st('JP'), calls: W.CALLS.filter(c => /delcascade/.test(c)) });
  ok('C7 the job\'s delete mark is in the cloud (the customer portal and the sub portal read it — test_DELCASCADE_fn P1/P2)', await until(() => !!tomb()['projects:P_DC1'], 20000), Object.keys(tomb()).slice(0, 5));
  await C.ev(() => { window._gcClearTombstone('projects', 'P_DC1'); return 1; });
  ok('C8 the job brought back (its delete mark cleared, as 💎 Recover jobs / Undo do) → its posting is back, open and public', await until(() => st('JP') === 'open', 30000) && rowData('jobs/JP').visibility === 'public', st('JP'));
  /* ── 📦 Archive job (done) → off the portals + the bid site; ↩ Put back ── */
  await C.ev(() => { window._gcDelCascade.jobArchived('P_DC2'); return 1; });
  ok('C9 📦 Archive job done → the job is portalOff (off the customer + sub portal) and its posting archived', await until(() => st('JC') === 'archived', 30000) && await W.H.waitFor(C, () => { const p = (window._crm.projects || []).find(x => x.id === 'P_DC2'); return p && p.portalOff && p.portalOff.at ? true : null; }, null, 15000), st('JC'));
  await C.ev(() => { window._gcDelCascade.putBack('P_DC2'); return 1; });
  ok('C10 ↩ Put back on the portals → portalOff cleared, the posting is back', await until(() => st('JC') === 'open', 30000) && await W.H.waitFor(C, () => { const p = (window._crm.projects || []).find(x => x.id === 'P_DC2'); return p && !(p.portalOff && p.portalOff.at) ? true : null; }, null, 15000), st('JC'));
  ok('C11 no browser dialog, ZERO e-mails / texts, no bid-site message to anyone', !dialogs.length && MAIL.length === M0 && rowsOf('messages').length === MSG0, { dialogs, mail: MAIL.slice(M0), msgs: rowsOf('messages').length - MSG0 });
  ok('C12 no page errors (CRM)', !C.errs.length, C.errs.slice(0, 5));
} finally { for (const c of OPEN) await c.close().catch(() => {}); await browser.close(); }
const bad = R.filter(x => !x).length;
console.log('\n' + (R.length - bad) + '/' + R.length + ' passed');
process.exit(bad ? 1 : 0);
