/* NEWONLY (owner 12/24: "Start Jan 4 yes. No old messages or texts are going out it's only for all new customers old already in CRM customers
   keep the same way … probably just portal"). What a person did, then what left the server.
   1 a customer from before with 10 waiting messages on January 8: nothing goes, ever, and the office has ONE list
   2 a customer from before gets a new job: nothing automatic goes, the portal shows it
   3 a customer added on January 12: the welcome, and the normal limits
   4 no date on the record: from before
   5 the PM presses Send on an invoice for a customer from before: it goes, once
   6 who is new: the same phone, e-mail or street address, a lead that became a job, a website lead, the days before January 8
   Offline world, made-up people. Usage: node tools/tests/test_NEWONLY_fn.mjs [group …] */
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url), W = await import('./custportal_world.mjs');
const only = process.argv.slice(2), on = k => !only.length || only.includes(k);
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 900))); };
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550000' });
const SMS = [], DOWN = { f: null }, f0 = globalThis.fetch;   /* texts are recorded, never sent */
globalThis.fetch = async (u, o) => DOWN.f && DOWN.f(u) ? DOWN.f(u, 1) : /api\.twilio\.com/.test(String((u && u.url) || u)) ? (SMS.push(Object.fromEntries(new URLSearchParams(o.body))), new Response(JSON.stringify({ sid: 'SM' + SMS.length }), { status: 201 })) : f0(u, o);
const S = W.S; W.setAt('2027-01-19T18:00:00Z'); W.fullClock(); W.newOnly(true);
const L = f => require(path.join(W.FNDIR, f)), C = L('portal.js')._core, P = L('_lib/pause.js'), PW = L('_lib/personwall.js'), CQ = L('_lib/custquiet.js'), G = L('_lib/golive.js'), WEL = L('_lib/welcome.js'), REL = L('cust-release.js');
const fresh = () => { C._reset(); if (W.resetCaches) W.resetCaches(); try { P.reset(); } catch (e) {} try { PW._reset(); } catch (e) {} try { G.resetCutoff(); } catch (e) {} try { L('_lib/newcust.js')._reset(); } catch (e) {} };
W.seedSample({ photos: 0, crmDocs: false }); const cp = o => JSON.parse(JSON.stringify(o)), K0 = cp(W.KV), T0 = cp(W.TABLES), back = (o, z) => { Object.keys(o).forEach(k => { if (!(k in z)) delete o[k]; }); Object.assign(o, cp(z)); };
const out = () => W.RESEND.filter(m => !/@grayco-cs\.com/.test(JSON.stringify(m.to || ''))).length + SMS.length, said = () => W.RESEND.map(m => [m.to, m.subject]).concat(SMS.map(x => [x.To, x.Body]));
const NEWT = '2027-01-08T15:00:00Z', at = (d, h, m) => new Date(Date.parse(d + 'T15:00:00Z') + (h - 9) * 3600e3 + (m || 0) * 60e3).toISOString();
function world(iso, paused){ W.setAt(iso); back(W.KV, K0); back(W.TABLES, T0); W.TABLES.gc_portal_lock = []; W.RESEND.length = 0; SMS.length = 0; ['gc_approval_queue', 'gc_office_tasks', 'invs', 'invoices', 'schedule', 'gc_portal_auto_posts', 'gc_portal_requests', 'gc_sign_requests'].forEach(k => W.put(k, []));
  W.put('gc_automation_pause', paused ? { on: true, at: '2026-12-01T12:00:00Z', since: '2026-12-01T12:00:00Z', by: 'x' } : { on: false }); W.put('gc_cust_quiet', {}); fresh(); }
const q = () => W.get('gc_approval_queue') || [], card = id => q().find(x => x.id === id), posts = () => W.get('gc_portal_auto_posts') || [], tasks = () => W.get('gc_office_tasks') || [];
const queue = async o => { fresh(); await C.queueApproval(Object.assign({ pid: S.pid, jobName: 'Sample', pm: null, to: S.customer.email, attachments: [], meta: {} }, o)); };
const call = async (who, b) => { fresh(); const r = await W.handlerCall('portal', Object.assign({ action: 'approval' }, b), { authorization: 'Bearer good-' + who }); return r.data; };
const run = async t => { W.setAt(t); fresh(); await REL._t.runRelease({}); }, day = async (d, from, n) => { for (let i = 0; i < (n || 30); i++) await run(at(d, from || 9, 2 + i * 10)); };
const inv = o => Object.assign({ id: 'N1', pid: S.pid, invNum: '1042', type: 'client', amt: 900, status: 'sent', createdAt: '2027-01-12T17:00:00Z', date: '2027-01-12', sentDate: '2027-01-12', dueDate: '2027-02-05', due: '2027-02-05', updatedAt: '2027-01-12T17:00:00Z' }, o);
/* one message the way the automations make it, straight at the last guard */
const auto = async (to, meta, tag, body) => { const b = out(); fresh(); let r; await CQ.run(tag || 'customer', async () => { r = to.indexOf('@') > 0
  ? await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer x' }, body: JSON.stringify({ from: 'a@grayco-cs.com', to: [to], subject: body || 'News ' + Math.random(), html: '<p>' + (body || Math.random()) + '</p>' }) })
  : await fetch('https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json', { method: 'POST', body: new URLSearchParams({ To: to, From: '+19015550000', Body: body || 'Hi ' + Math.random() }).toString() }); }, meta); return { sent: out() - b, ok: !!(r && r.ok), r }; };
const putHeld = v => { const T = W.TABLES.gc_lead_inbox_kv = (W.TABLES.gc_lead_inbox_kv || []).filter(x => x.key !== 'gc_cust_quiet'); T.push({ key: 'gc_cust_quiet', value: v, updated_at: W.get ? new Date().toISOString() : '' }); };   /* the server-only store */
const cust = (id, o) => Object.assign({ id, name: 'Casey ' + id, phone: '901-555-0' + id.slice(-3), email: 'casey' + id + '@example.com', address: id.slice(-3) + ' Oak St, Memphis, TN 38117' }, o);
const add = (k, x) => W.put(k, (W.get(k) || []).concat([x]));

if (on('1')) { console.log('1 ten waiting messages of a customer from before, January 8');
  world('2026-12-29T17:00:00Z', true);
  for (let i = 1; i <= 8; i++) { await queue({ id: 'H' + i, kind: 'document', subject: 'Paper ' + i, html: '<p>Paper number ' + i + '</p>', meta: { ref: 'T' + i } }); await call('admin', { op: 'approve', id: 'H' + i }); }
  await queue({ id: 'WAITS', kind: 'document', subject: 'Paper 9', html: '<p>Paper number 9</p>', meta: { ref: 'T9' } });
  putHeld({ items: [{ id: 'cq1', kind: 'email', to: S.customer.email, payload: { from: 'a@grayco-cs.com', to: [S.customer.email], subject: 'Paper 10', html: '<p>Paper number 10</p>' }, heldAt: '2027-01-03T23:30:00Z', releaseAt: '2027-01-08T15:00:00Z', status: 'held', tries: 0, meta: {}, rule: 'cust', who: ['e:' + S.customer.email] }] });
  ok(out() === 0, '1a data-entry mode: nothing went in December', said());
  for (const d of ['2027-01-01', '2027-01-02']) await day(d, 9, 4); ok(out() === 0, '1b January 1 and 2: still nothing', said());
  await run('2027-01-08T14:50:00Z'); ok(out() === 0, '1c January 8, 8:50 AM: nothing', said());
  await day('2027-01-08'); for (const d of ['2027-01-12', '2027-01-13', '2027-01-14', '2027-01-18']) await day(d, 9, 8);
  ok(out() === 0, '1d January 8 and the days after: 0 sent', said());
  const h = q().filter(x => /^(H\d|WAITS)/.test(x.id)); ok(h.length === 9 && h.every(x => /^(expired|rejected)$/.test(x.status) && /Not sent: from before January 8/.test(JSON.stringify([x.note, x.reason, x.log]))), '1e every card is kept, with the reason', h.map(x => [x.id, x.status, x.note, x.reason]));
  const it = ((W.get('gc_cust_quiet') || {}).items || (W.TABLES.gc_lead_inbox_kv || []).filter(x => x.key === 'gc_cust_quiet').map(x => (typeof x.value === 'string' ? JSON.parse(x.value) : x.value).items)[0] || []); ok(it.some(x => x.id === 'cq1' && x.status === 'skipped' && /before January 8/.test(x.error)), '1f the waiting e-mail too', it.map(x => [x.id, x.status, x.error]));
  const td = tasks().filter(x => /before January 8/i.test(x.label || '')); ok(td.length === 1 && /\b10\b/.test(td[0].label) && /Paper 3/.test(td[0].note) && /Paper 10/.test(td[0].note), '1g the office has ONE list with all ten', td.map(x => [x.label, (x.note || '').slice(0, 300)]));
}
if (on('2')) { console.log('2 a customer from before gets a new job');
  world('2027-01-08T15:30:00Z'); await run('2027-01-08T15:30:00Z');
  const p = { id: 'PNEW2', name: 'Sample Customer — Deck', client: S.customer.name, customerId: S.customer.id, clientEmail: S.customer.email, clientPhone: S.customer.phone, address: '77 New Place, Memphis, TN 38104', pm: S.pm.name, status: 'active', contract: 5000, createdAt: '2027-01-12T15:00:00Z' };
  W.setAt('2027-01-12T17:00:00Z'); add('projects', p); W.put('invs', [inv({ pid: 'PNEW2', emailedAt: '2027-01-12T17:01:00Z', emailedTo: S.customer.email })]); W.put('schedule', [{ id: 'AP2', type: 'Appointment', title: 'Appointment', appointment: true, pid: 'PNEW2', customerId: S.customer.id, date: '2027-01-14', time: '10:00 AM', createdAt: '2027-01-12T16:55:00Z', addedAt: '2027-01-12T16:55:00Z' }]); fresh();
  for (const t of ['2027-01-12T17:05:00Z', '2027-01-12T17:15:00Z', '2027-01-12T18:15:00Z', '2027-01-13T16:15:00Z']) { await run(t); fresh(); await L('_lib/custtext3.js').sweep({}); fresh(); await C.runReminders({}); }
  await queue({ id: 'TY2', pid: 'PNEW2', kind: 'payment_reminder', subject: 'A friendly reminder', html: '<p>Balance $900.00</p>', meta: { invoiceId: 'N1', invoiceNumber: '1042', balance: 900 } });
  ok(out() === 0, '2a nothing automatic went', said());
  ok(posts().some(x => x.pid === 'PNEW2' && /1042/.test(x.text)), '2b the new invoice is on the portal page', posts());
  const c = card('TY2'); ok(c && c.channel === 'portal', '2c a card the CRM makes for this customer is a portal post', c && [c.channel, c.status, c.to]);
  const r = await auto(S.customer.email, { mainFive: 'ctext_due:x', pid: 'PNEW2' }), r2 = await auto('+1' + S.customer.phone.replace(/\D/g, ''), { auto: true }); ok(!r.sent && !r2.sent && !r.ok && !r2.ok, '2d the last guard says "not sent" for both ways', [r.sent, r.ok, r2.sent, r2.ok]);
}
if (on('3')) { console.log('3 a new customer on January 12');
  world('2027-01-08T15:30:00Z'); await run('2027-01-08T15:30:00Z');
  const c = cust('N301', { createdAt: '2027-01-12T15:00:00Z' }), T = '2027-01-12T16:00:00Z'; W.setAt(T); add('customers', c);
  add('projects', { id: 'PN3', name: c.name + ' — Bath', client: c.name, customerId: c.id, clientEmail: c.email, clientPhone: c.phone, address: c.address, pm: S.pm.name, status: 'estimating', createdAt: '2027-01-12T15:01:00Z' });
  W.TABLES.gc_portal.push({ token: W.tok(), project_id: 'PN3', revoked: false, created_at: T });
  W.put('schedule', [{ id: 'AP3', type: 'Appointment', title: 'Appointment', appointment: true, apptKind: 'estimate', pid: 'PN3', customerId: c.id, date: '2027-01-14', time: '10:00 AM', createdAt: '2027-01-12T15:55:00Z', addedAt: '2027-01-12T15:55:00Z' }]);
  WEL._D.portalUp = async () => ({ up: true }); await run(T); await run('2027-01-12T16:10:00Z'); await run('2027-01-12T16:20:00Z'); await day('2027-01-12', 11, 6);
  ok(SMS.length === 1 && /GrayCo/.test(SMS[0].Body) && /portal/.test(SMS[0].Body), '3a the welcome text with the portal link, once', [said(), Object.values((L('_lib/welcome.js')._t || {}).x || {})]);
  const n = []; W.setAt('2027-01-14T18:00:00Z'); for (let i = 0; i < 6; i++) n.push((await auto(c.email, {}, 'x')).sent); ok(n.reduce((a, b) => a + b, 0) === PW.AUTO_DAY, '3b more the next day: the normal limit (' + PW.AUTO_DAY + ')', n);
}
if (on('4')) { console.log('4 no date on the record');
  world('2027-01-12T17:00:00Z'); add('customers', cust('U401')); add('customers', cust('CUST' + Date.parse('2027-01-12T16:00:00Z').toString(36), { email: 'idtime@example.com', phone: '901-555-0777', address: '' })); add('leads', cust('U402', { createdAt: '2027-01-12T16:00:00Z', importedHistory: true }));
  const a = await auto('caseyU401@example.com', { auto: true }), b = await auto('+19015550401', { mainFive: 'welcome:x' }), c = await auto('caseyU402@example.com', { mainFive: 'welcome:y' }), d = await auto('idtime@example.com', { mainFive: 'ctext_due:z' });
  ok(!a.sent && !b.sent && !c.sent, '4a unknown date and an imported record: 0', [a.sent, b.sent, c.sent]); ok(d.sent === 1, '4b a record whose number holds its own day (the CRM makes them so) is new', d.sent);
}
if (on('5')) { console.log('5 the PM presses Send for a customer from before');
  world('2027-01-12T17:00:00Z'); W.put('invs', [inv()]); fresh(); const r = await call('pm', { op: 'invsend', invoiceId: 'N1' }); ok(r.ok && out() === 1, '5a it goes, once', [r, said()]);
  const r2 = await call('pm', { op: 'invsend', invoiceId: 'N1' }); await run('2027-01-12T17:10:00Z'); await run('2027-01-13T16:10:00Z'); ok(out() === 1, '5b pressed again and the next runs: still once', [r2, said()]);
  world('2027-01-13T01:30:00Z'); W.put('invs', [inv()]); fresh(); const e = await call('pm', { op: 'invsend', invoiceId: 'N1' }); ok(e.ok && out() === 0, '5c pressed at 7:30 PM: it waits for the morning', [e, said()]); await run('2027-01-13T15:05:00Z'); await run('2027-01-13T15:15:00Z'); ok(out() === 1, '5d …and goes at 9 AM, once', said());
  world('2026-12-30T17:00:00Z', true); W.put('invs', [inv({ createdAt: '2026-12-30T16:00:00Z', date: '2026-12-30', sentDate: '2026-12-30', updatedAt: '2026-12-30T16:00:00Z' })]); fresh(); const h = await call('pm', { op: 'invsend', invoiceId: 'N1' });
  ok(!/Jan 1|goes to .* on Jan/.test(h.say || '') && /January 8/.test(h.say || ''), '5e pressed in December: he reads that it does not go by itself', h.say); await day('2027-01-08', 9, 6); ok(out() === 0, '5f January 8: it does not go by itself', said());
  const td = id => tasks().find(x => x.id === 'inv_notsent_' + (id || 'N1')), t1 = td(), pmE = (W.get('users') || []).find(u => u.name === S.pm.name) || S.pm;
  ok(t1 && !t1.done && /1042/.test(t1.label) && /was not sent\. Press Send again/.test(t1.label) && t1.pid === S.pid && (t1.assignees || []).join() === String(pmE.email).toLowerCase(), '5f2 January 8: the job\'s PM has one To-Do "was not sent, press Send again"', [t1, tasks().map(x => x.id)]);
  W.setAt('2027-01-12T17:00:00Z'); const h2 = await call('pm', { op: 'invsend', invoiceId: 'N1' }); ok(h2.ok && out() === 1, '5g he presses Send again on January 12: it goes, once', [h2, said(), q().map(x => [x.id, x.status])]);
  ok(td() && td().done === true, '5g2 he sent it: the To-Do is done', td());
  await run('2027-01-12T17:20:00Z'); await day('2027-01-13', 9, 6); ok(out() === 1, '5h and never again by itself', said());
  /* only the short text was held over the weekend, no e-mail went · an invoice paid meanwhile · one never approved by a person */
  world('2027-01-08T14:00:00Z', true); const od = { createdAt: '2027-01-02T16:00:00Z', date: '2027-01-02', sentDate: '2027-01-02', updatedAt: '2027-01-02T16:00:00Z' };
  W.put('invs', [inv(Object.assign({}, od, { id: 'N7', invNum: '1047' })), inv(Object.assign({}, od, { id: 'N8', invNum: '1048', status: 'paid', paid: 900, paidAmt: 900 })), inv(Object.assign({}, od, { id: 'N9', invNum: '1049' }))]);
  const hd = id => ({ id: 'cq_' + id, kind: 'sms', to: S.customer.phone, body: 'GrayCo: your invoice', payload: {}, status: 'held', rule: 'cust', heldAt: '2027-01-03T23:30:00Z', releaseAt: NEWT, key: 'ctext_invoice:inv|' + id, who: [], meta: {} });
  putHeld({ items: [hd('N7'), hd('N8')] }); W.put('gc_approval_queue', [{ id: 'appr_inv_N9', kind: 'invoice', status: 'waiting', byCrm: true, title: 'Invoice #1049', jobId: S.pid, meta: { invoiceId: 'N9' }, approvals: [], createdAt: '2027-01-02T16:00:00Z', to: S.customer.email }]);
  await run('2027-01-08T15:10:00Z'); await run('2027-01-08T15:20:00Z');
  ok(td('N7') && !td('N7').done && !td('N8') && !td('N9') && out() === 0, '5i the held invoice text brings the To-Do; a paid invoice none; one nobody approved stands on the office list', [tasks().map(x => [x.id, x.label]), said()]);
  ok(/1049/.test(JSON.stringify(tasks().find(x => x.id === 'before_jan4_list') || '')) && tasks().filter(x => /^inv_notsent_/.test(x.id)).length === 1, '5j the office list has it, each To-Do once', tasks().map(x => [x.id, x.note]));
}
if (on('6')) { console.log('6 who is new');
  world('2027-01-13T17:00:00Z'); const D = '2027-01-12T16:00:00Z'; let r;
  add('customers', cust('A601', { createdAt: D })); add('customers', cust('A602', { createdAt: D, phone: '901-555-0601', email: 'x602@example.com' })); r = await auto('x602@example.com', { auto: true }); ok(r.sent === 1, '6a added January 12: goes', r.sent);
  add('customers', cust('B601', { createdAt: '2026-11-05T16:00:00Z' })); add('leads', cust('B602', { createdAt: D, email: 'caseyB601@example.com', phone: '901-555-0688', address: '' })); r = await auto('+19015550688', { auto: true }); ok(!r.sent, '6b a new lead with the e-mail of a customer from November: from before', r.sent);
  add('customers', cust('D601', { createdAt: '2026-11-05T16:00:00Z', address: '4120 Walnut Grove Road, Memphis, TN 38117' })); add('leads', cust('D602', { createdAt: D, address: '4120 Walnut Grove Rd., Memphis TN' })); r = await auto('caseyD602@example.com', { auto: true }); ok(!r.sent, '6c the same street address as a customer from before: from before', r.sent);
  r = await auto('nobody@example.com', { mainFive: 'ctext_due:n' }); ok(!r.sent, '6d a customer message to somebody who is on no record: not sent', r.sent);
  r = await auto('estimator@builder.example.com', {}, 'x'); ok(r.sent === 1, '6e an ordinary message to a company that is on no record goes as before', r.sent);
  r = await auto(S.customer.email, {}, 'reply', 'Your sign-in code is 123456'); ok(r.sent === 1, '6f a customer from before asks for a sign-in code: it goes', r.sent);
  /* a lead of December becomes a job in January: the job has a new date, the person does not */
  world('2026-12-28T17:00:00Z', true); add('leads', cust('E601', { createdAt: '2026-12-20T16:00:00Z' })); await run('2026-12-28T17:00:00Z'); W.put('gc_automation_pause', { on: false }); W.setAt('2027-01-15T17:00:00Z'); W.put('leads', []); add('projects', { id: 'PE6', client: 'Casey E601', clientEmail: 'caseyE601@example.com', clientPhone: '901-555-0601', address: '', createdAt: '2027-01-15T16:00:00Z', status: 'active' }); r = await auto('caseyE601@example.com', { auto: true }); ok(!r.sent, '6g a December lead turned into a job in January: from before', r.sent);
  /* a person presses "Send new-project text" for a customer from before: it goes, once; the same text made by the CRM does not; in the evening it waits for 9 AM and still goes */
  for (const [iso, next] of [['2027-02-10T17:00:00Z', ''], ['2027-02-11T01:00:00Z', '2027-02-11T15:05:00Z']]) { world(iso); const who = { name: 'Olive Office', email: 'office.sample@grayco-cs.com', office: true, role: 'office' };
    const m = await WEL.manual({ op: 'send', custId: S.customer.id, pid: S.pid, kind: 'newproj' }, who); const cd = q().find(x => x.kind === 'customer_welcome'); if (cd) await call('admin', { op: 'approve', id: cd.id }); if (next) { for (let i = 0; i < 3; i++) { W.setAt(new Date(Date.parse(next) + i * 600e3).toISOString()); fresh(); await WEL.sendDue({}); await REL._t.runRelease({}); } }
    ok(SMS.length === 1, '6g2 a person sends the new-project text to a customer from before ' + (next ? 'in the evening: it goes at 9 AM, once' : 'in the day: it goes, once'), [SMS.length, m, cd && [cd.byCrm, (card(cd.id) || {}).status, (card(cd.id) || {}).note]]); }
  /* the days before January 8: only the welcome, only for somebody put in from now on */
  world('2026-12-28T17:00:00Z', true); add('customers', cust('F601', { createdAt: '2026-12-28T16:00:00Z' })); add('customers', cust('F602', { createdAt: '2026-12-10T16:00:00Z' }));
  const w1 = await auto('caseyF601@example.com', { mainFive: 'welcome:a', apptWelcome: 'a' }), w2 = await auto('caseyF602@example.com', { mainFive: 'welcome:b', apptWelcome: 'b' }), w3 = await auto('caseyF601@example.com', { mainFive: 'ctext_due:a' }), w4 = (W.put('invs', [inv({ id: 'N6', createdAt: '2026-12-28T16:30:00Z', emailedAt: '2026-12-28T16:30:00Z', date: '2026-12-28', sentDate: '2026-12-28', dueDate: '2027-01-28', due: '2027-01-28' })]), await auto(S.customer.email, { mainFive: 'ctext_invoice:inv|N6', pid: S.pid })), b4 = out() - w4.sent; await run('2026-12-28T17:20:00Z'); w4.sent = out() - b4;   /* a few minutes after the one before */
  ok(w1.sent === 1 && !w2.sent && !w3.sent && w4.sent === 1, '6h December 28: the welcome to somebody added today goes, and the short text with an invoice a person sent; a welcome to one from December 10 and every other automatic text do not', [w1.sent, w2.sent, w3.sent, w4.sent]);
}
if (on('7')) { console.log('7 found by the security tester on December 24');
  /* January 12 in the daytime an admin presses OK on a card the CRM made for a customer from before (it went out: the mark was lost without a tag) */
  const left = [];
  for (const [kind, o] of [['autoemail', {}], ['jan_welcome', {}], ['estimate_followup', { pid: '' }], ['thank_you', { pid: 'GONE' }], ['receipt', { pid: '' }]]) { world('2027-01-08T15:30:00Z'); await run('2027-01-08T15:30:00Z'); W.setAt('2027-01-12T17:00:00Z');
    await queue(Object.assign({ id: 'F_' + kind, kind, subject: 'About ' + kind, html: '<p>Words</p>', text: 'Words' }, o)); const r = await call('admin', { op: 'approve', id: 'F_' + kind }); await run('2027-01-13T15:05:00Z'); await run('2027-01-13T15:15:00Z'); if (out() || r.sent) left.push([kind, out(), r]); }
  ok(!left.length, '7a five kinds of cards the CRM made, no job found, OK pressed at 11 AM: nothing goes', left);
  /* the database answers, but with empty lists */
  world('2027-01-12T17:00:00Z'); ['customers', 'projects', 'leads', 'subs', 'vendors'].forEach(k => W.put(k, [])); let e = await auto(S.customer.email, {}, 'x'); const e2 = await auto('+19015550133', { auto: true }), e3 = await auto(S.customer.email, {}, 'reply', 'Your sign-in code is 123456');
  ok(!e.sent && !e2.sent && e3.sent === 1, '7b all lists come back empty: nothing automatic goes (a code still does)', [e.sent, e2.sent, e3.sent]);
  /* the welcome of a new customer meets a text and e-mail service that is down */
  world('2027-01-08T15:30:00Z'); await run('2027-01-08T15:30:00Z'); const c = cust('N701', { createdAt: '2027-01-12T15:00:00Z' }), T = '2027-01-12T16:00:00Z'; W.setAt(T); add('customers', c); WEL._D.portalUp = async () => ({ up: true });
  add('projects', { id: 'PN7', name: c.name + ' — Bath', client: c.name, customerId: c.id, clientEmail: c.email, clientPhone: c.phone, address: c.address, pm: S.pm.name, status: 'estimating', createdAt: '2027-01-12T15:01:00Z' }); W.TABLES.gc_portal.push({ token: W.tok(), project_id: 'PN7', revoked: false, created_at: T });
  W.put('schedule', [{ id: 'AP7', type: 'Appointment', title: 'Appointment', appointment: true, apptKind: 'estimate', pid: 'PN7', customerId: c.id, date: '2027-01-14', time: '10:00 AM', createdAt: '2027-01-12T15:55:00Z', addedAt: '2027-01-12T15:55:00Z' }]);
  let tried = 0; const down = (u, go) => /^https:\/\/api\.(twilio|resend)\.com/.test(String((u && u.url) || u)) && (!go || (tried++, new Response('{"message":"unavailable"}', { status: 503 })));
  DOWN.f = down; await run(T); await run('2027-01-12T16:10:00Z'); await run('2027-01-12T16:20:00Z'); await day('2027-01-12', 11, 6); const n1 = tried; DOWN.f = null; await day('2027-01-12', 13, 6);
  const td = tasks().filter(x => /^welcome_failed_/.test(x.id)); ok(n1 > 0 && td.length === 1 && /The welcome text to Casey N701 didn't go out\. Press Send welcome/.test(td[0].label) && !td[0].done, '7c both failed: ONE office To-Do', [n1, tasks().map(x => [x.id, x.label])]);
  ok(out() === 0, '7d and no second try by itself', said());
  W.setAt('2027-01-12T21:00:00Z'); fresh(); const who = { name: 'Olive Office', email: 'office.sample@grayco-cs.com', office: true, role: 'office' }; const m = await WEL.manual({ op: 'send', custId: c.id, pid: 'PN7', kind: 'welcome', again: true, force: true }, who); const cd = q().find(x => x.kind === 'customer_welcome'); if (cd) await call('admin', { op: 'approve', id: cd.id }); await run('2027-01-12T21:10:00Z');
  ok(out() >= 1 && tasks().filter(x => /^welcome_failed_/.test(x.id)).every(x => x.done), '7e the office presses Send welcome: it goes and the To-Do is done', [out(), m, cd && (card(cd.id) || {}).status, tasks().map(x => [x.id, x.done])]);
}
console.log(`NEWONLY ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
