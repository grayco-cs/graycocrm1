/* test_REALTORREF_fn.mjs [repo] — owner 12/24: "Realtors get the referral program too".
   Offline (custportal_world.mjs), made-up people. A realtor on a residential job's portal has their OWN membership (the e-mail they confirmed), never the
   job customer's credit; and the other way round. A paid realtor partner gets the partner fee, no credit on top. */
import { createRequire } from 'module'; import path from 'path'; import crypto from 'crypto'; import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) pass++; else fail++; console.log((c ? '  ok ' : '  FAIL ') + m + (c || i === undefined ? '' : ' ' + JSON.stringify(i).slice(0, 420))); };
const part = async (t, f) => { console.log(t); try { await f(); } catch (e) { ok(false, t + ' stopped: ' + (e && e.message)); } };
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href), S = W.S;
const lib = f => require(path.join(W.FNDIR, '_lib', f + '.js')), R = lib('referral'), H = lib('greetname').hmac, M2 = lib('mkt2');
W.setAt('2027-01-12T16:00:00Z'); W.seedSample({ photos: 5, crmDocs: false }); W.resetCaches();
const key = W.get('projects') ? 'projects' : 'gc_projects', base = JSON.stringify(W.get(key));
const setJob = o => { const l = JSON.parse(base); l.forEach(j => { if (j.id === S.pid) Object.assign(j, o); }); W.put(key, l); W.resetCaches(); };
const RITA = 'rita.realtor@example.com', RP = '901-555-0177';
const row = (id, o, keys) => Object.assign({ id, pid: S.pid, kind: 'other', who: 'realtor', status: 'granted', name: 'Rita Realtor', email: RITA, phone: RP, grant: { pid: S.pid, pids: [S.pid], keys: keys || ['e:' + ((o || {}).email || RITA), 'p:9015550177'], at: new Date().toISOString() } }, o || {});
const signups = l => { W.put('gc_portal_signups', l); W.resetCaches(); };
const partners = l => { const d = W.get('gc_mkt_v1') || {}; d.partners = {}; l.forEach(p => { d.partners[p.id] = p; }); W.put('gc_mkt_v1', d); if (M2._rpReset) M2._rpReset(); };
const sess = W.tok(), hd = { 'x-portal-session': sess };
const as = k => { W.TABLES.gc_portal_session = [{ id: crypto.createHash('sha256').update(sess).digest('hex'), kind: 'customer', links: [S.link], expires_at: new Date(Date.now() + 864e5).toISOString(), revoked: false, ident: H(k) }]; };
const clean = () => (W.TABLES.gc_portal || []).forEach(r => { delete r.ident; });
const call = async (fn, b, h) => { const r = await W.handlerCall(fn, Object.assign({ projectId: S.pid }, b), h || hd); clean(); return r; };
const ref = (b, h) => call('portal', Object.assign({ action: 'referral' }, b), h), LINK = { 'x-portal-token': S.link };
const see = async () => { const v = await call('portal', { action: 'view' }), c = await ref({ op: 'state' }); return { st: v.status, viewer: v.data && v.data.viewer, show: !!(v.data && v.data.show && v.data.show.referral), card: !!(c.data && c.data.ok), d: c.data }; };
const BI = require(path.join(W.FNDIR, 'bid-inbox.js'))._lib, inbox = async () => (await BI.kvGet(BI.KV)) || [];
const putM = l => BI.kvCas(R.K.members, () => l);
const member = async e => (await R.members()).find(m => m.email === e);
let r, x;
await part('1 her own membership on a residential job', async () => {
  setJob({ jobType: 'Residential' }); signups([row('SU_R')]); as('e:' + RITA);
  r = await see(); ok(r.st === 200 && r.viewer === 'guest' && r.show && r.card && r.d.realtor === true, 'a realtor sees the referral program (still an invited guest)', r);
  ok(r.d && !r.d.member && r.d.you && r.d.you.email === RITA && !JSON.stringify(r.d).includes(S.customer.email) && /Every client or friend you refer/.test(r.d.program.text), 'her own name and e-mail, realtor wording, nothing of the customer', r.d);
  await ref({ op: 'join' }, LINK); const cm = await member(S.customer.email.toLowerCase()); await R.earn({ memberId: cm.id, amount: 300, note: 'test', key: 't1' });
  const cb = await R.balance(cm.id); ok(cb === 300, 'made-up: the customer has $300', cb);
  r = await see(); ok(r.card && !r.d.member && !/R-[A-Z0-9]{6}/.test(JSON.stringify(r.d)), 'she does not see the customer\'s membership or credit', r.d);
  x = await ref({ op: 'join', name: 'Somebody Else', email: S.customer.email, phone: S.customer.phone });
  const rm = await member(RITA); ok(x.data.ok && rm && rm.id !== cm.id && rm.name === 'Rita Realtor' && !rm.pid && !rm.phone, 'join: made from her sign-in, not from what was typed; no job and no unconfirmed phone kept', { x: x.data, rm });
  x = await ref({ op: 'refer', referred: { name: 'Fran Friendly', phone: '901-555-0161', address: '12 Test Ln' } });
  let rf = await R.referrals(); ok(x.data.ok && rf.length === 1 && rf[0].memberId === rm.id, 'a referral counts for her', rf);
  x = await call('portal-sign', { action: 'refer', name: 'Gus Goodneighbor', phone: '901-555-0162', address: '14 Test Ln' });
  rf = await R.referrals(); const gl = (await inbox()).find(i => /Gus Goodneighbor/.test(JSON.stringify(i)));
  ok(x.status === 200 && rf.filter(q => q.memberId === rm.id).length === 2 && !rf.some(q => q.memberId === cm.id), '"Refer a friend" counts for her too, not for the customer', { x, rf });
  ok(gl && /Rita Realtor/.test(JSON.stringify(gl)) && !JSON.stringify(gl).includes(S.customer.name), 'the lead says Rita Realtor, not the customer', gl);
  await R.earn({ memberId: rm.id, amount: 200, note: 'test', key: 't2' }); r = await see(); ok(r.d.balance === 200, 'she sees her own credit', r.d.balance);
  for (const b of [{ op: 'use', amount: 100 }, { op: 'redeem', code: 'GC-AAAA-BBBB-CCCC' }]) { x = await ref(b); ok(x.status === 403 && !x.data.ok, b.op + ' on somebody else\'s job is refused', x); }
  const n = W.RESEND.length; x = await ref({ op: 'gift', amount: 50, nonce: 'n1' }); const ml = W.RESEND.slice(n).map(m => [].concat(m.to || []).join());
  ok(x.data.ok && x.data.gift && (await R.balance(rm.id)) === 150 && (await R.balance(cm.id)) === 300 && ml.includes(RITA) && !ml.some(t => t.includes(S.customer.email)), 'a gift code: from her credit, mailed to her', { x: x.data, ml });
  x = await ref({ op: 'state' }, LINK); ok(x.data.balance === 300 && !JSON.stringify(x.data).includes(rm.code) && !/Fran|Gus/.test(JSON.stringify(x.data)), 'the customer sees only their own', x.data);
});
await part('2 nobody takes over somebody else\'s membership', async () => {
  const rm = await member(RITA), KEEP = JSON.stringify(rm);
  await putM((await R.members()).filter(m => m.email === RITA));
  x = await ref({ op: 'join', name: 'A Customer', email: RITA, phone: RP }, LINK);
  ok(x.data.ok && x.data.balance === 0 && x.data.member.code !== rm.code && JSON.stringify(await member(RITA)) === KEEP, 'the customer types the realtor\'s e-mail: gets their own account, hers is untouched', x.data);
  const all = await R.members(); await putM(all.map(m => m.email === RITA ? Object.assign({}, m, { pid: S.pid }) : m)); r = await see(); ok(!r.card, 'her e-mail is on this job\'s own membership: closed, call the office', r.d); await putM(all);
  signups([row('SU_R'), row('SU_X', { name: 'Xavier Other', email: 'xavier@example.com', who: '', kind: 'customer' }, ['e:xavier@example.com', 'p:9015550177'])]); as('p:9015550177'); r = await see(); ok(!r.card && !JSON.stringify(r.d).includes(rm.code), 'signed in with a phone somebody only typed: closed', r);
});
await part('3 who is and is not a realtor', async () => {
  signups([row('SU_R', { who: '' })]); as('e:' + RITA); r = await see(); ok(r.viewer === 'guest' && !r.show && !r.card, 'another invited person: still hidden', r);
  partners([{ id: 'P1', code: 'RITA1', name: 'Rita Realtor', email: RITA, type: 'realtor', status: 'active' }]); r = await see(); ok(r.show && r.card && r.d.realtor, 'an active realtor partner with the same e-mail counts', r);
  for (const [t, o] of [['pending', { status: 'pending' }], ['another type', { type: 'insurance' }]]) { partners([Object.assign({ id: 'P1', code: 'RITA1', name: 'Rita', email: RITA, type: 'realtor', status: 'active' }, o)]); r = await see(); ok(!r.show && !r.card, 'a partner who is ' + t + ': no', r); }
  partners([]); signups([row('SU_R')]); setJob({ jobType: 'Residential', isInsurance: true, adjusterEmail: RITA }); r = await see(); ok(r.viewer === 'ins' && !r.show && !r.card, 'the job\'s adjuster stays the adjuster, even marked Realtor', r);
  setJob({ jobType: 'Residential', clientEmail: RITA }); r = await see(); ok(r.viewer === 'home' && r.card && !r.d.realtor, 'on her own house she is the customer', r);
  for (const [t, o] of [['commercial job', { type: 'Commercial TI', jobType: 'Commercial' }], ['GC job', { gcJob: true, jobType: 'Commercial' }]]) { setJob(o); r = await see(); x = await call('portal-sign', { action: 'refer', name: 'No One', phone: '901-555-0163' }); ok(!r.show && !r.card && x.status === 403, t + ': hidden and refused', { r, x: x.status }); }
  setJob({ jobType: 'Residential' }); const real = globalThis.fetch;
  for (const [t, bad, su] of [['sign-up list', /gc_portal_signups/, row('SU_R')], ['partner list', /gc_mkt_v1/, row('SU_R', { who: '' })]]) { signups([su]); if (M2._rpReset) M2._rpReset(); globalThis.fetch = (u, o) => bad.test(decodeURIComponent(String(u))) ? Promise.resolve(new Response('{}', { status: 503 })) : real(u, o); r = await see(); x = await call('portal-sign', { action: 'refer', name: 'No One', phone: '901-555-0163' }); globalThis.fetch = real; ok(!r.card && x.status === 403, t + ' not readable: closed', { r, x: x.status }); }
  W.resetCaches(); if (M2._rpReset) M2._rpReset();
});
await part('4 a customer elsewhere and a realtor here = one own account', async () => {
  const l = JSON.parse(base); l.push({ id: 'PRITA', name: 'Rita Bath', client: 'Rita Realtor', clientEmail: RITA, address: '5 Rita Rd', jobType: 'Residential', status: 'active' }); W.put(key, l); W.resetCaches(); signups([row('SU_R')]); as('e:' + RITA);
  await putM((await R.members()).map(m => m.email === RITA ? Object.assign(m, { pid: 'PRITA' }) : m)); const n = (await R.members()).length; x = await ref({ op: 'join' });
  ok(x.data.ok && x.data.member.code === (await member(RITA)).code && x.data.balance === 150 && (await R.members()).length === n, 'the same account and credit, no second one', x.data);
});
await part('5 never the partner fee and the credit for one person', async () => {
  const rm = await member(RITA); partners([{ id: 'P1', code: 'RITA1', name: 'Rita Realtor', email: RITA, type: 'realtor', status: 'active', fee: 100 }]);
  await ref({ op: 'refer', referred: { name: 'Hal Linkclick', phone: '901-555-0164', email: 'hal@example.com', address: '16 Test Ln' } });
  const hl = (await inbox()).find(i => /Hal Linkclick/.test(JSON.stringify(i))); ok(/"partnerCode":"RITA1"/.test(JSON.stringify(hl)), 'the lead carries her partner code (the fee list)', hl);
  await R.saveSettings(Object.assign({}, await R.settings(), { auto: 'ask' }));
  const ps = W.get(key), at = new Date(Date.now()).toISOString(); ps.push({ id: 'PHAL', name: 'Hal Roof', client: 'Hal Linkclick', clientEmail: 'hal@example.com', clientPhone: '901-555-0164', address: '16 Test Ln', jobType: 'Residential', status: 'active', contract: 18000, createdAt: at, contractStatus: 'signed', contractSignedAt: at, statusChangedAt: at });
  ps.push({ id: 'PFRAN', name: 'Fran Roof', client: 'Fran Friendly', clientPhone: '901-555-0161', address: '12 Test Ln', jobType: 'Residential', status: 'active', contract: 18000, createdAt: at, contractStatus: 'signed', contractSignedAt: at, statusChangedAt: at }); W.put(key, ps);
  const day = at.slice(0, 10), iv = W.get('invs') || []; for (const p of ['PHAL', 'PFRAN']) iv.push({ id: 'IV' + p, pid: p, invNum: p, type: 'client', amt: 6000, status: 'Paid', date: day, paidDate: day, payMethod: 'Check' }); W.put('invs', iv); W.resetCaches();
  const waiting = () => (W.get('gc_approval_queue') || []).filter(q => q.kind === 'refcredit' && q.status === 'waiting'), real = globalThis.fetch;
  globalThis.fetch = (u, o) => /gc_mkt_v1/.test(decodeURIComponent(String(u))) ? Promise.resolve(new Response('{}', { status: 503 })) : real(u, o); await R.sweep({ force: true }); globalThis.fetch = real;
  ok(waiting().length === 0 && (await R.referrals()).every(q => q.status !== 'closed'), 'the partner list cannot be read: nothing proposed, nothing closed', waiting());
  partners([{ id: 'P1', code: 'RITA1', name: 'Rita Realtor', email: RITA, type: 'realtor', status: 'paused' }]); await R.sweep({ force: true });
  const hr = (await R.referrals()).find(q => /Hal/.test(q.name)), wc = waiting();
  ok(hr.status === 'closed' && /partner fee/.test(hr.closedWhy) && wc.length === 1 && !wc.some(q => q.meta.referralId === hr.id), 'Hal: closed with the reason (even if the partner was paused later); Fran, from before: a credit card waits', { hr, wc: wc.length });
  const td = () => (W.get('gc_office_tasks') || []).filter(t => /Hal Linkclick/.test(JSON.stringify(t)) && /partner fee/.test(JSON.stringify(t))); ok(td().length === 1, 'the office sees why, once', td());
  partners([{ id: 'P1', code: 'RITA1', name: 'Rita Realtor', email: RITA, type: 'realtor', status: 'active' }]); const b0 = await R.balance(rm.id);
  x = await W.handlerCall('portal', { action: 'approval', op: 'approve', id: wc[0] && wc[0].id }, { Authorization: 'Bearer good-admin' }); ok((await R.balance(rm.id)) === b0 && /partner/.test(JSON.stringify(x.data)), 'she became a partner while the card waited: approving adds no credit and says why', x.data);
  await R.sweep({ force: true }); ok(td().length === 1, 'the next check adds nothing'); x = await ref({ op: 'state' }); ok(x.data.referrals.some(q => /partner fee/.test(q.status)), 'her own list says the partner fee applies', x.data.referrals);
});
await part('6 sign-up and staff', async () => {
  partners([]); signups([]); const pa = (a, b, h) => W.handlerCall('portal-access', Object.assign({ action: a }, b), h || {});
  x = await pa('su-start', { kind: 'other', who: 'realtor', name: 'Rob Realtor', email: 'rob@example.com', phone: '', message: 'My clients at 12 Test Ln' }); let u = (W.get('gc_portal_signups') || []).find(q => q.email === 'rob@example.com'); ok(x.data.ok && u && u.who === 'realtor', '"Other" + Realtor is kept', { x: x.data, u });
  await pa('su-start', { kind: 'customer', who: 'realtor', name: 'Cal Customer', email: 'cal@example.com', phone: '901-555-0166', address: '1 Test Ln' }); u = (W.get('gc_portal_signups') || []).find(q => q.email === 'cal@example.com'); ok(u && !u.who, 'only for "Other"', u);
  const A = { Authorization: 'Bearer good-admin' }, P = { Authorization: 'Bearer good-pm' };
  signups([row('SU_G', { who: '' }), row('SU_T', { who: 'realtor', status: 'todo', email: 'rob@example.com', name: 'Rob Realtor', grant: null }), row('SU_O', { who: '', status: 'todo', email: 'val@example.com', name: 'Val', grant: null })]);
  x = await pa('s-su-who', { id: 'SU_G', who: 'realtor' }, P); ok(!x.data.ok && !W.get('gc_portal_signups')[0].who, 'a PM cannot set it', x); x = await pa('s-su-who', { id: 'SU_G', who: 'realtor' }); ok(!x.data.ok, 'nor somebody who is not staff', x.status);
  x = await pa('s-su-who', { id: 'SU_G', who: 'realtor' }, A); ok(x.data.ok && W.get('gc_portal_signups').find(q => q.id === 'SU_G').who === 'realtor', 'an admin sets Realtor on somebody already let in', x); as('e:' + RITA); r = await see(); ok(r.card && r.d.realtor, '… and they have it on their next visit', r);
  x = await pa('s-su-link', { projectId: S.pid }, A); ok((x.data.signups || []).some(q => q.id === 'SU_G' && q.who === 'realtor'), 'the job\'s list says so', x.data.signups);
  x = await pa('s-su-match', { id: 'SU_O', pids: [S.pid] }, A); ok(!x.data.ok, 'an "Other" who is not a realtor is not matched to a job', x.data);
  x = await pa('s-su-match', { id: 'SU_T', pids: [S.pid] }, A); ok(x.data.ok, 'the office lets a realtor in to a job', x.data); as('e:rob@example.com'); r = await see(); ok(r.viewer === 'guest' && r.card && r.d.you.email === 'rob@example.com', '… as an invited guest with his own program', r);
});
console.log((fail ? 'REALTORREF: ' + fail + ' failed of ' : 'REALTORREF: all passed ') + (pass + fail)); process.exit(fail ? 1 : 0);
