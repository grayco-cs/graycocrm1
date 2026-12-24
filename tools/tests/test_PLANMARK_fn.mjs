// test_PLANMARK_fn.mjs <build-dir> — patch PLANMARK, the server (owner 12/23: "people on bid portal should be able to edit, measure download from
// portal and bid site"). Offline: the REAL subportal.js + portal-access.js + bid-hub.js on qaa_world's store. Made-up people and files.
//   A. a sub marks a plan on bids.grayco-cs.com → saved, read back, the plan file and its list untouched
//   B. the same sub, the same plan, from 📋 Jobs to bid on portal.grayco-cs.com: the same marks (one takeoff), and the file opens
//   C. another sub, a customer, a wrong / changed link: nothing · a plan taken off the job closes the link
//   D. GrayCo's own marks are kept apart; staff see a sub's marks + the plan, read only; a sub's portal marks on the CRM job too
//   E. what is saved is cleaned (types, sizes, words); nothing with a quantity comes out of a mark
import path from 'path'; import { createRequire } from 'module';
const W = await import('./qaa_world.mjs'); const { DB, ACC, TOK, STORE, putRow, rowData } = W; const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
W.install(); const F = W.fns(BUILD), req = createRequire(import.meta.url), T = req(path.join(BUILD, 'netlify/functions/_lib/takeoffs.js')), PA = req(path.join(BUILD, 'netlify/functions/portal-access.js'));
const tokOf = e => { const t = 'tk-' + Math.random().toString(16).slice(2, 10); TOK[t] = e; return t; };
let n = 0; const post = fn => async (tok, body) => { const r = await F[fn].handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://bids.test', 'x-nf-client-connection-ip': '10.8.' + (++n % 200) + '.1' }, tok ? { authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const sp = post('sp'), hubGet = async (tok, q) => { const r = await F.hub.handler({ httpMethod: 'GET', queryStringParameters: q, headers: { origin: 'https://crm.test', authorization: 'Bearer ' + tok } }); return { code: r.statusCode, j: JSON.parse(r.body || '{}') }; };
const OWN = 'owner@grayco-cs.com', SUPER = 'super@grayco-cs.com', A = 'dan@demodrywall.test', B = 'pat@demotile.test';
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('vendors', []);
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u4', name: 'Demo Super', email: SUPER, role: 'Superintendent', active: true }]);
W.H.cset('subs', [{ id: 'csA', company: 'Demo Drywall', contact: 'Dan Demo', email: A }, { id: 'csB', company: 'Demo Tile', contact: 'Pat Demo', email: B }]);
W.H.cset('projects', [{ id: 'P1', name: 'Pinecrest Clinic', status: 'Active' }]);
W.H.cset('projectDocs', [{ id: 'd1', pid: 'P1', cat: 'Plans/Drawings', name: 'A-201 Elevations plan.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf' }]); STORE.set('crm-files/' + 'a'.repeat(64) + '.pdf', W.PDF('A-201'));
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: SUPER, name: 'Demo Super', role: 'staff', active: true });
[OWN, SUPER].forEach((e, i) => { putRow('users', 'st_' + i, { id: 'st_' + i, email: e, role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-st' + i }, { user_id: 'st_' + i, email: e }); ACC[e] = { pw: 'x', id: 'auth-st' + i }; });
const subRow = (id, email, company, trade) => { putRow('users', id, { id, role: 'sub', approved: true, email, name: 'X', company, authUserId: 'auth-' + id, emailVerifiedAt: '2026-01-01T00:00:00Z', trades: [trade] }, { user_id: id, email }); ACC[email] = { pw: 'x', id: 'auth-' + id }; };
subRow('u_a', A, 'Demo Drywall', 'Drywall'); subRow('u_b', B, 'Demo Tile', 'Tile');
const J = 'j_pine', REF = 'staff/plans/' + J + '/aa-A-101.pdf', NAME = 'A-101 Floor Plan.pdf'; STORE.set('subportal-files/' + REF, W.PDF('A-101'));
putRow('jobs', J, { id: J, title: 'Pinecrest Clinic', status: 'open', visibility: 'private', draft: false, bidDueDate: '2099-01-10', tradesSought: 'Drywall, Tile', postedBy: OWN, postedAt: '2026-12-01T00:00:00Z', crmProjectId: 'P1', plans: [{ name: NAME }] }, { job_id: J });
const ITEMS = [{ name: NAME, size: 900, type: 'application/pdf', fileRef: REF, category: 'Plans' }, { name: 'GC bid form.pdf', size: 900, type: 'application/pdf', fileRef: 'staff/plans/' + J + '/ff-form.pdf', category: 'Plans', subsVisible: false }]; putRow('plans', J, { items: ITEMS }, { job_id: J });
putRow('invites', 'i1', { id: 'i1', jobId: J, email: A }, { job_id: J, email: A }); putRow('invites', 'i2', { id: 'i2', jobId: J, email: B }, { job_id: J, email: B });
const own = tokOf(OWN), a = tokOf(A), b = tokOf(B), file = { name: NAME, type: 'application/pdf' };
const portal = async (id, body) => { const data = await PA._acct.crmData(true), sub = PA._acct.subById(data, id); try { return { code: 200, j: await PA._subreview.partnerAction('p-measure', body, { sub, data, jobs: data.projects || [], ip: '1', ua: '' }) }; } catch (e) { return { code: e.status || 500, j: { error: e.message } }; } };

/* ── A ── */
const marks = [{ id: 'm1', page: 1, type: 'pen', pts: [[10, 10], [50, 60]], color: '#DC2626', w: 3.456 }, { id: 'm2', page: 1, type: 'cloud', pts: [[100, 100], [300, 200], [9, 9]], color: '#2563EB', w: 3 }, { id: 'm3', page: 2, type: 'text', pts: [[20, 20]], text: 'Verify\nheight', size: 18, color: '#111827' }, { id: 'm4', page: 1, type: 'text', pts: [[1, 1]], text: '   ' }, { id: 'm5', page: 1, type: 'arrow', pts: [[1, 1]] }, { id: 'm6', page: 1, type: 'script', pts: [[1, 1]] }, { id: 'm7', page: 1, type: 'line', pts: [[0, 0], [720, 0]], ppf: 18, scale: '1/4"=1\'' }];
let r = await sp(a, { action: 'takeoffs', op: 'put', jobId: J, file, doc: { pages: { 1: { ppf: 18, label: '1/4"=1\'' } }, items: marks } }); ok('A1 the sub\'s marks are saved', r.code === 200 && r.j.saved === 4, r);
r = await sp(a, { action: 'takeoffs', op: 'get', jobId: J, file }); const it = r.j.doc.items; ok('A2 … and there when they open it again', it.map(x => x.type).join() === 'pen,cloud,text,line' && it[2].text === 'Verify\nheight' && it[2].size === 18, it);
ok('E1 cleaned: two corners for a cloud, a rounded width, no empty words, no unknown kind', it[1].pts.length === 2 && it[0].w === 3.46 && !JSON.stringify(it).includes('script'), it);
ok('E2 a mark is never a quantity: the totals are the 40 ft line alone', JSON.stringify(T.totals([r.j.doc]).map(x => [x.qty, x.unit])) === '[[40,"LF"]]', T.totals([r.j.doc]));
ok('A3 the plan file and the plan list are as they were', Buffer.compare(STORE.get('subportal-files/' + REF), W.PDF('A-101')) === 0 && JSON.stringify(rowData('plans/' + J).items) === JSON.stringify(ITEMS));

/* ── B ── */
r = await portal('csA', { jobId: J, fileRef: REF }); const mt = (/#measure=(.+)$/.exec(r.j.url || '') || [])[1]; ok('B1 📐 on a plan in the portal\'s 📋 Jobs to bid gives the viewer\'s link', r.code === 200 && mt, r);
r = await sp('', { action: 'takeoffs', op: 'open', mt }); ok('B2 it opens that plan with no second sign-in', r.code === 200 && r.j.file.name === NAME && /^https/.test(r.j.file.url), r);
r = await sp('', { action: 'takeoffs', op: 'get', mt }); ok('B3 the same marks as on the bid site', r.code === 200 && r.j.doc.items.length === 4, r);
r = await sp('', { action: 'takeoffs', op: 'put', mt, doc: { pages: r.j.doc.pages, items: r.j.doc.items.concat([{ id: 'p1', page: 1, type: 'marker', pts: [[5, 5], [90, 5]], w: 16, color: '#FACC15' }]) } }); r = await sp(a, { action: 'takeoffs', op: 'get', jobId: J, file }); ok('B4 a mark made in the portal is on the bid site', r.j.doc.items.length === 5 && W.rowsOf('takeoffs').length === 1, r);

/* ── C ── */
r = await sp(b, { action: 'takeoffs', op: 'get', jobId: J, file }); ok('C1 another invited sub gets nothing of theirs', r.code === 200 && !JSON.stringify(r.j).includes('Verify'), r);
r = await sp(b, { action: 'takeoffs', op: 'get', jobId: J, file, sub: 'u_a' }); ok('C2 … nor by asking for them', !JSON.stringify(r.j).includes('Verify'), r);
r = await portal('csA', { jobId: J, fileRef: ITEMS[1].fileRef }); ok('C3 a staff-only file gives no link', r.code === 404, r);
DB.sp_rows = DB.sp_rows.filter(x => x.key !== 'invites/i2'); r = await portal('csB', { jobId: J, fileRef: REF }); ok('C4 a sub not on the job: no link', r.code === 403, r);
r = await sp('', { action: 'takeoffs', op: 'get', mt: mt.slice(0, -1) + (mt.endsWith('0') ? '1' : '0') }); ok('C5 a changed link does not work', r.code === 403, r);
r = await sp('', { action: 'takeoffs', op: 'get', mt: T.mint({ sub: 'csA', bidJob: J, bidUser: 'gc', ref: REF, name: NAME }) }); ok('C6 a link can never point at GrayCo\'s own marks', r.code === 403, r);

/* ── D ── */
r = await sp(own, { action: 'takeoffs', op: 'put', jobId: J, file, doc: { pages: {}, items: [{ id: 'g1', page: 1, type: 'text', pts: [[3, 3]], text: 'GRAYCO NOTE', size: 18 }] } }); ok('D1 staff mark up too', r.code === 200 && r.j.saved === 1, r);
const sa = await sp(a, { action: 'takeoffs', op: 'get', jobId: J, file }), sm = await sp('', { action: 'takeoffs', op: 'get', mt }); ok('D2 kept apart: the sub never gets GrayCo\'s, and theirs is as it was', !/GRAYCO NOTE/.test(JSON.stringify([sa.j, sm.j])) && sa.j.doc.items.length === 5);
r = await sp(own, { action: 'takeoffs', op: 'put', jobId: J, file, sub: 'u_a', doc: { items: [] } }); ok('D3 staff cannot change a sub\'s marks', r.code === 403, r);
r = await portal('csA', { projectId: 'P1', name: 'A-201 Elevations plan.pdf' }); const mt2 = (/#measure=(.+)$/.exec(r.j.url || '') || [])[1]; r = await sp('', { action: 'takeoffs', op: 'put', mt: mt2, doc: { items: [{ id: 'q1', page: 1, type: 'box', pts: [[1, 1], [40, 40]], w: 3 }] } }); ok('D4 the sub marks a plan of their job in the portal', r.code === 200 && r.j.saved === 1, r);
let v = await hubGet(own, { subtakeoffs: J }); ok('D5 staff see who marked what: the bid plans and the job\'s plans', v.code === 200 && v.j.subs.map(x => x.id).sort().join() === 'crm.csA,u_a' && v.j.subs.every(x => /Demo Drywall/.test(x.company)), v);
v = await hubGet(own, { subtakeoffs: J, sub: 'u_a' }); ok('D6 a sub\'s marks with the plan to see them on', v.code === 200 && v.j.docs[0].items.length === 5 && /^https/.test(v.j.docs[0].url) && v.j.readOnly, v);
v = await hubGet(own, { subtakeoffs: J, sub: 'crm.csA' }); ok('D7 … the same for the job\'s plan', v.code === 200 && v.j.docs[0].items.length === 1 && /^https/.test(v.j.docs[0].url), v);
v = await hubGet(tokOf(SUPER), { subtakeoffs: J, sub: 'u_a' }); ok('D8 not a superintendent', v.code === 403, v); v = await hubGet(own, { subtakeoffs: J, sub: 'gc' }); ok('D9 GrayCo\'s own is not "a sub"', v.code === 400, v);

/* ── C, the plan taken off ── */
putRow('plans', J, { items: ITEMS.slice(1) }, { job_id: J }); r = await sp('', { action: 'takeoffs', op: 'open', mt }); ok('C7 the plan was taken off the job: the link stops', r.code === 403, r); ok('C8 … their marks are kept', W.rowsOf('takeoffs').some(x => x.user_id === 'u_a' && x.data.items.length === 5));
console.log((R.every(Boolean) ? 'ALL PASS ' : 'FAILED ' + R.filter(x => !x).length + ' of ') + R.length); process.exit(R.every(Boolean) ? 0 : 1);
