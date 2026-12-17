// test_SUBSCHED.mjs [build-dir] [shot-dir] — patch SUBSCHED2 + SUBSIMPLE3 + SUBHOME (owner 12/17): the sub portal on a phone (390 px).
//  Bottom bar: 📢 Bids · 🧰 My jobs · 🏠 Home (big, centered) · 👤 Profile · ☰ More. Each job: 📅 Schedule · 📷 Add photos · 🧾 Send invoice;
//  "➕ I'm working at a job not listed"; jobs shown by address + scope, never the customer's name. Then the CRM: 📅 Sub schedules shows
//  "📅 Sub scheduled — <sub>" and the 🧰 Self-added subs section (✖ Remove from job). Offline; made-up data only.
//  Screenshots (deviceScaleFactor 2): 01_home … 12_more.png in the shot folder.
//  (The old SUBSCHED browser test, written before SCHEDREVIEW, is tools/tests/archive/test_SUBSCHED_v1.mjs.)
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import * as P3 from './lib/slice3/paths.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const waitFor = async (f, ms = 15000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await f(); if (v) return v; await sleep(200); } return v; };
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', PORTAL_MAIL_OFF: '1' });
delete process.env.RESEND_API_KEY; delete process.env.VAPID_PUBLIC_KEY; delete process.env.ANTHROPIC_API_KEY; delete process.env.TWILIO_ACCOUNT_SID;
const now = () => new Date().toISOString();
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const PWDIR = process.env.PLAYWRIGHT_DIR || P3.PLAYWRIGHT;
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const wd = d => new Date(d + 'T12:00:00Z').getUTCDay();
let MON = addDays(TODAY, 3); while (wd(MON) !== 1) MON = addDays(MON, 1);
const TUE = addDays(MON, 1), WED = addDays(MON, 2), THU = addDays(MON, 3);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
/* a tiny real PNG */
function png(r, g, b){
  const zlib = require('zlib'), W = 8, Hh = 8, raw = Buffer.alloc((W * 3 + 1) * Hh);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const o = y * (W * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; }
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = buf => { let c = 0xffffffff; for (const v of buf) c = crcT[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(Hh, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/* ═════ the made-up CRM ═════ */
const SUB = { id: 'SUBzedd1', name: 'Zedd Drywall LLC', company: 'Zedd Drywall LLC', contact: 'Zed Zedd', phone: '901-555-0141', email: 'zed@zedddrywall.test', isSub: true, trade: 'Drywall', lang: 'en', serviceArea: 'Memphis metro' };
const SUB2 = { id: 'SUBdemo2', name: 'Demo Paint Co', company: 'Demo Paint Co', contact: 'Dee Demo', phone: '901-555-0142', email: 'dee@demopaint.test', isSub: true, trade: 'Paint' };
const USERS = [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u3', name: 'Sam Biffle', email: 'sbiffle@grayco-cs.com', phone: '901-555-0100', role: 'Project Manager', active: true },
  { id: 'u4', name: 'Ann Apm', email: 'aapm@grayco-cs.com', role: 'Assistant PM', active: true }];
const CUSTOMERS = ['Quillon', 'Pat Quillon', 'Oakbridge', 'Olive Oakbridge', 'Varnum', 'Vic Varnum'];
const JOB = { id: 'PZEDD1', name: 'Quillon Kitchen Remodel', address: '123 Sample St, Memphis, TN 38117', client: 'Pat Quillon', pm: 'Sam Biffle', apm: 'Ann Apm', status: 'active', autoPO: 'T501', startDate: addDays(MON, -7), endDate: addDays(MON, 20),
  contract: 48250, subs: [{ id: 'r1', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Awarded' }, { id: 'r2', subId: SUB2.id, name: SUB2.name, trade: 'Paint', status: 'Awarded', amount: 4100 }], createdAt: now(), updatedAt: now() };
const JOB2 = { id: 'PZEDD2', name: 'Varnum Roof & Kitchen', address: '9 Sample Ave, Memphis, TN 38104', client: 'Vic Varnum', pm: 'Sam Biffle', status: 'active', autoPO: 'T502',
  subs: [{ id: 'r3', subId: SUB.id, name: SUB.name, trade: 'Drywall', status: 'Awarded' }], createdAt: now(), updatedAt: now() };
const JOBX = { id: 'POAKB1', name: 'Oakbridge Family Bath', address: '77 Oak Ln, Memphis, TN 38111', client: 'Olive Oakbridge', clientPhone: '901-555-0199', pm: 'Sam Biffle', apm: 'Ann Apm', status: 'active', autoPO: 'T777', contract: 91500,
  subs: [{ id: 'r9', subId: SUB2.id, name: SUB2.name, trade: 'Paint', status: 'Awarded', amount: 4100 }], createdAt: now(), updatedAt: now() };
const OTHER = { id: 'SCHother1', pid: JOB.id, title: 'Paint prep', date: MON, time: '08:00', vendor: 'Demo Paint Co', subId: SUB2.id, scope: 'company', by: 'Sam Biffle', createdAt: now(), updatedAt: now() };

let KV, KVAT, T; const STORE = new Map();
KV = { projects: [JOB, JOB2, JOBX], vendors: [SUB, SUB2], users: USERS, schedule: [OTHER], gc_photos: [], gc_sub_portal_settings: { invPhotoMin: 0 }, gc_automation_pause: { on: false } }; KVAT = {};
T = { gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_portal_code: [], gc_sub_device: [], gc_portal: [], gc_portal_lock: [], gc_portal_login: [], sp_rows: [], gc_lead_inbox_kv: [],
  gc_staff: [{ email: 'wjohnson@grayco-cs.com', role: 'admin', active: true, name: 'Wesley Johnson' }, { email: 'sbiffle@grayco-cs.com', role: 'staff', active: true, name: 'Sam Biffle' }] };
/* a document to sign whose title has the customer's name baked in — the sub sees the address instead */
T.gc_sub_scope.push({ id: 'SSC_q1', project_id: JOB.id, sub_id: SUB.id, kind: 'scope', version: 1, status: 'published', title: 'Quillon Kitchen — drywall scope', data: { title: 'Quillon Kitchen — drywall scope', lines: [] }, total: 4800, created_at: now(), updated_at: now() });
/* the bid site: an approved, linked profile (p-home bidsState) */
T.sp_rows.push({ key: 'users/u_zedd', collection: 'users', id: 'u_zedd', user_id: 'u_zedd', email: SUB.email, data: { id: 'u_zedd', role: 'sub', approved: true, email: SUB.email, name: SUB.contact, company: SUB.company, crmSubId: SUB.id, trades: ['Drywall'] } });
const res = (status, body, raw) => ({ ok: status >= 200 && status < 300, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body), text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => raw || new ArrayBuffer(0), headers: { get: () => null } });
const dv = v => decodeURIComponent(String(v || ''));
const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/user') { const a = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, ''); const mm = /^staff:(.+)$/.exec(a); return mm ? res(200, { id: 'u', email: mm[1] }) : res(401, {}); }
  if (u.pathname.startsWith('/storage/v1/object/sign/')) { const b = JSON.parse(init.body || '{}'); return res(200, (b.paths || []).map(p => ({ path: p, signedURL: '/object/sign/crm-files/' + p + '?token=t' }))); }
  const sm = /^\/storage\/v1\/object\/crm-files\/(.+)$/.exec(u.pathname);
  if (sm && m === 'POST') { STORE.set(sm[1], Buffer.from(init.body || '')); return res(200, {}); }
  if (sm) { const b = STORE.get(sm[1]); return b ? res(200, '', b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) : res(404, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = typeof x.value === 'string' && /^[\[{]/.test(x.value) ? JSON.parse(x.value) : x.value; KVAT[x.key] = x.updated_at || now(); }); return res(201, null); }
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? inl(k) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: KVAT[x] || 'T0' })));
  }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm) {
    const tb = T[tm[1]] || (T[tm[1]] = []);
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => { const i = r.key ? tb.findIndex(x => x.key === r.key) : r.id ? tb.findIndex(x => x.id === r.id) : -1; if (i >= 0) tb[i] = Object.assign({}, tb[i], r); else tb.push(Object.assign({ created_at: now() }, r)); }); return res(201, []); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dv(v.slice(3)));
      else if (v.startsWith('neq.')) rows = rows.filter(r => String(r[k]) !== dv(v.slice(4)));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > dv(v.slice(3)));
      else if (v.startsWith('gte.')) rows = rows.filter(r => String(r[k]) >= dv(v.slice(4)));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return res(204, ''); }
    return res(200, rows);
  }
  return res(404, {});
};
const PA = require(path.join(BUILD, 'netlify/functions/portal-access.js'));
const SP = require(path.join(BUILD, 'netlify/functions/sub-photos.js')); try { SP._core.CHECK_MS = 1; } catch (e) {}
const resetPA = () => { try { PA._core._reset(); } catch (e) {} };
let NET = 0;
const SESS = 'S'.repeat(43), LINK = 'L'.repeat(43);
T.gc_sub_link.push({ token: LINK, sub_id: SUB.id, revoked: false, created_at: now() });
T.gc_portal_session.push({ id: sha(SESS), kind: 'partner', sub_id: SUB.id, links: [LINK], created_at: now(), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), last_seen_at: now(), revoked: false });
const kvl = k => { const row = T.gc_lead_inbox_kv.find(x => x.key === k); let v = row && row.value; if (typeof v === 'string') v = JSON.parse(v); return v; };
const schedStore = () => ((kvl('gc_sub_sched') || {}).list) || {};
const sjList = () => ((kvl('gc_sub_selfjob') || {}).list) || {};
const bells = () => (kvl('gc_staff_bell') || []);
const invEvents = () => T.gc_sub_event.filter(e => e.kind === 'invoice');

/* ─── B. the sub portal on a phone ─── */
const { chromium } = require(PWDIR);
const browser = await chromium.launch({ args: ['--proxy-server=http://127.0.0.1:9'] });
const errs = []; const CALLS = [];
const FAKE_BIDS = { ok: true, approved: true, url: 'https://bids.grayco-cs.com', docs: { ok: true, items: [] }, me: { trades: ['Drywall'] },
  jobs: [{ id: 'bj1', title: 'Sample Office Build-out', address: '50 Sample Rd', bidDueDate: addDays(TODAY, 5), canBid: true, tradesSought: 'Drywall', tradeScopes: [], plans: [], plansLinks: [], questions: [], details: {}, myBid: null },
    { id: 'bj2', title: 'Sample Warehouse', address: '7 Dock Rd', bidDueDate: addDays(TODAY, 9), canBid: true, tradesSought: 'Drywall', tradeScopes: [], plans: [], plansLinks: [], questions: [], details: {}, myBid: null }] };
const C = await browser.newContext({ serviceWorkers: 'block', bypassCSP: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await C.addInitScript(([s]) => { try { localStorage.setItem('gc_portal_s', s); localStorage.setItem('gc_lang', 'en'); localStorage.setItem('gc_a2hs_no', String(Date.now())); } catch (e) {} }, [SESS]);
await C.route('**/*', async r => {
  const rq = r.request(), u = new URL(rq.url());
  if (u.host === 'sb.test') { const m = /\/object\/(?:upload\/)?sign\/crm-files\/([^?]+)/.exec(u.pathname); if (m && rq.method() === 'PUT') { STORE.set(m[1], Buffer.from(rq.postDataBuffer() || [])); return r.fulfill({ status: 200, body: '{}' }); } const b = m && STORE.get(m[1]); return b ? r.fulfill({ status: 200, body: b }) : r.fulfill({ status: 404, body: '' }); }
  if (u.host !== 'portal.test') return r.abort('blockedbyclient');
  const fm = /^\/\.netlify\/functions\/([a-z-]+)$/.exec(u.pathname);
  if (fm) {
    let body = {}; try { body = JSON.parse(rq.postData() || '{}'); } catch (e) {}
    CALLS.push(fm[1] + ':' + (body.action || '') + (body.op ? ':' + body.op : ''));
    const hdr = Object.assign({ origin: 'https://portal.test', 'x-nf-client-connection-ip': '10.5.' + (NET++ % 250) + '.1' }, rq.headers());
    if (fm[1] === 'sub-photos') { const resp = await SP.handler({ httpMethod: rq.method(), headers: hdr, body: rq.postData() || '' }); return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body }); }
    if (fm[1] !== 'portal-access') return r.fulfill({ status: 404, contentType: 'application/json', body: '{"ok":false}' });
    if (body.action === 'p-bidjobs') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FAKE_BIDS) });
    if (body.action === 'p-upload-url') return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'use the small upload' }) });
    const resp = await PA.handler({ httpMethod: rq.method(), headers: hdr, body: rq.postData() || '' });
    return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
  }
  if (u.pathname === '/' || u.pathname === '/portal.html') return r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(path.join(BUILD, 'portal.html'), 'utf8') });
  const f = path.join(BUILD, decodeURIComponent(u.pathname));
  if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f });
  return r.fulfill({ status: 404, body: '' });
});
const P = await C.newPage(); P.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); P.on('dialog', d => { errs.push('dialog: ' + d.message()); d.dismiss().catch(() => {}); });
const clean = () => P.evaluate(() => { document.querySelectorAll('.toast, #gcs-a2-card, #gcp-install').forEach(x => x.remove()); });
const shot = async name => { if (!SHOTS) return; await clean(); await sleep(250); await P.screenshot({ path: path.join(SHOTS, name + '.png') }).catch(() => {}); };
const custLeak = () => P.evaluate(words => { const t = document.body.innerText; return words.filter(w => t.includes(w)); }, CUSTOMERS);
const tab = async k => { await P.click('#tabs [data-tab="' + k + '"]'); await sleep(500); };
const closeSheets = () => P.evaluate(() => document.querySelectorAll('.sheet').forEach(s => s.remove()));

await P.goto('https://portal.test/');
await waitFor(() => P.evaluate(() => !!document.querySelector('#dTiles')), 30000);
await waitFor(() => P.evaluate(() => /New bids for you \(\d+\)/.test((document.querySelector('[data-dtile="bids"]') || {}).textContent || '')), 8000);
const home = await P.evaluate(() => ({ tabs: [...document.querySelectorAll('#tabs button')].map(b => ({ k: b.getAttribute('data-tab'), t: b.textContent.trim(), big: b.classList.contains('s3-home'), h: Math.round(b.getBoundingClientRect().height) })),
  active: (document.querySelector('#tabs button[aria-selected="true"], #tabs button.on, #tabs button.active') || {}).textContent || '',
  hello: (document.getElementById('dHello') || {}).textContent || '', tiles: [...document.querySelectorAll('[data-dtile]')].map(b => b.getAttribute('data-dtile') + '|' + b.textContent),
  hscroll: document.documentElement.scrollWidth > window.innerWidth + 1 }));
ok('B1 the bottom bar, phone first: 📢 Bids · 🧰 My jobs · 🏠 Home (big, in the middle) · 👤 Profile · ☰ More',
  home.tabs.map(x => x.t).join(' | ') === '📢 Bids | 🧰 My jobs | 🏠 Home | 👤 Profile | ☰ More' && home.tabs[2].big && home.tabs.every(x => x.h >= 48), home.tabs);
ok('B2 it opens on 🏠 Home: "Hi, Zed 👋", the company, and tiles ✍ Sign · 📅 Today / this week · 🧾 Send an invoice · 📷 Add photos · 📢 New bids for you (2) · 📄 GrayCo needs your W-9 / COI (missing)',
  /Hi, Zed/.test(home.hello) && /Zedd Drywall LLC/.test(home.hello) && ['need|📄 GrayCo needs your W-9 / COI', 'sign|✍ Sign', 'week|📅 Today / this week', 'invoice|🧾 Send an invoice', 'photos|📷 Add photos', 'bids|📢 New bids for you (2)'].every(p => home.tiles.some(x => x.startsWith(p))) && !home.hscroll, home);
ok('B2 no customer name on Home', (await custLeak()).length === 0, await custLeak());
await shot('01_home');

/* 📢 Bids */
await tab('bids');
await waitFor(() => P.evaluate(() => document.querySelectorAll('[data-bidjob]').length === 2));
ok('B3 📢 Bids lists the open bid jobs', await P.evaluate(() => document.querySelectorAll('[data-bidjob]').length === 2));
await shot('02_bids');
await P.click('[data-bidopen="bj1"]'); await P.waitForSelector('#bidSend', { timeout: 10000 });
ok('B3 a bid opened: the bid form (PDF + price)', !!(await P.$('#bidAmt')));
await shot('03_bid_opened');
await closeSheets();

/* 🧰 My jobs */
await tab('home');
await waitFor(() => P.evaluate(() => document.querySelectorAll('[data-myjob]').length >= 2 && !!document.getElementById('sjBtn')));
const mj = await P.evaluate(() => ({ rows: [...document.querySelectorAll('[data-myjob]')].map(r => r.textContent), acts: [...document.querySelectorAll('[data-myjob] [data-s3-acts]')].map(a => [...a.querySelectorAll('[data-s3]')].map(b => b.getAttribute('data-s3')).join(',')), sj: (document.getElementById('sjBtn') || {}).textContent || '' }));
ok('B4 🧰 My jobs: each job by address · scope ("123 Sample St · Kitchen Remodel", "9 Sample Ave · Roof & Kitchen") with 📅 Schedule · 📷 Add photos · 🧾 Send invoice, and "➕ I\'m working at a job not listed"',
  mj.rows.some(t => /123 Sample St · Kitchen Remodel/.test(t)) && mj.rows.some(t => /9 Sample Ave · Roof & Kitchen/.test(t)) && mj.acts.length >= 2 && mj.acts.every(a => a === 'sched,photos,invoice') && /job not listed/.test(mj.sj), mj);
ok('B4 no customer name on My jobs', (await custLeak()).length === 0, await custLeak());
await shot('04_my_jobs');
await P.click('[data-myjob-open="' + JOB.id + '"]'); await P.waitForSelector('[data-jobhead]', { timeout: 15000 }); await sleep(600);
const jp = await P.evaluate(() => ({ head: document.querySelector('[data-jobhead]').textContent, acts: !!document.querySelector('#main [data-s3-acts]'), body: document.getElementById('main').innerText }));
ok('B5 a job opened: the address, the PM, and 📅 Schedule · 📷 Add photos · 🧾 Send invoice; the document to sign is titled by the address, not the customer',
  /123 Sample St/.test(jp.head) && /Sam Biffle/.test(jp.head) && jp.acts && !/Quillon/.test(jp.body), jp.head);
ok('B5 no customer name on the job page (documents included)', (await custLeak()).length === 0, await custLeak());
await shot('05_job_opened');

/* 📅 Schedule */
await P.click('#main [data-s3-acts] [data-s3="sched"]'); await P.waitForSelector('#msSave', { timeout: 10000 });
await P.fill('#msStart', MON); await P.fill('#msEnd', TUE); await P.fill('#msTime', '07:30'); await P.fill('#msCrew', '3'); await P.fill('#msNotes', 'Garage open please');
await P.evaluate(() => { const t = document.querySelector('.sheet .sheet-top b'); return t && t.textContent; }).then(x => ok('B6 the schedule control: "📅 When I\'m working here" sheet — days, start time, workers, note', !!x, x));
await P.evaluate(() => { try { document.activeElement.blur(); } catch (e) {} document.querySelectorAll('.sheet, .sheet *').forEach(x => { if (x.scrollTop) x.scrollTop = 0; }); }); await shot('06_schedule');
/* patch SUBEST: the same screen, ➡️ Start → finish (estimated) */
await P.click('[data-ms-mode="range"]'); await sleep(200);
const rm = await P.evaluate(() => ({ start: document.querySelector('#msStart').closest('label').firstChild.textContent, end: document.querySelector('#msEnd').closest('label').firstChild.textContent, n: getComputedStyle(document.querySelector('#msDaysN').closest('label')).display, how: (document.getElementById('msModeHow') || {}).textContent || '' }));
ok('B6 the schedule screen offers 📆 Pick days · ➡️ Start → finish; in Start → finish: "Estimated start" / "Estimated finish", no day count', rm.start === 'Estimated start' && rm.end === 'Estimated finish' && rm.n === 'none' && /estimated start and finish/.test(rm.how), rm);
await P.fill('#msEnd', addDays(MON, 11));
await P.evaluate(() => { try { document.activeElement.blur(); } catch (e) {} document.querySelectorAll('.sheet, .sheet *').forEach(x => { if (x.scrollTop) x.scrollTop = 0; }); }); await shot('06_schedule_range');
await P.click('[data-ms-mode="days"]'); await P.fill('#msEnd', TUE); await sleep(150);
await P.click('#msSave');
const ent = await waitFor(() => Object.values(schedStore()).find(e => e.subId === SUB.id && e.pid === JOB.id && e.status !== 'cancelled'), 10000);
ok('B6 saved: the entry is kept for that job (Mon–Tue, 07:30, 3 workers), waiting for the PM', !!ent && ent.time === '07:30' && +ent.crew === 3, ent);
ok('B6 🔔 the job\'s PM / APM get "📅 Sub scheduled — Zedd Drywall LLC" in the CRM bell, ⚠ same day as Demo Paint Co', ['sbiffle@grayco-cs.com', 'aapm@grayco-cs.com'].every(e => bells().some(b => b.to === e && /^📅 Sub scheduled — Zedd Drywall LLC/.test(b.title) && /Same day as Demo Paint Co/.test(b.body || ''))), bells());
await waitFor(() => P.evaluate(() => /waiting|pending|approve/i.test((document.getElementById('mySched') || {}).textContent || '')), 8000);
ok('B6 the sub sees it as pending (waits for the PM)', await P.evaluate(() => /waiting|pending|approve/i.test((document.getElementById('mySched') || {}).textContent || '')), await P.evaluate(() => (document.getElementById('mySched') || {}).textContent || ''));

/* ➡️ a range through the screen → est on the server */
await closeSheets();
await P.click('#msAdd'); await P.waitForSelector('#msSave', { timeout: 10000 });
await P.click('[data-ms-mode="range"]'); await P.fill('#msStart', WED); await P.fill('#msEnd', addDays(MON, 11)); await P.fill('#msCrew', '2');
await P.click('#msSave');
const est = await waitFor(() => Object.values(schedStore()).find(e => e.subId === SUB.id && e.est === true), 10000);
await waitFor(() => P.evaluate(() => /Est\. /.test((document.getElementById('mySched') || {}).textContent || '')), 8000);
ok('B6 ➡️ Start → finish saved: an est entry (Wed → the next Fri), pending; the card reads "Est. … → …"', !!est && est.start === WED && est.end === addDays(MON, 11) && est.appr === 'pending' && await P.evaluate(() => /Est\. .+ → /.test(document.getElementById('mySched').textContent)), est);
/* 📷 Add photos */
await closeSheets();
await P.click('#main [data-s3-acts] [data-s3="photos"]'); await P.waitForSelector('#phPick', { timeout: 10000 });
const [fc] = await Promise.all([P.waitForEvent('filechooser', { timeout: 5000 }), P.click('#phPick')]);
await fc.setFiles([{ name: 'wall1.png', mimeType: 'image/png', buffer: png(200, 40, 40) }, { name: 'wall2.png', mimeType: 'image/png', buffer: png(40, 200, 40) }]);
await P.fill('#phNote', 'Hallway board hung');
await shot('08_add_photos');
await P.click('#phSend');
const ph = await waitFor(() => { const r = (KV.gc_photos || []).filter(x => x.source === 'sub' && x.jobId === JOB.id); return r.length === 2 ? r : null; }, 20000);
ok('B8 📷 the 2 photos land in the CRM job\'s GrayCo Photos (gc_photos: that job, source sub, tagged with the sub, not shared with the customer)',
  !!ph && ph.every(r => r.subId === SUB.id && r.shared === false), (KV.gc_photos || []).map(r => [r.jobId, r.source, r.subId, r.shared]).concat(CALLS.filter(c => /photo/.test(c))));

/* 🧾 Send invoice */
await closeSheets();
await P.click('#main [data-s3-acts] [data-s3="invoice"]'); await P.waitForSelector('#qiSend', { timeout: 10000 });
await P.fill('#qiAmt', '1250'); await P.fill('#qiNote', 'Drywall hang — kitchen');
await shot('09_send_invoice');
await P.click('#qiSend');
await P.waitForSelector('#qiDone', { timeout: 15000 }).catch(() => {});
const inv = invEvents().slice(-1)[0] || {};
ok('B9 🧾 Send invoice → the invoice is in the CRM for THAT job ($1,250, the note as its line)', inv.project_id === JOB.id && (inv.data || {}).amount === 1250 && /Drywall hang/.test(((inv.data || {}).lines || [{}])[0].desc || ''), inv);
await closeSheets();

/* ➕ job not listed */
await tab('home');
await P.click('#sjBtn'); await P.waitForSelector('#sjSend', { timeout: 10000 });
await P.fill('#sjAddr', '77 Oak Lane, Memphis, TN 38111'); await P.fill('#sjStart', WED); await P.fill('#sjEnd', THU); await P.fill('#sjTime', '08:00'); await P.fill('#sjCrew', '2'); await P.fill('#sjNote', 'Patch behind the tub');
await shot('07_job_not_listed');
await P.click('#sjSend');
const sj = await waitFor(() => Object.values(sjList()).find(r => r.subId === SUB.id), 10000);
const sjToast = await waitFor(() => P.evaluate(() => { const t = [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' '); return /Added to the job|Sent to GrayCo to confirm/.test(t) ? t : null; }), 15000);   /* r267b: wait for THIS answer's toast (the record lands before the page reads the reply; older toasts may still show) */
ok('B7 ➕ job not listed: the address matches one active job → "✅ Added to the job" (nothing else said about the address); the sub is on it by themselves',
  !!sj && sj.status === 'attached' && sj.pid === JOBX.id && /Added to the job/.test(sjToast || ''), { sj, sjToast });
await waitFor(() => P.evaluate(() => !!document.querySelector('[data-jobhead]')), 10000);
const sjPage = await P.evaluate(() => document.getElementById('main').innerText);
ok('B7 … the self-added job shows only the address + their trade — no customer, no price, no other sub', /77 Oak Ln/.test(sjPage) && !/Oakbridge|901-555-0199|91,?500|4,?100|Demo Paint/.test(sjPage), sjPage.slice(0, 400));
ok('B7 🔔 the PM / APM get "🧰 Zedd Drywall LLC added themselves to …"', bells().some(b => /^🧰 Zedd Drywall LLC added themselves to/.test(b.title)), bells().map(b => b.title));

/* 👤 Profile */
await tab('papers');
await P.waitForSelector('#s3Profile', { timeout: 10000 });
const prof = await P.evaluate(() => document.getElementById('s3Profile').innerText);
ok('B10 👤 Profile: company, contact, phone, e-mail, trades', /Zedd Drywall LLC/.test(prof) && /Zed Zedd/.test(prof) && /901-555-0141/.test(prof) && /Drywall/.test(prof), prof);
await shot('10_profile');
await P.evaluate(() => { const b = document.querySelector('[data-paper="coi"]'); if (b) b.scrollIntoView({ block: 'center' }); });
await shot('11_profile_documents');
ok('B11 no customer name on the documents view', (await custLeak()).length === 0, await custLeak());
const ev0 = T.gc_sub_event.length;
await P.click('[data-paper="coi"]'); await P.waitForSelector('#paperSend', { timeout: 10000 });
const [fc2] = await Promise.all([P.waitForEvent('filechooser', { timeout: 5000 }), P.click('#paperPick')]);
await fc2.setFiles([{ name: 'coi.pdf', mimeType: 'application/pdf', buffer: PDF }]);
await P.fill('#paperExp', addDays(TODAY, 300));
await P.click('#paperSend');
const pe = await waitFor(() => T.gc_sub_event.slice(ev0).find(e => /paper/.test(e.kind) || JSON.stringify(e.data || {}).includes('coi')), 10000);
ok('B11 a profile document (COI + expiry) uploads → the CRM gets it (gc_sub_event)', !!pe && JSON.stringify(pe).includes('coi'), T.gc_sub_event.slice(ev0));

/* ☰ More */
await tab('more');
await P.waitForSelector('#moreList', { timeout: 10000 });
const more = await P.evaluate(() => [...document.querySelectorAll('#moreList [data-more]')].map(b => b.getAttribute('data-more')).join(','));
ok('B12 ☰ More: Pay · All my papers · Messages · My schedule · Help · Sign out, + Language', more === 'pay,papers,msgs,sched,help,out' && !!(await P.$('#mLang')), more);
await shot('12_more');
await P.click('#moreList [data-more="pay"]'); await sleep(400);
ok('B12 More → Pay still opens the pay page (the old tab, kept)', !!(await P.$('[data-payhow]')));
ok('B13 no page errors, no pop-ups', errs.length === 0, errs);
await C.close();
await browser.close();

/* ─── C. the CRM: 📅 Sub schedules + 🧰 Self-added subs ─── */
let H0 = null; try { H0 = await import(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs'); } catch (e) { H0 = null; }
if (!H0) ok('C0 the CRM harness is here', false, 'harness_N.mjs missing');
else {
  const { computer, signIn, cset, resetCloud } = H0;
  resetCloud();
  cset('users', USERS); cset('projects', [JOB, JOB2, JOBX]); cset('vendors', [SUB, SUB2]); cset('schedule', [OTHER]);
  const A = await computer('wjohnson@grayco-cs.com', { build: BUILD });
  const cerr = []; A.page().on('pageerror', e => cerr.push(String(e.message).slice(0, 200)));
  await A.ctx.route('**/.netlify/functions/portal-access*', async rt => {
    const rq = rt.request(); resetPA();
    const resp = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer staff:wjohnson@grayco-cs.com' }, body: rq.postData() || '{}' });
    return rt.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
  });
  await signIn(A, 'wjohnson@grayco-cs.com', 15000); await sleep(4000);
  const wait = async (f, arg, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await A.ev(f, arg).catch(() => null); if (v) return v; await sleep(300); } return v; };
  const has = await wait(() => !!(window._gcSubSched && window._gcSubSched.__sj), null, 60000);
  ok('C1 the CRM has 📅 Sub schedules with the 🧰 Self-added hook', !!has, await A.ev(() => ({ ss: typeof window._gcSubSched, sj: !!(window._gcSubSched && window._gcSubSched.__sj) })).catch(e => String(e)));
  if (has) {
    await A.ev(() => window._gcSubSched.open());
    const box = await wait(() => { const b = document.querySelector('#gcsj-box [data-sj]'); return b ? document.querySelector('.gcsub-body').innerText : null; });
    ok('C2 the sheet shows "📅 Sub scheduled — Zedd Drywall LLC" and 🧰 Self-added subs with ✖ Remove from job', !!box && /📅 Sub scheduled — Zedd Drywall LLC/.test(box) && /Self-added subs/.test(box) && /Remove from job/.test(box), (box || '').slice(0, 800));
    if (SHOTS) await A.page().screenshot({ path: path.join(SHOTS, 'crm_sub_schedules.png') });
    await A.ev(() => document.querySelector('#gcsj-box [data-sj-act="remove"]').click());
    const gone = await waitFor(() => { const r = Object.values(sjList()).find(x => x.subId === SUB.id); return r && r.status === 'removed' ? r : null; }, 15000);
    ok('C3 ✖ Remove from job → the request is archived as removed (by the signed-in staff), off the job', !!gone && !!gone.doneBy, Object.values(sjList()));
  }
  ok('C4 no page errors in the CRM', cerr.length === 0, cerr);
  try { await A.close(); } catch (e) {}
}
const bad = R.filter(x => !x).length;
console.log(`\n${R.length - bad} / ${R.length} passed`);
process.exit(bad ? 1 : 0);
