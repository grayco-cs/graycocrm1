// test_PRICEUPD.mjs — patch PRICEUPD: 💲 Price check in a real browser (Playwright), the way an estimator / PM uses it:
// Products → 💲 Price check (or the To-Do's #pricecheck link), each line old → proposed with source, date and %, ✅ Use / ✖ Keep old,
// Use all; 📋 Tracked materials by group with "no price yet" for items the book lacks, ＋ add. Nothing in the price book changes until
// a click accepts it. Desktop + phone screenshots (no sideways scroll on the phone). Made-up data; the server runs here in node.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PRICEUPD.mjs [repo]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] && fs.existsSync(path.join(process.argv[2], 'pricecheck-ui.js')) ? process.argv[2] : path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const SHOTS = '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/priceupd';
fs.mkdirSync(SHOTS, { recursive: true });
const FN = require(ROOT + '/netlify/functions/price-check.js');
const PC = require(ROOT + '/pricecheck-core.js');
const BASE = require(ROOT + '/netlify/functions/_lib/products-base.json');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); } };
const clone = x => JSON.parse(JSON.stringify(x));

const ST = { users: [{ id: 'u2', name: 'Test Estimator', email: 'est.test@grayco-cs.com', role: 'Employee', title: 'Lead Estimator' }, { id: 'u3', name: 'Test PM', email: 'pm.test@grayco-cs.com', role: 'Employee', title: 'Project Manager' }, { id: 'u4', name: 'Test Office', email: 'office.test@grayco-cs.com', role: 'Office Admin' }],
  priceEdits: {}, customProducts: [],
  gc_store_prices: { v: 1, items: {
    P0105: { prices: { homedepot: { price: 12.10, date: '2027-03-01', status: 'ok', url: 'https://www.homedepot.com/p/100000001' } } },
    P0109: { prices: { lowes: { price: 15.49, date: '2027-03-01', status: 'ok' } } },
    P0001: { prices: { homedepot: { price: 3.48, date: '2027-03-01', status: 'ok' } } },
    P1706: { prices: { lowes: { price: 36.98, date: '2027-03-01', status: 'ok' } } },
    P0454: { prices: { homedepot: { price: 2.29, date: '2027-03-01', status: 'ok' } } },
    P0837: { prices: { homedepot: { price: 412, date: '2027-03-01', status: 'ok' } } },
    P0543: { prices: { homedepot: { price: 46.75, date: '2027-03-01', status: 'ok' } } } } } };
const kv = { async read(keys){ const o = {}; keys.forEach(k => { if (ST[k] !== undefined) o[k] = clone(ST[k]); }); return o; }, async put(k, v){ ST[k] = clone(v); return true; } };
const TODOS = []; const todo = { async add(t){ if (!TODOS.some(x => x.id === t.id)) TODOS.push(clone(t)); return true; }, async done(id, w, by){ let n = 0; TODOS.forEach(t => { if (t.id === id && !t.done) { t.done = true; t.doneBy = by; n++; } }); return n; } };
let NOW = Date.parse('2027-03-02T15:00:00Z');
const WHO = { est: { ok: true, role: 'Employee', position: { acts_as: 'Lead Estimator' }, name: 'Test Estimator', email: 'est.test@grayco-cs.com' }, pm: { ok: true, role: 'Employee', position: { acts_as: 'Project Manager' }, name: 'Test PM', email: 'pm.test@grayco-cs.com' } };
let CUR = 'est';
/* the list was seeded in December; January's yearly consumables check is done; the 2nd: the month's check is built (the scheduled run) */
ST.gc_price_check = { v: 1, tracked: PC.seedList(PC.book(BASE, {}, []), '2026-12-17T12:00:00Z'), cycles: { 'Y:2027': { id: 'Y:2027', kind: 'yearly', state: 'done', lines: [] } }, log: [] };
await require(ROOT + '/netlify/functions/_lib/pricecheck.js').build({ kv, todo, base: BASE, now: NOW });
ok(TODOS.length >= 1 && /^💲 Monthly price check — 6 items/.test(TODOS[0].label), 'the scheduled run made the To-Do: ' + (TODOS[0] || {}).label);

function html(){ return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:Arial;background:#f8fafc">' +
  '<main id="root" style="padding:12px 16px"><h1 style="display:inline-block;font-size:20px;margin:0">Products (3141)</h1><table><tbody><tr><td>2x4x8 SPF Stud</td></tr></tbody></table></main>' +
  '<script>window.__GC_AUTH__={isAdmin:function(){return false},marketing:function(){return false},session:function(){return{access_token:"t"}}};window._gcMeNow=' + JSON.stringify(CUR === 'pm' ? { role: 'Employee', title: 'Project Manager' } : { role: 'Employee', title: 'Lead Estimator' }) + ';</script>' +
  '<script src="/pricecheck-core.js"></script><script src="/pricecheck-ui.js"></script></body></html>'; }
const browser = await chromium.launch();
async function pageAt(width, height, hash){
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'localhost') return r.abort();
    if (u.pathname === '/') return r.fulfill({ body: html(), contentType: 'text/html' });
    if (u.pathname === '/.netlify/functions/price-check') { const out = await FN._t.handle({ httpMethod: 'POST', body: r.request().postData() || '{}' }, { staff: async () => WHO[CUR], kv, todo, base: BASE, now: () => NOW }); return r.fulfill({ status: out.statusCode, body: out.body, contentType: 'application/json' }); }
    const f = path.join(ROOT, u.pathname); if (fs.existsSync(f)) return r.fulfill({ path: f, contentType: 'text/javascript' });
    return r.fulfill({ status: 404, body: '' });
  });
  await pg.goto('http://localhost/' + (hash || ''));
  return { ctx, pg, errs };
}
const noSideways = pg => pg.evaluate(() => { const b = document.getElementById('gc-pc-box'); return document.documentElement.scrollWidth <= window.innerWidth + 1 && (!b || b.getBoundingClientRect().right <= window.innerWidth + 1); });

console.log('A. desktop — the Price check list');
const A = await pageAt(1440, 1000);
await A.pg.waitForSelector('#gc-pc-btn');
ok(await A.pg.textContent('#gc-pc-btn') === '💲 Price check', 'the Products page has a "💲 Price check" button');
await A.pg.click('#gc-pc-btn');
await A.pg.waitForSelector('[data-pc-cycle="M:2027-03"]');
const rows = await A.pg.$$eval('[data-pc-line]', trs => trs.map(t => t.textContent));
ok(rows.length === 6 && !rows.some(t => /Framing Nails/.test(t)), 'six lines (consumables are not in the monthly check)', rows);
const dry = await A.pg.textContent('[data-pc-line="' + 'trk:drywall-1-2-drywall-4x8-regular' + '"]');
ok(/\$11\.25 → \$12\.10/.test(dry) && /\+7\.6%/.test(dry) && /Home Depot/.test(dry) && /3\/1\/27/.test(dry), 'a line shows old → proposed, % change, source and date: ' + dry.replace(/\s+/g, ' '));
ok(/✅ Use/.test(dry) && /✖ Keep old/.test(dry) && await A.pg.$('[data-pc="useall"]'), '✅ Use / ✖ Keep old on each line, ✅ Use all on the check');
ok(JSON.stringify(ST.priceEdits) === '{}', 'nothing in the price book changed by opening it');
await A.pg.screenshot({ path: path.join(SHOTS, 'desktop_price_check.png'), fullPage: true });
await A.pg.click('[data-pc="use"][data-l="trk:drywall-1-2-drywall-4x8-regular"]');
await A.pg.waitForFunction(() => /Used/.test((document.querySelector('[data-pc-line="trk:drywall-1-2-drywall-4x8-regular"]') || {}).textContent || ''));
ok(ST.priceEdits.P0105 === 12.10 && Object.keys(ST.priceEdits).length === 1 && ST.gc_price_stamp.P0105.priceBy === 'Test Estimator', '✅ Use on one line → only that price is in the price book, with priceAt / priceBy', ST.priceEdits);
await A.pg.click('[data-pc="keep"][data-l="trk:framing-2x4x8-spf-stud"]');
await A.pg.waitForFunction(() => /Kept old/.test((document.querySelector('[data-pc-line="trk:framing-2x4x8-spf-stud"]') || {}).textContent || ''));
ok(ST.priceEdits.P0001 === undefined && /✖ Kept old/.test(await A.pg.textContent('[data-pc-line="trk:framing-2x4x8-spf-stud"]')), '✖ Keep old → the book keeps $3.28; the line says "✖ Kept old"');
ok(!TODOS[0].done, 'the To-Do stays open while lines are left');

console.log('B. desktop — 📋 Tracked materials');
await A.pg.click('[data-pc="tab"][data-v="track"]');
await A.pg.waitForSelector('[data-pc-group="drywall"]');
ok((await A.pg.$$('[data-pc-group]')).length === 9 && (await A.pg.$$('[data-pc-item]')).length === PC.seedList(PC.book(BASE, {}, []), '').length, 'tracked list by group (9 groups, every item)');
const solid = await A.pg.textContent('[data-pc-item="trk:commercial-solid-core-wood-door-36x84-commercial"]');
ok(/not in the price book/.test(solid) && /no price yet/.test(solid), 'an item the book does not have shows "no price yet" (nothing invented)');
ok(/\$12\.10/.test(await A.pg.textContent('[data-pc-item="trk:drywall-1-2-drywall-4x8-regular"] [data-pc-price]')), 'the accepted price shows on the tracked list');
ok(await A.pg.$('[data-pc-addrow]') && await A.pg.$('[data-pc-cad]'), 'an estimator can add items and set the cadence');
await A.pg.fill('[data-pc-in="name"]', '5/8 Drywall 4x10 Type X Fire');
await A.pg.selectOption('[data-pc-in="group"]', 'drywall');
await A.pg.click('[data-pc="add"]');
await A.pg.waitForFunction(() => /added/.test((document.querySelector('[data-pc-msg]') || {}).textContent || ''));
ok(ST.gc_price_check.tracked.some(t => t.pid === 'P0110'), '＋ add → on the list, matched to the price book');
await A.pg.screenshot({ path: path.join(SHOTS, 'desktop_tracked_materials.png'), fullPage: true });

console.log('C. phone — the PM finishes the check from the To-Do link');
CUR = 'pm';
const P = await pageAt(390, 844, '#pricecheck');
await P.pg.waitForSelector('[data-pc-cycle="M:2027-03"]');
ok(await noSideways(P.pg), 'phone: no sideways scroll');
await P.pg.screenshot({ path: path.join(SHOTS, 'phone_price_check.png'), fullPage: true });
await P.pg.click('[data-pc="useall"]');
await P.pg.waitForSelector('[data-pc-empty]');
ok(ST.priceEdits.P0109 === 15.49 && ST.priceEdits.P1706 === 36.98 && ST.priceEdits.P0001 === undefined, 'Use all takes the open lines only (the kept one stays at the old price)', ST.priceEdits);
ok(TODOS[0].done === true && TODOS[0].doneBy === 'Test PM', 'the check is finished → the ONE shared To-Do is ticked for everyone');
await P.pg.click('[data-pc="tab"][data-v="track"]');
await P.pg.waitForSelector('[data-pc-group="drywall"]');
ok(!(await P.pg.$('[data-pc-addrow]')) && await noSideways(P.pg), 'a PM sees the tracked list read-only; phone: no sideways scroll');
await P.pg.screenshot({ path: path.join(SHOTS, 'phone_tracked_materials.png'), fullPage: true });
ok(!A.errs.length && !P.errs.length, 'no page errors', A.errs.concat(P.errs));
await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
