// test_SUBJOB.mjs [build-dir] — patch SUBJOB (owner 12/10: "i added sub here it should put the job in their portal, it made an auto pop
// up email i dont want that, i just want it in their portal"). Offline: the CRM (index.html, harness_N) in Chromium, the REAL
// portal-access.js on an in-memory Supabase, portal.html for the sub's view. Made-up data only; nothing leaves this computer.
//   1. the job's Subs & Vendors form → Add to Project: no window / popup / mailto / navigation / dialog, nothing e-mailed to the sub;
//      the row is tied to the sub (record id; a non-exact name with the sub's e-mail ties by the e-mail); the job is in their portal
//   2. the row says "✓ In their portal" / "Not on the portal yet — 📨 Invite" (the tap opens the 🔗 link sheet — sends nothing)
//   3. the status select: Removed archives the row (the job leaves their portal), In Progress brings it back
//   4. the manual ✉️ is still there (a tap opens Gmail)
// SHOTS=<dir> → subjob_1.png (the job's sub table) and subjob_2.png (the sub's portal), deviceScaleFactor 2.
import path from 'path'; import crypto from 'crypto'; import fs from 'fs';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const SHOTS = process.env.SHOTS || '';
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const HARN = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const HN = await import(pathToFileURL(HARN).href);
const em = (u, d) => u + '@' + d;
const ADMIN = Object.keys(HN.ACCOUNTS).find(e => HN.ACCOUNTS[e].id === 'u-wesley');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 'test-key', PORTAL_BASE_URL: 'https://portal.test' });
delete process.env.PORTAL_MAIL_OFF;
const now = () => new Date().toISOString();
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

const ZA = { id: 'SUBzeta1', name: 'Zeta Drywall LLC', company: 'Zeta Drywall LLC', contact: 'Zoe Zeta', phone: '901-555-0161', email: em('zoe', 'zeta.test'), isSub: true, trade: 'Drywall', w9: true, coi: true };
const ZB = { id: 'SUBzeta2', name: 'Yarrow Paint Co', company: 'Yarrow Paint Co', contact: 'Yan Yarrow', phone: '901-555-0162', email: em('yan', 'yarrow.test'), isSub: true, trade: 'Paint' };
const USERS = [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }];
const JOB = { id: 'PJS1', name: 'Maple Court Remodel', autoPO: 'T701', address: '701 Demo St, Memphis, TN', client: 'Pat Demo', clientPhone: '901-555-0170', clientEmail: em('pat', 'cust.test'), pm: 'Wesley Johnson', status: 'active', contract: 64000, subs: [], startDate: '2026-12-14', createdAt: now(), updatedAt: now() };
const KV = { projects: [JSON.parse(JSON.stringify(JOB))], vendors: [ZA, ZB], users: USERS };
const T = { gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_portal_code: [], gc_sub_device: [], gc_portal: [], gc_portal_lock: [], gc_portal_login: [], sp_rows: [], gc_lead_inbox_kv: [],
  gc_staff: [{ email: ADMIN, role: 'admin', active: true, name: 'Wesley Johnson' }] };
const MAILS = [];
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body), text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0), headers: { get: () => null } });
const dv = v => decodeURIComponent(String(v || ''));
const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host === 'api.resend.com') { MAILS.push(JSON.parse(init.body)); return res(200, { id: 'm1' }); }
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/user') { const a = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, ''); const mm = /^staff:(.+)$/.exec(a); return mm ? res(200, { id: 'u', email: mm[1] }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = typeof x.value === 'string' && /^[\[{]/.test(x.value) ? JSON.parse(x.value) : x.value; }); return res(201, null); }
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? inl(k) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: 'T0' })));
  }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm) {
    const tb = T[tm[1]] || (T[tm[1]] = []);
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => tb.push(Object.assign({ created_at: now() }, r))); return res(201, Array.isArray(b) ? b : [b]); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dv(v.slice(3)));
      else if (v.startsWith('neq.')) rows = rows.filter(r => String(r[k]) !== dv(v.slice(4)));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > dv(v.slice(3)));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return res(204, ''); }
    return res(200, rows);
  }
  if (u.pathname.startsWith('/storage/v1/object/sign/')) return res(200, []);
  return res(404, {});
};
const PA = require(path.join(BUILD, 'netlify/functions/portal-access.js'));
const resetPA = () => { try { PA._core._reset(); } catch (e) {} };
let NET = 0;
const SESS = 'S'.repeat(43), LINK = 'L'.repeat(43);
T.gc_sub_link.push({ token: LINK, sub_id: ZA.id, revoked: false, created_at: now(), sent_at: now(), last_viewed_at: now() });
T.gc_portal_session.push({ id: sha(SESS), kind: 'partner', sub_id: ZA.id, links: [LINK], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false });
async function portal(action, body, sess){
  resetPA();
  const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.test', 'x-portal-session': sess || SESS, 'x-nf-client-connection-ip': '10.7.' + (NET++ % 250) + '.1' }, body: JSON.stringify(Object.assign({ action }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
const homeJobs = async () => { const r = await portal('p-home', {}); return r.st === 200 ? (r.d.jobs || []).map(j => j.id) : r; };

HN.resetCloud();
HN.cset('users', USERS); HN.cset('projects', KV.projects); HN.cset('vendors', [ZA, ZB]); HN.cset('subs', []);
const syncKV = () => { const p = HN.cget('projects'); if (Array.isArray(p)) KV.projects = p; const v = HN.cget('vendors'); if (Array.isArray(v)) KV.vendors = v; };
/* every way a page could open an e-mail by itself: window.open, a mailto: link click, location → mailto:, a new tab */
const WATCH = () => {
  window.__gcOpens = [];
  const o = window.open; window.open = function(u){ try { window.__gcOpens.push('open:' + String(u || '')); } catch (e) {} return null; };
  document.addEventListener('click', function(e){ const a = e.target && e.target.closest && e.target.closest('a[href^="mailto:"]'); if (a) window.__gcOpens.push('mailto-click:' + a.getAttribute('href')); }, true);
};
const A = await HN.computer(ADMIN, { build: BUILD, viewport: { width: 1440, height: 900 }, init: [WATCH] });
A.calls = [];
await A.ctx.route('**/.netlify/functions/portal-access*', async rt => {
  const rq = rt.request(); let b = {}; try { b = JSON.parse(rq.postData() || '{}'); } catch (e) {} A.calls.push(b.action + (b.op ? ':' + b.op : ''));
  syncKV(); resetPA();
  const hd = Object.assign({ origin: 'https://crm.grayco-cs.com' }, /^s-/.test(b.action) ? { authorization: 'Bearer staff:' + ADMIN } : {}, rq.headers()['x-portal-session'] ? { 'x-portal-session': rq.headers()['x-portal-session'] } : {});
  const resp = await PA.handler({ httpMethod: 'POST', headers: hd, body: rq.postData() || '{}' });
  return rt.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
});
ok('0 signed in', await HN.signIn(A, ADMIN, 25000));
await sleep(4000);
const P = A.page();
const pages = []; A.ctx.on('page', p => pages.push(p.url()));
await A.ev(pid => { window._setView('projects'); window._navToJob(pid); }, JOB.id);
await HN.waitFor(A, () => { const h = document.querySelector('main h1'); return h && h.textContent.trim() === 'Maple Court Remodel'; }, null, 15000);
await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^Subs\/Vendors/.test(x.textContent.trim())); if (b) b.click(); });
await HN.waitFor(A, () => [...document.querySelectorAll('button')].some(x => x.offsetParent && x.textContent.trim() === '+ Add Sub / Vendor'), null, 8000);
const navs = []; P.on('framenavigated', f => { if (f === P.mainFrame()) navs.push(f.url()); });
const href0 = await A.ev(() => location.href);
const formStatus = v => A.ev(v => { const n = document.querySelector('input[list="proj_sub_list"]'); let box = n; for (let i = 0; i < 8 && box && !box.querySelector('select option[value="Awarded"], select'); i++) box = box.parentElement; const sel = [...box.querySelectorAll('select')].find(s => [...s.options].some(o => o.value === 'In Progress')); if (!sel) return false; const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(sel, v); sel.dispatchEvent(new Event('change', { bubbles: true })); return sel.value; }, v);
const addSub = async (name, email, st) => {
  await A.ev(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '+ Add Sub / Vendor').click());
  await HN.waitFor(A, () => !!document.querySelector('input[list="proj_sub_list"]'), null, 5000);
  await P.fill('input[type="email"]', '');
  await P.fill('input[list="proj_sub_list"]', name);
  if (email !== null) await P.fill('input[type="email"]', email);
  const sv = await formStatus(st);
  await A.ev(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Add to Project').click());
  return sv;
};

/* 1. add Zeta (exact name → their record), status In Progress */
const sv1 = await addSub(ZA.name, null, 'In Progress');
const rowA = await HN.waitFor(A, pid => { const p = window._crm.projects.find(x => x.id === pid); return p && (p.subs || []).find(r => r.name === 'Zeta Drywall LLC'); }, JOB.id, 10000);
await sleep(2500);   /* the old auto e-mail fired 800 ms after the add */
const opens1 = await A.ev(() => window.__gcOpens.slice());
ok('1 the form\'s status was In Progress', sv1 === 'In Progress', sv1);
ok('1 Add to Project: the row is on the job, tied to the sub\'s record (subId), In Progress', !!rowA && rowA.subId === ZA.id && rowA.status === 'In Progress', rowA);
ok('1 no window / popup opened (no Gmail compose), no mailto, no new tab', opens1.length === 0 && pages.length === 0, { opens1, pages });
ok('1 no navigation (the page stayed put)', navs.length === 0 && (await A.ev(() => location.href)) === href0, { navs });
ok('1 no blocking dialog', A.dialogs.length === 0, A.dialogs);
ok('1 nothing was e-mailed to the sub (no "added" notice, no link sent)', MAILS.length === 0 && !A.calls.some(c => /^s-job-added|^s-link-send/.test(c)), { mails: MAILS.length, calls: A.calls });
for (let i = 0; i < 40; i++) { const p = (HN.cget('projects') || []).find(x => x.id === JOB.id); if (p && (p.subs || []).some(r => r.subId === ZA.id)) break; await sleep(250); }
syncKV();
let jl = await homeJobs();
ok('1 the job is in Zeta\'s portal', Array.isArray(jl) && jl.includes(JOB.id), jl);
/* 2. the row's note */
const noteA = await HN.waitFor(A, () => { const el = document.querySelector('[data-gcsjb-sub="SUBzeta1"]'); return el && el.textContent ? el.textContent : null; }, null, 8000);
ok('2 Zeta (has a portal login): "✓ In their portal"', noteA === '✓ In their portal', noteA);

/* 1b. a name that is not exact, typed with Yarrow's e-mail → tied by the e-mail */
await addSub('Yarrow Painting (new crew)', ZB.email, 'Awarded');
const rowB = await HN.waitFor(A, pid => { const p = window._crm.projects.find(x => x.id === pid); return p && (p.subs || []).find(r => r.name === 'Yarrow Painting (new crew)'); }, JOB.id, 10000);
await sleep(1500);
ok('1 a non-exact name with the sub\'s e-mail is tied by the e-mail (subId)', !!rowB && rowB.subId === ZB.id, rowB);
const noteB = await HN.waitFor(A, () => { const el = document.querySelector('[data-gcsjb-sub="SUBzeta2"]'); return el && el.textContent ? el.textContent : null; }, null, 8000);
ok('2 Yarrow (no portal login): "Not on the portal yet — 📨 Invite"', noteB === 'Not on the portal yet — 📨 Invite', noteB);
ok('1 still no window / mailto / navigation / e-mail after the second add', (await A.ev(() => window.__gcOpens.length)) === 0 && pages.length === 0 && navs.length === 0 && MAILS.length === 0);
const calls0 = A.calls.length;
await A.ev(() => document.querySelector('[data-gcsjb="invite"][data-sub="SUBzeta2"]').click());
const sheet = await HN.waitFor(A, () => { const s = document.getElementById('gcsub-link'); return s ? s.innerText : null; }, null, 6000);
ok('2 📨 Invite opens the 🔗 portal link sheet (the person picks how to send)', !!sheet && /Portal link/.test(sheet), sheet);
ok('2 …and sends nothing by itself', MAILS.length === 0 && !A.calls.slice(calls0).some(c => /s-link-send|s-job-added|:create/.test(c)), A.calls.slice(calls0));
await A.ev(() => { const s = document.getElementById('gcsub-link'); if (s) s.remove(); });

/* 3. status → Removed archives; → In Progress brings it back */
const rowSel = name => A.ev(name => { const tr = [...document.querySelectorAll('tr')].find(x => x.offsetParent && x.querySelector('td b') && x.querySelector('td b').textContent.indexOf(name) === 0); return tr ? !!tr.querySelector('select') : false; }, name);
const setRowStatus = (name, v) => A.ev(([name, v]) => { const tr = [...document.querySelectorAll('tr')].find(x => x.offsetParent && x.querySelector('td b') && x.querySelector('td b').textContent.indexOf(name) === 0); const sel = tr.querySelector('select'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(sel, v); sel.dispatchEvent(new Event('change', { bubbles: true })); return sel.value; }, [name, v]);
const hasSel = await rowSel(ZA.name);
ok('3 the row has its status select', hasSel, await A.ev(() => ({ rows: [...document.querySelectorAll('tr')].filter(x => x.offsetParent).map(x => x.innerText.slice(0, 80)), h1: (document.querySelector('main h1') || {}).textContent })));
await setRowStatus(ZA.name, 'Removed');
const rmA = await HN.waitFor(A, pid => { const r = window._crm.projects.find(x => x.id === pid).subs.find(r => r.subId === 'SUBzeta1'); return r && r.status === 'Removed' && r.removedAt ? r : null; }, JOB.id, 8000);
ok('3 status Removed archives the row (removedAt / removedBy / prevStatus; the row is kept)', !!rmA && rmA.prevStatus === 'In Progress' && !!rmA.removedBy, rmA);
for (let i = 0; i < 40; i++) { const p = (HN.cget('projects') || []).find(x => x.id === JOB.id); if (p && p.subs.some(r => r.subId === ZA.id && r.removedAt)) break; await sleep(250); }
syncKV(); jl = await homeJobs();
ok('3 …and the job left Zeta\'s portal', Array.isArray(jl) && !jl.includes(JOB.id), jl);
await setRowStatus(ZA.name, 'In Progress');
const bk = await HN.waitFor(A, pid => { const r = window._crm.projects.find(x => x.id === pid).subs.find(r => r.subId === 'SUBzeta1'); return r && r.status === 'In Progress' && !r.removedAt ? r : null; }, JOB.id, 8000);
ok('3 status In Progress again brings the same row back (removedLog kept)', !!bk && bk.id === rowA.id && Array.isArray(bk.removedLog) && bk.removedLog.length === 1, bk);
for (let i = 0; i < 40; i++) { const p = (HN.cget('projects') || []).find(x => x.id === JOB.id); if (p && p.subs.some(r => r.subId === ZA.id && !r.removedAt)) break; await sleep(250); }
syncKV(); jl = await homeJobs();
ok('3 …and the job is back in Zeta\'s portal', Array.isArray(jl) && jl.includes(JOB.id), jl);
ok('3 the job has two rows (never a duplicate)', (await A.ev(pid => window._crm.projects.find(x => x.id === pid).subs.length, JOB.id)) === 2);

/* 4. the manual ✉️ */
const env = await A.ev(() => { const tr = [...document.querySelectorAll('tr')].find(x => x.offsetParent && x.querySelector('td b') && x.querySelector('td b').textContent.indexOf('Zeta Drywall LLC') === 0); const b = tr && [...tr.querySelectorAll('button')].find(b => b.textContent === '✉️' && /only when you tap/.test(b.title)); return b ? b.title : null; });
ok('4 the row keeps a manual ✉️ (e-mail only when tapped)', !!env && /only when you tap/.test(env), env);
await A.ev(() => { const tr = [...document.querySelectorAll('tr')].find(x => x.offsetParent && x.querySelector('td b') && x.querySelector('td b').textContent.indexOf('Zeta Drywall LLC') === 0); [...tr.querySelectorAll('button')].find(b => b.textContent === '✉️' && /only when you tap/.test(b.title)).click(); });
const tapOpen = await HN.waitFor(A, () => window.__gcOpens.length ? window.__gcOpens.slice() : null, null, 3000);
ok('4 tapping ✉️ opens the Gmail compose (the person\'s choice)', !!tapOpen && tapOpen.length === 1 && /mail\.google\.com/.test(tapOpen[0]), tapOpen);
ok('5 no page errors in the CRM', A.errs.length === 0, A.errs.slice(0, 5));
ok('5 no blocking dialogs', A.dialogs.length === 0, A.dialogs);

if (SHOTS) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const cdp = await A.ctx.newCDPSession(P);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await A.ev(() => { const t = [...document.querySelectorAll('b')].find(b => b.offsetParent && b.textContent === 'Subs & Vendors on This Job'); if (t) t.scrollIntoView({ block: 'start' }); window.scrollBy(0, -60); });
  await sleep(600);
  await P.screenshot({ path: path.join(SHOTS, 'subjob_1.png') });
  const Pp = await A.ctx.newPage();
  await Pp.addInitScript(t => { try { localStorage.setItem('gc_portal_s', t); } catch (e) {} }, SESS);
  const c2 = await A.ctx.newCDPSession(Pp);
  await c2.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 2, mobile: true });
  await Pp.goto('http://app.local/portal.html', { waitUntil: 'domcontentloaded' });
  const seen = await HN.waitFor({ ev: (f, a) => Pp.evaluate(f, a) }, () => { const m = document.getElementById('main') || document.body; return /Maple Court Remodel/.test(m.innerText) ? true : null; }, null, 20000);
  ok('6 portal.html (Zeta signed in) shows Maple Court Remodel', !!seen);
  await sleep(800);
  await Pp.screenshot({ path: path.join(SHOTS, 'subjob_2.png') });
  await Pp.close();
}
await A.close();
const n = R.filter(Boolean).length;
console.log('\nSUBJOB ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
