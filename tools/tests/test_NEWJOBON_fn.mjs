/* A customer stays signed in on the phone; GrayCo makes a second job for them: it is on the list the next time the portal opens, and stays. Not for
   another customer with the same name, a removed link, a team member, or a sign-in with only the address. Real portal-access.js, made-up people.
   run: TZ=America/Chicago node tools/tests/test_NEWJOBON_fn.mjs */
import crypto from 'crypto'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const W = await import('./custportal_world.mjs'); W.setDay(); W.seedSample({ photos: 0, crmDocs: false }); const PA = require(W.FNDIR + '/portal-access.js');
let bad = 0; const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x))); if (!c) bad++; };
const A = 'john1@example.com', B = 'john2@example.com', CU = [{ id: 'C1', name: 'John Smith', email: A, phone: '901-555-0101' }, { id: 'C2', name: 'John Smith', email: B, phone: '901-555-0102' }];
const job = (id, o) => Object.assign({ id, name: 'Job ' + id, client: 'John Smith', address: id + ' Oak St, Memphis, TN 38104', status: 'active', contract: 9000 }, o);
const hm = e => crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || 'gc').update('e:' + e).digest('hex'), lk = (p, off) => ({ token: W.tok(), project_id: p, revoked: !!off, created_at: '2026-10-01T00:00:00Z' });
let st, SES; const J1 = job('J1', { customerId: 'C1', clientEmail: A }), J3 = job('J3', { customerId: 'C1', clientEmail: A });
async function start(o){ o = o || {}; st = W.tok(); W.put('customers', CU); W.put('projects', [J1]); W.TABLES.gc_portal = [lk('J1')]; W.TABLES.gc_portal_lock = []; SES = { id: W.sha(st), kind: 'customer', ident: o.ident === undefined ? hm(A) : o.ident, links: [W.TABLES.gc_portal[0].token], created_at: '2026-10-01T00:00:00Z', expires_at: '2027-10-01T00:00:00Z', revoked: false }; W.TABLES.gc_portal_session = [SES]; PA._addr.reset(); await PA._acct.crmData(true); }
async function add(jobs, links){ W.put('projects', [J1].concat(jobs)); W.TABLES.gc_portal = W.TABLES.gc_portal.concat(links); PA._addr.reset(); await PA._acct.crmData(true); }
const list = async () => { const q = await PA.handler({ httpMethod: 'POST', headers: { 'x-portal-session': st, 'x-nf-client-connection-ip': '1.1.1.1' }, body: JSON.stringify({ action: 'c-jobs' }) }); return (JSON.parse(q.body).jobs || []).map(j => j.id).sort().join(); };
const saved = () => W.TABLES.gc_portal_session[0].links.map(t => (W.TABLES.gc_portal.find(l => l.token === t) || {}).project_id).sort().join();
await start(); let r = await list(); ok(r === 'J1', 'signed in, one job', r);
await add([J3], [lk('J3')]); r = await list(); ok(r === 'J1,J3' && saved() === 'J1,J3', 'a second job with its link: it is there, and saved on the sign-in (the job page opens it)', [r, saved()]);
r = await list(); ok(r === 'J1,J3' && saved() === 'J1,J3', 'opened again: the same two', [r, saved()]);
W.TABLES.gc_portal[1].revoked = true; W.TABLES.gc_portal.push(lk('J3')); r = await list(); ok(r === 'J1', 'GrayCo turned that link off (and made a new one): it does not come back by itself', r);
await start(); await add([J3], [lk('J3', true)]); r = await list(); ok(r === 'J1', 'a job with its link off: not shown', r);
await start(); await add([job('J2', { customerId: 'C2', clientEmail: B }), job('J4')], [lk('J2'), lk('J4')]); r = await list(); ok(r === 'J1', 'another customer with the same name, and a job with only the name: never', r);
await start({ ident: hm('helper@example.com') }); await add([J3], [lk('J3')]); r = await list(); ok(r === 'J1', 'a team member or somebody whose e-mail is not on the job: only what they were given', r);
await start({ ident: null }); await add([J3], [lk('J3')]); r = await list(); ok(r === 'J1', 'opened with the job link only: that job only', r);
await start(); W.TABLES.gc_portal_lock = [{ id: 'av:' + SES.id, fails: 1 }]; await add([J3], [lk('J3')]); r = await list(); ok(r === 'J1', 'a sign-in with only the address and 4 digits: nothing more opens', r);
console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
