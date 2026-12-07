// test_ROOFMEASURE.mjs <build-dir> [shots-dir] — ROOFMEASURE (owner 12/7): "Roof estimate from the address — type the address, the
// CRM pulls the roof measurements, and the Roofing estimate fills itself in with your prices and your labor."
// Offline harness, made-up people / jobs / prices; the roof lookup (solar-lookup) answers with a FAKED Google Solar summary.
//   1. an estimator opens the 📐 Estimate Builder on a job: "🏠 Measure roof from address" is there; pressing it sends ONLY the address
//      (no customer name / phone / e-mail) and the card shows area, squares, facets, predominant pitch, source + "approx.";
//   2. lengths typed + waste % → "Fill roofing estimate" adds the roof lines with the right quantities and the Rate Book prices;
//      a Rate Book item with no price → "❓ … — price needed" at cost 0 (out of the total, counted); an unknown coverage → quantity needed;
//      no price or labor is made up (every cost is a Rate Book / price-list price or 0);
//   3. the same address again → no second lookup (kept); filling again replaces the roof lines;
//   4. nothing is sent: no portal request while the roof lines are not reviewed (ESTFLOW readyWhy says so); ✔ reviewed clears it;
//      the ❓ comes off once the line has a price;
//   5. no satellite data → "No satellite roof data for this address — measure on site", no lines; not switched on → said plainly;
//   6. the job page card (desk) measures from the job's address; by role: the office account sees no roof button;
//   7. phone: the job card is the simple one (no builder fill); no page errors.
import { pathToFileURL } from 'url';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = process.argv[2], shots = process.argv[3] || '';
if (!build) { console.error('usage: node test_ROOFMEASURE.mjs <dir with index.html> [shots dir]'); process.exit(2); }
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1500) : '')); } };
const sleep = H.sleep;
const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ADDR = '123 Demo Ln, Memphis, TN 38103', NODATA = '9 Nowhere Rd, Memphis, TN 38103', NOKEY = '77 Nokey St, Memphis, TN 38103';
const RATES = [
  { id: 'rr1', desc: 'Demo architectural shingles', cost: 120, unit: 'per square', cat: 'Roofing', type: 'material', supplier: 'Demo Supply' },
  { id: 'rr2', desc: 'Demo synthetic underlayment 10sq roll', cost: 95, unit: 'per roll', cat: 'Roofing', type: 'material', supplier: 'Demo Supply' },
  { id: 'rr3', desc: 'Demo starter strip 120lf', cost: 40, unit: 'per bundle', cat: 'Roofing', type: 'material', supplier: 'Demo Supply' },
  { id: 'rr4', desc: 'Demo ridge cap 33lf', cost: 55, unit: 'per bundle', cat: 'Roofing', type: 'material', supplier: 'Demo Supply' },
  { id: 'rr5', desc: 'Demo drip edge 10ft', cost: 8, unit: 'each', cat: 'Roofing', type: 'material', supplier: 'Demo Supply' },
  { id: 'rr6', desc: 'Demo ice & water shield 36in x 75ft', cost: 150, unit: 'per roll', cat: 'Roofing', type: 'material', supplier: 'Demo Supply' },
  { id: 'rr7', desc: 'Demo roofing coil nails 7200ct', cost: 65, unit: 'per box', cat: 'Roofing', type: 'material', supplier: 'Demo Supply' },
  { id: 'rr8', desc: 'Demo ridge vent 4ft', cost: 12, unit: 'each', cat: 'Roofing', type: 'material', supplier: 'Demo Supply' },
  { id: 'rr9', desc: 'Demo tear off & disposal', cost: 0, unit: 'per square', cat: 'Roofing', type: 'labor', supplier: '' },
  { id: 'rr10', desc: 'Demo roofing labor install', cost: 70, unit: 'per square', cat: 'Roofing', type: 'labor', supplier: 'GrayCo Default Rate' },
  { id: 'rr11', desc: 'Demo interior paint', cost: 0.3, unit: 'per SF', cat: 'Paint', type: 'material', supplier: 'Demo Supply' }
];
/* the faked Google Solar summary (what solar-lookup returns for { action:'roof' }) */
const FOUND = { found: true, areaSqft: 2400, groundSqft: 2150, pitch: 6, segments: 4, imageryDate: '2024-05-01', imageryQuality: 'HIGH', matched: '123 DEMO LN, MEMPHIS, TN, 38103', source: 'Google Solar API', cached: false,
  facets: [{ areaSqft: 800, pitchDeg: 26.6, rise: 6 }, { areaSqft: 800, pitchDeg: 26.6, rise: 6 }, { areaSqft: 500, pitchDeg: 33.7, rise: 8 }, { areaSqft: 300, pitchDeg: 26.6, rise: 6 }] };
const SOLAR = [];
H.onFn('solar-lookup', ({ body, method }) => {
  SOLAR.push({ method, body });
  const a = String(body && body.address || '');
  if (/Nokey/i.test(a)) return { status: 503, body: { error: 'Roof measuring is not switched on yet.', code: 'not-connected' } };
  if (/Nowhere/i.test(a)) return { found: false, why: 'no-data', cached: false };
  return Object.assign({}, FOUND, { cached: SOLAR.filter(x => x.body && x.body.address === a).length > 1 });
});
const PORTAL = []; H.onFn('portal-sign', ({ body }) => { PORTAL.push(body); return { ok: true, id: 'req1', items: [] }; });

function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Wesley Johnson', email: mail('u-wesley'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Nick Gray', email: mail('u-nick'), role: 'Admin', payType: 'owner', active: true },
    { id: 'u3', name: 'Office Demo', email: mail('u-office'), role: 'Office Admin', active: true },
    { id: 'u5', name: 'Demo Estimator', email: mail('u-sbiffle'), role: 'Estimator', active: true },
    { id: 'u4', name: 'Demo PM', email: mail('u-pm'), role: 'Project Manager', active: true }]);
  H.cset('projects', [
    { id: 'P1', po: 'PO-2001', name: 'Demo Reroof', client: 'Demo Client A', clientPhone: '9015550111', clientEmail: 'democlient@example.com', address: ADDR, type: 'Roofing', pm: 'Demo PM', status: 'Active', contract: 0, createdAt: ago(10), updatedAt: ago(1) },
    { id: 'P2', po: 'PO-2002', name: 'Demo Shed', client: 'Demo Client B', address: NODATA, type: 'Roofing', pm: 'Demo PM', status: 'Active', contract: 0, createdAt: ago(10), updatedAt: ago(1) }]);
  H.cset('__est__gc_rates_v3', JSON.stringify(RATES));
}

async function boot(who, acct, opt){
  const A = await H.computer(who, Object.assign({ build }, opt || { viewport: { width: 1440, height: 900 } }));
  const signed = await H.signIn(A, mail(acct), 20000);
  await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length >= 2 && (window._crm.users || []).length >= 5 && window._gcRoofMeasure && window._gcEST3), null, 90000);
  await sleep(6000);
  /* the CRM reloads once after the sign-in: wait until it is up again with the staff list (the role comes from it) */
  await H.waitFor(A, () => !!(window._gcEST3 && window._gcRoofMeasure && window._gcRoofMeasure.role() && window._gcEstFlow && (window._crm.users || []).length >= 5), null, 150000);
  await sleep(3000);
  ok(signed, who + ': signed in');
  return A;
}
async function openBuilder(A, pid){
  await A.ev(p => window._gcEST3.newEst(p), pid);
  return H.waitFor(A, a => { const e = document.getElementById('ej-address'); return !!(document.getElementById('est-lines') && e && e.value === a && typeof rates !== 'undefined' && rates.some(r => /Demo architectural/.test(r.desc))); }, ADDR, 45000);
}
const panel = A => A.ev(() => { const p = document.getElementById('gc-roofm-panel'); return p ? p.innerText : ''; });
const roofLines = A => A.ev(() => lines.filter(l => l.roofm).map(l => ({ desc: l.desc, qty: l.qty, cost: l.cost, type: l.type, part: l.roofm.part, need: l.roofm.need, rev: l.roofm.reviewed, unpriced: !!l.unpriced })));
const click = (A, sel) => A.ev(s => { const b = document.querySelector(s); if (!b) return false; b.click(); return true; }, sel);
const setVal = (A, sel, v) => A.ev(([s, v]) => { const i = document.querySelector(s); if (!i) return false; i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [sel, v]);

world();
console.log('== 1–5. the estimator in the 📐 Estimate Builder');
const A = await boot('estimator', 'u-sbiffle');
try {
  ok(await openBuilder(A, 'P1'), 'the builder opens on the job with its address');
  ok(await H.waitFor(A, () => !!document.querySelector('#gc-roofm-panel [data-rm="measure"]'), null, 8000), 'the builder shows "🏠 Measure roof from address"');
  await click(A, '#gc-roofm-panel [data-rm="measure"]');
  const card = await H.waitFor(A, () => { const p = document.getElementById('gc-roofm-panel'); return p && /squares/.test(p.innerText) && p.querySelector('[data-rm="fill"]') ? p.innerText : ''; }, null, 15000);
  ok(SOLAR.length === 1 && SOLAR[0].method === 'POST' && SOLAR[0].body.action === 'roof' && SOLAR[0].body.address === ADDR, 'one lookup, server-side, with the address', SOLAR);
  const sent = JSON.stringify(SOLAR);
  ok(Object.keys(SOLAR[0].body).sort().join(',') === 'action,address' && !/Demo Client|9015550111|democlient@/.test(sent), 'no customer contact in the lookup (only the address)', SOLAR[0].body);
  ok(/2,400 sq ft/.test(card) && /24 squares/.test(card) && /6\/12/.test(card) && /4 facets/.test(card), 'the card: area, squares, predominant pitch, facets', card.slice(0, 400));
  ok(/800 sq ft @ 6\/12/.test(card) && /500 sq ft @ 8\/12/.test(card), 'each facet\'s pitch is shown');
  ok(/Google Solar/.test(card) && /approx\./.test(card) && /2024-05-01/.test(card), 'source, imagery date and "approx." are shown');
  ok(/not in the satellite data/i.test(card), 'ridge / hip / valley / eave / rake are said to be not in the data (never guessed)');
  const w0 = await A.ev(() => +document.querySelector('#gc-roofm-panel [data-rm-waste]').value);
  ok(w0 === 10, 'the waste % is shown, from the default for a simple roof (10%)', w0);

  // lengths from the site, waste 10%
  for (const [k, v] of [['ridge', 40], ['hip', 0], ['valley', 20], ['eave', 120], ['rake', 80]]) await setVal(A, '#gc-roofm-panel [data-rm-len="' + k + '"]', String(v));
  await setVal(A, '#gc-roofm-panel [data-rm-waste]', '12');
  await sleep(300);
  const before = await A.ev(() => lines.length);
  await click(A, '#gc-roofm-panel [data-rm="fill"]');
  await sleep(800);
  const L = await roofLines(A);
  const by = p => L.find(l => l.part === p) || {};
  ok(L.length >= 9, 'roof lines were added', L.map(l => l.part));
  ok(by('shingles').qty === 26.9 && by('shingles').cost === 120, 'shingles: 2,400 sq ft + 12% waste = 26.9 sq at the Rate Book $120', by('shingles'));
  ok(by('underlayment').qty === 3 && by('underlayment').cost === 95, 'underlayment: 26.88 sq ÷ 10 sq a roll = 3 rolls', by('underlayment'));
  ok(by('starter').qty === 2 && by('drip').qty === 20, 'starter (eaves + rakes 200 LF ÷ 120) = 2, drip edge (200 LF ÷ 10 ft) = 20', [by('starter'), by('drip')]);
  ok(by('ridgecap').qty === 2 && by('vents').qty === 10, 'ridge cap (ridge + hip 40 LF ÷ 33) = 2, ridge vent (40 LF ÷ 4 ft) = 10', [by('ridgecap'), by('vents')]);
  ok(by('icewater').qty === 2 && by('icewater').cost === 150, 'ice & water (eaves + valleys 140 LF ÷ 75 ft) = 2', by('icewater'));
  ok(by('labor').qty === 24 && by('labor').cost === 70 && by('labor').type === 'labor', 'labor: 24 squares (no waste) at the owner\'s $70 / square', by('labor'));
  ok(by('tearoff').qty === 24 && by('tearoff').cost === 0 && /^❓/.test(by('tearoff').desc) && /price needed/.test(by('tearoff').desc) && by('tearoff').unpriced, 'a Rate Book item with no price: quantity kept, "❓ … — price needed", cost 0', by('tearoff'));
  ok(by('nails').cost === 0 && /^❓/.test(by('nails').desc) && /quantity needed/.test(by('nails').desc) && /\$65\.00/.test(by('nails').desc), 'nails: coverage not in the item → "❓ … quantity needed" (its list price named), out of the total (not guessed)', by('nails'));
  const made = await A.ev(() => { const P = {}; rates.concat(typeof matLog !== 'undefined' ? matLog : []).forEach(r => { if (r) P[+r.cost] = 1; }); return lines.filter(l => l.roofm).filter(l => +l.cost !== 0 && !P[+l.cost]).map(l => l.desc); });
  ok(made.length === 0, 'no price or labor is invented (every cost is a price from the Rate Book / price list, or 0)', made);
  const msg = await panel(A);
  ok(/1 need a price/.test(msg) && /1 need a length \/ quantity/.test(msg) && /not in the total/.test(msg) && /Nothing was sent/.test(msg), 'the card counts the missing price and says nothing was sent', msg.slice(-400));
  const tot = await A.ev(() => lines.filter(l => l.roofm).reduce((t, l) => t + l.cost * l.qty, 0));
  ok(Math.abs(tot - (26.9 * 120 + 3 * 95 + 2 * 40 + 2 * 55 + 20 * 8 + 2 * 150 + 10 * 12 + 24 * 70)) < 0.01, 'the priced roof lines add up (the missing price is not in it)', tot);
  ok(await A.ev(() => /need pricing/.test((document.getElementById('est-summary') || document.body).innerText) || /need pricing/.test(document.body.innerText)), 'the builder\'s own "need pricing" banner counts it too');

  // 3. kept per address; fill again replaces
  await A.ev(() => window._gcRoofMeasure.measure('123 Demo Ln, Memphis, TN 38103'));
  ok(SOLAR.length === 1, 'the same address again → no second lookup', SOLAR.length);
  await click(A, '#gc-roofm-panel [data-rm="fill"]'); await sleep(600);
  const L2 = await roofLines(A);
  ok(L2.length === L.length && (await A.ev(() => lines.length)) === before + L.length, 'filling again replaces the roof lines (no doubles)', [L2.length, L.length]);

  // 4. nothing is sent before review
  await sleep(3000);
  ok(!PORTAL.some(b => b && b.action === 'request'), 'no portal request while the roof lines are not reviewed', PORTAL);
  const why = await A.ev(() => { const id = window._gcEST3.status().session && window._gcEST3.status().session.id; const e = { totalCharge: 100, lines: lines }; return window._gcEstFlow.readyWhy(e, { id: 'P1' }); });
  ok(/price|not reviewed/.test(why), 'ESTFLOW holds it (❓ / not reviewed)', why);
  const why2 = await A.ev(() => window._gcEstFlow.readyWhy({ totalCharge: 100, lines: lines.filter(l => !/^❓/.test(l.desc)) }, { id: 'P1' }));
  ok(/not reviewed/.test(why2), 'priced roof lines not reviewed yet → not in the portal', why2);
  // the ❓ comes off once priced
  await A.ev(() => { const l = lines.find(x => x.roofm && x.roofm.part === 'tearoff'); l.cost = 15; window._gcRoofMeasure.tidy(); });
  const t2 = (await roofLines(A)).find(l => l.part === 'tearoff');
  ok(!/❓|price needed/.test(t2.desc) && !t2.unpriced && t2.cost === 15, 'the ❓ comes off once the line has a price', t2);
  await click(A, '#gc-roofm-panel [data-rm="reviewed"]'); await sleep(300);
  ok((await roofLines(A)).every(l => l.rev), '✔ I reviewed the roof lines marks them reviewed');
  const why3 = await A.ev(() => window._gcEstFlow.readyWhy({ totalCharge: 100, lines: lines.filter(l => !/^❓/.test(l.desc)) }, { id: 'P1' }));
  ok(!/not reviewed/.test(why3), 'reviewed → the hold is gone', why3);

  // 5. no data / not switched on
  await A.ev(a => { const e = document.getElementById('ej-address'); e.value = a; e.dispatchEvent(new Event('change', { bubbles: true })); window._gcRoofMeasure.tick(); }, NODATA);
  await sleep(300);
  const nLines = await A.ev(() => lines.length);
  await click(A, '#gc-roofm-panel [data-rm="measure"]');
  const nd = await H.waitFor(A, () => { const p = document.getElementById('gc-roofm-panel'); return p && /measure on site/.test(p.innerText) ? p.innerText : ''; }, null, 10000);
  ok(/No satellite roof data for this address — measure on site/.test(nd) && !/squares/.test(nd), 'no satellite data → said plainly, no numbers', nd);
  ok((await A.ev(() => lines.length)) === nLines, 'no lines added for an address with no data');
  await A.ev(a => { const e = document.getElementById('ej-address'); e.value = a; window._gcRoofMeasure.tick(); }, NOKEY);
  await click(A, '#gc-roofm-panel [data-rm="measure"]');
  const nk = await H.waitFor(A, () => { const p = document.getElementById('gc-roofm-panel'); return p && /not switched on/.test(p.innerText) ? p.innerText : ''; }, null, 10000);
  ok(/not switched on/.test(nk) && /measure on site/.test(nk), 'no key configured → said plainly', nk);
  if (shots) await A.page().screenshot({ path: shots + '/roofm_builder.png' });
  ok(!A.errs.filter(e => !/ResizeObserver|Script error/i.test(e)).length, 'estimator: no page errors', A.errs.slice(0, 5));
} catch (e) { ok(false, 'builder part threw', String(e && e.stack || e)); }
await A.close();

console.log('== 6. the job page and the role gate');
const O = await boot('office', 'u-office');
try {
  await O.ev(() => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); window._gcOpenProject = p; const h = document.createElement('div'); h.className = 'gc-jobhead'; h.textContent = p.name; document.body.appendChild(h); window._gcRoofMeasure.tick(); });
  await sleep(3000);
  ok(!(await O.ev(() => !!document.querySelector('.gcrm'))) && !(await O.ev(() => window._gcRoofMeasure.allowed())), 'the office account (not an estimator / PM / admin) gets no roof card');
} catch (e) { ok(false, 'office part threw', String(e && e.stack || e)); }
await O.close();

const P = await boot('pm', 'u-pm');
try {
  /* the desk job page (as test_PAPERGONE does: the open job + its header) */
  await P.ev(() => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); window._gcOpenProject = p; const h = document.createElement('div'); h.className = 'gc-jobhead'; h.textContent = p.name; document.body.appendChild(h); window._gcRoofMeasure.tick(); });
  const jc = await H.waitFor(P, () => { const c = document.querySelector('section.gcrm[data-rm-pid="P1"]'); return c ? c.innerText : ''; }, null, 15000);
  ok(/Roof from address/.test(jc), 'a PM sees the roof card on the job page', jc);
  const n0 = SOLAR.length;
  await click(P, 'section.gcrm[data-rm-pid="P1"] [data-rm="measure"]');
  const jc2 = await H.waitFor(P, () => { const c = document.querySelector('section.gcrm[data-rm-pid="P1"]'); return c && /squares/.test(c.innerText) ? c.innerText : ''; }, null, 15000);
  ok(SOLAR.length === n0 + 1 && SOLAR[SOLAR.length - 1].body.address === ADDR, 'the job card measures from the job\'s address', SOLAR.slice(-1));
  ok(/24 squares/.test(jc2) && /saved lookup/.test(jc2), 'a kept lookup says so (not paid again)', jc2);
  const st = await H.waitFor(P, () => !!document.querySelector('section.gcrm[data-rm-pid="P1"] [data-rm="startest"]'), null, 8000);
  ok(st, 'desk: "📐 Start a roofing estimate"', await P.ev(() => ({ html: (document.querySelector('section.gcrm[data-rm-pid="P1"]') || {}).innerHTML, w: innerWidth, dash: !!document.getElementById('_gcJobDash') })));
  await click(P, 'section.gcrm[data-rm-pid="P1"] [data-rm="startest"]');
  ok(await H.waitFor(P, () => { const p = document.getElementById('gc-roofm-panel'); return p && /24 squares/.test(p.innerText) && !!p.querySelector('[data-rm="fill"]'); }, null, 45000), 'it opens the builder on the job with the roof card ready to fill',
    await P.ev(() => ({ panel: ((document.getElementById('gc-roofm-panel') || {}).innerText || '').slice(0, 300), lines: !!document.getElementById('est-lines'), addr: (document.getElementById('ej-address') || {}).value, st: window._gcRoofMeasure.state() })));
  ok(!P.errs.filter(e => !/ResizeObserver|Script error/i.test(e)).length, 'PM: no page errors', P.errs.slice(0, 5));
} catch (e) { ok(false, 'job part threw', String(e && e.stack || e)); }
await P.close();

console.log('== 7. phone');
const M = await boot('pm phone', 'u-pm', { mobile: true });
try {
  const html = await M.ev(() => { const p = (window._crm.projects || []).find(x => x.id === 'P1'); window._gcOpenProject = p; window._gcRoofMeasure.open({ found: true, areaSqft: 2400, pitch: 6, facets: [{ areaSqft: 2400, rise: 6 }], imageryDate: '2024-05-01' }, p.address); return window._gcRoofMeasure.job.cardHtml(); });
  ok(/<b>24<\/b> squares/.test(html) && /6\/12/.test(html) && !/data-rm="fill"/.test(html), 'phone: the simple card (area, squares, pitch), no builder table', html.slice(0, 300));
  ok(!M.errs.filter(e => !/ResizeObserver|Script error/i.test(e)).length, 'phone: no page errors', M.errs.slice(0, 5));
} catch (e) { ok(false, 'phone part threw', String(e && e.stack || e)); }
await M.close();

console.log('\nROOFMEASURE: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
