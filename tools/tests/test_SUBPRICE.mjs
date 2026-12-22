// test_SUBPRICE.mjs <build-dir> [shots-dir] [before-build-dir] — patch SUBPRICE (owner 12/9: "On the sub portal I want a description for these
// companies to describe what they do when they sign up, if they can add prices for what they do, and they also can update their profiles with
// pricing. Show me what the sub portal looks like and the sign up for the subs.") in the browser: the BUILT bid site (subportal/) on
// qaa_world's in-memory Supabase with the real subportal.js behind it, and the CRM's gc-patch-subprice block. Made-up companies and people
// only ("Demo Drywall LLC" …); nothing leaves this computer, nobody is contacted.
//   1. sign-up (desktop + phone): "What your company does *" and "💲 Your prices (optional …)" with trade / item / unit / price / notes, add /
//      remove a row; Request Access without a description → the message, nothing made; with one + 2 prices → the profile has them
//   2. a supplier's sign-up: "Material / product", delivery fee / minimum order
//   3. Español: the sign-up's new parts in Spanish (no English words of this patch), units in Spanish
//   4. an existing sub with neither: the one-time banner on the job list; "Add them now" → My Documents' profile card in edit; "Not now" hides
//      it for good (kept on the profile); nothing e-mailed / texted
//   5. My Profile: edit a price, add one, "Call for price" → saved; "updated <date>" per row, "Prices last updated"; 🕘 Earlier prices lists
//      the archived one; a junk price → message, not saved
//   6. staff (Owner): Approved Subs shows the description + 💲 prices; trade filter + "Has prices" + lowest / median per unit; an estimate
//      shows "📋 Use as reference" with the source + date and never adds a line item; a superintendent gets no prices
//   7. another sub never sees them; the CRM block: the box on the sub's page, the 💲 Sub prices panel with the filter and lowest / median
//   + screenshots for the owner (deviceScaleFactor 2) when a shots dir is given; BEFORE (origin/main) My Profile when a before-build is given
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
import * as P3 from './lib/slice3/paths.mjs';   // libraries + screenshot folder (the old session folders are gone)
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, putRow, rowsOf, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', BEFORE = process.argv[4] ? path.resolve(process.argv[4]) : '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const F = W.fns(BUILD);
const FB = BEFORE ? W.fns(BEFORE) : null;
const PW = require(P3.PLAYWRIGHT);

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com', SUPT = 'super@grayco-cs.com';
const SUBA = 'office@demodrywall.test', SUBB = 'office@demoroof.test', SUBC = 'office@demopaint.test';
const T0 = '2026-11-20T15:00:00.000Z', T1 = '2026-12-02T15:00:00.000Z';
const DESC_A = 'We hang and finish drywall on commercial and multifamily jobs around Memphis. Crew of 8 with our own lifts and scaffolding. We also do metal stud framing and acoustical ceilings.';
W.H.resetCloud(); ['schedule', 'subs', 'vendors', 'leads', 'projects', 'estimates'].forEach(k => W.H.cset(k, []));
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u4', name: 'Demo Super', email: SUPT, role: 'Superintendent', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: SUPT, name: 'Demo Super', role: 'staff', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services', phone: '901-555-0199', authUserId: 'auth-own' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Own-Pass-1', id: 'auth-own' }; ACC[SUPT] = { pw: 'Sup-Pass-1', id: 'auth-supt' };
const subRow = (id, email, extra) => putRow('users', id, Object.assign({ id, role: 'sub', approved: true, email, emailVerifiedAt: ago(500), createdAt: ago(900), authUserId: 'auth-' + id }, extra), { user_id: id, email });
subRow('u_a', SUBA, { name: 'Dana Demo', company: 'Demo Drywall LLC', phone: '901-555-0142', businessCity: 'Memphis', businessState: 'TN', trades: ['Drywall', 'Framing'], description: DESC_A, serviceAreas: ['shelby', 'desoto'], serviceArea: 'Shelby County, DeSoto County', pricesUpdatedAt: T1,
  prices: [{ id: 'pa1', trade: 'Drywall', item: 'Hang & finish drywall (level 4)', unit: 'sq ft', price: 1.85, call: false, notes: 'Labor only · $1,500 minimum', createdAt: T0, updatedAt: T0 },
    { id: 'pa2', trade: 'Framing', item: 'Metal stud framing', unit: 'LF', price: 6.5, call: false, notes: 'Includes track and studs', createdAt: T0, updatedAt: T1 },
    { id: 'pa3', trade: 'Drywall', item: 'Patch & repair', unit: 'each', price: null, call: true, notes: 'Depends on size', createdAt: T0, updatedAt: T0 }] });
ACC[SUBA] = { pw: 'Sub-Pass-A1', id: 'auth-u_a' };
subRow('u_b', SUBB, { name: 'Rey Demo', company: 'Demo Walls & Ceilings Co', trades: ['Drywall'], description: 'Drywall and acoustical ceiling crew for tenant finish-outs and schools in Shelby and DeSoto counties.', pricesUpdatedAt: T1,
  prices: [{ id: 'pb1', trade: 'Drywall', item: 'Hang & finish drywall', unit: 'sq ft', price: 2.1, call: false, notes: 'Materials included', createdAt: T1, updatedAt: T1 }] });
ACC[SUBB] = { pw: 'Sub-Pass-B1', id: 'auth-u_b' };
subRow('u_c', SUBC, { name: 'Pat Demo', company: 'Demo Painting LLC', trades: ['Paint'], businessCity: 'Bartlett', businessState: 'TN' });
ACC[SUBC] = { pw: 'Sub-Pass-C1', id: 'auth-u_c' };
subRow('u_d', 'office@demointeriors.test', { name: 'Lee Demo', company: 'Demo Interiors Inc', trades: ['Drywall'], description: 'Interior finishes: drywall, ceilings and doors on commercial jobs.', pricesUpdatedAt: T0,
  prices: [{ id: 'pd1', trade: 'Drywall', item: 'Hang & finish drywall', unit: 'sq ft', price: 2.4, call: false, notes: '', createdAt: T0, updatedAt: T0 }, { id: 'pd2', trade: 'Drywall', item: 'Drywall crew (2 men)', unit: 'hour', price: 95, call: false, notes: 'T&M', createdAt: T0, updatedAt: T0 }] });
putRow('users', 'u_s', { id: 'u_s', role: 'supplier', approved: true, email: 'sales@demosupply.test', name: 'Sky Demo', company: 'Demo Building Supply', trades: ['Drywall'], emailVerifiedAt: ago(500), authUserId: 'auth-u_s',
  description: 'We sell drywall, metal studs, ceiling grid and tile with jobsite delivery across West Tennessee.', prices: [{ id: 'ps1', trade: '', item: 'Drywall 1/2" 4x8 sheet', unit: 'sheet', price: 14.25, call: false, notes: 'In stock', createdAt: T0, updatedAt: T0 }], pricesUpdatedAt: T0, deliveryFee: 75, minOrder: 500 }, { user_id: 'u_s', email: 'sales@demosupply.test' });
const far = DAY(300);
['u_a', 'u_b', 'u_c'].forEach(id => putRow('subdocs', id, { items: [{ id: 'd1', type: 'w9', label: 'W-9', fileName: 'w9.pdf', uploadedAt: ago(100) }, { id: 'd2', type: 'insurance_general', label: 'GL', fileName: 'gl.pdf', expirationDate: far, uploadedAt: ago(100) }] }, { user_id: id }));
putRow('jobs', 'j1', { id: 'j1', title: 'Demo Clinic Build-Out', address: '100 Demo Ave, Memphis, TN', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(8), bidDueTime: '14:00', grayCoRole: 'gc', projectType: 'commercial',
  tradesSought: 'Drywall, Framing, Paint, Acoustical ceilings', pmId: 'st_own', estimatorId: 'st_own', poNumber: 'Q910', postedAt: ago(30), postedBy: OWN, createdAt: ago(30),
  scope: 'New 6,000 sq ft clinic tenant finish-out: metal stud framing, drywall to level 4, acoustical ceilings and paint.', questionsDue: DAY(5), requirements: { coi: true } }, { job_id: 'j1' });
putRow('jobs', 'j2', { id: 'j2', title: 'Demo School Classroom Wing', address: '9 Demo School Rd, Bartlett, TN', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(14), grayCoRole: 'gc', projectType: 'commercial',
  tradesSought: 'Drywall, Paint', pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(60), postedBy: OWN, createdAt: ago(60), scope: 'Four new classrooms: framing, drywall and paint.' }, { job_id: 'j2' });
putRow('estimates', 'e1', { id: 'e1', jobId: 'j1', number: 'EST-2026-041', status: 'draft', lineItems: [], marginPct: 18, createdAt: ago(5) }, { job_id: 'j1' });

const errs = []; let dialogs = 0;
async function page(ctx, tag, lang){
  await ctx.addInitScript(l => { try { if (!sessionStorage.getItem('sp_set')) { localStorage.setItem('gc_lang', l); sessionStorage.setItem('sp_set', '1'); } } catch (e) {} }, lang || 'en');
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  await p.goto('https://bids.test/');
  return p;
}
const shot = async (p, n, full) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'subprice_' + n + '.png'), fullPage: full !== false }); };
const nav = async (p, id) => { await p.click(`[data-nav="${id}"]`); await sleep(1300); };
const body = p => p.evaluate(() => document.body.innerText);
const HI = { deviceScaleFactor: 2 };

const browser = await PW.chromium.launch();
try {
  /* ── 1. sign-up, desktop ── */
  const c1 = await W.bidsCtx(browser, BUILD, F, 'desktop', HI);
  const S = await page(c1, 'signup');
  await S.waitForSelector('input[type=email]', { timeout: 30000 });
  await S.click('text=Request Access'); await sleep(800);
  const sTxt = await body(S);
  ok('1a the sign-up has "What your company does *" (example placeholder) and "💲 Your prices (optional — helps us send you the right jobs)"', /What your company does/.test(sTxt) && /Your prices \(optional — helps us send you the right jobs\)/.test(sTxt)
    && /Hang & finish drywall|Example: We hang/.test(await S.$eval('[data-sp-desc]', e => e.placeholder) + (await S.$eval('[data-sp-f="item"]', e => e.placeholder))), sTxt.slice(0, 600));
  const units = await S.$eval('[data-sp-f="unit"]', e => [...e.options].map(o => o.value));
  ok('1b price row: trade · item / work · unit (sq ft, sq, LF, each, hour, day, lump sum, per job) · price · notes · call for price', ['sq ft', 'sq', 'LF', 'each', 'hour', 'day', 'lump sum', 'per job'].every(u => units.includes(u))
    && !!(await S.$('[data-sp-f="trade"]')) && !!(await S.$('[data-sp-f="price"]')) && !!(await S.$('[data-sp-f="notes"]')) && !!(await S.$('[data-sp-f="call"]')), units);
  await S.fill('[data-su="company"]', 'Demo Drywall Pros LLC'); await S.fill('[data-su="name"]', 'Jo Demo'); await S.fill('[data-su="email"]', 'jo@demodrywallpros.test'); await S.fill('[data-su="phone"]', '901-555-0177');
  await S.fill('[data-su="city"]', 'Memphis'); await S.fill('[data-su="state"]', 'TN'); await S.fill('[data-su="crew"]', '6');
  await S.click('[data-su-trade="Drywall"]').catch(async () => { await S.fill('[data-su="tradeOther"]', 'Drywall'); });
  await S.fill('[data-su="area"]', 'Shelby, DeSoto, Fayette'); await S.fill('[data-su="pw"]', 'Demo-Pass-777');
  const n0 = rowsOf('users').length;
  await S.click('button:has-text("Request Access") >> nth=-1'); await sleep(900);
  const e1 = await body(S);
  ok('1c Request Access with no description → "Tell us what your company does", nothing made', /Tell us what your company does/.test(e1) && rowsOf('users').length === n0, e1.slice(-500));
  await S.fill('[data-sp-desc]', 'Short.'); await S.click('button:has-text("Request Access") >> nth=-1'); await sleep(600);
  ok('1d a too-short description → "at least 40 characters"', /at least 40 characters/.test(await body(S)));
  await S.fill('[data-sp-desc]', 'We hang and finish drywall and frame metal studs for commercial tenant finish-outs in the Memphis area. Crew of 6, our own lifts.');
  await S.selectOption('[data-sp-row="0"] [data-sp-f="trade"]', 'Drywall').catch(() => {});
  await S.fill('[data-sp-row="0"] [data-sp-f="item"]', 'Hang & finish drywall'); await S.selectOption('[data-sp-row="0"] [data-sp-f="unit"]', 'sq ft');
  await S.fill('[data-sp-row="0"] [data-sp-f="price"]', '1.90'); await S.fill('[data-sp-row="0"] [data-sp-f="notes"]', 'Labor only, $1,200 minimum');
  await S.click('[data-sp-add]'); await S.click('[data-sp-add]');
  ok('1e "+ Add a price" adds rows; ✕ Remove takes one off', (await S.$$('[data-sp-row]')).length === 3);
  await S.click('[data-sp-row="2"] [data-sp-del]');
  await S.fill('[data-sp-row="1"] [data-sp-f="item"]', 'Patch & repair'); await S.check('[data-sp-row="1"] [data-sp-f="call"]');
  await S.fill('[data-sp-row="1"] [data-sp-f="price"]', '').catch(() => {});
  ok('1f "Call for price" turns the price box off', await S.$eval('[data-sp-row="1"] [data-sp-f="price"]', e => e.disabled));
  await S.fill('[data-sp-row="0"] [data-sp-f="price"]', '2500000'); await sleep(200);
  ok('1g over $1,000,000 → "is that right?" (a warning, not a block)', /Over \$1,000,000 — is that right\?/.test(await body(S)));
  await S.fill('[data-sp-row="0"] [data-sp-f="price"]', '1.90');
  await shot(S, 'd1_signup_desktop_AFTER');
  await S.click('button:has-text("Request Access") >> nth=-1');
  const made = await until(() => rowsOf('users').find(r => r.email === 'jo@demodrywallpros.test'), 15000);
  ok('1h signed up: the profile has the description and 2 prices (numbers, call for price, dates)', !!made && /hang and finish drywall/.test(made.data.description) && made.data.prices.length === 2 && made.data.prices[0].price === 1.9 && made.data.prices[0].unit === 'sq ft' && made.data.prices[1].call === true && !!made.data.prices[0].updatedAt, made && made.data);
  await c1.close();

  /* ── phone sign-up (screens) + supplier ── */
  const c2 = await W.bidsCtx(browser, BUILD, F, 'phone', HI);
  const P = await page(c2, 'signup-phone');
  await P.waitForSelector('input[type=email]', { timeout: 30000 }); await P.click('text=Request Access'); await sleep(800);
  await P.fill('[data-sp-desc]', 'We hang and finish drywall on commercial and multifamily jobs around Memphis. Crew of 8.');
  await P.fill('[data-sp-row="0"] [data-sp-f="item"]', 'Hang & finish drywall'); await P.fill('[data-sp-row="0"] [data-sp-f="price"]', '1.85');
  const wide = await P.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok('2a phone width: no sideways scroll on the sign-up with the price rows', wide);
  await shot(P, 'd2_signup_phone_AFTER');
  await P.click('[data-acct="supplier"]'); await sleep(400);
  const supTxt = await body(P);
  ok('2b a supplier: "Material / product" and "Delivery fee / minimum order"', /Material \/ product/.test(supTxt) && /Delivery fee \/ minimum order/.test(supTxt) && !!(await P.$('[data-sp-f="deliveryFee"]')) && !!(await P.$('[data-sp-f="minOrder"]')), supTxt.slice(0, 400));
  await shot(P, 'd3_signup_phone_supplier_AFTER');
  await c2.close();

  /* ── 3. Español ── */
  const c3 = await W.bidsCtx(browser, BUILD, F, 'phone');
  const E = await page(c3, 'signup-es', 'es');
  await E.waitForSelector('input[type=email]', { timeout: 30000 }); await E.click('text=Solicitar Acceso'); await sleep(800);
  const esTxt = (await body(E)) + '\n' + (await E.$eval('[data-sp-desc]', e => e.placeholder)) + '\n' + (await E.$$eval('[data-sp-prices] input,[data-sp-prices] select', l => l.map(e => e.placeholder || [...(e.options || [])].map(o => o.textContent).join(' ')).join('\n')));
  const enWords = /What your company does|Your prices|Item \/ work|Call for price|Add a price|Remove|Notes|lump sum|per job|hour|Example|Labor only|Material \/ product/;
  ok('3a Español: the new parts in Spanish ("Qué hace su compañía", "Sus precios", units pie² / pie lineal / suma global), no English of this patch', /Qué hace su compañía/.test(esTxt) && /Sus precios \(opcional/.test(esTxt) && /pie²/.test(esTxt) && /pie lineal/.test(esTxt) && /suma global/.test(esTxt) && /Llamar para precio/.test(esTxt) && !enWords.test(esTxt), esTxt.match(enWords));
  await E.click('[data-acct="supplier"]'); await sleep(300);
  const esSup = await body(E);
  ok('3b Español supplier: "Material / producto", "Cargo de entrega / pedido mínimo"', /Material \/ producto/.test(esSup) && /Cargo de entrega \/ pedido mínimo/.test(esSup));
  await shot(E, 'd4_signup_phone_es_AFTER');
  await c3.close();

  /* ── 4. the banner (an existing sub with neither) ── */
  const c4 = await W.bidsCtx(browser, BUILD, F, 'desktop', HI);
  const C = await page(c4, 'sub-c');
  await W.bidsLogin(C, SUBC, 'Sub-Pass-C1'); await C.waitForSelector('[data-nav="jobs"]', { timeout: 30000 }); await sleep(1500);
  ok('4a an existing sub with no description / area / prices: the banner "Add a short description, your service area and your prices" on the job list (SUBTRADES: a sub approved before this release gets the banner, not the gate)', !!(await C.$('[data-sp-banner]')) && /Add a short description, your service area and your prices/.test(await body(C)) && !(await C.$('[data-finish-profile]')));
  await shot(C, 'a2_joblist_with_banner_AFTER', false);
  await C.click('[data-sp-banner-go]'); await sleep(1500);
  ok('4b "Add them now" → My Documents, the profile card open for editing', !!(await C.$('[data-sp-profile] [data-sp-desc]')));
  await C.fill('[data-sp-desc]', 'Interior and exterior painting for commercial and multifamily jobs. Crew of 5 with our own sprayers and lifts.');
  await C.fill('[data-sp-row="0"] [data-sp-f="item"]', 'Paint walls (2 coats)'); await C.fill('[data-sp-row="0"] [data-sp-f="price"]', '0.95');
  await C.click('[data-sp-save]'); await sleep(2500);
  const pc = rowData('users/u_c');
  ok('4c saved from My Documents: description + price on the profile, the banner turned off', /Interior and exterior painting/.test(pc.description) && pc.prices.length === 1 && pc.prices[0].price === 0.95 && !!pc.spBannerOffAt, pc);
  await nav(C, 'jobs');
  ok('4d the banner does not come back', !(await C.$('[data-sp-banner]')));
  await c4.close();
  const c4b = await W.bidsCtx(browser, BUILD, F, 'desktop');
  subRow('u_n', 'office@demonudge.test', { name: 'Nia Demo', company: 'Demo Concrete LLC', trades: ['Concrete'] }); ACC['office@demonudge.test'] = { pw: 'Sub-Pass-N1', id: 'auth-u_n' };
  const N = await page(c4b, 'sub-n');
  await W.bidsLogin(N, 'office@demonudge.test', 'Sub-Pass-N1'); await N.waitForSelector('text=/ready to bid|Get ready to bid|W-9/', { timeout: 30000 }); await sleep(1500);
  /* the "ready to bid" checklist comes first for a sub with papers missing: one box on top, not two */
  ok('4e a new sub without papers sees the checklist, not the price banner on top of it', !(await N.$('[data-sp-banner]')) && dialogs === 0);
  await c4b.close();

  /* ── 5. My Profile (Demo Drywall LLC) ── */
  const c5 = await W.bidsCtx(browser, BUILD, F, 'desktop', HI);
  const A = await page(c5, 'sub-a');
  await W.bidsLogin(A, SUBA, 'Sub-Pass-A1'); await A.waitForSelector('[data-nav="jobs"]', { timeout: 30000 }); await sleep(1800);
  ok('5a a sub with a description and prices: no banner', !(await A.$('[data-sp-banner]')));
  await shot(A, 'a_sub_joblist_AFTER', false);
  await A.click('text=Demo Clinic Build-Out'); await sleep(2500);
  await shot(A, 'b_sub_job_detail_AFTER', false);
  await A.click('[data-nav="jobs"]').catch(() => {}); await sleep(600);
  await nav(A, 'mySettings'); await A.waitForSelector('[data-sp-profile]', { timeout: 15000 });
  const pTxt = await body(A);
  ok('5b My Documents → "What we do & our prices": the description, each price with "updated <date>", "Prices last updated"', pTxt.includes(DESC_A) && /Prices last updated/.test(pTxt) && (await A.$$('[data-sp-upd-ro]')).length === 3 && /Call for price/.test(pTxt) && /\$1\.85 \/ sq ft/.test(pTxt), pTxt.slice(0, 900));
  const card = await A.$('[data-sp-profile]'); await card.scrollIntoViewIfNeeded();
  if (SHOTS) await card.screenshot({ path: path.join(SHOTS, 'subprice_c2_my_profile_prices_AFTER.png') });
  await shot(A, 'c2_my_profile_page_AFTER');
  await A.click('[data-sp-edit]'); await sleep(400);
  await A.fill('[data-sp-row="0"] [data-sp-f="price"]', '1.95');
  await A.click('[data-sp-add]'); await A.fill('[data-sp-row="3"] [data-sp-f="item"]', 'Level 5 finish'); await A.fill('[data-sp-row="3"] [data-sp-f="price"]', 'abc');
  await A.click('[data-sp-save]'); await sleep(600);
  ok('5c a junk price → the message, not saved', /Enter a dollar amount/.test(await body(A)) && rowData('users/u_a').prices[0].price === 1.85);
  await A.fill('[data-sp-row="3"] [data-sp-f="price"]', '650'); await A.selectOption('[data-sp-row="3"] [data-sp-f="unit"]', 'day'); await A.selectOption('[data-sp-row="3"] [data-sp-f="trade"]', 'Drywall');
  if (SHOTS) await (await A.$('[data-sp-profile]')).screenshot({ path: path.join(SHOTS, 'subprice_c3_my_profile_editing_AFTER.png') });
  await A.click('[data-sp-save]');
  const saved = await until(() => { const d = rowData('users/u_a'); return d && d.prices.length === 4 && d.prices[0].price === 1.95 ? d : null; }, 15000);
  const hist = rowData('subprice-hist/u_a');
  ok('5d saved: the changed price has today\'s date, the others keep theirs; the old $1.85 is archived (subprice-hist)', !!saved && saved.prices[0].updatedAt > T1 && saved.prices[1].updatedAt === T1 && saved.prices[3].item === 'Level 5 finish'
    && !!hist && hist.items.length === 1 && hist.items[0].price === 1.85 && hist.items[0].why === 'changed', { saved, hist });
  await A.reload(); await A.waitForSelector('[data-nav="mySettings"]', { timeout: 30000 }); await nav(A, 'mySettings'); await A.waitForSelector('[data-sp-hist]', { timeout: 15000 });
  await A.click('[data-sp-hist]'); await A.waitForSelector('[data-sp-hist-list]', { timeout: 10000 });
  ok('5e 🕘 Earlier prices lists the archived one', /changed: Drywall · Hang & finish drywall \(level 4\) — \$1\.85 \/ sq ft/.test(await body(A)));
  await c5.close();

  /* ── 6. staff ── */
  const c6 = await W.bidsCtx(browser, BUILD, F, 'desktop', HI);
  const G = await page(c6, 'owner');
  await W.bidsLogin(G, OWN, 'Own-Pass-1'); await G.waitForSelector('[data-nav="subs"]', { timeout: 30000 }); await sleep(1500);
  await nav(G, 'subs'); await G.waitForSelector('[data-sp-staffbar]', { timeout: 15000 });
  ok('6a Approved Subs: the description on the card, 💲 Prices (n)', /What they do: We hang and finish drywall/.test(await body(G)) && !!(await G.$('[data-sp-staffprices="u_a"]')));
  await G.click('[data-sp-staffprices="u_a"]'); await sleep(300);
  await G.selectOption('[data-sp-trade]', 'Drywall'); await sleep(400);
  const stTxt = await G.$eval('[data-sp-stats]', e => e.innerText);
  ok('6b trade filter Drywall: lowest / median per unit across subs (sq ft: $1.95 / $2.10 / $2.40 → lowest $1.95 Demo Drywall LLC, median $2.10)', /per sq ft: lowest \$1\.95 \(Demo Drywall LLC\) · median \$2\.10 · \d+ prices, 3 subs/.test(stTxt) && /per hour: lowest \$95/.test(stTxt), stTxt);
  await G.check('[data-sp-has]'); await sleep(300);
  const shown = await G.$$eval('[data-sp-staffbox]', l => l.map(e => e.getAttribute('data-sp-staffbox')));
  ok('6c "Has prices" + Drywall: only the subs with prices (Demo Painting not listed)', shown.includes('u_a') && shown.includes('u_b') && !shown.includes('u_c'), shown);
  await shot(G, 'e1_staff_bidsite_subs_prices_AFTER');
  await nav(G, 'suppliers'); await sleep(600);
  ok('6d Suppliers: description, prices, delivery fee / minimum order', /Delivery fee: \$75/.test(await body(G)) && /Minimum order: \$500/.test(await body(G)));
  await nav(G, 'estimating'); await G.click('text=EST-2026-041'); await G.waitForSelector('[data-sp-estref]', { timeout: 15000 });
  await G.click('[data-sp-useref="u_a"]'); await sleep(300);
  const ref = await G.$eval('[data-sp-ref-rows="u_a"]', e => e.innerText);
  ok('6e the estimate: "📋 Use as reference" shows the number with its source + date; no line item is added', /\$1\.95 \/ sq ft/.test(ref) && /Source: Demo Drywall LLC price list, updated/.test(ref) && !(await G.$$eval('input', l => l.some(e => e.value === '1.95'))) && (rowData('estimates/e1') || {}).lineItems.length === 0, ref);
  await shot(G, 'e3_staff_estimate_reference_AFTER', false);
  await c6.close();
  const c6b = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const SP = await page(c6b, 'super');
  await W.bidsLogin(SP, SUPT, 'Sup-Pass-1'); await SP.waitForSelector('[data-nav="subs"]', { timeout: 30000 }); await sleep(1200); await nav(SP, 'subs');
  ok('6f a superintendent: the description, but no 💲 prices', /What they do: We hang and finish drywall/.test(await body(SP)) && !(await SP.$('[data-sp-staffprices]')) && !/\$1\.95/.test(await body(SP)));
  await c6b.close();

  /* ── 7. another sub; the CRM block ── */
  const c7 = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const B = await page(c7, 'sub-b');
  await W.bidsLogin(B, SUBB, 'Sub-Pass-B1'); await B.waitForSelector('[data-nav="jobs"]', { timeout: 30000 }); await sleep(1500);
  const bAll = await B.evaluate(() => document.body.innerText);
  ok('7a another sub never sees Demo Drywall LLC\'s description or prices', !/We hang and finish drywall on commercial and multifamily/.test(bAll) && !/1\.95/.test(bAll));
  await c7.close();
  const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  const blk = html.slice(html.indexOf('<script id="gc-patch-subprice">'), html.indexOf('</script>', html.indexOf('<script id="gc-patch-subprice">')) + 9);
  const core = fs.readFileSync(path.join(BUILD, 'subprice-core.js'), 'utf8');
  const feedA = require(path.join(BUILD, 'netlify/functions/_lib/portalsubs.js')).feedOf({ profiles: rowsOf('users').map(r => r.data), auths: [], docs: {}, team: [], staff: [OWN] });
  const SM = require(path.join(BUILD, 'sub-match.js'));
  const recs = SM.portalApply(feedA, [], { at: new Date().toISOString() }).add;
  const crmPage = async (who) => {
    const cx = await browser.newContext({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 });
    const pg = await cx.newPage(); pg.on('pageerror', e => errs.push('crm: ' + e.message));
    await pg.setContent('<!doctype html><html><head><meta charset="utf-8"></head><body style="font:13px Inter,Arial,sans-serif;background:#f8fafc;padding:16px"><div id="host"></div></body></html>');
    await pg.evaluate(([recs, who]) => { window._crm = { vendors: recs }; window.__GC_AUTH__ = { isAdmin: () => who === 'owner' }; window._gcMeNow = { role: who === 'owner' ? 'Admin' : 'Superintendent' };
      window._gcPortalSub = { detail: w => '<div class="gcps-box"><h4>🔗 Portal account</h4><div>' + (w.portal ? w.portal.status : '') + '</div></div>', chips: () => '', button: () => '<button>↻ Bring in portal subs</button>' }; }, [recs, who]);
    await pg.addScriptTag({ content: core }); await pg.addScriptTag({ content: blk.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '') });
    return { cx, pg };
  };
  const { cx: cc, pg: Q } = await crmPage('owner');
  const recA = recs.find(r => r.portal && r.portal.userId === 'u_a');
  await Q.evaluate(id => { const r = window._crm.vendors.find(x => x.id === id); document.getElementById('host').innerHTML = '<h3 style="margin:0 0 6px">' + r.name + '</h3>' + window._gcPortalSub.chips(r) + window._gcPortalSub.detail(r) + '<div style="margin-top:14px">' + window._gcPortalSub.button() + '</div>'; }, recA.id);
  const qTxt = await Q.evaluate(() => document.body.innerText);
  ok('7b CRM (Owner): the sub\'s page shows "What they do & their prices" — description, each price with "updated", "Prices last updated", staff-only note', /What they do & their prices/.test(qTxt) && qTxt.includes(DESC_A.slice(0, 60)) && /Prices last updated/.test(qTxt) && /updated /.test(qTxt) && /Call for price/.test(qTxt) && /never shown to customers or other subs/.test(qTxt), qTxt.slice(0, 800));
  await Q.click('[data-gcsp-toggle]'); await sleep(200); await Q.selectOption('[data-gcsp-trade]', 'Drywall'); await sleep(200);
  const qs = await Q.$eval('[data-gcsp-stats]', e => e.innerText);
  ok('7c CRM 💲 Sub prices: trade filter → lowest / median per unit across subs', /per sq ft: lowest \$1\.95 \(Demo Drywall LLC\) · median \$2\.10/.test(qs), qs);
  ok('7d CRM: no navy in the new block (staff UI rule)', !/#140665|#1e3a8a|#0a0338|navy/i.test(blk));
  if (SHOTS) await Q.screenshot({ path: path.join(SHOTS, 'subprice_e2_staff_crm_sub_record_AFTER.png'), fullPage: true });
  await cc.close();
  const { cx: cs, pg: Qs } = await crmPage('super');
  const sBox = await Qs.evaluate(id => { const r = window._crm.vendors.find(x => x.id === id); return window._gcPortalSub.detail(r) + window._gcPortalSub.button(); }, recA.id);
  ok('7e CRM superintendent: no prices box, no 💲 Sub prices', !/gcsp-box|data-gcsp-toggle/.test(sBox), sBox.slice(0, 300));
  await cs.close();

  /* ── BEFORE (origin/main) — the owner's comparison shots ── */
  if (BEFORE && SHOTS) {
    const cb = await W.bidsCtx(browser, BEFORE, FB, 'desktop', HI);
    const Bf = await page(cb, 'before');
    await W.bidsLogin(Bf, SUBB, 'Sub-Pass-B1'); await Bf.waitForSelector('[data-nav="mySettings"]', { timeout: 30000 }); await sleep(1500);
    await shot(Bf, 'a0_sub_joblist_BEFORE', false);
    await nav(Bf, 'mySettings'); await sleep(1200); await shot(Bf, 'c1_my_profile_page_BEFORE');
    await Bf.click('[data-nav="jobs"]').catch(() => {}); await sleep(600); await Bf.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
    await cb.close();
    const cb2 = await W.bidsCtx(browser, BEFORE, FB, 'desktop', HI);
    const Bs = await cb2.newPage(); await Bs.goto('https://bids.test/'); await Bs.waitForSelector('input[type=email]', { timeout: 30000 }); await Bs.click('text=Request Access'); await sleep(900);
    await shot(Bs, 'd0_signup_desktop_BEFORE');
    await cb2.close();
  }
} finally { await browser.close(); }
ok('Z no page errors, no blocking popups', !errs.length && dialogs === 0, { errs, dialogs });
const pass = R.filter(Boolean).length;
console.log(`\n${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
