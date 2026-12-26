/* A sub sends an invoice in the portal; the office voids it, deletes it, or books the same invoice from the e-mail: the sub's portal does not show it as
   waiting money, and it does not use up the agreement. Real code (netlify/functions/portal-access.js), made-up job.
   run: TZ=America/Chicago node tools/tests/test_SUBINVOFF_fn.mjs */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), A = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const W = await import(A + '/tools/tests/custportal_world.mjs'); W.setDay(); W.seedSample({ photos: 0, crmDocs: false }); const S = W.S, PA = require(A + '/netlify/functions/portal-access.js');
let bad = 0, n = 0; const ok = (c, t, x) => { n++; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 400))); };
const SUB = { id: 'SUB1', name: S.sub, company: S.sub, trade: 'Framing', email: 'sub@example.com', coi: true, insExp: '2027-06-01', wc: true, wcExp: '2027-06-01', w9: true };
W.put('subs', [SUB]); W.put('gc_sub_portal_settings', { invPhotoMin: 0 });
const ev = (id, no, amt) => ({ id, kind: 'invoice', project_id: S.pid, sub_id: 'SUB1', data: { subName: S.sub, invId: 'SPI_' + id, amount: amt, invNum: no, recvDate: '2026-10-20', files: [] }, applied_at: '2026-10-20T16:00:00Z', created_at: '2026-10-20T15:00:00Z' });
W.TABLES.gc_sub_event = [ev('EAAAAAA1', '104', 4000)];
const iv = o => Object.assign({ id: 'SPI_EAAAAAA1', type: 'sub', pid: S.pid, sub: S.sub, subId: 'SUB1', invNum: '104', amt: 4000, status: 'received', recvDate: '2026-10-20' }, o);
async function look(invs, tomb){ W.put('invs', invs); W.put('gc_tombstones', tomb || {}); const data = await PA._acct.crmData(true), sub = PA._acct.subById(data, 'SUB1');
  const ctx = { data, sub, jobs: data.projects.filter(p => p.id === S.pid), scopes: [], custList: [], preview: false }, h = await PA._subplans.pHome(ctx);
  const m = await PA._subreview.partnerAction('p-invoice-make', { projectId: S.pid, op: 'check', lines: [{ desc: 'Framing, final part', qty: 1, price: 4500 }] }, ctx);
  return { list: h.invoices.map(x => x.number + ' ' + x.state), sub: h.money.submitted, used: m.agreement.invoiced }; }
let r = await look([iv()]); ok(r.list.join() === '104 submitted' && r.sub === 4000 && r.used === 4000, 'sent and filed: waiting, counted', r);
r = await look([]); ok(r.list.join() === '104 submitted' && r.used === 4000, 'sent, not filed yet: waiting, counted', r);
r = await look([iv({ status: 'void', archived: true })]); ok(r.list.join() === '104 void' && !r.sub && !r.used, 'the office voided it: cancelled, not counted', r);
r = await look([], { 'invs:SPI_EAAAAAA1': 1 }); ok(r.list.join() === '104 void' && !r.sub && !r.used, 'the office deleted it: cancelled, not counted', r);
const mailed = iv({ id: 'ML_104', status: 'paid', paid: true, paidDate: '2026-10-30', recvDate: '2026-10-19', source: 'email' });
r = await look([mailed]); ok(r.list.join() === '104 paid' && !r.sub && r.used === 4000, 'the same invoice came by e-mail and is paid: once', r);
r = await look([mailed, iv({ status: 'void' })]); ok(r.list.join() === '104 paid' && r.used === 4000, 'the portal copy voided as a double: once', r);
W.TABLES.gc_sub_event = [ev('EAAAAAA1', '', 4000)]; r = await look([iv({ id: 'ML_1', invNum: '', status: 'approved', source: 'email' })]); ok(r.list.length === 1 && r.used === 4000, 'no number on it, same job and amount in the same days: once', r);
W.TABLES.gc_sub_event = [ev('EAAAAAA1', '104', 4000), ev('EAAAAAA2', '105', 4000)]; r = await look([mailed]); ok(r.list.sort().join() === '104 paid,105 submitted' && r.used === 8000, 'a second real invoice for the same amount stays', r);
W.TABLES.gc_sub_event = [ev('EAAAAAA1', '104', 4000)]; W.put('subs', [SUB, Object.assign({}, SUB, { id: 'SUB2', name: 'Other Made Up Co', company: 'Other Made Up Co', email: 'other@example.com' })]);
r = await look([iv({ subId: 'SUB2', sub: 'Other Made Up Co' })]); ok(!r.list.length && !r.used, 'the office moved it to another sub: not this one\'s money', r);
console.log(bad ? bad + ' of ' + n + ' FAILED' : 'all ok ' + n); process.exit(bad ? 1 : 0);
