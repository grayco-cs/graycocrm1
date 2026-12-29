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
out(bad ? '✗ BIDASK_fn: ' + bad + ' of ' + n + ' failed' : '✓ BIDASK_fn: ' + n + ' checks'); process.exit(bad ? 1 : 0);
