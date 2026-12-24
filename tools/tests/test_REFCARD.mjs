/* test_REFCARD.mjs [repo] [shot-dir] — REFTEXT / REALTORREF: the one "🎁 Refer a friend" card in the portal, pressed for real (phone and computer).
   Made-up people; texts are recorded, never sent. */
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), SHOTS = process.argv[3] || '/tmp/refcard'; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550000' });
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href), S = W.S, req = createRequire(import.meta.url), L = f => req(path.join(W.FNDIR, f));
const SMS = [], f0 = globalThis.fetch; globalThis.fetch = async (u, o) => /api\.twilio\.com/.test(String((u && u.url) || u)) ? (SMS.push(Object.fromEntries(new URLSearchParams(o.body))), new Response('{"sid":"SM1"}', { status: 201 })) : f0(u, o);
W.setAt('2027-01-12T18:00:00Z'); W.seedSample({ crmDocs: false }); W.put('gc_automation_pause', { on: false }); W.resetCaches(); W.newOnly(true);
const l = W.get('projects'); l.forEach(p => { if (p.id === S.pid) p.jobType = 'Residential'; }); W.put('projects', l);
const fresh = () => { W.resetCaches(); L('_lib/pause.js').reset(); };
const srv = await W.startServer(), b = await W.launch();
async function open(kind, sess, lang){ fresh(); const ctx = await W.context(b, kind, { clock: true }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await ctx.addInitScript(([s, g]) => { try { if (s) localStorage.setItem('gc_portal_s', s); if (g) { localStorage.setItem('gc_portal_lang', g); localStorage.setItem('gc_lang', g); } } catch (e) {} window.__sms = []; document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="sms:"]'); if (a) { window.__sms.push(a.getAttribute('href')); e.preventDefault(); } }, true); }, [sess || '', lang || '']);
  await pg.goto(srv.ORIGIN + '/' + (sess ? '' : '#t=' + S.link)); await pg.waitForSelector('#gcrefer', { timeout: 40000 }); await pg.waitForSelector('#gcrefer #gcRefCard', { timeout: 15000 }); return { ctx, pg, errs, card: pg.locator('#gcrefer') }; }
const WORDS = 'your friend Sample Customer referred you to GrayCo Construction. We would love to hear about your project. Reply here or call 901-585-0944. Reply STOP to opt out.';
const wide = pg => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

let x = await open('phone'), t = await x.card.innerText();
ok(/Know someone who needs work done\? Put their name and number in here and we will text them for you\./.test(t) && /You earn \$100 to \$1,000 in GrayCo credit when they hire us\./.test(t), 'phone: the owner\'s words at the top', t);
ok(await x.pg.locator('text=Refer a friend').count() === 1 && await x.pg.locator('#gcRefCard').count() === 1, 'one card, not two');
const y = async s => (await x.pg.locator(s).boundingBox()).y; ok(await y('#gcrefer-phone') < await y('#gcrefer-ok') && await y('#gcrefer-ok') < await y('#gcrefer-send') && await y('#gcrefer-send') < await y('#gcrefer-text') && await y('#gcrefer-text') < await y('#gcrefer-own'), 'name, mobile, the OK line, the gold button, the exact text, the second button');
ok(await x.pg.innerText('#gcRefJoin') === 'Get my own referral link' && await x.pg.locator('#gcrefer .btn.gold').count() === 1 && !/\$0/.test(t), 'one gold button; "Get my own referral link" is plain; no $0', t);
await x.pg.fill('#gcrefer-name', 'Sam Friendly'); await x.pg.fill('#gcrefer-phone', '901-555-0161'); ok(await x.pg.innerText('#gcrefer-text') === 'Hi Sam, ' + WORDS, 'the exact text, with the name as it is typed', await x.pg.innerText('#gcrefer-text'));
await x.card.screenshot({ path: path.join(SHOTS, 'friend_phone.png') });
await x.pg.click('#gcrefer-own'); await x.pg.waitForFunction(() => window.__sms.length, null, { timeout: 10000 }); let s = decodeURIComponent((await x.pg.evaluate(() => window.__sms))[0]); ok(/^sms:\+19015550161\?&body=Hi Sam, .*\?ref=R-[A-Z0-9]{6}/.test(s) && !SMS.length, '"from my phone": their own messages, with their link; GrayCo sends nothing', s);
await x.pg.click('#gcrefer-send'); await x.pg.waitForFunction(() => /Thank you/.test(document.getElementById('gcrefer-msg').textContent), null, { timeout: 20000 });
ok(await x.pg.innerText('#gcrefer-msg') === 'Thank you! We will text Sam once.' && SMS.length === 1 && SMS[0].Body === 'Hi Sam, ' + WORDS && !(await x.pg.inputValue('#gcrefer-name')), 'sent: one text, thank you, the form is empty', [await x.pg.innerText('#gcrefer-msg'), SMS]);
await x.pg.waitForFunction(() => /Sam F\./.test(document.getElementById('gcRefCard').innerText), null, { timeout: 10000 }); ok(await wide(x.pg) && !x.errs.length, 'it is under "Your referrals"; no sideways scroll, no page errors', x.errs); ok(await x.pg.locator('#gcRefJoin, #gcRefBal').count() === 0, 'a member now, and with no credit yet no $0 line'); await x.ctx.close();

W.setAt('2027-01-13T00:30:00Z'); x = await open('desktop'); await x.pg.fill('#gcrefer-name', 'Nora Night'); await x.pg.fill('#gcrefer-phone', '901-555-0171'); await x.card.screenshot({ path: path.join(SHOTS, 'friend_desktop.png') });
await x.pg.click('#gcrefer-send'); await x.pg.waitForFunction(() => /Thank you/.test(document.getElementById('gcrefer-msg').textContent), null, { timeout: 20000 }); ok(await x.pg.innerText('#gcrefer-msg') === 'Thank you! We will text Nora once, tomorrow morning.', 'computer, 6:30 PM: tomorrow morning', await x.pg.innerText('#gcrefer-msg')); ok(await wide(x.pg) && !x.errs.length, 'computer: no page errors', x.errs); await x.ctx.close();

W.setAt('2026-12-29T18:00:00Z'); W.put('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', since: '2026-12-01T12:00:00Z', by: 'x' }); x = await open('phone'); t = await x.card.innerText();
ok(/Put their name and number in here and we will reach out to them\./.test(t) && !/we will text|will text them|Please only add/i.test(t) && await x.pg.locator('#gcrefer-own').isVisible() && !(await x.pg.locator('#gcrefer-text').count()), 'before January 4: no text is promised, the own-phone button is there', t); await x.ctx.close();

/* a realtor on somebody else's job */
W.setAt('2027-01-12T18:00:00Z'); W.put('gc_automation_pause', { on: false }); const R = L('_lib/referral.js'), KV = L('bid-inbox.js')._lib, RITA = 'rita.realtor@example.com';
W.put('gc_portal_signups', [{ id: 'SU_R', pid: S.pid, kind: 'other', who: 'realtor', status: 'granted', name: 'Rita Realtor', email: RITA, phone: '901-555-0177', grant: { pid: S.pid, pids: [S.pid], keys: ['e:' + RITA], at: new Date().toISOString() } }]);
const sess = W.tok(); W.TABLES.gc_portal_session = [{ id: crypto.createHash('sha256').update(sess).digest('hex'), kind: 'customer', links: [S.link], expires_at: new Date(Date.now() + 9e8).toISOString(), revoked: false, ident: L('_lib/greetname.js').hmac('e:' + RITA) }];
await KV.kvCas(R.K.members, v => (v || []).concat([{ id: 'MR', code: 'R-RRRRRR', name: 'Rita Realtor', email: RITA, phone: '', pid: '', createdAt: '2027-01-05T00:00:00Z' }])); await KV.kvCas(R.K.ledger, v => (v || []).concat([{ id: 'LR', memberId: 'MR', type: 'earn', amount: 400, at: '2027-01-08T00:00:00Z', referredName: 'Hal Example' }]));
for (const kind of ['phone', 'desktop']) { x = await open(kind, sess); await x.pg.waitForSelector('#gcRefCredit', { timeout: 10000 }); t = await x.card.innerText();
  ok(/400/.test(t) && /Make a gift code/.test(t) && !/Use credit on this job|gift code\? Use it/.test(t) && await x.pg.locator('#gcInfoCredit').count() === 0 && /your friend Rita Realtor/.test(await x.pg.innerText('#gcrefer-text')), kind + ': a realtor: her own credit, in this card only; the text says her name', t);
  await x.card.screenshot({ path: path.join(SHOTS, 'realtor_' + kind + '.png') }); ok(await wide(x.pg) && !x.errs.length, kind + ': no page errors', x.errs); await x.ctx.close(); }
/* last: the portal keeps the chosen language on the customer's profile, so the pages after it would be Spanish too */
W.setAt('2027-01-12T18:00:00Z'); x = await open('phone', '', 'es'); t = await x.card.innerText(); ok(/le enviaremos un mensaje de texto por usted/.test(t) && /Agregue solo a amigos que dijeron/.test(t) && /Enviar\. GrayCo les enviará un mensaje/.test(t) && /your friend Sample Customer referred you/.test(await x.pg.innerText('#gcrefer-text')), 'Spanish; the text itself stays as it goes out', t); await x.ctx.close();
await b.close(); srv.close && srv.close(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
