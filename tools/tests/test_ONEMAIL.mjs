// patch ONEMAIL: one ✉️ per Projects row (contact only), 📸 + ★ beside the 💬 under the PO, no 🛡 chip on rows.
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const cut = (a, b, from = 0) => { const i = html.indexOf(a, from); if (i < 0) throw new Error('no ' + a); const j = html.indexOf(b, i); if (j < 0) throw new Error('no ' + b); return html.slice(i, j); };
const ap3Start = html.indexOf('(function(){', html.indexOf('patch AP3 — a ✉️ compose button'));
const ap3 = html.slice(ap3Start, html.indexOf('\n})();', ap3Start) + 6);
const rowIcons = cut('window._gcRowIcons = window._gcRowIcons ||', 'function deskTick(){');
const wp = 'var WP_TITLE = ' + (/WP_TITLE = ('[^']*')/.exec(html) || [0, "''"])[1] + ';\n' + cut('function wpMk(pid){', 'W._gcWonPost = {');   /* the ★'s title lives on the line above wpMk */
const shot = process.env.SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/onemail';
const page0 = `<!doctype html><meta name=viewport content="width=device-width"><body style="font-family:Arial"><div id="root"><main>
<table data-gcx-projects="1" style="border-collapse:collapse;width:100%"><thead><tr><th>PO#</th><th>PROJECT</th><th>CLIENT</th><th>CONTRACT</th><th>PM</th></tr></thead><tbody>
<tr data-pid="p1"><td style="text-align:center"><span>A101</span><button class="__gcListMsgBtn" data-pid="p1">💬</button></td><td><b>Commercial bid inquiry — Acme — 1 Main St</b><span class="gcbb-badge">🛡 Inspection</span></td><td><div>Jane Doe</div><div>555-0100</div></td><td>—</td><td>PM</td></tr>
<tr data-pid="p2"><td style="text-align:center"><span>A102</span><button class="__gcListMsgBtn" data-pid="p2">💬</button></td><td><b>Job Two</b></td><td><div>Bob Roe</div><div>555-0101</div></td><td>—</td><td>PM</td></tr>
</tbody></table></main></div></body>`;
const fails = []; const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? 'ok  ' : 'FAIL') + ' ' + m); };
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 500 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => fails.push('pageerror ' + e.message));
  await page.route('http://onemail.test/**', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: page0 })); await page.goto('http://onemail.test/');
  await page.evaluate(() => {
    localStorage.setItem('grayco_view', 'projects');
    window._crm = { projects: [{ id: 'p1', name: 'Commercial bid inquiry — Acme — 1 Main St', client: 'Jane Doe', clientEmail: 'jane@example.com', autoPO: 'A101', status: 'Approved' }, { id: 'p2', name: 'Job Two', client: 'Bob Roe', autoPO: 'A102' }],
      leads: [{ title: 'Commercial bid inquiry — Acme — 1 Main St', email: 'jane@example.com' }], customers: [], subs: [], vendors: [] };
    window.__GC_AUTH__ = { email: () => 'me@grayco-cs.com' }; window.__calls = []; window._gcCompose = o => { window.__calls.push(o); return {}; };
    window.W = window; window.D = document; window.arr = v => Array.isArray(v) ? v : []; window.s = v => v == null ? '' : String(v); window.low = v => window.s(v).trim().toLowerCase(); window.crm = () => window._crm; window.wpStar = () => true; window.INDIGO = '#4A3FA0';
  });
  await page.addScriptTag({ content: ap3 });
  await page.addScriptTag({ content: cut('function projectsTable(){', 'function deskRows(){') + rowIcons + '\nwindow.__deskRows = deskRows;' });
  await page.addScriptTag({ content: wp + '\nwindow.__wpPaint = wpPaint;' });
  await page.evaluate(() => { window._gcAp3Scan(); window.__deskRows(); window.__wpPaint(); window.__deskRows(); window.__wpPaint(); });
  const r = await page.evaluate(() => {
    const t = id => document.querySelector('tr[data-pid="' + id + '"]');
    const g = t('p1').cells[0].querySelector('.gc-rowicons');
    const kids = g ? [...g.children].map(x => x.className || x.getAttribute('data-gc-wonpost-star') && 'star') : [];
    const rect = x => { const b = x.getBoundingClientRect(); return (b.top + b.bottom) / 2; };   /* same line = same vertical middle (the 💬 button is taller) */
    const m = g && g.querySelector('.__gcListMsgBtn'), c = g && g.querySelector('.gcu-rowcam'), st = g && g.querySelector('[data-gc-wonpost-star]');
    return { titleIco: t('p1').cells[1].querySelectorAll('._gcMailIco').length, contactIco: t('p1').cells[2].querySelectorAll('._gcMailIco').length,
      row2Ico: t('p2').querySelectorAll('._gcMailIco').length, kids, camInTitle: t('p1').cells[1].querySelectorAll('.gcu-rowcam').length,
      camPid: c && c.getAttribute('data-gcu-open'), sameLine: !!(m && c && st) && Math.abs(rect(m) - rect(c)) < 4 && Math.abs(rect(c) - rect(st)) < 6,
      badge: getComputedStyle(t('p1').querySelector('.gcbb-badge')).display, starInTitle: t('p1').cells[1].querySelectorAll('[data-gc-wonpost-star]').length,
      row2cam: !!t('p2').querySelector('.gc-rowicons .gcu-rowcam') };
  });
  console.log(JSON.stringify(r));
  ok(r.titleIco === 0, 'no ✉️ after the project title');
  ok(r.contactIco === 1, 'one ✉️ after the client contact name');
  ok(r.row2Ico === 0, 'a row with no contact e-mail shows no ✉️');
  await page.click('tr[data-pid="p1"] td:nth-child(3) ._gcMailIco');
  const call = await page.evaluate(() => window.__calls[0]);
  ok(call && call.to === 'jane@example.com' && call.pid === 'p1', 'the ✉️ opens the CRM compose to the contact, on that job');
  ok(r.kids.join(',') === '__gcListMsgBtn,gcu-rowcam,star', '💬 📸 ★ grouped under the PO in that order (' + r.kids.join(',') + ')');
  ok(r.camInTitle === 0 && r.starInTitle === 0, 'no 📸 / ★ left under the title');
  ok(r.camPid === 'p1' && r.row2cam, '📸 keeps data-gcu-open (its click opens the job in Photos)');
  ok(r.sameLine, '💬 📸 ★ side by side');
  ok(r.badge === 'none', 'no 🛡 Inspection chip on the row');
  await page.screenshot({ path: path.join(shot, 'desktop_1440.png') });
  await page.setViewportSize({ width: 390, height: 600 }); await page.screenshot({ path: path.join(shot, 'phone_390.png') });
} finally { await browser.close(); }
console.log(fails.length ? 'FAILED ' + fails.length + ': ' + fails.join(' | ') : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
