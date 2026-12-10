// test_DOCEDIT.mjs <build-dir> [shot-dir] — patch DOCEDIT (owner 12/9: "be able to edit any documents from jobs directly before i send
// to the portals or to customers"). Made-up data only, the offline harness, the real send-email "jobshare" code with the mailer mocked.
//   A. the patch: in, idempotent, no pop-ups / repeating timers / navy / model names in the new code.
//   B. the server (_lib/jobshare.js): an edited version keeps its original's blocks — an edited sub invoice never goes to a customer,
//      whatever it is called now; an edited ordinary paper goes.
//   C. a generated paper (HTML on the job): 📄 Documents → ✉️ E-mail → ✏️ Edit → change the words → 💾 Save → a new version (PDF) on the
//      job, the original kept (editedTo); Send → the e-mail carries the edited version (the server finds it on the job).
//   D. a PDF: ✏️ Edit → text box, white-out (the page is made flat: the covered words are gone from the file), page 2 taken out →
//      a new PDF version, the original kept; it was in the portal → the edited version is there now, the old one off.
//   E. the portal sheet (What the customer sees) and the job's lists show the newest version; a signed paper can't be edited.
//   F. role gate: a crew sign-in gets no ✏️ and the editor refuses; a PM gets it (phone, full screen).
//   G. patch DOCEDIT2 (owner 12/9): estimates, invoices, change orders and pay apps are never edited here — not even their PDF in
//      📄 Documents: "Change this in the … itself" + a button to that editor; the save path refuses; the server never sends or shows
//      a hand-edited copy (B3–B6, node).
import path from 'path'; import fs from 'fs'; import os from 'os'; import { execFileSync } from 'child_process'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const LIBS = process.env.GC_LIBS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/libs';   /* npm pdfjs-dist 3.11.174 / html2pdf.js 0.10.1 / mammoth 1.6.0 — the same bytes as the pinned cdnjs files */
const H = await import(process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs');
const { computer, signIn, sleep, cset, cget, resetCloud, onFn } = H;
const shot = async (A, name) => { if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, name + '.png') }); };
const T = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const NEWJS = fs.readFileSync(path.join(ROOT, 'tools/docedit.js'), 'utf8');

/* ═══ A ═══ */
ok('A1 the editor is in the page once (gc-patch-docedit) and the share / compose / portal hooks are in', T.split('/* __GC_PATCH_DOCEDIT__').length === 2 && T.includes('W._gcDocEdit.decorateShare(o, L, p)') && T.includes('data-gcde-compose') && T.includes('data-gcde-q=') && T.includes('data-gcde-fs'));
{ const tmp = path.join(os.tmpdir(), 'docedit_idem_' + process.pid + '.html'); fs.writeFileSync(tmp, T); const out = execFileSync('python3', [path.join(ROOT, 'tools/patch_DOCEDIT.py'), tmp]).toString(); fs.unlinkSync(tmp);
  ok('A2 a re-run prints "already patched"', /already patched/.test(out), out); }
{ const code = NEWJS.replace(/\/\*[\s\S]*?\*\//g, '');
  ok('A3 no pop-ups (alert / confirm / prompt), no repeating timers, no navy, no model names in the new code', !/\b(alert|confirm|prompt)\s*\(/.test(code) && !/setInterval\s*\(/.test(code) && !/navy|#1e3a8a|#172554|#1e1b4b|#0f2440|#0b1f3a|#14213d|#1e3a5f/i.test(NEWJS) && !/claude-|sonnet|opus|haiku|gpt-?\d/i.test(NEWJS)); }

/* ═══ B — the server ═══ */
const JS = require(path.join(ROOT, 'netlify/functions/_lib/jobshare.js'));
{
  const data = { projects: [{ id: 'P1', name: 'Demo Kitchen', client: 'Sample Homeowner', clientEmail: 'homeowner@example.com' }],
    projectDocs: [{ id: 'DS', pid: 'P1', name: 'Sub invoice - Demo Plumbing.pdf', cat: 'Sub Docs', ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf' },
      { id: 'E1', pid: 'P1', name: 'Plumbing.pdf', cat: 'Other', ref: 'sb:crm-files/' + 'b'.repeat(64) + '.pdf', editOf: 'doc:DS' },
      { id: 'E2', pid: 'P1', name: 'Plumbing v3.pdf', ref: 'sb:crm-files/' + 'c'.repeat(64) + '.pdf', editOf: 'doc:E1' },
      { id: 'DW', pid: 'P1', name: 'Warranty.pdf', ref: 'sb:crm-files/' + 'd'.repeat(64) + '.pdf' },
      { id: 'E3', pid: 'P1', name: 'Warranty.pdf', ref: 'sb:crm-files/' + 'e'.repeat(64) + '.pdf', editOf: 'doc:DW' }] };
  const c1 = JS.check(data, 'P1', [{ k: 'doc', id: 'E1' }], 'customer'), c2 = JS.check(data, 'P1', [{ k: 'doc', id: 'E2' }], 'customer'), c3 = JS.check(data, 'P1', [{ k: 'doc', id: 'E3' }], 'customer');
  ok('B1 an edited sub invoice renamed "Plumbing.pdf" is still a sub paper — never to a customer (and the edit of the edit too)', !c1.ok && /sub-cost/.test(JSON.stringify(c1.blocked)) && !c2.ok, { c1, c2 });
  ok('B2 an edited ordinary paper (warranty) goes to the customer', c3.ok && c3.docs[0].id === 'E3', c3);
}
{ /* patch DOCEDIT2 — the server side */
  const MP = require(path.join(ROOT, 'netlify/functions/_lib/moneypaper.js'));
  const core = t => { const a = t.indexOf('/* MONEYPAPER-CORE ▼'), b = t.indexOf('/* MONEYPAPER-CORE ▲ */'); return a >= 0 && b > a ? t.slice(a, b) : null; };
  const srv = fs.readFileSync(path.join(ROOT, 'netlify/functions/_lib/moneypaper.js'), 'utf8');
  ok('B3 the money-paper rule is the same text in the page (tools/docedit.js) and the server (_lib/moneypaper.js)', !!core(srv) && core(srv) === core(NEWJS));
  const yes = [[{ estimateId: 'E9', name: 'Kitchen.pdf' }, 'est'], [{ kind: 'invoice', name: 'x.pdf' }, 'inv'], [{ cat: 'Change Orders', name: 'x.pdf' }, 'co'], [{ source: 'estimate_builder', name: 'x.pdf' }, 'est'],
    [{ kind: 'pay_app', name: 'x.pdf' }, 'payapp'], [{ name: 'GrayCo_Proposal_Framing.pdf' }, 'est'], [{ name: 'Invoice 1042.pdf' }, 'inv'], [{ name: 'Change Order 2 - Demo Kitchen.pdf' }, 'co'], [{ name: 'CO #3.pdf' }, 'co'],
    [{ name: 'Pay App 4.pdf' }, 'payapp'], [{ name: 'AIA G702 - March.pdf' }, 'payapp'], [{ name: 'G703 continuation.pdf' }, 'payapp'], [{ name: 'Estimate_Demo.pdf' }, 'est'], [{ k: 'inv', id: 'I1', t: 'Invoice 7' }, 'inv'], [{ k: 'co', id: 'C1' }, 'co'],
    [{ name: 'Edited.pdf', editOfName: 'Invoice 55.pdf' }, 'inv']];
  const no = [{ name: 'Warranty — Demo Kitchen.pdf', type: 'application/pdf' }, { name: 'Final inspection report.pdf', cat: 'Closeout' }, { name: 'Mold disclosure.pdf' }, { name: 'Cover letter.pdf' }, { name: 'Lien waiver.pdf' }, { name: 'Scope of work.pdf', cat: 'Documents' }, { name: 'Coordinates.pdf' }, { name: 'Invoicing policy.pdf' }];
  const bad = yes.filter(([d, k]) => !(MP.moneyPaper(d) && MP.moneyPaper(d).k === k)).map(x => x[0]).concat(no.filter(d => MP.moneyPaper(d)));
  ok('B4 estimates / invoices / change orders / pay apps are told apart by ids, kind / type / source / category, then the file name; ordinary papers are not', bad.length === 0, bad);
  const data = { projects: [{ id: 'P1', name: 'Demo Kitchen', client: 'Sample Homeowner', clientEmail: 'homeowner@example.com' }],
    projectDocs: [{ id: 'ESTPDF', pid: 'P1', name: 'GrayCo Proposal - Demo Kitchen.pdf', estimateId: 'E9', ref: 'sb:crm-files/' + 'f'.repeat(64) + '.pdf', portalShare: true, replacedBy: 'X1', replacedAt: '2026-12-01' },
      { id: 'X1', pid: 'P1', name: 'Scope.pdf', ref: 'sb:crm-files/' + '1'.repeat(64) + '.pdf', editOf: 'doc:ESTPDF', editOfName: 'GrayCo Proposal - Demo Kitchen.pdf', portalShare: true },
      { id: 'X3', pid: 'P1', name: 'Scope v3.pdf', ref: 'sb:crm-files/' + '3'.repeat(64) + '.pdf', editOf: 'doc:X1', portalShare: true },
      { id: 'X2', pid: 'P1', name: 'Invoice 1042.pdf', ref: 'sb:crm-files/' + '2'.repeat(64) + '.pdf', editOf: 'doc:NOPE', portalShare: true }] };
  const c4 = JS.check(data, 'P1', [{ k: 'doc', id: 'X1' }], 'customer'), c5 = JS.check(data, 'P1', [{ k: 'doc', id: 'X2' }], 'customer'), c6 = JS.check(data, 'P1', [{ k: 'doc', id: 'ESTPDF' }], 'customer'), c7 = JS.check(data, 'P1', [{ k: 'doc', id: 'X3' }], 'customer');
  ok('B5 a hand-edited copy of an estimate PDF (even renamed "Scope.pdf"), or of an invoice, (and an edit of that edit) is refused by the send; the estimate\'s own PDF still goes', !c4.ok && /change it in the estimate itself/.test(JSON.stringify(c4.blocked)) && !c5.ok && /invoice/.test(JSON.stringify(c5.blocked)) && !c7.ok && c6.ok, { c4, c5, c6, c7 });
  const PO = require(path.join(ROOT, 'netlify/functions/portal.js'));
  const shown = data.projectDocs.filter(d => PO._estin.docShown(d, 'P1', {})).map(d => d.id);
  const dv = await PO._core.docVerOf({ projectDocs: data.projectDocs, gc_sign_requests: [] }, data.projectDocs.filter(d => d.id === 'ESTPDF'));
  ok('B6 the portal never shows such a copy, and it never takes the estimate\'s PDF off', !shown.includes('X1') && !shown.includes('X2') && shown.includes('ESTPDF') && MP.blockedEdit(data.projectDocs[2], data.projectDocs) && !(dv.of('ESTPDF') && dv.of('ESTPDF').state === 'replaced'), { shown, st: dv.of('ESTPDF') });
}

/* ═══ the world (made up) ═══ */
const L = require(path.join(ROOT, 'vendor/pdf-lib-1.17.1.min.js'));
async function pdf(pages){ const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.Helvetica); pages.forEach(t => { const p = d.addPage([612, 792]); t.forEach((x, i) => p.drawText(x, { x: 72, y: 700 - i * 30, size: 14, font: f })); }); return 'data:application/pdf;base64,' + Buffer.from(await d.save()).toString('base64'); }
const PAPER = '<!doctype html><html><head><meta charset="utf-8"><style>.lh{border-bottom:3px solid #0f766e;padding:12px 0;font:700 20px Arial}.t{font:14px Arial;padding:20px 0}</style></head><body><div class="lh">GrayCo Construction Services — Warranty</div><div class="t"><p>Customer: Sample Homeowner</p><p id="term">Warranty term: 1 year</p><p>Covers workmanship.</p></div></body></html>';
const now = new Date().toISOString();
const PDF2 = await pdf([['Final inspection report', 'Page one SECRETWORD 1234', 'Inspector: Demo'], ['Page two text']]);
const IMG = await (async () => pdf([['Signed contract (made up)']]))();
resetCloud();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u5', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }, { id: 'u6', name: 'Demo Crew', email: 'sbiffle@grayco-cs.com', role: 'Crew', active: true }]);
cset('projects', [{ id: 'P1', name: 'Demo Kitchen', client: 'Sample Homeowner', clientEmail: 'homeowner@example.com', clientPhone: '9015550100', address: '1 Demo St, Memphis, TN', status: 'active', type: 'Kitchen', pm: 'Demo PM', createdAt: now, updatedAt: now }]);
cset('projectDocs', [
  { id: 'DH', pid: 'P1', name: 'Warranty — Demo Kitchen.html', cat: 'Warranty Docs', type: 'text/html', data: 'data:text/html;base64,' + Buffer.from(PAPER).toString('base64'), size: PAPER.length, uploaded: now.slice(0, 10), uploadedAt: now, by: 'Office', fromTemplate: 'gen:warranty' },
  { id: 'DP', pid: 'P1', name: 'Final inspection report.pdf', cat: 'Closeout', type: 'application/pdf', data: PDF2, uploadedAt: now, by: 'Office', portalShare: true, portalLive: true, portalLiveAt: now },
  { id: 'DSIG', pid: 'P1', name: 'Contract.pdf', cat: 'Contracts', type: 'application/pdf', data: IMG, uploadedAt: now, signedAt: now, by: 'Office' },
  { id: 'DEST', pid: 'P1', name: 'GrayCo_Proposal_Demo_Kitchen.pdf', cat: 'Estimates', type: 'application/pdf', data: IMG, uploadedAt: now, by: 'Office', estimateId: 'E9' },
  { id: 'DINV', pid: 'P1', name: 'Invoice 1042.pdf', cat: 'Documents', type: 'application/pdf', data: IMG, uploadedAt: now, by: 'Office' }]);
const MAIL = [];
const WHO = { ok: true, email: 'wjohnson@grayco-cs.com', name: 'Wesley Johnson' };
const SE = require(path.join(ROOT, 'netlify/functions/send-email.js'));
const coreH = { kvRead: async keys => { const o = {}; keys.forEach(k => { o[k] = cget(k); }); return o; }, kvListUpdate: async (k, f) => { const l = cget(k); const r = f(Array.isArray(l) ? l : []); if (r) cset(k, r.list); return { ok: true }; } };
const sendPersonal = async b => { MAIL.push(b); return { statusCode: 200, body: JSON.stringify({ ok: true, entry: { id: 'mail' + MAIL.length } }) }; };
onFn('send-email', async ({ body }) => { if (!body || body.mode !== 'jobshare') return { ok: true }; const r = await SE._jobshare.sendJobShare(body, WHO, 'k', {}, { core: coreH, sendPersonal }); return { status: r.statusCode, body: r.body }; });
onFn('portal', ({ body }) => ({ ok: true }));
onFn('portal-sign', ({ body }) => ({ ok: true, items: [] }));
const STORE = new Map();   /* the file store across computers: what one uploads another reads */
const libs = async A => {
  await A.ctx.route(/\/storage\/v1\/object\//, r => { const rq = r.request(), n = rq.url().split('?')[0].split('/').pop(), m = rq.method();
    if (m === 'POST' || m === 'PUT') { const b = rq.postDataBuffer(); if (b && b.length) STORE.set(n, b); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"Key":"x"}' }); }
    if (m === 'GET' && STORE.has(n)) return r.fulfill({ status: 200, body: STORE.get(n), contentType: /pdf$/.test(n) ? 'application/pdf' : 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
    if (m === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    return r.fulfill({ status: m === 'GET' ? 404 : 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: m === 'GET' ? '{"error":"not found"}' : '{}' }); });
  const serve = (rx, f) => A.ctx.route(rx, r => r.fulfill({ path: path.join(LIBS, f), contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await serve(/cdnjs\.cloudflare\.com\/ajax\/libs\/pdf\.js\/3\.11\.174\/pdf\.min\.js/, 'pdfjs-dist-3.11.174/package/build/pdf.min.js');
  await serve(/cdnjs\.cloudflare\.com\/ajax\/libs\/pdf\.js\/3\.11\.174\/pdf\.worker\.min\.js/, 'pdfjs-dist-3.11.174/package/build/pdf.worker.min.js');
  await serve(/cdnjs\.cloudflare\.com\/ajax\/libs\/html2pdf\.js\/0\.10\.1\/html2pdf\.bundle\.min\.js/, 'html2pdf.js-0.10.1/package/dist/html2pdf.bundle.min.js');
  await serve(/cdnjs\.cloudflare\.com\/ajax\/libs\/mammoth\/1\.6\.0\/mammoth\.browser\.min\.js/, 'mammoth-1.6.0/package/mammoth.browser.min.js');
};
const waitIn = async (A, f, arg, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await A.ev(f, arg).catch(() => null); if (v) return v; await sleep(250); } return v; };
const docs = () => (cget('projectDocs') || []);
const cloudDoc = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const d = docs().find(f); if (d) return d; await sleep(250); } return null; };
const docText = (A, ref) => A.ev(async ref => { const b = await window._gcFileBlob(ref); const u8 = new Uint8Array(await b.arrayBuffer()); const head = String.fromCharCode.apply(null, u8.slice(0, 5)); const d = await window.pdfjsLib.getDocument({ data: u8.slice(0) }).promise; let t = ''; for (let i = 1; i <= d.numPages; i++) { const c = await (await d.getPage(i)).getTextContent(); t += c.items.map(x => x.str).join(' ') + '\n'; } return { pages: d.numPages, text: t, head }; }, ref);

/* ═══ C — a generated paper ═══ */
const A = await computer('wjohnson@grayco-cs.com', { build: BUILD });
await libs(A);
await signIn(A, 'wjohnson@grayco-cs.com', 20000);
ok('C0 the CRM is up with ✏️ Edit before sending', !!await waitIn(A, () => window._gcDocEdit && window._gcFieldSimple && window._gcFieldDocs && (window._crm.projects || []).length >= 1, null, 60000));
ok('C0 an admin may edit (by role)', await A.ev(() => window._gcDocEdit.canEdit()));
await A.ev(() => { document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); window._gcFieldSimple.docs('P1'); });
const rows = await waitIn(A, () => { const o = document.querySelector('.gc-fs-sheet[data-fs-files="docs"]'); return o && o.querySelector('[data-fs-key="doc:DH"]') && o.querySelector('[data-fs-key="doc:DP"]') && [...o.querySelectorAll('[data-fs-key]')].map(r => r.getAttribute('data-fs-key') + '=' + !!r.querySelector('[data-gcde-fs]')); }, null, 20000);
ok('C1 📄 Documents: ✏️ Edit on the paper and the PDF, none on the signed contract', rows && rows.includes('doc:DH=true') && rows.includes('doc:DP=true') && rows.includes('doc:DSIG=false'), rows);
ok('C1 …none on the estimate\'s PDF or the invoice PDF either (DOCEDIT2)', rows && rows.includes('doc:DEST=false') && rows.includes('doc:DINV=false'), rows);
await A.ev(() => document.querySelector('[data-fs-key="doc:DH"] [data-fs-d="mail"]').click());
const share = await waitIn(A, () => { const o = document.querySelector('[data-fs-share="mail"]'); return o && o.querySelector('[data-gcde-share] [data-gcde-i]') && o.innerText; }, null, 8000);
ok('C2 ✉️ E-mail: the file going has ✏️ Edit next to it', !!share && /Edit before sending/.test(share), share);
await shot(A, 'docedit_send');
await A.ev(() => document.querySelector('[data-fs-share="mail"] [data-gcde-i="0"]').click());
const ready = await waitIn(A, () => { const f = document.querySelector('#gc-de iframe.gcde-ifr'); const d = f && f.contentDocument; return d && d.designMode === 'on' && /Warranty term: 1 year/.test(d.body.textContent) && /GrayCo Construction Services/.test(d.body.textContent); }, null, 15000);
ok('C3 the paper opens full screen as an editable page, letterhead kept', !!ready && await A.ev(() => { const o = document.getElementById('gc-de'), r = o.getBoundingClientRect(); return r.width >= innerWidth - 1 && r.height >= innerHeight - 1; }));
await A.ev(() => document.querySelector('#gc-de [data-de="find"]').click());
await A.page().fill('#gc-de [data-de-f="find"]', 'Warranty term: 1 year');
await A.page().fill('#gc-de [data-de-f="with"]', 'Warranty term: 2 years (edited)');
await A.ev(() => document.querySelector('#gc-de [data-de="repl"]').click());
/* and typed in place: a new line at the end of the paper */
await A.ev(() => { const d = document.querySelector('#gc-de iframe').contentDocument; const p = d.createElement('p'); p.textContent = 'Added by staff before sending.'; d.body.appendChild(p); d.dispatchEvent(new Event('input')); });
await A.page().fill('#gc-de [data-de-f="note"]', 'Term changed to 2 years');
await shot(A, 'docedit_paper');
const portalBox = await A.ev(() => { const c = document.querySelector('#gc-de [data-de-f="portal"]'); return c ? c.checked : null; });
ok('C4 the paper was not in the portal → "show in the portal" is not ticked for you', portalBox === false, portalBox);
await A.ev(() => document.querySelector('#gc-de [data-de="save"]').click());
await waitIn(A, () => !document.getElementById('gc-de'), null, 60000);
const st1 = await A.ev(() => window._gcDocEdit.state());
const recH = await cloudDoc(d => d.editOf === 'doc:DH', 8000); await cloudDoc(d => d.id === 'DH' && d.editedTo, 8000);   /* the note was just typed: the push must not wait out the 45 s typing pause */
ok('C5 💾 Save → a new version on the job (PDF, "Edited by", the note), in the cloud', !!recH && /\.pdf$/.test(recH.name) && recH.type === 'application/pdf' && /^sb:crm-files\/[0-9a-f]{64}\.pdf$/.test(recH.ref) && recH.editedBy === 'Wesley Johnson' && recH.editNote === 'Term changed to 2 years' && recH.portalShare === false, { recH, st1 });
ok('C5 …the PDF was made from the edited page (both changes), and the edited page is kept with the version', st1.render && /2 years \(edited\)/.test(st1.render.text) && /Added by staff/.test(st1.render.text) && !/1 year\b/.test(st1.render.text) && recH && /2 years \(edited\)/.test(Buffer.from(recH.editHtml.split(',')[1], 'base64').toString('utf8')), st1.render);
const orgH = docs().find(d => d.id === 'DH');
ok('C6 the original is kept (archived: editedTo → the new one), not deleted, its file untouched', orgH && orgH.editedTo === (recH && recH.id) && orgH.deleted !== true && orgH.data && orgH.data.length > 100);
const pdfH = recH ? await docText(A, recH.ref) : null;
ok('C6 the stored file is a real PDF', pdfH && pdfH.head === '%PDF-' && pdfH.pages >= 1, pdfH && { pages: pdfH.pages, head: pdfH.head });
const listTxt = await A.ev(() => document.querySelector('[data-fs-share="mail"] [data-gcde-share]').innerText);
ok('C7 the e-mail sheet now carries the edited version ("✏️ Edited by … — this version is sent")', /Edited by Wesley Johnson/.test(listTxt) && /\.pdf/.test(listTxt), listTxt);
await A.ev(() => { const r = document.querySelector('[data-fs-share="mail"] input[name="gcfs-to"][value="cust"]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); });
await sleep(300);
const mail0 = MAIL.length;
await A.ev(() => document.querySelector('[data-fs-share="mail"] [data-fs-send]').click());
const sentMsg = await waitIn(A, () => { const e = document.querySelector('[data-fs-share="mail"] [data-fs-st]'); return e && /E-mailed|Not sent/.test(e.textContent) && e.textContent; }, null, 15000);
const sentReq = A.fn.filter(x => x.name === 'send-email' && x.body && x.body.mode === 'jobshare').pop();
ok('C8 Send → the request names the edited version (not the original)', sentReq && sentReq.body.items.length === 1 && sentReq.body.items[0].k === 'doc' && sentReq.body.items[0].id === (recH && recH.id), sentReq && sentReq.body.items);
ok('C8 …the server found it on the job and attached the edited PDF to the customer\'s e-mail', MAIL.length === mail0 + 1 && MAIL[mail0].attachments.length === 1 && MAIL[mail0].attachments[0].ref === (recH && recH.ref) && /E-mailed/.test(sentMsg || ''), { sentMsg, att: MAIL[mail0] && MAIL[mail0].attachments });
await A.ev(() => document.querySelectorAll('.gc-fs-sheet').forEach(o => o.remove()));

/* ═══ D — a PDF ═══ */
await A.ev(() => { window._gcFieldSimple.docs('P1'); });
await waitIn(A, () => document.querySelector('.gc-fs-sheet [data-fs-key="doc:DP"] [data-gcde-fs]'), null, 15000);
const dhGone = await waitIn(A, () => !document.querySelector('.gc-fs-sheet [data-fs-key="doc:DH"]') && !!document.querySelector('.gc-fs-sheet [data-fs-key^="doc:de_"]'), null, 8000);
ok('D0 📄 Documents shows the newest version of the paper (the original is not listed twice)', dhGone, await A.ev(() => ({ keys: [...document.querySelectorAll('.gc-fs-sheet [data-fs-key]')].map(e => e.getAttribute('data-fs-key')), mem: (window._crm && window._crm.projectDocs || []).filter(d => d && (d.id === 'DH' || d.editOf)).map(d => d.id + '<' + (d.editOf || '')) })));
await A.ev(() => document.querySelector('.gc-fs-sheet [data-fs-key="doc:DP"] [data-gcde-fs]').click());
const pv = await waitIn(A, () => document.querySelectorAll('#gc-de .gcde-pg canvas').length === 2, null, 30000);
if (!pv) console.log('   pv', await A.ev(() => (document.querySelector('#gc-de [data-de-body]') || {}).innerText), A.errs);
ok('D1 the PDF opens with its 2 pages drawn (pdf.js) and the tools (text · cover · white-out · note · sign · date)', !!pv && await A.ev(() => ['text', 'cover', 'white', 'note', 'sign', 'date'].every(t => document.querySelector('#gc-de [data-de-tool="' + t + '"]'))));
/* a text box by tapping: the Text tool, then the page */
await A.ev(() => document.querySelector('#gc-de [data-de-tool="text"]').click());
const box1 = await A.ev(() => { const r = document.querySelectorAll('#gc-de .gcde-pg')[0].getBoundingClientRect(); return { x: r.left + r.width * 0.12, y: r.top + r.height * 0.45 }; });
await A.page().mouse.click(box1.x, box1.y);
await sleep(200);
await A.page().keyboard.type('EDITED NOTE 42');
/* white-out over the secret line (page 1, y≈92 pt from the top), a signature and the date */
await A.ev(() => { const c = window._gcDocEdit.ctx(); c.addItem(0, 'white', 66, 78, { w: 300, h: 26 }); c.addItem(0, 'date', 400, 700); const cv = document.createElement('canvas'); cv.width = 300; cv.height = 100; const g = cv.getContext('2d'); g.lineWidth = 4; g.beginPath(); g.moveTo(10, 80); g.bezierCurveTo(80, 0, 150, 100, 290, 20); g.stroke(); c.addItem(0, 'sign', 360, 620, { png: cv.toDataURL('image/png') }); });
await A.ev(() => document.querySelectorAll('#gc-de [data-de-p="del"]')[1].click());
const pdfUi = await A.ev(() => ({ del: document.querySelectorAll('#gc-de .gcde-pgw.del').length, items: document.querySelectorAll('#gc-de .gcde-it').length, portal: document.querySelector('#gc-de [data-de-f="portal"]').checked }));
ok('D2 text typed on the page, white-out, signature, date; page 2 taken out; it is in the portal → "show the edited version" ticked', pdfUi.del === 1 && pdfUi.items === 4 && pdfUi.portal === true, pdfUi);
await A.ev(() => document.getElementById('gc-de').querySelector('.gcde-body').scrollTo(0, 0));
await shot(A, 'docedit_pdf');
await A.ev(() => document.querySelector('#gc-de [data-de="save"]').click());
await waitIn(A, () => !document.getElementById('gc-de'), null, 60000);
await sleep(500);
const recP = await cloudDoc(d => d.editOf === 'doc:DP'); const orgP = await cloudDoc(d => d.id === 'DP' && d.editedTo) || docs().find(d => d.id === 'DP');
if (!recP) console.log('   state', JSON.stringify(await A.ev(() => window._gcDocEdit.state())));
const pdfP = recP ? await docText(A, recP.ref) : null;
ok('D3 a new PDF version: 1 page, the typed words and the date on it', pdfP && pdfP.pages === 1 && /EDITED NOTE 42/.test(pdfP.text) && /\d{2}\/\d{2}\/\d{4}/.test(pdfP.text), pdfP && { pages: pdfP.pages, text: pdfP.text.slice(0, 300) });
ok('D3 …white-out is real: the covered words are gone from the file (the page was made flat), page 2 is gone', pdfP && !/SECRETWORD/.test(pdfP.text) && !/Page two/.test(pdfP.text), pdfP && pdfP.text.slice(0, 300));
ok('D4 the original PDF is kept (archived, file untouched, editedTo the new one)', recP && orgP && orgP.deleted !== true && orgP.data === PDF2 && orgP.editedTo === (recP && recP.id));
ok('D5 portal: the edited version is in the customer\'s portal, the old one came off (replacedBy)', recP && recP.portalShare === true && recP.portalLive === true && orgP.portalShare === false && orgP.replacedBy === recP.id, { rec: recP && { ps: recP.portalShare, pl: recP.portalLive }, org: orgP && { ps: orgP.portalShare, rb: orgP.replacedBy, et: orgP.editedTo }, mem: await A.ev(() => ((window._gcProjectDocs && window._gcProjectDocs.length ? window._gcProjectDocs : window._crm && window._crm.projectDocs) || []).filter(d => d.pid === 'P1').map(d => d.id + ':' + (d.editOf || '') + ':' + (d.editedTo || '') + ':' + d.portalShare)) });
const DV = require(path.join(ROOT, 'docver-core.js')), shared = docs().filter(d => d.pid === 'P1' && d.portalShare === true && d.deleted !== true), dres = DV.resolve(shared), dv = shared.filter(d => !DV.hidden(dres, d.id)).map(d => d.id);   /* what portal.js reads: shared papers, the version rule applied */
ok('D5 …what the portal reads (papers shared with the customer) is the edited one only', dv.length === 1 && dv[0] === (recP && recP.id), dv);

/* ═══ E — the portal sheet, the lists, signed ═══ */
await A.ev(() => window._gcPortal.docs('P1'));
const qs = await waitIn(A, () => { const b = document.querySelector('.gcq-share[data-id]'); if (!b) return null; const ids = [...document.querySelectorAll('.gcq-share')].map(c => c.getAttribute('data-id')); return { ids, edits: document.querySelectorAll('[data-gcde-q]').length, src: document.querySelectorAll('[data-gcde-src]').length }; }, null, 15000);
ok('E1 🏠 What the customer sees: the newest versions only, each with ✏️ Edit (none on the signed contract; the estimate / invoice → their own editor)', qs && !qs.ids.includes('DP') && !qs.ids.includes('DH') && qs.ids.includes(recP && recP.id) && qs.edits === qs.ids.length - 1 - qs.ids.filter(i => /^D(EST|INV)$/.test(i)).length && qs.src >= 2, qs);
const why = await A.ev(() => window._gcDocEdit.why({ k: 'doc', id: 'DSIG', d: ((window._gcProjectDocs && window._gcProjectDocs.length ? window._gcProjectDocs : window._crm && window._crm.projectDocs) || []).find(d => d.id === 'DSIG') }));
ok('E2 a signed paper can\'t be edited (and says why)', /Signed/.test(why), why);
const papers = await A.ev(() => window._gcFP2.papers('P1').then(l => l.filter(x => x.k === 'doc').map(x => x.id + '|' + (x.edited ? 'edited' : ''))));
ok('E3 the job\'s paper list (FIELDPORTAL2, read by 📄 Documents / closeout): the edited versions, marked; the originals not listed', papers.includes((recP && recP.id) + '|edited') && papers.includes((recH && recH.id) + '|edited') && !papers.some(x => /^D[HP]\|/.test(x)), papers);
ok('E4 nothing was e-mailed except the one Send', MAIL.length === mail0 + 1);
ok('E5 no page errors', A.errs.length === 0, A.errs);

/* ═══ G — estimates / invoices / change orders / pay apps (DOCEDIT2) ═══ */
await A.ev(() => { document.querySelectorAll('.gc-fs-sheet').forEach(o => o.remove()); const sh = document.querySelector('[id^="gcq-docs"]'); if (sh) sh.remove();
  window.__gEst = []; window._gcOpenEstimateInBuilder = function(id){ window.__gEst.push(id); }; window.__gView = []; const sv = window._setView; window._setView = function(v){ window.__gView.push(v); }; window.__gSv = sv; });
await A.ev(() => window._gcFieldSimple.docs('P1'));
const gr = await waitIn(A, () => { const r = document.querySelector('.gc-fs-sheet [data-fs-key="doc:DEST"]'), i = document.querySelector('.gc-fs-sheet [data-fs-key="doc:DINV"]'); return r && i && { est: r.innerText, inv: i.innerText, estBtn: !!r.querySelector('[data-gcde-src="est"][data-gcde-sid="E9"]'), invBtn: !!i.querySelector('[data-gcde-src="inv"]'), edit: !!(r.querySelector('[data-gcde-fs]') || i.querySelector('[data-gcde-fs]')) }; }, null, 15000);
ok('G1 📄 Documents: the estimate\'s PDF and the invoice PDF say "Change this in the … itself" with a button to that editor — no ✏️ Edit', gr && gr.estBtn && gr.invBtn && !gr.edit && /Change this in the estimate itself/.test(gr.est) && /Change this in the invoice itself/.test(gr.inv), gr);
await shot(A, 'docedit_moneyblock');
const gref = await A.ev(async () => { const d = ((window._gcProjectDocs && window._gcProjectDocs.length ? window._gcProjectDocs : window._crm && window._crm.projectDocs) || []).find(x => x.id === 'DEST'); const r = await window._gcDocEdit.open({ k: 'doc', id: 'DEST', d }, { pid: 'P1' }); return { r, open: !!document.getElementById('gc-de'), why: window._gcDocEdit.state().refused.slice(-1)[0] }; });
ok('G2 the editor refuses the estimate\'s PDF (opened any way) and says where to change it', gref.r === null && !gref.open && /estimate itself/.test(gref.why && gref.why.why), gref);
await A.ev(() => document.querySelector('.gc-fs-sheet [data-fs-key="doc:DEST"] [data-gcde-src]').click());
const gopen = await waitIn(A, () => window.__gEst.length && { est: window.__gEst.slice(), sheet: !!document.querySelector('.gc-fs-sheet'), src: window._gcDocEdit.state().sources || null }, null, 5000);
ok('G3 the button opens that estimate in the estimate builder (the sheet steps aside)', gopen && gopen.est[0] === 'E9' && !gopen.sheet, gopen);
await A.ev(() => window._gcFieldSimple.docs('P1'));
await waitIn(A, () => document.querySelector('.gc-fs-sheet [data-fs-key="doc:DINV"] [data-gcde-src]'), null, 15000);
await A.ev(() => document.querySelector('.gc-fs-sheet [data-fs-key="doc:DINV"] [data-gcde-src]').click());
const gv = await waitIn(A, () => window.__gView.length && window.__gView.slice(), null, 5000);
ok('G3 …the invoice\'s button opens 🧾 Invoices', gv && gv[0] === 'invoices', gv);
await A.ev(() => window._gcFieldSimple.docs('P1'));
await waitIn(A, () => document.querySelector('.gc-fs-sheet [data-fs-key="doc:DINV"] [data-fs-d="mail"]'), null, 15000);
await A.ev(() => document.querySelector('.gc-fs-sheet [data-fs-key="doc:DINV"] [data-fs-d="mail"]').click());
const gs = await waitIn(A, () => { const o = document.querySelector('[data-fs-share="mail"] [data-gcde-share]'); return o && { t: o.innerText, edit: !!o.querySelector('[data-gcde-i]'), src: !!o.querySelector('[data-gcde-src="inv"]') }; }, null, 8000);
ok('G4 ✉️ E-mail with the invoice PDF: no ✏️ Edit, "Change this in the invoice itself" + its button (it can still be sent as it is)', gs && !gs.edit && gs.src && /invoice itself/.test(gs.t), gs);
await A.ev(() => document.querySelectorAll('.gc-fs-sheet').forEach(o => o.remove()));
/* the save path: an editor already open on a paper that turns out to be an invoice can't save a version */
const n0 = docs().length;
await A.ev(d => { window._gcDocEdit.open({ k: 'doc', id: d.id, d }, { pid: 'P1' }); }, docs().find(x => x.editOf === 'doc:DP'));
await waitIn(A, () => window._gcDocEdit.ctx() && window._gcDocEdit.ctx().save && document.querySelectorAll('#gc-de .gcde-pg canvas').length >= 1, null, 30000);
await A.ev(() => { const c = window._gcDocEdit.ctx(); c.src.name = 'Invoice 77.pdf'; c.src.item = { k: 'doc', id: c.src.id, d: Object.assign({}, c.src.rec, { name: 'Invoice 77.pdf' }) }; c.dirty = true; document.querySelector('#gc-de [data-de="save"]').click(); });
const gsave = await waitIn(A, () => { const t = (document.querySelector('#gc-de .gcde-st') || {}).textContent || ''; return /Not saved/.test(t) && t; }, null, 15000);
await sleep(800);
ok('G5 the save path refuses a version of an invoice ("Not saved — Change this in the invoice itself"); nothing new on the job', /Not saved — Change this in the invoice itself/.test(gsave || '') && docs().length === n0, { gsave, n0, n: docs().length });
await A.ev(() => { const o = document.getElementById('gc-de'); if (o) o.remove(); window._setView = window.__gSv; });
ok('G6 no page errors', A.errs.length === 0, A.errs);
await A.close();

/* ═══ F — role gate ═══ */
const B = await computer('sbiffle@grayco-cs.com', { build: BUILD });
await libs(B);
await signIn(B, 'sbiffle@grayco-cs.com', 20000);
await waitIn(B, () => window._gcDocEdit && window._gcRP && window._gcRP.role(), null, 60000);
const crew = await B.ev(async () => { const d = ((window._gcProjectDocs && window._gcProjectDocs.length ? window._gcProjectDocs : window._crm && window._crm.projectDocs) || []).find(x => x.pid === 'P1' && !x.editedTo && !x.signedAt) || { id: 'DX', pid: 'P1', name: 'Demo.pdf', type: 'application/pdf', data: 'data:application/pdf;base64,JVBERi0=' }; const r = await window._gcDocEdit.open({ k: 'doc', id: d.id, d }, { pid: 'P1' }); return { role: window._gcRP.role(), can: window._gcDocEdit.canEdit(), r, open: !!document.getElementById('gc-de'), why: window._gcDocEdit.why({ k: 'doc', id: d.id, d }) }; });
ok('F1 a crew sign-in (role Crew): no editing — the editor refuses and says it is for the staff who send papers', crew.role === 'Crew' && !crew.can && crew.r === null && !crew.open && /staff who send/.test(crew.why), crew);
await B.close();
const P = await computer('pm@grayco-cs.com', { build: BUILD, mobile: true });
await libs(P);
await signIn(P, 'pm@grayco-cs.com', 20000);
await waitIn(P, () => window._gcDocEdit && window._gcRP && window._gcRP.role() && ((window._gcProjectDocs && window._gcProjectDocs.length ? window._gcProjectDocs : window._crm && window._crm.projectDocs) || []).length >= 3, null, 60000);
const pm = await P.ev(() => ({ role: window._gcRP.role(), can: window._gcDocEdit.canEdit() }));
ok('F2 a PM (role Project Manager) may edit', pm.can === true, pm);
await P.ev(d => { window._gcDocEdit.open({ k: 'doc', id: d.id, d }, { pid: 'P1' }); }, docs().find(x => x.editOf === 'doc:DP'));
const ph = await waitIn(P, () => document.querySelectorAll('#gc-de .gcde-pg canvas').length >= 1 && (() => { const o = document.getElementById('gc-de').getBoundingClientRect(); return { w: o.width, h: o.height, vw: innerWidth, vh: innerHeight, scroll: document.getElementById('gc-de').scrollWidth <= innerWidth + 1 }; })(), null, 30000);
ok('F3 on a phone the editor is the whole screen (no sideways scroll)', ph && ph.w >= ph.vw - 1 && ph.h >= ph.vh - 1 && ph.scroll, ph, { ph, st: await P.ev(() => window._gcDocEdit.state()), body: await P.ev(() => (document.querySelector('#gc-de [data-de-body]') || {}).innerText) });
await P.ev(() => document.querySelector('#gc-de [data-de-tool="note"]').click());
await P.ev(() => window._gcDocEdit.ctx().addItem(0, 'note', 60, 120, { text: 'Please sign page 1' }));
await P.ev(() => { const t = document.querySelector('#gc-de .gcde-it.note .tx'); t.textContent = 'Please sign page 1'; t.dispatchEvent(new Event('input')); });
await shot(P, 'docedit_phone');
ok('F4 no page errors on the phone', P.errs.length === 0, P.errs);
await P.close();

const n = R.filter(Boolean).length; console.log(`\n${n}/${R.length} passed`);
process.exit(n === R.length ? 0 : 1);
