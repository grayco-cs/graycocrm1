/* test_MAILOPEN.mjs [shot-dir] — patch MAILOPEN on a phone (owner 12/28, two pictures from his iPhone: "This should open into it directly not a sign in page").
   Exactly what he did: the sub asks, the e-mail comes, he taps its button on a phone that is not signed in anywhere → the question → he types → one tap → it is
   on the question, and each sub is told once. Then a message, a bid, a slow line, and "Open the CRM" landing on that very question in the CRM. Made-up data only. */
import * as W from './lib/mailopen_world.mjs'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), { E, MAIL } = W, SHOT = process.argv[2] || ''; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
let bad = 0; const ok = (n, c, i) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + n + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 400))); };
const Q = 'Is the corridor wall one-hour rated all the way to deck, or does it stop at the ceiling?\nThe plan and the wall schedule do not say the same.', ANS = 'Yes, one hour, all the way to deck. Follow the wall schedule on A-501.';
W.reset();
const b = await chromium.launch({ headless: true, args: ['--proxy-server=http://127.0.0.1:9'] });
async function phone(){
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US', timezoneId: 'America/Chicago' }), P = { c, errs: [], hold: 0, dead: false, posts: 0, seen: [] };
  await c.route('**/*', async r => {
    const q = r.request(), u = new URL(q.url()); P.seen.push(u.host + u.pathname);
    if (u.pathname.endsWith('/grayco-logo-wide.jpg')) return r.fulfill({ path: path.join(W.ROOT, 'grayco-logo-wide.jpg') });
    if (u.host === 'bids.grayco-cs.com' && u.pathname.startsWith('/.netlify/functions/')) {
      const h = await q.allHeaders(); if (q.method() === 'POST') { P.posts++; if (P.dead) return r.abort(); if (P.hold) await new Promise(z => setTimeout(z, P.hold)); }
      const x = await W.open(q.url(), { method: q.method(), body: q.postData(), headers: h }); return r.fulfill({ status: x.code, headers: x.h, body: x.page });
    }
    if (u.host === 'bids.grayco-cs.com') { const f = path.join(W.ROOT, 'subportal/index.html'); return r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>front</title><h1>GrayCo bid site: sign in</h1>' }); }
    return r.abort();
  });
  P.p = await c.newPage(); P.p.on('pageerror', e => P.errs.push(String(e))); P.p.on('console', m => { if (m.type() === 'error') P.errs.push(m.text()); }); P.p.on('dialog', d => { P.errs.push('dialog'); d.dismiss(); });
  P.text = () => P.p.evaluate(() => document.body.innerText); P.shot = async (n, full) => { if (SHOT) await P.p.screenshot({ path: SHOT + '/' + n + '.png', fullPage: !!full }); }; return P;
}
const tap = (P, name) => P.p.getByRole('button', { name, exact: true }).tap();

/* 1. what he did */
await W.ask(E.A, 'J1', 'q1', Q); const mail = W.mailTo(E.pat, /Bid question/)[0], href = W.button(mail); ok('the e-mail has its button "Answer the question"', !!W.button(mail, 'Answer the question'));
const P = await phone(); await P.p.goto(href); let t = await P.text();
ok('the button opens the question, not a sign-in page', t.includes('Is the corridor wall one-hour rated') && !/sign in/i.test(t), t.slice(0, 200)); if (/sign in/i.test(t)) { console.log('MAILOPEN browser: stopped, ' + bad + ' failed'); await b.close(); process.exit(1); }
ok('job, who asked, scope and dates are there', ['Foxtrot Demo Clinic interiors', 'Alpha Drywall LLC', 'Al Alpha', 'Hang, tape and finish to Level 4.', 'Sub bids due'].every(x => t.includes(x)), t);
ok('nothing sideways, buttons a thumb can hit, no zoom on typing', await P.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('button:not([hidden])')].filter(x => x.offsetParent).every(x => x.offsetHeight >= 44) && parseFloat(getComputedStyle(document.querySelector('textarea')).fontSize) >= 16));
ok('both buttons on the first screen', await P.p.evaluate(() => [...document.querySelectorAll('#f button')].every(x => x.getBoundingClientRect().bottom <= innerHeight)), await P.p.evaluate(() => [...document.querySelectorAll('#f button')].map(x => x.getBoundingClientRect().bottom)));
await P.shot('1-question-before', true); await P.shot('1-question-before-screen');
await tap(P, 'Answer them'); ok('an empty box sends nothing and says so', P.posts === 0 && (await P.text()).includes('Write it first'));
await P.p.locator('textarea').fill(ANS); P.dead = true; await tap(P, 'Answer everyone bidding'); await P.p.waitForSelector('.err'); await P.p.waitForTimeout(200); ok('no signal: the words stay, the button works again', (await P.p.locator('textarea').inputValue()) === ANS && (await P.text()).includes('No signal') && !(await P.p.getByRole('button', { name: 'Answer them', exact: true }).isDisabled()));
P.dead = false; P.hold = 500; MAIL.length = 0; await P.p.evaluate(() => { const x = [...document.querySelectorAll('button')].find(y => y.textContent === 'Answer everyone bidding'); x.click(); x.click(); x.click(); });
await P.p.waitForSelector('.done'); t = await P.text(); ok('"Sent to everyone bidding (2)", the answer stays readable', t.includes('Sent to everyone bidding (2)') && t.includes(ANS) && t.includes('Pat Manager') && t.includes('Bid question Q1'), t.slice(0, 500)); ok('three quick taps = one send', P.posts === 2, P.posts); await P.shot('2-question-after', true); ok('sent words are not kept on the phone', await P.p.evaluate(() => !Object.keys(localStorage).some(k => k.startsWith('gco_'))));
const q1 = W.sp('questions', 'q1'); ok('it is on the question, for everyone, sent', q1.answer === ANS && q1.visibility === 'public' && q1.num === 1 && q1.noticeStatus === 'sent', q1); ok('one e-mail to each sub, once', JSON.stringify(MAIL.map(m => [].concat(m.to).join()).sort()) === JSON.stringify([E.A, E.C]), MAIL.map(m => m.to));
await P.p.reload(); t = await P.text(); ok('opened again: the answer, and Change the answer', t.includes(ANS) && t.includes('Change the answer') && !(await P.p.locator('textarea').isVisible())); await tap(P, 'Change the answer'); ok('Change the answer opens the box with the words in it', (await P.p.locator('textarea').inputValue()) === ANS);
/* 2. a colleague was faster */
await W.ask(E.A, 'J1', 'q2', 'Who carries the dumpster?'); const m2 = W.mailTo(E.pat, /Bid question/).pop(), P2 = await phone(); await P2.p.goto(W.button(m2)); await P2.p.locator('textarea').fill('We do.'); await W.press(W.button(W.mailTo(E.eve, /Bid question/).pop()), { act: 'answer', text: 'GrayCo carries it.' });
await tap(P2, 'Answer them'); await P2.p.waitForSelector('.ans'); t = await P2.text(); ok('a colleague was faster: their answer shows, my words are kept, nothing is written over', t.includes('GrayCo carries it.') && t.includes('Eve Estimator') && (await P2.p.locator('textarea').inputValue()) === 'We do.' && W.sp('questions', 'q2').answer === 'GrayCo carries it.', t.slice(0, 400));
/* 3. a message */
await W.save(E.A, 'messages', { id: 'm1', jobId: 'J1', body: 'Can we walk the site on January 6? Two of us, about an hour.' }); const P3 = await phone(); await P3.p.goto(W.button(W.mailTo(E.pat, /Message from/)[0])); t = await P3.text(); ok('a message opens on the message', t.includes('Can we walk the site') && t.includes('Send the reply')); await P3.shot('3-message', true);
await P3.p.locator('textarea').fill('Yes. 9 AM, park on the north side.'); await tap(P3, 'Send the reply'); await P3.p.waitForSelector('.done'); t = await P3.text(); ok('the reply is sent and stays', t.includes('Sent to Alpha Drywall LLC') && t.includes('9 AM, park')); await P3.shot('4-message-after', true);
/* 4. a bid */
await W.save(E.A, 'bids', { id: 'b1', jobId: 'J1', amount: 48250, scope: 'Hang, tape and finish to Level 4.\nCorridor walls to deck.', exclusions: 'Insulation, painting, dumpster', docs: [], alternates: [{ name: 'Level 5 in the lobby', sign: 'add', amount: 3100, note: '' }] });
W.sp('bids', 'b1').docs = [{ name: 'Alpha bid.pdf', fileRef: 'u_a/2026-12/ab12-bid.pdf', size: 900, type: 'application/pdf' }];
const P4 = await phone(); await P4.p.goto(W.button(W.mailTo(E.pat, /New bid/)[0])); t = await P4.text(); ok('a bid opens on the bid, with one button to that job in the CRM', t.includes('$48,250') && t.includes('Level 5 in the lobby') && t.includes('Alpha bid.pdf') && (await P4.p.getByRole('link', { name: 'Open it in the CRM' }).getAttribute('href')) === 'https://crm.grayco-cs.com/?bidjob=J1&bidtab=bids', t.slice(0, 500)); await P4.shot('5-new-bid', true); await P4.shot('5-new-bid-screen');
/* 4b. the words he already typed: he opens a file, comes back, or the page loads again; nothing is lost, and they are gone once they are sent */
await W.ask(E.A, 'J1', 'q5', 'Which side gets the door?'); const h5 = W.button(W.mailTo(E.pat, /Bid question/).pop()), P6 = await phone(); await P6.p.goto(h5); await P6.p.locator('textarea').fill('The north side. I am still typ'); await P6.p.goto('https://bids.grayco-cs.com/'); await P6.p.goBack(); ok('back from a file: the words are there', (await P6.p.locator('textarea').inputValue()) === 'The north side. I am still typ');
await P6.p.reload(); ok('loaded again: the words are there', (await P6.p.locator('textarea').inputValue()) === 'The north side. I am still typ' && await P6.p.locator('textarea').isVisible()); P6.dead = true; await tap(P6, 'Answer them'); await P6.p.waitForSelector('.err'); P6.dead = false; await P6.p.reload(); ok('no signal, then loaded again: the words are there', (await P6.p.locator('textarea').inputValue()) === 'The north side. I am still typ'); await P6.shot('5b-words-kept');
await P6.p.goto(W.button(W.mailTo(E.pat, /Message from/)[0])); ok('another item starts empty', (await P6.p.locator('textarea').inputValue()) === ''); await P6.p.goto(h5); await tap(P6, 'Answer them'); await P6.p.waitForSelector('.done'); await P6.p.reload(); await tap(P6, 'Change the answer'); await P6.p.locator('textarea').fill('The south side.'); await P6.p.reload(); ok('a change not sent yet: the box is open with it, the answer above', await P6.p.locator('textarea').isVisible() && (await P6.p.locator('textarea').inputValue()) === 'The south side.' && (await P6.text()).includes('I am still typ'));
/* 4c. a message: a colleague replied while the page was open */
await W.save(E.A, 'messages', { id: 'm7', jobId: 'J1', body: 'Can we start at 9?' }); const mm = W.mailTo(E.pat, /Message from/).pop(), me = W.mailTo(E.eve, /Message from/).pop(), P7 = await phone(); await P7.p.goto(W.button(mm)); await P7.p.locator('textarea').fill('No, not that day.'); if (me) await W.press(W.button(me), { act: 'reply', text: 'Yes, 9 AM.' }); else await W.hub(E.eve, { op: 'subreply', kind: 'message', id: 'm7', pid: 'P1', text: 'Yes, 9 AM.' });
await tap(P7, 'Send the reply'); await P7.p.waitForSelector('.err'); t = await P7.text(); ok('a colleague replied first: it shows, my words are kept, nothing went out twice', t.includes('Yes, 9 AM.') && /Eve Estimator answered/.test(t) && (await P7.p.locator('textarea').inputValue()) === 'No, not that day.' && W.T.sp_rows.filter(x => x.collection === 'messages' && x.data.senderRole === 'admin' && /not that day/.test(x.data.body)).length === 0, t.slice(0, 400)); await P7.shot('4b-colleague-first', true);
await tap(P7, 'Send the reply'); await P7.p.waitForSelector('.done'); ok('tapping again sends it on purpose', W.T.sp_rows.filter(x => x.collection === 'messages' && x.data.senderRole === 'admin' && /not that day/.test(x.data.body)).length === 1);
/* 4d. a bid that was taken back */
W.sp('bids', 'b1').withdrawn = true; await P4.p.reload(); ok('taken back: the page says it', /taken back/i.test(await P4.text())); await P4.shot('5c-taken-back');
/* 5. an old link */
const P5 = await phone(); await P5.p.goto(href.slice(0, -4) + 'AAAA'); t = await P5.text(); ok('a wrong link: Please sign in, nothing else', /Please sign in/.test(t) && !/Foxtrot|Alpha/.test(t)); await P5.shot('6-please-sign-in');
ok('no outside scripts, nothing but our own addresses', [P, P2, P3, P4, P5, P6, P7].every(x => x.seen.every(y => /^(bids|crm)\.grayco-cs\.com\//.test(y))), P.seen); ok('no page errors, no pop-ups', [P2, P3, P4, P6, P7].every(x => !x.errs.filter(e => !/favicon|409|ERR_FAILED|Failed to load/.test(e)).length) && !P.errs.some(e => !/favicon|ERR_FAILED|Failed to load/.test(e)), [P.errs, P2.errs, P3.errs, P4.errs]);
await b.close(); console.log('MAILOPEN browser: ' + (bad ? bad + ' failed' : 'all passed')); process.exit(bad ? 1 : 0);
