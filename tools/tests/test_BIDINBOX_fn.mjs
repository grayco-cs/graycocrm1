// test_BIDINBOX_fn.mjs [repo] — patch BIDINBOX (owner 12/28): the "Resend invites — apology" notice can be deleted for good, and 💬 Messages:
// every question, message and plan request on every bid job, answered in one place. The real functions, made-up people, nothing leaves the machine.
import path from 'path'; import { createRequire } from 'module';
import * as B from './bidinbox_world.mjs';
const { W, ADM, ADM2, OFF, EST, PM, OTHERPM, MKT, S1, S2, SUP, ago } = B, { rowData, rowsOf, putRow, DB } = W;
const BUILD = path.resolve(process.argv[2] || '.'), require = createRequire(import.meta.url), F = B.world(BUILD), go = (e, b) => B.call(F, e, b);
let n = 0, bad = 0; const ok = (t, c, i) => { c ? n++ : bad++; console.log((c ? 'PASS ' : 'FAIL ') + t + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 500))); };
const box = (e, b) => go(e, Object.assign({ action: 'bid-inbox' }, b)), load = async (e, keys) => ((await go(e, { action: 'load', keys })).d.data) || {};
let C = null; try { C = require(path.join(BUILD, 'bidinbox-core.js')); } catch (e) { ok('the list\'s rules are there', false, e.message); C = { entries: () => [], waiting: () => [], sheets: () => [], plansFor: () => [] }; }
const KEYS = ['users', 'jobs', 'questions', 'messages', 'planreqs', 'bidinbox'], list = async e => { const d = await load(e, KEYS); return { d, l: d.bidinbox ? C.entries(Object.assign({}, d, { box: d.bidinbox })) : [] }; };
const wait = r => C.waiting(r.l).map(x => x.key);

/* 1 the notice */
const ap = (e, op) => go(e, { action: 'apology-invites', op });
let r = await ap(ADM, 'list'); ok('1a the notice shows today (people invited in the last 7 days)', r.d.waiting === 4, r.d);
const before = JSON.stringify(rowsOf('invites').map(x => x.data));
r = await ap(OFF, 'delete'); ok('1b only an Admin deletes it', r.status === 403, r);
r = await ap(ADM, 'delete'); ok('1c ✕ Delete this notice → gone', r.status === 200 && r.d.deleted === true && !r.d.waiting, r);
r = await ap(ADM2, 'list'); ok('1d gone for the other Admin too', r.d.deleted === true && r.d.waiting === 0 && !(r.d.people || []).length, r.d);
putRow('invites', 'i9', { id: 'i9', jobId: 'J1', email: 'new@demosub.test', token: 'tokn', createdAt: ago(0) }, { job_id: 'J1', email: 'new@demosub.test' });
r = await ap(ADM2, 'list'); ok('1e a new invite does not bring it back', r.d.deleted === true && r.d.waiting === 0, r.d);
r = await ap(ADM2, 'send'); ok('1f nothing is sent by it, nor after it (an old page left open)', !r.d.sent && !r.d.queued && !rowsOf('apology').some(x => /^ap_/.test(x.id)), [r.d, rowsOf('apology').map(x => x.id)]);
{ const x = rowData('apology/notice_off'); ok('1g who and when are kept; no invite was changed', x && x.by === ADM && !!x.at && JSON.stringify(rowsOf('invites').filter(y => y.id !== 'i9').map(y => y.data)) === before, x); }
r = await ap(ADM, 'undo'); ok('1h Undo brings it back', r.d.ok && !r.d.deleted && r.d.waiting === 5, r.d); await ap(ADM, 'delete');

/* 2 who sees what */
let A = await list(ADM); const ALL = ['q:q2', 'm:J4|u3', 'p:pr1', 'm:J1|u1', 'm:J3|u2', 'q:q1', 'q:q3'];
ok('2a an Admin: every unanswered question, message and plan request, newest on top, the closed job\'s too', JSON.stringify(wait(A)) === JSON.stringify(ALL), wait(A));
for (const e of [OFF, EST]) ok('2b ' + (e === OFF ? 'the office' : 'an estimator') + ': the same', JSON.stringify(wait(await list(e))) === JSON.stringify(ALL));
ok('2c the job\'s PM: his job only', JSON.stringify(wait(await list(PM))) === JSON.stringify(['q:q2', 'm:J1|u1', 'q:q1']), wait(await list(PM)));
ok('2d the PM of another job: none of them', (await list(OTHERPM)).l.length === 0 && !!(await list(OTHERPM)).d.bidinbox);
ok('2e marketing (looks only): no Messages', (await list(MKT)).d.bidinbox == null);
for (const e of [S1, SUP]) { const d = await load(e, KEYS); ok('2f ' + (e === S1 ? 'a sub' : 'a supplier') + ' never gets the list', d.bidinbox == null && (await box(e, { op: 'off', k: 'q:q1' })).status === 403 && (await box(e, { op: 'job', jobId: 'J1' })).status === 403 && (await box(e, { op: 'answer', id: 'q1', text: 'x' })).status === 403); }
{ const e = A.l.find(x => x.key === 'm:J1|u1'); ok('2g one line for the sub\'s talk on a job: the open message, the earlier back-and-forth under it, never another sub', e && e.text === 'Thanks. Can we get in on Saturday to measure?' && e.earlier.some(h => /behind the building/.test(h.text) && h.us) && e.earlier.some(h => /No bond/.test(h.text)) && !JSON.stringify(e).includes('Drywall'), e); }
ok('2h opening the list alone changes nothing', JSON.stringify(rowData('messages/m3').readBy) === '["u1"]' && !rowData('questions/q1').answer);

/* 3 a question */
r = await box(ADM, { op: 'answer', id: 'q1', text: 'Painted, both sides.' });
ok('3a Answer them: private, by name, saved', r.d.ok && rowData('questions/q1').answer === 'Painted, both sides.' && rowData('questions/q1').visibility === 'private' && rowData('questions/q1').answeredBy === 'Demo Owner' && !rowData('questions/q1').num, r.d);
{ const a = (await load(S1, ['questions'])).questions, b = (await load(S2, ['questions'])).questions; ok('3b the sub who asked sees it; the other sub does not', a.some(x => x.id === 'q1' && x.answer) && !b.some(x => x.id === 'q1')); }
r = await box(OFF, { op: 'answer', id: 'q1', text: 'Left bare.', all: true });
ok('3c a colleague answers the same one: told who and what, nothing replaced', r.status === 409 && r.d.answered.by === 'Demo Owner' && r.d.answered.text === 'Painted, both sides.' && rowData('questions/q1').answer === 'Painted, both sides.', r);
r = await box(ADM, { op: 'answer', id: 'q1', text: 'Painted, both sides.' }); ok('3d the same tap twice is one answer', r.d.ok && r.d.already === true, r.d);
r = await box(EST, { op: 'answer', id: 'q2', text: 'The north side.', all: true });
ok('3e Answer everyone bidding: numbered, waits for the approval before the e-mail, as before', r.d.ok && rowData('questions/q2').visibility === 'public' && rowData('questions/q2').num === 1 && rowData('questions/q2').noticeStatus === 'waiting', rowData('questions/q2'));
{ const b = (await load(S1, ['questions'])).questions.find(x => x.id === 'q2'); ok('3f every bidder sees it without who asked', b && b.answer === 'The north side.' && !b.userId && !JSON.stringify(b).includes('Bo Board') && !JSON.stringify(b).includes('Drywall LLC'), b); }
r = await box(EST, { op: 'answer', id: 'q2', approve: true }); ok('3g Approve & e-mail all bidders: the same step as before', r.d.ok && rowData('questions/q2').noticeStatus === 'sent');
r = await box(OTHERPM, { op: 'answer', id: 'q3', text: 'x' }); ok('3h the PM of another job cannot answer', r.status === 403 && !rowData('questions/q3').answer, r);
ok('3i an empty answer is not sent', (await box(ADM, { op: 'answer', id: 'q3', text: '  ' })).status === 400);

/* 4 a message */
const mid = 'msg_test00000001', n0 = rowsOf('messages').length;
r = await box(PM, { op: 'message', id: 'm3', mid, text: 'Saturday works, 9 AM.' });
ok('4a the job\'s PM sends an answer: that sub gets it', r.d.ok && rowData('messages/' + mid).recipientSubId === 'u1' && (await load(S1, ['messages'])).messages.some(x => x.id === mid) && !(await load(S2, ['messages'])).messages.some(x => x.id === mid), r);
r = await box(PM, { op: 'message', id: 'm3', mid, text: 'Saturday works, 9 AM.' }); ok('4b sent again after a bad signal: still one message', r.d.ok && rowsOf('messages').length === n0 + 1);
r = await box(OFF, { op: 'message', id: 'm3', mid: 'msg_test00000002', text: 'No, Monday.' }); ok('4c a colleague is told it was answered, by whom and what', r.status === 409 && r.d.answered.by === 'Demo PM' && /Saturday works/.test(r.d.answered.text) && rowsOf('messages').length === n0 + 1, r);
r = await box(OFF, { op: 'message', id: 'm3', mid: 'msg_test00000002', text: 'Bring a badge.', also: true }); ok('4d … and can still send theirs too', r.d.ok && rowsOf('messages').length === n0 + 2);
B.PORTAL.rows.push({ project_id: 'P9', party: 's:SB1', author: 'Demo Second', text: 'Yes, ten feet.', created_at: ago(1) }, { project_id: 'P9', party: 's:SB9', author: 'Demo Second', text: 'Other sub.', created_at: ago(1) });
{ const n0 = Date.now; Date.now = () => n0() + 61e3; A = await list(ADM); Date.now = n0; }   /* a minute later (the page reads its lists every minute) */ { const e = A.l.find(x => x.key === 'm:J3|u2'); ok('4e answered on the CRM job\'s messages: it does not wait here any more', e && !e.waiting && e.answer.by === 'Demo Second' && e.answer.text === 'Yes, ten feet.', e); }

/* 4b two people in the same instant; a second message; the words of whoever was second */
const ask = (id, x) => putRow('questions', id, Object.assign({ id, jobId: 'J1', userId: 'u1', userName: 'Ann Painter', userCompany: 'Demo Paint Co', body: 'Same instant ' + id, attachments: [], at: ago(1), answer: '', visibility: 'private' }, x || {}), { job_id: 'J1', user_id: 'u1' });
for (const all of [false, true]) { const id = 'qx' + (all ? 2 : 1); ask(id);
  const l = await Promise.all([[ADM, 'Gray.'], [OFF, 'White.'], [PM, 'Beige.']].map(([e, text]) => box(e, { op: 'answer', id, text, all }))), won = l.filter(x => x.status === 200), lost = l.filter(x => x.status === 409), kept = rowData('questions/' + id).answer;
  ok('4g three people answer one question in the same instant' + (all ? ' (everyone bidding)' : '') + ': one is saved, the others are told whose it is', won.length === 1 && won[0].d.record.answer === kept && lost.length === 2 && lost.every(x => x.d.answered && x.d.answered.text === kept), l.map(x => [x.status, x.d.answered || x.d.error || x.d.record.answer]).concat([kept])); }
{ putRow('messages', 'mx1', { id: 'mx1', jobId: 'J1', senderId: 'u2', senderName: 'Bo Board', senderCompany: 'Demo Drywall LLC', senderRole: 'sub', recipientSubId: null, body: 'Is there a lift?', at: ago(1), readBy: [] }, { job_id: 'J1', user_id: 'u2' });
  const l = await Promise.all([[ADM, 'Yes, a lift.'], [OFF, 'No lift.']].map(([e, text], i) => box(e, { op: 'message', id: 'mx1', mid: 'msg_instant000' + i, text })));
  ok('4h … a message: one goes, the other is told', l.filter(x => x.status === 200).length === 1 && l.filter(x => x.status === 409 && x.d.answered).length === 1 && rowsOf('messages').filter(x => /lift\.$/.test(x.data.body)).length === 1, l);
  const two = await Promise.all([0, 1].map(() => box(ADM, { op: 'message', id: 'mx1', mid: 'msg_doubletap01', text: 'Bring your own.', also: true }))); ok('4i … the same tap twice in the same instant is one message', two.every(x => x.status === 200) && rowsOf('messages').filter(x => x.data.body === 'Bring your own.').length === 1, two);
  const e = (await list(ADM)).l.find(x => x.key === 'm:J1|u2'); ok('4j a second message to them shows too, after the first', e && /lift/.test(e.answer.text) && e.more && e.more.length === 1 && e.more[0].text === 'Bring your own.' && e.more[0].by === 'Demo Owner', e); }
{ ask('qx3'); putRow('messages', 'mx2', { id: 'mx2', jobId: 'J1', senderId: 'u1', senderName: 'Ann Painter', senderCompany: 'Demo Paint Co', senderRole: 'sub', recipientSubId: null, body: 'Who has the key?', at: new Date(Date.now() + 5).toISOString(), readBy: [] }, { job_id: 'J1', user_id: 'u1' });
  await new Promise(z => setTimeout(z, 20)); await box(OFF, { op: 'answer', id: 'qx3', text: 'Satin.' }); r = await box(ADM, { op: 'message', of: 'question', id: 'qx3', mid: 'msg_latewords01', text: 'And two coats on the trim.' });
  const x = rowData('messages/msg_latewords01'), L = (await list(ADM)).l, e = L.find(y => y.key === 'q:qx3'), m = L.find(y => y.key === 'm:J1|u1');
  ok('4k his words when a colleague was first: they go to that sub as a message and show on that question; the answer stays', r.d.ok && x.recipientSubId === 'u1' && rowData('questions/qx3').answer === 'Satin.' && e.more && e.more.length === 1 && e.more[0].text === 'And two coats on the trim.', [r, e]);
  ok('4l … and do not count as the answer to something else that sub wrote', m && m.waiting && m.text === 'Who has the key?', m);
  ok('4m … not by the PM of another job, not by a sub', (await box(OTHERPM, { op: 'message', of: 'question', id: 'qx3', mid: 'msg_latewords02', text: 'x' })).status === 403 && (await box(S2, { op: 'message', of: 'question', id: 'qx3', mid: 'msg_latewords03', text: 'x' })).status === 403);
  await box(ADM, { op: 'message', id: 'mx2', mid: 'msg_latewords04', text: 'The front desk.' }); }
{ ask('qx4'); putRow('bidinboxnow', 'answer_qx4', { id: 'answer_qx4', token: 'old', until: Date.now() - 1, by: OFF }); r = await box(ADM, { op: 'answer', id: 'qx4', text: 'Yes.' }); ok('4n a turn that was never given back does not block', r.d.ok && rowData('questions/qx4').answer === 'Yes.', r);
  ask('qx5'); putRow('bidinboxnow', 'answer_qx5', { id: 'answer_qx5', token: 'now', until: Date.now() + 20e3, by: OFF }); r = await box(ADM, { op: 'answer', id: 'qx5', text: 'Yes.' }); ok('4o somebody is at it right now: says so plainly, nothing saved', r.status === 409 && /right now/.test(r.d.error) && !rowData('questions/qx5').answer, r); rowData('bidinboxnow/answer_qx5').until = 0; await box(ADM, { op: 'answer', id: 'qx5', text: 'Yes.' }); }

/* 5 a plan request */
r = await box(ADM, { op: 'planreq', id: 'pr1', act: 'reply', text: 'The door schedule is on A-601.' }); ok('5a a plan request answered', r.d.ok && rowData('planreqs/pr1').status === 'closed' && rowData('planreqs/pr1').reply === 'The door schedule is on A-601.', r);
r = await box(ADM, { op: 'planreq', id: 'pr1', act: 'reply', text: 'The door schedule is on A-601.' }); ok('5b twice = once', r.d.already === true && rowsOf('messages').filter(x => /door schedule is on/.test(x.data.body)).length === 1, r.d);
r = await box(OFF, { op: 'planreq', id: 'pr1', act: 'sent' }); ok('5c a colleague is told', r.status === 409 && r.d.answered.by === 'Demo Owner', r);

/* 6 no answer needed */
const m6 = JSON.stringify(rowData('messages/m6'));
r = await box(ADM, { op: 'off', k: 'm:m6' }); A = await list(OFF); ok('6a No answer needed: away for everybody, who and when kept, the message itself unchanged', r.d.ok && !wait(A).includes('m:J4|u3') && A.l.find(x => x.key === 'm:J4|u3').off.by === 'Demo Owner' && JSON.stringify(rowData('messages/m6')) === m6, r);
r = await box(OTHERPM, { op: 'off', k: 'q:q3' }); ok('6b not by the PM of another job', r.status === 403);
r = await box(OFF, { op: 'on', k: 'm:m6' }); ok('6c it can be brought back', wait(await list(ADM)).includes('m:J4|u3'));
await box(OFF, { op: 'off', k: 'm:m6' }); await box(ADM, { op: 'off', k: 'q:q3' }); ok('6d the number can reach zero', wait(await list(ADM)).length === 0, wait(await list(ADM)));
putRow('messages', 'm7', { id: 'm7', jobId: 'J4', senderId: 'u3', senderName: 'Cy Supply', senderCompany: 'Demo Supply House', senderRole: 'sub', recipientSubId: null, body: 'One more: left or right hand?', at: ago(0), readBy: ['u3'] }, { job_id: 'J4', user_id: 'u3' });
ok('6e a new message from the same person waits again', wait(await list(ADM)).join() === 'm:J4|u3');

/* 7 the project next to a message */
r = await box(ADM, { op: 'job', jobId: 'J1', subId: 'u1', text: 'Is the stair wall on A-101 painted?' });
ok('7a name, address, due, questions due, site walk', r.d.job && r.d.job.title === 'Demo Clinic Remodel' && /100 Demo St/.test(r.d.job.address) && !!r.d.job.due && r.d.job.dueTime === '14:00' && !!r.d.job.questionsDue && r.d.job.siteWalk.mandatory === true, r.d);
ok('7b the scope of that sub\'s trade only', r.d.scopes && r.d.scopes.length === 1 && /two coats/.test(r.d.scopes[0].text), r.d.scopes);
ok('7c the plans, the sheet the question names first', r.d.plans && r.d.plans.length === 3 && r.d.first.length === 1 && /A_101/.test(r.d.first[0]) && /^https:/.test(r.d.plans[0].url), r.d);
ok('7d nothing about another sub', !/Demo Drywall|Bo Board|demodrywall/.test(JSON.stringify(r.d)));
ok('7e a sheet that is not there is never guessed', C.plansFor('see A-999 and room 101', [{ name: 'A-101 First Floor.pdf' }]).length === 0 && C.plansFor('what about A101?', [{ name: 'A-101 First Floor.pdf' }]).length === 1);
putRow('planscope', 'J1', { jobId: 'J1', sheets: [{ no: 'A-501', title: 'DOOR DETAILS', file: 'E-201 Lighting.pdf', page: 7 }, { no: 'A-502', title: 'X', file: 'E-201 Lighting.pdf', page: 8 }, { no: 'A-501', title: 'OLD', file: 'taken down.pdf', page: 2 }] }, { job_id: 'J1' });
r = await box(ADM, { op: 'job', jobId: 'J1', subId: 'u1', text: 'Which hinge on A501?' }); ok('7f a sheet inside one big plan set: that page, only from a file still there', r.d.pages && r.d.pages.length === 1 && r.d.pages[0].page === 7 && r.d.pages[0].no === 'A-501' && /^https:/.test(r.d.pages[0].url), r.d.pages);
r = await box(ADM, { op: 'job', jobId: 'J1', subId: 'u1', text: 'Which hinge on A-509?' }); ok('7g … never guessed', r.d.pages && !r.d.pages.length && !r.d.first.length);
console.log('BIDINBOX_fn ' + n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
