/* A driver whose registration runs out in two weeks does not get the same e-mail every morning: 30, 14, 7, 1 days, the day, then weekly.
   Real code (netlify/functions/x10-scheduled.js), made-up vehicle. run: TZ=America/Chicago node tools/tests/test_FLEETMAIL_fn.mjs */
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const req = createRequire(import.meta.url), R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..') + '/netlify/functions/';
process.env.RESEND_API_KEY = 'k'; let now = Date.parse('2026-12-08T13:05:00Z');
const B = req(R + 'bid-inbox.js'), P = req(R + 'portal.js'), X = req(R + 'x10-scheduled.js'); X._now = () => now;
let bad = 0, n = 0; const ok = (c, t, x) => { n++; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + t + (c ? '' : '  ' + JSON.stringify(x))); };
const V = { id: 'V1', name: 'Truck 4', driver: 'driver.one@grayco-cs.com', driverName: 'Driver One', regExp: '2027-01-10' }, db = { gc_x10_fleet: [V] }, cp = v => v === undefined ? null : JSON.parse(JSON.stringify(v));
B._lib.kvGet = async k => cp(db[k]); B._lib.kvCas = async (k, f) => { const v = f(cp(db[k])); if (v !== undefined) db[k] = v; return { ok: true }; };
P._core.officeTodo = async () => true; let up = true; const mails = []; globalThis.fetch = async (u, i = {}) => { if (String(u).includes('resend.com/emails') && up) mails.push([new Date(now).toISOString().slice(0, 10), JSON.parse(i.body).subject]); return new Response('{}', { status: up ? 200 : 429 }); };
const days = async k => { for (let d = 0; d < k; d++) { await X._test.fleetDaily({}); now += 864e5; } };
await days(48);   /* Dec 8 → Jan 24 */
ok(mails.map(x => x[0]).join() === '2026-12-11,2026-12-27,2027-01-03,2027-01-09,2027-01-10,2027-01-17,2027-01-24', '30, 14, 7, 1 days, the day, then once a week', mails);
mails.length = 0; db.gc_x10_fleet = [Object.assign({}, V, { regExp: '2028-01-10' })]; await days(10); ok(mails.length === 0, 'renewed: quiet', mails);
db.gc_x10_fleet = [Object.assign({}, V, { regExp: '2027-02-09' })]; up = false; await days(1); up = true; await days(3); ok(mails.length === 1, 'the mail service was busy: it goes the next morning, once', mails);
console.log(bad ? bad + ' of ' + n + ' FAILED' : 'all ok ' + n); process.exit(bad ? 1 : 0);
