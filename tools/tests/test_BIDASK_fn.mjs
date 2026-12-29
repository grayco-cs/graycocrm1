/* BIDASK (server): Delete and "Put it back" on a ✅ queue card; the Clear / Delete rules. Owner 12/28: "need to be able to get things off this",
   "clear, open and delete", "clear means come back in 24 hours". Made-up people, jobs and amounts only (sec28_world.cjs): nothing leaves the process.
   node tools/tests/test_BIDASK_fn.mjs [root] */
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const root = path.resolve(process.argv[2] || '.'), require = createRequire(path.join(root, 'tools/tests/x.cjs')), F = require('./sec28_world.cjs'), out = console.log; process.env.RESEND_API_KEY = 'made-up'; process.env.CUSTQUIET_OFF = '1'; console.log = console.warn = console.error = () => {};
let bad = 0, n = 0; const ok = (c, m, x) => { n++; if (!c) { bad++; out('  FAIL ' + m + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 300))); } };
const D = '@grayco-cs.com', users = [], staff = [], iso = h => new Date(Date.now() - h * 36e5).toISOString();
for (const [k, role, st] of [['boss', 'Admin', 'admin'], ['office', 'Office Manager'], ['pm1', 'Project Manager'], ['pm2', 'Project Manager'], ['sup1', 'Superintendent'], ['crew', 'Field Crew'], ['est1', 'Estimator']]) { F.login('T_' + k, k + D); staff.push({ email: k + D, name: 'Made ' + k, role: st || 'staff', active: true }); users.push({ id: 'u_' + k, email: k + D, name: 'Made ' + k, role, active: true }); }
const card = (id, o) => Object.assign({ id, kind: 'weekly_update', title: 'Weekly update', jobId: 'J1', jobName: 'Made Up Kitchen', pm: 'Made pm1', pmEmail: 'pm1' + D, channel: 'email', to: 'pat@example.test', subject: 'Your week', html: '<p>Hi</p>', text: 'Hi', attachments: [], steps: ['pm'], step: 'pm', approvals: [], status: 'waiting', createdAt: iso(30), updatedAt: iso(30), meta: {} }, o || {});
const world = () => { F.T.gc_staff = staff.map(x => ({ ...x })); F.T.gc_kv = []; F.LOG.length = 0; F.kv('users', users); F.kv('projects', [{ id: 'J1', name: 'Made Up Kitchen', clientEmail: 'pat@example.test', pm: 'Made pm1', superintendent: 'Made sup1', status: 'active' }]);
  F.kv('gc_approval_queue', [card('wk'), card('adm', { step: 'admin', steps: ['pm', 'admin'], adminSince: iso(30) }), card('inv', { kind: 'invoice', title: 'Invoice 1042', meta: { invoiceId: 'I1', amount: 900 } }), card('sent', { status: 'sent', sentAt: iso(2) })]);
  F.kv('gc_office_tasks', [{ id: 'appr_todo_wk', label: 'Approve', done: false, apprId: 'wk' }, { id: 'appr_esc_wk', label: 'Escalated', done: false }]); };
const val = k => { const r = F.T.gc_kv.find(x => x.key === k), v = r && r.value; return typeof v === 'string' ? JSON.parse(v) : v || []; }, one = id => val('gc_approval_queue').find(x => x.id === id), mails = () => F.LOG.filter(x => /resend|twilio|push/i.test(JSON.stringify(x))).length;
const act = async (k, op, id, x) => { const r = await F.fn('portal').handler(F.ev({ action: 'approval', op, id, ...x }, k ? 'T_' + k : '')); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { s: r.statusCode, j }; };

world(); let r = await act('pm1', 'delete', 'wk'), x = one('wk');
ok(r.s === 200 && r.j.ok && x.status === 'removed' && x.removed.by === 'Made pm1' && x.removed.email === 'pm1' + D && x.removed.at, 'the PM deletes the card: kept, with who and when', { r, x });
ok(mails() === 0 && !x.approvals.length && !x.sentAt && !x.rejectedAt, 'nothing is sent, approved or declined'); ok(val('gc_office_tasks').every(t => t.done), 'its To-Dos go with it', val('gc_office_tasks'));
ok(val('gc_appr_audit').some(a => a.key === 'ap2:wk' && a.decision === 'removed'), 'the history says deleted', val('gc_appr_audit'));
r = await act('boss', 'approve', 'wk'); ok(r.s === 409 && one('wk').status === 'removed' && mails() === 0 && /deleted/i.test(r.j.error + ' ' + (r.j.already && r.j.already.say || '') + JSON.stringify(r.j)), 'an old page cannot approve it any more', r.j);
r = await act('crew', 'putback', 'wk'); ok(r.s === 403 || r.s === 409, 'a crew member does not put it back', r);
r = await act('pm1', 'putback', 'wk'); x = one('wk'); ok(r.s === 200 && x.status === 'waiting' && !x.removed && x.removedHistory.length === 1 && mails() === 0, 'Put it back: it waits again, nothing is sent', { r, x });
ok(val('gc_office_tasks').some(t => t.id === 'appr_todo_wk' && !t.done), 'its To-Do is open again'); r = await act('pm1', 'putback', 'wk'); ok(r.s === 409, 'twice: no');
for (const [k, id] of [['pm2', 'wk'], ['crew', 'wk'], ['sup1', 'inv'], ['pm1', 'adm'], ['', 'wk']]) { world(); r = await act(k, 'delete', id); ok(r.s >= 400 && one(id).status === 'waiting', (k || 'nobody') + ' does not delete ' + id + ' (who may = who may decide it)', r); }
for (const [k, id] of [['boss', 'adm'], ['office', 'wk'], ['boss', 'inv']]) { world(); r = await act(k, 'delete', id); ok(r.s === 200 && one(id).status === 'removed' && mails() === 0, k + ' deletes ' + id, r); }
world(); r = await act('boss', 'delete', 'sent'); ok(r.s === 409 && one('sent').status === 'sent', 'a card already sent stays as it is');

if (fs.existsSync(path.join(root, 'netlify/functions/_lib/apprclear.js'))) {
  const C = require('../../netlify/functions/_lib/apprclear.js'), now = new Date(2026, 11, 28, 9, 12).getTime(), at = (d, h, m) => new Date(2026, 11, d, h, m || 0).getTime();
  ok(C.backAt(now, []) === at(29, 9, 12) && C.backSay(C.backAt(now, []), now) === 'Back tomorrow at 9:12 AM', 'Clear: back 24 hours later', C.backSay(C.backAt(now, []), now));
  ok(C.backAt(now, [at(29, 7)]) === at(29, 7) && C.backAt(now, [at(30, 7)]) === at(29, 9, 12) && C.backAt(now, [at(28, 7)]) === now + 36e5, 'a day it cannot miss: 7 AM of that day');
  const a = C.sigText('📩 2 plan / info requests waiting — Middle Fork'); ok(C.same(a, C.sigText('📩 1 plan / info request waiting — Middle Fork')) && !C.same(a, C.sigText('📩 3 plan / info requests waiting — Middle Fork')), 'one more question is new; one fewer is not');
  ok(C.same(C.sigText('COI expired 3 days ago — Made Sub'), C.sigText('COI expired 14 days ago — Made Sub')) && !C.same(C.sigText('CO $1,200 — Made'), C.sigText('CO $1,250 — Made')) && !/1,?200/.test(C.sigText('CO $1,200')), 'waiting longer is no news; another amount is, and it is not written down');
  const b = { id: 'invId:S1', invId: 'S1', amt: 500, sub: 'Made Sub' }, g = C.gone([{ id: 'dx:sub:S1', key: 'sub:S1', st: 'del', sig: C.sigRec('sub', b) }]); ok(g('sub:invId:S1', 'sub', b) && !g('sub:S1', 'sub', { ...b, amt: 600 }) && !g('sub:S2', 'sub', b), 'a deleted bill is in no reminder until its amount changes');
  ok(C.money({ src: 'sub' }) && C.money({ kind: 'change_order' }) && C.money({ kind: 'contract' }) && !C.money({ kind: 'bid_planreq', kindL: 'Plan / info request' }) && !C.money({ kind: 'design_style', kindL: 'Design style' }) && !C.money({ kind: 'bid_signup', kindL: 'New sub sign-up' }), 'money and signatures are asked once');
} else ok(false, 'the Clear / Delete rules are there');

/* ── part 2: a sub's question goes to the bid's estimator, by role; never the PM / office / poster; never an approval ── */
{
  const S = F.fn('subportal'), H = S._hub, B = F.fn('bid-hub')._test, EST = 'est' + D, E2 = 'est2' + D, PM = 'pm1' + D, tk = () => val('gc_office_tasks'), open2 = () => tk().filter(t => !t.done && t.kind === 'bidask');
  const row = (c, d, x) => ({ key: c + '/' + d.id, collection: c, id: d.id, job_id: d.jobId || (c === 'jobs' ? d.id : null), user_id: d.userId || null, email: d.email || null, data: d, ...x });
  const SUB = { id: 'u_s1', role: 'sub', approved: true, email: 'sam@madesub.test', name: 'Sam Made', company: 'Made Drywall LLC', phone: '901-555-0100', trades: ['Drywall'] }, SUB2 = { ...SUB, id: 'u_s2', email: 'otto@otherpaint.test', name: 'Otto', company: 'Other Paint Co' };
  const J1 = { id: 'JB1', title: 'Made Visitor Center', status: 'open', visibility: 'public', pmEmail: PM, pmName: 'Made pm1', estimatorEmail: EST, estimatorName: 'Made est', postedBy: 'boss' + D }, J2 = { id: 'JB2', title: 'Made Clinic', status: 'open', visibility: 'public', pmEmail: PM, postedBy: 'office' + D };
  const w2 = (ests, x) => { world(); const base = users.filter(u => !/^est/.test(u.email)), sb = staff.filter(u => !/^est/.test(u.email)); const eu = ests.map((e, i) => ({ id: 'E' + i, email: e, name: 'Made ' + e.split('@')[0], role: 'Estimator', active: true }));
    F.T.gc_kv = F.T.gc_kv.filter(r => !/^(users|gc_office_tasks|gc_job_messages)$/.test(r.key)); F.kv('users', base.concat(eu)); F.kv('gc_office_tasks', []); F.kv('gc_job_messages', []); F.T.gc_staff = sb.concat(eu.map(e => ({ email: e.email, name: e.name, role: 'staff', profile: 'estimator', active: true })));
    F.T.sp_rows = [row('users', SUB), row('users', SUB2), row('jobs', { ...J1 }), row('jobs', { ...J2 })].concat(x || []); H.poCacheClear(); if (H.bidask) H.bidask().reset(); };
  const as = t => (t && t.assignees || []).slice().sort().join(), find = id => tk().find(t => t.id === id), ntf = n => S._notifyroute.notify(n), told = () => val('gc_job_messages').flatMap(m => (m.notify || []).map(x => x.e)), mailTo = () => F.LOG.filter(l => l.m === 'POST' && /resend/.test(l.u)).flatMap(l => [].concat(l.b && l.b.to || []));
  const q = (id, job, x) => ({ id, jobId: job, userId: 'u_s1', userName: 'Sam Made', userCompany: 'Made Drywall LLC', body: 'Is the ceiling 9 or 10 feet?', at: iso(5), answer: '', ...x });
  if (!H.bidask) ok(false, 'questions have one rule for who gets them');
  else {
    w2([EST, E2]); await ntf({ kind: 'new-question', q: q('Q1', 'JB1'), job: J1 }); let t = find('sf_question_Q1');
    ok(t && t.label === 'Question from Made Drywall LLC - Made Visitor Center' && as(t) === EST && t.bidJobId === 'JB1' && t.askId === 'Q1', 'a question: one To-Do for the assigned estimator only', t);
    ok(told().join() === EST && !mailTo().some(e => e !== EST), 'the notice goes to him, not to the PM, the poster or the office', [told(), mailTo()]);
    F.LOG.length = 0; await ntf({ kind: 'new-question', q: q('Q2', 'JB2'), job: J2 }); ok(as(find('sf_question_Q2')) === [EST, E2].sort().join() && mailTo().length === 0, 'nobody assigned: every estimator, no e-mail', [find('sf_question_Q2'), mailTo()]);
    w2([]); await ntf({ kind: 'new-question', q: q('Q3', 'JB2'), job: J2 }); const ad = F.T.gc_staff.filter(x => /admin/i.test(x.role)).map(x => x.email).sort().join(); ok(ad && as(find('sf_question_Q3')) === ad, 'nobody has the role: the admins', [ad, find('sf_question_Q3')]);
    /* messages */
    const m = (id, x) => ({ id, jobId: 'JB1', senderId: 'u_s1', senderName: 'Sam Made', senderCompany: 'Made Drywall LLC', body: 'Can I see it Friday? ' + id, at: iso(3), ...x });
    w2([EST]); await ntf({ kind: 'message-from-sub', msg: m('M1'), job: J1, prof: SUB }); await ntf({ kind: 'message-from-sub', msg: m('M2'), job: J1, prof: SUB }); ok(open2().length === 1 && as(open2()[0]) === EST && open2()[0].askId === 'M2' && /M1/.test(open2()[0].text), 'two messages in a row: one row, for the estimator', open2());
    let mv = await B.manageView('JB1'); ok(mv.asks.length === 1 && /M2/.test(mv.asks[0].text), 'it waits in Manage, Q&A with its words', mv.asks);
    ok((await B.jobsList()).find(j => j.id === 'JB1').openAsk === 1, 'the Bid portal page counts it');
    await H.bidask().replied('u_s1', 'JB1', EST); ok(!open2().length, 'answered: the row is gone');
    w2([EST], [row('bids', { id: 'B1', jobId: 'JB1', userId: 'u_s1', accepted: true, amount: 5 })]); await ntf({ kind: 'message-from-sub', msg: m('M3'), job: J1, prof: SUB }); ok(!open2().length && told().includes(PM), 'a sub who was awarded the job: the PM hears, as before', told());
    /* plan request + material request */
    w2([EST]); const wS = { email: SUB.email, isAdmin: false, isSub: true, approved: true, profile: SUB }; r = await H.requestPlans(wS, { jobId: 'JB1', needs: ['plans'], note: 'Need the full set.' }, {}); t = find('planreq_JB1__u_s1'); ok(r.ok && t && t.askKind === 'planreq' && as(t) === EST && !told().includes(PM), 'a plan request: the estimator', t);
    const mr = x => row('matreqs', { id: 'mr_1', jobId: 'JB1', item: 'Drywall', qty: 10, unit: 'sheets', reason: 'Short', userId: 'u_s1', userCompany: 'Made Drywall LLC', status: 'pending', at: iso(4), awarded: false, ...x });
    w2([EST], [mr()]); await H.bidask().sync(true); t = find('sf_matreq_mr_1'); ok(as(t) === EST && /10 sheets Drywall/.test(t.note), 'material asked for by a bidder: the estimator', t);
    r = await H.matReqDecide({ email: 'pm2' + D, name: 'x' }, { id: 'mr_1', act: 'decline', note: 'No' }).catch(e => ({ s: e.status })); ok(r.s === 403, 'another PM does not answer it', r); r = await H.matReqDecide({ email: EST, name: 'Made est', estimator: true }, { id: 'mr_1', act: 'decline', note: 'You supply it.' }); ok(r.ok && !open2().length, 'the estimator answers: closed', r);
    /* the old ones move; an answered one closes; ticked off stays off; the estimator changed */
    w2([EST, E2], [row('questions', q('Q5', 'JB1')), row('questions', q('Q6', 'JB1', { answer: 'Ten feet.' })), row('questions', q('Q7', 'JB1')), row('questions', q('Q8', 'JB1', { at: iso(24 * 90) }))]);
    F.T.gc_kv = F.T.gc_kv.filter(r => r.key !== 'gc_office_tasks'); F.kv('gc_office_tasks', [{ id: 'sf_question_Q5', kind: 'subflow', label: '❓ Made Drywall LLC asked a question', assignees: [PM], done: false }, { id: 'sf_question_Q6', kind: 'subflow', label: 'old', assignees: [PM], done: false }, { id: 'sf_question_Q7', kind: 'subflow', label: 'old', assignees: [PM], done: true }, { id: 'other', label: 'Other', assignees: [PM], done: false }]);
    await H.bidask().sync(true); ok(as(find('sf_question_Q5')) === EST && find('sf_question_Q5').kind === 'bidask' && find('sf_question_Q6').done && find('sf_question_Q7').done && !find('sf_question_Q8') && as(find('other')) === PM, 'open ones made for the PM move to the estimator, answered ones close, nothing else is touched', tk());
    F.T.sp_rows.find(x => x.id === 'JB1').data.estimatorEmail = E2; H.poCacheClear(); await H.bidask().sync(true); ok(as(find('sf_question_Q5')) === E2, 'the bid gets another estimator: his open questions go along', find('sf_question_Q5')); const n9 = await H.bidask().sync(true); ok(n9 === 0, 'nothing changed: nothing written');
    ok(!val('gc_approval_queue').some(c => /bid|plan|quest/i.test(c.kind)), 'never a card in Approvals');
  }
}
out(bad ? '✗ BIDASK_fn: ' + bad + ' of ' + n + ' failed' : '✓ BIDASK_fn: ' + n + ' checks'); process.exit(bad ? 1 : 0);
