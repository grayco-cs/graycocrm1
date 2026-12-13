// test_BIDLEVEL.mjs — patch BIDLEVEL: ⚖ sub bid leveling (staff only). Made-up job, subs and prices; Supabase mocked; nothing live.
//   1. the rules (bidlevel-core.js): scope from the bid package (no excluded / priced lines), first guesses from the sub's words,
//      missing scope, plugs (never invented, blank = incomplete), leveled totals, low / spread / outliers, applyOps validation + archive
//   2. the server (_lib/bidlevel.js): staff roles (edit / award), the trade's bids only, no contact fields, saved in sp_rows 'bidlevels';
//      bid-hub ?level= without a staff sign-in → refused
//   3. the page (bidlevel-ui.js) in Chromium against the real server code: red missing cells, plugs → leveled totals, low + spread,
//      read-only for a role that may not edit, print view; screenshots desktop 1440 + phone 390 (deviceScaleFactor 2)
// Usage: node tools/tests/test_BIDLEVEL.mjs [screenshot dir]
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.join(HERE, '..', '..');
const SHOTS = process.argv[2] || path.join(ROOT, 'tools', 'tests', 'shots_BIDLEVEL');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test' });
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } }

const C = require(path.join(ROOT, 'bidlevel-core.js'));
const JOB = { id: 'J-100', title: 'Maple Court Apartments', poNumber: '2611', tradeScopes: [
  { trade: 'Drywall', scope: 'INCLUDES:\n• Hang and finish gypsum board all units\n• Level 4 finish at corridors\n• Patching after MEP rough-in\n• Fire caulk at rated walls\n• Unit price $2.10 per sf for extra board\n\nEXCLUDED / BY OTHERS:\n• Paint\n\nREFERENCES: A1.1 · A2.0' },
  { trade: 'Electrical', scope: '• Panels' }] };
const PLANS = { drafts: [{ trade: 'Drywall', checklist: [{ text: 'Debris haul-off / dumpster' }], inclusions: [] }] };
const BIDS = [
  { source: 'portal', id: 'b1', company: 'Alpha Walls', sub: 'Al', email: 'al@alpha.test', phone: '9015550101', trade: 'Drywall', amount: 50000, scope: 'Hang and finish drywall all units, level 4 finish corridors, fire caulk', notes: 'Excludes patching after other trades; dumpster by GC', files: [{ name: 'a.pdf' }] },
  { source: 'email', id: 'm2', company: 'Beta Interiors', sub: 'Bea', email: 'bea@beta.test', trade: 'Drywall', amount: 46000, scope: 'Price includes hang & finish, patching, debris haul off. Allowance for level 4 finish. Alternate #1: fire caulk add', emailText: 'secret body' },
  { source: 'subportal', id: 'b3', company: 'Gamma Drywall', trade: 'Drywall', amount: 61000, scope: 'Complete drywall per plans, hang and finish all units, level 4 corridors, patching, fire caulk, debris haul-off', notes: 'Price good for 30 days' },
  { source: 'portal', id: 'b4', company: 'Delta Electric', trade: 'Electrical', amount: 90000, scope: 'Panels' }];

console.log('1. the rules');
const cand = C.candidates('Drywall', JOB, PLANS, null);
const texts = cand.items.map(i => i.text);
ok(texts.includes('Hang and finish gypsum board all units') && texts.includes('Fire caulk at rated walls'), 'bid package lines become scope items', texts);
ok(!texts.some(t => /paint/i.test(t)), 'the EXCLUDED / BY OTHERS section is not a scope item');
ok(!texts.some(t => /\$|unit price/i.test(t)), 'a priced line is never a scope item');
ok(!texts.some(t => /A1\.1/.test(t)), 'the references line is not a scope item');
ok(texts.includes('Debris haul-off / dumpster') && cand.from.join() === 'package,plans', 'the plans reading checklist is added; sources named', cand.from);
ok(C.candidates('Roofing', JOB, PLANS, null).items.length === 0, 'a trade with no package / plans → no items (staff list)');
ok(C.candidates('Drywall', {}, null, { trades: [{ trade: 'Drywall', items: [{ name: 'Shaft wall', qty: 40 }] }] }).items[0].text === 'Shaft wall', 'takeoff: item names only (no quantity)');
ok(C.money('1,250.50') === 1250.5 && C.money('') === null && C.money('abc') === null && C.money('-5') === null, 'plug money parsing: blank / junk / negative → null');

let st = C.emptyState('J-100', 'Drywall');
let r = C.applyOps(st, [{ op: 'items.seed', items: cand.items }], 'tester', '2026-12-01T10:00:00Z'); st = r.state;
const id = t => st.items.find(i => i.text === t).id;
const dw = BIDS.filter(b => b.trade === 'Drywall');
let L = C.level(dw, st, C.activeItems(st));
const col = co => L.cols.find(c => c.company === co);
const cell = (co, t) => col(co).cells[id(t)];
ok(cell('Alpha Walls', 'Patching after MEP rough-in').st === 'exc' && cell('Alpha Walls', 'Patching after MEP rough-in').miss, 'Alpha excludes patching → Excluded, missing');
ok(cell('Alpha Walls', 'Debris haul-off / dumpster').st === 'exc', '"dumpster by GC" → Excluded');
ok(cell('Beta Interiors', 'Level 4 finish at corridors').st === 'allow' && !cell('Beta Interiors', 'Level 4 finish at corridors').miss, 'Beta allowance → Allowance (not missing)');
ok(cell('Beta Interiors', 'Fire caulk at rated walls').st === 'alt' && cell('Beta Interiors', 'Fire caulk at rated walls').miss, 'Beta alternate → Alternate (missing from base)');
ok(col('Gamma Drywall').missing === 0, 'Gamma covers every item', col('Gamma Drywall').cells);
ok(L.cols.every(c => c.cells[id('Hang and finish gypsum board all units')].auto), 'first guesses are marked auto');
ok(col('Alpha Walls').plugsNeeded === 2 && col('Alpha Walls').leveled === 50000 && !col('Alpha Walls').complete, 'no plug typed → leveled stays base, incomplete (nothing invented)');
ok(L.summary.lowKey === '' && L.cols.filter(c => c.complete).length === 1, 'an incomplete total is never the low bid');
ok(col('Alpha Walls').qual.some(q => /Excludes patching/.test(q)) && col('Gamma Drywall').qual.includes('Price good for 30 days') === false, 'qualifications / exclusions as written', col('Alpha Walls').qual);

r = C.applyOps(st, [{ op: 'item.plug', id: id('Patching after MEP rough-in'), value: '3,000' }, { op: 'item.plug', id: id('Debris haul-off / dumpster'), value: '1500' }, { op: 'item.plug', id: id('Fire caulk at rated walls'), value: '2000' }], 'tester', '2026-12-01T10:05:00Z');
st = r.state; L = C.level(dw, st, C.activeItems(st));
ok(col('Alpha Walls').leveled === 54500 && col('Alpha Walls').complete, 'row plugs: Alpha 50,000 + 3,000 + 1,500 = 54,500', col('Alpha Walls'));
ok(col('Beta Interiors').leveled === 48000, 'Beta 46,000 + 2,000 (alternate) = 48,000');
ok(L.summary.lowKey === 'email:m2' && col('Beta Interiors').isLow, 'low leveled bid = Beta');
ok(L.summary.spreadPct === 27.1, 'spread % = (61,000 − 48,000) / 48,000 = 27.1', L.summary);
r = C.applyOps(st, [{ op: 'cell', bid: 'email:m2', id: id('Fire caulk at rated walls'), plug: '20000' }], 'tester', '2026-12-01T10:06:00Z'); st = r.state; L = C.level(dw, st, C.activeItems(st));
ok(col('Beta Interiors').leveled === 66000 && col('Beta Interiors').cells[id('Fire caulk at rated walls')].plugFrom === 'cell', 'a cell plug overrides the row plug');
ok(L.summary.lowKey === 'portal:b1', 'the low moves to Alpha');
r = C.applyOps(st, [{ op: 'cell', bid: 'portal:b1', id: id('Patching after MEP rough-in'), st: 'inc' }], 'tester', 'x'); st = r.state; L = C.level(dw, st, C.activeItems(st));
ok(cell('Alpha Walls', 'Patching after MEP rough-in').st === 'inc' && !cell('Alpha Walls', 'Patching after MEP rough-in').auto && col('Alpha Walls').leveled === 51500, 'a person\'s pick wins; the plug drops off');
const out = C.level([{ source: 'portal', id: 'a', amount: 100 }, { source: 'portal', id: 'b', amount: 105 }, { source: 'portal', id: 'c', amount: 110 }, { source: 'portal', id: 'd', amount: 60 }, { source: 'portal', id: 'e', amount: 200 }], null, []);
ok(out.cols.find(c => c.key === 'portal:d').outlier === 'low' && out.cols.find(c => c.key === 'portal:e').outlier === 'high' && !out.cols.find(c => c.key === 'portal:a').outlier, 'outliers vs the median (25 % under / 40 % over)');
ok(!C.applyOps(st, [{ op: 'item.add', text: 'Extra board $500' }], 't', 'x').ok, 'a price typed as a scope item is refused');
ok(!C.applyOps(st, [{ op: 'item.plug', id: id('Paint' === 'x' ? '' : 'Fire caulk at rated walls'), value: 'lots' }], 't', 'x').ok, 'a plug that is not a number is refused');
r = C.applyOps(st, [{ op: 'item.remove', id: id('Debris haul-off / dumpster') }], 't', 'x');
ok(r.ok && r.state.items.find(i => i.text === 'Debris haul-off / dumpster').removed && C.activeItems(r.state).length === st.items.length - 1, 'remove = archived (kept), not purged');
ok(r.state.log.length > 0 && r.state.log.every(l => l.by && l.at), 'every change logged with who / when');

console.log('2. the server');
const BL = require(path.join(ROOT, 'netlify', 'functions', '_lib', 'bidlevel.js'));
const ROWS = new Map();
Object.assign(BL._D, {
  getRow: async (c, i) => ROWS.has(c + '/' + i) ? { data: ROWS.get(c + '/' + i) } : null,
  putRow: async (c, i, data) => { ROWS.set(c + '/' + i, JSON.parse(JSON.stringify(data))); },
  jobRow: async i => i === JOB.id ? JSON.parse(JSON.stringify(JOB)) : null,
  plans: async () => PLANS, takeoff: async () => null, settings: async () => ({ lowPct: 25, highPct: 40 }), now: () => '2026-12-02T15:00:00.000Z' });
const subBids = async jid => jid === JOB.id ? JSON.parse(JSON.stringify(BIDS)) : [];
const EST = { ok: true, email: 'est@grayco.test', name: 'Eddie Est', estimator: true, canInvite: true, canInviteSubs: true, canPublic: true };
const PM = { ok: true, email: 'pm@grayco.test', name: 'Pat PM', canInviteSubs: true, canPublic: false };
const FIELD = { ok: true, email: 'crew@grayco.test', name: 'Field Crew', canInviteSubs: false, canPublic: false };
let v = await BL.view(EST, JOB.id, 'Drywall', subBids);
ok(v.ok && v.bids.length === 3 && v.bids.every(b => b.trade === 'Drywall'), 'only the trade\'s bids', v.bids && v.bids.map(b => b.company));
ok(v.bids.every(b => !('email' in b) && !('phone' in b) && !('files' in b) && !('emailText' in b)), 'no contact fields / e-mail body in the leveling answer');
ok(v.candidates.items.length === cand.items.length && v.state.items === null && v.me.canEdit && v.me.canAward, 'candidates + empty state + estimator may edit / award');
ok((await BL.view(EST, 'NOPE', 'Drywall', subBids)).code === 404, 'unknown bid job → 404');
v = await BL.view(PM, JOB.id, 'Drywall', subBids); ok(v.me.canEdit && !v.me.canAward, 'a PM may edit, not award (award stays admin / estimator)');
v = await BL.view(FIELD, JOB.id, 'Drywall', subBids); ok(v.ok && !v.me.canEdit, 'other staff: look only');
ok((await BL.save(FIELD, { jobId: JOB.id, trade: 'Drywall', ops: [{ op: 'item.add', text: 'X' }] })).code === 403, 'a role that may not edit is refused server-side');
let sv = await BL.save(PM, { jobId: JOB.id, trade: 'Drywall', ops: [{ op: 'items.seed', items: cand.items }, { op: 'item.add', text: 'Corner bead' }] });
const rid = BL.rowId(JOB.id, 'Drywall');
ok(sv.ok && ROWS.has('bidlevels/' + rid) && ROWS.get('bidlevels/' + rid).items.length === cand.items.length + 1, 'saved in sp_rows bidlevels/<lvl id>');
ok(ROWS.get('bidlevels/' + rid).updatedBy === 'Pat PM' && rid === BL.rowId(JOB.id, 'drywall'), 'who saved it; the same trade said two ways = one row');
ok((await BL.save(PM, { jobId: JOB.id, trade: 'Drywall', ops: [{ op: 'item.plug', id: 'i_nope', value: '5' }] })).code === 400, 'a bad change → 400, nothing saved');
v = await BL.view(EST, JOB.id, 'Drywall', subBids); ok(Array.isArray(v.state.items) && v.state.items.some(i => i.text === 'Corner bead'), 'the saved list comes back');

let hubAns = null;
try { const fetch0 = global.fetch; global.fetch = async () => ({ ok: false, status: 401, json: async () => ({}), text: async () => '' });
  const HUB = require(path.join(ROOT, 'netlify', 'functions', 'bid-hub.js'));
  hubAns = await HUB.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { level: JOB.id, trade: 'Drywall' } }); global.fetch = fetch0;
} catch (e) { hubAns = { err: e.message }; }
ok(hubAns && (hubAns.statusCode === 401 || hubAns.statusCode === 403) && !/Alpha|Beta/.test(hubAns.body || ''), 'bid-hub ?level= with no staff sign-in → refused (no bids, no names)', hubAns && { s: hubAns.statusCode, e: hubAns.err });
const hubSrc = fs.readFileSync(path.join(ROOT, 'netlify', 'functions', 'bid-hub.js'), 'utf8');
ok(hubSrc.indexOf("if (q.level)") > hubSrc.indexOf('const who = await whoIs(event); if (!who.ok)'), 'the ?level= door sits behind bid-hub\'s staff check');
const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok(idx.includes('<script src="bidlevel-core.js">') && idx.includes('<script src="bidlevel-ui.js">') && idx.includes('data-lvl-open=\\"1\\"') === false && idx.includes('data-lvl-open="1"'), 'index.html: the files load and 📊 All bids has ⚖ Level bids');
const spSrc = fs.readFileSync(path.join(ROOT, 'netlify', 'functions', 'subportal.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'netlify', 'functions', 'portal-access.js'), 'utf8');
ok(!/bidlevels/.test(spSrc), 'the sub / customer portals never read the bidlevels collection');

console.log('3. the page');
const { chromium } = require('playwright');
fs.mkdirSync(SHOTS, { recursive: true });
const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>t</title></head><body style="margin:0;font-family:Arial">'
  + '<div id="app" style="padding:20px">CRM page behind</div><script>' + fs.readFileSync(path.join(ROOT, 'bidlevel-core.js'), 'utf8') + '</script><script>' + fs.readFileSync(path.join(ROOT, 'bidlevel-ui.js'), 'utf8') + '</script></body></html>';
ROWS.clear();
const browser = await chromium.launch();
async function run(who, vp, shot){
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.exposeFunction('__srv', async (p, body) => {
    if (body) { const a = await BL.save(who, JSON.parse(body)); return JSON.stringify(a); }
    const q = new URLSearchParams(p.split('?')[1]); return JSON.stringify(await BL.view(who, q.get('level'), q.get('trade'), subBids));
  });
  await page.setContent(html);
  await page.evaluate(() => { window._gcSys = { toast: (m) => { window.__toast = m; }, fn: (p, b) => window.__srv(p, b ? JSON.stringify(b) : '').then(t => { const j = JSON.parse(t); if (j.code) throw new Error(j.error); return j; }) }; });
  await page.evaluate(() => window._gcBidLevel.open('J-100', 'Drywall'));
  await page.waitForSelector('[data-lvl-grid]');
  return { ctx, page, errs };
}
{
  const { ctx, page, errs } = await run(EST, { width: 1440, height: 1000 });
  ok(await page.locator('th.lv-col').count() === 3, 'three bid columns (the Electrical bid is not here)');
  ok(await page.locator('td.c.miss').count() === 3, 'missing scope cells are red', await page.locator('td.c.miss').count());
  ok((await page.locator('[data-lvl-need]').getAttribute('data-lvl-need')) !== '0', 'plugs to enter counted');
  ok(await page.locator('[data-lvl-islow]').count() === 0, 'no low leveled bid until the plugs are typed');
  const rowOf = t => page.locator('tr[data-lvl-row]', { hasText: t });
  await rowOf('Patching after MEP').locator('[data-lvl-rowplug]').fill('3000'); await rowOf('Patching after MEP').locator('[data-lvl-rowplug]').press('Enter');
  await page.waitForFunction(() => window._gcBidLevel.state().saved);
  await rowOf('Debris haul-off').locator('[data-lvl-rowplug]').fill('1500'); await rowOf('Debris haul-off').locator('[data-lvl-rowplug]').press('Enter');
  await rowOf('Fire caulk').locator('[data-lvl-rowplug]').fill('2000'); await rowOf('Fire caulk').locator('[data-lvl-rowplug]').press('Enter');
  await page.waitForTimeout(300);
  const tot = await page.$$eval('[data-lvl-tot]', l => l.map(x => [x.getAttribute('data-lvl-tot'), x.getAttribute('data-v'), x.getAttribute('data-complete')]));
  ok(JSON.stringify(tot) === JSON.stringify([['portal:b1', '54500', '1'], ['email:m2', '48000', '1'], ['subportal:b3', '61000', '1']]), 'leveled totals after typing plugs', tot);
  ok(await page.locator('th[data-lvl-col="email:m2"] [data-lvl-islow]').count() === 1 && (await page.locator('[data-lvl-spread]').getAttribute('data-lvl-spread')) === '27.1', 'low leveled bid tagged + spread 27.1 %');
  ok(ROWS.get('bidlevels/' + rid) && ROWS.get('bidlevels/' + rid).items.filter(i => i.plug != null).length === 3, 'the plugs were saved on the server');
  await page.setViewportSize({ width: 1440, height: 2000 }); await page.evaluate(() => { document.getElementById('gc-lvl').scrollTop = 0; });
  await page.screenshot({ path: path.join(SHOTS, 'bidlevel_desktop_1440_leveled.png') }); await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('tr[data-lvl-row]', { hasText: 'Hang and finish' }).locator('select[data-bid="subportal:b3"]').first().selectOption('exc');
  await page.waitForTimeout(200);
  ok((await page.locator('[data-lvl-tot="subportal:b3"]').getAttribute('data-complete')) === '0', 'marking a cell Excluded with no plug → that total is incomplete again');
  await page.locator('[data-lvl-newitem]').fill('Corner bead'); await page.locator('[data-lvl="add"]').click(); await page.waitForTimeout(200);
  ok(await page.locator('tr[data-lvl-row]', { hasText: 'Corner bead' }).count() === 1, '➕ add a scope item');
  await page.locator('textarea[data-lvl-note="portal:b1"]').fill('Ask about patching'); await page.locator('textarea[data-lvl-note="portal:b1"]').dispatchEvent('change'); await page.waitForTimeout(200);
  ok(ROWS.get('bidlevels/' + rid).notes['portal:b1'].text === 'Ask about patching', 'staff note saved');
  ok(await page.locator('[data-lvl="award"]').count() === 3, '🏆 Award… on each bid for an estimator');
  await page.locator('tr[data-lvl-row]', { hasText: 'Hang and finish' }).locator('select[data-bid="subportal:b3"]').first().selectOption('');
  await page.waitForTimeout(200);
  await page.setViewportSize({ width: 1440, height: 2300 }); await page.evaluate(() => { document.getElementById('gc-lvl').scrollTop = 0; });
  await page.screenshot({ path: path.join(SHOTS, 'bidlevel_desktop_1440.png') });
  await page.emulateMedia({ media: 'print' }); await page.evaluate(() => document.documentElement.classList.add('gc-lvl-print'));
  ok(await page.locator('#app').isHidden() && await page.locator('[data-lvl="print"]').isHidden() && await page.locator('select[data-lvl-cell]').first().isHidden(), 'print view: only the leveling, no buttons / pickers');
  await page.screenshot({ path: path.join(SHOTS, 'bidlevel_print_1440.png') });
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();
}
{
  const { ctx, page, errs } = await run(PM, { width: 390, height: 844 });
  const sw = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  ok(sw[0] <= sw[1], 'phone: no sideways page scroll (the grid scrolls inside its box)', sw);
  ok(await page.locator('[data-lvl="award"]').count() === 0, 'a PM sees no 🏆 Award');
  await page.screenshot({ path: path.join(SHOTS, 'bidlevel_phone_390.png'), fullPage: false });
  await page.evaluate(() => { const w = document.querySelector('#gc-lvl .lv-wrap'); document.getElementById('gc-lvl').scrollTop = w.offsetTop - 10; });
  await page.screenshot({ path: path.join(SHOTS, 'bidlevel_phone_390_grid.png'), fullPage: false });
  ok(errs.length === 0, 'no page errors (phone)', errs);
  await ctx.close();
}
{
  const { ctx, page } = await run(FIELD, { width: 1440, height: 900 });
  ok(await page.locator('[data-lvl-rowplug]:not([disabled])').count() === 0 && await page.locator('select[data-lvl-cell]:not([disabled])').count() === 0 && await page.locator('[data-lvl-newitem]').count() === 0, 'a role that may not edit sees it read-only');
  await ctx.close();
}
await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
