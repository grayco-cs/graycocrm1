// test_SPECMATS_ui.mjs [worktree] [shotsDir] — patch SPECMATS, the three screens in Chromium (phone, deviceScaleFactor 2):
//   P. portal.grayco-cs.com 📋 Jobs to bid (portal-app.js smAdd — the real functions, portal.html's own styles): "Specified materials" inside
//      the trade's scope box; no scope written → "Materials for <trade>" in the scope's place; chips; no quantities
//   B. bids.grayco-cs.com (specmats-ui.js beside the app): read from the page's own 'load' call; inside the trade box, or its own card
//   C. CRM 📐 Plans to bid → 📦 Specified materials (tools/specmats-staff.js): per trade, ✕ Hide / ✎ Edit, unsure lines listed apart
// Made-up job and text. Screenshots go to the shots dir (never the repo). Usage: node tools/tests/test_SPECMATS_ui.mjs [worktree] [shotsDir]
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const WT = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('no Playwright — skipped'); process.exit(0); }
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const SM = require(path.join(WT, 'netlify/functions/_lib/specmats.js'));
const document_has_drywall_box = v => (v.tradeScopes || []).some(x => /drywall/i.test(x.trade));
const shot = async (p, f) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, f), fullPage: true }); };

/* the made-up read */
const SPEC = 'SECTION 09 29 00 - GYPSUM BOARD\nPART 2 - PRODUCTS\nA. Manufacturers: Subject to compliance with requirements, provide products by one of the following:\n1. USG Corporation.\n2. National Gypsum Company.\nB. Basis-of-Design Product: USG Sheetrock Brand Firecode X Panels.\nC. Gypsum Board, Type X: ASTM C 1396, 5/8 inch thick, 1,200 SF total.\nPART 3 - EXECUTION\nSECTION 09 91 23 - INTERIOR PAINTING\nPART 2 - PRODUCTS\nA. Manufacturers: Sherwin-Williams Company, Benjamin Moore. No substitutions.\nB. Interior Latex, Eggshell: SW ProMar 200 Zero VOC, color SW 7006 Extra White.\nPART 3 - EXECUTION';
const SHEET = 'GENERAL NOTES\n2. PROVIDE TOILET ACCESSORIES BY BOBRICK OR EQUAL, 12 EA.\n3. PROVIDE 1/2" CEMENT BOARD BEHIND ALL TILE, DUROCK OR EQUAL.\nFINISH SCHEDULE\nCPT-1 CARPET TILE MOHAWK GROUP DESIGN MEDLEY II COLOR 959\nPT-1 PAINT SHERWIN WILLIAMS SW 7006 EXTRA WHITE EGGSHELL';
const READ = { at: '2027-01-18T16:00:00Z', lines: SM.merge(SM.ruleRead([{ name: 'Project Manual.pdf', pages: [SPEC] }, { name: 'A-501.pdf', pages: [SHEET] }], { 'A-501.pdf#1': { no: 'A-501' } }), [], null, null) };
READ.lines.find(l => /DUROCK/.test(l.spec)).upd = 'Addendum 1';
const SP = require(path.join(WT, 'netlify/functions/subportal.js'))._hub;
const JOB = { id: 'jb1', title: 'Made-up Clinic Fit-out', specMats: SM.forJob(READ, {}), tradeScopes: [{ id: 't1', trade: 'Paint', mode: 'manual', scope: 'Paint all new and patched walls per the finish schedule. Two coats.' }] };
const vPaint = SP.subJobView(JSON.parse(JSON.stringify(JOB)), ['Paint'], []), vDry = SP.subJobView(JSON.parse(JSON.stringify(JOB)), ['Drywall'], []);
ok(vPaint.specMaterials && vDry.specMaterials && vDry.specMaterials[0].noScope, 'setup: the server views (Paint with a scope, Drywall without)');

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errs = []; ctx.on('page', p => p.on('pageerror', e => errs.push(e.message)));

/* ════ P. the sub portal ════ */
console.log('P. portal.grayco-cs.com — Jobs to bid');
{
  const PH = fs.readFileSync(path.join(WT, 'portal.html'), 'utf8'), css = PH.slice(PH.indexOf('<style>'), PH.indexOf('</style>') + 8);
  const APP = fs.readFileSync(path.join(WT, 'portal-app.js'), 'utf8');
  const hfn = APP.slice(APP.indexOf('function safeUrl(u)'), APP.indexOf('function usd(n)'));
  const smfn = APP.slice(APP.indexOf('/* patch SPECMATS (owner 12/15)'), APP.indexOf('function bidSheet(j){'));
  const page = await ctx.newPage();
  const sheetOf = (j) => `(function(){ var j = ${JSON.stringify(j)}, kids = [];
    kids.push(h('div', { class: 'muted', text: '12 Sample St, Memphis, TN' }));
    kids.push(h('dl', { class: 'info' }, [h('dt', { text: 'Bids due' }), h('dd', { text: 'Feb 21, 2027 · 14:00' }), h('dt', { text: 'Trades' }), h('dd', { text: 'Drywall, Paint' })]));
    (j.tradeScopes || []).forEach(function(x){ kids.push(h('div', { class: 'box', 'data-tradescope': x.trade || '' }, [h('b', { text: 'Your trade scope — ' + x.trade }), x.scope ? h('p', { class: 'pre', text: x.scope }) : null])); });
    smAdd(j, kids);
    kids.push(h('div', { class: 'box', 'data-bidplans': '1' }, [h('b', { text: 'Plans & specs' }), h('div', { class: 'muted', text: 'A-501.pdf · Project Manual.pdf' })]));
    var ov = h('div', { class: 'sheet', role: 'dialog' }, [h('div', { class: 'sheet-in' }, [h('div', { class: 'sheet-top' }, [h('b', { text: j.title })]), h('div', { class: 'sheet-body' }, kids)])]);
    document.body.innerHTML = ''; document.body.appendChild(ov); })();`;
  await page.setContent('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + css + '</head><body></body></html>');
  await page.addScriptTag({ content: 'var LANG = "en";\n' + hfn + '\n' + smfn });
  await page.evaluate(sheetOf(Object.assign({ title: JOB.title }, { tradeScopes: vPaint.tradeScopes, specMaterials: vPaint.specMaterials })));
  const inBox = await page.$eval('[data-tradescope="Paint"]', b => ({ head: (b.querySelector('[data-specmats] b') || {}).textContent, n: b.querySelectorAll('[data-specmat]').length, chips: Array.from(b.querySelectorAll('[data-specsubs]')).map(x => x.textContent), text: b.textContent }));
  ok(inBox.head === 'Specified materials' && inBox.n >= 2 && inBox.chips.includes('No substitutions'), 'P1 scope + materials: "Specified materials" inside the Paint scope box, with the "No substitutions" chip', inBox);
  ok(/Section 09 91 23/.test(inBox.text) && /A-501 finish schedule PT-1/.test(inBox.text), 'P2 each line shows where it is written');
  await shot(page, 'portal_jobs_to_bid_scope_and_materials_phone.png');
  await page.evaluate(sheetOf(Object.assign({ title: JOB.title }, { tradeScopes: vDry.tradeScopes, specMaterials: vDry.specMaterials })));
  const ns = await page.evaluate(() => { const b = document.querySelector('[data-specmats-noscope]'); const kids = Array.from(document.querySelector('.sheet-body').children); return { head: b && b.querySelector('b').textContent, idx: kids.indexOf(b), dl: kids.reduce((n, k, i) => k.hasAttribute('data-tradescope') || k.tagName === 'DL' ? i : n, -1), text: b && b.textContent, scopeBoxes: document.querySelectorAll('[data-tradescope]').length }; });
  ok(ns.head === 'Materials for Drywall' && ns.idx === ns.dl + 1 && !document_has_drywall_box(vDry), 'P3 no scope written for Drywall: "Materials for Drywall" in the scope spot (right after the trade scopes shown)', ns);
  ok(!/1,200|\bSF\b|\$/.test(ns.text) && /5\/8 inch/.test(ns.text), 'P4 no quantity / price; the spec (5/8 inch) stays', ns.text);
  ok(!/only you|other subs|never see/i.test(ns.text + inBox.text), 'P5 plain labels only');
  await shot(page, 'portal_jobs_to_bid_no_scope_materials_phone.png');
  await page.evaluate(sheetOf({ title: JOB.title, tradeScopes: [], specMaterials: [] }));
  ok(await page.$('[data-specmats]') === null, 'P6 no scope + no materials → nothing added');
  await page.close();
}

/* ════ B. the bid site ════ */
console.log('B. bids.grayco-cs.com — the job page');
{
  const UI = fs.readFileSync(path.join(WT, 'specmats-ui.js'), 'utf8');
  const page = await ctx.newPage();
  let jobsOut = [vPaint];
  await page.route('https://bids.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#f6f7f9;font:14px Inter,system-ui,sans-serif}.fade-in{padding:16px}.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;margin-bottom:16px}h3{margin:0 0 10px;font-size:16px}</style><script>' + UI + '</script></head><body><div id="root"></div></body></html>' }));
  await page.route('**/.netlify/functions/subportal', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { jobs: jobsOut } }) }));
  await page.goto('https://bids.test/');
  const paintPage = `<div class="fade-in"><div data-bn-job="jb1"></div><h2 style="margin:0 0 12px">Made-up Clinic Fit-out</h2><div class="card"><div data-bid-details="1"><b>Bids due</b> Feb 21, 2027</div></div>
    <div class="card"><h3>💼 Trade-Specific Scopes</h3><div style="display:flex;flex-direction:column;gap:12px"><div style="border:1px solid #e5e7eb;border-radius:10px;padding:14px"><div style="display:inline-block;padding:4px 10px;background:#D4A017;border-radius:999px;font-size:12px;font-weight:700">🔨 Paint</div><div style="white-space:pre-wrap">Paint all new and patched walls per the finish schedule. Two coats.</div></div></div></div>
    <div class="card"><h3>📐 Plans & Specs</h3>A-501.pdf</div></div>`;
  await page.evaluate(h => { document.getElementById('root').innerHTML = h; }, paintPage);
  await page.evaluate(() => fetch('/.netlify/functions/subportal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'load', keys: ['jobs', 'bids'] }) }).then(r => r.json()));
  await page.waitForSelector('[data-specmats]', { timeout: 4000 }).catch(() => {});
  const b1 = await page.evaluate(() => { const el = document.querySelector('[data-specmats]'); return el && { inBox: !!el.closest('[style*="border-radius:10px"]'), head: el.querySelector('h4').textContent, chips: Array.from(el.querySelectorAll('[data-specsubs]')).map(x => x.textContent), n: el.querySelectorAll('li').length }; });
  ok(b1 && b1.inBox && b1.head === 'Specified materials' && b1.chips.includes('No substitutions'), 'B1 read from the page\'s own load: "Specified materials" inside the Paint trade box', b1);
  await shot(page, 'bids_job_scope_and_materials_phone.png');
  /* React re-renders the box → put back once, not twice */
  await page.evaluate(() => { const box = document.querySelector('[style*="border-radius:10px"]'); box.querySelector('[data-specmats]').remove(); });
  await page.waitForTimeout(150);
  ok(await page.$$eval('[data-specmats]', l => l.length) === 1, 'B2 removed by a re-render → painted again, once');
  /* the no-scope job */
  jobsOut = [Object.assign({}, vDry, { id: 'jb1' })];
  await page.evaluate(() => { document.getElementById('root').innerHTML = '<div class="fade-in"><div data-bn-job="jb1"></div><h2 style="margin:0 0 12px">Made-up Clinic Fit-out</h2><div class="card"><div data-bid-details="1"><b>Bids due</b> Feb 21, 2027<br><b>Trades</b> Drywall, Paint</div></div><div class="card"><h3>📐 Plans & Specs</h3>A-501.pdf · Project Manual.pdf</div></div>'; });
  await page.evaluate(() => fetch('/.netlify/functions/subportal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'load', keys: ['jobs'] }) }).then(r => r.json()));
  await page.waitForSelector('[data-specmats-noscope]', { timeout: 4000 }).catch(() => {});
  const b2 = await page.evaluate(() => { const el = document.querySelector('[data-specmats-noscope]'); const prev = el && el.previousElementSibling; return el && { head: el.querySelector('h3').textContent, afterDetails: !!(prev && prev.querySelector('[data-bid-details]')), text: el.textContent }; });
  ok(b2 && b2.head === 'Materials for Drywall' && b2.afterDetails, 'B3 no scope: its own card "Materials for Drywall" in the scope\'s place (after the bid details)', b2);
  ok(b2 && !/1,200|\bSF\b|\$/.test(b2.text) && /Firecode X/.test(b2.text), 'B4 no quantities / prices');
  await shot(page, 'bids_job_no_scope_materials_phone.png');
  jobsOut = [{ id: 'jb1', title: 'x' }];
  await page.evaluate(() => fetch('/.netlify/functions/subportal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'load', keys: ['jobs'] }) }).then(r => r.json()));
  await page.waitForTimeout(200);
  ok(await page.$('[data-specmats]') === null, 'B5 the job has no materials any more → the section goes');
  await page.close();
}

/* ════ C. the CRM staff card ════ */
console.log('C. CRM — 📐 Plans to bid → 📦 Specified materials');
{
  const PS = fs.readFileSync(path.join(WT, 'tools/planscope.js'), 'utf8');
  const cssStr = PS.slice(PS.indexOf("st.textContent = '#gc-psc{"), PS.indexOf('D.head.appendChild(st);', PS.indexOf("st.textContent = '#gc-psc{")));
  const STAFF = fs.readFileSync(path.join(WT, 'tools/specmats-staff.js'), 'utf8');
  let edits = {}; const POSTS = [];
  const page = await ctx.newPage();
  await page.route('**/.netlify/functions/planscope**', async r => {
    const u = new URL(r.request().url());
    if (r.request().method() === 'GET') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, at: READ.at, run: { auto: true }, lines: SM.staffList(READ, edits), auto: true }) });
    const b = JSON.parse(r.request().postData() || '{}'); POSTS.push(b);
    if (b.reset) delete edits[b.id]; else edits[b.id] = Object.assign({}, edits[b.id], SM.cleanEdit(b, 'Demo Estimator', '2027-01-18T17:00:00Z'));
    if (b.hidden === false) delete edits[b.id].hidden;
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, lines: SM.staffList(READ, edits), pushed: { ok: true, changed: true } }) });
  });
  await page.route('https://crm.test/**', r => /\/\.netlify\//.test(r.request().url()) ? r.fallback() : r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>(function(D){var st=D.createElement("style");' + cssStr + ';D.head.appendChild(st);})(document);'
    + 'window._gcPlanScope={state:function(){return {jobId:"jb1",tab:"scopes",busy:false,err:"",has:true};}};</script>'
    + '<div id="gc-psc"><div class="w"><div class="b">📐 Plans to bid — Made-up Clinic Fit-out</div><div class="tabs"><button class="tab">📋 Bid review</button><button class="tab on">📝 Draft scopes</button></div><div class="card"><h2>📝 Draft scopes</h2><div class="mut">(drafts…)</div></div></div></div>'
    + '<script>' + STAFF + '</script></body></html>' }));
  await page.goto('https://crm.test/');
  await page.waitForSelector('#gc-smst [data-smst-line]', { timeout: 5000 }).catch(() => {});
  const c1 = await page.evaluate(() => ({ trades: Array.from(document.querySelectorAll('#gc-smst [data-smst-trade]')).map(x => x.getAttribute('data-smst-trade')), lines: document.querySelectorAll('#gc-smst [data-smst-line]').length, after: document.querySelector('.tabs').nextElementSibling.id }));
  ok(c1.after === 'gc-smst' && c1.trades.includes('Drywall') && c1.trades.includes('Paint') && c1.trades[c1.trades.length - 1] === '', 'C1 the card sits under the tabs: per trade, the unsure lines last', c1);
  await shot(page, 'crm_specmats_staff_phone.png');
  const target = READ.lines.find(l => /ProMar/.test(l.spec));
  await page.click('#gc-smst [data-smst="hide"][data-id="' + target.id + '"]');
  await page.waitForSelector('#gc-smst [data-smst-msg]', { timeout: 3000 }).catch(() => {});
  const c2 = await page.evaluate(id => ({ hid: document.querySelector('[data-smst-line="' + id + '"]').classList.contains('hid'), msg: (document.querySelector('[data-smst-msg]') || {}).textContent }), target.id);
  ok(POSTS[0] && POSTS[0].op === 'specmats' && POSTS[0].hidden === true && c2.hid && /bid site/.test(c2.msg), '✕ Hide → op specmats hidden:true, the line greys out, "Saved — the bid site shows it now."', { POSTS, c2 });
  const acc = READ.lines.find(l => /TOILET/.test(l.item));
  await page.click('#gc-smst [data-smst="edit"][data-id="' + acc.id + '"]');
  await page.fill('#gc-smst [data-smst-form="' + acc.id + '"] [data-f="trade"]', 'Specialties');
  await page.click('#gc-smst [data-smst="save"][data-id="' + acc.id + '"]');
  await page.waitForTimeout(300);
  const c3 = await page.evaluate(() => Array.from(document.querySelectorAll('#gc-smst [data-smst-trade]')).map(x => x.getAttribute('data-smst-trade')));
  ok(POSTS[1] && POSTS[1].trade === 'Specialties' && c3.some(t => /Specialt/.test(t)), 'C3 ✎ Edit → give the unsure line a trade → it moves under that trade', { p: POSTS[1], c3 });
  await shot(page, 'crm_specmats_staff_after_edit_phone.png');
  await page.close();
}
ok(!errs.length, 'no page errors', errs);
await browser.close();
console.log('\n' + (fail ? 'FAIL' : 'PASS') + ' SPECMATS_ui ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
