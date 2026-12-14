// test_MAILBYARC.mjs [index.html] [shotDir] — patch MAILBYARC: the job header's "✉️ Email" button sits in the top button row right
// after 📦 Archive job (no Archive → end of the row), same white style as its neighbors, name only in the tooltip; it never moves
// again once placed (no tug of war); the CompanyCam links are gone from job pages while the CompanyCam sync code stays.
// Runs the REAL patch AP3 script and the REAL job-header link script (patch U2 / JOBTOP) on a made-up job page. Made-up data only.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || path.join(here, '..', '..', 'index.html');
const shots = process.argv[3] || '';
const html = fs.readFileSync(file, 'utf8');
const scripts = [...html.matchAll(/<script(?: id="[^"]*")?>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ap3 = scripts.find(s => s.includes('__GC_PATCH_MAILBYARC__') && s.includes('function deskJob'));
const cclink = scripts.find(s => s.includes('window._gcCCLinkPaint = showOnJob'));
const topcss = (html.match(/var TOPCSS = ([\s\S]*?);\nW\._gcBpTopRowPaint/) || [])[1];
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info) : '')); } };
ok(ap3 && cclink && topcss, 'found the AP3 script, the job link script and TOPCSS');
// the source side
ok(/W\._gcCoiReq\.jobTop\(row, pid\);[^\n]*\n\s*if \(W\._gcJobMailPlace\) W\._gcJobMailPlace\(row\);/.test(html), 'topRow() places ✉️ Email after 🛡 COI is handled');
ok(!/CompanyCam ↗<\/a>'\):''\);/.test(html), 'desk job header: no CompanyCam ↗ link');
ok(!html.includes("\\uD83D\\uDCF7 CompanyCam</button>"), 'field job detail: no 📷 CompanyCam button');
ok(!/linked \(project ' \+ esc\(it\.ccId\) \+ '\) · <a href="https:\/\/app\.companycam\.com/.test(html), 'GrayCo Photos job info: no CompanyCam link');
ok(html.includes('window._gcBackfillCCUrls') && (html.match(/api\.companycam\.com\/v2\/projects/g) || []).length >= 8 && html.includes('_gcCCSaveJobLink'), 'the CompanyCam photo import / sync code is still there');

const page0 = (wide) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;font-family:Inter,Arial,sans-serif;background:#f1f5f9}main{padding:16px}
.hd{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;background:#fff;border-radius:12px;padding:16px}
h1{margin:0;font-size:24px}.row button{background:#fff;border:1px solid #d5dbe5;color:#0b1a2e}</style></head><body><div id="root"><main>
<button>← All Projects</button>
<div class="hd"><div class="left"><h1>Testwood Clinic Remodel</h1><div style="color:#64748b;font-size:13px">PO 1234 · 100 Sample St</div></div>
<div class="col" style="text-align:right"><div class="row"><button style="background:#16a34a;color:#fff">📄 Generate Proposal</button><button>✏️ Edit Project</button></div></div></div>
</main></div></body></html>`;

const browser = await chromium.launch();
async function run(name, viewport, withArchive) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.setContent(page0());
  await page.evaluate(({ topcss, withArchive }) => {
    window._crm = { openProject: 'p1', projects: [{ id: 'p1', name: 'Testwood Clinic Remodel', client: 'Avery Sample', clientEmail: 'nobody@example.test', ccamUrl: 'https://app.companycam.com/projects/999' }] };
    window._gcOpenProject = { id: 'p1' };
    window.gcGreetName = { who: () => 'Avery Sample', hi: () => 'Avery' };
    const st = document.createElement('style'); st.id = 'gc-bp-topcss'; st.textContent = eval(topcss); document.head.appendChild(st);
    // the same steps as the real topRow(): mark the row, ⬆ Upload plan set / 📦 Archive job after ✏️ Edit Project, 🛡 COI at the end, then the mail placer
    window.__topRow = function(){
      const ed = [...document.querySelectorAll('main button')].find(b => /Edit Project/.test(b.textContent)); const row = ed.parentElement, col = row.parentElement, hd = col.parentElement;
      row.classList.add('gc-toprow'); col.classList.add('gc-toprow-col'); hd.classList.add('gc-jobhead');
      let up = document.getElementById('gc-bp-up'); if (!up) { up = document.createElement('label'); up.id = 'gc-bp-up'; up.className = 'gc-bp-topbtn'; up.textContent = '⬆ Upload plan set'; }
      let ar = document.getElementById('gc-bp-arcbtn'); if (withArchive && !ar) { ar = document.createElement('button'); ar.id = 'gc-bp-arcbtn'; ar.className = 'gc-bp-topbtn'; ar.textContent = '📦 Archive job'; }
      if (ed.nextSibling !== up) row.insertBefore(up, ed.nextSibling);
      if (ar && up.nextSibling !== ar) row.insertBefore(ar, up.nextSibling);
      let coi = document.getElementById('gc-coi-jobbtn'); if (!coi) { coi = document.createElement('button'); coi.id = 'gc-coi-jobbtn'; coi.className = 'gc-bp-topbtn'; coi.textContent = '🛡 Request a COI'; }
      if (coi.parentNode !== row) row.appendChild(coi);
      if (window._gcJobMailPlace) window._gcJobMailPlace(row);
    };
    const bid = document.createElement('button'); bid.id = 'jbi-btn'; bid.textContent = '📢 Bid items'; document.querySelector('.row').insertBefore(bid, document.querySelector('.row').children[1]);
  }, { topcss, withArchive });
  await page.addScriptTag({ content: ap3 });
  await page.addScriptTag({ content: cclink });
  // the mail button first appears under the title (deskJob), then the top row is painted — both orders, several passes
  await page.evaluate(() => { window._gcAp3DeskJob(); window.__topRow(); window._gcAp3DeskJob(); window._gcCCLinkPaint(); });
  const r = await page.evaluate(() => {
    const row = document.querySelector('.gc-toprow'); let moves = 0;
    new MutationObserver(l => l.forEach(m => moves += m.addedNodes.length + m.removedNodes.length)).observe(document.querySelector('main'), { childList: true, subtree: true });
    for (let i = 0; i < 8; i++) { window._gcAp3DeskJob(); window.__topRow(); window._gcAp3Scan(); window._gcCCLinkPaint(); }
    const b = document.querySelectorAll('._gcJobMailBtn');
    return new Promise(res => setTimeout(() => {
      const m = b[0], cs = m && getComputedStyle(m), ar = document.getElementById('gc-bp-arcbtn');
      res({ n: b.length, inRow: !!m && m.parentNode === row, prev: m && m.previousElementSibling && m.previousElementSibling.textContent, last: !!m && row.lastElementChild === m,
        text: m && m.textContent, title: m && m.title, aria: m && m.getAttribute('aria-label'), bg: cs && cs.backgroundColor, h: m && m.getBoundingClientRect().height,
        arH: ar && ar.getBoundingClientRect().height, arTop: ar && ar.getBoundingClientRect().top, mTop: m && m.getBoundingClientRect().top, moves,
        order: [...row.children].map(x => x.textContent.trim()),
        ccLinks: [...document.querySelectorAll('main a')].filter(a => /companycam/i.test(a.href + a.textContent)).length,
        photos: !!document.getElementById('_gcGPOpenBtn'), sw: document.documentElement.scrollWidth, vw: innerWidth });
    }, 300));
  });
  ok(r.n === 1, name + ': exactly one ✉️ Email button', r.n);
  ok(r.inRow, name + ': it is in the top button row', r.order);
  if (withArchive) { ok(r.prev === '📦 Archive job', name + ': right after 📦 Archive job', r.order); ok(Math.abs(r.mTop - r.arTop) < 2, name + ': same line as 📦 Archive job', [r.mTop, r.arTop]); ok(Math.abs(r.h - r.arH) < 1, name + ': same height as 📦 Archive job', [r.h, r.arH]); }
  else ok(r.last, name + ': no Archive → end of the row', r.order);
  ok(r.text === '✉️ Email' && r.title === 'E-mail Avery Sample' && r.aria === 'E-mail Avery Sample', name + ': label "✉️ Email", name in tooltip / aria-label', [r.text, r.title, r.aria]);
  ok(r.bg === 'rgb(255, 255, 255)', name + ': white like its neighbors, not bright blue', r.bg);
  ok(r.moves === 0, name + ': stable — nothing moved over 8 more passes', r.moves);
  ok(r.ccLinks === 0 && r.photos, name + ': no CompanyCam link on the job; 📸 Open in GrayCo Photos stays', [r.ccLinks, r.photos]);
  ok(r.sw <= r.vw, name + ': no sideways scroll', [r.sw, r.vw]);
  ok(!errs.length, name + ': no page errors', errs);
  if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); }
  await ctx.close();
}
await run('desktop', { width: 1440, height: 500 }, true);
await run('phone', { width: 390, height: 700 }, true);
await run('desktop-noarchive', { width: 1440, height: 500 }, false);
await browser.close();
console.log(`MAILBYARC: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
