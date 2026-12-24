// test_PLANMARK_ui.mjs <build-dir> — patch PLANMARK: the doors to the plan viewer, in a real browser on a phone (made-up people and plans).
// What an invited sub does: portal.grayco-cs.com → 📋 Jobs to bid → the job → ⬇ and 📐 Measure & mark up on a plan → draws → closes.
// Then bids.grayco-cs.com → the same job → 📐 → the same marks are there. And on their own job (Plans & documents): ⬇ and 📐.
// The REAL portal.html / portal-app.js, the BUILT bid site and the real functions on qaa_world's store.
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url), W = await import('./qaa_world.mjs'), { DB, ACC, STORE, putRow, rowsOf } = W, BUILD = path.resolve(process.argv[2] || '.');
const SHOTS = process.env.SHOTS || path.join(BUILD, '..', 'shots'); if (process.env.SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
process.env.BIDS_URL = 'https://bids.test'; process.env.PORTAL_MAIL_OFF = '1'; W.install();
const T = { gc_portal_session: [], gc_sub_link: [] }, f0 = globalThis.fetch;
globalThis.fetch = async (u, o) => { const x = new URL(String(u)), t = /^\/rest\/v1\/(gc_portal_session|gc_sub_link)$/.exec(x.pathname); if (!t || ((o || {}).method || 'GET') !== 'GET') return f0(u, o);
  const rows = T[t[1]].filter(r => [...x.searchParams].every(([k, v]) => !(k in r) || !v.startsWith('eq.') || String(r[k]) === v.slice(3))); return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(rows)), text: async () => JSON.stringify(rows) }; };
const F = W.fns(BUILD), PA = require(path.join(BUILD, 'netlify/functions/portal-access.js')), PL = require(path.join(BUILD, 'vendor/pdf-lib-1.17.1.min.js'));
const sheet = async t => { const d = await PL.PDFDocument.create(), p = d.addPage([2592, 1728]), f = await d.embedFont(PL.StandardFonts.Helvetica); p.drawText(t + '  SCALE: 1/4" = 1\'-0"', { x: 80, y: 80, size: 30, font: f }); p.drawRectangle({ x: 400, y: 400, width: 720, height: 360, borderWidth: 4, borderColor: PL.rgb(0, 0, 0) }); return Buffer.from(await d.save()); };
const A = 'dan@demodrywall.test', J = 'j_pine', REF = 'staff/plans/' + J + '/aa-A-101.pdf', NAME = 'A-101 Floor Plan.pdf', H1 = 'a'.repeat(64);
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('vendors', []); W.H.cset('users', []);
W.H.cset('subs', [{ id: 'csA', company: 'Demo Drywall', contact: 'Dan Demo', email: A, isSub: true, trade: 'Drywall' }]);
W.H.cset('projects', [{ id: 'P1', name: 'Harbor Store', status: 'Active', subs: [{ id: 'csA', subId: 'csA', name: 'Demo Drywall', trade: 'Drywall' }] }]);
W.H.cset('projectDocs', [{ id: 'd1', pid: 'P1', cat: 'Plans/Drawings', name: 'A-201 Elevations.pdf', type: 'application/pdf', ref: 'sb:crm-files/' + H1 + '.pdf' }]); STORE.set('crm-files/' + H1 + '.pdf', await sheet('ELEVATIONS')); STORE.set('subportal-files/' + REF, await sheet('FLOOR PLAN'));
putRow('users', 'u_a', { id: 'u_a', role: 'sub', approved: true, email: A, name: 'Dan Demo', company: 'Demo Drywall', authUserId: 'auth-u_a', emailVerifiedAt: '2026-01-01T00:00:00Z', trades: ['Drywall'] }, { user_id: 'u_a', email: A }); ACC[A] = { pw: 'demo-pass-1', id: 'auth-u_a' };
putRow('jobs', J, { id: J, title: 'Pinecrest Clinic', status: 'open', visibility: 'private', draft: false, bidDueDate: '2099-01-10', tradesSought: 'Drywall', postedAt: '2026-12-01T00:00:00Z', plans: [{ name: NAME, type: 'application/pdf', size: 900 }] }, { job_id: J });
putRow('plans', J, { items: [{ name: NAME, size: 900, type: 'application/pdf', fileRef: REF, category: 'Plans' }] }, { job_id: J }); putRow('invites', 'i1', { id: 'i1', jobId: J, email: A }, { job_id: J, email: A });
const SESS = 'S'.repeat(43); T.gc_portal_session.push({ id: crypto.createHash('sha256').update(SESS).digest('hex'), kind: 'partner', sub_id: 'csA', links: ['s'.repeat(43)], revoked: false, expires_at: new Date(Date.now() + 864e5).toISOString(), last_seen_at: new Date().toISOString() }); T.gc_sub_link.push({ token: 's'.repeat(43), sub_id: 'csA', revoked: false });

const { chromium } = require('playwright'), b = await chromium.launch(), errs = []; const ctx = await W.bidsCtx(b, BUILD, F, 'phone'); let ip = 0;
await ctx.route(u => new URL(u).host === 'portal.test', async r => { const q = r.request(), u = new URL(q.url());
  if (u.pathname === '/.netlify/functions/portal-access') { const x = await PA.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://portal.test', 'x-nf-client-connection-ip': '10.9.1.' + (++ip % 250) }, q.headers()), body: q.postData() || '' }); return r.fulfill({ status: x.statusCode, contentType: 'application/json', body: x.body }); }
  if (/functions/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  const f = path.join(BUILD, u.pathname === '/' ? 'portal.html' : decodeURIComponent(u.pathname)); return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
ctx.on('page', p => { p.on('pageerror', e => errs.push(String(e.message).slice(0, 200))); p.on('dialog', d => { errs.push('dialog ' + d.message()); d.dismiss().catch(() => {}); }); });
const shot = (p, n) => process.env.SHOTS ? p.screenshot({ path: path.join(SHOTS, n + '.png') }) : null, items = u => (rowsOf('takeoffs').find(x => x.user_id === u) || { data: { items: [] } }).data.items;
const big = l => l.evaluate(e => { const r = e.getBoundingClientRect(); return r.width >= 40 && r.height >= 34 && r.right <= 391; });
/* on the plan: ✏️ Mark up → the pen → one line */
const draw = async p => { await p.waitForFunction(() => { const c = document.querySelector('[data-pm-viewport] canvas'); return c && c.width > 100 && document.querySelector('[data-pm-modebtn="mark"]'); }, null, { timeout: 40000 }); await p.waitForTimeout(600); await p.tap('[data-pm-modebtn="mark"]');
  const v = await p.evaluate(() => { const r = document.querySelector('[data-pm-viewport] canvas').getBoundingClientRect(); return [r.x + r.width * .3, r.y + r.height * .5, r.width * .3]; }), cd = await ctx.newCDPSession(p), t = (type, a) => cd.send('Input.dispatchTouchEvent', { type, touchPoints: a ? [{ x: a[0], y: a[1], id: 1 }] : [] });
  await t('touchStart', [v[0], v[1]]); for (let i = 1; i < 9; i++) await t('touchMove', [v[0] + v[2] * i / 8, v[1] + i]); await t('touchEnd'); await p.waitForFunction(() => /^saved$/.test((document.querySelector('[data-pm-save]') || document.body).getAttribute('data-pm-save') || ''), null, { timeout: 15000 }); };
try {
  let p = await ctx.newPage(); await p.addInitScript(s => { try { if (location.host === 'portal.test') { localStorage.setItem('gc_portal_s', s); localStorage.setItem('gc_lang', 'en'); } } catch (e) {} }, SESS); await p.goto('https://portal.test/');
  await p.waitForFunction(() => window.GCPartner && window.GCPartner._state && window.GCPartner._state().home, null, { timeout: 30000 }); await p.click('#tabs button[data-tab="bids"]'); await p.waitForSelector('#main .card.bids', { timeout: 15000 });
  await p.locator('[data-bidjob="' + J + '"] button:has-text("Open")').first().tap(); await p.waitForSelector('[data-bidplans] [data-measure]', { timeout: 15000 }); await p.locator('[data-bidplans]').scrollIntoViewIfNeeded();
  ok('portal, 📋 Jobs to bid: the plan has Open, ⬇ and 📐 Measure & mark up', await p.locator('[data-bidplans] [data-pfile]').count() === 2 && /📐 Measure & mark up/.test(await p.textContent('[data-bidplans] [data-measure]')), await p.textContent('[data-bidplans]'));
  ok('… big enough for a thumb, nothing off the screen', await big(p.locator('[data-bidplans] [data-measure]')) && await p.evaluate(() => document.documentElement.scrollWidth <= 391)); await shot(p, 'B_portal_phone_bidjob');
  let [v] = await Promise.all([ctx.waitForEvent('page'), p.tap('[data-bidplans] [data-measure]')]); await draw(v); ok('one tap opens the plan with no second sign-in; the line drawn is saved', items('u_a').length === 1 && items('u_a')[0].type === 'pen', rowsOf('takeoffs')); await shot(v, 'B_portal_phone_mark'); await v.close();
  await p.close();

  /* the bid site, their own sign-in */
  p = await ctx.newPage(); await p.goto('https://bids.test/'); await W.bidsLogin(p, A, 'demo-pass-1'); await p.waitForFunction(() => /Pinecrest Clinic/.test(document.body.innerText), null, { timeout: 30000 }); await p.locator('text=Pinecrest Clinic').first().click();
  const mb = p.locator('[data-plan-measure]').first(); await mb.waitFor({ timeout: 20000 }); await mb.scrollIntoViewIfNeeded(); ok('bid site: the same button on the plan', /Measure & mark up/.test(await mb.textContent()), await mb.textContent()); await shot(p, 'B_bids_phone_job'); await mb.tap();
  await p.waitForSelector('.gcpm-svg [data-pm-item]', { state: 'attached', timeout: 40000 }); ok('the line drawn from the portal is there', await p.locator('.gcpm-svg [data-pm-item]').count() >= 1); await draw(p); ok('a second one is added to the same marks', items('u_a').length === 2, items('u_a')); await shot(p, 'B_bids_phone_mark'); await p.close();

  /* their own job in the portal */
  p = await ctx.newPage(); await p.addInitScript(s => { try { localStorage.setItem('gc_portal_s', s); } catch (e) {} }, SESS); await p.goto('https://portal.test/'); await p.waitForFunction(() => window.GCPartner && window.GCPartner._state && window.GCPartner._state().home, null, { timeout: 30000 });
  await p.click('#tabs button[data-tab="home"]'); const jb = p.locator('[data-myjob-open="P1"], [data-job="P1"]').first(); const open = await jb.waitFor({ timeout: 12000 }).then(() => jb.tap()).then(() => true, () => false);
  await p.waitForSelector('[data-subdoc-save]', { timeout: 20000 }).catch(() => {}); const dc = p.locator('[data-subdoc-save]').first(); ok('their job: Plans & documents has ⬇ and 📐 too', open && await p.locator('[data-subdoc-save]').count() === 1 && await p.locator('[data-measure="A-201 Elevations.pdf"]').count() === 1, (await p.textContent('#main')).slice(0, 500));
  await dc.scrollIntoViewIfNeeded(); await shot(p, 'B_portal_phone_docs'); await p.evaluate(() => { window.__c = []; document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[data-docsave]'); if (a) { window.__c.push(a.href); e.preventDefault(); } }, true); }); await dc.tap(); await p.waitForFunction(() => window.__c.length, null, { timeout: 8000 }).catch(() => {});
  const h = await p.evaluate(() => window.__c[0] || ''); ok('⬇ saves the file under its own name', /download=A-201%20Elevations\.pdf/.test(h), h);
  [v] = await Promise.all([ctx.waitForEvent('page'), p.tap('[data-measure="A-201 Elevations.pdf"]')]); await draw(v); ok('📐 on it: marked and saved', items('crm.csA').length === 1, rowsOf('takeoffs').map(x => x.user_id)); await v.close();
  ok('no page errors, no pop-up boxes', !errs.length, errs);
} catch (e) { ok('ran to the end', false, String(e && e.stack).slice(0, 600)); for (const q of ctx.pages()) if (process.env.SHOTS) await shot(q, 'err_' + ctx.pages().indexOf(q)).catch(() => {}); }
await b.close(); console.log((R.every(Boolean) ? 'ALL PASS ' : 'FAILED ' + R.filter(x => !x).length + ' of ') + R.length); process.exit(R.every(Boolean) ? 0 : 1);
