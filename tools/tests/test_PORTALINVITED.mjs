/* test_PORTALINVITED.mjs <repo> — the husband is added to the household and gets GrayCo's invite: "Sign in with this e-mail — we send you a
   sign-in code" (made-up people). He types his e-mail and taps Sign in; he has no password.
   Before: "type your e-mail and password", and nothing on the page about a code (only "Forgot password?").
     1 one button there offers the code; the e-mail he typed is carried over; the code goes to him; he is in and sees the same job
     2 somebody who types nothing gets no such button; the page fits the phone
   Exit 1 on any failure. */
import path from 'path'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.');
const W = await import(pathToFileURL(REPO + '/tools/tests/custportal_world.mjs').href), S = W.S;
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ FAIL ' + n + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 400))); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
W.fullClock(); W.setDay(); W.seedSample({ crmDocs: false, photos: 6 }); W.newOnly(false);
const first = await W.firstSignin(S.customer.email, 'Sample'), hd = { 'x-portal-session': first.data.session };
await W.handlerCall('portal-access', { action: 'c-password', password: 'Birch-Lane-9' }, hd);
const add = await W.handlerCall('portal-access', { action: 'c-team-add', name: 'Pat Partner', email: 'pat@example.com' }, hd);
ok(add.status === 200, 'the account holder adds Pat', add.data);
const srv = await W.startServer(), b = await W.launch(), ctx = await W.context(b, 'phone', { clock: true }), p = await ctx.newPage(); p.setDefaultTimeout(9000);
const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
try {
  await p.goto(srv.ORIGIN + '/'); await p.waitForSelector('#siEmail'); await p.click('#siLogin'); await sleep(300);
  ok(!await p.$('#siNoPw'), '2 nothing typed: no code button');
  await p.fill('#siEmail', 'pat@example.com'); await p.click('#siLogin'); await sleep(300);
  const bt = await p.$('#siNoPw'); ok(!!bt, '1 e-mail typed, no password: a button offers a code', await p.$eval('#main', e => e.innerText.slice(0, 400)));
  ok(/password/i.test(await p.$eval('#siErr, [role=alert]', e => e.textContent)) && !/Enter your e-mail/.test(await p.$eval('#main', e => e.innerText)), '1 the words ask for the password, not for the e-mail he typed', await p.$eval('#siErr, [role=alert]', e => e.textContent));
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '2 it fits the phone');
  if (bt) {
    await bt.click(); await p.waitForSelector('#siWho'); ok(await p.inputValue('#siWho') === 'pat@example.com', '1 his e-mail is already filled in');
    const n = W.RESEND.length; await p.click('#siSend'); await sleep(200); ok(/Sending/.test(await p.$eval('#siSend', e => e.textContent)), '1 while it is sent (3 to 4 seconds, on purpose) the button says so'); await p.waitForSelector('#siCode'); await sleep(500);
    const m = W.RESEND.slice(n); ok(m.length === 1 && /pat@example\.com/.test(JSON.stringify(m[0].to)), '1 one code, to him', m.map(x => [x.to, x.subject]));
    await p.fill('#siCode', W.lastCode()); await p.click('#siVerify'); await p.waitForSelector('#track', { timeout: 20000 });
    ok(/Roof & Kitchen/.test(await p.$eval('#jobName', e => e.textContent)), '1 he is in and sees the same job');
  }
  ok(!errs.length, 'no page errors', errs);
} catch (e) { ok(false, 'stopped: ' + String(e.stack || e).slice(0, 500)); }
await b.close(); console.log('PORTALINVITED ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
