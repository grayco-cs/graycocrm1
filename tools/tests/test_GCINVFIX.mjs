// test_GCINVFIX.mjs [build-dir] [shot-dir] — patch GCINVFIX (owner 12/4: Accounting → Needs a match listed "Sub invoice: GrayCo
// Construction Services · $375.00 · e-mailed — it does not say GrayCo owes it"). Those are GrayCo's OWN customer invoices a PM made and
// e-mailed to invoices@ from his @grayco-cs.com address, kept before patch PMINV (their stored read still says sub invoice).
// Made-up data only; nothing leaves the computer (Supabase is faked at fetch()).
//   F. function level (_lib/money-mail.js): pmOld / pmOwn (who and what counts), pmRecheck — the PMINV rule on the STORED record
//      (no mail fetched again), the job match (close spellings, the sender's own job first, then the subject / file name), an invoice #
//      the CRM has → dup, filed / set aside / receipts / real subs untouched, once only (pmSent is set), a busy save still shows right.
//   P. page level (office, Accounting, bid-inbox's real handler): opening Needs a match re-checks the stored records; the certain one is
//      filed as a CLIENT invoice on its job (as a new PM invoice); the uncertain one is listed as "GrayCo invoice to a customer" and a
//      picked job files a client invoice; a real sub's invoice is still a sub invoice; no record doubled, nothing made twice.
//   S. the page's safety net: a stored record with GrayCo as the vendor sent by a GrayCo person (the server not updated) is never
//      labelled / taken / placed as a sub invoice or booked as a bill.
//   Z. no page errors, no alert / confirm.
import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '';
const FN = path.join(BUILD, 'netlify/functions');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 1500) : '')); } };
const MM = require(FN + '/_lib/money-mail.js');
const clone = v => JSON.parse(JSON.stringify(v));
const PM = 'pat.pm@grayco-cs.com', PM2 = 'lee.pm@grayco-cs.com', OFFICE = 'office@grayco-cs.com';
const GC = 'GrayCo Construction Services';
const at = h => new Date(Date.now() - h * 3600e3).toISOString();
/* a record as patch SUBINV kept it before PMINV: kind sub_invoice, payee sub, route review, no pmSent key */
function oldRec(id, o){
  const read = Object.assign({ vendor: GC, invoiceNumber: '', invoiceDate: '2026-12-03', total: 375, customer: '', jobAddress: '', po: '', lines: [], isInvoice: true, weOwe: false }, o.read || {});
  return { id, kind: o.kind || 'sub_invoice', at: o.at || at(5), from: o.from || PM, fromName: o.fromName || 'Pat Pm', subject: o.subject || 'Invoice', text: '', via: 'invoices@',
    files: o.files || [{ name: 'invoice.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + id.slice(3).padEnd(64, '0') + '.pdf', sha: id.slice(3).padEnd(64, '0') }],
    forwardedBy: o.forwardedBy || undefined,
    si: Object.assign({ v: 1, route: 'review', why: 'it does not say GrayCo owes it (paid, a statement or not an invoice)', payee: 'sub', kind: 'sub_invoice', jobBy: '', read,
      sub: o.sub || { id: 'V-GC', name: GC, conf: 92, why: 'the name' }, job: null, top: [], certain: false, dup: null, fromEmail: o.from || PM, fromName: o.fromName || 'Pat Pm', subject: o.subject || 'Invoice', forwardedBy: o.forwardedBy || '' }, o.si || {}) };
}
const PROJECTS = [
  { id: 'PJ1', name: 'Annandale Building 29', client: 'Annandale Apartments LLC', pm: 'Pat Pm', address: '29 Demo Loop, Memphis, TN 38103', status: 'active', autoPO: 'A291' },
  { id: 'PJ2', name: 'Annandale Clubhouse', client: 'Annandale Apartments LLC', pm: 'Lee Pm', address: '1 Demo Loop, Memphis, TN 38103', status: 'active', autoPO: 'A100' },
  { id: 'PJ3', name: 'Belmont Repairs', client: 'Belmont Owners Assn', pm: 'Lee Pm', address: '300 Demo Ave, Memphis, TN 38104', status: 'active', autoPO: 'B300' },
  { id: 'PJ4', name: 'Ridgeway Roof', client: 'Carla Ridgeway', pm: 'Pat Pm', address: '418 Demo Cove, Cordova, TN 38016', status: 'active', autoPO: 'R505' }];
for (let i = 5; i < 15; i++) PROJECTS.push({ id: 'PJ' + i, name: 'Filler Job ' + i, client: 'Client' + i + ' Person' + i, address: (1000 + i) + ' Filler Ln, Memphis, TN 38111', status: 'active', autoPO: 'F' + (700 + i), pm: 'Lee Pm' });
const DATA = { projects: PROJECTS, invs: [], invoices: [{ id: 'INV-OLD', type: 'client', pid: 'PJ3', invNum: '1044', amt: 220 }], gc_deleted_projects: [] };

console.log('F. function level');
{
  const own = oldRec('MM-00000000000000f1', { read: { customer: 'Annadale Apts', invoiceNumber: '1042' } });
  ok(MM.pmOld(own, {}) && MM.pmOwn(own), 'F1 a stored PM GrayCo invoice (sub_invoice, no pmSent) is an old record of GrayCo\'s own paper');
  ok(!MM.pmOld(own, { [own.id]: { done: true } }), 'F2 one already filed / set aside (done) is left as it is');
  ok(!MM.pmOwn(oldRec('MM-00000000000000f2', { from: 'billing@demo-plumbing.test', read: { vendor: GC } })), 'F3 GrayCo on the paper but sent from outside GrayCo → not ours to change');
  ok(!MM.pmOwn(oldRec('MM-00000000000000f3', { read: { vendor: 'Demo Plumbing LLC' }, sub: { id: 'S1', name: 'Demo Plumbing LLC', conf: 95 } })), 'F4 a PM forwarding a sub\'s own bill (the sub is the vendor) → still a sub invoice');
  ok(!MM.pmOwn(oldRec('MM-00000000000000f4', { read: { vendor: 'GrayCo (bill to)' }, sub: { id: 'S1', name: 'Demo Plumbing LLC', conf: 90 } })), 'F5 GrayCo read as the vendor but the paper is a known sub\'s (sub 90%) → not changed');
  ok(!MM.pmOwn(oldRec('MM-00000000000000f5', { forwardedBy: 'outside@demo.test' })), 'F6 forwarded by someone outside GrayCo → not changed');
  ok(!MM.pmOld(oldRec('MM-00000000000000f6', { kind: 'receipt' }), {}), 'F7 a receipt is never re-checked');
  ok(!MM.pmOld(Object.assign(oldRec('MM-00000000000000f7', {}), { si: Object.assign(oldRec('MM-00000000000000f7', {}).si, { pmSent: '' }) }), {}), 'F8 a record read after PMINV (it has pmSent) is never re-checked');

  const list = [
    own,                                                                                                                        // Annadale → PJ1 (Pat's own job, not Lee's clubhouse)
    oldRec('MM-00000000000000a2', { subject: 'Gryaco building 29-12', files: [{ name: 'Gryaco building 29-12.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ref: 'sb:crm-files/' + 'b'.repeat(64) + '.docx' }], read: { total: 512.5, invoiceNumber: '1043' } }),
    oldRec('MM-00000000000000a3', { read: { customer: 'Belmont', invoiceNumber: '1044', total: 220 }, from: PM2, fromName: 'Lee Pm' }),       // already in ▥ Invoices
    oldRec('MM-00000000000000a4', { from: 'ap@demo-plumbing.test', fromName: 'Demo Plumbing', read: { vendor: 'Demo Plumbing LLC', total: 900 }, sub: { id: 'S1', name: 'Demo Plumbing LLC', conf: 95 } }),
    oldRec('MM-00000000000000a5', { read: { customer: 'Ridgeway', total: 88 } }),                                              // set aside earlier
    oldRec('MM-00000000000000a6', { subject: 'Invoice', files: [{ name: 'Annandale Clubhouse invoice.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + 'c'.repeat(64) + '.pdf' }], read: { total: 140, invoiceNumber: '1045' }, from: PM2, fromName: 'Lee Pm' }),
    oldRec('MM-00000000000000a7', { read: { customer: 'Annandale Apartments', total: 60, invoiceNumber: '1046' }, from: 'sam.super@grayco-cs.com', fromName: 'Sam Super' }),   // two Annandale jobs, neither his → a person picks
  ];
  const done = { 'MM-00000000000000a5': { done: true, skip: true } };
  let store = clone(list), writes = 0, reads = 0;
  const deps = { crmData: async () => { reads++; return clone(DATA); }, kvListUpdate: async (k, f) => { const m = f(clone(store)); if (!m) return { ok: true, unchanged: true, list: store }; if (!m.check(m.list)) return { ok: false }; store = m.list; writes++; return { ok: true, list: store }; } };
  const r = await MM.pmRecheck(clone(list), done, deps);
  const by = id => store.find(x => x.id === id);
  ok(r.fixed.length === 5 && writes === 1 && store.length === list.length, 'F9 five stored records changed in ONE save; no record added or removed', { fixed: r.fixed, writes, n: store.length });
  const a1 = by(own.id);
  ok(a1.kind === 'client_invoice' && a1.si.kind === 'client_invoice' && a1.si.payee === 'client' && a1.si.pmSent === PM && a1.si.route === 'book' && a1.si.job.pid === 'PJ1' && a1.si.jobBy === 'pm' && a1.si.certain,
    'F10 "Annadale Apts" from Pat → a client invoice, certain on Annandale Building 29 (close spelling, his own job before Lee\'s clubhouse)', a1.si);
  ok(a1.si.pmFix && a1.si.pmFix.was.payee === 'sub' && a1.si.pmFix.was.route === 'review' && a1.si.read.total === 375 && a1.files.length === 1, 'F11 what it was is noted; the read and the file are kept as they were', a1.si.pmFix);
  const a2 = by('MM-00000000000000a2');
  ok(a2.kind === 'client_invoice' && a2.si.payee === 'client' && a2.si.route === 'match' && !a2.si.certain && /GrayCo's own invoice to a customer/.test(a2.si.why), 'F12 "Gryaco building 29-12.docx" (no customer the CRM knows) → a client invoice waiting in Needs a match, never a sub invoice', a2.si);
  const a3 = by('MM-00000000000000a3');
  ok(a3.si.route === 'dup' && a3.si.dup && a3.si.dup.same && a3.si.payee === 'client', 'F13 invoice # 1044 already in ▥ Invoices → dup (nothing new is made)', a3.si);
  ok(JSON.stringify(by('MM-00000000000000a4')) === JSON.stringify(list[3]) && JSON.stringify(by('MM-00000000000000a5')) === JSON.stringify(list[4]), 'F14 a real sub\'s invoice and one set aside are untouched');
  const a6 = by('MM-00000000000000a6');
  ok(a6.si.route === 'book' && a6.si.job.pid === 'PJ2' && a6.si.pmSent === PM2, 'F15 no customer on the paper → the file name ("Annandale Clubhouse invoice.pdf") finds Lee\'s job', a6.si.job);
  const a7 = by('MM-00000000000000a7');
  ok(a7.si.route === 'match' && a7.si.payee === 'client' && !a7.si.certain, 'F16 two Annandale jobs and neither is the sender\'s → not guessed (a person picks)', a7.si);
  const w0 = writes, rd0 = reads, r2 = await MM.pmRecheck(clone(store), done, deps);
  ok(r2.fixed.length === 0 && writes === w0 && reads === rd0, 'F17 again → nothing to do (once only; the CRM is not even read)', { fixed: r2.fixed, writes: writes - w0, reads: reads - rd0 });
  const filed = clone(DATA); filed.invoices.push({ id: 'INVM-x', type: 'sub', mailId: own.id, amt: 375 });
  let st2 = clone(list); const r3 = await MM.pmRecheck(clone(list), {}, { crmData: async () => filed, kvListUpdate: async (k, f) => { const m = f(clone(st2)); if (m) st2 = m.list; return { ok: true }; } });
  ok(!r3.fixed.includes(own.id) && !st2.find(x => x.id === own.id).si.pmSent, 'F18 an e-mail the CRM already has an invoice from (by hand) is left as it is', r3.fixed);
  const r4 = await MM.pmRecheck(clone(list), done, { crmData: async () => clone(DATA), kvListUpdate: async () => ({ ok: false, error: 'busy' }) });
  ok(r4.unsaved && r4.list.find(x => x.id === own.id).si.payee === 'client' && list[0].si.payee === 'sub', 'F19 a busy save: the answer still shows it right (the next read saves it); the input is not changed', { unsaved: r4.unsaved });
}

/* ── P. the page ── */
const H = await import(pathToFileURL(HARNESS).href);
H.resetCloud();
H.cset('users', [{ id: 'u-office', name: 'Office Demo', email: OFFICE, role: 'Office Manager', active: true }, { id: 'u-pat', name: 'Pat Pm', email: PM, role: 'Project Manager', active: true }, { id: 'u-lee', name: 'Lee Pm', email: PM2, role: 'Project Manager', active: true }]);
H.cset('projects', PROJECTS.map(p => Object.assign({ contract: 10000, created: '2026-11-20', createdAt: '2026-11-20T12:00:00.000Z' }, p)));
H.cset('subs', [{ id: 'S1', name: 'Demo Plumbing LLC', trade: 'Plumbing' }]);
H.cset('vendors', [{ id: 'V-GC', name: GC, isSub: false }]);
H.cset('invs', [{ id: 'INV-OLD', type: 'client', pid: 'PJ3', invNum: '1044', amt: 220, status: 'sent', date: '2026-11-30' }]); H.cset('expenses', []); H.cset('gc_automation_pause', { paused: false });
const P1 = oldRec('MM-00000000000000b1', { at: at(3), read: { customer: 'Annadale Apts', invoiceNumber: '2042', total: 375 } });
const P2 = oldRec('MM-00000000000000b2', { at: at(4), subject: 'Gryaco building 29-12', files: [{ name: 'Gryaco building 29-12.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ref: 'sb:crm-files/' + 'd'.repeat(64) + '.docx', sha: 'd'.repeat(64) }], read: { total: 512.5, invoiceNumber: '2043' } });
const P3 = oldRec('MM-00000000000000b3', { at: at(6), from: 'ap@demo-plumbing.test', fromName: 'Demo Plumbing', read: { vendor: 'Demo Plumbing LLC', total: 900, invoiceNumber: 'DP-77', jobAddress: '' }, sub: { id: 'S1', name: 'Demo Plumbing LLC', conf: 95 }, si: { route: 'match', why: 'no job matched' } });
const P4 = oldRec('MM-00000000000000b4', { at: at(7), read: { customer: 'Belmont', invoiceNumber: '1044', total: 220 } });
H.cset('gc_mail_money', [P1, P2, P3, P4]);
H.cset('gc_mail_money_done', {});

process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'; process.env.SUPABASE_SERVICE_KEY = 'svc';
const ids = Object.fromEntries(Object.entries(H.ACCOUNTS).map(([e, a]) => [a.id, e]));
let gets = 0;
global.fetch = async (url, o) => {
  o = o || {}; const u = new URL(String(url)); const m = (o.method || 'GET').toUpperCase(); const hd = o.headers || {}; const auth = String(hd.Authorization || hd.authorization || '');
  const Jr = (b, st) => ({ ok: (st || 200) < 300, status: st || 200, json: async () => b, text: async () => JSON.stringify(b), arrayBuffer: async () => new ArrayBuffer(0), headers: { get: () => 'application/json' } });
  if (u.host !== 'sb.test') return Jr({}, 404);
  if (u.pathname === '/auth/v1/user') { const mm = /^Bearer utok-(u-[a-z]+)-\d+$/.exec(auth); const e = mm ? ids[mm[1]] : ''; return e ? Jr({ email: e, id: 'u' }) : Jr({}, 401); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = decodeURIComponent(u.searchParams.get('email') || '').replace('eq.', ''); const a = H.ACCOUNTS[e]; return Jr(a ? [{ email: e, role: a.role, active: true, name: a.name }] : []); }
  if (u.pathname === '/rest/v1/gc_kv') {
    const q = u.searchParams.get('key') || ''; const ks = q.startsWith('eq.') ? [decodeURIComponent(q.slice(3))] : q.startsWith('in.') ? decodeURIComponent(q.slice(3)).replace(/[()"]/g, '').split(',') : [];
    if (m === 'GET') return Jr(ks.map(k => H.cloud.get(k)).filter(Boolean).map(r => ({ key: r.key, value: r.value, updated_at: r.updated_at })));
    if (m === 'PATCH') { const k = ks[0], at2 = (u.searchParams.get('updated_at') || '').slice(3); const cur = H.cloud.get(k); if (!cur || cur.updated_at !== at2) return Jr([]); H.cset(k, JSON.parse(o.body).value); return Jr([{ key: k }]); }
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(r => H.cset(r.key, r.value)); return Jr([], 201); }
    return Jr([]);
  }
  return Jr({}, 404);
};
const BI = require(FN + '/bid-inbox.js');
const mmList = () => { const v = H.cget('gc_mail_money'); return Array.isArray(v) ? v : (() => { try { return JSON.parse(v) || []; } catch (e) { return []; } })(); };
const A = await H.computer('office', { build: BUILD });
await A.ctx.route(u => /\/\.netlify\/functions\/bid-inbox/.test(String(u)), async r => {
  const q = r.request(); const u = new URL(q.url()); const hd = q.headers();
  if (u.searchParams.get('moneymail') && q.method() === 'GET') gets++;
  const res = await BI.handler({ httpMethod: q.method(), queryStringParameters: Object.fromEntries(u.searchParams), headers: { authorization: hd.authorization || '', origin: 'https://crm.grayco-cs.com' }, body: q.postData() || '' });
  return r.fulfill({ status: res.statusCode, contentType: 'application/json', body: res.body });
});
await A.page().goto('https://app.local/index.html'); await H.sleep(1500);
await H.signIn(A, OFFICE, 60000);
await H.waitFor(A, () => !!(window._crm && window._setView && window._gcAcctSimple && window._gcAcctMatch && window._gcMoney && window._gcSubInv && window._gcOwnPaper && (window._crm.projects || []).length >= 14), null, 120000);
await H.sleep(2500);
/* the owner's ⚡ "E-mailed invoice auto-booking" switch ON (as live): what is certain is filed by itself */
await A.ev(() => { const on0 = window._gcAutoOn, g0 = window._gcAutoGate; window._gcAutoOn = k => k === 'mailed_invoice_booking' ? true : on0(k); window._gcAutoGate = function(k){ return k === 'mailed_invoice_booking' ? true : g0.apply(this, arguments); }; });
const inv0 = await A.ev(() => (window._crm.invoices || []).length);
await A.ev(() => window._setView('taxcenter'));
await H.waitFor(A, () => !!document.getElementById('gas-panel'), null, 30000);
await A.ev(() => window._gcAcctSimple.open('needs'));   /* patch MATCHOK: ✅ Match & approve replaced the Needs a match button; the list is still under More tools */

console.log('P. opening Needs a match re-checks the stored records');
const rowsOf = () => A.ev(() => [...document.querySelectorAll('#gas-needs [data-gam]')].map(r => ({ k: r.getAttribute('data-gam'), t: r.innerText.replace(/\s+/g, ' ').slice(0, 300) })));
const filed1 = await H.waitFor(A, () => (window._crm.invoices || []).find(i => i.mailId === 'MM-00000000000000b1') || null, null, 60000);
await H.sleep(2500);
let L = mmList();
const s1 = (L.find(x => x.id === P1.id) || {}).si || {};
ok(gets >= 1 && s1.pmSent === PM && s1.payee === 'client' && s1.route === 'book' && s1.job && s1.job.pid === 'PJ1', 'P1 the list the page already reads (GET ?moneymail) re-checked the stored PM invoice: a client invoice, certain on Annandale Building 29', { gets, si: s1 });
ok(L.length === 4 && L.map(x => x.id).join() === [P1, P2, P3, P4].map(x => x.id).join(), 'P2 no record added (nothing fetched from the mail again)', L.map(x => x.id));
ok(filed1 && filed1.type === 'client' && filed1.pid === 'PJ1' && filed1.amt === 375 && filed1.id === 'INVC-00000000000000b1', 'P3 the certain one is filed as a CLIENT invoice on its job, as a new PM invoice is', filed1);
let invs = await A.ev(() => JSON.parse(JSON.stringify(window._crm.invoices || [])));
ok(!invs.some(i => /^INVM-0+b[124]$/.test(i.id) || (i.type === 'sub' && /gray\s*co/i.test(i.sub || ''))), 'P4 no sub invoice / bill for GrayCo itself', invs.map(i => [i.id, i.type, i.sub || '']));
const done1 = (H.cget('gc_mail_money_done') || {})['MM-00000000000000b1'];
ok(done1 && done1.done && done1.invId === 'INVC-00000000000000b1', 'P5 marked done on the server (other computers / the To-Do do not ask again)', done1);
let rows = await rowsOf();
const r2 = rows.find(r => /\$512\.50/.test(r.t)), r3 = rows.find(r => /\$900\.00/.test(r.t));
ok(r2 && /^GrayCo invoice to a customer: sent by Pat Pm/.test(r2.t) && !/Sub invoice|owes it/.test(r2.t), 'P6 the uncertain one waits in Needs a match as "GrayCo invoice to a customer: sent by <the PM>" (not "Sub invoice", not "does not say GrayCo owes it")', rows.map(r => r.t));
ok(r3 && /^Sub invoice: Demo Plumbing/.test(r3.t), 'P7 a real sub\'s invoice is still a sub invoice', r3);
ok(!rows.some(r => /\$375\.00|\$220\.00/.test(r.t)), 'P8 the filed one left the list; the one whose invoice # is already in ▥ Invoices is not listed (dup)', rows.map(r => r.t.slice(0, 60)));
ok(((L.find(x => x.id === P4.id) || {}).si || {}).route === 'dup' && invs.filter(i => i.invNum === '1044').length === 1, 'P9 the duplicate made nothing', invs.filter(i => i.invNum === '1044').map(i => i.id));
if (SHOTS) await A.page().screenshot({ path: SHOTS + '/gcinvfix_needs.png', fullPage: true });
/* picking a job → a client invoice */
const opts = await A.ev(k => [...document.querySelectorAll('[data-gam="' + k + '"] select[data-gam-pick] option')].map(o => o.value), r2 && r2.k);
ok(opts.length > 3 && !opts.includes('__oh'), 'P10 its job list has the open jobs and no "Overhead" (a customer invoice needs its job)', opts.slice(0, 4));
const put = await A.ev(k => window._gcAcctMatch.put(k, 'PJ3'), r2 && r2.k);
await H.sleep(1500);
invs = await A.ev(() => JSON.parse(JSON.stringify(window._crm.invoices || [])));
const c2 = invs.filter(i => i.mailId === 'MM-00000000000000b2');
ok(put && put.ok && c2.length === 1 && c2[0].type === 'client' && c2[0].pid === 'PJ3' && c2[0].amt === 512.5, 'P11 picking Belmont Repairs files it as a client invoice there', { put, c2 });
ok(await A.ev(() => /client invoice on the job/.test((document.querySelector('[data-gam-msg]') || {}).textContent || '')), 'P12 it says it went in as a client invoice');
const again = await A.ev(k => window._gcAcctMatch.put(k, 'PJ3'), r2 && r2.k);
invs = await A.ev(() => JSON.parse(JSON.stringify(window._crm.invoices || [])));
ok(!(again && again.ok) && invs.filter(i => i.mailId === 'MM-00000000000000b2').length === 1, 'P13 a second pick makes nothing more', again);
/* the list again: nothing re-checked, nothing doubled */
const g0 = gets, w0 = mmList();
await A.ev(() => { try { window._gcMoneyMail.pull(); } catch (e) {} });
await H.sleep(2500);
ok(gets > g0 && JSON.stringify(mmList()) === JSON.stringify(w0), 'P14 the next read changes nothing (once only)');
invs = await A.ev(() => JSON.parse(JSON.stringify(window._crm.invoices || [])));
ok(invs.length === inv0 + 2, 'P15 two invoices made in all (one each), nothing twice', { inv0, now: invs.length });

console.log('S. the page\'s safety net (a record the server has not re-checked)');
const sn = await A.ev(() => {
  const W = window, rec = { id: 'MM-00000000000000c1', kind: 'sub_invoice', at: new Date().toISOString(), from: 'pat.pm@grayco-cs.com', fromName: 'Pat Pm', via: 'invoices@', subject: 'Invoice', files: [{ name: 'inv.pdf', ref: 'sb:crm-files/' + 'e'.repeat(64) + '.pdf' }],
    si: { v: 1, route: 'review', why: 'it does not say GrayCo owes it (paid, a statement or not an invoice)', payee: 'sub', kind: 'sub_invoice', read: { vendor: 'GrayCo Construction Services', total: 77.25, customer: 'Ridgeway' }, sub: { id: 'V-GC', name: 'GrayCo Construction Services', conf: 92 }, fromEmail: 'pat.pm@grayco-cs.com', top: [] } };
  const bill = JSON.parse(JSON.stringify(rec)); bill.id = 'MM-00000000000000c2'; bill.si.payee = 'supplier'; bill.si.route = 'book'; bill.si.job = { pid: 'PJ4', name: 'Ridgeway Roof', conf: 97 };
  const out = { take: W._gcSubInv.take(rec, { invoices: [] }), place: W._gcSubInv.place(rec.id, { pid: 'PJ4' }), own: W._gcOwnPaper(rec), notOwn: W._gcOwnPaper(Object.assign({}, rec, { from: 'x@demo.test', si: Object.assign({}, rec.si, { fromEmail: 'x@demo.test' }) })) };
  const SI = W._gcSubInv.state(), P = W._gcMoney.state();
  SI.list = SI.list.concat([rec]); P.list = P.list.concat([rec, bill]);
  out.items = W._gcSubInv.items().some(i => /c1/.test(i.id));
  out.bill = W._gcMoney.bookOne(bill, 'test');
  const n = W._gcMoney.needs().find(x => x.id === rec.id) || {};
  out.need = { k: n.k, what: n.what, who: n.who, why: n.why };
  W._gcAcctMatch.list(true); const h = document.createElement('div'); h.innerHTML = W._gcAcctMatch.rows();
  const row = h.querySelector('[data-gam$="' + rec.id + '"]'); out.row = row ? row.innerText.replace(/\s+/g, ' ') : '';
  out.key = row ? row.getAttribute('data-gam') : '';
  out.exp = (W._crm.expenses || []).some(e => e.mailId === bill.id);
  out.put = out.key ? W._gcAcctMatch.put(out.key, 'PJ4') : null;   /* in the same turn (a list read in between would drop the made-up record) */
  return out;
});
ok(sn.own && !sn.notOwn, 'S1 the page knows GrayCo\'s own paper by the vendor + a GrayCo sender', sn);
ok(sn.take && sn.take.skip && sn.place === null && !sn.items, 'S2 patch SUBINV never takes, places or asks about it as a sub invoice', sn);
ok(sn.bill === null && !sn.exp, 'S3 never booked as a bill (expense) either — GrayCo never owes itself', sn);
ok(sn.need.k === 'client' && sn.need.what === 'GrayCo invoice to a customer' && !/owes it/.test(sn.need.why), 'S4 Needs a match lists it as "GrayCo invoice to a customer"', sn.need);
ok(/GrayCo invoice to a customer/.test(sn.row) && !/Sub invoice|owes it/.test(sn.row), 'S5 its row never says "Sub invoice"', sn.row);
const sp = sn.put;
await H.sleep(1200);
invs = await A.ev(() => JSON.parse(JSON.stringify(window._crm.invoices || [])));
const c3 = invs.filter(i => i.mailId === 'MM-00000000000000c1');
ok(sp && sp.ok && c3.length === 1 && c3[0].type === 'client' && c3[0].pid === 'PJ4', 'S6 picking a job files a client invoice (never a sub invoice)', { sp, c3: c3.map(i => [i.id, i.type, i.pid]) });

console.log('Z. clean');
ok(!A.errs.length, 'Z1 no page errors', A.errs.slice(0, 3));
ok(!A.dialogs.length, 'Z2 no alert / confirm pop-ups', A.dialogs.slice(0, 3));
console.log((fail ? 'FAILED ' : '') + 'GCINVFIX ' + pass + '/' + (pass + fail));
await A.close(); process.exit(fail ? 1 : 0);
