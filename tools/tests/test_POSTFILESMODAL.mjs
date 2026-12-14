// test_POSTFILESMODAL.mjs [worktree] — patch POSTFILESMODAL: 📄 Post job files is a real centered pop-up (owner 12/14: it showed at the
// bottom of the Payroll / tax settings page). A mock page (long made-up payroll-like content + the data-entry badge) runs the REAL
// PORTALDOCS2 block from index.html (open / sheet) and postfilesmodal.js — nothing reaches any server.
// Checks: fixed, centered, inside the viewport, above the badge, sticky header + ✕ visible after scrolling a long file list, still fixed
// when its class stylesheet is gone (the failure mode), ✕ / Esc / backdrop close, "asks first" when a file waits for an answer,
// phone = full-screen sheet. Screenshots: $SHOTS (default scratchpad/shots) postfiles_desktop.png / postfiles_phone.png.
// Usage: NODE_PATH=/opt/node22/lib/node_modules node tools/tests/test_POSTFILESMODAL.mjs [worktree]
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/shots'; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const T = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
const blk = (T.split('<script id="gc-patch-portaldocs2">')[1] || '').split('</script>')[0];
const JS = fs.readFileSync(path.join(WT, 'postfilesmodal.js'), 'utf8');
ok(blk.includes("patch POSTFILESMODAL: never the bottom") && T.includes('<script src="postfilesmodal.js" defer></script>'), 'index.html: sheet() pins itself, postfilesmodal.js is loaded');
ok(!/alert\(|confirm\(|prompt\(|setTimeout|setInterval|fetch\(|#0F1D2F|navy/i.test(JS), 'postfilesmodal.js: no alert / confirm / prompt, no timers, no cloud calls, no navy');
const rows = Array.from({ length: 60 }, (_, i) => '<tr><td>Mon period ' + (i + 1) + '</td><td>Draft</td><td><button>Open</button></td></tr>').join('');
const HTML = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font:14px sans-serif;background:#f4f1ea">' +
  '<h1 style="padding:16px">Payroll — State tax settings (mock)</h1><table style="width:100%">' + rows + '</table>' +
  '<div id="gcp-banner" style="position:fixed;right:8px;bottom:8px;z-index:100050;background:#f59e0b;padding:3px 9px;border-radius:999px">Data entry mode</div></body></html>';
const STUB = () => { window._crm = { projects: [{ id: 'p1', name: 'Demo Job (made up)', autoPO: 'PO-0001' }], subs: [], vendors: [], projectDocs: [] };
  window._gcMeUser = () => ({ name: 'Office Demo', role: 'Admin', active: true }); window.idbGet = () => Promise.resolve([]); window.fetch = () => Promise.resolve(new Response('{}')); };
const browser = await chromium.launch();
async function pageAt(w, h, scale){
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale || 1 });
  const pg = await ctx.newPage(); const errs = [], dialogs = [];
  pg.on('pageerror', e => errs.push(String(e))); pg.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
  await pg.setContent(HTML); await pg.evaluate(STUB); await pg.addScriptTag({ content: blk }); await pg.addScriptTag({ content: JS });
  await pg.evaluate(() => window.scrollTo(0, document.body.scrollHeight));   /* the owner was scrolled down the payroll page */
  return { ctx, pg, errs, dialogs };
}
const openSheet = pg => pg.evaluate(() => { window._gcPostDoc.open({ pid: 'p1' });
  const cards = document.querySelector('#gcpd-sheet [data-gcpd-cards]');
  for (let i = 0; i < 14; i++) { const c = document.createElement('div'); c.className = 'gcpd-card ok'; c.setAttribute('data-gcpd-card', ''); c.innerHTML = '<b>file-' + (i + 1) + '.pdf</b><div class="gcpd-mut" data-st>✅ Filed on the job</div>'; cards.appendChild(c); } });
const geo = pg => pg.evaluate(() => { const o = document.getElementById('gcpd-sheet'); if (!o) return null; const inn = o.querySelector('.gcpd-in'), hd = o.querySelector('.gcpd-hd'), x = o.querySelector('[data-x]');
  const r = inn.getBoundingClientRect(), hr = hd.getBoundingClientRect(), xr = x.getBoundingClientRect(), b = document.getElementById('gcp-banner');
  const at = document.elementFromPoint(xr.left + xr.width / 2, xr.top + xr.height / 2);
  return { pos: getComputedStyle(o).position, z: +getComputedStyle(o).zIndex, bz: +getComputedStyle(b).zIndex, vw: innerWidth, vh: innerHeight, card: { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height },
    hdTop: hr.top, hdBg: getComputedStyle(hd).backgroundColor, xIn: xr.left >= r.left && xr.right <= r.right + 0.5 && xr.top >= r.top - 0.5, xHit: !!(at && at.closest('[data-x]')), bg: getComputedStyle(o).backgroundColor, scrollH: inn.scrollHeight, clientH: inn.clientHeight }; });

console.log('1. desktop 1900 × 1000 (Windows-wide)');
let { ctx, pg, errs, dialogs } = await pageAt(1900, 1000);
await openSheet(pg);
let g = await geo(pg);
ok(g && g.pos === 'fixed' && g.z > g.bz, 'position fixed, above the data-entry badge', g);
ok(g && Math.abs((g.card.l + g.card.r) / 2 - g.vw / 2) < 2 && Math.abs((g.card.t + g.card.b) / 2 - g.vh / 2) < 2, 'the card is centered', g && g.card);
ok(g && g.card.t >= 0 && g.card.b <= g.vh && g.card.h <= g.vh * 0.9 + 1 && g.scrollH > g.clientH, 'inside the viewport, ≤ 90% high, scrolls inside', g);
ok(g && /rgba\(6, 12, 20/.test(g.bg) && g.hdBg === 'rgb(255, 255, 255)' && g.xIn && g.xHit, 'dim backdrop; white header; ✕ inside the card and clickable', g);
await pg.evaluate(() => { document.querySelector('#gcpd-sheet .gcpd-in').scrollTop = 99999; });
g = await geo(pg);
ok(g && Math.abs(g.hdTop - g.card.t) < 2 && g.xHit, 'after scrolling the file list the title + ✕ stay at the top', g);
await pg.evaluate(() => { document.querySelector('#gcpd-sheet .gcpd-in').scrollTop = 0; });
await pg.screenshot({ path: path.join(SHOTS, 'postfiles_desktop.png') }); console.log('  📸 ' + path.join(SHOTS, 'postfiles_desktop.png'));
await pg.click('#gcpd-sheet [data-x]');
ok(!(await pg.$('#gcpd-sheet')) && !(await pg.evaluate(() => document.documentElement.classList.contains('gcpfm-lock'))), '✕ closes it (page scroll unlocked)');
await openSheet(pg); await pg.keyboard.press('Escape');
ok(!(await pg.$('#gcpd-sheet')), 'Esc closes it');
await openSheet(pg); await pg.mouse.click(20, 500);
ok(!(await pg.$('#gcpd-sheet')), 'a click on the dark backdrop closes it');
await openSheet(pg);
await pg.evaluate(() => { const c = document.createElement('div'); c.className = 'gcpd-card q'; c.innerHTML = '<b>waiver.pdf</b><div data-gcpd-q="job">Which job?</div>'; document.querySelector('#gcpd-sheet [data-gcpd-cards]').appendChild(c); });
await pg.keyboard.press('Escape'); await pg.mouse.click(20, 500);
const ask = await pg.evaluate(() => ({ open: !!document.getElementById('gcpd-sheet'), ask: (document.querySelector('#gcpd-sheet [data-gcpfm-ask]') || {}).textContent || '' }));
ok(ask.open && /waiting for your answer/.test(ask.ask), 'a file waiting for an answer: Esc / backdrop ask first, nothing lost', ask);
await pg.click('#gcpd-sheet [data-gcpfm-keep]');
ok(!!(await pg.$('#gcpd-sheet .gcpd-card.q')) && !(await pg.$('#gcpd-sheet [data-gcpfm-ask]')), 'Keep working keeps the panel and its files');
await pg.click('#gcpd-sheet [data-x]'); await pg.click('#gcpd-sheet [data-gcpfm-go]');
ok(!(await pg.$('#gcpd-sheet')), '✕ → Close anyway closes it');
await openSheet(pg); await pg.evaluate(() => document.getElementById('gcpd-css').remove(), null); await pg.evaluate(() => document.getElementById('gcpfm-css').remove());
g = await geo(pg);
ok(g && g.pos === 'fixed' && g.z > g.bz, 'with its stylesheets gone it is STILL a fixed pop-up, not the bottom of the page', g);
ok(!errs.length && !dialogs.length, 'no page errors, no browser dialogs', { errs, dialogs });
await ctx.close();

console.log('2. phone 390 × 844');
({ ctx, pg, errs } = await pageAt(390, 844, 2));
await openSheet(pg); g = await geo(pg);
ok(g && g.pos === 'fixed' && g.card.l === 0 && g.card.t === 0 && Math.round(g.card.w) === 390 && Math.round(g.card.h) === 844 && g.xHit, 'phone: a full-screen sheet with ✕ reachable', g);
const hs = await pg.evaluate(() => document.querySelector('#gcpd-sheet .gcpd-in').scrollWidth <= 390);
ok(hs, 'phone: no sideways scroll inside the sheet');
await pg.screenshot({ path: path.join(SHOTS, 'postfiles_phone.png') }); console.log('  📸 ' + path.join(SHOTS, 'postfiles_phone.png'));
await pg.click('#gcpd-sheet [data-x]');
ok(!(await pg.$('#gcpd-sheet')) && !errs.length, 'phone: ✕ closes it, no errors', errs);
await ctx.close(); await browser.close();
console.log((fail ? 'FAILED' : 'ALL PASSED') + ' — ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
