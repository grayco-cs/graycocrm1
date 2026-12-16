// test_JOBTOP4.mjs <build-dir> [shotDir] — patch JOBTOP4 (owner): a job always opens at the very top (job title + buttons in
// view), whichever way it is opened (Projects list row, _navToJob = search / Approvals / notifications, #job= link, another job
// opened over the job page, the GrayCo Field job screen); "← All Projects" returns the list to where you were with the opened
// row in view. Runs the whole CRM in the offline harness (GC_HARNESS) with a fake cloud and made-up jobs — nothing real.
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = process.argv[2]; const SHOTS = process.argv[3] || '';
if (!build) { console.error('usage: node test_JOBTOP4.mjs <dir with index.html> [shotDir]'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

/* ── static ── */
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(html.includes('id="gc-patch-jobtop4"') && html.includes('window._gcNoJumpForget=function(){ remembered=[]; };') && html.includes('if(window.__gcJobTopHold && Date.now()<window.__gcJobTopHold){ remembered=[]; return; }'), 'JOBTOP4 script is in + NO-JUMP restore waits during the move');
const tmp = path.join(SHOTS || '/tmp', 'jobtop4_copy.html'); fs.copyFileSync(path.join(build, 'index.html'), tmp);
const re = execFileSync('python3', [path.join(build, 'tools', 'patch_JOBTOP4.py'), tmp]).toString(); fs.unlinkSync(tmp);
ok(/already patched/.test(re), 'patch re-run says already patched', re.trim());

const { computer, sleep, waitFor, resetCloud, ACCOUNTS, cset } = await import(pathToFileURL(HARNESS).href);
const EMAIL = 'wjohnson@grayco-cs.com';
resetCloud();
const at = new Date(Date.now() - 20 * 864e5).toISOString();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: EMAIL, role: 'Admin', payType: 'owner', active: true }]);
cset('projects', Array.from({ length: 120 }, (x, i) => ({ id: 'PJ' + i, name: 'Demo Job ' + (i + 1), client: 'Demo Client ' + (i + 1), address: (100 + i) + ' Filler Rd, Memphis, TN', status: 'active', type: 'Residential Reno', contract: 1000 + i, pm: 'Wesley Johnson', createdAt: at, updatedAt: at })));

const POS = () => { const m = document.querySelector('main'); const back = [...m.querySelectorAll('button')].find(b => /^\s*←\s*All Projects\s*$/.test(b.textContent || '')); const h1 = back && back.nextElementSibling && back.nextElementSibling.querySelector('h1');
  const r = h1 && h1.getBoundingClientRect(), mr = m.getBoundingClientRect(); return { ms: Math.round(m.scrollTop), wy: Math.round(scrollY), job: !!back, name: h1 ? h1.textContent.trim() : '', h1Visible: !!r && r.top >= mr.top - 1 && r.bottom <= mr.bottom && r.top >= 0, backTop: back ? Math.round(back.getBoundingClientRect().top - mr.top) : null }; };
const leaf = (name) => [...document.querySelectorAll('main *')].find(e => e.children.length === 0 && e.textContent.trim() === name);
async function watchTop(c, tag, name) {   // at the top right away and still at the top 3 s later
  const seen = [];
  for (const t of [60, 400, 1200, 3000]) { await sleep(t === 60 ? 60 : t - seen.length * 0); seen.push(await c.ev(POS)); }
  const bad = seen.filter(x => !x.job || x.ms > 2 || x.wy > 2 || (name && x.name !== name));
  ok(!bad.length && seen[seen.length - 1].h1Visible, tag + ': job page at the very top (title in view) and stays there', seen);
}

const c = await computer('JT4', { build }); const p = c.page();
try {
  await p.goto('https://app.local/index.html', { waitUntil: 'domcontentloaded', timeout: 120000 }); await sleep(2500);
  if (await p.locator('#gc-auth-email').count()) { await p.locator('#gc-auth-email').fill(EMAIL); await p.locator('#gc-auth-password').fill(ACCOUNTS[EMAIL].pw || 'pw'); await sleep(300); await p.locator('#gc-auth-submit').click(); }
  await waitFor(c, () => (window._crm && window._crm.projects || []).length > 100 && typeof window._navToJob === 'function' && !!window._gcJobTop, null, 180000, 500); await sleep(5000);

  /* 1. Projects list row, list scrolled far down */
  await c.ev(() => window._setView('projects')); await sleep(1500);
  await p.evaluate(n => { const e = [...document.querySelectorAll('main *')].find(e => e.children.length === 0 && e.textContent.trim() === n); e.scrollIntoView({ block: 'center' }); }, 'Demo Job 80'); await sleep(900);
  const before = await c.ev(() => document.querySelector('main').scrollTop);
  ok(before > 1500, 'fixture: list scrolled down to row 80', before);
  await p.evaluate(n => { const e = [...document.querySelectorAll('main *')].find(e => e.children.length === 0 && e.textContent.trim() === n); e.click(); }, 'Demo Job 80');
  await watchTop(c, 'desktop · list row click', 'Demo Job 80');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'desktop_job_opened_top.png') });

  /* 2. ← All Projects: back where you were, row in view */
  await c.ev(() => { document.querySelector('main').scrollTop = 700; }); await sleep(500);
  await c.ev(() => [...document.querySelectorAll('main button')].find(b => /^\s*←\s*All Projects\s*$/.test(b.textContent || '')).click());
  await sleep(1500);
  const back = await p.evaluate(n => { const m = document.querySelector('main'), e = [...m.querySelectorAll('*')].find(e => e.children.length === 0 && e.textContent.trim() === n); const r = e && e.getBoundingClientRect(), mr = m.getBoundingClientRect();
    return { ms: Math.round(m.scrollTop), inView: !!r && r.top >= mr.top && r.bottom <= mr.bottom, job: !![...m.querySelectorAll('button')].find(b => /^\s*←\s*All Projects\s*$/.test(b.textContent || '')) }; }, 'Demo Job 80');
  ok(!back.job && back.ms > before - 600 && back.inView, '← All Projects: list back where you were (not the top), Demo Job 80 in view', { back, before });
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'desktop_back_to_list.png') });

  /* 3. _navToJob (search results / Approvals "Open job" / notifications) from the dashboard */
  await c.ev(() => window._setView('dashboard')); await sleep(1200);
  await c.ev(() => { document.querySelector('main').scrollTop = 900; }); await sleep(300);
  await c.ev(() => window._navToJob('PJ100'));
  await sleep(400); await watchTop(c, 'desktop · _navToJob from a scrolled dashboard', 'Demo Job 101');

  /* 4. another job opened over a scrolled job page (search while on a job) */
  await c.ev(() => { document.querySelector('main').scrollTop = 800; }); await sleep(300);
  await c.ev(() => window._navToJob('PJ5'));
  await sleep(400); await watchTop(c, 'desktop · another job opened from a scrolled job page', 'Demo Job 6');

  /* 5. #job= deep link */
  await c.ev(() => window._setView('projects')); await sleep(800);
  await c.ev(() => { const m = document.querySelector('main'); const b = [...m.querySelectorAll('button')].find(b => /^\s*←\s*All Projects\s*$/.test(b.textContent || '')); if (b) b.click(); }); await sleep(800);
  await c.ev(() => { document.querySelector('main').scrollTop = 3000; }); await sleep(300);
  await c.ev(() => { location.hash = '#job=PJ60'; }); await sleep(1500);
  await watchTop(c, 'desktop · #job= link', 'Demo Job 61');

  /* 6. phone width (desk app): list row → top */
  await c.ev(() => { const b = [...document.querySelectorAll('main button')].find(b => /^\s*←\s*All Projects\s*$/.test(b.textContent || '')); if (b) b.click(); }); await sleep(800);
  await p.setViewportSize({ width: 390, height: 844 }); await sleep(1500);
  const fieldMode = await c.ev(() => document.documentElement.classList.contains('_fieldmode'));
  if (!fieldMode) {
    await p.evaluate(n => { const e = [...document.querySelectorAll('main *')].find(e => e.children.length === 0 && e.textContent.trim() === n); if (e) { e.scrollIntoView({ block: 'center' }); } }, 'Demo Job 70'); await sleep(700);
    await p.evaluate(n => { const e = [...document.querySelectorAll('main *')].find(e => e.children.length === 0 && e.textContent.trim() === n); if (e) e.click(); else window._navToJob('PJ69'); }, 'Demo Job 70');
    await watchTop(c, 'phone 390 · list row', 'Demo Job 70');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'phone_job_opened_top.png') });
  }

  /* 7. GrayCo Field job screen: open, scroll down, open another → top */
  const fd = await c.ev(() => typeof window._gcJobDashboard === 'function');
  if (fd) {
    await c.ev(() => window._gcJobDashboard('PJ3')); await sleep(1500);
    await c.ev(() => { const ov = document.getElementById('_gcJobDash'); [ov, ...ov.querySelectorAll('div')].forEach(e => { if (e.scrollHeight > e.clientHeight + 20) e.scrollTop = 600; }); }); await sleep(300);
    await c.ev(() => window._gcJobDashboard('PJ4')); await sleep(1500);
    const f = await c.ev(() => { const ov = document.getElementById('_gcJobDash'); if (!ov) return null; const sc = [ov, ...ov.querySelectorAll('div')].filter(e => e.scrollTop > 2).length; return { sc, name: /Demo Job 5/.test(ov.textContent) }; });
    ok(f && f.sc === 0 && f.name, 'Field job screen: another job opens at the top', f);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'phone_field_job_top.png') });
    await c.ev(() => { const ov = document.getElementById('_gcJobDash'); if (ov) ov.remove(); });
  }
  ok(!c.errs.filter(e => /JOBTOP4/.test(String(e))).length, 'no JOBTOP4 page errors', c.errs.slice(0, 5));
} catch (e) { ok(false, 'run', String(e && e.stack || e)); }
console.log(`JOBTOP4: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
