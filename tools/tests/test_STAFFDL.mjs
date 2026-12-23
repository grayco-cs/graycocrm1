// test_STAFFDL.mjs <build-dir> — patch STAFFDL (owner 12/21, signed in as Admin on the bid site: tapped "📎 UPDATED BOARD WALK.pdf" under a
// supplier's material quote on a job → the bar "We couldn't download this file. Please message <estimator> … " — the server answered file-url
// with 404 "No such file." because fileUrl only knew the job's own files (plans / specs / scopes / addenda), never a file attached to a row
// on the job (a supplier's quote, a sub's bid, a message, a question). Owner: "I am the admin, admin, PM and estimators can open their stuff".
// Offline: the REAL subportal.js on qaa_world's in-memory store. Made-up people, companies, jobs and files only.
//   A. staff (by role) open a supplier-quote attachment, a sub-bid attachment, a message attachment, a sub's paper; a staff-only plan
//   B. subs keep today's limits: a supplier opens its OWN quote file; another sub / supplier gets 404; a sub never gets a staff-only file
//   C. a file missing from storage → 410; for staff the message says it is missing from storage (re-upload), not "message the estimator"
//   D. the bid app's bar: staff never get "message the estimator / PM"; it never tells someone to message themselves
import path from 'path'; import crypto from 'crypto'; import fs from 'fs'; import os from 'os';
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, putRow } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
W.install();
const F = W.fns(BUILD);
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.7.' + (R.length % 200) + '.1' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };

const OWN = 'owner@grayco-cs.com', EST = 'est@grayco-cs.com', PM = 'pm@grayco-cs.com';
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('projects', []); W.H.cset('subs', []); W.H.cset('vendors', []);
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'u3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: EST, name: 'Demo Estimator', role: 'staff', active: true }, { email: PM, name: 'Demo PM', role: 'pm', active: true });
[OWN, EST, PM].forEach((e, i) => { putRow('users', 'st_' + i, { id: 'st_' + i, email: e, role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-st' + i }, { user_id: 'st_' + i, email: e }); ACC[e] = { pw: 'x', id: 'auth-st' + i }; });
const SUB = 'dan@demodrywall.test', SUB2 = 'olly@otherdemo.test', SUP = 'sam@demolumber.test', SUP2 = 'pat@demolumber2.test';
const mk = (id, role, email, extra) => { putRow('users', id, Object.assign({ id, role, approved: true, email, name: 'Demo ' + id, company: 'Demo Co ' + id, authUserId: 'auth-' + id, emailVerifiedAt: ago(500) }, extra || {}), { user_id: id, email }); ACC[email] = { pw: 'x', id: 'auth-' + id }; };
mk('u_sub', 'sub', SUB, { trades: ['Carpentry'] }); mk('u_sub2', 'sub', SUB2, { trades: ['Carpentry'] }); mk('u_sup', 'supplier', SUP); mk('u_sup2', 'supplier', SUP2);
const pdf = n => W.PDF(n, 900), J = 'j_boardwalk_demo';
const put = (ref, n) => STORE.set('subportal-files/' + ref, pdf(n || ref));
const PLAN = 'staff/plans/' + J + '/aaaa-A-101.pdf', LOCK = 'staff/plans/' + J + '/bbbb-Bid_Form.pdf';
const QF = 'u/u_sup/1a2b3c4d5e6f7a8b-UPDATED_BOARD_WALK.pdf', BF = 'u/u_sub/9f8e7d6c5b4a3f2e-Carpentry_bid.pdf', MF = 'u/u_sub/1111222233334444-photo.pdf', PAPER = 'u/u_sub/5555666677778888-COI.pdf';
[PLAN, LOCK, QF, BF, MF, PAPER].forEach(r => put(r));
putRow('jobs', J, { id: J, title: 'Demo Boardwalk', address: '1 Demo Pier', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(9), tradesSought: 'Carpentry', postedBy: OWN, postedAt: ago(300), suppliersCanQuote: true,
  estimatorEmail: EST, contacts: { estName: 'Demo Owner' }, plans: [{ name: 'A-101.pdf' }, { name: 'Bid Form.pdf', category: 'bidform', vis: 'staff' }] }, { job_id: J });
putRow('plans', J, { items: [{ name: 'A-101.pdf', type: 'application/pdf', size: 900, fileRef: PLAN }, { name: 'Bid Form.pdf', type: 'application/pdf', size: 900, fileRef: LOCK, category: 'bidform', vis: 'staff' }] }, { job_id: J });
putRow('invites', 'inv1', { id: 'inv1', jobId: J, email: SUB }, { job_id: J, email: SUB });
putRow('invites', 'inv2', { id: 'inv2', jobId: J, email: SUB2 }, { job_id: J, email: SUB2 });
/* the exact row the owner saw: a portal quote from a lumber supplier, "Sent — GrayCo is reviewing · 1 line(s)", $0.00, with the PDF under it */
putRow('mquotes', 'mq1', { id: 'mq1', jobId: J, userId: 'u_sup', userCompany: 'Demo Lumber', userName: 'Sam Demo', status: 'submitted', total: 0, lines: [{ id: 'l1', desc: 'Boardwalk decking', qty: 1, unit: 'LS' }],
  docs: [{ id: 'd1', name: 'UPDATED BOARD WALK.pdf', type: 'application/pdf', size: 900, fileRef: QF }], submittedAt: ago(3) }, { job_id: J, user_id: 'u_sup' });
putRow('bids', 'b1', { id: 'b1', jobId: J, userId: 'u_sub', userCompany: 'Demo Co u_sub', status: 'submitted', total: 1000, docs: [{ id: 'bd1', name: 'Carpentry bid.pdf', type: 'application/pdf', size: 900, fileRef: BF }] }, { job_id: J, user_id: 'u_sub' });
putRow('messages', 'm1', { id: 'm1', jobId: J, senderRole: 'sub', senderId: 'u_sub', text: 'photo attached', attachments: [{ name: 'photo.pdf', fileRef: MF }] }, { job_id: J, user_id: 'u_sub' });
putRow('subdocs', 'u_sub', { items: [{ id: 'p1', type: 'coi', fileName: 'COI.pdf', fileRef: PAPER, expires: DAY(200) }] }, { user_id: 'u_sub' });

const fu = (tok, ref, job) => call(tok, { action: 'file-url', jobId: job || J, fileRef: ref });
const T = { own: tokOf(OWN), est: tokOf(EST), pm: tokOf(PM), sub: tokOf(SUB), sub2: tokOf(SUB2), sup: tokOf(SUP), sup2: tokOf(SUP2) };

/* ════ A. staff ════ */
let r = await fu(T.own, QF);
ok('A1 the owner (Admin) opens "UPDATED BOARD WALK.pdf" attached to a supplier\'s material quote → a link (it was 404 "No such file.")', r.code === 200 && /^https:\/\//.test(r.j.file && r.j.file.url) && /UPDATED BOARD WALK/.test(r.j.file && r.j.file.name), r);
r = await fu(T.est, QF);
ok('A2 an estimator opens it too', r.code === 200, r);
r = await fu(T.pm, QF);
ok('A3 a PM (not assigned) opens it too — the bid app shows quotes to every staff member', r.code === 200, r);
const a4 = await fu(T.own, BF), a5 = await fu(T.own, MF), a6 = await fu(T.own, PAPER), a7 = await fu(T.own, LOCK), a8 = await fu(T.own, PLAN);
ok('A4 staff open a sub\'s bid attachment, a message attachment, a sub\'s paper (COI), a staff-only bid form and a plan', [a4, a5, a6, a7, a8].every(x => x.code === 200), [a4, a5, a6, a7, a8].map(x => x.code));
r = await fu(T.own, 'u/u_sub/0000000000000000-not_on_this_job.pdf');
ok('A5 a ref that is on nothing on the job is still 404', r.code === 404, r);

/* ════ B. subs keep today's limits ════ */
r = await fu(T.sup, QF);
ok('B1 the supplier opens its OWN quote file', r.code === 200, r);
const b2 = await fu(T.sup2, QF), b3 = await fu(T.sub, QF), b4 = await fu(T.sub2, BF), b5 = await fu(T.sub2, MF), b6 = await fu(T.sub2, PAPER);
ok('B2 another supplier / a sub never open someone else\'s quote, bid, message or paper → 404', [b2, b3, b4, b5, b6].every(x => x.code === 404), [b2, b3, b4, b5, b6].map(x => x.code));
const b7 = await fu(T.sub, LOCK), b8 = await fu(T.sup, LOCK);
ok('B3 a sub / supplier asking for a staff-only file (bid form) → 404', b7.code === 404 && b8.code === 404, [b7.code, b8.code]);
const b9 = await fu(T.sub, BF), b10 = await fu(T.sub, MF), b11 = await fu(T.sub, PAPER);
ok('B4 a sub opens its own bid file, its own message file and its own paper', b9.code === 200 && b10.code === 200 && b11.code === 200, [b9.code, b10.code, b11.code]);

/* ════ C. missing from storage ════ */
STORE.delete('subportal-files/' + QF);
const c1 = await fu(T.own, QF), c2 = await fu(T.sup, QF);
ok('C1 a quote file missing from storage → 410; staff are told it is missing from storage (re-upload), never "message the estimator"', c1.code === 410 && /missing from storage/i.test(c1.j.error || '') && /re-?upload/i.test(c1.j.error || '') && !/message/i.test(c1.j.error || ''), c1);
ok('C2 the supplier gets 410 with the plain sub message', c2.code === 410 && !/storage/i.test(c2.j.error || ''), c2);

/* ════ E. PLANHEAL (owner 12/23: Open on "018 C0.2B.pdf" of a job whose plans came in one ZIP → "missing from storage — re-upload it"; "files shouldn't be missing") ════ */
const zlib = await import('zlib'), crcT = [...Array(256)].map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const zipOf = L => { const A = [], C = []; let off = 0; for (const [n, d] of L) { const nm = Buffer.from(n), z = zlib.deflateRawSync(d), h = Buffer.alloc(30), c = Buffer.alloc(46); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc(d), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(nm.length, 26);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10); c.writeUInt32LE(crc(d), 16); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42); A.push(h, nm, z); C.push(c, nm); off += 30 + nm.length + z.length; }
  const cd = Buffer.concat(C), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(L.length, 8); e.writeUInt16LE(L.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16); return Buffer.concat([...A, cd, e]); };
const JZ = 'j_sidewalk_demo', DIR = 'Demo Park Sidewalk/Plans/Bid Documents/', c02b = pdf('018 C0.2B'), c03 = pdf('019 C0.3'), man = pdf('Project Manual');
putRow('jobs', JZ, { id: JZ, title: 'Demo Park Sidewalk', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(9), tradesSought: 'Carpentry', postedBy: OWN, postedAt: ago(30), plans: [] }, { job_id: JZ }); putRow('invites', 'inv3', { id: 'inv3', jobId: JZ, email: SUB }, { job_id: JZ, email: SUB });
let up = await call(T.own, { action: 'upload', name: 'Demo Park plans.zip', type: 'application/zip', size: 5000 }); STORE.set('subportal-files/' + up.j.path, zipOf([[DIR + '018 C0.2B.pdf', c02b], [DIR + '019 C0.3.pdf', c03], ['Demo Park Sidewalk/Specs/Bid Documents/Project Manual.pdf', man]]));
const im = await call(T.own, { action: 'plans-import', jobId: JZ, fileRef: up.j.path, name: 'Demo Park plans.zip', size: 5000 });
const its = () => W.DB.sp_rows.find(x => x.collection === 'plans' && x.job_id === JZ).data.items, refOf = n => its().find(x => x.name === n).fileRef, K = n => 'subportal-files/' + refOf(n);
ok('E1 the ZIP is unpacked onto the job, folders kept', im.code === 200 && its().length === 3 && /Plans \/ Bid Documents/.test(its()[0].category), im);
const all3 = ['018 C0.2B.pdf', '019 C0.3.pdf', 'Project Manual.pdf']; all3.forEach(n => STORE.delete(K(n)));
let e = await fu(T.own, refOf('018 C0.2B.pdf'), JZ); ok('E2 the file is gone from the store: Open still opens it (back from its ZIP, the very same bytes)', e.code === 200 && STORE.get(K('018 C0.2B.pdf')) && STORE.get(K('018 C0.2B.pdf')).equals(c02b), e);
ok('E3 the other lost files of that ZIP are back too', all3.every(n => STORE.has(K(n))));
STORE.delete(K('019 C0.3.pdf')); STORE.delete('subportal-files/' + up.j.path); const ex = its().find(x => x.name === '019 C0.3.pdf'); STORE.set('crm-files/' + ex.sha + '.pdf', c03);
e = await fu(T.sub, ex.fileRef, JZ); ok('E4 no ZIP any more: a sub opens it from the CRM\'s own copy', e.code === 200 && STORE.has(K('019 C0.3.pdf')), e);
STORE.delete(K('Project Manual.pdf')); STORE.set('crm-files/' + its().find(x => x.name === 'Project Manual.pdf').sha + '.pdf', pdf('something else')); e = await fu(T.own, refOf('Project Manual.pdf'), JZ);
ok('E5 a different file is never put in its place: the plain line', e.code === 410 && !STORE.has(K('Project Manual.pdf')), e);

/* ════ D. the bid app's bar ════ */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'staffdl-')), cp = path.join(tmp, 'dlfail.mjs');
fs.copyFileSync(path.join(BUILD, 'subportal-app/src/dlfail.js'), cp);
const D = await import('file://' + cp);
const job = { estimatorName: 'Wes Demo', pmName: 'Nick Demo', pmEmail: 'nick@grayco-cs.test' };
ok('D1 staffDlMessage exists (the staff bar text)', typeof D.staffDlMessage === 'function');
const m410 = D.staffDlMessage ? D.staffDlMessage({ status: 410, reason: '' }, false) : '', m404 = D.staffDlMessage ? D.staffDlMessage({ status: 404, reason: 'No such file.' }, false) : '';
ok('D2 staff, 410 → "missing from storage — re-upload it"; 404 → the real error; neither says "message"', /missing from storage/i.test(m410) && /re-?upload/i.test(m410) && /No such file/.test(m404) && !/message/i.test(m410 + m404), [m410, m404]);
const n = D.dlContacts(job, [], 'Wes Demo');
ok('D3 the bar never tells someone to message themselves (the viewer is the estimator → only the PM is named)', n.est === '' && n.pm === 'Nick Demo' && !/Wes Demo/.test(D.dlMessage(n, false)), n);
const n2 = D.dlContacts(job, []);
ok('D4 a sub still sees both names', n2.est === 'Wes Demo' && n2.pm === 'Nick Demo', n2);
const APP = fs.readFileSync(path.join(BUILD, 'subportal-app/src/App.jsx'), 'utf8');
ok('D5 the bar is told who is viewing (staff get the staff text, no 💬 Message them)', /function DlFailBar\(\{[^}]*\buser\b/.test(APP) && /staffDlMessage\(/.test(APP) && /<DlFailBar[^>]*user=\{user\}/.test(APP));

const pass = R.filter(Boolean).length;
console.log(`\n${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
