/* patch CCMINE (owner 12/23: "company cam isnt tranfering some of biffles jobs"), the PM on a phone: GrayCo Photos lists the PM's own waiting
   CompanyCam project; typing nothing is refused in words; the phone typed → it is saved and the row leaves. Made-up data. */
import { pathToFileURL } from 'url'; import fs from 'fs';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href), SH = process.env.GC_SHOTS || '';
let bad = 0; const ok = (c, m, i) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ FAIL ') + m + (c || i === undefined ? '' : '  ' + JSON.stringify(i).slice(0, 600))); };
const PM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm'), at = new Date().toISOString(); H.resetCloud();
H.cset('users', [{ id: 'u-pm', name: 'Demo PM', email: PM, role: 'Project Manager', active: true }]); H.cset('projects', [{ id: 'P1', name: 'Demo Job', client: 'Demo A', clientPhone: '9015550111', address: '1 Demo St', pm: 'Demo PM', status: 'active', createdAt: at }]); H.cset('leads', []); H.cset('invs', []);
const REV = []; H.onFn('companycam-webhook', ({ query, body }) => { if (query.proxy === 'review') { REV.push(body); return { ok: true }; } return query.proxy === 'sync' ? { ok: true, mine: true, review: [{ cc: '8101', kind: 'contact', name: 'Demo Porch', address: '11 Zedd Ln, Memphis, TN', creator: 'Stan Demo', crm: 'Demo PM', created: '2026-12-02', why: 'no phone' }] } : { ok: true }; });
const c = await H.computer('ccmine', { build: process.argv[2] || '.', phone: true, mobile: true }), pg = c.page();
try {
  ok(await H.signIn(c, PM, 9000), 'the PM signs in'); await pg.setViewportSize({ width: 390, height: 844 });
  await H.waitFor(c, () => window._setView && window._gcRP && /project manager/i.test(window._gcRP.role()) && (window._crm.projects || []).length ? 1 : 0, null, 40000);
  await c.ev(() => window._setView('allphotos')); const row = await H.waitFor(c, () => { const r = document.querySelector('[data-ccm="contact"]'); return r ? document.getElementById('pv-link').innerText : 0; }, null, 25000);
  ok(row && /Your CompanyCam projects not in the CRM yet/.test(row) && /Demo Porch/.test(row) && /phone or e-mail/.test(row), 'the PM sees the waiting project on GrayCo Photos and what it needs', row);
  if (SH && row) { await c.ev(() => document.getElementById('pv-link').scrollIntoView({ block: 'center' })); fs.mkdirSync(SH, { recursive: true }); await pg.screenshot({ path: SH + '/ccmine_phone.png' }); }
  ok(await c.ev(() => document.documentElement.scrollWidth - innerWidth < 3 && !document.querySelector('[data-ccm="contact"] [data-a="lkmake"]')), 'it fits the phone; no button that does nothing');
  await pg.click('[data-a="lkcontact"]'); await new Promise(r => setTimeout(r, 400)); ok(!REV.length && await pg.isVisible('[data-ccm="contact"]'), 'nothing typed: nothing sent, the row stays');
  await pg.fill('[data-lkph]', '901-555-0142'); await pg.click('[data-a="lkcontact"]'); await H.waitFor(c, () => document.querySelector('[data-ccm="contact"]') ? 0 : 1, null, 8000);
  ok(REV.length === 1 && REV[0].act === 'contact' && REV[0].phone === '901-555-0142' && REV[0].cc === '8101' && /Saved\. It is a job within 15 minutes/.test(await c.ev(() => document.body.innerText)), 'the phone is saved and it says what happens next', REV);
  ok(!(c.errs || []).filter(e => !/ResizeObserver/.test(e)).length, 'no page errors', c.errs);
} catch (e) { ok(false, 'ran to the end', String(e && e.stack).slice(0, 700)); }
console.log('CCMINE: ' + (bad ? bad + ' failed' : 'all passed')); process.exit(bad ? 1 : 0);
