// test_BIDPATH_fn.mjs <build-dir> — patch BIDPATH (owner 12/16: "make sure everyone can post their bid without problem").
// Server rules on the sub's path from invite to saved bid. Made-up people / addresses only (example.test), every store in memory.
//   part B: SUBNOCAP (owner 12/16 "Subs don't have a daily limit") — sub mail uncapped; identical repeat in 10 min sent once; 50/day ceiling + 🔔.
//   part A: CODEFIX:130 — a bundle that wraps fetch twice (pause → brand → pause) checks each e-mail ONCE (a code counts once).
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (m, c, info) => { if (c) { pass++; console.log('PASS ' + m); } else { fail++; console.log('FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're_test', CUST_QUIET_OFF: '1' });
const L = f => require(path.join(build, 'netlify/functions/_lib', f));
const MG = L('mailguard.js');
let NOW = Date.parse('2026-12-16T21:00:00Z');   /* 3 PM Central */
const KV = {}, HITS = {}, DELIV = [];
function resetStore(){ for (const k of Object.keys(KV)) delete KV[k]; for (const k of Object.keys(HITS)) delete HITS[k]; DELIV.length = 0; MG._reset(); }
Object.assign(MG.D, {
  now: () => NOW, table: async () => 'gc_guard_kv',
  read: async k => ({ exists: k in KV, v: k in KV ? JSON.parse(JSON.stringify(KV[k])) : null, at: '' }),
  cas: async (k, fn) => { const n = fn(k in KV ? JSON.parse(JSON.stringify(KV[k])) : null); if (n === undefined) return { ok: true, unchanged: true }; KV[k] = n; return { ok: true, value: n }; },
  hit: async (k, win, n) => { const b = Math.floor(NOW / 1000 / win), mk = k + '|' + b; HITS[mk] = (HITS[mk] || 0) + (n == null ? 1 : n); return HITS[mk]; },
  people: async () => ({ users: [{ email: 'owner.one@grayco-cs.com', role: 'Admin', active: true }], staff: [{ email: 'office.kim@grayco-cs.com', role: 'admin', active: true }] }),
  crmEmails: async () => new Set(),
  deliver: async (admins, d) => { DELIV.push({ admins: admins.slice().sort(), key: d.key, kind: d.kind, title: d.title, sub: d.sub }); return { card: true, push: admins.length, mail: 0 }; }
});
const SENT = []; let PAUSED = false;
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body), clone(){ return this; } });
globalThis.fetch = async (url, init) => { const u = String(url); if (u.startsWith('https://api.resend.com/')) { SENT.push(JSON.parse(init.body)); return res(200, { id: 'em' + SENT.length }); } if (u.startsWith('https://api.twilio.com/')) { SENT.push({ sms: String(init.body) }); return res(201, { sid: 'SM' + SENT.length }); } if (u.startsWith('https://sb.test/rest/v1/gc_kv')) return res(200, PAUSED ? [{ value: { on: true, at: '2026-12-01T00:00:00Z' } }] : []); return res(200, []); };
const P = L('pause.js'), CQ = L('custquiet.js');
P.install(); L('brand.js').installResend(); P.install();   /* what subportal.js does: pause, brand, then require('./portal-access.js') installs pause again */
const mail = (to, subject, html, extra) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ from: 'GrayCo Portal <portal@grayco-cs.com>', to: [to], subject, html }, extra || {})) });
const odHits = a => Object.keys(HITS).filter(k => k.startsWith('od:' + MG.h(a) + '|')).reduce((n, k) => n + HITS[k], 0);

console.log('part A — CODEFIX:130 one code e-mail counts once');
resetStore(); SENT.length = 0;
for (let i = 1; i <= 3; i++) await CQ.run('reply', () => fetch('https://api.resend.com/emails', mail('pat.customer@example.test', 'Your GrayCo code', '<p>Your code: 10000' + i + '</p>')));
ok('A1 three code e-mails the person asked for (cap 3) all go out', SENT.length === 3, SENT.map(m => m.subject));
ok('A2 each e-mail is counted once against the per-address cap (3 sends → 3 hits)', odHits('pat.customer@example.test') === 3, odHits('pat.customer@example.test'));

console.log('part B — SUBNOCAP: subs have no daily limit; only a runaway-loop guard');
resetStore(); SENT.length = 0;
const SUBA = 'sam@sampledrywall.example.test', SUBRT = { reply_to: 'sub+bj1.u_sam.abcdef123456@in.grayco-cs.com' };
for (let i = 1; i <= 6; i++) await CQ.run('reply', () => fetch('https://api.resend.com/emails', mail(SUBA, 'Your GrayCo code', '<p>Code ' + (200000 + i) + '</p>', { reply_to: 'subs@in.grayco-cs.com' })));
ok('B1 a sub gets 6 sign-in codes in one day — every one goes', SENT.length === 6, SENT.length);
const kinds = ['Bid invite', 'Plans posted', 'Addendum 1', 'Addendum 2', 'Bid due tomorrow', 'Question answered', 'Bid received', 'Awarded', 'Your portal link', 'Bid note'];
for (const k of kinds) await fetch('https://api.resend.com/emails', mail(SUBA, k + ' — Sample Clinic', '<p>' + k + '</p>', SUBRT));
ok('B2 …and 10 different bid e-mails the same day — all go (no 3-a-day cap for subs)', SENT.length === 16, SENT.length);
await CQ.run('trade', () => fetch('https://api.resend.com/emails', mail('new.sub@example.test', 'Bid invite — Sample Clinic', '<p>x</p>')));
await CQ.run('trade', () => fetch('https://api.resend.com/emails', mail('new.sub@example.test', 'Bid invite — Sample Clinic', '<p>x</p>')));
ok('B3 an identical repeat (same template, job, address) within 10 minutes is sent once', SENT.filter(m => m.to && m.to[0] === 'new.sub@example.test').length === 1);
NOW += 11 * 60e3;
await CQ.run('trade', () => fetch('https://api.resend.com/emails', mail('new.sub@example.test', 'Bid invite — Sample Clinic', '<p>x</p>')));
ok('B3 …the same message 11 minutes later goes again', SENT.filter(m => m.to && m.to[0] === 'new.sub@example.test').length === 2);
resetStore(); SENT.length = 0;
const LOOP = 'loop.sub@example.test';
for (let i = 1; i <= 50; i++) await fetch('https://api.resend.com/emails', mail(LOOP, 'Notice ' + i, '<p>n' + i + '</p>', SUBRT));
ok('B4 50 different e-mails to one sub in a day all go, no 🔔 yet', SENT.length === 50 && DELIV.length === 0, { n: SENT.length, d: DELIV.length });
await fetch('https://api.resend.com/emails', mail(LOOP, 'Notice 51', '<p>n51</p>', SUBRT));
ok('B5 the 51st trips the safety ceiling (not sent) and staff get ONE 🔔', SENT.length === 50 && DELIV.length === 1 && /🔔/.test(DELIV[0].title) && DELIV[0].admins.length === 2, DELIV);
await fetch('https://api.resend.com/emails', mail(LOOP, 'Notice 52', '<p>n52</p>', SUBRT));
ok('B5 …the 52nd: still held, no second 🔔', SENT.length === 50 && DELIV.length === 1);
await CQ.run('reply', () => fetch('https://api.resend.com/emails', mail(LOOP, 'Your GrayCo code', '<p>Code 909090</p>', { reply_to: 'subs@in.grayco-cs.com' })));
ok('B6 a sign-in code is never blocked by the ceiling', SENT.length === 51 && /909090/.test(SENT[50].html));
ok('B7 no message says "daily limit" for a sub', !/daily limit/i.test(JSON.stringify(DELIV)) && !/daily limit/i.test(require('fs').readFileSync(path.join(build, 'netlify/functions/_lib/mailguard.js'), 'utf8').split('async function subGuard')[1].split('/* info:')[0]));
resetStore(); SENT.length = 0;
const auto = { kind: 'est_follow' };
let g = null; for (let i = 0; i < 4; i++) g = await MG.outGuard('email', mail('cust@example.test', 'Follow-up ' + i, 'x' + i), { auto });
ok('B8 customers keep their cap: the 4th automatic e-mail to one customer is skipped', g && g.why === 'per-address cap', g && g.why);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
