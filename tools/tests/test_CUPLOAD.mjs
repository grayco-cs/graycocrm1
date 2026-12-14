// test_CUPLOAD.mjs [build-dir] — patch CUPLOAD (owner 12/14, the Projects list: "❓ add contract amount" [📄 Upload] [✏️ Type it] [⚙]
// — clicking 📄 Upload did nothing, the button only got a focus ring). Made-up jobs, people, papers and amounts only.
//   · the index.html patch is in place and idempotent; cupload.js is loaded;
//   · admin, desktop: a real mouse click on 📄 Upload opens the browser's file picker (the filechooser event) and does NOT open the job;
//     the PDF is stored (company file store) and filed on the job's Docs → Contracts ({ pid, cat: 'Contracts', ref: sb:… });
//     the reader's amount ($48,250.00) is shown with Save / ✏️ Edit / Cancel — nothing saved until Save; Save → the contract;
//   · a paper with no words → "Couldn't read an amount — type it", a blank box; Cancel → no contract, the file stays filed;
//   · a PM on a phone (390 wide): a tap on 📄 Upload opens the picker, a photo → "Couldn't read an amount — type it"; ✏️ Edit, type,
//     Save → the contract; nothing sideways; ✏️ Type it still opens the job; no page errors, no pop-ups.
// Screenshots (desktop 1440 + phone 390, scale 2) → SHOTS (default the scratchpad's cupload folder).
// Usage: node tools/tests/test_CUPLOAD.mjs [dir with index.html]   (GC_HARNESS=<harness_N.mjs>)
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import { pathToFileURL, fileURLToPath } from 'url'; import { createRequire } from 'module';
import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const build = path.resolve(process.argv[2] || path.join(here, '..', '..'));
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/056645135592/scratchpad/cupload';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 900) : '')); } };

/* ── the index.html patch ── */
const INDEX = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
ok(INDEX.includes("/* patch CUPLOAD */ try { if (W._gcCUpload) { W._gcCUpload.pick(p.id); return; }"), 'index: 📄 Upload calls _gcCUpload.pick inside the click');
ok(/<script src="cupload\.js" defer><\/script>/.test(INDEX), 'index: cupload.js is loaded');
const again = execFileSync('python3', [path.join(build, 'tools', 'patch_CUPLOAD.py'), path.join(build, 'index.html')]).toString();
ok(/already patched/.test(again), 'patch_CUPLOAD.py is idempotent', again);

/* ── the harness (an offline CRM) — screenshots at scale 2 ── */
const HSRC = process.env.GC_HARNESS || '/tmp/claude-0/s/056645135592/scratchpad/wN/harness_N.mjs';
const HDS2 = path.join(path.dirname(HSRC), 'harness_N_dsf2.mjs');
fs.writeFileSync(HDS2, fs.readFileSync(HSRC, 'utf8').replace('deviceScaleFactor: 3', 'deviceScaleFactor: 2').replace(" : {}));   /* SAVES: an iPhone */", " : { deviceScaleFactor: 2 }));"));
const H = await import(pathToFileURL(HDS2).href);
const { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor } = H;
const ADMIN = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].role === 'admin'), PMA = Object.keys(ACCOUNTS).find(e => ACCOUNTS[e].id === 'u-pm');
const sel = require(path.join(build, 'netlify/functions/selections.js'))._sel;
const SAMPLE = sel.buildPdf([{ t: 'title', text: 'Sample Builder LLC' }, { t: 'h', text: 'Construction Contract' }, { t: 'p', text: 'Total Contract Price: $48,250.00' }, { t: 'p', text: 'Signed by: Sample Client' }]);
const BLANK = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const NOW = new Date().toISOString();
const job = (id, name) => ({ id, name, client: 'Sample Client ' + id, address: id + ' Sample Rd', autoPO: 'Q' + id, po: 'Q' + id, type: 'Residential Reno', pm: 'Sample PM', status: 'active', contract: '', created: NOW.slice(0, 10), createdAt: NOW, updatedAt: NOW, savedAt: NOW });
resetCloud();
cset('users', [{ id: 'u1', name: 'Sample Admin', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Sample PM', email: PMA, role: 'Project Manager', active: true }]);
cset('projects', [job('C1', 'Sample Upload Job One'), job('C2', 'Sample Upload Job Two'), job('C3', 'Sample Upload Job Three'), job('C4', 'Sample Upload Job Four')]);
cset('projectDocs', []); cset('estimates', []); cset('cos', []); cset('schedule', []); cset('leads', []); cset('invs', []); cset('invoices', []); cset('expenses', []);

async function boot(name, email, mobile){
  const A = await computer(name, { build, mobile, init: ['window.__GC_CAMT_BF_DELAY__ = 1e12;'] });
  await signIn(A, email, 20000);
  await waitFor(A, () => (window._crm && window._crm.projects || []).length >= 3 && !!window._gcCUpload && !!window._gcFileDl && !!window._gcCAmt, null, 60000);
  await A.ev(() => { document.querySelectorAll('.gc-ra-sheet,.gc-fs-sheet,#gc-fs-sh,._gcSheetOv,#_gcJobPick.gc-fh').forEach(o => o.remove()); window._setView('projects'); });   /* a phone opens on the field home: go to the list */
  await waitFor(A, () => document.querySelectorAll('[data-gc-ca-up]').length >= 2, null, 20000);
  await A.ev(() => { const b = [...document.querySelectorAll('button')].find(x => /^All\b/.test(x.textContent.trim()) && x.offsetParent); if (b) b.click(); });
  await sleep(600);
  return A;
}
const jobOf = (A, id) => A.ev(id => { const p = (window._crm.projects || []).find(x => x.id === id) || {}; return { contract: p.contract, from: p.contractFrom || null }; }, id);
/* the job's documents as this computer keeps them (idb 'projectDocs' — the React list's saved copy; window._crm is rebuilt without them) */
const docsOf = (A, id) => A.ev(async id => { let v = null; try { v = await window.idbGet('projectDocs'); if (typeof v === 'string') v = JSON.parse(v); } catch (e) {}
  return (Array.isArray(v) ? v : (window._crm.projectDocs || [])).filter(d => d && d.pid === id).map(d => ({ cat: d.cat, name: d.name, ref: d.ref })); }, id);
const modal = A => A.ev(() => { const m = document.getElementById('gcfdl-modal'); if (!m) return null; const i = m.querySelector('[data-gcfdl-amt]');
  return { text: m.innerText.replace(/\s+/g, ' '), val: i ? i.value : null, btns: [...m.querySelectorAll('button')].map(b => b.textContent.trim()), noamt: !!m.querySelector('[data-gccu-noamt]') }; });
const opened = A => A.ev(() => !!(window._gcOpenProject && window._gcOpenProject.id));
async function upload(A, id, file, tap){
  const page = A.page();
  await page.evaluate(() => document.querySelectorAll('#_gcJobPick.gc-fh,._gcSheetOv').forEach(o => o.remove()));
  await page.evaluate(id => document.querySelector('[data-gc-ca="' + id + '"] [data-gc-ca-up]').scrollIntoView({ block: 'center' }), id);
  const loc = page.locator('[data-gc-ca="' + id + '"] [data-gc-ca-up]');
  const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null), tap ? loc.tap() : loc.click()]);
  return fc && file ? (await fc.setFiles(file), fc) : fc;
}
let A = null, M = null;
try {
  A = await boot('Admin desktop', ADMIN, false);
  await A.page().screenshot({ path: path.join(SHOTS, 'desktop-1-list.png') });
  const fc = await upload(A, 'C1', { name: 'Sample Contract C1 signed.pdf', mimeType: 'application/pdf', buffer: SAMPLE });
  ok(!!fc, 'desktop: clicking 📄 Upload opens the file picker');
  ok(fc && /application\/pdf/.test(await fc.element().evaluate(e => e.accept)) && /image/.test(await fc.element().evaluate(e => e.accept)), 'the picker takes a PDF or a photo');
  ok(!(await opened(A)), 'the click did not open the job row');
  const m1 = await waitFor(A, () => { const m = document.getElementById('gcfdl-modal'); return m && /48,250/.test(m.innerText) ? 1 : 0; }, null, 20000).then(() => modal(A), () => modal(A));
  ok(m1 && /\$48,250\.00/.test(m1.text) && m1.val === '48250.00', 'the reader found $48,250.00 and filled it in', m1);
  ok(m1 && ['Save', 'Cancel'].every(x => m1.btns.includes(x)) && m1.btns.some(x => /Edit/.test(x)), 'Save / ✏️ Edit / Cancel', m1 && m1.btns);
  await sleep(800);
  const d1 = await docsOf(A, 'C1');
  ok(d1.length === 1 && d1[0].cat === 'Contracts' && /^sb:crm-files\/[0-9a-f]{64}\.pdf$/.test(d1[0].ref) && d1[0].name === 'Sample Contract C1 signed.pdf', 'filed on the job: Docs → Contracts, stored in the company file store (ref)', d1);
  await A.ev(() => window._gcCAmt.run()).catch(() => 0); await sleep(2500); ok(!+(await jobOf(A, 'C1')).contract, 'nothing saved before Save (the automatic readers wait for the person)', await jobOf(A, 'C1'));
  await A.page().screenshot({ path: path.join(SHOTS, 'desktop-2-confirm.png') });
  await A.page().locator('#gcfdl-modal [data-gcfdl-save]').click();
  ok(await waitFor(A, () => +(window._crm.projects.find(x => x.id === 'C1') || {}).contract === 48250 ? 1 : 0, null, 15000).catch(() => 0), 'Save → Contract $48,250.00', await jobOf(A, 'C1'));
  ok(!(await A.ev(() => !!document.getElementById('gcfdl-modal'))), 'the box closes after Save');
  /* a paper with no words */
  await upload(A, 'C2', { name: 'Sample C2 scan.pdf', mimeType: 'application/pdf', buffer: BLANK });
  const m2 = await waitFor(A, () => document.querySelector('#gcfdl-modal [data-gccu-noamt]') ? 1 : 0, null, 20000).then(() => modal(A), () => modal(A));
  ok(m2 && /Couldn’t read an amount — type it/.test(m2.text) && m2.val === '', 'no words → "Couldn\'t read an amount — type it", the box blank', m2);
  await A.page().screenshot({ path: path.join(SHOTS, 'desktop-3-noamount.png') });
  await A.page().locator('#gcfdl-modal [data-gcfdl-cancel]').click();
  ok(!+(await jobOf(A, 'C2')).contract && (await docsOf(A, 'C2')).length === 1, 'Cancel → no contract; the file stays in Contracts');
  ok(!(await opened(A)), 'still on the Projects list');
  let saved = false; for (let i = 0; i < 30 && !saved; i++) { const d = cget('projectDocs') || []; const c = (cget('projects') || []).find(p => p.id === 'C1'); saved = d.some(x => x.pid === 'C1' && x.cat === 'Contracts') && d.some(x => x.pid === 'C2') && !!c && +c.contract === 48250; if (!saved) await sleep(500); }
  ok(saved, 'saved to the cloud (the documents and the confirmed contract)');
  ok(A.errs.length === 0, 'desktop: no page errors', A.errs);
  ok(A.dialogs.length === 0, 'desktop: no pop-ups (alert / confirm)', A.dialogs);

  /* a PM on a phone */
  M = await boot('PM phone', PMA, true);
  const geo0 = await M.ev(() => ({ sw: document.documentElement.scrollWidth, vw: window.innerWidth }));
  const fc3 = await upload(M, 'C3', { name: 'photo of contract.png', mimeType: 'image/png', buffer: PNG }, true);
  ok(!!fc3, 'phone: a tap on 📄 Upload opens the picker');
  ok(!(await opened(M)), 'phone: the tap did not open the job row');
  const m3 = await waitFor(M, () => document.querySelector('#gcfdl-modal [data-gccu-noamt]') ? 1 : 0, null, 20000).then(() => modal(M), () => modal(M));
  ok(m3 && /Couldn’t read an amount — type it/.test(m3.text), 'phone: a photo → "Couldn\'t read an amount — type it"', m3);
  ok((await docsOf(M, 'C3')).some(d => d.cat === 'Contracts' && /\.png$/.test(d.ref || '')), 'phone: the photo is filed in Contracts', await docsOf(M, 'C3'));
  await M.page().locator('#gcfdl-modal [data-gccu-edit]').tap();
  await M.page().locator('#gcfdl-modal [data-gcfdl-amt]').fill('12,000');
  await M.page().screenshot({ path: path.join(SHOTS, 'phone-2-confirm.png') });
  const geo = await M.ev(() => { const b = document.querySelector('#gcfdl-modal .box').getBoundingClientRect(); return { l: b.left, r: b.right, vw: window.innerWidth, sw: document.documentElement.scrollWidth }; });
  ok(geo.l >= 0 && geo.r <= geo.vw && geo.sw <= geo.vw + 1 && geo0.sw <= geo0.vw + 1, 'phone: the box fits, nothing sideways', { geo, geo0 });
  await M.page().locator('#gcfdl-modal [data-gcfdl-save]').tap();
  ok(await waitFor(M, () => +(window._crm.projects.find(x => x.id === 'C3') || {}).contract === 12000 ? 1 : 0, null, 15000).catch(() => 0), 'phone: ✏️ Edit, type 12,000, Save → Contract $12,000.00', await jobOf(M, 'C3'));
  await M.page().screenshot({ path: path.join(SHOTS, 'phone-3-saved.png') });
  const c2 = await M.ev(() => { const c = document.querySelector('[data-gc-ca="C2"]'); c.scrollIntoView({ block: 'center' }); return c.innerText.replace(/\s+/g, ' '); });
  ok(/^— ❓ .*enter it/.test(c2) && /Sample C2 scan\.pdf/.test(c2) && /Set/.test(c2), 'phone: the cancelled paper waits on the list for a person ("❓ … enter it" + the file, Enter amount) — no amount filled', c2);
  await M.page().screenshot({ path: path.join(SHOTS, 'phone-1-list.png') });
  await M.page().evaluate(() => document.querySelectorAll('#_gcJobPick.gc-fh,._gcSheetOv').forEach(o => o.remove()));
  await M.ev(() => document.querySelector('[data-gc-ca="C4"]').scrollIntoView({ block: 'center' }));
  await M.page().locator('[data-gc-ca="C4"] [data-gc-ca-type]').tap();
  ok(await waitFor(M, () => window._gcOpenProject && window._gcOpenProject.id === 'C4' ? 1 : 0, null, 10000).catch(() => 0), '✏️ Type it still opens the job');
  ok(M.errs.length === 0, 'phone: no page errors', M.errs);
  ok(M.dialogs.length === 0, 'phone: no pop-ups', M.dialogs);
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
try { if (A) await A.close(); if (M) await M.close(); } catch (e) {}
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
