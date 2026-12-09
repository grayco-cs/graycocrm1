// test_PHONENODESK.mjs <build-dir> — patch PHONENODESK: a phone never shows the Desk (owner 12/9: the full desk sidebar and the
// computer Company Dashboard on his iPhone — "this was on my phone view it shouldn't ever be on there that's an app").
//   A. node: the patch is there once; a re-run of tools/patch_PHONENODESK.py on a copy says "already patched".
//   B. the owner (admin) on an iPhone (iPhone UA, touch, 390 px): GrayCo Field (the phone home); no desk left menu, no sideways
//      scroll; ☰ More and ⚙ Settings offer no Desk view; the Desk switches (☰ More's old item, _gcChooseView('desk'),
//      _gcSetFieldMode(false), the old 🖥 Desk button) keep GrayCo Field; turned sideways (844 × 390) and back the same.
//   C. the installed Home Screen app (standalone) on an iPhone: the same.
//   D. a crew member (Superintendent) on an iPhone: the same.
//   E. a computer (1440 px): the Desk with its left menu; no phone class. An iPad: 🖥 Desk still opens the Desk.
//   F. no page errors.
// Screenshots: SHOTS (default scratchpad/shots/), PHONENODESK_TAG names them (before / after).
// Usage: node test_PHONENODESK.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const build = process.argv[2];
if (!build) { console.error('usage: node test_PHONENODESK.mjs <dir with index.html>'); process.exit(2); }
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots/';
const TAG = process.env.PHONENODESK_TAG || 'after';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

console.log('A. node');
{
  const t = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  ok(t.split('<script id="gc-patch-phonenodesk">').length === 2 && (t.match(/__GC_PATCH_PHONENODESK__/g) || []).length >= 1, 'the PHONENODESK block is there once');
  ok(t.indexOf('function phoneOnly()') > 0 && t.indexOf('gc-phone-nodesk') > 0, 'FIELDDESK knows a phone');
  const py = path.join(build, 'tools', 'patch_PHONENODESK.py');
  if (fs.existsSync(py)) {
    const d = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'pnd-')); fs.copyFileSync(path.join(build, 'index.html'), path.join(d, 'index.html'));
    let out = ''; try { out = execFileSync('python3', ['-B', py, d], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
    ok(/already patched/.test(out), 'patch re-run: "already patched"', out);
    fs.rmSync(d, { recursive: true, force: true });
  }
}

const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const OWNER = acct('u-wesley'), CREW = acct('u-pm');
function seed(){
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWNER, role: 'Admin', payType: 'owner', active: true },
    { id: 'u9', name: 'Demo Super', email: CREW, role: 'Superintendent', active: true }]);
  H.cset('projects', [{ id: 'P1', po: 'PO-1', name: 'Demo Job', client: 'Sample Customer', address: '1 Demo St', superintendent: 'Demo Super', status: 'Active', contract: 1000, contractSigned: true }]);
  H.cset('leads', []); H.cset('schedule', []); H.cset('punch', []); H.cset('timesheets', []);
}
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const UA_IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const dev = (ua, standalone) => `(() => { const d = (o, k, v) => { try { Object.defineProperty(o, k, { get: () => v, configurable: true }); } catch (e) {} };
  d(Navigator.prototype, 'userAgent', ${JSON.stringify(ua)}); d(Navigator.prototype, 'maxTouchPoints', 5);
  ${standalone ? `d(Navigator.prototype, 'standalone', true); const mm = window.matchMedia.bind(window);
  window.matchMedia = q => /display-mode:\\s*standalone/.test(q) ? { matches: true, media: q, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, onchange: null } : mm(q);` : ''} })()`;

/* in the page: what is on screen */
const S = c => c.ev(() => {
  const H = document.documentElement, vis = e => !!e && e.isConnected && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length > 0 && e.getBoundingClientRect().width > 20;
  const aside = [...document.querySelectorAll('#root aside')].filter(vis).map(e => Math.round(e.getBoundingClientRect().width));
  const fh = ['_gcJobPick', '_gcJobDash', '_gcFieldHomeOv'].map(id => document.getElementById(id)).filter(vis).map(e => e.id);
  return { field: H.classList.contains('_fieldmode'), fh, aside, phoneCls: H.classList.contains('gc-phone-nodesk'), sw: H.scrollWidth, iw: innerWidth,
    pref: window._gcView && window._gcView.pref(), deskBtns: [...document.querySelectorAll('[data-gc-view="desk"],#_fmToggle,#_jpDesk,#_fhDesk,#_gcDeskBtn')].filter(vis).map(e => (e.id || e.textContent).slice(0, 30)) };
});
const phoneOK = s => !!s && s.field && s.fh.length > 0 && !s.aside.length && s.sw <= s.iw + 1;
async function waitS(c, f, ms){ const t0 = Date.now(); let s; while (Date.now() - t0 < ms) { s = await S(c).catch(() => null); if (f(s)) return s; await sleep(300); } return s; }
async function holds(c, f, ms){ const t0 = Date.now(); while (Date.now() - t0 < ms) { const s = await S(c).catch(() => null); if (!f(s)) return s || { gone: true }; await sleep(250); } return null; }
const W = [];
async function open(name, email, o){
  seed(); const c = await H.computer(name, Object.assign({ build }, o)); W.push(c);
  await c.ctx.route(u => /\/\.netlify\/functions\/(bid-inbox|texts|portal-access)/.test(u.href || u), r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, items: [], settings: {}, notices: [], staff: [] }) }));
  ok(await H.signIn(c, email, 8000), name + ': signed in');
  return c;
}

/* every Desk way out on a phone keeps GrayCo Field */
async function phoneChecks(c, who, shot){
  let s = await waitS(c, phoneOK, 30000);
  ok(phoneOK(s), who + ': GrayCo Field (the phone home), no desk left menu, no sideways scroll', s);
  ok(s && s.phoneCls, who + ': marked as a phone (gc-phone-nodesk)', s);
  ok(s && !s.deskBtns.length, who + ': no 🖥 Desk button on screen', s && s.deskBtns);
  const p = c.page();
  await p.locator('#gc-fh-tabs [data-t="more"]').first().tap({ timeout: 4000 }).catch(() => {}); await sleep(700);
  const more = await c.ev(() => { const sh = document.querySelector('.gc-fh-sheet'); return sh ? { txt: sh.innerText.replace(/\s+/g, ' ').slice(0, 300), desk: !!sh.querySelector('[data-gc-view="desk"]') } : null; });
  ok(!more || !more.desk, who + ': ☰ More has no Desk view', more);
  if (more && more.desk) { await p.locator('.gc-fh-sheet [data-gc-view="desk"]').first().tap({ timeout: 4000 }).catch(() => {}); await sleep(2500); if (shot) await p.screenshot({ path: shot }); }
  await c.ev(() => { document.querySelectorAll('.gc-fh-sheet,._gcSheetOv').forEach(o => o.remove()); });
  await c.ev(() => window._gcChooseView && window._gcChooseView('field')); await sleep(1500);
  const r = await c.ev(() => window._gcChooseView && window._gcChooseView('desk')); await sleep(2000);
  s = await S(c);
  if (shot && !(more && more.desk)) await p.screenshot({ path: shot });
  ok(phoneOK(s), who + ': _gcChooseView("desk") keeps GrayCo Field', { r, s });
  ok(!(await holds(c, phoneOK, 2500)), who + ': … and it holds');
  await c.ev(() => window._gcSetFieldMode && window._gcSetFieldMode(false)); await sleep(1200);
  s = await S(c); ok(phoneOK(s), who + ': _gcSetFieldMode(false) keeps GrayCo Field', s);
  await c.ev(() => { const b = document.getElementById('_fmToggle'); if (b) b.click(); }); await sleep(1500);
  s = await S(c); ok(phoneOK(s), who + ': the old 🖥 Desk button keeps GrayCo Field', s);
  /* turned sideways and back */
  await p.setViewportSize({ width: 844, height: 390 }); await sleep(1500);
  s = await S(c); ok(!!s && s.field && !s.aside.length && s.sw <= s.iw + 1, who + ': sideways (844 × 390): still GrayCo Field, no desk left menu', s);
  await p.setViewportSize({ width: 390, height: 844 }); await sleep(1200);
  s = await waitS(c, phoneOK, 6000); ok(phoneOK(s), who + ': upright again: GrayCo Field', s);
}

try {
  console.log('B. owner on an iPhone');
  { const c = await open('owner-iphone', OWNER, { mobile: true, init: [dev(UA_IPHONE)] }); await sleep(3000);
    await phoneChecks(c, 'owner iPhone', path.join(SHOTS, 'phonenodesk_' + TAG + '.png'));
    ok(!c.errs.length, 'owner iPhone: no page errors', c.errs.slice(0, 3)); await c.close(); }

  console.log('C. installed Home Screen app (standalone) on an iPhone');
  { const c = await open('owner-app', OWNER, { mobile: true, init: [dev(UA_IPHONE, true)] }); await sleep(3000);
    ok(await c.ev(() => !!(window._gcDevice && window._gcDevice.standalone && window._gcDevice.standalone())), 'standalone: the page sees the installed app');
    await phoneChecks(c, 'owner app');
    ok(!c.errs.length, 'owner app: no page errors', c.errs.slice(0, 3)); await c.close(); }

  console.log('D. crew member on an iPhone');
  { const c = await open('crew-iphone', CREW, { mobile: true, init: [dev(UA_IPHONE)] }); await sleep(3000);
    await phoneChecks(c, 'crew iPhone');
    ok(!c.errs.length, 'crew iPhone: no page errors', c.errs.slice(0, 3)); await c.close(); }

  console.log('E. computer 1440 px and iPad');
  { const c = await open('owner-desk', OWNER, {}); await sleep(3000);
    let s = await waitS(c, s => !!s && !s.field && s.aside.length > 0, 20000);
    ok(!!s && !s.field && s.aside.length > 0 && s.aside[0] >= 150, 'computer: the Desk with its left menu', s);
    ok(!!s && !s.phoneCls, 'computer: not marked as a phone', s);
    await c.ev(() => window._gcChooseView('field')); await sleep(1500);
    await c.ev(() => window._gcChooseView('desk')); await sleep(2000);
    s = await waitS(c, s => !!s && !s.field && s.aside.length > 0, 8000);
    ok(!!s && !s.field && s.aside.length > 0, 'computer: 📱 Field → 🖥 Desk still works', s);
    ok(!c.errs.length, 'computer: no page errors', c.errs.slice(0, 3)); await c.close(); }
  { const c = await open('owner-ipad', OWNER, { viewport: { width: 1180, height: 820 }, mobile: true, init: [dev(UA_IPAD)] }); await sleep(3000);
    let s = await S(c);
    ok(!!s && !s.phoneCls, 'iPad: not marked as a phone', s);
    await c.ev(() => window._gcChooseView('desk')); await sleep(2000);
    s = await waitS(c, s => !!s && !s.field && s.aside.length > 0, 8000);
    ok(!!s && !s.field && s.aside.length > 0, 'iPad: 🖥 Desk still opens the Desk (tablets unchanged)', s);
    await c.close(); }
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
for (const c of W) await c.b.close().catch(() => {});
console.log(`PHONENODESK ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
