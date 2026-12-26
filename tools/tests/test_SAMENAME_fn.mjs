/* Two customers with the same name: a sign-in opens only the person's own jobs, whatever the name says. Runs the real portal-access.js
   (which jobs a sign-in opens, the c-jobs call of a phone that is already signed in) and the readers that fill in or mail a contact. */
import crypto from 'crypto';
import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const W = await import('./custportal_world.mjs'); W.setDay(); W.seedSample({ photos: 0, crmDocs: false });
const PA = require(W.FNDIR + '/portal-access.js'), C = require(W.FNDIR + '/portal.js')._core;
let bad = 0; const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x))); if (!c) bad++; };
const A = 'john1@example.com', B = 'john2@example.com';
const cu = [{ id: 'C1', name: 'John Smith', email: A, phone: '901-555-0101' }, { id: 'C2', name: 'John Smith', email: B, phone: '901-555-0102' }];
const job = (id, o) => Object.assign({ id, name: 'Job ' + id, client: 'John Smith', address: id + ' Oak St, Memphis, TN 38104', status: 'active', contract: 9000 }, o);
const id = e => /@/.test(e) ? { kind: 'email', value: e, key: 'e:' + e } : { kind: 'phone', value: e, key: 'p:' + e };
function world(custs, jobs){ W.put('customers', custs); W.put('projects', jobs); W.TABLES.gc_portal = jobs.map(p => ({ token: W.tok(), project_id: p.id, revoked: false, created_at: '2026-10-01T00:00:00Z' })); W.TABLES.gc_portal_session = []; PA._addr.reset(); }
const opens = async e => { const m = await PA._match.customerMatch(await PA._acct.crmData(true), id(e)); return m ? m.pids.slice().sort().join() : ''; };
let r;
world(cu, [job('J1', { customerId: 'C1', clientEmail: A }), job('J2', { customerId: 'C2', clientEmail: B })]);
r = [await opens(A), await opens(B), await opens('9015550101'), await opens('9015550102')]; ok(r.join('|') === 'J1|J2|J1|J2', 'each with their number and e-mail on the job: each sees only their own', r);
world(cu, [job('J1', { customerId: 'C1' }), job('J2', { customerId: 'C2' })]);
r = [await opens(A), await opens(B)]; ok(r.join('|') === 'J1|J2', 'no e-mail on the jobs: the customer number decides, and the second one can sign in too', r);
world(cu, [job('J1', { customerId: 'C1' }), job('J2')]);
r = [await opens(A), await opens(B)]; ok(r.join('|') === 'J1|', 'a job with only the name, and two people have it: nobody gets in by the name', r);
world(cu.slice(0, 1), [job('J2', { clientEmail: B })]);
r = [await opens(A), await opens(B)]; ok(r.join('|') === '|J2', 'one record with the name, but the job\'s own e-mail is somebody else: only that e-mail', r);
world(cu.slice(0, 1), [job('J1')]);
r = [await opens(A)]; ok(r.join() === 'J1', 'one customer with the name, nothing else on the job: opens as before', r);
world([cu[0], Object.assign({}, cu[0], { id: 'C9' })], [job('J1')]);
r = [await opens(A)]; ok(r.join() === 'J1', 'the same person twice in the list (same e-mail): opens as before', r);

/* a phone that signed in before the fix and holds both jobs */
const sess = async (e, pids) => { const st = W.tok(), hm = crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || 'gc').update(id(e).key).digest('hex');
  W.TABLES.gc_portal_session = [{ id: W.sha(st), kind: 'customer', ident: hm, links: pids.map(x => W.TABLES.gc_portal.find(l => l.project_id === x).token), created_at: '2026-10-01T00:00:00Z', expires_at: '2027-10-01T00:00:00Z', revoked: false }];
  const q = await PA.handler({ httpMethod: 'POST', headers: { 'x-portal-session': st, 'x-nf-client-connection-ip': '1.1.1.1' }, body: JSON.stringify({ action: 'c-jobs' }) }); const o = JSON.parse(q.body), row = W.TABLES.gc_portal_session[0];
  return { jobs: (o.jobs || []).map(j => j.id).sort().join(), saved: row.links.map(t => W.TABLES.gc_portal.find(l => l.token === t).project_id).sort().join(), off: row.revoked, code: q.statusCode }; };
world(cu, [job('J1', { customerId: 'C1', clientEmail: A }), job('J2', { customerId: 'C2', clientEmail: B })]); await PA._acct.crmData(true);
r = await sess(A, ['J1', 'J2']); ok(r.jobs === 'J1' && r.saved === 'J1' && !r.off, 'a phone still signed in from before: the other man\'s job is gone from the list and from the saved sign-in', r);
r = await sess(A, ['J2']); ok(!r.jobs && r.off === true, 'a sign-in that holds only the other man\'s job ends', r);
r = await sess(B, ['J2']); ok(r.jobs === 'J2' && r.saved === 'J2', 'the right man keeps his', r);
r = await sess('old@example.com', ['J1']); ok(r.jobs === 'J1', 'an e-mail that was changed on the job since: stays signed in as before', r);
/* contacts filled in or mailed */
const d = { customers: cu, projects: [] }, p2 = { id: 'J2', client: 'John Smith', customerId: 'C2' }, p0 = { id: 'J3', client: 'John Smith' };
const S = f => require(W.FNDIR + '/_lib/' + f);
ok(S('autoemail.js').customerOf && S('autoemail.js').customerOf(d, p2).email === B && !S('autoemail.js').customerOf(d, p0).email, 'an automatic e-mail goes to the job\'s own customer, or to nobody when it is not certain');
ok(S('addrsign.js').emailsOf(p2, cu).join() === B && !S('addrsign.js').emailsOf(p0, cu).length, 'the address sign-in sends the code to the job\'s own customer');
ok(S('portalteam.js').custOf(p2, cu).id === 'C2' && !S('portalteam.js').custOf(p0, cu).id, 'the household / team belongs to the job\'s own customer');
ok(C.custRecOf(d, p2).id === 'C2', 'the portal defaults: the job\'s own customer');
const v = await C.buildView(Object.assign({}, await C.crmData(true), { customers: cu }), job('J2', { customerId: 'C2' }), { noGateQueue: true }); ok(v.customer.email === B && /0102/.test(v.customer.phone), 'the portal page shows the job\'s own customer\'s e-mail and phone', v.customer);
/* a second, empty copy of the same customer (no e-mail, no phone) is not another person: the sign-in stays */
const E = o => Object.assign({ id: 'C8', name: 'John Smith' }, o), full = Object.assign({}, cu[0], { address: '5 Oak St, Memphis TN' });
world([cu[0], E()], [job('J1')]); r = [await opens(A)]; ok(r.join() === 'J1', 'an empty copy in the list, the job has no number: the sign-in opens it', r);
world([E(), cu[0]], [job('J1', { customerId: 'C8' })]); r = [await opens(A)]; ok(r.join() === 'J1', 'the job\'s number points to the empty copy: the sign-in opens it', r);
await PA._acct.crmData(true); r = await sess(A, ['J1']); ok(r.jobs === 'J1' && !r.off, 'and a phone that is signed in stays signed in', r);
world([cu[0], cu[1], E()], [job('J1', { customerId: 'C8' }), job('J2')]); r = [await opens(A), await opens(B)]; ok(r.join('|') === '|', 'two real people and an empty copy: nobody gets in by the name', r);
world([full, E({ address: '77 Pine Rd, Memphis TN' })], [job('J1', { customerId: 'C8' })]); r = [await opens(A)]; ok(r.join() === '', 'the record without contacts has another address: another person, no sign-in', r);
world([cu[0], E()], [job('J1', { customerId: 'C8', clientEmail: B })]); r = [await opens(A), await opens(B)]; ok(r.join('|') === '|J1', 'the job\'s own e-mail is somebody else: only that e-mail', r);
const PC = S('portalcfg.js'); ok(PC.custKey({ customers: cu }, p2) === 'c:C2', 'the portal picks of a job: the customer number first', PC.custKey({ customers: cu }, p2));
/* the customer statement: the customer number first, never two people's invoices */
const ST = S('statement.js'), bill = (id, pid, o) => Object.assign({ id, type: 'client', pid, client: 'John Smith', invNum: id, amt: 100, date: '2026-10-01', status: 'sent' }, o), sd = c => ({ customers: c, projects: [job('J1', { customerId: 'C1' }), job('J2', { customerId: 'C2' })], invs: [bill('N1', 'J1'), bill('N2', 'J2')] });
const nos = x => x.open.map(o => o.ref).sort().join(), T = { to: '2026-11-01', today: '2026-11-01' };
let q = ST.build(sd(cu), Object.assign({ customerId: 'C2' }, T)); ok(nos(q) === 'N2' && q.customer.email === B, 'a statement by customer number: only his invoices, his e-mail', [nos(q), q.customer]);
q = ST.build(sd(cu), Object.assign({ pid: 'J2' }, T)); ok(nos(q) === 'N2' && q.customer.email === B, 'a statement from the job: the job\'s own customer', [nos(q), q.customer]);
q = ST.build(sd(cu), Object.assign({ customer: 'John Smith' }, T)); ok(!q.invoiceCount && q.sameName === 2, 'by a name two people have: no invoices, and it says so', [nos(q), q.sameName]);
q = ST.build(sd([cu[0], E({ id: 'C2' })]), Object.assign({ customer: 'John Smith' }, T)); ok(nos(q) === 'N1,N2' && q.customer.email === A, 'one person with an empty copy: all their invoices, as before', [nos(q), q.customer]);
q = ST.build(Object.assign(sd([]), { invs: [bill('N1', 'J1'), bill('N3', '')] }), Object.assign({ customer: 'John Smith' }, T)); ok(nos(q) === 'N1,N3', 'nobody in the customer list: by the name, as before', nos(q));
console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
