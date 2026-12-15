// test_ELECCALC_fn.mjs [build-dir] — patch ELECCALC: the pure electrical takeoff (eleccalc-core.js), the jurisdiction code profiles
// (codeprofiles-core.js), the monthly code-page watch (netlify/functions/code-watch-scheduled.js) and 📘 code-ask (netlify/functions/code-ask.js).
// Made-up house / jobs / pages / people only; the AI, the database and every web page are stubbed — nothing leaves this computer.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); } };
const E = require(path.join(BUILD, 'eleccalc-core.js'));
const CP = require(path.join(BUILD, 'codeprofiles-core.js'));
const clone = o => JSON.parse(JSON.stringify(o));

/* ── a made-up 3-bed house (device counts as if counted on a plan; feet from the plan corner) ── */
const HOUSE = {
  jobType: 'residential', wiring: 'NM', ceilingFt: 9, serviceAmps: 200, panel: { x: 0, y: 0 },
  rooms: [
    { name: 'Bedroom 1', type: 'bedroom', x: 0, y: 20, w: 12, l: 12, devices: { recep: 5, switch1: 1, light: 1, smoke: 1 } },
    { name: 'Bedroom 2', type: 'bedroom', x: 12, y: 20, w: 11, l: 12, devices: { recep: 4, switch1: 1, fan: 1, smoke: 1 } },
    { name: 'Bedroom 3', type: 'bedroom', x: 23, y: 20, w: 11, l: 11, devices: { recep: 4, switch1: 1, light: 1, smoke: 1 } },
    { name: 'Hall', type: 'hall', x: 0, y: 16, w: 34, l: 4, devices: { recep: 1, switch3: 2, light: 3, smokeco: 1 } },
    { name: 'Living', type: 'living', x: 0, y: 0, w: 18, l: 16, devices: { recep: 8, switch1: 2, dimmer: 1, light: 4, fan: 1 } },
    { name: 'Kitchen', type: 'kitchen', x: 18, y: 0, w: 14, l: 12, devices: { recep: 6, switch1: 2, light: 6 } },
    { name: 'Bath 1', type: 'bath', x: 34, y: 20, w: 8, l: 6, devices: { recep: 1, switch1: 2, light: 1, bathfan: 1 } },
    { name: 'Bath 2', type: 'bath', x: 34, y: 14, w: 8, l: 6, devices: { recep: 1, switch1: 2, light: 1, bathfan: 1 } },
    { name: 'Laundry', type: 'laundry', x: 32, y: 0, w: 6, l: 8, devices: { recep: 1, switch1: 1, light: 1 } },
    { name: 'Garage', type: 'garage', x: 42, y: 0, w: 22, l: 22, devices: { recep: 3, switch1: 1, light: 2 } },
    { name: 'Porch', type: 'outdoor', x: 0, y: -6, w: 10, l: 6, devices: { wp: 2, switch1: 1, light: 2 } }
  ],
  appliances: [{ kind: 'range', room: 'Kitchen' }, { kind: 'dryer', room: 'Laundry' }, { kind: 'waterHeater', room: 'Garage' }, { kind: 'dishwasher', room: 'Kitchen' },
    { kind: 'disposal', room: 'Kitchen' }, { kind: 'microwave', room: 'Kitchen' }, { kind: 'hvac', room: 'Garage' }, { kind: 'ev', room: 'Garage', amps: 40 }],
  boxChecks: [{ name: 'Kitchen 1-gang, 3 cables in', volume: 18, gauge: 12, cables2: 3, devices: 1 }]
};
const line = (r, rx) => r.lines.find(l => rx.test(l.item));
const lines = (r, rx) => r.lines.filter(l => rx.test(l.item));

console.log('A. the electrical takeoff (a made-up 3-bed house)');
let r = E.compute(HOUSE, {});
const gen = r.circuits.filter(c => c.kind === 'recep');
ok(gen.length >= 2 && gen.every(c => c.recep <= 10) && gen[0].recep === 10 && /max 10 receptacles per 20 A/.test(gen[0].rules.join(' ')), 'general receptacles grouped by the setting: max 10 per 20 A (20 A × 120 V × 80 % ÷ 180 VA), rule shown', gen.map(c => c.recep));
let r15 = E.compute(Object.assign(clone(HOUSE), { settings: { generalRecepAmps: 15 } }), {});
ok(r15.circuits.filter(c => c.kind === 'recep').every(c => c.recep <= 8 && c.amps === 15 && c.wire === '14/2'), 'setting 15 A → max 8 per circuit, 14/2 wire');
ok(r.circuits.filter(c => c.kind === 'sa').length === 2 && r.circuits.filter(c => c.kind === 'sa').every(c => c.amps === 20), 'kitchen: 2 small-appliance 20 A circuits (NEC 210.11(C)(1))');
ok(r.circuits.filter(c => c.kind === 'light').every(c => c.lights <= 14 && c.amps === 15), 'lighting circuits ≤ 14 lights per 15 A (15 × 120 × 80 % ÷ 100 VA)');
/* wire per gauge = runs + drops + waste, checked by hand on one room */
const ONE = { ceilingFt: 9, serviceAmps: 100, rooms: [{ name: 'Bed', type: 'bedroom', w: 12, l: 12, homeRunFt: 30, devices: { recep: 4 } }] };
const r1 = E.compute(ONE, {}), raw = 30 + 3 + 48 * 3 / 4 * 1.15 + 7 * (9 - 16 / 12) + 4 * 2 * 1;
const w12 = line(r1, /^12\/2 NM-B/);
ok(w12 && Math.abs(r1.wire['12/2'] - raw) < 0.01 && w12.qty === Math.ceil(raw * 1.1), 'one room by hand: home run 30 + panel 3 + perimeter 48 × 3/4 × 1.15 + 7 drops × 7.67 + make-up 8 = ' + raw.toFixed(1) + ' ft, +10 % → ' + Math.ceil(raw * 1.1), [r1.wire, w12 && w12.qty]);
ok(/home runs \+ device-to-device \+ drops \+ make-up/.test(w12.rule) && /10 % waste/.test(w12.rule), 'the wire line shows its rule');
ok(['14/2', '14/3', '12/2', '10/2', '10/3', '6/3', '6/2'].every(k => r.wire[k] > 0), 'wire by gauge / type: 14/2, 14/3 (3-way travelers + smoke interconnect), 12/2, 10/2, 10/3, 6/3, 6/2', Object.keys(r.wire));
/* dedicated circuits */
const C = k => r.circuits.find(c => c.label.startsWith(k));
ok(C('Range').amps === 50 && C('Range').poles === 2 && C('Range').wire === '6/3', 'range: 50 A double-pole, 6/3');
ok(C('Dryer').amps === 30 && C('Dryer').wire === '10/3' && C('Water heater').wire === '10/2' && C('Water heater').poles === 2, 'dryer 30 A 10/3; water heater 30 A 2-pole 10/2');
ok(C('EV charger').amps === 50 && C('EV charger').wire === '6/2' && /125 %/.test(C('EV charger').rules[0]), 'EV charger 40 A × 125 % → 50 A breaker, 6/2 (NEC 625.40)');
ok(!C('HVAC') && r.needsInfo.some(n => /HVAC/.test(n.item) && /nameplate/i.test(n.why)), 'HVAC without a nameplate → Needs info (no guessed breaker)');
ok(C('Dishwasher').breaker === 'Single-pole 20 A dual-function (AFCI/GFCI) breaker', 'dishwasher in the kitchen: AFCI + GFCI (210.8(D)) → dual-function breaker', C('Dishwasher').breaker);
/* AFCI / GFCI where the settings / code say */
ok(r.circuits.filter(c => c.rooms.some(x => /Bedroom/.test(x))).every(c => c.afci), 'bedroom circuits are AFCI');
ok(!C('Bath 1').afci && C('Bath 1').gfci && line(r, /^20 A GFCI receptacle$/).qty === 6, 'bath: GFCI receptacle, not AFCI (model); GFCI receptacle first on each protected circuit: kitchen 2 + baths 2 + laundry + garage = 6', line(r, /^20 A GFCI receptacle$/));
const rb = E.compute(Object.assign(clone(HOUSE), { settings: { gfciMethod: 'breaker' } }), {});
ok(!line(rb, /^20 A GFCI receptacle$/) && line(rb, /dual-function/).qty >= 3, 'setting "GFCI by breaker" → no GFCI receptacles; kitchen / laundry circuits get dual-function breakers');
/* box fill */
const bf = line(r, /^OVERFILLED: Kitchen 1-gang, 3 cables in/);
ok(bf && /6 insulated \+ 1 \(all grounds\) \+ 2/.test(bf.rule) && /20\.3 of 18 cu in/.test(bf.rule), 'box fill (NEC 314.16(B)): 3 × 12/2 + a device in 18 cu in = 9 × 2.25 = 20.25 → OVERFILLED', bf);
ok(r.boxFill.filter(b => !/Kitchen 1-gang/.test(b.label)).every(b => b.ok), 'the boxes the calculator chose all pass box fill');
ok(line(r, /^Fan-rated ceiling box/).qty === 2 && line(r, /^Weatherproof box/).qty === 2 && line(r, /^3-gang box/).qty === 1, 'boxes: fan-rated × 2, weatherproof × 2, a 3-gang for the living room switches');
ok(line(r, /^Weatherproof in-use cover/).qty === 2 && line(r, /^Duplex cover plate/).qty > 0, 'plates: in-use covers outdoors (406.9(B)(1)), duplex plates');
/* breakers + panel */
const spaces = line(r, /^Panel spaces needed/);
ok(spaces && /double-pole 2/.test(spaces.rule) && spaces.qty === Math.ceil(r.totals.spaces * 1.2), 'panel spaces = poles + 20 % spare (setting)', spaces);
ok(line(r, /^Double-pole 50 A breaker/).qty === 2 && line(r, /^Single-pole 15 A AFCI breaker/).qty >= 2, 'breakers by type: 2 × double-pole 50 A, AFCI 15 A …');
ok(line(r, /^NM staples/) && /334\.30/.test(line(r, /^NM staples/).rule) && line(r, /^Wire nuts/).qty > 0, 'staples / wire nuts by count rules (settings shown)');
ok(line(r, /^Electrical rough-in/).status === 'sub-needed', 'labor stays "Sub needed"');
ok(r.lines.some(l => l.group === 'Needs info' && /Load calculation/.test(l.item)), 'load calculation → Needs info (not done here)');
/* missing panel location */
const np = clone(HOUSE); delete np.panel;
const rn = E.compute(np, {});
ok(rn.needsInfo.filter(n => /^Home run length/.test(n.item)).length === rn.circuits.length && rn.needsInfo.every(n => !/Home run/.test(n.item) || /panel location/.test(n.why)), 'no panel location → a Needs info line for each home run (never a guess)', rn.needsInfo.length);
const nc = clone(ONE); delete nc.ceilingFt; ok(E.compute(nc, {}).needsInfo.some(n => n.item === 'Ceiling height'), 'no ceiling height → Needs info');
/* prices only from the CRM's sources */
ok(r.lines.every(l => !l.price && !l.total), 'no price list → no line has a price (never invented)');
const PR = [{ name: '12/2 NM-B Romex 250ft', cost: 85.5, src: 'Products' }, { name: '20A AFCI Breaker', cost: 38.5, src: 'Rate Book' }, { name: 'Sample unrelated item', cost: 3, src: 'Products' }];
const rp = E.compute(HOUSE, { prices: PR });
const p12 = line(rp, /^12\/2 NM-B/), pAf = line(rp, /^Single-pole 20 A AFCI breaker/);
ok(p12.price && p12.price.total === Math.ceil(p12.qty / 250) * 85.5 && /250 ft roll/.test(p12.price.per), '12/2 priced from the Products list by rolls of 250 ft', p12.price);
ok(pAf.price && pAf.price.src === 'Rate Book' && pAf.total === pAf.qty * 38.5, 'AFCI breaker priced from the Rate Book');
ok(line(rp, /^14\/2 NM-B/).priceNeeded && !line(rp, /^Single-pole 20 A breaker$/).price, 'no matching item → "price needed" (a plain breaker never takes the AFCI price)');

console.log('B. jurisdiction code profiles');
let p = CP.resolve({ address: '100 Sample Rd, Germantown, TN 38138' });
ok(p.pick.id === 'ci-germantown' && p.chain.map(l => l.id).join('>') === 'ci-germantown>co-shelby>st-tn', 'a Germantown address → city → Shelby County → Tennessee');
ok(CP.resolve({ address: '9 Sample Dr, West Memphis, AR 72301' }).pick.id === 'ci-westmemphis' && CP.resolve({ address: '9 Sample Dr, Memphis, TN 38117' }).pick.id === 'ci-memphis', 'West Memphis AR is not Memphis TN');
ok(CP.resolve({ county: 'DeSoto', state: 'MS', address: 'Rural route 4' }).pick.id === 'co-desoto', 'the job county picks the profile when no city matches');
ok(CP.resolve({ address: '1 Sample St, Nowhere, KY' }).pick.id === 'fallback', 'unlisted place → the fallback profile');
ok(CP.resolve({ address: 'x, Bartlett, TN', type: 'Commercial TI' }).buildingCode === 'IBC' && CP.resolve({ address: 'x, Bartlett, TN', type: 'Residential remodel' }).buildingCode === 'IRC', 'commercial job → IBC, residential → IRC');
const ru = CP.rule(p, 'elec.afciRooms');
ok(!ru.confirmed && ru.label === 'NEC 210.12 — model code — confirm with Germantown', 'unconfirmed value: model base, labeled "model code — confirm with Germantown"', ru.label);
const rG = E.compute(HOUSE, { code: k => CP.rule(p, k) });
ok(/confirm with Germantown/.test(line(rG, /AFCI breaker/).rule), 'the calculator line carries the "confirm with Germantown" label');
ok(CP.ownerQuestions({}).length === CP.BASE_LAYERS.length - 1 && /Which code editions does Shelby County enforce/.test(CP.ownerQuestions({}).map(q => q.q).join('|')), 'one owner setup question per jurisdiction (with a link to check)');
ok(CP.BASE_LAYERS.every(l => !Object.keys(l.editions).length && !Object.keys(l.rules).length && !Object.keys(l.law).length), 'no edition / amendment / law value filled from memory');
/* a confirmed amendment changes the result */
let store = CP.setValue({}, 'ci-bartlett', 'rules', 'elec.afciRooms', { value: CP.RULES['elec.afciRooms'].base.concat(['bath', 'garage', 'outdoor']), source: 'https://example.test/bartlett-amendments', verifiedOn: '2026-12-01' }, 'Sample Admin');
const pB = CP.resolve({ address: '5 Sample Ln, Bartlett, TN' }, store);
const rB = E.compute(HOUSE, { code: k => CP.rule(pB, k) }), rM = E.compute(HOUSE, { code: k => CP.rule(p, k) });
const afc = res => res.lines.filter(l => /AFCI/.test(l.item)).reduce((a, l) => a + l.qty, 0);
ok(afc(rB) > afc(rM) && rB.circuits.find(c => c.label === 'Bath 1 receptacles').afci, 'Bartlett amendment (AFCI in baths / garage / outdoors, sourced) → more AFCI breakers than the model code', [afc(rB), afc(rM)]);
ok(/Bartlett \(city\) amendment, source https:\/\/example\.test\/bartlett-amendments, verified 2026-12-01/.test(CP.rule(pB, 'elec.afciRooms').label) && CP.rule(CP.resolve({ address: 'x, Germantown, TN' }, store), 'elec.afciRooms').confirmed === false, 'the confirmed rule names its layer + source; the neighbouring city stays unconfirmed');
/* editions by effective / permit date */
store = CP.setValue(store, 'co-shelby', 'editions', 'IRC', { edition: '2018', effective: '2020-01-01', source: 'https://example.test/shelby-2018', verifiedOn: '2026-12-01' }, 'Sample Admin');
store = CP.applyWatch(store, { hashes: {}, published: [], autoLaw: [], auto: [{ layerId: 'co-shelby', place: 'Shelby County', family: 'IRC', edition: '2024', effective: '2027-03-01', source: 'https://example.test/shelby-2024' }] }, '2026-12-15T12:00:00Z');
const old = CP.edition(CP.resolve({ address: 'x, Arlington, TN', permitDate: '2026-06-01' }, store), 'IRC');
const neu = CP.edition(CP.resolve({ address: 'x, Arlington, TN' }, store), 'IRC', { date: '2027-04-01' });
const before = CP.edition(CP.resolve({ address: 'x, Arlington, TN' }, store), 'IRC', { date: '2027-02-01' });
ok(old.edition === '2018' && neu.edition === '2024' && before.edition === '2018' && neu.layer === 'Shelby County', 'a job permitted before 3/1/2027 keeps the 2018 IRC; the switch to 2024 takes effect on its date', [old.label, neu.label, before.label]);
store.published = { IRC: { edition: 2027, source: 'https://example.test/icc' } };
ok(CP.editionWatch(store).some(w => w.place === 'Shelby County' && /newer edition published \(2027 IRC\)/.test(w.label)), 'edition watch: newer edition published — county not adopted yet');
/* contractor law reminders: only sourced rules */
const job = { address: 'x, Memphis, TN', contract: 60000, startDate: '2026-12-01' };
ok(CP.jobReminders(job, CP.resolve(job, {}), {}).length === 0, 'no sourced law rule → no job reminder (skipped, never guessed)');
const st2 = CP.setValue({}, 'st-tn', 'law', 'law.license', { value: { threshold: 25000 }, source: 'https://example.test/tn-board-fixture', verifiedOn: '2026-12-01' }, 'Sample Admin');
const rem = CP.jobReminders(job, CP.resolve(job, st2), {});
ok(rem.length === 1 && /at or above the Tennessee license threshold \(\$25,000\)/.test(rem[0].text) && rem[0].line === CP.LEGAL_LINE, 'fixture license threshold: a $60,000 contract with no license on file → reminder + the legal line', rem);
ok(CP.checklist(CP.resolve({ address: 'x, Southaven, MS', type: 'Commercial' })).some(c => /2010 ADA Standards 404/.test(c.ref)) && CP.checklist(CP.resolve({ address: 'x, Southaven, MS' })).length === 0, 'ADA & fire checklist on commercial jobs only (references, no quantities)');

console.log('C. the monthly code-page watch (fixture pages)');
const T = CP.watchTargets({});
ok(T.some(t => t.layerId === 'ci-germantown') && T.some(t => /ecfr/.test(t.url)) && T.some(t => /tn\.gov\/workforce/.test(t.url)) && T.some(t => /msboc/.test(t.url)), 'targets: city / county / state pages, contractor boards, TOSHA, eCFR, publishers');
const page = (id, html) => ({ id, url: (T.find(t => t.id === id) || {}).url, ok: true, text: html });
const G = T.find(t => t.layerId === 'ci-germantown').id, S2 = T.find(t => t.layerId === 'co-shelby').id, F = T.find(t => t.layerId === 'co-fayette').id, ICC = 'pub-icc';
let base = CP.planWatch({}, [page(G, '<p>Building codes page</p>'), page(S2, '<p>Shelby</p>'), page(F, '<p>Fayette</p>'), page(ICC, '<p>2024 International Residential Code</p>')], '2027-01-02T14:00:00Z');
ok(!base.infoCard && !base.approvalCard && base.unchanged.length === 4, 'first look = the baseline: no card');
let st0 = CP.applyWatch({}, base, '2027-01-02T14:00:00Z');
let same = CP.planWatch(st0, [page(G, '<p>Building codes page</p>'), page(S2, '<p>Shelby</p>'), page(F, '<p>Fayette</p>'), page(ICC, '<p>2024 International Residential Code</p>')], '2027-02-02T14:00:00Z');
ok(!same.infoCard && !same.approvalCard && same.changed.length === 0, 'unchanged pages → no card');
let mix = CP.planWatch(st0, [page(G, '<p>The Board of Mayor and Aldermen voted on January 9, 2027 to adopt the 2024 International Residential Code, effective March 1, 2027.</p>'), page(S2, '<p>Shelby — local amendments to the electrical code were revised this month.</p>'),
  { id: F, url: (T.find(t => t.id === F) || {}).url, ok: false, status: 'answered 403' }, page(ICC, '<p>Now available: 2027 International Residential Code and 2024 International Residential Code</p>')], '2027-02-02T14:00:00Z');
ok(mix.auto.length === 1 && mix.auto[0].layerId === 'ci-germantown' && mix.auto[0].edition === '2024' && mix.auto[0].effective === '2027-03-01', 'clear adoption page (edition + effective date) → an automatic, dated switch', mix.auto);
ok(mix.infoCard && /Germantown adopts 2024 IRC effective 2027-03-01 — updated/.test(mix.infoCard.title), 'one informational card: "Germantown adopts 2024 IRC effective 2027-03-01 — updated"', mix.infoCard && mix.infoCard.title);
ok(mix.approvalCard && mix.approvalCard.id === 'appr_codewatch_2027-02' && /Code pages changed: .*Shelby/.test(mix.approvalCard.title) && /revised/.test(mix.approvalCard.lines[0]), 'ambiguous change (amendments text) → ONE approval card for the month with link + old → new snippet', mix.approvalCard);
ok(mix.blocked.length === 1 && mix.approvalCard.couldntCheck.length === 1 && /403/.test(mix.approvalCard.couldntCheck[0]), 'blocked page → listed as "couldn\'t check"');
ok(mix.published.some(x => x.family === 'IRC' && x.edition === 2027), 'publisher page: 2027 IRC recorded in the edition watch (no action)');
const st1 = CP.applyWatch(st0, mix, '2027-02-02T14:00:00Z');
ok(CP.edition(CP.resolve({ address: 'x, Germantown, TN' }, st1), 'IRC', { date: '2027-03-02' }).edition === '2024' && !CP.edition(CP.resolve({ address: 'x, Germantown, TN' }, st1), 'IRC', { date: '2027-02-15' }).edition && st1.log.some(l => /adopted \(auto\)/.test(l.what) && /example|germantown/i.test(l.source + l.layerId)), 'applied: Germantown on 2024 IRC from 3/1/2027 (not before), logged with the source');
const amb = CP.planWatch(st0, [page(G, '<p>We adopted new codes. Effective soon.</p>')], '2027-02-02T14:00:00Z');
ok(!amb.auto.length && amb.approvalCard && !amb.infoCard, 'no clear edition / date → approval card, nothing changes automatically');
const lawPage = CP.planWatch(st0, [page(S2, '<p>Effective July 1, 2027, a contractor license is required for projects of $30,000 or more.</p>')], '2027-02-02T14:00:00Z');
ok(lawPage.autoLaw.length === 1 && lawPage.autoLaw[0].value.threshold === 30000 && lawPage.infoCard, 'law page with a clear new threshold + effective date → automatic, dated, info card');
/* the scheduled function with stubs */
const CW = require(path.join(BUILD, 'netlify/functions/code-watch-scheduled.js'));
let KV = { gc_code_profiles: st0 }, Q = [];
Object.assign(CW._t.D, { isPaused: async () => false, kvGet: async k => clone(KV[k] || null), kvCas: async (k, f) => { const v = f(clone(KV[k] || null)); if (v !== undefined) KV[k] = v; return { ok: true }; }, queue: async o => { Q.push(o); return true; }, now: () => Date.parse('2027-02-02T14:00:00Z'),
  fetch: async u => { if (u === (T.find(t => t.id === G) || {}).url) return { ok: true, status: 200, text: async () => '<p>The Board voted to adopt the 2024 International Residential Code, effective March 1, 2027.</p>' }; if (u === (T.find(t => t.id === F) || {}).url) return { ok: false, status: 403, text: async () => '' }; if (u === (T.find(t => t.id === S2) || {}).url) return { ok: true, status: 200, text: async () => '<p>Shelby amendments changed.</p>' }; throw new Error('offline'); } });
const out = await CW._t.run();
ok(Q.length === 2 && Q.every(c => c.channel === 'crm' && c.to === '' && c.meta.adminOnly && /^code_watch/.test(c.kind)) && Q.filter(c => c.kind === 'code_watch').length === 1, 'run: one info card + one approval card, CRM-only, admins, nothing sent', Q.map(c => [c.kind, c.title]));
ok(KV.gc_code_profiles.lastRun && KV.gc_code_profiles.lastRun.couldntCheck.length >= 1 && out.checked === T.length, 'every target tried once; unreachable ones listed in lastRun', out);

console.log('D. 📘 code-ask (AI and database stubbed)');
const CA = require(path.join(BUILD, 'netlify/functions/code-ask.js'));
let ASK = [], ANSWER = { ok: true, out: { answer: 'Sample answer.', citations: [{ code: 'NEC', section: '210.12', layer: 'model code', link: 'https://www.nfpa.org/', confirmed: true }], confirmLocal: 'AFCI scope', whoToCall: 'the county electrical inspector' } };
let KV2 = {}, WHO = {};
const STAFF = { 'est@example.test': { ok: true, email: 'est@example.test', role: 'staff', name: 'Sample Estimator' }, 'admin@example.test': { ok: true, email: 'admin@example.test', role: 'admin', name: 'Sample Admin' }, 'crew@example.test': { ok: true, email: 'crew@example.test', role: 'staff', name: 'Sample Crew' } };
Object.assign(CA._t.D, { auth: async ev => { const e = (ev.headers.authorization || '').replace('Bearer tok-', ''); return STAFF[e] || (e ? { ok: false, statusCode: 403, error: 'not on the staff list' } : { ok: false, statusCode: 401, error: 'sign in' }); },
  allowed: async who => who.email !== 'crew@example.test', isAdmin: who => who.role === 'admin', kvGet: async k => clone(KV2[k] || null), kvCas: async (k, f) => { const v = f(clone(KV2[k] || null)); if (v !== undefined) KV2[k] = v; return { ok: true }; },
  ai: () => ({ ready: () => true, ask: async o => { ASK.push(o); return ANSWER; } }), env: k => (k === 'CODE_ASK_DAILY_MAX' ? '8' : '') });
const call = async (email, body, method, qs) => { const res = await CA.handler({ httpMethod: method || 'POST', headers: email ? { authorization: 'Bearer tok-' + email } : {}, body: body ? JSON.stringify(body) : '', queryStringParameters: qs || {} }); return { code: res.statusCode, j: JSON.parse(res.body || '{}') }; };
let a = await call('est@example.test', { action: 'ask', question: 'Do I need AFCI breakers for a kitchen remodel?', pid: 'J1', job: { name: 'Sample kitchen', address: '22 Sample Cv, Germantown, TN 38138', type: 'Residential remodel' } });
ok(a.code === 200 && /Place: Germantown, TN/.test(ASK[0].content[0].text) && /Germantown city → Shelby County county → Tennessee state/.test(ASK[0].content[0].text) && !ASK[0].model, 'the question goes with the Germantown profile (city → county → state); no model named', ASK[0] && ASK[0].content[0].text.slice(0, 200));
ok(a.j.answer.trade === 'electrical' && a.j.answer.lines.some(l => l === 'model code — confirm with Germantown inspector where a value is not confirmed for this place'), 'unconfirmed county → "model code — confirm with Germantown inspector" line', a.j.answer.lines);
ok(a.j.answer.citations[0].confirmed === false && a.j.answer.citations[0].layer === 'model code', 'the AI said "confirmed" but the profile has nothing confirmed → shown as model code');
ok(/RESIDENTIAL job: use IRC/.test(ASK[0].system) && /NEVER invent a section number/.test(ASK[0].system), 'residential → IRC; never invent section numbers');
a = await call('est@example.test', { action: 'ask', question: 'What size header do I need?', job: { address: '1 Sample Way, Olive Branch, MS', type: 'Commercial retail' } });
ok(/COMMERCIAL job: use IBC/.test(ASK[1].system) && /Olive Branch/.test(ASK[1].content[0].text), 'commercial job → IBC in the prompt');
a = await call('est@example.test', { action: 'ask', question: 'How far can a shower drain trap arm be from the vent?', job: { address: '1 Sample, Bartlett, TN' } });
ok(a.j.answer.trade === 'plumbing' && /IPC, UPC/.test(ASK[2].content[0].text), 'plumbing question → Plumbing, IPC / UPC in the prompt');
a = await call('est@example.test', { action: 'ask', question: 'Minimum clearance for a heat pump condenser and the return air duct size?', job: { address: '1 Sample, Lakeland, TN' } });
ok(a.j.answer.trade === 'mechanical' && /IMC/.test(ASK[3].content[0].text), 'HVAC question → HVAC / mechanical, IMC');
a = await call('est@example.test', { action: 'ask', question: 'When do we need fall protection on a roof?', layerId: 'co-tipton' });
ok(a.j.answer.trade === 'osha' && a.j.answer.lines.includes(CP.SAFETY_LINE) && /29 CFR 1926/.test(ASK[4].content[0].text) && /TOSHA/.test(ASK[4].content[0].text), 'OSHA question → safety line, 29 CFR 1926 + TOSHA note');
a = await call('est@example.test', { action: 'ask', question: 'How many air movers and dehus for a category 2 water loss?', layerId: 'co-desoto' });
ok(a.j.answer.trade === 'mitigation' && /IICRC/.test(ASK[5].content[0].text) && a.j.answer.lines.includes(CP.HOWTO_LINE), 'mitigation question → IICRC (paid standard, no invented sections) + manufacturer line');
a = await call('est@example.test', { action: 'ask', question: 'What psi concrete and rebar for a garage slab in cold weather?', layerId: 'co-shelby' });
ok(a.j.answer.trade === 'concrete' && /ACI 318/.test(ASK[6].content[0].text), 'concrete question → ACI');
a = await call('est@example.test', { action: 'ask', question: 'What is the lien notice deadline for a residential job?', layerId: 'st-ms' });
ok(a.j.answer.trade === 'law' && a.j.answer.lines.includes('General information, not legal advice — check with your attorney for your situation.'), 'contractor-law question → "not legal advice" line');
a = await call('crew@example.test', { action: 'ask', question: 'Do I need AFCI here?' }); ok(a.code === 403, 'crew → 403');
a = await call('sub@example.test', { action: 'ask', question: 'Do I need AFCI here?' }); ok(a.code === 403, 'a sub / customer (not staff) → 403');
a = await call('', { action: 'ask', question: 'Do I need AFCI here?' }); ok(a.code === 401, 'no sign-in → 401');
ok(ASK.length === 8, 'the AI is asked only for allowed people', ASK.length);
let h = await call('est@example.test', null, 'GET', { history: '1', pid: 'J1' });
ok(h.j.ok && h.j.items.length === 1 && /AFCI/.test(h.j.items[0].q), 'the job keeps its Q&A history');
a = await call('est@example.test', { action: 'ask', question: 'Is a GFCI needed?' }); ok(a.code === 429 && /Daily limit/.test(a.j.error), 'rate limit: the daily cap per person (setting) → 429', a);
a = await call('est@example.test', { action: 'profile-set', layerId: 'co-shelby', kind: 'editions', key: 'IRC', value: { edition: '2021', source: 'https://example.test/s', verifiedOn: '2026-12-01' } }); ok(a.code === 403, 'only an admin edits the profiles');
a = await call('admin@example.test', { action: 'profile-set', layerId: 'co-shelby', kind: 'editions', key: 'IRC', value: { edition: '2021' } }); ok(a.code === 400, 'a value without a source + verified date is refused');
a = await call('admin@example.test', { action: 'profile-set', layerId: 'co-shelby', kind: 'editions', key: 'IRC', value: { edition: '2021', source: 'https://example.test/s', verifiedOn: '2026-12-01' } });
ok(a.code === 200 && CP.edition(CP.resolve({ address: 'x, Arlington, TN' }, KV2.gc_code_profiles), 'IRC').edition === '2021', 'admin confirms Shelby County 2021 IRC (sourced) → the profile uses it');

console.log('\nRESULT ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
