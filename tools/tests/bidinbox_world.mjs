// bidinbox_world.mjs — made-up bid jobs, subs, questions, messages and plan requests for test_BIDINBOX_fn.mjs / test_BIDINBOX.mjs
// (the REAL subportal.js / bid-hub.js on the in-memory database of qaa_world.mjs; nothing leaves this computer).
import path from 'path';
export const W = await import('./qaa_world.mjs');
const { DB, ACC, putRow, H } = W;
export const mail = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
export const ADM = mail('u-wesley'), ADM2 = mail('u-nick'), OFF = mail('u-office'), EST = mail('u-sbiffle'), PM = mail('u-pm');
export const MKT = 'demo.marketing@grayco-cs.com', OTHERPM = 'other.pm@grayco-cs.com';
export const ago = h => new Date(Date.now() - h * 36e5).toISOString();
export const day = k => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(Date.now() + k * 864e5)); return p; };
export const PORTAL = { rows: [] };   /* gc_portal_msg: GrayCo's replies in the CRM job's sub thread */
export const S1 = 'ann@demopaint.test', S2 = 'bo@demodrywall.test', SUP = 'cy@demosupply.test', PW = 'Sub-Pass-1';
export function world(BUILD){
  W.install();
  const f0 = globalThis.fetch;
  globalThis.fetch = async (u, i) => { const x = new URL(String(u && u.url || u), 'https://app.local'), mt = (i && i.method) || 'GET', pf = String(((i && i.headers) || {}).Prefer || '');
    /* the database's own rules for one row at a time: a new row only when there is none, a change only when the row is still the one it names */
    if (/\/rest\/v1\/sp_rows$/.test(x.pathname) && mt === 'POST' && /ignore-duplicates/.test(pf)) { const made = JSON.parse(i.body).filter(r => !DB.sp_rows.some(y => y.key === r.key)); made.forEach(r => DB.sp_rows.push(r)); return new Response(JSON.stringify(made), { status: 201 }); }
    if (/\/rest\/v1\/sp_rows$/.test(x.pathname) && mt === 'PATCH') { const f = [...x.searchParams].filter(([k]) => k !== 'select'), l = DB.sp_rows.filter(r => f.every(([k, v]) => 'eq.' + (k.startsWith('data->>') ? ((r.data || {})[k.slice(7)] ?? '') : (r[k] ?? '')) === v)); l.forEach(r => Object.assign(r, JSON.parse(i.body))); return new Response(JSON.stringify(l), { status: 200 }); }
    if (/\/rest\/v1\/gc_portal_msg/.test(String(u)) && (!i || !i.method || i.method === 'GET')) { const b = JSON.stringify(PORTAL.rows); return new Response(b, { status: 200 }); } return f0(u, i); };
  H.resetCloud(); DB.sp_rows.length = 0; DB.gc_staff.length = 0; PORTAL.rows.length = 0;
  H.cset('users', [
    { id: 'c1', name: 'Demo Owner', email: ADM, role: 'Admin', active: true }, { id: 'c2', name: 'Demo Second', email: ADM2, role: 'Admin', active: true },
    { id: 'c3', name: 'Demo Office', email: OFF, role: 'Office', title: 'office manager', active: true }, { id: 'c4', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
    { id: 'c5', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'c6', name: 'Other PM', email: OTHERPM, role: 'Project Manager', active: true }, { id: 'c7', name: 'Demo Marketing', email: MKT, role: 'Marketing Manager', active: true }]);
  H.cset('projects', [{ id: 'P9', autoPO: 'C109', name: 'Demo Library', client: 'Demo Client', address: '9 Demo Ave', status: 'active', createdAt: ago(300), updatedAt: ago(9) }]); H.cset('leads', []); H.cset('schedule', []);
  H.cset('subs', [{ id: 'SB1', name: 'Demo Drywall', email: S2, trade: 'Drywall' }]); H.cset('gc_job_messages', JSON.stringify([   /* what the CRM keeps of the bid site's questions (msgroute / subflow): a bid job with no CRM job, and one on a CRM job's thread */
    { id: 'cm1', pid: 'bidjob:J1', authorId: 'bidsite:u1', authorName: 'Demo Paint Co (bid site)', text: '❓ Demo Paint Co (Ann Painter) asked a question on the bid job "Demo Clinic Remodel": “Is the stair wall on A-101 painted or left bare?”', at: ago(26), source: 'bidsite', bidJobId: 'J1', sf: { kind: 'question', id: 'q1', userId: 'u1', company: 'Demo Paint Co', jobTitle: 'Demo Clinic Remodel' }, notify: [], tags: [] },
    { id: 'cm2', pid: 'P9', authorId: 'bidsite:u2', authorName: 'Demo Drywall LLC (bid site)', text: '💬 Demo Drywall LLC (Bo Board) wrote on the bid job "Demo Library": “Is the ceiling height still ten feet?”', at: ago(20), source: 'bidsite', bidJobId: 'J3', sf: { kind: 'message', id: 'm5', userId: 'u2', company: 'Demo Drywall LLC', jobTitle: 'Demo Library' }, notify: [{ id: 'c1', e: ADM, n: 'Demo Owner', why: 'mention' }], tags: ['c1'] }])); H.cset('gc_office_tasks', '[]');
  [[ADM, 'Demo Owner', 'admin'], [ADM2, 'Demo Second', 'admin'], [OFF, 'Demo Office', 'office'], [EST, 'Demo Estimator', 'staff'], [PM, 'Demo PM', 'staff'], [OTHERPM, 'Other PM', 'staff'], [MKT, 'Demo Marketing', 'staff']].forEach(a => {
    DB.gc_staff.push({ email: a[0], name: a[1], role: a[2], active: true, status: 'approved' });
    const id = 'st_' + a[0].split('@')[0].replace(/[^a-z0-9]+/g, '_'); ACC[a[0]] = { pw: PW, id: 'auth-' + id }; putRow('users', id, { id, email: a[0], name: a[1], company: 'GrayCo Construction Services', role: 'admin', approved: true, trades: [], authUserId: 'auth-' + id, emailVerifiedAt: ago(900) }, { user_id: id, email: a[0] }); });
  const sub = (id, e, name, company, trades, role) => { ACC[e] = { pw: PW, id: 'auth-' + id };
    putRow('users', id, { id, email: e, name, company, phone: '9015550111', role: role || 'sub', approved: true, trades, authUserId: 'auth-' + id, emailVerifiedAt: ago(900), createdAt: ago(900), serviceArea: 'Shelby County', description: 'Commercial work around Memphis, a crew of six people, ten years.' }, { user_id: id, email: e }); };
  sub('u1', S1, 'Ann Painter', 'Demo Paint Co', ['Painting']); sub('u2', S2, 'Bo Board', 'Demo Drywall LLC', ['Drywall']); sub('u3', SUP, 'Cy Supply', 'Demo Supply House', ['Doors'], 'supplier');
  const stId = e => 'st_' + e.split('@')[0].replace(/[^a-z0-9]+/g, '_');
  const job = (id, o) => putRow('jobs', id, Object.assign({ id, status: 'open', visibility: 'public', draft: false, grayCoRole: 'gc', createdAt: ago(400), createdBy: 'x', postedBy: ADM, scope: 'Interior remodel of the building.' }, o), { job_id: id });
  const plan = n => ({ name: n, type: 'application/pdf', size: 2000, category: 'Plans', fileRef: 'staff/2026-12/' + n.replace(/[^A-Za-z0-9]+/g, '_') + '.pdf' });
  const P1 = [plan('A-101 First Floor Plan.pdf'), plan('A-102 Second Floor Plan.pdf'), plan('E-201 Lighting.pdf')], lite = l => l.map(x => Object.assign({}, x));
  job('J1', { title: 'Demo Clinic Remodel', address: '100 Demo St, Memphis, TN 38103', bidDueDate: day(5), bidDueTime: '14:00', questionsDue: day(2), pmId: stId(PM), pmEmail: PM, siteWalk: { date: day(1), time: '10:00', mandatory: true, location: 'Front door' }, tradesSought: 'Painting, Drywall',
    tradeScopes: [{ id: 't1', trade: 'Painting', scope: 'Paint all walls and ceilings, two coats.\nPaint 14 door frames.' }, { id: 't2', trade: 'Drywall', scope: 'Hang and finish level 4.' }], plans: lite(P1) });
  putRow('plans', 'J1', { items: P1 }, { job_id: 'J1' }); P1.forEach(p => W.STORE.set('subportal-files/' + p.fileRef, W.PDF(p.name)));
  job('J2', { title: 'Demo School Gym', address: '200 Demo Rd', bidDueDate: day(-3), visibility: 'private', status: 'closed', tradesSought: 'Drywall', plans: [] });
  job('J3', { title: 'Demo Library', address: '9 Demo Ave', bidDueDate: day(12), crmProjectId: 'P9', visibility: 'private', tradesSought: 'Drywall', plans: [] });
  job('J4', { title: 'Demo Church Doors', address: '4 Demo Ct', bidDueDate: day(8), visibility: 'private', tradesSought: 'Doors', suppliersCanQuote: true, plans: [] });
  const inv = (id, jobId, email, h, x) => putRow('invites', id, Object.assign({ id, jobId, email, token: 'tok' + id, createdAt: ago(h), company: email.split('@')[1] }, x || {}), { job_id: jobId, email });
  inv('i1', 'J1', S1, 30, { trades: ['Painting'] }); inv('i2', 'J1', S2, 30, { trades: ['Drywall'] }); inv('i3', 'J3', S2, 60); inv('i4', 'J4', SUP, 50, { as: 'supplier' });
  const q = (id, jobId, u, body, h, x) => putRow('questions', id, Object.assign({ id, jobId, userId: u, userName: { u1: 'Ann Painter', u2: 'Bo Board', u3: 'Cy Supply' }[u], userCompany: { u1: 'Demo Paint Co', u2: 'Demo Drywall LLC', u3: 'Demo Supply House' }[u], body, attachments: [], at: ago(h), answer: '', visibility: 'private' }, x || {}), { job_id: jobId, user_id: u });
  q('q1', 'J1', 'u1', 'Is the stair wall on A-101 painted or left bare?', 26, { attachments: [{ name: 'stair photo.jpg', type: 'image/jpeg', fileRef: 'u/u1/stair.jpg' }] });
  q('q2', 'J1', 'u2', 'Which side of the corridor gets the 5/8 board?', 5);
  q('q3', 'J2', 'u2', 'Do you want an alternate for abuse-resistant board?', 200);   /* a closed job, never answered: the oldest */
  q('q0', 'J1', 'u1', 'Is there a bond?', 90, { answer: 'No bond on this one.', answeredAt: ago(88), answeredBy: 'Demo Office', visibility: 'private' });
  const m = (id, jobId, u, body, h, x) => putRow('messages', id, Object.assign({ id, jobId, senderId: u, senderName: { u1: 'Ann Painter', u2: 'Bo Board', u3: 'Cy Supply' }[u], senderCompany: { u1: 'Demo Paint Co', u2: 'Demo Drywall LLC', u3: 'Demo Supply House' }[u], senderRole: 'sub', recipientSubId: null, body, at: ago(h), readBy: [u] }, x || {}), { job_id: jobId, user_id: u });
  m('m1', 'J1', 'u1', 'We can start in January. Is there parking for a lift?', 50);
  putRow('messages', 'm2', { id: 'm2', jobId: 'J1', senderId: stId(OFF), senderName: 'Demo Office', senderCompany: 'GrayCo Construction Services', senderRole: 'admin', recipientSubId: 'u1', body: 'Yes, behind the building.', at: ago(49), readBy: [] }, { job_id: 'J1', user_id: 'u1' });
  m('m3', 'J1', 'u1', 'Thanks. Can we get in on Saturday to measure?', 12);
  putRow('messages', 'm4', { id: 'm4', jobId: 'J1', senderId: 'st_grayco', senderName: 'GrayCo', senderCompany: 'GrayCo Construction Services', senderRole: 'admin', recipientSubId: 'u1', body: 'Plans are now posted.', at: ago(11), readBy: [], kind: 'update', postId: 'planreq_x' }, { job_id: 'J1', user_id: 'u1' });   /* the site's own notice: no answer */
  m('m5', 'J3', 'u2', 'Is the ceiling height still ten feet?', 20);
  m('m6', 'J4', 'u3', 'Do you want the hardware in our quote?', 8);
  putRow('planreqs', 'pr1', { id: 'pr1', jobId: 'J4', userId: 'u3', email: SUP, name: 'Cy Supply', company: 'Demo Supply House', phone: '9015550111', needs: ['plans', 'specs'], note: 'Door schedule please', lang: 'en', at: ago(9), notifiedAt: '', status: 'open' }, { job_id: 'J4', user_id: 'u3', email: SUP });
  return W.fns(path.resolve(BUILD));
}
/* one call to subportal.js as a signed-in person */
let n = 0;
export async function call(F, email, body){
  const t = 'tk-' + email.replace(/\W/g, '') + '-' + (++n); W.TOK[t] = email;
  const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://app.local', authorization: 'Bearer ' + t, 'x-nf-client-connection-ip': '10.1.' + (n >> 8) + '.' + (n & 255) }, queryStringParameters: {}, body: JSON.stringify(body), path: '/.netlify/functions/subportal' });
  let d = {}; try { d = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, d };
}
