// test_DUE31_fn.mjs [build-dir] — owner 12/22: day 31 unpaid → the office approves one e-mail + text; later that day no reply → a call To-Do.
// Offers / news → the portal and its phone app only, never a text or an e-mail. January 1 turns on only the few customer things. Made-up data.
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), Module = require('module');
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..')), FN = path.join(build, 'netlify/functions');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
function fake(rel, exp){ const id = require.resolve(path.join(FN, rel)); const m = new Module(id); m.filename = id; m.loaded = true; m.exports = exp; require.cache[id] = m; }
const CT = v => Date.parse(v.replace(' ', 'T') + ':00Z') + 6 * 3600e3;
const inv = (id, o) => Object.assign({ id, pid: 'J1', type: 'client', amt: 5000, paid: 0, date: '2027-01-05', dueDate: '2027-02-04', status: 'sent', num: id }, o);
const DATA = { invs: [], projects: [{ id: 'J1', name: 'Sample Home', client: 'Pat Sample', status: 'active' }, { id: 'J2', name: 'Paused Home', client: 'Q Sample', portalRemindersPaused: true }, { id: 'J3', name: 'No Contact', client: 'R Sample' }], customers: [] };
const LIST = { gc_approval_queue: [], gc_app_news: [] }, TODO = {}; let PAUSED = false, MSG = [];
const core = { AQ_KEY: 'gc_approval_queue', crmData: async () => DATA, listOf: d => d.invs, kvListRead: async k => ({ list: JSON.parse(JSON.stringify(LIST[k])) }),
  kvListUpdate: async (k, f) => { const m = f(JSON.parse(JSON.stringify(LIST[k]))); if (!m) return { ok: true, unchanged: true }; LIST[k] = m.list; return { ok: m.check(m.list) }; },
  isCustomerInvoice: r => r.type === 'client', isHistoryInvoice: () => false, invBalance: r => /paid/.test(r.status) ? 0 : r.amt - r.paid, invAmount: r => r.amt, invNumber: r => r.num, findProject: (d, id) => d.projects.find(p => p.id === id), jaAllows: () => true, pmOf: () => ({ name: 'PM Sample' }),
  queueApproval: async o => { LIST.gc_approval_queue.push(Object.assign({ status: 'waiting' }, JSON.parse(JSON.stringify(o)))); return true; }, sbUrl: () => 'https://db.invalid', H: () => ({}) };
fake('portal.js', { _core: core });
fake('_lib/pause.js', { isPaused: async () => PAUSED, install: () => {} });
fake('_lib/auto-common.js', Object.assign({}, require(path.join(FN, '_lib/auto-common.js')), { core: () => core, paused: async () => PAUSED, todo: async (id, label, o) => { if (TODO[id]) return false; TODO[id] = { label, ...o }; return true; } }));
const GL = require(path.join(FN, '_lib/golive.js')); GL._D.kvGet = async () => null;
const CR = require(path.join(FN, '_lib/custreach.js')); const REACH = { J1: { email: 'pat@example.test', phone: '9015550101' }, J3: {} };
const id0 = require.resolve(path.join(FN, '_lib/custreach.js')); require.cache[id0].exports = Object.assign({}, CR, { routeFor: async (d, p) => Object.assign({ route: 'portal' }, REACH[p.id]) });
const D = require(path.join(FN, '_lib/due31.js')); D._D.messages = async () => MSG;
const cards = () => LIST.gc_approval_queue, reset = l => { LIST.gc_approval_queue = []; DATA.invs = l; Object.keys(TODO).forEach(k => delete TODO[k]); MSG = []; };

console.log('A. day 31');
reset([inv('1001')]);
let r = await D.run({ now: CT('2027-02-04 08:00') }); ok(r.queued === 0, 'day 30: nothing', r);
r = await D.run({ now: CT('2027-02-05 08:00') }); const c = cards()[0];
ok(r.queued === 1 && c.status === 'waiting' && c.meta.officeOwn === true && c.kind === 'payment_reminder', 'day 31: ONE card the office approves; nothing is sent by itself', { r, c });
ok(c.channel === 'email' && c.to === 'pat@example.test' && c.meta.reach.alsoText.to === '9015550101' && /\{\{PORTAL_LINK\}\}/.test(c.meta.reach.alsoText.text) && /STOP/.test(c.meta.reach.alsoText.text) && c.attachments[0].invoiceId === '1001', 'it is an e-mail with the invoice + a text with the portal link', c);
{ const pl = require(path.join(FN, '_lib/apprtrust.js')).plan(c, { job: { id: 'J1', name: 'Job', pm: 'Pat Pm', status: 'active' }, users: [{ id: 'u1', name: 'Pat Pm', email: 'pm@example.test', role: 'Project Manager', active: true }], cfg: {}, nowMs: Date.now() });
  ok(pl.steps[0] === 'office' && !(pl.chain || []).length, 'OFFICEOWN: on a job with a PM the card is still the office\'s', pl); }
r = await D.run({ now: CT('2027-02-05 14:00') }); ok(cards().length === 1 && !Object.keys(TODO).length, 'not approved yet: no second card, no call', r);
c.status = 'sent'; c.sentAt = new Date(CT('2027-02-05 09:00')).toISOString();
r = await D.run({ now: CT('2027-02-05 11:00') }); ok(r.calls === 0, '2 hours after it went: no call yet');
MSG = [{ dir: 'in', kind: 'text', at: new Date(CT('2027-02-05 10:00')).toISOString() }]; r = await D.run({ now: CT('2027-02-05 13:00') }); ok(r.calls === 0, 'they answered: no call To-Do');
MSG = [{ dir: 'in', kind: 'text', at: new Date(CT('2027-02-04 10:00')).toISOString() }]; r = await D.run({ now: CT('2027-02-05 13:00') });
ok(r.calls === 1 && /^📞 Call Pat Sample for payment/.test(TODO.due31call_1001.label) && !TODO.due31call_1001.email, 'no answer the same day → ONE office To-Do to call', TODO);
r = await D.run({ now: CT('2027-02-20 13:00') }); ok(r.calls === 0 && cards().length === 1, 'nothing more after that');

{ const AP = require(path.join(FN, '_lib/autoappr.js')), RK = require(path.join(FN, '_lib/apprrisk.js')); const w = Object.assign({}, c, { status: 'waiting' }), cfg = Object.assign({}, AP.DEFAULTS, { exclude: {} });
  ok(c.meta.neverAuto === true && !!RK.autoBlock(w, cfg), 'the February 1 "sends itself after 24 hours" rule never takes it', RK.autoBlock(w, cfg)); }

console.log('B. who is never asked');
reset([inv('p', { status: 'paid' }), inv('d', { status: 'draft' }), inv('s', { type: 'sub' }), inv('j', { pid: 'J2' }), inv('net60', { dueDate: '2027-03-06' }), inv('old', { date: '2026-12-20', dueDate: '2027-01-19' })]);
r = await D.run({ now: CT('2027-02-05 08:00') }); ok(!cards().length && r.beforeGoLive === 1, 'paid, draft, sub bill, paused job, not due yet, dated before the go-live', { r, c: cards() });
reset([inv('1002')]); await D.run({ now: CT('2027-02-05 08:00') }); DATA.invs[0].status = 'paid'; r = await D.run({ now: CT('2027-02-05 09:00') }); ok(r.closed === 1 && cards()[0].status === 'closed', 'paid while the card waits → the card closes itself', cards());
reset([inv('1003', { pid: 'J3' })]); r = await D.run({ now: CT('2027-02-05 08:00') }); ok(!cards().length && r.noContact === 1, 'no e-mail and no cell → the call To-Do right away', { r, TODO });
REACH.J1 = { email: '', phone: '9015550101' }; reset([inv('1004')]); await D.run({ now: CT('2027-02-05 08:00') }); ok(cards()[0].channel === 'sms' && cards()[0].to === '9015550101' && !cards()[0].attachments.length, 'only a cell → a text card', cards()[0]);
PAUSED = true; reset([inv('1005')]); r = await D.run({ now: CT('2027-02-05 08:00') }); ok(r.dataEntryMode && !cards().length, 'data-entry mode → nothing'); PAUSED = false;

console.log('B2. a recorded payment that is not on the invoice (Data check): no reminder until it is settled');
{ const IH = require(path.join(FN, '_lib/invhold.js')), AR = require(path.join(FN, '_lib/auto-ar.js')); let LEDGER = { 1006: [{ id: 'PAY-1', amount: 5000, date: '2027-01-20', method: 'Check' }] }, broken = false;
  core.kvRead = async () => { if (broken) throw new Error('down'); return { invoicePayments: LEDGER }; }; REACH.J1 = { email: 'pat@example.test', phone: '9015550101' };
  const go = async () => { IH._payReset(); return D.run({ now: CT('2027-02-05 08:00') }); };
  reset([inv('1006')]); r = await go(); ok(!cards().length && r.payWaiting === 1 && !Object.keys(TODO).length, 'the lost payment is known → no card, no call', { r, c: cards() });
  IH._payReset(); let a = await AR.run({ now: CT('2027-02-20 08:00') }); ok(!cards().length && a.payWaiting === 1, 'the 7 / 15 / 30-day reminders: none either', a);
  DATA.invs[0].payments = LEDGER[1006]; DATA.invs[0].paid = 0; r = await go(); ok(cards().length === 1 && !r.payWaiting, 'put back on the invoice, and still open → reminders as always', r);
  reset([inv('1006', { voidedPayments: [{ id: 'PAY-1', amount: 5000, status: 'void', voidedAt: '2027-01-21T15:00:00.000Z' }] })]); r = await go(); ok(cards().length === 1, 'taken off on purpose → it does not hold the reminder', r);
  reset([inv('1006', { payments: [{ id: 'PAY-9', amount: 5000, date: '2027-01-22', method: 'Check' }] })]); r = await go(); ok(cards().length === 1 && !r.payWaiting, 'the list has the same amount two days earlier under another id (perhaps typed twice) → the reminder goes on', r);
  broken = true; reset([inv('1007')]); r = await go(); ok(!cards().length && r.payWaiting === 1, 'the payment list cannot be read → no reminder this time', r); delete core.kvRead; }

console.log('C. offers and news: the app only');
const N = require(path.join(FN, '_lib/appnews.js')), src = fs.readFileSync(path.join(FN, '_lib/appnews.js'), 'utf8') + fs.readFileSync(path.join(FN, 'app-news.js'), 'utf8');
ok(!/resend|twilio|sendC\(|sendText|sendNews|queueApproval|smsalert/i.test(src), 'no text or e-mail sender in it');
const kp = crypto.createECDH('prime256v1'); const pub = kp.generateKeys(); const b = x => Buffer.from(x).toString('base64url'); process.env.PORTAL_VAPID_PUBLIC = b(pub); process.env.PORTAL_VAPID_PRIVATE = b(Buffer.concat([Buffer.alloc(32 - kp.getPrivateKey().length), kp.getPrivateKey()]));
const sub = n => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: { p256dh: b(pub), auth: b(crypto.randomBytes(16)) } }), S1 = sub('a'), S2 = sub('b'), OUT = [];
let T = CT('2027-01-06 20:00'), ON = true; N._D.now = () => T; N._D.on = async () => ON; N._D.paused = async () => PAUSED;
N._D.rows = async () => [{ key: 'gc_portal_app__J1', value: { subs: [S1] } }, { key: 'gc_portal_app__J9', value: { subs: [S1, S2] } }, { key: 'gc_portal_app__J8', value: { subs: [] } }];
N._D.send = async (s, o) => { OUT.push({ ep: s.endpoint, o }); return { ok: s !== S2 }; };
const H = require(path.join(FN, 'app-news.js')), post = (b0, admin) => { H._auth = async () => ({ ok: true, email: 'x@example.test', name: 'Olive', admin }); return H.handler({ httpMethod: 'POST', body: JSON.stringify(b0) }).then(x => ({ code: x.statusCode, b: JSON.parse(x.body) })); };
const item = { op: 'send', id: 'n1', title: 'Spring roof check', text: 'Free roof check in March.' };
let h = await post(item, false); ok(h.code === 403 && !LIST.gc_app_news.length, 'not an admin → refused', h);
h = await post(item, true); ok(h.code === 200 && h.b.held === 'quiet hours' && !OUT.length, '8 PM: it waits for the morning', h);
ok(/Free roof check/.test((N.posts(LIST.gc_app_news)[0] || {}).text), 'it is on the portal at once');
T = CT('2027-01-07 09:00'); PAUSED = true; ok((await N.flush(core)).held === 'data-entry mode' && !OUT.length, 'data-entry mode holds it'); PAUSED = false;
let f = await N.flush(core); ok(OUT.length === 2 && new Set(OUT.map(x => x.ep)).size === 2 && /Spring roof check/.test(OUT[0].o.title) && LIST.gc_app_news[0].status === 'sent', '9 AM: once per phone, even with two jobs', { OUT, f });
await N.flush(core); await post(item, true); ok(OUT.length === 2 && LIST.gc_app_news.length === 1, 'never twice');
await post({ op: 'archive', id: 'n1' }, true); ok(!N.posts(LIST.gc_app_news).length && LIST.gc_app_news.length === 1, 'taken down: off the portals, kept in the list');
T += 61 * 864e5; ok(!N.posts([{ id: 'z', title: 'a', text: 'b', at: new Date(T - 61 * 864e5).toISOString() }]).length, 'gone from the portal after 60 days');

console.log('D. January 1');
const A = require(path.join(FN, '_lib/automations.js'));
ok(GL.SWITCH.join() === GL.SWITCH_CUST.join() && GL.SWITCH.length === 6, 'turns on only the portal, the welcome and the four main texts', GL.SWITCH);
ok(!GL.SWITCH_OFF.includes('past_due_31') && A.BY.past_due_31.defaultOn && !A.BY.todo_extras.defaultOn, 'the day-31 card is on; the extra To-Dos are off');
console.log('\nDUE31_fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
