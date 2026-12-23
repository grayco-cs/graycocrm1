// test_ROLEDAY.mjs <repo> [shot-dir] — patch ROLEDAY2 (owner 12/18: "Everyone having roles and jobs and everything flows automatic and
// paperwork is easy … simple for us to use and people to use"). A role-by-role FULL DAY on the offline harness (made-up people, leads,
// jobs and money only; nothing leaves this computer; never live data). Signed in by ROLE (a Project Manager, the Office, an Admin, a
// brand-new PM), never by a name. Every step prints one line:
//   PASS      it works
//   BROKEN    an error, a dead button or wrong data (counted as a failure)
//   FRICTION  it works, but the person re-types data the CRM has, hunts for the next step, takes more than ~3 taps for a common
//             action, reads unclear words, or the layout breaks at phone width (390 px)
//   NOTE      something to know (another branch owns it, or it is a proposal)
// Sections:
//   PM      My day → his lead → 📞 call → 📅 appointment → 📐 estimate (prefilled) → 💾 save → official save (no portal post) →
//           🚀 convert to job → 📤 Send → 📲 Text (PDF + portal link) → the customer signs (portal, simulated) → the job is sold →
//           schedule item, daily log, photos, change order → invoice → payment status → closeout
//   OFFICE  🙋 Unclaimed leads → assign a PM → what is due today → a new invoice → record a payment → payroll review → supplier bills
//   NEWHIRE an admin adds a PM (name, phone, e-mail, role) → his first sign-in with nothing yet (every screen says what to do next) →
//           only his own work (+ 🙋 Unclaimed leads) with the storage switches OFF and ON → his first lead → 🚀 Getting started card
//   PHONE   the main screens at 390 px: no sideways scroll; screenshots at 390 and 1280 px of each main screen
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_ROLEDAY.mjs <repo> [shot-dir]
//        RD_ONLY=PM|OFFICE|NEWHIRE|PHONE (comma list) runs some sections
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || process.env.ROLEDAY_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/roleday_shots';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, cget, waitFor } = H;
const Q = require(path.join(REPO, 'netlify/functions/_lib/leadqueue.js'));
const ONLY = process.env.RD_ONLY ? process.env.RD_ONLY.split(',') : null;
const run = s => !ONLY || ONLY.indexOf(s) >= 0;

/* ── the report ── */
const ROWS = []; const SHOTLIST = [];
const J = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };
function rec(kind, sec, id, what, why){
  ROWS.push({ kind, sec, id, what, why });
  console.log(kind.padEnd(8) + ' ' + (sec + ' ' + id).padEnd(12) + ' ' + what + (why !== undefined && kind !== 'PASS' ? '  — ' + String(typeof why === 'string' ? why : J(why)).slice(0, 700) : ''));
}
/* ok: PASS or BROKEN; fr: PASS or FRICTION (it works, but not smoothly) */
const ok = (sec, id, c, what, why) => rec(c ? 'PASS' : 'BROKEN', sec, id, what, why);
const fr = (sec, id, c, what, why) => rec(c ? 'PASS' : 'FRICTION', sec, id, what, why);
const note = (sec, id, what, why) => rec('NOTE', sec, id, what, why);

/* ── made-up people (by ROLE) ── */
const AC = H.ACCOUNTS, mailOf = f => Object.keys(AC).find(e => f(AC[e]));
const ADMIN = mailOf(a => a.id === 'u-wesley'), OFFICE = mailOf(a => a.role === 'office'), PM = mailOf(a => a.id === 'u-pm');
const NEWPM = mailOf(a => a.id === 'u-crew');   /* a made-up harness login, used here as the brand-new PM the admin adds */
const NEWNAME = 'Casey Newhire', OTHER = 'Lee Otherpm';
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const TODAY = ymd(0);
const OTHER_CONTRACT = 55555;
let USERS;
function world(){
  H.resetCloud();
  H.SS.on = false; H.SS.writeback = false; H.SS.scope2d = false; H.SS.staff = {};
  USERS = [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
    { id: 'u3', name: 'Office Demo', email: OFFICE, role: 'Office', active: true },
    { id: 'u5', name: 'Demo PM', email: PM, role: 'Project Manager', active: true, payType: 'salary', phone: '9015550150', startDate: '2025-03-01' },
    { id: 'u6', name: OTHER, role: 'Project Manager', active: true, payType: 'salary', phone: '9015550151', startDate: '2024-05-01' }];
  cset('users', USERS);
  cset('customers', [{ id: 'CU1', name: 'Pat Sample', phone: '(901) 555-0112', address: '12 Sample Ave, Cordova, TN 38016', createdAt: ago(48) }]);
  cset('leads', [
    { id: 'LMY1', name: 'Mine Sample Porch', client: 'Pat Sample', phone: '(901) 555-0112', address: '12 Sample Ave, Cordova, TN 38016', source: 'Referral', stage: 'New Lead', pm: 'Demo PM', assignedTo: 'Demo PM', type: 'Residential Reno', createdAt: ago(5), updatedAt: ago(5) },
    { id: 'LOTH', name: 'Other Sample Deck', client: 'Lou Sample', phone: '(901) 555-0130', address: '30 Sample Ln, Memphis, TN 38104', source: 'Referral', stage: 'Contacted', pm: OTHER, assignedTo: OTHER, createdAt: ago(30), updatedAt: ago(20) },
    { id: 'LNEW', name: 'Fresh Sample Fence', client: 'Dee Sample', phone: '(901) 555-0140', address: '40 Sample Ct, Bartlett, TN 38133', source: 'Website', origin: 'website', websiteLead: true, stage: 'New Lead', type: 'Residential Reno', createdAt: ago(2), updatedAt: ago(2) }]);
  cset('projects', [
    { id: 'PJD1', autoPO: 'R7101', name: 'Daily Sample Kitchen', client: 'Kim Sample', clientPhone: '(901) 555-0113', address: '21 Sample Rd, Memphis, TN 38103', pm: 'Demo PM', super: 'Demo PM', status: 'active', contract: 22222, contractSigned: true, type: 'Residential Reno', startDate: ymd(-20), createdAt: ago(240), updatedAt: ago(24) },
    { id: 'POTH', autoPO: 'R7102', name: 'Other Sample Bath', client: 'Lou Sample', address: '30 Sample Ln, Memphis, TN 38104', pm: OTHER, status: 'active', contract: OTHER_CONTRACT, contractSigned: true, type: 'Residential Reno', createdAt: ago(300), updatedAt: ago(30) }]);
  cset('estimates', [{ id: 'EOTH', name: 'Other Sample Bath estimate', pid: 'POTH', status: 'Won', totalCharge: OTHER_CONTRACT, totalCost: 40000, author: OTHER, lines: [{ id: 'l1', cat: 'Tile & Bath', desc: 'Tile', qty: 1, cost: 40000, charge: OTHER_CONTRACT }], createdAt: ago(300) }]);
  cset('invs', [{ id: 'INVD1', pid: 'PJD1', po: 'R7101', project: 'Daily Sample Kitchen', client: 'Kim Sample', type: 'Draw 1', num: 'R7101-1', amount: 6000, status: 'Sent', date: ymd(-15), sentAt: ago(15 * 24), due: TODAY, dueDate: TODAY, createdAt: ago(15 * 24) }]);
  cset('schedule', [{ id: 'SCD1', pid: 'PJD1', title: 'Cabinet delivery', start: TODAY, end: TODAY, date: TODAY, assignee: 'Demo PM', scope: 'job', addedAt: ago(48) }]);
  cset('timesheets', [{ id: 'TS1', user: 'Demo Crew', userEmail: '', date: ymd(-1), hours: 8, pid: 'PJD1', status: 'submitted' }]);
  cset('vendors', [{ id: 'V1', name: 'Demo Lumber Supply', type: 'Supplier', isSupplier: true }]);
  cset('expenses', [{ id: 'EXB1', vendor: 'Demo Lumber Supply', amount: 812.5, date: ymd(-3), due: ymd(4), pid: 'PJD1', kind: 'bill', supplierBill: true, status: 'open', cat: 'Materials', desc: 'Lumber (sample bill)' }]);
  ['punch', 'projectDocs', 'dailyLogs', 'changeOrders', 'cos', 'subs'].forEach(k => cset(k, []));
  cset('gc_automation_pause', { on: false });
}
function cloudArr(k){
  let v = cget(k);
  const man = cget(k + '__manifest'); if (man && man.chunked) { v = []; for (let i = 0; i < man.count; i++) { let c = cget(k + '__chunk' + i); if (typeof c === 'string') try { c = JSON.parse(c); } catch (e) {} v = v.concat(c || []); } }
  if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {}
  if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v;
  return Array.isArray(v) ? v : [];
}
async function cloudWait(k, f, ms){ const t0 = Date.now(); while (Date.now() - t0 < (ms || 20000)) { const r = cloudArr(k).filter(f); if (r.length) return r; await sleep(500); } return []; }

/* ── the server side the steps reach (fakes; recorded; no text, e-mail or call ever leaves) ── */
const FN = [];
let INBOX = []; let LOCK = Promise.resolve();
function queueReset(){ INBOX = [{ id: 'LI-q1', leadId: 'LEADIN-q1', title: 'Gutter repair', source: 'Website', origin: 'website', websiteLead: true, type: 'Residential', status: 'imported', receivedAt: ago(3), city: 'Cordova', state: 'TN', contact: { name: 'Quinn Sample Gutter', phone: '9015550160' }, leadExtra: { service: 'Gutters' }, lq: { officeAt: ago(3), queuedAt: ago(2) } }]; }
const deps = () => ({ kvGet: async () => JSON.parse(JSON.stringify(INBOX)), cfgGet: async () => null,
  kvCas: (k, fn) => (LOCK = LOCK.then(async () => { const c = JSON.parse(JSON.stringify(INBOX)); const o = fn(c); if (o !== undefined) INBOX = o; return { ok: true }; })),
  now: () => Date.now(), crmLeads: [], people: async () => ({ users: cloudArr('users'), staff: [] }), bell: async () => ({ added: [] }), officeTodo: async () => ({}), tasksDone: async () => true });
const WHO = {};   /* computer name → e-mail */
H.onFn('bid-inbox', async ({ query, body, method, A }) => {
  if (!query.leadqueue) return { ok: true, items: [] };
  const me = WHO[A && A.name] || PM;
  if (method === 'GET') return Q.view(deps(), me);
  if (body && body.op === 'take') { const r = await Q.take(deps(), body.id, me); return r.ok ? r : { status: r.code || 400, body: r }; }
  return { ok: true };
});
H.onFn('automations', async ({ body }) => (body && body.op === 'leadqueue') ? { ok: true, admin: false, cfg: Q.cleanCfg(null), def: Q.DEF } : { ok: true });
H.onFn('texts', ({ query, body, A }) => { FN.push({ fn: 'texts', q: query, body, who: A && A.name });
  if (query && query.status) return { ok: true, ready: true, paused: true, number: '(901) 555-0100' };
  if (query && query.estsend) return body && body.pdf && body.pdf.ref ? { ok: true, estSend: true, mms: true, portal: true, id: 'SM1', sent: { id: 'es_t1', version: 1 } } : { status: 409, body: { ok: false, blocked: true, error: 'no pdf' } };
  return { ok: true }; });
H.onFn('send-email', ({ body, A }) => { FN.push({ fn: 'send-email', body, who: A && A.name }); return { ok: true, held: true }; });
H.onFn('portal-sign', ({ body, A }) => { FN.push({ fn: 'portal-sign', body, who: A && A.name }); return { ok: true, id: 'sr' + FN.length }; });
H.onFn('portal', ({ body, A }) => { FN.push({ fn: 'portal', body, who: A && A.name }); return { ok: true }; });
H.onFn('lead-mail', () => ({ ok: true, address: 'lead+x@in.example.test', entries: [] }));
H.onFn('bid-hub', x => (x.method === 'POST' ? { ok: true, jobId: 'BJ1', created: true, files: 0, notCopied: [] } : { ok: true, jobs: [], subs: [], bids: [], me: { email: '', admin: false } }));

/* ── the browser ── */
const NOLINK = `document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"]'); if (a) { e.preventDefault(); (window.__taps = window.__taps || []).push(a.getAttribute('href')); } }, true);`;
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const SEEN = `try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {}`;
const SWI = sw => `try { localStorage.setItem('gc_storage_sw', ${JSON.stringify(JSON.stringify(sw || {}))}); } catch (e) {}`;
const NOISE = /ResizeObserver|Failed to fetch|NetworkError|Load failed|AbortError|net::ERR|held: this copy/i;
const SETV = `window.__setv = (e, v) => { const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value'); d.set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  window.__vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  window.__byLabel = (txt, root) => { const L = [...(root || document).querySelectorAll('label, div, span')].filter(x => __vis(x) && x.children.length <= 3 && new RegExp('^\\\\s*' + txt, 'i').test((x.innerText || '').trim())); for (const l of L) { const i = l.querySelector('input,select,textarea') || (l.nextElementSibling && l.nextElementSibling.matches && l.nextElementSibling.matches('input,select,textarea') ? l.nextElementSibling : null) || (l.parentElement && l.parentElement.querySelector('input,select,textarea')); if (i && __vis(i)) return i; } return null; };`;
/* the PDF maker on the offline harness: the html2pdf and jsPDF libraries from the local copies (the same files the CRM loads), and a plain SHA-256 when
   crypto.subtle is missing (app.local is not a secure context) — taken word for word from test_ESTSEND.mjs */
const LB = await import(pathToFileURL(path.join(REPO, 'tools/tests/lib/slice1/libs.mjs')).href);
const PAGE_SHA = (fs.readFileSync(path.join(REPO, 'tools/tests/test_ESTSEND.mjs'), 'utf8').match(/const PAGE_SHA = `([\s\S]*?)`;/) || [])[1] || '';
const OPEN = [];
async function boot(who, email, o){
  o = o || {};
  const A = await H.computer(who, Object.assign({ build: REPO, init: [NOLINK, NOWRONG, PAGE_SHA, SETV].concat(o.fresh ? [] : [SEEN]).concat(o.sw ? [SWI(o.sw)] : []) }, o.phone ? { mobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1280, height: 900 } }));
  OPEN.push(A); WHO[who] = email;
  await A.ctx.route(u => /html2pdf/.test(u), r => r.fulfill({ path: LB.lib('html2pdf.js/dist/html2pdf.bundle.min.js'), contentType: 'text/javascript' }));
  await A.ctx.route(u => /jspdf\.umd\.min\.js/.test(u), r => r.fulfill({ path: LB.lib('jspdf/dist/jspdf.umd.min.js'), contentType: 'text/javascript' }));
  const inOk = await H.signIn(A, email, 30000);
  const ready = await waitFor(A, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 3), null, 120000);
  await A.ev(SETV); await sleep(2500);
  return { A, inOk, ready: !!ready };
}
async function close(A){ try { await A.close(); } catch (e) {} const i = OPEN.indexOf(A); if (i >= 0) OPEN.splice(i, 1); }
const errsOf = (A, from) => A.errs.slice(from || 0).filter(e => !NOISE.test(e));
async function shot(A, name){
  const f = path.join(SHOTS, name + '.png');
  try { await A.page().screenshot({ path: f }); SHOTLIST.push(f); } catch (e) { SHOTLIST.push(f + ' (failed: ' + String(e.message).slice(0, 60) + ')'); }
  return f;
}
/* both widths of the same screen: 1280 px, then 390 px (the same page, resized), then back */
const NAVTXT = A => A.ev(() => [...document.querySelectorAll('nav button, aside button, nav a, aside a')].filter(b => b.getClientRects().length).map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean));
const PMHIDE = /Marketing|RoofScout|Cordova Club|Gmail|Business Brain|Products|Large Job CRMs/;
async function shots2(A, name){ await shot(A, name + '_1280'); await A.page().setViewportSize({ width: 390, height: 844 }); await sleep(900); const w = await A.ev(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); await shot(A, name + '_390'); await A.page().setViewportSize({ width: 1280, height: 900 }); await sleep(500); return w; }
const mainText = A => A.ev(() => ((document.querySelector('#root main') || document.body).innerText || '').replace(/\s+/g, ' '));
const bodyText = A => A.ev(() => (document.body.innerText || '').replace(/\s+/g, ' '));
const view = async (A, v) => { await A.ev(v => window._setView(v), v); await sleep(2200); };
/* a REAL mouse tap on a visible button / link whose words match rx (the last one, or the first with first=true); null when none */
async function tap(A, rx, root, first){
  const t = await A.ev(([src, fl, r, f]) => { document.querySelectorAll('[data-rd-tap]').forEach(e => e.removeAttribute('data-rd-tap')); const rx = new RegExp(src, fl); const base = r ? document.querySelector(r) : document; if (!base) return null;
    let l = [...base.querySelectorAll('button, [role=button], a, summary')].filter(b => __vis(b) && rx.test((b.innerText || b.textContent || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()));
    if (!l.length) l = [...base.querySelectorAll('*')].filter(e => e.children.length < 3 && __vis(e) && (e.innerText || '').length < 200 && rx.test((e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim()));
    const b = f ? l[0] : l.pop(); if (!b) return null; b.setAttribute('data-rd-tap', '1'); return (b.innerText || b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60); }, [rx.source, rx.flags, root || null, !!first]);
  if (!t) return null;
  try { await A.page().click('[data-rd-tap]', { timeout: 6000 }); } catch (e) { try { await A.ev(() => document.querySelector('[data-rd-tap]').click()); } catch (x) { return null; } }
  return t;
}
const leadIn = (A, id) => A.ev(id => { let L = null; try { window._setLeads(p => { L = p; return p; }); } catch (e) {} const l = (L || window._crm.leads || []).find(x => x && x.id === id); return l ? JSON.parse(JSON.stringify(l)) : null; }, id);
const projOf = (A, f) => A.ev(f => (window._crm.projects || []).filter(p => p && new RegExp(f).test(p.name || '')).map(p => JSON.parse(JSON.stringify(p))), f);
const openJob = (A, id) => A.ev(id => { const j = (window._crm.projects || []).find(p => p.id === id); if (j && typeof window._openJobDetail === 'function') { window._openJobDetail(j); return true; } return false; }, id);
const jobTab = (A, rx) => A.ev(src => { const rx = new RegExp(src); const b = [...document.querySelectorAll('#root main button')].find(x => __vis(x) && rx.test((x.innerText || '').replace(/\s+/g, ' ').trim())); if (b) b.click(); return b ? b.innerText.replace(/\s+/g, ' ').trim() : null; }, rx.source);
const sideways = A => A.ev(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/* ═══════════════════════════════ PM ═══════════════════════════════ */
let JOBID = null, ESTID = null;
async function pmDay(){
  console.log('\n══ PM — a Project Manager\'s full day (desktop 1280 px) ══');
  world(); queueReset();
  const { A, inOk, ready } = await boot('pm', PM);
  ok('PM', '0', inOk && ready, 'the PM signs in; the CRM opens as him');
  let e0 = A.errs.length;

  /* 1 My day */
  await waitFor(A, () => !!(window._gcMyDay && window._gcMyDay.eligible), null, 25000);
  const md = await A.ev(() => { const M = window._gcMyDay; if (!M) return { none: true }; let jobs = []; try { jobs = M.myJobs().map(j => j.id); } catch (e) {} try { M.open(); } catch (e) { return { err: String(e && e.message) }; } return { el: M.eligible(), jobs }; });
  const mdBox = await waitFor(A, () => { const o = document.getElementById('gc-md'); return o && __vis(o) ? o.innerText.replace(/\s+/g, ' ').slice(0, 400) : null; }, null, 12000);
  ok('PM', '1', !md.none && md.el && md.jobs.indexOf('PJD1') > -1 && /Daily Sample Kitchen/.test(mdBox || ''), '📋 My day opens with his job and today\'s log', { md, mdBox });
  fr('PM', '1b', /Estimate|appointment|lead/i.test(mdBox || ''), '📋 My day also shows today\'s appointments / leads (one place to start the day)', 'My day shows only the job daily log, approvals and procedures; appointments live on the Dashboard "My schedule" and leads on ◈ Leads');
  const mdw = await shots2(A, 'pm01_myday');
  fr('PM', '1p', mdw.sw <= mdw.cw + 1, '📋 My day fits a 390 px phone (no sideways scroll)', mdw);
  await A.ev(() => { try { window._gcMyDay.close(); } catch (e) {} });

  /* 2 his assigned lead */
  await view(A, 'leads');
  await waitFor(A, () => /Mine Sample Porch/.test(document.body.innerText), null, 20000);
  const lt = await mainText(A);
  ok('PM', '2', /Mine Sample Porch/.test(lt) && !/Other Sample Deck/.test(lt), 'Leads: his assigned lead is listed (another PM\'s lead is not)', lt.slice(0, 300));
  await shots2(A, 'pm02_leads');
  const opened = await tap(A, /^🎁?\s*Mine Sample Porch$/, '#root main') || await tap(A, /Mine Sample Porch/, '#root main');
  await sleep(2200);
  /* lead page (owner 12/23): Set appointment is out, Start estimate is in a section that opens with one tap */
  const openEst = () => A.ev(() => { const b = [...document.querySelectorAll('#gcl-drawer button,#gcl-drawer a')].find(x => /Start estimate/.test(x.textContent)), g = b && b.closest('[data-lpg]'); if (g && window._gcLeadPage) window._gcLeadPage.show(g.getAttribute('data-lpg')); return !!b; });
  const dr0 = await A.ev(() => /Set appointment/.test(document.body.innerText)); await openEst(); await sleep(400);
  const dr = dr0 && await A.ev(() => /Start estimate/.test(document.body.innerText));
  ok('PM', '2b', !!opened && dr, 'one tap on the lead opens it with 📞 Call · 📅 Set appointment · 📐 Start estimate', { opened, dr });
  await shots2(A, 'pm02_lead_open');

  /* 3 call (tap-to-call) */
  const c1 = await tap(A, /^📞 Call$/); await sleep(700);
  let taps = await A.ev(() => window.__taps || []);
  let menu = false;
  if (!taps.length) { menu = await A.ev(() => /Text from GrayCo number/.test(document.body.innerText)); await tap(A, /^📞 Call$/); await sleep(700); taps = await A.ev(() => window.__taps || []); }
  const lc = await leadIn(A, 'LMY1');
  ok('PM', '3', taps.some(t => t.replace(/\D/g, '') === '9015550112') && (lc.activity || []).some(a => a.type === 'call'), '📞 Call dials the lead\'s number (tel:) and logs the call on the lead', { c1, taps, act: (lc.activity || []).map(a => a.type) });
  fr('PM', '3b', !menu, '📞 Call dials in one tap', menu ? 'a second small menu (📞 Call / 💬 Text from GrayCo number / 📋 Copy) opens first: two taps to call' : '');
  await A.page().keyboard.press('Escape').catch(() => {}); await A.page().mouse.click(5, 450).catch(() => {}); await sleep(400);
  const menuLeft = await A.ev(() => [...document.querySelectorAll('button, a')].some(b => __vis(b) && /^📋 Copy$/.test((b.innerText || '').trim())));
  ok('PM', '3c', !menuLeft, 'the call menu closes when you tap elsewhere (it does not sit over the next window)', menuLeft ? 'the 📞 / 💬 / 📋 menu is still open' : '');

  /* 4 appointment */
  if (!(await A.ev(() => /Set appointment/.test(document.body.innerText)))) { await view(A, 'leads'); await tap(A, /Mine Sample Porch/, '#root main'); await sleep(2000); }
  const ap1 = await tap(A, /Set appointment/); await sleep(1500);
  const apF = await A.ev(() => [...document.querySelectorAll('input[type=date], input[type=time]')].filter(__vis).map(i => i.value));
  await shot(A, 'pm04_appointment_1280');
  const ap2 = await tap(A, /Save the appointment/); await sleep(2500);
  const lc2 = await leadIn(A, 'LMY1');
  const sch = cloudArr('schedule').filter(x => x && x.leadId === 'LMY1');
  ok('PM', '4', !!ap1 && !!ap2 && !!lc2.apptDate && sch.length === 1 && /Demo PM/.test(sch[0].assignee || ''), '📅 Set appointment → day + time prefilled → Save: on his schedule and on the lead', { apF, appt: lc2.apptDate, sch: sch.map(x => [x.title, x.date, x.time, x.assignee]) });
  fr('PM', '4b', apF.length >= 2 && apF.every(Boolean), 'the appointment form comes prefilled (tomorrow, 10:00) — 3 taps total', apF);

  /* 5 estimate: Start estimate prefilled */
  await openEst(); await sleep(400);
  const st = await tap(A, /Start estimate/);
  /* QELINES (owner 12/22): the estimate opens as the simple one (template + lines); it used to be the full builder */
  const Q = '#gc-qe ', bOpen = await waitFor(A, () => { const n = document.querySelector('#gc-qe [data-qe-o="project"]'); return n && __vis(n) ? true : null; }, null, 30000);
  await sleep(1800);
  await tap(A, /^Later$/);
  const pre = await A.ev(() => { const g = k => (document.querySelector('#gc-qe [data-qe-o="' + k + '"]') || {}).value || ''; const c = (window._gcQuickEst.state().cur || {}); return { name: g('project'), client: g('to'), addr: g('location'), lead: c.leadId }; });
  ok('PM', '5', !!st && !!bOpen && /Mine Sample Porch/.test(pre.name) && /Pat Sample/.test(pre.client) && /Cordova/.test(pre.addr), '📐 Start estimate opens the estimate with the lead\'s name, customer and address', pre);
  ok('PM', '5b', pre.lead === 'LMY1', 'the estimate is linked to the lead', pre);
  await shots2(A, 'pm05_estimate');

  /* 6 a line → 💾 Save */
  const sv = {}; { const P = A.page(); await P.click(Q + '[data-qe-lt="0:0"]'); await P.keyboard.type('Replace porch boards (sample)'); await sleep(300);
    await P.fill(Q + '[data-qe-price="0"]', '1800'); await sleep(200); await P.click(Q + '[data-qe="save"]'); sv.saved = await waitFor(A, () => /Saved ✓/.test((document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent || '') || null, null, 12000); sv.msg = await A.ev(() => (document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent); }
  const estC = await cloudWait('estimates', e => e && /Mine Sample Porch/.test(e.name || '') && !e._isDraft, 25000);
  ESTID = estC[0] && estC[0].id;
  if (!ESTID) sv.after = await A.ev(() => ({ msg: (document.getElementById('save-msg') || {}).textContent, local: (typeof estimates !== 'undefined' ? estimates : []).filter(e => e && /Porch/.test(e.name || '')).map(e => [e.id, e._isDraft, e.leadId]), errs: (window.__gcErrs || []).slice(-3) }));
  ok('PM', '6', !!ESTID && estC[0].leadId === 'LMY1', 'a line → 💾 Save: the estimate is saved, linked to the lead, in the cloud', { sv, est: estC.map(e => [e.id, e.leadId, e.pid, e.status, e.clientPhone]) });
  fr('PM', '6b', !!(estC[0] && String(estC[0].clientPhone || estC[0].phone || '').replace(/\D/g, '') === '9015550112'), 'the saved estimate carries the customer\'s phone (the text send needs it)', estC[0] && { clientPhone: estC[0].clientPhone, phone: estC[0].phone });

  /* 7 official save: the proposal maker after the quiet minutes → never posts to the portal */
  const f7 = FN.length;
  const off = await A.ev(async id => { const E = window._gcEstin; if (!E || !E.process) return { none: true };
    window._gcPause = { state: () => ({ paused: false }) }; const g0 = window._gcAutoGate; window._gcAutoGate = (k, d, a) => k === 'proposal_maker' ? true : (g0 ? g0(k, d, a) : false);
    const e = (window._gcEstimatesState || window._crm.estimates || []).find(x => x.id === id); if (!e) { window._gcAutoGate = g0; return { noEst: true }; }
    let r; try { r = await E.process(e, false); } catch (x) { r = { err: String(x && x.message) }; } window._gcAutoGate = g0; return { r: r && (r.state || r.err || r) }; }, ESTID);
  await sleep(1500);
  const posts = FN.slice(f7).filter(x => (x.fn === 'portal-sign' && x.body && x.body.action === 'request') || (x.fn === 'portal' && x.body && x.body.action === 'gate') || (x.fn === 'texts' && x.q && x.q.estsend) || x.fn === 'send-email');
  if (off.none) note('PM', '7', 'no proposal maker (_gcEstin.process) on this build');
  else ok('PM', '7', !off.noEst && posts.length === 0, 'saved as official (the proposal maker ran): nothing posted to the portal, nothing texted or e-mailed', { off, posts: posts.map(x => x.fn) });

  /* 8 send needs a job? */
  const s0 = await A.ev(id => { const P = window._gcEstPdf; if (!P) return 'none'; try { P._S.busy = false; P.openSend(id); } catch (e) { return 'err ' + e.message; } return 'ok'; }, ESTID);
  await sleep(2500);
  const sendUi = await A.ev(() => ({ send: !!document.getElementById('gc-estpdf-send'), prof: !!document.getElementById('gc-estpdf-prof'), toast: (document.body.innerText.match(/(job|link|portal)[^\n]{0,120}/i) || [''])[0] }));
  note('PM', '8a', '📤 Send on a lead-only estimate (no job yet): ' + (sendUi.send ? 'the send sheet opens' : sendUi.prof ? 'the customer profile form opens first' : 'no send sheet'), J({ s0, sendUi }));
  await A.ev(() => { ['gc-estpdf-send', 'gc-estpdf-prof'].forEach(id => { const o = document.getElementById(id); if (o) o.remove(); }); });

  /* 9 the lead → a job (🚀 Convert to job → Launch Job) */
  await A.ev(() => { const b = [...document.querySelectorAll('#gc-qe button')].find(x => /Back$/.test(x.textContent.trim())); if (b) b.click(); }); await sleep(500);
  try { await A.ev(() => { if (typeof closeEstBuilder === 'function') closeEstBuilder(); }); } catch (e) {}
  await view(A, 'leads');
  await A.ev(() => { try { window._gcLeadsHub.close && window._gcLeadsHub.close(); } catch (e) {} try { window._gcLeadsHub.open('LMY1'); } catch (e) {} }); await sleep(1800);
  await A.ev(() => window._gcLeadPage && window._gcLeadPage.show('status')); await sleep(300);
  const won = await tap(A, /^🏆 Won$/); await sleep(1500);
  await shot(A, 'pm09_won_1280');   /* Convert to job must be in view without opening a section */
  await A.ev(() => { const b = document.querySelector('[data-d="convert"]'); const d = b && b.closest('details'); if (d && !d.open) d.querySelector('summary').click(); });
  await sleep(500);
  let cv = await tap(A, /Convert to job/);
  const gcai = await waitFor(A, () => !!document.querySelector('.gcai'), null, 5000);
  let typed = [];
  if (gcai) {
    await A.page().locator('.gcai [data-gcai-kind="homeowner"]').first().click().catch(() => {}); await sleep(400);
    for (const [f, v] of [['first', 'Pat'], ['last', 'Sample'], ['phone', '901-555-0112'], ['street', '12 Sample Ave'], ['city', 'Cordova'], ['state', 'TN'], ['zip', '38016']]) { const l = A.page().locator('.gcai input[data-gcai-f="' + f + '"]').first(); if (await l.count()) { const v0 = await l.inputValue(); if (!v0) { typed.push(f); await l.fill(v); } } }
    const tsel = A.page().locator('.gcai select[data-gcai-f="trade"]').first(); if (await tsel.count()) await tsel.selectOption({ index: 1 }).catch(() => {});
    await shot(A, 'pm09_before_you_book_1280');
    await tap(A, /Convert to job/);
  }
  const lj = await waitFor(A, () => [...document.querySelectorAll('#root main button')].some(b => /Next → Review/.test(b.innerText)), null, 15000);
  if (lj) { await A.page().getByRole('button', { name: /Next → Review/ }).click().catch(() => {}); await sleep(1500); await A.ev(() => { const b = [...document.querySelectorAll('#root main button')].find(b => __vis(b) && /Launch Job — Create Everything/.test(b.innerText)); if (b) b.click(); }); }
  const job = await waitFor(A, () => (window._crm.projects || []).filter(p => /Mine Sample Porch|Pat Sample/.test((p.name || '') + ' ' + (p.client || '')) && p.id !== 'PJD1').map(p => JSON.parse(JSON.stringify(p)))[0] || null, null, 30000);
  JOBID = job && job.id;
  ok('PM', '9', !!won && !!cv && !!JOBID && job.pm === 'Demo PM', '🏆 Won → 🚀 Convert to job → Launch Job → the job is made with him as PM', { won, cv, gcai: !!gcai, lj: !!lj, job: job && { id: job.id, st: job.status, pm: job.pm } });
  fr('PM', '9b', typed.length === 0, '✅ Before you book asks nothing the lead already has', 'typed again: ' + typed.join(', '));
  note('PM', '9c', 'lead → job: a portal signature is applied to a JOB (gc_sign_requests by job id). 📤 Send makes a bidding job by itself when the estimate has none (ensureJob in the send code); this walk made it by hand (🏆 Won → 🚀 Convert to job → ✅ Before you book → Launch Job → Next → Create, 6+ taps) to test that path too');
  if (!JOBID) { await A.ev(() => window._setProjects(p => (p || []).concat([{ id: 'PJRD', autoPO: 'U9101', name: 'Mine Sample Porch', client: 'Pat Sample', clientPhone: '(901) 555-0112', address: '12 Sample Ave, Cordova, TN 38016', pm: 'Demo PM', status: 'bidding', type: 'Residential Reno', leadId: 'LMY1', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }]))); await sleep(2000); JOBID = 'PJRD'; }
  await A.ev(([eid, pid]) => { try { window._gcSetEstimates(prev => prev.map(e => e.id === eid ? Object.assign({}, e, { pid: e.pid || pid }) : e)); } catch (x) {} }, [ESTID, JOBID]);
  await sleep(1200);

  /* 10 send by Text: the PDF + the portal link */
  const f10 = FN.length;
  await A.ev(id => { const P = window._gcEstPdf; P._S.busy = false; P.openSend(id); }, ESTID);
  let dlg = await waitFor(A, () => !!document.getElementById('gc-estpdf-send') || !!document.getElementById('gc-estpdf-prof'), null, 10000);
  let profAsked = null;
  if (await A.ev(() => !!document.getElementById('gc-estpdf-prof'))) {
    profAsked = await A.ev(() => [...document.querySelectorAll('#gc-estpdf-prof [data-f]')].filter(i => !i.value && i.type !== 'checkbox').map(i => i.getAttribute('data-f')));
    await A.ev(() => { const box = document.getElementById('gc-estpdf-prof'); const f = (k, v) => { const i = box.querySelector('[data-f="' + k + '"]'); if (i && !i.value) i.value = v; }; f('phone', '901-555-0112'); f('email', 'customer@example.test'); const same = box.querySelector('[data-f="same"]'); if (same) { same.checked = true; same.dispatchEvent(new Event('change')); } f('prefer', 'text'); const b = box.querySelector('[data-save]'); if (b) b.click(); });
    dlg = await waitFor(A, () => !!document.getElementById('gc-estpdf-send'), null, 10000);
  }
  const ways = await A.ev(() => { const o = document.getElementById('gc-estpdf-send'); if (!o) return null; const t = x => { const b = o.querySelector(x); return b ? b.textContent.trim() : null; }; return { text: t('[data-ch="text"]'), portal: t('[data-ch="portal"]'), ph: (o.querySelector('[data-ph]') || {}).value || '' }; });
  await shots2(A, 'pm10_send_sheet');
  await A.ev(() => { const b = document.querySelector('#gc-estpdf-send [data-ch="text"]'); if (b) b.click(); });
  await waitFor(A, () => /Texted|did not go|Not texted|Not sent|Couldn/.test((document.querySelector('#gc-estpdf-send [data-m]') || {}).textContent || ''), null, 30000);
  const said = await A.ev(() => (document.querySelector('#gc-estpdf-send [data-m]') || {}).textContent || '');
  const tcall = FN.slice(f10).find(x => x.fn === 'texts' && x.q && x.q.estsend);
  ok('PM', '10', !!tcall && tcall.body.pdf && /^sb:/.test(tcall.body.pdf.ref || '') && tcall.body.auto === false, '📤 Send → 📲 Text customer: one text with the PDF (stored first) + the portal link, as his own click', { ways, said, pdf: tcall && tcall.body.pdf && tcall.body.pdf.ref, auto: tcall && tcall.body.auto });
  fr('PM', '10b', !profAsked || !profAsked.includes('phone'), 'the send does not ask for the customer\'s phone again', 'the profile form asked for: ' + J(profAsked));
  await A.ev(() => { const o = document.getElementById('gc-estpdf-send'); if (o) o.remove(); });

  /* 11 the customer signs (the portal, simulated: a signed request comes back through gc_sign_requests) */
  const jb0 = (await projOf(A, '.')).find(p => p.id === JOBID) || {};
  cset('gc_sign_requests', [{ id: 'SRRD1', pid: JOBID, kind: 'estimate', refId: ESTID, title: 'Mine Sample Porch estimate', amount: 2520, status: 'signed', createdAt: ago(1), signed: { at: new Date().toISOString(), name: 'Pat Sample', via: 'portal' } }]);
  const pr = await A.ev(async () => { const A5 = window._gcAuto5; if (!A5) return 'none'; try { await A5.pull(true); } catch (e) { return 'err ' + e.message; } return A5.status ? A5.status() : 'ok'; });
  const sold = await waitFor(A, id => { const p = (window._crm.projects || []).find(x => x.id === id); return p && p.esign && p.esign.SRRD1 ? JSON.parse(JSON.stringify(p)) : null; }, JOBID, 15000);
  ok('PM', '11', !!sold && !/^(bidding|estimate|lead)$/i.test(sold.status || ''), 'the customer signs in the portal → the job is sold (status moves on, the signature is on the job)', { before: jb0.status, after: sold && sold.status, contract: sold && sold.contract, pr: typeof pr === 'string' ? pr : 'ok' });
  const lc3 = await leadIn(A, 'LMY1');
  ok('PM', '11b', !!lc3 && (/won|sold|converted/i.test(lc3.stage || '') || [lc3.pid, lc3.jobId, lc3.projectId, lc3.convertedTo].map(String).includes(String(JOBID))), 'the lead knows its job (Won / linked)', lc3 && { stage: lc3.stage, pid: lc3.pid, jobId: lc3.jobId });

  /* 12 schedule item on the job */
  await view(A, 'projects'); await openJob(A, JOBID); await sleep(3000);
  await shots2(A, 'pm12_job');
  const stb = await jobTab(A, /^Schedule( \(\d+\))?$/); await sleep(1800);
  const add = await A.ev(([t, d0]) => { const b = [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === 'Add to Schedule'); if (!b) return 'no Add to Schedule';
    let c = b; for (let i = 0; i < 6 && c; i++) { c = c.parentElement; if (c.querySelectorAll('input').length >= 3) break; }
    const ti = c.querySelector('input[placeholder^="e.g. Framing"]'), d = [...c.querySelectorAll('input[type=date]')]; if (!ti || d.length < 2) return 'form not found';
    __setv(ti, t); __setv(d[0], d0); __setv(d[1], d0); b.click(); return 'ok'; }, ['Porch demo day', ymd(3)]);
  const srow = await cloudWait('schedule', x => x && /Porch demo day/.test(x.title || x.task || ''), 15000);
  ok('PM', '12', !!stb && add === 'ok' && srow.length === 1 && String(srow[0].pid) === String(JOBID), 'the job\'s Schedule → Add to Schedule → saved on the job', { stb, add, row: srow[0] && [srow[0].pid, srow[0].date] });

  /* 13 daily log */
  const dl = await A.ev(async ([pid, d]) => { const M = window._gcMyDay; if (!M || !M.save) return { none: true }; let r; try { r = await M.save(pid, d, { work: 'Demo of old porch boards (sample)', weather: 'Clear', crew: [{ name: 'Demo PM', kind: 'staff', hours: 4 }] }); } catch (e) { return { err: String(e && e.message) }; } return { r: r && (r.error || r.ok || r.id || 'saved') }; }, [JOBID, TODAY]);
  await sleep(1500);
  const lgTab = await jobTab(A, /^Logs( \(\d+\))?$/); await sleep(1500);
  const lgTxt = await mainText(A);
  ok('PM', '13', !dl.none && !dl.err && !(dl.r && /error|not/i.test(String(dl.r))), '📒 daily log for today saved on the job (My day / Site Book)', { dl, lgTab, sees: /Demo of old porch boards/.test(lgTxt) });
  fr('PM', '13b', /Demo of old porch boards/.test(lgTxt), 'the job\'s Logs tab shows today\'s daily log', 'the 📋 My day / Site Book log is under 🗒 Daily notes, the job\'s "Logs (0)" tab is a different list — two places named for logs');

  /* 14 photos */
  const ptb = await jobTab(A, /^Photos( \(\d+\))?$/); await sleep(2000);
  const ptx = await mainText(A);
  const upl = await A.ev(() => !!document.querySelector('#root main input[type=file]') || [...document.querySelectorAll('#root main button')].some(b => __vis(b) && /upload|add photo|take photo|camera/i.test(b.innerText)));
  ok('PM', '14', !!ptb && upl, 'the job\'s Photos tab: add / take photos', { ptb, upl, txt: ptx.slice(0, 160) });

  /* 15 change order */
  const ctb = await jobTab(A, /^COs?( \(\d+\))?$|^Change Orders( \(\d+\))?$/); await sleep(1800);
  const newCo = await tap(A, /^(\+\s*)?(New|Add)\s+(Change Order|CO)\b/i, '#root main', true) || await tap(A, /Change Order/i, '#root main', true);
  await sleep(1500);
  const coForm = await A.ev(() => document.querySelectorAll('#root main input, #root main textarea, [role=dialog] input, [role=dialog] textarea').length);
  ok('PM', '15', !!ctb && !!newCo && coForm > 0, 'the job\'s COs tab → a new change order form opens', { ctb, newCo, coForm });
  await A.page().keyboard.press('Escape').catch(() => {});

  /* 16 invoice (the PM's 🧾 Invoice on the job) */
  await openJob(A, JOBID); await sleep(2500);
  const itb = await jobTab(A, /Invoices & Payments/); await sleep(2000);
  const invUi = await A.ev(() => ({ save: [...document.querySelectorAll('#root main button')].some(b => __vis(b) && /Save Invoice/.test(b.innerText)), send: [...document.querySelectorAll('#root main button')].some(b => __vis(b) && /Save & Send to Customer/.test(b.innerText)), amt: [...document.querySelectorAll('#root main input')].filter(i => __vis(i) && /amount|\$/i.test((i.placeholder || '') + (i.getAttribute('aria-label') || ''))).length }));
  const inv0 = cloudArr('invs').length;
  const invSave = await A.ev(() => { const box = [...document.querySelectorAll('#root main button')].find(b => __vis(b) && /💾 Save Invoice/.test(b.innerText)); if (!box) return 'no save'; let c = box; for (let i = 0; i < 8 && c; i++) { c = c.parentElement; if (c.querySelectorAll('input').length >= 2) break; }
    const amt = [...c.querySelectorAll('input')].find(i => /amount|\$|0\.00/i.test((i.placeholder || '') + (i.getAttribute('aria-label') || '')) || i.type === 'number'); if (!amt) return 'no amount box'; __setv(amt, '1260'); box.click(); return 'ok'; });
  await sleep(2500);
  const invC = cloudArr('invs').filter(i => i && String(i.pid || i.projectId || '') === String(JOBID));
  ok('PM', '16', !!itb && invUi.save && invSave === 'ok' && invC.length >= 1, 'the job\'s 💰 Invoices & Payments: the PM makes the invoice (💾 Save Invoice) — it is saved on the job', { itb, invUi, invSave, n: invC.length, all: cloudArr('invs').length - inv0 });
  const draft = invC.find(i => /draw|deposit/i.test(J(i)) && i.auto);
  if (draft) note('PM', '16n', 'the signature already drafted a deposit / draw invoice', J([draft.type, draft.amount, draft.status]));

  /* 17 payment status */
  const pay = await mainText(A);
  ok('PM', '17', /Billed|Paid|Balance|owed|Collected/i.test(pay), 'he sees the payment status on the job (billed / paid / balance)', (pay.match(/(Billed|Paid|Balance|owed|Collected)[^]{0,120}/i) || [pay.slice(0, 160)])[0]);

  /* 18 closeout */
  const cot = await jobTab(A, /^Punch & Closeout/); await sleep(2000);
  const cotx = await mainText(A);
  const coBtn = await A.ev(() => [...document.querySelectorAll('#root main button')].filter(b => __vis(b) && /Close out|Closeout|Mark complete|Complete job/i.test(b.innerText)).map(b => b.innerText.replace(/\s+/g, ' ').trim()));
  ok('PM', '18', !!cot && /Closeout|Close out|Checklist/i.test(cotx), 'Punch & Closeout tab opens (checklists, certificate, closing docs)', { cot, coBtn });
  fr('PM', '18b', coBtn.some(b => /✅ Close out job|Close out job/i.test(b)) || /paid in full|until.*paid|balance/i.test(cotx), 'closeout says what is left before he can close the job (or shows ✅ Close out job)', 'no "Close out job" button and no "what is left" line on the tab while the job still owes money: ' + J(coBtn));
  await shots2(A, 'pm18_closeout');

  /* every step: no page errors / pop-ups */
  ok('PM', 'Z', !errsOf(A, e0).length && !A.dialogs.length, 'the whole PM day: no page errors, no pop-up dialogs', { errs: errsOf(A, e0).slice(0, 5), dl: A.dialogs.slice(0, 3) });
  ok('PM', 'Zq', !/QuickBooks/i.test(await bodyText(A)), 'no QuickBooks wording on his screens');
  await close(A);
}

/* ═══════════════════════════════ OFFICE ═══════════════════════════════ */
async function officeDay(){
  console.log('\n══ OFFICE — the office\'s full day (desktop 1280 px) ══');
  world(); queueReset();
  const { A, inOk, ready } = await boot('office', OFFICE);
  ok('OFF', '0', inOk && ready, 'the office signs in; the CRM opens');
  const e0 = A.errs.length;

  /* 1 unclaimed leads */
  await view(A, 'leads');
  const bar = await waitFor(A, () => { const b = document.querySelector('#gclq-bar [data-lq-a="toggle"]'); return b ? b.innerText.replace(/\s+/g, ' ').trim() : null; }, null, 20000);
  if (bar) { await A.ev(() => document.querySelector('#gclq-bar [data-lq-a="toggle"]').click()); await sleep(2000); }
  const panel = await A.ev(() => { const p = document.getElementById('gclq-panel'); return p ? p.innerText.replace(/\s+/g, ' ').slice(0, 300) : null; });
  ok('OFF', '1', !!bar && /Quinn Sample Gutter|Gutter/.test(panel || ''), 'Leads → 🙋 Unclaimed leads: the waiting lead is listed for the office', { bar, panel });
  await shots2(A, 'off01_unclaimed');

  /* 2 assign a PM (the Leads row's assign picker) */
  await A.ev(() => { const p = document.getElementById('gclq-panel'); if (p) { const t = document.querySelector('#gclq-bar [data-lq-a="toggle"]'); if (t) t.click(); } });
  const has = await waitFor(A, () => !!document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="LNEW"] [data-gcl-asg]'), null, 20000);
  const asg = has ? await A.ev(async () => { const b = document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="LNEW"] [data-gcl-asg]'); b.click(); await new Promise(z => setTimeout(z, 800)); const p = document.getElementById('gcl-asgpick'); const names = p ? [...p.querySelectorAll('[data-asg-to]')].map(x => x.getAttribute('data-asg-to')) : []; const t = p && p.querySelector('[data-asg-to="Demo PM"]'); if (t) t.click(); return { names, clicked: !!t }; }) : { err: 'no assign button on the row' };
  const asgC = await cloudWait('leads', l => l && l.id === 'LNEW' && /Demo PM/.test(J([l.pm, l.assignedTo])), 20000);
  ok('OFF', '2', asg.clicked && asgC.length === 1, 'assign a PM from the Leads row (2 taps) — saved on the lead', { asg, cloud: asgC.map(l => [l.pm, l.assignedTo]) });
  note('OFF', '2n', 'the assignment text / emergency ladder after an assign belongs to the fix-pmtextonly branch — not tested here');
  await shot(A, 'off02_assigned_1280');

  /* 3 what is due today */
  await view(A, 'todo');
  const td = await mainText(A);
  const dueN = +((td.match(/(\d+)\s*Due today/) || [])[1] || 0);
  ok('OFF', '3', /Due today/.test(td), '✅ To-Do shows what is due today (with a count)', (td.match(/.{0,80}Due today.{0,80}/) || [td.slice(0, 160)])[0]);
  await shots2(A, 'off03_todo');
  await view(A, 'dashboard');
  const dsh = await mainText(A);
  fr('OFF', '3b', /Daily Sample Kitchen|R7101-1|6,000/.test(td + dsh) && /due/i.test(td + dsh), 'the invoice due today is named on the To-Do / office dashboard', { dueN, dash: (dsh.match(/What needs you today.{0,300}/) || [''])[0] });
  await shots2(A, 'off03_dashboard');

  /* 4 a new invoice */
  await view(A, 'invoices');
  await shots2(A, 'off04_invoices');
  const ni = await tap(A, /^\+ New (Client )?Invoice$/, '#root main', true); await sleep(1800);
  const niF = await A.ev(() => [...document.querySelectorAll('input, select, textarea')].filter(i => __vis(i) && i.closest('#root main, [role=dialog], .modal')).map(i => (i.placeholder || i.name || i.getAttribute('aria-label') || i.type) + '=' + String(i.value || '').slice(0, 20)).slice(0, 30));
  await shot(A, 'off04_new_invoice_1280');
  ok('OFF', '4', !!ni && niF.length > 0, 'Invoices → + New Invoice opens the form', { ni, niF: niF.slice(0, 12) });
  fr('OFF', '4b', niF.some(x => /R7101|Daily Sample/.test(x)) || false, 'the new invoice form starts from a job (PO / customer filled in from the job)', 'the form opens empty; picking the job fills the PO (as the page says "PO# auto-fills from project")');
  await A.page().keyboard.press('Escape').catch(() => {}); await tap(A, /^(Cancel|✕|Close)$/);

  /* 5 record a payment (the job's draws table → + Pay) */
  await view(A, 'projects'); await openJob(A, 'PJD1'); await sleep(2500);
  const d0 = A.dialogs.length;
  const pb = await tap(A, /^\+ Pay$/, '#root main', true); await sleep(1200);
  const sheet = await A.ev(() => { const w = document.getElementById('gc-rd-pay'); return w && __vis(w) ? { amt: (w.querySelector('[data-rd-amt]') || {}).value || '', txt: w.innerText.replace(/\s+/g, ' ').slice(0, 160) } : null; });
  await shot(A, 'off05_pay_1280');
  ok('OFF', '5', !!pb && A.dialogs.length === d0 && !!sheet, 'the job → + Pay on a draw opens a payment sheet (no browser prompt box)', { pb, prompts: A.dialogs.slice(d0).map(d => d.type + ': ' + d.message), sheet });
  fr('OFF', '5a', !!sheet && +sheet.amt > 0, 'the payment sheet starts with what is left on the draw (no re-typing)', sheet);
  if (sheet) { await A.ev(() => { const w = document.getElementById('gc-rd-pay'); __setv(w.querySelector('[data-rd-amt]'), '6000'); __setv(w.querySelector('[data-rd-note]'), 'Check 1001 (sample)'); }); await A.page().click('#gc-rd-pay button[type=submit]').catch(() => {}); }
  const pj = (await cloudWait('projects', p => p && p.id === 'PJD1' && (p.drawPayments || []).length > 0, 15000))[0];
  ok('OFF', '5b', !!pj && pj.drawPayments[0].amt === 6000 && /1001/.test(pj.drawPayments[0].note || ''), 'record the $6,000 payment → saved on the job\'s draw (amount, date, note)', pj && pj.drawPayments);
  await sleep(1500);
  const inv1 = cloudArr('invs').find(i => i.id === 'INVD1') || {};
  fr('OFF', '5c', /paid/i.test(inv1.status || ''), 'the draw payment also marks the open Draw 1 invoice paid', 'the job\'s draw shows paid, but the Draw 1 invoice stays "' + inv1.status + '" (two places to record one payment)');

  /* 6 timesheets / payroll review */
  await view(A, 'payroll');
  const t6 = Date.now();
  await waitFor(A, () => /Run Payroll/.test(((document.querySelector('#root main') || document.body).innerText || '')), null, 20000);
  const py = await mainText(A), t6s = Math.round((Date.now() - t6) / 100) / 10;
  fr('OFF', '6s', /Run Payroll/.test(py) && t6s < 4, '💵 Payroll draws in under 4 s', t6s + ' s; the start of the screen: ' + py.slice(0, 120));
  ok('OFF', '6', /Payroll/.test(py) && /Run Payroll|hand-off|period/i.test(py), '💵 Payroll opens for the office (prepare a run, send it to an admin)', py.slice(0, 200));
  const tsv = await A.ev(() => { const b = [...document.querySelectorAll('#root main button')].find(x => __vis(x) && /^Run Payroll$/.test((x.innerText || '').trim())); if (b) b.click(); return !!b; });
  await sleep(1500);
  const rp6 = await mainText(A);
  ok('OFF', '6b', tsv && /hours|Hours|period|Period/.test(rp6), 'Payroll → Run Payroll shows the period\'s hours to review', rp6.slice(0, 200));
  const weekly = await A.ev(() => [...document.querySelectorAll('select option')].map(o => o.textContent.trim()).filter(t => /^(Weekly|Every week)/i.test(t)));
  note('OFF', '6n', 'pay frequency choices with weekly pay seen on the Payroll screen: ' + (weekly.length ? weekly.join(' | ') : 'none') + ' (weekly is 1099-only — the fix-paybiweekly branch owns this)');
  await shots2(A, 'off06_payroll');

  /* 7 supplier bills (and quotes) */
  await view(A, 'invoices');
  const sup = await tap(A, /^Supplier Invoices/, '#root main', true); await sleep(1800);
  const supT = await mainText(A);
  ok('OFF', '7', !!sup && /Supplier/i.test(supT), 'Invoices → Supplier Invoices tab opens', { sup, t: (supT.match(/Supplier Invoices.{0,160}/) || [''])[0] });
  const sb = await A.ev(() => { try { if (typeof window._gcSupplierBillOpen === 'function') { window._gcSupplierBillOpen(); return 'ok'; } if (window._gcSuppliersUI && window._gcSuppliersUI.open) { window._gcSuppliersUI.open(); return 'ok'; } } catch (e) { return 'err ' + e.message; } return 'none'; });
  await sleep(1800);
  await shot(A, 'off07_supplier_bills_1280');
  ok('OFF', '7b', sb !== 'none' && !/^err/.test(sb), '🧾 Supplier bills opens (add a bill / accounts)', sb);
  note('OFF', '7n', 'supplier QUOTE matching belongs to the feat-supquote branch — only the bills screen is opened here');
  ok('OFF', 'Z', !errsOf(A, e0).length && !A.dialogs.length, 'the whole office day: no page errors, no pop-up dialogs', { errs: errsOf(A, e0).slice(0, 5), dl: A.dialogs.slice(0, 3) });
  ok('OFF', 'Zq', !/QuickBooks/i.test(await bodyText(A)), 'no QuickBooks wording on the office screens');
  await close(A);
}

/* ═══════════════════════════════ NEW HIRE ═══════════════════════════════ */
async function newHire(){
  console.log('\n══ NEWHIRE — two new PMs start in January: day one ══');
  world(); queueReset();
  /* 1 the admin adds him */
  const { A } = await boot('admin', ADMIN);
  await view(A, 'admin');
  const addBtn = await tap(A, /^\+ Add Employee$/); await sleep(1500);
  const labels = await A.ev(() => { const m = [...document.querySelectorAll('label')].filter(__vis).map(l => (l.innerText || '').replace(/\s+/g, ' ').trim()).filter(t => t && t.length < 40); return m.slice(0, 40); });
  const filled = await A.ev(([nm, em]) => {
    const n = __byLabel('FULL NAME'), e = __byLabel('EMAIL'), r = __byLabel('ROLE'), t = __byLabel('TITLE'), ph = __byLabel('PHONE') || __byLabel('MOBILE') || __byLabel('CELL'), sd = __byLabel('START DATE') || __byLabel('HIRE DATE');
    if (!n || !e || !r) return { n: !!n, e: !!e, r: !!r };
    __setv(n, nm); __setv(e, em); if (ph) __setv(ph, '(901) 555-0177'); if (sd && sd.type === 'date') __setv(sd, new Date().toLocaleDateString('en-CA'));
    const roles = [...r.options].map(o => o.text); const o = [...r.options].find(o => o.text === 'Project Manager'); if (o) __setv(r, o.value); if (t) __setv(t, 'Project Manager');
    let c = n; for (let i = 0; i < 12 && c; i++) { c = c.parentElement; if (c && [...c.querySelectorAll('button')].some(b => /^(Create Employee|Save)$/.test(b.innerText.trim()))) break; }
    const sv = c && [...c.querySelectorAll('button')].find(b => /^(Create Employee|Save)$/.test(b.innerText.trim()));
    const req = c ? [...c.querySelectorAll('label')].filter(l => /\*|required/i.test(l.innerText)).map(l => l.innerText.replace(/\s+/g, ' ').trim()) : [];
    if (sv) sv.click();
    return { roles, role: o && o.text, phoneBox: !!ph, startBox: !!sd, req, saved: sv ? sv.innerText.trim() : false };
  }, [NEWNAME, NEWPM]);
  await shot(A, 'nh01_admin_add_1280');
  const navA = await NAVTXT(A);
  const keepA = ['RoofScout', 'Cordova Club', 'Gmail', 'Business Brain', 'Products', 'Large Job CRMs'].filter(w => !navA.some(n => n.indexOf(w) >= 0));
  ok('NEW', '7a', keepA.length === 0, 'the admin\'s left menu keeps RoofScout, Cordova Club, Gmail, Business Brain, Products, Large Job CRMs', 'missing: ' + keepA.join(', '));
  const urec = await cloudWait('users', u => u && String(u.email || '').toLowerCase() === NEWPM, 20000);
  ok('NEW', '1', !!addBtn && filled.saved && urec.length === 1 && /Project Manager/.test(urec[0].role), '⚙ Admin → + Add Employee: name, e-mail, role Project Manager → saved', { addBtn, filled: Object.assign({}, filled, { roles: (filled.roles || []).join(' | ') }), rec: urec[0] && { role: urec[0].role, phone: urec[0].phone, active: urec[0].active } });
  fr('NEW', '1b', (filled.req || []).length > 0, 'the form marks what is required (name, e-mail, role)', 'no * / "required" mark on any label; labels: ' + labels.join(' | ').slice(0, 300));
  note('NEW', '1h', 'hybrid APM/PM role in the list: ' + ((filled.roles || []).filter(r => /APM|Assistant/i.test(r)).join(' | ') || 'none'));
  const ph = urec[0] && String(urec[0].phone || urec[0].mobile || urec[0].cell || '').replace(/\D/g, '');
  fr('NEW', '1p', ph === '9015550177', 'his mobile is saved on the add form (assignment texts go to it)', { phoneBox: filled.phoneBox, saved: urec[0] && urec[0].phone });
  fr('NEW', '1d', !!(urec[0] && (urec[0].startDate || urec[0].hireDate)), 'a start date is kept (first-week help, pay start)', urec[0] && { startDate: urec[0].startDate, hireDate: urec[0].hireDate, createdAt: urec[0].createdAt });
  note('NEW', '1s', 'the login itself is made by Supabase (⚙ Admin → 💎 Team access / the invite e-mail) — the harness signs him in with a made-up account');
  if (urec[0] && !urec[0].phone) { const u = cloudArr('users').map(x => String(x.email || '').toLowerCase() === NEWPM ? Object.assign({}, x, { phone: '9015550177' }) : x); cset('users', u); }
  /* the admin gives him his first lead (the Leads row's assign picker) */
  await view(A, 'leads');
  await waitFor(A, () => !!document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="LNEW"] [data-gcl-asg]'), null, 25000);
  const f0 = A.fn.length;
  const asg = await A.ev(async nm => { const b = document.querySelector('#gc-leads-hub tr.gcl-lr[data-gcl-id="LNEW"] [data-gcl-asg]'); if (!b) return { err: 'no assign button' }; b.click(); await new Promise(z => setTimeout(z, 800)); const p = document.getElementById('gcl-asgpick'); const names = p ? [...p.querySelectorAll('[data-asg-to]')].map(x => x.getAttribute('data-asg-to')) : []; const t = p && p.querySelector('[data-asg-to="' + nm + '"]'); if (t) t.click(); return { names, clicked: !!t }; }, NEWNAME);
  const asgC = await cloudWait('leads', l => l && l.id === 'LNEW' && new RegExp(NEWNAME).test(J([l.pm, l.assignedTo])), 20000);
  await sleep(2500);
  const tx = A.fn.slice(f0).filter(f => /texts|assign|notify|push/.test(f.name)).map(f => f.name + ' ' + J(f.query) + ' ' + J(f.body).slice(0, 80));
  ok('NEW', '4', asg.clicked && asgC.length === 1, 'the admin assigns the new PM his first lead (he is in the picker right away)', { asg, cloud: asgC.map(l => [l.pm, l.assignedTo]) });
  note('NEW', '4t', 'the assignment text after the assign (fix-pmtextonly owns the texts): calls seen — ' + (tx.join(' · ') || 'none'));
  await close(A);

  /* 2 his first sign-in, nothing else yet (switches OFF) */
  H.ACCOUNTS[NEWPM] = Object.assign({}, H.ACCOUNTS[NEWPM], { name: NEWNAME, role: 'staff' });
  const b = await boot('newpm', NEWPM, { fresh: true });
  const P = b.A; const e0 = P.errs.length;
  ok('NEW', '2', b.inOk && b.ready, 'the new PM signs in for the first time; the CRM opens as him');
  /* the ONE welcome (patch PMJAN 👋 Welcome card) with ROLEDAY2's "Your first days" rows; it survives a reload until he taps Later */
  const WEL = () => { const w = document.getElementById('_gcHelpWelcome'); if (w && w.hasAttribute('data-gc-welcome-folded')) { w.click(); return null; } return w && __vis(w) ? w.innerText.replace(/\s+/g, ' ') : null; };
  const gs = await waitFor(P, WEL, null, 25000);
  const gsT = await P.ev(() => (document.getElementById('_gcHelpWelcome') || {}).textContent || '');   /* the parts are folded: their words, not only what shows */
  const gsH0 = await P.ev(() => { const w = document.getElementById('_gcHelpWelcome'); return w ? Math.round(w.getBoundingClientRect().height) : 0; });
  ok('NEW', '5', !!gs && /Your first days/.test(gsT) && /mobile/i.test(gsT) && /clock/i.test(gsT) && /Unclaimed/.test(gsT) && /Your automations/.test(gsT) && /How do I/.test(gsT), '👋 the Welcome card = Getting started: "Your first days", "⚙ Your automations", "How do I…" (each folded: one tap opens it)', { h: gsH0, t: gs && gs.slice(0, 300) });
  ok('NEW', '5s', gsH0 > 0 && gsH0 <= 720, 'the card stays a short sheet (folded parts) — not a full page', { h: gsH0 });
  const hw = await P.ev(() => [...document.querySelectorAll('#_gcHelpWelcome [data-rd-q]')].map(d => ({ q: d.querySelector('summary').textContent.trim(), b: !!d.querySelector('[data-rd-go]') })));
  const needQ = [/day/i, /lead/i, /LSA/, /estimate/i, /Send/, /jobs/i, /visit|schedule/i, /asked|To-Do/i, /Clock/i, /photo|daily log/i, /change order/i, /invoice/i, /Messages/i];
  const missQ = needQ.filter(r => !hw.some(h => r.test(h.q))).map(String);
  ok('NEW', '5q', hw.length >= 12 && missQ.length === 0 && hw.every(h => h.b), '"How do I…" covers My day, Leads, LSA rating (on the Leads tab), estimates, sending, jobs, schedule, To-Do, clock in, photos + daily logs, change orders, invoices, messages — each with a button to its screen', { n: hw.length, missQ });
  await shots2(P, 'nh05_welcome');
  await P.ev(() => { const d = document.querySelector('#_gcHelpWelcome [data-rd-first]'); if (d) d.open = true; });
  const fd = await P.ev(() => { const b = document.querySelector('#_gcHelpWelcome [data-rd-go="phone"]'); if (!b) return null; const cs = getComputedStyle(b); return { r: cs.borderRadius, bg: cs.backgroundColor, h: Math.round(b.getBoundingClientRect().height) }; });
  fr('NEW', '5b', !!fd && fd.h <= 40, 'the first-days buttons are plain and uniform (one style, small)', fd);
  /* a reload before he taps anything (the first open after an update reloads the page): the card comes back */
  try { await P.page().reload({ waitUntil: 'domcontentloaded' }); } catch (e) {}
  const gsR = await waitFor(P, WEL, null, 40000);
  ok('NEW', '5r', !!gsR, 'a reload before he taps Later / the tour does not lose the Welcome card (PMDAYONE 1.5 on a busy machine)', gsR && gsR.slice(0, 80));
  const au = await P.ev(() => { const b = document.querySelector('#_gcHelpWelcome [data-rd-go="auto"]'); if (b) b.click(); return !!b; });
  const auP = await waitFor(P, () => { const m = document.getElementById('gc-myauto'); return m && __vis(m) ? m.querySelectorAll('input[type=checkbox]').length : null; }, null, 15000);
  await shot(P, 'nh05_automations_1280');
  ok('NEW', '5a', au && auP > 0, '⚙ Your automations → "Turn on / off" opens his own My automations switches over the card', { au, switches: auP });
  await P.ev(() => { const m = document.getElementById('gc-myauto'); if (m) { const x = [...m.querySelectorAll('button')].find(b => /^(✕|Close|Later|Cancel)$/.test(b.innerText.trim())); if (x) x.click(); else m.remove(); } });
  await sleep(500);
  const later = await P.ev(() => { const b = document.querySelector('#_gcHelpWelcome #_hwDismiss'); if (b) b.click(); return !!b; });
  await sleep(600);
  ok('NEW', '5x', later && !(await P.ev(WEL)), 'Later closes the Welcome card', { later });
  const hb = await P.ev(async () => { if (!window._gcOpenHelp) return { err: 'no Help Center' }; window._gcOpenHelp(); await new Promise(z => setTimeout(z, 500)); const b = document.querySelector('[data-rd-welcome="help"]'); if (!b) return { err: 'no 👋 Getting started in the Help Center' }; b.click(); return { ok: true }; });
  const gsH = await waitFor(P, WEL, null, 8000);
  ok('NEW', '5h', !!gsH && /How do I/.test(gsH), '💎 → ❓ Help Center → 👋 Getting started opens the card again any time', hb);
  await P.ev(() => { const w = document.getElementById('_gcHelpWelcome'); if (w && w.__close) w.__close(); });
  const navP = await NAVTXT(P);
  const odd = navP.filter(n => PMHIDE.test(n));
  await shot(P, 'nh07_pm_sidebar_1280');
  ok('NEW', '7', odd.length === 0 && navP.some(n => /Leads/.test(n)), 'the PM role\'s left menu leaves out 📣 Marketing, 🏠 RoofScout, 🏢 Cordova Club, 📧 Gmail, 🧠 Business Brain, ▦ Products, 🏗 Large Job CRMs', odd.join(' | '));
  await shots2(P, 'nh02_first_home');
  const screens = [['dashboard', 'Dashboard'], ['leads', 'Leads'], ['projects', 'Jobs'], ['schedule', 'Schedule'], ['todo', 'To-Do'], ['estimates', 'Estimates']];
  for (const [v, nm] of screens) {
    const m0 = P.errs.length;
    await view(P, v);
    const t = v === 'estimates' ? await bodyText(P) : await mainText(P);
    const blank = t.replace(/[^A-Za-z]/g, '').length < 60;
    const hint = /No |nothing|yet|Start|＋|\+ New|Add|will show|appear|when /i.test(t);
    ok('NEW', '2' + v.slice(0, 3), !blank && !errsOf(P, m0).length, nm + ': opens with something on it, no errors', { len: t.length, errs: errsOf(P, m0).slice(0, 2) });
    fr('NEW', '2' + v.slice(0, 3) + 'h', hint, nm + ': the empty screen says what to do next', t.slice(0, 200));
    await shot(P, 'nh02_' + v + '_1280');
  }
  await view(P, 'estimates'); await sleep(2500);
  const estBy = await P.ev(() => { const f = document.getElementById('ej-est'); return f ? { v: f.value, opts: [...f.options].map(o => o.text).filter(Boolean) } : null; });
  if (estBy) fr('NEW', '2estby', estBy.v === 'Casey Newhire', 'a new estimate names him as the estimator', estBy);
  try { await P.ev(() => { if (typeof closeEstBuilder === 'function') closeEstBuilder(); }); } catch (e) {}
  const myd = await P.ev(() => { const M = window._gcMyDay; if (!M) return { none: true }; let el = false; try { el = M.eligible(); } catch (e) {} try { M.open(); } catch (e) {} const o = document.getElementById('gc-md'); return { el, txt: o ? o.innerText.replace(/\s+/g, ' ').slice(0, 300) : null }; });
  fr('NEW', '2myd', !!myd.txt && !/not the superintendent or APM/.test(myd.txt), '📋 My day with no jobs yet: says what to do (for a PM too)', myd);
  await P.ev(() => { try { window._gcMyDay.close(); } catch (e) {} });
  const tc = await P.ev(() => { const T = window._gcTimeClock; return { tc: !!T, clockIn: typeof window._gcClockInNow === 'function' }; });
  ok('NEW', '2clk', tc.tc && tc.clockIn, '⏱ the time clock is ready for him (clock in)', tc);
  /* 3 only his own work (switches OFF) */
  await view(P, 'projects'); const pj = await mainText(P);
  await view(P, 'leads'); await sleep(1500); const ld = await mainText(P);
  await view(P, 'estimates'); const es = await mainText(P);
  const offSees = { otherJob: /Other Sample Bath/.test(pj), otherContract: /55,555/.test(pj + es), otherLead: /Other Sample Deck/.test(ld), otherEst: /Other Sample Bath estimate/.test(es), unclaimed: /Unclaimed leads/.test(ld), hisLead: /Fresh Sample Fence/.test(ld) };
  ok('NEW', '3', !offSees.otherJob && !offSees.otherLead && !offSees.otherContract && !offSees.otherEst, 'switches OFF: his screens list no other PM\'s job, lead, estimate or contract amount', offSees);
  ok('NEW', '3u', offSees.unclaimed && offSees.hisLead, 'he sees 🙋 Unclaimed leads and the lead the admin gave him', offSees);
  const raw = await P.ev(() => ({ jobs: (window._crm.projects || []).map(p => p.id), leads: (window._crm.leads || []).map(l => l.id) }));
  note('NEW', '3r', 'switches OFF: the page itself still HOLDS every job / lead (only the screens filter): jobs ' + raw.jobs.join(',') + ' · leads ' + raw.leads.join(','));
  await view(P, 'leads'); await waitFor(P, () => /Fresh Sample Fence/.test(document.body.innerText), null, 15000);
  const ldOpen = await tap(P, /Fresh Sample Fence/, '#root main'); await sleep(1800);
  ok('NEW', '4b', !!ldOpen && /Start estimate|Set appointment/.test(await bodyText(P)), 'his first lead opens with the PM day buttons (📞 Call · 📅 Set appointment · 📐 Start estimate)', ldOpen);
  ok('NEW', '2z', !errsOf(P, e0).length && !P.dialogs.length, 'his first day: no page errors, no pop-ups', { errs: errsOf(P, e0).slice(0, 4), dl: P.dialogs });
  await close(P);

  /* 3 the storage switches ON (SCOPESTORE: per-person read rule) */
  H.SS.on = true; H.SS.writeback = true; H.SS.scope2d = true; H.SS.staff[NEWPM] = { profile: 'pm' }; H.ssBackfill();
  const b2 = await boot('newpm-on', NEWPM, { sw: { gc_senthash_on: true, gc_kvpatch_on: true, gc_rec_read: true, gc_rec_write: true, gc_bigscreen_on: true } });
  await waitFor(b2.A, () => !!(window._gcScope && window._gcScope.stats && window._gcScope.stats().ready), null, 60000);
  await sleep(2500);
  const raw2 = await b2.A.ev(() => ({ jobs: (window._crm.projects || []).map(p => p.id), leads: (window._crm.leads || []).map(l => l.id), est: (window._gcEstimatesState || window._crm.estimates || []).map(e => e.id) }));
  ok('NEW', '3on', !raw2.jobs.includes('POTH') && !raw2.leads.includes('LOTH') && !raw2.est.includes('EOTH'), 'switches ON: another PM\'s job, lead and estimate never reach his page', raw2);
  await view(b2.A, 'leads'); const ld2 = await mainText(b2.A);
  ok('NEW', '3onl', /Fresh Sample Fence/.test(ld2), 'switches ON: his own lead is still there', ld2.slice(0, 200));
  await close(b2.A);
  H.SS.on = false; H.SS.writeback = false; H.SS.scope2d = false;

  /* 6 the phone (a new PM mostly uses a phone) */
  const b3 = await boot('newpm-phone', NEWPM, { phone: true, fresh: true });
  await sleep(2500);
  const pw = await sideways(b3.A);
  const gs3 = (await waitFor(b3.A, () => { const g = document.getElementById('_gcHelpWelcome'); return g && __vis(g) && g.querySelector('[data-rd-first]') ? g.getBoundingClientRect().width : null; }, null, 25000)) || 0;
  await shot(b3.A, 'nh06_phone_home_390');
  ok('NEW', '6', b3.inOk && b3.ready && pw <= 1, 'the new PM on a phone (390 px): signs in, home drawn, no sideways scroll', { pw });
  fr('NEW', '6g', gs3 > 0 && gs3 <= 390, 'the Getting started card fits the phone', { gs3 });
  await shot(b3.A, 'nh06_phone_getting_started_390');
  const ph3 = await b3.A.ev(() => { const w = document.getElementById('_gcHelpWelcome'); if (!w) return null; const r = w.getBoundingClientRect(); return { h: Math.round(r.height), bottom: Math.round(r.bottom), vh: innerHeight }; });
  fr('NEW', '6s', !!ph3 && ph3.h <= ph3.vh * 0.86, 'on the phone the card is a short bottom sheet (its parts folded), its ▶ tour / Later buttons in reach', ph3);
  /* patch HEALTH2: the card never covers the bottom tab bar — every tab (🏠 Home …) is tappable while it is open (elementFromPoint at its centre) */
  await sleep(6500);
  const tb3 = await b3.A.ev(() => { const bar = document.getElementById('gc-fh-tabs'); if (!bar || !bar.getClientRects().length) return null; return [...bar.querySelectorAll('button')].filter(b => b.getClientRects().length).map(b => { const r = b.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { t: b.getAttribute('data-t') || '', ok: !!at && (at === b || b.contains(at)) }; }); });
  ok('NEW', '6t', !!tb3 && tb3.length >= 3 && tb3.every(x => x.ok) && await b3.A.ev(() => !!document.getElementById('_gcHelpWelcome')), 'on the phone (390 px) every bottom tab is tappable while the 👋 Welcome card is open', tb3);
  await b3.A.ev(() => { const d = document.querySelector('#_gcHelpWelcome [data-rd-first]'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } });
  await sleep(400);
  await shot(b3.A, 'nh06_phone_first_days_390');
  await b3.A.ev(() => { const d = document.querySelector('#_gcHelpWelcome [data-rd-first]'); if (d) d.open = false; const h = document.querySelector('#_gcHelpWelcome [data-rd-how]'); if (h) h.open = true; });
  await b3.A.ev(() => { const w = document.getElementById('_gcHelpWelcome'); const d = w && w.querySelector('[data-rd-how]'); if (d) { d.scrollIntoView({ block: 'start' }); const q = d.querySelector('[data-rd-q="lsa"]'); if (q) q.open = true; } });
  await sleep(400);
  await shot(b3.A, 'nh06_phone_how_do_i_390');
  await b3.A.ev(() => { const w = document.getElementById('_gcHelpWelcome'); const d = w && w.querySelector('[data-rd-auto]'); const h = w && w.querySelector('[data-rd-how]'); if (h) h.open = false; if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } });
  await sleep(300);
  await shot(b3.A, 'nh06_phone_automations_row_390');
  await close(b3.A);
  /* the first-days rows are NOT shown to a PM who started long ago (he still gets the plain welcome on a new browser) */
  const b4 = await boot('pm-old', PM, { fresh: true });
  await sleep(9000);
  const ow0 = await b4.A.ev(() => !!document.getElementById('_gcHelpWelcome'));
  ok('NEW', '5o', !ow0, 'a PM who started last year: the card does not open by itself (first 14 days only)', ow0);
  const ow = await b4.A.ev(async () => { window._gcRdStart && window._gcRdStart.open(); await new Promise(z => setTimeout(z, 500)); const w = document.getElementById('_gcHelpWelcome'); return w ? { first: !!w.querySelector('[data-rd-first]'), how: !!w.querySelector('[data-rd-how]') } : null; });
  ok('NEW', '5p', !!ow && !ow.first && ow.how, 'opened from Help, his card has "How do I…" but no "Your first days" list', ow);
  await close(b4.A);
}

/* ═══════════════════════════════ PHONE ═══════════════════════════════ */
async function phonePass(){
  console.log('\n══ PHONE — the main screens at 390 px ══');
  world(); queueReset();
  for (const [who, email, views] of [['pm', PM, ['dashboard', 'leads', 'projects', 'schedule', 'estimates', 'todo']], ['office', OFFICE, ['dashboard', 'todo', 'invoices', 'payroll', 'leads']]]) {
    const { A, inOk } = await boot(who + '-phone', email, { phone: true });
    const e0 = A.errs.length;
    for (const v of views) {
      await view(A, v); await sleep(800);
      const sw = await sideways(A);
      await shot(A, 'ph_' + who + '_' + v + '_390');
      fr('PH', who + '/' + v, sw <= 1, who + ' on a phone: ' + v + ' fits (no sideways scroll)', { sideways: sw });
    }
    if (who === 'pm') {
      await view(A, 'projects'); await sleep(800); await openJob(A, 'PJD1'); await sleep(3000);
      /* patch PHONEJOB (r288): a phone opens the simple job screen; the full job page (with this tab strip) opens on purpose from "🖥 Open the full job page" */
      await A.ev(() => { try { if (window._gcPhoneJob && window._gcPhoneJob.phoneApp()) window._gcPhoneJob.openFull('PJD1'); } catch (e) {} }); await sleep(3000);
      /* the job page's tab strip: no two tab labels on top of each other, each label fits its tab (it scrolls sideways) */
      const tabs = await A.ev(() => { const ov = [...document.querySelectorAll('button')].find(b => /^Overview$/.test((b.textContent || '').trim()) && b.getClientRects().length); if (!ov) return null; const strip = ov.parentElement;
        const R = [...strip.children].filter(c => c.getClientRects().length).map(c => { const r = c.getBoundingClientRect(); return { t: (c.textContent || '').trim().slice(0, 24), l: r.left, r: r.right, fit: c.scrollWidth <= c.clientWidth + 1 }; });
        const over = []; for (let i = 1; i < R.length; i++) if (R[i].l < R[i - 1].r - 1) over.push(R[i - 1].t + ' / ' + R[i].t);
        return { n: R.length, over: over.slice(0, 5), cut: R.filter(x => !x.fit).map(x => x.t).slice(0, 5), scrolls: strip.scrollWidth > strip.clientWidth }; });
      await shot(A, 'ph_pm_job_tabs_390');
      ok('PH', 'pm/jobtabs', !!tabs && tabs.n > 3 && !tabs.over.length && !tabs.cut.length, 'pm on a phone: the job page tabs (Overview · Schedule · Scope · Files & Docs …) do not overlap; the strip scrolls sideways with readable labels', tabs);
 const sw = await sideways(A); await shot(A, 'ph_pm_job_390'); fr('PH', 'pm/job', sw <= 1, 'pm on a phone: the job page fits', { sideways: sw }); }
    ok('PH', who + 'Z', inOk && !errsOf(A, e0).length && !A.dialogs.length, who + ' phone screens: no page errors, no pop-ups', errsOf(A, e0).slice(0, 4));
    await close(A);
  }
}

/* ═══════════════════════════════ the files ═══════════════════════════════ */
function files(){
  console.log('\n══ FILES ══');
  const tmp = path.join(process.env.TMPDIR && fs.existsSync(process.env.TMPDIR) ? process.env.TMPDIR : '/dev/shm', 'rd_' + process.pid + '.html');
  try { fs.copyFileSync(path.join(REPO, 'index.html'), tmp); const out = execFileSync('python3', [path.join(REPO, 'tools/patch_ROLEDAY2.py'), tmp]).toString(); ok('FILE', '1', /already patched/.test(out), 'tools/patch_ROLEDAY2.py on the patched index.html says "already patched"', out.slice(0, 200)); } catch (e) { ok('FILE', '1', false, 'tools/patch_ROLEDAY2.py runs', String(e.message).slice(0, 300)); }
  try { fs.unlinkSync(tmp); } catch (e) {}
  const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const blk = fs.readFileSync(path.join(REPO, 'tools/roleday2_block.js'), 'utf8');
  ok('FILE', '2', html.indexOf(blk.trim()) >= 0, 'index.html carries tools/roleday2_block.js word for word');
  const md = fs.readFileSync(path.join(REPO, 'tools/myday_block.js'), 'utf8');
  ok('FILE', '2m', html.indexOf(md.trim()) >= 0 && !/not the superintendent or APM on any job yet/.test(html), 'index.html still carries tools/myday_block.js word for word (the new My day words in both)');
  for (const f of ['pmjan_block.js', 'leadorigin_ui.js']) { const c = fs.readFileSync(path.join(REPO, 'tools', f), 'utf8'); ok('FILE', '2' + f.slice(0, 2), html.indexOf(c.trim()) >= 0 && /patch ROLEDAY2/.test(c), 'index.html carries tools/' + f + ' word for word (with the ROLEDAY2 edit)'); }
  const fpj = fs.readFileSync(path.join(REPO, 'tools/fieldportal.js'), 'utf8');
  ok('FILE', '2fp', /data-rd-welcome="phone"/.test(html) && /data-rd-welcome="phone"/.test(fpj), 'the phone\'s ❓ Help has 👋 Getting started (index.html and tools/fieldportal.js)');
  ok('FILE', '2w', (html.match(/id = '_gcHelpWelcome'|id='_gcHelpWelcome'/g) || []).length <= 2 && !/gc-rd-start/.test(html), 'one welcome card: no second "Getting started" card');
  ok('FILE', '2p', !/prompt\("Payment amount for Draw/.test(html), 'no prompt() box left on + Pay (the draws table)');
  ok('FILE', '3', !/setInterval|alert\(|confirm\(|prompt\(|navy|#1e3a8a|#0f172a|fetch\(/i.test(blk), 'the new block: no timers, no browser dialogs, no navy, no network calls');
}

try {
  if (run('PM')) await pmDay();
  if (run('OFFICE')) await officeDay();
  if (run('NEWHIRE')) await newHire();
  if (run('PHONE')) await phonePass();
  if (run('FILES') || !ONLY) files();
} catch (e) { rec('BROKEN', 'RUN', '!', 'the walk ran to the end', String(e && e.stack || e).slice(0, 700)); }
finally { for (const A of OPEN.slice()) await close(A); }

const n = k => ROWS.filter(r => r.kind === k).length;
console.log('\nscreenshots (' + SHOTLIST.length + '):\n  ' + SHOTLIST.join('\n  '));
console.log('\nROLEDAY: ' + n('PASS') + ' passed, ' + n('BROKEN') + ' broken, ' + n('FRICTION') + ' friction, ' + n('NOTE') + ' notes');
process.exit(n('BROKEN') ? 1 : 0);
