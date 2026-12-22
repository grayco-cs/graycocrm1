// test_BIDNOTE.mjs <build-dir> [shot-dir] — patch BIDNOTE (owner 12/3: "be able to comment on the bids from here, jordans i want to say, can
// you please make sure labor is in there etc, and those should go as notifications on the sub portal and here in the bid portal for the sub").
// Offline: the REAL subportal.js / bid-hub.js / bid-inbox.js / portal-access.js on qaa_world's in-memory Supabase; the BUILT bid site
// (desktop + an iPhone-sized touch profile) and the CRM (offline harness). Made-up people, companies, jobs and amounts; e-mail and texts are
// captured — nothing leaves this computer.
//   A. staff comments on a portal bid (quick note + words) → the thread on the bid; 🔔 for the sub (bid site + sub portal); ONE e-mail
//      ("[Bid #…]", reply-to bids@) + ONE text; a second note within 10 minutes → no second e-mail / text
//   B. an e-mailed bid from a sub WITH an account (one login: bid site + sub portal) → linked by the sender's e-mail; the sub sees their own
//      e-mailed bid + the note on the bid site and the sub portal; "Update my bid" → a new bid-site bid, the e-mail kept (history)
//   C. an e-mailed bid from someone with NO account → the e-mail only, to the original sender, with the job's sign-up link; their e-mail
//      reply to bids@ ("[Bid #…]") threads back as the sub's answer; GrayCo hears
//   D. the sub replies (bid site, sub portal) → GrayCo hears (the new-bid path) and "💬 1 new reply" shows; retract (kept, marked)
//   E. never: another sub sees nothing; a sub / non-role staff cannot comment; a customer e-mail is never sent to; STOP honoured
//   F. the bid site (staff desktop + sub iPhone), the CRM's 📊 All bids and 📨 Sub bids — no page errors, no blocking dialogs
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const MAIL = [], SMS = []; const f0 = globalThis.fetch;
const T = { gc_portal_lock: [], gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_portal: [], gc_portal_code: [] };
const sres = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
globalThis.fetch = async (url, init) => {
  const u = String(url); init = init || {};
  if (u.indexOf('api.resend.com') > -1) { if (init.body) MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  if (u.indexOf('api.twilio.com') > -1) { const p = {}; new URLSearchParams(String(init.body)).forEach((v, k) => { p[k] = v; }); SMS.push(p); return { ok: true, status: 201, headers: { get: () => null }, json: async () => ({ sid: 'SM' + SMS.length, status: 'queued' }), text: async () => '{}' }; }
  const x = new URL(u), tm = x.host === 'sb.test' && /^\/rest\/v1\/([a-z_]+)$/.exec(x.pathname);
  if (tm && T[tm[1]]) {
    const tb = T[tm[1]], m = (init.method || 'GET').toUpperCase(), q = x.searchParams, val = v => decodeURIComponent(String(v)).replace(/^eq\./, '');
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => tb.push(Object.assign({ created_at: new Date().toISOString() }, r))); return sres(201, []); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) { if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue; if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k] == null ? '' : r[k]) === val(v)); else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > decodeURIComponent(v.slice(3))); }
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return sres(200, rows); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return sres(204, ''); }
    return sres(200, JSON.parse(JSON.stringify(rows)));
  }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test', TWILIO_ACCOUNT_SID: 'AC_test_sid', TWILIO_AUTH_TOKEN: 'test-twilio-token', TWILIO_FROM: '+19015550100' });
delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
const PA = require(path.join(BUILD, 'netlify/functions/portal-access.js'));
/* STALE (patch MAILGUARD): bids@ holds an unknown sender until an admin approves the sender once — the made-up electrician and the stranger were approved before */
{ const MG = require(path.join(BUILD, 'netlify/functions/_lib/mailguard.js')), r0 = MG.D.read;
  MG.D.read = async k => k === MG.KEYS.known ? { v: ['demoelectric', 'demoother'].map(d => ({ v: '@' + d + '.test', boxes: ['bids'] })) } : r0(k); }
let ipN = 0; const ip = () => '10.7.' + Math.floor(++ipN / 250) + '.' + (ipN % 250);
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': ip() }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const portal = async (sess, action, body) => { const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.grayco-cs.com', 'x-portal-session': sess, 'x-nf-client-connection-ip': ip() }, body: JSON.stringify(Object.assign({ action }, body || {})) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com', FLD = 'field@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('leads', []); W.H.cset('estimates', []); W.H.cset('gc_supplier_pos', []);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-field', name: 'Demo Field', email: FLD, role: 'Field', active: true }]);
W.H.cset('projects', [{ id: 'P1', name: 'Belltower Club', client: 'Demo Hunting Club', address: '1 Bell Ct', status: 'estimating', autoPO: 'T801', pm: 'Demo Owner', subs: [], createdAt: ago(300), updatedAt: ago(48), files: [] }]);
W.H.cset('customers', [{ id: 'CU1', name: 'Demo Customer', email: 'cathy@democustomer.test' }]);
W.H.cset('vendors', [{ id: 'SR', name: 'Demo Roofing LLC', company: 'Demo Roofing LLC', contact: 'Rita Roof', email: 'rita@demoroof.test', isSub: true, trade: 'Roofing' }]);
W.H.cset('subs', [{ id: 'SR', name: 'Demo Roofing LLC', company: 'Demo Roofing LLC', email: 'rita@demoroof.test', trade: 'Roofing', isSub: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: FLD, name: 'Demo Field', role: 'staff', profile: 'field', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st_own' };
const OT = tokOf(OWN), FT = tokOf(FLD);
const PAPERS = id => putRow('subdocs', id, { items: ['w9', 'insurance_general', 'insurance_workers_comp'].map(k => ({ id: 'd' + k, type: k, fileName: k + '.pdf', fileRef: 'u/' + id + '/' + k + '.pdf', expirationDate: k === 'w9' ? null : DAY(200) })) }, { user_id: id });
const SUBS = {
  ann: { id: 'u_ann', email: 'ann@demodrywall.test', name: 'Ann Board', company: 'Demo Drywall LLC', phone: '9015550111', trades: ['Drywall'] },
  pete: { id: 'u_pete', email: 'pete@demopaint.test', name: 'Pete Brush', company: 'Demo Painting Co', phone: '9015550122', trades: ['Painting'] },
  rita: { id: 'u_rita', email: 'rita@demoroof.test', name: 'Rita Roof', company: 'Demo Roofing LLC', phone: '9015550133', trades: ['Roofing'] },
};
Object.values(SUBS).forEach(u => { putRow('users', u.id, Object.assign({ role: 'sub', approved: true, authUserId: 'auth-' + u.id, emailVerifiedAt: ago(500) }, u), { user_id: u.id, email: u.email }); ACC[u.email] = { pw: 'Pass-' + u.id + '-1', id: 'auth-' + u.id }; PAPERS(u.id); });
const BT = 'j_belltower_demo';
putRow('jobs', BT, { id: BT, title: 'Belltower Club - Clubhouse', address: '1 Bell Ct, Demo TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(6), bidDueTime: '14:00', grayCoRole: 'sub',
  tradesSought: 'Drywall, Painting, Electrical, Roofing', pmId: 'st_own', estimatorId: 'st_own', crmProjectId: 'P1', poNumber: 'T801', postedAt: ago(400), postedBy: OWN, createdAt: ago(400), plans: [] }, { job_id: BT });
['ann', 'pete'].forEach(k => putRow('invites', 'inv_' + k, { id: 'inv_' + k, jobId: BT, email: SUBS[k].email, usedAt: ago(300), usedBy: SUBS[k].id }, { job_id: BT, email: SUBS[k].email }));
putRow('bids', 'b_ann', { id: 'b_ann', jobId: BT, userId: 'u_ann', userName: 'Ann Board', userCompany: 'Demo Drywall LLC', userEmail: SUBS.ann.email, userPhone: SUBS.ann.phone, amount: 47900, trade: 'Drywall', scope: 'Hang, tape, finish level 4', docs: [{ id: 'a_ann', name: 'ann-bid.pdf', type: 'application/pdf', size: 900, fileRef: 'u/u_ann/ann-bid.pdf' }] /* patch BIDPDF2: a bid-site bid carries its PDF */, submittedAt: ago(100) }, { job_id: BT, user_id: 'u_ann' });
putRow('bids', 'b_pete', { id: 'b_pete', jobId: BT, userId: 'u_pete', userName: 'Pete Brush', userCompany: 'Demo Painting Co', userEmail: SUBS.pete.email, amount: 12100, trade: 'Painting', scope: 'Interior paint', docs: [], submittedAt: ago(90) }, { job_id: BT, user_id: 'u_pete' });
['ann', 'pete'].forEach(k => putRow('activity', 'a_' + k, { id: 'a_' + k, jobId: BT, userId: SUBS[k].id, userName: SUBS[k].name, userCompany: SUBS[k].company, kind: 'view', at: ago(120) }, { job_id: BT, user_id: SUBS[k].id }));
/* the sub portal (portal.grayco-cs.com): Rita's and Ann's sessions (their CRM sub records → their bid-site profiles, one login) */
const SESS_R = 'R'.repeat(43), SESS_A = 'A'.repeat(43);
W.H.cset('vendors', [{ id: 'SR', name: 'Demo Roofing LLC', company: 'Demo Roofing LLC', contact: 'Rita Roof', email: 'rita@demoroof.test', isSub: true, trade: 'Roofing' }, { id: 'SA', name: 'Demo Drywall LLC', company: 'Demo Drywall LLC', contact: 'Ann Board', email: 'ann@demodrywall.test', isSub: true, trade: 'Drywall' }]);
T.gc_portal_session.push({ id: sha(SESS_R), kind: 'partner', sub_id: 'SR', links: ['r'.repeat(43)], expires_at: new Date(Date.now() + 864e5).toISOString(), last_seen_at: new Date().toISOString() });
T.gc_portal_session.push({ id: sha(SESS_A), kind: 'partner', sub_id: 'SA', links: ['a'.repeat(43)], expires_at: new Date(Date.now() + 864e5).toISOString(), last_seen_at: new Date().toISOString() });
T.gc_sub_link.push({ token: 'r'.repeat(43), sub_id: 'SR', revoked: false }, { token: 'a'.repeat(43), sub_id: 'SA', revoked: false });

const mailIn = async (from, subject, text, files, mid) => { if (BI._test.resetKvTable) BI._test.resetKvTable();
  const r = await BI._test.processEvent({ type: 'email.received', data: { from, to: ['bids@grayco-cs.com'], subject, text, message_id: mid, created_at: new Date().toISOString(),
    attachments: (files || []).map(f => ({ filename: f.name, content_type: 'application/pdf', content: f.buf.toString('base64'), size: f.buf.length })) } }, { inline: true });
  return r && r.body; };
const em = () => ((DB.lkv.get('gc_sub_bids_email') || {}).value || []);
const byFrom = e => em().find(x => x.sub && x.sub.email === e) || null;
const mailTo = e => MAIL.filter(m => JSON.stringify(m.to || '').toLowerCase().includes(e));
const smsTo = ph => SMS.filter(x => String(x.To).replace(/\D/g, '').endsWith(ph));
const note = (op, tok, b) => call(tok, Object.assign({ action: 'bid-note', op }, b));
const errs = []; let dialogs = 0;
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
async function newPage(ctx, tag){ const p = await ctx.newPage(); p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200))); p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); }); return p; }
async function authRoutes(ctx){
  await ctx.route(u => { const x = new URL(u); return x.host === W.SBH && x.pathname === '/auth/v1/user'; }, async r => {
    const rq = r.request(), t = String(rq.headers().authorization || '').replace(/^Bearer\s+/i, ''), e = TOK[t];
    if (!e) return r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"bad token"}' });
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: ACC[e].id, email: e }) });
  });
  return ctx;
}
async function openJob(P, title){ await P.waitForSelector('h3:has-text("' + title + '")', { timeout: 30000 }); await P.click('h3:has-text("' + title + '")'); await P.waitForSelector('text=Plans & Documents', { timeout: 20000 }); }

const C = await W.H.computer(OWN, { build: BUILD });
try {
  /* ══ A. a portal bid ══ */
  const m0 = MAIL.length, s0 = SMS.length;
  /* A0 the owner's rule (patch SUBQUIET, 12/9: "Don't send a bunch of e-mails to subs. They use the portal … just when it's urgent"): a note on a bid
     is not on the 📬 Urgent for subs list until he puts it there */
  putRow('users', 'u_dan', { id: 'u_dan', role: 'sub', approved: true, authUserId: 'auth-u_dan', emailVerifiedAt: ago(500), email: 'dan@demotile.test', name: 'Dan Tile', company: 'Demo Tile LLC', phone: '9015550144', trades: ['Tile'] }, { user_id: 'u_dan', email: 'dan@demotile.test' });
  putRow('jobs', 'j_tile_demo', { id: 'j_tile_demo', title: 'Lakeside Tile Demo', status: 'closed', visibility: 'private', draft: false, bidDueDate: DAY(6), tradesSought: 'Tile', pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(400), postedBy: OWN, createdAt: ago(400), plans: [] }, { job_id: 'j_tile_demo' });
  putRow('bids', 'b_dan', { id: 'b_dan', jobId: 'j_tile_demo', userId: 'u_dan', userName: 'Dan Tile', userCompany: 'Demo Tile LLC', userEmail: 'dan@demotile.test', userPhone: '9015550144', amount: 8000, trade: 'Tile', scope: 'Tile', docs: [], submittedAt: ago(90) }, { job_id: 'j_tile_demo', user_id: 'u_dan' });
  const a0 = await note('add', OT, { id: 'b_dan', text: 'Is grout included?' });
  ok('A0 not on the owner\'s urgent list (the default) → the note is on the bid and in the sub\'s 🔔, NO e-mail and NO text, and staff is told so', a0.code === 200 && !!rowData('duenotes/bidnote__j_tile_demo__u_dan') && MAIL.length === m0 && SMS.length === s0 && a0.b.sent.notice === true && /e-mail: portal only/.test(JSON.stringify(a0.b.sent.why)) && /text: portal only/.test(JSON.stringify(a0.b.sent.why)), a0.b);
  /* from here on the owner has put "Note / question on their bid" on his urgent list (no quiet hours, so the clock of the test machine does not matter) */
  await require(path.join(BUILD, 'netlify/functions/_lib/subnotify.js')).save({ kinds: { bid_note: true }, quietFrom: 0, quietTo: 0 }, OWN);
  const a1 = await note('add', OT, { id: 'b_ann', chips: ['Please confirm labor is included'], text: 'Jordan asks: is the corner bead in your number?' });
  const ann = rowData('bids/b_ann');
  ok('A1 staff comments on a portal bid (quick note + words) → kept ON the bid, who / when', a1.code === 200 && (ann.comments || []).length === 1 && /labor is included/.test(ann.comments[0].text) && /corner bead/.test(ann.comments[0].text) && ann.comments[0].by === OWN && !!ann.comments[0].at, a1);
  const dn = rowData('duenotes/bidnote__' + BT + '__u_ann');
  ok('A2 🔔 a notification for Ann (the bid site + the sub portal read it): "GrayCo asked about your bid: …"', !!dn && /GrayCo asked about your bid/.test(dn.title) && /corner bead/.test(dn.body) && !dn.readAt, dn);
  const am = mailTo(SUBS.ann.email).slice(), at = smsTo(SUBS.ann.phone);
  ok('A3 ONE e-mail to Ann: "[Bid #P…]" in the subject, replies go to bids@in (the CRM), a link to the job on the bid site', am.length === 1 && /\[Bid #P[0-9A-F]{7}\]/.test(am[0].subject) && am[0].reply_to === 'bids@in.grayco-cs.com' /* patch SUBREPLY: straight to the CRM's bid inbox */ && /bids\.test\/\?open=j_belltower_demo/.test(am[0].html), am.map(m => [m.subject, m.reply_to]));
  ok('A4 ONE text to Ann (the note + the link, STOP line)', at.length === 1 && /corner bead/.test(at[0].Body) && /STOP/.test(at[0].Body), at);
  const a2 = await note('add', OT, { id: 'b_ann', text: 'Also: does it include the soffits?' });
  ok('A5 a second note within 10 minutes → on the bid + the 🔔, NO second e-mail / text (one message)', a2.code === 200 && a2.b.sent.deduped === true && mailTo(SUBS.ann.email).length === 1 && smsTo(SUBS.ann.phone).length === 1 && /soffits/.test(rowData('duenotes/bidnote__' + BT + '__u_ann').body), a2.b);
  /* ══ E. who may ══ */
  const fx = await note('add', FT, { id: 'b_ann', text: 'hi' });
  const px = await note('add', tokOf(SUBS.pete.email), { id: 'b_ann', text: 'hi' });
  ok('E1 a staff member without the role (not admin / estimator / office / the job\'s PM) cannot comment; a sub cannot use the staff action', fx.code === 403 && px.code === 403 && (rowData('bids/b_ann').comments || []).length === 2, { fx, px });
  const pm = await note('mine', tokOf(SUBS.pete.email), {});
  const pl = ((await call(tokOf(SUBS.pete.email), { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
  const pr = await note('reply', tokOf(SUBS.pete.email), { id: 'b_ann', text: 'I can answer for Ann' });
  ok('E2 another sub sees nothing: Pete\'s notes are empty, his bids are his own, he cannot reply on Ann\'s bid', pm.code === 200 && pm.b.threads.length === 0 && pl.every(b => b.userId === 'u_pete' && !(b.comments || []).length) && pr.code === 404, { pm: pm.b, pl: pl.map(b => b.id), pr });
  /* ══ D. Ann replies on the bid site ══ */
  const sm0 = MAIL.length;
  const am2 = await note('mine', tokOf(SUBS.ann.email), {});
  const th = am2.b.threads.find(x => x.bidId === 'b_ann') || {};
  ok('D1 Ann\'s own thread: GrayCo\'s notes as "GrayCo" (no staff e-mail), 2 unread', th.jobId === BT && th.comments.length === 2 && th.unread === 2 && !JSON.stringify(th).includes(OWN), th);
  const rp = await note('reply', tokOf(SUBS.ann.email), { id: 'b_ann', text: 'Yes, labor and corner bead are included. Soffits are not.' });
  const lst = await note('list', OT, { jobId: BT });
  ok('D2 Ann replies → on the bid as the sub\'s answer; GrayCo sees "1 new reply"', rp.code === 200 && (lst.b.threads.b_ann || {}).unread === 1 && lst.b.threads.b_ann.comments.slice(-1)[0].from === 'sub', { rp: rp.b, t: lst.b.threads.b_ann });
  const staffMail = MAIL.slice(sm0).filter(m => /Reply on a bid/.test(m.subject));
  const posts = (W.H.cget ? W.H.cget('gc_job_messages') : null) || [];
  ok('D3 GrayCo hears the way a new bid is told: the PM / estimator e-mail "💬 Reply on a bid" (+ the job\'s 🔔 post)', staffMail.length === 1 && JSON.stringify(staffMail[0].to).includes(OWN) && /Soffits are not/.test(staffMail[0].html), { staffMail: staffMail.map(m => m.subject), posts: Array.isArray(posts) ? posts.length : posts });
  ok('D4 Ann\'s 🔔 is read once she answered', !!(rowData('duenotes/bidnote__' + BT + '__u_ann') || {}).readAt);
  /* retract: kept, marked */
  const cid = rowData('bids/b_ann').comments[1].id;
  const rt = await note('retract', OT, { id: 'b_ann', noteId: cid });
  const ann2 = rowData('bids/b_ann'), am3 = await note('mine', tokOf(SUBS.ann.email), {});
  const rn = (am3.b.threads[0] || { comments: [] }).comments.find(n => n.id === cid) || {};
  ok('D5 ↩ Retract → kept with who / when (never deleted, never edited); the sub sees "taken back" with no text', rt.code === 200 && ann2.comments.length === 3 && ann2.comments[1].retracted === true && ann2.comments[1].retractedBy === OWN && /soffits/.test(ann2.comments[1].text) && rn.retracted === true && !rn.text, { c: ann2.comments, rn });
  /* a staff page saving the bid (an old copy) never drops the thread */
  const stale = Object.assign({}, rowData('bids/b_ann'), { comments: [] });
  await call(OT, { action: 'save', key: 'bids', upsert: [stale], del: [] });
  ok('D6 a staff page saving the bid (accept / an old copy) never changes the thread (server-kept)', (rowData('bids/b_ann').comments || []).length === 3);
  /* Ann updates her bid: history kept */
  const annB = (((await call(tokOf(SUBS.ann.email), { action: 'load', keys: ['bids'] })).b.data || {}).bids || []).find(b => b.id === 'b_ann');
  const up = await call(tokOf(SUBS.ann.email), { action: 'save', key: 'bids', upsert: [Object.assign({}, annB, { amount: 49100, scope: 'Hang, tape, finish level 4 — labor and corner bead included', submittedAt: annB.submittedAt })], del: [] });
  const ann3 = rowData('bids/b_ann');
  ok('D7 "Update my bid" → the new amount; what it was is kept (history), the thread stays', up.code === 200 && ann3.amount === 49100 && (ann3.revisions || []).length === 1 && ann3.revisions[0].amount === 47900 && ann3.comments.length === 3, { up, rev: ann3.revisions });
  /* ══ B. an e-mailed bid from a sub WITH an account (Rita: the CRM sub, on the bid site) ══ */
  await mailIn('Rita Roof <rita@demoroof.test>', 'Belltower Club Clubhouse roofing bid', 'Our bid for the Belltower Club clubhouse roofing is $22,400.00.\nRita', [{ name: 'demo-roof.pdf', buf: W.PDF('ROOF') }], '<r1@demo.test>');
  const er = byFrom('rita@demoroof.test');
  ok('B0 Rita\'s e-mailed bid is matched to the job', !!er && er.jobId === BT, er);
  const rk = 'em_' + er.id, rm0 = mailTo(SUBS.rita.email).length;
  const b1 = await note('add', OT, { id: rk, chips: ['Please break out material vs labor'] });
  ok('B1 staff comments on the e-mailed bid → kept on the e-mail record; linked to her account by the sender\'s e-mail → 🔔 + e-mail + text', b1.code === 200 && (byFrom('rita@demoroof.test').comments || []).length === 1 && !!rowData('duenotes/bidnote__' + BT + '__u_rita') && mailTo(SUBS.rita.email).length === rm0 + 1 && smsTo(SUBS.rita.phone).length === 1 && /\[Bid #E[0-9A-F]{7}\]/.test(mailTo(SUBS.rita.email).slice(-1)[0].subject), b1.b);
  const RT = tokOf(SUBS.rita.email);
  const rl = (await call(RT, { action: 'load', keys: ['jobs', 'bids'] })).b.data || {};
  const rb = (rl.bids || []).find(b => b.id === rk);
  ok('B2 Rita (one login) sees the private job her e-mailed bid is on, and her OWN e-mailed bid with GrayCo\'s note (no staff names)', (rl.jobs || []).some(j => j.id === BT) && !!rb && rb.userId === 'u_rita' && rb.amount === 22400 && (rb.comments || []).length === 1 && !JSON.stringify(rb).includes(OWN) && !(rl.bids || []).some(b => b.userId !== 'u_rita'), { jobs: (rl.jobs || []).map(j => j.id), bids: (rl.bids || []).map(b => b.id) });
  const pp = await portal(SESS_R, 'p-bidjobs');
  const pj = ((pp.j && pp.j.jobs) || []).find(j => j.id === BT) || {};
  ok('B3 the CRM sub portal (portal.grayco-cs.com): Rita\'s job shows her e-mailed bid as hers, GrayCo\'s note and the 🔔 reminder', pp.code === 200 && !!pj.myBid && pj.myBid.amount === 22400 && !!pj.bidNotes && pj.bidNotes.comments.length === 1 && /break out material/.test(pj.bidNotes.comments[0].text) && ((pp.j.reminders || []).some(n => /GrayCo asked about your bid/.test(n.title))), { code: pp.code, myBid: pj.myBid, notes: pj.bidNotes, rem: pp.j && pp.j.reminders });
  const pr2 = await portal(SESS_R, 'p-bid-note-reply', { bidId: rk, text: 'Material 14,000 / labor 8,400.' });
  ok('B4 Rita replies from the sub portal → on the e-mailed bid as her answer (via the sub portal)', pr2.code === 200 && byFrom('rita@demoroof.test').comments.slice(-1)[0].from === 'sub' && byFrom('rita@demoroof.test').comments.slice(-1)[0].via === 'portal', pr2);
  const ap = await portal(SESS_A, 'p-bidjobs'), aj = ((ap.j && ap.j.jobs) || []).find(j => j.id === BT) || {};
  ok('B5 the sub portal shows Ann only her own thread (never Rita\'s)', ap.code === 200 && !!aj.bidNotes && aj.bidNotes.bidId === 'b_ann' && !JSON.stringify(ap.j).includes('Material 14,000'), aj.bidNotes);
  /* ══ C. an e-mailed bid from someone with NO account ══ */
  await mailIn('Eli Spark <eli@demoelectric.test>', 'Belltower Club Clubhouse - electrical bid', 'Our bid for the Belltower Club clubhouse electrical work is $31,500.00.\nEli\nDemo Electric LLC', [{ name: 'demo-electric.pdf', buf: W.PDF('ELEC') }], '<e1@demo.test>');
  const ee = byFrom('eli@demoelectric.test'), ek = 'em_' + ee.id;
  const c1 = await note('add', OT, { id: ek, chips: ['Please confirm exclusions'] });
  const elm = mailTo('eli@demoelectric.test');
  ok('C1 no account anywhere → ONE e-mail to the original sender with the job\'s sign-up link (invite, linked to this job); its 🔔 copy waits under that e-mail only (SUBQUIET: every sub notice has a portal copy), on no other sub', c1.code === 200 && elm.length === 1 && /\?invite=[a-f0-9]{32}&amp;job=j_belltower_demo|\?invite=[a-f0-9]{32}&job=j_belltower_demo/.test(elm[0].html) && rowsOf('invites').some(r => r.email === 'eli@demoelectric.test' && r.job_id === BT) && rowsOf('duenotes').filter(r => /eli@/.test(JSON.stringify(r.data))).every(r => r.data.userId === 'e:eli@demoelectric.test'), { n: elm.length, links: (((elm[0] || {}).html || '').match(/href="[^"]+/g) || []), inv: rowsOf('invites').filter(r => /eli/.test(JSON.stringify(r))).map(r => [r.email, r.job_id]), dn: rowsOf('duenotes').filter(r => /eli/.test(JSON.stringify(r.data))).map(r => r.data), sent: c1.b && c1.b.sent });
  const tokE = (/\[Bid #(E[0-9A-F]{7})\]/.exec(elm[0].subject) || [])[1];
  const sm1 = MAIL.length;
  const rr = await mailIn('Eli Spark <eli@demoelectric.test>', 'Re: GrayCo has a question about your bid — Belltower Club - Clubhouse [Bid #' + tokE + ']', 'Exclusions: permits and trenching.\n\nOn Thu, Dec 3, 2026 at 10:00 AM GrayCo <portal@grayco-cs.com> wrote:\n> GrayCo has a note on your bid\n> Please confirm exclusions.', [], '<e2@demo.test>');
  const ec = byFrom('eli@demoelectric.test').comments || [];
  ok('C2 Eli\'s e-mail reply to bids@ threads back onto his bid as the sub\'s answer (quoted text dropped); not a new bid', !!rr && rr.inbox === 'bid-note' && ec.length === 2 && ec[1].from === 'sub' && ec[1].via === 'email' && /permits and trenching/.test(ec[1].text) && !/question about your bid/.test(ec[1].text) && em().filter(x => x.sub && x.sub.email === 'eli@demoelectric.test').length === 1, { rr, ec });
  ok('C3 … and GrayCo hears ("💬 Reply on a bid")', MAIL.slice(sm1).some(m => /Reply on a bid/.test(m.subject)));
  const rr2 = await mailIn('Mallory <mallory@demoother.test>', 'Re: [Bid #' + tokE + ']', 'I am not Eli', [], '<e3@demo.test>');
  ok('C4 someone else using that subject is NOT put on Eli\'s bid', (byFrom('eli@demoelectric.test').comments || []).length === 2 && !(rr2 && rr2.inbox === 'bid-note'), rr2);
  /* a customer e-mail is never sent to; STOP honoured */
  DB.lkv.set('gc_sub_bids_email', { key: 'gc_sub_bids_email', value: em().concat([{ id: 'sbe_cust1', at: ago(5), sub: { name: 'Cathy', email: 'cathy@democustomer.test', phone: '9015550199' }, subject: 'Belltower roofing', text: '$1', files: [], jobId: BT, jobTitle: 'Belltower Club - Clubhouse', status: 'matched' }]), updated_at: new Date().toISOString() });
  const cu = await note('add', OT, { id: 'em_sbe_cust1', text: 'x' });
  ok('E3 a customer\'s address is never e-mailed or texted (kept on the bid only)', cu.code === 200 && mailTo('cathy@democustomer.test').length === 0 && smsTo('9015550199').length === 0 && /customer/.test(JSON.stringify(cu.b.sent.why)), cu.b);
  W.H.cset('__noop', 1);
  /* ══ F. the bid site in the browser ══ */
  /* staff, desktop: the cards, the thread, a comment through the page */
  const ctx = await authRoutes(await W.bidsCtx(C.b, BUILD, F, 'desktop'));
  const A = await newPage(ctx, 'staff'); await A.goto('https://bids.test/'); await W.bidsLogin(A, OWN, 'Owner-Pass-1');
  await openJob(A, 'Belltower Club');
  await A.waitForSelector('[data-bn-staff="b_ann"] [data-bn-note]', { timeout: 20000 }).catch(() => {});
  const cardA = await text(A, '[data-bid-row="b_ann"]');
  ok('F1 staff bid card: the thread under the bid ("You: …" / "Sub: …", the retracted one marked), "💬 Comment / ask the sub"', /You:[\s\S]*corner bead/.test(cardA) && /Sub:[\s\S]*Soffits are not/.test(cardA) && /retracted/.test(cardA) && !!(await A.$('[data-bn-open="b_ann"]')), cardA.slice(0, 900));
  ok('F2 the e-mailed bid card shows its thread too (Eli\'s e-mail answer) and "💬 1 new reply"; Activity card badge', !!(await until(async () => /permits and trenching/.test(await text(A, '[data-bid-row="' + ek + '"]')) && !!(await A.$('[data-bn-unread="' + ek + '"]')))) && !!(await A.$('[data-bn-badge="' + ek + '"]')), await text(A, '[data-bid-row="' + ek + '"]'));
  await A.click('[data-bn-open="b_pete"]');
  await A.click('[data-bn-box="b_pete"] [data-bn-chip="Please send your COI/W-9"]');
  await A.fill('[data-bn-text="b_pete"]', 'Thanks Pete.');
  await A.click('[data-bn-send="b_pete"]');
  ok('F3 inline box (no popup): a quick note + words → sent, the thread shows it, "✓ Sent … e-mail"', !!(await until(async () => /COI\/W-9/.test(await text(A, '[data-bn-staff="b_pete"]')) && /Sent/.test(await text(A, '[data-bn-msg="b_pete"]')))) && (rowData('bids/b_pete').comments || []).length === 1 && mailTo(SUBS.pete.email).length === 1, await text(A, '[data-bn-staff="b_pete"]'));
  await A.click('[data-bn-unread="' + ek + '"]');
  ok('F4 opening the reply clears "💬 1 new reply" (seen on the server)', !!(await until(async () => !(await A.$('[data-bn-unread="' + ek + '"]')))) && !!byFrom('eli@demoelectric.test').notesSeenAt);
  if (SHOTS) await A.screenshot({ path: path.join(SHOTS, 'bidnote_staff.png'), fullPage: true });
  await A.close();
  /* the sub (Rita), iPhone: the 🔔, the banner, Reply, Update my bid */
  await note('add', OT, { id: rk, text: 'One more: is tear-off included?' });
  const pctx = await authRoutes(await W.bidsCtx(C.b, BUILD, F, 'phone', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }));
  const P = await newPage(pctx, 'rita-phone'); await P.goto('https://bids.test/'); await W.bidsLogin(P, SUBS.rita.email, 'Pass-u_rita-1');
  ok('F5 Rita\'s bid site: a 🔔 in the header (unread GrayCo note) and the 🔔 reminder on the job list', !!(await P.waitForSelector('[data-bn-bell]', { timeout: 30000 }).catch(() => null)) && !!(await until(async () => /GrayCo asked about your bid/.test(await text(P, '[data-bidreminders]')))));
  await P.click('[data-bn-bell]');
  await P.waitForSelector('[data-bn-banner="' + BT + '"]', { timeout: 20000 }).catch(() => {});
  const ban = await text(P, '[data-bn-banner="' + BT + '"]');
  ok('F6 the bell opens the job: the banner "GrayCo asked about your bid: …" with the thread, Reply and Update my bid', /GrayCo asked about your bid/.test(ban) && /tear-off/.test(ban) && /break out material/.test(ban) && !!(await P.$('[data-bn-update="' + rk + '"]')), ban);
  await P.fill('[data-bn-reply-text="' + rk + '"]', 'Tear-off is included.');
  await P.click('[data-bn-reply="' + rk + '"]');
  ok('F7 Rita replies on the bid site (phone) → on her e-mailed bid', !!(await until(() => (byFrom('rita@demoroof.test').comments || []).some(n => n.from === 'sub' && /Tear-off is included/.test(n.text)))));
  await P.click('[data-bn-update="' + rk + '"]');
  const amt = await P.$('[data-bid-form="1"] input[data-bid-amount]');   /* patch BIDPDF3: "📎 Your bid (PDF)" is the form's first box now */
  ok('F8 "Update my bid" takes her to her bid form with her e-mailed amount', !!amt && /22,?400/.test(await amt.inputValue()), amt ? await amt.inputValue() : null);
  await amt.fill('23,100');
  await P.fill('[data-bid-scope]', 'Tear-off and re-roof').catch(() => {}); await P.fill('[data-bid-exclusions]', 'Decking').catch(() => {});   /* patch BIDPDF3: no PDF → Scope Included + Exclusions are required */
  await P.click('[data-bid-form="1"] button:has-text("Update")').catch(async () => { await P.click('[data-bid-form="1"] button:has-text("Submit")'); });
  const rv = await until(() => rowData('bids/b_rv_' + er.id));
  ok('F9 her update is a new bid-site bid ($23,100) that says it replaces the e-mailed one; the e-mail is kept as it came (history)', !!rv && rv.amount === 23100 && rv.revisesEmail === rk && rv.userId === 'u_rita' && byFrom('rita@demoroof.test').amount == null && /22,400/.test(byFrom('rita@demoroof.test').text), rv);
  const w = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }));
  ok('F10 the job page fits the phone (no sideways scroll)', w.sw <= w.w + 1, w);
  if (SHOTS) await P.screenshot({ path: path.join(SHOTS, 'bidnote_sub_phone.png'), fullPage: true });
  await P.close();
  /* ══ the CRM ══ */
  await W.wireCrm(C, BUILD, F);
  ok('F11 the owner signs in to the CRM', await W.H.signIn(C, OWN, 60000));
  await until(() => C.ev(() => !!(window._gcBidEst && window._gcBidEst.open && window._gcBidNote)), 90000);
  await C.ev(id => window._gcBidEst.open(id), BT);
  const crm = await until(() => C.ev(() => { const l = [...document.querySelectorAll('#gcsys-modal [data-bn-crm]')].map(e => ({ k: e.getAttribute('data-bn-crm'), t: e.innerText })); return l.length >= 3 && l.some(x => /corner bead/.test(x.t)) ? l : null; }), 25000);
  ok('F12 CRM 📊 All bids: each bid has its thread + "💬 Comment / ask the sub" (the same notes as the bid site)', !!crm && crm.some(x => x.k === 'b_ann' && /corner bead/.test(x.t) && /Comment \/ ask the sub/.test(x.t)) && crm.some(x => x.k === ek && /permits and trenching/.test(x.t)), crm);
  await C.ev(() => document.querySelector('#gcsys-modal [data-bn-act="open"][data-bn-k="b_pete"]').click());
  await until(() => C.ev(() => !!document.querySelector('#gcsys-modal [data-bn-text="b_pete"]')), 5000);
  await C.ev(() => { const t = document.querySelector('#gcsys-modal [data-bn-text="b_pete"]'); t.value = 'From the CRM: please include primer.'; t.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#gcsys-modal [data-bn-act="send"][data-bn-k="b_pete"]').click(); });
  ok('F13 a comment from the CRM (inline, no popup) → on the bid, shown in the row; within 10 min of the last → no second e-mail to Pete', !!(await until(() => (rowData('bids/b_pete').comments || []).some(n => /primer/.test(n.text) && n.via === 'crm'))) && !!(await until(() => C.ev(() => /primer/.test((document.querySelector('#gcsys-modal [data-bn-crm="b_pete"]') || {}).innerText || '')))) && mailTo(SUBS.pete.email).length === 1);
  await C.ev(() => { const m = document.getElementById('gcsys-modal'); if (m) m.remove(); });
  await C.ctx.route(u => { const x = new URL(u); return x.host === 'app.local' && x.pathname === '/.netlify/functions/bid-inbox'; }, async r => { if (BI._test.resetKvTable) BI._test.resetKvTable(); const resp = await W.callFn({ handler: BI.handler }, r.request(), 'https://app.local'); return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body }); });
  await until(() => C.ev(() => typeof window._gcSubBids === 'function'), 30000);
  await C.ev(() => window._gcSubBids());
  const sbx = await until(() => C.ev(id => { const e = document.querySelector('#gc-sb-pop [data-bn-crm="em_' + id + '"]'); return e && /permits and trenching/.test(e.innerText) ? e.innerText : null; }, ee.id), 20000);
  ok('F14 CRM 📨 Sub bids (bids@): the e-mailed bid shows its thread and "💬 Comment / ask the sub"', !!sbx && /Comment \/ ask the sub/.test(sbx), sbx);
  ok('F15 CRM: no page errors, no blocking dialogs', C.errs.length === 0 && C.dialogs.length === 0, { e: C.errs, d: C.dialogs });
} catch (e) { ok('run', false, String(e && e.stack || e).slice(0, 1200)); }
ok('F16 bid site: no page errors, no blocking dialogs', errs.length === 0 && dialogs === 0, { errs, dialogs });
await C.close();
const n = R.filter(Boolean).length; console.log('\nBIDNOTE ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
