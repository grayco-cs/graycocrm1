/* "My email" in the real CRM page, computer and phone: node tools/tests/test_MYEMAIL_ui.mjs [picture folder]
   The real index.html, the real server file my-email.js on made-up mail; its own small sign-in with invented people. Nothing leaves the machine. */
import http from 'http'; import fs from 'fs'; import path from 'path';
import { W, seed, mail, kv, require, ROOT, FN, DOM, fakeFetch, tests, google } from './myemail_world.mjs';
const ME = require(path.join(FN, 'my-email.js')), GM = require(path.join(FN, '_lib/gmail.js')), SA = require(path.join(FN, '_lib/apprsend.js')), GO = require(path.join(FN, 'gcal-oauth.js')), { chromium } = require('playwright');
const T = tests('MYEMAIL_ui'), ok = T.ok, SHOT = process.argv[2] || '', sleep = ms => new Promise(r => setTimeout(r, ms)); if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
seed(); kv('gc_automation_pause', { on: false });
const pics = 'http' + 's://track.test/p.gif';
mail('pat.pm', { id: 'p1', thread: 'tA', from: 'Jo Reed <jo@reed.test>', cc: 'ben@reed.test', subject: 'Cabinet color for the kitchen', text: 'Can we still change the island to white?', html: '<p>Can we still change the <b>island</b> to white? The contract is attached too.</p><script>top.__bad=1;window.__bad=1</script><img src="' + pics + '"><p>Thanks, Jo</p>', at: ago(6), files: [{ name: 'Kitchen floor plan.pdf', type: 'application/pdf', bytes: Buffer.from('%PDF-1.4 plan') }, { name: 'Signed contract.pdf', type: 'application/pdf', bytes: Buffer.from('%PDF-1.4 contract') }, { name: 'Invoice 77.pdf', type: 'application/pdf', bytes: Buffer.from('%PDF-1.4 inv') }] });
mail('pat.pm', { id: 'p2', thread: 'tB', from: 'Al Dunn <al@dunn.test>', subject: 'Roof start date', text: 'Monday works for us.', at: ago(2) });
mail('pat.pm', { id: 'p3', thread: 'tB', from: 'pat.pm' + DOM, to: 'al@dunn.test', subject: 'Re: Roof start date', text: 'See you Monday.', at: ago(1.9), out: true });
mail('pat.pm', { id: 'p6', thread: 'tE', from: 'Kim New <kim@new.test>', subject: 'Do you build decks?', text: 'We would like a deck next spring.', at: ago(0.1), labels: ['INBOX', 'UNREAD'] });
mail('pat.pm', { id: 'p7', thread: 'tF', from: 'Ann Apple <ann.apm' + DOM + '>', subject: 'Permit pickup', text: 'I can get it Thursday.', at: ago(3) });
mail('pat.pm', { id: 'p5', thread: 'tD', from: 'Tool Club <club@tools.test>', subject: 'Your week in tools', at: ago(4), headers: { 'List-Unsubscribe': '<x>' } });
mail('sam.super', { id: 's1', thread: 'sA', from: 'Al Dunn <al@dunn.test>', subject: 'Gate code', text: 'It is by the door.', at: ago(0.2) });
await require(path.join(FN, 'mail-all.js')).syncOne('pat.pm' + DOM);
const TY = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml' };
const srv = http.createServer((q, s) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TY[p.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const URL0 = 'http://127.0.0.1:' + srv.address().port;
const b = await chromium.launch(), CALLS = [], OUT = [];
async function open(who, phone){
  const c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1360, height: 900 } }), em = who + DOM, st = { ok: 0 };
  await c.route('**/*', async r => {
    const q = r.request(), u = new URL(q.url()), H = q.headers();
    if (u.origin === URL0 && !u.pathname.startsWith('/.netlify/')) return r.continue();
    if (u.origin === URL0) {
      if (u.pathname === '/.netlify/functions/gcal-oauth') { const a = await GO.handler({ httpMethod: q.method(), headers: H, queryStringParameters: Object.fromEntries(u.searchParams), body: q.postData() || '' }); return r.fulfill({ status: a.statusCode, headers: a.headers, body: a.body }); }
      if (u.pathname !== '/.netlify/functions/my-email') return r.fulfill({ status: 503, contentType: 'application/json', body: '{"ok":false,"error":"not in the test"}' });
      CALLS.push(who + ' ' + q.method() + ' ' + u.searchParams.get('op')); const a = await ME.handler({ httpMethod: q.method(), headers: H, queryStringParameters: Object.fromEntries(u.searchParams), body: q.postData() || '' }); return r.fulfill({ status: a.statusCode, headers: a.headers, body: a.body });
    }
    if (/\.supabase\.co$/.test(u.host)) { const a = await fakeFetch('https://sb.test' + u.pathname + u.search, { method: q.method(), headers: { Authorization: H.authorization, Prefer: H.prefer }, body: q.postData() }); return r.fulfill({ status: a.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: await a.text() }); }
    if (u.host === 'accounts.google.com') { st.goog = u; return r.fulfill({ status: 200, contentType: 'text/html', body: 'Google (made up)' }); }
    OUT.push(u.host); return r.abort();
  });
  await c.addInitScript(([e, tok]) => { try { if (localStorage.getItem('gc_auth_v1')) return; localStorage.setItem('gc_auth_v1', JSON.stringify({ access_token: tok, refresh_token: 'r1', expires_at: Math.floor(Date.now() / 1000) + 86400, email: e, uid: 'x', role: 'staff', roleKnown: true, long: false })); localStorage.setItem('grayco_sb_url', 'https://ieeonhpfahmwwecizdut.supabase.co'); localStorage.setItem('grayco_sb_key', tok); } catch (x) {} }, [em, 'tok-' + who]);
  const p = await c.newPage(); p.__errs = []; p.__dialogs = 0; p.__nav = []; p.on('framenavigated', f => { if (f === p.mainFrame()) p.__nav.push(new Date().toISOString().slice(14, 19) + ' ' + f.url().slice(0, 80)); }); p.on('pageerror', e => p.__errs.push(String(e.message))); p.on('dialog', d => { p.__dialogs++; d.dismiss(); });
  await p.goto(URL0 + '/', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window._gcMyEmail && window._setView && (window._crm || {}).projects && window._crm.projects.length, null, { timeout: 60000 }).then(() => { st.ok = 1; }, () => {}); await sleep(3000); return { p, c, ready: st.ok, st };
}
/* on a busy computer the start page can still take the screen back: open it again until it stays */
const view = async p => { for (let i = 0; i < 12; i++) { await p.evaluate(() => { if (!document.querySelector('#gmail-mount .gcme') && window._setView) window._setView('gmail'); }).catch(() => {}); await sleep(1000); if (await p.evaluate(() => !!document.querySelector('#gmail-mount .gcme h2')).catch(() => false)) return; } };   /* .catch: a page that opened too slowly loads itself once more */
const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, 'C' + n + '.png') }); };
const txt = (p, q) => p.evaluate(x => { const e = document.querySelector(x); return e ? e.innerText : ''; }, q).catch(() => '');
const until = (p, f, a) => p.waitForFunction(f, a, { timeout: 15000 }).then(() => true, () => false);
try {
  /* computer, a PM */
  let { p, c, ready } = await open('pat.pm'); ok('the CRM opens for the PM', ready);
  ok('nothing was asked before the page is opened', !CALLS.length, CALLS);
  await view(p); ok('My email stands on the Gmail tab with the mail', await until(p, () => /Waiting for your answer \(1\)/.test((document.querySelector('#gmail-mount .gcme') || {}).innerText || '')), await txt(p, '#gmail-mount'));
  const t0 = await txt(p, '#gmail-mount .gcme'); ok('by job, the rest, and the link to a job', /By job/.test(t0) && /Oak Kitchen/.test(t0) && /Do you build decks/.test(t0) && /Link to job/.test(t0), t0); ok('an address in the list is not turned into a link of its own', await p.evaluate(() => !document.querySelector('#gmail-mount .gcme [data-gc-link]'))); ok('newsletters are apart', !/Your week in tools/.test(t0) && /Newsletters and notices/.test(t0));
  ok('a PM has no Gmail tab in his menu (new since 12/20): his own mail only, the Email Center is not shown', await p.evaluate(() => !/GrayCo Email Center/.test(document.querySelector('#gmail-mount').innerText))); await shot(p, '1-computer-list');
  await p.click('.gcme [data-id="p6"][data-me="pick"]'); await p.fill('.gcme-pn input', 'elm'); await p.click('.gcme-pn [data-pid="P2"]'); ok('Link to job: two taps and it shows', await until(p, () => !document.querySelector('.gcme-ov') && (window._gcMyEmail._state().d.rows.find(r => r.id === 'p6') || {}).pid === 'P2'));
  await p.click('.gcme [data-id="p1"][data-me="open"]'); await until(p, () => document.querySelector('.gcme-pn iframe')); await sleep(600);
  ok('a mail opens with its files', /Kitchen floor plan\.pdf/.test(await txt(p, '.gcme-pn')) && /No answer needed/.test(await txt(p, '.gcme-pn')));
  ok('a script in a mail does not run and no tracking picture is fetched', !(await p.evaluate(() => window.__bad)) && OUT.indexOf('track.test') < 0); await shot(p, '2-computer-mail');
  for (const n of [0, 1, 2]) { await p.click('.gcme-pn [data-me="save"][data-n="' + n + '"]'); await until(p, n => /Saved to|Accounting|Already/.test((document.querySelector('[data-file="' + n + '"] .gcme-say') || {}).innerText || ''), n); }
  const say = await txt(p, '.gcme-pn'); ok('files saved; the invoice went to Accounting', (say.match(/Saved to Oak Kitchen/g) || []).length === 2 && /Invoice sent to Accounting/.test(say), say.slice(0, 700));
  const docs = () => p.evaluate(() => (window._crm.projectDocs || []).filter(d => /^mf_/.test(d.id)));
  let d; for (let i = 0; i < 20; i++) { d = await docs(); if (d.length === 2) break; await sleep(300); }
  ok('they are in the job’s Files & Docs: staff only, not on the portal', d.length === 2 && d.every(x => x.pid === 'P1' && x.staffOnly && x.hideSubs && x.portalShare === false && x.from === 'jo@reed.test' && x.mailbox && x.sentAt), d);
  const con = d.find(x => x.kind === 'contract') || {}, plan = d.find(x => x.kind === 'plan') || {}; ok('a contract from a mail waits (no contract amount by itself), a plan does not', con.mailWait === true && !con.signed && con.priced === true && plan.mailWait === false, d);
  const L = kv('gc_mail_files'); L.forEach(r => { if (r.kind === 'contract') { r.signOk = true; r.signOkAt = '2026-12-20T10:00:00Z'; } else r.gone = true; }); kv('gc_mail_files', L); for (let i = 0; i < 12; i++) { await p.evaluate(() => window._gcMailFiles.pull(true)); await sleep(1200); d = await docs(); if (d.some(x => x.signed) && d.some(x => x.archived)) break; }
  ok('a person said it is signed: the paper on the job follows', d.some(x => x.kind === 'contract' && x.mailWait === false && x.signed === true && x.signedAt === '2026-12-20T10:00:00Z' && /Signed contract/.test(x.name)), d); ok('moved to another job: archived here, not deleted', d.some(x => x.kind === 'plan' && x.archived === true && x.archivedWhy === 'Moved to another job'), d);
  await p.click('.gcme-pn [data-me="replyall"]'); ok('Reply all fills in the people', await p.inputValue('.gcme-pn [name=to]') === 'jo@reed.test' && await p.inputValue('.gcme-pn [name=cc]') === 'ben@reed.test' && await p.inputValue('.gcme-pn [name=su]') === 'Re: Cabinet color for the kitchen');
  await p.fill('.gcme-pn [name=text]', 'Yes, white is no problem. I will send the sample tomorrow.'); await p.click('.gcme-pn [data-me="x"]'); await p.click('.gcme [data-id="p1"][data-me="open"]'); await until(p, () => document.querySelector('.gcme-pn iframe')); await p.click('.gcme-pn [data-me="replyall"]'); ok('closed by mistake: the words are still there', /white is no problem/.test(await p.inputValue('.gcme-pn [name=text]'))); await shot(p, '3-computer-reply');
  ok('nothing was sent before Send', !W.SENT.length); await p.dblclick('.gcme-pn [type=submit]'); ok('Send: "Sent"', await until(p, () => /Sent\. It is in your Sent mail/.test((document.querySelector('.gcme-pn .gcme-say') || {}).innerText || '')), await txt(p, '.gcme-pn')); ok('a double press sends once, from his own mailbox', W.SENT.length === 1 && W.SENT[0].box === 'pat.pm' + DOM && W.SENT[0].threadId === 'tA', W.SENT.length);
  await p.click('.gcme-pn [data-me="x"]'); ok('and nobody waits any more', /Nobody is waiting/.test(await txt(p, '#gmail-mount .gcme')));
  const n = CALLS.length; await sleep(9000); ok('left open: no calls by itself', CALLS.length === n, CALLS.slice(n)); ok('no pop-up window of the browser, no page error of ours', !p.__dialogs && !p.__errs.some(e => /gcme|MyEmail|mailDoc|isMail/i.test(e)), p.__errs.slice(0, 4)); await c.close();
  /* computer, a super: no Gmail tab in his menu, but his own mail */
  ({ p, c } = await open('sam.super')); const btn = p.locator('nav button').filter({ hasText: /My email/ }).first(); await btn.waitFor({ state: 'visible', timeout: 20000 }).catch(() => {}); await sleep(1500); ok('a super has "My email" in his menu', await btn.count() > 0 && await btn.isVisible().catch(() => false)); await btn.click({ timeout: 5000 }).catch(() => {});
  ok('it opens his own mail, without the Email Center', await until(p, () => /Gate code/.test((document.querySelector('#gmail-mount .gcme') || {}).innerText || '') && getComputedStyle(document.querySelector('#gmail-mount .gcm-root')).display === 'none'), (await txt(p, 'body')).slice(0, 300)); await shot(p, '4-computer-super'); await c.close();
  /* the phone */
  for (const w of ['pat.pm', 'sam.super']) {
    ({ p, c } = await open(w, true)); await shot(p, '5-phone-home-' + w.split('.')[1]);
    const m = w === 'pat.pm' ? p.locator('#gc-fh-tabs button').filter({ hasText: /More/ }).first() : p.locator('#_gcFieldHubBtn');   /* a super has 💎 Menu, not ☰ More */ await m.waitFor({ state: 'visible', timeout: 25000 }).catch(() => {}); await sleep(1500); const row = p.locator(w === 'pat.pm' ? '[data-me-more]' : '#gc-pf [data-pfl="mymail"]').first(); for (let k = 0; k < 5 && !(await row.count()); k++) { if (!(await p.locator('.gc-fh-sheet,#gc-pf').count())) await m.tap({ timeout: 6000 }).catch(() => {}); await sleep(2500); }   /* the start page can still be loading: a person taps again */ ok('phone, ' + w + ': the phone menu has My email', await row.count() > 0, (await txt(p, 'body')).slice(0, 400)); await shot(p, '6-phone-more-' + w.split('.')[1]);
    await row.tap({ timeout: 5000 }).catch(() => {}); ok('phone, ' + w + ': it opens', await until(p, () => /Waiting for your answer/.test((document.querySelector('.gcme-page') || {}).innerText || '')));
    const fit = () => p.evaluate(() => { const r = document.querySelector('.gcme-pn') || document.querySelector('.gcme-page'); return { over: r.scrollWidth - r.clientWidth, small: [...r.querySelectorAll('button,a.b')].filter(e => e.offsetHeight && e.offsetHeight < 32).length, font: [...r.querySelectorAll('input,textarea')].every(e => parseFloat(getComputedStyle(e).fontSize) >= 16) }; });
    let g = await fit(); ok('phone, ' + w + ': fits, no sideways scroll, fingers fit', g.over <= 0 && !g.small && g.font, g); await shot(p, '7-phone-list-' + w.split('.')[1]);
    if (w === 'pat.pm') { await p.locator('.gcme-page details summary').filter({ hasText: 'Oak Kitchen' }).tap(); await sleep(400); await p.locator('.gcme-page [data-id="p1"][data-me="open"]').first().tap(); await until(p, () => document.querySelector('.gcme-pn iframe')); g = await fit(); ok('phone: a mail fits', g.over <= 0 && !g.small, g); await shot(p, '8-phone-mail'); await p.locator('.gcme-pn [data-me="reply"]').tap(); await sleep(400); g = await fit(); ok('phone: writing fits', g.over <= 0 && g.font, g); await shot(p, '9-phone-reply'); }
    await c.close();
  }
  /* sending not allowed yet, and not connected yet */
  W.sendScope = false; SA._t.reset(); ({ p, c } = await open('pat.pm')); await view(p); ok('may not send yet: "New in Gmail" opens Gmail as him', await until(p, () => { const a = document.querySelector('#gmail-mount .gcme a.g'); return a && /New in Gmail/.test(a.innerText) && /mail\.google\.com.*authuser=pat\.pm/.test(a.href); })); await c.close();
  google(false); GM._t.reset(); SA._t.reset(); ({ p, c } = await open('pat.pm')); await view(p); ok('not connected: the plain line, no steps', await until(p, () => /Your office hasn’t connected GrayCo e-mail yet\./.test((document.querySelector('#gmail-mount .gcme') || {}).innerText || '') && !document.querySelector('#gmail-mount .gcme ol')), await txt(p, '#gmail-mount .gcme')); await shot(p, '10-not-connected'); await c.close();
  /* his own Connect Google (patch MKTCONNECT), computer and phone: one press, Google, back on his mail */
  Object.assign(process.env, { GOOGLE_CLIENT_ID: '1-a.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'made-up-secret' });
  for (const ph of [false, true]) {
    const n = ph ? 'phone' : 'computer', who = ph ? 'sam.super' : 'pat.pm', R = '.gcme' + (ph ? '-page .gcme' : ''); let st; ({ p, c, st } = await open(who, ph));
    if (ph) { for (let i = 0, calm = 0; i < 30 && calm < 4; i++) { calm = await p.evaluate(() => { if (document.querySelector('.gcme-page [data-me="connect"]')) return true; if (window._gcMyEmail && !document.querySelector('.gcme-page')) window._gcMyEmail.open(); return false; }).catch(() => false) ? calm + 1 : 0; await sleep(700); } } else await view(p);   /* the same slow-computer reload */
    ok(n + ': not connected: one Connect Google button', await until(p, q => { const e = document.querySelector(q + ' [data-me="connect"]'); return e && /Connect Google/.test(e.innerText); }, R), await txt(p, R)); await shot(p, '11-connect-' + n);
    await p.locator(R + ' [data-me="connect"]').first().click(); for (let i = 0; i < 40 && !st.goog; i++) await sleep(150);
    ok(n + ': it goes to Google and asks for his mail only', st.goog && /gmail\.readonly/.test(st.goog.searchParams.get('scope')) && !/drive|youtube/.test(st.goog.searchParams.get('scope')) && st.goog.searchParams.get('login_hint') === who + DOM, st.goog && st.goog.search.slice(0, 300));
    W.OAUTH = { who: who + DOM }; const bk = (await GO.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { code: 'c', state: st.goog.searchParams.get('state') } })).headers.Location; await p.goto(URL0 + '/' + bk.slice(bk.indexOf('#')), { waitUntil: 'domcontentloaded' });
    ok(n + ': back in the CRM on his own mail, by itself', await until(p, q => /Everything else/.test((document.querySelector('.gcme-page') || {}).innerText || ''), R), [p.__nav, new Date().toISOString().slice(14, 19), await txt(p, '.gcme-page')]); ok(n + ': the address bar is clean', !/gc-connect/.test(p.url()), p.url()); await shot(p, '12-connected-' + n);
    await p.locator('.gcme-page [data-me="open"]:visible').first().click(); await until(p, () => document.querySelector('.gcme-pn .gcme-bd')); await sleep(300); ok(n + ': a mail opens, with Reply', /Reply/.test(await txt(p, '.gcme-pn'))); await shot(p, '13-mail-' + n);
    W.SENT.length = 0; await p.locator('.gcme-pn [data-me="reply"]').click(); await p.fill('.gcme-pn [name=text]', 'Thank you.'); await p.click('.gcme-pn [type=submit]'); ok(n + ': Send goes from his own mailbox', await until(p, () => /Sent\./.test((document.querySelector('.gcme-pn .gcme-say') || {}).innerText || '')) && W.SENT.length === 1 && W.SENT[0].box === who + DOM, W.SENT.length);
    ok(n + ': no pop-up window, no page error of ours', !p.__dialogs && !p.__errs.some(e => /gcme|MyEmail|gcGoogle|mkl/i.test(e)), p.__errs.slice(0, 4)); await c.close();
  }
} catch (e) { ok('the test ran to its end: ' + String(e && e.message).slice(0, 300), false); }
await b.close(); srv.close(); T.end();
