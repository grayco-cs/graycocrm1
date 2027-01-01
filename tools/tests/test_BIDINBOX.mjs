// test_BIDINBOX.mjs [repo] [shots] [part] — patch BIDINBOX (owner 12/28): exactly what he does. Bid portal inside the CRM → delete the "Resend invites"
// notice (gone for the other Admin, after a new invite, on Approvals; no signal says so) · 💬 Messages up top → answer a question privately and for
// everybody, a message, open the project and come back with half an answer typed · a colleague was first · the project from ❓ Bid questions,
// the Bid groups, a job's thread and For you · phone · office, estimator, PM of another job, sub, supplier. part: bids | crm (default both).
// Real functions and pages, made-up people; nothing leaves the computer.
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module'; import * as P3 from './lib/slice3/paths.mjs'; import * as B from './bidinbox_world.mjs';
const { W, ADM, ADM2, OFF, EST, OTHERPM, S1, SUP, PW, ago } = B, { rowData, rowsOf, putRow, H } = W, require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '', PART = process.argv[4] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let F = B.world(BUILD), n = 0, bad = 0; const errs = []; const ok = (t, c, i) => { c ? n++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + t + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 600))); };
const tryIt = async (t, f) => { try { await f(); } catch (e) { ok(t + ': went through', false, String(e.message).slice(0, 400)); } };
const T = 9000, card = k => '[data-bi="' + k + '"]', wide = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 }, phone = { deviceScaleFactor: SHOTS ? 2 : 1 };
const until = async f => { for (let i = 0; i < 40; i++) { if (await f()) return true; await new Promise(r => setTimeout(r, 200)); } return false; };

if (PART !== 'crm') {
  const br = await require(P3.PLAYWRIGHT).chromium.launch();
  const open = async (email, kind, extra) => { const ctx = await W.bidsCtx(br, BUILD, F, kind, extra); const p = await ctx.newPage(); p.setDefaultTimeout(T); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss(); });
    await p.goto('https://bids.test/'); await W.bidsLogin(p, email, PW); await p.waitForSelector('[data-nav="jobs"], [data-nav]', { timeout: 30000 }); await p.waitForSelector('main', { timeout: 30000 }); await p.waitForTimeout(1200);
    p.off = v => ctx.setOffline(v); p.drop = null; await ctx.route('**/.netlify/functions/subportal', r => { let a = ''; try { const b = JSON.parse(r.request().postData() || '{}'); a = b.action + ':' + (b.op || ''); } catch (e) {} if (p.log) p.log.push(a); return p.drop && p.drop.test(a) ? r.abort('internetdisconnected') : r.fallback(); });
    p.shot = async name => { if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, name + '.png') }); } }; return p; };
  const nav = p => p.$$eval('[data-nav]', l => l.map(x => x.getAttribute('data-nav')));
  const count = p => p.$eval('[data-nav="inbox"]', b => +((b.querySelector('[data-nav-n]') || { getAttribute(){ return 0; } }).getAttribute('data-nav-n')));
  let p = null;
  await tryIt('1 the notice', async () => {
    p = await open(ADM, undefined, wide); await p.waitForSelector('[data-apology]');
    p.drop = /apology-invites:delete/; await p.click('[data-apology-x]'); await p.waitForSelector('[data-apology-err]');
    ok('1a no signal: says it is not deleted, and the notice stays', /Not deleted/.test(await p.innerText('[data-apology]')) && !rowData('apology/notice_off')); p.drop = null;
    await p.click('[data-apology-del]'); await p.waitForSelector('[data-apology-gone]'); ok('1b Delete this notice: gone at once, "Deleted. Undo"', !(await p.$('[data-apology]')) && /Deleted\.\s*Undo/.test(await p.innerText('[data-apology-gone]')));
    await p.click('[data-apology-undo]'); await p.waitForSelector('[data-apology]'); ok('1c Undo brings it back', true);
    await p.click('[data-apology-x]'); await p.waitForSelector('[data-apology-gone]'); await until(() => (rowData('apology/notice_off') || {}).on === true);
    putRow('invites', 'i9', { id: 'i9', jobId: 'J1', email: 'new@demosub.test', token: 'tokn', createdAt: ago(0) }, { job_id: 'J1', email: 'new@demosub.test' });
    const q = await open(ADM2, 'phone', phone); ok('1d the other Admin, on a phone, after a new invite: gone', !(await q.$('[data-apology]')) && !(await q.$('[data-apology-gone]')));
    ok('1e nothing was sent by it', !rowsOf('apology').some(x => /^ap_/.test(x.id))); await q.context().close();
  });
  await tryIt('2 the header number', async () => {
    const head = async () => (await p.innerText('main h1')) + ' ' + (await p.$eval('main h1 + span', x => x.innerText));
    ok('2a All: the number of the list', await head() === 'Open Jobs 3', await head());
    await p.click('[data-jf-vis="private"]'); ok('2b Private chosen: "2 of 3", as many as the list shows', await head() === 'Open Jobs 2 of 3', await head()); await p.click('[data-jf-vis="all"]');
  });
  await tryIt('3 the list', async () => {
    const l = await nav(p); ok('3a 💬 Messages is up top, right after Open Jobs, with how many wait', l[1] === 'inbox' && await count(p) === 7, l);
    await p.evaluate(() => window.scrollTo(0, 0)); await p.shot('1-open-jobs-computer');
    await p.click('[data-nav="inbox"]'); await p.waitForSelector(card('q:q2'));
    ok('3b everything on every job, newest on top, the closed job\'s question too', (await p.$$eval('[data-bi]', x => x.map(y => y.getAttribute('data-bi')))).join() === 'q:q2,m:J4|u3,p:pr1,m:J1|u1,m:J3|u2,q:q1,q:q3');
    ok('3c how long it waits and when the bid is due', /Waiting 26 hours|Waiting 1 day/.test(await p.innerText(card('q:q1'))) && /Bid due/.test(await p.innerText(card('q:q1'))) && /Bid was due/.test(await p.innerText(card('q:q3'))), await p.innerText(card('q:q1')));
    ok('3d the oldest one is one tap away', /8 days/.test(await p.innerText('[data-bi-oldest]')));
    ok('3e a sub\'s line never names another sub', !/Drywall|Bo Board/.test(await p.innerText(card('m:J1|u1'))));
    await p.shot('2-messages-computer');
  });
  await tryIt('4 the project next to it', async () => {
    await p.fill(card('q:q1') + ' textarea', 'Painted, both si'); await p.click(card('q:q1') + ' [data-bi-open]'); await p.waitForSelector('[data-bi-project="J1"] [data-bi-named]');
    const t = await p.innerText('[data-bi-project]'); ok('4a name, address, dates, the scope of their trade only', /Demo Clinic Remodel/.test(t) && /100 Demo St/.test(t) && /Bid due/.test(t) && /Questions due/.test(t) && /Site walk/.test(t) && /two coats/.test(t) && !/level 4/.test(t), t);
    ok('4b the sheet the question names comes first', /A-101/.test(await p.innerText('[data-bi-named]')) && !/A-102/.test(await p.innerText('[data-bi-named]')));
    const a = await p.$eval(card('q:q1'), x => x.getBoundingClientRect().right), b = await p.$eval('[data-bi-project]', x => x.getBoundingClientRect().left); ok('4c next to the message, not over it', a <= b + 1, [a, b]);
    await p.shot('3-message-and-project-computer');
    await p.click('[data-bi-whole]'); await p.waitForSelector('#bid-questions'); ok('4d Open the whole job, with the way back to the messages', !!(await p.$('button:has-text("Back to messages")')));
    await p.click('button:has-text("Back to messages")'); await p.waitForSelector(card('q:q1')); ok('4e back at the same message, half an answer still there, the project still next to it', await p.inputValue(card('q:q1') + ' textarea') === 'Painted, both si' && !!(await p.$('[data-bi-project="J1"]')));
    ok('4f … in view', await p.$eval(card('q:q1'), x => { const r = x.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }));
    await p.click('[data-bi-back]'); ok('4g ← Back to messages closes it', !(await p.$('[data-bi-project]')));
    await p.reload(); await p.waitForSelector('[data-nav="inbox"]', { timeout: 30000 }); await p.click('[data-nav="inbox"]'); await p.waitForSelector(card('q:q1')); ok('4h a reload does not lose what was typed', await p.inputValue(card('q:q1') + ' textarea') === 'Painted, both si');
  });
  await tryIt('5 answering', async () => {
    await p.fill(card('q:q1') + ' textarea', 'Painted, both sides.'); p.drop = /bid-inbox:/; await p.click(card('q:q1') + ' [data-bi-do="private"]'); await p.waitForSelector(card('q:q1') + ' [data-bi-err]');
    ok('5a no signal: not sent, says so, the words are kept', /Not sent/.test(await p.innerText(card('q:q1') + ' [data-bi-err]')) && await p.inputValue(card('q:q1') + ' textarea') === 'Painted, both sides.' && !rowData('questions/q1').answer); p.drop = null;
    p.log = []; await p.evaluate(s => { const b = document.querySelector(s); b.click(); b.click(); }, card('q:q1') + ' [data-bi-do="private"]'); await p.waitForSelector(card('q:q1') + ' [data-bi-answer]');
    ok('5b Answer them, tapped twice: saved once, private, stays in its place', p.log.filter(x => x === 'bid-inbox:answer').length === 1 && rowData('questions/q1').answer === 'Painted, both sides.' && rowData('questions/q1').visibility === 'private' && await count(p) === 6, [p.log, await count(p)]);
    await p.fill(card('q:q2') + ' textarea', 'The north side.'); await p.click(card('q:q2') + ' [data-bi-do="public"]'); await p.waitForSelector(card('q:q2') + ' [data-bi-approve]');
    ok('5c Answer everyone bidding: numbered, its e-mail waits for Approve', rowData('questions/q2').num === 1 && rowData('questions/q2').noticeStatus === 'waiting' && rowData('questions/q2').visibility === 'public');
    const mm = rowsOf('messages').length; await p.fill(card('m:J1|u1') + ' textarea', 'Saturday works, 9 AM.'); await p.click(card('m:J1|u1') + ' [data-bi-do="send"]'); await p.waitForSelector(card('m:J1|u1') + ' [data-bi-answer]');
    await p.waitForTimeout(1500); const nw = rowsOf('messages').filter(x => x.data.body === 'Saturday works, 9 AM.'); ok('5d a message: one answer, to that sub', nw.length === 1 && nw[0].data.recipientSubId === 'u1' && rowsOf('messages').length === mm + 1 && !p.log.some(x => x === 'save:'), p.log);
    await p.fill(card('p:pr1') + ' textarea', 'It is on A-601.'); await p.click(card('p:pr1') + ' [data-bi-do="reply"]'); await p.waitForSelector(card('p:pr1') + ' [data-bi-answer]'); ok('5e a plan request', rowData('planreqs/pr1').status === 'closed' && rowData('planreqs/pr1').reply === 'It is on A-601.');
    await p.click(card('q:q3') + ' [data-bi-do="off"]'); await p.waitForSelector(card('q:q3') + ' [data-bi-on]'); ok('5f No answer needed puts one away', await count(p) === 2 && !rowData('questions/q3').answer, await count(p));
    await p.click(card('q:q3') + ' [data-bi-on]'); await p.waitForSelector(card('q:q3') + ' textarea'); ok('5g … and it can be brought back', await count(p) === 3);
    ok('5h no answer was written over by the page\'s own save', rowData('questions/q1').answer === 'Painted, both sides.' && rowData('questions/q2').answer === 'The north side.');
  });
  await tryIt('6 two people', async () => {
    const o = await open(OFF, undefined, wide); await o.click('[data-nav="inbox"]'); await o.waitForSelector(card('m:J3|u2')); await o.fill(card('m:J3|u2') + ' textarea', 'No, nine feet.');
    await p.fill(card('m:J3|u2') + ' textarea', 'Yes, ten feet.'); await p.click(card('m:J3|u2') + ' [data-bi-do="send"]'); await p.waitForSelector(card('m:J3|u2') + ' [data-bi-answer]');
    await o.click(card('m:J3|u2') + ' [data-bi-do="send"]'); await o.waitForSelector(card('m:J3|u2') + ' [data-bi-err]'); const t = await o.innerText(card('m:J3|u2'));
    ok('6a the office was second: who and what, nothing sent, the words kept', /Demo Owner/.test(t) && /Yes, ten feet/.test(t) && await o.inputValue(card('m:J3|u2') + ' textarea') === 'No, nine feet.' && !rowsOf('messages').some(x => x.data.body === 'No, nine feet.'), t); await o.context().close();
  });
  await tryIt('6b a colleague is quicker while he still types', async () => {
    const put = (id, body) => putRow('questions', id, { id, jobId: 'J1', userId: 'u1', userName: 'Ann Painter', userCompany: 'Demo Paint Co', body, attachments: [], at: ago(2), answer: '', visibility: 'private' }, { job_id: 'J1', user_id: 'u1' });
    put('qa', 'Which gray in the hall?'); put('qb', 'Who moves the desks?'); put('qc', 'Which hinge on A-501?'); putRow('planscope', 'J1', { jobId: 'J1', sheets: [{ no: 'A-501', title: 'DOOR DETAILS', file: 'E-201 Lighting.pdf', page: 7 }] }, { job_id: 'J1' }); await p.reload(); await p.waitForSelector('[data-nav="inbox"]', { timeout: 30000 }); await p.click('[data-nav="inbox"]'); await p.waitForSelector(card('q:qa'));
    const words = 'The light gray, two coats, and the trim stays white', w2 = 'You do, before Friday'; await p.fill(card('q:qb') + ' textarea', w2); await p.fill(card('q:qa') + ' textarea', words); await p.focus(card('q:qa') + ' textarea');
    await B.call(F, OFF, { action: 'bid-inbox', op: 'answer', id: 'qa', text: 'Dark gray.' }); await B.call(F, OFF, { action: 'bid-inbox', op: 'off', k: 'q:qb' });
    await p.waitForSelector(card('q:qa') + ' [data-bi-answer]', { timeout: 90000 }); await p.waitForTimeout(300);
    ok('6b the page refreshed itself: the colleague\'s answer shows, his words are still in the box, the cursor too', /Dark gray/.test(await p.innerText(card('q:qa'))) && await p.inputValue(card('q:qa') + ' textarea') === words && await p.evaluate(s => document.activeElement === document.querySelector(s), card('q:qa') + ' textarea'));
    await p.waitForSelector(card('q:qb') + ' [data-bi-on]'); ok('6c a colleague put one away: his words are still in the box, he can still answer', await p.inputValue(card('q:qb') + ' textarea') === w2 && !!(await p.$(card('q:qb') + ' [data-bi-do="private"]'))); await p.shot('3b-colleague-was-first-computer');
    await p.click('[data-nav="jobs"]'); await p.click('[data-nav="inbox"]'); await p.waitForSelector(card('q:qa')); ok('6d leaves and comes back: still there under To answer', await p.inputValue(card('q:qa') + ' textarea') === words);
    await p.click(card('q:qa') + ' [data-bi-do="late"]'); await p.waitForSelector(card('q:qa') + ' [data-bi-more-said]'); const m = rowsOf('messages').filter(x => x.data.body === words);
    ok('6e Send as a message: that sub gets it, the answer is not replaced, the box closes', m.length === 1 && m[0].data.recipientSubId === 'u1' && rowData('questions/qa').answer === 'Dark gray.' && !(await p.$(card('q:qa') + ' textarea')) && (await p.innerText(card('q:qa'))).includes(words));
    await p.click(card('q:qc') + ' [data-bi-open]'); await p.waitForSelector('[data-bi-named] [data-bi-page="7"]'); ok('6h a sheet inside one big plan set: that page is offered first', /A-501 DOOR DETAILS — page 7 of E-201 Lighting\.pdf/.test(await p.innerText('[data-bi-named]'))); await p.click('[data-bi-back]');
    await p.click(card('q:qb') + ' [data-bi-do="private"]'); await p.waitForSelector(card('q:qb') + ' [data-bi-answer]'); ok('6f the one that was put away can be answered', rowData('questions/qb').answer === w2 && !(await p.$(card('q:qb') + ' [data-bi-on]')));
  });
  await tryIt('6g a second message', async () => {
    const k = card('m:J3|u2'); await p.click('[data-bi-tab="all"]'); await p.waitForSelector(k); await p.click(k + ' [data-bi-again]'); await p.fill(k + ' textarea', 'Correction: NINE feet.'); await p.click(k + ' [data-bi-do="send"]'); await p.waitForSelector(k + ' [data-bi-more-said]');
    const t = await p.innerText(k); ok('6g Write to them again: both messages show, the box closes', /Yes, ten feet/.test(t) && /NINE feet/.test(t) && !(await p.$(k + ' textarea')) && rowsOf('messages').filter(x => /NINE/.test(x.data.body)).length === 1, t);
  });
  await tryIt('7 phone', async () => {
    const q = await open(ADM2, 'phone', phone); const b = await q.$eval('[data-nav="inbox"]', x => { const r = x.getBoundingClientRect(); return [r.top, r.right, r.height]; }); ok('7a on the phone the button is on the first screen', b[0] < 700 && b[1] <= 390 && b[2] >= 40, b);
    await q.evaluate(() => window.scrollTo(0, 0)); await q.shot('4-open-jobs-phone');
    await q.click('[data-nav="inbox"]'); await q.waitForSelector(card('m:J4|u3')); await q.evaluate(() => window.scrollTo(0, 0)); await q.shot('5-messages-phone');
    ok('7b nothing runs off the side, boxes big enough not to zoom', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && await q.$eval(card('m:J4|u3') + ' textarea', x => parseFloat(getComputedStyle(x).fontSize) >= 16));
    await q.fill(card('q:q3') + ' textarea', 'Half an ans'); await q.click(card('q:q3') + ' [data-bi-open]'); await q.waitForSelector('[data-bi-project="J2"]'); ok('7c the project fills the phone', await q.$eval('[data-bi-project]', x => { const r = x.getBoundingClientRect(); return r.width === innerWidth && r.top === 0; }));
    await q.click('[data-bi-back]'); ok('7d back at the same message with what was typed', await q.inputValue(card('q:q3') + ' textarea') === 'Half an ans' && await q.$eval(card('q:q3'), x => { const r = x.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }));
    putRow('questions', 'q9', { id: 'q9', jobId: 'J1', userId: 'u1', userName: 'Ann Painter', userCompany: 'Demo Paint Co', body: 'Which finish is on A-101, eggshell or satin?', attachments: [], at: ago(1), answer: '', visibility: 'private' }, { job_id: 'J1', user_id: 'u1' });
    await q.reload(); await q.waitForSelector('[data-nav="inbox"]', { timeout: 30000 }); await q.click('[data-nav="inbox"]'); await q.click(card('q:q9') + ' [data-bi-open]'); await q.waitForSelector('[data-bi-named]'); await q.shot('6-project-phone'); await q.context().close();
  });
  await tryIt('8 roles', async () => {
    const e = await open(EST, undefined, wide); ok('8a an estimator has every job', await count(e) >= 3, await count(e)); await e.context().close();
    const o = await open(OTHERPM, undefined, wide); await o.click('[data-nav="inbox"]'); await o.waitForSelector('[data-bi-empty]'); ok('8b the PM of another job: none of these', await count(o) === 0 && !(await o.$('[data-bi]'))); await o.context().close();
    for (const x of [S1, SUP]) { const s = await open(x, 'phone', phone); const l = await nav(s); ok('8c ' + (x === S1 ? 'a sub' : 'a supplier') + ' has no such button', l.length > 0 && !l.includes('inbox') && !(await s.$('[data-apology]')), l); await s.context().close(); }
  });
  await br.close();
}

if (PART !== 'bids') {
  F = B.world(BUILD); const vp = { width: 1440, height: 900 };
  const crm = async (email, view, o) => { const A = await H.computer(email, Object.assign({ build: BUILD, viewport: vp }, o || {})); A.page().on('pageerror', e => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message); }); await W.wireCrm(A, BUILD, F); await H.signIn(A, email, 20000);
    await H.waitFor(A, () => !!(window._crm && (window._crm.projects || []).length && (window._crm.users || []).length > 3 && window._setView), null, 90000); await H.sleep(3000); if (view) await A.ev(v => { window._setView(v); }, view); return A; };
  const shot = async (A, name) => { if (!SHOTS) return; const c = await A.ctx.newCDPSession(A.page()); await c.send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 2, mobile: false }); await H.sleep(700); await A.page().screenshot({ path: path.join(SHOTS, name + '.png') }); await c.send('Emulation.clearDeviceMetricsOverride').catch(() => {}); };
  let A = null;
  await tryIt('9 inside the CRM', async () => {
    A = await crm(ADM, 'bidportal'); const pg = A.page(); const fr = pg.frameLocator('[data-bp-frame]'); await fr.locator('[data-apology]').waitFor({ timeout: 45000 }); await shot(A, '0-crm-before-delete');
    await fr.locator('[data-apology-x]').click(); await fr.locator('[data-apology-gone]').waitFor({ timeout: T }); ok('9a Bid portal in the CRM: the notice is deleted there', (rowData('apology/notice_off') || {}).on === true);
    await fr.locator('[data-nav="inbox"]').click(); await fr.locator(card('q:q1')).waitFor({ timeout: T }); await fr.locator(card('q:q1') + ' [data-bi-open]').click(); await fr.locator('[data-bi-named]').waitFor({ timeout: T }); await shot(A, '7-crm-bid-portal-messages'); ok('9b 💬 Messages and the project work inside the CRM', true);
    await A.ev(() => { window._setView('messages'); });
    await H.waitFor(A, () => !!document.querySelector('.gcmr-grp [data-bidproj]'), null, 25000); await A.ev(() => { document.querySelector('.gcmr-grp [data-bidproj]').click(); }); await H.waitFor(A, () => /A-101/.test((document.querySelector('#gcbproj a.one') || {}).innerText || ''), null, 9000);
    const t = await A.ev(() => document.getElementById('gcbproj').innerText); ok('9c the Bid group\'s name opens the project, the sheet it names first, that sub\'s scope', /Demo Clinic Remodel/.test(t) && /two coats/.test(t) && !/level 4/.test(t) && /Bid due/.test(t), t); await shot(A, '8-crm-messages-project');
    await A.ev(() => { document.querySelector('#gcbproj [data-bp="back"]').click(); }); ok('9d ← Back to messages', await A.ev(() => !document.getElementById('gcbproj')));
    ok('9e 🔔 For you: the project is named on the line and opens', await A.ev(() => { const b = document.querySelector('.gcjm-fy [data-bidproj]'); if (!b) return false; b.click(); return true; }) && !!(await H.waitFor(A, () => /Demo Library/.test((document.querySelector('#gcbproj h2') || {}).innerText || ''), null, 9000).catch(() => null) !== null)); await A.ev(() => window._gcBidProj && window._gcBidProj.close());
    await A.ev(() => window._gcOpenJobMessages('P9')); await H.waitFor(A, () => !!document.querySelector('#_gcJobMsgOv [data-bidproj]'), null, 12000); await A.ev(() => { document.querySelector('#_gcJobMsgOv [data-bidproj]').click(); }); await H.waitFor(A, () => /Demo Library/.test((document.querySelector('#gcbproj h2') || {}).innerText || ''), null, 9000); await shot(A, '9-crm-thread-project');
    ok('9f a job\'s thread: the project opens beside it', await A.ev(() => { const r = document.getElementById('gcbproj').getBoundingClientRect(); return document.elementFromPoint(r.left + 60, r.top + 80).closest('#gcbproj') != null; }));
    await A.ev(() => { document.querySelector('#gcbproj [data-bp="whole"]').click(); }); await H.waitFor(A, () => !!document.getElementById('gcsys2'), null, 9000); ok('9g Open the whole job: that very job, on top', await A.ev(() => window._gcSys2.state().jobId === 'J3' && document.elementFromPoint(innerWidth - 60, 200).closest('#gcsys2') != null)); await A.ev(() => window._gcSys2.close());
  });
  await tryIt('10 bid questions sheet', async () => {
    const has = await A.ev(() => { const o = document.getElementById('_gcJobMsgOv'); if (o) o.remove(); const f = window._gcSubHub && window._gcSubHub.bidQuestions; if (f) { f(); return 'fn'; } return ''; });
    ok('10a the sheet opens', !!has, has); await H.waitFor(A, () => !!document.querySelector('#gcsub-bidq [data-bq="q1"] [data-bidproj]'), null, 12000);
    await A.ev(() => { const x = document.querySelector('#gcsub-bidq [data-bq="q1"] [data-bqa]'); x.value = 'Painted, both si'; x.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#gcsub-bidq [data-bq="q1"] [data-bidproj]').click(); }); await H.waitFor(A, () => !!document.querySelector('#gcbproj a.one'), null, 9000); await shot(A, '10-crm-bid-questions');
    ok('10b the job\'s name opens the project beside it; the typed answer stays', await A.ev(() => document.querySelector('#gcsub-bidq [data-bq="q1"] [data-bqa]').value === 'Painted, both si' && document.querySelector('#gcsub-bidq').getBoundingClientRect().right <= document.getElementById('gcbproj').getBoundingClientRect().left + 1)); await A.ev(() => window._gcBidProj.close());
  });
  await tryIt('11 Approvals', async () => {
    putRow('apology', 'notice_off', Object.assign({}, rowData('apology/notice_off'), { on: false })); const N = await crm(ADM2); await N.ev(() => { window._gcOpenApprovals(); }); await H.waitFor(N, () => !!document.querySelector('[data-apology]'), null, 20000);
    await shot(N, '11-crm-approvals-notice'); await N.ev(() => { document.querySelector('[data-apology] [data-apology-del]').click(); }); await H.waitFor(N, () => /Deleted\.\s*Undo/.test((document.querySelector('[data-apology-gone]') || {}).innerText || ''), null, 9000);
    ok('11a on ✅ Approvals too: Delete this notice → gone, "Deleted. Undo"', await until(() => (rowData('apology/notice_off') || {}).on === true)); await H.sleep(10500); ok('11b … and the line goes away by itself', await N.ev(() => !document.querySelector('[data-apology]')));
  });
}
ok('no page errors, no pop-ups', !errs.length, errs.slice(0, 5)); console.log('BIDINBOX' + (PART ? ' ' + PART : '') + ' ' + n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
