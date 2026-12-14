/* patch STAGESYNC — the progress % moves "Where your job is" (owner 12/14: a commercial job at 90 % showed "Scheduled / mobilizing —
   now" in the portal: "shouldn't this update to active when it's active or over 0% in CRM too").
   node tools/tests/test_STAGESYNC.mjs
     A node: the shared rule (stagesync-core.js) — > 0 % In progress, 100 % Punch list / final invoice, never Closed, never backward,
       0 % keeps the stage, a person's pick wins until the progress changes, an old pick is a floor
     B the portal server (the REAL netlify/functions/portal.js, offline world custportal_world.mjs): an old commercial GC job at 90 %
       with its CRM stage still "signed" shows In progress (no fix-up write); homeowner names on a residential job; 100 % with open
       punch → Punch list, without → Pay application / final invoice; no e-mail; screenshots (desktop 1440 + phone 390)
     C the CRM (offline harness_N.mjs, made-up data): 📈 Update Progress to 90 % → the job is saved at once with the stage (stageSync)
       + a log line, "Automatic — now: In progress" in ✏️ Edit portal; dragging back to 0 % keeps In progress; no customer message;
       no page error; screenshots
   Screenshots → $STAGESYNC_SHOTS (default /tmp/claude-0/s/056645135592/scratchpad/stagesync). Made-up data only. */
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { createRequire } from 'module';
import { pathToFileURL, fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.env.STAGESYNC_SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/stagesync';
fs.mkdirSync(SHOTS, { recursive: true });
const NM = '/opt/node-tools/node_modules';
if (!process.env.PLAYWRIGHT_DIR && fs.existsSync(NM + '/playwright/index.js')) process.env.PLAYWRIGHT_DIR = NM + '/playwright/index.js';
if (!process.env.NODE_PATH && fs.existsSync(NM + '/playwright')) process.env.NODE_PATH = NM;
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_N.mjs';
let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ═════════ A. the rule ═════════ */
console.log('A. node: the shared rule');
const C = require(path.join(ROOT, 'stagesync-core.js'));
const st = (p, c) => C.stageOf(p, c || {});
await t('progress > 0 → In progress, even with the CRM stage still "signed" (the owner\'s job)', () => {
  const r = st({ status: 'approved', jobStage: 'signed', pct: 90 });
  assert.strictEqual(r.name, 'In progress'); assert.strictEqual(r.gcName, 'In progress');
  assert.strictEqual(st({ status: 'approved', jobStage: 'signed', pct: 0, startDate: '2099-01-01' }).gcName, 'Scheduled / mobilizing');
  assert.strictEqual(st({ status: 'active', progress: 40 }).name, 'In progress', 'an imported progress counts too');
});
await t('100 % → Punch list with open punch items, else Final invoice / Pay application; never Closed by progress', () => {
  assert.strictEqual(st({ status: 'active', pct: 100 }, { openPunch: true }).gcName, 'Punch list');
  const r = st({ status: 'active', pct: 100 }); assert.strictEqual(r.name, 'Final invoice'); assert.strictEqual(r.gcName, 'Pay application / final invoice');
  assert.notStrictEqual(st({ status: 'active', pct: 100, jobStage: 'in_progress' }).name, 'Closed');
  assert.strictEqual(st({ status: 'completed', pct: 100 }).name, 'Closed', 'a person closing the job still closes it');
  const m = C.onProgress({ status: 'active', pct: 50, stageSync: { i: 8 } }, 100, {}, 'x');
  assert.ok(m.patch.stageSync.i <= 7 && !('status' in m.patch), 'progress never closes a job and never writes a status ' + JSON.stringify(m.patch));
  assert.ok(!('status' in C.onPick({ pct: 10 }, 8, 'x')), 'a pick writes no status');
});
await t('never backward: a later stage already set stays; 0 % keeps the remembered stage', () => {
  assert.strictEqual(st({ status: 'active', pct: 40, jobStage: 'substantial' }).name, 'Punch list');
  assert.strictEqual(st({ status: 'active', pct: 40, jobStage: 'complete' }).name, 'Final invoice');
  const p = { status: 'approved', jobStage: 'signed', pct: 90, startDate: '2099-01-01' };
  const m = C.onProgress(p, 0, {}, 'Demo PM'); assert.strictEqual(m.changed, false);
  assert.strictEqual(st(Object.assign({}, p, m.patch, { pct: 0 })).name, 'In progress', 'back to 0 % keeps In progress');
});
await t('a person\'s pick wins until the progress changes; an old pick (no %) is a floor', () => {
  const p = { status: 'active', pct: 60 };
  const pk = C.onPick(p, 4, 'Demo PM'), q = Object.assign({}, p, { portalStage: 4 }, pk);
  assert.strictEqual(st(q).name, 'Contract signed + scheduled', 'the pick wins at the same %');
  const mv = C.onProgress(q, 65, {}, 'Demo PM');
  assert.strictEqual(mv.after.name, 'In progress'); assert.ok(mv.changed && mv.patch.stageLog.length === 2, 'logged');
  assert.strictEqual(st({ status: 'active', pct: 60, portalStage: 4 }).name, 'In progress', 'old pick below the progress rule');
  assert.strictEqual(st({ status: 'active', pct: 60, portalStage: 7 }).name, 'Final invoice', 'old later pick stays');
  const back = C.onPick({ status: 'active', pct: 100 }, 5, 'x');
  assert.strictEqual(st(Object.assign({ status: 'active', pct: 100, portalStage: 5 }, back)).name, 'In progress', 'a person may set it back');
});

/* ═════════ B. the portal server ═════════ */
console.log('B. the portal (real portal.js, offline)');
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href);
const S = W.S;
function seedJob(change){
  W.seedSample({ photos: 4, crmDocs: false });
  const l = W.get('projects'); Object.assign(l[0], { progress: undefined, pct: 0 }, change); W.put('projects', l); W.resetCaches();
}
const view = async () => (await W.handlerCall('portal', { action: 'view' }, { 'x-portal-token': S.link })).data;
const GC = { name: 'Sample Distribution Center — TI', client: 'Sample Builders Construction LLC', type: 'Commercial', portalStyle: 'gc', status: 'approved', jobStage: 'signed', startDate: '2026-10-08' };
await t('an old commercial GC job dragged to 90 % (CRM stage still "signed") → "In progress", nothing written', async () => {
  seedJob(Object.assign({}, GC, { pct: 90 }));
  const before = JSON.stringify(W.get('projects'));
  const v = await view();
  assert.strictEqual(v.variant, 'gc'); assert.strictEqual(v.job.stageName, 'In progress', JSON.stringify(v.job.stages) + ' ' + v.job.stage);
  assert.deepStrictEqual(v.job.stages.slice(0, 3), ['Bid submitted', 'Awarded / subcontract signed', 'Scheduled / mobilizing']);
  assert.strictEqual(JSON.stringify(W.get('projects')), before, 'read only');
  seedJob(Object.assign({}, GC, { pct: 0, startDate: '2099-01-01' }));
  assert.strictEqual((await view()).job.stageName, 'Scheduled / mobilizing', 'at 0 % it is where it was');
});
await t('a residential job uses its own names: 50 % → In progress; 100 % → Punch list / Final invoice', async () => {
  seedJob({ status: 'approved', jobStage: 'signed', pct: 50 });
  let v = await view(); assert.strictEqual(v.variant, 'home'); assert.strictEqual(v.job.stageName, 'In progress');
  seedJob({ status: 'active', pct: 100 }); W.put('punch', [{ id: 'pu1', pid: S.pid, text: 'Touch up paint', status: 'open' }]); W.resetCaches();
  assert.strictEqual((await view()).job.stageName, 'Punch list');
  seedJob({ status: 'active', pct: 100 }); W.put('punch', [{ id: 'pu1', pid: S.pid, text: 'Touch up paint', status: 'open', done: true }]); W.resetCaches();
  v = await view(); assert.strictEqual(v.job.stageName, 'Final invoice');
  seedJob(Object.assign({}, GC, { status: 'active', pct: 100 })); v = await view(); assert.strictEqual(v.job.stageName, 'Pay application / final invoice');
  assert.strictEqual(W.RESEND.length, 0, 'no e-mail');
});
await t('a person\'s pick at this % wins on the portal; an old pick below the progress gives way', async () => {
  seedJob(Object.assign({}, GC, { pct: 90, portalStage: 4, portalStagePct: 90 })); assert.strictEqual((await view()).job.stageName, 'Scheduled / mobilizing');
  seedJob(Object.assign({}, GC, { pct: 90, portalStage: 4 })); assert.strictEqual((await view()).job.stageName, 'In progress');
});
if (!process.argv.includes('--no-browser')) {
  const srv = await W.startServer(), browser = await W.launch(), ERRS = [];
  for (const kind of ['desktop', 'phone']) {
    await t(kind + ': the portal page shows "In progress — now" for the 90 % commercial job (screenshot)', async () => {
      seedJob(Object.assign({}, GC, { pct: 90 }));
      const ctx = await W.context(browser, kind, { wide: { width: 1440, height: 900 } }), pg = await ctx.newPage();
      pg.on('pageerror', e => ERRS.push(kind + ': ' + e.message));
      if (kind === 'desktop') { const cdp = await ctx.newCDPSession(pg); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }); }
      await pg.goto(srv.ORIGIN + '/#t=' + S.link); await pg.waitForSelector('#track', { timeout: 20000 }); await sleep(1200);
      const card = await pg.evaluate(() => { const h = [...document.querySelectorAll('h2')].find(x => /Where your job is/.test(x.textContent)); const c = h && h.closest('.card, section, div[class]'); if (c) c.scrollIntoView({ block: 'center' }); return c ? c.textContent : ''; });
      assert.ok(/In progress/.test(card), card.slice(0, 300));
      const now = await pg.evaluate(() => { const h = [...document.querySelectorAll('h2')].find(x => /Where your job is/.test(x.textContent)); const p = h && h.parentElement.querySelector('.pill.now'); return p ? p.textContent : ''; });
      assert.strictEqual(now.trim(), 'In progress');
      await sleep(300); await pg.screenshot({ path: path.join(SHOTS, 'portal_' + kind + '.png') });
      await ctx.close();
    });
  }
  await t('portal: no page error, no e-mail', async () => { assert.deepStrictEqual(ERRS, []); assert.strictEqual(W.RESEND.length, 0); });
  await browser.close(); await srv.close();

  /* ═════════ C. the CRM ═════════ */
  console.log('C. the CRM (offline harness)');
  const H = await import(pathToFileURL(HARNESS).href);
  const ADMIN = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-wesley');
  const ago = d => new Date(Date.now() - d * 864e5).toISOString();
  H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', role: 'Project Manager', active: true }]);
  H.cset('projects', [
    { id: 'PCOM', autoPO: 'C901', name: 'Sample Distribution Center — TI', client: 'Sample Builders Construction LLC', address: '400 Demo Industrial Pkwy, Memphis, TN', type: 'Commercial', portalStyle: 'gc', pm: 'Demo PM',
      status: 'active', jobStage: 'signed', pct: 0, startDate: '2099-01-05', contract: 0, portalUrl: 'https://portal.grayco-cs.com/#t=' + 'S'.repeat(43), created: '2026-12-01', updatedAt: ago(2) },
    { id: 'PRES', autoPO: 'C902', name: 'Sample Kitchen', client: 'Sample Homeowner', address: '12 Demo Ln', type: 'Kitchen', pm: 'Demo PM', status: 'active', pct: 30, updatedAt: ago(3) }]);
  ['customers', 'subs', 'vendors', 'schedule', 'projectDocs', 'punch', 'estimates', 'invs', 'expenses', 'leads'].forEach(k => H.cset(k, []));
  const cproj = id => ((H.cget('projects') || []).find(p => p.id === id) || {});
  const A = await H.computer('Desk', { build: ROOT });
  const dsf = async () => { const cdp = await A.ctx.newCDPSession(A.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }); };
  try {
    await t('admin signs in; the CRM side is wired (the progress writer is wrapped)', async () => {
      assert.ok(await H.signIn(A, ADMIN, 20000));
      await H.waitFor(A, () => (window._crm && window._crm.projects || []).length >= 2, null, 45000); await sleep(3000);
      assert.ok(await A.ev(() => !!(window.GCStageSyncCRM && window.GCStageSyncCRM.wrapped())));
      assert.strictEqual(await A.ev(() => window.GCStageSyncCRM.stage(window._crm.projects.find(p => p.id === 'PCOM')).gcName), 'Scheduled / mobilizing');
    });
    let fnAt = 0;
    await t('📈 Update Progress → 90 %: saved at once with the stage In progress + a log line; a note, no box', async () => {
      fnAt = A.fn.length;
      await A.ev(() => window._gcOpenFieldProgress('PCOM'));
      await A.page().waitForSelector('#_fpSlider', { timeout: 10000 });
      await A.ev(() => { const s = document.getElementById('_fpSlider'); s.value = '90'; s.dispatchEvent(new Event('input', { bubbles: true })); });
      await A.page().click('#_fpSave');
      let p = {}; for (let i = 0; i < 60; i++) { p = cproj('PCOM'); if (+p.pct === 90 && p.stageSync) break; await sleep(500); }
      assert.strictEqual(+p.pct, 90, JSON.stringify(p).slice(0, 400));
      assert.ok(p.stageSync && p.stageSync.i === 5 && p.stageSync.name === 'In progress', JSON.stringify(p.stageSync));
      assert.ok((p.stageLog || []).filter(x => x.to === 'In progress' && x.pct === 90).length === 1, 'one log line ' + JSON.stringify(p.stageLog));
      assert.ok((p.autoLog || []).some(x => /Portal stage: Scheduled \/ mobilizing → In progress \(progress 90%\)/.test(x.text)), JSON.stringify(p.autoLog));
      assert.strictEqual(A.dialogs.length, 0, JSON.stringify(A.dialogs));
    });
    await t('✏️ Edit portal shows "Automatic — now: In progress" (the portal\'s own answer) — screenshot', async () => {
      await dsf();
      await A.ev(() => { document.querySelectorAll('[id^=_fp],._gcSheetOv').forEach(o => o.remove()); window._gcPortalEd.open('PCOM'); });
      await H.waitFor(A, () => !!document.querySelector('select[data-f="stage"]'), null, 10000);
      const txt = await A.ev(() => { const s = document.querySelector('select[data-f="stage"]'); s.scrollIntoView({ block: 'center' }); return s.options[s.selectedIndex].textContent; });
      assert.ok(/Automatic \(from the job\) — now: In progress/.test(txt), txt);
      await sleep(500); await A.page().screenshot({ path: path.join(SHOTS, 'crm_desktop_edit_portal.png') });
    });
    await t('back to 0 % keeps In progress; no customer message; no page error', async () => {
      await A.ev(() => window._gcSetProjectPct('PCOM', 0));
      let p = {}; for (let i = 0; i < 40; i++) { p = cproj('PCOM'); if (+p.pct === 0) break; await sleep(500); }
      assert.strictEqual(+p.pct, 0); assert.ok(!/complete|closed/i.test(p.status), 'no Complete / Closed status written: ' + p.status);
      assert.strictEqual(await A.ev(() => window.GCStageSyncCRM.stage(window._crm.projects.find(p => p.id === 'PCOM')).name), 'In progress');
      assert.strictEqual(C.stageOf(p, {}).name, 'In progress', 'the portal\'s rule on the saved job');
      const sent = A.fn.slice(fnAt).filter(f => f.method === 'POST' && /send|notify|mail|sms|twilio|resend/i.test(f.name + ' ' + ((f.body && (f.body.action || f.body.op)) || '')) && !/^(texts|mail-center|mail-all)$/.test(f.name) || (f.body && /^(send|notify|sendLink|notifyDocs|text|sms|email)$/i.test(f.body.action || '')));
      assert.deepStrictEqual(sent.map(f => f.name + ':' + ((f.body && f.body.action) || '')), []);
      assert.deepStrictEqual(A.errs, []);
    });
    await t('phone: the 📈 Update Progress screen + the note (screenshot)', async () => {
      const P = await H.computer('Phone', { build: ROOT, mobile: true });
      try {
        assert.ok(await H.signIn(P, ADMIN, 20000));
        await H.waitFor(P, () => (window._crm && window._crm.projects || []).length >= 2, null, 45000); await sleep(2500);
        const cdp = await P.ctx.newCDPSession(P.page()); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
        await P.ev(() => window._gcOpenFieldProgress('PRES'));
        await P.page().waitForSelector('#_fpSlider', { timeout: 10000 });
        await P.ev(() => { const s = document.getElementById('_fpSlider'); s.value = '100'; s.dispatchEvent(new Event('input', { bubbles: true })); });
        await P.page().click('#_fpSave'); await sleep(1500);
        let p = {}; for (let i = 0; i < 120; i++) { p = cproj('PRES'); if (p.stageSync && p.stageSync.pct === 100) break; await sleep(500); }
        assert.strictEqual(p.stageSync && p.stageSync.name, 'Final invoice', JSON.stringify(p.stageSync));
        await P.page().screenshot({ path: path.join(SHOTS, 'crm_phone_progress_note.png') });
        assert.deepStrictEqual(P.errs, []);
      } finally { await P.close().catch(() => {}); }
    });
  } finally { await A.close().catch(() => {}); }
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
