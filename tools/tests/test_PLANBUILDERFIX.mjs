// test_PLANBUILDERFIX.mjs <dir with index.html> — patch PLANBUILDERFIX (maintbuild.js) on the real CRM in the offline harness
// (GC_HARNESS = harness_N_dsf2.mjs). /.netlify/functions/portal-plus is answered by the REAL server code (portal-plus.js →
// _lib/maint-tab.js) over the harness's in-memory gc_kv. Made-up data, no network.
//   A. computer (Admin, 1440): 🛠 Maintenance → 🏗 Plan builder — the step bar (1 Property · 2 Services · 3 Plan level ·
//      4 Review & save), one main button a step, Back after step 1; find a job; staff prices only (a catalog placeholder is
//      never shown: "Price needed"); typed prices / kits survive other choices and Back; totals right; Save plan → the server
//      has the quotes (price, add-on, level); the done screen; Active plans lists them as waiting to sign.
//   B. a new property: the typed address survives Home / Business; the job is made only on Save; the save waits for the job
//      to reach the cloud (first answer "not in the cloud yet") and saves once; one job made.
//   C. the job page's 🛠 Maintenance opens this same builder at step 2 for the job.
//   D. phone (390): the same walk on a home job, no sideways scroll. No page errors, no alert / confirm / prompt.
//   Screenshots desktop 1440 + phone 390 (DSF 2) → SHOTS (planbuilder_after_*.png).
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url'; import { createRequire } from 'module';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_N_dsf2.mjs';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/shots/';
process.env.NODE_PATH = process.env.NODE_PATH || '/opt/node-tools/node_modules';
const H = await import(pathToFileURL(HARNESS).href);
const { computer, sleep, waitFor, resetCloud, cset, cget, cloud, signIn, onFn } = H;
const build = path.resolve(process.argv[2] || '.');
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 500) : '')); } };

/* ── the real server over the harness's gc_kv ── */
const require = createRequire(import.meta.url);
const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(0) });
const row = k => { const r = cloud.get(k); return r ? [{ key: k, value: r.value, updated_at: r.updated_at }] : []; };
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {};
  if (/\/rest\/v1\/gc_kv/.test(url)) {
    if ((o.method || 'GET') === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { let v = x.value; try { if (typeof v === 'string') v = JSON.parse(v); } catch (e) {} cset(x.key, v); }); return res(201, {}); }
    const eq = /key=eq\.([^&]+)/.exec(url), inn = /key=in\.\(([^)]*)\)/.exec(url);
    if (eq) return res(200, row(decodeURIComponent(eq[1])));
    if (inn) return res(200, decodeURIComponent(inn[1]).split(',').map(k => k.replace(/"/g, '')).flatMap(row));
  }
  return res(200, []);
};
process.env.SUPABASE_URL = 'https://fake-pbf.supabase.co'; process.env.SUPABASE_SERVICE_KEY = 'sb_test_only_not_a_key'; process.env.PORTAL_MAIL_OFF = '1';
const X = require(path.join(build, 'netlify/functions/portal-plus.js'))._x9;
const WHO = { ok: true, admin: true, email: 'owner@example.test', name: 'Demo Owner' };
const calls = []; let lagNew = 0;
onFn('portal-plus', async ({ body }) => {
  const b = body || {};
  /* a new property's job not in the cloud yet: the first save is answered the way the server answers then */
  if (b.action === 'quote-many' && /^MT/.test(String(b.pid)) && lagNew > 0) { lagNew--; calls.push({ action: b.action, lag: true, pid: b.pid }); return { status: 404, body: { ok: false, retry: true, error: 'The job is not in the cloud yet — try again in a minute.' } }; }
  const r = await X.staffAct(b, WHO); calls.push({ action: b.action, status: r.status, ok: r.out && r.out.ok, pid: b.pid, body: b }); return r.out;
});

resetCloud();
cset('users', [{ id: 'u1', name: 'Demo Owner', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
cset('projects', [{ id: 'P1', name: 'Sample Office Park', address: '100 Sample Way, Memphis, TN 38103', client: 'Sample Holdings', clientEmail: 'cust@example.test', type: 'Commercial', pm: 'Demo PM', status: 'Active' },
  { id: 'P2', name: 'Sample House', address: '22 Demo Lane, Bartlett, TN 38133', client: 'Demo Homeowner', clientEmail: 'home@example.test', type: 'Residential', pm: 'Demo PM', status: 'Active' }]);
/* staff priced the commercial roof plan, the home roof plan and the graffiti add-on; every other plan is a catalog placeholder */
cset('gc_maint_plans', { catalog: 2, plans: [
  { id: 'c_roof', market: 'commercial', name: 'Commercial Roof Maintenance', freq: 'twice', price: 1800, priceSet: true, on: true, includes: 'Two roof walks a year with a photo report.' },
  { id: 'c_wash', market: 'commercial', name: 'Pressure Washing', freq: 'quarterly', price: '', on: true, performer: 'sub', sub: 'Demo Sub', includes: 'Building exterior and sidewalks washed.' },
  { id: 'roof', market: 'residential', name: 'Roof Tune-Up', freq: 'yearly', price: 300, priceSet: true, on: true, includes: 'A yearly roof check.' }],
  addOns: [{ id: 'graffiti', price: 275, priceSet: true }] });

const SEL = '#gcmt #gcpb';
const st = c => c.ev(() => { const g = document.getElementById('gcpb'); if (!g) return null; const on = g.querySelector('.pbbar li.on');
  return { bar: [...g.querySelectorAll('.pbbar li')].map(l => l.textContent.replace(/^[✓\d]/, '').trim()), step: on ? on.textContent.trim() : '', mains: [...g.querySelectorAll('.pbbtn.main')].map(b => b.textContent.trim()),
    back: !!g.querySelector('[data-pb="back"]'), text: g.innerText, wide: document.documentElement.scrollWidth - innerWidth }; });
const toastTxt = c => c.ev(() => [...document.querySelectorAll('.gcmt-toast')].map(t => t.textContent).join(' | '));
const click = async (c, sel) => { await c.page().locator(sel).first().click(); await sleep(350); };
async function open(c){
  await waitFor(c, () => typeof window._setView === 'function', null, 20000); await sleep(2500);
  await c.ev(() => window._setView('maint'));
  await waitFor(c, () => !!document.querySelector('#gcmt [data-sec="build"]'), null, 20000); await sleep(800);
  for (const t of ['Close', 'Got it!', 'Later']) await c.ev(t => [...document.querySelectorAll('button')].filter(b => b.textContent.trim() === t && b.getClientRects().length && !b.closest('#gcmt')).forEach(b => b.click()), t).catch(() => {});
  await click(c, '#gcmt [data-sec="build"]'); await waitFor(c, () => !!document.getElementById('gcpb'), null, 10000);
}
const kv = k => cget(k) || [];

console.log('A. computer (Admin): a full walk on a business job');
const A = await computer('PBF-A', { build });
try {
  ok(await signIn(A, 'wjohnson@grayco-cs.com', 20000), 'admin signed in');
  await open(A);
  let s = await st(A);
  ok(JSON.stringify(s.bar) === JSON.stringify(['Property', 'Services', 'Plan level', 'Review & save']), 'the step bar: 1 Property · 2 Services · 3 Plan level · 4 Review & save', s.bar);
  ok(/Property/.test(s.step) && s.mains.length === 1 && s.mains[0] === 'Next' && !s.back, 'step 1: one main button "Next", no Back yet', s);
  await A.page().screenshot({ path: SHOTS + 'planbuilder_after_desktop_1.png', fullPage: true });
  await click(A, SEL + ' [data-pb="next"]');
  ok(/Property/.test((await st(A)).step) && /Pick the job/.test(await toastTxt(A)), 'Next with nothing picked: stays, says what to do');
  await A.page().locator(SEL + ' [data-pbf="q"]').fill('office'); await sleep(300);
  ok(await A.ev(() => document.querySelectorAll('#gcpb [data-pbjob]').length === 1 && document.querySelector('#gcpb [data-pbjob="P1"]')), 'typing "office" finds the job');
  await click(A, SEL + ' [data-pbjob="P1"]');
  ok(await A.ev(() => /100 Sample Way/.test(document.querySelector('#gcpb [data-pbpicked]').textContent) && document.querySelector('#gcpb [data-pbmkt="commercial"]').classList.contains('on')), 'the job is picked; a commercial job picks "Business"');
  await click(A, SEL + ' [data-pb="next"]'); await waitFor(A, () => /Services/.test((document.querySelector('#gcpb .pbbar li.on') || {}).textContent || ''), null, 8000);
  s = await st(A);
  ok(/Services/.test(s.step) && s.back && s.mains.join() === 'Next', 'step 2: Services, Back + one "Next"', s.mains);
  await click(A, SEL + ' [data-pbon="c_roof"]'); await click(A, SEL + ' [data-pbon="c_wash"]'); await click(A, SEL + ' [data-pbon="c_coat"]');
  const pr = await A.ev(() => ({ roof: document.querySelector('#gcpb [data-pbprice="c_roof"]').value, wash: document.querySelector('#gcpb [data-pbprice="c_wash"]').value, coat: document.querySelector('#gcpb [data-pbprice="c_coat"]').value,
    washNeed: /Price needed/.test(document.querySelector('#gcpb [data-pbsvc="c_wash"]').textContent), coatNeed: /Price needed/.test(document.querySelector('#gcpb [data-pbsvc="c_coat"]').textContent), t: document.getElementById('gcpb').innerText }));
  ok(pr.roof === '1800', 'the staff price is filled in (1800)', pr.roof);
  ok(pr.wash === '' && pr.washNeed && pr.coat === '' && pr.coatNeed && !/950/.test(pr.t), 'no staff price → an empty box and "Price needed" (the catalog placeholder 950 is never shown)', pr);
  await A.page().screenshot({ path: SHOTS + 'planbuilder_after_desktop_2.png', fullPage: true });
  await click(A, SEL + ' [data-pb="next"]');
  ok(/Services/.test((await st(A)).step) && /Price needed for: .*Pressure Washing/.test(await toastTxt(A)), 'Next with a price missing: stays and names it');
  await click(A, SEL + ' [data-pbon="c_coat"]');
  await click(A, SEL + ' [data-pbao="c_wash|graffiti"]');
  ok(await A.ev(() => document.querySelector('#gcpb [data-pbaop="c_wash|graffiti"]').value === '275'), 'the add-on’s staff price (275) is used');
  await A.page().locator(SEL + ' [data-pbprice="c_wash"]').fill('1200'); await sleep(300);
  ok(/2 picked · \$3,275\.00 a year/.test(await A.ev(() => document.querySelector('#gcpb [data-pbtot]').textContent)), 'the running total: 1800 + 1200 + 275 = $3,275.00', await A.ev(() => document.querySelector('#gcpb [data-pbtot]').textContent));
  await click(A, SEL + ' [data-pb="back"]'); ok(/Property/.test((await st(A)).step), 'Back goes to step 1');
  await click(A, SEL + ' [data-pb="next"]'); await waitFor(A, () => !!document.querySelector('#gcpb [data-pbprice="c_wash"]'), null, 8000);
  ok(await A.ev(() => document.querySelector('#gcpb [data-pbprice="c_wash"]').value === '1200' && document.querySelector('#gcpb [data-pbao="c_wash|graffiti"]').checked), 'Back then Next: the typed price and the add-on are kept');
  await click(A, SEL + ' [data-pb="next"]');
  s = await st(A); ok(/Plan level/.test(s.step) && s.mains.join() === 'Next' && s.back, 'step 3: Plan level');
  await click(A, SEL + ' [data-pblv="silver"]');
  const kit0 = await A.ev(() => ({ p: document.querySelector('#gcpb [data-pbkitp="kit_winter"]').value, need: /Price needed/.test(document.querySelector('#gcpb [data-pbkitrow="kit_winter"]').textContent), t: document.getElementById('gcpb').innerText }));
  ok(kit0.p === '' && kit0.need && !/\$89|\$129/.test(kit0.t), 'kits: the built-in sample prices ($89 / $129) are never shown — empty box + "Price needed"', kit0);
  await A.page().locator(SEL + ' [data-pbkit="kit_winter"]').fill('2'); await sleep(200);
  await click(A, SEL + ' [data-pb="next"]');
  ok(/Plan level/.test((await st(A)).step) && /Price needed for the kit: Winter Prep Kit/.test(await toastTxt(A)), 'a kit with no price: Next stays and names it');
  await A.page().locator(SEL + ' [data-pbkitp="kit_winter"]').fill('95'); await sleep(200);
  await click(A, SEL + ' [data-pblv="gold"]');
  ok(await A.ev(() => document.querySelector('#gcpb [data-pbkit="kit_winter"]').value === '2' && document.querySelector('#gcpb [data-pbkitp="kit_winter"]').value === '95' && document.querySelector('#gcpb [data-pblv="gold"]').classList.contains('on')), 'picking a level keeps the kit count typed');
  await A.page().screenshot({ path: SHOTS + 'planbuilder_after_desktop_3.png', fullPage: true });
  await click(A, SEL + ' [data-pb="next"]');
  s = await st(A);
  ok(/Review/.test(s.step) && s.mains.join() === 'Save plan' && s.back, 'step 4: Review & save, one main button "Save plan"', s.mains);
  ok(/Plan level: Gold/.test(s.text) && /\$3,275\.00/.test(s.text) && /\$272\.92 a month/.test(s.text) && /Graffiti removal/.test(s.text) && /One-time kits: Winter Prep Kit × 2 \$190\.00/.test(s.text) && !/Storm Prep/.test(s.text), 'the review: level, total $3,275.00 (or $272.92 a month), the add-on by name, the kits', s.text.slice(0, 600));
  await A.page().screenshot({ path: SHOTS + 'planbuilder_after_desktop_4.png', fullPage: true });
  await click(A, SEL + ' [data-pb="save"]'); await waitFor(A, () => !!document.querySelector('#gcpb [data-pbdone]'), null, 15000);
  const L1 = kv('gc_maint').filter(c => c.pid === 'P1');
  const roof = L1.find(c => c.planId === 'c_roof'), wash = L1.find(c => c.planId === 'c_wash');
  ok(roof && wash && roof.status === 'quoted' && roof.price === 1800 && wash.price === 1475 && roof.tier === 'gold' && (wash.addOns || []).some(a => a.id === 'graffiti' && a.price === 275), 'saved: both quotes on the job (1800; 1200 + 275 graffiti), Gold', L1.map(c => [c.planId, c.status, c.price, c.tier]));
  ok(calls.some(c => c.action === 'quote-many' && c.ok && JSON.stringify(c.body.products) === JSON.stringify([{ id: 'kit_winter', qty: 2, price: 95 }])), 'the kit is sent with the price typed (95), not the sample', calls.filter(c => c.action === 'quote-many').map(c => c.body && c.body.products));
  ok(await A.ev(() => /Plan saved/.test(document.querySelector('#gcpb [data-pbdone]').textContent)), 'the done screen says "Plan saved"');
  await A.page().screenshot({ path: SHOTS + 'planbuilder_after_desktop_5.png', fullPage: true });
  await click(A, SEL + ' [data-pb="active"]'); await sleep(1200);
  ok(await A.ev(() => { const w = document.querySelector('#gcmt [data-pbwait]'); return !!w && /Commercial Roof Maintenance/.test(w.textContent) && /Pressure Washing/.test(w.textContent); }), 'Active plans lists them as waiting for the customer to sign');

  console.log('B. a new property');
  await click(A, '#gcmt [data-sec="build"]');
  await click(A, SEL + ' [data-pb="newprop"]');
  await A.page().locator(SEL + ' [data-pbnp="property"]').fill('9 Fake Road, Memphis, TN 38117'); await A.page().locator(SEL + ' [data-pbnp="client"]').fill('Fake Owner');
  await click(A, SEL + ' [data-pbmkt="residential"]');
  ok(await A.ev(() => document.querySelector('#gcpb [data-pbnp="property"]').value === '9 Fake Road, Memphis, TN 38117' && document.querySelector('#gcpb [data-pbmkt="residential"]').classList.contains('on')), 'Home / Business keeps the address typed');
  const nJobs = (cget('projects') || []).length;
  await click(A, SEL + ' [data-pb="next"]'); await waitFor(A, () => !!document.querySelector('#gcpb [data-pbon="roof"]'), null, 8000);
  ok(await A.ev(() => !(window._crm.projects || []).some(p => /9 Fake Road/.test(p.address || ''))), 'no job is made on Next');
  await click(A, SEL + ' [data-pbon="roof"]'); await click(A, SEL + ' [data-pb="next"]'); await click(A, SEL + ' [data-pb="next"]');
  lagNew = 1;
  await click(A, SEL + ' [data-pb="save"]'); await waitFor(A, () => !!document.querySelector('#gcpb [data-pbdone]'), null, 25000);
  const mine = (await A.ev(() => (window._crm.projects || []).filter(p => /9 Fake Road/.test(p.address || '')).map(p => p.id)));
  const q2 = kv('gc_maint').filter(c => mine.indexOf(c.pid) >= 0 && c.planId === 'roof');
  ok(calls.some(c => c.lag) && mine.length === 1 && q2.length === 1 && q2[0].price === 300, 'Save: one job made, "not in the cloud yet" waited out, the quote saved (300)', { mine, q2: q2.length, n: nJobs });
  ok(A.errs.length === 0, 'desktop: no page errors', A.errs);
  ok(A.dialogs.length === 0, 'desktop: no alert / confirm / prompt', A.dialogs);

  console.log('C. the job page opens the same builder');
  await A.ev(() => window._gcX9.maint.open('P2')); await waitFor(A, () => !!document.getElementById('gcpb'), null, 10000); await sleep(800);
  s = await st(A);
  ok(s && /Services/.test(s.step) && /22 Demo Lane/.test(s.text) && /Roof Tune-Up/.test(s.text) , 'the job’s 🛠 Maintenance → the Plan builder, step 2, for that job', s && s.text.slice(0, 200));
} catch (e) { ok(false, 'exception (desktop) ' + (e && e.stack || e)); } finally { await A.close(); }

console.log('D. phone (Admin): a home job');
const B = await computer('PBF-B', { build, mobile: true });
try {
  ok(await signIn(B, 'wjohnson@grayco-cs.com', 20000), 'admin signed in on a phone');
  await open(B);
  await B.page().screenshot({ path: SHOTS + 'planbuilder_after_phone_1.png', fullPage: true });
  await B.page().locator(SEL + ' [data-pbf="q"]').fill('demo lane'); await sleep(300);
  await click(B, SEL + ' [data-pbjob="P2"]'); await click(B, SEL + ' [data-pb="next"]'); await waitFor(B, () => !!document.querySelector('#gcpb [data-pbon="roof"]'), null, 8000);
  await click(B, SEL + ' [data-pbon="roof"]');
  let s = await st(B); ok(s.wide <= 2, 'phone: no sideways scroll on Services', s.wide);
  await B.page().screenshot({ path: SHOTS + 'planbuilder_after_phone_2.png', fullPage: true });
  await click(B, SEL + ' [data-pb="next"]'); await B.page().screenshot({ path: SHOTS + 'planbuilder_after_phone_3.png', fullPage: true });
  await click(B, SEL + ' [data-pb="next"]'); s = await st(B);
  ok(/Review/.test(s.step) && /\$300\.00/.test(s.text) && s.wide <= 2, 'phone: the review shows $300.00, no sideways scroll', s.wide);
  await B.page().screenshot({ path: SHOTS + 'planbuilder_after_phone_4.png', fullPage: true });
  await click(B, SEL + ' [data-pb="save"]'); await waitFor(B, () => !!document.querySelector('#gcpb [data-pbdone]'), null, 15000);
  ok(kv('gc_maint').some(c => c.pid === 'P2' && c.planId === 'roof' && c.status === 'quoted' && c.price === 300), 'phone: Save plan saves the quote');
  await B.page().screenshot({ path: SHOTS + 'planbuilder_after_phone_5.png', fullPage: true });
  ok(B.errs.length === 0, 'phone: no page errors', B.errs);
  ok(B.dialogs.length === 0, 'phone: no alert / confirm / prompt', B.dialogs);
} catch (e) { ok(false, 'exception (phone) ' + (e && e.stack || e)); } finally { await B.close(); }

console.log(`PLANBUILDERFIX ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
