/* patch PORTALWELCOME — "👋 Welcome to your GrayCo portal" on the customer portal's Home, worded per customer kind.
   node tools/tests/test_PORTALWELCOME.mjs [--no-browser]
   Offline (custportal_world.mjs: fake cloud, the REAL portal function behind a local server with netlify.toml's portal-host rules).
     NODE    the kind comes from the server (welcome.js custKind rules) for homeowner / insurance / pm / gc / unknown; only
             { kind, jobs, key } is sent (no name, contact, staff-only or sub data); a property manager's job count;
             patch_PORTALWELCOME.py is idempotent; portal-welcome.js is served on the portal host; no alert / confirm / timers / fetch
     BROWSER phone + desktop × the 5 kinds: the card on top of Home with the kind's words, 4–6 rows, the PM's name + phone,
             the insurance box (insurance only), every row opens the right tab, ES words, "Got it" hides it for good,
             gone after the 3rd visit, no page errors
   Screenshots (iPhone size, 2×, "Mrs. Smith", PM "Sample PM") → $PORTALWELCOME_SHOTS (default <scratch>/shots/portalwelcome_<kind>.png). */
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import * as W from './custportal_world.mjs';
const require = createRequire(import.meta.url);
W.fullClock();
const SHOTS = process.env.PORTALWELCOME_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots';
fs.mkdirSync(SHOTS, { recursive: true });
let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }
const S = W.S, L = () => ({ 'x-portal-token': S.link });
const KINDS = ['homeowner', 'insurance', 'pm', 'gc', 'unknown'];
const PM = { name: 'Sample PM', phone: '901-555-0142' };

/* the sample world, dressed as one kind of customer: "Mrs. Smith", PM "Sample PM" */
function seed(kind){
  W.setDay(); W.seedSample({ crmDocs: false }); W.resetCaches();
  const users = W.get('users'); users[0].name = PM.name; W.put('users', users);
  const cust = W.get('customers'); Object.assign(cust[0], { name: 'Mrs. Smith', firstName: 'Mrs. Smith' }); delete cust[0].type;
  const pj = W.get('projects'), j = pj[0];
  Object.assign(j, { name: 'Mrs. Smith — Roof & Kitchen', client: 'Mrs. Smith', pm: PM.name });
  if (kind === 'insurance') Object.assign(j, { type: 'Water Mitigation', isInsurance: true, claimNumber: 'CLM-55501', name: 'Mrs. Smith — Water damage' });
  if (kind === 'pm') { cust[0].type = 'Property Manager'; Object.assign(j, { name: 'Mrs. Smith — 123 Sample St, Unit 4', type: 'Make-ready' });
    pj.push({ id: 'PSAMPLE2', name: 'Mrs. Smith — 45 Oak Ave', client: 'Mrs. Smith', customerId: S.customer.id, clientEmail: S.customer.email, address: '45 Oak Ave, Memphis, TN 38104', pm: PM.name, status: 'active' }); }
  if (kind === 'gc') { cust[0].type = 'General Contractor'; Object.assign(j, { type: 'Commercial', portalStyle: 'gc', name: 'Mrs. Smith Builders — Office fit-out' }); }
  if (kind === 'unknown') Object.assign(j, { type: '' });
  W.put('customers', cust); W.put('projects', pj); W.resetCaches();
}

console.log('NODE');
for (const kind of KINDS) {
  await t('the server says the kind: ' + kind + ' (welcome.js rules), and sends only { kind, jobs, key }', async () => {
    seed(kind);
    const v = (await W.handlerCall('portal', { action: 'view' }, L())).data;
    assert.ok(v && v.welcome, 'a welcome on the view: ' + JSON.stringify(v).slice(0, 200));
    assert.deepStrictEqual(Object.keys(v.welcome).sort(), ['jobs', 'key', 'kind']);
    assert.strictEqual(v.welcome.kind, kind === 'unknown' ? '' : kind);
    assert.ok(/^[0-9a-f]{16}$/.test(v.welcome.key), v.welcome.key);
    assert.strictEqual(v.welcome.jobs, kind === 'pm' ? 2 : 1, 'jobs ' + v.welcome.jobs);
    const j = JSON.stringify(v.welcome); for (const w of [S.sub, 'INTERNAL', S.customer.email, 'Smith', '901']) assert.ok(!j.includes(w), 'leak: ' + w);
    if (kind === 'insurance') assert.ok(v.insurance, 'the insurance view');
  });
}
await t('an adjuster / a guest sign-in gets no welcome; the kind is never read from the page', async () => {
  const src = fs.readFileSync(path.join(W.FNDIR, 'portal.js'), 'utf8');
  assert.ok(/view\.welcome = view\.viewer === 'ins' \|\| view\.viewer === 'guest' \? null : welcomeOf\(data, p, row\)/.test(src));
  assert.ok(!/body\.kind|body\.welcome/.test(src.slice(src.indexOf('function welcomeOf'), src.indexOf('function welcomeOf') + 1500)), 'welcomeOf reads nothing the page sent');
});
await t('patch_PORTALWELCOME.py: idempotent (asserts its anchors, "already patched" the 2nd time); portal.html loads portal-welcome.js; the portal host serves it', async () => {
  const tmp = '/dev/shm/pw_portal_' + process.pid + '.html';
  const orig = fs.readFileSync(path.join(W.ROOT, 'portal.html'), 'utf8');
  assert.ok(orig.includes('<script src="/portal-welcome.js" defer></script>') && /welcome: V && V\.welcome \|\| null/.test(orig), 'portal.html is patched');
  const out = execFileSync('python3', [path.join(W.ROOT, 'tools/patch_PORTALWELCOME.py'), path.join(W.ROOT, 'portal.html')]).toString();
  assert.ok(/already patched/.test(out), out);
  /* on the unpatched file: patched once (exactly the committed portal.html), then "already patched" */
  const base = orig.replace(/, app: APPMODE,\n  \/\* patch PORTALWELCOME[\s\S]*?lang: LANG \}; \}/, ', app: APPMODE }; }')
    .replace('<script src="/portal-welcome.js" defer></script>   <!-- patch PORTALWELCOME: 👋 Welcome to your GrayCo portal (worded by customer kind) -->\n', '');
  fs.writeFileSync(tmp, base);
  try {
    assert.ok(!base.includes('PORTALWELCOME') && !base.includes('portal-welcome'), 'the unpatched copy');
    const o1 = execFileSync('python3', [path.join(W.ROOT, 'tools/patch_PORTALWELCOME.py'), tmp]).toString(); assert.ok(/: patched/.test(o1), o1);
    assert.strictEqual(fs.readFileSync(tmp, 'utf8'), orig, 'the patch makes exactly the committed portal.html');
    const o2 = execFileSync('python3', [path.join(W.ROOT, 'tools/patch_PORTALWELCOME.py'), tmp]).toString(); assert.ok(/already patched/.test(o2), o2);
  } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
  const rd = W.applyRedirects(W.tomlRedirects(), W.HOST, '/portal-welcome.js');
  assert.ok(rd && rd.status === 200 && rd.to === '/portal-welcome.js', 'netlify.toml: ' + JSON.stringify(rd));
});
await t('portal-welcome.js: no alert / confirm, no timers, no requests of its own, storage in try / catch; no "unit access"; every kind has 4–6 rows in EN and ES', async () => {
  const js = fs.readFileSync(path.join(W.ROOT, 'portal-welcome.js'), 'utf8');
  const code = js.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\balert\s*\(|\bconfirm\s*\(|setTimeout|setInterval|fetch\s*\(|XMLHttpRequest|sendBeacon/.test(code), 'no alert / confirm / timers / requests');
  assert.ok(!/unit access/i.test(js), 'no unit-access claim');
  for (const m of code.matchAll(/(localStorage|sessionStorage)\.(getItem|setItem)/g)) { const at = code.lastIndexOf('try {', m.index); assert.ok(at > -1 && m.index - at < 200, 'storage in try: ' + code.slice(m.index - 40, m.index + 30)); }
  global.window = { GCPortalMain: null }; global.document = { getElementById: () => null, querySelector: () => null, head: { appendChild(){} } }; global.MutationObserver = function(){ this.observe = () => {}; };
  delete require.cache[require.resolve(path.join(W.ROOT, 'portal-welcome.js'))]; require(path.join(W.ROOT, 'portal-welcome.js'));
  const WD = global.window._gcPortalWelcome.words;
  for (const lg of ['en', 'es']) for (const k of ['homeowner', 'insurance', 'pm', 'gc', '']) { const r = WD[lg][k].rows; assert.ok(r.length >= 4 && r.length <= 6, lg + ' ' + k + ' ' + r.length); assert.ok(WD[lg][k].hi); }
  assert.ok(WD.en.insurance.boxT && WD.es.insurance.boxT);
  delete global.window; delete global.document; delete global.MutationObserver;
});

/* ═════════ the browser ═════════ */
if (!process.argv.includes('--no-browser')) {
  console.log('BROWSER');
  const srv = await W.startServer();
  const browser = await W.launch();
  const ERRS = [], HTTPERR = [];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function watch(pg, tag){
    pg.on('pageerror', e => ERRS.push(tag + ': ' + e.message));
    pg.on('dialog', d => { ERRS.push(tag + ': a dialog ' + d.type()); d.dismiss().catch(() => {}); });
    pg.on('response', r => { const st = r.status(); if ((st >= 400) && !/favicon/.test(r.url())) HTTPERR.push(tag + ' ' + st + ' ' + r.url().replace(/#.*/, '').slice(0, 120)); });
  }
  const open = async (ctx, tag) => { const pg = await ctx.newPage(); watch(pg, tag); await pg.goto(srv.ORIGIN + '/#t=' + S.link); await pg.waitForSelector('#tabs:not([hidden])', { timeout: 20000 }); return pg; };
  const sel = pg => pg.$eval('#tabs button[aria-selected="true"]', b => b.getAttribute('data-tab'));
  const WORDS = { homeowner: ['Thank you for choosing GrayCo! Everything about your project', 'Sign your estimate and change orders'], insurance: ['sorry you are dealing with this', 'Working with your insurance company', 'Scope and claim documents'],
    pm: ['Status, approvals, invoices and documents for your properties', 'You have 2 properties with us', 'W-9'], gc: ['Your project with us, in one place for your team', 'Pay applications and invoices', 'lien waivers'], unknown: ['Everything about your job is in one place', 'Documents to sign'] };
  for (const dev of ['phone', 'desktop']) {
    for (const kind of KINDS) {
      await t(dev + ' · ' + kind + ': the card on top of Home — its words, 4–6 rows, the PM; each row opens the right tab; ES; Got it hides it for good', async () => {
        seed(kind);
        const ctx = await W.context(browser, dev, { clock: true });
        const pg = await open(ctx, dev + '/' + kind);
        await pg.waitForSelector('#gcWelcome', { timeout: 15000 }); await sleep(600);
        assert.strictEqual(await pg.getAttribute('#gcWelcome', 'data-kind'), kind);
        const txt = await pg.textContent('#gcWelcome');
        assert.ok(txt.includes('👋 Welcome to your GrayCo portal'), txt);
        for (const w of WORDS[kind]) assert.ok(txt.includes(w), kind + ' missing "' + w + '": ' + txt);
        assert.ok(txt.includes(PM.name) && txt.includes(PM.phone) && await pg.$('#gcWelcome a[href="tel:9015550142"]'), 'the PM name + phone');
        assert.strictEqual(!!(await pg.$('#gcWelcome [data-pw-ins]')), kind === 'insurance', 'the insurance box only for insurance');
        assert.strictEqual(!!(await pg.$('#gcWelcome [data-pw-multi]')), kind === 'pm', 'all your properties only for the property manager with 2 jobs');
        assert.ok(!/unit access/i.test(txt) && !txt.includes(W.S.sub) && !/INTERNAL/.test(txt), 'nothing it should not say');
        /* on top of Home (only the job switcher may be above it) */
        const top = await pg.evaluate(() => { const m = document.getElementById('main'), host = m.querySelector('.col-r') || m; let f = host.firstElementChild; while (f && f.classList.contains('jobbar')) f = f.nextElementSibling;
          const wy = document.getElementById('gcWelcome').getBoundingClientRect().top;   /* drawn on top too (flex order): no other Home card above it */
          const above = [].filter.call(host.children, c => c.id !== 'gcWelcome' && !c.classList.contains('jobbar') && c.getBoundingClientRect().height > 0 && c.getBoundingClientRect().top < wy).map(c => c.id || c.className);
          return { first: f && f.id, above }; });
        assert.strictEqual(top.first, 'gcWelcome', 'first card on Home'); assert.deepStrictEqual(top.above, [], 'nothing drawn above it');
        const rows = await pg.$$eval('#gcWelcome [data-pw-go]', l => l.map(b => b.getAttribute('data-pw-go')));
        assert.ok(rows.length >= 4 && rows.length <= 6, rows.join(','));
        if (dev === 'phone') {   /* the owner's picture: the top of Home down to the end of the card (the phone's width, a taller screen) */
          await pg.evaluate(() => window.scrollTo(0, 0)); await sleep(300);
          const bottom = await pg.evaluate(() => Math.ceil(document.getElementById('gcWelcome').getBoundingClientRect().bottom + window.scrollY));
          await pg.setViewportSize({ width: 390, height: Math.max(844, bottom + 100) }); await sleep(400);
          await pg.screenshot({ path: path.join(SHOTS, 'portalwelcome_' + kind + '.png') });
          await pg.setViewportSize({ width: 390, height: 844 }); await sleep(200);
        }
        /* every row → its tab (the schedule → Home, scrolled to it); Home again → the card is back on top */
        for (let i = 0; i < rows.length; i++) {
          await pg.click('#tabs button[data-tab="home"]'); await pg.waitForSelector('#gcWelcome');
          const btn = (await pg.$$('#gcWelcome [data-pw-go]'))[i]; await btn.click(); await sleep(250);
          const want = rows[i] === 'sched' ? 'home' : rows[i];
          assert.strictEqual(await sel(pg), want, 'row ' + rows[i] + ' → ' + await sel(pg));
          if (rows[i] === 'msgs') assert.ok(await pg.$('#cMsgText'), 'the Messages tab is open');
          if (rows[i] === 'sched') assert.ok(await pg.evaluate(() => !!(document.getElementById('schedSteps') || document.getElementById('insTrack') || document.getElementById('gc-claimhelp') || document.getElementById('claim') || document.getElementById('track'))), 'the schedule / where the job stands is on Home');
        }
        await pg.click('#tabs button[data-tab="home"]'); await pg.waitForSelector('#gcWelcome');
        /* Español */
        const lang = async l => { await pg.click('#langBtn'); await pg.click('#gcLangMenu [data-lang=' + l + ']'); await sleep(500); };   /* patch PORTALLANG: 🌐 is a menu of languages now, not an EN / ES switch */
        await lang('es');
        const es = await pg.textContent('#gcWelcome'); assert.ok(es.includes('Bienvenido a su portal GrayCo') && es.includes('Entendido'), es.slice(0, 120));
        await lang('en'); assert.ok((await pg.textContent('#gcWelcome')).includes('Got it'));
        /* Got it → gone, and stays gone on this device */
        await pg.click('#gcWelcomeGot'); await sleep(200); assert.ok(!(await pg.$('#gcWelcome')), 'hidden after Got it');
        await pg.click('#tabs button[data-tab="photos"]'); await pg.click('#tabs button[data-tab="home"]'); await sleep(300); assert.ok(!(await pg.$('#gcWelcome')), 'still hidden on Home');
        const p2 = await open(ctx, dev + '/' + kind + '/again'); await sleep(1500); assert.ok(!(await p2.$('#gcWelcome')), 'still hidden when the portal is opened again');
        await ctx.close();
      });
    }
    await t(dev + ': shown on the 1st, 2nd and 3rd visit, not on the 4th; the same tab reloaded is one visit; no storage → it simply shows', async () => {
      seed('homeowner');
      const ctx = await W.context(browser, dev, { clock: true });
      for (let v = 1; v <= 4; v++) {
        const pg = await open(ctx, dev + '/visit' + v); await sleep(1800);
        const on = !!(await pg.$('#gcWelcome'));
        assert.strictEqual(on, v <= 3, 'visit ' + v + ': ' + on);
        if (v === 1) { await pg.reload(); await pg.waitForSelector('#gcWelcome', { timeout: 15000 }); }   /* a reload in the same tab is not a new visit */
        await pg.close();
      }
      await ctx.close();
      const c2 = await W.context(browser, dev, { clock: true });
      await c2.addInitScript(() => { const bad = { get(){ throw new Error('blocked'); } }; try { Object.defineProperty(window, 'localStorage', bad); Object.defineProperty(window, 'sessionStorage', bad); } catch (e) {} });
      const pg = await c2.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
      await pg.goto(srv.ORIGIN + '/#t=' + S.link); await pg.waitForSelector('#gcWelcome', { timeout: 20000 });
      await pg.click('#gcWelcomeGot'); assert.ok(!(await pg.$('#gcWelcome')), 'Got it works without storage');
      assert.ok(!errs.some(e => /welcome|pw-/i.test(e)), 'no welcome errors without storage: ' + errs.join(' | '));
      await c2.close();
    });
  }
  await browser.close(); await srv.close();
  await t('no page errors, no dialogs, no 4xx/5xx', async () => {
    assert.deepStrictEqual(ERRS, []);
    assert.deepStrictEqual(HTTPERR, []);
  });
}
console.log((failed ? 'FAILED ' : 'OK ') + passed + '/' + (passed + failed) + '   screenshots: ' + SHOTS);
process.exit(failed ? 1 : 0);
