/* A draft customer invoice nobody sent stays a draft (patch DRAFTDATE).
   Before: some seconds after the CRM opened, the page's "fill in client and PO" pass gave it its invoice date as sent date, and the invoice check then
   called it Sent (or Past due). The customer could see it in the portal, got the automatic "your invoice is ready" text, and it counted as owed.
   The same for one waiting for approval or in review, and for the older slider draw; really sent and imported invoices come out as before.
   1 the page's own two passes, cut from index.html   2 the real server functions on the offline portal world: portal, amount due, text, past-due list
   Made-up people; texts are recorded here, never sent. */
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import vm from 'vm';
const require = createRequire(import.meta.url);
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550000' });
const W = await import('./custportal_world.mjs'), S = W.S, FN = W.FNDIR, SMS = [], wf = globalThis.fetch;
globalThis.fetch = async (url, o) => { const u = new URL(String(url)); if (u.hostname === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(String((o || {}).body || '')))); return { ok: true, status: 201, json: async () => ({ sid: 'SM' + SMS.length }), text: async () => '{}', headers: { get: () => 'application/json' } }; } return wf(url, o); };
const P = require(path.join(FN, '_lib/pause.js')); P.install(); if (P._hold) P._hold.until = 0;   /* HOLDREMIND has its own test; this one checks the texts themselves */
 const clock = () => Date.now();
try { require(path.join(FN, '_lib/smsalert.js'))._D.now = clock; } catch (e) {} try { require(path.join(FN, '_lib/custquiet.js'))._t.setNow(clock); } catch (e) {} try { P._clock.now = clock; } catch (e) {}
W.setAt('2026-12-22T16:00:00Z'); if (W.fullClock) W.fullClock(); W.seedSample({ photos: 0 }); W.put('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', by: 'office' });
/* the page's own two passes, cut from index.html */
const h = fs.readFileSync(path.join(process.argv[2] || W.ROOT, 'index.html'), 'utf8');
const i0 = h.indexOf('Backfill client + PO on client invoices'), a0 = h.indexOf('(function(){', i0), bf = h.slice(a0, h.indexOf('</script>', a0));
const n0 = h.lastIndexOf('<script', h.indexOf('window._gcNormalizeInvoice = function')), n1 = h.indexOf('>', n0) + 1, nm = h.slice(n1, h.indexOf('</script>', n1));
const page = l => { let list = JSON.parse(JSON.stringify(l)); const st = new Proxy(function(){}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : st, apply: () => st, set: () => true });
  const RD = Date, D2 = class extends RD { constructor(...a) { super(...(a.length ? a : [Date.now()])); } static now() { return Date.now(); } };
  const w = { console: { log() {}, warn() {} }, setTimeout() {}, setInterval() {}, Date: D2, document: st, localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, _setInvoices: v => { list = typeof v === 'function' ? v(list) : v; } };
  try { w.GCSentProof = require(path.join(W.ROOT, 'sentproof-core.js')); } catch (e) {}
  w._crm = { projects: W.get('projects'), get invoices() { return list; } }; w.window = w; vm.createContext(w); vm.runInContext(bf, w); w._gcBackfillInvoiceClientPO(); try { vm.runInContext(nm, w); } catch (e) {} list.forEach(x => w._gcNormalizeInvoice(x)); return list; };
const C = require(path.join(FN, 'portal.js'))._core, fresh = () => { C._reset(); W.resetCaches && W.resetCaches(); P.reset(); };
let n = 0, bad = 0; const ok = (c, l, x) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + l + (c ? '' : ' ' + JSON.stringify(x).slice(0, 400))); };
const mk = (id, days, o) => { const d = new Date(Date.now() - days * 864e5).toISOString(); return Object.assign({ id, pid: S.pid, invNum: id, type: 'client', amt: 1200, status: 'draft', createdAt: d, date: d.slice(0, 10) }, o); };
const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
W.TABLES.gc_portal.find(r => r.token === S.link).last_viewed_at = '2026-10-01T00:00:00Z';
const L = page([mk('D0', 0.1), mk('D2', 2), mk('D45', 45), mk('D80', 80), mk('P1', 2, { status: 'pending' }), mk('R1', 2, { status: 'pm_review' }), mk('W1', 2, { coWait: { at: 'x' } }), mk('S9', 2, { status: 'sent' }),
  mk('P45', 45, { status: 'pending' }), mk('R45', 45, { status: 'pm_review' }), mk('P2', 2, { status: 'pending', sentDate: day(2), due: day(-28) }), mk('A1', 40, { createdBy: 'auto-draw', sentDate: day(40), due: day(10) }),
  mk('Q45', 45, { status: 'pending', source: 'QuickBooks', qbId: '77' }), mk('H45', 45, { status: 'pending', importedHistory: true }), mk('N45', 45, { status: 'pending', _approvedBy: 'Dana Pm', _approvedAt: 'x' }), mk('S45', 45, { status: 'sent', sentDate: day(45) }), mk('X45', 45, { status: 'draft', sentDate: day(45), sentBy: 'Dana Pm' }), mk('B1', 45, { sentBy: 'Dana Pm', sendLog: [{ by: 'Dana Pm', at: day(44) }] }), mk('B2', 45, { sentAt: day(44) + 'T15:00:00Z', emailedAt: day(44) + 'T15:00:00Z', _approvedBy: 'Dana Pm', _approvedAt: day(44) + 'T15:00:00Z' }), mk('PP', 45, { status: 'pending', payments: [{ amount: 100 }] })]), of = id => L.find(x => x.id === id), D = ['D0', 'D2', 'D45', 'D80'];
console.log('1 the page');
ok(D.every(id => of(id).status === 'draft' && !of(id).sentDate && !of(id).due), 'a draft made today, 2, 45 and 80 days ago: still a draft, no sent date, no due date', D.map(id => [id, of(id).status, of(id).sentDate, of(id).due]));
ok(!of('W1').sentDate, 'waiting for change-order work: no sent date', of('W1')); ok(of('P1').status === 'pending' && of('R1').status === 'pm_review', 'waiting for approval, in review: they keep their status', [of('P1'), of('R1')]);
ok(!!of('D2').client && !!of('D2').po, 'its client and PO are still filled in', of('D2'));
ok(of('S9').sentDate && of('S9').due, 'an older sent invoice without dates: filled in as before', of('S9'));
ok(['P45', 'P2'].every(id => of(id).status === 'pending') && of('R45').status === 'pm_review' && !of('P45').sentDate && !of('R45').sentDate, 'waiting for approval or in review for 45 days, never sent: not Overdue, no sent date', ['P45', 'P2', 'R45'].map(id => [id, of(id).status, of(id).sentDate]));
ok(['B1', 'B2'].every(id => of(id).status === 'draft' && !of(id).sentDate), 'sent once, then put back to draft by a person: it stays a draft', ['B1', 'B2'].map(id => [id, of(id).status, of(id).sentDate]));
ok(of('A1').status === 'draft', 'the older slider draw already saved with a sent date: still a draft', of('A1'));
ok(['Q45', 'H45', 'N45', 'S45', 'X45', 'PP'].every(id => of(id).status === 'overdue'), 'really sent, imported, or part paid: Overdue after 30 days, as before', ['Q45', 'H45', 'N45', 'S45', 'X45', 'PP'].map(id => [id, of(id).status]));
console.log('2 the customer (the approvals card is not made yet)');
const NS = D.concat(['P1', 'R1', 'P45', 'R45', 'P2', 'A1', 'B1', 'B2']); W.put('invs', L.filter(x => NS.includes(x.id))); W.put('invoices', []); W.put('gc_approval_queue', []); fresh();
const m = (await W.handlerCall('portal', { action: 'view', preview: true }, { 'x-portal-token': S.link })).data.money;
ok(!m.invoices.some(x => NS.includes(x.id)) && !(m.due > 0), 'the portal: none of them, nothing due', [m.due, m.invoices.map(x => x.id)]);
fresh(); for (const k of ['automations', 'custmsg', 'nocommtext']) try { require(path.join(FN, '_lib/' + k + '.js'))._t.reset(); } catch (e) {}
await require(path.join(FN, '_lib/custtext3.js')).sweep({}); ok(!SMS.length, 'no "your invoice is ready" text', SMS.map(x => String(x.Body).slice(0, 70)));
/* one the customer has already seen (it stays in the portal), waiting for approval again, its old due date long past */
W.put('gc_inv_seen', [{ id: '_start' }, { id: 'P2' }]); W.put('invs', [Object.assign({}, of('P2'), { due: day(5), dueDate: day(5) })]); fresh();
{ const q = (await W.handlerCall('portal', { action: 'view', preview: true }, { 'x-portal-token': S.link })).data.money, x = q.invoices.find(y => y.id === 'P2'); ok(x && x.status === 'Not due yet' && q.due === 0, 'seen before, waits for approval again: "Not due yet", nothing due', [q.due, x]); }
const LC = require(path.join(W.ROOT, 'liennotice-core.js')), R = LC.rank({ projects: W.get('projects'), invs: L.filter(x => NS.includes(x.id)) }, '2026-12-22', { admin: 1, kind: 'admin' }).rows; ok(!R.length, 'not on the Past-due ranking', R.map(x => x.invId + ' ' + x.days + 'd'));
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
