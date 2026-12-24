/* test_REFWHO_fn.mjs [repo] — owner 12/24: the referral program is "only hidden for GCs, commercial customers. It's shown for all residential … including insurance jobs".
   Offline (custportal_world.mjs), made-up people. The page (view.show.referral) and both doors (portal action referral, portal-sign refer) must agree. */
import { createRequire } from 'module'; import path from 'path'; import crypto from 'crypto'; import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url), ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) pass++; else fail++; console.log((c ? '  ok ' : '  FAIL ') + m + (c || i === undefined ? '' : ' ' + JSON.stringify(i).slice(0, 300))); };
const W = await import(pathToFileURL(path.join(ROOT, 'tools/tests/custportal_world.mjs')).href), S = W.S;
W.setAt('2027-01-12T16:00:00Z'); W.seedSample({ photos: 5, crmDocs: false }); W.resetCaches();
const jobs0 = W.get('projects'), key = jobs0 ? 'projects' : 'gc_projects', base = JSON.stringify(W.get(key));
const setJob = o => { const l = JSON.parse(base); l.forEach(j => { if (j.id === S.pid) { for (const k of Object.keys(o)) j[k] = o[k]; } }); W.put(key, l); W.resetCaches(); };
const FR = { name: 'Fran Friendly', phone: '901-555-0161', address: '12 Test Ln', note: 'Roof' };
async function look(h){ h = h || { 'x-portal-token': S.link }; const v = await W.handlerCall('portal', { action: 'view', projectId: S.pid }, h); (W.TABLES.gc_portal || []).forEach(r => { delete r.ident; });
  const c = await W.handlerCall('portal', { action: 'referral', op: 'state', projectId: S.pid }, h); (W.TABLES.gc_portal || []).forEach(r => { delete r.ident; });
  return { show: !!(v.data && v.data.show && v.data.show.referral), card: !!(c.data && c.data.ok), st: v.status, viewer: v.data && v.data.viewer }; }
for (const [t, o, want] of [['residential roof', {}, true], ['insurance job (fire)', { type: 'Fire damage', jobType: '', isInsurance: true, claimNumber: 'TEST-1' }, true], ['insurance job marked Residential', { jobType: 'Residential', isInsurance: true }, true],
  ['commercial job', { type: 'Commercial TI', jobType: 'Commercial' }, false], ['GC job (we are the sub)', { gcJob: true, jobType: 'Commercial' }, false], ['company customer', { client: 'Sample Holdings LLC', type: 'Office build-out', jobType: 'Commercial' }, false]]) {
  setJob(o); const r = await look(); ok(r.st === 200 && r.show === want && r.card === want, t + ': ' + (want ? 'shown' : 'hidden') + ' on the page and at the door', r); }
setJob({ gcJob: true, jobType: 'Commercial' }); let r = await W.handlerCall('portal-sign', Object.assign({ action: 'refer' }, FR), { 'x-portal-token': S.link }); ok(r.status === 403, 'GC job: "Refer a friend" is refused', r.status);
/* people who are not the customer, on a residential insurance job */
const sess = W.tok(), who = async (job, ident) => { setJob(Object.assign({ jobType: 'Residential', isInsurance: true }, job)); W.TABLES.gc_portal_session = [{ id: crypto.createHash('sha256').update(sess).digest('hex'), kind: 'customer', links: [S.link], expires_at: new Date(Date.now() + 864e5).toISOString(), revoked: false, ident }]; return look({ 'x-portal-session': sess }); };
const H = require(path.join(W.FNDIR, '_lib/greetname.js')).hmac;
r = await who({ adjusterEmail: 'pat.adjuster@example.com' }, H('e:pat.adjuster@example.com')); ok(r.st === 200 && r.viewer === 'ins' && !r.show && !r.card, 'the adjuster signed in: no referral program', r);
r = await who({}, H('e:' + S.customer.email.toLowerCase())); ok(r.st === 200 && r.viewer === 'home' && r.show && r.card, 'the homeowner signed in on the same insurance job: shown', r);
/* the household: "Refer a friend" only; never the credit, the codes or the membership */
const TM = require(path.join(W.FNDIR, '_lib/portalteam.js')), COLL = /COLL\s*=\s*'([^']+)'/.exec((await import('fs')).readFileSync(path.join(W.FNDIR, '_lib/portalteam.js'), 'utf8'))[1], comp = TM.custKeys(JSON.parse(base).find(j => j.id === S.pid), {})[0];
const HM = { id: 'T1', company: comp, kind: 'customer', status: 'active', name: 'Holly House', email: 'holly.house@example.com' }; W.TABLES.sp_rows = (W.TABLES.sp_rows || []).concat([{ key: 'k1', id: 'T1', collection: COLL, user_id: comp, email: HM.email, data: HM }]);
r = await who({}, H('e:' + HM.email)); ok(r.viewer === 'team' && r.show && !r.card, 'the household: the page shows "Refer a friend", the program (credit) card is refused', r);
for (const b of [{ op: 'join', name: HM.name, email: HM.email }, { op: 'refer', referred: FR, name: HM.name, email: HM.email }, { op: 'gift', amount: 50 }, { op: 'use' }, { op: 'redeem', code: 'GC-AAAA-BBBB-CCCC' }]) { const x = await W.handlerCall('portal', Object.assign({ action: 'referral', projectId: S.pid }, b), { 'x-portal-session': sess }); (W.TABLES.gc_portal || []).forEach(q => { delete q.ident; }); ok(!x.data.ok && !x.data.member, 'the household cannot ' + b.op + ' in the program', x.data); }
ok((await require(path.join(W.FNDIR, '_lib/referral.js')).members()).length === 0, 'nobody took over the membership');
/* a list that cannot be read for a moment opens nothing */
const real = globalThis.fetch; for (const [t, e, bad] of [['realtor, sign-up list down', 'rita.realtor@example.com', /gc_portal_signups/], ['household, team list down', HM.email, /sp_rows/]]) { globalThis.fetch = (u, o) => bad.test(decodeURIComponent(String(u))) ? Promise.resolve(new Response('{}', { status: 503 })) : real(u, o); r = await who({}, H('e:' + e)); ok(!r.card, t + ': the program stays closed', r); } globalThis.fetch = real;
const PS = require(path.join(W.FNDIR, '_lib/portalshow.js')); ok(!PS.referralKind('guest') && !PS.referralKind('ins') && PS.referralKind('home') && PS.referralKind('team'), 'realtors / other invited people: not shown; the household: shown');
ok(!W.RESEND.some(m => [].concat(m.to || []).join().includes('example.com')), 'nothing was e-mailed to a customer by showing it');
console.log((fail ? 'REFWHO: ' + fail + ' failed of ' : 'REFWHO: all passed ') + (pass + fail)); process.exit(fail ? 1 : 0);
