/* patch PUBSWEEP (owner 12/9: "Make sure there are no issues with anything I've made public. The portals have to work — every button —
   for customers, or it looks bad."): the public surfaces, as a stranger / a customer would use them, on an iPhone and a desktop.
     node tools/tests/test_PUBSWEEP.mjs [.] [--no-browser] [--only=portal|web|pages]
   Offline: the customer portal on custportal_world.mjs (the REAL functions behind a local server with netlify.toml's rules, a fake cloud);
   the website (website/, built into a temp folder with build-pages.mjs) and the CRM's public pages on local servers. Nothing goes out:
   every other host is answered locally, the website's lead form goes to a stub of the CRM's website-intake, a payment stops at the
   processor's address (no payment company is called). Made-up data only.
     N  static: public pages / the website / the landing pages show 4007 Broadway Rd until the move day (patch ADDRDATE: 2027-02-01,
        then 5792 Ferguson Rd by themselves; tools/addr_switch.py flips the static text); customer
        links are portal.grayco-cs.com
     P  the customer portal, one customer kind each — homeowner (residential), insurance job + its adjuster on the customer's team,
        property manager (two commercial jobs), Spanish: sign in (e-mail + starter password, mobile + password, "Forgot password?" code),
        every tab, documents open as real PDFs, sign a proposal and a change order, Pay now → the processor step, messages send,
        "We need from you" upload, the team card, sign out
     W  the website: every page and landing page, every same-site link, the lead form (empty → stopped by the browser; filled → the
        CRM's intake with the visitor's words), old saved content shows the new address
     C  the CRM's public pages (no sign-in): load, no errors, their forms stop on empty input and send to their own function
   Every screen: no JS error, no failed local request, not blank, no broken picture, no sideways scroll on the phone, buttons big
   enough to tap. */
import fs from 'fs';
import * as P3 from './lib/slice3/paths.mjs';   // libraries + screenshot folder (the old session folders are gone)
import path from 'path';
import http from 'http';
import assert from 'assert';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import * as W from './custportal_world.mjs';
const require = createRequire(import.meta.url);
W.fullClock();
const ARGS = process.argv.slice(2), NOB = ARGS.includes('--no-browser'), ONLY = (ARGS.find(a => a.startsWith('--only=')) || '').slice(7);
const SHOTS = process.env.PUBSWEEP_SHOTS || P3.shots('pubsweep');
fs.mkdirSync(SHOTS, { recursive: true });
let passed = 0, failed = 0; const T0 = Date.now();
const TONLY = process.env.PUBSWEEP_T ? new RegExp(process.env.PUBSWEEP_T) : null;
async function t(name, fn){ if (TONLY && !TONLY.test(name)) return; const t1 = Date.now(); try { await fn(); passed++; console.log('  ✓ ' + name + ' (' + ((Date.now() - t1) / 1000).toFixed(1) + ' s)'); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + String(e && e.stack || e).split('\n').slice(0, 6).join('\n')); } }
const R = W.ROOT, rd = f => fs.readFileSync(path.join(R, f), 'utf8');
/* patch ADDRDATE (owner 12/9: "we do NOT move until the END OF JANUARY 2027"): the office of the day — 4007 Broadway before 2027-02-01
   (Central time), 5792 Ferguson from it. STATIC = the text written in the files (today's office until tools/addr_switch.py runs). */
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const MOVED = DAY >= '2027-02-01';
const BROADWAY = /4007 Broadway|Broadway R(?:oa)?d,? Bartlett|Bartlett,? TN 38135/, FERGUSON = /5792 Ferguson|Ferguson R(?:oa)?d,? Bartlett|Bartlett,? TN 38134/;
const OLD = new RegExp('5796 Ferguson|' + (MOVED ? BROADWAY : FERGUSON).source);   /* on a page: never the other office */
const WANT = MOVED ? /5792 Ferguson/ : /4007 Broadway/, WANTS = MOVED ? '5792 Ferguson' : '4007 Broadway';
const STATIC_OLD = new RegExp('5796 Ferguson|' + FERGUSON.source);
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ═════════ N: static ═════════ */
console.log('NODE');
const PUBLIC_PAGES = ['portal.html', 'portal-terms.html', 'privacy.html', 'terms.html', 'sms-consent.html', 'sub-privacy.html', 'sub-terms.html', 'esign-consent.html',
  'roofcheck.html', 'coupon.html', 'giveaway.html', 'partner.html', 'celebrate.html', 'cancel-notice.html', 'report.html', 'print/index.html'];
const PORTAL_JS = fs.readdirSync(R).filter(f => /^portal-[a-z]+\.js$/.test(f) && f !== 'portal-sw.js');
await t('N the public pages and the portal scripts are written with 4007 Broadway Rd (never 5792 / 5796 Ferguson); gc-address.js: 4007 now, 5792 from 2027-02-01', async () => {
  const bad = [];
  for (const f of PUBLIC_PAGES.concat(PORTAL_JS)) { if (!fs.existsSync(path.join(R, f))) continue; const m = STATIC_OLD.exec(rd(f)); if (m) bad.push(f + ': …' + rd(f).slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ') + '…'); }
  const def = /var DEF = \{ current: '([^']+)', next: '([^']+)'/.exec(rd('gc-address.js')); assert.ok(def && def[1] === '4007 Broadway Rd, Bartlett, TN 38135' && def[2] === '5792 Ferguson Rd, Bartlett, TN 38134' && /switchOn: '2027-02-01'/.test(rd('gc-address.js')), 'gc-address.js defaults: ' + (def && def.slice(1)));
  assert.deepStrictEqual(bad, []);
});
await t('N the website: its built-in content, its address for Google (JSON-LD), the landing pages and the page titles are written with 4007 Broadway; saved content shows the office of the day', async () => {
  const html = rd('website/index.html');
  const scrub = html.replace(/function fixOldAddress[\s\S]*?\n\}/, '').replace(/\/\* patch ADDRDATE[\s\S]*?\nconst DEFAULT_CONTENT = /, '').replace(/\/\* patch PUBSWEEP → ADDRDATE[^\n]*\n[^\n]*\n/, '');
  const m = STATIC_OLD.exec(scrub); assert.ok(!m, 'website/index.html: …' + (m ? scrub.slice(m.index - 60, m.index + 40) : ''));
  assert.ok(/"streetAddress": "4007 Broadway Road"[^}]*"postalCode": "38135"/.test(html), 'JSON-LD address');
  assert.ok(/fixOldAddress\(Object\.assign\(JSON\.parse\(JSON\.stringify\(DEFAULT_CONTENT\)\), data\)\)/.test(html), 'saved content goes through fixOldAddress');
  const office = /const GC_OFFICE = [\s\S]*?\n\}\n/.exec(html)[0];
  const fn = new Function(office + /function fixOldAddress[\s\S]*?\n\}/.exec(html)[0] + '; return fixOldAddress;')();
  const out = fn({ contact: { address: '4007 Broadway Road, Bartlett, TN 38135' }, footer: { license: 'Licensed — 4007 Broadway Rd, Bartlett, TN 38135' }, locations: [{ copy: 'GrayCo is headquartered on Broadway Road in Bartlett. Together…' }], other: '5796 Ferguson Rd, Bartlett, TN 38134', keep: 'Broadway Ave job in Memphis' });
  const O = MOVED ? '5792 Ferguson Road' : '4007 Broadway Road', Z = MOVED ? '38134' : '38135', RD = MOVED ? 'Ferguson Road' : 'Broadway Road';
  assert.deepStrictEqual(out, { contact: { address: O + ', Bartlett, TN ' + Z }, footer: { license: 'Licensed — ' + O + ', Bartlett, TN ' + Z }, locations: [{ copy: 'GrayCo is headquartered on ' + RD + ' in Bartlett. Together…' }], other: O + ', Bartlett, TN ' + Z, keep: 'Broadway Ave job in Memphis' });
  const out2 = fn({ a: '5792 Ferguson Rd, Bartlett, TN 38134', b: 'GrayCo is headquartered on Ferguson Road in Bartlett.' });
  assert.deepStrictEqual(out2, { a: O + ', Bartlett, TN ' + Z, b: 'GrayCo is headquartered on ' + RD + ' in Bartlett.' }, 'content saved with 5792 shows the office of the day');
  const lp = rd('website/landing/pages.mjs'); assert.ok(!STATIC_OLD.test(lp.replace(/^\/\/ patch ADDRDATE.*$/m, '')) && /import \{ office \} from '\.\/office\.mjs'/.test(lp) && /headquartered on \$\{OFFICE\.road\}/.test(lp), 'landing/pages.mjs: the office of the build day');
});
await t('N customer links: the portal\'s own pages and the website point customers at portal.grayco-cs.com (never the CRM address or a netlify.app copy)', async () => {
  const bad = [];
  for (const f of PUBLIC_PAGES.concat(PORTAL_JS, ['website/index.html', 'website/landing/template.mjs', 'website/landing/pages.mjs'])) {
    if (!fs.existsSync(path.join(R, f))) continue;
    const s = rd(f).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of s.matchAll(/https?:\/\/(?:crm\.grayco-cs\.com|graycocrm1\.netlify\.app)\/(?:portal\.html|#t=)[^'"\s<]*/g)) bad.push(f + ': ' + m[0]);
  }
  const C = require(W.FNDIR + '/portal.js')._core; assert.ok(/^https:\/\/portal\.grayco-cs\.com\/#t=/.test(C.linkFor(null, 'X'.repeat(43))), 'the e-mailed link');
  assert.deepStrictEqual(bad, []);
});

await t('N every file the portal page and its scripts load (/x.js, /x.html, pictures) is served as itself on portal.grayco-cs.com — not the portal page in its place', async () => {
  const rules = W.tomlRedirects(), bad = [], seen = new Set();
  for (const f of ['portal.html', 'portal-terms.html', 'privacy.html', 'terms.html', 'sms-consent.html', 'esign-consent.html', 'cancel-notice.html', 'sub-terms.html', 'sub-privacy.html'].concat(PORTAL_JS, ['legal2.js', 'gc-address.js'])) {
    for (const m of rd(f).matchAll(/['"(](\/[A-Za-z0-9_./-]+\.(?:js|css|png|jpe?g|svg|html|webmanifest|pdf))(?:[?#][^'")]*)?['")]/g)) {
      const pth = m[1]; if (seen.has(pth) || pth.startsWith('/.netlify/')) continue; seen.add(pth);
      const r = W.applyRedirects(rules, W.HOST, pth);
      if (r && (r.status !== 200 || r.to !== pth)) bad.push(f + ' → ' + pth + ' is answered with ' + (r.status === 200 ? r.to : r.status));
      else if (!r && !fs.existsSync(path.join(R, pth))) bad.push(f + ' → ' + pth + ' (no such file)');
    }
  }
  assert.ok(seen.size > 10, 'files found: ' + seen.size);
  assert.ok(!bad.length, bad.join(' | '));
});

if (NOB) { console.log('\n' + passed + ' passed, ' + failed + ' failed (no browser)'); process.exit(failed ? 1 : 0); }

/* ═════════ the browser ═════════ */
const { chromium } = require(W.PW);
const HOSTS = ['portal.grayco-cs.com', 'grayco-cs.com', 'crm.grayco-cs.com'];
const browser = await chromium.launch({ args: ['--host-resolver-rules=' + HOSTS.map(h => 'MAP ' + h + ' 127.0.0.1').join(', '), '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=' + HOSTS.join(';')] });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
/* a phone (iPhone, touch) or a desktop; every host but ours answered here: pictures a 1×1 PNG, scripts / styles empty */
async function newCtx(kind, opts){
  opts = opts || {};
  const ctx = await browser.newContext(kind === 'phone' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: IPHONE_UA, serviceWorkers: 'block', acceptDownloads: true }
    : { viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.route(u => { try { const x = new URL(u); return !(HOSTS.includes(x.hostname) && x.protocol === 'http:'); } catch (e) { return false; } }, async r => {
    const rq = r.request(), u = new URL(rq.url());
    if (opts.route) { const done = await opts.route(r, u, rq); if (done) return; }
    if (u.hostname === W.SB_HOST) {
      if (rq.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS, body: '' });
      const mm = /\/storage\/v1\/object\/upload\/sign\/([^/]+)\/(.+)$/.exec(u.pathname);
      if (mm) { W.FILES[decodeURIComponent(mm[2])] = { bytes: rq.postDataBuffer() || Buffer.alloc(0), type: rq.headers()['content-type'] || '' }; return r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: '{"Key":"x"}' }); }
      const name = decodeURIComponent(u.pathname.replace(/^.*\/object\/(sign\/|public\/)?(crm-files|subportal-files)\//, '')); const f = W.FILES[name];
      return f ? r.fulfill({ status: 200, headers: CORS, contentType: f.type || (/\.pdf$/.test(name) ? 'application/pdf' : 'image/jpeg'), body: f.bytes }) : r.fulfill({ status: 404, headers: CORS, body: '' });
    }
    if (u.origin === W.CC_IMG) { const f = W.FILES[u.pathname.slice(1)]; return f ? r.fulfill({ status: 200, contentType: 'image/jpeg', body: f.bytes }) : r.fulfill({ status: 404, body: '' }); }
    const rt = rq.resourceType();
    if (rt === 'image') return r.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    if (rt === 'stylesheet' || rt === 'font') return r.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (rt === 'script') return r.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    if (rt === 'document' && rq.frame() !== rq.frame().page().mainFrame()) return r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title>' });
    return r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: '{}' });
  });
  await ctx.addInitScript(() => { try { localStorage.setItem('gc_pwa_dismiss', String(Date.now())); } catch (e) {} });
  if (opts.init) await ctx.addInitScript(opts.init[0], opts.init[1]);
  if (opts.clock) await ctx.addInitScript(W.clockShim, W.realNow() - Date.now());
  return ctx;
}
/* one page with its problems collected: JS errors, console errors, failed / 4xx / 5xx requests (local and the file store) */
async function watched(ctx, okFail){
  const pg = await ctx.newPage(); pg.__p = [];
  pg.on('pageerror', e => pg.__p.push('JS ERROR ' + String(e.message).split('\n')[0].slice(0, 160)));
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) pg.__p.push('CONSOLE ' + m.text().slice(0, 160)); });
  pg.on('response', r => { const u = new URL(r.url()); if (r.status() >= 400 && (HOSTS.includes(u.hostname) || u.hostname === W.SB_HOST) && !(okFail && okFail(u, r.status()))) pg.__p.push('HTTP ' + r.status() + ' ' + u.pathname.slice(0, 90)); });
  pg.on('requestfailed', q => { const f = String(q.failure() && q.failure().errorText); if (!/ERR_ABORTED|ERR_BLOCKED/.test(f)) pg.__p.push('FAILED ' + f + ' ' + q.url().slice(0, 100)); });
  pg.on('dialog', d => { pg.__p.push('DIALOG ' + d.type() + ' ' + d.message().slice(0, 80)); d.dismiss().catch(() => {}); });
  return pg;
}
/* the screen as the person sees it */
async function screen(pg, kind, label, opts){
  opts = opts || {};
  await sleep(250);
  const r = await pg.evaluate(([phone, scope]) => {
    const vis = el => { const b = el.getBoundingClientRect(), s = getComputedStyle(el); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity !== 0; };
    const root = document.querySelector(scope) || document.body;
    const small = [...root.querySelectorAll('button, a.btn, [role=tab], input[type=submit], input[type=checkbox], select')].filter(vis).filter(e => !e.closest('[aria-hidden=true]'))
      .map(e => ({ e, b: ((e.type === 'checkbox' && (e.closest('label') || (e.id && document.querySelector('label[for="' + e.id + '"]')))) || e).getBoundingClientRect() })).filter(x => x.b.height < 24 || x.b.width < 24)
      .map(x => ((x.e.innerText || x.e.getAttribute('aria-label') || x.e.value || x.e.tagName) + '').trim().slice(0, 30) + ' ' + Math.round(x.b.width) + '×' + Math.round(x.b.height));
    const tiny = []; for (const e of root.querySelectorAll('*')) { if (tiny.length > 4) break; if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 3) || !vis(e)) continue; if (parseFloat(getComputedStyle(e).fontSize) < 10) tiny.push(e.textContent.trim().slice(0, 30) + ' ' + getComputedStyle(e).fontSize); }
    const imgs = [...document.images].filter(i => vis(i) && i.complete && i.src && i.naturalWidth === 0).map(i => i.src.slice(0, 90));
    return { len: (document.body.innerText || '').trim().length, hs: phone && document.documentElement.scrollWidth > window.innerWidth + 2 ? document.documentElement.scrollWidth : 0, small, tiny, imgs, title: document.title };
  }, [kind === 'phone', opts.scope || 'body']);
  const p = pg.__p.splice(0);
  if (r.len < (opts.min || 80)) p.push('BLANK (' + r.len + ' characters)');
  if (r.hs) p.push('SIDEWAYS SCROLL on the phone (' + r.hs + ' px wide)');
  if (r.imgs.length) p.push('BROKEN PICTURE ' + r.imgs.join(', '));
  if (kind === 'phone' && r.small.length && !opts.smallOk) p.push('TOO SMALL TO TAP ' + r.small.join(' | '));
  if (r.tiny.length && !opts.tinyOk) p.push('TEXT TOO SMALL ' + r.tiny.join(' | '));
  if (p.length) { await pg.screenshot({ path: path.join(SHOTS, (label + '_' + kind).replace(/[^a-z0-9]+/gi, '_') + '.png'), fullPage: true }).catch(() => {}); }
  return p;
}
const must = async (pg, kind, label, opts) => { const p = await screen(pg, kind, label, opts); assert.ok(!p.length, label + ' (' + kind + '): ' + p.join(' || ')); };
async function tap(pg, kind, sel){ const el = typeof sel === 'string' ? await pg.waitForSelector(sel, { state: 'visible', timeout: 20000 }) : sel; await el.scrollIntoViewIfNeeded().catch(() => {}); if (kind === 'phone') await el.tap(); else await el.click(); }
/* every link on the screen: same-site pages / files answer (fetched in the page, through the same routes); returns the other hosts */
async function linksOk(pg, label){
  const res = await pg.evaluate(async () => {
    const out = { bad: [], hosts: [] }, seen = new Set();
    for (const a of document.querySelectorAll('a[href]')) {
      const h = a.getAttribute('href') || ''; if (!h || h[0] === '#' || /^(tel|mailto|sms|javascript):/i.test(h)) continue;
      let u; try { u = new URL(a.href); } catch (e) { out.bad.push('bad address ' + h); continue; }
      if (u.host !== location.host) { out.hosts.push(u.hostname); continue; }
      const k = u.origin + u.pathname + u.search; if (seen.has(k)) continue; seen.add(k);
      try { const r = await fetch(k, { method: 'GET', cache: 'no-store' }); if (r.status >= 400) out.bad.push(r.status + ' ' + u.pathname + u.search + ' ("' + (a.innerText || '').trim().slice(0, 30) + '")'); } catch (e) { out.bad.push('ERR ' + u.pathname); }
    }
    return out;
  });
  assert.ok(!res.bad.length, label + ': links that do not open: ' + res.bad.join(' | '));
  return [...new Set(res.hosts)];
}

/* ═════════ P: the customer portal ═════════ */
const PDF = W.uploadedPdf();
const JPG = (() => { try { return execFileSync('convert', ['-size', '64x48', 'gradient:#88aacc-#334455', 'jpg:-']); } catch (e) { return null; } })();
const TMPF = '/dev/shm/pubsweep_' + process.pid; fs.mkdirSync(TMPF, { recursive: true });
fs.writeFileSync(TMPF + '/policy.pdf', PDF); if (JPG) fs.writeFileSync(TMPF + '/photo.jpg', JPG);
const S = W.S;
function seed(variant){
  W.setDay(); W.seedSample({ crmDocs: false }); W.RESEND.length = 0;
  const pj = W.get('projects'), cu = W.get('customers');
  if (variant === 'ins') Object.assign(pj[0], { type: 'Insurance restoration', isInsurance: true, insCarrier: S.carrier, insuranceCompany: S.carrier, claimNumber: 'CLM-20491', dateOfLoss: '2026-09-28', adjusterName: 'Alex Adjuster', adjusterPhone: '901-555-0177', portalShowAdjuster: true });
  if (variant === 'pm') {
    cu[0] = Object.assign({}, cu[0], { name: 'Sample Property Management', company: 'Sample Property Management', type: 'property manager', firstName: 'Sample' });
    Object.assign(pj[0], { client: 'Sample Property Management', type: 'Commercial TI', name: 'Suite 300 — tenant finish-out' });
    pj.push(Object.assign({}, pj[0], { id: 'PSAMPLE2', name: 'Building B — roof repair', autoPO: 'S1002', address: '450 Sample Pkwy, Memphis, TN 38117', schedPlan: null, portalPosts: [], subs: [] }));
    W.TABLES.gc_portal.push({ token: W.tok(), project_id: 'PSAMPLE2', revoked: false, created_at: '2026-10-02T12:00:00Z' });
  }
  W.put('projects', pj); W.put('customers', cu);
  W.resetCaches();
}
const srv = await W.startServer();
const ORIGIN = srv.ORIGIN, CRM_ORIGIN = ORIGIN.replace(W.HOST, 'crm.grayco-cs.com');
const portalOk = (u, st) => (u.pathname.endsWith('/portal-access') && st === 401) || (st === 404 && /favicon/.test(u.pathname));
const PAYHOST = 'checkout.processor.test';
async function portalCtx(kind, extra){
  extra = extra || {};
  return newCtx(kind, { clock: true, init: [l => { try { if (!sessionStorage.getItem('ps_lang')) { sessionStorage.setItem('ps_lang', '1'); localStorage.setItem('gc_lang', l); } } catch (e) {} }, extra.lang || 'en'], route: async (r, u, rq) => {
    if (u.hostname === PAYHOST) { r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Secure payment</title><h1>Payment page (test)</h1>' }); return true; }
    return false;
  } });
}
const SIGNED_IN = '#tabs:not([hidden]) button[data-tab="home"], #main .jobrow';
async function signInPw(pg, kind, who, pw){
  await pg.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' });
  await pg.waitForSelector('#siEmail', { timeout: 30000 });
  await pg.fill('#siEmail', who); await pg.fill('#siPw', pw); await tap(pg, kind, '#siLogin');
  await pg.waitForSelector(SIGNED_IN, { timeout: 30000 });
}
async function tabTo(pg, kind, tab){ await tap(pg, kind, '#tabs button[data-tab="' + tab + '"]'); await pg.waitForFunction(t => { const b = document.querySelector('#tabs button[data-tab="' + t + '"]'); return b && b.getAttribute('aria-selected') === 'true' && !document.querySelector('#main .skel'); }, tab, { timeout: 20000 }); await sleep(500); }
async function everyTab(pg, kind, label){
  const tabs = await pg.$$eval('#tabs button[data-tab]', bs => bs.filter(b => b.offsetParent).map(b => b.getAttribute('data-tab')));
  assert.ok(tabs.length >= 3, 'tabs: ' + tabs);
  const hosts = new Set();
  for (const tb of tabs) { await tabTo(pg, kind, tb); await must(pg, kind, label + ' · ' + tb, { scope: '#main' }); (await linksOk(pg, label + ' · ' + tb)).forEach(h => hosts.add(h)); }
  const wrong = [...hosts].filter(h => /grayco|netlify/.test(h) && !['portal.grayco-cs.com', 'grayco-cs.com', 'www.grayco-cs.com', W.SB_HOST].includes(h));
  assert.deepStrictEqual(wrong, [], label + ': links to another GrayCo address');
  return tabs;
}
async function signBox(pg, kind, id){
  await tabTo(pg, kind, 'home');   /* ✍️ Papers to sign is on Home */
  const sel = '#gcesign .es-item[data-id="' + id + '"]';
  await pg.waitForSelector(sel, { timeout: 20000 });
  await pg.fill(sel + ' input.sel-name', 'Sample Customer');
  for (const cb of await pg.$$(sel + ' input[type=checkbox]:not([data-gc-sms]):not([data-gc-mkt])')) if (await cb.isVisible() && !(await cb.isChecked())) { await cb.scrollIntoViewIfNeeded(); await (kind === 'phone' ? cb.tap() : cb.check()); }
  await tap(pg, kind, sel + ' button.es-sign');
  const ok = await pg.waitForFunction(i => /signed|Thank you/i.test((document.querySelector('#gcesign') || document.body).innerText) && (!document.querySelector('#gcesign .es-item[data-id="' + i + '"]') || document.querySelector('#gcesign .es-item[data-id="' + i + '"]').getAttribute('data-status') === 'signed'), id, { timeout: 30000 }).catch(() => null);
  const st = (W.get('gc_sign_requests') || []).find(x => x.id === id);
  assert.ok(ok && st && st.status === 'signed', id + ' signed: ' + (st && st.status) + ' · the box says: ' + (await pg.$eval(sel + ' .sel-msg', e => e.innerText).catch(() => '(gone)')));
}

if (!ONLY || ONLY === 'portal') {
  console.log('\nPORTAL');
  for (const kind of ['phone', 'desktop']) {
    await t('P homeowner (' + kind + '): e-mail + starter password → every tab; documents open as PDFs; sign the proposal and the change order; Pay now → the processor; a message goes; sign out', async () => {
      seed('home'); process.env.STRIPE_SECRET_KEY = 'sk_test_placeholder_not_a_key'; process.env.STRIPE_WEBHOOK_SECRET = 'whsec_placeholder';
      const ctx = await portalCtx(kind), pg = await watched(ctx, portalOk);
      let checkout = null;
      await pg.route('**/.netlify/functions/portal-pay', async r => { const b = JSON.parse(r.request().postData() || '{}'); if (b.action === 'checkout') { checkout = b; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, url: 'https://' + PAYHOST + '/pay/cs_test_1' }) }); } return r.fallback(); });
      try {
        await signInPw(pg, kind, S.customer.email, 'Sample');
        await must(pg, kind, 'homeowner home', { scope: '#main' });
        const tabs = await everyTab(pg, kind, 'homeowner');
        /* documents: every Open / Download is a real PDF */
        await tabTo(pg, kind, 'docs');
        const docs = await pg.$$eval('#main a[href]', as => as.map(a => a.href).filter(h => /\/object\/|\.pdf|crm-files/.test(h)));
        assert.ok(docs.length >= 5, 'document links: ' + docs.length);
        /* each link is the file store's signed address of a real file (the fake store serves exactly these bytes) */
        const notPdf = docs.map(l => { const m = /\/crm-files\/([0-9a-f]{64}\.[a-z0-9]+)/.exec(l); const f = m && W.FILES[m[1]]; const head = f ? f.bytes.slice(0, 5).toString('latin1') : '';
          return f && (head === '%PDF-' || head.charCodeAt(0) === 0xff) ? '' : 'not a file: ' + l.replace(/^.*\/object\//, '').slice(0, 60); }).filter(Boolean);
        assert.ok(!notPdf.length, 'documents that do not open as a file: ' + notPdf.join(' | '));
        await signBox(pg, kind, 'sr_' + S.pid + '_change_order_CO2');
        await signBox(pg, kind, 'sr_' + S.pid + '_estimate_ESAMPLE1');
        if (tabs.includes('pay')) {
          await tabTo(pg, kind, 'pay');
          const now = await pg.$('[data-pp-now]');
          if (now) {
            await tap(pg, kind, now); await tap(pg, kind, '.pp-pick:not([hidden]) [data-pp-m]');
            await pg.waitForURL(u => String(u).includes(PAYHOST), { timeout: 20000 });
            assert.ok(checkout && checkout.invoiceId === 'INVS2' && /card|ach/.test(checkout.method), 'checkout asked for: ' + JSON.stringify(checkout));
            await pg.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {}); await pg.waitForSelector(SIGNED_IN, { timeout: 30000 });
          } else {
            const say = await pg.$eval('#main', e => e.innerText); assert.ok(/Pay by check or call us/.test(say), 'Payments says how to pay: ' + say.slice(0, 200));
          }
        }
        /* a message */
        await tabTo(pg, kind, 'msgs');
        const n0 = (W.TABLES.gc_portal_msg || []).length;
        await pg.fill('#cMsgText', 'Can the crew start at 8 tomorrow?'); await tap(pg, kind, '#cMsgSend');
        for (let i = 0; i < 40 && (W.TABLES.gc_portal_msg || []).length === n0; i++) await sleep(250);
        const m = (W.TABLES.gc_portal_msg || []).slice(n0).find(x => x.side === 'them'); assert.ok(m && /start at 8/.test(m.text), 'the message reached GrayCo');
        await pg.waitForFunction(() => /start at 8/.test(document.querySelector('#main').innerText), null, { timeout: 15000 });
        await must(pg, kind, 'homeowner after send', { scope: '#main' });
        /* sign out */
        await tap(pg, kind, '#signOut'); await pg.waitForSelector('#siEmail', { timeout: 20000 });
        await must(pg, kind, 'signed out');
      } finally { delete process.env.STRIPE_SECRET_KEY; delete process.env.STRIPE_WEBHOOK_SECRET; await ctx.close(); }
    });
  }
  await t('P sign in with the mobile number + starter password; "Forgot password?" → a code by e-mail → signed in; a wrong password says so (phone)', async () => {
    seed('home'); const kind = 'phone';
    const ctx = await portalCtx(kind), pg = await watched(ctx, portalOk);
    try {
      await pg.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' }); await pg.waitForSelector('#siEmail', { timeout: 30000 });
      await must(pg, kind, 'sign-in page');
      await pg.fill('#siEmail', S.customer.email); await pg.fill('#siPw', 'wrong-one'); await tap(pg, kind, '#siLogin');
      await pg.waitForFunction(() => (document.querySelector('#siErr') || {}).innerText, null, { timeout: 20000 }); pg.__p.length = 0;
      await pg.fill('#siEmail', S.customer.phone); await pg.fill('#siPw', 'Sample'); await tap(pg, kind, '#siLogin');
      await pg.waitForSelector(SIGNED_IN, { timeout: 30000 }); await must(pg, kind, 'signed in by mobile', { scope: '#main' });
      await tap(pg, kind, '#signOut'); await pg.waitForSelector('#siForgot', { timeout: 20000 });
      await tap(pg, kind, '#siForgot'); await pg.waitForSelector('#siWho', { timeout: 15000 }); await pg.fill('#siWho', S.customer.email);
      const n0 = W.RESEND.length; await tap(pg, kind, '#siSend'); await pg.waitForSelector('#siCode', { timeout: 20000 });
      for (let i = 0; i < 40 && W.RESEND.length === n0; i++) await sleep(250);
      const mail = W.RESEND.slice(n0).find(x => JSON.stringify(x.to).includes(S.customer.email)); const code = mail && (/\b(\d{6})\b/.exec(String(mail.html).replace(/<[^>]+>/g, ' ')) || [])[1];
      assert.ok(code, 'a code e-mail');
      await must(pg, kind, 'code page');
      await pg.fill('#siCode', code); await tap(pg, kind, '#siVerify'); await pg.waitForSelector(SIGNED_IN, { timeout: 30000 });
      await must(pg, kind, 'signed in by code', { scope: '#main' });
    } finally { await ctx.close(); }
  });
  await t('P insurance job (phone): the insurance card (carrier, claim, adjuster with a call button); "We need from you" → a PDF uploaded; the adjuster added to the customer\'s team signs in with a code and sees the job', async () => {
    seed('ins'); const kind = 'phone';
    const nr = await W.handlerCall('cust-care', { action: 'needs-request', pid: S.pid, items: [{ kind: 'policy', label: 'Your insurance policy (declarations page)' }] }, { authorization: 'Bearer good-pm' });
    assert.ok(nr.status === 200 && nr.data.ok !== false, 'needs-request: ' + JSON.stringify(nr.data).slice(0, 200));
    const ctx = await portalCtx(kind), pg = await watched(ctx, portalOk);
    try {
      await signInPw(pg, kind, S.customer.email, 'Sample');
      const home = await pg.$eval('#main', e => e.innerText);
      assert.ok(/CLM-20491/.test(home) && /Alex Adjuster/.test(home), 'the insurance card: ' + home.slice(0, 300));
      assert.ok(await pg.$('#main a[href^="tel:"][href*="9015550177"]'), 'a call-the-adjuster button');
      await everyTab(pg, kind, 'insurance');
      await tabTo(pg, kind, 'home');
      const inp = await pg.waitForSelector('#main input[type=file]', { state: 'attached', timeout: 20000 }).catch(() => null);
      assert.ok(inp, '"We need from you" upload on Home: ' + (await pg.$eval('#main', e => e.innerText.slice(0, 300))));
      await inp.setInputFiles(TMPF + '/policy.pdf');
      const send = await pg.$('#main [data-need-send], #main button:has-text("Send")'); if (send) await tap(pg, kind, send);
      const answered = await pg.waitForFunction(() => /sent|received|✓/i.test((document.querySelector('[data-gc-needs], #gcNeeds, #pneeds') || document.querySelector('#main')).innerText), null, { timeout: 20000 }).catch(() => null);
      assert.ok(answered, 'the upload was taken');
      await must(pg, kind, 'insurance needs sent', { scope: '#main' });
      /* the customer adds the adjuster to their team (the 👥 card's server action), the adjuster signs in with an e-mailed code */
      const sess = await pg.evaluate(() => localStorage.getItem('gc_portal_s'));
      const add = await W.handlerCall('portal-access', { action: 'c-team-add', projectId: S.pid, name: 'Alex Adjuster', email: 'alex.adjuster@example.com' }, { 'x-portal-session': sess });
      assert.ok(add.data.ok, 'team add: ' + JSON.stringify(add.data).slice(0, 200));
      await tap(pg, kind, '#signOut'); await pg.waitForSelector('#siForgot', { timeout: 20000 });
      await tap(pg, kind, '#siForgot'); await pg.waitForSelector('#siWho'); await pg.fill('#siWho', 'alex.adjuster@example.com');
      const n0 = W.RESEND.length; await tap(pg, kind, '#siSend'); await pg.waitForSelector('#siCode', { timeout: 20000 });
      for (let i = 0; i < 40 && W.RESEND.length === n0; i++) await sleep(250);
      const mail = W.RESEND.slice(n0).find(x => JSON.stringify(x.to).includes('alex.adjuster')); const code = mail && (/\b(\d{6})\b/.exec(String(mail.html).replace(/<[^>]+>/g, ' ')) || [])[1];
      assert.ok(code, 'the team member gets a code');
      await pg.fill('#siCode', code); await tap(pg, kind, '#siVerify'); await pg.waitForSelector(SIGNED_IN, { timeout: 30000 });
      assert.ok(/Roof & Kitchen/.test(await pg.$eval('#jobName', e => e.innerText)), 'the team member sees the job');
      await everyTab(pg, kind, 'team member');
    } finally { await ctx.close(); }
  });
  for (const kind of ['phone', 'desktop']) {
    await t('P property manager (' + kind + '): two commercial jobs → the job list → each job, every tab; "Request a change" sends to GrayCo', async () => {
      seed('pm');
      const ctx = await portalCtx(kind), pg = await watched(ctx, portalOk);
      try {
        await signInPw(pg, kind, S.customer.email, 'Sample');
        await pg.waitForSelector('#main .jobrow', { timeout: 20000 });
        await must(pg, kind, 'pm job list', { scope: '#main' });
        const rows = await pg.$$eval('#main .jobrow', b => b.map(x => x.getAttribute('data-job')));
        assert.deepStrictEqual(rows.sort(), ['PSAMPLE1', 'PSAMPLE2']);
        await tap(pg, kind, '#main .jobrow[data-job="PSAMPLE2"]'); await pg.waitForSelector('#tabs:not([hidden])', { timeout: 20000 });
        assert.ok(/Building B/.test(await pg.$eval('#jobName', e => e.innerText)));
        await everyTab(pg, kind, 'property manager');
        await tabTo(pg, kind, 'home');
        const rq = await pg.$('#main button:has-text("Request a change")');
        if (rq) {
          await tap(pg, kind, rq); await pg.waitForSelector('#gcpr-sheet textarea, #gcpr-sheet input[type=text]', { timeout: 15000 });
          const ta = await pg.$('#gcpr-sheet textarea'); await ta.fill('Please add two outlets in the break room.');
          let hit = null; pg.on('request', q => { if (/portal-req/.test(q.url()) && q.method() === 'POST') hit = q.postData(); });
          const go = await pg.$('#gcpr-sheet button.gold, #gcpr-sheet button:has-text("Send")'); await tap(pg, kind, go);
          for (let i = 0; i < 40 && !hit; i++) await sleep(250);
          assert.ok(hit && /outlets/.test(hit), 'the request went to portal-req');
          await pg.waitForFunction(() => /sent|thank|received/i.test((document.querySelector('#gcpr-sheet') || document.querySelector('#main')).innerText), null, { timeout: 20000 });
          await must(pg, kind, 'pm request sent', { scope: '#main' });
        }
      } finally { await ctx.close(); }
    });
  }
  await t('P Spanish (phone): EN / ES → the portal in Spanish, every tab, no English sign-in words left', async () => {
    seed('home'); const kind = 'phone';
    const ctx = await portalCtx(kind, { lang: 'es' }), pg = await watched(ctx, portalOk);
    try {
      await pg.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' }); await pg.waitForSelector('#siEmail', { timeout: 30000 });
      const si = await pg.$eval('#main', e => e.innerText); assert.ok(/Contraseña|contraseña|Entrar/.test(si), 'sign-in in Spanish: ' + si.slice(0, 160));
      await pg.fill('#siEmail', S.customer.email); await pg.fill('#siPw', 'Sample'); await tap(pg, kind, '#siLogin'); await pg.waitForSelector(SIGNED_IN, { timeout: 30000 });
      assert.ok(/^Hola/.test(await pg.$eval('#hi', e => e.innerText)), 'Hola');
      await everyTab(pg, kind, 'spanish');
      await tap(pg, kind, '#langBtn'); await pg.waitForFunction(() => /^Hi/.test(document.querySelector('#hi').innerText), null, { timeout: 15000 });
      await must(pg, kind, 'back to English', { scope: '#main' });
    } finally { await ctx.close(); }
  });
}

/* ═════════ W: the website (built like Netlify builds it, served on grayco-cs.com) ═════════ */
function buildSite(){
  const dir = '/dev/shm/pubsweep_site_' + process.pid; fs.rmSync(dir, { recursive: true, force: true });
  fs.cpSync(path.join(R, 'website'), dir, { recursive: true, filter: s => !/node_modules/.test(s) });
  execFileSync(process.execPath, ['build-pages.mjs'], { cwd: dir, stdio: 'pipe' });
  return dir;
}
function siteServer(dir){
  const rules = [];
  for (const l of fs.readFileSync(path.join(dir, '_redirects'), 'utf8').split('\n')) { const m = /^(\/\S*)\s+(\S+)\s+(\d+)/.exec(l); if (m) rules.push({ from: m[1], to: m[2], st: +m[3] }); }
  const toml = fs.readFileSync(path.join(dir, 'netlify.toml'), 'utf8');
  for (const b of toml.split(/^\[\[redirects\]\]\s*$/m).slice(1)) { const g = k => (new RegExp('^\\s*' + k + '\\s*=\\s*"([^"]*)"', 'm').exec(b) || [])[1]; const st = +((/status\s*=\s*(\d+)/.exec(b) || [])[1] || 301); if (g('from')) rules.push({ from: g('from'), to: g('to'), st }); }
  const POSTS = [];
  const server = http.createServer((rq, rs) => {
    const u = new URL(rq.url, 'http://x'); let p = decodeURIComponent(u.pathname);
    if (p.startsWith('/.netlify/functions/')) { POSTS.push(p); rs.writeHead(404, { 'Content-Type': 'application/json' }); return rs.end('{}'); }   /* get-content: nothing saved → the built-in content */
    const r = rules.find(x => x.from === p || (x.from.endsWith('/*') && p.startsWith(x.from.slice(0, -1))));
    let st = 200;
    if (r) { if (r.st === 200) p = r.to; else if (r.st === 404) { p = '/404.html'; st = 404; } else { rs.writeHead(r.st, { Location: r.to }); return rs.end(); } }
    let f = path.join(dir, p === '/' ? 'index.html' : p);
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!f.startsWith(dir) || !fs.existsSync(f)) { f = path.join(dir, '404.html'); st = 404; }
    const ct = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain', '.json': 'application/json', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream';
    rs.writeHead(st, { 'Content-Type': ct }); fs.createReadStream(f).pipe(rs);
  });
  return new Promise(res => server.listen(0, '127.0.0.1', () => res({ server, POSTS, ORIGIN: 'http://grayco-cs.com:' + server.address().port, close: () => new Promise(r => server.close(r)) })));
}
if (!ONLY || ONLY === 'web') {
  console.log('\nWEBSITE');
  const dir = buildSite(), site = await siteServer(dir);
  const pages = ['/', '/company', '/services', '/projects', '/news', '/careers', '/contact'].concat(fs.readFileSync(path.join(dir, '_redirects'), 'utf8').split('\n').map(l => (/^(\/[a-z0-9-]+)\s+\/l\//.exec(l) || [])[1]).filter(Boolean));
  const INTAKE = [];
  const webRoute = async (r, u, rq) => {
    if (u.hostname === 'crm.grayco-cs.com' && u.pathname === '/.netlify/functions/website-intake') {
      if (rq.method() === 'OPTIONS') { r.fulfill({ status: 204, headers: CORS, body: '' }); return true; }
      if (rq.method() === 'GET') { r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: '{"ok":true,"token":"tok_test"}' }); return true; }
      INTAKE.push(JSON.parse(rq.postData() || '{}')); r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: '{"ok":true}' }); return true;
    }
    if (u.hostname === 'crm.grayco-cs.com' && /mkt-public/.test(u.pathname)) { r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: '{"ok":true}' }); return true; }
    return false;
  };
  const webOk = (u, st) => st === 404 && (/^\/(data\/content\.json|\.netlify\/functions\/get-content)/.test(u.pathname) || /favicon/.test(u.pathname) || u.pathname === '/this-page-does-not-exist');
  for (const kind of ['phone', 'desktop']) {
    await t('W website (' + kind + '): ' + pages.length + ' pages + the 404 page load clean, every same-site link opens, the address is the office of the day (' + WANTS + ')', async () => {
      const ctx = await newCtx(kind, { route: webRoute }), pg = await watched(ctx, webOk);
      const probs = [];
      try {
        for (const p of pages.concat(['/this-page-does-not-exist'])) {
          await pg.goto(site.ORIGIN + p, { waitUntil: 'load' }); await sleep(400);
          const pr = await screen(pg, kind, 'web' + p.replace(/\//g, '_'), { min: /does-not-exist/.test(p) ? 40 : 80 });   /* the 404 page is short on purpose: a line + home / contact */
          try { await linksOk(pg, p); } catch (e) { pr.push(String(e.message).split('\n')[0]); }
          const txt = await pg.evaluate(() => document.body.innerText);
          if (OLD.test(txt)) pr.push('OLD ADDRESS on the page');
          if (p !== '/this-page-does-not-exist' && !WANT.test(txt + await pg.content())) pr.push('no ' + WANTS + ' address');
          if (pr.length) probs.push(p + ': ' + pr.join(' · '));
        }
      } finally { await ctx.close(); }
      assert.ok(!probs.length, probs.join('\n      '));
    });
  }
  await t('W website lead forms (phone): empty → the browser stops it (nothing sent); filled → the CRM\'s website-intake gets the visitor\'s words and the page says thank you — /contact and a landing page', async () => {
    const kind = 'phone', ctx = await newCtx(kind, { route: webRoute }), pg = await watched(ctx, webOk);
    try {
      await pg.goto(site.ORIGIN + '/contact', { waitUntil: 'load' });
      const f = await pg.waitForSelector('form:has(#cfSend)', { timeout: 15000 });
      await f.scrollIntoViewIfNeeded(); INTAKE.length = 0;
      await tap(pg, kind, '#cfSend'); await sleep(800);
      assert.strictEqual(INTAKE.length, 0, 'an empty form was sent');
      assert.ok(await pg.$eval('form:has(#cfSend)', x => !x.checkValidity()), 'the empty form is invalid');
      const fill = async (sel, v) => { const el = await pg.$(sel); if (el && await el.isVisible()) await el.fill(v); };
      await fill('form:has(#cfSend) [name=name]', 'Pat Sample'); await fill('form:has(#cfSend) [name=email]', 'pat.sample@example.com'); await fill('form:has(#cfSend) [name=phone]', '901-555-0101');
      await fill('form:has(#cfSend) [name=company]', ''); await fill('form:has(#cfSend) [name=location]', 'Memphis, TN'); await fill('form:has(#cfSend) [name=message]', 'Water came in through the ceiling — need someone this week.');
      const sel = await pg.$('form:has(#cfSend) select[name=type]'); if (sel) await sel.selectOption({ index: 1 });
      const still = await pg.$$eval('form:has(#cfSend) :invalid', xs => xs.map(x => x.name || x.id)); assert.deepStrictEqual(still, [], 'fields still invalid');
      await tap(pg, kind, '#cfSend');
      for (let i = 0; i < 40 && !INTAKE.length; i++) await sleep(250);
      assert.ok(INTAKE.length === 1 && INTAKE[0].email === 'pat.sample@example.com' && /ceiling/.test(INTAKE[0].message) && INTAKE[0].token === 'tok_test', 'the intake got: ' + JSON.stringify(INTAKE[0] || null).slice(0, 200));
      await pg.waitForFunction(() => /Thank you/.test(document.querySelector('#cfMsg').innerText), null, { timeout: 15000 });
      await must(pg, kind, 'contact sent');
      /* a landing page's form */
      const lp = pages.find(p => /water-damage/.test(p)) || pages[pages.length - 1];
      await pg.goto(site.ORIGIN + lp, { waitUntil: 'load' }); INTAKE.length = 0;
      const lf = await pg.$('form'); assert.ok(lf, 'a form on ' + lp);
      const btn = await lf.$('button[type=submit], button:not([type]), input[type=submit]'); await btn.scrollIntoViewIfNeeded(); await tap(pg, kind, btn); await sleep(800);
      assert.strictEqual(INTAKE.length, 0, 'an empty landing form was sent');
      for (const inp of await lf.$$('input:not([type=hidden]):not([type=checkbox]), textarea')) { if (!(await inp.isVisible())) continue; const nm = (await inp.getAttribute('name')) || ''; const ty = (await inp.getAttribute('type')) || '';
        await inp.fill(ty === 'email' || /mail/.test(nm) ? 'pat.sample@example.com' : ty === 'tel' || /phone/.test(nm) ? '901-555-0101' : /addr|zip/.test(nm) ? '38103' : 'Pat Sample — water in the kitchen'); }
      for (const s of await lf.$$('select')) await s.selectOption({ index: 1 }).catch(() => {});
      for (const c of await lf.$$('input[type=checkbox][required]')) await c.check();
      await tap(pg, kind, btn);
      for (let i = 0; i < 40 && !INTAKE.length; i++) await sleep(250);
      assert.ok(INTAKE.length === 1 && /example\.com/.test(INTAKE[0].email || '') , lp + ' → the intake got: ' + JSON.stringify(INTAKE[0] || null).slice(0, 200));
      await sleep(800); await must(pg, kind, 'landing sent');
    } finally { await ctx.close(); }
  });
  await t('W content saved in the website editor with the other office (' + (MOVED ? '4007 Broadway' : '5792 Ferguson') + ') is shown with ' + WANTS + ' on every part of the page (desktop)', async () => {
    const live = JSON.parse(fs.readFileSync(path.join(dir, 'index.html'), 'utf8').match(/const DEFAULT_CONTENT = (\{[\s\S]*?\});\n/)[1]);
    const other = MOVED ? '4007 Broadway Road' : '5792 Ferguson Road', otherZ = MOVED ? '38135' : '38134', otherRd = MOVED ? 'Broadway Road' : 'Ferguson Road';
    live.contact.address = other + ', Bartlett, TN ' + otherZ; live.footer.license = 'Licensed General Contractor in Tennessee (#85034), Arkansas & Mississippi — ' + other + ', Bartlett, TN ' + otherZ;
    live.locations[0].copy = 'GrayCo is headquartered on ' + otherRd + ' in Bartlett. Together we can grow communities.';
    const ctx = await newCtx('desktop', { route: async (r, u, rq) => webRoute(r, u, rq) }), pg = await watched(ctx, webOk);
    await pg.route('**/.netlify/functions/get-content', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(live) }));
    try {
      for (const p of ['/', '/company', '/contact']) {
        await pg.goto(site.ORIGIN + p, { waitUntil: 'load' }); await sleep(600);
        const txt = await pg.evaluate(() => document.body.innerText);
        assert.ok(!OLD.test(txt) && !new RegExp('headquartered on ' + (MOVED ? 'Broadway' : 'Ferguson')).test(txt) && WANT.test(txt), p + ': ' + (OLD.exec(txt) || ['no ' + WANTS])[0]);
      }
      await must(pg, 'desktop', 'web saved content');
    } finally { await ctx.close(); }
  });
  await site.close(); fs.rmSync(dir, { recursive: true, force: true });
}

/* ═════════ C: the CRM's public pages (crm.grayco-cs.com, no sign-in) ═════════ */
if (!ONLY || ONLY === 'pages') {
  console.log('\nPUBLIC CRM PAGES');
  const SENT = [];
  const pageRoute = async (r, u, rq) => false;
  const LIST = ['portal-terms.html', 'privacy.html', 'terms.html', 'sms-consent.html', 'sub-privacy.html', 'sub-terms.html', 'esign-consent.html', 'cancel-notice.html', 'print/index.html',
    'roofcheck.html', 'coupon.html', 'giveaway.html', 'partner.html', 'celebrate.html'];
  const okFail = (u, st) => /\/\.netlify\/functions\//.test(u.pathname) && st < 500 || /favicon/.test(u.pathname);
  for (const kind of ['phone', 'desktop']) {
    await t('C public CRM pages (' + kind + '): ' + LIST.length + ' pages load clean, links open, the office of the day; their forms stop when empty and send to their own function', async () => {
      seed('home');
      const ctx = await newCtx(kind, { route: pageRoute }), pg = await watched(ctx, okFail);
      pg.on('request', q => { if (q.method() === 'POST' && /\.netlify\/functions\//.test(q.url())) SENT.push({ fn: q.url().split('/').pop().split('?')[0], body: q.postData() || '' }); });
      const probs = [];
      try {
        for (const p of LIST) {
          await pg.goto(CRM_ORIGIN + '/' + p, { waitUntil: 'load' }); await sleep(700);
          const pr = await screen(pg, kind, 'crm_' + p, { min: 40, tinyOk: /print\//.test(p) });
          try { await linksOk(pg, p); } catch (e) { pr.push(String(e.message).split('\n').slice(0, 3).join(' ')); }
          const txt = await pg.evaluate(() => document.body.innerText); if (OLD.test(txt)) pr.push('OLD ADDRESS');
          /* a form on the page: tap its button empty → nothing is sent */
          const btn = await pg.$('form button[type=submit]:visible, form button:not([type]):visible, form input[type=submit]:visible');
          if (btn) { const n0 = SENT.length; await btn.scrollIntoViewIfNeeded().catch(() => {}); await (kind === 'phone' ? btn.tap() : btn.click()).catch(() => {}); await sleep(700);
            if (SENT.length > n0 && !/partner_link/.test(SENT[SENT.length - 1].body)) pr.push('an EMPTY form was sent: ' + SENT[SENT.length - 1].fn + ' ' + SENT[SENT.length - 1].body.slice(0, 80));
            pg.__p.length = 0; }
          if (pr.length) probs.push(p + ': ' + pr.join(' · '));
        }
      } finally { await ctx.close(); }
      assert.ok(!probs.length, probs.join('\n      '));
    });
  }
}

await browser.close().catch(() => {}); await srv.close().catch(() => {});
fs.rmSync(TMPF, { recursive: true, force: true });
console.log('\n' + passed + ' passed, ' + failed + ' failed · ' + Math.round((Date.now() - T0) / 1000) + ' s · screenshots of problems: ' + SHOTS);
process.exit(failed ? 1 : 0);
