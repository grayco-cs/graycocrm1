// test_BIDPDF.mjs <build-dir> [shot-dir] — patch BIDPDF (owner 12/9: "Make sure bids@ — when we email it to that email or someone does it —
// matches the PDF to the correct job in our portal so we can pull it up and bid with it. Nothing worked when I did it earlier.")
// Offline: the REAL bid-inbox.js (Resend's webhook → processEvent), subportal.js on qaa_world's in-memory Supabase; the BUILT bid site and the
// CRM in Chromium. Made-up people, jobs and files; every e-mail captured (nothing goes to a sender).
//   A. GrayCo staff e-mails bids@ (no "Fwd:") the plans PDF, subject naming the job → was thrown away ("GrayCo's own e-mail"); now on the job
//   B. a staff Gmail forward of a GC's spec book (generic subject; the PDF's own cover names the PO) → on the job, never a "sub bid"
//   C. a GC's invitation to bid with a bid form, for a job already on the portal → on that job (and the lead path as before)
//   D. a sub's bid PDF whose own words name the project → that sub's bid on the job (amount read, or "amount not found — open the file")
//   E. unsure (names no job) → 📎 Unfiled bid documents in the CRM (file opens) → "Attach to bid…" → on the job
//   F. a file over 25 MB → "too big — add a link"
//   staff open each file on the bid site job (signed link); an invited sub never sees them (🔒 GrayCo only); no e-mail to any sender
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import zlib from 'zlib'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
/* a real text PDF (one page, Flate content) — its words are what a cover sheet / proposal says */
function textPdf(lines){
  const content = 'BT /F1 12 Tf 72 720 Td ' + lines.map((l, i) => (i ? '0 -16 Td ' : '') + '(' + l.replace(/[()\\]/g, '\\$&') + ') Tj').join(' ') + ' ET';
  const z = zlib.deflateSync(Buffer.from(content, 'latin1'));
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = Buffer.from('%PDF-1.4\n'); const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); const n = i + 1; out = Buffer.concat([out, o === null ? Buffer.concat([Buffer.from(n + ' 0 obj\n<< /Length ' + z.length + ' /Filter /FlateDecode >>\nstream\n'), z, Buffer.from('\nendstream\nendobj\n')]) : Buffer.from(n + ' 0 obj\n' + o + '\nendobj\n')]); });
  const x = out.length, xr = 'xref\n0 6\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  return Buffer.concat([out, Buffer.from(xr + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF')]);
}
W.install();
const MAIL = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => { const u = String(url); if (u.indexOf('api.resend.com') > -1) { if (init && init.body) MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  if (u.indexOf('api.twilio.com') > -1) return { ok: true, status: 201, headers: { get: () => null }, json: async () => ({ sid: 'SM' }), text: async () => '{}' }; return f0(url, init); };
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test' });
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS', 'TWILIO_ACCOUNT_SID'].forEach(k => delete process.env[k]);
const F = W.fns(BUILD);
const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
/* STALE (patch MAILGUARD): bids@ quarantines an unknown sender (guard 'unknown') until an admin approves the sender once. This GC and
   this sub were approved before (made-up domains) — the approved-senders list (mg_known) as the guard reads it */
{ const MG = require(path.join(BUILD, 'netlify/functions/_lib/mailguard.js')), r0 = MG.D.read;
  MG.D.read = async k => k === MG.KEYS.known ? { v: [{ v: '@demogc.test', boxes: ['bids'] }, { v: '@demodrywall.test', boxes: ['bids'] }] } : r0(k); }
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.7.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };

const OWN = 'owner@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('leads', []); W.H.cset('projects', []); W.H.cset('estimates', []); W.H.cset('vendors', []); W.H.cset('subs', []);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Owner-Pass-1', id: 'auth-st_own' };
const OT = tokOf(OWN);
const ANN = { id: 'u_ann', email: 'ann@demodrywall.test', name: 'Ann Board', company: 'Demo Drywall LLC', trades: ['Drywall'] };
putRow('users', ANN.id, Object.assign({ role: 'sub', approved: true, authUserId: 'auth-u_ann', emailVerifiedAt: ago(500) }, ANN), { user_id: ANN.id, email: ANN.email }); ACC[ANN.email] = { pw: 'Pass-u_ann', id: 'auth-u_ann' };
const HP = 'j_harbor_pt';
putRow('jobs', HP, { id: HP, title: 'Harbor Point Clubhouse', address: '410 Harbor Point Dr, Demo TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(12), grayCoRole: 'gc', tradesSought: 'Drywall, Paint',
  pmId: 'st_own', estimatorId: 'st_own', poNumber: 'H5521', postedAt: ago(100), createdAt: ago(100), plans: [] }, { job_id: HP });
putRow('jobs', 'J_RIVER', { id: 'J_RIVER', title: 'Riverside Warehouse Demo', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(10), tradesSought: 'Concrete', poNumber: 'R2207', createdAt: ago(300) }, { job_id: 'J_RIVER' });
putRow('invites', 'inv_ann', { id: 'inv_ann', jobId: HP, email: ANN.email, usedAt: ago(90), usedBy: ANN.id }, { job_id: HP, email: ANN.email });

const mailIn = async (from, subject, text, files, mid) => { if (BI._test.resetKvTable) BI._test.resetKvTable();
  const r = await BI._test.processEvent({ type: 'email.received', data: { from, to: ['bids@grayco-cs.com'], subject, text, message_id: mid, created_at: new Date().toISOString(),
    attachments: (files || []).map(f => Object.assign({ filename: f.name, content_type: f.type || 'application/pdf', content: f.buf.toString('base64'), size: f.size || f.buf.length })) } }, { inline: true });
  return r && r.body; };
const docs = () => ((DB.lkv.get('gc_bid_docs_email') || {}).value || []);
const em = () => ((DB.lkv.get('gc_sub_bids_email') || {}).value || []);
const plansOf = id => ((rowData('plans/' + id) || {}).items || []);
const onJob = (id, name) => plansOf(id).find(p => p.name === name);
const m0 = MAIL.length;
const C = await W.H.computer(OWN, { build: BUILD });
const errs = []; let dialogs = 0;
const text = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
try {
  /* A. staff, straight to bids@ */
  const a = await mailIn('Demo Owner <owner@grayco-cs.com>', 'Harbor Point Clubhouse plans', 'Plans for the bid.', [{ name: 'HarborPoint-A-sheets.pdf', buf: textPdf(['Sheet A1.0 Floor plan']) }], '<a1@demo.test>');
  const pa = onJob(HP, 'HarborPoint-A-sheets.pdf'), job1 = rowData('jobs/' + HP) || {};
  ok('A1 a GrayCo e-mail to bids@ with the plans is no longer thrown away: on the Harbor Point bid job (exact project name), 🔒 GrayCo only', !!a && a.inbox === 'bid-docs' && a.attached === true && a.jobId === HP && !!pa && pa.vis === 'staff' && /^staff\//.test(pa.fileRef || ''), { a, pa });
  ok('A2 the job says where it came from: "📎 1 file(s) from bids@ <date> by Demo Owner"', (job1.log || []).some(l => /📎 1 file\(s\) from bids@ \d{4}-\d\d-\d\d by Demo Owner/.test(l.what)) && (job1.plans || []).some(p => p.name === 'HarborPoint-A-sheets.pdf' && p.vis === 'staff'), (job1.log || []).slice(-2));
  /* B. staff Gmail forward of a GC's spec book; the PDF's own cover names the PO */
  const b = await mailIn('Demo Owner <owner@grayco-cs.com>', 'Fwd: documents', 'See below.\n\n---------- Forwarded message ---------\nFrom: Gail Contractor <gail@demogc.test>\nDate: Wed, Dec 9, 2026 at 8:02 AM\nSubject: documents\nTo: <owner@grayco-cs.com>\n\nHere are the specs for the project.\n\nGail\n',
    [{ name: 'Project Manual Vol 1.pdf', buf: textPdf(['PROJECT MANUAL', 'GrayCo PO H5521', 'Division 09 Finishes']) }], '<b1@demo.test>');
  ok('B1 a staff forward of a GC\'s spec book (generic subject; the PO is in the PDF itself) → on the job, never a "sub bid"', !!b && b.inbox === 'bid-docs' && b.jobId === HP && !!onJob(HP, 'Project Manual Vol 1.pdf') && !em().some(x => x.sub && x.sub.email === 'gail@demogc.test'), { b, subs: em().map(x => x.sub && x.sub.email) });
  const rb = docs().find(x => x.id === b.id) || {};
  ok('B2 the original sender is kept, the forwarder noted, the match says why (PO)', rb.orig && rb.orig.email === 'gail@demogc.test' && rb.from.email === OWN && /PO/.test(rb.match), rb);
  /* C. a GC's invitation to bid (directly) with the bid form, for a job already on the portal */
  const c = await mailIn('Gail Contractor <gail@demogc.test>', 'Invitation to Bid - Harbor Point Clubhouse', 'You are invited to bid the Harbor Point Clubhouse. Bids due Friday. Bid form attached.', [{ name: 'Bid Form.pdf', buf: textPdf(['BID FORM']) }], '<c1@demo.test>');
  ok('C1 a GC\'s invitation with a bid form, for a bid job already on the portal → the bid form is on that job (🔒 GrayCo only)', !!onJob(HP, 'Bid Form.pdf') && onJob(HP, 'Bid Form.pdf').vis === 'staff' && onJob(HP, 'Bid Form.pdf').category === 'bidform', { c, plans: plansOf(HP).map(p => p.name) });
  /* D. a sub's bid PDF; the e-mail names no job, the PDF does */
  const d = await mailIn('Ann Board <ann@demodrywall.test>', 'Our proposal', 'Please find our proposal attached.\n\nAnn Board\nDemo Drywall LLC', [{ name: 'proposal.pdf', buf: textPdf(['PROPOSAL', 'Project: Harbor Point Clubhouse', 'Drywall complete: $47,900.00']) }], '<d1@demo.test>');
  const ed = em().find(x => x.sub && x.sub.email === ANN.email) || {};
  ok('D1 a sub\'s bid PDF whose own words name the project → that sub\'s bid on the job (e-mailed bid, the PDF kept)', !!d && d.inbox === 'sub-bids' && ed.jobId === HP && (ed.files || []).length === 1 && !docs().some(x => x.from && x.from.email === ANN.email), { d, jobId: ed.jobId, match: ed.match });
  const sl = ((await call(OT, { action: 'load', keys: ['bids'] })).b.data || {}).bids || [];
  const sb = sl.find(x => x.id === 'em_' + ed.id) || {};
  ok('D2 on the bid site (staff): in Bids received with its PDF; the amount only when read for sure, else "amount not found — open the file"', sb.jobId === HP && (sb.docs || []).length === 1 && (sb.amount === 47900 || sb.amountUnread === true), { amt: sb.amount, unread: sb.amountUnread, docs: (sb.docs || []).length });
  /* E. unsure */
  const e = await mailIn('Demo Owner <owner@grayco-cs.com>', 'drawings', 'the drawings', [{ name: 'sheet-set.pdf', buf: textPdf(['GENERAL NOTES']) }], '<e1@demo.test>');
  const re0 = docs().find(x => x.id === (e && e.id)) || {};
  ok('E1 names no job → 📎 Unfiled bid documents (kept, not on any job), the office\'s To-Do; nothing guessed', !!e && e.unfiled === true && re0.status === 'unfiled' && !re0.jobId && (re0.files || [])[0] && !!re0.files[0].ref && !onJob(HP, 'sheet-set.pdf') && !onJob('J_RIVER', 'sheet-set.pdf'), { e, re0 });
  /* F. too big */
  const f = await mailIn('Demo Owner <owner@grayco-cs.com>', 'Harbor Point Clubhouse full set', 'full set', [{ name: 'Full Set.pdf', buf: textPdf(['x']), size: 30 * 1024 * 1024 }], '<f1@demo.test>');
  const rf = docs().find(x => x.id === (f && f.id)) || {};
  ok('F1 a file over 25 MB: said plainly — too big, add a link on the bid job', !!f && /too big to e-mail in \(over 25 MB\)\. Add a link on the bid job/.test(rf.tooBig || '') && rf.jobId === HP, { f, tooBig: rf.tooBig });

  /* the bid site: staff open the files; the invited sub never sees them */
  const sp = ((await call(OT, { action: 'load', keys: ['plans:' + HP] })).b.data || {})['plans:' + HP] || [];
  const names = sp.map(p => p.name);
  ok('G1 staff load the job\'s plans with a signed link to open each e-mailed file', ['HarborPoint-A-sheets.pdf', 'Project Manual Vol 1.pdf', 'Bid Form.pdf'].every(n => names.includes(n)) && sp.filter(p => /HarborPoint|Project Manual|Bid Form/.test(p.name)).every(p => /^https?:\/\//.test(p.dataUrl || '')), sp.map(p => [p.name, !!p.dataUrl]));
  const ap = ((await call(tokOf(ANN.email), { action: 'load', keys: ['plans:' + HP, 'jobs'] })).b.data || {});
  ok('G2 the invited sub never gets them (🔒 GrayCo only until staff share)', !(ap['plans:' + HP] || []).some(p => /HarborPoint|Project Manual|Bid Form/.test(p.name)) && !((ap.jobs || []).find(j => j.id === HP) || { plans: [] }).plans.some(p => /HarborPoint|Project Manual|Bid Form/.test(p.name)), { p: (ap['plans:' + HP] || []).map(p => p.name) });
  const ctx = await W.bidsCtx(C.b, BUILD, F, 'desktop');
  const A = await ctx.newPage(); A.on('pageerror', x => errs.push(String(x.message).slice(0, 200))); A.on('dialog', x => { dialogs++; x.dismiss().catch(() => {}); });
  await A.goto('https://bids.test/'); await W.bidsLogin(A, OWN, 'Owner-Pass-1');
  await A.waitForSelector('h3:has-text("Harbor Point Clubhouse")', { timeout: 30000 }); await A.click('h3:has-text("Harbor Point Clubhouse")');
  await A.waitForSelector('text=HarborPoint-A-sheets.pdf', { timeout: 20000 }).catch(() => {});
  const body = await A.evaluate(() => document.body.innerText);
  ok('G3 the bid site job page (staff) lists the e-mailed plans, spec book and bid form with Download', /HarborPoint-A-sheets\.pdf/.test(body) && /Project Manual Vol 1\.pdf/.test(body) && /Bid Form\.pdf/.test(body), body.slice(0, 1200));
  const pops = []; ctx.on('page', p => pops.push(p));
  const idx = await A.evaluate(() => { for (const b of document.querySelectorAll('[data-plan-dl]')) { let e = b; while (e && !(e.innerText || '').includes('HarborPoint-A-sheets.pdf')) e = e.parentElement; if (e && e.querySelectorAll('[data-plan-dl]').length === 1) return b.getAttribute('data-plan-dl'); } return null; });
  if (idx != null) { const dl = A.waitForEvent('download', { timeout: 8000 }).catch(() => null); await A.click('[data-plan-dl="' + idx + '"]'); await dl; }
  await sleep(1500);
  ok('G4 Download opens the file (no "Plan file not available")', idx != null && !/Plan file not available/.test(await A.evaluate(() => document.body.innerText)), { idx });
  if (SHOTS) await A.screenshot({ path: path.join(SHOTS, 'bidpdf_site.png'), fullPage: true });
  await A.close();

  /* the CRM: 📎 Unfiled bid documents → open → Attach to bid… */
  await W.wireCrm(C, BUILD, F);
  ok('H0 the owner signs in to the CRM', await W.H.signIn(C, OWN, 60000));
  await C.ctx.route(u => { const x = new URL(u); return x.host === 'app.local' && x.pathname === '/.netlify/functions/bid-inbox'; }, async r => { if (BI._test.resetKvTable) BI._test.resetKvTable(); const resp = await W.callFn({ handler: BI.handler }, r.request(), 'https://app.local'); return r.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body }); });
  await until(() => C.ev(() => typeof window._gcSubBids === 'function'), 30000);
  await C.ev(() => window._gcSubBids());
  const ur = await until(() => C.ev(id => { const r = document.querySelector('#gc-sb-pop [data-bd-row="' + id + '"]'); if (!r) return null; const sel = r.querySelector('select[data-bdj]'); return { t: r.innerText, first: sel ? sel.options[0].text : '', file: !!r.querySelector('[data-bdf]'), filed: (document.querySelector('#gc-sb-pop [data-bd-filed]') || {}).textContent || '' }; }, e.id), 20000);
  ok('H1 CRM 📨 Sub bids → 📎 Bid documents: the unfiled e-mail with its file to open and "Attach to bid…"; the filed ones name their job; the too-big note shows', !!ur && ur.first === 'Attach to bid…' && ur.file && /sheet-set\.pdf/.test(ur.t) && /Harbor Point Clubhouse/.test(ur.filed) && /too big/.test(ur.filed), ur);
  /* the CRM opens every stored file through window._gcFileUrl(ref) (its signed link); the browser harness keeps its own file store, so the
     link is stubbed here — what is checked is that the list hands over THIS e-mail's stored file */
  const ref0 = ((docs().find(x => x.id === e.id) || {}).files || [{}])[0].ref;
  const opened = await C.ev(id => new Promise(res => { const fu = window._gcFileUrl, o = window.open; window._gcFileUrl = r => Promise.resolve('https://files.test/' + encodeURIComponent(r)); window.open = u => { window.open = o; window._gcFileUrl = fu; res(String(u)); }; document.querySelector('#gc-sb-pop [data-bdf="' + id + '|0"]').click(); setTimeout(() => { window._gcFileUrl = fu; res(''); }, 6000); }), e.id);
  ok('H2 the file opens from the list (its stored copy)', !!ref0 && opened === 'https://files.test/' + encodeURIComponent(ref0), { opened, ref0 });
  await C.ev(([id, job]) => { const sel = document.querySelector('#gc-sb-pop select[data-bdj="' + id + '"]'); sel.value = job; sel.dispatchEvent(new Event('change', { bubbles: true })); }, [e.id, HP]);
  ok('H3 Attach to bid… → the file is on the Harbor Point job (🔒 GrayCo only) and the list says so', !!(await until(() => onJob(HP, 'sheet-set.pdf') && onJob(HP, 'sheet-set.pdf').vis === 'staff')) && !!(await until(() => C.ev(id => !!document.querySelector('#gc-sb-pop [data-bd-on="' + id + '"]'), e.id))) && (docs().find(x => x.id === e.id) || {}).status === 'attached', docs().find(x => x.id === e.id));
  const again = await mailIn('Demo Owner <owner@grayco-cs.com>', 'Harbor Point Clubhouse plans', 'Plans for the bid.', [{ name: 'HarborPoint-A-sheets.pdf', buf: textPdf(['Sheet A1.0 Floor plan']) }], '<a1@demo.test>');
  ok('I1 the same e-mail delivered twice is filed once', !!again && again.already === true && plansOf(HP).filter(p => p.name === 'HarborPoint-A-sheets.pdf').length === 1, again);
  const senders = ['gail@demogc.test', ANN.email];
  ok('I2 nothing was e-mailed to any sender; no popups; no page errors', !MAIL.slice(m0).some(m => (m.to || []).some(t => senders.includes(String(t).toLowerCase()))) && dialogs === 0 && errs.length === 0, { to: MAIL.slice(m0).map(m => m.to), dialogs, errs });
} catch (x) { ok('no crash', false, String(x && x.stack || x).slice(0, 1500)); }
try { await C.b.close(); } catch (e) {}
const n = R.filter(Boolean).length; console.log('\nBIDPDF ' + n + '/' + R.length + ' passed'); process.exit(n === R.length ? 0 : 1);
