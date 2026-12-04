// test_ESTFIX.mjs — patch ESTFIX (owner 12/4) on top of ESTFLOW, in a blank browser page with the two scripts only:
//   1. licenses come from the company setup's license line ("license numbers are already in here many times"); an admin entry overrides
//   2. environmental jobs use the CRM's own ☣️ Lead & asbestos papers ("environmental forms should be in here too") — gate, packet, no upload nag
//   3. new construction is cost plus: homes 15%, commercial 10% + general conditions (admin settings, no cost box on % rows)
// Offline: made-up jobs, nothing leaves this computer.
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), tools = path.join(here, '..');
const PT = fs.readFileSync(path.join(tools, 'propterms.js'), 'utf8'), JG = fs.readFileSync(path.join(tools, 'jobgate.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 300) : '')); } };
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', e => { fail++; console.log('  ✗ FAIL page error ' + e.message); });
  await page.route('**/*', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body><div id="x"></div></body></html>' }));
  await page.goto('http://gc.test/');
  await page.evaluate(() => {
    window.GC_BRAND = { licenses: 'TN License #85034 BCB · AR License #0486990627 · MS License #27769' };
    window.__GC_AUTH__ = { isAdmin: () => true, email: () => 'admin@example.com' };
    const P = [
      { id: 'E1', name: 'Lead House', type: 'environmental', address: '1 Elm St, Memphis, TN 38104', startDate: '2027-02-01', leadAsb: { yearBuilt: 1950, disturbsPaint: true, asbFound: '2027-01-10', given: { L01: { on: '2027-01-12', how: 'signed' } } } },
      { id: 'E2', name: 'Blank Env', type: 'environmental', address: '2 Oak St, Southaven, MS 38671' },
      { id: 'E3', name: 'All Given', type: 'environmental', address: '3 Pine, West Memphis, AR 72301', startDate: '2027-02-01', leadAsb: { yearBuilt: 1950, disturbsPaint: true, given: { L01: { on: '2027-01-12', how: 'signed' } } } },
      { id: 'N1', name: 'New Home', type: 'new construction residential' }, { id: 'N2', name: 'New Store', type: 'new construction commercial' }
    ];
    window._crm = { projects: P, users: [] };
    window._gcEstTpl = { kindOf: p => /environmental/.test(p.type) ? 'environmental' : '', roleOf: () => 'admin' };
    /* the CRM's ☣️ Lead & asbestos card (patch LEADASB) — need(p) as it computes for these jobs */
    window._gcLeadAsb = { need: p => { const a = p.leadAsb || {}, out = []; if (a.yearBuilt < 1978 && a.disturbsPaint) out.push({ k: 'L01' }); if (a.asbFound) out.push({ k: 'A01' }); return out.map(x => Object.assign(x, { given: (a.given || {})[x.k] || null })); } };
    window._gcCompanyLib = { state: () => ({ docs: [] }) };
  });
  await page.addScriptTag({ content: PT });
  await page.addScriptTag({ content: JG });
  const r = await page.evaluate(() => {
    const T = window._gcPropTerms, G = window._gcJobGate, pj = id => window._crm.projects.find(p => p.id === id);
    const out = {};
    out.lic = T.licList ? T.licList() : null;
    out.coLic = T.coLic();
    out.licTN = T.licenseFor(pj('E1')); out.licMS = T.licenseFor(pj('E2')); out.licAR = T.licenseFor(pj('E3'));
    out.rem = T.licReminder();
    out.g1 = G.gates(pj('E1')); out.g2 = G.gates(pj('E2')); out.g3 = G.gates(pj('E3'));
    out.pk1 = G.packetDocs(pj('E1')).map(d => ({ id: d.id, name: d.name, href: d.href }));
    out.nc1 = T.ncMarkup(pj('N1')); out.nc2 = T.ncMarkup(pj('N2'));
    out.up = T.unitPrices ? T.unitPrices().filter(u => /^g_nc/.test(u.id)) : null;
    out.slots = G.slots().length;
    return out;
  });
  console.log('1. licenses from the company setup');
  ok(r.coLic.TN === '85034 BCB' && r.coLic.AR === '0486990627' && r.coLic.MS === '27769', 'the company line gives TN / AR / MS', r.coLic);
  ok(r.licTN === 'TN License #85034 BCB', 'a Memphis job prints the TN license', r.licTN);
  ok(r.licMS === 'MS License #27769', 'a Southaven job prints the MS license', r.licMS);
  ok(r.licAR === 'AR License #0486990627', 'a West Memphis job prints the AR license', r.licAR);
  ok(r.rem === '', 'no "license numbers not entered" reminder', r.rem);
  console.log('2. environmental forms = the Lead & asbestos papers');
  const e1 = r.g1.find(g => g.id === 'envforms');
  ok(e1 && e1.blocked && /1 of 2/.test(e1.text), 'Lead 01 given, Asbestos 01 not → blocked (1 of 2)', r.g1);
  ok(e1 && e1.forms.some(f => /Lead 01/.test(f.title) && f.signed) && e1.forms.some(f => /Asbestos 01/.test(f.title) && !f.signed), 'each paper shows given / not given', e1 && e1.forms);
  const e2 = r.g2.find(g => g.id === 'envforms');
  ok(e2 && e2.none && !e2.blocked && /Lead & asbestos card/.test(e2.text), 'card not filled in → a "fill in the card" note, not blocked, no upload nag', r.g2);
  const e3 = r.g3.find(g => g.id === 'envforms');
  ok(e3 && !e3.blocked, 'every paper given → not blocked', r.g3);
  ok(r.pk1.length === 2 && r.pk1.every(d => /^\/company-docs\/.+\.docx$/.test(d.href)), 'the packet has the two Word forms from Company documents', r.pk1);
  const html = await page.evaluate(() => { const d = document.createElement('div'); document.body.appendChild(d); return ''; });
  ok(!/Upload your environmental/i.test(JG.replace(/\/\*[\s\S]*?\*\//g, '')), 'the "Upload your environmental required forms" nag is gone from the code');
  console.log('3. new construction cost plus');
  ok(r.nc1.pct === 15 && !r.nc1.generalConditions, 'homes: cost plus 15%', r.nc1);
  ok(r.nc2.pct === 10 && r.nc2.generalConditions, 'commercial: cost plus 10% + general conditions', r.nc2);
  ok(r.up && r.up.length === 2 && r.up.every(u => u.unit === '%'), 'both are admin price settings (%)', r.up);
  ok(/u\.unit === '%' \? ''/.test(PT), 'no staff "cost" box on % settings');
} finally { await browser.close(); }
console.log((fail ? 'FAIL' : 'PASS') + ' ESTFIX ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
