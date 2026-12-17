// test_LEADQUEUE.mjs <build-dir> — patch LEADQUEUE (owner 12/16): "unassigned leads stay in que for anyone, tell the pms there is a lead
// unclaimed if you are interested and show the lead". In the browser, made-up data only (nothing leaves this computer):
//   A. a PM opens Leads → "🙋 Unclaimed leads (2)" → the list (name, area, job type, source) → 🙋 Take this lead → it is his;
//   B. a second PM, whose list still shows that lead, presses Take → "Already taken — Demo PM has it" (the server's compare-and-set);
//   C. an estimator on a phone sees the queue (screenshot); the office sees it but cannot take;
//   D. an admin on an unassigned lead's page: "🙋 I'm qualifying this" and "👤 Send to a PM" (PM / APM / estimator roles + Office to assign);
//      sending gives it to that PM (a 📱 admin handoff, GrayCo lead);
//   E. ⚙ Admin → ⚡ Automations: the ladder's two times; no alert / confirm / prompt; no timer calling the cloud.
// The bid-inbox function is answered by the real netlify/functions/_lib/leadqueue.js over an in-memory Lead Inbox.
// Run with NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago.
import path from 'path'; import fs from 'fs'; import os from 'os'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const BUILD = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const Q = require(path.join(BUILD, 'netlify/functions/_lib/leadqueue.js'));
const SHOTS = process.env.LQ_SHOTS || path.join(os.tmpdir(), 'leadqueue-shots');   /* screenshots go outside the repo */
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}

/* the harness's sign-in accounts, picked by ROLE / id; a second PM is added here (made up) */
const AC = H.ACCOUNTS, mailOf = f => Object.keys(AC).find(e => f(AC[e]));
const ADMIN = mailOf(a => a.role === 'admin'), OFFICE = mailOf(a => a.role === 'office'), PM1 = mailOf(a => a.id === 'u-pm'), ESTM = mailOf(a => a.id === 'u-sbiffle');
const PM2 = 'pm2' + PM1.slice(PM1.indexOf('@')); AC[PM2] = { id: 'u-pm2', name: 'Demo PM Two', role: 'staff' };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const USERS = [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office', active: true },
  { id: 'u5', name: 'Demo PM', email: PM1, role: 'Project Manager', active: true },
  { id: 'u7', name: 'Demo PM Two', email: PM2, role: 'Project Manager', active: true },
  { id: 'u6', name: 'Demo Estimator', email: ESTM, role: 'Estimator', active: true }];
H.resetCloud();
H.cset('users', USERS);
H.cset('customers', []);
const qd = { officeAt: ago(30), queuedAt: ago(20) };
H.cset('leads', [
  { id: 'LEADIN-q1', inboxId: 'LI-q1', name: 'Quill Sample Roof', phone: '(901) 555-0111', address: '11 Sample St, Bartlett, TN', source: 'Website', origin: 'website', websiteLead: true, stage: 'New Lead', createdAt: ago(40), updatedAt: ago(20) },
  { id: 'LEADIN-q2', inboxId: 'LI-q2', name: 'Rhea Sample Deck', phone: '(901) 555-0112', address: '12 Sample Ave, Cordova, TN', source: 'Website', origin: 'website', websiteLead: true, stage: 'New Lead', createdAt: ago(40), updatedAt: ago(20) },
  { id: 'LNEW1', name: 'Nova Sample Gutter', phone: '(901) 555-0113', address: '13 Sample Ct, Memphis, TN', source: 'Website', stage: 'New Lead', createdAt: ago(1), updatedAt: ago(1) }]);
/* the server side: the real leadqueue.js over an in-memory Lead Inbox (one compare-and-set at a time) */
let INBOX = [
  { id: 'LI-q1', leadId: 'LEADIN-q1', title: 'Roof leak', source: 'Website', origin: 'website', websiteLead: true, type: 'Residential', status: 'imported', receivedAt: ago(40), city: 'Bartlett', state: 'TN', contact: { name: 'Quill Sample Roof', phone: '9015550111' }, leadExtra: { service: 'Roof repair' }, lq: qd },
  { id: 'LI-q2', leadId: 'LEADIN-q2', title: 'Deck', source: 'Website', origin: 'website', websiteLead: true, type: 'Residential', status: 'imported', receivedAt: ago(40), city: 'Cordova', state: 'TN', contact: { name: 'Rhea Sample Deck', phone: '9015550112' }, leadExtra: { service: 'Deck repair' }, lq: qd }];
let LOCK = Promise.resolve();
const deps = () => ({ kvGet: async () => JSON.parse(JSON.stringify(INBOX)), cfgGet: async () => CFG,
  kvCas: (k, fn) => (LOCK = LOCK.then(async () => { const c = JSON.parse(JSON.stringify(INBOX)); await H.sleep(30); const o = fn(c); if (o !== undefined) INBOX = o; return { ok: true }; })),
  now: () => Date.now(), crmLeads: [], people: async () => ({ users: USERS, staff: [] }), bell: async () => ({ added: [] }), officeTodo: async () => ({}), tasksDone: async () => true });
let CFG = null; const OPS = [];
const WHO = {};   /* computer name → e-mail (the harness answers functions per computer) */
H.onFn('bid-inbox', async ({ query, body, method, A }) => {
  if (!query.leadqueue) return { ok: true, items: [] };
  const email = WHO[A.name];
  if (method === 'GET') { const v = await Q.view(deps(), email); return (v.canTake || v.admin || email === OFFICE) ? v : { status: 403, body: { error: 'staff only' } }; }
  OPS.push(Object.assign({ who: email }, body));
  if (body.op === 'take') { const r = await Q.take(deps(), body.id, email); return r.ok ? r : { status: r.code || 400, body: r }; }
  if (body.op === 'work') return Q.give(deps(), body.id, email, null, Q.WORK_HOW);
  if (body.op === 'send') return Q.give(deps(), body.id, email, body.to, '👤 Sent by an admin');
  if (body.op === 'office') return Q.toOffice(deps(), body.id, email);
  return { status: 400, body: { error: 'unknown op' } };
});
H.onFn('automations', async ({ body }) => { if (body && body.op === 'leadqueue') { if (body.save) CFG = Q.cleanCfg(body.save); return { ok: true, admin: true, cfg: Q.cleanCfg(CFG), def: Q.DEF }; } return { ok: true }; });

const ready = async A => { for (let i = 0; i < 3; i++) { const v = await H.waitFor(A, () => !!(window._setView && window._gcLeadQueue && window._crm && (window._crm.users || []).length >= 4 && (window._crm.leads || []).length >= 3), null, 45000).catch(() => false); if (v) return true; try { await A.page().reload(); } catch (e) {} await H.sleep(4000); } return false; };
const openQueue = async A => { await A.ev(() => window._setView('leads')); await H.waitFor(A, () => !!document.querySelector('#gclq-bar [data-lq-a="toggle"]'), null, 20000);
  await A.ev(() => { const b = document.querySelector('#gclq-bar [data-lq-a="toggle"]'); if (b) b.click(); });
  return H.waitFor(A, () => { const p = document.getElementById('gclq-panel'); return p && window._gcLeadQueue.state().n != null ? { rows: [...p.querySelectorAll('.gclq-row')].map(r => r.innerText), btn: (document.querySelector('#gclq-bar [data-lq-a="toggle"]') || {}).textContent, takes: p.querySelectorAll('[data-lq-take]').length } : null; }, null, 20000); };
const msg = A => H.waitFor(A, () => { const m = document.querySelector('#gclq-panel [data-lq-msg]'); return m && !/Taking it/.test(m.textContent) ? m.textContent : null; }, null, 15000);

/* ════ A. PM 1 ════ */
const P1 = await H.computer('pm1', { build: BUILD }); WHO.pm1 = PM1;
ok('A0 signed in as a PM', await H.signIn(P1, PM1, 25000));
ok('A0b the page is ready', await ready(P1)); await H.sleep(1500);
/* B's PM opens his list now too (before PM 1 takes) */
const P2 = await H.computer('pm2', { build: BUILD }); WHO.pm2 = PM2;
ok('B0 signed in as the second PM', await H.signIn(P2, PM2, 25000) && await ready(P2)); await H.sleep(1500);
const q1 = await openQueue(P1);
ok('A1 Leads shows "🙋 Unclaimed leads (2)" and the list: name, area, job type, source; a 🙋 Take this lead button each', q1 && /Unclaimed leads \(2\)/.test(q1.btn) && q1.rows.length === 2 && q1.takes === 2 && q1.rows.some(r => /Quill Sample Roof/.test(r) && /Bartlett, TN/.test(r) && /Roof repair/.test(r) && /Website/.test(r)), q1);
await P1.page().screenshot({ path: path.join(SHOTS, 'leadqueue-desktop.png') }).catch(() => {});
const q2 = await openQueue(P2);
ok('B1 the second PM sees the same two', q2 && q2.rows.length === 2, q2);
await P1.ev(() => { const b = [...document.querySelectorAll('#gclq-panel .gclq-row')].find(r => /Quill/.test(r.innerText)); b && b.querySelector('[data-lq-take]').click(); });
const m1 = await msg(P1);
ok('A2 🙋 Take this lead → "It’s yours" (a GrayCo lead)', /It’s yours — Quill Sample Roof/.test(m1 || '') && /GrayCo lead/.test(m1 || ''), m1);
const in1 = INBOX.find(x => x.id === 'LI-q1');
ok('A3 on the server the lead is Demo PM’s, a GrayCo lead, out of the queue', in1.pm === 'Demo PM' && in1.leadOrigin === 'grayco' && in1.lq.doneAt && /Took it from Unclaimed/.test(in1.assignedBy), in1);
ok('A4 his list now shows one', await H.waitFor(P1, () => document.querySelectorAll('#gclq-panel .gclq-row').length === 1 && /\(1\)/.test(document.querySelector('#gclq-bar [data-lq-a="toggle"]').textContent), null, 8000));

/* ════ B. PM 2 presses Take on the same lead ════ */
await P2.ev(() => { const b = [...document.querySelectorAll('#gclq-panel .gclq-row')].find(r => /Quill/.test(r.innerText)); b && b.querySelector('[data-lq-take]').click(); });
const m2 = await msg(P2);
ok('B2 the second PM: "Already taken — Demo PM has it"', /Already taken — Demo PM has it/.test(m2 || ''), m2);
ok('B3 the lead is still Demo PM’s (never two)', INBOX.find(x => x.id === 'LI-q1').pm === 'Demo PM' && OPS.filter(o => o.op === 'take' && o.id === 'LI-q1').length === 2);
ok('B4 the taken lead left his list too', await H.waitFor(P2, () => ![...document.querySelectorAll('#gclq-panel .gclq-row')].some(r => /Quill/.test(r.innerText)), null, 5000));
/* no timer calling the cloud: idle for 15 s → no more list reads */
/* the sub-bid board's own poll (bid-inbox?subbids=1, another patch) is not a lead-list read */
const lqReads = () => P2.fn.filter(f => f.name === 'bid-inbox' && !(f.query && f.query.subbids)).length;
const n0 = lqReads(); await H.sleep(15000);
ok('B5 no timer reads the list while the page sits (only on open / click)', lqReads() === n0, lqReads() - n0);
await P2.close();

/* ════ C. an estimator on a phone; the office ════ */
const E = await H.computer('est', { build: BUILD, mobile: true }); WHO.est = ESTM;
ok('C0 signed in as the estimator (phone)', await H.signIn(E, ESTM, 25000) && await ready(E)); await H.sleep(1500);
const qe = await openQueue(E);
ok('C1 the estimator sees the one still unclaimed, with Take', qe && qe.rows.length === 1 && /Rhea Sample Deck/.test(qe.rows[0]) && qe.takes === 1, qe);
await E.ev(() => { const p = document.getElementById('gclq-bar'); if (p) p.scrollIntoView({ block: 'start' }); });
await E.page().screenshot({ path: path.join(SHOTS, 'leadqueue-phone.png') }).catch(() => {});
ok('C2 no sideways scroll on the phone', await E.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 2));
await E.close();
const O = await H.computer('office', { build: BUILD }); WHO.office = OFFICE;
ok('C3 signed in as the office', await H.signIn(O, OFFICE, 25000) && await ready(O)); await H.sleep(1500);
const qo = await openQueue(O);
ok('C4 the office sees the queue but has no Take button (it assigns)', qo && qo.rows.length === 1 && qo.takes === 0, qo);
ok('C5 the office has the ☎️ New lead button', await O.ev(() => [...document.querySelectorAll('#gc-lo-bar button')].some(b => /☎️ New lead/.test(b.textContent))));
await O.close();

/* ════ D. an admin on an unassigned lead ════ */
const A = await H.computer('admin', { build: BUILD }); WHO.admin = ADMIN;
ok('D0 signed in as an admin', await H.signIn(A, ADMIN, 25000) && await ready(A)); await H.sleep(1500);
await A.ev(() => window._setView('leads')); await H.sleep(2000);
await A.ev(() => window._gcLeadsHub.open('LNEW1'));
/* patch GCP's PM workload (every 2.5 s) writes "— 0 jobs · 0 leads · $0" after each PM name in any Assign / PM pick-list and keeps
   the bare name in data-gcwl: compare that, or the check depends on whether it has run yet */
const sec = await H.waitFor(A, () => { const s = document.querySelector('#gcl-drawer #gclq-sec'); if (!s) return null; return { work: !!s.querySelector('[data-lqd="work"]'), opts: [...s.querySelectorAll('[data-lqd-to] option')].map(o => o.getAttribute('data-gcwl') || o.textContent) }; }, null, 15000);
ok('D1 the lead page: "🙋 I’m qualifying this" and "👤 Send to a PM" with the PM / APM / estimator roles and Office to assign (not the office or admin)', sec && sec.work && ['Demo PM', 'Demo PM Two', 'Demo Estimator'].every(n => sec.opts.includes(n)) && sec.opts.some(o => /Office to assign/.test(o)) && !sec.opts.includes('Office Demo') && !sec.opts.includes('Demo Owner'), sec);
ok('D1b the admin has the ☎️ New lead button', await A.ev(() => [...document.querySelectorAll('#gc-lo-bar button')].some(b => /☎️ New lead/.test(b.textContent))));
await A.ev(() => { const s = document.querySelector('#gclq-sec [data-lqd-to]'); s.value = [...s.options].find(o => (o.getAttribute('data-gcwl') || o.textContent) === 'Demo PM Two').value; document.querySelector('#gclq-sec [data-lqd="send"]').click(); });
const sent = await H.waitFor(A, () => { const l = (window._crm.leads || []).find(x => x.id === 'LNEW1'); return l && l.pm === 'Demo PM Two' ? { pm: l.pm, ch: l.intakeChannel, ho: !!l.adminHandoff } : null; }, null, 15000);
ok('D2 Send → the lead is Demo PM Two’s, a 📱 admin handoff (GrayCo lead)', sent && sent.ch === 'admin_handoff' && sent.ho, sent);
ok('D3 the server was told (stops the ladder)', OPS.some(o => o.op === 'send' && o.to && o.to.name === 'Demo PM Two'), OPS);
ok('D4 the panel is gone once someone has the lead', await H.waitFor(A, () => !document.querySelector('#gcl-drawer #gclq-sec'), null, 8000));

/* ════ E. ⚡ Automations: the two times ════ */
const tm = await A.ev(async () => { const el = document.createElement('div'); el.setAttribute('data-gclq-times', ''); document.body.appendChild(el);
  for (let i = 0; i < 100 && !el.querySelector('[data-gclq-save]'); i++) await new Promise(r => setTimeout(r, 200));
  const f = k => el.querySelector('[data-gclq-f="' + k + '"]'); if (!f('officeH')) return null; const was = [f('officeH').value, f('queueH').value];
  f('officeH').value = '3'; el.querySelector('[data-gclq-save]').click(); for (let i = 0; i < 30 && !/Saved/.test(el.textContent); i++) await new Promise(r => setTimeout(r, 200));
  return { was, said: el.querySelector('[data-gclq-st]').textContent }; });
ok('E1 ⚡ Automations: the ladder’s times (2 h, then 4 h) and an admin saves new ones', tm && tm.was[0] === '2' && tm.was[1] === '4' && /Saved \(3 h, then 4 h\)/.test(tm.said) && CFG && CFG.officeH === 3, tm);
ok('E2 the "lead_queue" row is in the ⚡ registry on the page', await A.ev(() => /'lead_queue'/.test(document.documentElement.innerHTML) && /data-gclq-times/.test(document.documentElement.innerHTML)));
const dlg = [P1, A].reduce((n, c) => n + c.dialogs.length, 0);
ok('E3 no alert / confirm / prompt anywhere', dlg === 0, dlg);
const errs = [P1, A].reduce((l, c) => l.concat(c.errs.filter(e => /leadqueue|_gcLeadQueue|gclq/i.test(e))), []);
ok('E4 no page errors from this patch', !errs.length, errs);
await P1.close(); await A.close();
const pass = R.filter(Boolean).length; console.log((R.every(Boolean) ? '' : 'FAILED ') + pass + ' passed, ' + (R.length - pass) + ' failed');
process.exit(R.every(Boolean) ? 0 : 1);
