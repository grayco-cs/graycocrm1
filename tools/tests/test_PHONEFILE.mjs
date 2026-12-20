// test_PHONEFILE.mjs <repo> [shot-dir] — patch PHONEFILE (owner 12/19, iPhone, Admin, a commercial job: "I'm trying to add file and a
// receipt in here and it's not reading taking it and froze here"; then a black screen on coming back to the app; frozen again on reopening).
// Offline harness, made-up job / receipts only; the receipt reader's answer is mocked.
//   A. node: the block = tools/phonefile.js word for word, once; patch re-run "already patched"; no alert / confirm / prompt; no model names.
//   B. an Admin on an iPhone 13 (390 px), the commercial job's phone screen, tapping like a person:
//      1. 📷 Add Photo/File → a 12 MP receipt photo → "What did you add?" → 🧾 Receipt → "Reading the receipt…" → the form (vendor, date,
//         total, tax) → 💾 Save expense: a job expense with the receipt attached, the receipt on the job's Documents, Spent goes up;
//         the picture was made small (≤ 1600 px) before it was saved or read.
//      2. a HEIC-named photo, the server has no AI key: a plain message + "Save without reading" → the empty form → typed → saved.
//      3. a PDF → 📄 File for the job → on the job's Documents.
//      4. a photo → 📷 Job photo → GrayCo Photos (made small first).
//      5. leaving the app while reading and coming back (visibilitychange + pagehide / pageshow persisted): still reading, then the form;
//         a dark empty layer / GrayCo Photos' "hide everything" left behind is gone; the job screen and tabs are on screen and tappable.
//      6. the header's 📷 Camera → 🖼 Library → a big photo → made small; leaving and coming back leaves no black screen.
//   C. a stuck big upload waiting from before (full-size picture, the file store failing): the app starts and stays usable, the picture
//      stops retrying after 2 tries → "📎 Couldn't save — tap to retry or discard" → Discard.
//   D. no page errors, no pop-ups.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PHONEFILE.mjs <repo> [shot-dir]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || process.env.PHONEFILE_SHOTS || path.join(process.env.TMPDIR || os.tmpdir(), 'gc-shots', 'phonefile');
const TAG = process.env.PHONEFILE_TAG || 'after';
const ONLY = process.env.PHONEFILE_ONLY || '';   /* 'B' or 'C' to run one part */
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

console.log('A. node');
{
  const t = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const jsP = path.join(REPO, 'tools', 'phonefile.js');
  const js = fs.existsSync(jsP) ? fs.readFileSync(jsP, 'utf8').replace(/\n+$/, '') : '';
  ok(t.split('<script id="gc-patch-phonefile">').length === 2 && !!js && t.indexOf('<script id="gc-patch-phonefile">\n' + js + '\n</script><!-- /PHONEFILE -->') >= 0, 'the PHONEFILE block is on the page once, word for word tools/phonefile.js');
  ok(!!js && !/\b(alert|confirm|prompt)\s*\(/.test(js), 'no alert / confirm / prompt in the block');
  ok(!!js && !/claude-|sonnet|opus|haiku/i.test(js), 'no model names in the block');
  const py = path.join(REPO, 'tools', 'patch_PHONEFILE.py');
  if (fs.existsSync(py)) {
    const d = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'pf-')); fs.copyFileSync(path.join(REPO, 'index.html'), path.join(d, 'index.html'));
    let out = ''; try { out = execFileSync('python3', ['-B', py, path.join(d, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
    ok(/already patched/.test(out), 'patch re-run: "already patched"', out);
    fs.rmSync(d, { recursive: true, force: true });
  } else ok(false, 'tools/patch_PHONEFILE.py is there');
}

/* made-up receipts: a 12 MP phone photo (JPG), the same named .HEIC, a tilted one, a PDF */
const FX = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'pf-fx-'));
execFileSync('python3', ['-I', '-c', `
import sys, random
from PIL import Image, ImageDraw
d = sys.argv[1]
im = Image.new('RGB', (4032, 3024), (238, 234, 222)); g = ImageDraw.Draw(im)
random.seed(7)
noise = Image.effect_noise((4032, 3024), 40).convert('RGB'); im = Image.blend(im, noise, 0.25); g = ImageDraw.Draw(im)
for i, t in enumerate(['SAMPLE HARDWARE CO', '12/18/2026', '2x4 STUDS 48.00', 'SCREWS 12.50', 'TAX 4.85', 'TOTAL 65.35']): g.text((900, 500 + i * 320), t, fill=(25, 25, 25))
im.save(d + '/receipt.jpg', quality=92)
h = im.copy(); ImageDraw.Draw(h).text((900, 2500), 'SAMPLE LUMBER YARD 12.34', fill=(10, 10, 10)); h = h.rotate(1); h.save(d + '/IMG_0001.HEIC', format='JPEG', quality=92)
im.rotate(3).save(d + '/receipt2.jpg', quality=92)
for nm, txt, sz in (('lib_a.jpg', 'SAMPLE PAINT STORE 31.25', (1200, 1700)), ('lib_b.jpg', 'SAMPLE FUEL STOP 18.40', (1300, 1800))):
    x = Image.new('RGB', sz, (240, 236, 226)); ImageDraw.Draw(x).text((150, 300), txt, fill=(20, 20, 20)); x.save(d + '/' + nm, quality=90)
open(d + '/emailed_receipt.pdf', 'wb').write(b'%PDF-1.4\\n% SAMPLE SUPPLY HOUSE receipt 219.50\\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\\ntrailer<</Root 1 0 R>>\\n%%EOF\\n')
open(d + '/sample.pdf', 'wb').write(b'%PDF-1.4\\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\\ntrailer<</Root 1 0 R>>\\n%%EOF\\n')
`, FX]);
const BIG = fs.statSync(path.join(FX, 'receipt.jpg')).size;

const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, waitFor } = H;
const ADM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin');   /* the harness's made-up sign-ins, picked by ROLE */
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm');
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
function world(){
  H.resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
  cset('projects', [
    { id: 'PJ1', autoPO: 'C7001', name: 'Sample Office - CDI', client: 'Sample Corp', address: '11 Sample St, Memphis TN', pm: 'Demo PM', status: 'active', contract: 250000, contractSigned: true, type: 'Commercial', createdAt: ago(20), updatedAt: ago(1) },
    { id: 'PJ2', autoPO: 'R7002', name: 'Sample Deck Job', client: 'Lou Sample', address: '12 Sample St, Memphis TN', pm: 'Demo PM', status: 'active', contract: 20000, contractSigned: true, type: 'Residential Reno', createdAt: ago(10), updatedAt: ago(2) }]);
  ['subs', 'vendors', 'invs', 'timesheets', 'projectDocs', 'expenses', 'customers', 'dailyLogs', 'estimates', 'punch', 'schedule', 'leads', 'gc_office_tasks'].forEach(k => cset(k, []));
  cset('gc_automation_pause', { on: false });
}
/* the receipt reader's answer (the server's AI proxy), mocked */
let MODE = 'ok', DELAY = 2500;
const READ_OK = { vendor: 'SAMPLE HARDWARE CO', date: '2026-12-18', subtotal: 60.5, tax: 4.85, total: 65.35, lineItems: [{ name: '2x4 STUDS', price: 48, qty: 1 }, { name: 'SCREWS', price: 12.5, qty: 1 }], tenderLines: 'VISA ****1234' };
const SENT = [], NEXT = [];   /* what was sent to the reader; replies queued for step 7 */
H.onFn('claude-proxy', async ({ body }) => {
  SENT.push(body);
  await sleep(DELAY);
  if (MODE === 'nokey') return { status: 500, body: { error: { message: 'AI key not set on the server. Add it in the site environment variables.' } } };
  return { content: [{ type: 'text', text: JSON.stringify(NEXT.length ? NEXT.shift() : READ_OK) }] };
});
const NOLINK = `document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"]'); if (a) e.preventDefault(); }, true);`;
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const SEEN = () => { try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const PHONEUA = `(() => { try { Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ${JSON.stringify(UA)}, configurable: true }); Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5, configurable: true }); } catch (e) {} })()`;
/* C: the file store can be made to fail (a stuck upload) */
const FAILSTORE = `(() => { let real; try { Object.defineProperty(window, '_gcStoreFile', { configurable: true, get(){ let f = false; try { f = localStorage.getItem('t_failstore') === '1'; } catch (e) {} return f ? function(){ return Promise.reject(new Error('injected: the file store is down')); } : real; }, set(v){ real = v; } }); } catch (e) {} })()`;
const NOISE = /ResizeObserver|Failed to fetch|NetworkError|Load failed|AbortError|net::ERR|injected/i;
async function boot(who, email, extra){
  const A = await H.computer(who, { build: REPO, init: [NOLINK, NOWRONG, SEEN, PHONEUA].concat(extra || []), mobile: true, viewport: { width: 390, height: 844 } });
  await H.signIn(A, email, 30000);
  await waitFor(A, () => !!(window._setView && window._crm && (window._crm.projects || []).length >= 2 && (window._crm.users || []).length >= 2), null, 120000);
  await sleep(4000);
  return A;
}
const shot = async (A, n) => { try { await A.page().screenshot({ path: path.join(SHOTS, TAG + '_' + n) }); } catch (e) {} return TAG + '_' + n; };
async function tap(A, re, sel){
  const r = await A.ev(([src, sel]) => { const re = new RegExp(src); const vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const L = [...document.querySelectorAll(sel || 'button,[role=button],a')].filter(b => vis(b) && re.test((b.innerText || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()));
    L.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return ra.width * ra.height - rb.width * rb.height; });
    for (const b of L) { let r = b.getBoundingClientRect(); if (r.bottom <= 0 || r.top >= innerHeight - 80) { b.scrollIntoView({ block: 'center' }); r = b.getBoundingClientRect(); } if (r.bottom <= 0 || r.top >= innerHeight) continue;
      const x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 20); const t = document.elementFromPoint(x, y); if (t && (b.contains(t) || t.contains(b))) return { x, y, txt: (b.innerText || '').replace(/\s+/g, ' ').slice(0, 60) }; }
    return null; }, [re.source, sel || null]);
  if (!r) return null;
  await A.page().touchscreen.tap(r.x, r.y);
  await sleep(1200);
  return r;
}
/* tap, and tap again if nothing happened (a tap that lands while the sheet is drawn) */
async function tapUntil(A, re, sel, cond){ for (let i = 0; i < 3; i++) { await tap(A, re, sel); await sleep(300); if (await A.ev(cond)) return true; } return false; }
const gotIt = async A => { for (let i = 0; i < 16; i++) { const r = await tap(A, /^✓ Got it$/); if (!r) break; } };
/* 📷 Add Photo/File → the phone's file picker → this file */
async function addFile(A, f){
  const pg = A.page();
  await gotIt(A);
  const fc = pg.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null);
  const t = await tap(A, /Add Photo\/File/);
  const ch = await fc;
  if (ch) await ch.setFiles(path.join(FX, f));
  await sleep(1500);
  return !!(t && ch);
}
/* what is on the screen: a sheet, a dark layer, the job screen and the tabs (tappable) */
const look = A => A.ev(() => {
  const vis = e => { if (!e || !e.isConnected) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const lum = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return { l: 1, a: 0 }; const p = m[1].split(',').map(parseFloat); return { l: (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255, a: p.length > 3 ? p[3] : 1 }; };
  const dark = [...document.querySelectorAll('body *')].filter(e => { const cs = getComputedStyle(e); if (cs.position !== 'fixed' || !vis(e)) return false; const r = e.getBoundingClientRect(); if (r.width < innerWidth * 0.9 || r.height < innerHeight * 0.85) return false; const b = lum(cs.backgroundColor); return b.a >= 0.6 && b.l < 0.25 && ![...e.querySelectorAll('button,input,a')].some(vis); }).map(e => e.id || e.className || e.tagName);
  const mid = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  const tabs = [...document.querySelectorAll('#gc-fh-tabs button')].filter(vis);
  const tabHit = []; const tabOk = tabs.length > 0 && tabs.every(b => { const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const y = !!t && (b.contains(t) || t.contains(b)); if (!y) { let top = t; while (top && top.parentElement && top.parentElement !== document.body) top = top.parentElement; tabHit.push(t ? String(t.id || t.className || t.tagName).slice(0, 40) + ' in ' + (top ? (top.outerHTML || '').slice(0, 160) + ' z=' + getComputedStyle(top).zIndex : '') : 'none'); } return y; });
  const ov = document.getElementById('gc-pf-ov');
  const dash = document.getElementById('_gcJobDash');
  const st = ov && ov.querySelector('[data-pf-state]');
  return { sheet: ov ? ov.innerText.replace(/\s+/g, ' ').slice(0, 300) : '', state: st ? st.getAttribute('data-pf-state') : '', dark, gcuOpen: document.documentElement.classList.contains('gcu-open'),
    mid: mid ? String(mid.id || mid.className || mid.tagName) : 'none', midInApp: !!(mid && mid !== document.body && mid !== document.documentElement),
    dash: vis(dash), tabs: tabs.length, tabOk, tabHit: tabHit.slice(0, 2), custq: !!document.querySelector('.gc-custq'), spent: dash ? ((dash.innerText.match(/SPENT\s*\$[\d,.]+/i) || [''])[0]) : '' };
});
async function lag(A){ const t0 = Date.now(); await A.ev(() => 1); return Date.now() - t0; }
/* leave the app and come back (an iPhone: visibilitychange + pagehide / pageshow from the back-forward cache) */
async function awayAndBack(A, ms){
  await A.ev(() => { const def = (k, v) => Object.defineProperty(document, k, { configurable: true, get: () => v }); def('hidden', true); def('visibilityState', 'hidden'); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); });
  await sleep(ms || 1500);
  await A.ev(() => { const def = (k, v) => Object.defineProperty(document, k, { configurable: true, get: () => v }); def('hidden', false); def('visibilityState', 'visible'); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(2500);
}
const fine = s => !s.dark.length && !s.gcuOpen && s.midInApp && s.tabOk;
const expOf = (A, pid) => A.ev(p => (window._crm.expenses || []).filter(e => e && e.pid === p && !e.deleted).map(e => ({ amt: e.amt, vendor: e.vendor, date: e.date, tax: e.tax, receipt: e.receipt, ref: e.receiptRef || '', ai: !!e.aiRead, status: e.status })), pid);
const docsOf = (A, pid) => A.ev(p => (window._crm.projectDocs || window._gcProjectDocs || []).filter(d => d && (d.pid === p || d.projectId === p)).map(d => ({ name: d.name, cat: d.cat, ref: d.ref || '', size: d.size })), pid);
const errsOf = A => A.errs.filter(e => !NOISE.test(e));

try {
 if (ONLY !== 'C') {
  world();
  console.log('B. an Admin on an iPhone, the commercial job\'s phone screen');
  const A = await boot('admin-phone', ADM);
  await A.ev(() => window._gcJobDashboard('PJ1')); await sleep(2500); await gotIt(A);
  let s = await look(A);
  ok(s.dash && /SPENT\s*\$0/i.test(s.spent), 'the commercial job\'s phone screen is open (Spent $0)', s);

  /* 1. a receipt photo, read */
  MODE = 'ok'; DELAY = 2500;
  const picked = await addFile(A, 'receipt.jpg');
  s = await look(A); const sh0 = await shot(A, '1_after_pick.png');
  ok(picked && /What did you add\?/.test(s.sheet) && /Receipt/.test(s.sheet) && /Job photo/.test(s.sheet) && /File for the job/.test(s.sheet), '1. Add Photo/File → a receipt photo → "What did you add?" (🧾 Receipt · 📷 Job photo · 📄 File for the job) [' + sh0 + ']', s);
  await tapUntil(A, /^🧾 Receipt/, '#gc-pf-ov button', () => !!document.querySelector('#gc-pf-ov [data-pf-state]'));
  await sleep(300);
  s = await look(A);
  ok(s.state === 'reading' && /Reading the receipt/.test(s.sheet) && /Save without reading/.test(s.sheet), '1. 🧾 Receipt → "Reading the receipt…" (with "Save without reading")', s);
  ok((await lag(A)) < 1500, '1. the page answers while reading (no freeze)');
  await waitFor(A, () => !!document.querySelector('#gc-pf-ov [data-pf-state="form"]'), null, 20000);
  const form = await A.ev(() => { const v = id => (document.getElementById(id) || {}).value; return { vendor: v('gc-pf-vendor'), date: v('gc-pf-date'), total: v('gc-pf-total'), tax: v('gc-pf-tax'), img: !!document.querySelector('#gc-pf-ov img') }; });
  const sh1 = await shot(A, '1_receipt_read.png');
  ok(form.vendor === 'SAMPLE HARDWARE CO' && form.date === '2026-12-18' && form.total === '65.35' && form.tax === '4.85' && form.img, '1. the receipt is read: vendor, date, total, tax filled in, the receipt shown [' + sh1 + ']', form);
  const st1 = await A.ev(() => window._gcPhoneFile && window._gcPhoneFile.stats());
  const ai = A.fn.filter(f => f.name === 'claude-proxy').slice(-1)[0];
  const sent = ai ? JSON.stringify(ai.body).length : 0;
  ok(!!st1 && !!st1.last && Math.max(st1.last.outW, st1.last.outH) <= 1600 && st1.last.outBytes < BIG / 2 && sent > 1000 && sent < 1200000, '1. the 12 MP photo was made small (≤ 1600 px) before it was saved and read (' + BIG + ' → ' + (st1 && st1.last && st1.last.outBytes) + ' bytes; sent ' + sent + ')', st1);
  await tap(A, /^💾 Save expense/, '#gc-pf-ov button');
  await waitFor(A, () => (window._crm.expenses || []).some(e => e && e.pid === 'PJ1' && +e.amt === 65.35), null, 10000);
  await sleep(1500);
  let ex = await expOf(A, 'PJ1'), dc = await docsOf(A, 'PJ1');
  s = await look(A); const sh2 = await shot(A, '1_receipt_saved.png');
  ok(ex.length === 1 && ex[0].amt === 65.35 && ex[0].vendor === 'SAMPLE HARDWARE CO' && ex[0].date === '2026-12-18' && ex[0].receipt === true && !!ex[0].ref && ex[0].ai, '1. 💾 Save expense → a job expense (vendor, date, total, the receipt attached) [' + sh2 + ']', ex);
  ok(dc.some(d => d.cat === 'receipt' && !!d.ref && d.ref === (ex[0] || {}).ref), '1. the receipt file is on the job\'s Documents', dc);
  ok(!s.sheet && /SPENT\s*\$65/i.test(s.spent) && fine(s), '1. the sheet closes, Spent shows $65, the job screen and tabs are on screen and tappable', s);

  /* 2. a HEIC-named photo; the server has no AI key */
  MODE = 'nokey'; DELAY = 300;
  await addFile(A, 'IMG_0001.HEIC');
  await tapUntil(A, /^🧾 Receipt/, '#gc-pf-ov button', () => !!document.querySelector('#gc-pf-ov [data-pf-state]'));
  await waitFor(A, () => !!document.querySelector('#gc-pf-ov [data-pf-state="failed"]'), null, 20000);
  s = await look(A); const sh3 = await shot(A, '2_not_read.png');
  ok(s.state === 'failed' && /Couldn.t read this receipt/.test(s.sheet) && /not set up on the server/.test(s.sheet) && /saved on this job/.test(s.sheet) && /Save without reading/.test(s.sheet), '2. no AI key on the server: a plain message, the file is saved, "Save without reading" [' + sh3 + ']', s);
  await tapUntil(A, /^Save without reading/, '#gc-pf-ov button', () => !!document.getElementById('gc-pf-vendor'));
  s = await look(A);
  ok(s.state === 'manual' && (await A.ev(() => (document.getElementById('gc-pf-total') || {}).value)) === '', '2. "Save without reading" → the same form, empty, the receipt attached', s);
  await A.page().fill('#gc-pf-vendor', 'Sample Lumber Yard', { timeout: 3000 }).catch(() => {}); await A.page().fill('#gc-pf-total', '12.34', { timeout: 3000 }).catch(() => {});
  await tap(A, /^💾 Save expense/, '#gc-pf-ov button');
  await waitFor(A, () => (window._crm.expenses || []).some(e => e && +e.amt === 12.34), null, 10000);
  ex = await expOf(A, 'PJ1'); dc = await docsOf(A, 'PJ1');
  const m2 = ex.find(e => e.amt === 12.34);
  ok(!!m2 && m2.vendor === 'Sample Lumber Yard' && !!m2.ref && !m2.ai && dc.filter(d => d.cat === 'receipt').length === 2, '2. typed in and saved: the expense with the receipt attached; both receipts on the job\'s Documents', { ex, dc });
  await waitFor(A, () => /SPENT\s*\$7[78]/i.test((document.getElementById('_gcJobDash') || {}).innerText || ''), null, 12000); s = await look(A);
  ok(/SPENT\s*\$7[78]/i.test(s.spent) && !s.sheet, '2. Spent goes up to $78 (65.35 + 12.34)', { s, spent: await A.ev(() => window._gcJobSpent('PJ1')) });

  /* 3. a PDF → File for the job */
  await addFile(A, 'sample.pdf');
  s = await look(A); await shot(A, '3_pdf_pick.png');
  ok(/What did you add\?/.test(s.sheet) && !/Job photo/.test(s.sheet), '3. a PDF → "What did you add?" (no "Job photo" for a PDF)', s);
  await tapUntil(A, /^📄 File for the job/, '#gc-pf-ov button', () => !document.getElementById('gc-pf-ov'));
  await waitFor(A, () => (window._crm.projectDocs || window._gcProjectDocs || []).some(d => d && d.name === 'sample.pdf'), null, 15000);
  dc = await docsOf(A, 'PJ1');
  ok(dc.some(d => d.name === 'sample.pdf' && !!d.ref), '3. 📄 File for the job → the PDF is on the job\'s Documents', dc);
  await sleep(1500); await tap(A, /^×$/, '#gcsr-up button');   /* the job's own "✍ Signed copies?" card for a PDF: closed */

  /* 4. a photo → Job photo (GrayCo Photos), made small first */
  const n4 = (await A.ev(() => window._gcPhoneFile && window._gcPhoneFile.stats().shrinks)) || 0;
  await addFile(A, 'receipt2.jpg');
  await tapUntil(A, /^📷 Job photo/, '#gc-pf-ov button', () => !document.getElementById('gc-pf-ov'));
  await sleep(2500);
  if (await A.ev(() => !!document.querySelector('.gc-custq'))) await tap(A, /^Upload/, '.gc-custq button');
  await waitFor(A, () => (window._gcPhotos.records() || []).some(r => r && r.jobId === 'PJ1' && !r.deleted), null, 15000);
  const ph4 = await A.ev(() => (window._gcPhotos.records() || []).filter(r => r && r.jobId === 'PJ1' && !r.deleted).length);
  ok(ph4 >= 1 && ((await A.ev(() => window._gcPhoneFile && window._gcPhoneFile.stats().shrinks)) || 0) > n4, '4. 📷 Job photo → in GrayCo Photos, made small first', ph4);
  await A.ev(() => { if (window._gcPhotos && window._gcPhotos.state && window._gcPhotos.state.open) window._gcPhotos.close(); if (!document.getElementById('_gcJobDash')) window._gcJobDashboard('PJ1'); }); await sleep(1500);
  s = await look(A);
  ok(fine(s), '4. after it, nothing covers the screen; tabs tappable', s);

  /* 5. leave the app while reading, come back */
  MODE = 'ok'; DELAY = 6000;
  await gotIt(A);
  await addFile(A, 'receipt.jpg');
  await tapUntil(A, /^🧾 Receipt/, '#gc-pf-ov button', () => !!document.querySelector('#gc-pf-ov [data-pf-state]'));
  await sleep(500);
  await awayAndBack(A, 1500);
  s = await look(A);
  ok(s.state === 'reading' || s.state === 'form', '5. left the app while reading and came back: the receipt sheet is still there (' + s.state + ')', s);
  await waitFor(A, () => !!document.querySelector('#gc-pf-ov [data-pf-state="form"]'), null, 15000);
  s = await look(A);
  ok(s.state === 'form' && !s.dark.length, '5. … then the form (no dark layer)', s);
  const cx = await tapUntil(A, /^Cancel/, '#gc-pf-ov button', () => !document.getElementById('gc-pf-ov')); await sleep(500);
  if (!cx) { console.log('    (Cancel did not close: ' + JSON.stringify(await A.ev(() => ({ st: window._gcPhoneFile.stats(), btns: [...document.querySelectorAll('#gc-pf-ov button')].map(b => { const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + 10); let top = t; while (top && top.parentElement && top.parentElement !== document.body) top = top.parentElement; return b.textContent.slice(0, 20) + '@' + Math.round(r.top) + ':' + (t ? (t.id || t.className || t.tagName) + ' in ' + (top ? (top.outerHTML || '').slice(0, 160) + ' z=' + getComputedStyle(top).zIndex : '') : '-'); }) }))) + ')'); await A.ev(() => { const b = [...document.querySelectorAll('#gc-pf-ov button')].find(x => /^Cancel/.test(x.textContent)); if (b) b.click(); }); await sleep(500); }
  ok(cx && !(await A.ev(() => !!document.getElementById('gc-pf-ov'))), '5. tapping Cancel closes the receipt sheet (no note on top blocks it)', cx);
  /* what the owner saw: something dark left covering everything, GrayCo Photos' "hide the rest" without its screen */
  await A.ev(() => { const d = document.createElement('div'); d.id = 't-dark'; d.setAttribute('data-gc-pu-own', '1'); d.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#000'; document.body.appendChild(d); document.documentElement.classList.add('gcu-open'); });
  const shB = await shot(A, '5_black_before_return.png');
  await awayAndBack(A, 1500);
  s = await look(A); const sh5 = await shot(A, '5_back_in_app.png');
  ok(fine(s) && s.dash, '5. came back to the app: no black / dark layer, GrayCo Photos\' "hide everything" cleared, the job screen and tabs on screen and tappable [' + shB + ' → ' + sh5 + ']', s);

  /* 6. the header's 📷 Camera → 🖼 Library → a big photo */
  await A.ev(() => { const d = document.getElementById('t-dark'); if (d) d.remove(); document.documentElement.classList.remove('gcu-open'); if (!document.getElementById('_gcJobDash')) window._gcJobDashboard('PJ1'); }); await sleep(800);
  const n6 = (await A.ev(() => window._gcPhoneFile && window._gcPhoneFile.stats().shrinks)) || 0;
  await tap(A, /Camera$/, '#_gcJobDash button');
  await sleep(2500);
  const cam = await A.ev(() => ({ open: !!document.getElementById('gcuOv'), screen: window._gcPhotos && window._gcPhotos.state && window._gcPhotos.state.screen, lib: !!document.getElementById('gcu-libf') }));
  ok(cam.open && cam.screen === 'camera' && cam.lib, '6. 📷 Camera opens GrayCo Photos\' camera for the job', cam);
  if (cam.lib) { await A.page().setInputFiles('#gcu-libf', path.join(FX, 'IMG_0001.HEIC')); await sleep(3500); if (await A.ev(() => !!document.querySelector('.gc-custq'))) await tap(A, /^Upload/, '.gc-custq button'); await sleep(2500); }
  ok(((await A.ev(() => window._gcPhoneFile && window._gcPhoneFile.stats().shrinks)) || 0) > n6, '6. 🖼 Library → the big photo was made small before it was kept');
  await awayAndBack(A, 1500);
  s = await look(A); const sh6 = await shot(A, '6_camera_back.png');
  const camBack = await A.ev(() => { const r = document.getElementById('gcuOv'); const d = r && [...r.querySelectorAll('button')].filter(b => b.getClientRects().length && /Done/.test(b.textContent)); return { open: !!r, done: !!(d && d.length) }; });
  ok(!s.dark.length && camBack.open && camBack.done, '6. came back with the camera open: its controls are there (not a black screen) [' + sh6 + ']', { s, camBack });
  await A.ev(() => { if (window._gcPhotos && window._gcPhotos.state && window._gcPhotos.state.open) window._gcPhotos.close(); });
  /* 7. 🧾 Receipt on the job screen (owner: "should take photos and files for the receipts that get put on that specific job") */
  MODE = 'ok'; DELAY = 800;
  await A.ev(() => { if (window._gcPhotos && window._gcPhotos.state && window._gcPhotos.state.open) window._gcPhotos.close(); const o = document.getElementById('gc-pf-ov'); if (o) o.remove(); window._gcJobDashboard('PJ2'); }); await sleep(2500);
  const pj1Before = (await expOf(A, 'PJ1')).length;
  const RBTN = '#_gcJobDash [data-fm="receipt"],#_gcJobDash [data-pmf-a="receipt"],#_gcJobDash [data-fs-j="receipt"]';
  /* the job screen's 🧾 Snap a receipt tile (or the PM layout's 🧾 Receipt button) */
  const VIA = [];
  const openMenu = async () => { await gotIt(A); await A.ev(() => { const u = document.getElementById('gcsr-up'); if (u) u.remove(); });
    if (await tapUntil(A, /receipt/i, RBTN, () => !!document.querySelector('#gc-pf-ov[data-gc-rcmenu]'))) { VIA.push('button'); return true; }
    VIA.push('none'); console.log('    (no receipt menu: ' + JSON.stringify(await A.ev(() => [...document.querySelectorAll('#_gcJobDash *')].filter(e => /Snap a receipt/.test(e.textContent || '') && e.children.length < 4).slice(0, 3).map(e => { const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + 10); return e.outerHTML.slice(0, 220) + ' hit=' + (t ? t.tagName + '.' + t.className : '-'); }))) + ')'); return false; };
  const pickFrom = async (re, files) => { const fc = A.page().waitForEvent('filechooser', { timeout: 8000 }).catch(() => null); await tap(A, re, '#gc-pf-ov button'); const ch = await fc; if (ch && files) await ch.setFiles(files.map(f => path.join(FX, f))); return ch; };
  const saveForm = async () => { await waitFor(A, () => !!document.querySelector('#gc-pf-ov [data-pf-state="form"]'), null, 20000).catch(() => 0); const f = await A.ev(() => { const g = id => document.getElementById(id); const tot = g('gc-pf-total'); return { sub: ((document.querySelector('#gc-pf-ov .pf-sub') || {}).textContent || ''), vendor: (g('gc-pf-vendor') || {}).value, total: tot ? tot.value : null, totalCheck: !!tot && tot.classList.contains('pf-check') }; }); await A.ev(() => { const o = document.getElementById('gc-pf-ov'); window.__t_rc = o ? o.getAttribute('data-rc') : ''; }); await tapUntil(A, /^💾 Save expense/, '#gc-pf-ov button', () => { const o = document.getElementById('gc-pf-ov'); return !o || !o.querySelector('[data-pf-state="form"]') || o.getAttribute('data-rc') !== window.__t_rc; }); await sleep(1200); return f; };
  let opened = await openMenu();
  const menu = await A.ev(() => { const o = document.querySelector('#gc-pf-ov[data-gc-rcmenu]'); return o ? { pid: o.getAttribute('data-gc-rcmenu'), txt: o.innerText.replace(/\s+/g, ' ') } : null; });
  const shM = await shot(A, '7_receipt_menu.png');
  ok(opened && !!menu && menu.pid === 'PJ2' && /Take photo/.test(menu.txt) && /Choose photo/.test(menu.txt) && /Choose file/.test(menu.txt), '7. 🧾 Snap a receipt on the job screen offers 📷 Take photo · 🖼 Choose photo · 📄 Choose file [' + shM + ']', menu);
  const camCh = await pickFrom(/^📷 Take photo/, null);
  const camIn = await A.ev(() => { const i = document.querySelector('input[data-gc-rc="cam"]'); const o = i ? { cap: i.getAttribute('capture'), acc: i.accept } : null; if (i) i.remove(); return o; });
  ok(!!camCh && !!camIn && camIn.cap === 'environment' && /image/.test(camIn.acc), '7. 📷 Take photo opens the camera', camIn);
  /* 📄 Choose file: an e-mailed PDF receipt */
  NEXT.length = 0; NEXT.push({ vendor: 'SAMPLE SUPPLY HOUSE', date: '2026-12-17', subtotal: 200, tax: 19.5, total: 219.5, confidence: { vendor: 'high', date: 'high', total: 'low', tax: 'high' } });
  const n7 = SENT.length;
  opened = await openMenu();
  const pdfCh = await pickFrom(/^📄 Choose file/, ['emailed_receipt.pdf']);
  const fPdf = await saveForm();
  const sentPdf = SENT.slice(n7).some(b => JSON.stringify(b).includes('"application/pdf"'));
  ok(opened && !!pdfCh && sentPdf && fPdf.total === '219.50' && fPdf.totalCheck, '7. 📄 Choose file with an e-mailed PDF → read as a PDF, the form filled in, the unsure total in yellow', { pdfCh: !!pdfCh, sentPdf, fPdf });
  /* 🖼 Choose photo: two at once */
  NEXT.length = 0; NEXT.push({ vendor: 'SAMPLE PAINT STORE', date: '2026-12-16', tax: 2.25, total: 31.25 }, { vendor: 'SAMPLE FUEL STOP', date: '2026-12-15', tax: 0, total: 18.4 });
  opened = await openMenu();
  const libCh = await pickFrom(/^🖼 Choose photo/, ['lib_a.jpg', 'lib_b.jpg']);
  const fA = await saveForm();
  const fB = await saveForm();
  ok(opened && !!libCh && /1 more after this/.test(fA.sub) && fA.vendor === 'SAMPLE PAINT STORE' && fB.vendor === 'SAMPLE FUEL STOP', '7. 🖼 Choose photo with two photos at once → read one after the other', { fA, fB });
  await waitFor(A, () => (window._crm.expenses || []).filter(e => e && e.pid === 'PJ2' && !e.deleted).length >= 3 ? 1 : 0, null, 15000).catch(() => 0);
  const e7 = await expOf(A, 'PJ2'), d7 = await docsOf(A, 'PJ2'), pj1After = (await expOf(A, 'PJ1')).length;
  const want = [219.5, 31.25, 18.4];
  ok(want.every(a => e7.some(x => x.amt === a && x.receipt === true && !!x.ref)) && pj1After === pj1Before, '7. each receipt is an expense on THAT job (Sample Deck Job) with its file attached; nothing went to the other job', { e7, pj1Before, pj1After });
  ok(d7.filter(d => d.cat === 'receipt' && !!d.ref).length >= 3 && d7.some(d => d.name === 'emailed_receipt.pdf'), '7. the PDF and both photos are in that job\'s files', d7);
  const sh7 = await shot(A, '7_after_receipts.png');
  ok(!(await A.ev(() => !!document.getElementById('gc-pf-ov'))) && fine(await look(A)), '7. afterwards nothing covers the screen [' + sh7 + ']');
  ok(errsOf(A).length === 0 && !A.dialogs.length, 'B: no page errors, no pop-ups', [errsOf(A).slice(0, 4), A.dialogs]);
  await A.close();
 }
} catch (e) { ok(false, 'B stopped: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }
try {
 if (ONLY !== 'B') {
  /* ── C. a stuck big upload waiting from before ── */
  console.log('C. a stuck big upload at the start of the app');
  world();
  const B = await boot('admin-phone-stuck', ADM, [FAILSTORE]);
  await B.ev(() => localStorage.setItem('t_failstore', '1'));
  const put = await B.ev(async () => {
    const c = document.createElement('canvas'); c.width = 4000; c.height = 3000; const x = c.getContext('2d');
    const im = x.createImageData(4000, 3000); for (let i = 0; i < im.data.length; i += 4) { const v = ((i * 2654435761) >>> 24); im.data[i] = v; im.data[i + 1] = (v * 7) & 255; im.data[i + 2] = (v * 13) & 255; im.data[i + 3] = 255; } x.putImageData(im, 0, 0);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.95));
    const f = new File([b], 'IMG_4032.jpg', { type: 'image/jpeg', lastModified: Date.now() });
    const keep = window._gcPhoneFile; try { window._gcPhoneFile = undefined; } catch (e) {}   /* as it was queued before the fix: full size */
    try { await window._gcPhotos.capture('PJ1', [f], 'During', { customer: false }); } finally { try { window._gcPhoneFile = keep; } catch (e) {} }
    return b.size;
  });
  await sleep(1500);
  await B.page().reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  const t0 = Date.now();
  await H.signIn(B, ADM, 30000);
  const up = await waitFor(B, () => !!(window._crm && (window._crm.projects || []).length >= 2 && document.getElementById('gc-fh-tabs')), null, 90000);
  let worst = 0; for (let i = 0; i < 12; i++) { worst = Math.max(worst, await lag(B)); await sleep(1500); }
  ok(!!up && worst < 2500, 'C. with a stuck ' + Math.round(put / 1048576 * 10) / 10 + ' MB upload waiting, the app starts (' + Math.round((Date.now() - t0) / 1000) + ' s) and answers (slowest ' + worst + ' ms)', { up, worst });
  const stuck = await waitFor(B, () => window._gcPhotos && typeof window._gcPhotos.stuck === 'function' ? window._gcPhotos.stuck().then(l => l.length ? l : null) : null, null, 45000);
  const chip = await waitFor(B, () => { const b = document.getElementById('gc-pf-stuck'); return b && b.getClientRects().length ? b.textContent : null; }, null, 15000);
  const shC = await shot(B, 'C_stuck_chip.png');
  ok(Array.isArray(stuck) && stuck.length === 1 && stuck[0].tries >= 2 && /Couldn.t save/.test(chip || '') && /retry or discard/.test(chip || ''), 'C. after 2 failed tries it stops retrying: "📎 Couldn\'t save — tap to retry or discard" [' + shC + ']', { stuck, chip });
  ok(Array.isArray(stuck) && !!stuck[0] && stuck[0].size > 0 && stuck[0].size < 1500000, 'C. the big picture waiting from before was made small (' + put + ' → ' + (stuck && stuck[0] && stuck[0].size) + ' bytes)', stuck);
  const tries0 = await B.ev(() => window._gcPhotos.status().then(s => (s.queueItems[0] || {}).tries || 0)); await sleep(12000);
  const tries1 = await B.ev(() => window._gcPhotos.status().then(s => (s.queueItems[0] || {}).tries || 0));
  ok(Array.isArray(stuck) && tries1 === tries0, 'C. no more retries once it is stuck (' + tries0 + ' → ' + tries1 + ')');
  await tap(B, /Couldn.t save/, '#gc-pf-stuck');
  await tap(B, /^Discard$/, '#gc-pf-ov button'); await sleep(1500);
  const q = await B.ev(() => window._gcPhotos.status().then(s => s.queue));
  const chip2 = await B.ev(() => !!document.getElementById('gc-pf-stuck'));
  ok(q === 0 && !chip2, 'C. Discard → the copy on this phone is gone, the 📎 note too', { q, chip2 });
  ok(errsOf(B).length === 0 && !B.dialogs.length, 'C: no page errors, no pop-ups', [errsOf(B).slice(0, 4), B.dialogs]);
  await B.close();
 }
} catch (e) { ok(false, 'the walk stopped: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }
try { fs.rmSync(FX, { recursive: true, force: true }); } catch (e) {}

console.log('\nPHONEFILE ' + pass + ' pass, ' + fail + ' fail · screenshots: ' + SHOTS);
process.exit(fail ? 1 : 0);
