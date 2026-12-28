// test_SUBUX.mjs <build-dir> [shots-dir] — patch SUBUX (owner 12/9: "I had a lot of new subs sign up today. Make sure they can use every
// aspect of this easily" · "the portals have to work, EVERY button, for the subs"). The WHOLE new-sub journey on the BUILT bid site (subportal/)
// with the real subportal.js / sub-accounts.js on qaa_world's in-memory Supabase — an iPhone (touch, iPhone user agent, photos from the
// camera roll) and a desktop (PDFs). Made-up companies and people only; e-mail is captured, nothing leaves this computer.
//   A. sign up (iPhone: "I have it — will send later" for the papers) → "confirm your e-mail" → Log In before confirming = the confirm screen (code + Resend), not a dead end
//   B. confirmed → the waiting page: "Your next steps" (Trades ✓ · W-9 · Insurance) while GrayCo reviews; Español
//   C. GrayCo approves (the CRM's approve) → first sign-in: Open Jobs with "Your next steps · 1 of 3", the red "missing" cards quiet, one
//      banner at a time; the steps' buttons open My Documents on the right paper; My Documents names EVERY missing paper; WC optional
//   D. W-9 + COI (iPhone: photos; desktop: PDFs) → "✅ You're ready to bid" → Got it; a COI expiring in 20 days → "⏰ upload the new one"
//   E. the job (their trade): plans open + ZIP, a question, a bid (typed "12,500" + a PDF) → submitted → My Bids shows it; a message
//   F. My Work & Pay, delete a paper (asked inline — no pop-up), Change Password, Log Out / in; Forgot password (desktop)
//   G. EVERY button / tab / link on every page a sub sees (both sizes): no page error, no pop-up, no blank screen, no 404, no broken image
//   I. GrayCo staff: deny / revoke / make public / delete job ask inline (no browser pop-up)
//   + no e-mail to the sub beyond confirm / approved / the reset they asked for (portal-first)
//   + phone screenshots (deviceScaleFactor 2) when a shots dir is given (subux_*.png)
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
import * as P3 from './lib/slice3/paths.mjs';   // libraries + screenshot folder (the old session folders are gone)
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, putRow, rowsOf, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1200) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
W.install();
const MAIL = []; const f0 = globalThis.fetch;
const RS = (st, b) => ({ ok: st < 300, status: st, headers: { get: () => null }, json: async () => b, text: async () => JSON.stringify(b) });
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1) { MAIL.push(JSON.parse(init.body)); return RS(200, { id: 'm' + MAIL.length }); }
  if (u.indexOf('api.twilio.com') > -1) return RS(201, { sid: 'SM1', status: 'queued' });
  if (/\/auth\/v1\/admin\/generate_link$/.test(new URL(u).pathname)) {   /* Supabase's recovery link → back to the bid site signed in */
    const b = JSON.parse(init.body || '{}'), e = String(b.email || '').toLowerCase(); if (!ACC[e]) return RS(404, {});
    const t = 'rec-' + crypto.randomBytes(5).toString('hex'); TOK[t] = e;
    return RS(200, { action_link: String(b.redirect_to || 'https://bids.test/') + '#access_token=' + t + '&refresh_token=r-' + t + '&expires_in=3600&type=recovery' });
  }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test', TWILIO_ACCOUNT_SID: 'AC_test', TWILIO_AUTH_TOKEN: 'test', TWILIO_FROM: '+19015550100' });
delete process.env.PORTAL_MAIL_OFF;
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const SA = require(path.join(BUILD, 'netlify/functions/sub-accounts.js'));
const PW = require(P3.PLAYWRIGHT);
const UA_IP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const mailTo = e => MAIL.filter(m => JSON.stringify(m.to || '').toLowerCase().includes(e));

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com';
W.H.resetCloud(); ['schedule', 'subs', 'vendors', 'leads', 'projects', 'estimates'].forEach(k => W.H.cset(k, []));
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services', authUserId: 'auth-own' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Own-Pass-1', id: 'auth-own' }; TOK['tok-own'] = OWN;
const PLAN = W.PDF('A-101', 4000), SPEC = W.PDF('Specs', 3000);
STORE.set('subportal-files/staff/j1/a101.pdf', PLAN); STORE.set('subportal-files/staff/j1/specs.pdf', SPEC);
putRow('jobs', 'j1', { id: 'j1', title: 'Demo Clinic Repaint', address: '100 Demo Ave, Memphis, TN 38138', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(8), grayCoRole: 'gc', projectType: 'commercial',
  tradesSought: 'Paint', pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(30), postedBy: OWN, createdAt: ago(30), scope: 'Repaint a 6,000 sq ft clinic: walls, doors and frames.',
  plans: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', size: PLAN.length, category: 'Plans' }, { name: 'Project Specs.pdf', type: 'application/pdf', size: SPEC.length, category: 'Specs' }] }, { job_id: 'j1' });
putRow('plans', 'j1', { items: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', fileRef: 'staff/j1/a101.pdf', category: 'Plans' }, { name: 'Project Specs.pdf', type: 'application/pdf', fileRef: 'staff/j1/specs.pdf', category: 'Specs' }] }, { job_id: 'j1' });

const errs = []; let dialogs = 0;
const IGNORE = /ERR_BLOCKED_BY_CLIENT|status of 403/;   /* fonts (offline) · the deliberate 403 of an unconfirmed sign-in */
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'subux_' + n + '.png'), fullPage: false }); };
const body = p => p.evaluate(() => document.body.innerText);
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
async function newPage(browser, kind, tag, lang){
  const ctx = await W.bidsCtx(browser, BUILD, F, kind, Object.assign({ deviceScaleFactor: 2 }, kind === 'phone' ? { userAgent: UA_IP } : {}));
  await ctx.addInitScript(l => { try { if (!sessionStorage.getItem('ux_set')) { localStorage.setItem('gc_lang', l); localStorage.setItem('gc_bids_a2hs_dismiss', String(Date.now())); sessionStorage.setItem('ux_set', '1'); } } catch (e) {} }, lang || 'en');
  /* the recovery link signs in with Supabase's GET /auth/v1/user; a new password is PUT there (the shared bidsCtx answers '{}' for both) */
  await ctx.route(u => { const x = new URL(u); return x.host === W.SBH && x.pathname === '/auth/v1/user'; }, async r => {
    const rq = r.request(), t = String(rq.headers().authorization || '').replace(/^Bearer\s+/i, ''), e = TOK[t];
    if (!e) return r.fulfill({ status: 401, contentType: 'application/json', body: '{"msg":"bad token"}' });
    if (rq.method() === 'PUT') { const b = JSON.parse(rq.postData() || '{}'); if (b.password) ACC[e].pw = b.password; }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: ACC[e].id, email: e }) });
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  p.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errs.push(tag + ' console: ' + m.text().slice(0, 200)); });
  p.on('dialog', d => { dialogs++; errs.push(tag + ' DIALOG: ' + d.message().slice(0, 100)); d.dismiss().catch(() => {}); });
  p.on('response', r => { const u = r.url(); if (r.status() >= 400 && /bids\.test/.test(u) && !/netlify\/functions/.test(u)) errs.push(tag + ' HTTP ' + r.status() + ' ' + u.slice(0, 100)); });
  await p.goto('https://bids.test/');
  return { ctx, p };
}
async function logOut(P){ await P.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Log Out|Cerrar sesión|Salir/.test(x.textContent)); if (b) b.click(); }); await P.waitForSelector('input[type=email]', { timeout: 15000 }); }
/* the three tabs (📢 Bids · 🧰 My jobs · 👤 Profile, owner 12/17): My bids is the switch above the bids, pay + agreements a button on My jobs */
const NAV = { myBids: ['jobs', '[data-bids-sw="myBids"]'], myWork: ['myJobs', '[data-sj-pay]'] };
async function nav(P, id){ const w = NAV[id] || [id]; await P.click('[data-nav="' + w[0] + '"]'); await sleep(500); if (w[1]) { await P.click(w[1]); await sleep(500); } }

/* ── G. tap every button / link on a page (nothing destructive, nothing that signs out) ── */
/* the two buttons that open GrayCo Portal (another site, not in this test's little internet) are pressed in the portal's own tests */
const SKIP = /^(English|Español)$|All my jobs \(Portal\)|job not listed|Log Out|Cerrar|Delete|Eliminar|Remove|Quitar|Not bidding|No voy|Submit Bid|Update Bid|Enviar oferta|Withdraw|Retirar|Send question|Enviar pregunta|Send to GrayCo|Enviar a GrayCo|^Send$|Enviar$|Save|Guardar|Yes|Sí,|Request more|Send the request|Install|Instalar|Edit$/;
async function sweep(P, kind, where, back){
  let n = 0; const bad = [];
  const labels = await P.$$eval('main button, header button, #bids-denied button, footer button', l => l.filter(e => e.offsetParent && !e.disabled).map((e, i) => ({ i, t: (e.innerText || e.getAttribute('aria-label') || e.title || '').trim().slice(0, 40) })));
  for (const b of labels) {
    if (!b.t || SKIP.test(b.t)) continue;
    const e0 = errs.length;
    const loc = P.locator('main button, header button, #bids-denied button, footer button').filter({ hasText: b.t }).first();
    if (!(await loc.count()) || !(await loc.isVisible().catch(() => false))) continue;
    const box = await loc.boundingBox().catch(() => null);
    if (kind === 'phone' && box && box.height < 30 && box.width < 60) bad.push('tiny: ' + b.t + ' ' + Math.round(box.width) + 'x' + Math.round(box.height));
    await loc.click({ timeout: 3000 }).catch(e => bad.push('no click: ' + b.t));
    n++; await sleep(350);
    const txt = await body(P).catch(() => '');
    if (txt.length < 120) bad.push('blank after: ' + b.t);
    if (errs.length > e0) bad.push('error after: ' + b.t + ' → ' + errs.slice(e0).join(' | '));
    await P.keyboard.press('Escape').catch(() => {});
    for (const pg of P.context().pages()) if (pg !== P) await pg.close().catch(() => {});
    /* a sheet / pop-over it opened (📲 how-to, Change Password, …) must close with its own button */
    const covered = () => P.evaluate(() => { const n = document.querySelector('[data-nav]'); if (!n) return false; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && !n.contains(e); });
    /* the measure tool: its own ✕ Close at the top, pressed like a person does (the first ✕ inside it can belong to a hint) */
    if (await P.$('[data-planmeasure] [data-pm-close]')) { await P.click('[data-planmeasure] [data-pm-close]', { timeout: 3000 }).catch(() => bad.push('✕ Close of the measure tool does not answer')); await sleep(300); }
    if (await covered()) {
      const closed = await P.evaluate(() => { const n = document.querySelector('[data-nav]'); const r = n.getBoundingClientRect(); let e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const RX = /^(✕ Close|✕ Cerrar|✕|×|X|Close|Cancel|Cancelar|Cerrar|Got it|Entendido|Not now|Ahora no|Done|Listo|Back|Volver)$/i;
        for (; e && e !== document.body; e = e.parentElement) { const c = [...e.querySelectorAll('button, [role=button]')].find(x => RX.test((x.innerText || x.getAttribute('aria-label') || '').trim())); if (c) { c.click(); return (c.innerText || c.getAttribute('aria-label') || '').trim(); } }
        return ''; });
      await sleep(300);
      if (!closed || await covered()) { bad.push('no way to close what "' + b.t + '" opened'); await P.reload(); await P.waitForSelector('[data-nav]', { timeout: 30000 }); }
    }
    await back();
  }
  const links = await P.$$eval('a[href]', l => l.map(a => a.getAttribute('href')));
  for (const h of links) { if (/^(mailto:|tel:|https?:\/\/(portal|bids|crm|www)\.grayco-cs\.com|https:\/\/drive\.google|#)/.test(h)) continue; const u = new URL(h, 'https://bids.test/'); if (u.host !== 'bids.test') continue;
    if (!fs.existsSync(path.join(BUILD, 'subportal', u.pathname === '/' ? 'index.html' : u.pathname))) bad.push('dead link: ' + h); }
  const imgs = await P.$$eval('img', l => l.filter(i => i.complete && i.naturalWidth === 0).map(i => i.src.slice(0, 80)));
  imgs.forEach(s => bad.push('broken image: ' + s));
  ok('[' + kind + '] G every button on ' + where + ' (' + n + ' tapped): no error, no pop-up, no blank screen, nothing tiny, no dead link / broken image', !bad.length, bad);
}

const browser = await PW.chromium.launch();
async function journey(kind, S){
  const L = '[' + kind + '] ';
  const { ctx, p: P } = await newPage(browser, kind, kind);
  /* A. sign up */
  await P.waitForSelector('input[type=email]', { timeout: 30000 });
  await P.click('text=Request Access'); await P.waitForSelector('[data-su-group]', { timeout: 15000 });
  await P.fill('[data-su="company"]', S.company); await P.fill('[data-su="name"]', S.name); await P.fill('[data-su="email"]', S.email); await P.fill('[data-su="phone"]', S.phone);
  await P.fill('[data-su="city"]', 'Memphis'); await P.fill('[data-su="state"]', 'TN'); await P.fill('[data-su="crew"]', '4');
  await P.click('[data-su-trade="Paint"]'); await P.click('[data-su-area="shelby"]');
  await P.fill('[data-sp-desc]', 'We paint commercial interiors around Memphis. Crew of 4, our own sprayers.'); await P.fill('[data-su="pw"]', S.pw);
  if (kind === 'phone') { await P.check('[data-pp="w9_later"]'); await P.check('[data-pp="gl_later"]'); }   /* "I have it — will send later" */
  await P.click('button:has-text("Request Access") >> nth=-1');
  await P.waitForSelector('#sv-wait', { timeout: 15000 }).catch(() => {});
  ok(L + 'A1 Request Access → "Confirm your sign-up" (the e-mail link or the texted code)', /Confirm your sign-up/.test(await body(P)) && !!rowsOf('users').find(r => r.data.email === S.email));
  if (kind === 'phone') await shot(P, '1_confirm_phone');
  await P.click('#sv-wait button:has-text("Log In")'); await P.waitForSelector('input[type=password]');
  await P.fill('input[type=email]', S.email); await P.fill('input[type=password]', S.pw); await P.press('input[type=password]', 'Enter');
  await P.waitForSelector('#sv-wait', { timeout: 15000 }).catch(() => {});
  ok(L + 'A2 Log In before confirming → the confirm screen again (code box + "Resend link"), not a message pointing at a button that is not there', !!(await P.$('#sv-wait [data-sv-resend]')) && !!(await P.$('#sv-code')));
  const cm = mailTo(S.email).find(m => /signup-confirm=/.test(m.html || ''));
  const tok = cm ? decodeURIComponent(/signup-confirm=([A-Za-z0-9_%-]+)/.exec(cm.html)[1]) : '';
  const cf = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test' }, body: JSON.stringify({ action: 'signup-confirm', token: tok, password: S.pw }) });
  ok(L + 'A3 the e-mailed link confirms the e-mail', cf.statusCode === 200, cf.body);
  /* B. the waiting page */
  await P.click('#sv-wait button:has-text("Log In")'); await W.bidsLogin(P, S.email, S.pw);
  await P.waitForSelector('[data-ready="steps"]', { timeout: 30000 }).catch(() => {});
  const b1 = await body(P);
  ok(L + 'B1 waiting for GrayCo: "Your next steps · 1 of 3 done" (Trades ✓; W-9 and Insurance each with one button) + "You can see your jobs … GrayCo approves your account before a bid is awarded"', (await P.getAttribute('[data-ready="steps"]', 'data-ready-done')) === '1' && !!(await P.$('[data-ready-step="trades"][data-ready-ok="1"]')) && !!(await P.$('[data-ready-go="w9"]')) && !!(await P.$('[data-ready-go="coi"]')) && /open and measure the plans and send your bid now\. GrayCo approves your account/.test(b1), b1.slice(0, 1500));
  ok(L + 'B2 the waiting page: the red "W-9 / COI missing" cards stay quiet (the steps say it once); no "awarded jobs are in your GrayCo Portal" strip before approval', !(await P.$('[data-paper-need="w9"]')) && !(await P.$('[data-paper-need="coi"]')) && !(await P.$('#portal-card')));
  if (kind === 'phone') {
    await shot(P, '2_waiting_steps_phone');
    await P.click('footer button:has-text("Español")'); await sleep(600);
    const es = await text(P, '[data-ready="steps"]');
    ok(L + 'B3 Español: "Sus próximos pasos · 1 de 3 listos", "Subir W-9"', /Sus próximos pasos/.test(es) && /1 de 3 listos/.test(es) && /Subir W-9/.test(es), es);
    await P.evaluate(() => { const e = document.querySelector('[data-ready="steps"]'); if (e) e.scrollIntoView({ block: 'start' }); }); await shot(P, '3_waiting_steps_phone_es');
    await P.click('footer button:has-text("English")'); await sleep(400);
  }
  /* C. GrayCo approves (the CRM's 🔐 Sub portal accounts) */
  const uid = rowsOf('users').find(r => r.data.email === S.email).id; S.id = uid;
  const ap = await SA.handler({ httpMethod: 'POST', headers: { origin: 'https://app.local', authorization: 'Bearer tok-own' }, body: JSON.stringify({ action: 'approve', id: uid, approve: true }) });
  ok(L + 'C0 GrayCo approves the sub', ap.statusCode === 200 && rowData('users/' + uid).approved === true, ap.body);
  await P.reload(); await P.waitForSelector('[data-nav="jobs"]', { timeout: 30000 }); await sleep(1500);
  const b2 = await body(P);
  ok(L + 'C1 first sign-in after approval: Open Jobs with "Your next steps · 1 of 3" at the top, the job for their trade below', !!(await P.$('[data-ready="steps"]')) && /Finish these 3 steps/.test(b2) && /Demo Clinic Repaint/.test(b2) && /Your trade: Paint/.test(b2), b2.slice(0, 1500));
  ok(L + 'C1b approved: the GrayCo Portal strip shows', !!(await P.$('#portal-card')));
  ok(L + 'C2 one thing at a time: no red "missing" cards, no "Add a short description, your service area …" banner (they gave both at sign-up)', !(await P.$('[data-paper-need="w9"]')) && !(await P.$('[data-sp-banner]')) && !/Add a short description/.test(b2));
  if (kind === 'phone') await shot(P, '4_first_signin_jobs_phone');
  /* the steps' buttons → My Documents on the right paper */
  await P.click('[data-ready-go="w9"]'); await P.waitForSelector('[data-doc-type="1"]', { timeout: 10000 }).catch(() => {});
  ok(L + 'C3 "Upload W-9" opens My Documents with the W-9 upload open', (await P.$eval('[data-doc-type="1"]', e => e.value).catch(() => '')) === 'w9');
  const miss = await text(P, '[data-docs-missing]');
  ok(L + 'C4 My Documents names EVERY paper that stops a bid (W-9 AND the COI), and workers\' comp as "only if you have employees"', /W-9/.test(miss) && /General Liability/.test(miss) && !/Workers/.test(miss) && !!(await P.$('[data-docs-wcnote]')), miss);
  /* D. W-9 + COI */
  if (kind === 'phone') await P.setInputFiles('[data-doc-file="1"]', { name: 'IMG_0412.HEIC', mimeType: 'image/heic', buffer: Buffer.alloc(5000, 7) });
  else await P.setInputFiles('[data-doc-file="1"]', { name: 'W9-signed.pdf', mimeType: 'application/pdf', buffer: W.PDF('W9') });
  await sleep(300); await P.click('[data-doc-save="1"]');
  const items = () => ((rowData('subdocs/' + uid) || {}).items || []);
  ok(L + 'D1 W-9 uploaded (' + (kind === 'phone' ? 'an iPhone photo, HEIC' : 'a PDF') + ') and saved on the server', !!(await until(() => items().some(d => d.type === 'w9' && /^u\//.test(d.fileRef || '')))), items());
  await P.waitForSelector('[data-ready-go="coi"]', { timeout: 10000 }).catch(() => {});
  ok(L + 'D2 the steps now say 2 of 3 (W-9 ✓)', (await P.getAttribute('[data-ready="steps"]', 'data-ready-done').catch(() => '')) === '2');
  await P.click('[data-ready-go="coi"]'); await P.waitForSelector('[data-doc-type="1"]', { timeout: 10000 }).catch(() => {});
  ok(L + 'D3 "Upload COI" opens the general liability upload', (await P.$eval('[data-doc-type="1"]', e => e.value).catch(() => '')) === 'insurance_general');
  await P.fill('[data-doc-exp="1"]', kind === 'phone' ? DAY(20) : DAY(200));
  if (kind === 'phone') await P.setInputFiles('[data-doc-file="1"]', { name: 'IMG_0413.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(5000, 9) });
  else await P.setInputFiles('[data-doc-file="1"]', { name: 'GL-COI.pdf', mimeType: 'application/pdf', buffer: W.PDF('GL') });
  await sleep(300); await P.click('[data-doc-save="1"]');
  ok(L + 'D4 COI saved with its expiration date', !!(await until(() => items().some(d => d.type === 'insurance_general' && d.expirationDate))), items());
  await sleep(800);
  ok(L + 'D5 My Documents: green "all current" (WC not demanded)', !!(await until(() => P.$('[data-docs-ok]'), 8000)), await body(P).then(t => t.slice(0, 1200)));
  await nav(P, 'jobs');
  await P.waitForSelector('[data-ready="ready"]', { timeout: 10000 }).catch(() => {});
  const rd = await text(P, '[data-ready="ready"]');
  ok(L + 'D6 Open Jobs: "✅ You\'re ready to bid" (Trades ✓ · W-9 ✓ · Insurance ✓) + what to do next', /ready to bid/.test(rd) && /Submit Bid/.test(rd), rd);
  if (kind === 'phone') {
    ok(L + 'D7 a COI expiring in 20 days: "⏰ … expires … upload the new one" with its button', !!(await P.$('[data-ready-expiring="insurance_general"]')) && !!(await P.$('[data-ready-go="renew-insurance_general"]')));
    await P.evaluate(() => { const e = document.querySelector('[data-ready="ready"]'); if (e) e.scrollIntoView({ block: 'start' }); }); await sleep(2500); await shot(P, '5_ready_to_bid_phone');
  }
  await P.click('[data-ready-ok="1"]'); await sleep(400);
  ok(L + 'D8 Got it → the ready card goes away (and stays away after a reload)' + (kind === 'phone' ? '; the expiring note stays' : ''), !(await P.$('[data-ready="ready"]')) && (kind !== 'phone' || !!(await P.$('[data-ready-expiring]'))));
  /* E. the job */
  await P.click('h3:has-text("Demo Clinic Repaint")'); await P.waitForSelector('text=Plans & Documents', { timeout: 20000 });
  await sleep(1500);
  const pop0 = ctx.__popups.length;
  await P.click('[data-plan-dl="0"]');
  ok(L + 'E1 the plan PDF opens (signed link) and is logged', !!(await P.waitForSelector('[data-planmeasure="1"] canvas', { timeout: 30000 }).then(() => true, () => false)) && !!(await until(() => rowsOf('activity').some(r => r.data.userId === uid && r.data.kind === 'download'))));
  for (const pg of ctx.pages()) if (pg !== P) await pg.close().catch(() => {});
  await P.click('[data-pm-close]').catch(() => {}); await sleep(500);   /* 12/22: the plan opens on the page */
  await P.click('[data-zip="1"]');
  ok(L + 'E2 ⬇ All plans (ZIP) builds and is logged', !!(await until(() => rowsOf('activity').some(r => r.data.userId === uid && r.data.planName === 'All plans (ZIP)'))));
  for (const pg of ctx.pages()) if (pg !== P) await pg.close().catch(() => {});
  await P.fill('[data-q="ask"]', 'Are the door frames hollow metal?'); await P.click('[data-q="send"]');
  ok(L + 'E3 a question to GrayCo is saved', !!(await until(() => rowsOf('questions').some(r => r.data.userId === uid))));
  const BC = P.locator('[data-bid-form="1"]');
  await BC.locator('[data-bid-amount]').fill('12,500');
  await BC.locator('[data-bid-scope]').fill('Walls, doors and frames, 2 coats.');
  await BC.locator('input[type=file]').first().setInputFiles({ name: 'brush-bid.pdf', mimeType: 'application/pdf', buffer: W.PDF('bid') });
  await sleep(300);
  await BC.locator('[data-bid-submit]').click();
  const mine = () => rowsOf('bids').map(r => r.data).find(b => b.userId === uid && b.jobId === 'j1');
  ok(L + 'E4 the bid ($12,500 + the PDF) is on the server and the page says submitted', !!(await until(() => mine() && mine().amount === 12500 && (mine().docs || []).length === 1)) && !!(await until(async () => /submitted/.test(await text(P, '[data-bid-submitted]')))), mine());
  if (kind === 'phone') { await P.evaluate(() => { const e = document.querySelector('[data-bid-submitted]'); if (e) e.scrollIntoView({ block: 'center' }); }); await shot(P, '6_bid_submitted_phone'); }
  await P.fill('[data-msg="draft"]', 'Can we walk the site Friday morning?'); await P.click('[data-msg="send"]');
  ok(L + 'E5 a message to the PM is saved', !!(await until(() => rowsOf('messages').some(r => r.data.userId === uid || r.data.fromId === uid || r.data.senderId === uid || JSON.stringify(r.data).includes('walk the site')))));
  await nav(P, 'myBids');
  ok(L + 'E6 My Bids shows the bid and its status', /Demo Clinic Repaint/.test(await body(P)) && /12,500/.test(await body(P)));
  /* F. My Work & Pay, papers, password */
  await nav(P, 'myWork'); await sleep(800);
  ok(L + 'F1 My Work & Pay opens (not blank; says what to do when not linked yet)', /My Work & Pay/.test(await body(P)) && /901-585-0944|jobs you are on/.test(await body(P)));
  await nav(P, 'mySettings');
  await P.click('[data-doc-add="1"]'); await P.selectOption('[data-doc-type="1"]', 'other');
  await P.setInputFiles('[data-doc-file="1"]', { name: 'brochure.pdf', mimeType: 'application/pdf', buffer: W.PDF('x') }); await P.click('[data-doc-save="1"]');
  await until(() => items().some(d => d.type === 'other'));
  const oid = items().find(d => d.type === 'other').id; await sleep(500);
  await P.click('[data-doc-del="' + oid + '"]');
  ok(L + 'F2 Delete a paper asks inline ("Delete it? Yes, delete · Keep it") — no pop-up', !!(await P.$('[data-doc-delask="' + oid + '"]')) && dialogs === 0);
  await P.click('[data-doc-delyes="' + oid + '"]');
  ok(L + 'F3 … Yes → gone on the server', !!(await until(() => !items().some(d => d.id === oid))));
  await P.click('header button:has-text("Change Password")'); await sleep(500);
  const pws = await P.$$('input[type=password]'); const vis = []; for (const x of pws) if (await x.isVisible()) vis.push(x);
  await vis[0].fill(S.pw); await vis[1].fill(S.pw2); await vis[2].fill(S.pw2);
  await P.click('button:has-text("Change Password") >> nth=-1');
  ok(L + 'F4 Change Password (header) saves the new password', !!(await until(() => ACC[S.email].pw === S.pw2)), ACC[S.email]);
  await sleep(600);
  await P.click('header button:has-text("Change Password")'); await sleep(400); await P.keyboard.press('Escape'); await sleep(400);
  ok(L + 'F4b the Change Password box closes with Escape', !(await P.$('text=Current Password')));
  await logOut(P);
  await W.bidsLogin(P, S.email, S.pw2);
  ok(L + 'F5 Log Out → sign in with the new password → Open Jobs', !!(await P.waitForSelector('[data-nav="jobs"]', { timeout: 30000 }).catch(() => null)));
  ok(L + 'F6 the ready card stays dismissed after signing in again', !(await P.$('[data-ready="ready"]')));
  if (kind === 'desktop') {
    await logOut(P);
    await P.click('button:has-text("Forgot password?")'); await P.fill('input[type=email]', S.email); await P.click('button:has-text("Send the link")');
    const rm = await until(() => mailTo(S.email).find(m => /Reset your GrayCo password/.test(m.subject)));
    ok(L + 'F7 Forgot password → the reset e-mail', !!rm, MAIL.slice(-3).map(m => m.subject));
    const rl = ((/href="([^"]+)"/.exec((rm || {}).html || '') || [])[1] || '').replace(/&amp;/g, '&');
    await P.goto('about:blank'); await P.goto(rl); await P.waitForSelector('button:has-text("Change Password")', { timeout: 20000 }).catch(async () => console.log('RESET PAGE', rl.slice(0, 80), (await body(P)).slice(0, 600)));   /* the e-mail link opens a fresh page */
    for (const x of await P.$$('input[type=password]')) { if (await x.isVisible()) await x.fill(S.pw3); }
    await P.click('button:has-text("Change Password") >> nth=-1');
    ok(L + 'F8 the reset link → a new password → saved', !!(await until(() => ACC[S.email].pw === S.pw3)));
    await sleep(800); await logOut(P); await W.bidsLogin(P, S.email, S.pw3);
    await P.waitForSelector('[data-nav="jobs"]', { timeout: 30000 });
  }
  /* G. every button, every page */
  for (const v of ['jobs', 'myBids', 'myJobs', 'myWork', 'mySettings']) { await nav(P, v); await sweep(P, kind, v, async () => { if (await P.$('[data-nav="jobs"]')) await nav(P, v); else { await P.goto('https://bids.test/'); await P.waitForSelector('[data-nav]', { timeout: 30000 }); await nav(P, v); } }); }
  await nav(P, 'jobs'); await P.click('h3:has-text("Demo Clinic Repaint")'); await P.waitForSelector('text=Plans & Documents', { timeout: 20000 });
  await sweep(P, kind, 'the job page', async () => { if (!(await P.$('[data-bid-form="1"]'))) { await nav(P, 'jobs'); await P.click('h3:has-text("Demo Clinic Repaint")'); await P.waitForSelector('text=Plans & Documents', { timeout: 20000 }); } });
  if (kind === 'phone') { const w = await P.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); ok(L + 'G phone width: no sideways scroll', w <= 1, w); }
  const sub = mailTo(S.email).map(m => m.subject);
  ok(L + 'H portal-first: the sub got only the confirm, approved' + (kind === 'desktop' ? ' and the reset they asked for' : '') + ' e-mails', sub.every(s => /Confirm your e-mail|You are approved|Reset your GrayCo password/.test(s)), sub);
  await ctx.close();
}
try {
  await journey('phone', { email: 'bo@demobrush.test', company: 'Demo Brush Works LLC', name: 'Bo Demo', phone: '901-555-0178', pw: 'Demo-Pass-778', pw2: 'Demo-Pass-779' });
} catch (e) { ok('[phone] journey ran', false, String(e && e.stack || e).slice(0, 900)); }
try {
  await journey('desktop', { email: 'dee@demoroller.test', company: 'Demo Roller Co', name: 'Dee Demo', phone: '901-555-0179', pw: 'Roll-Pass-111', pw2: 'Roll-Pass-222', pw3: 'Roll-Pass-333' });
} catch (e) { ok('[desktop] journey ran', false, String(e && e.stack || e).slice(0, 900)); }
/* I. GrayCo staff on the bid site: every "are you sure?" is inline (deny, revoke, make public, delete job) — no browser pop-up */
try {
  putRow('users', 'u_pend', { id: 'u_pend', role: 'sub', approved: false, email: 'pend@demopend.test', name: 'Pat Demo', company: 'Demo Pending LLC', emailVerifiedAt: ago(2), createdAt: ago(3), trades: ['Paint'] }, { user_id: 'u_pend', email: 'pend@demopend.test' });
  putRow('jobs', 'j_priv', { id: 'j_priv', title: 'Demo Private Job', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(10), tradesSought: 'Paint', pmId: 'st_own', estimatorId: 'st_own', postedAt: ago(5), createdAt: ago(5) }, { job_id: 'j_priv' });
  const { ctx, p: A } = await newPage(browser, 'desktop', 'owner');
  await W.bidsLogin(A, OWN, 'Own-Pass-1'); await A.waitForSelector('[data-nav="pending"]', { timeout: 30000 });
  await A.click('[data-nav="pending"]'); await A.waitForSelector('[data-deny="u_pend"]', { timeout: 15000 });
  await A.click('[data-deny="u_pend"]');
  ok('[owner] I1 Deny asks inline ("Deny this request? Yes, deny · Cancel") — nothing removed yet', !!(await A.$('[data-ask-inline]')) && !!rowData('users/u_pend') && dialogs === 0);
  await A.click('[data-ask-no]'); await sleep(300);
  ok('[owner] I2 Cancel → the Deny button is back, the request kept', !!(await A.$('[data-deny="u_pend"]')));
  await A.click('[data-nav="subs"]'); await sleep(800);
  const rv = A.locator('main button').filter({ hasText: /^Revoke$/ }).first();
  if (await rv.count()) { await rv.click(); ok('[owner] I3 Revoke asks inline', !!(await A.$('[data-ask-inline]')) && dialogs === 0); await A.click('[data-ask-no]'); }
  await A.click('[data-nav="jobs"]'); await A.click('h3:has-text("Demo Private Job")'); await A.waitForSelector('[data-vis-toggle]', { timeout: 20000 });
  await A.click('[data-vis-toggle="public"]');
  ok('[owner] I4 Private → Public asks inline first (every approved sub will see it)', !!(await A.$('[data-vis-ask] [data-ask-yes]')) && rowData('jobs/j_priv').visibility === 'private' && dialogs === 0);
  await A.click('[data-vis-ask] [data-ask-yes]');
  ok('[owner] I5 … Yes → public on the server', !!(await until(() => rowData('jobs/j_priv') && rowData('jobs/j_priv').visibility === 'public')));
  await A.click('[data-job-del="1"]');
  ok('[owner] I6 Delete Job asks inline first', !!(await A.$('[data-ask-inline]')) && dialogs === 0);
  await A.click('[data-ask-yes]');
  ok('[owner] I7 … Yes → the job is deleted', !!(await until(() => !rowData('jobs/j_priv'))));
  await ctx.close();
} catch (e) { ok('[owner] inline confirms ran', false, String(e && e.stack || e).slice(0, 900)); }
ok('no page errors, no pop-ups (alert / confirm) anywhere', !errs.length && dialogs === 0, errs.slice(0, 12));
await browser.close();
const pass = R.filter(Boolean).length;
console.log('\n' + pass + ' / ' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
