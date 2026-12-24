/* REFTEXT + REFAUTO (owner 12/24: "text their friend from our Grayco text … that referral will be linked to the first customer and it auto credits
   them"). What a member did in the portal, then what left the server and what is on the balance.
   A the one text to a referred friend · B the credit that goes on by itself (or waits, with the reason). Offline, made-up people.
   Usage: node tools/tests/test_REFTEXT_fn.mjs [repo] */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 900))); };
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550000' });
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href);
const SMS = [], f0 = globalThis.fetch; let DOWN = null;
globalThis.fetch = async (u, o) => /api\.twilio\.com/.test(String((u && u.url) || u)) ? (SMS.push(Object.fromEntries(new URLSearchParams(o.body))), new Response(JSON.stringify({ sid: 'SM' + SMS.length }), { status: 201 })) : DOWN && DOWN.test(decodeURIComponent(String(u))) ? new Response('{}', { status: 503 }) : f0(u, o);
W.setAt('2027-01-12T18:00:00Z'); W.fullClock(); W.newOnly(true);
const S = W.S, L = f => require(path.join(W.FNDIR, f)), C = L('portal.js')._core, BI = L('bid-inbox.js')._lib, R = L('_lib/referral.js'), MC = L('missed-call.js')._test, REL = L('cust-release.js');
const cp = o => JSON.parse(JSON.stringify(o)), put = (k, v) => BI.kvCas(k, () => v), kv = async k => (await BI.kvGet(k)) || [];
W.seedSample({ photos: 0, crmDocs: false }); const K0 = cp(W.KV), T0 = cp(W.TABLES), back = (o, z) => { Object.keys(o).forEach(k => { if (!(k in z)) delete o[k]; }); Object.assign(o, cp(z)); };
const fresh = () => { C._reset(); W.resetCaches(); for (const [f, k] of [['_lib/pause.js', 'reset'], ['_lib/personwall.js', '_reset'], ['_lib/golive.js', 'resetCutoff'], ['_lib/newcust.js', '_reset'], ['_lib/stafftext.js', '_reset']]) { try { L(f)[k](); } catch (e) {} } try { L('_lib/nocommtext.js')._t.reset(); } catch (e) {} };
function world(iso, paused){ W.setAt(iso); back(W.KV, K0); back(W.TABLES, T0); W.TABLES.gc_portal_lock = []; W.RESEND.length = SMS.length = 0; DOWN = null; ['gc_approval_queue', 'gc_office_tasks', 'invs', 'invoices'].forEach(k => W.put(k, []));
  W.put('gc_automation_pause', paused ? { on: true, at: '2026-12-01T12:00:00Z', since: '2026-12-01T12:00:00Z', by: 'x' } : { on: false }); fresh(); }
const TEXT = (n, m) => 'Hi' + (n ? ' ' + n : '') + ', your friend ' + (m || S.customer.name) + ' referred you to GrayCo Construction. We would love to hear about your project. Reply here or call 901-585-0944. Reply STOP to opt out.';
const sign = async b => { fresh(); return W.handlerCall('portal-sign', b, { 'x-portal-token': S.link }); };
const refer = (o, no) => sign(Object.assign({ action: 'refer', okToText: !no, okShown: 'Please only add friends who said it is OK for us to text them.', lang: 'en' }, o));
const run = async t => { W.setAt(t); fresh(); await REL._t.runRelease({}); };
const inbox = () => kv('gc_lead_inbox'), leadOf = async n => (await inbox()).find(x => JSON.stringify(x).includes(n));
const add = (k, x) => W.put(k, (W.get(k) || []).concat([x]));
const part = async (n, f) => { console.log(n); try { await f(); } catch (e) { ok(false, n + ' stopped: ' + (e && e.stack)); } };
let r, x;

await part('A1 the member adds a friend in the day', async () => {
  world('2027-01-12T18:00:00Z');
  r = await sign({ action: 'view' }); const t = r.data.refer; ok(t && t.on === true && t.tpl.split('{first}').join('Sam') === TEXT('Sam') && /said it is OK/.test(t.ok) && t.credit === true, 'the card gets the exact words and the line about the OK', t);
  r = await refer({ name: 'Sam Friendly', phone: '901-555-0161' });
  ok(r.data.ok && r.data.text === 'now' && r.data.first === 'Sam', 'the answer: we text Sam', r.data); ok(SMS.length === 1 && SMS[0].To === '+19015550161' && SMS[0].Body === TEXT('Sam'), 'one text, the exact words', SMS);
  x = await leadOf('Sam Friendly'); ok(x && /Sample|referral/i.test(JSON.stringify(x)), 'the lead is in the Lead Inbox'); const rec = (await kv('gc_ref_texts'))[0];
  ok(rec && rec.status === 'sent' && rec.leadId === x.id && /said it is OK/.test(rec.ok.words) && /said it is OK/.test(rec.ok.shown) && rec.ok.by && rec.ok.at, 'kept: the words shown, who and when', rec);
  ok(/referred you to GrayCo/.test(JSON.stringify(await leadOf('Sam Friendly'))), 'the text is on the lead');
  r = await refer({ name: 'Sam Friendly', phone: '(901) 555-0161' }); ok(r.data.ok && r.data.text === '' && SMS.length === 1, 'added again: thank you, no second text', r.data);
  const n = W.CALLS ? W.CALLS.length : 0; r = await MC.inboundSms({ From: '+19015550161', To: '+19015550000', Body: 'Yes I need a new roof', MessageSid: 'SMin1' });
  x = await leadOf('Sam Friendly'); ok(r.lead === x.id && /new roof/.test(JSON.stringify(x)) && !r.newLead && (await inbox()).length === 1, 'Sam answers: it is on that lead, no second lead', r);
  ok(r.route && (r.route.office || (r.route.to || []).length) && !r.qualify, 'and it goes to the people who hear about a lead\'s answer', r);
});
await part('A2 nobody who should not get one', async () => {
  world('2027-01-12T18:00:00Z');
  r = await refer({ name: 'Olive Oldpage', phone: '901-555-0162' }, true); ok(r.data.ok && r.data.text === '' && !SMS.length && await leadOf('Olive'), 'an older page, no OK shown: the lead, no text', r.data);
  r = await refer({ name: 'Emil Mailonly', email: 'emil@example.com' }); ok(r.data.ok && r.data.text === '' && !SMS.length, 'only an e-mail: no text', r.data);
  await MC.stateCas(st => { st.optout['9015550163'] = '2027-01-01T00:00:00Z'; return true; });
  add('users', { id: 'UX', name: 'Crew Person', email: 'crew.person@grayco-cs.com', cell: '901-555-0164', role: 'PM' }); add('subs', { id: 'SBX', company: 'Sample Sub Co', phone: '901-555-0165' });
  add('customers', { id: 'CX', name: 'Cora Customer', phone: '901-555-0166' }); add('leads', { id: 'LX', name: 'Lee Lead', phone: '901-555-0167' }); await put('gc_lead_inbox', (await inbox()).concat([{ id: 'LI-X', title: 'Ina Inbox', contact: { name: 'Ina Inbox', phone: '901-555-0168' }, createdAt: '2027-01-05T15:00:00Z' }]));
  const said = [];
  for (const [w, p] of [['said STOP', '0163'], ['staff', '0164'], ['a sub', '0165'], ['a customer', '0166'], ['a CRM lead', '0167'], ['a lead in the inbox', '0168']]) { r = await refer({ name: 'Know Person', phone: '901-555-' + p }); said.push(JSON.stringify(r.data)); ok(r.data.ok && r.data.text === '' && !SMS.length, w + ': no text', [r.data, SMS]); }
  add('projects', { id: 'PADJ', name: 'Water job', client: 'Wanda W', clientPhone: '901-555-0950', adjusterPhone: '901-555-0951', gcPhone: '901-555-0952', contacts: [{ name: 'Site Person', phone: '901-555-0953' }], createdAt: '2026-12-01T00:00:00Z' }); add('subs', { id: 'SAP', company: 'Second Sub Co', phone: '901-555-0960', apPhone: '901-555-0961', contacts: [{ name: 'Foreman', cell: '901-555-0962' }] }); fresh();
  for (const [w, p] of [['an adjuster', '0951'], ['a GC contact', '0952'], ['a job\'s contact list', '0953'], ['a sub\'s accounts phone', '0961'], ['a sub\'s contact list', '0962']]) { r = await L('_lib/reftext.js').known('901555' + p, '', ''); ok(!!r, w + ': no text', r); }
  ok(await L('_lib/reftext.js').known('9015550970', '', '') === '', 'a number on no record is still nobody');
  ok(new Set(said).size === 1, 'the same answer every time: it never says why', said);
  DOWN = /key=.*(projects|customers)/; r = await refer({ name: 'Una Readable', phone: '901-555-0169' }); DOWN = null; ok(!SMS.length, 'the lists cannot be read: no text', r.data);
  const RX = L('_lib/reftext.js'); ok(RX.firstOf('www.bad-site.com Zed http://x.co') === 'Zed' && RX.firstOf('$$ 555-1234') === '' && RX.firstOf('zoë🙂 x') === 'zoë' && RX.memberOf('Pat & Sam O’Neil bit.ly/x <b>') === 'Pat & Sam O’Neil' && RX.fill(RX.template('Pat Q. Sample'), '') === TEXT('', 'Pat Q. Sample'), 'links and odd characters never get into the text', [RX.firstOf('zoë🙂 x'), RX.memberOf('Pat & Sam O’Neil bit.ly/x <b>')]);
});
await part('A3 after hours: the next morning, once', async () => {
  world('2027-01-13T00:30:00Z'); r = await refer({ name: 'Nora Night', phone: '901-555-0171' }); ok(r.data.text === 'tomorrow' && !SMS.length, '6:30 PM: tomorrow morning', r.data);
  await refer({ name: 'Stan Stopper', phone: '901-555-0172' }); await refer({ name: 'Cass Customer', phone: '901-555-0173' });
  await MC.stateCas(st => { st.optout['9015550172'] = '2027-01-13T05:00:00Z'; return true; }); add('customers', { id: 'CY', name: 'Cass Customer', phone: '901-555-0173', createdAt: '2027-01-13T14:00:00Z' });
  await run('2027-01-13T13:00:00Z'); ok(!SMS.length, '7 AM: not yet', SMS); for (let i = 0; i < 30; i++) await run(new Date(Date.parse('2027-01-13T15:02:00Z') + i * 600e3).toISOString());
  ok(SMS.length === 1 && SMS[0].To === '+19015550171' && SMS[0].Body === TEXT('Nora'), '9 AM: Nora once; not the one who said STOP, nor the one who became a customer', SMS);
  world('2027-01-13T12:30:00Z'); r = await refer({ name: 'Erin Early', phone: '901-555-0174' }); ok(r.data.text === 'today' && !SMS.length, '6:30 AM: this morning', r.data);
});
await part('A3b switched off overnight', async () => {
  world('2027-01-13T00:30:00Z'); r = await refer({ name: 'Otto Overnight', phone: '901-555-0175' }); await put(L('_lib/stafftext.js').KEY, { modes: { c_friend_text: 'off' } }); fresh(); for (const h of ['15:05', '15:35', '16:05']) await run('2027-01-13T' + h + ':00Z');
  ok(r.data.text === 'tomorrow' && !SMS.length, 'the owner switches the friend text off in the evening: it does not go at 9 AM', [r.data, SMS]); await put(L('_lib/stafftext.js').KEY, {}); fresh();
});
await part('A4 limits', async () => {
  world('2027-01-12T18:00:00Z'); for (let i = 0; i < 7; i++) r = await refer({ name: 'Friend ' + 'ABCDEFG'[i] + 'x', phone: '901-555-018' + i }); const l = await kv('gc_ref_texts');
  ok(l.length === 5 && SMS.length <= 5 && r.data.ok && r.data.text === '' && (await inbox()).length === 7, '5 a day for one member; every friend is still a lead', { n: l.length, sms: SMS.length, d: r.data });
  world('2027-01-12T18:00:00Z'); await put('gc_ref_texts', Array.from({ length: 20 }, (q, i) => ({ ph: '90155501' + (40 + i), day: '2027-01-12', memberId: 'M' + i, refId: 'Z' + i }))); r = await refer({ name: 'Late Larry', phone: '901-555-0190' }); ok(r.data.text === '' && !SMS.length, '20 a day in all', r.data);
  world('2027-01-12T18:00:00Z'); await put('gc_ref_texts', []); fresh(); await Promise.all([1, 2, 3].map(() => W.handlerCall('portal-sign', { action: 'refer', name: 'Twin Tap', phone: '901-555-0191', okToText: true }, { 'x-portal-token': S.link }))); ok(SMS.length === 1, 'three taps at once: one text', SMS);
  world('2027-01-12T18:00:00Z'); await put('gc_ref_texts', []); fresh(); const RX = require(path.join(W.FNDIR, '_lib', 'reftext.js')), two = await Promise.all(['Ann Example', 'Ben Example'].map((n, i) => RX.send({ pre: { go: true, ph: '9015550192' }, member: { id: 'MX' + i, name: n }, friend: { name: 'Shared Friend' }, leadId: 'LX' + i, referralId: 'RX' + i })));
  ok(SMS.length === 1 && two.filter(x => x.sent).length === 1 && (await kv('gc_ref_texts')).length === 1, 'two customers enter the same friend at the same moment: one text', { two, n: SMS.length });
});
await part('A5 before January 4', async () => {
  world('2026-12-29T18:00:00Z', true); r = await sign({ action: 'view' }); ok(r.data.refer && r.data.refer.on === false && r.data.refer.from === 'January 4' && !r.data.refer.tpl, 'the card may not promise a text', r.data.refer);
  r = await refer({ name: 'Dee December', phone: '901-555-0192' }); ok(r.data.ok && r.data.text === '' && !SMS.length && await leadOf('Dee December') && !(await kv('gc_ref_texts')).length, 'the lead, nothing waiting', r.data);
  W.put('gc_automation_pause', { on: false }); for (const d of ['04', '05', '06']) for (let i = 0; i < 6; i++) await run('2027-01-' + d + 'T' + (15 + i) + ':05:00Z'); r = await refer({ name: 'Dee December', phone: '901-555-0192' });
  ok(!SMS.length && r.data.text === '', 'January 4 and after: no text for them, also when added again', SMS); r = await sign({ action: 'view' }); ok(r.data.refer.on === true, 'the card changes by itself');
  const t = L('_lib/reftext.js').state; await put(L('_lib/stafftext.js').KEY, { modes: { c_friend_text: 'off' } }); fresh(); ok((await t('Pat Sample')).on === false, 'the owner can switch it off in the list of messages');
});

/* ── B ── */
const MEM = () => ({ id: 'M1', code: 'R-ZZTEST', name: S.customer.name, email: S.customer.email.toLowerCase(), phone: S.customer.phone, pid: S.pid, createdAt: '2026-11-01T00:00:00Z' });
async function hired(o){ o = o || {}; world('2027-01-20T18:00:00Z', o.paused); if (o.ask) await R.saveSettings({ auto: 'ask' }, 'x'); await put(R.K.members, [MEM(), { id: 'M2', code: 'R-ZZTES2', name: 'Mona Member', email: 'mona@example.com', phone: '901-555-0201', createdAt: '2026-11-01T00:00:00Z' }]);
  await put(R.K.referrals, [Object.assign({ id: 'RR1', memberId: 'M1', memberName: S.customer.name, name: 'Fay Friend', phone: '(901) 555-0161', email: 'fay@example.com', address: '', leadId: 'LI-F', status: 'referred', createdAt: '2027-01-10T18:00:00Z' }, o.ref)].concat(o.refs || []));
  await put('gc_lead_inbox', [{ id: 'LI-F', pid: o.noLink ? '' : 'PF', contact: { name: 'Fay Friend', phone: '901-555-0161' }, createdAt: '2027-01-10T18:00:00Z' }]);
  add('projects', Object.assign({ id: 'PF', name: 'Fay Bath', client: 'Fay Friend', clientPhone: '901-555-0161', address: '9 Fay Rd, Memphis, TN 38117', status: 'active', contract: 30000, createdAt: '2027-01-12T18:00:00Z', contractStatus: 'signed', contractSignedAt: '2027-01-14T18:00:00Z', statusChangedAt: '2027-01-15T18:00:00Z', statusLog: [{ from: 'approved', to: 'active', at: '2027-01-15T18:00:00Z' }] }, o.job)); if (o.cust) add('customers', o.cust); if (o.lead) add('leads', o.lead); if (o.inbox) await put('gc_lead_inbox', (await kv('gc_lead_inbox')).concat([o.inbox])); if (o.ownAt) await put('gc_lead_inbox', (await kv('gc_lead_inbox')).map(l => Object.assign(l, { createdAt: o.ownAt })));
  W.put('invs', !o.inv ? [] : [Object.assign({ id: 'IF', pid: 'PF', type: 'client', amt: 9000, status: 'partial', payments: [{ id: 'PY', amount: 3000, method: 'check', date: '2027-01-19' }] }, o.inv)]); fresh(); }
const bal = () => R.balance('M1'), cards = () => (W.get('gc_approval_queue') || []).filter(q => q.kind === 'refcredit' && q.id !== 'OLD'), todo = k => (W.get('gc_office_tasks') || []).filter(t => String(t.id).indexOf(k) === 0);
const ref = async (a, b, h) => { const q = await L('referral.js').handler({ httpMethod: 'POST', queryStringParameters: { act: a }, headers: { authorization: h.Authorization, origin: 'https://crm.grayco-cs.com' }, body: JSON.stringify(b) }); return { status: q.statusCode, data: JSON.parse(q.body || '{}') }; };
const act = async (who, a, b) => { fresh(); return ref(a, b, { Authorization: 'Bearer good-' + who }); };
await part('B1 certain: on the balance by itself, once', async () => {
  await hired(); await Promise.all([R.sweep({}), R.sweep({}), R.sweep({})]); fresh(); await R.sweep({});
  ok(await bal() === 400, '$400 for a $30,000 job, once, with several runs at the same time', await bal()); ok(!cards().length, 'no Approvals card', cards());
  const t = todo('refauto_'); ok(t.length === 1 && t[0].label === '🎁 Credit added by itself: $400 for ' + S.customer.name && t[0].kind === 'ref_autocredit' && t[0].ledgerId && (t[0].assignees || []).length && t[0].assignees.every(e => /admin/.test(e)), 'one line, for the admins', t);
  ok(!W.RESEND.some(m => JSON.stringify(m.to).includes(S.customer.email)), 'a customer from before January 4: no e-mail by itself (the guards stay)', W.RESEND.map(m => m.to));
  const h = await W.handlerCall('portal', { action: 'referral', op: 'state' }, { 'x-portal-token': S.link }); ok(h.data.balance === 400 && /Credit earned/.test(JSON.stringify(h.data.referrals)), 'they see it in the portal', h.data);
  await C.queueApproval({ id: 'OLD', kind: 'refcredit', jobName: 'x', to: '', subject: 'x', html: 'x', attachments: [], meta: { memberId: 'M1', referralId: 'RR1', referredName: 'Fay Friend', amount: 400 } }); x = await R.onApproved({ id: 'OLD', kind: 'refcredit', meta: { memberId: 'M1', referralId: 'RR1', amount: 400 }, approvals: [] }); ok(!x.ok && await bal() === 400, 'an old card for the same referral adds nothing', x);
  x = await act('pm', 'takeback', { ledgerId: t[0].ledgerId }); ok(x.status === 403 && await bal() === 400, 'a PM cannot take it back', x.status);
  await R.applyCredit({ memberId: 'M1', amount: 150, pid: S.pid, by: 'x', key: 'k1' }); x = await act('admin', 'takeback', { ledgerId: t[0].ledgerId }); const x2 = await act('admin', 'takeback', { ledgerId: t[0].ledgerId });
  ok(x.status === 200 && x.data.amount === 250 && /\$150 of it was already used/.test(x.data.message) && x2.data.already && await bal() === 0, 'an admin takes it back once: what is left, never below zero', [x.data, x2.data, await bal()]);
  const led = await kv(R.K.ledger); ok(led.some(e => e.type === 'earn' && e.amount === 400) && led.some(e => e.type === 'takeback' && e.by) && todo('refauto_')[0].done === true, 'the first line stays in the book, the line for the admins is done', led); await R.sweep({}); ok(await bal() === 0 && !cards().length, 'the next run does not add it again', [await bal(), cards().length]);
});
await part('B2 not certain: Approvals, with the reason', async () => {
  const other = { id: 'RR2', memberId: 'M2', memberName: 'Mona Member', name: 'Fay', phone: '901-555-0161', status: 'referred', createdAt: '2027-01-09T18:00:00Z' };
  for (const [n, o, why] of [
    ['matched only by the street', { noLink: true, ref: { phone: '', email: '', address: '9 Fay Rd' }, job: { clientPhone: '901-555-0999' } }, /street/], ['two people referred them', { refs: [other] }, /two people/], ['no contract amount', { job: { contract: 0 } }, /contract/],
    ['a customer before', { cust: { id: 'CF', name: 'Fay Friend', phone: '901-555-0161', createdAt: '2025-03-01T00:00:00Z' } }, /customer before/],
    ['a record without a date', { cust: { id: 'CF', name: 'Fay Friend', phone: '901-555-0161' } }, /customer before/], ['the member\'s own phone', { job: { clientPhone: S.customer.phone } }, /own phone/], ['the member\'s own address', { job: { address: S.address || (W.get('projects').find(p => p.id === S.pid) || {}).address } }, /own address/],
    ['already in the Lead Inbox', { inbox: { id: 'LI-OLD', contact: { name: 'Fay Friend', phone: '901-555-0161' }, createdAt: '2027-01-08T15:00:00Z' } }, /already a lead/], ['already a CRM lead', { lead: { id: 'LOLD', name: 'Fay Friend', phone: '901-555-0161', createdAt: '2027-01-02T15:00:00Z' } }, /already a lead/],
    ['a CRM lead without a date', { lead: { id: 'LOLD', name: 'Fay Friend', phone: '901-555-0161' } }, /already a lead/], ['the referral went onto an older lead', { ownAt: '2027-01-08T15:00:00Z' }, /already a lead/],
    ['a job from before the referral that became active after it', { noLink: true, job: { createdAt: '2027-01-08T18:00:00Z' } }, /made before/], ['the same, tied to the lead', { job: { createdAt: '2027-01-08T18:00:00Z' } }, /made before/], ['a contract signed before the referral', { job: { contractSignedAt: '2027-01-05T18:00:00Z' } }, /signed before/],
    ['already finished, never seen active', { job: { status: 'completed', statusLog: [], statusChangedAt: '' } }, /finished/],
    ['Ask first', { ask: true }, null]]) {
    await hired(o); await R.sweep({}); await R.sweep({}); const c = cards(); ok(await bal() === 0 && (o.refs ? c.length >= 1 : c.length === 1) && (!why || c.some(q => why.test(q.jobName))) && !/Please check/.test(JSON.stringify(c.map(q => [q.html, q.subject]))), n, [await bal(), c.map(q => q.jobName)]); }
  await hired({ paused: true }); await R.sweep({}); ok(await bal() === 400 && !SMS.length && !W.RESEND.some(m => !/@grayco-cs\.com/.test(JSON.stringify(m.to))), 'data-entry mode: the credit is on, nothing is sent', W.RESEND.map(m => m.to));
});
await part('B3 signed AND active, whichever comes first', async () => {
  const job = async o => { W.put('projects', W.get('projects').map(p => p.id === 'PF' ? Object.assign({}, p, o) : p)); fresh(); await R.sweep({}); return bal(); };
  const NOT = { contractStatus: '', contractSignedAt: '' }, APPR = { status: 'approved', statusLog: [], statusChangedAt: '2027-01-14T18:00:00Z' };
  const PAID = { status: 'paid', payments: [{ id: 'PY', amount: 9000, method: 'check', date: '2027-01-19' }] };
  await hired({ job: Object.assign({}, NOT, APPR), inv: PAID }); await R.sweep({}); ok(await bal() === 0 && !cards().length, 'paid, but no signed contract and not active: nothing');
  await hired({ job: NOT }); await R.sweep({}); ok(await bal() === 0 && !cards().length, 'active without a signed contract: nothing yet'); ok(await job({ contractStatus: 'signed', contractSignedAt: '2027-01-18T18:00:00Z' }) === 400, 'then signed: the credit');
  await hired({ job: APPR }); await R.sweep({}); ok(await bal() === 0 && !cards().length, 'signed, not active yet: nothing'); ok(await job({ status: 'active', statusChangedAt: '2027-01-19T18:00:00Z' }) === 400, 'then active: the credit (no payment needed)');
  await hired({ job: { contractSignUndoneAt: '2027-01-16T18:00:00Z' } }); await R.sweep({}); ok(await bal() === 0 && !cards().length, 'signed, then undone: not signed');
  for (const st of ['cancelled', 'lost', 'on_hold', 'bidding']) { await hired({ job: { status: st } }); await R.sweep({}); ok(await bal() === 0 && !cards().length, st + ': nothing'); }
  await hired({ job: { status: 'completed' } }); await R.sweep({}); ok(await bal() === 400, 'it went active and was finished between two checks: the credit');
  for (const [n, o] of [['the log says so', { statusLog: [{ to: 'active', at: '2027-01-05T18:00:00Z' }], createdAt: '2027-01-02T18:00:00Z' }], ['active since a day before', { statusLog: [], statusChangedAt: '2027-01-05T18:00:00Z', createdAt: '2027-01-02T18:00:00Z' }]]) {
    await hired({ job: o }); await R.sweep({}); x = (await R.referrals()).find(z => z.id === 'RR1'); ok(await bal() === 0 && !cards().length && x.status === 'closed' && /already active/.test(x.closedWhy), 'already active before the friend was entered never counts: ' + n, x); }
  ok(R.cleanSettings({ trigger: 'first_payment' }).trigger === 'signed_active' && R.cleanSettings({ trigger: 'signed' }).trigger === 'signed_active' && R.cleanSettings({}).trigger === 'signed_active' && R.cleanSettings({ trigger: 'manual' }).trigger === 'manual', 'the saved old default follows the new rule');
});
await part('B3b the contract is undone while the card waits', async () => {
  const later = async o => { await hired({ ask: true }); await R.sweep({}); const q = cards()[0]; W.put('projects', W.get('projects').map(p => p.id === 'PF' ? Object.assign({}, p, o) : p)); fresh(); return R.onApproved(Object.assign({}, q, { to: '', approvals: [{ by: 'Ada' }] })); };
  for (const [n, o, why] of [['undone', { contractSignUndoneAt: '2027-01-19T18:00:00Z', contractStatus: '', contractSignedAt: '' }, /contract.*not signed.*nothing was added/i], ['the job is lost', { status: 'lost' }, /lost.*nothing was added/i], ['the job is deleted', { deleted: true }, /deleted.*nothing was added/i]]) { x = await later(o); ok(!x.ok && why.test(x.error) && await bal() === 0, n + ': Approve adds nothing and says why', x); }
  x = await later({}); ok(x.ok && await bal() === 400, 'still signed: Approve adds it', x);
});
await part('B4 after the credit: the admins decide', async () => {
  const job = async o => { W.put('projects', W.get('projects').map(p => p.id === 'PF' ? Object.assign({}, p, o) : p)); fresh(); await R.sweep({}); await R.sweep({}); }, T = () => todo('refafter_');
  for (const [n, o, why] of [['the contract is undone', { contractSignUndoneAt: '2027-01-19T18:00:00Z', contractStatus: '', contractSignedAt: '' }, /contract.*undone|no longer signed/i], ['the job is lost', { status: 'lost' }, /lost/i], ['cancelled', { status: 'cancelled' }, /cancel/i], ['archived without work', { status: 'archived' }, /archiv/i]]) {
    await hired(); await R.sweep({}); ok(!T().length, n + ': nothing before'); await R.applyCredit({ memberId: 'M1', amount: 150, pid: S.pid, by: 'x', key: 'k' + n }); await job(o);
    const t = T(); ok(t.length === 1 && t[0].kind === 'ref_autocredit' && why.test(t[0].label + t[0].note) && /\$150 of it is already used/.test(t[0].note) && (t[0].assignees || []).every(e => /admin/.test(e)) && await bal() === 250, n + ': one card for the admins, says what is used, nothing taken by itself', [t, await bal()]); }
  await hired(); await R.sweep({}); await job({ status: 'completed' }); await job({ status: 'archived', completedAt: '2027-01-19' }); ok(!T().length, 'finished, then archived: no card', T());
  await hired(); await R.sweep({}); await job({ contract: 34000 }); ok(!T().length, 'the amount changes inside its step: no card');
  await job({ contract: 62000 }); let t = T(); ok(t.length === 1 && t[0].kind === 'ref_restep' && /\$1,000/.test(t[0].label) && await bal() === 400, 'over $50,000 now: one card to change it, nothing by itself', t);
  x = await act('pm', 'restep', { ledgerId: t[0].ledgerId }); ok(x.status === 403 && await bal() === 400, 'a PM cannot change it');
  const two = await Promise.all([act('admin', 'restep', { ledgerId: t[0].ledgerId }), act('admin', 'restep', { ledgerId: t[0].ledgerId })]); ok(two.every(q => q.status === 200) && await bal() === 1000 && T()[0].done, 'an admin changes it, once, also with two taps', [two.map(q => q.data), await bal()]);
  { const h = await W.handlerCall('portal', { action: 'referral', op: 'state' }, { 'x-portal-token': S.link }), y = JSON.stringify(h.data.history); ok(/Added \$600 — corrected by the GrayCo office/.test(y) && !/size|job changed|contract|62,?000/i.test(y), 'the member reads nothing about the friend\'s job or its size', y); }
  await job({ contract: 9000 }); t = T().filter(z => !z.done); ok(t.length === 1 && /\$100/.test(t[0].label), 'smaller again: a new card', t); await R.applyCredit({ memberId: 'M1', amount: 700, pid: S.pid, by: 'x', key: 'kz' }); x = await act('admin', 'restep', { ledgerId: t[0].ledgerId }); ok(x.status === 200 && await bal() === 0 && /\$600 of it was already used/.test(x.data.message), 'never below zero, and it says what was used', [x.data, await bal()]);
  await hired(); await R.sweep({}); await job({ contract: 62000 }); await act('admin', 'restep', { ledgerId: T()[0].ledgerId }); x = await act('admin', 'takeback', { ledgerId: T()[0].ledgerId }); ok(await bal() === 0 && x.data.amount === 1000, 'taken back after a change: all of it', x.data);
});
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
