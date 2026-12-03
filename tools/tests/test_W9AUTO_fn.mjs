/* patch W9AUTO — server tests: node tools/tests/test_W9AUTO_fn.mjs [build-dir]
   Owner 12/3: "we should have automatic w9s created with current date for requests from companies".
   Made-up companies and people; a mocked cloud (Supabase tables + file storage, Resend counted, never reached).
   GrayCo's W-9 file is used only as a PDF to stamp: this test asserts ONLY the date it adds and never prints any other text.
   · w9pdf: today's date lands in the "Sign Here → Date" spot of page 1; the original bytes stay byte-for-byte at the start;
     page 1 looks the same outside the date box (pdftoppm, when installed); the other pages are untouched; a PDF 1.5 file
     (object stream + cross-reference stream with a PNG predictor) works too; an encrypted one is refused
   · w9-dated.js: signed-in staff only; open / download only for admins + the office (or everyone when the owner opened
     the document to the staff); the file is GrayCo-W-9-<YYYY-MM-DD>.pdf, made once a day, kept in the private storage
   · a company's e-mail asking for GrayCo's W-9 (bid-inbox processEvent) → ONE ✅ Approvals item (kind w9_reply) with the
     dated W-9 as its attachment, nothing sent; the same e-mail again → still one; a sub sending THEIR W-9, a reply to
     GrayCo's own W-9 request, GrayCo's own mail → nothing
   · approved → the e-mail goes with GrayCo-W-9-<today>.pdf attached (dated); no signed W-9 on file → not sent, says why
   · the GC portal's W-9 download and a portal request asking for the W-9 */
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import os from 'os';
import zlib from 'zlib';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-key-test', RESEND_API_KEY: 're_test_only', CUST_QUIET_OFF: '1', CRM_URL: 'https://crm.test' });
delete process.env.PORTAL_MAIL_OFF; delete process.env.OWNER_EMAILS; delete process.env.ANTHROPIC_API_KEY;

const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 400) : '')); };
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'w9auto-'));
const has = b => { try { execFileSync('which', [b], { stdio: 'ignore' }); return true; } catch (e) { return false; } };
const POPPLER = has('pdftotext') && has('pdftoppm');
/* only the date words of page 1 and where they sit — nothing else of the page is ever returned */
function dateWords(buf){
  const f = path.join(TMP, 'p' + crypto.randomBytes(4).toString('hex') + '.pdf'); fs.writeFileSync(f, buf);
  const h = execFileSync('pdftotext', ['-f', '1', '-l', '1', '-bbox', f, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); fs.unlinkSync(f);
  const out = []; const re = /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(\d{2}\/\d{2}\/\d{4})<\/word>/g; let m;
  while ((m = re.exec(h))) out.push({ x: +m[1], y: +m[2], x2: +m[3], y2: +m[4], t: m[5] });
  return out;
}
function textHash(buf, first, last){
  const f = path.join(TMP, 'h' + crypto.randomBytes(4).toString('hex') + '.pdf'); fs.writeFileSync(f, buf);
  const t = execFileSync('pdftotext', ['-f', String(first), '-l', String(last), f, '-'], { encoding: 'latin1' }); fs.unlinkSync(f);
  return crypto.createHash('sha256').update(t).digest('hex');
}
function pixels(buf){   /* page 1 at 72 dpi, gray PGM → { w, h, px } */
  const f = path.join(TMP, 'r' + crypto.randomBytes(4).toString('hex')); fs.writeFileSync(f + '.pdf', buf);
  execFileSync('pdftoppm', ['-f', '1', '-l', '1', '-r', '72', '-gray', f + '.pdf', f]);
  const pg = fs.readdirSync(TMP).find(x => x.startsWith(path.basename(f)) && x.endsWith('.pgm')); const b = fs.readFileSync(path.join(TMP, pg));
  fs.unlinkSync(f + '.pdf'); fs.unlinkSync(path.join(TMP, pg));
  const hd = /^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/.exec(b.slice(0, 40).toString('latin1'));
  return { w: +hd[1], h: +hd[2], px: b.slice(hd[0].length) };
}

/* ── the mocked cloud ── */
const KV = {}, LKV = {}, STORE = {}, SENT = [], STORED = [];
let tick = 0;
const res = (status, body, buf) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => buf ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) : new ArrayBuffer(0) });
const stamp = () => new Date(Date.UTC(2030, 0, 1) + (++tick)).toISOString();
const INBOUND = {};
globalThis.fetch = async (url, o) => {
  o = o || {}; url = String(url); const m = (o.method || 'GET').toUpperCase();
  await new Promise(r => setImmediate(r));
  if (/api\.resend\.com\/emails\/receiving\/([^/]+)\/attachments/.test(url)) { const id = /receiving\/([^/]+)\//.exec(url)[1]; return res(200, { data: (INBOUND[id] || {}).attachments || [] }); }
  if (/api\.resend\.com\/emails\/receiving\/([^/?]+)$/.test(url)) { const id = /receiving\/([^/?]+)$/.exec(url)[1]; return INBOUND[id] ? res(200, INBOUND[id]) : res(404, {}); }
  if (/api\.resend\.com/.test(url)) { SENT.push(JSON.parse(o.body)); return res(200, { id: 'em_' + SENT.length }); }
  if (/twilio|anthropic/.test(url)) { SENT.push({ other: url }); return res(500, {}); }
  const u = new URL(url);
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname.startsWith('/storage/v1/object/sign/crm-files')) { const b = JSON.parse(o.body); return res(200, b.paths.map(p => ({ path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t-' + p.slice(0, 6) }))); }
  if (u.pathname.startsWith('/storage/v1/object/crm-files/')) {
    const k = u.pathname.split('/').pop();
    if (m === 'GET') return STORE[k] ? res(200, {}, STORE[k]) : res(404, {});
    STORE[k] = Buffer.from(o.body); STORED.push(k); return res(200, { Key: k });
  }
  const tbl = u.pathname.replace('/rest/v1/', '');
  const T = tbl === 'gc_lead_inbox_kv' ? LKV : tbl === 'gc_kv' ? KV : null;
  if (!T) return res(m === 'POST' ? 201 : 200, []);
  if (m === 'GET') {
    const k = decodeURIComponent(u.searchParams.get('key') || '');
    if (!k) return res(200, Object.values(T).slice(0, 1));
    const keys = k.startsWith('in.') ? k.slice(3).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [k.replace(/^eq\./, '')];
    return res(200, keys.filter(x => T[x]).map(x => T[x]));
  }
  if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => { T[x.key] = { key: x.key, value: x.value, updated_at: stamp() }; }); return res(201, []); }
  if (m === 'PATCH') {
    const k = decodeURIComponent(u.searchParams.get('key') || '').replace(/^eq\./, ''), at = decodeURIComponent(u.searchParams.get('updated_at') || '').replace(/^eq\./, '');
    if (!T[k] || (at && T[k].updated_at !== at)) return res(200, []);
    const b = JSON.parse(o.body); T[k] = { key: k, value: b.value, updated_at: stamp() }; return res(200, [T[k]]);
  }
  return res(200, []);
};
const set = (k, v) => { KV[k] = { key: k, value: v, updated_at: stamp() }; };
const lset = (k, v) => { LKV[k] = { key: k, value: v, updated_at: stamp() }; };
const get = k => { const v = KV[k] && KV[k].value; return typeof v === 'string' ? JSON.parse(v) : v; };
const lget = k => { const v = LKV[k] && LKV[k].value; return typeof v === 'string' ? JSON.parse(v) : v; };

const P = require(FN + '/_lib/w9pdf.js');
const W9F = require(FN + '/w9-dated.js');
const W9 = require(FN + '/_lib/w9auto.js');
const BI = require(FN + '/bid-inbox.js');
const portal = require(FN + '/portal.js'), C = portal._core;
const KINDS = require(FN + '/_lib/office-kinds.js');

/* ── 1. the PDF ── */
const BASE = fs.readFileSync(path.join(ROOT, 'w9/GrayCo-W-9-4ad8a7807c2d45df.pdf'));
const DAY = W9.today(), MDY = W9.mdy(DAY);
const out = P.stamp(BASE, { text: MDY });
ok('1a. the dated copy starts with the signed W-9 byte-for-byte (an incremental update: only the date is added)', out.length > BASE.length && out.slice(0, BASE.length).equals(BASE) && out.length - BASE.length < 4000, { grew: out.length - BASE.length });
ok('1b. the same file and day give the same bytes (cacheable)', P.stamp(BASE, { text: MDY }).equals(out));
if (POPPLER) {
  const dw = dateWords(out), dw0 = dateWords(BASE);
  ok('1c. page 1 now carries today’s date (' + MDY + ') once, in the Sign Here row right of "Date" (x 404–578, y 577–600 from the top)', dw0.length === 0 && dw.length === 1 && dw[0].t === MDY && dw[0].x >= 404 && dw[0].x2 <= 578 && dw[0].y >= 577 && dw[0].y2 <= 600, dw.map(w => ({ x: w.x, y: w.y })));
  ok('1d. pages 2–6 are untouched (same text)', textHash(out, 2, 6) === textHash(BASE, 2, 6));
  const a = pixels(BASE), b = pixels(out);
  let outside = 0, inside = 0;
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const i = y * a.w + x; if (a.px[i] !== b.px[i]) { if (x >= 403 && x <= 579 && y >= 576 && y <= 600) inside++; else outside++; } }
  ok('1e. page 1 looks exactly the same outside the date box (visual diff, 72 dpi)', a.w === b.w && outside === 0 && inside > 20, { outside, inside });
} else console.log('SKIP 1c–1e: pdftotext / pdftoppm not installed');
/* a PDF 1.5 file: object stream + cross-reference stream (PNG predictor, Flate) */
function pdf15(){
  const parts = []; let off = 0; const offs = {};
  const push = (t) => { const b = Buffer.isBuffer(t) ? t : Buffer.from(t, 'latin1'); parts.push(b); off += b.length; };
  push('%PDF-1.5\n%\xe2\xe3\xcf\xd3\n');
  const cs = 'BT /F1 12 Tf 72 700 Td (Sample page) Tj ET\n';
  offs[4] = off; push('4 0 obj\n<< /Length ' + cs.length + ' >>\nstream\n' + cs + 'endstream\nendobj\n');
  const objs = { 1: '<< /Type /Catalog /Pages 2 0 R >>', 2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', 3: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', 5: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>' };
  let head = '', body = ''; [1, 2, 3, 5].forEach(n => { head += n + ' ' + body.length + ' '; body += objs[n] + '\n'; });
  const raw = Buffer.from(head + body, 'latin1'), z = zlib.deflateSync(raw);
  offs[6] = off; push('6 0 obj\n<< /Type /ObjStm /N 4 /First ' + head.length + ' /Filter /FlateDecode /Length ' + z.length + ' >>\nstream\n'); push(z); push('\nendstream\nendobj\n');
  offs[7] = off;
  const rows = []; const ent = (t, a, b2) => [t, (a >> 8) & 255, a & 255, (b2 >> 8) & 255, b2 & 255];
  rows.push(ent(0, 0, 65535)); [1, 2, 3].forEach((n, i) => rows.push(ent(2, 6, i))); rows.push(ent(1, offs[4], 0)); rows.push(ent(2, 6, 3)); rows.push(ent(1, offs[6], 0)); rows.push(ent(1, offs[7], 0));
  const pred = []; let prev = [0, 0, 0, 0, 0]; rows.forEach(r => { pred.push(2); r.forEach((v, i) => pred.push((v - prev[i] + 256) & 255)); prev = r; });
  const xz = zlib.deflateSync(Buffer.from(pred));
  push('7 0 obj\n<< /Type /XRef /Size 8 /W [1 2 2] /Root 1 0 R /Filter /FlateDecode /DecodeParms << /Columns 5 /Predictor 12 >> /Length ' + xz.length + ' >>\nstream\n'); push(xz); push('\nendstream\nendobj\nstartxref\n' + offs[7] + '\n%%EOF\n');
  return Buffer.concat(parts);
}
{
  const p15 = pdf15(), s15 = P.stamp(p15, { text: MDY, layout: '2024' });
  ok('1f. a PDF 1.5 file (object stream, cross-reference stream with a PNG predictor) is read and updated with a cross-reference stream', P.open(p15).kind === 'stream' && P.open(s15).kind === 'stream' && s15.slice(0, p15.length).equals(p15));
  if (POPPLER) { const dw = dateWords(s15); const f = path.join(TMP, 's15.pdf'); fs.writeFileSync(f, s15); const t = execFileSync('pdftotext', [f, '-'], { encoding: 'utf8' });
    ok('1g. …its page keeps its own words and gets the date', /Sample page/.test(t) && dw.length === 1 && dw[0].t === MDY); }
  let enc = ''; try { P.stamp(Buffer.from(p15.toString('latin1').replace('/Type /XRef /Size 8', '/Type /XRef /Encrypt 9 0 R /Size 8'), 'latin1'), { text: MDY }); } catch (e) { enc = e.message; }
  ok('1h. an encrypted PDF is refused (never a half-made copy)', /encrypted/.test(enc), enc);
  const v18 = P.stamp(p15, { text: MDY, layout: '2018' });
  if (POPPLER) { const dw = dateWords(v18); ok('1i. the 2018 form’s date spot is used when asked (y 540–563 from the top)', dw.length === 1 && dw[0].y >= 539 && dw[0].y2 <= 563, dw); }
}

/* ── 2. the function ── */
const SIGNED_PATH = crypto.createHash('sha256').update(BASE).digest('hex') + '.pdf', SIGNED = 'sb:crm-files/' + SIGNED_PATH;
const DOM = '@grayco-cs.com';
const ADM = { ok: true, email: 'owner.demo' + DOM, role: 'admin', name: 'Demo Owner', admin: true }, OFF = { ok: true, email: 'office' + DOM, role: 'office', name: 'Office Demo' }, PM = { ok: true, email: 'pm.demo' + DOM, role: 'staff', name: 'Demo PM' };
let WHO = null;
W9F._A.auth = async () => WHO || { ok: false, statusCode: 401, error: 'Sign in to the GrayCo CRM first.' };
function seed(withDoc){
  for (const k of Object.keys(KV)) delete KV[k]; for (const k of Object.keys(LKV)) delete LKV[k]; for (const k of Object.keys(STORE)) delete STORE[k];
  SENT.length = 0; STORED.length = 0; W9._reset();
  set('users', [{ id: 'u1', name: 'Demo Owner', email: ADM.email, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Office Demo', email: OFF.email, role: 'Office Admin', active: true }, { id: 'u3', name: 'Demo PM', email: PM.email, role: 'Project Manager', active: true }]);
  set('projects', [{ id: 'P1', name: 'Sample Plaza Build-out', client: 'Sample Builders LLC', gc: 'Sample Builders LLC', gcEmail: 'ap@samplebuilders.test', pm: 'Demo PM', status: 'Active' }]);
  set('customers', [{ id: 'C1', name: 'Sample Property Group', company: 'Sample Property Group', contact: 'Casey Sample', email: 'casey@sampleproperty.test' }]);
  set('gc_automation_pause', { on: false });
  set('gc_approval_queue', '[]');
  lset('gc_lead_inbox_kv_probe', 1);
  if (withDoc) { STORE[SIGNED_PATH] = BASE; lset('gc_company_docs', [{ id: 'CDOC1', kind: 'w9', folder: 'tax', slot: 'w9', title: 'GrayCo’s W-9 (signed)', ref: SIGNED, name: 'signed.pdf', at: '2026-01-05T15:00:00Z', by: OFF.email, current: true, shareGc: true }]); }
}
const call = async (who, body) => { WHO = who; const r = await W9F.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer x' }, body: JSON.stringify(body) }); return { status: r.statusCode, out: JSON.parse(r.body) }; };
seed(true);
let r = await call(null, { op: 'link' });
ok('2a. not signed in → 401, nothing made', r.status === 401 && STORED.length === 0, r);
r = await call(PM, { op: 'status' });
ok('2b. a PM sees that a signed W-9 is on file, but may not open it (it carries the tax ID)', r.status === 200 && r.out.ready === true && r.out.canOpen === false && r.out.level === 'staff', r.out);
r = await call(PM, { op: 'link' });
ok('2c. a PM asking for the dated copy → 403, nothing made', r.status === 403 && STORED.length === 0, r);
r = await call(OFF, { op: 'link' });
const name = 'GrayCo-W-9-' + DAY + '.pdf';
ok('2d. the office gets today’s copy: ' + name + ', a short-lived signed link to the PRIVATE storage', r.status === 200 && r.out.name === name && /^sb:crm-files\/[0-9a-f]{64}\.pdf$/.test(r.out.ref) && /^https:\/\/sb\.test\/storage\/v1\/object\/sign\/crm-files\//.test(r.out.url) && /download=GrayCo-W-9-/.test(r.out.download), r.out);
const stored1 = STORE[r.out.ref.split('/').pop()];
ok('2e. the kept copy is the signed W-9 + today’s date' + (POPPLER ? ' (' + MDY + ' in the date spot)' : ''), !!stored1 && stored1.slice(0, BASE.length).equals(BASE) && (!POPPLER || (dateWords(stored1)[0] || {}).t === MDY));
const n1 = STORED.length; W9._reset();
r = await call(ADM, { op: 'file' });
ok('2f. an admin gets the file itself; made once a day (no second copy stored)', r.status === 200 && r.out.name === name && Buffer.from(r.out.content, 'base64').equals(stored1) && STORED.length === n1, { n1, now: STORED.length });
lset('gc_company_docs', [Object.assign({}, lget('gc_company_docs')[0], { access: 'all' })]);
r = await call(PM, { op: 'link' });
ok('2g. when the owner opens the W-9 to everyone on the staff, a PM may open the dated copy too', r.status === 200 && r.out.name === name, r.out);
r = await call(PM, { op: 'cfg', set: { layout: '2018' } });
ok('2h. moving the date spot is for admins only', r.status === 403, r);
seed(false);
r = await call(OFF, { op: 'link' });
ok('2i. no signed W-9 uploaded → says where to upload it; nothing made', r.status === 200 && r.out.ok === false && r.out.missing === true && /Company documents/.test(r.out.error) && STORED.length === 0, r.out);

/* ── 3. a company's e-mail asks for GrayCo's W-9 ── */
let N = 0;
async function inbound(o){
  const id = 'rcv_' + (++N);
  INBOUND[id] = Object.assign({ id, from: 'Jordan Sample <jordan@samplebuilders.test>', to: ['bids@in.grayco-cs.com'], subject: 'Vendor set-up', text: '', html: '', created_at: new Date().toISOString(), headers: {}, attachments: [] }, o);
  return BI._test.processEvent({ type: 'email.received', data: { email_id: id, from: INBOUND[id].from, to: INBOUND[id].to, subject: INBOUND[id].subject, created_at: INBOUND[id].created_at } }, {});
}
const aq = () => (get('gc_approval_queue') || []).filter(x => x.kind === 'w9_reply');
seed(true);
const sent0 = SENT.length;
await inbound({ subject: 'Vendor set-up — Sample Plaza', text: 'Hi,\n\nWe are setting GrayCo up in our system. Please send your W-9 and COI so we can finish your vendor set-up.\n\nThanks,\nJordan' });
let l = aq();
ok('3a. "Please send your W-9 … vendor set-up" from a GC → ONE ✅ Approvals item: "W-9 request — <company>: reply with GrayCo’s W-9 dated <today>"', l.length === 1 && /^📄 W-9 request — Sample Builders LLC: reply with GrayCo’s W-9 dated /.test(l[0].title) && l[0].title.indexOf(W9.nice(DAY)) > 0 && l[0].status === 'waiting', l.map(x => x.title));
ok('3b. …to the sender, replying to their subject, with GrayCo’s dated W-9 as the attachment', l[0] && l[0].to === 'jordan@samplebuilders.test' && l[0].subject === 'Re: Vendor set-up — Sample Plaza' && l[0].attachments.length === 1 && l[0].attachments[0].kind === 'w9dated' && /^GrayCo-W-9-\d{4}-\d{2}-\d{2}\.pdf/.test(l[0].attachments[0].name) && /signed and dated today/.test(l[0].html), l[0] && { to: l[0].to, s: l[0].subject, a: l[0].attachments });
ok('3c. …an office kind (the office approves it), and NOTHING is sent', l[0] && l[0].officeOk === true && KINDS.isOfficeKind('w9_reply') && !KINDS.isAdminOnly('w9_reply') && SENT.slice(sent0).filter(x => !x.other).every(x => [].concat(x.to || []).every(e => /grayco-cs\.com$/.test(e))) && !SENT.slice(sent0).some(x => [].concat(x.to || []).includes('jordan@samplebuilders.test')), SENT.slice(sent0).map(x => x.to));
const id0 = INBOUND['rcv_' + N].id;
await BI._test.processEvent({ type: 'email.received', data: { email_id: id0, from: INBOUND[id0].from, to: INBOUND[id0].to, subject: INBOUND[id0].subject } }, {});
await inbound({ subject: 'Following up', text: 'Do you have a W9 for vendor setup? Our AP needs it this week.' });
ok('3d. the same e-mail again, and a second ask from the same address while one waits → still ONE item', aq().length === 1, aq().length);
const before = aq().length;
await inbound({ from: 'Sam Sub <sam@samplesub.test>', subject: 'Re: GrayCo needs your W-9', text: 'Here you go — attached is our signed W-9.', attachments: [{ id: 'a1', filename: 'W9 Sample Sub.pdf', content_type: 'application/pdf', content: Buffer.from('%PDF-1.4\n%%EOF').toString('base64') }] });
await inbound({ from: 'Sam Sub <sam@samplesub.test>', subject: 'Paperwork', text: 'Please find attached our W-9 and insurance certificate.' });
await inbound({ from: 'Wes Demo <owner.demo@grayco-cs.com>', subject: 'W-9', text: 'We need your W-9 before your first payment.' });
await inbound({ from: 'Pat Plain <pat@samplehomes.test>', subject: 'Roof leak', text: 'Can someone come look at a leak over the kitchen this week?' });
ok('3e. a sub sending THEIR W-9 (a reply to GrayCo’s request, or "attached is our W-9"), GrayCo’s own mail asking a sub, an ordinary e-mail → nothing', aq().length === before, aq().map(x => x.to));
await inbound({ from: 'Casey Sample <casey@sampleproperty.test>', to: ['leads@in.grayco-cs.com'], subject: 'New vendor packet', text: 'Attached is our new vendor packet. Please complete it and send it back with a current W-9.' });
l = aq();
ok('3f. a property manager’s "new vendor packet … send it back with a current W-9" (leads@) → its own item, named after the customer record', l.length === before + 1 && l.some(x => x.to === 'casey@sampleproperty.test' && /Sample Property Group/.test(x.title)), l.map(x => x.title));
ok('3g. detect(): the phrases', W9.detect('Can you email us your W9?').hit && W9.detect('We need a W-9 for our files').hit && W9.detect('W9 for vendor setup please').hit && W9.detect('Please complete the vendor packet').hit
  && W9.detect('Attached is our W-9; please send us yours.').hit && !W9.detect('Attached is our W-9.').hit && !W9.detect('Here is my completed W9 form').hit && !W9.detect('see the W-9', { files: [{ name: 'w-9.pdf' }] }).hit
  && !W9.detect('Thanks!', { subject: 'Re: GrayCo needs your W-9' }).hit && !W9.detect('> please send your W-9\nThanks, done.').hit);

/* ── 4. approved → sent with the dated W-9 ── */
const it = aq()[0];
r = await C.approvalAction({ op: 'approve', id: it.id }, { email: OFF.email, name: 'Office Demo', role: 'office', office: true });
const mail = SENT.filter(x => [].concat(x.to || []).includes('jordan@samplebuilders.test')).pop();
const att = mail && (mail.attachments || []).find(a => /^GrayCo-W-9-/.test(a.filename));
ok('4a. the office approves → the e-mail goes with ' + name + ' attached', !!att && att.filename === name && r.status === 200, { st: r.status, out: r.out, files: mail && (mail.attachments || []).map(a => a.filename) });
const attBuf = att ? Buffer.from(att.content, 'base64') : Buffer.alloc(0);
ok('4b. …and the attachment is the signed W-9 dated today' + (POPPLER ? ' (' + MDY + ')' : ''), attBuf.slice(0, BASE.length).equals(BASE) && (!POPPLER || (dateWords(attBuf)[0] || {}).t === MDY));
lset('gc_company_docs', []);
const it2 = aq().find(x => x.status === 'waiting');
const sentN = SENT.length;
r = await C.approvalAction({ op: 'approve', id: it2.id }, { email: OFF.email, name: 'Office Demo', role: 'office', office: true });
ok('4c. the signed W-9 removed from Company documents → approving does not send it, and says why', SENT.length === sentN && /W-9/.test(JSON.stringify(r.out)), { st: r.status, out: r.out });

/* ── 5. manual send, the GC portal, a portal request ── */
seed(true);
r = await call(PM, { op: 'queue', to: 'ap@samplebuilders.test', company: 'Sample Builders LLC', pid: 'P1', jobName: 'Sample Plaza Build-out' });
ok('5a. "✉ Send GrayCo W-9 (dated today)" by a PM → a ✅ Approvals item (any staff may ask; an admin / the office approves); nothing sent', r.status === 200 && r.out.queued && aq().length === 1 && aq()[0].meta.source === 'manual' && !SENT.some(x => [].concat(x.to || []).includes('ap@samplebuilders.test')), r.out);
r = await call(PM, { op: 'queue', to: 'someone@grayco-cs.com' });
ok('5b. …never to a GrayCo address; a missing address is asked for', r.status !== 200 && /GrayCo address/.test(r.out.error) && (await call(PM, { op: 'queue', to: '' })).status === 400);
const doc = lget('gc_company_docs')[0];
const pr = await W9.portalRef(doc);
ok('5c. the GC / customer portal’s W-9 download is today’s copy (' + name + '), not the old signed one', pr.dated === true && pr.name === name && pr.ref !== SIGNED, pr);
const po = await W9.onPortal({ text: 'Our accounting team needs your updated W-9 for the new fiscal year.', to: 'ap@samplebuilders.test', company: 'Sample Builders LLC', reqId: 'PRQ-1' });
const po2 = await W9.onPortal({ text: 'Please add a second outlet in the break room.', to: 'casey@sampleproperty.test', reqId: 'PRQ-2' });
ok('5d. a portal request asking for the W-9 → caught (the open reply to that address is reused); an ordinary request → nothing', po.hit === true && po.already === true && po2.hit === false && aq().length === 1, { po, po2 });

fs.rmSync(TMP, { recursive: true, force: true });
const n = R.filter(Boolean).length; console.log('W9AUTO_fn ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
