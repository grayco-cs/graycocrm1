// test_PORTALKIND_gc.mjs [build-dir] — patch PORTALKIND2 (owner 12/11: GC portal clean-up; "we use AIA type documents too on the
// commercials, have choice for those"). Offline: custportal_world.mjs fakes the cloud; the REAL portal.js / gc-portal.js / gcp.js and
// portal.html in a phone browser; made-up data only ("Sample Builders LLC", "Pat Sample").
//   A. server: the GC / commercial kind (GC style, a GC / business customer — never a homeowner, insurance job or property manager);
//      view.commercial + view.payApps (the #g= link's list, retainage held / released, the job's document: AIA-style or standard,
//      unset → the customer's last choice → AIA-style); payapp-file / payapp-approve (preview cannot approve); our W-9 for a GC
//   B. index.html: 🏗 Pay apps has the "Pay app document" choice, the standard PDF, the format + retainage go to the GC portal
//   C. phone: GC Home + Payments — "Bid / Proposal #", "Accept & sign the bid", no Emergency line, no Household, the commercial
//      E-SIGN words, pay apps with ✅ Approve, none of the homeowner pay lines; a homeowner keeps every one of them.
//   Screenshots (iPhone size, 2×): $PORTALKIND_SHOTS (default <scratch>/portalkind) gc_home.png, gc_payments.png
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const SHOTS = process.env.PORTALKIND_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/portalkind';
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const S = W.S, L = () => ({ 'x-portal-token': S.link });
W.fullClock();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pdf = n => W.storeFile(W.pdfOf(n, ['Sample paper — ' + n]), 'pdf', 'application/pdf');

function home(){
  W.setAt('2026-11-12T16:00:00Z'); W.seedSample({ crmDocs: false, photos: 4 }); W.resetCaches();
  const pj = W.get('projects'), j = pj[0];
  ['insCarrier', 'insuranceCompany', 'isInsurance'].forEach(k => delete j[k]);
  Object.assign(j, { type: 'Residential Roofing', client: 'Pat Sample', name: 'Pat Sample — Roof' }); W.put('projects', pj);
  const c = W.get('customers'); Object.assign(c[0], { name: 'Pat Sample', firstName: 'Pat' }); W.put('customers', c);
  W.TABLES.gc_lead_inbox_kv = []; W.resetCaches();
}
function gc(opts){
  opts = opts || {};
  home();
  const GCN = opts.name || 'Sample Builders LLC', pj = W.get('projects'), j = pj[0];
  Object.assign(j, { name: 'Sample Builders — Office fit-out', client: GCN, type: 'Commercial', portalStyle: opts.style === undefined ? 'gc' : opts.style, contract: 86400, retainageBilled: 0 }, opts.job || {});
  if (opts.otherJob) pj.push(Object.assign({ id: 'PSB2', name: 'Sample Builders — Clinic', client: GCN, customerId: S.customer.id, status: 'active', payAppFormat: 'standard', payAppFormatAt: '2026-11-01T00:00:00Z' }, opts.otherJob));
  W.put('projects', pj);
  const c = W.get('customers'); Object.assign(c[0], { name: GCN, firstName: '', type: opts.custType || 'gc', company: GCN }); W.put('customers', c);
  const est = W.get('estimates'); est[0].name = 'Framing, drywall & paint'; W.put('estimates', est);
  W.put('cos', [{ id: 'CO1', pid: S.pid, coNum: 1, desc: 'Extra door frames (4)', amt: 1850, status: 'Approved', date: '2026-10-28', gcpCoId: 'GCO1' }]);   /* the GC link's #1, imported into the CRM job */
  W.put('invs', [{ id: 'INVG1', pid: S.pid, invNum: '1001', type: 'client', drawType: 'Pay application #1', amt: 21600, status: 'Paid', date: '2026-10-31', paidDate: '2026-11-08', payMethod: 'Check' }]);
  const kvt = W.TABLES.gc_lead_inbox_kv; kvt.length = 0;
  const put2 = (key, v) => kvt.push({ key, value: JSON.stringify(v), updated_at: '2026-11-12T00:00:00Z' });
  put2('gc_company_docs', [{ id: 'cd1', kind: 'coi', title: 'Certificate of insurance (COI)', ref: pdf('COI'), name: 'coi.pdf', type: 'application/pdf', expires: '2027-06-30', at: '2026-07-01T00:00:00Z', current: true },
    { id: 'cd2', kind: 'w9', title: 'W-9', ref: pdf('W9'), name: 'w9.pdf', type: 'application/pdf', at: '2026-01-05T00:00:00Z', current: true }]);
  put2('gc_gcp_jobs', { [S.pid]: { payapps: [
      { id: 'PA1', number: 1, period: 'Oct 2026', amount: 21600, retainage: 2400, retainagePct: 10, status: 'paid', ref: pdf('PA1'), sentAt: '2026-10-31T15:00:00Z', paidAt: '2026-11-08T15:00:00Z', source: 'aia' },
      { id: 'PA2', number: 2, period: 'Nov 1–15, 2026', amount: 25920, retainage: 5280, retainagePct: 10, status: 'sent', ref: pdf('PA2'), sentAt: '2026-11-11T15:00:00Z', format: opts.paFormat },
      { id: 'PA3', number: 3, amount: 100, status: 'waiting' }],
    cos: [{ id: 'GCO1', number: 1, title: 'Extra door frames (4)', amount: 1850, status: 'signed', importedAt: '2026-10-29T00:00:00Z', importedAs: 'CO1' },
      { id: 'GCO2', number: 2, title: 'Added soffit at corridor 210', amount: 3150, status: 'signed' }, { id: 'GCO3', number: 3, title: 'Relocate door 212', amount: 900, status: 'sent' }], rfis: [], seq: { pa: 3, co: 1, rfi: 0 }, log: [] } });
  W.resetCaches();
}
async function view(){ return (await W.handlerCall('portal', { action: 'view' }, L())).data; }

console.log('A. server');
{
  const C = require(path.join(build, 'netlify/functions/portal.js'))._core;
  home(); let v = await view();
  ok(v.ok && !v.commercial && !v.payApps, 'a homeowner (cash roof): not commercial, no pay apps', { c: v.commercial });
  gc(); v = await view();
  ok(v.commercial === true && v.variant === 'gc', 'a GC job (we are the sub): view.commercial');
  const P = v.payApps || {};
  ok(P.payapps && P.payapps.map(x => x.id).join() === 'PA1,PA2', 'the pay apps the #g= link shows (never a waiting / draft one)', P.payapps && P.payapps.map(x => x.id));
  ok(P.format === 'aia' && P.payapps[0].format === 'aia' && P.payapps[1].format === 'aia' && /G702/.test(P.formatLabel), 'nothing chosen → AIA-style (G702 / G703), as every pay app was', P);
  ok(P.retainage && P.retainage.held === 5280 && P.retainage.released === 0, 'retainage held / released', P.retainage);
  ok(P.changeOrders && P.changeOrders.length === 3 && P.changeOrders.filter(c => c.number === '1').length === 1, 'ONE change order list: the CRM job\'s #1 and the GC link\'s #1 are the same CO, listed once; #2, #3 from the link', P.changeOrders);
  ok(P.coTotal === 5000, 'the change order total counts every approved / signed CO once (#1 1,850 + #2 3,150; #3 is not signed yet)', P.coTotal);
  ok(!JSON.stringify(P).includes('sb:crm-files'), 'no storage paths to the page');
  ok((v.docs || []).some(d => /GrayCo — W-9/.test(d.title)) && (v.docs || []).some(d => /COI/.test(d.title)), 'our W-9 and COI are in the GC\'s documents (the welcome promises them)', (v.docs || []).map(d => d.title));
  gc({ job: { payAppFormat: 'standard' } }); v = await view();
  ok(v.payApps.format === 'standard' && v.payApps.payapps[1].format === 'standard' && v.payApps.payapps[0].format === 'aia', 'the job says Standard → shown; an app made as AIA stays AIA', v.payApps.payapps.map(x => x.format));
  gc({ otherJob: {} }); v = await view();
  ok(v.payApps.format === 'standard', 'unset on the job → the customer\'s last choice on another job', v.payApps.format);
  gc({ style: '', custType: 'Commercial business', name: 'Sample Dental LLC', job: { type: 'Commercial TI' } }); v = await view();
  ok(v.variant === 'home' && v.commercial === true && (v.docs || []).some(d => /W-9/.test(d.title)), 'a commercial business on the homeowner style: commercial too, with our W-9', { variant: v.variant, c: v.commercial });
  gc({ style: '', custType: 'Property Manager', name: 'Sample Property Group', job: { type: 'Make-ready' } }); v = await view();
  ok(!v.commercial, 'a property manager: not changed');
  gc(); const f = await W.handlerCall('portal', { action: 'payapp-file', id: 'PA2' }, L());
  ok(f.status === 200 && f.data.ok && f.data.url, 'payapp-file: the PDF link', f.data);
  const f2 = await W.handlerCall('portal', { action: 'payapp-file', id: 'PA3' }, L());
  ok(f2.status === 404, 'never a waiting one');
  const bad = await W.handlerCall('portal', { action: 'payapp-approve', id: 'PA2', name: 'x' }, L());
  ok(bad.status === 400, 'approve needs a name');
  const ap = await W.handlerCall('portal', { action: 'payapp-approve', id: 'PA2', name: 'Jordan Sample', note: 'ok' }, L());
  ok(ap.status === 200 && ap.data.ok && ap.data.payapp.status === 'approved', 'payapp-approve: approved, the PM is told', ap.data);
  v = await view(); ok(v.payApps.payapps.find(x => x.id === 'PA2').status === 'approved', 'the portal shows it approved');
  home(); const hf = await W.handlerCall('portal', { action: 'payapp-approve', id: 'PA2', name: 'Pat Sample' }, L());
  ok(hf.status === 404, 'a homeowner job: no pay app actions');
  const G = require(path.join(build, 'netlify/functions/_lib/gcp.js'));
  ok(G.payOut({ id: 'a', source: 'aia' }).format === 'aia' && G.payOut({ id: 'b', format: 'standard' }).format === 'standard', 'gcp.payOut carries the document');
  ok(C.PAYFMT.aia && C.PAYFMT.standard, 'two documents: AIA-style and standard');
}

console.log('B. index.html (patch_PORTALKIND.py step 2)');
{
  const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  const blk = html.slice(html.indexOf('<script id="gc-patch-auto8">'), html.indexOf('</script>', html.indexOf('<script id="gc-patch-auto8">')));
  ok(/patch PORTALKIND2/.test(blk) && /data-a8fmt="1"/.test(blk) && /function payAppPdfStd\(p, app, c\)/.test(blk) && /payAppFmtOf\(p, app\) === 'standard'\) return payAppPdfStd/.test(blk), 'the choice and the standard PDF are in 🏗 Pay apps');
  ok(/retainage: c\.l5, format: payAppFmtOf\(p, draft\)/.test(blk) && /q\.payAppFormat = fv; q\.payAppFormatAt = nowIso\(\)/.test(blk), 'the document and the retainage go with the pay app; the choice is saved on the job');
  ok(/APPLICATION AND CERTIFICATE FOR PAYMENT \(G702\)/.test(blk) && /CONTINUATION SHEET \(G703\)/.test(blk), 'the AIA-style G702 / G703 (patch AUTO8) is unchanged');
  const out = require('child_process').execFileSync('python3', [path.join(build, 'tools/patch_PORTALKIND.py'), path.join(build, 'index.html')]).toString();
  ok(/already patched/.test(out), 'patch_PORTALKIND.py is idempotent', out);
  const fo = fs.readFileSync(path.join(build, 'netlify/functions/field-ops.js'), 'utf8');
  ok(/format: body\.format === 'standard' \? 'standard' : 'aia'/.test(fo), 'field-ops: the GC portal pay app keeps the document');
}

console.log('C. phone (portal.html)');
{
  let chromium = null, devices = null; try { ({ chromium, devices } = require(W.PW)); } catch (e) {}
  if (!chromium) ok(false, 'Playwright is available');
  else {
    fs.mkdirSync(SHOTS, { recursive: true });
    const srv = await W.startServer(), browser = await W.launch(), ERRS = [];
    const open = async () => {
      const ctx = await browser.newContext(Object.assign({}, devices['iPhone 13'], { deviceScaleFactor: 2, serviceWorkers: 'block' }));
      await ctx.route(W.SB + '/**', r => r.fulfill({ status: 404, body: '' }));
      await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
      await ctx.addInitScript(() => { try { localStorage.setItem('gc_pwa_dismiss', String(Date.now())); } catch (e) {} });
      await ctx.addInitScript(W.clockShim, W.realNow() - Date.now());
      const pg = await ctx.newPage(); pg.on('pageerror', e => ERRS.push(e.message));
      await pg.goto(srv.ORIGIN + '/#t=' + S.link); await pg.waitForSelector('#tabs:not([hidden])', { timeout: 30000 }); await sleep(3500);
      return { ctx, pg };
    };
    const txt = pg => pg.evaluate(() => document.body.innerText);
    const tab = async (pg, t) => { await pg.click('#tabs button[data-tab="' + t + '"]'); await sleep(1500); await pg.evaluate(() => window.scrollTo(0, 0)); };
    const shot = async (pg, n) => { await pg.addStyleTag({ content: 'nav.tabs,#tabs{position:static !important}' }); await sleep(200); await pg.screenshot({ path: path.join(SHOTS, n), fullPage: true }); };
    /* the GC */
    gc();
    { const { ctx, pg } = await open(); let t = await txt(pg);
      const eh = await pg.$eval('[data-est-card] h2', e => e.textContent).catch(() => '');
      ok(/^Bid \/ Proposal #/.test(eh) && /Accept & sign the bid/.test(t), 'GC Home: the bid card says "Bid / Proposal #…" and "✅ Accept & sign the bid"', eh);
      ok(!/Emergency \(water, fire\)/.test(t), 'GC Home: no "Emergency (water, fire) 24/7" in How to reach us');
      ok(!/Household/.test(t), 'GC Home: no 👥 Household', (t.match(/.{0,40}Household.{0,40}/) || [])[0]);
      const es = await pg.$eval('[data-gc-esign-text]', e => e.closest('[data-gc-esign]').getAttribute('data-gc-esign-com') + '|' + e.textContent).catch(() => '');
      ok(/^1\|/.test(es) && !/Notice of Cancellation/.test(es) && !/your project/.test(es) && !/selections|warranty certificates/.test(es) && /E-SIGN Act/.test(es), 'GC: the commercial E-SIGN wording (no Notice of Cancellation, "your project", selections / warranty lines)', es.slice(0, 300));
      await shot(pg, 'gc_home.png');
      await tab(pg, 'pay'); t = await txt(pg);
      ok(/Pay applications/.test(t) && /Retainage held/.test(t) && /\$5,280\.00/.test(t) && /Retainage released/.test(t) && /AIA-style \(G702 \/ G703\)/.test(t), 'GC Payments: the pay apps, retainage held / released, the document');
      ok(!!(await pg.$('[data-pa-approve="PA2"]')) && !(await pg.$('[data-pa-approve="PA1"]')), 'GC Payments: ✅ Approve on the one waiting');
      ok(!/hand it to your Project Manager|We do not take credit cards yet|friendly reminder every 15 days/.test(t), 'GC Payments: none of the homeowner pay lines');
      const coN = await pg.$$eval('#gcCos [data-pa-co]', l => l.length), cards = (t.match(/Change orders\n/g) || []).length;
      ok(coN === 3 && !/Approved change orders/.test(t) && await pg.$$eval('section h2', l => l.filter(e => /Change orders$/.test(e.textContent)).length) === 1, 'GC Payments: one "📝 Change orders" list (3 lines), no second "Approved change orders" card', { coN, cards });
      const cm = await pg.$eval('[data-pa-co-money]', e => e.textContent), ctd = await pg.$eval('[data-pa-ctd]', e => e.textContent);
      ok(cm === '$5,000.00' && ctd === '$91,400.00', 'GC Payments: Change orders $5,000.00, Contract to date $91,400.00 (each CO once)', { cm, ctd });
      await shot(pg, 'gc_payments.png');
      await pg.fill('[data-pa-id="PA2"] input[placeholder="Type your name to approve"]', 'Jordan Sample'); await pg.click('[data-pa-approve="PA2"]'); await sleep(3000);
      t = await txt(pg); ok(/Approved by Jordan Sample/.test(t), 'GC Payments: Approve works from the main portal', (t.match(/Pay app #2.{0,80}/) || [])[0]);
      await ctx.close(); }
    /* the homeowner keeps everything */
    home();
    { const { ctx, pg } = await open(); let t = await txt(pg);
      ok(/Estimate #/.test(t) && !/Bid \/ Proposal/.test(t) && /Emergency \(water, fire\)/.test(t), 'homeowner Home: unchanged (Estimate #, the Emergency line)');
      const es = await pg.$eval('[data-gc-esign-text]', e => e.textContent).catch(() => '');
      ok(/Notice of Cancellation/.test(es) && /your project/.test(es), 'homeowner: the E-SIGN text unchanged');
      await tab(pg, 'pay'); t = await txt(pg);
      ok(/hand it to your Project Manager/.test(t) && /friendly reminder every 15 days/.test(t) && !/Pay applications/.test(t), 'homeowner Payments: unchanged');
      await ctx.close(); }
    ok(!ERRS.length, 'no page errors', ERRS);
    await browser.close(); await srv.close();
  }
}
console.log('PORTALKIND_gc: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
