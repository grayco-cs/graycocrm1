// test_CAMT2_fn.mjs [build-dir] — patch CAMT2: netlify/functions/contract-read.js, the server reader for the signed papers the
// Projects list's contract reader is not sure of. Made-up papers, people and amounts only; a mocked Supabase (sign-in, gc_staff,
// gc_kv, the file store) and a mocked AI helper (_lib/ai.js ask) in this process — nothing leaves this computer.
//   A  who may ask: no sign-in 401; not staff 403; crew / estimator / Marketing Manager 403; an admin, the office, a PM 200
//   B  the server reader not set up (no ANTHROPIC_API_KEY): said in the answer ("server reader not set up"), never a silent failure
//   C  a text PDF: the reader's answer is "ok" only when it is confident, the quoted words contain that exact amount, the amount is in
//      the PDF's words and the amount in words agrees; else "cand" (with why); no amount → "none"; the AI failing → "err"
//   D  an image-only (scanned) PDF: sent to the reader as a document, "ok" on a quote with the amount (no words to check), scan: true
//   E  the PDF itself goes to the reader (a document block), the file is fetched from the CRM's file store with the service key
// Usage: node tools/tests/test_CAMT2_fn.mjs <dir with netlify/functions>
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), FN = BUILD + '/netlify/functions';
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_SERVICE_KEY = 'svc-test';
process.env.SUPABASE_ANON_KEY = 'anon-test';
delete process.env.OWNER_EMAILS; delete process.env.STAFF_EMAILS; delete process.env.SUPABASE_SERVICE_ROLE_KEY; delete process.env.ANTHROPIC_API_KEY;
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };

/* ── the papers (made up) ── */
const sel = require(path.join(FN, 'selections.js'))._sel;
const TEXT_PDF = sel.buildPdf([{ t: 'title', text: 'Sample Builder LLC' }, { t: 'h', text: 'Construction Agreement' }, { t: 'p', text: 'Owner: Sample Owner One' }, { t: 'p', text: 'The Contract Sum shall be Forty-Eight Thousand Two Hundred Fifty Dollars ($48,250.00).' }, { t: 'p', text: 'Signed by: Sample Owner One' }]);
function scanPdf(){   /* one page that is only a picture (a 2x2 grey image): no words in it */
  const img = Buffer.from([0x80, 0x40, 0xc0, 0x20]);
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</XObject<</Im1 5 0 R>>>>/Contents 4 0 R>>'];
  const content = 'q 612 0 0 792 0 0 cm /Im1 Do Q';
  let out = '%PDF-1.4\n'; const off = [];
  objs.forEach((o, i) => { off.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  off.push(out.length); out += '4 0 obj\n<</Length ' + content.length + '>>\nstream\n' + content + '\nendstream\nendobj\n';
  off.push(out.length); out += '5 0 obj\n<</Type/XObject/Subtype/Image/Width 2/Height 2/ColorSpace/DeviceGray/BitsPerComponent 8/Length 4>>\nstream\n' + img.toString('latin1') + '\nendstream\nendobj\n';
  const x = out.length; out += 'xref\n0 6\n0000000000 65535 f \n' + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF\n';
  return Buffer.from(out, 'latin1');
}
const SCAN_PDF = scanPdf();
const FILES = {}; const refOf = (buf, ext) => { const h = crypto.createHash('sha256').update(buf).digest('hex'); FILES[h + '.' + ext] = buf; return 'sb:crm-files/' + h + '.' + ext; };
const TEXT_REF = refOf(TEXT_PDF, 'pdf'), SCAN_REF = refOf(SCAN_PDF, 'pdf');
const PT = require(path.join(FN, '_lib/pdftext.js'));
ok(/48,250\.00/.test(PT.text(TEXT_PDF)), 'the made-up text PDF has words (the amount among them)');
ok(PT.text(SCAN_PDF) === '', 'the made-up scan PDF has no words');

/* ── the mocked Supabase ── */
const STAFF = {
  'admin@example.test': { email: 'admin@example.test', role: 'admin', active: true, name: 'Sample Admin', profile: null },
  'office@example.test': { email: 'office@example.test', role: 'staff', active: true, name: 'Sample Office', profile: 'office' },
  'pm@example.test': { email: 'pm@example.test', role: 'staff', active: true, name: 'Sample PM', profile: 'pm' },
  'pm2@example.test': { email: 'pm2@example.test', role: 'staff', active: true, name: 'Sample PM Two', profile: null },
  'crew@example.test': { email: 'crew@example.test', role: 'staff', active: true, name: 'Sample Crew', profile: 'crew' },
  'est@example.test': { email: 'est@example.test', role: 'staff', active: true, name: 'Sample Estimator', profile: 'estimator' },
  'mm@example.test': { email: 'mm@example.test', role: 'staff', active: true, name: 'Sample Marketing', profile: 'marketing', mkt_active: true }
};
const USERS = [{ id: 'U1', name: 'Sample PM Two', email: 'pm2@example.test', role: 'Project Manager', active: true }, { id: 'U2', name: 'Sample Crew', email: 'crew@example.test', role: 'Crew', active: true }];
const GETS = [];
function res(status, body){ const isBuf = Buffer.isBuffer(body); const t = isBuf ? '' : (typeof body === 'string' ? body : JSON.stringify(body)); return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(t), text: async () => t, arrayBuffer: async () => isBuf ? body.buffer.slice(body.byteOffset, body.byteOffset + body.length) : new ArrayBuffer(0), headers: { get: () => null } }; }
global.fetch = async function(url, opts){
  const u = new URL(String(url)); const h = (opts && opts.headers) || {}; const auth = String(h.Authorization || h.authorization || '');
  if (u.host !== 'sb.test') throw new Error('no outside calls in this test: ' + u.host);
  if (u.pathname === '/auth/v1/user') { const e = auth.replace(/^Bearer tok-/, ''); return /@/.test(e) ? res(200, { id: 'id-' + e, email: e }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = decodeURIComponent((u.searchParams.get('email') || '').replace(/^eq\./, '')); return res(200, STAFF[e] ? [STAFF[e]] : []); }
  if (u.pathname === '/rest/v1/gc_kv') { const k = decodeURIComponent((u.searchParams.get('key') || '').replace(/^eq\./, '')); return res(200, k === 'users' ? [{ key: 'users', value: JSON.stringify(USERS) }] : []); }
  const m = /^\/storage\/v1\/object\/crm-files\/(.+)$/.exec(u.pathname);
  if (m) { GETS.push({ f: m[1], key: String(h.apikey || '') }); return FILES[m[1]] ? res(200, FILES[m[1]]) : res(404, {}); }
  return res(404, {});
};

/* ── the mocked AI helper ── */
const AIm = require(path.join(FN, '_lib/ai.js'));
const realReady = AIm.ready, realAsk = AIm.ask;
let ANSWER = null, ASKS = [];
const CR = require(path.join(FN, 'contract-read.js'));
const ev = (email, body, method, qs) => ({ httpMethod: method || 'POST', headers: email ? { authorization: 'Bearer tok-' + email } : {}, body: body ? JSON.stringify(body) : '', queryStringParameters: qs || {} });
const call = async (email, body, method, qs) => { const r = await CR.handler(ev(email, body, method, qs)); return { code: r.statusCode, j: JSON.parse(r.body || '{}') }; };

/* ── A. who may ask ── */
console.log('A. who may ask');
AIm.ready = () => true; AIm.ask = async o => { ASKS.push(o); return ANSWER; };
ANSWER = { ok: true, out: { base_contract_total: 48250, confident: true, quote: 'The Contract Sum shall be Forty-Eight Thousand Two Hundred Fifty Dollars ($48,250.00).', page: 1, signed: true } };
let r = await call('', { ref: TEXT_REF });
ok(r.code === 401, 'no sign-in → 401', r);
r = await call('outsider@example.test', { ref: TEXT_REF });
ok(r.code === 403, 'signed in but not staff → 403', r);
for (const e of ['crew@example.test', 'est@example.test', 'mm@example.test']) { r = await call(e, { ref: TEXT_REF }); ok(r.code === 403 && !r.j.read, e.split('@')[0] + ' → 403 (admins, the office and the PMs only)', r); }
ASKS = [];
for (const e of ['admin@example.test', 'office@example.test', 'pm@example.test', 'pm2@example.test']) { r = await call(e, { ref: TEXT_REF, name: 'Sample Contract SIGNED.pdf' }); ok(r.code === 200 && r.j.read && r.j.read.state === 'ok', e.split('@')[0] + ' → read', r); }
ok(ASKS.length === 4, 'the reader is asked only for the people allowed', ASKS.length);
r = await call('pm@example.test', { ref: 'https://example.test/x.pdf' });
ok(r.code === 400, 'a file that is not in the CRM\'s file store → 400', r);
r = await call('pm@example.test', null, 'GET', { ping: '1' });
ok(r.code === 200 && r.j.ready === true && !JSON.stringify(r.j).includes('sk-'), 'ping says whether the server reader is set up (never the key)', r);

/* ── E. the file and the call ── */
console.log('E. the file and the call');
const a0 = ASKS[0];
const doc = a0 && a0.content.find(b => b.type === 'document');
ok(doc && doc.source.media_type === 'application/pdf' && Buffer.from(doc.source.data, 'base64').equals(TEXT_PDF), 'the PDF itself goes to the reader as a document block', doc && doc.source.media_type);
ok(a0 && a0.tool && a0.tool.name === 'contract_total' && !a0.model, 'one tool for the answer; the helper\'s own model setting (none named here)');
ok(GETS.length >= 4 && GETS.every(g => g.key === 'svc-test'), 'the file is fetched from the CRM\'s file store with the service key', GETS.slice(0, 2));
r = await call('pm@example.test', { ref: 'sb:crm-files/' + '0'.repeat(64) + '.pdf' });
ok(r.code === 200 && r.j.read.state === 'none' && /could not be opened/.test(r.j.read.why), 'a missing file → "none: the file could not be opened"', r.j);

/* ── C. no guessing ── */
console.log('C. no guessing');
const set = out => { ANSWER = { ok: true, out }; };
set({ base_contract_total: 48250, confident: true, quote: 'The Contract Sum shall be Forty-Eight Thousand Two Hundred Fifty Dollars ($48,250.00).', page: 1, signed: true, contract_date: '2026-11-02', parties: ['Sample Owner One', 'Sample Builder LLC'], alternates: [{ description: 'Sample alternate', amount: 1200, accepted: false }] });
r = await call('pm@example.test', { ref: TEXT_REF });
ok(r.j.read.state === 'ok' && r.j.read.amount === 48250 && r.j.read.page === 1 && r.j.read.signed === true && r.j.read.parties.length === 2 && r.j.read.alternates[0].accepted === false && r.j.read.date === '2026-11-02', 'confident + the quote has the amount + it is in the PDF\'s words + words = figures → ok (with date, parties, alternates)', r.j.read);
set({ base_contract_total: 48250, confident: true, quote: 'The Contract Sum shall be as stated in Exhibit A.', page: 1, signed: true });
r = await call('pm@example.test', { ref: TEXT_REF });
ok(r.j.read.state === 'cand' && /quoted words do not contain/.test(r.j.read.why), 'the quote does not contain the amount → only a candidate', r.j.read);
set({ base_contract_total: 48250, confident: false, quote: 'Contract Sum ($48,250.00)', page: 1, signed: true });
r = await call('pm@example.test', { ref: TEXT_REF });
ok(r.j.read.state === 'cand' && /not sure/.test(r.j.read.why), 'the reader is not confident → only a candidate', r.j.read);
set({ base_contract_total: 49000, confident: true, quote: 'Contract Sum ($49,000.00)', page: 1, signed: true });
r = await call('pm@example.test', { ref: TEXT_REF });
ok(r.j.read.state === 'cand' && /not in the paper/.test(r.j.read.why), 'a quote whose amount is not in the PDF\'s words → only a candidate', r.j.read);
set({ base_contract_total: 48250, confident: true, quote: 'Forty Thousand Two Hundred Fifty Dollars ($48,250.00)', page: 1, signed: true });
r = await call('pm@example.test', { ref: TEXT_REF });
ok(r.j.read.state === 'cand' && /words and in figures differ/.test(r.j.read.why), 'the amount in words differs from the figure → only a candidate', r.j.read);
set({ base_contract_total: 48250, confident: true, quote: 'Contract Sum ($48,250.00)', page: 1, signed: true, amount_in_words: 'Forty-Eight Thousand Two Hundred Fifty' });
r = await call('pm@example.test', { ref: TEXT_REF });
ok(r.j.read.state === 'ok', 'the amount in words given separately and agreeing → ok', r.j.read);
set({ base_contract_total: null, confident: false, quote: '', signed: true, notes: 'two different totals' });
r = await call('pm@example.test', { ref: TEXT_REF });
ok(r.j.read.state === 'none' && !r.j.read.amount, 'no amount → "none", nothing guessed', r.j.read);
ANSWER = { ok: false, why: 'AI timed out' };
r = await call('pm@example.test', { ref: TEXT_REF });
ok(r.code === 200 && r.j.read.state === 'err' && /timed out/.test(r.j.read.why), 'the reader failing → "err" with why (tried again later)', r.j.read);
const T = CR._t;
ok(T.hasAmount('$ 181,241.21', 181241.21) && T.hasAmount('181,241 USD', 181241) && T.hasAmount('181241.21', 181241.21) && !T.hasAmount('$181,241.20', 181241.21), 'the amount check: "$ 181,241.21", "181,241 USD", no commas; a cent off is not the amount');
const w = T.wordsIn('One Hundred Eighty-One Thousand Two Hundred Forty-One Dollars and 21/100');
ok(w && Math.abs(w.v - 181241.21) < 0.001 && w.cents, 'words: "One Hundred Eighty-One Thousand Two Hundred Forty-One Dollars and 21/100" → 181,241.21', w);
ok(T.wordsIn('Twelve Twelve Dollars') === null && T.wordsIn('Hundred Hundred Dollars') === null && T.wordsIn('the sum of Dollars') === null, 'words that do not make one clean number are not an amount');

/* ── D. a scan ── */
console.log('D. a scanned PDF');
ASKS = [];
set({ base_contract_total: 27500, confident: true, quote: 'Contract Amount: $27,500.00', page: 2, signed: true });
r = await call('office@example.test', { ref: SCAN_REF, name: 'Sample Scan SIGNED.pdf' });
ok(r.j.read.state === 'ok' && r.j.read.amount === 27500 && r.j.read.scan === true && r.j.read.page === 2, 'a scan (no words): read by the server, "ok" on a quote with the amount', r.j.read);
ok(ASKS[0] && ASKS[0].content.some(b => b.type === 'document' && Buffer.from(b.source.data, 'base64').equals(SCAN_PDF)), 'the scan went to the reader as a document');
set({ base_contract_total: 27500, confident: true, quote: 'Contract Amount: see page 2', page: 2, signed: true });
r = await call('office@example.test', { ref: SCAN_REF });
ok(r.j.read.state === 'cand', 'a scan whose quote does not contain the amount → only a candidate', r.j.read);

/* ── B. the server reader not set up ── */
console.log('B. the server reader not set up');
AIm.ready = realReady; AIm.ask = realAsk; delete process.env.ANTHROPIC_API_KEY;
r = await call('pm@example.test', { ref: TEXT_REF });
ok(r.code === 200 && r.j.read.state === 'nokey' && /server reader not set up/.test(r.j.read.why), 'no ANTHROPIC_API_KEY → "server reader not set up" in the answer', r.j);
r = await call('pm@example.test', null, 'GET', { ping: '1' });
ok(r.j.ready === false, 'ping: not set up');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
