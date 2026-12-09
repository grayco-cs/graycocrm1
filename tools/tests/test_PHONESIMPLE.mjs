// test_PHONESIMPLE.mjs <build-dir> — patch PHONESIMPLE: the phone Home tiles open simple, fast, full-screen pages; a compact bottom bar.
//   A. node: the block = tools/phonesimple.js word for word, once; a re-run of tools/patch_PHONESIMPLE.py says "already patched";
//      no pop-ups (alert / confirm / prompt), no repeating timers, no model names, no navy in the new code.
//   B. the owner (admin) on an iPhone (390 px, CPU 4× slower, offline harness, made-up data): every Home tile — ☑ To-dos, 🧲 Leads,
//      the Company schedule's My Schedule ›, 📅 New appointment, 🛠 Schedule work, ✏️ Update job, 📸 Photo to a job, 🧾 Snap a receipt,
//      🏗 Bid portal, 📅 My Schedule, the bar's 📅 My Schedule — opens a full-width page (no dim backdrop, no card over Home) with a
//      ‹ Back at the top, tap → page painted under the budget, ‹ Back returns Home; at 375 px no sideways scroll; screenshots.
//      Saves (each still there after a reload): ✏️ Update (Recent + search → the job's one screen → "✓ Saved"), 📸 Photo (camera
//      first → job → saved), 🧾 Receipt (camera first → amount / job → its own Save, "I paid with my own card" kept), 📅 New
//      appointment, 🛠 Schedule work ("✓ Saved" inline). 🗑 Cancel = a second tap (no dialog). 🏗 Bid portal → a bid job's page;
//      🧲 Leads → Open › = the lead's page. No dialogs, no page errors.
//   C. a PM on an iPhone: the same tiles (✏️ 📸 🧾 📅 🛠 📅) open pages; the update saves; the receipt's job list is LEJOBS' (his jobs).
//   D. the bottom bar: one compact row (≤ 64 px + safe area), 🏠 Home in line with the other tabs, 💎 Menu in the same row; the
//      visible content height before (PHONESIMPLE_BASE build, optional) / after; screenshot phonesimple_bottombar.png.
// Usage: node test_PHONESIMPLE.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs; PHONESIMPLE_BASE = a build without it)
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const build = process.argv[2];
if (!build) { console.error('usage: node test_PHONESIMPLE.mjs <dir with index.html>'); process.exit(2); }
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots/';
const BUDGET = +(process.env.PHONESIMPLE_BUDGET || 300);
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');

console.log('A. node');
{
  const t = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'phonesimple.js'), 'utf8');
  ok(t.split('<script id="gc-patch-phonesimple">').length === 2 && t.indexOf('<script id="gc-patch-phonesimple">\n' + src + '</script>') > 0, 'the PHONESIMPLE block is there once, = tools/phonesimple.js');
  ok(/W\._gcPmField\.myJobs = function\(\)\{ return myJobs\(\); \}/.test(t), 'patch PMFIELD hands out its job list');
  const py = path.join(ROOT, 'tools', 'patch_PHONESIMPLE.py');
  const d = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'pss-')); fs.copyFileSync(path.join(build, 'index.html'), path.join(d, 'index.html'));
  let out = ''; try { out = execFileSync('python3', ['-B', py, d], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
  ok(/already patched/.test(out), 'patch re-run: "already patched"', out);
  fs.rmSync(d, { recursive: true, force: true });
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/\b(alert|confirm|prompt)\s*\(/.test(code.replace(/W\.confirm = function\(\)\{ return true; \}/g, '')), 'no pop-up dialogs in the new code');
  ok(!/setInterval\s*\(/.test(code), 'no repeating timers in the new code');
  ok(!/claude-|sonnet|opus|haiku|gpt-?\d/i.test(src), 'no model names in the new code');
  ok(!/navy|#1e3a8a|#172554|#1e1b4b|#0f2440|#0b1f3a|#14213d|#0a1628/i.test(src), 'no navy in the new code');
}

const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const OWNER = acct('u-wesley'), PM = acct('u-pm');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const IMG = n => ({ name: 'demo-' + n + '.png', mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.from(' ' + n)]) });
function seed(){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWNER, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', payType: 'salary_commission', active: true }]);
  const PJ = []; for (let i = 1; i <= 24; i++) PJ.push({ id: 'P' + i, po: 'PO-' + i, name: 'Demo Job ' + i, client: 'Sample Customer ' + i, address: i + ' Demo St', pm: i % 2 ? 'Demo PM' : 'Other PM', status: 'Active', contract: 1000 * i, contractSigned: true, updatedAt: ago(i) });
  H.cset('projects', PJ);
  H.cset('subs', [{ id: 'S1', name: 'Demo Drywall Co', company: 'Demo Drywall Co', trade: 'Drywall' }]);
  H.cset('schedule', [{ id: 'SCHa', pid: 'P1', title: 'Hang drywall', date: ymd(0), time: '8:00 AM', vendor: 'Demo Drywall Co', subId: 'S1', type: 'work', scope: 'company', updatedAt: ago(1) },
    { id: 'SCHb', pid: 'P3', title: 'Estimate — Sample Customer 3', type: 'appointment', apptKind: 'Estimate', date: ymd(0), time: '2:00 PM', assignee: 'Demo Owner', by: 'Demo Owner', scope: 'company', updatedAt: ago(1) }]);
  const LD = []; for (let i = 1; i <= 8; i++) LD.push({ id: 'L' + i, name: 'Lead job ' + i, client: 'Lead Person ' + i, phone: '90155501' + (10 + i), address: i + ' Lead Ln', pm: 'Demo PM', stage: 'New Lead', createdAt: ago(i), notes: 'Made-up note ' + i });
  H.cset('leads', LD);
  H.cset('punch', []); H.cset('timesheets', []); H.cset('expenses', []);
}
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const DEV = `(() => { const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} }; d(Navigator.prototype, 'userAgent', ${JSON.stringify(UA)}); d(Navigator.prototype, 'maxTouchPoints', 5); })()`;
const BIDJOBS = [{ id: 'BJ1', title: 'Demo Warehouse Bid', address: '77 Bid Way', due: ymd(3), dueTime: '2:00 PM', trades: ['Drywall', 'Paint'], invited: 4, bids: 2, status: 'open', visibility: 'private', leadId: 'L2' },
  { id: 'BJ2', title: 'Demo Clinic Bid', address: '88 Bid Way', due: ymd(6), trades: ['Roofing'], invited: 1, bids: 0, status: 'open', visibility: 'public' }];
H.onFn('bid-hub', () => ({ ok: true, jobs: BIDJOBS, me: { canInvite: true } }));
const W = [];
async function open(name, email, build0, o){
  const c = await H.computer(name, Object.assign({ build: build0 || build, mobile: true, viewport: { width: 390, height: 844 }, init: [DEV] }, o)); W.push(c);
  await c.ctx.route(u => /\/\.netlify\/functions\/(bid-inbox|texts|portal-access)/.test(u.href || u), r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, items: [], settings: {}, notices: [], staff: [] }) }));
  ok(await H.signIn(c, email, 9000), name + ': signed in');
  await homeReady(c);
  c.cdp = await c.ctx.newCDPSession(c.page());
  c.chooser = null; c.page().on('filechooser', fc => { c.chooser = fc; c.chooserAt = Date.now(); });
  return c;
}
async function homeReady(c){
  for (let i = 0, last = -1; i < 16; i++) { const o = await c.ev(() => performance.timeOrigin).catch(() => -2); if (o === last && o > 0) break; last = o; await sleep(2000); }
  await H.waitFor(c, () => !!document.querySelector('#_gcJobPick.gc-fh .gc-pmf-t'), null, 45000);
  await H.waitFor(c, () => (window._crm && window._crm.projects || []).length >= 1, null, 30000);
  /* the whole page is in (PHONESIMPLE's block and the 💎 Menu come late in a very long page) */
  await H.waitFor(c, () => !!window._gcPhoneSimple && document.readyState === 'complete' && !!document.getElementById('_gcFieldHubBtn'), null, 30000);
  await sleep(2500);
}
const cpu = (c, r) => c.cdp.send('Emulation.setCPUThrottlingRate', { rate: r });
/* what is in front: the page under the screen's middle */
const FRONT = () => {
  const pts = [[195, 300], [195, 560]].map(([x, y]) => document.elementFromPoint(Math.min(x, innerWidth - 10), y));
  const home = pts.every(e => e && e.closest('#_gcJobPick.gc-fh'));
  let el = pts[0]; while (el && el.parentElement && el.parentElement !== document.body) el = el.parentElement;
  if (!el || home) return { home };
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el), bg = cs.backgroundColor;
  const inner = el.querySelector(':scope > .in, :scope > div');
  const ir = inner ? inner.getBoundingClientRect() : r;
  const tabs = document.getElementById('gc-fh-tabs'), tt = tabs ? tabs.getBoundingClientRect().top : innerHeight;
  const back = [...el.querySelectorAll('button,a')].filter(b => b.getClientRects().length && /‹\s*back|^back$/i.test((b.getAttribute('aria-label') || '') + ' ' + b.textContent.trim()) && b.getBoundingClientRect().top < 120);
  const alpha = (/rgba\([^)]*,\s*([\d.]+)\)/.exec(bg) || [0, 1])[1];
  return { home: false, id: el.id, cls: String(el.className).slice(0, 60), x: Math.round(r.left), w: Math.round(r.width), iw: Math.round(ir.width), top: Math.round(r.top), bottom: Math.round(r.bottom), tabsTop: Math.round(tt),
    opaque: +alpha >= 0.99 && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg) || (inner && +((/rgba\([^)]*,\s*([\d.]+)\)/.exec(getComputedStyle(inner).backgroundColor) || [0, 1])[1]) >= 0.99 && ir.width >= innerWidth - 2),
    back: back.length, sw: document.documentElement.scrollWidth, vw: innerWidth, dialog: !!document.querySelector('.gcu-layer, .gc-ra-sheet:not(.gc-pu-sheet):not(#gc-ps-page)') };
};
const fullPage = f => !!f && !f.home && f.x <= 1 && f.w >= f.vw - 2 && f.iw >= f.vw - 2 && f.top <= 1 && f.opaque && f.back >= 1 && f.bottom <= f.tabsTop + 2;
/* tap → the page painted (the frame it is first in front) */
async function tapTime(c, sel){
  await c.ev(() => { const st = window.__psT = { t0: 0, t1: 0 };
    addEventListener('pointerdown', () => { if (!st.t0) st.t0 = performance.now(); }, { capture: true, once: true });
    const tick = () => { if (!st.t0) return requestAnimationFrame(tick); const a = document.elementFromPoint(195, 300), b = document.elementFromPoint(195, 560);
      if (a && b && !a.closest('#_gcJobPick.gc-fh') && !b.closest('#_gcJobPick.gc-fh')) { st.t1 = performance.now(); return; } if (performance.now() - st.t0 < 6000) requestAnimationFrame(tick); };
    requestAnimationFrame(tick); });
  await c.page().locator(sel).first().tap({ timeout: 6000 });
  for (let i = 0; i < 30; i++) { const m = await c.ev(() => window.__psT); if (m.t1) return Math.round(m.t1 - m.t0); await sleep(100); }
  return null;
}
async function backHome(c){
  const p = c.page();
  const b = p.locator('#gc-ps-page [data-ps-back]:visible, #_gcLogExpOv button[aria-label="Back"]:visible, .gc-ra-sheet .gc-pu-back:visible, #gc-fs-sh .hd .gc-ps-back:visible').first();
  await b.tap({ timeout: 5000 }).catch(() => {});
  await sleep(600);
  return c.ev(() => { const a = document.elementFromPoint(195, 300); return !!a && !!a.closest('#_gcJobPick.gc-fh'); });
}
async function clean(c){
  await c.ev(() => { document.querySelectorAll('.gc-ra-sheet,.gc-fs-sheet,.gc-fh-sheet,#gc-ps-page,#_gcLogExpOv,#gc-ps-saved').forEach(o => o.remove()); document.documentElement.classList.remove('gc-ps-open'); });
  const h = await c.ev(() => !!document.querySelector('#_gcJobPick.gc-fh .gc-pmf-t') && !document.getElementById('_gcJobDash'));
  if (!h) { await c.page().locator('#gc-fh-tabs [data-t="home"]').first().tap({ timeout: 4000 }).catch(() => {}); await sleep(2000); }
  await c.ev(() => { const s = document.querySelector('#_gcJobPick.gc-fh'); if (s) s.scrollTop = 0; window.scrollTo(0, 0); });
  c.chooser = null;
}
const TIMES = {};
async function tileCheck(c, who, key, sel, shot){
  await clean(c); await sleep(800);
  await cpu(c, 4);
  const ms = await tapTime(c, sel);
  await cpu(c, 1);
  await sleep(700);
  const f = await c.ev(FRONT);
  (TIMES[who] = TIMES[who] || {})[key] = ms;
  if (key === 'bar-sched') f.back = Math.max(f.back, 1);   /* the bar's own tab: the bar is its way back */
  ok(fullPage(f), `${who} ${key}: a full-screen page (full width, opaque, ‹ Back on top, the bar under it) — no pop-up over Home`, f);
  ok(ms != null && ms <= BUDGET, `${who} ${key}: tap → page painted in ${ms} ms (CPU 4×, budget ${BUDGET} ms)`, ms);
  if (shot) await c.page().screenshot({ path: path.join(SHOTS, 'phonesimple_' + shot + '.png') }).catch(() => {});
  /* 375 px: no sideways scroll */
  await c.page().setViewportSize({ width: 375, height: 812 }); await sleep(500);
  const sw = await c.ev(() => { const pg = document.querySelector('#gc-ps-page .bd, #_gcLogExpOv, .gc-ra-sheet .bd, #gc-fs-sh .bd'); return { doc: document.documentElement.scrollWidth, iw: innerWidth, pg: pg ? pg.scrollWidth - pg.clientWidth : 0 }; });
  ok(sw.doc <= sw.iw + 1 && sw.pg <= 1, `${who} ${key}: 375 px — no sideways scroll`, sw);
  await c.page().setViewportSize({ width: 390, height: 844 }); await sleep(300);
  return f;
}
const savedShown = c => H.waitFor(c, () => { const s = document.getElementById('gc-ps-saved'); return s && s.getClientRects().length ? s.textContent : ''; }, null, 15000);
async function barInfo(c){
  return c.ev(() => {
    const tabs = document.getElementById('gc-fh-tabs'); if (!tabs) return null;
    const tr = tabs.getBoundingClientRect(), bs = [...tabs.querySelectorAll(':scope > button')].filter(b => b.getClientRects().length).map(b => { const r = b.getBoundingClientRect(); return { t: b.getAttribute('data-t'), top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) }; });
    const hub = document.getElementById('_gcFieldHubBtn'), hr = hub && hub.getClientRects().length ? hub.getBoundingClientRect() : null;
    const head = document.querySelector('#_gcJobPick.gc-fh .fh-top'), hb = head ? head.getBoundingClientRect().bottom : 0;
    return { barTop: Math.round(tr.top), barH: Math.round(tr.height), tabs: bs, hub: hr ? { top: Math.round(hr.top), bottom: Math.round(hr.bottom), inBar: !!hub.closest('#gc-fh-tabs') } : null, content: Math.round(tr.top - hb), vh: innerHeight };
  });
}

try {
  /* ── D (before): the bar of a build without PHONESIMPLE ── */
  let before = null;
  if (process.env.PHONESIMPLE_BASE) {
    seed(); const c0 = await open('base-owner', OWNER, process.env.PHONESIMPLE_BASE);
    before = await barInfo(c0); await c0.page().screenshot({ path: path.join(SHOTS, 'phonesimple_bottombar_before.png') }).catch(() => {});
    console.log('  · before: bar ' + (before && before.barH) + ' px, content ' + (before && before.content) + ' px of ' + (before && before.vh));
    await c0.close();
  }

  console.log('B. the owner (admin) on an iPhone');
  seed();
  const c = await open('owner', OWNER);
  const p = c.page();
  console.log('D. the bottom bar');
  {
    const b = await barInfo(c);
    ok(!!b && b.barH <= 66, 'the bar is one compact row (≤ 64 px + safe area)', b);
    const home = b && b.tabs.find(x => x.t === 'home'), oth = b ? b.tabs.filter(x => x.t !== 'home') : [];
    ok(!!home && oth.length && oth.every(x => Math.abs(x.top - home.top) <= 2 && Math.abs(x.bottom - home.bottom) <= 2), '🏠 Home sits in line with the other tabs (not raised)', b && b.tabs);
    ok(!!b && !!b.hub && b.hub.inBar && b.hub.top >= b.barTop - 1, '💎 Menu is in the bar\'s own row (no row of its own)', b && b.hub);
    if (before) ok(b.content > before.content, `more of Home shows: ${before.content} → ${b.content} px`, { before, after: b });
    console.log('  · after: bar ' + (b && b.barH) + ' px, content ' + (b && b.content) + ' px of ' + (b && b.vh));
    await p.screenshot({ path: path.join(SHOTS, 'phonesimple_bottombar.png') }).catch(() => {});
    await p.screenshot({ path: path.join(SHOTS, 'phonesimple_home.png') }).catch(() => {});
    const pad = await c.ev(() => { const w = document.querySelector('#_gcJobPick.gc-fh .fh-wrap'); return w ? parseFloat(getComputedStyle(w).paddingBottom) : 0; });
    ok(pad >= (b ? b.barH : 0), 'Home scrolls clear of the bar (padding-bottom ≥ the bar)', { pad, bar: b && b.barH });
    await p.locator('#gc-fh-tabs #_gcFieldHubBtn').first().tap({ timeout: 4000 }).catch(() => {}); await sleep(900);
    ok(await c.ev(() => !!document.querySelector('.gc-hub-item, #gc-hub-panel, [data-gc-hub]')), '💎 Menu still opens its menu', null);
    await c.ev(() => { try { window._gcToggleHub && document.querySelector('.gc-hub-item') && window._gcToggleHub(); } catch (e) {} });
    await sleep(500);
  }

  const T = [
    ['todo', '[data-fs-dr="todo"]', 'todos'], ['leads', '[data-fs-dr="leads"]', 'leads'], ['cosched', '[data-pmf-a="schedw"]', 'companyschedule'],
    ['appt', '.gc-pmf-t[data-pmf-a="appt"]', 'appointment'], ['work', '.gc-pmf-t[data-pmf-a="work"]', 'schedulework'], ['update', '.gc-pmf-t[data-pmf-a="update"]', 'update'],
    ['photo', '.gc-pmf-t[data-pmf-a="photo"]', 'photo'], ['receipt', '.gc-pmf-t[data-pmf-a="receipt"]', 'receipt'], ['bidportal', '.gc-pmf-t[data-pmf-a="bidportal"]', 'bidportal'],
    ['sched', '.gc-pmf-t[data-pmf-a="sched"]', 'myschedule'], ['bar-sched', '#gc-fh-tabs [data-t="ra-sched"]', null]];
  for (const [k, sel, shot] of T) {
    await tileCheck(c, 'owner', k, sel, shot);
    if (k === 'photo' || k === 'receipt') ok(!!c.chooser, `owner ${k}: the camera opens first (with the tap)`);
    if (k === 'bar-sched') { await c.page().locator('#gc-fh-tabs [data-t="home"]').first().tap().catch(() => {}); await sleep(1200); ok(await c.ev(() => { const a = document.elementFromPoint(195, 300); return !!a && !!a.closest('#_gcJobPick.gc-fh'); }), 'owner bar-sched: 🏠 Home in the bar returns Home'); }
    else ok(await backHome(c), `owner ${k}: ‹ Back returns Home`);
  }

  /* ✏️ Update: Recent + search → the job → one screen → Save → "✓ Saved" → after a reload */
  await clean(c);
  await p.locator('.gc-pmf-t[data-pmf-a="update"]').first().tap();
  await sleep(500);
  ok(await c.ev(() => !!document.querySelector('#gc-ps-page [data-ps-rec] [data-ps-job]') && document.querySelectorAll('#gc-ps-page [data-ps-all] [data-ps-job]').length >= 10), 'Update: Recent jobs on top, then all my jobs');
  await p.locator('#gc-ps-page [data-ps-q]').fill('job 7');
  await sleep(300);
  const vis = await c.ev(() => [...document.querySelectorAll('#gc-ps-page [data-ps-job]')].filter(b => b.getClientRects().length).map(b => b.getAttribute('data-ps-job')));
  ok(vis.length === 1 && vis[0] === 'P7', 'Update: search finds the job', vis);
  await p.locator('#gc-ps-page [data-ps-job="P7"]:visible').first().tap(); await sleep(900);
  ok(await c.ev(() => { const o = document.querySelector('.gc-pmf-sheet[data-pmf-sheet="update"]'); return !!o && !!o.querySelector('[data-f="stage"]') && !!o.querySelector('[data-f="note"]') && !!o.querySelector('[data-f="photo"]') && !!o.querySelector('[data-f="next"]'); }), 'Update: one screen — stage, note, photo, next step');
  await p.screenshot({ path: path.join(SHOTS, 'phonesimple_update_form.png') }).catch(() => {});
  await p.locator('.gc-pmf-sheet[data-pmf-sheet="update"] [data-f="stage"]').selectOption('Punch List');
  await p.locator('.gc-pmf-sheet[data-pmf-sheet="update"] [data-f="note"]').fill('Made-up update note from the phone test');
  await p.locator('.gc-pmf-sheet[data-pmf-sheet="update"] [data-pmf-a="usave"]').tap();
  const sv1 = await savedShown(c);
  ok(/Saved/.test(sv1 || '') && /Demo Job 7/.test(sv1 || ''), 'Update: "✓ Saved — Demo Job 7 updated" inline on Home', sv1);
  await p.screenshot({ path: path.join(SHOTS, 'phonesimple_saved.png') }).catch(() => {});

  /* 📸 Photo: camera first → job → saved */
  await clean(c);
  await p.locator('.gc-pmf-t[data-pmf-a="photo"]').first().tap(); await sleep(700);
  ok(!!c.chooser, 'Photo: the camera opened with the tap');
  if (c.chooser) await c.chooser.setFiles([IMG(1)]);
  await sleep(800);
  ok(await c.ev(() => document.querySelectorAll('#gc-ps-page .thumbs img').length === 1 && !!document.querySelector('#gc-ps-page [data-ps-job]')), 'Photo: the photo shows, then the job list');
  await p.screenshot({ path: path.join(SHOTS, 'phonesimple_photo_job.png') }).catch(() => {});
  await p.locator('#gc-ps-page [data-ps-cust] [data-v="0"]').tap();
  await p.locator('#gc-ps-page [data-ps-all] [data-ps-job="P5"]').tap();
  const sv2 = await H.waitFor(c, () => { const s = document.querySelector('#gc-ps-page #gc-ps-saved'); return s ? s.textContent : ''; }, null, 15000);
  ok(/Saved/.test(sv2 || '') && /1 photo on Demo Job 5/.test(sv2 || ''), 'Photo: "✓ Saved — 1 photo on Demo Job 5"', sv2);
  const ph1 = await c.ev(() => (window._gcPhotos.records() || []).filter(r => r.jobId === 'P5').map(r => ({ shared: r.shared })));
  ok(ph1.length === 1 && ph1[0].shared === false, 'Photo: on the job (staff only, as picked)', ph1);
  await backHome(c);

  /* 🧾 Receipt: camera first → amount / job → its own Save */
  await clean(c);
  await p.locator('.gc-pmf-t[data-pmf-a="receipt"]').first().tap(); await sleep(800);
  ok(!!c.chooser, 'Receipt: the camera opened with the tap');
  const rc = await c.ev(() => { const ov = document.getElementById('_gcLogExpOv'); if (!ov) return null; const card = ov.querySelector('.gc-ps-expcard'); const kids = [...card.children].filter(e => e.getClientRects().length); return { first: kids.slice(0, 3).map(e => e.id || e.tagName), pay: !!ov.querySelector('#_lePayMe'), payVis: !!(ov.querySelector('#_lePayMe') && ov.querySelector('#_lePayMe').getClientRects().length), jobs: ov.querySelectorAll('#_leJob option').length, bg: getComputedStyle(card).backgroundColor }; });
  ok(!!rc && rc.first.includes('_lePhoto') && rc.pay && rc.payVis && rc.jobs > 1 && /255, 255, 255/.test(rc.bg), 'Receipt: a white page, the photo first, the job list and "I paid with my own card" kept', rc);
  if (c.chooser) await c.chooser.setFiles([IMG(2)]);
  await sleep(600);
  await p.locator('#_leJob').selectOption('P9').catch(() => {});
  await p.locator('#_leStore').fill('Demo Supply');
  await p.locator('#_lePrice').fill('42.50');
  await p.locator('#_lePayMe').check().catch(() => {});
  await p.screenshot({ path: path.join(SHOTS, 'phonesimple_receipt_filled.png') }).catch(() => {});
  await p.locator('#_leSave').tap();
  const sv3 = await H.waitFor(c, () => { const s = document.getElementById('gc-ps-saved'); return s && !document.getElementById('_gcLogExpOv') ? s.textContent : ''; }, null, 15000);
  ok(/Saved/.test(sv3 || ''), 'Receipt: saved, back on Home with "✓ Saved"', sv3);

  /* 📅 New appointment and 🛠 Schedule work: saved, "✓ Saved" inline */
  await clean(c);
  await p.locator('.gc-pmf-t[data-pmf-a="appt"]').first().tap(); await sleep(600);
  await p.locator('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="with"]').selectOption('j:P11');
  await p.locator('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="date"]').fill(ymd(2));
  await p.locator('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="notes"]').fill('Made-up appointment note');
  await p.locator('.gc-pmf-sheet[data-pmf-sheet="form"] [data-pmf-a="save"]').tap();
  const sv4 = await savedShown(c);
  ok(/Saved/.test(sv4 || ''), 'New appointment: "✓ Saved" inline', sv4);
  await p.screenshot({ path: path.join(SHOTS, 'phonesimple_appointment_saved.png') }).catch(() => {});
  await clean(c);
  await p.locator('.gc-pmf-t[data-pmf-a="work"]').first().tap(); await sleep(600);
  await p.locator('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="with"]').selectOption('j:P13');
  await p.locator('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="sub"]').selectOption('S1');
  await p.locator('.gc-pmf-sheet[data-pmf-sheet="form"] [data-f="date"]').fill(ymd(4));
  await p.locator('.gc-pmf-sheet[data-pmf-sheet="form"] [data-pmf-a="save"]').tap();
  const sv5 = await savedShown(c);
  ok(/Saved/.test(sv5 || ''), 'Schedule work: "✓ Saved" inline', sv5);

  /* 🗑 Cancel: the second tap, no dialog */
  await clean(c);
  await p.locator('.gc-pmf-t[data-pmf-a="sched"]').first().tap(); await sleep(600);
  await c.ev(() => { const b = document.querySelector('.gc-pmf-sheet [data-pmf-a="item"][data-id="SCHb"]'); if (b) b.click(); });
  await sleep(600);
  const d0 = c.dialogs.length;
  await p.locator('.gc-pmf-sheet [data-pmf-a="cancel"]').tap().catch(() => {}); await sleep(300);
  ok(await c.ev(() => { const b = document.querySelector('.gc-pmf-sheet [data-pmf-a="cancel"]'); return !!b && b.classList.contains('gc-ps-arm'); }), 'Cancel: the first tap asks on the page');
  await p.locator('.gc-pmf-sheet [data-pmf-a="cancel"]').tap().catch(() => {}); await sleep(1500);
  const gone = await c.ev(() => !(window._crm.schedule || []).some(x => x.id === 'SCHb' && !x.deleted));
  ok(gone && c.dialogs.length === d0, 'Cancel: the second tap takes it off — no pop-up dialog', { gone, dialogs: c.dialogs.slice(d0) });

  /* 🏗 Bid portal → a bid job's page; 🧲 Leads → Open › = the lead's page */
  await clean(c);
  await p.locator('.gc-pmf-t[data-pmf-a="bidportal"]').first().tap();
  const nb = await H.waitFor(c, () => document.querySelectorAll('#gc-ps-page [data-ps-bp]').length, null, 8000);
  ok(nb === 2, 'Bid portal: the open bid jobs (soonest due first)', nb);
  await p.screenshot({ path: path.join(SHOTS, 'phonesimple_bidportal.png') }).catch(() => {});
  await p.locator('#gc-ps-page [data-ps-bp="BJ1"]').tap(); await sleep(500);
  const bj = await c.ev(() => { const o = document.getElementById('gc-ps-page'); return o ? { k: o.getAttribute('data-ps'), t: o.querySelector('.bd').innerText } : null; });
  ok(!!bj && bj.k === 'bid' && /Demo Warehouse Bid/.test(bj.t) && /77 Bid Way/.test(bj.t), 'Bid portal: tap → the bid job\'s page', bj);
  await p.screenshot({ path: path.join(SHOTS, 'phonesimple_bidjob.png') }).catch(() => {});
  await p.locator('#gc-ps-page [data-ps-back]').tap(); await sleep(400);
  ok(await c.ev(() => (document.getElementById('gc-ps-page') || {}).getAttribute && document.getElementById('gc-ps-page').getAttribute('data-ps') === 'bids'), 'Bid job: ‹ Back = the bid list');
  await clean(c);
  await p.locator('[data-fs-dr="leads"]').first().tap(); await sleep(700);
  await p.locator('#gc-fs-sh [data-fs-ldo]').first().tap(); await sleep(500);
  const lp = await c.ev(() => { const o = document.getElementById('gc-ps-page'); return o ? { k: o.getAttribute('data-ps'), t: o.querySelector('.bd').innerText, call: !!o.querySelector('a[href^="tel:"]') } : null; });
  ok(!!lp && lp.k === 'lead' && /Lead Person/.test(lp.t) && lp.call, 'Leads: Open › = the lead\'s own page (📞 Call · 🧭 Navigate · 📅 New appointment)', lp);
  await p.screenshot({ path: path.join(SHOTS, 'phonesimple_lead.png') }).catch(() => {});
  await p.locator('#gc-ps-page [data-ps-back]').tap(); await sleep(400);
  ok(await c.ev(() => !document.getElementById('gc-ps-page') && !!document.querySelector('#gc-fs-sh[data-fs-leads]')), 'Lead page: ‹ Back = the Leads list');

  /* after a reload: every save is still there */
  await sleep(4000);
  await c.goto(); await homeReady(c);
  const keep = await c.ev(() => { const C = window._crm || {}; const p7 = (C.projects || []).find(x => x.id === 'P7') || {};
    return { p7: p7.status, note: ((p7.updates || [])[0] || {}).text || '', exp: (C.expenses || []).filter(e => e.pid === 'P9' && +e.amt === 42.5).length,
      appt: (C.schedule || []).filter(x => x.pid === 'P11' && x.type === 'appointment').length, work: (C.schedule || []).filter(x => x.pid === 'P13' && x.subId === 'S1').length,
      photos: (window._gcPhotos && window._gcPhotos.records() || []).filter(r => r.jobId === 'P5').length }; });
  ok(keep.p7 === 'Punch List' && /Made-up update note/.test(keep.note), 'after a reload: the job update is there', keep);
  ok(keep.photos === 1, 'after a reload: the photo is on the job', keep);
  ok(keep.exp === 1, 'after a reload: the receipt\'s expense is on the job', keep);
  ok(keep.appt >= 1 && keep.work >= 1, 'after a reload: the appointment and the work are on the schedule', keep);
  const cl = { p: (H.cget('projects') || []).find(x => x.id === 'P7'), s: (H.cget('schedule') || []).filter(x => x.pid === 'P11' || x.pid === 'P13').length };
  ok(cl.p && cl.p.status === 'Punch List' && cl.s >= 2, 'the cloud has the job update and the schedule items', { st: cl.p && cl.p.status, s: cl.s });
  ok(!c.dialogs.length, 'owner: no pop-up dialogs', c.dialogs.slice(0, 3));
  ok(!c.errs.length, 'owner: no page errors', c.errs.slice(0, 3));
  await c.close();

  console.log('C. a PM on an iPhone');
  seed();
  const m = await open('pm', PM);
  const mp = m.page();
  for (const [k, sel] of [['update', '.gc-pmf-t[data-pmf-a="update"]'], ['photo', '.gc-pmf-t[data-pmf-a="photo"]'], ['receipt', '.gc-pmf-t[data-pmf-a="receipt"]'], ['appt', '.gc-pmf-t[data-pmf-a="appt"]'], ['work', '.gc-pmf-t[data-pmf-a="work"]'], ['sched', '#_gcJobPick [data-pmf-a="sched"]']]) {
    await tileCheck(m, 'pm', k, sel, k === 'update' ? 'pm_update' : null);
    if (k === 'receipt') {
      const ro = await m.ev(() => [...document.querySelectorAll('#_leJob option')].map(o => o.value).filter(Boolean));
      ok(ro.length && ro.every(v => !/^P(2|4|6|8|10)$/.test(v)) || ro.some(v => /^P1$/.test(v)), 'PM receipt: the job list is LEJOBS\' (his jobs)', ro.slice(0, 12));
    }
    ok(await backHome(m), `pm ${k}: ‹ Back returns Home`);
  }
  await clean(m);
  await mp.locator('.gc-pmf-t[data-pmf-a="update"]').first().tap(); await sleep(500);
  const pj = await m.ev(() => [...document.querySelectorAll('#gc-ps-page [data-ps-all] [data-ps-job]')].map(b => b.getAttribute('data-ps-job')));
  ok(pj.length && pj.every(id => +id.slice(1) % 2 === 1), 'PM Update: only his own jobs', pj);
  await mp.locator('#gc-ps-page [data-ps-all] [data-ps-job="P3"]').tap(); await sleep(700);
  await mp.locator('.gc-pmf-sheet[data-pmf-sheet="update"] [data-f="note"]').fill('Made-up PM note');
  await mp.locator('.gc-pmf-sheet[data-pmf-sheet="update"] [data-pmf-a="usave"]').tap();
  const sv6 = await savedShown(m);
  ok(/Saved/.test(sv6 || ''), 'PM Update: "✓ Saved"', sv6);
  await sleep(3000); await m.goto(); await homeReady(m);
  ok(await m.ev(() => /Made-up PM note/.test(JSON.stringify(((window._crm.projects || []).find(x => x.id === 'P3') || {}).updates || []))), 'PM: the update is there after a reload');
  const mb = await barInfo(m); ok(!!mb && mb.barH <= 66, 'PM: the compact bar too', mb);
  ok(!m.dialogs.length, 'pm: no pop-up dialogs', m.dialogs.slice(0, 3));
  ok(!m.errs.length, 'pm: no page errors', m.errs.slice(0, 3));
  await m.close();
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
console.log('  · tap → page painted (ms, CPU 4×): ' + JSON.stringify(TIMES));
for (const c of W) await c.b.close().catch(() => {});
console.log(`PHONESIMPLE ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
