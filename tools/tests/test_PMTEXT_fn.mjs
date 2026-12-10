// test_PMTEXT_fn.mjs [build-dir] — patch PMTEXT (owner 12/10): "make sure pms can text the grayco text with po and a pdf or any info
// estimate contracts everything and it goes into our text and gets put in the correct spot in the crm too".
// netlify/functions/_lib/pmtext.js + _lib/textin.js (patch TEXTIN, extended) with made-up people (555 numbers), made-up jobs and
// fixture media (real little PDFs read by the CRM's own PDF reader; photos as bytes). Every store, the Twilio download and every
// text are swapped in this process (textin _D) — nothing leaves this computer. Phones are never printed.
//   A. PO found ("Z3797 signed contract" + PDF) → Documents → Contracts (signed), Job Messages with the filed links, ONE answer
//   B. each item type: a PDF of each kind read by its words, photos, a receipt, a bill (→ the invoices@ intake, never paid), keywords win,
//      an unclear paper → ❓ Check type + a quiet To-Do for the sender only; words → job notes
//   C. no PO, the sender has exactly one open job (their number only in the 🔔 alerts cell — STAFFPHONE) → still "Which PO?" and
//      📥 Unsorted (PMTEXT4: no "only open job" rule); their "T601" answer files it
//   D. no PO, many jobs → "Which PO?" once, held in 📥 Unsorted (labeled); a 2nd text is not asked again; "PO 3797" files both
//   E. a customer / unknown number / crew → not this path (TEXTIN as before, nothing new texted)
//   F. a staff phone that texted STOP → items filed, no answer
//   G. limits: a file over 5 MB named in the answer; a retried webhook handled once
//   H. the page (tools/patch_PMTEXT.py idempotent)
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), FN = BUILD + '/netlify/functions';
Object.assign(process.env, { CRM_URL: 'https://crm.grayco-cs.com', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550100', TEXTIN_INLINE: '1' });
['ANTHROPIC_API_KEY', 'URL', 'DEPLOY_PRIME_URL', 'SUPABASE_URL'].forEach(k => delete process.env[k]);
globalThis.fetch = async u => { throw new Error('no network in this test: ' + String(u).slice(0, 40)); };

let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).replace(/\d{10}/g, '##########').slice(0, 900) : '')); } };
const section = t => console.log('== ' + t);

/* ── fixture PDFs: real PDF files with words (the CRM's pdftext reads them) ── */
function pdf(lines){
  const e = t => t.replace(/[\\()]/g, m => '\\' + m);
  const content = 'BT /F1 12 Tf 72 720 Td 14 TL ' + lines.map(l => '(' + e(l) + ') Tj T*').join(' ') + ' ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const x = out.length; out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF\n';
  return Buffer.from(out, 'latin1');
}
const JPG = n => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('photo-' + n + '-' + 'x'.repeat(200))]);
const PDFS = {
  contract: pdf(['CONSTRUCTION CONTRACT', 'This agreement is made between the Owner and the Contractor.', 'Scope: replace the roof.']),
  proposal: pdf(['PROPOSAL', 'Roof replacement estimate prepared for the homeowner.', 'Valid for 30 days.']),
  co: pdf(['CHANGE ORDER No. 2', 'Add gutters on the north side.', 'Owner approval required.']),
  bill: pdf(['ABC Supply Co', 'INVOICE # 5521', 'Bill to: GrayCo Construction Services', 'Shingles and underlayment']),
  permit: pdf(['CITY OF BARTLETT', 'BUILDING PERMIT', 'Permit No. 24-1188', 'Re-roof residential']),
  coi: pdf(['ACORD 25', 'CERTIFICATE OF LIABILITY INSURANCE', 'Producer: Sample Agency', 'Insured: Sample Roofing LLC']),
  w9: pdf(['Form W-9', 'Request for Taxpayer Identification Number and Certification', 'Name: Sample Roofing LLC']),
  po: pdf(['PURCHASE ORDER', 'Issued by the general contractor', 'Ship to: job site']),
  odd: pdf(['Meeting minutes', 'We met on site and talked about the weather.'])
};

/* ── the stores (in memory) ── */
const LISTS = new Map(), KVS = new Map(), DOCS = new Map(), PHOTOS = [], MONEY = [], NOTES = [], SMS = [], COMMS = [], STORE = new Map(), MEDIA = new Map(), MEDIA_AUTH = [];
const list = k => LISTS.get(k) || [];
const TI = require(FN + '/_lib/textin.js');
const PT = require(FN + '/_lib/pmtext.js');
let NOW = Date.parse('2026-12-10T10:00:00-06:00');
const USERS = [
  { id: 'u1', name: 'Pat Manager', email: 'pat@grayco-cs.com', notifyPhone: '(901) 555-0131', role: 'Project Manager', active: true },   /* STAFFPHONE: a number in a later field */
  { id: 'u2', name: 'Erin Estimator', email: 'erin@grayco-cs.com', role: 'Estimator', active: true },                                    /* only the 🔔 alerts cell */
  { id: 'u3', name: 'Cal Crew', email: 'cal@grayco-cs.com', phone: '9015550133', role: 'Crew', active: true },
  { id: 'u4', name: 'Ann Admin', email: 'ann@grayco-cs.com', phone: '9015550134', role: 'Admin', active: true }
];
const PAT = '9015550131', ERIN = '9015550132', CAL = '9015550133', ANN = '9015550134', CUST = '9015550140', STRANGER = '9015550199';
const JOBS = [
  { id: 'p1', autoPO: 'Z3797', name: 'Maple Roof', client: 'Sample Owner', address: '41 Maple Dr, Bartlett, TN', pm: 'Pat Manager', status: 'Active', phone: CUST },
  { id: 'p2', autoPO: 'S251', name: 'Oak Street Roof', client: 'Demo Client', address: '99 Oak St, Bartlett, TN', pm: 'Pat Manager', status: 'Active' },
  { id: 'p3', autoPO: 'T601', name: 'Lakeview Barn', client: 'Test Farm', address: '214 Lakeview Rd, Somerville, TN', pm: 'Pat Manager', estimator: 'Erin Estimator', status: 'Estimating' },
  { id: 'p4', autoPO: 'K100', name: 'Old Job', client: 'Done Customer', address: '1 Done Ln', estimator: 'Erin Estimator', status: 'Completed' }
];
let OPTOUT = {};
Object.assign(TI._D, {
  now: () => NOW,
  people: async () => ({ users: USERS }),
  alertCells: async () => ({ 'erin@grayco-cs.com': ERIN }),
  data: async () => ({ projects: JOBS, leads: [], gc_deleted_projects: [], users: USERS }),
  bidJobs: async () => [],
  media: async url => { MEDIA_AUTH.push(url); const f = MEDIA.get(url); return f ? { ok: true, buf: f.buf, type: f.type } : { ok: false, why: 'Twilio 404' }; },
  store: async (buf, type, name) => { const h = require('crypto').createHash('sha256').update(buf).digest('hex'); const ref = 'sb:crm-files/' + h + '.' + (type === 'application/pdf' ? 'pdf' : 'jpg'); STORE.set(ref, buf); return { stored: true, ref, hash: h }; },
  listRead: async k => JSON.parse(JSON.stringify(list(k))),
  listUpdate: async (k, f) => { const cur = JSON.parse(JSON.stringify(list(k))); const m = f(cur); if (!m || !m.list) return { ok: true, unchanged: true }; LISTS.set(k, m.list); return { ok: true }; },
  kvGet: async k => KVS.get(k),
  kvCas: async (k, f) => { const v = f(KVS.has(k) ? JSON.parse(JSON.stringify(KVS.get(k))) : null); if (v !== undefined) KVS.set(k, v); return { ok: true }; },
  optedOut: async ph => !!OPTOUT[ph],
  sms: async (ph, body) => { SMS.push({ to: ph, body }); return { ok: true }; },
  quiet: async () => false,
  comms: async (pid, o) => { COMMS.push({ pid, o }); return true; },
  officeTodo: async (id, label, note, extra) => { LISTS.set('gc_office_tasks', list('gc_office_tasks').concat([Object.assign({ id, label, note, office: true }, extra || {})])); return true; },
  notifyTo: async emails => emails,
  loadRef: async ref => STORE.get(ref) || null,
  docRow: async rec => { if (DOCS.has(rec.id)) return true; DOCS.set(rec.id, JSON.parse(JSON.stringify(rec))); return true; },
  photoAdd: async rec => { if (!PHOTOS.some(x => x.id === rec.id)) PHOTOS.push(rec); return true; },
  money: async (mail, kind) => { MONEY.push({ kind, subject: mail.subject, text: mail.text, files: mail.files.map(f => ({ name: f.name, type: f.type, size: f.buf.length })) }); return { ok: true, kind, id: 'MM-' + MONEY.length }; },
  textNote: async row => { NOTES.push(row); return true; },
  receipt: async () => ({ ok: true, id: 'MM-r' }),
  handOff: async () => false
});
let sidN = 0;
function mms(from, body, media){
  const p = { From: '+1' + from, To: '+19015550100', Body: body || '', MessageSid: 'MM' + (++sidN), NumMedia: String((media || []).length) };
  (media || []).forEach((m, i) => { const url = 'https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages/MM' + sidN + '/Media/ME' + i; MEDIA.set(url, m); p['MediaUrl' + i] = url; p['MediaContentType' + i] = m.type; });
  return p;
}
const P = k => ({ buf: PDFS[k], type: 'application/pdf' });
const I = n => ({ buf: JPG(n), type: 'image/jpeg' });
const lastSms = () => SMS[SMS.length - 1] || {};
const msgOf = id => list('gc_job_messages').find(m => m.id === 'PT_' + id);
const docsFor = id => [...DOCS.values()].filter(d => d.textinId === id);
const REPLIES = [];
const keep = (label, r) => { if (r && r.reply) REPLIES.push(label + '\n  ' + r.reply); };

/* ── A. PO found ── */
section('A. PO found → the contract slot, Job Messages, one answer');
let n0 = SMS.length;
let r = await TI.inbound(mms(PAT, 'Z3797 signed contract', [P('contract')]), { inline: true });
keep('PO + signed contract PDF', r);
ok(r && r.handled && r.target && r.target.id === 'p1', 'the PO in the words → job Z3797', r && r.target);
let d = docsFor(r.id);
ok(d.length === 1 && d[0].cat === 'Contracts' && d[0].pid === 'p1' && d[0].signed === true && d[0].portalShare === false, 'the PDF is in the job\'s Documents → Contracts, signed, not shared', d);
ok(/^Z3797 contract \(signed\) /.test(d[0] && d[0].name), 'named for the job and the paper', d[0] && d[0].name);
ok(!('contract' in (d[0] || {})) && !('amount' in (d[0] || {})), 'no amount is written (the 💲 contract reader decides; a typed contract wins)');
let m = msgOf(r.id);
ok(m && m.pid === 'p1' && /📱 Texted in .* by Pat Manager: "Z3797 signed contract"/.test(m.text) && /PDF → Documents → Contracts/.test(m.text), 'Job Messages keeps the text with where it went', m && m.text);
ok(m && m.filed.length === 1 && m.filed[0].ref === d[0].ref && m.filed[0].docId === d[0].id && m.filed[0].ok, 'the message carries the link to the filed item', m && m.filed);
ok(SMS.length === n0 + 1 && lastSms().to === PAT && lastSms().body === 'GrayCo: Got it — Z3797: PDF → Contract.', 'ONE answer to the sender: "Got it — Z3797: PDF → Contract."', lastSms());
ok(MEDIA_AUTH.length === 1, 'the file was downloaded once (server side)');
ok(COMMS.some(c => c.pid === 'p1' && /Texted in/.test(c.o.text)), 'the job\'s 💬 timeline has it too');
const rec0 = list('gc_textin').find(x => x.id === r.id);
ok(rec0 && rec0.status === 'filed' && rec0.files[0].cls.kind === 'contract' && rec0.items.length === 1, 'the texted-in record is kept (archived, filed)', rec0 && { status: rec0.status, items: rec0.items });

/* ── B. each item type ── */
section('B. each item type: read by its words; photos; bills and receipts to their intake; ❓ Check type; notes');
n0 = SMS.length;
r = await TI.inbound(mms(PAT, 'PO 3797', [P('proposal'), P('co'), P('bill'), P('permit'), P('coi'), P('w9'), P('po'), P('odd'), I(1), I(2)]), { inline: true });
keep('PO 3797 + 8 PDFs + 2 photos (no paper words)', r);
ok(r && r.target && r.target.id === 'p1', '"PO 3797" (digits) → job Z3797', r && r.target);
const kinds = (r.items || []).map(x => x.kind);
ok(JSON.stringify(kinds) === JSON.stringify(['estimate', 'co', 'bill', 'permit', 'coi', 'w9', 'po_doc', 'check', 'photo', 'photo']), 'each PDF read as its kind; pictures are photos', kinds);
d = docsFor(r.id); const cat = k => (d.find(x => x.textKind === k) || {}).cat;
ok(cat('estimate') === 'Estimates' && cat('co') === 'Change Orders' && cat('permit') === 'Permits' && cat('coi') === 'Insurance Certs' && cat('w9') === 'Sub Docs' && cat('po_doc') === 'Contracts', 'estimate / CO / permit / COI / W-9 / customer PO → their Documents categories', d.map(x => x.textKind + ':' + x.cat));
const chk = d.find(x => x.textKind === 'check');
ok(chk && chk.cat === 'Other' && chk.checkType === true && chk.tags[0] === 'Check type' && /^❓ Check type — /.test(chk.name), 'an unclear paper → Documents with "❓ Check type"', chk);
const todo = list('gc_office_tasks').find(t => t.id === 'pmtext_check_' + r.id);
ok(todo && todo.personal === true && todo.office === false && todo.quiet === true && todo.assignees.join() === 'pat@grayco-cs.com' && todo.pid === 'p1', 'ONE quiet To-Do for the sender only (not the office)', todo);
ok(MONEY.length === 1 && MONEY[0].kind === 'sub_invoice' && /PO Z3797/.test(MONEY[0].text) && MONEY[0].files.length === 1, 'the sub / supplier invoice → the invoices@ intake (to approve — never paid here), with the PO', MONEY);
ok(PHOTOS.length === 2 && PHOTOS.every(p => p.jobId === 'p1' && p.source === 'text' && p.shared === false && p.hideSubs === true), 'the photos → GrayCo Photos on the job (staff only)', PHOTOS.map(p => ({ jobId: p.jobId, shared: p.shared })));
ok(!d.some(x => /amount|contract|total/i.test(Object.keys(x).join(' ')) && x.amount != null), 'no money value is put on any paper');
ok(SMS.length === n0 + 1 && /^GrayCo: Got it — Z3797: PDF → Estimate; PDF → Change order; PDF → Bill; PDF → Permit; PDF → COI; PDF → W-9; PDF → Customer PO; PDF → Check type; 2 photos → Photos\. ❓ Check type/.test(lastSms().body), 'one answer lists where each went', lastSms().body);
m = msgOf(r.id);
ok(m && m.filed.length === 10 && m.filed.filter(x => x.photoId).length === 2 && m.filed.find(x => x.moneyId), 'Job Messages: 10 links (docs, photos, the bill)', m && m.filed.map(x => x.kind));
/* a receipt (a photo of it) + keywords win over the reader */
r = await TI.inbound(mms(PAT, 'Z3797 receipt', [I(3)]), { inline: true });
keep('Z3797 receipt + photo of the receipt', r);
ok(r.items && r.items[0].kind === 'receipt' && MONEY[1] && MONEY[1].kind === 'receipt', '"receipt" + a picture → the receipts intake (not a job photo)', MONEY[1]);
ok(lastSms().body === 'GrayCo: Got it — Z3797: photo → Receipt.', 'answer: photo → Receipt', lastSms().body);
r = await TI.inbound(mms(PAT, 'S251 estimate', [P('contract')]), { inline: true });
keep('S251 estimate (the PDF reads as a contract)', r);
ok(r.target.id === 'p2' && r.items[0].kind === 'estimate' && docsFor(r.id)[0].cat === 'Estimates', 'the word "estimate" wins over what the paper reads as', r.items);
r = await TI.inbound(mms(PAT, 'Z3797 CO #3 and photos', [P('odd'), I(4)]), { inline: true });
keep('Z3797 CO #3 and photos', r);
ok(JSON.stringify(r.items.map(x => x.kind)) === '["co","photo"]', '"CO" names the PDF; "photos" keeps the picture a photo', r.items.map(x => x.kind));
r = await TI.inbound(mms(PAT, 'Z3797 customer wants gutters added on the north side next week', [I(5)]), { inline: true });
keep('Z3797 + words + photo', r);
ok(NOTES.length === 1 && NOTES[0].pid === 'p1' && NOTES[0].po === 'Z3797' && NOTES[0].text === 'customer wants gutters added on the north side next week', 'the words → the job\'s notes (gc_text_notes, as a "PO note" text)', NOTES);
ok(/; note → Notes\.$/.test(lastSms().body), 'the answer says the note went to Notes', lastSms().body);

/* ── C. no PO, exactly one open job → still asked (PMTEXT4) ── */
section('C. no PO, the sender has only one open job → still "Which PO?" (their number only in the 🔔 alerts cell)');
n0 = SMS.length;
r = await TI.inbound(mms(ERIN, '', [P('proposal')]), { inline: true });
keep('no PO, estimator with one open job', r);
ok(r && r.held && !r.target, 'held — never filed to their only open job (PMTEXT4)', r && { held: r.held, target: r.target });
ok(SMS.length === n0 + 1 && lastSms().to === ERIN && /^GrayCo: Which PO\? /.test(lastSms().body), 'asks "Which PO?" once, to the 🔔 cell', lastSms().body);
m = msgOf(r.id);
ok(m && m.pid === '' && m.held === true, 'waits in 📥 Unsorted', m && { pid: m.pid, held: m.held });
ok(docsFor(r.id).length === 0, 'nothing filed yet');
NOW += 2 * 60e3;
const cA = await TI.inbound(mms(ERIN, 'T601'), { inline: true });
ok(cA && cA.kind === 'po answer' && cA.target.id === 'p3' && docsFor(r.id).length === 1 && docsFor(r.id)[0].cat === 'Estimates', 'their "T601" answer files the estimate on T601', cA && { kind: cA.kind, target: cA.target && cA.target.id });
ok(SMS.length === n0 + 2 && lastSms().body === 'GrayCo: Got it — T601: PDF → Estimate.', 'ONE confirmation', lastSms().body);

/* ── D. no PO, many jobs → Which PO? ── */
section('D. no PO, many jobs → "Which PO?" once, 📥 Unsorted, then the PO files them');
NOW += 15 * 60e3;   /* past TEXTIN's 10-minute context (their earlier "Z3797 …" text no longer names the job) */
n0 = SMS.length;
const h1 = await TI.inbound(mms(PAT, 'here you go', [P('contract'), I(6)]), { inline: true });
keep('no PO, PM with 3 open jobs', h1);
ok(h1 && h1.held && !h1.target, 'held (no job guessed)', h1);
ok(SMS.length === n0 + 1 && /^GrayCo: Which PO\? Text just the job's PO .* \(held in 📥 Unsorted\)\.$/.test(lastSms().body), 'asks "Which PO?" once', lastSms().body);
m = msgOf(h1.id);
ok(m && m.pid === '' && m.held === true && /^📥 Waiting for the PO — Pat Manager texted 2 files: "here you go"/.test(m.text), 'kept in Job Messages → 📥 Unsorted, labeled', m && m.text);
ok(docsFor(h1.id).length === 0 && !PHOTOS.some(p => p.textin === h1.id), 'nothing filed anywhere yet');
NOW += 5 * 60e3;
const h2 = await TI.inbound(mms(PAT, '', [I(7)]), { inline: true });
ok(h2 && h2.held && SMS.length === n0 + 1, 'a second text minutes later is held too — not asked again', { held: h2 && h2.held, sms: SMS.length - n0 });
NOW += 60 * 60e3;   /* an hour later: past TEXTIN's 10 minutes, inside the 48-hour hold */
const a = await TI.inbound(mms(PAT, 'PO 3797'), { inline: true });
keep('their answer: PO 3797', a);
ok(a && a.handled && a.kind === 'po answer' && a.target.id === 'p1' && a.filed === 2, 'their next text with just the PO files both held texts', a && { kind: a.kind, filed: a.filed });
ok(docsFor(h1.id).length === 1 && docsFor(h1.id)[0].cat === 'Contracts' && PHOTOS.filter(p => p.textin === h1.id || p.textin === h2.id).length === 2, 'the contract → Contracts, the photos → Photos', docsFor(h1.id));
m = msgOf(h1.id);
ok(m && m.pid === 'p1' && m.held === false && m.movedFrom === '📥 Unsorted' && m.filed.length === 2, 'the Unsorted message moved to the job with its links', m && { pid: m.pid, movedFrom: m.movedFrom });
ok(SMS.length === n0 + 2 && lastSms().body === 'GrayCo: Got it — Z3797: PDF → Contract; 2 photos → Photos.', 'ONE answer for both', lastSms().body);
ok(list('gc_office_tasks').filter(t => /^pmtext_hold_/.test(t.id)).every(t => t.done), 'the "waiting for a PO" To-Dos closed', list('gc_office_tasks').filter(t => /^pmtext_hold_/.test(t.id)).map(t => t.done));
ok(await TI.inbound(mms(PAT, 'Z3797 thanks'), { inline: true }) === null, 'with nothing waiting, a PO text goes on as before (the "PO note" path)');

/* ── E. not staff / not a filing role ── */
section('E. customers, unknown numbers and crew are not this path');
n0 = SMS.length; const d0 = DOCS.size, l0 = list('gc_textin').length;
ok(await TI.inbound(mms(CUST, 'Z3797 contract', [P('contract')]), { inline: true }) === null, 'a customer on job Z3797 texting a PDF → null (the normal customer flow)');
ok(await TI.inbound(mms(STRANGER, 'PO 3797', [I(8)]), { inline: true }) === null, 'an unknown number → null');
ok(SMS.length === n0 && DOCS.size === d0 && list('gc_textin').length === l0, 'nothing filed, nothing texted');
r = await TI.inbound(mms(CAL, 'Z3797', [I(9)]), { inline: true });
ok(r && r.handled && !r.items && DOCS.size === d0, 'crew (not a PM / APM / super / estimator / office / admin role) keeps TEXTIN as it was', r && { items: r.items, target: r.target && r.target.kind });
ok(PT.canFile({ role: 'Marketing Manager' }) === false && PT.canFile({ role: 'Assistant Project Manager' }) && PT.canFile({ role: 'Superintendent' }) && PT.canFile({ role: 'Office Admin' }), 'the role gate (never a name)');

/* ── F. STOP ── */
section('F. a staff phone that texted STOP: filed, never texted');
OPTOUT[ANN] = true; n0 = SMS.length;
r = await TI.inbound(mms(ANN, 'S251 permit', [P('permit')]), { inline: true });
keep('admin who texted STOP', r);
ok(r && r.target && r.target.id === 'p2' && docsFor(r.id)[0].cat === 'Permits', 'the permit is filed on S251');
ok(SMS.length === n0 && r.sent && r.sent.skipped === 'texted STOP', 'no answer (STOP respected)', r && r.sent);

/* ── G. limits, retries ── */
section('G. limits and retries');
const big = { buf: Buffer.concat([PDFS.co, Buffer.alloc(5.5 * 1024 * 1024)]), type: 'application/pdf' };
r = await TI.inbound(mms(PAT, 'S251', [big, I(10)]), { inline: true });
keep('one file over 5 MB', r);
ok(r && r.items.length === 1 && /1 file did not come through\. Texts carry at most 10 files and 5 MB/.test(lastSms().body), 'a file over 5 MB is named in the answer (the rest filed)', lastSms().body);
const again = mms(PAT, 'S251 photos', [I(11)]); n0 = SMS.length;
await TI.inbound(again, { inline: true }); const r2 = await TI.inbound(again, { inline: true });
ok(r2 && r2.skipped === 'already handled' && SMS.length === n0 + 1, 'a retried webhook is handled once', r2);

/* ── I. words only (PMTEXT3: never filed by itself — held, "Which PO?" once, the PO text files it) ── */
section('I. words only, no PO, no file → held in 📥 Unsorted, "Which PO?" once; the PO files it to the job\'s notes');
NOW += 60 * 60e3; delete OPTOUT[ANN];
const W = (from, body, sid) => ({ From: '+1' + from, To: '+19015550100', Body: body, MessageSid: sid, NumMedia: '0' });
let nn = NOTES.length; n0 = SMS.length;
r = await TI.wordsOnly(W(ERIN, 'Walked the roof today, decking soft near the chimney', 'SMw1'));
keep('words only (estimator with ONE open job — still not filed by itself)', r);
ok(r && r.handled && r.held && !r.pid && NOTES.length === nn, 'one open job — still held, not filed (no "only open job" rule)', r);
ok(SMS.length === n0 + 1 && lastSms().to === ERIN && /^GrayCo: Which PO\? /.test(lastSms().body), 'asks "Which PO?" once', lastSms().body);
m = list('gc_job_messages').find(x => x.id === 'PT_TW_SMw1');
ok(m && m.pid === '' && m.held === true && /^📥 Waiting for the PO — Erin Estimator texted a note/.test(m.text) && m.text.indexOf('decking soft') > 0, 'kept in Job Messages → 📥 Unsorted, labeled', m && m.text);
ok(list('gc_office_tasks').some(x => x.id === 'pmtext_hold_TW_SMw1' && x.personal && x.assignees.join() === 'erin@grayco-cs.com'), 'a quiet To-Do for the sender only');
NOW += 3 * 3600e3;   /* hours later, the hold is still open */
r = await TI.wordsOnly(W(ERIN, 'Also the flashing needs replaced', 'SMw2'));
ok(r && r.handled && r.added && SMS.length === n0 + 1, 'more words while the hold is open → added to it, not asked again', r);
ok(/flashing needs replaced/.test((list('gc_job_messages').find(x => x.id === 'PT_TW_SMw1') || {}).text), 'the Unsorted message shows the added words');
const rt = await TI.wordsOnly(W(ERIN, 'Also the flashing needs replaced', 'SMw2'));
ok(rt && rt.skipped === 'already handled' && SMS.length === n0 + 1, 'a retried webhook is handled once', rt);
ok(await TI.wordsOnly(W(ERIN, 'ok thanks', 'SMw3')) === null && await TI.wordsOnly(W(ERIN, '👍', 'SMw4')) === null && await TI.wordsOnly(W(ERIN, 'Ok', 'SMw5')) === null, 'acknowledgements ("ok thanks", 👍, "Ok") → no ask, no hold');
ok(await TI.wordsOnly(W(ERIN, 'T601 dumpster pulled', 'SMw6')) === null, 'a PO in the words → null here (the PO paths, as today)');
/* the PO answer files the held words */
const pa = await TI.inbound(W(ERIN, 'T601', 'SMw7'), { inline: true });
keep('their answer: T601', pa);
ok(pa && pa.kind === 'po answer' && pa.target.id === 'p3', 'their PO text files the hold on T601', pa && { kind: pa.kind, target: pa.target });
const nNote = NOTES[NOTES.length - 1];
ok(NOTES.length === nn + 1 && nNote.pid === 'p3' && nNote.text === 'Walked the roof today, decking soft near the chimney\nAlso the flashing needs replaced', 'the held words → the job\'s notes (as texted)', nNote);
m = list('gc_job_messages').find(x => x.id === 'PT_TW_SMw1');
ok(m && m.pid === 'p3' && m.held === false && m.movedFrom === '📥 Unsorted' && /note → Job notes/.test(m.text), 'the Unsorted message moved to the job', m && { pid: m.pid, text: m.text });
ok(SMS.length === n0 + 2 && lastSms().body === 'GrayCo: Got it — T601: note → Notes.', 'ONE confirmation', lastSms().body);
ok(list('gc_office_tasks').find(x => x.id === 'pmtext_hold_TW_SMw1').done === true, 'the hold To-Do closed');
/* PO with words */
NOW += 60e3; nn = NOTES.length;
await TI.wordsOnly(W(PAT, 'Customer asked about adding a skylight', 'SMw8'));
const pb = await TI.inbound(W(PAT, 'Z3797 and they want a quote', 'SMw9'), { inline: true });
ok(pb && pb.target.id === 'p1' && NOTES[nn] && NOTES[nn].text === 'Customer asked about adding a skylight\nand they want a quote', 'a PO with words → held words + the new words in the notes', NOTES[nn]);
/* crew / customer untouched; STOP */
n0 = SMS.length;
ok(await TI.wordsOnly(W(CAL, 'Crew is running late this morning', 'SMw10')) === null, 'crew → untouched');
ok(await TI.wordsOnly(W(CUST, 'When are you coming back out', 'SMw11')) === null && await TI.wordsOnly(W(STRANGER, 'Who is this please', 'SMw12')) === null, 'a customer / unknown number → untouched');
ok(SMS.length === n0, 'nothing texted for those');
OPTOUT[ERIN] = true;
r = await TI.wordsOnly(W(ERIN, 'Ordered the ridge vent for Thursday', 'SMw13'));
ok(r && r.held && SMS.length === n0 && r.sent && r.sent.skipped === 'texted STOP' && list('gc_textin').some(x => x.id === 'TW_SMw13'), 'STOP: held, no reply', r && r.sent);
delete OPTOUT[ERIN];
const mcSrc = fs.readFileSync(FN + '/missed-call.js', 'utf8');
const iW = mcSrc.indexOf('.wordsOnly(p)'), iSA = mcSrc.indexOf('SA().staffInbound(ph, body'), iTO = mcSrc.indexOf("textclockout.js').live(");
ok(iW > iSA && iW > iTO && iSA > 0 && iTO > 0, 'missed-call asks it after the PO note / estimate / appointment / alert-answer / clock-out paths');

/* ── H. the page ── */
section('H. the page patch');
const tmp = path.join(os.tmpdir(), 'pmtext_idx_' + process.pid + '.html');
const src = fs.readFileSync(BUILD + '/index.html', 'utf8');
ok(src.indexOf('__GC_PATCH_PMTEXT__') >= 0 && src.indexOf('<script id="gc-patch-pmtext">') > src.indexOf('<script id="gc-patch-textin">'), 'index.html has the PMTEXT block after TEXTIN');
fs.writeFileSync(tmp, src);
const out = execFileSync('python3', [BUILD + '/tools/patch_PMTEXT.py', tmp]).toString();
ok(/already applied/.test(out) && fs.readFileSync(tmp, 'utf8') === src, 'patch_PMTEXT.py is idempotent');
fs.unlinkSync(tmp);
const blk = src.slice(src.indexOf('<script id="gc-patch-pmtext">'), src.indexOf('</script>', src.indexOf('<script id="gc-patch-pmtext">')));
ok(!/setInterval|setTimeout|alert\(|confirm\(|#0f1d2f|navy/i.test(blk), 'no timers, no alert / confirm, no navy');

if (process.env.PMTEXT_REPLIES) fs.writeFileSync(process.env.PMTEXT_REPLIES, REPLIES.join('\n\n') + '\n');
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
