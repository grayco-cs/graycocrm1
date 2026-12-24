// test_INVRULE.mjs <build-dir> [shots-dir] — patch INVRULE on the page (owner 12/24: "If pm sends invoice send invoice if pm has an automatic
// invoice then approve until Feb 1 then we can go live"). Offline, made-up people, jobs and money; the server is a stand-in that counts sends.
//   1 the PM on a phone presses Send twice → one message, no card; 2 the cloud is slow: the same press gets through; 3 the server refuses (no e-mail
//   or phone, change-order work not done) → plain words, the invoice is as it was; 4 a superintendent has no Send; 5 an OK on "Invoice to sign off"
//   sends; 6 the invoice check: a job that is archived or not in the list is not asked for, "not there" stops after two tries a day; 7 the one date.
import path from 'path'; import { pathToFileURL } from 'url';
const build = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || process.env.GC_SHOTS || '';
const H = await import(pathToFileURL(path.resolve(build, 'tools/tests/lib/wN/harness_demo.mjs')).href);
let pass = 0, fail = 0; const ok = (c, n, x) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x === undefined ? null : x).slice(0, 900))); };
const D = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), ISO = d => new Date(Date.now() + d * 864e5).toISOString(), wait = H.sleep, ACC = H.ACCOUNTS, ADM = Object.keys(ACC).find(k => ACC[k].role === 'admin');
ACC['demo.pm@example.com'] = { id: 'uid-pm', name: 'Demo Pm', role: 'staff' }; ACC['demo.super@example.com'] = { id: 'uid-sup', name: 'Demo Super', role: 'staff' };
H.resetCloud();
H.cset('users', [{ id: 'u1', name: ACC[ADM].name, email: ADM, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Demo Pm', email: 'demo.pm@example.com', role: 'Project Manager', payType: 'salary', active: true }, { id: 'u-sup', name: 'Demo Super', email: 'demo.super@example.com', role: 'Superintendent', payType: 'salary', active: true }]);
const job = (id, name, o) => Object.assign({ id, name, client: name + ' Customer', clientEmail: id.toLowerCase() + '@example.com', address: '10 Sample ' + id + ' St, Memphis, TN', status: 'active', pct: 40, pm: 'Demo Pm', pmEmail: 'demo.pm@example.com', super: 'Demo Super', type: 'Residential', companyId: 'construction', contract: 9000, contractStatus: 'signed', contractSignedAt: D(-40), createdAt: D(-41) }, o);
H.cset('projects', [job('JA', 'Sample Porch'), job('JB', 'Sample Old Shed', { archived: true })]);
const inv = (id, o) => Object.assign({ id, pid: 'JA', invNum: id, type: 'client', client: 'Sample Porch Customer', desc: 'Progress ' + id, amt: 1200, status: 'draft', date: D(0), createdAt: ISO(-0.01), dueDate: D(15), companyId: 'construction', updatedAt: ISO(-0.01) }, o);
H.cset('invs', ['S1', 'S2', 'S3', 'S4', 'S5'].map(i => inv(i)).concat([inv('GONE', { status: 'sent' }), inv('ARCH', { pid: 'JB', status: 'sent' }), inv('LOST', { pid: 'NOPE', status: 'sent' })]));
for (const k of ['invoices', 'expenses', 'schedule', 'leads', 'subs', 'gc_office_tasks', 'projectDocs', 'gc_approval_queue', 'changeOrders', 'cos']) H.cset(k, []);
const asked = {}, went = {}, checks = {}; let slow = 0;
H.onFn('portal', ({ body }) => { const b = body || {};
  if (b.op === 'invsend') { const id = b.invoiceId;
    if (went[id]) return { ok: true, already: true, say: 'Already sent.' };
    if (b.check) { checks[id] = (checks[id] || 0) + 1; if (id === 'S3') return { ok: false, noContact: true, error: 'No e-mail or cell phone for Sample Porch Customer. Add one on the job, then press Send. The invoice is unchanged.' }; if (id === 'S4') return { ok: true, ready: true }; return { ok: true, ready: true, to: 'x' }; }
    if (id === 'S2' && slow++ < 1) return { status: 502, body: { ok: false, retry: true, error: 'x' } };
    const v = b.inv; if (!v || v.id !== id || v.status !== 'sent' || !v.sendPress || v.amt !== 1200) return { ok: false, error: 'the invoice did not come with the press' };
    if (id === 'S4') return { ok: false, coWait: true, error: 'The change-order work is not marked done yet, so invoice #S4 waits. Mark the work done, then press Send.' };
    went[id] = (went[id] || 0) + 1; return { ok: true, id: 'appr_inv_' + id, say: 'Sent to Sample Porch Customer.' }; }
  if (b.op === 'queue' && b.kind === 'invoice') { asked[b.invoiceId] = (asked[b.invoiceId] || 0) + 1; return b.invoiceId === 'GONE' ? { status: 404, body: { ok: false, retry: true, error: 'not saved in the cloud yet' } } : { ok: true }; }
  if (b.action === 'approval') return { ok: true, items: [], all: [], mine: [], queue: [] };
  return { ok: true }; });
async function open(email, name, opt) { const x = await H.computer(name, Object.assign({ build }, opt || {})); await H.signIn(x, email, 9000); await H.waitFor(x, () => (window._crm && window._crm.projects || []).length > 0 && (window._crm.invoices || []).length > 0 && !!(window._gcInvSend && window._gcAPX), null, 90000); await wait(2500); x.page().setDefaultTimeout(6000); return x; }
const get = (c, id) => c.ev(id => JSON.parse(JSON.stringify(window._crm.invoices.find(x => x.id === id) || null)), id), sheet = c => c.ev(() => (document.getElementById('gc-is') || { innerText: '' }).innerText.replace(/\s+/g, ' ')), shot = async (c, f) => { if (SHOTS) try { await c.page().screenshot({ path: path.join(SHOTS, 'invrule_' + f + '.png') }); } catch (e) {} };
const gone = c => H.waitFor(c, () => !document.getElementById('gc-is'), null, 25000);

const P = await open('demo.pm@example.com', 'ir-pm', { mobile: true });
console.log('1 the PM presses Send');
await P.ev(() => window._gcInvoiceSendMenu('S1')); await wait(300); let t = await sheet(P); ok(/#S1/.test(t) && /Due [A-Z][a-z]{2} \d/.test(t) && /\$1,200\.00/.test(t) && /Sample Porch Customer/.test(t), '1a one window: which, how much, to whom', t); await shot(P, 'send_phone');
await P.ev(() => { const b = document.querySelector('#gc-is [data-is="send"]'); b.click(); b.click(); window._gcSendInvoiceNow('S1'); }); await gone(P);
let x = await get(P, 'S1'); ok(went.S1 === 1 && checks.S1 === 1 && x.status === 'sent' && x.sendPress.email === 'demo.pm@example.com', '1b three presses: one send, marked with who pressed', [went, checks, x]); await shot(P, 'sent_phone');
await P.ev(() => window._gcInvoiceSendMenu('S1')); await wait(300); t = await sheet(P); ok(/Marked sent on/.test(t), '1c opened again it says it was sent', t); await P.ev(() => document.querySelector('#gc-is [data-is="send"]').click()); await gone(P); ok(went.S1 === 1, '1d … and a press there sends nothing twice', went);
console.log('2 a slow phone'); await P.ev(() => { window._gcSendInvoiceAsUser('S2'); document.querySelector('#gc-is [data-is="send"]').click(); }); await gone(P); x = await get(P, 'S2'); ok(went.S2 === 1 && x.status === 'sent', '2a the same press gets through by itself', [went, x && x.status]);
/* the page's own "fill in client and PO" pass, then its invoice check: a draft stays a draft (patch DRAFTDATE) */
await P.ev(async () => { window._gcBackfillInvoiceClientPO(); await new Promise(r => setTimeout(r, 600)); window._crm.invoices.forEach(i => window._gcNormalizeInvoice(i)); }); x = await get(P, 'S5'); ok(x.status === 'draft' && !x.sentDate && !x.due, '2b the clean-up pass of the page leaves a draft a draft', x);
console.log('3 it cannot go'); for (const [id, re] of [['S3', /No e-mail or cell phone/], ['S4', /work is not marked done/]]) {
  await P.ev(id => { window._gcInvoiceSendMenu(id); document.querySelector('#gc-is [data-is="send"]').click(); }, id); await H.waitFor(P, () => { const m = document.querySelector('#gc-is [data-is-msg]'); return m && !m.hidden; }, null, 20000); t = await sheet(P); x = await get(P, id);
  ok(re.test(t) && x.status === 'draft' && !x.sendPress && !x.sentDate && !went[id], '3 ' + id + ': plain words, the invoice is as it was', [t, x]); if (id === 'S3') await shot(P, 'no_contact_phone'); await P.ev(() => { const b = document.querySelector('#gc-is [data-is="x"]'); if (b) b.click(); }); }
console.log('5 his OK on "Invoice to sign off"');
const row = await P.ev(() => { window._gcAPX.open('all'); window._gcAPX.draw(); return new Promise(r => setTimeout(() => { const e = document.querySelector('.apx-row[data-k="inv:S5"]'); r(e ? e.innerText.replace(/\s+/g, ' ') : ''); }, 1500)); }); ok(/Sample Porch/.test(row) && !/Owner 1|Owner 2/.test(row), '5a the row names the PM, no owner step', row); await shot(P, 'signoff_phone');
await P.ev(() => window._gcApproveInvoice('S5', 'Demo Pm', false).done); x = await get(P, 'S5'); ok(went.S5 === 1 && x.status === 'sent' && x.sendPress.by === 'Demo Pm', '5b the PM’s OK is the Send', [went, x]);
console.log('6 the invoice check');
await P.ev(async () => { const t0 = Date.now(), real = Date.now; for (let i = 0; i < 6; i++) { const at = t0 + i * 130000; Date.now = () => at + (real() - t0); window._gcAp2InvSweep(); await new Promise(r => setTimeout(r, 700)); } Date.now = real; });
ok(asked.GONE === 2, '6a the cloud does not have it: two tries that day', asked); ok(!asked.ARCH && !asked.LOST, '6b an archived job and one not in the list: not asked for', asked);
console.log('7 the one date');
const s7 = await P.ev(() => { const R = window.GCAcctAns.send, F = R.fromMs(), mk = (id, o) => Object.assign({ id, pid: 'JA', type: 'client', amt: 500, status: 'draft', createdBy: 'draw-plan', createdAt: new Date(F).toISOString(), date: '2027-02-01' }, o); window._crm.invoices = window._crm.invoices.concat([mk('A1'), mk('A2', { createdAt: new Date(F - 1000).toISOString(), date: '2027-01-31' }), mk('A3', { createdBy: 'Demo Pm' }), mk('A4', { amt: 0 })]);
  const st = () => ['A1', 'A2', 'A3', 'A4'].map(i => (window._crm.invoices.find(x => x.id === i) || {}).status + ''); const keep = window._setInvoices; window._setInvoices = undefined; const as = window._gcApplySync; window._gcApplySync = () => 1; const a = [window._gcInvSend.sweep(F - 1000), st()], b = [window._gcInvSend.sweep(F + 1000), st()]; window._setInvoices = keep; window._gcApplySync = as; return { a, b, at: new Date(F).toISOString() }; });
ok(s7.at === '2027-02-01T06:00:00.000Z' && s7.a[0] === 0 && s7.a[1].every(v => v === 'draft'), '7a Jan 31, 11:59 PM: nothing goes by itself', s7); ok(s7.b[0] === 1 && s7.b[1].join() === 'sent,draft,draft,draft', '7b Feb 1, 12:00 AM: only the new one the CRM made; the older, the person’s own and the one without an amount stay', s7);
const m7 = await P.ev(() => { const b = { id: 'M', pid: 'JA', type: 'client', amt: 300, status: 'draft', createdBy: 'signature kickoff' }; const f = (i, a) => { const r = window._gcInvSend.made(i, a); return [r.status, r.sendPress ? r.sendPress.email : '']; }; return [f(b, { approvedBy: 'Demo Pm', approvedEmail: 'demo.pm@example.com' }), f(Object.assign({}, b, { amt: 0 }), { approvedEmail: 'demo.pm@example.com' }), f(b, {})]; });
ok(m7[0].join() === 'sent,demo.pm@example.com' && m7[1][0] === 'draft' && m7[2][0] === 'draft', '7c an approved "make this invoice" card: sent with his OK; no amount → a draft', m7);
const pe = P.errs.filter(e => /invsend|INVRULE/i.test(String(e))); ok(!pe.length && !P.dialogs.length, '8 no page errors, no pop-ups', [pe, P.dialogs]); await P.close();
console.log('4 a superintendent'); const U = await open('demo.super@example.com', 'ir-sup', { mobile: true }); await U.ev(() => window._gcInvoiceSendMenu('S3')); await wait(400); t = await sheet(U); const r4 = await U.ev(() => window._gcInvSend.go('S3')); ok(!t && !r4.ok && r4.notYours, '4a no window, no send', [t, r4]);
const ch = await U.ev(() => { const T = window._gcApprTrust, me = 'demo.super@example.com', mk = k => ({ id: 'z', kind: k, status: 'waiting', step: 'pm', holder: { role: 'super', email: me }, chain: [{ role: 'super', email: me }, { role: 'pm', email: 'demo.pm@example.com' }] }); return [T.inChain(mk('invoice')), T.inChain(mk('material_request'))]; }); ok(ch[0] === false && ch[1] === true, '4b an older invoice card is not his; his own kind still is', ch); await U.close();
const A = await open(ADM, 'ir-adm'); await A.ev(() => window._gcInvoiceSendMenu('S3')); await wait(400); await shot(A, 'send_desk'); ok(/\$1,200/.test(await sheet(A)), '9 the admin sees the same window'); await A.close();
console.log('\nINVRULE ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
