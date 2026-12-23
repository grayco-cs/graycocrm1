// test_QEQUOTE.mjs <build-dir> — patch QEQUOTE (owner 12/23): "when making a basic estimate I should be able to send in PDFs for the line
// items for quotes from the sub or supplier … should read pdf and match the total price on this line". A person makes an estimate from three
// quotes. Real PDF files; the server's own check (judgeQuote) judges what the reader says. Made-up companies and prices.
import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs'; import os from 'os'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), ER = require(path.resolve('netlify/functions/estimate-read.js'))._t;
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), build = path.resolve(process.argv[2] || '.'), sleep = H.sleep;
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } };
/* ── the server's rule by itself ── */
{ const J = ER.judgeQuote, T = 'Sample Plumbing LLC\nRough in $3,100.00\nTotal $4,250.00';
  ok(J({ total: 4250, total_line: 'Total $4,250.00', from: 'Sample Plumbing LLC', work: 'Rough in by Sample Plumbing LLC $4,250.00' }, T).total === 4250, 'server: the written total is kept');
  ok(!/Sample|\$|4,250/.test(J({ total: 4250, from: 'Sample Plumbing LLC', work: 'Rough in by Sample Plumbing LLC $4,250.00' }, T).work), 'server: the work line never has the company or a price');
  ok(J({ total: 7350, total_line: '', from: '', work: '' }, T).total === null, 'server: a total that is not on the paper is dropped');
  ok(J({ total: 900, total_line: 'maybe 1,900', from: '', work: '' }, '').total === null && J({ total: 1900, total_line: 'TOTAL 1,900.00', from: '', work: '' }, '').total === 1900, 'server: a scan needs its own copied line'); }
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'qeq-'));
function pdf(name, lines){ const body = 'BT /F1 12 Tf 60 740 Td 18 TL ' + lines.map(l => '(' + l.replace(/[()\\]/g, '\\$&') + ') Tj T*').join(' ') + ' ET';
  const o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${body.length}>>\nstream\n${body}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let s = '%PDF-1.4\n'; const at = []; o.forEach((x, i) => { at.push(s.length); s += `${i + 1} 0 obj\n${x}\nendobj\n`; }); const x = s.length; s += `xref\n0 6\n0000000000 65535 f \n` + at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`; const f = path.join(DIR, name); fs.writeFileSync(f, s); return f; }
const F = { plumb: pdf('plumbing.pdf', ['Sample Plumbing LLC', 'Quote 118 for 123 Sample St', 'Rough in and set fixtures for two bathrooms', 'Labor 3,100.00', 'Material 1,000.00', 'Subtotal 4,100.00', 'Sales tax 150.00', 'Total $4,250.00', 'Good for 30 days']),
  opts: pdf('windows.pdf', ['Sample Glass Co', 'Replace eight windows at the job on Sample St', 'Option A vinyl windows total $6,400.00', 'Option B wood windows total $9,900.00', 'Pick one option and sign below']),
  none: pdf('hvac.pdf', ['Sample Air Co', 'We can do the duct work at the job on Sample St', 'Call us for the price of the work, thank you']) };
const SAID = { 'plumbing.pdf': { total: 4250, total_line: 'Total $4,250.00', from: 'Sample Plumbing LLC', trade: 'Plumbing', work: 'Rough in and set fixtures for two bathrooms', good_for: '30 days' },
  'windows.pdf': { total: 6400, total_line: 'Option A vinyl windows total $6,400.00', options: [{ label: 'Option A vinyl', amount: 6400, line: 'x' }, { label: 'Option B wood', amount: 9900, line: 'x' }], from: 'Sample Glass Co', trade: 'Windows', work: 'Replace eight windows' },
  'hvac.pdf': { total: 5000, total_line: 'about 5 thousand', from: 'Sample Air Co', trade: 'HVAC', work: 'Duct work' } };
let MODE = 'up'; const SENT = [];
H.onFn('estimate-read', ({ body }) => { SENT.push(body); if (MODE === 'down') return { status: 502, body: { ok: false } }; return { ok: true, read: ER.judgeQuote(SAID[body.name], body.text) }; });
const ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin'), PM = Object.keys(ACC).find(k => ACC[k].name === 'Demo PM'), now = new Date().toISOString();
const list = k => { let v = H.cget(k); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return Array.isArray(v) ? v : []; };
H.resetCloud();
H.cset('users', [{ id: 'u-own', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'P1', name: 'Sample Remodel', client: 'Sample Homeowner', address: '123 Sample St, Memphis, TN 38117', type: 'Residential', pm: 'Demo PM', status: 'Estimate', po: 'PO-Q1', autoPO: 'PO-Q1', updatedAt: now, createdAt: now }]);
for (const k of ['leads', 'customers', 'invs', 'cos', 'projectDocs', 'estimates']) H.cset(k, []);
H.cset('__est__gc_rates_v3', JSON.stringify([]));
const q = '#gc-qe ', S = A => A.ev(() => window._gcQuickEst.state().cur), tag = (A, k) => A.ev(k => (document.querySelector('#gc-qe [data-qe-q="' + k + '"]') || {}).innerText || '', k);
async function comp(n, who, ph){ const A = await H.computer(n, ph ? { build, mobile: true } : { build, viewport: { width: 1440, height: 900 } }); await H.signIn(A, who, 9000); await H.waitFor(A, () => !!(window._gcQuickEst && window._gcEstAny && (window._crm && window._crm.projects || []).length), null, 60000); await sleep(2500); return A; }
async function pick(A, sel, files){ const P = A.page(); const [fc] = await Promise.all([P.waitForEvent('filechooser', { timeout: 9000 }), P.click(sel)]); await fc.setFiles(files); }
const done = A => H.waitFor(A, () => { const c = window._gcQuickEst.state().cur; return c.sections.every(x => x.lines.every(l => !l.q || !l.q.busy)); }, null, 40000);
const shot = async (A, n) => { if (process.env.GC_SHOTS) await A.page().screenshot({ path: process.env.GC_SHOTS + '/qequote_' + n + '.png' }).catch(() => {}); };
try {
  const A = await comp('OWN', ADM), P = A.page(); await A.ev(() => window._gcQuickEst.open({ pid: 'P1' })); await sleep(900);
  await P.click(q + '[data-qe-st="q-blank"]'); await sleep(300);
  await P.click(q + '[data-qe="add"][data-k="0"]'); await P.keyboard.type('Plumbing for both bathrooms'); await P.click(q + '[data-qe="done"]');
  const li = (await S(A)).sections[0].lines.findIndex(l => /Plumbing for both/.test(l.t)), k0 = '0:' + li;
  await pick(A, q + '[data-qe="quote"][data-k="' + k0 + '"]', F.plumb); await done(A); await sleep(300);
  let c = await S(A), l = c.sections[0].lines[li]; ok(l.i && l.i.k === 'sub' && +l.i.c === 4250 && +l.i.q === 1 && l.t === 'Plumbing for both bathrooms', 'a quote on a line: its total $4,250.00 is the line\'s price, the words stay', l);
  ok(/Sample Plumbing LLC/.test(await tag(A, k0)) && /Quote total \$4,250\.00/.test(await tag(A, k0)) && /30 days/.test(await tag(A, k0)) && /^sb:crm-files\//.test(l.q.ref), 'the line shows whose quote, the total, how long it is good, and keeps the file', [await tag(A, k0), l.q]);
  ok(+c.sections[0].price > 4250, 'the trade price follows, with our margin', c.sections[0].price); await shot(A, 'line');
  await pick(A, q + '[data-qe="quotes"][data-k="0"]', [F.opts, F.none]); await done(A); await sleep(300);
  c = await S(A); const n = c.sections[0].lines.length, kO = '0:' + (n - 2), kN = '0:' + (n - 1);
  ok(/Replace eight windows/.test(c.sections[0].lines[n - 2].t) && /Duct work/.test(c.sections[0].lines[n - 1].t), '📎 Add quotes: one line per quote with the work written in', c.sections[0].lines.map(x => x.t));
  ok(/Which total/.test(await tag(A, kO)) && /6,400\.00/.test(await tag(A, kO)) && /9,900\.00/.test(await tag(A, kO)) && !c.sections[0].lines[n - 2].i.c, 'two prices on the paper: it asks which one, never guesses', await tag(A, kO));
  ok(/No total was found/.test(await tag(A, kN)) && !c.sections[0].lines[n - 1].i.c, 'no total on the paper: it says so and leaves the price empty', [await tag(A, kN), c.sections[0].lines[n - 1]]); await shot(A, 'three');
  await P.click(q + '[data-qe="quse"][data-k="' + kO + '"]:has-text("9,900")'); await sleep(300); ok(+(await S(A)).sections[0].lines[n - 2].i.c === 9900, 'one tap picks the option');
  await P.fill(q + '[data-qe-i="c"][data-k="' + kN + '"]', '3000'); await P.fill(q + '[data-qe-i="c"][data-k="' + k0 + '"]', '4000'); await P.keyboard.press('Tab'); await A.ev(() => 1); await P.click(q + '[data-qe="hide"][data-k="' + kN + '"]'); await P.click(q + '[data-qe="hide"][data-k="' + kN + '"]');
  ok(/quote says \$4,250\.00/.test(await tag(A, k0)), 'a changed price that no longer matches the quote is flagged', await tag(A, k0)); await P.click(q + '[data-qe="quse"][data-k="' + k0 + '"]');
  await P.click(q + '[data-qe="save"]'); await H.waitFor(A, () => /Saved ✓/.test((document.querySelector('#gc-qe [data-qe-msg]') || {}).textContent || ''), null, 9000);
  const id = (await S(A)).id; for (let i = 0; i < 25 && !list('estimates').some(e => e.id === id); i++) { await A.ev(() => { try { window._gcPushAll && window._gcPushAll(); } catch (e) {} }); await sleep(1500); }
  const e = list('estimates').find(x => x.id === id) || {}, costs = (e.lines || []).filter(x => x.type === 'sub').map(x => x.cost); ok(costs.includes(4250) && costs.includes(9900) && costs.includes(3000), 'saved: the three quote prices are on the estimate', costs);
  ok(!list('__est__gc_rates_v3').length, 'a quote price never goes into the price list');
  await P.click(q + '[data-qe="pv"]'); await sleep(1500); const pt = await A.ev(() => (document.querySelector('#gc-qe-pv iframe') || { contentDocument: { body: {} } }).contentDocument.body.innerText || '');
  ok(/Plumbing for both bathrooms/.test(pt) && !/Sample Plumbing LLC|Sample Glass|Sample Air|4,250|9,900|plumbing\.pdf/.test(pt), 'the proposal never shows the sub, the quote or its price', pt.slice(0, 300));
  /* a phone, the reader is down */
  MODE = 'down'; const B = await comp('PMPH', PM, true); await H.waitFor(B, id => ((window._crm && window._crm.estimates) || []).some(e => e && e.id === id), id, 40000); await B.ev(id => window._gcEST3.open(id), id); await sleep(1800);
  ok(/Sample Plumbing LLC/.test(await tag(B, k0)), 'the PM\'s phone opens the same estimate with the quotes on it', await tag(B, k0));
  await pick(B, q + '[data-qe="quotes"][data-k="0"]', F.plumb); await done(B); await sleep(400); const cb = await S(B), last = cb.sections[0].lines[cb.sections[0].lines.length - 1];
  ok(+((last.i || {}).c) === 4250 && last.q, 'phone, reader not answering: the total written on the PDF is still read', last);
  const w = await B.ev(() => ({ sw: document.querySelector('#gc-qe .in').scrollWidth, cw: document.querySelector('#gc-qe .in').clientWidth, small: [...document.querySelectorAll('#gc-qe [data-qe-q] button')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 43).length })); ok(w.sw <= w.cw + 1 && !w.small, 'phone: nothing runs off the side, the buttons are big enough', w);
  await B.ev(() => { const x = [...document.querySelectorAll('#gc-qe [data-qe-q]')].pop(); if (x) x.scrollIntoView({ block: 'center' }); }); await sleep(300); await shot(B, 'phone');
} catch (e) { fail++; console.log('  ✗ FAIL crashed ' + (e && e.stack || e)); }
console.log(`QEQUOTE: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
