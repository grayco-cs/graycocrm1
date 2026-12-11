// test_ERRDIGEST.mjs — patch ERRDIGEST: the bid site's PII-free error digest (gc_kv gc_bidsite_errdigest).
//   A. scrub(): e-mails, phones, amounts, numbers of 4+ digits, names (people / companies), tokens / JWTs, URL query strings → gone;
//      the code-ish error text stays; ≤ 140 chars
//   B. whereOf(): a route / view name only (no host, query, ids, line numbers)
//   C. fold(): grouped by sig (kind|call|status|normalized msg), counts, firstAt / lastAt, last 7 days, ≤ 40 groups, total24h
//   D. the real subportal.js path on an in-memory gc_kv (fetch mocked, nothing leaves this computer): clientError writes the log AND
//      the digest; a 5xx of subportal.js / bid-hub.js is logged as kind 'server' with the answer unchanged; nothing private in the digest
//   E. the digest key is not in any server-only / admin list in docs/*.sql (read like 'projects' / 'leads')
// Made-up people, companies, numbers only.
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
const ED = require(path.join(ROOT, 'netlify/functions/_lib/errdigest.js'));

/* A. the scrubber */
const PII = ['ann@demodrywall.test', 'Ann', 'Jo Smith', 'Smith', 'Acme', 'Demo Drywall', '901', '555', '0111', '48,250', '48250', '12,500', 'eyJ', 'abc123def456ghi789', 'secretvalue', 'token=', 'e=', 'Maria', 'Belltower'];
const cases = [
  ['TypeError: Cannot read properties of undefined (reading \'amount\') at ann@demodrywall.test 901-555-0111 $48,250', /^TypeError: Cannot read properties of undefined \(reading 'amount'\)/],
  ['Bid for Jo Smith of Acme Roofing LLC failed (500)', /^Bid for \[name\] of \[name\] failed \(500\)$/],
  ['Request failed https://bids.grayco-cs.com/job/abc123def456ghi789?token=secretvalue&e=ann@demodrywall.test', /^Request failed \[url\]\/job$/],
  ['Unauthorized: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJlX3Zh bad', /^Unauthorized: Bearer \[token\] bad$/],
  ['No account for Maria with phone (901) 555-0111 id 9f8e7d6c-5b4a-4928-8170-6f5e4d3c2b1a', /^No account for \[name\] with phone # id \[id\]$/],
  ['Duplicate: "Demo Drywall" already bid 48250 on Belltower Tower', /^Duplicate: '…' already bid # on \[name\]$/],
  ['Total $[n] is over the limit for job 12345', /^Total \$# is over the limit for job #$/],
  ['Unexpected token < in JSON at position 0', /^Unexpected token < in JSON at position 0$/],
  ['Failed to fetch', /^Failed to fetch$/],
  ['NetworkError when attempting to fetch resource.', /^NetworkError when attempting to fetch resource\.$/],
  ['x'.repeat(400), /^x{139}…$/],
];
for (const [inp, want] of cases) {
  const out = ED.scrub(inp), leaked = PII.filter(p => out.includes(p));
  ok('A scrub ' + JSON.stringify(inp.slice(0, 50)) + ' → ' + JSON.stringify(out), want.test(out) && !leaked.length && out.length <= 140, { out, leaked });
}

/* B. where */
const wh = [['App.jsx:12:7', 'App.jsx'], ['App.jsx', 'App.jsx'], ['#/job/abc123', 'job'], ['https://bids.grayco-cs.com/jobs/9f3a2b?x=ann@demodrywall.test', 'jobs'], ['BidForm', 'BidForm'], ['/subs/Smith', 'subs'], ['subportal', 'subportal'], ['', '']];
for (const [inp, want] of wh) ok('B where ' + JSON.stringify(inp) + ' → ' + JSON.stringify(ED.whereOf(inp)), ED.whereOf(inp) === want);

/* C. grouping */
const T0 = Date.parse('2026-12-11T12:00:00Z'), H = 3600e3;
let d = null;
d = ED.fold(d, { kind: 'error', msg: 'TypeError: x is undefined at ann@demodrywall.test', where: 'App.jsx:1' }, T0);
d = ED.fold(d, { kind: 'error', msg: 'TypeError: x is undefined at jo@acme.test', where: 'App.jsx:9' }, T0 + 60e3);
d = ED.fold(d, { kind: 'call', call: 'save', status: 500, msg: 'Request failed (500)' }, T0 + 120e3);
d = ED.fold(d, { kind: 'call', call: 'save', status: 502, msg: 'Request failed (502)' }, T0 + 180e3);
d = ED.fold(d, { kind: 'call', call: 'save', status: 500, msg: 'Saved 12345 rows' }, T0 + 200e3);
d = ED.fold(d, { kind: 'call', call: 'save', status: 500, msg: 'Saved 99999 rows' }, T0 + 210e3);
const gx = d.groups.find(g => g.kind === 'error');
ok('C1 the same error from two people is one group (count 2, firstAt / lastAt), sig = hash(kind|call|status|msg)', gx && gx.count === 2 && gx.firstAt === new Date(T0).toISOString() && gx.lastAt === new Date(T0 + 60e3).toISOString() && /^[0-9a-f]{16}$/.test(gx.sig) && gx.where === 'App.jsx', gx);
ok('C2 a different status is its own group; numbers ≥ 4 digits normalize into one', d.groups.filter(g => g.call === 'save').length === 3 && d.groups.find(g => /^Saved/.test(g.msg)).count === 2, d.groups);
ok('C3 newest first, total24h counts every error', d.groups[0].lastAt >= d.groups[1].lastAt && d.total24h === 6 && d.updatedAt, d);
ok('C4 only the allowed fields', d.groups.every(g => Object.keys(g).sort().join() === 'call,count,firstAt,kind,lastAt,msg,sig,status,where') && Object.keys(d).sort().join() === 'groups,hours,total24h,updatedAt,v', d);
const d2 = ED.fold(d, { kind: 'error', msg: 'later' }, T0 + 30 * H);
ok('C5 total24h drops the errors older than 24 hours', d2.total24h === 1 && d2.groups.length === 5, d2);
const d3 = ED.fold(d2, { kind: 'error', msg: 'a week later' }, T0 + 9 * 24 * H);
ok('C6 groups older than 7 days are dropped', d3.groups.length === 1 && d3.groups[0].msg === 'a week later', d3);
let d4 = null; for (let i = 0; i < 60; i++) d4 = ED.fold(d4, { kind: 'call', call: 'act' + String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + Math.floor(i / 26)), status: 500, msg: 'x' }, T0 + i * 1000);
ok('C7 at most 40 groups, the most recent kept', d4.groups.length === 40 && d4.groups[0].call === 'acthc' && d4.groups[39].call === 'actua' && !d4.groups.some(g => g.call === 'actta'), d4.groups.map(g => g.call));
const d5 = ED.fold({ groups: [{ sig: 'q', kind: 'error', msg: 'for Jo Smith at ann@demodrywall.test', where: '/job/abc123/Smith', count: 3, firstAt: new Date(T0).toISOString(), lastAt: new Date(T0).toISOString(), who: 'abc', ua: 'iPhone' }] }, { kind: 'error', msg: '' }, T0 + 1000);
ok('C8 an old group is re-scrubbed and loses unknown fields; an empty error is not counted', d5.groups.length === 1 && !JSON.stringify(d5).includes('Smith') && !JSON.stringify(d5).includes('ann@') && !('who' in d5.groups[0]) && d5.total24h === 0, d5);

/* D. the real path (subportal.js / bid-hub.js) on an in-memory gc_kv */
const KV = new Map(); let clock = 0;
process.env.SUPABASE_URL = 'https://kv.supabase.test'; process.env.SUPABASE_SERVICE_KEY = 'test-only';
const resp = (b, st = 200) => ({ ok: st < 400, status: st, headers: { get: () => null }, json: async () => b, text: async () => JSON.stringify(b) });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), m = (init.method || 'GET').toUpperCase();
  if (u.hostname !== 'kv.supabase.test') return resp({ error: 'offline' }, 599);
  if (u.pathname === '/auth/v1/user') return resp({ id: 'u-staff', email: 'boss@grayco-cs.test' });
  if (u.pathname === '/rest/v1/gc_staff') return resp([{ email: 'boss@grayco-cs.test', role: 'admin', profile: 'admin' }]);
  if (u.pathname !== '/rest/v1/gc_kv') return resp({ message: 'boom for Jo Smith' }, 500);   /* every other table fails → 5xx */
  const key = (u.searchParams.get('key') || '').replace(/^eq\./, ''), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, '');
  if (m === 'GET') { const r = KV.get(key); return resp(r ? [{ value: JSON.parse(JSON.stringify(r.value)), updated_at: r.updated_at }] : []); }
  const b = JSON.parse(init.body); const stamp = new Date(Date.parse('2026-12-11T00:00:00Z') + (++clock)).toISOString();
  if (m === 'POST') { if (KV.has(b.key)) return resp({ message: 'dup' }, 409); KV.set(b.key, { value: b.value, updated_at: stamp }); return resp([{}], 201); }
  if (m === 'PATCH') { const r = KV.get(key); if (!r || r.updated_at !== at) return resp([]); KV.set(key, { value: b.value, updated_at: stamp }); return resp([{}]); }
  return resp({}, 405);
};
const SP = require(path.join(ROOT, 'netlify/functions/subportal.js'));
const ev = (body, ua) => ({ httpMethod: 'POST', headers: { 'user-agent': ua || 'Mozilla/5.0 (iPhone) Safari/604.1' }, body: JSON.stringify(body) });
await SP._errlog.clientError({ kind: 'error', message: 'TypeError: x is undefined at ann@demodrywall.test 901-555-0111 $48,250 for Jo Smith', where: 'https://bids.grayco-cs.com/job/abc123?e=ann@demodrywall.test', build: 'index-TEST.js' }, ev({}), 'u-sub-1');
await SP._errlog.clientError({ kind: 'error', message: 'TypeError: x is undefined at jo@acme.test 615-555-0100 $12,500 for Ann Lee', where: 'https://bids.grayco-cs.com/job/zz9988', build: 'index-TEST.js' }, ev({}), 'u-sub-2');
await SP._errlog.clientError({ kind: 'call', call: 'save', status: 500, message: 'Request failed (500)', build: 'index-TEST.js' }, ev({}), '');
const log = () => (KV.get('gc_bidsite_errlog') || {}).value || {}, dig = () => (KV.get('gc_bidsite_errdigest') || {}).value || {};
ok('D1 the full log is still written as before (2 rows; the same error de-duplicated by its own rules)', Array.isArray(log().rows) && log().rows.length >= 2 && log().rows.some(x => x.call === 'save'), log());
ok('D2 the digest is written by the same call: 2 groups, the page error counted twice', dig().groups && dig().groups.length === 2 && dig().groups.find(g => g.kind === 'error').count === 2 && dig().total24h === 3, dig());
const pj = () => JSON.stringify(dig());
const leak = ['@', '901', '615', '555', '48', '12,500', 'Smith', 'Ann', 'abc123', 'zz9988', 'u-sub', 'iPhone', 'Safari', 'index-TEST', 'grayco-cs.com'].filter(p => pj().includes(p));
ok('D3 nothing private in the digest (no e-mail, phone, amount, name, id, user hash, browser, build, host)', !leak.length && !dig().groups.some(g => 'who' in g || 'ua' in g || 'build' in g), { leak, d: dig() });
ok('D4 where is the route name only', dig().groups.find(g => g.kind === 'error').where === 'job', dig().groups);
delete process.env.SUPABASE_SERVICE_KEY;
const r5 = await SP.handler(ev({ action: 'me' }));
process.env.SUPABASE_SERVICE_KEY = 'test-only';
ok('D5 subportal.js 5xx: the answer is unchanged (500, its own message)', r5.statusCode === 500 && JSON.parse(r5.body).error === 'SUPABASE_SERVICE_KEY is not set on Netlify.', r5);
const gs = () => (dig().groups || []).filter(g => g.kind === 'server');
ok('D6 …and logged kind server with the action name (log + digest)', gs().some(g => g.call === 'me' && g.status === 500 && g.where === 'subportal') && log().rows.some(x => x.kind === 'server' && x.call === 'me'), gs());
const r7 = await SP.handler({ httpMethod: 'POST', headers: { authorization: 'Bearer staff-tok' }, body: JSON.stringify({ action: 'client-errors' }) });
ok('D7 the staff-only log read is untouched and never logs itself', !gs().some(g => g.call === 'client-errors') && !log().rows.some(x => x.call === 'client-errors'), r7.statusCode);
const r8 = await SP.handler(ev({ action: 'nope-unknown' }));
ok('D8 a 4xx is not a server error', r8.statusCode < 500 && !gs().some(g => g.call === 'nope-unknown'), r8);
const BH = require(path.join(ROOT, 'netlify/functions/bid-hub.js'));
const r9 = await BH.handler({ httpMethod: 'GET', headers: { authorization: 'Bearer staff-tok' }, queryStringParameters: { jobs: '1' } });
ok('D9 bid-hub.js 5xx: the answer is unchanged and logged kind server (the view name, scrubbed message)', r9.statusCode >= 500 && gs().some(g => g.call === 'jobs' && g.where === 'bid-hub' && g.status === r9.statusCode && !/Smith/.test(g.msg)), { st: r9.statusCode, b: r9.body, g: gs() });
const r10 = await BH.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { ping: '1' } });
ok('D10 a good bid-hub answer logs nothing', r10.statusCode === 200 && gs().length === 2, gs());

/* E. read access: never on a server-only / admin list */
const sql = fs.readdirSync(path.join(ROOT, 'docs')).filter(f => f.endsWith('.sql')).map(f => fs.readFileSync(path.join(ROOT, 'docs', f), 'utf8')).join('\n');
ok('E1 gc_bidsite_errdigest is in no docs/*.sql class list → class staff, read like projects / leads', !sql.includes('gc_bidsite_errdigest') && !/like 'gc\\_bidsite/.test(sql));
ok('E2 the server-only class still exists for real secrets (gcal_token_%) — the digest is not one of them', /gcal\\_token\\_%' then 'server'/.test(sql));

const pass = R.filter(Boolean).length; console.log(`\n${pass}/${R.length} passed`); process.exit(pass === R.length ? 0 : 1);
