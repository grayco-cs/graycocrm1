// test_BIDLEFT_fn.mjs — bid news for a job whose PM no longer works here: it kept going to the old PM's mailbox. Now: the Senior PM, else the
// admins. The real subportal.js with a stand-in database; made-up people; nothing is sent.
import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(process.argv[2] || fileURLToPath(new URL('../..', import.meta.url))), require = createRequire(path.join(ROOT, 'netlify/functions/x.js'));
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test' });
let KV = {}, STAFF = []; const J = b => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => b, text: async () => JSON.stringify(b) });
globalThis.fetch = async u => { u = decodeURIComponent(String(u)); if (/gc_staff/.test(u)) return STAFF === null ? { ok: false, status: 500, json: async () => ({}), text: async () => '' } : J(STAFF); if (/gc_kv/.test(u)) { const ks = (/key=(?:in\.\(([^)]*)\)|eq\.([^&]*))/.exec(u) || []); const l = (ks[1] || ks[2] || '').split(',').map(x => x.replace(/"/g, '')); return J(l.filter(k => KV[k] !== undefined).map(k => ({ key: k, value: KV[k] }))); } return J([]); };
let bad = 0, n = 0; const ok = (w, c, g) => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + w + (c ? '' : '  got ' + JSON.stringify(g))); };
const U = (name, email, role, x) => Object.assign({ id: 'u' + email[0], name, email, role, active: true }, x || {}), OWN = U('Olive Owner', 'olive@example.test', 'Admin'), SEN = U('Sue Senior', 'sue@example.test', 'Project Manager'), PAT = U('Pat Pm', 'pat@example.test', 'Project Manager'), GONE = { active: false, departed: true };
const S = require('./subportal.js')._hub.sfEmails, job = { id: 'J1', postedBy: 'olive@example.test', pmEmail: 'pat@example.test' };
const run = async (j, us, senior, st, c) => { KV = { users: us, gc_senior_pm: senior ? { email: senior } : undefined }; STAFF = st === undefined ? [{ email: 'olive@example.test', role: 'admin', active: true }] : st; const real = Date.now; const t = real() + 60e3 * ++n * 60; Date.now = () => t; try { return (await S(j, c || [])).sort().join(' '); } finally { Date.now = real; n--; } };
let g = await run(job, [OWN, SEN, PAT], 'sue@example.test'); ok('the PM works here: the PM and who posted it, as before', g === 'olive@example.test pat@example.test', g);
g = await run(job, [OWN, SEN, Object.assign({}, PAT, GONE)], 'sue@example.test'); ok('the PM left: the Senior PM instead', g === 'olive@example.test sue@example.test', g);
g = await run({ id: 'J1', pmEmail: 'pat@example.test' }, [OWN, SEN, Object.assign({}, PAT, GONE)], ''); ok('the PM left, no Senior PM: the admins', g === 'olive@example.test', g);
g = await run({ id: 'J1', pmEmail: 'pat@example.test' }, [OWN, Object.assign({}, SEN, GONE), Object.assign({}, PAT, GONE)], 'sue@example.test'); ok('both left: the admins', g === 'olive@example.test', g);
g = await run({ id: 'J1' }, [OWN, SEN, Object.assign({}, PAT, GONE)], 'sue@example.test', undefined, [{ email: 'pat@example.test' }]); ok('left, and still a contact on the bid: the Senior PM', g === 'sue@example.test', g);
g = await run({ id: 'J1', pmEmail: 'pat@example.test' }, [OWN, Object.assign({}, PAT, GONE), PAT], ''); ok('hired again (one of two records is current): the PM', g === 'pat@example.test', g);
g = await run({ id: 'J1', pmEmail: 'estimating@example.test' }, [OWN], ''); ok('an address nobody knows stays', g === 'estimating@example.test', g);
g = await run(job, undefined, '', null); ok('the lists cannot be read: nothing changes', g === 'olive@example.test pat@example.test', g);
console.log('BIDLEFT: ' + (n - bad) + '/' + n); process.exit(bad ? 1 : 0);
