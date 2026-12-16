// test_SCHEDFILT.mjs <build-dir> — patch SCHEDFILT: the OLD dark-navy "Filter:" panel on the Schedule screen (👁 Everyone + a
// chip per person, "👥 People: everyone", "🏗 All jobs") never comes back. It was built by an old module that watched
// <body> for new children and rebuilt the panel whenever any modal / toast / menu was added — so it came and went.
// The Schedule screen's current filters (My Schedule / Personal Only / Active Company / Tentative / Everything,
// 👁 View As, the job chips) still work. Offline harness (GC_HARNESS), made-up people and jobs, desk, admin.
// Waits > 10 s on the screen (old module: 2 s timer + body observer), pokes <body> like a toast would, goes to the
// Dashboard and back. Screenshots (deviceScaleFactor 2) to SHOTS (GC_SHOT_NAME names the file, default "after").
import fs from 'fs';
import * as P3 from './lib/slice3/paths.mjs';   // libraries + screenshot folder (the old session folders are gone)
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const SHOTS = process.env.SHOTS || P3.shots('schedfilt') + '/';
const SHOT_NAME = process.env.GC_SHOT_NAME || 'after';
/* every page at deviceScaleFactor 2 (sharp screenshots): the harness launches the browser through this same playwright */
const { chromium } = createRequire(HARNESS)('playwright');
const _launch = chromium.launch.bind(chromium);
chromium.launch = async (...a) => { const b = await _launch(...a); const nc = b.newContext.bind(b); b.newContext = o => nc(Object.assign({}, o, { deviceScaleFactor: 2 })); return b; };
const { computer, sleep, waitFor, resetCloud, cset, signIn } = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2];
if (!build) { console.error('usage: node test_SCHEDFILT.mjs <dir with index.html>'); process.exit(2); }
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };
const pad = n => String(n).padStart(2, '0'), ymd = x => x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return ymd(x); };

resetCloud();
const ADMIN = 'wjohnson@grayco-cs.com';
cset('users', [
  { id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Sample PM', email: 'sbiffle@grayco-cs.com', role: 'Project Manager', active: true },
  { id: 'u3', name: 'Test Super', email: 'super.demo@grayco-cs.com', role: 'Superintendent', active: true },
  { id: 'u4', name: 'Office Desk', email: 'office@grayco-cs.com', role: 'Office Manager', active: true }]);
cset('projects', [
  { id: 'P1', name: 'Demo Kitchen Remodel', client: 'Sample Homeowner', address: '100 Demo St', pm: 'Demo Owner', status: 'Active' },
  { id: 'P2', name: 'Demo Roof', client: 'Test Family', address: '22 Sample Ave', pm: 'Sample PM', status: 'Active' }]);
cset('schedule', [
  { id: 'S1', pid: 'P1', title: 'Cabinet install', date: d(0), time: '08:00', assignee: 'Demo Owner', by: 'Demo Owner', scope: 'company' },
  { id: 'S2', pid: 'P1', title: 'Countertop template', date: d(0), time: '10:00', assignee: 'Test Super', by: 'Demo Owner', scope: 'company' },
  { id: 'S3', pid: 'P2', title: 'Tear-off', date: d(0), time: '09:00', assignee: 'Sample PM', by: 'Sample PM', scope: 'company' }]);

/* the old panel, by any of its marks: its id, its "Filter:" label + 👁 Everyone chip, its "People: everyone" button,
   its "🏗 All jobs" option, or a dark-navy filter bar (#0f2440) on the Schedule screen */
const OLD = () => {
  const hits = [];
  if (document.getElementById('gc-sched-filterbar')) hits.push('#gc-sched-filterbar');
  Array.prototype.forEach.call(document.querySelectorAll('button,span,option'), function(e){
    const t = (e.textContent || '').trim();
    if (/^👥 People: everyone$/.test(t)) hits.push('People button');
    if (/^👁 Everyone$/.test(t)) hits.push('Everyone chip');
    if (/^🏗 All jobs$/.test(t)) hits.push('All jobs option');
  });
  Array.prototype.forEach.call(document.querySelectorAll('#root main div'), function(e){
    const bg = getComputedStyle(e).backgroundColor;
    if (bg === 'rgb(15, 36, 64)' && /Filter:/.test(e.textContent || '') && e.getClientRects().length) hits.push('navy Filter: panel');
  });
  return hits.length ? hits : null;
};
/* watch the screen for `ms`, poking <body> the way a toast / menu does (that is what re-ran the old builder) */
async function watch(c, ms){
  const t0 = Date.now(); const seen = new Set();
  while (Date.now() - t0 < ms) {
    const h = await c.ev(OLD).catch(() => null); if (h) h.forEach(x => seen.add(x));
    await c.ev(() => { const x = document.createElement('div'); x.className = 'schedfilt-poke'; document.body.appendChild(x); setTimeout(() => x.remove(), 50); }).catch(() => {});
    await sleep(400);
  }
  return [...seen];
}
const itemsLine = c => c.ev(() => { const h = Array.prototype.find.call(document.querySelectorAll('#root main h1'), x => /^\s*Schedule\b/.test(x.textContent || '')); const p = h && h.parentNode && h.parentNode.querySelector('p'); return p ? p.textContent : ''; });
const nItems = s => { const m = /^(\d+) items/.exec(s || ''); return m ? +m[1] : -1; };
const clickText = (c, rx) => c.ev(src => { const r = new RegExp(src); const b = Array.prototype.find.call(document.querySelectorAll('#root main button'), x => r.test((x.textContent || '').trim()) && x.getClientRects().length); if (b) { b.click(); return true; } return false; }, rx.source);

const c = await computer('SCHEDFILT', { build });
try {
  ok(await signIn(c, ADMIN, 15000), 'signed in as the admin');
  const p = c.page();
  await p.setViewportSize({ width: 1366, height: 900 });
  await c.ev(() => window._setView('schedule'));
  const onSched = await waitFor(c, () => Array.prototype.some.call(document.querySelectorAll('#root main h1'), x => /^\s*Schedule\b/.test(x.textContent || '') && x.getClientRects().length), null, 20000);
  ok(!!onSched, 'the Schedule screen is open');
  await waitFor(c, () => !!document.getElementById('gc-to-schedbar'), null, 15000);

  const w1 = await watch(c, 12000);
  await p.screenshot({ path: SHOTS + SHOT_NAME + '.png' }).catch(() => {});
  ok(!w1.length, 'Schedule screen, 12 s with <body> pokes: the old navy "Filter:" panel never appears', w1);

  /* away and back (twice: the old builder ran on the next <body> change after the screen came back) */
  for (const away of ['dashboard', 'projects']) {
    await c.ev(v => window._setView(v), away); await sleep(1500);
    await c.ev(() => window._setView('schedule'));
    await waitFor(c, () => Array.prototype.some.call(document.querySelectorAll('#root main h1'), x => /^\s*Schedule\b/.test(x.textContent || '') && x.getClientRects().length), null, 15000);
    const w = await watch(c, 6000);
    ok(!w.length, 'to ' + away + ' and back to the Schedule: the old panel never appears', w);
  }
  ok(await c.ev(() => window._gcSchedPersonFilter == null && window._gcSchedJobFilter == null), 'no hidden person / job filter left on (both null)');

  /* the current filters */
  const tabs = await c.ev(() => Array.prototype.map.call(document.querySelectorAll('#root main button'), b => (b.textContent || '').trim()).filter(t => /My Schedule|Personal Only|Active Company|Tentative|Everything/.test(t)));
  ok(['My Schedule', 'Personal Only', 'Active Company', 'Tentative', 'Everything'].every(k => tabs.some(t => t.indexOf(k) >= 0)), 'the current tabs are there: My Schedule / Personal Only / Active Company / Tentative / Everything', tabs);
  ok(await c.ev(() => !!Array.prototype.find.call(document.querySelectorAll('#root main span'), s => /View As/.test(s.textContent || ''))), 'the 👁 View As picker is there');
  ok(!!(await c.ev(() => document.getElementById('gc-to-schedbar'))), 'the "Who’s out — next 2 weeks" card is still on the screen');
  /* where it was: near the top, right after the Schedule heading block (in the header row, as under the old bar) — above the tabs and the table, not below them */
  const pos = await c.ev(() => {
    const el = document.getElementById('gc-to-schedbar'), h1 = Array.prototype.find.call(document.querySelectorAll('#root main h1'), x => /^\s*Schedule\b/.test(x.textContent || ''));
    const tab = Array.prototype.find.call(document.querySelectorAll('#root main button'), b => /My Schedule/.test(b.textContent || ''));
    const tbl = document.querySelector('#root main table');
    const r = e => e ? e.getBoundingClientRect() : null, a = r(el), hh = r(h1), tb = r(tab), tt = r(tbl);
    return { card: a && Math.round(a.top), cardBottom: a && Math.round(a.bottom), h1: hh && Math.round(hh.bottom), tab: tb && Math.round(tb.top), table: tt && Math.round(tt.top), afterHeading: !!(el && h1 && el.previousElementSibling && el.previousElementSibling.contains(h1)) };
  });
  ok(pos.afterHeading && pos.card < pos.tab && pos.card <= pos.h1 + 120 && pos.cardBottom <= pos.tab && (pos.table == null || pos.cardBottom <= pos.table), 'the Who’s out card sits at the top, right after the Schedule heading, above the tabs and the table', pos);

  await clickText(c, /Everything/); await sleep(800);
  const all = nItems(await itemsLine(c));
  ok(all === 3, 'Everything: all 3 items', all);
  ok(await clickText(c, /^Demo Roof/), 'a job chip (Demo Roof) is there'); await sleep(800);
  const one = nItems(await itemsLine(c));
  ok(one === 1, 'job chip Demo Roof: only its 1 item', one);
  await clickText(c, /^Demo Roof/); await sleep(800);
  ok(nItems(await itemsLine(c)) === 3, 'job chip again: back to all 3');

  /* View As someone: the header says whose schedule it is, the tab is theirs */
  await c.ev(() => { const sel = Array.prototype.find.call(document.querySelectorAll('#root main select'), s => Array.prototype.some.call(s.options, o => o.value === 'Sample PM')); if (!sel) return; const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(sel, 'Sample PM'); sel.dispatchEvent(new Event('change', { bubbles: true })); });
  const hdr = await waitFor(c, () => { const h = Array.prototype.find.call(document.querySelectorAll('#root main h1'), x => /Schedule — Sample PM/.test(x.textContent || '')); return h ? h.textContent : null; }, null, 6000);
  ok(!!hdr, 'View As Sample PM: "Schedule — Sample PM"', hdr);
  await clickText(c, /Sample PM's Schedule/); await sleep(800);
  const pm = nItems(await itemsLine(c));
  ok(pm >= 1 && pm < 3, "Sample PM's Schedule shows Sample PM's item(s), not everyone's", pm);
  await clickText(c, /Back to mine/); await sleep(600);
  const w3 = await watch(c, 3000);
  ok(!w3.length, 'after using the filters: still no old panel', w3);
  await p.screenshot({ path: SHOTS + SHOT_NAME + '_filters.png' }).catch(() => {});
  ok(!c.errs.length, 'no page errors', c.errs.slice(0, 5));
  ok(!c.dialogs.length, 'no alert / confirm / prompt', c.dialogs.slice(0, 3));
} catch (e) { fail++; console.log('  ✗ FAIL crashed: ' + (e && e.stack || e)); }
await c.b.close();
console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
