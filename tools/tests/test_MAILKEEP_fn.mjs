/* No e-mail is lost between "Resend was told 200" and "it is in the CRM" (12/24: twenty e-mails at one moment — seven answered "busy" to
   nobody and were gone). node tools/tests/test_MAILKEEP_fn.mjs [root] [part] */
import { world, quiet } from './mailsafe_world.mjs';
const root = process.argv[2] || process.cwd(), only = process.argv[3] || '', say = quiet(), w = world(root, { at: '2026-12-22T17:00:00Z', phones: process.argv[3] === 'crash' }), B = w.B(), T = B._test, L = B._lib;
let bad = 0, n = 0; const ok = (c, t, x) => { n++; if (!c) bad++; say((c ? 'ok   ' : 'FAIL ') + t + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
if (T.setTry) T.setTry(() => 40, 1500);
const inv = 'billing@supply-example.com', sub = 'pat@sub-example.com', run = p => !only || only.split(',').includes(p);
const row = id => w.rows().find(r => r.id === id) || {}, reset = () => { w.fault = null; w.mailFault = null; w.noBackground = false; for (const k in w.hits) delete w.hits[k]; };
const money = m => (w.get('gc_mail_money') || []).filter(x => JSON.stringify(x).includes(m)).length;
const age = id => { const k = 'gc_lead_inbox_kv:mailin:' + id, v = w.DB[k] && w.DB[k].value; if (v) { v.next = 1; v.until = 1; } };
const pick = async () => { const r = L.pickUp ? await L.pickUp() : {}; await w.idle(); return r; };

if (run('one')) {
  let e = w.mail(inv, 'invoices@grayco-cs.com', 'Invoice 1001', 'Invoice 1001 amount due $1,250.00 MARK1A', [w.pdf(1001)]), id = e.data.email_id;
  let r = await w.send(e); await w.idle();
  ok(r.status === 200 && money('MARK1A') === 1, 'an ordinary invoice is filed'); ok(row(id).st === 'done' && row(id).stored === true && !row(id).evt, 'its own row says: done', row(id).what);
  /* the lists cannot be saved for a while: tried again, filed once */
  e = w.mail(inv, 'invoices@grayco-cs.com', 'Invoice 1002', 'Invoice 1002 amount due $1,350.00 MARK2A', [w.pdf(1002)]); let k = 0;
  w.fault = (m, u) => m !== 'GET' && /gc_mail_money/.test(u + '') || (m === 'PATCH' && /key=eq\.gc_mail_money/.test(u)) ? (++k <= 12 ? 503 : 0) : 0;
  r = await w.send(e); await w.idle(); reset(); ok(r.status === 200 && money('MARK2A') === 1, 'the list could not be saved 12 times, then it could: filed once', { fails: k, kept: money('MARK2A') });
  /* longer than two minutes (here: a moment) */
  e = w.mail(inv, 'invoices@grayco-cs.com', 'Invoice 1003', 'Invoice 1003 amount due $1,450.00 MARK3A', [w.pdf(1003)]); id = e.data.email_id;
  w.fault = (m, u) => m === 'PATCH' && /key=eq\.gc_mail_money/.test(u) ? 503 : 0;
  const now = Date.now; const t0 = now(); if (T.setTry) Date.now = () => t0 + (now() - t0) * 40; r = await w.send(e); await w.idle(); Date.now = now; ok(money('MARK3A') === 0 && row(id).st === 'wait', 'still not possible: it waits, nothing is thrown away', row(id).what);
  const g = await w.admin('GET'), line = (g.body.rows || []).find(x => x.id === id) || {}; ok(/^Not filed yet/.test(line.what || '') && line.stored === false && line.retry === true, 'Mail received shows "Not filed yet"', line.what);
  await pick(); ok(money('MARK3A') === 0, 'not due yet or still impossible: still waiting');
  reset(); age(id); await pick(); ok(money('MARK3A') === 1 && row(id).st === 'done', 'the database is back: the 10-minute job files it', row(id).what);
  await pick(); await pick(); ok(money('MARK3A') === 1, 'once only'); const g2 = await w.admin('GET'); ok(!/^Not filed/.test(((g2.body.rows || []).find(x => x.id === id) || {}).what || 'Not filed'), 'and Mail received says so', ((g2.body.rows || []).find(x => x.id === id) || {}).what);
  /* the server stops in the middle / the background half never starts */
  e = w.mail(inv, 'invoices@grayco-cs.com', 'Invoice 1004', 'Invoice 1004 amount due $1,550.00 MARK4A', [w.pdf(1004)]); id = e.data.email_id; w.noBackground = true; r = await w.send(e); reset();
  ok(r.status === 200 && money('MARK4A') === 0, 'the background half never ran: said 200, nothing filed'); await pick(); ok(money('MARK4A') === 0, 'not touched while it may still be running');
  age(id); await pick(); ok(money('MARK4A') === 1 && row(id).st === 'done', 'then the 10-minute job files it', row(id).what);
  /* two servers pick up at the same moment */
  e = w.mail(sub, 'bids@grayco-cs.com', 'Bid for Tower 9', 'Our bid for drywall is $4,900.00 MARK5A', [w.pdf('b5')]); id = e.data.email_id; w.noBackground = true; await w.send(e); reset(); age(id);
  if (L.pickUp) { await Promise.all([L.pickUp({ here: true }), L.pickUp({ here: true }), L.pickUp({ here: true })]); } await w.idle(); ok(w.kept('MARK5A') === 1 && JSON.stringify(w.DB).split('MARK5A').length === 2, 'two servers pick it up at once: one record', JSON.stringify(w.DB).split('MARK5A').length - 1);
  /* nothing can be kept at all */
  w.fault = m => m !== 'GET' ? 503 : 0; e = w.mail(inv, 'invoices@grayco-cs.com', 'Invoice 1006', 'Invoice 1006 amount due $1.00 MARK6A', [w.pdf(1006)]); r = await w.send(e); ok(r.status === 503, 'the database is down: the mail service is told so (it sends again)', r.status); reset(); await w.idle();
  r = await w.send(e); await w.idle(); r = await w.send(e); await w.idle(); ok(money('MARK6A') === 1, 'sent again, twice: kept once');
  /* handed off nowhere: done at once, and kept when it fails */
  w.noBackground = 'refused'; e = w.mail(inv, 'invoices@grayco-cs.com', 'Invoice 1007', 'Invoice 1007 amount due $7.00 MARK7A', [w.pdf(1007)]); w.fault = (m, u) => m === 'PATCH' && /key=eq\.gc_mail_money/.test(u) ? 503 : 0; r = await w.send(e); reset(); id = e.data.email_id;
  ok(r.status === 503 && row(id).st === 'wait', 'no background half: the sender is told, and it waits here too'); age(id); await pick(); ok(money('MARK7A') === 1, 'filed by the 10-minute job');
}
if (run('service')) {
  let k = 0, e = w.mail(inv, 'invoices@grayco-cs.com', 'Invoice 2001', 'Invoice 2001 amount due $1,250.00 MARKS1', [w.pdf(2001)]);
  w.mailFault = () => (++k % 3 ? 429 : 0); await w.send(e); await w.idle(); reset(); const x = (w.get('gc_mail_money') || []).find(y => JSON.stringify(y).includes('MARKS1')); ok(x && x.files.length === 1 && !x.skipped.length, 'the mail service is busy (429): the text and the file still come in', { asked: k });
  e = w.mail(sub, 'bids@grayco-cs.com', 'Bid for Tower 2', 'Our bid for drywall is $4,200.00 MARKS2', [w.pdf('s2')]); w.mailFault = u => /files\.test/.test(u) ? 503 : 0;
  const now = Date.now, t0 = now(); if (T.setTry) Date.now = () => t0 + (now() - t0) * 60; await w.send(e); await w.idle(); Date.now = now; ok(row(e.data.email_id).st === 'wait', 'the file cannot be loaded: it waits, not filed without its file', row(e.data.email_id).what);
  reset(); age(e.data.email_id); await pick(); ok(w.kept('MARKS2') === 1 && !/could not be downloaded/.test(JSON.stringify(w.DB)), 'later: filed with its file');
}
if (run('guard')) {
  for (let i = 0; i < 6; i++) { let k = 0; w.fault = (m, u) => m === 'PATCH' && /key=eq\.gc_mail_money/.test(u) ? (++k <= 25 ? 503 : 0) : 0; const e = w.mail(inv, 'invoices@grayco-cs.com', 'Invoice 3' + i, 'Invoice 3' + i + ' amount due $' + (30 + i) + '.00 MARKG' + i + 'x', [w.pdf('g' + i)]); await w.send(e); await w.idle(); w.fault = null; }
  const c = Object.entries(w.hits).filter(([k]) => /^ma$/.test(k)).map(x => x[1])[0]; ok(c === 6, 'six e-mails tried many times count as six for the flood limits', c); reset();
}
if (run('known')) {   /* the supplier list cannot be read for a moment: a known supplier is not a stranger, now or for the next ten minutes */
  const G = w.req(w.W + '_lib/mailguard.js'); for (const [box, from, key] of [['invoices', inv, 'gc_supplier_accounts'], ['bids', sub, 'gc_bid_bidders'], ['crm', 'pm@grayco-cs.com', 'gc_staff']]) {
    G._reset(); if (box === 'crm') w.put('users', [{ id: 'U1', name: 'PM One', email: 'pm@grayco-cs.com', role: 'pm' }]); let k = 0; w.fault = (m, u) => m === 'GET' && u.includes(box === 'crm' ? 'key=eq.users' : key) ? (++k <= 3 ? 503 : 0) : 0;
    const a = w.mail(from, box + '@grayco-cs.com', 'Invoice 50', 'Invoice 50 amount due $50.00 MARKK' + box + '1', [w.pdf('k1' + box)]), b = w.mail(from, box + '@grayco-cs.com', 'Invoice 51', 'Invoice 51 amount due $51.00 MARKK' + box + '2', [w.pdf('k2' + box)]);
    await w.send(a); await w.idle(); await w.send(b); await w.idle(); w.fault = null; const q = (w.get('mg_quarantine', 'gc_guard_kv') || []).filter(x => x.box === box && x.status === 'held').length;
    ok(q === 0 && k >= 3 && w.kept('MARKK' + box + '1') > 0 && w.kept('MARKK' + box + '2') > 0, box + '@: a known sender is not held while the lists cannot be read', { held: q, reads: k, why: (w.get('mg_quarantine', 'gc_guard_kv') || []).filter(x => x.box === box).map(x => x.code + ':' + x.subject) }); }
  G._reset(); const u = w.mail('new@stranger-example.com', 'invoices@grayco-cs.com', 'Invoice 9', 'Invoice 9 amount due $9.00', [w.pdf('u9')]); await w.send(u); await w.idle(); ok((w.get('mg_quarantine', 'gc_guard_kv') || []).some(x => x.from.includes('stranger') && x.status === 'held') && /^waiting for an Admin/.test(row(u.data.email_id).what), 'a real stranger is still held', row(u.data.email_id).what); reset();
}
if (run('history')) {
  const e = w.mail('someone@private-example.com', 'mail@in.grayco-cs.com', 'Dinner PRIVATEWORD', 'see you at 7'); await w.send(e); await w.idle(); ok(!JSON.stringify(w.DB).includes('PRIVATEWORD') && !w.rows().some(r => r.id === e.data.email_id), 'a personal copy for the job e-mail history leaves nothing behind');
  if (T.keepApi) { await T.keepApi().finish(e, { ok: false, what: 'busy' }, 1); const r = row(e.data.email_id); ok(r.st === 'wait' && !JSON.stringify(r).includes('PRIVATEWORD') && !JSON.stringify(r).includes('someone@'), 'not read yet: only its number waits, no sender, no subject'); age(e.data.email_id); await pick(); } else ok(false, 'not read yet: kept');
}
const mk = { invoices: i => [inv, 'Invoice 7' + i, 'Invoice 7' + i + ' amount due $' + (100 + i) + '.00', [w.pdf('7' + i)]], receipts: i => [inv, 'Receipt 8' + i, 'Receipt total $' + (10 + i) + '.00', [w.pdf('rc' + i)]], bids: i => [sub, 'Bid for Tower ' + i, 'Our bid for drywall is $' + (4100 + i) + '.00', [w.pdf('bd' + i)]],
  leads: i => ['pat' + i + '@home' + i + '-example.com', 'Need a new roof ' + i, 'Hi, my name is Pat ' + i + '. I need a new roof at ' + (100 + i) + ' Sample St, Memphis TN 38104. Call 901-555-01' + String(10 + i), []], subs: i => [sub, 'Question ' + i, 'When can we start the drywall, part ' + i + '?', []] };
const count = (box, i) => { const m = 'ZZ' + box + i + 'Z'; return Object.entries(w.DB).filter(([k]) => !/mailin:|mg_|recv|mailcenter|mail_log|comms_log/i.test(k)).reduce((s, [k, v]) => { let l = v.value; if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) {} } l = Array.isArray(l) ? l : l && Array.isArray(l.v) ? l.v : [l]; const c = l.filter(x => JSON.stringify(x).includes(m)).length; return Math.max(s, c); }, 0); };
/* the flood limits are not what is tested from here on: wide open, and the counts of the parts above are forgotten */
const wide = () => { w.req(w.W + '_lib/mailguard.js')._reset(); w.put('mg_settings', { on: true, mail: { senderHour: 200, boxHour: 2000, allHour: 4000, maxFiles: 10, maxFileMB: 25, maxTotalMB: 50, dedupeDays: 30, knownMult: 5 } }, 'gc_guard_kv'); };
for (const box of Object.keys(mk)) if (run('many') || run(box)) for (const N of [10, 20, 50]) {
  reset(); const base = N * 100, es = Array.from({ length: N }, (_, k) => { const i = base + k, [f, s, t, a] = mk[box](i); return { i, e: w.mail(f, box + '@' + (box === 'subs' ? 'in.' : '') + 'grayco-cs.com', s, t + ' ZZ' + box + i + 'Z', a) }; });
  wide();
  const t0 = Date.now(), rs = await Promise.all(es.map(x => w.send(x.e))); await w.idle();
  const c = es.map(x => count(box, x.i)); ok(rs.every(r => r.status === 200) && c.every(x => x === 1), box + '@ ' + N + ' at once: every one filed, none twice', { filed: c.filter(x => x).length, twice: c.filter(x => x > 1).length, waiting: w.rows().filter(r => r.st === 'wait').length, ms: Date.now() - t0 });
}
if (run('storm')) for (const box of Object.keys(mk)) { if (process.argv[4] && process.argv[4] !== box) continue;   /* a bad database: a third of the saves fail, some are written although the answer never comes */
  reset(); if (T.setTry) T.setTry(() => 60, 1500); w.fault = m => { const x = Math.random(); return m === 'GET' ? (x < .05 ? 503 : 0) : x < .2 ? 503 : x < .3 ? 'lost' : x < .35 ? 'throw' : 0; };
  const es = Array.from({ length: 12 }, (_, k) => { const i = 90000 + k, [f, s, t, a] = mk[box](i); return { i, e: w.mail(f, box + '@' + (box === 'subs' ? 'in.' : '') + 'grayco-cs.com', s, t + ' ZZ' + box + i + 'Z', a) }; });
  const rs = await Promise.all(es.map(async x => { let r = null; for (let z = 0; z < 6; z++) { r = await w.send(x.e).catch(() => ({ status: 500 })); if (r.status < 500) break; } return r; })); await w.idle(); reset();
  for (let z = 0; z < 4; z++) { w.rows().forEach(r => r.st !== 'done' && age(r.id)); await pick(); }
  const c = es.map(x => count(box, x.i)); ok(c.every(x => x === 1), box + '@ on a bad database: every one filed once', { filed: c.filter(x => x).length, twice: c.filter(x => x > 1).length, open: w.rows().filter(r => r.st !== 'done').length, missing: es.filter((x, k) => c[k] !== 1).map(x => row(x.e.data.email_id).what) });
}
say((bad ? bad + ' FAILED of ' : 'all ok: ') + n); process.exit(bad ? 1 : 0);
