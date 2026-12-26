/* The daily and the monthly job of x10-scheduled: the database or the mail service is busy at the first run → the next run does it, and nobody gets
   the monthly mail twice. Real code, made-up people. run: TZ=America/Chicago node tools/tests/test_X10ONCE_fn.mjs */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const req = createRequire(import.meta.url), R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..') + '/netlify/functions/';
process.env.RESEND_API_KEY = 'k'; let now = Date.parse('2027-01-01T14:05:00Z');
const B = req(R + 'bid-inbox.js'), P = req(R + 'portal.js'), X = req(R + 'x10-scheduled.js'), A = req(R + '_lib/automations.js'); X._now = Date.now = () => now;
let bad = 0, n = 0; const ok = (c, t, x) => { n++; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x === undefined ? '' : x).slice(0, 300))); };
const cp = v => v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)); let db = {};
B._lib.kvGet = async k => cp(db[k]); B._lib.kvCas = async (k, f) => { const v = f(cp(db[k])); if (v !== undefined) db[k] = v; return { ok: true }; };
let state = 'throw', loads = 0; const D = { users: [{ id: 'U1', name: 'PM One', email: 'pm.one@grayco-cs.com', role: 'Project Manager', active: true }, { id: 'U2', name: 'PM Two', email: 'pm.two@grayco-cs.com', role: 'Project Manager', active: true }], projects: [{ id: 'P1', name: 'Oak', pm: 'PM One', status: 'Active' }], invs: [], invoices: [], timeentries: [] };
P._core.crmData = async () => { loads++; if (state === 'throw') throw new Error('database busy'); return state === 'empty' ? { users: [], projects: [] } : cp(D); };
P._core.officeTodo = async () => true; P._core.queueApproval = async () => true; A.gate = async () => null; A.isOn = async () => false;
let mailBad = () => false; const mails = []; globalThis.fetch = async (u, i = {}) => { if (!String(u).includes('resend.com/emails')) return new Response('[]', { status: 200 }); const to = String(JSON.parse(i.body).to); if (mailBad(to)) return new Response('{}', { status: 429 }); mails.push(to); return new Response('{}', { status: 200 }); };
const run = async m => { now += m * 60e3; return X._test.run(); };
await run(0); state = 'empty'; await run(2); ok(mails.length === 0, 'the database is busy, then answers with nothing: nothing goes');
state = 'ok'; await run(2); ok(mails.sort().join() === 'pm.one@grayco-cs.com,pm.two@grayco-cs.com', 'the next run with the lists there: both people get their month', mails);
ok(Object.keys(db.gc_x10_marks).some(k => /^daily:2027-01-01$/.test(k)), 'and the daily job ran');
loads = 0; await run(2); await run(20); ok(mails.length === 2, 'later runs: nothing twice', mails); ok(loads === 0, 'and the lists are not read again all day', loads);
db = {}; mails.length = 0; mailBad = to => /two/.test(to); await run(2); await run(2); ok(mails.length === 1, 'one mail does not go: the other one is sent once', mails);
mailBad = () => false; await run(12); await run(12); ok(mails.sort().join() === 'pm.one@grayco-cs.com,pm.two@grayco-cs.com', 'ten minutes later only the missing one goes', mails);
db = {}; mails.length = 0; mailBad = () => true; let tries = 0; const f0 = globalThis.fetch; globalThis.fetch = async (u, i) => { if (String(u).includes('resend.com/emails')) tries++; return f0(u, i); }; for (let i = 0; i < 30; i++) await run(5); ok(tries <= 10, 'the mail service is down all morning: five tries, not all day', tries);
console.log(bad ? bad + ' of ' + n + ' FAILED' : 'all ok ' + n); process.exit(bad ? 1 : 0);
