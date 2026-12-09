// test_FIELDDOCS.mjs <build-dir> [shot-dir] — patch FIELDDOCS on a phone (390x844, touch, offline harness: made-up people, jobs and
// files only; nothing leaves this computer):
//   1. GrayCo Field → a job → "⬇ Job documents": admin on any job; a PM on HIS job only; a crew member never (roles, not names)
//   2. the sheet: every document of the job grouped (contract & COs, estimates, invoices, permits, plans, warranty, lien waivers,
//      photos, other), sizes, "These are also on the customer's portal", Select all / some
//   3. several files, no share sheet → ONE ZIP download: its names (group folders) and bytes = the files (CRC checked in Node)
//   4. one file, no share sheet → that file downloads as it is
//   5. with a share sheet (navigator.share + canShare) → the files go to it (no ZIP)
//   6. big plan sets (patch BIGPLANS' crm-plans, when on the site): listed with size + warning, never in the ZIP, by signed link
//   7. every download logged on the job (gc_kv gc_jobdocs_dl:<job>): who, when, which, how — and shown in the sheet
//   8. 📐 New estimate: on the Field job (opens the builder for THAT job) and on the PM's Field home
//   9. no page errors, no dialogs, no sideways scroll
import { pathToFileURL } from 'url';
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import zlib from 'zlib';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const H = await import(pathToFileURL(HARNESS).href);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const sleep = H.sleep;
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ADM = 'wjohnson@grayco-cs.com', PM = 'pm@grayco-cs.com', CREW = 'sbiffle@grayco-cs.com';
/* made-up files, stored under their sha256 like the CRM's file storage */
const FILES = {};
function file(name, kb, ext){ const b = Buffer.alloc(kb * 1024, name); b.write('%PDF-1.4 ' + name + '\n'); const h = crypto.createHash('sha256').update(b).digest('hex'); FILES[h] = b; return { ref: 'sb:crm-files/' + h + '.' + (ext || 'pdf'), size: b.length, hash: h }; }
const F = { contract: file('Signed contract', 40), co: file('Change order 1 signed', 12), inv: file('Invoice 1001', 8), permit: file('Building permit', 20), plan: file('Floor plan sheet A1', 60),
  warr: file('Warranty letter', 6), lien: file('Conditional lien waiver', 5), photo: file('Roof photo report', 30, 'jpg'), misc: file('Site notes', 3), receipt: file('Payment receipt', 4) };
function world(){
  H.resetCloud();
  H.cset('users', [
    { id: 'u1', name: 'Demo Owner', email: ADM, role: 'Admin', payType: 'owner', active: true },
    { id: 'u2', name: 'Demo PM', email: PM, role: 'Project Manager', active: true },
    { id: 'u3', name: 'Demo Crew', email: CREW, role: 'Crew Lead', active: true }]);
  H.cset('projects', [
    { id: 'P1', po: 'PO-1001', autoPO: 'PO-1001', name: 'Demo Kitchen Remodel', client: 'Sample Homeowner', address: '100 Demo St', pm: 'Demo PM', status: 'Active', contract: 25000, contractSigned: true, updatedAt: ago(1),
      portalLinks: [{ id: 'L1', title: 'Selections sheet', url: 'https://docs.google.com/document/d/abc/edit', at: ago(3) }] },
    { id: 'P2', po: 'PO-1002', name: 'Owner Job', client: 'Other', address: '2 Rd', pm: 'Demo Owner', status: 'Active', contractSigned: true, updatedAt: ago(2) }]);
  const d = (id, name, cat, f, type, dd) => ({ id, pid: 'P1', name, cat, type: type || 'application/pdf', ref: f.ref, size: f.size, uploadedAt: ago(dd) });
  H.cset('projectDocs', [
    d('D1', 'Signed contract.pdf', 'Contracts', F.contract, 0, 9), d('D2', 'Change order 1 signed.pdf', 'Change Orders', F.co, 0, 8), d('D3', 'Invoice 1001.pdf', 'Invoices', F.inv, 0, 7),
    d('D4', 'Building permit.pdf', 'Permits', F.permit, 0, 6), d('D5', 'Floor plan A1.pdf', 'Plans', F.plan, 0, 5), d('D6', 'Warranty letter.pdf', 'Warranty', F.warr, 0, 4),
    d('D7', 'Conditional lien waiver.pdf', 'Lien Waivers', F.lien, 0, 3), d('D8', 'Roof photo report.jpg', 'photo', F.photo, 'image/jpeg', 2), d('D9', 'Site notes.pdf', 'General', F.misc, 0, 1),
    d('D10', 'Payment receipt.pdf', 'Receipts', F.receipt, 0, 1),
    { id: 'DX', pid: 'P2', name: 'Not this job.pdf', cat: 'Contracts', ref: F.misc.ref, size: F.misc.size, uploadedAt: ago(1) }]);
  H.cset('estimates', [{ id: 'E1', pid: 'P1', name: 'Kitchen proposal', status: 'sent', totalCharge: 25000, savedAt: ago(20) }]);
  H.cset('invs', []); H.cset('cos', []); H.cset('punch', []); H.cset('timesheets', []); H.cset('leads', []);
}
let PLANS = false; const BPCALLS = [];
H.onFn('bigplans', ({ body }) => {
  BPCALLS.push(body);
  if (!PLANS) return { status: 404, body: 'Not Found' };   /* main: no big-plans function yet */
  if (body.action === 'list') return { ok: true, pid: body.pid, files: body.pid === 'P1' ? [{ id: 'bpabc123', pid: 'P1', name: 'Full plan set 400 pages.pdf', size: 471859200, kind: 'plan', state: 'stored', uploadedAt: ago(4) }, { id: 'bparc1', pid: 'P1', kind: 'archive', state: 'built', name: 'old.zip', size: 5 }] : [] };
  if (body.action === 'sign') return { ok: true, url: 'https://sb.test/storage/v1/object/sign/crm-plans/P1/bpabc123.pdf?token=t', name: 'Full plan set 400 pages.pdf', size: 471859200 };
  return { ok: false };
});
H.onFn('portal-sign', () => ({ ok: true, items: [] }));
async function phone(name, email, init){
  const A = await H.computer(name, { build, mobile: true, init: [].concat(init || []) });
  await A.ctx.route(/\/storage\/v1\/object\/(authenticated\/)?crm-files\//, r => { const h = (/([0-9a-f]{64})\./.exec(r.request().url()) || [])[1]; return FILES[h] ? r.fulfill({ status: 200, body: FILES[h], contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: 404, body: '{}' }); });
  await A.ctx.route(/\/storage\/v1\/object\/sign\/crm-plans\//, r => r.fulfill({ status: 200, body: Buffer.from('%PDF-1.4 big plan stand-in'), contentType: 'application/pdf', headers: { 'content-disposition': 'attachment; filename="plan.pdf"', 'access-control-allow-origin': '*' } }));
  await H.signIn(A, email, 9000);
  await H.waitFor(A, () => typeof window._gcJobDashboard === 'function' && (window._crm && window._crm.projects || []).length >= 2 && !!window._gcFieldDocs && !!window._gcFP2, null, 60000);
  await sleep(2500);
  return A;
}
const NOSHARE = 'try { Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true }); Object.defineProperty(Navigator.prototype, "canShare", { value: undefined, configurable: true }); } catch (e) {}';
const SHARE = 'window.__shared = []; Object.defineProperty(Navigator.prototype, "canShare", { configurable: true, value: function(d){ return !!(d && d.files && d.files.length); } }); Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: function(d){ window.__shared.push((d.files || []).map(function(f){ return { name: f.name, size: f.size }; })); return Promise.resolve(); } });';
async function openJob(A, pid){ await A.ev(pid => { document.querySelectorAll('#_gcJobPick,.gcfd-ov,._gcSheetOv').forEach(o => o.remove()); window._gcJobDashboard(pid); }, pid); await sleep(1200); }
async function openSheet(A){
  await A.page().locator('#_gcJobDash [data-gcfd="open"]').first().tap();
  return H.waitFor(A, () => document.querySelectorAll('.gcfd-ov .gcfd-it').length, null, 15000);
}
function unzip(buf){
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])); const n = buf.readUInt16LE(eocd + 10), cdOff = buf.readUInt32LE(eocd + 16); const out = []; let p = cdOff;
  for (let i = 0; i < n; i++) { const crc = buf.readUInt32LE(p + 16), sz = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), lo = buf.readUInt32LE(p + 42), name = buf.slice(p + 46, p + 46 + nl).toString('utf8');
    const lnl = buf.readUInt16LE(lo + 26), lex = buf.readUInt16LE(lo + 28), data = buf.slice(lo + 30 + lnl + lex, lo + 30 + lnl + lex + sz);
    out.push({ name, crc, ok: zlib.crc32(data) === crc && buf.readUInt32LE(lo) === 0x04034b50, data }); p += 46 + nl; }
  return out;
}
const W = []; const close = async () => { for (const c of W) await c.close().catch(() => {}); };
try {
  world();
  console.log('1. who sees ⬇ Job documents');
  const O = await phone('OWN', ADM, NOSHARE); W.push(O);
  await openJob(O, 'P2');
  ok(await O.ev(() => !!document.querySelector('#_gcJobDash [data-gcfd="open"]')), 'admin: on every job (here a job that is not his)');
  await openJob(O, 'P1');
  ok(await O.ev(() => !!document.querySelector('#_gcJobDash .gcfp-top [data-gcfd="open"]')), 'admin: on the PM\'s job, under the tiles');

  console.log('2. the sheet');
  const n = await openSheet(O); await sleep(800);
  const L = await O.ev(() => { const o = document.querySelector('.gcfd-ov');
    return { n: o.querySelectorAll('.gcfd-it').length, groups: [...o.querySelectorAll('[data-fd-g]')].map(g => g.getAttribute('data-fd-g') + ':' + g.querySelectorAll('.gcfd-it').length),
      note: o.querySelector('.gcfd-note').textContent, sizes: [...o.querySelectorAll('.gcfd-it small')].filter(s => /\d+ KB/.test(s.textContent)).length, all: !!o.querySelector('[data-fd-all]'),
      link: !!o.querySelector('.gcfd-it.off .gcfd-ln'), other: /Not this job/.test(o.innerText), files: o.querySelectorAll('.gcfd-it input:not([disabled])').length }; });
  ok(n >= 10 && !L.other, 'the job\'s documents (not another job\'s)', L);
  ok(['contract', 'est', 'money', 'permit', 'plans', 'warranty', 'lien', 'photos', 'other'].every(g => L.groups.some(x => x.indexOf(g + ':') === 0)), 'grouped: contract & COs · estimates · invoices & receipts · permits · plans · warranty · lien waivers · photos · other', L.groups);
  ok(/also on the customer's portal/.test(L.note), '"These are also on the customer\'s portal"', L.note);
  ok(L.sizes >= 10 && L.all, 'each file shows its size; Select all', L);
  ok(L.link, 'a Google Doc link is listed (Open) but not downloadable');
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); }

  console.log('3. several files → ONE ZIP (no share sheet on this phone)');
  const P = O.page();
  for (const id of ['D1', 'D2', 'D7', 'D8']) await P.locator('.gcfd-ov [data-fd-ck="doc:' + id + '"]').check();
  const sel = await O.ev(() => ({ sel: document.querySelector('[data-fd-sel]').textContent, btn: [...document.querySelectorAll('[data-fd-go]')].map(b => b.getAttribute('data-fd-go')) }));
  ok(/4 selected · \d+ KB/.test(sel.sel) && sel.btn.includes('zip') && sel.btn.includes('each') && !sel.btn.includes('share'), 'some ticked → "4 selected · <size>"; ⬇ Download ZIP / One by one', sel);
  if (SHOTS) { await O.ev(() => { const b = document.querySelector('.gcfd-ov .gcfd-body'); if (b) b.scrollTop = 0; }); await sleep(300); await P.screenshot({ path: path.join(SHOTS, 'field_jobdocs_picker.png') }); }
  let dl = P.waitForEvent('download', { timeout: 20000 });
  await P.locator('[data-fd-go="zip"]').tap();
  let d = await dl; const zp = await d.path(); const zb = fs.readFileSync(zp);
  const Z = unzip(zb);
  const want = { 'Signed contract.pdf': F.contract.hash, 'Change order 1 signed.pdf': F.co.hash, 'Conditional lien waiver.pdf': F.lien.hash, 'Roof photo report.jpg': F.photo.hash };
  ok(/Demo Kitchen Remodel - documents\.zip$/.test(d.suggestedFilename()), 'the ZIP is named after the job', d.suggestedFilename());
  ok(Z.length === 4 && Z.every(z => z.ok), 'the ZIP has the 4 files, each CRC right', Z.map(z => [z.name, z.ok]));
  ok(Z.every(z => { const b = z.name.split('/').pop(); return want[b] && crypto.createHash('sha256').update(z.data).digest('hex') === want[b]; }), 'each file\'s bytes = the stored file');
  ok(Z.some(z => /^01 Contract & change orders\/Signed contract\.pdf$/.test(z.name)) && Z.some(z => /^07 Lien waivers\//.test(z.name)) && Z.some(z => /^08 Photos & reports\//.test(z.name)), 'folders by group in the ZIP', Z.map(z => z.name));
  await H.waitFor(O, () => /ZIP saved/.test((document.querySelector('[data-fd-msg]') || {}).textContent || ''), null, 8000);
  await sleep(800);
  let log = H.cget('gc_jobdocs_dl:P1');
  ok(log && log.list.length === 1 && log.list[0].how === 'zip' && !!log.list[0].by && log.list[0].email === ADM && log.list[0].n === 4 && log.list[0].files.includes('Signed contract.pdf') && /^\d{4}-/.test(log.list[0].at), 'logged on the job: who, when, which, how (ZIP)', log);

  console.log('4. Select all → ZIP of every file; one file alone → that file');
  await P.locator('.gcfd-ov [data-fd-all]').check(); await sleep(200);
  const allN = await O.ev(() => ({ checked: [...document.querySelectorAll('.gcfd-ov [data-fd-ck]')].filter(c => c.checked).length, files: document.querySelectorAll('.gcfd-ov [data-fd-ck]:not([disabled])').length }));
  ok(allN.checked === allN.files && allN.files >= 10, 'Select all ticks every file', allN);
  dl = P.waitForEvent('download', { timeout: 20000 }); await P.locator('[data-fd-go="zip"]').tap(); d = await dl;
  const Z2 = unzip(fs.readFileSync(await d.path()));
  ok(Z2.length === allN.files && Z2.every(z => z.ok), 'all ' + allN.files + ' files in one ZIP', Z2.map(z => z.name));
  await H.waitFor(O, () => /ZIP saved/.test((document.querySelector('[data-fd-msg]') || {}).textContent || ''), null, 8000); await sleep(600);
  await P.locator('.gcfd-ov [data-fd-all]').uncheck(); await P.locator('.gcfd-ov [data-fd-ck="doc:D4"]').check();
  ok(await O.ev(() => !!document.querySelector('[data-fd-go="one"]') && /⬇ Download/.test(document.querySelector('[data-fd-go="one"]').textContent)), 'one file → ⬇ Download');
  dl = P.waitForEvent('download', { timeout: 20000 }); await P.locator('[data-fd-go="one"]').tap(); d = await dl;
  ok(d.suggestedFilename() === 'Building permit.pdf' && crypto.createHash('sha256').update(fs.readFileSync(await d.path())).digest('hex') === F.permit.hash, 'the one file downloads as it is', d.suggestedFilename());
  await sleep(1000);
  log = H.cget('gc_jobdocs_dl:P1');
  ok(log.list.length === 3 && log.list[2].how === 'one' && log.list[2].files[0] === 'Building permit.pdf', 'each download is its own log entry', log.list.map(x => x.how));
  await O.ev(() => { document.querySelectorAll('.gcfd-ov').forEach(o => o.remove()); });
  await openSheet(O); await sleep(1500);
  const lg = await O.ev(() => [...document.querySelectorAll('.gcfd-ov [data-fd-lr]')].map(x => x.innerText));
  ok(lg.length === 3 && /(Demo Owner|Wesley Johnson)/.test(lg[0]) && /one file/.test(lg[0]) && /ZIP/.test(lg[2]), 'the sheet shows the job\'s downloads (newest first)', lg);
  ok(await O.ev(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) <= window.innerWidth + 1), 'no sideways scroll');

  console.log('6. big plan sets (BIGPLANS on the site)');
  PLANS = true;
  await O.ev(() => document.querySelectorAll('.gcfd-ov').forEach(o => o.remove())); await openSheet(O); await sleep(1200);
  const bp = await O.ev(() => { const it = document.querySelector('.gcfd-ov [data-fd-key="plan:bpabc123"]'); return { there: !!it, txt: it && it.innerText, arc: !!document.querySelector('[data-fd-key="plan:bparc1"]'), grp: it && it.closest('[data-fd-g]').getAttribute('data-fd-g') }; });
  ok(bp.there && /450 MB/.test(bp.txt) && /big file/.test(bp.txt) && !bp.arc && bp.grp === 'plans', 'the stored plan set is under Plans with its size (an archive record is not)', bp);
  await P.locator('.gcfd-ov [data-fd-ck="plan:bpabc123"]').check(); await P.locator('.gcfd-ov [data-fd-ck="doc:D5"]').check();
  const w = await O.ev(() => ({ warn: (document.querySelector('[data-fd-bigwarn]') || {}).textContent || '', btn: [...document.querySelectorAll('[data-fd-go]')].map(b => b.getAttribute('data-fd-go')) }));
  ok(/450 MB/.test(w.warn) && /cellular|Wi-Fi/.test(w.warn) && w.btn.includes('plans'), 'size warning (cellular → Wi-Fi) and ⬇ Plan set', w);
  BPCALLS.length = 0;
  dl = P.waitForEvent('download', { timeout: 20000 }).catch(() => null);
  await P.locator('[data-fd-go="plans"]').tap(); await dl; await sleep(1500);
  ok(BPCALLS.some(b => b.action === 'sign' && b.id === 'bpabc123' && b.download === true), 'the plan set goes by its signed link (bigplans sign, download)', BPCALLS);
  log = H.cget('gc_jobdocs_dl:P1');
  ok(log.list.slice(-1)[0].how === 'plans' && log.list.slice(-1)[0].files[0] === 'Full plan set 400 pages.pdf', 'logged (plan sets)', log.list.slice(-1));
  dl = P.waitForEvent('download', { timeout: 20000 }); await P.locator('[data-fd-go="one"]').tap(); d = await dl;
  ok(/Floor plan A1\.pdf$/.test(d.suggestedFilename()), 'the small plan PDF still downloads by itself — the big one never in a ZIP', d.suggestedFilename());
  PLANS = false;
  ok(!O.errs.length && !O.dialogs.length, 'admin phone: no page errors, no dialogs', [O.errs.slice(0, 3), O.dialogs]);
  await O.close(); W.length = 0;

  console.log('5. a phone with a share sheet → the files go to it');
  const S = await phone('SHARE', ADM, SHARE); W.push(S);
  await openJob(S, 'P1'); await openSheet(S); await sleep(800);
  for (const id of ['D1', 'D3', 'D6']) await S.page().locator('.gcfd-ov [data-fd-ck="doc:' + id + '"]').check();
  const sb = await S.ev(() => [...document.querySelectorAll('[data-fd-go]')].map(b => b.getAttribute('data-fd-go') + ':' + b.textContent));
  ok(sb[0] && /^share:📤 Share 3 files/.test(sb[0]) && sb.some(x => /^zip:/.test(x)), 'iPhone-style: 📤 Share 3 files first, 🗜 ZIP still there', sb);
  await S.page().locator('[data-fd-go="share"]').tap();
  const shared = await H.waitFor(S, () => window.__shared && window.__shared.length ? window.__shared : null, null, 10000);
  ok(shared && shared[0].length === 3 && shared[0].map(f => f.name).sort().join() === 'Invoice 1001.pdf,Signed contract.pdf,Warranty letter.pdf' && shared[0].every(f => f.size > 1000), 'navigator.share gets the 3 files (AirDrop / print / text)', shared);
  await sleep(1000);
  log = H.cget('gc_jobdocs_dl:P1');
  ok(log.list.slice(-1)[0].how === 'share' && log.list.slice(-1)[0].n === 3, 'logged (shared)', log.list.slice(-1));
  ok(!S.errs.length, 'share phone: no page errors', S.errs.slice(0, 3));
  await S.close(); W.length = 0;

  console.log('1b. the PM: his job yes, another job no · a crew member: never');
  const M = await phone('PM', PM, NOSHARE); W.push(M);
  await openJob(M, 'P1');
  /* FIELDSIMPLE: a PM phone's job page is simple — on an active job 📐 New estimate sits under ➕ More for this job */
  if (await M.ev(() => !!document.querySelector('#_gcJobDash [data-fs-j="more"]'))) { await M.page().locator('#_gcJobDash [data-fs-j="more"]').tap(); await sleep(600); }
  const pm1 = await M.ev(() => ({ docs: !!document.querySelector('#_gcJobDash [data-gcfd="open"]'), est: !!document.querySelector('#_gcJobDash [data-gcne="job"]') }));
  ok(pm1.docs && pm1.est, 'PM on his own job: ⬇ Job documents + 📐 New estimate', pm1);
  if (SHOTS) { await M.ev(() => { const b = document.querySelector('#_gcJobDash .gcfd-row'); if (b) b.scrollIntoView({ block: 'center' }); }); await sleep(300); await M.page().screenshot({ path: path.join(SHOTS, 'field_job_tiles.png') }); }
  ok(await M.ev(() => window._gcFieldDocs.canDocs('P2') === false && !window._gcFieldDocs.open('P2')), 'PM: not on a job that is not his (the sheet will not open)');
  console.log('8. 📐 New estimate');
  await M.ev(() => { window.__ne = []; const E = window._gcEST3; if (E) { const f = E.newEst; E.newEst = function(pid){ window.__ne.push(pid); return f.apply(this, arguments); }; } });
  await M.page().locator('#_gcJobDash [data-gcne="job"]').tap(); await sleep(2500);
  const ne = await M.ev(() => ({ calls: window.__ne, view: !document.getElementById('_gcJobDash'), sel: !!document.getElementById('ej-ptpl'), simple: !!window._gcPhoneEst, sheet: !!document.getElementById('gc-phest'), pid: window._gcPhoneEst && window._gcPhoneEst.state().cur ? window._gcPhoneEst.state().cur.pid : '', tpl: !!document.querySelector('#gc-phest [data-pe-tpl][aria-pressed="true"]') }));
  const qk = await M.ev(() => window._gcQuickEst && document.getElementById('gc-qe') ? { pid: window._gcQuickEst.state().cur.pid, paper: window._gcQuickEst.state().cur.paper } : null);
  if (qk) {   /* patch QUICKEST (owner 12/9): every estimating role on a phone gets the quick estimate form for this job, not the builder */
    ok(qk.pid === 'P1' && !ne.calls.length && !ne.sel, 'on the job (PM phone): opens the quick estimate for THIS job — not the builder (QUICKEST)', { qk, ne });
    ok(!!qk.paper, 'with the job\'s proposal template picked', qk);
    await M.ev(() => window._gcQuickEst.close());
  } else if (ne.simple) {   /* patch PHONEEST (owner 12/4): a PM on a phone gets the simple estimate (template → lines → terms → portal), not the builder */
    ok(ne.sheet && ne.pid === 'P1' && !ne.calls.length && !ne.sel, 'on the job (PM phone): opens the simple estimate for THIS job — not the builder (PHONEEST)', ne);
    ok(ne.tpl, 'with the job\'s proposal template picked', ne);
    await M.ev(() => window._gcPhoneEst.close());
  } else {
    ok(ne.calls.length === 1 && ne.calls[0] === 'P1' && ne.view, 'on the job: opens the Estimate Builder for THIS job', ne);
    ok(ne.sel, 'the builder has 📄 Proposal template', ne);
  }
  await M.ev(() => { if (window._gcField && window._gcField.open) window._gcField.open(); }); await sleep(2500);
  const home = await H.waitFor(M, () => { const b = document.querySelector('[data-gcne="home"]'); return b && b.getClientRects().length ? b.innerText : ''; }, null, 15000);
  ok(/New estimate/.test(home || ''), 'the PM\'s Field home has 📐 New estimate', home);
  if (SHOTS && home) { await M.ev(() => document.querySelector('[data-gcne="home"]').scrollIntoView({ block: 'center' })); await sleep(300); await M.page().screenshot({ path: path.join(SHOTS, 'field_home_new_estimate.png') }); }
  ok(!M.errs.length && !M.dialogs.length, 'PM phone: no page errors, no dialogs', [M.errs.slice(0, 3), M.dialogs]);
  await M.close(); W.length = 0;

  const K = await phone('CREW', CREW, NOSHARE); W.push(K);
  await openJob(K, 'P1');
  const cr = await K.ev(() => ({ docs: !!document.querySelector('#_gcJobDash [data-gcfd="open"]'), est: !!document.querySelector('#_gcJobDash [data-gcne]'), api: window._gcFieldDocs.canDocs('P1') }));
  ok(!cr.docs && !cr.est && !cr.api, 'a crew member: no ⬇ Job documents, no 📐 New estimate', cr);
  ok(!K.errs.length, 'crew phone: no page errors', K.errs.slice(0, 3));
} catch (e) { fail++; console.log('  ✗ FAIL threw: ' + (e && e.stack || e)); }
await close();
console.log(`FIELDDOCS ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
