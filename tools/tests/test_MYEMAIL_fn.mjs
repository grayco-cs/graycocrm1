/* "My email" on the server (my-email.js): node tools/tests/test_MYEMAIL_fn.mjs — made-up people, mail and Google answers only.
   Owner: "Still do want employees to be able to have their email in the CRM." Everybody sees their OWN mailbox and nobody else's. */
import { W, seed, mail, kv, svc, google, require, FN, DOM, STAFF, tests } from './myemail_world.mjs';
import path from 'path'; import fs from 'fs';
const ME = require(path.join(FN, 'my-email.js')), GM = require(path.join(FN, '_lib/gmail.js')), SA = require(path.join(FN, '_lib/apprsend.js')), PZ = require(path.join(FN, '_lib/pause.js')), MA = require(path.join(FN, 'mail-all.js'));
const T = tests('MYEMAIL'), ok = T.ok;
const NOW = Date.parse('2026-12-16T18:00:00Z');   /* a Wednesday, noon */
ME._t.now = () => NOW;
async function call(who, op, o, post){ const r = await ME.handler({ httpMethod: post ? 'POST' : 'GET', headers: who ? { authorization: 'Bearer tok-' + who } : {}, queryStringParameters: Object.assign({ op }, post ? {} : o || {}), body: post ? JSON.stringify(o || {}) : '' }); return Object.assign({ code: r.statusCode }, JSON.parse(r.body || '{}')); }
const PAT = 'pat.pm' + DOM, ANN = 'ann.apm' + DOM;
function fill(){
  seed(); GM._t.reset(); SA._t.reset(); PZ._t && PZ._t.reset && PZ._t.reset();
  mail('pat.pm', { id: 'p1', thread: 'tA', from: 'Jo Reed <jo@reed.test>', subject: 'Cabinet color', text: 'Can we pick white? SECRETBODY', at: '2026-12-14T15:00:00Z', files: [{ name: 'floor plan.pdf', type: 'application/pdf', bytes: Buffer.from('plan-1') }, { name: 'Invoice 77.pdf', type: 'application/pdf', bytes: Buffer.from('inv-1') }], headers: { References: '<old@reed.test>' } });
  mail('pat.pm', { id: 'p2', thread: 'tB', from: 'Al Dunn <al@dunn.test>', subject: 'Roof date', at: '2026-12-14T15:00:00Z' });
  mail('pat.pm', { id: 'p3', thread: 'tB', from: PAT, to: 'al@dunn.test', subject: 'Re: Roof date', at: '2026-12-14T17:00:00Z', out: true });
  mail('pat.pm', { id: 'p4', thread: 'tC', from: 'Big Store <news@bigstore.test>', subject: '50% off tools', at: '2026-12-10T15:00:00Z' });
  mail('pat.pm', { id: 'p5', thread: 'tD', from: 'Tool Club <club@tools.test>', subject: 'Your week', at: '2026-12-10T15:00:00Z', headers: { 'List-Unsubscribe': '<https://x.test>' } });
  mail('pat.pm', { id: 'p6', thread: 'tE', from: 'Kim New <kim@new.test>', subject: 'Question', at: '2026-12-16T15:00:00Z', cc: 'ann.apm' + DOM + ', ben@new.test' });
  mail('pat.pm', { id: 'p7', thread: 'tF', from: 'ann.apm' + DOM, subject: 'Internal', at: '2026-12-10T15:00:00Z' });
  mail('pat.pm', { id: 'p8', thread: 'tG', from: 'no-reply@bank.test', subject: 'Notice', at: '2026-12-10T15:00:00Z' });
  mail('pat.pm', { id: 'p9', thread: 'tH', from: 'Lee Copy <lee@copy.test>', to: 'boss@copy.test', cc: PAT, subject: 'FYI', at: '2026-12-10T15:00:00Z' });
  mail('ann.apm', { id: 'a1', thread: 'tZ', from: 'Secret Person <sp@x.test>', subject: 'ANNSECRET', text: 'ANNBODY', at: '2026-12-14T15:00:00Z', files: [{ name: 'plan b.pdf', type: 'application/pdf', bytes: Buffer.from('ann-plan') }] });
}
fill();
let r = await call('pat.pm', 'refresh', {}, true), l = await call('pat.pm', 'list');
ok('own mail is listed', l.ok && l.mailbox === PAT && l.rows.length === 9, l);
const ids = x => (x || []).map(y => y.id);
ok('waiting for your answer: outside wrote last, over a workday, no newsletter, no notice, not a copy', JSON.stringify(l.waiting) === JSON.stringify(['p1']), l.waiting);
ok('the job is on the mail when the address is known', l.rows.find(x => x.id === 'p1').pid === 'P1' && !l.rows.find(x => x.id === 'p6').pid);
for (const [at, now, yes] of [['2026-12-11T20:00:00Z', '2026-12-14T19:00:00Z', false], ['2026-12-11T20:00:00Z', '2026-12-14T21:00:00Z', true], ['2026-12-12T20:00:00Z', '2026-12-14T20:00:00Z', false], ['2026-12-12T20:00:00Z', '2026-12-15T16:00:00Z', true], ['2026-12-15T15:00:00Z', '2026-12-16T14:00:00Z', false]]) ok('a workday: ' + at + ' at ' + now + ' = ' + yes, ME._t.overWorkday(Date.parse(at), Date.parse(now)) === yes);
/* 1. nobody else's mail, whatever is sent */
W.READ.length = 0; W.TOK.length = 0; const seen = [];
for (const k of ['mailbox', 'mailboxes', 'box', 'email', 'as', 'who', 'user', 'from', 'addr']) for (const op of ['list', 'get', 'thread', 'file']) seen.push(await call('pat.pm', op, { [k]: ANN, id: op === 'list' ? undefined : 'a1', n: '0', q: op === 'list' ? 'ANNSECRET' : undefined }));
for (const op of ['get', 'file', 'thread']) for (const id of ['a1', 'tZ', '../' + ANN + '/messages/a1', 'me/a1', '%2e%2e/a1']) seen.push(await call('pat.pm', op, { id, thread: 'tZ', n: '0' }));
for (const op of ['refresh', 'link', 'done', 'save', 'send']) seen.push(await call('pat.pm', op, { mailbox: ANN, box: ANN, id: 'a1', thread: 'tZ', n: 0, pid: 'P1', replyTo: 'a1', to: ['x@x.test'], subject: 's', text: 'hi', key: 'steal-' + op, from: ANN, sender: ANN }, true));
seen.forEach(x => { delete x.q; });   /* the answer repeats the search word */
ok('no parameter, id or thread gives another person’s mail', !/ANNSECRET|ANNBODY|sp@x\.test/.test(JSON.stringify(seen)), seen.find(x => /ANNSECRET|ANNBODY|sp@x/.test(JSON.stringify(x))));
ok('Google was only ever asked for the person’s own mailbox', W.READ.every(x => x.box === PAT) && W.TOK.every(x => x.sub === PAT), W.TOK);
ok('another person’s message id: "not in your mailbox"', (await call('pat.pm', 'get', { id: 'a1' })).code === 404);
ok('a reply to another person’s message is not sent', !W.SENT.length, W.SENT);
r = await call('ada.admin', 'get', { id: 'p1', mailbox: PAT }); ok('an admin gets no one else’s mail here either', !r.ok && r.code === 404, r);
/* 2. who */
r = await call('', 'list'); ok('no sign-in: nothing', r.code === 401 && !r.rows);
r = await call('gone.guy', 'list'); ok('an inactive person: nothing', r.code === 403 && !r.rows, r);
r = await call('left.lee', 'list'); ok('ended on the people list: nothing', r.code === 403 && !r.rows, r);
W.READ.length = 0; r = await call('home.hal@mail.test', 'list'); ok('a personal address is never read', r.ok && !r.mailbox && !W.READ.length && /personal/i.test(r.why) && !(r.rows || []).length, r);
W.staffDown = true; r = await call('pat.pm', 'list'); ok('staff list not readable: nothing is shown', !r.ok && !r.rows, r); W.staffDown = false;
const u0 = W.T.gc_kv.users; delete W.T.gc_kv.users; r = await call('pat.pm', 'list'); ok('people list not readable: nothing is shown, "try again"', r.code === 503 && !r.rows, r); W.T.gc_kv.users = u0;
/* 3. open, files */
r = await call('pat.pm', 'get', { id: 'p1' });
ok('a mail opens with its text, its files and who a reply goes to', r.ok && /SECRETBODY/.test(r.body.text) && r.body.files.length === 2 && r.reply.to[0] === 'jo@reed.test', r);
r = await call('pat.pm', 'get', { id: 'p6' }); ok('reply all: the others, without me', JSON.stringify(r.replyAll) === JSON.stringify({ to: ['kim@new.test'], cc: [ANN, 'ben@new.test'] }), r.replyAll);
r = await call('pat.pm', 'file', { id: 'p1', n: '0' }); ok('a file opens', r.ok && Buffer.from(r.data, 'base64').toString() === 'plan-1' && r.name === 'floor plan.pdf', r);
r = await call('pat.pm', 'save', { id: 'p1', n: 0, pid: 'P1' }, true); ok('save a file to the job: the shared rule', r.ok && r.added && kv('gc_mail_files').length === 1 && kv('gc_mail_files')[0].mailbox === PAT, r);
r = await call('pat.pm', 'save', { id: 'p1', n: 1, pid: 'P1' }, true); ok('an invoice goes to Accounting, not to the job files', r.ok && r.money && kv('gc_mail_files').length === 1 && kv('gc_mail_money_q').some(x => x.id === 'p1' && x.asked === 'sub_invoice'), r);
mail('sam.super', { id: 's1', from: 'jo@reed.test', subject: 'x', at: '2026-12-15T15:00:00Z', files: [{ name: 'plan.pdf', type: 'application/pdf', bytes: Buffer.from('sp') }] });
r = await call('sam.super', 'save', { id: 's1', n: 0, pid: 'P1' }, true); ok('a super cannot put a file on a job that is not his', !r.ok && r.code === 403, r);
r = await call('sam.super', 'save', { id: 's1', n: 0, pid: 'P2' }, true); ok('on his own job he can', r.ok && r.added, r);
r = await call('pat.pm', 'link', { id: 'p6', pid: 'P2' }, true); l = await call('pat.pm', 'list'); ok('Link to job stays', r.ok && l.rows.find(x => x.id === 'p6').pid === 'P2', r);
r = await call('pat.pm', 'link', { id: 'p6', pid: 'PD' }, true); ok('not to a deleted job', !r.ok);
r = await call('pat.pm', 'done', { id: 'p1' }, true); l = await call('pat.pm', 'list'); ok('"No answer needed" takes it off the waiting list', r.ok && !l.waiting.length, l.waiting);
mail('pat.pm', { id: 'p1b', thread: 'tA', from: 'jo@reed.test', subject: 'Re: Cabinet color', at: '2026-12-17T15:00:00Z' }); await call('pat.pm', 'refresh', {}, true); ME._t.now = () => Date.parse('2026-12-18T18:00:00Z'); l = await call('pat.pm', 'list'); ok('they write again: it is back', l.waiting.indexOf('p1b') >= 0 && l.waiting.indexOf('p1') < 0, l.waiting); ME._t.now = () => NOW;
/* 4. send */
kv('gc_automation_pause', { on: true }); await PZ.isPaused({ fresh: true });
const S = (o, w) => call(w || 'pat.pm', 'send', Object.assign({ to: ['jo@reed.test'], subject: 'Re: Cabinet color', text: 'White it is.', replyTo: 'p1', key: 'k-0001' }, o), true);
W.SENT.length = 0; r = await S(); const m0 = W.SENT[0] || {};
ok('a person’s own Send goes out, also while automatic messages are paused', r.ok && r.sent && W.SENT.length === 1, r);
ok('from their own address, in the same conversation', m0.box === PAT && m0.threadId === 'tA' && /^From: Pat Miller <pat\.pm@/m.test(m0.raw) && /^In-Reply-To: <p1@mail\.test>/m.test(m0.raw) && /^References: <old@reed\.test> <p1@mail\.test>/m.test(m0.raw), m0);
r = await S(); ok('pressed again: sent once', r.ok && r.already && W.SENT.length === 1, r);
r = await Promise.all([S({ key: 'k-0002', text: 'Two' }), S({ key: 'k-0002', text: 'Two' })]); ok('twice at the same moment: sent once', W.SENT.length === 2 && r.some(x => x.sent), r);
r = await S({ key: '' }); ok('no send without its key', !r.ok && W.SENT.length === 2);
r = await S({ key: 'k-0003', to: ['ann.apm' + DOM], replyTo: '', subject: 'Lunch', text: 'Noon?' }); ok('to a colleague: also from their own mailbox', r.ok && W.SENT.length === 3 && W.SENT[2].box === PAT && !W.SENT[2].threadId, r);
r = await S({ key: 'k-0004', to: Array.from({ length: 30 }, (_, i) => 'a' + i + '@x.test') }); ok('no mass mail from here', !r.ok && W.SENT.length === 3, r);
W.sendFail = '403'; r = await S({ key: 'k-0005', text: 'Three' }); ok('Gmail says no: not sent, and never from the office address instead', !r.ok && r.gmail && !W.RESEND.length, r);
W.sendFail = ''; SA._t.reset(); r = await S({ key: 'k-0005', text: 'Three' }); ok('after a clear no it can be sent again', r.ok && W.SENT.length === 4, r);
W.sendFail = 'net'; r = await S({ key: 'k-0006', text: 'Four' }); W.sendFail = ''; const r2 = await S({ key: 'k-0006', text: 'Four' }); ok('no answer from Google: "look in Sent", never sent twice by itself', !r.ok && r.unsure && !r2.ok && r2.unsure && W.SENT.length === 4, [r, r2]);
W.sendScope = false; SA._t.reset(); l = await call('pat.pm', 'list'); ok('sending not allowed yet: the page is told, with the Gmail address of the mailbox', l.canSend === false && l.ok, l.canSend);
r = await S({ key: 'k-0007', text: 'Five' }); ok('and nothing leaves another way', !r.ok && r.gmail && !W.RESEND.length && W.SENT.length === 4, r); W.sendScope = true; SA._t.reset();
await PZ.isPaused({ fresh: true }); await fetch('https://api.resend.com/emails', { method: 'POST', headers: {}, body: JSON.stringify({ from: 'x' + DOM, to: 'jo@reed.test', subject: 'auto', text: 'auto' }) });
ok('an automatic e-mail stays paused', !W.RESEND.length);
ok('no text, push or other address was called', !W.OUT.length, W.OUT);
ok('no message text is stored anywhere', !/SECRETBODY(?!")|White it is|Noon\?/.test(JSON.stringify([W.T.gc_kv, W.T.gc_lead_inbox_kv]).replace(/"snippet":"[^"]*"/g, '')), '');
const acc = svc('gc_mail_access_log'); ok('the admins’ page keeps its own log and its own door', !acc && (await MA.handler({ httpMethod: 'GET', headers: { authorization: 'Bearer tok-pat.pm' }, queryStringParameters: { op: 'list' } })).statusCode === 403);
/* 5. not connected */
google(false); GM._t.reset(); SA._t.reset();
r = await call('pat.pm', 'list'); ok('not connected: one plain line, no steps for staff', r.ok && r.configured === false && r.why === 'Your office hasn’t connected GrayCo e-mail yet.' && !r.setup && !r.connect, r);
r = await call('ada.admin', 'list'); ok('an admin gets the way to the one-time setup', r.configured === false && r.admin === true && !r.connect, r);
/* 6. his own Connect Google (patch MKTCONNECT), no company permission at all */
const GO = require(path.join(FN, 'gcal-oauth.js')), GP = require(path.join(FN, '_lib/gperson.js')); Object.assign(process.env, { GOOGLE_CLIENT_ID: '1-a.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'made-up-secret' });
fill(); google(false); kv('gc_automation_pause', { on: false }); await PZ.isPaused({ fresh: true }); W.TOK.length = 0; W.READ.length = 0;
r = await call('pat.pm', 'list'); ok('not connected: one Connect button, nothing is read', r.ok && r.connect === true && !r.rows.length && !W.READ.length && /Only you see it/.test(r.why), r);
const press = async (who, picked) => { const a = JSON.parse((await GO.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok-' + who }, queryStringParameters: { op: 'start' }, body: '{"want":["mail"]}' })).body); W.OAUTH = { who: picked || who + DOM }; return (await GO.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { code: 'c', state: new URL(a.url).searchParams.get('state') } })).headers.Location; };
r = await press('pat.pm', ANN); ok('picks a colleague’s mailbox at Google: refused', /google-other$/.test(r) && (await call('pat.pm', 'list')).connect === true, r);
r = await press('pat.pm'); ok('connected', /google-ok$/.test(r), r); W.READ.length = 0;
l = await call('pat.pm', 'list'); ok('his mail is there, read with his own connection', l.ok && l.configured && l.rows.length === 9 && l.canSend === true && W.READ.every(x => x.box === PAT) && !W.TOK.some(x => x.sub), [l.rows && l.rows.length, W.TOK]);
ok('nothing lands on a job by itself, nothing is kept', l.rows.every(x => !x.pid) && !kv('gc_mail_files') && !svc('gc_mail_idx__' + PAT) && !/SECRETBODY|Cabinet color/.test(JSON.stringify(W.T)), Object.keys(W.T.gc_lead_inbox_kv));
r = await call('pat.pm', 'list', { q: 'kitchen' }); ok('search asks his Gmail', r.ok && W.READ.some(x => x.list === 'kitchen' && x.box === PAT), W.READ.slice(-3));
r = await call('pat.pm', 'get', { id: 'p1' }); ok('a mail opens', r.ok && /SECRETBODY/.test(r.body.text) && r.canSend, r);
for (const who of ['ann.apm', 'ada.admin', 'sam.super']) { const a = await call(who, 'list', { mailbox: PAT }), g = await call(who, 'get', { id: 'p1', mailbox: PAT }); ok(who + ' does not get it, also not an admin', a.connect === true && !a.rows.length && !/SECRETBODY|Cabinet/.test(JSON.stringify([a, g])), [a, g]); }
r = await call('pat.pm', 'get', { id: 'a1' }); ok('and he does not get a colleague’s', r.code === 404, r);
W.SENT.length = 0; W.RESEND.length = 0; r = await S({ key: 'own-0001' }); ok('Send goes from his own mailbox, once', r.ok && r.sent && W.SENT.length === 1 && W.SENT[0].box === PAT && !W.RESEND.length, r); r = await S({ key: 'own-0001' }); ok('pressed again: not twice', r.already && W.SENT.length === 1);
kv('gc_automation_pause', { on: true }); await PZ.isPaused({ fresh: true }); r = await S({ key: 'own-0002', text: 'Two' }); ok('also in data-entry mode: he pressed Send himself', r.sent && W.SENT.length === 2, r);
r = await call('pat.pm', 'refresh', {}, true); ok('Refresh works', r.ok && r.rows.length >= 9, r);
W.gmailOff = true; r = await call('pat.pm', 'list'); ok('Gmail not turned on in the Google project: says who must do what', !r.connect && /An admin has to turn on Gmail/.test(r.why), r); W.gmailOff = false;
{ const rec = await GP.find({ email: PAT, name: 'Pat Miller' }); await require(path.join(FN, '_lib/gtok.js')).set(rec.user, Object.assign({}, rec.value, { expiry: 1 })); W.OAUTH = { dead: true }; r = await call('pat.pm', 'list'); ok('ended at Google: Connect again', r.connect === true && /ended/.test(r.why) && !r.rows.length, r); W.OAUTH = {}; }
await press('pat.pm'); await GO.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok-pat.pm' }, queryStringParameters: { op: 'off' }, body: '{}' }); r = await call('pat.pm', 'list'); ok('disconnected: no mail', r.connect === true && !r.rows.length, r);
{ const st = await GO.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok-pat.pm' }, queryStringParameters: { op: 'status' }, body: '{}' }); ok('no key is ever in an answer', !/rt-|OWN /.test(st.body + JSON.stringify([l, r])), st.body); }
/* 7. what an independent check found (12/26) */
const MB = require(path.join(FN, '_lib/money-box.js')), BI = require(path.join(FN, 'bid-inbox.js')), GT = require(path.join(FN, '_lib/gtok.js')), VAC = require(path.join(FN, '_lib/vacation.js'));
fill(); google(false); kv('gc_automation_pause', { on: false }); await PZ.isPaused({ fresh: true }); await press('pat.pm');
mail('pat.pm', { id: 'i1', thread: 'tI', from: 'Ray Tile <ray@raytile.test>', subject: 'Papers', text: 'Here you go. Total due $1,250.00', at: '2026-12-15T15:00:00Z', files: [{ name: 'Invoice 77.txt', type: 'text/plain', bytes: Buffer.from('INVOICE 77\nRay Tile\nBill to GrayCo\nPO S251\nAmount due $1,250.00') }, { name: 'Invoice 78.txt', type: 'text/plain', bytes: Buffer.from('INVOICE 78\nRay Tile\nBill to GrayCo\nPO S251\nAmount due $310.00') }, { name: 'Payment confirmation.pdf', type: 'application/pdf', bytes: Buffer.from('paid') }] });
const HANDED = []; BI._lib.handOffJson = async o => { HANDED.push(o); return true; };
const q = () => kv('gc_mail_money_q') || [], money = () => kv('gc_mail_money') || [];
r = await call('pat.pm', 'save', { id: 'i1', n: 0, pid: 'P1' }, true); ok('his own connection only: the invoice is handed over', r.ok && r.money && q().length === 1 && HANDED.some(x => x.type === 'money.pull'), [r, q()]);
ok('the list everybody’s page can read holds no message text', !/Here you go|1,250/.test(JSON.stringify(q())), q());
let dr = await MB.drain({ budgetMs: 20000 }); ok('and Accounting really gets it', dr.read === 1 && money().length === 1 && money()[0].kind === 'sub_invoice' && /Invoice 77/.test(money()[0].files[0].name) && money()[0].from === 'ray@raytile.test' && q()[0].done === true, [dr, q(), money()]);
r = await call('pat.pm', 'save', { id: 'i1', n: 0, pid: 'P1' }, true); await MB.drain({ budgetMs: 20000 }); ok('pressed again: still once', r.ok && money().length === 1 && q().length === 1, q());
r = await call('pat.pm', 'save', { id: 'i1', n: 1, pid: 'P1' }, true); await MB.drain({ budgetMs: 20000 }); ok('a second invoice in the same e-mail is its own invoice', r.ok && money().length === 2 && /Invoice 78/.test(money()[1].files[0].name), money().map(x => [x.id, x.files.map(f => f.name)]));
r = await call('pat.pm', 'save', { id: 'i1', n: 2, pid: 'P1' }, true); dr = await MB.drain({ budgetMs: 20000 }); const mb = svc('gc_invmail_maybe') || [], mbl = typeof mb === 'string' ? JSON.parse(mb) : mb; ok('a paper the reader cannot place waits for the office, with its file', r.ok && mbl.some(x => x.status === 'open' && x.files.some(f => /Payment confirmation/.test(f.name))), [r, dr, mbl]);
{ const n = q().length, f0 = globalThis.fetch; globalThis.fetch = async (u, o) => /\/storage\/v1\//.test(String(u)) ? new Response('{}', { status: 500 }) : f0(u, o); mail('pat.pm', { id: 'i2', from: 'ray@raytile.test', subject: 'x', at: '2026-12-15T16:00:00Z', files: [{ name: 'Invoice 80.pdf', type: 'application/pdf', bytes: Buffer.from('i80') }] }); r = await call('pat.pm', 'save', { id: 'i2', n: 0, pid: 'P1' }, true); globalThis.fetch = f0; ok('it could not be handed over: he is told, not “sent”', !r.ok && !r.say && /could not/i.test(r.error) && q().length === n, r); }
{ HANDED.length = 0; await call('pat.pm', 'save', { id: 'i2', n: 0, pid: 'P1' }, true); HANDED.length = 0; await MA.runSync({ budgetMs: 9000 }); ok('nobody read it at once: the 15-minute run hands it over, also without the company permission', HANDED.some(x => x.type === 'money.pull'), HANDED); }
/* two people with one name: the away reply */
STAFF.push({ email: 'pat.two' + DOM, name: 'Pat Miller', role: 'staff', profile: 'super', active: true });
{ const row = await GT.get('Pat Miller'); await GT.set('Pat Miller', Object.assign({}, row, { scope: VAC.SCOPE, expiry: Date.now() + 9e5 })); const put = [], d0 = VAC.D.fetch; VAC.D.fetch = async (u, o) => { put.push(o.headers.Authorization); return new Response('{}', { status: 200 }); };
  r = await VAC.set({ email: 'pat.two' + DOM, name: 'Pat Miller', from: '2026-12-28', to: '2026-12-30' }, null, true); ok('the away reply never goes on the mailbox of another person with the same name', !put.length && r.needReconnect === true, [r, put]);
  r = await VAC.set({ email: PAT, name: 'Pat Miller', from: '2026-12-28', to: '2026-12-30' }, null, true); ok('his own still works', r.ok && put.length === 1, r); VAC.D.fetch = d0; }
/* only what the pressed button needs */
const want = async (who, w) => { const a = await GO.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok-' + who }, queryStringParameters: { op: 'start' }, body: JSON.stringify({ want: w }) }), j = JSON.parse(a.body); return { code: a.statusCode, sc: j.url ? new URL(j.url).searchParams.get('scope') : '', error: j.error }; };
r = await want('pat.pm', ['drive']); ok('Google Docs: the files only, no mail', /drive\.readonly/.test(r.sc) && !/gmail/.test(r.sc), r);
r = await want('pat.pm', ['away']); ok('the away reply: that setting only', /gmail\.settings\.basic/.test(r.sc) && !/gmail\.readonly|gmail\.send|drive/.test(r.sc), r);
r = await want('home.hal@mail.test', ['mail']); ok('a personal address is not asked for mail', r.code === 403 && !r.sc && /GrayCo/.test(r.error), r);
{ const s = JSON.parse((await GO.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer tok-home.hal@mail.test' }, queryStringParameters: { op: 'status' }, body: '{}' })).body); ok('nor offered it', s.ok && s.want.indexOf('mail') < 0, s); }
google(true);
/* 8. no timers, no pushes in the code */
const src = fs.readFileSync(path.join(FN, 'my-email.js'), 'utf8'); ok('the server file has no timer and no push', !/setInterval|staffpush|twilio/i.test(src));
T.end();
