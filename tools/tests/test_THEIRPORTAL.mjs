// test_THEIRPORTAL.mjs <build-dir> — patch THEIRPORTAL (owner 12/23: a GC "sent us a portal link for their job that we won under them, we need a
// spot where we can add that portal link … only for GCs" + "some commercial customers have portal links for their pay apps too … no residential
// has that, TPAs have their own links too sometimes and their own requirements"). Made-up data only.
//   A. an admin on a computer: the GC job has the button; pastes the link the way it comes in an e-mail, types what they require, saves; it is on the
//      job for good; it opens in a new tab. The next job of that GC offers the same link. Commercial and TPA jobs: under ⋯ More. A house: nothing.
//   B. the PM on a phone: the saved link is a tile on the job, and opens the same page.   C. an APM sees nothing of it.
import { pathToFileURL } from 'url'; import fs from 'fs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const build = process.argv[2] || '.', SH = process.env.GC_SHOTS || ''; let bad = 0, n = 0;
const ok = (c, m, i) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 700))); };
const acct = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id), ADMIN = acct('u-wesley'), PM = acct('u-pm'), APM = acct('u-sbiffle');
H.resetCloud();
H.cset('users', [{ id: 'U1', name: 'Owner Demo', email: ADMIN, role: 'Admin', active: true, payType: 'owner' }, { id: 'U3', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }, { id: 'U4', name: 'Demo Apm', email: APM, role: 'Assistant Project Manager', active: true }]);
const J = (id, name, x) => Object.assign({ id, name, client: 'Demo Client', address: '1 Demo Rd', pm: 'Demo PM', pmEmail: PM, apm: 'Demo Apm', apmEmail: APM, status: 'Active', stage: 'In Progress', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' }, x);
H.cset('projects', [J('PG1', 'Demo Clinic Buildout', { client: 'Sample Builders LLC', gc: 'Sample Builders LLC', gcJob: true, type: 'Commercial' }), J('PG2', 'Demo School Drywall', { client: 'Sample Builders', gc: 'Sample Builders', gcJob: true, type: 'Commercial' }),
  J('PC1', 'Demo Car Lot Repairs', { client: 'Sample Rentals', isCommercial: true, gcJob: false, type: 'Commercial' }), J('PT1', 'Demo Water Loss', { tpa: 'Contractor Connection', isInsurance: true, claimNumber: 'DEMO-123456', type: 'Insurance' }), J('PR1', 'Demo Bath Remodel', { type: 'Residential', jobType: 'Bathroom Remodel' })]);
H.cset('estimates', []); H.cset('subs', []); H.cset('projectDocs', []); H.onFn('bid-hub', () => ({ ok: true, jobs: [], subs: [], bids: [] })); H.onFn('portal-access', () => ({ ok: true, account: false }));
const shot = async (c, x) => { if (SH) { fs.mkdirSync(SH, { recursive: true }); await c.page().screenshot({ path: SH + '/their_' + x + '.png' }); } };
const goJob = async (c, id) => { await c.ev(i => window._navToJob(i), id); await H.waitFor(c, i => { const o = window._gcOpenProject; return o && o.id === i && document.querySelector('main [data-jmk=more]') ? 1 : 0; }, id, 20000); await H.sleep(2200); };
const head = c => c.ev(() => { const b = document.getElementById('gctp-head'); return b ? { t: b.textContent, seen: !!b.getClientRects().length } : null; });
const more = async c => { await c.ev(() => document.querySelector('main [data-jmk=more]').click()); await H.sleep(250); const l = await c.ev(() => [...document.querySelectorAll('#gc-jobmore button')].map(b => b.textContent.trim())); await c.page().keyboard.press('Escape'); return l; };
const tapMore = async c => { await c.page().click('main [data-jmk=more]'); await H.sleep(250); await c.page().locator('#gc-jobmore button', { hasText: /GC portal/ }).first().click(); await H.waitFor(c, () => document.querySelector('.gctp') ? 1 : 0, null, 5000); };
const cloud = id => (H.cget ? H.cget('projects') : []).find(p => p.id === id) || {};

console.log('A. an admin on a computer');
const a = await H.computer('tp-admin', { build }); await H.signIn(a, ADMIN, 9000); await H.waitFor(a, () => (window._crm && window._crm.projects || []).length >= 5 && window._gcTheirPortal ? 1 : 0, null, 60000);
await a.ev(() => { const st = document.createElement('style'); st.textContent = '#gcn-card{display:none!important}'; document.head.appendChild(st); });
await goJob(a, 'PG1'); let h = await head(a), ml = await more(a); ok(!(h && h.seen) && /Add GC portal/.test(ml[0] || ''), 'a job won under a GC: "Add GC portal" is the first thing under More, not beside the main buttons', [h, ml.slice(0, 3)]); await shot(a, 'add');
await tapMore(a); await a.page().fill('.gctp [data-gctp=url]', 'not a link at all'); await a.page().click('.gctp [data-gctp=save]'); ok(/whole link/.test(await a.ev(() => document.querySelector('.gctp [data-gctp=msg]').textContent)), 'words that are not a link are not saved');
await a.page().fill('.gctp [data-gctp=url]', 'Here is your link: https://portal.samplebuilders.test.com/jobs/77?k=abc.'); await a.page().fill('.gctp [data-gctp=req]', 'Pay app by the 20th\nPhotos every Friday'); await shot(a, 'form');
await a.page().mouse.click(5, 400); ok(await a.ev(() => !!document.querySelector('.gctp')), 'a tap outside does not lose what was typed');
await a.page().click('.gctp [data-gctp=save]'); ok(await H.waitFor(a, () => document.querySelector('.gctp a[data-gctp=go]') ? 1 : 0, null, 15000), 'saved: it shows Open their portal');
const go = await a.ev(() => { const x = document.querySelector('.gctp a[data-gctp=go]'); return x && { h: x.href, t: x.target, r: x.rel, q: (document.querySelector('.gctp .req') || {}).textContent }; }); ok(go && go.h === 'https://portal.samplebuilders.test.com/jobs/77?k=abc' && go.t === '_blank' && /noopener/.test(go.r) && /20th\nPhotos/.test(go.q), 'the link is the one in the e-mail, opens in a new tab, and what they require is under it', go); await shot(a, 'saved');
await a.page().click('.gctp-ov', { position: { x: 5, y: 5 } }); ok(await a.ev(() => !document.querySelector('.gctp')), 'a tap outside closes it'); ml = await more(a); ok(/GC portal/.test(ml[0] || '') && !/Add/.test(ml[0]), 'under More it now says "GC portal"', ml.slice(0, 3)); await a.ev(() => document.querySelector('main [data-jmk=more]').click()); await H.sleep(300); await shot(a, 'more'); await a.page().keyboard.press('Escape');
let up = false; for (let i = 0; i < 40 && !up; i++) { up = /samplebuilders/.test(JSON.stringify(cloud('PG1').theirPortal || '')); if (!up) await H.sleep(500); } ok(up, 'it reached the company\'s copy', cloud('PG1').theirPortal);
await tapMore(a); ok(await a.ev(() => /samplebuilders/.test((document.querySelector('.gctp a[data-gctp=go]') || {}).href || '')), 'More → GC portal shows the link, one click opens it'); await shot(a, 'link'); await a.page().keyboard.press('Escape');
await goJob(a, 'PG2'); await tapMore(a); ok(await a.ev(() => /Demo Clinic/.test((document.querySelector('.gctp [data-gctp=use]') || {}).textContent || '')), 'another job of the same GC offers that link'); await a.page().click('.gctp [data-gctp=use]'); ok(/samplebuilders/.test(await a.ev(() => document.querySelector('.gctp [data-gctp=url]').value)), 'one press fills it in'); await a.page().click('.gctp [data-gctp=x]');
await goJob(a, 'PC1'); ok((await more(a)).some(t => /Add Pay app portal/.test(t)) && !((await head(a)) || {}).seen, 'a commercial customer\'s job: under More');
await goJob(a, 'PT1'); ok((await more(a)).some(t => /Add TPA portal/.test(t)), 'a TPA job: under More');
await goJob(a, 'PR1'); ok(!(await head(a)) && !(await more(a)).some(t => /(GC|Pay app|TPA|Their) portal/.test(t)), 'a house: nowhere'); ok(!(a.errs || []).filter(e => !/ResizeObserver/.test(e)).length, 'no page errors', a.errs); await a.ctx.close().catch(() => {});

for (const [nm, w, sees] of [['PM', PM, true], ['APM', APM, false]]) {
  console.log((sees ? 'B' : 'C') + '. the ' + nm + ' on a phone'); const p = await H.computer('tp-' + nm, { build, mobile: true }); await H.signIn(p, w, 9000); await H.waitFor(p, () => (window._crm && window._crm.projects || []).length >= 1 && window._gcJobDashboard && window._gcTheirPortal ? 1 : 0, null, 60000); await H.sleep(1500);
  await p.ev(() => window._gcJobDashboard('PG1')); await H.sleep(2500); const t = await p.ev(() => { const b = document.querySelector('#_gcJobDash [data-gctp-open]') || document.querySelector('#_gcJobDash [data-fp=their]'); return b ? { t: b.textContent, seen: !!b.getClientRects().length } : null; });
  if (!sees) { ok(!t, 'nothing of it on the APM\'s phone', t); await p.ctx.close().catch(() => {}); continue; }
  ok(t && !t.seen, 'on the phone it is not among the main buttons', t); await p.page().locator('#_gcJobDash [data-fs-j=more]').tap(); await H.sleep(700);
  ok(await p.ev(() => { const b = document.querySelector('#_gcJobDash [data-gctp-open]'), g = document.querySelector('#_gcJobDash .gcfp-grid'); return !!b && b.getClientRects().length > 0 && /GC portal/.test(b.textContent) && (!g || b.getBoundingClientRect().top < g.getBoundingClientRect().top + 5); }), 'it is the first thing under More for this job'); await p.page().locator('#_gcJobDash [data-gctp-open]').scrollIntoViewIfNeeded().catch(() => {}); await shot(p, 'phone'); await p.page().locator('#_gcJobDash [data-gctp-open]').tap().catch(() => {}); await H.sleep(500);
  ok(await p.ev(() => /samplebuilders/.test((document.querySelector('.gctp a[data-gctp=go]') || {}).href || '')), 'a tap opens it'); await shot(p, 'phone_open');
  await p.ev(() => { document.querySelector('.gctp [data-gctp=x]').click(); window._gcJobDashboard('PR1'); }); await H.sleep(2000); ok(!(await p.ev(() => !!document.querySelector('#_gcJobDash [data-fp=their], #_gcJobDash [data-gctp-open]'))), 'a house on the phone: nothing'); await p.ctx.close().catch(() => {});
}
console.log(bad ? 'THEIRPORTAL ' + (n - bad) + '/' + n + ' — ' + bad + ' FAILED' : 'THEIRPORTAL ALL ' + n + ' PASSED'); process.exit(bad ? 1 : 0);
