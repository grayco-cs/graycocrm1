// test_FAVPHONE_fn.mjs <build-dir> — patch FAVPHONE (owner 12/11: "only favorited subs can see the phone numbers of the estimator or PM;
// other subs just see the e-mails"). Offline, on the REAL subportal.js (qaa_world's in-memory Supabase). Made-up companies / e-mails only.
//   L. a sub's load (jobs + users) through the real handler: ⭐ Preferred sub → the estimator's phone; a normal sub → e-mail only
//   R. the rule (viewerPreferred): the CRM ⭐ Preferred flag, the bid-site ⭐ star, ⛔ Do not use, suppliers (vendor records)
//   S. the strip (favStripJob / favStripUsers): every staff phone key, phones typed in contact text, the office line kept, own record kept
//   W. the wiring: suppliers' jobs, portal-access, invitation e-mails, the app shows no empty phone button
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow } = W;
W.install();
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY'].forEach(k => delete process.env[k]); process.env.PORTAL_MAIL_OFF = '1';
const F = W.fns(BUILD);
const now = new Date().toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const EST = 'est.demo@grayco-cs.com', PREF = 'pref@demo-framing.test', NORM = 'norm@demo-walls.test', SUPP = 'sales@demo-supply.test', SUPN = 'quotes@demo-lumber.test', STAR = 'star@demo-tile.test';

W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('schedule', []); W.H.cset('projects', []);
W.H.cset('users', [{ id: 'c_est', name: 'Est Demo', email: EST, role: 'Estimator', phone: '901-555-0142', active: true }]);
W.H.cset('vendors', [
  { id: 'v_pref', name: 'Demo Framing Co', company: 'Demo Framing Co', email: PREF, isSub: true, trade: 'Framing', subFlag: 'preferred', subFlagAt: ago(48) },
  { id: 'v_norm', name: 'Demo Walls LLC', company: 'Demo Walls LLC', email: NORM, isSub: true, trade: 'Framing' },
  { id: 'v_supp', name: 'Demo Supply', company: 'Demo Supply', email: SUPP, isSub: false, subFlag: 'preferred', subFlagAt: ago(48) },
  { id: 'v_supn', name: 'Demo Lumber', company: 'Demo Lumber', email: SUPN, isSub: false },
  { id: 'v_dnu', name: 'Demo Nope', company: 'Demo Nope', email: 'nope@demo-nope.test', isSub: true, subFlag: 'dnu' }]);
W.H.cset('subs', []);
DB.gc_staff.push({ email: EST, name: 'Est Demo', role: 'estimator', active: true });
putRow('users', 'st_est_demo', { id: 'st_est_demo', email: EST, name: 'Est Demo', phone: '901-555-0142', role: 'admin', approved: true, title: 'Estimator', company: 'GrayCo Construction Services' }, { user_id: 'st_est_demo', email: EST });
const subU = (id, email, company) => { putRow('users', id, { id, role: 'sub', approved: true, email, name: company + ' Person', company, trades: ['Framing'], authUserId: 'auth-' + id, emailVerifiedAt: ago(500), serviceArea: { ids: ['memphis'] } }, { user_id: id, email }); putRow('subdocs', id, { items: [] }, { user_id: id }); TOK['tk-' + id] = email; ACC[email] = { pw: 'x', id: 'auth-' + id }; };
subU('u_pref', PREF, 'Demo Framing Co'); subU('u_norm', NORM, 'Demo Walls LLC');
putRow('jobs', 'J1', { id: 'J1', title: 'Demo Clinic Fit-out', address: '1 Demo Way, Memphis, TN', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(10), estimatorId: 'st_est_demo', grayCoRole: 'gc',
  tradesSought: 'Framing', tradesPicked: true, createdAt: now, contacts: { estName: 'Est Demo', estEmail: EST, estPhone: '901-555-0142' } }, { job_id: 'J1' });

const call = async (tok, body) => { const x = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.9.' + Math.floor(Math.random() * 200) + '.1' }, queryStringParameters: {}, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(x.body); } catch (e) {} return { code: x.statusCode, j }; };
const phones = o => JSON.stringify(o || {}).match(/901[\s.-]?555[\s.-]?0142/g) || [];

/* ═══ L. the load ═══ */
console.log('L. a sub\'s load');
const lp = await call('tk-u_pref', { action: 'load', keys: ['jobs', 'users'] }), ln = await call('tk-u_norm', { action: 'load', keys: ['jobs', 'users'] });
const jp = ((lp.j.data || {}).jobs || []).find(j => j.id === 'J1'), jn = ((ln.j.data || {}).jobs || []).find(j => j.id === 'J1');
ok('L1 both subs load the job', lp.code === 200 && ln.code === 200 && !!jp && !!jn, { lp: lp.code, ln: ln.code, jp: !!jp, jn: !!jn });
ok('L2 ⭐ Preferred sub: the estimator\'s phone is there (job + staff list)', phones(jp).length > 0 && phones((lp.j.data || {}).users).length > 0, { jp: jp && jp.contacts, pc: jp && jp.planContact });
ok('L3 a normal sub: no estimator phone anywhere in its jobs or staff list', !!jn && phones(jn).length === 0 && phones((ln.j.data || {}).users).length === 0, { jn: jn && { c: jn.contacts, pc: jn.planContact } });
ok('L4 … but the e-mail is still there', !!jn && JSON.stringify(jn).includes(EST) && JSON.stringify((ln.j.data || {}).users || []).includes(EST));
ok('L5 the normal sub keeps its own record (its phone, its e-mail)', ((ln.j.data || {}).users || []).some(u => u.id === 'u_norm'));

/* ═══ R. the rule ═══ */
console.log('R. the rule');
const SP = require(path.join(FN, 'subportal.js'))._hub;
const pref = async e => SP.viewerPreferred({ emails: [e] }, {});
ok('R1 CRM ⭐ Preferred sub → yes; a normal sub → no', (await pref(PREF)) === true && (await pref(NORM)) === false);
ok('R2 supplier: ⭐ Preferred vendor record → yes; a normal supplier → no', (await pref(SUPP)) === true && (await pref(SUPN)) === false);
ok('R3 ⛔ Do not use → no; an unknown e-mail → no', (await pref('nope@demo-nope.test')) === false && (await pref('who@nowhere.test')) === false);
ok('R4 by CRM id too (portal-access passes the sub record)', (await SP.viewerPreferred({ crmId: 'v_pref', emails: [] }, {})) === true);
const FV = require(path.join(FN, '_lib/subfav.js')); const d0 = FV._D.read;
FV._D.read = async () => ({ v: { v: 1, favs: { ['e:' + STAR]: { key: 'e:' + STAR, email: STAR, on: true, at: ago(1) } } }, at: ago(1) }); FV.reset();
ok('R5 a bid-site account ⭐ starred (no CRM record) → yes', (await pref(STAR)) === true);
FV._D.read = d0; FV.reset();
const cx = {}; await SP.viewerPreferred({ emails: [PREF] }, cx);
ok('R6 cached per request (patch BIDKINDS: per group — this sub is ⭐ Commercial preferred only)', !!cx.viewerPrefs && cx.viewerPrefs.commercial === true && cx.viewerPrefs.residential === false);

/* ═══ S. the strip ═══ */
console.log('S. the strip');
const sj = SP.favStripJob({ id: 'x', pmPhone: '1', estimatorPhone: '2', contactPhone: '3', sitePhone: 'keep', contacts: { pmName: 'Pat PM', pmPhone: '4', estName: 'Est Demo 901-555-0142', estEmail: EST, estCell: '5' }, planContact: { role: 'estimator', name: 'Est Demo', phone: '6', email: EST } });
ok('S1 every staff phone key goes; the e-mails stay', !('pmPhone' in sj) && !('estimatorPhone' in sj) && !('contactPhone' in sj) && !('pmPhone' in sj.contacts) && !('estCell' in sj.contacts) && !('phone' in sj.planContact) && sj.contacts.estEmail === EST && sj.planContact.email === EST, sj);
ok('S2 a phone typed into a contact name is taken out', sj.contacts.estName === 'Est Demo', sj.contacts);
ok('S3 a non-staff field (site phone) is untouched', sj.sitePhone === 'keep');
const so = SP.favStripJob({ planContact: { role: 'office', name: 'GrayCo office', phone: '(901) 585-0944', email: 'office@grayco-cs.com' } });
ok('S4 the office\'s main line stays', so.planContact.phone === '(901) 585-0944');
const su = SP.favStripUsers([{ id: 'me', role: 'sub', phone: '7' }, { id: 'st', role: 'admin', email: EST, phone: '8', cell: '9', workPhone: '10' }], 'me');
ok('S5 staff list: staff phones off, e-mail kept, the viewer\'s own record kept', su[0].phone === '7' && !su[1].phone && !su[1].cell && !su[1].workPhone && su[1].email === EST);

/* ═══ W. the wiring ═══ */
console.log('W. the wiring');
const src = fs.readFileSync(path.join(FN, 'subportal.js'), 'utf8');
ok('W1 the viewer is set before both job branches (subs and suppliers) and the users list', /if \(key === 'jobs' && !ctx\.viewer\) ctx\.viewer = viewerOf\(who\);[\s\S]{0,200}if \(key === 'jobs' && sc\.supplier\)/.test(src) && src.includes('if (!ctx.viewer) ctx.viewer = viewerOf(who);   /* patch FAVPHONE */'));
ok('W2 invitation e-mails: the estimator\'s phone only to a ⭐ Preferred sub', (src.match(/bidContactLine\(await fpContact\(/g) || []).length === 2);
const pa = fs.readFileSync(path.join(FN, 'portal-access.js'), 'utf8');
ok('W3 portal-access passes the sub as the viewer', /phoneGateJobs\([^\n]*viewer: \{ crmId: s\(sub && sub\.id\)/.test(pa));
const app = fs.readFileSync(path.join(BUILD, 'subportal-app/src/App.jsx'), 'utf8');
ok('W4 the app: the phone button only when a phone is sent', app.includes('{person.phone && (') && app.includes('{pc.phone ? <>'));
const bad = R.filter(x => !x).length; console.log(`\n${R.length - bad}/${R.length} passed`); process.exit(bad ? 1 : 0);
