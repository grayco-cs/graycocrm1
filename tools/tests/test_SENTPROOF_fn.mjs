/* The automatic invoice texts ("your invoice is ready", "due in 3 days", "due tomorrow") go only when a person sent the invoice or approved it.
   A  every way staff send an invoice today, by the page's own code cut from index.html (and the approval card on the real server list): one text, once
   B  a status or a sent date alone, a rule, a waiting or refused card: no text
   C  the approvals cannot be read: no text now, the next run sends it, once
   D  the due reminders follow the same rule; a text already waiting for its time is looked at again
   Made-up people; texts are recorded here, never sent. */
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import vm from 'vm';
const require = createRequire(import.meta.url);
Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550000' });
const W = await import('./custportal_world.mjs'), S = W.S, FN = W.FNDIR, SMS = [], wf = globalThis.fetch; let blind = false;
globalThis.fetch = async (url, o) => { const u = new URL(String(url));
  if (u.hostname === 'api.twilio.com') { SMS.push(Object.fromEntries(new URLSearchParams(String((o || {}).body || '')))); return { ok: true, status: 201, json: async () => ({ sid: 'SM' + SMS.length }), text: async () => '{}', headers: { get: () => 'application/json' } }; }
  if (blind && /gc_approval_queue/.test(decodeURIComponent(String(url)))) return { ok: false, status: 500, json: async () => ({}), text: async () => 'down', headers: { get: () => 'application/json' } };
  return wf(url, o); };
const P = require(path.join(FN, '_lib/pause.js')); P.install(); if (P._hold) P._hold.until = 0;   /* HOLDREMIND has its own test; this one checks the texts themselves */
 const clock = () => Date.now();
try { require(path.join(FN, '_lib/smsalert.js'))._D.now = clock; } catch (e) {} try { require(path.join(FN, '_lib/custquiet.js'))._t.setNow(clock); } catch (e) {} try { P._clock.now = clock; } catch (e) {}
const at = d => W.setAt(new Date(Date.parse(d + ':00Z') + 6 * 3600e3).toISOString());
at('2026-11-28 09:00'); if (W.fullClock) W.fullClock(); W.seedSample({ photos: 0 }); W.put('gc_automation_pause', { on: true, at: '2026-12-01T12:00:00Z', by: 'office' });
const CT = require(path.join(FN, '_lib/custtext3.js')), C = require(path.join(FN, 'portal.js'))._core;
const sweep = async () => { C._reset(); W.resetCaches && W.resetCaches(); P.reset(); for (const k of ['automations', 'custmsg', 'nocommtext']) try { require(path.join(FN, '_lib/' + k + '.js'))._t.reset(); } catch (e) {} return CT.sweep({}); };
/* a working day: the server's run every half hour, and what waited for its turn (customer texts go one by one) */
const CQ = require(path.join(FN, '_lib/custquiet.js')), workday = async d => { for (let m = 9 * 60 + 5; m < 16 * 60 + 50; m += 30) { at(d + ' ' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')); await sweep(); try { await CQ.release(); } catch (e) {} } };
let n = 0, bad = 0; const ok = (c, l, x) => { n++; if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + l + (c ? '' : ' ' + String(JSON.stringify(x)).slice(0, 500))); };

/* ── the page ── */
const DAY = fs.readFileSync(path.join(W.ROOT, 'tools/dayhere.js'), 'utf8');   /* the page's own day helper */
const h = fs.readFileSync(path.join(process.argv[2] || W.ROOT, 'index.html'), 'utf8');
const cut = (start, from) => { const a = h.indexOf(start, from || 0); if (a < 0) throw new Error('not in index.html: ' + start); let i = h.indexOf('{', a), d = 0; for (; ; i++) { if (h[i] === '{') d++; else if (h[i] === '}' && !--d) break; } return h.slice(a, i + 1); };
const page = (rec, code, call) => { let list = [JSON.parse(JSON.stringify(rec))]; const RD = Date, D2 = class extends RD { constructor(...a) { super(...(a.length ? a : [Date.now()])); } static now() { return Date.now(); } };
  const w = { console: { log() {}, warn() {} }, setTimeout: f => f(), Date: D2, confirm: () => true, alert() {}, open() {}, localStorage: { getItem: k => k === 'grayco_user' ? S.pm.name : null, setItem() {} }, _setInvoices: v => { list = typeof v === 'function' ? v(list) : v; }, _gcMeUser: () => ({ name: S.pm.name, role: 'Admin' }), GC_uiDrawPlan: 0 };
  try { w.GCSentProof = require(path.join(W.ROOT, 'sentproof-core.js')); } catch (e) {}
  w._crm = { users: [{ name: S.pm.name, role: 'Admin' }], projects: W.get('projects'), get invoices() { return list; } }; w.window = w; w.s = v => v == null ? '' : String(v).trim(); w.low = v => w.s(v).toLowerCase(); w.INV = rec.id;
  vm.createContext(w); vm.runInContext(DAY, w); vm.runInContext(code + ';\n' + call, w); return list[0]; };
const said = (() => { try { return cut('window._gcSaidSent = function'); } catch (e) { return 'window._gcSaidSent=function(x){return x;}'; } })();
const chip = (h.match(/Oa\(de=>de\.map\(Oe=>Oe\.id===W\.id\?(.{10,90}?):Oe\)\)/) || [])[1];
const mk = (id, o) => Object.assign({ id, pid: '', invNum: id, type: 'client', amt: 500, status: 'draft', date: new Date(Date.now()).toISOString().slice(0, 10), createdAt: new Date(Date.now() - 4 * 864e5).toISOString(), dueDate: '2027-02-01' }, o);
const i0 = h.indexOf("status:(String(iv.status||'').toLowerCase()==='paid')?iv.status:'sent', sentDate:stamp"), mark = cut('function markSent(invId)', h.lastIndexOf('function markSent(invId)', i0));
const appr = cut('window._gcApproveInvoice = function'), drag = cut('function visibleFields(now, p, from, to)');
const noS = cut('function markInvoice(invId, note, at, by)');
const WAYS = {
  'Mark invoice as SENT (menu)': r => page(r, 'var _U={name:' + JSON.stringify(S.pm.name) + '}; function meUser(){ return _U; }' + mark, 'markSent(INV)'),
  'Send now (admin / office)': r => page(r, cut('window._gcSendInvoiceNow = function'), 'window._gcSendInvoiceNow(INV)'),
  'the PM’s phone: PDF or text': r => page(r, cut('window._gcMarkInvoiceSentFromField = function'), 'window._gcMarkInvoiceSentFromField(INV)'),
  'Approve on the job’s money board': r => page(r, 'var K=1,DAY_MS=1;' + appr, 'window._gcApproveInvoice(INV, ' + JSON.stringify(S.pm.name) + ', true)'),
  'e-mail on ✅ Approvals (page mark)': r => page(r, cut('function markInvoiceSent(invId)'), 'markInvoiceSent(INV)'),
  'progress drag by a person': r => page(r, 'var WIN_MS=120000; function myName(){ return ' + JSON.stringify(S.pm.name) + '; } function meEmail(){ return ""; } function ymd(d){ return d.toISOString().slice(0,10); }' + drag, 'window._setInvoices(function(l){ return l.map(function(x){ return Object.assign({}, x, visibleFields(Date.now(), {}, 10, 50)); }); })'),
  'small button “sent” in the list': r => page(r, said, 'window._setInvoices(function(l){ return l.map(function(Oe){ var X="sent"; return ' + String(chip).replace(/\{\.\.\.Oe,status:X\}/, 'Object.assign({},Oe,{status:X})') + '; }); })'),
};
const base = W.get('projects').find(p => p.id === S.pid); let k = 0;
const job = () => { k++; const id = 'PW' + k, ph = '90155502' + String(10 + k); W.put('projects', W.get('projects').concat([{ id, name: 'Test Job ' + k, client: 'Jo Test' + k, clientPhone: ph, status: 'active', pm: S.pm.name, contract: 5000, created: '2026-12-01' }])); return { id, got: () => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(ph)) }; };
const put = l => W.put('invs', W.get('invs').concat(l)); W.put('invs', []); W.put('invoices', []); W.put('gc_approval_queue', []); W.put('gc_inv_seen', [{ id: '_start' }]);
const card = (id, st, ap) => ({ id: 'appr_inv_' + id, kind: 'invoice', meta: { invoiceId: id }, status: st, approvals: ap ? [ap] : [], createdAt: new Date(Date.now()).toISOString() });

console.log('A. sent by a person: one text, once');
const T = []; for (const w of Object.keys(WAYS)) { const j = job(); let r; try { r = WAYS[w](mk('W' + k, { pid: j.id })); } catch (e) { r = null; ok(false, w + ': the page code ran', e.message); continue; } T.push([w, j, r]); }
{ const j = job(); T.push(['the card approved, the page closed before it marked the invoice (server list)', j, mk('W' + k, { pid: j.id, status: 'sent', sentDate: '2026-12-01' })]); W.put('gc_approval_queue', [card('W' + k, 'sent', { by: S.pm.name, email: S.pm.email, role: 'pm', at: 'x' })]); }
{ const j = job(), x = WAYS['progress drag by a person'](mk('W' + k, { pid: j.id })); T.push(['a progress draw after the PM’s OK on its card', j, x]); W.put('gc_approval_queue', (W.get('gc_approval_queue') || []).concat([card('W' + k, 'sent', { by: S.pm.name, email: S.pm.email, role: 'pm', at: 'x' })])); }
{ const j = job(); T.push(['a change order’s invoice, its work done, then approved', j, mk('W' + k, { pid: j.id, coId: 'CO9', coWorkDone: { at: 'x' }, coWaitReleasedAt: '2026-11-28T14:00:00.000Z', status: 'sent', sentAt: '2026-11-28T15:00:00.000Z', emailedAt: '2026-11-28T15:00:00.000Z' })]); }
/* a few a day: many at once would wait on the "not to many customers at once" card, as today */
for (const [i, d] of ['11-28', '11-29', '11-30'].entries()) { put(T.slice(i * 4, i * 4 + 4).map(x => ({ ...x[2], date: '2026-' + d, ...(x[2].sentDate ? { sentDate: '2026-' + d } : {}) }))); await workday('2026-' + d); }
const DRAG = T.findIndex(x => /^progress drag/.test(x[0])), dg = T.splice(DRAG, 1)[0]; ok(!dg[1].got().length, 'the invoice a progress drag made: the CRM made it, so no text before a person’s OK (patch INVRULE)', dg[1].got().map(x => x.Body));
T.forEach(([w, j, r]) => ok(j.got().length === 1 && /is ready/.test(j.got()[0].Body), w, [j.got().map(x => x.Body.slice(0, 50)), r]));
await workday('2026-12-01'); await workday('2026-12-02'); ok(T.every(x => x[1].got().length === 1), 'the next day: none of them again', T.map(x => x[1].got().length));

console.log('A2. the due date in the page’s own invoice check (patch INVRULE)');
{ const n0 = h.lastIndexOf('<script', h.indexOf('window._gcNormalizeInvoice = function')), n1 = h.indexOf('>', n0) + 1, src = h.slice(n1, h.indexOf('</script>', n1)); const any = new Proxy(function () {}, { get: (_, p) => p === Symbol.toPrimitive ? () => '' : any, apply: () => any, set: () => true });
  const w = { console: { log() {}, warn() {} }, setTimeout() {}, setInterval() {}, localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, _gcDay: () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date()), GCAcctAns: require(path.join(W.ROOT, 'acctans-core.js')), GCSentProof: require(path.join(W.ROOT, 'sentproof-core.js')), document: any, Date }; w.window = w; vm.createContext(w); try { vm.runInContext(src, w); } catch (e) {}
  at('2026-12-10 10:00'); const run = (o, click) => { const i = Object.assign({ id: 'E', type: 'client', amt: 5, date: '2026-12-01' }, o); w.__GC_MANUAL_AT__ = click ? Date.now() : 0; w._gcNormalizeInvoice(i); w._gcNormalizeInvoice(i); return i; };
  const snt = { status: 'sent', sentDate: '2026-12-08', sentBy: S.pm.name }, D15 = '2026-12-16';
  ok(['draft', 'pending', 'pm_review'].every(st => { const a = run({ status: st, due: D15, dueDate: D15 }), b = run({ status: st, due: D15, dueDate: D15 }, 1); return a.due === D15 && a.dueDate === D15 && b.due === D15 && a.status === st; }), 'a draft’s due date is not emptied, also right after a click');
  ok(run({ status: 'draft' }).due === undefined || run({ status: 'draft' }).due === '', 'a draft without one does not get one');
  ok(run({ ...snt }).due === '2027-01-07', 'sent without a due date: 30 days, as before'); ok(run({ ...snt, payTerms: 'net15' }).due === '2026-12-23' && run({ ...snt, payTerms: 'receipt' }).due === '2026-12-08', 'sent without one on a net 15 / on receipt job: its own terms');
  ok(run({ ...snt, due: D15 }).due === D15, 'sent with its own due date: stays'); { const x = run({ ...snt, due: '2026-12-02', dueDate: '2026-12-02', payTerms: 'net15' }); ok(x.due === '2026-12-23', 'a draw that waited past its due date: 15 days from the day it was sent', x); }
  ok(run({ ...snt, due: '2026-12-08', dueTyped: true }).due === '2026-12-08' && run({ ...snt, due: '2026-12-08' }).due === '2027-01-07', 'due the day it is sent: stays when a person typed it');
  const back = o => run(Object.assign({}, snt, { status: 'draft' }, o), 1); ok(!back({ due: '2027-01-07' }).due && back({ due: D15 }).due === D15 && back({ due: '2027-01-07', dueTyped: true }).due === '2027-01-07', 'put back to draft: only the counted date goes'); }

console.log('B. nobody sent it: no text');
at('2026-12-03 10:00'); const d3 = '2026-12-03', B = [], b = (l, o, c) => { const j = job(), id = 'N' + k; B.push([l, j]); put([mk(id, Object.assign({ pid: j.id }, o))]); if (c) W.put('gc_approval_queue', W.get('gc_approval_queue').concat([c(id)])); };
b('a draft the clean-up turned into Sent (status and sent date only)', { status: 'sent', sentDate: d3, due: '2027-01-02' }); b('the same, now called Overdue', { status: 'overdue', sentDate: d3, due: d3 });
b('a person gave it to them himself: no "is ready" text', { status: 'sent', sentDate: d3, sentBy: S.pm.name, handedAt: d3 + 'T15:00:00Z' });
b('approved by a timer', { status: 'sent', sentDate: d3, _approvedBy: 'auto (1-day)', _approvedAt: d3 + 'T15:00:00Z' });
b('its card was sent by the 24-hour rule', { status: 'sent', sentDate: d3 }, id => card(id, 'sent', { by: 'Automatic', role: 'auto', auto: true }));
b('its approval card still waits', { status: 'sent', sentDate: d3, sentBy: S.pm.name }, id => card(id, 'waiting')); b('its card was refused', { status: 'sent', sentDate: d3 }, id => card(id, 'rejected'));
W.put('users', W.get('users').concat([{ id: 'USUP', name: 'Sam Super', email: 'super.sample@grayco-cs.com', role: 'Superintendent', active: true }, { id: 'UAPM', name: 'Avery Apm', email: 'apm.sample@grayco-cs.com', role: 'APM', active: true }]));
b('a superintendent’s name on it', { status: 'sent', sentDate: d3, sentBy: 'Sam Super' }); b('an APM’s name on it', { status: 'sent', sentDate: d3, sendLog: [{ by: 'Avery Apm', at: d3 }] });
const rB = await sweep(); await workday('2026-12-03'); B.forEach(([l, j]) => ok(!j.got().length, l, [j.got().map(x => x.Body.slice(0, 60)), rB.skipped]));

console.log('C. the approvals cannot be read');
at('2026-12-04 10:00'); const d4 = '2026-12-04';
const jc = job(); put([mk('C1', { pid: jc.id, status: 'sent', sentDate: d4, sentBy: S.pm.name, sendLog: [{ by: S.pm.name, at: d4 }] })]); blind = true; const rC = await sweep(); blind = false;
ok(!jc.got().length, 'no text this time', [jc.got(), rC]); await workday('2026-12-04'); await workday('2026-12-05'); ok(jc.got().length === 1, 'when they can be read again: its text, once', jc.got().map(x => x.Body.slice(0, 60)));

console.log('D. the due reminders');
at('2026-12-10 10:00'); const j1 = job(), j2 = job(); put([mk('D1', { pid: j1.id, date: '2026-11-20', sentDate: '2026-11-20', status: 'sent', dueDate: '2026-12-13' }), mk('D2', { pid: j2.id, date: '2026-11-20', sentDate: '2026-11-20', status: 'sent', sentBy: S.pm.name, dueDate: '2026-12-13' })]);
for (const d of ['10', '11', '12']) await workday('2026-12-' + d); ok(!j1.got().length, 'sent date only: no reminder', j1.got().map(x => x.Body)); ok(j2.got().length === 2 && /in 3 days/.test(j2.got()[0].Body) && /tomorrow/.test(j2.got()[1].Body), 'really sent: 3 days and 1 day before, once each', j2.got().map(x => x.Body.slice(0, 80)));
const ST = require(path.join(FN, '_lib/custstale.js')), j3 = job(); put([mk('D3', { pid: j3.id, status: 'sent', sentDate: '2026-12-12' }), mk('D4', { pid: j3.id, status: 'sent', sentDate: '2026-12-12', sentBy: S.pm.name })]); C._reset(); W.resetCaches && W.resetCaches();
const why = id => ST.why({ key: 'ctext_invoice:inv|' + id }, Date.now()); ok(/no record/.test(await why('D3')) && (await why('D4')) === '', 'a text waiting since the evening: dropped without proof, kept with it', [await why('D3'), await why('D4')]);
blind = true; let thr = false; try { await why('D4'); } catch (e) { thr = true; } blind = false; ok(thr, 'and with the approvals not readable it stays waiting (not sent, not lost)');
const pj = cut('window._gcSetProjectPct = function', h.lastIndexOf('window._gcSetProjectPct = function', h.indexOf("createdBy: 'auto-draw'\n"))); ok(!/sentDate: *today/.test(pj) && /createdBy: 'auto-draw'/.test(pj), 'the older slider draw is made without a sent date');
{ const SP = require(path.join(W.ROOT, 'sentproof-core.js')); ok(SP.ofRecord({ sentBy: 'Cronin Automan' }) && !SP.ofRecord({ sentBy: 'cron' }) && !SP.ofRecord({ sentBy: 'auto (1-day)' }) && !SP.ofRecord({ sentBy: 'Automatic (Trust)' }), 'a person called Cronin is a person, a timer is not'); }
/* the invoice editor itself, with a small stand-in for the form (a list without the right entry shows its first one, as in a browser) */
{ const code = 'var TERMS=30;' + said + ';\n' + cut('window._gcInvTerm = function') + ';\n' + cut('window._gcInvoiceEditor = async function'), SP = require(path.join(W.ROOT, 'sentproof-core.js'));
  const edit = async (rec, change) => { let list = [Object.assign({ id: 'A', pid: 'J', type: 'client', desc: 'x', amt: 900, date: '2026-10-20' }, rec)]; const els = {}, el = id => els[id] || null;
    const w = { console, Date, setTimeout() {}, alert() {}, today: () => '2026-12-24', uid: () => 'N', money: x => '$' + x, esc: v => String(v == null ? '' : v), GCSentProof: SP, GCAcctAns: require(path.join(W.ROOT, 'acctans-core.js')), _gcMeUser: () => ({ name: S.pm.name }), localStorage: { getItem: () => null }, _crm: {}, idbGet: async () => [{ id: 'J', name: 'Job' }], __GC_LIVE: () => [{ id: 'J', name: 'Job' }], __GC_NE: x => x, getInvs: async () => list, getPays: async () => ({}), setInvs: async l => { list = l; }, _gcInvoicePaid: () => 0 };
    w.document = { body: { appendChild() {} }, getElementById: el, createElement: () => { const o = { style: {}, remove() {} }; Object.defineProperty(o, 'innerHTML', { set(v) { for (const m of v.matchAll(/<(?:input|button|div) id="(_ie_\w+)"([^>]*)/g)) els[m[1]] = { value: (/value="([^"]*)"/.exec(m[2]) || ['', ''])[1], style: {} };
      for (const m of v.matchAll(/<select id="(_ie_\w+)"[^>]*>(.*?)<\/select>/g)) { const op = [...m[2].matchAll(/<option value="([^"]*)"( selected)?/g)]; els[m[1]] = { value: (op.find(x => x[2]) || op[0] || ['', ''])[1], style: {}, all: op.map(x => x[1]) }; } } }); return o; } };
    w.window = w; vm.createContext(w); vm.runInContext(code, w); await w._gcInvoiceEditor('A'); if (change) change(els); await els._ie_save.onclick(); return Object.assign({ list: els._ie_status.all }, list[0]); };
  const SD = { sentDate: '2026-10-20', due: '2026-11-19', dueDate: '2026-11-19' }, bad1 = [];
  for (const st of ['sent', 'overdue', 'partial', 'paid', 'void', 'viewed', 'Sent']) { const x = await edit({ status: st, ...SD }); if (x.status.toLowerCase() !== st.toLowerCase() || x.sentDate !== SD.sentDate || x.due !== SD.due) bad1.push([st, x.status, x.sentDate, x.due]); }
  ok(!bad1.length, 'the editor, saved without a change: sent, overdue, partial, paid, void and an unknown word stay, with their dates', bad1);
  const bad2 = []; for (const st of ['draft', 'pending', 'pm_review']) { const x = await edit({ status: st, due: '2026-11-04' }); if (x.status !== st || x.sentDate || x.due !== '2026-11-04') bad2.push([st, x.status, x.sentDate, x.due]); }
  ok(!bad2.length, 'a draft, one waiting for approval and one in review: stay too, no sent date, their own due date kept', bad2);
  let x = await edit({ status: 'overdue', ...SD }, e => { e._ie_status.value = 'draft'; }); ok(x.status === 'draft' && !x.sentDate && x.due === SD.due && SP.unsent(x), 'put back to draft by a person: the sent date goes', x);
  x = await edit({ status: 'draft' }, e => { e._ie_status.value = 'sent'; }); ok(x.status === 'sent' && x.sentDate && x.sentBy === S.pm.name, 'a draft set to sent: who sent it is on it', x);
  x = await edit({ status: 'draft', payTerms: 'net15' }, e => { e._ie_sent.value = '2026-12-20'; e._ie_sent.onchange(); }); ok(x.due === '2027-01-04' && x.terms === 'Net 15', 'a sent date typed on a net 15 invoice: due 15 days later, not 30', x);
  x = await edit({ status: 'draft' }, e => { e._ie_due.value = '2026-12-24'; e._ie_due.onchange(); e._ie_sent.value = '2026-12-24'; e._ie_sent.onchange(); }); ok(x.due === '2026-12-24' && x.dueTyped, 'a due date a person typed is not written over by the sent date', x);
  x = await edit({ status: 'draft' }, e => { e._ie_sent.value = '2026-12-20'; e._ie_sent.onchange(); }); ok(x.sentDate === '2026-12-20' && x.sentBy === S.pm.name && !SP.unsent(x), 'a sent date typed on a draft: counts as sent, as before', x); }
ok(/if\(doEmail\)\{\s*\/\* patch OFFICEINV/.test(h) && /status:'draft'/.test(h.slice(h.indexOf('async function buildAndSave(doEmail)'), h.indexOf('async function buildAndSave(doEmail)') + 3000)), 'Preview / Save PDF is not a send (the invoice stays a draft; only the CRM\'s own Send marks it)');
console.log(`${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
