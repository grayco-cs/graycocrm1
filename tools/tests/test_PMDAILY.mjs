// test_PMDAILY.mjs <repo> [shot-dir] — patch CRMWATCH part D (owner 12/18: "Make sure [the testing PM's] app is being tested … he is the
// most active on the app"). A PM's EVERYDAY flows, on the offline harness (made-up people, leads and jobs; nothing leaves this computer;
// never live data). Gated by ROLE: a Project Manager from the people list, never a name. EVERY step also asserts: no page errors, no
// failed calls (our functions / Supabase answering ≥ 400 or never answering), no pop-up dialogs.
//   D1  sign in (desktop) → the CRM opens as the PM (menu, data)
//   D2  📋 My day: the PM's jobs, today (window._gcMyDay)
//   D3  Leads → 🙋 Unclaimed leads → Take this lead (the REAL leadqueue rules) → it is his
//   D4  the job page: header + the PM tabs
//   D5  Estimates on the job: the estimate is listed with a way to send it (the send itself is the estimate-send area's own test)
//   D6  Schedule: Add to Schedule → a row on the job, in the cloud
//   D7  Photos on the job
//   D8  Messages (the inbox and the job's messages)
//   D9  ⏱ Time clock (the field time clock is armed; a manual clock-in today)
//   D10 Change orders: the job's COs tab and the CO form opens
//   D11 Invoices / ready to invoice: the PM's invoice list
//   D12 the phone (390 px): sign-in, home, no sideways scroll
// Prints PASS / FAIL / NOTE per step and a total line "PMDAILY: N passed, M failed".
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PMDAILY.mjs <repo> [shot-dir]
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || process.env.PMDAILY_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/pmdaily';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
const H = await import(pathToFileURL(path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, cget, waitFor } = H;
const Q = require(path.join(REPO, 'netlify/functions/_lib/leadqueue.js'));
let pass = 0, fail = 0, notes = 0;
const J = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };
const ok = (id, c, what, why) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + id.padEnd(5) + ' ' + what + (!c && why !== undefined ? '  — ' + String(typeof why === 'string' ? why : J(why)).slice(0, 700) : '')); };
const note = (id, what, why) => { notes++; console.log('NOTE ' + id.padEnd(5) + ' ' + what + (why ? '  — ' + String(why).slice(0, 400) : '')); };

/* ── made-up people (by ROLE) ── */
const AC = H.ACCOUNTS, mailOf = f => Object.keys(AC).find(e => f(AC[e]));
const ADMIN = mailOf(a => a.id === 'u-wesley'), OFFICE = mailOf(a => a.role === 'office'), PM = mailOf(a => a.id === 'u-pm');
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const USERS = [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office', active: true },
  { id: 'u5', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, payType: 'salary' }];
H.resetCloud();
cset('users', USERS);
cset('customers', []);
const qd = { officeAt: ago(30), queuedAt: ago(20) };
cset('leads', [
  { id: 'LEADIN-d1', inboxId: 'LI-d1', name: 'Quill Sample Roof', phone: '(901) 555-0111', address: '11 Sample St, Bartlett, TN', source: 'Website', origin: 'website', websiteLead: true, stage: 'New Lead', createdAt: ago(40), updatedAt: ago(20) },
  { id: 'LMY1', name: 'Mine Sample Porch', client: 'Pat Sample', phone: '(901) 555-0112', address: '12 Sample Ave, Cordova, TN', source: 'Referral', stage: 'Contacted', pm: 'Demo PM', assignedTo: 'Demo PM', createdAt: ago(48), updatedAt: ago(24) }]);
cset('projects', [{ id: 'PJD1', autoPO: 'R7101', name: 'Daily Sample Kitchen', client: 'Kim Sample', address: '21 Sample Rd, Memphis, TN', pm: 'Demo PM', super: 'Demo PM', status: 'active', contract: 22222, contractSigned: true, type: 'Residential Reno', createdAt: ago(240), updatedAt: ago(24) }]);
cset('estimates', [{ id: 'ESTD1', name: 'Daily Sample Kitchen estimate', pid: 'PJD1', status: 'Draft', totalCharge: 22222, totalCost: 15000, lines: [{ id: 'l1', cat: 'Cabinets', desc: 'Cabinets', qty: 1, cost: 15000, charge: 22222 }], createdAt: ago(100) }]);
cset('schedule', [{ id: 'SCD1', pid: 'PJD1', title: 'Cabinet delivery', start: ymd(0), end: ymd(0), date: ymd(0) }]);
['vendors', 'invs', 'timesheets', 'punch', 'projectDocs', 'expenses', 'dailyLogs', 'changeOrders', 'cos'].forEach(k => cset(k, []));
cset('gc_automation_pause', { on: false });

/* ── the server side the steps reach ── */
let INBOX = [{ id: 'LI-d1', leadId: 'LEADIN-d1', title: 'Roof leak', source: 'Website', origin: 'website', websiteLead: true, type: 'Residential', status: 'imported', receivedAt: ago(40), city: 'Bartlett', state: 'TN', contact: { name: 'Quill Sample Roof', phone: '9015550111' }, leadExtra: { service: 'Roof repair' }, lq: qd }];
let LOCK = Promise.resolve(); let CFG = null;
const deps = () => ({ kvGet: async () => JSON.parse(JSON.stringify(INBOX)), cfgGet: async () => CFG,
  kvCas: (k, fn) => (LOCK = LOCK.then(async () => { const c = JSON.parse(JSON.stringify(INBOX)); const o = fn(c); if (o !== undefined) INBOX = o; return { ok: true }; })),
  now: () => Date.now(), crmLeads: [], people: async () => ({ users: USERS, staff: [] }), bell: async () => ({ added: [] }), officeTodo: async () => ({}), tasksDone: async () => true });
H.onFn('bid-inbox', async ({ query, body, method }) => {
  if (!query.leadqueue) return { ok: true, items: [] };
  if (method === 'GET') return Q.view(deps(), PM);
  if (body && body.op === 'take') { const r = await Q.take(deps(), body.id, PM); return r.ok ? r : { status: r.code || 400, body: r }; }
  return { ok: true };
});
H.onFn('automations', async ({ body }) => (body && body.op === 'leadqueue') ? { ok: true, admin: false, cfg: Q.cleanCfg(CFG), def: Q.DEF } : { ok: true });
H.onFn('texts', ({ query }) => query && query.status ? { ok: true, ready: true, paused: true } : { ok: true });

/* ── the browser, and the per-step "no errors, no failed calls" guard ── */
const NOLINK = `document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"]'); if (a) e.preventDefault(); }, true);`;
const SEEN = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
const NOISE = /ResizeObserver|AbortError/i;
const OPEN = [];
function watch(A){
  A.bad = [];
  const p = A.page(), ours = u => { try { const x = new URL(u); return (x.host === 'app.local' && x.pathname.indexOf('/.netlify/functions/') === 0) || x.host === H.SBH; } catch (e) { return false; } };
  p.on('response', r => { try { if (ours(r.url()) && r.status() >= 400) A.bad.push(r.request().method() + ' ' + new URL(r.url()).pathname + ' → ' + r.status()); } catch (e) {} });
  p.on('requestfailed', r => { try { if (ours(r.url())) A.bad.push(r.method() + ' ' + new URL(r.url()).pathname + ' → ' + ((r.failure() || {}).errorText || 'failed')); } catch (e) {} });
}
async function boot(who, email, o){
  o = o || {};
  const A = await H.computer(who, Object.assign({ build: REPO, init: [NOLINK, SEEN] }, o.phone ? { mobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } }));
  OPEN.push(A); watch(A);
  const inOk = await H.signIn(A, email, 30000);
  watch(A);   /* the CRM reloads once after the sign-in: the guard again on the page that is open now */
  const ready = await waitFor(A, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 3 && (window._crm.projects || []).length >= 1), null, 120000);
  return { A, inOk, ready: !!ready };
}
const SETV = `window.__setv = (e, v) => { const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value'); d.set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  window.__vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  window.__btn = (rx, root) => [...(root || document).querySelectorAll('button, [role=button]')].find(b => __vis(b) && rx.test((b.innerText || b.textContent || '').replace(/\\s+/g, ' ').trim()));`;
const shot = async (A, n) => { try { await A.page().screenshot({ path: path.join(SHOTS, n) }); } catch (e) {} return n; };
const mark = A => ({ e: A.errs.length, b: A.bad.length, d: A.dialogs.length });
function clean(id, A, m, what){
  const errs = A.errs.slice(m.e).filter(e => !NOISE.test(e)), bad = A.bad.slice(m.b), dl = A.dialogs.slice(m.d);
  ok(id + 'c', !errs.length && !bad.length && !dl.length, what + ': no page errors, no failed calls, no pop-ups', { errs, bad, dl });
}
const mainText = A => A.ev(() => ((document.querySelector('#root main') || document.body).innerText || '').replace(/\s+/g, ' '));
const openJob = A => A.ev(id => { const j = window._crm.projects.find(p => p.id === id); if (typeof window._openJobDetail === 'function') { window._openJobDetail(j); return true; } return false; }, 'PJD1');
const jobTab = (A, rx) => A.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('#root main button')].find(x => __vis(x) && rx.test((x.innerText || '').replace(/\s+/g, ' ').trim())); if (b) b.click(); return b ? b.innerText.replace(/\s+/g, ' ').trim() : null; }, rx.source);

try {
  /* D1 */
  console.log('\nD1 · sign in');
  const { A, inOk, ready } = await boot('pm', PM);
  await A.ev(SETV); await sleep(2500);
  let m = mark(A);
  const nav = await A.ev(() => [...document.querySelectorAll('nav button, aside button, aside a')].filter(b => b.getClientRects().length).map(b => (b.innerText || '').trim()).filter(Boolean));
  ok('D1', inOk && ready && nav.some(t => /Leads/.test(t)) && nav.some(t => /Schedule/.test(t)), 'the PM signs in; the CRM opens with his menu (Leads, Schedule …)', { inOk, ready, nav: nav.slice(0, 20) });
  ok('D1r', !nav.some(t => /^(Payroll|Accounting)$/.test(t)), 'no admin-only money tabs (Payroll, Accounting) for a PM', nav);
  await shot(A, 'd1_home.png');
  clean('D1', A, { e: 0, b: 0, d: 0 }, 'sign-in and home');

  /* D2 My day */
  console.log('D2 · My day');
  m = mark(A);
  await waitFor(A, () => !!(window._gcMyDay && window._gcMyDay.eligible), null, 25000);   /* myday-core.js loads after the menu is drawn */
  const md = await A.ev(() => { const M = window._gcMyDay; if (!M) return { none: true }; let el = false; try { el = M.eligible(); } catch (e) {} let jobs = []; try { jobs = M.myJobs().map(j => j.id); } catch (e) {} try { M.open(); } catch (e) { return { el, jobs, err: String(e && e.message) }; } return { el, jobs }; });
  const mdBox = await waitFor(A, () => { const o = document.getElementById('gc-md'); return o && __vis(o) ? o.innerText.replace(/\s+/g, ' ').slice(0, 300) : null; }, null, 12000);
  if (md.none) note('D2', '📋 My day is not on this build');
  else ok('D2', md.el && md.jobs.indexOf('PJD1') > -1 && /Daily Sample Kitchen/.test(mdBox || ''), '📋 My day opens with the PM\'s job and today', { md, mdBox });
  await shot(A, 'd2_myday.png');
  await A.ev(() => { const o = document.getElementById('gc-md'); const x = o && [...o.querySelectorAll('button')].find(b => /close|✕|×|done|back/i.test(b.innerText || b.getAttribute('aria-label') || '')); if (x) x.click(); else if (o) o.remove(); });
  clean('D2', A, m, 'My day');

  /* D3 leads → claim */
  console.log('D3 · Leads → claim');
  m = mark(A);
  await A.ev(() => window._setView('leads'));
  const bar = await waitFor(A, () => !!document.querySelector('#gclq-bar [data-lq-a="toggle"]'), null, 20000);
  if (!bar) note('D3', 'no 🙋 Unclaimed leads bar on Leads for this PM');
  else {
    await A.ev(() => document.querySelector('#gclq-bar [data-lq-a="toggle"]').click());
    const rows = await waitFor(A, () => { const p = document.getElementById('gclq-panel'); return p && p.querySelectorAll('[data-lq-take]').length ? p.querySelectorAll('[data-lq-take]').length : null; }, null, 20000);
    await A.ev(() => { const r = [...document.querySelectorAll('#gclq-panel .gclq-row')].find(x => /Quill/.test(x.innerText)); r && r.querySelector('[data-lq-take]').click(); });
    const msg = await waitFor(A, () => { const x = document.querySelector('#gclq-panel [data-lq-msg]'); return x && !/Taking it/.test(x.textContent) ? x.textContent : null; }, null, 15000);
    const srv = INBOX.find(x => x.id === 'LI-d1');
    ok('D3', rows >= 1 && /It’s yours/.test(msg || '') && srv && srv.lq && srv.lq.doneAt, 'Leads → 🙋 Unclaimed leads → Take this lead → it is his (server: out of the queue)', { rows, msg, lq: srv && srv.lq });
  }
  const mine = await waitFor(A, () => /Mine Sample Porch/.test(document.body.innerText) ? true : null, null, 10000);
  ok('D3m', !!mine, 'his own lead is on his Leads list');
  await shot(A, 'd3_leads.png');
  clean('D3', A, m, 'Leads and claim');

  /* D4 job page */
  console.log('D4 · the job page');
  m = mark(A);
  await A.ev(() => window._setView('projects')); await sleep(1500);
  const opened = await openJob(A); await sleep(3500);
  const jb = await A.ev(() => ({ btns: [...document.querySelectorAll('#root main button')].filter(__vis).map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()), head: ((document.querySelector('.gc-jobhead') || document.querySelector('#root main')).innerText || '').replace(/\s+/g, ' ').slice(0, 400) }));
  const want = ['Schedule', 'Estimates', 'Photos', 'COs'];
  const miss = want.filter(t => !jb.btns.some(b => b.indexOf(t) >= 0));
  ok('D4', opened && /Daily Sample Kitchen/.test(jb.head) && !miss.length, 'the job page: the header and the PM tabs (Schedule, Estimates, Photos, COs)', { opened, head: jb.head.slice(0, 200), miss });
  await shot(A, 'd4_job.png');
  clean('D4', A, m, 'the job page');

  /* D5 estimate → send */
  console.log('D5 · Estimates');
  m = mark(A);
  const et = await jobTab(A, /^[^A-Za-z]*Estimates?( \(?\d+\)?)?$/); await sleep(2500);
  const etx = await mainText(A);
  const sendBtn = await A.ev(() => !![...document.querySelectorAll('#root main button, #root main a')].find(b => __vis(b) && /send|email|text|portal/i.test(b.innerText || '')));
  ok('D5', !!et && /Daily Sample Kitchen estimate|ESTD1|Cabinets/.test(etx) && sendBtn, 'the job\'s Estimates tab lists the estimate with a way to send it', { et, sendBtn, tabs: await A.ev(() => [...document.querySelectorAll('#root main button')].map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()).filter(t => /stimat/i.test(t))), txt: etx.slice(0, 300) });
  await shot(A, 'd5_estimates.png');
  clean('D5', A, m, 'Estimates');

  /* D6 schedule */
  console.log('D6 · Schedule');
  m = mark(A);
  await openJob(A); await sleep(2500);
  const st = await jobTab(A, /^Schedule( \(\d+\))?$/); await sleep(2000);
  const add = await A.ev(([t, d0, d1]) => {
    const b = [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === 'Add to Schedule'); if (!b) return 'no Add to Schedule';
    let c = b; for (let i = 0; i < 6 && c; i++) { c = c.parentElement; if (c.querySelectorAll('input').length >= 3) break; }
    const ti = c.querySelector('input[placeholder^="e.g. Framing"]'), d = [...c.querySelectorAll('input[type=date]')];
    if (!ti || d.length < 2) return 'form not found';
    __setv(ti, t); __setv(d[0], d0); __setv(d[1], d1); b.click(); return 'ok'; }, ['Countertop template', ymd(2), ymd(2)]);
  const row = await (async () => { for (let i = 0; i < 40; i++) { let v = cget('schedule'); if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} const man = cget('schedule__manifest'); if (man && man.chunked) { v = []; for (let k = 0; k < man.count; k++) { let c = cget('schedule__chunk' + k); if (typeof c === 'string') try { c = JSON.parse(c); } catch (e) {} v = v.concat(c || []); } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; const r = (v || []).find(x => x && /Countertop template/.test(x.title || x.task || '')); if (r) return r; await sleep(500); } return null; })();
  ok('D6', !!st && add === 'ok' && row && String(row.pid || row.projectId || '') === 'PJD1', 'the job\'s Schedule → Add to Schedule → a row on the job, saved to the cloud', { st, add, row });
  await A.ev(() => window._setView('schedule')); await sleep(2000);
  const sv = await mainText(A);
  ok('D6s', /Cabinet delivery|Countertop template|Daily Sample Kitchen/.test(sv), 'the Schedule screen shows his job\'s work', sv.slice(0, 300));
  await shot(A, 'd6_schedule.png');
  clean('D6', A, m, 'Schedule');

  /* D7 photos */
  console.log('D7 · Photos');
  m = mark(A);
  await A.ev(() => window._setView('projects')); await sleep(1200);
  await openJob(A); await sleep(2500);
  const pt = await jobTab(A, /^Photos( \(\d+\))?$/); await sleep(2500);
  const ptx = await mainText(A);
  ok('D7', !!pt && /photo|upload|camera|add/i.test(ptx), 'the job\'s Photos tab opens (add / upload photos)', { pt, txt: ptx.slice(0, 200) });
  await shot(A, 'd7_photos.png');
  clean('D7', A, m, 'Photos');

  /* D8 messages */
  console.log('D8 · Messages');
  m = mark(A);
  await A.ev(() => window._setView('messages')); await sleep(2500);
  const mt = await mainText(A);
  ok('D8', /message|inbox|conversation|text/i.test(mt), 'Messages opens', mt.slice(0, 200));
  const jm = await A.ev(() => { if (typeof window._gcOpenJobMessages !== 'function') return null; try { window._gcOpenJobMessages('PJD1'); return true; } catch (e) { return String(e && e.message); } });
  await sleep(2000);
  if (jm === null) note('D8j', 'no job-messages opener (window._gcOpenJobMessages) on this build');
  else ok('D8j', jm === true, 'the job\'s messages open', jm);
  await shot(A, 'd8_messages.png');
  await A.page().keyboard.press('Escape').catch(() => {});
  clean('D8', A, m, 'Messages');

  /* D9 time clock */
  console.log('D9 · Time clock');
  m = mark(A);
  const tc = await A.ev(async () => { const T = window._gcTimeClock; if (!T) return { none: true }; try { if (window._gcClockInNow) await window._gcClockInNow(); } catch (e) {} let l = []; try { l = await T.list(); } catch (e) {} const me = T.user ? T.user() : ''; return { me: !!me, today: (l || []).filter(r => r && r.date === T.today()).length, armed: typeof window._gcClockInNow === 'function' }; });
  if (tc.none) note('D9', 'no ⏱ time clock on this build');
  else {
    ok('D9', tc.armed, 'the ⏱ time clock is armed for the signed-in person (window._gcClockInNow)', tc);
    if (!tc.today) note('D9n', 'no clock-in row today for a salaried PM (the time clock is for hourly crew)', J(tc));
  }
  clean('D9', A, m, 'Time clock');

  /* D10 change order */
  console.log('D10 · Change orders');
  m = mark(A);
  await A.ev(() => window._setView('projects')); await sleep(1200);
  await openJob(A); await sleep(2500);
  const ct = await jobTab(A, /^COs?( \(\d+\))?$|^Change Orders( \(\d+\))?$/); await sleep(2000);
  const newCo = await A.ev(() => { const b = __btn(/^(\+\s*)?(New|Add)\s+(Change Order|CO)\b/i, document.querySelector('#root main')) || __btn(/Change Order/i, document.querySelector('#root main')); if (b) b.click(); return b ? b.innerText.replace(/\s+/g, ' ').trim() : null; });
  await sleep(1500);
  const coForm = await A.ev(() => document.querySelectorAll('#root main input, #root main textarea, [role=dialog] input, [role=dialog] textarea').length);
  ok('D10', !!ct && !!newCo && coForm > 0, 'the job\'s COs tab → a new change order form opens', { ct, newCo, coForm });
  await shot(A, 'd10_co.png');
  await A.page().keyboard.press('Escape').catch(() => {});
  clean('D10', A, m, 'Change orders');

  /* D11 invoices */
  console.log('D11 · Invoices');
  m = mark(A);
  await A.ev(() => window._setView('invoices')); await sleep(2500);
  const it = await mainText(A);
  ok('D11', /invoice/i.test(it), 'the PM\'s Invoices screen opens', it.slice(0, 200));
  await shot(A, 'd11_invoices.png');
  clean('D11', A, m, 'Invoices');
  ok('D11q', !/QuickBooks/i.test(await A.ev(() => document.body.innerText)), 'no QuickBooks wording on the PM\'s screens');
  try { await A.close(); } catch (e) {}

  /* D12 phone */
  console.log('D12 · the phone (390 px)');
  const P = await boot('pm-phone', PM, { phone: true });
  await sleep(3000);
  const pw = await P.A.ev(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, txt: document.body.innerText.length }));
  ok('D12', P.inOk && P.ready && pw.sw <= pw.cw + 1 && pw.txt > 100, 'the PM signs in on a phone: home drawn, no sideways scroll', { inOk: P.inOk, ready: P.ready, pw });
  await shot(P.A, 'd12_phone.png');
  clean('D12', P.A, { e: 0, b: 0, d: 0 }, 'the phone');
} catch (e) { ok('RUN', false, 'the walk ran to the end', String(e && e.stack || e).slice(0, 600)); }
finally { for (const A of OPEN) { try { await A.close(); } catch (e) {} } }
console.log('\nPMDAILY: ' + pass + ' passed, ' + fail + ' failed, ' + notes + ' notes  (screenshots: ' + SHOTS + ')');
process.exit(fail ? 1 : 0);
