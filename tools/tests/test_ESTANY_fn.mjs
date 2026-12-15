// test_ESTANY_fn.mjs [build-dir] — patch ESTANY: netlify/functions/estimate-read.js, the server reader behind the phone's 📐 New estimate
// "📎 From anything". Made-up people, words and numbers only; a mocked Supabase (sign-in, gc_staff, gc_kv) and a mocked AI helper
// (_lib/ai.js ask) in this process — nothing leaves this computer.
//   A  who may ask: no sign-in 401; not staff 403; crew / Marketing Manager 403; an admin, the office, a PM, an estimator 200
//   B  the server reader not set up (no ANTHROPIC_API_KEY): said in the answer, never a silent failure
//   C  typed words: a quantity / a price is kept ONLY when that number is in the words; made-up ones are dropped; nothing is priced
//   D  a picture: sent as an image block; the reader's own word-for-word copy is what the numbers are checked against
//   E  bad input: no words and no picture 400; a picture of the wrong type 400; too big 413
// Usage: node tools/tests/test_ESTANY_fn.mjs <dir with netlify/functions>
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), FN = BUILD + '/netlify/functions';
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_SERVICE_KEY = 'svc-test';
process.env.SUPABASE_ANON_KEY = 'anon-test';
delete process.env.OWNER_EMAILS; delete process.env.STAFF_EMAILS; delete process.env.SUPABASE_SERVICE_ROLE_KEY; delete process.env.ANTHROPIC_API_KEY;
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

const STAFF = {
  'admin@example.test': { email: 'admin@example.test', role: 'admin', active: true, name: 'Sample Admin', profile: null },
  'office@example.test': { email: 'office@example.test', role: 'staff', active: true, name: 'Sample Office', profile: 'office' },
  'pm@example.test': { email: 'pm@example.test', role: 'staff', active: true, name: 'Sample PM', profile: 'pm' },
  'est@example.test': { email: 'est@example.test', role: 'staff', active: true, name: 'Sample Estimator', profile: 'estimator' },
  'est2@example.test': { email: 'est2@example.test', role: 'staff', active: true, name: 'Sample Estimator Two', profile: null },
  'crew@example.test': { email: 'crew@example.test', role: 'staff', active: true, name: 'Sample Crew', profile: 'crew' },
  'mm@example.test': { email: 'mm@example.test', role: 'staff', active: true, name: 'Sample Marketing', profile: 'marketing', mkt_active: true }
};
const USERS = [{ id: 'U1', name: 'Sample Estimator Two', email: 'est2@example.test', role: 'Estimator', active: true }, { id: 'U2', name: 'Sample Crew', email: 'crew@example.test', role: 'Crew', active: true }];
function res(status, body){ const t = typeof body === 'string' ? body : JSON.stringify(body); return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(t), text: async () => t, arrayBuffer: async () => Buffer.from(t) }; }
const OUT = [];
global.fetch = async function(url, opts){
  const u = new URL(String(url)); const h = (opts && opts.headers) || {}; const auth = String(h.Authorization || h.authorization || '');
  if (u.host !== 'sb.test') { OUT.push(u.host); throw new Error('no outside calls in this test: ' + u.host); }
  if (u.pathname === '/auth/v1/user') { const e = auth.replace(/^Bearer tok-/, ''); return /@/.test(e) ? res(200, { id: 'id-' + e, email: e }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = decodeURIComponent((u.searchParams.get('email') || '').replace(/^eq\./, '')); return res(200, STAFF[e] ? [STAFF[e]] : []); }
  if (u.pathname === '/rest/v1/gc_kv') { const k = decodeURIComponent((u.searchParams.get('key') || '').replace(/^eq\./, '')); return res(200, k === 'users' ? [{ key: 'users', value: JSON.stringify(USERS) }] : []); }
  return res(404, {});
};

const AIm = require(path.join(FN, '_lib/ai.js'));
let ANSWER = null, ASKS = [];
const ER = require(path.join(FN, 'estimate-read.js'));
const ev = (email, body, method, qs) => ({ httpMethod: method || 'POST', headers: email ? { authorization: 'Bearer tok-' + email } : {}, body: body ? JSON.stringify(body) : '', queryStringParameters: qs || {} });
const call = async (email, body, method, qs) => { const r = await ER.handler(ev(email, body, method, qs)); return { code: r.statusCode, j: JSON.parse(r.body || '{}') }; };
const NOTES = 'Sample Customer Four\n901-555-0144\n12 Sample Ct, Memphis, TN 38117\nRoof: tear off 2 layers, 28 sq architectural shingles, drip edge\nKitchen: patch drywall, paint 2 coats\nshingles were $4,200 materials';

/* ── B. not set up ── */
console.log('B. the server reader not set up');
let r = await call('pm@example.test', { text: NOTES });
ok(r.code === 200 && r.j.read && r.j.read.state === 'nokey' && /not set up/.test(r.j.read.why), 'no key → "server reader not set up" in the answer', r.j);

/* ── A. who may ask ── */
console.log('A. who may ask');
AIm.ready = () => true; AIm.ask = async o => { ASKS.push(o); return ANSWER; };
ANSWER = { ok: true, out: { customer_name: 'Sample Customer Four', job_address: '12 Sample Ct, Memphis, TN 38117', sections: [{ trade: 'Roofing', lines: [{ description: 'Tear off 2 layers', quantity: null, kind: 'labor', price: null }] }] } };
r = await call('', { text: NOTES }); ok(r.code === 401, 'no sign-in → 401', r);
r = await call('outsider@example.test', { text: NOTES }); ok(r.code === 403, 'signed in but not staff → 403', r);
for (const e of ['crew@example.test', 'mm@example.test']) { r = await call(e, { text: NOTES }); ok(r.code === 403 && !r.j.read, e.split('@')[0] + ' → 403', r); }
ASKS = [];
for (const e of ['admin@example.test', 'office@example.test', 'pm@example.test', 'est@example.test', 'est2@example.test']) { r = await call(e, { text: NOTES }); ok(r.code === 200 && r.j.read && r.j.read.state === 'ok', e.split('@')[0] + ' → read', r); }
ok(ASKS.length === 5, 'the reader is asked only for the people allowed', ASKS.length);
r = await call('pm@example.test', null, 'GET', { ping: '1' });
ok(r.code === 200 && r.j.ready === true, 'ping says whether the server reader is set up (never the key)', r);
const a0 = ASKS[0];
ok(a0 && a0.tool && a0.tool.name === 'estimate_read' && !a0.model && a0.content.some(b => b.type === 'text' && b.text.includes('28 sq architectural shingles')), 'one tool for the answer, the words in the message, no model named here', a0 && a0.tool && a0.tool.name);

/* ── C. no guessing (typed words) ── */
console.log('C. no guessing');
ANSWER = { ok: true, out: { customer_name: 'Sample Customer Four', customer_phone: '901-555-0144', job_address: '12 Sample Ct, Memphis, TN 38117', their_total: 9800,
  sections: [{ trade: 'Roofing', lines: [
    { description: 'Tear off 2 layers', quantity: null, unit: '', kind: 'labor', price: 1500 },
    { description: 'Architectural shingles', quantity: 28, unit: 'SQ', kind: 'material', price: 4200, price_basis: 'line' },
    { description: 'Drip edge', quantity: 40, unit: 'LF', kind: 'material', price: null }] },
    { trade: 'Drywall', room: 'Kitchen', lines: [{ description: 'Patch drywall', quantity: null, kind: 'labor', price: null }, { description: 'Paint', quantity: 2, unit: 'coats', kind: 'labor', price: null }] }] } };
r = await call('pm@example.test', { text: NOTES });
const R = r.j.read, L = R && R.sections.flatMap(x => x.lines);
ok(R && R.state === 'ok' && R.sections.length === 2 && R.sections[1].room === 'Kitchen', 'the trades / rooms come back in order', R && R.sections.map(x => x.trade + '/' + x.room));
ok(L && L[1].qty === 28 && L[1].unit === 'SQ' && L[1].price === 4200 && L[1].kind === 'material', 'a quantity and a price that ARE in the words are kept (28 SQ, $4,200 materials)', L && L[1]);
ok(L && L[2].qty === null && L[2].unit === '', 'a quantity that is NOT in the words is dropped (40 LF drip edge → blank)', L && L[2]);
ok(L && L[0].price === null && L[0].kind === 'labor', 'a labor price that is NOT in the words is dropped ($1,500 → blank)', L && L[0]);
ok(R && R.theirTotal === null && R.dropped.price === 2 && R.dropped.qty === 1, 'a made-up total is dropped too; what was dropped is counted', R && { t: R.theirTotal, d: R.dropped });
ok(L && L[4].qty === 2, 'a quantity written in the words stays (2 coats)', L && L[4]);
ok(R && R.customer.name === 'Sample Customer Four' && /Sample Ct/.test(R.address) && !('amount' in R) && L.every(l => !('charge' in l) && !('cost' in l)), 'the customer and the address; nothing is priced here (no charge / cost)', R && R.customer);
ANSWER = { ok: true, out: { sections: [], notes: 'just a greeting' } };
r = await call('pm@example.test', { text: 'hello there' });
ok(r.j.read.state === 'none' && /greeting/.test(r.j.read.why), 'nothing to read → "none" with why', r.j.read);
ANSWER = { ok: false, why: 'AI timed out' };
r = await call('pm@example.test', { text: NOTES });
ok(r.j.read.state === 'err' && /timed out/.test(r.j.read.why), 'the reader failing → "err" with why (the phone then lays the words out itself)', r.j.read);

/* ── D. a picture ── */
console.log('D. a picture');
ASKS = [];
const IMG = Buffer.alloc(2000, 7).toString('base64');
ANSWER = { ok: true, out: { customer_name: 'Sample Customer Five', job_address: '9 Demo Way', source_text: 'Sample Customer Five\n9 Demo Way\nLiving room: paint walls $1,200\nPaint 5 gal @ $45/gal\nTotal $1,425',
  their_total: 1425, sections: [{ trade: 'Painting', room: 'Living room', lines: [{ description: 'Paint walls', quantity: null, kind: 'labor', price: 1200, price_basis: 'line' }, { description: 'Paint', quantity: 5, unit: 'gal', kind: 'material', price: 45, price_basis: 'unit' }, { description: 'Primer', quantity: 3, unit: 'gal', kind: 'material', price: 30 }] }] } };
r = await call('pm@example.test', { image: { media: 'image/jpeg', data: IMG }, name: 'text-screenshot.jpg' });
const P = r.j.read, PL = P && P.sections[0].lines;
const blk = ASKS[0] && ASKS[0].content.find(b => b.type === 'image');
ok(blk && blk.source.media_type === 'image/jpeg' && blk.source.data === IMG, 'the picture goes to the reader as an image block', blk && blk.source.media_type);
ok(PL && PL[0].price === 1200 && PL[1].qty === 5 && PL[1].price === 45 && PL[1].per === 'unit' && P.theirTotal === 1425, 'numbers in the reader\'s word-for-word copy are kept (their $1,200, 5 gal @ $45/gal, total $1,425)', PL);
ok(PL && PL[2].qty === null && PL[2].price === null, 'numbers NOT in the copy are dropped (3 gal primer @ $30)', PL && PL[2]);
ok(P && /Living room: paint walls/.test(P.sourceText), 'the copy comes back (staff can see what was read)');

/* ── E. bad input ── */
console.log('E. bad input');
r = await call('pm@example.test', { text: '' }); ok(r.code === 400, 'no words and no picture → 400', r);
r = await call('pm@example.test', { image: { media: 'application/zip', data: IMG } }); ok(r.code === 400, 'not a picture → 400', r);
r = await call('pm@example.test', { image: { media: 'image/jpeg', data: 'A'.repeat(6 * 1048576) } }); ok(r.code === 413, 'too big → 413', r.code);
r = await call('pm@example.test', null, 'PUT'); ok(r.code === 405, 'POST only', r.code);
ok(!OUT.length, 'nothing left this computer', OUT);

console.log('\n' + (fail ? '✗' : '✓') + ' ESTANY_fn: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
