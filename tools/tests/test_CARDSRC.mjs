/* test_CARDSRC.mjs [build-dir] [shot-dir] — patch CARDSRC (owner 12/14: "how did we create these?" — the Approvals invoice e-mail cards).
   Made-up people / jobs / invoices only; in-memory gc_kv; nothing leaves the machine.
   Server (node): hold words (HOLD UNTIL WORK DONE in a file name, SEND AFTER <date> in the notes, DO NOT SEND; "hold harmless" is not a
   hold); approve refused while held (no send); Release hold (HOLD) / refused for SEND AFTER; a SEND AFTER date that passed is not held;
   the card's madeBy (automation "Invoice e-mail queueing"); the inbox card (madeBy, hold, not batchable); the 24 h rule never takes a held card.
   Page (harness): every Approvals card has a Made by line ("not recorded" when nothing tells); held cards show the red / amber banner, no
   Approve & send, no Select box (bulk), "▶ Release hold" only for HOLD; the other approve door (_gcApprovalAct) refuses; Release hold →
   Approve & send back; a new invoice / sub bill saved after a tap is stamped madeBy; the inbox shows the same; desktop 1440 + phone 390. */
import { createRequire } from 'module';
import path from 'path'; import fs from 'fs'; import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
const FN = path.join(ROOT, 'netlify/functions');
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const dayWord = d => { const t = new Date(Date.now() + d * 864e5); return MON[t.getMonth()] + ' ' + t.getDate(); };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const FUT = dayWord(6), PAST = dayWord(-2);

/* ── 1. the shared rules (cardsrc-core.js) ── */
console.log('1. hold words + made by (cardsrc-core.js)');
const CS = require(path.join(ROOT, 'cardsrc-core.js'));
let h = CS.holdOf([{ text: 'HOLD UNTIL WORK DONE - Invoice GC-1001-CO-01.pdf', from: 'file' }]);
ok(h && h.active && h.type === 'hold' && /HOLD UNTIL WORK DONE/.test(h.reason) && h.needsPerson, 'HOLD UNTIL WORK DONE in a file name → held, a person releases it', h);
h = CS.holdOf(['SEND AFTER ' + FUT + ' - Invoice GC-1002.pdf']);
ok(h && h.active && h.type === 'after' && !h.needsPerson && /^\d{4}-\d{2}-\d{2}$/.test(h.until), 'SEND AFTER <a date ahead> → held until the date (no release)', h);
h = CS.holdOf(['SEND AFTER ' + PAST + ' - Invoice GC-1003.pdf']);
ok(h && !h.active, 'SEND AFTER <a date that passed> → not held', h);
ok(CS.holdOf(['DO NOT SEND yet']).type === 'nosend' && CS.holdOf(['Invoice ON HOLD']).active, 'DO NOT SEND / ON HOLD');
ok(CS.holdOf(['hold harmless clause in section 4']) === null && CS.holdOf(['Household repairs']) === null && CS.holdOf(['Holden Street job']) === null, '"hold harmless", "Household", "Holden" are not holds');
h = CS.holdOf(['HOLD - Invoice 7.pdf'], { release: { sig: 'hold:HOLD', by: 'Demo Owner' } });
ok(h && !h.active && h.released && h.released.by === 'Demo Owner', 'a release with the same hold words lifts it');
ok(CS.holdOf(['HOLD - Invoice 7.pdf', 'DO NOT SEND'], { release: { sig: 'hold:HOLD', by: 'X' } }).active, 'new hold words after a release → held again');
ok(CS.holdOf(['SEND AFTER someday soon']).type === 'hold', 'a SEND AFTER date that cannot be read → a person releases it');
let mb = CS.madeBy({ createdBy: 'Demo PM Steve', created: '2026-12-10T15:00:00Z' }, { kind: 'invoice', meta: { by: 'server' } }, { where: 'Invoices & Payments' });
ok(/^Invoice made by Demo PM Steve on Dec 10, 2026 in Invoices & Payments · card made by automation “Invoice e-mail queueing”$/.test(mb.text), 'older invoice: inferred from createdBy + the automation that made the card', mb.text);
ok(/document reader from bill-0042\.pdf \(uploaded by Demo APM\)/.test(CS.madeBy({ madeBy: { kind: 'reader', file: 'bill-0042.pdf', uploadedBy: 'Demo APM' } }, null).text), 'document reader + file + uploader');
ok(CS.madeBy({}, {}).text === 'Made by: not recorded' && /imported from QuickBooks/.test(CS.madeBy({ source: 'quickbooks' }, null).text), '"Made by: not recorded"; QuickBooks import');

console.log('1b. a change order\'s invoice waits for the CO work (cardsrc-core.js)');
{
  const COS = [{ id: 'CO5', pid: 'P1', num: 'CO-1', desc: 'Extra outlets' }];
  const iv = { id: 'INVC', type: 'client', pid: 'P1', invNum: 'GC-1005-CO-01', amt: 300, status: 'sent' };
  let cw = CS.coWorkState(iv, COS);
  ok(cw && cw.waiting && cw.coId === 'CO5' && /CO work not done yet — CO-01 “Extra outlets”/.test(cw.reason), 'CO invoice (found by its number) with the work not done → waiting', cw);
  ok(CS.coWorkState({ id: 'X', type: 'client', pid: 'P1', coId: 'CO5', amt: 1 }, COS).waiting, 'found by coId too');
  ok(CS.coWorkState({ id: 'Y', type: 'client', pid: 'P1', invNum: 'GC-1005', amt: 1 }, COS) === null, 'a normal invoice is not a CO invoice');
  ok(CS.coWorkState(Object.assign({}, iv, { status: 'paid' }), COS) === null && CS.coWorkState(Object.assign({}, iv, { payments: [{ amt: 5 }] }), COS) === null, 'a paid / part-paid CO invoice is never pulled back');
  cw = CS.coWorkState(iv, [Object.assign({}, COS[0], { workDone: { by: 'Demo PM Steve', at: ago(0) } })]);
  ok(cw && cw.done && !cw.waiting && cw.how === 'marked', '"CO work done" on the change order → released', cw);
  cw = CS.coWorkState(iv, [Object.assign({}, COS[0], { progress: 100, progress100At: new Date(Date.now() - 3 * 3600e3).toISOString() })]);
  ok(cw && cw.waiting && cw.how === 'grace' && Date.parse(cw.until) >= Date.now() + 20 * 3600e3, 'CO progress 100 % three hours ago → still waiting (1-day grace)', cw);
  cw = CS.coWorkState(iv, [Object.assign({}, COS[0], { progress: 100, progress100At: ago(2) })]);
  ok(cw && cw.done && cw.how === 'progress', 'CO progress 100 % two days ago → released', cw);
  const gu = CS.coGraceUntil(Date.parse('2026-12-14T03:00:00Z'));   /* 9 PM Central + 24 h = 9 PM → quiet hours → 7 AM */
  ok(new Date(gu).toISOString() === '2026-12-15T13:00:00.000Z', 'the grace ending in the quiet hours waits to 7 AM Central (same as job billing)', new Date(gu).toISOString());
  h = CS.holdFor(iv, null, { cos: COS });
  ok(h && h.active && h.type === 'cowait' && !h.needsPerson, 'holdFor: a CO invoice not done is held as "cowait" (no Release hold)', h);
  ok(CS.holdFor(null, { meta: { coWait: { waiting: true, reason: 'CO work not done yet — CO-01' } } }).type === 'cowait', 'the card\'s own snapshot (meta.coWait) holds it where the change orders are not at hand (inbox, 24 h rule)');
}

/* ── 2. the server ── */
console.log('2. server: approve refused while held, Release hold, the inbox card, the 24 h rule');
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-test'; process.env.CRM_URL = 'https://crm.test';
const KV = new Map(), OUT = [];
const kvSet = (k, v) => KV.set(k, { key: k, value: typeof v === 'string' ? v : JSON.stringify(v), updated_at: new Date().toISOString() });
globalThis.fetch = async (url, o) => {
  const u = new URL(String(url)); o = o || {};
  const R = (st, b) => ({ ok: st < 300, status: st, json: async () => b, text: async () => JSON.stringify(b), headers: { get: () => '' } });
  if (u.host === 'sb.test' && u.pathname === '/rest/v1/gc_kv') {
    if ((o.method || 'GET') === 'GET') {
      const k = u.searchParams.get('key') || '';
      const keys = k.startsWith('eq.') ? [decodeURIComponent(k.slice(3))] : k.startsWith('in.') ? k.slice(3).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')) : [];
      return R(200, keys.filter(x => KV.has(x)).map(x => KV.get(x)));
    }
    const b = JSON.parse(o.body || '{}'); KV.set(b.key, { key: b.key, value: b.value, updated_at: b.updated_at + '#' + KV.size + Math.random() }); return R(201, []);
  }
  OUT.push(String(url)); return R(599, {});
};
const aqItem = (id, extra) => Object.assign({ id, kind: 'invoice', status: 'waiting', step: 'admin', steps: ['admin'], jobId: 'P1', jobName: 'Demo Job', pm: 'Demo PM Steve', to: 'cust@example.test', channel: 'email',
  subject: 'Invoice', html: '<p>Your invoice</p>', approvals: [], createdAt: ago(0.2), updatedAt: ago(0.2), adminSince: ago(0.2), meta: { by: 'server' } }, extra);
kvSet('gc_approval_queue', [
  aqItem('appr_inv_H', { title: 'Invoice #GC-1001-CO-01 $1,250.00 to Demo Customer', meta: { invoiceId: 'INVH', by: 'server' }, attachments: [{ name: 'HOLD UNTIL WORK DONE - Invoice GC-1001-CO-01.pdf', kind: 'pdf', invoiceId: 'INVH' }] }),
  aqItem('appr_inv_A', { title: 'Invoice #GC-1002-CO-01 $980.00 to Demo Customer', meta: { invoiceId: 'INVA', by: 'server' } }),
  aqItem('appr_inv_P', { title: 'Invoice #GC-1003 $500.00 to Demo Customer', meta: { invoiceId: 'INVP', by: 'server' } })]);
kvSet('invs', [{ id: 'INVH', type: 'client', pid: 'P1', amt: 1250, createdBy: 'Demo PM Steve', created: ago(2) },
  { id: 'INVA', type: 'client', pid: 'P1', amt: 980, notes: 'SEND AFTER ' + FUT + ' per the customer', madeBy: { kind: 'person', name: 'Demo Office', where: 'Invoices & Payments', at: ago(1) } },
  { id: 'INVP', type: 'client', pid: 'P1', amt: 500, attachments: [{ name: 'SEND AFTER ' + PAST + ' - Invoice GC-1003.pdf' }] }]);
kvSet('projects', [{ id: 'P1', name: 'Demo Job', client: 'Demo Customer', clientEmail: 'cust@example.test', pm: 'Demo PM Steve', status: 'active' }]);
kvSet('changeOrders', [{ id: 'CO5', pid: 'P1', num: 'CO-1', desc: 'Extra outlets', status: 'approved' }, { id: 'CO6', pid: 'P1', num: 'CO-2', desc: 'Attic fan', status: 'approved' }]);
{ const l = JSON.parse(KV.get('invs').value); l.push({ id: 'INVC', type: 'client', pid: 'P1', invNum: 'GC-1005-CO-01', amt: 300, status: 'sent', createdAt: new Date().toISOString(), date: new Date().toISOString().slice(0, 10) },
  { id: 'INVD', type: 'client', pid: 'P1', invNum: 'GC-1005-CO-02', amt: 210, status: 'sent', createdAt: new Date().toISOString(), date: new Date().toISOString().slice(0, 10) }); kvSet('invs', l); }
{ const l = JSON.parse(KV.get('gc_approval_queue').value); l.push(aqItem('appr_inv_C', { title: 'Invoice #GC-1005-CO-01 $300.00 to Demo Customer', meta: { invoiceId: 'INVC', by: 'server' } })); kvSet('gc_approval_queue', l); }
const portal = require(path.join(FN, 'portal.js'));
const ADMIN = { ok: true, email: 'demo-owner@grayco-cs.com', name: 'Demo Owner', admin: true, role: 'admin' };
const aq = () => JSON.parse(KV.get('gc_approval_queue').value);
let a = await portal._core.approvalAction({ op: 'approve', id: 'appr_inv_H' }, ADMIN);
ok(a.status === 409 && a.out.held && /^On hold: HOLD UNTIL WORK DONE/.test(a.out.error), 'Approve & send on the HOLD card is refused with the reason', a.out);
ok(aq().find(x => x.id === 'appr_inv_H').status === 'waiting' && !OUT.some(x => /resend|twilio/.test(x)), 'nothing sent; the card still waits');
a = await portal._core.approvalAction({ op: 'approve', id: 'appr_inv_A' }, ADMIN);
ok(a.status === 409 && a.out.held && a.out.hold.type === 'after', 'SEND AFTER a date ahead (in the invoice notes) → refused', a.out);
a = await portal._core.approvalAction({ op: 'holdrelease', id: 'appr_inv_A' }, ADMIN);
ok(a.status === 409 && /waits for its date/.test(a.out.error), 'Release hold is refused for SEND AFTER (it waits for the day)', a.out);
a = await portal._core.approvalAction({ op: 'holdrelease', id: 'appr_inv_H' }, ADMIN);
ok(a.status === 200 && a.out.released && a.out.sent === false && aq().find(x => x.id === 'appr_inv_H').holdRelease.by === 'Demo Owner', 'Release hold on the HOLD card: recorded who, nothing sent', a.out);
a = await portal._core.approvalAction({ op: 'approve', id: 'appr_inv_H' }, ADMIN);
ok(!(a.out && a.out.held), 'after the release Approve & send is no longer refused for the hold (the normal send path runs)', a.out);
a = await portal._core.approvalAction({ op: 'approve', id: 'appr_inv_P' }, ADMIN);
ok(!(a.out && a.out.held), 'a SEND AFTER date that has passed does not hold the card', a.out);
/* patch CARDSRC: change-order invoices wait for the CO work */
a = await portal._core.approvalAction({ op: 'approve', id: 'appr_inv_C' }, ADMIN);
ok(a.status === 409 && a.out.held && a.out.hold.type === 'cowait' && /CO work not done yet/.test(a.out.error), 'Approve & send on a CO invoice whose work is not done → refused, nothing sent', a.out);
a = await portal._core.approvalAction({ op: 'holdrelease', id: 'appr_inv_C' }, ADMIN);
ok(a.status === 409 && /CO work done/.test(a.out.error), 'Release hold cannot skip the CO work', a.out);
let qm = await portal._core.queueInvoiceMail('INVD', null);
ok(qm.out && qm.out.queued === false && qm.out.coWait && !aq().some(x => x.id === 'appr_inv_INVD'), 'a new CO invoice (work not done) gets NO invoice e-mail card', qm.out);
qm = await portal._core.queueInvoiceMail('INVC', null);
ok(qm.out && qm.out.coWait && aq().find(x => x.id === 'appr_inv_C').meta.coWait.waiting === true && aq().find(x => x.id === 'appr_inv_C').status === 'waiting', 'the CO card made before the rule: kept (no delete), stamped "CO work not done yet"', aq().find(x => x.id === 'appr_inv_C').meta);
{ const l = JSON.parse(KV.get('changeOrders').value); l[0].workDone = { by: 'Demo PM Steve', at: new Date().toISOString() }; kvSet('changeOrders', l); portal._core._reset && portal._core._reset(); }
qm = await portal._core.queueInvoiceMail('INVC', null);
ok(qm.out && qm.out.already && aq().find(x => x.id === 'appr_inv_C').meta.coWait === null, 'CO work done → the card\'s waiting snapshot is cleared (back in the send queue)', qm.out);
a = await portal._core.approvalAction({ op: 'approve', id: 'appr_inv_C' }, ADMIN);
ok(!(a.out && a.out.held), 'CO work done → Approve & send is no longer refused for the CO', a.out);
const AA = require(path.join(FN, '_lib/autoappr.js'));
ok(AA.excluded(aqItem('z2', { kind: 'invoice', title: 'Invoice CO', meta: { coWait: { waiting: true, reason: 'CO work not done yet — CO-02' } } }), AA.cfgOf({})) === 'hold', 'the 24 h rule never takes a CO invoice card that waits for the work');

ok(AA.excluded(aqItem('z', { kind: 'lead_assign', title: 'DO NOT SEND — lead', meta: {} }), AA.cfgOf({})) === 'hold', 'the 24 h rule never takes a card with hold words');
const IB = require(path.join(FN, '_lib/apprinbox.js'));
const rawH = aqItem('appr_inv_X', { kind: 'payment_reminder', title: 'Reminder — Demo Customer', madeBy: { kind: 'automation', name: 'Payment reminders' }, attachments: [{ name: 'HOLD - Invoice GC-1009.pdf' }], meta: {} });
const cH = IB.toCard({ key: 'ap2:appr_inv_X', title: rawH.title, sub: 'Demo Job', raw: rawH }, Date.now(), 'admin');
ok(cH.hold && cH.hold.active && cH.batchable === false && /card made by automation “Payment reminders”/.test(cH.madeBy), 'inbox card: Made by + On hold, left out of "Approve all"', cH);
const cOk = IB.toCard({ key: 'ap2:appr_inv_Y', title: 'Reminder — Demo Customer 2', sub: 'Demo Job', raw: aqItem('appr_inv_Y', { kind: 'payment_reminder', title: 'Reminder 2', meta: {} }) }, Date.now(), 'admin');
ok(!cOk.hold && cOk.batchable === true, 'a card without hold words is still batchable (low risk)', cOk);
/* the queue path stamps the card: who made it (the automation) and the invoice's hold texts */
const src = fs.readFileSync(path.join(FN, 'portal.js'), 'utf8');
ok(/madeBy: \{ kind: 'automation', name: 'Invoice e-mail queueing', auto: 'invoice_email_queue' \}/.test(src) && /holdSrc: csInv\.holdSrc, invMadeBy: csInv\.invMadeBy/.test(src), 'invoice_email_queue cards carry madeBy + the invoice hold texts (the automation itself is unchanged)');
ok(/const hd = await holdForItem\(item\); if \(hd && hd\.active\) return \{ ok: false, held: true/.test(src), 'aqSend (the one send door: approve, 7 AM release, auto rules) refuses a held card');

/* ── 3. the page ── */
console.log('3. the page (harness)');
const H = await import(pathToFileURL(process.env.GC_HARNESS || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor, onFn, storage } = H;
/* patch CARDSRC2: real files in the stubbed company file store (sb:crm-files/<sha256>.<ext>) */
const crypto = require('crypto');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
const PDF2 = Buffer.concat([PDF, Buffer.from('% the legacy copy\n')]);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const PDF_REF = 'sb:crm-files/' + sha(PDF) + '.pdf', PDF2_PATH = 'crm-files/' + sha(PDF2) + '.pdf', PNG_PATH = 'crm-files/' + sha(PNG) + '.png', GONE_REF = 'sb:crm-files/' + sha(Buffer.from('never uploaded')) + '.pdf';
const SIGNED_EXPIRED = 'https://ieeonhpfahmwwecizdut.supabase.co/storage/v1/object/sign/' + PNG_PATH + '?token=expired.123';
function putFiles(){ storage.set(PDF_REF.slice(3), { body: PDF, type: 'application/pdf', at: Date.now() }); storage.set(PNG_PATH, { body: PNG, type: 'image/png', at: Date.now() }); storage.set(PDF2_PATH, { body: PDF2, type: 'application/octet-stream', at: Date.now() }); }
const OWNER = 'owner.cardsrc@grayco-cs.com';
ACCOUNTS[OWNER] = { id: 'u-csown', name: 'Demo Owner CS', role: 'admin' };
const pitem = (id, extra) => Object.assign(aqItem(id), { pm: 'Demo Owner CS', createdAt: ago(0.1), updatedAt: ago(0.1), adminSince: ago(0.1) }, extra);
function seed(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Demo Owner CS', email: OWNER, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM Steve', email: 'demo-pm@grayco-cs.com', role: 'Project Manager', active: true }]);
  cset('projects', [{ id: 'P1', name: 'Demo Kitchen Job', client: 'Demo Customer', address: '10 Demo Rd, Memphis TN', autoPO: 'D101', status: 'active', pm: 'Demo Owner CS', contract: 1, type: 'Residential', createdAt: ago(30), updatedAt: ago(30) }]);
  const invs = [{ id: 'INVH', type: 'client', pid: 'P1', invNum: 'GC-1001', amt: 1250, status: 'sent', createdBy: 'Demo PM Steve', created: ago(2), attachments: [{ name: 'HOLD UNTIL WORK DONE - Invoice GC-1001-CO-01.pdf', ref: PDF_REF, type: 'application/pdf' }] },
    { id: 'INVA', type: 'client', pid: 'P1', invNum: 'GC-1002', amt: 980, status: 'sent', notes: 'SEND AFTER ' + FUT + ' per the customer', madeBy: { kind: 'reader', file: 'customer-po-77.pdf', uploadedBy: 'Demo PM Steve', at: ago(1) } },
    { id: 'INVO', type: 'client', pid: 'P1', invNum: 'GC-1004', amt: 640, status: 'sent', madeBy: { kind: 'person', name: 'Demo PM Steve', where: 'Invoices & Payments', at: ago(1) },
      attachments: [{ name: 'A photo (data).png', data: 'data:image/png;base64,' + PNG.toString('base64'), type: 'image/png' },   /* patch CARDSRC2: every file shape */
        { name: 'B bill (ref only).pdf', ref: PDF_REF, type: 'application/pdf' },
        { name: 'C bill (legacy path)', storage_path: PDF2_PATH },
        { name: 'D photo (expired signed link).png', url: SIGNED_EXPIRED },
        { name: 'E bill (missing).pdf', ref: GONE_REF, type: 'application/pdf' },
        { name: 'F photo (old session).png', data: 'blob:https://crm.test/0000-dead' }] },
    { id: 'INVC', type: 'client', pid: 'P1', invNum: 'GC-1005-CO-01', amt: 300, status: 'sent', createdBy: 'Demo PM Steve', created: ago(0.5) },
    { id: 'INVD', type: 'client', pid: 'P1', invNum: 'GC-1005-CO-02', amt: 210, status: 'sent', createdBy: 'Demo PM Steve', created: ago(0.5) }];
  cset('invs', invs); cset('invoices', invs);
  cset('gc_approval_queue', [
    pitem('appr_inv_H', { title: 'Invoice #GC-1001-CO-01 $1,250.00 to Demo Customer', meta: { invoiceId: 'INVH', by: 'server', amount: 1250 }, madeBy: { kind: 'automation', name: 'Invoice e-mail queueing', auto: 'invoice_email_queue' }, attachments: [{ name: 'HOLD UNTIL WORK DONE - Invoice GC-1001-CO-01.pdf', kind: 'pdf', invoiceId: 'INVH' }] }),
    pitem('appr_inv_A', { title: 'Invoice #GC-1002-CO-01 $980.00 to Demo Customer', meta: { invoiceId: 'INVA', by: 'server', amount: 980 }, attachments: [{ name: 'SEND AFTER ' + FUT + ' - Invoice GC-1002-CO-01.pdf', kind: 'pdf', invoiceId: 'INVA' }] }),
    pitem('appr_inv_O', { title: 'Invoice #GC-1004 $640.00 to Demo Customer', meta: { invoiceId: 'INVO', by: 'server', amount: 640 } }),
    pitem('appr_misc_N', { kind: 'weekly_update_x', title: 'Weekly note to Demo Customer', meta: {} }),
    pitem('appr_inv_C', { title: 'Invoice #GC-1005-CO-01 $300.00 to Demo Customer', meta: { invoiceId: 'INVC', by: 'server', amount: 300 }, madeBy: { kind: 'automation', name: 'Invoice e-mail queueing', auto: 'invoice_email_queue' } })]);
  ['expenses', 'schedule', 'leads', 'subs', 'vendors', 'punch', 'customers', 'cos', 'estimates', 'projectDocs'].forEach(k => cset(k, []));
  cset('changeOrders', [{ id: 'CO5', pid: 'P1', num: 'CO-1', desc: 'Extra outlets', amt: 300, status: 'approved', date: ago(1).slice(0, 10) }, { id: 'CO6', pid: 'P1', num: 'CO-2', desc: 'Attic fan', amt: 210, status: 'approved', date: ago(1).slice(0, 10) }]);
  cset('cos', [{ id: 'CO5', pid: 'P1', num: 'CO-1', desc: 'Extra outlets', amt: 300, status: 'approved', date: ago(1).slice(0, 10) }, { id: 'CO6', pid: 'P1', num: 'CO-2', desc: 'Attic fan', amt: 210, status: 'approved', date: ago(1).slice(0, 10) }]);
  putFiles();
}
const PORTAL_CALLS = [];
onFn('portal', ({ body }) => {
  PORTAL_CALLS.push(body && body.op);
  if (body && body.op === 'holdrelease') {
    const l = cget('gc_approval_queue'), x = l.find(y => y.id === body.id), hd = CS.holdFor(null, x);
    x.holdRelease = { sig: hd ? hd.sig : '', by: 'Demo Owner CS', at: new Date().toISOString() }; cset('gc_approval_queue', l);
    return { ok: true, released: true, sent: false, item: x };
  }
  return { ok: true, items: cget('gc_approval_queue') };
});
onFn('appr-inbox', ({ body }) => {
  if (body && body.op === 'list') {
    const cards = cget('gc_approval_queue').filter(x => x.status === 'waiting').map(x => IB.toCard({ key: 'ap2:' + x.id, title: x.title, sub: 'Demo Kitchen Job', raw: x }, Date.now(), 'admin'));
    return { ok: true, role: 'admin', roleLabel: 'Owner / Admin', cards, all: null, counts: { total: cards.length } };
  }
  return { ok: true };
});
const OPEN = [];
try {
  seed();
  const A = await computer('OwnerDesk', { build: ROOT }); OPEN.push(A);
  const p = A.page();
  const cdp = await p.context().newCDPSession(p);
  const desk = () => cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  const phone = () => cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  ok(await signIn(A, OWNER, 30000), 'the Owner signs in');
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 1 && typeof window._gcCustApprovals === 'function' && !!window._gcCardSrc, null, 90000);
  await sleep(3000); await desk();
  const showCard = async k => { for (let i = 0; i < 20; i++) { await A.ev(() => { try { window._gcApprovalsRefresh && window._gcApprovalsRefresh(); } catch (e) {} if (localStorage.getItem('grayco_view') !== 'approvals') window._setView('approvals'); }); if (await A.ev(k => !!document.querySelector('.apx-row[data-k="' + k + '"]'), k)) return true; await A.ev(() => { const m = document.querySelector('[data-apx-more]'); if (m) m.click(); }); await sleep(1000); } return false; };
  const card = k => A.ev(k => { const e = document.querySelector('.apx-row[data-k="' + k + '"]'); return e ? { made: (e.querySelector('.csrc-made') || {}).textContent || '', hold: (e.querySelector('.csrc-hold') || {}).textContent || '', holdCls: (e.querySelector('.csrc-hold') || { className: '' }).className,
    note: (e.querySelector('.csrc-note') || {}).textContent || '', btns: [...e.querySelectorAll('.apx-bs button')].map(b => (b.disabled ? '[off] ' : '') + b.textContent.trim()), approveBtn: !!e.querySelector('[data-apx-act$="|approve"]'), sel: !!e.querySelector('[data-apx-sel]') } : null; }, k);
  const KH = 'ap2:appr_inv_H', KA = 'ap2:appr_inv_A', KO = 'ap2:appr_inv_O', KN = 'ap2:appr_misc_N';
  ok(await showCard(KH) && await showCard(KO), 'the invoice e-mail cards are on ✅ Approvals');
  await sleep(1200);
  const cHd = await card(KH), cAd = await card(KA), cOd = await card(KO), cNd = await card(KN);
  console.log('   HOLD', JSON.stringify(cHd)); console.log('   AFTER', JSON.stringify(cAd)); console.log('   OK', JSON.stringify(cOd)); console.log('   NONE', JSON.stringify(cNd));
  ok(cHd && /Invoice made by Demo PM Steve on .* in Invoices & Payments · card made by automation “Invoice e-mail queueing”/.test(cHd.made), 'Made by on the HOLD card: the staff member, the date, Invoices & Payments, and the automation', cHd && cHd.made);
  ok(cHd && /On hold: HOLD UNTIL WORK DONE/.test(cHd.hold) && /red/.test(cHd.holdCls), 'red "On hold: HOLD UNTIL WORK DONE" banner (from the file name)', cHd);
  ok(cHd && !cHd.approveBtn && cHd.btns.some(b => /^\[off\] ⛔ On hold/.test(b)) && cHd.btns.includes('▶ Release hold') && !cHd.sel, 'no Approve & send (turned off), "▶ Release hold", no Select box for bulk approve', cHd);
  ok(cAd && /On hold: SEND AFTER/.test(cAd.hold) && /amber/.test(cAd.holdCls) && !cAd.approveBtn && !cAd.btns.includes('▶ Release hold'), 'amber SEND AFTER banner; off until the date; no Release (it waits for the day)', cAd);
  ok(cAd && /made by the document reader from customer-po-77\.pdf \(uploaded by Demo PM Steve\)/.test(cAd.made), 'document reader line with the file and who uploaded it', cAd && cAd.made);
  ok(cOd && !cOd.hold && cOd.approveBtn && /Invoice made by Demo PM Steve .* in Invoices & Payments/.test(cOd.made), 'a card without hold words keeps Approve & send; Made by from the stamp', cOd);
  ok(cNd && /^🛈 Made by: not recorded/.test(cNd.made), '"Made by: not recorded" when nothing tells', cNd && cNd.made);
  /* the other approve door */
  const pre = PORTAL_CALLS.filter(x => x === 'approve').length;
  const door = await A.ev(() => Promise.resolve(window._gcApprovalAct ? window._gcApprovalAct('appr_inv_H', 'approve') : { none: true }));
  ok(door && (door.held || door.none) && PORTAL_CALLS.filter(x => x === 'approve').length === pre, 'the shared approve door refuses a held card (nothing posted)', door);
  if (SHOTS) { await A.ev(k => { const e = document.querySelector('.apx-row[data-k="' + k + '"]'); if (e) e.scrollIntoView({ block: 'start' }); }, KH); await sleep(400); await p.screenshot({ path: path.join(SHOTS, 'desktop_approvals_hold_madeby.png') }); }
  if (SHOTS) { await phone(); await sleep(900); await A.ev(k => { const e = document.querySelector('.apx-row[data-k="' + k + '"]'); if (e) e.scrollIntoView({ block: 'start' }); }, KH); await sleep(400); await p.screenshot({ path: path.join(SHOTS, 'phone_approvals_hold_madeby.png') }); await desk(); await sleep(600); }
  /* ── patch CARDSRC2: the file viewer (every file shape, fresh bytes, "File missing — upload again"), the hold in the viewer ── */
  const view = () => A.ev(async () => {
    const v = document.getElementById('apxd-view'); if (!v) return null;
    const b = v.querySelector('.apxd-body'), im = b && b.querySelector('img.apxd-img'), fr = b && b.querySelector('iframe.apxd-frame');
    let head = '';
    if (fr) { try { const r = await fetch(fr.src); const u = new Uint8Array(await r.arrayBuffer()); head = String.fromCharCode.apply(null, Array.from(u.slice(0, 5))); } catch (e) { head = 'ERR ' + e.message; } }
    return { title: (v.querySelector('.apxd-hd b') || {}).textContent || '', kind: b && b.getAttribute('data-apxf-kind'), shown: b && b.getAttribute('data-apxd-shown'), missing: !!(b && b.querySelector('[data-apxf-missing]')), missText: (b && b.querySelector('[data-apxf-missing]') || {}).textContent || '',
      upBtn: !!(b && b.querySelector('[data-apxf-missing] [data-apxd-add]')), imgOk: !!(im && im.complete && im.naturalWidth > 0), brokenImg: !!(im && im.complete && im.naturalWidth === 0), frame: !!fr, head,
      hold: (v.querySelector('.apxf-hold') || {}).textContent || '', approveOn: !!v.querySelector('[data-apxd-act="approve"]'), approveOff: !!v.querySelector('.apxd-act.approve[disabled]'), acts: [...v.querySelectorAll('.apxd-ft button')].map(x => (x.disabled ? '[off] ' : '') + x.textContent.trim()) };
  });
  const settle = async () => { for (let i = 0; i < 40; i++) { const s = await A.ev(() => { const b = document.querySelector('#apxd-view .apxd-body'); if (!b) return false; if (b.querySelector('[data-apxf-missing],[data-apxf-offline]')) return true; const im = b.querySelector('img.apxd-img'); if (im) return im.complete; return !!b.getAttribute('data-apxd-shown'); }); if (s) break; await sleep(150); } await sleep(250); return view(); };
  const chip = async (k, i) => { await A.ev(() => { const x = document.querySelector('#apxd-view [data-apxd-close]'); if (x) x.click(); }); await sleep(200);
    await A.ev(([k, i]) => { const b = document.querySelector('.apx-row[data-k="' + k + '"] .apxd-chip[data-apxd-i="' + i + '"]'); if (b) b.click(); }, [k, i]); return settle(); };
  const vH = await chip(KH, 0); console.log('   viewer HOLD', JSON.stringify(vH));
  ok(vH && vH.kind === 'pdf' && vH.frame && vH.head === '%PDF-' && !vH.brokenImg, 'HOLD card chip "HOLD UNTIL WORK DONE - Invoice …" (a ref-only file) opens its PDF in the viewer — no broken image', vH);
  ok(vH && /On hold: HOLD UNTIL WORK DONE/.test(vH.hold) && !vH.approveOn && vH.approveOff, 'the viewer shows the hold banner and its Approve & send is off', vH);
  if (SHOTS) { await desk(); await sleep(300); await p.screenshot({ path: path.join(SHOTS, 'desktop_viewer_hold_pdf.png') }); }
  const shapes = [];
  for (let i = 0; i < 6; i++) shapes.push(await chip(KO, i));
  console.log('   shapes', JSON.stringify(shapes.map(x => x && { k: x.kind, m: x.missing, img: x.imgOk, head: x.head, s: x.shown })));
  ok(shapes[0] && shapes[0].kind === 'img' && shapes[0].imgOk, 'data: picture → shown inline', shapes[0]);
  ok(shapes[1] && shapes[1].kind === 'pdf' && shapes[1].head === '%PDF-', 'a file kept only under ref (no data) → its PDF in the viewer', shapes[1]);
  ok(shapes[2] && shapes[2].kind === 'pdf' && shapes[2].head === '%PDF-', 'legacy storage path (no extension in the name) → the PDF, type read from the bytes', shapes[2]);
  ok(shapes[3] && shapes[3].kind === 'img' && shapes[3].imgOk, 'an expired signed storage link → fetched fresh from the store, picture shown', shapes[3]);
  ok(shapes[4] && shapes[4].missing && /File missing — upload again/.test(shapes[4].missText) && shapes[4].upBtn && !shapes[4].brokenImg, 'a file not in the store → "File missing — upload again" + ⬆ Upload again (no broken image)', shapes[4]);
  ok(shapes[5] && shapes[5].missing && !shapes[5].brokenImg, 'a link from an old session → "File missing — upload again"', shapes[5]);
  if (SHOTS) { await p.screenshot({ path: path.join(SHOTS, 'desktop_viewer_missing.png') }); await phone(); await sleep(700); await chip(KO, 4); await p.screenshot({ path: path.join(SHOTS, 'phone_viewer_missing.png') }); await chip(KO, 1); await p.screenshot({ path: path.join(SHOTS, 'phone_viewer_pdf.png') }); await desk(); await sleep(500); }
  const again = await chip(KO, 1);
  ok(again && again.kind === 'pdf' && again.head === '%PDF-', 'the same file opened a second time (after the viewer closed) still shows — a fresh link each look', again);
  /* 📎 Attachments (n) and 📄 Open document go through the same viewer */
  const attBtn = await A.ev(k => { const e = document.querySelector('.apx-row[data-k="' + k + '"]'); const b = e && [...e.querySelectorAll('button')].find(x => /^📎 Attachments \(\d+\)/.test(x.textContent.trim())); if (b) { document.querySelector('#apxd-view [data-apxd-close]') && document.querySelector('#apxd-view [data-apxd-close]').click(); b.click(); } return b ? b.textContent.trim() : ''; }, KO);
  const vAtt = await settle();
  ok(/Attachments \(6\)/.test(attBtn) && vAtt && vAtt.kind === 'img' && vAtt.imgOk && /Invoice/.test(vAtt.title), '📎 Attachments (6) opens the viewer on the first file (all six as tabs)', { attBtn, vAtt });
  const od = await A.ev(() => { const st = window._gcFileDl && window._gcFileDl.resolve({ storagePath: 'crm-files/' + 'a'.repeat(64) + '.pdf' }); return { resolver: !!window._gcFileDl, st, apx: window._gcApxFile && window._gcApxFile.state() }; });
  ok(od.resolver && od.st && od.st.kind === 'ref' && od.apx && od.apx.resolver && od.apx.missing >= 2, 'one shared resolver (filedl.js _gcFileDl) behind the viewer', od);
  await A.ev(() => { const x = document.querySelector('#apxd-view [data-apxd-close]'); if (x) x.click(); });

  /* ── patch CARDSRC: change-order invoices wait for the CO work ── */
  await waitFor(A, () => { const l = (window._crm && (window._crm.invoices || window._crm.invs)) || []; const c = l.find(x => x && x.id === 'INVC'); return !!(c && c.status === 'draft' && c.coWait); }, null, 15000);
  const dr = await A.ev(() => { const l = (window._crm && (window._crm.invoices || window._crm.invs)) || []; const g = id => { const x = l.find(y => y && y.id === id) || {}; return { st: x.status, was: x.coWaitWas, w: !!x.coWait }; }; return { C: g('INVC'), D: g('INVD'), O: g('INVO'), H: g('INVH') }; });
  ok(dr.C.st === 'draft' && dr.C.was === 'sent' && dr.D.st === 'draft' && dr.O.st === 'sent' && dr.H.st === 'sent', 'CO invoices (work not done) became drafts (status kept to come back); other invoices untouched', dr);
  await showCard(KO); await sleep(1200);
  const cw = await A.ev(() => { const d = document.querySelector('details[data-csrc-cow]'); const main = [...document.querySelectorAll('.apx-list .apx-row')].filter(e => !e.closest('details[data-csrc-cow]')).map(e => e.getAttribute('data-k'));
    const inG = d ? [...d.querySelectorAll('.apx-row')].map(e => ({ k: e.getAttribute('data-k'), banner: (e.querySelector('[data-csrc-cowait]') || {}).textContent || '', btns: [...e.querySelectorAll('.apx-bs button')].map(b => (b.disabled ? '[off] ' : '') + b.textContent.trim()), approve: !!e.querySelector('[data-apx-act$="|approve"]') })) : null;
    return { summary: d ? d.querySelector('summary').textContent : '', open: d ? d.open : null, main, inG }; });
  console.log('   CO group', JSON.stringify(cw));
  const gC = cw.inG && cw.inG.find(x => x.k === 'ap2:appr_inv_C');
  ok(cw.summary && /^⏳ Waiting — CO work not done yet \(\d\)/.test(cw.summary) && cw.open === false, 'a collapsed "⏳ Waiting — CO work not done yet (n)" group', cw.summary);
  ok(!cw.main.includes('ap2:appr_inv_C') && !cw.main.includes('inv:INVC') && !cw.main.includes('inv:INVD'), 'the CO invoice cards are out of the send queue', cw.main);
  ok(gC && /Waiting — CO work not done yet/.test(gC.banner) && !gC.approve && gC.btns.includes('[off] ⏳ Waiting — CO work not done') && gC.btns.includes('✅ CO work done → invoice now'), 'its card (kept, not deleted): banner, Approve & send off, "CO work done → invoice now"', gC);
  ok((cw.inG || []).filter(x => x.k === 'inv:INVC').length === 0, 'one card per CO invoice in the group (no duplicate draft card)', cw.inG);
  const doorC = await A.ev(() => Promise.resolve(window._gcApprovalAct ? window._gcApprovalAct('appr_inv_C', 'approve') : { none: true }));
  ok(doorC && (doorC.coWait || doorC.none), 'the shared approve door refuses it too', doorC);
  if (SHOTS) { await A.ev(() => { const d = document.querySelector('details[data-csrc-cow]'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } }); await sleep(500); await p.screenshot({ path: path.join(SHOTS, 'desktop_co_waiting_group.png') }); await phone(); await sleep(800); await A.ev(() => { const d = document.querySelector('details[data-csrc-cow]'); if (d) d.scrollIntoView({ block: 'start' }); }); await sleep(300); await p.screenshot({ path: path.join(SHOTS, 'phone_co_waiting_group.png') }); await desk(); await sleep(400); }
  const q0 = PORTAL_CALLS.filter(x => x === 'queue').length;
  await A.ev(() => { const d = document.querySelector('details[data-csrc-cow]'); if (d) d.open = true; const b = document.querySelector('[data-csrc-codone="ap2:appr_inv_C"]'); if (b) b.click(); });
  await waitFor(A, () => { const l = (window._crm && (window._crm.invoices || window._crm.invs)) || []; const c = l.find(x => x && x.id === 'INVC'); return !!(c && c.status === 'sent'); }, null, 10000);
  await sleep(800);
  const afterC = await A.ev(() => { const l = (window._crm && (window._crm.invoices || window._crm.invs)) || []; const c = l.find(x => x && x.id === 'INVC') || {}; const co = ((window._crm && window._crm.changeOrders) || []).find(x => x && x.id === 'CO5') || {};
    return { st: c.status, coWait: !!c.coWait, done: !!c.coWorkDone, coDone: !!co.workDone, by: co.workDoneBy || '', co6: !!(((window._crm && window._crm.changeOrders) || []).find(x => x && x.id === 'CO6') || {}).workDone }; });
  ok(afterC.st === 'sent' && !afterC.coWait && afterC.coDone && afterC.by === 'Demo Owner CS' && !afterC.co6, '"CO work done → invoice now": CO-1 marked done (who), its invoice out of draft; CO-2 untouched', afterC);
  ok(PORTAL_CALLS.filter(x => x === 'queue').length > q0 && !PORTAL_CALLS.includes('approve'), 'it asks for the normal invoice e-mail card (queue) — nothing approved or sent', PORTAL_CALLS);
  await showCard('ap2:appr_inv_C'); await sleep(1200);
  const cBack = await card('ap2:appr_inv_C');
  const inGroup = await A.ev(() => !!document.querySelector('details[data-csrc-cow] .apx-row[data-k="ap2:appr_inv_C"]'));
  ok(cBack && cBack.approveBtn && !inGroup && !/Waiting/.test(cBack.hold), 'the card is back in the send queue with Approve & send', { cBack, inGroup });
  /* the job's COs tab: ✅ CO work done beside each change order */
  await A.ev(() => { const sp = document.createElement('span'); sp.setAttribute('data-apxd-line', 'co|CO6'); sp.setAttribute('data-apxd-pid', 'P1'); sp.id = 'test-co6'; document.body.appendChild(sp); window._gcCardSrc.coRows(); });
  const coBtn = await A.ev(() => { const b = document.querySelector('[data-csrc-codone="co:CO6"]'); const t = b ? b.textContent.trim() : ''; if (b) b.click(); return t; });
  await waitFor(A, () => { const l = (window._crm && (window._crm.invoices || window._crm.invs)) || []; const c = l.find(x => x && x.id === 'INVD'); return !!(c && c.status === 'sent'); }, null, 10000);
  const afterD = await A.ev(() => { window._gcCardSrc.coRows(); const l = (window._crm && (window._crm.invoices || window._crm.invs)) || []; const c = l.find(x => x && x.id === 'INVD') || {}; const n = document.querySelector('#test-co6 + [data-csrc-corow]'); return { st: c.status, row: n ? n.textContent.trim() : '' }; });
  ok(coBtn === '✅ CO work done' && afterD.st === 'sent' && /✅ Work done · Demo Owner CS/.test(afterD.row), 'the change order row’s "✅ CO work done" releases its invoice and then says who marked it', { coBtn, afterD });

  /* Release hold */
  await A.ev(k => { const b = document.querySelector('[data-csrc-release="' + k + '"]'); if (b) b.click(); }, KH);
  await waitFor(A, () => { const l = (window._gcCustApprovals && window._gcCustApprovals().all) || []; const x = l.find(y => y.id === 'appr_inv_H'); return !!(x && x.holdRelease) || !!(window._gcCardSrc && !window._gcCardSrc.held({ key: 'ap2:appr_inv_H', src: 'queue', id: 'appr_inv_H' })); }, null, 15000);
  await showCard(KH); await sleep(1500);
  const cHr = await card(KH); console.log('   RELEASED', JSON.stringify(cHr));
  ok(PORTAL_CALLS.includes('holdrelease') && !PORTAL_CALLS.includes('approve'), 'Release hold asked the server (holdrelease) — no approve, nothing sent');
  ok(cHr && !cHr.hold && cHr.approveBtn && /Hold released by Demo Owner CS/.test(cHr.note), 'after Release hold: Approve & send is back, "Hold released by …" shown', cHr);
  /* provenance stamped at creation */
  await p.mouse.click(5, 5);
  const st = await A.ev(async () => {
    const l = ((window._crm && (window._crm.invs || window._crm.invoices)) || []).slice();
    l.push({ id: 'inv_' + Date.now(), type: 'client', pid: 'P1', amt: 111, createdAt: new Date().toISOString() });
    await window.idbSet('invs', l);
    const back = await window.idbGet('invs'); const r = (back || []).find(x => x && x.amt === 111);
    /* a sub bill entered in the CRM is an invoice row (type sub) on the same list — the Approvals card reads its stamp */
    const l2 = (back || []).slice(); l2.push({ id: 'inv_sub_' + Date.now(), type: 'sub', pid: 'P1', sub: 'Demo Sub LLC', amt: 50, status: 'pending_pm', createdAt: new Date().toISOString() });
    await window.idbSet('invs', l2);
    const sa = ((await window.idbGet('invs')) || []).find(x => x && x.type === 'sub' && x.amt === 50);
    const old = (back || []).find(x => x && x.id === 'INVH');
    return { inv: r && r.madeBy, sub: sa && sa.madeBy, oldTouched: !!(old && old.madeBy) };
  });
  ok(st.inv && st.inv.kind === 'person' && st.inv.name === 'Demo Owner CS' && !!st.inv.at, 'a new invoice saved after a tap is stamped madeBy (who, when, where)', st);
  ok(st.sub && st.sub.kind === 'person' && st.sub.name === 'Demo Owner CS', 'a new sub bill on the approvals list is stamped too', st);
  ok(!st.oldTouched, 'rows that were already there are never stamped');
  /* the inbox */
  await A.ev(() => window._gcInbox.open(''));
  await waitFor(A, () => document.querySelectorAll('#gc-inbox .ib-c').length >= 3, null, 15000); await sleep(600);
  const ib = await A.ev(() => [...document.querySelectorAll('#gc-inbox .ib-c')].map(e => ({ k: e.getAttribute('data-k'), hold: (e.querySelector('[data-ib-hold]') || {}).textContent || '', made: (e.querySelector('[data-ib-made]') || {}).textContent || '', ok: !!e.querySelector('[data-ib-ok]'), rel: !!e.querySelector('[data-ib-release]') })));
  console.log('   inbox', JSON.stringify(ib));
  const ibA = ib.find(x => x.k === KA), ibO = ib.find(x => x.k === KO);
  ok(ibA && /On hold: SEND AFTER/.test(ibA.hold) && !ibA.ok && !ibA.rel && /card made by automation/.test(ibA.made), 'inbox: SEND AFTER card on hold, no Approve, Made by line', ibA);
  ok(ibO && !ibO.hold && ibO.ok && /card made by automation “Invoice e-mail queueing”/.test(ibO.made), 'inbox: a normal card keeps ✅ Approve and says the automation made it', ibO);
  if (SHOTS) { await p.screenshot({ path: path.join(SHOTS, 'desktop_inbox_hold_madeby.png') }); await phone(); await sleep(900); await p.screenshot({ path: path.join(SHOTS, 'phone_inbox_hold_madeby.png') }); await desk(); }
  await A.ev(() => window._gcInbox.close());
  ok(!A.dialogs.length, 'no browser dialogs', A.dialogs);
  ok(!A.errs.length, 'no page errors', A.errs.slice(0, 3));
} catch (e) { fail++; console.log('  ✗ FAIL threw', e && e.stack || e); }
for (const c of OPEN) { try { await c.close(); } catch (e) {} }
console.log(`CARDSRC ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
