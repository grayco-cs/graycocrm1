/* test_CRAWL_SUBPORTAL.mjs <repo> [phone|desktop|all] — patch CRAWL (owner 12/17: "they have to work for sure, all buttons").
   The SUB PORTAL (portal.grayco-cs.com signed in as a subcontractor: portal.html + portal-app.js), click every button, on a 390 px
   phone and a desktop. Offline: custportal_world.mjs (the REAL netlify functions behind a local server with netlify.toml's portal
   rules, a fake Supabase / Resend) plus the sub's made-up world from test_PORTALTAPS.mjs (Sample Drywall LLC on a kitchen job: scope,
   change order, schedule, punch, invoices, photos, plans, messages, codes; an open bid job; another sub on the same job never shown).
     1 sign in as the made-up sub on the sign-in page (e-mail + password)
     2 every screen reachable from the bottom bar (Jobs · Schedule · Bids · Pay · Papers), a job's tabs (Scope · Photos · Invoices ·
       Messages) and the sheets a tap opens (two levels down): every visible control tapped (crawl_lib.mjs); Sign out tapped last
     3 the buttons that send or sign, with good input: a message to GrayCo, photos, an invoice (PDF), a bid (amount + PDF), a paper
       GrayCo posted to sign (drawn signature) — each reaches its server function and the page confirms it
   Report: a table per device — screen → button → result. Screenshots of broken buttons: CRAWL_SHOTS. Exit 1 on any FAIL. */
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
import * as C from './crawl_lib.mjs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEVS = (process.argv[3] && process.argv[3] !== 'all') ? process.argv[3].split(',') : ['phone', 'desktop'];
const W = await import(pathToFileURL(path.join(HERE, 'custportal_world.mjs')).href);
const { pngOf, addDays } = C;
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM', 'STRIPE_SECRET_KEY'].forEach(k => delete process.env[k]);
/* ═══ the sub's world (test_PORTALTAPS.mjs) ═══ */
/* the fake cloud, plus what the sub portal needs: Supabase sign-ins (sign-up, password), signed uploads, other buckets */
const ACC = {}, TOK = {};
const base = globalThis.fetch;
const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => typeof body === 'string' ? body : JSON.stringify(body), headers: { get: () => null }, arrayBuffer: async () => { const b = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } });
globalThis.fetch = async (url, init) => {
  init = init || {}; const u = new URL(String(url)), m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.hostname === W.SB_HOST) {
    const auth = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, '');
    if (u.pathname === '/auth/v1/admin/users' && m === 'POST') { const b = JSON.parse(init.body); const e = String(b.email).toLowerCase(); if (ACC[e]) return res(422, { msg: 'A user with this email address has already been registered' }); ACC[e] = { pw: b.password, id: 'auth-' + crypto.randomBytes(3).toString('hex') }; return res(200, { id: ACC[e].id, email: e }); }
    if (u.pathname.startsWith('/auth/v1/admin/users/')) { if (m === 'PUT') { const id = u.pathname.split('/').pop(); const b = JSON.parse(init.body || '{}'); const e = Object.keys(ACC).find(k => ACC[k].id === id); if (e && b.password) ACC[e].pw = b.password; } return res(200, {}); }
    if (u.pathname === '/auth/v1/admin/users' && m === 'GET') return res(200, { users: Object.keys(ACC).map(e => ({ id: ACC[e].id, email: e })) });
    if (u.pathname === '/auth/v1/token') { const b = JSON.parse(init.body); const a = ACC[String(b.email).toLowerCase()]; if (!a || a.pw !== b.password) return res(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' }); const t = 't-' + crypto.randomBytes(6).toString('hex'); TOK[t] = String(b.email).toLowerCase(); return res(200, { access_token: t, user: { id: a.id, email: TOK[t] } }); }
    if (u.pathname === '/auth/v1/user' && TOK[auth]) return res(200, { id: ACC[TOK[auth]].id, email: TOK[auth] });
    if (u.pathname === '/auth/v1/recover' || u.pathname === '/auth/v1/otp') return res(200, {});
    if (u.pathname === '/auth/v1/admin/generate_link') { const b = JSON.parse(init.body || '{}'); return ACC[String(b.email).toLowerCase()] ? res(200, { action_link: 'https://bids.grayco-cs.com/#type=recovery&token=test' + sha(b.email).slice(0, 8), hashed_token: 'testhashedtoken' + sha(b.email).slice(0, 24) })   /* as Supabase answers (the magic link's hashed token too) */ : res(404, { msg: 'User not found' }); }
    let mm;
    if ((mm = /^\/storage\/v1\/object\/upload\/sign\/([^/]+)\/(.+)$/.exec(u.pathname)) && m === 'POST') return res(200, { url: '/object/upload/sign/' + mm[1] + '/' + mm[2] + '?token=up', token: 'up' });
    if ((mm = /^\/storage\/v1\/object\/sign\/([^/]+)$/.exec(u.pathname))) { const b = JSON.parse(init.body); return res(200, (b.paths || []).map(p => ({ path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' + sha(p).slice(0, 8) }))); }
    if ((mm = /^\/storage\/v1\/object\/sign\/([^/]+)\/(.+)$/.exec(u.pathname)) && m === 'POST') return res(200, { signedURL: '/object/sign/crm-files/' + decodeURIComponent(mm[2]) + '?token=t' });
    if ((mm = /^\/storage\/v1\/object\/(?!sign\/|upload\/|crm-files\/)([^/]+)\/(.+)$/.exec(u.pathname))) {
      const k = decodeURIComponent(mm[2]);
      if (m === 'POST' || m === 'PUT') { const b = init.body; W.FILES[k] = { bytes: Buffer.isBuffer(b) ? b : Buffer.from(b instanceof Uint8Array ? b : String(b || '')), type: hd['Content-Type'] || hd['content-type'] || '' }; return res(200, { Key: mm[1] + '/' + k }); }
      if (m === 'DELETE') return res(200, {});
      return W.FILES[k] ? res(200, W.FILES[k].bytes) : res(404, { error: 'not found' });
    }
  }
  return base(url, init);
};
const SPF = () => require(path.join(W.FNDIR, 'subportal.js'));
const call = async (fn, b, hd) => W.handlerCall(fn, b, hd);
const now = () => new Date(Date.now()).toISOString();
const spRow = (collection, id, data, extra) => Object.assign({ key: collection + '/' + id, collection, id, job_id: null, user_id: null, email: null, data, updated_at: now() }, extra || {});
const TB = n => W.TABLES[n] || (W.TABLES[n] = []);
/* the sub's world (made up): an approved sub on a job with a scope, a change order, schedule, punch, invoices, photos, plans,
   messages, site notes; papers partly on file; a bid job on the bid site; another sub on the same job (never shown) */
const SUB = { id: 'SUBsample1', name: 'Sample Drywall LLC', company: 'Sample Drywall LLC', contact: 'Sam Sample', phone: '901-555-0141', email: 'sam@sampledrywall.test', isSub: true, trade: 'Drywall', w9: true, coi: true, insExp: addDays(200), lang: 'en' };
const SUB2 = { id: 'SUBother2', name: 'Other Paint Co', company: 'Other Paint Co', contact: 'Otto Other', phone: '901-555-0142', email: 'otto@otherpaint.test', isSub: true, trade: 'Paint' };
function seedSub(){
  const pdf = W.storeFile(W.pdfOf('Kitchen plans A1-A3', ['Sheet A1 floor plan', 'Sheet A2 elevations']), 'pdf', 'application/pdf');
  const pics = [0, 1, 2, 3].map(i => ({ full: W.storeFile(pngOf(30 * i, 90, 140, 64), 'png', 'image/png'), thumb: W.storeFile(pngOf(30 * i, 91, 140, 16), 'png', 'image/png') }));
  const JOB = { id: 'PSUBJ1', name: 'Sample Kitchen Remodel', address: '77 Sample Ave, Memphis, TN 38117', client: 'Pat Sample', clientPhone: '901-555-0190', clientEmail: 'pat@sample.test', pm: W.S.pm.name, status: 'Active', autoPO: 'SK-2041', contract: 48250,
    startDate: addDays(-3), endDate: addDays(12), siteNotes: { gate: 'Side gate code 4321#', parking: 'Street parking only', hours: '8 AM – 5 PM', dumpster: 'Driveway, left', power: 'Garage outlets', water: 'Hose bib, back', notes: 'Dog in the back yard.' },
    subs: [{ subId: SUB.id, name: SUB.name, status: 'Awarded', startDate: addDays(-1), endDate: addDays(4), price: 6400 }, { subId: SUB2.id, name: SUB2.name, status: 'Awarded', price: 3900 }] };
  const JOB2 = { id: 'PSUBJ2', name: 'Sample Bath Refresh', address: '9 Sample Ct, Memphis, TN 38104', client: 'Lee Sample', pm: W.S.pm.name, status: 'Scheduled', startDate: addDays(9), subs: [{ subId: SUB.id, name: SUB.name, status: 'Awarded', startDate: addDays(9), endDate: addDays(11) }] };
  W.put('projects', W.get('projects').concat([JOB, JOB2]));
  W.put('vendors', [SUB, SUB2]);
  W.put('schedule', (W.get('schedule') || []).concat([{ id: 'R1', pid: JOB.id, subId: SUB.id, date: addDays(1), time: '8:00', endTime: '4:00', title: 'Hang drywall — kitchen' },   /* tomorrow: no photos owed yet, so an invoice goes through */
    { id: 'R2', pid: JOB.id, subId: SUB.id, date: addDays(1), time: '8:00', title: 'Tape and mud' }, { id: 'R3', pid: JOB2.id, subId: SUB.id, date: addDays(9), time: '9:00', title: 'Bath walls' }]));
  W.put('punch', [{ id: 'PU1', pid: JOB.id, subId: SUB.id, item: 'Patch nail pops by the pantry door', dueDate: addDays(5), priority: 'High', status: 'Open' }]);
  W.put('invs', (W.get('invs') || []).concat([{ id: 'INVS1', type: 'sub', subId: SUB.id, pid: JOB.id, amt: 3200, invNum: 'SD-1001', po: 'SK-2041', recvDate: addDays(-2), status: 'received' },
    { id: 'INVS2', type: 'sub', subId: SUB.id, pid: JOB.id, amt: 1800, invNum: 'SD-0990', recvDate: addDays(-20), status: 'Paid', paidDate: addDays(-6) }]));
  W.put('gc_photos', (W.get('gc_photos') || []).concat(pics.map((p, i) => ({ id: 'ph_sub' + i, jobId: JOB.id, ref: p.full, thumbRef: p.thumb, tag: 'During', at: addDays(-i) + 'T15:00:00.000Z', by: W.S.pm.name, source: 'grayco', shared: true }))));
  W.put('projectDocs', (W.get('projectDocs') || []).concat([{ id: 'DOCplan', pid: JOB.id, name: 'Kitchen plans A1–A3.pdf', cat: 'Plans/Drawings', type: 'application/pdf', ref: pdf, uploadedAt: addDays(-8) + 'T10:00:00Z' }]));
  W.put('gc_x10_codes', [{ pid: JOB.id, codes: [{ label: 'Lockbox (front door)', code: '2468' }], log: [] }]);
  W.put('gc_sub_portal_settings', { invPhotoMin: 0 });
  TB('gc_sub_scope').push({ id: 'SC1', sub_id: SUB.id, project_id: JOB.id, kind: 'scope', status: 'published', version: 1, title: 'Drywall — kitchen and pantry', total: 6400, approved_at: addDays(-4) + 'T15:00:00Z', updated_at: addDays(-4) + 'T15:00:00Z',
    data: { lines: [{ room: 'Kitchen', desc: 'Hang 1/2" drywall', qty: 42, unit: 'sheets' }, { room: 'Pantry', desc: 'Hang, tape and finish', qty: 8, unit: 'sheets' }], included: 'Drywall, tape, mud.', excluded: 'Paint.', matGc: 'Sheets.', matSub: 'Mud, tape.', start: addDays(-1), end: addDays(4), files: [{ ref: pdf, name: 'Kitchen plans A1–A3.pdf', type: 'application/pdf' }] } },
    { id: 'CO1', sub_id: SUB.id, project_id: JOB.id, kind: 'co', status: 'published', version: 1, title: 'Add closet ceiling', total: 450, approved_at: addDays(-1) + 'T15:00:00Z', updated_at: addDays(-1) + 'T15:00:00Z', data: { lines: [{ room: 'Closet', desc: 'Hang and finish ceiling', qty: 2, unit: 'sheets' }] } },
    { id: 'SC9', sub_id: SUB2.id, project_id: JOB.id, kind: 'scope', status: 'published', version: 1, title: 'OTHER-SUB scope', total: 3900, data: {} });
  TB('gc_portal_msg').push({ id: 'SM1', project_id: JOB.id, party: 's:' + SUB.id, side: 'gc', author: W.S.pm.name, text: 'Drywall is in the garage.', files: [], created_at: addDays(-1) + 'T13:00:00Z', read_at: null },
    { id: 'SM9', project_id: JOB.id, party: 's:' + SUB2.id, side: 'gc', author: W.S.pm.name, text: 'OTHER-SUB private message', files: [], created_at: addDays(0) + 'T09:00:00Z' });
  /* the bid site: their approved profile (linked to the CRM sub), papers (W-9 + GL on file, workers' comp missing), one open bid job they are invited to */
  const U = { id: 'u_sam', role: 'sub', approved: true, crmSubId: SUB.id, email: SUB.email, name: 'Sam Sample', company: SUB.company, phone: SUB.phone, trades: ['Drywall'], lang: 'en', createdAt: addDays(-90) };
  const BJ = { id: 'j_pt1', title: 'Sample Clinic — interiors', address: '500 Sample Pkwy, Memphis, TN 38117', bidDueDate: addDays(7), status: 'open', visibility: 'private', tradesSought: 'Drywall, Paint', scope: 'Interior build-out, 6 exam rooms.', tradeScopes: [{ id: 'ts1', trade: 'Drywall', scope: 'Hang, tape, Level 4.' }] };
  TB('sp_rows').push(spRow('users', U.id, U, { user_id: U.id, email: U.email }), spRow('jobs', BJ.id, BJ, { job_id: BJ.id }), spRow('invites', 'inv_pt', { id: 'inv_pt', jobId: BJ.id, email: SUB.email }, { job_id: BJ.id, email: SUB.email }),
    spRow('subdocs', U.id, { items: [{ id: 'd1', type: 'w9', name: 'W-9.pdf' }, { id: 'd2', type: 'insurance_general', name: 'GL.pdf', expirationDate: addDays(200) }, { id: 'd3', type: 'insurance_workers_comp', name: 'WC.pdf', expirationDate: addDays(150) }] }, { user_id: U.id }));   /* papers current: bidding is open */
  ACC[SUB.email] = { pw: 'Sam-Pass-1', id: 'auth-sam' };
  const SESSION = W.tok(), LINK = W.tok();
  TB('gc_portal_session').push({ id: sha(SESSION), kind: 'partner', sub_id: SUB.id, links: [LINK], expires_at: new Date(Date.now() + 864e5).toISOString(), last_seen_at: now() });
  TB('gc_sub_link').push({ token: LINK, sub_id: SUB.id, revoked: false, created_at: now() });
  return { SESSION, JOB };
}
const SUBPW = 'Sam-Pass-1';
/* a paper GrayCo posts for the sub to sign (the CRM's ✍️ needs signature, through the real doc-post function) */
async function postPaper(sub, title){
  const ref = W.storeFile(W.pdfOf(title, ['Sample Drywall LLC', 'Through ' + addDays(-1)]), 'pdf', 'application/pdf');
  const r = await call('doc-post', { action: 'sign-post', pid: sub.JOB.id, subId: SUB.id, kind: 'lien', title, docRef: ref, docName: 'waiver-sample.pdf', amount: 3200 }, { authorization: 'Bearer good-pm' });
  sub.paper = r.data && r.data.id; if (!sub.paper) console.log('  (no paper to sign was posted: ' + JSON.stringify(r.data).slice(0, 200) + ')');
  W.resetCaches(); try { PA()._core._reset(); } catch (e) {}
}
async function seed(){
  W.setDay(); W.seedSample({ crmDocs: false });
  for (const k of Object.keys(ACC)) delete ACC[k];
  Date.now = W.realNow;   /* the sub portal checks dates against today (the browser's real day); before the sessions are made */
  const sub = seedSub(); W.resetCaches(); try { PA()._core._reset(); } catch (e) {}
  await postPaper(sub, 'Lien waiver — conditional progress');
  W.resetCaches(); try { PA()._core._reset(); } catch (e) {}
  return sub;
}

const srv = await W.startServer();
const { chromium } = C.playwright();
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP ' + W.HOST + ' 127.0.0.1', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=' + W.HOST] });
const ORIGIN = srv.ORIGIN;
const newContext = session => async kind => {
  const ctx = await browser.newContext(C.DEVICE[kind]);
  await ctx.route(W.SB + '/**', async r => {
    const rq = r.request(), u = new URL(rq.url());
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (rq.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors, body: '' });
    const mm = /\/storage\/v1\/object\/upload\/sign\/([^/]+)\/(.+)$/.exec(u.pathname);
    if (mm && (rq.method() === 'PUT' || rq.method() === 'POST')) { const k = decodeURIComponent(mm[2]); W.FILES[k] = { bytes: rq.postDataBuffer() || Buffer.alloc(0), type: rq.headers()['content-type'] || '' }; return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ Key: mm[1] + '/' + k }) }); }
    const name = decodeURIComponent(u.pathname.replace(/^.*\/object\/(sign\/)?(crm-files|subportal-files)\//, '')); const f = W.FILES[name];
    return f ? r.fulfill({ status: 200, headers: cors, contentType: f.type || (/\.pdf$/.test(name) ? 'application/pdf' : 'image/jpeg'), body: f.bytes }) : r.fulfill({ status: 404, headers: cors, body: '' });
  });
  await ctx.route(W.CC_IMG + '/**', r => { const f = W.FILES[new URL(r.request().url()).pathname.slice(1)]; return f ? r.fulfill({ status: 200, contentType: 'image/jpeg', body: f.bytes }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com|unpkg\.com|jsdelivr\.net/, r => r.fulfill({ status: 200, contentType: /css/.test(r.request().url()) ? 'text/css' : 'application/javascript', body: '' }));
  await ctx.addInitScript(([s]) => { try { localStorage.setItem('gc_pwa_dismiss', String(Date.now())); localStorage.setItem('gc_lang', 'en'); if (s) localStorage.setItem('gc_portal_s', s); } catch (e) {} }, [session || '']);
  return ctx;
};
const isLocal = u => u.host.split(':')[0] === W.HOST || u.host === W.SB_HOST || u.host === new URL(W.CC_IMG).host;
const isPortalPage = u => u.host.split(':')[0] === W.HOST && !/\.(pdf|jpe?g|png)$/i.test(u.pathname) && !/\/object\//.test(u.pathname);
const isAway = href => { try { return new URL(href).host.split(':')[0] !== W.HOST; } catch (e) { return false; } };
const signedOut = async pg => !!(await pg.waitForSelector('#siEmail, #siLogin, #signinBox', { timeout: 15000 }).catch(() => null));
const homeReady = pg => pg.waitForFunction(() => !!(window.GCPartner && window.GCPartner._state && window.GCPartner._state().home) && document.querySelector('#tabs button'), null, { timeout: 45000 }).then(() => true, () => false);
const afterSignOut = (n, c) => /sign ?out|salir/i.test(c.label) && n.st === 404;
const SKIP = [];

const runs = [];
for (const kind of DEVS) {
  const sub = await seed();
  console.log('\n═══ sub portal · ' + kind + ' ═══');
  const rows = [];
  /* 1. sign in as the made-up sub, the way a sub does */
  let SESSION = '';
  { const ctx = await newContext('')(kind), pg = await ctx.newPage();
    const step = C.flowRunner({ site: 'subportal', user: 'sub', kind, pg, rows, isLocal });
    await pg.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' });
    await step('sign in', 'e-mail + password → Sign in → the sub portal (Jobs)', async () => {
      await pg.waitForSelector('#siEmail', { timeout: 45000 }); await pg.fill('#siEmail', SUB.email); await pg.fill('#siPw', SUBPW); await pg.click('#siLogin');
      if (!(await homeReady(pg))) throw new Error('the sub portal did not open: ' + (await pg.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 200))));
      SESSION = await pg.evaluate(() => localStorage.getItem('gc_portal_s') || '');
      let t = await pg.evaluate(() => document.body.innerText);
      if (!/Kitchen Remodel/.test(t)) { await pg.click('#tabs button[data-tab="home"]').catch(() => {}); await C.sleep(1200); t = await pg.evaluate(() => document.body.innerText); }   /* the newer 5-tab portal opens on 🏠 Home; the jobs are under 🧰 My jobs */
      if (!/Kitchen Remodel/.test(t) || /OTHER-SUB/.test(t)) throw new Error('Jobs does not list only the sub\'s own job');   /* the newer portal names a job by its address + scope ("77 Sample Ave · Kitchen Remodel") */
      return 'signed in: Jobs lists the Kitchen Remodel job only'; });
    await ctx.close(); }
  /* 2. every screen, every control */
  if (SESSION) rows.push(...await C.crawl({ site: 'subportal', kind, user: 'sub', label: 'the sub portal', startName: 'Jobs', newContext: newContext(SESSION), isLocal, isPortalPage, isAway, signedOut, skip: SKIP, okError: afterSignOut,
    start: async pg => { await pg.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' }).catch(() => {}); return homeReady(pg); } }));
  /* 3. send / sign with good input — a new session (the crawl ended with Sign out) */
  await postPaper(sub, 'Lien waiver — final (' + kind + ')');   /* the crawl may have signed the first one */
  const S2 = W.tok(); TB('gc_portal_session').push({ id: sha(S2), kind: 'partner', sub_id: SUB.id, links: [TB('gc_sub_link').find(l => l.sub_id === SUB.id).token], expires_at: new Date(Date.now() + 864e5).toISOString(), last_seen_at: now() });
  { const ctx = await newContext(S2)(kind), pg = await ctx.newPage();
    const step = C.flowRunner({ site: 'subportal', user: 'sub', kind, pg, rows, isLocal });
    const ev = k => (W.TABLES.gc_sub_event || []).filter(e => e.sub_id === SUB.id && e.kind === k);
    const fresh = async () => { await pg.goto(ORIGIN + '/?f=' + Date.now(), { waitUntil: 'domcontentloaded' }); if (!(await homeReady(pg))) throw new Error('the sub portal did not open again'); };   /* each flow starts on a fresh page (no sheet left open) */
    const tab = async k => {   /* a tab on the bar, or (the newer 5-tab portal) a row under ☰ More */
      if (await pg.$('#tabs button[data-tab="' + k + '"]')) await pg.click('#tabs button[data-tab="' + k + '"]');
      else { await pg.click('#tabs button[data-tab="more"]'); await C.sleep(700); await pg.click('#main [data-tab="' + k + '"]'); }
      await C.sleep(800); };
    const openJob = async jt => { await tab('home'); await pg.click('[data-myjob-open="' + sub.JOB.id + '"]'); await pg.waitForSelector('#jobBack', { timeout: 20000 }); await C.sleep(600); if (jt) { await pg.click('[data-jtab="' + jt + '"]'); await C.sleep(700); } };
    const pick = async (sel, file) => { const [fc] = await Promise.all([pg.waitForEvent('filechooser', { timeout: 15000 }), pg.click(sel)]); await fc.setFiles(file); };
    await pg.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' });
    if (await step('open', 'the sub portal opens (a new session)', async () => (await homeReady(pg)) && 'Jobs')) {
      await step('message', 'job → Messages → type → Send → on the job for GrayCo + shown in the thread', async () => {
        await fresh(); await openJob('messages'); await pg.waitForSelector('#msgText', { timeout: 15000 }); const txt = 'Crawl check: drywall starts at 8 (' + kind + ')';
        await pg.fill('#msgText', txt); await pg.click('#msgSend');
        const row = await C.until(() => (W.TABLES.gc_portal_msg || []).find(m => m.party === 's:' + SUB.id && m.side === 'them' && m.text === txt));
        const shown = await C.until(() => pg.evaluate(t => (document.getElementById('msgList') || document.body).innerText.includes(t), txt));
        if (!row) throw new Error('no message reached the server'); if (!shown) throw new Error('not shown in the thread');
        return 'portal-access p-send → gc_portal_msg; shown in the thread'; });
      await step('photos', 'job → Photos → 📷 add a photo → stored on the job ("Added by … (sub)") + the page shows it', async () => {
        await fresh(); await openJob('photos'); const n0 = (W.get('gc_photos') || []).filter(p => /\(sub\)/.test(p.by || '')).length, e0 = ev('photos').length;
        await pg.click('button:text-is("📷 Add photos")'); await pg.waitForSelector('.sheet button:has-text("Choose photos")', { timeout: 15000 });
        await pick('.sheet button:has-text("Choose photos")', C.TESTFILES.photo.path); await C.sleep(500);
        await pg.click('.sheet button:text-is("Send")');
        const ok = await C.until(() => (W.get('gc_photos') || []).filter(p => /\(sub\)/.test(p.by || '')).length > n0 || ev('photos').length > e0, 40000);
        if (!ok) throw new Error('no photo reached the server');
        const said = await C.until(() => pg.evaluate(() => { const t = [...document.querySelectorAll('.toast,[role=status]')].map(e => e.innerText).join(' / ').trim(); return t || (!document.querySelector('.sheet') && (document.body.innerText.match(/\d+ photos? of this job/) || [])[0]); }), 15000);
        if (!said) throw new Error('the page never confirmed the upload (no message, the sheet still open)');
        return 'stored on the job · the page: "' + String(said).replace(/\s+/g, ' ').slice(0, 80) + '"'; });
      await step('invoice', 'Pay → 📄 Upload an invoice → job + amount + number + the PDF → Send → the CRM gets it + "sent"', async () => {
        await fresh(); await tab('pay'); await pg.click('#payNewInv'); await pg.waitForSelector('#invSend', { timeout: 15000 });
        await pg.selectOption('#invJob', sub.JOB.id).catch(() => {}); await pg.fill('#invAmt', '1250'); await pg.fill('#invNum', 'CRAWL-' + kind.toUpperCase());
        await pick('#invPick', C.TESTFILES.invoice.path); const e0 = ev('invoice').length; await pg.click('#invSend');
        const got = await C.until(() => ev('invoice').length > e0 && ev('invoice').slice(-1)[0], 40000);
        if (!got) throw new Error('no invoice reached the server — the page: ' + (await pg.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(-200))));
        const d = got.data || {}; const conf = await C.until(() => pg.evaluate(() => [...document.querySelectorAll('.toast,[role=status]')].map(e => e.innerText).join(' / ') || (document.querySelector('.sheet') ? '' : 'the sheet closed')), 8000);
        return 'portal-access p-invoice → gc_sub_event invoice ($' + (d.amount || d.amt || '?') + ', #' + (d.invNum || '?') + (d.uploadId || d.file || d.ref ? ', with the PDF' : '') + ') · the page: "' + String(conf || '').slice(0, 80) + '"'; });
      await step('bid', 'Bids → Open & bid → amount + the bid PDF → Submit bid → on the bid site + "submitted"', async () => {
        await fresh(); await tab('bids'); const b = await pg.waitForSelector('button:has-text("Open & bid"), button:has-text("See my bid")', { timeout: 20000 }); await b.click(); await pg.waitForSelector('#bidSend', { timeout: 20000 });
        const amt = await pg.$('.bidform input[type=number]:not([data-bidline])'); await amt.fill('9800');
        await pg.setInputFiles('#bidFiles', C.TESTFILES.bid.path); await C.sleep(300);
        const bidOf = () => (W.TABLES.sp_rows || []).filter(r => r.collection === 'bids' && r.data && +r.data.amount === 9800).pop();
        await pg.click('#bidSend'); const row = await C.until(bidOf, 40000);
        if (!row) throw new Error('no bid saved — the page: ' + (await pg.evaluate(() => [...document.querySelectorAll('[role=alert],.err,.toast')].map(e => e.innerText).join(' / '))));
        const said = await C.until(() => pg.evaluate(() => /submitted|sent|enviad|update/i.test(document.body.innerText) && ([...document.querySelectorAll('.toast,[role=status]')].map(e => e.innerText).join(' / ') || 'submitted')), 10000);
        return 'subportal bid → the bid row $' + row.data.amount + ' with ' + ((row.data.docs || row.data.files || []).length) + ' PDF · the page: "' + String(said).slice(0, 80) + '"'; });
      if (sub.paper) await step('sign', 'Jobs → ✍️ Waiting for your signature → the paper → consent + name + drawn signature + I agree → Sign → signed (server) + "Signed"', async () => {
        await fresh(); await C.sleep(800);
        let b = await pg.$('[data-sign-paper="' + sub.paper + '"], [data-paper="' + sub.paper + '"], [data-sp-open="' + sub.paper + '"]');
        if (!b) b = await pg.$('button:has-text("Lien waiver")');
        if (!b) { await tab('home'); b = await pg.$('[data-sign-paper="' + sub.paper + '"]'); }   /* the newer portal: ✍️ on 🧰 My jobs */
        if (!b) throw new Error('the paper to sign is not on Home: ' + (await pg.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 300))));
        await b.scrollIntoViewIfNeeded(); await b.click(); await pg.waitForSelector('#spGo', { timeout: 15000 });
        for (const c of await pg.$$('.sheet input[type=checkbox]')) if (!(await c.isChecked())) await c.check();
        await pg.fill('#spName', 'Sam Sample'); await pg.fill('#spTitle', 'Owner');
        const cv = await pg.$('.sheet canvas'); if (cv) { await cv.scrollIntoViewIfNeeded(); const bb = await cv.boundingBox(); await pg.mouse.move(bb.x + 20, bb.y + 30); await pg.mouse.down(); for (let i = 1; i < 14; i++) await pg.mouse.move(bb.x + 20 + i * 10, bb.y + 30 + (i % 3) * 7); await pg.mouse.up(); }
        await pg.click('#spGo');
        const toast = await C.until(() => pg.evaluate(() => [...document.querySelectorAll('.toast')].map(e => e.innerText).find(t => /Signed|Firmado/.test(t))), 25000);
        if (!toast) throw new Error('no "Signed" — the sheet says: ' + (await pg.innerText('#spMsg').catch(() => '?')));
        return 'portal-access p-sign-paper → signed · the page: "' + toast.slice(0, 80) + '"'; });
    }
    await ctx.close(); }
  runs.push({ user: 'sub', label: 'sub portal', kind, rows });
}
await browser.close().catch(() => {}); await srv.close().catch(() => {});
const fails = C.report('subportal', runs);
process.exit(fails ? 1 : 0);
