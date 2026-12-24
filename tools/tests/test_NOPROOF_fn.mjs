// 🧮 Data check: "marked sent, no record that it was sent" (patch NOPROOF, 12/24). Made-up data, no network, no browser.
// Usage: node tools/tests/test_NOPROOF_fn.mjs
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import vm from 'vm'; import { fileURLToPath } from 'url';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), require = createRequire(import.meta.url), f = n => fs.readFileSync(path.join(R, n), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); };
const h = f('index.html'), any = new Proxy(function () {}, { get: (_, p) => p === Symbol.toPrimitive ? () => '' : any, apply: () => any, set: () => true });
const mk = (id, o) => Object.assign({ id, pid: 'J1', invNum: id, type: 'client', amt: 500, status: 'sent', date: '2026-12-01', sentDate: '2026-12-01', due: '2026-12-31', dueDate: '2026-12-31', client: 'Sample Customer', createdAt: '2026-12-01T15:00:00Z' }, o);
const US = [{ id: 'U1', name: 'Pat Pm', email: 'pat@example.test', role: 'Project Manager' }, { id: 'U2', name: 'Olive Office', email: 'olive@example.test', role: 'Office Manager' }, { id: 'U3', name: 'Avery Apm', email: 'avery@example.test', role: 'APM' }];
const JOBS = [{ id: 'J1', name: 'Demo kitchen', pm: 'Pat Pm', pmEmail: 'pat@example.test', apm: 'Avery Apm', status: 'active' }, { id: 'J2', name: 'Demo bath', pm: 'Somebody Else', status: 'active' }];
function page(user, invoices, o) {
  o = o || {}; const boxes = [], node = () => { const n = { style: {}, setAttribute() {}, getAttribute: () => '', remove() {}, appendChild() {}, querySelector: () => null, addEventListener(t, g) { n.on = g; } }; return n; };
  const w = { console: { log() {}, warn() {}, error() {} }, setTimeout: g => { g(); }, localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, MutationObserver: function () { this.observe = () => {}; }, location: { hash: '' }, Date,
    document: { head: node(), documentElement: node(), body: { appendChild(n) { boxes.push(n); } }, createElement: node, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} },
    _crm: { projects: JOBS, invoices, users: US, currentUser: US.find(u => u.email === user) }, __GC_AUTH__: { email: () => user, isAdmin: () => false }, _gcCanSeeMoney: () => /olive/.test(user), _gcCustApprovals: () => ({ loadedAt: o.noCards ? 0 : 1, all: o.cards || [] }), fetch: async () => ({ ok: true, text: async () => '{}', json: async () => [] }) };
  w.window = w; w.self = w; w._setInvoices = g => { w._crm.invoices = g(w._crm.invoices); }; vm.createContext(w);
  for (const n of ['onesource-core.js', 'sentproof-core.js', 'acctans-core.js']) vm.runInContext(f(n), w);
  { const a = h.lastIndexOf('<script', h.indexOf('window._gcNormalizeInvoice = function')), b = h.indexOf('>', a) + 1, d = w.document; w.document = any; try { vm.runInContext(h.slice(b, h.indexOf('</script>', b)), w); } catch (e) {} w.document = d; }
  { const a = h.indexOf('window._gcMarkInvoiceSentFromField = function'); let i = h.indexOf('{', a), n = 0; for (; ; i++) { if (h[i] === '{') n++; else if (h[i] === '}' && !--n) break; } vm.runInContext(h.slice(a, i + 1), w); }
  vm.runInContext(f('invsend.js'), w); vm.runInContext(f('onesource.js'), w); w.toasts = []; w.showToast = m => w.toasts.push(m);
  return { w, list: pid => (pid ? w._gcOneSrc.flags(pid) : w._gcOneSrc.all().flags).filter(x => x.code === 'no_proof'), yes: () => { const b = boxes.pop(); b.on({ target: { closest: q => q === '[data-os-yes]' ? {} : null } }); return b.innerHTML; }, inv: id => w._crm.invoices.find(x => x.id === id) };
}
const OFF = 'olive@example.test', PM = 'pat@example.test', ids = l => l.map(x => x.where.id).sort().join();
const ALL = () => [mk('A'), mk('B', { status: 'overdue', due: '2026-12-20', dueDate: '2026-12-20' }), mk('C', { pid: 'J2' }),
  mk('K1', { sentBy: 'Pat Pm' }), mk('K2', { emailedAt: '2026-12-01T16:00:00Z' }), mk('K3', { importedHistory: true }), mk('K4', { status: 'partial', payments: [{ amt: 100 }] }), mk('K5', { status: 'paid', paid: true }), mk('K6', { status: 'draft', sentDate: '' }),
  mk('K7', { status: 'void' }), mk('K8', { type: 'sub' }), mk('K9'), mk('K10'), mk('K11', { _approvedBy: 'Pat Pm', _approvedAt: '2026-12-01T15:00:00Z' }), mk('K12', { status: 'pending', sentDate: '' }), mk('K13', { source: 'quickbooks' }), mk('K14', { pid: 'GONE' }), mk('K15', { autoSentAt: '2026-12-24T15:00:00Z' })];
const CARDS = [{ id: 'appr_inv_K9', kind: 'invoice', status: 'sent', meta: { invoiceId: 'K9' }, approvals: [{ by: 'Pat Pm', email: PM, role: 'pm' }] }, { id: 'appr_inv_K10', kind: 'invoice', status: 'waiting', meta: { invoiceId: 'K10' } }];
let P = page(OFF, ALL(), { cards: CARDS }), l = P.list();
ok(ids(l) === 'A,B,C', 'the office sees every invoice marked sent without a record; e-mailed, approved, imported, paid, draft, void, sub bills and waiting ones are not listed', ids(l));
ok(l.every(x => /No record that it was sent/.test(x.what) && !/not sent|nobody sent|unsent|QuickBooks/i.test(x.what)), 'the words: "No record that it was sent", never "not sent"', l.map(x => x.what));
ok(l[0].fix.label === 'Send' && l[0].more.map(x => x.label).join() === 'I already gave it to them,Put back to draft', 'three buttons', l[0]);
ok(!page(OFF, ALL(), { cards: CARDS, noCards: true }).list().length, 'the approvals are not loaded: nothing is said');
let Q = page(PM, ALL(), { cards: CARDS }); ok(ids(Q.list('J1')) === 'A,B' && !Q.list('J2').length, 'a PM sees those of his own job, not another PM’s', [ids(Q.list('J1')), ids(Q.list('J2'))]);
ok(!page('avery@example.test', ALL(), { cards: CARDS }).list('J1').length, 'an APM sees none');
const before = JSON.stringify(P.w._crm.invoices); P.list(); ok(JSON.stringify(P.w._crm.invoices) === before, 'looking at the list changes nothing');
P.w._gcOneSrc.act(l.find(x => x.where.id === 'A').more[1]); ok(P.inv('A').status === 'sent', 'put back to draft: asks first'); let t = P.yes();
{ const a = P.inv('A'); ok(a.status === 'draft' && !a.sentDate && !a.due && /Olive Office/.test(a.draftBy) && a.updatedAt > '2026-12-24' && !/Delete/.test(t), 'then it is a draft: no sent date, no counted due date, who did it', a); P.w._gcNormalizeInvoice(a); ok(P.inv('A').status === 'draft', '… and the page’s own check leaves it a draft'); }
{ const S = P.w.GCAcctAns.send, on = S.on, ga = S.goesAlone; S.on = () => true; S.goesAlone = () => true; P.w._gcInvSend.sweep(Date.parse('2027-02-10T16:00:00Z')); ok(P.inv('A').status === 'draft', '… and it never goes out by itself after February 1'); S.on = on; S.goesAlone = ga; }
P.w._gcOneSrc.act(l.find(x => x.where.id === 'B').more[0]); t = P.yes(); { const b = P.inv('B'); ok(b.status === 'overdue' && b.sentBy === 'Olive Office' && b.handedAt && b.sentDate === '2026-12-01' && b.due === '2026-12-20' && /No text or e-mail goes out now/.test(t), 'I already gave it to them: who and when are on it, its dates stay', b); }
ok(ids(P.list()) === 'C', 'both are off the list', ids(P.list()));
P = page(OFF, [mk('D', { due: '2026-12-16', dueDate: '2026-12-16', dueTyped: true })]); P.w._gcOneSrc.act(P.list()[0].more[1]); P.yes(); ok(P.inv('D').status === 'draft' && P.inv('D').due === '2026-12-16', 'a due date a person typed stays', P.inv('D'));
let asked = ''; P = page(OFF, [mk('E')]); P.w._gcInvSend.ask = id => { asked = id; }; P.w._gcOneSrc.act(P.list()[0].fix); ok(asked === 'E' && P.inv('E').status === 'sent', 'Send opens the Send window, nothing goes by itself');
ok(/!s\(r\.handedAt\)/.test(f('netlify/functions/_lib/custtext3.js')), 'no "invoice is ready" text for one that was handed over');
console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
