// test_PRICEUPD_fn.mjs — patch PRICEUPD: 💲 Price check, node only (the page is test_PRICEUPD.mjs).
// Owner 12/17: "Monthly price update … we will go through it and approve what we want … just stuff we use the most … keep prices for
// nails, tools and small items that are consumables once a year … PM, estimator and office notified in their To-Dos."
// Proves: no price changes without acceptance · consumables yearly, build materials monthly · the To-Do reaches the 3 roles (one shared
// item, finished for everyone) · no invented prices (only saved supplier prices; MSRP / blocked pages never count; an item the book
// lacks has no price) · tracked items are only recorded by the monthly store read · PPI stays OFF · roles by role, never a name.
// Made-up people / prices only; nothing leaves the machine.
//   NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_PRICEUPD_fn.mjs [repo]
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] && fs.existsSync(path.join(process.argv[2], 'pricecheck-core.js')) ? process.argv[2] : path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 700))); } };
const NET = []; const f0 = globalThis.fetch; globalThis.fetch = async (u) => { NET.push(String(u)); throw new Error('no network in this test'); };

const PC = require(ROOT + '/pricecheck-core.js');
const L = require(ROOT + '/netlify/functions/_lib/pricecheck.js');
const FN = require(ROOT + '/netlify/functions/price-check.js');
const FNS = require(ROOT + '/netlify/functions/price-check-scheduled.js');
const SPL = require(ROOT + '/netlify/functions/_lib/storeprices.js');
const AUTO = require(ROOT + '/netlify/functions/_lib/automations.js');
const BASE = require(ROOT + '/netlify/functions/_lib/products-base.json');
const clone = x => JSON.parse(JSON.stringify(x));

function kvOf(init){ const st = clone(init || {}); return { st, writes: [], async read(keys){ const o = {}; keys.forEach(k => { if (st[k] !== undefined) o[k] = clone(st[k]); }); return o; }, async put(k, v){ this.writes.push(k); st[k] = clone(v); return true; } }; }
function todoOf(){ const list = []; return { list, async add(t){ if (list.some(x => x.id === t.id)) return false; list.push(clone(t)); return true; }, async done(id, why, by){ let n = 0; list.forEach(t => { if (t.id === id && !t.done) { t.done = true; t.doneBy = by; n++; } }); return n; } }; }
const USERS = [
  { id: 'u1', name: 'Test Owner', email: 'owner.test@grayco-cs.com', role: 'Admin' },
  { id: 'u2', name: 'Test Estimator', email: 'est.test@grayco-cs.com', role: 'Employee', title: 'Lead Estimator' },
  { id: 'u3', name: 'Test PM', email: 'pm.test@grayco-cs.com', role: 'Employee', title: 'Project Manager' },
  { id: 'u4', name: 'Test Office', email: 'office.test@grayco-cs.com', role: 'Office Admin' },
  { id: 'u5', name: 'Test Super', email: 'super.test@grayco-cs.com', role: 'Employee', title: 'Superintendent' },
  { id: 'u6', name: 'Gone Estimator', email: 'gone.test@grayco-cs.com', role: 'Employee', title: 'Estimator', active: false }
];
const T = s => Date.parse(s);

console.log('A. the tracked list (seed)');
const B0 = PC.book(BASE, {}, []);
const seed = PC.seedList(B0, '2026-12-17T12:00:00Z');
const by = {}; seed.forEach(t => { by[t.group] = (by[t.group] || 0) + 1; });
ok(seed.length >= 40 && seed.length <= 80, 'A1 a short list: ' + seed.length + ' items (40–80)');
ok(PC.GROUPS.every(g => by[g.key] > 0) && PC.GROUPS.length === 9, 'A2 every group seeded: ' + JSON.stringify(by));
ok(seed.filter(t => t.group === 'consumables').every(t => t.cadence === 'yearly') && seed.filter(t => t.group !== 'consumables').every(t => t.cadence === 'monthly'), 'A3 cadence defaults by group: consumables yearly, build materials monthly');
const unmatched = seed.filter(t => !t.pid);
ok(seed.filter(t => t.pid).every(t => B0.byId[t.pid] && PC.norm(B0.byId[t.pid].name) === PC.norm(t.name)) && unmatched.length >= 1, 'A4 items the price book has point at that item (exact name, group categories); ' + unmatched.length + ' are not in the book');
ok(unmatched.every(t => PC.current(t, B0).price === null), 'A5 an item not in the price book has NO price (nothing invented): ' + unmatched.map(t => t.name).join(', '));
ok(PC.matchProduct('2x4x8 SPF Stud', 'roofing', B0) === null && PC.matchProduct('2x4x8 SPF Stud', 'framing', B0).id === 'P0001', 'A6 matching is by name AND category (a framing name is not matched under roofing)');

/* the world: price book with one hand edit, a custom item, a library record; store prices saved by the monthly read */
const STORE = { v: 1, items: {
  P0105: { name: '1/2 Drywall 4x8 Regular', links: { homedepot: { url: 'https://www.homedepot.com/p/1' } }, prices: { homedepot: { price: 12.10, date: '2027-03-01', status: 'ok', url: 'https://www.homedepot.com/p/1' }, lowes: { price: 12.40, date: '2027-03-01', status: 'ok' } } },
  P0001: { prices: { lowes: { price: 3.58, date: '2027-03-01', status: 'ok' } } },
  P0169: { prices: { homedepot: { price: 99, date: '2027-03-01', status: 'ok' } } },   /* not tracked (P1725 is) → never on the list */
  P0264: { prices: { kohler: { price: 410, date: '2027-03-01', status: 'ok' } } },      /* MSRP only → never a buy price */
  P0109: { prices: { homedepot: { price: 15.95, date: '2027-02-01', status: 'blocked', tried: '2027-03-01' } } },   /* last good date kept but marked blocked now */
  P0204: { prices: { homedepot: { price: 125, date: '2027-03-01', status: 'ok' } } },   /* same as the book → nothing to check */
  P0543: { prices: { homedepot: { price: 46.75, date: '2027-03-01', status: 'ok' } } }, /* consumable (framing nails) */
  P0059: { prices: { homedepot: { price: 12.45, date: '2027-01-01', status: 'ok', pendingPrice: 14.9, pendingDate: '2027-03-01' } } },  /* waiting >10% approval → still a real price */
  'trk:commercial-solid-core-wood-door-36x84-commercial': { prices: { homedepot: { price: 289, date: '2027-03-01', status: 'ok' } } }
} };
const LIB = [{ id: 'lib-drywall-reg', cat: 'Drywall', brand: 'Sample', line: '1/2 Regular', price: 11.25, priceAt: '2026-01-05T00:00:00Z', priceBy: 'Test Estimator' }];
const kv = kvOf({ users: USERS, priceEdits: { P0001: 3.40 }, customProducts: [], gc_store_prices: STORE, selectionLibrary: LIB });
const todo = todoOf();
const O = (now) => ({ kv, todo, base: BASE, now: T(now) });

let st = await L.state(O('2027-02-20T15:00:00Z'));
ok(st.ok && st.tracked.length === seed.length && kv.writes.includes(PC.KEY), 'A7 the first read seeds the list once (' + st.tracked.length + ' items) and saves it');
ok(st.tracked.find(t => t.pid === 'P0001').price === 3.40 && st.tracked.find(t => t.pid === 'P0105').price === 11.25, 'A8 today\'s price comes from the price book (a hand edit wins over the catalog)');
/* tie one item to the 📚 library record (admins / estimators) */
const pc0 = clone(kv.st[PC.KEY]); pc0.tracked.find(t => t.pid === 'P0105').libId = 'lib-drywall-reg'; kv.st[PC.KEY] = pc0;

console.log('B. building the check — real prices only, nothing changes');
const PE0 = JSON.stringify(kv.st.priceEdits), CP0 = JSON.stringify(kv.st.customProducts), LB0 = JSON.stringify(kv.st.selectionLibrary);
ok(PC.due('2027-03-01', kv.st[PC.KEY]).length === 0 && PC.due('2027-03-02', kv.st[PC.KEY]).map(c => c.id).join() === 'M:2027-03,Y:2027', 'B1 due on the 2nd (after the 1st\'s store read): March → the monthly check; the yearly one is due in January and catches up if it has not run this year');
/* the yearly one for 2027 ran in January already (made-up) */
const pc1 = clone(kv.st[PC.KEY]); pc1.cycles['Y:2027'] = { id: 'Y:2027', kind: 'yearly', state: 'done', lines: [] }; pc1.cycles['M:2027-01'] = { id: 'M:2027-01', kind: 'monthly', state: 'done', lines: [] }; pc1.cycles['M:2027-02'] = { id: 'M:2027-02', kind: 'monthly', state: 'done', lines: [] }; kv.st[PC.KEY] = pc1;
let b = await L.build(O('2027-03-02T11:17:00Z'));
const cyc = kv.st[PC.KEY].cycles['M:2027-03'];
ok(b.built.length === 1 && b.built[0].id === 'M:2027-03' && cyc && cyc.state === 'open', 'B2 March: ONE check built (monthly)', b.built);
const lines = cyc.lines, ln = k => lines.find(l => l.key === k);
ok(!lines.some(l => l.group === 'consumables') && !ln('P0543'), 'B3 consumables are NOT in the monthly check, even with a new store price (they run yearly)');
ok(ln('P0105') && ln('P0105').old === 11.25 && ln('P0105').nw === 12.10 && ln('P0105').src === 'homedepot' && ln('P0105').date === '2027-03-01' && ln('P0105').pct === 7.6, 'B4 a line: old → proposed, source, date, % (the lower of two same-day store prices)', ln('P0105'));
ok(ln('P0001') && ln('P0001').old === 3.40 && ln('P0001').nw === 3.58 && ln('P0059') && ln('P0059').nw === 14.9, 'B5 a price waiting in the store approvals (>10%) is a real price too', [ln('P0001'), ln('P0059')]);
ok(!ln('P0264') && !ln('P0109') && !ln('P0204') && !ln('P0169'), 'B6 never proposed: MSRP-only, a blocked page, the same price, an item not tracked');
const solid = ln('trk:commercial-solid-core-wood-door-36x84-commercial');
ok(solid && solid.old === null && solid.nw === 289 && solid.pct === null, 'B7 an item not in the price book: "no price" → the first real supplier price', solid);
ok(lines.length === 4 && lines.every(l => l.nw > 0 && l.src && /^\d{4}-\d\d-\d\d$/.test(l.date)), 'B8 every line has a real source and date (' + lines.length + ' lines)');
ok(JSON.stringify(kv.st.priceEdits) === PE0 && JSON.stringify(kv.st.customProducts) === CP0 && JSON.stringify(kv.st.selectionLibrary) === LB0 && !kv.st.gc_price_stamp && !kv.st.gc_price_hist, 'B9 building the check changed NO price (price book, library, stamps, log untouched)');
ok(todo.list.length === 1 && todo.list[0].id === 'PRICECHK_M_2027_03' && /^💲 Monthly price check — 4 items/.test(todo.list[0].label), 'B10 ONE To-Do: "' + (todo.list[0] || {}).label + '"');
const asg = (todo.list[0] || {}).assignees || [];
ok(['est.test@grayco-cs.com', 'pm.test@grayco-cs.com', 'office.test@grayco-cs.com'].every(e => asg.includes(e)) && !asg.includes('super.test@grayco-cs.com') && !asg.includes('owner.test@grayco-cs.com') && !asg.includes('gone.test@grayco-cs.com'), 'B11 the To-Do reaches the estimators, PMs and the office (not the super, not an inactive person)', asg);
ok(todo.list[0].shared === true && todo.list[0].link === '#pricecheck' && todo.list[0].forRoles.join() === 'estimator,pm,office', 'B12 one shared item (whoever finishes it finishes it for everyone), linked to 💲 Price check');
b = await L.build(O('2027-03-05T11:17:00Z'));
ok(b.built.length === 0 && todo.list.length === 1, 'B13 the month is built once (no second To-Do)');

console.log('C. ✅ Use / ✖ Keep old — only accepted lines change the price book');
const EST = { ok: true, role: 'Employee', peopleRole: 'Lead Estimator', name: 'Test Estimator', email: 'est.test@grayco-cs.com' };
let d = await L.decide({ cycle: 'M:2027-03', lines: { [ln('P0105').lid]: 'use', [ln('P0001').lid]: 'keep' } }, EST, O('2027-03-03T15:00:00Z'));
ok(d.ok && d.used === 1 && d.kept === 1 && d.left === 2 && !d.done, 'C1 one used, one kept, two still open', d);
ok(kv.st.priceEdits.P0105 === 12.10 && kv.st.priceEdits.P0001 === 3.40 && kv.st.priceEdits.P0059 === undefined, 'C2 the used price is in the price book; the kept one and the undecided ones are not', kv.st.priceEdits);
const stp = (kv.st.gc_price_stamp || {}).P0105 || {};
ok(stp.priceAt === '2027-03-03T15:00:00.000Z' && stp.priceBy === 'Test Estimator' && stp.src === 'homedepot', 'C3 priceAt / priceBy stamped on the price-book item', stp);
const hh = (kv.st.gc_price_hist || {}).P0105 || [];
ok(hh.length === 1 && hh[0][1] === 11.25 && hh[0][2] === 12.10 && hh[0][3] === 'check:homedepot' && kv.st.gc_price_manual.P0105 === '2027-03-03', 'C4 the price log keeps the history (old → new, source) + the manual stamp', hh);
const lib = kv.st.selectionLibrary[0];
ok(lib.price === 12.10 && lib.priceAt === '2027-03-03T15:00:00.000Z' && lib.priceBy === 'Test Estimator' && lib.priceHistory[0].price === 11.25 && lib.priceHistory[0].at === '2026-01-05T00:00:00Z', 'C5 the 📚 library record refreshes priceAt (the ⏳ 6-month chip goes away) and keeps its history', lib);
ok(!todo.list[0].done, 'C6 the To-Do stays open while lines are left');
d = await L.decide({ cycle: 'M:2027-03', all: 'use' }, { ok: true, role: 'Employee', peopleRole: 'Project Manager', name: 'Test PM' }, O('2027-03-04T15:00:00Z'));
ok(d.ok && d.used === 2 && d.done && d.ticked === 1 && todo.list[0].done === true && todo.list[0].doneBy === 'Test PM', 'C7 Use all finishes the check → the ONE To-Do is ticked for everyone', d);
ok(kv.st.priceEdits.P0059 === 14.9 && kv.st.priceEdits.P0001 === 3.40, 'C8 Use all only took the open lines (the kept one stayed kept)');
const cp = kv.st.customProducts.find(c => /solid-core/.test(c.id));
ok(cp && cp.cost === 289 && cp.priceBy === 'Test PM' && cp.priceAt && kv.st[PC.KEY].tracked.find(t => t.id === 'trk:commercial-solid-core-wood-door-36x84-commercial').pid === cp.id, 'C9 an accepted price for an item not in the book adds it to the price book (custom) with priceAt / priceBy', cp);
d = await L.decide({ cycle: 'M:2027-03', all: 'use' }, EST, O('2027-03-04T16:00:00Z'));
ok(!d.ok, 'C10 a finished check cannot be decided again');

console.log('D. cadences — build materials monthly, consumables yearly');
/* April: a new store price for drywall and for the framing nails */
kv.st.gc_store_prices.items.P0105.prices.homedepot = { price: 12.60, date: '2027-04-01', status: 'ok' }; delete kv.st.gc_store_prices.items.P0105.prices.lowes;
kv.st.gc_store_prices.items.P0543.prices.homedepot = { price: 47.25, date: '2027-04-01', status: 'ok' };
b = await L.build(O('2027-04-02T11:17:00Z'));
const apr = kv.st[PC.KEY].cycles['M:2027-04'];
ok(b.built.map(x => x.id).join() === 'M:2027-04' && apr.lines.some(l => l.key === 'P0105') && !apr.lines.some(l => l.key === 'P0543'), 'D1 April: monthly only — drywall in, framing nails (consumable) not', apr.lines.map(l => l.name));
ok(!apr.lines.some(l => l.key === 'P0001'), 'D2 a price someone kept is not proposed again until a NEW supplier price comes in');
/* next January: the monthly + the yearly consumables check, each its own To-Do */
b = await L.build(O('2028-01-02T11:17:00Z'));
const y = kv.st[PC.KEY].cycles['Y:2028'], jan = kv.st[PC.KEY].cycles['M:2028-01'];
ok(b.built.map(x => x.id).sort().join() === 'M:2028-01,Y:2028', 'D3 January: the monthly check AND the yearly consumables check', b.built);
ok(y.lines.length >= 1 && y.lines.every(l => l.group === 'consumables') && y.lines.some(l => l.key === 'P0543') && !jan.lines.some(l => l.group === 'consumables'), 'D4 the yearly check holds only consumables; the monthly holds none', [y.lines.map(l => l.name), jan.lines.map(l => l.name)]);
ok(todo.list.some(t => t.id === 'PRICECHK_Y_2028' && /^💲 Yearly consumables price check — /.test(t.label)) && todo.list.filter(t => /2028/.test(t.id)).length === (jan.lines.length ? 2 : 1), 'D5 the yearly check is a separate To-Do', todo.list.map(t => t.label));
ok(PC.due('2028-02-02', kv.st[PC.KEY]).map(c => c.id).join() === 'M:2028-02', 'D6 February: monthly only (the yearly ran in January)');
/* an item can be switched to yearly (or back) */
const NO_ITEMS = kvOf({ users: USERS, gc_store_prices: { items: {} } });
b = await L.build({ kv: NO_ITEMS, todo: todoOf(), base: BASE, now: T('2027-05-02T11:17:00Z') });
ok(b.built.length >= 1 && b.built.every(x => x.lines === 0) && !(b.todos || []).length, 'D7 no saved supplier prices → nothing proposed, no To-Do (no invented prices)', b);

console.log('E. tracked list changes — admins and estimators');
const kv2 = kvOf({ users: USERS, gc_store_prices: { items: {} } });
const call = async (who, body) => { const r = await FN._t.handle({ httpMethod: 'POST', body: JSON.stringify(body) }, { staff: async () => Object.assign({ ok: true }, who), kv: kv2, todo: todoOf(), base: BASE, now: () => T('2027-03-10T15:00:00Z') }); return { code: r.statusCode, j: JSON.parse(r.body) }; };
const W_EST = { role: 'Employee', position: { acts_as: 'Lead Estimator' }, name: 'Test Estimator' }, W_PM = { role: 'Employee', position: { acts_as: 'Project Manager' }, name: 'Test PM' },
  W_OFF = { role: 'Office Admin', office: true, name: 'Test Office' }, W_SUP = { role: 'Employee', position: { acts_as: 'Superintendent' }, name: 'Test Super' }, W_MKT = { role: 'Admin', admin: true, marketing: true, name: 'Test Marketing' }, W_ADM = { role: 'Admin', admin: true, name: 'Test Owner' };
let r = await call(W_PM, { op: 'state' });
ok(r.code === 200 && r.j.tracked.length === seed.length && r.j.canTrack === false, 'E1 a PM sees the check (cannot change the tracked list)');
ok((await call(W_OFF, { op: 'state' })).code === 200, 'E2 the office sees it');
ok((await call(W_SUP, { op: 'state' })).code === 403 && (await call(W_MKT, { op: 'state' })).code === 403, 'E3 a super and the Marketing Manager are refused (by role)');
r = await call(W_PM, { op: 'track', what: 'add', name: 'Sample Item', group: 'house' });
ok(r.code === 403, 'E4 a PM cannot add to the tracked list');
r = await call(W_EST, { op: 'track', what: 'add', name: '5/8 Drywall 4x10 Type X Fire', group: 'drywall' });
let tr = kv2.st[PC.KEY].tracked.find(t => /4x10 type x/i.test(t.name));
ok(r.code === 200 && tr && tr.pid === 'P0110' && tr.cadence === 'monthly', 'E5 an estimator adds an item; it is matched to the price book (P0110)', tr);
r = await call(W_EST, { op: 'track', what: 'add', name: 'Sample Fire Door Glass Kit', group: 'commercial' });
tr = kv2.st[PC.KEY].tracked.find(t => /glass kit/i.test(t.name));
ok(r.code === 200 && tr && !tr.pid, 'E6 an item the book does not have is added with no price');
r = await call(W_ADM, { op: 'track', what: 'remove', id: tr.id });
ok(r.code === 200 && kv2.st[PC.KEY].tracked.find(t => t.id === tr.id).removed === true, 'E7 an admin takes an item off (archived on the list, never purged)');
r = await call(W_EST, { op: 'track', what: 'cadence', id: kv2.st[PC.KEY].tracked.find(t => t.pid === 'P0110').id, cadence: 'yearly' });
ok(r.code === 200 && kv2.st[PC.KEY].tracked.find(t => t.pid === 'P0110').cadence === 'yearly', 'E8 cadence per item (yearly / monthly)');
ok((await call(W_EST, { op: 'build', kind: 'monthly' })).code === 403 && (await call(W_ADM, { op: 'build', kind: 'monthly' })).code === 200, 'E9 "Build one now" is for admins');

console.log('F. the monthly store read only RECORDS tracked items (and the scheduler / automations)');
const page = p => '<html><head><script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Sample","offers":{"@type":"Offer","price":"' + p + '","priceCurrency":"USD"}}</script></head><body></body></html>';
const kv3 = kvOf({ gc_price_check: { tracked: [{ id: 'trk:drywall-1-2', name: '1/2 Drywall 4x8 Regular', pid: 'P0105', group: 'drywall', cadence: 'monthly' }] }, priceEdits: {}, customProducts: [],
  gc_store_prices: { v: 1, items: { P0105: { links: { homedepot: { url: 'https://www.homedepot.com/p/111111' } }, prices: {} }, P0106: { links: { homedepot: { url: 'https://www.homedepot.com/p/222222' } }, prices: {} } } } });
const out = await SPL.run({ kv: kv3, now: T('2027-03-01T10:23:00Z'), base: BASE, sleep: async () => {}, addCard: async () => ({ ok: true }), fetchPage: async u => ({ status: 200, html: page(/111111/.test(u) ? '11.75' : '14.95') }) });
ok(kv3.st.priceEdits.P0105 === undefined && kv3.st.gc_store_prices.items.P0105.prices.homedepot.price === 11.75 && kv3.st.gc_store_prices.items.P0105.prices.homedepot.date === '2027-03-01', 'F1 a tracked item: the store price is recorded (source + date) but the price book does NOT change', [kv3.st.priceEdits, out]);
ok(kv3.st.priceEdits.P0106 === 14.95, 'F2 an untracked item keeps the store read\'s own rule (small change applies, as before)');
ok(AUTO.valueOf({}, 'price_check_monthly') === true && AUTO.valueOf({}, 'price_index_monthly') === false && /replaced by 💲 Price check/.test(AUTO.LIST.find(a => a.key === 'price_index_monthly').name), 'F3 ⚡ Automations: the price check ON (staff To-Do only), the PPI update OFF — "retired, replaced by 💲 Price check"');
const row = AUTO.LIST.find(a => a.key === 'price_check_monthly');
ok(row.effect === 'B' && row.group === 'staff' && !/text/i.test(row.name), 'F4 the switch is a staff-only effect (B): it changes no record and sends no text');
const kv4 = kvOf({ users: USERS, gc_store_prices: STORE });
let sr = await FNS._t.handle({}, { kv: kv4, todo: todoOf(), base: BASE, now: () => T('2027-03-02T11:17:00Z'), auto: { isOn: async () => false, held: async (k) => ({ held: k }) } });
ok(JSON.parse(sr.body).held === 'price_check_monthly' && !kv4.st[PC.KEY], 'F5 switched OFF: held, nothing built');
const td4 = todoOf();
sr = await FNS._t.handle({}, { kv: kv4, todo: td4, base: BASE, now: () => T('2027-03-02T11:17:00Z'), auto: { isOn: async () => true, held: async () => ({}) } });
ok(JSON.parse(sr.body).built.some(x => x.id === 'M:2027-03') && td4.list.length >= 1, 'F6 ON: the 2nd builds the month and its To-Do');
const toml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
ok(/\[functions\."price-check-scheduled"\]\s*\n\s*schedule = "17 11 2 \* \*"/.test(toml), 'F7 netlify.toml: the 2nd of each month (after the 1st\'s store read)');
ok(!NET.length, 'F8 no network call at all (no texts, no e-mails)', NET);

console.log('G. the page wiring + rules');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok(/<script src="pricecheck-core\.js"><\/script><script src="pricecheck-ui\.js" defer><\/script>/.test(html) && (html.match(/__GC_PATCH_PRICEUPD__/g) || []).length === 1, 'G1 index.html loads the price check once (patch PRICEUPD)');
const ui = fs.readFileSync(path.join(ROOT, 'pricecheck-ui.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'pricecheck-core.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/pricecheck.js'), 'utf8');
ok(!/\b(alert|confirm|prompt)\s*\(/.test(ui.replace(/\/\*[\s\S]*?\*\//g, '')) && !/setInterval|setTimeout\s*\([^)]*fetch/.test(ui) && !/#0f1d2f|#0b1b33|navy/i.test(ui) && !/quickbooks|\bqbo?\b/i.test(ui) && !/(claude|gpt|opus|sonnet|haiku)-?\d/i.test(ui), 'G2 no alert / confirm / prompt, no timers to the cloud, no navy, no QuickBooks wording, no model names');
const auto = fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/automations.js'), 'utf8');
const rowsJs = auto.slice(auto.indexOf('var ROWS'), auto.indexOf('];', auto.indexOf('var ROWS')));
ok(html.includes(rowsJs), 'G3 the automations list in index.html is still a word-for-word copy');

globalThis.fetch = f0;
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
