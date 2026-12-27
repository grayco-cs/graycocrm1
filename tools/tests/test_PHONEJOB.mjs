// test_PHONEJOB.mjs <repo> [shot-dir] — patch PHONEJOB (owner 12/19: "This looks like the app but it also looks like desktop version in
// the app… it doesn't look like a real version we have. The app is simple"). Offline harness, made-up people / jobs only.
//   A. node: the block = tools/phonejob.js word for word, once; a re-run of tools/patch_PHONEJOB.py on a copy says "already patched";
//      no alert / confirm / prompt in the block.
//   B. a PM on an iPhone (390 × 844, touch, iPhone user agent), tapping like a person:
//      · the 📌 Follow-up To-Do card's Open → the simple phone job screen for that job (not the desktop job page: no ← All Projects,
//        Generate Proposal, Edit Project, Request a COI on the screen) — on the base build this landed on the desktop job page;
//      · ◫ My Jobs → the job, 📅 My Schedule → a row, Home → a schedule row: the phone job screen (as before);
//      · a link that goes through the CRM's _navToJob / _openJobDetail (the To-Do rows, alerts …): the phone job screen;
//      · the phone job screen has "🖥 Open the full job page"; a tap opens the desktop job page and it stays (not bounced back);
//        leaving it and opening a job again → the phone job screen.
//   C. the owner (Admin) on an iPhone: the 📌 Follow-up card's Open → the phone job screen; My Jobs → the job; the full-page link.
//   D. the owner on a computer (1440 px): the desktop job page is unchanged — _navToJob opens it with every one of its header buttons
//      (← All Projects, Open in GrayCo Photos, Customer portal, Generate Proposal, Put on bid portal, Give to a sub, Edit Project, Bid
//      items, Archive job, Email, Request a COI) and its tabs; no phone link on it.
//   E. no page errors, no pop-ups.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PHONEJOB.mjs <repo> [shot-dir]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || process.env.PHONEJOB_SHOTS || path.join(process.env.TMPDIR || os.tmpdir(), 'gc-shots', 'phonejob');
const TAG = process.env.PHONEJOB_TAG || 'after';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

console.log('A. node');
{
  const t = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const jsP = path.join(REPO, 'tools', 'phonejob.js');
  const js = fs.existsSync(jsP) ? fs.readFileSync(jsP, 'utf8').replace(/\n+$/, '') : '';
  ok(t.split('<script id="gc-patch-phonejob">').length === 2 && !!js && t.indexOf('<script id="gc-patch-phonejob">\n' + js + '\n</script><!-- /PHONEJOB -->') >= 0, 'the PHONEJOB block is on the page once, word for word tools/phonejob.js');
  ok(!!js && !/\b(alert|confirm|prompt)\s*\(/.test(js), 'no alert / confirm / prompt in the block');
  const py = path.join(REPO, 'tools', 'patch_PHONEJOB.py');
  if (fs.existsSync(py)) {
    const d = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'pj-')); fs.copyFileSync(path.join(REPO, 'index.html'), path.join(d, 'index.html'));
    let out = ''; try { out = execFileSync('python3', ['-B', py, path.join(d, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
    ok(/already patched/.test(out), 'patch re-run: "already patched"', out);
    fs.rmSync(d, { recursive: true, force: true });
  } else ok(false, 'tools/patch_PHONEJOB.py is there');
}

const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, waitFor } = H;
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ADM = byId('u-wesley'), PM = byId('u-pm');   /* the harness's made-up admin and PM sign-ins (gated by ROLE below) */
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
function world(){
  H.resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Office Demo', email: 'office.demo@example.test', role: 'Office Manager', active: true },
    { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
  cset('projects', [
    { id: 'PJ1', autoPO: 'R7001', name: 'Sample Kitchen Job', client: 'Pat Sample', address: '11 Sample St, Memphis TN', pm: 'Demo PM', status: 'active', contract: 50000, contractSigned: true, type: 'Residential Reno', createdAt: ago(20), updatedAt: ago(1) },
    { id: 'PJ2', autoPO: 'R7002', name: 'Sample Deck Job', client: 'Lou Sample', address: '12 Sample St, Memphis TN', pm: 'Demo PM', status: 'active', contract: 20000, contractSigned: true, type: 'Residential Reno', createdAt: ago(10), updatedAt: ago(2) }]);
  cset('leads', [{ id: 'LD1', name: 'Sample Porch Lead', client: 'Kim Sample', phone: '901-555-0111', address: '13 Sample St, Memphis TN', stage: 'Contacted', pm: 'Demo PM', assignedTo: 'Demo PM', createdAt: ago(3), updatedAt: ago(3) }]);
  cset('schedule', [
    { id: 'SC1', pid: 'PJ1', title: 'Demo framing', job: 'Sample Kitchen Job', date: ymd(0), start: ymd(0), end: ymd(0), startTime: '09:00', assignee: 'Demo PM', assignedTo: 'Demo PM', type: 'work' },
    { id: 'SC2', pid: 'PJ2', title: 'Demo site walk', job: 'Sample Deck Job', date: ymd(0), start: ymd(0), end: ymd(0), startTime: '13:00', assignee: 'Demo PM', assignedTo: 'Demo PM', type: 'appointment' }]);
  ['subs', 'vendors', 'invs', 'timesheets', 'projectDocs', 'expenses', 'customers', 'dailyLogs', 'estimates', 'punch'].forEach(k => cset(k, []));
  cset('gc_automation_pause', { on: false });
  /* a 📌 Follow-up on a job for each person (how patch NUDGE stores one) */
  const at = ago(0.01);
  const nudge = (to, name, from, pid, jn) => ({ id: 'NUDGE_J_' + pid + '_' + name.replace(/\W/g, ''), kind: 'nudge', label: '📌 Follow-up from ' + from.split(' ')[0] + ': Call the customer — ' + jn, note: 'from ' + from.split(' ')[0],
    addedBy: from, updatedAt: at, addedAt: at, assignees: [to], assignee: name, personal: true, shared: false, self: false, prio: 'high', due: '', nudgeKind: 'job', nudgeId: pid, nudgeName: jn, pid,
    lastNudgeAt: at, seenAt: '', seenBy: '', done: false, deleted: false, repeats: 1, nudges: [{ at, by: from, reason: 'Call the customer', note: '' }] });
  cset('gc_office_tasks', [nudge(PM, 'Demo PM', 'Demo Owner', 'PJ1', 'Sample Kitchen Job'), nudge(ADM, 'Demo Owner', 'Office Demo', 'PJ2', 'Sample Deck Job')]);
}
const NOLINK = `document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"]'); if (a) e.preventDefault(); }, true);`;
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const SEEN = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const PHONEUA = `(() => { try { Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ${JSON.stringify(UA)}, configurable: true }); Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5, configurable: true }); } catch (e) {} })()`;
const NOISE = /ResizeObserver|Failed to fetch|NetworkError|Load failed|AbortError|net::ERR/i;
async function boot(who, email, phone){
  const A = await H.computer(who, Object.assign({ build: REPO, init: [NOLINK, NOWRONG, SEEN].concat(phone ? [PHONEUA] : []) }, phone ? { mobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } }));
  await H.signIn(A, email, 30000);
  await waitFor(A, () => !!(window._setView && window._crm && (window._crm.projects || []).length >= 2 && (window._crm.users || []).length >= 3), null, 120000);
  await sleep(4000);
  return A;
}
const shot = async (A, n) => { try { await A.page().screenshot({ path: path.join(SHOTS, TAG + '_' + n) }); } catch (e) {} return TAG + '_' + n; };
/* what is ON the screen (a control counts only where a finger would reach it — nothing of the phone app over it) */
const screen = A => A.ev(() => {
  const vis = e => !!e && e.isConnected && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length > 0;
  const onTop = b => { const r = b.getBoundingClientRect(); if (r.bottom <= 0 || r.top >= innerHeight || r.width < 2) return false; const t = document.elementFromPoint(Math.min(innerWidth - 2, Math.max(1, r.left + Math.min(12, r.width / 2))), Math.min(innerHeight - 2, Math.max(1, r.top + r.height / 2))); return !!t && (b.contains(t) || t.contains(b)); };
  const DESK = ['All Projects', 'Generate Proposal', 'Edit Project', 'Request a COI', 'Upload plan set', 'Bid items'];
  const desk = DESK.filter(w => [...document.querySelectorAll('main button')].some(b => vis(b) && b.textContent.replace(/\s+/g, ' ').indexOf(w) >= 0 && onTop(b)));
  const dash = document.getElementById('_gcJobDash'), cj = window._gcCurrentJob;
  const full = dash && dash.querySelector('[data-pj-full]');
  return { dash: vis(dash), dashPid: cj && typeof cj === 'object' ? cj.id : (cj || ''), dashName: dash ? (dash.innerText || '').slice(0, 300) : '', desk, fullLink: !!full && vis(full), fullTxt: full ? full.textContent.trim() : '', view: localStorage.getItem('grayco_view') };
});
/* a finger on the visible control whose text matches (scrolled into view first) */
async function tap(A, re, sel){
  const r = await A.ev(([src, sel]) => { const re = new RegExp(src); const vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const L = [...document.querySelectorAll(sel || 'button,[role=button],a')].filter(b => vis(b) && re.test((b.innerText || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()));
    L.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return ra.width * ra.height - rb.width * rb.height; });
    for (const b of L) { let r = b.getBoundingClientRect(); if (r.bottom <= 0 || r.top >= innerHeight - 80) { b.scrollIntoView({ block: 'center' }); r = b.getBoundingClientRect(); } if (r.bottom <= 0 || r.top >= innerHeight) continue;
      const x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 20); const t = document.elementFromPoint(x, y); if (t && (b.contains(t) || t.contains(b))) return { x, y, txt: (b.innerText || '').replace(/\s+/g, ' ').slice(0, 60) }; }
    return null; }, [re.source, sel || null]);
  if (!r) return null;
  await A.page().touchscreen.tap(r.x, r.y);
  await sleep(1800);
  return r;
}
const homeTab = async A => { await tap(A, /Home$/, '#gc-fh-tabs button'); await sleep(800); };
const gotIt = async A => { for (let i = 0; i < 3; i++) { const r = await tap(A, /^✓ Got it$/); if (!r) break; } };
/* the 📌 Follow-up: the computer's card is kept off the phone app (patch TYPECALM); its row stands in ⚡ Needs you on the phone's Home (patch FUPHONE) */
async function followUpOpen(A){
  for (let i = 0; i < 25; i++) {
    const c = await A.ev(() => { const b = [...document.querySelectorAll('#_gcJobPick .gc-pmf-need button')].filter(b => b.getClientRects().length && /Follow-up from/.test(b.innerText))[0]; if (!b) return null; b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, t = document.elementFromPoint(x, y); return t && b.contains(t) ? { txt: b.innerText.replace(/\s+/g, ' ').slice(0, 140), x, y } : null; });
    if (!c) { await sleep(1000); continue; }
    await shot(A, 'followup_row.png'); await A.page().touchscreen.tap(c.x, c.y); await sleep(3500); return c.txt;
  }
  return null;
}
const simple = (s, name) => s.dash && !s.desk.length && (!name || s.dashName.indexOf(name) >= 0);
const errsOf = A => A.errs.filter(e => !NOISE.test(e));

try {
  world();
  /* ── B. the PM on an iPhone ── */
  console.log('B. a PM on an iPhone (390 px), tapping');
  const P = await boot('pm-phone', PM, true);
  const fu = await followUpOpen(P);
  let s = await screen(P); const sB1 = await shot(P, 'pm_followup_open.png');
  ok(!!fu && simple(s, 'Sample Kitchen Job') && s.dashPid === 'PJ1', 'PM: the 📌 Follow-up card → Open → the simple phone job screen for that job (no desktop job page) [' + sB1 + ']', { fu, s });
  ok(s.fullLink && /Open the full job page/.test(s.fullTxt), 'PM: the phone job screen has "🖥 Open the full job page"', s);
  await homeTab(P); await gotIt(P);
  await tap(P, /Jobs$/, '#gc-fh-tabs button'); await tap(P, /^Sample Deck Job/);
  s = await screen(P); const sB2 = await shot(P, 'pm_myjobs_job.png');
  ok(simple(s, 'Sample Deck Job'), 'PM: ◫ My Jobs → the job → the phone job screen [' + sB2 + ']', s);
  await homeTab(P); await gotIt(P);
  await tap(P, /My Schedule$/, '#gc-fh-tabs button'); await tap(P, /Demo framing/);
  s = await screen(P); const sB3 = await shot(P, 'pm_myschedule_row.png');
  ok(simple(s, 'Sample Kitchen Job'), 'PM: 📅 My Schedule → a row → the phone job screen [' + sB3 + ']', s);
  await homeTab(P); await gotIt(P);
  await tap(P, /Demo site walk/);
  s = await screen(P);
  ok(simple(s, 'Sample Deck Job'), 'PM: Home → a schedule row → the phone job screen', s);
  /* the CRM's own job links (To-Do rows, alerts, approvals' "open the job" …) go through _navToJob / _openJobDetail */
  await homeTab(P); await gotIt(P);
  await P.ev(() => window._navToJob('PJ1')); await sleep(3000);
  s = await screen(P);
  ok(simple(s, 'Sample Kitchen Job'), 'PM: a job link through the CRM\'s _navToJob → the phone job screen', s);
  await homeTab(P); await gotIt(P);
  await P.ev(() => { window._setView('projects'); setTimeout(() => window._openJobDetail(window._crm.projects.find(p => p.id === 'PJ2')), 250); }); await sleep(3000);
  s = await screen(P);
  ok(simple(s, 'Sample Deck Job'), 'PM: Jobs view + _openJobDetail (how other links open a job) → the phone job screen', s);
  /* the full page, on purpose */
  const tf = await tap(P, /Open the full job page/);
  await sleep(4000);
  s = await screen(P); const sB4 = await shot(P, 'pm_full_page.png');
  ok(!!tf && !s.dash && s.desk.indexOf('All Projects') >= 0 && s.desk.indexOf('Edit Project') >= 0, '🖥 Open the full job page → the desktop job page, and it stays (4 s) [' + sB4 + ']', { tf, s });
  await tap(P, /All Projects/, 'main button'); await sleep(1500);
  await homeTab(P); await gotIt(P);
  await tap(P, /Jobs$/, '#gc-fh-tabs button'); await tap(P, /^Sample Kitchen Job/);
  s = await screen(P);
  ok(simple(s, 'Sample Kitchen Job'), 'PM: after leaving the full page, a job opens on the phone job screen again', s);
  ok(errsOf(P).length === 0 && !P.dialogs.length, 'PM phone: no page errors, no pop-ups', [errsOf(P).slice(0, 4), P.dialogs]);
  await P.close();

  /* ── C. the owner (Admin) on an iPhone ── */
  console.log('C. the owner (Admin) on an iPhone');
  world();
  const Q = await boot('admin-phone', ADM, true);
  const fu2 = await followUpOpen(Q);
  s = await screen(Q); const sC1 = await shot(Q, 'admin_followup_open.png');
  ok(!!fu2 && simple(s, 'Sample Deck Job') && s.dashPid === 'PJ2', 'Admin: the 📌 Follow-up card → Open → the simple phone job screen (no desktop job page) [' + sC1 + ']', { fu2, s });
  ok(s.fullLink, 'Admin: the phone job screen has "🖥 Open the full job page"', s);
  await homeTab(Q); await gotIt(Q);
  await tap(Q, /Jobs$/, '#gc-fh-tabs button'); await tap(Q, /^Sample Kitchen Job/);
  s = await screen(Q); const sC2 = await shot(Q, 'admin_myjobs_job.png');
  ok(simple(s, 'Sample Kitchen Job'), 'Admin: ◫ Jobs → the job → the phone job screen [' + sC2 + ']', s);
  await Q.ev(() => window._navToJob('PJ2')); await sleep(3000);
  s = await screen(Q);
  ok(simple(s, 'Sample Deck Job'), 'Admin: a job link through _navToJob → the phone job screen', s);
  ok(errsOf(Q).length === 0 && !Q.dialogs.length, 'Admin phone: no page errors, no pop-ups', [errsOf(Q).slice(0, 4), Q.dialogs]);
  await Q.close();

  /* ── D. the desktop is unchanged ── */
  console.log('D. the owner on a computer (1440 px)');
  world();
  const C = await boot('admin-desk', ADM, false);
  await C.ev(() => window._navToJob('PJ1')); await sleep(4000);
  /* patch JOBMORE (12/22): the everyday buttons stay out, the rest are in ⋯ More beside them */
  const more = await C.ev(() => { const m = document.querySelector('.gc-jobhead .gc-toprow > [data-jmk=more]'); if (!m) return []; m.click(); const l = [...document.querySelectorAll('#gc-jobmore button')].map(b => b.textContent.replace(/\s+/g, ' ').trim()); m.click(); return l; });
  const desk = await C.ev(() => {
    const vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const L = [...document.querySelectorAll('main button')].filter(vis).map(b => b.textContent.replace(/\s+/g, ' ').trim());
    return { field: document.documentElement.classList.contains('_fieldmode'), dash: !!document.getElementById('_gcJobDash'), full: !!document.querySelector('[data-pj-full]'), btns: L.slice(0, 80), h1: (document.querySelector('main h1') || {}).textContent || '' };
  });
  const sD = await shot(C, 'desktop_job.png');
  const WANT = ['All Projects', 'GrayCo Photos', 'Customer portal', 'Generate Proposal', 'Put on bid portal', 'Give to a sub', 'Edit Project', 'Bid items', 'Archive job', 'Email', 'Request a COI', 'Overview', 'Schedule', 'Files & Docs', 'Invoices & Payments'];
  const missing = WANT.filter(w => !desk.btns.concat(more).some(b => b.indexOf(w) >= 0));
  ok(!desk.field && !desk.dash && /Sample Kitchen Job/.test(desk.h1) && !missing.length, 'desktop: _navToJob opens the desktop job page with all its header buttons (' + WANT.join(' · ') + ') [' + sD + ']', { missing, desk });
  ok(!desk.full, 'desktop: no phone "Open the full job page" link anywhere');
  ok(errsOf(C).length === 0 && !C.dialogs.length, 'desktop: no page errors, no pop-ups', [errsOf(C).slice(0, 4), C.dialogs]);
  await C.close();
} catch (e) { ok(false, 'the walk stopped: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }

console.log('\nPHONEJOB ' + pass + ' pass, ' + fail + ' fail · screenshots: ' + SHOTS);
process.exit(fail ? 1 : 0);
