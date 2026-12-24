// test_SENDWALL_fn.mjs [build-dir] — patch SENDWALL (owner 12/22: "a safeguard for too many texts or emails to customers and to our employees
// that cannot happen no matter what only things meant to be sent"). The REAL fetch guard (_lib/pause.js) in front of a fake phone / e-mail
// company: broken parts of the CRM send in loops; we count what really leaves. Made-up people only.
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..')), L = f => require(path.join(build, 'netlify/functions/_lib', f));
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
L('newcust.js')._t.set({ off: true });   /* the new-customers-only rule has its own test (NEWONLY) */
['SUPABASE_SERVICE_ROLE_KEY'].forEach(k => delete process.env[k]); process.env.SUPABASE_SERVICE_KEY = 'made-up'; process.env.SUPABASE_URL = 'https://db.example.test'; process.env.CUSTQUIET_OFF = '1';
const KV = {}, LOCK = {}, OUT = []; let refuse = false, RPC = false;   /* RPC false = the counter table was never made: the shared row is used */
const hits = {}; const J = (b, st) => new Response(JSON.stringify(b), { status: st || 200, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, o) => { const u = new URL(String(url)); o = o || {}; const m = (o.method || 'GET').toUpperCase();
  if (u.hostname === 'api.twilio.com') { if (refuse) return J({ message: 'busy' }, 500); const p = new URLSearchParams(o.body); OUT.push({ to: p.get('To'), b: p.get('Body') }); return J({ sid: 'SM' + OUT.length }, 201); }
  if (u.hostname === 'api.resend.com') { const b = JSON.parse(o.body); OUT.push({ to: [].concat(b.to).join(), b: b.subject }); return J({ id: 'e' + OUT.length }); }
  if (u.pathname.endsWith('/rpc/gc_guard_hit')) { if (!RPC) return J({}, 404); const b = JSON.parse(o.body), k = b.p_k + b.p_win + '|' + Math.floor(T / 1000 / b.p_win); hits[k] = (hits[k] || 0) + b.p_n; return J(hits[k]); }
  if (u.pathname.endsWith('/gc_guard_kv')) return J({}, 404);
  if (u.pathname.endsWith('/gc_portal_lock')) { const f = u.searchParams.get('id') || '', ids = f.replace(/^(in\.\(|eq\.)|\)$/g, '').split(','), lt = Date.parse((u.searchParams.get('updated_at') || '').slice(3)), row = i => ({ id: i, updated_at: LOCK[i] });   /* PERSONWALL: the places of the limit per person */
    if (m === 'GET') return J(ids.filter(i => LOCK[i]).map(row)); const b = JSON.parse(o.body); if (m === 'POST') { if (LOCK[b.id]) return J({}, 409); LOCK[b.id] = b.updated_at; return J([b], 201); }
    const l = ids.filter(i => LOCK[i] && (!lt || Date.parse(LOCK[i]) < lt)); l.forEach(i => { LOCK[i] = b.updated_at; }); return J(l.map(row)); }
  if (u.pathname.endsWith('/gc_kv')) { const key = (u.searchParams.get('key') || '').replace(/^eq\./, '');
    if (m === 'GET') return J(key in KV ? [{ key, value: KV[key].v, updated_at: KV[key].at }] : []);
    const b = JSON.parse(o.body), k = key || b.key; if (m === 'POST' && k in KV) return J({}, 409); KV[k] = { v: b.value, at: b.updated_at || String(Math.random()) }; return J([b]); }
  return J([]); };
L('pause.js').install(); const MG = L('mailguard.js'), CQ = L('custquiet.js'), GL = L('golive.js');
let T = Date.parse('2027-03-03T16:00:00Z'); Date.now = () => T; MG.D.now = () => T; CQ.guard = async () => null; if (L('pause.js')._clock) L('pause.js')._clock.now = () => T;
GL.loadCutoff = async () => {}; GL.inJanuary = () => false; if (GL.alwaysCardOf) GL.alwaysCardOf = () => false;
const sms = (to, b) => fetch('https://api.twilio.com/2010-04-01/Accounts/ACx/Messages.json', { method: 'POST', body: new URLSearchParams({ To: '+1' + to, From: '+19015550100', Body: b }).toString() });
const mail = (to, b) => fetch('https://api.resend.com/emails', { method: 'POST', body: JSON.stringify({ from: 'GrayCo <hello@grayco-cs.com>', to: [to], subject: b, html: '<p>' + b + '</p>' }) });
const auto = f => GL.auto({ kind: 'invoice_text' }, f), staff = (f, meta) => CQ.run('staff', f, meta);
const fresh = () => { OUT.length = 0; Object.keys(KV).forEach(k => { if (/^mg_/.test(k)) delete KV[k]; }); T += 3 * 864e5; const h0 = MG.D; if (MG._reset) MG._reset(); return h0; };
const n = async (times, f) => { for (let i = 0; i < times; i++) { T += 1000; await f(i); } return OUT.length; };

for (RPC of [false, true]) {
  console.log(RPC ? '— counters in their own table' : '— counters in the shared row (the table was never made)');
  fresh(); ok(await n(30, () => auto(() => sms('9015550111', 'Your invoice is ready'))) === 1, 'a loop texts one customer the same thing 30 times → they get ONE', OUT.length);
  fresh(); ok(await n(30, i => auto(() => mail('pat' + (i % 2) + '@example.test', 'Invoice ' + i))) <= 6, 'different automatic e-mails to the same two customers → at most 3 each a day', OUT.length);
  /* owner 12/22: "we don't need a limit we send out total, just by customer" */
  fresh(); let c = await n(120, i => auto(() => sms('90155' + String(50000 + i), 'Your invoice is ready #' + i))); ok(c === 120, '120 different customers get their own invoice text the same morning → all 120 go', c);
  fresh(); c = await n(400, i => auto(() => sms('90156' + String(50000 + i), 'Reminder ' + i))); ok(c === 400 && !((await MG.state(true)) || {}).outPaused, '400 customers in an hour → no total limit, nothing pauses', c);
  fresh(); c = await n(20, i => auto(() => sms('9015550111', 'Notice ' + i))); ok(c === 3, 'one customer: 20 different automatic texts → 3', c);
  fresh(); c = await n(100, i => staff(() => sms('9015550122', 'New task ' + i))); ok(c === 10, 'an employee: 100 different texts in a loop → 10 in the hour, no more', c);
  T = Math.ceil(T / 864e5) * 864e5 + 1000; OUT.length = 0; if (MG._reset) MG._reset();   /* the start of a new day */
  for (let d = 0; d < 9; d++) { T += 3601e3; if (MG._reset) MG._reset(); await n(20, i => staff(() => sms('9015550122', 'Later ' + d + ' ' + i))); } ok(OUT.length <= 15, 'the same employee all day long → 15 at most, not 30', OUT.length);
  fresh(); c = await n(20, () => staff(() => sms('9015550122', 'Same words'))); ok(c === 2, 'an employee: the same text over and over → 2', c);
  fresh(); c = await n(200, i => mail('pm.sample@grayco-cs.com', 'Notice ' + i)); ok(c === 40, 'an employee: 200 e-mails in a loop → 40 in the hour', c);
}
console.log('— what must still go');
fresh(); refuse = true; await auto(() => sms('9015550111', 'Signed copy')); refuse = false; await auto(() => sms('9015550111', 'Signed copy')); ok(OUT.length === 1, 'the phone company refused it → the retry goes', OUT.length);
fresh(); await n(15, i => staff(() => sms('9015550122', '🚨 EMERGENCY water at 1 Demo St #' + i))); ok(OUT.length === 15, 'emergencies are never held by a count', OUT.length);
fresh(); await n(25, i => staff(() => sms('9015550122', 'Answer ' + i), { answer: true })); ok(OUT.length === 25, 'answers to a text they sent us go', OUT.length);
fresh(); await n(5, i => CQ.run('manual', () => sms('9015550111', 'On my way ' + i))); ok(OUT.length === 5, 'texts a person types go', OUT.length);
fresh(); await n(2, () => sms('9015550111', 'Approved letter')); ok(OUT.length === 1, 'a double tap on an approved message → one', OUT.length);
fresh(); await auto(() => sms('9015550111', 'Your invoice is ready')); T += 25 * 3600e3; await auto(() => sms('9015550111', 'Your invoice is ready')); ok(OUT.length === 2, 'the next day it may go again', OUT.length);
fresh(); KV.mg_settings = { v: { on: false }, at: 'x' }; if (MG._reset) MG._reset(); c0(); async function c0(){} ok(await n(30, () => auto(() => sms('9015550111', 'Loop'))) === 1, 'with 🛡 switched off the wall still stands', OUT.length); delete KV.mg_settings;
console.log('\nSENDWALL_fn: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
