// test_MONEYINTAKE_fn.mjs [worktree] — netlify/functions/money-intake.js, the money door (coverage audit: no test before).
// The REAL handler in node; Supabase REST is an in-memory fake (gc_pending_money rows), nothing leaves this computer.
// Made-up keys, made-up companies, made-up amounts.
//   1. a missing / wrong / one-character-off key is refused and nothing is stored; no MONEY_KEY_* at all → 503
//   2. each MONEY_KEY_<NAME> maps to its own source ("Quickbooks", "Acme Bank", "Stripe"); a body cannot claim another source
//   3. everything goes to the review queue only (gc_pending_money, review 'pending') — nothing written to gc_kv / a job / an invoice
//   4. bad amounts: never stored as a number ("abc", "12abc", "1.2.3", NaN, Infinity) — flagged "missing amount" for a person
//   5. a re-send is "already have it"; database down → 503; the QuickBooks webhook signature; the ⚡ Automations switch; drain token
// Usage: node tools/tests/test_MONEYINTAKE_fn.mjs [worktree]
import { createRequire } from 'module';
import path from 'path';
import crypto from 'crypto';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const WT = path.resolve(process.argv[2] || path.join(HERE, '../..'));
const SRC = path.join(WT, 'netlify/functions');
Object.keys(process.env).filter(k => /^MONEY_KEY_/.test(k)).forEach(k => delete process.env[k]);
const KEYS = { MONEY_KEY_QUICKBOOKS: 'qbk_' + 'a'.repeat(28), MONEY_KEY_ACME_BANK: 'acme_' + 'b'.repeat(27), MONEY_KEY_STRIPE: 'str_' + 'c'.repeat(28) };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', QB_WEBHOOK_VERIFIER: 'qb-verifier-test-only', CRM_DRAIN_TOKEN: 'drain-test-only' }, KEYS);
['SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_KEY'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } }

/* ── the fake cloud ── */
const ROWS = [], CALLS = [];
let DOWN = false;
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  CALLS.push(m + ' ' + u.host + u.pathname);
  if (u.host !== 'sb.test') return J(404, {});
  if (DOWN) return J(503, { message: 'down' });
  if (u.pathname === '/rest/v1/gc_pending_money') {
    if (m === 'GET') {
      const fp = u.searchParams.get('fingerprint');
      if (fp) return J(200, ROWS.filter(r => 'eq.' + r.fingerprint === fp).map(r => ({ id: r.id })).slice(0, 1));
      return J(200, ROWS.map(r => ({ id: r.id, record: r.record, created_at: r.created_at })));
    }
    if (m === 'POST') { const b = JSON.parse(init.body); if (ROWS.some(r => r.fingerprint === b.fingerprint)) return J(409, {}); ROWS.push(Object.assign({ id: ROWS.length + 1, created_at: new Date().toISOString() }, b)); return J(201, null); }
    if (m === 'DELETE') { const ids = (u.searchParams.get('id') || '').replace(/^in\.\(|\)$/g, '').split(',').map(Number); for (let i = ROWS.length - 1; i >= 0; i--) if (ids.includes(ROWS[i].id)) ROWS.splice(i, 1); return J(200, null); }
  }
  return J(200, []);
};
require(path.join(SRC, '_lib/pause.js')).install();
const AUTO = require(path.join(SRC, '_lib/automations.js'));
let SW = {}; AUTO._t.setStore({ get: async k => k === AUTO.KEY ? SW : null, put: async () => true });
const MI = require(path.join(SRC, 'money-intake.js'));
const post = (body, hd, qs) => MI.handler({ httpMethod: 'POST', headers: hd || {}, queryStringParameters: qs || {}, body: typeof body === 'string' ? body : JSON.stringify(body) });
const out = r => { try { return JSON.parse(r.body); } catch (e) { return {}; } };
const writes = () => CALLS.filter(c => !/^GET /.test(c));
const rec = { type: 'payment', amount: '1,250.00', date: '2027-02-03', job: 'Sample Roof', ref: 'CHK-1001', memo: 'made-up test payment' };

(async () => {
  console.log('1. the key');
  {
    CALLS.length = 0;
    let r = await post(rec, {});
    ok(r.statusCode === 401 && !ROWS.length, 'no key → 401, nothing stored', out(r));
    r = await post(rec, { 'x-api-key': 'nope' });
    ok(r.statusCode === 401 && !ROWS.length, 'a wrong key → 401');
    const off1 = KEYS.MONEY_KEY_ACME_BANK.slice(0, -1) + 'x';
    r = await post(rec, { 'x-api-key': off1 });
    ok(r.statusCode === 401 && !ROWS.length, 'a key one character off → 401');
    r = await post(rec, { 'x-api-key': KEYS.MONEY_KEY_ACME_BANK + 'b' });
    ok(r.statusCode === 401 && !ROWS.length, 'a key one character longer → 401');
    r = await post(rec, { 'x-api-key': KEYS.MONEY_KEY_ACME_BANK.toUpperCase() });
    ok(r.statusCode === 401 && !ROWS.length, 'the key in other letter case → 401');
    r = await post(rec, { authorization: 'Bearer wrong-key' });
    ok(r.statusCode === 401 && !ROWS.length, 'a wrong Bearer key → 401');
    ok(!writes().length, 'a refused call wrote nothing at all', writes());
    const saved = {}; Object.keys(KEYS).forEach(k => { saved[k] = process.env[k]; delete process.env[k]; });
    r = await post(rec, { 'x-api-key': KEYS.MONEY_KEY_STRIPE });
    ok(r.statusCode === 503 && /No money keys/.test(out(r).error) && !ROWS.length, 'no MONEY_KEY_* set at all → 503 "No money keys are set up yet", nothing stored', out(r));
    process.env.MONEY_KEY_EMPTY = '';
    r = await post(rec, { 'x-api-key': '' });
    ok(r.statusCode === 503 && !ROWS.length, 'an EMPTY MONEY_KEY_ variable never matches an empty key');
    delete process.env.MONEY_KEY_EMPTY; Object.assign(process.env, saved);
    const ping = await MI.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { ping: '1' } });
    const pj = out(ping);
    ok(ping.statusCode === 200 && JSON.stringify(pj.sources.sort()) === JSON.stringify(['Acme Bank', 'Quickbooks', 'Stripe']) && !Object.values(KEYS).some(k => ping.body.indexOf(k) >= 0), '?ping=1 names the sources, never a key', pj);
  }

  console.log('2. each key → its own source');
  {
    const want = { MONEY_KEY_QUICKBOOKS: 'Quickbooks', MONEY_KEY_ACME_BANK: 'Acme Bank', MONEY_KEY_STRIPE: 'Stripe' };
    let i = 0;
    for (const k of Object.keys(want)) {
      const r = await post(Object.assign({}, rec, { ref: 'REF-' + (++i), source: 'Somebody Else', vendor: 'Made-up Supply' }), i === 2 ? { Authorization: 'Bearer ' + KEYS[k] } : { 'X-Api-Key': KEYS[k] });
      const row = ROWS[ROWS.length - 1] || {};
      ok(r.statusCode === 202 && out(r).source === want[k] && row.source === want[k] && row.record.source === want[k], k + ' → source "' + want[k] + '"' + (i === 2 ? ' (as a Bearer key)' : ''), { code: r.statusCode, o: out(r), src: row.source });
      ok(row.record.extra && row.record.extra.source === 'Somebody Else', '  the body\'s own "source" is kept as data (extra), never trusted as the sender', row.record.extra);
    }
  }

  console.log('3. the review queue only — nothing written to a job');
  {
    ok(ROWS.length === 3 && ROWS.every(r => r.record.review === 'pending'), 'every record waits for a person (review: pending)', ROWS.map(r => r.record.review));
    const w = writes();
    ok(w.length === 3 && w.every(c => c === 'POST sb.test/rest/v1/gc_pending_money'), 'the only writes were to gc_pending_money (no gc_kv, no projects / invs / payments)', w);
    ok(!CALLS.some(c => /gc_kv|projects|invs|payments|api\.resend|api\.twilio/.test(c)), 'nothing read or written in the CRM data, nothing e-mailed or texted', CALLS.filter(c => /gc_kv|resend|twilio/.test(c)));
  }

  console.log('4. amounts');
  {
    const key = { 'x-api-key': KEYS.MONEY_KEY_ACME_BANK };
    const cases = [['$1,234.50', 1234.5], ['1250', 1250], [99.95, 99.95], ['  42.10 ', 42.1],
      ['abc', null], ['12abc', null], ['1.2.3', null], ['5-', null], ['1e999', null], ['', null], [null, null], ['(500.00)', null], ['ten dollars', null], [Number.NaN, null]];
    let n = 0;
    for (const [amt, want] of cases) {
      const before = ROWS.length;
      const r = await post({ type: 'invoice', amount: amt, date: '2027-02-04', po: 'PO-' + (++n), ref: 'AMT-' + n }, key);
      const row = ROWS[ROWS.length - 1] || {}, got = row.record ? row.record.amount : 'none';
      if (want == null) ok(ROWS.length === before + 1 && got === null && row.record.missing.indexOf('amount') >= 0 && (out(r).incomplete || []).some(x => x.missing.indexOf('amount') >= 0),
        'amount ' + JSON.stringify(amt) + ' → not a number: kept for a person, flagged "amount" and told back to the sender (never a made-up number)', { got, o: out(r) });
      else ok(got === want && row.record.missing.indexOf('amount') < 0, 'amount ' + JSON.stringify(amt) + ' → ' + want, { got });
    }
    let r = await post('not json', key); ok(r.statusCode === 400, 'a body that is not JSON → 400');
    r = await post([], key); ok(r.statusCode === 400, 'an empty list → 400');
    const big = []; for (let i = 0; i < 201; i++) big.push({ amount: 1, date: '2027-02-04', ref: 'B' + i, job: 'x' });
    const b0 = ROWS.length; r = await post(big, key); ok(r.statusCode === 413 && ROWS.length === b0, '201 records → 413, none stored');
  }

  console.log('5. re-sends, a database outage, QuickBooks, the switch, the drain');
  {
    const key = { 'x-api-key': KEYS.MONEY_KEY_STRIPE };
    const n0 = ROWS.length;
    let r = await post(Object.assign({}, rec, { ref: 'DUP-1' }), key);
    let r2 = await post(Object.assign({}, rec, { ref: 'DUP-1' }), key);
    ok(r.statusCode === 202 && r2.statusCode === 200 && out(r2).repeats === 1 && ROWS.length === n0 + 1, 'the same reference twice → once in the queue, the second "already have it"', out(r2));
    r = await post({ amount: 10, date: '2027-02-05', job: 'Same Job' }, key); r2 = await post({ amount: '10.00', date: '2027-02-05', job: 'same job' }, key);
    ok(out(r2).repeats === 1 && ROWS.length === n0 + 2, 'no reference: the same amount + date + job is a repeat', out(r2));
    const otherKey = await post(Object.assign({}, rec, { ref: 'DUP-1' }), { 'x-api-key': KEYS.MONEY_KEY_ACME_BANK });
    ok(otherKey.statusCode === 202 && ROWS.length === n0 + 3, 'the same reference from ANOTHER source is its own record');
    DOWN = true;
    r = await post(Object.assign({}, rec, { ref: 'DOWN-1' }), key);
    DOWN = false;
    ok(r.statusCode === 503 && out(r).ok === false && !ROWS.some(x => x.record.ref === 'DOWN-1'), 'the database is down → 503 (the sender retries), not a cheerful 200', out(r));

    const qb = JSON.stringify({ eventNotifications: [{ realmId: '123', dataChangeEvent: { entities: [{ name: 'Payment', id: '55', operation: 'Create', lastUpdated: '2027-02-05T15:00:00Z' }, { name: 'Customer', id: '9', operation: 'Update' }] } }] });
    const n1 = ROWS.length;
    r = await post(qb, { 'intuit-signature': 'bad' }, { qb: '1' });
    ok(r.statusCode === 401 && ROWS.length === n1, 'QuickBooks webhook with a bad signature → 401, nothing stored');
    r = await post(qb, {}, { qb: '1' });
    ok(r.statusCode === 401 && ROWS.length === n1, 'QuickBooks webhook with no signature → 401');
    const sig = crypto.createHmac('sha256', process.env.QB_WEBHOOK_VERIFIER).update(qb, 'utf8').digest('base64');
    r = await post(qb, { 'intuit-signature': sig }, { qb: '1' });
    const qrow = ROWS[ROWS.length - 1] || {};
    /* patch POPAPER (QBRETIRE, owner 12/13): QuickBooks sync is retired — a verified Intuit event is answered 200 and NOT queued */
    ok(r.statusCode === 200 && out(r).queued === 0 && out(r).retired === true && ROWS.length === n1, 'a signed QuickBooks event → 200 "retired", nothing queued (QBRETIRE)', out(r));
    r = await post(qb.replace('"55"', '"56"'), { 'intuit-signature': sig }, { qb: '1' });
    ok(r.statusCode === 401 && ROWS.length === n1, 'a changed body with the old signature → 401');

    SW = { money_intake: false }; AUTO._t.reset();
    const n2 = ROWS.length;
    r = await post(Object.assign({}, rec, { ref: 'OFF-1' }), key);
    ok(r.statusCode === 503 && /paused/.test(out(r).error) && ROWS.length === n2, '⚡ Automations "Money intake" OFF → 503 retry later, nothing stored', out(r));
    SW = {}; AUTO._t.reset();

    r = await MI.handler({ httpMethod: 'GET', headers: { 'x-crm-token': 'nope' }, queryStringParameters: { drain: '1' } });
    ok(r.statusCode === 401 && ROWS.length === n2, 'drain with a wrong token → 401, the queue untouched');
    r = await MI.handler({ httpMethod: 'GET', headers: { 'x-api-key': KEYS.MONEY_KEY_STRIPE }, queryStringParameters: { drain: '1' } });
    ok(r.statusCode === 401 && ROWS.length === n2, 'drain with a sender\'s money key (not the CRM token) → 401');
    r = await MI.handler({ httpMethod: 'GET', headers: { 'x-crm-token': process.env.CRM_DRAIN_TOKEN }, queryStringParameters: { drain: '1' } });
    ok(r.statusCode === 200 && out(r).records.length === n2 && ROWS.length === 0, 'drain with the CRM token → every record handed over once, then removed', { n: out(r).records && out(r).records.length });
  }

  console.log('\nMONEYINTAKE: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
