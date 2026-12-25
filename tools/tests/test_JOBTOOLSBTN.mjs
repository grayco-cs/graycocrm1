// test_JOBTOOLSBTN.mjs [index.html] [shotDir] — patch JOBTOOLSBTN: on the desk job page every panel in #gc-job-widgets except
// ⚙ Automations / 🔗 Portals / the 🧰 Job tools row / warnings becomes a button in the Job tools row (badge when something is
// missing), opening the same panel in a side drawer (bottom sheet on a phone); the next REQUIRED step stays as one compact line.
// Round 2: no ⋯ More (every button in the row, wrapped; Papers / Media flattened at <= 3 items); Project Info / Financial Summary stay.
// Runs the REAL JOBTOP, JOBPAGE2 and JOBTOOLSBTN scripts on a made-up job page. Made-up data only.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || path.join(here, '..', '..', 'index.html');
const shots = process.argv[3] || '';
const html = fs.readFileSync(file, 'utf8');
const byId = id => (html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)<\\/script>')) || [])[1];
const jobtop = byId('gc-patch-jobtop'), jp2 = byId('gc-patch-jobpage2'), jtb = byId('gc-patch-jobtoolsbtn');
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info) : '')); } };
ok(jobtop && jp2 && jtb, 'found the JOBTOP, JOBPAGE2 and JOBTOOLSBTN scripts');
ok(html.indexOf('id="gc-patch-jobtoolsbtn"') === html.lastIndexOf('id="gc-patch-jobtoolsbtn"'), 'the script is in the page once');

const page0 = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;font-family:Inter,Arial,sans-serif;background:#f1f5f9}main{padding:16px;max-width:1200px}
.hd{background:#fff;border-radius:12px;padding:16px}h1{margin:0;font-size:24px}.tabs{display:flex;gap:8px;margin:12px 0}.tabs span{background:#fff;border-radius:8px;padding:6px 10px}</style></head>
<body><div id="root"><main><div id="jobroot"><button>← All Projects</button><div class="hd"><h1>Testwood Clinic Remodel</h1><div style="color:#64748b">PO 1234 · 100 Sample St</div></div>
<div class="tabs"><span>Overview</span><span>Schedule</span><span>Money</span></div><div style="background:#fff;border-radius:12px;padding:16px;display:grid;grid-template-columns:1fr 1fr;gap:10px"><div><b>Project Info</b><div>Name · Client · Phone · Email · Type · Address · PM · Dates</div></div><div><b>Financial Summary</b><div>Contract · Costs · Profit</div></div></div></div></main></div></body></html>`;

const safetyHtml = n => `<h3>🦺 Safety docs <span class="gcsf-chip">⚠ ${n} safety docs</span><span class="chip miss">⛔ blocks clock-in</span></h3><div class="m">COMMERCIAL · Job PM: <b>Pat Sample</b></div>
<table><tr><th>When</th><th>Documents</th><th>Status</th></tr>${['Job hazard assessment (JHA)', 'Site emergency card', 'Chemical / SDS list for the job', 'Daily safety check (daily log)'].map(t => `<tr><td><b>${t}</b><div class="m">Before work</div></td><td><button type="button">📋 Fill in</button></td><td><span class="chip miss">Missing</span></td></tr>`).join('')}</table>`;

const browser = await chromium.launch();
async function run(name, viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.setContent(page0);
  await page.evaluate(() => { window._crm = { projects: [{ id: 'p1', name: 'Testwood Clinic Remodel' }] }; window._gcOpenProject = { id: 'p1', name: 'Testwood Clinic Remodel' }; });
  await page.addScriptTag({ content: jobtop });
  await page.addScriptTag({ content: jp2 });
  await page.addScriptTag({ content: jtb });
  await page.evaluate((sh) => {
    const back = document.querySelector('main button'); const box = window._gcJobBox(back);
    const add = (tag, id, cls, h) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; e.innerHTML = h; box.appendChild(e); return e; };
    // the source bar JOBPAGE2 groups (hidden), with the buttons the screenshot shows
    add('div', '', 'gc-a8-bar light', ['🏁 Final walkthrough', '📑 Submittals', '👤 Customer', '📄 Statement', '📸 Photos', '🗞 Flyer', '🔔 Reminders', '📏 Measure roof'].map(t => `<button type="button">${t}</button>`).join('')).setAttribute('data-pid', 'p1');
    add('div', '', 'gcja-bar', '<span><b>⚙ Automations</b> · 3 on for this job</span><button type="button">Edit</button>');
    window._gcJp2Slot(box, 'cust').insertAdjacentHTML('beforeend', '<div class="gca11-bar">Portal on · <button type="button">Open portal</button></div>');
    window._gcJp2Slot(box, 'sub').insertAdjacentHTML('beforeend', '<div>2 subs invited</div>');
    add('div', 'gc-js', 'gc-js', '<h4>🧭 Steps &amp; papers · Commercial</h4>'
      + '<div class="st req" data-step="c1" data-pks="contract"><input type="checkbox" data-js-done aria-label="Done"><div><div class="w">Contract signed <span class="reqt">Required</span></div><div class="x">Signed contract or proposal</div><button type="button" class="gcef-b">Open</button><button type="button" class="gcef-b pri" data-send>Send…</button></div></div>'
      + '<div class="st sug" data-step="s1"><input type="checkbox" data-js-done><div><div class="w">Kickoff <span class="sugt">Suggested</span></div><div class="x">Welcome letter</div></div></div>'
      + '<details class="jp2-opt"><summary>Optional tools ▾ (8)</summary>…</details><details><summary>📎 Other papers (3)</summary>…</details>');
    window.__clicks = []; document.addEventListener('change', e => { if (e.target.matches('[data-js-done]')) window.__clicks.push('done'); }, true);
    document.querySelector('[data-send]').addEventListener('click', () => window.__clicks.push('send'));
    add('div', 'gcsf-job', 'gcsf', sh).setAttribute('aria-label', 'Safety docs');
    add('div', 'gc-payterms-job', '', '<b>💵 Payment schedule</b><div>Deposit · Progress · Final</div>');
    add('div', 'gc-ec', 'gc-ec', '<b>Environmental compliance</b><div>Air test: overdue</div>').setAttribute('aria-label', 'Environmental compliance');
    add('div', 'gc-bidgc', 'gc-bidgc', '<h4>🏗 Bidding to (2 GCs)</h4><div>…</div>');
    add('div', 'gc-zz', '', '<h4>Warranty notes (old)</h4><div>…</div>');
    add('div', 'gc-info', '', '<b>Project Info</b><div>Name: Testwood Clinic Remodel · PM: Pat Sample</div><b>Financial Summary</b><div>Contract —</div>');
    window._gcJp2.paint(); window._gcJtb.paint();
  }, safetyHtml(4));
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const vis = sel => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; };
    const bar = document.getElementById('gc-jp2-tools');
    const btns = [...bar.querySelectorAll(':scope > [data-jtb-k]')].map(b => b.textContent);
    const moreBtns = [...bar.querySelectorAll('.gcjp2-panel [data-jtb-k]')].map(b => b.textContent);
    const now = document.getElementById('gcjtb-now');
    return { btns, moreBtns, items: window._gcJtb.items(),
      hidden: ['#gc-js', '#gcsf-job', '#gc-payterms-job', '#gc-ec', '#gc-bidgc', '#gc-zz', '#gc-jp2-measure'].filter(s => !vis(s)),
      shown: ['.gcja-bar', '#gc-jp2-portals', '#gc-jp2-tools', '#gc-info'].filter(vis),
      top: [...bar.children].filter(b => b.tagName === 'BUTTON').map(b => b.textContent),
      now: now && now.innerText, nowBtns: now ? [...now.querySelectorAll('button')].map(b => b.textContent) : [],
      nowAfterBar: !!now && now.getBoundingClientRect().top >= bar.getBoundingClientRect().bottom - 1,
      sw: document.documentElement.scrollWidth, vw: innerWidth };
  });
  ok(r.hidden.length === 7, name + ': Steps & papers, Safety docs, Payment schedule, Environmental, Bidding, other panel, Measure are hidden on the page', r.hidden);
  ok(r.shown.length === 4, name + ': Automations, Portals, the Job tools row and the Project Info / Financial Summary table stay in view', r.shown);
  const all = r.btns.concat(r.moreBtns);
  ok(all.length === 7, name + ': one button per hidden panel', all);
  ok(r.btns[0] === '🧭 Steps & papers1' && r.btns[1] === '🦺 Safety docs4', name + ': Steps & papers then Safety docs first, with badges', r.btns);
  ok(r.btns.length === 7 && r.moreBtns.length === 0, name + ': every panel button is in the row, none in an overflow', [r.btns, r.moreBtns]);
  ok(all.some(t => /^📏 Measure \/ Plans/.test(t)) && all.some(t => /^💵 Payment schedule/.test(t)) && all.some(t => /^🧩 Warranty notes/.test(t)), name + ': names for known + unknown panels', all);
  ok(r.top.indexOf('🏁 Final walkthrough') === 0 && !r.top.some(t => /▾/.test(t)) && ['📄 Statement', '📸 Photos', '🗞 Flyer', '🔔 Reminders'].every(t => r.top.includes(t)), name + ': no ⋯ More / Papers ▾ / Media ▾ — their tools are direct buttons', r.top);
  ok(/📌 Next: Contract signed — Signed contract or proposal/.test(r.now || '') && r.nowBtns.join('|') === 'Open|Send…|✓ Done|Open', name + ': the next required step is one compact line with its buttons', [r.now, r.nowBtns]);
  ok(/⛔ Safety docs: 4 missing — blocks clock-in/.test(r.now || '') && /Environmental: something is overdue/.test(r.now || ''), name + ': critical warnings as one line', r.now);
  ok(r.nowAfterBar, name + ': the line is under the Job tools row');
  ok(r.sw <= r.vw, name + ': no sideways scroll', [r.sw, r.vw]);
  if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, name + '-page.png'), fullPage: true }); }

  // open Safety docs → the drawer
  await page.click('#gc-jp2-tools > [data-jtb-k="#gcsf-job"]');
  await page.waitForTimeout(150);
  const o = await page.evaluate(() => { const e = document.getElementById('gcsf-job'), b = e.getBoundingClientRect(), cs = getComputedStyle(e), hd = document.getElementById('gcjtb-head');
    return { pos: cs.position, disp: cs.display, w: b.width, l: b.left, r: b.right, t: b.top, vw: innerWidth, vh: innerHeight, head: hd && hd.innerText, bd: !!document.getElementById('gcjtb-bd'), stillIn: e.parentNode.id, rows: e.querySelectorAll('tr').length }; });
  ok(o.pos === 'fixed' && o.disp !== 'none' && o.r <= o.vw + 1 && o.l >= -1 && o.t > 0 && o.t < o.vh / 2, name + ': Safety docs opens as a drawer inside the screen', o);
  ok(/Safety docs/.test(o.head || '') && /Close/.test(o.head || '') && o.bd, name + ': drawer has a title and ✕ Close', o.head);
  ok(o.stillIn === 'gc-job-widgets' && o.rows === 5, name + ': the panel is the same element, same content (not moved / copied)', o);
  // its own painter redraws it while open → still open
  await page.evaluate(s => { document.getElementById('gcsf-job').innerHTML = s; }, safetyHtml(3));
  await page.waitForTimeout(800);
  const o2 = await page.evaluate(() => ({ pos: getComputedStyle(document.getElementById('gcsf-job')).position, badge: document.querySelector('#gc-jp2-tools [data-jtb-k="#gcsf-job"]').textContent }));
  ok(o2.pos === 'fixed' && o2.badge === '🦺 Safety docs3', name + ': stays open when redrawn; badge follows', o2);
  if (shots) await page.screenshot({ path: path.join(shots, name + '-drawer.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  const c = await page.evaluate(() => ({ disp: getComputedStyle(document.getElementById('gcsf-job')).display, head: !!document.getElementById('gcjtb-head'), lock: document.documentElement.classList.contains('gcjtb-lock') }));
  ok(c.disp === 'none' && !c.head && !c.lock, name + ': Esc closes and the panel goes back to its button', c);
  // ⋯ More group → Measure (a <details>) opens expanded; ✕ Close restores
  await page.click('#gc-jp2-tools [data-jtb-k="#gc-jp2-measure"]');
  const m = await page.evaluate(() => { const e = document.getElementById('gc-jp2-measure'); return { pos: getComputedStyle(e).position, open: e.open, btns: e.querySelectorAll('.gcjp2-mbtns button').length }; });
  ok(m.pos === 'fixed' && m.open && m.btns >= 1, name + ': 📏 Measure / Plans opens expanded with its buttons', m);
  await page.click('#gcjtb-head [data-jtb-x]');
  const m2 = await page.evaluate(() => { const e = document.getElementById('gc-jp2-measure'); return { disp: getComputedStyle(e).display, open: e.open }; });
  ok(m2.disp === 'none', name + ': ✕ Close', m2);
  // 12/25: the real page scrolls inside <main>, and the site's own rule [style*="overflow"]{contain:paint} pins a fixed panel to it: after a little
  // scrolling (the Job tools row is far down a job) the drawer opened above the screen, only its title showed
  ok(/\[style\*="overflow"\] \{ contain: paint; \}/.test(html), name + ': the site rule this copies is still in the page');
  const sc = await page.evaluate(() => { const st = document.createElement('style'); st.textContent = '[style*="overflow"] { contain: paint; }'; document.head.appendChild(st);
    const mn = document.querySelector('main'); mn.setAttribute('style', 'height:100vh;overflow:auto;box-sizing:border-box'); const f = document.createElement('div'); f.style.height = '3000px'; mn.appendChild(f); mn.scrollTop = 600;
    document.querySelector('#gc-jp2-tools [data-jtb-k="#gcsf-job"]').click(); const b = document.getElementById('gcsf-job').getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + 40);
    const r = { t: Math.round(b.top), l: Math.round(b.left), right: Math.round(b.right), h: Math.round(b.height), vw: innerWidth, vh: innerHeight, scrolled: mn.scrollTop, hit: !!(hit && hit.closest('#gcsf-job')) }; document.querySelector('#gcjtb-head [data-jtb-x]').click(); r.after = mn.scrollTop; mn.scrollTop = 0; mn.removeAttribute('style'); f.remove(); st.remove(); return r; });
  ok(sc.scrolled === 600 && sc.t > 0 && sc.t < sc.vh / 2 && sc.right <= sc.vw + 1 && sc.hit && sc.after === 600, name + ': with the job scrolled down the panel still opens on the screen, and the page stays where it was', sc);
  // the next-step line's buttons are the step's own
  await page.click('#gcjtb-now [data-jtb-done]');
  await page.click('#gcjtb-now [data-jtb-t="Send…"]');
  const k = await page.evaluate(() => ({ clicks: window.__clicks, open: getComputedStyle(document.getElementById('gc-js')).position }));
  ok(k.clicks.join(',') === 'done,send' && k.open === 'fixed', name + ': ✓ Done ticks the real step; Send… runs the real button with Steps & papers open', k);
  await page.keyboard.press('Escape');
  // JOBPAGE2 rebuilds its row (a new tool appears) → the buttons come back by themselves
  await page.evaluate(() => { const src = document.querySelector('.gc-a8-bar'); src.insertAdjacentHTML('beforeend', ['🗒 Notes', '🧾 Lien waiver', '💳 Invoice', '✍ Contract'].map(t => '<button type="button">' + t + '</button>').join('')); window._gcJp2.paint(); });
  await page.waitForTimeout(100);
  const rb = await page.evaluate(() => { const bar = document.getElementById('gc-jp2-tools'); return { n: bar.querySelectorAll(':scope > [data-jtb-k]').length, g: [...bar.querySelectorAll(':scope > [data-jp2-g]')].map(b => b.textContent), notes: [...bar.children].some(b => b.textContent === '🗒 Notes') }; });
  ok(rb.n === 7, name + ': buttons survive a rebuild of the row', rb);
  ok(rb.g.join('|') === '📄 Papers ▾' && rb.notes, name + ': 📄 Papers ▾ stays a dropdown only with 4+ papers; still no ⋯ More', rb);
  ok(!errs.length, name + ': no page errors', errs);
  if (shots) await page.screenshot({ path: path.join(shots, name + '-final.png'), fullPage: true });
  await ctx.close();
}
await run('desktop', { width: 1440, height: 900 });
await run('phone', { width: 390, height: 844 });
await browser.close();
console.log(`JOBTOOLSBTN: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
