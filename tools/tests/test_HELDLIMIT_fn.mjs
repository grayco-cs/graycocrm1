/* HELDCHECK + PERSONWALL together (12/24): what waited and the limit per person.
   a: an approved message stopped by the 8-a-day limit stays held (never "waiting for a person", never "sent") and is looked at fresh the next day
   b: a customer with 10 held messages when data-entry mode (switched on again in January) ends: never more than 8 that day, nothing lost, nothing twice; old ones only as "Still send this?"
   Offline world, made-up people. Usage: node tools/tests/test_HELDLIMIT_fn.mjs */
import { createRequire } from 'module'; import path from 'path';
const require = createRequire(import.meta.url), W = await import('./custportal_world.mjs');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 900))); };
const s0 = x => String(x.addedAt || x.updatedAt).slice(0, 10), S = W.S; W.setAt('2027-01-12T18:00:00Z'); W.fullClock();
const C = require(path.join(W.FNDIR, 'portal.js'))._core, P = require(path.join(W.FNDIR, '_lib/pause.js')), PW = require(path.join(W.FNDIR, '_lib/personwall.js')), TO = S.customer.email;
const fresh = () => { C._reset(); if (W.resetCaches) W.resetCaches(); try { P.reset(); } catch (e) {} }, q = () => W.get('gc_approval_queue') || [], card = id => q().find(x => x.id === id), mails = () => W.RESEND.filter(m => !/@grayco-cs\.com/.test(JSON.stringify(m.to || '')));
const appr = async id => { fresh(); return W.handlerCall('portal', { action: 'approval', op: 'approve', id }, { Authorization: 'Bearer good-admin' }); };
W.seedSample({ photos: 0, crmDocs: false }); const cp = o => JSON.parse(JSON.stringify(o)), K0 = cp(W.KV), T0 = cp(W.TABLES), back = (o, z) => { Object.keys(o).forEach(k => { if (!(k in z)) delete o[k]; }); Object.assign(o, cp(z)); };
function world(iso, paused){ W.setAt(iso); back(W.KV, K0); back(W.TABLES, T0); W.TABLES.gc_portal_lock = []; W.RESEND.length = 0; W.put('gc_approval_queue', []); W.put('gc_office_tasks', []); W.put('gc_automation_pause', paused ? { on: true, at: '2026-12-01T12:00:00Z', since: '2026-12-01T12:00:00Z', by: 'x' } : { on: false }); fresh(); }
const inv = o => Object.assign({ id: 'N1', pid: S.pid, invNum: '1042', type: 'client', amt: 900, status: 'sent', createdAt: '2027-01-12T17:00:00Z', date: '2027-01-12', dueDate: '2027-02-11', due: '2027-02-11', updatedAt: '2027-01-12T17:00:00Z' }, o);
const queue = async o => { fresh(); await C.queueApproval(Object.assign({ pid: S.pid, jobName: 'Sample', pm: null, to: TO, attachments: [], meta: {} }, o)); }, at = (d, h, m) => new Date(Date.parse(d + 'T15:00:00Z') + (h - 9) * 3600e3 + m * 60e3).toISOString();
const day = async (d, from) => { const b = mails().length; for (let i = 0; i < 48; i++) { const t = at(d, 9, (from || 5) + i * 10); W.setAt(t); fresh(); await C.releaseScheduled({}); } return mails().length - b; };
const auto = id => W.put('gc_approval_queue', q().map(x => x.id === id ? Object.assign({}, x, { autoApproved: true }) : x));
// one copy: the lines of the daily limit came in from two branches
{ const src = (await import('fs')).readFileSync(new URL('../../netlify/functions/portal.js', import.meta.url), 'utf8'), cnt = rx => (src.match(rx) || []).length;
  const c = ['CAP_SAY', 'capNext', 'capHoldOn', 'aqSendHold'].map(k => cnt(new RegExp('(?:const|let|var|function)\\s+' + k + '\\b', 'g')) + cnt(new RegExp('(?:^|[;{}]\\s*)' + k + '\\s*=(?!=)', 'gm')));
  ok(c.every(x => x === 1), 'one copy of CAP_SAY, capNext, capHoldOn and aqSendHold in portal.js', c); }
// a
for (const change of [false, true]) {
  world('2027-01-13T02:30:00Z'); W.put('invoices', []); W.put('invs', [inv()]); fresh(); await C.queueInvoiceMail('N1', { email: 'admin.sample@grayco-cs.com' }); await appr('appr_inv_N1'); auto('appr_inv_N1');
  W.setAt(at('2027-01-13', 9, 1)); for (let i = 0; i < 8; i++) await PW.gate('email', [TO], { triggered: true });
  const n1 = await day('2027-01-13'), c1 = cp(card('appr_inv_N1')); if (change) W.put('invs', [inv({ amt: 400, updatedAt: '2027-01-13T23:00:00Z' })]);
  const n2 = await day('2027-01-14'), c2 = card('appr_inv_N1');
  if (!change) { ok(n1 === 0 && c1.status === 'scheduled' && Date.parse(c1.releaseAt) === Date.parse('2027-01-14T15:00:00Z') && /most automatic messages/.test(c1.log.slice(-1)[0].what) && c1.log.filter(y => /most automatic messages/.test(y.what)).length === 1, 'a1 stopped by the limit: stays held for the next morning, the card says why, once', [n1, c1.status, c1.releaseAt, c1.lastError, c1.log.slice(-2)]);
    ok(n2 === 1 && c2.status === 'sent', 'a2 …nothing changed: it goes the next day, once', [n2, c2.status, c2.lastError]); }
  else ok(n1 === 0 && n2 === 0 && c2.status === 'waiting' && /changed since it was approved.*\$900\.00.*\$400\.00/.test(c2.lastError), 'a3 …the amount changed in the evening: looked at fresh, not sent, back to a person', [n1, n2, c2.status, c2.lastError]);
}
// b
for (const by of ['a person', 'the automatic rule']) {
  world('2027-01-06T17:00:00Z', true); W.put('gc_automation_pause', { on: true, at: '2027-01-06T12:00:00Z', since: '2027-01-06T12:00:00Z', by: 'x' }); fresh(); for (let i = 1; i <= 3; i++) { await queue({ id: 'OLD' + i, kind: 'document', subject: 'Old paper ' + i, html: '<p>Old paper number ' + i + '</p>', meta: { ref: 'O' + i } }); await appr('OLD' + i); }
  W.setAt('2027-01-19T17:00:00Z'); for (let i = 1; i <= 10; i++) { await queue({ id: 'H' + i, kind: 'document', subject: 'Paper ' + i, html: '<p>Paper number ' + i + '</p>', meta: { ref: 'T' + i } }); await appr('H' + i); if (by !== 'a person') auto('H' + i); }
  W.setAt('2027-01-22T14:00:00Z'); W.put('gc_automation_pause', { on: false, at: '2027-01-22T14:00:00Z' });
  const n = []; for (const d of ['2027-01-22', '2027-01-23', '2027-01-24', '2027-01-25', '2027-01-26', '2027-01-27']) n.push(await day(d));
  const subj = mails().map(m => m.subject), h = q().filter(x => /^H/.test(x.id)), old = q().filter(x => /^OLD/.test(x.id)), td = (W.get('gc_office_tasks') || []).filter(x => /still send/i.test(x.label || ''));
  console.log('INFO ' + by + ' approved them: per day ' + n.join(' ') + ' · cards ' + h.map(x => x.status).join(' '));
  if (by === 'a person') ok(Math.max(...n) === 3 && n.reduce((a, b) => a + b, 0) === 10 && n[5] === 0, 'b a person: at most 3 a day, all 10 have gone after 5 days', n);
  ok(Math.max(...n) <= 8 && new Set(subj).size === subj.length && h.every(x => x.status === 'sent' ? subj.some(y => y.includes('Paper ' + x.id.slice(1))) : /^(scheduled|waiting)$/.test(x.status)), 'b ' + by + ': 10 held, never more than 8 on one day, nothing twice, every other one still on the list', [n, subj, h.map(x => [x.id, x.status, x.lastError])]);
  ok(!subj.some(x => /Old/.test(x)) && old.every(x => x.status === 'waiting' && x.stillSend) && /\b3 messages/.test(td[0].label) && new Set(td.map(x => s0(x))).size === td.length, 'b ' + by + ': the 3 old ones are only asked about; at most one To-Do a day', [old.map(x => [x.status, x.lastError]), td.map(x => x.label)]);
}
console.log(`HELDLIMIT ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
