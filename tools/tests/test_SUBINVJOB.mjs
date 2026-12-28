// test_SUBINVJOB.mjs [build-dir] [shot-dir] — patch SUBINVJOB (owner 12/15: "Make sure subs can upload an invoice directly without being in the
// project when I get it in my approvals and invoices and say approve it puts them on the job in the portal. That's when I forget to add them on
// the job"). Exactly that: a sub who is NOT on a job sends an invoice for it from the portal (phone); the CRM files it; ✅ Approvals asks to pick
// the job (no guessing) and says approving adds them; approve → the sub is on the job → the job shows in THEIR portal.
// Offline: the REAL portal-access.js on an in-memory Supabase; portal.html + portal-app.js in Chromium; the CRM = index.html's own scripts
// (patch SUB filing, the Sub Payment Chain, SUBJOBS, the job matcher + ✅ Approvals re-check, SUBINVJOB) with small list stubs. Made-up data only.
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const waitFor = async (f, ms = 15000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await f(); if (v) return v; await sleep(200); } return v; };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', PORTAL_MAIL_OFF: '1' });
delete process.env.RESEND_API_KEY; delete process.env.VAPID_PUBLIC_KEY;
const now = () => new Date().toISOString();
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: false }).catch(() => {}); };
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const PWDIR = process.env.PLAYWRIGHT_DIR || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/node_modules/playwright';

/* ═════ the made-up CRM ═════ */
const SUB = { id: 'SUBzedd1', name: 'Zedd Drywall LLC', company: 'Zedd Drywall LLC', contact: 'Zed Zedd', phone: '901-555-0141', email: 'zed@zedddrywall.test', address: '77 Demo Pkwy, Memphis, TN 38118', isSub: true, trade: 'Drywall', lang: 'en' };
const SUB2 = { id: 'SUBdemo2', name: 'Demo Paint Co', company: 'Demo Paint Co', contact: 'Dee Demo', phone: '901-555-0142', email: 'dee@demopaint.test', isSub: true, trade: 'Paint' };
const USERS = [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u3', name: 'Sam Biffle', email: 'sbiffle@grayco-cs.com', role: 'Project Manager', active: true }];
const JOB = { id: 'PZEDD1', name: 'Zedd Kitchen Remodel', address: '123 Demo St, Memphis, TN 38117', client: 'Pat Demo', pm: 'Sam Biffle', status: 'active', autoPO: 'T501', contract: 48250,
  subs: [{ id: 'r1', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Awarded' }, { id: 'r2', subId: SUB2.id, name: SUB2.name, trade: 'Paint', status: 'Awarded' }], createdAt: now(), updatedAt: now() };
const JOBM = { id: 'PZEDDM', name: 'Zedd Water Loss', address: '9 Demo Ave, Memphis, TN 38104', client: 'Lee Demo', pm: 'Sam Biffle', status: 'active', autoPO: 'T502', companyId: 'mitigation', companyIdBy: 'test',
  subs: [{ id: 'r3', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Awarded' }], createdAt: now(), updatedAt: now() };
const JOB3 = { id: 'PDEMO3', name: 'Demo Bath', address: '5 Elsewhere Rd', client: 'Dot Demo', pm: 'Sam Biffle', status: 'active', autoPO: 'T503', subs: [{ id: 'r4', subId: SUB2.id, name: SUB2.name, status: 'Awarded' }], createdAt: now(), updatedAt: now() };

let KV, KVAT, T; const STORE = new Map();
function freshDb(){
  KV = { projects: [JOB, JOBM, JOB3], vendors: [SUB, SUB2], users: USERS, schedule: [], gc_sub_portal_settings: { invPhotoMin: 0 } }; KVAT = {};
  T = { gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_portal_code: [], gc_sub_device: [], gc_portal: [], gc_portal_lock: [], gc_portal_login: [], sp_rows: [], gc_lead_inbox_kv: [],
    gc_staff: [{ email: 'wjohnson@grayco-cs.com', role: 'admin', active: true, name: 'Wesley Johnson' }] };
}
freshDb();
const res = (status, body, raw) => ({ ok: status >= 200 && status < 300, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body), text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => raw || new ArrayBuffer(0) });
const dv = v => decodeURIComponent(String(v || ''));
const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/user') { const a = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, ''); const mm = /^staff:(.+)$/.exec(a); return mm ? res(200, { id: 'u', email: mm[1] }) : res(401, {}); }
  if (u.pathname.startsWith('/storage/v1/object/sign/crm-files')) { const b = JSON.parse(init.body || '{}'); return res(200, (b.paths || []).map(p => ({ path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' }))); }
  const sm = /^\/storage\/v1\/object\/crm-files\/(.+)$/.exec(u.pathname);
  if (sm && m === 'POST') { const b = Buffer.from(init.body); if (STORE.has(sm[1])) return res(409, 'Duplicate'); STORE.set(sm[1], b); return res(200, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = x.value; KVAT[x.key] = x.updated_at || now(); }); return res(201, null); }
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? inl(k) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: KVAT[x] || 'T0' })));
  }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm) {
    const tb = T[tm[1]] || (T[tm[1]] = []);
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => { const i = r.key ? tb.findIndex(x => x.key === r.key) : -1; if (i >= 0) tb[i] = Object.assign({}, tb[i], r); else tb.push(Object.assign({ created_at: now() }, r)); }); return res(201, []); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dv(v.slice(3)));
      else if (v.startsWith('neq.')) rows = rows.filter(r => String(r[k]) !== dv(v.slice(4)));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > dv(v.slice(3)));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    if (/created_at\.desc/.test(q.get('order') || '')) rows = rows.slice().reverse();
    if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return res(204, ''); }
    return res(200, rows);
  }
  return res(404, {});
};
const PA = require(path.join(BUILD, 'netlify/functions/portal-access.js'));
const resetPA = () => { try { PA._core._reset(); } catch (e) {} };
let NET = 0;
const SESS = 'S'.repeat(43), SESS2 = 'Q'.repeat(43), LINK = 'L'.repeat(43), LINK2 = 'K'.repeat(43);
T.gc_sub_link.push({ token: LINK, sub_id: SUB.id, revoked: false, created_at: now() }, { token: LINK2, sub_id: SUB2.id, revoked: false, created_at: now() });
T.gc_portal_session.push({ id: sha(SESS), kind: 'partner', sub_id: SUB.id, links: [LINK], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false },
  { id: sha(SESS2), kind: 'partner', sub_id: SUB2.id, links: [LINK2], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false });
async function sub(action, body, sess, ip){
  const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.grayco-cs.com', 'x-portal-session': sess || SESS, 'x-nf-client-connection-ip': ip || ('10.4.' + (NET++ % 250) + '.1') }, body: JSON.stringify(Object.assign({ action }, body || {})) });
  return { st: r.statusCode, d: JSON.parse(r.body) };
}
const invEvents = () => T.gc_sub_event.filter(e => e.kind === 'invoice');
const homeJobs = async sess => { resetPA(); const r = await sub('p-home', {}, sess); return r.st === 200 ? (r.d.jobs || []).map(j => j.id) : r; };
/* a real 1×1 PNG (the invoice photo) */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/* ─── A. the server: Demo Paint is on Demo Bath only, and sends an invoice for the Zedd Kitchen job ─── */
{
  KV.projects = [JOB, JOBM, JOB3].map(p => p.id === JOB.id ? Object.assign({}, p, { subs: p.subs.filter(r => r.subId !== SUB2.id) }) : p);   /* the office forgot to put them on the kitchen job */
  const before = await homeJobs(SESS2);
  ok('A0 Demo Paint\'s portal lists only Demo Bath (the office forgot to put them on the Zedd Kitchen job)', Array.isArray(before) && before.join() === JOB3.id, before);
  resetPA();
  let r = await sub('p-invoice', { projectId: JOB.id, amount: 100 }, SESS2);
  ok('A1 the old way still refuses a job that is not theirs ("That job is not one of yours.")', r.st >= 400 && /not one of yours/i.test(r.d.error || ''), r);
  r = await sub('p-invoice', { otherJob: true, jobAddr: '12', amount: 100 }, SESS2);
  ok('A2 "a job I\'m not listed on" without a real street address → "Type the job’s street address."', r.st === 400 && /street address/.test(r.d.error), r);
  r = await sub('p-invoice', { otherJob: true, jobAddr: '123 Demo St, Memphis', amount: 0 }, SESS2);
  ok('A3 no amount → refused', r.st === 400 && /amount/i.test(r.d.error), r);
  r = await sub('p-invoice', { otherJob: true, jobAddr: '123 Demo St, Memphis', amount: 100 }, SESS2);
  ok('A4 no file → "Attach your invoice"', r.st === 400 && /Attach your invoice/.test(r.d.error), r);
  ok('A5 nothing was stored by the refused tries', invEvents().length === 0, invEvents().length);
}

/* ─── B. the sub portal (phone): Pay → 📄 Upload → "➕ A job I'm not listed on" ─── */
const { chromium } = require(PWDIR);
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = [];
{
  const ctx = await browser.newContext({ serviceWorkers: 'block', bypassCSP: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route('**/*', async r => {
    const rq = r.request(), u = new URL(rq.url());
    if (u.host !== 'portal.test') return r.abort('blockedbyclient');
    const fm = /^\/\.netlify\/functions\/([a-z-]+)$/.exec(u.pathname);
    if (fm) {
      if (fm[1] !== 'portal-access') return r.fulfill({ status: 404, contentType: 'application/json', body: '{"ok":false}' });
      resetPA();
      const resp = await PA.handler({ httpMethod: rq.method(), headers: Object.assign({ origin: 'https://portal.test', 'x-nf-client-connection-ip': '10.5.' + (NET++ % 250) + '.1' }, rq.headers()), body: rq.postData() || '' });
      return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
    }
    if (u.pathname === '/' || u.pathname === '/portal.html') return r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(path.join(BUILD, 'portal.html'), 'utf8') });
    const f = path.join(BUILD, decodeURIComponent(u.pathname));
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f });
    return r.fulfill({ status: 404, body: '' });
  });
  const P = await ctx.newPage(); P.on('pageerror', e => errs.push('portal: ' + String(e.message).slice(0, 200)));
  await P.goto('https://portal.test/');
  await P.evaluate(([s]) => { localStorage.setItem('gc_portal_s', s); localStorage.setItem('gc_lang', 'en'); }, [SESS2]);
  await P.reload();
  await waitFor(() => P.evaluate(() => !!document.querySelector('#tabs [data-tab="more"]')), 30000);   /* today's tabs: 💵 pay is under ☰ More */
  await P.click('#tabs [data-tab="more"]'); await P.waitForSelector('#moreList [data-tab="pay"]', { timeout: 15000 });
  await P.evaluate(() => document.querySelector('#moreList [data-tab="pay"]').click());
  await waitFor(() => P.evaluate(() => !!document.getElementById('payNewInv')), 10000);
  await P.evaluate(() => document.getElementById('payNewInv').click());
  await waitFor(() => P.evaluate(() => !!document.getElementById('invJob')), 8000);
  const opts = await P.evaluate(() => [...document.getElementById('invJob').options].map(o => [o.value, o.textContent]));
  ok('B1 the job list has their job plus "➕ A job I’m not listed on" — and NOT GrayCo\'s other jobs', opts.length === 2 && opts[0][0] === JOB3.id && opts[1][0] === '__other' && /not listed on/.test(opts[1][1]) && !opts.some(o => o[0] === JOB.id), opts);
  await P.selectOption('#invJob', '__other');
  const box = await P.evaluate(() => ({ shown: getComputedStyle(document.getElementById('invOtherBox')).display !== 'none', how: document.getElementById('invOtherBox').innerText, po: !document.getElementById('invPo').readOnly }));
  ok('B2 picking it shows the street address + job/customer name, how it works ("GrayCo matches it to the job and adds you to it"), and PO can be typed', box.shown && /adds you to it/.test(box.how) && box.po, box);
  await P.fill('#invAmt', '875.50'); await P.fill('#invNum', 'DP-77');
  const [fc] = await Promise.all([P.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null), P.click('#invPick')]);
  if (fc) await fc.setFiles({ name: 'invoice.png', mimeType: 'image/png', buffer: PNG });
  await P.click('#invSend'); await sleep(500);
  const t1 = await P.evaluate(() => [...document.querySelectorAll('.toast,[class*=toast]')].map(x => x.textContent).join(' | '));
  ok('B3 Send with no address → "Type the job’s street address." and nothing sent', /street address/.test(t1) && invEvents().length === 0, t1);
  await shot(P, 'subinvjob_b3_form');
  await P.fill('#invOtherAddr', '123 Demo St, Memphis'); await P.fill('#invOtherName', 'Pat Demo kitchen'); await P.fill('#invPo', 'T501');
  await shot(P, 'subinvjob_b4_filled');
  await P.click('#invSend');
  const sent = await waitFor(() => invEvents()[0] || null, 10000);
  const t2 = await P.evaluate(() => [...document.querySelectorAll('.toast,[class*=toast]')].map(x => x.textContent).join(' | '));
  const d = (sent && sent.data) || {};
  ok('B4 sent: one invoice event, no job on it, the address + name + PO typed, the photo attached, marked notOnJob — the toast says GrayCo will add them',
    !!sent && sent.project_id == null && sent.sub_id === SUB2.id && d.notOnJob === true && d.jobAddr === '123 Demo St, Memphis' && d.jobName === 'Pat Demo kitchen' && d.po === 'T501' && d.amount === 875.5 && d.invNum === 'DP-77' && (d.files || []).length === 1 && /add you to it/.test(t2), { sent, t2, fc: !!fc });
  await shot(P, 'subinvjob_b4_sent');
  await ctx.close();
}

/* ─── C. the CRM: filed, ✅ Approvals asks for the job, approve puts them on it ─── */
{
  const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  const block = (re) => { const i = html.search(re); if (i < 0) return ''; const st = html.lastIndexOf('<script', i), en = html.indexOf('</script>', i); return html.slice(html.indexOf('>', st) + 1, en); };
  const S_SUB = block(/GrayCo — THE PORTALS, CRM SIDE/), S_PAY = block(/GrayCo Sub Payment Chain: PM approves/), S_SJ = block(/W\._gcSubJobs = \{ MARK: MARK/),
    S_JMA = (() => { const i = html.indexOf('<script id="gc-patch-jobmatch">'); return i < 0 ? '' : html.slice(html.indexOf('>', i) + 1, html.indexOf('</script>', i)); })(), S_JMU = block(/__GC_PATCH_JOBMATCH__ — the ✅ Approvals re-check/), S_SIJ = block(/patch SUBINVJOB \(owner 2026-12-15/);
  ok('C0 index.html has the scripts (SUB filing, Sub Payment Chain, SUBJOBS, job matcher, Approvals re-check, SUBINVJOB)', [S_SUB, S_PAY, S_SJ, S_JMA, S_JMU, S_SIJ].every(x => x.length > 1000) && /patch SUBINVJOB/.test(S_SUB), [S_SUB, S_PAY, S_SJ, S_JMA, S_JMU, S_SIJ].map(x => x.length));
  const C = await browser.newContext({ viewport: { width: 1366, height: 860 }, serviceWorkers: 'block' });
  const cerrs = [];
  await C.route('**/*', async r => {
    const rq = r.request(), u = new URL(rq.url());
    if (u.pathname === '/.netlify/functions/portal-access') { resetPA(); const resp = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer staff:wjohnson@grayco-cs.com' }, body: rq.postData() || '{}' }); return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body }); }
    if (u.host === 'crm.test') return r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"></head><body><main></main></body></html>' });
    return r.fulfill({ status: 404, body: '' });
  });
  const P = await C.newPage(); P.on('pageerror', e => cerrs.push(String(e.message).slice(0, 200)));
  await P.goto('https://crm.test/');
  await P.evaluate(([projects, vendors, users]) => {
    const real = Date.now; let skew = 0; Date.now = () => real() + skew; window.__skew = v => { skew = v; };
    const IDB = {}; window.idbGet = async k => IDB[k]; window.idbSet = async (k, v) => { IDB[k] = v; };
    window._crm = { projects: projects, vendors: vendors, subs: [], users: users, invoices: [], projectDocs: [], punch: [], expenses: [] };
    window._setInvoices = fn => { window._crm.invoices = fn(window._crm.invoices); };
    window._setProjectDocs = fn => { window._crm.projectDocs = fn(window._crm.projectDocs); };
    window._setProjects = fn => { window._crm.projects = fn(window._crm.projects); };
    window._setExpenses = fn => { window._crm.expenses = fn(window._crm.expenses); };
    window._supaUpsertNow = () => Promise.resolve(true);
    window.__toasts = []; window.showToast = m => window.__toasts.push(String(m));
    localStorage.setItem('grayco_user', 'wjohnson@grayco-cs.com');
    window._gcMeNow = { name: 'Wesley Johnson', role: 'Admin' };
  }, [KV.projects, KV.vendors, USERS]);
  for (const src of [S_SUB, S_PAY, S_SJ, S_JMA, S_JMU, S_SIJ]) { try { await P.addScriptTag({ content: src }); } catch (e) { cerrs.push('load: ' + String(e.message).slice(0, 160)); } }
  await P.evaluate(() => window.__skew(60000));
  await P.evaluate(() => window._gcSubHub.sync());
  const iv = await waitFor(() => P.evaluate(() => (window._crm.invoices || [])[0] || null), 15000) || {};
  ok('C1 filed in Sub Invoices: type sub, received, Demo Paint, NO job yet, the typed address, "📍 Job the sub typed: 123 Demo St … not on a job in the portal yet", the photo',
    iv.type === 'sub' && iv.status === 'received' && iv.subId === SUB2.id && iv.pid === '' && iv.notOnJob === true && iv.address === '123 Demo St, Memphis' && /^📍 Job the sub typed: 123 Demo St, Memphis \(Pat Demo kitchen\) — not on a job in the portal yet/.test(iv.desc) && iv.amt === 875.5 && iv.files.length === 1, iv);
  await P.evaluate(() => window._gcQueueSubApprovals());
  const qa = await P.evaluate(id => JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').find(a => a.invId === id) || null, iv.id) || {};
  ok('C2 it is in the approval queue (no job → waits for the office to match it: needs_office_match)', /pending|needs_office_match/.test(qa.status || ''), qa);
  if (!iv.id) throw new Error('not filed: ' + JSON.stringify(cerrs));
  const st = await P.evaluate(id => { const v = window._gcJobMatchUI.state(id); return { block: window._gcJobMatchUI.block(id), state: v && v.state, cands: v && v.cands.map(c => c.pid), card: window._gcJobMatchUI.card(window.JSON.parse(localStorage.getItem('gc_sub_approvals')).find(a => a.invId === id)).body.replace(/<[^>]+>/g, ' ') }; }, iv.id);
  const note = await P.evaluate(id => window._gcSubInvJob.note(id), iv.id);
  ok('C3 ✅ Approvals: "❓ Needs a job" — Approve waits (no guessing); the kitchen job is offered from the address/PO; the card says approving adds them', st.block === true && st.state === 'none' && /Needs a job|Pick the job/.test(st.card) && /123 Demo St/.test(st.card) && /pick the job; approving adds them to it in the portal/.test(note), { st, note });
  if (SHOTS) { await P.evaluate(([b, n]) => { document.body.innerHTML = '<div style="background:#1c1917;color:#e7e5e4;font:14px system-ui;padding:16px;max-width:560px"><div style="font-weight:800;margin-bottom:6px">🔧 Sub invoice — Demo Paint Co · $875.50</div><div style="color:#fbbf24;font-size:12px;margin-bottom:8px">' + n + '</div>' + b + '</div>'; }, [await P.evaluate(id => window._gcJobMatchUI.card(JSON.parse(localStorage.getItem('gc_sub_approvals')).find(a => a.invId === id)).body, iv.id), note]); await P.screenshot({ path: path.join(SHOTS, 'subinvjob_c3_approvals.png') }); }
  await P.evaluate(id => window._gcPmDecideSub(id, true, ''), iv.id); await sleep(600);
  const early = await P.evaluate(() => (window._crm.projects.find(p => p.id === 'PZEDD1').subs || []).filter(r => r.subId === 'SUBdemo2').length);
  const q1 = await P.evaluate(id => (JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').find(a => a.invId === id) || {}).status, iv.id);
  ok('C4 Approve before the job is picked: blocked, nobody added to any job', early === 0 && !/approved/.test(q1 || ''), { early, q1 });
  await P.evaluate(([id, pid]) => window._gcJobMatchUI.pick(id, pid), [iv.id, JOB.id]);
  const note2 = await P.evaluate(id => window._gcSubInvJob.note(id), iv.id);
  ok('C5 the job picked → the card says "Demo Paint Co is not on this job yet — approving adds them to it in the portal"; Approve is open', /Demo Paint Co is not on this job yet — approving adds them to it in the portal/.test(note2) && !(await P.evaluate(id => window._gcJobMatchUI.block(id), iv.id)), note2);
  await P.evaluate(id => window._gcPmDecideSub(id, true, ''), iv.id);
  const row = await waitFor(() => P.evaluate(() => (window._crm.projects.find(p => p.id === 'PZEDD1').subs || []).find(r => r.subId === 'SUBdemo2') || null), 8000);
  const q2 = await P.evaluate(id => (JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]').find(a => a.invId === id) || {}).status, iv.id);
  const toasts = await P.evaluate(() => window.__toasts.join(' | '));
  ok('C6 ✅ Approve → approved AND Demo Paint is on the Zedd Kitchen job (Awarded, Paint, added via the invoice approval) — "now on the job in the portal"', !!row && row.status === 'Awarded' && row.trade === 'Paint' && /invoice approval/.test(row.addedVia) && /approved/.test(q2 || '') && /now on the job in the portal/.test(toasts), { row, q2, toasts });
  /* the cloud copy of the jobs → the sub's portal */
  KV.projects = await P.evaluate(() => window._crm.projects);
  const after = await homeJobs(SESS2);
  ok('C7 Demo Paint\'s portal now lists the Zedd Kitchen job (and still Demo Bath)', Array.isArray(after) && after.includes(JOB.id) && after.includes(JOB3.id), after);
  const n2 = await P.evaluate(id => window._gcSubInvJob.note(id), iv.id);
  await P.evaluate(id => window._gcPmDecideSub(id, true, ''), iv.id); await sleep(400);
  const rows = await P.evaluate(() => (window._crm.projects.find(p => p.id === 'PZEDD1').subs || []).filter(r => r.subId === 'SUBdemo2').length);
  ok('C8 already on the job → no note, approving again adds no second row', n2 === '' && rows === 1, { n2, rows });
  /* a sub already on the job: nothing changes */
  const zedd = await P.evaluate(() => { const sb = window._crm.vendors.find(v => v.id === 'SUBzedd1'); const p = window._crm.projects.find(x => x.id === 'PZEDD1'); return p.subs.filter(r => window._gcSubJobs.rowIs(r, sb)).length; });
  ok('C9 the subs already on the job are untouched', zedd === 1, zedd);
  ok('no page errors (portal + CRM)', errs.length === 0 && cerrs.length === 0, errs.concat(cerrs).slice(0, 6));
  await C.close();
}
await browser.close();
const n = R.filter(Boolean).length;
console.log('\nSUBINVJOB ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
