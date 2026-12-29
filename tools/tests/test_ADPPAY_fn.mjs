// test_ADPPAY_fn.mjs [build-dir] — patch ADPPAY: netlify/functions/adp.js (direct deposit, server-only) + the pure
// ADP-file / sub-check-run rules in tools/adppay_block.js. Made-up people and made-up bank numbers only; Supabase is
// mocked at fetch() in this process; nothing leaves this computer. The encryption key is made fresh at run time.
//   A. refuses without the env (no PAYROLL_ENC_KEY / no service key / no table): "the server isn't set up for bank info
//      yet", nothing stored anywhere
//   B. role gate: admin + owner + payroll-flag office save/list; PM, marketing, non-staff refused; reveal / export admin-only
//   C. encryption round-trip; what is stored holds no account / routing number; masked output (••••1234)
//   D. audit log: who, when, last 4 only — for add, change, reveal, export; old versions archived (never deleted)
//   E. ADP API: missing ADP_* → "ADP not connected yet — use the export file"
//   F. the ADP file (layout, codes, bank off by default, never a sub) and the sub check run (Wednesday cut-off,
//      biweekly sub joins the payroll run)
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILD = path.resolve(process.argv[2] || path.join(HERE, '../..')), FN = BUILD + '/netlify/functions';
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test' });
['OWNER_EMAILS', 'PAYROLL_ENC_KEY', 'ADP_CLIENT_ID', 'ADP_CLIENT_SECRET', 'ADP_CERT', 'ADP_KEY', 'SUPABASE_SERVICE_ROLE_KEY'].forEach(k => delete process.env[k]);

const LOGS = []; const out = (...a) => process.stdout.write(a.join(' ') + '\n');
console.log = console.error = console.warn = console.info = (...a) => { LOGS.push(a.map(String).join(' ')); };
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; out('  ✓ ' + m); } else { fail++; out('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 400) : '')); } };

/* made-up numbers: a valid ABA checksum routing number and an account number, built at run time */
function aba(prefix8){ const d = prefix8.split('').map(Number); for (let c = 0; c < 10; c++) { const x = d.concat([c]); if ((3 * (x[0] + x[3] + x[6]) + 7 * (x[1] + x[4] + x[7]) + (x[2] + x[5] + x[8])) % 10 === 0) return x.join(''); } }
const ROUT = aba('01100001'), ROUT2 = aba('02200002');
const ACCT = '9' + String(crypto.randomInt(10000000, 99999999)) + '4321', ACCT2 = '7' + String(crypto.randomInt(1000000, 9999999)) + '8765';

const STAFF = {
  'owner@grayco-cs.com': { role: 'owner', payroll: false }, 'admin@grayco-cs.com': { role: 'admin', payroll: false },
  'office@grayco-cs.com': { role: 'staff', payroll: true }, 'pm@grayco-cs.com': { role: 'staff', payroll: false },
  'mm@grayco-cs.com': { role: 'marketing', payroll: false }
};
let TABLE = null;   /* null = the table does not exist yet */
const KV = {}, WRITES = [];
function res(status, body){ const t = JSON.stringify(body); return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(t), text: async () => t }; }
globalThis.fetch = async (url, o) => {
  o = o || {}; const u = new URL(String(url)), m = (o.method || 'GET').toUpperCase();
  const auth = String((o.headers || {}).Authorization || '');
  if (u.pathname === '/auth/v1/user') { const e = auth.replace(/^Bearer tok-/, ''); return /@/.test(e) ? res(200, { id: 'id-' + e, email: e }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_staff') { const e = decodeURIComponent(u.searchParams.get('email') || '').replace(/^eq\./, ''); const r = STAFF[e]; return res(200, r ? [Object.assign({ email: e, name: 'N ' + e, active: true }, r)] : []); }
  if (u.pathname === '/rest/v1/gc_payroll_bank') {
    if (!TABLE) return res(404, { code: '42P01', message: 'relation does not exist' });
    if (m === 'POST') { const b = JSON.parse(o.body); TABLE[b.key] = b.value; WRITES.push({ table: 'gc_payroll_bank', body: o.body }); return res(201, []); }
    const key = decodeURIComponent(u.searchParams.get('key') || '');
    let rows = Object.keys(TABLE).map(k => ({ key: k, value: JSON.parse(JSON.stringify(TABLE[k])) }));
    if (key.startsWith('eq.')) rows = rows.filter(r => r.key === key.slice(3));
    else if (key.startsWith('like.')) rows = rows.filter(r => r.key.startsWith(key.slice(5).replace(/\*$/, '')));
    if (u.searchParams.get('limit')) rows = rows.slice(0, 1);
    return res(200, rows);
  }
  if (u.pathname === '/rest/v1/gc_kv') { if (m === 'POST') { WRITES.push({ table: 'gc_kv', body: o.body }); } return res(200, []); }
  return res(404, {});
};
const ADP = require(FN + '/adp.js');
const ev = (who, body) => ({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://crm.grayco-cs.com' }, who ? { authorization: 'Bearer tok-' + who } : {}), body: JSON.stringify(body) });
async function call(who, body){ const r = await ADP.handler(ev(who, body)); return { code: r.statusCode, body: JSON.parse(r.body || '{}'), raw: r.body }; }
const SAVE = { op: 'bankSave', empKey: 'U-crew1', name: 'Crew Demo', bankName: 'Demo Bank', routing: ROUT, account: ACCT, type: 'checking', splitMode: 'full' };

out('A. refuses without the server set up');
let r = await call('admin@grayco-cs.com', SAVE);
ok(r.code === 503 && /isn't set up for bank info yet/.test(r.body.error) && r.body.missing.includes('PAYROLL_ENC_KEY'), 'no PAYROLL_ENC_KEY → refused, says so', r.body);
ok(!WRITES.length, '…and nothing was written anywhere (no fallback store)');
process.env.PAYROLL_ENC_KEY = 'short';
r = await call('admin@grayco-cs.com', SAVE);
ok(r.code === 503, 'a key that is too short counts as not set');
process.env.PAYROLL_ENC_KEY = crypto.randomBytes(32).toString('base64');
r = await call('admin@grayco-cs.com', SAVE);
ok(r.code === 503 && /docs\/adp-direct-deposit\.sql/.test(r.body.error) && !WRITES.length, 'key set but the table not made → refused, nothing written', r.body);
const svc = process.env.SUPABASE_SERVICE_KEY; TABLE = {};
delete process.env.SUPABASE_SERVICE_KEY;
r = await call('admin@grayco-cs.com', SAVE);
ok(r.code >= 500 && !WRITES.length, 'no service key → refused', r);
process.env.SUPABASE_SERVICE_KEY = svc;
r = await call('pm@grayco-cs.com', { op: 'status' });
ok(r.code === 200 && r.body.bank.ready === true && r.body.canPayroll === false && r.body.canReveal === false && r.body.selfService === false, 'status: ready now; a PM is not payroll; no employee self-service', r.body);

out('B. role gate');
r = await call(null, SAVE); ok(r.code === 401, 'no sign-in → 401');
r = await call('outsider@example.com', SAVE); ok(r.code === 403, 'not on the staff list → 403');
r = await call('pm@grayco-cs.com', SAVE); ok(r.code === 403 && !Object.keys(TABLE).length, 'a PM cannot save', r.body);
r = await call('mm@grayco-cs.com', { op: 'bankList' }); ok(r.code === 403, 'marketing cannot list');
r = await call('pm@grayco-cs.com', { op: 'bankList' }); ok(r.code === 403, 'a PM cannot list');
r = await call('office@grayco-cs.com', SAVE);
ok(r.code === 200 && r.body.account.acctMasked === '••••4321', 'the office (gc_staff.payroll) enters it; the answer is masked', r.body);
ok(!r.raw.includes(ACCT) && !r.raw.includes(ROUT), '…the answer never carries the numbers');
r = await call('office@grayco-cs.com', { op: 'bankReveal', empKey: 'U-crew1' });
ok(r.code === 403 && !r.raw.includes(ACCT), 'the office cannot reveal the full numbers (admin / owner only)');
r = await call('office@grayco-cs.com', { op: 'bankExport', empKeys: ['U-crew1'] });
ok(r.code === 403, 'the office cannot export bank numbers');
r = await call('admin@grayco-cs.com', { op: 'bankSave', empKey: 'U-crew2', name: 'Crew Two', bankName: 'Other Bank', routing: '123456789', account: ACCT2, type: 'savings' });
ok(r.code === 400 && /routing/.test(r.body.error), 'a routing number that fails the bank checksum is refused');
r = await call('admin@grayco-cs.com', { op: 'bankSave', empKey: 'U-crew2', name: 'Crew Two', bankName: 'Other Bank', routing: ROUT2, account: ACCT2, type: 'savings', splitMode: 'percent', splitValue: 150 });
ok(r.code === 400, 'a split over 100% is refused');
r = await call('owner@grayco-cs.com', { op: 'bankSave', empKey: 'U-crew2', name: 'Crew Two', bankName: 'Other Bank', routing: ROUT2, account: ACCT2, type: 'savings', splitMode: 'amount', splitValue: 200 });
ok(r.code === 200 && r.body.account.type === 'savings' && r.body.account.split.mode === 'amount' && r.body.account.split.value === 200, 'an owner (role owner, no name in code) saves; split amount kept');

out('C. encryption at rest, masked output');
const stored = JSON.stringify(TABLE);
ok(!stored.includes(ACCT) && !stored.includes(ROUT) && !stored.includes(ACCT2) && !stored.includes(ROUT2), 'the table never holds a full account or routing number');
ok(TABLE['acct:U-crew1'].enc.alg === 'AES-256-GCM' && TABLE['acct:U-crew1'].enc.iv && TABLE['acct:U-crew1'].enc.tag, 'AES-256-GCM with an IV and an auth tag');
ok(!WRITES.some(w => w.table === 'gc_kv'), 'nothing went to gc_kv');
r = await call('office@grayco-cs.com', { op: 'bankList' });
ok(r.code === 200 && r.body.accounts.length === 2 && r.body.accounts.every(a => /^••••\d{4}$/.test(a.acctMasked) && /^••••\d{4}$/.test(a.routingMasked)) && !r.raw.includes(ACCT) && !r.raw.includes(ROUT), 'list: masked only', r.body.accounts && r.body.accounts.map(a => a.acctMasked));
r = await call('admin@grayco-cs.com', { op: 'bankReveal', empKey: 'U-crew1' });
ok(r.code === 200 && r.body.account === ACCT && r.body.routing === ROUT, 'round trip: an admin reveals the exact numbers');
const C = ADP._core, k1 = C.encKey();
const e1 = C.encrypt({ routing: ROUT, account: ACCT }, k1), e2 = C.encrypt({ routing: ROUT, account: ACCT }, k1);
ok(e1.ct !== e2.ct && e1.iv !== e2.iv, 'each save uses a fresh IV (the same number never encrypts the same way twice)');
const bad = Object.assign({}, e1, { ct: Buffer.from('x' + Buffer.from(e1.ct, 'base64').toString('latin1').slice(1), 'latin1').toString('base64') });
let threw = false; try { C.decrypt(bad, k1); } catch (e) { threw = true; } ok(threw, 'a changed ciphertext is refused (GCM tag)');
const keep = process.env.PAYROLL_ENC_KEY; process.env.PAYROLL_ENC_KEY = crypto.randomBytes(32).toString('hex');
r = await call('admin@grayco-cs.com', { op: 'bankReveal', empKey: 'U-crew1' });
ok(r.code === 500 && /different PAYROLL_ENC_KEY/.test(r.body.error) && !r.raw.includes(ACCT), 'a different key cannot read it — and says why');
process.env.PAYROLL_ENC_KEY = 'a long made-up pass-phrase for the test only, not a real one';
ok(C.encKey() && C.encKey().length === 32, 'a 32+ character pass-phrase works as the key (derived with scrypt)');
process.env.PAYROLL_ENC_KEY = keep;

out('D. audit log + archive');
r = await call('office@grayco-cs.com', { op: 'bankSave', empKey: 'U-crew1', name: 'Crew Demo', bankName: 'Demo Bank 2', routing: '', account: '', type: 'checking', splitMode: 'full' });
ok(r.code === 200 && r.body.account.acctMasked === '••••4321' && r.body.account.versions === 2, 'a change without new numbers keeps the encrypted ones; the old version is archived');
ok(TABLE['acct:U-crew1'].history.length === 1 && TABLE['acct:U-crew1'].history[0].enc, '…the archived version is kept (still encrypted), never deleted');
r = await call('admin@grayco-cs.com', { op: 'bankExport', empKeys: ['U-crew1', 'U-crew2'] });
ok(r.code === 200 && r.body.accounts.length === 2 && r.body.accounts[1].account === ACCT2, 'admin export: full numbers for the file');
r = await call('office@grayco-cs.com', { op: 'audit' });
const log = r.body.log || [], acts = log.map(x => x.action).sort().join(',');
ok(r.code === 200 && acts === 'add,add,change,export,export,reveal', 'every add / change / reveal / export is logged', acts);
ok(log.every(x => x.by && x.at && /^\d{4}$/.test(x.acctLast4)), 'each entry: who, when, last 4');
ok(!JSON.stringify(log).includes(ACCT) && !JSON.stringify(log).includes(ROUT) && !JSON.stringify(log).includes(ACCT2), 'the log never holds a full number');
ok(log.some(x => x.action === 'reveal' && x.by === 'admin@grayco-cs.com'), 'the reveal names who did it');
ok(!LOGS.some(l => l.includes(ACCT) || l.includes(ROUT) || l.includes(ACCT2)), 'no bank number in any server log line');

out('E. ADP API');
r = await call('admin@grayco-cs.com', { op: 'apiTest' });
ok(r.code === 409 && r.body.error === 'ADP not connected yet — use the export file.' && r.body.missing.length === 4, 'no ADP_* variables → "ADP not connected yet — use the export file"', r.body);
r = await call('office@grayco-cs.com', { op: 'apiSubmit' }); ok(r.code === 403, 'only an admin / owner sends to ADP');
r = await call('office@grayco-cs.com', { op: 'status' }); ok(r.body.api.connected === false && r.body.api.message === 'ADP not connected yet — use the export file.', 'status says not connected');
Object.assign(process.env, { ADP_CLIENT_ID: 'cid-test', ADP_CLIENT_SECRET: 'sec-test', ADP_CERT: 'cert-test', ADP_KEY: 'key-test' });
const SENT = [];
ADP._D.https = { request(opt, cb){ const req = { _b: '', on(){ return req; }, write(b){ req._b += b; }, end(){ SENT.push({ host: opt.hostname, path: opt.path, cert: !!opt.cert, key: !!opt.key, body: req._b });
  const resp = { statusCode: 200, on(ev, f){ if (ev === 'data') f(JSON.stringify({ access_token: 'at-test' })); if (ev === 'end') f(); return resp; } }; cb(resp); }, destroy(){} }; return req; } };
r = await call('admin@grayco-cs.com', { op: 'apiTest' });
ok(r.code === 200 && SENT[0].host === 'accounts.adp.com' && SENT[0].cert && SENT[0].key, 'connected: the token request goes to ADP over mutual TLS (certificate + key from env)', SENT[0]);
['ADP_CLIENT_ID', 'ADP_CLIENT_SECRET', 'ADP_CERT', 'ADP_KEY'].forEach(k => delete process.env[k]);
const src = fs.readFileSync(FN + '/adp.js', 'utf8');
ok(/process\.env\.ADP_CLIENT_ID/.test(src) && /process\.env\.ADP_CERT/.test(src) && !/-----BEGIN [A-Z ]*KEY-----[A-Za-z0-9+/]/.test(src) && !/eyJ[A-Za-z0-9_-]{20,}/.test(src), 'adp.js reads credentials only from env — no key or token in the file');

out('F. the ADP file + the sub check run (tools/adppay_block.js core)');
const A = require(BUILD + '/tools/adppay_block.js');
const cfg = A.cfgOf({ adp: { coCode: 'GC1', anchorPayDate: '2026-12-11', fileNos: { 'U-crew1': '000101', 'U-crew2': '000102' } } });
ok(cfg.freq === 'biweekly' && cfg.includeBank === false, 'defaults: every 2 weeks, bank info left out');
const per = A.periodFor(cfg, '2026-12-11');
ok(per.start === '2026-11-23' && per.end === '2026-12-06' && per.payDate === '2026-12-11', '14-day period ending 5 days before the pay date', per);
ok(A.payDateOnOrAfter(cfg, '2026-12-12') === '2026-12-25' && A.payDateOnOrAfter(cfg, '2026-12-11') === '2026-12-11', 'pay dates every 2 weeks from the anchor');
ok(A.canMove('draft', 'ready') && A.canMove('ready', 'sent') && A.canMove('sent', 'paid') && !A.canMove('draft', 'paid') && A.canMove('ready', 'draft') && !A.canMove('paid', 'sent', false) && A.canMove('paid', 'sent', true), 'Draft → Ready → Sent → Paid; only an admin reopens');
const L1 = { payType: 'hourly', hours: 72, otHours: 6.5, emHours: 0, rate: 25, grossParts: [{ label: 'Regular hours', amount: 1800 }], pmBonus: 0, trace: [] };
const L2 = { payType: 'commission', hours: 0, otHours: 0, grossParts: [{ label: 'Commission', amount: 2450.5 }], pmBonus: 500, trace: [] };
const L3 = { payType: 'hourly', hours: 0, otHours: 0, rate: 22, grossParts: [], trace: [] };
const L4 = { payType: 'contractor_1099', taxType: '1099', grossParts: [{ label: '1099 pay', amount: 900 }], trace: [] };
const rows = [A.rowFromLine({ userId: 'U-crew1', name: 'Crew Demo' }, L1, cfg), A.rowFromLine({ userId: 'U-crew2', name: 'Pat Demo PM' }, L2, cfg),
  A.rowFromLine({ userId: 'U-crew3', name: 'No Hours Demo' }, L3, cfg), A.rowFromLine({ userId: 'U-c4', name: 'Contract Demo' }, L4, cfg)];
rows[1].reimbursement = 42.1;
ok(rows[0].regHours === 72 && rows[0].otHours === 6.5 && rows[1].commission === 2450.5 && rows[1].bonus === 500, 'rows from the CRM payroll lines');
ok(A.flagsFor(rows[2]).join('|') === 'No time-clock hours this period|No ADP file #' && rows[2].regHours === 0, 'missing hours are a FLAG, never a made-up number');
ok(!rows[3].include && /1099/.test(rows[3].why), 'a 1099 contractor is left off the ADP file');
ok(A.openFlags(rows).length === 1, 'flags are open until fixed'); rows[2].notes = 'on leave'; ok(A.openFlags(rows).length === 0, '…or explained with a note');
const merged = A.mergeRows([Object.assign({}, rows[0], { regHours: 70 })], [Object.assign({}, rows[0], { regHours: 74, edit: { regHours: true }, notes: 'fixed a missed punch' })]);
ok(merged[0].regHours === 74 && merged[0].notes === 'fixed a missed punch', 'pulling again keeps what the office typed');
const SUBINV = { id: 'I1', type: 'sub', sub: 'Demo Roofing Sub LLC', amt: 3100, status: 'approved', recvDate: '2026-12-02' };
const t = A.exportTable(cfg, Object.assign({}, per, { rows: rows.concat([Object.assign({ key: 'SUB', name: SUBINV.sub, include: true, isSub: true, fileNo: '9' })]) }), null);
ok(t.rows[0].slice(0, 7).join('|') === 'Co Code|Batch ID|File #|Reg Hours|O/T Hours|Earnings 3 Code|Earnings 3 Amount', 'ADP pay-data layout header', t.rows[0]);
ok(t.rows[1].join('|') === 'GC1|GC1211|000101|72.00|6.50||||||', 'hours line', t.rows[1]);
ok(t.rows[2].join('|') === 'GC1|GC1211|000102|||C|2450.50|B|500.00|R|42.10', 'commission / bonus / reimbursement in Earnings 3/4/5 with the admin codes', t.rows[2]);
ok(!t.csv.includes('Demo Roofing') && !t.csv.includes('Contract Demo') && t.rows.length === 4, 'no sub and no 1099 contractor in the ADP file');
ok(!/Routing|Account #/.test(t.csv), 'bank columns are left out by default');
const tb = A.exportTable(cfg, Object.assign({}, per, { rows: rows }), { 'U-crew1': { bankName: 'Demo Bank', routing: ROUT, account: ACCT, type: 'checking', split: { mode: 'full' } } });
ok(tb.rows[0].includes('Routing #') && tb.rows[1].includes(ACCT), 'bank columns only when an admin turns them on');
ok(A.csvCell('=HYPERLINK("x")') === '"\'=HYPERLINK(""x"")"', 'a formula in a name can never run in a spreadsheet');
ok(t.fileName === 'PRGC1EPI.csv', 'the file name ADP expects (editable)', t.fileName);

/* patch PAYREL (owner 12/28): the paydays are the 1st and the 15th (here Dec 31, Jan 15, Feb 1) */
(await import('./lib/subpay_node.mjs')).nodeSubPay(BUILD);
const crs = A.crsOf({ cutoffDay: 3, payDay: 5, weeksAfter: 0 });
ok(A.weeklyPayDate('2027-01-13', crs) === '2027-01-15', 'entered Wednesday 1/13 → paid Friday 1/15');
ok(A.weeklyPayDate('2027-01-14', crs) === '2027-02-01' && A.weeklyPayDate('2026-12-30', crs) === '2026-12-31', 'entered Thursday 1/14 → the next payday, Monday 2/1; Wednesday 12/30 → Thursday 12/31 (1/1 is a holiday)');
const INV = [Object.assign({}, SUBINV, { id: 'W', recvDate: '2026-12-02' }), Object.assign({}, SUBINV, { id: 'T', recvDate: '2026-12-03' }),
  { id: 'B', type: 'sub', sub: 'Biweekly Demo Sub', amt: 800, status: 'approved', recvDate: '2026-12-02', payTerms: 'nextpayroll' },
  { id: 'M', type: 'sub', sub: 'Manual Demo Sub', amt: 50, status: 'approved', recvDate: '2026-12-01', payTerms: 'manual' },
  { id: 'N', type: 'sub', sub: 'Net Demo Supply', amt: 75, status: 'approved', recvDate: '2026-11-05', payTerms: 'net30', payDate: '2026-12-31' },
  { id: 'U', type: 'sub', sub: 'Demo Roofing Sub LLC', amt: 10, status: 'pending', recvDate: '2026-12-01' }];
let run = A.subRun('2026-12-24', INV, crs, cfg, '2026-12-01');
ok(!run.lines.length && run.later.length === 5, 'Thursday 12/24 is no payday any more: nothing is paid, every bill is on the later list', run);
run = A.subRun('2026-12-31', INV, crs, cfg, '2026-12-01');
ok(run.held.map(x => x.id).join() === 'U' && run.held[0].waits && run.held[0].pm && run.manual.map(x => x.id).join() === 'M', 'unapproved stands apart with who has to say yes; a manual sub is never in a run', run);
ok(run.lines.map(x => x.id).sort().join() === 'B,N,T,W', 'the 12/31 payday: both invoices, the "same as payroll" sub, and a Net 30 bill on its own date', run.lines.map(x => x.id));
ok(A.subRunDate(INV[2], crs, cfg, '2026-12-01') === '2026-12-31', 'a "same as payroll" sub is paid on the payroll pay date');
ok(A.schedOfTerms('') === 'weekly' && A.schedOfTerms('friday') === 'weekly' && A.schedOfTerms('nextpayroll') === 'payroll' && A.schedOfTerms('manual') === 'manual' && A.schedOfTerms('net30') === 'terms', 'schedules ride on the existing sub pay terms; a new sub (no terms) is weekly');

out((fail ? 'FAILED ' : 'OK ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
