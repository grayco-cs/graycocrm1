// test_LINKOPEN.mjs <build-dir> — n28: a person taps a notification, a text, an e-mail link or a To-Do's Open button. The link names a screen
// (/#todo, /#approvals, /#schedule, /#subs, /#maint, /?tab=marketing, /?view=admin, /?lead=<id> ...): that screen opens — with the app shut
// and with the app already open — on the phone and on a computer; a screen the person may not open stays shut. Made-up data.
// Usage: SHOTS=<dir> node test_LINKOPEN.mjs <dir with index.html>
import path from 'path'; import fs from 'fs'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url'; import { seedBig, IPHONE } from './speed_world.mjs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), sleep = H.sleep, build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const { mail } = seedBig(H); for (const [k, n] of [['projects', 40], ['customers', 60], ['invoices', 40], ['invs', 40], ['schedule', 60], ['subs', 40], ['vendors', 20], ['gc_office_tasks', 40], ['leads', 30], ['projectDocs', 20], ['expenses', 20], ['gc_sub_approvals', 4]]) H.cset(k, H.cget(k).slice(0, n));
const shot = async (c, n) => { if (process.env.SHOTS) await c.page().screenshot({ path: path.join(process.env.SHOTS, 'link_' + n + '.png') }).catch(() => {}); };
/* the phone's Back button says "Press Back again to leave GrayCo": never after a tap on a link */
const BACK = `window.__left = ''; setInterval(() => { const t = document.getElementById('_gcNavToast'); if (t) window.__left = t.textContent; }, 60);`;
const T0 = Date.now(), left = () => Date.now() - T0 < 330000;
const now = c => c.ev(() => { const v = q => [...document.querySelectorAll(q)].some(e => e.getClientRects().length); return { view: localStorage.getItem('grayco_view'), href: location.pathname + location.search + location.hash, todo: v('#gc-fs-sh[data-fs-todo]'), sched: v('.gc-pmf-sheet[data-pmf-sheet="sched"]'), appr: v('#gc-inbox, .apx, #apxd-view, [data-apx], #gc-ap-page') || /approvals/i.test((document.elementFromPoint(innerWidth / 2, 60) || {}).innerText || '') || /\bto approve\b/i.test((document.elementFromPoint(innerWidth / 2, innerHeight / 2) || {}).innerText || ''),
  home: v('#_gcJobPick.gc-fh'), txt: (document.elementFromPoint(innerWidth / 2, innerHeight / 2) || document.body).innerText.replace(/\s+/g, ' ').slice(0, 160), lead: document.body.innerText.includes('Demo lead 7') && !v('#_gcJobPick.gc-fh') }; });
async function until(c, f, ms){ const t = Date.now(); let s; do { s = await now(c).catch(() => ({})); if (f(s)) return [s, Date.now() - t]; await sleep(300); } while (Date.now() - t < ms); return [s, 0]; }
async function open(c, link, cold){ if (cold) { await c.page().goto('http://app.local' + link, { waitUntil: 'commit' }); } else await c.ev(l => { const u = new URL(l, location.href); if (u.search) location.href = l; else location.hash = u.hash; }, link); }
async function walk(who, id, mobile, list){
  const c = await H.computer(who, { build, mobile, viewport: mobile ? undefined : { width: 1366, height: 768 }, init: mobile ? [IPHONE, BACK] : [BACK] });
  if (!await H.signIn(c, mail(id), 60000)) return ok(false, who + ' signs in'); await sleep(7000);
  for (const [link, cold, f, what] of list) { if (!left()) { console.log('    (time is up: ' + who + ' ' + link + ')'); continue; }
    if (!cold) { await c.ev(() => { document.querySelectorAll('.gc-pmf-sheet,.gc-fs-sheet,#gc-fs-sh,#gc-inbox').forEach(o => o.remove()); }); await sleep(400); }
    if (!cold) await c.ev(() => { window.__left = ''; });
    await open(c, link, cold); const [s, ms] = await until(c, f, cold ? 75000 : 20000); ok(f(s), who + (cold ? ' · app shut · ' : ' · app open · ') + link + ' → ' + what + (ms ? ' (' + ms + ' ms)' : ''), f(s) ? 0 : [s, c.page().url(), c.errs.slice(0, 2)]); await shot(c, who + (link.replace(/\W+/g, '_')) + (cold ? '_cold' : ''));
    { const said = await c.ev(() => window.__left).catch(e => String(e).slice(0, 80)); ok(!said, '   a link is not the phone\'s Back button', said); }
    if (f(s)) { await sleep(1500); const s2 = await now(c); ok(f(s2) && !/#(todo|approvals|schedule|maint)|\?(tab|view|lead)/.test(s2.href), '   it stays there, and the address is clean', s2); } }
  /* two notifications tapped one right after the other: the app stays, the second one is open */
  if (left()) { await open(c, '/#todo'); await sleep(900); await open(c, '/#schedule'); const y = mobile ? s => s.sched : s => s.view === 'schedule', [s] = await until(c, y, 20000); await sleep(2500); ok(y(s) && /app\.local/.test(c.page().url()), who + ' · two links one right after the other: still in the CRM, the second one is open', [s, c.page().url()]); }
  ok(!c.errs.length, who + ': no page errors', c.errs.slice(0, 3)); await c.close();
}
try {
  await walk('PM phone', 'u-sbiffle', true, [['/#todo', true, s => s.todo, 'the To-Do list'], ['/#schedule', false, s => s.sched, 'My Schedule'], ['/#approvals', false, s => s.appr && !s.todo && !s.sched, 'Approvals'], ['/?lead=L7', true, s => s.lead, 'the lead'], ['/#payroll', false, s => s.view !== 'payroll', 'payroll stays shut']]);
  await walk('Admin desk', 'u-wesley', false, [['/#subs', true, s => s.view === 'subs', 'Subs'], ['/#todo', false, s => s.view === 'todo', 'To-Do'], ['/#approvals', false, s => s.view === 'approvals', 'Approvals'], ['/#schedule', false, s => s.view === 'schedule', 'Schedule'], ['/?tab=marketing', true, s => s.view === 'marketing', 'Marketing'], ['/#maint', false, s => s.view === 'maint', 'Maintenance'], ['/?view=admin', true, s => s.view === 'admin', 'Admin']]);
  const py = path.join(process.cwd(), 'tools/patch_LINKOPEN.py'); if (fs.existsSync(py) && /LINKOPEN/.test(fs.readFileSync('index.html', 'utf8'))) ok(/already patched/.test(execFileSync('python3', ['-B', py, path.join(process.cwd(), 'index.html')], { encoding: 'utf8' })), 'the patch a second time: "already patched"');
} catch (e) { ok(false, 'the run finished', String(e && e.stack || e)); }
finally { try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log('\nLINKOPEN ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
