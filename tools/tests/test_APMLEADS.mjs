// test_APMLEADS.mjs <build-dir> — patch APMLEADS (owner 12/10: "lets add [a 1099 superintendent] as a apm, hes a hybrid role but 1099
// right now as a superintendent but i want to give him leads to bid as a pm"). A second role on a person: Admin → Employees → EDIT →
// "Also works as (2nd role)". Made-up people and data only; roles, never names, in the code.
//   A. node: the patch is in index.html (markers, idempotent re-run on a copy), no alert / confirm / navy in what it adds; the server's
//      job_assigned notice (_lib/jobassign.js leadNotice) reaches a Superintendent + APM like anyone assigned.
//   B. the CRM (offline harness), the owner: EDIT a Superintendent → Employment 1099 + Also works as Assistant PM → Save → the record
//      (role Superintendent, employment 1099, role2 Assistant PM) in the cloud; the second-role list never offers Admin / Office or the
//      main role; the profile shows "+ Assistant PM"; he is in every PM pick-list (_pmList, "Who is the PM on this job?", the APM
//      pickers) — a plain W-2 superintendent is not; Leads → 👤 Assign → him → the lead's PM is him (+ the notify call).
//   C. the CRM, him: the Superintendent's menu (Daily Logs, Sub Portal …) PLUS Leads / Estimates / Estimate Builder; his Leads tab lists
//      the lead assigned to him and not another PM's; he may post bid items like a PM. A plain superintendent: no Leads tab.
// Usage: node test_APMLEADS.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process';
import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..'));
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots/';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}

/* ═════════════ A. node ═════════════ */
console.log('A. node');
const T = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const blk = (T.match(/<script id="gc-patch-apmleads">([\s\S]*?)<\/script>/) || [])[1] || '';
ok('A1 the gc-patch-apmleads block is right after patch RP', !!blk && T.indexOf('<script id="gc-patch-apmleads">') > T.indexOf("console.log('[GC] Role profiles (patch RP)"));
ok('A2 every small edit carries the APMLEADS marker (editor, save, badge, DUPJOB PM / estimator, PMG pickers, ESTTYPES)', (T.match(/APMLEADS(__)? \*\//g) || []).length >= 7 && T.includes('"data-gc-role2":"1"') && T.includes('W._gcRole2Of = role2Of'), (T.match(/APMLEADS(__)? \*\//g) || []).length);
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apml-')); const f = path.join(tmp, 'index.html'); fs.writeFileSync(f, T);
  const out = execFileSync('python3', [path.join(BUILD, 'tools', 'patch_APMLEADS.py'), f], { encoding: 'utf8' });
  ok('A3 the patch re-run says "already patched" and changes nothing', /already patched/.test(out) && fs.readFileSync(f, 'utf8') === T, out);
  fs.rmSync(tmp, { recursive: true, force: true });
}
const added = blk + (T.match(/\/\* APMLEADS: a person's second role[\s\S]*?\/\* APMLEADS \*\//) || [''])[0] + (T.match(/"Also works as \(2nd role\)"[\s\S]*?__GC_PATCH_APMLEADS__/) || [''])[0];
ok('A4 nothing added calls alert() / confirm(), uses navy, or names a person', added.length > 1000 && !/\balert\(|\bconfirm\(/.test(added) && !/#0f2440|#0a1628|navy/i.test(added.replace(/No navy/g, '')) && !/\b(Juan|Wesley|Nick|Glenn|Steven|Brittany|Malcolm)\b/.test(added), added.length);
ok('A5 the second role is only a work role (Assistant PM, Project Manager, Estimator, Superintendent) — never Admin / Office', /var R2_OK = \['Assistant PM', 'Project Manager', 'Estimator', 'Superintendent'\];/.test(T));
{
  const FN = path.join(BUILD, 'netlify/functions');
  const JA = require(path.join(FN, '_lib/jobassign.js'));
  const people = { users: [{ id: 'u1', name: 'Olive Owner', email: 'oowner@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
    { id: 'u9', name: 'Hal Hybrid', email: 'hhybrid@grayco-cs.com', role: 'Superintendent', role2: 'Assistant PM', employment: '1099', active: true }], staff: [] };
  const posts = []; let store = null;
  Object.assign(JA._D, { now: () => Date.parse('2026-12-10T10:00:00-06:00'), people: async () => people, kvCas: async (k, f) => { const v = f(store); if (v !== undefined) store = v; return { ok: true }; },
    post: async m => { posts.push(m); return true; }, target: async () => 'assignee', textsOn: async () => false, quiet: async () => false });
  const r = await JA.leadNotice({ id: 'LX1', name: 'Sample roof bid', pm: 'Hal Hybrid', bidDue: '2026-12-18' }, 'hhybrid@grayco-cs.com', { by: 'oowner@grayco-cs.com', byName: 'Olive Owner' });
  ok('A6 server: a lead assigned to a Superintendent + APM → his 🔔 notice ("you are the Project Manager on the lead …") — no role filter', r.told === 1 && posts.length === 1 && /@Hal Hybrid — you are the Project Manager on the lead “Sample roof bid”/.test(posts[0].text) && posts[0].notify[0].e === 'hhybrid@grayco-cs.com', { r, posts });
}

/* ═════════════ B / C. the CRM ═════════════ */
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const OWN = 'oowner@grayco-cs.com', HYB = 'jdemo@grayco-cs.com', W2S = 'wwtwo@grayco-cs.com', PMX = 'ppm@grayco-cs.com';
H.ACCOUNTS[OWN] = { id: 'u-olive', name: 'Olive Owner', role: 'admin' };
H.ACCOUNTS[HYB] = { id: 'u-jdemo', name: 'Juan Demo', role: 'staff' };
H.ACCOUNTS[W2S] = { id: 'u-wade', name: 'Wade Wtwo', role: 'staff' };
H.ACCOUNTS[PMX] = { id: 'u-pat', name: 'Pat PM', role: 'staff' };
H.resetCloud();
const at = new Date().toISOString();
H.cset('users', [
  { id: 'u1', name: 'Olive Owner', email: OWN, role: 'Admin', payType: 'owner', active: true, phone: '9015550100' },
  { id: 'u3', name: 'Pat PM', email: PMX, role: 'Project Manager', active: true, phone: '9015550111', title: 'PM' },
  { id: 'u9', name: 'Juan Demo', email: HYB, role: 'Superintendent', active: true, phone: '9015550199', title: 'Superintendent' },
  { id: 'u7', name: 'Wade Wtwo', email: W2S, role: 'Superintendent', active: true, phone: '9015550177', payType: 'hourly', hourlyRate: '30' }]);
H.cset('leads', [
  { id: 'LJ1', client: 'Sample Homeowner', name: 'Roof replacement — 14 Sample Cv', address: '14 Sample Cv, Memphis TN', stage: 'New Lead', type: 'Residential', createdAt: at, updatedAt: at },
  { id: 'LP1', client: 'Other Homeowner', name: 'Siding repair — 9 Demo Ln', address: '9 Demo Ln, Memphis TN', stage: 'New Lead', type: 'Residential', pm: 'Pat PM', createdAt: at, updatedAt: at }]);
H.cset('projects', [{ id: 'PJ1', name: 'Sample Office TI', client: 'Sample GC Inc.', pm: 'Pat PM', superintendent: 'Juan Demo', status: 'Active', type: 'Commercial TI' }]);
['vendors', 'subs', 'invs', 'timesheets', 'punch', 'projectDocs', 'expenses', 'schedule', 'estimates'].forEach(k => H.cset(k, []));
const PORTAL = [], NOTIFY = [];
H.onFn('portal-access', ({ body }) => { PORTAL.push(body); if (body.action === 's-link') return { ok: true, active: true, url: 'https://portal.example.test/#t=' + 'L'.repeat(43) }; return { ok: true }; });
H.onFn('bid-inbox', ({ body, query }) => { if (query && query.notify) NOTIFY.push(body); return { ok: true, sent: 1 }; });
const HJS = () => {
  window.__vis = e => { if (!e) return false; const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 1 && r.height > 1 && st.visibility !== 'hidden' && st.display !== 'none' && !!e.offsetParent; };
  window.__setV = (el, v) => { const P = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(P, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  window.__btn = (re, root) => [...(root || document).querySelectorAll('button')].filter(__vis).find(b => new RegExp(re).test((b.innerText || '').trim()));
  window.__row = name => [...document.querySelectorAll('#root tr')].filter(__vis).find(tr => (tr.innerText || '').includes(name));
  window.__nav = () => [...document.querySelectorAll('nav button, aside button')].map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
};
const OPEN = [];
async function desk(email, who){
  const c = await H.computer(who, { build: BUILD, init: [() => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} }] }); OPEN.push(c);
  await H.signIn(c, email, 9000);
  await H.waitFor(c, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 4 && (window._crm.leads || []).length >= 2), null, 60000);
  await sleep(3000); await c.ev(HJS);
  return c;
}
async function dsf2(c){ if (c.__cdp) return c.__cdp; const cdp = await c.ctx.newCDPSession(c.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }); c.__cdp = cdp; return cdp; }
/* a screenshot at deviceScaleFactor 2 (Chromium's own capture under the 2x override) */
async function shot2(c){ const cdp = await dsf2(c); const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); return Buffer.from(r.data, 'base64'); }
const errsOf = c => c.errs.filter(e => !/ResizeObserver|Failed to load resource|net::ERR|AbortError|Load failed/i.test(e));

console.log('B. the CRM — the owner sets him up');
const A = await desk(OWN, 'owner');
const BR = A.b;
const shots = [];
{
  const opened = await A.ev(async () => {
    window._setView('admin'); await new Promise(z => setTimeout(z, 2500));
    for (let i = 0; i < 8 && !__row('Juan Demo'); i++) { const bk = __btn('Back to Employees'); if (bk) bk.click(); else { const b = __btn('Employees'); if (b) b.click(); } await new Promise(z => setTimeout(z, 1000)); }
    return !!__row('Juan Demo');
  });
  ok('B1 ⚙ Admin → 👤 Employees lists him', opened);
  const ed = await A.ev(async () => {
    const tr = __row('Juan Demo'); const b = tr && [...tr.querySelectorAll('button')].find(x => (x.innerText || '').trim() === 'EDIT'); if (!b) return { err: 'no EDIT' }; b.click();
    await new Promise(z => setTimeout(z, 900));
    const s2 = document.querySelector('select[data-gc-role2]');
    return { s2: !!s2, value: s2 && s2.value, opts: s2 ? [...s2.options].map(o => o.text) : [] };
  });
  ok('B2 EDIT: "Also works as (2nd role)" — none by default; offers Assistant PM / Project Manager / Estimator, never Admin / Office or his main role', ed.s2 && ed.value === '' && JSON.stringify(ed.opts) === JSON.stringify(['— no second role —', 'Assistant PM', 'Project Manager', 'Estimator']), ed);
  const set = await A.ev(async () => {
    __setV(document.querySelector('select[data-gc-employment]'), '1099'); await new Promise(z => setTimeout(z, 400));
    __setV(document.querySelector('select[data-gc-role2]'), 'Assistant PM'); await new Promise(z => setTimeout(z, 500));
    const n = document.querySelector('[data-gc-role2-note]');
    const role = [...document.querySelectorAll('#root select')].find(s => [...s.options].some(o => o.text === 'Superintendent') && !s.hasAttribute('data-gc-role2'));
    const box = document.querySelector('select[data-gc-role2]').closest('div').parentElement; box.scrollIntoView({ block: 'center' });
    return { note: n && n.innerText, role: role && role.value };
  });
  ok('B3 Role stays Superintendent, Employment 1099, Also works as Assistant PM — the note says what it adds', set.role === 'Superintendent' && /Second role: Assistant PM/.test(set.note || '') && /Leads, Estimates/.test(set.note || ''), set);
  await dsf2(A); await sleep(400);
  shots.push(await shot2(A));
  await A.ev(async () => { __btn('^Save Changes$').click(); await new Promise(z => setTimeout(z, 800)); });
  let cu = null;
  for (let i = 0; i < 60; i++) { cu = (H.cget('users') || []).find(x => x && x.id === 'u9'); if (cu && cu.role2 === 'Assistant PM' && cu.employment === '1099') break; await sleep(500); }
  ok('B4 Save → the cloud record: role Superintendent, employment 1099, role2 Assistant PM', !!cu && cu.role === 'Superintendent' && cu.employment === '1099' && cu.role2 === 'Assistant PM', cu && { r: cu.role, e: cu.employment, r2: cu.role2 });
  const w2 = (H.cget('users') || []).find(x => x && x.id === 'u7');
  ok('B4 …the other people are untouched (no role2 written on them)', !!w2 && !('role2' in w2) && w2.role === 'Superintendent');
  const inPage = await H.waitFor(A, () => { const u = (window._crm.users || []).find(x => x && x.id === 'u9'); return !!(u && u.role2 === 'Assistant PM'); }, null, 30000);   /* the page's list holds the saved record (a sync pass may land in between) */
  ok('B4 …and the page\'s people list holds it', !!inPage);
  const badge = await A.ev(async () => {
    window._setView('admin'); await new Promise(z => setTimeout(z, 800));
    for (let i = 0; i < 6 && !document.querySelector('[data-gc-role2-badge]'); i++) { const tr = __row('Juan Demo'); if (tr) { const b = [...tr.querySelectorAll('button')].find(x => /Profile/.test(x.innerText || '')); if (b) b.click(); } await new Promise(z => setTimeout(z, 1200)); }
    const b = document.querySelector('[data-gc-role2-badge]'); return b ? b.innerText : '';
  });
  ok('B5 his profile shows "+ Assistant PM" beside Superintendent', badge === '+ Assistant PM', badge);
  const lists = await A.ev(() => {
    const U = window._crm.users || [], J = U.find(u => u.name === 'Juan Demo'), Wd = U.find(u => u.name === 'Wade Wtwo');
    return { pmList: (window._pmList(U) || []).map(u => u.name), gcPMList: window._gcPMList(), canJ: window._gcCanPMUser(J), canW: window._gcCanPMUser(Wd),
      apms: window._gcPeople.apms().map(u => u.name), supers: window._gcPeople.supers().map(u => u.name), est: window._gcCanEstimate('Juan Demo'), rec: J && { r: J.role, r2: J.role2, e: J.employment, n: U.filter(u => u.name === 'Juan Demo').length } };
  });
  ok('B6 he is offered as PM (job PM select, "Who is the PM on this job?", PMG APM picker) and stays a superintendent; a plain W-2 superintendent is not a PM',
    lists.pmList.includes('Juan Demo') && lists.gcPMList.includes('Juan Demo') && lists.canJ === true && lists.apms.includes('Juan Demo') && lists.supers.includes('Juan Demo') && lists.canW === false && !lists.pmList.includes('Wade Wtwo') && !lists.apms.includes('Wade Wtwo'), lists);
  const asg = await A.ev(async () => {
    window._setView('leads'); await new Promise(z => setTimeout(z, 2500));
    const b = [...document.querySelectorAll('#gc-leads-hub [data-gcl-asg]')].filter(__vis).find(x => { const tr = x.closest('tr'); return tr && /14 Sample Cv/.test(tr.innerText || ''); });
    if (!b) return { err: 'no Assign button' };
    b.click(); await new Promise(z => setTimeout(z, 600));
    const pk = document.getElementById('gcl-asgpick'); const names = pk ? [...pk.querySelectorAll('[data-asg-to]')].map(x => x.getAttribute('data-asg-to')) : [];
    const me = pk && pk.querySelector('[data-asg-to="Juan Demo"]'); if (!me) return { err: 'not offered', names };
    me.click(); await new Promise(z => setTimeout(z, 2500));
    const l = (window._crm.leads || []).find(x => x.id === 'LJ1');
    const tr = [...document.querySelectorAll('#gc-leads-hub tr')].filter(__vis).find(t => /14 Sample Cv/.test(t.innerText || ''));
    if (tr) tr.scrollIntoView({ block: 'center' });
    return { names, pm: l && l.pm, row: tr ? tr.innerText.replace(/\s+/g, ' ') : '' };
  });
  ok('B7 Leads → 👤 Assign offers him; picked → the lead\'s PM is him and the row shows him', !asg.err && asg.names.includes('Juan Demo') && asg.pm === 'Juan Demo' && /Juan Demo/.test(asg.row), asg);
  await sleep(1500);
  ok('B7 …and the page asks the server to tell him (bid-inbox ?notify=1 with the lead) — the server texts / 🔔 him by his people record', NOTIFY.some(b => b && b.lead && b.lead.id === 'LJ1' && b.lead.pm === 'Juan Demo' && b.manual === true), NOTIFY.slice(-2));
  for (let i = 0; i < 40; i++) { const l = (H.cget('leads') || []).find(x => x && x.id === 'LJ1'); if (l && l.pm === 'Juan Demo') break; await sleep(500); }
  ok('B7 …the assignment reaches the cloud', ((H.cget('leads') || []).find(x => x && x.id === 'LJ1') || {}).pm === 'Juan Demo');
  shots.push(await shot2(A));
  ok('B no page errors and no browser dialogs (owner)', !errsOf(A).length && !A.dialogs.length, { e: errsOf(A).slice(0, 4), d: A.dialogs });
  await A.close();
}

console.log('C. the CRM — him, and a plain superintendent');
{
  const J = await desk(HYB, 'hybrid');
  await sleep(1500);
  const me = await J.ev(async () => {
    const nav = __nav(); const st = window._gcRole2.state();
    window._setView('leads'); await new Promise(z => setTimeout(z, 3000));
    const txt = document.body.innerText;
    let bi = null; try { bi = window._gcEstTypes && window._gcEstTypes.bids ? window._gcEstTypes.bids.canPost() : (window._gcBidItems && window._gcBidItems.canPost ? window._gcBidItems.canPost() : null); } catch (e) { bi = 'err'; }
    return { nav, st, role: window._gcRP.role(), mine: /14 Sample Cv/.test(txt), other: /9 Demo Ln/.test(txt), bi };
  });
  const has = t => me.nav.some(x => x.includes(t));
  ok('C1 his menu keeps the Superintendent\'s tabs (Site Book, Daily Logs, Sub Portal) and his app stays the Superintendent\'s', has('Site Book') && has('Daily Logs') && has('Sub Portal') && me.role === 'Superintendent', me.nav);
  ok('C2 …plus the Assistant PM\'s: Leads, Estimates (Estimate Builder) — before My Profile', has('Leads') && has('Estimates') && me.st.role2 === 'Assistant PM' && me.st.added.includes('leads') && me.st.added.includes('estbuilder') && me.nav.findIndex(x => /Leads/.test(x)) < me.nav.findIndex(x => /My Profile/.test(x)), me);
  ok('C2 …never the admin / pay / office tabs', !has('Payroll') && !has('Admin') && !has('Accounting') && !has('Invoices') && !has('Vendors'), me.nav);
  ok('C3 his Leads tab lists the lead assigned to him and not another PM\'s', me.mine && !me.other, me);
  if (me.bi !== null) ok('C4 he may post bid items on an estimate like a PM (ESTTYPES)', me.bi === true, me.bi);
  await dsf2(J); await sleep(500);
  shots.push(await shot2(J));
  ok('C no page errors and no browser dialogs (him)', !errsOf(J).length && !J.dialogs.length, { e: errsOf(J).slice(0, 4), d: J.dialogs });
  await J.close();
  const S = await desk(W2S, 'w2super');
  const w = await S.ev(() => ({ nav: __nav(), st: window._gcRole2.state() }));
  ok('C5 a plain superintendent (no second role): no Leads / Estimates tab — unchanged', !w.nav.some(x => /Leads|Estimates/.test(x)) && w.nav.some(x => /Daily Logs/.test(x)) && w.st.role2 === '' && !w.st.added.length, w);
  await S.close();
}

/* the screenshot: the owner's setup, the lead with him picked, his own Leads tab — one picture, deviceScaleFactor 2 */
try {
  const ctx2 = await BR.newContext({ viewport: { width: 1468, height: 900 }, deviceScaleFactor: 2 }); const p = await ctx2.newPage();
  await p.route('**/*', r => r.abort());   /* nothing leaves: the picture is made from the three shots (data: URLs) */
  ok('S the three shots were taken at deviceScaleFactor 2', shots.length === 3 && shots.every(b => b.readUInt32BE(16) === 2880), shots.map(b => b.readUInt32BE(16)));
  const lab = ['1. ⚙ Admin → 👤 Employees → EDIT: Role Superintendent · Employment 1099 contractor · Also works as Assistant PM', '2. Leads → 👤 Assign → him (the owner\'s Leads list)', '3. Signed in as him: the Superintendent\'s tabs + Leads / Estimates, his lead only'];
  await p.setContent('<html><body style="margin:0;background:#fff;font:600 20px Arial,sans-serif;color:#111">' + shots.map((b, i) => '<div style="padding:10px 14px">' + lab[i] + '</div><img style="width:1440px;display:block;border-top:1px solid #ddd;border-bottom:1px solid #ddd" src="data:image/png;base64,' + b.toString('base64') + '">').join('') + '</body></html>');
  await sleep(500);
  const out = path.join(SHOTS, 'apmleads_1.png');
  await p.screenshot({ path: out, fullPage: true });
  ok('S the screenshot is saved (deviceScaleFactor 2): ' + out, fs.existsSync(out) && fs.readFileSync(out).readUInt32BE(16) === 2936);
  await ctx2.close();
} catch (e) { ok('S the screenshot', false, String(e && e.message || e)); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }

console.log('APMLEADS: ' + pass + ' passed, ' + fail + ' failed — ' + (fail ? 'FAIL' : 'PASS'));
process.exit(fail ? 1 : 0);
