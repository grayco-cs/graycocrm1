/* test_MAILOPEN_fn.mjs — patch MAILOPEN: the button in a staff e-mail from the bid site opens the thing itself, not a sign-in page (owner 12/28: "This should
   open into it directly not a sign in page"). Does what he did: a sub asks on the bid site → the e-mail the server makes → the address behind its button, with
   no sign-in → the question → an answer → it is on the question. Then who may, what a link is good for, and that opening changes nothing. No browser. */
import * as W from './lib/mailopen_world.mjs';
const { E, T, KV, MAIL } = W; let pass = 0, fail = 0;
const yes = (c, m) => { if (!c) throw new Error(m || 'expected true'); }, eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); };
async function t(name, fn){ W.reset(); try { await fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n      ', String(e && e.message).slice(0, 600)); } }
const Q = 'Is the corridor wall one-hour rated to deck?', ANS = 'Yes, one hour, to deck. See A-501.';
const asked = async (job, id) => { await W.ask(E.A, job || 'J1', id || 'q1', Q); };
const link = (who, re) => { const m = W.mailTo(who, re || /Bid question/); yes(m.length, 'no e-mail to ' + who); return W.button(m[m.length - 1]); };
const snap = () => JSON.stringify([T.sp_rows, KV.gc_job_messages, KV.gc_office_tasks]);
const refused = (r, m) => { yes(!r.front, 'front page'); yes(/Please sign in/.test(r.page), (m || '') + ' not refused: ' + r.code + ' ' + r.page.slice(-300)); yes(!r.page.includes('corridor') && !/Alpha/.test(r.page), (m || '') + ' shows the item'); };
const mint = (k, id, email) => W.mod('_lib/mailopen').url(k, id, email);

console.log('what he did');
await t('the e-mail\'s button opens the question itself, no sign-in', async () => {
  await asked(); const href = link(E.pat); const g = await W.open(href);
  yes(!g.front, 'the button goes to a front page: ' + href); eq(g.code, 200);
  for (const x of [Q, 'Foxtrot Demo Clinic interiors', 'Alpha Drywall LLC', 'Al Alpha', 'Hang, tape and finish to Level 4.', 'Answer them', 'Answer everyone bidding', 'Open the CRM']) yes(g.page.includes(x), 'missing: ' + x);
  yes(!g.page.includes('PAINT-SCOPE-ONLY'), 'another trade\'s scope'); yes(!g.page.includes('INTERNAL-NOTE'), 'internal notes'); yes(!/type="password"|Forgot password/i.test(g.page), 'a sign-in page');
});
await t('Answer them: on the question, private, To-Do rules as in the CRM, no new e-mail; the answer stays readable', async () => {
  await asked(); const href = link(E.pat); MAIL.length = 0; const r = await W.press(href, { act: 'answer', text: ANS }); eq(r.code, 200, r.page.slice(0, 300)); yes(r.j.ok);
  const q = W.sp('questions', 'q1'); eq([q.answer, q.visibility, q.answeredBy, q.num || 0], [ANS, 'private', 'Pat Manager', 0]); yes(!q.noticeStatus, 'notice'); eq(MAIL.length, 0, 'e-mails');
  const g = await W.open(href); yes(g.page.includes(ANS) && g.page.includes('Pat Manager') && g.page.includes('Sent to Alpha Drywall LLC') && g.page.includes('Change the answer'), 'after');
});
await t('Answer everyone bidding: numbered, the tap is the approval, one e-mail to each sub, once', async () => {
  await asked(); const href = link(E.eve); MAIL.length = 0; const r = await W.press(href, { act: 'answer', text: ANS, all: true }); eq(r.code, 200, r.page.slice(0, 300));
  const q = W.sp('questions', 'q1'); eq([q.answer, q.visibility, q.num, q.noticeStatus, q.noticeBy], [ANS, 'public', 1, 'sent', E.eve]);
  const subs = MAIL.filter(m => /\.test$/.test([].concat(m.to)[0])); eq(subs.map(m => [].concat(m.to)).sort(), [[E.A], [E.C]], 'who heard'); yes(/Q1/.test(subs[0].subject) && subs[0].html.includes('one hour, to deck')); yes(r.page.includes('Sent to everyone bidding (2)'), r.page.slice(0, 500));
  yes(!subs.some(m => /Alpha|mail-open/.test(m.html)), 'a sub\'s name or the staff link in the subs\' e-mail');
});
await t('the same answer from the CRM and from the page make the same question', async () => {
  await asked(); await W.ask(E.A, 'J1', 'q2', Q); const a = await W.press(mint('q', 'q1', E.eve), { act: 'answer', text: ANS, all: true }); eq(a.code, 200);
  eq((await W.hub(E.eve, { op: 'answer', id: 'q2', answer: ANS, publish: true })).code, 200); const s = await W.site(E.eve, 'save', { key: 'questions', upsert: [{ ...W.sp('questions', 'q2'), noticeStatus: 'approve' }] }); eq(s.code, 200);
  const pick = q => [q.answer, q.visibility, q.noticeStatus, q.noticeBy, q.answeredBy].join('|'); eq(pick(W.sp('questions', 'q1')), pick(W.sp('questions', 'q2'))); eq([W.sp('questions', 'q1').num, W.sp('questions', 'q2').num], [1, 2]);
});
await t('a colleague answered first: their answer and name; a stale page does not write over it; Change the answer works', async () => {
  await asked(); const href = link(E.pat), old = await W.open(href); await W.press(link(E.eve), { act: 'answer', text: 'From Eve.' });
  const g = await W.open(href); yes(g.page.includes('From Eve.') && g.page.includes('Eve Estimator'));
  const r = await W.press(href, { act: 'answer', text: 'Late from Pat.' }, { from: old }); eq(r.code, 409); eq(W.sp('questions', 'q1').answer, 'From Eve.'); yes(r.page.includes('From Eve.'));
  eq((await W.press(href, { act: 'answer', text: 'Better words.' })).code, 200); eq(W.sp('questions', 'q1').answer, 'Better words.');
});
await t('a double tap sends once', async () => {
  await asked(); const href = link(E.pat), g = await W.open(href); MAIL.length = 0; const b = { act: 'answer', text: ANS, all: true };
  const r = await Promise.all([1, 2, 3].map(() => W.press(href, b, { from: g }))); yes(r.every(x => x.code === 200), r.map(x => x.code + x.page.slice(0, 80)).join()); eq(MAIL.filter(m => /\.test$/.test([].concat(m.to)[0])).length, 2); eq(W.sp('questions', 'q1').num, 1);
});
await t('changing an answer that went to everyone sends no second e-mail', async () => {
  await asked(); const href = link(E.pat); await W.press(href, { act: 'answer', text: ANS, all: true }); MAIL.length = 0; const r = await W.press(href, { act: 'answer', text: 'Two hours.', all: true }); eq(r.code, 200); eq(W.sp('questions', 'q1').answer, 'Two hours.'); eq(MAIL.length, 0); yes(W.sp('questions', 'q1').visibility === 'public');
});

console.log('who gets which link');
await t('one e-mail each: nobody sees another address, the same people as before', async () => {
  await asked(); const m = MAIL.filter(x => /Bid question/.test(x.subject)); eq(m.map(x => [].concat(x.to)).sort(), [[E.eve], [E.pat]]); yes(link(E.pat) !== link(E.eve));
  yes(!m.some(x => /pat@|eve@/.test(x.html + decodeURIComponent(W.button(x)))), 'an address in the mail'); const tok = new URL(link(E.pat)).searchParams.get('t').split('.')[0]; yes(!/pat|grayco/i.test(Buffer.from(tok, 'base64url').toString()), 'a name in the link');
});
await t('nobody on the job: the office mailbox gets a link that works as the office', async () => {
  await asked('J2', 'q9'); const href = link(E.box), g = await W.open(href); yes(g.page.includes(Q), g.page.slice(-300)); eq((await W.press(href, { act: 'answer', text: ANS })).code, 200); eq(W.sp('questions', 'q9').answeredBy, 'GrayCo office');
});
await t('each role: admin, office, estimator, the job\'s PM may; another PM, superintendent, Marketing, a sub, a stranger may not', async () => {
  await asked(); for (const w of ['owner', 'off', 'eve', 'pat']) yes((await W.open(mint('q', 'q1', E[w]))).page.includes(Q), w + ' refused');
  for (const w of [E.quinn, E.sam, E.mia, E.A, E.C, 'x@nobody.test']) { refused(await W.open(mint('q', 'q1', w)), w); const r = await W.press(mint('q', 'q1', w), { act: 'answer', text: 'no' }); yes(r.code === 401, w + ' ' + r.code); } eq(W.sp('questions', 'q1').answer, '');
});
await t('taken off the staff list, let go, or moved off the job: the link stops at once', async () => {
  await asked(); const pat = link(E.pat), eve = link(E.eve); yes((await W.open(pat)).page.includes(Q));
  T.gc_staff.find(x => x.email === E.pat).active = false; refused(await W.open(pat), 'staff off'); T.gc_staff.find(x => x.email === E.pat).active = true;
  KV.users.find(x => x.email === E.pat).status = 'Terminated'; refused(await W.open(pat), 'let go'); KV.users.find(x => x.email === E.pat).status = '';
  yes((await W.open(pat)).page.includes(Q)); KV.projects[0].pm = 'Quinn Manager'; refused(await W.open(pat), 'other PM now');
  T.gc_staff.find(x => x.email === E.eve).profile = 'field'; KV.users.find(x => x.email === E.eve).role = 'Superintendent'; W.sp('jobs', 'J1').estimatorId = ''; refused(await W.open(eve), 'role changed'); eq((await W.press(eve, { act: 'answer', text: 'x' })).code, 401);
});

console.log('the link');
await t('one letter changed, cut short, empty, another question\'s number: Please sign in', async () => {
  await asked(); const href = link(E.pat), tok = new URL(href).searchParams.get('t'), at = x => href.split('?')[0] + '?t=' + encodeURIComponent(x);
  for (const i of [2, 20, tok.length - 5, tok.length - 1]) refused(await W.open(at(tok.slice(0, i) + (tok[i] === 'A' ? 'B' : 'A') + tok.slice(i + 1))), 'letter ' + i);
  for (const x of ['', '.', 'a.b', tok.slice(0, -1), tok + 'A', tok.split('.')[0], '\u0000']) refused(await W.open(at(x)), JSON.stringify(x));
  const o = JSON.parse(Buffer.from(tok.split('.')[0], 'base64url')); o.i = 'q2'; refused(await W.open(at(Buffer.from(JSON.stringify(o)).toString('base64url') + '.' + tok.split('.')[1])));
});
await t('good for 14 days, not longer; reading and the CRM answer ids cannot be swapped in the request', async () => {
  await asked(); await W.ask(E.C, 'J1', 'q2', 'SECOND question'); const href = link(E.pat, /Alpha/); W.clock.forward(13.9 * 864e5); yes((await W.open(href)).page.includes(Q)); W.clock.forward(0.2 * 864e5); refused(await W.open(href), 'old'); eq((await W.press(href, { act: 'answer', text: 'x' })).code, 401); W.clock.back();
  const r = await W.press(href, { act: 'answer', text: ANS, id: 'q2', i: 'q2', kind: 'message', jobId: 'J2' }); eq(r.code, 200); eq([W.sp('questions', 'q1').answer, W.sp('questions', 'q2').answer], [ANS, '']);
});
await t('opening changes nothing, with any parameters, by GET or HEAD, also after an answer', async () => {
  await asked(); const href = link(E.pat), s0 = snap(); MAIL.length = 0;
  for (const x of ['', '&act=answer&text=HACK', '&act=answer&text=HACK&all=true&all=1', '&method=POST&_method=POST&v=1&n=1', '&act=reply&text=x']) for (const method of ['GET', 'HEAD']) { const g = await W.open(href + x, { method }); yes(!g.front, 'a front page'); yes(!g.page.includes('HACK')); } eq(snap(), s0); eq(MAIL.length, 0);
  await W.press(href, { act: 'answer', text: ANS }); const s1 = snap(); await W.open(href + '&act=answer&text=HACK'); eq(snap(), s1);
});
await t('not a sign-in: no other function takes it, and the page hands out none', async () => {
  await asked(); const tok = new URL(link(E.pat)).searchParams.get('t'); for (const n of ['bid-hub', 'subportal']) { const r = await W.mod(n).handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + tok, origin: 'https://crm.grayco-cs.com', 'x-nf-client-connection-ip': '10.9.9.1' }, queryStringParameters: { t: tok }, body: JSON.stringify({ action: 'load', op: 'answer', id: 'q1', answer: 'x', t: tok }) }); yes(r.statusCode === 401 || r.statusCode === 403, n + ' ' + r.statusCode); }
  eq(W.mod('_lib/bidintent').readToken(tok), null, 'the sub answer links'); const g = await W.open(link(E.pat)); yes(!Object.keys(g.h).some(k => /cookie/i.test(k)));
});
await t('headers: not kept, not passed on, not indexed, not framed, no outside scripts', async () => {
  await asked(); const g = await W.open(link(E.pat)), h = Object.fromEntries(Object.entries(g.h).map(([k, v]) => [k.toLowerCase(), v])); yes(/no-store/.test(h['cache-control'])); eq(h['referrer-policy'], 'no-referrer'); yes(/noindex/.test(h['x-robots-tag'])); const c = h['content-security-policy']; yes(/default-src 'none'/.test(c) && /frame-ancestors 'none'/.test(c) && !/unsafe/.test(c), c); eq(h['x-frame-options'], 'DENY'); yes(!/<script[^>]+src=|<link/i.test(g.page));
});
await t('another site cannot post; a plain form cannot; empty and huge answers are refused', async () => {
  await asked(); const href = link(E.pat), g = await W.open(href), b = { act: 'answer', text: 'BAD' };
  for (const headers of [{ origin: 'https://evil.test', 'sec-fetch-site': 'cross-site' }, { origin: 'null', 'sec-fetch-site': 'cross-site' }, { origin: '', 'sec-fetch-site': '' }, { origin: 'https://evil.test', 'sec-fetch-site': '' }, { 'content-type': 'text/plain' }, { 'content-type': 'application/x-www-form-urlencoded' }]) { const r = await W.press(href, b, { from: g, headers }); yes(r.code === 403 || r.code === 415, JSON.stringify(headers) + ' ' + r.code); }
  eq((await W.press(href, { act: 'answer', text: '   ' }, { from: g })).code, 400); eq(W.sp('questions', 'q1').answer, ''); eq((await W.press(href, { act: 'answer', text: 'x'.repeat(20000) }, { from: g })).code, 400); eq((await W.press(href, { act: 'delete' }, { from: g })).code, 400); eq(W.sp('questions', 'q1').answer, '');
});
await t('words are shown as words', async () => {
  const bad = '"><img src=x onerror=alert(1)> </textarea><b>hi'; await W.ask(E.A, 'J1', 'q1', Q); W.sp('questions', 'q1').body = bad; W.sp('questions', 'q1').userCompany = '<i>Co</i>'; const href = link(E.pat); let g = await W.open(href); yes(!g.page.includes('<img src=x') && !g.page.includes('<i>Co') && g.page.includes('&lt;img src=x'));
  await W.press(href, { act: 'answer', text: '</script><script>x=1</script> $& $1' }); g = await W.open(href); yes(!g.page.includes('<script>x=1'), 'answer script');
});
await t('a limit on tries: wrong links from one phone, and too many sends on one link', async () => {
  await asked(); const href = link(E.pat); let last; for (let i = 0; i < 60; i++) last = await W.open(href.slice(0, -3) + 'zz' + (i % 9), { ip: '10.44.0.1' }); eq(last.code, 429); yes((await W.open(href)).page.includes(Q), 'the real one still opens');
  let n = 0; for (let i = 0; i < 40; i++) { const r = await W.press(href, { act: 'answer', text: 'try ' + i }); if (r.code === 429) n++; } yes(n > 0, 'never stopped');
});
await t('no secret on the server: the e-mail carries today\'s link', async () => {
  const M = W.mod('_lib/mailopen'), k = process.env.SUPABASE_SERVICE_KEY; delete process.env.SUPABASE_SERVICE_KEY; delete process.env.SUPABASE_SERVICE_ROLE_KEY; const u = M.url('q', 'q1', E.pat), rd = M.read('e30.AAAA'); process.env.SUPABASE_SERVICE_KEY = k; eq(u, ''); eq(rd, null);
  const real = M.url; M.url = () => ''; try { await asked(); eq(link(E.pat), 'https://bids.grayco-cs.com/'); eq(MAIL.filter(x => /Bid question/.test(x.subject)).length, 2); } finally { M.url = real; }
});
await t('the attachment of this question only, by a short-lived link', async () => {
  await asked(); W.sp('questions', 'q1').attachments = [{ name: 'Wall photo.jpg', fileRef: 'u_a/2026-12/ab12-wall.jpg', type: 'image/jpeg', size: 9 }, { name: 'Bad', dataUrl: 'javascript:alert(1)' }]; const g = await W.open(link(E.pat)); yes(/href="https:\/\/sb\.test\/storage\/v1\/object\/sign\/[^"]*wall\.jpg/.test(g.page) && g.page.includes('Wall photo.jpg'), 'no file'); yes(!/javascript:/.test(g.page));
});

console.log('the other staff e-mails');
await t('a sub\'s message: read it, reply once, the reply stays; the sub is told as from the CRM', async () => {
  await W.save(E.A, 'messages', { id: 'm1', jobId: 'J1', body: 'Can we start in January?' }); const href = link(E.pat, /Message from/); let g = await W.open(href); yes(!g.front && g.page.includes('Can we start in January?') && g.page.includes('Send the reply'), g.page.slice(-400)); MAIL.length = 0;
  const r = await Promise.all([1, 2].map(() => W.press(href, { act: 'reply', text: 'Yes, January 11.' }, { from: g }))); eq(r.map(x => x.code), [200, 200], r[0].page.slice(0, 300)); const out = T.sp_rows.filter(x => x.collection === 'messages' && x.data.senderRole === 'admin'); eq(out.map(x => [x.data.body, x.data.recipientSubId]), [['Yes, January 11.', 'u_a']]);
  yes(MAIL.length <= 1); g = await W.open(href); yes(g.page.includes('Yes, January 11.') && g.page.includes('Pat Manager') && g.page.includes('Sent to Alpha Drywall LLC')); refused(await W.open(mint('m', 'm1', E.quinn)), 'other PM');
});
await t('a new bid: the amount, the lines, the files, one button to that job in the CRM; no award here', async () => {
  await W.save(E.C, 'bids', { id: 'b2', jobId: 'J1', amount: 99123, scope: 'SECRET-OTHER-BID', exclusions: 'none', docs: [] }); await W.save(E.A, 'bids', { id: 'b1', jobId: 'J1', amount: 48250, scope: 'Hang and finish', exclusions: 'Insulation', notesOwn: '', docs: [], alternates: [{ name: 'Level 5 lobby', sign: 'add', amount: 3100 }] });
  const href = link(E.pat, /New bid.*Alpha/), g = await W.open(href); yes(!g.front, 'front'); for (const x of ['Alpha Drywall LLC', '$48,250', 'Hang and finish', 'Insulation', 'Level 5 lobby', '$3,100', 'Open it in the CRM', 'https://crm.grayco-cs.com/?bidjob=J1&amp;bidtab=bids']) yes(g.page.includes(x), 'missing ' + x);
  yes(!/Charlie|99,123|SECRET-OTHER/.test(g.page), 'another sub\'s bid'); yes(!/<textarea|Award</.test(g.page)); eq((await W.press(href, { act: 'answer', text: 'x' })).code, 400); eq((await W.press(href, { act: 'reply', text: 'x' })).code, 400); refused(await W.open(mint('b', 'b1', E.sam)), 'super'); refused(await W.open(mint('b', 'b1', E.mia)), 'marketing');
});
await t('somebody who hears about the job but sees no money: the bid without amounts', async () => {
  await W.save(E.A, 'bids', { id: 'b1', jobId: 'J1', amount: 48250, scope: 'Hang and finish', exclusions: 'x', docs: [] }); KV.projects[0].apm = 'Sam Super'; const g = await W.open(mint('b', 'b1', E.sam)); yes(g.page.includes('Hang and finish'), g.page.slice(-300)); yes(!/48,250|48250/.test(g.page));
});
await t('a material quote: the lines, and the CRM button', async () => {
  T.sp_rows.push({ key: 'mquotes/k1', collection: 'mquotes', id: 'k1', job_id: 'J1', user_id: 'u_s', data: { id: 'k1', jobId: 'J1', userId: 'u_s', userName: 'Sue Sierra', userCompany: 'Sierra Supply Co', lines: [{ id: 'l1', desc: '5/8 Type X', qty: 120, unit: 'sheet', unitPrice: 14.5, total: 1740 }], subtotal: 1740, tax: 0, freight: 60, total: 1800, leadTime: '3 days', docs: [], status: 'submitted' } });
  await W.mod('subportal')._notifyroute.notify({ kind: 'new-mquote', q: W.sp('mquotes', 'k1'), job: W.sp('jobs', 'J1') }); const g = await W.open(link(E.pat, /material quote/)); yes(!g.front); for (const x of ['Sierra Supply Co', '5/8 Type X', '$14.50', '$1,800', '3 days', 'Open it in the CRM']) yes(g.page.includes(x), 'missing ' + x);
});
await t('a bid that came by e-mail to bids@: opens on that bid, with GrayCo\'s notes; the sub\'s answer to a note too', async () => {
  KV.gc_sub_bids_email = [{ id: 'sbe_1', at: new Date().toISOString(), sub: { name: 'Ed Echo', email: 'ed@echo.test', company: 'Echo Drywall Co' }, subject: 'Drywall price', text: 'Our price is $41,000 for the drywall.', files: [], jobId: 'J1', jobTitle: 'Foxtrot Demo Clinic interiors', status: 'matched', comments: [{ id: 'n1', at: new Date().toISOString(), from: 'staff', by: E.eve, byName: 'Eve Estimator', text: 'Is labor in it?' }, { id: 'n2', at: new Date().toISOString(), from: 'sub', byName: 'Ed Echo', text: 'Yes, labor is in it.' }] }];
  const g = await W.open(mint('b', 'em_sbe_1', E.pat)); eq(g.code, 200); for (const x of ['Echo Drywall Co', 'Is labor in it?', 'Yes, labor is in it.', 'Open it in the CRM']) yes(g.page.includes(x), 'missing ' + x); refused(await W.open(mint('b', 'em_sbe_1', E.quinn)), 'other PM'); refused(await W.open(mint('b', 'em_nope', E.pat)), 'no such bid');
});
await t('plan request, sign-up, supplier: each lands on its own place in the CRM', async () => {
  const N = W.mod('subportal')._notifyroute.notify; await N({ kind: 'registered', user: { id: 'u_n', role: 'sub', company: 'New Drywall Co', name: 'Ned', email: 'ned@newdrywall.test' } }); await N({ kind: 'registered', user: { id: 'u_m', role: 'supplier', approved: true, company: 'New Supply Co', name: 'Nan', email: 'nan@newsupply.test' } });
  eq(W.button(W.mailTo(E.box, /New Drywall/)[0]), 'https://crm.grayco-cs.com/?approvals=1'); eq(W.button(W.mailTo(E.box, /New Supply/)[0]), 'https://crm.grayco-cs.com/?bidportal=1');
  await W.site(E.A, 'request-plans', { jobId: 'J1', needs: ['plans'], note: 'Need A-501' }); const p = W.mailTo(E.eve, /asked for/); yes(p.length, 'no plan request e-mail'); eq(W.button(p[0]), 'https://crm.grayco-cs.com/?bidjob=J1&bidtab=qa');
});
await t('e-mails to subs keep today\'s address', async () => {
  await asked(); MAIL.length = 0; await W.press(link0(), { act: 'answer', text: ANS, all: true }); const m = W.mailTo(E.A)[0]; eq(W.button(m), 'https://bids.grayco-cs.com/');
});
function link0(){ return mint('q', 'q1', E.pat); }
console.log('\nMAILOPEN fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
