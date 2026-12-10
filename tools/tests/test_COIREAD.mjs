// test_COIREAD.mjs <build-dir> [shot-dir] [--node-only] — patch COIREAD (owner 12/9): a new sub on the bid site picked "📎 Upload" for his
// general liability certificate (COI), chose "TRIPLE G.pdf", and "Request Access" said "Add the expiration date for: GL" — "What's that mean,
// shouldn't it read his pdf. Workman's comp takes workman's comp exemption papers too if that's what it is."
// Made-up companies, people and papers only (ACORD 25-style certificates and a Tennessee Construction Services Provider exemption made
// here); the REAL netlify/functions (subportal.js + _lib/coiread.js) on an in-memory Supabase; the AI reader is a stand-in (nothing
// leaves this computer); the BUILT bid site (subportal/) on an emulated iPhone.
//  node:
//   N1 a certificate with GL + WC (two insurers): GL and WC policy, insurer, dates, limits, the insured — read from the PDF's words
//   N2 a certificate with no readable date: no date is made up (the reader is not set up → says so)
//   N3 the same with the AI reader on, which "says" a date that is not printed → dropped, still no date
//   N4 a scanned certificate (a photo, no words) → the AI reader → GL read
//   N5 a TN Construction Services Provider exemption → state, kind, number, expiration
//   N6 the public action signup-doc-read: an answer about that file only (no store write), sealed; too big → "big"; rate-limited
//   N7 the seal: stamp() → "read automatically" (expFrom read); a changed date → "typed by sub"; a forged read → not automatic
//   N8 the CRM's copies (portalsubs docOut / sub-match papersOf) carry the read; the CRM's 📂 Papers table shows it (index.html readHtml)
//  browser (iPhone):
//   B1 GL 📎 Upload of the GL+WC certificate → "Read from your file: GL expires 03/14/2027 ✓" next to the file, WC (was "will send later")
//      filled from the same certificate; Request Access → the papers saved with the read dates, docRead sealed, expFrom 'read'
//   B2 a certificate with no readable date → "We couldn't find the expiration date on NODATE COI.pdf — type it here" with the date box
//      right there; Request Access is NOT blocked; the file is saved (expUnknown) — never lost
//   B3 WC "📎 Upload exemption" (TN CSP) → read, saved as WC exempt-with-document; "Exempt (sole proprietor)" is still there
//   B4 "I have it — will send later" on GL and WC never blocks; a form error (no password) keeps the chosen file
//   B5 an exemption picked as the GL certificate → moved to WC (📎 Upload exemption) with a plain note
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = (process.argv[3] && !/^--/.test(process.argv[3])) ? process.argv[3] : '', NODE_ONLY = process.argv.includes('--node-only');
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', PORTAL_MAIL_OFF: '1', CUST_QUIET_OFF: '1' });
delete process.env.RESEND_API_KEY; delete process.env.ANTHROPIC_API_KEY;
const now = new Date().toISOString();

/* ── made-up papers ── */
function pdfOf(lines){
  const esc = t => String(t).replace(/[\\()]/g, m => '\\' + m).replace(/[^\x20-\x7e]/g, '');
  let y = 760; const body = lines.map(t => { const s = 'BT /F1 8 Tf 1 0 0 1 36 ' + y + ' Tm (' + esc(t) + ') Tj ET'; y -= 13; return s; }).join('\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    '<< /Length ' + Buffer.byteLength(body) + ' >>\nstream\n' + body + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out)); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const x = Buffer.byteLength(out); out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF\n';
  return Buffer.from(out, 'latin1');
}
const ACORD_HEAD = ['ACORD 25 (2016/03)', 'CERTIFICATE OF LIABILITY INSURANCE', 'DATE (MM/DD/YYYY) 12/01/2026', 'PRODUCER', 'Sample Insurance Agency', 'INSURED', 'Triple Sample Builders LLC', '100 Sample Rd, Bartlett TN 38133',
  'INSURER A : Sample Mutual Casualty Co 11111', 'INSURER B : Example Workers Comp Fund 22222', 'COVERAGES CERTIFICATE NUMBER: CN-1001 REVISION NUMBER:',
  'INSR LTR TYPE OF INSURANCE ADDL INSD SUBR WVD POLICY NUMBER POLICY EFF (MM/DD/YYYY) POLICY EXP (MM/DD/YYYY) LIMITS'];
const ACORD_TAIL = ['DESCRIPTION OF OPERATIONS / LOCATIONS / VEHICLES', 'Sample job description.', 'CERTIFICATE HOLDER', 'Sample General Contractor', 'CANCELLATION', 'AUTHORIZED REPRESENTATIVE'];
const GLWC = pdfOf(ACORD_HEAD.concat([
  'A X COMMERCIAL GENERAL LIABILITY Y Y GL-4471029 03/14/2026 03/14/2027 EACH OCCURRENCE $ 1,000,000 GENERAL AGGREGATE $ 2,000,000',
  'A AUTOMOBILE LIABILITY ANY AUTO CA-5520113 03/14/2026 03/14/2027 COMBINED SINGLE LIMIT (Ea accident) $ 1,000,000',
  'B WORKERS COMPENSATION AND EMPLOYERS\' LIABILITY Y/N N WC-7730418 05/01/2026 05/01/2027 PER STATUTE E.L. EACH ACCIDENT $ 500,000'
]).concat(ACORD_TAIL));
const NODATE = pdfOf(ACORD_HEAD.concat([
  'A X COMMERCIAL GENERAL LIABILITY Y Y GL-9900112 (see attached schedule) EACH OCCURRENCE $ 1,000,000 GENERAL AGGREGATE $ 2,000,000'
]).concat(ACORD_TAIL));
const TNCSP = pdfOf(['STATE OF TENNESSEE', 'DEPARTMENT OF LABOR AND WORKFORCE DEVELOPMENT', 'Bureau of Workers\' Compensation', 'CONSTRUCTION SERVICES PROVIDER EXEMPTION',
  'This certifies that the person named below is registered as exempt from the Workers\' Compensation Law as a Construction Services Provider.',
  'Name: Sample Q. Roofer', 'Business Name: Sample Roofing & Gutters', 'Exemption Number: CSP-2026-55821', 'Effective Date: 01/31/2026', 'Expiration Date: 01/31/2028', 'Classification: Roofing']);
const W9 = pdfOf(['Form W-9 (Rev. March 2024)', 'Request for Taxpayer Identification Number and Certification', 'Sample only']);

/* ── the AI reader stand-in (nothing leaves this computer) ── */
const AIm = require(path.join(BUILD, 'netlify/functions/_lib/ai.js'));
const AI_CALLS = []; let AI_ON = false, AI_INVENT = false;
AIm.ready = () => AI_ON;
AIm.ask = async o => {
  const blk = (o.content || [])[0] || {}; AI_CALLS.push(blk.type);
  if (blk.type === 'image') return { ok: true, out: { doc_type: 'coi', insured_name: 'Scan Sample Framing LLC', policies: [{ kind: 'general_liability', insurer: 'Scan Sample Casualty', policy_number: 'SGL-31415', effective: '2026-02-01', expires: '2027-02-01', each_occurrence: 1000000, aggregate: 2000000 }] } };
  if (AI_INVENT) return { ok: true, out: { doc_type: 'coi', insured_name: 'Triple Sample Builders LLC', policies: [{ kind: 'general_liability', insurer: 'Sample Mutual Casualty Co', policy_number: 'GL-9900112', effective: '2026-06-30', expires: '2027-06-30' }] } };
  return { ok: true, out: { doc_type: 'other' } };
};

/* ── the in-memory Supabase (sp_rows, sign-in, file bucket) ── */
const DB = { sp_rows: [], gc_staff: [{ email: 'samplepm@grayco-cs.com', name: 'Sample PM', role: 'admin', active: true }] }, KVW = [];
const ACC = {}, TOK = {}, STORE = new Map();
const spRow = (collection, id, data, extra) => Object.assign({ key: collection + '/' + id, collection, id, job_id: null, user_id: null, email: null, data, updated_at: now }, extra || {});
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => body && body.buffer ? body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) : new ArrayBuffer(0), headers: { get: () => null } });
const dec = v => decodeURIComponent(String(v || ''));
function query(rows, q){
  for (const [k, v] of q.entries()) {
    if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
    if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dec(v.slice(3)));
    else if (v.startsWith('in.')) { const l = dec(v.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')); rows = rows.filter(r => l.includes(String(r[k]))); }
  }
  return rows;
}
async function sbFetch(url, init){
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  const auth = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, '');
  if (u.pathname === '/auth/v1/user') return TOK[auth] ? res(200, { id: ACC[TOK[auth]].id, email: TOK[auth] }) : res(401, {});
  if (u.pathname === '/auth/v1/admin/users' && m === 'POST') { const b = JSON.parse(init.body); ACC[b.email] = { pw: b.password, id: 'auth-' + crypto.randomBytes(3).toString('hex') }; return res(200, { id: ACC[b.email].id }); }
  if (u.pathname.startsWith('/auth/v1/')) return res(200, {});
  if (u.pathname === '/rest/v1/sp_rows') {
    if (m === 'POST') { (JSON.parse(init.body)).forEach(r => { const i = DB.sp_rows.findIndex(x => x.key === r.key); if (i >= 0) DB.sp_rows[i] = Object.assign({}, DB.sp_rows[i], r); else DB.sp_rows.push(r); }); return res(201, []); }
    const rows = query(DB.sp_rows.slice(), q);
    if (m === 'DELETE') { rows.forEach(r => DB.sp_rows.splice(DB.sp_rows.indexOf(r), 1)); return res(204, ''); }
    return res(200, rows.sort((a, b) => a.key < b.key ? -1 : 1));
  }
  if (u.pathname === '/rest/v1/gc_staff') return res(200, DB.gc_staff);
  if (u.pathname === '/rest/v1/gc_kv' || u.pathname === '/rest/v1/gc_lead_inbox_kv') { if (m !== 'GET') KVW.push(u.pathname + ' ' + String(init.body || '').slice(0, 80)); return res(200, []); }
  let mm;
  if ((mm = /^\/storage\/v1\/object\/upload\/sign\/([^/]+)\/(.+)$/.exec(u.pathname)) && m === 'POST') return res(200, { url: '/object/upload/sign/' + mm[1] + '/' + mm[2] + '?token=up' });
  if ((mm = /^\/storage\/v1\/object\/upload\/sign\/([^/]+)\/(.+)$/.exec(u.pathname)) && m === 'PUT') { STORE.set(mm[1] + '/' + dec(mm[2]), Buffer.from(init.body || '')); return res(200, { Key: mm[2] }); }
  if ((mm = /^\/storage\/v1\/object\/sign\/([^/]+)$/.exec(u.pathname))) { const b = JSON.parse(init.body); return res(200, b.paths.map(p => ({ path: p, signedURL: '/object/sign/' + mm[1] + '/' + p + '?token=s' }))); }
  if ((mm = /^\/storage\/v1\/object\/([^/]+)\/(.+)$/.exec(u.pathname))) {
    const k = mm[1] + '/' + dec(mm[2]);
    if (m === 'POST') { STORE.set(k, Buffer.from(init.body)); return res(200, { Key: k }); }
    const b = STORE.get(k); return b ? res(200, b) : res(404, {});
  }
  return res(404, {});
}
global.fetch = async (url, init) => { const u = new URL(url); if (u.host === 'sb.test') return sbFetch(url, init); return res(404, {}); };
const SPF = require(path.join(BUILD, 'netlify/functions/subportal.js'));
const CR = require(path.join(BUILD, 'netlify/functions/_lib/coiread.js'));
let IPN = 0;
async function call(body, ip){ const r = await SPF.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', 'x-nf-client-connection-ip': ip || ('10.1.0.' + (++IPN % 250)) }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, j }; }

/* ═════ node ═════ */
{
  const r = await CR.read({ buf: GLWC, mime: 'application/pdf', name: 'TRIPLE G.pdf', want: 'gl' });
  const gl = r.policies.find(p => p.kind === 'gl') || {}, wc = r.policies.find(p => p.kind === 'wc') || {}, au = r.policies.find(p => p.kind === 'auto') || {};
  ok('N1 GL+WC certificate: GL read from the words (insurer A, policy, 03/14/2026 → 03/14/2027, $1M / $2M)', r.kind === 'coi' && r.via === 'text' && gl.insurer === 'Sample Mutual Casualty Co' && gl.policyNumber === 'GL-4471029' && gl.effective === '2026-03-14' && gl.expires === '2027-03-14' && gl.eachOcc === 1000000 && gl.aggregate === 2000000, r);
  ok('N1 the same certificate also gives WC (insurer B, WC-7730418, expires 05/01/2027, E.L. $500,000) and auto', wc.insurer === 'Example Workers Comp Fund' && wc.policyNumber === 'WC-7730418' && wc.expires === '2027-05-01' && wc.wcEach === 500000 && au.policyNumber === 'CA-5520113' && au.csl === 1000000, r.policies);
  ok('N1 the insured name is read; the certificate date (12/01/2026) is never taken as an expiration', r.insuredName === 'Triple Sample Builders LLC' && !r.policies.some(p => p.expires === '2026-12-01'), r);
  ok('N1 no AI call for a certificate whose words were enough', AI_CALLS.length === 0, AI_CALLS);
}
{
  const r = await CR.read({ buf: NODATE, mime: 'application/pdf', name: 'NODATE COI.pdf', want: 'gl' });
  const gl = r.policies.find(p => p.kind === 'gl') || {};
  ok('N2 a certificate with no readable expiration: the policy is read, no date is made up (the issue date is not used)', r.kind === 'coi' && gl.policyNumber === 'GL-9900112' && gl.expires === '' && gl.effective === '' && /not found/.test(r.why), r);
  AI_ON = true; AI_INVENT = true;
  const r2 = await CR.read({ buf: NODATE, mime: 'application/pdf', name: 'NODATE COI.pdf', want: 'gl' });
  const g2 = r2.policies.find(p => p.kind === 'gl') || {};
  ok('N3 the AI reader "says" 06/30/2027 — not printed on the PDF → dropped, still no date', g2.expires === '' && g2.effective === '' && r2.dropped.some(x => /2027-06-30/.test(x)), r2);
  AI_INVENT = false;
}
let SCAN = null;
{
  const { chromium } = NODE_ONLY ? {} : require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
  if (chromium) {   /* a "scan": a picture of a certificate (no words in the file) */
    const b = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] }); const p = await b.newPage({ viewport: { width: 700, height: 500 } });
    await p.setContent('<div style="font:13px Arial;padding:20px;transform:rotate(-1deg);background:#f4f1ea"><b>CERTIFICATE OF LIABILITY INSURANCE</b><br>INSURED: Scan Sample Framing LLC<br>INSURER A: Scan Sample Casualty<br>A COMMERCIAL GENERAL LIABILITY SGL-31415 02/01/2026 02/01/2027 EACH OCCURRENCE $1,000,000</div>');
    SCAN = await p.screenshot({ type: 'jpeg', quality: 70 }); await b.close();
  } else SCAN = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64');
  const r = await CR.read({ buf: SCAN, mime: 'image/jpeg', name: 'scan.jpg', want: 'gl' });
  const gl = r.policies.find(p => p.kind === 'gl') || {};
  ok('N4 a scanned certificate (photo): read by the AI reader — GL Scan Sample Casualty SGL-31415 expires 02/01/2027', r.via === 'ai' && gl.expires === '2027-02-01' && gl.policyNumber === 'SGL-31415' && AI_CALLS.includes('image'), r);
  AI_ON = false;
  const r2 = await CR.read({ buf: SCAN, mime: 'image/jpeg', name: 'scan.jpg', want: 'gl' });
  ok('N4 the reader not set up: a scan gives no date and says why (the sub types it)', !r2.policies.length && /not set up/.test(r2.why), r2);
}
{
  const r = await CR.read({ buf: TNCSP, mime: 'application/pdf', name: 'TN exemption.pdf', want: 'wcx' });
  ok('N5 TN Construction Services Provider exemption: TN, tn_csp, CSP-2026-55821, 01/31/2026 → 01/31/2028, the holder', r.kind === 'wc_exempt' && r.exempt && r.exempt.state === 'TN' && r.exempt.kind === 'tn_csp' && r.exempt.number === 'CSP-2026-55821' && r.exempt.expires === '2028-01-31' && r.exempt.effective === '2026-01-31' && /Sample Q\. Roofer/.test(r.exempt.holder), r);
  const r2 = await CR.read({ buf: TNCSP, mime: 'application/pdf', name: 'TN exemption.pdf', want: 'gl' });
  ok('N5 the same exemption picked as the GL certificate is told apart (kind wc_exempt — the page moves it to WC)', r2.kind === 'wc_exempt', r2.kind);
  const r3 = await CR.read({ buf: W9, mime: 'application/pdf', name: 'w9.pdf', want: 'gl' });
  ok('N5 a W-9 picked as a COI: nothing read, no date', !r3.policies.length && !r3.exempt, r3);
}
{
  const before = DB.sp_rows.length, kvw = KVW.length;
  const a = await call({ action: 'signup-doc-read', file: GLWC.toString('base64'), mime: 'application/pdf', name: 'TRIPLE G.pdf', size: GLWC.length, want: 'gl' });
  const gl = ((a.j.read || {}).policies || []).find(p => p.kind === 'gl') || {};
  ok('N6 signup-doc-read (no sign-in): 200, GL expires 2027-03-14, sealed', a.status === 200 && a.j.ok && gl.expires === '2027-03-14' && /^[0-9a-f]{40}$/.test(a.j.read.sig) && CR.verify(a.j.read), a);
  ok('N6 nothing is stored and nobody else is looked up (no sp_rows / gc_kv write)', DB.sp_rows.length === before && KVW.length === kvw);
  const big = await call({ action: 'signup-doc-read', file: 'A'.repeat(7e6), mime: 'application/pdf', name: 'huge.pdf', want: 'gl' });
  ok('N6 a file too big to read here → { big } (the page asks for the date)', big.status === 200 && big.j.ok === false && big.j.big === true, big.j);
  let last = null; for (let i = 0; i < 31; i++) last = await call({ action: 'signup-doc-read', file: W9.toString('base64'), mime: 'application/pdf', name: 'w9.pdf', want: 'gl' }, '10.9.9.9');
  ok('N6 rate-limited per address (31st read in 10 minutes → 429)', last.status === 429, last.status);
  /* N7 the seal */
  const rd = a.j.read;
  const it = CR.stamp({ id: 'd1', type: 'insurance_general', atSignup: true, expirationDate: '2027-03-14', docRead: Object.assign({}, rd, { typed: [] }) });
  ok('N7 a sealed read + the read date → docRead.auto, expFrom "read"', it.docRead.auto === true && it.expFrom === 'read', it);
  const it2 = CR.stamp({ id: 'd2', type: 'insurance_general', atSignup: true, expirationDate: '2027-04-01', docRead: Object.assign({}, rd, { typed: ['exp'] }) });
  ok('N7 the sub changed the date → expFrom "typed"', it2.docRead.auto === true && it2.expFrom === 'typed', it2.expFrom);
  const forged = JSON.parse(JSON.stringify(rd)); forged.policies[0].expires = '2030-01-01';
  const it3 = CR.stamp({ id: 'd3', type: 'insurance_general', atSignup: true, expirationDate: '2030-01-01', docRead: forged });
  ok('N7 a read changed in the browser (seal broken) → not automatic, "typed"', it3.docRead.auto === false && it3.expFrom === 'typed', it3.docRead.auto);
  const it4 = CR.stamp({ id: 'd4', type: 'insurance_workers_comp', atSignup: true, expirationDate: '2027-05-01', docRead: Object.assign({}, rd, { typed: [] }) });
  ok('N7 the WC paper made from the same certificate → its own WC date, "read"', it4.expFrom === 'read' && CR.forCrm(it4).policy === 'WC-7730418', CR.forCrm(it4));
  /* N8 the CRM's copies */
  const PS = require(path.join(BUILD, 'netlify/functions/_lib/portalsubs.js'));
  const SM = require(path.join(BUILD, 'sub-match.js'));
  const fc = CR.forCrm(it);
  ok('N8 forCrm: insurer, policy, dates, limits, the insured, auto + expFrom, "also on it": WC + auto', fc.auto && fc.insurer === 'Sample Mutual Casualty Co' && fc.policy === 'GL-4471029' && fc.exp === '2027-03-14' && fc.eachOcc === 1000000 && fc.expFrom === 'read' && fc.also.some(x => x.kind === 'wc'), fc);
  const feed = PS.feedOf ? PS.feedOf({ profiles: [{ id: 'u_x', role: 'sub', email: 'x@sample.test', company: 'X Sample' }], auths: [], docs: { u_x: [Object.assign({ fileRef: 'u/u_x/a.pdf', fileName: 'TRIPLE G.pdf', uploadedAt: now }, it), { id: 'd5', type: 'insurance_workers_comp', fileRef: 'u/u_x/b.pdf', fileName: 'NODATE.pdf', expUnknown: true, expirationDate: null }] }, team: [], off: {}, staff: [] }) : null;
  const acct = feed && (feed.accounts || feed.list || feed)[0];
  const dd = acct ? (acct.docs || []) : [];
  ok('N8 the CRM feed (portalsubs) carries the read and "expiration not found"', dd.some(d => d.read && d.read.policy === 'GL-4471029' && d.read.expFrom === 'read') && dd.some(d => d.expUnknown === true), dd);
  const pl = SM.papersOf({ id: 'S1', files: [] }, dd);
  ok('N8 sub-match papersOf (the 📂 Papers list) keeps the read', pl.some(p => p.read && p.read.auto && p.read.policy === 'GL-4471029') && pl.some(p => p.expUnknown), pl);
  /* the CRM page's readHtml, as patched into index.html */
  const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  const a0 = html.indexOf('/* patch COIREAD: what was read on a paper (bid-site sign-up)'), b0 = html.indexOf('function papersHtml(w){', a0), dz = html.lastIndexOf('function day(v)', a0);
  ok('N8 index.html carries the patch (marker once, readHtml before papersHtml)', html.split('__GC_PATCH_COIREAD__').length === 2 && a0 > 0 && b0 > a0 && dz > 0);
  const fn = new Function('function s(v){ return v == null ? "" : String(v).trim(); } function arr(v){ return Array.isArray(v) ? v : []; } function esc(v){ return s(v).replace(/[&<>"\']/g, function(c){ return "&#" + c.charCodeAt(0) + ";"; }); }\n'
    + html.slice(dz, html.indexOf('\n', dz)) + '\n' + html.slice(a0, b0) + '\nreturn readHtml;')();
  const h1 = fn({ kind: 'coi', exp: '2027-03-14', read: fc }), h2 = fn({ kind: 'coi', exp: '2027-04-01', read: CR.forCrm(it2) }), h3 = fn({ kind: 'wc', exp: '', expUnknown: true });
  ok('N8 the 📂 Papers row: "📄 Read automatically: Sample Mutual Casualty Co · policy GL-4471029 · Mar 14, 2026 → Mar 14, 2027 · each occurrence $1,000,000" + "expiration read automatically"', /Read automatically/.test(h1) && /GL-4471029/.test(h1) && /Mar 14, 2027/.test(h1) && /\$1,000,000/.test(h1) && /expiration read automatically/.test(h1) && /Also on it: Workers/.test(h1), h1);
  ok('N8 a date the sub changed says "expiration typed by sub"; a paper with no date says "⚠ Expiration not found on the paper — check it"', /expiration typed by sub/.test(h2) && /Expiration not found on the paper/.test(h3), [h2, h3]);
}

/* ═════ browser (an emulated iPhone) ═════ */
if (!NODE_ONLY) {
  const { chromium, devices } = require(path.join('/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules', 'playwright'));
  const SBH = 'ieeonhpfahmwwecizdut.supabase.co';
  const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
  const CALLS = [], errs = [];
  async function phone(){
    const dev = devices['iPhone 13'] || { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };
    const ctx = await browser.newContext(Object.assign({}, dev, { serviceWorkers: 'block' }));
    await ctx.route('**/*', async r => {
      const rq = r.request(), u = new URL(rq.url());
      if (u.host === SBH && u.pathname === '/auth/v1/token') {
        const b = JSON.parse(rq.postData() || '{}'); let email = '';
        if (u.searchParams.get('grant_type') === 'password') { const a = ACC[String(b.email).toLowerCase()]; if (!a || a.pw !== b.password) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' }); email = String(b.email).toLowerCase(); }
        else { email = TOK[String(b.refresh_token).replace(/^r-/, '')]; if (!email) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_grant"}' }); }
        const tok = 't-' + crypto.randomBytes(6).toString('hex'); TOK[tok] = email;
        return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ access_token: tok, refresh_token: 'r-' + tok, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user: { id: ACC[email].id, email } }) });
      }
      if (u.host === 'sb.test') {
        if (rq.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
        const x = await sbFetch(rq.url(), { method: rq.method(), headers: rq.headers(), body: rq.postDataBuffer() });
        return r.fulfill({ status: x.status, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: await x.text() });
      }
      if (u.host !== 'bids.test') return r.abort('blockedbyclient');
      if (u.pathname === '/.netlify/functions/subportal') {
        const resp = await SPF.handler({ httpMethod: rq.method(), headers: Object.assign({ origin: 'https://bids.test', 'x-nf-client-connection-ip': '10.0.0.' + (CALLS.length % 200) }, rq.headers()), body: rq.postData() || '' });
        let a = ''; try { a = JSON.parse(rq.postData() || '{}').action; } catch (e) {}
        CALLS.push(a + ':' + resp.statusCode);
        return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
      }
      if (/^\/\.netlify\/functions\//.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
      const f = path.join(BUILD, 'subportal', u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f });
      return r.fulfill({ status: 404, body: '' });
    });
    return ctx;
  }
  const shot = async (p, name, sel) => { if (!SHOTS) return; const el = sel && await p.$(sel); if (el) await el.screenshot({ path: path.join(SHOTS, name + '.png') }); else await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  let n = 0;
  /* a sign-up link e-mailed to this address (so the sign-up is approved at once and signs straight in — the papers are saved) */
  async function form(S){
    const tok = crypto.randomBytes(16).toString('hex'); n++;
    DB.sp_rows.push(spRow('invites', 'inv' + n, { token: tok, email: S.email, createdAt: now }, { job_id: 'signup', email: S.email }));
    const ctx = await phone(); const P = await ctx.newPage(); P.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
    await P.goto('https://bids.test/?invite=' + tok + '&job=signup');
    await P.waitForSelector('[data-su="company"]', { timeout: 30000 });
    await P.fill('[data-su="company"]', S.company); await P.fill('[data-su="name"]', S.name); await P.fill('[data-su="phone"]', '901-555-01' + String(10 + n));
    if ((await P.inputValue('[data-su="email"]')) !== S.email) await P.fill('[data-su="email"]', S.email);
    await P.fill('[data-su="city"]', 'Bartlett'); await P.fill('[data-su="state"]', 'tn');
    const tr = await P.$('[data-su-trade]'); if (tr) await tr.click();
    if (await P.$('[data-su-area="shelby"]')) await P.click('[data-su-area="shelby"]'); else if (await P.$('[data-su="area"]')) await P.fill('[data-su="area"]', 'Shelby county');
    if (await P.$('[data-sp-desc]')) await P.fill('[data-sp-desc]', 'A made-up demo company for this test. We frame and roof small commercial jobs around Memphis.');
    if (S.pw !== false) await P.fill('[data-su="pw"]', 'Sample-Pass-123');
    return { ctx, P };
  }
  const prof = email => (DB.sp_rows.find(r => r.collection === 'users' && r.data && r.data.email === email) || {}).data;
  const docsOf = email => { const p = prof(email); const r = p && DB.sp_rows.find(x => x.collection === 'subdocs' && x.id === p.id); return (r && r.data && r.data.items) || []; };
  const until = async (f, ms) => { const t = Date.now() + (ms || 20000); while (Date.now() < t) { const v = await f(); if (v) return v; await sleep(150); } return null; };
  const text = async (P, sel) => { const e = await P.$(sel); return e ? (await e.textContent()) : ''; };

  /* B1 the GL + WC certificate on GL; WC was "will send later" */
  { const S = { email: 'tg@samplebuilders.test', company: 'Triple Sample Builders LLC', name: 'Gus Sample' };
    const { ctx, P } = await form(S);
    await P.check('[data-pp="w9_later"]'); await P.check('[data-pp="wc_later"]'); await P.check('[data-pp="gl_upload"]');
    await P.setInputFiles('[data-pp="gl"]', { name: 'TRIPLE G.pdf', mimeType: 'application/pdf', buffer: GLWC });
    await P.waitForSelector('[data-pp-read="gl"][data-pp-state="ok"]', { timeout: 20000 }).catch(() => null);
    const t1 = await text(P, '[data-pp-read="gl"]');
    ok('B1 right after the pick: "Read from your file: GL expires 03/14/2027 ✓" next to the file', /Read from your file: GL expires 03\/14\/2027 ✓/.test(t1), t1);
    ok('B1 the date box holds the read date; insurer + policy shown, editable', (await P.inputValue('[data-pp="gle"]')) === '2027-03-14' && (await P.inputValue('[data-pp="glins"]')) === 'Sample Mutual Casualty Co' && (await P.inputValue('[data-pp="glpol"]')) === 'GL-4471029');
    const t2 = await text(P, '[data-pp-also="wc"]');
    ok('B1 WC (was "will send later") filled from the same certificate: "Also on TRIPLE G.pdf — filled in for you: WC expires 05/01/2027"', await P.isChecked('[data-pp="wc_upload"]') && /Also on TRIPLE G\.pdf/.test(t2) && /05\/01\/2027/.test(t2), t2);
    ok('B1 the file stays named on the row ("📎 TRIPLE G.pdf ✓ chosen")', /TRIPLE G\.pdf/.test(await text(P, '[data-pp-file="gl"]')));
    await shot(P, 'coiread_read', '[data-signup-papers]');
    await P.click('button:has-text("Request Access") >> nth=-1');
    const d = await until(() => docsOf(S.email).filter(x => /^u\//.test(x.fileRef || '')).length >= 2 && docsOf(S.email), 30000) || [];
    const g = d.find(x => x.type === 'insurance_general') || {}, w = d.find(x => x.type === 'insurance_workers_comp') || {};
    ok('B1 Request Access → signed up; GL saved with 2027-03-14, read automatically (sealed), expFrom read; the file uploaded', !!prof(S.email) && g.expirationDate === '2027-03-14' && g.docRead && g.docRead.auto === true && g.expFrom === 'read' && /^u\//.test(g.fileRef || ''), g);
    ok('B1 WC saved from the same certificate: 2027-05-01, read automatically; papersClaimed wc not "says"', w.expirationDate === '2027-05-01' && w.expFrom === 'read' && !w.wcExempt && prof(S.email).papersClaimed.wc === false, [w, prof(S.email) && prof(S.email).papersClaimed]);
    await ctx.close(); }

  /* B2 no readable date → asked right there, never blocks, the file is kept */
  { const S = { email: 'nd@sampleframing.test', company: 'Sample No-Date Framing LLC', name: 'Nia Sample' };
    const { ctx, P } = await form(S);
    await P.check('[data-pp="w9_later"]'); await P.check('[data-pp="wc_later"]'); await P.check('[data-pp="gl_upload"]');
    await P.setInputFiles('[data-pp="gl"]', { name: 'NODATE COI.pdf', mimeType: 'application/pdf', buffer: NODATE });
    await P.waitForSelector('[data-pp-read="gl"][data-pp-state="noexp"]', { timeout: 20000 }).catch(() => null);
    const t1 = await text(P, '[data-pp-read="gl"]');
    ok('B2 "We couldn\'t find the expiration date on NODATE COI.pdf — type it here." under that file, the date box right there (empty)', /We couldn.t find the expiration date on NODATE COI\.pdf — type it here/.test(t1) && (await P.inputValue('[data-pp="gle"]')) === '' && await P.isVisible('[data-pp="gle"]'), t1);
    const near = await P.evaluate(() => { const a = document.querySelector('[data-pp-read="gl"]').getBoundingClientRect(), b = document.querySelector('[data-pp="gle"]').getBoundingClientRect(); return Math.abs(b.top - a.bottom); });
    ok('B2 the date box is right next to the message (same row, < 80 px)', near < 80, near);
    ok('B2 "WC" stays "will send later" (this certificate has no WC)', await P.isChecked('[data-pp="wc_later"]'));
    await shot(P, 'coiread_cantread', '[data-signup-papers]');
    await P.click('button:has-text("Request Access") >> nth=-1');
    const d = await until(() => docsOf(S.email).some(x => x.type === 'insurance_general' && /^u\//.test(x.fileRef || '')) && docsOf(S.email), 30000) || [];
    const g = d.find(x => x.type === 'insurance_general') || {};
    const body = await P.evaluate(() => document.body.innerText);
    ok('B2 Request Access is NOT blocked ("Add the expiration date for" never shows); signed up', !!prof(S.email) && !/Add the expiration date for/.test(body), body.slice(0, 300));
    ok('B2 the file is saved (never lost), no date, expUnknown (GrayCo checks it — the bid papers check says "no readable expiry")', /^u\//.test(g.fileRef || '') && !g.expirationDate && g.expUnknown === true && g.docRead && g.docRead.auto === true, g);
    await ctx.close(); }

  /* B3 WC: 📎 Upload exemption (TN CSP) */
  { const S = { email: 'ex@sampleroofing.test', company: 'Sample Roofing & Gutters', name: 'Sample Q. Roofer' };
    const { ctx, P } = await form(S);
    await P.check('[data-pp="w9_later"]'); await P.check('[data-pp="gl_later"]');
    ok('B3 WC offers: will send later · 📎 Upload · 📎 Upload exemption · Exempt (sole proprietor)', !!(await P.$('[data-pp="wc_later"]')) && !!(await P.$('[data-pp="wc_upload"]')) && !!(await P.$('[data-pp="wc_exemptup"]')) && !!(await P.$('[data-pp="wc_exempt"]')));
    await P.check('[data-pp="wc_exemptup"]');
    await P.setInputFiles('[data-pp="wc"]', { name: 'TN exemption.pdf', mimeType: 'application/pdf', buffer: TNCSP });
    await P.waitForSelector('[data-pp-read="wc"][data-pp-state="ok"]', { timeout: 20000 }).catch(() => null);
    const t1 = await text(P, '[data-pp-read="wc"]');
    ok('B3 "Read from your file: TN Construction Services Provider exemption #CSP-2026-55821 expires 01/31/2028 ✓"', /Read from your file: TN Construction Services Provider exemption #CSP-2026-55821 expires 01\/31\/2028 ✓/.test(t1), t1);
    ok('B3 the exemption number and state are editable', (await P.inputValue('[data-pp="wcpol"]')) === 'CSP-2026-55821' && (await P.inputValue('[data-pp="wcins"]')) === 'TN');
    await shot(P, 'coiread_wcexempt', '[data-signup-papers]');
    await P.click('button:has-text("Request Access") >> nth=-1');
    const d = await until(() => docsOf(S.email).some(x => x.type === 'insurance_workers_comp' && /^u\//.test(x.fileRef || '')) && docsOf(S.email), 30000) || [];
    const w = d.find(x => x.type === 'insurance_workers_comp') || {};
    ok('B3 saved as WC exempt-with-document: wcExempt, 2028-01-31 read automatically, label names TN + CSP; claimed wcExempt', w.wcExempt === true && w.expirationDate === '2028-01-31' && w.expFrom === 'read' && /TN/.test(w.label) && /Construction Services Provider/.test(w.label) && prof(S.email).papersClaimed.wcExempt === true, w);
    const fc = CR.forCrm(w);
    ok('B3 the CRM copy: TN, tn_csp, CSP-2026-55821, read automatically', fc.state === 'TN' && fc.exemptKind === 'tn_csp' && fc.policy === 'CSP-2026-55821' && fc.auto, fc);
    await ctx.close(); }

  /* B4 "will send later" never blocks; a form error keeps the chosen file */
  { const S = { email: 'lt@samplepaint.test', company: 'Sample Later Paint LLC', name: 'Lou Sample', pw: false };
    const { ctx, P } = await form(S);
    await P.check('[data-pp="w9_later"]'); await P.check('[data-pp="wc_later"]'); await P.check('[data-pp="gl_upload"]');
    await P.setInputFiles('[data-pp="gl"]', { name: 'TRIPLE G.pdf', mimeType: 'application/pdf', buffer: GLWC });
    await P.waitForSelector('[data-pp-also="wc"]', { timeout: 20000 }).catch(() => null);
    await P.click('[data-pp-undo="wc"]');
    ok('B4 "Not this — undo" puts WC back to "will send later"', await P.isChecked('[data-pp="wc_later"]'));
    await P.click('button:has-text("Request Access") >> nth=-1'); await sleep(600);
    ok('B4 a form error (no password): no account, the chosen file is still there ("📎 TRIPLE G.pdf ✓ chosen") with its read date', !prof(S.email) && /TRIPLE G\.pdf/.test(await text(P, '[data-pp-file="gl"]')) && (await P.inputValue('[data-pp="gle"]')) === '2027-03-14');
    await P.check('[data-pp="gl_later"]');
    await P.fill('[data-su="pw"]', 'Sample-Pass-123');
    await P.click('button:has-text("Request Access") >> nth=-1');
    const p = await until(() => prof(S.email), 20000);
    ok('B4 GL / WC / W-9 all "I have it — will send later" → signed up, nothing blocks; papersClaimed says so', !!p && p.papersClaimed.gl === true && p.papersClaimed.wc === true && p.papersClaimed.w9 === true, p && p.papersClaimed);
    await ctx.close(); }

  /* B5 an exemption picked as the GL certificate → moved to WC */
  { const S = { email: 'mv@samplegutter.test', company: 'Sample Gutter Co', name: 'Moe Sample' };
    const { ctx, P } = await form(S);
    await P.check('[data-pp="w9_later"]'); await P.check('[data-pp="gl_upload"]');
    await P.setInputFiles('[data-pp="gl"]', { name: 'my exemption.pdf', mimeType: 'application/pdf', buffer: TNCSP });
    await P.waitForSelector('[data-pp-note="gl"]', { timeout: 20000 }).catch(() => null);
    const t1 = await text(P, '[data-pp-note="gl"]');
    ok('B5 "my exemption.pdf is a workers\' comp exemption, not a general liability certificate — we put it under Workers\' comp."', /my exemption\.pdf is a workers. comp exemption, not a general liability certificate/.test(t1) && await P.isChecked('[data-pp="wc_exemptup"]') && /my exemption\.pdf/.test(await text(P, '[data-pp-file="wc"]')), t1);
    await ctx.close(); }

  ok('B no page errors', !errs.length, errs);
  ok('B the reads went through the public action (signup-doc-read:200)', CALLS.filter(c => c === 'signup-doc-read:200').length >= 4, CALLS.filter(c => /doc-read/.test(c)));
  await browser.close();
}
const bad = R.filter(x => !x).length;
console.log((bad ? 'FAIL' : 'PASS') + ' COIREAD: ' + (R.length - bad) + '/' + R.length);
process.exit(bad ? 1 : 0);
