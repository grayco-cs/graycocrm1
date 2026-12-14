// test_SCHEDTOOLS.mjs [index.html] — patch SCHEDTOOLS on a mock Schedule page (made-up data, no network).
// The mock copies how the real patches draw the Schedule page: DASHPLUS2's 👷 Crew capacity card first in <main>, SCHEDPLUS's
// 🌧 / 🚗 bar right after the "Schedule" h1, SUBSCHED's 📅 Sub schedules button in the h1's block, TIMEOFF's 🏖 Who's out card
// after the title block, and the React 👁 View As + list. The SCHEDTOOLS script is taken from the patched index.html.
// Checks: the schedule (title, item count, View As, list) is on top; the old panels are hidden; one 🧰 Schedule tools row sits
// BELOW the list; every button does what the old one did; Who's out / Drive times open as a drawer (✕ / Esc close it);
// no navy; no alert/confirm/prompt; phone width has no sideways scroll. Screenshots desktop 1440 + phone 390 (DSF 2).
import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const IDX = process.argv[2] || new URL('../../index.html', import.meta.url).pathname;
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/shots/';
fs.mkdirSync(SHOTS, { recursive: true });
const src = fs.readFileSync(IDX, 'utf8');
const m = /<script id="gc-patch-schedtools">\n([\s\S]*?)<\/script>/.exec(src);
let pass = 0, fail = 0; const ok = (c, msg, info) => { if (c) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ FAIL ' + msg + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 400) : '')); } };
ok(!!m, 'the SCHEDTOOLS script is inlined in index.html');
const MOCK = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;font:13px Inter,Arial,sans-serif;background:#f8fafc}main{padding:16px;max-width:1200px;box-sizing:border-box}
.dp2-card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:8px 12px;margin-bottom:10px}.dp2-card button{background:#0f2440;color:#fff}
#gc-sp-bar button,.gc-sp-b{margin:4px}#gc-to-schedbar{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:8px;flex:1 1 100%}
#gc-to-schedbar .grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}#gc-to-schedbar .c{border:1px solid #eee;min-height:40px;padding:3px}
.item{background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:10px;margin:6px 0}#ov{position:fixed;inset:20%;background:#fff;border:2px solid #7c3aed;z-index:99999;padding:20px}</style></head>
<body><div id="root"><main>
<div class="dp2-mount" data-v="schedule"><div class="dp2-card" data-dp2="schedule"><div class="dp2-hd"><b>👷 Crew capacity</b><span class="dp2-mut">this week: 4 people / crews / subs booked · 11 open slots · <b>⚠️ 1 conflict</b></span><button data-a="cap">Open capacity calendar</button></div></div></div>
<div id="screen">
 <div id="hdr" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
  <div id="tb"><h1 style="font-size:18px;margin:0">Schedule</h1><p id="cnt" style="font-size:12px;margin:0;color:#64748b">5 items in December 2026</p></div>
  <div id="viewas" style="display:flex;align-items:center;gap:6px"><span>👁 View As:</span><select><option>Myself (Demo Owner)</option><option>Sample PM</option></select></div>
 </div>
 <div id="toolbar" style="display:flex;gap:6px;flex-wrap:wrap"><button>👤 My Schedule</button><button>🏢 Active Company</button><button>+ Add</button></div>
 <div id="list">${[1,2,3,4,5].map(i => `<div class="item"><b>Dec ${13 + i}</b> · Demo job ${i} — Sample task ${i} · 8:00</div>`).join('')}</div>
</div></main></div>
<script>
window.__flags = {}; localStorage.setItem('grayco_view', 'schedule');
var D = document, h1 = D.querySelector('h1');
/* SCHEDPLUS: bar after the h1; drive card after the bar */
var bar = D.createElement('div'); bar.id = 'gc-sp-bar'; bar.innerHTML = '<button type="button" class="gc-sp-b" data-sp-wxopen>🌧 Weather day</button><button type="button" class="gc-sp-b" data-sp-drvopen>🚗 Drive times</button>';
var DRV = false;
bar.addEventListener('click', function(e){ var b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-sp-wxopen')) __flags.wx = 1; if (b.hasAttribute('data-sp-drvopen')) { DRV = !DRV; paintDrive(); } });
function paintDrive(){ var c = D.getElementById('gc-sp-drive'); if (!DRV) { if (c) c.remove(); return; } if (!c) { c = D.createElement('div'); c.id = 'gc-sp-drive'; c.innerHTML = '<b>🚗 Drive times</b> <button>◀</button> <input type="date"> <button>▶</button><div>Demo Owner: Demo job 1 8:00 → ≈ 14 min drive · Leave by 8:46 → Demo job 2 10:00</div>'; } if (c.previousElementSibling !== bar) bar.parentNode.insertBefore(c, bar.nextSibling); }
h1.parentNode.insertBefore(bar, h1.nextSibling);
/* SUBSCHED: button appended to the h1's block */
var ss = D.createElement('button'); ss.type = 'button'; ss.setAttribute('data-gcss-open', ''); ss.textContent = '📅 Sub schedules (2 to confirm)'; ss.onclick = function(){ __flags.subs = 1; }; h1.parentNode.appendChild(ss);
/* TIMEOFF: Who's out card after the title block */
var to = D.createElement('div'); to.id = 'gc-to-schedbar'; to.innerHTML = '<div class="top"><b>🏖 Who’s out — next 2 weeks</b><button type="button" class="pri" data-to-a="mine">🙋 My schedule & time off</button><button type="button" data-to-a="team">🏖 Requests (1 waiting)</button></div><div class="grid"><div class="c"><h5>Today</h5><span class="blk">Sample PM off</span></div><div class="c"><h5>Tue</h5></div></div>';
D.getElementById('tb').parentNode.insertBefore(to, D.getElementById('tb').nextSibling);
D.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-to-a]'); if (!b) return; __flags['to_' + b.getAttribute('data-to-a')] = 1; });
/* DASHPLUS2: delegated capacity click */
D.addEventListener('click', function(e){ var t = e.target.closest && e.target.closest('.dp2-mount [data-a]'); if (t && t.getAttribute('data-a') === 'cap') { __flags.cap = 1; var o = D.createElement('div'); o.id = 'ov'; o.textContent = '👷 Crew capacity calendar (mock)'; D.body.appendChild(o); setTimeout(function(){ o.remove(); }, 300); } });
/* SCHEDPLUS / TIMEOFF re-insert their pieces now and then (like the real 1–2 s paints) */
setInterval(function(){ if (bar.previousElementSibling !== h1) h1.parentNode.insertBefore(bar, h1.nextSibling); paintDrive(); var tb = D.getElementById('tb'); if (to.previousSibling !== tb) tb.parentNode.insertBefore(to, tb.nextSibling); }, 400);
</script></body></html>`;
const b = await chromium.launch();
const dialogs = [];
async function run(width, height, tag){
  const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); page.on('dialog', d => { dialogs.push(d.type()); d.dismiss(); });
  await page.route('**/*', r => r.request().url().startsWith('http://mock.local/') ? r.fulfill({ contentType: 'text/html', body: MOCK }) : r.abort());
  await page.goto('http://mock.local/');
  await page.addScriptTag({ content: m[1] });
  await page.waitForFunction(() => !!document.getElementById('gc-st-row'), null, { timeout: 5000 });
  await page.waitForTimeout(1200);
  const st = await page.evaluate(new Function(`const v = el => !!(el && el.getClientRects().length && getComputedStyle(el).display !== 'none');
    const row = document.getElementById('gc-st-row'), list = document.getElementById('list'), scr = document.getElementById('screen');
    function N(c){ const x = /rgba?\\((\\d+), (\\d+), (\\d+)(?:, ([\\d.]+))?\\)/.exec(c || ''); if (!x || x[4] === '0') return false; const r = +x[1], g = +x[2], b = +x[3]; return b > r + 30 && b > g && (r + g + b) / 3 < 90; }
    return { below: !!(list.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING), last: scr.lastElementChild === row, rowTop: row.getBoundingClientRect().top, listBottom: list.getBoundingClientRect().bottom,
      viewAsTop: document.getElementById('viewas').getBoundingClientRect().top, listTop: list.getBoundingClientRect().top, viewAs: v(document.getElementById('viewas')), h1: v(document.querySelector('h1')), cnt: v(document.getElementById('cnt')),
      hidden: ['.dp2-mount', '#gc-sp-bar', '[data-gcss-open]', '#gc-to-schedbar'].filter(q => v(document.querySelector(q))),
      labels: [...row.querySelectorAll('button')].map(x => x.textContent.trim()), title: row.querySelector('b').textContent,
      capTip: (row.querySelector('[data-st-k="cap"]') || {}).title || '', wide: document.documentElement.scrollWidth - innerWidth,
      navy: [row, ...row.querySelectorAll('*')].filter(e => N(getComputedStyle(e).backgroundColor) || N(getComputedStyle(e).color) || N(getComputedStyle(e).borderTopColor)).map(e => e.outerHTML.slice(0, 80)) };`));
  console.log(`[${tag} ${width}px]`);
  ok(st.title === '🧰 Schedule tools', 'one 🧰 Schedule tools row');
  ok(st.below && st.last && st.rowTop >= st.listBottom, 'the row sits BELOW the schedule list', st);
  ok(st.h1 && st.cnt && st.viewAs && st.viewAsTop < st.listTop, 'title, item count and 👁 View As stay on top with the schedule', st);
  ok(st.hidden.length === 0, 'Crew capacity card, Weather/Drive bar, Sub schedules button, Who’s out card no longer show above the schedule', st.hidden);
  const want = ['👷 Crew capacity', '🌧 Weather day', '🚗 Drive times', '📅 Sub schedules', '🏖 Who’s out', '🙋 My schedule & time off', '🏖 Requests'];
  ok(want.every((w, i) => (st.labels[i] || '').startsWith(w)) && st.labels.length === 7, 'buttons: ' + st.labels.join(' | '), st.labels);
  ok(/conflict/.test(st.capTip) && /11 open slots/.test(st.labels[0]), 'Crew capacity shows its weekly summary + ⚠ count', [st.labels[0], st.capTip]);
  ok(st.wide <= 0, 'no sideways scroll', st.wide);
  ok(st.navy.length === 0, 'no navy in the tools row', st.navy);
  await page.locator('#gc-st-row').scrollIntoViewIfNeeded();
  await page.screenshot({ path: SHOTS + `schedtools_${tag}.png`, fullPage: true });
  /* every button does the old thing */
  for (const [k, f] of [['cap', 'cap'], ['wx', 'wx'], ['subs', 'subs'], ['mine', 'to_mine'], ['team', 'to_team']]) {
    await page.click(`#gc-st-row [data-st-k="${k}"]`);
    ok(await page.evaluate(f => !!window.__flags[f], f), `${k} button opens what the old one opened`);
  }
  /* Who's out: drawer, Esc closes */
  await page.click('#gc-st-row [data-st-k="out"]'); await page.waitForTimeout(300);
  const w1 = await page.evaluate(() => { const t = document.getElementById('gc-to-schedbar'), r = t.getBoundingClientRect(); return { pos: getComputedStyle(t).position, vis: r.width > 0 && r.height > 0, head: (document.querySelector('#gc-st-head .t') || {}).textContent, exp: document.querySelector('[data-st-k="out"]').getAttribute('aria-expanded'), inRow: !!(document.getElementById('list').compareDocumentPosition(t) & 4) }; });
  ok(w1.pos === 'fixed' && w1.vis && /Who’s out/.test(w1.head || '') && w1.exp === 'true', '🏖 Who’s out opens its card as a drawer', w1);
  if (tag === 'phone') await page.screenshot({ path: SHOTS + `schedtools_phone_whosout.png` });
  await page.waitForTimeout(900);
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('gc-to-schedbar')).position === 'fixed'), 'the drawer stays open while TIMEOFF repaints');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => !document.getElementById('gc-st-head') && getComputedStyle(document.getElementById('gc-to-schedbar')).display === 'none'), 'Esc closes it');
  /* Drive times: drawer, ✕ closes (SCHEDPLUS toggles its card off) */
  await page.click('#gc-st-row [data-st-k="drive"]'); await page.waitForTimeout(900);
  const d1 = await page.evaluate(() => { const c = document.getElementById('gc-sp-drive'); return c ? { pos: getComputedStyle(c).position, h: c.getBoundingClientRect().height, head: document.querySelector('#gc-st-head .t').textContent } : null; });
  ok(d1 && d1.pos === 'fixed' && d1.h > 0 && /Drive/.test(d1.head), '🚗 Drive times opens its card as a drawer', d1);
  if (tag === 'desktop') await page.screenshot({ path: SHOTS + `schedtools_desktop_drive.png` });
  await page.click('#gc-st-head [data-st-close]'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => !document.getElementById('gc-sp-drive') && !document.getElementById('gc-st-head')), '✕ Close closes Drive times');
  await ctx.close();
}
try {
  if (m) { await run(1440, 900, 'desktop'); await run(390, 844, 'phone'); }
  ok(dialogs.length === 0, 'no alert / confirm / prompt', dialogs);
} finally { await b.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
