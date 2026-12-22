// test_PDFOPEN.mjs <build-dir> — patch PDFOPEN (owner 12/10: "me as the admin i want to open up pdfs from here, everyone else make them
// download"; then for the bid site: "if its not too big of a file to keep all of this on the bid site we can have it were they can click to
// open too, or download"). Offline: the REAL subportal.js / bid-inbox.js on qaa_world's in-memory Supabase, the BUILT bid site and the CRM's
// 📐 Plans card (its own script from index.html) in Chromium. Made-up people, jobs and files; nothing leaves this computer.
//   A. the bid site's helpers (subportal-app/src/storage.js): which files are PDFs; the ⬇ Download link (the file store's download= →
//      Content-Disposition: attachment) — a signed link keeps its token, a picked file (data:) is untouched
//   B. subportal.js file-url: a sub gets the open link AND the download link for a plan; a staff-only bid form is still 404 for a sub
//   C. bid-inbox ?planpick=1: pdfOpen 'inline' for an Owner (admin) and an executive, 'download' for the office / PM / estimator (by role)
//   D. the bid site (a sub, the built app): a PDF plan has 📄 Open (opens its signed link in a new tab — inline) and ⬇ Download (served as
//      an attachment → a download, the page stays); a PDF spec / addendum file the same; a Word scope keeps its one button; no bid form
//   E. the CRM 📐 Plans card: an Owner taps a PDF → it opens (viewer), ⬇ Download beside it downloads; an estimator taps it → it downloads
//      (no viewer, no ⬇ link); a DWG opens the old way for both
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, putRow } = W;
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(200); } return null; };
const DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), ago = h => new Date(Date.now() - h * 3600e3).toISOString();

/* ════ A. storage.js helpers ════ */
const SJ = await import(path.join(BUILD, 'subportal-app/src/storage.js'));
const signed = 'https://sb.test/storage/v1/object/sign/subportal-files/staff/a.pdf?token=abc';
ok('A1 PDFs by type or name (.pdf / .PDF / application/pdf); a Word file / a picture are not', SJ.isPdfFile({ name: 'Project Manual.pdf' }) && SJ.isPdfFile({ name: 'X.PDF' }) && SJ.isPdfFile({ name: 'scan', type: 'application/pdf' }) && SJ.isPdfFile({ fileName: 'w9.pdf' }) && !SJ.isPdfFile({ name: 'Scope.docx' }) && !SJ.isPdfFile({ name: 'p.jpg', type: 'image/jpeg' }) && !SJ.isPdfFile(null));
const dl = SJ.downloadUrl(signed, 'Project Manual.pdf');
ok('A2 ⬇ Download = the same signed link (token kept) + download=<name> (the file store answers it as an attachment)', dl === signed + '&download=Project%20Manual.pdf' && SJ.downloadUrl('https://x.test/f.pdf', 'a"b.pdf') === 'https://x.test/f.pdf?download=a%20b.pdf' && SJ.downloadUrl(dl, 'other.pdf') === dl, dl);
ok('A3 a picked file (data:) / a blob is never rewritten', SJ.downloadUrl('data:application/pdf;base64,AAAA', 'a.pdf') === 'data:application/pdf;base64,AAAA' && SJ.downloadUrl('blob:x', 'a.pdf') === 'blob:x');

/* ════ the world ════ */
W.install();
const F = W.fns(BUILD);
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': '10.4.' + (R.length % 200) + '.1' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
const OWN = 'owner@grayco-cs.com';
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('projects', []); W.H.cset('subs', []); W.H.cset('vendors', []);
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_0', { id: 'st_0', email: OWN, role: 'admin', approved: true, company: 'GrayCo', authUserId: 'auth-st0' }, { user_id: 'st_0', email: OWN }); ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st0' };
const SUB = 'dana@demotile.test';
putRow('users', 'u_sub', { id: 'u_sub', role: 'sub', approved: true, email: SUB, name: 'Dana Demo', company: 'Demo Tile LLC', trades: ['Tile'], authUserId: 'auth-sub', emailVerifiedAt: ago(500), createdAt: ago(900) }, { user_id: 'u_sub', email: SUB }); ACC[SUB] = { pw: 'Sub-Pass-123', id: 'auth-sub' };
const J1 = 'j_pdfopen_demo', pdf = n => W.PDF(n, 3000);
const ITEMS = [['Project Manual.pdf', 'manual.pdf', { category: 'Cypress Grove Park Boardwalk Replacement Phase I / Specs / Bid Documents' }], ['Bid Form.pdf', 'bidform.pdf', { category: 'bidform', vis: 'staff' }], ['Site Plan.dwg', 'site.dwg', { type: 'application/octet-stream' }]]
  .map(([n, f, x]) => { STORE.set('subportal-files/staff/po/' + f, pdf(n)); return Object.assign({ name: n, type: /\.pdf$/.test(n) ? 'application/pdf' : 'application/octet-stream', size: 3581000, fileRef: 'staff/po/' + f }, x || {}); });
['div09.pdf', 'tscope.docx', 'add1.pdf'].forEach(f => STORE.set('subportal-files/staff/po/' + f, pdf(f)));
putRow('jobs', J1, { id: J1, title: 'Demo Boardwalk Replacement', address: '1 Demo Park Rd', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(9), tradesSought: 'Tile', postedBy: OWN, postedAt: ago(300),
  plans: [{ name: 'Project Manual.pdf', category: ITEMS[0].category, size: 3581000 }, { name: 'Bid Form.pdf', category: 'bidform', vis: 'staff', size: 3581000 }, { name: 'Site Plan.dwg', size: 3581000 }],
  specDocs: [{ id: 'sd1', name: 'Div 09 Specs.pdf', type: 'application/pdf', size: 2000, fileRef: 'staff/po/div09.pdf' }],
  scopeDocs: [{ id: 'sc1', name: 'Tile Scope.docx', size: 2000, fileRef: 'staff/po/tscope.docx' }],
  addenda: [{ num: 1, date: DAY(-1), title: 'Revised finishes', text: 'See file.', files: [{ name: 'Addendum 1.pdf', type: 'application/pdf', fileRef: 'staff/po/add1.pdf' }], publishedAt: ago(20) }] }, { job_id: J1 });
putRow('plans', J1, { items: ITEMS }, { job_id: J1 });
putRow('invites', 'inv1', { id: 'inv1', jobId: J1, email: SUB }, { job_id: J1, email: SUB });

/* ════ B. file-url ════ */
const ST = tokOf(SUB), OT = tokOf(OWN);
const b1 = await call(ST, { action: 'file-url', jobId: J1, fileRef: 'staff/po/manual.pdf' }), b2 = await call(ST, { action: 'file-url', jobId: J1, fileRef: 'staff/po/bidform.pdf' }), b3 = await call(OT, { action: 'file-url', jobId: J1, fileRef: 'staff/po/bidform.pdf' });
ok('B1 a sub\'s link for the spec book: the open link (signed) and the download link (same token + download=Project Manual.pdf)', b1.code === 200 && /^https:\/\/sb\.test\/storage\/v1\/object\/sign\/.*token=/.test(b1.j.file.url) && /token=.*&download=Project%20Manual\.pdf$/.test(b1.j.file.downloadUrl), b1);
ok('B2 a staff-only bid form is still 404 for a sub; an Owner gets it (open + download)', b2.code === 404 && b3.code === 200 && /download=Bid%20Form\.pdf$/.test(b3.j.file.downloadUrl), [b2.code, b3.code]);
const ld = await call(ST, { action: 'load', keys: ['jobs', 'plans:' + J1] });
ok('B3 a sub\'s plan list still never carries the bid form (visibility unchanged)', ld.code === 200 && !/Bid Form/.test(JSON.stringify(ld.j.data)) && /Project Manual/.test(JSON.stringify(ld.j.data)));

/* ════ C. bid-inbox: who opens a PDF ════ */
{
  const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
  const P = BI._test.pdfOpenOf;
  ok('C1 pdfOpenOf: Owner / executive → inline; office / PM / estimator / plain staff → download', P({ owner: true }) === 'inline' && P({ exec: true }) === 'inline' && P({ office: true }) === 'download' && P({ pm: true }) === 'download' && P({ estimator: true }) === 'download' && P({}) === 'download' && P(null) === 'download');
  let WHO = null; BI._test.staffAuth = async () => WHO;
  BI._test.ppUsers = async () => [{ email: 'est@grayco-cs.com', role: 'Estimator', active: true }, { email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }];
  const get = async () => { const r = await BI.handler({ httpMethod: 'GET', queryStringParameters: { planpick: '1', id: 'LI-demo' }, headers: { origin: 'https://crm.grayco-cs.com', authorization: 'Bearer x' }, body: '' }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
  const as = async w => { WHO = Object.assign({ ok: true, role: 'staff', admin: false, office: false, exec: false }, w); return get(); };
  const own = await as({ email: OWN, name: 'Owner', role: 'admin', admin: true }), ex = await as({ email: 'exec@grayco-cs.com', name: 'Exec', role: 'admin', admin: true, exec: true });
  const off = await as({ email: 'office@grayco-cs.com', name: 'Office', office: true }), est = await as({ email: 'est@grayco-cs.com', name: 'Est' }), pm = await as({ email: 'pm@grayco-cs.com', name: 'PM', role: 'pm' });
  ok('C2 GET 📐 Plans answers pdfOpen by role: Owner inline, executive inline, office / estimator / PM download', own.code === 200 && own.j.pdfOpen === 'inline' && ex.j.pdfOpen === 'inline' && off.j.pdfOpen === 'download' && est.j.pdfOpen === 'download' && pm.j.pdfOpen === 'download', [own.code, own.j.pdfOpen, ex.j.pdfOpen, off.j.pdfOpen, est.j.pdfOpen, pm.j.pdfOpen, own.j.error]);
}

/* ════ D + E: the browser ════ */
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const browser = await chromium.launch();
try {
  /* ── D. the bid site, a sub ── */
  const ctx = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const DL = [];
  await ctx.route(u => new URL(u).host === 'sb.test' && /download=/.test(new URL(u).search), async r => {   /* the file store: download= → attachment */
    const u = new URL(r.request().url()); DL.push(u.pathname + '|' + u.searchParams.get('download') + '|' + u.searchParams.get('token'));
    return r.fulfill({ status: 200, headers: { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="' + u.searchParams.get('download') + '"', 'access-control-allow-origin': '*' }, body: pdf('x') });
  });
  const OPENED = []; ctx.on('request', q => { const u = q.url(); if (/sb\.test\/storage\/v1\/object\/sign\/.*manual\.pdf/.test(u) && q.isNavigationRequest()) OPENED.push(u); });
  const P = await ctx.newPage(); const errs = []; P.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await P.goto('https://bids.test/'); await W.bidsLogin(P, SUB, 'Sub-Pass-123');
  await P.waitForSelector('h3:has-text("Demo Boardwalk Replacement")', { timeout: 30000 }); await P.click('h3:has-text("Demo Boardwalk Replacement")');
  await P.waitForSelector('text=Project Manual.pdf', { timeout: 20000 }).catch(() => {});
  await sleep(1500);
  const rows = await P.evaluate(() => [...document.querySelectorAll('[data-plan-dl]')].map(b => { let e = b; while (e && !/KB|MB/.test(e.innerText || '')) e = e.parentElement; return { i: b.getAttribute('data-plan-dl'), txt: (e && e.innerText) || '', save: !!(e && e.querySelector('[data-plan-save]')), btn: b.innerText }; }));
  const man = rows.find(r => /Project Manual\.pdf/.test(r.txt)), dwg = rows.find(r => /Site Plan\.dwg/.test(r.txt));
  ok('D1 the spec-book row (name, the gold category, KB): 📄 Open + ⬇ Download; the DWG keeps its one button; no bid form on the page', man && man.save && /Open/.test(man.btn) && /CYPRESS GROVE|Cypress Grove/i.test(man.txt) && dwg && !dwg.save && !/Bid Form\.pdf/.test(await P.evaluate(() => document.body.innerText)), rows);
  const pop0 = ctx.__popups.length;
  await P.click('[data-plan-open="' + man.i + '"]');
  /* 12/22: 📄 Open shows the plan on the page (PLANMEASURE viewer), no new tab; ✕ Close goes back to the job */
  const seen = await P.waitForSelector('[data-planmeasure="1"] canvas', { timeout: 30000 }).then(() => true, () => false);
  await sleep(1200); const ink = await P.evaluate(() => { return Math.max(0, ...[...document.querySelectorAll('[data-planmeasure="1"] canvas')].map(c => { if (!c.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] < 160) n++; return n; })); });
  ok('D2 📄 Open → the plan is drawn on the page, no new tab', seen && ink > 50 && ctx.__popups.length === pop0, { seen, ink });
  await P.click('[data-pm-close]'); await P.waitForSelector('[data-planmeasure="1"]', { state: 'detached', timeout: 8000 }).catch(() => {});
  const dEv = P.waitForEvent('download', { timeout: 10000 }).catch(() => null), pop1 = ctx.__popups.length;
  await P.click('[data-plan-save="' + man.i + '"]');
  const d = await dEv;
  ok('D3 ⬇ Download → the file store link with download=Project Manual.pdf (attachment) → a download; the page stays on the job, no new tab', !!d && d.suggestedFilename() === 'Project Manual.pdf' && DL.some(x => /manual\.pdf\|Project Manual\.pdf\|s$/.test(x)) && ctx.__popups.length === pop1 && /Demo Boardwalk Replacement/i.test(await P.evaluate(() => document.body.innerText)) && P.url() === 'https://bids.test/', DL);
  const spec = await P.evaluate(() => { const out = {}; document.querySelectorAll('[data-pdfbtns]').forEach(x => { let e = x; while (e && !/Specs\.pdf|Scope\.docx/.test(e.innerText || '')) e = e.parentElement; out[(e && /Div 09/.test(e.innerText)) ? 'spec' : 'other'] = 1; }); let sc = null; document.querySelectorAll('div').forEach(x => { if (!sc && /^Tile Scope\.docx/.test(x.innerText || '') && x.querySelector && !x.querySelector('[data-pdfbtns]') && x.parentElement && x.parentElement.parentElement && /Download/.test(x.parentElement.parentElement.innerText)) sc = 1; }); return { out, sc, add: !!document.querySelector('[data-add-save]') }; });
  ok('D4 the PDF spec has Open + ⬇ Download; the Word scope keeps its one Download button; the PDF addendum file has ⬇ Download', spec.out.spec === 1 && spec.sc === 1 && spec.add, spec);
  const dEv2 = P.waitForEvent('download', { timeout: 10000 }).catch(() => null);
  await P.click('[data-add-save="0"]');
  const d2 = await dEv2;
  ok('D5 the addendum PDF\'s ⬇ Download downloads it (download=Addendum 1.pdf)', !!d2 && d2.suggestedFilename() === 'Addendum 1.pdf', DL);
  ok('D6 no page errors on the bid site', !errs.length, errs);
  await ctx.close();

  /* ── E. the CRM 📐 Plans card ── */
  const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  const m = /<script id="gc-patch-planpick">([\s\S]*?)<\/script>/.exec(html);
  ok('E0 the 📐 Plans script is on the CRM page and carries patch PDFOPEN', !!m && /patch PDFOPEN/.test(m[1]));
  const files = [{ name: 'Project Manual.pdf', ref: 'sb:crm-files/' + 'a'.repeat(64) + '.pdf', kind: 'specs', site: 'MR Plan Room', size: 3581000, at: ago(5) },
    { name: 'C-101 Site Plan.dwg', ref: 'sb:crm-files/' + 'b'.repeat(64) + '.dwg', kind: 'plans', site: 'MR Plan Room', size: 900000, at: ago(5) }];
  const card = async mode => {
    const c2 = await browser.newContext(); const p = await c2.newPage(); const er = []; p.on('pageerror', e => er.push(String(e.message).slice(0, 200)));
    await p.route('**/*', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><head></head><body><div id="gcl-drawer"><div class="gcl-body"></div></div></body></html>' }));
    await p.goto('https://crm.test/');
    await p.evaluate(([files, mode]) => {
      window.__opens = [];
      window._gcOpenRef = function(ref, name, o){ window.__opens.push({ ref: ref, name: name, download: !!(o && o.download) }); return null; };
      window._crm = { leads: [{ id: 'L1', name: 'Demo Boardwalk Replacement', inboxId: 'LI-demo', source: 'Plan room', plansLinks: [{ url: 'https://www.mrplanroom.com/projects/1/details/demo' }] }] };
      window._gcLeadsHub = { ui: function(){ return { open: 'L1' }; } };
      window.fetch = function(u){ var j = /admin=1/.test(String(u)) ? { ok: true, sites: [], questions: [], notes: [] } : { ok: true, id: 'LI-demo', files: files, hidden: 0, listed: [], status: { state: 'ok', msg: 'Signed in ✓' }, site: null, canCheck: false, notes: [], pdfOpen: mode };
        if (mode === 'none') delete j.pdfOpen; return Promise.resolve(new Response(JSON.stringify(j), { status: 200, headers: { 'content-type': 'application/json' } })); };
    }, [files, mode]);
    await p.addScriptTag({ content: m[1] });
    await p.waitForSelector('#gcpp-lead a[data-ppref]', { timeout: 10000 }).catch(() => {});
    await sleep(300);
    const got = await p.evaluate(() => ({ dlLinks: document.querySelectorAll('#gcpp-lead [data-ppdl]').length, pdfAttr: (document.querySelector('#gcpp-lead a[data-ppref$=".pdf"]') || { getAttribute: () => '' }).getAttribute('data-pppdf'), text: (document.getElementById('gcpp-lead') || {}).innerText || '' }));
    await p.click('#gcpp-lead a[data-ppref$=".pdf"]'); await p.click('#gcpp-lead a[data-ppref$=".dwg"]');
    if (got.dlLinks) await p.click('#gcpp-lead [data-ppdl]');
    got.opens = await p.evaluate(() => window.__opens); got.errs = er;
    await c2.close();
    return got;
  };
  const o = await card('inline');
  ok('E1 an Owner (pdfOpen inline): tap the PDF → it opens (no download flag); ⬇ Download beside it → download; the DWG opens the old way', o.pdfAttr === 'open' && o.dlLinks === 1 && o.opens.length === 3 && !o.opens[0].download && /\.pdf$/.test(o.opens[0].ref) && !o.opens[1].download && /\.dwg$/.test(o.opens[1].ref) && o.opens[2].download && /\.pdf$/.test(o.opens[2].ref) && /⬇ Download/.test(o.text) && !o.errs.length, o);
  const e = await card('download');
  ok('E2 an estimator / PM / office (pdfOpen download): tap the PDF → it downloads; no ⬇ link (the tap is the download); the DWG unchanged', e.pdfAttr === 'download' && e.dlLinks === 0 && e.opens.length === 2 && e.opens[0].download && !e.opens[1].download && !/⬇ Download/.test(e.text) && !e.errs.length, e);
  const n = await card('none');
  ok('E3 no answer from the server (older server) → the safe side: download', n.pdfAttr === 'download' && n.opens[0].download, n);
} finally { await browser.close(); }

const pass = R.filter(Boolean).length;
console.log('\n' + pass + '/' + R.length + ' passed');
process.exit(pass === R.length ? 0 : 1);
