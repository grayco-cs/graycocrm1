// test_PMNOCO.mjs <build-dir> — patch PMNOCO (owner 12/23: "PMs don't see active company anything. They see their own jobs and their own
// personal schedules. Shouldn't even have a spot for them to see the entire active company schedule or projects; they are worried about
// themself."). Offline harness, made-up data, roles only.
//   A. PM on a computer: Schedule has no 🏢 Active Company / 👁 Everything tab and no other PM's job; an old link to the company tab lands on
//      👤 My Schedule; 📋 Tentative and the 📊 Job board are his own; 🌧 Weather day, Move / Print schedule, Upload, Scopes list his jobs only.
//   B. PM on the phone: Home, 📅 My Schedule and the 📊 Job board have no company switch and no other PM's job.
//   C. APM on a computer: no company schedule either, and every job is still found on Projects.
//   D. Admin: Active Company and Everything as before; 👁 View as Project Manager shows it the PM way.
// Usage: node tools/tests/test_PMNOCO.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import { pathToFileURL } from 'url';
import path from 'path';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), { sleep } = H;
const BUILD = path.resolve(process.argv[2] || '.'), ONLY = process.env.ONLY || 'ABCD', SHOTS = process.env.SHOTS || '';
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id), ADMIN = byId('u-wesley'), PM = byId('u-pm');
const day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA'), at = new Date().toISOString();
function seed(role){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: PM, role: role || 'Project Manager', active: true }, { id: 'u3', name: 'Other PM', email: 'pm2@example.invalid', role: 'Project Manager', active: true }]);
  const J = (id, n, pm, o) => Object.assign({ id, po: 'PO-' + id, name: n, client: 'Sample ' + id, address: id.slice(1) + ' Demo St, Memphis, TN 38103', pm, status: 'active', type: 'Remodel', contract: 1000, contractSigned: true, scope: 'Frame and paint', updatedAt: at }, o);
  H.cset('projects', [J('P1', 'Demo Mine Job', 'Demo PM'), J('P2', 'Zeta Other Job', 'Other PM', { apm: '' }), J('P3', 'Zeta Bid Job', 'Other PM', { status: 'bidding', contractSigned: false })].concat(role ? [J('P4', 'Helped Job', 'Other PM', { apm: 'Demo PM' })] : []));
  H.cset('leads', []); H.cset('subs', []); H.cset('vendors', []); H.cset('projectDocs', []); H.cset('punch', []); H.cset('timesheets', []);
  const S = (id, pid, title, who, o) => Object.assign({ id, pid, date: day(0), title, time: '08:00', assignee: who, type: 'work' }, o);
  H.cset('schedule', [S('S1', 'P1', 'Mine roof frame', 'Demo PM', { vendor: 'Sample Sub' }), S('S2', 'P2', 'Zeta roof', 'Other PM'), S('S3', 'P3', 'Zeta tentative roof', 'Other PM', { scope: 'tentative' })].concat(role ? [S('S4', 'P4', 'Helped roof', 'Other PM')] : []));
}
const IPH = `(() => { try { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }); } catch (e) {} })()`;
async function open(email, phone){
  const c = await H.computer(phone ? 'Phone' : 'Desk', phone ? { build: BUILD, mobile: true, init: IPH } : { build: BUILD });
  await H.signIn(c, email, 45000);
  for (let i = 0, last = -1; i < 20; i++) { const o = await c.ev(() => performance.timeOrigin).catch(() => -2); if (o === last && o > 0) break; last = o; await sleep(2500); }
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 1 && !!window._setView, null, 60000);
  if (phone) await H.waitFor(c, () => !!document.querySelector('#_gcJobPick.gc-fh'), null, 45000);
  await sleep(3000); await c.ev(() => { const b = document.getElementById('_gcHelpWelcome'); if (b) b.remove(); });
  return c;
}
/* what a person can read on the screen (drop-down lines too) */
const seen = (c, sel) => c.ev(sel => { const o = []; const root = sel ? document.querySelector(sel) : document.body; if (!root) return '(nothing)'; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const e = n.parentElement; if (!e || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(e.tagName)) continue; const v = e.tagName === 'OPTION' ? e.closest('select') : e; if (v && v.getClientRects().length && getComputedStyle(v).visibility !== 'hidden') o.push(n.nodeValue); } return o.join(' | ').replace(/\s+/g, ' '); }, sel || '');
const click = async (c, rx, sel, touch) => { const b = await c.ev(([rx, sel]) => { const R = new RegExp(rx), b = [...document.querySelectorAll(sel || 'button,a,[role=button]')].filter(e => e.getClientRects().length && R.test((e.textContent || '').trim())).pop(); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, [rx, sel]); if (!b) return false; if (touch) await c.page().touchscreen.tap(b.x, b.y); else await c.page().mouse.click(b.x, b.y); await sleep(1500); return true; };
const go = async (c, v) => { await c.ev(v => window._setView(v), v); await sleep(2500); };
const CO = /Active Company|👁 Everything|🏢 Company\b|Everyone's|Company schedule/, Z = /Zeta/;

if (ONLY.includes('A')) {
  console.log('A. PM, computer');
  seed(); const c = await open(PM);
  let t = await seen(c); ok(!CO.test(t) && !Z.test(t), 'the start page: no company switch, no other PM’s job', t.match(/.{30}(Zeta|🏢 Company|Active Company).{30}/));
  await go(c, 'schedule'); t = await seen(c, 'main');
  ok(!CO.test(t) && /👤 My Schedule/.test(t) && /📋 Tentative/.test(t), 'Schedule: My Schedule / Personal / Tentative; no Active Company, no Everything', t.slice(0, 300));
  ok(/Mine roof frame/.test(t) && !Z.test(t), 'his own job’s work is there, no other PM’s');
  if (SHOTS) await c.page().screenshot({ path: SHOTS + '/pmnoco_desk.png' });
  await click(c, '^📋 Tentative'); t = await seen(c, 'main'); ok(!Z.test(t), '📋 Tentative: not another PM’s bid');
  /* an old link / a saved company tab */
  await go(c, 'dashboard'); await c.ev(() => { window.__gcSchedOpen = { at: Date.now(), scope: 'company' }; window._setView('schedule'); }); await sleep(2500); t = await seen(c, 'main');
  ok(/Mine roof frame/.test(t) && !Z.test(t), 'an old link to the company tab opens 👤 My Schedule');
  await c.ev(() => window._gcSchedSet({ scope: 'all' })); await sleep(1200); t = await seen(c, 'main'); ok(!Z.test(t), '… and so does “everything”');
  ok(await click(c, 'Job board', 'main button'), '📊 Job board opens'); t = await seen(c, '#gc-jb'); ok(/Demo Mine Job/.test(t) && !/All PMs|Other PM|Zeta/.test(t), 'Job board: his jobs, no “All PMs” filter', t.slice(0, 200));
  await click(c, '^☰ List', 'main button');
  const tool = async (name, fn, sel) => { await c.ev(fn); await sleep(1200); const x = await seen(c, sel); ok(/Demo Mine Job|Mine roof/.test(x) && !Z.test(x) && !/Everyone \(all jobs\)/.test(x), name + ': his jobs only', x.slice(0, 260)); await c.ev(() => { [...document.body.children].forEach(e => { if (getComputedStyle(e).position === 'fixed' && e.getBoundingClientRect().height > 400 && e.id !== 'root') e.remove(); }); }); };
  await tool('🌧 Weather day', () => { const b = [...document.querySelectorAll('button')].find(x => x.getClientRects().length && /Weather day/.test(x.textContent)); if (b) b.click(); }, '#gc-sp-ov');
  await tool('Move Job Schedule', () => window._gcMoveJobSchedule());
  await tool('Print Schedule', () => window._gcOpenSchedulePrint());
  await tool('Upload Documents', () => window._gcOpenDocUploader());
  await c.ev(() => window._gcOpenCalendarFeed()); await sleep(800); t = await seen(c); ok(!/Everyone \(all jobs\)/.test(t) && /personal schedule feed/.test(t), 'Calendar feed: his own feed only'); await c.page().reload(); await sleep(6000);
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 1 && !!window._setView, null, 60000); await sleep(2500);
  await go(c, 'scopes'); t = await seen(c, 'main'); ok(/Demo Mine Job/.test(t) && !Z.test(t), '📋 Scopes: his jobs only', t.slice(0, 200));
  await go(c, 'projects'); t = await seen(c, 'main'); ok(/Demo Mine Job/.test(t) && !Z.test(t) && !CO.test(t), 'Projects: his jobs only');
  await c.close();
}
if (ONLY.includes('B')) {
  console.log('B. PM, phone');
  seed(); const c = await open(PM, true);
  let t = await seen(c, '#_gcJobPick'); ok(!CO.test(t) && !Z.test(t) && !/All jobs ›/.test(t) && /My jobs ›/.test(t), 'Home: no company switch, “My jobs ›”', t.slice(0, 200));
  await c.ev(() => window._gcJobBoard.sheet()); await sleep(1500); t = await seen(c, '#gc-jb-sheet'); ok(/Demo Mine Job/.test(t) && !/All PMs|Zeta/.test(t), '📊 Job board on the phone: his jobs, no PM filter', t.slice(0, 200));
  await c.ev(() => window._gcJobBoard.close());
  await click(c, 'My Schedule', '#gc-fh-tabs button', true); await sleep(1200); t = await seen(c, '.gc-pmf-sheet'); ok(/Mine roof frame/.test(t) && !/Everyone/.test(t) && !Z.test(t), '📅 My Schedule: his day, no Everyone', t.slice(0, 200));
  if (SHOTS) await c.page().screenshot({ path: SHOTS + '/pmnoco_phone.png' });
  await c.close();
}
if (ONLY.includes('C')) {
  console.log('C. APM, computer');
  seed('Assistant Project Manager'); const c = await open(PM);
  await go(c, 'schedule'); let t = await seen(c, 'main'); ok(!CO.test(t) && !Z.test(t), 'Schedule: no company tab, no job he is not on', t.match(/.{40}(Zeta|Active Company).{30}/));
  ok(/Helped roof/.test(t), 'the job he helps on is on his schedule', t.slice(0, 300));
  await click(c, 'Job board', 'main button'); t = await seen(c, '#gc-jb'); ok(!/All PMs|Zeta/.test(t), 'Job board: his jobs only', t.slice(0, 200));
  await c.ev(() => window._gcOpenDocUploader()); await sleep(1200); t = await seen(c); ok(/Zeta Other Job/.test(t), 'Upload documents: he still finds every job (to add info to it)');
  await c.close();
}
if (ONLY.includes('D')) {
  console.log('D. Admin, computer');
  seed(); const c = await open(ADMIN);
  await go(c, 'schedule'); let t = await seen(c, 'main'); ok(/🏢 Active Company/.test(t) && /👁 Everything/.test(t), 'Active Company and Everything are there');
  await click(c, 'Active Company', 'main button'); t = await seen(c, 'main'); ok(/Zeta roof/.test(t) && /Mine roof frame/.test(t), 'the company tab shows every PM’s work');
  await c.ev(() => window._gcVAS.set('Project Manager')); await sleep(3000); await go(c, 'schedule'); t = await seen(c, 'main');
  ok(!CO.test(t) && !Z.test(t), '👁 View as Project Manager: the PM way', t.match(/.{40}(Zeta|Active Company|Everything).{30}/));
  await go(c, 'dashboard'); t = await seen(c); ok(!/🏢 Company\b/.test(t), '… and no 🏢 Company switch on the start page', t.match(/.{40}🏢 Company.{30}/));
  await c.ev(() => window._gcVAS.set('')); await sleep(2500); await go(c, 'schedule'); t = await seen(c, 'main'); ok(/🏢 Active Company/.test(t), 'back to admin: the company tab is back');
  await c.close();
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
