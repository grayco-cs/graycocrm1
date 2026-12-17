// test_POSTJOBFILES.mjs [build-dir] — patch PORTALDOCS3: 📄 Post job files — every job file into its home, automatic when certain,
// one question when not, the Field tile (phone, 📷 scan mocked with a file input), offline → online, ↩ Undo, never the wrong audience.
// Offline: custportal_world.mjs fakes Supabase / Resend; the REAL doc-post.js (+ _lib/docpost.js, _lib/subsign.js); the CRM block from
// index.html in Playwright, its function calls routed to the handlers in this process. Made-up PDFs only.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const S = W.S, PM = { authorization: 'Bearer good-pm' };
W.seedSample({ photos: 5, crmDocs: false }); W.resetCaches(); W.setAt('2026-12-02T18:00:00Z');
{ const f0 = globalThis.fetch; globalThis.fetch = async function(u, o){ const url = String(u && u.url || u), m = /\/storage\/v1\/object\/crm-files\/([^?]+)$/.exec(url);
  if (m && (!o || !o.method || o.method === 'GET') && W.FILES[m[1]]) { const b = W.FILES[m[1]].bytes; return { ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), json: async () => ({}), text: async () => '' }; }
  return f0.apply(this, arguments); }; }
const jobs = W.get('projects');
jobs.push({ id: 'PTWIN', name: 'Twin Address — Deck', client: 'Twin Owner', address: '123 Sample St, Germantown, TN 38138', autoPO: 'T7007', pm: S.pm.name, status: 'active', subs: [] });
jobs[0].subs.push({ id: 'PS2', subId: 'SUB2', name: 'Juan Drywall LLC', trade: 'Drywall' });
W.put('projects', jobs);
W.put('subs', [{ id: 'SUB1', name: S.sub, email: 'rory@ridgeline.test' }, { id: 'SUB2', name: 'Juan Drywall LLC', contact: 'Juan Perez', email: 'juan@drywall.test' }]);
const b64 = (t, l) => W.pdfOf(t, l).toString('base64');
const FILES = {
  lien: b64('Conditional Waiver and Release on Progress Payment', ['Claimant: Juan Drywall LLC', 'PO S1001', 'Amount of this payment: $4,200.00']),
  permit: b64('City of Memphis Building Permit No. 22-1234', ['PO S1001', 'Property address: 123 Sample St, Memphis, TN 38103']),
  subinv: b64('INVOICE # 5521', ['Bill from: Juan Drywall LLC', 'Bill to: GrayCo Construction Services', 'PO S1001', 'Total amount: $1,200.00']),   /* DOCUNIFY (196bbf6): the made-up PDFs all carry a GrayCo heading (pdfOf), so a sub's invoice says who it bills, as a real one does — else it reads as GrayCo's own invoice */
  receipt: b64('Home Depot Receipt', ['PO S1001', 'Subtotal 45.00', 'Tax 4.05', 'Total $49.05']),
  plans: b64('Kitchen plan set sheet A-1 drawings', ['PO S1001', 'Floor plans']),
  amb: b64('Unconditional Waiver and Release on Final Payment', ['Claimant: Juan Drywall LLC', 'Project address: 123 Sample St']),
  contract: b64('Construction Contract', ['Owner / Customer: Sample Customer', 'PO S1001', 'Contract amount: $48,250.00'])
};
let chromium = null; try { chromium = require(W.PW).chromium; } catch (e) {}
if (!chromium) { ok(false, 'Playwright is available'); console.log('POSTJOBFILES: ' + pass + ' passed, ' + fail + ' failed'); process.exit(1); }
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const cut = id => { const i = html.indexOf('<script id="' + id + '">'); return html.slice(i, html.indexOf('</script>', i)).replace(/^<script[^>]*>/, ''); };
const core = fs.readFileSync(path.join(build, 'docver-core.js'), 'utf8');
const browser = await chromium.launch();
async function newPage(phone){
  const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
  const calls = [];
  await page.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith('/.netlify/functions/')) {
      const name = u.pathname.split('/').pop(); let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      calls.push(name + ':' + (b.action || b.act || 'read'));
      const out = await W.handlerCall(name, b, PM);
      return route.fulfill({ status: out.status, contentType: 'application/json', body: out.raw || '{}' });
    }
    if (u.hostname !== 'gcpd.test') return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div class="gc-hub-panel" style="display:block">💎</div><div id="_gcJobDash" data-gcfp="PSAMPLE1"><div>head</div><div>body</div></div></body></html>' });
  });
  await page.exposeFunction('nodeStore', async (bb, name) => ({ ref: W.storeFile(Buffer.from(bb, 'base64'), /\.jpe?g$/i.test(name) ? 'jpg' : 'pdf', /\.jpe?g$/i.test(name) ? 'image/jpeg' : 'application/pdf'), type: /\.jpe?g$/i.test(name) ? 'image/jpeg' : 'application/pdf', size: bb.length }));
  await page.goto('http://gcpd.test/');
  await page.evaluate(d => {
    window._crm = d; window.__DOCS = []; window.__INVS = []; window.__EXPS = []; window.__BIG = []; window.__PHOTOS = [];
    window.idbGet = async k => k === 'projectDocs' ? window.__DOCS.slice() : (window['__idb_' + k] || null); window.idbSet = async (k, v) => { if (k === 'projectDocs') window.__DOCS = v.slice(); else window['__idb_' + k] = v; };
    window._gcMeUser = () => ({ name: 'Dana Rivers', role: 'Project Manager' });
    window._setInvoices = f => { window.__INVS = typeof f === 'function' ? f(window.__INVS) : f; };
    window._setExpenses = f => { window.__EXPS = typeof f === 'function' ? f(window.__EXPS) : f; };
    window._gcBigFile = async (file, job) => { window.__BIG.push({ name: file.name, pid: job.id }); return { ok: true }; };
    window._gcPhotos = { capture: async (pid, files) => { window.__PHOTOS.push({ pid, n: files.length }); return { added: files.length }; } };
    window._gcFilesUploadNow = async () => true;
    window._gcStoreFile = async (f, o) => { const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return window.nodeStore(btoa(s), f.name || o.name); };
    window.__gcpdBig = 3 * 1048576;   /* a "big" plan set in this test */
  }, { projects: W.get('projects'), subs: W.get('subs'), vendors: [], invoices: [], projectDocs: [] });
  await page.addScriptTag({ content: core }); await page.addScriptTag({ content: cut('gc-patch-portaldocs') }); await page.addScriptTag({ content: cut('gc-patch-portaldocs2') });
  return { page, calls };
}
const mkFiles = (page, list) => page.evaluate(l => l.map(([b, n, t, big]) => { const s = atob(b), u = new Uint8Array(big ? big : s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new File([u], n, { type: t || 'application/pdf' }); }).length, list);

console.log('A. a mixed batch — each file lands in its home (desk)');
{
  const { page, calls } = await newPage(false);
  ok(calls.length === 0, 'nothing is read before files are picked (no calls on load)', calls);
  await page.evaluate(([F]) => {
    const f = (b, n, t, big) => { const s = atob(b), u = new Uint8Array(big || s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new File([u], n, { type: t || 'application/pdf' }); };
    window._gcPostDoc.open({});
    return window._gcPostDoc.files([f(F.lien, 'juan-lien.pdf'), f(F.permit, 'permit.pdf'), f(F.subinv, 'juan-invoice.pdf'), f(F.receipt, 'receipt.pdf'), f(F.plans, 'plan-set.pdf', 'application/pdf', 4 * 1048576), f(F.amb, 'unknown.pdf')]);
  }, [FILES]);
  await page.waitForFunction(() => document.querySelectorAll('[data-gcpd-done],[data-gcpd-q]').length >= 6, null, { timeout: 30000 }).catch(() => {});
  const st = await page.evaluate(() => ({ lines: [...document.querySelectorAll('[data-gcpd-line]')].map(x => x.textContent), qs: [...document.querySelectorAll('[data-gcpd-q]')].map(x => x.textContent),
    docs: window.__DOCS.map(d => ({ name: d.name, cat: d.cat, portalShare: d.portalShare, shareSubs: d.shareSubs, subOnly: d.subOnly })), invs: window.__INVS, exps: window.__EXPS, big: window.__BIG, today: [...document.querySelectorAll('[data-gcpd-todayrow]')].map(x => x.textContent) }));
  const doc = n => st.docs.find(d => d.name === n) || {};
  ok(st.lines.some(t => /^✅ Lien waiver → Juan Drywall LLC’s portal \(PO S1001\) — ✍️ sent to sign$/.test(t)) && doc('juan-lien.pdf').subOnly === 'SUB2' && doc('juan-lien.pdf').portalShare === false, 'lien waiver → that sub\'s portal only, ✍️ sent to sign', st.lines);
  ok(doc('permit.pdf').cat === 'Permits' && !doc('permit.pdf').portalShare && !doc('permit.pdf').shareSubs, 'permit → the job\'s Permits (no portal)', doc('permit.pdf'));
  const iv = st.invs.find(x => x.fileName === 'juan-invoice.pdf');
  ok(iv && iv.type === 'sub' && iv.pid === S.pid && iv.subId === 'SUB2' && iv.amt === 1200 && iv.invNum === '5521' && iv.status === 'pending_pm' && doc('juan-invoice.pdf').cat === 'Invoices' && !doc('juan-invoice.pdf').shareSubs, 'sub invoice → Sub invoices (the router + the PM), never a portal', iv);
  const ex = st.exps.find(x => x.receiptName === 'receipt.pdf');
  ok(ex && ex.pid === S.pid && ex.amt === 49.05 && ex.status === 'pending', 'receipt → the job\'s expenses (waits for the office)', ex);
  ok(st.big.length === 0 && st.qs.some(q => /plan set/.test(q)), 'a big plan set dropped with no job open asks which job (it is not read — it is too big — and nothing is uploaded yet)', [st.big, st.qs]);
  ok(st.qs.length === 2 && st.qs.every(q => /Which job is this/.test(q)), 'the unsure files ask ONE question each ("Which job is this for?")', st.qs);
  ok(st.today.length >= 4, 'Posted today lists where each file went', st.today);
  ok(!st.lines.some(t => /review|confirm/i.test(t)), 'no "review" / "confirm" words');
  /* the big set had no job (desk, no job open): answer it */
  await page.evaluate(() => { const c = [...document.querySelectorAll('[data-gcpd-card].q')].find(x => /plan-set/.test(x.textContent)); if (c) { const i = c.querySelector('[data-gcpd-search]'); i.value = 'S1001'; i.dispatchEvent(new Event('input')); } });
  await page.click('[data-gcpd-card].q [data-gcpd-a2="PSAMPLE1"]').catch(() => {});
  await page.waitForFunction(() => window.__BIG.length >= 1, null, { timeout: 10000 }).catch(() => {});
  ok(await page.evaluate(() => window.__BIG.some(b => b.name === 'plan-set.pdf' && String(b.pid) === 'PSAMPLE1')), 'answering the job → the plan set goes to that job\'s 📐 Plan sets');
  /* ↩ Undo the sub invoice */
  await page.evaluate(() => { const c = [...document.querySelectorAll('[data-gcpd-done]')].find(x => /Invoice →/.test(x.textContent)); c.querySelector('[data-gcpd-undo]').click(); });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-gcpd-undone]')].length >= 1, null, { timeout: 10000 }).catch(() => {});
  const ud = await page.evaluate(() => ({ iv: window.__INVS.find(x => x.fileName === 'juan-invoice.pdf'), d: window.__DOCS.find(x => x.name === 'juan-invoice.pdf') }));
  ok(ud.iv && ud.iv.status === 'void' && ud.iv.archived === true && ud.d && ud.d.archived === true, '↩ Undo: the invoice and the file are archived (never deleted)', ud);
  await page.close();
}

console.log('B. the right audience only');
{
  const { page } = await newPage(false);
  await page.evaluate(([F]) => { const f = (b, n) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new File([u], n, { type: 'application/pdf' }); };
    window._gcPostDoc.open({ pid: 'PSAMPLE1', subId: 'SUB2' }); return window._gcPostDoc.files([f(F.contract, 'contract.pdf'), f(F.lien, 'lien.pdf')]); }, [FILES]);
  await page.waitForFunction(() => document.querySelectorAll('[data-gcpd-done]').length >= 2, null, { timeout: 20000 }).catch(() => {});
  const d = await page.evaluate(() => window.__DOCS.map(x => ({ name: x.name, portalShare: x.portalShare, portalLive: x.portalLive, portalLiveAt: x.portalLiveAt, shareSubs: x.shareSubs, subOnly: x.subOnly })));
  const c = d.find(x => x.name === 'contract.pdf'), l = d.find(x => x.name === 'lien.pdf');
  ok(c && c.portalShare === true && c.portalLive === true && !!c.portalLiveAt && !c.shareSubs && !c.subOnly, 'a customer contract — even dropped in a sub\'s sheet — goes to the customer portal, never to a sub (DOCBATCH owner 12/16: a person\'s own post is live at once — no approval card)', c);
  ok(l && l.portalShare === false && l.subOnly === 'SUB2', 'a sub paper never goes to the customer', l);
  await page.close();
}

console.log('C. GrayCo Field on a phone: the tile, 📷 Scan (mocked camera), offline → online');
{
  ok(/postfiles: \['📄', 'Post job files — Scan or pick files', 'pf'\]/.test(html) && /if \(k === 'postfiles'\) \{ if \(W\._gcPostDoc\) W\._gcPostDoc\.open\(\{ field: true \}\)/.test(html) && /\['postfiles'\] : \[\]\)\.concat\(m\.L\.tiles\)/.test(html), 'the Field home tile "📄 Post job files — Scan or pick files" (first, for the roles that may post)');
  ok(/\(pm\.cust \|\| pm\.sub\) && mk\('postfiles', '📄', 'Post job files'\)/.test(html), 'an open Field job has the same tile (the job filled in) — on the jobs whose portals the person may use');
  const { page } = await newPage(true);
  await page.evaluate(() => window._gcPostDoc.open({ field: true }));
  const geo = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { scan: r('[data-gcpd-scan]').height, pick: r('[data-gcpd-pickf]').height, sw: document.documentElement.scrollWidth, cap: document.querySelector('[data-gcpd-cam]').getAttribute('capture') }; });
  ok(geo.scan >= 60 && geo.pick >= 60 && geo.sw <= 390 && geo.cap === 'environment', 'big 📷 Scan a paper / 📁 Pick files buttons, the camera input, fits 390 px', geo);
  /* the camera (mocked with the file input): two pages of a paper */
  const jpg = W.pictures(1)[0].full;
  await page.setInputFiles('[data-gcpd-cam]', [{ name: 'page1.jpg', mimeType: 'image/jpeg', buffer: jpg }, { name: 'page2.jpg', mimeType: 'image/jpeg', buffer: jpg }]);
  await page.waitForFunction(() => document.querySelectorAll('[data-gcpd-card]').length >= 1 && !document.querySelector('[data-gcpd-card] [data-st]'), null, { timeout: 20000 }).catch(() => {});
  const sc = await page.evaluate(() => ({ cards: [...document.querySelectorAll('[data-gcpd-card]')].map(x => x.textContent.slice(0, 120)), photos: window.__PHOTOS }));
  ok(sc.cards.length >= 1 && sc.photos.length === 0 && sc.cards.every(t => /Which job|What is this paper|✅/.test(t)), 'a scanned paper is filed as a document (asks where it goes) — never a jobsite photo', sc);
  /* a plain jobsite photo picked on an open job → GrayCo Photos */
  await page.evaluate(() => { document.getElementById('gcpd-sheet').remove(); window._gcPostDoc.open({ pid: 'PSAMPLE1' }); });
  await page.setInputFiles('[data-gcpd-file]', [{ name: 'IMG_2231.jpg', mimeType: 'image/jpeg', buffer: jpg }]);
  await page.waitForFunction(() => window.__PHOTOS.length >= 1, null, { timeout: 15000 }).catch(() => {});
  ok(await page.evaluate(() => window.__PHOTOS.length === 1 && window.__PHOTOS[0].pid === 'PSAMPLE1'), 'a plain jobsite photo → GrayCo Photos (as today)');
  /* offline → online */
  await page.context().setOffline(true);
  await page.evaluate(() => { document.getElementById('gcpd-sheet').remove(); window._gcPostDoc.open({ pid: 'PSAMPLE1' }); });
  const lienB = Buffer.from(FILES.lien, 'base64');
  await page.setInputFiles('[data-gcpd-file]', [{ name: 'offline-lien.pdf', mimeType: 'application/pdf', buffer: lienB }]);
  await page.waitForSelector('[data-gcpd-wait]', { timeout: 10000 }).catch(() => {});
  const off = await page.evaluate(() => ({ wait: !!document.querySelector('[data-gcpd-wait]'), q: window.__idb_gc_postjobfiles_wait, docs: window.__DOCS.filter(d => d.name === 'offline-lien.pdf').length }));
  ok(off.wait && Array.isArray(off.q) && off.q.length === 1 && off.docs === 0, 'offline: the file waits on the phone (nothing filed yet)', off);
  await page.context().setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForFunction(() => window.__DOCS.some(d => d.name === 'offline-lien.pdf'), null, { timeout: 20000 }).catch(() => {});
  const on = await page.evaluate(() => ({ d: window.__DOCS.find(d => d.name === 'offline-lien.pdf'), q: window.__idb_gc_postjobfiles_wait }));
  ok(on.d && on.d.subOnly === 'SUB2' && Array.isArray(on.q) && on.q.length === 0, 'back online: it is read and filed (lien waiver → that sub)', on);
  await page.close();
}
await browser.close();
console.log('POSTJOBFILES: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
