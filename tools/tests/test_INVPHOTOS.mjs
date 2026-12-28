// test_INVPHOTOS.mjs <build-dir> [shots-dir] — patch INVPHOTOS (owner 12/28, photo of a paid invoice): "View job photos from invoice should open up GrayCo Photos,
// right now it opens up CompanyCam". Opens the invoice as the owner does, presses View Job Photos, and looks at what opens. Made-up data.
import { pathToFileURL } from 'url'; import path from 'path'; import fs from 'fs';
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || process.env.SHOTS || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 900) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
try {
  const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href), at = new Date().toISOString();
  const EM = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-sbiffle'); H.resetCloud();
  H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: EM, role: 'Admin', active: true }]);
  const own = { pm: 'Demo Owner', pmEmail: EM, assignedPM: 'Demo Owner' };   /* the harness account signs in as a PM: it is his job */
  H.cset('projects', [{ id: 'P1', name: 'Demo Attic', client: 'Pat Sample', address: '1 Demo St, Memphis, TN 38103', status: 'Active', type: 'Repair', ...own, ccProjectId: '501', ccamUrl: 'https://app.companycam.com/projects/501', companyCamUrl: 'https://app.companycam.com/projects/501', createdAt: at, updatedAt: at },
    { id: 'P2', name: 'Demo Porch', client: 'Lee Sample', address: '2 Demo St, Memphis, TN 38103', status: 'Active', type: 'Repair', ...own, createdAt: at, updatedAt: at },
    { id: 'P3', name: 'Demo No Photos', client: 'Kim Sample', address: '3 Demo St, Memphis, TN 38103', status: 'Active', type: 'Repair', ...own, createdAt: at, updatedAt: at }]);
  H.cset('gc_photos', ['P1', 'P1', 'P2'].map((j, i) => ({ id: 'ph' + i, jobId: j, ref: 'sb:crm-files/demo' + i + '.jpg', thumbRef: 'sb:crm-files/demo_t' + i + '.jpg', tag: 'After', at, addedAt: at, updatedAt: at, by: 'Demo Owner' })));
  H.cset('invs', ['P1', 'P2', 'P3'].map((p, i) => ({ id: 'I' + (i + 1), pid: p, amt: 100, status: 'Paid', date: at.slice(0, 10), paidDate: at.slice(0, 10), drawType: 'Final Payment', createdAt: at, updatedAt: at })));
  const c = await H.computer('Desk', { build: BUILD }); await H.signIn(c, EM, 45000);
  for (let i = 0, last = -1; i < 12; i++) { const o = await c.ev(() => performance.timeOrigin).catch(() => -2); if (o === last && o > 0) break; last = o; await sleep(2500); }
  await H.waitFor(c, () => !!window._gcViewInvoicePDF && !!window._gcPhotos && ((window._crm || {}).projects || []).length === 3 && ((window._crm || {}).invoices || []).length === 3, null, 60000); await sleep(3000);
  await c.ev(() => [...document.body.children].forEach(x => { if (/^\W*WRONG SITE/.test(x.innerText || '')) x.remove(); }));
  const ctx = c.page().context(), out = []; ctx.on('request', r => { if (/companycam\.com\/(projects|$)/.test(r.url()) && r.isNavigationRequest()) out.push(r.url()); });
  const inv = async (id, pid) => { const [p] = await Promise.all([ctx.waitForEvent('page', { timeout: 20000 }), c.ev(a => { window._gcViewInvoicePDF(a[0], a[1]); }, [id, pid])]); await sleep(2500); return p; };
  const photos = () => c.ev(() => { const o = document.getElementById('gcuOv'), S = window._gcPhotos.state || {}; return { open: !!o && o.getBoundingClientRect().height > 200, screen: S.screen, job: S.jobId, text: o ? o.innerText.slice(0, 200) : '' }; });
  const p = await inv('I1', 'P1'), b = p.locator('a.act-cc'); ok(await b.count() === 1 && /View Job Photos/.test(await b.innerText()), 'the invoice has one View Job Photos button');
  ok(!/companycam/i.test(await p.content()), 'nothing on the invoice points to CompanyCam');
  if (SHOTS) { await b.scrollIntoViewIfNeeded(); await p.screenshot({ path: SHOTS + '/invoice.png' }); }
  const tabs = ctx.pages().length; await b.click(); await sleep(4000); const s1 = await photos();
  ok(s1.open && s1.screen === 'job' && s1.job === 'P1' && /Demo Attic/.test(s1.text) && !/Not one of your jobs/.test(s1.text), 'pressed: this job opens in GrayCo Photos, in the CRM that is open', s1);
  ok(ctx.pages().length === tabs && !out.length, 'no extra tab and no CompanyCam', [tabs, ctx.pages().length, out]); if (SHOTS) await c.page().screenshot({ path: SHOTS + '/photos.png' });
  ok(/^https?:/.test(await c.ev(() => location.href)) && await c.ev(() => !!window._crm && window._crm.projects.length === 3), 'the CRM behind it is still loaded'); await p.close(); await c.ev(() => window._gcPhotos.close()); await sleep(800);
  const p2 = await inv('I2', 'P2'); await p2.locator('a.act-cc').click(); await sleep(3000); const s2 = await photos(); ok(s2.open && s2.job === 'P2', 'a job with only GrayCo photos has the button too, and opens its own photos', s2); await p2.close(); await c.ev(() => window._gcPhotos.close());
  const p3 = await inv('I3', 'P3'); ok(await p3.locator('a.act-cc').count() === 0, 'no photos on the job: no button'); await p3.close();
  /* a computer that blocks pop-ups: the invoice is shown inside the CRM; pressed there, the photos open and the invoice closes */
  const t0 = await c.ev(() => performance.timeOrigin);
  const v = await c.ev(async () => {
    const wo = window.open, had = new Set(document.querySelectorAll('iframe')); window.open = () => null; try { window._gcViewInvoicePDF('I1', 'P1'); } finally { window.open = wo; }
    const f = [...document.querySelectorAll('iframe')].find(x => !had.has(x)); if (!f) return { shown: false };
    await new Promise(r => setTimeout(r, 600)); const a = f.isConnected && f.contentDocument && f.contentDocument.querySelector('a.act-cc'); if (!a) return { shown: true, link: false, on: f.isConnected };
    a.click(); await new Promise(r => setTimeout(r, 800)); return { shown: true, link: true, closed: !f.isConnected };
  });
  ok(v.shown && v.link, 'pop-ups blocked: the invoice is shown in the CRM', v); await sleep(2500); const s4 = await photos();
  ok(v.closed && s4.open && s4.job === 'P1', 'pressed there: the job opens in GrayCo Photos and the invoice closes', [v, s4, await c.ev(() => performance.timeOrigin) === t0]); await c.ev(() => window._gcPhotos.close());
  const file = await c.ev(() => { window.__gcInvoiceReturnHTML = true; let h = ''; try { h = window._gcViewInvoicePDF('I1', 'P1') || window.__gcInvoiceLastHTML; } finally { window.__gcInvoiceReturnHTML = false; } return h; });
  const link = (file.match(/<a class="act-btn act-cc"[^>]*href="([^"]*)"/) || [])[1]; ok(link === 'https://portal.grayco-cs.com/' && !/companycam|app=photos|_gcInvPhotos/i.test(file), 'the copy for a customer points to their portal only', link);
  /* the CRM tab was closed: the button opens the CRM on this job's photos */
  const href = await c.ev(() => { const d = new DOMParser().parseFromString(window._gcInvPhotosLink('<div class="actions"></div>', { id: 'P1' }, {}, false), 'text/html'); return d.querySelector('a.act-cc').getAttribute('href'); });
  { const er = (c.errs || []).filter(x => !/^Failed to fetch$/.test(String(x))); ok(!er.length, 'no page errors', er.slice(0, 3)); }   /* 'Failed to fetch' = a request the test's made-up cloud does not answer; the same on the version before */
  await c.page().goto(href, { waitUntil: 'domcontentloaded' }).catch(() => {}); await H.waitFor(c, () => !!window._gcPhotos && (window._gcPhotos.state || {}).jobId === 'P1' && !!document.getElementById('gcuOv'), null, 90000).catch(() => {}); const s5 = await photos().catch(e => String(e)); ok(s5.open && s5.job === 'P1', 'with the CRM closed: the link opens the CRM on this job\'s photos', s5); await c.close();
} catch (e) { fail++; console.log('  ✗ FAIL stopped: ' + (e && e.stack || e)); }
console.log(`INVPHOTOS: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
