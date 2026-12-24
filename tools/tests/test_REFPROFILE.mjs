// test_REFPROFILE.mjs [repo] [shot-dir] — patch REFPROFILE (owner 12/24: "use your referral credits in your profile if you have any in the portal"),
// made-up customer, phone and desktop: no credit = nothing about it in "Your info"; credit = the amount, "Use credit on this job" and a gift code, pressed for real.
import path from 'path'; import fs from 'fs'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), SHOTS = process.argv[3] || '/tmp/refprofile'; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href), S = W.S; W.setAt('2026-12-17T16:00:00Z'); W.seedSample({ crmDocs: false });
const req = createRequire(import.meta.url), R = req(path.join(W.FNDIR, '_lib/referral.js')), KV = req(path.join(W.FNDIR, 'bid-inbox.js'))._lib, at = '2026-12-01T00:00:00Z', me = S.customer.email.toLowerCase();
const seed = async bal => { const put = (k, v) => KV.kvCas(k, () => v); await put(R.K.members, [{ id: 'M1', code: 'R-ZZTEST', name: S.customer.name, email: me, phone: S.customer.phone, pid: S.pid, createdAt: at }]);
  await put(R.K.ledger, bal ? [{ id: 'L1', memberId: 'M1', type: 'earn', amount: bal, at, referredName: 'Fenella Quizzley' }] : []); await put(R.K.cards, []); W.resetCaches(); };
const srv = await W.startServer(), b = await W.launch();
async function open(kind){ const ctx = await W.context(b, kind, { clock: true }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await pg.goto(srv.ORIGIN + '/#t=' + S.link); await pg.waitForSelector('#gcRefCard', { timeout: 30000 }); return { ctx, pg, errs }; }
for (const kind of ['phone', 'desktop']) {
  await seed(0); let x = await open(kind); await x.pg.waitForTimeout(800);
  ok(await x.pg.locator('#gcInfo').count() === 1 && await x.pg.locator('#gcInfoCredit').count() === 0 && !/Use credit on this job|Use your credit/.test(await x.pg.innerText('#main')), kind + ': no credit = nothing about using it'); await x.ctx.close();
  await seed(1400); x = await open(kind); const pg = x.pg, box = pg.locator('#gcInfo #gcInfoCredit'); await box.waitFor({ timeout: 10000 });
  ok(/1,400/.test(await box.innerText()) && await pg.locator('#gcRefCard >> text=Use credit on this job').count() === 0, kind + ': "Your info" shows the $1,400 and the buttons, once on the page', await box.innerText());
  await pg.click('#gcRefToInfo'); await pg.waitForTimeout(900); await box.locator('text=Use credit on this job').click(); await box.locator('input').fill('400'); await pg.locator('#gcInfo').screenshot({ path: path.join(SHOTS, 'info_use_' + kind + '.png') });
  await box.locator('text=Ask to use my credit').click(); await box.locator('text=/office will put/').waitFor({ timeout: 10000 });
  ok(/\$400/.test(await box.locator('[role=status]').innerText()) && await pg.locator('#gcRefCard [role=status]').count() === 0, kind + ': asked to use $400, the answer stands where it was pressed');
  await box.locator('text=Make a gift code').click(); await box.locator('input').fill('1400'); await box.locator('text=Make my gift code').click(); await box.locator('b.sel').waitFor({ timeout: 10000 });
  ok(/^GC-/.test((await box.locator('b.sel').innerText()).trim()) && /\$0/.test(await pg.innerText('#gcInfoBal')), kind + ': the whole credit as a gift code: the code stays until it is saved');
  await box.locator('text=/I saved it/').click(); await pg.waitForTimeout(300);
  ok(await pg.locator('#gcInfoCredit').count() === 0 && (await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)) && !x.errs.length, kind + ': nothing left = gone again; no page errors, no sideways scroll', x.errs); await x.ctx.close();
}
await b.close(); srv.close && srv.close(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
