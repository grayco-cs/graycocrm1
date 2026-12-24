/* patch MSGONE — server tests: node tools/tests/test_MSGONE_fn.mjs [root]. One tap = one message, and no amounts for an APM / super.
   The phone company, the e-mail service and the database are faked here; nothing leaves the computer. Made-up people only.
   · texts.js: the same cid twice sends one text ("already sent"); a refused text may be tried again; a claim with no answer never sends
     again by itself ("We cannot tell …"); a database that does not answer sends nothing; a photo goes as a signed link; no cid = as before
   · portal-access.js s-send: the cid is the row's own id, the same one again = already sent, one row
   · send-email.js: the cid goes to the e-mail service as its once-only key; data-entry mode is said and marked in the log
   · comms.js: the history for an APM has no amounts and no priced papers; a PM's has them */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')), FN = path.join(ROOT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 'test', TWILIO_FROM: '+19015550199' });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } };
const KV = { gc_automation_pause: { on: false }, gc_job_messages: [], users: [{ id: 'u1', name: 'Sample Manager', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }, { id: 'u2', name: 'Sample Assistant', email: 'apm@grayco-cs.com', role: 'APM', active: true }], projects: [{ id: 'P1', name: 'Sample Remodel', clientPhone: '9015550100' }], customers: [], leads: [], subs: [], vendors: [],
  gc_email_log: [{ id: 'em_1', pid: 'P1', at: '2026-12-20T15:00:00Z', by: 'Sample Manager', from: 'pm@grayco-cs.com', to: ['a@example.com'], subject: 'Your $4,500 deposit', text: 'We got $4,500.00', attachments: ['Invoice 12.pdf', 'photo.jpg'] }] };
const ST = { optout: {}, consent: {}, marketing: {}, lastOut: {} }, SMS = [], MAIL = [], ROWS = []; let SMSOK = true, DBOK = true, PAUSED = false;
let WHO = { ok: true, email: 'pm@grayco-cs.com', name: 'Sample Manager', role: 'staff' };
const res = (b, st) => new Response(JSON.stringify(b), { status: st || 200, headers: { 'Content-Type': 'application/json' } });
const inject = (rel, exp) => { const p = require.resolve(path.join(FN, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
globalThis.fetch = async (u, o) => { u = String(u); o = o || {};
  if (/api\.resend\.com/.test(u)) { MAIL.push({ key: new Headers(o.headers).get('Idempotency-Key'), body: JSON.parse(o.body) }); return res(PAUSED ? { id: 'x', paused: true } : { id: 're_' + MAIL.length }); }
  if (/object\/sign\/crm-files/.test(u)) return res(JSON.parse(o.body).paths.map(p => ({ path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' })));
  if (/gc_portal_msg/.test(u) && o.method === 'POST') { const r = JSON.parse(o.body); if (ROWS.some(x => x.id === r.id)) return res({ code: '23505' }, 409); ROWS.push(r); return new Response(null, { status: 201 }); }
  if (/gc_kv/.test(u)) { if (o.method === 'POST') { const r = JSON.parse(o.body); KV[r.key] = typeof r.value === 'string' ? JSON.parse(r.value) : r.value; return new Response(null, { status: 201 }); } const k = (/key=eq\.([a-z_]+)/.exec(decodeURIComponent(u)) || [])[1]; return res(k && KV[k] ? [{ key: k, value: KV[k], updated_at: '2026-12-23T00:00:00Z' }] : []); }
  return res([]); };
inject('missed-call.js', { _test: { ready: () => true, stateGet: async () => ST, stateCas: async f => { if (!DBOK) throw new Error('database down'); f(ST); return { ok: true }; }, sendSms: async (to, text, from, media) => { SMS.push({ to, text, media }); return SMSOK ? { ok: true } : { ok: false, status: 400 }; } } });
inject('bid-inbox.js', { _lib: { kvGet: async () => null, kvCas: async () => ({}) }, _test: { staffAuth: async () => WHO } });
const core = { kvRead: async ks => { const o = {}; ks.forEach(k => { o[k] = JSON.parse(JSON.stringify(KV[k] || [])); }); return o; }, kvListUpdate: async (k, f) => { const r = f((KV[k] || []).slice()); if (r && r.list) KV[k] = r.list; return { ok: true }; }, kvGet: async () => null };
inject('portal.js', { _core: Object.assign(core, { isInsJob: () => false }) });
const P = require(path.join(FN, '_lib/pause.js')); P.isPaused = async () => PAUSED;
require(path.join(FN, '_lib/newcust.js'))._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */
const X = require(path.join(FN, 'texts.js')); X._now = () => Date.parse('2026-12-23T16:00:00Z');
console.log('texts.js');
const T = b => X._t.send(WHO, Object.assign({ to: '9015550100', text: 'Friday at 9 works', pid: 'P1', checkQuiet: true }, b));
let a = await T({ cid: 'abcdefghij01' }), b = await T({ cid: 'abcdefghij01' });
ok(a.body.ok && a.body.id === 'SMSO_abcdefghij01' && b.body.ok && b.body.dup && b.body.message && SMS.length === 1 && KV.gc_job_messages.length === 1, 'the same id twice: one text, one line on the job, "already sent"', [a, b, SMS.length]);
SMSOK = false; a = await T({ cid: 'abcdefghij02' }); SMSOK = true; b = await T({ cid: 'abcdefghij02' }); ok(!a.body.ok && b.body.ok && !b.body.dup && SMS.length === 3, 'the phone company refused it: "Try again" sends it', [a.body, b.body]);
ST.sentOnce.abcdefghij03 = { at: new Date(Date.now() - 120000).toISOString() }; a = await T({ cid: 'abcdefghij03' }); ok(!a.body.ok && a.body.unsure && SMS.length === 3, 'a send that never finished is not repeated by itself: it says we cannot tell', a.body);
ST.sentOnce.abcdefghij04 = { at: new Date().toISOString() }; a = await T({ cid: 'abcdefghij04' }); ok(a.body.busy && SMS.length === 3, 'the same id while it is still sending: wait');
DBOK = false; a = await T({ cid: 'abcdefghij05' }); DBOK = true; ok(a.code === 503 && SMS.length === 3, 'the database does not answer: nothing is sent', a.body);
const ref = 'sb:crm-files/' + 'a'.repeat(64) + '.jpg'; a = await T({ cid: 'abcdefghij06', files: [{ ref, name: 'tile.jpg' }] }); ok(a.body.ok && SMS[3].media && /^https:\/\/sb\.test\/storage\/v1\/object\/sign\/crm-files\//.test(SMS[3].media[0]) && a.body.message.files[0].ref === ref, 'a photo goes as a signed link and stays on the line', SMS[3]);
a = await T({ cid: 'abcdefghij07', files: [{ ref: 'https://bad.example.com/x.jpg' }] }); ok(!a.body.ok && SMS.length === 4, 'only a file from our own store is taken', a.body);
a = await T({}); b = await T({}); ok(a.body.ok && b.body.ok && a.body.id !== b.body.id && SMS.length === 6, 'without an id (the other screens): as before');
PAUSED = true; a = await T({ cid: 'abcdefghij08' }); ok(a.code === 409 && a.body.paused && SMS.length === 6 && !ST.sentOnce.abcdefghij08, 'data-entry mode still stops a text from a job'); PAUSED = false;
console.log('send-email.js');
const M = require(path.join(FN, 'send-email.js')), src = require('fs').readFileSync(path.join(FN, 'send-email.js'), 'utf8'); const mod = { exports: {} }; new Function('require', 'module', 'exports', '__dirname', '__filename', src + '\nmodule.exports._sp = sendPersonal;')(createRequire(path.join(FN, 'send-email.js')), mod, mod.exports, FN, path.join(FN, 'send-email.js'));
const E = o => mod.exports._sp(Object.assign({ mode: 'personal', to: 'a@example.com', subject: 'Tile', html: '<div>gray</div>', pid: 'P1' }, o), WHO, 'k', {}).then(r => JSON.parse(r.body));
a = await E({ cid: 'mailmailma01' }); await E({ cid: 'mailmailma01' }); ok(a.ok && MAIL[0].key === 'crm-mailmailma01' && MAIL[1].key === MAIL[0].key && KV.gc_email_log.filter(x => x.id === 'em_mailmailma01').length === 1, 'the e-mail service gets the once-only key; one line in the log', [a, MAIL.map(x => x.key)]);
await E({}); ok(MAIL[2].key === null, 'without an id: as before'); PAUSED = true; a = await E({ cid: 'mailmailma02' }); PAUSED = false; ok(a.paused === true && (KV.gc_email_log.find(x => x.id === 'em_mailmailma02') || {}).held === true, 'data-entry mode held it: said, and marked in the log', a); void M;
console.log('comms.js');
inject('_lib/comms.js', { read: async () => [{ id: 'g1', kind: 'email', dir: 'in', at: '2026-12-21T15:00:00Z', subject: 'About $900', text: 'Is $900 right?', files: [] }] });
const C = require(path.join(FN, 'comms.js')), G = async () => JSON.parse((await C.handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { job: 'P1' } })).body);
a = await G(); ok(/\$4,500/.test(JSON.stringify(a.items)) && /Invoice 12/.test(JSON.stringify(a.items)), 'the PM sees the history as it is', a); WHO = Object.assign({}, WHO, { email: 'apm@grayco-cs.com' }); b = await G(); ok(b.items.length === a.items.length && !/\$\d/.test(JSON.stringify(b.items)) && !/Invoice 12/.test(JSON.stringify(b.items)) && /photo\.jpg/.test(JSON.stringify(b.items)), 'an APM sees every message with no amounts and no invoice', b);
console.log('portal-access.js');
const PA = require('fs').readFileSync(path.join(FN, 'portal-access.js'), 'utf8'), pm = { exports: {} }; new Function('require', 'module', 'exports', '__dirname', '__filename', PA + '\nmodule.exports._mi = msgInsert;')(createRequire(path.join(FN, 'portal-access.js')), pm, pm.exports, FN, path.join(FN, 'portal-access.js'));
a = await pm.exports._mi('P1', 'c', 'gc', 'Sample Manager', 'Yes', [], { id: 'Mcportalport1' }); let er = null; try { await pm.exports._mi('P1', 'c', 'gc', 'Sample Manager', 'Yes', [], { id: 'Mcportalport1' }); } catch (e) { er = e; }
ok(a === 'Mcportalport1' && er && er.code === 409 && ROWS.length === 1 && /own && e && e\.code === 409\) return \{ ok: true, id: own, dup: true \}/.test(PA), 'the same portal message again: refused by the table, answered "already sent", one row', [a, er && er.code, ROWS.length]);
console.log(`MSGONE_fn: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
