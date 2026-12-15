// test_LOWBID.mjs [build] — patch LOWBID (owner 12/15: "we have to be able to notice when we are low when we do manual bids").
//   A. the pure rules (lowbid-core.js): 8 made-up past Commercial TI jobs → drywall + paint 40% low are flagged, a normal estimate is not,
//      < 3 comparable jobs → "not enough history", below the lowest sub bid → flagged, $0 / missing trade, actual costs, a manual amount.
//   B. the CRM page (offline harness, made-up people / jobs / numbers only; nothing sent): the 📉 panel in the Estimate Builder (live),
//      the warning sheet before Submitted / 📤 Send / a typed bid amount ("Send anyway" asks for a reason, kept on the estimate / lead),
//      ↧ Sub bids, 🔎 Check past bids (per-trade table, thresholds), by role. Desktop + phone screenshots → $GC_SHOTS (default below).
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const build = path.resolve(process.argv[2] || ROOT);
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/lowbid';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 700))); } };

/* ───────────── made-up history: 8 won Commercial TI jobs ───────────── */
const RATE = { Drywall: 4.0, Paint: 1.5, Demolition: 0.8, Flooring: 3.0, Cleanup: 0.25, General: 1.0 };
const CATNAME = { Paint: 'Painting', Demolition: 'Demo', Cleanup: 'Final clean' };   // other words for the same trade on some jobs
const past = [];
for (let i = 0; i < 8; i++) {
  const sf = 5000 + i * 700, v = 0.92 + 0.02 * i, low8 = i === 7;
  const lines = Object.keys(RATE).map((t, k) => ({ id: 'p' + i + k, cat: (i % 2 && CATNAME[t]) || t, desc: t + ' work (sample)', qty: 1, unit: 'lump sum', charge: Math.round(sf * RATE[t] * v * (low8 && t === 'Drywall' ? 0.55 : 1)) }));
  past.push({ id: 'EPT' + (i + 1), name: 'Past TI ' + (i + 1) + (low8 ? ' (sample low drywall)' : ''), num: 'S-' + (101 + i), pid: 'pt' + (i + 1), jobType: 'Commercial', status: 'Won', date: '2026-0' + (1 + (i % 9)) + '-10',
    savedAt: '2026-10-0' + (1 + i) + 'T10:00:00Z', updatedAt: '2026-10-0' + (1 + i) + 'T10:00:00Z', lines, totalCharge: lines.reduce((a, l) => a + l.charge, 0), _sf: sf });
}
const PROJ = past.map((e, i) => ({ id: e.pid, name: e.name + ' job', type: 'Commercial TI', status: 'Complete', sqft: e._sf, address: (100 + i) + ' Sample Ave, Memphis TN', autoPO: 'S' + (500 + i), created: '2026-01-01', createdAt: '2026-01-01T10:00:00Z', updatedAt: '2026-10-01T10:00:00Z' }));
const EXP = past.slice(0, 4).map((e, i) => ({ id: 'x' + i, pid: e.pid, cat: 'Subcontractor', trade: 'Drywall', desc: 'Drywall sub invoice (sample)', amt: Math.round(e._sf * 3.2), date: '2026-05-01', status: 'approved', vendor: 'Sample Drywall Co' }));

/* ───────────── A. the rules ───────────── */
console.log('A. lowbid-core.js (pure)');
const C = require(ROOT + '/lowbid-core.js');
const H = past.map(e => { const sm = C.summarize(e); const ac = EXP.filter(x => x.pid === e.pid); return { id: e.id, name: e.name, pid: e.pid, broad: 'Commercial', fine: 'Commercial TI', sf: e._sf, won: true, trades: sm.trades, total: sm.total, actual: ac.length ? { trades: { Drywall: ac[0].amt }, total: ac[0].amt } : null }; });
ok(C.trade('Painting', '') === 'Paint' && C.trade('Demo', '') === 'Demolition' && C.trade('General', '30 yd dumpster') === 'Dumpster' && C.trade('Final clean', '') === 'Cleanup', 'A1 trade names line up across jobs (Painting = Paint, Demo = Demolition, a General "dumpster" line = Dumpster)');
const SF = 6000, mk = (f = {}) => { const t = {}; Object.keys(RATE).forEach(k => { t[k] = { amt: SF * RATE[k] * 0.99 * (f[k] == null ? 1 : f[k]) }; }); Object.keys(f).forEach(k => { if (f[k] === null) delete t[k]; }); return t; };
const tot = t => Object.values(t).reduce((a, x) => a + x.amt, 0);
let cur = { id: 'cur', broad: 'Commercial', fine: 'Commercial TI', sf: SF, trades: mk() }; cur.total = tot(cur.trades);
let r = C.check(cur, { history: H });
ok(r.enough && r.n === 8 && r.flags.length === 0 && r.rows.every(x => x.level === 'ok'), 'A2 a normal estimate → no flags (8 past jobs)', r.flags);
cur = { id: 'cur', broad: 'Commercial', fine: 'Commercial TI', sf: SF, trades: mk({ Drywall: 0.6, Paint: 0.6 }) }; cur.total = tot(cur.trades);
r = C.check(cur, { history: H });
const fD = r.flags.find(f => f.trade === 'Drywall' && f.kind === 'history'), fP = r.flags.find(f => f.trade === 'Paint' && f.kind === 'history');
ok(fD && fP && fD.level === 'strong' && /^Drywall is (3[5-9]|4\d)% below your usual \$\/SF for Commercial TI \(usual \$[\d.]+–\$[\d.]+\/SF, 8 past jobs\)$/.test(fD.text), 'A3 drywall + paint 40% low → "Drywall is 4x% below your usual $/SF for Commercial TI (usual $X–$Y/SF, 8 past jobs)"', r.flags);
ok(!r.flags.some(f => /Flooring|Demolition|Cleanup|General/.test(f.trade)), 'A4 the trades that are not low are not flagged');
ok(r.flags.some(f => f.trade === 'Drywall' && f.kind === 'actual' && /actually COST/.test(f.text)), 'A5 drywall is also below what drywall actually COST on past jobs (job costs, 4 jobs)', r.flags);
r = C.check(Object.assign({}, cur, { fine: 'Church remodel', broad: 'Roofing' }), { history: H.slice(0, 2).map(h => Object.assign({}, h, { broad: 'Roofing', fine: 'Reroof' })) });
ok(!r.enough && r.flags.length === 0 && /^Not enough history — 2 comparable past jobs for Roofing \(needs 3\)$/.test(r.thinText) && r.rows.every(x => x.level === 'thin'), 'A6 fewer than 3 comparable jobs → "Not enough history" and no guess', r.thinText);
cur = { id: 'cur', broad: 'Commercial', fine: 'Commercial TI', sf: SF, trades: mk() }; cur.total = tot(cur.trades);
r = C.check(cur, { history: H, subBids: [{ trade: 'Painting', amount: 9500, company: 'Sample Paint Co' }, { trade: 'Paint', amount: 12000 }], markup: 1.3333 });
ok(r.flags.some(f => f.kind === 'sub' && f.level === 'strong' && /^Paint \(\$8,910\) is below the lowest sub bid \(\$9,500\)$/.test(f.text)), 'A7 a trade below the lowest real sub bid → flagged ("Paint ($8,910) is below the lowest sub bid ($9,500)")', r.flags);
r = C.check(cur, { history: H, subBids: [{ trade: 'Painting', amount: 7500 }], markup: 1.3333 });
ok(r.flags.some(f => f.kind === 'sub' && f.level === 'warn' && /plus your markup/.test(f.text)), 'A8 above the sub bid but below sub bid + markup → warn', r.flags);
cur = { id: 'cur', broad: 'Commercial', fine: 'Commercial TI', sf: SF, trades: mk({ Demolition: null, Cleanup: 0 }) }; cur.total = tot(cur.trades);
r = C.check(cur, { history: H });
ok(r.flags.some(f => f.kind === 'missing' && /^No Demolition — 8 of 8 similar jobs had it/.test(f.text)) && r.flags.some(f => f.kind === 'missing' && /^Cleanup is \$0 — 8 of 8/.test(f.text)), 'A9 a trade missing / at $0 that similar jobs always have → flagged', r.flags);
r = C.checkAmount(25000, { id: 'lead:x', broad: 'Commercial', fine: 'Commercial TI', sf: SF }, { history: H });
ok(r.flags.length === 1 && r.flags[0].trade === 'Estimate total' && r.flags[0].level === 'strong', 'A10 a manual bid amount that is low → flagged (total only, no trade guesses)', r.flags);
ok(C.checkAmount(62000, { id: 'lead:x', broad: 'Commercial', fine: 'Commercial TI', sf: SF }, { history: H }).flags.length === 0, 'A11 a normal manual bid amount → no flags');
const c2 = C.cfg({ WARN_PCT: 50, STRONG_PCT: 40, MIN_JOBS: 1 });
ok(C.CFG.WARN_PCT === 20 && C.CFG.STRONG_PCT === 35 && C.CFG.MIN_JOBS === 3 && c2.WARN_PCT === 50 && c2.STRONG_PCT === 55 && c2.MIN_JOBS === 3, 'A12 one thresholds block (20% / 35% / 3 jobs); a tried value is kept in range', c2);
cur = { id: 'cur', broad: 'Commercial', fine: 'Commercial TI', sf: SF, trades: mk() }; cur.total = tot(cur.trades);
r = C.check(cur, { history: H, opinion: { trades: { Flooring: 30000 }, label: 'plan builder' } });
ok(r.rows.find(x => x.trade === 'Flooring').opinion === 30000 && r.flags.some(f => f.kind === 'opinion' && /internal plan builder/.test(f.text)), 'A13 the internal second opinion shows beside the trade (and warns when far under)');
const SRC = fs.readFileSync(ROOT + '/lowbid-core.js', 'utf8') + fs.readFileSync(ROOT + '/lowbid-ui.js', 'utf8');
ok(!/\balert\(|\bconfirm\(|\bprompt\(|setInterval\(/.test(SRC) && !/navy|#0b1f3a|#1e3a8a|#14202e|#1e40af/i.test(SRC) && !/claude|opus|sonnet|haiku|gpt/i.test(SRC), 'A14 no alert / confirm / prompt, no repeating timer, no navy, no model names');
ok(!/\.cost\s*=|\.qty\s*=|lines\.push|\.charge\s*=/.test(fs.readFileSync(ROOT + '/lowbid-ui.js', 'utf8')), 'A15 the page side never changes a line (no cost / qty / charge written)');
const PY = path.join(ROOT, 'tools/patch_LOWBID.py');
const tmp = path.join(SHOTS, 'idem.html'); fs.mkdirSync(SHOTS, { recursive: true }); fs.copyFileSync(path.join(build, 'index.html'), tmp);
const { execFileSync } = await import('child_process');
ok(/already patched/.test(execFileSync('python3', [PY, tmp]).toString()), 'A16 patch_LOWBID.py is idempotent (index.html already carries it)'); fs.unlinkSync(tmp);

/* ───────────── B. the CRM page ───────────── */
console.log('B. the CRM page');
const HN = await import(pathToFileURL(process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, onFn, ACCOUNTS } = HN;
ACCOUNTS['owner@grayco-cs.com'] = { id: 'u-owner', name: 'Owner Demo', role: 'admin' };
ACCOUNTS['super@grayco-cs.com'] = { id: 'u-sup', name: 'Super Demo', role: 'staff' };
resetCloud();
const BIDS = [];
onFn('bid-hub', ({ query }) => { const q = query || {};
  if (q.jobs) return { ok: true, jobs: [{ id: 'BJ1', title: 'New TI Bid', crmProjectId: 'pc' }] };
  if (q.subbids === 'BJ1') { BIDS.push(q.subbids); return { ok: true, bids: [{ source: 'bid', id: 'sb1', company: 'Sample Paint Co', trade: 'Painting', amount: 7000 }, { source: 'bid', id: 'sb2', company: 'Other Paint Co', trade: 'Painting', amount: 8200 }] }; }
  return { ok: true, jobs: [], bids: [] }; });
const iso = '2026-12-14T10:00:00Z';
cset('users', [{ id: 'u1', name: 'Owner Demo', email: 'owner@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Super Demo', email: 'super@grayco-cs.com', role: 'Superintendent', active: true }]);
cset('projects', PROJ.concat([
  { id: 'pc', name: 'New TI Bid', type: 'Commercial TI', status: 'Estimating', sqft: 6000, address: '1 Sample Blvd, Memphis TN', autoPO: 'S900', client: 'Sample Client', created: '2026-12-01', createdAt: iso, updatedAt: iso },
  { id: 'pq', name: 'Send Test Job', type: 'Commercial TI', status: 'Estimating', sqft: 6000, address: '2 Sample Blvd, Memphis TN', autoPO: 'S901', client: 'Sample Send Client', clientEmail: 'send@example.com', clientPhone: '901-555-0177', billingSameAsJob: true, preferredContact: 'email', pm: 'Owner Demo', created: '2026-12-01', createdAt: iso, updatedAt: iso },
  { id: 'pr', name: 'Reroof Bid', type: 'Reroof', status: 'Estimating', sqft: 3000, address: '3 Sample Blvd, Memphis TN', autoPO: 'S902', created: '2026-12-01', createdAt: iso, updatedAt: iso },
  { id: 'pr1', name: 'Old reroof A', type: 'Reroof', status: 'Complete', sqft: 2500, createdAt: iso, updatedAt: iso }, { id: 'pr2', name: 'Old reroof B', type: 'Reroof', status: 'Complete', sqft: 2800, createdAt: iso, updatedAt: iso }]));
const lowSend = Object.keys(RATE).map((t, k) => ({ id: 'q' + k, cat: t, desc: t + ' (sample)', qty: 1, unit: 'lump sum', charge: Math.round(SF * RATE[t] * 0.99 * (t === 'Drywall' || t === 'Paint' ? 0.6 : 1)) }));
cset('estimates', past.map(e => { const x = Object.assign({}, e); delete x._sf; return x; }).concat([
  { id: 'ESEND', name: 'Send Test estimate', num: 'S-900', pid: 'pq', jobType: 'Commercial', status: 'Draft', date: '2026-12-14', savedAt: iso, updatedAt: iso, lines: lowSend, totalCharge: lowSend.reduce((a, l) => a + l.charge, 0) },
  { id: 'ER1', name: 'Old reroof A est', pid: 'pr1', jobType: 'Roofing', status: 'Won', savedAt: iso, updatedAt: iso, lines: [{ id: 'r1', cat: 'Roofing', desc: 'Shingles', qty: 1, charge: 21000 }], totalCharge: 21000 },
  { id: 'ER2', name: 'Old reroof B est', pid: 'pr2', jobType: 'Roofing', status: 'Won', savedAt: iso, updatedAt: iso, lines: [{ id: 'r2', cat: 'Roofing', desc: 'Shingles', qty: 1, charge: 24000 }], totalCharge: 24000 }]));
cset('expenses', EXP);
cset('leads', [{ id: 'lm', name: 'Manual Bid Lead', projectType: 'Commercial TI', type: 'Commercial', sqft: 6000, stage: 'Estimating', bidStatus: 'Estimating', date: '2026-12-10', createdAt: iso, updatedAt: iso }]);

const A = await computer('owner@grayco-cs.com', { build });
await signIn(A, 'owner@grayco-cs.com', 15000); await sleep(5000);
const p = A.page(); await p.setViewportSize({ width: 1440, height: 1000 });
await waitFor(A, () => document.readyState !== 'loading' && !document.getElementById('gc-boot-cover') && !!window._crm && !!window._gcEST3 && !!window._gcLowBid && ((window._crm.estimates || []).length >= 11), null, 240000);
ok(await A.ev(() => !!(window._gcLowBid && window.GCLowBid && window._gcLowBid.state.mark === '__GC_PATCH_LOWBID__')), 'B1 lowbid-core.js + lowbid-ui.js load (window._gcLowBid)');
await waitFor(A, () => ((window._crm || {}).projects || []).some(x => x && x.id === 'pc'), null, 120000);
const openOn = async pid => { for (let k = 0; k < 4; k++) { await A.ev(pid => window._gcEST3.newEst(pid), pid).catch(() => null);
  const cond = pid => typeof lines !== 'undefined' && !!document.getElementById('et-strip') && !!document.getElementById('est-summary') && ((typeof _gcLinkedProject === 'function' && _gcLinkedProject()) || {}).id === pid;
  if (await waitFor(A, cond, pid, 45000)) { await sleep(3000); if (await A.ev(cond, pid).catch(() => false)) return true; } } return false; };
ok(await openOn('pc'), 'B2 the builder opens for the made-up Commercial TI bid');
/* lines priced so that each trade's CHARGE (the builder's own lineCharge) is the target */
const setLines = f => A.ev(({ RATE, SF, f }) => {
  lines.length = 0; Object.keys(RATE).forEach((t, k) => lines.push({ id: 'lb' + k, desc: t + ' (sample)', qty: 1, cost: 1000, cat: t, type: 'sub', unit: 'lump sum', mult: 'type' }));
  renderLines(); renderSummary(); const m = lineCharge(lines[0]) / 1000;
  lines.forEach(l => { const want = SF * RATE[l.cat] * 0.99 * (f[l.cat] == null ? 1 : f[l.cat]); l.cost = Math.round(want / m * 100) / 100; });
  renderLines(); renderSummary(); return m; }, { RATE, SF, f });
const m1 = await setLines({});
const panel = () => waitFor(A, () => { const el = document.getElementById('gc-lb-panel'); return el && el.querySelector('[data-lb-pill]') ? { pill: el.querySelector('[data-lb-pill]').getAttribute('data-lb-pill'), text: el.textContent, flags: [...el.querySelectorAll('[data-lb-flag]')].map(x => x.textContent) } : null; }, null, 15000);
await sleep(1200);
let pn = await panel(); const dbg = await A.ev(() => ({ see: window._gcLowBid.canSee(), sum: !!document.getElementById('est-summary'), p: !!document.getElementById('gc-lb-panel'), open: !!window.__GC_EST_BUILDER_OPEN__, lines: (typeof lines!=='undefined')&&lines.length, me: window.__GC_AUTH__ && window.__GC_AUTH__.email && window.__GC_AUTH__.email(), adm: window.__GC_AUTH__ && window.__GC_AUTH__.isAdmin && window.__GC_AUTH__.isAdmin() })); let chk = await A.ev(() => { const r = window._gcLowBid.check(); return { n: r.n, label: r.label, flags: r.flags.map(f => f.text), enough: r.enough }; });
ok(m1 > 1 && pn && pn.pill === 'ok' && chk.enough && chk.n === 8 && chk.label === 'Commercial TI' && chk.flags.length === 0, 'B3 normal estimate → 📉 panel under the totals says "✓ Not low" (8 Commercial TI jobs)', { m1, pn, chk, dbg });
if (!pn) { console.log(A.errs.slice(-10), await A.ev(async () => { const r = { w: !!document.getElementById('est-summary').__gcLb }; try { window._gcLowBid.paint(); } catch (e) { r.e = String(e); } window._gcLowBid.watch(); await new Promise(z => setTimeout(z, 2500)); r.st = JSON.parse(JSON.stringify(window._gcLowBid.state)); r.p = !!document.getElementById('gc-lb-panel'); return r; })); process.exit(1); }
await setLines({ Drywall: 0.6, Paint: 0.6 });
let pn2 = null; for (let k = 0; k < 20; k++) { await sleep(400); pn2 = await panel(); if (pn2 && pn2.pill === 'strong') break; }
ok(pn2 && pn2.pill === 'strong' && pn2.flags.some(t => /Drywall is (3[5-9]|4\d)% below your usual \$\/SF for Commercial TI \(usual \$[\d.]+–\$[\d.]+\/SF, 8 past jobs\)/.test(t)) && pn2.flags.some(t => /Paint is (3[5-9]|4\d)% below your usual/.test(t)), 'B4 live: drywall + paint 40% low → ⛔ flags appear in the panel as the numbers change', pn2);
ok(pn2 && !pn2.flags.some(t => /^.(Flooring|Demolition|Cleanup)/.test(t)), 'B5 the other trades are not flagged');
await A.ev(() => document.querySelector('#gc-lb-panel [data-lb-more]').click()); await sleep(300);
const tb = await A.ev(() => [...document.querySelectorAll('#gc-lb-panel [data-lb-row]')].map(r => r.getAttribute('data-lb-row') + ':' + r.getAttribute('data-lb-level')));
ok(tb.includes('Drywall:strong') && tb.includes('Paint:strong') && tb.includes('Flooring:ok') && (tb.includes('Estimate total:ok') || tb.includes('Estimate total:warn')), 'B6 Show trades: the per-trade table (this bid, per SF, usual range, median, jobs, actual cost, sub bid, 2nd opinion)', tb);
/* sub bids: a tap reads them (bid-hub) — paint now also below the lowest real sub bid */
await A.ev(() => document.querySelector('#gc-lb-panel [data-lb-subs]').click());
const sb = await waitFor(A, () => [...document.querySelectorAll('#gc-lb-panel [data-lb-flag="sub"]')].map(x => x.textContent).join(' | '), null, 15000);
ok(/Paint \(\$5,346\) is below the lowest sub bid \(\$7,000\)/.test(sb || '') && BIDS.length >= 1, 'B7 ↧ Sub bids (a tap, never a timer): Paint is below the lowest sub bid ($7,000)', sb);
await p.screenshot({ path: SHOTS + '/lowbid_desktop_panel.png' });
const el0 = await p.$('#gc-lb-panel'); if (el0) await el0.screenshot({ path: SHOTS + '/lowbid_desktop_panel_only.png' });

/* Status → Submitted: the warning sheet; Go back puts the old status back; "Mark submitted anyway" needs a reason */
const setStatus = v => A.ev(v => { const s = document.getElementById('ej-status'); s.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, v);
await setStatus('Submitted');
let g = await waitFor(A, () => { const o = document.getElementById('gc-lb-gate'); return o && o.textContent; }, null, 8000);
ok(g && /This bid looks low/.test(g) && /Drywall is (3[5-9]|4\d)% below/.test(g), 'B8 builder Status → Submitted: "⚠ This bid looks low" sheet (a warning, not a block)', (g || '').slice(0, 300));
await A.ev(() => document.querySelector('#gc-lb-gate [data-lb-back]').click()); await sleep(200);
ok(await A.ev(() => !document.getElementById('gc-lb-gate') && document.getElementById('ej-status').value === 'Draft'), 'B9 ← Go back and fix: the sheet closes and the status goes back to Draft');
let g2ok = false; for (let k = 0; k < 3 && !g2ok; k++) { await A.ev(() => { document.getElementById('ej-status').value = 'Draft'; }); await setStatus('Submitted'); g2ok = await waitFor(A, () => !!document.getElementById('gc-lb-gate'), null, 6000); }
if (!g2ok) { console.log('no second gate', await A.ev(() => ({ st: document.getElementById('ej-status').value, fl: window._gcLowBid.check().flags.length, vis: document.getElementById('est-summary').getClientRects().length, open: window.__GC_EST_BUILDER_OPEN__ }))); process.exit(1); }
await A.ev(() => document.querySelector('#gc-lb-gate [data-lb-anyway]').click()); await sleep(150);
await p.screenshot({ path: SHOTS + '/lowbid_desktop_gate.png' });
await A.ev(() => document.querySelector('#gc-lb-gate [data-lb-anyway]').click()); await sleep(150);
const err = await A.ev(() => (document.querySelector('#gc-lb-gate [data-lb-err]') || {}).textContent || '');
ok(/Write a short reason/.test(err) && await A.ev(() => !!document.getElementById('gc-lb-gate')), 'B10 "Mark submitted anyway" with no reason → asks for a short reason (still open)', err);
await p.fill('#gc-lb-reason', 'Owner OK: we own the drywall crew on this one (sample)');
await A.ev(() => document.querySelector('#gc-lb-gate [data-lb-anyway]').click()); await sleep(300);
const lg = await A.ev(() => { const sl = openSlots[activeSlot]; return { st: document.getElementById('ej-status').value, gone: !document.getElementById('gc-lb-gate'), log: sl.lowBidLog || [] }; });
ok(lg.gone && lg.st === 'Submitted' && lg.log.length === 1 && lg.log[0].by === 'Owner Demo' && /drywall crew/.test(lg.log[0].reason) && lg.log[0].action === 'submitted' && lg.log[0].flags.some(f => f.trade === 'Drywall') && /^\d{4}-\d\d-\d\dT/.test(lg.log[0].at), 'B11 reason given → submitted; the log on the estimate says who, when, why and which flags', lg);
const sv = await A.ev(() => { const est = { id: 'x' }; window._gcLowBid.onSave(est, openSlots[activeSlot]); return est; });
ok(sv.lowBidSF === undefined && sv.lowBidLog && sv.lowBidLog.length === 1, 'B12 Save carries the log onto the saved estimate (doSave → _gcLowBid.onSave)', sv);
ok(fs.readFileSync(path.join(build, 'index.html'), 'utf8').includes("window._gcLowBid.onSave(est,_slot)") && fs.readFileSync(path.join(build, 'index.html'), 'utf8').includes("['lowBidLog','lowBidSF',/* patch LOWBID */'fromPlan'"), 'B13 index.html: doSave keeps lowBidLog / lowBidSF across versions');

/* a saved estimate sent from the CRM: the gate, then the reason is logged on the CRM record */
await A.ev(() => { window.__lbWent = 0; const e = (window._crm.estimates || []).find(x => x.id === 'ESEND') || estimates.find(x => x.id === 'ESEND'); window._gcLowBid.gate({ est: e, action: 'send' }, en => { window.__lbWent = en ? 2 : 1; }); });
await waitFor(A, () => !!document.getElementById('gc-lb-gate'), null, 5000);
const gs = await A.ev(() => document.getElementById('gc-lb-gate').textContent);
await A.ev(() => document.querySelector('#gc-lb-gate [data-lb-anyway]').click()); await p.fill('#gc-lb-reason', 'Price matched to the GC budget (sample)');
await A.ev(() => document.querySelector('#gc-lb-gate [data-lb-anyway]').click());
const sent = await waitFor(A, async () => { const L = window.idbGet ? ((await window.idbGet('estimates')) || []) : []; const e = L.find(x => x && x.id === 'ESEND'); return window.__lbWent === 2 && e && e.lowBidLog && e.lowBidLog.length ? { went: window.__lbWent, log: e.lowBidLog } : null; }, null, 10000);
const sdbg = sent ? null : await A.ev(async () => ({ bLog: ((typeof estimates !== 'undefined' ? estimates : []).find(x => x && x.id === 'ESEND') || {}).lowBidLog, gl: window._gcLowBid.state.logged.map(x => x.action), idb: window.idbGet ? (((await window.idbGet('estimates')) || []).find(x => x && x.id === 'ESEND') || {}).lowBidLog : 'noidb', keys: Object.keys((window._crm.estimates || []).find(x => x.id === 'ESEND') || {}).join(','), ids: (window._crm.estimates||[]).map(x => x && x.id).join(','), idbIds: window.idbGet ? ((await window.idbGet('estimates')) || []).map(x => x && x.id).join(',') : '', bIds: (typeof estimates !== 'undefined' ? estimates : []).map(x => x && x.id).join(','), nE: (window._crm.estimates||[]).length, went: window.__lbWent, gate: !!document.getElementById('gc-lb-gate'), crm: ((window._crm.estimates || []).find(x => x.id === 'ESEND') || {}).lowBidLog, logged: window._gcLowBid.state.logged.length, err: (document.querySelector('#gc-lb-gate [data-lb-err]') || {}).textContent }));
if (!sent) { console.log(JSON.stringify(sdbg), JSON.stringify(((cget('estimates') || []).find(x => x && x.id === 'ESEND') || {}).lowBidLog)); process.exit(1); }
ok(/📤 Send anyway/.test(gs) && sent && sent.log[0].action === 'send' && /GC budget/.test(sent.log[0].reason) && sent.log[0].by === 'Owner Demo', 'B14 📤 Send anyway on a saved estimate: sends after the reason; the stored CRM estimate keeps lowBidLog', sent || sdbg);
/* the real 📤 Send estimate sheet asks first */
const opened = await A.ev(() => { try { if (window._gcEstPdf && window._gcEstPdf.openSend) { window._gcEstPdf.openSend('ESEND'); return true; } } catch (e) { return String(e); } return false; });
const sendSheet = await waitFor(A, () => !!document.getElementById('gc-estpdf-send'), null, 8000);
if (sendSheet) {
  await A.ev(() => { const e = (window._crm.estimates || []).find(x => x.id === 'ESEND'); if (e) delete e.__x; document.querySelector('#gc-estpdf-send [data-send]').click(); });
  const g2 = await waitFor(A, () => !!document.getElementById('gc-lb-gate'), null, 6000);
  ok(g2, 'B15 📤 Send estimate (the CRM send sheet): the low-bid sheet comes first');
  await A.ev(() => { const b = document.querySelector('#gc-lb-gate [data-lb-back]'); if (b) b.click(); });
} else ok(opened === true && fs.readFileSync(path.join(build, 'index.html'), 'utf8').includes("W._gcLowBid.gate({ est: e, action: 'send' }"), 'B15 📤 Send estimate: the gate is wired into the send button (sheet needs a customer profile here)', opened);
await A.ev(() => document.querySelectorAll('[id^="gc-estpdf-"],#gc-lb-gate').forEach(o => o.remove()));

/* manual bid amounts: a lead's typed bid amount */
const man = await A.ev(() => { window.__lbMan = []; const l = (window._crm.leads || []).find(x => x.id === 'lm') || { id: 'lm', name: 'Manual Bid Lead', projectType: 'Commercial TI', type: 'Commercial', sqft: 6000 }; window._gcLowBid.gateManual({ lead: l, amount: 62000 }, en => window.__lbMan.push(en ? 'logged' : 'straight')); const ok1 = window.__lbMan.slice(); const sheet1 = !!document.getElementById('gc-lb-gate');
  window._gcLowBid.gateManual({ lead: l, amount: 25000 }, en => window.__lbMan.push(en)); return { ok1, sheet1, sheet2: document.getElementById('gc-lb-gate') ? document.getElementById('gc-lb-gate').textContent : '' }; });
ok(man.ok1[0] === 'straight' && !man.sheet1, 'B16 a normal typed bid amount ($62,000 on 6,000 SF Commercial TI) → saved straight away, no sheet', man);
ok(/The estimate total is \d+% below your usual \$\/SF for Commercial TI/.test(man.sheet2) && /Save anyway/.test(man.sheet2), 'B17 a low typed bid amount ($25,000) → the warning sheet ("The estimate total is …% below your usual $/SF")', man.sheet2.slice(0, 300));
await A.ev(() => document.querySelector('#gc-lb-gate [data-lb-anyway]').click()); await p.fill('#gc-lb-reason', 'Budget number only (sample)'); await A.ev(() => document.querySelector('#gc-lb-gate [data-lb-anyway]').click());
const me = await A.ev(() => window.__lbMan[1]);
ok(me && me.amount === 25000 && me.action === 'manual' && /Budget/.test(me.reason) && me.flags.length >= 1, 'B18 "Save anyway" hands the save its log entry (amount, who, when, why, flags) — the 🧮 Estimating save keeps it on the lead', me);
const HTML = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(HTML.includes("W._gcLowBid.gateManual({ lead: l, amount: parseFloat(v), action: 'manual' }, go)") && HTML.includes("'estimateStartedAt', 'lowBidLog' /* patch LOWBID */") && HTML.includes("W._gcLowBid.gateManual({ lead: _l0, amount: _a0, action: 'submitted' }"), 'B19 index.html: 🧮 Estimating ✅ Bid submitted (typed amount) and Submitted status are checked; saveDue keeps lowBidLog');

/* not enough history: a reroof (2 past reroof jobs) */
ok(await openOn('pr'), 'B20 a second estimate for the Reroof bid');
await A.ev(() => { lines.length = 0; lines.push({ id: 'rr1', desc: 'Shingles (sample)', qty: 1, cost: 9000, cat: 'Roofing', type: 'sub', unit: 'lump sum', mult: 'type' }); renderLines(); renderSummary(); });
let pr = null; for (let k = 0; k < 20; k++) { await sleep(400); pr = await panel(); if (pr && pr.pill === 'thin') break; }
ok(pr && pr.pill === 'thin' && /Not enough history — 2 comparable past jobs for Roofing \(needs 3\)/.test(pr.text), 'B21 < 3 comparable jobs → "Not enough history" (no guess)', pr && pr.text.slice(0, 300));

/* 🔎 Check past bids */
await A.ev(() => document.querySelector('#gc-lb-panel [data-lb-past]').click());
await waitFor(A, () => !!document.querySelector('#gc-lb-past [data-lb-q]'), null, 5000);
await p.fill('#gc-lb-past [data-lb-q]', 'Past TI 8'); await sleep(300);
const picks = await A.ev(() => [...document.querySelectorAll('#gc-lb-past [data-lb-pick]')].map(b => b.getAttribute('data-lb-pick')));
ok(picks.length === 1 && picks[0] === 'EPT8', 'B22 🔎 Check past bids: search finds the past estimate', picks);
await A.ev(() => document.querySelector('#gc-lb-past [data-lb-pick="EPT8"]').click()); await sleep(300);
const pt = await A.ev(() => ({ rows: [...document.querySelectorAll('#gc-lb-past [data-lb-row]')].map(r => r.getAttribute('data-lb-row') + ':' + r.getAttribute('data-lb-level')), flags: [...document.querySelectorAll('#gc-lb-past [data-lb-flag]')].map(x => x.textContent), head: (document.querySelector('#gc-lb-past h3') || {}).textContent }));
ok(/Past TI 8/.test(pt.head) && pt.rows.includes('Drywall:strong') && pt.rows.includes('Paint:ok') && pt.rows.includes('Flooring:ok') && pt.flags.some(t => /Drywall is (3[5-9]|4\d)% below your usual \$\/SF for Commercial TI \(usual .*7 past jobs\)/.test(t)), 'B23 the per-trade table for a past bid: which trades were low and by how much (that job left out of its own history)', pt);
await p.screenshot({ path: SHOTS + '/lowbid_desktop_checkpast.png' });
await A.ev(() => { const s = (k, v) => { const i = document.querySelector('#gc-lb-past [data-lb-c="' + k + '"]'); i.value = v; }; s('WARN_PCT', 50); s('STRONG_PCT', 60); document.querySelector('#gc-lb-past [data-lb-try]').click(); }); await sleep(300);
const tr = await A.ev(() => [...document.querySelectorAll('#gc-lb-past [data-lb-row]')].map(r => r.getAttribute('data-lb-row') + ':' + r.getAttribute('data-lb-level')));
const trf = await A.ev(() => [...document.querySelectorAll('#gc-lb-past [data-lb-flag]')].map(x => x.getAttribute('data-lb-flag') + ':' + x.getAttribute('data-lb-trade')));
ok(!trf.includes('history:Drywall') && trf.includes('actual:Drywall') && tr.includes('Paint:ok') && !(await A.ev(() => window.GCLowBid.CFG.WARN_PCT !== 20)), 'B24 thresholds can be tried (warn 50% → the 44%-low drywall is no longer flagged against history; it is still below its actual cost); the constants block is unchanged', { tr, trf });
await A.ev(() => document.querySelector('#gc-lb-past [data-lb-savecfg]').click()); await sleep(300);
const saved = await A.ev(() => (typeof settings !== 'undefined' && settings.lowBid) || null);
ok(saved && saved.WARN_PCT === 50 && saved.STRONG_PCT === 60 && saved.by === 'Owner Demo', 'B25 an Admin saves the thresholds for everyone (builder settings)', saved);
await A.ev(() => { settings.lowBid = null; document.getElementById('gc-lb-past').remove(); });

/* phone */
await p.setViewportSize({ width: 390, height: 844 }); await sleep(600);
/* on a phone, estimates are made in 📐 Quick estimate (lump sums per trade): its 📤 Send asks first — the same sheet */
await A.ev(() => { const e = (window._crm.estimates || []).find(x => x.id === 'ESEND') || (typeof estimates !== 'undefined' ? estimates : []).find(x => x.id === 'ESEND'); window._gcLowBid.gate({ est: e, action: 'send' }, () => {}); });
await waitFor(A, () => !!document.getElementById('gc-lb-gate'), null, 5000);
await A.ev(() => document.querySelector('#gc-lb-gate [data-lb-anyway]').click()); await sleep(200);
const ph = await A.ev(() => { const b = document.querySelector('#gc-lb-gate .box').getBoundingClientRect(); return { right: b.right, w: b.width, vw: innerWidth, docW: document.documentElement.scrollWidth }; });
ok(ph.right <= ph.vw + 1 && ph.w > 300 && ph.docW <= ph.vw + 1, 'B26 phone: the warning sheet fits the screen', ph);
await p.screenshot({ path: SHOTS + '/lowbid_phone_gate.png' });
await A.ev(() => document.querySelector('#gc-lb-gate [data-lb-back]').click());
ok(HTML.includes("return W._gcLowBid.gate({ est: _e0, action: 'send' }") && HTML.includes("e.lowBidLog = arr(e.lowBidLog).concat([st.__lbLog])"), 'B27 index.html: 📐 Quick estimate (phones, lump sums per trade) 📤 Send is checked first; the reason goes on the saved estimate');
await A.ev(() => window._gcLowBid.openPast('EPT8')); await sleep(400);
const pb = await A.ev(() => { const b = document.querySelector('#gc-lb-past .box').getBoundingClientRect(); return { right: b.right, vw: innerWidth }; });
ok(pb.right <= pb.vw + 1, 'B28 phone: 🔎 Check past bids fits the screen', pb);
await p.screenshot({ path: SHOTS + '/lowbid_phone_checkpast.png' });
ok(A.dialogs.length === 0, 'B29 no browser dialogs (alert / confirm / prompt) were shown', A.dialogs);
const errs = A.errs.filter(e => /lowbid|LOWBID|_gcLowBid|GCLowBid/i.test(e));
ok(errs.length === 0, 'B30 no page errors from the low-bid code', errs);
await A.close();

/* by ROLE: a superintendent sees no low-bid panel and cannot open Check past bids */
const S = await computer('super@grayco-cs.com', { build });
await signIn(S, 'super@grayco-cs.com', 15000).catch(() => null);
await waitFor(S, () => !!window._crm && !!window._gcLowBid && ((window._crm.users || []).length >= 2), null, 240000);
const role = await S.ev(() => ({ see: window._gcLowBid.canSee(), past: window._gcLowBid.canPast(), open: !!window._gcLowBid.openPast() }));
ok(!role.see && !role.past && !role.open, 'B31 by role: a superintendent gets no low-bid prices and no 🔎 Check past bids', role);
await S.close();

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
