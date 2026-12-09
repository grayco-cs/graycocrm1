// test_SUBAUTO.mjs <build-dir> [shots-dir] — patch SUBAUTO (owner approved 12/9) in the browser: the BUILT bid site (subportal/) on
// qaa_world's in-memory Supabase with the real subportal.js behind it. Made-up companies and people only; nothing leaves this computer,
// nobody is contacted.
//   1. a sub whose insurance runs out in 12 days and whose license ran out: the banner at the top (not a popup) — "Your insurance expires on
//      <date> — upload the new one", "Your contractor license expired on <date> — upload the new one", each with Upload
//   2. Upload → My Documents opens on that paper (the upload form, that type picked)
//   3. a new COI uploaded (waiting for GrayCo) → "GrayCo has your new insurance — they are checking it", no Upload button; approved (the CRM
//      date moved a year out) → that line is gone
//   4. Spanish (Español picked): "Su seguro vence el … — suba el nuevo"
//   5. the e-mail's link (?go=docs&paper=insurance_general) opens My Documents on the insurance after sign-in
//   6. a sub with nothing running out: no banner; staff: no banner; phone width: no sideways scroll; no popups, no page errors
//   + screenshots (deviceScaleFactor 2) when a shots dir is given: subauto_banner_desktop.png, subauto_banner_phone.png, subauto_banner_es.png
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, putRow } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const DAY = n => new Date(Date.parse(TODAY + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const long = (d, loc) => new Date(d + 'T12:00:00').toLocaleDateString(loc || 'en-US', { month: 'long', day: 'numeric', year: 'numeric' });
W.install();
const F = W.fns(BUILD);
const PW = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com';
W.H.resetCloud(); ['schedule', 'subs', 'leads', 'projects', 'estimates'].forEach(k => W.H.cset(k, []));
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services', phone: '901-555-0199', authUserId: 'auth-own' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Own-Pass-1', id: 'auth-own' };
const DESC = 'We hang and finish drywall on commercial and multifamily jobs around Memphis. Crew of 8 with our own lifts.';
const VENDORS = [
  { id: 'SEXP', isSub: true, company: 'Demo Expiring Drywall LLC', name: 'Demo Expiring Drywall LLC', email: 'office@demoexpiring.test', insExp: DAY(12), insurance: true, wcExp: DAY(200), wc: true, w9: true, license: 'TN-000', licenseExp: DAY(-5) },
  { id: 'SES', isSub: true, company: 'Demo Pintores LLC', name: 'Demo Pintores LLC', email: 'office@demopintores.test', lang: 'es', insExp: DAY(3), insurance: true, wcExp: DAY(200), wc: true, w9: true },
  { id: 'SOK', isSub: true, company: 'Demo Fine Tile LLC', name: 'Demo Fine Tile LLC', email: 'office@demofine.test', insExp: DAY(300), insurance: true, wcExp: DAY(300), wc: true, w9: true }
];
W.H.cset('vendors', VENDORS);
const subRow = (id, email, pw, crmSubId, extra) => {
  putRow('users', id, Object.assign({ id, role: 'sub', approved: true, email, emailVerifiedAt: ago(500), createdAt: ago(900), authUserId: 'auth-' + id, crmSubId, description: DESC, serviceArea: 'Shelby County', serviceAreas: ['shelby'], trades: ['Drywall'] }, extra), { user_id: id, email });
  ACC[email] = { pw, id: 'auth-' + id };
  putRow('subdocs', id, { items: [{ id: 'w9a', type: 'w9', label: 'W-9', fileName: 'w9.pdf', uploadedAt: ago(900) }] }, { user_id: id });
};
subRow('u_exp', 'office@demoexpiring.test', 'Sub-Pass-E1', 'SEXP', { name: 'Eve Demo', company: 'Demo Expiring Drywall LLC' });
subRow('u_es', 'office@demopintores.test', 'Sub-Pass-S1', 'SES', { name: 'Paco Demo', company: 'Demo Pintores LLC', lang: 'es' });
subRow('u_ok', 'office@demofine.test', 'Sub-Pass-K1', 'SOK', { name: 'Kim Demo', company: 'Demo Fine Tile LLC' });

const errs = []; let dialogs = 0;
async function page(ctx, tag, lang, url){
  await ctx.addInitScript(l => { try { if (!sessionStorage.getItem('sa_set')) { localStorage.setItem('gc_lang', l); sessionStorage.setItem('sa_set', '1'); } } catch (e) {} }, lang || 'en');
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  await p.goto(url || 'https://bids.test/');
  return p;
}
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'subauto_' + n + '.png'), fullPage: false }); };
const lines = p => p.$$eval('[data-doc-exp]', l => l.map(e => ({ paper: e.getAttribute('data-doc-exp'), state: e.getAttribute('data-doc-state'), text: e.innerText.replace(/\s+/g, ' ').trim(), up: !!e.querySelector('[data-doc-up]') })));
const HI = { deviceScaleFactor: 2 };
const browser = await PW.chromium.launch();
try {
  /* ── 1. the banner ── */
  const c1 = await W.bidsCtx(browser, BUILD, F, 'desktop', HI);
  const P = await page(c1, 'desktop');
  await W.bidsLogin(P, 'office@demoexpiring.test', 'Sub-Pass-E1');
  await until(() => P.$('[data-doc-expiry]'), 30000);
  let L = await lines(P);
  const coi = L.find(x => x.paper === 'coi'), lic = L.find(x => x.paper === 'license');
  ok('1a the banner: "Your insurance expires on <date> — upload the new one" with Upload', coi && coi.text.includes('Your insurance expires on ' + long(DAY(12)) + ' — upload the new one') && coi.up && coi.state === 'expiring', L);
  ok('1b …and "Your contractor license expired on <date> — upload the new one"', lic && lic.text.includes('Your contractor license expired on ' + long(DAY(-5)) + ' — upload the new one') && lic.up && lic.state === 'expired', L);
  ok('1c the workers\' comp (200 days out) and the W-9 are not in it', !L.some(x => x.paper === 'wc' || x.paper === 'w9'), L);
  const top = await P.evaluate(() => { const b = document.querySelector('[data-doc-expiry]'); const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); return { y: r.top, pos: cs.position, w: r.width, inner: window.innerWidth }; });
  ok('1d at the top of the page, in the page (not a popup / overlay), full width', top.pos !== 'fixed' && top.pos !== 'absolute' && top.w >= top.inner - 20 && top.y < 300, top);
  await shot(P, 'banner_desktop');
  /* ── 2. Upload → My Documents on that paper ── */
  await P.click('[data-doc-up="insurance_general"]');
  const opened = await until(() => P.evaluate(() => Array.from(document.querySelectorAll('select')).some(s => s.value === 'insurance_general' && s.offsetParent !== null)), 10000);
  ok('2a Upload → My Documents with the upload form open on the insurance certificate', !!opened && /My Documents/.test(await P.evaluate(() => document.body.innerText)));
  /* ── 3. a new COI uploaded → "checking"; approved → gone ── */
  putRow('subdocs', 'u_exp', { items: [{ id: 'w9a', type: 'w9', label: 'W-9', fileName: 'w9.pdf', uploadedAt: ago(900) }, { id: 'gl2', type: 'insurance_general', label: 'GL', fileName: 'new-coi.pdf', expirationDate: DAY(377), uploadedAt: ago(1) }] }, { user_id: 'u_exp' });
  await P.reload(); await until(() => P.$('[data-doc-expiry]'), 30000); await sleep(500);
  L = await lines(P);
  const pend = L.find(x => x.paper === 'coi');
  ok('3a a new COI waiting for GrayCo: "GrayCo has your new insurance — they are checking it." — no Upload button on it', pend && pend.state === 'pending' && /GrayCo has your new insurance — they are checking it/.test(pend.text) && !pend.up, L);
  VENDORS[0].insExp = DAY(377); W.H.cset('vendors', VENDORS);
  await sleep(16000);   /* the server's CRM read is cached 15 s */
  await P.reload(); await until(() => P.$('[data-doc-exp="license"]'), 30000); await sleep(500);
  L = await lines(P);
  ok('3b approved (the CRM date moved a year out) → the insurance line is gone; the expired license stays until fixed', !L.some(x => x.paper === 'coi') && L.some(x => x.paper === 'license'), L);
  await c1.close();

  /* ── 4. Spanish ── */
  const c2 = await W.bidsCtx(browser, BUILD, F, 'phone', HI);
  const E = await page(c2, 'es', 'es');
  await W.bidsLogin(E, 'office@demopintores.test', 'Sub-Pass-S1');
  await until(() => E.$('[data-doc-expiry]'), 30000); await sleep(400);
  L = await lines(E);
  const es = L.find(x => x.paper === 'coi');
  ok('4a Español: "Su seguro vence el <fecha> — suba el nuevo" with "Subir"', es && es.text.includes('Su seguro vence el ' + long(DAY(3), 'es-US') + ' — suba el nuevo') && /Subir/.test(es.text), L);
  const wide = await E.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok('4b phone width: no sideways scroll', wide);
  await shot(E, 'banner_es');
  await c2.close();

  /* ── 5. the e-mail's link ── */
  const c3 = await W.bidsCtx(browser, BUILD, F, 'phone', HI);
  const D = await page(c3, 'link', 'en', 'https://bids.test/?go=docs&paper=insurance_general');
  await W.bidsLogin(D, 'office@demoexpiring.test', 'Sub-Pass-E1');
  const op = await until(() => D.evaluate(() => /My Documents/.test(document.body.innerText) && Array.from(document.querySelectorAll('select')).some(s => s.value === 'insurance_general' && s.offsetParent !== null)), 30000);
  ok('5a ?go=docs&paper=insurance_general (the e-mail\'s button) → My Documents on the insurance after sign-in', !!op);
  await D.goto('https://bids.test/'); await until(() => D.$('[data-doc-expiry]'), 30000); await sleep(400);
  await D.evaluate(() => window.scrollTo(0, 0));
  ok('5b phone: the banner shows', !!(await D.$('[data-doc-exp="license"]')));
  await shot(D, 'banner_phone');
  await c3.close();

  /* ── 6. nothing running out / staff ── */
  const c4 = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const K = await page(c4, 'ok');
  await W.bidsLogin(K, 'office@demofine.test', 'Sub-Pass-K1');
  await until(() => K.evaluate(() => /My Documents|Mis Documentos/.test(document.body.innerText)), 30000); await sleep(2500);
  ok('6a a sub with nothing running out: no banner', !(await K.$('[data-doc-expiry]')));
  await c4.close();
  const c5 = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const S = await page(c5, 'staff');
  await W.bidsLogin(S, OWN, 'Own-Pass-1');
  await until(() => S.evaluate(() => /Add Job/.test(document.body.innerText)), 30000); await sleep(2000);
  ok('6b staff: no banner', !(await S.$('[data-doc-expiry]')));
  await c5.close();
  ok('6c no popups, no page errors', dialogs === 0 && errs.length === 0, { dialogs, errs });
} finally { await browser.close(); }
const fails = R.filter(x => !x).length;
console.log(fails ? 'FAILED ' + fails + ' of ' + R.length : 'ALL ' + R.length + ' PASS');
process.exit(fails ? 1 : 0);
