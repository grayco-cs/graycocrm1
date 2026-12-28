/* test_PORTALOPEN.mjs <repo> — the customer leaves her job's page open on her phone and looks again the next day (made-up customer).
   Before: a page left open never read the job again: the new invoice, photo and message were not there until she closed the page.
     1 Payments was open; next day a new invoice is there when she takes the phone out again; still on Payments
     2 she tapped another tab the next day (the page never slept): the new invoice is there too
     3 a new photo shows after coming back
     4 words she was typing, and a name typed on a paper to sign, are still there after coming back (nothing is drawn over them)
     5 coming back within two minutes asks the server nothing
   Exit 1 on any failure. */
import path from 'path'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.');
const W = await import(pathToFileURL(REPO + '/tools/tests/custportal_world.mjs').href), S = W.S;
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ FAIL ' + n + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 400))); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
W.fullClock(); W.setDay(); W.seedSample({ crmDocs: false, photos: 6 }); W.newOnly(false);
const PH = W.get('gc_photos'), late = PH.find(x => x.pid === S.pid || x.projectId === S.pid) || PH[0]; W.put('gc_photos', PH.filter(x => x !== late));   /* the photo the crew takes later */
const srv = await W.startServer(), b = await W.launch();
const ctx = await W.context(b, 'phone', { clock: true }), p = await ctx.newPage(); p.setDefaultTimeout(12000);
const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
let views = 0; p.on('request', r => { if (/portal-access|functions\/portal/.test(r.url()) && /"action":"(c-)?view"/.test(r.postData() || '')) views++; });
const inv = (no, amt) => { W.put('invs', W.get('invs').concat([{ id: 'INV' + no, pid: S.pid, po: 'S1001', invNum: no, type: 'client', drawType: 'Final', amt, status: 'Sent', date: '2026-11-02', dueDate: '2026-11-16', emailedAt: '2026-11-02T15:00:00Z' }])); W.resetCaches(); };
const later = h => p.evaluate(h => { const o = Date.now; const n = h * 36e5; Date.now = () => o() + n; }, h);
const back = async () => { await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(2500); };
const tab = async k => { await p.click('#tabs button[data-tab="' + k + '"]'); await sleep(900); };
const txt = () => p.$eval('#main', e => e.innerText), on = () => p.$eval('#tabs button[aria-selected="true"]', e => e.getAttribute('data-tab'));
try {
  await p.goto(srv.ORIGIN + '/'); await p.waitForSelector('#siEmail'); await p.fill('#siEmail', S.customer.email); await p.fill('#siPw', 'Sample'); await p.click('#siLogin');
  await p.waitForSelector('#siCode'); await p.fill('#siCode', W.lastCode()); await p.click('#siVerify'); await p.waitForSelector('#spNew'); await sleep(250); await p.fill('#spNew', 'Birch-Lane-9'); await p.fill('#spNew2', 'Birch-Lane-9'); await p.click('#spSave');
  await p.waitForSelector('#tabs button[data-tab="pay"]', { state: 'visible' }); await sleep(2500);
  await tab('pay'); const v0 = views; await back(); ok(views === v0, '5 coming back at once asks nothing again', { v0, views });
  inv('1003', 5150); await later(20); await p.evaluate(() => window.scrollTo(0, 300)); await back();
  ok(/1003/.test(await txt()) && /5,150/.test(await txt()), '1 the next day, phone taken out again: invoice #1003 is there', (await txt()).slice(0, 500)); ok(await on() === 'pay', '1 …and she is still on Payments', await on());
  inv('1004', 2345); await later(5); await tab('docs'); await tab('pay'); await sleep(1500);
  ok(/1004/.test(await txt()), '2 page never slept: tapping a tab hours later brings invoice #1004', (await txt()).slice(-500));
  await tab('photos'); await sleep(1500); const n0 = await p.$$eval('#main button[aria-label="Open photo"]', x => x.length); W.put('gc_photos', PH); W.resetCaches(); await later(5); await back();
  const n1 = await p.$$eval('#main button[aria-label="Open photo"]', x => x.length); ok(n0 > 0 && n1 === n0 + 1, '3 a photo taken since then is there after coming back', { n0, n1 });
  await tab('msgs'); await p.fill('#cMsgText', 'Please leave the ladder'); inv('1005', 77); await later(5); await back();
  ok(await p.inputValue('#cMsgText') === 'Please leave the ladder', '4 the words she was typing are still there'); await p.fill('#cMsgText', '');
  await tab('home'); await sleep(1500); const nm = await p.$('#gcesign input.sel-name'); if (nm) await nm.fill('Sample Customer'); await later(5); await back();
  ok(!!nm && await p.$eval('#gcesign input.sel-name', e => e.value) === 'Sample Customer', '4 the name typed on a paper to sign is still there');
  if (nm) await p.fill('#gcesign input.sel-name', '');
  ok(!errs.length, 'no page errors', errs);
} catch (e) { ok(false, 'stopped: ' + String(e.stack || e).slice(0, 500)); }
await b.close(); console.log('PORTALOPEN ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
