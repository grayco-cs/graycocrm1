// test_SUBSCOPE_fn.mjs [build-dir] — patch SUBSCOPE, the server side. Offline, MADE-UP data only; nothing leaves this computer.
// Owner 12/9: "when I'm assigning jobs to subs for their portal have where I can click entire job, their trades, or single line items for their
// scopes by trades they will do" + "Sometimes subs send invoices and I didn't mark them on the job yet for their portal … that's a real invoice —
// mark them on the job and put in portal and receive the invoice, match by address or po".
//   A. _lib/subscope.js view(): Entire job / Their trades / Pick line items, grouped by trade; only the rows given (the sub's own), live rows
//      only, two rows of one sub add up, no $ amount ever (even typed in a description), no cost / price fields, null without a scope.
//   B. the REAL portal-access.js p-job: two subs on one job with different scopes → each sees ONLY their own lines, no GrayCo price, the
//      customer e-mail rule unchanged; a sub with no scope → assigned null (the portal as before); the staff preview shows the same.
//   C. the REAL _lib/subinv.js: an exact PO / exact street address while the sub is NOT on the job → booked + assignSub; on the job already →
//      as before (address = 🧾 Match); GrayCo's own address, another house number, two jobs at one address, another ZIP → no auto.
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const SC = require(path.join(BUILD, 'netlify/functions/_lib/subscope.js'));
const now = () => new Date().toISOString();
const L = (id, trade, desc, qty, unit, extra) => Object.assign({ id, trade, desc, qty, unit }, extra || {});
const DRY = [L('l1', 'Drywall', 'Hang 1/2" board, kitchen', 420, 'SF'), L('l2', 'Drywall', 'Tape + finish level 4', 420, 'SF')];
const PNT = [L('l3', 'Paint', 'Two coats walls, kitchen @ $1.85/SF', 420, 'SF')];
const ELE = [L('l4', 'Electrical', 'Six can lights', 6, 'EA')];

console.log('A. what the sub sees (_lib/subscope.js)');
let v = SC.view([{ subId: 'S1', status: 'Awarded', scope: { mode: 'lines', estId: 'E1', trades: ['Drywall'], lineIds: ['l1', 'l2'], lines: DRY, at: '2026-12-09T10:00:00Z' } }], {});
ok(v && v.mode === 'lines' && v.count === 2 && v.groups.length === 1 && v.groups[0].trade === 'Drywall' && v.groups[0].lines[0].desc === 'Hang 1/2" board, kitchen' && v.groups[0].lines[0].qty === 420 && v.groups[0].lines[0].unit === 'SF', 'A1 Pick line items → their lines, grouped by trade, desc + qty + unit', v);
v = SC.view([{ subId: 'S1', status: 'Awarded', scope: { mode: 'trades', estId: 'E1', trades: ['Paint'], lineIds: ['l3'], lines: PNT.map(l => Object.assign({}, l, { cost: 777.11, price: 999.99, markup: 0.35, mult: 1.4, supplier: 'Demo Supply' })) } }], {});
const vs = JSON.stringify(v);
ok(v && v.mode === 'trades' && !/\$|777|999|markup|0\.35|Demo Supply|1\.85/.test(vs) && /Two coats walls, kitchen/.test(vs), 'A2 no GrayCo price: cost / price / markup / supplier never copied; "@ $1.85/SF" in the words is taken out', vs);
v = SC.view([{ subId: 'S1', status: 'Awarded', scope: { mode: 'job', estId: 'E1', trades: [], lineIds: ['l1', 'l2', 'l3', 'l4'], lines: DRY.concat(PNT, ELE) } }], {});
ok(v && v.mode === 'job' && v.groups.map(g => g.trade).join() === 'Drywall,Paint,Electrical' && v.count === 4, 'A3 Entire job → every line of the job by trade', v);
ok(SC.view([{ subId: 'S1', status: 'Awarded' }], {}) === null && SC.view([], {}) === null, 'A4 no scope picked → null (the portal shows what it showed before)');
ok(SC.view([{ subId: 'S1', status: 'Removed', removedAt: now(), scope: { mode: 'job', lines: DRY } }], {}) === null, 'A5 a Removed row (archived) shows nothing');
v = SC.view([{ subId: 'S1', status: 'Awarded', scope: { mode: 'lines', estId: 'E1', lineIds: ['l1'], lines: [DRY[0]] } }, { subId: 'S1', status: 'Awarded', bidAmt: '2400', scope: { mode: 'trades', estId: 'E1', lineIds: ['l1', 'l4'], lines: [DRY[0], ELE[0]] } }], {});
ok(v && v.count === 2 && v.price === 2400, 'A6 one sub, two rows: the lines add up once each; the only amount is their own bid on the row', v);
v = SC.view([{ subId: 'S1', status: 'Awarded', scope: { mode: 'lines', estId: 'E1', lineIds: ['x'], lines: [L('x', 'Roofing', 'Tear off — State Farm claim #ZHM003927535', 30, 'SQ')] } }], { carrier: 'State Farm', claimNumber: 'ZHM003927535' });
ok(v && !/State Farm|ZHM0039/.test(JSON.stringify(v)), 'A7 the carrier / claim number never reaches a sub (subsafe)', v);

console.log('B. the sub portal (portal-access.js p-job)');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 'test-key', PORTAL_BASE_URL: 'https://portal.test', PORTAL_MAIL_OFF: '1' });
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const ADMIN = 'owner@grayco-cs.test';
const SUBA = { id: 'SUBdry1', name: 'Zedd Drywall LLC', company: 'Zedd Drywall LLC', email: 'zed@zedd.test', isSub: true, trade: 'Drywall' };
const SUBB = { id: 'SUBpnt2', name: 'Demo Paint Co', company: 'Demo Paint Co', email: 'dee@paint.test', isSub: true, trade: 'Paint' };
const SUBC = { id: 'SUBele3', name: 'Quill Electric', company: 'Quill Electric', email: 'q@quill.test', isSub: true, trade: 'Electrical' };
const JOB = { id: 'PJ1', name: 'Zedd Kitchen', autoPO: 'T601', address: '601 Demo St, Memphis, TN 38117', client: 'Pat Demo', clientPhone: '901-555-0601', clientEmail: 'pat@cust.test', pm: 'Demo PM', status: 'active', contract: 50000, createdAt: now(), updatedAt: now(),
  subs: [{ id: 'r1', subId: SUBA.id, name: SUBA.name, trade: 'Drywall', status: 'Awarded', scope: { v: 1, mode: 'trades', estId: 'E1', trades: ['Drywall'], lineIds: ['l1', 'l2'], lines: DRY, at: now(), by: 'Demo PM' } },
    { id: 'r2', subId: SUBB.id, name: SUBB.name, trade: 'Paint', status: 'Awarded', bidAmt: 1850, scope: { v: 1, mode: 'lines', estId: 'E1', trades: ['Paint'], lineIds: ['l3'], lines: PNT, at: now(), by: 'Demo PM' } },
    { id: 'r3', subId: SUBC.id, name: SUBC.name, trade: 'Electrical', status: 'Awarded' }] };
let KV = { projects: [JOB], vendors: [SUBA, SUBB, SUBC], users: [{ id: 'u1', name: 'Demo Owner', email: ADMIN, role: 'Admin', active: true }] };
const T = { gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_portal_code: [], gc_sub_device: [], gc_portal: [], gc_portal_lock: [], gc_portal_login: [], sp_rows: [], gc_lead_inbox_kv: [],
  gc_staff: [{ email: ADMIN, role: 'admin', active: true, name: 'Demo Owner' }] };
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body), text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const dv = v => decodeURIComponent(String(v || ''));
const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
const NETS = [];
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host !== 'sb.test') { NETS.push(u.host); return res(404, {}); }
  if (u.pathname === '/auth/v1/user') { const a = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, ''); const mm = /^staff:(.+)$/.exec(a); return mm ? res(200, { id: 'u', email: mm[1] }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = typeof x.value === 'string' && /^[\[{]/.test(x.value) ? JSON.parse(x.value) : x.value; }); return res(201, null); }
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? inl(k) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: 'T0' })));
  }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm) {
    const tb = T[tm[1]] || (T[tm[1]] = []);
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => { tb.push(Object.assign({ created_at: now() }, r)); }); return res(201, []); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dv(v.slice(3)));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > dv(v.slice(3)));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    return res(200, rows);
  }
  if (u.pathname.startsWith('/storage/v1/object/sign/')) return res(200, []);
  return res(404, {});
};
const PA = require(path.join(BUILD, 'netlify/functions/portal-access.js'));
const resetPA = () => { try { PA._core._reset(); } catch (e) {} };
let NET = 0;
const SESS = {};
[SUBA, SUBB, SUBC].forEach((sb, i) => { const ss = String.fromCharCode(65 + i).repeat(43), lk = String.fromCharCode(97 + i).repeat(43); SESS[sb.id] = ss;
  T.gc_sub_link.push({ token: lk, sub_id: sb.id, revoked: false, created_at: now() });
  T.gc_portal_session.push({ id: sha(ss), kind: 'partner', sub_id: sb.id, links: [lk], created_at: now(), expires_at: new Date(Date.now() + 864e5).toISOString(), last_seen_at: now(), revoked: false }); });
async function portal(action, body, sess){ resetPA(); const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.test', 'x-portal-session': sess, 'x-nf-client-connection-ip': '10.8.' + (NET++ % 250) + '.1' }, body: JSON.stringify(Object.assign({ action }, body || {})) }); return { st: r.statusCode, d: JSON.parse(r.body) }; }
async function staff(action, body){ resetPA(); const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer staff:' + ADMIN }, body: JSON.stringify(Object.assign({ action }, body || {})) }); return { st: r.statusCode, d: JSON.parse(r.body) }; }
const ja = await portal('p-job', { projectId: 'PJ1' }, SESS[SUBA.id]), jb = await portal('p-job', { projectId: 'PJ1' }, SESS[SUBB.id]), jc = await portal('p-job', { projectId: 'PJ1' }, SESS[SUBC.id]);
const sa = JSON.stringify(ja.d.assigned), sbj = JSON.stringify(jb.d.assigned), whole = JSON.stringify(ja.d);
ok(ja.st === 200 && ja.d.assigned && ja.d.assigned.mode === 'trades' && ja.d.assigned.groups.length === 1 && ja.d.assigned.groups[0].trade === 'Drywall' && ja.d.assigned.count === 2, 'B1 the drywall sub sees its 2 Drywall lines (Their trades)', ja.d.assigned || ja);
ok(!/Two coats|can lights/.test(whole) && !/Paint|Electrical/.test(sa), 'B2 …and never the paint or electrical sub\'s lines (anywhere in their job page)', sa);
ok(jb.st === 200 && jb.d.assigned && jb.d.assigned.mode === 'lines' && /Two coats walls, kitchen/.test(sbj) && !/Hang 1\/2/.test(JSON.stringify(jb.d)) && jb.d.assigned.price === 1850, 'B3 the paint sub sees only its line; its own agreed bid ($1,850) is the only amount', jb.d.assigned || jb);
ok(!/\$|1\.85/.test(sbj), 'B4 no GrayCo price in what the sub gets ("@ $1.85/SF" taken out of the words)', sbj);
ok(jc.st === 200 && jc.d.assigned === null, 'B5 a sub on the job with no scope picked → assigned null (the portal as before)', jc.d.assigned);
ok(!whole.includes('pat@cust.test') && whole.includes('901-555-0601') && !whole.includes('50000'), 'B6 customer data as before (name + phone; no e-mail without the PM\'s switch; no contract)');
const pv = await staff('s-sub-preview', { subId: SUBB.id }), pvs = pv.d.url ? pv.d.url.split('#sp=')[1] : '';
const pj = pvs ? await portal('p-job', { projectId: 'PJ1' }, pvs) : null;
ok(pj && pj.st === 200 && JSON.stringify(pj.d.assigned) === JSON.stringify(jb.d.assigned), 'B7 👁 the staff preview shows the sub exactly their own scope', pj && pj.d.assigned);
KV.projects[0].subs[0] = Object.assign({}, KV.projects[0].subs[0], { status: 'Removed', removedAt: now() });
const jr = await portal('p-job', { projectId: 'PJ1' }, SESS[SUBA.id]);
ok(jr.st !== 200 || !jr.d.assigned, 'B8 removed from the job (archived) → the job and its scope are gone from their portal', jr.st);
ok(!NETS.length, 'B9 nothing was sent anywhere (no outside host called)', NETS);

console.log('C. an exact invoice puts the sub on the job (_lib/subinv.js)');
const SI = require(path.join(BUILD, 'netlify/functions/_lib/subinv.js'));
const SUBX = { id: 'S7', name: 'Q&Z Demo Plumbing LLC', email: 'bills@qz-demo.test', isSub: true, trade: 'Plumbing' };
const KIT = { id: 'P_KIT', name: 'Zedd Kitchen Remodel', address: '123 Demo St, Memphis, TN 38117', autoPO: 'T501', client: 'Zedd Quinlan', status: 'active', subs: [] };
const BATH = { id: 'P_BATH', name: 'Lee Bath', address: '200 Sample Ave, Memphis, TN 38104', autoPO: 'B202', client: 'Lee Sample', status: 'active', subs: [] };
const TWIN1 = { id: 'P_T1', name: 'Twin A', address: '77 Twin Cv, Memphis, TN 38117', autoPO: 'C301', status: 'active' }, TWIN2 = { id: 'P_T2', name: 'Twin B', address: '77 Twin Cove, Memphis, TN 38117', autoPO: 'C302', status: 'active' };
const INV = body => 'INVOICE\nQ&Z Demo Plumbing LLC\nInvoice #: 702\nDate: 12/01/2026\nBill To: GrayCo\n' + body + '\nAmount due: $1,250.00\nTotal: $1,250.00';
const server = (text, projects) => SI.analyze({ from: { email: 'bills@qz-demo.test', name: 'Q&Z Demo Plumbing' }, subject: 'Invoice 702', text, date: '2026-12-08T12:00:00Z' }, [],
  { data: { projects: projects || [KIT, BATH], subs: [SUBX], vendors: [], invs: [] }, now: Date.parse('2026-12-08T12:00:00Z'), ai: null });
let r = await server(INV('PO #: T501\nRough-in plumbing'));
ok(r.route === 'book' && r.job.pid === 'P_KIT' && r.assignSub === 'po', 'C1 the job\'s PO, the sub not on the job → booked on it + assignSub "po"', { route: r.route, why: r.why, job: r.job && r.job.pid, a: r.assignSub });
r = await server(INV('Job: 123 Demo St, Memphis TN 38117\nRough-in plumbing'));
ok(r.route === 'book' && r.job.pid === 'P_KIT' && r.assignSub === 'address' && r.jobBy === 'address' && /added from this invoice/.test(r.job.why), 'C2 the exact street address, the sub not on the job → booked + assignSub "address"', { route: r.route, why: r.why, job: r.job, a: r.assignSub });
const KIT2 = Object.assign({}, KIT, { subs: [{ id: 'x', subId: 'S7', name: SUBX.name, status: 'Awarded' }] });
r = await server(INV('Job: 123 Demo St, Memphis TN 38117\nRough-in plumbing'), [KIT2, BATH]);
ok(r.route === 'book' && !r.assignSub, 'C3 the sub already on the job: the exact address books it on that job (JOBMATCH, owner 12/9); nobody added', { route: r.route, a: r.assignSub });
r = await server(INV('PO #: T501\nRough-in plumbing'), [KIT2, BATH]);
ok(r.route === 'book' && !r.assignSub, 'C4 the sub already on the job + the PO → booked, nobody added', { route: r.route, a: r.assignSub });
r = await server(INV('Job: 125 Demo St, Memphis TN 38117\nRough-in plumbing'));
ok(r.route !== 'book' && !r.assignSub, 'C5 another house number → not exact: no booking, nobody added', { route: r.route, a: r.assignSub });
r = await server(INV('Job: 123 Demo St, Memphis TN 38999\nRough-in plumbing'));
ok(r.route !== 'book' && !r.assignSub, 'C6 the same street in another ZIP → not exact', { route: r.route, a: r.assignSub });
r = await server(INV('Job: 77 Twin Cv, Memphis TN 38117\nRough-in plumbing'), [KIT, TWIN1, TWIN2]);
ok(r.route !== 'book' && !r.assignSub, 'C7 two jobs at that address → a person picks', { route: r.route, a: r.assignSub });
const OFFICE = { id: 'P_OFF', name: 'Shop', address: '4007 Broadway Rd, Bartlett, TN 38135', autoPO: 'Z100', status: 'active' };
r = await server(INV('Job: 4007 Broadway Rd, Bartlett TN 38135\nRough-in plumbing'), [KIT, OFFICE]);
ok(!r.assignSub && r.route !== 'book', 'C8 GrayCo\'s own address never counts', { route: r.route, a: r.assignSub, job: r.job && r.job.pid });
ok(SI.exactJob({ projects: [KIT] }, { jobAddress: '123 Demo Street Memphis TN 38117' }, '', null, {}).pid === 'P_KIT', 'C9 "Street" = "St" (the same address written two ways)');
const t0 = Date.now(); r = await server(INV('Rough-in plumbing'));
ok(!r.assignSub, 'C10 no PO / address on it → no auto (the existing 🧾 Match list)', { route: r.route });

console.log(fail ? `FAILED ${pass} passed, ${fail} failed` : `SUBSCOPE_fn ${pass}/${pass}`);
process.exit(fail ? 1 : 0);
