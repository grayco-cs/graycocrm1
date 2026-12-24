// test_FIRSTCODE.mjs [repo] [shot-dir] — patch FIRSTCODE on the real portal page, phone 390, made-up customer, nothing leaves this computer.
//   1 the public sign-in page does not say what the starting password is, in any of the 7 languages
//   2 the stranger's steps on the page: e-mail + first name → only "One more step"; guesses open nothing; no password was made
//   3 the real customer: e-mail + first name → the code from the e-mail → own password → the job; the next visit: no code
//   4 a page left open from before (it knows no code step) says what to do    5 Arabic: no English left on the step, no sideways scroll
//   6 the admins' list in ⚙ Admin settings → 🌐 Portal health (phone + desktop)
import path from 'path'; import fs from 'fs'; import { pathToFileURL } from 'url';
const ROOT = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); };
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href), S = W.S, MAIL = S.customer.email;
const fresh = () => { W.seedSample({ crmDocs: false }); for (const k of ['session', 'login', 'lock', 'code']) W.TABLES['gc_portal_' + k] = []; W.RESEND.length = 0; W.resetCaches(); };
fresh(); const srv = await W.startServer(), br = await W.launch(), errs = [];
const page = async () => { const ctx = await W.context(br, 'phone'), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); }); await p.goto(srv.ORIGIN + '/'); await p.waitForSelector('#siEmail', { timeout: 20000 }); return p; };
const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, n), fullPage: true }); } };
const sign = async (p, w) => { await p.fill('#siEmail', MAIL); await p.fill('#siPw', w); await p.click('#siLogin'); };
const wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
try {
  { const p = await page(), said = [], src = fs.readFileSync(path.join(ROOT, 'portal.html'), 'utf8') + fs.readFileSync(path.join(ROOT, 'portal-i18n.js'), 'utf8');
    for (const l of ['en', 'es', 'ar', 'zh', 'ja', 'vi', 'ko']) { await p.evaluate(x => window.GCI18N.set(x), l); await p.waitForTimeout(250); const t = await p.innerText('#signinBox'); if (/first name|first word|primer nombre|primera palabra|اسمك الأول|您的名字|お名前|이름/.test(t)) said.push(l); if (l === 'en') await shot(p, 'fc1_signin_page_phone.png'); }
    ok('1 the public sign-in page (and its files) do not tell the starting password', !said.length && !/Your password is your first name/.test(src), said); await p.context().close(); }
  { const p = await page(); await sign(p, 'Sample'); await p.waitForSelector('#firstCodeBox', { timeout: 20000 }); const t = await p.innerText('#firstCodeBox');
    ok('2 the stranger sees only "One more step": no job, no name, nothing said about right or wrong', !/Roof|123 Sample St|Sample Customer|•/.test(await p.innerText('body')) && /If what you typed is right/.test(t) && /901-585-0944/.test(t), t);
    ok('2 …the code went to the address on the job', W.RESEND.length === 1 && [].concat(W.RESEND[0].to).join() === MAIL, W.RESEND.map(m => m.to));
    for (const c of ['000000', '123456']) { await p.fill('#siCode', c); await p.click('#siVerify'); await p.waitForFunction(() => document.getElementById('siErr').textContent && !document.getElementById('siVerify').disabled, null, { timeout: 15000 }); }
    ok('2 …guesses open nothing and no password was made', !!(await p.$('#firstCodeBox')) && !W.TABLES.gc_portal_login.length && !W.TABLES.gc_portal_session.length); await shot(p, 'fc2b_wrong_code_phone.png'); await p.context().close(); }
  fresh();
  { const p = await page(); await sign(p, 'sample'); await p.waitForSelector('#firstCodeBox', { timeout: 20000 }); await shot(p, 'fc2_code_step_phone.png'); ok('3 phone: no sideways scroll, the code box is a number box the phone can fill from the text', await wide(p) <= 1 && await p.getAttribute('#siCode', 'autocomplete') === 'one-time-code');
    await p.fill('#siCode', W.lastCode()); await p.click('#siVerify'); await p.waitForSelector('#setPwStep', { timeout: 20000 }); await shot(p, 'fc3_own_password_phone.png'); ok('3 the right code → "Set your own password" first', !(await p.$('#track')));
    await p.reload(); await p.waitForSelector('#setPwStep', { timeout: 20000 }); await p.fill('#spNew', 'Birch-Lane-55'); await p.fill('#spNew2', 'Birch-Lane-55'); await p.click('#spSave'); await p.waitForSelector('#track', { timeout: 20000 }); await shot(p, 'fc4_job_open_phone.png');
    await p.reload(); await p.waitForSelector('#track', { timeout: 20000 }); ok('3 saved → the job, still signed in after a reload', !(await p.$('#signinBox'))); await p.context().close();
    const n = W.RESEND.length, q = await page(); await sign(q, 'Birch-Lane-55'); await q.waitForSelector('#track', { timeout: 20000 }); ok('3 next time: own password, no code, no extra step', W.RESEND.length === n); await q.context().close();
    const z = await page(); await sign(z, 'Birch-Lane-66'); await z.waitForSelector('#siReset', { timeout: 20000 }); ok('3 a mistyped own password: "don\'t match" + the reset button, as before', /don't match/.test(await z.textContent('#siErr')) && !(await z.$('#firstCodeBox'))); await z.context().close(); }
  fresh();
  { const p = await page(); await p.route('**/portal-access', async r => { const a = await W.handlerCall('portal-access', JSON.parse(r.request().postData() || '{}')); delete a.data.step; await r.fulfill({ status: a.status, json: a.data }); }); await sign(p, 'Sample'); await p.waitForSelector('#siReset', { timeout: 20000 });
    ok('4 a page left open from before: says a code was sent and offers the way on', /6-digit code/.test(await p.textContent('#siErr')) && !(await p.$('#track')), await p.textContent('#siErr')); await p.context().close(); }
  fresh();
  { const p = await page(); await p.evaluate(() => window.GCI18N.set('ar')); await sign(p, 'Sample'); await p.waitForSelector('#firstCodeBox', { timeout: 20000 }); await p.waitForTimeout(500); const t = (await p.innerText('#firstCodeBox')).replace(MAIL, '').replace(/GrayCo/g, ''); ok('5 Arabic: the step is translated, right to left, no sideways scroll', !/[A-Za-z]{3,}/.test(t) && await wide(p) <= 1 && await p.evaluate(() => document.documentElement.dir) === 'rtl', t); await shot(p, 'fc5_code_step_arabic_phone.png');
    await p.evaluate(() => window.GCI18N.set('es')); await p.waitForTimeout(500); await shot(p, 'fc6_code_step_spanish_phone.png'); await p.context().close(); }
  for (const [k, w] of [['phone', 390], ['desk', 1100]]) { const ctx = await br.newContext({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2 }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); let asked = 0;
    await p.route('**/*', r => { const u = r.request().url(); if (/functions\/portalwatch/.test(u)) return r.fulfill({ json: { ok: true, active: true, until: '2027-01-15', groups: [] } }); if (/functions\/portal-access/.test(u)) { asked++; return r.fulfill({ json: { ok: true, rows: [{ at: '2026-12-10T15:00:00Z', changedAt: '2026-12-10T15:00:00Z', logins: ['lee@example.com', '9015550170'], customer: 'Lee <Sample>', jobs: ['Kitchen'], how: 'starter' }, { at: '2026-12-11T15:00:00Z', changedAt: '2026-12-11T15:00:00Z', logins: ['b@example.com'], customer: 'Other', jobs: [], how: 'code' }] } }); } return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name=viewport content="width=device-width"><body style="font-family:Arial;margin:14px"><div id=b></div>' }); });
    await p.goto('https://crm.test/'); await p.evaluate(() => { window._gcAdmAddSection = o => { window.__o = o; }; }); await p.addScriptTag({ path: path.join(ROOT, 'portalhealth-ui.js') }); await p.waitForFunction(() => window.__o); await p.evaluate(() => window.__o.render(document.getElementById('b'))); await p.waitForSelector('[data-pwloginsgo]'); const before = asked; await p.click('[data-pwloginsgo]'); await p.waitForSelector('[data-pwlogin]');
    const t = await p.innerText('#b'); ok('6 ' + k + ': the list is read only when asked for; the starter one with its date, the coded one only counted', before === 0 && asked === 1 && /Lee <Sample>/.test(t) && /Dec 10, 2026/.test(t) && !/Other/.test(t) && /1 other was set up after a 6-digit code/.test(t) && await wide(p) <= 1, t); await shot(p, 'fc7_admin_list_' + k + '.png'); await ctx.close(); }
  ok('no page errors, no pop-ups', !errs.length, errs);
} catch (e) { ok('threw ' + (e && e.stack || e), false, errs); }
await br.close(); const f = R.filter(x => !x).length; console.log('FIRSTCODE page ' + (R.length - f) + '/' + R.length); process.exit(f ? 1 : 0);
