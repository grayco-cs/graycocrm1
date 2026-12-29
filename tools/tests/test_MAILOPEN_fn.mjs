/* test_MAILOPEN_fn.mjs — patch MAILOPEN: the button in a staff e-mail from the bid site opens the thing itself, not a sign-in page (owner 12/28: "This should
   open into it directly not a sign in page"). Does what he did: a sub asks on the bid site → the e-mail the server makes → the address behind its button, with
   no sign-in → the question → an answer → it is on the question. Then who may, what a link is good for, and that opening changes nothing. No browser. */
import * as W from './lib/mailopen_world.mjs';
const { E, T, KV, MAIL } = W; let pass = 0, fail = 0;
const yes = (c, m) => { if (!c) throw new Error(m || 'expected true'); }, eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); };
async function t(name, fn){ W.reset(); try { await fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n      ', String(e && e.message).slice(0, 600)); } }
const Q = 'Is the corridor wall one-hour rated to deck?', ANS = 'Yes, one hour, to deck. See A-501.';
const asked = async (job, id) => { await W.ask(E.A, job || 'J1', id || 'q1', Q); };
/* owner 12/29 (patch BIDASK): a question or a message from a bidder is e-mailed to the bid's estimator only, not to the PM. The PM may still open and answer it:
   his address for the same thing is made here. */
const link = (who, re) => { if (who === E.pat && (!re || /Alpha|Message from/.test(String(re))) && !/New bid/.test(String(re))) { yes(!W.mailTo(who, re || /Bid question/).length, 'the PM got the question by e-mail'); const e = W.mailTo(E.eve, re || /Bid question/); yes(e.length, 'the estimator got no e-mail'); const u = new URL(W.button(e[e.length - 1])); yes(u.searchParams.get('t'), 'no link'); return mint(/Message/.test(String(re)) ? 'm' : 'q', /Message/.test(String(re)) ? 'm1' : 'q1', E.pat, 'J1'); } const m = W.mailTo(who, re || /Bid question/); yes(m.length, 'no e-mail to ' + who); return W.button(m[m.length - 1]); };
const snap = () => JSON.stringify([T.sp_rows, KV.gc_job_messages, KV.gc_office_tasks]);
const refused = (r, m) => { yes(!r.front, 'front page'); yes(/Please sign in/.test(r.page), (m || '') + ' not refused: ' + r.code + ' ' + r.page.slice(-300)); yes(!r.page.includes('corridor') && !/Alpha/.test(r.page), (m || '') + ' shows the item'); };
const mint = (k, id, email, job) => W.mod('_lib/mailopen').url(k, id, email, job);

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
await t('one e-mail each: nobody sees another address, the bid\'s estimator only', async () => {
  await asked(); const m = MAIL.filter(x => /Bid question/.test(x.subject)); eq(m.map(x => [].concat(x.to)).sort(), [[E.eve]], 'the estimator only'); yes(link(E.pat) !== link(E.eve));
  yes(!m.some(x => /pat@|eve@/.test(x.html + decodeURIComponent(W.button(x)))), 'an address in the mail'); const tok = new URL(link(E.pat)).searchParams.get('t').split('.')[0]; yes(!/pat|grayco/i.test(Buffer.from(tok, 'base64url').toString()), 'a name in the link');
});
await t('nobody on the job: no e-mail (each Estimator has the To-Do); the office\'s link works as the office', async () => {
  await asked('J2', 'q9'); eq(MAIL.filter(x => /Bid question/.test(x.subject)).length, 0, 'e-mails'); const href = mint('q', 'q9', E.box), g = await W.open(href); yes(g.page.includes(Q), g.page.slice(-300)); eq((await W.press(href, { act: 'answer', text: ANS })).code, 200); eq(W.sp('questions', 'q9').answeredBy, 'GrayCo office');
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
  const real = M.url; M.url = () => ''; try { await asked(); eq(link(E.eve), 'https://bids.grayco-cs.com/'); eq(MAIL.filter(x => /Bid question/.test(x.subject)).length, 1); } finally { M.url = real; }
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

console.log('the second look (12/28 evening)');
const crmGet = async (who, qs) => { const r = await W.mod('mail-sent').handler({ httpMethod: 'GET', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer tok:' + who }, queryStringParameters: qs }); return { code: r.statusCode, j: JSON.parse(r.body) }; };
const told = g => (/class="done"[^>]*>([^<]*)/.exec(g.page) || /class=\\"done\\"[^>]*>([^<]*)/.exec(g.page) || [])[1] || '';
await t('"Sent by the CRM" keeps each of these e-mails without the personal button: nobody else can use it', async () => {
  await asked(); await W.save(E.A, 'messages', { id: 'm1', jobId: 'J1', body: 'Can we start?' }); await W.save(E.A, 'bids', { id: 'b1', jobId: 'J1', amount: 48250, scope: 's', exclusions: 'e', docs: [] }); await new Promise(r => setTimeout(r, 400));
  let n = 0; for (const who of [E.owner, E.off]) { const l = await crmGet(who, { op: 'list' }); eq(l.code, 200); const rows = l.j.rows.filter(r => /Bid question|Message from|New bid/.test(r.subject)); yes(rows.length >= 3, 'rows ' + rows.length);
    for (const r of rows) { const g = await crmGet(who, { op: 'get', id: r.id }), x = JSON.stringify(g.j); yes(g.j.body && /Alpha/.test(x), 'the body is kept'); yes(!/mail-open/.test(x), 'the personal address is kept: ' + r.subject); yes(/crm\.grayco-cs\.com\/\?bidjob=J1/.test(x), 'the normal address is there'); n++; } }
  yes(n >= 6); yes(!/mail-open\?t=/.test(JSON.stringify(KV)), 'anywhere in the CRM\'s own lists'); yes(MAIL.some(m => /mail-open\?t=/.test(m.html)), 'the e-mail itself has it');
});
await t('an e-mail that comes back quoted (a reply, a forward), or is read from a mailbox in the CRM: no personal address either', async () => {
  await asked(); const h = link(E.pat), M = W.mod('_lib/mailopen'); for (const x of [h, 'see ' + h + ' now', '<a href="' + h + '">x</a>', h.replace(/\?/, '?x=1&amp;'), encodeURIComponent(h), h.replace(/=/g, '=3D')]) yes(!/mail-open|[A-Za-z0-9_-]{43}/.test(M.plain(x)), M.plain(x)); eq(M.plain('no address here'), 'no address here');
});
await t('"All GrayCo e-mail": an admin who reads a PM\'s e-mail sees the normal address, never the PM\'s own button', async () => {
  await asked(); const h = link(E.pat), G = W.mod('_lib/gmail'), old = { f: G.full, c: G.configured }; G.configured = () => true; G.full = async () => ({ row: { id: 'g1', subject: 'x' }, body: { text: 'Answer: ' + h, html: '<a href="' + h + '">Answer</a>', files: [] } });
  try { const r = await W.mod('mail-all').handler({ httpMethod: 'GET', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer tok:' + E.owner }, queryStringParameters: { op: 'get', mailbox: E.pat, id: 'g1' } }); eq(r.statusCode, 200); const j = JSON.parse(r.body); yes(j.ok && !/mail-open/.test(r.body) && /bidjob=J1/.test(j.body.html) && /bidjob=J1/.test(j.body.text), r.body); } finally { G.full = old.f; G.configured = old.c; }
});
await t('saving the same words again changes nothing and never blocks the next tap', async () => {
  await asked(); KV.projects[0].apm = 'Sam Super'; const a = { act: 'answer', text: ANS, all: true }; for (let i = 0; i < 3; i++) eq((await W.press(mint('q', 'q1', E.sam), a)).code, 200, 'APM ' + i); eq(W.sp('questions', 'q1').noticeStatus, 'waiting');
  MAIL.length = 0; const t0 = performance.now(), r = await W.press(mint('q', 'q1', E.pat), { act: 'send' }); eq(r.code, 200, r.page.slice(0, 200)); yes(performance.now() - t0 < 4000, 'slow'); eq(W.sp('questions', 'q1').noticeStatus, 'sent'); eq(MAIL.length, 2);
  await W.ask(E.A, 'J1', 'q2', Q); for (let i = 0; i < 3; i++) eq((await W.press(mint('q', 'q2', E.pat), { act: 'answer', text: 'Same.' })).code, 200); eq((await W.press(mint('q', 'q2', E.eve), { act: 'answer', text: 'Other.' })).code, 200);
});
await t('two people in the same second: one answer is saved, the other person is told and keeps the words', async () => {
  await asked(); const hp = link(E.pat), he = link(E.eve), gp = await W.open(hp), ge = await W.open(he);
  const [a, b] = await Promise.all([W.press(hp, { act: 'answer', text: 'Private, from Pat.' }, { from: gp }), W.press(he, { act: 'answer', text: 'For all, from Eve.', all: true }, { from: ge })]);
  eq([a.code, b.code].sort(), [200, 409]); const won = a.code === 200 ? 'Private, from Pat.' : 'For all, from Eve.', lost = a.code === 409 ? a : b; eq(W.sp('questions', 'q1').answer, won); yes(!lost.j.ok && /answered it while/.test(lost.j.error) && lost.page.includes(won), lost.page.slice(0, 300));
});
await t('a message: a colleague\'s reply shows first; an old page does not send a second, different answer', async () => {
  await W.save(E.A, 'messages', { id: 'm1', jobId: 'J1', body: 'Can we start at 9?' }); const hp = mint('m', 'm1', E.pat), he = mint('m', 'm1', E.eve), gp = await W.open(hp); const n = () => T.sp_rows.filter(x => x.collection === 'messages' && x.data.senderRole === 'admin').length;
  eq((await W.press(he, { act: 'reply', text: 'Yes, 9 AM.' })).code, 200); const r = await W.press(hp, { act: 'reply', text: 'No, not that day.' }, { from: gp }); eq(r.code, 409, r.page.slice(0, 200)); yes(/Eve Estimator/.test(r.j.error) && r.page.includes('Yes, 9 AM.')); eq(n(), 1);
  eq((await W.press(hp, { act: 'reply', text: 'Bring two people.' })).code, 200); eq(n(), 2);
  const g2 = await W.open(hp), g3 = await W.open(he), z = await Promise.all([W.press(hp, { act: 'reply', text: 'One' }, { from: g2 }), W.press(he, { act: 'reply', text: 'Two' }, { from: g3 })]); eq(z.map(x => x.code).sort(), [200, 409]); eq(n(), 3);
});
await t('a reply given in the CRM shows on the page too', async () => {
  await W.save(E.A, 'messages', { id: 'm1', jobId: 'J1', body: 'Can we start at 9?' }); const g = await W.open(mint('m', 'm1', E.pat)); eq((await W.hub(E.eve, { op: 'subreply', kind: 'message', id: 'm1', pid: 'P1', text: 'From the CRM: yes.' })).code, 200);
  yes((await W.open(mint('m', 'm1', E.pat))).page.includes('From the CRM: yes.')); eq((await W.press(mint('m', 'm1', E.pat), { act: 'reply', text: 'No.' }, { from: g })).code, 409);
});
await t('what the page says is what happened: e-mailed, on the bid site only, or in the morning', async () => {
  await asked(); let r = await W.press(link(E.pat), { act: 'answer', text: ANS, all: true }); yes(/Sent to everyone bidding \(2\).*bid site.*2 got an e-mail/.test(told(r)), told(r)); yes(/2 got an e-mail/.test(told(await W.open(link(E.eve)))), 'opened later');
  await W.ask(E.A, 'J1', 'q2', Q); KV.gc_sub_urgent = { kinds: {} }; try { W.mod('_lib/subnotify')._reset(); } catch (e) {} MAIL.length = 0; r = await W.press(mint('q', 'q2', E.pat), { act: 'answer', text: ANS, all: true }); eq(MAIL.length, 0); yes(/Sent to everyone bidding \(2\).*bid site/.test(told(r)) && /No e-mail/.test(told(r)), told(r));
  KV.gc_sub_urgent = { kinds: { qa_answer: true } }; try { W.mod('_lib/subnotify')._reset(); } catch (e) {} await W.ask(E.A, 'J1', 'q3', Q); W.clock.forward(9 * 3600e3); MAIL.length = 0; r = await W.press(mint('q', 'q3', E.pat), { act: 'answer', text: ANS, all: true }); eq(MAIL.length, 0, 'at 9 PM'); yes(/goes out .*7:0\d AM/.test(told(r)), told(r)); yes(!/count|told/.test(JSON.stringify((await W.site(E.C, 'load')).j.data || {}).match(/"q3"[^}]*/) || ''), 'a count in what a sub reads');
});
await t('nobody invited, no bid yet: the one who asked is counted; never "(0)", no new e-mail', async () => {
  await asked('J2', 'q9'); MAIL.length = 0; const r = await W.press(mint('q', 'q9', E.box), { act: 'answer', text: ANS, all: true }); eq(r.code, 200); yes(/Sent to everyone bidding \(1\)/.test(told(r)) && !/\(0\)/.test(r.page), told(r)); eq(MAIL.length, 0);
});
await t('the estimator\'s "Sub bid in" e-mail opens that bid too', async () => {
  await W.save(E.A, 'bids', { id: 'b1', jobId: 'J1', amount: 48250, scope: 'Hang and finish', exclusions: 'x', docs: [] }); const EM = W.mod('_lib/estmail'); const q = (KV.gc_est_mail || {}).q || {}; yes((q[E.eve] || []).length === 1, 'not in the bundle: ' + JSON.stringify(q));
  MAIL.length = 0; await EM.flush({}); const m = W.mailTo(E.eve, /Sub bid in/)[0]; yes(m, 'no e-mail'); const href = W.button(m, 'Open the bid'); yes(href, m.html); yes(!/#leads&amp;lead=J1/.test(m.html), 'the old address'); const g = await W.open(href); yes(!g.front && g.page.includes('$48,250') && g.page.includes('Alpha Drywall LLC'), href);
  const c = EM.compose([{ id: 'x1', kind: 'subbid', bid: 'J1', job: 'J1', ref: 'b1', title: 'T' }, { id: 'x2', kind: 'addendum', bid: 'L9', title: 'U', line: 'Add 1' }], E.eve); yes(/#leads&amp;lead=L9/.test(c.html) && (c.html.match(/Open the bid</g) || []).length === 1, c.html);
});
await t('"Open the CRM" on a message goes to that job\'s messages, not to an empty Q&A', async () => {
  await W.save(E.A, 'messages', { id: 'm1', jobId: 'J1', body: 'Hello' }); await W.save(E.A, 'messages', { id: 'm2', jobId: 'J2', body: 'Hello' }); const at = async id => /href="(https:\/\/crm[^"]+)"[^>]*>Open the CRM/.exec((await W.open(mint('m', id, E.owner))).page)[1].replace(/&amp;/g, '&');
  eq(await at('m1'), 'https://crm.grayco-cs.com/?bidjob=J1&bidtab=msg&msgpid=P1'); eq(await at('m2'), 'https://crm.grayco-cs.com/?bidjob=J2&bidtab=msg&msgpid=bidjob%3AJ2');
});
await t('words in pointed brackets stay readable, and still can do nothing', async () => {
  await asked(); await W.press(link(E.pat), { act: 'answer', text: 'See <A-501> detail 3, <b onclick=x()>under</b> 8\' & over 12"' }); const a = W.sp('questions', 'q1').answer; yes(/See ‹A-501› detail 3/.test(a), a); yes(!/<[a-z\/]/i.test(a) && !/onclick=/.test(a), a); const g = await W.open(link(E.pat)); yes(g.page.includes('‹A-501›'));
});
await t('a bid that was taken back says so; a selected, not selected or closed one shows its status', async () => {
  await W.save(E.A, 'bids', { id: 'b1', jobId: 'J1', amount: 48250, scope: 's', exclusions: 'x', docs: [] }); const h = link(E.pat, /New bid/), h2 = mint('b', 'b1', E.quinn, 'J1'); const b = W.sp('bids', 'b1'), see = async () => (await W.open(h)).page;
  yes(/New bid/.test(await see())); b.accepted = true; yes(/Selected/.test(await see())); b.crmAwardedAt = new Date().toISOString(); yes(/Awarded/.test(await see())); b.accepted = false; b.crmAwardedAt = ''; b.rejected = true; yes(/Not selected/.test(await see())); b.rejected = false; b.withdrawn = true; yes(/taken back/i.test(await see())); b.withdrawn = false; W.sp('jobs', 'J1').status = 'closed'; yes(/closed/i.test(await see())); W.sp('jobs', 'J1').status = 'open';
  T.sp_rows.splice(T.sp_rows.findIndex(x => x.key === 'bids/b1'), 1); const g = await W.open(h); eq(g.code, 404); yes(/taken back or removed/.test(g.page) && !/Please sign in/.test(g.page) && /\?bidjob=J1&amp;bidtab=bids/.test(g.page), g.page.slice(-500)); refused(await W.open(h2), 'other PM');
});
await t('an estimator whose sign-in address is another name for the mailbox: it opens for the estimator; two people behind one mailbox, or nobody on the staff list: today\'s link', async () => {
  const K = W.mod('_lib/mailcenter').SET_KEY, al = (a, m) => ({ address: a, kind: 'alias', mailbox: m }); KV[K] = { aliases: [al(E.eve, 'eve.est@grayco-cs.com')] }; await asked(); const h = W.button(W.mailTo('eve.est@grayco-cs.com')[0]); let g = await W.open(h); eq(g.code, 200, g.page.slice(-300)); eq((await W.press(h, { act: 'answer', text: ANS })).code, 200); eq(W.sp('questions', 'q1').answeredBy, 'Eve Estimator');
  KV[K] = { aliases: [al(E.eve, 'desk.two@grayco-cs.com'), al(E.quinn, 'desk.two@grayco-cs.com')] }; MAIL.length = 0; await W.ask(E.A, 'J1', 'q2', Q); yes(!/mail-open/.test(W.button(W.mailTo('desk.two@grayco-cs.com')[0])), 'two people');
  delete KV[K]; T.gc_staff.splice(T.gc_staff.findIndex(x => x.email === E.eve), 1); MAIL.length = 0; await W.ask(E.A, 'J1', 'q3', Q); W.mailTo(E.eve).forEach(m => yes(!/mail-open/.test(W.button(m)), 'not on the staff list'));
});
await t('after 14 days the button on the page goes to that very item in the CRM', async () => {
  await asked(); const h = link(E.pat); W.clock.forward(15 * 864e5); const g = await W.open(h); refused(g); yes(g.page.includes('https://crm.grayco-cs.com/?bidjob=J1&amp;bidtab=qa&amp;bidq=q1'), g.page.slice(-400)); yes(!/bidjob/.test((await W.open(h.slice(0, -2) + 'zz')).page), 'a made-up address');
});
await t('somebody who sees no prices: no price in the words either, and not the file with the price', async () => {
  await W.save(E.A, 'bids', { id: 'b1', jobId: 'J1', amount: 48250, scope: 'Hang 12,500 sf. Total $48,250 incl. tax, or 51,000.00 with paint', exclusions: 'Dumpster $900', docs: [] }); W.sp('bids', 'b1').docs = [{ name: 'Alpha price.pdf', fileRef: 'u_a/x/price.pdf' }]; KV.projects[0].apm = 'Sam Super';
  const g = await W.open(mint('b', 'b1', E.sam)); eq(g.code, 200); yes(!/48,250|51,000|\$ ?900|price\.pdf/.test(g.page), g.page.slice(-900)); yes(/12,500 sf/.test(g.page) && /Hang/.test(g.page)); const p = await W.open(mint('b', 'b1', E.pat)); yes(/48,250 incl/.test(p.page) && /price\.pdf/.test(p.page));
});
console.log('\nMAILOPEN fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
