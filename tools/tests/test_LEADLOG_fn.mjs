/* patch LEADLOG server tests: node tools/tests/test_LEADLOG_fn.mjs [worktree] — made-up leads, people and mail only.
   The road an e-mail takes onto a lead in production: Resend's email.received webhook → bid-inbox's slow half → readMail (Resend's
   receiving API) → processEvent → _lib/leadlog.js → the lead inbox's private table (gc_lead_inbox_kv "gc_leadlog__<lead>"), then
   lead-mail.js hands it to the lead window. Supabase and Resend are mocked at fetch(); nothing is sent or written anywhere real.
     1. the ✉️ E-mail button's Bcc copy (lead+<lead>@in.grayco-cs.com) from a GrayCo person → on the lead (subject, text without the
        quoted history, who, to); the log line has no address and no subject;
     2. the same e-mail again through the e-mail-history copy (mail@in) = one entry (Message-ID); the lead's reply → on the lead;
     3. a Bcc copy from outside GrayCo, or for no lead → not kept; no lead+ address at all (Resend hides the Bcc) → still matched to
        the lead by its e-mail address;
     4. lead-mail.js: staff only (no sign-in 401, a sub account 403), the lead's own entries + the Gmail index rows, one per Message-ID. */
import { createRequire } from 'module';
import assert from 'assert';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const FN = path.join(ROOT, 'netlify/functions');

let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }

const LEAD = { id: 'LEADIN-web1', name: 'Commercial bid inquiry — Demo Ladder LLC', client: 'Pat Demo', email: 'pat.demo@example.test', stage: 'New Lead', createdAt: '2026-12-01T15:00:00.000Z' };
const OTHER = { id: 'L_other', name: 'Other lead', email: 'someone.else@example.test', stage: 'New Lead' };
const TOK = 'leadin-web1', BCC = 'lead+' + TOK + '@in.grayco-cs.com';

function world(opt){
  opt = opt || {};
  const tables = { gc_kv: {}, gc_lead_inbox_kv: {} };
  const put = (T, k, v) => { tables[T][k] = { key: k, value: v, updated_at: new Date(Date.now() + Math.random()).toISOString() }; };
  put('gc_kv', 'leads', JSON.stringify([LEAD, OTHER])); put('gc_kv', 'projects', '[]'); put('gc_kv', 'customers', '[]');
  const res = (status, body, ct) => ({ ok: status >= 200 && status < 300, status, headers: { get: h => /content-type/i.test(h) ? (ct || 'application/json') : null },
    json: async () => (typeof body === 'string' ? JSON.parse(body) : body), text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    arrayBuffer: async () => { const b = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } });
  const full = Object.assign({ object: 'email', id: 'em-1', created_at: '2026-12-03T19:00:07.000Z', from: 'Wesley Demo <wdemo@grayco-cs.com>', to: [LEAD.email], cc: [], bcc: [], reply_to: [],
    subject: 'Commercial bid inquiry — Demo Ladder LLC', message_id: '<sent-1@mail.gmail.com>',
    text: 'Hi Pat,\n\nThanks for reaching out. Can we walk the building Friday at 10?\n\nWesley\n\nOn Mon, Dec 1, 2026 at 9:00 AM Pat Demo wrote:\n> We need a bid on the warehouse.\n',
    headers: { 'message-id': '<sent-1@mail.gmail.com>' }, attachments: [] }, opt.full || {});
  const fetchImpl = async (u, o) => {
    o = o || {}; const m = (o.method || 'GET').toUpperCase(); u = String(u);
    if (/api\.resend\.com\/emails\/receiving\/[^/]+\/attachments/.test(u)) return res(200, { object: 'list', data: [] });
    if (/api\.resend\.com\/emails\/receiving\//.test(u)) return res(200, full);
    if (/\/storage\/v1\/object\//.test(u)) return res(200, { Key: 'x' });
    const mm = /\/rest\/v1\/([a-z_]+)\?(.*)$/.exec(u) || /\/rest\/v1\/([a-z_]+)$/.exec(u);
    if (mm) {
      const T = mm[1], q = new URLSearchParams(mm[2] || '');
      if (!tables[T]) return m === 'GET' ? res(200, []) : res(201, '');
      if (m === 'GET') {
        const k = q.get('key') || '';
        if (/^eq\./.test(k)) { const r = tables[T][decodeURIComponent(k.slice(3))]; return res(200, r ? [r] : []); }
        if (/^in\./.test(k)) { const ks = k.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return res(200, ks.map(x => tables[T][x]).filter(Boolean)); }
        return res(200, Object.values(tables[T]).slice(0, 1));
      }
      if (m === 'POST') { const b = JSON.parse(o.body); put(T, b.key, b.value); return res(201, ''); }
      if (m === 'PATCH') { const k = decodeURIComponent((q.get('key') || '').slice(3)), at = decodeURIComponent((q.get('updated_at') || '').slice(3)); const r = tables[T][k]; if (!r || r.updated_at !== at) return res(200, []); const b = JSON.parse(o.body); put(T, k, b.value); return res(200, [tables[T][k]]); }
    }
    return res(404, 'no route');
  };
  return { tables, full, fetchImpl, kv: (k, T) => { const r = tables[T || 'gc_lead_inbox_kv'][k]; if (!r) return null; return typeof r.value === 'string' ? JSON.parse(r.value) : r.value; } };
}
process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test'; process.env.RESEND_API_KEY = 're_test';
process.env.BID_INBOUND_SECRET = 'handoff-test-secret';
delete process.env.ANTHROPIC_API_KEY;
const BI = require(FN + '/bid-inbox.js');
const LLm = require(FN + '/_lib/leadlog.js');
function hook(W, data){
  return { type: 'email.received', created_at: '2026-12-03T19:00:08.000Z', data: Object.assign({ email_id: W.full.id, created_at: W.full.created_at, from: W.full.from, to: [LEAD.email], cc: [], bcc: [BCC], message_id: W.full.message_id, subject: W.full.subject, attachments: [] }, data || {}) };
}
async function background(W, evt){
  const raw = JSON.stringify(evt), ts = String(Date.now());
  const of = globalThis.fetch; globalThis.fetch = W.fetchImpl;
  const logs = []; const ol = console.log, oe = console.error, ow = console.warn;
  console.log = (...a) => logs.push(a.join(' ')); console.error = (...a) => logs.push(a.join(' ')); console.warn = (...a) => logs.push(a.join(' '));
  let r;
  try { BI._test.resetKvTable(); r = await BI.backgroundHandler({ httpMethod: 'POST', headers: { 'x-bid-ts': ts, 'x-bid-handoff': BI._test.handoffSig(ts, raw) }, body: raw }); }
  finally { globalThis.fetch = of; console.log = ol; console.error = oe; console.warn = ow; }
  return { status: r.statusCode, body: JSON.parse(r.body || '{}'), logs };
}

console.log('LEADLOG (server)');
await t('the lead\'s copy address: lead+<lead id, lower case>@in.grayco-cs.com, read back from the recipients', () => {
  assert.strictEqual(LLm.address('LEADIN-web1'), BCC);
  assert.strictEqual(LLm.tokIn(['pat.demo@example.test', 'Lead <' + BCC + '>']), TOK);
  assert.strictEqual(LLm.tokIn(['mail@in.grayco-cs.com', 'bids@in.grayco-cs.com']), '');
});
let W = world();
await t('1. the ✉️ E-mail Bcc copy from a GrayCo person lands on the lead (subject, text without the quoted part, who, to)', async () => {
  const r = await background(W, hook(W));
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.inbox, 'leadlog', JSON.stringify(r.body)); assert.strictEqual(r.body.stored, true, JSON.stringify(r.body));
  const list = W.kv('gc_leadlog__' + TOK); assert.strictEqual(list.length, 1);
  const e = list[0];
  assert.strictEqual(e.dir, 'out'); assert.strictEqual(e.via, 'bcc'); assert.strictEqual(e.subject, 'Commercial bid inquiry — Demo Ladder LLC');
  assert.match(e.text, /walk the building Friday at 10/); assert.doesNotMatch(e.text, /We need a bid on the warehouse/, 'the quoted history comes off');
  assert.strictEqual(e.from.name, 'Wesley Demo'); assert.deepStrictEqual(e.to, [LEAD.email]); assert.strictEqual(e.at, '2026-12-03T19:00:07.000Z');
  assert.strictEqual(W.kv('gc_leadlog__' + TOK, 'gc_kv'), null, 'never in gc_kv (browsers read that)');
  const line = r.logs.filter(x => /^\[bid-inbox\]/.test(x)).join('\n');
  assert.ok(line, 'one log line'); assert.doesNotMatch(line, /@|Ladder|walk the building/, 'no address, subject or body in the log: ' + line);
});
await t('2a. the same e-mail through the e-mail-history copy (mail@in) is kept once (Message-ID)', async () => {
  const r = await background(W, hook(W, { to: ['mail@in.grayco-cs.com'], bcc: [] }));
  assert.strictEqual(r.body.inbox, 'history', JSON.stringify(r.body));
  assert.strictEqual(W.kv('gc_leadlog__' + TOK).length, 1);
  assert.doesNotMatch(r.logs.join('\n'), /pat\.demo|example\.test/, 'the lead\'s address is not in the log');
});
await t('2b. the lead\'s reply (the history copy) lands on the lead as an e-mail FROM the lead', async () => {
  Object.assign(W.full, { id: 'em-2', from: 'Pat Demo <' + LEAD.email + '>', to: ['wdemo@grayco-cs.com'], subject: 'Re: Commercial bid inquiry — Demo Ladder LLC', message_id: '<reply-1@example.test>',
    created_at: '2026-12-03T20:15:00.000Z', text: 'Friday at 10 works. Gate code 1234.\n\nOn Wed, Dec 3, 2026 Wesley Demo wrote:\n> Can we walk the building Friday at 10?', headers: { 'message-id': '<reply-1@example.test>', 'x-grayco-journal': '1' } });
  const r = await background(W, hook(W, { email_id: 'em-2', from: W.full.from, to: ['mail@in.grayco-cs.com'], bcc: [], subject: W.full.subject, message_id: W.full.message_id }));
  assert.strictEqual(r.body.inbox, 'history'); assert.ok(r.body.leadlog && r.body.leadlog.stored, JSON.stringify(r.body));
  const list = W.kv('gc_leadlog__' + TOK); assert.strictEqual(list.length, 2);
  const e = list.find(x => x.dir === 'in'); assert.ok(e); assert.strictEqual(e.from.email, LEAD.email); assert.match(e.text, /Gate code 1234/); assert.doesNotMatch(e.text, /Can we walk/);
  assert.strictEqual(W.kv('gc_leadlog__l_other'), null, 'not on another lead');
});
await t('3a. a Bcc copy from outside GrayCo is not kept on the lead', async () => {
  const W2 = world({ full: { from: 'Spoof <spoof@example.test>', message_id: '<spoof@x>', headers: { 'message-id': '<spoof@x>' } } });
  const r = await background(W2, hook(W2));
  assert.strictEqual(r.body.inbox, 'leadlog'); assert.strictEqual(r.body.stored, false); assert.strictEqual(W2.kv('gc_leadlog__' + TOK), null);
});
await t('3b. a copy address for no lead → not kept', async () => {
  const W2 = world();
  const r = await background(W2, hook(W2, { bcc: ['lead+nobody-here@in.grayco-cs.com'] }));
  assert.strictEqual(r.body.inbox, 'leadlog'); assert.strictEqual(r.body.stored, false); assert.strictEqual(W2.kv('gc_leadlog__nobody-here'), null);
});
await t('3c. Resend does not show the Bcc address: the copy is still matched to the lead by its e-mail address', async () => {
  const W2 = world();
  const r = await background(W2, hook(W2, { bcc: [] }));
  assert.strictEqual(r.body.inbox, 'history', JSON.stringify(r.body)); assert.ok(r.body.leadlog && r.body.leadlog.stored, JSON.stringify(r.body));
  const list = W2.kv('gc_leadlog__' + TOK); assert.strictEqual(list.length, 1); assert.strictEqual(list[0].dir, 'out');
});
await t('3d. an automatic reply to / from the lead is not kept', async () => {
  const W2 = world({ full: { from: 'Pat Demo <' + LEAD.email + '>', to: ['wdemo@grayco-cs.com'], subject: 'Automatic reply: out of office', message_id: '<ooo@x>', headers: { 'message-id': '<ooo@x>', 'auto-submitted': 'auto-replied' } } });
  const r = await background(W2, hook(W2, { to: ['mail@in.grayco-cs.com'], bcc: [] }));
  assert.ok(!(r.body.leadlog && r.body.leadlog.stored)); assert.strictEqual(W2.kv('gc_leadlog__' + TOK), null);
});

/* lead-mail.js */
const LM = require(FN + '/lead-mail.js');
let gmAsks = 0;
async function lm(W, who, qs, rows){
  const of = globalThis.fetch; globalThis.fetch = W.fetchImpl;
  LM._auth = async () => who; LM._gmailRows = async () => { gmAsks++; return rows === null ? null : (rows || []); };
  try { BI._test.resetKvTable(); const r = await LM.handler({ httpMethod: 'GET', headers: { origin: 'https://crm.grayco-cs.com' }, queryStringParameters: qs }); return { status: r.statusCode, body: JSON.parse(r.body) }; }
  finally { globalThis.fetch = of; }
}
await t('4a. lead-mail: no sign-in → 401; a sub account → 403', async () => {
  let r = await lm(W, { ok: false, code: 401, error: 'Sign in' }, { lead: LEAD.id }); assert.strictEqual(r.status, 401);
  r = await lm(W, { ok: true, email: 'sub@example.test', role: 'sub' }, { lead: LEAD.id }); assert.strictEqual(r.status, 403);
  r = await lm(W, { ok: true, email: 'wdemo@grayco-cs.com', role: 'staff' }, {}); assert.strictEqual(r.status, 400);
});
await t('4a1. LEADLINK: the one lead of a text link: admins, office and estimators any; a PM only a lead he is on; no money in it', async () => {
  for (const role of ['admin', 'office', 'estimator']) { const r = await lm(W, { ok: true, email: 'any@grayco-cs.com', name: 'Any', role }, { peek: LEAD.id }); assert.strictEqual(r.status, 200, role); assert.strictEqual(r.body.lead.id, LEAD.id); assert.ok(!/amount|price|budget|value/i.test(Object.keys(r.body.lead).join())); }
  let r = await lm(W, { ok: true, email: 'other@grayco-cs.com', name: 'Other', role: 'pm' }, { peek: LEAD.id }); assert.strictEqual(r.status, 404);
  r = await lm(W, { ok: true, email: 'sub@example.test', role: 'sub' }, { peek: LEAD.id }); assert.strictEqual(r.status, 403);
  r = await lm(W, { ok: true, email: 'a@grayco-cs.com', role: 'admin' }, { peek: 'nope' }); assert.strictEqual(r.status, 404);
});
await t('4a2. OWNERDEC: every staff role sees the e-mail logged on a lead; customers and subs never do', async () => {
  for (const role of ['admin', 'office', 'pm', 'estimator', 'field', 'staff']) {
    const r = await lm(W, { ok: true, email: 'x@grayco-cs.com', role, admin: role === 'admin', office: role === 'office' }, { lead: LEAD.id }, null);   /* null: Gmail not set up, so 4b still looks once */
    assert.strictEqual(r.status, 200, role + ' ' + JSON.stringify(r.body)); assert.ok(Array.isArray(r.body.entries), role);
  }
  for (const role of ['customer', 'client', 'portal', 'sub', 'subcontractor', 'vendor']) {
    const r = await lm(W, { ok: true, email: 'outside@example.test', role }, { lead: LEAD.id }, null);
    assert.strictEqual(r.status, 403, role); assert.ok(!r.body.entries, role);
  }
});
await t('4b. lead-mail: staff get the lead\'s e-mail, newest first, plus the Gmail index rows (one per Message-ID)', async () => {
  const rows = [
    { id: 'g1', mid: '<sent-1@mail.gmail.com>', mailbox: 'wdemo@grayco-cs.com', at: '2026-12-03T19:00:07.000Z', from: 'wdemo@grayco-cs.com', to: [LEAD.email], subject: 'Commercial bid inquiry — Demo Ladder LLC', snippet: 'Hi Pat', dir: 'out', lead: LEAD.id },
    { id: 'g2', mid: '<older@example.test>', mailbox: 'wdemo@grayco-cs.com', at: '2026-12-02T14:00:00.000Z', from: LEAD.email, fromName: 'Pat Demo', to: ['wdemo@grayco-cs.com'], subject: 'Bid request', snippet: 'Please quote the warehouse roof', dir: 'in' }];
  assert.strictEqual(LLm.rowsFor(LEAD, rows).length, 2); assert.strictEqual(LLm.rowsFor(OTHER, rows).length, 0);
  const r = await lm(W, { ok: true, email: 'wdemo@grayco-cs.com', role: 'pm', name: 'Wesley Demo' }, { lead: LEAD.id }, rows);
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.address, BCC);
  const e = r.body.entries; assert.strictEqual(e.length, 3, JSON.stringify(e.map(x => x.id)));
  assert.deepStrictEqual(e.map(x => x.dir), ['in', 'out', 'in']); assert.strictEqual(e[1].via, 'bcc', 'the full copy wins over the Gmail row of the same e-mail');
  assert.strictEqual(e[2].via, 'gmail'); assert.strictEqual(e[2].snippet, true);
  const n0 = gmAsks; const r2 = await lm(W, { ok: true, email: 'wdemo@grayco-cs.com', role: 'pm' }, { lead: LEAD.id }, rows);
  assert.strictEqual(gmAsks, n0, 'the older Gmail index is looked through once per lead'); assert.strictEqual(r2.body.entries.length, 3);
});
await t('4c. Gmail not set up → nothing looked through, and it looks again once it is', async () => {
  const W2 = world(); const n0 = gmAsks;
  await lm(W2, { ok: true, email: 'wdemo@grayco-cs.com', role: 'staff' }, { lead: OTHER.id }, null);
  await lm(W2, { ok: true, email: 'wdemo@grayco-cs.com', role: 'staff' }, { lead: OTHER.id }, null);
  assert.strictEqual(gmAsks, n0 + 2);
});
await t('5. mail-all-sync rows tagged with a lead go on that lead (preview); the full Bcc copy of the same e-mail replaces the preview', async () => {
  const W2 = world(); const of = globalThis.fetch; globalThis.fetch = W2.fetchImpl;
  try {
    BI._test.resetKvTable();
    const r = await LLm.fromRows([{ id: 'g9', mid: '<sent-1@mail.gmail.com>', at: '2026-12-03T19:00:07.000Z', from: 'wdemo@grayco-cs.com', to: [LEAD.email], subject: 'Commercial bid inquiry — Demo Ladder LLC', snippet: 'Hi Pat', dir: 'out', lead: LEAD.id },
      { id: 'g10', mid: '<z@x>', at: '2026-12-03T10:00:00.000Z', from: 'x@example.test', to: ['wdemo@grayco-cs.com'], subject: 'Other', snippet: 'x', dir: 'in' }]);
    assert.strictEqual(r.leads, 1); assert.strictEqual(W2.kv('gc_leadlog__' + TOK).length, 1); assert.strictEqual(W2.kv('gc_leadlog__' + TOK)[0].snippet, true);
  } finally { globalThis.fetch = of; }
  const b = await background(W2, hook(W2));
  assert.strictEqual(b.body.stored, true, JSON.stringify(b.body));
  const list = W2.kv('gc_leadlog__' + TOK); assert.strictEqual(list.length, 1); assert.strictEqual(list[0].via, 'bcc'); assert.match(list[0].text, /walk the building/);
});

console.log((failed ? 'FAIL' : 'PASS') + ' LEADLOG_fn ' + passed + '/' + (passed + failed));
process.exit(failed ? 1 : 0);
