// test_OWN1209.mjs <build-dir> — patch OWN1209, the owner's answers of 12/9. Offline harness, made-up data, titles only (roles, never names).
//   A. the page / files: patch_OWN1209.py is idempotent ("already patched"); 📋 Paste a text is off the Home lists (HOME est / office,
//      QUICK); positions-core (page = netlify copy = catalog): Senior PM has a PM's own scope and no team capabilities; bid-hub lets the
//      office run the clean-up and answers the archived ids; no alert / confirm in the block.
//   B. Projects (desktop, an Owner, 252 jobs): 100 rows, "Show more" → 200 → 252 (no button); the render time is printed;
//      the Pipeline card and the top search still find jobs past the first 100.
//   C. 📐 Estimate Builder (desktop): 📋 Paste a text → Customer, phone, job address, scope filled; a typed job name kept; no line, no price.
//   D. a Senior PM (the seat) on an iPhone: no 📋 Paste a text on Home; the phone estimate on his job has 📋 Paste their text → only the
//      scope fills; position senior_pm with own scope and no team caps; 📅 schedule = his job's items + items naming him + no-job items;
//      Projects = his own job only; the one-time clean-ups never run for a PM.
//   E. a Superintendent (desktop): the schedule = his job's items + no-job items.
//   F. one-time clean-ups (an Owner, desktop): ↩ Restore priorities and 🧹 Clean up auto-added jobs ran ONCE by themselves; gc_kv
//      gc_autorun_once holds both flags + history lines; the lead priority is back; a note (no pop-up) with ↩ Undo → bid-hub restore per
//      job; a reload and then the office: no second run. The Owner / office still see every schedule item.
// Usage: node tools/tests/test_OWN1209.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('A. the page and the files');
const HTML = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
ok((HTML.match(/<script id="gc-patch-own1209">/g) || []).length === 1 && (HTML.match(/<script id="gc-patch-own1209-pl">/g) || []).length === 1 && HTML.includes('__GC_PATCH_OWN1209__'), 'the OWN1209 blocks are in index.html once');
{ const tmp = path.join(process.env.TMPDIR || '/dev/shm', 'own1209_' + process.pid + '.html'); fs.copyFileSync(path.join(BUILD, 'index.html'), tmp);
  const rerun = execFileSync('python3', [path.join(BUILD, 'tools/patch_OWN1209.py'), tmp]).toString(); fs.unlinkSync(tmp);
  ok(/already patched/.test(rerun), 'patch_OWN1209.py run again: "already patched"', rerun); }
const blk = (HTML.match(/<script id="gc-patch-own1209">([\s\S]*?)<\/script>/) || [])[1] || '';
ok(!/\balert\(|\bconfirm\(|\bprompt\(|setInterval\(/.test(blk), 'no alert / confirm / prompt / background timer in the block');
ok(!/#0b1f3a|#1e3a5f|#0c1a2a|navy/i.test(blk), 'no navy colors in the block');
ok(!/est:\s*\['pastejob'/.test(HTML) && !/office: \['pastejob'/.test(HTML) && !HTML.includes("['paste', '📋', 'Paste a text → new job'"), '📋 Paste a text is off the Home lists (estimator / office tiles, the quick list)');
const CORE = require(path.join(BUILD, 'netlify/functions/_lib/positions-core.js'));
const CAT = JSON.parse(fs.readFileSync(path.join(BUILD, 'docs/positions-catalog.json'), 'utf8'));
const sp = CORE.PRESETS.senior_pm, pmp = CORE.PRESETS.pm, csp = CAT.presets.find(p => p.id === 'senior_pm');
ok(eq(sp.scope, { leads: 'own', jobs: 'own', money: 'own', people: 'own' }) && eq(sp.caps, pmp.caps) && sp.caps.indexOf('jobs.team.assign') < 0 && sp.caps.indexOf('leads.reassign.area') < 0, 'Senior PM: a PM\'s own scope and capabilities — no team jobs, no reassigning', sp.scope);
ok(eq(csp.caps, sp.caps) && eq(csp.scope, sp.scope) && eq(sp.slots, ['senior_pm']) && sp.title === 'Senior Project Manager', 'the catalog agrees; the title and the senior_pm seat (first in line for GrayCo leads) stay');
ok(HTML.includes(fs.readFileSync(path.join(BUILD, 'netlify/functions/_lib/positions-core.js'), 'utf8').split('\n').find(l => l.startsWith('    senior_pm: {'))), 'the page carries the same senior_pm line');
const dv = CORE.derive({ ok: true, active: true, role: 'staff', email: 'x@example.test', peopleRole: 'Project Manager', seats: { seniorPm: true } });
ok(dv.preset === 'senior_pm' && dv.scope.jobs === 'own' && dv.slots.indexOf('senior_pm') > -1, 'derive(): the seat holder is senior_pm with jobs: own', dv);
const BH = fs.readFileSync(path.join(BUILD, 'netlify/functions/bid-hub.js'), 'utf8');
ok(/if \(!who\.admin && !who\.office\) return \{ code: 403, error: 'Only an admin or the office cleans up/.test(BH) && /archived: todo\.length, ids: todo\.map/.test(BH), 'bid-hub: the office may run the clean-up; it answers the archived ids');

const H = await import(pathToFileURL(HARNESS).href);
const { sleep } = H;
const acctBy = f => Object.keys(H.ACCOUNTS).find(e => f(H.ACCOUNTS[e]));
const OWNER = acctBy(a => a.role === 'admin'), PMX = acctBy(a => a.id === 'u-pm'), OFFICE = acctBy(a => a.id === 'u-office');
const DOMAIN = OWNER.split('@')[1], SUP = ['super', DOMAIN].join('@'), PM2 = ['pm2', DOMAIN].join('@');
H.ACCOUNTS[SUP] = { id: 'u-super', name: 'Demo Super', role: 'staff' };
const OWNER_NAME = H.ACCOUNTS[OWNER].name, PM_NAME = H.ACCOUNTS[PMX].name;
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
H.resetCloud();
H.cset('users', [{ id: H.ACCOUNTS[OWNER].id, name: OWNER_NAME, email: OWNER, role: 'Admin', payType: 'owner', active: true },
  { id: 'u-pm', name: PM_NAME, email: PMX, role: 'Project Manager', active: true },
  { id: 'u-pm2', name: 'Other PM', email: PM2, role: 'Project Manager', active: true },
  { id: 'u-office', name: H.ACCOUNTS[OFFICE].name, email: OFFICE, role: 'Office Manager', active: true },
  { id: 'u-super', name: 'Demo Super', email: SUP, role: 'Superintendent', payType: 'hourly', active: true }]);
H.cset('gc_senior_pm', { email: PMX, name: PM_NAME, setBy: OWNER, at: new Date().toISOString() });
const N = 250, JOBS = [];
for (let i = 0; i < N; i++) JOBS.push({ id: 'PJ' + i, autoPO: 'J' + (1000 + i), name: 'Sample Job ' + i, client: 'Sample Client ' + i, address: (100 + i) + ' Demo Ln, Lakeland, TN', pm: 'Other PM', type: 'Residential',
  status: i >= N - 3 ? 'bidding' : 'active', contract: 10000 + i, startDate: '2026-' + String(1 + (i % 9)).padStart(2, '0') + '-' + String(10 + (i % 18)).padStart(2, '0'), created: '2026-01-05', createdAt: '2026-01-05T12:00:00Z' });
JOBS[N - 1].startDate = JOBS[N - 2].startDate = JOBS[N - 3].startDate = '2025-01-02';   /* the 3 bidding jobs sort last (oldest start) */
JOBS[N - 1].name = 'Zedd Far Pipeline Job';
JOBS.push({ id: 'P-own', autoPO: 'K100', name: 'Own Reno Job', client: 'Sample Own', address: '1 Demo Own St, Memphis, TN', pm: PM_NAME, superintendent: 'Demo Super', type: 'Residential', status: 'active', contract: 20000, startDate: '2026-03-01', created: '2026-01-05' });
JOBS.push({ id: 'P-other', autoPO: 'K101', name: 'Other PM Job', client: 'Sample Other', address: '2 Demo Other St, Memphis, TN', pm: 'Other PM', type: 'Residential', status: 'active', contract: 20000, startDate: '2026-03-01', created: '2026-01-05' });
H.cset('projects', JOBS);
H.cset('schedule', [
  { id: 'S1', pid: 'P-own', title: 'Own job framing', date: day(1), time: '08:00', endTime: '17:00', scope: 'company', by: 'Demo Owner', type: 'work', assignee: '' },
  { id: 'S2', pid: 'P-other', title: 'Other job drywall', date: day(1), time: '08:00', endTime: '17:00', scope: 'company', by: 'Demo Owner', type: 'work', assignee: '' },
  { id: 'S3', pid: '', title: 'Company safety meeting', date: day(2), time: '07:00', endTime: '08:00', scope: 'company', by: 'Demo Owner', type: 'meeting', assignee: '' },
  { id: 'S4', pid: 'P-other', title: 'Walkthrough with the PM', date: day(3), time: '09:00', endTime: '10:00', scope: 'company', by: 'Demo Owner', type: 'meeting', assignee: PM_NAME }]);
H.cset('leads', [{ id: 'LEADIN-rb1', inboxId: 'LI-rb1', name: 'Demo Wiped Bid', city: 'Zeddville', stage: 'New Lead', inboxState: 'new', receivedAt: '2026-11-10T12:00:00Z', updatedAt: '2026-12-01T12:00:00Z' }]);
H.onFn('voice-intake', () => ({ ok: true, actions: [] }));
const FNLOG = [];
H.onFn('gc-backup', ({ body, A }) => { FNLOG.push({ who: A.name, fn: 'gc-backup', op: body && body.action });
  if (body && body.action === 'leadkeep') return { ok: true, at: '2026-11-12T07:00:00Z', leads: [{ id: 'LEADIN-rb1-old', inboxId: 'LI-rb1', name: 'Demo Wiped Bid', priority: 9, prioritySetAt: '2026-11-10T12:00:00Z', stage: 'Bid Submitted', stageChangedAt: '2026-11-11T12:00:00Z' }] };
  return { ok: true }; });
H.onFn('bid-hub', ({ body, A }) => { const b = body && typeof body === 'object' ? body : {}; FNLOG.push({ who: A.name, fn: 'bid-hub', op: b.op, dry: !!b.dry, jobId: b.jobId });
  if (b.op === 'cleanup') return b.dry ? { ok: true, count: 2, sample: ['Demo Auto Bid 1', 'Demo Auto Bid 2'] } : { ok: true, archived: 2, ids: ['BJ-auto1', 'BJ-auto2'] };
  if (b.op === 'restore') return { ok: true };
  return { ok: true, jobs: [], items: [] }; });
const cleanups = who => FNLOG.filter(x => x.fn === 'bid-hub' && x.op === 'cleanup' && !x.dry && (!who || x.who === who)).length;
const leadkeeps = who => FNLOG.filter(x => x.fn === 'gc-backup' && x.op === 'leadkeep' && (!who || x.who === who)).length;
const W = []; const closeAll = async () => { for (const c of W) await c.b.close().catch(() => {}); };
const schedIds = c => c.ev(() => window._gcSchedVisible((window._crm && window._crm.schedule) || []).map(r => r.id).filter(id => /^S\d$/.test(id)).sort());
const errsOf = c => c.errs.filter(e => !/ResizeObserver|Script error/i.test(e));
const TXT = 'Hi this is Sample Paster. Want a quote to redo our hall bathroom — new tub, tile and vanity. 88 Demo Elm Rd, Germantown, TN 38138. Text me 901-555-0123, ' + ['sample.paster', 'example.com'].join('@');

try {
  /* ── F / B / C: an Owner on the desktop ── */
  console.log('F. the one-time clean-ups (an Owner opens the desktop CRM)');
  const O = await H.computer('OWNER', { build: BUILD }); W.push(O);
  await H.signIn(O, OWNER, 9000);
  await H.waitFor(O, () => (window._crm && window._crm.projects || []).length >= 250 && window._gcOwn1209 ? 1 : 0, null, 60000);
  const st = await H.waitFor(O, () => { const s = window._gcOwn1209.state(); return s.run.done ? s : null; }, null, 120000);
  ok(!!st && st.auto.length === 2, 'both ran by themselves once the data was in', st && st.auto);
  ok(leadkeeps('OWNER') === 1 && cleanups('OWNER') === 1 && FNLOG.some(x => x.who === 'OWNER' && x.op === 'cleanup' && x.dry), 'the buttons\' own paths: gc-backup leadkeep once, bid-hub cleanup (a dry count, then the archive) once', FNLOG);
  await sleep(800);
  const kv = H.cget('gc_autorun_once') || {};
  ok(kv.restoreprio && kv.restoreprio.at && kv.restoreprio.ok && kv.bidcleanup && kv.bidcleanup.at && kv.bidcleanup.result && kv.bidcleanup.result.archived === 2, 'gc_kv gc_autorun_once: both once-flags with their results', kv);
  ok(Array.isArray(kv.log) && kv.log.length === 2 && kv.log.every(l => /Ran by itself \(once\)/.test(l.text) && l.by === OWNER), 'the history: one line each, who and what', kv.log);
  const prio = await H.waitFor(O, () => { const l = (window._crm.leads || []).find(x => x.id === 'LEADIN-rb1'); return l && l.priority === 9 ? { p: l.priority, st: l.stage } : null; }, null, 15000);
  ok(prio && prio.p === 9 && prio.st === 'Bid Submitted', 'the wiped lead\'s priority and stage are back (only empty ones are filled)', prio);
  const nt = await H.waitFor(O, () => { const n = document.getElementById('gc-own-autonote'); return n && n.getClientRects().length ? n.textContent : null; }, null, 5000);
  ok(nt && /Restored 1 lead priority/.test(nt) && /2 auto-added bid jobs archived/.test(nt) && /Undo/.test(nt), 'a small note says what ran, with ↩ Undo', nt);
  ok(!O.dialogs.length, 'no pop-up (alert / confirm)', O.dialogs);
  await O.ev(() => document.querySelector('#gc-own-autonote [data-own-an="undo"]').click());
  const un = await H.waitFor(O, () => { const t = document.querySelector('#gc-own-autonote [data-own-an-st]'); return t && /put back/.test(t.textContent) ? t.textContent : null; }, null, 10000);
  ok(/2 put back/.test(un || '') && eq(FNLOG.filter(x => x.op === 'restore').map(x => x.jobId), ['BJ-auto1', 'BJ-auto2']), '↩ Undo: the bid portal\'s own restore, job by job', un);
  await sleep(800);
  ok(/Undo of the one-time clean-up: 2 bid jobs restored/.test(((H.cget('gc_autorun_once') || {}).log || []).map(l => l.text).join('|')), 'the Undo is in the history too');
  await O.ev(() => { const x = document.querySelector('#gc-own-autonote [data-own-an="x"]'); if (x) x.click(); });
  ok(eq(await schedIds(O), ['S1', 'S2', 'S3', 'S4']), 'the Owner\'s schedule: every item');

  console.log('B. Projects: 100 at a time');
  const t = await O.ev(async () => { const t0 = performance.now(); window._setView('projects');
    await new Promise(r => { (function w(){ if (document.querySelector('#root table[data-gcx-projects] tbody tr')) r(); else requestAnimationFrame(w); })(); });
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); return Math.round(performance.now() - t0); });
  const rows = () => O.ev(() => document.querySelectorAll('#root table[data-gcx-projects] tbody tr').length);
  await sleep(1200);
  let n = await rows(), btn = await O.ev(() => { const b = document.querySelector('[data-gc-pl-btn]'); return b ? b.textContent : null; });
  console.log('    Projects drawn in ' + t + ' ms (' + n + ' rows of ' + (N + 2) + ')');
  ok(n === 100 && /Show more/.test(btn || '') && /100 of 252/.test(btn || ''), 'the first 100 jobs and "Show more"', { n, btn });
  await O.ev(() => document.querySelector('[data-gc-pl-btn]').click()); await sleep(1500);
  n = await rows(); ok(n === 200, '"Show more" → 200', n);
  await O.ev(() => document.querySelector('[data-gc-pl-btn]').click()); await sleep(1500);
  n = await rows(); btn = await O.ev(() => !!document.querySelector('[data-gc-pl-btn]'));
  ok(n === 252 && !btn, '→ all 252, no button left', { n, btn });
  const clicked = await O.ev(() => { const c = [...document.querySelectorAll('#root *')].find(d => !d.children.length && /^\W*Pipeline$/.test(d.textContent.trim())); if (c) { c.click(); return (c.parentElement || c).textContent; } return null; }); await sleep(1500);
  const pipe = await O.ev(() => [...document.querySelectorAll('#root table[data-gcx-projects] tbody tr')].map(r => r.textContent));
  ok(pipe.length === 3 && pipe.some(x => /Zedd Far Pipeline Job/.test(x)), 'the Pipeline card filters ALL jobs: the 3 bidding jobs (sorted last of 252) are there', { n: pipe.length, clicked });
  await O.ev(() => { const i = document.querySelector('#_masterSearch input'); i.focus(); i.value = 'Zedd Far Pipeline'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'e' })); });
  const found = await H.waitFor(O, () => /Zedd Far Pipeline Job/.test((document.getElementById('_masterSearch') || {}).textContent || '') ? 1 : null, null, 8000);
  ok(!!found, 'the top search finds a job past the first 100');
  await O.ev(() => { const i = document.querySelector('#_masterSearch input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.blur(); });

  console.log('C. 📐 Estimate Builder: 📋 Paste a text');
  await O.ev(() => window.gcEstBuilder.open());
  const card = await H.waitFor(O, () => !!document.querySelector('#tab-est #gc-own-paste') && !!document.getElementById('ej-gc'), null, 20000);
  ok(!!card, 'the builder has 📋 Paste a text at the top of the Estimate tab');
  await sleep(1500);
  const before = await O.ev(() => (typeof lines !== 'undefined' && Array.isArray(lines)) ? lines.length : -1);   // eslint-disable-line no-undef
  await O.ev(T => { document.getElementById('gc-own-paste').open = true; const n = document.getElementById('ej-name'); n.value = 'Typed Bath Job'; n.dispatchEvent(new Event('input', { bubbles: true }));
    ['ej-gc', 'ej-cphone', 'ej-address'].forEach(id => { const e = document.getElementById(id); if (e) e.value = ''; }); const sc = document.getElementById('scope-text'); if (sc) sc.value = '';
    document.getElementById('gc-own-paste-text').value = T; document.querySelector('#gc-own-paste [data-op-a="read"]').click(); }, TXT);
  const said = await H.waitFor(O, () => { const e = document.querySelector('#gc-own-paste [data-op-st]'); return e && /Filled/.test(e.textContent) ? e.textContent : null; }, null, 15000);
  const F = await O.ev(() => { const v = id => (document.getElementById(id) || {}).value; return { gc: v('ej-gc'), ph: v('ej-cphone'), ad: v('ej-address'), nm: v('ej-name'), sc: v('scope-text'), st: (typeof scope !== 'undefined' && scope) ? scope.text : null, lines: (typeof lines !== 'undefined' && Array.isArray(lines)) ? lines.length : -1 }; });   // eslint-disable-line no-undef
  ok(F.gc === 'Sample Paster' && F.ph === '(901) 555-0123' && /^88 Demo Elm Rd/.test(F.ad || '') && /bathroom/.test(F.sc || '') && /bathroom/.test(F.st || ''), 'Read it fills Customer, phone, job address and the scope (the builder\'s own scope too)', F);
  ok(F.nm === 'Typed Bath Job' && /Kept what was typed: Job name/.test(said || ''), 'a typed job name is kept', said);
  ok(F.lines === before && /Labor and prices are yours/.test(said || '') && /sample\.paster/.test(said || ''), 'no line and no price is made; the e-mail is shown', { F, before, said });
  await O.ev(() => window.gcEstBuilder.close());

  /* a reload: no second run */
  await O.page().reload({ waitUntil: 'domcontentloaded' });
  await H.waitFor(O, () => window._gcOwn1209 && window._crm && (window._crm.projects || []).length >= 250 ? 1 : 0, null, 60000);
  await H.waitFor(O, () => window._gcOwn1209.state().run.done ? 1 : null, null, 90000); await sleep(1500);
  ok(cleanups('OWNER') === 1 && leadkeeps('OWNER') === 1 && !(await O.ev(() => !!document.getElementById('gc-own-autonote'))), 'a reload: nothing runs again, no note');
  ok(!errsOf(O).length, 'no page errors (Owner)', errsOf(O));
  await O.close(); W.length = 0;

  /* ── D: the Senior PM on an iPhone ── */
  console.log('D. a Senior PM on an iPhone');
  const IPHONE = () => { try { localStorage.setItem('gc_quickest_off', '1'); } catch (e) {} /* patch QUICKEST took the phone estimate door; this suite keeps checking PHONEEST's sheet / the phone builder behind QUICKEST's kill switch (test_QUICKEST covers the quick form) */ try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} };
  const P = await H.computer('PM', { build: BUILD, mobile: true, init: IPHONE }); W.push(P);
  await H.signIn(P, PMX, 9000);
  await H.waitFor(P, () => !!document.querySelector('#_gcJobPick.gc-fh'), null, 45000);
  await H.waitFor(P, () => (window._crm && window._crm.projects || []).length >= 250 && window._gcPhoneEst && window._gcOwn1209 ? 1 : 0, null, 45000);
  await sleep(3000);
  const pos = await H.waitFor(P, () => { const p = window.GC && window.GC.position && window.GC.position(); return p && p.id === 'senior_pm' ? { id: p.id, jobs: window.GC.scope('jobs'), leads: window.GC.scope('leads'), team: window.GC.can('jobs.team.assign'), area: window.GC.can('leads.reassign.area') } : null; }, null, 20000);
  ok(pos && pos.jobs === 'own' && pos.leads === 'own' && !pos.team && !pos.area, 'the seat holder is a Senior PM by title: own jobs / leads, no team capabilities', pos);
  ok(await P.ev(() => ![...document.querySelectorAll('#_gcJobPick button')].some(b => b.offsetParent && /Paste a text/.test(b.textContent)) && !document.querySelector('#_gcJobPick [data-pmf-a="paste"],#_gcJobPick [data-ra-a="pastejob"]')), 'no 📋 Paste a text button on the Home');
  const ps1 = await schedIds(P);
  ok(eq(ps1, ['S1', 'S3', 'S4']), '📅 schedule: his job\'s item, the item naming him, the no-job item — not the other PM\'s job work', ps1);
  const pj = await P.ev(() => (window._gcProjScope ? window._gcProjScope(window._crm.projects) : []).map(p => p.id));
  ok(eq(pj, ['P-own']), 'Projects: his own job only (no team jobs)', pj.slice(0, 5));
  await P.ev(() => { document.querySelectorAll('.gc-ra-sheet,.gc-fh-sheet,._gcSheetOv,#_gcJobDash').forEach(o => o.remove()); window._gcPhoneEst.open({ pid: 'P-own', name: 'Own Reno Job' }); });
  const pbox = await H.waitFor(P, () => !!document.querySelector('#gc-phest [data-own-pe] textarea'), null, 8000);
  ok(!!pbox, 'the phone estimate on his job has 📋 Paste their text', await P.ev(() => ({ phest: !!document.getElementById('gc-phest'), fsnew: !!document.querySelector('#gc-phest [data-fs-new]') })));
  if (pbox) {
    await P.ev(T => { const sc = document.querySelector('#gc-phest [data-pe-f="scope"]'); sc.value = ''; document.querySelector('#gc-phest [data-own-pe] textarea').value = T; document.querySelector('#gc-phest [data-own-pe-read]').click(); }, TXT);
    const ps = await H.waitFor(P, () => { const e = document.querySelector('#gc-phest [data-own-pe-st]'); return e && /Filled|Nothing/.test(e.textContent) ? e.textContent : null; }, null, 15000);
    const pv = await P.ev(() => ({ sc: document.querySelector('#gc-phest [data-pe-f="scope"]').value, amts: [...document.querySelectorAll('#gc-phest input')].filter(i => /amt|amount|price|\$/i.test((i.getAttribute('data-pe-f') || '') + ' ' + (i.getAttribute('data-pe-l') || '') + ' ' + (i.placeholder || '') + ' ' + (i.getAttribute('aria-label') || '') + ' ' + (i.getAttribute('inputmode') || ''))).map(i => i.value) }));
    ok(/bathroom/.test(pv.sc) && /Filled: Scope/.test(ps || ''), '🔎 Read it fills the scope', { pv, ps });
    ok(pv.amts.every(v => !v), 'no amount / price is filled', pv.amts);
  }
  await sleep(1500);
  ok(cleanups('PM') === 0 && leadkeeps('PM') === 0 && !(await P.ev(() => window._gcOwn1209.eligible())), 'the one-time clean-ups never run for a PM');
  ok(!errsOf(P).length, 'no page errors (Senior PM)', errsOf(P));
  await P.close(); W.length = 0;

  /* ── E: a Superintendent ── */
  console.log('E. a Superintendent (desktop)');
  const U = await H.computer('SUPER', { build: BUILD }); W.push(U);
  await H.signIn(U, SUP, 9000);
  await H.waitFor(U, () => (window._crm && window._crm.projects || []).length >= 250 && window._gcMyScope ? 1 : 0, null, 60000);
  const sid = await H.waitFor(U, () => { const p = window.GC && window.GC.position && window.GC.position(); return p && p.id === 'superintendent' ? p.id : null; }, null, 20000);
  ok(sid === 'superintendent', 'position: Superintendent', sid);
  await H.waitFor(U, () => ((window._crm && window._crm.schedule) || []).filter(r => /^S\d$/.test(r.id)).length >= 4 ? 1 : 0, null, 20000);   /* the schedule loads after the jobs */
  await H.waitFor(U, () => (window._gcSchedVisible((window._crm && window._crm.schedule) || []).some(r => r.id === 'S1') ? 1 : 0), null, 15000);   /* his job list settles a moment after sign-in */
  const us = await schedIds(U);
  ok(eq(us, ['S1', 'S3']), '📅 schedule: his job\'s item and the no-job item only', { us, all: await U.ev(() => ((window._crm && window._crm.schedule) || []).map(r => r.id)) });
  await sleep(1000);
  ok(cleanups('SUPER') === 0, 'the one-time clean-ups never run for a Superintendent');
  await U.close(); W.length = 0;

  /* ── F (end): the office — the flags are set, nothing runs again ── */
  console.log('F. the office opens the desktop CRM after the Owner');
  const OF = await H.computer('OFFICE', { build: BUILD }); W.push(OF);
  await H.signIn(OF, OFFICE, 9000);
  await H.waitFor(OF, () => (window._crm && window._crm.projects || []).length >= 250 && window._gcOwn1209 ? 1 : 0, null, 60000);
  await H.waitFor(OF, () => window._gcOwn1209.state().run.done ? 1 : null, null, 90000); await sleep(1500);
  ok(await OF.ev(() => window._gcOwn1209.eligible()), 'the office may run them (desktop)');
  ok(cleanups('OFFICE') === 0 && leadkeeps('OFFICE') === 0, 'already ran once (gc_kv flags): no second run on another computer', FNLOG.filter(x => x.who === 'OFFICE'));
  ok(eq(await schedIds(OF), ['S1', 'S2', 'S3', 'S4']), 'the office\'s schedule: every item');
  ok(!errsOf(OF).length, 'no page errors (office)', errsOf(OF));
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
await closeAll();
console.log('OWN1209 ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
