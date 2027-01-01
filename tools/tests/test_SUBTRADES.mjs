// test_SUBTRADES.mjs <build-dir> [shots-dir] — patch SUBTRADES (owner 12/9) in the browser: the BUILT bid site (subportal/) on qaa_world's
// in-memory Supabase with the real subportal.js behind it. Made-up companies and people only; nothing leaves this computer, nobody is contacted.
//   1. sign-up (desktop + phone): the trades as ONE grouped master list (Site work, Concrete, … Engineering), the service-area picker (chips
//      by state + "Will travel") — required: Request Access without an area → the message, nothing made; a typed trade is kept on the sub
//      and is NOT a button for the next sign-up
//   2. Español: group, trade and area names in Spanish
//   3. "Finish your profile": a sub approved from this release on (mustFinish) with no description / area gets the required page (inline, no
//      popup) — no jobs until it is done; saved → the job list; a sub approved before this release gets only the banner
//   4. the job list flags the service area (📍 in your area) — never hides a job
//   + screenshots for the owner (deviceScaleFactor 2) when a shots dir is given (subtrades_*.png)
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
import * as P3 from './lib/slice3/paths.mjs';   // libraries + screenshot folder (the old session folders are gone)
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, putRow, rowsOf, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const F = W.fns(BUILD);
const PW = require(P3.PLAYWRIGHT);

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com';
W.H.resetCloud(); ['schedule', 'subs', 'vendors', 'leads', 'projects', 'estimates'].forEach(k => W.H.cset(k, []));
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services', phone: '901-555-0199', authUserId: 'auth-own' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Own-Pass-1', id: 'auth-own' };
const subRow = (id, email, pw, extra) => { putRow('users', id, Object.assign({ id, role: 'sub', approved: true, email, emailVerifiedAt: ago(500), createdAt: ago(900), authUserId: 'auth-' + id }, extra), { user_id: id, email }); ACC[email] = { pw, id: 'auth-' + id }; };
/* approved from this release on (the approval marked mustFinish); typed "Painting" + "Insurance work" years ago */
subRow('u_mf', 'office@demofinish.test', 'Sub-Pass-F1', { name: 'Fran Demo', company: 'Demo Finish Painting LLC', phone: '901-555-0161', businessCity: 'Germantown', businessState: 'TN', trades: ['Painting', 'Insurance work'], mustFinish: true, mustFinishAt: ago(2) });
/* approved before this release: no description / area → the banner, not the gate */
subRow('u_old', 'office@demoold.test', 'Sub-Pass-O1', { name: 'Ollie Demo', company: 'Demo Old Paint Co', trades: ['Paint'] });
/* a phone screenshot of the gate */
subRow('u_mf2', 'office@demofinish2.test', 'Sub-Pass-F2', { name: 'Gabi Demo', company: 'Demo Cocina Tile LLC', businessCity: 'Memphis', businessState: 'TN', trades: ['Tile'], lang: 'es', mustFinish: true, mustFinishAt: ago(2) });
const far = DAY(300);
['u_mf', 'u_old', 'u_mf2'].forEach(id => putRow('subdocs', id, { items: [{ id: 'd1', type: 'w9', label: 'W-9', fileName: 'w9.pdf', uploadedAt: ago(100) }, { id: 'd2', type: 'insurance_general', label: 'GL', fileName: 'gl.pdf', expirationDate: far, uploadedAt: ago(100) }, { id: 'd3', type: 'insurance_workers_comp', label: 'WC', fileName: 'wc.pdf', expirationDate: far, uploadedAt: ago(100) }] }, { user_id: id }));
putRow('jobs', 'j1', { id: 'j1', title: 'Demo Clinic Repaint', address: '100 Demo Ave, Germantown, TN 38138', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(8), grayCoRole: 'gc', projectType: 'commercial',
  tradesSought: 'Paint', pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(30), postedBy: OWN, createdAt: ago(30), scope: 'Repaint a 6,000 sq ft clinic: walls, doors and frames.' }, { job_id: 'j1' });
putRow('jobs', 'j2', { id: 'j2', title: 'Demo Hotel Paint (Nashville)', address: '9 Demo Blvd, Nashville, TN 37203', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(14), grayCoRole: 'gc', projectType: 'commercial',
  tradesSought: 'Paint', pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(60), postedBy: OWN, createdAt: ago(60), scope: 'Corridor repaint, 4 floors.' }, { job_id: 'j2' });

const errs = []; let dialogs = 0;
async function page(ctx, tag, lang){
  await ctx.addInitScript(l => { try { if (!sessionStorage.getItem('st_set')) { localStorage.setItem('gc_lang', l); sessionStorage.setItem('st_set', '1'); } } catch (e) {} }, lang || 'en');
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  await p.goto('https://bids.test/');
  return p;
}
const shot = async (p, n, full) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'subtrades_' + n + '.png'), fullPage: full !== false }); };
const body = p => p.evaluate(() => document.body.innerText);
const HI = { deviceScaleFactor: 2 };
const DESC = 'We paint commercial and multifamily interiors and exteriors around Memphis. Crew of 7, our own sprayers and lifts.';
const browser = await PW.chromium.launch();
try {
  /* ── 1. sign-up, desktop ── */
  const c1 = await W.bidsCtx(browser, BUILD, F, 'desktop', HI);
  const S = await page(c1, 'signup');
  await S.waitForSelector('input[type=email]', { timeout: 30000 });
  await S.click('text=Request Access'); await S.waitForSelector('[data-su-group]', { timeout: 15000 }); await sleep(500);
  const groups = await S.$$eval('[data-su-group]', l => l.map(e => e.getAttribute('data-su-group')));
  const chips = await S.$$eval('[data-su-trade]', l => l.map(e => e.getAttribute('data-su-trade')));
  ok('1a the trades: ONE grouped master list (Site & civil → Specialty & restoration), every chip a master trade (Paint, Masonry (CMU / brick), Shingle roofing …)', groups[0] === 'site' && ['structure', 'exterior', 'interior', 'mep', 'specialty'].every(g => groups.includes(g)) && chips.includes('Sitework & earthwork')   /* patch SITETRADES: six groups */ && chips.includes('Paint') && chips.includes('Masonry (CMU / brick)') && chips.includes('Shingle roofing') && !chips.includes('Painting') && !chips.includes('Cmu'), { groups, n: chips.length });
  const areaGroups = await S.$$eval('[data-su-area-group]', l => l.map(e => e.getAttribute('data-su-area-group')));
  const areas = await S.$$eval('[data-su-area]', l => l.map(e => e.textContent));
  ok('1b the service area: chips grouped by state (Memphis metro, Shelby, DeSoto, Fayette, Tipton, Marshall, Crittenden, Tunica, West TN, North MS, East AR, Nashville metro, Jackson TN, statewide TN / MS / AR) + "Will travel"', areaGroups.join() === 'tn,ms,ar'
    && ['Memphis metro (all)', 'Shelby County', 'DeSoto County', 'Fayette County', 'Tipton County', 'Marshall County (MS)', 'Crittenden County', 'Tunica County', 'West Tennessee', 'North Mississippi', 'East Arkansas', 'Nashville metro', 'Jackson, TN (Madison County)', 'Statewide TN', 'Statewide MS', 'Statewide AR'].every(a => areas.includes(a))
    && !!(await S.$('[data-su="travel"]')) && !!(await S.$('[data-su="miles"]')), areas);
  await S.fill('[data-su="company"]', 'Demo Brush Works LLC'); await S.fill('[data-su="name"]', 'Bo Demo'); await S.fill('[data-su="email"]', 'bo@demobrush.test'); await S.fill('[data-su="phone"]', '901-555-0178');
  await S.fill('[data-su="city"]', 'Memphis'); await S.fill('[data-su="state"]', 'TN'); await S.fill('[data-su="crew"]', '7');
  await S.click('[data-su-trade="Paint"]'); await S.fill('[data-su="tradeOther"]', 'Faux finishes');
  await S.fill('[data-sp-desc]', DESC); await S.fill('[data-su="pw"]', 'Demo-Pass-778');
  const n0 = rowsOf('users').length;
  await S.click('button:has-text("Request Access") >> nth=-1'); await sleep(900);
  const e1 = await body(S);
  ok('1c Request Access without a service area → "Pick where you work …" (inline, red box), nothing made', /Pick where you work/.test(e1) && !!(await S.$('[data-su-area-err]')) && rowsOf('users').length === n0 && dialogs === 0, e1.slice(-400));
  /* a sub ticked "Will travel", typed no miles and was told to pick an area (12/31) */
  await S.click('[data-su="travel"]'); await S.click('button:has-text("Request Access") >> nth=-1'); await sleep(600);
  const e2 = await body(S); ok('1c2 "Will travel" without miles: it says to type how many miles', /You ticked "Will travel": type how many miles/.test(e2) && !/Pick where you work \(/.test(e2) && rowsOf('users').length === n0, e2.slice(-500)); await S.click('[data-su="travel"]');
  await S.click('[data-su-area="shelby"]'); await S.click('[data-su-area="desoto"]'); await S.fill('[data-su="miles"]', '60');
  await shot(S, 'a1_signup_desktop');
  await S.click('button:has-text("Request Access") >> nth=-1');
  const made = await until(() => rowsOf('users').find(r => r.email === 'bo@demobrush.test'), 15000);
  ok('1d signed up: serviceAreas shelby + desoto, travel 60 miles, the area text; the trades "Paint" + the typed "Faux finishes" kept on the sub', !!made && made.data.serviceAreas.join() === 'shelby,desoto' && made.data.travelMiles === 60 && /Shelby County/.test(made.data.serviceArea) && made.data.trades.includes('Paint') && made.data.trades.includes('Faux finishes'), made && made.data);
  ok('1e the typed trade waits for the office (one review item) and is NOT a button for the next sign-up', rowsOf('trade-review').some(r => r.data.norm === 'faux finishes' && r.data.status === 'open'));
  await c1.close();
  const c1b = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const S2 = await page(c1b, 'signup2'); await S2.waitForSelector('input[type=email]', { timeout: 30000 }); await S2.click('text=Request Access'); await S2.waitForSelector('[data-su-group]', { timeout: 15000 });
  ok('1f the next sign-up: no "Faux finishes" button', !(await S2.$$eval('[data-su-trade]', l => l.some(e => /faux/i.test(e.getAttribute('data-su-trade'))))));
  await c1b.close();

  /* ── phone sign-up + supplier ── */
  const c2 = await W.bidsCtx(browser, BUILD, F, 'phone', HI);
  const P = await page(c2, 'signup-phone');
  await P.waitForSelector('input[type=email]', { timeout: 30000 }); await P.click('text=Request Access'); await P.waitForSelector('[data-su-group]', { timeout: 15000 }); await sleep(400);
  await P.click('[data-su-trade="Drywall"]'); await P.click('[data-su-area="memphis-metro"]');
  const wide = await P.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok('2a phone width: no sideways scroll with the grouped trades and the area picker', wide);
  await shot(P, 'a2_signup_phone');
  await P.click('[data-acct="supplier"]'); await sleep(500);
  const supG = await P.$$eval('[data-su-group]', l => l.map(e => e.getAttribute('data-su-group')));
  ok('2b a supplier: the supplier section first (Lumber & building materials, HVAC equipment & supplies …)', supG[0] === 'supply' && !!(await P.$('[data-su-trade="HVAC equipment & supplies"]')), supG);
  await c2.close();

  /* ── Español ── */
  const c3 = await W.bidsCtx(browser, BUILD, F, 'phone', HI);
  const E = await page(c3, 'signup-es', 'es');
  await E.waitForSelector('input[type=email]', { timeout: 30000 }); await E.click('text=Solicitar Acceso'); await E.waitForSelector('[data-su-group]', { timeout: 15000 }); await sleep(400);
  const esTxt = await body(E);
  ok('3a Español: groups, trades and areas in Spanish (Terreno y obra civil, Pintura, Albañilería, Condado de Shelby, Todo Tennessee …)', /Terreno y obra civil/i.test(esTxt) && /Pintura/.test(esTxt) && /Albañilería/.test(esTxt) && /Condado de Shelby/.test(esTxt) && /Todo Tennessee/.test(esTxt) && !/Shingle roofing|Site work|Will travel|Service area/.test(esTxt), esTxt.match(/Shingle roofing|Site work|Will travel|Service area/) || esTxt.slice(0, 1500));
  await shot(E, 'a3_signup_phone_es');
  await c3.close();

  /* ── 4. "Finish your profile" (approved from this release on) ── */
  const c4 = await W.bidsCtx(browser, BUILD, F, 'desktop', HI);
  const G = await page(c4, 'finish');
  await W.bidsLogin(G, 'office@demofinish.test', 'Sub-Pass-F1');
  await G.waitForSelector('[data-finish-profile]', { timeout: 30000 }); await sleep(1200);
  const gTxt = await body(G);
  ok('4a signed in → "✅ Finish your profile" (an inline page, not a popup): description, service area, trades on the master list — no jobs shown', /Finish your profile/.test(gTxt) && !!(await G.$('[data-finish-profile] [data-sp-desc]')) && !!(await G.$('[data-finish-profile] [data-su-area="shelby"]')) && !/Demo Clinic Repaint/.test(gTxt) && dialogs === 0, gTxt.slice(0, 600));
  ok('4b the old typed trades are re-picked on the master list ("Painting" → Paint already on; "Insurance work" noted)', !!(await G.$('[data-finish-profile] [data-su-trade="Paint"][aria-pressed="true"]')) || !!(await G.$('[data-finish-profile] [data-su-trade="Paint"].on')) || /Painting/.test(await G.$eval('[data-finish-profile]', e => e.innerText)));
  await shot(G, 'b1_finish_profile_gate_desktop');
  await G.click('[data-finish-save]'); await sleep(700);
  ok('4c Save with nothing filled → the message, still on the page', !!(await G.$('[data-finish-err]')) && !!(await G.$('[data-finish-profile]')));
  await G.fill('[data-finish-profile] [data-sp-desc]', DESC); await G.click('[data-finish-profile] [data-su-area="shelby"]');
  await G.click('[data-finish-save]');
  const fin = await until(() => { const d = rowData('users/u_mf'); return d && d.description && (d.serviceAreas || []).includes('shelby') ? d : null; }, 15000);
  await until(async () => !(await G.$('[data-finish-profile]')) && /Demo Clinic Repaint/.test(await body(G)), 20000);
  const after = await body(G);
  ok('4d saved → the gate goes away, the job list opens; the profile has the description and area', !!fin && !(await G.$('[data-finish-profile]')) && /Demo Clinic Repaint/.test(after), { fin: !!fin, txt: after.slice(0, 300) });
  ok('4e the job list flags the area: Germantown job "in your area", the Nashville job still listed (never hidden)', !!(await G.$('[data-area-fit="in"]')) && /Demo Hotel Paint \(Nashville\)/.test(after));
  await shot(G, 'b3_joblist_after_finish_area_flags', false);
  await c4.close();
  const c4p = await W.bidsCtx(browser, BUILD, F, 'phone', HI);
  const GP = await page(c4p, 'finish-es', 'es');
  await W.bidsLogin(GP, 'office@demofinish2.test', 'Sub-Pass-F2'); await GP.waitForSelector('[data-finish-profile]', { timeout: 30000 }); await sleep(1000);
  ok('4f Español phone: "Complete su perfil"', /Complete su perfil/.test(await body(GP)) && await GP.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), (await body(GP)).slice(0, 200));
  await shot(GP, 'b2_finish_profile_gate_phone_es');
  await c4p.close();
  const c5 = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const O = await page(c5, 'old');
  await W.bidsLogin(O, 'office@demoold.test', 'Sub-Pass-O1'); await O.waitForSelector('[data-nav="jobs"]', { timeout: 30000 }); await sleep(1800);
  ok('4g a sub approved before this release: the dismissible banner (asks for the service area too), no gate, the jobs show', !(await O.$('[data-finish-profile]')) && !!(await O.$('[data-sp-banner]')) && /service area/.test(await body(O)) && /Demo Clinic Repaint/.test(await body(O)));
  await c5.close();
} finally { await browser.close(); }
ok('Z no page errors, no blocking popups', !errs.length && dialogs === 0, { errs, dialogs });
const pass = R.filter(Boolean).length;
console.log(`\n${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
