// test_STOREPRICES_fn.mjs — patch STOREPRICES (owner 2026-12-15: "Yes use Home Depot and Lowe's prices monthly" + every supplier with
// online prices, choices catalog, cabinets, lighting, plumbing, Delta / Kohler / Moen MSRP, supplier accounts on the To-Do).
// Fixtures only (tools/tests/fixtures/storeprices — made-up pages); NO request to any store. Made-up products / people only.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FX = path.join(ROOT, 'tools/tests/fixtures/storeprices');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 700))); } };
const fx = n => fs.readFileSync(path.join(FX, n), 'utf8');

const SP = require(ROOT + '/storeprices-core.js');
const CH = require(ROOT + '/choices-catalog.js');
const L = require(ROOT + '/netlify/functions/_lib/storeprices.js');
const FN = require(ROOT + '/netlify/functions/store-prices.js');
const FNS = require(ROOT + '/netlify/functions/store-prices-scheduled.js');

/* ── a fake gc_kv + fake pages (no network) ── */
function kvOf(init){ const st = JSON.parse(JSON.stringify(init || {})); return { st, writes: [], async read(keys){ const o = {}; keys.forEach(k => { if (st[k] !== undefined) o[k] = JSON.parse(JSON.stringify(st[k])); }); return o; }, async put(k, v){ this.writes.push(k); st[k] = JSON.parse(JSON.stringify(v)); return true; } }; }
const PAGES = {
  'https://www.homedepot.com/p/sample-faucet/999000111': [200, 'hd_product.html'],
  'https://www.homedepot.com/p/sample-blocked/999000222': [200, 'blocked.html'],
  'https://www.homedepot.com/p/sample-403/999000333': [403, 'blocked.html'],
  'https://www.lowes.com/pd/sample-vanity/5550001': [200, 'lowes_product.html'],
  'https://www.lowes.com/pd/sample-vanity-b/5550002': [200, 'lowes_product.html'],
  'https://www.abcsupply.com/product/sample-shingle': [200, 'login_required.html'],
  'https://www.deltafaucet.com/product/SMP-100-CH': [200, 'delta_msrp.html'],
  'https://www.lilyanncabinets.com/sample-w3030': [200, 'cabinet_w3030.html'],
  'https://www.lampsplus.com/products/sample-vanity-bar': [200, 'lighting_product.html'],
  'https://www.flooranddecor.com/porcelain-tile/sample-gray': [200, 'generic_meta.html'],
  'https://www.samplelights.example/pendant': [200, 'generic_microdata.html']
};
const fetched = [];
async function fetchPage(url){ fetched.push(url); const p = PAGES[url]; if (!p) return { status: 404, html: '' }; return { status: p[0], html: fx(p[1]) }; }
const sleeps = []; const sleep = async ms => { sleeps.push(ms); };
const BASE = [['P0001', 'Plumbing', 80, 'Sample Faucet', '999000111', 'ea'], ['P0002', 'Plumbing', 50, 'Sample Blocked Item', '999000222', 'ea']];
const NOW = Date.parse('2026-12-01T12:00:00Z');   /* the 1st, 6 AM Central */

console.log('A. reading a page (storeprices-core.js)');
let r = SP.parse(fx('hd_product.html'), 200);
ok(r.status === 'ok' && r.price === 89.98 && r.how === 'json-ld' && r.model === 'SMP-100-CH' && /^https:\/\/images\.example\.com/.test(r.image), 'A1 Home Depot fixture: JSON-LD Product/Offer price 89.98 (+ model #, image)', r);
r = SP.parse(fx('lowes_product.html'), 200);
ok(r.status === 'ok' && r.price === 449 && r.how === 'json-ld', 'A2 Lowe\'s fixture: @graph Product, Offer.priceSpecification price 449', r);
ok(SP.parse(fx('blocked.html'), 200).status === 'blocked' && SP.parse(fx('hd_product.html'), 403).status === 'blocked' && SP.parse('', 429).status === 'blocked', 'A3 an "Access Denied" page / 403 / 429 → blocked (no price)');
r = SP.parse(fx('login_required.html'), 200);
ok(r.status === 'login' && r.price === undefined && /Shingle/.test(r.name), 'A4 a pro-only "Sign in to see your price" page → account needed, no guess', r);
r = SP.parse(fx('generic_meta.html'), 200);
ok(r.status === 'ok' && r.price === 2.49 && r.how === 'meta', 'A5 generic adapter: product:price:amount meta → 2.49', r);
r = SP.parse(fx('generic_microdata.html'), 200);
ok(r.status === 'ok' && r.price === 129 && r.how === 'microdata', 'A6 generic adapter: microdata itemprop=price → 129', r);
ok(SP.sourceOfUrl('https://www.homedepot.com/p/x/1') === 'homedepot' && SP.sourceOfUrl('https://www.lowes.com/pd/x/1') === 'lowes' && SP.sourceOfUrl('https://www.build.com/x') === 'ferguson' && SP.sourceOfUrl('https://www.flooranddecor.com/x') === 'flooranddecor'
  && SP.sourceOfUrl('https://www.deltafaucet.com/x') === 'delta' && SP.sourceOfUrl('https://www.kohler.com/x') === 'kohler' && SP.sourceOfUrl('https://www.moen.com/x') === 'moen' && SP.sourceOfUrl('https://www.lilyanncabinets.com/x') === 'lilyann'
  && SP.sourceOfUrl('https://shop.example.com/x') === 'other' && SP.sourceOfUrl('http://www.homedepot.com/x') === '' && SP.sourceOfUrl('https://evilhomedepot.com/x') === 'other', 'A7 each link goes to its adapter (HD, Lowe\'s, Ferguson/Build.com, F&D, Delta/Kohler/Moen, Lily Ann; any other https → generic; http refused)');
ok(SP.urlFor('homedepot', { id: '312040066' }) === 'https://www.homedepot.com/p/312040066' && SP.urlFor('lowes', { id: '1000379521' }) === '' && SP.urlFor('homedepot', { url: 'https://www.lowes.com/pd/x' }) === '', 'A8 a HD SKU makes a product url; a Lowe\'s item # alone is not fetched (no search scraping); a link on the wrong store is refused');
ok(SP.CONFIG.threshold === 0.10 && SP.decide(100, 110) === 'auto' && SP.decide(100, 110.5) === 'review' && SP.decide(100, 89) === 'review' && SP.decide(0, 50) === 'auto' && SP.decide(100, 100) === 'same' && SP.decide(100, 120, 0.25) === 'auto', 'A9 the 10% rule lives in ONE place (CONFIG.threshold) and can be changed');
ok(SP.tag('homedepot', '2026-12-01') === 'HD 12/1' && SP.tag('lowes', '2026-12-01') === "Lowe's 12/1" && SP.tag('delta', '2026-12-01') === 'MSRP (Delta) 12/1' && SP.tag('other', '2026-12-01', 'https://www.samplelights.example/x') === 'samplelights 12/1', 'A10 tags: "HD 12/1", "Lowe\'s 12/1", "MSRP (Delta) 12/1", generic host');
const item = { prices: { homedepot: { price: 90, date: '2026-12-01' }, delta: { price: 250, date: '2026-12-02' } } };
ok(SP.best(item).key === 'homedepot' && SP.msrp(item).price === 250 && SP.effective(item, { price: 85, date: '2026-12-03' }).from === 'receipt' && SP.effective(item, { price: 85, date: '2026-11-20' }).from === 'store', 'A11 MSRP is never a buy price; a newer receipt wins, an older one does not');
ok(['admin', 'Estimator', 'Office Manager'].every(x => SP.canEdit({ role: x, peopleRole: x, admin: x === 'admin' })) && !['Project Manager', 'Superintendent', 'sub', 'customer', 'Crew Lead'].some(x => SP.canEdit({ role: x, peopleRole: x })) && !SP.canEdit({ role: 'Estimator', marketing: true })
  && SP.canApprove({ admin: true }) && !SP.canApprove({ role: 'Estimator' }) && !SP.canApprove({ role: 'Office Manager', office: true }), 'A12 by role: admin / estimator / office edit; PM, super, crew, sub, customer, marketing do not; only admins approve');

console.log('B. the monthly run (_lib/storeprices.js) — fake store, fixture pages');
const kv = kvOf({
  priceEdits: {}, gc_price_hist: {},
  customProducts: [{ id: 'CP1', name: 'Sample Vanity A', cost: 400, cat: 'Plumbing' }, { id: 'CP2', name: 'Sample Vanity B', cost: 300, cat: 'Plumbing' }, { id: 'CP3', name: 'Sample Faucet Receipt', cost: 70, cat: 'Plumbing', _priceDate: Date.parse('2026-12-05T15:00:00Z'), _src: 'receipt' }],
  gc_store_prices: { v: 1, items: {
    P0001: { name: 'Sample Faucet', links: { homedepot: { url: 'https://www.homedepot.com/p/sample-faucet/999000111' } }, prices: { homedepot: { price: 85, date: '2026-11-01', status: 'ok' } } },
    P0002: { name: 'Sample Blocked Item', links: { homedepot: { url: 'https://www.homedepot.com/p/sample-blocked/999000222' } }, prices: { homedepot: { price: 50, date: '2026-11-01', status: 'ok' } } },
    CP1: { name: 'Sample Vanity A', links: { lowes: { url: 'https://www.lowes.com/pd/sample-vanity/5550001' } }, prices: {} },
    CP2: { name: 'Sample Vanity B', links: { lowes: { url: 'https://www.lowes.com/pd/sample-vanity-b/5550002' } }, prices: {} },
    CP3: { name: 'Sample Faucet Receipt', links: { homedepot: { url: 'https://www.homedepot.com/p/sample-faucet/999000111' } }, prices: {} },
    'ch:abc-shingle': { name: 'Sample shingle', links: { abc: { url: 'https://www.abcsupply.com/product/sample-shingle' } }, prices: {} },
    'ch:delta-smp': { name: 'Sample Delta faucet', links: { delta: { id: 'SMP-100-CH' } }, prices: {} },
    'cab:sample-shaker:white:W3030': { name: 'W3030 Sample Shaker White', links: { lilyann: { url: 'https://www.lilyanncabinets.com/sample-w3030' } }, prices: {} } } }
});
const cards = [];
const out = await L.run({ now: NOW, kv, fetchPage, sleep, base: BASE, addCard: async c => { cards.push(c); return { ok: true, key: c.key }; } });
const doc = kv.st.gc_store_prices;
ok(out.checked === 8 && fetched.length === 8 && sleeps.length === 7 && sleeps.every(x => x === SP.CONFIG.gapMs), 'B1 one request per linked item, a few seconds apart (7 waits of ' + SP.CONFIG.gapMs + ' ms between 8 reads)', { out, sleeps });
ok(doc.items.P0001.prices.homedepot.price === 89.98 && doc.items.P0001.prices.homedepot.date === '2026-12-01' && kv.st.priceEdits.P0001 === 89.98, 'B2 +5.9% (under 10%) → applied by itself: the store price + the Products price (priceEdits P0001 = 89.98)', doc.items.P0001);
const h = kv.st.gc_price_hist.P0001;
ok(h && h[h.length - 1][1] === 80 && h[h.length - 1][2] === 89.98 && h[h.length - 1][3] === 'supplier:store:homedepot' && doc.log.some(e => e.pid === 'P0001' && e.what === 'auto'), 'B3 the change is in the price log (gc_price_hist [day, 80, 89.98, supplier:store:homedepot, url]) and the supplier log', h);
ok(doc.items.P0002.prices.homedepot.price === 50 && doc.items.P0002.prices.homedepot.status === 'blocked' && SP.statusText(doc.items.P0002.prices.homedepot) === 'couldn’t refresh 12/1' && kv.st.priceEdits.P0002 === undefined, 'B4 blocked page → the last price (50) stays, marked "couldn\'t refresh 12/1", nothing guessed', doc.items.P0002);
ok(cards.length === 1 && cards[0].key === 'storeprices:2026-12' && cards[0].meta.items.length === 2 && cards[0].roles.join() === 'admin' && cards[0].handler === 'storeprices.js' && /2 items/.test(cards[0].title), 'B5 two changes over 10% (400 → 449, 300 → 449) → ONE admin ✅ Approvals card for the month listing both', cards);
ok(kv.st.customProducts.find(p => p.id === 'CP1').cost === 400 && doc.items.CP1.prices.lowes.pendingPrice === 449 && doc.pending.items.length === 2, 'B6 over 10%: the product keeps its price until approved (pending 449)');
ok(doc.items['ch:abc-shingle'].prices.abc.status === 'login' && !(doc.items['ch:abc-shingle'].prices.abc.price > 0) && /account needed/.test(SP.statusText(doc.items['ch:abc-shingle'].prices.abc)), 'B7 pro-only page (ABC) → "account needed", no price');
ok(doc.items['ch:delta-smp'].prices.delta.price === 250 && SP.best(doc.items['ch:delta-smp']) === null && SP.msrp(doc.items['ch:delta-smp']).tag === 'MSRP (Delta) 12/1', 'B8 Delta: kept as "MSRP (Delta) 12/1", never a buy price');
ok(doc.items.CP3.prices.homedepot.price === 89.98 && kv.st.customProducts.find(p => p.id === 'CP3').cost === 70, 'B9 a newer receipt on the product (12/5) is kept; the store price is stored as the fallback');
ok(doc.items['cab:sample-shaker:white:W3030'].prices.lilyann.price === 212.5, 'B10 cabinet SKU page (Lily Ann W3030) → 212.50');
/* the card is refreshed (not doubled) by a second check in the same month */
const out2 = await L.run({ now: NOW + 3600e3, kv, fetchPage, sleep, base: BASE, only: 'CP2', addCard: async c => { cards.push(c); return { ok: true }; } });
ok(cards.length === 2 && cards[1].key === 'storeprices:2026-12' && kv.st.gc_store_prices.pending.items.length === 2, 'B11 ↻ Refresh now on one item: the same month\'s card is refreshed (same key), never a second card', out2);

console.log('C. approve all / pick');
const resolved = [];
let d = await L.decide('approved', { name: 'Admin Demo' }, { kv, base: BASE, skip: ['CP2|lowes'], resolve: true, resolveCard: async (k, st) => { resolved.push([k, st]); return { ok: true }; } });
ok(d.used === 1 && d.kept === 1 && kv.st.customProducts.find(p => p.id === 'CP1').cost === 449 && kv.st.customProducts.find(p => p.id === 'CP2').cost === 300, 'C1 Approve ticked: CP1 → 449, unticked CP2 keeps 300', d);
ok(kv.st.gc_store_prices.pending === null && kv.st.gc_store_prices.history[0].status === 'approved' && resolved[0][0] === 'storeprices:2026-12', 'C2 the card is resolved; the decision is archived in history (never deleted)');
ok(kv.st.gc_store_prices.log.some(e => e.pid === 'CP2' && e.what === 'kept old price') && kv.st.gc_price_hist.CP1.slice(-1)[0][3] === 'supplier:store:lowes', 'C3 both logged (approved + kept old price)');
d = await L.onInboxDecision({ key: 'card:storeprices:2026-12' }, 'approved', { name: 'Admin' }, { kv, base: BASE });
ok(d.already === true, 'C4 the ✅ Approvals card decided after the panel → nothing applied twice');

console.log('D. the handler: roles, scheduled function');
const mk = (role, extra) => async () => Object.assign({ ok: true, name: role + ' Demo', email: 'x@grayco-cs.com', role: 'staff', admin: false, office: false, preset: '' }, extra);
const ev = b => ({ httpMethod: 'POST', headers: {}, body: JSON.stringify(b) });
const kv2 = kvOf({ gc_store_prices: { v: 1, items: {} } });
let res = await FN._t.handle(ev({ op: 'state' }), { kv: kv2, staff: mk('pm', { preset: 'pm', position: { acts_as: 'Project Manager' } }) });
ok(res.statusCode === 403, 'D1 a PM is refused (by role)');
res = await FN._t.handle(ev({ op: 'links', pid: 'P0001', links: { homedepot: { url: 'https://www.homedepot.com/p/x/123456' }, lowes: { id: '5550001' } } }), { kv: kv2, staff: mk('est', { preset: 'estimator' }) });
ok(res.statusCode === 200 && kv2.st.gc_store_prices.items.P0001.links.homedepot.url === 'https://www.homedepot.com/p/x/123456' && kv2.st.gc_store_prices.items.P0001.links.lowes.id === '5550001', 'D2 an estimator pastes a Home Depot link + a Lowe\'s item #', JSON.parse(res.body));
res = await FN._t.handle(ev({ op: 'links', pid: 'P0001', links: { homedepot: { url: 'https://www.lowes.com/pd/x' } } }), { kv: kv2, staff: mk('est', { preset: 'estimator' }) });
ok(res.statusCode === 400 && /not a Home Depot page/.test(JSON.parse(res.body).error), 'D3 a Lowe\'s link in the Home Depot box is refused');
res = await FN._t.handle(ev({ op: 'decide', approve: true }), { kv: kv2, staff: mk('est', { preset: 'estimator' }) });
ok(res.statusCode === 403, 'D4 an estimator cannot approve price changes (admins only)');
res = await FN._t.handle(ev({ op: 'account', key: 'abc', connected: true }), { kv: kv2, staff: mk('office', { office: true, preset: 'office' }) });
ok(res.statusCode === 200 && kv2.st.gc_store_prices.accounts.abc.connected === true, 'D5 the office marks a supplier account connected (no password)');
res = await FN._t.handle(ev({ op: 'account', key: 'abc', connected: false }), { kv: kv2, staff: mk('est', { preset: 'estimator' }) });
ok(res.statusCode === 403, 'D6 an estimator cannot mark accounts');
res = await FN._t.handle({ httpMethod: 'POST', headers: {}, body: '{}' }, { kv: kv2, staff: async () => ({ ok: false, statusCode: 401, error: 'Sign in' }) });
ok(res.statusCode === 401, 'D7 not signed in → 401 (a sub / customer token is not on the staff list)');
const toml = fs.readFileSync(ROOT + '/netlify.toml', 'utf8');
const m = /\[functions\."store-prices-scheduled"\]\s*\n\s*schedule\s*=\s*"(\d+) (\d+) 1 \* \*"/.exec(toml);
ok(!!m && +m[2] >= 9 && +m[2] <= 12 && !/\[functions\."store-prices"\]\s*\n\s*schedule/.test(toml), 'D8 netlify.toml: store-prices-scheduled runs on the 1st of the month, early morning Central (UTC ' + (m && m[2] + ':' + m[1]) + '); the staff function is not scheduled');
const kv3 = kvOf({ gc_store_prices: { v: 1, items: { P0001: { name: 'Sample Faucet', links: { homedepot: { url: 'https://www.homedepot.com/p/sample-faucet/999000111' } }, prices: { homedepot: { price: 85, date: '2026-11-01' } } } } }, priceEdits: {}, customProducts: [], gc_price_hist: {} });
const heldLog = [];
const autoOff = { isOn: async () => false, held: async (k, n) => { heldLog.push([k, n]); return { held: k, would: n }; } };
res = await FNS._t.handle({ body: JSON.stringify({ next_run: '2026-12-01T10:23:00Z' }) }, { kv: kv3, fetchPage, sleep, base: BASE, auto: autoOff, addCard: async () => ({ ok: true }) });
ok(JSON.parse(res.body).held === 'store_prices_monthly' && heldLog[0][1] === 1 && kv3.writes.length === 0 && require(ROOT + '/netlify/functions/_lib/automations.js').valueOf({}, 'store_prices_monthly') === true, 'D9a ⚡ Automations "Monthly supplier prices" (ON by default, owner said yes): switched OFF → nothing read or written, "held: would have done 1"');
res = await FNS._t.handle({ body: JSON.stringify({ next_run: '2026-12-01T10:23:00Z' }) }, { kv: kv3, fetchPage, sleep, base: BASE, auto: { isOn: async () => true }, addCard: async () => ({ ok: true }) });
ok(res.statusCode === 200 && JSON.parse(res.body).auto === 1 && kv3.st.priceEdits.P0001 === 89.98, 'D9 the scheduled function runs the month\'s check');
ok(!/setInterval|setTimeout\([^)]*fetch/.test(fs.readFileSync(ROOT + '/storeprices-ui.js', 'utf8').replace(/setTimeout\(f, 50\)/, '')), 'D10 the page has no timer that talks to the cloud');

console.log('E. choices: add from a link (lighting), customer vs staff shape, SW colors, cabinets, model match');
const kv4 = kvOf({ gc_store_prices: { v: 1, items: {} }, gc_choice_catalog: {} });
let a = await L.addFromLink({ url: 'https://www.lampsplus.com/products/sample-vanity-bar', cat: 'lighting', kind: 'Vanity / bath bars', tier: 'Mid' }, { name: 'Est Demo' }, { kv: kv4, fetchPage, now: NOW });
const opt = a.option;
ok(a.ok && opt.name === 'Sample 4-Light Vanity Bar in Matte Black' && /vanity-bar\.jpg$/.test(opt.image) && /Width: 30 in/.test(opt.spec) && opt.model === 'SL-4VB-MB' && a.price.price === 119.95 && a.price.tag === 'Lamps Plus 12/1', 'E1 lighting "Add from a link": name, image, specs, model, price 119.95 "Lamps Plus 12/1"', a);
let C = CH.catalog(kv4.st.gc_choice_catalog);
const stf = CH.staff(C, kv4.st.gc_store_prices, 'lighting')[0];
const so = stf.lines.find(l => l.tier === 'Mid').options[0];
ok(so.price && so.price.price === 119.95 && so.price.tag === 'Lamps Plus 12/1', 'E2 staff shape: the option carries price + source + date', so);
const cus = JSON.stringify(CH.customer(C));
const keysOf = (o, acc = new Set()) => { if (Array.isArray(o)) o.forEach(x => keysOf(x, acc)); else if (o && typeof o === 'object') Object.keys(o).forEach(k => { acc.add(k); keysOf(o[k], acc); }); return acc; };
const ck = [...keysOf(CH.customer(C))];
ok(!ck.some(k => /price|msrp|cost|quote|account|tag|source/i.test(k)) && !/119\.95/.test(cus) && /Sample 4-Light Vanity Bar/.test(cus), 'E3 customer shape: the same options with NO price / msrp / cost / quote fields');
ok(CH.customer(C, 'roofing')[0].lines.some(l => l.maker === 'GAF' && l.options.some(o => o.name === 'Charcoal')) && CH.CATEGORIES.length === 13 && CH.CATEGORIES.map(c => c.key).join() === 'paint,tile,flooring,countertops,cabinets,hardware,plumbing,lighting,doors_trim,roofing,siding,gutters,windows', 'E4 every finish category (paint … windows); roofing lines with colors');
ok(CH.staff(C, {}, 'plumbing')[0].lines.length === 0 && CH.staff(C, {}, 'lighting')[0].lines.length === 1, 'E5 lighting / plumbing start empty (no invented items) — only what was added from a real page');
a = await L.addFromLink({ url: 'https://www.homedepot.com/p/sample-blocked/999000222', cat: 'plumbing' }, {}, { kv: kv4, fetchPage, now: NOW });
ok(!a.ok && a.status === 'blocked', 'E6 a blocked page cannot be added (nothing invented)');
let sw = await L.swColor({ number: 'SW 9999' }, { kv: kv4, fetchJson: async () => ({ status: 200, json: JSON.parse(fx('sw_color.json')) }) });
ok(sw.ok && sw.color.name === 'Sample Test White' && sw.color.number === 'SW9999' && sw.color.hex === '#F1F0EA' && sw.color.family === 'White', 'E7 SW color lookup → name / number / hex / family', sw);
sw = await L.swColor({ number: '9999' }, { kv: kv4, fetchJson: async () => { throw new Error('no second request'); } });
ok(sw.ok && sw.cached, 'E8 a looked-up color is kept (no second request)');
const swf = JSON.parse(fs.readFileSync(ROOT + '/choices-sw-colors.json', 'utf8'));
ok(swf.colors.length > 1000 && swf.colors.every(c => Object.keys(c).join() === 'name,number,hex,family' && /^#[0-9A-F]{6}$/.test(c.hex)) && /MIT/.test(swf.source), 'E9 the SW color library file: name / number / hex / family only, source noted');
/* cabinets */
const kv5 = kvOf({ gc_store_prices: { v: 1, items: { 'cab:sample-shaker:white:W3030': { links: {}, prices: { lilyann: { price: 212.5, date: '2026-12-01', status: 'ok' } } }, 'cab:sample-shaker:*:B24': { links: {}, prices: { lilyann: { status: 'login', tried: '2026-12-01' } } } } }, gc_choice_catalog: { lines: [{ id: 'sample-shaker', cat: 'cabinets', kind: 'RTA', maker: 'Lily Ann Cabinets', name: 'Sample Shaker', options: [{ name: 'White' }] }] } });
C = CH.catalog(kv5.st.gc_choice_catalog);
let ps = CH.priceSkus(C, kv5.st.gc_store_prices, 'sample-shaker', 'White', [{ sku: 'W3030', qty: 2 }, { sku: 'B24' }, 'SB36']);
ok(ps.rows[0].ext === 425 && ps.rows[0].tag === 'Lily Ann 12/1' && ps.rows[1].priceNeeded === 'account needed' && ps.rows[2].priceNeeded === 'price needed' && ps.total === 425 && ps.complete === false && ps.missing.join() === 'B24,SB36', 'E10 cabinet SKU pricer: W3030 ×2 = 425 (Lily Ann 12/1); B24 account needed; SB36 price needed — never estimated', ps);
ps = CH.priceSkus(CH.catalog({}), {}, 'cabinet-shop-custom-cabinets-shop-quote', 'Maple', ['B24']);
ok(ps.rows[0].priceNeeded === 'custom quote needed' && ps.total === 0, 'E11 custom cabinets: "custom quote needed"');
const q = await L.setQuote({ pid: 'cab:cabinet-shop-custom-cabinets-shop-quote:maple:B24', price: '389', shop: 'Sample Cabinet Shop', date: '2026-12-03' }, { name: 'Est Demo' }, { kv: kv5, base: BASE });
ps = CH.priceSkus(CH.catalog({}), kv5.st.gc_store_prices, 'cabinet-shop-custom-cabinets-shop-quote', 'Maple', ['B24']);
ok(q.ok && ps.rows[0].each === 389 && ps.rows[0].tag === 'Sample Cabinet Shop 12/3' && kv5.st.gc_store_prices.log[0].what === 'quote', 'E12 a shop quote → the price log (source = shop name + date) and the SKU is priced', ps);
/* model # match: a Delta option borrows the HD buy price of the same model; its MSRP stays separate */
const pr = { items: { P0001: { model: 'SMP-100-CH', prices: { homedepot: { price: 89.98, date: '2026-12-01' } } }, 'ch:delta-sample--smp': { model: 'SMP-100-CH', prices: { delta: { price: 250, date: '2026-12-01' } } } } };
C = CH.catalog({ lines: [{ id: 'delta-sample', cat: 'plumbing', kind: 'Faucets — kitchen', maker: 'Delta', name: 'Sample collection', source: 'delta', options: [{ id: 'delta-sample--smp', name: 'Sample faucet', finish: 'Chrome', model: 'SMP-100-CH' }] }] });
const dopt = CH.staff(C, pr, 'plumbing')[0].lines[0].options[0];
ok(dopt.price.price === 89.98 && dopt.price.tag === 'HD 12/1' && dopt.msrp.price === 250 && dopt.msrp.tag === 'MSRP (Delta) 12/1', 'E13 Delta option: buy price from Home Depot by model # (HD 12/1), MSRP (Delta) shown apart', dopt);

console.log('F. supplier accounts → office / admin To-Do');
const users = [{ name: 'Admin Demo', email: 'admin@grayco-cs.com', role: 'Admin', active: true }, { name: 'Office Demo', email: 'office1@grayco-cs.com', role: 'Office Manager', active: true },
  { name: 'PM Demo', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }, { name: 'Est Demo', email: 'est@grayco-cs.com', role: 'Estimator', active: true }];
let t = CH.accountTodos([{ id: 'other', label: 'keep me' }], {}, users, '2026-12-15T12:00:00Z');
const need = CH.SUPPLIER_ACCOUNTS.filter(x => x.needed);
const mine = t.list.filter(x => /^SUPACCT_/.test(x.id));
ok(mine.length === need.length && need.length >= 14 && mine.every(x => x.assignees.join() === 'admin@grayco-cs.com,office1@grayco-cs.com' && /^🏪 Supplier accounts to set up: /.test(x.label) && !x.done), 'F1 one "🏪 Supplier accounts to set up" To-Do per needed account, for the admin + office only (not the PM / estimator)', mine[0]);
ok(!CH.SUPPLIER_ACCOUNTS.filter(x => !x.needed).some(x => t.list.some(y => y.id === 'SUPACCT_' + x.key)) && /Ferguson/.test(CH.SUPPLIER_ACCOUNTS.find(x => x.key === 'delta').note), 'F2 Delta / Kohler / Moen: no account to-do ("buy through Ferguson / HD / Lowe\'s")');
const t2 = CH.accountTodos(t.list, {}, users);
ok(t2.changed === 0 && t2.list.length === t.list.length && t.list[0].label === 'keep me', 'F3 never duplicated; other To-Dos untouched');
const t3 = CH.accountTodos(t2.list, { abc: { connected: true } }, users);
const abc = t3.list.find(x => x.id === 'SUPACCT_abc');
ok(t3.changed === 1 && abc.done === true && abc.autoDone === true && t3.list.length === t.list.length, 'F4 marking ABC connected ticks its To-Do (kept, not deleted)');
const t4 = CH.accountTodos(t3.list, { abc: { connected: false } }, users);
ok(t4.list.find(x => x.id === 'SUPACCT_abc').done === false, 'F5 un-marked → the To-Do opens again');
ok(CH.SUPPLIER_ACCOUNTS.every(x => /^https:\/\//.test(x.url) && (!x.needed || (/^[A-Z0-9_]+$/.test(x.env) && x.steps.length === 3 && /company e-mail/.test(x.steps[0])))) && !/password\s*[:=]/i.test(fs.readFileSync(ROOT + '/choices-catalog.js', 'utf8')), 'F6 each account: sign-up link, what it unlocks, steps (company e-mail → Mark connected → env name); no credentials in code');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
