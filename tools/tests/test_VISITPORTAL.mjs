/* patch VISITPORTAL — the customer opens the portal for the first time and the first visit is already there:
   node tools/tests/test_VISITPORTAL.mjs [--no-browser]
   Same offline world as test_CUSTPORTAL_E2E (custportal_world.mjs: fake Supabase / Resend / CompanyCam, the REAL functions behind a
   local server that applies netlify.toml for portal.grayco-cs.com) + visitportal_seed.mjs (the made-up SAMPLE job came from the lead
   LSAMPLE1; the first visit happened on the lead). Phone and desktop:
     1 the e-mailed link → Home shows "🏠 Your first visit": the Estimate visit, Oct 3, "Dana (Project Manager)", what we found, the
       recommended work — nothing internal on the page (raw note, AI summary, gate code, materials, price, phone, sub, staff-only note)
     2 Photos: the visit's photos (the lead's GrayCo Photos + its CompanyCam project + the job's second project) — no staff action;
       the browser never asks for a 🔒 hidden / staff-only / internal / sub / other job's / other customer's picture
     3 another customer's link never shows this visit
     4 no e-mail, no text; no page error, no 4xx / 5xx
   Screenshots → $VISITPORTAL_SHOTS (default /dev/shm/visitportal_shots). */
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import * as W from './custportal_world.mjs';
import { seedVisit, V, leaks, SECRETS } from './visitportal_seed.mjs';
const SHOTS = process.env.VISITPORTAL_SHOTS || '/dev/shm/visitportal_shots';
fs.mkdirSync(SHOTS, { recursive: true });
const S = W.S;
let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }

console.log('NODE');
seedVisit();
const NEVER_PH = ['ph_visit_hidden', 'ph_visit_staff', 'ph_visit_internal', 'ph_visit_sub', 'ph_other_job', 'ph_other_lead'];
const fileName = ref => String(ref || '').replace(/^sb:crm-files\//, '');
const neverFiles = () => (W.get('gc_photos') || []).filter(r => NEVER_PH.includes(r.id)).flatMap(r => [fileName(r.ref), fileName(r.thumbRef)]).filter(Boolean)
  .concat(['v888003.jpg', 'v999001.jpg']);
await t('node: the first open answers with the visit and its photos (the browser part checks the page)', async () => {
  const v = (await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link })).data;
  assert.ok(v.ok && v.visit && v.visit.first.kind === 'Estimate visit', JSON.stringify(v.visit));
  const ph = (await W.handlerCall('portal', { action: 'photos' }, { 'x-portal-token': S.link })).data.photos.map(x => x.id);
  ['ph_visit_0', 'cc_888001', 'cc_555001'].forEach(id => assert.ok(ph.includes(id), id));
  assert.deepStrictEqual(leaks(v.visit), []);
  assert.strictEqual(W.RESEND.length, 0, 'no e-mail');
});

if (!process.argv.includes('--no-browser')) {
  console.log('BROWSER');
  const srv = await W.startServer();
  const browser = await W.launch();
  const ERRS = [], HTTPERR = [], REQS = [];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const shot = async (pg, name) => { await sleep(300); await pg.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: false }); };
  function watch(pg, kind){
    pg.on('pageerror', e => ERRS.push(kind + ': ' + e.message));
    pg.on('request', r => REQS.push(r.url()));
    pg.on('response', r => { const st = r.status(); if ((st >= 400) && !/favicon|fonts\./.test(r.url())) HTTPERR.push(kind + ' ' + st + ' ' + r.url().replace(/token=[^&]+/, 'token=…').slice(0, 140)); });
  }
  for (const kind of ['phone', 'desktop']) {
    seedVisit(); REQS.length = 0;
    await t(kind + ': 1 the e-mailed link → Home shows 🏠 Your first visit: the Estimate visit, who came, what we found, the recommended work', async () => {
      const ctx = await W.context(browser, kind), pg = await ctx.newPage(); watch(pg, kind);
      await pg.goto(srv.ORIGIN + '/#t=' + S.link); await pg.waitForSelector('#track', { timeout: 20000 });
      await pg.waitForSelector('#gcVisit', { timeout: 15000 });
      const card = await pg.textContent('#gcVisit');
      for (const w of ['Your first visit', 'Estimate visit', 'Oct 3, 2026', 'Dana (Project Manager)', 'Carl (Field team)', 'What we found', 'Hail hits on the front slope', 'Recommended work', 'Replace cracked shingles', 'Our trade partner to reframe the soffit'])
        assert.ok(card.includes(w), w + ' — ' + card.slice(0, 300));
      const body = await pg.textContent('body');
      /* the PM card shows the PM's own e-mail (as before); "margin" / "INTERNAL" / "Other Person" are checked in the card and the answers */
      const bad = SECRETS.filter(w => !/^(margin|INTERNAL|Other Person|pm\.sample@)$/.test(w)).filter(w => body.toLowerCase().includes(w.toLowerCase()));
      assert.deepStrictEqual(bad, [], 'nothing internal on the page');
      assert.ok(!/pm\.sample@/.test(card), 'no e-mail in the card');
      assert.ok(!/Avery/.test(card) && !/Meeting/.test(card) && !/Walkthrough/.test(card), 'no private row, meeting or future visit');
      await pg.$eval('#gcVisit', el => el.scrollIntoView()); await shot(pg, kind + '_01_first_visit');
      await ctx.close();
    });
    await t(kind + ': 2 Photos: the visit\'s photos are there on first open; a 🔒 / internal / sub / other job\'s picture is never even asked for', async () => {
      const ctx = await W.context(browser, kind), pg = await ctx.newPage(); watch(pg, kind);
      await pg.goto(srv.ORIGIN + '/#t=' + S.link); await pg.waitForSelector('#gcVisit', { timeout: 20000 });
      await pg.click('#gcVisit button'); await pg.waitForSelector('#gp-gallery #grid img', { timeout: 15000 }); await sleep(1500);
      const imgs = await pg.$$eval('#gp-gallery #grid img', l => l.map(i => i.getAttribute('src') || ''));
      const want = (W.get('gc_photos') || []).filter(r => r.id === 'ph_visit_0' || r.id === 'ph_visit_1').map(r => fileName(r.thumbRef));
      want.forEach(f => assert.ok(imgs.some(u => u.includes(f)), 'the lead\'s GrayCo photo ' + f.slice(0, 10)));
      ['v888001.jpg', 'v888002.jpg', 'v555001.jpg'].forEach(f => assert.ok(imgs.some(u => u.includes('t_' + f) || u.includes(f)), 'CompanyCam ' + f));
      const asked = neverFiles().filter(f => REQS.some(u => u.includes(f)) || imgs.some(u => u.includes(f)));
      assert.deepStrictEqual(asked, [], 'never asked for');
      await shot(pg, kind + '_02_photos');
      await ctx.close();
    });
    await t(kind + ': 3 another customer\'s link never shows this visit or its photos', async () => {
      const ctx = await W.context(browser, kind), pg = await ctx.newPage(); watch(pg, kind);
      await pg.goto(srv.ORIGIN + '/#t=' + S.otherLink); await pg.waitForSelector('#track', { timeout: 20000 }); await sleep(1200);
      const body = await pg.textContent('body');
      assert.ok(!/Hail hits|Replace cracked shingles|Sample Customer/.test(body), 'none of the sample customer\'s visit');
      await ctx.close();
    });
  }
  await t('4 nothing e-mailed or texted; no page error; no 4xx / 5xx', async () => {
    assert.strictEqual(W.RESEND.length, 0, 'no e-mail: ' + JSON.stringify(W.RESEND.map(m => m.subject)));
    assert.ok(!W.CALLS.some(c => /twilio|telnyx|sms|messag/i.test(c)), 'no text');
    assert.deepStrictEqual(ERRS, []); assert.deepStrictEqual(HTTPERR, []);
  });
  await browser.close(); await srv.close();
}
console.log(failed ? 'FAILED ' + passed + '/' + (passed + failed) : 'PASSED ' + passed + '/' + passed + '   screenshots: ' + SHOTS);
process.exit(failed ? 1 : 0);
