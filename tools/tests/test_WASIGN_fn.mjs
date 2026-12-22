// test_WASIGN_fn.mjs [worktree] — ✍️ the Work Authorization and the Direction to Pay, signed in the customer portal (coverage
// audit: no test). The REAL pieces, offline (tools/tests/custportal_world.mjs: fake Supabase / storage / Resend, the made-up
// "Sample Customer" job):
//   1  the CRM (patch AUTO13 in index.html, run in a node vm with a stub window): Claim → "✍️ Send work authorization" (+ a
//      Direction to Pay) → two signature requests in the portal (real portal-sign.js 'request'); the PM pressed Send himself, so the
//      "please sign" e-mail goes at once, recorded as his own click (patch APPRTRUST, owner 12/16 + 12/17: "if I manually send any
//      document it doesn't have to be approved"). What the page asks by itself (askCOs, every new change order) waits on ✅ Approvals.
//   2  the customer (real portal-sign.js 'view' / 'sign'): each paper's acknowledgement is REQUIRED — the emergency / mitigation
//      payment paragraph on both, the Cancellation / O&P paragraph on the Direction to Pay — refused without it (nothing saved,
//      nothing told); with it: signed, the acknowledgements kept with the signature and printed on the signed copy, the signed
//      PDF stored; the next actions fire: the Office To-Do, the PM's e-mail and the PM's text; never twice
//   3  back in the CRM (AUTO13 fileSignedWA): each signed copy is filed onto the claim once (kind workauth / dtp, the stored PDF)
//   4  portal.html sends both acknowledgements (patch SIGNACK) and refuses Sign until they are ticked
// Usage: node tools/tests/test_WASIGN_fn.mjs [worktree]
import { pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
import vm from 'vm';
import zlib from 'zlib';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }

const Wd = await import(pathToFileURL(path.join(WT, 'tools/tests/custportal_world.mjs')).href);
const S = Wd.S, PMH = { authorization: 'Bearer good-pm' }, L = () => ({ 'x-portal-token': S.link });
Wd.setDay(); Wd.fullClock(); Wd.seedSample({ crmDocs: false }); Wd.resetCaches();
const ST = require(path.join(Wd.FNDIR, '_lib/signtext.js'));
const TX = []; ST._deps.notify = async o => { TX.push(o); return { sent: 1 }; }; ST._deps.now = () => Date.now();
Wd.put('gc_sign_requests', []); Wd.put('gc_office_tasks', []); Wd.put('gc_approval_queue', []);

/* ── the CRM: patch AUTO13's script in a vm with a stub window ── */
const html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
const m13 = /<script id="gc-patch-auto13">([\s\S]*?)<\/script>/.exec(html);
ok(!!m13, 'index.html has the AUTO13 script');
const CLAIM = { id: 'CL1', projectId: S.pid, insured: S.customer.name, address: S.customer.address, claimNumber: 'SAMPLE-CLM-1', carrier: S.carrier, docs: [], notes: [] };
const FILED = [];
const claims = { settings: () => ({}), get: id => id === CLAIM.id ? CLAIM : null, update: async (id, fn) => { fn(CLAIM); return CLAIM; }, doc: (id, d) => { FILED.push(d); CLAIM.docs.push(d); } };
class FakePdf { constructor(){ this.lines = []; } setFont(){} setFontSize(){} setTextColor(){} addPage(){} text(t){ this.lines.push(String(t)); } splitTextToSize(t){ return String(t).split('\n'); }
  output(){ return new Blob([Wd.pdfOf('Claim paper', this.lines.slice(0, 30))], { type: 'application/pdf' }); } }
const W = { console, Blob, File, Promise, Date, JSON, Math, setTimeout: () => 0, setInterval: () => 0, clearInterval(){}, MutationObserver: function(){ this.observe = () => {}; },
  _gcClaims: claims, _crm: { projects: Wd.get('projects'), users: Wd.get('users') }, jspdf: { jsPDF: FakePdf },
  _gcStoreFile: async (file, meta) => { const buf = Buffer.from(await file.arrayBuffer()); return { ref: Wd.storeFile(buf, 'pdf', 'application/pdf'), name: meta.name }; },
  _gcPortalESign: async o => { const r = await Wd.handlerCall('portal-sign', { action: 'request', projectId: o.pid, kind: o.kind, refId: o.refId, title: o.title, docRef: o.ref, docName: o.name }, PMH); if (!r.data.ok) throw new Error(r.data.error || 'request failed'); return r.data; },
  _gcAuto5: { requests: () => Wd.get('gc_sign_requests') || [] } };
W.window = W;
W.document = { readyState: 'loading', addEventListener(){}, createElement: () => ({ style: {}, appendChild(){} }), body: {}, head: { appendChild(){} }, querySelector: () => null, querySelectorAll: () => [] };
vm.createContext(W);
vm.runInContext(m13[1], W, { filename: 'index.html#gc-patch-auto13' });
const A13 = W._gcAuto13;
ok(A13 && typeof A13.sendWA === 'function' && typeof A13.fileSignedWA === 'function', 'AUTO13 loads (window._gcAuto13: sendWA, fileSignedWA)');

console.log('1. the CRM sends the Work Authorization + Direction to Pay');
const mail0 = Wd.RESEND.length;
await A13.sendWA(CLAIM.id, true);
const reqs = () => (Wd.get('gc_sign_requests') || []).filter(r => /^(workauth|dtp)_CL1$/.test(r.refId));
const wa = () => reqs().find(r => r.refId === 'workauth_CL1'), dtp = () => reqs().find(r => r.refId === 'dtp_CL1');
ok(reqs().length === 2 && wa().title === 'Work authorization' && dtp().title === 'Direction to Pay' && wa().status === 'pending' && wa().kind === 'doc' && Wd.FILES[wa().docRef.replace('sb:crm-files/', '')],
  'two signature requests (Work authorization, Direction to Pay), each with its PDF stored', reqs().map(r => [r.refId, r.title, r.status]));
ok(CLAIM.workAuth && CLAIM.workAuth.dtp === true && CLAIM.workAuth.requests.length === 2 && /sent to the homeowner/.test(CLAIM.notes.slice(-1)[0].text), 'the claim records it (who, when, both requests) with an internal note', CLAIM.workAuth);
const aq = (Wd.get('gc_approval_queue') || []).filter(x => /^appr_sign_/.test(x.id));
const toCust = from => Wd.RESEND.slice(from).filter(m => [].concat(m.to).indexOf(S.customer.email) >= 0);
ok(aq.length === 2 && aq.every(x => x.status === 'sent' && x.to === S.customer.email && x.byClick && x.byClick.email === S.pm.email && x.trust && x.trust.direct === 'click'),
  'the PM pressed Send himself: both "please sign" e-mails are recorded as his own click', aq.map(x => [x.id, x.status, x.byClick]));
ok(toCust(mail0).length === 2 && toCust(mail0).every(m => /^Please review and sign: (Work authorization|Direction to Pay)/.test(m.subject)), '… and exactly those two e-mails went to the customer', toCust(mail0).map(m => m.subject));
{ /* patch COASKCARD: nobody clicked — index.html askCOs asks for a new change order from whichever staff browser is open */
  const coFn = /function askCOs\(\)\{[\s\S]*?\n\}/.exec(html);
  ok(coFn && /kind: 'change_order'/.test(coFn[0]) && /auto: true/.test(coFn[0]) && !/docRef/.test(coFn[0]), 'the page marks the change orders it asks for by itself (auto, no paper attached)');
  const n = Wd.RESEND.length, base = { action: 'request', projectId: S.pid, kind: 'change_order', amount: 450 };
  let q = await Wd.handlerCall('portal-sign', Object.assign({ refId: 'COAUTO1', title: 'Change order — Sample niche', auto: true }, base), PMH);
  const card = id => (Wd.get('gc_approval_queue') || []).find(x => x.id === 'appr_sign_' + id) || {};
  ok(q.data.ok && card(q.data.id).status === 'waiting' && !card(q.data.id).byClick && toCust(n).length === 0, 'a change order the page asked for by itself waits on ✅ Approvals; nothing e-mailed to the customer', [q.data, card(q.data.id).status, toCust(n).map(m => m.subject)]);
  Wd.resetCaches();
  const seen = ((await Wd.handlerCall('portal-sign', { action: 'view' }, L())).data.items || []);
  ok(!seen.some(x => x.id === q.data.id), '… and the customer does not see it in the portal before that');
  /* patch QUIETSIGN: a customer paper the CRM filed by itself (the intake) — the page says quiet */
  ok(/docName: it\.name, amount: m\.amount \|\| null, auto: true, quiet: it\.quiet === true \}/.test(html), 'the page says when nobody dropped the file (quiet)');
  q = await Wd.handlerCall('portal-sign', { action: 'request', projectId: S.pid, kind: 'doc', refId: 'DOCQ1', title: 'Document — Sample', auto: true, quiet: true }, PMH);
  ok(q.data.ok && card(q.data.id).status === 'waiting' && toCust(n).length === 0, 'a paper the CRM filed by itself waits on ✅ Approvals too', [q.data, card(q.data.id).status]);
  q = await Wd.handlerCall('portal-sign', Object.assign({ refId: 'COTAP1', title: 'Change order — Sample shelf' }, base), PMH);
  ok(q.data.ok && card(q.data.id).status === 'sent' && card(q.data.id).byClick && toCust(n).length === 1, 'a change order the PM sends himself goes at once', [q.data, card(q.data.id).status]);
}
Wd.resetCaches();

console.log('2. the customer signs — the acknowledgements are required');
const view = async () => ((await Wd.handlerCall('portal-sign', { action: 'view' }, L())).data.items || []);
let items = await view();
const iWa = items.find(x => x.id === wa().id), iDtp = items.find(x => x.id === dtp().id);
ok(iWa && iDtp && iWa.status === 'pending' && iDtp.status === 'pending' && /work authori[sz]ation/i.test(iWa.title) && /direction to pay/i.test(iDtp.title), 'both are in the customer\'s ✍️ Papers to sign (the titles the portal keys its acknowledgement boxes on)', items.map(x => [x.title, x.status]));
const base = id => ({ action: 'sign', id, name: 'Sample Customer', agree: true, esignConsent: { agree: true, version: 'v1', at: new Date().toISOString() }, strokes: [[[10, 10], [60, 40]]] });
const todos = () => (Wd.get('gc_office_tasks') || []).filter(t => /^portal_signed_/.test(t.id));
const mail1 = Wd.RESEND.length;
let r = await Wd.handlerCall('portal-sign', base(iWa.id), L());
ok(r.status === 400 && /Emergency and mitigation/.test(r.data.error) && wa().status === 'pending', 'Work authorization WITHOUT the emergency / mitigation acknowledgement → refused, still pending', r.data);
r = await Wd.handlerCall('portal-sign', Object.assign(base(iWa.id), { emergencyPayAck: 'yes' }), L());
ok(r.status === 400 && wa().status === 'pending', '… a truthy-but-not-true value ("yes") is refused too');
r = await Wd.handlerCall('portal-sign', Object.assign(base(iDtp.id), { emergencyPayAck: true }), L());
ok(r.status === 400 && /Overhead & Profit/.test(r.data.error) && dtp().status === 'pending', 'Direction to Pay with only the emergency acknowledgement (no O&P tick) → refused', r.data);
r = await Wd.handlerCall('portal-sign', Object.assign(base(iDtp.id), { opAck: true }), L());
ok(r.status === 400 && dtp().status === 'pending', 'Direction to Pay with only the O&P tick → refused');
ok(!todos().length && Wd.RESEND.length === mail1 && !TX.length, 'the refused tries saved nothing and told nobody (no To-Do, no e-mail, no text)');

r = await Wd.handlerCall('portal-sign', Object.assign(base(iWa.id), { emergencyPayAck: true }), L());
const w1 = wa();
ok(r.status === 200 && r.data.ok && r.data.copy && w1.status === 'signed' && w1.signed.acks && w1.signed.acks.emergencyPay === true && !w1.signed.acks.op, 'Work authorization + its acknowledgement → signed; the acknowledgement is kept with the signature', { r: r.data, acks: w1.signed && w1.signed.acks });
const pdfText = ref => { const f = Wd.FILES[String(ref).replace('sb:crm-files/', '')]; if (!f) return ''; let t = f.bytes.toString('latin1');
  t.replace(/stream\r?\n([\s\S]*?)\r?\nendstream/g, (x, b) => { try { t += zlib.inflateSync(Buffer.from(b, 'latin1')).toString('latin1'); } catch (e) {} return x; }); return t; };
const t1 = pdfText(w1.signed.docRef);
ok(/^%PDF-/.test(t1) && /Emergency and mitigation services payment/.test(t1) && !/Overhead & Profit \\?\(Liquidated/.test(t1), 'the signed copy (stored PDF) shows the emergency / mitigation acknowledgement', t1.length);
let td = todos();
ok(td.length === 1 && /Sample Customer signed the document/.test(td[0].label) && /signed copy is in the job's documents/.test(td[0].note), 'the Office To-Do "✍️ … signed the document"', td.map(x => x.label));
const pmMail = Wd.RESEND.slice(mail1).filter(m => [].concat(m.to).indexOf(S.pm.email) >= 0);
ok(pmMail.length === 1 && /Signed: Document — /.test(pmMail[0].subject) && r.data.pmTold === true, 'the PM\'s e-mail "Signed: Document — …"', pmMail.map(m => m.subject));
ok(TX.length === 1 && /signed the document “Work authorization”/.test(TX[0].text) && TX[0].only[0] === S.pm.email, 'the PM\'s text (weekday noon: at once)', TX.map(x => x.text));
r = await Wd.handlerCall('portal-sign', Object.assign(base(iWa.id), { emergencyPayAck: true }), L());
ok(r.status === 409 && todos().length === 1 && TX.length === 1, 'signing again → 409; no second To-Do / text');

r = await Wd.handlerCall('portal-sign', Object.assign(base(iDtp.id), { emergencyPayAck: true, opAck: true }), L());
const d1 = dtp();
ok(r.status === 200 && d1.status === 'signed' && d1.signed.acks.emergencyPay === true && d1.signed.acks.op === true, 'Direction to Pay + both acknowledgements → signed; both kept', d1.signed && d1.signed.acks);
const t2 = pdfText(d1.signed.docRef);
ok(/Overhead & Profit \\?\(Liquidated Damages\\?\) paragraph/.test(t2) && /Emergency and mitigation services payment/.test(t2), 'its signed copy shows both acknowledgements');
ok(todos().length === 2 && TX.length === 2, 'its own Office To-Do and PM text');
items = await view();
ok(items.filter(x => /^(workauth|dtp)_/.test(reqs().find(q => q.id === x.id) ? reqs().find(q => q.id === x.id).refId : '')).every(x => x.status === 'signed' && x.signed && x.signed.url), 'the customer sees both signed, with "Open my signed copy"');

console.log('3. the signed copies are filed onto the claim (AUTO13)');
A13.fileSignedWA();
ok(FILED.length === 2 && FILED.some(d => d.kind === 'workauth' && d.ref === wa().signed.docRef && d.signRequestId === wa().id && d.signedBy === 'Sample Customer')
  && FILED.some(d => d.kind === 'dtp' && d.ref === dtp().signed.docRef) && FILED.every(d => d.internal === true), 'both signed PDFs filed on the claim (kind workauth / dtp, who and when)', FILED.map(d => [d.kind, d.name]));
A13.fileSignedWA(); A13.fileSignedWA();
ok(FILED.length === 2, 'the next ticks file nothing twice');

console.log('4. portal.html');
{
  const ph = fs.readFileSync(path.join(WT, 'portal.html'), 'utf8');
  const call = /api\(\{ action: 'sign', id: x\.id,[^\n]*?\}\)/.exec(ph);
  ok(call && /emergencyPayAck: denAck \? true : undefined/.test(call[0]) && /opAck: opAck \? true : undefined/.test(call[0]), 'the Sign call sends emergencyPayAck AND opAck', call && call[0].slice(0, 300));
  ok(/if \(opAck && !opAck\.checked\) \{ msg\.textContent = 'Please tick the box to acknowledge the Cancellation/.test(ph) && /if \(denAck && !denAck\.checked\) \{ msg\.textContent = 'Please tick the box to acknowledge the Emergency/.test(ph),
    'the page refuses Sign until each acknowledgement is ticked');
  ok(/var isDtp = \/direction to pay\/i\.test/.test(ph) && /var isWa = \/work authori\[sz\]ation\/i\.test/.test(ph), 'the page shows the boxes for the same titles the server checks');
}
Date.now = Wd.realNow;
console.log('\nWASIGN: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
