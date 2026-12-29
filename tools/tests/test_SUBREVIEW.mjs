/* patch SUBREVIEW — sub & bid portal owner decisions (12/14). Made-up subs, jobs and accounts only; offline (in-memory Supabase).
   Usage: node tools/tests/test_SUBREVIEW.mjs [shots dir]
   A. server rules (pure + mocked store): pay rule = next week's Friday (both copies), one expiry-reminder system (30/14 portal,
      7/0 e-mail + text only with Twilio, weekly after), urgent paper_expired, expired-COI hold + admin override (logged), lien hold per
      job, PM-of-this-job by role + assignment, award roles, no "not selected" mail, the old coi run off, data-entry award mail.
   B. the sub portal (portal.html + portal-app.js) on the REAL portal-access.js: ⛔ COI banner + 📝 lien banner, 📅 new date refused,
      🏗 Open the bid site → one-time bid-site sign-in link (that sub's own account), bids → portal hand-off (#sh=, one use only).
   C. the CRM job page (subreview.js on a stub page): red banner for the PM, admin override with a typed reason (no prompt()),
      the Friday pay list hold, earlier pay date = admin only.
   D. index.html is patched (patch_SUBREVIEW.py) and the bid site bundle has the hand-off. */
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
const SHOTS = process.argv[2] || '';
const { chromium } = require('playwright');
const out = []; const ok = (name, cond, info) => { out.push([name, !!cond]); console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || !info ? '' : '  — ' + String(info).slice(0, 400))); };
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const addD = (ymd, n) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const EXPIRED = addD(TODAY, -10), FUTURE = addD(TODAY, 200);

process.env.SUPABASE_URL = 'https://sb.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-key-test'; process.env.PORTAL_MAIL_OFF = '1';
delete process.env.RESEND_API_KEY; delete process.env.TWILIO_ACCOUNT_SID; delete process.env.TWILIO_AUTH_TOKEN;
process.env.BIDS_BASE_URL = process.env.BIDS_BASE_URL || '';

/* ── made-up CRM data ── */
const SUB = { id: 'S1', name: 'Ridgeway Framing', company: 'Ridgeway Framing', isSub: true, coiExp: EXPIRED, w9: true, email: 'office@ridgeway.example' };
const SUB2 = { id: 'S2', name: 'Other Paint Co', company: 'Other Paint Co', isSub: true, coiExp: FUTURE, email: 'desk@otherpaint.example' };
const PROJECTS = [
  { id: 'P1', name: 'Maple Deck', address: '77 Maple Ct, Germantown TN', pm: 'Pat Example', status: 'Active', subs: [{ subId: 'S1', name: 'Ridgeway Framing', status: 'Awarded' }, { subId: 'S2', name: 'Other Paint Co', status: 'Awarded' }] },
  { id: 'P2', name: 'Birch Office', address: '12 Birch Ln, Collierville TN', pm: 'Pat Example', status: 'Active', type: 'Commercial', subs: [{ subId: 'S1', name: 'Ridgeway Framing', status: 'Awarded' }] },
  { id: 'P9', name: 'Old Fence', status: 'Complete', subs: [{ subId: 'S2', name: 'Other Paint Co' }] }
];
const USERS = [{ name: 'Pat Example', email: 'pat.pm@staff.example', role: 'Project Manager', active: true }, { name: 'Ana Admin', email: 'ana.admin@staff.example', role: 'Admin', active: true }, { name: 'Sam Field', email: 'sam.field@staff.example', role: 'Field Foreman', active: true }];

/* ── in-memory Supabase ── */
const KV = { projects: PROJECTS, vendors: [SUB, SUB2], subs: [SUB, SUB2], schedule: [], users: USERS, gc_sub_portal_settings: {}, gc_lien_settings: { jobs: { P2: { on: true, by: 'pat.pm@staff.example' } } } };
const T = { gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_portal: [], gc_sub_scope: [], gc_portal_msg: [], sp_rows: [], gc_photos: [] };
const SESSION = 'S'.repeat(43), LINK = 'L'.repeat(43);
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
T.gc_portal_session.push({ id: sha(SESSION), kind: 'partner', sub_id: 'S1', links: [LINK], expires_at: new Date(Date.now() + 864e5).toISOString(), last_seen_at: new Date().toISOString() });
T.gc_sub_link.push({ token: LINK, sub_id: 'S1', revoked: false, created_at: new Date().toISOString() });
T.sp_rows.push({ id: 'u-own', collection: 'users', key: 'u-own', data: { id: 'u-own', role: 'sub', approved: true, crmSubId: 'S1', email: 'bids@ridgeway.example', company: 'Ridgeway Framing' } });
T.sp_rows.push({ id: 'u-other', collection: 'users', key: 'u-other', data: { id: 'u-other', role: 'sub', approved: true, crmSubId: 'S2', email: 'bids@otherpaint.example', company: 'Other Paint Co' } });
const MAGIC = []; const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
const val = v => decodeURIComponent(String(v || '')).replace(/^eq\./, '');
const inl = v => decodeURIComponent(String(v || '')).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase();
  if (u.host !== 'sb.test') return res(404, {});
  if (u.pathname === '/auth/v1/admin/generate_link') { const b = JSON.parse(init.body); MAGIC.push(b); return res(200, { properties: { hashed_token: 'HT' + crypto.createHash('md5').update(b.email).digest('hex') } }); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST' || m === 'PATCH') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => { if (r.key) KV[r.key] = r.value; else if (q.get('key')) KV[val(q.get('key'))] = r.value; }); return res(201, Array.isArray(b) ? b : [b]); }
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? inl(k) : [val(k)];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: new Date().toISOString() })));
  }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm && T[tm[1]]) {
    const tb = T[tm[1]];
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => tb.push(Object.assign({ created_at: new Date().toISOString() }, r))); return res(201, []); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'offset'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === val(v));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > decodeURIComponent(v.slice(3)));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    return res(200, rows);
  }
  return res(404, {});
};

/* ═════ A. server rules ═════ */
async function serverPart(){
  const SI = require(path.join(FN, '_lib/subinv.js'));
  /* owner 12/28: in by the payroll week's Wednesday and approved by Thursday = paid that Friday, else the next payroll Friday (every 2 weeks) */
  const DATA = { payrollSettings: { payAnchorStart: '2026-12-10' }, gc_checkrun_settings: null }, cal = SI.calOf(DATA), r1 = SI.payRule('2026-12-16', cal), r2 = SI.payRule('2026-12-24', cal), r3 = SI.payRule('2027-01-06', cal);
  ok('pay rule: in Wed 12/16 → Thu 12/24 (Christmas); Thu 12/24 → Fri 1/8; Wed 1/6 → Fri 1/8', r1.payDate === '2026-12-24' && r2.payDate === '2027-01-08' && r3.payDate === '2027-01-08', [r1.payDate, r2.payDate, r3.payDate, r1.rule].join(' '));
  const PA = require(path.join(FN, 'portal-access.js'));
  ok('the sub portal has the same rule (portal-access payDateFor)', PA._subreview.payDateFor('2026-12-16', DATA) === '2026-12-24' && PA._subreview.payDateFor('2027-01-07', DATA) === '2027-01-22');
  const app = fs.readFileSync(path.join(ROOT, 'portal-app.js'), 'utf8');
  ok('the portal\'s pay text no longer tells the old rule (EN + ES)', !/Friday of the following week|next week's Friday|viernes de la semana siguiente/i.test(app));

  const SA = require(path.join(FN, '_lib/subauto.js'));
  const steps = [40, 30, 20, 14, 10, 7, 3, 0, -3, -7, -14].map(SA.stepOf);
  ok('reminder steps: 30 → d30, 14 → d14, 7 → d7, the day → d0, weekly after', JSON.stringify(steps) === JSON.stringify([null, 'd30', 'd30', 'd14', 'd14', 'd7', 'd7', 'd0', 'd0', 'w1', 'w2']), JSON.stringify(steps));
  ok('30 / 14 days are portal-only steps', SA.PORTAL_STEPS.d30 && SA.PORTAL_STEPS.d14 && !SA.PORTAL_STEPS.d7 && !SA.PORTAL_STEPS.d0);
  ok('texts only when Twilio is set up (off here)', SA.twilioOn() === false);
  process.env.TWILIO_ACCOUNT_SID = 'x'; process.env.TWILIO_AUTH_TOKEN = 'y'; const tOn = SA.twilioOn(); delete process.env.TWILIO_ACCOUNT_SID; delete process.env.TWILIO_AUTH_TOKEN;
  ok('… and on once both Twilio settings exist', tOn === true);
  const SN = require(path.join(FN, '_lib/subnotify.js'));
  const set = { kinds: Object.assign({}, SN.DEF.kinds, { paper_expired: true }) };
  ok('paper_expired is urgent (e-mail) at 7 days and after, not at 14', SN.urgent('paper_expired', { days: 7 }, set) && SN.urgent('paper_expired', { days: -7 }, set) && !SN.urgent('paper_expired', { days: 14 }, set));
  const care = fs.readFileSync(path.join(FN, 'care11-scheduled.js'), 'utf8');
  ok('the older coi_requests run is off (one system)', /one system: sub_doc_expiry/.test(care));
  const AU = require(path.join(FN, '_lib/automations.js'));
  const rows = JSON.stringify(AU.LIST || AU.ROWS || AU.list || AU);
  ok('automation list: sub_doc_expiry is the reminder; coi_requests marked replaced', /sub_doc_expiry/.test(rows) && /old run \(replaced\)/.test(fs.readFileSync(path.join(FN, '_lib/automations.js'), 'utf8')));

  /* expired COI hold */
  const SH = require(path.join(FN, '_lib/subhold.js'));
  const h = SH.coiHold(SUB, PROJECTS);
  ok('expired COI + active jobs → hold on Maple Deck and Birch Office', h && h.exp === EXPIRED && h.jobs.map(j => j.pid).join() === 'P1,P2', JSON.stringify(h));
  ok('a current COI → no hold; an expired COI only on a finished job → no hold', !SH.coiHold(SUB2, PROJECTS) && !SH.coiHold(Object.assign({}, SUB2, { coiExp: EXPIRED }), [PROJECTS[2]]));
  const st0 = SH.state(SUB, PROJECTS, {}); const st1 = SH.state(SUB, PROJECTS, { coi: { S1: { exp: EXPIRED, name: 'Ana Admin', at: '2026-12-14T10:00:00Z', why: 'renewal confirmed' } } });
  const st2 = SH.state(SUB, PROJECTS, { coi: { S1: { exp: addD(EXPIRED, -365), name: 'Ana Admin' } } });
  ok('admin override counts only for that expiry date', st0.blocked && !st1.blocked && st1.overridden.why === 'renewal confirmed' && st2.blocked);
  const Fail = (c, m, x) => Object.assign(new Error(m), { status: c }, x || {});
  let thrown = null; try { await SH.schedGuard(SUB, PROJECTS, 'en', Fail); } catch (e) { thrown = e; }
  ok('a NEW schedule date for that sub is refused (403, clear message)', thrown && thrown.status === 403 && /expired on .*upload it under Papers/.test(thrown.message), thrown && thrown.message);
  let thrown2 = null; try { await SH.schedGuard(SUB2, PROJECTS, 'en', Fail); } catch (e) { thrown2 = e; }
  ok('… and allowed for a sub with a current certificate', !thrown2);
  /* staff list / override through portal-access (admin only, reason, logged) */
  const data = { projects: PROJECTS, vendors: [SUB, SUB2], subs: [SUB, SUB2], users: USERS };
  const L = await PA._subreview.subHoldStaff(data, { op: 'list' }, { email: 'pat.pm@staff.example', role: 'Project Manager' }, 'Pat Example');
  ok('staff list: the held sub, and a PM cannot override', L.ok && L.holds.length === 1 && L.holds[0].subId === 'S1' && L.holds[0].held === true && L.canOverride === false, JSON.stringify(L));
  let e1 = null; try { await PA._subreview.subHoldStaff(data, { op: 'override', subId: 'S1', why: 'please' }, { email: 'pat.pm@staff.example', role: 'Project Manager' }, 'Pat Example'); } catch (e) { e1 = e; }
  ok('a PM override is refused (admin only)', e1 && e1.status === 403);
  let e2 = null; try { await PA._subreview.subHoldStaff(data, { op: 'override', subId: 'S1', why: '' }, { email: 'ana.admin@staff.example', role: 'Admin' }, 'Ana Admin'); } catch (e) { e2 = e; }
  ok('an override needs a typed reason', e2 && e2.status === 400);
  const o = await PA._subreview.subHoldStaff(data, { op: 'override', subId: 'S1', why: 'Agent confirmed renewal' }, { email: 'ana.admin@staff.example', role: 'Admin' }, 'Ana Admin');
  const ovKV = KV.gc_sub_hold_override || {};
  ok('admin override saved and logged (who, why, the expiry date)', o.ok && ovKV.coi && ovKV.coi.S1 && ovKV.coi.S1.exp === EXPIRED && (ovKV.log || []).some(x => x.on && /renewal/.test(x.why)), JSON.stringify(ovKV).slice(0, 300));
  await PA._subreview.subHoldStaff(data, { op: 'end', subId: 'S1', why: 'ended' }, { email: 'ana.admin@staff.example', role: 'Admin' }, 'Ana Admin');
  ok('ending it archives the override (never purged) and the hold is back', !(KV.gc_sub_hold_override.coi || {}).S1 && (KV.gc_sub_hold_override.archived || []).length === 1);

  /* lien waivers per job */
  ok('lien waivers: only jobs turned on (OFF by default)', JSON.stringify(SH.lienJobs(KV.gc_lien_settings, PROJECTS)) === JSON.stringify([{ pid: 'P2', job: 'Birch Office' }]));
  ok('pay waits for the signed waiver on that job; signed → released; other jobs never wait',
    SH.lienHoldFor({ id: 'I1', pid: 'P2' }, KV.gc_lien_settings, []).hold === true && SH.lienHoldFor({ id: 'I1', pid: 'P2' }, KV.gc_lien_settings, [{ id: 'LWc_I1', status: 'signed' }]).hold === false && SH.lienHoldFor({ id: 'I2', pid: 'P1' }, KV.gc_lien_settings, []).hold === false);
  const LN = require(path.join(FN, '_lib/lien.js'));
  ok('commercial jobs are no longer on by themselves', LN.comOn ? LN.comOn({ comSince: '2020-01-01' }, PROJECTS[1]) === false : /function comOn\([^)]*\)\s*\{\s*return false/.test(fs.readFileSync(path.join(FN, '_lib/lien.js'), 'utf8')));

  /* PM of this job: by role + assignment */
  const JP = require(path.join(FN, '_lib/jobpm.js'));
  const pm = { email: 'pat.pm@staff.example' }, fm = { email: 'sam.field@staff.example' };
  ok('PM on their own job (by the people-list name found by e-mail) → yes; another PM\'s job → no; a foreman named as PM → no',
    JP.isJobPm(pm, PROJECTS[0], USERS) && !JP.isJobPm(pm, { id: 'X', pm: 'Someone Else' }, USERS) && !JP.isJobPm(fm, { id: 'Y', pm: 'Sam Field' }, USERS));
  ok('… or by the job\'s pmEmail', JP.isJobPm(pm, { id: 'Z', pmEmail: 'PAT.PM@staff.example' }, USERS));
  const BH = require(path.join(FN, 'bid-hub.js'));
  ok('award: admin and estimator yes; nobody with no job', await BH._test.canAward({ admin: true }, null) && await BH._test.canAward({ estimator: true }, null) && !(await BH._test.canAward({ email: 'pat.pm@staff.example' }, null)));
  const bh = fs.readFileSync(path.join(FN, 'bid-hub.js'), 'utf8');
  ok('award() and applied() use canAward (PMs on their own jobs), never a name', /await canAward\(who, found\)|canAward\(who, found/.test(bh) && /canAwardJobs/.test(bh));
  const BM = require(path.join(FN, '_lib/bidmail.js'));
  const won = await BM.result({ id: 'J1', title: 'Test' }, 'won');
  ok('no "not selected" notes to losing bidders (mail off for good)', won && won.sent === 0 && won.off === true, JSON.stringify(won));
  ok('award e-mail is a trade send (goes in data-entry mode, like invites)', /trade/.test(bh) && !/notifyOthers[^\n]*sendOne\(e, notSelectedMail/.test(bh));
}

/* ═════ B. the sub portal ═════ */
async function portalPart(b){
  const handler = require(path.join(FN, 'portal-access.js')).handler;
  const shots = [];
  async function page(w, hgt, mobile, initSession){
    const ctx = await b.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile });
    const nav = [], errs = [], calls = [];
    if (initSession) await ctx.addInitScript(([s]) => { try { localStorage.setItem('gc_portal_s', s); localStorage.setItem('gc_lang', 'en'); } catch (e) {} }, [SESSION]);
    else await ctx.addInitScript(() => { try { localStorage.setItem('gc_lang', 'en'); } catch (e) {} });
    await ctx.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.host !== 'portal.test') { if (r.request().isNavigationRequest()) nav.push(u.href); return r.abort('blockedbyclient'); }
      const fm = /^\/\.netlify\/functions\/([a-z-]+)$/.exec(u.pathname);
      if (fm) {
        if (fm[1] !== 'portal-access') return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false}' });
        const body = r.request().postData() || ''; let a = ''; try { a = JSON.parse(body).action; } catch (e) {} calls.push(a);
        const resp = await handler({ httpMethod: r.request().method(), headers: Object.assign({ origin: 'https://portal.test' }, r.request().headers()), body });
        return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
      }
      const f = path.join(ROOT, u.pathname === '/' ? 'portal.html' : decodeURIComponent(u.pathname));
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f });
      return r.fulfill({ status: 404, body: '' });
    });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    return { ctx, p, nav, errs, calls };
  }
  const D = await page(1440, 1000, false, true);
  await D.p.goto('https://portal.test/');
  const coi = await D.p.waitForSelector('[data-hold="coi"]', { timeout: 30000 }).catch(() => null);
  ok('sub portal home: ⛔ red banner — COI expired, no new dates, pay on hold', coi && /expired on/.test(await coi.textContent()), D.calls.join(' ') + ' | ' + D.errs.join(' | '));
  const lien = await D.p.$$eval('[data-hold="lien"]', els => els.map(e => e.textContent));
  ok('📝 lien waiver banner only for the job that requires it (Birch Office)', lien.length === 1 && /Birch Office/.test(lien[0]), JSON.stringify(lien));
  const body = await D.p.textContent('body');
  ok('nothing about the other sub on this sub\'s portal', !/Other Paint|otherpaint/.test(body));
  await D.p.click('#tabs [data-tab="home"]');   /* SUBSIMPLE3: the start page is the big buttons now; this card is on 🧰 My jobs */
  const bt = await D.p.waitForSelector('[data-bids-open]', { timeout: 8000 }).catch(() => null);
  ok('🏗 Open the bid site (already signed in) button on 🧰 My jobs', !!bt);
  if (SHOTS) { await D.p.screenshot({ path: path.join(SHOTS, 'portal-home-desktop.png'), fullPage: false }); shots.push('portal-home-desktop.png'); }
  if (bt) {
    MAGIC.length = 0; await bt.click();
    await D.p.waitForTimeout(1500);
    ok('… gives a one-time bid-site sign-in for THIS sub\'s own account only (not the other sub\'s)', MAGIC.length === 1 && MAGIC[0].email === 'bids@ridgeway.example' && MAGIC[0].type === 'magiclink' && D.nav.some(x => /^https:\/\/bids\./.test(x)), JSON.stringify(MAGIC.map(m => m.type)) + ' ' + D.nav.join(' '));
  }
  /* a new date is refused (the server's schedule save) */
  const ob = await handler({ httpMethod: 'POST', headers: { origin: 'https://portal.test', 'x-portal-session': SESSION }, body: JSON.stringify({ action: 'p-bids-open' }) });
  ok('the link is a one-time bid-site sign-in (#gch=…)', /\/#gch=HT[0-9a-f]{32}$/.test(JSON.parse(ob.body).url || ''), ob.body);
  const sr = await handler({ httpMethod: 'POST', headers: { origin: 'https://portal.test', 'x-portal-session': SESSION }, body: JSON.stringify({ action: 'p-sched-req', kind: 'propose', pid: 'P1', date: '2027-01-05', note: 'test' }) });
  const sched = { st: sr.statusCode, j: JSON.parse(sr.body || '{}') };
  ok('the sub asks for a new date → refused while the COI is expired', sched.st === 403 && /insurance certificate/i.test(sched.j.error || ''), JSON.stringify(sched));
  ok('no page errors (desktop)', D.errs.length === 0, D.errs.join(' | '));
  await D.ctx.close();

  const M = await page(390, 844, true, true);
  await M.p.goto('https://portal.test/');
  await M.p.waitForSelector('[data-hold="coi"]', { timeout: 30000 }).catch(() => null);
  if (SHOTS) { await M.p.screenshot({ path: path.join(SHOTS, 'portal-home-phone.png'), fullPage: false }); shots.push('portal-home-phone.png'); }
  ok('phone: banner fits (no sideways scroll)', await M.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await M.ctx.close();

  /* bids → portal hand-off: a 5-minute one-use pass */
  const HCODE = 'H'.repeat(43);
  T.gc_portal_session.push({ id: sha(HCODE), kind: 'handoff', sub_id: 'S1', ident: 'x', links: [LINK], expires_at: new Date(Date.now() + 5 * 60e3).toISOString(), revoked: false, last_seen_at: new Date().toISOString() });
  const Hh = await page(390, 844, true, false);
  await Hh.p.goto('https://portal.test/#sh=' + HCODE);
  const got = await Hh.p.waitForSelector('[data-hold="coi"]', { timeout: 30000 }).catch(() => null);
  const hashLeft = await Hh.p.evaluate(() => location.hash);
  ok('signed in on the bid site → portal opens already signed in (#sh= pass), the pass leaves the address bar', !!got && !/sh=/.test(hashLeft), Hh.calls.join(' ') + ' | ' + Hh.errs.join(' | '));
  await Hh.ctx.close();
  const again = await handler({ httpMethod: 'POST', headers: { origin: 'https://portal.test' }, body: JSON.stringify({ action: 'sub-claim', h: HCODE }) });
  ok('the pass works once only', !(JSON.parse(again.body || '{}').session), again.body);
  const bad = await handler({ httpMethod: 'POST', headers: { origin: 'https://portal.test' }, body: JSON.stringify({ action: 'bids-handoff' }) });
  ok('bids-handoff needs a bid-site sign-in', bad.statusCode >= 400, String(bad.statusCode));
  return shots;
}

/* ═════ C. the CRM job page (subreview.js) ═════ */
async function crmPart(b){
  const shots = [];
  async function run(w, hgt, mobile, meEmail, name){
    const ctx = await b.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile });
    const sent = []; let over = null; const errs = [];
    await ctx.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.host !== 'crm.test') return r.abort('blockedbyclient');
      if (u.pathname === '/.netlify/functions/portal-access') {
        const bd = JSON.parse(r.request().postData() || '{}'); sent.push(bd);
        if (bd.op === 'list') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, canOverride: /admin/.test(meEmail), holds: [{ subId: 'S1', sub: 'Ridgeway Framing', exp: EXPIRED, held: !over, overridden: over }] }) });
        if (bd.op === 'override') { over = { by: 'Ana Admin', at: new Date().toISOString(), why: bd.why }; return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
        return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
      }
      if (u.pathname === '/subreview.js') return r.fulfill({ path: path.join(ROOT, 'subreview.js') });
      return r.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:14px Arial;margin:0;background:#f8fafc;color:#0f172a}main{max-width:980px;margin:0 auto;padding:16px}.card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin:10px 0}.gcsub-row{font-weight:700;padding:10px;border:1px solid #e2e8f0;border-radius:10px;background:#fff}</style>
        <script>window._crm=${JSON.stringify({ projects: PROJECTS, subs: [SUB, SUB2], vendors: [], users: USERS })};window._gcMeUser=function(){return window._crm.users.filter(function(u){return u.email===${JSON.stringify(meEmail)};})[0];};
        window._gcPayDateFor=function(d){return {payDate:'2026-12-25'};};</script></head>
        <body><main><div class="card"><h2 style="margin:0 0 6px">Maple Deck</h2><div>77 Maple Ct, Germantown TN · PM Pat Example · Active</div></div>
        <div class="gcsub-row" data-pid="P1">👷 Subs &amp; portal messages — Ridgeway Framing · Other Paint Co</div><div class="card">Schedule · Budget · Files</div></main>
        <script src="/subreview.js" defer></script></body></html>` });
    });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto('https://crm.test/job');
    await p.evaluate(() => window._gcSubReview.paint());
    const ban = await p.waitForSelector('.gcsr-hold', { timeout: 8000 }).catch(() => null);
    return { ctx, p, ban, sent, errs, over: () => over };
  }
  /* the PM */
  const P = await run(1440, 900, false, 'pat.pm@staff.example');
  ok('CRM job page (PM): red banner — Ridgeway Framing COI expired, no new dates, pay on hold; Other Paint Co not listed',
    P.ban && /Ridgeway Framing — insurance certificate \(COI\) expired/.test(await P.ban.textContent()) && !/Other Paint/.test(await P.ban.textContent()));
  ok('… a PM gets no override button', !(await P.p.$('[data-gcsr-ovr]')));
  const hold = await P.p.evaluate(() => window._gcSubPayHold({ id: 'I1', subId: 'S1', pid: 'P1' }, { ok: true, note: '' }));
  ok('Friday pay list: the check is held — "COI expired … pay held"', hold.ok === false && /COI expired .* pay held/.test(hold.note), JSON.stringify(hold));
  const free = await P.p.evaluate(() => window._gcSubPayHold({ id: 'I2', subId: 'S2', pid: 'P1' }, { ok: true, note: '' }));
  ok('… the other sub (current COI) is not held', free.ok === true);
  const early = await P.p.evaluate(() => [window._gcSubPayEarlyOk({ recvDate: '2026-12-16' }, '2026-12-18'), window._gcSubPayEarlyOk({ recvDate: '2026-12-16' }, '2027-01-01')]);
  ok('a PM cannot move pay EARLIER than the rule (same-week Friday); a later Friday is fine', early[0] === false && early[1] === true, JSON.stringify(early));
  ok('no page errors (PM)', P.errs.length === 0, P.errs.join(' | '));
  await P.ctx.close();
  /* the admin */
  const A = await run(1440, 900, false, 'ana.admin@staff.example');
  ok('admin: may move one invoice to the same-week Friday', await A.p.evaluate(() => window._gcSubPayEarlyOk({ recvDate: '2026-12-16' }, '2026-12-18')));
  const ob = await A.p.$('[data-gcsr-ovr]');
  ok('admin: "Admin override…" button on the banner', !!ob);
  if (SHOTS) { await A.p.screenshot({ path: path.join(SHOTS, 'crm-job-banner-desktop.png') }); shots.push('crm-job-banner-desktop.png'); }
  if (ob) {
    await ob.click(); await A.p.waitForSelector('[data-gcsr-modal]', { timeout: 3000 });
    await A.p.click('[data-gcsr-modal] [data-y]');
    ok('override needs a typed reason (in-page box, no prompt())', /short reason/.test(await A.p.textContent('[data-gcsr-modal] [data-err]')));
    await A.p.fill('[data-gcsr-modal] [data-why]', 'Agent confirmed renewal, certificate on the way');
    await A.p.click('[data-gcsr-modal] [data-y]');
    await A.p.waitForFunction(() => !document.querySelector('[data-gcsr-modal]') && /Admin override by/.test((document.querySelector('.gcsr-hold') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
    ok('override sent with the reason; the banner now says "Admin override by …" with End override', A.sent.some(x => x.op === 'override' && x.subId === 'S1' && /renewal/.test(x.why)) && !!(await A.p.$('[data-gcsr-end]')), JSON.stringify(A.sent));
    const h2 = await A.p.evaluate(() => window._gcSubPayHold({ id: 'I1', subId: 'S1', pid: 'P1' }, { ok: false, note: 'missing general liability' }));
    ok('after the override the pay list lets the check go', h2.ok === true, JSON.stringify(h2));
    const lh = await A.p.evaluate(() => { window._gcLien = { state: function(){ return { settings: { jobs: { P2: true } }, waivers: [] }; } }; return [window._gcSubPayHold({ id: 'I3', subId: 'S2', pid: 'P2' }, { ok: true }), window._gcSubPayHold({ id: 'I4', subId: 'S2', pid: 'P1' }, { ok: true })]; });
    ok('lien job: the check waits for the signed waiver; other jobs do not', lh[0].ok === false && /lien waiver/.test(lh[0].note) && lh[1].ok === true, JSON.stringify(lh));
  }
  ok('the holds list is read once (no polling)', A.sent.filter(x => x.op === 'list').length <= 2, String(A.sent.filter(x => x.op === 'list').length));
  await A.ctx.close();
  const M = await run(390, 844, true, 'ana.admin@staff.example');
  if (SHOTS) { await M.p.screenshot({ path: path.join(SHOTS, 'crm-job-banner-phone.png') }); shots.push('crm-job-banner-phone.png'); }
  ok('phone: CRM banner fits', await M.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await M.ctx.close();
  return shots;
}

/* ═════ D. index.html + bid site bundle ═════ */
function staticPart(){
  const ix = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok('index.html: subreview.js loaded; pay hold hook; "Tell the other bidders" gone; lien box label', /<script src="subreview\.js" defer><\/script>/.test(ix) && /_gcSubPayHold/.test(ix) && !/Tell the other bidders/.test(ix) && /Require lien waivers on this job/.test(ix));
  ok('index.html: the CRM\'s pay text says the following week (no "paid that Friday")', !/paid that Friday; later invoices the following Friday/.test(ix));
  const html = fs.readFileSync(path.join(ROOT, 'subportal/index.html'), 'utf8'), m = /src="\.\/assets\/(index-[A-Za-z0-9_-]+\.js)"/.exec(html);
  const js = m ? fs.readFileSync(path.join(ROOT, 'subportal/assets', m[1]), 'utf8') : '';
  ok('bid site bundle: #gch= sign-in + portal hand-off built in; legal / address patches kept in its page', /gch=/.test(js) && /bids-handoff/.test(js) && /legal2\.js/.test(html) && /gc-address\.js/.test(html));
}

const b = await chromium.launch();
let shots = [];
try {
  await serverPart();
  shots = shots.concat(await portalPart(b));
  shots = shots.concat(await crmPart(b));
  staticPart();
} catch (e) { ok('test ran to the end', false, e.stack); }
await b.close();
const bad = out.filter(x => !x[1]);
console.log('\n' + (out.length - bad.length) + ' / ' + out.length + ' passed' + (shots.length ? ' · screenshots: ' + shots.join(', ') : ''));
process.exit(bad.length ? 1 : 0);
