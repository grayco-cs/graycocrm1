/* patch SUBREPLY server tests: node tools/tests/test_SUBREPLY_fn.mjs [worktree] — made-up subs, jobs, people and mail only.
   Supabase and Resend are mocked at fetch(); nothing is sent or written anywhere real.
     A. outgoing: bid mail From GrayCo Bids <bids@>, portal mail From GrayCo Portal <portal@>; Reply-To sub+<token>@in.grayco-cs.com when
        the job + sub are known (round-trips, checked), subs@in.grayco-cs.com otherwise; never replies@ / a person (staff-only alerts keep
        the old Reply-To); the sub-notice gate's kind decides when the caller does not say; portal-access customer mail unchanged.
     B. incoming through bid-inbox's slow half: a reply to sub+<token>@ → gc_portal_msg side 'them' on that job + sub thread + the
        job's 💬 Messages mirror; a forged token → 📥 Unsorted, flagged; sender not on file → filed, flagged; subs@ from a sub with one
        job → that job; unknown sender → 📥 Unsorted; the same Message-ID once; an automatic reply ignored; a bidder's reply (type b). */
import { createRequire } from 'module';
import assert from 'assert';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const FN = path.join(ROOT, 'netlify/functions');

let passed = 0, failed = 0;
async function t(name, fn){ try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.error('  ✗ ' + name + '\n' + (e && e.stack || e)); } }

const SUB = { id: 'S1', name: 'Zedd Drywall LLC', company: 'Zedd Drywall LLC', contact: 'Zed Demo', email: 'zed@drywall.test', isSub: true, contacts: [{ name: 'Office', email: 'office@drywall.test' }] };
const SUB2 = { id: 'S2', name: 'Demo Paint Co', company: 'Demo Paint Co', email: 'paint@demo.test', isSub: true };
const PROJ = { id: 'P1712000000001', name: 'Zedd Demo Kitchen', status: 'active', pm: 'Demo PM', autoPO: 'T801', subs: [{ name: 'Zedd Drywall LLC', subId: 'S1', status: 'Awarded' }] };
const PROJ2 = { id: 'P2', name: 'Demo Bath', status: 'active', pm: 'Demo PM', subs: [{ name: 'Demo Paint Co', subId: 'S2', status: 'Awarded' }] };
const PROJ3 = { id: 'P3', name: 'Demo Porch', status: 'active', pm: 'Demo PM', subs: [{ name: 'Demo Paint Co', subId: 'S2', status: 'Awarded' }] };
const USERS = [{ id: 'u1', name: 'Demo PM', email: 'dpm@grayco-cs.com', role: 'PM', active: true }];

process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test'; process.env.RESEND_API_KEY = 're_test';
process.env.BID_INBOUND_SECRET = 'handoff-test-secret'; process.env.SUB_REPLY_SECRET = 'subreply-test-secret';
delete process.env.ANTHROPIC_API_KEY; delete process.env.REPLY_TO_ADMIN; delete process.env.SUB_BID_FROM; delete process.env.SUB_PORTAL_FROM; delete process.env.PORTAL_MAIL_OFF;
delete process.env.TWILIO_ACCOUNT_SID;

function world(opt){
  opt = opt || {};
  const tables = { gc_kv: {}, gc_lead_inbox_kv: {} }, msgs = [], sent = [];
  const put = (T, k, v) => { tables[T][k] = { key: k, value: v, updated_at: new Date(Date.now() + Math.random()).toISOString() }; };
  put('gc_kv', 'projects', JSON.stringify([PROJ, PROJ2, PROJ3])); put('gc_kv', 'vendors', JSON.stringify([SUB, SUB2])); put('gc_kv', 'users', JSON.stringify(USERS));
  put('gc_kv', 'customers', '[]'); put('gc_kv', 'gc_job_messages', '[]');
  const res = (status, body, ct) => ({ ok: status >= 200 && status < 300, status, headers: { get: h => /content-type/i.test(h) ? (ct || 'application/json') : null },
    json: async () => (typeof body === 'string' ? JSON.parse(body || 'null') : body), text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    arrayBuffer: async () => { const b = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } });
  const full = { object: 'email', id: 'em-1', created_at: '2026-12-15T15:00:07.000Z', from: 'Zed Demo <zed@drywall.test>', to: [], cc: [], bcc: [], reply_to: [], subject: 'Re: New message from GrayCo — Zedd Demo Kitchen',
    message_id: '<r1@drywall.test>', text: 'Monday works, we will bring the board.\n\nZed\n\nOn Mon, Dec 14, 2026 GrayCo Portal wrote:\n> Can you start Monday?\n', headers: { 'message-id': '<r1@drywall.test>' }, attachments: [] };
  const fetchImpl = async (u, o) => {
    o = o || {}; const m = (o.method || 'GET').toUpperCase(); u = String(u);
    if (/api\.resend\.com\/emails$/.test(u) && m === 'POST') { sent.push(JSON.parse(o.body)); return res(200, { id: 'sent-' + sent.length }); }
    if (/api\.resend\.com\/emails\/receiving\/[^/]+\/attachments/.test(u)) return res(200, { object: 'list', data: [] });
    if (/api\.resend\.com\/emails\/receiving\//.test(u)) return res(200, full);
    if (/\/storage\/v1\/object\//.test(u)) return res(200, { Key: 'x' });
    const mm = /\/rest\/v1\/([a-z_]+)\?(.*)$/.exec(u) || /\/rest\/v1\/([a-z_]+)$/.exec(u);
    if (mm) {
      const T = mm[1], q = new URLSearchParams(mm[2] || '');
      if (T === 'gc_portal_msg') {
        if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => msgs.push(Object.assign({ created_at: new Date().toISOString(), read_at: null }, x))); return res(201, ''); }
        if (m === 'GET') { const f = (k, v) => !q.get(k) || q.get(k) === 'eq.' + v; return res(200, msgs.filter(x => f('project_id', x.project_id) && f('party', x.party) && f('side', x.side))); }
        return res(200, []);
      }
      if (!tables[T]) return m === 'GET' ? res(200, []) : res(201, '');
      if (m === 'GET') {
        const k = q.get('key') || '';
        if (/^eq\./.test(k)) { const r = tables[T][decodeURIComponent(k.slice(3))]; return res(200, r ? [r] : []); }
        if (/^in\./.test(k)) { const ks = k.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return res(200, ks.map(x => tables[T][x]).filter(Boolean)); }
        return res(200, []);
      }
      if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => x && x.key && put(T, x.key, x.value)); return res(201, ''); }
      if (m === 'PATCH') { const k = decodeURIComponent((q.get('key') || '').slice(3)), at = decodeURIComponent((q.get('updated_at') || '').slice(3)); const r = tables[T][k]; if (!r || (at && r.updated_at !== at)) return res(200, []); const b = JSON.parse(o.body); put(T, k, b.value); return res(200, [tables[T][k]]); }
    }
    return res(404, 'no route');
  };
  const kv = (k, T) => { const r = tables[T || 'gc_kv'][k]; if (!r) return null; return typeof r.value === 'string' ? JSON.parse(r.value) : r.value; };
  return { tables, msgs, sent, full, fetchImpl, kv };
}

const SR = require(FN + '/_lib/subreply.js');
const HUB = require(FN + '/subportal.js')._hub;
const PA = require(FN + '/portal-access.js');
const SN = require(FN + '/_lib/subnotify.js');
const BI = require(FN + '/bid-inbox.js');
async function withFetch(W, fn){ const of = globalThis.fetch; globalThis.fetch = W.fetchImpl; try { return await fn(); } finally { globalThis.fetch = of; } }

console.log('SUBREPLY (server)');
/* ════ A. outgoing ════ */
await t('A1 bid mail (an invite) → From GrayCo Bids <bids@grayco-cs.com>, Reply-To sub+b<job>.<account>.<check>@in.grayco-cs.com', async () => {
  const W = world();
  await withFetch(W, () => HUB.sendMail('zed@drywall.test', 'You are invited to bid — Demo Warehouse', '<p>x</p>', { kind: 'bids', bidJob: 'J1', bidUser: 'U1' }));
  assert.strictEqual(W.sent.length, 1); const m = W.sent[0];
  assert.strictEqual(m.from, 'GrayCo Bids <bids@grayco-cs.com>');
  assert.match(m.reply_to, /^sub\+b_j1\._u1\.[0-9a-f]{12}@in\.grayco-cs\.com$/, m.reply_to);
  const p = SR.parse(/^sub\+([^@]+)@/.exec(m.reply_to)[1]); assert.deepStrictEqual([p.type, p.a, p.b, p.ok], ['b', 'J1', 'U1', true]);
});
await t('A2 portal mail with a CRM job + sub → From GrayCo Portal <portal@grayco-cs.com>, Reply-To sub+p<job>.<sub>.<check>@ (mixed-case ids round-trip)', async () => {
  const W = world();
  await withFetch(W, () => HUB.sendMail('zed@drywall.test', 'New message from GrayCo — Zedd Demo Kitchen', '<p>x</p>', { kind: 'portal', pid: PROJ.id, subId: 'S1' }));
  const m = W.sent[0]; assert.strictEqual(m.from, 'GrayCo Portal <portal@grayco-cs.com>');
  assert.strictEqual(m.reply_to, SR.address('p', PROJ.id, 'S1')); assert.match(m.reply_to, /^sub\+p_p1712000000001\._s1\.[0-9a-f]{12}@in\.grayco-cs\.com$/);
  assert.ok(m.reply_to.split('@')[0].length <= 64);
  assert.strictEqual(SR.dec(SR.enc('Odd id/é-_X')), 'Odd id/é-_X');
});
await t('A3 nothing known → portal From (by the subject) and the generic subs@in.grayco-cs.com; a bid subject → bids@; never replies@', async () => {
  const W = world();
  await withFetch(W, async () => { await HUB.sendMail('zed@drywall.test', 'Your new GrayCo account is ready', '<p>x</p>'); await HUB.sendMail('zed@drywall.test', 'Bid due tomorrow — Demo Warehouse', '<p>x</p>'); await HUB.sendMail('zed@drywall.test', 'You can now sign in at bids.grayco-cs.com', '<p>x</p>'); });
  assert.strictEqual(W.sent[0].from, 'GrayCo Portal <portal@grayco-cs.com>'); assert.strictEqual(W.sent[0].reply_to, 'subs@in.grayco-cs.com');
  assert.strictEqual(W.sent[1].from, 'GrayCo Bids <bids@grayco-cs.com>'); assert.strictEqual(W.sent[1].reply_to, 'subs@in.grayco-cs.com');
  assert.strictEqual(W.sent[2].from, 'GrayCo Portal <portal@grayco-cs.com>', 'the bid site\'s address in a subject is not a bid');
  assert.ok(W.sent.every(x => !/replies@|office@/.test(x.reply_to)));
});
await t('A4 a staff-only alert keeps the old Reply-To (it is not sub mail) and its [GrayCo CRM] subject tag', async () => {
  const W = world();
  await withFetch(W, () => HUB.sendMail(['dpm@grayco-cs.com'], 'New bid — Demo Warehouse — Zedd Drywall LLC', '<p>x</p>'));
  assert.strictEqual(W.sent[0].reply_to, 'replies@grayco-cs.com'); assert.match(W.sent[0].subject, /^\[GrayCo CRM · /);
});
await t('A5 the sub-notice gate decides the kind: a bid invite → bids@ + the bidder token; a job message → portal@ + the job token', async () => {
  const W = world(); process.env.SUB_BID_HOLD_OFF = '1';   /* the 6 PM – 7 AM bid-site hold is its own test */
  await withFetch(W, async () => {
    await SN.send({ kind: 'bid_invite', to: 'zed@drywall.test', subject: 'GrayCo picked you — Demo Warehouse', html: '<p>x</p>', jobId: 'J9', userId: 'U9', portalDone: true, now: true, send: (a, b, c) => HUB.sendMail(a, b, c) });
    await SN.send({ kind: 'password_reset', to: 'zed@drywall.test', subject: 'Reset your GrayCo password', html: '<p>x</p>', send: (a, b, c) => HUB.sendMail(a, b, c) });
  });
  const inv = W.sent.find(x => /picked you/.test(x.subject)), rs = W.sent.find(x => /Reset/.test(x.subject));
  assert.ok(inv, JSON.stringify(W.sent.map(x => x.subject))); assert.strictEqual(inv.from, 'GrayCo Bids <bids@grayco-cs.com>'); assert.strictEqual(inv.reply_to, SR.address('b', 'J9', 'U9'));
  assert.ok(rs); assert.strictEqual(rs.from, 'GrayCo Portal <portal@grayco-cs.com>'); assert.strictEqual(rs.reply_to, 'subs@in.grayco-cs.com');
});
await t('A6 portal-access: a sub portal link → portal@ + subs@in; a send in a sub thread (gate context) → the job token; customer mail unchanged', async () => {
  const W = world(), send = PA._subreply.sendMail;
  await withFetch(W, async () => {
    await send('zed@drywall.test', 'Your GrayCo portal link', '<p>x</p>', { kind: 'portal', subId: 'S1' });
    await SR.within({ kind: 'portal', pid: 'P2', subId: 'S2' }, () => send('paint@demo.test', 'New message from GrayCo — Demo Bath', '<p>x</p>'));
    await send('homeowner@example.test', 'Your GrayCo Portal code', '<p>x</p>');
  });
  assert.strictEqual(W.sent[0].from, 'GrayCo Portal <portal@grayco-cs.com>'); assert.strictEqual(W.sent[0].reply_to, 'subs@in.grayco-cs.com');
  assert.strictEqual(W.sent[1].reply_to, SR.address('p', 'P2', 'S2'));
  assert.strictEqual(W.sent[2].from, 'GrayCo Portal <portal@grayco-cs.com>'); assert.strictEqual(W.sent[2].reply_to, 'replies@grayco-cs.com', 'a customer\'s mail is not touched');
});

/* ════ B. incoming ════ */
function hook(W, data){
  return { type: 'email.received', created_at: '2026-12-15T15:00:08.000Z', data: Object.assign({ email_id: W.full.id, created_at: W.full.created_at, from: W.full.from, to: W.full.to, cc: [], bcc: [], message_id: W.full.message_id, subject: W.full.subject, attachments: [] }, data || {}) };
}
async function inbound(W, to, full){
  Object.assign(W.full, full || {}, { to: [to] });
  const evt = hook(W), raw = JSON.stringify(evt), ts = String(Date.now());
  const of = globalThis.fetch; globalThis.fetch = W.fetchImpl;
  const logs = []; const ol = console.log, oe = console.error, ow = console.warn;
  console.log = (...a) => logs.push(a.join(' ')); console.error = (...a) => logs.push(a.join(' ')); console.warn = (...a) => logs.push(a.join(' '));
  let r;
  try { BI._test.resetKvTable(); r = await BI.backgroundHandler({ httpMethod: 'POST', headers: { 'x-bid-ts': ts, 'x-bid-handoff': BI._test.handoffSig(ts, raw) }, body: raw }); await new Promise(z => setTimeout(z, 20)); }
  finally { globalThis.fetch = of; console.log = ol; console.error = oe; console.warn = ow; }
  return { status: r.statusCode, body: JSON.parse(r.body || '{}'), logs };
}
const ADDR = SR.address('p', PROJ.id, 'S1');
let W = world();
await t('B1 the sub\'s reply to sub+<token>@ → gc_portal_msg side "them" on that job + sub thread (quoted history off) + the job\'s 💬 Messages', async () => {
  const r = await inbound(W, ADDR);
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.inbox, 'subreply', JSON.stringify(r.body)); assert.strictEqual(r.body.thread, true, JSON.stringify(r.body));
  assert.strictEqual(W.msgs.length, 1); const m = W.msgs[0];
  assert.strictEqual(m.project_id, PROJ.id); assert.strictEqual(m.party, 's:S1'); assert.strictEqual(m.side, 'them');
  assert.match(m.text, /Monday works/); assert.doesNotMatch(m.text, /Can you start Monday/); assert.doesNotMatch(m.text, /Sender not on file/);
  const jm = W.kv('gc_job_messages'); const x = jm.find(y => y.portalMsgId === m.id);
  assert.ok(x, JSON.stringify(jm)); assert.strictEqual(x.pid, PROJ.id); assert.strictEqual(x.subId, 'S1'); assert.strictEqual(x.dir, 'in'); assert.strictEqual(x.source, 'subportal');
  assert.ok(!W.sent.some(s => s.to.some(e => /drywall\.test|example\.test/.test(e))), 'nobody outside is e-mailed');
  const line = r.logs.filter(l => /^\[bid-inbox\]/.test(l)).join('\n'); assert.ok(line); assert.doesNotMatch(line, /drywall|Monday/, 'no address or text in the log');
});
await t('B2 the same Message-ID again → filed once', async () => {
  const r = await inbound(W, ADDR);
  assert.strictEqual(r.body.inbox, 'subreply'); assert.strictEqual(r.body.already, true, JSON.stringify(r.body)); assert.strictEqual(W.msgs.length, 1);
});
await t('B3 an automatic reply to the same address → ignored', async () => {
  const r = await inbound(W, ADDR, { id: 'em-ooo', message_id: '<ooo@drywall.test>', subject: 'Automatic reply: out of the office', headers: { 'message-id': '<ooo@drywall.test>', 'auto-submitted': 'auto-replied' } });
  assert.strictEqual(r.body.inbox, 'subreply'); assert.strictEqual(r.body.stored, false); assert.strictEqual(W.msgs.length, 1);
  W.full.subject = 'Re: New message from GrayCo — Zedd Demo Kitchen';
});
await t('B4 a reply from an address not on file → still on the job thread, flagged "Sender not on file"', async () => {
  const r = await inbound(W, ADDR, { id: 'em-3', from: 'Someone <someone@else.test>', message_id: '<r3@else.test>', headers: { 'message-id': '<r3@else.test>' }, text: 'Forwarding for Zed: Monday is fine.' });
  assert.strictEqual(r.body.thread, true, JSON.stringify(r.body)); assert.strictEqual(r.body.flagged, true);
  assert.strictEqual(W.msgs.length, 2); assert.match(W.msgs[1].text, /Sender not on file \(someone@else\.test\)/);
});
await t('B5 a forged token (bad check) → not on any thread; kept in 💬 Messages → 📥 Unsorted, flagged', async () => {
  const bad = ADDR.replace(/\.([0-9a-f]{12})@/, (x, h) => '.' + (h[0] === 'a' ? 'b' : 'a') + h.slice(1) + '@');
  const r = await inbound(W, bad, { id: 'em-4', message_id: '<r4@drywall.test>', headers: { 'message-id': '<r4@drywall.test>' }, text: 'Please change my bank details.' });
  assert.strictEqual(r.body.unsorted, true, JSON.stringify(r.body)); assert.strictEqual(W.msgs.length, 2);
  const u = W.kv('gc_job_messages').find(y => y.unsorted && /bank details/.test(y.text)); assert.ok(u); assert.strictEqual(u.pid, ''); assert.match(u.text, /did not check out/);
});
await t('B6 subs@in from a sub with exactly one active job → that job\'s thread', async () => {
  const r = await inbound(W, 'subs@in.grayco-cs.com', { id: 'em-5', message_id: '<r5@drywall.test>', headers: { 'message-id': '<r5@drywall.test>' }, from: 'Office <office@drywall.test>', text: 'Our invoice is coming Friday.' });
  assert.strictEqual(r.body.thread, true, JSON.stringify(r.body)); assert.strictEqual(r.body.pid, PROJ.id);
  assert.strictEqual(W.msgs.length, 3); assert.strictEqual(W.msgs[2].party, 's:S1'); assert.strictEqual(W.msgs[2].side, 'them');
});
await t('B7 subs@in from a sub with two jobs, or an unknown sender → 📥 Unsorted (never dropped)', async () => {
  let r = await inbound(W, 'subs@in.grayco-cs.com', { id: 'em-6', message_id: '<r6@demo.test>', headers: { 'message-id': '<r6@demo.test>' }, from: 'Paint <paint@demo.test>', text: 'Which job is the porch?' });
  assert.strictEqual(r.body.unsorted, true, JSON.stringify(r.body));
  r = await inbound(W, 'subs@in.grayco-cs.com', { id: 'em-7', message_id: '<r7@nobody.test>', headers: { 'message-id': '<r7@nobody.test>' }, from: 'Nobody <nobody@nobody.test>', text: 'Hello?' });
  assert.strictEqual(r.body.unsorted, true, JSON.stringify(r.body));
  const jm = W.kv('gc_job_messages').filter(y => y.unsorted);
  assert.ok(jm.some(y => y.subId === 'S2' && /porch/.test(y.text))); assert.ok(jm.some(y => /Sender not on file \(nobody@nobody\.test\)/.test(y.text)));
  assert.strictEqual(W.msgs.length, 3);
});
await t('B8 a bidder\'s reply (type b token) → the bid site\'s message route; a bidder the bid site does not know → 📥 Unsorted', async () => {
  const keep = SR._D.bidReply, calls = [];
  SR._D.bidReply = async (job, user, o) => { calls.push({ job, user, o }); return user === 'U1' ? { ok: true, crm: true } : { ok: false, why: 'no bid-site account' }; };
  try {
    let r = await inbound(W, SR.address('b', 'J1', 'U1'), { id: 'em-8', message_id: '<r8@drywall.test>', headers: { 'message-id': '<r8@drywall.test>' }, from: 'Zed Demo <zed@drywall.test>', text: 'Is the alternate required?' });
    assert.strictEqual(r.body.bid, true, JSON.stringify(r.body)); assert.strictEqual(calls[0].job, 'J1'); assert.strictEqual(calls[0].o.text, 'Is the alternate required?');
    r = await inbound(W, SR.address('b', 'J1', 'U404'), { id: 'em-9', message_id: '<r9@drywall.test>', headers: { 'message-id': '<r9@drywall.test>' }, text: 'Hi' });
    assert.strictEqual(r.body.unsorted, true, JSON.stringify(r.body));
  } finally { SR._D.bidReply = keep; }
});

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
